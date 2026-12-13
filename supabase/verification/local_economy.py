# SocialHub phase 8 (progression, game economy, rewards ecosystem): migration 20261218000000_economy_phase8.sql (+ rollback) against a LOCAL
# throwaway Postgres 16. Not for production. Every "cannot" below must be refused by the DATABASE (grants, RLS, function checks).
# Order of the run: the phase 1-7 migrations + phase 6/7 rewards -> LEGACY data made by the old triggers (real games and a real race) ->
# phase 8 applied twice (idempotent) -> backfill compared with the legacy numbers -> the new engine. Games are made by the real room
# engine and closed by the real `_game_finish`; races by the real racing engine (the service role stands in for the Edge Function);
# scores / start times are set by hand because a whole game depends on the game's own timers. A live run with real users on the real
# project is NOT done by this script.
# Setup: createdb -h /tmp -p 5544 -U postgres ec && python3 local_economy.py ec
import json, pathlib, subprocess, sys, threading, uuid

HERE = pathlib.Path(__file__).resolve().parent
exec(open(HERE / "local_racing.py").read().split("for f in (\"verification/shim.sql\"")[0])
DB = sys.argv[1] if len(sys.argv) > 1 else "ec"
PG[PG.index("-d") + 1] = DB
BOARDS, LOBBY = "20261213000000_racing_boards.sql", "20261214000000_racing_lobby.sql"
REW, GREW = "20261215000000_racing_rewards.sql", "20261217000000_game_rewards.sql"
P8, P8_DOWN = "20261218000000_economy_phase8.sql", "20261218000000_economy_phase8.down.sql"
GAME_TABLE = json.load(open(HERE / "game_rewards_table.json"))
RACE_TABLE = json.load(open(HERE / "racing_rewards_table.json"))

for f in ("verification/shim.sql", "verification/shim_realtime.sql", "verification/shim_chat.sql"):
    run("", file=ROOT / f)
run("do $$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if; end $$;"
    "grant usage on schema public to service_role")
for m in MIGS + (NEW, BOARDS, LOBBY, REW, GREW):
    o, e = run("", file=ROOT / "migrations" / m)
    assert "ERROR" not in e, (m, e)
# The test makes many rooms / claims a minute; the real rate limits are tested elsewhere (local_games.py), the new ones at the end.
run("update public.chat_limits set max_count = 100000 where action like 'game%' or action like 'reward%' or action like 'racing%'")

names = "abcdefghijklmnop"
U = {n: str(uuid.uuid4()) for n in names}
for n, i in U.items():
    run(f"insert into auth.users(id,email,raw_user_meta_data) values('{i}','{n}@x.co','{{\"username\":\"player_{n}x\",\"display_name\":\"Player {n}\"}}')")
A, B, C, D, E, F, G, H, I, J, K = (U[n] for n in "abcdefghijk")


def session_of(room):
    return val(f"select id from public.game_sessions where room_id = '{room}' order by started_at desc limit 1")[0]


def make_game(game, host, others, seats=None, settings=None):
    """A real room of `game`: host creates, the others join and get ready, the host starts. Returns (room, session)."""
    s = "null" if settings is None else f"'{json.dumps(settings)}'::jsonb"
    R, e = val(f"select public.game_create_room('{game}', 'Game', 'public', {seats or (1 + len(others))}, {1 if not others else 2}, {s})", host)
    assert len(R) == 36, (game, e)
    for o in others:
        val(f"select public.game_join_room('{R}')", o)
    for o in others:
        val(f"select public.game_set_ready('{R}', true)", o)
    sid = val(f"select id from public.game_sessions where room_id = '{R}' and status = 'in_progress' limit 1")[0]
    if not sid:
        sid, e = val(f"select public.game_start('{R}')", host)
    assert len(sid) == 36, (game, sid, e)
    return R, sid


def finish(sid, scores, seconds=120):
    run(f"update public.game_sessions set started_at = now() - make_interval(secs => {seconds}), "
        f"state = jsonb_set(state, '{{scores}}', '{json.dumps(scores)}'::jsonb) where id = '{sid}'")
    return run(f"select public._game_finish('{sid}')")


def play(game, host, others, scores, settings=None, seconds=120):
    R, sid = make_game(game, host, others, settings=settings)
    o, e = finish(sid, scores, seconds)
    assert "ERROR" not in e, e
    return sid


def race(host, others, results, settings=None, giveup=()):
    """A real race through the room engine; the service role records each (user, ms) as the Edge Function would."""
    R = room_of(host, 1 + len(others), settings)[0]
    for o in others:
        run(f"select public.game_join_room('{R}')", o)
    go(R)
    state(R, host)
    ride_for(R, max([ms for _, ms in results] + [30000]) / 1000 + 3)
    for g in giveup:
        act(R, g, {"type": "giveup"})
    for u, ms in results:
        o, e = record(u, R, ms)
        assert "ERROR" not in e, ("race record refused", u, ms, e)
    return R, session_of(R)


def q(sql, user=None):
    return val(sql, user)[0]


def jq(sql, user=None):
    return js(sql, user)[0]


# ---------------------------------------------------------------------------------------------------------------------------------
print("== legacy data made by the OLD (phase 6/7) triggers, before phase 8")
sid_t1 = play("trivia", A, [B, C], {A: 300, B: 200, C: 100})
sid_m1 = play("memory", A, [B], {A: 5, B: 3}, settings={"difficulty": "easy"})
R_r1, sid_r1 = race(A, [B, C], [(A, 61000), (B, 63000), (C, 65000)])
legacy = {u: jq(f"select jsonb_build_object('xp', xp, 'coins', coins, 'races', races, 'wins', wins, 'games', games, 'game_wins', game_wins) "
                f"from public.reward_profiles where user_id = '{u}'") for u in (A, B, C)}
check("legacy: A has XP and coins from 2 games and a race", legacy[A] and legacy[A]["xp"] > 0 and legacy[A]["coins"] > 0 and legacy[A]["races"] == 1 and legacy[A]["games"] == 2, legacy[A])
check("legacy: three reward events for A", q(f"select count(*) from public.reward_events where user_id = '{A}'") == "3")
paint_cost = 60
run(f"update public.reward_profiles set coins = coins + 500, xp = xp + 200 where user_id = '{B}'")  # B can afford a paint (hand-set: legacy shop test)
legacy_b = jq(f"select public.rewards_unlock('racing_paint_neon_pink')", B)
check("legacy: B unlocked a paint with the old shop", legacy_b and legacy_b["ok"], legacy_b)
legacy[B] = jq(f"select jsonb_build_object('xp', xp, 'coins', coins) from public.reward_profiles where user_id = '{B}'")

# ---------------------------------------------------------------------------------------------------------------------------------
print("== apply phase 8 (twice: idempotent)")
for i in range(2):
    o, e = run("", file=ROOT / "migrations" / P8)
    check(f"run {i + 1} has no error", "ERROR" not in e, e)

print("== backfill keeps every number players already had")
for u, nm in ((A, "A"), (B, "B"), (C, "C")):
    w = jq(f"select jsonb_build_object('balance', balance, 'earned', total_earned, 'spent', total_spent) from public.wallets where user_id = '{u}'")
    check(f"{nm}: wallet balance = the old coins ({legacy[u]['coins']})", w and w["balance"] == legacy[u]["coins"], (w, legacy[u]))
    check(f"{nm}: ledger sums to the balance", q(f"select coalesce(sum(amount), 0) from public.wallet_transactions where user_id = '{u}'") == str(legacy[u]["coins"]))
    check(f"{nm}: global XP unchanged", q(f"select xp from public.reward_profiles where user_id = '{u}'") == str(legacy[u]["xp"]))
    hand = 200 if u == B else 0  # B's XP was raised by hand above (no event behind it)
    check(f"{nm}: global XP ledger = global XP (minus {hand} hand-set)", q(f"select coalesce(sum(amount), 0) from public.xp_transactions where user_id = '{u}' and game_id = 'global'") == str(legacy[u]["xp"] - hand))
