# Game stores: migrations 20270104000000_game_stores.sql and those of the later games (+ rollbacks) against a LOCAL throwaway Postgres 16 with every earlier migration
# applied first. Not for production. Users are independent auth.users rows acting through their own JWT claim; refusals must come from
# the DATABASE. Matches are booked with the server's own reward engine (_reward_book_session), never by writing coins by hand.
# Setup: createdb -h /tmp -p 5544 -U postgres -T template0 -E UTF8 --locale=C.UTF-8 gs && python3 local_game_stores.py gs
import json, pathlib, subprocess, sys, uuid

ROOT = pathlib.Path(__file__).resolve().parent.parent
DB = sys.argv[1] if len(sys.argv) > 1 else "gs"
PG = ["psql", "-h", "/tmp", "-p", "5544", "-U", "postgres", "-d", DB, "-At", "-v", "ON_ERROR_STOP=0"]
NEW, DOWN = "20270104000000_game_stores.sql", "20270104000000_game_stores.down.sql"
# later games, each with its own migration of the same kind: file and its games
LATER = [("20270106000000_games_wave7", ["bowling", "colorstorm", "forbidden"]), ("20270109000000_games_wave8", ["starship"]), ("20270111000000_games_wave9", ["estate"]), ("20270120000000_games_wave10", ["checkers", "fourup", "mangala", "domino"]),
         ("20270121000000_games_wave11", ["king", "rummy51", "bluff"]), ("20270128000000_games_wave12", ["dragon"]), ("20270129000000_games_wave13", ["hideseek"]),
         ("20270130000000_games_wave14", ["giantball"]), ("20270131000000_games_wave15", ["dodgeball"]),
         ("20270211000000_games_wave16", ["copsrobbers"]), ("20270302000000_games_wave17", ["balloons"])]
ADDED = [g for _, games in LATER for g in games]
JUDGED = ("chess backgammon ludo hockey headball hoops pool golf korebe battleship categories sketch vampire pisti batak trivia memory "
          "word_chain subway racing").split() + ADDED
STORE_ONLY = ["okey"]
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


def buy(user, item):
    return js(f"select public.store_purchase('{item}', '{uuid.uuid4()}')", user)


def coins(user):
    return int(run(f"select coalesce((select balance from public.wallets where user_id = '{user}'), 0)")[0])


def match(user, game, won=True, friend=False, sid=None):
    """One finished online match of two people, booked by the server's reward engine."""
    ctx = json.dumps({"friend_play": friend})
    if not sid:
        sid = str(uuid.uuid4())
        run(f"set session_replication_role = replica; insert into public.game_sessions (id, room_id, game_id, status, players) values ('{sid}', gen_random_uuid(), '{game}', 'completed', array['{user}'::uuid])")
    return js(f"select public._reward_book_session('{user}', '{game}', '{sid}', '{'racing' if game == 'racing' else 'game'}', 'finished', {1 if won else 2}, 2, "
              f"{str(won).lower()}, 2, 600, 100, '{ctx}'::jsonb)")


for f in ("shim.sql", "shim_realtime.sql", "shim_chat.sql"):
    apply(f, "verification")
run("do $$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if; end $$;"
    "grant usage on schema public to service_role")
for m in sorted(p.name for p in (ROOT / "migrations").glob("*.sql")):
    if m < NEW:
        e = apply(m)
        assert "ERROR" not in e, (m, e)

print("== apply")
OLD = {t: run(f"select string_agg(quote_literal(id), ',') from public.{t}")[0] for t in ("game_items", "missions", "achievements")}
finger = lambda: [run(f"select md5(string_agg(row_to_json(x)::jsonb::text, '|' order by x.id)) from (select * from public.{t} where id in ({OLD[t]})) x")[0] for t in ("game_items", "missions")]
rules = lambda: run(f"select md5(string_agg(concat_ws(',', item_id, kind, level, wins, ref, price_coins, min_level, collection::text), '|' order by id)) from public.game_unlock_rules where item_id in ({OLD['game_items']})")[0]
ach = lambda: run(f"select md5(string_agg(concat_ws(',', id, metric, goal, reward_xp, reward_coins), '|' order by id)) from public.achievements where id in ({OLD['achievements']})")[0]
before = finger() + [rules(), ach()]
e = apply(NEW)
check("applies on top of every earlier migration", "ERROR" not in e, e)
counts = lambda: run("select (select count(*) from public.game_items) || '/' || (select count(*) from public.game_unlock_rules) || '/' || (select count(*) from public.missions) || '/' || (select count(*) from public.achievements)")[0]
n = counts()
e = apply(NEW)
check("applies a second time and adds nothing", "ERROR" not in e and counts() == n, (e, n, counts()))
check("older items, prices, rules, missions and achievement rewards are untouched", before == finger() + [rules(), ach()])
print("   items/rules/missions/achievements:", n)
for f, games in LATER:
    e = apply(f + ".sql")
    check(f"{', '.join(games)}: applies on top", "ERROR" not in e, e)
    n = counts()
    e = apply(f + ".sql")
    check("a second time adds nothing", "ERROR" not in e and counts() == n, (e, n, counts()))
