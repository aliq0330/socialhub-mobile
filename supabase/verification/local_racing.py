# SocialHub Racing (ghost race): migration 20261212100000_racing_race.sql (+ rollback) against a LOCAL throwaway Postgres. Not for
# production. Every "cannot" below must be refused by the DATABASE (grants, RLS, function checks). The Edge Function's replay is
# tested in src/features/games/games/racing/engine/__tests__/verify.test.ts; here the service role stands in for it.
# Setup: createdb -h /tmp -p 5544 -U postgres rc && python3 local_racing.py rc
import json, pathlib, subprocess, sys, uuid

ROOT = pathlib.Path(__file__).resolve().parent.parent
DB = sys.argv[1] if len(sys.argv) > 1 else "rc"
PG = ["psql", "-h", "/tmp", "-p", "5544", "-U", "postgres", "-d", DB, "-At", "-v", "ON_ERROR_STOP=0"]
MIGS = ("20260101000000_create_profiles.sql", "20260210000000_phase2_auth_profiles.sql", "20260301000000_phase3_avatar_social.sql",
        "20260401000000_phase4_realtime_world.sql", "20260501000000_phase5_language_preference.sql", "20260601000000_chat_core.sql",
        "20260602000000_communities.sql", "20260603000000_chat_storage.sql", "20260701000000_avatar_creator_config.sql",
        "20260710000000_room_creator_avatars.sql", "20260801000000_events_phase6.sql",
        "20260901000000_games_phase7.sql", "20260901000001_games_content.sql", "20261001000000_games_venue_chat.sql",
        "20261101000000_rate_limit_lock.sql", "20261212000000_subway_race.sql")
NEW, DOWN = "20261212100000_racing_race.sql", "20261212100000_racing_race.down.sql"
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
        out = out[2:] if user else out[1:]  # SET + set_config echo (an empty claim prints an empty line, filtered above)
    return out, p.stderr.strip()


def val(sql, user=None, role=None):
    out, err = run(sql, user, role=role)
    return (out[-1] if out else ""), err


def js(sql, user=None, role=None):
    v, err = val(sql, user, role)
    try:
        return json.loads(v) if v else None, err
    except json.JSONDecodeError:
        return None, err or v


def check(name, cond, info=""):
    global passed, failed
    if cond:
        passed += 1
        print("  PASS", name)
    else:
        failed += 1
        print("  FAIL", name, str(info)[:400])


def state(room, user):
    return js(f"select public.game_state('{room}')", user)[0]


def act(room, user, action):
    return js(f"select public.game_act('{room}', '{uuid.uuid4()}', '{json.dumps(action)}'::jsonb)", user)


def svc(sql):
    return js(sql, role="service_role")


def opened(user, room):
    return svc(f"select public.racing_submit_open('{user}', '{room}')")


def record(user, room, ms, lap=None, drift=0, car="aurora_gt"):
    lap = ms if lap is None else lap
    return svc(f"select public.racing_submit_record('{user}', '{room}', {ms}, {lap}, {drift}, '{car}')")


def room_of(user, seats, settings=None, game="racing"):
    s = "null" if settings is None else f"'{json.dumps(settings)}'::jsonb"
    return val(f"select public.game_create_room('{game}', 'Race', 'public', {seats}, 2, {s})", user)


def go(room):
    """The countdown is over (tests move the deadline instead of sleeping)."""
    run(f"update public.game_sessions set deadline = now() - interval '1 second' where room_id = '{room}' and status = 'in_progress'")


def ride_for(room, seconds):
    """Pretends the race started `seconds` ago (the server checks that a time is not shorter than the time that went by)."""
    run(f"update public.game_sessions set state = jsonb_set(state, '{{start_at}}', to_jsonb(now() - make_interval(secs => {seconds}))) "
        f"where room_id = '{room}' and status = 'in_progress'")


for f in ("verification/shim.sql", "verification/shim_realtime.sql", "verification/shim_chat.sql"):
    run("", file=ROOT / f)
run("do $$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if; end $$;"
    "grant usage on schema public to service_role")
for m in MIGS:
    o, e = run("", file=ROOT / "migrations" / m)
    assert "ERROR" not in e, (m, e)

