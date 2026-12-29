# SocialHub lighter lists: migration 20270203000000_lighter_lists.sql (+ rollback) against a LOCAL throwaway Postgres 16 with every other
# migration applied. Not for production. Each new function is compared with the function it stands in for, and everything somebody may not
# see must be kept back by the DATABASE. Users are independent auth.users rows acting through their own JWT claim.
# Setup: createdb -h /tmp -p 5544 -U postgres -T template0 -E UTF8 --locale=C.UTF-8 ll && python3 local_lighter_lists.py ll
import json, pathlib, re, subprocess, sys, uuid

ROOT = pathlib.Path(__file__).resolve().parent.parent
DB = sys.argv[1] if len(sys.argv) > 1 else "ll"
PG = ["psql", "-h", "/tmp", "-p", "5544", "-U", "postgres", "-d", DB, "-At", "-v", "ON_ERROR_STOP=0"]
NEW = "20270203000000_lighter_lists"
passed = failed = 0


def run(sql="", user=None, file=None, role=None):
    pre = ""
    if user:
        pre = f"set role authenticated; select set_config('request.jwt.claim.sub','{user}',false);"
    elif role:
        pre = f"set role {role}; select set_config('request.jwt.claim.sub','',false);"
    p = subprocess.run(PG + (["-f", str(file)] if file else ["-c", pre + sql]), capture_output=True, text=True)
    out = [l for l in p.stdout.split("\n") if l != ""]
    return (out[2:] if user else out[1:] if role else out), p.stderr.strip()


def js(sql, user=None):
    out, err = run(sql, user)
    if "ERROR" in err:
        return err
    return json.loads(out[-1]) if out and out[-1] else None


def rows(call, user):
    """A function that returns a table, as a list of objects."""
    return js(f"select coalesce(jsonb_agg(to_jsonb(x)), '[]') from {call} x", user)


def check(name, cond, info=""):
    global passed, failed
    passed, failed = passed + bool(cond), failed + (not cond)
    print("  PASS" if cond else "  FAIL", name, "" if cond else str(info)[:600])


# ---------------------------------------------------------------- setup
if not run("select 1 from pg_tables where schemaname = 'public' and tablename = 'land_claims'")[0]:
    for f in ("shim", "shim_realtime", "shim_chat", "shim_net"):
        run(file=ROOT / "verification" / f"{f}.sql")
    run("do $$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if; end $$;"
        "grant usage on schema public to service_role")
    for m in sorted(p for p in (ROOT / "migrations").glob("*.sql")):
        e = run(file=m)[1]
        assert "ERROR" not in e, (m.name, e)
print("== apply")
FILE, DOWN = ROOT / "migrations" / f"{NEW}.sql", ROOT / "rollback" / f"{NEW}.down.sql"
for n in ("once", "twice"):
    e = run(file=FILE)[1]
    check(f"applies ({n})", "ERROR" not in e, e)
# This migration was just put over the newer versions of the chat lists: they come back, so that what is compared below is what is live.
e = run(file=ROOT / "migrations" / "20270305000000_chat_clear.sql")[1]
assert "ERROR" not in e, e
names = sorted(set(re.findall(r"^create or replace function public\.(\w+)\(", FILE.read_text(), re.M)))
grants = {r.split("|")[0]: r.split("|")[1:] for r in run(
    "select proname, has_function_privilege('anon', oid, 'execute'), has_function_privilege('authenticated', oid, 'execute'), prosecdef, coalesce(array_to_string(proconfig, ','), '') "
    f"from pg_proc where pronamespace = 'public'::regnamespace and proname = any ('{{{','.join(names)}}}')")[0]}
check("every function is there", sorted(grants) == names, set(names) - set(grants))
check("nobody signed out may call any", all(g[0] == "f" for g in grants.values()))
check("the signed-in may call all but the internal ones", all((g[1] == "t") == (not n.startswith("_")) for n, g in grants.items()), grants)
check("a fixed search_path everywhere", all("search_path=" in g[3] for g in grants.values()), grants)
check("the ones that read run as definer", all(g[2] == "t" for n, g in grants.items() if n not in ("_like_term", "_if_changed")), grants)


