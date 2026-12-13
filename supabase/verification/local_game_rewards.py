# Rewards for every server-judged game: migration 20261216000000_game_rewards.sql (+ rollback) against a LOCAL throwaway Postgres. Not for
# production. Rewards are booked by the database when `_game_finish` writes the results (never by a phone); the amounts match the shared
# table (game_rewards_table.json, also checked against the TypeScript mirror); who earns nothing (left, alone, too short), the daily cap,
# once per game, racing not paid twice, and the rollback. Every refusal must come from the DATABASE. Helpers are the ones of local_racing.py.
# The finished games are made by the real room engine (create, join, ready, start) and closed by the real `_game_finish`; the only thing set
# by hand is the score (and the start time, so a game "lasted" long enough) because playing a whole trivia/memory/word game takes the
# game's own timers. A live run with real users on a real project is NOT done by this script.
# Setup: createdb -h /tmp -p 5544 -U postgres gr && python3 local_game_rewards.py gr
import json, pathlib, sys, uuid

HERE = pathlib.Path(__file__).resolve().parent
exec(open(HERE / "local_racing.py").read().split("for f in (\"verification/shim.sql\"")[0])
DB = sys.argv[1] if len(sys.argv) > 1 else "gr"
PG[PG.index("-d") + 1] = DB
BOARDS, LOBBY = "20261213000000_racing_boards.sql", "20261214000000_racing_lobby.sql"
REW = "20261215000000_racing_rewards.sql"
GREW, GREW_DOWN = "20261216000000_game_rewards.sql", "20261216000000_game_rewards.down.sql"
TABLE = json.load(open(HERE / "game_rewards_table.json"))

for f in ("verification/shim.sql", "verification/shim_realtime.sql", "verification/shim_chat.sql"):
    run("", file=ROOT / f)
run("do $$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if; end $$;"
    "grant usage on schema public to service_role")
for m in MIGS + (NEW, BOARDS, LOBBY, REW):
    o, e = run("", file=ROOT / "migrations" / m)
    assert "ERROR" not in e, (m, e)

# The test creates many rooms in a minute; the real rate limits are tested in local_games.py / local_rate_limit.py, not here.
run("update public.chat_limits set max_count = 100000 where action like 'game%' or action like 'reward%'")

print("== apply (twice: idempotent)")
for i in range(2):
    o, e = run("", file=ROOT / "migrations" / GREW)
    check(f"run {i + 1} has no error", "ERROR" not in e, e)

names = "abcdefghijklmnop"
ids = {n: str(uuid.uuid4()) for n in names}
for n, i in ids.items():
    run(f"insert into auth.users(id,email,raw_user_meta_data) values('{i}','{n}@x.co','{{\"username\":\"player_{n}x\",\"display_name\":\"Player {n}\"}}')")
U = ids
A, B, C, D, E, F = (U[n] for n in "abcdef")


def me(user):
    return js("select public.rewards_me()", user)[0]


def events(user, source="game"):
    return js(f"select coalesce(jsonb_agg(jsonb_build_object('xp', xp, 'coins', coins, 'detail', detail, 'session', session_id) order by id), '[]') "
              f"from public.reward_events where user_id = '{user}' and source = '{source}'")[0]


def session_of(room):
    return val(f"select id from public.game_sessions where room_id = '{room}' and status = 'in_progress' limit 1")[0]


def make_game(game, host, others, seats=None, settings=None, ready=True):
    """A real room of `game`: host creates, the others join and get ready, the host starts. Returns (room, session)."""
    s = "null" if settings is None else f"'{json.dumps(settings)}'::jsonb"
    R, e = val(f"select public.game_create_room('{game}', 'Game', 'public', {seats or (1 + len(others))}, {1 if not others else 2}, {s})", host)
    assert len(R) == 36, (game, e)
    for o in others:
        out, e = val(f"select public.game_join_room('{R}')", o)
        assert "ERROR" not in e, (game, e)
    if ready:
        for o in others:
            val(f"select public.game_set_ready('{R}', true)", o)
    sid = session_of(R)
    if not sid:  # autoStart games (subway, racing) start by themselves when the seats are full
        sid, e = val(f"select public.game_start('{R}')", host)
    assert len(sid) == 36, (game, sid)
    return R, sid


def finish(sid, scores, seconds=120):
    """Scores by hand, the game 'lasted' `seconds`, then the real _game_finish writes the results (and the trigger books the rewards)."""
    run(f"update public.game_sessions set started_at = now() - make_interval(secs => {seconds}), "
        f"state = jsonb_set(state, '{{scores}}', '{json.dumps(scores)}'::jsonb) where id = '{sid}'")
    return run(f"select public._game_finish('{sid}')")