check("nothing older was touched", before == finger() + [rules(), ach()])
print("   items/rules/missions/achievements:", n)

print("== every game has a full shop")
for g in JUDGED + STORE_ONLY:
    v, _ = js(f"""select json_build_object(
      'sale', (select count(*) from public.game_items i join public.game_unlock_rules r on r.item_id = i.id and r.kind = 'coin' join public.game_store_products p on p.item_id = i.id where i.game_id = '{g}'),
      'rarities', (select count(distinct i.rarity) from public.game_items i where i.game_id = '{g}'),
      'missions', (select count(*) from public.missions where game_id = '{g}' and is_active),
      'periods', (select count(distinct period) from public.missions where game_id = '{g}' and is_active),
      'ach', (select count(*) from public.achievements where game_id = '{g}' and is_active),
      'reward', (select count(*) from public.game_items i join public.game_unlock_rules r on r.item_id = i.id and r.kind in ('level', 'achievement', 'collection') where i.game_id = '{g}'))""")
    ok = v["sale"] >= 9 and v["rarities"] == 4 and (g in STORE_ONLY or (v["missions"] >= 9 and v["periods"] == 3 and v["ach"] >= 10 and v["reward"] >= 6))
    check(f"{g}: {v['sale']} for coins, {v['reward']} to earn, {v['missions']} missions, {v['ach']} achievements", ok, v)
check("no item without a way to get it", run("select count(*) from public.game_items i where i.is_active and not exists (select 1 from public.game_unlock_rules r where r.item_id = i.id)")[0] == "0")
check("every achievement named by a rule exists", run("select count(*) from public.game_unlock_rules r where r.kind = 'achievement' and not exists (select 1 from public.achievements a where a.id = r.ref)")[0] == "0")
check("every item of a collection exists", run("select count(*) from public.game_unlock_rules r, unnest(r.collection) c where not exists (select 1 from public.game_items i where i.id = c)")[0] == "0")

U = {n: str(uuid.uuid4()) for n in "abc"}
for n_, i in U.items():
    run(f"insert into auth.users(id,email,raw_user_meta_data) values('{i}','{n_}@x.co','{{\"username\":\"user_{n_}x\",\"display_name\":\"User {n_}\"}}')")
A, B, C = (U[n_] for n_ in "abc")
for u in (A, B, C):
    js("select public.economy_me()", u)

print("== coins are earned by playing, then spent")
start = coins(A)
r, e = match(A, "chess")
check("a won chess match is booked", r is not None, e)
check("it paid coins", coins(A) > start, (start, coins(A)))
m, _ = js("select public.mission_list('chess')", A)
M = {x["id"]: x for x in (m if isinstance(m, list) else m.get("missions", m.get("items", [])))}
check("the chess missions moved", M["chess_daily_win"]["progress"] == 1 and M["chess_daily_3"]["progress"] == 1 and M["chess_weekly_10"]["progress"] == 1 and M["chess_once_50"]["progress"] == 1, M)
m2, _ = js("select public.mission_list('pool')", A)
P = {x["id"]: x for x in (m2 if isinstance(m2, list) else m2.get("missions", m2.get("items", [])))}
check("the pool missions did not", all(x["progress"] == 0 for x in P.values()), P)
c0 = coins(A)
r, e = js("select public.mission_claim('chess_once_first')", A)
check("a finished mission pays once (50 coins)", r and coins(A) == c0 + 50, (r, e, c0, coins(A)))
r, e = js("select public.mission_claim('chess_once_first')", A)
check("and not twice", coins(A) == c0 + 50, (r, e))
r, e = js("select public.mission_claim('chess_once_50')", A)
check("an unfinished mission is refused", "ERROR" in e, (r, e))
r, e = js("select public.mission_claim('chess_daily_win')", B)
check("somebody else's progress is not mine", "ERROR" in e, (r, e))
owned = lambda u, i: run(f"select count(*) from public.game_item_ownership where user_id = '{u}' and item_id = '{i}'")[0] == "1"
check("the first win gave the winner badge", owned(A, "chess_badge_winner"))

