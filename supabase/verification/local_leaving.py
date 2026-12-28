# Who pays and who manages when somebody leaves a building: migration 20270224000000_leaving.sql (+ rollback) against a LOCAL throwaway Postgres 16 with every earlier migration applied first.
# Not for production. Users act through their own JWT claim; refusals must come from the DATABASE.
# Setup: createdb -h /tmp -p 5544 -U postgres -T template0 -E UTF8 --locale=C.UTF-8 le && python3 local_leaving.py le
import json, pathlib, subprocess, sys, uuid
from concurrent.futures import ThreadPoolExecutor

ROOT = pathlib.Path(__file__).resolve().parent.parent
DB = sys.argv[1] if len(sys.argv) > 1 else "le"
PG = ["psql", "-h", "/tmp", "-p", "5544", "-U", "postgres", "-d", DB, "-At", "-v", "ON_ERROR_STOP=0"]
NEW, DOWN = "20270224000000_leaving.sql", "20270224000000_leaving.down.sql"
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

BEFORE = run("select md5(string_agg(oid::regprocedure::text || md5(prosrc) || coalesce(proacl::text, ''), '|' order by oid::regprocedure::text)) from pg_proc where pronamespace = 'public'::regnamespace")[0]
print("== apply")
for n in ("applies on top of every earlier migration", "applies a second time"):
    e = apply(NEW)
    check(n, "ERROR" not in e, e)

run("update public.chat_limits set max_count = 100000")
made = 0


def person(name=None):
    global made
    made += 1
    i = str(uuid.uuid4())
    run(f"insert into auth.users(id,email,raw_user_meta_data) values('{i}','m{made}@x.co','{{\"username\":\"mover_{made}\",\"display_name\":\"{name or f'Mover {made}'}\"}}')")
    return i


friend = lambda x, y: run(f"insert into public.friendships(requester_id, addressee_id, status) values ('{x}','{y}','accepted') on conflict do nothing")
PLAN = json.dumps(dict(v=1, plot=dict(w=20, d=20, f=dict(s="grass", c="#ffffff")), base=0.2, levels=[2.8], walls=[], rooms=[], areas=[], stairs=[], roofs=[], openings=[], items=[]))
q = lambda v: "null" if v is None else repr(v) if isinstance(v, (int, str)) and not isinstance(v, bool) else str(v).lower()
world = lambda u: js("select public.land_map()", u)[0]
take = lambda u, a, no, cost: js(f"select public.land_take('{a}', {no}, '{uuid.uuid4()}', {cost})", u)
coins = lambda u: int(run(f"select coalesce((select balance from public.wallets where user_id = '{u}'), 0)")[0])
give = lambda u, n: run(f"select public._economy_ensure_user('{u}'); select public._wallet_apply('{u}', {n}, 'admin_adjustment', null, 'test:{uuid.uuid4()}')")
told = lambda u, typ: int(run(f"select count(*) from public.notification_events where user_id = '{u}' and type = '{typ}'")[0])
call = lambda f, u, *a: run(f"select public.{f}({', '.join(q(x) for x in a)})", u)
create = lambda u, name="Deniz", shape=1, colour=2, com=None: call("building_create", u, name, shape, colour, com)
get = lambda u, b: js(f"select public.building_get('{b}')", u)[0]
ask = lambda u, b, f=None: call("building_ask", u, b, f)[1]
invite = lambda u, b, p: call("building_invite", u, b, p)[1]
answer = lambda u, b, p, y: call("building_answer", u, b, p, y)[1]
move = lambda u, b, f, cost, rid=None: js(f"select public.building_move_in('{b}', {f}, '{rid or uuid.uuid4()}', {cost})", u)
floors = lambda b: json.loads(run(f"select coalesce(json_object_agg(floor, owner_id), '{{}}') from public.land_claims where building_id = '{b}'")[0])

plots = iter([("i1-a", n) for n in range(1, 19)] + [("i1-d", n) for n in range(1, 27)] + [("i1-h", n) for n in range(1, 31)])
sea = iter(range(13, 19))
claim = lambda u: js(f"select to_jsonb(c) from public.land_claims c where owner_id = '{u}'")[0]
block = lambda x, y: run(f"insert into public.user_blocks(blocker_id, blocked_id) values ('{x}','{y}')")
vote = lambda u, t, y=True: call("building_vote", u, t, y)[1]
due = lambda u: bool((claim(u) or {}).get("leave_at"))
flat = lambda u, b, f: next(x for x in get(u, b)["flats"] if x["floor"] == f)
seen_name = lambda u, b: (get(u, b)["name"], next(x["name"] for x in world(u)["buildings"] if x["id"] == b))


def house(name=None, coins_=0):
    u = person(name)
    if coins_: give(u, coins_)
    r, e = take(u, *next(plots), 0)
    assert r, e
    return u


def join(boss, u, b, hide=None):
    """asked, agreed, moved in"""
    ask(u, b); answer(boss, b, u, True)
    o = get(u, b)["offer"]
    return js(f"select public.building_move_in('{b}', {o['floor']}, '{uuid.uuid4()}', {o['cost']}, {q(hide)})", u)


def building(n, name="Bina", com=None):
    boss = house(); b, e = create(boss, name, 0, 0, com)
    assert len(b) == 36, e
    all_ = [boss]
    for _ in range(n - 1):
        u = person(); r, e = join(boss, u, b)
        assert r, e
        all_.append(u)
    return b, all_


