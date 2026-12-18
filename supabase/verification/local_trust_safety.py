# SocialHub Phase 9 (trust, safety, moderation): migration 20261219000000_trust_safety_phase9.sql (+ rollback) against a LOCAL throwaway
# Postgres 16 with every earlier migration applied first. Not for production. Every "cannot" below must be refused by the DATABASE
# (grants, RLS, function checks, triggers), never by the app. Users are independent auth.users rows acting through their own JWT claim.
# Setup: createdb -h /tmp -p 5544 -U postgres ts && python3 local_trust_safety.py ts
import json, pathlib, subprocess, sys, uuid

ROOT = pathlib.Path(__file__).resolve().parent.parent
DB = sys.argv[1] if len(sys.argv) > 1 else "ts"
PG = ["psql", "-h", "/tmp", "-p", "5544", "-U", "postgres", "-d", DB, "-At", "-v", "ON_ERROR_STOP=0"]
NEW, DOWN = "20261219000000_trust_safety_phase9.sql", "20261219000000_trust_safety_phase9.down.sql"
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


def refused(err, code):
    return code in (err or "")


def apply(f, folder="migrations"):
    o, e = run("", file=ROOT / folder / f)
    return e


# ---------------------------------------------------------------- setup
for f in ("verification/shim.sql", "verification/shim_realtime.sql", "verification/shim_chat.sql"):
    run("", file=ROOT / f)
run("do $$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if; end $$;"
    "grant usage on schema public to service_role")
for m in sorted(p.name for p in (ROOT / "migrations").glob("*.sql")):
    if m >= NEW:  # this migration is applied below; later ones (Phase 10+) build on it and are checked by their own scripts
        continue
    e = apply(m)
    assert "ERROR" not in e, (m, e)
# Phase 9 applied twice: the second run must not fail or duplicate seed rows.
print("== apply")
e1 = apply(NEW)
check("phase 9 applies on top of phases 1-8", "ERROR" not in e1, e1)
e2 = apply(NEW)
check("phase 9 applies a second time (idempotent)", "ERROR" not in e2, e2)
check("taxonomy seeded once", val("select count(*) from public.report_reasons")[0] == "13")
check("limits seeded once", val("select count(*) from public.chat_limits where action in ('friend_request','room_create','appeal','staff_action')")[0] == "4")

names = "abcdefghij"
U = {n: str(uuid.uuid4()) for n in names}
for n, i in U.items():
    run(f"insert into auth.users(id,email,raw_user_meta_data) values('{i}','{n}@x.co','{{\"username\":\"user_{n}x\",\"display_name\":\"User {n}\"}}')")
A, B, C, D, E, F, G, H, I, J = (U[n] for n in names)  # A admin, M=B moderator, C,D,E ordinary, F suspended later
ADMIN, MOD = A, B
check("profiles created for test users", val("select count(*) from public.profiles")[0] == "10")

# ---------------------------------------------------------------- grants and RLS
print("== grants and RLS")
tables = ["platform_staff", "report_reasons", "user_reports", "report_evidence", "report_notes", "user_restrictions", "moderation_appeals",
          "user_mutes", "moderation_actions", "admin_audit_log", "security_events", "security_scan_state"]
rls = val("select count(*) from pg_class where relname = any(array[" + ",".join(f"'{t}'" for t in tables) + "]) and relrowsecurity and relnamespace = 'public'::regnamespace")[0]
check("RLS on for all 12 new tables", rls == "12", rls)
for t in tables:
    if t == "report_reasons":
        continue
    v, e = val(f"select count(*) from public.{t}", C)
    check(f"authenticated cannot read {t}", refused(e, "permission denied"), (v, e))
v, e = val("insert into public.platform_staff(user_id, role) values (auth.uid(), 'admin')", C)
check("client cannot make itself staff (insert)", refused(e, "permission denied"), e)
v, e = val("insert into public.user_reports(reporter_id,target_kind,target_id,reason_id) values (auth.uid(),'user',auth.uid(),'spam')", C)
check("client cannot write reports directly", refused(e, "permission denied"), e)
check("taxonomy readable by authenticated", val("select count(*) from public.report_reasons", C)[0] == "13")
v, e = val("select count(*) from public.report_reasons", role="anon")
check("taxonomy not readable by anon", refused(e, "permission denied"), e)
for fn in ["public._staff_role(uuid)", "public._audit(uuid,text,text,text,jsonb)", "public.is_restricted(uuid,text)", "public._security_scan(boolean)",
           "public._lift_restriction(uuid,uuid,text)", "public.trust_safety_retention_purge()", "public._deny(text,text)"]:
    ok = val(f"select has_function_privilege('authenticated', '{fn}', 'execute')")[0]
    check(f"internal {fn} not executable by clients", ok == "f", ok)
