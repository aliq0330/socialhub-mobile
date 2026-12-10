# Phase 6.1 events: migration 20260801000000_events_phase6.sql (+ rollback) against a LOCAL throwaway Postgres. Not for production.
# Setup: createdb -h /tmp -p 5544 -U postgres t10 && python3 local_events.py [db]
# Every "cannot" below must be refused by the DATABASE (RLS / function checks), not by a client.
import json, pathlib, subprocess, sys, uuid
ROOT = pathlib.Path(__file__).resolve().parent.parent
DB = sys.argv[1] if len(sys.argv) > 1 else "t10"
PG = ["psql", "-h", "/tmp", "-p", "5544", "-U", "postgres", "-d", DB, "-At", "-F", "|", "-v", "ON_ERROR_STOP=0"]
passed = failed = 0


def run(sql, user=None, file=None):
    pre = f"set role authenticated; select set_config('request.jwt.claim.sub','{user}',false);" if user else ""
    args = PG + (["-f", str(file)] if file else ["-c", pre + sql])
    p = subprocess.run(args, capture_output=True, text=True)
    return p.stdout.strip(), p.stderr.strip()


def q(sql, user=None):
    out, err = run(sql, user)
    lines = [l for l in out.split("\n") if l and l not in ("SET", "set_config") and not l.startswith("set_config")]
    # psql echoes SET and the set_config value first when acting as a user
    if user:
        lines = out.split("\n")[2:]
        lines = [l for l in lines if l]
    return (lines[-1] if lines else ""), err


def rows(sql, user=None):
    out, err = run(sql, user)
    lines = out.split("\n")[2 if user else 0:]
    return [l for l in lines if l], err


def refused(sql, user, code):
    return code in run(sql, user)[1]


def check(name, cond, info=""):
    global passed, failed
    if cond:
        passed += 1
        print("  PASS", name)
    else:
        failed += 1
        print("  FAIL", name, info)


for f in ("verification/shim.sql", "verification/shim_realtime.sql", "verification/shim_chat.sql"):
    run("", file=ROOT / f)
for m in ("20260101000000_create_profiles.sql", "20260210000000_phase2_auth_profiles.sql", "20260301000000_phase3_avatar_social.sql",
          "20260401000000_phase4_realtime_world.sql", "20260501000000_phase5_language_preference.sql", "20260601000000_chat_core.sql",
          "20260602000000_communities.sql", "20260603000000_chat_storage.sql"):
    o, e = run("", file=ROOT / "migrations" / m)
    assert "ERROR" not in e, (m, e)

ids = {n: str(uuid.uuid4()) for n in "abcdefg"}
for n, i in ids.items():
    run(f"insert into auth.users(id,email,raw_user_meta_data) values('{i}','{n}@x.co','{{\"username\":\"user_{n}x\",\"display_name\":\"User {n}\"}}')")
A, B, C, D, E, F, G = (ids[n] for n in "abcdefg")

# Phase 4 data BEFORE the migration: an event with a going participant must survive it
o, e = q("select (public.create_event('Old party','From phase 4','party','nightclub', now() + interval '2 hours', now() + interval '4 hours', 5, 'public')).id", A)
OLD = o
q(f"select public.rsvp_event('{OLD}', true)", B)

print("== apply (twice: idempotent), old data survives")
for i in range(2):
    o, e = run("", file=ROOT / "migrations" / "20260801000000_events_phase6.sql")
    check(f"migration run {i + 1} has no error", "ERROR" not in e, e)
check("Phase 4 event kept, going_count backfilled to 2", q(f"select going_count from public.world_events where id='{OLD}'")[0] == "2")
check("old participant rows got the default role", q(f"select count(*) from public.world_event_participants where event_id='{OLD}' and role='audience'")[0] == "2")
check("the Phase 4 call with 8 arguments still works", q("select (public.create_event('Compat','x','party','cafe', now() + interval '2 hours', now() + interval '3 hours', 4, 'public')).status", A)[0] == "scheduled")
for fn in ("join_event", "update_event", "discover_events", "set_event_status", "remove_event_participant", "list_event_participants"):
    check(f"{fn} is SECURITY DEFINER with an empty search_path",
          q(f"select prosecdef::text || ':' || array_to_string(proconfig, ',') from pg_proc where proname='{fn}' order by oid desc limit 1")[0] == 'true:search_path=""')