def person(name, shown=None):
    uid = str(uuid.uuid4())
    e = run(f"insert into auth.users (id, email, raw_user_meta_data) values ('{uid}', '{name}@x.test', '{{\"username\":\"{name}\"}}')")[1]
    assert "ERROR" not in e, e
    run(f"insert into public.profiles (id, username) values ('{uid}', '{name}') on conflict (id) do nothing; "
        f"update public.profiles set username = '{name}', display_name = {repr(shown) if shown else 'null'} where id = '{uid}'")
    return uid


def do(sql, user=None):
    out, e = run(sql, user)
    assert "ERROR" not in e, (sql, e)
    return out[-1] if out else ""


def befriend(a, b):
    do(f"insert into public.friendships (requester_id, addressee_id, status, responded_at) values ('{a}', '{b}', 'accepted', now())")


tag = uuid.uuid4().hex[:6]
me, eve = person(f"me_{tag}"), person(f"eve_{tag}")
pals = [person(f"pal{i:02d}_{tag}", f"Pal %{i}" if i == 7 else f"Pal {i}") for i in range(35)]
for p in pals:
    befriend(p, me)
run(f"update public.user_privacy_settings set show_online_status = true where user_id in ('{pals[3]}', '{pals[4]}'); "
    f"insert into public.user_presence (user_id, last_seen_at) values ('{pals[3]}', now()), ('{pals[4]}', now() - interval '1 hour'), ('{pals[5]}', now()) on conflict (user_id) do update set last_seen_at = excluded.last_seen_at; "
    f"update public.user_privacy_settings set show_online_status = false where user_id = '{pals[5]}'")

print("== friends")
old = rows("public.list_friends()", me)
new = rows("public.friends_page(null, 20, 0)", me) + rows("public.friends_page(null, 20, 20)", me)
key = lambda r: r["user_id"]
check("two pages are the whole list, each friend once, same columns", sorted(new, key=key) == sorted(old, key=key) and len(new) == 35, (len(old), len(new)))
check("the online one is first, the one seen last is second", [r["user_id"] for r in new[:2]] == [pals[3], pals[4]], new[:2])
check("who hides being online looks like somebody never seen", next(r for r in new if r["user_id"] == pals[5])["last_seen_at"] is None)
check("search by name and user name; % is a letter", [len(rows(f"public.friends_page('{t}')", me)) for t in ("PAL 1", f"pal07_{tag}", "%", "zzz")] == [11, 1, 1, 0])
check("friends_among: only friends of those asked for", [r["user_id"] for r in rows(f"public.friends_among(array['{pals[1]}','{eve}']::uuid[])", me)] == [pals[1]])
check("somebody else has none of them", rows("public.friends_page()", eve) == [] and rows(f"public.friends_among(array['{pals[1]}']::uuid[])", eve) == [])
do(f"insert into public.user_blocks (blocker_id, blocked_id) values ('{pals[9]}', '{me}')")
check("somebody who blocked me is gone from the pages", pals[9] not in [r["user_id"] for r in rows("public.friends_page(null, 60)", me)])
asking = [person(f"ask{i}_{tag}") for i in range(3)]
for a in asking:
    do(f"select public.send_friend_request('{me}')", a)
do(f"select public.send_friend_request('{eve}')", me)
do(f"select public.block_user('{pals[10]}')", me)
do(f"select public.mute_person('{pals[11]}')", me)
for d in ("incoming", "outgoing"):
    check(f"requests ({d}) as before", rows(f"public.friend_requests_page('{d}')", me) == rows(f"public.list_friend_requests('{d}')", me))