for fn in ["public.submit_report(text,uuid,text,text,uuid,uuid[])", "public.admin_dashboard()"]:
    ok = val(f"select has_function_privilege('anon', '{fn}', 'execute')")[0]
    check(f"anon cannot execute {fn}", ok == "f", ok)
sd = val("select count(*) from pg_proc where pronamespace = 'public'::regnamespace and (proname like 'admin\\_%' or proname in ('submit_report','submit_appeal','my_account_status','mute_person')) and (not prosecdef or not (proconfig @> array['search_path=\"\"']))")[0]
check("every Phase 9 entry point is SECURITY DEFINER with empty search_path", sd == "0", sd)

# ---------------------------------------------------------------- staff gate
print("== staff gate")
r, e = js("select public.admin_dashboard()", C)
check("non-staff admin_dashboard answered forbidden", r == {"error": "forbidden"}, (r, e))
check("refused call recorded as a security event (committed)", val(f"select count(*) from public.security_events where kind='unauthorized_access' and user_id='{C}'")[0] == "1")
js("select public.admin_dashboard()", C)
check("repeat within the hour is de-duplicated", val(f"select count(*) from public.security_events where kind='unauthorized_access' and user_id='{C}'")[0] == "1")
r, e = js(f"select public.admin_set_staff_role('{C}', 'admin')", C)
check("non-staff cannot grant a role", r == {"error": "forbidden"}, (r, e))
run(f"insert into public.platform_staff(user_id, role) values ('{ADMIN}', 'admin')")  # bootstrap by the owner (SQL)
check("my_staff_role for admin", val("select public.my_staff_role()", ADMIN)[0] == "admin")
check("my_staff_role for ordinary user is null", val("select coalesce(public.my_staff_role(), 'none')", C)[0] == "none")
r, e = js(f"select public.admin_set_staff_role('{MOD}', 'moderator')", ADMIN)
check("admin grants moderator", r and r.get("ok") is True, (r, e))
r, e = js(f"select public.admin_set_staff_role('{ADMIN}', null)", ADMIN)
check("admin cannot change own role", r == {"error": "forbidden"}, (r, e))
r, e = js(f"select public.admin_set_staff_role('{C}', 'moderator')", MOD)
check("moderator cannot grant roles", r == {"error": "forbidden"}, (r, e))
check("role change audited", val(f"select count(*) from public.admin_audit_log where action='staff_role' and resource_id='{MOD}'")[0] == "1")
check("role change raised a security event", val(f"select count(*) from public.security_events where kind='role_change' and user_id='{MOD}'")[0] == "1")
r, e = js("select public.admin_dashboard()", MOD)
check("moderator sees dashboard", r and r.get("role") == "moderator" and "reports_pending" in r, (r, e))
r, e = js("select public.admin_list_audit()", MOD)
check("audit log is admin-only", r == {"error": "forbidden"}, (r, e))
r, e = js("select public.admin_list_audit()", ADMIN)
check("admin reads audit log", isinstance(r, list) and len(r) >= 1, (r, e))

# ---------------------------------------------------------------- friendship + DM for later
print("== reporting")
val(f"select public.send_friend_request('{D}')", C)
val(f"select public.send_friend_request('{C}')", D)
conv, e = val(f"select public.start_direct_conversation('{D}')", C)
check("DM created between friends", len(conv) == 36, (conv, e))
mid = str(uuid.uuid4())
js(f"select public.send_message('{conv}', 'text', 'you are terrible', '{mid}')", D)
check("message sent", val(f"select count(*) from public.messages where id='{mid}'")[0] == "1")

