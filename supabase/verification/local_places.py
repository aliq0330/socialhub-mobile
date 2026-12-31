# The venues with something to do in them (docs/PLACES.md): migrations 20270215000000 to 20270219000000 and 20270301000000 (+ rollbacks) against a LOCAL throwaway Postgres 16 with every earlier migration applied first.
# Not for production. Users act through their own JWT claim; refusals must come from the DATABASE.
# Setup: createdb -h /tmp -p 5544 -U postgres -T template0 -E UTF8 --locale=C.UTF-8 pl && python3 local_places.py pl [rooms] [tables] [club] [cinema] [wedding]
# A database that already holds every earlier migration (createdb -T <that one>) is used as it is, which saves the slow part.
import json, pathlib, subprocess, sys, uuid

ROOT = pathlib.Path(__file__).resolve().parent.parent
DB = sys.argv[1] if len(sys.argv) > 1 else "pl"
PARTS = sys.argv[2:] or ["rooms", "tables", "club", "cinema", "youtube", "wedding"]
PG = ["psql", "-h", "/tmp", "-p", "5544", "-U", "postgres", "-d", DB, "-At", "-v", "ON_ERROR_STOP=0"]
NEW = ["20270215000000_open_rooms.sql", "20270216000000_places.sql", "20270217000000_weddings.sql", "20270218000000_cinema_youtube.sql", "20270219000000_cafe_tables.sql", "20270301000000_wedding_steps.sql", "20270314000000_month_end_anniversary.sql"]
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
    seen, err = js(f"select to_jsonb(x) from (select kind, number, owner_id, expires_at, closing_at from public.virtual_rooms where id = '{room}') x", ali)
    check("a signed-in person reads kind, number, owner and clock of a room", seen and seen["kind"] == "open", err)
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
    h, err = js("select public.create_room('home', 'Evim', 10, 'friends')", dila)
    check("a room in the house stays free and without a clock", h is not None and balance(dila) == 0 and one(f"select kind = 'free' and expires_at is null from public.virtual_rooms where id = '{h['room_id']}'") == "t", err)
    run(f"select public.leave_room('{h['room_id']}')", dila)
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


def enter(venue, *who):
    rid = None
    for u in who:
        rid = js(f"select public.quick_join('{venue}')", u)[0]["room_id"]
    return rid


def leave(rid, *who):
    for u in who:
        run(f"select public.leave_room('{rid}')", u)