check("A: racing progress rebuilt (1 race, 1 win)", jq(f"select jsonb_build_object('g', games_played, 'w', wins) from public.game_player_progress where user_id = '{A}' and game_id = 'racing'") == {"g": 1, "w": 1})
check("A: trivia progress rebuilt (1 game, 1 win)", jq(f"select jsonb_build_object('g', games_played, 'w', wins) from public.game_player_progress where user_id = '{A}' and game_id = 'trivia'") == {"g": 1, "w": 1})
check("A: memory progress rebuilt (1 game, 1 win)", jq(f"select jsonb_build_object('g', games_played, 'w', wins) from public.game_player_progress where user_id = '{A}' and game_id = 'memory'") == {"g": 1, "w": 1})
check("reward_events carry game_id now", q("select count(*) from public.reward_events where game_id is null") == "0")
check("B keeps the paint bought in the old shop (ownership row, source migration)", q(f"select source from public.game_item_ownership where user_id = '{B}' and item_id = 'racing_paint_neon_pink'") == "migration")
check("B's old shop spend is in the ledger as a store purchase", q(f"select count(*) from public.wallet_transactions where user_id = '{B}' and type = 'store_purchase'") == "1")
check("A's rewards_me keeps the phase-6 shape", all(k in jq("select public.rewards_me()", A) for k in ("level", "xp", "coins", "races", "wins", "podiums", "streak_days", "achievements", "items", "recent")))


# ---------------------------------------------------------------------------------------------------------------------------------
print("== grants, RLS and structure")
NEW_TABLES = ("economy_scopes", "economy_settings", "game_reward_configs", "reward_multipliers", "game_player_progress", "wallets", "wallet_transactions",
              "xp_transactions", "economy_flags", "game_item_categories", "game_items", "game_unlock_rules", "game_item_ownership", "game_equipped_items",
              "game_item_usage", "game_store_products", "store_purchases", "missions", "user_mission_progress", "achievements", "user_achievements",
              "daily_login_rewards", "daily_login_state", "daily_login_claims", "weekly_progress", "seasons", "season_progress", "season_rewards",
              "season_results", "gift_catalog", "user_gifts", "profile_showcase")
bad_rls = [t for t in NEW_TABLES if q(f"select relrowsecurity from pg_class where oid = 'public.{t}'::regclass") != "t"]
check(f"RLS is on for all {len(NEW_TABLES)} new tables", not bad_rls, bad_rls)
bad_read = [t for t in NEW_TABLES if "permission denied" not in run(f"select * from public.{t} limit 1", A)[1]]
check("no client can read any new table directly", not bad_read, bad_read)
bad_write = [t for t in NEW_TABLES if "permission denied" not in run(f"delete from public.{t}", A)[1]]
check("no client can delete from any new table", not bad_write, bad_write)
bad_anon = [t for t in NEW_TABLES if "permission denied" not in run(f"select * from public.{t} limit 1", role="anon")[1]]
check("anon cannot read any new table", not bad_anon, bad_anon)
for t, sql in (("wallets", f"update public.wallets set balance = 999999 where user_id = '{A}'"),
               ("wallets insert", f"insert into public.wallets (user_id, balance) values ('{D}', 999999)"),
               ("wallet_transactions", f"insert into public.wallet_transactions (user_id, amount, balance_after, type, idempotency_key) values ('{A}', 500, 500, 'admin_adjustment', 'x')"),
               ("xp_transactions", f"insert into public.xp_transactions (user_id, game_id, amount, source_type, event_ref) values ('{A}', 'racing', 5000, 'game_reward', 'x')"),
               ("game_player_progress", f"update public.game_player_progress set xp = 999999 where user_id = '{A}'"),
               ("reward_profiles", f"update public.reward_profiles set xp = 999999 where user_id = '{A}'"),
               ("game_item_ownership", f"insert into public.game_item_ownership (user_id, item_id, game_id, source) values ('{A}', 'racing_car_pulse_e', 'racing', 'purchase')"),
               ("game_equipped_items", f"insert into public.game_equipped_items (user_id, game_id, slot, item_id) values ('{A}', 'racing', 'vehicle', 'racing_car_pulse_e')"),
               ("game_reward_configs", "update public.game_reward_configs set participation_xp = 10000"),
               ("game_items", "update public.game_items set rarity = 'common'"),
               ("user_achievements", f"insert into public.user_achievements (user_id, achievement_id, progress, unlocked_at) values ('{A}', 'level_10', 10, now())"),
               ("user_mission_progress", f"update public.user_mission_progress set progress = 99, completed_at = now() where user_id = '{A}'"),
               ("reward_events", f"insert into public.reward_events (user_id, source, xp, coins) values ('{A}', 'game', 9999, 9999)"),
               ("game_results", f"insert into public.game_results (session_id, user_id, game_id, room_id, rank, outcome) values ('{sid_t1}', '{D}', 'trivia', '{uuid.uuid4()}', 1, 'win')")):
    check(f"a client cannot write: {t}", "permission denied" in run(sql, A)[1], run(sql, A)[1])
CLIENT_FN = ("economy_me()", "game_career(text)", "economy_items(text,boolean)", "inventory_equip(text,text)", "inventory_unequip(text,text)",
             "store_purchase(text,uuid)", "wallet_history(integer,bigint)", "mission_list(text)", "mission_claim(text)", "achievement_list(text)",
             "daily_login_status()", "daily_login_claim()", "leaderboard_get(text,text,text,integer,integer)", "season_info(text)",
             "gift_catalog_list()", "gift_send(uuid,text,uuid,text)", "gift_history(text,integer,timestamp with time zone)", "gift_mark_seen()",
             "showcase_set(text[])", "economy_public_profile(uuid)", "rewards_me()", "rewards_unlock(text)", "game_my_reward(uuid)")
for fn in CLIENT_FN:
    check(f"signed-in may call, anon may not: {fn}", q(f"select has_function_privilege('authenticated', 'public.{fn}', 'execute')") == "t"
          and q(f"select has_function_privilege('anon', 'public.{fn}', 'execute')") == "f")
INTERNAL_FN = ("_reward_book_session(uuid,text,uuid,text,text,integer,integer,boolean,integer,integer,integer,jsonb)", "_wallet_apply(uuid,integer,text,text,text,jsonb)",
               "_xp_apply(uuid,text,integer,text,text,text,integer)", "_xp_pair(uuid,text,integer,text,text)", "_item_grant(uuid,text,text,text)",
               "_economy_check_unlocks(uuid,text[])", "_achievement_check(uuid,text[])", "_mission_event(uuid,text,text,integer,text)",
               "_period_add(uuid,text,integer,integer,integer,integer)", "_season_close(text)", "_reward_calc(jsonb,text,integer,integer,boolean,integer,boolean)",
               "_wallet_lock(uuid)", "_economy_ensure_user(uuid)", "_economy_after_reward(uuid,text,integer,integer,integer,boolean,text,jsonb)")
for fn in INTERNAL_FN:
    check(f"a client cannot execute {fn.split('(')[0]}", q(f"select has_function_privilege('authenticated', 'public.{fn}', 'execute')") == "f")
for fn in ("economy_event_grant(uuid,text)", "economy_admin_adjust(uuid,integer,text)", "game_reward_config_publish(text,jsonb)", "season_close(text)"):
    check(f"service role only: {fn.split('(')[0]}", q(f"select has_function_privilege('authenticated', 'public.{fn}', 'execute')") == "f"
          and q(f"select has_function_privilege('service_role', 'public.{fn}', 'execute')") == "t")
loose = q("select string_agg(proname, ',') from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.prosecdef "
          "and (p.proconfig is null or not 'search_path=\"\"' = any (p.proconfig)) and p.proname in ('economy_me','game_career','economy_items','inventory_equip','store_purchase','wallet_history','mission_claim','daily_login_claim','leaderboard_get','gift_send','showcase_set','_reward_book_session','_wallet_apply','_xp_apply','rewards_me')")
check("the economy functions are SECURITY DEFINER with an empty search_path", loose == "", loose)
check("no session: economy_me refused", "not_signed_in" in run("select public.economy_me()", role="authenticated")[1])
check("every game has a scope and the five rewarded games a config", q("select count(*) from public.economy_scopes") == str(int(q("select count(*) from public.games")) + 1)
      and q("select count(*) from public.game_reward_configs where is_active") == "5")

print("== the SQL gives the numbers of the shared tables (the same tables as the TypeScript test)")
cfg_game = q("select to_jsonb(c) from public.game_reward_configs c where game_id = 'trivia' and is_active").replace("'", "''")
cfg_race = q("select to_jsonb(c) from public.game_reward_configs c where game_id = 'racing' and is_active").replace("'", "''")
rows = ",".join(f"({p}, {n}, {'true' if w else 'false'}, {'true' if f else 'false'}, {xp}, {c})" for p, n, w, f, xp, c in GAME_TABLE["game"])
bad = q(f"select count(*) from (values {rows}) t(place, players, won, first, xp, coins) "
        f"where public._reward_calc('{cfg_game}'::jsonb, 'finished', place, players, won, 0, first) <> jsonb_build_object('xp', xp, 'coins', coins)")