check("a page of one, and the next", [rows(f"public.friend_requests_page('incoming', 1, {i})", me)[0]["user_id"] for i in range(3)] == [r["user_id"] for r in rows("public.list_friend_requests('incoming')", me)])
check("the request of one person", [r["user_id"] for r in rows(f"public.friend_requests_page('incoming', 30, 0, array['{asking[1]}']::uuid[])", me)] == [asking[1]])
check("blocked as before", rows("public.blocked_users_page()", me) == rows("public.list_blocked_users()", me) != [])
check("muted as before", js("select public.muted_people_page()", me) == js("select public.list_muted_people()", me) != [])
s = js("select public.friends_summary()", me)
now_ = rows("public.list_friends()", me)
check("the numbers are the lengths of the lists", s == {"friends": len(now_), "online": 1, "incoming": 3, "blocked": 1, "muted": 1}, s)
check("signed out: refused", "ERROR" in run("select public.friends_summary()", role="anon")[1] and "ERROR" in run("select * from public.friends_page()", role="anon")[1])

print("== chats")
friend, other = pals[0], pals[1]
chats = [js(f"select to_jsonb(public.start_direct_conversation('{p}'))", me) for p in (friend, other, pals[2])]
group = js(f"select to_jsonb(public.create_group('Group {tag}', '', array['{friend}','{other}']::uuid[]))", me)
send = lambda c, u, text: do(f"select public.send_message('{c}', 'text', '{text}')", u)
send(chats[0], friend, "hello there")
send(chats[1], me, "second")
send(group, other, "in the group")
before = js("select public.list_conversations()", me)
page = js("select public.conversation_page()", me)
byid = lambda l: {c["id"]: c for c in l}
check("the page holds what list_conversations holds", byid(page["items"]) == byid(before if isinstance(before, list) else before["items"]), (page, before))
p1 = js("select public.conversation_page('all', null, 2)", me)
last = p1["items"][-1]
p2 = js(f"select public.conversation_page('all', null, 2, {str(bool(last.get('is_pinned'))).lower()}, '{last.get('sort_at')}', '{last['id']}')", me)
check("two pages of two", p1["more"] and [c["id"] for c in p1["items"] + p2["items"]] == [c["id"] for c in page["items"]][:4], (p1, p2))
check("search in names and last messages, filters", [len(js(f"select public.conversation_page('{f}', {t})", me)["items"]) for f, t in (("all", "'hello'"), ("groups", "null"), ("unread", "null"), ("archived", "null"))] == [1, 1, 2, 0])
since = page["at"]
send(chats[0], friend, "again")
ch = js(f"select public.conversation_changes(null, '{since}')", me)
check("after a moment only the changed chat", [c["id"] for c in ch["items"]] == [chats[0]] and not ch["too_many"], ch)
ch = js(f"select public.conversation_changes(array['{group}']::uuid[])", eve)
check("a stranger gets nothing of a chat, only that it is not theirs", ch["items"] == [] and ch["gone"] == [group], ch)
check("receipts of one person as in the whole list", js(f"select public.get_receipts_of('{group}', array['{friend}']::uuid[])", me) == [r for r in js(f"select public.get_receipts('{group}')", me) if r["user_id"] == friend])
check("receipts are not for strangers", "ERROR" in str(js(f"select public.get_receipts_of('{group}', array['{friend}']::uuid[])", eve)))
do(f"select public.create_group_invite('{group}')", me)
check("group invites as before, for those who may", js(f"select public.group_invites_page('{group}')", me) == js(f"select public.list_group_invites('{group}')", me) != [])
check("group invites are refused to a member", "ERROR" in str(js(f"select public.group_invites_page('{group}')", friend)))

print("== only if it changed")
for call, whole, u in (("land_map_seen(%s)", "land_map()", me), ("game_catalog_seen(%s)", None, me), ("economy_seen('missions', null, %s)", "mission_list(null)", me),
                       ("economy_seen('achievements', null, %s)", "achievement_list(null)", me), ("economy_seen('items', 'global', %s)", "economy_items('global')", me), ("list_events_seen(false, %s)", None, me),
                       ("room_page('cafe', 20, null, null, null, %s)", None, me)):
    first = js(f"select public.{call % 'null'}", u)
    ok = isinstance(first, dict) and "hash" in first
    again = js("select public." + call % ("'" + first["hash"] + "'"), u) if ok else None
    check(f"{call.split('(')[0]} {call[13:27] if 'economy' in call else ''}: whole once, then only 'same'", ok and again == {"same": True}, (first, again))
    if whole and ok:
        check("  and it is the old answer", first["value"] == js(f"select public.{whole}", u), first)
