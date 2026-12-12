# SocialHub Racing, phase 4: migration 20261214000000_racing_lobby.sql (+ rollback) against a LOCAL throwaway Postgres. Not for
# production. Lobby cars (racing_set_car, locked once the race starts), the quick-match timer of race games, host hand-over on the
# results screen and game_transfer_host. Every refusal must come from the DATABASE. Helpers (run, check, room_of, ...) are the ones
# of local_racing.py.
# Setup: createdb -h /tmp -p 5544 -U postgres rl && python3 local_racing_lobby.py rl
import pathlib, sys, uuid

HERE = pathlib.Path(__file__).resolve().parent
exec(open(HERE / "local_racing.py").read().split("for f in (\"verification/shim.sql\"")[0])
DB = sys.argv[1] if len(sys.argv) > 1 else "rl"
PG[PG.index("-d") + 1] = DB
BOARDS = "20261213000000_racing_boards.sql"
LOBBY, LOBBY_DOWN = "20261214000000_racing_lobby.sql", "20261214000000_racing_lobby.down.sql"

for f in ("verification/shim.sql", "verification/shim_realtime.sql", "verification/shim_chat.sql"):
    run("", file=ROOT / f)
run("do $$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if; end $$;"
    "grant usage on schema public to service_role")
for m in MIGS + (NEW, BOARDS):
    o, e = run("", file=ROOT / "migrations" / m)
    assert "ERROR" not in e, (m, e)

print("== apply (twice: idempotent)")
for i in range(2):
    o, e = run("", file=ROOT / "migrations" / LOBBY)
    check(f"run {i + 1} has no error", "ERROR" not in e, e)

names = "abcdefghijklmnopqrstu"
ids = {n: str(uuid.uuid4()) for n in names}
for n, i in ids.items():
    run(f"insert into auth.users(id,email,raw_user_meta_data) values('{i}','{n}@x.co','{{\"username\":\"driver_{n}x\",\"display_name\":\"Driver {n}\"}}')")
U = {n: ids[n] for n in names}
A, B, C, D = U["a"], U["b"], U["c"], U["d"]


def car(room, user, vehicle="vortex_r", paint=3):
    return run(f"select public.racing_set_car('{room}', '{vehicle}', {paint})", user)


def lobby(room, user):
    return state(room, user)["lobby"]


def status(room):
    return val(f"select status from public.game_rooms where id = '{room}'")[0]


def transfer(room, user, target):
    return run(f"select public.game_transfer_host('{room}', '{target}')", user)


def host(room):
    return val(f"select host_id from public.game_rooms where id = '{room}'")[0]


def queue(user, game="racing"):
    return js(f"select public.game_queue_join('{game}')", user)


def due(room):
    run(f"update public.game_rooms set auto_start_at = now() - interval '1 second' where id = '{room}'")


def finish(room, users):
    """Ends a race: every driver gets a verified result through the service role (as the Edge Function would)."""
    go(room)
    state(room, users[0])
    ride_for(room, 70)
    for n, u in enumerate(users):
        record(u, room, 60000 + n * 1000)


print("== grants")
for fn in ("public.racing_set_car(uuid,text,integer)", "public.game_transfer_host(uuid,uuid)", "public.game_state(uuid)"):
    check(f"a signed-in client may call {fn}", val(f"select has_function_privilege('authenticated', '{fn}', 'execute')")[0] == "t")
    check(f"anon may not call {fn}", val(f"select has_function_privilege('anon', '{fn}', 'execute')")[0] == "f")
for fn in ("public._racing_car_ok(text,integer)", "public._game_lobby_of(public.game_rooms)", "public._game_rooms_auto_start()",
           "public._game_autostart(uuid)", "public._racing_view(public.game_sessions,uuid)", "public.racing_submit_open(uuid,uuid)"):
    check(f"client cannot execute {fn}", val(f"select has_function_privilege('authenticated', '{fn}', 'execute')")[0] == "f")