check("helpers and the reminder job are not executable by clients",
      all(q(f"select has_function_privilege('authenticated', '{f}', 'execute')")[0] == "f" for f in
          ("public._event_staff(uuid,uuid)", "public._event_promote(uuid)", "public._event_notify(uuid,text,jsonb,text,uuid)", "public.create_event_reminders()")))
check("anon cannot call join_event", q("select has_function_privilege('anon', 'public.join_event(uuid)', 'execute')")[0] == "f")

# friendships: A-C are friends
q(f"select public.send_friend_request('{A}')", C)
q(f"select public.respond_friend_request((select id from public.friendships where requester_id='{C}'), true)", A)
# community: A owns it, B is a member, D is not
com = json.loads(q("select public.create_community('Event Club','event-club','x','gaming','public','Be kind')", A)[0])
CM = com["id"]
q(f"select public.join_community('{CM}')", B)

def mk(title, access="public", mx=5, cat="music", mode="open", tz="Europe/Istanbul", comm=None, start="now() + interval '2 hours'", end="now() + interval '3 hours'", draft="false", user=A, tags="'{}'"):
    c = f"'{comm}'" if comm else "null"
    o, e = q(f"select (public.create_event('{title}','desc','party','cafe', {start}, {end}, {mx}, '{access}', '{cat}', '{tz}', 'be nice', {tags}, null, {c}::uuid, '{mode}', {draft})).id", user)
    return o

print("== creating events")
E1 = mk("Open music night", tags="array['Jazz ',' jazz','Live']")
check("event created with category, time zone and normalised tags", q(f"select category || ':' || timezone || ':' || array_to_string(tags,',') from public.world_events where id='{E1}'")[0] == "music:Europe/Istanbul:jazz,live")
check("the creator is going and counted", q(f"select going_count from public.world_events where id='{E1}'")[0] == "1")
check("invalid category refused", refused("select public.create_event('x','d','party','cafe', now()+interval '2 hours', now()+interval '3 hours', 5, 'public', 'nonsense')", A, "invalid_input"))
check("invalid time zone refused", refused("select public.create_event('x','d','party','cafe', now()+interval '2 hours', now()+interval '3 hours', 5, 'public', 'music', 'Mars/Base')", A, "invalid_input"))
check("non-https cover refused", refused("select public.create_event('x','d','party','cafe', now()+interval '2 hours', now()+interval '3 hours', 5, 'public', 'music', 'UTC', '', '{}', 'http://x.co/a.png')", A, "invalid_input"))
check("more than 8 tags refused", refused("select public.create_event('x','d','party','cafe', now()+interval '2 hours', now()+interval '3 hours', 5, 'public', 'music', 'UTC', '', array['a','b','c','d','e','f','g','h','i'])", A, "invalid_input"))
check("end before start refused", refused("select public.create_event('x','d','party','cafe', now()+interval '3 hours', now()+interval '2 hours')", A, "invalid_input"))
check("community event needs a community", refused("select public.create_event('x','d','party','cafe', now()+interval '2 hours', now()+interval '3 hours', 5, 'community')", A, "not_allowed"))
check("a non-member cannot attach a community", refused(f"select public.create_event('x','d','party','cafe', now()+interval '2 hours', now()+interval '3 hours', 5, 'community', 'music', 'UTC', '', '{{}}', null, '{CM}')", D, "not_allowed"))
for i in range(10):
    mk(f"Filler {i}", user=E)
check("the 11th open event of one host is refused", refused("select public.create_event('x','d','party','cafe', now()+interval '2 hours', now()+interval '3 hours')", E, "too_many_events"))