if "tables" in PARTS:
    print("== tables")
    cafe = enter("cafe", ali, bora, cem, dila, ece)
    play = lambda u, spot, r=None: js(f"select public.place_play('{r or cafe}', '{spot}')", u)
    tables = lambda u, r=None: {t["spot"]: t for t in js(f"select public.place_tables('{r or cafe}')", u)[0]}
    spots = one("select string_agg(spot || ':' || game_id || ':' || seats, ' ' order by spot) from public.place_spots where venue_id = 'cafe'")
    check("the café has four okey tables and three for backgammon", spots == "okey:okey:4 okey-b:okey:4 okey-c:okey:4 okey-d:okey:4 tavla-a:backgammon:2 tavla-b:backgammon:2 tavla-c:backgammon:2", spots)
    check("a table that is gone cannot be opened", play(ali, "tavla-e")[0] is None and "not_found" in play(ali, "tavla-e")[1])
    d2, err = play(dila, "okey-d")
    check("one of the new okey tables opens", d2 and d2["game"] == "okey" and d2["status"] == "waiting", (d2, err))
    run(f"select public.game_leave_room('{d2['room']}')", dila)
    a, err = play(ali, "tavla-a")
    check("the first one opens the table", a and a["status"] == "waiting" and a["game"] == "backgammon", (a, err))
    t = tables(bora)
    check("everybody sees who waits there", t.get("tavla-a") and t["tavla-a"]["players"] == [ali] and t["tavla-a"]["max"] == 2, t)
    check("sitting down twice changes nothing", play(ali, "tavla-a")[0]["room"] == a["room"])
    b, err = play(bora, "tavla-a")
    check("the second one fills it and the match starts by itself", b and b["status"] == "in_progress" and b["room"] == a["room"], (b, err))
    w, err = play(cem, "tavla-a")
    check("the third one watches", w and w["watching"] is True and w["room"] == a["room"], (w, err))
    check("watchers are counted", tables(ali)["tavla-a"]["watching"] == 1)
    o1 = play(cem, "okey")[0]
    play(dila, "okey")
    check("okey waits for four", tables(ali)["okey"]["status"] == "waiting" and len(tables(ali)["okey"]["players"]) == 2, tables(ali))
    refused("only the host begins early", "not_allowed", f"select public.place_start('{cafe}', 'okey')", dila)
    st, err = run(f"select public.place_start('{cafe}', 'okey')", cem)
    check("the host may begin with two", st == o1["room"] and tables(ali)["okey"]["status"] == "in_progress", (st, err))
    e1 = play(ece, "tavla-b")[0]
    e2 = play(ece, "tavla-c")[0]
    check("sitting down elsewhere clears the old table", one(f"select status from public.game_rooms where id = '{e1['room']}'") == "cancelled" and e2["status"] == "waiting")
    run(f"select public.place_stand_up('{cafe}')", ece)
    check("standing up clears it too", "tavla-c" not in tables(ali), tables(ali))
    e3 = play(ece, "tavla-c")[0]
    one(f"update public.game_room_participants set last_seen_at = now() - interval '2 minutes' where room_id = '{e3['room']}'")
    check("somebody who has gone does not hold a table", "tavla-c" not in tables(ali))
    refused("a table that is not there", "not_found", f"select public.place_play('{cafe}', 'race')", ali)
    other = enter("game-arcade", ece)
    refused("from outside nobody sits down", "not_in_venue", f"select public.place_play('{cafe}', 'okey')", ece)

    print("== records")
    finish = lambda rid, scores: run(f"update public.game_sessions set state = state - 'winners' || jsonb_build_object('scores', '{json.dumps(scores)}'::jsonb) where room_id = '{rid}' and status = 'in_progress'; select public._game_finish(id) from public.game_sessions where room_id = '{rid}' and status = 'in_progress'")
    finish(a["room"], {ali: 3, bora: 1})
    bd = {g["game"]: g for g in js("select public.place_board('cafe')", bora)[0]}
    check("the winner of the week stands on the board", bd["backgammon"]["rows"][0]["person"]["id"] == ali and bd["backgammon"]["rows"][0]["value"] == 1 and bd["backgammon"]["metric"] == "wins", bd)
    for _ in range(2):
        x = play(bora, "tavla-c")[0]
        play(ali, "tavla-c")
        finish(x["room"], {bora: 3, ali: 0})
    bd = {g["game"]: g for g in js("select public.place_board('cafe')", ali)[0]}
    check("more wins take the first place", bd["backgammon"]["rows"][0]["person"]["id"] == bora and bd["backgammon"]["mine"] == {"value": 1, "rank": 2}, bd)
    check("the one who lost it hears of it once", one(f"select count(*) from public.notification_events where user_id = '{ali}' and type = 'place_record_beaten'") == "1")
    leave(cafe, ali, bora, cem, dila)
    arc = enter("game-arcade", ali, bora, cem)
    x = play(ali, "tv", arc)[0]
    play(bora, "tv", arc)
    run(f"select public.place_start('{arc}', 'tv')", ali)
    finish(x["room"], {ali: 90, bora: 120})
    bd = {g["game"]: g for g in js("select public.place_board('game-arcade')", ali)[0]}
    check("a machine keeps the best score of each person", [r["value"] for r in bd["bowling"]["rows"]] == [120, 90] and bd["bowling"]["metric"] == "score", bd["bowling"])
    x = play(ali, "race", arc)[0]
    play(bora, "race", arc)
    st = run(f"select public.place_start('{arc}', 'race')", ali)
    run(f"update public.game_sessions set state = jsonb_set(state, '{{runs}}', '{json.dumps({ali: {'status': 'finished', 'time_ms': 91000}, bora: {'status': 'finished', 'time_ms': 88000}})}'::jsonb) where room_id = '{x['room']}'")
    finish(x["room"], {ali: 1, bora: 2})
    bd = {g["game"]: g for g in js("select public.place_board('game-arcade')", ali)[0]}
    check("the racing seats keep the fastest time", [r["value"] for r in bd["racing"]["rows"]] == [88000, 91000] and bd["racing"]["mine"]["rank"] == 2, (st, bd["racing"]))

    print("== treats")
    coins(ali, 50)
    was = balance(ali)
    k = str(uuid.uuid4())
    treat = f"select public.place_treat('{arc}', 'treat_soda', '{bora}', '{k}', 6)"
    e = run(treat, ali)[1] + run(treat, ali)[1]
    check("a treat is paid once", balance(ali) == was - 6 and not e, (e, balance(ali)))
    check("the friend gets no coins", one(f"select count(*) from public.wallet_transactions where user_id = '{bora}' and idempotency_key like 'treat:%'") == "0")
    refused("nobody is treated who is not here", "not_found", f"select public.place_treat('{arc}', 'treat_soda', '{dila}', '{uuid.uuid4()}', 6)", ali)
    refused("a room's price is not a treat", "invalid_settings", f"select public.place_treat('{arc}', 'room_1', '{bora}', '{uuid.uuid4()}', 100)", ali)
    p = js(f"select public.open_private_room('cafe', 'Masa', 10, 'friends', 1, '{uuid.uuid4()}', 100)", cem)[0]
    coins(cem, 500)
    leave(arc, cem)
    p = js(f"select public.open_private_room('cafe', 'Masa', 10, 'friends', 1, '{uuid.uuid4()}', 100)", cem)[0]["room_id"]
    play(cem, "tavla-a", p)
    one(f"update public.virtual_rooms set expires_at = now() - interval '1 second' where id = '{p}'")
    refused("when the time is up no table can be taken", "room_time_up", f"select public.place_play('{p}', 'tavla-b')", cem)
    leave(p, cem)
    leave(arc, ali, bora, ece)

