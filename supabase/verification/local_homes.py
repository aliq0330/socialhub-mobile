# Homes: migration 20270108000000_homes.sql (+ rollback) against a LOCAL throwaway Postgres 16 with every earlier migration applied first.
# Not for production. Users act through their own JWT claim; refusals must come from the DATABASE.
# Setup: createdb -h /tmp -p 5544 -U postgres -T template0 -E UTF8 --locale=C.UTF-8 ho && python3 local_homes.py ho
import json, pathlib, subprocess, sys, uuid
from concurrent.futures import ThreadPoolExecutor

ROOT = pathlib.Path(__file__).resolve().parent.parent
DB = sys.argv[1] if len(sys.argv) > 1 else "ho"
PG = ["psql", "-h", "/tmp", "-p", "5544", "-U", "postgres", "-d", DB, "-At", "-v", "ON_ERROR_STOP=0"]
NEW, DOWN = "20270108000000_homes.sql", "20270108000000_homes.down.sql"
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

U = {n: str(uuid.uuid4()) for n in "abcde"}
for n_, i in U.items():
    run(f"insert into auth.users(id,email,raw_user_meta_data) values('{i}','{n_}@x.co','{{\"username\":\"user_{n_}x\",\"display_name\":\"User {n_}\"}}')")
A, B, C, D, E = (U[n_] for n_ in "abcde")
# B is a friend of A, C and E are strangers, D is blocked by A
run(f"insert into public.friendships(requester_id, addressee_id, status) values ('{A}','{B}','accepted')")
run(f"insert into public.user_blocks(blocker_id, blocked_id) values ('{A}','{D}')")


def plan(items=2, **more):
    d = dict(v=1, plot=dict(w=20, d=20, f=dict(s="grass", c="#ffffff")), base=0.2, levels=[2.8], walls=[], rooms=[], areas=[], stairs=[], roofs=[],
             openings=[dict(id="door1", w="w1", at=1, k="door")], items=[dict(id=f"lamp{i}", k="lamp", x=i) for i in range(items)])
    d.update(more)
    return json.dumps(d)


save = lambda u, base, p=None, name="null", label="null": js(f"select public.home_save({base}, '{p or plan()}'::jsonb, {name}, {label})", u)
get = lambda u, o=None: js(f"select public.home_get({repr(o) if o else 'null'})", u)
enter = lambda u, o=None: js(f"select public.home_enter({repr(o) if o else 'null'})", u)
use = lambda u, o, part, on: js(f"select public.home_use('{o}', '{part}', {str(on).lower()})", u)
settings = lambda u, name="null", access="null", guests="null": js(f"select public.home_settings({name}, {access}, {guests})", u)
leave = lambda u, r: run(f"select public.leave_room('{r}')", u)
host = lambda r: run(f"select host_id from public.virtual_rooms where id = '{r}'")[0]

print("== my home")
check("none yet", get(A) == (None, ""), get(A))
r, e = save(A, 0)
check("the first save makes it, named after me", r and r["version"] == 1 and r["name"] == "User a", (r, e))
check("a second phone without it is refused", "conflict" in save(A, 0)[1])
r, e = save(A, 1, plan(3), "'Evim'")
check("the next save counts up", r and r["version"] == 2 and r["name"] == "Evim", (r, e))
check("an older base is refused, nothing overwritten", "conflict" in save(A, 1, plan(9))[1] and len(get(A)[0]["doc"]["items"]) == 3)
with ThreadPoolExecutor(6) as ex:
    out = list(ex.map(lambda i: save(A, 2, plan(4 + i)), range(6)))
check("six phones at once: one wins", sum(1 for r, _ in out if r) == 1 and sum("conflict" in e for _, e in out) == 5, out)
check("the state before was kept by itself, once", [v["version"] for v in js("select public.home_versions_list()", A)[0]] == [1])
v = get(A)[0]["version"]
for i in range(14):
    r, e = save(A, v + i, plan(2), label=f"'Sürüm {i}'")
vs = js("select public.home_versions_list()", A)[0]
check("twelve named versions stay, the newest", sum(1 for x in vs if x["label"]) == 12 and vs[0]["label"] == "Sürüm 13", vs)
old = [x for x in vs if not x["label"]][0]["id"]
check("an old state can be read", len(js(f"select public.home_version_get('{old}')", A)[0]["items"]) == 2)
check("not by others", "not_found" in js(f"select public.home_version_get('{old}')", B)[1])

