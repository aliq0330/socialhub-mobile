# The inbox: migration 20270123000000_inbox.sql (+ rollback) against a LOCAL throwaway Postgres 16 with every earlier migration applied first.
# Not for production. Users act through their own JWT claim; refusals must come from the DATABASE.
# Setup: createdb -h /tmp -p 5544 -U postgres -T template0 -E UTF8 --locale=C.UTF-8 ib && python3 local_inbox.py ib
import json, pathlib, subprocess, sys, uuid

ROOT = pathlib.Path(__file__).resolve().parent.parent
DB = sys.argv[1] if len(sys.argv) > 1 else "ib"
PG = ["psql", "-h", "/tmp", "-p", "5544", "-U", "postgres", "-d", DB, "-At", "-v", "ON_ERROR_STOP=0"]
NEW, DOWN = "20270123000000_inbox.sql", "20270123000000_inbox.down.sql"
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


def rows(who, where="true"):
    return int(run(f"select count(*) from public.notification_events where user_id = '{who}' and {where}")[0])


def prefs(who, value):
    run(f"insert into public.user_settings (user_id, notification_preferences) values ('{who}', '{json.dumps(value)}') "
        f"on conflict (user_id) do update set notification_preferences = excluded.notification_preferences")


old = start(bora, ali)
say(bora, old, "eski")
run(f"select public.mark_read('{old}', 99)", ali)

print("== apply")
for n in ("applies on top of every earlier migration", "applies a second time"):
    e = apply(NEW)
    check(n, "ERROR" not in e, e)
check("a chat that was read has no unread notification", rows(ali, "read_at is null and type = 'direct_message'") == 0)

print("== messages")
say(bora, old, "bir")
say(bora, old, "iki")
c, e = js("select public.inbox_counts()", ali)
check("one conversation is unread, however many messages", c and c["conversations"] == 1, (c, e))
check("messages do not count for the bell", c and c["notifications"] == 0, c)
box, e = js("select public.notification_inbox()", ali)
check("messages are not in the bell list", box == [], (box, e))
legacy, _ = js("select public.list_notifications()", ali)
check("the old app still lists them", len(legacy or []) == 3, legacy)
check("the internal columns stay inside", legacy and not ({"user_id", "dedupe_key", "pushed_at", "hidden_at"} & set(legacy[0])), legacy)
run(f"select public.mark_read('{old}', (select min(seq) + 1 from public.messages where conversation_id = '{old}'))", ali)
check("only what I have reached is read", rows(ali, "read_at is null") == 1, rows(ali, "read_at is null"))
run(f"select public.mark_read('{old}', 99)", ali)
check("then everything is", rows(ali, "read_at is null") == 0)
check("and the badge is gone", js("select public.inbox_counts()", ali)[0]["conversations"] == 0)
say(bora, old, "sessiz")
run(f"select public.set_conversation_state('{old}', true)", ali)
check("a muted chat has no badge", js("select public.inbox_counts()", ali)[0]["conversations"] == 0)
run(f"select public.set_conversation_state('{old}', false)", ali)
check("reading is refused for somebody outside", "not_member" in run(f"select public.mark_read('{old}', 99)", dila)[1])

print("== live hint and the person behind it")
run("truncate realtime.sent")
run(f"select public.send_friend_request('{ali}')", dila)
sent, _ = js(f"select jsonb_agg(jsonb_build_object('t', topic, 'e', event, 'p', payload)) from realtime.sent where event = 'notification_created'")
check("my inbox topic hears about it", sent and len(sent) == 1 and sent[0]["t"] == f"inbox:{ali}", sent)
check("the hint says what kind, not what it says", sent and set(sent[0]["p"]) == {"id", "type"}, sent)
box, _ = js("select public.notification_inbox()", ali)
check("the row knows who it was", box and box[0]["actor"] and box[0]["actor"]["id"] == dila and box[0]["actor"]["username"] == "dila_x", box)
check("counts: one notification, one request", js("select public.inbox_counts()", ali)[0] == {"conversations": 1, "notifications": 1, "friend_requests": 1}, js("select public.inbox_counts()", ali))
run("truncate realtime.sent")
say(bora, old, "mesaj")
check("a direct message sends no second hint", run("select count(*) from realtime.sent where event = 'notification_created'")[0] == "0")
gid = run(f"select public.create_group('Grup', null, array['{ali}']::uuid[])", bora)[0]
say(bora, gid, "selam @ali_x", [ali])
box, _ = js("select public.notification_inbox()", ali)
check("a mention is in the bell, with the person", box and box[0]["type"] == "mention" and box[0]["actor"]["id"] == bora, box)
check("a mention sends the hint", run(f"select count(*) from realtime.sent where event = 'notification_created' and topic = 'inbox:{ali}' and payload ->> 'type' = 'mention'")[0] == "1")

