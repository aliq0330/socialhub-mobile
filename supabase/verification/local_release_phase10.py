# SocialHub Phase 10 (release): migration 20261220000000_release_phase10.sql (+ rollback) against a LOCAL throwaway Postgres 16 with every
# earlier migration applied first (Phase 9 included). Not for production. Checks account deletion end to end at the database level (what
# the `account-delete` Edge Function does with the service role), analytics ingestion rules, error-report ingestion, grants and rollback.
# Setup: createdb -h /tmp -p 5544 -U postgres rel && python3 local_release_phase10.py rel
import json, pathlib, subprocess, sys, uuid

ROOT = pathlib.Path(__file__).resolve().parent.parent
DB = sys.argv[1] if len(sys.argv) > 1 else "rel"
PG = ["psql", "-h", "/tmp", "-p", "5544", "-U", "postgres", "-d", DB, "-At", "-v", "ON_ERROR_STOP=0"]
NEW, DOWN = "20261220000000_release_phase10.sql", "20261220000000_release_phase10.down.sql"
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
        out = out[2:] if user else out[1:]
    return out, p.stderr.strip()


def val(sql, user=None, role=None):
    out, err = run(sql, user, role=role)
    return (out[-1] if out else ""), err


def js(sql, user=None, role=None):
    v, err = val(sql, user, role)
    try:
        return (json.loads(v) if v else None), err
    except json.JSONDecodeError:
        return None, err or v


def check(name, cond, info=""):
    global passed, failed
    if cond:
        passed += 1
        print("  PASS", name)
    else:
        failed += 1
        print("  FAIL", name, str(info)[:400])


def apply(f, folder="migrations"):
    o, e = run("", file=ROOT / folder / f)
    return e


def q(s):
    return s.replace("'", "''")


# ---------------------------------------------------------------- setup
for f in ("verification/shim.sql", "verification/shim_realtime.sql", "verification/shim_chat.sql"):
    run("", file=ROOT / f)
run("do $$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if; end $$;"
    "grant usage on schema public to service_role")
# Later migrations that build on this one's tables come after it, at the end.
ON_TOP = [p.name for p in sorted((ROOT / "migrations").glob("*.sql")) if p.name > NEW and "analytics_schema" in p.read_text()]
for m in sorted(p.name for p in (ROOT / "migrations").glob("*.sql")):
    if m == NEW or m in ON_TOP:
        continue
    e = apply(m)
    assert "ERROR" not in e, (m, e)

print("== apply")
e1 = apply(NEW)
check("phase 10 applies on top of phases 1-9", "ERROR" not in e1, e1)
e2 = apply(NEW)
check("phase 10 applies a second time (idempotent)", "ERROR" not in e2, e2)
check("analytics schema seeded once", val("select count(*) from public.analytics_schema")[0] == "17")
check("limits seeded once", val("select count(*) from public.chat_limits where action in ('analytics_batch','client_error')")[0] == "2")

names = "abcdef"
U = {n: str(uuid.uuid4()) for n in names}
for n, i in U.items():
    run(f"insert into auth.users(id,email,raw_user_meta_data) values('{i}','{n}@x.co','{{\"username\":\"user_{n}x\",\"display_name\":\"User {n}\"}}')")
A, B, C, D, E, F = (U[n] for n in names)  # A deletes the account; F is the platform admin

# ---------------------------------------------------------------- grants and RLS
print("== grants and RLS")
tables = ["account_deletions", "analytics_schema", "analytics_events", "client_error_reports"]
rls = val("select count(*) from pg_class where relname = any(array[" + ",".join(f"'{t}'" for t in tables) + "]) and relrowsecurity and relnamespace = 'public'::regnamespace")[0]
check("RLS on for all 4 new tables", rls == "4", rls)
for t in tables:
    v, e = val(f"select count(*) from public.{t}", C)
    check(f"authenticated cannot read {t}", "permission denied" in e, (v, e))
    v, e = val(f"select count(*) from public.{t}", role="anon")
    check(f"anon cannot read {t}", "permission denied" in e, (v, e))