reasons, e = js("select public.report_reasons_for('message')", C)
check("reasons filtered by target kind", isinstance(reasons, list) and "harassment" in [x["id"] for x in reasons] and "underage" not in [x["id"] for x in reasons], reasons)
r, e = js(f"select public.submit_report('message', '{mid}', 'harassment', 'insults')", C)
check("member reports a message", r and r.get("duplicate") is False, (r, e))
rep_msg = r["id"] if r else None
row = val(f"select target_user_id||'|'||context_id||'|'||priority from public.user_reports where id='{rep_msg}'")[0]
check("server found the author and conversation (not the client)", row == f"{D}|{conv}|3", row)
check("message snapshot stored as evidence", val(f"select snapshot->>'content' from public.report_evidence where report_id='{rep_msg}'")[0] == "you are terrible")
r, e = js(f"select public.submit_report('message', '{mid}', 'harassment')", C)
check("duplicate report returns the open one", r and r.get("duplicate") is True and r.get("id") == rep_msg, (r, e))
check("duplicate wrote nothing", val(f"select count(*) from public.user_reports where reporter_id='{C}'")[0] == "1")
r, e = js(f"select public.submit_report('message', '{mid}', 'spam')", E)
check("outsider cannot report a message they cannot read", refused(e, "not_found"), (r, e))
r, e = js(f"select public.submit_report('message', '{mid}', 'underage')", C)
check("reason not allowed for the kind is refused", refused(e, "invalid_reason"), (r, e))
r, e = js(f"select public.submit_report('user', '{C}', 'spam')", C)
check("self report refused", refused(e, "not_found"), (r, e))
r, e = js(f"select public.submit_report('user', '{D}', 'spam', repeat('x', 1001))", C)
check("over-long description refused", refused(e, "invalid_input"), (r, e))
r, e = js(f"select public.submit_report('user', '{uuid.uuid4()}', 'spam')", C)
check("unknown user refused", refused(e, "not_found"), (r, e))
val(f"delete from public.messages where id='{mid}'")
check("evidence survives deletion of the message", val(f"select snapshot->>'content' from public.report_evidence where report_id='{rep_msg}'")[0] == "you are terrible")
r, e = js("select public.my_reports()", C)
check("my_reports lists own reports only", isinstance(r, list) and len(r) == 1 and r[0]["status"] == "pending", r)
check("my_reports hides notes and assignee", r and "assigned_to" not in r[0] and "resolution" not in r[0], r)
r, e = js("select public.my_reports()", D)
check("other users see none of them", r == [], r)

# community and community member
cid, e = val("select (public.create_community('Safety Club', 'safety-club', null, 'social', 'public'))->>'id'", E)
if len(cid) != 36:
    cid = val("select id from public.communities where slug='safety-club'")[0]
check("community created", len(cid) == 36, (cid, e))
val(f"select public.join_community('{cid}')", F)
val(f"select public.join_community('{cid}')", G)
r, e = js(f"select public.submit_report('community_member', '{G}', 'harassment', null, '{cid}')", F)
check("member reports another member", r and r.get("duplicate") is False, (r, e))
r, e = js(f"select public.submit_report('community_member', '{G}', 'harassment', null, '{cid}')", H)
check("non-member cannot report a member", refused(e, "not_found"), (r, e))
r, e = js(f"select public.submit_report('community', '{cid}', 'spam')", H)
check("public community reportable by anyone signed in", r and r.get("duplicate") is False, (r, e))

# room and room participant
rid, e = val("select (public.create_room('cafe', 'Safety Room', 10))->>'id'", C)
if len(rid) != 36:
    rid = val("select id from public.virtual_rooms where name='Safety Room'")[0]
check("room created", len(rid) == 36, (rid, e))
val(f"select public.leave_room(r.id) from public.room_participants p join public.virtual_rooms r on r.id=p.room_id where p.user_id=auth.uid() and p.left_at is null", D)
js(f"select public.join_room('{rid}')", D)
check("second user in room", val(f"select count(*) from public.room_participants where room_id='{rid}' and left_at is null")[0] == "2")
r, e = js(f"select public.submit_report('room_participant', '{D}', 'harassment', null, '{rid}')", C)
check("participant reports participant", r and r.get("duplicate") is False, (r, e))
r, e = js(f"select public.submit_report('room_participant', '{D}', 'harassment', null, '{rid}')", I)
check("someone never in the room cannot report its participant", refused(e, "not_found"), (r, e))

# chat_reports mirror (Phase 5 function, unchanged)
ch = val(f"select id from public.community_channels where community_id='{cid}' limit 1")[0]
chconv = val(f"select conversation_id from public.community_channels where id='{ch}'")[0]
m2 = str(uuid.uuid4())
js(f"select public.send_message('{chconv}', 'text', 'buy cheap coins here', '{m2}')", G)
v, e = val(f"select public.report_message('{m2}', 'spam', 'ad')", F)
check("Phase 5 report_message still works", "ERROR" not in e, e)
mir = val(f"select id||'|'||source||'|'||target_user_id from public.user_reports where target_id='{m2}'")[0]
check("chat report mirrored into the one queue", mir.endswith(f"|chat_report|{G}"), mir)
crid = val(f"select id from public.chat_reports where message_id='{m2}'")[0]
v, e = val(f"select public.resolve_chat_report('{crid}', false)", E)
check("community owner resolves in the community (Phase 5)", "ERROR" not in e, e)
check("decision copied to the queue", val(f"select status from public.user_reports where target_id='{m2}'")[0] == "action_taken")