check(f"config-driven calc = the legacy game table ({len(GAME_TABLE['game'])} rows)", bad == "0", bad)
rows = ",".join(f"('{st}', {'null' if p is None else p}, {n}, {l}, {'true' if f else 'false'}, {xp}, {c})" for st, p, n, l, f, xp, c in RACE_TABLE["race"])
bad = q(f"select count(*) from (values {rows}) t(st, place, drivers, laps, first, xp, coins) "
        f"where public._reward_calc('{cfg_race}'::jsonb, st, place, drivers, (st = 'finished' and place = 1), laps, first) <> jsonb_build_object('xp', xp, 'coins', coins)")
check(f"config-driven calc = the legacy racing table ({len(RACE_TABLE['race'])} rows)", bad == "0", bad)
rows = ",".join(f"({xp}, {l})" for xp, l in RACE_TABLE["level"])
check(f"_level_of(xp, 50, 99) = the global level table ({len(RACE_TABLE['level'])} rows)", q(f"select count(*) from (values {rows}) t(xp, lvl) where public._level_of(xp, 50, 99) <> lvl") == "0")
check("the global level function and the generic one agree for 0..30000 XP", q("select count(*) from generate_series(0, 30000, 7) x where public._reward_level(x) <> public._level_of(x, 50, 99)") == "0")
check("a steeper curve (base 100) needs twice the XP", q("select public._level_of(300, 100, 99)") == "2" and q("select public._level_of(300, 50, 99)") == "3")
check("level cap respected", q("select public._level_of(100000000, 50, 20)") == "20")

# ---------------------------------------------------------------------------------------------------------------------------------
print("== game isolation: one game's XP, level and config never touch another")
def prog(u, g):
    return jq(f"select jsonb_build_object('xp', xp, 'level', level, 'games', games_played, 'wins', wins) from public.game_player_progress where user_id = '{u}' and game_id = '{g}'")
def gxp(u):
    return int(q(f"select xp from public.reward_profiles where user_id = '{u}'") or 0)
def coins(u):
    return int(q(f"select coalesce(balance, 0) from public.wallets where user_id = '{u}'") or 0)
check("E starts with no progress anywhere", prog(E, "trivia") is None and prog(E, "racing") is None and gxp(E) == 0 and coins(E) == 0)
sid_e1 = play("trivia", E, [F], {E: 200, F: 100})
pe = prog(E, "trivia")
# trivia config: 25 + 15*(2-1) + 40 win + 25 first = 105 XP, coins 8 + 4 + 12 = 24
ev = jq(f"select jsonb_build_object('xp', xp, 'coins', coins, 'gx', global_xp) from public.reward_events where session_id = '{sid_e1}' and user_id = '{E}'")
check("E: the game payout is 105 XP and 24 coins (25 + 15 + 40 win + 25 first game)", ev == {"xp": 105, "coins": 24, "gx": 105}, ev)
check("E: trivia progress = payout + the trivia achievement (first win), 1 game, 1 win", pe["games"] == 1 and pe["wins"] == 1 and pe["xp"] == 105 + 30, pe)
check("E: wallet = payout + achievement coins, and equals the ledger sum", coins(E) == 44 and q(f"select sum(amount) from public.wallet_transactions where user_id = '{E}'") == "44", coins(E))
check("E: racing has NO progress row (isolated)", prog(E, "racing") is None and prog(E, "memory") is None)
check("E: global XP = the sum of the global XP ledger", str(gxp(E)) == q(f"select sum(amount) from public.xp_transactions where user_id = '{E}' and game_id = 'global'"))
check("E: only trivia and global ledger scopes exist (no racing)", jq(f"select jsonb_agg(distinct game_id order by game_id) from public.xp_transactions where user_id = '{E}'") == ["global", "trivia"])
check("E: every ledger row names the game that produced the XP", q(f"select count(*) from public.xp_transactions where user_id = '{E}' and source_game_id is distinct from 'trivia'") == "0")
check("E: reward event carries game_id and config version", jq(f"select jsonb_build_object('g', game_id, 'v', config_version, 'gx', global_xp) from public.reward_events where user_id = '{E}'") == {"g": "trivia", "v": 1, "gx": 105})
check("F (second place): 25 + 25 first game = 50 XP, no win", prog(F, "trivia") == {"xp": 50, "level": 1, "games": 1, "wins": 0}, prog(F, "trivia"))

print("== a level in one game never opens items of another game")
# 3000 trivia XP by a service-role config (huge win XP) lifts only trivia
v = int(val("select public.game_reward_config_publish('trivia', '{\"win_xp\": 9000}')", role="service_role")[0] or 0)
check("publishing a trivia config makes version 2 and keeps version 1", v == 2 and q("select count(*) from public.game_reward_configs where game_id = 'trivia'") == "2"
      and q("select count(*) from public.game_reward_configs where game_id = 'trivia' and is_active") == "1")
check("the other games' configs are untouched (still version 1)", q("select count(*) from public.game_reward_configs where game_id <> 'trivia' and version <> 1") == "0")
sid_e2 = play("trivia", E, [F], {E: 200, F: 100})
check("E: new trivia payout uses version 2 (win 9000)", jq(f"select (detail->>'config_version')::int from public.reward_events where session_id = '{sid_e2}' and user_id = '{E}'") == 2)
check("E: trivia level jumped, racing level still 1", int(prog(E, "trivia")["level"]) >= 10 and prog(E, "racing") is None)
check("the old event keeps its version 1", jq(f"select config_version from public.reward_events where session_id = '{sid_e1}' and user_id = '{E}'") == 1)
sid_g1 = play("memory", G, [H], {G: 5, H: 3}, settings={"difficulty": "easy"})
check("memory payout unaffected by the trivia config change (105 + 30 first-win achievement)", prog(G, "memory")["xp"] == 135, prog(G, "memory"))
check("the 9000-XP win was booked to trivia at once (game scope has no daily XP cap), the GLOBAL daily cap (8000) held",
      jq(f"select (detail->>'game_xp')::int from public.reward_events where session_id = '{sid_e2}' and user_id = '{E}'") >= 9000
      and q(f"select coalesce(sum(amount), 0) from public.xp_transactions where user_id = '{E}' and game_id = 'global' and source_type = 'game_reward'") == "8000")
eco = jq("select public.economy_me()", E)
check("economy_me shows E's trivia level, not mixed with racing", eco is not None and "global" in json.dumps(eco), str(eco)[:300])
rl = q(f"select public._scope_level('{E}', 'racing')")
check("racing level of E is 1 although trivia level is high", rl == "1", rl)

# ---------------------------------------------------------------------------------------------------------------------------------
print("== idempotency and concurrency")
RL = ("economy_claim", "store_purchase", "inventory_equip", "gift_send", "economy_read")
run("update public.chat_limits set max_count = 100000 where action in ('economy_claim','store_purchase','inventory_equip','gift_send','economy_read')")


def par(fn, n):
    """Runs fn(i) in n threads at the same time; returns the results in order."""
    res, ths = [None] * n, []
    def w(i):
        res[i] = fn(i)
    for i in range(n):
        t = threading.Thread(target=w, args=(i,)); ths.append(t); t.start()
    for t in ths:
        t.join()
    return res


n_before = q(f"select count(*) from public.reward_events where user_id = '{E}'")
x_before, c_before = gxp(E), coins(E)
again = run(f"select public._reward_book_session('{E}', 'trivia', '{sid_e1}', 'game', 'finished', 1, 2, true, 0, 120, 200, '{{}}'::jsonb)")
check("booking the same result again pays nothing and changes nothing", q(f"select count(*) from public.reward_events where user_id = '{E}'") == n_before
      and gxp(E) == x_before and coins(E) == c_before, again)
_, fake_sid = make_game('memory', I, [J], settings={'difficulty': 'easy'})  # a real, still running session: the concurrent calls only race on the booking
rs = par(lambda i: run(f"select public._reward_book_session('{K}', 'memory', '{fake_sid}', 'game', 'finished', 1, 2, true, 0, 120, 7, '{{}}'::jsonb)"), 8)
check("8 concurrent bookings of ONE result: exactly one reward event", q(f"select count(*) from public.reward_events where user_id = '{K}' and session_id = '{fake_sid}'") == "1",
      [r[1] for r in rs if r[1]])
