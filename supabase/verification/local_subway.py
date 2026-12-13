# Subway race: migration 20261212000000_subway_race.sql (+ rollback) against a LOCAL throwaway Postgres. Not for production.
# Every "cannot" below must be refused by the DATABASE (grants, RLS, function checks). The Edge Function's replay is tested in
# src/features/games/games/subway/engine/__tests__/race.test.ts; here the service role stands in for it.
# Setup: createdb -h /tmp -p 5544 -U postgres sw && python3 local_subway.py sw
import json, pathlib, subprocess, sys, uuid

ROOT = pathlib.Path(__file__).resolve().parent.parent
DB = sys.argv[1] if len(sys.argv) > 1 else "sw"
PG = ["psql", "-h", "/tmp", "-p", "5544", "-U", "postgres", "-d", DB, "-At", "-v", "ON_ERROR_STOP=0"]
MIGS = ("20260101000000_create_profiles.sql", "20260210000000_phase2_auth_profiles.sql", "20260301000000_phase3_avatar_social.sql",
        "20260401000000_phase4_realtime_world.sql", "20260501000000_phase5_language_preference.sql", "20260601000000_chat_core.sql",
        "20260602000000_communities.sql", "20260603000000_chat_storage.sql", "20260701000000_avatar_creator_config.sql",
        "20260710000000_room_creator_avatars.sql", "20260801000000_events_phase6.sql",
        "20260901000000_games_phase7.sql", "20260901000001_games_content.sql", "20261001000000_games_venue_chat.sql",
        "20261101000000_rate_limit_lock.sql")
NEW, DOWN = "20261212000000_subway_race.sql", "20261212000000_subway_race.down.sql"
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


def opened(user, room=None, mode="race"):
    r = "null" if room is None else f"'{room}'"
    return svc(f"select public.subway_submit_open('{user}', '{mode}', {r})")


def record(user, room, ms, attempts=1, won=True, mode="race"):
    r = "null" if room is None else f"'{room}'"
    return svc(f"select public.subway_submit_record('{user}', '{mode}', {r}, {ms}, {attempts}, {str(won).lower()})")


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
check("4 games in the catalogue, subway seats 2..7, autoStart", val("select count(*) from public.games")[0] == "4"
      and val("select min_players || '-' || max_players || ':' || (manifest->>'autoStart') from public.games where id='subway'")[0] == "2-7:true")

ids = {n: str(uuid.uuid4()) for n in "abcdefg"}
for n, i in ids.items():
    run(f"insert into auth.users(id,email,raw_user_meta_data) values('{i}','{n}@x.co','{{\"username\":\"rider_{n}x\",\"display_name\":\"Rider {n}\"}}')")
A, B, C, D, E, F, G = (ids[n] for n in "abcdefg")
run(f"insert into public.user_blocks (blocker_id, blocked_id) values ('{E}','{A}')")

print("== grants and RLS")
check("RLS on subway_runs", val("select relrowsecurity from pg_class where oid = 'public.subway_runs'::regclass")[0] == "t")
check("client cannot read subway_runs", "permission denied" in run("select * from public.subway_runs", A)[1])
check("client cannot insert a run", "permission denied" in run(f"insert into public.subway_runs (user_id, mode, time_ms) values ('{A}','solo',1000)", A)[1])
for fn in ("public.subway_submit_open(uuid,text,uuid)", "public.subway_submit_record(uuid,text,uuid,integer,integer,boolean)",
           "public._subway_handle(public.game_sessions,text,uuid,jsonb)", "public._game_autostart(uuid)", "public._subway_rate(uuid)",
           "public._game_join(uuid,uuid,boolean,boolean)", "public._game_dispatch(public.game_sessions,text,uuid,jsonb)"):
    check(f"client cannot execute {fn}", val(f"select has_function_privilege('authenticated', '{fn}', 'execute')")[0] == "f")
    check(f"anon cannot execute {fn}", val(f"select has_function_privilege('anon', '{fn}', 'execute')")[0] == "f")
check("a signed-in client calling subway_submit_record is refused", "permission denied" in run(f"select public.subway_submit_record('{A}','solo',null,30000,1,true)", A)[1])
check("service role may submit", val("select has_function_privilege('service_role', 'public.subway_submit_record(uuid,text,uuid,integer,integer,boolean)', 'execute')")[0] == "t")
check("leaderboard: signed-in yes, anon no", val("select has_function_privilege('authenticated', 'public.subway_leaderboard(text,text,integer)', 'execute')")[0] == "t"
      and val("select has_function_privilege('anon', 'public.subway_leaderboard(text,text,integer)', 'execute')")[0] == "f")
