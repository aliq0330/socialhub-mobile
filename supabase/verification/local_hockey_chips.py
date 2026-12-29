# Air hockey's chips are gone: 20270310000000_hockey_chips_gone.sql (+ rollback) against a LOCAL throwaway Postgres 16. Not for production.
# People play for chips as they did before the game moved into the chats; then the two migrations run over it, as on the live database.
# Setup: createdb -h /tmp -p 5544 -U postgres -T template0 -E UTF8 --locale=C.UTF-8 hc && python3 local_hockey_chips.py hc
import json, pathlib, subprocess, sys, uuid

ROOT = pathlib.Path(__file__).resolve().parent.parent
DB = sys.argv[1] if len(sys.argv) > 1 else "hc"
PG = ["psql", "-X", "-q", "-h", "/tmp", "-p", "5544", "-U", "postgres", "-d", DB, "-At", "-v", "ON_ERROR_STOP=0"]
CLOSED, NEW = "20270309000000_chat_games", "20270310000000_hockey_chips_gone"
TABLES = ("chip_holds", "chip_transactions", "chip_wallets", "chip_tables", "chip_games")
passed = failed = 0


def run(sql="", user=None, file=None):
    pre = f"set role authenticated; select set_config('request.jwt.claim.sub','{user}',false);" if user else ""
    p = subprocess.run(PG + (["-f", str(file)] if file else ["-c", pre + sql]), capture_output=True, text=True)
    out = [l for l in p.stdout.split("\n") if l != ""][1 if user else 0:]
    return (out[-1] if out else ""), p.stderr.strip()


def do(sql, user=None):
    out, e = run(sql, user)
    assert "ERROR" not in e, (sql, e)
    return out


def check(name, cond, info=""):
    global passed, failed
    passed, failed = passed + bool(cond), failed + (not cond)
    print("  PASS" if cond else "  FAIL", name, "" if cond else str(info)[:600])


def apply(name, down=False):
    return run(file=ROOT / ("rollback" if down else "migrations") / f"{name}{'.down' if down else ''}.sql")[1]


for f in ("shim", "shim_realtime", "shim_chat", "shim_net"):
    run(file=ROOT / "verification" / f"{f}.sql")
run("alter table storage.objects add column if not exists created_at timestamptz default now(); alter table auth.users add column if not exists last_sign_in_at timestamptz")
run("do $$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if; end $$; grant usage on schema public to service_role")
for m in sorted(p.stem for p in (ROOT / "migrations").glob("*.sql")):
    if m < CLOSED:
        e = apply(m)
        assert "ERROR" not in e, (m, e)
do("update public.chat_limits set max_count = 100000")


def user(n):
    i = str(uuid.uuid4())
    do(f"insert into auth.users (id, email, raw_user_meta_data) values ('{i}', '{n}@t.local', '{{\"username\": \"{n}_x\", \"display_name\": \"{n}\"}}')")
    return i


def table(game, a, b, stake=50):
    r = do(f"select public.game_create_table('{game}', 'T', 'public', 2, '{{}}', false, {stake})", a)
    do(f"select public.game_join_room('{r}')", b)
    do(f"update public.game_room_participants set is_ready = true where room_id = '{r}'")
    return r


def start(r, a):
    do(f"select public.game_start('{r}')", a)
    return do(f"select id from public.game_sessions where room_id = '{r}' order by started_at desc limit 1")


def finish(sid, scores):
    s = json.dumps({"scores": scores, "winners": [max(scores, key=scores.get)]})
    return run(f"update public.game_sessions set started_at = now() - interval '5 minutes', state = state || '{s}' where id = '{sid}'; select public._game_finish('{sid}')")[1]


count = lambda t, where: int(do(f"select count(*) from public.{t} where {where}"))
others = lambda: {t: do(f"select md5(coalesce(string_agg(x::text, '|' order by x::text), '')) from public.{t} x where game_id <> 'hockey'") for t in TABLES}