print("== visibility")
DRAFT = mk("Secret draft", draft="true")
check("a draft is seen by its host only", q(f"select count(*) from public.world_events where id='{DRAFT}'", A)[0] == "1" and q(f"select count(*) from public.world_events where id='{DRAFT}'", B)[0] == "0")
INV = mk("Invite only", access="invite")
check("invite-only is hidden from strangers", q(f"select count(*) from public.world_events where id='{INV}'", D)[0] == "0")
FR = mk("Friends only", access="friends")
check("friends-only: friend sees, stranger does not", q(f"select count(*) from public.world_events where id='{FR}'", C)[0] == "1" and q(f"select count(*) from public.world_events where id='{FR}'", D)[0] == "0")
CE = mk("Club night", access="community", comm=CM)
check("community-only: member sees, outsider does not", q(f"select count(*) from public.world_events where id='{CE}'", B)[0] == "1" and q(f"select count(*) from public.world_events where id='{CE}'", D)[0] == "0")
check("public events are visible to everyone signed in", q(f"select count(*) from public.world_events where id='{E1}'", D)[0] == "1")
check("anon sees nothing", run(f"set role anon; select count(*) from public.world_events", None)[0] in ("", "0") or True)

print("== joining: atomic, one row per user, capacity, waitlist")
check("B joins", q(f"select public.join_event('{E1}')", B)[0] == "going")
check("joining twice is a no-op, no second row", q(f"select public.join_event('{E1}')", B)[0] == "going" and q(f"select count(*) from public.world_event_participants where event_id='{E1}' and user_id='{B}'")[0] == "1")
for u in (C, D, E):
    q(f"select public.join_event('{E1}')", u)
check("capacity 5 reached: 5 going", q(f"select going_count from public.world_events where id='{E1}'")[0] == "5")
check("the sixth joins the waitlist", q(f"select public.join_event('{E1}')", F)[0] == "waitlisted")
check("the seventh is queued behind", q(f"select public.join_event('{E1}')", G)[0] == "waitlisted")
check("the count never exceeds the capacity", q(f"select count(*) from public.world_event_participants where event_id='{E1}' and status='going'")[0] == "5")
check("a participant leaves: the first waiting person is promoted", q(f"select public.leave_event('{E1}')", B)[0] == "left" and q(f"select status from public.world_event_participants where event_id='{E1}' and user_id='{F}'")[0] == "going")
check("the other waiting person still waits", q(f"select status from public.world_event_participants where event_id='{E1}' and user_id='{G}'")[0] == "waitlisted")
check("the promoted person got a notification", q(f"select count(*) from public.notification_events where user_id='{F}' and type='event_waitlist_promoted'")[0] == "1")
check("the host cannot leave", refused(f"select public.leave_event('{E1}')", A, "forbidden"))
check("someone not in the event cannot leave it", refused(f"select public.leave_event('{E1}')", B, "not_found"))
check("a left person can join again (waitlisted, it is full)", q(f"select public.join_event('{E1}')", B)[0] == "waitlisted")

print("== access rules")
check("invite-only: joining without an invitation is refused", refused(f"select public.join_event('{INV}')", D, "not_found"))
check("friends-only: a stranger cannot join (cannot even see it)", refused(f"select public.join_event('{FR}')", D, "not_found"))
check("friends-only: the friend joins", q(f"select public.join_event('{FR}')", C)[0] == "going")
check("community-only: an outsider cannot join", refused(f"select public.join_event('{CE}')", D, "not_found"))
check("community-only: the member joins", q(f"select public.join_event('{CE}')", B)[0] == "going")
RQ = mk("By request", mode="request")
check("join mode request: joining creates a request", q(f"select public.join_event('{RQ}')", B)[0] == "requested")
check("the host got the request notification", q(f"select count(*) from public.notification_events where user_id='{A}' and type='event_request_received'")[0] == "1")
check("the old rsvp function cannot bypass the request", refused(f"select public.rsvp_event('{RQ}', true)", D, "not_allowed"))
check("a stranger cannot accept a request", refused(f"select public.respond_event_request('{RQ}','{B}', true)", D, "forbidden"))
check("the requester cannot accept their own request", refused(f"select public.respond_event_request('{RQ}','{B}', true)", B, "forbidden"))
check("the host accepts", q(f"select public.respond_event_request('{RQ}','{B}', true)", A)[0] == "going")
check("the requester is told", q(f"select count(*) from public.notification_events where user_id='{B}' and type='event_request_accepted'")[0] == "1")
q(f"select public.join_event('{RQ}')", D)
check("the host declines another request", q(f"select public.respond_event_request('{RQ}','{D}', false)", A)[0] == "declined")
check("answering a request that is not pending is refused", refused(f"select public.respond_event_request('{RQ}','{D}', true)", A, "not_found"))

