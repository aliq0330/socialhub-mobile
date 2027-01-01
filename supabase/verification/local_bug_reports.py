# Reports of problems: 20270329000000_bug_reports.sql (+ rollback) against a LOCAL throwaway Postgres 16 with every other migration applied.
# Not for production. Setup: createdb -h /tmp -p 5544 -U postgres -T template0 -E UTF8 --locale=C.UTF-8 bugs && python3 local_bug_reports.py bugs
import json, pathlib, subprocess, sys, uuid

ROOT = pathlib.Path(__file__).resolve().parent.parent
DB = sys.argv[1] if len(sys.argv) > 1 else "bugs"
PG = ["psql", "-X", "-h", "/tmp", "-p", "5544", "-U", "postgres", "-d", DB, "-At", "-v", "ON_ERROR_STOP=0"]
NAME = "20270329000000_bug_reports"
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


for f in ("shim.sql", "shim_realtime.sql", "shim_chat.sql"):
    apply(f, "verification")
run("alter table storage.objects add column if not exists created_at timestamptz default now()")
run("do $$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if; end $$; grant usage on schema public to service_role")
for m in sorted(p.name for p in (ROOT / "migrations").glob("*.sql")):
    e = apply(m)
    assert "ERROR" not in e, (m, e)
check("applies again without an error", "ERROR" not in apply(NAME + ".sql"))

U = {n: str(uuid.uuid4()) for n in ("ali", "bora", "mod", "help", "boss")}
for n, i in U.items():
    run(f"insert into auth.users (id, email, raw_user_meta_data) values ('{i}', '{n}@t.local', '{{\"username\": \"{n}_x\", \"display_name\": \"{n.title()}\"}}')")
ali, bora, mod, helper, boss = U.values()
roles = run("select pg_get_constraintdef(oid) from pg_constraint where conrelid = 'public.platform_staff'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%role%'")[0]
run(f"insert into public.platform_staff (user_id, role) values ('{mod}', 'moderator'), ('{boss}', 'admin')")
low = "support" if "support" in roles else None
if low:
    run(f"insert into public.platform_staff (user_id, role) values ('{helper}', '{low}')")
INFO = json.dumps({"page": {"route": "/games/[gameId]", "id": "ludo"}, "picture": {"fps": 24}})
MARK = json.dumps([{"k": "rect", "c": "#FF0000", "p": [10, 10, 200, 200]}])
new = lambda: str(uuid.uuid4())
put = lambda who, name, bucket="bug-reports": run(f"insert into storage.objects (bucket_id, name) values ('{bucket}', '{name}')", who)[1]
send = lambda who, i, reason="button", note="null", image="null", marks=MARK, info=INFO: js(f"select public.submit_bug('{i}', '{reason}', {note}, {image}, '{marks}', '{info}')", who)
bugs = lambda who, args="": js(f"select public.admin_bugs({args})", who)[0]

print("== sending")
a = new(); img = f"{ali}/{a}.jpg"
check("one puts a picture into one's own folder", put(ali, img) == "", put(ali, img))
check("not into another's", "row-level security" in put(ali, f"{bora}/{new()}.jpg"))
check("nor anything else in one's own", "row-level security" in put(ali, f"{ali}/hello.jpg") and "row-level security" in put(ali, f"{ali}/{new()}.svg"))
check("not into a folder below", "row-level security" in put(ali, f"{ali}/x/{new()}.jpg"))
check("a visitor sends no picture", run(f"insert into storage.objects (bucket_id, name) values ('bug-reports', '{ali}/{new()}.jpg')", role="anon")[1] != "")
check("one does not see one's picture again", run("select count(*) from storage.objects where bucket_id = 'bug-reports'", ali)[0] == "0")
check("a picture that is not there is refused", "invalid_input" in send(ali, new(), image=f"'{ali}/{new()}.jpg'")[1])
r = send(ali, a, note="' Ludo açılmıyor '", image=f"'{img}'")
check("a report arrives", r[0] == {"id": a}, r)
check("again: nothing twice", send(ali, a, image=f"'{img}'")[0] == {"id": a} and run("select count(*) from public.bug_reports")[0] == "1")
check("another's id is refused", "invalid_input" in send(bora, a)[1])
check("another's picture is refused", "invalid_input" in send(bora, new(), image=f"'{img}'")[1])
b = new()
check("without a picture too, and then without marks", send(bora, b, "frozen")[0] == {"id": b} and run(f"select marks from public.bug_reports where id = '{b}'")[0] == "[]")
check("an unknown reason is refused", "invalid_input" in send(ali, new(), "hello")[1])
check("a long note is refused", "invalid_input" in send(ali, new(), note="repeat('x', 501)")[1])
check("41 marks are refused", "invalid_input" in send(ali, new(), marks=json.dumps([{}] * 41))[1])
check("marks that are no list are refused", "invalid_input" in send(ali, new(), marks="{}")[1])
check("big information is refused", "invalid_input" in send(ali, new(), info=json.dumps({"x": "y" * 13000}))[1])
check("a visitor sends nothing", "permission denied" in run(f"select public.submit_bug('{new()}', 'other')", role="anon")[1])
check("nobody reads the table", "permission denied" in run("select * from public.bug_reports", ali)[1] and "permission denied" in run("select * from public.bug_reports", mod)[1])

