# Writing during a match and gifts at the table: 20270311000000_match_talk.sql (+ rollback) against a LOCAL throwaway Postgres 16 with every other migration applied.
# Not for production.
# Setup: createdb -h /tmp -p 5544 -U postgres -T template0 -E UTF8 --locale=C.UTF-8 mtk && python3 local_match_talk.py mtk
import json, pathlib, subprocess, sys, uuid

ROOT = pathlib.Path(__file__).resolve().parent.parent
DB = sys.argv[1] if len(sys.argv) > 1 else "mtk"
PG = ["psql", "-X", "-h", "/tmp", "-p", "5544", "-U", "postgres", "-d", DB, "-At", "-v", "ON_ERROR_STOP=0"]
NAME = "20270311000000_match_talk"
passed = failed = 0


def run(sql, user=None, file=None, role=None):
    pre = ""
    if user:
        pre = f"set role authenticated; select set_config('request.jwt.claim.sub','{user}',false);"
    elif role:
        pre = f"set role {role};"
    p = subprocess.run(PG + (["-f", str(file)] if file else ["-c", pre + sql]), capture_output=True, text=True)
    out = [l for l in p.stdout.split("\n") if l != ""]
    if pre:
        out = out[2:] if user else out[1:]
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


def apply(f, folder="migrations"):
    return run("", file=ROOT / folder / f)[1]


for f in ("shim.sql", "shim_realtime.sql", "shim_chat.sql", "shim_net.sql"):
    apply(f, "verification")
# what the stand-ins leave out and Supabase has
run("alter table storage.objects add column if not exists created_at timestamptz default now(); alter table auth.users add column if not exists last_sign_in_at timestamptz")
run("do $$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if; end $$; grant usage on schema public to service_role")
for m in sorted(p.name for p in (ROOT / "migrations").glob("*.sql")):
    e = apply(m)
    assert "ERROR" not in e, (m, e)
check("applies again without an error", "ERROR" not in apply(NAME + ".sql"))

U = {n: str(uuid.uuid4()) for n in ("ali", "bora", "cem", "dora", "ekin", "fatma")}
for n, i in U.items():
    run(f"insert into auth.users (id, email, raw_user_meta_data) values ('{i}', '{n}@t.local', '{{\"username\": \"{n}_x\", \"display_name\": \"{n.title()}\"}}')")
ali, bora, cem, dora, ekin, fatma = (U[n] for n in ("ali", "bora", "cem", "dora", "ekin", "fatma"))


def room(game, people, watch=(), status="in_progress"):
    """A room with a running match; `watch` = spectators."""
    r, s = str(uuid.uuid4()), str(uuid.uuid4())
    code = "".join("ABCDEFGHJKLMNPQR"[int(c, 16)] for c in r[:6])
    ids = ",".join(f"'{u}'" for u in people)
    e = run(f"insert into public.game_rooms (id, game_id, host_id, name, code, min_players, max_players, status) values ('{r}', '{game}', '{people[0]}', 'Oda', '{code}', 1, 8, '{status}');"
            + "".join(f"insert into public.game_room_participants (room_id, user_id, role, status) values ('{r}', '{u}', '{'spectator' if u in watch else 'player'}', 'joined');" for u in [*people, *watch])
            + (f"insert into public.game_sessions (id, room_id, game_id, status, players) values ('{s}', '{r}', '{game}', 'in_progress', array[{ids}]::uuid[])" if status == "in_progress" else ""))[1]
    assert "ERROR" not in e, e
    return r, s


def say(who, r, text, cid=None):
    return run(f"select public.game_room_say('{r}', '{text}', '{cid or uuid.uuid4()}')", who)


def lines(who, r):
    v, e = js(f"select public.game_room_chat('{r}')", who)
    return [x["body"] for x in v] if v is not None else e


def talk(r, s, rule):
    return run(f"select public.game_talk_set('{r}', '{s}', $q${json.dumps(rule)}$q$::jsonb)", role="service_role")


ears = lambda who, r: js(f"select public.game_room_talk('{r}')", who)[0]
team = lambda t: {"say": t, "hear": [t], "note": "team"}

print("== who may write to whom")
run("insert into public.live_link (url, secret, enabled) values ('https://relay.example/push', repeat('x', 40), true)")
run("alter table public.live_outbox disable trigger all")
judged = run("select string_agg(id, ',' order by id) from public.games where manifest->>'voice' = 'judged'")[0]
check("the team games are judged", all(g in judged for g in ("balloons", "copsrobbers", "dodgeball", "giantball", "hideseek", "starship", "vampire")), judged)
r, s = room("pisti", [ali, bora, cem], [dora])
check("a card table: everybody writes to everybody", say(ali, r, "selam")[1] == "" and lines(bora, r) == ["selam"] and lines(dora, r) == ["selam"], (lines(bora, r), lines(dora, r)))
check("and the phone is told so", ears(ali, r) == {"judged": False, "open": True, "note": None}, ears(ali, r))
check("a stranger neither reads nor writes", "not_allowed" in say(ekin, r, "x")[1] and "not_allowed" in lines(ekin, r))

