# Phase 7 games: migrations 20260901000000_games_phase7.sql + 20260901000001_games_content.sql (+ rollbacks) against a LOCAL
# throwaway Postgres. Not for production. Every "cannot" below must be refused by the DATABASE (grants, RLS, function checks).
# Setup: createdb -h /tmp -p 5544 -U postgres g7 && python3 local_games.py g7
import json, pathlib, subprocess, sys, uuid

ROOT = pathlib.Path(__file__).resolve().parent.parent
DB = sys.argv[1] if len(sys.argv) > 1 else "g7"
PG = ["psql", "-h", "/tmp", "-p", "5544", "-U", "postgres", "-d", DB, "-At", "-v", "ON_ERROR_STOP=0"]
passed = failed = 0
MIGS = ("20260101000000_create_profiles.sql", "20260210000000_phase2_auth_profiles.sql", "20260301000000_phase3_avatar_social.sql",
        "20260401000000_phase4_realtime_world.sql", "20260501000000_phase5_language_preference.sql", "20260601000000_chat_core.sql",
        "20260602000000_communities.sql", "20260603000000_chat_storage.sql", "20260701000000_avatar_creator_config.sql",
        "20260710000000_room_creator_avatars.sql", "20260801000000_events_phase6.sql")
GAME_MIGS = ("20260901000000_games_phase7.sql", "20260901000001_games_content.sql")


def run(sql, user=None, file=None):
    pre = f"set role authenticated; select set_config('request.jwt.claim.sub','{user}',false);" if user else ""
    args = PG + (["-f", str(file)] if file else ["-c", pre + sql])
    p = subprocess.run(args, capture_output=True, text=True)
    out = [l for l in p.stdout.split("\n") if l != ""]
    if user:
        out = out[2:]  # SET + set_config echo
    return out, p.stderr.strip()


def val(sql, user=None):
    out, err = run(sql, user)
    return (out[-1] if out else ""), err


def js(sql, user=None):
    v, err = val(sql, user)
    try:
        return json.loads(v) if v else None, err
    except json.JSONDecodeError:
        return None, err or v


def err_of(sql, user):
    return run(sql, user)[1]


def check(name, cond, info=""):
    global passed, failed
    if cond:
        passed += 1
        print("  PASS", name)
    else:
        failed += 1
        print("  FAIL", name, str(info)[:300])


def state(room, user):
    return js(f"select public.game_state('{room}')", user)[0]


def act(room, user, action, aid=None):
    aid = aid or str(uuid.uuid4())
    r, e = js(f"select public.game_act('{room}', '{aid}', '{json.dumps(action)}'::jsonb)", user)
    return r, e, aid


def expire(room):
    """Pretends the current phase's time is up (the server clock decides; tests move the deadline instead of sleeping)."""
    run(f"update public.game_sessions set deadline = now() - interval '1 second' where room_id = '{room}' and status = 'in_progress'")


for f in ("verification/shim.sql", "verification/shim_realtime.sql", "verification/shim_chat.sql"):
    run("", file=ROOT / f)
for m in MIGS:
    o, e = run("", file=ROOT / "migrations" / m)
    assert "ERROR" not in e, (m, e)

print("== apply (twice: idempotent)")
for i in range(2):
    for m in GAME_MIGS:
        o, e = run("", file=ROOT / "migrations" / m)
        check(f"{m} run {i + 1} has no error", "ERROR" not in e, e)
check("3 games in the catalogue", val("select count(*) from public.games")[0] == "3")
check("content: >= 80 questions, 10 categories", val("select count(*) >= 80 and count(distinct category) = 10 from public.game_trivia_questions")[0] == "t")
check("content: tr and en dictionaries", val("select count(*) filter (where lang='tr') > 500 and count(*) filter (where lang='en') > 300 from public.game_words")[0] == "t")

ids = {n: str(uuid.uuid4()) for n in "abcdefgh"}
for n, i in ids.items():
    run(f"insert into auth.users(id,email,raw_user_meta_data) values('{i}','{n}@x.co','{{\"username\":\"gamer_{n}x\",\"display_name\":\"Gamer {n}\"}}')")