r, e = buy(B, "chess_board_royal")
check("a legendary board needs level 6", "level_too_low" in e, (r, e))
r, e = buy(B, "chess_table_ebony")
c = coins(B)
check("without enough coins nothing is sold", c >= 100 or ("ERROR" in e and not owned(B, "chess_table_ebony")), (c, r, e))
run(f"select public._wallet_apply('{B}', 5000, 'admin_adjustment', null, 'seed:{B}')")
c = coins(B)
if not owned(B, "chess_table_ebony"):
    r, e = buy(B, "chess_table_ebony")
    check("a common table costs 100", r and r["price"] == 100 and coins(B) == c - 100, (r, e))
r, e = buy(B, "chess_board_rose")
check("a level reward is not for sale", "not_for_sale" in e, (r, e))
r, e = buy(B, "chess_pieces_sapphire")
check("an achievement reward is not for sale", "not_for_sale" in e, (r, e))
r, e = js("select public.inventory_equip('chess_board_sapphire', 'chess')", B)
check("what I do not own I cannot wear", "not_owned" in e, (r, e))
r, e = buy(B, "chess_board_sapphire")
r, e = js("select public.inventory_equip('chess_board_sapphire', 'chess')", B)
check("bought and worn in its slot", r and r["slot"] == "board", (r, e))
r, e = js("select public.inventory_equip('chess_board_sapphire', 'pool')", B)
check("a chess board does not fit another game", "ERROR" in e, (r, e))
it, e = js("select public.economy_items('chess')", B)
eq = (it or {}).get("equipped", {})
check("the shop tells what is worn", "chess_board_sapphire" in json.dumps(eq), (eq, e))
v, e = run("insert into public.game_item_ownership (user_id, item_id, game_id, source) values ('%s','chess_board_royal','chess','purchase')" % B, B)
check("nobody writes an item into his own inventory", "permission denied" in e or "row-level" in e, (v, e))
v, e = run("update public.game_unlock_rules set price_coins = 1", B)
check("nobody changes a price", "permission denied" in e or run("select min(price_coins) from public.game_unlock_rules where item_id like 'chess%' and kind = 'coin'")[0] == "100", (v, e))
v, e = run(f"select public.store_purchase('chess_board_onyx', '{uuid.uuid4()}')", role="anon")
check("anonymous callers are refused", "permission denied" in e, (v, e))

print("== the road: levels, achievements, set")
run(f"update public.economy_settings set value = value where false")
xp5 = int(run("select min(x) from generate_series(0, 60000, 10) x where public._reward_level(x) >= 6")[0])
run(f"select public._xp_pair('{B}', 'chess', {xp5}, 'admin_adjustment', 'seed'); select public._economy_check_unlocks('{B}', array['chess'])")
check("level 5 gives the rose board and the first title", owned(B, "chess_board_rose") and owned(B, "chess_title_opener"), run(f"select public._scope_level('{B}','chess')"))
for i in ("chess_board_royal", "chess_pieces_gold", "chess_victory_knights"):
    r, e = buy(B, i)
    check(f"{i} bought at level 6", r and r["ok"], (r, e))
check("the third piece of the set gave the collector's badge", owned(B, "chess_badge_collector"))
r, e = js("select public.inventory_equip('chess_badge_collector', 'global')", B)
check("a badge can be worn on the profile", r and r["slot"] == "badge", (r, e))
for k in range(10):
    match(C, "ludo", won=True, friend=True)
w = run(f"select wins || '/' || best_win_streak from public.game_player_progress where user_id = '{C}' and game_id = 'ludo'")[0]
check("ten wins (streak ten) give the rocket pawn and the streak badge", owned(C, "ludo_pawn_rocket") and owned(C, "ludo_badge_streak"), w)
m, _ = js("select public.mission_list('ludo')", C)
L = {x["id"]: x for x in (m if isinstance(m, list) else m.get("missions", m.get("items", [])))}
check("matches with friends count", L["ludo_weekly_friend_3"]["progress"] == 3, L)

print("== Okey: coins only")
for i in ("okey_tile_gold", "okey_rack_gold", "okey_cloth_black"):
    run(f"select public._wallet_apply('{C}', 1600, 'admin_adjustment', null, 'seed:{i}')")
    r, e = buy(C, i)
    check(f"{i}: no level asked", r and r["ok"], (r, e))
