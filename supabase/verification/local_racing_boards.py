# SocialHub Racing, phase 3: migration 20261213000000_racing_boards.sql (+ rollback) against a LOCAL throwaway Postgres. Not for
# production. Leaderboards per circuit, race history, the "crossed" mark and the slow-motion bound (`behind_clock`). Every refusal must
# come from the DATABASE. The helpers (run, check, room_of, ...) are the ones of local_racing.py.
# Setup: createdb -h /tmp -p 5544 -U postgres rb && python3 local_racing_boards.py rb
import pathlib, sys, uuid

HERE = pathlib.Path(__file__).resolve().parent
exec(open(HERE / "local_racing.py").read().split("for f in (\"verification/shim.sql\"")[0])
DB = sys.argv[1] if len(sys.argv) > 1 else "rb"
PG[PG.index("-d") + 1] = DB
BOARDS, BOARDS_DOWN = "20261213000000_racing_boards.sql", "20261213000000_racing_boards.down.sql"

for f in ("verification/shim.sql", "verification/shim_realtime.sql", "verification/shim_chat.sql"):
    run("", file=ROOT / f)
run("do $$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if; end $$;"
    "grant usage on schema public to service_role")
for m in MIGS + (NEW,):
    o, e = run("", file=ROOT / "migrations" / m)
    assert "ERROR" not in e, (m, e)

print("== apply (twice: idempotent)")
for i in range(2):
    o, e = run("", file=ROOT / "migrations" / BOARDS)
    check(f"run {i + 1} has no error", "ERROR" not in e, e)

ids = {n: str(uuid.uuid4()) for n in "abcdefgh"}
for n, i in ids.items():
    run(f"insert into auth.users(id,email,raw_user_meta_data) values('{i}','{n}@x.co','{{\"username\":\"driver_{n}x\",\"display_name\":\"Driver {n}\"}}')")
A, B, C, D, E, F, G, H = (ids[n] for n in "abcdefgh")


def board(user, track="city_night", laps=3, mode="classic", period="week", lim=50):
    return js(f"select public.racing_leaderboard('{track}', {laps}, '{mode}', '{period}', {lim})", user)


def history(user, lim=20):
    return js(f"select public.racing_history({lim})", user)


def runrow(user, ms, track="city_night", laps=3, mode="classic", drift=0, ago="0 seconds", car="aurora_gt"):
    run(f"insert into public.racing_runs (user_id, track_id, laps, mode, vehicle_id, time_ms, best_lap_ms, drift_score, created_at) "
        f"values ('{user}', '{track}', {laps}, '{mode}', '{car}', {ms}, {ms // max(1, laps)}, {drift}, now() - interval '{ago}')")


def view_of(room, user, who):
    return [x for x in state(room, user)["session"]["view"]["runs"] if x["user_id"] == who][0]


print("== grants")
for fn in ("public.racing_leaderboard(text,integer,text,text,integer)", "public.racing_history(integer)"):
    check(f"a signed-in client may call {fn}", val(f"select has_function_privilege('authenticated', '{fn}', 'execute')")[0] == "t")
    check(f"anon may not call {fn}", val(f"select has_function_privilege('anon', '{fn}', 'execute')")[0] == "f")
for fn in ("public._racing_handle(public.game_sessions,text,uuid,jsonb)", "public._racing_view(public.game_sessions,uuid)", "public._racing_const(text)"):
    check(f"client cannot execute {fn}", val(f"select has_function_privilege('authenticated', '{fn}', 'execute')")[0] == "f")
for fn in ("racing_leaderboard", "racing_history", "_racing_handle", "_racing_view"):
    check(f"{fn} is SECURITY DEFINER with an empty search_path",
          val(f"select prosecdef::text || ':' || array_to_string(proconfig, ',') from pg_proc where proname='{fn}'")[0] == 'true:search_path=""')
check("still no client read on racing_runs", "permission denied" in run("select * from public.racing_runs", A)[1])
check("no session: leaderboard refused", "not_signed_in" in run("select public.racing_leaderboard()", role="authenticated")[1])