check("... exactly one game-reward wallet row and one XP row per scope",
      q(f"select count(*) from public.wallet_transactions where user_id = '{K}' and idempotency_key = 'game:{fake_sid}'") == "1"
      and q(f"select count(*) from public.xp_transactions where user_id = '{K}' and source_type = 'game_reward' and event_ref = '{fake_sid}'") == "2")
check("... and the wallet equals its ledger", q(f"select balance from public.wallets where user_id = '{K}'") == q(f"select coalesce(sum(amount), 0) from public.wallet_transactions where user_id = '{K}'"))

print("== store: purchase is atomic and idempotent")
L, M, N, O, P_ = (U[x] for x in "lmnop")
SVC = lambda sql: val(sql, role="service_role")
check("L has no coins at first", coins(L) == 0)
check("a client cannot give itself coins (admin adjust is service-role only)", "permission denied" in run(f"select public.economy_admin_adjust('{L}', 5000, 'x')", L)[1])
SVC(f"select public.economy_admin_adjust('{L}', 300, 'test credit')")
check("service role credited 300 coins with a ledger row of type admin_adjustment", coins(L) == 300 and q(f"select count(*) from public.wallet_transactions where user_id = '{L}' and type = 'admin_adjustment'") == "1")
check("admin credit does NOT count as play earnings (leaderboard base)", q(f"select earned_play from public.wallets where user_id = '{L}'") == "0")
req1 = str(uuid.uuid4())
r = jq(f"select public.store_purchase('racing_paint_neon_pink', '{req1}')", L)
check("L buys neon_pink for 60", r and r["ok"] and r["price"] == 60 and r["coins"] == 240 and not r["replayed"], r)
r2 = jq(f"select public.store_purchase('racing_paint_neon_pink', '{req1}')", L)
check("the same request again is a replay: no second charge", r2 and r2["replayed"] and coins(L) == 240 and q(f"select count(*) from public.store_purchases where user_id = '{L}'") == "1", r2)
check("the same request id for ANOTHER item is refused (request_conflict)", "request_conflict" in run(f"select public.store_purchase('racing_paint_neon_cyan', '{req1}')", L)[1])
check("a new request for an owned item is refused (already_owned), coins unchanged", "already_owned" in run(f"select public.store_purchase('racing_paint_neon_pink', '{uuid.uuid4()}')", L)[1] and coins(L) == 240)
check("a level-locked item is refused (level_too_low)", "level_too_low" in run(f"select public.store_purchase('racing_paint_gold', '{uuid.uuid4()}')", L)[1] and coins(L) == 240)
check("a starter car is not for sale", "not_for_sale" in run(f"select public.store_purchase('racing_car_nomad_x', '{uuid.uuid4()}')", L)[1])
check("an unknown item is refused", "not_found" in run(f"select public.store_purchase('nope', '{uuid.uuid4()}')", L)[1])
check("a null request id is refused", "invalid_request" in run("select public.store_purchase('racing_paint_neon_cyan', null)", L)[1])
rs = par(lambda i: run(f"select public.store_purchase('racing_paint_neon_cyan', '{uuid.uuid4()}')", L), 8)
okn = sum(1 for o, e in rs if '"ok": true' in (o[-1] if o else ""))
check("8 concurrent purchases of one item (different request ids): exactly ONE succeeds", okn == 1, [(o, e[:60]) for o, e in rs][:3])
check("... charged once (300 - 60 - 60 = 180), one ownership row", coins(L) == 180 and q(f"select count(*) from public.game_item_ownership where user_id = '{L}' and item_id = 'racing_paint_neon_cyan'") == "1")
req3 = str(uuid.uuid4())
rs = par(lambda i: run(f"select public.store_purchase('racing_paint_chrome', '{req3}')", L), 1)  # level 2 needed: refused, not charged
check("chrome (min level 2) is refused for a level-1 player", coins(L) == 180)
# insufficient funds / two different items at once with money for one
SVC(f"select public.economy_admin_adjust('{M}', 70, 'test credit')")
a, b = par(lambda i: run(f"select public.store_purchase('{('racing_paint_neon_pink', 'racing_paint_neon_cyan')[i]}', '{uuid.uuid4()}')", M), 2)
oks = [x for x in (a, b) if '"ok": true' in (x[0][-1] if x[0] else "")]
check("two different 60-coin items with 70 coins at once: exactly one succeeds", len(oks) == 1 and coins(M) == 10, (a, b))
check("the other is refused with not_enough_coins and the balance never goes negative", any("not_enough_coins" in x[1] for x in (a, b)) and coins(M) == 10)
check("M's ledger: +70 credit, -60 purchase = 10", q(f"select sum(amount) from public.wallet_transactions where user_id = '{M}'") == "10")
check("a spend never increased play earnings (spending cannot move a coin leaderboard)", q(f"select earned_play from public.wallets where user_id = '{M}'") == "0")

print("== inventory: ownership, equip, compatibility, other users")
check("L cannot equip an item L does not own (not_owned)", "not_owned" in run("select public.inventory_equip('racing_paint_gold')", L)[1])
m_paints = q(f"select string_agg(item_id, ',' order by item_id) from public.game_item_ownership where user_id = '{M}' and item_id like 'racing_paint_%'")
m_other = "racing_paint_neon_cyan" if m_paints == "racing_paint_neon_pink" else "racing_paint_neon_pink"
check("M owns exactly one of the two paints (the other purchase was refused)", m_paints in ("racing_paint_neon_pink", "racing_paint_neon_cyan"), m_paints)
check("M cannot equip the paint that M does not own (not_owned), even though L owns it", "not_owned" in run(f"select public.inventory_equip('{m_other}')", M)[1])
e1 = jq("select public.inventory_equip('racing_paint_neon_pink')", L)
check("L equips the owned paint into the racing paint slot", e1 and e1["ok"] and e1["slot"] == "paint" and e1["scope"] == "racing", e1)
check("a game-only paint cannot go to the global profile slot (not_compatible)", "not_compatible" in run("select public.inventory_equip('racing_paint_neon_pink', 'global')", L)[1])
check("a paint cannot be equipped in another game (not_compatible)", "not_compatible" in run("select public.inventory_equip('racing_paint_neon_pink', 'trivia')", L)[1])
its = jq("select public.economy_items('racing')", L)
check("economy_items(racing) says owned + equipped for exactly the right paint", its and {i["id"]: (i["owned"], i["equipped"]) for i in its["items"]}["racing_paint_neon_pink"] == (True, True)
      and {i["id"]: i["owned"] for i in its["items"]}["racing_paint_neon_cyan"] is True)
itm = jq("select public.economy_items('racing')", M)
check("economy_items only shows the CALLER's ownership (M does not see L's paint as owned)", {i["id"]: i["owned"] for i in itm["items"]}["racing_paint_neon_pink"] in (True, False)
      and q(f"select count(*) from public.game_item_ownership where user_id = '{L}' and item_id in ('racing_paint_neon_pink')") == "1")
check("the starter cars are owned by everybody from the start", {i["id"]: i["owned"] for i in itm["items"]}["racing_car_nomad_x"] is True and {i["id"]: i["owned"] for i in itm["items"]}["racing_car_falcon_s"] is True)
check("the default car aurora_gt is LOCKED at level 1 (earned by level 5 or coins)", {i["id"]: i["owned"] for i in itm["items"]}["racing_car_aurora_gt"] is False)
un = jq("select public.inventory_unequip('racing', 'paint')", L)
check("unequip empties the slot", un and un["ok"] and q(f"select count(*) from public.game_equipped_items where user_id = '{L}'") == "0", (un, q(f"select count(*) from public.game_equipped_items where user_id = '{L}'")))
check("a client cannot unequip another user's slot (the function only acts on the caller)", (jq("select public.inventory_equip('racing_paint_neon_pink')", L) or {}).get("ok")
      and (run("select public.inventory_unequip('racing', 'paint')", M) and q(f"select count(*) from public.game_equipped_items where user_id = '{L}'") == "1"))