if "club" in PARTS:
    print("== night club")
    club = enter("nightclub", ali, bora, cem)
    now = lambda u: js(f"select public.club_now('{club}')", u)[0]
    do = lambda u, act, v=None: js(f"select public.club_do('{club}', '{act}', {'null' if v is None else chr(39) + json.dumps(v) + chr(39) + '::jsonb'})", u)
    n1, n2 = now(ali), now(bora)
    check("without a DJ the house radio plays, the same for everybody", n1["dj"] is None and n1["track"] and n1["track"] == n2["track"] and n1["started_at"] == n2["started_at"], (n1, n2))
    check("the radio follows the clock", one("select bool_and(n = 1) from (select g, (select count(*) from public._club_radio(now() + g * interval '37 seconds') r where r.started_at <= now() + g * interval '37 seconds' and r.ends_at > now() + g * interval '37 seconds') as n from generate_series(0, 200) g) x") == "t")
    d, err = do(ali, "join", ["voltaic", "realizer", "brain_dance"])
    check("the first one at the desk plays at once", d and d["dj"]["id"] == ali and d["track"] == "voltaic" and d["set_left"] == 2, (d, err))
    do(bora, "join", ["ethernight_club"])
    check("the next one waits", [q["id"] for q in now(cem)["queue"]] == [ali, bora])
    refused("nobody else turns the knobs", "not_allowed", f"select public.club_do('{club}', 'light', '3')", bora)
    refused("nobody likes himself", "not_allowed", f"select public.club_do('{club}', 'like')", ali)
    refused("only tracks of the house", "invalid_settings", f"select public.club_do('{club}', 'join', '[\"x\"]')", cem)
    check("light and fog", do(ali, "light", 3)[0]["light"] == 3 and do(ali, "fog", True)[0]["fog"] is True)
    check("hands up", do(ali, "hands")[0]["hands_at"] is not None)
    refused("not all the time", "rate_limited", f"select public.club_do('{club}', 'hands')", ali)
    do(bora, "like")
    do(bora, "like")
    x = do(cem, "like")[0]
    check("one heart per person and track, half the hall makes it go wild", x["likes"] == 2 and x["burst_at"] and x["dj_likes"] == 2, x)
    over = lambda: one(f"update public.club_state set started_at = now() - interval '130 seconds', ends_at = now() - interval '1 second' where room_id = '{club}'")
    over()
    check("then the second track, with new hearts", now(cem)["track"] == "realizer" and now(cem)["likes"] == 0 and now(cem)["set_left"] == 1)
    over()
    now(cem)
    over()
    x = now(cem)
    check("after three tracks the next one plays and the first queues again", x["dj"]["id"] == bora and [q["id"] for q in x["queue"]] == [bora, ali], x)
    over()
    check("round and round", now(cem)["dj"]["id"] == ali)
    check("skip", do(ali, "skip")[0]["track"] == "realizer")
    leave(club, ali)
    check("a DJ who leaves hands over", now(cem)["dj"]["id"] == bora)
    x = do(bora, "leave")[0]
    check("the last one gives the desk back to the radio", x["dj"] is None and x["track"], x)
    check("hearts stay with the DJ", one(f"select likes || '/' || plays from public.club_djs where user_id = '{ali}'").startswith("2/"))
    refused("only in a club", "not_in_venue", f"select public.club_now('{club}')", dila)
    leave(club, bora, cem)

