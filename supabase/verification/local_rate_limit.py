# Migration 20261101000000_rate_limit_lock.sql (+ rollback) against a LOCAL throwaway Postgres: the rate limiter must hold its limit
# when many requests of one user arrive at the same instant (real parallel connections, released together by pg_sleep_until).
# Setup: createdb -h /tmp -p 5544 -U postgres rl && python3 local_rate_limit.py rl
import pathlib, subprocess, sys, time, uuid

ROOT = pathlib.Path(__file__).resolve().parent.parent
DB = sys.argv[1] if len(sys.argv) > 1 else "rl"
PG = ["psql", "-h", "/tmp", "-p", "5544", "-U", "postgres", "-d", DB, "-At", "-v", "ON_ERROR_STOP=0"]
MIGS = ("20260101000000_create_profiles.sql", "20260210000000_phase2_auth_profiles.sql", "20260301000000_phase3_avatar_social.sql",
        "20260401000000_phase4_realtime_world.sql", "20260501000000_phase5_language_preference.sql", "20260601000000_chat_core.sql",
        "20260602000000_communities.sql", "20260603000000_chat_storage.sql", "20260701000000_avatar_creator_config.sql",
        "20260710000000_room_creator_avatars.sql", "20260801000000_events_phase6.sql",
        "20260901000000_games_phase7.sql", "20260901000001_games_content.sql", "20261001000000_games_venue_chat.sql")
NEW, DOWN = "20261101000000_rate_limit_lock.sql", "20261101000000_rate_limit_lock.down.sql"
passed = failed = 0


def run(sql="", file=None):
    p = subprocess.run(PG + (["-f", str(file)] if file else ["-c", sql]), capture_output=True, text=True)
    return [l for l in p.stdout.split("\n") if l], p.stderr.strip()


def val(sql):
    o, _ = run(sql)
    return o[-1] if o else ""


def check(name, cond, info=""):
    global passed, failed
    if cond:
        passed += 1; print("  PASS", name)
    else:
        failed += 1; print("  FAIL", name, str(info)[:300])


def burst(user, action, n, delay=3.0):
    """n connections, each in its own transaction, all calling _check_rate at the same instant. Returns how many were let through."""
    run(f"delete from public.rate_events where user_id = '{user}' and action = '{action}'")
    # one shared wall-clock instant for every connection
    target = val(f"select (clock_timestamp() + interval '{delay} seconds')::text")
    sql = f"begin; select set_config('request.jwt.claim.sub','{user}',true); select pg_sleep_until('{target}'::timestamptz); select public._check_rate('{action}'); commit;"
    ps = [subprocess.Popen(PG + ["-c", sql], stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True) for _ in range(n)]
    errs = [p.communicate()[1] for p in ps]
    refused = sum("rate_limited" in e for e in errs)
    through = int(val(f"select count(*) from public.rate_events where user_id = '{user}' and action = '{action}'"))
    return through, refused, errs


for f in ("verification/shim.sql", "verification/shim_realtime.sql", "verification/shim_chat.sql"):
    run(file=ROOT / f)
for m in MIGS:
    o, e = run(file=ROOT / "migrations" / m)
    assert "ERROR" not in e, (m, e)

U1, U2 = str(uuid.uuid4()), str(uuid.uuid4())
for n, i in (("u1", U1), ("u2", U2)):
    run(f"insert into auth.users(id,email,raw_user_meta_data) values('{i}','{n}@x.co','{{\"username\":\"rate_{n}x\",\"display_name\":\"R {n}\"}}')")
LIMIT = int(val("select max_count from public.chat_limits where action = 'game_action'"))
WINDOW = int(val("select window_seconds from public.chat_limits where action = 'game_action'"))
check("game_action is limited to 40 per 10 s (as in production)", (LIMIT, WINDOW) == (40, 10), (LIMIT, WINDOW))

print("== before the fix (the shipped function): measured, not asserted (a race can also happen to hold)")
ORIG = val("select md5(prosrc) from pg_proc where proname = '_check_rate'")
worst = 0
for i in range(5):
    through, refused, _ = burst(U1, "game_action", 90)
    worst = max(worst, through)
    print(f"   run {i + 1}: {through} let through of 90, {refused} refused (limit {LIMIT})")
print(f"   most let through before the fix: {worst}")

print("== apply the migration (twice: idempotent)")
for i in range(2):
    o, e = run(file=ROOT / "migrations" / NEW)
    check(f"{NEW} run {i + 1} has no error", "ERROR" not in e, e)
check("the function now takes an advisory lock per user and action", "pg_advisory_xact_lock" in val("select prosrc from pg_proc where proname = '_check_rate'").replace("\n", " ") or
      "advisory" in subprocess.run(PG + ["-c", "select prosrc from pg_proc where proname = '_check_rate'"], capture_output=True, text=True).stdout)
check("still SECURITY DEFINER with an empty search_path", val("select prosecdef::text || ':' || array_to_string(proconfig, ',') from pg_proc where proname = '_check_rate'") == 'true:search_path=""')
check("still not executable by anon or signed-in clients", val("select bool_or(has_function_privilege('anon', oid, 'execute') or has_function_privilege('authenticated', oid, 'execute')) from pg_proc where proname = '_check_rate'") == "f")

print("== exact limit under simultaneous requests (90 connections at the same instant, 5 rounds)")
exact = True
for i in range(5):
    through, refused, errs = burst(U1, "game_action", 90)
    print(f"   run {i + 1}: {through} let through, {refused} refused")
    exact &= through == LIMIT and refused == 90 - LIMIT
    other = [e for e in errs if e and "rate_limited" not in e]
    if other: print("   unexpected:", other[0][:200]); exact = False
check(f"every round lets exactly {LIMIT} through and refuses the rest, without any other error (no deadlock)", exact)

print("== sequential behaviour is unchanged")
run(f"delete from public.rate_events where user_id = '{U2}'")
ok = 0
for i in range(LIMIT + 3):
    o, e = run(f"begin; select set_config('request.jwt.claim.sub','{U2}',true); select public._check_rate('game_action'); commit;")
    ok += "rate_limited" not in e
check("one after another: the first 40 pass, the next 3 are refused", ok == LIMIT, ok)
check("a different action of the same user is counted separately", "rate_limited" not in run(f"begin; select set_config('request.jwt.claim.sub','{U2}',true); select public._check_rate('game_join'); commit;")[1])
o, e = run("select public._check_rate('game_action')")
check("not signed in: not_signed_in", "not_signed_in" in e, e)
o, e = run(f"begin; select set_config('request.jwt.claim.sub','{U2}',true); select public._check_rate('no_such_action'); commit;")
check("an action without a limit row passes (unchanged)", "ERROR" not in e, e)

print("== users and actions do not wait for each other")
through2, _, _ = burst(U2, "game_action", 90)
check("a second user gets the same exact limit", through2 == LIMIT, through2)

print("== rollback and re-apply")
o, e = run(file=ROOT / "rollback" / DOWN)
check("rollback runs without error", "ERROR" not in e, e)
check("rollback restores the shipped function body exactly", val("select md5(prosrc) from pg_proc where proname = '_check_rate'") == ORIG)
o, e = run(file=ROOT / "migrations" / NEW)
check("re-apply after rollback has no error", "ERROR" not in e, e)

print(f"\nLOCAL RATE LIMIT RESULT: {passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