mine = say(ali, gid, "ben de")[0]
run("truncate realtime.sent")
js(f"select public.send_message('{gid}', 'text', 'tamam', null, '{mine['id']}', '[]'::jsonb, '{{}}'::uuid[])", bora)
check("an answer to me sends one hint with its kind", run(f"select count(*) from realtime.sent where event = 'notification_created' and topic = 'inbox:{ali}' and payload ->> 'type' = 'message_reply'")[0] == "1")
box, _ = js("select public.notification_inbox()", ali)
check("and is in the bell, with the person", box and box[0]["type"] == "message_reply" and box[0]["actor"]["id"] == bora, box[:1])
run("truncate realtime.sent")
notify_reaction = run(f"select public.toggle_reaction('{mine['id']}', '❤️')", bora)
check("one hint for a reaction, not two", run(f"select count(*) from realtime.sent where event = 'notification_created' and topic = 'inbox:{ali}'")[0] == "1", notify_reaction)

print("== switches")
run(f"select public.create_post('Merhaba', 'public')", ali)
notify = lambda t, d, to=ali, by=bora: run(f"select set_config('request.jwt.claim.sub','{by}',false); select public._notify('{to}', '{t}', jsonb_build_object('sender_name','Bora'), '{d}')")
prefs(ali, {"posts": False})
before = rows(ali)
notify("post_like", "l1")
check("posts off: no like", rows(ali) == before)
notify("gift_received", "g1")
check("the others still come", rows(ali) == before + 1)
prefs(ali, {"push": False})
for t in ("post_like", "gift_received", "game_invite", "event_invite_received", "level_up", "home_knock"):
    notify(t, "m" + t)
check("master switch off: nothing comes", rows(ali) == before + 1, rows(ali))
for t in ("account_restricted", "content_removed", "appeal_decided"):
    notify(t, "s" + t)
check("but news about the account itself always does", rows(ali) == before + 4, rows(ali))
prefs(ali, {})
box, _ = js("select public.notification_inbox()", ali)
gift = [n for n in box if n["type"] == "gift_received"][0]
check("a writer that never named the person does now", gift["actor"] and gift["actor"]["id"] == bora, gift)

print("== paging, clearing, blocking")
for i in range(5):
    notify("post_like", f"p{i}")
page, _ = js("select public.notification_inbox(null, 3)", ali)
after, _ = js(f"select public.notification_inbox('{page[-1]['created_at']}', 100)", ali)
everything, _ = js("select public.notification_inbox(null, 100)", ali)
check("pages neither repeat nor skip", [n["id"] for n in page + after] == [n["id"] for n in everything], (len(page), len(after), len(everything)))
gone = everything[0]["id"]
run(f"select public.hide_notifications(array['{gone}']::uuid[])", bora)
check("nobody clears mine", gone in [n["id"] for n in js("select public.notification_inbox(null, 100)", ali)[0]])
run(f"select public.hide_notifications(array['{gone}']::uuid[])", ali)
check("I do", gone not in [n["id"] for n in js("select public.notification_inbox(null, 100)", ali)[0]])
notify("post_like", "p4")
check("the same event is not announced again", gone not in [n["id"] for n in js("select public.notification_inbox(null, 100)", ali)[0]] and rows(ali, "dedupe_key = 'p4'") == 1)
unread = js("select public.inbox_counts()", ali)[0]["notifications"]
run("select public.hide_notifications()", ali)
check("clearing without a list keeps the unread ones", js("select public.inbox_counts()", ali)[0]["notifications"] == unread and unread > 0, unread)
run("select public.mark_notifications_read()", ali)
run("select public.hide_notifications()", ali)
check("after reading, everything can go", js("select public.notification_inbox()", ali)[0] == [])
notify("post_like", "after")
run(f"insert into public.user_blocks (blocker_id, blocked_id) values ('{ali}', '{bora}')")
check("nothing from a blocked person", js("select public.notification_inbox()", ali)[0] == [] and js("select public.inbox_counts()", ali)[0]["notifications"] == 0)

print("== the list of chats")
say(bora, gid, "selam grup")
chats = {c["id"]: c for c in js("select public.list_conversations()", ali)[0]}
check("a group row names who wrote last", chats[gid]["last_message_sender_name"] == "Bora", chats[gid])
direct = [c for c in chats.values() if c["type"] == "direct"]
check("a direct row does not", len(direct) > 0 and all(c["last_message_sender_name"] is None for c in direct))
check("somebody else's list has no such group", gid not in [c["id"] for c in js("select public.list_conversations()", dila)[0]])

print("== who may call")
for f in ("notification_inbox()", "inbox_counts()", "hide_notifications()"):
    check(f"{f} is closed without a session", "permission denied" in run(f"select public.{f}", role="anon")[1])
for f in ("_notification_kind('x')", "_uuid_or_null('x')"):
    check(f"{f} is internal", "permission denied" in run(f"select public.{f}", ali)[1])
check("no direct writes", "permission denied" in run(f"update public.notification_events set hidden_at = null", ali)[1])

print("== rollback")
e = apply(DOWN, "rollback")
check("rolls back", "ERROR" not in e, e)
check("the new functions are gone", "does not exist" in run("select public.inbox_counts()", ali)[1])
check("the earlier hint is back", run("select count(*) from pg_trigger where tgname = 'notification_events_hint'")[0] == "1")
check("the old list works", isinstance(js("select public.list_notifications()", ali)[0], list))
chats = js("select public.list_conversations()", ali)[0]
check("the list of chats works without the name", len(chats) > 0 and "last_message_sender_name" not in chats[0])
check("a message still arrives", say(cem, start(cem, ali), "ok")[0] is not None)
e = apply(NEW)
check("applies again", "ERROR" not in e, e)

print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
