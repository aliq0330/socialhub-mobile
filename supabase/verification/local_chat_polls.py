# Polls in a chat: 20270304000000_chat_polls.sql (+ rollback) against a LOCAL throwaway Postgres 16 with every other migration applied.
# Not for production.
# Setup: createdb -h /tmp -p 5544 -U postgres -T template0 -E UTF8 --locale=C.UTF-8 cp && python3 local_chat_polls.py cp
import json, pathlib, subprocess, sys, uuid

ROOT = pathlib.Path(__file__).resolve().parent.parent
DB = sys.argv[1] if len(sys.argv) > 1 else "cp"
PG = ["psql", "-X", "-h", "/tmp", "-p", "5544", "-U", "postgres", "-d", DB, "-At", "-v", "ON_ERROR_STOP=0"]
NAME = "20270304000000_chat_polls"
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


for f in ("shim.sql", "shim_realtime.sql", "shim_chat.sql", "shim_net.sql"):
    apply(f, "verification")
# what the stand-ins leave out and Supabase has
run("alter table storage.objects add column if not exists created_at timestamptz default now(); alter table auth.users add column if not exists last_sign_in_at timestamptz")
run("do $$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if; end $$; grant usage on schema public to service_role")
for m in sorted(p.name for p in (ROOT / "migrations").glob("*.sql")):
    e = apply(m)
    assert "ERROR" not in e, (m, e)
check("applies again without an error", "ERROR" not in apply(NAME + ".sql"))

U = {n: str(uuid.uuid4()) for n in ("ali", "bora", "cem", "dora")}
for n, i in U.items():
    run(f"insert into auth.users (id, email, raw_user_meta_data) values ('{i}', '{n}@t.local', '{{\"username\": \"{n}_x\", \"display_name\": \"{n.title()}\"}}')")
ali, bora, cem, dora = (U[n] for n in ("ali", "bora", "cem", "dora"))
run(f"insert into public.friendships (requester_id, addressee_id, status, responded_at) values ('{bora}','{ali}','accepted',now()), ('{cem}','{ali}','accepted',now())")
group = js(f"select to_jsonb(public.create_group('Grup', member_ids => array['{bora}','{cem}']::uuid[]))", ali)
G = group[0]["id"] if isinstance(group[0], dict) else group[0]
check("a group of three", bool(G), group)
arr = lambda opts: "array[" + ",".join(f"'{o}'" for o in opts) + "]"
make = lambda who, q="Ne zaman?", opts=("Cuma", "Cumartesi", "Pazar"), many="false", cid=None: js(f"select public.create_poll('{G}', '{q}', {arr(opts)}, {many}{f", '{cid}'" if cid else ''})", who)
vote = lambda who, p, *c: js(f"select public.vote_poll('{p}', '{{{','.join(map(str, c))}}}')", who)
state = lambda who, p: js(f"select public.poll_state('{p}')", who)

print("== making one")
cid = str(uuid.uuid4())
m, e = make(ali, cid=cid)
P = m["id"] if m else None
check("a message with the question and the answers", bool(m) and m["type"] == "text" and m["content"] == "📊 Ne zaman?\n1. Cuma\n2. Cumartesi\n3. Pazar" and m["metadata"] == {"poll": 1} and P == cid, (m, e))
check("sent twice it is one", (make(ali, cid=cid)[0] or {}).get("id") == P and run(f"select count(*) from public.messages where conversation_id = '{G}' and type = 'text'")[0] == "1")
check("the id of somebody else's message is refused", "conflict" in make(bora, cid=cid)[1])
check("somebody outside cannot", "not_member" in make(dora)[1])
check("a visitor cannot", "permission denied" in run(f"select public.create_poll('{G}', 'a', array['b','c'])", role="anon")[1])
for name, q, o in (("no question", " ", ("a", "b")), ("one answer", "s", ("a",)), ("nine answers", "s", tuple("abcdefghi")), ("the same answer twice", "s", ("Evet", " evet")), ("an empty answer", "s", ("a", " ")), ("a long answer", "s", ("a", "b" * 81)), ("a long question", "s" * 201, ("a", "b"))):
    check(f"refused: {name}", "invalid_input" in make(ali, q, o)[1])
check("nothing was sent for those", run(f"select count(*) from public.messages where conversation_id = '{G}' and type = 'text'")[0] == "1")

print("== voting")
s, e = vote(bora, P, 2)
check("a vote", bool(s) and s["counts"] == [0, 1, 0] and s["voters"] == 1 and s["mine"] == [2] and s["can_close"] is False, (s, e))
check("a new one takes its place", vote(bora, P, 3)[0]["counts"] == [0, 0, 1])
check("another person", vote(cem, P, 3)[0]["counts"] == [0, 0, 2])
check("everybody sees the sums and only their own vote", state(ali, P)[0]["mine"] == [] and state(ali, P)[0]["voters"] == 2 and state(ali, P)[0]["can_close"] is True)
check("taken back", vote(cem, P)[0]["counts"] == [0, 0, 1])
check("the message says that the numbers moved", run(f"select metadata from public.messages where id = '{P}'")[0] == '{"poll": 5}', run(f"select metadata from public.messages where id = '{P}'"))
for name, c in (("two answers where one is asked", (1, 2)), ("an answer that is not there", (4,)), ("zero", (0,)), ("a huge number", (70000,))):
    check(f"refused: {name}", "invalid_input" in vote(bora, P, *c)[1], vote(bora, P, *c))
check("somebody outside sees and votes nothing", "not_found" in state(dora, P)[1] and "not_found" in vote(dora, P, 1)[1])
for t in ("polls", "poll_votes"):
    check(f"{t} is closed", "permission denied" in run(f"select * from public.{t}", ali)[1])
check("nobody moves the numbers by hand", "permission denied" in run(f"select public._poll_moved('{P}')", ali)[1])
M = make(bora, "Hangileri?", ("a", "b", "c"), "true")[0]["id"]
check("several answers", vote(ali, M, 1, 3)[0]["counts"] == [1, 0, 1])
check("the same answer twice is refused", "invalid_input" in vote(ali, M, 1, 1)[1])
run(f"update public.messages set metadata = '{{\"poll\": \"x\"}}' where id = '{M}'")
check("a strange number in the message stops nothing", vote(ali, M, 1)[0] is not None)

print("== the end")
check("only its writer closes it", "not_found" in js(f"select public.close_poll('{P}')", bora)[1])
c = js(f"select public.close_poll('{P}')", ali)[0]
check("closed", c["closed"] is True and c["can_close"] is False and c["counts"] == [0, 0, 1])
check("no more votes", "closed" in vote(cem, P, 1)[1])
run(f"select public.delete_chat_message('{M}')", bora)
check("a deleted one is gone", "not_found" in state(ali, M)[1] and "not_found" in vote(ali, M, 1)[1])
run(f"delete from auth.users where id = '{bora}'")
check("a deleted person's votes go too", run(f"select count(*) from public.poll_votes where user_id = '{bora}'")[0] == "0")

print("== rollback")
e = apply(NAME + ".down.sql", "rollback")
check("rolls back", "ERROR" not in e and run("select to_regclass('public.polls') is null and to_regprocedure('public.poll_state(uuid)') is null")[0] == "t", e)
check("the words stay", run(f"select content from public.messages where id = '{P}'")[0].endswith("Pazar"))
check("and forward again", "ERROR" not in apply(NAME + ".sql"))
print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