print("== before: people play for chips")
A, B, C, D = (user(n) for n in ("ayse", "burak", "ceren", "deniz"))
for g in ("hockey", "fourup"):
    e = finish(start(table(g, A, B), A), {A: 5, B: 2})
    assert "ERROR" not in e, e
check("a finished match has moved chips in both games", do(f"select string_agg(game_id || balance, ',' order by game_id) from public.chip_wallets where user_id = '{A}'") == "fourup1050,hockey1050")
running, running4 = start(table("hockey", A, B), A), start(table("fourup", A, B), A)
waiting = table("hockey", C, D)
Q = user("queue")
do("select public.game_queue_join_table('hockey', 50)", Q)
check("one match runs, one room waits, one person is in the queue", count("chip_holds", "game_id = 'hockey' and status = 'held'") == 2 and count("game_rooms", "game_id = 'hockey' and stake > 0") >= 3
      and count("game_matchmaking_queue", "game_id = 'hockey' and stake = 50 and status = 'waiting'") == 1)
assert "ERROR" not in apply(CLOSED)
check("closing the tables had kept every balance", count("chip_wallets", "game_id = 'hockey'") >= 2)
keep = others()
rest = lambda: do("select jsonb_build_array((select count(*) from public.game_results where game_id = 'hockey'), (select sum(balance) from public.wallets), (select count(*) from public.wallet_transactions), (select count(*) from public.reward_events), (select count(*) from public.game_sessions))")
before = rest()

print("== they are gone")
e = apply(NEW)
check("applies", "ERROR" not in e, e)
check("nothing of air hockey is left in any chip table", all(count(t, "game_id = 'hockey'") == 0 for t in TABLES))
check("the other games are the same to the last row", others() == keep and int(do("select count(*) from public.chip_games")) == 17)
check("results, coins and rewards are untouched", rest() == before, (before, rest()))
check("applies twice", "ERROR" not in apply(NEW))

print("== what was going on goes on")
check("the running match ends and pays nothing", "ERROR" not in finish(running, {A: 5, B: 1}) and count("game_results", f"session_id = '{running}'") == 2 and count("chip_wallets", "game_id = 'hockey'") == 0)
sid = start(waiting, C)
check("the waiting room starts as a friendly one", bool(sid) and count("chip_holds", f"match_id = '{sid}'") == 0)
do(f"select public._game_cancel('{sid}')")
check("a cancelled one gives nothing back that is not there", count("chip_wallets", "game_id = 'hockey'") == 0)
check("the queue goes on without an entry", count("game_matchmaking_queue", "game_id = 'hockey' and stake > 0") == 0)
finish(running4, {A: 5, B: 1})
check("connect four still pays its pot", do(f"select balance from public.chip_wallets where user_id = '{A}' and game_id = 'fourup'") == "1100")

print("== nobody gets new ones")
check("an older app asks and hears that there are none", do("select public.chips_me('hockey')", A) == "" and count("chip_wallets", "game_id = 'hockey'") == 0)
check("no free chips", "unknown_game" in run("select public.chips_claim_free('hockey')", A)[1])
check("no table with an entry", "ERROR" in run("select public.game_create_table('hockey', 'T', 'public', 2, '{}', false, 50)", A)[1])

print("== rollback")
check("rollback", "ERROR" not in apply(NEW, True) and "ERROR" not in apply(NEW, True))
check("the closed tables are back, no balance is", do("select jsonb_build_array((select count(*) from public.chip_games where game_id = 'hockey' and not is_active), (select count(*) from public.chip_tables where game_id = 'hockey' and not is_active), "
      "(select count(*) from public.chip_wallets where game_id = 'hockey'))") == "[1, 3, 0]")
check("the rollback before it still works", "ERROR" not in apply(CLOSED, True) and count("chip_tables", "game_id = 'hockey' and is_active") == 3)
check("both apply again", "ERROR" not in apply(CLOSED) and "ERROR" not in apply(NEW) and count("chip_games", "game_id = 'hockey'") == 0)
print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