check("the service role still opens submissions", val("select has_function_privilege('service_role', 'public.racing_submit_open(uuid,uuid)', 'execute')")[0] == "t")
for fn in ("racing_set_car", "game_transfer_host", "_game_lobby_of", "game_state", "racing_submit_open"):
    check(f"{fn} is SECURITY DEFINER with an empty search_path",
          val(f"select prosecdef::text || ':' || array_to_string(proconfig, ',') from pg_proc where proname='{fn}'")[0] == 'true:search_path=""')
check("no client read on racing_lobby_cars", "permission denied" in run("select * from public.racing_lobby_cars", A)[1])
check("no client write on racing_lobby_cars", "permission denied" in run(
    f"insert into public.racing_lobby_cars (room_id, user_id, vehicle_id) values ('{uuid.uuid4()}', '{A}', 'vortex_r')", A)[1])
check("RLS is on for racing_lobby_cars", val("select relrowsecurity from pg_class where relname = 'racing_lobby_cars'")[0] == "t")
check("no session: racing_set_car refused", "not_signed_in" in run(f"select public.racing_set_car('{uuid.uuid4()}', 'vortex_r', 0)", role="authenticated")[1])

print("== cars in the lobby")
R, e = room_of(A, 3, {"track": "city_night", "laps": 1, "mode": "classic"})
run(f"select public.game_join_room('{R}')", B)
o, e = car(R, A, "vortex_r", 3)
check("A picks vortex_r with paint 3", e == "", e)
check("B sees A's car in the lobby", lobby(R, B)["cars"].get(A) == {"vehicle_id": "vortex_r", "paint": 3}, lobby(R, B))
check("... and so does A", lobby(R, A)["cars"].get(A) == {"vehicle_id": "vortex_r", "paint": 3})
car(R, A, "nomad_x", 0)
check("a second choice replaces the first", lobby(R, B)["cars"].get(A) == {"vehicle_id": "nomad_x", "paint": 0})
stamp = val(f"select updated_at from public.racing_lobby_cars where room_id = '{R}' and user_id = '{A}'")[0]
car(R, A, "nomad_x", 0)
check("the same choice again writes nothing", val(f"select updated_at from public.racing_lobby_cars where room_id = '{R}' and user_id = '{A}'")[0] == stamp)
for v, p in (("moon_buggy", 0), ("vortex_r", 8), ("vortex_r", -1), ("VORTEX_R", 1), ("", 0)):
    check(f"refused: {v!r} paint {p}", "invalid_settings" in car(R, B, v, p)[1])
check("refused: null paint", "invalid_settings" in run(f"select public.racing_set_car('{R}', 'vortex_r', null)", B)[1])
check("a stranger cannot pick a car in the room", "not_allowed" in car(R, D)[1])
check("an unknown room", "not_found" in car(str(uuid.uuid4()), A)[1])
SW, e = val("select public.game_create_room('subway','Rail','public',2)", D)
check("not in a subway room", "not_found" in car(SW, D)[1])
car(R, B, "pulse_e", 5)
run(f"select public.game_leave_room('{R}')", B)
check("a driver who left is not listed", B not in lobby(R, A)["cars"])
run(f"select public.game_join_room('{R}')", B)
check("... and is back with the same car after joining again", lobby(R, A)["cars"].get(B) == {"vehicle_id": "pulse_e", "paint": 5})
check("trivia or subway rooms have no cars in their lobby", "cars" not in lobby(SW, D) and lobby(SW, D)["auto_start_at"] is None)
run(f"select public.game_join_room('{R}')", C)
check("the last seat starts the race", status(R) == "in_progress")
check("the car is locked once the race starts", "already_started" in car(R, A, "falcon_s", 1)[1])
v = state(R, C)["session"]["view"]
check("the race view gives every chosen car (C chose none)", v["cars"] == {A: {"vehicle_id": "nomad_x", "paint": 0}, B: {"vehicle_id": "pulse_e", "paint": 5}}, v.get("cars"))
go(R); state(R, A); ride_for(R, 70)
o, e = opened(A, R)
check("racing_submit_open gives A's car to the Edge Function", o and o["car"] == {"vehicle_id": "nomad_x", "paint": 0} and o["slot"] == 0, o or e)
o, e = opened(C, R)
check("... and no car for C (the phone's car is used, phase 2 behaviour)", o and o["car"] is None and o["ok"] is True, o or e)

