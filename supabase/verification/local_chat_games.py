# Games and gifts in a chat: 20270309000000_chat_games.sql (+ rollback) against a LOCAL throwaway Postgres 16 with every other migration applied.
# Not for production.
# Setup: createdb -h /tmp -p 5544 -U postgres -T template0 -E UTF8 --locale=C.UTF-8 cgm && python3 local_chat_games.py cgm
import json, pathlib, subprocess, sys, uuid

ROOT = pathlib.Path(__file__).resolve().parent.parent
DB = sys.argv[1] if len(sys.argv) > 1 else "cgm"
PG = ["psql", "-X", "-h", "/tmp", "-p", "5544", "-U", "postgres", "-d", DB, "-At", "-v", "ON_ERROR_STOP=0"]
NAME = "20270309000000_chat_games"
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
LATER = "20270312000000_chat_games_more"
check("applies again without an error", "ERROR" not in apply(NAME + ".sql") and "ERROR" not in apply(LATER + ".sql"))

U = {n: str(uuid.uuid4()) for n in ("ali", "bora", "cem", "dora")}
for n, i in U.items():
    run(f"insert into auth.users (id, email, raw_user_meta_data) values ('{i}', '{n}@t.local', '{{\"username\": \"{n}_x\", \"display_name\": \"{n.title()}\"}}')")
ali, bora, cem, dora = (U[n] for n in ("ali", "bora", "cem", "dora"))
run(f"insert into public.friendships (requester_id, addressee_id, status, responded_at) values ('{bora}','{ali}','accepted',now()), ('{cem}','{ali}','accepted',now())")
run("update public.chat_limits set max_count = 100000 where action in ('message_burst', 'message_minute', 'chat_game_act')")
group = js(f"select to_jsonb(public.create_group('Grup', member_ids => array['{bora}','{cem}']::uuid[]))", ali)
G = group[0]["id"] if isinstance(group[0], dict) else group[0]
d = js(f"select to_jsonb(public.start_direct_conversation('{bora}'))", ali)
D = d[0]["id"] if isinstance(d[0], dict) else d[0]
check("a chat of two and a group", bool(G) and bool(D), (group, d))
q = lambda v: "null" if v is None else "$q$" + (json.dumps(v) if isinstance(v, (dict, list)) else str(v)) + "$q$"
create = lambda who, game, chat=None, cid=None, words="🎮 Oyun": js(f"select public.chat_game_create('{chat or D}', '{game}', {q(words)}, {q(cid)})", who)
state = lambda who, m: js(f"select public.chat_game_state('{m}')", who)
call = lambda fn, who, *a: js(f"select public.{fn}({', '.join(q(x) for x in a)})", who)
judge_open = lambda who, m, act=None: js(f"select public.chat_judge_open('{who}', '{m}', {q(act)}, 0)", role="service_role")
def commit(who, m, version, step, act=None, action=None, waiting=None, now=1000):
    return js(f"select public.chat_judge_commit('{who}', '{m}', {version}, {q(act)}, {q(step)}, {q(action)}, {q(waiting)}, {now})", role="service_role")
def step(scores, done=False, winners=None, phase="play"):
    st = {"settings": {}, "engine": {"x": 1}, "gone": [], "scores": scores, "views": {**{u: {"mine": u} for u in scores}, "_": {}}}
    if winners is not None:
        st["winners"] = winners
    return {"state": st, "phase": phase, "round": 1, "deadline": None, "done": done, "event": "SHOT", "payload": {}}
def play(who, m, score):
    """One whole round of a solo game."""
    o, e = judge_open(who, m)
    assert o and "version" in o, (o, e)
    commit(who, m, o["version"], step({who: 0}))
    act = str(uuid.uuid4())
    o, e = judge_open(who, m, act)
    return commit(who, m, o["version"], step({who: score}, True), act, {"type": "putt"}, now=5000)
player = lambda c, u: next(p for p in c["players"] if p["user_id"] == u)
notes = lambda who, typ, m=None: int(run(f"select count(*) from public.notification_events where user_id = '{who}' and type = '{typ}'" + (f" and message_id = '{m}'" if m else ""))[0])
coins = lambda who: int(run(f"select coalesce(sum(amount), 0) from public.wallet_transactions where user_id = '{who}' and type = 'game_reward'")[0])

