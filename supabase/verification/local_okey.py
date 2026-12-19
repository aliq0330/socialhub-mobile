# Okey: migration 20261221000000_okey.sql (+ rollback) against a LOCAL throwaway Postgres. Not for production.
# Every "cannot" below must be refused by the DATABASE (grants, RLS, function checks), not by the client.
# Setup: createdb -h /tmp -p 5544 -U postgres ok && python3 local_okey.py ok
import json, pathlib, subprocess, sys, uuid

ROOT = pathlib.Path(__file__).resolve().parent.parent
DB = sys.argv[1] if len(sys.argv) > 1 else "ok"
PG = ["psql", "-h", "/tmp", "-p", "5544", "-U", "postgres", "-d", DB, "-At", "-v", "ON_ERROR_STOP=0"]
passed = failed = 0
MIGS = ("20260101000000_create_profiles.sql", "20260210000000_phase2_auth_profiles.sql", "20260301000000_phase3_avatar_social.sql")
OKEY = "20261221000000_okey.sql"
MULT8 = "20261222000000_okey_multiplier_up_to_8.sql"


def run(sql, user=None, role="authenticated", file=None):
    pre = ""
    if user:
        pre = f"set role {role}; select set_config('request.jwt.claim.sub','{user}',false);"
    elif role:
        pre = f"set role {role};"
    args = PG + (["-f", str(file)] if file else ["-c", pre + sql])
    p = subprocess.run(args, capture_output=True, text=True)
    out = [l for l in p.stdout.split("\n") if l != ""]
    if not file:
        out = out[(2 if user else (1 if role else 0)):]
    return out, p.stderr.strip()


def val(sql, user=None, role="authenticated"):
    out, err = run(sql, user, role)
    return (out[-1] if out else ""), err


def check(name, ok, detail=""):
    global passed, failed
    if ok:
        passed += 1
    else:
        failed += 1
        print(f"FAIL: {name} {detail}")


def refused(sql, user=None, role="authenticated"):
    v, err = val(sql, user, role)
    return ("permission denied" in err) or ("row-level security" in err) or ("violates" in err) or ("does not exist" in err) or ("bad payload" in err) or ("check constraint" in err), (v, err[:120])


def reset():
    subprocess.run(["psql", "-h", "/tmp", "-p", "5544", "-U", "postgres", "-d", DB, "-q", "-c", "drop schema if exists public cascade; drop schema if exists auth cascade; drop schema if exists storage cascade; create schema public;"], capture_output=True)
    subprocess.run(["psql", "-h", "/tmp", "-p", "5544", "-U", "postgres", "-d", DB, "-q", "-c", "do $$ begin if not exists (select 1 from pg_roles where rolname='service_role') then create role service_role nologin bypassrls; end if; if not exists (select 1 from pg_roles where rolname='anon') then create role anon nologin; end if; if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if; end $$;"], capture_output=True)
    sh = ROOT / "verification" / "shim.sql"
    txt = sh.read_text().replace("create role anon nologin; create role authenticated nologin;", "")
    tmp = pathlib.Path("/tmp/okey_shim.sql"); tmp.write_text(txt)
    run("", role=None, file=tmp)
    run("grant all on schema public to service_role; grant usage on schema auth to service_role;", role=None)
    for m in MIGS:
        run("", role=None, file=ROOT / "migrations" / m)
    run("grant usage on schema public to anon, authenticated, service_role; grant all on all tables in schema public to service_role; grant execute on all functions in schema public to service_role;", role=None)


reset()
alice, bob, carol, dave, eve = (str(uuid.uuid4()) for _ in range(5))
for u, n in ((alice, "alice"), (bob, "bob"), (carol, "carol"), (dave, "dave"), (eve, "eve")):
    run(f"insert into auth.users (id, email) values ('{u}', '{n}@example.test') on conflict do nothing;", role=None)