check("economy_seen knows three lists", "invalid" in str(js("select public.economy_seen('wallet')", me)))
check("missions_waiting: nothing waits for a new player", js("select public.missions_waiting()", me) == [])
do(f"insert into public.user_mission_progress (user_id, mission_id, period_key, progress, completed_at) select '{me}', m.id, public._mission_key(m.period), m.target, now() from public.missions m where m.is_active on conflict do nothing")
waiting = dict(js("select public.missions_waiting()", me))
board = js("select public.mission_list(null)", me)
left = board["daily"]["cap"] - board["daily"]["claimed"]
count = {}
for m in board["missions"]:
    if m["completed"] and not m["claimed"] and (m["period"] != "daily" or left > 0):
        left -= m["period"] == "daily"
        count[m["game_id"]] = count.get(m["game_id"], 0) + 1
check("missions_waiting counts what the whole list says", waiting == count and count, (waiting, count, board.get("daily")))

print("== map")
area = js("select to_jsonb(min(id)) from public.land_areas")
run("delete from public.land_claims")
mini = '{"walls": [1, 2, 3], "colour": "#aabbcc"}'
for n, p in enumerate(pals[20:24], 1):
    do(f"insert into public.land_claims (owner_id, area_id, no, style, mini) values ('{p}', '{area}', {n}, 'own', '{mini}')")
full = js(f"select public.land_area('{area}')", me)
part = js(f"select public.land_area_seen('{area}')", me)
check("a neighbourhood: every house once", isinstance(part, dict) and len(part["items"]) == len(full) and part["gone"] == [], (full, part))
check("each as land_area gives it", [i["row"] for i in part["items"]] == full and len(full) == 4, (part, full))
known = json.dumps({i["k"]: i["v"] for i in part["items"]})
again = lambda k=known: js(f"select public.land_area_seen('{area}', '{k}')", me)
check("the same again: nothing is sent", again() == {"items": [], "gone": []}, again())
do(f"update public.land_claims set roof = 3 where owner_id = '{pals[21]}'")
one = again()
check("a new roof: that house only, without its model", [i["k"] for i in one["items"]] == ["2:-"] and one["items"][0]["mini_same"] and "mini" not in one["items"][0]["row"], one)
do(f"update public.land_claims set mini = '{{\"walls\": []}}' where owner_id = '{pals[22]}'; delete from public.land_claims where owner_id = '{pals[23]}'")
two = again()
check("a new model comes with it; the empty plot is named", [i["k"] for i in two["items"]] == ["2:-", "3:-"] and two["items"][1]["row"].get("mini") and two["gone"] == ["4:-"], two)
check("an unknown neighbourhood is refused", "not_found" in str(js("select public.land_area_seen('nowhere')", me)))

print("== rooms")
rooms = [js(f"select public.create_room('cafe', 'Room {i} {tag}', 10, '{a}')", u) for i, (u, a) in enumerate([(friend, "public"), (other, "friends"), (me, "public"), (eve, "friends")])]
old = rows("public.list_rooms('cafe')", me)
new = js("select public.room_page('cafe', 60)", me)["value"]
check("room_page shows the rooms list_rooms shows", sorted(r["id"] for r in new["rooms"]) == sorted(r["id"] for r in old) and new["total"] == len(old), (new, old, rooms))
one = js("select public.room_page('cafe', 1)", me)["value"]
check("one at a time: there are more, and the totals stay", len(one["rooms"]) == 1 and one["more"] and one["total"] == new["total"], one)
mine = js("select public.room_page('cafe', 20, null, 'mine')", me)["value"]
check("mine only, and by name", [r["name"] for r in mine["rooms"]] == [f"Room 2 {tag}"] and [r["name"] for r in js(f"select public.room_page('cafe', 20, 'room 0 {tag}')", me)["value"]["rooms"]] == [f"Room 0 {tag}"], mine)
hidden = next((r["id"] for r in rows("public.list_rooms('cafe')", eve) if r["name"] == f"Room 3 {tag}"), None)
check("a stranger's friends-only room: not in the list, not by its id", hidden and hidden not in [r["id"] for r in new["rooms"]] and js(f"select public.room_page('cafe', 1, null, null, '{hidden}')", me)["value"]["rooms"] == [], hidden)
ids = [r["id"] for r in new["rooms"]]
faces = js(f"select public.room_faces_seen('cafe', array['{ids[0]}']::uuid[])", me)
check("faces of the asked rooms only", isinstance(faces, dict) and all(f["room_id"] == ids[0] for f in faces["value"]), faces)