for fn in ["public.account_delete_begin(uuid,text)", "public.account_delete_finish(uuid,boolean,integer,text)", "public.release_retention_purge()"]:
    for r in ("anon", "authenticated"):
        ok = val(f"select has_function_privilege('{r}', '{fn}', 'execute')")[0]
        check(f"{r} cannot execute {fn}", ok == "f", ok)
    check(f"service_role executes {fn}", val(f"select has_function_privilege('service_role', '{fn}', 'execute')")[0] == "t")
for fn in ["public.analytics_ingest(uuid,text,text,text,jsonb)", "public.admin_analytics_summary(integer)", "public.admin_client_errors(integer,integer)"]:
    check(f"anon cannot execute {fn}", val(f"select has_function_privilege('anon', '{fn}', 'execute')")[0] == "f")
check("anon may send error reports (start-up crashes)", val("select has_function_privilege('anon', 'public.report_client_errors(uuid,text,text,text,jsonb)', 'execute')")[0] == "t")
sd = val("select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('account_delete_begin','account_delete_finish','analytics_ingest','analytics_forget','admin_analytics_summary','report_client_errors','admin_client_errors','release_retention_purge') and (not prosecdef or not (proconfig @> array['search_path=\"\"']))")[0]
check("every Phase 10 entry point is SECURITY DEFINER with empty search_path", sd == "0", sd)
idx = val("select count(*) from pg_indexes where schemaname = 'public' and indexname in ('messages_reply_to_idx','room_messages_user_idx','world_events_owner_idx','moderation_actions_actor_idx')")[0]
check("foreign-key indexes created", idx == "4", idx)

# ---------------------------------------------------------------- analytics
print("== analytics")
inst = str(uuid.uuid4())
now = val("select to_char(now() at time zone 'utc', 'YYYY-MM-DD\"T\"HH24:MI:SS\"Z\"')")[0]
events = [
    {"name": "screen_view", "at": now, "props": {"screen": "/chat/[id]", "message": "secret text", "user_id": A}},
    {"name": "message_send", "at": now, "props": {"kind": "dm", "media": False, "content": "hello there"}},
    {"name": "made_up_event", "at": now, "props": {}},
    {"name": "room_join", "at": "2001-01-01T00:00:00Z", "props": {"venue": "cafe"}},
    {"name": "room_join", "at": now, "props": {"venue": "a free sentence with spaces", "outcome": "ok"}},
    {"name": "perf_sample", "at": now, "props": {"area": "world", "fps": 41.5, "ms": 18}},
]
r, e = js(f"select public.analytics_ingest('{inst}', 'ios', '0.1.0', 'production', '{q(json.dumps(events))}'::jsonb)", C)
check("ingest keeps known events, drops unknown and stale ones", r == {"kept": 4, "dropped": 2}, (r, e))
props = js("select jsonb_object_agg(name, props) from public.analytics_events")[0] or {}
check("undeclared properties are dropped (no text, no user id)", props.get("screen_view") == {"screen": "/chat/[id]"}, props)
check("message_send keeps only kind/media", props.get("message_send") == {"kind": "dm", "media": False}, props)
check("free-text property values are dropped", props.get("room_join") == {"outcome": "ok"}, props)
check("numbers are kept", props.get("perf_sample") == {"area": "world", "fps": 41.5, "ms": 18}, props)
check("no account id is stored anywhere in analytics", val(f"select count(*) from public.analytics_events where props::text like '%{A}%' or props::text like '%{C}%'")[0] == "0")
cols = val("select string_agg(column_name, ',' order by column_name) from information_schema.columns where table_schema='public' and table_name='analytics_events'")[0]
check("analytics table has no user column", "user" not in cols, cols)
r, e = js(f"select public.analytics_ingest('{inst}', 'ios', '0.1.0', 'production', '[]'::jsonb)", role="anon")
check("anon cannot send analytics", "permission denied" in e, (r, e))
big = [{"name": "app_open", "at": now, "props": {}}] * 51
r, e = js(f"select public.analytics_ingest('{inst}', 'ios', '0.1.0', 'production', '{json.dumps(big)}'::jsonb)", C)
check("batches over 50 events are refused", "invalid_input" in e, (r, e))
r, e = js(f"select public.analytics_ingest('{inst}', 'symbian', '0.1.0', 'production', '[]'::jsonb)", C)
check("unknown platform refused", "invalid_input" in e, (r, e))
run(f"update public.chat_limits set max_count = 3 where action = 'analytics_batch'")
for _ in range(3):
    js(f"select public.analytics_ingest('{inst}', 'ios', '0.1.0', 'production', '[]'::jsonb)", D)