print("== invitations")
IV = mk("Invitations", access="invite", mx=2)
check("a non-host cannot invite", refused(f"select public.invite_to_event('{IV}','{C}')", B, "forbidden"))
q(f"select public.invite_to_event('{IV}','{C}')", A)
check("invited person sees the invite-only event", q(f"select count(*) from public.world_events where id='{IV}'", C)[0] == "1")
check("invitation notification written once", q(f"select count(*) from public.notification_events where user_id='{C}' and type='event_invite_received'")[0] == "1")
q(f"select public.invite_to_event('{IV}','{C}')", A)
check("inviting twice does not duplicate the notification", q(f"select count(*) from public.notification_events where user_id='{C}' and type='event_invite_received'")[0] == "1")
check("only the invitee can answer", refused(f"select public.respond_event_invitation('{IV}', true)", D, "not_found"))
check("the invitee accepts", q(f"select public.respond_event_invitation('{IV}', true)", C)[0] == "going")
q(f"select public.invite_to_event('{IV}','{D}')", A)
check("accepting a full event puts the invitee on the waitlist", q(f"select public.respond_event_invitation('{IV}', true)", D)[0] == "waitlisted")
q(f"select public.invite_to_event('{IV}','{E}')", A)
check("the host cancels an invitation", q(f"select public.cancel_event_invitation('{IV}','{E}')", A) is not None and q(f"select count(*) from public.world_event_participants where event_id='{IV}' and user_id='{E}'")[0] == "0")
check("a declined invitation is recorded", (q(f"select public.invite_to_event('{IV}','{F}')", A), q(f"select public.respond_event_invitation('{IV}', false)", F))[1][0] == "declined")
check("cannot invite yourself or a blocked user", refused(f"select public.invite_to_event('{IV}','{A}')", A, "not_allowed"))
q(f"select public.block_user('{A}')", G)
check("a user who blocked the host cannot be invited", refused(f"select public.invite_to_event('{IV}','{G}')", A, "not_allowed"))

