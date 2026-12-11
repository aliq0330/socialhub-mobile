import sys, subprocess, json, os
# Usage: SBT=proxy-injected python3 supabase/verification/live_games_ui2.py <web export dir built with EXPO_PUBLIC_SUPABASE_URL/ANON_KEY>
# Creates 2 throwaway users, runs live_games_ui2.mjs: TWO headless Chromium contexts, one per real user, play Word Chain and
# Memory against each other through the app's screens; then the chat invite card and the venue table screens.
# Deletes everything it made (rooms, venue rooms, conversations, rate counters, users) afterwards.
here = os.path.dirname(os.path.abspath(__file__))
exec(open(os.path.join(here, 'live_rls.py')).read().split("tag=uuid.uuid4()")[0])
tag = uuid.uuid4().hex[:6]; PW = "Passw0rd-" + tag; tf = f"/tmp/socialhub-games-ui2-{tag}.json"
print("autoconfirm on:", autoconfirm(True)); time.sleep(3); users = {}; rc = 1
try:
    for k in "ab":
        u = f"lv{k}_{tag}"; e = f"lv-{k}-{tag}@example.com"; s, r = signup(e, PW, u)
        assert s == 200 and "access_token" in r, (s, str(r)[:100]); users[k] = {"token": r["access_token"], "id": r["user"]["id"], "email": e, "password": PW}
    json.dump(users, open(tf, 'w'))
    env = dict(os.environ, NODE_USE_ENV_PROXY="1", NODE_EXTRA_CA_CERTS="/root/.ccr/ca-bundle.crt", NODE_PATH=subprocess.run(["npm","root","-g"],capture_output=True,text=True).stdout.strip())
    rc = subprocess.run(["node", "--no-warnings", os.path.join(here, "live_games_ui2.mjs"), tf, sys.argv[1]], env=env).returncode
finally:
    ids = ",".join(f"'{u['id']}'" for u in users.values()) or "'00000000-0000-0000-0000-000000000000'"
    sql(f"delete from public.game_rooms where host_id in ({ids}) or id in (select room_id from public.game_room_participants where user_id in ({ids}));")
    sql(f"delete from public.conversations where id in (select conversation_id from public.conversation_members where user_id in ({ids}));")
    sql(f"delete from public.virtual_rooms where host_id in ({ids}) or id in (select room_id from public.room_participants where user_id in ({ids}));")
    sql(f"delete from public.rate_events where user_id in ({ids});")
    r = sql(f"delete from auth.users where email like 'lv-%-{tag}@example.com' returning id;"); print("deleted users:", len(r[1]) if isinstance(r[1], list) else r)
    os.remove(tf)
    print("after:", sql("select (select count(*) from auth.users) users, (select count(*) from public.game_rooms) rooms, (select count(*) from public.game_results) results, (select count(*) from public.conversations) conversations, (select count(*) from public.virtual_rooms) venue_rooms;")[1])
    print("autoconfirm off:", autoconfirm(False))
sys.exit(rc)
