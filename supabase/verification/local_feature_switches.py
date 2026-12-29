# The switches of the staff panel: 20270306000000_feature_switches.sql (+ rollback) against a LOCAL throwaway Postgres 16 with every other migration applied.
# Not for production.
# Setup: createdb -h /tmp -p 5544 -U postgres -T template0 -E UTF8 --locale=C.UTF-8 fs && python3 local_feature_switches.py fs
import json, pathlib, subprocess, sys, uuid

ROOT = pathlib.Path(__file__).resolve().parent.parent
DB = sys.argv[1] if len(sys.argv) > 1 else "fs"
PG = ["psql", "-X", "-h", "/tmp", "-p", "5544", "-U", "postgres", "-d", DB, "-At", "-v", "ON_ERROR_STOP=0"]
NAME = "20270306000000_feature_switches"
passed = failed = 0


def run(sql, user=None, file=None, role=None):
    pre = ""
    if user:
        pre = f"set role authenticated; select set_config('request.jwt.claim.sub','{user}',false);"
    elif role:
        pre = f"set role {role};"
    p = subprocess.run(PG + (["-f", str(file)] if file else ["-c", pre + sql]), capture_output=True, text=True)
    out = [l for l in p.stdout.split("\n") if l != ""]
    if pre:
        out = out[2:] if user else out[1:]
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


for f in ("shim.sql", "shim_realtime.sql", "shim_chat.sql", "shim_net.sql"):
    apply(f, "verification")
# what the stand-ins leave out and Supabase has
run("alter table storage.objects add column if not exists created_at timestamptz default now(); alter table auth.users add column if not exists last_sign_in_at timestamptz")
run("do $$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if; end $$; grant usage on schema public to service_role")
for m in sorted(p.name for p in (ROOT / "migrations").glob("*.sql")):
    e = apply(m)
    assert "ERROR" not in e, (m, e)
check("applies again without an error", "ERROR" not in apply(NAME + ".sql"))

U = {n: str(uuid.uuid4()) for n in ("ali", "bora", "cem", "mod", "boss")}
for n, i in U.items():
    run(f"insert into auth.users (id, email, raw_user_meta_data) values ('{i}', '{n}@t.local', '{{\"username\": \"{n}_x\", \"display_name\": \"{n.title()}\"}}')")
ali, bora, cem, mod, boss = (U[n] for n in ("ali", "bora", "cem", "mod", "boss"))
run(f"insert into public.platform_staff (user_id, role) values ('{boss}', 'admin'), ('{mod}', 'moderator')")
gate = lambda user=None: js("select public.app_gate()", user, None if user else "anon")[0]
room = lambda who, game: run(f"select public.game_create_room('{game}', 'Oda')", who)
queue = lambda who, game: run(f"select public.game_queue_join('{game}')", who)
set_game = lambda who, game, state, note="null": js(f"select public.admin_set_game('{game}', '{state}', {note})", who)
set_feature = lambda who, f, on, note="null": js(f"select public.admin_set_feature('{f}', {on}, {note})", who)
status = lambda rid: run(f"select status from public.game_rooms where id = '{rid}'")[0]
listed = lambda who: {g["id"] for g in js("select public.game_catalog()", who)[0]}

print("== who may switch")
for f in ("admin_features()", "admin_set_feature('map', false)", "admin_set_game('okey', 'off')"):
    check(f"{f} is closed to a visitor", "permission denied" in run(f"select public.{f}", role="anon")[1])
    check(f"{f} refuses an ordinary person", js(f"select public.{f}", ali)[0] == {"error": "forbidden"})
for f in ("_switches()", "_switchboard()", "_games_tidy()", "_game_open('okey', null)", "_is_crew(null)"):
    check(f"{f} is closed", "permission denied" in run(f"select public.{f}", ali)[1])
check("a moderator sees the switches", js("select public.admin_features()", mod)[0]["games"] == {})
check("a moderator cannot move them", set_feature(mod, "map", "false")[0] == {"error": "forbidden"} and set_game(mod, "okey", "off")[0] == {"error": "forbidden"})
check("nothing was changed", gate()["disabled_features"] == [] and "games" not in gate())
check("the app is told who belongs to the staff", gate(boss).get("staff") is True and gate(mod).get("staff") is True and "staff" not in gate(ali) and "staff" not in gate())

print("== modules")
v = set_feature(boss, "map", "false", "'  Bakımda, yarın açılıyor  '")[0]
check("off, with a note", v["disabled_features"] == ["map"] and v["notes"] == {"map": "Bakımda, yarın açılıyor"}, v)
check("every app reads it", gate()["disabled_features"] == ["map"] and gate()["maintenance"] is False and gate()["min_version"]["ios"] == "0.0.0")
check("twice is once, and the note goes when it is left out", set_feature(boss, "map", "false")[0]["disabled_features"] == ["map"] and gate()["notes"] == {})
check("on again", set_feature(boss, "map", "true")[0]["disabled_features"] == [])
for f in ("account", "moderation"):
    check(f"{f} cannot be switched off", "not_allowed" in set_feature(boss, f, "false")[1])
