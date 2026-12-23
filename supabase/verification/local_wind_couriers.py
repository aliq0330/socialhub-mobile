# Rüzgâr Kuryeleri: migration 20270125000000_wind_couriers.sql (+ rollback) against a LOCAL throwaway Postgres 16 with every earlier migration applied
# first. Not for production. Refusals must come from the DATABASE. The replay of a tape is tested in
# src/features/games/games/subway/engine/__tests__/verifier.test.ts; here the service role stands in for the Edge Function.
# Setup: createdb -h /tmp -p 5544 -U postgres -T template0 -E UTF8 --locale=C.UTF-8 wc && python3 local_wind_couriers.py wc
import json, pathlib, subprocess, sys, uuid

ROOT = pathlib.Path(__file__).resolve().parent.parent
DB = sys.argv[1] if len(sys.argv) > 1 else "wc"
PG = ["psql", "-h", "/tmp", "-p", "5544", "-U", "postgres", "-d", DB, "-At", "-v", "ON_ERROR_STOP=0"]
NEW, DOWN = "20270125000000_wind_couriers.sql", "20270125000000_wind_couriers.down.sql"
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

IDS = {n: str(uuid.uuid4()) for n in "abcde"}
for n, i in IDS.items():
    run(f"insert into auth.users(id,email,raw_user_meta_data) values('{i}','{n}@x.co','{{\"username\":\"rider_{n}x\",\"display_name\":\"Rider {n}\"}}')")
A, B, C, D, E = (IDS[n] for n in "abcde")
run(f"insert into public.subway_runs (user_id, mode, time_ms, attempts, won) values ('{A}', 'solo', 39000, 1, true)")
OTHERS = "select md5(string_agg(gid || public._game_settings(gid, '{}')::text, ',' order by gid)) from unnest(array['trivia','word_chain','memory','racing','chess','okey','king']) gid where exists (select 1 from public.games g where g.id = gid)"
before = run(OTHERS)

print("== apply")
for n in ("applies on top of every earlier migration", "applies a second time"):
    e = apply(NEW)
    check(n, "ERROR" not in e, e)
check("the settings of the other games are as before", run(OTHERS) == before and before[0], before)
check("a run of the old line stays in its table", run("select count(*) from public.subway_runs where course is null")[0] == "1")

svc = lambda sql: js(sql, role="service_role")
quote = lambda room: "null" if room is None else f"'{room}'"
opened = lambda u, room=None, mode="race": svc(f"select public.subway_submit_open('{u}', '{mode}', {quote(room)})")
def record(u, room, ms, course, level, seed, mode="race", won=False, attempts=1):
    return svc(f"select public.subway_submit_record('{u}', '{mode}', {quote(room)}, {ms}, {attempts}, {str(won).lower()}, '{course}', '{level}', {seed})")
solo = lambda u, ms, course="reef", level="easy", seed=5, won=False: record(u, None, ms, course, level, seed, "solo", won)
def board(u, mode="solo", period="day", course="reef", level="easy"):
    return js(f"select public.subway_leaderboard('{mode}', '{period}', 50, '{course}', '{level}')", u)
state = lambda room, u: js(f"select public.game_state('{room}')", u)[0]
RUN9 = "public.subway_submit_record(uuid,text,uuid,integer,integer,boolean,text,text,integer)"

print("== grants")
for fn in ("public.subway_submit_open(uuid,text,uuid)", RUN9, "public._subway_view(public.game_sessions,uuid)", "public._subway_bests(uuid,text,text,text)", "public._game_settings(text,jsonb)"):
    for role in ("authenticated", "anon"):
        check(f"{role} cannot execute {fn}", run(f"select has_function_privilege('{role}', '{fn}', 'execute')")[0] == "f")
    check(f"{fn}: definer, empty search_path", run(f"select prosecdef and proconfig = array['search_path=\"\"'] from pg_proc where oid = '{fn}'::regprocedure")[0] == "t")
