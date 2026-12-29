# Migration 20270307000000_chat_deleted_last.sql (+ rollback) against a LOCAL throwaway Postgres 16 with every other migration applied. Not for
# production. The list of chats says that the last message was deleted, whoever deleted it. Users act through their JWT claim.
# Setup: createdb -h /tmp -p 5544 -U postgres -T template0 -E UTF8 --locale=C.UTF-8 cd && python3 local_chat_deleted.py cd
import json, pathlib, subprocess, sys, uuid

ROOT = pathlib.Path(__file__).resolve().parent.parent
DB = sys.argv[1] if len(sys.argv) > 1 else "cd"
PG = ["psql", "-h", "/tmp", "-p", "5544", "-U", "postgres", "-d", DB, "-At", "-v", "ON_ERROR_STOP=0"]
NEW = "20270307000000_chat_deleted_last"
passed = failed = 0


def run(sql="", user=None, file=None):
    pre = f"set role authenticated; select set_config('request.jwt.claim.sub','{user}',false);" if user else ""
    p = subprocess.run(PG + (["-f", str(file)] if file else ["-c", pre + sql]), capture_output=True, text=True)
    out = [l for l in p.stdout.split("\n") if l != ""]
    return (out[2:] if user else out), p.stderr.strip()


def js(sql, user=None):
    out, err = run(sql, user)
    if "ERROR" in err:
        return err
    return json.loads(out[-1]) if out else None


def do(sql, user=None):
    out, e = run(sql, user)
    assert "ERROR" not in e, (sql, e)
    return out[-1] if out else ""


def check(name, cond, info=""):
    global passed, failed
    passed, failed = passed + bool(cond), failed + (not cond)
    print("  PASS" if cond else "  FAIL", name, "" if cond else str(info)[:600])


if not run("select 1 from pg_tables where schemaname = 'public' and tablename = 'conversation_user_state'")[0]:
    for f in ("shim", "shim_realtime", "shim_chat", "shim_net"):
        run(file=ROOT / "verification" / f"{f}.sql")
    run("do $$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if; end $$;"
        "grant usage on schema public to service_role")
    for m in sorted((ROOT / "migrations").glob("*.sql")):
        e = run(file=m)[1]
        assert "ERROR" not in e, (m.name, e)
UP, DOWN = ROOT / "migrations" / f"{NEW}.sql", ROOT / "rollback" / f"{NEW}.down.sql"
for name, f in (("applies", UP), ("applies twice", UP), ("rolls back", DOWN), ("rolls back twice", DOWN)):
    e = run(file=f)[1]
    check(name, "ERROR" not in e, e)
check("the rollback leaves nothing", run("select 1 from pg_trigger where tgname = 'messages_last_deleted' union all select 1 from pg_proc where proname = '_last_message_deleted'")[0] == [])
e = run(file=UP)[1]
check("applies again", "ERROR" not in e, e)
check("nobody calls the trigger function", run("select has_function_privilege('anon', oid, 'execute') or has_function_privilege('authenticated', oid, 'execute') from pg_proc where proname = '_last_message_deleted'")[0] == ["f"])


def person(name):
    uid = str(uuid.uuid4())
    do(f"insert into auth.users (id, email, raw_user_meta_data) values ('{uid}', '{name}@x.test', '{{\"username\":\"{name}\"}}')")
    do(f"insert into public.profiles (id, username) values ('{uid}', '{name}') on conflict (id) do nothing; update public.profiles set username = '{name}' where id = '{uid}'")
    return uid


do("update public.chat_limits set max_count = 100000")
tag = uuid.uuid4().hex[:6]
a, b = person(f"dela{tag}"), person(f"delb{tag}")
do(f"insert into public.friendships (requester_id, addressee_id, status, responded_at) values ('{a}', '{b}', 'accepted', now())")
cid = do(f"select public.start_direct_conversation('{b}')", a)
sent = lambda *x: next(l for l in run(f"insert into public.messages (conversation_id, sender_id, type, content) values ('{cid}', '{x[0]}', '{x[2] if len(x) > 2 else 'text'}', '{x[1]}') returning id")[0] if len(l) == 36)


def last(who):
    r = next(c for c in js("select public.conversation_page('all', null)", who)["items"] if c["id"] == cid)
    return r["last_message_type"], r["last_message_preview"]


first, second = sent(a, "bir"), sent(a, "iki")
do(f"select public.delete_chat_message('{first}')", a)
check("an older message changes nothing", last(a) == ("text", "iki"), last(a))
do(f"select public.delete_chat_message('{second}')", a)
check("both see that the last one was deleted", last(a) == last(b) == ("deleted", None), (last(a), last(b)))
sent(b, "yeni")
check("a new message stands there again", last(a) == ("text", "yeni"), last(a))
photo = sent(a, "kedi", "image")
do(f"select public.delete_chat_message('{photo}')", a)
check("a deleted photo is no photo any more", last(b) == ("deleted", None), last(b))
gone = sent(b, "silinecek")
do(f"update public.messages set deleted_at = now(), content = null, metadata = '{{}}'::jsonb where id = '{gone}'")
check("the same when the staff or a deleted account takes it away", last(a) == ("deleted", None), last(a))
run(file=DOWN)
check("the rollback gives the kind back", last(a) == ("text", None), last(a))
run(file=UP)
check("what was deleted before is marked by the migration", last(a) == ("deleted", None), last(a))
print(f"{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
