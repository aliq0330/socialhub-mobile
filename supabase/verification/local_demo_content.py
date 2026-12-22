# Demo content (20261226000000_demo_content.sql + rollback) against a LOCAL throwaway Postgres 16 with every earlier migration applied.
# Not for production. Proves: nothing happens without the owner's account; with it the owner is admin and the content is there; real
# people get no notification from it; only an admin can load or remove it; removal takes demo content only and leaves real people whole.
# Setup: createdb -h /tmp -p 5544 -U postgres -T template0 -E UTF8 --locale=C.UTF-8 demo && python3 local_demo_content.py demo
import json, pathlib, subprocess, sys, uuid

ROOT = pathlib.Path(__file__).resolve().parent.parent
DB = sys.argv[1] if len(sys.argv) > 1 else "demo"
PG = ["psql", "-h", "/tmp", "-p", "5544", "-U", "postgres", "-d", DB, "-At"]
NEW, DOWN = "20261226000000_demo_content.sql", "20261226000000_demo_content.down.sql"
REAL_NOTES = "select count(*) from public.notification_events where user_id::text not like 'de300000%'"
passed = failed = 0


def run(sql="", user=None, file=None):
    pre = f"set role authenticated; select set_config('request.jwt.claim.sub','{user}',false);" if user else ""
    p = subprocess.run(PG + (["-f", str(file)] if file else ["-c", pre + sql]), capture_output=True, text=True)
    out = [l for l in p.stdout.split("\n") if l != ""]
    return out[2:] if user else out, p.stderr.strip()


def val(sql, user=None):
    out, err = run(sql, user)
    return (out[-1] if out else ""), err


def js(sql, user=None):
    v, err = val(sql, user)
    try:
        return json.loads(v), err
    except json.JSONDecodeError:
        return None, err or v


def check(name, cond, info=""):
    global passed, failed
    passed, failed = passed + bool(cond), failed + (not cond)
    print("  PASS" if cond else "  FAIL", name, "" if cond else str(info)[:500])


def snapshot():
    """Everything a real person owns or can see changing, as one string."""
    return val("""select md5(string_agg(x, '|' order by x)) from (
      select 'p' || p::text x from public.profiles p where not (p.id::text like 'de300000%')
      union all select 'o' || p::text from public.posts p where not (p.author_id::text like 'de300000%') and p.visibility <> 'community'
      union all select 'c' || c::text from public.post_comments c join public.posts p on p.id = c.post_id where not (p.author_id::text like 'de300000%')
      union all select 'k' || c::text from public.communities c where not (c.id::text like 'de300000%')
      union all select 'e' || e::text from public.world_events e where not (e.owner_id::text like 'de300000%')
      union all select 'f' || f::text from public.friendships f where not (f.requester_id::text like 'de300000%')) s""")[0]


for f in ("verification/shim.sql", "verification/shim_realtime.sql", "verification/shim_chat.sql"):
    run(file=ROOT / f)
run("do $$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if; end $$; grant usage on schema public to service_role")
# the columns of the real auth.users the migration fills in when they exist
run("alter table auth.users add column instance_id uuid, add column aud text, add column role text, add column raw_app_meta_data jsonb, add column encrypted_password text,"
    " add column confirmation_token text, add column recovery_token text, add column email_change_token_new text, add column email_change text,"
    " add column created_at timestamptz, add column updated_at timestamptz")
for m in sorted(p.name for p in (ROOT / "migrations").glob("*.sql")):
    if m < NEW:
        _, e = run(file=ROOT / "migrations" / m)
        assert "ERROR" not in e, (m, e)

print("== without the owner's account")
_, e = run(file=ROOT / "migrations" / NEW)
check("applies", "ERROR" not in e and "WARNING" not in e, e)
check("loads nothing and makes nobody staff", val("select (select count(*) from public.profiles) + (select count(*) from public.platform_staff)")[0] == "0")

OWNER, REAL, OTHER = (str(uuid.uuid4()) for _ in range(3))
for i, n in ((OWNER, "aliq03"), (REAL, "real_person"), (OTHER, "other_person")):
    run(f"insert into auth.users(id,email,raw_user_meta_data) values('{i}','{n}@x.co','{{\"username\":\"{n}\",\"display_name\":\"{n}\"}}')")