check("the service role may submit", run(f"select has_function_privilege('service_role', '{RUN9}', 'execute')")[0] == "t")
LIST = "public.subway_leaderboard(text,text,integer,text,text)"
check("leaderboard: signed in yes, anon no", run(f"select has_function_privilege('authenticated','{LIST}','execute') and not has_function_privilege('anon','{LIST}','execute')")[0] == "t")
check("the submission without a course is gone", run("select to_regprocedure('public.subway_submit_record(uuid,text,uuid,integer,integer,boolean)') is null")[0] == "t")
check("RLS on the runs, no table grants", run("select relrowsecurity and not has_table_privilege('authenticated','public.subway_runs','select') from pg_class where oid = 'public.subway_runs'::regclass")[0] == "t")

print("== the room's course and level")
settings = lambda v: js(f"select public._game_settings('subway', '{json.dumps(v)}')")
check("defaults: canyon, easy", settings({})[0] == {"course": "canyon", "difficulty": "easy"}, settings({}))
check("every course and level", all(settings({"course": c, "difficulty": l})[0] == {"course": c, "difficulty": l} for c in ("reef", "canyon", "bosphorus", "glacier", "volcano") for l in ("easy", "medium", "hard")))
check("nothing else is kept", settings({"course": "reef", "seed": 1})[0] == {"course": "reef", "difficulty": "easy"})
check("unknown course refused", "invalid_settings" in settings({"course": "moon"})[1])
check("unknown level refused", "invalid_settings" in settings({"difficulty": "expert"})[1])

print("== a race")
def race(settings, *others):
    room, err = run(f"select public.game_create_room('subway','race','public',{1 + len(others)}, 2, '{json.dumps(settings)}')", A)
    if len(room) != 36:
        room, err = run(f"select public.game_create_room(p_game_id => 'subway', p_title => 'race', p_visibility => 'public', p_max => {1 + len(others)}, p_settings => '{json.dumps(settings)}')", A)
    for u in others:
        run(f"select public.game_join_room('{room}')", u)
    return room, err
R, e = race({"course": "glacier", "difficulty": "hard"}, B, C)
s = state(R, A)
check("three riders: the race begins", s and s["room"]["status"] == "in_progress" and s["session"]["phase"] == "countdown", e or s)
v = s["session"]["view"]
check("the view tells the course, the level and a seed", v["course"] == "glacier" and v["level"] == "hard" and 1 <= v["seed"] <= 2147483647, v)
check("every rider sees the same obstacles", all(state(R, u)["session"]["view"]["seed"] == v["seed"] for u in (B, C)))
run(f"update public.game_sessions set deadline = now() - interval '1 second' where room_id = '{R}' and status = 'in_progress'")
state(R, A)
run(f"update public.game_sessions set state = jsonb_set(state, '{{start_at}}', to_jsonb(now() - interval '80 seconds')) where room_id = '{R}' and status = 'in_progress'")
o, e = opened(A, R)
check("the verifier gets the setup from the room", o and (o["course"], o["level"], o["seed"]) == ("glacier", "hard", v["seed"]), o or e)
check("a run of another course is refused", "invalid_action" in record(A, R, 70000, "reef", "hard", v["seed"])[1])
check("a run of another level is refused", "invalid_action" in record(A, R, 70000, "glacier", "easy", v["seed"])[1])
check("a run of other obstacles is refused", "invalid_action" in record(A, R, 70000, "glacier", "hard", v["seed"] % 1000 + 1)[1])
check("a stranger is refused", "not_a_player" in record(D, R, 70000, "glacier", "hard", v["seed"])[1])
check("a time that has not gone by yet is refused", "too_fast" in record(A, R, 95000, "glacier", "hard", v["seed"])[1])
r, e = record(A, R, 70123, "glacier", "hard", v["seed"], attempts=4)
check("the right run counts", r and r["recorded"] and r["best"]["day"] == 70123, r or e)
check("only once", "already_finished" in record(A, R, 70000, "glacier", "hard", v["seed"])[1])
record(B, R, 72000, "glacier", "hard", v["seed"])
run(f"select public.game_act('{R}', '{uuid.uuid4()}', '{{\"type\":\"giveup\"}}'::jsonb)", C)
s = state(R, A)
check("the race ends with its ranking", s["room"]["status"] == "completed" and {x["user_id"]: x["place"] for x in s["session"]["view"]["runs"]} == {A: 1, B: 2, C: None}, s["session"]["view"])
R2, _ = race({"course": "glacier", "difficulty": "hard"}, B)
R3, _ = race({}, B)
seeds = {v["seed"], state(R2, A)["session"]["view"]["seed"], state(R3, A)["session"]["view"]["seed"]}
check("another race, other obstacles", len(seeds) == 3, seeds)
check("a room without settings rides the canyon, easy", (lambda x: (x["course"], x["level"]))(state(R3, A)["session"]["view"]) == ("canyon", "easy"))

