# App gate migration (20261216000000_app_gate.sql) + rollback against a LOCAL throwaway Postgres (see shim.sql). Not for production.
# Usage: createdb -h /tmp -p 5544 -U postgres t11 && python3 local_app_gate.py
import sys, subprocess, json, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
PG = ["psql", "-h", "/tmp", "-p", "5544", "-U", "postgres", "-d", sys.argv[1] if len(sys.argv) > 1 else "t11", "-At", "-F", "|", "-v", "ON_ERROR_STOP=0"]
passed = failed = 0
def run(sql, role=None, file=None):
    pre = f"set role {role};" if role else ""
    args = PG + (["-f", str(file)] if file else ["-c", pre + sql])
    p = subprocess.run(args, capture_output=True, text=True)
    return p.stdout.strip(), p.stderr.strip()
def q(sql, role=None):
    out, err = run(sql, role); return (out.split("\n")[-1] if out else ""), err
def check(name, cond, info=""):
    global passed, failed
    if cond: passed += 1; print("  PASS", name)
    else: failed += 1; print("  FAIL", name, info)

run("", file=ROOT / "verification" / "shim.sql")
MIG = ROOT / "migrations" / "20261216000000_app_gate.sql"
DOWN = ROOT / "rollback" / "20261216000000_app_gate.down.sql"
print("== apply (twice: idempotent)")
for i in range(2):
    o, e = run("", file=MIG)
    check(f"migration run {i + 1} has no error", "ERROR" not in e, e)
check("exactly one app_gate row after two runs", q("select count(*) from public.app_config where key='app_gate'")[0] == "1")
check("RLS is enabled on app_config", q("select relrowsecurity::text from pg_class where oid='public.app_config'::regclass")[0] == "true")
print("== the function")
for role in ("anon", "authenticated"):
    out, err = q("select public.app_gate()", role)
    try: cfg = json.loads(out)
    except Exception: cfg = None
    check(f"{role} can call app_gate()", cfg is not None and cfg.get("maintenance") is False, (out, err))
check("default: maintenance off, no disabled features", cfg and cfg["maintenance"] is False and cfg["disabled_features"] == [])
check("default: no minimum version", cfg and cfg["min_version"] == {"ios": "0.0.0", "android": "0.0.0", "web": "0.0.0"})
check("function is SECURITY DEFINER with an empty search_path", q("select prosecdef::text || ':' || coalesce(array_to_string(proconfig, ','), '') from pg_proc where proname='app_gate'")[0] == "true:search_path=\"\"")
print("== the table is private")
for role in ("anon", "authenticated"):
    check(f"{role} cannot select app_config", "permission denied" in run("select * from public.app_config", role)[1])
    check(f"{role} cannot update app_config", "permission denied" in run("update public.app_config set value='{}'::jsonb", role)[1])
    check(f"{role} cannot insert app_config", "permission denied" in run("insert into public.app_config(key,value) values ('x1','{}'::jsonb)", role)[1])
check("PUBLIC has no execute right beyond anon/authenticated (revoked)", q("select count(*) from information_schema.routine_privileges where routine_name='app_gate' and grantee='PUBLIC'")[0] == "0")
print("== constraints")
check("value must be a JSON object", "violates check constraint" in run("insert into public.app_config(key,value) values ('bad_value','[1]'::jsonb)")[1])
check("key format is enforced", "violates check constraint" in run("insert into public.app_config(key,value) values ('Bad Key','{}'::jsonb)")[1])
print("== an owner edit is visible through the function at once")
run("update public.app_config set value = jsonb_set(value, '{maintenance}', 'true'), updated_at = now() where key = 'app_gate'")
check("maintenance true is returned to anon", json.loads(q("select public.app_gate()", "anon")[0])["maintenance"] is True)
run("update public.app_config set value = jsonb_set(value, '{maintenance}', 'false') where key = 'app_gate'")
print("== a missing row never breaks the function")
run("delete from public.app_config where key='app_gate'")
check("returns {} when the row is gone", q("select public.app_gate()::text", "anon")[0] == "{}")
print("== rollback")
o, e = run("", file=DOWN)
check("rollback has no error", "ERROR" not in e, e)
check("function and table are gone", q("select (select count(*) from pg_proc where proname='app_gate') + (select count(*) from pg_class where relname='app_config')")[0] == "0")
o, e = run("", file=DOWN)
check("rollback is idempotent", "ERROR" not in e, e)
o, e = run("", file=MIG)
check("re-apply after rollback works", "ERROR" not in e, e)
print(f"\n{passed} passed, {failed} failed")
raise SystemExit(1 if failed else 0)
