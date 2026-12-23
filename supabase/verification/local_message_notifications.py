# Message notifications: migration 20270122000000_message_notifications.sql (+ rollback) against a LOCAL throwaway Postgres 16 with every
# earlier migration applied first. Not for production. Users are independent auth.users rows acting through their own JWT claim.
# Setup: createdb -h /tmp -p 5544 -U postgres -T template0 -E UTF8 --locale=C.UTF-8 mn && python3 local_message_notifications.py mn
import json, pathlib, subprocess, sys, uuid

ROOT = pathlib.Path(__file__).resolve().parent.parent
DB = sys.argv[1] if len(sys.argv) > 1 else "mn"
PG = ["psql", "-h", "/tmp", "-p", "5544", "-U", "postgres", "-d", DB, "-At", "-v", "ON_ERROR_STOP=0"]
NAME = "20270122000000_message_notifications"
passed = failed = 0


def run(sql, user=None, file=None):
    pre = f"set role authenticated; select set_config('request.jwt.claim.sub','{user}',false);" if user else ""
    p = subprocess.run(PG + (["-f", str(file)] if file else ["-c", pre + sql]), capture_output=True, text=True)
    out = [l for l in p.stdout.split("\n") if l != ""]
    if pre:
        out = out[2:]
    return (out[-1] if out else ""), p.stderr.strip()


def ok(sql, user=None):
    v, e = run(sql, user)
    assert "ERROR" not in e, (sql, e)
    return v


def check(name, cond, info=""):
    global passed, failed
    passed, failed = passed + bool(cond), failed + (not cond)
    print("  PASS" if cond else "  FAIL", name, "" if cond else str(info)[:500])


def apply(f, folder="migrations"):
    return run("", file=ROOT / folder / f)[1]


for f in ("shim.sql", "shim_realtime.sql", "shim_chat.sql"):
    apply(f, "verification")
run("do $$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if; end $$;"
    "grant usage on schema public to service_role")
for m in sorted(p.name for p in (ROOT / "migrations").glob("*.sql")):
    if m < NAME:
        e = apply(m)
        assert "ERROR" not in e, (m, e)

U = {n: str(uuid.uuid4()) for n in "abcd"}
for n, i in U.items():
    run(f"insert into auth.users(id,email,raw_user_meta_data) values('{i}','{n}@x.co','{{\"username\":\"user_{n}x\",\"display_name\":\"User {n}\"}}')")
A, B, C, D = (U[n] for n in "abcd")
for x, y in ((A, B), (A, C), (B, C)):
    run(f"insert into public.friendships(requester_id, addressee_id, status) values ('{x}','{y}','accepted')")


def send(cid, user, text, reply=None, meta=None):
    mid = str(uuid.uuid4())
    r = f"'{reply}'" if reply else "null"
    ok(f"select public.send_message(cid => '{cid}', mtype => 'text', content => '{text}', client_id => '{mid}', reply_to => {r}, meta => '{json.dumps(meta or {})}'::jsonb)", user)
    return mid


def notes(user, typ=None, unread=False):
    w = (f" and type = '{typ}'" if typ else "") + (" and read_at is null" if unread else "")
    return json.loads(ok(f"select coalesce(jsonb_agg(to_jsonb(n) order by created_at), '[]') from public.notification_events n where user_id = '{user}'{w}"))


def seq(mid):
    return ok(f"select seq from public.messages where id = '{mid}'")


dm = ok(f"select public.start_direct_conversation('{B}')", A)
old = send(dm, A, "read long ago")
ok(f"select public.mark_read('{dm}', {seq(old)})", B)
check("before: a read message leaves its notification unread", len(notes(B, unread=True)) >= 1)

print("== apply")
e = apply(NAME + ".sql") + apply(NAME + ".sql")
check("applies, and a second time", "ERROR" not in e, e)
check("what was already read is cleared once", len(notes(B, "direct_message", True)) == 0, notes(B))

print("== a sticker travels as an ordinary message")
st = send(dm, A, "👋", meta={"sticker": "hello"})
row = json.loads(ok(f"select public.list_messages('{dm}')", B))["items"][0]
check("the other person gets its id and the plain emoji", row["metadata"] == {"sticker": "hello"} and row["content"] == "👋", row)

