# Profile frames and new gifts: migration 20270102000000_frames_and_gifts.sql (+ rollback) against a LOCAL throwaway Postgres 16 with
# every earlier migration applied first. Not for production. Users are independent auth.users rows acting through their own JWT claim;
# refusals must come from the DATABASE.
# Setup: createdb -h /tmp -p 5544 -U postgres -T template0 -E UTF8 --locale=C.UTF-8 fg && python3 local_frames_gifts.py fg
import json, pathlib, subprocess, sys, uuid

ROOT = pathlib.Path(__file__).resolve().parent.parent
DB = sys.argv[1] if len(sys.argv) > 1 else "fg"
PG = ["psql", "-h", "/tmp", "-p", "5544", "-U", "postgres", "-d", DB, "-At", "-v", "ON_ERROR_STOP=0"]
NEW, DOWN = "20270102000000_frames_and_gifts.sql", "20270102000000_frames_and_gifts.down.sql"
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
    print("  PASS" if cond else "  FAIL", name, "" if cond else str(info)[:500])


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

print("== apply")
before = run("select md5(string_agg(x::text, '|' order by x.id)) from public.game_items x")[0], run("select md5(string_agg(x::text, '|' order by x.id)) from public.gift_catalog x")[0]
e = apply(NEW)
check("applies on top of every earlier migration", "ERROR" not in e, e)
e = apply(NEW)
check("applies a second time", "ERROR" not in e, e)
check("older items and gifts are untouched", before == (
    run("select md5(string_agg(x::text, '|' order by x.id)) from public.game_items x where id not in ('global_frame_flower','global_frame_ice','global_frame_flame')")[0],
    run("select md5(string_agg(x::text, '|' order by x.id)) from public.gift_catalog x where id not in ('gift_cake','gift_rocket')")[0]))
check("one coin rule per new frame", run("select count(*) from public.game_unlock_rules where item_id in ('global_frame_flower','global_frame_ice','global_frame_flame') and kind = 'coin'")[0] == "3")

U = {n: str(uuid.uuid4()) for n in "abcd"}
for n, i in U.items():
    run(f"insert into auth.users(id,email,raw_user_meta_data) values('{i}','{n}@x.co','{{\"username\":\"user_{n}x\",\"display_name\":\"User {n}\"}}')")
A, B, C, D = (U[n] for n in "abcd")  # A wears a frame, B friend of A, C stranger, D public profile
run(f"insert into public.friendships(requester_id, addressee_id, status) values ('{A}','{B}','accepted')")
run(f"update public.user_privacy_settings set profile_visibility = 'friends' where user_id = '{A}'; update public.user_privacy_settings set profile_visibility = 'public' where user_id = '{D}'")
for u in (A, B, D):
    js("select public.economy_me()", u)
    run(f"select public._wallet_apply('{u}', 1000, 'admin_adjustment', null, 'seed:{u}')")

print("== buying and wearing")
items, e = js("select public.economy_items('global')", A)
frames = {i["id"]: i for i in (items or {}).get("items", []) if i["category"] == "global_frame"}
check("the store lists six frames", len(frames) == 6 and all(f["listed"] for f in frames.values()), (list(frames), e))
r, e = js(f"select public.inventory_equip('global_frame_ice', 'global')", A)
check("a frame I do not own cannot be worn", "not_owned" in e, (r, e))
req = str(uuid.uuid4())
r, e = js(f"select public.store_purchase('global_frame_ice', '{req}')", A)
start = run(f"select coalesce(sum(amount),0) from public.wallet_transactions where user_id = '{A}' and amount > 0")[0]
check("bought for 450 coins", r and r["price"] == 450 and r["coins"] == int(start) - 450, (r, e, start))
r2, e = js(f"select public.store_purchase('global_frame_ice', '{req}')", A)
check("the same request does not pay twice", r2 and r2["replayed"] and r2["coins"] == r["coins"], (r2, e))
r, e = js(f"select public.store_purchase('global_frame_flame', '{uuid.uuid4()}')", A)
check("the flame frame needs level 5", "level_too_low" in e, (r, e))
r, e = js("select public.inventory_equip('global_frame_ice', 'global')", A)
check("worn", r and r["slot"] == "frame", (r, e))

print("== who sees it")
ask = "select public.people_frames(array['%s','%s','%s','%s']::uuid[])" % (A, B, C, D)
check("I see my own", js(ask, A)[0] == {A: "global_frame_ice"}, js(ask, A))
check("a friend sees it", js(ask, B)[0] == {A: "global_frame_ice"}, js(ask, B))
check("a stranger does not (profile for friends only)", js(ask, C)[0] == {}, js(ask, C))
run(f"update public.user_privacy_settings set profile_visibility = 'public' where user_id = '{A}'")
check("a stranger sees it once the profile is public", js(ask, C)[0] == {A: "global_frame_ice"}, js(ask, C))
run(f"insert into public.user_blocks(blocker_id, blocked_id) values ('{A}','{C}')")
check("not somebody A blocked", js(ask, C)[0] == {}, js(ask, C))
v, e = run(ask, role="anon")
check("anonymous callers are refused", "permission denied" in e, (v, e))
v, e = run(f"select count(*) from public.game_equipped_items where user_id = '{A}'", B)
check("the table itself stays closed to others", v == "0" or "permission denied" in e, (v, e))
v, e = js("select public.people_frames(null)", A)
check("no list gives an empty answer", v == {}, (v, e))
v, e = js(f"select public.people_frames(array_cat((select array_agg(gen_random_uuid()) from generate_series(1, 200)), array['{A}']::uuid[]))", A)
check("only the first 200 are looked at", v == {}, (v, e))
js("select public.inventory_unequip('global', 'frame')", A)
check("taken off, nobody sees it", js(ask, A)[0] == {}, js(ask, A))

