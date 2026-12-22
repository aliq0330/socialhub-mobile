# SocialHub "Canli" screens: migration 20261225000000_canli_design.sql (+ rollback) against a LOCAL throwaway Postgres 16 with every
# earlier migration applied first. Not for production. Users are independent auth.users rows acting through their own JWT claim.
# Setup: createdb -h /tmp -p 5544 -U postgres -T template0 -E UTF8 --locale=C.UTF-8 cl && python3 local_canli.py cl
import json, pathlib, subprocess, sys, uuid

ROOT = pathlib.Path(__file__).resolve().parent.parent
DB = sys.argv[1] if len(sys.argv) > 1 else "cl"
PG = ["psql", "-h", "/tmp", "-p", "5544", "-U", "postgres", "-d", DB, "-At", "-v", "ON_ERROR_STOP=0"]
NEW, DOWN = "20261225000000_canli_design.sql", "20261225000000_canli_design.down.sql"
passed = failed = 0


def run(sql, user=None, file=None, role=None):
    pre = ""
    if user:
        pre = f"set role authenticated; select set_config('request.jwt.claim.sub','{user}',false);"
    elif role:
        pre = f"set role {role}; select set_config('request.jwt.claim.sub','',false);"
    p = subprocess.run(PG + (["-f", str(file)] if file else ["-c", pre + sql]), capture_output=True, text=True)
    out = [l for l in p.stdout.split("\n") if l != ""]
    if pre:
        out = out[2:] if user else out[1:]
    return out, p.stderr.strip()


def val(sql, user=None, role=None):
    out, err = run(sql, user, role=role)
    return (out[-1] if out else ""), err


def js(sql, user=None, role=None):
    v, err = val(sql, user, role)
    try:
        return (json.loads(v) if v else None), err
    except json.JSONDecodeError:
        return None, err or v


def check(name, cond, info=""):
    global passed, failed
    if cond:
        passed += 1
        print("  PASS", name)
    else:
        failed += 1
        print("  FAIL", name, str(info)[:500])


def refused(err, code):
    return code in (err or "")


def apply(f, folder="migrations"):
    o, e = run("", file=ROOT / folder / f)
    return e


def q(s):
    return s.replace("'", "''")


# ---------------------------------------------------------------- setup
for f in ("verification/shim.sql", "verification/shim_realtime.sql", "verification/shim_chat.sql"):
    run("", file=ROOT / f)
run("do $$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if; end $$;"
    "grant usage on schema public to service_role")
for m in sorted(p.name for p in (ROOT / "migrations").glob("*.sql")):
    if m >= NEW:
        continue
    e = apply(m)
    assert "ERROR" not in e, (m, e)

print("== apply")
e1 = apply(NEW)
check("migration applies on top of every earlier one", "ERROR" not in e1, e1)
e2 = apply(NEW)
check("migration applies a second time (idempotent)", "ERROR" not in e2, e2)

U = {n: str(uuid.uuid4()) for n in "abcd"}
for n, i in U.items():
    run(f"insert into auth.users(id,email,raw_user_meta_data) values('{i}','{n}@x.co','{{\"username\":\"user_{n}x\",\"display_name\":\"User {n}\"}}')")
A, B, C, D = (U[n] for n in "abcd")


def notes(user, typ):
    return int(val(f"select count(*) from public.notification_events where user_id='{user}' and type='{typ}'")[0] or 0)


print("== friendships")
run(f"insert into public.friendships(requester_id, addressee_id, status) values ('{B}','{A}','pending')")
check("a friend request notifies the addressee once", notes(A, "friend_request_received") == 1)
check("the request names the sender", val(f"select params->>'sender_name' from public.notification_events where user_id='{A}' and type='friend_request_received'")[0] == "User b")
run(f"update public.friendships set status='accepted' where requester_id='{B}' and addressee_id='{A}'")
check("accepting notifies the requester", notes(B, "friend_request_accepted") == 1)
run(f"insert into public.user_blocks(blocker_id, blocked_id) values ('{D}','{A}')")

print("== venues")
r, e = js(f"select public.create_room('beach', 'Sahil', 10, 'public')", A)
check("A opens a public beach room", r and "room_id" in r, e)
rid = r["room_id"]
for u in (B, C):
    _, e = val(f"select public.join_room('{rid}')", u)
    assert not e, e
