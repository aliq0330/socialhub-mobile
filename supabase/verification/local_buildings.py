# Apartment buildings: migration 20270113000000_buildings.sql (+ rollback) against a LOCAL throwaway Postgres 16 with every earlier migration applied first.
# Not for production. Users act through their own JWT claim; refusals must come from the DATABASE.
# Setup: createdb -h /tmp -p 5544 -U postgres -T template0 -E UTF8 --locale=C.UTF-8 bu && python3 local_buildings.py bu
import json, pathlib, subprocess, sys, uuid
from concurrent.futures import ThreadPoolExecutor

ROOT = pathlib.Path(__file__).resolve().parent.parent
DB = sys.argv[1] if len(sys.argv) > 1 else "bu"
PG = ["psql", "-h", "/tmp", "-p", "5544", "-U", "postgres", "-d", DB, "-At", "-v", "ON_ERROR_STOP=0"]
NEW, DOWN = "20270113000000_buildings.sql", "20270113000000_buildings.down.sql"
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

print("== apply")
for n in ("applies on top of every earlier migration", "applies a second time"):
    e = apply(NEW)
    check(n, "ERROR" not in e, e)

NAMES = "abcdefghijk"
U = {n: str(uuid.uuid4()) for n in NAMES}
for n_, i in U.items():
    run(f"insert into auth.users(id,email,raw_user_meta_data) values('{i}','{n_}@x.co','{{\"username\":\"user_{n_}x\",\"display_name\":\"User {n_}\"}}')")
A, B, C, D, E, F, G, H, I, J, K = (U[n_] for n_ in NAMES)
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

print("== making a building")
check("without a place there is nothing to build on", "not_found" in create(A)[1])
assert take(A, "i1-a", 3, 0)[0]
b, e = create(A)
check("whoever has a plot makes a building of it, free, and lives on the ground floor", len(b) == 36 and floors(b) == {"0": A} and coins(A) == 0, e)
check("only one from a place", "in_building" in create(A)[1])
g = get(F, b)
check("everybody sees it, with its first floor", g["name"] == "Deniz" and g["floors"] == 1 and g["flats"][0]["owner_id"] == A and not g["live_here"] and not g["manage"], g)
m = world(F)
check("and on the map", m["buildings"][0]["id"] == b and m["buildings"][0]["flats"] == [[0, 0, 0]] and 3 in m["areas"][0]["taken"], m["buildings"])
check("nobody can take the plot as a house", "plot_taken" in take(F, "i1-a", 3, 0)[1])
check("wrong shapes, colours and names are refused", all("invalid_input" in call("building_change", A, b, *x)[1] for x in ((None, 9, None), (None, None, 12), ("x", None, None))))
check("only the manager changes it", "forbidden" in call("building_change", F, b, "Mine", None, None)[1])
call("building_change", A, b, "Deniz Evi", 2, None)
check("a new name and shape", (get(A, b)["name"], get(A, b)["shape"], get(A, b)["colour"]) == ("Deniz Evi", 2, 2))

print("== no floor without both")
check("nobody just moves in", "no_deal" in move(B, b, 1, 0)[1])
check("strangers are not invited", "not_possible" in invite(A, b, B))
friend(A, B)
check("nobody but the manager invites", "forbidden" in invite(B, b, C))
check("a friend is invited and hears of it", invite(A, b, B) == "" and told(B, "building_invite") == 1 and [d["building"] for d in world(B)["deals"]] == [b])
g = get(B, b)
check("the card: floor, price, who said yes", g["offer"] == {"floor": 1, "new": True, "cost": 0} and g["deal"] == {"kind": "invite", "ok": True}, g)
check("another floor or price than the card's is refused", "price_changed" in move(B, b, 2, 0)[1] and "price_changed" in move(B, b, 1, 5)[1] and floors(b) == {"0": A})
rid = str(uuid.uuid4())
r, e = move(B, b, 1, 0, rid)
check("the second yes: the friend lives on the first floor, the first place is free", r and r["mine"]["building"] == b and r["mine"]["floor"] == 1 and floors(b) == {"0": A, "1": B}, (r, e))
check("the same tap again changes nothing", move(B, b, 1, 0, rid)[0]["mine"]["floor"] == 1 and get(A, b)["floors"] == 2)
check("the others hear of the new neighbour", told(A, "building_joined") == 1 and told(B, "building_joined") == 0)
check("somebody asks for a floor, the manager hears it once", ask(C, b) == "" and ask(C, b) == "" and told(A, "building_ask") == 1 and world(A)["asks"] == 1)
check("asking alone is not enough", get(C, b)["deal"] == {"kind": "ask", "ok": False} and "no_deal" in move(C, b, 2, 0)[1])
check("nobody else says yes", "forbidden" in answer(B, b, C, True) and "forbidden" in answer(C, b, C, True))
check("the manager sees who asks", [(x["person"]["id"], x["floor"], x["ok"]) for x in get(A, b)["deals"]] == [(C, 2, False)] and get(B, b)["deals"] == [])
check("yes, and the person hears it", answer(A, b, C, True) == "" and told(C, "building_ok") == 1)
check("then C moves in", move(C, b, 2, 0)[0]["mine"]["floor"] == 2)
ask(D, b); answer(A, b, D, False)
check("no is no", get(D, b)["deal"] is None and "no_deal" in move(D, b, 3, 0)[1])
friend(A, D); invite(A, b, D); call("building_decline", D, b)
check("an invitation can be declined", world(D)["deals"] == [] and "no_deal" in move(D, b, 3, 0)[1])

