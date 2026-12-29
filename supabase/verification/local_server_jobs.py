# What the server does by itself: 20270303000000_server_jobs.sql (+ rollback) against a LOCAL throwaway Postgres 16 with every other migration applied.
# Not for production. pg_net is a stand-in here (shim_net.sql) that records the requests.
# Setup: createdb -h /tmp -p 5544 -U postgres -T template0 -E UTF8 --locale=C.UTF-8 sj && python3 local_server_jobs.py sj
import json, pathlib, subprocess, sys, uuid

ROOT = pathlib.Path(__file__).resolve().parent.parent
DB = sys.argv[1] if len(sys.argv) > 1 else "sj"
PG = ["psql", "-X", "-h", "/tmp", "-p", "5544", "-U", "postgres", "-d", DB, "-At", "-v", "ON_ERROR_STOP=0"]
NAME = "20270303000000_server_jobs"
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

U = {n: str(uuid.uuid4()) for n in ("ali", "bora", "cem", "boss")}
for n, i in U.items():
    run(f"insert into auth.users (id, email, raw_user_meta_data, last_sign_in_at) values ('{i}', '{n}@t.local', '{{\"username\": \"{n}_x\", \"display_name\": \"{n.title()}\"}}', now())")
ali, bora, cem, boss = (U[n] for n in ("ali", "bora", "cem", "boss"))
run(f"insert into public.friendships (requester_id, addressee_id, status, responded_at) values ('{bora}','{ali}','accepted',now()), ('{cem}','{ali}','accepted',now())")
run(f"insert into public.platform_staff (user_id, role) values ('{boss}', 'admin')")
sent = lambda: js("with g as (delete from net.sent returning *) select coalesce(jsonb_agg(jsonb_build_object('url', url, 'body', body)), '[]') from g")[0]
claim = lambda: js("select public.push_claim()", role="service_role")[0]
URL = "https://example.supabase.co/functions/v1/server-jobs"

print("== who may call what")
for f in ("jobs_register('https://x')", "push_claim()", "push_release('{}')", "push_sent('[]', '{}')", "push_receipts_due()", "files_lost()", "files_turn()", "_jobs_wake('push')"):
    for who in ({"user": ali}, {"role": "anon"}):
        check(f"{f} is closed to {next(iter(who))}", "permission denied" in run(f"select public.{f}", **who)[1])
check("a visitor cannot register a phone", "permission denied" in run("select public.register_push_device('ExponentPushToken[x]', 'ios', 'tr')", role="anon")[1])
for t in ("server_jobs", "push_tickets", "push_tokens"):
    check(f"{t} is closed", "permission denied" in run(f"select * from public.{t}", ali)[1])

print("== phones")
friend = lambda a, b: run(f"select public.start_direct_conversation('{b}')", a)[0]
chat = friend(bora, ali)
say = lambda who, text: run(f"select public.send_message('{chat}', 'text', '{text}', null, null, '[]'::jsonb, '{{}}'::uuid[])", who)
run("truncate net.sent")
say(bora, "bir")
check("no address yet and no phone: nothing is called", sent() == [])
run(f"select public.jobs_register('{URL}')", role="service_role")
say(bora, "iki")
check("a person without a phone wakes nobody", sent() == [])
check("a phone registers", run("select public.register_push_device('ExponentPushToken[ali1]', 'ios', 'en')", ali)[1] == "")
check("a strange language is refused", "invalid_input" in run("select public.register_push_device('ExponentPushToken[ali1]', 'ios', 'xx')", ali)[1])
run("update public.notification_events set pushed_at = now()")
say(bora, "uc")
s = sent()
check("a message wakes the function once, with nothing in it", [x for x in s if x["url"] == URL] == [{"url": URL, "body": {"job": "push"}}], s)
c = claim()
check("the waiting one comes with the phone and its language", len(c) == 1 and c[0]["type"] == "direct_message" and c[0]["phones"] == [{"token": "ExponentPushToken[ali1]", "language": "en"}] and c[0]["params"]["sender_name"] == "Bora", c)
check("each row once", claim() == [])
run(f"select public.push_release(array['{c[0]['id']}']::uuid[])", role="service_role")
check("released: it waits again", [x["id"] for x in claim()] == [c[0]["id"]])
run(f"update public.user_settings set language = 'tr', language_chosen_at = now() where user_id = '{ali}'")
say(bora, "dort")
check("the chosen language wins over the phone's", claim()[0]["phones"][0]["language"] == "tr")
say(bora, "bes")
run("update public.notification_events set read_at = now() where pushed_at is null")
check("what was read meanwhile stays silent", claim() == [])
say(bora, "alti")
run("update public.notification_events set created_at = now() - interval '1 hour' where pushed_at is null")
check("what is old stays silent", claim() == [])
say(bora, "yedi")
run(f"insert into public.user_blocks (blocker_id, blocked_id) values ('{ali}', '{bora}')")
c = claim()
check("nothing from somebody blocked", c == [], c)
run("delete from public.user_blocks")
run(f"update public.user_settings set notification_preferences = notification_preferences || '{{\"push\": false}}' where user_id = '{ali}'")
run("update public.notification_events set pushed_at = now(); truncate net.sent")
say(bora, "sekiz")
check("with the master switch off nothing is written, nothing sent", claim() == [] and [x for x in sent() if x["url"] == URL] == [])
run(f"update public.user_settings set notification_preferences = notification_preferences || '{{\"push\": true}}' where user_id = '{ali}'")
run("begin; " + "".join(f"insert into public.notification_events (user_id, type, dedupe_key) values ('{ali}', 'level_up', 'k{i}');" for i in range(5)) + " commit;")
check("five in one transaction: one call", len([x for x in sent() if x["url"] == URL]) == 1)
run("""select public.push_sent('[{"id": "t1", "token": "ExponentPushToken[ali1]"}]', '{}')""", role="service_role")
check("a receipt is not asked for at once", js("select public.push_receipts_due()", role="service_role")[0] == [])
run("update public.push_tickets set created_at = now() - interval '20 minutes'")
check("but later, once", js("select public.push_receipts_due()", role="service_role")[0] == [{"id": "t1", "token": "ExponentPushToken[ali1]"}] and js("select public.push_receipts_due()", role="service_role")[0] == [])
run("select public.register_push_device('ExponentPushToken[ali1]', 'ios', 'tr')", cem)
check("a phone belongs to who signed in last", run("select user_id from public.push_tokens")[0] == cem)
run("select public.push_sent('[]', array['ExponentPushToken[ali1]'])", role="service_role")
check("a phone that is gone is forgotten", run("select count(*) from public.push_tokens")[0] == "0")

