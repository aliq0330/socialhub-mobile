# Store offers: migration 20270105000000_store_offers.sql (+ rollback) against a LOCAL throwaway Postgres 16 with every earlier migration
# applied first. Not for production. Users act through their own JWT claim; refusals must come from the DATABASE.
# Setup: createdb -h /tmp -p 5544 -U postgres -T template0 -E UTF8 --locale=C.UTF-8 so && python3 local_store_offers.py so
import json, pathlib, subprocess, sys, uuid
from concurrent.futures import ThreadPoolExecutor

ROOT = pathlib.Path(__file__).resolve().parent.parent
DB = sys.argv[1] if len(sys.argv) > 1 else "so"
PG = ["psql", "-h", "/tmp", "-p", "5544", "-U", "postgres", "-d", DB, "-At", "-v", "ON_ERROR_STOP=0"]
NEW, DOWN = "20270105000000_store_offers.sql", "20270105000000_store_offers.down.sql"
LATER = ["20270106000000_games_wave7.sql", "20270109000000_games_wave8.sql", "20270111000000_games_wave9.sql", "20270120000000_games_wave10.sql", "20270121000000_games_wave11.sql", "20270128000000_games_wave12.sql", "20270129000000_games_wave13.sql", "20270130000000_games_wave14.sql", "20270131000000_games_wave15.sql", "20270211000000_games_wave16.sql", "20270302000000_games_wave17.sql"]
JUDGED = ("chess backgammon ludo hockey headball hoops pool golf korebe battleship categories sketch vampire pisti batak trivia memory "
          "word_chain subway racing bowling colorstorm forbidden starship hideseek estate checkers fourup mangala domino king rummy51 bluff dragon dodgeball giantball copsrobbers balloons").split()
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


for f in ("shim.sql", "shim_realtime.sql", "shim_chat.sql"):
    apply(f, "verification")
run("do $$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if; end $$;"
    "grant usage on schema public to service_role")
for m in sorted(p.name for p in (ROOT / "migrations").glob("*.sql")):
    if m < NEW:
        e = apply(m)
        assert "ERROR" not in e, (m, e)

offers = lambda user, g: js(f"select public.store_offers('{g}')", user)
buy_at = lambda user, item, price, req=None: js(f"select public.store_buy('{item}', '{req or uuid.uuid4()}', {price})", user)
buy_set = lambda user, g, price, req=None: js(f"select public.store_buy_set('{g}', '{req or uuid.uuid4()}', {price})", user)
owned = lambda user: int(run(f"select count(*) from public.game_item_ownership where user_id = '{user}' and source = 'purchase'")[0])


def give(user, amount):
    """Coins and a high level in every game, written by the server's own functions as the owner of the test database."""
    run(f"select public._wallet_apply('{user}', {amount}, 'admin_adjustment', null, 'test:{uuid.uuid4()}')")


def level(user, g):
    run(f"select public._xp_apply('{user}', '{g}', 60000, '{g}', 'game', 'test:{uuid.uuid4()}')")
    run(f"insert into public.game_player_progress (user_id, game_id, xp, level) values ('{user}', '{g}', 60000, 20) on conflict (user_id, game_id) do update set xp = 60000, level = 20")


print("== apply")
finger = lambda: run("select md5(string_agg(concat_ws(',', item_id, kind, price_coins, min_level), '|' order by id)) from public.game_unlock_rules")[0]
before = finger()
e = apply(NEW)
check("applies on top of every earlier migration", "ERROR" not in e, e)
e = apply(NEW)
check("applies a second time", "ERROR" not in e, e)
check("no listed price changed", before == finger())
for f in LATER:
    e = apply(f)
    check(f"{f[15:-4]} joins in", "ERROR" not in e, e)

U = {n: str(uuid.uuid4()) for n in "abcdef"}
for n_, i in U.items():
    run(f"insert into auth.users(id,email,raw_user_meta_data) values('{i}','{n_}@x.co','{{\"username\":\"user_{n_}x\",\"display_name\":\"User {n_}\"}}')")
    js("select public.economy_me()", i)
A, B, C, D, E, F = (U[n_] for n_ in "abcdef")

print("== the deal of the day")
games = JUDGED + STORE_ONLY
all_ = {g: offers(A, g)[0] for g in games}
check("every game has a deal", all(o and o["deal"] for o in all_.values()), all_)
check("a quarter off the listed price", all({240: 180, 520: 390, 1200: 900}[o["deal"]["full"]] == o["deal"]["price"] for g, o in all_.items() if g != "racing"), all_)
check("the deal belongs to its own game", all(o["deal"]["item"].startswith(g + "_") for g, o in all_.items()))
check("the same for everybody", all(offers(B, g)[0]["deal"] == o["deal"] for g, o in list(all_.items())[:5]))
check("it ends at the platform's midnight", run(f"select ('{all_['chess']['ends_at']}'::timestamptz at time zone 'Europe/Istanbul')::time")[0] == "00:00:00")
days = int(run("select count(distinct public._store_deal('chess', current_date + d)) from generate_series(0, 59) d")[0])
check("it changes from day to day", days >= 6, days)
check("the store of frames has no deal", offers(A, "global")[0]["deal"] is None)
check("an unknown store is refused", "not_found" in offers(A, "nope")[1])

print("== buying at today's price")
deal = all_["chess"]["deal"]
check("no coins, no purchase", "not_enough_coins" in buy_at(A, deal["item"], deal["price"])[1] or "level_too_low" in buy_at(A, deal["item"], deal["price"])[1])
for u in (A, B, C, D, E):
    give(u, 9000)