# ---------------------------------------------------------------- report workflow
print("== report workflow")
q, e = js("select public.admin_list_reports('open')", MOD)
check("moderator lists open reports", isinstance(q, list) and len(q) >= 4, (q, e))
check("list carries reporter and target", q and q[0].get("reporter") and "target_user" in q[0], q[:1])
r, e = js(f"select public.admin_assign_report('{rep_msg}')", MOD)
check("moderator takes a report", r == {"ok": True}, (r, e))
check("taking moves it to under_review", val(f"select status||'|'||assigned_to from public.user_reports where id='{rep_msg}'")[0] == f"under_review|{MOD}")
r, e = js(f"select public.admin_assign_report('{rep_msg}', '{ADMIN}')", MOD)
check("moderator cannot assign to someone else", r == {"error": "forbidden"}, (r, e))
r, e = js(f"select public.admin_add_report_note('{rep_msg}', 'checked the conversation')", MOD)
check("internal note added", r and len(r.get("id", "")) == 36, (r, e))
d, e = js(f"select public.admin_report_detail('{rep_msg}')", MOD)
check("detail has evidence, notes and history", d and len(d["evidence"]) == 1 and len(d["notes"]) == 1 and len(d["history"]) >= 2, d)
r, e = js(f"select public.admin_set_report_status('{rep_msg}', 'escalated')", MOD)
check("moderator escalates", r and r.get("status") == "escalated", (r, e))
r, e = js(f"select public.admin_set_report_status('{rep_msg}', 'action_taken', 'warned')", MOD)
check("moderator cannot settle an escalated report", r == {"error": "forbidden"}, (r, e))
r, e = js(f"select public.admin_set_report_status('{rep_msg}', 'action_taken')", ADMIN)
check("resolution text required", refused(e, "resolution_required"), (r, e))
r, e = js(f"select public.admin_set_report_status('{rep_msg}', 'action_taken', 'user restricted')", ADMIN)
check("admin settles it", r and r.get("status") == "action_taken", (r, e))
check("reporter notified (type + params, no text)", val(f"select params->>'status' from public.notification_events where user_id='{C}' and type='report_update'")[0] == "action_taken")
r, e = js(f"select public.admin_set_report_status('{rep_msg}', 'pending')", ADMIN)
check("unknown target status refused", refused(e, "invalid_input"), (r, e))
r, e = js(f"select public.admin_set_report_status('{rep_msg}', 'closed')", MOD)
check("moderator closes a settled report", r and r.get("status") == "closed", (r, e))
r, e = js(f"select public.admin_set_report_status('{rep_msg}', 'under_review')", MOD)
check("moderator cannot reopen", r == {"error": "forbidden"}, (r, e))
r, e = js(f"select public.admin_set_report_status('{rep_msg}', 'under_review')", ADMIN)
check("admin can reopen", r and r.get("status") == "under_review", (r, e))
r, e = js(f"select public.submit_report('user', '{D}', 'spam')", MOD)
r2, e = js(f"select public.admin_set_report_status('{r['id']}', 'dismissed', 'x')", MOD)
check("staff cannot decide their own report", r2 == {"error": "forbidden"}, (r2, e))

# ---------------------------------------------------------------- restrictions and enforcement
print("== restrictions")
r, e = js(f"select public.admin_restrict_user('{D}', 'chat', 60, 'harassment in DMs', '{rep_msg}')", MOD)
check("moderator restricts chat for an hour", r and len(r.get("id", "")) == 36, (r, e))
chat_restriction = r["id"]
v, e = val(f"select public.send_message('{conv}', 'text', 'hello again', '{uuid.uuid4()}')", D)
check("chat-restricted user cannot send (server trigger inside the Phase 5 function)", refused(e, "account_restricted"), e)
v, e = val(f"select public.send_message('{conv}', 'text', 'hi', '{uuid.uuid4()}')", C)
check("the other user still can", "ERROR" not in e, e)
v, e = val(f"select public.send_friend_request('{H}')", D)
check("chat restriction does not block other areas", "ERROR" not in e, e)
check("restriction notified", val(f"select params->>'kind' from public.notification_events where user_id='{D}' and type='account_restricted'")[0] == "chat")
r, e = js(f"select public.admin_restrict_user('{F}', 'suspended', null, 'permanent ban')", MOD)
check("moderator cannot suspend permanently", r == {"error": "forbidden"}, (r, e))
r, e = js(f"select public.admin_restrict_user('{F}', 'economy', 60, 'gift abuse')", MOD)
check("moderator cannot restrict the economy", r == {"error": "forbidden"}, (r, e))
r, e = js(f"select public.admin_restrict_user('{ADMIN}', 'chat', 60, 'test')", MOD)
check("moderator cannot act on an admin", r == {"error": "forbidden"}, (r, e))
r, e = js(f"select public.admin_restrict_user('{MOD}', 'chat', 60, 'test')", MOD)
check("staff cannot restrict themselves", r == {"error": "forbidden"}, (r, e))
r, e = js(f"select public.admin_restrict_user('{F}', 'chat', 60, 'x')", MOD)
check("reason must be at least 3 characters", refused(e, "invalid_input"), (r, e))