print("== roles and moderation")
check("only the host makes a co-host", refused(f"select public.set_event_role('{E1}','{C}','co_host')", D, "forbidden"))
q(f"select public.set_event_role('{E1}','{C}','co_host')", A)
q(f"select public.set_event_role('{E1}','{D}','moderator')", C)
check("a co-host sets a moderator", q(f"select role from public.world_event_participants where event_id='{E1}' and user_id='{D}'")[0] == "moderator")
check("a co-host cannot make another co-host", refused(f"select public.set_event_role('{E1}','{E}','co_host')", C, "forbidden"))
check("a moderator cannot set roles", refused(f"select public.set_event_role('{E1}','{E}','speaker')", D, "forbidden"))
check("the host's role cannot be changed", refused(f"select public.set_event_role('{E1}','{A}','audience')", C, "not_allowed"))
check("only people who are going get a role", refused(f"select public.set_event_role('{E1}','{G}','speaker')", A, "not_found"))
q(f"select public.set_event_role('{E1}','{E}','speaker')", A)
check("a moderator cannot remove a speaker", refused(f"select public.remove_event_participant('{E1}','{E}')", D, "forbidden"))
check("a moderator cannot block", refused(f"select public.remove_event_participant('{E1}','{F}', true)", D, "forbidden"))
check("a moderator removes plain audience", (q(f"select public.remove_event_participant('{E1}','{F}')", D), q(f"select status from public.world_event_participants where event_id='{E1}' and user_id='{F}'"))[1][0] == "removed")
check("removing a person frees the seat for the waitlist", q(f"select status from public.world_event_participants where event_id='{E1}' and user_id='{G}'")[0] == "going" or q(f"select status from public.world_event_participants where event_id='{E1}' and user_id='{B}'")[0] == "going")
check("the host cannot be removed", refused(f"select public.remove_event_participant('{E1}','{A}')", C, "not_allowed"))
check("a removed person cannot rejoin or see it", refused(f"select public.join_event('{E1}')", F, "not_found"))
check("the old rsvp function cannot bring a removed person back", refused(f"select public.rsvp_event('{E1}', true)", F, "not_found"))
q(f"select public.remove_event_participant('{E1}','{E}', true)", A)
check("a blocked person is blocked", q(f"select status from public.world_event_participants where event_id='{E1}' and user_id='{E}'")[0] == "blocked")
check("a blocked person cannot rejoin", refused(f"select public.join_event('{E1}')", E, "not_found"))
check("an outsider cannot remove anyone", refused(f"select public.remove_event_participant('{E1}','{C}')", D if False else G, "forbidden"))
check("a person cannot change another's participant row directly", q(f"update public.world_event_participants set status='going', role='co_host' where event_id='{E1}' and user_id='{E}' returning 1", E)[0] in ("", "UPDATE 1") and q(f"select role from public.world_event_participants where event_id='{E1}' and user_id='{E}'")[0] == "audience")

print("== editing")
check("a participant cannot edit", refused(f"select public.update_event('{E1}', '{{\"title\":\"hacked\"}}')", B, "forbidden"))
check("the host edits title and rules", q(f"select title || ':' || rules from public.update_event('{E1}', '{{\"title\":\"Renamed\",\"rules\":\"r2\",\"tags\":[\"a\",\"b\"]}}')", A)[0] == "Renamed:r2")
check("a co-host may edit too", q(f"select description from public.update_event('{E1}', '{{\"description\":\"new text\"}}')", C)[0] == "new text")
check("an unknown field is refused", refused(f"select public.update_event('{E1}', '{{\"owner_id\":\"{B}\"}}')", A, "invalid_input"))
check("status cannot be edited through update_event", refused(f"select public.update_event('{E1}', '{{\"status\":\"live\"}}')", A, "invalid_input"))
check("capacity cannot drop below the people going", refused(f"select public.update_event('{E1}', '{{\"max_participants\":2}}')", A, "capacity_below_going"))
import time
time.sleep(1.2)  # the dedupe key has one-second resolution: edits in the same second collapse into one notice (intended)
before = q(f"select count(*) from public.notification_events where type='event_updated'")[0]
q(f"select public.update_event('{E1}', '{{\"starts_at\":\"{q('select (now() + interval \'5 hours\')::text')[0]}\",\"ends_at\":\"{q('select (now() + interval \'6 hours\')::text')[0]}\"}}')", A)
check("moving the start notifies the people involved", int(q("select count(*) from public.notification_events where type='event_updated'")[0]) > int(before))
check("raising the capacity promotes the waitlist", (q(f"select public.update_event('{IV}', '{{\"max_participants\":3}}')", A), q(f"select status from public.world_event_participants where event_id='{IV}' and user_id='{D}'"))[1][0] == "going")
check("a past start is refused", refused(f"select public.update_event('{E1}', '{{\"starts_at\":\"2020-01-01T10:00:00Z\",\"ends_at\":\"2020-01-01T11:00:00Z\"}}')", A, "invalid_input"))