for fn in ("subway_submit_open", "subway_submit_record", "subway_leaderboard", "_subway_handle", "_game_autostart", "can_use_subway_ghost"):
    check(f"{fn} is SECURITY DEFINER with an empty search_path",
          val(f"select prosecdef::text || ':' || array_to_string(proconfig, ',') from pg_proc where proname='{fn}'")[0] == 'true:search_path=""')

print("== room: the host picks the seats, the full room starts by itself")
check("8 seats refused", "invalid_player_count" in run("select public.game_create_room('subway','x','public',8)", A)[1])
check("1 seat refused", "invalid_player_count" in run("select public.game_create_room('subway','x','public',1,1)", A)[1])
R, e = val("select public.game_create_room('subway','Rail race','public',3)", A)
check("3-seat race room created", len(R) == 36, e)
s = state(R, A)
check("settings are empty, seats 2..3", s["room"]["settings"] == {} and s["room"]["max_players"] == 3 and s["room"]["min_players"] == 2, s["room"])
check("B joins: still waiting (2/3)", val(f"select public.game_join_room('{R}')", B)[0] == R and state(R, A)["room"]["status"] == "waiting")
check("a spectator seat does not exist for subway", "no_spectators" in run(f"select public.game_join_room('{R}', true)", D)[1])
check("C joins the last seat: race starts", val(f"select public.game_join_room('{R}')", C)[0] == R)
s = state(R, C)
check("room in progress, phase countdown", s["room"]["status"] == "in_progress" and s["session"]["phase"] == "countdown", s["session"])
v = s["session"]["view"]
check("view: start_at = deadline, 3 riders racing, cut 180 s", v["start_at"] == s["session"]["deadline"].replace(" ", "T") or v["start_at"][:19] == s["session"]["deadline"].replace(" ", "T")[:19]
      and len(v["runs"]) == 3 and all(r["status"] == "racing" for r in v["runs"]) and v["cut_ms"] == 180000, v)
check("countdown is about 6 s", 5 <= float(val(f"select extract(epoch from deadline - now()) from public.game_sessions where room_id='{R}' and status='in_progress'")[0]) <= 6.5)
check("a 4th rider is refused", "game_in_progress" in run(f"select public.game_join_room('{R}')", D)[1])
check("submission before the start: not_racing", "not_racing" in opened(A, R)[1])
r, e = act(R, A, {"type": "finish", "time_ms": 1000})
check("no client action can finish a race", r and r["ok"] is False and r["error"] == "invalid_action", r or e)
go(R)
s = state(R, A)
check("countdown over: phase race, deadline = start + 185 s", s["session"]["phase"] == "race"
      and 184 <= float(val(f"select extract(epoch from deadline - (state->>'start_at')::timestamptz) from public.game_sessions where room_id='{R}' and status='in_progress'")[0]) <= 186, s["session"])

print("== race: verified times only, no faster than the clock")
check("open for a racing rider", (opened(A, R)[0] or {}).get("ok") is True)
check("a stranger cannot submit to the race", "already_finished" in opened(D, R)[1] or "not_a_player" in opened(D, R)[1])
check("40 s after 0 s of racing: too_fast", "too_fast" in record(A, R, 40000)[1])
check("nothing recorded after a refused time", val("select count(*) from public.subway_runs")[0] == "0")
ride_for(R, 50)
r, e = record(A, R, 45210, attempts=3)
check("A finishes in 45.210 s (3 attempts)", r and r["ok"] and r["recorded"] and r["best"]["day"] == 45210, r or e)
s = state(R, A)
mine = [x for x in s["session"]["view"]["runs"] if x["user_id"] == A][0]
check("view shows A finished with time and attempts", mine["status"] == "finished" and mine["time_ms"] == 45210 and mine["attempts"] == 3, mine)
check("the others get one more minute: cut = elapsed + 60 s", 109000 <= s["session"]["view"]["cut_ms"] <= 111000, s["session"]["view"]["cut_ms"])
check("A cannot finish twice", "already_finished" in record(A, R, 44000)[1] and "already_finished" in opened(A, R)[1])
check("a time past the cut is refused", "too_slow" in record(B, R, 120000)[1])
r, e = act(R, C, {"type": "giveup"})
check("C gives up", r and r["ok"], r or e)
check("C cannot give up twice", act(R, C, {"type": "giveup"})[0]["error"] == "already_finished")
r, e = record(B, R, 47000)
check("B finishes: race over", r and r["ok"], r or e)
s = state(R, B)
res = {x["user_id"]: x for x in s["results"]}
check("room completed", s["room"]["status"] == "completed" and s["session"]["status"] == "completed", s["room"]["status"])
check("group ranking: A 1st (win, 300), B 2nd (200), C 3rd (0)", res[A]["rank"] == 1 and res[A]["outcome"] == "win" and res[A]["score"] == 300
      and res[B]["rank"] == 2 and res[B]["score"] == 200 and res[C]["rank"] == 3 and res[C]["score"] == 0, res)