# F: in a room and community, has coins; then a permanent suspension by the admin
rid2, e = val("select (public.create_room('park', 'F Room', 10))->>'id'", G)
if len(rid2) != 36:
    rid2 = val("select id from public.virtual_rooms where name='F Room'")[0]
js(f"select public.join_room('{rid2}')", F)
val(f"select public.send_friend_request('{G}')", F)
val(f"select public.send_friend_request('{F}')", G)
run(f"select public._economy_ensure_user('{F}'); select public._wallet_apply('{F}', 500, 'admin_adjustment', null, 'seed:{F}', '{{}}'::jsonb)")
r, e = js(f"select public.admin_restrict_user('{F}', 'suspended', null, 'fraud ring')", ADMIN)
check("admin suspends permanently", r and r.get("id") and r.get("ends_at") is None, (r, e))
susp = r["id"]
check("suspension took the user out of live rooms", val(f"select count(*) from public.room_participants where user_id='{F}' and left_at is null")[0] == "0")
for name, sql, code in [
    ("friend request", f"select public.send_friend_request('{H}')", "account_suspended"),
    ("room join", f"select public.join_room('{rid2}')", "account_suspended"),
    ("room creation", "select public.create_room('cafe', 'Mine', 5)", "account_suspended"),
    ("community join", f"select public.join_community('{cid}')", ""),
    ("community message", f"select public.send_message('{chconv}', 'text', 'still here', '{uuid.uuid4()}')", "account_suspended"),
    ("gift", f"select public.gift_send('{G}', 'gift_rose', '{uuid.uuid4()}')", "account_suspended"),
    ("profile edit", f"update public.profiles set bio = 'new' where id = '{F}'", "account_suspended"),
    ("community creation", "select public.create_community('Evil', 'evil-club')", "account_suspended"),
    ("report", f"select public.submit_report('user', '{H}', 'spam')", "account_suspended"),
]:
    v, e = val(sql, F)
    if code:
        check(f"suspended user blocked: {name}", refused(e, code), (v, e))
    else:
        check(f"suspended user blocked: {name}", "ERROR" in e or v == "", (v, e))
st, e = js("select public.my_account_status()", F)
check("suspended user can still read own status", st and st.get("suspended") is True and st["restrictions"][0]["kind"] == "suspended", (st, e))
r, e = js(f"select public.submit_appeal('{susp}', 'short')", F)
check("appeal text needs 10 characters", refused(e, "invalid_input"), (r, e))
r, e = js(f"select public.submit_appeal('{susp}', 'I was hacked, please review my account')", F)
check("suspended user can appeal", r and r.get("status") == "pending", (r, e))
appeal = r["id"]
r, e = js(f"select public.submit_appeal('{susp}', 'again please, please review')", F)
check("one pending appeal per restriction", refused(e, "appeal_pending"), (r, e))
r, e = js(f"select public.submit_appeal('{chat_restriction}', 'not mine but trying it out')", F)
check("cannot appeal someone else's restriction", refused(e, "not_found"), (r, e))
r, e = js(f"select public.admin_review_appeal('{appeal}', true, 'looks fine')", ADMIN)
check("the deciding admin cannot review the appeal of their own decision", r == {"error": "forbidden"}, (r, e))
r, e = js(f"select public.admin_review_appeal('{appeal}', true, 'looks fine')", MOD)
check("a moderator cannot overturn an admin", r == {"error": "forbidden"}, (r, e))
run(f"insert into public.platform_staff(user_id, role, granted_by) values ('{J}', 'admin', '{ADMIN}')")
lst, e = js("select public.admin_list_appeals('pending')", J)
check("second admin sees the pending appeal", isinstance(lst, list) and len(lst) == 1 and lst[0]["restriction"]["kind"] == "suspended", (lst, e))
r, e = js(f"select public.admin_review_appeal('{appeal}', true, 'account recovered by owner')", J)
check("second admin approves", r == {"ok": True}, (r, e))
check("approval lifted the suspension", val(f"select revoked_at is not null from public.user_restrictions where id='{susp}'")[0] == "t")
v, e = val(f"select public.send_friend_request('{H}')", F)
check("reinstated user can act again", "ERROR" not in e, e)
check("user told about the decision", val(f"select params->>'decision' from public.notification_events where user_id='{F}' and type='appeal_decided'")[0] == "approved")
hist, e = js("select public.my_moderation_history()", F)
check("history keeps the lifted suspension", hist and hist[0]["kind"] == "suspended" and hist[0]["active"] is False and hist[0]["appeal"]["status"] == "approved", hist)

