# The holes of the table games and the races: 20270324000000_table_cheats.sql (+ rollback) against a LOCAL throwaway Postgres 16. Not for production.
# Every trick is played twice: before the migration (it works) and after it (it does not).
# Setup: createdb -h /tmp -p 5544 -U postgres -T template0 -E UTF8 --locale=C.UTF-8 tch && python3 local_table_cheats.py tch
import json, pathlib, subprocess, sys, uuid

ROOT = pathlib.Path(__file__).resolve().parent.parent
DB = sys.argv[1] if len(sys.argv) > 1 else "tch"
PG = ["psql", "-X", "-q", "-h", "/tmp", "-p", "5544", "-U", "postgres", "-d", DB, "-At", "-v", "ON_ERROR_STOP=0"]
NEW = "20270324000000_table_cheats"
passed = failed = 0


def run(sql="", user=None, file=None):
    pre = f"set role authenticated; select set_config('request.jwt.claim.sub','{user}',false);" if user else ""
    p = subprocess.run(PG + (["-f", str(file)] if file else ["-c", pre + sql]), capture_output=True, text=True)
    out = [l for l in p.stdout.split("\n") if l != ""][1 if user else 0:]
    return (out[-1] if out else ""), p.stderr.strip()


def do(sql, user=None):
    out, e = run(sql, user)
    assert "ERROR" not in e, (sql, e)
    return out


def js(sql, user=None):
    return json.loads(do(sql, user) or "null")


def check(name, cond, info=""):
    global passed, failed
    passed, failed = passed + bool(cond), failed + (not cond)
    print("  PASS" if cond else "  FAIL", name, "" if cond else str(info)[:600])


def apply(name, down=False):
    return run(file=ROOT / ("rollback" if down else "migrations") / f"{name}{'.down' if down else ''}.sql")[1]


run("do $$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if; exception when duplicate_object or unique_violation then null; end $$")
for f in ("shim", "shim_realtime", "shim_chat", "shim_net"):
    run(file=ROOT / "verification" / f"{f}.sql")
run("alter table storage.objects add column if not exists created_at timestamptz default now(); alter table auth.users add column if not exists last_sign_in_at timestamptz")
for m in sorted(p.stem for p in (ROOT / "migrations").glob("*.sql")):
    if m < NEW:
        e = apply(m)
        assert "ERROR" not in e, (m, e)
do("update public.chat_limits set max_count = 100000")


def user(n):
    i = str(uuid.uuid4())
    do(f"insert into auth.users (id, email, raw_user_meta_data) values ('{i}', '{n}@t.local', '{{\"username\": \"{n}_x\", \"display_name\": \"{n}\"}}')")
    return i


def play(game, people, scores, *, winners=None, gone=(), absent=(), left=()):
    """One finished match, booked by the function every real one is booked by. The result of each player."""
    rid, sid = str(uuid.uuid4()), str(uuid.uuid4())
    state = {"scores": dict(zip(people, scores)), "settings": {}, "engine": {}, "gone": list(gone)}
    if winners is not None:
        state["winners"] = list(winners)
    if absent:
        state["absent"] = list(absent)
    arr = "array[" + ",".join(f"'{p}'::uuid" for p in people) + "]"
    sql = f"""insert into public.game_rooms (id, game_id, host_id, name, visibility, code, min_players, max_players, settings, source, status)
      values ('{rid}', '{game}', '{people[0]}', 'T', 'public', public._game_code(), 2, 8, '{{}}', 'matchmaking', 'in_progress');
    insert into public.game_room_participants (room_id, user_id, role, status) select '{rid}', p, 'player', 'joined' from unnest({arr}) p;
    insert into public.game_sessions (id, room_id, game_id, players, state, started_at) values ('{sid}', '{rid}', '{game}', {arr}, '{json.dumps(state)}', now() - interval '600 seconds');"""
    for p in left:
        sql += f"update public.game_room_participants set status = 'left' where room_id = '{rid}' and user_id = '{p}';"
    do(sql + f"select public._game_finish('{sid}');")
    return {r["user_id"]: r for r in js(f"select jsonb_agg(to_jsonb(r)) from public.game_results r where r.session_id = '{sid}'")}


