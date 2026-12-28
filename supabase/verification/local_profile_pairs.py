# Two avatars on one profile: migration 20270227000000_profile_pairs.sql (+ rollback) against a LOCAL throwaway Postgres 16 with every earlier
# migration applied first. Not for production. Users are independent auth.users rows acting through their own JWT claim; refusals must come
# from the DATABASE. The bond's points are stood in for by a fixed number.
# Setup: createdb -h /tmp -p 5544 -U postgres -T template0 -E UTF8 --locale=C.UTF-8 pairs && python3 local_profile_pairs.py pairs
import json, pathlib, subprocess, sys, uuid

ROOT = pathlib.Path(__file__).resolve().parent.parent
DB = sys.argv[1] if len(sys.argv) > 1 else "pairs"
PG = ["psql", "-h", "/tmp", "-p", "5544", "-U", "postgres", "-d", DB, "-At", "-v", "ON_ERROR_STOP=0"]
NEW, DOWN = "20270227000000_profile_pairs.sql", "20270227000000_profile_pairs.down.sql"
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
e = apply(NEW)
check("applies on top of every earlier migration", "ERROR" not in e, e)
e = apply(NEW)
check("applies a second time", "ERROR" not in e, e)

U = {n: str(uuid.uuid4()) for n in "abcde"}
for n, i in U.items():
    run(f"insert into auth.users(id,email,raw_user_meta_data) values('{i}','{n}@x.co','{{\"username\":\"user_{n}x\",\"display_name\":\"User {n}\"}}')")
A, B, C, D, E = (U[n] for n in "abcde")  # A, B, C friends of each other; D stranger with an account; E friend of A
run("update public.user_privacy_settings set profile_visibility = 'public'")
for x, y in ((A, B), (A, C), (B, C), (A, E)):
    run(f"insert into public.friendships(requester_id, addressee_id, status) values ('{x}','{y}','accepted')")


def ask(who, to, rid=None):
    rid = rid or str(uuid.uuid4())
    return rid, run(f"select public.pair_ask('{to}', '{rid}')", who)[1]


def answer(who, rid, yes):
    return run(f"select public.pair_answer('{rid}', {str(yes).lower()})", who)[1]


def pair(of, viewer):
    return js(f"select public.pair_of('{of}')", viewer)[0]


def bond(points):
    run("create or replace function public._bond_matches(me uuid, other uuid) returns table (session_id uuid, game_id text, played_at timestamptz, versus text, points integer, total integer) language sql stable set search_path = '' as $$ "
        f"select gen_random_uuid(), 'x'::text, now(), 'me'::text, {points}, {points} $$")


print("== asking")
check("a stranger cannot be asked", "not_friends" in ask(A, D)[1])
check("nor oneself", "invalid_settings" in ask(A, A)[1])
bond(199)
check("199 points are too few", "bond_too_low" in ask(A, B)[1])
bond(200)
f, e = js("select public.pair_friends()", A)
check("the list names my friends, what is needed and who is free", f and f["need"] == 200 and len(f["friends"]) == 3 and all(x["points"] == 200 and not x["taken"] for x in f["friends"]), (f, e))
check("may I ask", run(f"select public.pair_may('{B}')", A)[0] == "t" and run(f"select public.pair_may('{D}')", A)[0] == "f" and run(f"select public.pair_may('{A}')", A)[0] == "f")
R, e = ask(A, B)
check("200 points are enough", e == "", e)
check("the same request again changes nothing", ask(A, B, R)[1] == "" and run("select count(*) from public.profile_pair_asks")[0] == "1")
check("one open request at a time", "pair_open" in ask(A, C)[1])
check("the other one is told once", run(f"select count(*) from public.notification_events where user_id = '{B}' and type = 'pair_ask'")[0] == "1")
check("asking back points to the open request", "pair_waiting" in ask(B, A)[1])
h, e = js("select public.pair_home()", B)
check("it waits on my page", h and h["pair"] is None and h["asked"] is None and [q["id"] for q in h["asked_me"]] == [R] and h["asked_me"][0]["person"]["id"] == A, (h, e))
check("nothing shows before the answer", pair(A, C) is None)