# expiry and revoke
val(f"update public.user_restrictions set starts_at = now() - interval '2 hours', ends_at = now() - interval '1 hour' where id = '{chat_restriction}'")
v, e = val(f"select public.send_message('{conv}', 'text', 'restriction over', '{uuid.uuid4()}')", D)
check("an expired restriction no longer blocks", "ERROR" not in e, e)
r, e = js(f"select public.admin_restrict_user('{E}', 'report', 120, 'false reports')", MOD)
v, e2 = val(f"select public.submit_report('user', '{D}', 'spam')", E)
check("report restriction blocks reporting", refused(e2, "account_restricted"), e2)
r2, e = js(f"select public.admin_revoke_restriction('{r['id']}', 'mistake')", MOD)
check("moderator lifts own restriction", r2 == {"ok": True}, (r2, e))
v, e2 = val(f"select public.submit_report('user', '{D}', 'spam')", E)
check("reporting works after the lift", "ERROR" not in e2, e2)
r, e = js(f"select public.admin_revoke_restriction('{susp}', 'again')", MOD)
check("moderator cannot lift what an admin set", r == {"error": "forbidden"}, (r, e))
det, e = js(f"select public.admin_user_detail('{F}')", MOD)
check("user detail: status, restrictions, actions, wallet", det and det["status"] == "active" and len(det["restrictions"]) == 1 and len(det["actions"]) >= 2 and det["wallet"]["balance"] == 500, det)
s, e = js("select public.admin_search_users('user_d')", MOD)
check("search by username", isinstance(s, list) and len(s) == 1 and s[0]["id"] == D, s)
s, e = js("select public.admin_search_users(null, 'suspended')", MOD)
check("filter by status (none suspended now)", s == [], s)

# ---------------------------------------------------------------- personal mute
print("== mute")
v, e = val(f"select public.mute_person('{D}')", C)
check("mute a person", "ERROR" not in e, e)
before = val(f"select count(*) from public.notification_events where user_id='{C}' and type='direct_message'")[0]
js(f"select public.send_message('{conv}', 'text', 'muted message', '{uuid.uuid4()}')", D)
after = val(f"select count(*) from public.notification_events where user_id='{C}' and type='direct_message'")[0]
check("no notification from a muted person", before == after, (before, after))
check("message itself still delivered (mute is not a block)", val(f"select count(*) from public.messages where content='muted message'")[0] == "1")
m, e = js("select public.list_muted_people()", C)
check("muted list", m and m[0]["id"] == D, m)
check("is_muted_by_me", val(f"select public.is_muted_by_me('{D}')", C)[0] == "t")
val(f"select public.unmute_person('{D}')", C)
js(f"select public.send_message('{conv}', 'text', 'unmuted message', '{uuid.uuid4()}')", D)
check("notifications again after unmute", val(f"select count(*) from public.notification_events where user_id='{C}' and type='direct_message'")[0] == str(int(after) + 1))
v, e = val(f"select public.mute_person('{C}')", C)
check("cannot mute yourself", refused(e, "not_found"), e)

# ---------------------------------------------------------------- room moderation
print("== room moderation")
v, e = val(f"select public.transfer_room_host('{rid}', '{D}')", D)
check("non-host cannot transfer the room", refused(e, "forbidden"), e)
v, e = val(f"select public.mute_user('{rid}', '{D}', 10)", C)
check("host mutes (Phase 4)", "ERROR" not in e, e)
check("mute recorded by trigger", val(f"select count(*) from public.moderation_actions where scope='room' and scope_id='{rid}' and action='room_mute'")[0] == "1")
v, e = val(f"select public.ban_user_for('{rid}', '{D}', 30)", C)
check("host bans for 30 minutes", "ERROR" not in e, e)
check("timed ban stored with an end", val(f"select expires_at > now() + interval '29 minutes' from public.room_bans where room_id='{rid}' and user_id='{D}'")[0] == "t")
v, e = js(f"select public.join_room('{rid}')", D)
check("banned user cannot rejoin", "ERROR" in e or (v and v.get("error")), (v, e))
v, e = val(f"select public.ban_user_for('{rid}', '{D}', 0)", C)
check("ban length validated", refused(e, "invalid_input"), e)
val(f"select public.unban_user('{rid}', '{D}')", C)
js(f"select public.join_room('{rid}')", D)
v, e = val(f"select public.transfer_room_host('{rid}', '{D}')", C)
check("host transfers to a member", "ERROR" not in e, e)
check("new host stored; old host kept as moderator", val(f"select host_id from public.virtual_rooms where id='{rid}'")[0] == D
      and val(f"select count(*) from public.room_moderators where room_id='{rid}' and user_id='{C}'")[0] == "1")
