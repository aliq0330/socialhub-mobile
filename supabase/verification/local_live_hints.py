# Live hints through the relay: migration 20270201000000_live_hints.sql (+ rollback) against a LOCAL throwaway Postgres 16 with every earlier
# migration applied first. Not for production. pg_net is a stand-in here (shim_net.sql) that records the requests.
# Setup: createdb -h /tmp -p 5544 -U postgres -T template0 -E UTF8 --locale=C.UTF-8 lh && python3 local_live_hints.py lh
import json, pathlib, subprocess, sys, uuid

ROOT = pathlib.Path(__file__).resolve().parent.parent
DB = sys.argv[1] if len(sys.argv) > 1 else "lh"
PG = ["psql", "-h", "/tmp", "-p", "5544", "-U", "postgres", "-d", DB, "-At", "-v", "ON_ERROR_STOP=0"]
NEW, DOWN = "20270201000000_live_hints.sql", "20270201000000_live_hints.down.sql"
SECRET = "s" * 40
passed = failed = 0


def run(sql, user=None, file=None, role=None):
    pre = ""
    if user:
        pre = f"set role authenticated; select set_config('request.jwt.claim.sub','{user}',false);"
    elif role:
        pre = f"set role {role}; select set_config('request.jwt.claim.sub','',false);"
    # one -c per statement would commit each of them; a single -c is one transaction, like one request of the app
    p = subprocess.run(PG + (["-f", str(file)] if file else ["-c", pre + sql]), capture_output=True, text=True)
    out = [l for l in p.stdout.split("\n") if l != ""]
    if pre:
        out = out[2:] if len(out) > 1 and out[0] == "SET" else out[1:]
    return (out[-1] if out else ""), p.stderr.strip()


def js(sql, user=None):
    v, err = run(sql, user)
    try:
        return json.loads(v), err
    except json.JSONDecodeError:
        return None, err or v


def check(name, cond, info=""):
    global passed, failed
    passed, failed = passed + bool(cond), failed + (not cond)
    print("  PASS" if cond else "  FAIL", name, "" if cond else str(info)[:600])


def apply(f, folder="migrations"):
    return run("", file=ROOT / folder / f)[1]


def posts():
    """The requests since the last look, each as the list of its hints."""
    v, _ = js("select coalesce(jsonb_agg(jsonb_build_object('url', url, 'headers', headers, 'body', body) order by id), '[]') from net.sent")
    run("truncate net.sent; truncate realtime.sent")
    return v


count = lambda sql: int(run(f"select count(*) from {sql}")[0])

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
say = lambda who, cid, text: js(f"select public.send_message('{cid}', 'text', '{text}', null, null, '[]'::jsonb, '{{}}'::uuid[])", who)

print("== apply")
for n in ("applies on top of every earlier migration (without pg_net)", "applies a second time"):
    e = apply(NEW)
    check(n, "ERROR" not in e, e)
for t in ("live_link", "live_outbox"):
    for r in ("anon", "authenticated"):
        check(f"{r} may not read {t}", "permission denied" in run(f"select * from public.{t}", role=r)[1])
for fn in ("_live_test()", "_live('chat:x','message_created','{}'::jsonb)", "_emit('chat:x','message_created','{}'::jsonb)"):
    check(f"a player may not call {fn.split('(')[0]}", "permission denied" in run(f"select public.{fn}", ali)[1])

print("== before the link is set up")
dm = run(f"select public.start_direct_conversation('{ali}')", bora)[0]
m, e = say(bora, dm, "bir")
check("a message is saved", m and m["content"] == "bir", (m, e))
check("nothing is collected", count("public.live_outbox") == 0)
check("Supabase Realtime gets the hints as before", count(f"realtime.sent where topic = 'chat:{dm}' and event = 'message_created'") == 1)

print("== the link without pg_net")
run(f"insert into public.live_link (url, secret, enabled) values ('https://relay.example/push', '{SECRET}', true)")
m, e = say(bora, dm, "iki")
check("a message is saved although nothing can be sent", m and m["content"] == "iki" and "ERROR" not in e, (m, e))
check("and nothing is left behind", count("public.live_outbox") == 0)

print("== one request per transaction")
apply("shim_net.sql", "verification")
posts()
m, e = say(bora, dm, "üç")
rt = count("realtime.sent")
p = posts()
check("one request", len(p) == 1, p)
body = p[0]["body"] if p else []
check("to the relay, with the secret", p and p[0]["url"] == "https://relay.example/push" and p[0]["headers"]["Authorization"] == f"Bearer {SECRET}", p)
check("the whole message goes to the conversation", any(h["t"] == f"chat:{dm}" and h["e"] == "message_created" and h["p"]["content"] == "üç" and h["p"]["id"] == m["id"] for h in body), body)
check("both people hear it in their inbox", {h["t"] for h in body if h["e"] == "conversation_updated"} == {f"inbox:{ali}", f"inbox:{bora}"}, body)
check("Supabase Realtime got the same hints", rt == len(body), (rt, len(body)))
check("nothing is left behind", count("public.live_outbox") == 0)
gid = run(f"select public.create_group('Grup', null, array['{ali}']::uuid[])", bora)[0]
posts()
say(bora, gid, "bir")
say(ali, gid, "iki")
check("two messages, two requests", len(posts()) == 2)
run(f"begin; select public._live('chat:{dm}', 'a', '{{}}'); select public._live('chat:{dm}', 'b', '{{}}'); rollback")
check("a transaction that is taken back says nothing", posts() == [] and count("public.live_outbox") == 0)
run("select public._live_test()")
p = posts()
check("the deploy's test is an empty list with the secret", len(p) == 1 and p[0]["body"] == [] and p[0]["headers"]["Authorization"] == f"Bearer {SECRET}", p)
run(f"select public._live('chat:{dm}', 'n' || i, jsonb_build_object('i', i)) from generate_series(1, 450) i")
p = posts()
check("many hints go in parts, all of them, in order", [len(x["body"]) for x in p] == [200, 200, 50] and [h["p"]["i"] for x in p for h in x["body"]] == list(range(1, 451)), [len(x["body"]) for x in p])