run(f"insert into public.tag_follows (user_id, tag) values ('{REAL}', 'film'), ('{REAL}', 'okey')", REAL)
run(f"insert into public.friendships(requester_id, addressee_id, status) values ('{REAL}','{OTHER}','accepted')")
run(f"select public.create_post('{uuid.uuid4()}', 'benim gönderim #film', 'public')", REAL)
run("select public.create_community('Gerçek', 'gercek', 'x', 'social', 'public')", REAL)
notes0 = val(REAL_NOTES)[0]
before = snapshot()

print("== with the owner's account")
_, e = run(file=ROOT / "migrations" / NEW)
check("applies again", "ERROR" not in e and "WARNING" not in e, e)
check("the owner is admin", val("select public.my_staff_role()", OWNER)[0] == "admin")
check("nobody else is staff", val("select count(*) from public.platform_staff")[0] == "1")
n, e = js("select public.admin_demo_status()", OWNER)
check("16 accounts, 40 posts, 83 comments, 5 communities, 8 events", n == {"accounts": 16, "posts": 40, "comments": 83, "communities": 5, "events": 8}, (n, e))
check("every account kept its username", val("select count(*) from public.profiles where id::text like 'de300000%' and username ~ '^user_'")[0] == "0")
check("every account has a public profile, a bio and an avatar", val("""select count(*) from public.profiles p join public.avatars a on a.user_id = p.id
  join public.user_privacy_settings s on s.user_id = p.id where p.id::text like 'de300000%' and p.bio is not null and s.profile_visibility = 'public'""")[0] == "16")
check("no e-mail, no password, no null token (nobody can sign in, Auth can list them)", val("""select count(*) from auth.users where id::text like 'de300000%'
  and email is null and encrypted_password = '' and confirmation_token = '' and recovery_token = '' and email_change = '' and email_change_token_new = '' and aud = 'authenticated'""")[0] == "16")
check("nobody real was notified", val(REAL_NOTES)[0] == notes0, val("select type, params from public.notification_events where user_id::text not like 'de300000%'"))
check("nothing of a real person changed", snapshot() == before)
check("demo accounts act only on demo content", val("""select (select count(*) from public.post_likes l join public.posts p on p.id = l.post_id where l.user_id::text like 'de300000%' and p.author_id::text not like 'de300000%')
  + (select count(*) from public.post_comments c join public.posts p on p.id = c.post_id where c.author_id::text like 'de300000%' and p.author_id::text not like 'de300000%')
  + (select count(*) from public.friendships f where (f.requester_id::text like 'de300000%') <> (f.addressee_id::text like 'de300000%'))""")[0] == "0")
check("counters are the real numbers", val("""select count(*) from public.posts p where p.like_count <> (select count(*) from public.post_likes l where l.post_id = p.id)
  or p.comment_count <> (select count(*) from public.post_comments c where c.post_id = p.id)""")[0] == "0")
check("replies sit under a top comment of the same post", val("""select count(*) from public.post_comments c join public.post_comments r on r.id = c.parent_id where r.parent_id is not null or r.post_id <> c.post_id""")[0] == "0")
check("nothing is dated in the future", val("select (select count(*) from public.posts where created_at > now()) + (select count(*) from public.post_comments where created_at > now())")[0] == "0")
check("no coins or XP on a leaderboard", val("select (select count(*) from public.reward_profiles where user_id::text like 'de300000%' and xp > 0)")[0] == "0")
check("event numbers are right and fit", val("select count(*) from public.world_events e where e.going_count <> (select count(*) from public.world_event_participants p where p.event_id = e.id and p.status='going') or e.going_count > e.max_participants")[0] == "0")
check("member numbers are right", val("select count(*) from public.communities c where c.member_count <> (select count(*) from public.community_members m where m.community_id = c.id)")[0] == "0")

