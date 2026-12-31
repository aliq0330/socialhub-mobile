# Cheating at the arena games: 20270315000000_anti_cheat.sql (+ rollback) against a LOCAL throwaway Postgres 16. Not for production.
# Setup: createdb -h /tmp -p 5544 -U postgres -T template0 -E UTF8 --locale=C.UTF-8 ac && python3 local_anti_cheat.py ac
import json, pathlib, subprocess, sys, uuid

ROOT = pathlib.Path(__file__).resolve().parent.parent
DB = sys.argv[1] if len(sys.argv) > 1 else "ac"
PG = ["psql", "-X", "-q", "-h", "/tmp", "-p", "5544", "-U", "postgres", "-d", DB, "-At", "-v", "ON_ERROR_STOP=0"]
NAME = "20270315000000_anti_cheat"
passed = failed = 0


def run(sql="", user=None, files=(), role="authenticated"):
    pre = f"set role {role}; select set_config('request.jwt.claim.sub','{user}',false);" if user else ""
    p = subprocess.run(PG + ([a for f in files for a in ("-f", str(f))] if files else ["-c", pre + sql]), capture_output=True, text=True)
    out = [l for l in p.stdout.split("\n") if l != ""][1 if user else 0:]
    return (out[-1] if out else ""), p.stderr.strip()


def do(sql, user=None):
    out, e = run(sql, user)
    assert "ERROR" not in e, (sql, e)
    return out


def check(name, cond, info=""):
    global passed, failed
    passed, failed = passed + bool(cond), failed + (not cond)
    print("  PASS" if cond else "  FAIL", name, "" if cond else str(info)[:600])


run("do $$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if; end $$; grant usage on schema public to service_role")
run(files=[ROOT / "verification" / f"{f}.sql" for f in ("shim", "shim_realtime", "shim_chat", "shim_net")])
run("alter table storage.objects add column if not exists created_at timestamptz default now(); alter table auth.users add column if not exists last_sign_in_at timestamptz")
_, err = run(files=[p for p in sorted((ROOT / "migrations").glob("*.sql")) if p.stem <= NAME])
assert "ERROR" not in err, [l for l in err.split("\n") if "ERROR" in l][:3]


def user(n):
    i = str(uuid.uuid4())
    do(f"insert into auth.users (id, email, raw_user_meta_data) values ('{i}', '{n}@t.local', '{{\"username\": \"{n}_x\", \"display_name\": \"{n}\"}}')")
    return i


def match(people, engine, winners=None, game="dodgeball", left=(), minutes=5):
    """A match of the arena that lasted some minutes and ends as the referee says."""
    room = do(f"insert into public.game_rooms (code, host_id, game_id, name, status, visibility, min_players, max_players) values (translate(upper(substr(md5(random()::text), 1, 6)), '0123456789', 'GHJKMNPQRS'), '{people[0]}', '{game}', 'T', 'in_progress', 'public', 2, 8) returning id")
    for p in people:
        do(f"insert into public.game_room_participants (room_id, user_id, role, status) values ('{room}', '{p}', 'player', '{'left' if p in left else 'joined'}')")
    state = {"engine": {"begun": 1, "tries": 0, "result": None, "how": "played", **engine}, "scores": {p: 0 if p in left else 10 - i for i, p in enumerate(people)}, "views": {}}
    if winners is not None:
        state["winners"] = winners
    arr = ",".join(people)
    s = do(f"insert into public.game_sessions (room_id, game_id, players, state, status, phase, started_at) values ('{room}', '{game}', '{{{arr}}}', '{json.dumps(state)}', 'in_progress', 'play', now() - interval '{minutes} minutes') returning id")
    do(f"select public._game_finish('{s}')")
    return room, s


paid = lambda s, p: int(do(f"select coalesce(sum(coins), 0) from public.reward_events where session_id = '{s}' and user_id = '{p}'"))
A, B, C, D = (user(n) for n in "abcd")

_, s = match([A, B, C], {"result": {"over": True, "score": [10, 9, 8], "won": 0}})
check("an ordinary match pays everybody who played", paid(s, A) > paid(s, B) > 0 and paid(s, C) > 0, [paid(s, p) for p in (A, B, C)])
_, s = match([A, B, C], {"result": {"over": True, "score": [10, 9, 8], "won": 1, "idle": [0, 2]}})
check("who was not there is paid nothing, who was gets theirs", paid(s, A) == 0 and paid(s, C) == 0 and paid(s, B) > 0, [paid(s, p) for p in (A, B, C)])
_, s = match([A, B], {"result": None, "how": "lost"})
check("a match nobody played pays nobody", paid(s, A) == 0 and paid(s, B) == 0)

room, s = match([A, B], {"result": {"over": True}})
signs = [{"user": A, "kind": "refused", "n": 3}, {"user": C, "kind": "refused", "n": 3}, {"user": B, "kind": "nonsense", "n": 1}, {"user": B, "kind": "absent", "n": "x"}, "x", None]
call = f"select public.arena_signals('{room}', '{s}', '{json.dumps(signs)}')"
for who in (A, None):
    _, e = run(call, who) if who else run("set role anon; " + call)
    check(f"a phone ({'signed in' if who else 'signed out'}) cannot report signs", "permission denied" in e, e)
check("only a player of this match and a known sign are written", do(call) == "1", do(call))
rows = json.loads(do(f"select jsonb_agg(jsonb_build_object('u', user_id, 's', severity, 'd', detail)) from public.security_events where resource_id = '{s}'"))
check("... once, however often it is told", len(rows) == 1 and rows[0]["u"] == A and rows[0]["d"] == {"sign": "refused", "count": 3, "game_id": "dodgeball"}, rows)
check("another room does not fit", do(f"select public.arena_signals('{uuid.uuid4()}', '{s}', '{json.dumps(signs)}')") == "0")

for _ in range(6):
    match([C, D], {"result": {"over": True}, "how": "left"}, left=[D])
for _ in range(5):
    match([A, D], {"result": {"over": True}, "how": "left"}, left=[D])
do("select public._security_scan(true)")
given = json.loads(do("select coalesce(jsonb_agg(jsonb_build_object('u', user_id, 'by', detail->>'by', 'n', (detail->>'count')::int)), '[]') from public.security_events where detail->>'sign' = 'given_away'"))
check("six wins in a day because the same one left are shown, five are not", given == [{"u": C, "by": D, "n": 6}], given)
check("nobody is punished", do("select count(*) from public.user_restrictions") == "0")
do(f"insert into public.platform_staff (user_id, role) values ('{B}', 'admin') on conflict do nothing")
listed = json.loads(do("select public.admin_list_security_events('open')", B))
check("the staff panel lists them", "game_cheating" in json.dumps(listed), str(listed)[:300])
check("... for staff only", "forbidden" in do("select public.admin_list_security_events('open')", A))

_, e = run(files=[ROOT / "rollback" / f"{NAME}.down.sql"])
check("the rollback runs", "ERROR" not in e, e)
check("... and takes everything back", do("select count(*) from pg_proc where proname in ('arena_signals', '_security_scan_games')") == "0" and do("select count(*) from public.security_events where kind = 'game_cheating'") == "0")
do("select public._security_scan(true)")
_, s = match([A, B], {"result": None, "how": "lost"})
check("... the older rules hold again", paid(s, A) > 0)
_, e = run(files=[ROOT / "migrations" / f"{NAME}.sql"])
check("it can be applied again", "ERROR" not in e, e)
print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