print("== communities")
com = js(f"select public.create_community('Com {tag}', null, 'about', 'gaming', 'private', null, true)", me)
cid = com["id"]
for i, p in enumerate(pals[12:30]):
    do(f"select public.request_join('{cid}', 'please')", p)
check("join requests as before; two pages", js(f"select public.join_requests_page('{cid}')", me) == js(f"select public.list_join_requests('{cid}')", me) and len(js(f"select public.join_requests_page('{cid}', 10, 10)", me)) == 8)
w = js(f"select public.community_waiting('{cid}')", me)
check("what waits, for the owner", w == {"requests": 18, "reports": 0}, w)
for r in js(f"select public.list_join_requests('{cid}')", me)[:15]:
    do(f"select public.review_join_request('{r['id']}', true)", me)
do(f"select public.ban_community_member('{cid}', '{pals[12]}')", me)
allm = js(f"select public.list_community_members('{cid}', 100, 0)", me)
paged = js(f"select public.community_members_page('{cid}', null, 10, 0)", me) + js(f"select public.community_members_page('{cid}', null, 10, 10)", me)
check("members: pages are the whole list; the founder first, the banned last", sorted(paged, key=key) == sorted(allm, key=key) and paged[0]["user_id"] == me and paged[-1]["status"] == "banned", (len(allm), len(paged)))
check("a member does not see the banned, nor what waits", len(js(f"select public.community_members_page('{cid}')", pals[13])) == len(allm) - 1 and js(f"select public.community_waiting('{cid}')", pals[13]) == {"requests": None, "reports": None})
check("members by name", [m["user_id"] for m in js(f"select public.community_members_page('{cid}', 'pal14_')", me)] == [pals[14]])
do(f"select public.create_community_invite('{cid}', 72, null)", me)
check("invites as before", js(f"select public.community_invites_page('{cid}')", me) == js(f"select public.list_community_invites('{cid}')", me) != [])
chan = next(c for c in js(f"select public.list_channels('{cid}')", me) if c["type"] == "text")
msg = json.loads(do(f"select public.send_message('{chan['conversation_id']}', 'text', 'rude')", pals[13]))
do(f"insert into public.chat_reports (reporter_id, message_id, conversation_id, reason) values ('{pals[14]}', '{msg['id']}', '{chan['conversation_id']}', 'spam')")
check("reports as before", js(f"select public.community_reports_page('{cid}')", me) == js(f"select public.list_community_reports('{cid}')", me) != [], js(f"select public.community_reports_page('{cid}')", me))
for f in ("community_members_page", "join_requests_page", "community_invites_page", "community_reports_page", "community_waiting"):
    check(f"{f}: refused to a stranger", "not_member" in str(js(f"select public.{f}('{cid}')", eve)))
for f in ("join_requests_page", "community_invites_page", "community_reports_page"):
    check(f"{f}: refused to a plain member", "forbidden" in str(js(f"select public.{f}('{cid}')", pals[13])))

print("== events")


def event(owner, n, access="public"):
    r = js(f"select to_jsonb(e) from public.create_event('Event {n} {tag}', 'x', 'concert', 'cafe', now() + interval '{n + 1} days', now() + interval '{n + 1} days 2 hours', 100, '{access}') e", owner)
    assert isinstance(r, dict), r
    return r["id"]