r, s = room("dodgeball", [ali, bora, cem, dora], [ekin])
check("no rule yet: nobody writes", "chat_closed" in say(ali, r, "erken")[1] and ears(ali, r) == {"judged": True, "open": False, "note": "waiting"}, ears(ali, r))
rule = {ali: team("t0"), bora: team("t1"), cem: team("t0"), dora: team("t1")}
check("only the server sets the rule", "permission denied" in run(f"select public.game_talk_set('{r}', '{s}', null)", ali)[1])
check("the server sets it", talk(r, s, rule)[0] == "t")
check("not for the match of another room", talk(str(uuid.uuid4()), s, rule)[0] == "f")
run("delete from public.live_outbox")
check("I write to my team", say(ali, r, "saga gec")[1] == "")
check("the mate reads it", lines(cem, r) == ["saga gec"], lines(cem, r))
check("I read it myself", lines(ali, r) == ["saga gec"])
check("the other side does not", lines(bora, r) == [] and lines(dora, r) == [], lines(bora, r))
check("nor does a spectator", lines(ekin, r) == [], lines(ekin, r))
hint = js("select jsonb_agg(item) from public.live_outbox")[0]
check("the hint leaves out who may not read it", len(hint or []) == 1 and set(hint[0]["x"]) == {bora, dora, ekin} and "saga" not in json.dumps(hint), hint)
check("a spectator does not write", "chat_closed" in say(ekin, r, "ben de")[1] and ears(ekin, r)["note"] == "watching", ears(ekin, r))
check("my own state, never the rule", ears(ali, r) == {"judged": True, "open": True, "note": "team"}, ears(ali, r))
check("the table is closed for phones", all("permission denied" in run(f"select * from public.{t}", ali)[1] for t in ("game_talk", "game_room_messages")))
cid = str(uuid.uuid4())
a, b = say(cem, r, "tamam", cid)[0], say(cem, r, "tamam", cid)[0]
check("the same line twice is one line", a == b and lines(ali, r) == ["saga gec", "tamam"], (a, b))
run(f"insert into public.user_blocks (blocker_id, blocked_id) values ('{ali}', '{cem}')")
check("people who blocked each other do not read each other", lines(ali, r) == ["saga gec"], lines(ali, r))
run("delete from public.user_blocks")
talk(r, s, None)
check("over: everybody again", say(bora, r, "gg")[1] == "" and "gg" in lines(ali, r) and "gg" in lines(ekin, r))
check("the team's lines stay the team's", "saga gec" not in lines(bora, r), lines(bora, r))

r, s = room("vampire", [ali, bora, cem, dora])
night = {ali: {"say": "v", "hear": ["a", "v"], "note": "pack"}, bora: {"say": "v", "hear": ["a", "v"], "note": "pack"}, cem: {"say": None, "hear": ["a"], "note": "silent"}, dora: {"say": "d", "hear": ["a", "d", "v"], "note": "out"}}
talk(r, s, night)
check("night: the vampires among themselves, the dead listens", say(ali, r, "cem")[1] == "" and lines(bora, r) == ["cem"] and lines(dora, r) == ["cem"] and lines(cem, r) == [], (lines(bora, r), lines(dora, r), lines(cem, r)))
check("a villager sleeps", "chat_closed" in say(cem, r, "kim var")[1])
check("nobody alive reads the dead", say(dora, r, "ali!")[1] == "" and "ali!" not in lines(ali, r) and "ali!" not in lines(cem, r))
r, _ = room("vampire", [ali, bora], status="waiting")
check("in the waiting room everybody writes", say(bora, r, "hazir")[1] == "" and lines(ali, r) == ["hazir"])