print("== starting one")
cid = str(uuid.uuid4())
m, e = create(ali, "golf", cid=cid, words="🎮 Mini Golf")
check("a message with the game's name", bool(m) and m["id"] == cid and m["content"] == "🎮 Mini Golf" and m["metadata"] == {"chat_game": 1, "game_id": "golf"}, (m, e))
check("sent twice it is one", (create(ali, "golf", cid=cid)[0] or {}).get("id") == cid and run("select count(*) from public.chat_games")[0] == "1")
check("the id of somebody else's message is refused", "conflict" in create(bora, "golf", cid=cid)[1])
check("somebody outside cannot", "not_member" in create(cem, "golf")[1])
check("a visitor cannot", "permission denied" in run(f"select public.chat_game_create('{D}', 'golf', 'x', null)", role="anon")[1])
check("a game that is none for a chat is refused", "unknown_game" in create(ali, "ludo")[1] and "unknown_game" in create(ali, "nothing")[1])
check("words are needed", "invalid_input" in create(ali, "golf", words=" ")[1] and "invalid_input" in create(ali, "golf", words="x" * 121)[1])
run("""update public.app_config set value = value || '{"games": {"golf": "off"}}' where key = 'app_gate'""")
check("a closed game cannot be started", "unknown_game" in create(ali, "golf")[1] or run("select count(*) from public.app_config where key = 'app_gate'")[0] == "0")
run("""update public.app_config set value = value - 'games' where key = 'app_gate'""")
b, e = call("chat_game_board", ali, D)
check("the board has every game and what waits for me", bool(b) and len(b["games"]) == 16 and [w["message_id"] for w in b["waiting"]] == [cid] and b["record"] == {"me": 0, "other": 0, "draws": 0}, (b, e))
check("somebody outside sees no board", "not_found" in call("chat_game_board", cem, D)[1])
for t in ("chat_games", "chat_game_plays", "chat_game_kinds"):
    check(f"{t} is closed", "permission denied" in run(f"select * from public.{t}", ali)[1])
for sql in (f"select public._card_moved('{cid}', 'chat_game')", f"select public._chat_game_finish('{cid}', 'played', array['{ali}']::uuid[])", f"select public.chat_judge_open('{ali}', '{cid}', null, 0)", f"select public.chat_judge_commit('{ali}', '{cid}', 0, null, '{{}}', null, null, 1)", "select public.chat_game_sweep()"):
    check("nobody calls " + sql.split("(")[0].split(".")[1] + " by hand", "permission denied" in run(sql, ali)[1])

print("== everybody alone on the same course")
s = state(ali, cid)[0]
check("both have a seat, both may play", s["kind"] == "solo" and s["status"] == "playing" and len(s["players"]) == 2 and s["can_play"] and state(bora, cid)[0]["can_play"] and not s["can_nudge"], s)
o = judge_open(ali, cid)[0]
check("the referee gets my own match and the seed", o["match"]["players"] == [ali] and o["match"]["state"] == {"settings": {"holes": 1, "course": "mixed", "seconds": 120}} and len(o["seed"]) == 36 and o["version"] == 0, o)
check("a move before the start is refused", "not_a_player" in judge_open(bora, cid, str(uuid.uuid4()))[1])
r = commit(ali, cid, 0, step({ali: 0}), now=1000)[0]
check("begun", r["state"]["card"]["version"] == 2 and player(r["state"]["card"], ali)["status"] == "playing" and r["state"]["play"]["view"] == {"mine": ali}, r)
check("an old version is a conflict", commit(ali, cid, 0, step({ali: 9}))[0] == {"conflict": True})
a1 = str(uuid.uuid4())
r = commit(ali, cid, 1, step({ali: 7}, True), a1, {"type": "putt", "power": 5}, now=4200)[0]
check("done, the other one's turn", player(r["state"]["card"], ali)["score"] == 7 and r["state"]["card"]["can_nudge"] and not r["state"]["card"]["can_play"] and r["state"]["play"]["done"], r)
s = state(bora, cid)[0]
p = player(s, ali)
check("the other one does not see the score", p["score"] is None and p["hidden"] is True and s["can_play"] and not s["can_watch"], s)
check("nor the round", "too_early" in call("chat_game_tape", bora, cid, ali)[1])
check("the other one hears of it", notes(bora, "chat_game_turn") == 1)
check("nudged once", call("chat_game_nudge", ali, cid)[0]["can_nudge"] is False and notes(bora, "chat_game_nudge") == 1 and notes(bora, "chat_game_turn") == 0)
check("not again at once", "too_early" in call("chat_game_nudge", ali, cid)[1])
check("who is asked cannot nudge", "too_early" in call("chat_game_nudge", bora, cid)[1])
r = play(bora, cid, 8)[0]
c = r["state"]["card"]
check("the end: the better score wins", c["status"] == "over" and c["winners"] == [bora] and player(c, ali)["score"] == 7 and player(c, bora)["score"] == 8 and c["record"] == {"me": 1, "other": 0, "draws": 0}, c)
check("the first one hears of it", notes(ali, "chat_game_over") == 1)
t = call("chat_game_tape", bora, cid, ali)[0]
check("now the round can be watched", t["tape"] == [{"t": 3200, "action": {"type": "putt", "power": 5}}] and t["seed"] == o["seed"] and t["score"] == 7, t)
check("a move after the end changes nothing", judge_open(bora, cid)[0] == {})
row = js(f"select jsonb_agg(to_jsonb(r) order by r.rank) from public.game_results r where r.metadata @> '{{\"chat\": true}}'")[0]
check("the result is an ordinary one", len(row) == 2 and [x["user_id"] for x in row] == [bora, ali] and [x["outcome"] for x in row] == ["win", "loss"] and [x["score"] for x in row] == [8, 7], row)
check("and pays both, the winner more", coins(bora) > coins(ali) > 0, (coins(ali), coins(bora)))
check("nobody sits in its room", run("select count(*) from public.game_room_participants where status = 'joined'")[0] == "0")

