# Phase 7 continuation: migration 20261001000000_games_venue_chat.sql (+ rollback) against a LOCAL throwaway Postgres.
# Game tables in a virtual venue room, and game rooms shared into a chat. Every "cannot" must be refused by the DATABASE.
# Setup: createdb -h /tmp -p 5544 -U postgres g8 && python3 local_games_integration.py g8
import json, pathlib, subprocess, sys, uuid

ROOT = pathlib.Path(__file__).resolve().parent.parent
DB = sys.argv[1] if len(sys.argv) > 1 else "g8"
PG = ["psql", "-h", "/tmp", "-p", "5544", "-U", "postgres", "-d", DB, "-At", "-v", "ON_ERROR_STOP=0"]
passed = failed = 0
MIGS = ("20260101000000_create_profiles.sql", "20260210000000_phase2_auth_profiles.sql", "20260301000000_phase3_avatar_social.sql",
        "20260401000000_phase4_realtime_world.sql", "20260501000000_phase5_language_preference.sql", "20260601000000_chat_core.sql",
        "20260602000000_communities.sql", "20260603000000_chat_storage.sql", "20260701000000_avatar_creator_config.sql",
        "20260710000000_room_creator_avatars.sql", "20260801000000_events_phase6.sql",
        "20260901000000_games_phase7.sql", "20260901000001_games_content.sql")
NEW = "20261001000000_games_venue_chat.sql"
DOWN = "20261001000000_games_venue_chat.down.sql"


def run(sql, user=None, file=None):
    pre = f"set role authenticated; select set_config('request.jwt.claim.sub','{user}',false);" if user else ""
    args = PG + (["-f", str(file)] if file else ["-c", pre + sql])
    p = subprocess.run(args, capture_output=True, text=True)
    out = [l for l in p.stdout.split("\n") if l != ""]
    if user:
        out = out[2:]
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


def card(mid, user):
    return js(f"select public.game_chat_invite('{mid}')", user)


for f in ("verification/shim.sql", "verification/shim_realtime.sql", "verification/shim_chat.sql"):
    run("", file=ROOT / f)
for m in MIGS:
    o, e = run("", file=ROOT / "migrations" / m)
    assert "ERROR" not in e, (m, e)

print("== apply (twice: idempotent)")
for i in range(2):
    o, e = run("", file=ROOT / "migrations" / NEW)
    check(f"{NEW} run {i + 1} has no error", "ERROR" not in e, e)

ids = {n: str(uuid.uuid4()) for n in "abcdefgh"}
for n, i in ids.items():
    run(f"insert into auth.users(id,email,raw_user_meta_data) values('{i}','{n}@x.co','{{\"username\":\"player_{n}x\",\"display_name\":\"Player {n}\"}}')")
A, B, C, D, E, F, G, H = (ids[n] for n in "abcdefgh")
# A-B, A-C, C-F are friends. D is a stranger to everyone but accepts messages from anyone. E blocked A.
run(f"insert into public.friendships (requester_id, addressee_id, status) values ('{A}','{B}','accepted'), ('{C}','{A}','accepted'), ('{C}','{F}','accepted')")
run(f"insert into public.user_blocks (blocker_id, blocked_id) values ('{E}','{A}')")
run(f"update public.user_privacy_settings set allow_messages='everyone' where user_id='{D}'")
# Local test database only: more rooms per user than production allows, so one script can walk through every case.
run("update public.chat_limits set max_count = 30 where action = 'game_active_rooms'")

print("== grants")
for fn in ("game_create_venue_room", "game_venue_rooms", "game_join_venue_room", "game_share_to_chat", "game_chat_invite", "game_join_from_chat"):
    check(f"{fn}: SECURITY DEFINER, empty search_path", val(f"select prosecdef::text || ':' || array_to_string(proconfig, ',') from pg_proc where proname='{fn}'")[0] == 'true:search_path=""')
    check(f"{fn}: not for anon", val(f"select bool_or(has_function_privilege('anon', p.oid, 'execute')) from pg_proc p where proname='{fn}'")[0] == "f")
    check(f"{fn}: for signed-in users", val(f"select bool_and(has_function_privilege('authenticated', p.oid, 'execute')) from pg_proc p where proname='{fn}'")[0] == "t")
