# Migration 20270303000000_chat_clear.sql (+ rollback) against a LOCAL throwaway Postgres 16 with every other migration applied. Not for
# production. Clearing, deleting and marking a chat as unread are personal: the other members must see no change. Users act through their JWT claim.
# Setup: createdb -h /tmp -p 5544 -U postgres -T template0 -E UTF8 --locale=C.UTF-8 cc && python3 local_chat_clear.py cc
import json, pathlib, subprocess, sys, uuid

ROOT = pathlib.Path(__file__).resolve().parent.parent
DB = sys.argv[1] if len(sys.argv) > 1 else "cc"
PG = ["psql", "-h", "/tmp", "-p", "5544", "-U", "postgres", "-d", DB, "-At", "-v", "ON_ERROR_STOP=0"]
NEW = "20270303000000_chat_clear"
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
check("the rollback leaves no column", run("select column_name from information_schema.columns where table_name = 'conversation_user_state' and column_name in ('cleared_seq','hidden_at','marked_unread')")[0] == [])
e = run(file=UP)[1]
check("applies again", "ERROR" not in e, e)
grants = run("select proname, has_function_privilege('anon', oid, 'execute'), has_function_privilege('authenticated', oid, 'execute'), prosecdef, coalesce(array_to_string(proconfig, ','), '') "
             "from pg_proc where pronamespace = 'public'::regnamespace and proname in ('clear_conversation','mark_conversation_unread','list_messages','_conversation_rows')")[0]
want = {"clear_conversation": "f|t|t", "mark_conversation_unread": "f|t|t", "list_messages": "f|t|t", "_conversation_rows": "f|f|t"}
check("who may call what", len(grants) == 4 and all(g.split("|", 1)[1].startswith(want[g.split("|")[0]]) and "search_path=" in g for g in grants), grants)


def person(name):
    uid = str(uuid.uuid4())
    do(f"insert into auth.users (id, email, raw_user_meta_data) values ('{uid}', '{name}@x.test', '{{\"username\":\"{name}\"}}')")
    do(f"insert into public.profiles (id, username) values ('{uid}', '{name}') on conflict (id) do nothing; update public.profiles set username = '{name}' where id = '{uid}'")
    return uid


do("update public.chat_limits set max_count = 100000")
tag = uuid.uuid4().hex[:6]
a, b, eve = person(f"a_{tag}"), person(f"b_{tag}"), person(f"eve_{tag}")
do(f"insert into public.friendships (requester_id, addressee_id, status, responded_at) values ('{a}', '{b}', 'accepted', now())")
cid = do(f"select public.start_direct_conversation('{b}')", a)


def say(who, text, chat=None):
    e = run(f"insert into public.messages (conversation_id, sender_id, type, content) values ('{chat or cid}', '{who}', 'text', '{text}')")[1]
    assert "ERROR" not in e, e


texts = lambda who, extra="": [m["content"] for m in js(f"select public.list_messages('{cid}'{extra})", who)["items"]]
page = lambda who, f="all", s="null": js(f"select public.conversation_page('{f}', {s})", who)["items"]
row = lambda who, f="all": next((c for c in page(who, f) if c["id"] == cid), None)
waiting = lambda who: js("select public.inbox_counts()", who)["conversations"]
clear = lambda who, remove=False: run(f"select public.clear_conversation('{cid}', {str(remove).lower()})", who)[1]

say(b, "https://example.com selam")
for i in range(3):
    say(a, f"merhaba {i}")
