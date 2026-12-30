# Eight more games in a chat: 20270312000000_chat_games_more.sql (+ rollback) against a LOCAL throwaway Postgres 16 with every other migration applied.
# Not for production.
# Setup: createdb -h /tmp -p 5544 -U postgres -T template0 -E UTF8 --locale=C.UTF-8 cgw && python3 local_chat_games_more.py cgw
import json, pathlib, subprocess, sys, uuid

ROOT = pathlib.Path(__file__).resolve().parent.parent
DB = sys.argv[1] if len(sys.argv) > 1 else "cgw"
PG = ["psql", "-X", "-h", "/tmp", "-p", "5544", "-U", "postgres", "-d", DB, "-At", "-v", "ON_ERROR_STOP=0"]
NAME = "20270312000000_chat_games_more"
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

def solo(who, m, engine, score=0):
    """One whole round whose engine leaves this behind."""
    o, e = judge_open(who, m)
    assert o and "version" in o, (o, e)
    commit(who, m, o["version"], step({who: 0}))
    act = str(uuid.uuid4())
    o, e = judge_open(who, m, act)
    s = step({who: score}, True)
    s["state"]["engine"] = engine
    return commit(who, m, o["version"], s, act, {"type": "stop"}, now=5000)[0]
picked = lambda who, game, picks, chat=None: js(f"select public.chat_game_create('{chat or D}', '{game}', '🎮 Oyun', null, {q(picks)})", who)
settings = lambda m: js(f"select settings from public.chat_games where message_id = '{m}'")[0]
W = lambda word, fits=True, known=True: {"word": word, "key": word.lower(), "fits": fits, "known": known}
sheet = lambda *w: {"letter": "K", "columns": ["name", "city", "animal", "plant", "thing"], "sheet": list(w)}

print("== starting one")
b = call("chat_game_board", ali, D)[0]
check("sixteen games, in their order", b["games"][:3] == ["hoops", "golf", "bowling"] and len(b["games"]) == 16 and b["games"][-1] == "headball", b)
m, e = create(ali, "trivia")
check("an older app starts one without a word about it", bool(m) and settings(m["id"]) == {"category": "mixed", "rounds": 5, "seconds": 15, "avoid": ""}, (m, e))
m, e = picked(ali, "trivia", {"category": "history"})
check("with a topic", bool(m) and settings(m["id"])["category"] == "history" and state(bora, m["id"])[0]["topic"] == "history", (m, e))
check("in a language", settings(picked(ali, "word_chain", {"lang": "en"})[0]["id"])["lang"] == "en")
for game, picks in (("trivia", {"category": "secrets"}), ("trivia", {"rounds": 50}), ("trivia", {"avoid": "1"}), ("trivia", ["history"]), ("golf", {"lang": "tr"}), ("word_chain", {"lang": ["tr"]}), ("word_chain", {"lang": None}), ("chess", {"minutes": 3})):
    check(f"not with {game} {picks}", "invalid_input" in picked(ali, game, picks)[1], picked(ali, game, picks))
check("somebody outside cannot", "not_member" in picked(cem, "trivia", {"category": "history"})[1])

print("== Bil Bakalım")
T = picked(ali, "trivia", {"category": "mixed"})[0]["id"]
solo(ali, T, {"asked": [3, 14, 15, 92, 65]}, 420)
c = state(bora, T)[0]
check("the other one sees only that it was played", player(c, ali)["hidden"] and player(c, ali)["score"] is None and c["can_play"], c)
c = solo(bora, T, {"asked": [3, 14, 15, 92, 65]}, 300)["state"]["card"]
check("won, and no film that shows the questions", c["winners"] == [ali] and c["can_watch"] is False and "too_early" in call("chat_game_tape", bora, T, ali)[1], c)
N = picked(bora, "trivia", None)[0]["id"]
check("the next one leaves out what was asked", sorted(settings(N)["avoid"].split(","), key=int) == ["3", "14", "15", "65", "92"], settings(N))
check("another chat does not", settings(create(ali, "trivia", G)[0]["id"])["avoid"] == "")