for fn in ("_game_venue_check", "_game_chat_invite", "_game_room_json"):
    check(f"{fn}: internal (no client execute)", val(f"select bool_or(has_function_privilege('authenticated', p.oid, 'execute')) from pg_proc p where proname='{fn}'")[0] == "f")
check("client still cannot read game_rooms", "permission denied" in err_of("select venue_room_id from public.game_rooms", A))
check("client cannot write messages directly", "permission denied" in err_of(f"insert into public.messages (conversation_id, sender_id, type, content, metadata) values (gen_random_uuid(), '{A}', 'game_invite', 'x', '{{}}')", A))

print("== venue tables")
vr, e = js("select public.create_room('cafe','Cafe tables',10,'public')", A)
V = vr["room_id"]
check("B enters the venue room", js(f"select public.join_room('{V}')", B)[0] is not None)
check("G enters the venue room", js(f"select public.join_room('{V}')", G)[0] is not None)
check("E (who blocked the host A) cannot even enter the venue room", js(f"select public.join_room('{V}')", E)[0] is None)
check("outsider cannot open a table", "not_in_venue" in err_of(f"select public.game_create_venue_room('{V}','trivia','Table 1')", D))
check("outsider cannot list tables", "not_in_venue" in err_of(f"select public.game_venue_rooms('{V}')", D))
check("unknown venue room: not_found", "not_found" in err_of(f"select public.game_create_venue_room('{uuid.uuid4()}','trivia','x')", A))
check("table validation is the normal one (unknown game)", "unknown_game" in err_of(f"select public.game_create_venue_room('{V}','chess','x')", A))
T1, e = val(f"select public.game_create_venue_room('{V}','trivia','Table 1',null,4,'{{\"rounds\":5}}')", A)
check("A opens a trivia table", len(T1) == 36, e)
check("table is linked and private by default", val(f"select venue_room_id::text || ':' || visibility from public.game_rooms where id='{T1}'")[0] == f"{V}:private")
check("private table is not in the public lobby list", all(r["id"] != T1 for r in js("select public.game_list_rooms()", D)[0]))
lst = js(f"select public.game_venue_rooms('{V}')", B)[0]
check("B sees the table in the venue list, without its code", len(lst) == 1 and lst[0]["id"] == T1 and lst[0]["code"] is None and lst[0]["venue_room_id"] is None, lst)
run(f"insert into public.user_blocks (blocker_id, blocked_id) values ('{G}','{A}')")
check("G, in the venue, does not see a table of someone G blocked", js(f"select public.game_venue_rooms('{V}')", G)[0] == [])
check("G cannot join that table", "not_found" in err_of(f"select public.game_join_venue_room('{T1}')", G))
check("outsider cannot join the private table by id", "not_allowed" in err_of(f"select public.game_join_room('{T1}')", D))
check("outsider cannot join through the venue path", "not_in_venue" in err_of(f"select public.game_join_venue_room('{T1}')", D))
NV, e = val("select public.game_create_room('memory','No venue','public')", C)
check("venue path does not work for a room without a venue", "not_found" in err_of(f"select public.game_join_venue_room('{NV}')", B))
check("B joins the table from the venue", val(f"select public.game_join_venue_room('{T1}')", B)[0] == T1)
s = js(f"select public.game_state('{T1}')", B)[0]
check("joined players get the venue link (to go back)", s["room"]["venue_room_id"] == V, s["room"])
check("joining twice is a reconnect", val(f"select public.game_join_venue_room('{T1}')", B)[0] == T1 and val(f"select count(*) from public.game_room_participants where room_id='{T1}'")[0] == "2")
# The table runs on the unchanged engine.
val(f"select public.game_set_ready('{T1}', true)", B)
check("the table starts like any room", len(val(f"select public.game_start('{T1}')", A)[0]) == 36)
s = js(f"select public.game_state('{T1}')", A)[0]
check("trivia question shown without the answer", s["session"]["phase"] == "question" and s["session"]["view"]["correct"] is None, s["session"])
r, e = js(f"select public.game_act('{T1}', gen_random_uuid(), '{{\"type\":\"answer\",\"choice\":0}}')", A)
check("a move on a venue table is judged by the server", r is not None and r.get("ok") is True, (r, e))
check("venue list shows the table as playing", js(f"select public.game_venue_rooms('{V}')", B)[0][0]["status"] == "in_progress")
# Membership is a heartbeat lease: someone whose beat is stale is no longer in the venue.
run(f"update public.room_participants set last_seen_at = now() - interval '10 minutes' where room_id='{V}' and user_id='{B}'")
check("stale venue membership: cannot open a table", "not_in_venue" in err_of(f"select public.game_create_venue_room('{V}','memory','x')", B))
run(f"update public.room_participants set last_seen_at = now() where room_id='{V}' and user_id='{B}'")
run("update public.chat_limits set max_count = 2 where action = 'game_venue_tables'")
T2, e = val(f"select public.game_create_venue_room('{V}','memory','Table 2')", B)
check("second table (limit 2 for this test)", len(T2) == 36, e)
check("table cap per venue room: venue_tables_full", "venue_tables_full" in err_of(f"select public.game_create_venue_room('{V}','word_chain','Table 3')", A))
run("update public.chat_limits set max_count = 6 where action = 'game_venue_tables'")
run(f"select public.close_room('{V}')", A)
check("venue room is closed", val(f"select status from public.virtual_rooms where id='{V}'")[0] == "closed")
check("closed venue room: no new tables", "not_found" in err_of(f"select public.game_create_venue_room('{V}','memory','x')", A))
check("game state is separate: the table still exists after the venue closed", val(f"select status from public.game_rooms where id='{T1}'")[0] == "in_progress")

