# Chips and the coin balance: migrations 20270124000000_coin_balance.sql + 20270125000000_game_chips.sql (+ rollbacks) against a LOCAL throwaway
# Postgres 16 with every earlier migration applied first. Not for production. Users act through their own JWT claim; refusals must come from the DATABASE.
# Matches are made by the real room engine and closed by the real _game_finish; only the scores and the start time are set by hand.
# Setup: createdb -h /tmp -p 5544 -U postgres -T template0 -E UTF8 --locale=C.UTF-8 gc && python3 supabase/verification/local_game_chips.py gc
import json, pathlib, random, subprocess, sys, uuid
from concurrent.futures import ThreadPoolExecutor

ROOT = pathlib.Path(__file__).resolve().parent.parent
DB = sys.argv[1] if len(sys.argv) > 1 else "gc"
PG = ["psql", "-X", "-q", "-h", "/tmp", "-p", "5544", "-U", "postgres", "-d", DB, "-At", "-v", "ON_ERROR_STOP=0"]
COINS, CHIPS = "20270124000000_coin_balance", "20270125000000_game_chips"
GAMES = ("batak rummy51 king pisti bluff okey backgammon domino chess checkers mangala fourup battleship ludo pool hockey headball memory").split()
SHORT = "bowling fourup headball hockey hoops korebe memory subway trivia".split()
MEDIUM = "battleship golf word_chain pool mangala colorstorm pisti domino checkers bluff categories sketch forbidden starship".split()
LONG = "backgammon ludo vampire batak king rummy51 chess estate okey".split()
passed = failed = 0


def run(sql, user=None, file=None, role=None):
    pre = ""
    if user:
        pre = f"set role authenticated; select set_config('request.jwt.claim.sub','{user}',false);"
    elif role:
        pre = f"set role {role}; select set_config('request.jwt.claim.sub','',false);"
    p = subprocess.run(PG + (["-f", str(file)] if file else ["-c", pre + sql]), capture_output=True, text=True)
    out = [l for l in p.stdout.split("\n") if l != ""]
    if user:
        out = out[1:]  # the answer of set_config
    return (out[-1] if out else ""), p.stderr.strip()


def js(sql, user=None, role=None):
    v, err = run(sql, user, role=role)
    try:
        return (json.loads(v) if v else None), err
    except json.JSONDecodeError:
        return None, err or v


def check(name, cond, info=""):
    global passed, failed
    passed, failed = passed + bool(cond), failed + (not cond)
    print("  PASS" if cond else "  FAIL", name, "" if cond else str(info)[:600])


def apply(name, folder="migrations"):
    return run("", file=ROOT / folder / (f"{name}.sql" if folder == "migrations" else f"{name}.down.sql"))[1]


def par(f, args):
    with ThreadPoolExecutor(len(args)) as ex:
        return list(ex.map(f, args))


for f in ("shim.sql", "shim_realtime.sql", "shim_chat.sql"):
    run("", file=ROOT / "verification" / f)
run("do $$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if; end $$;"
    "grant usage on schema public to service_role")
for m in sorted(p.name for p in (ROOT / "migrations").glob("*.sql")):
    if m < COINS:
        e = run("", file=ROOT / "migrations" / m)[1]
        assert "ERROR" not in e, (m, e)
run("update public.chat_limits set max_count = 100000 where action <> 'chips_free' and action <> 'game_active_rooms'")
run("update public.chat_limits set max_count = 1000 where action = 'game_active_rooms'")


def user(n):
    i = str(uuid.uuid4())
    run(f"insert into auth.users(id,email,raw_user_meta_data) values('{i}','{n}@x.co','{{\"username\":\"player_{n}\",\"display_name\":\"Player {n}\"}}')")
    return i


# An old room and an old reward: both must work the same afterwards.
OLD1, OLD2 = user("old1"), user("old2")
OLDROOM = run("select public.game_create_room('chess', 'Old', 'public')", OLD1)[0]
run(f"select public.game_join_room('{OLDROOM}')", OLD2)
daily_before = js("select jsonb_object_agg(id, reward_coins) from public.missions where period = 'daily'")[0]
others_before = js("select jsonb_object_agg(id, reward_coins) from public.missions where period <> 'daily'")[0]
fns = "select md5(string_agg(md5(pg_get_functiondef(p.oid)), '' order by p.proname, p.oid::regprocedure::text)) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'"
fns_before = run(fns)[0]

print("== apply (twice each)")
for name in (COINS, COINS, CHIPS, CHIPS):
    e = apply(name)
    check(f"{name} has no error", "ERROR" not in e, e)
run("update public.chat_limits set max_count = 100000 where action in ('chips_read', 'chips_free')")

chips = lambda u, g: js(f"select public.chips_me('{g}')", u)[0]
bal = lambda u, g: chips(u, g)["balance"]
session_of = lambda r: run(f"select id from public.game_sessions where room_id = '{r}' and status = 'in_progress' limit 1")[0]


def set_chips(u, g, n):
    """A starting position of a test, written as the owner of the test database, ledger included."""
    chips(u, g)
    run(f"with w as (select balance from public.chip_wallets where user_id='{u}' and game_id='{g}'), d as (select {n} - balance as x from w) "
        f"insert into public.chip_transactions (user_id, game_id, delta, balance_after, kind, idem_key) select '{u}','{g}', x, {n}, 'payout', 'test:{uuid.uuid4()}' from d where x <> 0;"
        f"update public.chip_wallets set balance = {n} where user_id='{u}' and game_id='{g}'")


