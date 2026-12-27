# Matches of two people, bond points and the new file kinds: migrations 20270213000000 and 20270214000000 (+ rollbacks) against a LOCAL throwaway Postgres 16 with every earlier migration applied first.
# Not for production. Users act through their own JWT claim; refusals must come from the DATABASE.
# Setup: createdb -h /tmp -p 5544 -U postgres -T template0 -E UTF8 --locale=C.UTF-8 tg && python3 local_together.py tg
import json, pathlib, subprocess, sys, uuid

ROOT = pathlib.Path(__file__).resolve().parent.parent
DB = sys.argv[1] if len(sys.argv) > 1 else "tg"
PG = ["psql", "-h", "/tmp", "-p", "5544", "-U", "postgres", "-d", DB, "-At", "-v", "ON_ERROR_STOP=0"]
FILES, NEW = "20270213000000_chat_file_kinds.sql", "20270214000000_together.sql"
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


for f in ("shim.sql", "shim_realtime.sql", "shim_chat.sql"):
    apply(f, "verification")
run("do $$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if; end $$;"
    "grant usage on schema public to service_role")
for m in sorted(p.name for p in (ROOT / "migrations").glob("*.sql")):
    if m < FILES:
        e = apply(m)
        assert "ERROR" not in e, (m, e)

U = {n: str(uuid.uuid4()) for n in ("ali", "bora", "cem", "dila")}
for n, i in U.items():
    run(f"insert into auth.users (id, email, raw_user_meta_data) values ('{i}', '{n}@t.local', '{{\"username\": \"{n}_x\", \"display_name\": \"{n.title()}\"}}')")
ali, bora, cem, dila = (U[n] for n in ("ali", "bora", "cem", "dila"))
run(f"insert into public.friendships (requester_id, addressee_id, status, responded_at) values ('{bora}','{ali}','accepted',now()), ('{cem}','{ali}','accepted',now())")


games = json.loads(run("select json_agg(id order by id) from public.games")[0])[:3]


def scalar(sql):
    return run(sql)[0]


def played(results, game=None, at="now()", left=()):
    """One finished match as _game_finish writes it: {user: (rank, outcome)}."""
    game = game or games[0]
    room, sid = str(uuid.uuid4()), str(uuid.uuid4())
    ids = ",".join(f"'{u}'" for u in results)
    code = "".join("ABCDEFGHJKLMNPQR"[int(c, 16)] for c in room[:6])
    rows = ",".join(f"('{sid}', '{u}', '{game}', '{room}', {100 - r}, {r}, '{o}', {at}, '{json.dumps({'left': u in left})}')" for u, (r, o) in results.items())
    e = run(f"insert into public.game_rooms (id, game_id, host_id, name, code, min_players, max_players) values ('{room}', '{game}', '{ali}', 'Oda', '{code}', 1, 4);"
            f"insert into public.game_sessions (id, room_id, game_id, status, players, completed_at) values ('{sid}', '{room}', '{game}', 'completed', array[{ids}]::uuid[], now());"
            f"insert into public.game_results (session_id, user_id, game_id, room_id, score, rank, outcome, created_at, metadata) values {rows}")[1]
    assert e == "", e
    return sid


W, L, D = (1, "win"), (2, "loss"), (1, "draw")
summary = lambda who, other: js(f"select public.together_summary('{other}')", who)
matches = lambda who, other, extra="": js(f"select public.together_matches('{other}'{extra})", who)
after = lambda who, sid: js(f"select public.together_after('{sid}')", who)[0]

print("== apply")
old = played({ali: W, bora: L}, at="now() - interval '40 days'")
for f in (FILES, NEW, FILES, NEW):
    e = apply(f)
    check(f"{f} applies", "ERROR" not in e, e)
for fn in ("together_summary(uuid)", "together_matches(uuid, integer, integer)", "together_after(uuid)", "_bond_matches(uuid, uuid)", "conversation_overview(uuid)"):
    check(f"{fn} is SECURITY DEFINER with an empty search_path", scalar(f"select prosecdef and proconfig = array['search_path=\"\"'] from pg_proc where oid = 'public.{fn}'::regprocedure") == "t")
    check(f"{fn} is closed to anon", scalar(f"select has_function_privilege('anon', 'public.{fn}', 'execute')") == "f")
