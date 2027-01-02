# Gemideki Hain, three places and the goods of trails, holograms, stamps and the table: migration 20270407000000_starship_places.sql on a local database with every
# earlier migration applied first. Not for production. Rooms are opened by an independent auth.users row acting through its own JWT claim; refusals must
# come from the DATABASE.
# Setup: createdb -h /tmp -p 5544 -U postgres -T template0 -E UTF8 --locale=C.UTF-8 lp && python3 local_starship_places.py lp
import json, pathlib, subprocess, sys, uuid

ROOT = pathlib.Path(__file__).resolve().parent.parent
DB = sys.argv[1] if len(sys.argv) > 1 else "lp"
PG = ["psql", "-h", "/tmp", "-p", "5544", "-U", "postgres", "-d", DB, "-At", "-v", "ON_ERROR_STOP=0"]
NEW = "20270407000000_starship_places"
SPEC = {"starship": {"new": ["map", "company", "traitors", "jobs", "minutes", "cold", "sight", "talk", "reveal", "bots"], "old": ["company", "traitors", "jobs", "minutes", "cold", "sight", "talk", "reveal", "bots"], "choices": {"map": ["surprise", "ship", "polar", "submarine"]}}}
CHAT = {}
GOODS = ["starship_trail_ice", "starship_trail_toxic", "starship_trail_candy", "starship_trail_gold", "starship_holo_mint", "starship_holo_rose", "starship_holo_violet", "starship_holo_gold", "starship_stamp_hand", "starship_stamp_bolt", "starship_stamp_skull", "starship_stamp_crown", "starship_table_radar", "starship_table_flower", "starship_table_galaxy", "starship_table_sun"]
PRICES = [100, 100, 100, 100, 240, 240, 240, 240, 520, 520, 520, 520, 1200, 1200, 1200, 1200]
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
manifest = lambda g: json.loads(run(f"select manifest from public.games where id = '{g}'")[0][-1])
keys = lambda g: [f["key"] for f in manifest(g)["settings"]]
GAMES = ",".join(f"'{g}'" for g in SPEC)
others = lambda: run(f"select md5(string_agg(id || version || manifest::text, '|' order by id)) from public.games where id not in ({GAMES})")[0]
sold = lambda: int(run(f"select count(*) from public.game_store_products where is_active and item_id = any ('{{{','.join(GOODS)}}}')")[0][-1])
before = others()
bare = lambda g: {k: x for k, x in manifest(g).items() if k != "settings"}
rest = {g: bare(g) for g in SPEC}
for name, f, state in (("applies", UP, "new"), ("applies twice", UP, "new"), ("rolls back", DOWN, "old"), ("rolls back twice", DOWN, "old"), ("applies again", UP, "new")):
    e = run(file=f)[1]
    check(name, "ERROR" not in e and all(keys(g) == s[state] for g, s in SPEC.items()) and sold() == (len(GOODS) if state == "new" else 0), (e, sold()))
for g, x in CHAT.items():
    kept = json.loads(run(f"select settings from public.chat_game_kinds where game_id = '{g}'")[0][-1])
    check(f"{g}: a match from a chat knows {', '.join(x)}", all(kept.get(k) == v for k, v in x.items()) and set(kept) == set(SPEC[g]["new"]), kept)
check("nothing else of these games changed", all(bare(g) == rest[g] for g in SPEC))
check("no other game changed", others() == before)


def person(name):
    uid = str(uuid.uuid4())
    run(f"insert into auth.users (id, email, raw_user_meta_data) values ('{uid}', '{name}@x.test', '{{\"username\":\"{name}\"}}');"
        f"insert into public.profiles (id, username) values ('{uid}', '{name}') on conflict (id) do nothing; update public.profiles set username = '{name}' where id = '{uid}'")
    return uid


def room(game, settings):
    """A room opened by somebody new (nobody may sit in two): its settings as they were saved, or the refusal."""
    out, err = run(f"select public.game_create_room('{game}', 'Test', 'public', room_settings => '{json.dumps(settings)}'::jsonb)", person("lp" + uuid.uuid4().hex[:8]))
    if "ERROR" in err:
        return err
    return json.loads(run(f"select settings from public.game_rooms where id = '{json.loads(out[-1])['id'] if out[-1].startswith('{') else out[-1]}'")[0][-1])


for g, s in SPEC.items():
    for key, options in s["choices"].items():
        for o in options:
            r = room(g, {key: o})
            check(f"{g}: a room with {key} {o}", isinstance(r, dict) and r[key] == o, r)
        r = room(g, {})
        check(f"{g}: a room that chooses no {key} gets the usual one", isinstance(r, dict) and r[key] in options, r)
        r = room(g, {key: "moonbase7"})
        check(f"{g}: refused, another {key}", "invalid_settings" in str(r) or (isinstance(r, dict) and r[key] in options), r)

# the goods are bought like every other: for coins, once, and nobody takes one
who = person("lp" + uuid.uuid4().hex[:8])
prices = run(f"select string_agg(price_coins::text, ',' order by price_coins) from public.game_unlock_rules where kind = 'coin' and item_id = any ('{{{','.join(GOODS)}}}')")[0][-1]
check("one price per rarity", prices == ",".join(map(str, PRICES)), prices)
_, e = run(f"insert into public.game_item_ownership (user_id, item_id, source) values ('{who}', '{GOODS[0]}', 'purchase')", who)
check("nobody writes themselves a good", "denied" in e or "violates" in e, e)
print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