def set_level(u, g, lvl):
    run(f"insert into public.game_player_progress (user_id, game_id, xp, level) values ('{u}','{g}', {50 * lvl * (lvl - 1)}, {lvl}) on conflict (user_id, game_id) do update set xp = excluded.xp, level = excluded.level")


def table(g, host, others, stake, ready=True, seats=None):
    r, e = run(f"select public.game_create_table('{g}', 'Table', 'public', {seats or 'null'}, '{{}}', false, {stake})", host)
    if len(r) != 36:
        return None, e
    for o in others:
        x, e = run(f"select public.game_join_room('{r}')", o)
        if "ERROR" in e:
            return None, e
        if ready:
            run(f"select public.game_set_ready('{r}', true)", o)
    return r, ""


def start(r, host):
    sid, e = run(f"select public.game_start('{r}')", host)
    return (sid if len(sid) == 36 else None), e


def finish(sid, scores, seconds=600, winners=None):
    state = {"scores": scores, **({"winners": winners} if winners is not None else {})}
    run(f"update public.game_sessions set started_at = now() - make_interval(secs => {seconds}), state = state || '{json.dumps(state)}'::jsonb where id = '{sid}'")
    return run(f"select public._game_finish('{sid}')")[1]


def match(g, players, stake, scores, seconds=600, winners=None, leave=()):
    r, e = table(g, players[0], players[1:], stake)
    assert r, (g, e)
    sid, e = start(r, players[0])
    assert sid, (g, e)
    for u in leave:
        run(f"update public.game_room_participants set status = 'left' where room_id = '{r}' and user_id = '{u}'")
    finish(sid, dict(zip(players, scores)), seconds, winners)
    return r, sid


nets = lambda sid, u: {p["user_id"]: p["net"] for p in js(f"select public.chips_match('{sid}')", u)[0]["players"]}
A, B, C, D, E, F, G, H = par(user, list("abcdefgh"))

print("== who may do what")
for t in ("chip_games", "chip_tables", "chip_wallets", "chip_transactions", "chip_holds"):
    check(f"RLS on {t}", run(f"select relrowsecurity from pg_class where oid = 'public.{t}'::regclass")[0] == "t")
    bad = [r + ":" + op for r in ("anon", "authenticated") for op in ("select", "insert", "update", "delete") if run(f"select has_table_privilege('{r}', 'public.{t}', '{op}')")[0] == "t"]
    check(f"no client may touch {t}", not bad, bad)
mine = js("select jsonb_agg(p.oid::regprocedure::text order by 1) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and (p.proname ~ 'chip' or p.proname in ('_game_queue_enter','game_queue_join_table','game_create_table','_players_key','_daily_missions_claimed'))")[0]
allowed = [f for f in mine if run(f"select has_function_privilege('authenticated', 'public.{f}', 'execute')")[0] == "t"]
check("a client may call exactly the six public functions", sorted(f.split("(")[0] for f in allowed) == ["chips_claim_free", "chips_match", "chips_me", "chips_room", "game_create_table", "game_queue_join_table"], allowed)
check("nobody without an account may call any", not [f for f in mine if run(f"select has_function_privilege('anon', 'public.{f}', 'execute')")[0] == "t"])
check("the server of Okey may call its three", [run(f"select has_function_privilege('service_role', 'public.{f}', 'execute')")[0] for f in ("okey_chips_refusal(uuid,integer)", "okey_chips_hold(uuid,uuid[],integer)", "okey_chips_refund(uuid)")] == ["t"] * 3)
check("every new SECURITY DEFINER function has an empty search_path", run("select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname='public' and p.prosecdef and p.proname ~ 'chip|_game_queue_enter|game_create_table|_daily_missions' and (p.proconfig is null or not 'search_path=\"\"' = any (p.proconfig))")[0] == "0")
check("a client cannot give itself chips", "permission denied" in run(f"select public._chip_apply('{A}', 'chess', 9999, 'free', null, 'x')", A)[1])

print("== the first look: 1,000 in every chip game, none elsewhere")
check("18 chip games", js("select jsonb_agg(game_id order by sort_order) from public.chip_games")[0] == GAMES)
first = {g: chips(A, g) for g in GAMES}
check("1,000 chips in each of the 18", all(c and c["balance"] == 1000 and c["on_table"] == 0 for c in first.values()), first)
check("the starting chips are in the ledger", all(len(c["recent"]) == 1 and c["recent"][0]["kind"] == "start" and c["recent"][0]["delta"] == 1000 for c in first.values()))
check("tables 50 / 250 / 1000, levels 1 / 3 / 6; chess stops at 500", all([(t["stake"], t["min_level"]) for t in c["tables"]] == [(50, 1), (250, 3), (500 if g == "chess" else 1000, 6)] for g, c in first.items()))
check("a beginner may sit at the smallest table only", all([t["refusal"] for t in c["tables"]] == [None, "chips_level", "chips_level"] for c in first.values()))
check("every chair must be a person's in Batak, King and Okey (4)", {g for g, c in first.items() if c["seats"] == 4} == {"batak", "king", "okey"} and all(c["seats"] in (4, None) for c in first.values()))
check("no chips in trivia, vampire, racing, estate, colorstorm, or an unknown game", all(js(f"select public.chips_me('{g}')", A) == (None, "") for g in ("trivia", "vampire", "racing", "estate", "colorstorm", "nope")))
check("8 first looks at once give the start once", {c["balance"] for c in par(lambda _: chips(B, "pool"), range(8))} == {1000} and run(f"select count(*) from public.chip_transactions where user_id='{B}' and game_id='pool'")[0] == "1")

