# What a match is worth and the statistics: 20270322000000_game_stats.sql (+ rollback) against a LOCAL throwaway Postgres 16. Not for production.
# Some matches are finished before the migration, as on the live database; then the rules, the numbers, the rankings and the privacy are tried.
# Setup: createdb -h /tmp -p 5544 -U postgres -T template0 -E UTF8 --locale=C.UTF-8 gst && python3 local_game_stats.py gst
import json, pathlib, subprocess, sys, uuid

ROOT = pathlib.Path(__file__).resolve().parent.parent
DB = sys.argv[1] if len(sys.argv) > 1 else "gst"
PG = ["psql", "-X", "-q", "-h", "/tmp", "-p", "5544", "-U", "postgres", "-d", DB, "-At", "-v", "ON_ERROR_STOP=0"]
NEW = "20270322000000_game_stats"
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


def play(game, people, winners, *, quick=True, secs=600, result=None, settings=None, engine=None, came=None, left=(), sides=None, private=False):
    """One finished match, booked by the same function as every real one."""
    rid, sid, q = (str(uuid.uuid4()) for _ in range(3))
    cols = f"'{sides}'" if sides else "null"
    scores = {p: (10 if p in winners else 1) for p in people}
    eng = engine or ({"result": result} if result else {})
    state = json.dumps({"scores": scores, "winners": list(winners), "settings": settings or {}, "engine": eng})
    arr = "array[" + ",".join(f"'{p}'::uuid" for p in people) + "]"
    sql = f"""insert into public.game_rooms (id, game_id, host_id, name, visibility, code, min_players, max_players, settings, source, status, sides)
      values ('{rid}', '{game}', '{people[0]}', 'T', '{'private' if private else 'public'}', public._game_code(), 2, 8, '{{}}', '{'matchmaking' if quick else 'manual'}', 'in_progress', {cols});
    insert into public.game_room_participants (room_id, user_id, role, status) select '{rid}', p, 'player', 'joined' from unnest({arr}) p;
    insert into public.game_sessions (id, room_id, game_id, players, state, started_at) values ('{sid}', '{rid}', '{game}', {arr}, '{state}', now() - interval '{secs} seconds');"""
    for p in (came if came is not None else people if quick else []):
        sql += f"insert into public.game_matchmaking_queue (user_id, game_id, status, room_id) values ('{p}', '{game}', 'matched', '{rid}');"
    for p in left:
        sql += f"update public.game_room_participants set status = 'left' where room_id = '{rid}' and user_id = '{p}';"
    do(sql + f"select public._game_finish('{sid}');")
    return sid


row = lambda sid, u: js(f"select to_jsonb(m) from public.player_matches m where match_id = '{sid}' and user_id = '{u}'")
gain = lambda sid, u: js(f"select jsonb_build_object('xp', xp, 'coins', coins, 'full', detail->'room_full', 'same', detail->'same_full', 'halved', detail->'halved') from public.reward_events where session_id = '{sid}' and user_id = '{u}'")
coins = lambda u: int(do(f"select coalesce((select balance from public.wallets where user_id = '{u}'), 0)"))
fresh = lambda *who: [do(f"update public.reward_events set day = day - 1 where user_id = '{u}'") for u in who]


def friends(a, b):
    do(f"insert into public.friendships (requester_id, addressee_id, status, responded_at) values ('{a}', '{b}', 'accepted', now())")


print("== before the rules")
A, B, C, D = (user(n) for n in ("ayse", "burak", "ceren", "deniz"))
old_match = play("chess", [A, B], [A], quick=False)
old_bots = play("dodgeball", [A, B], [A, B], result={"score": [1] * 8, "stats": {"team": [0, 0, 0, 0, 1, 1, 1, 1], "hits": [5] * 8, "dodges": [2] * 8}}, settings={"sides": "together"})
held = coins(A)
G = str(uuid.uuid4())
do(f"""insert into public.okey_games (id, mode, team, fold, assisted, hands, combo_key, with_bots, complete, scores, winners, started_at, ended_at)
  values ('{G}', 'classic', false, false, false, 3, 'classic:solo:nofold:nohelp', false, true, '{{0,1,2,3}}', '{{0}}', now() - interval '30 minutes', now() - interval '10 minutes')""")
for i, p in enumerate((A, B, C, D)):
    do(f"insert into public.okey_game_players (game_id, seat, user_id, name, is_bot, score, won) values ('{G}', {i}, '{p}', 'P', false, {i}, {str(i == 0).lower()})")
bond = js(f"select public.together_summary('{B}')", A)
e = apply(NEW)
check("applies", "ERROR" not in e, e)
check("applies twice", "ERROR" not in apply(NEW))