A, B, C, D, E, F, G, H = (ids[n] for n in "abcdefgh")
# A-B and A-F are friends; E blocked A.
run(f"insert into public.friendships (requester_id, addressee_id, status) values ('{A}','{B}','accepted'), ('{F}','{A}','accepted')")
run(f"insert into public.user_blocks (blocker_id, blocked_id) values ('{E}','{A}')")

print("== grants and RLS")
for t in ("game_rooms", "game_room_participants", "game_sessions", "game_events", "game_results", "game_invitations", "game_matchmaking_queue",
          "game_trivia_questions", "game_words"):
    check(f"RLS on {t}", val(f"select relrowsecurity from pg_class where oid = 'public.{t}'::regclass")[0] == "t")
    check(f"client cannot read {t}", "permission denied" in err_of(f"select * from public.{t} limit 1", A))
check("client can read the catalogue", val("select count(*) from public.games", A)[0] == "3")
check("client cannot write the catalogue", "permission denied" in err_of("update public.games set is_active = false", A))
check("client cannot insert a result", "permission denied" in err_of(f"insert into public.game_results (session_id,user_id,game_id,room_id,score,rank,outcome) values (gen_random_uuid(),'{A}','trivia',gen_random_uuid(),9999,1,'win')", A))
check("anon cannot call game_state", val("select has_function_privilege('anon', 'public.game_state(uuid)', 'execute')")[0] == "f")
for fn in ("public._game_finish(uuid)", "public._game_apply(public.game_sessions,jsonb,uuid,uuid)", "public._trivia_handle(public.game_sessions,text,uuid,jsonb)",
           "public._game_join(uuid,uuid,boolean,boolean)", "public._game_try_match(uuid)", "public._game_advance(uuid)"):
    check(f"client cannot execute {fn}", val(f"select has_function_privilege('authenticated', '{fn}', 'execute')")[0] == "f")
for fn in ("game_act", "game_state", "game_start", "game_create_room", "game_queue_join", "game_leaderboard"):
    check(f"{fn} is SECURITY DEFINER with an empty search_path",
          val(f"select prosecdef::text || ':' || array_to_string(proconfig, ',') from pg_proc where proname='{fn}'")[0] == 'true:search_path=""')

print("== create room: validation")
check("unknown game refused", "unknown_game" in err_of("select public.game_create_room('chess','x')", A))
check("bad visibility refused", "invalid_settings" in err_of("select public.game_create_room('trivia','x','secret')", A))
check("empty name refused", "invalid_name" in err_of("select public.game_create_room('trivia','  ')", A))
check("too many players refused", "invalid_player_count" in err_of("select public.game_create_room('trivia','x','public',40)", A))
check("bad trivia settings refused (rounds 7)", "invalid_settings" in err_of("select public.game_create_room('trivia','x','public',null,null,'{\"rounds\":7}')", A))
check("bad word settings refused (lang de)", "invalid_settings" in err_of("select public.game_create_room('word_chain','x','public',null,null,'{\"lang\":\"de\"}')", A))
check("signed-out caller refused", "not_signed_in" in run("set role authenticated; select public.game_create_room('trivia','x')")[1])
R1, e = val("select public.game_create_room('trivia','Quiz night','public',4,2,'{\"rounds\":5,\"seconds\":12,\"junk\":1}')", A)
check("trivia room created", len(R1) == 36, e)
s = state(R1, A)
check("settings normalised (unknown key dropped, defaults filled)", s["room"]["settings"] == {"category": "mixed", "rounds": 5, "seconds": 12}, s["room"]["settings"])
check("host sees the room code", s["room"]["code"] and len(s["room"]["code"]) == 6)
check("host is joined and ready", s["me"]["role"] == "player" and s["me"]["is_ready"] is True)