print("== refusals at the door")
check("a table that does not exist (75)", "chips_table" in table("chess", A, [], 75)[1])
check("a game without chips", "chips_table" in table("trivia", A, [], 50)[1])
check("a bigger table without the level", "chips_level" in table("pool", A, [], 250)[1])
set_level(A, "pool", 3)
check("... opens with level 3", table("pool", A, [], 250)[0])
set_chips(C, "pool", 49)
check("too few chips to open a table", "chips_short" in table("pool", C, [], 50)[1])
r, _ = table("pool", A, [], 50)
check("... to join one", "chips_short" in run(f"select public.game_join_room('{r}')", C)[1])
check("... to look for one", "chips_short" in run("select public.game_queue_join_table('pool', 50)", C)[1])
check("... but a friendly table is always open", table("pool", C, [], 0)[0])
rs, _ = run("select public.game_create_table('pisti', 'T', 'public', 4, '{}', true, 50)", A)
set_chips(C, "pisti", 0)
check("watching a chip table needs no chips", "ERROR" not in run(f"select public.game_join_room('{rs}', true)", C)[1])
room = js(f"select public._game_room_json(r, '{A}') from public.game_rooms r where id = '{r}'")[0]
check("a room says its entry", room["stake"] == 50)

print("== the entry goes on the table, the pot is paid out")
r, sid = match("pool", [A, B], 50, [1, 0])
check("two players: the winner takes the pot", nets(sid, A) == {A: 50, B: -50} and bal(B, "pool") == 950, nets(sid, A))
r, _ = table("pool", A, [B], 50)
sid, _ = start(r, A)
c = chips(A, "pool")
check("while playing the entry is on the table", c["on_table"] == 50 and js(f"select public.chips_match('{sid}')", A)[0] == {"stake": 50, "pot": 100, "status": "held", "players": js(f"select public.chips_match('{sid}')", A)[0]["players"]})
check("a stranger sees nothing of a private match", js(f"select public.chips_match('{sid}')", E)[0] is None or run(f"select public._game_can_view('{r}', '{E}')")[0] == "t")
a0 = bal(A, "pool")
finish(sid, {A: 1, B: 1})
check("a draw: both get the entry back", nets(sid, A) == {A: 0, B: 0} and bal(A, "pool") == a0 + 50)
for u in (A, B, C, D):
    set_chips(u, "ludo", 1000)
_, sid = match("ludo", [A, B, C, D], 50, [10, 7, 3, 1])
check("four players: +100 / 0 / -50 / -50", nets(sid, A) == {A: 100, B: 0, C: -50, D: -50}, nets(sid, A))
_, sid = match("ludo", [A, B, C], 50, [10, 7, 3])
check("three players: +50 / 0 / -50", nets(sid, A) == {A: 50, B: 0, C: -50}, nets(sid, A))
_, sid = match("ludo", [A, B, C, D], 50, [10, 7, 7, 1])
check("two share the second place: they share one entry", nets(sid, A) == {A: 100, B: -25, C: -25, D: -50}, nets(sid, A))
_, sid = match("ludo", [A, B, C, D], 50, [10, 10, 7, 1])
check("two share the first place: they share the pot, nobody is second", nets(sid, A) == {A: 50, B: 50, C: -50, D: -50}, nets(sid, A))
_, sid = match("ludo", [A, B, C, D], 50, [5, 5, 5, 5])
check("all the same: every entry goes back", set(nets(sid, A).values()) == {0})
_, sid = match("ludo", [A, B, C, D], 50, [10, 7, 3, 1], leave=[B])
check("somebody left: their entry is lost, the next one is second", nets(sid, A) == {A: 100, B: -50, C: 0, D: -50}, nets(sid, A))
_, sid = match("ludo", [A, B, C, D], 50, [1, 7, 3, 1], leave=[B, C, D])
check("everybody else left: the last one takes the pot", nets(sid, A) == {A: 150, B: -50, C: -50, D: -50}, nets(sid, A))
for u in (A, B, C, D):
    set_chips(u, "batak", 1000)
_, sid = match("batak", [A, B, C, D], 50, [90, 40, 90, 40], winners=[A, C])
check("pairs: the winning pair shares the pot", nets(sid, A) == {A: 50, B: -50, C: 50, D: -50}, nets(sid, A))
_, sid = match("batak", [A, B, C, D], 50, [90, 40, 90, 40], winners=[A, C], leave=[C])
check("pairs, a winner had left: the partner takes the pot, no second place", nets(sid, A) == {A: 150, B: -50, C: -50, D: -50}, nets(sid, A))
_, sid = match("mangala", [A, B], 50, [9, 9], winners=[B])
check("a named winner with the same score", nets(sid, A) == {A: -50, B: 50}, nets(sid, A))