print("== apply (twice: idempotent)")
for i in range(2):
    o, e = run("", file=ROOT / "migrations" / NEW)
    check(f"run {i + 1} has no error", "ERROR" not in e, e)
check("5 games in the catalogue, racing seats 2..8, autoStart", val("select count(*) from public.games")[0] == "5"
      and val("select min_players || '-' || max_players || ':' || (manifest->>'autoStart') from public.games where id='racing'")[0] == "2-8:true")

ids = {n: str(uuid.uuid4()) for n in "abcdefgh"}
for n, i in ids.items():
    run(f"insert into auth.users(id,email,raw_user_meta_data) values('{i}','{n}@x.co','{{\"username\":\"driver_{n}x\",\"display_name\":\"Driver {n}\"}}')")
A, B, C, D, E, F, G, H = (ids[n] for n in "abcdefgh")

print("== grants and RLS")
check("RLS on racing_runs", val("select relrowsecurity from pg_class where oid = 'public.racing_runs'::regclass")[0] == "t")
check("client cannot read racing_runs", "permission denied" in run("select * from public.racing_runs", A)[1])
check("client cannot insert a result", "permission denied" in run(
    f"insert into public.racing_runs (user_id, track_id, laps, mode, vehicle_id, time_ms, best_lap_ms) values ('{A}','city_night',1,'classic','aurora_gt',9000,9000)", A)[1])
for fn in ("public.racing_submit_open(uuid,uuid)", "public.racing_submit_record(uuid,uuid,integer,integer,integer,text)",
           "public._racing_handle(public.game_sessions,text,uuid,jsonb)", "public._racing_close(public.game_sessions,jsonb,text)",
           "public._racing_rate(uuid)", "public._game_dispatch(public.game_sessions,text,uuid,jsonb)", "public._game_settings(text,jsonb)"):
    check(f"client cannot execute {fn}", val(f"select has_function_privilege('authenticated', '{fn}', 'execute')")[0] == "f")
    check(f"anon cannot execute {fn}", val(f"select has_function_privilege('anon', '{fn}', 'execute')")[0] == "f")
check("a signed-in client calling racing_submit_record is refused",
      "permission denied" in run(f"select public.racing_submit_record('{A}','{uuid.uuid4()}',30000,30000,0,'aurora_gt')", A)[1])
check("service role may submit", val("select has_function_privilege('service_role', 'public.racing_submit_record(uuid,uuid,integer,integer,integer,text)', 'execute')")[0] == "t")
for fn in ("racing_submit_open", "racing_submit_record", "_racing_handle", "_racing_close", "_racing_view", "can_use_subway_ghost"):
    check(f"{fn} is SECURITY DEFINER with an empty search_path",
          val(f"select prosecdef::text || ':' || array_to_string(proconfig, ',') from pg_proc where proname='{fn}'")[0] == 'true:search_path=""')

print("== room settings are checked by the database")
for bad in ({"track": "moon"}, {"laps": 4}, {"laps": "x"}, {"mode": "demolition"}, {"nitro": "yes"}):
    check(f"refused: {bad}", "invalid_settings" in room_of(A, 3, bad)[1])
check("9 seats refused", "invalid_player_count" in room_of(A, 9)[1])
R, e = room_of(A, 3, {"track": "coastal_highway", "laps": 2, "mode": "nitro", "nitro": False})
check("3-seat race room created", len(R) == 36, e)
s = state(R, A)
check("settings stored as given", s["room"]["settings"] == {"track": "coastal_highway", "laps": 2, "mode": "nitro", "nitro": False}, s["room"]["settings"])
R0, e = room_of(H, 2)
check("defaults: City Night, 3 laps, classic, nitro on", state(R0, H)["room"]["settings"] == {"track": "city_night", "laps": 3, "mode": "classic", "nitro": True})
run(f"select public.game_leave_room('{R0}')", H)