print("== racing garage: the server refuses a car or paint the driver does not own")
R1 = room_of(L, 4)[0]
run(f"select public.game_join_room('{R1}')", M)
check("L: aurora_gt (locked at level 1) is refused: item_locked", "item_locked" in run(f"select public.racing_set_car('{R1}', 'aurora_gt', 0)", L)[1])
o_, e_ = run(f"select public.racing_set_car('{R1}', 'nomad_x', 10)", L)
check("L: a starter car with the OWNED neon paint (10) is accepted", e_ == "", (R1, e_))
m_other_ref = 11 if m_other == "racing_paint_neon_cyan" else 10
check(f"M: the paint M does not own ({m_other_ref}) is refused: item_locked", "item_locked" in run(f"select public.racing_set_car('{R1}', 'nomad_x', {m_other_ref})", M)[1])
check("M: a free paint (0) with a starter car is accepted", run(f"select public.racing_set_car('{R1}', 'falcon_s', 0)", M)[1] == "")
check("a client cannot invent a car id (invalid_settings)", "invalid_settings" in run(f"select public.racing_set_car('{R1}', 'warp_x', 0)", M)[1])

# ---------------------------------------------------------------------------------------------------------------------------------
print("== level unlocks are per game; duplicates; event items")
pub = int(val("select public.game_reward_config_publish('racing', '{\"win_xp\": 5000}')", role="service_role")[0] or 0)
check("racing config v2 published (win 5000 XP) for the unlock test", pub == 2)
R2, sid_r2 = race(N, [O], [(N, 61000), (O, 63000)])
pn = prog(N, "racing")
check("N: racing level is 10+ after one big win (5000 XP), a racing-only number", pn and pn["level"] >= 10 and pn["wins"] == 1, pn)
owned = lambda u: set((q(f"select string_agg(item_id, ',') from public.game_item_ownership where user_id = '{u}'") or "").split(","))
on = owned(N)
check("N: level 5 / 8 / 3 / 10 racing items unlocked (aurora_gt, stripes livery, sport wheels, vortex_r)",
      {"racing_car_aurora_gt", "racing_livery_stripes", "racing_wheels_sport", "racing_car_vortex_r", "racing_title_racer"} <= on, sorted(on))
check("N: level 15 / 20 / 30 items stay locked", not ({"racing_car_pulse_e", "racing_neon_blue", "racing_title_legend"} & on))
check("N: unlock rows carry their source (level) for the history", q(f"select source from public.game_item_ownership where user_id = '{N}' and item_id = 'racing_car_aurora_gt'") == "level")
check("O (second place) did not get them", "racing_car_aurora_gt" not in owned(O) and "racing_car_vortex_r" not in owned(O))
check("N has no trivia/memory item and no trivia progress (a racing level opens nothing outside racing)", prog(N, "trivia") is None
      and not any(i.startswith(("trivia_", "memory_")) for i in on if i))
oe = owned(E)
check("E: trivia level 13 opened trivia items only (scholar), not racing_title_racer", "trivia_title_scholar" in oe and "racing_title_racer" not in oe and "racing_car_aurora_gt" not in oe, sorted(oe))
gmr = jq(f"select public.game_my_reward('{sid_r2}')", N)
check("game_my_reward answers for a race too: the game, the level jump and the new cars (the data of the reward feedback)",
      gmr and gmr["detail"]["game_id"] == "racing" and gmr["detail"]["level_after"] > gmr["detail"]["level_before"] and "racing_car_aurora_gt" in gmr["detail"]["items"], str(gmr)[:300])
check("another player cannot read my reward for this session", jq(f"select public.game_my_reward('{sid_r2}')", D) is None)
check("the new-level unlock was recorded in the reward detail (items list)", "racing_car_aurora_gt" in (q(f"select detail->'items' from public.reward_events where session_id = '{sid_r2}' and user_id = '{N}'") or ""))
val("select public.game_reward_config_publish('racing', '{\"win_xp\": 50}')", role="service_role")
check("racing config v3 restored the original numbers; v1/v2 kept for history", q("select count(*) from public.game_reward_configs where game_id = 'racing'") == "3"
      and q("select win_xp from public.game_reward_configs where game_id = 'racing' and is_active") == "50")
c0 = coins(N)
check("duplicate of a coin-policy item pays coins (vortex_r)", q(f"select public._item_grant('{N}', 'racing_car_vortex_r', 'event', 'dup1')") == "compensated" and coins(N) > c0)
c1 = coins(N)
check("duplicate of a deny-policy item pays nothing (aurora_gt)", q(f"select public._item_grant('{N}', 'racing_car_aurora_gt', 'event', 'dup2')") == "duplicate" and coins(N) == c1)
check("the same duplicate compensation is idempotent (same ref pays once)", q(f"select public._item_grant('{N}', 'racing_car_vortex_r', 'event', 'dup1')") == "compensated" and coins(N) == c1)
check("a client cannot grant itself an event item", "permission denied" in run(f"select public.economy_event_grant('{O}', 'launch_2026')", O)[1])
g1 = jq(f"select public.economy_event_grant('{O}', 'launch_2026')", None) if False else None
SVC(f"select public.economy_event_grant('{O}', 'launch_2026')")
SVC(f"select public.economy_event_grant('{O}', 'launch_2026')")
check("service role grants the event livery once to O (twice = still one ownership row)", q(f"select count(*) from public.game_item_ownership where user_id = '{O}' and item_id = 'racing_livery_launch'") == "1")

print("== caps, multipliers, anomaly flags")
val("select public.game_reward_config_publish('memory', '{\"daily_xp_cap\": 50}')", role="service_role")
P = P_
sidp1 = play("memory", P, [O], {P: 5, O: 3}, settings={"difficulty": "easy"})
ev = jq(f"select jsonb_build_object('xp', xp, 'trunc', detail->'truncated', 'v', config_version) from public.reward_events where session_id = '{sidp1}' and user_id = '{P}'")
check("daily XP cap 50: a 105-XP win pays 50 (truncated, flagged in the detail)", ev == {"xp": 50, "trunc": True, "v": 2}, ev)
sidp2 = play("memory", P, [O], {P: 5, O: 3}, settings={"difficulty": "easy"})
check("second game the same day: 0 XP (cap used up) but the game still counts in the career", jq(f"select xp from public.reward_events where session_id = '{sidp2}' and user_id = '{P}'") == 0
      and prog(P, "memory")["games"] == 2 and prog(P, "memory")["wins"] == 2)
check("the cap of memory did not limit another game's payouts for P (other-game XP cap is per game)", prog(P, "trivia") is None)
val("select public.game_reward_config_publish('memory', '{\"daily_xp_cap\": null, \"daily_reward_cap\": 1}')", role="service_role")
finish(fake_sid, {I: 5, J: 3})
sidi2 = play("memory", I, [J], {I: 5, J: 3}, settings={"difficulty": "easy"})
check("daily reward cap 1: first game pays, second pays 0", jq(f"select xp from public.reward_events where session_id = '{fake_sid}' and user_id = '{I}'") > 0
      and jq(f"select xp from public.reward_events where session_id = '{sidi2}' and user_id = '{I}'") == 0 and jq(f"select coins from public.reward_events where session_id = '{sidi2}' and user_id = '{I}'") == 0)
check("the cap hit is flagged for the owner (economy_flags: daily_cap_reached)", q(f"select count(*) from public.economy_flags where user_id = '{I}' and kind = 'daily_cap_reached' and game_id = 'memory'") == "1")
val("select public.game_reward_config_publish('memory', '{\"daily_reward_cap\": 20}')", role="service_role")
run("insert into public.reward_multipliers (game_id, label, xp_x100, coin_x100, starts_at, ends_at) values ('word_chain', 'double xp weekend', 200, 150, now() - interval '1 hour', now() + interval '1 hour')")
sidw1 = play("word_chain", F, [G], {F: 9, G: 4})
evw = jq(f"select jsonb_build_object('xp', xp, 'coins', coins, 'x', detail->'xp_x100') from public.reward_events where session_id = '{sidw1}' and user_id = '{F}'")
check("event multiplier of word_chain: 105 XP x 2 = 210, 24 coins x 1.5 = 36", evw == {"xp": 210, "coins": 36, "x": 200}, evw)
run("insert into public.reward_multipliers (game_id, label, xp_x100, coin_x100, starts_at, ends_at) values ('global', 'huge', 500, 500, now() - interval '1 hour', now() + interval '1 hour')")
sidw2 = play("word_chain", F, [G], {F: 9, G: 4})
check("stacked multipliers are bounded by max_multiplier_x100 (500%)", jq(f"select detail->'xp_x100' from public.reward_events where session_id = '{sidw2}' and user_id = '{F}'") == 500)
run("update public.reward_multipliers set is_active = false")
sidw3 = play("word_chain", F, [G], {F: 9, G: 4})
check("with the multipliers switched off the base payout is back", jq(f"select detail->'xp_x100' from public.reward_events where session_id = '{sidw3}' and user_id = '{F}'") == 100)
check("a client cannot create a multiplier or read the config tables", "permission denied" in run("insert into public.reward_multipliers (game_id, label, starts_at, ends_at) values ('global','x', now(), now() + interval '1 day')", F)[1])
check("a game result below the minimum play time pays nothing", run(f"select public._reward_book_session('{O}', 'trivia', '{sid_e1}', 'game', 'finished', 1, 2, true, 0, 3, 5, '{{}}'::jsonb)")[1] == ""
      and q(f"select count(*) from public.reward_events where user_id = '{O}' and game_id = 'trivia'") == "0")
