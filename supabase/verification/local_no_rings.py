# The rings leave the stores: migration 20270402000000_no_rings.sql (+ rollback) against a LOCAL throwaway Postgres 16 with every earlier migration. Not for production.
# Setup: createdb -h /tmp -p 5544 -U postgres -T template0 -E UTF8 --locale=C.UTF-8 rings && python3 local_no_rings.py rings
import json, pathlib, subprocess, sys, uuid

ROOT = pathlib.Path(__file__).resolve().parent.parent
DB = sys.argv[1] if len(sys.argv) > 1 else "rings"
PG = ["psql", "-h", "/tmp", "-p", "5544", "-U", "postgres", "-d", DB, "-At", "-v", "ON_ERROR_STOP=0"]
NEW, DOWN = "20270402000000_no_rings.sql", "20270402000000_no_rings.down.sql"
passed = failed = 0


def run(sql, user=None, file=None, role=None):
    pre = ""
    if user:
        pre = f"set role authenticated; select set_config('request.jwt.claim.sub','{user}',false);"
    elif role:
        pre = f"set role {role}; select set_config('request.jwt.claim.sub','',false);"
    p = subprocess.run(PG + (["-f", str(file)] if file else ["-c", pre + sql]), capture_output=True, text=True)
    out = [l for l in p.stdout.split("\n") if l != ""]
    return (out[-1] if out else ""), p.stderr.strip()


def js(sql, user=None):
    v, err = run(sql, user)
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


def coins(u):
    return int(run(f"select coalesce((select balance from public.wallets where user_id = '{u}'), 0)")[0])


def owned(u, item):
    return run(f"select count(*) from public.game_item_ownership where user_id = '{u}' and item_id = '{item}'")[0] == "1"


def give(u, n):
    run(f"select public._wallet_apply('{u}', {n}, 'admin_adjustment', null, 'seed:{uuid.uuid4()}')")


def buy(u, item):
    return js(f"select public.store_purchase('{item}', '{uuid.uuid4()}')", u)


for f in ("shim.sql", "shim_realtime.sql", "shim_chat.sql"):
    apply(f, "verification")
run("do $$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role bypassrls; end if; exception when duplicate_object or unique_violation then null; end $$")
for m in sorted(p.name for p in (ROOT / "migrations").glob("*.sql")):
    if m < NEW:
        e = apply(m)
        assert "ERROR" not in e, (m, e)

A, B, C = (str(uuid.uuid4()) for _ in range(3))
for i, u in enumerate((A, B, C)):
    run(f"insert into auth.users (id, email) values ('{u}', 'r{i}@example.com')")
    js("select public.my_bag()", u)
CATS = "('korebe_ring','hideseek_mark','copsrobbers_ring','starship_ring','dodgeball_ring','dragon_ring')"
# The newest levels, so that nothing is refused for a level; the ring of the offers is never the deal of the day here: what was paid is read back.
for u in (A, B):
    give(u, 5000)
    for g in ("korebe", "dragon", "hideseek", "dodgeball"):
        run(f"insert into public.game_player_progress (user_id, game_id, xp, level) values ('{u}', '{g}', 0, 4) on conflict (user_id, game_id) do update set level = 4")

print("== before")
for item, g in (("korebe_ring_cyan", "korebe"), ("dragon_ring_gold", "dragon"), ("korebe_band_teal", "korebe")):
    r, e = buy(A, item)
    check(f"A buys {item}", owned(A, item), (r, e))
r, e = js("select public.inventory_equip('korebe_ring_cyan', 'korebe')", A)
check("and wears the ring", r and r["slot"] == "ring", (r, e))
js("select public.inventory_equip('korebe_band_teal', 'korebe')", A)
run(f"select public._item_grant('{B}', 'korebe_ring_gold', 'achievement', 'korebe_wins_10')")
run(f"select public._item_grant('{B}', 'dodgeball_ring_lime', 'level', '5')")
paid = int(run(f"select sum(price) from public.store_purchases where user_id = '{A}' and item_id in ('korebe_ring_cyan', 'dragon_ring_gold')")[0])
a, b, c = coins(A), coins(B), coins(C)
rows = run("select count(*) from public.game_items")[0]

print("== apply")
e = apply(NEW)
check("applies on top of every earlier migration", "ERROR" not in e, e)
check("A gets back what the two rings cost, and not more", paid > 0 and coins(A) == a + paid, (a, paid, coins(A)))
check("the ledger says so, one entry per ring", run(f"select count(*) from public.wallet_transactions where user_id = '{A}' and idempotency_key like 'withdrawn:%'")[0] == "2")
check("who bought nothing gets nothing", coins(B) == b and coins(C) == c)
check("nobody wears a ring; the blindfold stays on", run(f"select string_agg(item_id, ',') from public.game_equipped_items where user_id = '{A}' and game_id = 'korebe'")[0] == "korebe_band_teal")
check("B's prizes became the new ones", owned(B, "korebe_lantern_emerald") and owned(B, "dodgeball_floor_ocean"))
check("A did not win them", not owned(A, "korebe_lantern_emerald"))
check("no ring on any shelf", run(f"select count(*) from public.game_items i join public.game_store_products p on p.item_id = i.id where i.category_id in {CATS} and (i.is_active or p.is_active)")[0] == "0")
check("the rows are still there", run("select count(*) from public.game_items")[0] == rows)
bag, _ = js("select public.my_bag()", A)
check("no ring in the bag", bag and "_ring_" not in json.dumps(bag) and "korebe_band_teal" in json.dumps(bag), bag)
r, e = buy(C, "korebe_ring_white")
check("a ring cannot be bought", "ERROR" in e, (r, e))
give(C, 3000)
r, e = buy(C, "korebe_lantern_emerald")
check("nor the new prize", "ERROR" in e and not owned(C, "korebe_lantern_emerald"), (r, e))
check("ten wins promise the new prize", run("select reward_item from public.achievements where id = 'korebe_wins_10'")[0] == "korebe_lantern_emerald" and run("select reward_item from public.achievements where id = 'hideseek_wins_10'")[0] == "hideseek_puff_magic")
check("no unlock rule, set or prize names a ring", run(f"select (select count(*) from public.game_unlock_rules r join public.game_items i on i.id = any (r.collection) where i.category_id in {CATS}) + (select count(*) from public.achievements a join public.game_items i on i.id = a.reward_item where i.category_id in {CATS})")[0] == "0")
for g, prize in (("korebe", "korebe_badge_collector"), ("hideseek", "hideseek_badge_collector")):
    o, e = js(f"select public.store_offers('{g}')", C)
    check(f"{g}: the set of three has a price again", o and o.get("set") and len(o["set"]["items"]) == 3, (o, e))
x = coins(A)
e = apply(NEW)
check("a second time changes nothing and pays nothing", "ERROR" not in e and coins(A) == x and coins(B) == b, e)

print("== rollback")
e = apply(DOWN, "rollback")
check("rolls back", "ERROR" not in e, e)
check("the rings are sold again, the old prizes and sets are back", run(f"select count(*) from public.game_items where category_id in {CATS} and not is_active")[0] == "0" and run("select reward_item from public.achievements where id = 'korebe_wins_10'")[0] == "korebe_ring_gold" and "korebe_ring_gold" in run("select collection from public.game_unlock_rules where item_id = 'korebe_badge_collector'")[0])
check("coins and prizes that were given stay", coins(A) == x and owned(B, "korebe_lantern_emerald"))
e = apply(NEW)
check("applied again: still paid only once", "ERROR" not in e and coins(A) == x, e)
print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