print("== the crossed mark: the server's clock, once, only while racing")
R, e = room_of(A, 3, {"track": "coastal_highway", "laps": 2, "mode": "classic"})
run(f"select public.game_join_room('{R}')", B); run(f"select public.game_join_room('{R}')", C)
r, e = act(R, A, {"type": "crossed"})
check("no mark in the countdown", r and r["ok"] is False and r["error"] == "not_racing", r or e)
go(R)
state(R, A)
ride_for(R, 100)
r, e = act(R, A, {"type": "crossed", "time_ms": 1})
check("A marks the crossing", r and r["ok"], r or e)
mark = view_of(R, A, A)["crossed_ms"]
check("crossed_ms is the server's race clock (~100 s), not a number from the phone", mark is not None and 99000 <= mark <= 102000, mark)
check("the others see A's crossing, A is still racing", view_of(R, B, A)["crossed_ms"] == mark and view_of(R, B, A)["status"] == "racing")
check("B has no mark", view_of(R, A, B)["crossed_ms"] is None)
ride_for(R, 130)
act(R, A, {"type": "crossed"})
check("a second mark changes nothing", view_of(R, A, A)["crossed_ms"] == mark)
evs = val(f"select count(*) from public.game_events e join public.game_sessions s on s.id = e.session_id where s.room_id = '{R}' and e.type = 'RACING_CROSSED'")[0]
check("one RACING_CROSSED event", evs == "1", evs)
check("a stranger cannot mark", "not_a_player" in str(act(R, D, {"type": "crossed"})))

print("== slow motion is refused (behind_clock); the phase 2 bounds still hold")
o, e = record(A, R, 60000, 30000)
check("A: 60 s replayed but crossed at ~100 s: behind_clock", "behind_clock" in e, o or e)
check("nothing recorded after behind_clock", val("select count(*) from public.racing_runs")[0] == "0")
o, e = record(A, R, 88000, 44000)
check("A: 88 s replayed, crossed at ~100 s (inside 10 s + 5 %): recorded, although submitted 30 s later", o and o["ok"], o or e)
check("B: 120 s replayed after 130 s, no mark (10 s late): recorded", (record(B, R, 120000, 60000)[0] or {}).get("ok") is True)
o, e = record(C, R, 100000, 50000)
check("C: 100 s replayed after 130 s, no mark (30 s late): behind_clock", "behind_clock" in e, o or e)
o, e = record(C, R, 140000, 70000)
check("C: 140 s after 130 s: too_fast (phase 2 bound unchanged)", "too_fast" in e, o or e)
check("C gives up", act(R, C, {"type": "giveup"})[0]["ok"])
s = state(R, A)
res = {x["user_id"]: x for x in s["results"]}
check("race over: A 1st, B 2nd, C 0 points", s["room"]["status"] == "completed" and res[A]["rank"] == 1 and res[B]["rank"] == 2 and res[C]["score"] == 0, res)

print("== a full race in drift mode still places by drift score")
R2, e = room_of(D, 2, {"mode": "drift", "track": "mountain_pass", "laps": 1})
run(f"select public.game_join_room('{R2}')", E)
go(R2); state(R2, D); ride_for(R2, 75)
act(R2, D, {"type": "crossed"}); act(R2, E, {"type": "crossed"})
check("D finishes (drift 3000)", (record(D, R2, 74000, 74000, 3000)[0] or {}).get("ok") is True)
check("E finishes (drift 5000, slower)", (record(E, R2, 72000, 72000, 5000)[0] or {}).get("ok") is True)
res = {x["user_id"]: x for x in state(R2, D)["results"]}
check("drift: E 1st, D 2nd", res[E]["rank"] == 1 and res[D]["rank"] == 2, res)

