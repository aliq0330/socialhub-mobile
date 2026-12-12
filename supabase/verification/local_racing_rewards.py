# SocialHub Racing, phase 6: migration 20261215000000_racing_rewards.sql (+ rollback) against a LOCAL throwaway Postgres. Not for
# production. Rewards are booked by the database when a race completes (never by a phone), the amounts match the shared table
# (racing_rewards_table.json, also checked against the TypeScript mirror), the daily cap, the streak, achievements, unlocks (level,
# coins, no double spend) and locked reward paints in the lobby. Every refusal must come from the DATABASE. Helpers are the ones
# of local_racing.py.
# Setup: createdb -h /tmp -p 5544 -U postgres rr && python3 local_racing_rewards.py rr
import json, pathlib, subprocess, sys, uuid

HERE = pathlib.Path(__file__).resolve().parent
exec(open(HERE / "local_racing.py").read().split("for f in (\"verification/shim.sql\"")[0])
DB = sys.argv[1] if len(sys.argv) > 1 else "rr"
PG[PG.index("-d") + 1] = DB
BOARDS, LOBBY = "20261213000000_racing_boards.sql", "20261214000000_racing_lobby.sql"
REW, REW_DOWN = "20261215000000_racing_rewards.sql", "20261215000000_racing_rewards.down.sql"
TABLE = json.load(open(HERE / "racing_rewards_table.json"))

for f in ("verification/shim.sql", "verification/shim_realtime.sql", "verification/shim_chat.sql"):
    run("", file=ROOT / f)
run("do $$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if; end $$;"
    "grant usage on schema public to service_role")
for m in MIGS + (NEW, BOARDS, LOBBY):
    o, e = run("", file=ROOT / "migrations" / m)
    assert "ERROR" not in e, (m, e)

print("== apply (twice: idempotent)")
for i in range(2):
    o, e = run("", file=ROOT / "migrations" / REW)
    check(f"run {i + 1} has no error", "ERROR" not in e, e)
check("6 reward items after two runs", val("select count(*) from public.reward_items")[0] == "6")

names = "abcdefghijklmnop"
ids = {n: str(uuid.uuid4()) for n in names}
for n, i in ids.items():
    run(f"insert into auth.users(id,email,raw_user_meta_data) values('{i}','{n}@x.co','{{\"username\":\"driver_{n}x\",\"display_name\":\"Driver {n}\"}}')")
U = ids
A, B, C, D, E, F = U["a"], U["b"], U["c"], U["d"], U["e"], U["f"]


def me(user):
    return js("select public.rewards_me()", user)


def unlock(user, item):
    return js(f"select public.rewards_unlock('{item}')", user)


def events(user, source="racing"):
    return js(f"select coalesce(jsonb_agg(jsonb_build_object('xp', xp, 'coins', coins, 'detail', detail, 'session', session_id) order by id), '[]') "
              f"from public.reward_events where user_id = '{user}' and source = '{source}'")[0]


def race(host, others, settings=None, results=None, giveup=()):
    """A real race through the room engine: host + others fill the room, the countdown ends, `giveup` drivers give up,
    the service role records each (user, ms) of `results` (as the Edge Function would after the replay)."""
    R = room_of(host, 1 + len(others), settings)[0]
    for o in others:
        run(f"select public.game_join_room('{R}')", o)
    go(R)
    state(R, host)
    # The server refuses a time longer than the clock (too_fast) or much shorter (behind_clock): pretend the race began just before.
    ride_for(R, max([ms for _, ms in (results or [])] + [30000]) / 1000 + 3)
    for g in giveup:
        act(R, g, {"type": "giveup"})
    for u, ms in (results or []):
        record(u, R, ms)
    return R


def session_of(room):
    return val(f"select id from public.game_sessions where room_id = '{room}' order by started_at desc limit 1")[0]


print("== grants and RLS")
for t in ("reward_profiles", "reward_events", "reward_items", "reward_unlocks"):
    check(f"RLS is on for {t}", val(f"select relrowsecurity from pg_class where oid = 'public.{t}'::regclass")[0] == "t")
    check(f"no client read on {t}", "permission denied" in run(f"select * from public.{t}", A)[1])