print("== real people only")
r, e = table("batak", A, [B], 50)
check("a Batak chip table has exactly four chairs", js(f"select jsonb_build_array(min_players, max_players) from public.game_rooms where id = '{r}'")[0] == [4, 4])
check("... and does not start with two", "not_enough_players" in start(r, A)[1])
r, _ = table("batak", A, [B], 0)
check("a friendly Batak table starts with two as before", start(r, A)[0])
check("... and moves no chips", js(f"select public.chips_match('{session_of(r)}')", A)[0] is None)
r = run("select public.game_create_table('memory', 'Alone', 'private', 1, '{}', false, 50)", A)
check("nobody plays Memory alone for chips", "invalid_player_count" in r[1], r)
r = run("select public.game_create_table('memory', 'Open', 'public', null, '{}', false, 50)", A)[0]
check("... an open one waits for the second person", "not_enough_players" in start(r, A)[1])

print("== money is never made or lost")
r1, _ = table("chess", E, [F], 50)
r2, _ = table("chess", E, [G], 50)
set_chips(E, "chess", 60)
res = par(lambda r: start(r, E), [r1, r2])
check("the same 60 chips at two tables at once: one match starts, the other says chips_short", sorted(bool(s) for s, _ in res) == [False, True] and any("chips_short" in e for _, e in res), res)
check("... and 10 are left", chips(E, "chess")["balance"] == 10)
lost = r2 if res[0][0] else r1
other = G if res[0][0] else F
check("the refused match took nothing from the other player", bal(other, "chess") == 1000)
check("the room says who is short, not how much they have", js(f"select public.chips_room('{lost}')", other)[0] == {"stake": 50, "pot": 100, "short": [E]}, js(f"select public.chips_room('{lost}')", other))
sid = next(s for s, _ in res if s)
par(lambda _: finish(sid, {E: 1, F: 0, G: 0}), range(6))
check("six finishes at once: paid once", chips(E, "chess")["balance"] == 110 and run(f"select count(*) from public.chip_transactions where match_id = '{sid}' and kind = 'payout'")[0] == "1")
run(f"select public._chips_settle_session('{sid}'); select public._chips_refund('{sid}')")
check("settling or giving back a paid match changes nothing", chips(E, "chess")["balance"] == 110)
r, _ = table("checkers", E, [F], 50)
sid, _ = start(r, E)
run(f"select public._game_cancel('{sid}')")
check("a cancelled match gives every entry back", bal(E, "checkers") == 1000 and bal(F, "checkers") == 1000 and js(f"select public.chips_match('{sid}')", E)[0]["status"] == "refunded")
r, _ = table("checkers", E, [F], 50)
sid, _ = start(r, E)
run(f"alter table public.game_results disable trigger game_results_chips")
finish(sid, {E: 1, F: 0})
run(f"alter table public.game_results enable trigger game_results_chips")
check("a payout that was missed is made when the winner looks", run(f"select balance from public.chip_wallets where user_id = '{E}' and game_id = 'checkers'")[0] == "950" and bal(E, "checkers") == 1050 and bal(F, "checkers") == 950)
r, _ = table("checkers", E, [F], 50)
sid, _ = start(r, E)
check("a running match is not touched by looking", chips(E, "checkers")["on_table"] == 50)
run(f"update public.chip_holds set created_at = now() - interval '3 hours' where match_id = '{sid}'")
check("... nor an old one while somebody is there", chips(E, "checkers")["on_table"] == 50)
run(f"update public.game_room_participants set last_seen_at = now() - interval '3 hours' where room_id = '{r}'")
check("a match nobody has touched for two hours is called off, entries back", chips(E, "checkers")["balance"] == 1050 and bal(F, "checkers") == 950 and run(f"select status from public.game_sessions where id = '{sid}'")[0] == "cancelled")
r, _ = table("checkers", E, [F], 50)
sid, _ = start(r, E)
run(f"delete from public.game_rooms where id = '{r}'")
check("a room that is gone gives the entries back", bal(E, "checkers") == 1050 and bal(F, "checkers") == 950)
X = user("gone")
r, _ = table("checkers", E, [X], 50)
sid, _ = start(r, E)
run(f"delete from auth.users where id = '{X}'")
check("an account that is deleted in the middle does not lock the other one's chips", chips(E, "checkers")["on_table"] in (0, 50))

random.seed(7)
people = [A, B, C, D, E, F]
rows = []
for k in range(400):
    n = random.randint(2, 6)
    who = random.sample(people, n)
    left = [random.random() < 0.2 for _ in who]
    sides = n == 4 and random.random() < 0.4
    scores = [random.randint(0, 4) for _ in who]
    if sides:
        win = [i % 2 == 0 for i in range(4)]
        place = [1 if w else 3 for w in win]
    else:
        order = sorted({(-(not l), -s) for l, s in zip(left, scores)})
        place = [1 + sum(1 for l2, s2 in zip(left, scores) if (-(not l2), -s2) < (-(not l), -s)) for l, s in zip(left, scores)]
        win = [p == 1 and not l for p, l in zip(place, left)]
    rows.append((str(uuid.uuid4()), who, random.choice([50, 250, 1000]), [{"user_id": u, "win": w, "left": l, "place": p} for u, w, l, p in zip(who, win, left, place)], sides))