print("== what was played before")
check("stands in the list, the first Okey tables too", {m["game_id"] for m in js("select public.game_matches()", A)} == {"chess", "okey"}, js("select public.game_matches()", A))
okey = next(m for m in js("select public.game_matches()", A) if m["game_id"] == "okey")
check("an old Okey table has its people and no page of its own", len(okey["opponents"]) == 3 and okey["open"] is False and okey["outcome"] == "win", okey)
check("against the computer it is kept, but counts nowhere", row(old_bots, A)["real"] is False and row(old_bots, A)["counted"] is False and row(old_bots, A)["stats"] == {})
check("nothing earned is taken back, no bond gets weaker", coins(A) == held and js(f"select public.together_summary('{B}')", A)["points"] == bond["points"] and js(f"select public.together_summary('{B}')", A)["count"] == bond["count"])
check("a match from before keeps its place in the ranking", len(js("select public.game_leaderboard('chess', 'all', 'global', 50)", A)) == 2)

print("== the computer gives nothing")
TEAMS = [0, 0, 0, 0, 1, 1, 1, 1]
before = do("select count(*) from public.reward_events")
side = play("dodgeball", [A, B], [A, B], result={"score": [1] * 8, "sides": TEAMS, "stats": {"team": TEAMS, "hits": [5] * 8}})
check("two friends side by side against computers: no reward", do("select count(*) from public.reward_events") == before and gain(side, A) is None)
check("no match in the list, no statistics", side not in [m["session_id"] for m in js("select public.game_matches()", A)] and row(side, A)["counted"] is False)
check("not in what an older app asks for", side not in [m["session_id"] for m in js("select public.game_history(30, null)", A)])
check("no bond points", js(f"select public.together_summary('{B}')", A)["count"] == bond["count"])
check("alone against a computer: nothing", gain(play("chess", [A], [A]), A) is None)
check("people together against the computer by the settings", gain(play("korebe", [A, B], [A, B], settings={"sides": "together"}), A) is None)
check("innocents and no human traitor: nothing", gain(play("starship", [A, B], [A, B], result={"score": [1] * 6, "stats": {"traitor": [0, 0, 1, 0, 0, 0]}}), A) is None)
check("the traitor is a person: counts for everybody", all(gain(play("starship", [A, B, C], [A, B], result={"score": [1] * 6, "stats": {"traitor": [0, 0, 1, 0, 0, 0]}}), p) for p in (A,)))
okey_pair = {"seats": [A, "bot:1", B, "bot:2"], "game": {"config": {"team": True}}}
okey_rivals = {"seats": [A, B, "bot:1", "bot:2"], "game": {"config": {"team": True}}}
check("Okey: partners against two computers, nothing", gain(play("okey", [A, B], [A, B], engine=okey_pair), A) is None)
check("Okey: rivals with a computer each, counts", gain(play("okey", [A, B], [A], engine=okey_rivals), A) is not None)
check("a match nobody played gives nothing", gain(play("dodgeball", [A, B], [], engine={"how": "lost", "result": {"score": [0] * 8, "sides": [0, 1, 0, 0, 0, 1, 1, 1]}}), A) is None)

print("== a seat filled by a computer")
fresh(A, B, C, D)
stats = {"team": TEAMS, "hits": [9, 1, 9, 9, 7, 9, 9, 9], "outs": [9] * 8, "manhits": [3, 1, 0, 0, 2, 0, 0, 0], "manouts": [2, 0, 0, 0, 3, 0, 0, 0], "dodges": [4] * 8}
mixed = play("dodgeball", [A, B, C, D, user("ece")], [A, B, C, D], result={"score": [1] * 8, "sides": TEAMS, "stats": stats})
check("one real rival is enough", gain(mixed, A) and row(mixed, A)["counted"] and row(mixed, A)["ranked"], row(mixed, A))
check("only what was done to people is counted", row(mixed, A)["stats"] == {"hits": 3, "outs": 2, "dodges": 4}, row(mixed, A)["stats"])
full = play("dodgeball", [A, B], [A], result={"score": [1, 1], "sides": [0, 1], "stats": {"team": [0, 1], "hits": [6, 4], "outs": [2, 3], "manhits": [6, 4], "manouts": [2, 3]}})
check("without computers the game's own numbers", row(full, A)["stats"] == {"hits": 6, "outs": 2}, row(full, A)["stats"])