def club(n):
    """a community's building: its owner and n members"""
    o = house(); com = js(f"select public.create_community('Kulup {made}')", o)[0]["id"]; b = create(o, "Bina", 0, 0, com)[0]; ms = []
    for _ in range(n):
        m = person(); run(f"select public.join_community('{com}')", m); assert join(o, m, b)[0]; ms.append(m)
    return o, com, b, ms


quit_ = lambda u, com: run(f"select public.leave_community('{com}')", u)
kick = lambda o, com, u: run(f"select public.kick_community_member('{com}', '{u}')", o)
sweep = lambda u: (run(f"update public.land_claims set leave_at = now() - interval '1 minute' where owner_id = '{u}'"), run("select public.land_sweep()"))
own = lambda u: world(u)["mine"]["leave_own"]

print("== who pays the moving fee")
o, com, b, (m1, m2, m3, m4, m5, m6) = club(6)
quit_(m1, com)
check("left by themselves: 14 days, and the fee stays", due(m1) and own(m1) is True and world(m1)["fee"] == 250)
check("not without the coins", "not_enough_coins" in take(m1, *next(plots), 250)[1])
give(m1, 250)
check("paid once, on moving", take(m1, *next(plots), 250)[0] and coins(m1) == 0)
quit_(m2, com); js("select public.land_leave()", m2)
check("nor is it saved by giving the flat up first", world(m2)["fee"] == 250)
quit_(m3, com); sweep(m3)
check("nor by waiting for the 14 days; the message does not promise it", world(m3)["mine"] is None and world(m3)["fee"] == 250 and told(m3, "building_left") == 1 and told(m3, "land_freed") == 0)
kick(o, com, m4)
check("taken out: no fee", due(m4) and own(m4) is False and world(m4)["fee"] == 0)
sweep(m4)
check("nor after the 14 days", world(m4)["fee"] == 0 and told(m4, "land_freed") == 1)
run(f"select public.ban_community_member('{com}', '{m5}')", o)
check("banned: no fee", due(m5) and world(m5)["fee"] == 0)
quit_(m6, com); run(f"select public.join_community('{com}')", m6)
check("back in the community: nothing of it stays", not due(m6) and own(m6) is False)
kick(o, com, m6)
check("and taken out later: no fee", own(m6) is False and world(m6)["fee"] == 0)
o, com, b, (m1, m2, m3) = club(3)
for v in (o, m1, m2): vote(v, m3)
quit_(m3, com)
check("whoever was voted out before does not pay for leaving the community too", world(m3)["fee"] == 0)

print("== a manager who has to leave")
b, r = building(4); x = person(); ask(x, b)
for v in r[1:]: vote(v, r[0])
check("hands over at once, to whoever has lived there longest", get(r[1], b)["manage"] and not get(r[0], b)["manage"] and due(r[0]) and told(r[1], "building_manager") == 1)
check("decides nothing any more", "forbidden" in answer(r[0], b, x, True) and "forbidden" in call("building_change", r[0], b, "Benim", None, None)[1] and answer(r[1], b, x, True) == "")
vote(r[1], r[0], False); vote(r[2], r[0], False)
check("called off: may stay, the management stays where it is", not due(r[0]) and get(r[1], b)["manage"])
b, r = building(3)
vote(r[0], r[1]); vote(r[2], r[1]); vote(r[1], r[0]); vote(r[2], r[0])
check("not to somebody who has to leave as well", due(r[0]) and due(r[1]) and get(r[2], b)["manage"])
b, r = building(2)
vote(r[1], r[0])
check("two people: nobody can put the other out", not due(r[0]) and get(r[0], b)["manage"])
o, com, b, (m1, m2) = club(2)
run(f"insert into public.land_votes(building_id, target_id, voter_id) values ('{b}', '{m2}', '{o}')"); quit_(m1, com); vote(m2, o); vote(m1, o)
check("in a community's building to a member", get(m2, b)["manage"] and due(o) and due(m1))

print("== rights and rollback")
INNER = ("_leaves_own(public.land_claims)", "_move_fee(uuid)", "_land_mine(uuid)", "_building_settle(uuid)", "_building_member()", "land_sweep()")
check("the inner functions are closed", all(run(f"select has_function_privilege('authenticated', 'public.{f}', 'execute') or has_function_privilege('anon', 'public.{f}', 'execute')")[0] == "f" for f in INNER))
check("land_leave only with an account", run("select has_function_privilege('authenticated', 'public.land_leave()', 'execute') and not has_function_privilege('anon', 'public.land_leave()', 'execute')")[0] == "t")
WHAT = "select md5(string_agg(oid::regprocedure::text || md5(prosrc) || coalesce(proacl::text, ''), '|' order by oid::regprocedure::text)) from pg_proc where pronamespace = 'public'::regnamespace"
people = run("select count(*) from public.land_claims")[0]
e = apply(DOWN, "rollback")
check("rolls back to exactly the functions of before, nobody loses a place", "ERROR" not in e and run(WHAT)[0] == BEFORE and run("select count(*) from public.land_claims")[0] == people, e)
e = apply(NEW)
check("applies again", "ERROR" not in e and world(m2)["mine"]["building"] == b, e)
print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