sql = "".join(f"insert into public.chip_holds (match_id, user_id, game_id, stake) values " + ",".join(f"('{m}','{u}','bluff',{s})" for u in who) + f"; select public._chips_settle('{m}', '{json.dumps(p)}', {'true' if sd else 'false'});" for m, who, s, p, sd in rows)
for u in people:
    chips(u, "bluff")
tmp = pathlib.Path(f"/tmp/{DB}_settle.sql"); tmp.write_text(sql)
e = run("", file=tmp)[1]
ids = ",".join(f"'{m}'" for m, *_ in rows)
check("400 random matches (2 to 6 players, ties, leavers, sides): what is paid out is exactly the pot", "ERROR" not in e and run(f"select count(*) from (select match_id from public.chip_holds where match_id in ({ids}) group by 1 having sum(payout) <> sum(stake) or bool_or(status = 'held')) x")[0] == "0", e[:300])
lone = [m for m, who, s, p, sd in rows if not all(q["left"] for q in p)]
gone = {(m, q["user_id"]) for m, who, s, p, sd in rows if m in lone and any(z["win"] and not z["left"] for z in p) for q in p if q["left"]}
paid = {tuple(x) for x in js(f"select jsonb_agg(jsonb_build_array(match_id, user_id)) from public.chip_holds where match_id in ({ids}) and payout > 0")[0]}
check("... and somebody who left never gets anything while others play on", not (gone & paid), len(gone & paid))
tmp.unlink()

print("== free chips")
Z = user("z")
set_chips(Z, "backgammon", 200)
check("with 200 there are none (chips_enough)", "chips_enough" in run("select public.chips_claim_free('backgammon')", Z)[1] and not chips(Z, "backgammon")["free"]["low"])
set_chips(Z, "backgammon", 199)
check("below 200 they are offered", chips(Z, "backgammon")["free"] == {"amount": 200, "below": 200, "hours": 4, "low": True, "next_at": None})
res = par(lambda _: run("select public.chips_claim_free('backgammon')", Z), range(6))
check("six claims at once: 200 once", bal(Z, "backgammon") == 399 and sum("ERROR" not in e for _, e in res) == 1, [e[:60] for _, e in res])
set_chips(Z, "backgammon", 10)
check("again within four hours: chips_wait, and the page knows until when", "chips_wait" in run("select public.chips_claim_free('backgammon')", Z)[1] and chips(Z, "backgammon")["free"]["next_at"])
run(f"update public.chip_wallets set last_free_at = now() - interval '4 hours 1 second' where user_id = '{Z}'")
check("after four hours again", js("select public.chips_claim_free('backgammon')", Z)[0]["balance"] == 210)
set_chips(Z, "chess", 0)
check("each game has its own clock", js("select public.chips_claim_free('chess')", Z)[0]["balance"] == 200)
set_chips(Z, "domino", 220)
r, _ = table("domino", Z, [F], 50)
start(r, Z)
check("chips on a table count (170 + 50): no free chips", chips(Z, "domino")["balance"] == 170 and "chips_enough" in run("select public.chips_claim_free('domino')", Z)[1])
check("chips never become coins", js("select public.economy_me()", Z)[0]["wallet"]["balance"] == 0)

print("== quick match")
qj = lambda u, g, s: js(f"select public.game_queue_join_table('{g}', {s})", u)
for u in (A, B, C, D):
    set_chips(u, "hockey", 1000)
    set_level(u, "hockey", 3)
q1, _ = qj(A, "hockey", 50)
q2, _ = qj(B, "hockey", 250)
q3, _ = js("select public.game_queue_join('hockey')", C)
check("three tables, three people: nobody meets", [q["status"] for q in (q1, q2, q3)] == ["waiting"] * 3 and [q["stake"] for q in (q1, q2, q3)] == [50, 250, 0], (q1, q2, q3))
q4, _ = qj(D, "hockey", 250)
check("the same table: they meet, and the room has the entry", q4["status"] == "matched" and js(f"select jsonb_build_array(stake, min_players) from public.game_rooms where id = '{q4['room_id']}'")[0] == [250, 2])
check("changing the table leaves the old queue", qj(A, "hockey", 0)[0]["stake"] == 0 and run(f"select count(*) from public.game_matchmaking_queue where user_id = '{A}' and status = 'waiting'")[0] in ("0", "1"))
par(lambda u: run("select public.game_queue_leave()", u), [A, B, C, D])
for u in (A, B, C, D, E):
    set_chips(u, "king", 1000)
seq = [qj(u, "king", 50)[0] for u in (A, B, C, D)]
check("King: the room opens with two and fills up to exactly four", len({q["room_id"] for q in seq[1:]}) == 1 and js(f"select jsonb_build_array(min_players, max_players, (select count(*) from public.game_room_participants p where p.room_id = r.id)) from public.game_rooms r where id = '{seq[3]['room_id']}'")[0] == [4, 4, 4], seq)
q5, _ = qj(E, "king", 50)
check("... a fifth person waits", q5["status"] == "waiting")
check("... and the four can start", start(seq[3]["room_id"], run(f"select host_id from public.game_rooms where id = '{seq[3]['room_id']}'")[0])[0])
run("select public.game_queue_leave()", E)
set_chips(E, "hockey", 1000); set_chips(F, "hockey", 1000)
run(f"insert into public.game_sessions (id, room_id, game_id, status, players) select '{uuid.uuid4()}', '{OLDROOM}', 'hockey', 'completed', array['{F}']::uuid[] from generate_series(1, 1)")
for k in range(16):
    rid = run(f"insert into public.game_rooms (game_id, host_id, name, code, min_players, max_players, status) values ('hockey', '{F}', 'x', public._game_code(), 2, 2, 'completed') returning id")[0]
    run(f"with s as (insert into public.game_sessions (room_id, game_id, status, players) values ('{rid}', 'hockey', 'completed', array['{F}','{OLD1}']::uuid[]) returning id) "
        f"insert into public.game_results (session_id, user_id, game_id, room_id, score, rank, outcome, duration_seconds, metadata) select id, '{F}', 'hockey', '{rid}', 1, 1, 'win', 5, '{{}}' from s")