# ---- apply twice (idempotent)
out, err = run("", role=None, file=ROOT / "migrations" / OKEY)
check("migration applies", "ERROR" not in err, err[:200])
out, err = run("", role=None, file=ROOT / "migrations" / OKEY)
check("migration applies a second time", "ERROR" not in err, err[:200])
run("grant all on all tables in schema public to service_role; grant execute on all functions in schema public to service_role;", role=None)
out, err = run("", role=None, file=ROOT / "migrations" / MULT8)
check("multiplier migration applies", "ERROR" not in err, err[:200])
out, err = run("", role=None, file=ROOT / "migrations" / MULT8)
check("multiplier migration applies a second time", "ERROR" not in err, err[:200])

TABLES = ["okey_games", "okey_game_players", "okey_game_history", "okey_game_events", "okey_room_snapshots", "okey_player_stats"]
for t in TABLES:
    v, _ = val(f"select relrowsecurity from pg_class where oid = 'public.{t}'::regclass", role=None)
    check(f"RLS on {t}", v == "t", v)
for fn in ("okey_record_game(jsonb)", "okey_in_game(uuid)", "okey_user_summary(uuid)"):
    v, _ = val(f'''select prosecdef and 'search_path=""' = any(proconfig) from pg_proc where oid = 'public.{fn}'::regprocedure''', role=None)
    check(f"{fn} is SECURITY DEFINER with an empty search_path", v == "t", v)

gid, gid2, gid3 = (str(uuid.uuid4()) for _ in range(3))


def payload(gid, users, team=False, complete=True, bots=(), mode="classic", fold=False, scores=(6, -2, -2, -2), winners=(0,), hands=None):
    seats = []
    for i in range(4):
        if i in bots:
            seats.append({"seat": i, "userId": None, "name": f"Bot{i}", "isBot": True, "botLevel": "hard", "tookOver": False})
        else:
            seats.append({"seat": i, "userId": users[i], "name": f"P{i}", "isBot": False, "botLevel": None, "tookOver": i == 3})
    key = f"{mode}:{'team' if team else 'solo'}:{'fold' if fold else 'nofold'}:nohelp"
    hands = hands or [{"handNo": 1, "finisher": 0, "kind": "normal", "multiplier": 1, "deltas": list(scores)}]
    return {"id": gid, "settings": {"game": {"mode": mode, "team": team, "fold": fold, "assisted": False, "hands": 1}, "botFill": "hard" if bots else None},
            "comboKey": key, "startedAt": 1_700_000_000_000, "endedAt": 1_700_000_600_000, "complete": complete, "seats": seats,
            "scores": list(scores), "winners": list(winners), "hands": hands}


def record(p, role="service_role"):
    return val(f"select public.okey_record_game('{json.dumps(p)}'::jsonb)", role=role)


# ---- clients cannot write
for who in (alice, None):
    ok, d = refused(f"select public.okey_record_game('{json.dumps(payload(gid, [alice, bob, carol, dave]))}'::jsonb)", who, "authenticated" if who else "anon")
    check(f"{'authenticated' if who else 'anon'} cannot call okey_record_game", ok, d)
ok, d = refused(f"insert into public.okey_games (id, mode, team, fold, assisted, hands, combo_key, with_bots, complete, scores, started_at, ended_at) values ('{gid}','classic',false,false,false,1,'classic:solo:nofold:nohelp',false,true,'{{0,0,0,0}}',now(),now())", alice)
check("a client cannot insert a game", ok, d)
ok, d = refused(f"insert into public.okey_player_stats (user_id, combo_key, with_bots, games, wins) values ('{alice}','classic:solo:nofold:nohelp',false,99,99)", alice)
check("a client cannot write statistics", ok, d)
ok, d = refused("select * from public.okey_room_snapshots", alice)
check("a client cannot read room snapshots (they hold hands)", ok, d)
ok, d = refused("select * from public.okey_game_events", alice)
check("a client cannot read the move log", ok, d)
ok, d = refused("select * from public.okey_room_snapshots", None, "anon")
check("anon cannot read room snapshots", ok, d)