check("the helper is closed to people", "permission denied" in run(f"select * from public._bond_matches('{ali}', '{bora}')", cem)[1])

print("== file kinds")
for kind, mime in (("audio", "audio/wav"), ("file", "text/csv"), ("file", "application/rtf"), ("file", "application/vnd.ms-powerpoint"), ("file", "application/vnd.openxmlformats-officedocument.presentationml.presentation"), ("file", "application/pdf"), ("image", "image/jpeg")):
    check(f"{mime} may be sent", scalar(f"select public._mime_ok('{kind}', '{mime}')") == "t")
for kind, mime in (("file", "text/html"), ("file", "image/svg+xml"), ("file", "application/x-msdownload"), ("file", "audio/wav")):
    check(f"{mime} as {kind} may not", scalar(f"select public._mime_ok('{kind}', '{mime}')") == "f")
for bucket, kind in (("chat-audio", "audio"), ("chat-files", "file")):
    check(f"{bucket} takes exactly what a message may carry", scalar(f"select bool_and(public._mime_ok('{kind}', x)) and count(*) = {6 if kind == 'audio' else 11} from storage.buckets, unnest(allowed_mime_types) x where id = '{bucket}'") == "t")

print("== points")
s = summary(ali, bora)[0]
check("a match from before the migration counts: 10 and 5 for a new game", (s["count"], s["points"], s["ahead_me"]) == (1, 15, 1), s)
a = played({ali: L, bora: W}, at="now() - interval '30 days'")
b = played({ali: W, bora: W, cem: L}, games[1], at="now() - interval '29 days'")
c = played({ali: D, bora: D}, at="now() - interval '28 days'")
gone = played({ali: W, bora: L}, games[2], at="now() - interval '27 days'", left=(bora,))
s, e = summary(ali, bora)
check("10 for a match, +5 for a win on the same side, +5 for a new game, nothing when somebody left", s and s["points"] == 15 + 10 + 20 + 10 + 0, (s, e))
check("who was ahead; a shared win and a draw are for nobody alone", (s["count"], s["ahead_me"], s["ahead_other"], s["together"], s["draws"]) == (5, 2, 1, 1, 1), s)
o = summary(bora, ali)[0]
check("the other side reads it the other way round, with the same points", (o["points"], o["ahead_me"], o["ahead_other"]) == (s["points"], 1, 2), o)
g = {x["game_id"]: x for x in s["games"]}
check("game by game", (g[games[0]]["count"], g[games[0]]["ahead_me"], g[games[0]]["ahead_other"], g[games[1]]["together"]) == (3, 1, 1, 1), g)
check("the most played game first", s["games"][0]["game_id"] == games[0])
first = played({ali: W, bora: L}, games[2], at="now() - interval '26 days'")
check("a game somebody left is still new the next time", after(ali, first)[0]["gained"] == 15, after(ali, first))

print("== a day")
before = summary(ali, bora)[0]["points"]
day = "((now() at time zone 'Europe/Istanbul')::date - 10)::timestamp at time zone 'Europe/Istanbul'"
sids = [played({ali: W, bora: L}, at=f"{day} + interval '{i} minutes'") for i in range(12)]
check("only the first ten matches of a day count", summary(ali, bora)[0]["points"] == before + 100, summary(ali, bora)[0])
check("the eleventh gives nothing, and says so", after(ali, sids[10])[0]["gained"] == 0 and after(ali, sids[9])[0]["gained"] == 10)
played({ali: W, bora: L}, at=f"{day} + interval '24 hours'")
check("after midnight in Istanbul it counts again", summary(ali, bora)[0]["points"] == before + 110)

print("== after a match")
m = played({ali: W, bora: L, cem: L, dila: L}, at="now() - interval '1 minute'")
r = after(ali, m)
check("one line per friend who played, strangers left out", {x["user"]["id"] for x in r} == {bora, cem}, r)
check("what it gave and where it brought us", next(x for x in r if x["user"]["id"] == bora)["points"] == summary(ali, bora)[0]["points"], r)
check("nothing about a match I was not in", after(dila, old) == [])