print("== rate limit")
R2, e = room_of(U["e"], 2)
errs = [car(R2, U["e"], "aurora_gt", i % 8)[1] for i in range(31)]
check("30 changes a minute pass, the 31st is refused", all(x == "" for x in errs[:30]) and "rate_limited" in errs[30], errs[-2:])

print("== quick match: a race room starts by itself")
F, G = U["f"], U["g"]
queue(F)
q, e = queue(G)
Q = q and q["room_id"]
check("two drivers matched into a quick-match room", Q and q["status"] == "matched", q or e)
at = val(f"select extract(epoch from auto_start_at - now())::int from public.game_rooms where id = '{Q}'")[0]
check("the room starts in ~20 s", at in ("19", "20"), at)
lb = lobby(Q, F)
check("game_state gives the start time", lb["auto_start_at"] is not None and lb["cars"] == {}, lb)
check("before the time the room waits", status(Q) == "waiting")
car(Q, F, "falcon_s", 2)
due(Q)
s = state(Q, G)
check("after the time, any state request starts the race", status(Q) == "in_progress" and s["session"]["phase"] == "countdown", status(Q))
check("both drivers race, in queue order", sorted(p["id"] for p in s["session"]["players"]) == sorted([F, G]))
check("the timer is cleared once started", val(f"select auto_start_at is null from public.game_rooms where id = '{Q}'")[0] == "t")
check("F's lobby car is in the race view", s["session"]["view"]["cars"].get(F) == {"vehicle_id": "falcon_s", "paint": 2})
finish(Q, [F, G])
check("the race ends", status(Q) == "completed", status(Q))
hq = host(Q)
run(f"select public.game_rematch('{Q}')", hq)
check("play again: the timer runs again", status(Q) == "waiting" and val(f"select auto_start_at is not null from public.game_rooms where id = '{Q}'")[0] == "t")
car(Q, G, "aurora_gt", 7)
check("... and the cars can be changed again", lobby(Q, F)["cars"].get(G) == {"vehicle_id": "aurora_gt", "paint": 7})
Hh = U["h"]
q, e = queue(Hh)
check("a third driver who asks for a quick match joins the waiting room (free seat)", q and q["room_id"] == Q, q or e)
due(Q)
state(Q, Hh)
check("... and races with the other two when the time is up", status(Q) == "in_progress" and len(state(Q, F)["session"]["players"]) == 3)

Hh, I = U["i"], U["u"]
queue(Hh)
q, e = queue(I)
Q2 = q["room_id"]
run(f"select public.game_leave_room('{Q2}')", I)
due(Q2)
state(Q2, Hh)
check("one driver left when the time is up: no race, an ordinary lobby", status(Q2) == "waiting"
      and val(f"select auto_start_at is null from public.game_rooms where id = '{Q2}'")[0] == "t")

J, K = U["j"], U["k"]
queue(J, "subway")
q, e = queue(K, "subway")
check("a subway quick match gets the timer too (autoStart game)", val(f"select auto_start_at is not null from public.game_rooms where id = '{q['room_id']}'")[0] == "t", q or e)
L, M = U["l"], U["m"]
queue(L, "trivia")
q, e = queue(M, "trivia")
check("a trivia quick match does not (the host starts it)", q and val(f"select auto_start_at is null from public.game_rooms where id = '{q['room_id']}'")[0] == "t", q or e)
R3, e = room_of(U["n"], 4)
check("a room made by hand has no timer", val(f"select auto_start_at is null from public.game_rooms where id = '{R3}'")[0] == "t")
run(f"update public.game_rooms set auto_start_at = now() + interval '5 minutes' where id = '{R3}'")
run(f"update public.game_rooms set name = 'Renamed' where id = '{R3}'")
check("an update that does not change the status keeps the timer", val(f"select auto_start_at is not null from public.game_rooms where id = '{R3}'")[0] == "t")