print("== join, visibility, capacity, blocks")
check("public room visible to a stranger, without the code", state(R1, C)["room"]["code"] is None)
check("blocked user cannot see the host's room", "not_found" in err_of(f"select public.game_state('{R1}')", E))
check("blocked user cannot join", "not_found" in err_of(f"select public.game_join_room('{R1}')", E))
check("B joins", val(f"select public.game_join_room('{R1}')", B)[0] == R1)
check("joining twice is a reconnect, not a second seat", val(f"select public.game_join_room('{R1}')", B)[0] == R1 and val(f"select count(*) from public.game_room_participants where room_id='{R1}'")[0] == "2")
check("C joins", val(f"select public.game_join_room('{R1}')", C)[0] == R1)
check("D joins (4/4)", val(f"select public.game_join_room('{R1}')", D)[0] == R1)
check("5th player refused: room_full", "room_full" in err_of(f"select public.game_join_room('{R1}')", F))
check("participants see the code after joining", state(R1, C)["room"]["code"] == s["room"]["code"])
P1, e = val("select public.game_create_room('memory','Private','private')", A)
check("private room: not joinable by id", "not_allowed" in err_of(f"select public.game_join_room('{P1}')", C))
check("private room: not visible to strangers", "not_found" in err_of(f"select public.game_state('{P1}')", C))
code = state(P1, A)["room"]["code"]
check("private room: joinable with the code (lower case too)", val(f"select public.game_join_by_code('{code.lower()}')", C)[0] == P1)
check("wrong code refused", "not_found" in err_of("select public.game_join_by_code('ZZZZZZ')", C))
FR, e = val("select public.game_create_room('word_chain','Friends','friends')", A)
check("friends room: a friend may join", val(f"select public.game_join_room('{FR}')", B)[0] == FR)
check("friends room: a stranger may not", "not_allowed" in err_of(f"select public.game_join_room('{FR}')", G))
check("realtime topic: participant allowed", val(f"select public.can_use_game_topic('game:{R1}')", B)[0] == "t")
check("realtime topic: outsider refused", val(f"select public.can_use_game_topic('game:{R1}')", G)[0] == "f")
check("realtime topic: other prefixes refused", val(f"select public.can_use_game_topic('chat:{R1}')", B)[0] == "f")

print("== lobby: ready, kick, settings, start")
check("non-host cannot start", "not_allowed" in err_of(f"select public.game_start('{R1}')", B))
check("start refused while players are not ready", "players_not_ready" in err_of(f"select public.game_start('{R1}')", A))
check("non-host cannot kick", "not_allowed" in err_of(f"select public.game_kick('{R1}','{C}')", B))
val(f"select public.game_kick('{R1}','{D}')", A)
check("kicked player is out", val(f"select status from public.game_room_participants where room_id='{R1}' and user_id='{D}'")[0] == "kicked")
check("kicked player cannot rejoin", "kicked" in err_of(f"select public.game_join_room('{R1}')", D))
check("non-host cannot change settings", "not_allowed" in err_of(f"select public.game_update_room('{R1}', room_settings => '{{\"rounds\":10}}')", B))
for u in (B, C):
    val(f"select public.game_set_ready('{R1}', true)", u)
run(f"select public.game_update_room('{R1}', room_settings => '{{\"rounds\":5,\"seconds\":15}}')", A)
check("changing settings resets ready", val(f"select count(*) from public.game_room_participants where room_id='{R1}' and status='joined' and is_ready")[0] == "1")
for u in (B, C):
    val(f"select public.game_set_ready('{R1}', true)", u)
SID, e = val(f"select public.game_start('{R1}')", A)
check("host starts the game", len(SID) == 36, e)
check("second start refused (no double start)", "already_started" in err_of(f"select public.game_start('{R1}')", A))
check("only one active session per room", val(f"select count(*) from public.game_sessions where room_id='{R1}' and status='in_progress'")[0] == "1")
check("late join refused while playing", "game_in_progress" in err_of(f"select public.game_join_room('{R1}')", F))
check("ready toggle refused once playing", "not_allowed" in err_of(f"select public.game_set_ready('{R1}', false)", B))

