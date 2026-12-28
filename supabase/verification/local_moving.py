# Moving house, put right: migration 20270223000000_moving.sql (+ rollback) against a LOCAL throwaway Postgres 16 with every earlier migration applied first.
# Not for production. Users act through their own JWT claim; refusals must come from the DATABASE.
# Setup: createdb -h /tmp -p 5544 -U postgres -T template0 -E UTF8 --locale=C.UTF-8 mo && python3 local_moving.py mo
import json, pathlib, subprocess, sys, uuid
from concurrent.futures import ThreadPoolExecutor

ROOT = pathlib.Path(__file__).resolve().parent.parent
DB = sys.argv[1] if len(sys.argv) > 1 else "mo"
PG = ["psql", "-h", "/tmp", "-p", "5544", "-U", "postgres", "-d", DB, "-At", "-v", "ON_ERROR_STOP=0"]
NEW, DOWN = "20270223000000_moving.sql", "20270223000000_moving.down.sql"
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


print("== whoever has to go pays no fee")
b, r = building(3)
vote(r[0], r[2]); vote(r[1], r[2])
check("the map says so", due(r[2]) and world(r[2])["fee"] == 0 and world(r[1])["fee"] == 250)
check("moving to a plot is free without a coin", take(r[2], *next(plots), 0)[0] and coins(r[2]) == 0 and not due(r[2]))
b, r = building(3)
vote(r[0], r[2]); vote(r[1], r[2]); js("select public.land_leave()", r[2])
check("also after giving the floor up first", world(r[2])["fee"] == 0)
b, r = building(3); b2, r2 = building(1)
vote(r[0], r[2]); vote(r[1], r[2])
check("and into another building", join(r2[0], r[2], b2)[0] is not None and claim(r[2])["building_id"] == b2 and not due(r[2]))
check("once: the move after that costs again", world(r[2])["fee"] == 250)

print("== votes are counted again whenever somebody comes or goes")
b, r = building(3)
vote(r[0], r[2]); vote(r[1], r[2])
join(r[0], person(), b); join(r[0], person(), b)
check("new neighbours do not save anybody", due(r[2]))
vote(r[1], r[2])
check("nor does a second tap on the same vote", due(r[2]))
vote(r[1], r[2], False)
check("a vote taken back does", not due(r[2]))
b, r = building(4)
vote(r[0], r[3]); vote(r[1], r[3])
check("two of four are not enough", not due(r[3]))
js("select public.land_leave()", r[2])
check("two of three are: the 14 days begin and are told", due(r[3]) and told(r[3], "building_leave") == 1)
js("select public.land_leave()", r[1])
check("one of two is not", not due(r[3]))

print("== whose name a building says")
u = house("Gizli Kurucu"); b = create(u, None, 0, 0)[0]; s = person(); x = person(); friend(u, x)
check("a founder's name for everybody who may know it", seen_name(s, b) == ("Gizli Kurucu", "Gizli Kurucu"))
js("select public.land_look(null, null, true)", u)
check("not a hidden one", seen_name(s, b) == (None, None) and seen_name(x, b)[0] == "Gizli Kurucu")
js("select public.land_look(null, null, false)", u)
run(f"update public.user_privacy_settings set profile_visibility = 'private' where user_id = '{u}'")
check("nor that of a closed profile", seen_name(s, b) == (None, None))
run(f"update public.user_privacy_settings set profile_visibility = 'friends' where user_id = '{u}'"); block(u, s)
check("nor for somebody who is blocked", seen_name(s, b) == (None, None))
m = person("Yeni Yönetici"); join(u, m, b); js("select public.land_leave()", u)
check("the founder moved out: it carries the new manager's", seen_name(person(), b)[0] == "Yeni Yönetici")

