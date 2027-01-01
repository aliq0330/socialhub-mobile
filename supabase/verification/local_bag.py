# The bag: migration 20270330000000_bag.sql (+ rollback) against a LOCAL throwaway Postgres 16 with every other migration. Not for production.
# Setup: createdb -h /tmp -p 5544 -U postgres -T template0 -E UTF8 --locale=C.UTF-8 bag && python3 local_bag.py bag
import json, pathlib, subprocess, sys, uuid

ROOT = pathlib.Path(__file__).resolve().parent.parent
DB = sys.argv[1] if len(sys.argv) > 1 else "bag"
PG = ["psql", "-h", "/tmp", "-p", "5544", "-U", "postgres", "-d", DB, "-At", "-v", "ON_ERROR_STOP=0"]
NEW, DOWN = "20270330000000_bag.sql", "20270330000000_bag.down.sql"
passed = failed = 0


def run(sql, user=None, file=None, role=None):
    pre = ""
    if user:
        pre = f"set role authenticated; select set_config('request.jwt.claim.sub','{user}',false);"
    elif role:
        pre = f"set role {role}; select set_config('request.jwt.claim.sub','',false);"
    p = subprocess.run(PG + (["-f", str(file)] if file else ["-c", pre + sql]), capture_output=True, text=True)
    out = [l for l in p.stdout.split("\n") if l != ""]
    return (out[-1] if out else ""), p.stderr.strip()


def js(sql, user=None):
    v, err = run(sql, user)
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
    e = apply(m)
    assert "ERROR" not in e, (m, e)


def person(name):
    u = str(uuid.uuid4())
    run(f"insert into auth.users (id, email) values ('{u}', '{name}@test.local')")
    return u


def give(user, item, ago, source="purchase"):
    return run(f"insert into public.game_item_ownership (user_id, item_id, game_id, source, acquired_at) select '{user}', id, game_id, '{source}', now() - interval '{ago}' from public.game_items where id = '{item}'")[1]


bag = lambda user: js("select public.my_bag()", user)
A, B = person("bag_a"), person("bag_b")

print("== an empty bag")
r, e = bag(A)
check("nothing but what everybody starts with: an empty list", r is not None and r["items"] == [], (r, e))
check("the games and how much they hold", r and r["totals"].get("chess", 0) > 5 and "global" not in r["totals"], r and r["totals"])

print("== my things, of every game")
for item, ago in (("chess_board_royal", "3 days"), ("racing_wheels_sport", "2 days"), ("global_frame_neon", "1 day"), ("chess_title_master", "4 days")):
    run(f"select 1 from public.game_items where id = '{item}'")
    give(A, item, ago)
title = run("select i.id from public.game_items i join public.game_item_categories c on c.id = i.category_id where c.slot = 'title' and i.game_id <> 'global' and i.usage_scope <> 'game_only' and 'profile' = any (i.contexts) and i.is_active order by i.id limit 1")[0]
give(A, title, "5 days", "achievement")
coll = run("select i.id from public.game_items i join public.game_item_categories c on c.id = i.category_id where c.slot = 'collection' and i.is_active limit 1")[0]
give(A, coll, "6 days", "collection")
start = run("select item_id from public.game_unlock_rules where kind = 'starter' limit 1")[0]
run(f"delete from public.game_item_ownership where user_id = '{A}' and item_id = '{start}'")
give(A, start, "7 days", "starter")
r, e = bag(A)
ids = [i["id"] for i in r["items"]] if r else []
by = {i["id"]: i for i in r["items"]} if r else {}
check("newest first", ids[:3] == ["global_frame_neon", "racing_wheels_sport", "chess_board_royal"], ids)
check("collections and starters are left out", coll not in ids and start not in ids, ids)
check("what goes on the profile says so", by["global_frame_neon"]["global_slot"] == "frame" and by[title]["global_slot"] == "title" and by["chess_board_royal"]["global_slot"] is None, by)
check("nothing is worn yet", not any(i["worn"] or i["on_profile"] for i in r["items"]), r)
check("only known fields", set(by["chess_board_royal"]) == {"id", "game_id", "slot", "global_slot", "rarity", "acquired_at", "worn", "on_profile"}, by["chess_board_royal"])

print("== worn and shown")
e1 = js("select public.inventory_equip('chess_board_royal', 'chess')", A)[1]
e2 = js(f"select public.inventory_equip('{title}', 'global')", A)[1]
by = {i["id"]: i for i in bag(A)[0]["items"]}
check("worn in its game", by["chess_board_royal"]["worn"] and not by["chess_board_royal"]["on_profile"], (e1, by["chess_board_royal"]))
check("a game's title on my profile", by[title]["on_profile"] and not by[title]["worn"], (e2, by[title]))

print("== the totals")
t = bag(A)[0]["totals"]
n = run("select count(*) from public.game_items i join public.game_item_categories c on c.id = i.category_id where i.is_active and i.game_id = 'chess' and c.slot <> 'collection'")[0]
check("chess counts everything of its store", t["chess"] == int(n), (t["chess"], n))

print("== other people")
check("somebody else sees only their own", bag(B)[0]["items"] == [], bag(B))
check("anon may not ask", "permission denied" in run("select public.my_bag()", role="anon")[1])
d = run("select prosecdef, proconfig from pg_proc where proname = 'my_bag'")[0]
check("security definer with an empty search path", d.startswith("t|") and "search_path" in d, d)
run(f"update public.game_items set is_active = false where id = 'chess_board_royal'")
check("an item that was taken away is not listed", "chess_board_royal" not in [i["id"] for i in bag(A)[0]["items"]])
run(f"update public.game_items set is_active = true where id = 'chess_board_royal'")

print("== twice, back and again")
check("applies twice", "ERROR" not in apply(NEW))
e = apply(DOWN, "rollback")
check("rolls back", "ERROR" not in e and "does not exist" in bag(A)[1], e)
owned = run(f"select count(*) from public.game_item_ownership where user_id = '{A}' and source <> 'starter'")[0]
e = apply(NEW)
check("applies again, nothing was lost", "ERROR" not in e and len(bag(A)[0]["items"]) == int(owned) - 1, (e, owned))

print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