if "cinema" in PARTS:
    print("== cinema")
    hall = enter("cinema-hall", ali, bora)
    see = lambda u, r=None: js(f"select public.cinema_now('{r or hall}')", u)[0]
    a, b = see(ali), see(bora)
    check("the programme is the same for everybody", a["film"] == b["film"] and a["starts_at"] == b["starts_at"] and len(a["next"]) in (6, 7), a)
    check("at every moment there is a show, one after another without a gap", one(
        "select bool_and(ok) from (select g, (select count(distinct film) = 6 and min(starts_at) <= t and bool_and(gap is null or gap between interval '4 minutes' and interval '5 minutes') from (select p.*, lead(starts_at) over (order by starts_at) - ends_at as gap from public._cinema_programme(t) p) q) as ok"
        " from (select g, timestamptz '2026-12-27 10:00:00+00' + g * interval '97 seconds' as t from generate_series(0, 120) g) z) y") == "t")
    refused("nobody changes a public programme", "not_allowed", f"select public.cinema_choose('{hall}', 'sintel', 1)", ali)
    check("no stub at the door", run(f"select public.cinema_stub('{hall}')", ali)[0] == "f")
    leave(hall, ali, bora)
    coins(ali, 500)
    pr = js(f"select public.open_private_room('cinema-hall', 'Film', 10, 'friends', 1, '{uuid.uuid4()}', 100)", ali)[0]["room_id"]
    js(f"select public.join_room('{pr}')", bora)
    check("a private hall is empty first", see(bora, pr)["film"] is None, see(bora, pr))
    refused("a guest does not choose", "not_allowed", f"select public.cinema_choose('{pr}', 'sintel', 1)", bora)
    x, err = js(f"select public.cinema_choose('{pr}', 'sintel', 0)", ali)
    check("the host does", x and x["film"] == "sintel" and see(bora, pr)["film"] == "sintel", (x, err))
    one(f"update public.cinema_shows set starts_at = now() - interval '800 seconds' where room_id = '{pr}'")
    one(f"update public.room_participants set joined_at = now() - interval '900 seconds' where room_id = '{pr}' and user_id = '{ali}'")
    check("who has seen the film gets the stub, once", [run(f"select public.cinema_stub('{pr}')", ali)[0] for _ in range(2)] == ["t", "f"])
    check("who came for the end does not", run(f"select public.cinema_stub('{pr}')", bora)[0] == "f")
    refused("no stub, no stars", "not_allowed", "select public.cinema_rate('sintel', 5)", bora)
    run("select public.cinema_rate('sintel', 4)", ali)
    x = see(bora, pr)
    check("stars are shown to everybody", x["stars"]["sintel"]["count"] == 1 and float(x["stars"]["sintel"]["mean"]) == 4 and x["tickets"] == {}, x)
    js(f"select public.cinema_choose('{pr}', null)", ali)
    check("the host takes the film off", see(bora, pr)["film"] is None)
    leave(pr, ali, bora)

if {"tables", "club", "cinema"} & set(PARTS):
    for fn in ("_place_start(uuid)", "_place_clean(uuid)", "_club_advance(uuid,boolean)", "_club_json(uuid,uuid)", "_cinema_show(uuid)", "_place_emit(uuid,text,jsonb)"):
        check(f"{fn.split('(')[0]} is not callable from outside", one(f"select has_function_privilege('authenticated', 'public.{fn}', 'execute')") == "f")
    check("tables are closed to clients", all("permission denied" in run(f"select * from public.{t}", ali)[1] for t in ("place_spots", "place_records", "club_state", "club_queue", "club_djs", "cinema_tickets", "cinema_shows")))