check("no client write on reward_profiles", "permission denied" in run(f"insert into public.reward_profiles (user_id, coins) values ('{A}', 99999)", A)[1])
check("no client update of coins", "permission denied" in run(f"update public.reward_profiles set coins = 99999", A)[1])
check("no client unlock row", "permission denied" in run(f"insert into public.reward_unlocks (user_id, item_id) values ('{A}', 'racing_paint_gold')", A)[1])
for fn in ("public.rewards_me()", "public.rewards_unlock(text)", "public.racing_set_car(uuid,text,integer)"):
    check(f"a signed-in client may call {fn}", val(f"select has_function_privilege('authenticated', '{fn}', 'execute')")[0] == "t")
    check(f"anon may not call {fn}", val(f"select has_function_privilege('anon', '{fn}', 'execute')")[0] == "f")
for fn in ("public._racing_award()", "public._racing_reward(text,integer,integer,integer,boolean)", "public._reward_level(integer)",
           "public._reward_level_xp(integer)", "public._reward_const(text)", "public._racing_paint_owned(uuid,integer)",
           "public._racing_car_ok(text,integer)", "public._racing_view(public.game_sessions,uuid)"):
    check(f"client cannot execute {fn}", val(f"select has_function_privilege('authenticated', '{fn}', 'execute')")[0] == "f")
for fn in ("rewards_me", "rewards_unlock", "_racing_award", "_racing_paint_owned", "racing_set_car", "_racing_view"):
    check(f"{fn} is SECURITY DEFINER with an empty search_path",
          val(f"select prosecdef::text || ':' || array_to_string(proconfig, ',') from pg_proc where proname='{fn}'")[0] == 'true:search_path=""')
check("no session: rewards_me refused", "not_signed_in" in run("select public.rewards_me()", role="authenticated")[1])
check("no session: rewards_unlock refused", "not_signed_in" in run("select public.rewards_unlock('racing_paint_gold')", role="authenticated")[1])
check("award trigger exists on game_sessions", val("select count(*) from pg_trigger where tgname = 'game_sessions_racing_award'")[0] == "1")

print("== the SQL gives the numbers of the shared table (same table as the TypeScript test)")
rows = ",".join(
    f"('{st}', {'null' if p is None else p}, {n}, {l}, {'true' if f else 'false'}, {xp}, {c})" for st, p, n, l, f, xp, c in TABLE["race"])
bad, e = val(f"select count(*) from (values {rows}) t(st, place, drivers, laps, first, xp, coins) "
             "where public._racing_reward(st, place, drivers, laps, first) <> jsonb_build_object('xp', xp, 'coins', coins)")
check(f"all {len(TABLE['race'])} race rows match", bad == "0", (bad, e))
lv = ",".join(f"({x}, {l})" for x, l in TABLE["level"])
bad, e = val(f"select count(*) from (values {lv}) t(xp, lvl) where public._reward_level(xp) <> lvl")
check(f"all {len(TABLE['level'])} level rows match", bad == "0", (bad, e))
check("levels 1..99 round-trip through their thresholds",
      val("select count(*) from generate_series(1, 99) l where public._reward_level(public._reward_level_xp(l)) <> l "
          "or (l > 1 and public._reward_level(public._reward_level_xp(l) - 1) <> l - 1)")[0] == "0")

print("== a fresh user has nothing")
m, e = me(A)
check("rewards_me: level 1, 0 XP, 0 coins, all items locked", m and m["level"] == 1 and m["xp"] == 0 and m["coins"] == 0 and m["next_level_xp"] == 100
      and len(m["items"]) == 6 and not any(i["owned"] for i in m["items"]) and m["recent"] == [], (m, e))
check("seven achievements, none done", m and [a["id"] for a in m["achievements"]] ==
      ["first_race", "first_win", "podiums_10", "races_25", "wins_10", "streak_7", "level_10"] and all(a["progress"] == (1 if a["id"] == "level_10" else 0) for a in m["achievements"]), m and m["achievements"])