print("== quick match or friends")
q, f = play("chess", [A, B], [A]), play("chess", [A, B], [A], quick=False)
check("a quick match is ranked, a room is not", row(q, A)["quick"] and row(q, A)["ranked"] and not row(f, A)["quick"] and not row(f, A)["ranked"] and row(f, A)["counted"])
check("the race of a group is a match among friends", not row(play("racing", [A, B], [A], came=[]), A)["quick"])
check("who came into the hall by an invitation, and with nobody else, does not play a quick match", not row(play("chess", [A, B], [A], came=[A]), A)["quick"])
check("a group against a group is a quick match", row(play("dodgeball", [A, B], [A], came=[], private=True, sides="{1,1}", result={"score": [1, 1], "sides": [0, 1], "stats": {}}), A)["quick"])

print("== coins")
E, F, H, I = (user(n) for n in ("emre", "fatma", "hale", "ilker"))
got = [gain(play("chess", [E, F], [E], quick=False), E) for _ in range(7)]
check("a room pays coins for five matches a day", all(g["coins"] > 0 for g in got[:5]) and [g["coins"] for g in got[5:]] == [0, 0], got)
check("then XP only, and the answer says so", all(g["xp"] > 0 and g["full"] for g in got[5:]) and not got[0]["full"])
check("a quick match pays all the same", gain(play("chess", [E, F], [E]), E)["coins"] > 0)
fresh(E, F)
got = [gain(play("checkers" if i % 2 else "chess", [E, F], [E]), E) for i in range(22)]
check("the same people: ten in full, ten at half, then none", got[9]["coins"] > got[10]["coins"] > 0 and got[19]["coins"] > 0 and got[20]["coins"] == 0 == got[21]["coins"], got)
check("and the answer says so", got[21]["same"] and not got[19]["same"] and got[19]["halved"])
check("XP goes on until the game's own limit", got[21]["xp"] > 0, got[21])
check("ten of them a day count in the statistics", js(f"select public.game_stats()", E)["quick"]["games"] <= 11 and do(f"select count(*) from public.player_matches where user_id = '{E}' and quick and counted") == do(f"select count(*) from public.player_matches where user_id = '{E}' and quick and ranked"))
check("the day's ceiling is 1500", do("select int_value from public.economy_settings where key = 'global_daily_coin_cap'") == "1500")

print("== the numbers")
H2 = user("hakan")
for i in range(9):
    play("dodgeball", [H, [I, H2][i % 2]], [H] if i not in (3, 8) else [[I, H2][i % 2]], secs=300,
         result={"score": [1, 1], "sides": [0, 1], "stats": {"team": [0, 1], "hits": [4, 1], "outs": [2, 4], "catches": [i, 0]}})
    do(f"update public.player_matches set played_at = played_at - interval '1 minute'")
s = js("select public.game_stats()", H)["quick"]
check("matches, wins, losses, time", (s["games"], s["wins"], s["losses"], s["draws"]) == (9, 7, 2, 0) and s["seconds"] >= 2700, s)
check("the longest run, the present one, the last ten", s["best_streak"] == 4 and s["streak"] == 0 and s["form"][0] == "loss" and len(s["form"]) == 9, s)
g = js("select public.game_stats_of('dodgeball')", H)
check("the numbers of the game", g["quick"]["numbers"]["hits"] == {"n": 9, "sum": 36, "max": 4, "min": 4} and g["quick"]["numbers"]["catches"]["max"] == 8 and g["room"]["games"] == 0, g["quick"]["numbers"])
short = play("dodgeball", [H, I], [H], secs=5, result={"score": [1, 1], "sides": [0, 1], "stats": {}})
check("a match of five seconds is in the list and not in the statistics", not row(short, H)["counted"] and js("select public.game_matches()", H)[0]["session_id"] == short)
gone = play("dodgeball", [H, I], [I], secs=5, left=[H], result={"score": [1, 1], "sides": [0, 1], "stats": {}})
check("who leaves has lost, however short, and earns nothing", row(gone, H)["counted"] and row(gone, H)["left_early"] and row(gone, H)["outcome"] == "loss" and gain(gone, H) is None)
page = js("select public.game_matches(null, 'dodgeball', true, 4, null)", H)
check("pages of the list", len(page) == 4 and len(js(f"select public.game_matches(null, 'dodgeball', true, 30, '{page[-1]['played_at']}')", H)) == 7)

print("== rankings")
J, K = user("jale"), user("kaan")
play("mangala", [J, K], [J], quick=False)
check("a room is not in the ranking of a game", js("select public.game_leaderboard('mangala', 'all', 'global', 50)", J) == [])
check("nor its XP and wins in the boards", "ERROR" not in run("select public.leaderboard_get('mangala', 'wins', 'all', 50, 0)", J)[1]
      and [int(do(f"select {c} from public.game_player_progress where user_id = '{J}' and game_id = 'mangala'")) for c in ("wins - room_wins", "xp - room_xp")] == [0, 0]
      and do(f"select xp - room_xp from public.reward_profiles where user_id = '{J}'") == "0")