print("== staff")
for f in ("admin_bugs()", f"admin_bug('{a}')", f"admin_set_bug('{a}', 'fixed')"):
    check(f"{f.split('(')[0]} is closed to people", js(f"select public.{f}", ali)[0] == {"error": "forbidden"})
    if low:
        check(f"... and below a moderator", js(f"select public.{f}", helper)[0] == {"error": "forbidden"})
check("the refusals are noted", int(run("select count(*) from public.security_events where resource_id like 'admin_%bug%'")[0]) >= 3)
page = bugs(mod)
check("the moderator sees both, newest first, with the counts", [x["id"] for x in page["items"]] == [b, a] and page["counts"] == {"new": 2, "looking": 0, "fixed": 0}, page)
one = page["items"][1]
check("with the name, the trimmed note, the marks and the facts", one["reporter"]["display_name"] == "Ali" and one["note"] == "Ludo açılmıyor" and one["marks"] == json.loads(MARK) and one["info"] == json.loads(INFO), one)
check("the staff sees the picture", run(f"select name from storage.objects where bucket_id = 'bug-reports'", mod)[0] == img)
check("a detail is opened and noted", js(f"select public.admin_bug('{a}')", mod)[0]["id"] == a and run("select count(*) from public.admin_audit_log where action = 'bug_view'")[0] == "1")
check("a report that is not there", js(f"select public.admin_bug('{new()}')", mod)[0] == {"error": "not_found"})
check("the state changes and is noted once", [js(f"select public.admin_set_bug('{a}', 'looking')", mod)[0] for _ in range(2)] == [{"ok": True}] * 2 and run("select count(*) from public.admin_audit_log where action = 'bug_status'")[0] == "1")
check("an unknown state is refused", js(f"select public.admin_set_bug('{a}', 'x')", mod)[0] == {"error": "invalid_input"})
check("the filter and the counts follow", [x["id"] for x in bugs(boss, "'looking'")["items"]] == [a] and bugs(boss)["counts"] == {"new": 1, "looking": 1, "fixed": 0})
check("page after page", [x["id"] for x in bugs(mod, "null, null, 1")["items"]] == [b] and [x["id"] for x in bugs(mod, f"null, '{page['items'][0]['created_at']}', 1")["items"]] == [a])

print("== limits and time")
run("delete from public.rate_events")
check("ten an hour", all(send(bora, new())[0] for _ in range(10)) and "rate_limited" in send(bora, new())[1])
run(f"insert into storage.objects (bucket_id, name) select 'bug-reports', '{bora}/' || gen_random_uuid() || '.jpg' from generate_series(1, 30)")
check("thirty pictures a day", "row-level security" in put(bora, f"{bora}/{new()}.jpg"))
run(f"insert into public.user_restrictions (user_id, kind, reason, created_by) values ('{ali}', 'suspended', 'test', '{boss}')")
if run(f"select public.is_restricted('{ali}', 'suspended')")[0] == "t":
    check("somebody suspended sends nothing", "account_restricted" in send(ali, new())[1] and "row-level security" in put(ali, f"{ali}/{new()}.jpg"))
else:
    check("the suspension was written", False, run("select column_name from information_schema.columns where table_name = 'user_restrictions'"))
lost = lambda: sorted(x["path"] for x in js("select public.files_lost()", role="service_role")[0] if x["bucket"] == "bug-reports")
check("fresh pictures stay", lost() == [])
run("update storage.objects set created_at = now() - interval '2 days' where bucket_id = 'bug-reports'")
check("after a day what belongs to no report is lost, the report's picture stays", len(lost()) == 30 and img not in lost(), lost())
run(f"update public.bug_reports set created_at = now() - interval '31 days' where id = '{a}'")
check("after 30 days the picture is lost and no longer named", img in lost() and js(f"select public.admin_bug('{a}')", mod)[0]["image"] is None)
run(f"update public.bug_reports set created_at = now() - interval '181 days' where id = '{a}'; delete from public.rate_events")
send(boss, new())
check("after 180 days the report goes", run(f"select count(*) from public.bug_reports where id = '{a}'")[0] == "0")
run(f"delete from auth.users where id = '{bora}'")
check("with the account its reports go", run(f"select count(*) from public.bug_reports where reporter_id = '{bora}'")[0] == "0")

print("== undo")
e = apply(NAME + ".down.sql", "rollback")
check("the rollback runs and takes everything away", "ERROR" not in e and run("select to_regclass('public.bug_reports') is null and to_regprocedure('public.submit_bug(uuid,text,text,text,jsonb,jsonb)') is null")[0] == "t", e)
check("lost files of posts still work", js("select public.files_lost()", role="service_role")[0] is not None)
check("and it can be applied again", "ERROR" not in apply(NAME + ".sql"))
print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