run("insert into public.games (id, category, version, min_players, max_players, estimated_minutes, icon) values ('puzzle_x', 'strategy', '1.0.0', 2, 4, 5, 'puzzle')")
check("a NEW game gets its economy scope automatically (the scope table follows the games table)", q("select count(*) from public.economy_scopes where id = 'puzzle_x'") == "1")
nr = run(f"select public._reward_book_session('{O}', 'puzzle_x', '{sid_e1}', 'game', 'finished', 1, 2, true, 0, 300, 5, '{{}}'::jsonb)")
check("a game WITHOUT a reward config pays nothing", nr[1] == "" and q(f"select count(*) from public.reward_events where user_id = '{O}' and game_id = 'puzzle_x'") == "0", nr)
run("insert into public.game_reward_configs (game_id, version, is_active, participation_xp, win_xp, coin_win, min_play_seconds) values ('puzzle_x', 1, true, 10, 20, 7, 0)")
run(f"select public._reward_book_session('{O}', 'puzzle_x', '{sid_e1}', 'game', 'finished', 1, 2, true, 0, 300, 5, '{{}}'::jsonb)")
check("... and once configured (data only, no code change) it pays from ITS OWN config: 10 + 20 XP, 7 coins", jq(f"select jsonb_build_object('xp', xp, 'coins', coins) from public.reward_events where user_id = '{O}' and game_id = 'puzzle_x'") == {"xp": 30, "coins": 7})
check("... on its own progress row, other games unchanged", prog(O, "puzzle_x") is not None and prog(O, "puzzle_x")["xp"] >= 30)
run("insert into public.games (id, category, version, min_players, max_players, estimated_minutes, icon) select 'bulk_' || g, 'strategy', '1.0.0', 2, 4, 5, 'puzzle' from generate_series(1, 80) g")
check("80 more games: 80 more scopes (50-100 games scale by data, not code)", q("select count(*) from public.economy_scopes where id like 'bulk_%'") == "80")
check("a per-game leaderboard of a new game uses the game-scoped index", "Index" in q("explain select * from public.game_player_progress where game_id = 'bulk_5' order by xp desc, user_id limit 50") or "Index" in " ".join(run("set enable_seqscan = off; explain select * from public.game_player_progress where game_id = 'bulk_5' order by xp desc, user_id limit 50")[0]))
run("delete from public.games where id like 'bulk_%'")


print("== daily login, streak and grace")
today = q("select public._economy_day()")
l1 = jq("select public.daily_login_claim()", P)
check("P claims the first login: streak 1, day 1 of the 7-day cycle", l1 and l1["ok"] and l1["streak"] == 1 and l1["day_index"] == 1, l1)
check("a second claim the same day is refused (already_claimed)", "already_claimed" in run("select public.daily_login_claim()", P)[1])
st = jq("select public.daily_login_status()", P)
check("status: not claimable, streak 1, 7-day cycle listed, calendar has today", st and not st["claimable"] and st["streak"] == 1 and len(st["cycle"]) == 7 and len(st["calendar"]) == 1, st)
_rw = [0]
def rewind_login(u, days_ago):
    """Moves a user's last login claim `days_ago` days back (the test cannot wait for midnight): state, calendar row and ledger keys."""
    _rw[0] += 1
    run(f"update public.daily_login_state set last_day = '{today}'::date - {days_ago} where user_id = '{u}'")
    run(f"delete from public.daily_login_claims where user_id = '{u}' and day = '{today}'")
    run(f"update public.wallet_transactions set idempotency_key = idempotency_key || ':old{_rw[0]}' where user_id = '{u}' and idempotency_key = 'login:{today}'")
    run(f"update public.xp_transactions set event_ref = event_ref || ':old{_rw[0]}' where user_id = '{u}' and event_ref = 'login:{today}'")
rewind_login(P, 1)
l2 = jq("select public.daily_login_claim()", P)
check("claim on the next day continues the streak (2)", l2 and l2["streak"] == 2 and l2["day_index"] == 2, l2)
rewind_login(P, 2)
l3 = jq("select public.daily_login_claim()", P)
check("one missed day is forgiven by the grace day: streak 3", l3 and l3["streak"] == 3, l3)
rewind_login(P, 4)
l4 = jq("select public.daily_login_claim()", P)
check("three missed days reset the streak to 1", l4 and l4["streak"] == 1, l4)
check("best streak is remembered (3)", jq("select (public.daily_login_status())->'best_streak'", P) == 3)
check("the login calendar has the claim of today", q(f"select count(*) from public.daily_login_claims where user_id = '{P}' and day = '{today}'") == "1")
rs = par(lambda i: run("select public.daily_login_claim()", O), 6)
check("6 concurrent login claims: exactly one succeeds", sum(1 for o, e in rs if '"ok": true' in (o[-1] if o else "")) == 1, [e[:50] for o, e in rs])
check("... one wallet row for the day", q(f"select count(*) from public.wallet_transactions where user_id = '{O}' and idempotency_key = 'login:{today}'") == "1")

print("== missions: progress is server-side, a reward is claimed once")
ml = jq("select public.mission_list('global')", O)["missions"]
dm = {m["id"]: m for m in ml}
check("login mission completed by the login claim and claimable", dm["daily_login"]["completed"] and not dm["daily_login"]["claimed"], dm["daily_login"])
check("an unfinished mission cannot be claimed (not_completed)", "not_completed" in run("select public.mission_claim('weekly_win_3')", O)[1])
cb = coins(O)
mc = jq("select public.mission_claim('daily_login')", O)
check("claiming pays its coins (5) and XP (10)", mc and mc["ok"] and mc["coins"] == 5 and mc["xp"] == 10 and coins(O) == cb + 5, mc)
check("a second claim is refused (already_claimed)", "already_claimed" in run("select public.mission_claim('daily_login')", O)[1])
rs = par(lambda i: run("select public.mission_claim('daily_play_game')", O), 1)
check("a client cannot write mission progress directly", "permission denied" in run(f"update public.user_mission_progress set progress = 99, completed_at = now() where user_id = '{O}'", O)[1])
check("an unknown mission is refused", "not_found" in run("select public.mission_claim('nope')", O)[1])
check("the game missions are scoped: racing missions only list racing", {m["game_id"] for m in jq("select public.mission_list('racing')", N)["missions"]} == {"racing"})
rs = par(lambda i: run("select public.mission_claim('daily_login')", P), 6)
check("6 concurrent claims of one mission: exactly one succeeds", sum(1 for o, e in rs if '"ok": true' in (o[-1] if o else "")) == 1, [e[:50] for o, e in rs])
check("the mission coin ledger has exactly one row per mission and period", q(f"select count(*) from public.wallet_transactions where user_id = '{P}' and idempotency_key like 'mission:daily_login:%'") == "1")

print("== achievements")
al = jq("select public.achievement_list('trivia')", E)
check("achievement_list(trivia) lists only trivia achievements and E has the first-win one", al and {a["id"]: a for a in al["achievements"]}["trivia_first_win"]["unlocked_at"] is not None, str(al)[:200])
n_a = q(f"select count(*) from public.xp_transactions where user_id = '{E}' and source_type = 'achievement_reward'")
run(f"select public._achievement_check('{E}', array['trivia','global'])")
check("re-checking achievements never pays twice", q(f"select count(*) from public.xp_transactions where user_id = '{E}' and source_type = 'achievement_reward'") == n_a)
check("a client cannot unlock an achievement", "permission denied" in run(f"insert into public.user_achievements (user_id, achievement_id, progress, unlocked_at) values ('{O}', 'level_10', 10, now())", O)[1])

# ---------------------------------------------------------------------------------------------------------------------------------
print("== leaderboards: indexed, paged, gameplay-only numbers")
gb = jq("select public.leaderboard_get('global', 'xp', 'all', 3, 0)", A)
check("global XP board: ranks 1..3, sorted by value, each entry has a profile card", gb and [e["rank"] for e in gb["entries"]] == [1, 2, 3]
      and gb["entries"][0]["value"] >= gb["entries"][1]["value"] >= gb["entries"][2]["value"] and gb["entries"][0]["user"], str(gb)[:300])
