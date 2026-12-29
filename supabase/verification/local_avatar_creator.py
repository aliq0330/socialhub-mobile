# 3D avatar creator migration (20260701000000_avatar_creator_config.sql) against a LOCAL throwaway Postgres (see shim.sql).
# Not for production. Usage: createdb -h /tmp -p 5544 -U postgres t7 && python3 local_avatar_creator.py
import sys, json, pathlib, subprocess, uuid
ROOT = pathlib.Path(__file__).resolve().parent.parent
PG = ["psql", "-h", "/tmp", "-p", "5544", "-U", "postgres", "-d", sys.argv[1] if len(sys.argv) > 1 else "t7", "-At", "-F", "|", "-v", "ON_ERROR_STOP=0"]
passed = failed = 0
def run(sql, user=None, file=None, anon=False):
    pre = f"set role authenticated; select set_config('request.jwt.claim.sub','{user}',false);" if user else ("set role anon;" if anon else "")
    args = PG + (["-f", str(file)] if file else ["-c", pre + sql])
    p = subprocess.run(args, capture_output=True, text=True)
    return p.stdout.strip(), p.stderr.strip()
def q(sql, user=None):
    out, err = run(sql, user); return (out.split("\n")[-1] if out else ""), err
def check(name, cond, info=""):
    global passed, failed
    if cond: passed += 1; print("  PASS", name)
    else: failed += 1; print("  FAIL", name, info)
def lit(doc): return "'" + json.dumps(doc).replace("'", "''") + "'::jsonb"

run("", file=ROOT / "verification" / "shim.sql")
for m in ("20260101000000_create_profiles.sql", "20260210000000_phase2_auth_profiles.sql", "20260301000000_phase3_avatar_social.sql"):
    o, e = run("", file=ROOT / "migrations" / m)
    assert "ERROR" not in e, (m, e)
a, b = str(uuid.uuid4()), str(uuid.uuid4())
for n, i in (("a", a), ("b", b)):
    run(f"insert into auth.users(id,email,raw_user_meta_data) values('{i}','{n}@x.co','{{\"username\":\"user_{n}x\",\"display_name\":\"User {n}\"}}')")
# A has a 2D avatar from before the migration (inserted by herself, as the old app does)
o, e = run(f"insert into public.avatars(user_id, character_type, body_model_id) values('{a}','masculine','body.masculine.v1')", a)
assert "ERROR" not in e, e

print("== before the migration")
check("column does not exist yet", q("select count(*) from information_schema.columns where table_name='avatars' and column_name='creator_config'")[0] == "0")
print("== apply (twice: idempotent)")
for i in range(2):
    out, err = run("", file=ROOT / "migrations" / "20260701000000_avatar_creator_config.sql")
    check(f"migration run {i + 1} has no error", "ERROR" not in err, err)
check("column exists, jsonb, nullable", q("select data_type || ':' || is_nullable from information_schema.columns where table_name='avatars' and column_name='creator_config'")[0] == "jsonb:YES")
check("existing avatar keeps its row, creator_config NULL", q("select count(*) from public.avatars where creator_config is null")[0] == "1")
check("RLS still enabled on avatars", q("select relrowsecurity from pg_class where oid='public.avatars'::regclass")[0] == "t")

doc = {"schemaVersion": 1, "sex": "female", "baseModel": {"modelId": "mh_adult_female", "modelVersion": 1}, "morphs": {"noseWidth": 0.4}, "heightCm": 171, "name": "Ayşe"}
print("== the owner writes her own look")
o, e = run(f"update public.avatars set creator_config = {lit(doc)} where user_id='{a}'", a)
check("A updates own creator_config", "ERROR" not in e, e)
check("A reads it back", q("select creator_config->>'heightCm' from public.avatars", a)[0] == "171")
o, e = run(f"insert into public.avatars(user_id, character_type, body_model_id, creator_config) values('{b}','feminine','body.feminine.v1',{lit(doc)})", b)
check("B creates a row with creator_config in one insert", "ERROR" not in e, e)
o, e = run(f"insert into public.avatars(user_id, character_type, body_model_id) values('{b}','feminine','body.feminine.v1')", b)
check("old-style insert (no creator column) still allowed by grants (duplicate refused by unique only)", "permission denied" not in e and "duplicate key" in e, e)
print("== other users and anon")
o, e = run(f"update public.avatars set creator_config = {lit(dict(doc, heightCm=150))} where user_id='{a}'", b)
check("B updating A's look changes nothing", q(f"select creator_config->>'heightCm' from public.avatars where user_id='{a}'")[0] == "171", (o, e))
o, e = run(f"insert into public.avatars(user_id, character_type, body_model_id, creator_config) values('{a}','masculine','body.masculine.v1',{lit(doc)})", b)
check("B cannot insert a row for A", "row-level security" in e, e)
check("anon has no access", "permission denied" in run("select creator_config from public.avatars", anon=True)[1])
check("A still cannot change identity columns", "permission denied" in run(f"update public.avatars set user_id='{b}' where user_id='{a}'", a)[1])
print("== shape and size")
for name, bad in (("array refused", "'[]'::jsonb"), ("string refused", "'\"x\"'::jsonb"), ("missing sex refused", lit({"schemaVersion": 1})),
                  ("unknown sex refused", lit(dict(doc, sex="robot"))), ("bad schemaVersion refused", lit(dict(doc, schemaVersion="v1"))),
                  ("over 20000 bytes refused", lit(dict(doc, morphs={f"m{i}": 0.123456 for i in range(1500)})))):
    e = run(f"update public.avatars set creator_config = {bad} where user_id='{a}'", a)[1]
    check(name, "violates check constraint" in e, e)
check("NULL allowed (clear the look)", "ERROR" not in run(f"update public.avatars set creator_config = null where user_id='{a}'", a)[1])
big = dict(doc, morphs={f"m{i}": 0.5 for i in range(230)})
check("a full config (230 morphs) fits", "ERROR" not in run(f"update public.avatars set creator_config = {lit(big)} where user_id='{a}'", a)[1])
print("== rollback")
o, e = run("", file=ROOT / "rollback" / "20260701000000_avatar_creator_config.down.sql")
check("rollback has no error", "ERROR" not in e, e)
check("column removed", q("select count(*) from information_schema.columns where table_name='avatars' and column_name='creator_config'")[0] == "0")
check("2D avatars kept", q("select count(*) from public.avatars")[0] == "2")
o, e = run("", file=ROOT / "migrations" / "20260701000000_avatar_creator_config.sql")
check("re-apply after rollback works", "ERROR" not in e, e)
print(f"\n{passed} passed, {failed} failed")
raise SystemExit(1 if failed else 0)