print("== matches")
l = matches(ali, bora)[0]
check("newest first, all of them", len(l) == summary(ali, bora)[0]["count"] and l[0]["session_id"] == m and [x["played_at"] for x in l] == sorted((x["played_at"] for x in l), reverse=True))
check("with both scores, who won, and everybody else in it", (l[0]["versus"], l[0]["score"], l[0]["their_score"], len(l[0]["opponents"])) == ("me", 99, 98, 3), l[0])
check("the points of the list are the points of the bond", sum(x["points"] for x in l) == summary(ali, bora)[0]["points"])
p1, p2 = matches(ali, bora, ", 4, 0")[0], matches(ali, bora, ", 4, 4")[0]
check("pages follow each other", [x["session_id"] for x in p1 + p2] == [x["session_id"] for x in l[:8]])

print("== who may see it")
d = summary(ali, dila)[0]
check("no points for somebody who is not a friend, the matches are there", d["points"] is None and d["count"] == 1 and matches(ali, dila)[0][0]["points"] is None, d)
check("two who never played: an empty page", summary(cem, bora)[0]["count"] == 2 and summary(bora, dila)[0]["count"] == 1)
check("myself is refused", "not_found" in summary(ali, ali)[1])
check("nobody is refused", "not_found" in summary(ali, str(uuid.uuid4()))[1])
check("signed out is refused", "permission denied" in js(f"select public.together_summary('{bora}')", role="anon")[1])
dm = run(f"select public.start_direct_conversation('{bora}')", ali)[0]
ov, s = js(f"select public.conversation_overview('{dm}')", ali)[0], summary(ali, bora)[0]
check("the info page of the chat says the same numbers", (ov["games"], ov["ahead_me"], ov["ahead_other"]) == (s["count"], s["ahead_me"], s["ahead_other"]), (ov, s))
run(f"select public.block_user('{bora}')", ali)
check("after a block neither sees anything", all("not_found" in x[1] for x in (summary(ali, bora), summary(bora, ali), matches(bora, ali))) and all(x["user"]["id"] != bora for x in after(ali, m)))

print("== speed")
big = str(uuid.uuid4())
run(f"insert into public.game_rooms (id, game_id, host_id, name, code, min_players, max_players) values ('{big}', '{games[0]}', '{ali}', 'Oda', 'ZZZZZZ', 1, 4);"
    f"insert into public.game_sessions (id, room_id, game_id, status, players, completed_at) select gen_random_uuid(), '{big}', '{games[0]}', 'completed', array['{ali}','{cem}']::uuid[], now() from generate_series(1, 5000);"
    f"insert into public.game_results (session_id, user_id, game_id, room_id, rank, outcome, created_at) select s.id, u, s.game_id, s.room_id, 1, 'draw', now() - random() * interval '700 days' from public.game_sessions s, unnest(array['{ali}','{cem}']::uuid[]) u where s.room_id = '{big}'; analyze public.game_results")
t = run(f"do $$ declare t timestamptz := clock_timestamp(); begin perform count(*) from public._bond_matches('{ali}', '{cem}'); raise notice 'ms=%', round(extract(epoch from clock_timestamp() - t) * 1000); end $$")[1]
check(f"5000 shared matches are counted in under 300 ms ({t.split('ms=')[-1]})", int(t.split("ms=")[-1]) < 300, t)

print("== rollback")
n = scalar("select count(*) from public.game_results")
for f in (NEW, FILES):
    e = apply(f.replace(".sql", ".down.sql"), "rollback")
    check(f"{f} rolls back", "ERROR" not in e, e)
check("every result is still there, the functions are gone", scalar("select count(*) from public.game_results") == n and scalar("select count(*) from pg_proc where proname in ('together_summary', 'together_matches', 'together_after', '_bond_matches', '_game_versus')") == "0")
check("the info page still answers", js(f"select public.conversation_overview('{dm}')", ali)[0] is not None and scalar("select public._mime_ok('file', 'text/csv')") == "f")
for f in (FILES, NEW):
    check(f"{f} applies again", "ERROR" not in apply(f))

print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