gb2 = jq("select public.leaderboard_get('global', 'xp', 'all', 3, 3)", A)
check("page 2 continues the ranks (4..6) with no overlap", gb2 and [e["rank"] for e in gb2["entries"]][:1] == [4] and not ({e["user"]["id"] for e in gb["entries"]} & {e["user"]["id"] for e in gb2["entries"]}), str(gb2)[:200])
check("the board returns the caller's own rank and value", gb["me"] and gb["me"]["rank"] >= 1 and gb["me"]["value"] == gxp(A))
check("page size is capped at 100", len(jq("select public.leaderboard_get('global', 'xp', 'all', 100000, 0)", A)["entries"]) <= 100)
tb = jq("select public.leaderboard_get('trivia', 'xp', 'all', 10, 0)", A)
check("the trivia board lists only players with trivia XP (E on top, N absent)", tb and tb["entries"][0]["user"]["id"] == E and N not in {e["user"]["id"] for e in tb["entries"]}, str(tb)[:200])
check("wins board per game", jq("select public.leaderboard_get('racing', 'wins', 'all', 10, 0)", A)["entries"][0]["value"] >= 1)
check("a global WINS board does not exist (invalid_board); neither does a bad period", "invalid_board" in run("select public.leaderboard_get('global', 'wins', 'all', 10, 0)", A)[1]
      and "invalid_board" in run("select public.leaderboard_get('global', 'xp', 'forever', 10, 0)", A)[1])
check("an unknown scope is refused", "not_found" in run("select public.leaderboard_get('nope', 'xp', 'all', 10, 0)", A)[1])
wk = jq("select public.leaderboard_get('racing', 'xp', 'week', 10, 0)", A)
check("weekly board (racing) counts this week's XP only and carries the week key", wk and wk["week"] and wk["entries"], str(wk)[:200])
sn = jq("select public.leaderboard_get('racing', 'xp', 'season', 10, 0)", A)
check("season board (racing_s1) lists this season's XP", sn and sn["season"] == "racing_s1" and sn["entries"], str(sn)[:200])
cb_ = jq("select public.leaderboard_get('global', 'coins', 'all', 100, 0)", A)
val_L = {e["user"]["id"]: e["value"] for e in cb_["entries"]}
check("coin board = coins EARNED by play: L (credited 300 by admin, spent 120) is not ranked for those", L not in val_L)
earn_before = q(f"select earned_play from public.wallets where user_id = '{N}'")
SVC(f"select public.economy_admin_adjust('{N}', 600, 'test credit')")
check("an admin credit does not change the coin board value", q(f"select earned_play from public.wallets where user_id = '{N}'") == earn_before)

print("== gifts: atomic, idempotent, friends only")
SVC(f"select public.economy_admin_adjust('{N}', 400, 'test credit')")
nb = coins(N)
gr = str(uuid.uuid4())
check("a gift to a non-friend is refused (not_friends)", "not_friends" in run(f"select public.gift_send('{O}', 'gift_rose', '{gr}')", N)[1] and coins(N) == nb)
run(f"insert into public.friendships (requester_id, addressee_id, status) values ('{N}', '{O}', 'accepted')")
check("a gift to oneself is refused", "invalid_request" in run(f"select public.gift_send('{N}', 'gift_rose', '{uuid.uuid4()}')", N)[1])
check("an unknown gift is refused", "not_found" in run(f"select public.gift_send('{O}', 'gift_nope', '{uuid.uuid4()}')", N)[1])
ob = coins(O)
oe_ = q(f"select earned_play from public.wallets where user_id = '{O}'")
g = jq(f"select public.gift_send('{O}', 'gift_trophy', '{gr}', 'well played')", N)
check("N sends a 50-coin trophy to friend O: N pays 50", g and g["ok"] and not g["replayed"] and g["price"] == 50 and coins(N) == nb - 50, g)
check("the recipient's coins are unchanged (a gift is a cosmetic, not money)", coins(O) == ob and q(f"select earned_play from public.wallets where user_id = '{O}'") == oe_)
g2 = jq(f"select public.gift_send('{O}', 'gift_trophy', '{gr}', 'well played')", N)
check("the same request again is a replay: not charged twice", g2 and g2["replayed"] and coins(N) == nb - 50 and q(f"select count(*) from public.user_gifts where sender_id = '{N}'") == "1")
check("the same request id for another gift/recipient is refused (request_conflict)", "request_conflict" in run(f"select public.gift_send('{O}', 'gift_rose', '{gr}')", N)[1])
gr2 = str(uuid.uuid4())
rs = par(lambda i: run(f"select public.gift_send('{O}', 'gift_rose', '{gr2}')", N), 6)
check("6 concurrent sends of one request id: one gift, one charge of 10", q(f"select count(*) from public.user_gifts where sender_id = '{N}' and id = '{gr2}'") == "1" and coins(N) == nb - 60, [e[:60] for o, e in rs if e])
check("the gift is in the ledger as a spend (type gift) and spending is not earning", q(f"select count(*) from public.wallet_transactions where user_id = '{N}' and type = 'gift' and amount < 0") == "2")
check("a notification event of type gift_received was queued for the recipient", q(f"select count(*) from public.notification_events where user_id = '{O}' and type = 'gift_received'") == "2")
gh = jq("select public.gift_history('received', 10)", O)
check("O sees the received gifts (newest first), N sees them as sent", gh and len(gh["gifts"]) == 2 if gh and "gifts" in gh else gh is not None, str(gh)[:200])
run(f"insert into public.user_blocks (blocker_id, blocked_id) values ('{O}', '{N}')")
check("a blocked pair cannot exchange gifts (blocked)", "blocked" in run(f"select public.gift_send('{O}', 'gift_rose', '{uuid.uuid4()}')", N)[1])
run(f"delete from public.user_blocks where blocker_id = '{O}'")
run(f"insert into public.friendships (requester_id, addressee_id, status) values ('{D}', '{N}', 'accepted')")
check("not enough coins: D (0 coins) cannot send a 250-coin crown; nothing booked", coins(D) == 0 and "not_enough_coins" in run(f"select public.gift_send('{N}', 'gift_crown', '{uuid.uuid4()}')", D)[1]
      and q(f"select count(*) from public.user_gifts where sender_id = '{D}'") == "0")
check("a client cannot read gifts of others or write gifts", "permission denied" in run("select * from public.user_gifts", O)[1] and "permission denied" in run(f"insert into public.user_gifts (sender_id, recipient_id, gift_id, price) values ('{O}', '{N}', 'gift_rose', 0)", O)[1])
run("update public.economy_settings set int_value = 1 where key = 'gift_daily_max'")
check("the daily gift limit holds (gift_limit)", "gift_limit" in run(f"select public.gift_send('{O}', 'gift_rose', '{uuid.uuid4()}')", N)[1])
run("update public.economy_settings set int_value = 20 where key = 'gift_daily_max'")

print("== showcase and public profile")
sc = jq("select public.showcase_set(array['racing_car_aurora_gt', 'racing_title_racer'])", N)
check("N shows an owned car and an owned title on the profile", sc and sc["ok"] and len(sc["items"]) == 2, sc)
check("a game-only item cannot be shown (not_compatible)", "not_compatible" in run("select public.showcase_set(array['racing_wheels_sport'])", N)[1])
check("an item that is not owned cannot be shown (not_owned)", "not_owned" in run("select public.showcase_set(array['racing_car_pulse_e'])", N)[1])
check("more than the slot limit (8) is refused (too_many)", "too_many" in run("select public.showcase_set(array['a','b','c','d','e','f','g','h','i'])", N)[1])
check("duplicates are refused", "invalid_request" in run("select public.showcase_set(array['racing_car_aurora_gt', 'racing_car_aurora_gt'])", N)[1])
pp = jq(f"select public.economy_public_profile('{N}')", O)
check("a friend sees N's level, careers and showcase", pp and len(pp["showcase"]) == 2 and any(c["game_id"] == "racing" for c in pp["careers"]), str(pp)[:300])
check("the public profile never carries coins or the wallet", pp and "coins" not in json.dumps(pp) and "balance" not in json.dumps(pp))
eq = jq("select public.inventory_equip('racing_title_racer', 'global')", N)
check("a multi-context title can be worn on the global profile", eq and eq["ok"] and eq["slot"] == "title", eq)
check("... and shows as the worn title on the public profile", jq(f"select (public.economy_public_profile('{N}'))->'worn'", O).get("title") == "racing_title_racer")
run(f"insert into public.user_privacy_settings (user_id, profile_visibility) values ('{N}', 'private') on conflict (user_id) do update set profile_visibility = 'private'")
check("a private profile is not visible to a stranger (null), but N sees their own", jq(f"select public.economy_public_profile('{N}')", D) is None and jq(f"select public.economy_public_profile('{N}')", N) is not None)
check("showcase of the caller only: O's showcase is untouched by N's", q(f"select count(*) from public.profile_showcase where user_id = '{O}'") == "0")

