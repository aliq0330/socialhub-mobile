# Phase 5 language-preference migration against a LOCAL throwaway Postgres (see shim.sql). Not for production.
# Usage: createdb -h /tmp -p 5544 -U postgres t5 && python3 local_language.py
import sys, subprocess, uuid, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
PG = ["psql", "-h", "/tmp", "-p", "5544", "-U", "postgres", "-d", sys.argv[1] if len(sys.argv) > 1 else "t5", "-At", "-F", "|", "-v", "ON_ERROR_STOP=0"]
passed = failed = 0
def run(sql, user=None, file=None):
    pre = f"set role authenticated; select set_config('request.jwt.claim.sub','{user}',false);" if user else ""
    args = PG + (["-f", str(file)] if file else ["-c", pre + sql])
    p = subprocess.run(args, capture_output=True, text=True)
    return p.stdout.strip(), p.stderr.strip()
def q(sql, user=None):
    out, err = run(sql, user); return (out.split("\n")[-1] if out else ""), err
def check(name, cond, info=""):
    global passed, failed
    if cond: passed += 1; print("  PASS", name)
    else: failed += 1; print("  FAIL", name, info)

run("", file=ROOT / "verification" / "shim.sql")
for m in ("20260101000000_create_profiles.sql", "20260210000000_phase2_auth_profiles.sql"):
    o, e = run("", file=ROOT / "migrations" / m)
    assert "ERROR" not in e, e
a, b = str(uuid.uuid4()), str(uuid.uuid4())
for n, i in (("a", a), ("b", b)):
    run(f"insert into auth.users(id,email,raw_user_meta_data) values('{i}','{n}@x.co','{{\"username\":\"user_{n}x\",\"display_name\":\"User {n}\"}}')")
print("== before the migration")
check("column does not exist yet", q("select count(*) from information_schema.columns where table_name='user_settings' and column_name='language_chosen_at'")[0] == "0")
print("== apply (twice: idempotent)")
for i in range(2):
    out, err = run("", file=ROOT / "migrations" / "20260501000000_phase5_language_preference.sql")
    check(f"migration run {i + 1} has no error", "ERROR" not in err, err)
print("== defaults")
check("column exists and is nullable", q("select is_nullable from information_schema.columns where table_name='user_settings' and column_name='language_chosen_at'")[0] == "YES")
check("existing rows: language_chosen_at is NULL", q("select count(*) from public.user_settings where language_chosen_at is not null")[0] == "0")
check("existing rows keep language en", q("select count(*) from public.user_settings where language = 'en'")[0] == "2")
print("== owner can write her own choice")
check("A selects own row incl. new column", q("select language || ':' || coalesce(language_chosen_at::text,'null') from public.user_settings", a)[0] == "en:null")
o, e = run("update public.user_settings set language='tr', language_chosen_at=now() where user_id='" + a + "'", a)
check("A sets tr + choice time", "ERROR" not in e, e)
check("A reads tr with a choice time", q("select language || ':' || (language_chosen_at is not null)::text from public.user_settings", a)[0] == "tr:true")
o, e = run("update public.user_settings set language='en', language_chosen_at=null where user_id='" + a + "'", a)
check("A can clear the choice again", "ERROR" not in e, e)
run("update public.user_settings set language='tr', language_chosen_at=now() where user_id='" + a + "'", a)
print("== other users and anon")
check("B cannot see A's language", q("select count(*) from public.user_settings where user_id='" + a + "'", b)[0] == "0")
o, e = run("update public.user_settings set language='en', language_chosen_at=now() where user_id='" + a + "'", b)
check("B updating A's row changes nothing", q("select language from public.user_settings where user_id='" + a + "'")[0] == "tr", (o, e))
check("anon has no access", "permission denied" in run("set role anon; select * from public.user_settings")[1])
print("== constraints")
check("invalid language tag rejected", "violates check constraint" in run("update public.user_settings set language='turkish' where user_id='" + a + "'", a)[1])
check("tr-TR style tag accepted", "ERROR" not in run("update public.user_settings set language='tr-TR' where user_id='" + a + "'", a)[1])
check("identity column still not writable", "permission denied" in run("update public.user_settings set user_id='" + b + "' where user_id='" + a + "'", a)[1])
print("== rollback")
o, e = run("", file=ROOT / "rollback" / "20260501000000_phase5_language_preference.down.sql")
check("rollback has no error", "ERROR" not in e, e)
check("column removed", q("select count(*) from information_schema.columns where table_name='user_settings' and column_name='language_chosen_at'")[0] == "0")
check("language column (Phase 2) kept", q("select count(*) from public.user_settings where language is not null")[0] == "2")
o, e = run("", file=ROOT / "migrations" / "20260501000000_phase5_language_preference.sql")
check("re-apply after rollback works", "ERROR" not in e, e)
print(f"\n{passed} passed, {failed} failed")
raise SystemExit(1 if failed else 0)