print("== equal, missed, too many")
E = create(bora, "hoops")[0]["id"]
play(bora, E, 9); c = play(ali, E, 9)[0]["state"]["card"]
check("equal", c["status"] == "over" and c["winners"] == [] and c["record"] == {"me": 0, "other": 1, "draws": 1}, c)
M = create(ali, "bowling")[0]["id"]
play(ali, M, 30)
before = coins(ali)
run(f"update public.chat_games set deadline = now() - interval '1 minute' where message_id = '{M}'")
c = state(bora, M)[0]
check("who does not come has missed it", c["status"] == "over" and c["winners"] == [ali] and player(c, bora)["status"] == "missed" and c["reason"] == "time", c)
check("which pays nobody", coins(ali) == before)
N = create(ali, "bowling")[0]["id"]
judge_open(ali, N); commit(ali, N, 0, step({ali: 0})); judge_open(ali, N, str(uuid.uuid4())); commit(ali, N, 1, step({ali: 12}), str(uuid.uuid4()), {"type": "roll"})
play(bora, N, 11)
run(f"update public.chat_games set deadline = now() - interval '1 minute' where message_id = '{N}'")
check("the clock closes them too", run("select public.chat_game_sweep()", role="service_role")[0] == "1")
c = state(ali, N)[0]
check("a round that was begun counts as far as it got", c["winners"] == [ali] and player(c, ali)["score"] == 12 and c["reason"] == "played", c)
V = create(ali, "golf")[0]["id"]
run(f"update public.chat_games set deadline = now() - interval '1 minute' where message_id = '{V}'")
check("nobody played: it is nothing", state(ali, V)[0]["status"] == "void")
run("update public.chat_limits set max_count = 1 where action = 'chat_game_paid'")
before = coins(ali); X = create(ali, "golf")[0]["id"]; play(ali, X, 5); play(bora, X, 4)
check("only so many a day pay", coins(ali) == before and int(run("select count(*) from public.game_results where metadata @> '{\"chat\": true}' and duration_seconds = 0")[0]) == 2, (before, coins(ali), run("select jsonb_agg(jsonb_build_array(game_id, duration_seconds)) from public.game_results")))
run("update public.chat_limits set max_count = 10 where action = 'chat_game_paid'")