if "youtube" in PARTS:
    print("== youtube in a private cinema")
    coins(ali, 500)
    hall = enter("cinema-hall", ali)
    video = lambda r, act, value, u=ali: f"select public.cinema_video('{r}', '{act}', '{json.dumps(value)}')"
    do = lambda r, act, value={}, u=ali: js(video(r, act, value), u)
    see = lambda u, r: js(f"select public.cinema_now('{r}')", u)[0]
    V = [{"video": f"abcdefghij{i}", "title": f"Film {i}", "channel": "Kanal"} for i in range(10)]
    refused("not in the open hall", "not_allowed", video(hall, "add", V[0]), ali)
    leave(hall, ali)
    # one private room each at a time: those of the parts before are over
    one(f"update public.virtual_rooms set status = 'closed', closed_at = now() where host_id = '{ali}' and status <> 'closed'")
    yt = js(f"select public.open_private_room('cinema-hall', 'Video', 10, 'friends', 1, '{uuid.uuid4()}', 100)", ali)
    check("the private hall opens", yt[0] is not None, yt[1])
    yt = yt[0]["room_id"]
    js(f"select public.join_room('{yt}')", bora)
    for act in ("add", "play", "first", "remove", "next", "clear", "pause", "resume", "seek", "broken", "nonsense"):
        refused(f"a guest cannot {act}", "not_allowed", video(yt, act, V[0]), bora)
    refused("nobody from outside", "not_in_venue", video(yt, "add", V[0]), cem)
    for bad in ({"video": "https://x", "title": "a"}, {"video": "abcdefghij1", "title": "  "}, {"video": "abcdefghij12", "title": "a"}, {}):
        refused(f"nothing but a video with a name: {bad}", "invalid_settings", video(yt, "add", bad), ali)
    x, err = do(yt, "add", V[0])
    check("the first video begins at once", x and x["video"]["video"] == V[0]["video"] and x["video"]["playing"] and x["video"]["at"] < 2 and x["list"] == [], (x, err))
    for v in V[1:5]:
        x, err = do(yt, "add", v)
    check("the others wait in their order", [y["title"] for y in x["list"]] == ["Film 1", "Film 2", "Film 3", "Film 4"] and x["video"]["title"] == "Film 0", x)
    check("the guest sees the same", (lambda g: g["video"]["item"] == x["video"]["item"] and len(g["list"]) == 4)(see(bora, yt)))
    first = x["video"]["item"]
    x, _ = do(yt, "first", {"item": x["list"][2]["item"]})
    x, _ = do(yt, "remove", {"item": x["list"][3]["item"]})
    check("moved up, taken out", [y["title"] for y in x["list"]] == ["Film 3", "Film 1", "Film 2"], x["list"])
    x, _ = do(yt, "pause", {"item": first, "at": 42.5})
    one(f"update public.cinema_screens set stamp = now() - interval '100 seconds' where room_id = '{yt}'")
    check("a pause holds the moment", (lambda v: v["playing"] is False and v["at"] == 42.5)(see(bora, yt)["video"]))
    x, _ = do(yt, "resume", {"item": first})
    one(f"update public.cinema_screens set stamp = now() - interval '10 seconds' where room_id = '{yt}'")
    check("then it runs on for everybody", 52 <= see(bora, yt)["video"]["at"] <= 55)
    x, _ = do(yt, "seek", {"item": first, "at": 300})
    check("the host jumps, all jump", 300 <= see(bora, yt)["video"]["at"] < 303 and x["video"]["playing"])
    x, _ = js(video(yt, "length", {"item": first, "seconds": 600}), bora)
    check("a guest's phone may say how long it is, first", x["video"]["seconds"] == 600, x)
    x, _ = js(video(yt, "length", {"item": first, "seconds": 5}), bora)
    check("but not again", x["video"]["seconds"] == 600)
    x, _ = do(yt, "length", {"item": first, "seconds": 610.4})
    check("the host's word counts more", x["video"]["seconds"] == 610)
    refused("no nonsense as a length", "invalid_settings", video(yt, "length", {"item": first, "seconds": -4}), ali)
    one(f"update public.cinema_screens set at_s = 620, stamp = now() where room_id = '{yt}'")
    x = see(bora, yt)
    check("at its end the next one comes by itself", x["video"]["title"] == "Film 3" and x["video"]["at"] < 2 and x["video"]["seconds"] is None and len(x["list"]) == 2, x)
    x, _ = do(yt, "pause", {"item": first, "at": 1})
    x, _ = do(yt, "broken", {"item": first})
    check("an answer about the old one is ignored", x["video"]["title"] == "Film 3" and x["video"]["playing"])
    x, _ = do(yt, "broken", {"item": x["video"]["item"]})
    check("one that cannot be shown is skipped", x["video"]["title"] == "Film 1")
    x, _ = do(yt, "play", {"item": x["list"][0]["item"]})
    check("the host picks one from the list", x["video"]["title"] == "Film 2" and x["list"] == [])
    for i in range(20):
        x, err = do(yt, "add", V[i % 10])
    check("twenty wait at most", len(x["list"]) == 20)
    refused("not one more", "video_list_full", video(yt, "add", V[0]), ali)
    js(f"select public.cinema_choose('{yt}', 'sintel', 0)", ali)
    x = see(bora, yt)
    check("a film takes the screen, the list stays", x["film"] == "sintel" and x["video"] is None and len(x["list"]) == 20, x)
    x, _ = do(yt, "next")
    check("and the list takes it back", x["film"] is None and x["video"]["title"] == "Film 0" and len(x["list"]) == 19)
    # the time of the room
    it = x["video"]["item"]
    do(yt, "length", {"item": it, "seconds": 3000})
    one(f"update public.virtual_rooms set expires_at = now() - interval '1 second' where id = '{yt}'")
    beat(ali, yt)
    closing = lambda: one(f"select closing_at is not null from public.virtual_rooms where id = '{yt}'")
    check("time over: the video that runs goes on", closing() == "f")
    refused("nothing new", "room_time_up", video(yt, "add", V[0]), ali)
    refused("no other one", "room_time_up", video(yt, "play", {"item": x["list"][0]["item"]}), ali)
    refused("no film either", "room_time_up", f"select public.cinema_choose('{yt}', 'sintel', 0)", ali)
    one(f"update public.cinema_screens set at_s = 3010, stamp = now() where room_id = '{yt}'")
    x = see(bora, yt)
    beat(ali, yt)
    check("after it the screen is dark and the three minutes run", x["video"] is None and closing() == "t" and one(f"select closing_at between now() + interval '170 seconds' and now() + interval '181 seconds' from public.virtual_rooms where id = '{yt}'") == "t", x)
    one(f"update public.virtual_rooms set closing_at = null, expires_at = now() - interval '121 minutes' where id = '{yt}'")
    one(f"insert into public.cinema_screens (room_id, item, video, title, seconds) values ('{yt}', gen_random_uuid(), 'abcdefghij1', 'Lang', 40000)")
    beat(ali, yt)
    check("two hours over the time are the most", closing() == "t")
    x, _ = do(yt, "clear")
    check("the host empties the list", x["list"] == [] and x["video"] is None)
    leave(yt, ali, bora)
    check("the two tables are closed to clients", all("permission denied" in run(f"select * from public.{t}", ali)[1] for t in ("cinema_videos", "cinema_screens")))
    for fn in ("_cinema_next(uuid,uuid)", "_cinema_roll(uuid)", "_cinema_runs(uuid)", "_room_clock(uuid)"):
        check(f"{fn.split('(')[0]} is not callable from outside", one(f"select has_function_privilege('authenticated', 'public.{fn}', 'execute')") == "f")
    check("anonymous visitors cannot call it", one("select has_function_privilege('anon', 'public.cinema_video(uuid,text,jsonb)', 'execute')") == "f")