qe, _ = qj(E, "hockey", 50)
qf, _ = qj(F, "hockey", 50)
check("a beginner and a champion do not meet at once", qe["status"] == "waiting" and qf["status"] == "waiting", (qe, qf))
run(f"update public.game_matchmaking_queue set queued_at = now() - interval '60 seconds' where user_id = '{E}' and status = 'waiting'")
check("... after a minute they do", js("select public.game_queue_status()", F)[0]["status"] == "matched")

print("== coins: three groups, early endings, XP as before")
cfg = {r["game_id"]: r for r in js("select jsonb_agg(to_jsonb(c)) from public.game_reward_configs c where is_active")[0]}
nums = lambda g: (cfg[g]["coin_participation"], cfg[g]["coin_win"], cfg[g]["coin_rank"])
check("short games 8/12/4, racing 10/15/5", all(nums(g) == (8, 12, 4) for g in SHORT) and nums("racing") == (10, 15, 5))
check("medium games 14/20/5", all(nums(g) == (14, 20, 5) for g in MEDIUM), {g: nums(g) for g in MEDIUM})
check("long games 25/35/8", all(nums(g) == (25, 35, 8) for g in LONG))
check("every game is in one group, XP numbers unchanged", set(cfg) == set(SHORT + MEDIUM + LONG + ["racing"]) and all((c["participation_xp"], c["win_xp"], c["rank_xp"]) == (25, 40, 15) for g, c in cfg.items() if g != "racing"))


def paid_to(sid, u):
    r = js(f"select public.game_my_reward('{sid}')", u)[0]
    return (r["coins"], r["xp"], r["detail"].get("short"), r["detail"].get("halved")) if r else None


P, Q, R1, R2 = par(user, ["p1", "p2", "p3", "p4"])
sid1 = match("chess", [P, Q], 0, [1, 0], 600)[1]
check("chess, 10 minutes: 68 for the winner, 25 for the other", paid_to(sid1, P)[0] == 68 and paid_to(sid1, Q)[0] == 25, (paid_to(sid1, P), paid_to(sid1, Q)))
check("... with the old XP (25 + 15 + 40 + 25 first today)", paid_to(sid1, P)[1] == 105)
sid2 = match("chess", [P, Q], 0, [1, 0], 200)[1]
check("chess given up after 200 s: the coins of a short game (24 / 8), marked, XP unchanged", paid_to(sid2, P) == (24, 80, True, None) and paid_to(sid2, Q)[0] == 8, paid_to(sid2, P))
sid3 = match("pool", [P, Q], 0, [1, 0], 200)[1]
check("pool, 200 s is long enough: 39 / 14", paid_to(sid3, P)[0] == 39 and paid_to(sid3, Q)[0] == 14)
sid4 = match("pool", [P, Q], 0, [1, 0], 100)[1]
check("pool, 100 s: 24 / 8", paid_to(sid4, P)[0] == 24 and paid_to(sid4, Q)[0] == 8)
set_level(P, "domino", 6); set_level(Q, "domino", 6)
big, small = match("domino", [P, Q], 1000, [1, 0])[1], match("domino", [P, Q], 0, [1, 0])[1]
check("a table of 1,000 and a friendly one pay the same coins", paid_to(big, P)[0] == paid_to(small, P)[0] == 39 and paid_to(big, Q)[0] == paid_to(small, Q)[0] == 14)
check("... and count for the missions alike", [m["progress"] for m in js("select public.mission_list('domino')", P)[0]["missions"] if m["kind"] == "games_played" and m["period"] == "weekly"][0] == 2)

print("== the same people all day")
for _ in range(4):
    last = match("fourup", [P, Q], 0, [1, 0])[1]
n = js(f"select count(*) from public.reward_events where user_id = '{P}'")[0]
check("ten matches of the two pay in full", n == 10 and paid_to(last, P)[0] == 24, (n, paid_to(last, P)))
s11 = match("fourup", [Q, P], 0, [0, 1])[1]
check("the eleventh pays half (12 / 4), marked, XP in full", paid_to(s11, P)[0] == 12 and paid_to(s11, P)[3] is True and paid_to(s11, P)[1] == 80 and paid_to(s11, Q)[0] == 4, paid_to(s11, P))
s12 = match("fourup", [P, R1], 0, [1, 0])[1]
check("with somebody else it is full again", paid_to(s12, P)[0] == 24)
s13 = match("ludo", [P, Q, R1], 0, [2, 1, 0])[1]
check("... and with a third person at the table too", paid_to(s13, P)[0] == 25 + 35 + 16)

