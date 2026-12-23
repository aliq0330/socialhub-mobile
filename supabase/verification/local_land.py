# Land and knocking: migration 20270110000000_land.sql (+ rollback) against a LOCAL throwaway Postgres 16 with every earlier migration applied first.
# Not for production. Users act through their own JWT claim; refusals must come from the DATABASE.
# Setup: createdb -h /tmp -p 5544 -U postgres -T template0 -E UTF8 --locale=C.UTF-8 la && python3 local_land.py la
import json, pathlib, subprocess, sys, uuid
from concurrent.futures import ThreadPoolExecutor

ROOT = pathlib.Path(__file__).resolve().parent.parent
DB = sys.argv[1] if len(sys.argv) > 1 else "la"
PG = ["psql", "-h", "/tmp", "-p", "5544", "-U", "postgres", "-d", DB, "-At", "-v", "ON_ERROR_STOP=0"]
NEW, DOWN = "20270110000000_land.sql", "20270110000000_land.down.sql"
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

U = {n: str(uuid.uuid4()) for n in "abcdef"}
for n_, i in U.items():
    run(f"insert into auth.users(id,email,raw_user_meta_data) values('{i}','{n_}@x.co','{{\"username\":\"user_{n_}x\",\"display_name\":\"User {n_}\"}}')")
A, B, C, D, E, F = (U[n_] for n_ in "abcdef")
# B is a friend of A, C and E are strangers, D is blocked by A
run(f"insert into public.friendships(requester_id, addressee_id, status) values ('{A}','{B}','accepted')")
run(f"insert into public.user_blocks(blocker_id, blocked_id) values ('{A}','{D}')")

PLAN = json.dumps(dict(v=1, plot=dict(w=20, d=20, f=dict(s="grass", c="#ffffff")), base=0.2, levels=[2.8], walls=[], rooms=[], areas=[], stairs=[], roofs=[], openings=[], items=[]))
q = lambda v: "null" if v is None else repr(v) if isinstance(v, (int, str)) and not isinstance(v, bool) else str(v).lower()
home = lambda u: js(f"select public.home_save(0, '{PLAN}'::jsonb)", u)
world = lambda u: js("select public.land_map()", u)[0]
area = lambda u, a: {p["no"]: p for p in js(f"select public.land_area('{a}')", u)[0]}
take = lambda u, a, no, cost, rid=None, hide=None: js(f"select public.land_take('{a}', {no}, '{rid or uuid.uuid4()}', {cost}, {q(hide)})", u)
look = lambda u, **k: js("select public.land_look(" + ", ".join(f"new_{n} => {v if n == 'mini' else q(v)}" for n, v in k.items()) + ")", u)
coins = lambda u: int(run(f"select coalesce((select balance from public.wallets where user_id = '{u}'), 0)")[0])
give = lambda u, n: run(f"select public._economy_ensure_user('{u}'); select public._wallet_apply('{u}', {n}, 'admin_adjustment', null, 'test:{uuid.uuid4()}')")
say = lambda sql, u: run(sql, u)
told = lambda u, typ: int(run(f"select count(*) from public.notification_events where user_id = '{u}' and type = '{typ}'")[0])
for u in (A, B, E):
    home(u)

print("== the app's layout and the server say the same")
for n in (1, 2, 3):
    run(f"select public._land_open({n})")
out = subprocess.run(["node", "--input-type=module", "-e", "import {islandAt} from './src/features/map/engine/layout.ts'; console.log(JSON.stringify([1,2,3].flatMap(n=>islandAt(n).areas.map(a=>[a.id,a.island,a.kind,a.plots.length]))))"],
                     capture_output=True, text=True, cwd=ROOT.parent)
mine = json.loads(out.stdout)
check("areas, kinds and numbers of plots", mine == js("select jsonb_agg(jsonb_build_array(id, island, kind, plots) order by id) from public.land_areas")[0], (mine, out.stderr[:200]))
run("delete from public.land_areas where island > 1")

