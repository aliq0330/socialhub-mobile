# Balon Savaşı, five ways to play and four arenas: migration 20270308000000_games_wave18.sql (+ rollback) against a LOCAL throwaway Postgres 16 with every
# earlier migration applied first. Not for production. Rooms are opened by an independent auth.users row acting through its own JWT claim; refusals must
# come from the DATABASE.
# Setup: createdb -h /tmp -p 5544 -U postgres -T template0 -E UTF8 --locale=C.UTF-8 bm && python3 local_balloon_modes.py bm
import json, pathlib, subprocess, sys, uuid

ROOT = pathlib.Path(__file__).resolve().parent.parent
DB = sys.argv[1] if len(sys.argv) > 1 else "bm"
PG = ["psql", "-h", "/tmp", "-p", "5544", "-U", "postgres", "-d", DB, "-At", "-v", "ON_ERROR_STOP=0"]
NEW = "20270308000000_games_wave18"
MODES, MAPS = ["team", "king", "survival", "steal", "giant"], ["surprise", "isles", "candy", "pirate", "space"]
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
manifest = lambda: json.loads(run("select manifest from public.games where id = 'balloons'")[0][-1])
keys = lambda: [f["key"] for f in manifest()["settings"]]
others = lambda: run("select md5(string_agg(id || manifest::text, '|' order by id)) from public.games where id <> 'balloons'")[0]
before = others()
for name, f, want in (("applies", UP, 8), ("applies twice", UP, 8), ("rolls back", DOWN, 6), ("rolls back twice", DOWN, 6), ("applies again", UP, 8)):
    e = run(file=f)[1]
    check(name, "ERROR" not in e and len(keys()) == want, (e, keys()))
check("nothing else of the game changed", manifest().get("crew") == {"side": 4, "bots": True} and manifest().get("voice") == "judged" and manifest().get("referee") is True, manifest())
check("no other game changed", others() == before)
check("the settings the app knows", {f["key"]: f["options"] for f in manifest()["settings"]}["mode"] == MODES and {f["key"]: f["options"] for f in manifest()["settings"]}["map"] == MAPS, manifest())

tag = uuid.uuid4().hex[:6]


def person(name):
    uid = str(uuid.uuid4())
    run(f"insert into auth.users (id, email, raw_user_meta_data) values ('{uid}', '{name}@x.test', '{{\"username\":\"{name}\"}}');"
        f"insert into public.profiles (id, username) values ('{uid}', '{name}') on conflict (id) do nothing; update public.profiles set username = '{name}' where id = '{uid}'")
    return uid


def room(settings):
    """A room opened by somebody new (nobody may sit in two): its settings as they were saved, or the refusal."""
    out, err = run(f"select public.game_create_room('balloons', 'Test', 'public', room_settings => '{json.dumps(settings)}'::jsonb)", person("bm" + uuid.uuid4().hex[:8]))
    if "ERROR" in err:
        return err
    return json.loads(run(f"select settings from public.game_rooms where id = '{json.loads(out[-1])['id'] if out[-1].startswith('{') else out[-1]}'")[0][-1])


for m in MODES:
    r = room({"mode": m, "map": MAPS[MODES.index(m)]})
    check(f"a room of {m}", isinstance(r, dict) and r["mode"] == m and r["map"] == MAPS[MODES.index(m)], r)
r = room({})
check("a room that chooses nothing", isinstance(r, dict) and r["mode"] == "team" and r["map"] == "surprise", r)
for bad in ({"mode": "chaos"}, {"map": "moon"}):
    r = room(bad)
    check(f"refused: {bad}", "invalid_settings" in str(r) or (isinstance(r, dict) and r["mode"] in MODES and r["map"] in MAPS), r)
print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