print("== a neighbour whose name I may not see")
b, r = building(3)
block(r[2], r[0]); block(r[2], r[1])
f = flat(r[0], b, 2)
check("is a floor without a name", f.get("hidden") is True and "owner_id" not in f and f["since"], f)
at = lambda u, f, y=True: run(f"select public.building_vote_at({f['floor']}, '{f['since']}', {q(y)})", u)[1]
check("one can still vote about", at(r[0], f) == "" and at(r[1], f) == "" and due(r[2]))
check("the vote is shown on the panel", flat(r[0], b, 2)["voted"] is True and flat(r[0], b, 2)["votes"] == 2)
check("not from outside, and not about oneself", "not_found" in at(person(), f) and "invalid_input" in at(r[2], f))
js("select public.land_leave()", r[2]); n = person(); join(r[0], n, b)
check("never about whoever moved in there since", "not_found" in at(r[0], f) and flat(r[0], b, 2)["votes"] == 0)

print("== agreements")
b, r = building(6); xs = [person() for _ in range(3)]
for x in xs: ask(x, b)
check("a yes for each while there is a floor", all(answer(r[0], b, x, True) == "" for x in xs[:2]) and join(r[0], xs[0], b)[0] is not None)
check("none any more in a full building", "building_full" in answer(r[0], b, xs[2], True))
check("the call on the map goes, the agreement can be declined", world(xs[1])["deals"] == [] and get(xs[1], b)["deal"]["ok"] and get(xs[1], b)["full"] and world(r[0])["asks"] == 0)
js("select public.land_leave()", r[5])
check("and is there again with a free floor", len(world(xs[1])["deals"]) == 1 and world(r[0])["asks"] == 1)
b, r = building(1); x = person(); ask(x, b); block(x, r[0])
check("no yes to somebody who has blocked me meanwhile, and nothing is told", "not_possible" in answer(r[0], b, x, True) and told(x, "building_ok") == 0 and get(r[0], b)["deals"] == [] and world(r[0])["asks"] == 0)
x = person(); ask(x, b); run(f"insert into public.user_restrictions(user_id, kind, reason) values ('{r[0]}', 'social', 'test')")
check("nor a yes from a restricted manager, but a no", "account_restricted" in answer(r[0], b, x, True) and answer(r[0], b, x, False) == "")
run(f"delete from public.user_restrictions where user_id = '{r[0]}'")
x = person(); ask(x, b); answer(r[0], b, x, False)
check("a no is told", told(x, "building_no") == 1)
b, r = building(2); x, y = person(), person()
friend(r[0], x); invite(r[0], b, x); ask(y, b); answer(r[0], b, y, True)
js("select public.land_leave()", r[0])
check("a new manager decides anew", get(x, b)["deal"] is None and get(y, b)["deal"] == {"kind": "ask", "ok": False} and "no_deal" in move(y, b, 0, 0)[1] and world(r[1])["asks"] == 1)
b, r = building(1); x = person(); ask(x, b)
run(f"update public.land_deals set created_at = now() - interval '13 days 23 hours' where person_id = '{x}'"); answer(r[0], b, x, True)
run("update public.land_deals set created_at = created_at - interval '1 day'"); run("select public.land_sweep()")
check("a yes lasts 14 days from the yes", get(x, b)["deal"]["ok"] is True)
x = person(); friend(r[0], x); invite(r[0], b, x); call("building_decline", x, b)
run(f"update public.notification_events set dedupe_key = dedupe_key || 'old' where user_id = '{x}'"); invite(r[0], b, x)
check("invited again later, told again", told(x, "building_invite") == 2)

print("== the building of a community")
o = house(); com = js("select public.create_community('Balkoncular')", o)[0]["id"]; cb = create(o, "Kulüp", 0, 0, com)[0]
ms = [person() for _ in range(3)]
for m in ms:
    run(f"select public.join_community('{com}')", m); assert join(o, m, cb)[0]