print("== the first plot")
m = world(A)
check("the main island is open, nothing is taken, nothing to pay", len(m["areas"]) == 3 and not any(a["taken"] for a in m["areas"]) and m["mine"] is None and m["fee"] == 0, m)
rid = str(uuid.uuid4())
r, e = take(A, "i1-a", 3, 0, rid)
check("an ordinary plot is free", r and r["mine"]["area"] == "i1-a" and r["mine"]["no"] == 3 and r["mine"]["style"] == "own" and coins(A) == 0, (r, e))
check("the same request again changes nothing", take(A, "i1-a", 3, 0, rid)[0]["mine"]["no"] == 3 and world(A)["fee"] == 250)
check("a taken plot is refused", "plot_taken" in take(B, "i1-a", 3, 0)[1])
check("a better place costs coins", "price_changed" in take(B, "i1-b", 1, 0)[1] and "not_enough_coins" in take(B, "i1-b", 1, 500)[1])
check("nothing was taken by that", world(B)["mine"] is None and world(B)["fee"] == 0)
give(B, 3000)
r, e = take(B, "i1-c", 13, 1200)
check("the front row has its own price", r and coins(B) == 1800 and r["coins"] == 1800, (r, e))
check("the ledger says for what", run(f"select amount || (detail->>'land') || (detail->>'no') from public.wallet_transactions where user_id = '{B}' and type = 'store_purchase'")[0] == "-1200i1-c13")
for bad in (("i1-a", 0), ("i1-a", 19), ("i1-z", 1), ("i9-a", 1)):
    check(f"no such plot: {bad}", "not_found" in take(C, *bad, 0)[1])

print("== moving")
r, e = take(B, "i1-a", 5, 250)
check("moving costs the fee and the old plot is free again", r and coins(B) == 1550 and r["areas"][2]["taken"] == [] and 5 in r["areas"][0]["taken"], (r, e))
old = run(f"select detail->>'request' from public.wallet_transactions where user_id = '{B}' and detail->>'land' = 'i1-c'")[0]
check("a paid request cannot be used for another move", old and "invalid_input" in take(B, "i1-c", 13, 1450, old)[1] and coins(B) == 1550)
check("one plot per person", run(f"select count(*) from public.land_claims where owner_id = '{B}'")[0] == "1")
check("the plot I have cannot be bought again", "already_yours" in take(B, "i1-a", 5, 250)[1] and coins(B) == 1550)

print("== at the same moment")
give(C, 1000); give(E, 1000); run(f"insert into public.land_history(owner_id) values ('{C}'), ('{E}')")
with ThreadPoolExecutor(2) as ex:
    two = list(ex.map(lambda u: take(u, "i1-b", 4, 750), (C, E)))
won = [bool(x[0]) for x in two]
check("two want one plot: one gets it", sorted(won) == [False, True] and "plot_taken" in two[won.index(False)][1], two)
check("only the one who got it paid", sorted((coins(C), coins(E))) == [250, 1000], (coins(C), coins(E)))
one = str(uuid.uuid4())
give(F, 5000)
with ThreadPoolExecutor(6) as ex:
    six = list(ex.map(lambda _: take(F, "i1-c", 2, 800, one), range(6)))
check("the same tap sent six times is paid once", all(x[0] for x in six) and coins(F) == 4200, ([x[1] for x in six], coins(F)))
with ThreadPoolExecutor(4) as ex:
    four = list(ex.map(lambda n: take(F, "i1-c", n, 1050), (3, 4, 5, 6)))
check("four different plots at once: each move is paid, one plot stays", run(f"select count(*) from public.land_claims where owner_id = '{F}'")[0] == "1" and coins(F) == 4200 - 1050 * sum(bool(x[0]) for x in four), (four, coins(F)))