print("== unread mark")
do(f"select public.mark_read('{cid}', 999999)", a)
do(f"select public.mark_conversation_unread('{cid}')", a)
check("marked, in the unread list and counted", row(a, "unread")["marked_unread"] and waiting(a) == 1 and row(a)["unread_count"] == 0)
check("the older list has it too", [c["id"] for c in js("select public.list_conversations('unread')", a)] == [cid])
do(f"select public.mark_read('{cid}', 999999)", a)
check("reading again takes it off although nothing new came", row(a)["marked_unread"] is False and waiting(a) == 0 and row(a, "unread") is None)
print("== clear")
theirs, before = texts(b), row(b)
do(f"select public.set_conversation_state('{cid}', null, true, null)", b)
check("b has three unread ones", before["unread_count"] == 3)
seen = do(f"select last_read_seq from public.conversation_user_state where conversation_id = '{cid}' and user_id = '{b}'")
check("clears", clear(b) == "", clear(b))
check("nothing is left to b", texts(b) == [] and js(f"select public.list_messages('{cid}')", b)["has_more"] is False and texts(b, ", null, 0") == [] and texts(b, ", 999999") == [])
check("search, media, links, pinned and numbers do not know it either", js(f"select public.search_messages('{cid}', 'merhaba')", b) == [] and js(f"select public.list_shared('{cid}', 'links')", b) == []
      and js(f"select public.list_media('{cid}')", b) == [] and js(f"select public.list_pinned_messages('{cid}')", b) == [] and js(f"select public.conversation_overview('{cid}')", b)["messages"] == 0)
r = row(b)
check("it stays in b's list, pinned, empty, in its place", r and r["is_pinned"] and r["unread_count"] == 0 and r["last_message_preview"] is None and r["last_message_at"] is None and r["sort_at"] == before["sort_at"], r)
check("the list search finds no cleared words", page(b, "all", "'merhaba 2'") == [] and len(page(a, "all", "'merhaba 2'")) == 1)
check("a sees everything as before", texts(a) == theirs and row(a)["last_message_preview"] is not None and len(js(f"select public.search_messages('{cid}', 'merhaba')", a)) == 3)
check("a is not told that b read it", do(f"select last_read_seq from public.conversation_user_state where conversation_id = '{cid}' and user_id = '{b}'") == seen)
check("its notifications are read", do(f"select count(*) from public.notification_events where user_id = '{b}' and conversation_id = '{cid}' and read_at is null") == "0")
print("== delete")
say(a, "yeni")
check("only the new one is there", texts(b) == ["yeni"] and row(b)["unread_count"] == 1 and row(b)["last_message_preview"] == "yeni")
at = do("select now()")
check("deletes", clear(b, True) == "")
check("out of every list", all(row(b, f) is None for f in ("all", "unread", "direct", "archived")) and js("select public.list_conversations('all', true)", b) == [] and waiting(b) == 0)
ch = js(f"select public.conversation_changes(array['{cid}']::uuid[])", b)
check("another phone hears that it is gone", ch["items"] == [] and ch["gone"] == [cid] and js(f"select public.conversation_changes(null, '{at}')", b)["gone"] == [cid], ch)
check("a still has it", row(a) is not None and len(texts(a)) == 5)
check("opening it from the profile gives the same, empty chat", do(f"select public.start_direct_conversation('{a}')", b) == cid and texts(b) == [] and row(b) is None)
say(a, "geri")
check("a new message brings it back with the new one only", texts(b) == ["geri"] and row(b)["unread_count"] == 1 and row(b)["is_pinned"] is False)
clear(b, True)
say(b, "ben yazdim")
check("so does my own message", texts(b) == ["ben yazdim"] and row(b) is not None)
print("== others")
for call in (f"public.clear_conversation('{cid}')", f"public.clear_conversation('{cid}', true)", f"public.mark_conversation_unread('{cid}')"):
    check(f"a stranger may not: {call.split('(')[0]}", "not_member" in run(f"select {call}", eve)[1])
    check(f"nobody signed out: {call.split('(')[0]}", "ERROR" in run(f"set role anon; select {call}")[1])
check("and changed nothing", len(texts(a)) == 7 and row(a) is not None)
check("the columns cannot be written directly", "ERROR" in run(f"update public.conversation_user_state set cleared_seq = 0 where conversation_id = '{cid}'", b)[1])
for i in range(35):
    say(a, f"s{i}")
p1 = js(f"select public.list_messages('{cid}', null, null, 30)", b)
p2 = js(f"select public.list_messages('{cid}', {p1['items'][-1]['seq']}, null, 30)", b)
check("older pages stop where it was cleared", p1["has_more"] and len(p2["items"]) == 6 and not p2["has_more"], (len(p2["items"]), p2["has_more"]))
print(f"{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