# ---- the server records a game with 4 people (solo, classic)
v, err = record(payload(gid, [alice, bob, carol, dave]))
check("service records a game", v == gid, err[:150])
v, _ = val("select count(*) from public.okey_game_players where game_id = '%s'" % gid, role=None)
check("4 seats stored", v == "4", v)
v, _ = val("select count(*) from public.okey_game_history where game_id = '%s'" % gid, role=None)
check("hand history stored", v == "1", v)
v, _ = val("select games || '/' || wins || '/' || hands_played || '/' || hands_won || '/' || score_total from public.okey_player_stats where user_id = '%s'" % alice, role=None)
check("winner stats", v == "1/1/1/1/6", v)
v, _ = val("select games || '/' || wins || '/' || hands_won || '/' || score_total from public.okey_player_stats where user_id = '%s'" % bob, role=None)
check("loser stats", v == "1/0/0/-2", v)
v, _ = record(payload(gid, [alice, bob, carol, dave]))
v2, _ = val("select games from public.okey_player_stats where user_id = '%s'" % alice, role=None)
check("recording the same game again changes nothing (idempotent)", v2 == "1", v2)

# ---- a table with a bot: bots get no stats, separate counter for 'with bots'
v, err = record(payload(gid2, [alice, bob, None, None], bots=(2, 3), scores=(-2, 6, -2, -2), winners=(1,)))
v, _ = val("select count(*) from public.okey_player_stats where with_bots", role=None)
check("stats of games with bots are kept apart", v == "2", v)
v, _ = val("select count(*) from public.okey_player_stats where user_id is null", role=None)
check("bots have no statistics", v == "0", v)
v, _ = val("select count(*) from public.okey_game_players where game_id='%s' and is_bot and user_id is null" % gid2, role=None)
check("bot seats stored without a user", v == "2", v)

# ---- abandoned game: stored, no statistics
before, _ = val("select coalesce(sum(games),0) from public.okey_player_stats", role=None)
record(payload(gid3, [carol, dave, eve, alice], complete=False, winners=()))
after, _ = val("select coalesce(sum(games),0) from public.okey_player_stats", role=None)
check("an unfinished game does not count in statistics", before == after, f"{before} {after}")

# ---- team game: partners share the hand win
gt = str(uuid.uuid4())
record(payload(gt, [alice, bob, carol, dave], team=True, scores=(2, -2, 2, -2), winners=(0, 2),
               hands=[{"handNo": 1, "finisher": 0, "kind": "normal", "multiplier": 1, "deltas": [2, -2, 2, -2]}]))
v, _ = val("select hands_won from public.okey_player_stats where user_id='%s' and combo_key='classic:team:nofold:nohelp'" % carol, role=None)
check("team: the partner of the finisher also won the hand", v == "1", v)
v, _ = val("select hands_won from public.okey_player_stats where user_id='%s' and combo_key='classic:team:nofold:nohelp'" % bob, role=None)
check("team: an opponent did not", v == "0", v)

# ---- constraints
ok, d = refused(f"select public.okey_record_game('{json.dumps(payload(str(uuid.uuid4()), [alice, bob, carol, dave], mode='classic', fold=True))}'::jsonb)", None, "service_role")
check("classic with folding is refused by the database", ok, d)
ok, d = refused("select public.okey_record_game('{}'::jsonb)", None, "service_role")
check("an empty payload is refused", ok, d)