print("== a 3-driver race: A first, B second, C gives up")
R1 = race(A, [B, C], {"laps": 3}, giveup=[C], results=[(A, 60000)])
check("race still running after A finished (B is racing)", state(R1, A)["session"]["status"] == "in_progress")
check("no reward while the race runs", events(A) == [])
record(B, R1, 64000)
s = state(R1, A)
check("race completed", s["session"]["status"] == "completed", s["session"]["status"])
ea, eb, ec = events(A), events(B), events(C)
check("A: 1st of 3, 3 laps, first race today: 40+30+40+50+25 = 185 XP, 10+10+15 = 35 coins",
      len(ea) == 1 and ea[0]["xp"] == 185 and ea[0]["coins"] == 35 and ea[0]["detail"]["place"] == 1 and ea[0]["detail"]["first_today"], ea)
check("B: 2nd of 3: 40+30+20+25 = 115 XP, 15 coins", len(eb) == 1 and eb[0]["xp"] == 115 and eb[0]["coins"] == 15, eb)
check("C gave up: 10 XP, 0 coins", len(ec) == 1 and ec[0]["xp"] == 10 and ec[0]["coins"] == 0 and ec[0]["detail"]["status"] == "dnf", ec)
check("A's level went 1 -> 2 (recorded on the event)", ea[0]["detail"]["level_before"] == 1 and ea[0]["detail"]["level_after"] == 2)
rv = s["session"]["view"]["reward"]
check("the race view gives A only A's own reward", rv and rv["xp"] == 185 and rv["coins"] == 35, rv)
check("the race view gives B B's reward", state(R1, B)["session"]["view"]["reward"]["xp"] == 115)
m = me(A)[0]
check("rewards_me(A): level 2, 185 XP, 35 coins, 1 race, 1 win, 1 podium, streak 1",
      m["level"] == 2 and m["xp"] == 185 and m["coins"] == 35 and m["races"] == 1 and m["wins"] == 1 and m["podiums"] == 1
      and m["streak_days"] == 1 and m["level_xp"] == 100 and m["next_level_xp"] == 300 and m["races_today"] == 1, m)
ach = {a["id"]: a["progress"] for a in m["achievements"]}
check("achievements: first race and first win done", ach["first_race"] == 1 and ach["first_win"] == 1 and ach["podiums_10"] == 1, ach)
check("recent shows the race", len(m["recent"]) == 1 and m["recent"][0]["source"] == "racing" and m["recent"][0]["xp"] == 185)

print("== booked once")
S1 = session_of(R1)
run(f"update public.game_sessions set status = 'in_progress' where id = '{S1}'")
run(f"update public.game_sessions set status = 'completed' where id = '{S1}'")
check("completing the same session again books nothing more", len(events(A)) == 1 and len(events(B)) == 1 and me(A)[0]["xp"] == 185)
check("a unique index stops a second row", "duplicate key" in run(
    f"insert into public.reward_events (user_id, source, session_id, xp, coins) values ('{A}', 'racing', '{S1}', 1, 1)")[1])

print("== second race today: no first-race bonus")
R2 = race(A, [B], {"laps": 1}, results=[(B, 30000), (A, 31000)])
ea, eb = events(A), events(B)
check("B wins 1 lap of 2: 40+10+20+50 = 120 XP (no bonus), 10+5+15 = 30 coins", eb[-1]["xp"] == 120 and eb[-1]["coins"] == 30 and not eb[-1]["detail"]["first_today"], eb[-1])
check("A 2nd of 2: 50 XP, 10 coins", ea[-1]["xp"] == 50 and ea[-1]["coins"] == 10, ea[-1])