s = person(); friend(o, s); friend(o, ms[0])
check("the manager sees which friends are members", get(o, cb)["club_friends"] == [ms[0]] and "club_friends" not in {k for k, v in get(ms[0], cb).items() if v is not None})
run(f"select public.kick_community_member('{com}', '{ms[0]}')", o)
check("taken out of the community: 14 days, told, no fee", claim(ms[0])["leave_why"] == "club" and told(ms[0], "building_club") == 1 and world(ms[0])["fee"] == 0 and world(ms[0])["mine"]["leave_why"] == "club")
run(f"select public.join_community('{com}')", ms[0])
check("back in it: may stay", not due(ms[0]))
bad = person(); run(f"select public.join_community('{com}')", bad); join(o, bad, cb); run(f"select public.ban_community_member('{com}', '{bad}')", o)
check("banned: 14 days as well", claim(bad)["leave_why"] == "club")
js("select public.land_leave()", bad)
run(f"select public.leave_community('{com}')", ms[1])
check("whoever leaves it by themselves has 14 days too", due(ms[1]))
run(f"select public.set_community_role('{com}', '{ms[0]}', 'admin')", o); run(f"select public.transfer_community_ownership('{com}', '{ms[0]}')", o)
run(f"select public.leave_community('{com}')", o)
check("a manager who is no member any more hands over", get(ms[0], cb)["manage"] and not get(o, cb)["manage"] and due(o) and "forbidden" in call("building_change", o, cb, "Benim", None, None)[1])
run(f"select public.close_community('{com}')", ms[0])
check("closed: an ordinary building, everybody stays", get(s, cb)["community"] is None and not get(s, cb)["members_only"] and not any(due(u) for u in (o, *ms)))
check("and new neighbours can come", ask(s, cb) == "" and answer(ms[0], cb, s, True) == "")
o = house(); com = js("select public.create_community('Tek Kisi')", o)[0]["id"]; a = house(); run(f"select public.join_community('{com}')", a); run(f"select public.set_community_role('{com}', '{a}', 'admin')", o)
cb = create(a, "Yalniz", 0, 0, com)[0]; run(f"select public.kick_community_member('{com}', '{a}')", o)
check("nobody of the community lives there: it is no longer the community's, and nobody loses the plot", get(a, cb)["community"] is None and get(a, cb)["manage"] and not due(a))

print("== another floor, another manager, a house again")
b, r = building(4); js("select public.land_leave()", r[2]); js("select public.flat_look(3, null)", r[3])
fl = lambda u, f: js(f"select public.building_floor({f})", u)
check("to an empty floor, free", fl(r[3], 2)[0]["mine"]["floor"] == 2 and coins(r[3]) == 0 and floors(b) == {"0": r[0], "1": r[1], "2": r[3]})
check("not to a taken one, a new one on top or none", "floor_taken" in fl(r[3], 1)[1] and "invalid_input" in fl(r[3], 4)[1] and "invalid_input" in fl(r[3], -1)[1] and "invalid_input" in fl(r[3], 2)[1])
js("select public.land_leave()", r[0])
check("no balcony on the ground floor", fl(r[3], 0)[0]["mine"]["balcony"] == 0 and js("select public.flat_look(2, 1)", r[3])[0]["balcony"] == 0)
hand = lambda u, p: call("building_hand_over", u, p)[1]
check("only the manager hands over, only to a neighbour", "forbidden" in hand(r[3], r[1]) and "not_found" in hand(r[1], person()) and "invalid_input" in hand(r[1], r[1]))
check("the neighbour manages and hears of it", hand(r[1], r[3]) == "" and get(r[3], b)["manage"] and not get(r[1], b)["manage"] and told(r[3], "building_manager") == 1)
back = lambda u: js("select public.building_dissolve()", u)
check("no house while somebody else lives there", "not_possible" in back(r[3])[1])
js("select public.land_leave()", r[1]); m, e = back(r[3])
check("alone: a house again on the same plot, free", m and m["mine"]["building"] is None and m["mine"]["no"] == claim(r[3])["no"] and coins(r[3]) == 0 and b not in [x["id"] for x in m["buildings"]], e)
check("and a building can be made again", len(create(r[3])[0]) == 36)

