# The street of the Home tab: migration 20270222000000_home_street.sql (+ rollback) against a LOCAL throwaway Postgres 16 with every earlier migration applied first.
# Not for production. Users act through their own JWT claim; refusals must come from the DATABASE.
# Setup: createdb -h /tmp -p 5544 -U postgres -T template0 -E UTF8 --locale=C.UTF-8 hs && python3 local_home_street.py hs
import json, pathlib, subprocess, sys, uuid
from concurrent.futures import ThreadPoolExecutor

ROOT = pathlib.Path(__file__).resolve().parent.parent
DB = sys.argv[1] if len(sys.argv) > 1 else "hs"
PG = ["psql", "-h", "/tmp", "-p", "5544", "-U", "postgres", "-d", DB, "-At", "-v", "ON_ERROR_STOP=0"]
NEW, DOWN = "20270222000000_home_street.sql", "20270222000000_home_street.down.sql"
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
    print("  PASS" if cond else "  FAIL", name, "" if cond else str(info)[:600])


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
for n in ("applies on top of every earlier migration", "applies a second time"):
    e = apply(NEW)
    check(n, "ERROR" not in e, e)

NAMES = [f"p{i}" for i in range(12)]
U = {n: str(uuid.uuid4()) for n in NAMES}
for n_, i in U.items():
    run(f"insert into auth.users(id,email,raw_user_meta_data) values('{i}','{n_}@x.co','{{\"username\":\"user_{n_}x\",\"display_name\":\"User {n_}\"}}')")
A, B, C, D, E, F, G, H, I, J, K, L = (U[n_] for n_ in NAMES)
friend = lambda x, y: run(f"insert into public.friendships(requester_id, addressee_id, status) values ('{x}','{y}','accepted') on conflict do nothing")
here = lambda u: run(f"insert into public.user_presence(user_id, last_seen_at) values ('{u}', now()) on conflict (user_id) do update set last_seen_at = now()")
street = lambda u: (js("select public.home_street()", u)[0] or {}).get("value")
of = lambda u, who: next((f for f in street(u)["friends"] if f["id"] == who), None)
home = lambda u, access: run(f"insert into public.homes(owner_id, name, doc, access) values ('{u}', 'Ev', '{PLAN}', '{access}') on conflict (owner_id) do update set access = '{access}'")
PLAN = json.dumps(dict(v=1, plot=dict(w=20, d=20, f=dict(s="grass", c="#ffffff")), base=0.2, levels=[2.8], walls=[], rooms=[], areas=[], stairs=[], roofs=[], openings=[], items=[]))
claim = lambda u, no, style="villa", roof=3, more="": run(f"insert into public.land_claims(owner_id, area_id, no, style, roof{more and ', mini'}) values ('{u}', 'i1-a', {no}, '{style}', {roof}{more and ', ' + repr(more)})")

print("== who is on it")
s = street(A)
check("alone: my own home and nobody", s["friends"] == [] and s["total"] == 0 and s["me"]["built"] is False, s)
for x in (B, C, D, E, F, G, H, I, J, K):
    friend(A, x)
here(D)
run(f"insert into public.user_privacy_settings(user_id, show_online_status) values ('{D}', true) on conflict (user_id) do update set show_online_status = true")
s = street(A)
check("eight at most, the number of all is told", len(s["friends"]) == 8 and s["total"] == 10, s)
check("who is online comes first", s["friends"][0]["id"] == D and s["friends"][0]["online"] is True and not any(f["online"] for f in s["friends"][1:]), s)
run(f"update public.user_privacy_settings set show_online_status = false where user_id = '{D}'")
check("somebody who hides it is never told to be online", not any(f["online"] for f in street(A)["friends"]))
run(f"update public.user_privacy_settings set show_online_status = true where user_id = '{D}'")
check("a stranger is not on it", all(f["id"] != L for f in s["friends"]) and street(L)["friends"] == [])
run(f"insert into public.user_blocks(blocker_id, blocked_id) values ('{B}', '{A}')")
s = street(A)
check("somebody who blocked me is gone", s["total"] == 9 and all(f["id"] != B for f in s["friends"]), s)
check("refused without a session", "permission denied" in js("select public.home_street()", role="anon")[1] and "permission denied" in run(f"select public._street_house('{D}', '{A}')", A)[1])

print("== how the homes look")
here(D)
print("  ", run("select count(*) from public.land_areas where id = 'i1-a'")[0], claim(D, 5)[1])
d = of(A, D)
check("the kind and the roof of a house on the map", d["style"] == "villa" and d["roof"] == 3 and "floor" not in d and d["built"] is False and d["can_visit"] is False and d["can_knock"] is False, d)
check("nobody without a place gets a kind", "style" not in of(D, A))
here(E)
print("  ", claim(E, 6, "own", 0, json.dumps(dict(v=1, levels=[{}, {}], roofs=[dict(k=1)])))[1])
e = of(A, E)
check("a home as built: storeys and roof, never its outline", e["style"] == "own" and e["storeys"] == 2 and e["top"] == 1 and "mini" not in e, e)
here(F)
run(f"with b as (insert into public.land_buildings(area_id, no, founder_id, manager_id, floors) values ('i1-a', 7, '{F}', '{F}', 4) returning id) insert into public.land_claims(owner_id, area_id, no, building_id, floor) select '{F}', 'i1-a', 7, id, 2 from b")
f = of(A, F)
check("an apartment: its floor of how many", f["floor"] == 2 and f["floors"] == 4, f)
print("  ", home(D, "friends")[1], home(E, "private")[1])
d, e = of(A, D), of(A, E)
check("a home open to friends can be entered", d["built"] and d["can_visit"] and not d["can_knock"], d)
check("a closed one is knocked at", e["built"] and not e["can_visit"] and e["can_knock"] and e["people"] == 0, e)
run(f"update public.homes set knock = false where owner_id = '{E}'")
check("unless nobody may knock", of(A, E)["can_knock"] is False)
check("my own home is always open to me", street(E)["me"]["can_visit"] is True and street(E)["me"]["style"] == "own")

print("== only if it changed")
one = js("select public.home_street()", A)[0]
check("the same answer is not sent again", js(f"select public.home_street('{one['hash']}')", A)[0] == {"same": True})
run(f"update public.land_claims set roof = 7 where owner_id = '{D}'")
check("a changed one is", js(f"select public.home_street('{one['hash']}')", A)[0].get("value", {}).get("friends", [{}])[0] is not None and of(A, D)["roof"] == 7)

print("== rollback")
e = apply(DOWN, "rollback")
check("rolls back", "ERROR" not in e and "does not exist" in js("select public.home_street()", A)[1], e)
e = apply(NEW)
check("applies again", "ERROR" not in e and street(A)["total"] == 9, e)
print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