def race(game, people, seconds, cars=None):
    """A race that has been running for so long."""
    rid, sid = str(uuid.uuid4()), str(uuid.uuid4())
    settings = {"track": "city_night", "laps": 1, "mode": "classic", "nitro": True} if game == "racing" else {"course": "canyon", "difficulty": "easy"}
    state = {"scores": {p: 0 for p in people}, "settings": settings, "seed": 7, "cut_ms": 600000 if game == "racing" else 180000, "runs": {p: {"status": "racing"} for p in people}}
    arr = "array[" + ",".join(f"'{p}'::uuid" for p in people) + "]"
    do(f"""insert into public.game_rooms (id, game_id, host_id, name, visibility, code, min_players, max_players, settings, source, status)
      values ('{rid}', '{game}', '{people[0]}', 'T', 'public', public._game_code(), 2, 7, '{json.dumps(settings)}', 'manual', 'in_progress');
    insert into public.game_room_participants (room_id, user_id, role, status) select '{rid}', p, 'player', 'joined' from unnest({arr}) p;
    insert into public.game_sessions (id, room_id, game_id, players, state, phase, started_at, deadline)
      values ('{sid}', '{rid}', '{game}', {arr}, '{json.dumps(state)}'::jsonb || jsonb_build_object('start_at', now() - interval '{seconds} seconds'), 'race', now(), now() + interval '400 seconds');""")
    return rid


def later(rid, seconds):
    do(f"update public.game_sessions set state = jsonb_set(state, '{{start_at}}', to_jsonb((state->>'start_at')::timestamptz - interval '{seconds} seconds')) where room_id = '{rid}'")


def crossed(rid, who):
    return js(f"select public.game_act('{rid}', '{uuid.uuid4()}', '{{\"type\": \"crossed\"}}'::jsonb)", who)


def send(game, rid, who, ms, car="nomad_x"):
    """What the judge writes after it has replayed a run of this length. Empty when it was taken, else why not."""
    call = f"racing_submit_record('{who}', '{rid}', {ms}, {ms}, 0, '{car}')" if game == "racing" else f"subway_submit_record('{who}', 'race', '{rid}', {ms}, 1, true, 'canyon', 'easy', 7)"
    e = run(f"set role service_role; select public.{call}")[1]
    return e.split("ERROR:")[1].split("\n")[0].strip() if "ERROR" in e else ""


A, B, C, D = (user(n) for n in ("ayse", "burak", "ceren", "deniz"))
for u in (A, B, C, D):
    do(f"select public._economy_ensure_user('{u}')")
own = lambda u, car: do(f"select public._racing_vehicle_owned('{u}', '{car}')") == "t"
fast = next((c for c in ("vortex_r", "pulse_e", "falcon_s", "aurora_gt") if not own(A, c)), None)

print("== the tricks, before")
r = play("ludo", [A, B], [40, 3], absent=[A])
check("the line pulled out, the computer wins, and the win is one's own", r[A]["outcome"] == "win", r)
rid = race("subway", [A, B], 130)
check("Rüzgâr Kuryeleri: a ride of 60 s that took 130 s", send("subway", rid, A, 60000) == "")
rid = race("racing", [A, B], 65)
crossed(rid, A)
later(rid, 120)
check("Racing: the line \"crossed\" long before the tape", send("racing", rid, A, 65000) == "")
rid = race("racing", [A, B], 66)
check(f"Racing: a car nobody gave me ({fast})", fast is not None and send("racing", rid, A, 65000, fast) == "")

e = apply(NEW)
check("applies", "ERROR" not in e, e)
check("applies twice", "ERROR" not in apply(NEW))