print("== bad plans")
v = get(A)[0]["version"]
for name, p, code in [("not an object", "[]", "invalid_input"), ("no walls", plan(walls=None), "invalid_input"), ("no level", plan(levels=[]), "invalid_input"),
                      ("five levels", plan(levels=[3] * 5), "invalid_input"), ("too many things", plan(421), "too_large"), ("a wild id", plan(items_=0, stairs=[dict(id="A b")]), "invalid_input"),
                      ("a huge text", plan(junk="x" * 270000)[:1] + plan(junk="x" * 100000)[1:], "")]:
    if code:
        check(f"refused: {name}", code in save(A, v, p)[1], save(A, v, p))
run("create table if not exists public._t(d jsonb)")
r = run(f"select public._home_check(jsonb_set('{plan()}'::jsonb, '{{junk}}', to_jsonb(repeat('x', 270000))))")[1]
check("refused: larger than 256 kB", "too_large" in r, r)
run("drop table public._t")

print("== the tables themselves")
for t in ("homes", "home_versions", "home_rooms"):
    check(f"{t}: closed to a signed-in person", "permission denied" in run(f"select count(*) from public.{t}", A)[1])
check("signed out: nothing", "permission denied" in run("select public.home_get(null)", role="anon")[1])
check("helpers are not callable", all("permission denied" in run(q, A)[1] for q in (f"select public._home_visible('{A}','{C}')", f"select public._home_prune('{A}')")))

print("== who may see it")
check("friends (the default): a friend yes", get(B, A)[0] and get(B, A)[0]["can_edit"] is False)
check("friends: a stranger no, a blocked person no", all("home_closed" in get(u, A)[1] and "home_closed" in enter(u, A)[1] for u in (C, D)))
settings(A, access="'public'")
check("public: a stranger yes, a blocked person no", get(C, A)[0] and "home_closed" in get(D, A)[1])
check("the list shows it to them only", [h["owner_id"] for h in js("select public.homes_open()", C)[0]] == [A] and js("select public.homes_open()", D)[0] == [])
check("the list carries no plans", "doc" not in js("select public.homes_open()", C)[0][0])
settings(A, access="'private'")
check("private: a friend no, the owner yes", "home_closed" in get(B, A)[1] and get(A)[0]["access"] == "private")
settings(A, access="'friends'")
check("a wrong setting is refused", "invalid_input" in settings(A, access="'all'")[1] and "invalid_input" in settings(A, name="' '")[1])

print("== visits")
r1, e = enter(B, A)
rid = r1 and r1["room_id"]
check("a friend may look in while the owner is out", rid and host(rid) == B, (r1, e))
r2, e = enter(A)
check("the owner comes home to the same room and is its host", r2 and r2["room_id"] == rid and host(rid) == A, (r2, e))
check("the room knows its home", js(f"select public.home_of_room('{rid}')", B)[0]["owner_id"] == A)
check("the plan is not sent again to those who have it", 'doc' not in js(f"select public.home_of_room('{rid}', {get(A)[0]['version']})", B)[0] and 'doc' in js(f"select public.home_of_room('{rid}', 1)", B)[0])
check("a stranger cannot join the room by its id", "not_allowed" in run(f"select public.join_room('{rid}')", C)[1])
check("nor read whose it is", "home_closed" in js(f"select public.home_of_room('{rid}')", C)[1])
run(f"select public.update_room('{rid}', null, null, 'public', null, null)", A)
check("the room cannot be opened to all", run(f"select access from public.virtual_rooms where id = '{rid}'")[0] == "invite")
run(f"update public.user_privacy_settings set allow_invites = 'everyone' where user_id in ('{C}','{E}')")
run(f"insert into public.user_privacy_settings(user_id, allow_invites) values ('{C}','everyone'), ('{E}','everyone') on conflict (user_id) do update set allow_invites = 'everyone'")
run(f"select public.invite_to_room('{rid}', '{C}')", A)
r3, e = enter(C, A)
check("somebody the owner invited comes in", r3 and r3["room_id"] == rid, (r3, e))
leave(A, rid)
h_ = host(rid)
run(f"select public.invite_to_room('{rid}', '{E}')", h_)
check("a guest who holds the room invites nobody", "home_closed" in enter(E, A)[1] and h_ in (B, C))
code = run(f"select code from public.virtual_rooms where id = '{rid}'")[0]
run(f"select public.redeem_room_code('{code}')", E)
check("nor does its code let a stranger in", "not_allowed" in run(f"select public.join_room('{rid}')", E)[1])
run(f"select public.ban_member('{rid}', '{A}', null, null)", h_)
run(f"insert into public.room_bans(room_id, user_id) values ('{rid}','{A}') on conflict do nothing")
r, e = enter(A)
check("nobody locks the owner out", r and r["room_id"] == rid and host(rid) == A, (r, e))