places = {x["user_id"]: x for x in s["session"]["view"]["runs"]}
check("view: places 1, 2 and C dnf", places[A]["place"] == 1 and places[B]["place"] == 2 and places[C]["status"] == "dnf" and places[C]["place"] is None, places)
check("two race runs recorded, linked to the session", val("select count(*) from public.subway_runs where mode='race' and session_id is not null")[0] == "2")
check("events: countdown, go, finish, give up, results", val(f"select string_agg(type, ',' order by seq) from public.game_events e join public.game_sessions s on s.id = e.session_id where s.room_id = '{R}'")[0]
      == "SUBWAY_COUNTDOWN,SUBWAY_GO,SUBWAY_FINISH,SUBWAY_GIVE_UP,SUBWAY_RESULTS,GAME_COMPLETED")
check("submission after the end: not_in_progress", "not_in_progress" in opened(B, R)[1])

print("== time up, equal times, leaving")
R2, e = val("select public.game_create_room('subway','Pair','public',2)", D)
val(f"select public.game_join_room('{R2}')", F)
go(R2); state(R2, D)
run(f"update public.game_sessions set deadline = now() - interval '1 second' where room_id = '{R2}' and status = 'in_progress'")
s = state(R2, D)
res = {x["user_id"]: x for x in s["results"]}
check("time up: both out, equal (rank 1, draw, 0 points)", s["room"]["status"] == "completed" and res[D]["outcome"] == "draw" and res[F]["outcome"] == "draw"
      and res[D]["score"] == 0 and all(r["status"] == "dnf" for r in s["session"]["view"]["runs"]), s["results"])
R3, e = val("select public.game_create_room('subway','Tie','public',3)", D)
val(f"select public.game_join_room('{R3}')", F); val(f"select public.game_join_room('{R3}')", G)
go(R3); state(R3, D); ride_for(R3, 60)
record(D, R3, 50000); record(F, R3, 50000)
val(f"select public.game_leave_room('{R3}')", G)
s = state(R3, D)
res = {x["user_id"]: x for x in s["results"]}
check("equal times share the place (both 1st, draw, 300) and the rider who left loses", res[D]["rank"] == 1 and res[F]["rank"] == 1 and res[D]["outcome"] == "draw"
      and res[D]["score"] == 300 and res[G]["outcome"] == "loss" and res[G]["rank"] == 3, s["results"])
check("left rider shows as left", [r for r in s["session"]["view"]["runs"] if r["user_id"] == G][0]["status"] == "left")

print("== host may start early, other games do not start by themselves")
R4, e = val("select public.game_create_room('subway','Early','public',5)", A)
val(f"select public.game_join_room('{R4}')", B)
check("early start needs the others ready", "players_not_ready" in run(f"select public.game_start('{R4}')", A)[1])
val(f"select public.game_set_ready('{R4}', true)", B)
check("host starts 2/5 early: countdown", len(val(f"select public.game_start('{R4}')", A)[0]) == 36 and state(R4, A)["session"]["phase"] == "countdown")
T, e = val("select public.game_create_room('trivia','Quiz','public',2)", C)
val(f"select public.game_join_room('{T}')", D)
check("a full trivia room still waits for its host", state(T, C)["room"]["status"] == "waiting")

print("== ghost topic")
check("a racing rider may use the ghost topic", val(f"select public.can_use_subway_ghost('game:{R4}:ghost')", A)[0] == "t")
check("a stranger may not", val(f"select public.can_use_subway_ghost('game:{R4}:ghost')", C)[0] == "f")
check("not after the race (completed room)", val(f"select public.can_use_subway_ghost('game:{R}:ghost')", A)[0] == "f")
check("not the hint topic, not a malformed topic", val(f"select public.can_use_subway_ghost('game:{R4}')", A)[0] == "f"
      and val(f"select public.can_use_subway_ghost('game:{R4}:ghostx')", A)[0] == "f")
check("send and receive policies exist", val("select count(*) from pg_policies where tablename='messages' and policyname like 'subway_ghost_%'")[0] == "2")
check("RLS: a rider may insert on the ghost topic", "ERROR" not in run(f"select set_config('realtime.topic','game:{R4}:ghost',false); insert into realtime.messages (topic, extension) values ('game:{R4}:ghost','broadcast')", A)[1])
check("RLS: a stranger may not", "row-level security" in run(f"select set_config('realtime.topic','game:{R4}:ghost',false); insert into realtime.messages (topic, extension) values ('game:{R4}:ghost','broadcast')", C)[1])