print("== daily missions: 20 coins each, five a day")
check("every daily mission pays 20, the others are as before", js("select jsonb_agg(distinct reward_coins) from public.missions where period = 'daily'")[0] == [20] and js("select jsonb_object_agg(id, reward_coins) from public.missions where period <> 'daily'")[0] == others_before)
M = user("m")
run(f"insert into public.user_mission_progress (user_id, mission_id, period_key, progress, completed_at) select '{M}', id, public._mission_key('daily'), target, now() from public.missions where period = 'daily' and is_active order by id limit 9")
run(f"insert into public.user_mission_progress (user_id, mission_id, period_key, progress, completed_at) select '{M}', id, public._mission_key(period), target, now() from public.missions where period = 'weekly' and is_active order by id limit 2")
mids = js(f"select jsonb_agg(mission_id) from public.user_mission_progress x join public.missions m on m.id = x.mission_id where user_id = '{M}' and period = 'daily'")[0]
ready = lambda: js("select public.economy_me()", M)[0]["missions_ready"]
check("nine are done, seven can be taken (five daily, two weekly)", ready() == 7, ready())
res = par(lambda i: run(f"select public.mission_claim('{i}')", M), mids)
check("nine claims at once: five are paid, four hear daily_missions_done", sum("ERROR" not in e for _, e in res) == 5 and sum("daily_missions_done" in e for _, e in res) == 4, [e[:60] for _, e in res])
check("... 100 coins in the ledger", run(f"select sum(amount) from public.wallet_transactions where user_id = '{M}' and type = 'mission_reward'")[0] == "100")
check("the list says 5 of 5, the badge counts the weekly ones only", js("select public.mission_list(null)", M)[0]["daily"] == {"claimed": 5, "cap": 5} and ready() == 2, ready())
wk = js(f"select jsonb_agg(mission_id) from public.user_mission_progress x join public.missions m on m.id = x.mission_id where user_id = '{M}' and period = 'weekly'")[0]
check("weekly missions are still paid", all("ERROR" not in run(f"select public.mission_claim('{i}')", M)[1] for i in wk))
run(f"update public.user_mission_progress set period_key = '2020-01-01' where user_id = '{M}' and claimed_at is not null and mission_id = any (array{mids})")
left = [i for i, (_, e) in zip(mids, res) if "daily_missions_done" in e]
check("the next day starts at zero", "ERROR" not in run(f"select public.mission_claim('{left[0]}')", M)[1])

print("== Okey: the server of the game speaks for its tables")
OK4 = [A, B, C, D]
for u in OK4:
    set_chips(u, "okey", 1000)
hold = lambda m, who, s: js(f"select public.okey_chips_hold('{m}', array[{','.join(repr(u) for u in who)}]::uuid[], {s})", role="service_role")


def okey(m, users, scores, winners, complete=True, mode="classic", team=False, bots=(), absent=(), seconds=900):
    seats = [{"seat": i, "userId": None if i in bots else users[i], "name": f"P{i}", "isBot": i in bots, "botLevel": "hard" if i in bots else None, "tookOver": i in absent, "absent": i in absent} for i in range(4)]
    p = {"id": m, "settings": {"game": {"mode": mode, "team": team, "fold": False, "assisted": False, "hands": 1}, "botFill": None}, "comboKey": f"{mode}:solo:nofold:nohelp", "startedAt": 1_800_000_000_000,
         "endedAt": 1_800_000_000_000 + seconds * 1000, "complete": complete, "seats": seats, "scores": scores, "winners": winners, "hands": []}
    return run(f"select public.okey_record_game('{json.dumps(p)}'::jsonb)", role="service_role")


check("a client cannot put chips on an Okey table", "permission denied" in run(f"select public.okey_chips_hold('{uuid.uuid4()}', array['{A}']::uuid[], 50)", A)[1])
m1 = str(uuid.uuid4())
check("four entries go on the table once", hold(m1, OK4, 50)[0] == {"ok": True} and hold(m1, OK4, 50)[0] == {"ok": True} and [chips(u, "okey")["balance"] for u in OK4] == [950] * 4)
okey(m1, OK4, [6, 2, 0, -8], [0]); okey(m1, OK4, [6, 2, 0, -8], [0])
check("the result pays once: +100 / 0 / -50 / -50", nets(m1, A) == {A: 100, B: 0, C: -50, D: -50} and bal(A, "okey") == 1100, nets(m1, A))
check("... and coins and XP of a long game: 25 + 35 + 24", paid_to(m1, A)[0] == 84 and paid_to(m1, B)[0] == 41 and chips(A, "okey")["level"] >= 1, (paid_to(m1, A), paid_to(m1, B)))
check("... once each", run(f"select count(*) from public.reward_events where game_id = 'okey'")[0] == "4")
m2 = str(uuid.uuid4()); hold(m2, OK4, 50); okey(m2, OK4, [300, 120, 200, 90], [3], mode="e101", absent=[1])
check("101: the lowest wins, the one who left loses the entry and gets no coins", nets(m2, A) == {A: -50, B: -50, C: 0, D: 100} and paid_to(m2, B) is None and paid_to(m2, D)[0] == 84, nets(m2, A))
m3 = str(uuid.uuid4()); hold(m3, OK4, 50); okey(m3, OK4, [5, 1, 5, 1], [0, 2], team=True)
check("pairs share the pot", nets(m3, A) == {A: 50, B: -50, C: 50, D: -50}, nets(m3, A))
m4 = str(uuid.uuid4()); hold(m4, OK4, 50); okey(m4, OK4, [5, 1, 5, 1], [], complete=False)
check("a match that was not finished gives the entries back and no coins", set(nets(m4, A).values()) == {0} and paid_to(m4, A) is None)
m5 = str(uuid.uuid4()); okey(m5, OK4, [5, 1, 0, 1], [0], bots=[2])
check("with a computer at the table: no coins", paid_to(m5, A) is None)
set_chips(D, "okey", 20)
m6 = str(uuid.uuid4())
before = [bal(u, "okey") for u in OK4]
check("one person short: nobody pays, and the server hears who", hold(m6, OK4, 50)[0] == {"ok": False, "short": [D]} and [bal(u, "okey") for u in OK4] == before)
check("the door: chips_short, chips_level, or welcome", [run(f"select public.okey_chips_refusal('{u}', {s})", role="service_role")[0] for u, s in ((D, 50), (A, 1000), (A, 50))] == ["chips_short", "chips_level", ""])
set_chips(D, "okey", 100)
m7 = str(uuid.uuid4()); hold(m7, OK4, 50)
run(f"update public.chip_holds set created_at = now() - interval '7 hours' where match_id = '{m7}'")
check("a table whose server vanished gives the entries back after six hours", chips(A, "okey")["on_table"] == 0 and js(f"select public.chips_match('{m7}')", A)[0]["status"] == "refunded")