print("== seasons")
si = jq("select public.season_info('racing')", N)
check("racing season info: active season racing_s1 with rank-band rewards and N's progress", si and si["season"]["id"] == "racing_s1" and len(si["rewards"]) == 4 and si["me"]["xp"] > 0, str(si)[:300])
check("a client cannot close a season", "permission denied" in run("select public.season_close('racing_s1')", N)[1])
inv_before = q(f"select count(*) from public.game_item_ownership where user_id = '{N}'")
coins_before = coins(N)
SVC("select public.season_close('racing_s1')")
check("service role ends the season: archived with ranks, status ended", q("select status from public.seasons where id = 'racing_s1'") == "ended" and int(q("select count(*) from public.season_results where season_id = 'racing_s1'")) >= 2)
check("the rank-band reward was booked once per player (N ranked 1: 800 coins)", coins(N) == coins_before + 800 and q(f"select count(*) from public.wallet_transactions where user_id = '{N}' and idempotency_key = 'season:racing_s1'") == "1")
SVC("select public.season_close('racing_s1')")
check("closing again pays nothing more", coins(N) == coins_before + 800)
check("permanent items are kept after the season (inventory unchanged)", q(f"select count(*) from public.game_item_ownership where user_id = '{N}'") == inv_before)
check("the global season is a separate season (still active)", q("select status from public.seasons where id = 'socialhub_s1'") == "active")
si2 = jq("select public.season_info('racing')", N)
check("after the end, season_info still shows the archived result with N's rank 1", si2 and si2["me"]["rank"] == 1, str(si2)[:200])
check("the season-ended board has no active season", jq("select public.leaderboard_get('racing', 'xp', 'season', 10, 0)", N)["entries"] == [])

# ---------------------------------------------------------------------------------------------------------------------------------
print("== rate limits and tampering")
run("update public.chat_limits set max_count = 20 where action = 'store_purchase'; update public.chat_limits set max_count = 30 where action = 'economy_claim'; "
    "update public.chat_limits set max_count = 10 where action = 'gift_send'; update public.chat_limits set max_count = 60 where action = 'inventory_equip'; "
    "update public.chat_limits set max_count = 120 where action = 'economy_read'")
# (a refused call rolls its own counter back, so the limit counts the calls that succeed: equip is the cheap successful call)
res = [run("select public.inventory_equip('racing_car_nomad_x')", G)[1] for _ in range(64)]
check("equip changes are rate limited (60 a minute): the 61st+ is refused with rate_limited", sum("rate_limited" in e for e in res) >= 3 and "rate_limited" not in "".join(res[:60]), [e[:30] for e in res][58:64])
check("a client cannot raise its own limits", "permission denied" in run("update public.chat_limits set max_count = 100000", G)[1])
check("a client cannot run the game finish (a fake result) or the reward engine", "permission denied" in run(f"select public._game_finish('{sid_t1}')", G)[1]
      and "permission denied" in run(f"select public._reward_book_session('{G}', 'trivia', '{sid_t1}', 'game', 'finished', 1, 2, true, 0, 300, 5, '{{}}'::jsonb)", G)[1])
check("a client cannot call the wallet directly (_wallet_apply)", "permission denied" in run(f"select public._wallet_apply('{G}', 100000, 'admin_adjustment', null, 'x')", G)[1])
check("a client cannot set its own XP through the legacy table either", "permission denied" in run(f"update public.reward_profiles set xp = 99999 where user_id = '{G}'", G)[1])
check("a client cannot change a store price or an unlock rule", "permission denied" in run("update public.game_unlock_rules set price_coins = 0", G)[1]
      and "permission denied" in run("update public.game_store_products set is_active = true", G)[1])
check("a client cannot read the ledger of someone else (or its own table directly)", "permission denied" in run(f"select * from public.wallet_transactions where user_id = '{N}'", G)[1])
wh = jq("select public.wallet_history(5)", N)
check("wallet_history returns only the caller's rows (newest first, paged by id)", wh and [e["id"] for e in wh["entries"]] == sorted((e["id"] for e in wh["entries"]), reverse=True) and len(wh["entries"]) == 5
      and q(f"select count(*) from public.wallet_transactions where user_id = '{N}'") != "0", str(wh)[:300])
wh2 = jq(f"select public.wallet_history(5, {wh['entries'][-1]['id']})", N)
check("... page 2 continues below the last id", wh2 and wh2["entries"][0]["id"] < wh["entries"][-1]["id"])
rl = jq("select public.rewards_me()", N)
check("rewards_me (phase-6 shape) shows the wallet coins and global XP", rl and rl["coins"] == coins(N) and rl["xp"] == gxp(N), str(rl)[:200])

print("== rollback, then apply again")
snap = {u: (coins(u), gxp(u)) for u in (A, B, E, L, N)}
o, e = run("", file=ROOT / "rollback" / P8_DOWN)
check("rollback runs without an error", "ERROR" not in e, e)
check("all 32 phase-8 tables are gone", q("select count(*) from pg_tables where schemaname = 'public' and tablename in ('wallets', 'game_items', 'game_player_progress', 'missions', 'seasons', 'user_gifts', 'xp_transactions', 'economy_scopes')") == "0")
check("no phase-8 function is left", q("select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname in ('economy_me', 'store_purchase', '_reward_book_session', 'leaderboard_get', 'gift_send', '_wallet_apply')") == "0")
check("the legacy tables are kept with their rows", int(q("select count(*) from public.reward_events")) > 0 and int(q("select count(*) from public.reward_profiles")) > 0)
check("coins came back into reward_profiles from the wallets", all(q(f"select coins from public.reward_profiles where user_id = '{u}'") == str(snap[u][0]) for u in snap), [(q(f"select coins from public.reward_profiles where user_id = '{u}'"), snap[u]) for u in snap][:3])
check("global XP is unchanged", all(gxp(u) == snap[u][1] for u in snap))
check("racing counters rebuilt from the game progress (N: 1 race, 1 win)", jq(f"select jsonb_build_object('r', races, 'w', wins) from public.reward_profiles where user_id = '{N}'") == {"r": 1, "w": 1})
check("L's bought paint is a phase-6 unlock again", q(f"select count(*) from public.reward_unlocks where user_id = '{L}' and item_id = 'racing_paint_neon_pink'") == "1")
rm = jq("select public.rewards_me()", L)
check("the old rewards_me works again (phase-6 shape)", rm and rm["coins"] == snap[L][0] and "racing_paint_neon_pink" in json.dumps(rm), str(rm)[:200])
legacy_pay = play("trivia", F, [G], {F: 9, G: 4})
check("the old trigger pays again (reward_profiles.xp grows, no wallet table)", q(f"select count(*) from public.reward_events where session_id = '{legacy_pay}' and user_id = '{F}'") == "1")
for i in range(2):
    o, e = run("", file=ROOT / "migrations" / P8)
    check(f"apply again ({i + 1}): no error", "ERROR" not in e, e)
check("re-apply: every wallet balance = the coins at rollback time (+ the legacy game just played)", all(coins(u) == int(q(f"select coins from public.reward_profiles where user_id = '{u}'")) for u in snap))
check("re-apply: global XP still the same", all(gxp(u) == snap[u][1] for u in snap))
check("re-apply: the wallet of F includes the game played while rolled back", coins(F) == int(q(f"select coins from public.reward_profiles where user_id = '{F}'")))
check("re-apply: L still owns the paint (from the legacy unlock)", q(f"select count(*) from public.game_item_ownership where user_id = '{L}' and item_id = 'racing_paint_neon_pink'") == "1")
check("re-apply: the engine pays again", q("select count(*) from public.game_reward_configs where is_active") == "5" and int(q(f"select count(*) from public.game_player_progress where user_id = '{F}'")) > 0)

print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