q_sum = "select coalesce(jsonb_agg(to_jsonb(s) order by s.venue_id), '[]') from public.live_venue_summary() s"
s, e = js(q_sum, A)
check("a friend who hides their online status is not named", s and s[0]["friends"] == [], e or s)
run(f"insert into public.user_privacy_settings(user_id, show_online_status) values ('{B}', true), ('{A}', true) on conflict (user_id) do update set show_online_status = true")
s, e = js(q_sum, A)
check("A sees three people on the beach", s and s[0]["venue_id"] == "beach" and s[0]["people"] == 3, e or s)
check("A's friends there: only B", s and [f["name"] for f in s[0]["friends"]] == ["User b"], s)
check("the friend entry carries the room id", s and s[0]["friends"][0]["room_id"] == rid, s)
s, e = js(q_sum, C)
check("a stranger gets the count without names", s and s[0]["people"] == 3 and s[0]["friends"] == [], e or s)
s, e = js(q_sum, D)
check("someone who blocked the host does not count that room", s == [], e or s)
_, e = val(q_sum, role="anon")
check("signed-out callers cannot run it", "permission denied" in e, e)
r2, e = js(f"select public.create_room('park', 'Arkadaşlar', 10, 'friends')", A)
rid2 = r2["room_id"]
s, _ = js(q_sum, C)
check("a friends-only room is not counted for a stranger", s is not None and all(x["venue_id"] != "park" for x in s), s)

print("== room invite")
run(f"insert into public.user_privacy_settings(user_id, allow_invites) values ('{C}', 'everyone') on conflict (user_id) do update set allow_invites = 'everyone'")
_, e = val(f"select public.invite_to_room('{rid2}', '{C}')", A)
check("inviting notifies the invited person", not e and notes(C, "venue_invite_received") == 1, e)
check("the invite names the room and venue", val(f"select params->>'venue_name' || '/' || (params->>'venue_id') from public.notification_events where user_id='{C}' and type='venue_invite_received'")[0] == "Arkadaşlar/park")
val(f"select public.invite_to_room('{rid2}', '{C}')", A)
check("inviting again does not notify twice", notes(C, "venue_invite_received") == 1)

print("== level up")
run(f"insert into public.reward_profiles(user_id, xp) values ('{A}', 0) on conflict (user_id) do update set xp = 0")
run(f"update public.reward_profiles set xp = xp + 1 where user_id='{A}'")
check("XP inside the same level says nothing", notes(A, "level_up") == 0)
run(f"update public.reward_profiles set xp = public._reward_level_xp(3) where user_id='{A}'")
check("reaching a new level notifies once", notes(A, "level_up") == 1)
check("with the level number", val(f"select params->>'level' from public.notification_events where user_id='{A}' and type='level_up'")[0] == "3")

print("== followed tags")
_, e = val("insert into public.tag_follows(user_id, tag) values ('%s','plaj') returning tag" % A, A)
check("A follows #plaj", not e, e)
_, e = val(f"insert into public.tag_follows(user_id, tag) values ('{B}','plaj')", A)
check("A cannot follow for B", "row-level security" in e, e)
v, e = val("select count(*) from public.tag_follows", C)
check("others do not see the follow", v == "0", e or v)
_, e = val(f"insert into public.tag_follows(user_id, tag) values ('{A}','BAD TAG')", A)
check("a tag that is no tag is refused", "check constraint" in e, e)
_, e = val(f"select public.create_post('{uuid.uuid4()}', 'kumsal #plaj', 'public')", C)
check("a public post with the tag notifies the follower", not e and notes(A, "followed_tag_post") == 1, e)
val(f"select public.create_post('{uuid.uuid4()}', 'yine #plaj', 'public')", C)
check("only once a day per tag", notes(A, "followed_tag_post") == 1)
val(f"select public.create_post('{uuid.uuid4()}', 'benim #plaj', 'public')", A)
check("not for my own post", notes(A, "followed_tag_post") == 1)
val(f"select public.create_post('{uuid.uuid4()}', 'gizli #plaj', 'friends')", B)
check("not for a friends-only post", notes(A, "followed_tag_post") == 1)

print("== tag numbers")
s, e = js("select public.tag_stats('PLAJ')", A)
check("posts, people, today and following", s == {"posts": 4, "people": 3, "today": 4, "following": True}, e or s)
s, e = js("select public.tag_stats('plaj')", C)
check("a stranger does not count the friends-only post", s == {"posts": 3, "people": 2, "today": 3, "following": False}, e or s)
_, e = val("select public.tag_stats('plaj')", role="anon")
check("signed-out callers cannot run it", "permission denied" in e, e)
for fn in ("_notify_friendship()", "_notify_room_invite()", "_notify_level_up()", "_notify_tag_followers()", "_notify_targets()", "_shown_name(uuid)"):
    check(f"{fn} is not callable by clients", val(f"select has_function_privilege('authenticated', 'public.{fn}', 'execute')")[0] == "f")

print("== notification targets")
def put(user, typ, params, dedupe):
    run(f"insert into public.notification_events(user_id, type, params, dedupe_key) values ('{user}','{typ}','{json.dumps(params)}','{dedupe}')")
    return val(f"select params::text from public.notification_events where user_id='{user}' and dedupe_key='{dedupe}'")[0]