print("== gifts at the table")
run(f"insert into public.wallets (user_id, balance) select u, 0 from unnest(array['{ali}','{bora}']::uuid[]) u on conflict do nothing")
run(f"update public.wallets set balance = 1000 where user_id = '{ali}'")
money = lambda u: int(run(f"select balance from public.wallets where user_id = '{u}'")[0])
r, _ = room("dodgeball", [ali, bora, cem])
gift = lambda who, to, g, n, row, at=None: js(f"select public.game_gift_send('{at or r}', '{to}', '{g}', {n}, '{row}')", who)
row = str(uuid.uuid4())
before = money(bora)
run("delete from public.live_outbox")
one = gift(ali, bora, "gift_rose", 1, row)
check("to somebody who is no friend", one[0] and one[0]["balance"] == 990, one)
check("the row grows: only what is new is paid", (gift(ali, bora, "gift_rose", 7, row)[0] or {}).get("balance") == 930, money(ali))
check("the same call again costs nothing", (gift(ali, bora, "gift_rose", 7, row)[0] or {}).get("replayed") is True and money(ali) == 930)
check("a late older call costs nothing", (gift(ali, bora, "gift_rose", 3, row)[0] or {}).get("total") == 7 and money(ali) == 930)
check("it is one gift of seven", run(f"select amount || ' ' || price || ' ' || (seen_at is not null) from public.user_gifts where id = '{row}'")[0] == "7 70 true", run(f"select amount, price, seen_at from public.user_gifts where id = '{row}'"))
hints = js("select jsonb_agg(item order by id) from public.live_outbox where item->'p'->>'kind' = 'gift'")[0] or []
check("everybody at the table hears it", [h["p"]["total"] for h in hints] == [1, 7] and all("x" not in h for h in hints), hints)
check("one notification, not seven", run(f"select count(*) from public.notification_events where user_id = '{bora}' and type = 'gift_received'")[0] == "1")
check("the receiver's coins stay", money(bora) == before)
check("no daily limit: thirty rows", all((gift(ali, bora, "gift_rose", 1, uuid.uuid4())[0] or {}).get("ok") for _ in range(30)) and money(ali) == 630, money(ali))
run(f"insert into public.friendships (requester_id, addressee_id, status, responded_at) values ('{bora}','{ali}','accepted',now())")
check("and they do not use up the twenty of a day for friends", (js(f"select public.gift_send('{bora}', 'gift_rose', '{uuid.uuid4()}')", ali)[0] or {}).get("ok") is True)
have = money(ali)
poor = gift(ali, bora, "gift_rocket", 3, str(uuid.uuid4()))
check("without the coins nothing goes", poor[0] is None and money(ali) == have, poor)
check("the code the app knows", "insufficient" in poor[1] or "not_enough" in poor[1], poor)
check("not to myself, not to somebody else's table, not a negative number", all(gift(*x)[0] is None for x in [(ali, ali, "gift_rose", 1, uuid.uuid4()), (ali, ekin, "gift_rose", 1, uuid.uuid4()), (ali, bora, "gift_rose", 0, uuid.uuid4()), (ali, bora, "gift_rose", -5, uuid.uuid4()), (ekin, bora, "gift_rose", 1, uuid.uuid4())]) and money(ali) == have)
check("a row belongs to one person and one gift", "request_conflict" in gift(ali, cem, "gift_rose", 9, row)[1] and "request_conflict" in gift(ali, bora, "gift_heart", 9, row)[1])
run(f"insert into public.user_blocks (blocker_id, blocked_id) values ('{bora}', '{ali}')")
check("not to somebody who blocked me", "blocked" in gift(ali, bora, "gift_rose", 1, uuid.uuid4())[1])
run("delete from public.user_blocks")
race = subprocess.Popen(["bash", "-c", " & ".join([" ".join(PG[:-2]) + f""" -c "set role authenticated; select set_config('request.jwt.claim.sub','{ali}',false); select public.game_gift_send('{r}','{bora}','gift_rose',{n},'{(R := uuid.UUID(int=7))}')" >/dev/null 2>&1""" for n in (2, 5, 3, 5, 4)]) + " & wait"])
race.wait()
check("five calls at once: paid once", money(ali) == have - 50, (have, money(ali)))
check("the ledger and the wallet agree", run(f"select sum(price) from public.user_gifts where sender_id = '{ali}'")[0] == run(f"select -sum(amount) from public.wallet_transactions where user_id = '{ali}' and type = 'gift'")[0])
hist = js("select public.gift_history('sent', 100)", ali)[0]
check("the history says how many", any(g["amount"] == 7 and g["price"] == 70 for g in hist["gifts"]), hist)

print("== rollback")
e = apply(NAME + ".down.sql", "rollback")
check("the rollback runs", "ERROR" not in e, e)
check("the old functions are back", run("select count(*) from pg_proc where proname in ('game_gift_send', 'game_room_talk', 'game_talk_set', '_game_ears')")[0] == "0" and run("select to_regclass('public.game_talk')")[0] == "")
r, _ = room("dodgeball", [ali, bora])
check("the chat works as before", say(ali, r, "eski")[1] == "" and lines(bora, r) == ["eski"], lines(bora, r))
check("applies once more after the rollback", "ERROR" not in apply(NAME + ".sql"))
print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