check("an odd name is refused", "invalid_input" in set_feature(boss, "Map; drop", "false")[1])

print("== one game")
r_ali, e = room(ali, "trivia")
check("an open game makes a room", len(r_ali) == 36, e)
queue(cem, "trivia")
r_run, _ = room(bora, "memory")
run(f"update public.game_rooms set status = 'in_progress' where id = '{r_run}'")
check("a game can be left to the staff", set_game(boss, "trivia", "staff")[0]["games"] == {"trivia": "staff"})
check("the room that waited is closed", status(r_ali) == "cancelled")
check("whoever searched is let go", run(f"select status from public.game_matchmaking_queue where user_id = '{cem}'")[0] == "cancelled")
check("no new room", "game_closed" in room(ali, "trivia")[1])
check("no search", "game_closed" in queue(ali, "trivia")[1])
r_mod, e = room(mod, "trivia")
check("the staff can open one", len(r_mod) == 36, e)
check("somebody can be asked in to try it", run(f"select public.game_join_room('{r_mod}')", ali)[1] == "", run(f"select public.game_join_room('{r_mod}')", ali))
check("in the list for the staff only", "trivia" in listed(mod) and "trivia" not in listed(ali))
check("off is off for the staff too", set_game(boss, "trivia", "off", "'Yenileniyor'")[0]["notes"] == {"game:trivia": "Yenileniyor"} and "game_closed" in room(boss, "trivia")[1] and "trivia" not in listed(boss))
check("their room is closed", status(r_mod) == "cancelled")
set_game(boss, "memory", "off")
check("a running match goes on", status(r_run) == "in_progress")
run(f"update public.game_rooms set status = 'completed' where id = '{r_run}'")
check("and ends", status(r_run) == "completed")
check("but there is no rematch", "game_closed" in run(f"select public.game_rematch('{r_run}')", bora)[1])
check("the other games are untouched", len(room(cem, "word_chain")[0]) == 36)
check("open again: the note goes, rooms can be made", set_game(boss, "trivia", "on")[0] and gate()["notes"] == {} and gate()["games"] == {"memory": "off"} and len(room(ali, "trivia")[0]) == 36)
check("an unknown game or state is refused", "not_found" in set_game(boss, "nope", "off")[1] and "invalid_input" in set_game(boss, "okey", "maybe")[1])
check("a table in the café is refused too", "game_closed" in run(f"insert into public.game_rooms (game_id, host_id, name, code, min_players, max_players) values ('memory', '{cem}', 'x', 'ABCDEF', 2, 4)")[1])

print("== all games")
set_feature(boss, "games", "false")
check("no room of any game, not for the staff either", "game_closed" in room(cem, "ludo")[1] and "game_closed" in room(boss, "ludo")[1] and listed(ali) == set())
check("waiting rooms are closed", run("select count(*) from public.game_rooms where status = 'waiting'")[0] == "0")
set_feature(boss, "games", "true")
check("everything as before, single switches kept", gate()["games"] == {"memory": "off"} and "ludo" in listed(ali) and "memory" not in listed(ali))

print("== the book")
log = js("select jsonb_agg(jsonb_build_object('a', action, 'k', resource_kind, 'r', resource_id, 'd', detail, 'who', actor_id) order by id) from public.admin_audit_log where action in ('feature_switch', 'game_switch')")[0]
check("every change is written down, with who, from and to", len(log) == 9 and all(x["who"] == boss for x in log) and log[0]["d"] == {"from": "on", "to": "off", "note": "Bakımda, yarın açılıyor"}, (len(log), log[0]))
check("a refused try is a security event", int(run("select count(*) from public.security_events where resource_id in ('admin_set_feature', 'admin_set_game')")[0]) >= 2)

print("== it fails open")
run("update public.app_config set value = '{\"games\": \"x\"}' where key = 'app_gate'")
check("an odd value closes nothing, and is put right by the next switch", len(room(cem, "sketch")[0]) == 36 and set_game(boss, "okey", "staff")[0]["games"] == {"okey": "staff"})
run("delete from public.app_config where key = 'app_gate'")
check("no row closes nothing, and the switches still work", gate() == {} and set_game(boss, "okey", "off")[0]["games"] == {"okey": "off"})

print("== rollback")
for i in (1, 2):
    e = apply(NAME + ".down.sql", "rollback")
    check(f"rollback run {i}", "ERROR" not in e, e)
check("games are open, the app reads the row", gate(boss) == {"disabled_features": []} and len(room(bora, "okey")[0]) == 36, gate(boss))
check("applies again", "ERROR" not in apply(NAME + ".sql"))
print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
