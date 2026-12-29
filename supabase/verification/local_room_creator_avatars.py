# 3D avatars in rooms: migration 20260710000000_room_creator_avatars.sql (+ rollback) against a LOCAL throwaway Postgres
# (shim.sql + shim_realtime.sql, then the Phase 1-4 migrations and the creator column). Not for production.
# Usage: createdb -h /tmp -p 5544 -U postgres t8 && python3 local_room_creator_avatars.py
import sys, json, pathlib, subprocess, uuid
ROOT = pathlib.Path(__file__).resolve().parent.parent
PG = ["psql", "-h", "/tmp", "-p", "5544", "-U", "postgres", "-d", sys.argv[1] if len(sys.argv) > 1 else "t8", "-At", "-F", "|", "-v", "ON_ERROR_STOP=0"]
passed = failed = 0
def run(sql, user=None, file=None, anon=False):
    pre = f"set role authenticated; select set_config('request.jwt.claim.sub','{user}',false);" if user else ("set role anon;" if anon else "")
    args = PG + (["-f", str(file)] if file else ["-c", pre + sql])
    p = subprocess.run(args, capture_output=True, text=True)
    return p.stdout.strip(), p.stderr.strip()
def q(sql, user=None):
    out, err = run(sql, user); return (out.split("\n")[-1] if out else ""), err
def rows(sql, user=None):
    # psql prints "SET" and the set_config value first when acting as a user: keep only the query's own rows
    out, err = run(sql, user); lines = out.split("\n")[2 if user else 0:]; return [r for r in lines if r], err
def check(name, cond, info=""):
    global passed, failed
    if cond: passed += 1; print("  PASS", name)
    else: failed += 1; print("  FAIL", name, info)
def lit(doc): return "'" + json.dumps(doc).replace("'", "''") + "'::jsonb"

for f in ("verification/shim.sql", "verification/shim_realtime.sql"):
    run("", file=ROOT / f)
for m in ("20260101000000_create_profiles.sql", "20260210000000_phase2_auth_profiles.sql", "20260301000000_phase3_avatar_social.sql",
          "20260401000000_phase4_realtime_world.sql", "20260701000000_avatar_creator_config.sql"):
    o, e = run("", file=ROOT / "migrations" / m)
    assert "ERROR" not in e, (m, e)
ids = {n: str(uuid.uuid4()) for n in "abcde"}
for n, i in ids.items():
    run(f"insert into auth.users(id,email,raw_user_meta_data) values('{i}','{n}@x.co','{{\"username\":\"user_{n}x\",\"display_name\":\"User {n}\"}}')")
A, B, C, D, E = (ids[n] for n in "abcde")
def look(sex, h): return {"schemaVersion": 1, "sex": sex, "baseModel": {"modelId": f"mh_adult_{sex}", "modelVersion": 1}, "morphs": {"faceRealistic": 1}, "heightCm": h, "name": "x"}
# A, B, C have a 3D look; D only a 2D avatar; E none
for u, doc in ((A, look("female", 165)), (B, look("male", 180)), (C, look("male", 175))):
    o, e = run(f"insert into public.avatars(user_id, character_type, body_model_id, creator_config) values('{u}','masculine','body.masculine.v1',{lit(doc)})", u)
    assert "ERROR" not in e, e
run(f"insert into public.avatars(user_id, character_type, body_model_id) values('{D}','feminine','body.feminine.v1')", D)

o, e = q("select public.create_room('cafe','Cafe',10,'public')", A); R = json.loads(o)["room_id"]
for u in (B, D): q(f"select public.join_room('{R}')", u)

print("== apply (twice: idempotent)")
for i in range(2):
    o, e = run("", file=ROOT / "migrations" / "20260710000000_room_creator_avatars.sql")
    check(f"migration run {i + 1} has no error", "ERROR" not in e, e)
check("function is SECURITY DEFINER with an empty search_path",
      q("select prosecdef::text || ':' || array_to_string(proconfig, ',') from pg_proc where proname='list_room_creator_avatars'")[0] == "true:search_path=\"\"")

print("== members see the 3D looks of the people in the room")
r, e = rows(f"select user_id, creator_config->>'heightCm' from public.list_room_creator_avatars('{R}') order by 2", A)
check("A gets A and B (D has no 3D look, C is not in the room)", sorted(x.split("|")[0] for x in r) == sorted([A, B]), (r, e))
check("the stored settings come through", sorted(x.split("|")[1] for x in r) == ["165", "180"], r)
r, e = rows(f"select user_id from public.list_room_creator_avatars('{R}')", D)
check("D (no 3D look himself) sees A and B", sorted(r) == sorted([A, B]), (r, e))
check("updated_at is returned", q(f"select count(*) from public.list_room_creator_avatars('{R}') where updated_at is not null", A)[0] == "2")

print("== outsiders, anon, left members")
check("C (not in the room) is refused: not_in_room", "not_in_room" in run(f"select * from public.list_room_creator_avatars('{R}')", C)[1])
check("a caller without a session is refused", "not_signed_in" in run(f"select * from public.list_room_creator_avatars('{R}')")[1] or "permission denied" in run(f"select * from public.list_room_creator_avatars('{R}')")[1])
check("anon has no execute right", "permission denied" in run(f"select * from public.list_room_creator_avatars('{R}')", anon=True)[1])
q(f"select public.join_room('{R}')", C)
check("C joins and now appears", q(f"select count(*) from public.list_room_creator_avatars('{R}') where user_id='{C}'", A)[0] == "1")
q(f"select public.leave_room('{R}')", C)
check("C left: no longer listed", q(f"select count(*) from public.list_room_creator_avatars('{R}') where user_id='{C}'", A)[0] == "0")
check("C after leaving is refused", "not_in_room" in run(f"select * from public.list_room_creator_avatars('{R}')", C)[1])

print("== blocks hide avatars both ways")
q(f"select public.block_user('{B}')", A)
r, e = rows(f"select user_id from public.list_room_creator_avatars('{R}')", A)
check("A blocked B: A no longer gets B", B not in r and A in r, (r, e))
r, e = rows(f"select user_id from public.list_room_creator_avatars('{R}')", B)
check("B (blocked by A) no longer gets A", A not in r and B in r, (r, e))
q(f"select public.unblock_user('{B}')", A)
check("after unblocking B is back for A", q(f"select count(*) from public.list_room_creator_avatars('{R}') where user_id='{B}'", A)[0] == "1")

print("== the old function and the tables are unchanged")
check("list_room_avatars still answers", "ERROR" not in run(f"select * from public.list_room_avatars('{R}')", A)[1])

print("== rollback")
o, e = run("", file=ROOT / "rollback" / "20260710000000_room_creator_avatars.down.sql")
check("rollback has no error", "ERROR" not in e, e)
check("function removed", q("select count(*) from pg_proc where proname='list_room_creator_avatars'")[0] == "0")
check("avatars untouched", q("select count(*) from public.avatars where creator_config is not null")[0] == "3")
o, e = run("", file=ROOT / "migrations" / "20260710000000_room_creator_avatars.sql")
check("re-apply after rollback works", "ERROR" not in e and q("select count(*) from pg_proc where proname='list_room_creator_avatars'")[0] == "1", e)
print(f"\n{passed} passed, {failed} failed")
raise SystemExit(1 if failed else 0)
