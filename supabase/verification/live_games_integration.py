# Phase 7 continuation, live: venue game tables, game rooms shared into a chat, concurrency and recovery cases.
# Creates 3 throwaway users, runs live_games_integration.mjs (the app's real service classes, real project, each user with
# its own client and token), then removes everything it made: virtual rooms, game rooms, conversations (with messages and
# notifications), rate counters and the users, and switches email auto-confirm back off.
# Run: SBT=proxy-injected python3 supabase/verification/live_games_integration.py
import sys, subprocess, json, os
here = os.path.dirname(os.path.abspath(__file__))
exec(open(os.path.join(here, 'live_rls.py')).read().split("tag=uuid.uuid4()")[0])
tag = uuid.uuid4().hex[:6]; PW = "Passw0rd-" + tag
rc = 1; tf = f"/tmp/socialhub-gi-{tag}.json"
COUNTS = ("select (select count(*) from auth.users) users, (select count(*) from public.game_rooms) rooms, (select count(*) from public.virtual_rooms) venue_rooms,"
          " (select count(*) from public.conversations) conversations, (select count(*) from public.messages where type='game_invite') invites;")
print("before:", sql(COUNTS)[1])
print("autoconfirm on:", autoconfirm(True)); time.sleep(3)
users = {}
try:
    for k in "abc":
        u = f"gi{k}_{tag}"; s, r = signup(f"gi-{k}-{tag}@example.com", PW, u)
        assert s == 200 and "access_token" in r, (s, str(r)[:100]); users[k] = {"token": r["access_token"], "id": r["user"]["id"], "username": u}
    json.dump(users, open(tf, 'w'))
    env = dict(os.environ, NODE_USE_ENV_PROXY="1", NODE_EXTRA_CA_CERTS="/root/.ccr/ca-bundle.crt")
    rc = subprocess.run(["node", "--no-warnings", os.path.join(here, "live_games_integration.mjs"), tf], env=env, cwd=here).returncode
finally:
    ids = ",".join(f"'{u['id']}'" for u in users.values()) or "'00000000-0000-0000-0000-000000000000'"
    sql(f"delete from public.game_rooms where host_id in ({ids}) or id in (select room_id from public.game_room_participants where user_id in ({ids}));")
    sql(f"delete from public.conversations where id in (select conversation_id from public.conversation_members where user_id in ({ids}));")
    sql(f"delete from public.virtual_rooms where host_id in ({ids}) or id in (select room_id from public.room_participants where user_id in ({ids}));")
    sql(f"delete from public.rate_events where user_id in ({ids});")
    r = sql(f"delete from auth.users where email like 'gi-%-{tag}@example.com' returning id;"); print("deleted users:", len(r[1]) if isinstance(r[1], list) else r)
    try: os.remove(tf)
    except Exception: pass
    print("after:", sql(COUNTS)[1])
    print("autoconfirm off:", autoconfirm(False))
sys.exit(rc)