print("== chat sharing: direct conversation")
DM, e = val(f"select public.start_direct_conversation('{B}')", A)
check("A and B have a direct conversation", len(DM) == 36, e)
R2, e = val("select public.game_create_room('memory','Memory with friends','private',4)", A)
check("non-participant cannot share a room", "not_allowed" in err_of(f"select public.game_share_to_chat('{R2}','{DM}')", B))
check("cannot share into a conversation I am not in", "not_member" in err_of(f"select public.game_share_to_chat('{R2}','{DM}')", D))
cid = str(uuid.uuid4())
m1, e = js(f"select public.game_share_to_chat('{R2}','{DM}','{cid}')", A)
check("A shares the room into the DM", m1 and m1["type"] == "game_invite" and m1["content"] == "Memory with friends", (m1, e))
check("message carries only room id and game id (no code)", m1 and set(m1["metadata"].keys()) == {"room_id", "game_id"} and m1["metadata"]["room_id"] == R2, m1 and m1["metadata"])
m1b, e = js(f"select public.game_share_to_chat('{R2}','{DM}','{cid}')", A)
check("same client id: same message, no duplicate", m1b and m1b["id"] == cid and val(f"select count(*) from public.messages where type='game_invite' and conversation_id='{DM}'")[0] == "1")
check("send_message cannot forge a game invite", "invalid_input" in err_of(f"select public.send_message('{DM}','game_invite','x',null,null,'[]'::jsonb,'{{}}','{{\"room_id\":\"{R2}\",\"game_id\":\"memory\"}}'::jsonb)", A))
check("B got an unread count", val(f"select unread_count from public.conversation_user_state where conversation_id='{DM}' and user_id='{B}'")[0] == "1")
check("B got an in-app notification for the message", val(f"select count(*) from public.notification_events where user_id='{B}' and message_id='{cid}'")[0] == "1")
c, e = card(cid, B)
check("B's card: open, with game, room name, players, sharer", c and c["state"] == "open" and c["game_id"] == "memory" and c["room_name"] == "Memory with friends" and c["players"] == 1 and c["max_players"] == 4 and c["sender"]["id"] == A, (c, e))
check("card has no code, settings or participant list", c and not ({"code", "settings", "participants"} & set(c.keys())))
check("outsider cannot read the card", "not_found" in err_of(f"select public.game_chat_invite('{cid}')", D))
check("outsider cannot read the message row (RLS)", val(f"select count(*) from public.messages where id='{cid}'", D)[0] == "0")
check("outsider cannot join through the message", "not_found" in err_of(f"select public.game_join_from_chat('{cid}')", D))
check("room id from the message alone does not open a private room", "not_allowed" in err_of(f"select public.game_join_room('{R2}')", D))
TXT = js(f"select public.send_message('{DM}','text','hello')", A)[0]["id"]
check("a plain text message id is refused", "not_found" in err_of(f"select public.game_join_from_chat('{TXT}')", B))
check("B joins from the card", val(f"select public.game_join_from_chat('{cid}')", B)[0] == R2)
check("card now says joined", card(cid, B)[0]["state"] == "joined")
check("joining again is a reconnect", val(f"select public.game_join_from_chat('{cid}')", B)[0] == R2 and val(f"select count(*) from public.game_room_participants where room_id='{R2}' and status='joined'")[0] == "2")