check("the set gives the golden cloth", owned(C, "okey_cloth_gold"))
r, e = js("select public.inventory_equip('okey_cloth_gold', 'okey')", C)
check("worn", r and r["slot"] == "cloth", (r, e))
THEMES, THEMES_DOWN = "20270328000000_okey_themes.sql", "20270328000000_okey_themes.down.sql"
e = apply(THEMES)
n = counts()
check("the new table themes apply on top", "ERROR" not in e, e)
e = apply(THEMES)
check("a second time adds nothing", "ERROR" not in e and counts() == n, (e, n, counts()))
check("a theme bought before is still mine and still worn", owned(C, "okey_cloth_gold") and owned(C, "okey_cloth_black") and "okey_cloth_gold" in json.dumps((js("select public.economy_items('okey')", C)[0] or {}).get("equipped", {})))
for i, price in (("okey_cloth_turquoise", 240), ("okey_cloth_midnight", 520), ("okey_cloth_emerald", 520)):
    run(f"select public._wallet_apply('{C}', {price}, 'admin_adjustment', null, 'seed:{i}')")
    c = coins(C)
    r, e = buy(C, i)
    check(f"{i}: costs {price}", r and r["ok"] and coins(C) == c - price, (r, e))
r, e = js("select public.inventory_equip('okey_cloth_emerald', 'okey')", C)
check("and is worn in the place of the old one", r and r["slot"] == "cloth", (r, e))
e = apply(THEMES_DOWN, "rollback")
r, e2 = buy(A, "okey_cloth_emerald")
check("rolled back: no longer sold, the buyer keeps it", "ERROR" not in e and not owned(A, "okey_cloth_emerald") and owned(C, "okey_cloth_emerald"), (e, r, e2))
check("no mission and no achievement promised", run("select (select count(*) from public.missions where game_id = 'okey') + (select count(*) from public.achievements where game_id = 'okey')")[0] == "0")

print("== the later games: play, earn, buy, wear, roll back")
for turn, g in enumerate(ADDED):
    # twenty purchases a minute are allowed; a person would have waited
    if turn % 10 == 0: run(f"delete from public.rate_events where user_id = '{C}'")
    r, e = match(A, g)
    check(f"{g}: a match is booked", r is not None, e)
    m, _ = js(f"select public.mission_list('{g}')", A)
    check(f"{g}: its missions moved", '"progress": 1' in json.dumps(m), m)
    cheap = run(f"select i.id from public.game_items i join public.game_store_products p on p.item_id = i.id join public.game_unlock_rules r on r.item_id = i.id and r.kind = 'coin' where i.game_id = '{g}' and coalesce(r.min_level, 1) <= 1 order by r.price_coins, i.id limit 1")[0]
    r, e = buy(C, cheap)
    check(f"{g}: {cheap} is bought", owned(C, cheap), (r, e))
    r, e = js(f"select public.inventory_equip('{cheap}', '{g}')", C)
    check(f"{g}: and worn", r is not None and "ERROR" not in e, (r, e))
for f, games in reversed(LATER):
    e = apply(f + ".down.sql", "rollback")
    check(f"{', '.join(games)}: rolls back, purchases stay", "ERROR" not in e and int(run(f"select count(*) from public.game_item_ownership where user_id = '{C}' and item_id ~ '^({'|'.join(games)})_'")[0]) >= len(games), e)
    check("closed", run(f"select count(*) from public.games where id = any('{{{','.join(games)}}}') and is_active")[0] == "0")
check("the other stores do not notice", before == finger() + [rules(), ach()])

print("== rollback")
e = apply(DOWN, "rollback")
check("rolls back", "ERROR" not in e, e)
check("nobody wears a withdrawn look, purchases stay", owned(C, "okey_cloth_gold") and run(f"select count(*) from public.game_equipped_items where user_id in ('{B}','{C}') and item_id in ('okey_cloth_gold','chess_board_sapphire')")[0] == "0")
r, e = buy(B, "chess_pieces_jade")
check("a withdrawn item cannot be bought", "ERROR" in e, (r, e))
m, _ = js("select public.mission_list('chess')", B)
check("its missions are gone", "chess_daily_win" not in json.dumps(m), m)
check("older goods are still there", finger()[0] == before[0] and rules() == before[2])
r, e = match(B, "chess")
check("matches are still booked", r is not None, e)
e = apply(NEW)
r, e2 = js("select public.inventory_equip('okey_cloth_gold', 'okey')", C)
check("applied again: the owner can wear it", "ERROR" not in e and r and counts() == n, (e, r, e2, counts()))
print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