ref = str(uuid.uuid4())
v = json.loads(put(A, "event_updated", {"event_title": "x"}, f"evupd:{ref}:{A}:1"))
check("an event notification carries the event id", v.get("event_id") == ref, v)
v = json.loads(put(A, "community_invite", {"community_name": "x"}, f"cinv:{ref}:{A}:1"))
check("a community invite carries the community id", v.get("community_id") == ref, v)
v = json.loads(put(A, "report_update", {"status": "resolved"}, f"report:{ref}:resolved"))
check("other notifications are left alone", v == {"status": "resolved"}, v)
v = json.loads(put(A, "game_invite", {}, "ginv:not-a-uuid"))
check("a dedupe key without an id is left alone", v == {}, v)

print("== mutual friends in search")
# A and B are friends (above). C becomes B's friend only: A shares B with C.
run(f"insert into public.friendships(requester_id, addressee_id, status) values ('{C}','{B}','accepted')")
s, e = js("select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.search_users('user_', 20) t", A)
by = {r["username"]: r for r in (s or [])}
check("search counts the friends I share", by.get("user_cx", {}).get("mutual") == 1, e or s)
check("a friend with no one in common counts zero", by.get("user_bx", {}).get("mutual") == 0, e or s)
_, e = val("select * from public.search_users('user_')", role="anon")
check("signed-out callers cannot search", "permission denied" in e, e)
run(f"delete from public.friendships where requester_id='{C}' and addressee_id='{B}'")

print("== 3D rooms")
r, e = js("select public.create_room('cafe', 'Kahve', 4, 'public')", A)
croom = r["room_id"]
code, e = val(f"select public.room_code('{croom}')", A)
check("the host reads a six character code", len(code) == 6 and code.isalnum(), e or code)
_, e = val(f"select public.room_code('{croom}')", C)
check("someone outside the room cannot read it", "not_found" in e, e)
_, e = val(f"select code from public.virtual_rooms where id='{croom}'", A)
check("the code column is not readable directly", "permission denied" in e, e)
js(f"select public.join_room('{croom}')", C)
got, e = val(f"select public.room_code('{croom}')", C)
check("a member of a public room may pass the code on", got == code, e or got)
val(f"select public.update_room('{croom}', new_access => 'invite')", A)
got, e = val(f"select coalesce(public.room_code('{croom}'), 'NULL')", C)
check("but not the code of an invite-only room", got == "NULL", e or got)
got, e = val(f"select coalesce(public.redeem_room_code('zzzzzz')::text, 'NULL')", D)
check("a wrong code answers null", got == "NULL", e or got)
pretty = code[:3].lower() + "-" + code[3:].lower()
got, e = val(f"select public.redeem_room_code('{pretty}')", B)
check("the right code, typed loosely, invites", got == croom, e or got)
j, e = js(f"select public.join_room('{croom}')", B)
check("and the normal join then works", j and j["room_id"] == croom, e or j)
got, e = val(f"select coalesce(public.redeem_room_code('{code}')::text, 'NULL')", D)
check("someone who blocked the host gets nothing", got == "NULL", e or got)
for _ in range(25):
    _, e = val("select public.redeem_room_code('zzzzzz')", C)
check("guessing is rate limited", "rate_limited" in e, e)
_, e = val(f"select public.post_message('{croom}', 'merhaba')", A)
check("chat works by default", not e, e)
run(f"update public.virtual_rooms set settings = '{{\"chat\": false}}' where id='{croom}'")
_, e = val(f"select public.post_message('{croom}', 'merhaba')", A)
check("a room with chat off refuses messages", "chat_off" in e, e)
s, e = js(f"select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.venue_room_faces('cafe') t", A)
check("the room card lists who is inside, friends first", s and len(s[0]["people"]) == 3 and s[0]["people"][0]["friend"] is True, e or s)
s, e = js(f"select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.venue_room_faces('cafe') t", D)
check("a room the caller may not see is not listed", s == [], e or s)
_, e = val("select * from public.venue_room_faces('cafe')", role="anon")
check("signed-out callers cannot run it", "permission denied" in e, e)
_, e = val(f"insert into public.venue_favorites(user_id, venue_id) values ('{A}','cafe') returning venue_id", A)
check("A marks a favourite", not e, e)
_, e = val(f"insert into public.venue_favorites(user_id, venue_id) values ('{B}','cafe') returning venue_id", A)
check("but not for someone else", "row-level security" in e, e)
v, e = val("select count(*) from public.venue_favorites", C)
check("others do not see it", v == "0", e or v)
for u in (A, B, C):
    val(f"select public.leave_room('{croom}')", u)