print("== blocks and privacy")
run(f"insert into public.user_blocks(blocker_id, blocked_id) values ('{B}','{E}')")
check("whom a neighbour has blocked cannot move in, and is not told why", get(E, b)["open"] is False and "not_possible" in ask(E, b))
friend(A, E)
check("nor be invited", "not_possible" in invite(A, b, E))
run(f"update public.user_privacy_settings set profile_visibility = 'private' where user_id = '{C}'")
fl = lambda u, n: next(x for x in get(u, b)["flats"] if x["floor"] == n)
check("a closed profile is an unnamed floor for strangers", fl(F, 2).get("hidden") is True and "owner_id" not in fl(F, 2), fl(F, 2))
check("neighbours of the building know each other", fl(B, 2)["owner_id"] == C)
check("strangers see no votes and no requests", "votes" not in fl(F, 0) and get(F, b)["deals"] == [])
check("the tables are closed", all("permission denied" in run(f"select 1 from public.{t}", A)[1] for t in ("land_buildings", "land_deals", "land_votes")))
check("the inner functions are closed", all("permission denied" in run(f"select public.{f}", A)[1] for f in (f"_land_mine('{B}')", f"_floor_cost('{B}','i1-a',1)", f"_building_list('{B}')", "_land_lock(array['x'])")))
check("nobody without an account", "permission denied" in run(f"select public.building_get('{b}')", role="anon")[1])

print("== the outside of a floor, knocking")
check("everybody chooses the own balcony and windows", js("select public.flat_look(3, 2)", B)[0]["balcony"] == 3 and next(x for x in world(F)["buildings"][0]["flats"] if x[0] == 1) == [1, 3, 2])
check("not one that does not exist", "invalid_input" in run("select public.flat_look(7, null)", B)[1])
js(f"select public.home_save(0, '{PLAN}'::jsonb)", B)
check("the bell panel: whose door is open, where one may knock", fl(A, 1)["can_visit"] and not fl(F, 1)["can_visit"] and fl(F, 1)["can_knock"])
check("knocking works as at a house", run(f"select public.home_knock('{B}')", F)[0] == "waiting" and told(B, "home_knock") == 1)

print("== prices and moving")
give(F, 5000); give(G, 5000); give(H, 5000)
take(G, "i1-c", 13, 1200)
s, e = create(G, None, 0, 0)
check("a building without a name carries the founder's", get(F, s)["name"] == "User g" and get(F, s)["own_name"] is None, e)
ask(F, s); answer(G, s, F, True)
check("a floor costs half of the place", get(F, s)["offer"]["cost"] == 600 and move(F, s, 1, 600)[0] and coins(F) == 4400)
ask(B, s); answer(G, s, B, True)
check("moving from floor to floor costs the fee too, and only one's own floor", get(B, s)["offer"]["cost"] == 850)
check("without the coins nothing happens", "not_enough_coins" in move(B, s, 2, 850)[1] and floors(b)["1"] == B)
give(B, 1000); before = (coins(A), coins(G))
move(B, s, 2, 850)
check("nobody else pays or earns", (coins(A), coins(G)) == before and coins(B) == 150)
check("the old floor stays, empty", get(F, b)["floors"] == 3 and sorted(floors(b)) == ["0", "2"])
check("the empty floor is offered first", get(D, b)["offer"] == {"floor": 1, "new": False, "cost": 0})

print("== at the same moment")
for u in (H, I, J):
    ask(u, s); answer(G, s, u, True)
for u in (I, J): give(u, 2000)
with ThreadPoolExecutor(3) as ex:
    three = list(ex.map(lambda u: move(u, s, 3, 600), (H, I, J)))
won = [u for u, x in zip((H, I, J), three) if x[0]]
check("three want one floor: one gets it, the others pay nothing", len(won) == 1 and sum(coins(u) for u in (H, I, J)) == 5000 + 2000 + 2000 - 600, three)
one = str(uuid.uuid4())
late = next(u for u in (H, I, J) if u not in won)
with ThreadPoolExecutor(5) as ex:
    five = list(ex.map(lambda _: move(late, s, 4, 600, one), range(5)))
check("the same tap five times is paid once", all(x[0] for x in five) and run(f"select count(*) from public.wallet_transactions where user_id = '{late}' and type = 'store_purchase'")[0] == "1", [x[1] for x in five])