print("== whoever does not play does not win")
r = play("ludo", [A, B], [40, 3], absent=[A])
check("the computer's points are nobody's win: the one who stayed has won", r[A]["outcome"] == "loss" and r[A]["metadata"]["left"] is True and r[B]["outcome"] == "win" and r[B]["rank"] == 1, r)
r = play("batak", [A, B, C, D], [50, 20, 10, 5], gone=[A])
check("slept out of a table of four: last, and the best of the others wins", r[A]["rank"] == 4 and r[B]["outcome"] == "win" and r[C]["outcome"] == "loss", r)
r = play("batak", [A, B, C, D], [50, 20, 50, 20], winners=[A, C], absent=[A])
check("one of a pair left it to the computer: only the partner has won", r[A]["outcome"] == "loss" and r[C]["outcome"] == "win" and r[B]["outcome"] == "loss", r)
r = play("batak", [A, B, C, D], [50, 20, 50, 20], winners=[A, C], absent=[A, C])
check("both of a pair: the other side has won", [r[x]["outcome"] for x in (A, B, C, D)] == ["loss", "win", "loss", "win"], r)
r = play("dodgeball", [A, B], [1, 1], winners=[])
check("a match the computers won stays lost for everybody", [r[x]["outcome"] for x in (A, B)] == ["loss", "loss"], r)
r = play("ludo", [A, B], [40, 3])
check("an ordinary match is as before", r[A]["outcome"] == "win" and r[B]["outcome"] == "loss")
r = play("ludo", [A, B], [7, 7])
check("a draw stays a draw", r[A]["outcome"] == "draw" and r[B]["outcome"] == "draw")
r = play("ludo", [A, B], [40, 3], left=[A])
check("whoever left the room has lost, as before", r[A]["outcome"] == "loss" and r[B]["outcome"] == "win")
r = play("ludo", [A, B], [40, 3], absent=[A, B])
check("nobody there at the end: nobody wins", [r[x]["outcome"] for x in (A, B)] == ["loss", "loss"], r)

for game, name in (("subway", "Rüzgâr Kuryeleri"), ("racing", "Racing")):
    print("==", name)
    rid = race(game, [A, B, C], 130)
    check("slow motion is refused", send(game, rid, A, 60000) == "behind_clock")
    crossed(rid, B)
    check("a mark now does not help a tape from long ago", send(game, rid, B, 60000) == "behind_clock")
    rid = race(game, [A, B, C], 30)
    crossed(rid, A)
    later(rid, 90)
    check("a mark made too early counts for nothing", send(game, rid, A, 60000) == "behind_clock")
    rid = race(game, [A, B, C], 60)
    crossed(rid, A)
    later(rid, 100)
    check("after the mark the tape has to come soon", send(game, rid, A, 60000) == "behind_clock")
    rid = race(game, [A, B, C], 61)
    check("the mark is taken once", (crossed(rid, A) or {}).get("ok") is True)
    later(rid, 20)
    check("an honest run whose tape needed 20 s through a bad line", send(game, rid, A, 60000) == "")
    check("an honest run without a mark (an app from before)", send(game, rid, B, 70000) == "")
    check("no run is faster than the clock", send(game, rid, C, 90000) == "too_fast")

print("== the car")
rid = race("racing", [A, B], 66)
check("somebody else's car is refused", send("racing", rid, A, 65000, fast) == "item_locked")
check("the one everybody has is not", send("racing", rid, A, 65000, "nomad_x") == "", own(A, "nomad_x"))
do(f"insert into public.racing_lobby_cars (room_id, user_id, vehicle_id, paint) values ('{rid}', '{B}', '{fast}', 0)")
N = user("yeni")
fresh = race("racing", [N, B], 66)
check("whoever has never opened a shop still drives the car everybody has", send("racing", fresh, N, 65000, "nomad_x") == "")
check("a car chosen in the waiting room was looked at there", send("racing", rid, B, 65000, fast) == "")

print("== rollback")
e = apply(NEW, down=True)
check("rolls back", "ERROR" not in e, e)
check("and is as before", play("ludo", [A, B], [40, 3], absent=[A])[A]["outcome"] == "win")
check("applies again", "ERROR" not in apply(NEW))
print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