r, e = js(f"select public.analytics_ingest('{inst}', 'ios', '0.1.0', 'production', '[]'::jsonb)", D)
check("analytics batches are rate limited per user", "rate_limited" in e, (r, e))
run(f"update public.chat_limits set max_count = 120 where action = 'analytics_batch'")
r, e = js("select public.admin_analytics_summary(7)", C)
check("non-staff cannot read the analytics summary", r == {"error": "forbidden"}, (r, e))
run(f"insert into public.platform_staff(user_id, role) values ('{F}', 'admin')")
r, e = js("select public.admin_analytics_summary(7)", F)
check("admin reads aggregate counts only", r and r["installs"] == 1 and any(x["name"] == "screen_view" for x in r["events"]) and "install_id" not in json.dumps(r), (r, e))
r, e = js(f"select public.analytics_forget('{inst}')", C)
check("opt-out deletes the install's events", r == {"deleted": 4} and val("select count(*) from public.analytics_events")[0] == "0", (r, e))

# ---------------------------------------------------------------- error reports
print("== error reports")
rep = [{"name": "TypeError", "message": "bad token eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NSJ9.abcdefg for x@y.com", "stack": "at f (a.js:1)\nBearer abc.def",
        "fatal": True, "source": "global", "tags": {"route": "/chat"}, "at": now},
       {"name": "", "message": "no name", "source": "x", "at": now}]
r, e = js(f"select public.report_client_errors('{inst}', 'android', '0.1.0', 'production', '{q(json.dumps(rep))}'::jsonb)", C)
check("signed-in error report kept (invalid one skipped)", r == {"kept": 1}, (r, e))
msg = val("select replace(message || ' | ' || stack, E'\\n', ' ') from public.client_error_reports")[0]
check("server scrubs tokens and e-mail addresses again", "eyJ" not in msg and "x@y.com" not in msg and "[token]" in msg and "[email]" in msg and "Bearer [token]" in msg, msg)
anon_inst = str(uuid.uuid4())
one = [{"name": "Error", "message": "boot crash", "source": "global", "fatal": True, "at": now}]
for i in range(20):
    js(f"select public.report_client_errors('{anon_inst}', 'ios', '0.1.0', 'production', '{json.dumps(one)}'::jsonb)", role="anon")
check("signed-out reports accepted (start-up crashes)", val("select count(*) from public.client_error_reports where not signed_in")[0] == "20")
r, e = js(f"select public.report_client_errors('{anon_inst}', 'ios', '0.1.0', 'production', '{json.dumps(one)}'::jsonb)", role="anon")
check("signed-out reports capped per install", "rate_limited" in e, (r, e))
r, e = js("select public.admin_client_errors(7, 50)", C)
check("non-staff cannot read error reports", r == {"error": "forbidden"}, (r, e))
r, e = js("select public.admin_client_errors(7, 50)", F)
check("admin reads grouped errors without install ids", isinstance(r, list) and any(x["count"] == 20 for x in r) and anon_inst not in json.dumps(r), (r, e))

# ---------------------------------------------------------------- account deletion: build a realistic footprint for A
print("== account deletion")
for x, y in ((A, B), (B, A), (A, C), (C, A)):
    val(f"select public.send_friend_request('{y}')", x)