print("== alone, and the leaderboards")
r, e = solo(D, 61000)
check("a run that lost to the rival counts too", r and r["recorded"] and r["best"]["all"] == 61000, r or e)
solo(D, 58000, won=True); solo(D, 64000); solo(E, 59500)
solo(E, 90000, "volcano", "hard")
b = board(D)[0]
check("best per rider, fastest first", [(x["user_id"], x["time_ms"]) for x in b["entries"]] == [(D, 58000), (E, 59500)] and b["me"]["rank"] == 1, b)
check("the list says which course and level", (b["course"], b["level"]) == ("reef", "easy"))
check("another course has its own list", [x["time_ms"] for x in board(D, course="volcano", level="hard")[0]["entries"]] == [90000])
check("another level is empty", board(D, level="hard")[0]["entries"] == [])
check("races have their own list", [x["time_ms"] for x in board(A, "race", course="glacier", level="hard")[0]["entries"]] == [70123, 72000])
check("the old line's time is in no list", all(x["user_id"] != A for c in ("reef", "canyon") for x in board(A, course=c)[0]["entries"]))
old, e = js("select public.subway_leaderboard('solo', 'all', 50)", A)
check("an older app still gets a list", old is not None and old["course"] == "canyon", e)
for name, args in (("course", ("reef' || 'x", "easy")), ("level", ("reef", "expert"))):
    check(f"unknown {name} refused", "invalid_settings" in js(f"select public.subway_leaderboard('solo', 'day', 50, '{args[0].split(chr(39))[0] + ('x' if name == 'course' else '')}', '{args[1]}')", A)[1])
check("a blocked person is left out", (run(f"insert into public.user_blocks (blocker_id, blocked_id) values ('{E}','{D}')"), [x["user_id"] for x in board(D)[0]["entries"]])[1] == [D])
for name, args in (("course", (D, 60000, "moon", "easy", 5)), ("level", (D, 60000, "reef", "expert", 5)), ("seed", (D, 60000, "reef", "easy", 0)), ("time", (D, 10, "reef", "easy", 5))):
    check(f"a run with a wrong {name} is refused", "invalid_action" in solo(*args)[1])

print("== rollback")
e = apply(DOWN, "rollback")
check("rolls back", "ERROR" not in e, e)
check("the function of before is back", run("select to_regprocedure('public.subway_submit_record(uuid,text,uuid,integer,integer,boolean)') is not null and to_regprocedure('public.subway_leaderboard(text,text,integer)') is not null")[0] == "t")
check("the settings of the other games are still the same", run(OTHERS) == before)
check("only the runs of before are left", run("select count(*) from public.subway_runs")[0] == "1")
check("the columns are gone", run("select count(*) from information_schema.columns where table_name = 'subway_runs' and column_name in ('course','level','seed')")[0] == "0")
e = apply(NEW)
check("applies again", "ERROR" not in e, e)

print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