print("== hiding the name while moving in")
b, r = building(1); x = person(); join(r[0], x, b, True)
check("nobody reads it for a moment", flat(person(), b, 1).get("hidden") is True and flat(r[0], b, 1)["owner_id"] == x)
y = person(); ask(y, b); answer(r[0], b, y, True)
check("the app before this change moves in as ever", move(y, b, 2, 0)[0]["mine"]["hidden"] is False)

print("== at the same moment")
b, r = building(6)
chat = lambda u: run("select public.building_chat('Bina')", u)[1]


def both(n):
    a, z = r[n], r[(n + 1) % 6]
    return [vote(a, z), chat(a), js("select public.building_floor(0)", a)[1], js("select public.land_leave()", a)[1]]

with ThreadPoolExecutor(8) as ex:
    errs = [e for l in ex.map(both, range(6)) for e in l if "deadlock" in e]
    run("select public.land_sweep()")
check("votes, chat, floors and leaving wait for each other", errs == [] and run(f"select count(*) from public.land_buildings where id = '{b}'")[0] == "0", errs)
check("nobody who moved out stays in the group", run("select count(*) from public.land_buildings b join public.conversation_members m on m.conversation_id = b.conversation_id and m.left_at is null where not exists (select 1 from public.land_claims c where c.building_id = b.id and c.owner_id = m.user_id)")[0] == "0")

print("== long away, deleted accounts, closed doors")
u = house(); run(f"update public.land_claims set taken_at = now() - interval '100 days' where owner_id = '{u}'"); run("select public.land_sweep()")
check("told after 90 days", world(u)["mine"]["warned"] is True)
run(f"update public.land_claims set warned_at = now() - interval '15 days' where owner_id = '{u}'"); run("select public.land_sweep()")
check("free 14 days later, without a fee for coming back", world(u)["mine"] is None and world(u)["fee"] == 0)
o = house(); com = js("select public.create_community('Silinen')", o)[0]["id"]; cb = create(o, "Silinen", 0, 0, com)[0]; m = person(); run(f"select public.join_community('{com}')", m); join(o, m, cb)
e = run(f"delete from auth.users where id = '{o}'")[1]
check("a deleted account leaves everything in order", e == "" and get(m, cb)["manage"], e)
INNER = ("_land_lock(text[])", "_plot_of(uuid)", "_move_fee(uuid)", "_land_known(public.land_claims,uuid)", "_building_name(public.land_buildings,uuid)", "_building_manages(public.land_buildings,uuid)", "_building_settle(uuid)", "_building_left()", "_building_changed()", "_building_member()", "_building_club_closed()", "land_sweep()")
check("the inner functions are closed", all(run(f"select has_function_privilege('authenticated', 'public.{f}', 'execute') or has_function_privilege('anon', 'public.{f}', 'execute')")[0] == "f" for f in INNER))
check("the new ones are not for people without an account", all(run(f"select has_function_privilege('anon', 'public.{f}', 'execute')")[0] == "f" for f in ("building_floor(integer)", "building_dissolve()", "building_hand_over(uuid)", "building_vote_at(integer,timestamptz,boolean)", "building_move_in(uuid,integer,uuid,integer,boolean)")))

print("== rollback")
WHAT = "select md5(string_agg(oid::regprocedure::text || md5(prosrc) || coalesce(proacl::text, ''), '|' order by oid::regprocedure::text)) from pg_proc where pronamespace = 'public'::regnamespace"
people = run("select count(*) from public.land_claims")[0]
e = apply(DOWN, "rollback")
check("rolls back to exactly the functions of before, nobody loses a place", "ERROR" not in e and run(WHAT)[0] == BEFORE and run("select count(*) from public.land_claims")[0] == people, e)
e = apply(NEW)
check("applies again", "ERROR" not in e and world(m)["mine"]["building"] == cb, e)
print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