print("== a duel")
F = create(ali, "fourup")[0]["id"]
c = state(ali, F)[0]
check("who asks begins", c["can_play"] and player(c, ali)["status"] == "turn" and not state(bora, F)[0]["can_play"], c)
o = judge_open(ali, F)[0]
check("the referee is told who begins, and that there is no clock", o["want"] == ali and o["match"]["deadline"] is None and o["match"]["players"] == [ali, bora], o)
r = commit(ali, F, o["version"], step({ali: 0, bora: 0}), waiting=[ali])[0]
a2 = str(uuid.uuid4())
o = judge_open(ali, F, a2)[0]
r = commit(ali, F, o["version"], step({ali: 0, bora: 0}), a2, {"type": "drop"}, [bora])[0]
check("then the other one", r["state"]["card"]["can_play"] is False and state(bora, F)[0]["can_play"] and notes(bora, "chat_game_turn", F) == 1, r)
check("the same move twice is one", judge_open(ali, F, a2)[0] == {"duplicate": True})
check("nobody else plays", "not_found" in judge_open(cem, F)[1])
o = judge_open(bora, F, str(uuid.uuid4()))[0]
r = commit(bora, F, o["version"], step({ali: 0, bora: 1}, True, [bora]), str(uuid.uuid4()), {"type": "drop"}, [])[0]
check("won", r["state"]["card"]["winners"] == [bora] and r["state"]["card"]["status"] == "over" and r["state"]["play"]["done"], r)
R = create(ali, "pool")[0]["id"]
check("before a move giving up is no loss", call("chat_game_resign", ali, R)[0]["status"] == "void")
R = create(ali, "pool")[0]["id"]
o = judge_open(ali, R)[0]; commit(ali, R, o["version"], step({ali: 0, bora: 0}), str(uuid.uuid4()), {"type": "shoot"}, [bora])
c = call("chat_game_resign", bora, R)[0]
check("giving up", c["winners"] == [ali] and c["reason"] == "resigned", c)
T = create(ali, "battleship")[0]["id"]
o = judge_open(ali, T)[0]; commit(ali, T, o["version"], step({ali: 0, bora: 0}), str(uuid.uuid4()), {"type": "place"}, [bora])
run(f"update public.chat_games set deadline = now() - interval '1 minute' where message_id = '{T}'")
check("a day without a move loses", state(ali, T)[0]["winners"] == [ali])

print("== in a group")
H = create(ali, "hoops", G)[0]["id"]
c = state(bora, H)[0]
check("everybody may play", c["in_group"] and c["can_play"] and not c["seated"] and len(c["players"]) == 1, c)
play(ali, H, 4); play(bora, H, 9)
check("open while somebody can still come", state(ali, H)[0]["status"] == "playing")
c = play(cem, H, 2)[0]["state"]["card"]
check("over when the whole group has played", c["status"] == "over" and c["winners"] == [bora] and c["record"] is None, c)
b = call("chat_game_board", ali, G)[0]
check("the week's best of the group", [(w["user"]["id"], w["wins"]) for w in b["week"]] == [(bora, 1)] and b["record"] is None, b)
check("ranks of three", js(f"select jsonb_agg(x.rank order by x.rank) from public.game_results x where x.session_id = (select session_id from public.game_results where user_id = '{cem}' limit 1)")[0] == [1, 2, 3])
K = create(ali, "fourup", G)[0]["id"]
c = state(bora, K)[0]
check("a challenge", c["status"] == "open" and c["can_join"] and not c["can_play"] and not state(ali, K)[0]["can_join"], c)
c = call("chat_game_join", bora, K)[0]
check("the first who says yes plays and begins", c["status"] == "playing" and c["can_play"] and judge_open(bora, K)[0]["want"] == bora, c)
check("the next one is too late", "too_late" in call("chat_game_join", cem, K)[1])
check("and only looks on", state(cem, K)[0]["seated"] is False and call("chat_game_picture", cem, K)[0]["play"] is None)
L = create(cem, "pool", G)[0]["id"]
check("taken back", call("chat_game_resign", cem, L)[0]["status"] == "void")

print("== at once")
Y = create(ali, "hockey")[0]["id"]
c = state(ali, Y)[0]
check("a room of one's own", c["status"] == "open" and bool(c["room_id"]) and state(bora, Y)[0]["room_id"] is None and state(bora, Y)[0]["can_join"], c)
c, e = call("chat_game_join", bora, Y)
check("it starts when the other one comes", bool(c) and c["status"] == "playing" and bool(c["room_id"]) and run(f"select status from public.game_rooms where id = '{c['room_id']}'")[0] == "in_progress", (c, e))
sid = run(f"select id from public.game_sessions where room_id = '{c['room_id']}'")[0]
run(f"update public.game_sessions set state = state || '{{\"scores\": {{\"{ali}\": 5, \"{bora}\": 3}}, \"winners\": [\"{ali}\"]}}' where id = '{sid}'; select public._game_finish('{sid}')")
c = state(bora, Y)[0]
check("the result comes to the card", c["status"] == "over" and c["winners"] == [ali] and player(c, ali)["score"] == 5 and player(c, bora)["score"] == 3, c)
Z = create(ali, "headball")[0]["id"]
run(f"select public.game_leave_room('{state(ali, Z)[0]['room_id']}')", ali)
check("the one who waited has gone", state(bora, Z)[0]["status"] == "void", state(bora, Z))

