# Shared content, overview and chat look: migration 20270127000000_chat_together.sql (+ rollback) against a LOCAL throwaway Postgres 16 with every earlier migration applied first.
# Not for production. Users act through their own JWT claim; refusals must come from the DATABASE.
# Setup: createdb -h /tmp -p 5544 -U postgres -T template0 -E UTF8 --locale=C.UTF-8 ct && python3 local_chat_together.py ct
import json, pathlib, subprocess, sys, uuid

ROOT = pathlib.Path(__file__).resolve().parent.parent
DB = sys.argv[1] if len(sys.argv) > 1 else "ct"
PG = ["psql", "-h", "/tmp", "-p", "5544", "-U", "postgres", "-d", DB, "-At", "-v", "ON_ERROR_STOP=0"]
NEW, DOWN = "20270127000000_chat_together.sql", "20270127000000_chat_together.down.sql"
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
    if m < NEW:
        e = apply(m)
        assert "ERROR" not in e, (m, e)

U = {n: str(uuid.uuid4()) for n in ("ali", "bora", "cem", "dila")}
for n, i in U.items():
    run(f"insert into auth.users (id, email, raw_user_meta_data) values ('{i}', '{n}@t.local', '{{\"username\": \"{n}_x\", \"display_name\": \"{n.title()}\"}}')")
ali, bora, cem, dila = (U[n] for n in ("ali", "bora", "cem", "dila"))
run(f"insert into public.friendships (requester_id, addressee_id, status, responded_at) values ('{bora}','{ali}','accepted',now()), ('{cem}','{ali}','accepted',now())")


def start(a, b):
    return run(f"select public.start_direct_conversation('{b}')", a)[0]


def say(who, cid, text, mentions=""):
    arr = "array[" + ",".join(f"'{m}'::uuid" for m in mentions) + "]" if mentions else "'{}'::uuid[]"
    return js(f"select public.send_message('{cid}', 'text', '{text}', null, null, '[]'::jsonb, {arr})", who)


def put(cid, who, kind, content=None):
    """A message written straight into the table: files need the storage API, which this Postgres does not have."""
    c = "null" if content is None else f"'{content}'"
    e = run(f"insert into public.messages (conversation_id, sender_id, type, content) values ('{cid}', '{who}', '{kind}', {c})")[1]
    assert e == "", e
    return int(run("select max(seq) from public.messages")[0])


def scalar(sql):
    return run(sql)[0]


def shared(who, cid, kind, extra=""):
    return js(f"select public.list_shared('{cid}', '{kind}'{extra})", who)


dm = start(bora, ali)
other = start(cem, ali)
say(bora, dm, "selam")

print("== apply")
for n in ("applies on top of every earlier migration", "applies a second time"):
    e = apply(NEW)
    check(n, "ERROR" not in e, e)
for fn in ("set_chat_look(uuid, text)", "list_shared(uuid, text, bigint, integer)", "conversation_overview(uuid)"):
    check(f"{fn} is SECURITY DEFINER with an empty search_path", scalar(f"select prosecdef and proconfig = array['search_path=\"\"'] from pg_proc where oid = 'public.{fn}'::regprocedure") == "t")
    check(f"{fn} is closed to anon", scalar(f"select has_function_privilege('anon', 'public.{fn}', 'execute')") == "f")

print("== look")
check("no look at first", js(f"select public.get_conversation('{dm}')", ali)[0]["state"].get("look") is None)
e = run(f"select public.set_chat_look('{dm}', 'ocean.games')", ali)[1]
check("I give the chat a look", e == "", e)
check("and see it with the conversation", js(f"select public.get_conversation('{dm}')", ali)[0]["state"]["look"] == "ocean.games")
check("the other person does not", (js(f"select public.get_conversation('{dm}')", bora)[0]["state"] or {}).get("look") is None)
check("nor through the table", run(f"select count(*) from public.conversation_user_state where look is not null", bora)[0] == "0")
check("nobody can write the table directly", "permission denied" in run(f"update public.conversation_user_state set look = 'a.b'", ali)[1])
check("muting keeps the look", run(f"select public.set_conversation_state('{dm}', true)", ali)[1] == "" and js(f"select public.get_conversation('{dm}')", ali)[0]["state"]["look"] == "ocean.games")
for bad in ("ocean", "Ocean.games", "ocean.games;x", "a" * 17 + ".b", ""):
    check(f"refuses the look '{bad[:20]}'", "invalid_input" in run(f"select public.set_chat_look('{dm}', '{bad}')", ali)[1])
check("an outsider cannot set one", "not_member" in run(f"select public.set_chat_look('{dm}', 'ocean.games')", cem)[1])
check("null goes back to the default", run(f"select public.set_chat_look('{dm}', null)", ali)[1] == "" and js(f"select public.get_conversation('{dm}')", ali)[0]["state"]["look"] is None)

print("== shared content")
for kind in ("media", "links", "files"):
    check(f"{kind}: empty at first", shared(ali, dm, kind)[0] == [])
