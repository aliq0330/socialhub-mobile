# The venues with something to do in them (docs/PLACES.md): migrations 20270215000000 to 20270217000000 (+ rollbacks) against a LOCAL throwaway Postgres 16 with every earlier migration applied first.
# Not for production. Users act through their own JWT claim; refusals must come from the DATABASE.
# Setup: createdb -h /tmp -p 5544 -U postgres -T template0 -E UTF8 --locale=C.UTF-8 pl && python3 local_places.py pl [rooms] [tables] [club] [cinema] [wedding]
# A database that already holds every earlier migration (createdb -T <that one>) is used as it is, which saves the slow part.
import json, pathlib, subprocess, sys, uuid

ROOT = pathlib.Path(__file__).resolve().parent.parent
DB = sys.argv[1] if len(sys.argv) > 1 else "pl"
PARTS = sys.argv[2:] or ["rooms", "tables", "club", "cinema", "wedding"]
PG = ["psql", "-h", "/tmp", "-p", "5544", "-U", "postgres", "-d", DB, "-At", "-v", "ON_ERROR_STOP=0"]
NEW = ["20270215000000_open_rooms.sql", "20270216000000_places.sql", "20270217000000_weddings.sql"]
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


def one(sql):
    return run(sql)[0]


def check(name, cond, info=""):
    global passed, failed
    passed, failed = passed + bool(cond), failed + (not cond)
    print("  PASS" if cond else "  FAIL", name, "" if cond else str(info)[:600])


def refused(name, code, sql, user):
    e = run(sql, user)[1]
    check(name, code in e, e or "nothing was refused")


def apply(f, folder="migrations"):
    return run("", file=ROOT / folder / f)[1]


if one("select to_regclass('public.virtual_rooms') is null") == "t":
    for f in ("shim.sql", "shim_realtime.sql", "shim_chat.sql"):
        apply(f, "verification")
    run("do $$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if; end $$;"
        "grant usage on schema public to service_role")
    for m in sorted(p.name for p in (ROOT / "migrations").glob("*.sql")):
        if m < NEW[0]:
            e = apply(m)
            assert "ERROR" not in e, (m, e)

U = {n: str(uuid.uuid4()) for n in ("ali", "bora", "cem", "dila", "ece")}
for n, i in U.items():
    run(f"insert into auth.users (id, email, raw_user_meta_data) values ('{i}', '{i[:8]}@t.local', '{{\"username\": \"{n}_{i[:6]}\", \"display_name\": \"{n.title()}\"}}')")
ali, bora, cem, dila, ece = U.values()


def friends(a, b):
    run(f"insert into public.friendships (requester_id, addressee_id, status, responded_at) values ('{a}','{b}','accepted',now())")


def coins(u, n):
    run(f"select public._economy_ensure_user('{u}'); select public._wallet_apply('{u}', {n}, 'admin_adjustment', null, '{uuid.uuid4()}')")


balance = lambda u: int(one(f"select balance from public.wallets where user_id = '{u}'") or 0)
session = lambda u, r: one(f"select session_id from public.room_participants where room_id = '{r}' and user_id = '{u}' and left_at is null")
beat = lambda u, r: js(f"select public.heartbeat_room('{r}', nullif('{session(u, r)}', '')::uuid)", u)
friends(ali, bora)
friends(ali, cem)

print("== apply")
old = js("select public.create_room('cafe', 'Eski oda', 10)", dila)[0]
files = [f for f in NEW if (ROOT / "migrations" / f).exists()]
for f in files + files:
    e = apply(f)
    check(f"{f} applies", "ERROR" not in e, e)