print("== trivia: hidden answer, server scoring, idempotency")
sb = state(R1, B)
v = sb["session"]["view"]
check("question and 4 choices in both languages", set(v["question"].keys()) == {"tr", "en"} and len(v["choices"]) == 4 and "tr" in v["choices"][0])
check("correct answer NOT sent while the question is open", v["correct"] is None and v["answers"] is None)
bank = int(val(f"select answer from public.game_trivia_questions where id = (select (state->'qids'->>0)::int from public.game_sessions where id='{SID}')")[0])
perm = json.loads(val(f"select state->'perms'->0 from public.game_sessions where id='{SID}'")[0])
check("choices are shuffled per session (a permutation of 0..3 is stored)", sorted(perm) == [0, 1, 2, 3])
ans = perm.index(bank)  # position of the right answer on the screen
r, e, _ = act(R1, B, {"type": "answer", "choice": 9})
check("out-of-range choice answered with invalid_action (not applied)", r and r["ok"] is False and r["error"] == "invalid_action", e)
r, e, aid = act(R1, B, {"type": "answer", "choice": ans, "score": 1000, "points": 99999})
check("B answers correctly", r and r["ok"] is True, e)
pts = int(val(f"select (state->'answers'->'{B}'->>'pts')::int from public.game_sessions where id='{SID}'")[0])
check("server computed 100..150 points, ignoring the client's score field", 100 <= pts <= 150, pts)
check("open round: score jump not shown to others yet", state(R1, C)["session"]["scores"][B] == 0)
check("open round: others see THAT B answered, not WHAT", B in state(R1, C)["session"]["view"]["answered"] and state(R1, C)["session"]["view"]["my_choice"] is None)
r, e, _ = act(R1, B, {"type": "answer", "choice": (ans + 1) % 4})
check("second answer refused: already_answered", r and r["error"] == "already_answered", e)
r, e, _ = act(R1, B, {"type": "answer", "choice": ans}, aid)
check("replayed action id is a no-op: duplicate", r and r["error"] == "duplicate", e)
check("spectator/outsider cannot act", "not_a_player" in err_of(f"select public.game_act('{R1}', gen_random_uuid(), '{{\"type\":\"answer\",\"choice\":0}}')", G))
check("kicked player cannot act", "not_a_player" in err_of(f"select public.game_act('{R1}', gen_random_uuid(), '{{\"type\":\"answer\",\"choice\":0}}')", D))
check("oversized action refused", "invalid_action" in err_of(f"select public.game_act('{R1}', gen_random_uuid(), jsonb_build_object('type','answer','x', repeat('a', 600)))", B))
act(R1, A, {"type": "answer", "choice": (ans + 1) % 4})
r, e, _ = act(R1, C, {"type": "answer", "choice": (ans + 2) % 4})
check("everyone answered: reveal without waiting", r and r["state"]["session"]["phase"] == "reveal", e)
v = state(R1, A)["session"]["view"]
check("reveal shows the correct answer and choices", v["correct"] == ans and v["answers"][B]["c"] == ans)
check("wrong answer = 0 points", v["answers"][A]["pts"] == 0)
r, e, _ = act(R1, A, {"type": "answer", "choice": ans})
check("answer during reveal refused: wrong_phase", r and r["error"] == "wrong_phase", e)
expire(R1)
s = state(R1, A)
check("deadline passed: next question (lazy timer)", s["session"]["phase"] == "question" and s["session"]["view"]["index"] == 1, s["session"]["phase"])
expire(R1)
r, e, _ = act(R1, B, {"type": "answer", "choice": 0})
check("answer after the server deadline is not accepted", r and r["ok"] is False and r["error"] in ("wrong_phase", "too_late"), r and r["error"])
# finish: answer nothing, let the clock run out round by round
for _ in range(20):
    s = state(R1, A)
    if s["room"]["status"] != "in_progress":
        break
    expire(R1)