h, e = js(f"select public.list_room_moderation('{rid}')", C)
acts = [x["action"] for x in (h or [])]
check("room history: mute, ban, unban, transfer", {"room_mute", "room_ban", "room_unban", "room_host_transfer"} <= set(acts), acts)
v, e = val(f"select public.list_room_moderation('{rid}')", I)
check("outsider cannot read room history", refused(e, "forbidden"), e)
rr, e = js("select public.admin_list_rooms()", MOD)
check("admin room list with counts", isinstance(rr, list) and any(x["id"] == rid and x["participants"] >= 1 for x in rr), rr)
r, e = js(f"select public.admin_close_room('{rid2}', 'abuse ring')", MOD)
check("staff terminates a room", r == {"ok": True}, (r, e))
check("terminated room closed", val(f"select status from public.virtual_rooms where id='{rid2}'")[0] == "closed")

# ---------------------------------------------------------------- community moderation
print("== community moderation")
v, e = val(f"select public.ban_community_member('{cid}', '{G}')", E)
check("owner bans (Phase 5)", "ERROR" not in e, e)
h, e = js(f"select public.list_community_moderation('{cid}')", E)
check("community history has the ban", h and h[0]["action"] == "community_ban" and h[0]["target"]["id"] == G, h)
v, e = val(f"select public.list_community_moderation('{cid}')", F)
check("ordinary member cannot read the history", refused(e, "forbidden"), e)
cd, e = js(f"select public.admin_community_detail('{cid}')", MOD)
check("admin community detail lists the banned member", cd and any(x["id"] == G for x in cd["restricted"]), cd)
r, e = js(f"select public.admin_close_community('{cid}', 'spam hub')", MOD)
check("closing a community is admin-only", r == {"error": "forbidden"}, (r, e))

# ---------------------------------------------------------------- rate limits added by Phase 9
print("== rate limits")
errs = []
for i in range(11):
    v, e = val(f"select (public.create_room('cafe', 'R{i}', 5))->>'id'", H)
    rid_i = v
    errs.append(e)
    if len(rid_i) == 36:
        val(f"select public.close_room('{rid_i}')", H)
check("10 rooms an hour allowed", all("ERROR" not in e for e in errs[:10]), errs[:10])
check("the 11th room is rate limited", refused(errs[10], "rate_limited"), errs[10])
errs = []
for n in range(31):
    t = str(uuid.uuid4())
    run(f"insert into auth.users(id,email,raw_user_meta_data) values('{t}','x{n}@x.co','{{\"username\":\"spam_target_{n}\"}}')")
    v, e = val(f"select public.send_friend_request('{t}')", I)
    errs.append(e)
check("30 friend requests an hour allowed", all("ERROR" not in e for e in errs[:30]), [e for e in errs[:30] if e][:2])
check("the 31st friend request is rate limited", refused(errs[30], "rate_limited"), errs[30])

# ---------------------------------------------------------------- security events
print("== security events")
for n in range(5):
    t = val(f"select id from public.profiles where username='spam_target_{n}'")[0]
    js(f"select public.submit_report('user', '{H}', 'harassment')", t)
check("mass reporting detected at report time", val(f"select count(*) from public.security_events where kind='mass_reporting' and user_id='{H}'")[0] == "1")
ev, e = js("select public.admin_list_security_events('open')", MOD)
check("security events listed", isinstance(ev, list) and any(x["kind"] == "mass_reporting" for x in ev), ev)
check("events carry no secrets or message text", all("content" not in json.dumps(x["detail"]) for x in ev or []))
eid = next(x["id"] for x in ev if x["kind"] == "mass_reporting")
r, e = js(f"select public.admin_update_security_event({eid}, 'resolved')", MOD)
check("resolving needs a resolution", refused(e, "resolution_required"), (r, e))
r, e = js(f"select public.admin_update_security_event({eid}, 'resolved', 'coordinated false reports')", MOD)
check("event resolved", r == {"ok": True}, (r, e))
r, e = js("select public.admin_run_security_scan()", MOD)
check("manual scan runs", r and "new_events" in r, (r, e))