print("== post venue")
pid = str(uuid.uuid4())
val(f"select public.create_post('{pid}', 'sahilden', 'public')", A)
j, e = js(f"select public.set_post_venue('{pid}', 'beach')", A)
check("the author sets the venue and the post JSON carries it", j and j.get("venue_id") == "beach" and "can_moderate" in j, e or j)
_, e = val(f"select public.set_post_venue('{pid}', 'park')", C)
check("someone else cannot", "not_found" in e, e)
_, e = val(f"select public.set_post_venue('{pid}', 'Bad Venue')", A)
check("a venue id that is no id is refused", "invalid_input" in e, e)
j, e = js(f"select public.get_post('{pid}')", C)
check("readers see the venue", j and (j.get("post") or j).get("venue_id") == "beach", e or j)

print("== comment photos")
def add(user, post, body, image=None, parent=None):
    cid = str(uuid.uuid4())
    img = f"'{image}'::jsonb" if image else "null"
    par = f"'{parent}'" if parent else "null"
    j, e = js(f"select public.add_comment('{cid}', '{post}', '{body}', {par}, {img})", user)
    return cid, j, e


def upload(user, post, name="c.jpg"):
    path = f"{post}/{user}/{name}"
    _, e = val(f"insert into storage.objects(bucket_id, name) values ('post-images', '{path}') returning name", user)
    return path, e


path, e = upload(C, pid)
check("someone who sees the post can upload a photo into their own folder", not e, e)
_, e = val(f"insert into storage.objects(bucket_id, name) values ('post-images', '{pid}/{A}/x.jpg')", C)
check("but not into another person's folder", "row-level security" in e, e)
hidden = str(uuid.uuid4())
val(f"select public.create_post('{hidden}', 'sadece arkadaslar', 'friends')", B)
_, e = upload(C, hidden)
check("nor under a post they cannot see", "row-level security" in e, e)
img = json.dumps({"path": path, "mime": "image/jpeg", "width": 800, "height": 600})
cid, j, e = add(C, pid, "bak", img)
check("a comment keeps its photo", j and j["image"]["path"] == path and j["image"]["width"] == 800, e or j)
only, j, e = add(C, pid, "", img)
check("a photo alone is a comment", j and j["body"] == "" and j["image"], e or j)
_, _, e = add(C, pid, "")
check("an empty comment without a photo is refused", "invalid_input" in e, e)
_, _, e = add(A, pid, "calinti", img)
check("another person's file cannot be attached", "invalid_input" in e, e)
_, _, e = add(C, pid, "yok", json.dumps({"path": f"{pid}/{C}/missing.jpg", "mime": "image/jpeg"}))
check("a file that was never uploaded is refused", "invalid_input" in e, e)
j, e = js(f"select public.add_comment('{uuid.uuid4()}', '{pid}', 'eski cagri', null)", A)
check("the four-argument call of older apps still works", j and j.get("image") is None, e or j)
v, e = val(f"select count(*) from storage.objects where name='{path}'", A)
check("the post's reader can read the photo", v == "1", e or v)
j, e = js(f"select public.edit_comment('{only}', '')", C)
check("a photo-only comment can be saved without text", j and j["body"] == "", e or j)
j, e = js(f"select public.delete_comment('{cid}')", C)
check("deleting my comment lists its file for removal", j and j["files"] == [{"bucket": "post-images", "path": path}], e or j)
check("and hides the photo", val(f"select image is null from public.post_comments where id='{cid}'")[0] == "t")
j, e = js(f"select public.delete_comment('{only}')", A)
check("the post author removing it gets no file list", j and j["files"] == [], e or j)

print("== event reminders and who is coming")
ev, e = js("select to_jsonb(public.create_event('Konser','', 'concert', 'concert-arena', now() + interval '30 minutes', now() + interval '90 minutes'))", A)
eid = (ev or {}).get("id")
check("an event to be reminded of", bool(eid), e)
_, e = val(f"insert into public.event_reminders(event_id) values ('{eid}')", C)
check("I can ring the bell of an event I see", e == "", e)
_, e = val(f"insert into public.event_reminders(user_id, event_id) values ('{D}', '{eid}')", C)
check("not for someone else", "row-level security" in e, e)
check("another person's bell is not visible", val("select count(*) from public.event_reminders", D)[0] == "0")
_, e = val("select public.create_event_reminders()", C)
check("clients cannot run the reminder writer", "permission denied" in e, e)
before = notes(C, "event_starting_soon")
run("select public.create_event_reminders()")
run("select public.create_event_reminders()")
check("the bell brings exactly one reminder", notes(C, "event_starting_soon") == before + 1, notes(C, "event_starting_soon"))
check("the organizer, who is going, is reminded too", notes(A, "event_starting_soon") >= 1)
run(f"insert into public.world_event_participants(event_id, user_id, status) values ('{eid}', '{B}', 'going')")
run(f"insert into public.friendships(requester_id, addressee_id, status) values ('{C}','{B}','accepted')")
meta, e = js(f"select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.event_people_meta('{eid}') t", C)
by = {r["user_id"]: r for r in (meta or [])}
check("who is coming: my friends are marked", by.get(B, {}).get("friend") is True, e or meta)
check("who is coming: friends in common are counted", by.get(A, {}).get("mutual") == 1 and by.get(A, {}).get("friend") is False, e or meta)
_, e = val(f"select * from public.event_people_meta('{eid}')", role="anon")
check("signed-out callers cannot read it", "permission denied" in e, e)