s = state(R1, A)
check("trivia completes after the last round", s["room"]["status"] == "completed" and s["session"]["status"] == "completed", s["room"]["status"])
res = s["results"]
check("one verified result per player", len(res) == 3, res)
check("B won (only correct answer)", [x for x in res if x["user_id"] == B][0]["outcome"] == "win" and [x for x in res if x["user_id"] == B][0]["rank"] == 1)
check("A and C tied for 2nd (rank 2, loss)", sorted(x["rank"] for x in res if x["user_id"] in (A, C)) == [2, 2])
check("results equal the server's scores", [x for x in res if x["user_id"] == B][0]["score"] == pts)
check("finishing twice writes nothing more", (run(f"select public._game_finish('{SID}')")[1] == "") and val(f"select count(*) from public.game_results where session_id='{SID}'")[0] == "3")
check("event log has unique, increasing sequence numbers", val(f"select count(*) = count(distinct seq) and min(seq) = 1 from public.game_events where session_id='{SID}'")[0] == "t")
check("client cannot change a result", "permission denied" in err_of(f"update public.game_results set score = 99999 where user_id = '{A}'", A))
check("non-host cannot rematch", "not_allowed" in err_of(f"select public.game_rematch('{R1}')", B))
val(f"select public.game_rematch('{R1}')", A)
check("rematch reopens the lobby", state(R1, A)["room"]["status"] == "waiting")

print("== word chain: turns, dictionary, Turkish letters, timeouts")
check("tr lower case: İNEK -> inek, IŞIK -> ışık", val("select public._word_norm('tr','İNEK') || ',' || public._word_norm('tr','IŞIK')")[0] == "inek,ışık")
check("ğ at the end: dağ -> next letter a", val("select public._word_next_letter('tr','dağ')")[0] == "a")
W, e = val("select public.game_create_room('word_chain','Words','public',3,2,'{\"lang\":\"tr\",\"seconds\":20,\"lives\":1}')", A)
val(f"select public.game_join_room('{W}')", B)
val(f"select public.game_join_room('{W}')", C)
val(f"select public.game_set_ready('{W}', true)", B)
val(f"select public.game_set_ready('{W}', true)", C)
WS, e = val(f"select public.game_start('{W}')", A)
check("word chain started", len(WS) == 36, e)
v = state(W, A)["session"]["view"]
cur, req = v["current"], v["required"]
other = [u for u in (A, B, C) if u != cur][0]
r, e, _ = act(W, other, {"type": "word", "word": "elma"})
check("not your turn refused", r and r["error"] == "not_your_turn", e)
bad_letter = val(f"select word from public.game_words where lang='tr' and first <> '{req}' limit 1")[0]
r, e, _ = act(W, cur, {"type": "word", "word": bad_letter})
check("wrong first letter refused", r and r["error"] == "wrong_letter", e)
r, e, _ = act(W, cur, {"type": "word", "word": req + "qqzzxx"})
check("non-Turkish letters refused", r and r["error"] in ("invalid_word", "unknown_word"), e)
r, e, _ = act(W, cur, {"type": "word", "word": req + "şşşş"})
check("unknown word refused", r and r["error"] == "unknown_word", e)
good = val(f"select word from public.game_words where lang='tr' and first = '{req}' and word <> (select state->'words'->0->>'w' from public.game_sessions where id='{WS}') limit 1")[0]
r, e, _ = act(W, cur, {"type": "word", "word": good.upper().replace("i", "İ")})
check("valid word in upper case accepted (Turkish İ)", r and r["ok"] is True, (good, e, r and r["error"]))
v = r["state"]["session"]["view"] if r else {}
check("points = letters in the word", r and r["state"]["session"]["scores"][cur] == len(good))
check("turn moved on, next letter set", v.get("current") != cur and v.get("required") == (good[-2] if good.endswith("ğ") else good[-1]))
run(f"update public.game_sessions set state = jsonb_set(state, '{{required}}', to_jsonb(left('{good}', 1))) where id='{WS}'")
r, e, _ = act(W, v["current"], {"type": "word", "word": good})
check("used word refused", r and r["error"] == "word_used", e)
cur2 = v["current"]
expire(W)
s = state(W, A)
check("timeout costs a life (1 life: player out)", s["session"]["view"]["lives"][cur2] == 0, s["session"]["view"]["lives"])
check("the turn passes to the next player alive", s["session"]["view"]["current"] not in (cur2, None))
val(f"select public.game_leave_room('{W}')", s["session"]["view"]["current"])
s = state(W, A) if s["session"]["view"]["current"] != A else state(W, B)
check("one player left standing: game over", s["room"]["status"] == "completed", s["room"]["status"])
res = {x["user_id"]: x for x in s["results"]}
check("survivor wins with +15 bonus", any(x["outcome"] == "win" and x["score"] >= 15 for x in res.values()), res)
check("player who left is recorded as a loss and marked left", any(x["left"] and x["outcome"] == "loss" for x in res.values()), res)