if "rooms" in PARTS:
    print("== rooms")
    if old:
        check("a room opened for nothing before gets one more hour", one(f"select kind = 'private' and expires_at > now() from public.virtual_rooms where id = '{old['room_id']}'") == "t")
    a = js("select public.quick_join('cafe')", ali)[0]
    b = js("select public.quick_join('cafe')", bora)[0]
    room = a["room_id"]
    check("two people who go in meet in the same open room", a and b and room == b["room_id"], (a, b))
    check("an open room belongs to nobody and has a number", one(f"select host_id is null and kind = 'open' and number = 1 and name = 'Kafe 1' from public.virtual_rooms where id = '{room}'") == "t")
    h = beat(ali, room)[0]
    check("the heartbeat says kind and clock", h and h["kind"] == "open" and h["expires_at"] is None and h["host_id"] is None and "now" in h, h)
    refused("nobody can close it", "forbidden", f"select public.close_room('{room}')", ali)
    refused("nobody can rename it", "forbidden", f"select public.update_room('{room}', 'Benim')", ali)
    one(f"update public.virtual_rooms set max_capacity = 2 where id = '{room}'")
    c = js("select public.quick_join('cafe')", cem)[0]
    check("a full room opens the next one", c and c["room_id"] != room and one(f"select number from public.virtual_rooms where id = '{c['room_id']}'") == "2", c)
    one(f"update public.virtual_rooms set max_capacity = 25 where id = '{room}'")
    e2 = js("select public.quick_join('cafe')", ece)[0]
    check("a stranger lands in the fullest room", e2 and e2["room_id"] == room, e2)
    page = js("select public.room_page('cafe')", cem)[0]["value"]
    check("the page of rooms names kind, number and owner", page and all(k in page["rooms"][0] for k in ("kind", "number", "expires_at", "closing_at", "owner_id")), page)
    run(f"select public.leave_room('{c['room_id']}')", cem)
    check("an empty open room goes away", one(f"select status from public.virtual_rooms where id = '{c['room_id']}'") == "closed")
    run(f"insert into public.user_blocks (blocker_id, blocked_id) values ('{dila}', '{ece}')")
    d = js("select public.quick_join('cafe')", dila)[0]
    check("somebody I blocked does not keep me out", d is not None, d)
    run(f"select public.leave_room('{d['room_id']}')", dila)

    print("== private rooms")
    prices = js("select public.place_price_list()", ali)[0]
    check("prices are told", prices and prices["room_1"] == 100 and prices["room_3"] == 250, prices)
    k = str(uuid.uuid4())
    priv = lambda who, key, hours=1, price=100, access="friends", venue="cafe": js(f"select public.open_private_room('{venue}', 'Bizim oda', 10, '{access}', {hours}, '{key}', {price})", who)
    refused("without coins no room", "not_enough_coins", f"select public.open_private_room('cafe', 'Oda', 10, 'friends', 1, '{k}', 100)", ali)
    check("the refusal leaves nothing behind", one(f"select count(*) from public.virtual_rooms where owner_id = '{ali}'") == "0")
    coins(ali, 1000)
    refused("a price the app did not show is not taken", "price_changed", f"select public.open_private_room('cafe', 'Oda', 10, 'friends', 1, '{k}', 90)", ali)
    refused("a venue that is shut opens no room", "venue_closed", f"select public.open_private_room('park', 'Oda', 10, 'friends', 1, '{k}', 100)", ali)
    refused("nor an open one", "venue_closed", "select public.quick_join('beach')", ali)
    p1, err = priv(ali, k)
    check("a private room opens", p1 is not None, err)
    prid = p1["room_id"]
    check("it is paid once", balance(ali) == 900, balance(ali))
    p2, err = priv(ali, k)
    check("the same request again is the same room, not paid twice", p2 and p2["room_id"] == prid and balance(ali) == 900, (p2, err, balance(ali)))
    refused("one private room at a time", "too_many_rooms", f"select public.open_private_room('cafe', 'Oda', 10, 'friends', 1, '{uuid.uuid4()}', 100)", ali)
    j, err = js(f"select public.join_room('{prid}')", bora)
    check("a friend comes in", j is not None, err)
    refused("a stranger does not", "not_allowed", f"select public.join_room('{prid}')", dila)
    run(f"select public.leave_room('{prid}')", ali)
    check("while the owner is away a guest holds the room", one(f"select host_id from public.virtual_rooms where id = '{prid}'") == bora)
    j, err = js(f"select public.join_room('{prid}')", ali)
    check("the owner always gets back in and is the host again", j and j["host_id"] == ali, (j, err))
    run(f"select public.leave_room('{prid}')", bora)
    run(f"select public.leave_room('{prid}')", ali)
    check("an empty paid room waits for its owner", one(f"select status || (host_id = '{ali}')::text from public.virtual_rooms where id = '{prid}'") == "opentrue")
    js(f"select public.join_room('{prid}')", ali)
    js(f"select public.join_room('{prid}')", bora)
    ek = str(uuid.uuid4())
    t1 = js(f"select public.extend_room('{prid}', 1, '{ek}', 100)", ali)[0]
    t2 = js(f"select public.extend_room('{prid}', 1, '{ek}', 100)", ali)[0]
    check("more time is paid once", t1 and t2 and t1["expires_at"] == t2["expires_at"] and balance(ali) == 800, (t1, t2, balance(ali)))
    refused("a guest cannot pay for more", "forbidden", f"select public.extend_room('{prid}', 1, '{uuid.uuid4()}', 100)", bora)
    js(f"select public.extend_room('{prid}', 3, '{uuid.uuid4()}', 250)", ali)
    refused("six hours are the most", "room_too_long", f"select public.extend_room('{prid}', 3, '{uuid.uuid4()}', 250)", ali)

    print("== the time is up")
    table = lambda who, game="fourup": js(f"select to_jsonb(public.game_create_venue_room('{prid}', '{game}', 'Masa'))", who)
    run_t, err = table(ali)
    check("a table opens while there is time", run_t is not None, err)
    wait_t, err = table(bora)
    run(f"select public.game_join_venue_room('{run_t}')", bora)
    run(f"select public.game_set_ready('{run_t}', true)", bora)
    st = run(f"select public.game_start('{run_t}')", ali)[1]
    check("the match runs", one(f"select status from public.game_rooms where id = '{run_t}'") == "in_progress", st)
    one(f"update public.virtual_rooms set expires_at = now() - interval '1 second' where id = '{prid}'")
    refused("no further table", "room_time_up", f"select public.game_create_venue_room('{prid}', 'fourup', 'Masa')", ali)
    h = beat(ali, prid)[0]
    check("while a match runs the room stays", h and h["status"] == "open" and h["closing_at"] is None, h)
    check("a table that only waited is gone", one(f"select status from public.game_rooms where id = '{wait_t}'") == "cancelled")
    run(f"select public.game_leave_room('{run_t}')", ali)
    run(f"select public.game_leave_room('{run_t}')", bora)
    check("the match is over", one(f"select status from public.game_rooms where id = '{run_t}'") != "in_progress", one(f"select status from public.game_rooms where id = '{run_t}'"))
    check("three minutes after the match the room closes", one(f"select closing_at between now() + interval '2 minutes 50 seconds' and now() + interval '3 minutes' from public.virtual_rooms where id = '{prid}'") == "t")
    h = beat(ali, prid)[0]
    check("the app hears of it", h and h["closing_at"], h)
    one(f"update public.virtual_rooms set closing_at = now() - interval '1 second' where id = '{prid}'")
    h, err = beat(ali, prid)
    check("then it is shut", one(f"select status from public.virtual_rooms where id = '{prid}'") == "closed", (h, err))
    check("and everybody is out", one(f"select count(*) from public.room_participants where room_id = '{prid}' and left_at is null") == "0")
    k2 = str(uuid.uuid4())
    was = balance(ali)
    p3, err = js(f"select public.create_room('cafe', 'Eski uygulama', 10)", ali)
    check("an older app pays for an hour too", p3 and balance(ali) == was - 100, (p3, err, balance(ali)))
    one(f"update public.virtual_rooms set expires_at = now() - interval '1 second' where id = '{p3['room_id']}'")
    beat(ali, p3["room_id"])
    check("without a match the three minutes start at once", one(f"select closing_at is not null from public.virtual_rooms where id = '{p3['room_id']}'") == "t")
    js(f"select public.extend_room('{p3['room_id']}', 1, '{uuid.uuid4()}', 100)", ali)
    check("more time stops the closing", one(f"select closing_at is null and expires_at > now() from public.virtual_rooms where id = '{p3['room_id']}'") == "t")
    run(f"select public.leave_room('{p3['room_id']}')", ali)
    one(f"update public.virtual_rooms set expires_at = now() - interval '1 second' where id = '{p3['room_id']}'")
    js("select public.room_page('cafe')", bora)
    one(f"update public.virtual_rooms set closing_at = now() - interval '1 second' where id = '{p3['room_id']}'")
    js("select public.room_page('cafe')", bora)
    check("a list sweeps an empty room whose time is up", one(f"select status from public.virtual_rooms where id = '{p3['room_id']}'") == "closed")
    for fn in ("_open_private(uuid,text,text,integer,text,text,integer,uuid,integer,jsonb)", "_place_pay(uuid,text,integer,text,jsonb)", "_shut_room(uuid)", "_room_clock(uuid)", "_sweep_rooms(text)"):
        check(f"{fn.split('(')[0]} is not callable from outside", one(f"select has_function_privilege('authenticated', 'public.{fn}', 'execute')") == "f")
    check("tables are closed to clients", "permission denied" in run("select * from public.venue_doors", ali)[1] and "permission denied" in run("update public.place_prices set price = 0", ali)[1])

# <<parts>>

print("== rollback")
for f in reversed(files):
    e = apply(f.replace(".sql", ".down.sql"), "rollback")
    check(f"{f} rolls back", "ERROR" not in e, e)
free = js("select public.create_room('cafe', 'Bedava', 10)", ece)
check("afterwards rooms are free again", free[0] is not None, free[1])
for f in files:
    e = apply(f)
    check(f"{f} applies again", "ERROR" not in e, e)
print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