print("== solo runs and leaderboards")
r, e = opened(B, None, "solo")
check("solo open", r and r["ok"], r or e)
r, e = record(B, None, 39100, mode="solo")
check("a won solo run is recorded", r and r["recorded"] and r["best"]["all"] == 39100, r or e)
r, e = record(C, None, 38800, won=False, mode="solo")
check("a solo run that lost to the ghost is not recorded", r and r["recorded"] is False and r["best"]["all"] is None, r or e)
record(C, None, 39000, mode="solo"); record(E, None, 38000, mode="solo"); record(B, None, 40000, mode="solo")
check("solo needs one attempt", "invalid_action" not in record(D, None, 39500, attempts=2, mode="solo")[1] and val(f"select count(*) from public.subway_runs where user_id='{D}' and mode='solo'")[0] == "0")
run(f"insert into public.subway_runs (user_id, mode, time_ms, won, created_at) values ('{D}', 'solo', 37000, true, now() - interval '400 days')")
run(f"insert into public.subway_runs (user_id, mode, time_ms, won, created_at) values ('{G}', 'solo', 38500, true, "
    "(date_trunc('day', now() at time zone 'Europe/Istanbul') at time zone 'Europe/Istanbul') - interval '1 minute')")
lb = js("select public.subway_leaderboard('solo','day')", A)[0]
check("day: best per user, fastest first, blocked user hidden", [x["user_id"] for x in lb["entries"]] == [C, B] and lb["entries"][1]["time_ms"] == 39100, lb)
check("day: starts at midnight Istanbul", lb["since"] is not None)
check("day: a run one minute before midnight Istanbul is yesterday", G not in [x["user_id"] for x in lb["entries"]])
lb_all = js("select public.subway_leaderboard('solo','all')", B)[0]
check("all time: the 400-day-old run is first, my row is marked", lb_all["entries"][0]["user_id"] == D and lb_all["me"]["time_ms"] == 39100
      and [x for x in lb_all["entries"] if x["user_id"] == B][0]["is_me"] is True, lb_all)
lb_year = js("select public.subway_leaderboard('solo','year')", B)[0]
check("year: no 400-day-old run", D not in [x["user_id"] for x in lb_year["entries"]])
lb_race = js("select public.subway_leaderboard('race','week')", C)[0]
got = [(x["user_id"], x["time_ms"], x["rank"]) for x in lb_race["entries"]]
check("race week: A 45.210, B 47.000, then D and F tied on 50.000 (both rank 3)", got[:2] == [(A, 45210, 1), (B, 47000, 2)]
      and sorted(got[2:]) == sorted([(D, 50000, 3), (F, 50000, 3)]), lb_race)
check("limit and my rank outside it", js("select public.subway_leaderboard('race','all',1)", B)[0]["me"]["rank"] == 2 and len(js("select public.subway_leaderboard('race','all',1)", B)[0]["entries"]) == 1)
check("bad period refused", "invalid_settings" in run("select public.subway_leaderboard('solo','month')", A)[1])
check("bad mode refused", "invalid_settings" in run("select public.subway_leaderboard('duo','day')", A)[1])
check("signed-out caller refused", "not_signed_in" in run("set role authenticated; select public.subway_leaderboard()")[1])
check("record: bad values refused", "invalid_action" in record(A, None, 10, mode="solo")[1] and "invalid_action" in svc(f"select public.subway_submit_record('{A}','duo',null,30000,1,true)")[1])

print("== rate limit")
errs = [opened(G, None, "solo")[1] for _ in range(31)]
check("30 submissions per 10 minutes, the 31st is refused", all("rate_limited" not in x for x in errs[:30]) and "rate_limited" in errs[30], errs[28:])

print("== rollback and re-apply")
o, e = run("", file=ROOT / "rollback" / DOWN)
check("rollback runs", "ERROR" not in e, e)
check("no subway objects left", val("select count(*) from pg_proc where proname like '%subway%' or proname = '_game_autostart'")[0] == "0"
      and val("select to_regclass('public.subway_runs') is null")[0] == "t" and val("select count(*) from public.games")[0] == "3")
check("other games untouched (trivia room still there, dispatch works)", state(T, C)["room"]["status"] == "waiting"
      and len(val(f"select public.game_start('{T}')", C)[0]) == 36 or "players_not_ready" in run(f"select public.game_start('{T}')", C)[1])
o, e = run("", file=ROOT / "rollback" / DOWN)
check("rollback is idempotent", "ERROR" not in e, e)
o, e = run("", file=ROOT / "migrations" / NEW)
check("re-apply", "ERROR" not in e and val("select count(*) from public.games")[0] == "4", e)

print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