print("== memory: hidden cards, pairs, mismatch, solo bonus")
M, e = val("select public.game_create_room('memory','Solo','private',1,1,'{\"difficulty\":\"easy\"}')", H)
MS, e = val(f"select public.game_start('{M}')", H)
check("solo memory starts with one player", len(MS) == 36, e)
v = state(M, H)["session"]["view"]
check("easy board is 4x3 = 12 cards", v["cols"] == 4 and v["rows"] == 3 and len(v["cards"]) == 12)
check("face-down cards carry no symbol", all(c["symbol"] is None for c in v["cards"]))
deck = json.loads(val(f"select state->'deck' from public.game_sessions where id='{MS}'")[0])
pos = {}
for i, sym in enumerate(deck):
    pos.setdefault(sym, []).append(i)
miss_a, miss_b = pos[0][0], pos[1][0]
r, e, _ = act(M, H, {"type": "flip", "index": miss_a})
check("first flip shows that card only", r["state"]["session"]["view"]["cards"][miss_a]["state"] == "up" and sum(1 for c in r["state"]["session"]["view"]["cards"] if c["symbol"] is not None) == 1)
r, e, _ = act(M, H, {"type": "flip", "index": miss_a})
check("same card twice refused", r["error"] == "card_taken")
r, e, _ = act(M, H, {"type": "flip", "index": miss_b})
check("a miss shows both cards (mismatch phase)", r["state"]["session"]["phase"] == "mismatch")
r, e, _ = act(M, H, {"type": "flip", "index": pos[2][0]})
check("no flips during the mismatch pause", r["error"] == "wrong_phase")
expire(M)
check("after the pause the cards are face down again", all(c["state"] == "down" for c in state(M, H)["session"]["view"]["cards"]))
r, e, _ = act(M, H, {"type": "flip", "index": 99})
check("index out of the board refused", r["error"] == "invalid_action")
for sym, (a, b) in sorted(pos.items()):
    act(M, H, {"type": "flip", "index": a})
    act(M, H, {"type": "flip", "index": b})
s = state(M, H)
check("cleared board completes the game", s["room"]["status"] == "completed", s["room"]["status"])
check("solo score = 600 + bonus(300 - 10*1 miss)", s["results"][0]["score"] == 600 + 290 and s["results"][0]["outcome"] == "win", s["results"])
M2, e = val("select public.game_create_room('memory','Duo','public',2,2,'{\"difficulty\":\"easy\"}')", A)
val(f"select public.game_join_room('{M2}')", B)
val(f"select public.game_set_ready('{M2}', true)", B)
val(f"select public.game_start('{M2}')", A)
v = state(M2, A)["session"]["view"]
first, second = v["current"], [u for u in (A, B) if u != v["current"]][0]
r, e, _ = act(M2, second, {"type": "flip", "index": 0})
check("multiplayer: only the current player may flip", r["error"] == "not_your_turn")
check("both players see the same board size", state(M2, B)["session"]["view"]["cols"] == v["cols"])
expire(M2)
check("turn timeout passes the turn", state(M2, A)["session"]["view"]["current"] == second)
for _ in range(10):
    expire(M2)
    if state(M2, A)["room"]["status"] != "in_progress":
        break