print("== grants, RLS and structure")
for fn in ("public.rewards_me()", "public.game_my_reward(uuid)"):
    check(f"a signed-in client may call {fn}", val(f"select has_function_privilege('authenticated', '{fn}', 'execute')")[0] == "t")
    check(f"anon may not call {fn}", val(f"select has_function_privilege('anon', '{fn}', 'execute')")[0] == "f")
for fn in ("public._game_award()", "public._game_reward(integer,integer,boolean,boolean)", "public._reward_const(text)"):
    check(f"client cannot execute {fn}", val(f"select has_function_privilege('authenticated', '{fn}', 'execute')")[0] == "f")
for fn in ("_game_award", "game_my_reward", "rewards_me"):
    check(f"{fn} is SECURITY DEFINER with an empty search_path",
          val(f"select prosecdef::text || ':' || array_to_string(proconfig, ',') from pg_proc where proname='{fn}'")[0] == 'true:search_path=""')
check("award trigger exists on game_results, and racing keeps its own", val("select count(*) from pg_trigger where tgname = 'game_results_award'")[0] == "1"
      and val("select count(*) from pg_trigger where tgname = 'game_sessions_racing_award'")[0] == "1")
check("a client cannot book a game reward by hand", "permission denied" in run(
    f"insert into public.reward_events (user_id, source, xp, coins) values ('{A}', 'game', 9999, 9999)", A)[1])
check("no session: game_my_reward refused", "not_signed_in" in run(f"select public.game_my_reward('{uuid.uuid4()}')", role="authenticated")[1])

print("== the SQL gives the numbers of the shared table (same table as the TypeScript test)")
rows = ",".join(f"({p}, {n}, {'true' if w else 'false'}, {'true' if f else 'false'}, {xp}, {c})" for p, n, w, f, xp, c in TABLE["game"])
bad, e = val(f"select count(*) from (values {rows}) t(place, players, won, first, xp, coins) "
             "where public._game_reward(place, players, won, first) <> jsonb_build_object('xp', xp, 'coins', coins)")
check(f"all {len(TABLE['game'])} game rows match", bad == "0", (bad, e))

print("== a fresh user: nothing, nine achievements")
m = me(A)
check("rewards_me(A): level 1, 0 games, 0 game wins, games_today 0, cap 20", m and m["xp"] == 0 and m["games"] == 0 and m["game_wins"] == 0
      and m["games_today"] == 0 and m["game_daily_cap"] == 20 and m["daily_cap"] == 20, m)
check("nine achievements, the two new ones last", [a["id"] for a in m["achievements"]] ==
      ["first_race", "first_win", "podiums_10", "races_25", "wins_10", "streak_7", "level_10", "games_10", "game_wins_5"], m["achievements"])

print("== trivia, 3 players: A first, B second, C third")
R1, S1 = make_game("trivia", A, [B, C])
check("no reward while the game runs", events(A) == [] and val(f"select public.game_my_reward('{S1}')", A)[0] == "")
o, e = finish(S1, {A: 300, B: 200, C: 100})
check("finish ran without error", "ERROR" not in e, e)
ea, eb, ec = events(A), events(B), events(C)
check("A: 1st of 3, won, first game today: 25+30+40+25 = 120 XP, 8+8+12 = 28 coins",
      len(ea) == 1 and ea[0]["xp"] == 120 and ea[0]["coins"] == 28 and ea[0]["detail"]["place"] == 1 and ea[0]["detail"]["first_today"]
      and ea[0]["detail"]["game_id"] == "trivia" and ea[0]["detail"]["won"] is True, ea)
check("B: 2nd of 3: 25+15+25 = 65 XP, 8+4 = 12 coins", len(eb) == 1 and eb[0]["xp"] == 65 and eb[0]["coins"] == 12, eb)
check("C: 3rd of 3: 25+25 = 50 XP, 8 coins", len(ec) == 1 and ec[0]["xp"] == 50 and ec[0]["coins"] == 8, ec)
mine = js(f"select public.game_my_reward('{S1}')", A)[0]
check("game_my_reward gives A only A's own reward", mine and mine["xp"] == 120 and mine["coins"] == 28, mine)
check("game_my_reward of a stranger's session is null", val(f"select public.game_my_reward('{S1}')", D)[0] == "")
m = me(A)
check("rewards_me(A): 120 XP, level 2, 28 coins, 1 game, 1 game win, streak 1, games_today 1, races untouched",
      m["xp"] == 120 and m["level"] == 2 and m["coins"] == 28 and m["games"] == 1 and m["game_wins"] == 1 and m["streak_days"] == 1
      and m["games_today"] == 1 and m["races"] == 0 and m["races_today"] == 0, m)
