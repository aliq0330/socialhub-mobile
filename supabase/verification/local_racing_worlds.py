# SocialHub Racing, three more circuits: migration 20270202000000_racing_worlds.sql (+ rollback) against a LOCAL throwaway Postgres 16 with
# every earlier migration applied first. Not for production. Refusals must come from the DATABASE.
# Setup: createdb -h /tmp -p 5544 -U postgres -T template0 -E UTF8 --locale=C.UTF-8 rw && python3 local_racing_worlds.py rw
import json, pathlib, subprocess, sys, uuid

ROOT = pathlib.Path(__file__).resolve().parent.parent
DB = sys.argv[1] if len(sys.argv) > 1 else "rw"
PG = ["psql", "-h", "/tmp", "-p", "5544", "-U", "postgres", "-d", DB, "-At", "-v", "ON_ERROR_STOP=0"]
NEW, DOWN = "20270202000000_racing_worlds.sql", "20270202000000_racing_worlds.down.sql"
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
        out = out[2:] if len(out) > 1 and out[0] == "SET" and user else out[1:]
    return (out[-1] if out else ""), p.stderr.strip()


def js(sql, user=None, role=None):
    v, err = run(sql, user, role=role)
    try:
        return (json.loads(v) if v else None), err
    except json.JSONDecodeError:
        return None, err or v


def check(name, cond, info=""):
    global passed, failed
    passed, failed = passed + bool(cond), failed + (not cond)
    print("  PASS" if cond else "  FAIL", name, "" if cond else str(info)[:600])


def apply(f, folder="migrations"):
    return run("", file=ROOT / folder / f)[1]


for f in ("shim.sql", "shim_realtime.sql", "shim_chat.sql"):
    apply(f, "verification")
run("do $$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if; end $$;"
    "grant usage on schema public to service_role")
for m in sorted(p.name for p in (ROOT / "migrations").glob("*.sql")):
    if m < NEW:
        e = apply(m)
        assert "ERROR" not in e, (m, e)

IDS = {n: str(uuid.uuid4()) for n in "ab"}
for n, i in IDS.items():
    run(f"insert into auth.users(id,email,raw_user_meta_data) values('{i}','{n}@x.co','{{\"username\":\"driver_{n}x\",\"display_name\":\"Driver {n}\"}}')")
A, B = IDS["a"], IDS["b"]
OLD, FRESH = ("city_night", "coastal_highway", "mountain_pass"), ("neo_city", "canyon_rise", "desert_mirage")
OTHERS = "select md5(string_agg(gid || public._game_settings(gid, '{}')::text, ',' order by gid)) from unnest(array['trivia','word_chain','memory','subway','racing','chess','okey','king']) gid where exists (select 1 from public.games g where g.id = gid)"
settings = lambda t: js(f"select public._game_settings('racing', jsonb_build_object('track', '{t}'))")
drive = lambda u, t, ms: run(f"insert into public.racing_runs (user_id, track_id, laps, mode, vehicle_id, time_ms, best_lap_ms, drift_score) values ('{u}', '{t}', 3, 'classic', 'aurora_gt', {ms}, {ms // 3}, 0)")[1]
board = lambda u, t: js(f"select public.racing_leaderboard('{t}', 3, 'classic', 'all', 50)", u)
BODIES = "select md5(string_agg(p.prosrc, '|' order by p.proname)) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname in ('_game_settings', 'racing_leaderboard')"
GRANTS = "select has_function_privilege('authenticated', 'public.racing_leaderboard(text,integer,text,text,integer)', 'execute')::text || has_function_privilege('anon', 'public.racing_leaderboard(text,integer,text,text,integer)', 'execute')::text || has_function_privilege('authenticated', 'public._game_settings(text,jsonb)', 'execute')::text"
before, bodies, grants = run(OTHERS)[0], run(BODIES)[0], run(GRANTS)[0]

print("== before")
for t in FRESH:
    check(f"{t} refused as a setting and as a run", "invalid_settings" in settings(t)[1] and "racing_runs_track_id_check" in drive(A, t, 90000))

print("== apply (twice: idempotent)")
for i in range(2):
    e = apply(NEW)
    check(f"run {i + 1} has no error", "ERROR" not in e, e)
check("the defaults of every game are the same", run(OTHERS)[0] == before)
check("who may call them is the same (clients: only the leaderboard, not without a session)", run(GRANTS)[0] == grants == "truefalsefalse", grants)
for k, t in enumerate(OLD + FRESH):
    v, e = settings(t)
    check(f"{t} is a setting", v == {"track": t, "laps": 3, "mode": "classic", "nitro": True}, v or e)
    check(f"{t}: a verified run is kept", drive(A, t, 90000 + k) == "" and drive(B, t, 80000 + k) == "")
    b, e = board(A, t)
    check(f"{t} has its own leaderboard", b and b["track"] == t and [(x["user_id"], x["time_ms"]) for x in b["entries"]] == [(B, 80000 + k), (A, 90000 + k)], b or e)
for t in ("moon", "", "neo_city ", "NEO_CITY"):
    check(f"'{t}' refused everywhere", "invalid_settings" in settings(t)[1] and "racing_runs_track_id_check" in drive(A, t, 90000) and "invalid_settings" in board(A, t)[1])
check("a client still cannot write a run", "permission denied" in run(f"insert into public.racing_runs (user_id, track_id, laps, mode, vehicle_id, time_ms, best_lap_ms) values ('{A}','neo_city',1,'classic','aurora_gt',9000,9000)", A)[1])
room, e = js("select public.game_create_room('racing', 'Neon', 'public', 3, 2, '{\"track\": \"neo_city\"}'::jsonb, null)", A)
rooms = run("select settings->>'track' from public.game_rooms where game_id = 'racing'")[0]
check("a room on a new circuit", rooms == "neo_city", e or rooms)

print("== rollback")
for i in range(2):
    e = apply(DOWN, "rollback")
    check(f"rolls back ({i + 1})", "ERROR" not in e, e)
check("the functions of before are back, word for word", run(BODIES)[0] == bodies)
check("new circuits refused again", all("invalid_settings" in settings(t)[1] and "racing_runs_track_id_check" in drive(A, t, 90000) for t in FRESH))
check("only the runs of the old circuits are left", run("select count(*) || ':' || count(distinct track_id) from public.racing_runs")[0] == "6:3")
check("the waiting room went back to City Night", run("select settings->>'track' from public.game_rooms where game_id = 'racing'")[0] == "city_night")
e = apply(NEW)
check("applies again", "ERROR" not in e, e)

print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