print("== İsim Şehir")
S = picked(ali, "categories", {"lang": "tr"}, G)[0]["id"]
c = solo(ali, S, sheet(W("Kemal"), W("Konya"), W("Kedi"), W("Kiraz"), W("Kova")))["state"]["card"]
check("no points before the sheets are compared", player(c, ali)["score"] is None and player(c, ali)["status"] == "done" and not c["can_watch"], c)
c = state(bora, S)[0]
check("nor a question mark for the others", player(c, ali)["score"] is None and not player(c, ali)["hidden"], c)
check("the words are nobody's to see yet", "too_early" in call("chat_game_sheets", ali, S)[1])
solo(bora, S, sheet(W("Kemal"), W("Kars"), W("Kuzgunumsu", known=False), W("Ankara", fits=False), W("", fits=False)))
c = solo(cem, S, sheet(W("Kübra"), W("KONYA"), W("", fits=False), W("", fits=False), W("Kitap")))["state"]["card"]
# ali: 5 + 5 + 10 + 20 + 10, bora: 5 + 10 + 5 + 0 + 0, cem: 10 + 5 + 0 + 0 + 10
check("compared: shared 5, unknown 5, my own 10, the only one 20, a wrong letter nothing", (player(c, ali)["score"], player(c, cem)["score"]) == (50, 25) and c["winners"] == [ali], c)
x = call("chat_game_sheets", cem, S)[0]
check("now side by side, the best first", x["letter"] == "K" and len(x["columns"]) == 5 and x["players"][0]["user_id"] == ali and [w["points"] for w in x["players"][0]["words"]] == [5, 5, 10, 20, 10] and x["players"][0]["words"][3] == {"word": "Kiraz", "known": True, "points": 20}, x)
check("not for somebody outside", "not_found" in call("chat_game_sheets", dora, S)[1])
check("and not of another game", "too_early" in call("chat_game_sheets", ali, T)[1])
row = js(f"select jsonb_agg(r.score order by r.rank) from public.game_results r join public.game_rooms g on g.id = r.room_id where g.game_id = 'categories'")[0]
check("the result has the points", row and row[0] == 50, row)
A = picked(ali, "categories", None)[0]["id"]
solo(ali, A, sheet(W("Kemal"), W("Konya"), W("Kedi"), W("Kiraz"), W("Kova")))
o = judge_open(bora, A)[0]; commit(bora, A, o["version"], step({bora: 0}))
run(f"update public.chat_games set deadline = now() - interval '1 minute' where message_id = '{A}'")
c = state(ali, A)[0]
check("a sheet that was begun and not handed in counts nothing", c["status"] == "over" and c["winners"] == [ali] and player(c, bora)["score"] == 0 and player(c, ali)["score"] == 50, c)

print("== Kelime Zinciri")
K = create(ali, "word_chain")[0]["id"]
o = judge_open(ali, K)[0]
st = step({ali: 5, bora: 0}); st["state"]["views"]["_"] = {"words": [{"w": "elma", "by": None}, {"w": "armut", "by": ali}], "required": "t"}
commit(ali, K, o["version"], st, str(uuid.uuid4()), {"type": "word"}, [bora])
check("the card says the word and the letter", state(bora, K)[0]["hint"] == {"word": "armut", "letter": "t"} and state(bora, T)[0]["hint"] is None, state(bora, K))

print("== a wrong question")
Q = "Bir haftada kaç gün vardır?"
report = lambda who, text: run(f"select public.game_question_report({q(text)})", who)[1]
check("reported", report(ali, Q) == "" and report(bora, "  Bir haftada   kaç gün vardır? ") == "" and report(ali, Q) == "")
check("nonsense is not", "invalid_input" in report(ali, "x") and "invalid_input" in report(ali, "x" * 301))
check("a visitor cannot", "permission denied" in run(f"select public.game_question_report({q(Q)})", role="anon")[1])
check("the table is closed", "permission denied" in run("select * from public.game_question_reports", ali)[1])
check("the list is the staff's", call("admin_question_reports", ali)[0] == {"error": "forbidden"} and js(f"select public.admin_question_done({q(Q)})", ali)[0] == {"error": "forbidden"})
run(f"insert into public.platform_staff (user_id, role) values ('{cem}', 'moderator') on conflict do nothing")
r, e = call("admin_question_reports", cem)
check("one line with two people", bool(r) and len(r) == 1 and r[0]["question"] == Q and r[0]["people"] == 2, (r, e))
check("done", js(f"select public.admin_question_done({q(Q)})", cem)[0] == {"ok": True} and call("admin_question_reports", cem)[0] == [])
run("update public.chat_limits set max_count = 1 where action = 'question_report'")
check("only so many an hour", "rate_limited" in report(ali, "Bu soru da yanlış mı?") or "rate_limited" in report(ali, "Ya bu soru?"))
for sql in (f"select public._chat_sheets_compare('{S}')", f"select * from public._chat_sheets('{S}')"):
    check("nobody calls it by hand", "permission denied" in run(sql, ali)[1])

print("== rollback")
back = apply(NAME + ".down.sql", "rollback")
check("rollback", "ERROR" not in back, back)
b = call("chat_game_board", ali, D)[0]
check("the first eight are there and work", len(b["games"]) == 8 and bool(create(ali, "golf")[0]), b)
check("the finished ones keep their results", int(run("select count(*) from public.game_results where game_id = 'categories'")[0]) >= 3)
check("and again", "ERROR" not in apply(NAME + ".sql") and len(call("chat_game_board", ali, D)[0]["games"]) == 16)
print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