print("== friends: suggestions, friends in common, invite preview")
run(f"delete from public.friendships")
run(f"delete from public.user_blocks")
run(f"insert into public.friendships(requester_id, addressee_id, status) values ('{A}','{B}','accepted'), ('{C}','{B}','accepted')")
sug, e = js(f"select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.friend_suggestions(8) t", A)
check("a friend of a friend is suggested with the count", sug is not None and any(x["user_id"] == C and x["mutual"] == 1 for x in sug), e or sug)
check("my friends and I are not suggested", sug is not None and all(x["user_id"] not in (A, B) for x in sug), e or sug)
run(f"insert into public.user_blocks(blocker_id, blocked_id) values ('{C}','{A}')")
sug, e = js(f"select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.friend_suggestions(8) t", A)
check("a person who blocked me is not suggested", sug is not None and all(x["user_id"] != C for x in sug), e or sug)
run(f"delete from public.user_blocks")
mm, e = js(f"select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.mutual_friends(array['{C}']::uuid[]) t", A)
check("mutual friends are counted over my own list", mm == [{"user_id": C, "mutual": 1}], e or mm)
g, e = js(f"select to_jsonb(public.create_group('Hafta sonu', '', array['{B}']::uuid[]))", A)
check("a group for the preview", g is not None, e)
tok, e = js(f"select to_jsonb(public.create_group_invite('{g}'))", A)
token = tok.get("token") if isinstance(tok, dict) else tok
pv, e = js(f"select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.preview_group_invite('{token}') t", C)
check("an invite shows the name and who is in it", pv is not None and pv[0]["title"] == "Hafta sonu" and pv[0]["members"] == 2 and len(pv[0]["sample"]) == 2, e or pv)
pv, e = js(f"select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.preview_group_invite('nope') t", C)
check("a wrong link is refused", pv is None and "invalid_invite" in str(e), pv)
still, e = js(f"select to_jsonb(public.join_group_by_invite('{token}'))", C)
check("previewing uses nothing up", still == g, e or still)

print("== community channel previews")
run("delete from public.user_blocks")
made, e = js("select public.create_community('Onizleme Kulubu', null, null, 'social', 'public', null, true)", A)
check("a community to preview", made is not None, e)
com = made["id"]
js(f"select to_jsonb(public.join_community('{com}'))", B)
chid = val(f"select id from public.community_channels where community_id = '{com}' limit 1")[0]
conv = val(f"select conversation_id from public.community_channels where id = '{chid}'")[0]
run(f"insert into public.messages(conversation_id, sender_id, type, content) values ('{conv}', '{A}', 'text', 'merhaba'), ('{conv}', '{A}', 'text', 'yarin parkta')")
q_prev = f"select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.community_channel_previews('{com}') t"
pv, e = js(q_prev, B)
check("the last message and the unread count", pv is not None and pv[0]["content"] == "yarin parkta" and pv[0]["unread"] == 2 and pv[0]["images"] == 0, e or pv)
pv, e = js(q_prev, A)
check("my own messages are not unread", pv is not None and pv[0]["unread"] == 0, e or pv)
pv, e = js(q_prev, C)
check("a person outside sees nothing", pv is None, pv)
run(f"insert into public.user_blocks(blocker_id, blocked_id) values ('{B}','{A}')")
pv, e = js(q_prev, B)
check("a blocked person's messages are left out", pv is not None and pv[0]["content"] is None and pv[0]["unread"] == 0, e or pv)
run("delete from public.user_blocks")