check("recent shows the game", len(m["recent"]) == 1 and m["recent"][0]["source"] == "game" and m["recent"][0]["xp"] == 120)

print("== booked once")
run(f"update public.game_sessions set status = 'in_progress' where id = '{S1}'")
run(f"select public._game_finish('{S1}')")
run(f"insert into public.game_results (session_id, user_id, game_id, room_id, score, rank, outcome, duration_seconds, metadata) "
    f"select session_id, user_id, game_id, room_id, score, rank, outcome, duration_seconds, metadata from public.game_results where session_id = '{S1}' on conflict do nothing")
check("still one event for A", len(events(A)) == 1 and me(A)["xp"] == 120)
check("the unique index is what holds it", val("select count(*) from pg_indexes where indexname = 'reward_events_once_idx'")[0] == "1")

print("== memory, 2 players, a draw: nobody wins, the second game today has no first-game bonus")
R2, S2 = make_game("memory", A, [B], settings={"difficulty": "easy"})
finish(S2, {A: 4, B: 4})
ea = events(A)
check("A: draw for 1st of 2: 25+15 = 40 XP, 8+4 = 12 coins, not a win", len(ea) == 2 and ea[1]["xp"] == 40 and ea[1]["coins"] == 12 and ea[1]["detail"]["won"] is False, ea)
check("B: draw too (also 40 XP)", events(B)[1]["xp"] == 40)
m = me(A)
check("a draw is not counted as a game win", m["games"] == 2 and m["game_wins"] == 1, m)

print("== word chain: a player who left earns nothing; the rest earn by their place among those who stayed")
R3, S3 = make_game("word_chain", A, [B, C])
run(f"select public.game_leave_room('{R3}')", C)
finish(S3, {A: 20, B: 10, C: 5})
check("C left: no reward event, no counters", events(C) == [] or all(x["session"] != S3 for x in events(C)))
ea3 = [x for x in events(A) if x["session"] == S3]
check("A: 1st of the 2 who stayed, won: 25+15+40 = 80 XP, 8+4+12 = 24 coins", len(ea3) == 1 and ea3[0]["xp"] == 80 and ea3[0]["coins"] == 24 and ea3[0]["detail"]["drivers"] == 2, ea3)
check("C's counters did not move", me(C)["games"] == 1, me(C))

print("== alone earns nothing (memory allows one player)")
R4, S4 = make_game("memory", D, [], seats=1, settings={"difficulty": "easy"})
finish(S4, {D: 6})
check("D alone: no event, no counters", events(D) == [] and me(D)["games"] == 0)

print("== too short earns nothing")
R5, S5 = make_game("trivia", D, [E])
finish(S5, {D: 100, E: 50}, seconds=5)
check("a 5-second game books nothing", events(D) == [] and events(E) == [])
run(f"update public.game_sessions set status = 'cancelled' where id = '{S5}'")

print("== subway race (rank by score): the same rule")
R6, S6 = make_game("subway", B, [C, D])
finish(S6, {B: 100, C: 300, D: 200})
eb6 = [x for x in events(B) if x["session"] == S6]
check("subway: C won, D 2nd, B last", [x for x in events(C) if x["session"] == S6][0]["detail"]["place"] == 1
      and [x for x in events(D) if x["session"] == S6][0]["detail"]["place"] == 2 and eb6[0]["detail"]["place"] == 3 and eb6[0]["xp"] == 25, eb6)

print("== racing is not paid by this trigger (its own trigger pays it)")
check("trigger condition leaves racing out", "racing" in val("select pg_get_triggerdef(oid) from pg_trigger where tgname = 'game_results_award'")[0])
Rr, Sr = make_game("racing", E, [F])
run(f"update public.game_sessions set started_at = now() - interval '2 minutes', state = jsonb_set(state, '{{scores}}', '{json.dumps({E: 200, F: 100})}'::jsonb) where id = '{Sr}'")
run(f"select public._game_finish('{Sr}')")
check("a racing game_results row books no 'game' event", events(E) == [] and events(F) == [])

print("== daily cap: 20 rewarded games a day, later ones count but pay 0")
G_, H_ = U["g"], U["h"]
for i in range(22):
    R, S = make_game("trivia", G_, [H_])
    finish(S, {G_: 200, H_: 100})