# ---- reading
v, _ = val("select count(*) from public.okey_games", alice)
check("a participant sees their games", v == "4", v)
v, _ = val("select count(*) from public.okey_game_players", alice)
check("a participant sees every seat of those games", int(v or 0) >= 12, v)
v, _ = val("select count(*) from public.okey_games", eve)
check("someone who only sat in the unfinished game sees just that one", v == "1", v)
v, _ = val("select count(*) from public.okey_games", "00000000-0000-0000-0000-000000000009")
check("an outsider sees no games", v == "0", v)
ok, d = refused("select count(*) from public.okey_games", None, "anon")
check("anon is refused", ok, d)
v, _ = val("select count(*) from public.okey_player_stats", alice)
check("a user sees only their own statistics rows", v == "3", v)
v, _ = val("select count(*) from public.okey_my_stats()", bob)
check("okey_my_stats returns only mine", int(v) >= 2, v)
h, _ = val("select jsonb_array_length(public.okey_my_history(10, null))", alice)
check("history lists my games", h == "4", h)
h, _ = val("select (public.okey_my_history(10, null)::jsonb -> 0 -> 'players' -> 0 ->> 'name')", alice)
check("history carries the players' table names", h in ("P0", "Bot0", "P2"), h)
h, _ = val("select jsonb_array_length(public.okey_my_history(10, null))", "00000000-0000-0000-0000-000000000009")
check("an outsider's history is empty", h == "0", h)
v, _ = val(f"select games || '/' || wins from public.okey_user_summary('{alice}')", bob)
check("another user's public summary", v == "3/2", v)
run(f"insert into public.user_blocks (blocker_id, blocked_id) values ('{alice}', '{bob}')", role=None)
v, _ = val(f"select games from public.okey_user_summary('{alice}')", bob)
check("a block hides the summary both ways", v == "" or v == "0", v)
ok, d = refused(f"select * from public.okey_user_summary('{alice}')", None, "anon")
check("anon cannot read summaries", ok, d)

# ---- 101 hands multiplied by x8 (okey throw x2, pairs x2, elden x2) are stored; x9 is still refused
g8 = str(uuid.uuid4())
h8 = [{"handNo": 1, "finisher": 0, "kind": "okey_pairs", "multiplier": 8, "elden": True, "deltas": [-808, 24, 1616, 1616]}]
o8, e8 = record(payload(g8, [alice, bob, carol, dave], mode="e101", scores=(-808, 24, 1616, 1616), hands=h8))
v, _ = val(f"select multiplier from public.okey_game_history where game_id = '{g8}'", role=None)
check("a hand with multiplier 8 is recorded", v == "8", f"{v} {e8[:160]}")
bad = [{"handNo": 1, "finisher": 0, "kind": "normal", "multiplier": 9, "deltas": [0, 0, 0, 0]}]
g9 = str(uuid.uuid4())
before9, _ = val("select count(*) from public.okey_games", role=None)
record(payload(g9, [alice, bob, carol, dave], mode="e101", scores=(0, 0, 0, 0), hands=bad))
after9, _ = val("select count(*) from public.okey_games", role=None)
check("a hand with multiplier 9 is refused (nothing stored)", before9 == after9, f"{before9} {after9}")

# ---- rollback and re-apply
out, err = run("", role=None, file=ROOT / "rollback" / "20261222000000_okey_multiplier_up_to_8.down.sql")
check("multiplier rollback runs", "ERROR" not in err, err[:200])
v, _ = val("select multiplier from public.okey_game_history where game_id = '%s'" % g8, role=None)
check("multiplier rollback caps stored x8 hands at 4", v == "4", v)
out, err = run("", role=None, file=ROOT / "migrations" / MULT8)
check("multiplier migration re-applies after its rollback", "ERROR" not in err, err[:200])
out, err = run("", role=None, file=ROOT / "rollback" / "20261222000000_okey_multiplier_up_to_8.down.sql")
out, err = run("", role=None, file=ROOT / "rollback" / "20261221000000_okey.down.sql")
check("rollback runs", "ERROR" not in err, err[:200])
v, _ = val("select count(*) from pg_tables where schemaname='public' and tablename like 'okey_%'", role=None)
check("rollback removes every Okey table", v == "0", v)
v, _ = val("select count(*) from public.profiles", role=None)
check("rollback leaves other tables alone", v != "", v)
out, err = run("", role=None, file=ROOT / "migrations" / OKEY)
check("re-apply after rollback", "ERROR" not in err, err[:200])
out, err = run("", role=None, file=ROOT / "migrations" / MULT8)
check("multiplier migration re-applies on top", "ERROR" not in err, err[:200])

print(f"okey migration: {passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