print("== history: my finished races, newest first, with the winner")
h, e = history(A)
check("A has one race", isinstance(h, list) and len(h) == 1, h or e)
x = h[0]
check("circuit, laps, mode, drivers", (x["track"], x["laps"], x["mode"], x["drivers"]) == ("coastal_highway", 2, "classic", 3), x)
check("A's own place, time, best lap, status", (x["place"], x["time_ms"], x["best_lap_ms"], x["status"]) == (1, 88000, 44000, "finished"), x)
check("winner is A with a profile", x["winner"]["user_id"] == A and x["winner"]["user"]["username"] == "driver_ax" and x["winner"]["time_ms"] == 88000, x["winner"])
h, e = history(C)
check("C's history shows the race as dnf, no place", len(h) == 1 and h[0]["status"] == "dnf" and h[0]["place"] is None, h)
h, e = history(F)
check("someone who never raced has an empty history", h == [], h or e)
h, e = history(E)
check("E's history: the drift race, 1st, with the drift score", len(h) == 1 and h[0]["place"] == 1 and h[0]["drift_score"] == 5000 and h[0]["mode"] == "drift", h)
run(f"update public.game_sessions set completed_at = now() - interval '1 hour' where room_id = '{R}'")
R3, e = room_of(A, 2)
run(f"select public.game_join_room('{R3}')", D)
go(R3); state(R3, A); ride_for(R3, 70)
record(A, R3, 69000, 23000)
act(R3, D, {"type": "giveup"})
h, e = history(A)
check("newest first", len(h) == 2 and h[0]["track"] == "city_night" and h[1]["track"] == "coastal_highway", [y["track"] for y in h])
check("lim 1 gives one", len(history(A, 1)[0]) == 1)
run(f"insert into public.user_blocks (blocker_id, blocked_id) values ('{D}', '{A}')")
h, e = history(D)
check("D raced twice; a blocked winner (A, newest race) is listed without a profile", len(h) == 2 and h[0]["winner"]["user"] is None
      and h[0]["winner"]["user_id"] == A and h[1]["winner"]["user"]["username"] == "driver_ex", h)
run(f"delete from public.user_blocks where blocker_id = '{D}'")
o, e = run(f"select public.racing_history(5)", role="authenticated")
check("no session: history refused", "not_signed_in" in e, e)

print("== leaderboards per circuit, laps and mode")
run("delete from public.racing_runs")
runrow(A, 70000); runrow(A, 65000, ago="2 days"); runrow(B, 66000); runrow(C, 66000, ago="1 second"); runrow(D, 90000)
runrow(E, 50000, laps=1); runrow(F, 40000, track="mountain_pass"); runrow(G, 60000, mode="nitro"); runrow(H, 64000, ago="400 days")
b, e = board(A, period="all")
check("all time: H 64.0 first, A 65.0 (old best), C and B share 3rd (C a second earlier), D 5th", [(x["rank"], x["user_id"]) for x in b["entries"]] ==
      [(1, H), (2, A), (3, C), (3, B), (5, D)], [(x["rank"], x["user"]["username"]) for x in b["entries"]] if b else e)
check("other circuits, laps and modes are not mixed in", b["total"] == 5, b["total"] if b else e)
check("entry carries time, best lap, car, profile, is_me", b["entries"][1]["time_ms"] == 65000 and b["entries"][1]["best_lap_ms"] == 21666
      and b["entries"][1]["vehicle_id"] == "aurora_gt" and b["entries"][1]["is_me"] is True and b["entries"][0]["user"]["display_name"] == "Driver h", b["entries"][1])
run(f"update public.racing_runs set created_at = now() - interval '10 days' where user_id = '{A}' and time_ms = 65000")
b, e = board(A, period="week")
check("this week: H (400 days) and A's 65.0 (10 days) drop out; C and B share 1st, A 70.0 3rd", [(x["rank"], x["user_id"]) for x in b["entries"]] ==
      [(1, C), (1, B), (3, A), (4, D)], b["entries"] if b else e)
