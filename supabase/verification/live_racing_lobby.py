# SocialHub Racing, live (phase 4): lobby cars, host hand-over, quick match and an 8-driver load race. Creates 10 throwaway users,
# runs live_racing_lobby.mjs (the app's real service class, the deployed racing-verify Edge Function, the real database and Realtime)
# and removes everything it made: rooms (sessions, events, results, lobby cars), verified runs, queue entries, rate counters, the
# users; switches email auto-confirm back off. Run: SBT=proxy-injected python3 supabase/verification/live_racing_lobby.py
import sys, subprocess, json, os
here = os.path.dirname(os.path.abspath(__file__))
exec(open(os.path.join(here, 'live_rls.py')).read().split("tag=uuid.uuid4()")[0])
tag = uuid.uuid4().hex[:6]; PW = "Passw0rd-" + tag
rc = 1; tf = f"/tmp/socialhub-racing-lobby-{tag}.json"
count = ("select (select count(*) from auth.users) users, (select count(*) from public.game_rooms where game_id = 'racing') rooms, "
         "(select count(*) from public.racing_runs) runs, (select count(*) from public.racing_lobby_cars) cars;")
print("before:", sql(count)[1])
print("autoconfirm on:", autoconfirm(True)); time.sleep(3)
users = {}
try:
    for k in "abcdefghij":
        u = f"rl{k}_{tag}"; s, r = signup(f"rl-{k}-{tag}@example.com", PW, u)
        assert s == 200 and "access_token" in r, (s, str(r)[:100]); users[k] = {"token": r["access_token"], "id": r["user"]["id"], "username": u}
    json.dump(users, open(tf, 'w'))
    env = dict(os.environ, NODE_USE_ENV_PROXY="1", NODE_EXTRA_CA_CERTS="/root/.ccr/ca-bundle.crt")
    # Quick match could put the test users into a real person's waiting racing room: only run that part when nobody else is matching.
    busy = sql("select (select count(*) from public.game_rooms where game_id = 'racing' and source = 'matchmaking' and status = 'waiting') "
               "+ (select count(*) from public.game_matchmaking_queue where game_id = 'racing' and status = 'waiting') n;")[1]
    print("other racing quick matches open:", busy)
    if not (isinstance(busy, list) and busy and int(busy[0]["n"]) == 0): env["SKIP_QUICK"] = "1"
    rc = subprocess.run(["node", "--no-warnings", os.path.join(here, "live_racing_lobby.mjs"), tf], env=env, cwd=here).returncode
finally:
    ids = ",".join(f"'{u['id']}'" for u in users.values()) or "'00000000-0000-0000-0000-000000000000'"
    # Only rooms of the test users alone are deleted; from any other room the test users are only taken out.
    sql(f"delete from public.game_rooms r where (r.host_id in ({ids}) or exists (select 1 from public.game_room_participants p where p.room_id = r.id and p.user_id in ({ids}))) "
        f"and not exists (select 1 from public.game_room_participants p where p.room_id = r.id and p.user_id not in ({ids}));")
    sql(f"delete from public.game_room_participants where user_id in ({ids});")
    sql(f"delete from public.game_matchmaking_queue where user_id in ({ids});")
    sql(f"delete from public.racing_runs where user_id in ({ids});")
    sql(f"delete from public.rate_events where user_id in ({ids});")
    r = sql(f"delete from auth.users where email like 'rl-%-{tag}@example.com' returning id;"); print("deleted users:", len(r[1]) if isinstance(r[1], list) else r)
    try: os.remove(tf)
    except Exception: pass
    print("after:", sql(count)[1])
    print("autoconfirm off:", autoconfirm(False))
sys.exit(rc)