check("abandoned game (no moves for two rounds) ends", state(M2, A)["room"]["status"] == "completed")

print("== invitations")
IR, e = val("select public.game_create_room('trivia','Invite only','private')", A)
check("invite a non-friend refused", "not_friends" in err_of(f"select public.game_invite('{IR}','{C}')", A))
check("outsider cannot invite to someone else's room", "not_allowed" in err_of(f"select public.game_invite('{IR}','{A}')", B))
INV, e = val(f"select public.game_invite('{IR}','{B}')", A)
check("invite a friend", len(INV) == 36, e)
check("invite again refreshes, no duplicate", val(f"select public.game_invite('{IR}','{B}')", A)[0] == INV and val(f"select count(*) from public.game_invitations where room_id='{IR}'")[0] == "1")
check("notification stored as type + params", val(f"select count(*) from public.notification_events where user_id='{B}' and type='game_invite' and params->>'room_id'='{IR}'")[0] != "0")
inv = js("select public.game_my_invites()", B)[0]
check("receiver lists the invitation", len(inv) == 1 and inv[0]["room"]["id"] == IR and inv[0]["room"]["code"] is None)
check("invited user may see the private room", state(IR, B)["room"]["id"] == IR)
check("someone else cannot answer the invitation", "not_found" in err_of(f"select public.game_respond_invite('{INV}', true)", C))
check("accepting joins the private room", val(f"select public.game_respond_invite('{INV}', true)", B)[0] == IR)
check("invitation marked accepted", val(f"select status from public.game_invitations where id='{INV}'")[0] == "accepted")
check("answering twice refused", "invitation_expired" in err_of(f"select public.game_respond_invite('{INV}', true)", B))
check("blocked pair cannot be invited", "not_friends" in err_of(f"select public.game_invite('{IR}','{E}')", A))

print("== quick match")
qb = js("select public.game_queue_join('trivia')", F)[0]
check("first in the queue waits", qb["status"] == "waiting", qb)
check("one waiting entry per user", js("select public.game_queue_join('trivia')", F)[0]["id"] == qb["id"] and val(f"select count(*) from public.game_matchmaking_queue where user_id='{F}' and status='waiting'")[0] == "1")
qg = js("select public.game_queue_join('trivia')", G)[0]
check("second player: matched into a new room", qg["status"] == "matched" and qg["room_id"], qg)
qb2 = js("select public.game_queue_status()", F)[0]
check("first player sees the same room", qb2["status"] == "matched" and qb2["room_id"] == qg["room_id"], qb2)
s = state(qg["room_id"], F)
check("match room: public, from matchmaking, both ready", s["room"]["source"] == "matchmaking" and all(p["is_ready"] for p in s["participants"]) and len(s["participants"]) == 2)
qd = js("select public.game_queue_join('trivia')", D)[0]
check("next player joins the open match room", qd["status"] == "matched" and qd["room_id"] == qg["room_id"], qd)
js("select public.game_queue_join('memory')", C)
val("select public.game_queue_leave()", C)
check("leaving the queue cancels the entry", val(f"select status from public.game_matchmaking_queue where user_id='{C}' order by queued_at desc limit 1")[0] == "cancelled")
check("tolerance widens with waiting time, capped", val("select public._game_tolerance(0) || ',' || public._game_tolerance(30) || ',' || public._game_tolerance(100000)")[0] == "150,450,2000")