for u in (A, B, D, E, F):
    for g in games:
        level(u, g)
c0 = coins(A)
check("the old price is refused and nothing is charged", "price_changed" in buy_at(A, deal["item"], deal["full"])[1] and coins(A) == c0)
req = str(uuid.uuid4())
r, e = buy_at(A, deal["item"], deal["price"], req)
check("the deal is charged at its price", r and r["price"] == deal["price"] and coins(A) == c0 - deal["price"], (r, e))
r, e = buy_at(A, deal["item"], deal["price"], req)
check("the same request again charges nothing", r and r["replayed"] and coins(A) == c0 - deal["price"], (r, e))
check("the same item is not sold twice", "already_owned" in buy_at(A, deal["item"], deal["price"])[1])
c0 = coins(B)
r, e = buy(B, deal["item"])
check("an older app (store_purchase) pays today's price too", r and r["price"] == deal["price"] and coins(B) == c0 - deal["price"], (r, e))
other = run(f"select i.id from public.game_items i join public.game_unlock_rules r on r.item_id = i.id and r.kind = 'coin' where i.game_id = 'chess' and i.id <> '{deal['item']}' and r.price_coins = 240 limit 1")[0]
r, e = buy_at(B, other, 240)
check("everything else costs its listed price", r and r["price"] == 240, (r, e))

print("== the set")
g = next(x for x in games if all_[x]["set"] and len(all_[x]["set"]["items"]) == 3)
s = all_[g]["set"]
check(f"{g}: three pieces, a fifth off or better", s["price"] <= s["full"] * 0.8, s)
check("never dearer than one by one, in any game", all(o["set"] is None or o["set"]["price"] <= sum(int(run(f"select public._store_price('{i}', price_coins) from public.game_unlock_rules where item_id = '{i}' and kind = 'coin'")[0]) for i in o["set"]["items"]) for o in all_.values()))
check("the level counts", "level_too_low" in buy_set(C, g, s["price"])[1] and owned(C) == 0)
check("a stale price is refused", "price_changed" in buy_set(D, g, s["price"] - 10)[1] and owned(D) == 0)
c0 = coins(D)
req = str(uuid.uuid4())
with ThreadPoolExecutor(6) as pool:
    got = list(pool.map(lambda k: buy_set(D, g, s["price"], req if k % 2 else str(uuid.uuid4())), range(6)))
fresh = [r for r, _ in got if r and not r["replayed"]]
check("six calls at once: one purchase", len(fresh) == 1 and coins(D) == c0 - s["price"] and owned(D) == 3, got)
check("the shares add up to the price", run(f"select sum(price) from public.store_purchases where user_id = '{D}'")[0] == str(s["price"]))
prize = run(f"select count(*) from public.game_item_ownership where user_id = '{D}' and game_id = '{g}' and source = 'collection'")[0]
check("the collector's prize follows", prize == "1", run(f"select source, item_id from public.game_item_ownership where user_id = '{D}'")[0])
check("no set left to buy", offers(D, g)[0]["set"] is None and "not_for_sale" in buy_set(D, g, s["price"])[1])
one = s["items"][0]
price = int(run(f"select public._store_price('{one}', price_coins) from public.game_unlock_rules where item_id = '{one}' and kind = 'coin'")[0])
# E and F own nothing yet: A and B bought the deal of the day, which on some days is a piece of this very set.
buy_at(E, one, price)
left = offers(E, g)[0]["set"]
check("with one piece owned the other two are offered", left and len(left["items"]) == 2 and one not in left["items"] and left["price"] < s["price"], left)
req = str(uuid.uuid4())
buy_set(E, g, left["price"], req)
r, e = buy_set(E, g, left["price"], req)
check("a repeated request is a replay", r and r["replayed"] and r["price"] == left["price"], (r, e))
check("a request id of another set is refused", "request_conflict" in buy_set(E, "ludo", 1, req)[1])
run(f"select public._wallet_apply('{F}', {100 - coins(F)}, 'admin_adjustment', null, 'test:poor')")
had = owned(F)
want = offers(F, g)[0]["set"]["price"]
e = buy_set(F, g, want)[1]
check("not enough coins: none of the pieces", "not_enough_coins" in e and owned(F) == had and coins(F) == 100, (e, had, owned(F), coins(F)))

print("== closed doors")
for f in ("store_offers('chess')", f"store_buy('{other}', gen_random_uuid(), 240)", "store_buy_set('chess', gen_random_uuid(), 1)"):
    check(f"anon may not call {f.split('(')[0]}", "permission denied" in run(f"select public.{f}", role="anon")[1])
for f in ("_store_deal('chess', current_date)", "_store_price('chess_board_royal', 1200)", f"_store_set('{A}', 'chess')"):
    check(f"a signed-in person may not call {f.split('(')[0]}", "permission denied" in run(f"select public.{f}", A)[1])

print("== rollback")
n = owned(D)
e = apply(DOWN, "rollback")
check("rolls back", "ERROR" not in e, e)
check("what was bought stays, the offers are gone", owned(D) == n and "does not exist" in offers(D, "chess")[1])
level(C, "chess")
full = deal["full"]
r, e = buy(C, deal["item"])
check("an item costs its listed price again", r and r["price"] == full, (r, e))
e = apply(NEW)
check("applies again after the rollback", "ERROR" not in e and offers(D, "chess")[0] is not None, e)

print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