print("== host hand-over")
N, O, P = U["n"], U["o"], U["p"]
run(f"select public.game_join_room('{R3}')", O)
check("only the host may hand over", "not_allowed" in transfer(R3, O, N)[1])
check("not to someone outside the room", "not_found" in transfer(R3, N, P)[1])
check("not to oneself", "not_allowed" in transfer(R3, N, N)[1])
o, e = transfer(R3, N, O)
check("the host hands the room to O", e == "" and host(R3) == O, e)
check("both stay ready (the old host was ready to start)", val(f"select bool_and(is_ready) from public.game_room_participants where room_id = '{R3}'")[0] == "t")
check("the old host cannot hand it back", "not_allowed" in transfer(R3, N, O)[1])
check("the new host can start (N is ready)", run(f"select public.game_start('{R3}')", O)[1] == "")
check("not while the race runs", "not_allowed" in transfer(R3, O, N)[1])
finish(R3, [N, O])
check("race over", status(R3) == "completed", status(R3))
o, e = transfer(R3, O, N)
check("on the results screen the host may hand over", e == "" and host(R3) == N, e)
run(f"update public.game_room_participants set last_seen_at = now() - interval '2 minutes' where room_id = '{R3}' and user_id = '{N}'")
state(R3, O)
check("a host gone for 90 s on the results screen is replaced", host(R3) == O)
check("the new host can play again", run(f"select public.game_rematch('{R3}')", O)[1] == "" and status(R3) == "waiting")
run(f"update public.game_room_participants set last_seen_at = now() - interval '2 minutes' where room_id = '{R3}' and user_id = '{O}'")
state(R3, N)
check("the lobby hand-over still works", host(R3) == N)

print("== other games are untouched")
T, e = val("select public.game_create_room('trivia','Quiz','public',2)", U["q"])
run(f"select public.game_join_room('{T}')", U["r"])
run(f"select public.game_set_ready('{T}', true)", U["r"])
check("a trivia room still starts", run(f"select public.game_start('{T}')", U["q"])[1] == "" and status(T) == "in_progress")
check("its state answers with a session", state(T, U["r"])["session"]["phase"] is not None)

print("== rollback and re-apply")
o, e = run("", file=ROOT / "rollback" / LOBBY_DOWN)
check("rollback runs", "ERROR" not in e, e)
check("functions, trigger, column and table are gone",
      val("select count(*) from pg_proc where proname in ('racing_set_car', 'game_transfer_host', '_game_lobby_of', '_racing_car_ok', '_game_rooms_auto_start')")[0] == "0"
      and val("select count(*) from information_schema.columns where table_name = 'game_rooms' and column_name = 'auto_start_at'")[0] == "0"
      and val("select to_regclass('public.racing_lobby_cars') is null")[0] == "t")
check("game_state works and has no lobby", "lobby" not in state(R, A) and state(R, A)["session"]["phase"] == "race")
o, e = opened(B, R)
check("racing_submit_open answers without a car (phase 2 body)", o and "car" not in o and o["ok"] is True, o or e)
check("the race view has no cars (phase 3 body)", "cars" not in state(R, B)["session"]["view"])
R5, e = room_of(U["s"], 2)
run(f"select public.game_join_room('{R5}')", U["t"])
check("... (subway body of _game_autostart)", status(R5) == "in_progress")
o, e = run("", file=ROOT / "rollback" / LOBBY_DOWN)
check("rollback is idempotent", "ERROR" not in e, e)
o, e = run("", file=ROOT / "migrations" / LOBBY)
check("re-apply", "ERROR" not in e and val("select count(*) from pg_proc where proname in ('racing_set_car', 'game_transfer_host')")[0] == "2", e)
check("after re-apply the race view has cars again (empty: the rows went with the table)", state(R, A)["session"]["view"]["cars"] == {})

print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