evs = [event(me if i < 3 else friend, i) for i in range(5)]
run("delete from public.chat_rate where true")
old = rows("public.discover_events('upcoming')", me)
new = rows("public.events_page('upcoming', null, null, 2, 0)", me) + rows("public.events_page('upcoming', null, null, 2, 2)", me) + rows("public.events_page('upcoming', null, null, 2, 4)", me)
check("events in pages are discover_events", new == old[:6] and len(new) >= 5, (len(new), len(old)))
check("search and tabs", len(rows(f"public.events_page('created', null, 'event 1 {tag}')", me)) == 1 and rows("public.events_page('joined')", eve) == [])
check("an unknown tab is refused", "invalid_input" in str(rows("public.events_page('nope')", me)))
eid = evs[0]
for i, p in enumerate(pals[12:30]):
    st = "going" if i < 10 else ["requested", "waitlisted", "invited", "removed", "blocked", "declined", "left", "invited"][i - 10]
    do(f"insert into public.world_event_participants (event_id, user_id, status) values ('{eid}', '{p}', '{st}') on conflict (event_id, user_id) do update set status = excluded.status")
staff = rows(f"public.event_people_page('{eid}', 'going', null, 60)", me)
check("the host sees requests first, then who goes, waits, was removed", [k for i, k in enumerate(r["status"] for r in staff) if i == 0 or staff[i - 1]["status"] != k] == ["requested", "going", "waitlisted", "removed", "blocked"], [r["status"] for r in staff])
guest = rows(f"public.event_people_page('{eid}', 'going', null, 60)", eve)
check("a visitor sees only who goes", {r["status"] for r in guest} == {"going"} and len(guest) == len([r for r in staff if r["status"] == "going"]))
check("the invited: for the host only", len(rows(f"public.event_people_page('{eid}', 'invited')", me)) == 2 and rows(f"public.event_people_page('{eid}', 'invited')", eve) == [])
check("their number too", js(f"select to_jsonb(public.event_invited_count('{eid}'))", me) == 2 and js(f"select to_jsonb(public.event_invited_count('{eid}'))", eve) is None)
arr = "array[" + ",".join(f"'{r['user_id']}'" for r in staff) + "]::uuid[]"
of = {r["user_id"]: r for r in rows(f"public.event_people_meta_of('{eid}', {arr})", me)}
was = {r["user_id"]: r for r in rows(f"public.event_people_meta('{eid}')", me)}
check("what we have in common, as before", of == {k: v for k, v in was.items() if k in of} and len(of) == len(staff), (len(of), len(staff)))
check("a visitor learns nothing of who is not going", len(rows(f"public.event_people_meta_of('{eid}', {arr})", eve)) == len(guest))
inv = rows(f"public.event_friends_to_invite('{eid}', null, 60)", me)
check("friends to invite: those without a part in it", not {r["user_id"] for r in inv} & set(pals[12:30]) and friend in [r["user_id"] for r in inv], len(inv))
check("only for whoever runs it", "forbidden" in str(rows(f"public.event_friends_to_invite('{eid}')", eve)))
secret = event(friend, 9, "invite")
for call in (f"event_people_page('{secret}')", f"event_people_meta_of('{secret}', {arr})", f"event_friends_to_invite('{secret}')", f"event_invited_count('{secret}')"):
    check(f"{call.split('(')[0]}: an invite-only event does not exist for others", "not_found" in str(rows(f"public.{call}", eve)))

print("== rollback")
e = run(file=DOWN)[1]
left_ = run(f"select proname from pg_proc where pronamespace = 'public'::regnamespace and proname = any ('{{{','.join(names)}}}')")[0]
check("rollback takes every function away and nothing else fails", "ERROR" not in e and left_ == [], (e, left_))
check("the old functions still answer", isinstance(js("select public.list_conversations()", me), (list, dict)) and len(rows("public.list_friends()", me)) > 0)
e = run(file=FILE)[1]
check("and it applies again", "ERROR" not in e, e)
print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
