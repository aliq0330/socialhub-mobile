# Efsane Geçitler, four passages and the looks of their guardians: migration 20270404000000_legendary_passes.sql (+ rollback) against a LOCAL throwaway Postgres 16 with every
# earlier migration applied first. Not for production. Rooms are opened by an independent auth.users row acting through its own JWT claim; refusals must
# come from the DATABASE.
# Setup: createdb -h /tmp -p 5544 -U postgres -T template0 -E UTF8 --locale=C.UTF-8 lp && python3 local_legendary_passes.py lp
import json, pathlib, subprocess, sys, uuid

ROOT = pathlib.Path(__file__).resolve().parent.parent
DB = sys.argv[1] if len(sys.argv) > 1 else "lp"
PG = ["psql", "-h", "/tmp", "-p", "5544", "-U", "postgres", "-d", DB, "-At", "-v", "ON_ERROR_STOP=0"]
NEW = "20270404000000_legendary_passes"
MAPS = ["surprise", "dragon", "kraken", "clock", "temple"]
GOODS = ["dragon_kraken_moss", "dragon_kraken_abyss", "dragon_kraken_ghost", "dragon_kraken_ember", "dragon_owl_copper", "dragon_owl_silver", "dragon_owl_verdigris", "dragon_owl_obsidian", "dragon_snake_lapis", "dragon_snake_sunstone", "dragon_snake_marble", "dragon_snake_garnet"]
passed = failed = 0


def run(sql="", user=None, file=None):
    pre = f"set role authenticated; select set_config('request.jwt.claim.sub','{user}',false);" if user else ""
    p = subprocess.run(PG + (["-f", str(file)] if file else ["-c", pre + sql]), capture_output=True, text=True)
    out = [l for l in p.stdout.split("\n") if l != ""]
    return (out[2:] if user else out), p.stderr.strip()


def check(name, cond, info=""):
    global passed, failed
    passed, failed = passed + bool(cond), failed + (not cond)
    print("  PASS" if cond else "  FAIL", name, "" if cond else str(info)[:600])


if not run("select 1 from pg_tables where schemaname = 'public' and tablename = 'games'")[0]:
    for f in ("shim", "shim_realtime", "shim_chat", "shim_net"):
        run(file=ROOT / "verification" / f"{f}.sql")
    run("do $$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if; end $$;"
        "grant usage on schema public to service_role")
    for m in sorted((ROOT / "migrations").glob("*.sql")):
        e = run(file=m)[1]
        assert "ERROR" not in e, (m.name, e)
UP, DOWN = ROOT / "migrations" / f"{NEW}.sql", ROOT / "rollback" / f"{NEW}.down.sql"
manifest = lambda: json.loads(run("select manifest from public.games where id = 'dragon'")[0][-1])
keys = lambda: [f["key"] for f in manifest()["settings"]]
others = lambda: run("select md5(string_agg(id || version || manifest::text, '|' order by id)) from public.games where id <> 'dragon'")[0]
sold = lambda: int(run(f"select count(*) from public.game_store_products where is_active and item_id = any ('{{{','.join(GOODS)}}}')")[0][-1])
before = others()
rest = {k: x for k, x in manifest().items() if k != "settings"}
for name, f, want, goods in (("applies", UP, 8, 12), ("applies twice", UP, 8, 12), ("rolls back", DOWN, 7, 0), ("rolls back twice", DOWN, 7, 0), ("applies again", UP, 8, 12)):
    e = run(file=f)[1]
    check(name, "ERROR" not in e and len(keys()) == want and sold() == goods, (e, keys(), sold()))
check("nothing else of the game changed", {k: x for k, x in manifest().items() if k != "settings"} == rest, manifest())
check("no other game changed", others() == before)

tag = uuid.uuid4().hex[:6]


def person(name):
    uid = str(uuid.uuid4())
    run(f"insert into auth.users (id, email, raw_user_meta_data) values ('{uid}', '{name}@x.test', '{{\"username\":\"{name}\"}}');"
        f"insert into public.profiles (id, username) values ('{uid}', '{name}') on conflict (id) do nothing; update public.profiles set username = '{name}' where id = '{uid}'")
    return uid


def room(settings):
    """A room opened by somebody new (nobody may sit in two): its settings as they were saved, or the refusal."""
    out, err = run(f"select public.game_create_room('dragon', 'Test', 'public', room_settings => '{json.dumps(settings)}'::jsonb)", person("lp" + uuid.uuid4().hex[:8]))
    if "ERROR" in err:
        return err
    return json.loads(run(f"select settings from public.game_rooms where id = '{json.loads(out[-1])['id'] if out[-1].startswith('{') else out[-1]}'")[0][-1])


for m in MAPS:
    r = room({"map": m})
    check(f"a room of {m}", isinstance(r, dict) and r["map"] == m, r)
r = room({})
check("a room that chooses nothing is a surprise", isinstance(r, dict) and r["map"] == "surprise" and r["rows"] == 12, r)
r = room({"map": "moon"})
check("refused: another passage", "invalid_settings" in str(r) or (isinstance(r, dict) and r["map"] in MAPS), r)

# the twelve looks are bought like every other: for coins, once, and nobody takes one
who = person("lp" + uuid.uuid4().hex[:8])
prices = run(f"select string_agg(price_coins::text, ',' order by price_coins) from public.game_unlock_rules where kind = 'coin' and item_id = any ('{{{','.join(GOODS)}}}')")[0][-1]
check("one price per rarity", prices == ",".join(map(str, sorted([100] * 3 + [240] * 3 + [520] * 3 + [1200] * 3))), prices)
_, e = run(f"insert into public.game_item_ownership (user_id, item_id, source) values ('{who}', '{GOODS[0]}', 'purchase')", who)
check("nobody writes themselves a look", "denied" in e or "violates" in e, e)
print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