print("== game room chat, quick-match wait, Okey ranking")
room, e = val("select public.game_create_room('trivia', 'Sohbet odasi', 'public')", A)
check("a room to chat in", len(room) == 36, e)
js(f"select to_jsonb(public.game_join_room('{room}'))", B)
say = lambda u, text, cid: val(f"select public.game_room_say('{room}', '{text}', '{cid}')", u)
k = uuid.uuid4()
m1, e = say(A, "selam", k)
check("a joined player writes", m1.isdigit(), e)
m2, e = say(A, "selam", k)
check("a retry is the same message", m2 == m1, e or m2)
say(B, "merhaba", uuid.uuid4())
log, e = js(f"select public.game_room_chat('{room}')", A)
check("both read both messages, oldest first", log is not None and [x["body"] for x in log] == ["selam", "merhaba"] and log[0]["mine"] and not log[1]["mine"], e or log)
log, e = js(f"select public.game_room_chat('{room}', {m1})", A)
check("only what came after", log is not None and [x["body"] for x in log] == ["merhaba"], e or log)
check("a person outside cannot read", refused(run(f"select public.game_room_chat('{room}')", C)[1], "not_allowed"))
check("a person outside cannot write", refused(say(C, "x", uuid.uuid4())[1], "not_allowed"))
check("an empty message is refused", refused(say(A, "   ", uuid.uuid4())[1], "invalid_input"))
check("no direct table access", refused(run("select * from public.game_room_messages", A)[1], "permission denied"))
run(f"insert into public.user_blocks(blocker_id, blocked_id) values ('{A}','{B}')")
log, e = js(f"select public.game_room_chat('{room}')", A)
check("a blocked person's messages are left out", log is not None and [x["body"] for x in log] == ["selam"], e or log)
run("delete from public.user_blocks")
run(f"insert into public.user_restrictions(user_id, kind, reason, starts_at) values ('{B}', 'chat', 'test', now() - interval '1 minute')")
check("a chat-restricted person cannot write", refused(say(B, "yine ben", uuid.uuid4())[1], "account_restricted"))
run("delete from public.user_restrictions")
w, e = js("select public.game_match_wait()", A)
check("no match yet: no waiting time", w == {}, e or w)
run(f"insert into public.game_matchmaking_queue(user_id, game_id, status, queued_at, matched_at) values ('{A}','trivia','matched', now() - interval '30 seconds', now() - interval '10 seconds')")
w, e = js("select public.game_match_wait()", A)
check("the average wait in seconds", w == {"trivia": 20}, e or w)


def okey(winner, bots):
    g = uuid.uuid4()
    run(f"insert into public.okey_games(id, mode, team, fold, assisted, hands, combo_key, with_bots, complete, scores, winners, started_at, ended_at) "
        f"values ('{g}', 'classic', false, false, false, 1, 'classic-x', {str(bots).lower()}, true, '{{0,1,2,3}}', '{{0}}', now() - interval '1 hour', now())")
    for seat, user in enumerate([winner, B if winner != B else A]):
        run(f"insert into public.okey_game_players(game_id, seat, user_id, name, is_bot, score, won) values ('{g}', {seat}, '{user}', 'p', false, {seat}, {str(user == winner).lower()})")


okey(A, False)
okey(A, False)
okey(B, False)
okey(C, True)
lb, e = js("select public.okey_leaderboard('week', 'global')", A)
check("Okey ranking by wins, tables with computer players left out", lb is not None and [(x["wins"], x["games"], x["rank"]) for x in lb] == [(2, 3, 1), (1, 3, 2)] and lb[0]["is_me"], e or lb)
lone = str(uuid.uuid4())
run(f"insert into auth.users(id,email,raw_user_meta_data) values('{lone}','lone@x.co','{{\"username\":\"user_lone\",\"display_name\":\"Lone\"}}')")
lb, e = js("select public.okey_leaderboard('all', 'friends')", lone)
check("the friends list of a person with no friends is empty", lb == [], e or lb)
check("a bad period is refused", refused(run("select public.okey_leaderboard('day')", A)[1], "invalid_settings"))

print("== privacy choices, notification choices and profile numbers")
P, Q, R = (str(uuid.uuid4()) for _ in range(3))
for i, n in ((P, "pat"), (Q, "quin"), (R, "rue")):
    run(f"insert into auth.users(id,email,raw_user_meta_data) values('{i}','{n}@x.co','{{\"username\":\"user_{n}x\",\"display_name\":\"Person {n}\"}}')")
    run(f"insert into public.user_privacy_settings(user_id, show_online_status) values ('{i}', true) on conflict (user_id) do update set show_online_status = true")