say(ali, dm, "bak https://example.com/a guzel")
say(bora, dm, "HTTP://EXAMPLE.COM da var")
say(bora, dm, "http degil, httpster.net")
seqs = [put(dm, ali if i % 2 else bora, "video" if i == 3 else "image") for i in range(5)]
put(dm, ali, "file")
put(dm, bora, "audio")
gone = put(dm, bora, "image")
run(f"update public.messages set deleted_at = now() where seq = {gone}")
put(other, cem, "image")
say(cem, other, "https://secret.example")
links = shared(ali, dm, "links")[0]
check("links: the messages with an address, newest first", [m["content"] for m in links] == ["HTTP://EXAMPLE.COM da var", "bak https://example.com/a guzel"], links)
media = shared(ali, dm, "media")[0]
check("media: photos and videos of this chat, newest first, without deleted ones", [m["seq"] for m in media] == seqs[::-1], media)
check("both people see the same", [m["seq"] for m in shared(bora, dm, "media")[0]] == seqs[::-1])
check("files: files and voice messages", [m["type"] for m in shared(ali, dm, "files")[0]] == ["audio", "file"])
page = shared(ali, dm, "media", ", null, 2")[0]
check("pages: the first two", [m["seq"] for m in page] == seqs[:2:-1])
check("pages: the next two", [m["seq"] for m in shared(ali, dm, "media", f", {page[-1]['seq']}, 2")[0]] == seqs[2:0:-1])
check("an unknown kind is refused", "invalid_input" in shared(ali, dm, "all")[1])
check("an outsider is refused", "not_member" in shared(cem, dm, "media")[1])
check("signed out is refused", "permission denied" in js(f"select public.list_shared('{dm}', 'media')", role="anon")[1])

print("== overview")
o = js(f"select public.conversation_overview('{dm}')", ali)[0]
check("counts messages, media and files", (o["messages"], o["media"], o["files"]) == (11, 5, 2), o)
check("says since when we are friends", o["friends_since"] is not None and o["first_at"] is not None, o)
check("no games yet", (o["games"], o["ahead_me"], o["ahead_other"]) == (0, 0, 0), o)
game = scalar("select id from public.games order by id limit 1")


def played(ranks):
    room = str(uuid.uuid4())
    ids = ",".join(f"'{u}'" for u in ranks)
    e = run(f"insert into public.game_rooms (id, game_id, host_id, name, code, min_players, max_players) values ('{room}', '{game}', '{ali}', 'Oda', translate('{room[:6]}', '0123456789abcdef', 'ABCDEFGHJKLMNPQR'), 1, 4)")[1]
    assert e == "", e
    sid = str(uuid.uuid4())
    e = run(f"insert into public.game_sessions (id, room_id, game_id, status, players, completed_at) values ('{sid}', '{room}', '{game}', 'completed', array[{ids}]::uuid[], now())")[1]
    assert e == "", e
    for u, r in ranks.items():
        e = run(f"insert into public.game_results (session_id, user_id, game_id, room_id, rank, outcome) values ('{sid}', '{u}', '{game}', '{room}', {r}, '{'win' if r == 1 else 'loss'}')")[1]
        assert e == "", e


played({ali: 1, bora: 2})
played({ali: 2, bora: 1, cem: 3})
played({ali: 1, bora: 3, cem: 2})
played({ali: 1, bora: 1})
played({ali: 1, cem: 2})
o = js(f"select public.conversation_overview('{dm}')", ali)[0]
check("games both finished, who was ahead, a draw counts for nobody", (o["games"], o["ahead_me"], o["ahead_other"]) == (4, 2, 1), o)
o = js(f"select public.conversation_overview('{dm}')", bora)[0]
check("the other side reads it the other way round", (o["games"], o["ahead_me"], o["ahead_other"]) == (4, 1, 2), o)
check("an outsider is refused", "not_member" in js(f"select public.conversation_overview('{dm}')", dila)[1])
grp = run(f"select public.create_group('Ekip', null, array['{bora}','{cem}']::uuid[])", ali)[0]
g, e = js(f"select public.conversation_overview('{grp}')", ali)
check("a group has numbers but no games of two", g is not None and "games" not in g and "friends_since" not in g, (g, e))
run(f"select public.block_user('{bora}')", ali)
o = js(f"select public.conversation_overview('{dm}')", ali)[0]
check("after a block the games and the friendship are gone", o is not None and "games" not in o and "friends_since" not in o, o)

print("== rollback")
run(f"select public.set_chat_look('{dm}', 'ocean.games')", ali)
before = scalar("select count(*) from public.messages")
e = apply(DOWN, "rollback")
check("rolls back", "ERROR" not in e, e)
check("the look is gone, every message is still there", scalar("select count(*) from information_schema.columns where table_name = 'conversation_user_state' and column_name = 'look'") == "0" and scalar("select count(*) from public.messages") == before)
e = apply(NEW)
check("applies again", "ERROR" not in e, e)

print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
