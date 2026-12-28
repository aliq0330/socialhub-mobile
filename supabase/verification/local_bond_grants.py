# Given bond points: migration 20270226000000 (+ rollback) against a LOCAL throwaway Postgres 16. Not for production.
# Setup: createdb -h /tmp -p 5544 -U postgres -T template0 -E UTF8 --locale=C.UTF-8 bg && python3 local_bond_grants.py bg
import json, pathlib, subprocess, sys, uuid

ROOT = pathlib.Path(__file__).resolve().parent.parent
DB = sys.argv[1] if len(sys.argv) > 1 else "bg"
PG = ["psql", "-h", "/tmp", "-p", "5544", "-U", "postgres", "-d", DB, "-At", "-v", "ON_ERROR_STOP=0"]
NEW = "20270226000000_bond_grants.sql"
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
        out = out[2:] if len(out) > 1 and out[0] == "SET" else out[1:]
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

U = {n: str(uuid.uuid4()) for n in ("ali", "bora", "cem", "dila")}
for n, i in U.items():
    run(f"insert into auth.users (id, email, raw_user_meta_data) values ('{i}', '{n}@t.local', '{{\"username\": \"{n}_x\", \"display_name\": \"{n.title()}\"}}')")
ali, bora, cem, dila = (U[n] for n in ("ali", "bora", "cem", "dila"))
run(f"insert into public.friendships (requester_id, addressee_id, status, responded_at) values ('{bora}','{ali}','accepted',now()), ('{cem}','{ali}','accepted',now())")


games = json.loads(run("select json_agg(id order by id) from public.games")[0])[:3]


def scalar(sql):
    return run(sql)[0]


def played(results, game=None, at="now()", left=()):
    """One finished match as _game_finish writes it: {user: (rank, outcome)}."""
    game = game or games[0]
    room, sid = str(uuid.uuid4()), str(uuid.uuid4())
    ids = ",".join(f"'{u}'" for u in results)
    code = "".join("ABCDEFGHJKLMNPQR"[int(c, 16)] for c in room[:6])
    rows = ",".join(f"('{sid}', '{u}', '{game}', '{room}', {100 - r}, {r}, '{o}', {at}, '{json.dumps({'left': u in left})}')" for u, (r, o) in results.items())
    e = run(f"insert into public.game_rooms (id, game_id, host_id, name, code, min_players, max_players) values ('{room}', '{game}', '{ali}', 'Oda', '{code}', 1, 4);"
            f"insert into public.game_sessions (id, room_id, game_id, status, players, completed_at) values ('{sid}', '{room}', '{game}', 'completed', array[{ids}]::uuid[], now());"
            f"insert into public.game_results (session_id, user_id, game_id, room_id, score, rank, outcome, created_at, metadata) values {rows}")[1]
    assert e == "", e
    return sid


W, L, D = (1, "win"), (2, "loss"), (1, "draw")
summary = lambda who, other: js(f"select public.together_summary('{other}')", who)
matches = lambda who, other, extra="": js(f"select public.together_matches('{other}'{extra})", who)
after = lambda who, sid: js(f"select public.together_after('{sid}')", who)[0]

low, high = sorted((ali, bora))
sid = played({ali: W, bora: L})
print("== apply")
for _ in range(2):
    e = apply(NEW)
    check("applies", "ERROR" not in e, e)
check("nothing given: as before", summary(ali, bora)[0]["points"] == 15)
run(f"insert into public.bond_grants (user_low, user_high, points) values ('{low}', '{high}', 985)")
check("the summary adds it, for both", summary(ali, bora)[0]["points"] == 1000 and summary(bora, ali)[0]["points"] == 1000)
check("so does the line after a match, not what the match gave", after(ali, sid)[0]["points"] == 1000 and after(ali, sid)[0]["gained"] == 15)
check("so does the total weddings ask for", scalar(f"select public._bond_total('{bora}', '{ali}')") == "1000")
check("another pair gets nothing", summary(ali, cem)[0]["points"] == 0)
check("the points of a match are unchanged", matches(ali, bora)[0][0]["points"] == 15)
check("people cannot read or write it", "permission denied" in run("select * from public.bond_grants", ali)[1] and "permission denied" in run(f"insert into public.bond_grants values ('{low}', '{high}', 5)", ali)[1])
check("the helper is closed to people", "permission denied" in run(f"select public._bond_granted('{ali}', '{bora}')", ali)[1])
print("== rollback")
e = apply(NEW.replace(".sql", ".down.sql"), "rollback")
check("rolls back", "ERROR" not in e, e)
check("points from matches stay", summary(ali, bora)[0]["points"] == 15 and scalar("select to_regclass('public.bond_grants') is null") == "t")
check("applies again", "ERROR" not in apply(NEW))
print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