print("== host hand-over, expiry, leaving")
HR, e = val("select public.game_create_room('trivia','Host test')", C)
val(f"select public.game_join_room('{HR}')", D)
run(f"update public.game_room_participants set last_seen_at = now() - interval '5 minutes' where room_id='{HR}' and user_id='{C}'")
s = state(HR, D)
check("host gone for 90 s: next player becomes host", s["room"]["host_id"] == D, s["room"]["host_id"])
val(f"select public.game_leave_room('{HR}')", D)
val(f"select public.game_leave_room('{HR}')", C)
check("empty lobby is cancelled", val(f"select status from public.game_rooms where id='{HR}'")[0] == "cancelled")
XR, e = val("select public.game_create_room('memory','Old room')", G)
run(f"update public.game_rooms set last_activity_at = now() - interval '3 hours' where id='{XR}'")
js("select public.game_list_rooms()", A)
check("idle lobby expires after 2 h", val(f"select status from public.game_rooms where id='{XR}'")[0] == "expired")
rooms = js("select public.game_list_rooms()", A)[0]
check("room list: public/friends, waiting, with free seats only", all(r["visibility"] in ("public", "friends") for r in rooms) and XR not in [r["id"] for r in rooms])
check("room list hides rooms of someone who blocked me", all(r["host_id"] != A for r in js("select public.game_list_rooms()", E)[0]))

print("== limits")
for i in range(5):
    run(f"select public.game_create_room('trivia','Spam {i}')", H)
check("at most 5 active rooms per user", "too_many_rooms" in err_of("select public.game_create_room('trivia','one more')", H))
SP, e = val("select public.game_create_room('memory','Rate','private',1,1)", B)
val(f"select public.game_start('{SP}')", B)
errs = [err_of(f"select public.game_act('{SP}', gen_random_uuid(), '{{\"type\":\"flip\",\"index\":99}}')", B) for _ in range(45)]
check("game actions are rate limited (invalid attempts count too)", any("rate_limited" in x for x in errs))

print("== leaderboards and history")
lb = js("select public.game_leaderboard('trivia','all','global')", A)[0]
check("leaderboard from verified results, B first", lb and lb[0]["user_id"] == B and lb[0]["wins"] >= 1, lb[:2])
fl = js("select public.game_leaderboard(null,'week','friends')", A)[0]
check("friends leaderboard: only me and my friends", {x["user_id"] for x in fl} <= {A, B, F})
check("leaderboard hides users I blocked / who blocked me", E not in {x["user_id"] for x in js("select public.game_leaderboard()", A)[0]})
check("bad period refused", "invalid_settings" in err_of("select public.game_leaderboard(null,'year')", A))
hist = js("select public.game_history()", B)[0]
check("history lists my games with opponents", len(hist) >= 2 and all("opponents" in h for h in hist) and any(len(h["opponents"]) == 2 for h in hist))
cat = js("select public.game_catalog()", A)[0]
check("catalogue: 3 games with counters", len(cat) == 3 and all("plays_7d" in g for g in cat) and [g for g in cat if g["id"] == "trivia"][0]["plays_7d"] >= 1)
mine = js("select public.game_my_rooms()", A)[0]
check("my rooms lists rooms to reconnect to", any(r["id"] == R1 for r in mine))
run(f"insert into public.friendships (requester_id, addressee_id, status) values ('{B}','{D}','accepted')")
fp = js("select public.game_friends_playing()", B)[0]
check("friends playing: lists friends in visible rooms", any(x["user"]["id"] in (A, D) for x in fp), fp)

print("== rollback and re-apply")
o, e = run("", file=ROOT / "rollback" / "20260901000001_games_content.down.sql")
check("content rollback runs", "ERROR" not in e, e)
o, e = run("", file=ROOT / "rollback" / "20260901000000_games_phase7.down.sql")
check("schema rollback runs", "ERROR" not in e, e)
check("no game tables or functions left", val("select count(*) from pg_class where relname like 'game\\_%' and relkind='r'")[0] == "0" and val("select count(*) from pg_proc where proname like '%game%' or proname like '\\_trivia%' or proname like '\\_word%' or proname like '\\_memory%'")[0] == "0")
check("chat tables untouched", val("select count(*) from public.chat_limits")[0] != "0")
for m in GAME_MIGS:
    o, e = run("", file=ROOT / "migrations" / m)
    check(f"re-apply {m}", "ERROR" not in e, e)

print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