dm, e = val(f"select public.start_direct_conversation('{B}')", A)
check("A has a DM with B", len(dm) == 36, (dm, e))
m1 = str(uuid.uuid4())
js(f"select public.send_message('{dm}', 'text', 'private words from A', '{m1}')", A)
js(f"select public.send_message('{dm}', 'text', 'reply from B', '{uuid.uuid4()}')", B)
grp, e = val(f"select public.create_group('A group', null, array['{B}','{C}']::uuid[])", A)
check("A owns a group with B and C", len(grp) == 36, (grp, e))
val(f"select public.set_group_role('{grp}', '{C}', 'admin')", A)
js(f"select public.send_message('{grp}', 'text', 'group words from A', '{uuid.uuid4()}')", A)
cid, e = val("select (public.create_community('A Club', 'a-club', null, 'social', 'public'))->>'id'", A)
check("A owns a community", len(cid) == 36, (cid, e))
val(f"select public.join_community('{cid}')", D)
val(f"select public.join_community('{cid}')", E)
lonely, e = val("select (public.create_community('Lonely Club', 'lonely-club', null, 'social', 'public'))->>'id'", A)
# a private room costs coins (20270215000000_open_rooms.sql)
run(f"select public._economy_ensure_user('{A}'); select public._wallet_apply('{A}', 500, 'admin_adjustment', null, 'verification-room')")
rid, e = val("select (public.create_room('cafe', 'A Room', 10))->>'room_id'", A)
check("A hosts a room", len(rid) == 36, (rid, e))
js(f"select public.join_room('{rid}')", B)
r, e = js(f"select public.submit_report('user', '{E}', 'spam', 'test', null, null)", A)
check("A has sent a report", r and r.get("id"), (r, e))
run(f"insert into public.platform_staff(user_id, role) values ('{A}', 'moderator')")
js(f"select public.admin_restrict_user('{E}', 'chat', 60, 'test restriction by A', null)", A)
check("A has moderation history as staff", val(f"select count(*) from public.moderation_actions where actor_id = '{A}'")[0] != "0")
js("select public.daily_login_claim()", A)
run(f"insert into storage.objects(bucket_id, name) values ('avatars', '{A}/face.png'), ('profile-covers', '{A}/cover.jpg'),"
    f" ('chat-images', '{dm}/{A}/pic.jpg'), ('chat-images', '{dm}/{B}/bpic.jpg'), ('avatars', '{B}/face.png')")

# Confirmation and access
r, e = js(f"select public.account_delete_begin('{A}', 'wrong name')", role="service_role")
check("deletion needs the username typed back", "confirm_mismatch" in e, (r, e))
r, e = js(f"select public.account_delete_begin('{A}', 'user_ax')", A)
check("the person cannot call the privileged step directly", "permission denied" in e, (r, e))
check("refused attempts change nothing", val(f"select count(*) from public.account_deletions")[0] == "0")

r, e = js(f"select public.account_delete_begin('{A}', '  USER_AX ')", role="service_role")
check("begin accepted (case and spaces ignored)", r and r.get("request_id"), (r, e))
req = r["request_id"] if r else None
objs = sorted((o["bucket"], o["path"]) for o in (r or {}).get("objects", []))
check("begin lists exactly A's files", objs == sorted([("avatars", f"{A}/face.png"), ("profile-covers", f"{A}/cover.jpg"), ("chat-images", f"{dm}/{A}/pic.jpg")]), objs)
check("group handed to its admin (C)", val(f"select role from public.conversation_members where conversation_id = '{grp}' and user_id = '{C}'")[0] == "owner")
check("community handed to the longest member (D)", val(f"select owner_id from public.communities where id = '{cid}'")[0] == D)
check("D is now the community owner role", val(f"select role from public.community_members where community_id = '{cid}' and user_id = '{D}'")[0] == "owner")
check("community without other members is closed", val(f"select closed_at is not null from public.communities where id = '{lonely}'")[0] == "t")
check("hosted room closed", val(f"select status from public.virtual_rooms where id = '{rid}'")[0] == "closed")
check("room participants left", val(f"select count(*) from public.room_participants where room_id = '{rid}' and left_at is null")[0] == "0")
check("A's messages blanked for everyone", val(f"select count(*) from public.messages where sender_id = '{A}' and type <> 'system' and (content is not null or deleted_at is null)")[0] == "0")
check("B's messages untouched", val(f"select count(*) from public.messages where sender_id = '{B}' and content = 'reply from B'")[0] == "1")
check("removal by the system is not logged as a moderator action", val(f"select count(*) from public.moderation_actions where action = 'message_delete' and target_user_id = '{A}'")[0] == "0")