print("== what a real person sees")
feed, e = js("select public.feed_page('all')", REAL)
check("the feed shows demo posts", feed is not None and "de300000" in json.dumps(feed), e)
check("events are discoverable", val("select count(*) from public.discover_events('upcoming')", REAL)[0] == "8")
check("tags trend", "müzik" in val("select public.trending_tags(10)", REAL)[0])
check("avatars are readable", val("select count(*) from public.avatars where user_id::text like 'de300000%'", REAL)[0] == "16")
_, e = val(f"select public.send_friend_request('de300000-0000-4000-8000-000000000001')", REAL)
check("a friend request to a demo account is refused", "ERROR" in e, e)

print("== only an admin")
for fn in ("admin_demo_status", "admin_demo_load", "admin_demo_remove"):
    r, e = js(f"select public.{fn}()", REAL)
    check(f"{fn}: a normal person is refused", r == {"error": "forbidden"}, (r, e))
run(f"insert into public.platform_staff(user_id, role) values ('{OTHER}','moderator')")
check("a moderator is refused", js("select public.admin_demo_remove()", OTHER)[0] == {"error": "forbidden"})
for fn in ("_demo_load()", "_demo_remove()", "_demo_counts()"):
    check(f"{fn} is not callable by the app", "permission denied" in val(f"select public.{fn}", REAL)[1])
check("it is all still there", js("select public.admin_demo_status()", OWNER)[0]["accounts"] == 16)

print("== a real person takes part, then the owner removes it")
post = val("select id from public.posts where author_id::text like 'de300000%' and visibility='public' order by created_at desc limit 1")[0]
com = val("select id from public.communities where slug='ornek-oyun-gecesi'")[0]
ev = val("select id from public.world_events where owner_id::text like 'de300000%' order by starts_at limit 1")[0]
check("comment on a demo post", js(f"select public.add_comment('{uuid.uuid4()}', '{post}', 'selam')", REAL)[0] is not None)
check("like a demo post", "ERROR" not in val(f"select public.set_post_like('{post}', true)", REAL)[1], val(f"select public.set_post_like('{post}', true)", REAL)[1])
check("join a demo community", "ERROR" not in val(f"select public.join_community('{com}')", REAL)[1], val(f"select public.join_community('{com}')", REAL)[1])
check("post in it", js(f"select public.create_post('{uuid.uuid4()}', 'merhaba', 'community', '{com}')", REAL)[0] is not None)
check("join a demo event", "ERROR" not in val(f"select public.join_event('{ev}')", REAL)[1])
r, e = js("select public.admin_demo_remove()", OWNER)
check("everything is gone", r == {"accounts": 0, "posts": 0, "comments": 0, "communities": 0, "events": 0}, (r, e))
check("no account, message, conversation or tag is left behind", val("""select (select count(*) from auth.users where id::text like 'de300000%') + (select count(*) from public.messages)
  + (select count(*) from public.conversations c where c.type = 'channel' and not exists (select 1 from public.community_channels ch where ch.conversation_id = c.id))
  + (select count(*) from public.post_hashtags h where tag <> 'film')""")[0] == "0")
check("real people are untouched", snapshot() == before)
check("no leftover notification", val(REAL_NOTES)[0] == notes0, val("select type, params from public.notification_events where user_id::text not like 'de300000%'"))
check("the removal is in the audit log", val("select count(*) from public.admin_audit_log where action = 'demo_remove'")[0] == "1")
check("the owner is still admin", val("select public.my_staff_role()", OWNER)[0] == "admin")

print("== loading again")
r, e = js("select public.admin_demo_load()", OWNER)
check("load from the panel", r is not None and r.get("accounts") == 16, (r, e))
r, e = js("select public.admin_demo_load()", OWNER)
check("loading twice replaces, never doubles", r is not None and r.get("posts") == 40 and r.get("communities") == 5, (r, e))

print("== rollback")
_, e = run(file=ROOT / "rollback" / DOWN)
check("rollback", "ERROR" not in e, e)
check("no demo account and no function is left", val("select (select count(*) from public.profiles where id::text like 'de300000%') + (select count(*) from pg_proc where proname like '%demo%')")[0] == "0")
check("real people are untouched after the rollback", snapshot() == before)
_, e = run(file=ROOT / "migrations" / NEW)
check("applies again after the rollback", "ERROR" not in e and "WARNING" not in e, e)
print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