print("== chat sharing: group, rules of the room")
GRP, e = val(f"select public.create_group('Game night','',array['{B}','{C}','{D}']::uuid[])", A)
check("A creates a group with B, C (friends) and D (stranger)", len(GRP) == 36, e)
R3, e = val("select public.game_create_room('word_chain','Words','private',3)", A)
m3, e = js(f"select public.game_share_to_chat('{R3}','{GRP}')", A)
M3 = m3["id"]
check("D (not a friend of the sharer, private room): not_allowed", card(M3, D)[0]["state"] == "not_allowed")
check("D cannot join", "not_allowed" in err_of(f"select public.game_join_from_chat('{M3}')", D))
check("C (friend of the sharer) joins", val(f"select public.game_join_from_chat('{M3}')", C)[0] == R3)
check("B joins (3/3)", val(f"select public.game_join_from_chat('{M3}')", B)[0] == R3)
run(f"update public.user_privacy_settings set allow_messages='everyone' where user_id='{F}'")
run(f"select public.add_group_members('{GRP}', array['{F}']::uuid[])", A)
check("F is neither friend of sharer A nor in a public room: not_allowed comes before full", card(M3, F)[0]["state"] == "not_allowed")
R4, e = val("select public.game_create_room('memory','Open table','public',2)", A)
m4, e = js(f"select public.game_share_to_chat('{R4}','{GRP}')", A)
M4 = m4["id"]
check("public room: D (stranger) may join from the card", card(M4, D)[0]["state"] == "open")
check("D joins (2/2)", val(f"select public.game_join_from_chat('{M4}')", D)[0] == R4)
check("full: card says full", card(M4, B)[0]["state"] == "full")
check("full: join refused with room_full", "room_full" in err_of(f"select public.game_join_from_chat('{M4}')", B))
val(f"select public.game_set_ready('{R4}', true)", D)
val(f"select public.game_start('{R4}')", A)
check("started: card says in_progress", card(M4, B)[0]["state"] == "in_progress")
check("started: join refused with game_in_progress", "game_in_progress" in err_of(f"select public.game_join_from_chat('{M4}')", B))
check("cannot share a room that is playing", "game_in_progress" in err_of(f"select public.game_share_to_chat('{R4}','{GRP}')", A))
R5, e = val("select public.game_create_room('trivia','Sharer leaves','private',4)", C)
m5, e = js(f"select public.game_share_to_chat('{R5}','{GRP}')", C)
M5 = m5["id"]
check("F (friend of sharer C) sees open", card(M5, F)[0]["state"] == "open")
R6, e = val("select public.game_create_room('trivia','Host stays','private',4)", A)
val(f"select public.game_join_from_chat('{cid}')", B)
code6 = js(f"select public.game_state('{R6}')", A)[0]["room"]["code"]
val(f"select public.game_join_by_code('{code6}')", C)
m6, e = js(f"select public.game_share_to_chat('{R6}','{GRP}')", C)
M6 = m6["id"]
run(f"select public.game_leave_room('{R6}')", C)
check("sharer left the room: card says expired", card(M6, F)[0]["state"] == "expired")
check("sharer left: join refused (invitation_expired)", "invitation_expired" in err_of(f"select public.game_join_from_chat('{M6}')", F))
run(f"select public.game_leave_room('{R5}')", C)
check("everyone left: room closed", card(M5, F)[0]["state"] == "closed" and "room_closed" in err_of(f"select public.game_join_from_chat('{M5}')", F))
R7, e = val("select public.game_create_room('memory','Kick test','private',4)", A)
m7, e = js(f"select public.game_share_to_chat('{R7}','{GRP}')", A)
M7 = m7["id"]
val(f"select public.game_join_from_chat('{M7}')", C)
run(f"select public.game_kick('{R7}','{C}')", A)
check("kicked player: card says not_allowed", card(M7, C)[0]["state"] == "not_allowed")
check("kicked player cannot come back through chat", "not_allowed" in err_of(f"select public.game_join_from_chat('{M7}')", C))
run(f"insert into public.user_blocks (blocker_id, blocked_id) values ('{B}','{A}')")
check("after a block: card unavailable, no room details", card(M7, B)[0]["state"] == "unavailable" and "room_name" not in card(M7, B)[0])
check("after a block: join refused", "not_found" in err_of(f"select public.game_join_from_chat('{M7}')", B))
run(f"delete from public.user_blocks where blocker_id='{B}' and blocked_id='{A}'")
check("the sharer can delete the invite", "ERROR" not in run(f"select public.delete_chat_message('{M7}')", A)[1])
check("deleted invite: card gone", "not_found" in err_of(f"select public.game_chat_invite('{M7}')", B))
check("a game_invite without room_id is refused by the table", "messages_game_invite_has_room" in err_of(f"insert into public.messages (conversation_id, sender_id, type, content, metadata) values ('{GRP}', '{A}', 'game_invite', 'x', '{{}}')", None))
run("update public.chat_limits set max_count = 1 where action = 'game_chat_share'")
R8, e = val("select public.game_create_room('memory','Rate','private',4)", B)
js(f"select public.game_share_to_chat('{R8}','{DM}')", B)
check("share rate limit", "rate_limited" in err_of(f"select public.game_share_to_chat('{R8}','{DM}')", B))
run("update public.chat_limits set max_count = 20 where action = 'game_chat_share'")

print("== rollback and re-apply")
n_inv = val("select count(*) from public.messages where type='game_invite'")[0]
o, e = run("", file=ROOT / "rollback" / DOWN)
check("rollback runs", "ERROR" not in e, e)
check("shared invites kept as text messages", val("select count(*) from public.messages where type='game_invite'")[0] == "0" and int(n_inv) > 0)
check("new functions gone, column gone", val("select count(*) from pg_proc where proname in ('game_share_to_chat','game_venue_rooms','_game_chat_invite')")[0] == "0"
      and val("select count(*) from information_schema.columns where table_name='game_rooms' and column_name='venue_room_id'")[0] == "0")
s = js(f"select public.game_state('{R2}')", A)[0]
check("game engine works after rollback (room JSON without venue link)", s and "venue_room_id" not in s["room"], s and s["room"])
for i in range(2):
    o, e = run("", file=ROOT / "migrations" / NEW)
    check(f"re-apply run {i + 1}", "ERROR" not in e, e)

print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