# What the Edge Function does next with the service role: remove the files, delete the auth user.
run(f"delete from storage.objects where (bucket_id, name) in (('avatars', '{A}/face.png'), ('profile-covers', '{A}/cover.jpg'), ('chat-images', '{dm}/{A}/pic.jpg'))")
r, e = js(f"select public.account_delete_finish('{req}', true, 3, null)", role="service_role")
check("finish refuses 'completed' while the auth user still exists", r == {"status": "failed"}, (r, e))
check("that failure is recorded", val(f"select error from public.account_deletions where id = '{req}'")[0] == "auth_user_still_present")
r, e = js(f"select public.account_delete_begin('{A}', 'user_ax')", role="service_role")
req = r["request_id"] if r else None
check("a failed deletion can be retried", req is not None, (r, e))
v, e = val(f"delete from auth.users where id = '{A}'")
check("auth user deletion succeeds (every table cascades or anonymises)", "ERROR" not in e, e)
r, e = js(f"select public.account_delete_finish('{req}', true, 3, null)", role="service_role")
check("deletion recorded as completed", r == {"status": "completed"}, (r, e))
leftovers = []
for t, c in [("profiles", "id"), ("wallets", "user_id"), ("friendships", "requester_id"), ("friendships", "addressee_id"), ("conversation_members", "user_id"),
             ("community_members", "user_id"), ("room_participants", "user_id"), ("platform_staff", "user_id"), ("messages", "sender_id"),
             ("user_reports", "reporter_id"), ("moderation_actions", "actor_id"), ("daily_login_claims", "user_id"), ("rate_events", "user_id")]:
    n = val(f"select count(*) from public.{t} where {c} = '{A}'")[0]
    if n != "0":
        leftovers.append((t, c, n))
check("no row anywhere still points at the deleted account", leftovers == [], leftovers)
check("the moderation history stays, anonymised", val(f"select count(*) from public.moderation_actions where actor_id is null and action like 'restrict%'")[0] != "0")
check("the report A sent stays for review (reporter anonymised)", val("select count(*) from public.user_reports where reporter_id is null")[0] == "1")
check("B still sees the DM thread (A's message blanked)", val(f"select count(*) from public.messages where conversation_id = '{dm}'")[0] in ("2", "3"))
check("B's group keeps working under C", val(f"select count(*) from public.conversation_members where conversation_id = '{grp}' and left_at is null")[0] == "2")
check("B's own files kept", val("select count(*) from storage.objects")[0] == "2")
r, e = js(f"select public.account_delete_begin('{A}', 'user_ax')", role="service_role")
check("a deleted account cannot be deleted twice", "not_found" in e, (r, e))

# ---------------------------------------------------------------- retention
print("== retention")
run("update public.client_error_reports set received_at = now() - interval '100 days' where signed_in")
r, e = js("select public.release_retention_purge()", role="service_role")
check("service role runs the purge", r and r["client_error_reports"] == 1, (r, e))
v, e = val("select public.release_retention_purge()", C)
check("clients cannot run the purge", "permission denied" in e, e)

# ---------------------------------------------------------------- rollback and re-apply
print("== rollback")
e = apply(DOWN, "rollback")
check("rollback runs", "ERROR" not in e, e)
check("rollback removed the Phase 10 tables", val("select count(*) from pg_class where relname in ('account_deletions','analytics_events','client_error_reports','analytics_schema') and relnamespace='public'::regnamespace")[0] == "0")
check("rollback removed the indexes", val("select count(*) from pg_indexes where indexname = 'messages_reply_to_idx'")[0] == "0")
r, e = js("select public.admin_dashboard()", F)
check("Phase 9 still works after the rollback", r and r.get("role") == "admin", (r, e))
e = apply(NEW)
check("re-apply after rollback", "ERROR" not in e, e)
for m in ON_TOP:
    e = apply(m)
    check(f"{m} applies on top", "ERROR" not in e, e)

print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