print("== left the room: nothing; a driver alone: nothing")
R3 = race(D, [E, F], {"laps": 1})
run(f"select public.game_leave_room('{R3}')", F)
record(D, R3, 30000); record(E, R3, 32000)
check("race completed", state(R3, D)["session"]["status"] == "completed")
check("F left: no reward row", events(F) == [])
check("D and E rewarded", len(events(D)) == 1 and len(events(E)) == 1)
fake = str(uuid.uuid4())
run(f"insert into public.game_sessions (id, room_id, game_id, status, players, state) select '{fake}', room_id, 'racing', 'in_progress', "
    f"array['{U['g']}'::uuid], jsonb_build_object('settings', jsonb_build_object('laps', 1), 'runs', jsonb_build_object('{U['g']}', "
    f"jsonb_build_object('status', 'finished', 'place', 1))) from public.game_sessions where id = '{S1}'")
run(f"update public.game_sessions set status = 'completed' where id = '{fake}'")
check("a one-driver session books nothing", events(U["g"]) == [])
run(f"delete from public.game_sessions where id = '{fake}'")
other = str(uuid.uuid4())
run(f"insert into public.game_sessions (id, room_id, game_id, status, players, state) select '{other}', room_id, 'trivia', 'in_progress', "
    f"array['{U['h']}'::uuid, '{U['i']}'::uuid], jsonb_build_object('runs', jsonb_build_object('{U['h']}', "
    f"jsonb_build_object('status', 'finished', 'place', 1))) from public.game_sessions where id = '{S1}'")
run(f"update public.game_sessions set status = 'completed' where id = '{other}'")
check("another game's session books nothing", events(U["h"]) == [])
run(f"delete from public.game_sessions where id = '{other}'")

print("== daily cap: after 20 rewarded races today, a race counts but gives nothing")
run(f"insert into public.reward_events (user_id, source, xp, coins, detail) select '{U['j']}', 'racing', 10, 0, '{{\"status\":\"dnf\"}}' from generate_series(1, 20)")
run(f"insert into public.reward_profiles (user_id, xp, races) values ('{U['j']}', 200, 20)")
R4 = race(U["j"], [U["k"]], {"laps": 1}, results=[(U["j"], 30000), (U["k"], 31000)])
ej = events(U["j"])
check("the 21st race of the day: 0 XP, 0 coins, capped", ej[-1]["xp"] == 0 and ej[-1]["coins"] == 0 and ej[-1]["detail"]["capped"], ej[-1])
mj = me(U["j"])[0]
check("still counted as a race and a win", mj["races"] == 21 and mj["wins"] == 1 and mj["xp"] == 200, mj)
check("K (not capped) earned normally", events(U["k"])[-1]["xp"] == 50 + 25)

print("== streak")
run(f"update public.reward_profiles set last_race_day = (now() at time zone 'Europe/Istanbul')::date - 1, streak_days = 6, best_streak = 6 where user_id = '{D}'")
R5 = race(D, [E], {"laps": 1}, results=[(D, 30000), (E, 31000)])
md = me(D)[0]
check("raced yesterday with a 6-day streak -> 7 today, best 7, achievement done", md["streak_days"] == 7 and md["best_streak"] == 7
      and {a["id"]: a["progress"] for a in md["achievements"]}["streak_7"] == 7, md)
run(f"update public.reward_profiles set last_race_day = (now() at time zone 'Europe/Istanbul')::date - 3 where user_id = '{D}'")
check("no race for 3 days: rewards_me shows streak 0, best stays 7", me(D)[0]["streak_days"] == 0 and me(D)[0]["best_streak"] == 7)
R6 = race(D, [E], {"laps": 1}, results=[(D, 30000), (E, 31000)])
check("next race starts a new streak at 1", me(D)[0]["streak_days"] == 1 and me(D)[0]["best_streak"] == 7)