print("== the full room starts by itself; slots follow the player list")
check("B joins: still waiting (2/3)", val(f"select public.game_join_room('{R}')", B)[0] == R and state(R, A)["room"]["status"] == "waiting")
check("no spectators in a race", "no_spectators" in run(f"select public.game_join_room('{R}', true)", D)[1])
check("C takes the last seat: race starts", val(f"select public.game_join_room('{R}')", C)[0] == R)
s = state(R, C)
check("room in progress, phase countdown", s["room"]["status"] == "in_progress" and s["session"]["phase"] == "countdown", s["session"])
v = s["session"]["view"]
check("view: 3 drivers racing on slots 0,1,2, settings, cut 600 s", [(r["slot"], r["status"]) for r in v["runs"]] == [(0, "racing"), (1, "racing"), (2, "racing")]
      and v["settings"]["track"] == "coastal_highway" and v["cut_ms"] == 600000 and v["limit_ms"] == 600000, v)
check("slot order = join order (A, B, C)", [r["user_id"] for r in v["runs"]] == [A, B, C])
r, e = act(R, A, {"type": "finish", "time_ms": 1000})
check("no client action can finish a race", r and r["ok"] is False and r["error"] == "invalid_action", r or e)
check("no submission before the green light", "not_racing" in opened(A, R)[1])
check("the ghost topic is open in the countdown", val(f"select public.can_use_subway_ghost('game:{R}:ghost')", B)[0] == "t")
go(R)
s = state(R, A)
check("countdown over: phase race", s["session"]["phase"] == "race", s["session"])
o, e = opened(B, R)
check("submit_open gives the server's settings and the driver's slot", o and o["ok"] and o["slot"] == 1 and o["settings"]["laps"] == 2 and o["settings"]["nitro"] is False, o or e)
check("a stranger cannot open a submission", "not_a_player" in opened(D, R)[1])

print("== results: verified only, never faster than the clock")
ride_for(R, 10)
check("a 60 s race 10 s after the green light is refused (too_fast)", "too_fast" in record(A, R, 60000, 30000)[1])
check("nothing recorded after a refused result", val("select count(*) from public.racing_runs")[0] == "0")
check("best lap longer than the race refused", "invalid_action" in record(A, R, 60000, 61000)[1])
check("bad vehicle id refused", "invalid_action" in record(A, R, 60000, 30000, 0, "Robert'); drop table x;--")[1])
check("time below 5 s refused", "invalid_action" in record(A, R, 4000, 4000)[1])
ride_for(R, 100)
o, e = record(A, R, 61000, 30000, 120, "vortex_r")
check("A finishes in 61.000 s", o and o["ok"], o or e)
check("A cannot finish twice", "already_finished" in record(A, R, 60000, 30000)[1])
s = state(R, A)
mine = [x for x in s["session"]["view"]["runs"] if x["user_id"] == A][0]
check("view shows A finished with time, best lap, drift and car", mine["status"] == "finished" and mine["time_ms"] == 61000 and mine["best_lap_ms"] == 30000
      and mine["drift_score"] == 120 and mine["vehicle_id"] == "vortex_r", mine)
check("first home: the others get 60 more seconds", 155000 <= s["session"]["view"]["cut_ms"] <= 165000, s["session"]["view"]["cut_ms"])
check("B finishes in 65.500 s", record(B, R, 65500, 32000)[0]["ok"])
check("C gives up", act(R, C, {"type": "giveup"})[0]["ok"])
s = state(R, A)
res = {x["user_id"]: x for x in s["results"]}
check("room completed", s["room"]["status"] == "completed" and s["session"]["status"] == "completed", s["room"]["status"])
check("ranking: A 1st (300), B 2nd (200), C 3rd (0)", res[A]["rank"] == 1 and res[A]["score"] == 300 and res[B]["rank"] == 2
      and res[B]["score"] == 200 and res[C]["score"] == 0, res)
places = {x["user_id"]: x for x in s["session"]["view"]["runs"]}
check("view: places 1, 2 and C dnf", places[A]["place"] == 1 and places[B]["place"] == 2 and places[C]["status"] == "dnf", places)
check("two results stored with the room's circuit, laps and mode",
      val("select count(*) from public.racing_runs where track_id='coastal_highway' and laps=2 and mode='nitro' and session_id is not null")[0] == "2")
evs = val(f"select string_agg(e.type, ',' order by e.seq) from public.game_events e join public.game_sessions s on s.id = e.session_id where s.room_id = '{R}' and e.type like 'RACING%'")[0]
check("events in order (the last give-up closes the race at once)", evs == "RACING_COUNTDOWN,RACING_GO,RACING_FINISH,RACING_FINISH,RACING_RESULTS", evs)
check("the ghost topic closes with the race", val(f"select public.can_use_subway_ghost('game:{R}:ghost')", A)[0] == "f")