run(f"insert into public.friendships(requester_id,addressee_id,status) values ('{P}', '{Q}', 'accepted')")
st, e = js(f"select public.profile_stats('{Q}')", P)
check("a friend's numbers", st is not None and (st["friends"], st["events"], st["level"], st["mutual"], st["venue_id"]) == (1, 0, 1, 0, None), e or st)
st, e = js(f"select public.profile_stats('{P}')", R)
check("nothing for a stranger when the profile is for friends", st is None, e or st)
room, e = js("select public.create_room('beach', 'Sahil', 8, 'public')", Q)
st, e2 = js(f"select public.profile_stats('{Q}')", P)
check("a friend's place is told", st is not None and st["venue_id"] == "beach" and st["room_id"], e or e2 or st)
run(f"update public.user_privacy_settings set show_location = false where user_id = '{Q}'", Q)
st, e = js(f"select public.profile_stats('{Q}')", P)
check("not when they hide it", st is not None and st["venue_id"] is None, e or st)
rows = val("select count(*) from public.live_venue_summary() v, jsonb_array_elements(v.friends) x where x->>'user_id' = '" + Q + "'", P)
check("nor in who-is-where", rows[0] == "0", rows)
found = val("select count(*) from public.search_users('user_ruex')", P)
check("search finds a stranger", found[0] == "1", found)
_, e = run(f"update public.user_privacy_settings set searchable = false where user_id = '{R}'", R)
found = val("select count(*) from public.search_users('user_ruex')", P)
check("not after they turn search off", found[0] == "0", e or found)
_, e = run(f"update public.user_privacy_settings set allow_invites = 'sometimes' where user_id = '{R}'", R)
check("only the three invite choices", "ERROR" in e, e)
rid = val(f"select room_id from public.room_participants where user_id = '{Q}' and left_at is null")[0]
run(f"select public.invite_to_room('{rid}', '{R}')", Q)
check("a stranger's room invitation is dropped by default", val(f"select count(*) from public.room_invites where user_id = '{R}'")[0] == "0")
run(f"select public.invite_to_room('{rid}', '{P}')", Q)
check("a friend's invitation arrives", val(f"select count(*) from public.room_invites where user_id = '{P}'")[0] == "1")
run(f"update public.user_privacy_settings set allow_invites = 'everyone' where user_id = '{R}'", R)
run(f"select public.invite_to_room('{rid}', '{R}')", Q)
check("everyone means everyone", val(f"select count(*) from public.room_invites where user_id = '{R}'")[0] == "1")
run(f"insert into public.user_settings(user_id, notification_preferences) values ('{R}', '{{\"push\": false}}') on conflict (user_id) do update set notification_preferences = excluded.notification_preferences")
check("the master switch turns every kind off", val(f"select public._notification_wanted('{R}', 'friend_requests')")[0] == "f")
check("clients cannot call the helpers", val("select has_function_privilege('authenticated', 'public._may_invite(uuid,uuid)', 'execute') or has_function_privilege('authenticated', 'public._notification_wanted(uuid,text)', 'execute')")[0] == "f")

_, e = run(f"update public.profiles set city = 'İzmir' where id = '{P}'", P)
check("a town can be written by its owner", "ERROR" not in e and val(f"select city from public.profiles where id = '{P}'")[0] == "İzmir", e)
run(f"update public.profiles set city = 'x' where id = '{P}'", Q)
check("not by anyone else", val(f"select city from public.profiles where id = '{P}'")[0] == "İzmir")
_, e = run(f"update public.profiles set city = repeat('a', 61) where id = '{P}'", P)
check("at most sixty characters", "ERROR" in e, e)

print("== rewards: wallet names and accepting a gift")
run(f"insert into public.wallets (user_id, balance) values ('{P}', 500) on conflict (user_id) do update set balance = 500")
run(f"select public._wallet_apply('{P}', -10, 'gift', null, 'canli:g1', jsonb_build_object('gift', 'x', 'to', '{Q}'))")
o, e = run("select public.wallet_history(5)->'entries'->0->'detail'->>'to_name'", P)
want = val(f"select coalesce(display_name, username) from public.profiles where id = '{Q}'")[0]
check("the wallet says who the gift went to", want in str(o), (o, e))
gid = val("select id from public.gift_catalog order by id limit 1")[0]
run(f"insert into public.user_gifts (sender_id, id, recipient_id, gift_id, price) values ('{P}', '00000000-0000-4000-8000-00000000c0de', '{Q}', '{gid}', 5)")
run(f"select public.gift_accept('{P}', '00000000-0000-4000-8000-00000000c0de')", P)
check("the sender cannot accept it", val("select seen_at is null from public.user_gifts where id = '00000000-0000-4000-8000-00000000c0de'")[0] == "t")
run(f"select public.gift_accept('{P}', '00000000-0000-4000-8000-00000000c0de')", Q)
check("the recipient accepts it", val("select seen_at is not null from public.user_gifts where id = '00000000-0000-4000-8000-00000000c0de'")[0] == "t")

print("== safety: a mute that ends by itself")
_, e = run(f"select public.mute_person('{Q}', 7)", P)
check("mute for seven days", "ERROR" not in e and val(f"select expires_at > now() + interval '6 days' from public.user_mutes where muter_id = '{P}' and muted_id = '{Q}'")[0] == "t", e)
o, _ = run("select public.list_muted_people()", P)
check("the list says when it ends", "expires_at" in str(o), o)
run(f"update public.user_mutes set expires_at = now() - interval '1 minute' where muter_id = '{P}' and muted_id = '{Q}'")
o, _ = run(f"select public.is_muted_by_me('{Q}')", P)
check("an expired mute no longer counts", "f" in str(o) and "t" not in str(o).replace("set", ""), o)
_, e = run(f"select public.mute_person('{Q}')", P)
check("muting again without an end", "ERROR" not in e and val(f"select expires_at is null from public.user_mutes where muter_id = '{P}' and muted_id = '{Q}'")[0] == "t", e)
_, e = run(f"select public.mute_person('{Q}', 0)", P)
check("zero days is refused", "ERROR" in e, e)