print("== who sees what")
p = area(B, "i1-a")[3]
check("a friend sees whose home it is and may visit", p["owner_name"] == "User a" and p["friend"] and p["can_visit"] and p["home"], p)
p = area(F, "i1-a")[3]
check("a stranger sees the owner, may not enter, may knock", p["owner_id"] == A and not p["can_visit"] and p["can_knock"] and p["home"] is None, p)
check("a blocked person sees an unnamed house", area(D, "i1-a")[3] == {"no": 3, "hidden": True}, area(D, "i1-a")[3])
look(A, hidden=True)
check("with a hidden name strangers see the same unnamed house", area(F, "i1-a")[3] == {"no": 3, "hidden": True})
check("friends still see it", area(B, "i1-a")[3]["owner_id"] == A)
look(A, hidden=False)
run(f"update public.user_privacy_settings set profile_visibility = 'private' where user_id = '{A}'")
check("a closed profile is not shown on the map", area(F, "i1-a")[3] == {"no": 3, "hidden": True}, area(F, "i1-a")[3])
run(f"update public.user_privacy_settings set profile_visibility = 'public' where user_id = '{A}'")
check("I always see my own", area(A, "i1-a")[3]["mine"] is True)
check("nobody without an account", "permission denied" in run("select public.land_map()", role="anon")[1])
check("the tables are closed", all("permission denied" in run(f"select 1 from public.{t}", A)[1] for t in ("land_claims", "land_areas", "land_styles", "land_history", "land_style_owners", "home_knocks")))
check("the inner functions are closed", all("permission denied" in run(f"select public.{f}", A)[1] for f in ("land_sweep()", "_land_grow()", "_land_open(2)", f"_land_mine('{B}')")))

print("== the outside")
check("a free style and a colour", look(A, style="villa", roof=4)[0]["style"] == "villa")
check("a special one has to be bought", "not_owned" in look(A, style="castle")[1])
buy = lambda u, s, c: js(f"select public.land_style_buy('{s}', '{uuid.uuid4()}', {c})", u)
before = coins(B)
with ThreadPoolExecutor(3) as ex:
    three = list(ex.map(lambda _: buy(B, "treehouse", 900), range(3)))
check("bought once however often it is tapped", all(x[0] for x in three) and coins(B) == before - 900, (three, coins(B)))
check("then it can be put on", look(B, style="treehouse")[0]["style"] == "treehouse" and area(A, "i1-a")[5]["style"] == "treehouse")
check("wrong price, wrong name, too few coins", "price_changed" in buy(A, "dome", 1)[1] and "not_found" in buy(A, "nothing", 1)[1] and "not_enough_coins" in buy(A, "dome", 1500)[1])
look(A, style="own", mini="'{\"v\":1,\"w\":[]}'::jsonb", mini_version=1)
check("the outline of the own home is shown", area(B, "i1-a")[3]["mini"] == {"v": 1, "w": []} and world(A)["mine"]["mini_version"] == 1)
check("no outline that is none, none that is too large", "invalid_input" in look(A, mini="'[]'::jsonb")[1] and "invalid_input" in look(A, mini="jsonb_build_object('a', repeat('x', 7000))")[1])
check("no colour that does not exist", "invalid_input" in look(A, roof=12)[1])

print("== knocking")
knock = lambda u, o: run(f"select public.home_knock('{o}')", u)
state = lambda u, o: run(f"select public.home_knock_state('{o}')", u)[0]
door = lambda u: js("select public.home_knocks()", u)[0]
answer = lambda u, g, y: run(f"select public.home_answer('{g}', {str(y).lower()})", u)
enter = lambda u, o: js(f"select public.home_enter('{o}')", u)
check("a friend finds the door open", knock(B, A)[0] == "open")
check("a stranger waits, the owner hears it", knock(F, A)[0] == "waiting" and state(F, A) == "waiting" and [g["id"] for g in door(A)] == [F] and told(A, "home_knock") == 1, door(A))
check("a second knock is not a second message", knock(F, A)[0] == "waiting" and told(A, "home_knock") == 1)
check("waiting is not being inside", "home_closed" in enter(F, A)[1])
check("only the owner answers", "not_found" in answer(B, F, True)[1])
answer(A, F, True)
r, e = enter(F, A)
check("let in: the door is open", state(F, A) == "open" and r and r["room_id"] and told(F, "home_door_open") == 1 and not door(A), (r, e))
run(f"update public.home_knocks set until = now() - interval '1 minute' where guest_id = '{F}'")
run(f"select public.leave_room('{r['room_id']}')", F)
check("two hours later it is closed again", "home_closed" in enter(F, A)[1] and state(F, A) == "none")
knock(F, A); answer(A, F, False)
check("refused: quiet for an hour", state(F, A) == "refused" and knock(F, A)[0] == "refused" and told(F, "home_door_open") == 1)
check("a blocked person cannot knock", "home_closed" in knock(D, A)[1])
run("select public.home_knock_setting(false)", A)
check("no knocking when the owner does not want it", "home_closed" in knock(C, A)[1] and area(F, "i1-a")[3]["can_knock"] is False)
run("select public.home_knock_setting(true)", A)
check("nobody home yet: nothing to knock at", "home_closed" in knock(A, D)[1])
run(f"delete from public.home_knocks where guest_id = '{F}'"); knock(F, A); answer(A, F, True)
js("select public.home_settings(null, 'private', null)", A)
check("closing the home takes the opened door back", "home_closed" in enter(F, A)[1])
js("select public.home_settings(null, 'friends', null)", A)
run(f"insert into public.user_restrictions(user_id, kind, reason) values ('{C}','social','testing')")
check("a restricted person takes no land and knocks at no door", "account_restricted" in take(C, "i1-a", 9, 250)[1] and "account_restricted" in knock(C, A)[1])