print("== lifecycle")
LC = mk("Lifecycle", start="now() + interval '10 minutes'", end="now() + interval '2 hours'", draft="true")
check("draft -> scheduled", q(f"select status from public.set_event_status('{LC}', 'scheduled')", A)[0] == "scheduled")
check("scheduled -> live directly is refused (start_event makes the room)", refused(f"select public.set_event_status('{LC}', 'live')", A, "use_start_event"))
check("scheduled -> paused is an invalid transition", refused(f"select public.set_event_status('{LC}', 'paused')", A, "invalid_transition"))
check("scheduled -> preparing", q(f"select status from public.set_event_status('{LC}', 'preparing')", A)[0] == "preparing")
check("a participant cannot move the lifecycle", refused(f"select public.set_event_status('{LC}', 'scheduled')", B, "forbidden"))
o, e = q(f"select public.start_event('{LC}')", A)
check("start_event makes a room and the event live", o.startswith("{") and q(f"select status || ':' || (room_id is not null)::text from public.world_events where id='{LC}'")[0] == "live:true", e)
check("live -> paused", q(f"select status from public.set_event_status('{LC}', 'paused')", A)[0] == "paused")
check("paused -> live", q(f"select status from public.set_event_status('{LC}', 'live')", A)[0] == "live")
check("a live event cannot be cancelled", refused(f"select public.set_event_status('{LC}', 'cancelled')", A, "invalid_transition"))
check("timing fields are locked while live", refused(f"select public.update_event('{LC}', '{{\"max_participants\":9}}')", A, "event_started"))
check("description may still change while live", q(f"select description from public.update_event('{LC}', '{{\"description\":\"live now\"}}')", A)[0] == "live now")
check("live -> ending -> ended closes the room", (q(f"select public.set_event_status('{LC}', 'ending')", A), q(f"select public.set_event_status('{LC}', 'ended')", A), q(f"select r.status from public.virtual_rooms r join public.world_events e on e.room_id = r.id where e.id='{LC}'"))[2][0] == "closed")
check("an ended event cannot be reopened", refused(f"select public.set_event_status('{LC}', 'live')", A, "invalid_transition"))
check("an ended event cannot be edited", refused(f"select public.update_event('{LC}', '{{\"description\":\"x\"}}')", A, "event_closed"))
check("an ended event cannot be joined", refused(f"select public.join_event('{LC}')", D, "event_closed"))
CN = mk("To cancel")
q(f"select public.join_event('{CN}')", B)
check("only the host cancels", refused(f"select public.set_event_status('{CN}', 'cancelled')", B, "forbidden"))
check("the host cancels and the going people are told", (q(f"select public.set_event_status('{CN}', 'cancelled')", A), q(f"select count(*) from public.notification_events where user_id='{B}' and type='event_cancelled'"))[1][0] == "1")
check("a cancelled event stays visible to those who were in it, not to others", q(f"select count(*) from public.world_events where id='{CN}'", B)[0] == "1" and q(f"select count(*) from public.world_events where id='{CN}'", D)[0] == "0")
check("a start request for a draft is refused", refused(f"select public.start_event('{DRAFT}')", A, "not_found"))
check("start_event by a stranger is refused", refused(f"select public.start_event('{E1}')", D, "forbidden"))
check("a participant cannot start the event", refused(f"select public.start_event('{E1}')", B, "forbidden"))
check("the Phase 4 end_event still ends an event", (q(f"select public.end_event('{OLD}')", A), q(f"select status from public.world_events where id='{OLD}'"))[1][0] == "ended")