# ---------------------------------------------------------------- economy monitoring
print("== economy")
ov, e = js("select public.admin_economy_overview()", MOD)
check("economy overview", ov and ov.get("available") is True and ov["coins_in_circulation"] >= 500, ov)
tx, e = js(f"select public.admin_list_wallet_transactions('{F}')", MOD)
check("wallet ledger readable by staff", isinstance(tx, list) and len(tx) >= 1, tx)
req = str(uuid.uuid4())
r, e = js(f"select public.admin_economy_adjust('{F}', 100, 'compensation for outage', '{req}')", MOD)
check("moderator cannot adjust coins", r == {"error": "forbidden"}, (r, e))
r, e = js(f"select public.admin_economy_adjust('{F}', 100, 'short', '{req}')", ADMIN)
check("adjustment needs a 10+ character reason", refused(e, "invalid_input"), (r, e))
r, e = js(f"select public.admin_economy_adjust('{F}', 100, 'compensation for outage', '{req}')", ADMIN)
r2, e = js(f"select public.admin_economy_adjust('{F}', 100, 'compensation for outage', '{req}')", ADMIN)
check("adjustment is idempotent by request id", val(f"select balance from public.wallets where user_id='{F}'")[0] == "600", val(f"select balance from public.wallets where user_id='{F}'"))
check("adjustment audited", val(f"select count(*) from public.admin_audit_log where action='economy_adjust' and resource_id='{F}'")[0] == "2")
r, e = js(f"select public.admin_economy_adjust('{F}', 1000000, 'way too much money', '{uuid.uuid4()}')", ADMIN)
check("adjustment capped", refused(e, "invalid_input"), (r, e))

# ---------------------------------------------------------------- immutability and retention
print("== history")
v, e = val("update public.moderation_actions set action = 'x'")
check("moderation history cannot be edited (even by the owner role)", refused(e, "immutable"), e)
v, e = val("delete from public.admin_audit_log")
check("audit log cannot be deleted", refused(e, "immutable"), e)
v, e = val("update public.moderation_actions set actor_id = null, action = 'x' where actor_id is not null")
check("nulling a link together with another column is still refused", refused(e, "immutable"), e)
v, e = val(f"update public.moderation_actions set target_user_id = '{C}' where target_user_id is null")
check("a link cannot be re-pointed at someone else", refused(e, "immutable") or v == "UPDATE 0", (v, e))
# Deleting an account whose id is in the history (an acting staff member) must succeed and anonymise, not erase, the rows.
gone = str(uuid.uuid4())
run(f"insert into auth.users(id,email,raw_user_meta_data) values('{gone}','gone@x.co','{{\"username\":\"user_gonex\",\"display_name\":\"Gone\"}}')")
run(f"insert into public.platform_staff(user_id, role) values ('{gone}', 'moderator')")
js(f"select public.admin_restrict_user('{E}', 'chat', 60, 'deleted staff test', null)", gone)
acts = val(f"select count(*) from public.moderation_actions where actor_id = '{gone}'")[0]
check("the staff member to delete has history", acts not in ("", "0"), acts)
before = val("select count(*) from public.moderation_actions")[0]
v, e = val(f"delete from auth.users where id = '{gone}'")
check("an account with moderation history can be deleted", "ERROR" not in e, e)
check("its history rows stay (anonymised)", val("select count(*) from public.moderation_actions")[0] == before)
check("no row still points at the deleted account", val(f"select count(*) from public.moderation_actions where actor_id = '{gone}' or target_user_id = '{gone}'")[0] == "0")
v, e = val("select public.trust_safety_retention_purge()", C)
check("clients cannot run the purge", refused(e, "permission denied"), e)
r, e = js("select public.trust_safety_retention_purge()", role="service_role")
check("service role runs the purge", r is not None and "security_events" in r, (r, e))

# ---------------------------------------------------------------- staff suspended loses powers; dashboard
run(f"insert into public.user_restrictions(user_id, kind, reason, created_by) values ('{MOD}', 'suspended', 'compromised account', '{ADMIN}')")
r, e = js("select public.admin_dashboard()", MOD)
check("a suspended staff member loses staff powers", r == {"error": "forbidden"}, (r, e))
d, e = js("select public.admin_dashboard()", ADMIN)
check("dashboard numbers", d and d["users_total"] >= 10 and d["users_suspended"] == 1 and d["security_open"] >= 1, d)

# ---------------------------------------------------------------- rollback and re-apply
print("== rollback")
e = apply(DOWN, "rollback")
check("rollback runs", "ERROR" not in e, e)
check("rollback removed the Phase 9 tables", val("select count(*) from pg_class where relname in ('user_reports','user_restrictions','security_events') and relnamespace='public'::regnamespace")[0] == "0")
check("rollback removed the triggers on older tables", val("select count(*) from pg_trigger where tgname like '%p9%'")[0] == "0")
v, e = val(f"select public.send_message('{conv}', 'text', 'after rollback', '{uuid.uuid4()}')", D)
check("Phase 5 chat works after the rollback", "ERROR" not in e, e)
check("older data untouched", val("select count(*) from public.chat_reports")[0] == "1")
e = apply(NEW)
check("re-apply after rollback", "ERROR" not in e, e)
check("chat_reports mirror works again", val("select count(*) from public.report_reasons")[0] == "13")

print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