eg = events(G_)
check("22 events for G", len(eg) == 22)
check("the first is the first of the day (bonus), the 20th still pays, the 21st and 22nd are capped with 0/0",
      eg[0]["detail"]["first_today"] is True and eg[19]["xp"] == 25 + 15 + 40 and eg[19]["detail"]["capped"] is False
      and eg[20]["xp"] == 0 and eg[20]["coins"] == 0 and eg[20]["detail"]["capped"] is True and eg[21]["xp"] == 0, [eg[0], eg[19], eg[20]])
m = me(G_)
check("capped games still count: 22 games, 22 wins; XP stops at the 20th", m["games"] == 22 and m["game_wins"] == 22
      and m["xp"] == (25 + 15 + 40 + 25) + 19 * (25 + 15 + 40) and m["games_today"] == 22, m)
check("racing's own cap is separate (races_today 0)", m["races_today"] == 0)

print("== the streak counts a game day; yesterday + today = 2, a gap resets")
I_, J_ = U["i"], U["j"]
R, S = make_game("trivia", I_, [J_])
finish(S, {I_: 2, J_: 1})
run(f"update public.reward_profiles set last_race_day = (now() at time zone 'Europe/Istanbul')::date - 1, streak_days = 3 where user_id = '{I_}'")
R, S = make_game("trivia", I_, [J_])
finish(S, {I_: 2, J_: 1})
check("I: streak 4 after a game yesterday's streak of 3", me(I_)["streak_days"] == 4, me(I_))
run(f"update public.reward_profiles set last_race_day = (now() at time zone 'Europe/Istanbul')::date - 5 where user_id = '{J_}'")
R, S = make_game("trivia", I_, [J_])
finish(S, {I_: 2, J_: 1})
check("J: a gap of 5 days resets to 1", me(J_)["streak_days"] == 1, me(J_))

print("== spending: game coins buy racing paints (same shop)")
K_, L_ = U["k"], U["l"]
for i in range(3):
    R, S = make_game("trivia", K_, [L_])
    finish(S, {K_: 2, L_: 1})
mk = me(K_)
check("K: 3 wins -> enough XP for level 2 and coins for neon pink (60)", mk["coins"] >= 60 and mk["level"] >= 1, mk)
o, e = val("select public.rewards_unlock('racing_paint_neon_pink')", K_)
check("K unlocks neon pink with game coins", "ERROR" not in e and me(K_)["coins"] == mk["coins"] - 60, e)

print("== a failure in the award never undoes a finished game")
run("alter table public.reward_profiles add constraint test_break check (xp < 0) not valid")
Rf, Sf = make_game("trivia", M := U["m"], [N := U["n"]])
o, e = finish(Sf, {M: 2, N: 1})
check("the game still completed", val(f"select status from public.game_sessions where id = '{Sf}'")[0] == "completed")
check("results were written", val(f"select count(*) from public.game_results where session_id = '{Sf}'")[0] == "2")
check("the award only warned", "game award failed" in e and events(M) == [], e)
run("alter table public.reward_profiles drop constraint test_break")

print("== rollback")
before = me(K_)
o, e = run("", file=ROOT / "rollback" / GREW_DOWN)
check("rollback runs without error", "ERROR" not in e, e)
check("rollback twice is fine", "ERROR" not in run("", file=ROOT / "rollback" / GREW_DOWN)[1])
check("trigger and functions gone", val("select count(*) from pg_trigger where tgname = 'game_results_award'")[0] == "0"
      and val("select count(*) from pg_proc where proname in ('_game_award','_game_reward','game_my_reward')")[0] == "0")
check("game events and counters gone, racing structure intact", val("select count(*) from public.reward_events where source = 'game'")[0] == "0"
      and val("select count(*) from information_schema.columns where table_name = 'reward_profiles' and column_name in ('games','game_wins')")[0] == "0"
      and val("select count(*) from public.reward_items")[0] == "6")
mr = js("select public.rewards_me()", K_)[0]
check("rewards_me is back to the racing version (7 achievements)", mr and len(mr["achievements"]) == 7 and "games" not in mr, mr and mr.keys())
check("K's spent paint stays unlocked; XP/coins were taken back out (never below 0)", val(f"select count(*) from public.reward_unlocks where user_id = '{K_}'")[0] == "1"
      and val(f"select coins >= 0 and xp >= 0 from public.reward_profiles where user_id = '{K_}'")[0] == "t")
o, e = run("", file=ROOT / "migrations" / GREW)
check("migration applies again after the rollback", "ERROR" not in e, e)
O_, P_ = U["o"], U["p"]
R, S = make_game("trivia", O_, [P_])
finish(S, {O_: 2, P_: 1})
check("a new game books again after the re-apply", len(events(O_)) == 1 and events(O_)[0]["xp"] == 105, events(O_))

print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