print("== somebody is at home")
r, _ = enter(B, A)
check("people inside are counted for those who may see the home", area(B, "i1-a")[3]["people"] == 1 and area(F, "i1-a")[3]["people"] == 0)
run(f"select public.leave_room('{r['room_id']}')", B)

print("== long away")
away = lambda u, d: run(f"update public.user_presence set last_seen_at = now() - interval '{d} days' where user_id = '{u}'; insert into public.user_presence(user_id, last_seen_at) values ('{u}', now() - interval '{d} days') on conflict do nothing; update public.land_claims set taken_at = now() - interval '{d} days' where owner_id = '{u}'")
sweep = lambda: run("select public.land_sweep()")
away(B, 80); sweep()
check("80 days: nothing happens", told(B, "land_expiring") == 0)
away(B, 95); sweep(); sweep()
check("after 90 days a message, once", told(B, "land_expiring") == 1 and world(B)["mine"]["warned"] is True)
run(f"update public.land_claims set warned_at = now() - interval '15 days' where owner_id = '{B}'")
run(f"update public.user_presence set last_seen_at = now() where user_id = '{B}'"); sweep()
check("whoever comes back keeps the plot", world(B)["mine"] is not None and world(B)["mine"]["warned"] is False)
away(B, 120); run(f"update public.land_claims set warned_at = now() - interval '15 days' where owner_id = '{B}'"); sweep()
check("otherwise it is free again, the home stays", world(B)["mine"] is None and run(f"select count(*) from public.homes where owner_id = '{B}'")[0] == "1" and told(B, "land_freed") == 1)
check("coming back costs no fee, and only once", world(B)["fee"] == 0 and take(B, "i1-a", 5, 0)[0] and world(B)["fee"] == 250)
check("what was bought is still owned", next(s for s in world(B)["styles"] if s["id"] == "treehouse")["owned"] is True)

print("== giving up, new islands, leaving")
r, e = js("select public.land_leave()", B)
check("a plot can be given up", r and r["mine"] is None and "not_found" in js("select public.land_leave()", B)[1])
for i in range(1, 14):
    x = str(uuid.uuid4())
    run(f"insert into auth.users(id,email,raw_user_meta_data) values('{x}','n{i}@x.co','{{\"username\":\"nbr{i}xx\",\"display_name\":\"N {i}\"}}')")
    no = next(n for n in range(1, 19) if n not in world(x)["areas"][0]["taken"])
    r, e = take(x, "i1-a", no, 0)
    assert r, e
check("the next island opens before the free plots run out", {a["id"] for a in r["areas"]} >= {"i2-a", "i2-b", "i2-c"} and "i3-a" not in {a["id"] for a in r["areas"]}, [a["id"] for a in r["areas"]])
run(f"delete from auth.users where id = '{A}'")
check("a deleted account frees its plot", 3 not in world(B)["areas"][0]["taken"])

print("== rollback")
e = apply(DOWN, "rollback")
check("rolls back", "ERROR" not in e, e)
check("homes still work", js("select public.home_get()", B)[0]["version"] == 1 and js("select public.home_enter()", B)[0] is not None)
e = apply(NEW)
check("applies again", "ERROR" not in e, e)
check("and works", take(B, "i1-a", 1, 0)[0] is not None)
print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