print("== seven floors")
for f in (5, 6):
    x = str(uuid.uuid4())
    run(f"insert into auth.users(id,email,raw_user_meta_data) values('{x}','t{f}@x.co','{{\"username\":\"tall_{f}x\",\"display_name\":\"T {f}\"}}')")
    give(x, 1000); ask(x, s); answer(G, s, x, True); r, e = move(x, s, f, 600)
    assert r, e
check("seven and no more", get(K, s)["full"] and get(K, s)["offer"] is None and "building_full" in ask(K, s) and get(K, s)["floors"] == 7)

print("== votes")
vote = lambda u, t, y=True: call("building_vote", u, t, y)[1]
friend(A, H)
tenants = floors(b)
check("two live there: nobody can put the other one out", vote(A, C) == "" and run(f"select leave_at is null from public.land_claims where owner_id = '{C}'")[0] == "t")
friend(A, K); invite(A, b, K); move(K, b, 1, 0)
check("a stranger has no vote", "not_found" in vote(I, C))
check("nobody votes about oneself", "invalid_input" in vote(A, A))
vote(K, C)
check("two of three: 14 days", told(C, "building_leave") == 1 and world(C)["mine"]["leave_at"] and next(x for x in get(A, b)["flats"] if x["floor"] == 2)["votes"] == 2 and get(A, b)["votes_needed"] == 2)
vote(K, C, False)
check("a vote can be taken back", world(C)["mine"]["leave_at"] is None)
vote(K, C)
run("select public.land_sweep()")
check("before that nobody goes", floors(b).get("2") == C)
run(f"update public.land_claims set leave_at = now() - interval '1 minute' where owner_id = '{C}'"); run("select public.land_sweep()")
check("after that the floor is empty, the next place costs no fee", "2" not in floors(b) and world(C)["mine"] is None and world(C)["fee"] == 0 and told(C, "land_freed") == 1)

print("== the chat of the building")
chat = lambda u: run("select public.building_chat('Deniz Evi')", u)
cid = chat(A)[0]
check("made by the first who opens it, others come in with their own tap", len(cid) == 36 and run(f"select count(*) from public.conversation_members where conversation_id = '{cid}'")[0] == "1" and chat(K)[0] == cid)
check("only for people who live there", "not_found" in chat(C)[1])

print("== the founder leaves")
js("select public.land_leave()", A)
check("the building stays, the one who has lived there longest takes over", floors(b) == {"1": K} and get(K, b)["manage"] and told(K, "building_manager") == 1)
check("the chat has a new owner and the old one is out", run(f"select string_agg(user_id::text || role, ',') from public.conversation_members where conversation_id = '{cid}' and left_at is null")[0] == K + "owner")
check("a name of its own stays", get(K, b)["name"] == "Deniz Evi")
run(f"delete from auth.users where id = '{G}'")
g = get(F, s)
check("a deleted account leaves its floor, somebody else manages", g["manage"] and "0" not in floors(s) and g["floors"] == 7, g)
js("select public.land_leave()", K)
check("the last one closes the door: the plot is free again", run(f"select count(*) from public.land_buildings where id = '{b}'")[0] == "0" and 3 not in world(A)["areas"][0]["taken"] and run(f"select closed_at is not null from public.conversations where id = '{cid}'")[0] == "t")

print("== a community building")
com = js("select public.create_community('Balkoncular')", A)[0]["id"]
take(A, "i1-a", 3, world(A)["fee"]) if give(A, 1000) is None else take(A, "i1-a", 3, 250)
check("only its owner or an admin makes one", "forbidden" in create(F, "X1", 0, 0, com)[1])
cb, e = create(A, "Balkon", 3, 1, com)
check("it carries the community", get(F, cb)["community"]["name"] == "Balkoncular" and get(F, cb)["members_only"] is True, e)
check("only members may ask", "not_possible" in ask(F, cb) and "not_possible" in invite(A, cb, B))
run(f"select public.join_community('{com}')", D)
check("members do", ask(D, cb) == "" and answer(A, cb, D, True) == "" and move(D, cb, 1, 0)[0]["mine"]["floor"] == 1)

print("== houses and growth")
check("a house is still a house", take(C, "i1-a", 9, 0)[0]["mine"]["building"] is None and next(p for p in js("select public.land_area('i1-a')", C)[0] if p["no"] == 9).get("building") is None)
check("one plot is counted once", run("select count(distinct (area_id, no)) < count(*) from public.land_claims")[0] == "t" and world(A)["areas"][0]["taken"] == [3, 9])

print("== rollback")
e = apply(DOWN, "rollback")
check("rolls back", "ERROR" not in e, e)
check("one house is left of every building, the others start again without a fee", run("select count(*) from (select area_id, no from public.land_claims group by 1, 2 having count(*) > 1) x")[0] == "0" and world(A)["mine"]["no"] == 3 and world(D)["mine"] is None and world(D)["fee"] == 0)
check("land works as before", take(D, "i1-a", 11, 0)[0]["mine"]["no"] == 11)
e = apply(NEW)
check("applies again and works", "ERROR" not in e and len(create(A, "Yeni")[0]) == 36, e)
print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