print("== staff panel: the support role and the new numbers")
S, M2 = str(uuid.uuid4()), str(uuid.uuid4())
for i, n in ((S, "support_one"), (M2, "boss_one")):
    run(f"insert into auth.users(id,email,raw_user_meta_data) values('{i}','{n}@x.co','{{\"username\":\"{n}\",\"display_name\":\"{n}\"}}')")
run(f"insert into public.platform_staff (user_id, role) values ('{M2}', 'admin')")
o, e = run(f"select public.admin_set_staff_role('{S}', 'support')", M2)
check("an admin makes a support account", "ERROR" not in e and val(f"select role from public.platform_staff where user_id = '{S}'")[0] == "support", e or o)
o, e = run("select public.admin_dashboard()", S)
check("support sees the panel with who is inside", "users_inside" in str(o), e or o)
o, e = run(f"select public.admin_user_detail('{M2}')", S)
check("account page carries the friend count", '"friends"' in str(o), e or o)
o, e = run(f"select public.admin_restrict_user('{P}', 'chat', 60, 'test reason')", S)
check("support cannot restrict", "forbidden" in str(o) + e, e or o)
o, e = run("select public.admin_list_appeals()", S)
check("support cannot read appeals", "forbidden" in str(o) + e, e or o)
o, e = run("select public.admin_economy_overview()", M2)
check("economy counts the items", '"items"' in str(o), e or o)
o, e = run("select public.admin_list_audit()", M2)
check("audit names the person acted on", '"target"' in str(o) and "support_one" in str(o), e or o)
o, _ = run("select public.admin_search_users('support_one@x.co')", M2)
check("a whole e-mail finds the account, without returning it", "support_one" in str(o) and "@x.co" not in str(o), o)
o, _ = run("select public.admin_search_users('_one@x')", M2)
check("a part of an e-mail finds nothing", "support_one" not in str(o), o)
o, e = run("select public.admin_list_reward_configs()", M2)
check("reward settings are listed for staff", "game_id" in str(o), e or o)
o, e = run("select public.admin_list_reward_configs()", P)
check("and refused to everyone else", "forbidden" in str(o) + e, e or o)

print("== rollback")
e = apply(DOWN, "rollback")
check("rollback applies", "ERROR" not in e, e)
check("post JSON works without the venue column", js(f"select public.get_post('{pid}')", A)[0] is not None)
check("comments work as before", js(f"select public.add_comment('{uuid.uuid4()}', '{pid}', 'geri', null)", A)[0] is not None)
check("comment photo column gone", val("select count(*) from information_schema.columns where table_name='post_comments' and column_name='image'")[0] == "0")
check("table gone", val("select to_regclass('public.tag_follows') is null")[0] == "t")
check("functions gone", val("select count(*) from pg_proc where proname in ('live_venue_summary','tag_stats','_notify_friendship','_notify_room_invite','_notify_level_up','_notify_tag_followers','_shown_name')")[0] == "0")
check("reminder table gone", val("select to_regclass('public.event_reminders') is null")[0] == "t")
check("the reminder writer is the Phase 6 one again", val("select prosrc not like '%event_reminders%' from pg_proc where proname='create_event_reminders'")[0] == "t")
check("game chat gone", val("select to_regclass('public.game_room_messages') is null")[0] == "t")
check("game functions gone", val("select count(*) from pg_proc where proname in ('game_room_chat','game_room_say','game_match_wait','okey_leaderboard')")[0] == "0")
check("town column gone", val("select count(*) from information_schema.columns where table_name='profiles' and column_name='city'")[0] == "0")
check("mute end column gone", val("select count(*) from information_schema.columns where table_name='user_mutes' and column_name='expires_at'")[0] == "0")
check("staff rank and roles restored", val("select public._staff_rank('admin')")[0] == "2" and val("select count(*) from public.platform_staff where role = 'support'")[0] == "0")
check("gift_accept gone", val("select count(*) from pg_proc where proname = 'gift_accept'")[0] == "0")
check("privacy columns gone", val("select count(*) from information_schema.columns where table_name='user_privacy_settings' and column_name in ('allow_invites','show_location','searchable')")[0] == "0")
check("profile numbers gone", val("select count(*) from pg_proc where proname in ('profile_stats','_may_invite')")[0] == "0")
e = apply(NEW)
check("applies again after a rollback", "ERROR" not in e, e)
print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