print("== a group's reactions, receipts and leaving")
m, _ = say(bora, gid, "üç")
posts()
run(f"select public.toggle_reaction('{m['id']}', '❤️')", ali)
check("a reaction", any(h["e"] == "reaction" and h["t"] == f"chat:{gid}" for x in posts() for h in x["body"]))
run(f"select public.mark_read('{gid}', 99)", ali)
check("a receipt", any(h["e"] == "receipt" for x in posts() for h in x["body"]))
_, e = run(f"select public.leave_group('{gid}')", ali)
p = [h for x in posts() for h in x["body"]]
check("leaving names who left", any(h["e"] == "membership" and h["p"].get("user_id") == ali and h["p"].get("removed") is True for h in p), (p, e))

print("== games")
room, e = js("select public.game_create_room('trivia', 'Oda')", ali)
p = [h for x in posts() for h in x["body"]]
rid = run("select id from public.game_rooms order by created_at desc limit 1")[0]
run(f"select public._game_emit('{rid}', 'state')")
p = [h for x in posts() for h in x["body"]]
check("a game says only that it changed", len(p) == 1 and p[0]["t"] == f"game:{rid}" and p[0]["e"] == "changed" and set(p[0]["p"]) == {"room_id", "kind", "at"}, (p, e))

print("== the chat of a venue")
v, e = js("select public.create_room('cafe', 'Kafe', 10, 'public')", ali)
rid = run("select id from public.virtual_rooms order by created_at desc limit 1")[0]
for u in (bora, cem):
    run(f"select public.join_room('{rid}')", u)
run(f"insert into public.user_blocks (blocker_id, blocked_id) values ('{cem}', '{ali}')")
posts()
m, e = js(f"select to_jsonb(public.post_message('{rid}', 'merhaba'))", ali)
p = [h for x in posts() for h in x["body"]]
check("a venue message goes to the room's chat", len(p) == 1 and p[0]["t"] == f"room:{rid}:chat" and p[0]["e"] == "message" and p[0]["p"]["body"] == "merhaba" and p[0]["p"]["user_id"] == ali, (p, e))
check("the person who blocked the writer is left out", p and p[0].get("x") == [cem], p)
check("the row a phone reads has the same fields", m and p and {"id", "room_id", "user_id", "body", "created_at"} == set(p[0]["p"]) and m["id"] == p[0]["p"]["id"], (m, p))
js(f"select to_jsonb(public.post_message('{rid}', 'selam'))", bora)
p = [h for x in posts() for h in x["body"]]
check("nobody is left out without a block", p and "x" not in p[0], p)
run(f"select public.delete_message({m['id']})", ali)
p = [h for x in posts() for h in x["body"]]
check("a removed message is told at once", [(h["e"], h["p"]) for h in p] == [("removed", {"id": m["id"]})], p)
check("venue chat is not sent to Supabase Realtime twice", count("realtime.sent") == 0)

print("== switches")
run("update public.live_link set supabase = false")
say(bora, dm, "dört")
check("Supabase can be switched off later", count("realtime.sent") == 0 and len(posts()) == 1)
run("update public.live_link set supabase = true, enabled = false")
say(bora, dm, "beş")
check("the relay can be switched off without a new app", count("realtime.sent") > 0 and posts() == [])
run("update public.live_link set enabled = true")
run("create or replace function realtime.send(payload jsonb, event text, topic text, private boolean default true) returns void language plpgsql as $$ begin raise exception 'down'; end $$")
m, e = say(bora, dm, "altı")
check("Supabase Realtime being down stops neither the message nor the relay", m and len(posts()) == 1, (m, e))

print("== rollback")
e = apply(DOWN, "rollback")
check("rolls back", "ERROR" not in e, e)
m, e = say(bora, dm, "yedi")
check("messages still work", m and m["content"] == "yedi", (m, e))
check("nothing of it is left", count("pg_class where relname in ('live_link', 'live_outbox')") == 0 and count("pg_proc where proname in ('_live', '_live_send', '_live_test', '_on_room_message')") == 0)
v = js(f"select to_jsonb(public.post_message('{rid}', 'yine'))", bora)
check("and so does venue chat", v[0] and v[0]["body"] == "yine", v)
e = apply(NEW)
check("applies again", "ERROR" not in e, e)

print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