print("== drift mode ranks by drift score; equal results share a place; time up")
R2, e = room_of(D, 3, {"mode": "drift", "track": "mountain_pass", "laps": 1})
run(f"select public.game_join_room('{R2}')", E); run(f"select public.game_join_room('{R2}')", F)
go(R2); ride_for(R2, 200)
record(D, R2, 90000, 90000, 5000); record(E, R2, 70000, 70000, 3000); record(F, R2, 80000, 80000, 5000)
res = {x["user_id"]: x for x in state(R2, D)["results"]}
check("drift: F (5000, faster) 1st, D (5000) 2nd, E (3000, fastest) 3rd", res[F]["rank"] == 1 and res[D]["rank"] == 2 and res[E]["rank"] == 3, res)
R3, e = room_of(G, 2)
run(f"select public.game_join_room('{R3}')", H)
go(R3); ride_for(R3, 100)
record(G, R3, 70000); record(H, R3, 70000)
res = {x["user_id"]: x for x in state(R3, G)["results"]}
check("equal times share 1st place", res[G]["rank"] == 1 and res[H]["rank"] == 1, res)
R4, e = room_of(A, 3)
run(f"select public.game_join_room('{R4}')", B)
check("2/3 does not start by itself", state(R4, A)["room"]["status"] == "waiting")
check("host cannot start before the other driver is ready", "players_not_ready" in run(f"select public.game_start('{R4}')", A)[1])
run(f"select public.game_set_ready('{R4}', true)", B)
check("host starts 2/3 early once B is ready", len(val(f"select public.game_start('{R4}')", A)[0]) == 36 and state(R4, A)["session"]["phase"] == "countdown")
go(R4)
state(R4, A)
run(f"update public.game_sessions set deadline = now() - interval '1 second' where room_id = '{R4}' and status = 'in_progress'")
s = state(R4, A)
check("time up: both out, nobody placed", s["room"]["status"] == "completed" and all(r["status"] == "dnf" for r in s["session"]["view"]["runs"]), s["session"])

print("== other games")
SW, e = val("select public.game_create_room('subway','Rail','public',2)", C)
check("a subway room is still created with empty settings", len(SW) == 36 and state(SW, C)["room"]["settings"] == {}, e)
check("the subway ghost topic still works", val(f"select public.can_use_subway_ghost('game:{SW}:ghost')", C)[0] == "t")
T, e = val("select public.game_create_room('trivia','Quiz','public',2)", E)
check("trivia room still created", len(T) == 36, e)

print("== rate limit")
R5, e = room_of(G, 2)
run(f"select public.game_join_room('{R5}')", H)
go(R5)
state(R5, G)
errs = [opened(G, R5)[1] for _ in range(21)]
check("20 submissions per 10 minutes, the 21st is refused", all("rate_limited" not in x for x in errs[:20]) and "rate_limited" in errs[20], errs[18:])

print("== rollback and re-apply")
o, e = run("", file=ROOT / "rollback" / DOWN)
check("rollback runs", "ERROR" not in e, e)
check("no racing objects left", val("select count(*) from pg_proc where proname like '%racing%'")[0] == "0"
      and val("select to_regclass('public.racing_runs') is null")[0] == "t" and val("select count(*) from public.games")[0] == "4")
check("racing rooms are gone, the subway room is not", val("select count(*) from public.game_rooms where game_id='racing'")[0] == "0"
      and state(SW, C)["room"]["status"] == "waiting")
check("subway ghost topic still works, racing is unknown", val(f"select public.can_use_subway_ghost('game:{SW}:ghost')", C)[0] == "t"
      and "unknown_game" in room_of(A, 2)[1] or "not_found" in room_of(A, 2)[1])
o, e = run("", file=ROOT / "rollback" / DOWN)
check("rollback is idempotent", "ERROR" not in e, e)
o, e = run("", file=ROOT / "migrations" / NEW)
check("re-apply", "ERROR" not in e and val("select count(*) from public.games")[0] == "5", e)

print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