print("== lamps and doors")
r, e = use(B, A, "lamp1", True)
check("a guest switches a lamp", r and r["state"] == {"lamp1": True}, (r, e))
r, e = use(A, A, "door1", True)
check("the owner opens a door; everybody reads both", r and get(B, A)[0]["state"] == {"lamp1": True, "door1": True}, (r, e))
check("what is not there cannot be switched", "not_found" in use(A, A, "lamp77", True)[1] and "invalid_input" in use(A, A, "x y", True)[1])
check("not from outside", "not_in_room" in use(E, A, "lamp1", False)[1])
settings(A, guests="false")
check("the owner can keep it to themselves", "forbidden" in use(B, A, "lamp1", False)[1] and use(A, A, "lamp1", False)[0]["state"]["lamp1"] is False)
settings(A, guests="true")
with ThreadPoolExecutor(6) as ex:
    list(ex.map(lambda k: use(*k), [(A, A, "lamp0", True), (B, A, "lamp1", True), (C, A, "door1", False)]))
check("three hands at once lose nothing", get(A)[0]["state"] == {"lamp0": True, "lamp1": True, "door1": False}, get(A)[0]["state"])
save(A, get(A)[0]["version"], plan(1))
check("what is taken out of the plan leaves the list", get(A)[0]["state"] == {"lamp0": True, "door1": False}, get(A)[0]["state"])

print("== closing the door")
settings(A, access="'private'")
inside = set(run(f"select string_agg(user_id::text, ',') from public.room_participants where room_id = '{rid}' and left_at is null")[0].split(","))
check("friends leave, the invited stay", inside == {A, C}, inside)
check("the old visit is no key", "not_allowed" in run(f"select public.join_room('{rid}')", B)[1])
for u in (A, C):
    leave(u, rid)
check("an empty home closes its room", run(f"select status from public.virtual_rooms where id = '{rid}'")[0] == "closed")
settings(A, access="'friends'")
with ThreadPoolExecutor(2) as ex:
    two = list(ex.map(lambda a: enter(*a), [(A,), (B, A)]))
check("two arrive at once: one room", two[0][0] and two[1][0] and two[0][0]["room_id"] == two[1][0]["room_id"] != rid, two)
check("a home that is not there", "not_found" in enter(B)[1] and "home_closed" in enter(A, B)[1], (enter(B), enter(A, B)))

print("== other rooms and leaving")
r, e = js("select public.create_room('home', 'Oda', 8, 'friends')", E)
run(f"select public.update_room('{r['room_id']}', null, null, 'public', null, null)", E)
check("ordinary rooms are untouched", run(f"select access from public.virtual_rooms where id = '{r['room_id']}'")[0] == "public")
run(f"insert into public.user_restrictions(user_id, kind, reason) values ('{E}','social','testing')")
check("a restricted person cannot publish a home", "account_restricted" in save(E, 0)[1], save(E, 0))
run(f"delete from auth.users where id = '{A}'")
check("a deleted account takes its home along", run(f"select count(*) from public.homes where owner_id = '{A}'")[0] == "0" and run("select count(*) from public.home_versions")[0] == "0")

print("== rollback")
e = apply(DOWN, "rollback")
check("rolls back", "ERROR" not in e, e)
check("rooms still work", js("select public.create_room('home', 'Oda', 8, 'friends')", C)[0] is not None)
e = apply(NEW)
check("applies again", "ERROR" not in e, e)
print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