print("== files")
P, Q, R = (str(uuid.uuid4()) for _ in range(3))
run(f"insert into public.posts (id, author_id, body, visibility) values ('{P}', '{ali}', 'a', 'public'), ('{Q}', '{ali}', '', 'public'), ('{R}', '{ali}', '', 'public')")
run(f"update public.posts set deleted_at = now() - interval '2 days' where id = '{Q}'; update public.posts set deleted_at = now() - interval '40 days' where id = '{R}'")
for post in (P, Q, R):
    run(f"insert into public.post_media (post_id, position, kind, bucket, path, mime, size_bytes) values ('{post}', 0, 'image', 'post-images', '{post}/{ali}/kept.jpg', 'image/jpeg', 10)")
run(f"insert into public.post_comments (id, post_id, author_id, image) values ('{uuid.uuid4()}', '{P}', '{ali}', jsonb_build_object('bucket', 'post-images', 'path', '{P}/{ali}/comment.png'))")
def put(bucket, name, days=3):
    run(f"insert into storage.objects (bucket_id, name, created_at, metadata) values ('{bucket}', '{name}', now() - interval '{days} days', '{{\"size\": 1000}}')")
for post in (P, Q, R):
    for end in ("", "s", "l"):
        put("post-images", f"{post}/{ali}/kept.jpg{end}")
put("post-images", f"{P}/{ali}/comment.png"); put("post-images", f"{P}/{ali}/comment.pngs")
put("post-images", f"{P}/{ali}/lost.jpg"); put("post-images", f"{P}/{ali}/lost.jpgl"); put("post-videos", f"{P}/{ali}/lost.mp4")
put("post-images", f"{P}/{ali}/fresh.jpg", 0); put("avatars", f"{ali}/a.jpg"); put("chat-images", f"{chat}/{ali}/x.jpg")
lost = sorted(x["path"] for x in js("select public.files_lost()", role="service_role")[0])
want = sorted([f"{P}/{ali}/lost.jpg", f"{P}/{ali}/lost.jpgl", f"{P}/{ali}/lost.mp4"] + [f"{R}/{ali}/kept.jpg{e}" for e in ("", "s", "l")])
check("lost: what no post shows, and what staff removed long ago; not fresh ones, not other buckets", lost == want, lost)
check("one turn a day", [run("select public.files_turn()", role="service_role")[0] for _ in range(2)] == ["t", "f"])

print("== usage, communities")
u, e = js("select public.admin_usage()", boss)
check("the admin sees the sums", bool(u) and u["database_bytes"] > 0 and u["storage_bytes"] == 1000 * u["files"] and u["active_month"] == 4 and len(u["tables"]) == 8 and u["files_checked_at"], (u, e))
u = js("select public.admin_usage()", ali)
check("nobody else does", not (u[0] or {}).get("database_bytes"), u)
com = js("select public.create_community('Deneme', com_discoverable => false)", ali)[0]
seen = lambda who: js(f"select public.get_community('{com['id']}')", who)[0]
check("its owner sees that it is not listed", seen(ali)["discoverable"] is False, com)
check("others are not told", "discoverable" not in seen(bora), seen(bora))

print("== rollback")
e = apply(NAME + ".down.sql", "rollback")
check("rolls back", "ERROR" not in e and run("select to_regclass('public.server_jobs') is null and to_regprocedure('public.push_claim(integer)') is null")[0] == "t", e)
check("messages go on", say(bora, "dokuz")[1] == "" and "discoverable" not in seen(ali))
check("and forward again", "ERROR" not in apply(NAME + ".sql"))
print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