if "wedding" in PARTS:
    print("== boutique")
    coins(ali, 3000), coins(bora, 3000), coins(cem, 200)
    dress = lambda u, top: run("insert into public.avatars (user_id, character_type, body_model_id, creator_config) values "
        f"('{u}', 'masculine', 'body.masculine.v1', '{json.dumps({'schemaVersion': 2, 'sex': 'male', 'top': top})}') on conflict (user_id) do update set creator_config = excluded.creator_config")[1]
    look = lambda u, **k: run(f"update public.avatars set creator_config = creator_config || '{json.dumps(k)}' where user_id = '{u}'")[1]
    check("free clothes are saved as before", "ERROR" not in dress(ali, "male_top_field_jacket"), dress(ali, "male_top_field_jacket"))
    check("bought clothes only after buying", "garment_not_owned" in look(ali, top="male_top_black_tuxedo"))
    w = js("select public.wardrobe_mine()", ali)[0]
    check("prices of the boutique are told", w and w["owned"] == [] and w["prices"]["female_top_bridal_gown"] == 500 and len(w["prices"]) == 14, w)
    refused("not at another price", "price_changed", f"select public.wardrobe_buy('male_top_black_tuxedo', '{uuid.uuid4()}', 1)", ali)
    refused("not without coins", "not_enough_coins", f"select public.wardrobe_buy('female_top_bridal_gown', '{uuid.uuid4()}', 500)", ece)
    refused("nothing that is not sold", "not_found", f"select public.wardrobe_buy('male_top_field_jacket', '{uuid.uuid4()}', 0)", ali)
    before = balance(ali)
    w, err = js(f"select public.wardrobe_buy('male_top_black_tuxedo', '{uuid.uuid4()}', 420)", ali)
    check("bought once", w and w["owned"] == ["male_top_black_tuxedo"] and balance(ali) == before - 420, (err, before, balance(ali)))
    js(f"select public.wardrobe_buy('male_top_black_tuxedo', '{uuid.uuid4()}', 420)", ali)
    check("a second purchase costs nothing", balance(ali) == before - 420, balance(ali))
    check("now it can be worn", "ERROR" not in look(ali, top="male_top_black_tuxedo"))
    run("alter table public.avatars disable trigger avatars_wardrobe")
    dress(dila, "female_top_emerald_gown")
    run("alter table public.avatars enable trigger avatars_wardrobe")
    check("what somebody already wears stays on", "ERROR" not in look(dila, bottom="jeans"))

    print("== proposal")
    ask = lambda who, to, ring="ring_gold", price=400, key=None: run(f"select public.wedding_propose('{to}', '{ring}', '{key or uuid.uuid4()}', {price})", who)[1]
    home = lambda who: js("select public.wedding_home()", who)[0]
    check("the bond must be strong enough", "bond_too_low" in ask(ali, bora))
    check("only friends", "not_friends" in ask(ali, ece))
    # twelve days of matches played together
    game = one("select id from public.games limit 1")
    run("create or replace function public._bond_matches(me uuid, other uuid) returns table (session_id uuid, game_id text, played_at timestamptz, versus text, points integer, total integer) language sql stable set search_path = '' as $$ "
        f"select null::uuid, null::text, now(), null::text, 210, 210 where not ('{cem}' in (me, other)) $$")
    f = js("select public.wedding_friends()", ali)[0]
    check("friends with their points, the strongest first", f and f[0]["person"]["id"] == bora and f[0]["points"] == 210 and not f[0]["taken"] and f[1]["points"] == 0, f)
    k = str(uuid.uuid4())
    before = balance(ali)
    err = ask(ali, bora, key=k)
    check("a proposal with a ring", "ERROR" not in err and balance(ali) == before - 400, (err, balance(ali)))
    check("the same request again changes nothing", "ERROR" not in ask(ali, bora, key=k) and balance(ali) == before - 400)
    check("one at a time", "proposal_open" in ask(ali, bora))
    check("and not back at each other", "proposal_waiting" in ask(bora, ali))
    x = home(bora)
    check("the other one is asked", x and x["asked_me"][0]["id"] == k and x["asked_me"][0]["ring"] == "ring_gold" and one(f"select count(*) from public.notification_events where user_id = '{bora}' and type = 'wedding_proposal'") == "1", x)
    refused("nobody else answers", "not_found", f"select public.wedding_answer('{k}', true)", cem)
    refused("nor the one who asked", "not_allowed", f"select public.wedding_answer('{k}', true)", ali)
    run(f"select public.wedding_answer('{k}', false)", bora)
    check("declined: the ring comes back in coins", balance(ali) == before and home(bora)["asked_me"] == [], balance(ali))
    k = str(uuid.uuid4()); ask(ali, bora, key=k)
    run(f"update public.proposals set created_at = now() - interval '8 days' where id = '{k}'"); home(ali)
    check("a week without an answer brings it back too", balance(ali) == before and home(ali)["asked"] is None, balance(ali))
    k = str(uuid.uuid4()); ask(ali, bora, key=k)
    _, err = run(f"select public.wedding_answer('{k}', true)", bora)
    h = home(ali)
    check("yes: engaged", "ERROR" not in err and h["couple"]["status"] == "engaged" and h["couple"]["partner"]["id"] == bora, (err, h))
    check("nobody else can be asked now", "already_couple" in ask(ali, cem) and "partner_taken" in ask(cem, ali))

    print("== wedding")
    friends(bora, dila)
    plan = lambda who, a, b, when="now()", access="invite", guests="{}", price=200: run(f"select public.wedding_plan({when}, '{a}', '{b}', '{access}', '{guests}', '{uuid.uuid4()}', {price})", who)[1]
    check("two different witnesses", "witness_missing" in plan(ali, cem, cem) and "witness_missing" in plan(ali, bora, cem))
    check("witnesses are friends of one of the two", "not_friends" in plan(ali, cem, ece))
    before = balance(ali)
    err = plan(ali, cem, dila, "now() + interval '1 day'")
    check("the hall is booked", "ERROR" not in err and balance(ali) == before - 200, (err, balance(ali)))
    check("witnesses hear of it", one(f"select count(*) from public.notification_events where type = 'wedding_witness' and user_id in ('{cem}', '{dila}')") == "2")
    wid = home(ali)["wedding"]["id"]
    refused("not a day early", "wedding_early", f"select public.wedding_enter('{wid}')", ali)
    err = plan(bora, cem, dila)
    check("changing the date costs nothing", "ERROR" not in err and balance(ali) == before - 200, err)
    inv = home(cem)["invitations"]
    check("the witness sees the invitation", len(inv) == 1 and inv[0]["id"] == wid and not inv[0]["open"], inv)
    refused("guests wait until the couple opens the hall", "wedding_not_open", f"select public.wedding_enter('{wid}')", cem)
    refused("strangers do not find it", "not_found", f"select public.wedding_enter('{wid}')", ece)
    r, err = js(f"select public.wedding_enter('{wid}')", ali)
    check("the couple opens the hall", r is not None, err)
    hall = r["room_id"]
    for who in (bora, cem, dila):
        r, err = js(f"select public.wedding_enter('{wid}')", who)
        check("and the others follow", r and r["room_id"] == hall, err)
    check("a wedding room with a clock", one(f"select kind = 'wedding' and expires_at > now() + interval '110 minutes' and name = 'Ali & Bora' from public.virtual_rooms where id = '{hall}'") == "t")
    now = lambda who=ali: js(f"select public.wedding_now('{hall}')", who)[0]
    do = lambda who, act, *more: js(f"select public.wedding_do('{hall}', '{act}'{''.join(', ' + m for m in more)})", who)
    past = lambda s: run(f"update public.weddings set step_at = step_at - interval '{s} seconds' where id = '{wid}'")
    check("before it begins", now()["step"] == "gather" and now()["here"] == [True, True], now())
    check("only in wedding clothes", "not_dressed" in do(ali, "start")[1])
    js(f"select public.wardrobe_buy('male_top_groom_suit', '{uuid.uuid4()}', 300)", bora); dress(bora, "male_top_groom_suit")
    check("guests do not start it", "not_allowed" in do(cem, "start")[1])
    x, err = do(ali, "start")
    check("the couple walks in", x and x["step"] == "entrance", (x, err))
    past(24); check("the registrar speaks", now(cem)["step"] == "speech", now())
    past(14); check("then asks the first", now()["step"] == "ask_a")
    check("only the one who is asked answers", "not_allowed" in do(bora, "yes")[1])
    x, _ = do(ali, "yes"); check("yes", x["step"] == "yes_a", x)
    past(6); x, _ = do(bora, "no")
    check("a no stops it kindly", x["step"] == "gather" and not x["married"] and home(ali)["couple"]["status"] == "engaged", x)
    do(ali, "start"); past(38); do(ali, "yes"); past(6); x, _ = do(bora, "yes"); past(6)
    check("both said yes: the witnesses", now()["step"] == "witness", now())
    check("guests do not sign", "not_allowed" in do(bora, "witness")[1])
    do(cem, "witness"); x, _ = do(dila, "witness")
    check("both witnesses signed", x["step"] == "sign" and x["signed"] == [True, True], x)
    past(31); check("the couple takes its time at the table", now()["step"] == "sign", now())
    past(1); x = now()
    check("married", x["step"] == "pronounce" and x["married"] and home(ali)["couple"]["status"] == "married" and home(bora)["wedding"]["came"] == 2, x)
    c = js(f"select public.couple_of('{ali}')", cem)[0]
    check("the profile says so", c and c["status"] == "married" and c["partner"]["id"] == bora, c)
    past(19); check("the first dance", now()["step"] == "dance")
    past(52); x = now(); check("a guest catches the bouquet", x["step"] == "bouquet" and x["bouquet_to"]["id"] in (cem, dila), x)
    past(34); check("the photograph, then the party", now()["step"] == "party")
    inv = home(cem)["invitations"]
    check("who left the party finds the way back", len(inv) == 1 and inv[0]["open"] and js(f"select public.wedding_enter('{inv[0]['id']}')", cem)[1] == "", inv)
    before = balance(cem); g = str(uuid.uuid4())
    x, err = do(cem, "gift", "'gift_gold'", f"'{g}'", "40"); do(cem, "gift", "'gift_gold'", f"'{g}'", "40")
    check("a gift is paid once and shown", x and x["gifts"][0]["item"] == "gift_gold" and len(now()["gifts"]) == 1 and balance(cem) == before - 40, (err, balance(cem)))
    refused("the couple cannot plan a second wedding", "already_couple", f"select public.wedding_plan(now(), '{cem}', '{dila}', 'invite', '{{}}', '{uuid.uuid4()}', 200)", ali)
    run(f"update public.couples set married_at = now() - interval '1 year' * 4 where status = 'married'"); home(ali)
    check("the monthly anniversary is remembered", one(f"select params ->> 'months' from public.notification_events where user_id = '{ali}' and type = 'wedding_anniversary'") == "48")
    for married, today, months in (("2026-10-31", "2026-11-30", 1), ("2026-10-31", "2026-12-31", 2), ("2026-11-30", "2026-12-31", 0), ("2026-11-30", "2026-12-30", 1), ("2027-01-31", "2027-02-28", 1), ("2027-01-29", "2028-02-29", 13), ("2026-12-15", "2026-12-15", 0), ("2026-12-15", "2027-01-14", 0), ("2026-12-15", "2027-12-15", 12)):
        got = one(f"select public._anniversary_months('{married}', '{today}')")
        check(f"married {married}, on {today}: {months} months", got == str(months), got)

    print("== the end")
    before = balance(ali)
    run("select public.wedding_leave()", bora)
    check("either may end it", home(ali)["couple"] is None and js(f"select public.couple_of('{ali}')", cem)[0] is None and balance(ali) == before)
    check("the other hears of it", one(f"select count(*) from public.notification_events where user_id = '{ali}' and type = 'wedding_ended'") == "1")
    k = str(uuid.uuid4()); ask(ali, bora, "ring_silver", 150, k); run(f"select public.wedding_answer('{k}', true)", bora)
    before = balance(ali); plan(ali, cem, dila, "now() + interval '2 days'")
    run(f"insert into public.user_blocks (blocker_id, blocked_id) values ('{bora}', '{ali}'); delete from public.friendships where least(requester_id, addressee_id) = least('{ali}'::uuid, '{bora}'::uuid) and greatest(requester_id, addressee_id) = greatest('{ali}'::uuid, '{bora}'::uuid)")
    check("no friends any more: no couple, the hall is paid back, not a word to the other", home(ali)["couple"] is None and balance(ali) == before and one(f"select count(*) from public.notification_events where user_id = '{ali}' and type = 'wedding_engagement_ended'") == "0", balance(ali))
    friends(ali, bora)
    k = str(uuid.uuid4()); ask(ali, bora, "ring_silver", 150, k); run(f"select public.wedding_answer('{k}', true)", bora); plan(ali, cem, dila, "now() + interval '2 days'")
    k = str(uuid.uuid4()); friends(cem, dila)
    run(f"insert into public.proposals (id, from_id, to_id, ring, paid) values ('{k}', '{cem}', '{dila}', 'ring_gold', 400)")
    before = balance(cem)
    err = run(f"delete from auth.users where id in ('{ali}', '{dila}')")[1]
    check("an account in a couple can be deleted, the other is free again and a ring for somebody deleted comes back", "ERROR" not in err and home(bora)["couple"] is None and balance(cem) == before + 400, (err, balance(cem)))
    ali = cem
    check("tables are closed to clients", all("permission denied" in run(f"select * from public.{t}", ali)[1] for t in ("wardrobe", "wardrobe_items", "proposals", "couples", "couple_members", "weddings", "wedding_guests", "wedding_gifts")))
    check("nothing without signing in", "permission denied" in run("select public.wedding_home()", role="anon")[1])
    for fn in ("_couple_end(uuid,uuid)", "_wedding_step(uuid,text,timestamptz)", "_proposal_close(uuid,text)", "_bond_total(uuid,uuid)"):
        check(f"{fn.split('(')[0]} is not callable from outside", one(f"select has_function_privilege('authenticated', 'public.{fn}', 'execute')") == "f")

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