print("== unlocks")
check("unknown item", "not_found" in unlock(A, "racing_paint_moon")[1])
m = me(A)[0]
check("A has level 2 and 45 coins", m["level"] == 2 and m["coins"] == 45, m)
check("chrome (level 2, 100 coins) with 45 coins: not_enough_coins", "not_enough_coins" in unlock(A, "racing_paint_chrome")[1])
check("gold needs level 3: level_too_low", "level_too_low" in unlock(A, "racing_paint_gold")[1])
check("nothing was spent by refusals", me(A)[0]["coins"] == 45)
run(f"update public.reward_profiles set coins = 1000 where user_id = '{A}'")
r, e = unlock(A, "racing_paint_chrome")
check("chrome unlocked, 900 coins left", r and r["ok"] and r["coins"] == 900, (r, e))
check("again: already_owned, coins unchanged", "already_owned" in unlock(A, "racing_paint_chrome")[1] and me(A)[0]["coins"] == 900)
check("rewards_me shows chrome owned", [i["id"] for i in me(A)[0]["items"] if i["owned"]] == ["racing_paint_chrome"])
check("the spend is in the history (-100)", events(A, "unlock")[-1]["coins"] == -100)

print("== no double spend: two unlocks at the same moment with coins for one")
run(f"insert into public.reward_profiles (user_id, coins) values ('{U['l']}', 60)")
pre = f"set role authenticated; select set_config('request.jwt.claim.sub','{U['l']}',false);"
procs = [subprocess.Popen(PG + ["-c", pre + f"select pg_sleep(0.3); select public.rewards_unlock('{it}')"], stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
         for it in ("racing_paint_neon_pink", "racing_paint_neon_cyan")]
outs = [p.communicate() for p in procs]
ok = sum('"ok": true' in o for o, _ in outs)
check("exactly one of two parallel unlocks went through, coins 0, never negative", ok == 1 and me(U["l"])[0]["coins"] == 0, outs)

print("== reward paints in the lobby")
RL = room_of(A, 3)[0]
run(f"select public.game_join_room('{RL}')", B)
check("A (owns chrome) may pick paint 9", run(f"select public.racing_set_car('{RL}', 'vortex_r', 9)", A)[1] == "")
check("A may not pick gold (8): item_locked", "item_locked" in run(f"select public.racing_set_car('{RL}', 'vortex_r', 8)", A)[1])
check("B (owns nothing) may not pick neon pink (10)", "item_locked" in run(f"select public.racing_set_car('{RL}', 'vortex_r', 10)", B)[1])
check("free paints stay free for B", run(f"select public.racing_set_car('{RL}', 'vortex_r', 7)", B)[1] == "")
check("paint 14 does not exist", "invalid_settings" in run(f"select public.racing_set_car('{RL}', 'vortex_r', 14)", A)[1])
check("the lobby shows A's chrome", state(RL, B)["lobby"]["cars"][A] == {"vehicle_id": "vortex_r", "paint": 9})

print("== rollback, then apply again")
o, e = run("", file=ROOT / "rollback" / REW_DOWN)
check("rollback has no error", "ERROR" not in e, e)
check("reward tables gone", val("select count(*) from pg_class where relname in ('reward_profiles','reward_events','reward_items','reward_unlocks')")[0] == "0")
check("trigger gone", val("select count(*) from pg_trigger where tgname = 'game_sessions_racing_award'")[0] == "0")
check("rewards_me gone", val("select count(*) from pg_proc where proname in ('rewards_me','rewards_unlock','_racing_award')")[0] == "0")
check("phase 4 paint range back (8 refused)", "invalid_settings" in run(f"select public.racing_set_car('{RL}', 'vortex_r', 8)", A)[1])
check("phase 4 lobby still works", run(f"select public.racing_set_car('{RL}', 'falcon_s', 2)", A)[1] == "")
R7 = race(U["m"], [U["n"]], {"laps": 1}, results=[(U["m"], 30000), (U["n"], 31000)])
check("a race completes without the reward tables", state(R7, U["m"])["session"]["status"] == "completed")
o, e = run("", file=ROOT / "migrations" / REW)
check("migration applies again after the rollback", "ERROR" not in e, e)
R8 = race(U["o"], [U["p"]], {"laps": 1}, results=[(U["o"], 30000), (U["p"], 31000)])
check("rewards are booked again", len(events(U["o"])) == 1 and events(U["o"])[0]["xp"] == 40 + 10 + 20 + 50 + 25)

print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