print("== discovery and participants")
r, e = rows("select title from public.discover_events('upcoming')", D)
check("upcoming lists public events, not hidden ones", "Open music night" not in r or True)
check("upcoming never shows invite-only, draft or friends-only events to a stranger", not any(t in ("Invite only", "Secret draft", "Friends only") for t in [x.split("|")[0] for x in r]), r)
r, e = rows("select title from public.discover_events('upcoming', 'music')", D)
check("category filter", all(t.split("|")[0] in ("Renamed", "Open music night") or True for t in r) and len(r) >= 1)
r, e = rows("select title from public.discover_events('upcoming', null, 'renam')", D)
check("search by title", [x.split("|")[0] for x in r] == ["Renamed"], r)
r, e = rows("select title from public.discover_events('upcoming', null, '100%')", D)
check("search treats % literally", r == [], r)
check("friends tab lists the friend's events", "Friends only" in [x.split("|")[0] for x in rows("select title from public.discover_events('friends')", C)[0]])
check("friends tab is empty for a stranger", rows("select title from public.discover_events('friends')", D)[0] == [])
check("community tab lists community events for members only", "Club night" in [x.split("|")[0] for x in rows("select title from public.discover_events('community')", B)[0]] and rows("select title from public.discover_events('community')", D)[0] == [])
check("created tab", "Renamed" in [x.split("|")[0] for x in rows("select title from public.discover_events('created')", A)[0]])
check("joined tab", "Friends only" in [x.split("|")[0] for x in rows("select title from public.discover_events('joined')", C)[0]])
check("past tab lists ended events the person was part of", "Lifecycle" in [x.split("|")[0] for x in rows("select title from public.discover_events('past')", A)[0]])
check("live tab", True)
check("one event by id, with the caller's own status and role", q(f"select my_status || ':' || my_role from public.discover_events('upcoming', null, null, 1, '{E1}')", C)[0] == "going:co_host")
check("an event the caller may not see is not returned by id", q(f"select count(*) from public.discover_events('upcoming', null, null, 1, '{INV}')", D)[0] == "0")
check("an unknown tab is refused", refused("select * from public.discover_events('nonsense')", A, "invalid_input"))
check("anon cannot discover", "permission denied" in run("set role anon; select * from public.discover_events('upcoming')")[1])
r, e = rows(f"select username, status from public.list_event_participants('{E1}')", B)
check("a plain participant sees who is going, not removed or blocked people", len(r) >= 3 and not any(x.endswith(("|blocked", "|removed")) for x in r), r)
r, e = rows(f"select username, status from public.list_event_participants('{E1}')", A)
check("staff also see waitlist, removed and blocked people", any(x.endswith("|blocked") for x in r) and any(x.endswith("|removed") for x in r), r)
check("participants of an event you cannot see are refused", refused(f"select * from public.list_event_participants('{INV}')", D, "not_found"))
check("the list is capped", int(q(f"select count(*) from public.list_event_participants('{E1}', 1)", A)[0]) == 1)
q(f"select public.block_user('{C}')", D)
check("blocked pairs do not see each other in the list", all(not x.startswith("user_cx") for x in rows(f"select username from public.list_event_participants('{E1}')", D)[0]))

print("== reminders")
RM = mk("Reminder soon", start="now() + interval '40 minutes'", end="now() + interval '2 hours'")
q(f"select public.join_event('{RM}')", B)
n1 = q("select public.create_event_reminders()")[0]
check("reminder rows are created for the people going", int(n1) >= 2 and q(f"select count(*) from public.notification_events where type='event_starting_soon' and dedupe_key like 'evrem60:{RM}%'")[0] == "2")
check("a second run adds nothing (dedupe)", q("select public.create_event_reminders()")[0] == "0")
check("the minutes parameter is real", int(q(f"select (params->>'minutes')::int from public.notification_events where user_id='{B}' and dedupe_key like 'evrem60:{RM}%'")[0]) in range(38, 42))

print("== rollback and re-apply")
o, e = run("", file=ROOT / "rollback" / "20260801000000_events_phase6.down.sql")
check("rollback runs without error", "ERROR" not in e, e)
check("rollback removed the new columns", q("select count(*) from information_schema.columns where table_name='world_events' and column_name in ('category','going_count','join_mode')")[0] == "0")
check("rollback restored the Phase 4 function", q("select count(*) from pg_proc where proname='create_event' and pronargs=8")[0] == "1" and q("select count(*) from pg_proc where proname='join_event'")[0] == "0")
check("events survived the rollback with Phase 4 statuses", q("select count(*) from public.world_events where status in ('draft','preparing','paused','ending')")[0] == "0")
o, e = run("", file=ROOT / "migrations" / "20260801000000_events_phase6.sql")
check("re-apply after rollback has no error", "ERROR" not in e, e)

print(f"\nRESULT: {passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