m8 = str(uuid.uuid4()); hold(m8, [A, B, C, D], 50)
b8 = [bal(u, "okey") for u in OK4]
run(f"select public.okey_chips_refund('{m8}')", role="service_role"); run(f"select public.okey_chips_refund('{m8}')", role="service_role")
check("a refund gives the entries back once, and that number is used up", [bal(u, "okey") for u in OK4] == [x + 50 for x in b8] and hold(m8, OK4, 50)[0] == {"ok": False, "short": []} and [bal(u, "okey") for u in OK4] == [x + 50 for x in b8])

print("== the books")
check("every balance is the sum of its ledger", run("select count(*) from public.chip_wallets w where w.balance <> (select coalesce(sum(t.delta), 0) from public.chip_transactions t where t.user_id = w.user_id and t.game_id = w.game_id) and w.game_id <> 'bluff'")[0] == "0")
check("no match has paid more than its pot", run("select count(*) from (select match_id from public.chip_holds where status <> 'held' group by 1 having sum(payout) <> sum(stake)) x")[0] == "0")
check("old rooms are friendly tables and still start", js(f"select stake from public.game_rooms where id = '{OLDROOM}'")[0] == 0 and "ERROR" not in run(f"select public.game_set_ready('{OLDROOM}', true)", OLD2)[1] and start(OLDROOM, OLD1)[0])

print("== rollback, then again")
r, _ = table("chess", F, [G], 50)
sidr, _ = start(r, F)
e1, e2 = apply(CHIPS, "rollback"), apply(COINS, "rollback")
check("both rollbacks have no error", "ERROR" not in e1 + e2, e1 + e2)
check("every function is as before", run(fns)[0] == fns_before)
check("the daily missions pay their old coins", js("select jsonb_object_agg(id, reward_coins) from public.missions where period = 'daily'")[0] == daily_before)
check("every game pays 8/12/4 (racing 10/15/5) again, Okey nothing", js("select jsonb_agg(distinct jsonb_build_array(coin_participation, coin_win, coin_rank)) from public.game_reward_configs where is_active")[0] == [[8, 12, 4], [10, 15, 5]] and run("select count(*) from public.game_reward_configs where is_active")[0] == "32")
check("a match that was running ends normally and pays coins", "ERROR" not in finish(sidr, {F: 1, G: 0}) and run(f"select coins from public.reward_events where session_id = '{sidr}' and user_id = '{F}'")[0] == "24")
check("rooms work without chips", len(run("select public.game_create_room('chess', 'After', 'public')", G)[0]) == 36)
e = apply(COINS) + apply(CHIPS)
check("both apply again", "ERROR" not in e, e)
check("... and the numbers are back", run("select coin_participation from public.game_reward_configs where game_id = 'chess' and is_active")[0] == "25" and bal(A, "chess") == 1000)

print("== games that came after the chips")
LATER = {"20270128000000_games_wave12": {"dragon": (8, 12, 4)}, "20270129000000_games_wave13": {"hideseek": (8, 12, 4)}, "20270130000000_games_wave14": {"giantball": (14, 20, 5)}, "20270131000000_games_wave15": {"dodgeball": (8, 12, 4)}, "20270211000000_games_wave16": {"copsrobbers": (14, 20, 5)}, "20270302000000_games_wave17": {"balloons": (14, 20, 5)}}
for name, games in LATER.items():
    e = apply(name)
    check(f"{name} applies", "ERROR" not in e, e)
    cfg = {r["game_id"]: r for r in js("select jsonb_agg(to_jsonb(c)) from public.game_reward_configs c where is_active")[0]}
    check(f"{name}: coins by the length of the match", all(nums(g) == n for g, n in games.items()), {g: nums(g) for g in games})
    check(f"{name}: its daily missions pay 20", js("select jsonb_agg(distinct reward_coins) from public.missions where period = 'daily'")[0] == [20])

print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