print("== gifts")
cat, e = js("select public.gift_catalog_list()", A)
check("seven gifts", len(json.dumps(cat).split('"gift_')) - 1 == 7, cat)
r, e = js(f"select public.gift_send('{B}', 'gift_cake', '{uuid.uuid4()}')", A)
check("a cake costs 80", r and r["price"] == 80, (r, e))
r, e = js(f"select public.gift_send('{B}', 'gift_rocket', '{uuid.uuid4()}')", A)
check("a rocket I cannot pay is refused", e and "ERROR" in e, (r, e))
r, e = js(f"select public.gift_send('{A}', 'gift_rocket', '{uuid.uuid4()}')", D)
check("a rocket to somebody who is not a friend is refused", "not_friends" in e, (r, e))

print("== rollback")
js("select public.inventory_equip('global_frame_ice', 'global')", A)
e = apply(DOWN, "rollback")
check("rolls back", "ERROR" not in e, e)
check("nobody wears a withdrawn frame, the purchase stays", run(f"select (select count(*) from public.game_equipped_items where user_id='{A}'), (select count(*) from public.game_item_ownership where user_id='{A}' and item_id='global_frame_ice')")[0] == "0|1")
r, e = js(f"select public.store_purchase('global_frame_flower', '{uuid.uuid4()}')", B)
check("a withdrawn frame cannot be bought", "ERROR" in e, (r, e))
e = apply(NEW)
r, e2 = js("select public.inventory_equip('global_frame_ice', 'global')", A)
check("applied again, the owner can wear it", "ERROR" not in e and r and js(ask, A)[0] == {A: "global_frame_ice"}, (e, r, e2))
print("== Limo's frame (20270103000000_frame_limo.sql)")
LIMO, LIMO_DOWN = "20270103000000_frame_limo.sql", "20270103000000_frame_limo.down.sql"
check("applies, and applies a second time", "ERROR" not in (e := apply(LIMO) + apply(LIMO)), e)
r, e = js(f"select public.store_purchase('global_frame_limo', '{uuid.uuid4()}')", B)
check("bought for 300 coins at level 1", r and r["price"] == 300, (r, e))
r, e = js("select public.inventory_equip('global_frame_limo', 'global')", B)
check("worn, and I see it", r and js(ask, B)[0].get(B) == "global_frame_limo", (r, e, js(ask, B)))
r, e = js(f"select public.store_purchase('global_frame_limo', '{uuid.uuid4()}')", B)
check("not sold twice to the same person", "ERROR" in e, (r, e))
e = apply(LIMO_DOWN, "rollback")
check("rolls back: nobody wears it, the purchase stays", "ERROR" not in e and B not in js(ask, B)[0] and run(f"select count(*) from public.game_item_ownership where user_id='{B}' and item_id='global_frame_limo'")[0] == "1", e)
r, e = js(f"select public.store_purchase('global_frame_limo', '{uuid.uuid4()}')", D)
check("a withdrawn frame cannot be bought", "ERROR" in e, (r, e))
e = apply(LIMO)
r, e2 = js("select public.inventory_equip('global_frame_limo', 'global')", B)
check("applied again, the owner can wear it", "ERROR" not in e and r, (e, r, e2))
print("== who sees a frame is the wearer's choice (20270226000000_frame_sight.sql)")
SIGHT, SIGHT_DOWN = "20270226000000_frame_sight.sql", "20270226000000_frame_sight.down.sql"
run(f"update public.user_privacy_settings set profile_visibility = 'friends' where user_id = '{A}'")
ICE = {A: "global_frame_ice"}
only = f"select public.people_frames(array['{A}']::uuid[])"
check("before it, a stranger does not see it", js(only, D)[0] == {}, js(only, D))
check("applies, and applies a second time", "ERROR" not in (e := apply(SIGHT) + apply(SIGHT)), e)
check("a stranger sees it without a choice made", js(only, D)[0] == ICE, js(only, D))
run(f"update public.user_privacy_settings set profile_visibility = 'private' where user_id = '{A}'")
check("also when the profile is private", js(only, D)[0] == ICE, js(only, D))
check("the profile itself stays closed", run(f"select public.can_view_profile('{A}')", D)[0] == "f")
check("not somebody A blocked", js(only, C)[0] == {}, js(only, C))
run(f"insert into public.user_blocks(blocker_id, blocked_id) values ('{D}','{A}')")
check("nor somebody who blocked A", js(only, D)[0] == {}, js(only, D))
run(f"delete from public.user_blocks where blocker_id = '{D}'")
run(f"update public.user_privacy_settings set show_frame = false where user_id = '{A}'", D)
check("nobody else can change the choice", js(only, D)[0] == ICE and run(f"select show_frame from public.user_privacy_settings where user_id = '{A}'")[0] == "t")
v, e = run(f"update public.user_privacy_settings set show_frame = false, profile_visibility = 'friends' where user_id = '{A}'", A)
check("the wearer turns it off", "ERROR" not in e and js(only, D)[0] == {}, (e, js(only, D)))
check("a friend and the wearer still see it", js(only, B)[0] == ICE and js(only, A)[0] == ICE, (js(only, B), js(only, A)))
v, e = run(only, role="anon")
check("anonymous callers are refused", "permission denied" in e, (v, e))
e = apply(SIGHT_DOWN, "rollback")
check("rolls back to the old rule", "ERROR" not in e and js(only, D)[0] == {} and js(only, B)[0] == ICE, e)
e = apply(SIGHT)
check("applied again, it shows", "ERROR" not in e and js(only, D)[0] == ICE, e)
print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