print("== answering")
check("the asker cannot say yes", "not_allowed" in answer(A, R, True))
check("a third person cannot answer", "not_found" in answer(C, R, True))
check("no removes it", answer(B, R, False) == "" and run("select count(*) from public.profile_pair_asks")[0] == "0" and pair(A, B) is None)
R, _ = ask(A, B)
check("the asker can take it back", answer(A, R, False) == "" and "not_found" in answer(B, R, True))
R, _ = ask(A, B)
R2, _ = ask(C, B)
check("yes", answer(B, R, True) == "")
check("both profiles show the other one", (pair(A, C) or {}).get("partner", {}).get("id") == B and (pair(B, C) or {}).get("partner", {}).get("id") == A and pair(A, C)["kind"] == "friends", pair(A, C))
check("the asker is told", run(f"select count(*) from public.notification_events where user_id = '{A}' and type = 'pair_accepted'")[0] == "1")
check("the other open requests are gone", "not_found" in answer(B, R2, True) and run("select count(*) from public.profile_pair_asks")[0] == "0")
check("who stands with somebody cannot be asked", "pair_taken" in ask(C, B)[1])
check("and the page does not offer it", run(f"select public.pair_may('{B}')", C)[0] == "f" and run(f"select public.pair_may('{C}')", A)[0] == "f")
check("nor ask", "pair_mine" in ask(A, C)[1])

print("== who sees it")
check("a stranger sees public profiles", pair(A, D) is not None)
run(f"update public.user_privacy_settings set profile_visibility = 'friends' where user_id = '{B}'")
check("who may not see B sees A alone", pair(A, D) is None and pair(B, D) is None and pair(A, C) is not None)
run(f"update public.user_privacy_settings set profile_visibility = 'private' where user_id = '{B}'")
h, _ = js("select public.pair_home()", A)
check("my own page still names a hidden partner, so that I can end it", h["pair"]["partner"]["id"] == B, h)
run(f"update public.user_privacy_settings set profile_visibility = 'public' where user_id = '{B}'")
run(f"insert into public.user_blocks(blocker_id, blocked_id) values ('{D}','{B}')")
check("nobody sees a person they blocked", pair(A, D) is None)
v, e = js(f"select public.pair_of('{A}')", role="anon")
check("not without an account", "permission denied" in e, (v, e))
v, e = run("select count(*) from public.profile_pairs", C)
check("the tables are closed", "permission denied" in e and "permission denied" in run("select count(*) from public.profile_pair_asks", C)[1] and "permission denied" in run(f"insert into public.profile_pairs(a,b) values ('{C}','{E}')", C)[1], e)
for fn in (f"_pair_drop('{A}','{B}')", f"_pair_other('{A}')", f"_pair_kind('{A}','{B}')", f"_pair_refusal('{A}','{B}')"):
    check(f"{fn.split('(')[0]} is not for clients", "permission denied" in run(f"select public.{fn}", C)[1])

print("== what they are to each other")
bond(0)
run(f"with c as (insert into public.couples(a, b, ring) values ('{B}','{A}','ring_gold') returning id) insert into public.couple_members select x, c.id from c, unnest(array['{A}','{B}']::uuid[]) x")
check("engaged", pair(A, C)["kind"] == "engaged" and pair(A, C)["since"] is not None)
run("update public.couples set status = 'married', married_at = now()")
check("married", pair(B, C)["kind"] == "married")
run("select public.wedding_leave()", A)
check("the end of the marriage ends the picture", pair(A, C) is None and run("select count(*) from public.profile_pairs")[0] == "0")

print("== ending")
bond(500)
R, e = ask(B, C)
check("free again after that", e == "" and answer(C, R, True) == "", e)
check("either may end it", run("select public.pair_end()", C)[1] == "" and pair(B, A) is None)
R, _ = ask(B, C)
answer(C, R, True)
R3, _ = ask(A, E)
run(f"delete from public.friendships where '{B}' in (requester_id, addressee_id) and '{C}' in (requester_id, addressee_id)")
check("the end of the friendship ends it", pair(B, A) is None and run("select count(*) from public.profile_pairs")[0] == "0")
run(f"select public.block_user('{E}')", A)
check("a block removes an open request", "not_found" in answer(E, R3, True) and run("select count(*) from public.profile_pair_asks")[0] == "0", run("select count(*) from public.profile_pair_asks"))
R, _ = ask(A, B)
answer(B, R, True)
run(f"delete from auth.users where id = '{B}'")
check("a deleted account leaves nothing behind", pair(A, C) is None and run("select count(*) from public.profile_pairs")[0] == "0")

print("== rollback")
e = apply(DOWN, "rollback")
check("rolls back", "ERROR" not in e, e)
check("nothing is left", run("select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname ~ '^_?pair_'")[0] == "0" and run("select to_regclass('public.profile_pairs') is null")[0] == "t")
e = run(f"delete from public.friendships where requester_id = '{A}'")[1]
check("friendships still end", e == "", e)
e = apply(NEW)
check("applies again", "ERROR" not in e, e)

print(f"{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