check("equal times: the earlier run (C, a second before B) is listed first", b["entries"][0]["user_id"] == C)
check("me: rank 3, 70.0", b["me"]["rank"] == 3 and b["me"]["time_ms"] == 70000, b["me"])
b, e = board(A, period="week", lim=1)
check("lim 1: one entry, me still given", len(b["entries"]) == 1 and b["me"]["rank"] == 3, b)
b, e = board(E, period="day")
check("E has no run on this board: me is null", b["me"] is None and b["total"] == 4, b)
run(f"update public.racing_runs set created_at = date_trunc('day', now() at time zone 'Europe/Istanbul') at time zone 'Europe/Istanbul' - interval '1 minute' where user_id = '{D}'")
b, e = board(A, period="day")
check("day starts at midnight Istanbul: D one minute before it is gone", D not in [x["user_id"] for x in b["entries"]] and b["since"] is not None, b)
check("1 lap board has only E", [x["user_id"] for x in board(A, laps=1, period="all")[0]["entries"]] == [E])
check("Mountain Pass board has only F", [x["user_id"] for x in board(A, track="mountain_pass", period="all")[0]["entries"]] == [F])
check("nitro board has only G", [x["user_id"] for x in board(A, mode="nitro", period="all")[0]["entries"]] == [G])
runrow(A, 80000, mode="drift", drift=4000); runrow(B, 70000, mode="drift", drift=4000); runrow(C, 60000, mode="drift", drift=2500)
runrow(B, 65000, mode="drift", drift=1000)
b, e = board(A, mode="drift", period="all")
check("drift board: by score, then time (B 4000/70.0, A 4000/80.0, C 2500)", [(x["rank"], x["user_id"], x["drift_score"]) for x in b["entries"]] ==
      [(1, B, 4000), (2, A, 4000), (3, C, 2500)], b["entries"] if b else e)
run(f"insert into public.user_blocks (blocker_id, blocked_id) values ('{A}', '{B}')")
check("A blocked B: B hidden from A", B not in [x["user_id"] for x in board(A, period="all")[0]["entries"]])
check("... and A hidden from B", A not in [x["user_id"] for x in board(B, period="all")[0]["entries"]])
check("C still sees both", {A, B} <= {x["user_id"] for x in board(C, period="all")[0]["entries"]})
for bad in ({"track": "moon"}, {"laps": 4}, {"mode": "demolition"}, {"period": "month"}):
    args = dict(track="city_night", laps=3, mode="classic", period="week"); args.update(bad)
    check(f"refused: {bad}", "invalid_settings" in board(A, **args)[1])
check("lim is capped at 100", len(board(C, period="all", lim=100000)[0]["entries"]) <= 100)

print("== other games are untouched")
SW, e = val("select public.game_create_room('subway','Rail','public',2)", C)
check("a subway room is still created", len(SW) == 36, e)
check("subway leaderboard still answers", js("select public.subway_leaderboard('solo', 'day')", C)[0]["entries"] == [])

print("== rollback and re-apply")
o, e = run("", file=ROOT / "rollback" / BOARDS_DOWN)
check("rollback runs", "ERROR" not in e, e)
check("leaderboard and history are gone", val("select count(*) from pg_proc where proname in ('racing_leaderboard', 'racing_history')")[0] == "0")
check("racing_runs and its rows stay", val("select count(*) from public.racing_runs")[0] != "0")
R4, e = room_of(G, 2)
run(f"select public.game_join_room('{R4}')", H)
go(R4); state(R4, G)
r, e = act(R4, G, {"type": "crossed"})
check("phase 2 handler is back: crossed is an invalid action", r and r["error"] == "invalid_action", r or e)
ride_for(R4, 200)
check("... and slow motion is accepted again (phase 2 behaviour)", (record(G, R4, 60000)[0] or {}).get("ok") is True)
check("phase 2 view has no crossed_ms", "crossed_ms" not in view_of(R4, G, G))
o, e = run("", file=ROOT / "rollback" / BOARDS_DOWN)
check("rollback is idempotent", "ERROR" not in e, e)
o, e = run("", file=ROOT / "migrations" / BOARDS)
check("re-apply", "ERROR" not in e and val("select count(*) from pg_proc where proname in ('racing_leaderboard', 'racing_history')")[0] == "2", e)
check("after re-apply the mark works again (H is still racing)", (act(R4, H, {"type": "crossed"})[0] or {}).get("ok") is True
      and view_of(R4, H, H)["crossed_ms"] is not None)

print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
