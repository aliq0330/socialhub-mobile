# Phase 7 continuation, live: load and quota measurement (see live_games_load.mjs for what the phones do).
# Creates 8 throwaway users, runs the simulation, then reads the server-side counts for the rooms it made: realtime
# messages written to each private room topic (realtime.messages), game_events rows, and the database size; finally
# removes everything it made (game rooms, rate counters, users) and switches email auto-confirm back off.
# Run: SBT=proxy-injected python3 supabase/verification/live_games_load.py
import sys, subprocess, json, os
here = os.path.dirname(os.path.abspath(__file__))
exec(open(os.path.join(here, 'live_rls.py')).read().split("tag=uuid.uuid4()")[0])
tag = uuid.uuid4().hex[:6]; PW = "Passw0rd-" + tag
rc = 1; tf = f"/tmp/socialhub-gl-{tag}.json"; of = f"/tmp/socialhub-gl-{tag}-out.json"
COUNTS = "select (select count(*) from auth.users) users, (select count(*) from public.game_rooms) rooms, (select count(*) from public.game_events) events;"
print("before:", sql(COUNTS)[1])
print("db size before:", sql("select pg_size_pretty(pg_database_size(current_database())) db;")[1])
print("autoconfirm on:", autoconfirm(True)); time.sleep(3)
users = {}
try:
    for i in range(8):
        k = f"p{i}"; u = f"gl{i}_{tag}"; s, r = signup(f"gl-{i}-{tag}@example.com", PW, u)
        assert s == 200 and "access_token" in r, (s, str(r)[:100]); users[k] = {"token": r["access_token"], "id": r["user"]["id"], "username": u}
    json.dump(users, open(tf, 'w'))
    env = dict(os.environ, NODE_USE_ENV_PROXY="1", NODE_EXTRA_CA_CERTS="/root/.ccr/ca-bundle.crt")
    rc = subprocess.run(["node", "--no-warnings", os.path.join(here, "live_games_load.mjs"), tf, of], env=env, cwd=here).returncode
    out = json.load(open(of))
    ids = ",".join(f"'{r}'" for r in out["rooms"]) or "'00000000-0000-0000-0000-000000000000'"
    print("== server-side counts per room")
    print(json.dumps(sql(f"""select r.id, r.game_id, r.status,
        (select count(*) from realtime.messages m where m.topic = 'game:' || r.id::text) realtime_msgs,
        (select count(*) from public.game_events e join public.game_sessions s on s.id = e.session_id where s.room_id = r.id) events,
        (select max(s.version) from public.game_sessions s where s.room_id = r.id) version,
        (select extract(epoch from max(s.completed_at) - min(s.started_at))::int from public.game_sessions s where s.room_id = r.id) seconds
        from public.game_rooms r where r.id in ({ids}) order by r.game_id, r.id;""")[1], indent=1))
    if out.get("emptyRoom"):
        print("empty lobby status:", sql(f"select status from public.game_rooms where id = '{out['emptyRoom']}';")[1])
    print("== client-side counts per phone (state = game_state calls, act = game_act calls, hint = realtime hints received)")
    for k, v in sorted(out["phones"].items()): print(" ", k, json.dumps(v))
    print("lobby game_state calls per phone per minute:", out.get("lobbyStateCallsPerPhonePerMinute"))
    print("play time ms:", out.get("playMs"), "burst:", out.get("burst"))
    print("game table sizes:", sql("select pg_size_pretty(sum(pg_total_relation_size(c.oid))) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relname like 'game_%' and c.relkind = 'r';")[1])
finally:
    ids = ",".join(f"'{u['id']}'" for u in users.values()) or "'00000000-0000-0000-0000-000000000000'"
    sql(f"delete from public.game_rooms where host_id in ({ids}) or id in (select room_id from public.game_room_participants where user_id in ({ids}));")
    sql(f"delete from public.rate_events where user_id in ({ids});")
    r = sql(f"delete from auth.users where email like 'gl-%-{tag}@example.com' returning id;"); print("deleted users:", len(r[1]) if isinstance(r[1], list) else r)
    for f in (tf, of):
        try: os.remove(f)
        except Exception: pass
    print("after:", sql(COUNTS)[1])
    print("autoconfirm off:", autoconfirm(False))
sys.exit(rc)