for scope in ("global", "mangala"):
    for board in ("xp", "wins", "coins"):
        for period in ("all", "week"):
            if (scope, board) == ("global", "wins") or (scope, board) == ("mangala", "coins"):
                continue
            out, e = run(f"select public.leaderboard_get('{scope}', '{board}', '{period}', 100, 0)", J)
            check(f"board {scope}/{board}/{period} without the room", "ERROR" not in e and J not in out, e or out)
play("mangala", [J, K], [J])
check("a quick match is", [r["user"]["id"] for r in js("select public.game_leaderboard('mangala', 'all', 'global', 50)", J)][:1] == [J] and J in do("select public.leaderboard_get('mangala', 'wins', 'all', 50, 0)", J))

print("== who may see it")
friends(H, I)
L = user("lale")
see = lambda who: js(f"select public.game_stats('{H}')", who)["hidden"]
listed = lambda who: len(js(f"select public.game_matches('{H}')", who))
profile = lambda v: do(f"update public.user_privacy_settings set profile_visibility = '{v}' where user_id = '{H}'")
choose = lambda v: run(f"update public.user_privacy_settings set show_game_stats = '{v}' where user_id = '{H}'", H)[1]
do(f"insert into public.user_privacy_settings (user_id) values ('{H}'), ('{L}') on conflict do nothing")
profile("public")
check("friends, unless changed", do(f"select show_game_stats from public.user_privacy_settings where user_id = '{H}'") == "friends" and not see(I) and see(L) and listed(L) == 0 and listed(I) > 0)
choose("public")
check("everybody", not see(L) and listed(L) > 0)
check("whom one played with is told to nobody else", all(m["opponents"] == [] and m["room_name"] is None and not m["open"] for m in js(f"select public.game_matches('{H}')", L)))
profile("friends")
check("never more open than the profile", see(L) and not see(I))
profile("public")
choose("private")
check("only me", see(I) and see(L) and not js("select public.game_stats()", H)["hidden"] and js(f"select public.game_stats_of('dodgeball', '{H}')", I)["hidden"])
pub = js(f"select public.economy_public_profile('{H}')", I)
check("the profile keeps the level and hides games and achievements", pub["careers"] == [] and pub["achievements"] == 0 and pub["level"] >= 1, pub)
check("who played with me still has that match", any(o["user"]["id"] == H for m in js("select public.game_matches()", I) for o in m["opponents"]))
check("the name stays in the rankings", H in do("select public.game_leaderboard('dodgeball', 'all', 'global', 50)", L))
check("a strange value is refused", "ERROR" in choose("all"))
check("nobody changes somebody else's", run(f"update public.user_privacy_settings set show_game_stats = 'public' where user_id = '{H}'", I)[1] == "" and do(f"select show_game_stats from public.user_privacy_settings where user_id = '{H}'") == "private")
choose("public")
do(f"insert into public.user_blocks (blocker_id, blocked_id) values ('{H}', '{L}')")
check("a blocked person finds nobody", "not_found" in run(f"select public.game_stats('{H}')", L)[1] and "not_found" in run(f"select public.game_matches('{H}')", L)[1])
check("the table itself is closed", "permission denied" in run("select * from public.player_matches", H)[1] and "permission denied" in run(f"select public._stats_sum('{H}', true, null)", H)[1])
check("signed out: nothing", "ERROR" in run("set role anon; select public.game_stats()")[1])

print("== a sign for the staff")
M, N = user("mert"), user("nur")
for i in range(10):
    play("chess", [M, N], [[M, N][i % 2]], secs=20)
do("select public._security_scan(true)")
arranged = lambda *who: int(do(f"select count(*) from public.security_events where detail->>'sign' = 'arranged' and user_id in ({','.join(repr(w) for w in who)})"))
check("ten very short matches with the wins going round", arranged(M, N) == 2)
check("nobody else, and once a day", arranged(E, F, H, I) == 0 and "ERROR" not in run("select public._security_scan(true)")[1] and arranged(M, N) == 2)

print("== rollback")
money = coins(E)
e = apply(NEW, True)
check("rollback", "ERROR" not in e, e)
check("what was earned stays, matches go on", coins(E) == money and gain(play("chess", [E, F], [E], quick=False), E) is not None)
check("applies again", "ERROR" not in apply(NEW) and len(js("select public.game_matches()", E)) == 30)
print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