print("== chips of air hockey")
check("closed", run("select count(*) from public.chip_games where game_id = 'hockey' and is_active")[0] == "0" and "ERROR" in run("select public.chip_state('hockey')", ali)[1] or run("select count(*) from public.chip_tables where game_id = 'hockey' and is_active")[0] == "0")

print("== gifts")
run(f"insert into public.wallets (user_id, balance) values ('{ali}', 5000) on conflict (user_id) do update set balance = 5000")
req = str(uuid.uuid4())
gift = lambda who, to, g="gift_rose", r=None, chat=None, note=None: js(f"select public.chat_gift_send('{chat or D}', '{to}', '{g}', '{r or uuid.uuid4()}', {q(note)}, '🎁 Gül')", who)
r, e = gift(ali, bora, r=req, note="iyi ki varsın")
check("a gift with its message", bool(r) and r["message"]["id"] == req and r["message"]["metadata"] == {"gift": 1} and r["balance"] == 4990, (r, e))
check("sent twice it is one", gift(ali, bora, r=req)[0]["balance"] == 4990 and run(f"select count(*) from public.user_gifts where sender_id = '{ali}'")[0] == "1")
check("in a chat of two the message is the news", notes(bora, "gift_received") == 0)
c = call("chat_gift_state", bora, req)[0]
check("the card", c["gift_id"] == "gift_rose" and c["note"] == "iyi ki varsın" and c["accepted"] is False and c["recipient_id"] == bora, c)
run(f"select public.gift_accept('{ali}', '{req}')", bora)
check("accepted, and the message says so", call("chat_gift_state", ali, req)[0]["accepted"] is True and run(f"select metadata from public.messages where id = '{req}'")[0] == '{"gift": 2}')
r = gift(ali, cem, "gift_heart", chat=G, note="sana")[0]
check("in a group for one person", bool(r) and notes(cem, "gift_received") == 1 and call("chat_gift_state", bora, r["message"]["id"])[0]["note"] is None and call("chat_gift_state", cem, r["message"]["id"])[0]["note"] == "sana")
n = run("select count(*) from public.messages")[0]
check("not to somebody who is no friend", "not_friends" in gift(bora, cem, chat=G)[1])
check("not to somebody outside the chat", "not_member" in gift(ali, cem)[1] and "not_member" in gift(ali, dora, chat=G)[1])
run(f"update public.wallets set balance = 5 where user_id = '{ali}'")
check("not without the coins", "ERROR" in gift(ali, bora)[1] and run("select count(*) from public.messages")[0] == n)
check("somebody outside sees nothing", "not_found" in call("chat_gift_state", cem, req)[1])

print("== gone")
run(f"select public.delete_chat_message('{K}')", ali)
check("a deleted one is gone", "not_found" in state(ali, K)[1] and "not_found" in judge_open(bora, K)[1])
A = create(ali, "golf")[0]["id"]
run(f"delete from auth.users where id = '{bora}'")
check("a deleted person leaves the others their card", state(ali, A)[0] is not None and state(ali, cid)[0]["status"] == "over", state(ali, A))

print("== rollback")
check("the later one goes first", "ERROR" not in apply(LATER + ".down.sql", "rollback"))
check("rollback", "ERROR" not in apply(NAME + ".down.sql", "rollback"), apply(NAME + ".down.sql", "rollback"))
check("nothing is left", run("select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and (proname like '%chat_game%' or proname like 'chat_judge%' or proname like '%chat_gift%')")[0] == "0")
check("the finished ones keep their results", int(run("select count(*) from public.game_results where metadata @> '{\"chat\": true}'")[0]) > 0)
check("and again", "ERROR" not in apply(NAME + ".sql") and "ERROR" not in apply(LATER + ".sql"))
print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