print("== reactions")
ok(f"select public.toggle_reaction('{st}', '❤️')", B)
n = notes(A, "message_reaction")
check("the writer is told who and what", len(n) == 1 and n[0]["params"]["sender_name"] == "User b" and n[0]["params"]["emoji"] == "❤️" and n[0]["conversation_id"] == dm, n)
ok(f"select public.toggle_reaction('{st}', '❤️')", B); ok(f"select public.toggle_reaction('{st}', '❤️')", B); ok(f"select public.toggle_reaction('{st}', '👍')", B)
check("once per message and person", len(notes(A, "message_reaction")) == 1)
ok(f"select public.toggle_reaction('{st}', '❤️')", A)
check("not for my own", len(notes(A, "message_reaction")) == 1)
m2 = send(dm, A, "muted")
ok(f"insert into public.user_mutes(muter_id, muted_id) values ('{A}','{B}')")
ok(f"select public.toggle_reaction('{m2}', '😂')", B)
check("not from somebody I muted", len(notes(A, "message_reaction")) == 1)
ok(f"delete from public.user_mutes where muter_id = '{A}'")
ok(f"select public.set_conversation_state('{dm}', true, null, null)", A)
m3 = send(dm, A, "quiet chat")
ok(f"select public.toggle_reaction('{m3}', '😂')", B)
check("not from a muted conversation", len(notes(A, "message_reaction")) == 1)
ok(f"select public.set_conversation_state('{dm}', false, null, null)", A)
ok(f"update public.user_settings set notification_preferences = notification_preferences || '{{\"messages\": false}}' where user_id = '{A}'")
m4 = send(dm, A, "switched off")
ok(f"select public.toggle_reaction('{m4}', '😂')", B)
check("not when message notifications are off", len(notes(A, "message_reaction")) == 1)
ok(f"update public.user_settings set notification_preferences = notification_preferences || '{{\"messages\": true}}' where user_id = '{A}'")

print("== reading")
check("unread before", len(notes(B, "direct_message", True)) >= 1)
ok(f"select public.mark_read('{dm}', {seq(st)})", B)
left = [x["message_id"] for x in notes(B, "direct_message", True)]
check("read up to the pointer, newer ones stay", st not in left and m4 in left, left)
r1 = send(dm, B, "back to you")
check("writing back counts as having read", len(notes(B, "direct_message", True)) == 0, notes(B, "direct_message", True))
m6 = send(dm, A, "one more")
ok(f"select public.mark_read('{dm}', {seq(r1)})", A)
check("a seen reaction is cleared too", len(notes(A, unread=True)) == 0, notes(A, unread=True))
check("nobody else's rows are touched", [x["message_id"] for x in notes(B, "direct_message", True)] == [m6])

print("== answers in a group")
g = ok(f"select public.create_group('Trip', null, array['{B}','{C}']::uuid[])", A)
q = send(g, B, "who drives")
a = send(g, C, "me", reply=q)
check("the person answered is told so, once", [x["type"] for x in notes(B) if x["message_id"] == a] == ["message_reply"], notes(B))
check("the others get the ordinary message", [x["type"] for x in notes(A) if x["message_id"] == a] == ["group_message"])

print("== community channel")
ok("select public.create_community('Film', 'film-club')", A)
cid = ok(f"select id from public.communities where owner_id = '{A}' limit 1")
ok(f"insert into public.community_members(community_id, user_id, role, status) values ('{cid}','{B}','member','active') on conflict do nothing")
ch, conv = ok(f"select id || '|' || conversation_id from public.community_channels where community_id = '{cid}' and type = 'text' order by position limit 1").split("|")
q = send(conv, B, "best film")
a = send(conv, A, "this one", reply=q)
n = [x for x in notes(B) if x["message_id"] == a]
check("an answer in a channel is told, and knows where", len(n) == 1 and n[0]["type"] == "message_reply" and n[0]["params"].get("community_id") == cid and n[0]["params"].get("channel_id") == ch, n)

print("== closed to clients")
for f in ("_notify_message_reaction()", "_hint_notification()"):
    v = ok(f"select has_function_privilege('authenticated', 'public.{f}', 'execute')")
    check(f"{f} is internal", v == "f", v)
check("a stranger reads nobody's notifications", ok("select count(*) from public.notification_events", D) == "0")

print("== the fifteen reactions")
m6 = send(dm, A, "which reactions")
given = []
for x in ("❤️", "😂", "👍", "🔥", "👏", "😮", "😢", "😡", "🎉", "😘", "👋", "🎶", "🎁", "😴", "🎲"):
    given.append(ok(f"select public.toggle_reaction('{m6}', '{x}')", B))
check("every one of Limo's stickers can be given", given == ["t"] * 15, given)
for x in ("🦄", "", "<b>"):
    check(f"another one is refused ({x!r})", "invalid_input" in run(f"select public.toggle_reaction('{m6}', '{x}')", B)[1])
check("fifteen reactions on one message are one notification", len([x for x in notes(A) if x["message_id"] == m6]) == 1)

print("== rollback")
e = apply(NAME + ".down.sql", "rollback")
check("rolls back", "ERROR" not in e, e)
m5 = send(dm, A, "after rollback")
ok(f"select public.toggle_reaction('{m5}', '👏')", B)
check("messages and reactions still work, without the notification", not [x for x in notes(A) if x["message_id"] == m5])
check("back to the seven reactions", "invalid_input" in run(f"select public.toggle_reaction('{m5}', '😡')", B)[1])
check("applies again", "ERROR" not in apply(NAME + ".sql"))
print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
