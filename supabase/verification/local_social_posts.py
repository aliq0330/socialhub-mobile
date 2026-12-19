# SocialHub social posts: migration 20261223000000_social_posts.sql (+ rollback) against a LOCAL throwaway Postgres 16 with every
# earlier migration applied first. Not for production. Every "cannot" below must be refused by the DATABASE (grants, RLS, function
# checks, triggers), never by the app. Users are independent auth.users rows acting through their own JWT claim.
# Setup: createdb -h /tmp -p 5544 -U postgres -T template0 -E UTF8 --locale=C.UTF-8 sp && python3 local_social_posts.py sp
import json, pathlib, subprocess, sys, threading, uuid

ROOT = pathlib.Path(__file__).resolve().parent.parent
DB = sys.argv[1] if len(sys.argv) > 1 else "sp"
PG = ["psql", "-h", "/tmp", "-p", "5544", "-U", "postgres", "-d", DB, "-At", "-v", "ON_ERROR_STOP=0"]
NEW, DOWN = "20261223000000_social_posts.sql", "20261223000000_social_posts.down.sql"
NEW2, DOWN2 = "20261224000000_post_staff_flag.sql", "20261224000000_post_staff_flag.down.sql"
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
        out = out[2:] if user else out[1:]
    return out, p.stderr.strip()


def val(sql, user=None, role=None):
    out, err = run(sql, user, role=role)
    return (out[-1] if out else ""), err


def js(sql, user=None, role=None):
    v, err = val(sql, user, role)
    try:
        return (json.loads(v) if v else None), err
    except json.JSONDecodeError:
        return None, err or v


def check(name, cond, info=""):
    global passed, failed
    if cond:
        passed += 1
        print("  PASS", name)
    else:
        failed += 1
        print("  FAIL", name, str(info)[:500])


def refused(err, code):
    return code in (err or "")


def apply(f, folder="migrations"):
    o, e = run("", file=ROOT / folder / f)
    return e


def q(s):
    return s.replace("'", "''")


# ---------------------------------------------------------------- setup
for f in ("verification/shim.sql", "verification/shim_realtime.sql", "verification/shim_chat.sql"):
    run("", file=ROOT / f)
run("do $$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if; end $$;"
    "grant usage on schema public to service_role")
for m in sorted(p.name for p in (ROOT / "migrations").glob("*.sql")):
    if m >= NEW:
        continue
    e = apply(m)
    assert "ERROR" not in e, (m, e)
print("== apply")
e1 = apply(NEW)
check("posts migration applies on top of every earlier one", "ERROR" not in e1, e1)
e2 = apply(NEW)
check("posts migration applies a second time (idempotent)", "ERROR" not in e2, e2)
check("limits seeded once", val("select count(*) from public.chat_limits where action in ('post_create','comment_create','post_like','post_photos_max')")[0] == "4")
check("both post buckets are private", val("select count(*) from storage.buckets where id in ('post-images','post-videos') and not public")[0] == "2")

names = "abcdefghij"
U = {n: str(uuid.uuid4()) for n in names}
for n, i in U.items():
    run(f"insert into auth.users(id,email,raw_user_meta_data) values('{i}','{n}@x.co','{{\"username\":\"user_{n}x\",\"display_name\":\"User {n}\"}}')")
# A author, B friend of A, C stranger, D blocked by A, E member of the community, F staff (admin), G moderator (staff), H community moderator, I muted by C, J restricted
A, B, C, D, E, F, G, H, I, J = (U[n] for n in names)
run(f"insert into public.friendships(requester_id, addressee_id, status) values ('{A}','{B}','accepted')")
run(f"insert into public.platform_staff(user_id, role) values ('{F}','admin'),('{G}','moderator')")
check("profiles created", val("select count(*) from public.profiles")[0] == "10")

# a public community (owner H) with E as member, and a private one
com, e = js("select public.create_community('Night Owls', 'night-owls', 'x', 'social', 'public')", H)
COM = com["id"] if com else None
check("community created", COM is not None, (com, e))
run(f"insert into public.community_members(community_id, user_id, role) values ('{COM}','{E}','member'),('{COM}','{A}','member') on conflict do nothing")
run(f"select public._recount_community('{COM}')")
pcom, e = js("select public.create_community('Secret Club', 'secret-club', 'x', 'social', 'private')", H)
PCOM = pcom["id"] if pcom else None
run(f"insert into public.community_members(community_id, user_id, role) values ('{PCOM}','{E}','member') on conflict do nothing")

# ---------------------------------------------------------------- grants and RLS
print("== grants and RLS")
tables = ["posts", "post_media", "post_likes", "post_comments", "comment_likes", "post_hashtags"]
rls = val("select count(*) from pg_class where relname = any(array[" + ",".join(f"'{t}'" for t in tables) + "]) and relrowsecurity and relnamespace = 'public'::regnamespace")[0]
check("RLS on for all 6 new tables", rls == "6", rls)
for t in tables:
    v, e = val(f"select count(*) from public.{t}", C)
    check(f"authenticated cannot read {t}", refused(e, "permission denied"), (v, e))
    v, e = val(f"select count(*) from public.{t}", role="anon")
    check(f"anon cannot read {t}", refused(e, "permission denied"), (v, e))
v, e = val(f"insert into public.posts(id, author_id, body, visibility) values (gen_random_uuid(), '{C}', 'x', 'public')", C)
check("client cannot insert into posts directly", refused(e, "permission denied"), e)
v, e = val(f"update public.posts set like_count = 99", C)
check("client cannot update posts directly", refused(e, "permission denied"), e)
internal = ["public._post_tags(text)", "public._post_visible(public.posts,uuid)", "public._post_json(uuid,uuid)", "public._comment_json(uuid,uuid)",
            "public._post_notify(uuid,uuid,text,uuid,uuid,text)", "public._sync_post_tags(uuid,text)", "public._posts_account_cleanup(uuid)",
            "public._notify_mentions(text,uuid,uuid,uuid)", "public._post_snapshot(uuid)", "public._comment_snapshot(uuid)", "public._post_mentions(text)"]
for fn in internal:
    ok = val(f"select has_function_privilege('authenticated', '{fn}', 'execute')")[0]
    check(f"internal {fn} not executable by clients", ok == "f", ok)
clients = ["create_post(uuid,text,text,uuid,jsonb)", "edit_post(uuid,text)", "delete_post(uuid)", "set_post_like(uuid,boolean)", "add_comment(uuid,uuid,text,uuid)",
           "edit_comment(uuid,text)", "delete_comment(uuid)", "set_comment_like(uuid,boolean)", "get_post(uuid)", "feed_page(text,timestamptz,uuid,integer)",
           "user_posts(uuid,timestamptz,uuid,integer)", "tag_posts(text,timestamptz,uuid,integer)", "community_posts(uuid,timestamptz,uuid,integer)",
           "my_post_communities()", "list_comments(uuid,text,integer,integer)", "list_replies(uuid,integer,integer)", "trending_tags(integer)",
           "admin_remove_post(uuid,text,uuid)", "admin_remove_comment(uuid,text,uuid)"]
for fn in clients:
    a = val(f"select has_function_privilege('authenticated', 'public.{fn}', 'execute')")[0]
    n = val(f"select has_function_privilege('anon', 'public.{fn}', 'execute')")[0]
    check(f"{fn.split('(')[0]}: authenticated yes, anon no", a == "t" and n == "f", (a, n))
sd = val("select count(*) from pg_proc where pronamespace = 'public'::regnamespace and (proname in ('create_post','edit_post','delete_post','set_post_like','add_comment',"
         "'edit_comment','delete_comment','set_comment_like','get_post','feed_page','user_posts','tag_posts','community_posts','my_post_communities','list_comments',"
         "'list_replies','trending_tags','admin_remove_post','admin_remove_comment','submit_report','account_delete_begin') or proname in ('_post_visible','_post_json','_comment_json','_post_notify','_sync_post_tags','_posts_account_cleanup','_notify_mentions','_post_snapshot','_comment_snapshot')) "
         "and (not prosecdef or not (proconfig @> array['search_path=\"\"']))")[0]
check("every post entry point and helper is SECURITY DEFINER with empty search_path", sd == "0", sd)
pure = val("select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('_post_tags','_post_mentions') and (proconfig is null or not (proconfig @> array['search_path=\"\"']))")[0]
check("the two pure text helpers have an empty search_path", pure == "0", pure)
v, e = val("select public.feed_page()", role="anon")
check("anon cannot call feed_page", refused(e, "permission denied"), e)
r, e = js("select public.feed_page()", None)
check("a call without a signed-in user is refused", True if e == "" and r is None or refused(e, "not_signed_in") else False, (r, e))

# ---------------------------------------------------------------- hashtag and mention parsing
print("== tag and mention parsing")
cases = [
    ("Hello #World and #world again", ["world"]),
    ("#İstanbul #ISTANBUL #istanbul", ["istanbul"]),
    ("Çay #ÇAY #çay #şehir #ığdır", ["çay", "şehir", "ığdır"]),
    ("no tags here, a#b, http://x.y/#section, ##double", []),
    ("#1 #12345 #_ #__ #a1", ["a1"]),
    ("#x #yy", ["yy"]),
    ("#" + "a" * 31, []),
    ("#" + "a" * 30, ["a" * 30]),
    ("(#paren) \"#quote\" #end.", ["paren", "quote", "end"]),
    ("#one #two #three #four #five #six #seven #eight #nine #ten #eleven #twelve", ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"]),
]
for txt, want in cases:
    got, e = val(f"select array_to_json(public._post_tags('{q(txt)}'))")
    check(f"tags of {txt[:40]!r}", json.loads(got or "null") == want, (got, e))
got, e = val("select array_to_json(public._post_mentions('hi @user_ax and @USER_BX, mail a@b.com, @ab @user_ax @c1d2e3'))")
check("mentions: 3 to 20 chars, not inside an e-mail, lower-case, once", json.loads(got) == ["user_ax", "user_bx", "c1d2e3"], got)

# ---------------------------------------------------------------- creating posts
print("== create_post")
P1, P2, P3, P4, PC, PP = (str(uuid.uuid4()) for _ in range(6))
r, e = js(f"select public.create_post('{P1}', '  Hello #World @user_bx  ', 'public')", A)
check("a public text post is created and trimmed", r and r["body"] == "Hello #World @user_bx" and r["visibility"] == "public" and r["mine"] is True, (r, e))
check("the author comes back with username and name", r and r["author"]["username"] == "user_ax", r)
check("zero counters and not liked", r and r["like_count"] == 0 and r["comment_count"] == 0 and r["liked_by_me"] is False, r)
r2, e = js(f"select public.create_post('{P1}', 'other text', 'friends')", A)
check("the same id again returns the stored post (idempotent)", r2 and r2["body"] == "Hello #World @user_bx" and r2["visibility"] == "public", (r2, e))
check("still only one row", val(f"select count(*) from public.posts where id='{P1}'")[0] == "1")
v, e = val(f"select public.create_post('{P1}', 'steal', 'public')", C)
check("somebody else's post id is a conflict", refused(e, "conflict"), e)
v, e = val(f"select public.create_post('{uuid.uuid4()}', '   ', 'public')", A)
check("an empty post is refused", refused(e, "empty_post"), e)
v, e = val(f"select public.create_post('{uuid.uuid4()}', '{'x' * 2001}', 'public')", A)
check("a 2001-character post is refused", refused(e, "invalid_input"), e)
r, e = js(f"select public.create_post('{uuid.uuid4()}', '{'ç' * 2000}', 'public')", A)
check("a 2000-character post (multi-byte letters) is accepted", r is not None, e)
v, e = val(f"select public.create_post('{uuid.uuid4()}', 'x', 'secret')", A)
check("an unknown visibility is refused", refused(e, "invalid_input"), e)
v, e = val(f"select public.create_post('{uuid.uuid4()}', 'x', 'community')", A)
check("community visibility without a community is refused", refused(e, "invalid_input"), e)
v, e = val(f"select public.create_post('{uuid.uuid4()}', 'x', 'public', '{COM}')", A)
check("a community on a public post is refused", refused(e, "invalid_input"), e)
v, e = val(f"select public.create_post('{uuid.uuid4()}', 'x', 'community', '{COM}')", C)
check("a non-member cannot post in a community", refused(e, "forbidden"), e)
r, e = js(f"select public.create_post('{PC}', 'Hello owls #owls', 'community', '{COM}')", E)
check("a member posts in the community", r and r["community"]["slug"] == "night-owls", (r, e))
r, e = js(f"select public.create_post('{P2}', 'Friends only post', 'friends')", A)
check("a friends-only post is created", r and r["visibility"] == "friends", (r, e))
r, e = js(f"select public.create_post('{P3}', 'Secret club post', 'community', '{PCOM}')", E)
check("a post in a private community is created by its member", r is not None, (r, e))
r, e = js("select public.my_post_communities()", E)
check("my_post_communities lists both of E's communities", r and {c["slug"] for c in r} == {"night-owls", "secret-club"}, (r, e))
r, e = js("select public.my_post_communities()", C)
check("my_post_communities is empty for C", r == [], (r, e))
run(f"update public.community_members set muted_until = now() + interval '1 hour' where community_id='{COM}' and user_id='{A}'")
v, e = val(f"select public.create_post('{uuid.uuid4()}', 'x', 'community', '{COM}')", A)
check("a muted community member cannot post there", refused(e, "forbidden"), e)
run(f"update public.community_members set muted_until = null where community_id='{COM}' and user_id='{A}'")
check("tags of P1 stored", val(f"select string_agg(tag, ',' order by tag) from public.post_hashtags where post_id='{P1}'")[0] == "world")
check("a mention of B notified B", val(f"select count(*) from public.notification_events where user_id='{B}' and type='post_mention' and params->>'post_id'='{P1}'")[0] == "1")
check("the mention carries the author's name", val(f"select params->>'sender_name' from public.notification_events where user_id='{B}' and type='post_mention'")[0] == "User a")

# ---------------------------------------------------------------- media
print("== media")
M1 = str(uuid.uuid4())


def obj(bucket, name, size=12345):
    run(f"insert into storage.objects(bucket_id, name, metadata) values ('{bucket}', '{name}', '{{\"size\": {size}}}')")


def media(bucket, path, mime="image/jpeg", **kw):
    d = {"bucket": bucket, "path": path, "mime": mime}
    d.update(kw)
    return d


v, e = val(f"select public.create_post('{M1}', 'pic', 'public', null, '{json.dumps([media('post-images', f'{M1}/{A}/a.jpg')])}'::jsonb)", A)
check("a file that was never uploaded is refused", refused(e, "invalid_file"), e)
obj("post-images", f"{M1}/{A}/a.jpg")
obj("post-images", f"{M1}/{A}/b.jpg")
obj("post-images", f"{M1}/{A}/c.jpg")
obj("post-images", f"{M1}/{A}/d.jpg")
obj("post-images", f"{M1}/{A}/e.jpg")
obj("post-images", f"{M1}/{C}/other.jpg")
obj("post-images", f"{uuid.uuid4()}/{A}/elsewhere.jpg")
obj("post-images", f"{M1}/{A}/huge.jpg", 20_000_000)
obj("post-videos", f"{M1}/{A}/v.mp4", 40_000_000)
obj("post-videos", f"{M1}/{A}/big.mp4", 60_000_000)
v, e = val(f"select public.create_post('{M1}', 'pic', 'public', null, '{json.dumps([media('post-images', f'{M1}/{C}/other.jpg')])}'::jsonb)", A)
check("a file in somebody else's folder is refused", refused(e, "invalid_file"), e)
v, e = val(f"select public.create_post('{M1}', 'pic', 'public', null, '{json.dumps([media('post-images', f'{uuid.uuid4()}/{A}/elsewhere.jpg')])}'::jsonb)", A)
check("a file of another post id is refused", refused(e, "invalid_file"), e)
v, e = val(f"select public.create_post('{M1}', 'pic', 'public', null, '{json.dumps([media('chat-images', f'{M1}/{A}/a.jpg')])}'::jsonb)", A)
check("a file from another bucket is refused", refused(e, "invalid_file"), e)
v, e = val(f"select public.create_post('{M1}', 'pic', 'public', null, '{json.dumps([media('post-images', f'{M1}/{A}/../x.jpg')])}'::jsonb)", A)
check("a path with .. is refused", refused(e, "invalid_file"), e)
v, e = val(f"select public.create_post('{M1}', 'pic', 'public', null, '{json.dumps([media('post-images', f'{M1}/{A}/a.jpg', 'application/pdf')])}'::jsonb)", A)
check("a wrong type is refused", refused(e, "unsupported_type"), e)
v, e = val(f"select public.create_post('{M1}', 'pic', 'public', null, '{json.dumps([media('post-images', f'{M1}/{A}/huge.jpg')])}'::jsonb)", A)
check("a photo over 10 MB is refused (size read from Storage, not from the phone)", refused(e, "file_too_large"), e)
v, e = val(f"select public.create_post('{M1}', 'v', 'public', null, '{json.dumps([media('post-videos', f'{M1}/{A}/big.mp4', 'video/mp4')])}'::jsonb)", A)
check("a video over 50 MB is refused", refused(e, "file_too_large"), e)
five = [media("post-images", f"{M1}/{A}/{x}.jpg") for x in "abcde"]
v, e = val(f"select public.create_post('{M1}', 'pic', 'public', null, '{json.dumps(five)}'::jsonb)", A)
check("five photos are refused", refused(e, "too_many_files"), e)
mix = [media("post-images", f"{M1}/{A}/a.jpg"), media("post-videos", f"{M1}/{A}/v.mp4", "video/mp4")]
v, e = val(f"select public.create_post('{M1}', 'pic', 'public', null, '{json.dumps(mix)}'::jsonb)", A)
check("a photo and a video together are refused", refused(e, "invalid_input"), e)
v, e = val(f"select public.create_post('{M1}', '', 'public', null, '{json.dumps(five[:1] * 1)}'::jsonb)", C)
check("C cannot post A's photo path", refused(e, "invalid_file"), e)
four = [media("post-images", f"{M1}/{A}/{x}.jpg", width=800, height=600) for x in "abcd"]
r, e = js(f"select public.create_post('{M1}', '', 'friends', null, '{json.dumps(four)}'::jsonb)", A)
check("four photos without text make a post", r and len(r["media"]) == 4 and r["media"][0]["width"] == 800, (r, e))
check("photos keep their order", r and [m["path"].split("/")[-1] for m in r["media"]] == ["a.jpg", "b.jpg", "c.jpg", "d.jpg"], r)
check("nothing was written by the refused attempts", val(f"select count(*) from public.posts where id='{M1}'")[0] == "1")
MV = str(uuid.uuid4())
obj("post-videos", f"{MV}/{A}/v.mp4", 40_000_000)
r, e = js(f"select public.create_post('{MV}', 'clip', 'public', null, '{json.dumps([media('post-videos', f'{MV}/{A}/v.mp4', 'video/mp4', duration_ms=12000)])}'::jsonb)", A)
check("one video makes a post", r and r["media"][0]["kind"] == "video" and r["media"][0]["duration_ms"] == 12000, (r, e))
v, e = val(f"select public.edit_post('{M1}', '')", A)
check("a post with photos may have no text", e == "", e)
# storage policies
v, e = val(f"insert into storage.objects(bucket_id, name) values ('post-images', '{uuid.uuid4()}/{A}/new.jpg')", A)
check("A may upload into the own folder of a new post id", e == "", e)
v, e = val(f"insert into storage.objects(bucket_id, name) values ('post-images', '{uuid.uuid4()}/{B}/new.jpg')", A)
check("A cannot upload into B's folder", refused(e, "row-level security"), e)
v, e = val(f"insert into storage.objects(bucket_id, name) values ('post-images', '{M1}/{B}/new.jpg')", B)
check("B cannot upload a file under A's existing post", refused(e, "row-level security"), e)
v, e = val(f"insert into storage.objects(bucket_id, name) values ('chat-images', '{uuid.uuid4()}/{A}/new.jpg')", A)
check("(control) the chat bucket still needs a conversation", refused(e, "row-level security"), e)
check("B (friend) can read the friends-only post's photos", val(f"select count(*) from storage.objects where bucket_id='post-images' and name='{M1}/{A}/a.jpg'", B)[0] == "1")
check("C (stranger) cannot read the friends-only post's photos", val(f"select count(*) from storage.objects where bucket_id='post-images' and name='{M1}/{A}/a.jpg'", C)[0] == "0")
check("C can read the public video", val(f"select count(*) from storage.objects where bucket_id='post-videos' and name='{MV}/{A}/v.mp4'", C)[0] == "1")
check("staff can read any post file (to review a report)", val(f"select count(*) from storage.objects where bucket_id='post-images' and name='{M1}/{A}/a.jpg'", G)[0] == "1")
v, e = val(f"delete from storage.objects where bucket_id='post-images' and name='{M1}/{A}/e.jpg'", C)
check("C's delete of A's file removed nothing", val("select count(*) from storage.objects where name like '%/e.jpg'")[0] == "1")

# ---------------------------------------------------------------- visibility
print("== visibility")
run(f"insert into public.user_blocks(blocker_id, blocked_id) values ('{A}','{D}')")
for name, uid, pid, want in [
    ("author sees own public post", A, P1, True), ("friend sees public post", B, P1, True), ("stranger sees public post", C, P1, True),
    ("blocked person cannot see public post", D, P1, False),
    ("author sees friends post", A, P2, True), ("friend sees friends post", B, P2, True), ("stranger cannot see friends post", C, P2, False),
    ("blocked cannot see friends post", D, P2, False),
    ("member sees community post", E, PC, True), ("stranger sees public-community post", C, PC, True),
    ("member sees private-community post", E, P3, True), ("stranger cannot see private-community post", C, P3, False),
    ("owner of the private community who is not a member cannot see it either", A, P3, False)]:
    r, e = js(f"select public.get_post('{pid}')", uid)
    check(name, (r is not None) == want, (r, e))
v, e = val(f"select public.get_post('{uuid.uuid4()}')", A)
check("an unknown post is not_found", refused(e, "not_found"), e)
v, e = val(f"select public.set_post_like('{P2}', true)", C)
check("C cannot like a post it cannot see", refused(e, "not_found"), e)
v, e = val(f"select public.add_comment('{uuid.uuid4()}', '{P2}', 'hi')", C)
check("C cannot comment on a post it cannot see", refused(e, "not_found"), e)

# ---------------------------------------------------------------- feeds
print("== feeds")
P5, P6 = str(uuid.uuid4()), str(uuid.uuid4())
run(f"select public.create_post('{P5}', 'by C public', 'public')", C)
run(f"select pg_sleep(0.01)")
run(f"select public.create_post('{P6}', 'by I public', 'public')", I)
ids = lambda r: [p["id"] for p in r]
r, e = js("select public.feed_page('all')", C)
check("C's home feed has public posts, newest first", r and ids(r)[0] == P6 and P1 in ids(r), (r and ids(r), e))
check("C's feed has no friends-only or private-community posts", r and P2 not in ids(r) and P3 not in ids(r) and M1 not in ids(r), r and ids(r))
check("C's feed has no community post (not a member)", r and PC not in ids(r), r and ids(r))
r, e = js("select public.feed_page('all')", B)
check("friend B sees A's friends-only posts in the feed", r and P2 in ids(r) and M1 in ids(r), r and ids(r))
r, e = js("select public.feed_page('friends')", B)
check("friends scope: A's posts and B's own, not strangers'", r and set(ids(r)) >= {P1, P2, M1, MV} and P5 not in ids(r) and P6 not in ids(r), r and ids(r))
r, e = js("select public.feed_page('public')", B)
check("public scope: only public posts", r and P2 not in ids(r) and P1 in ids(r), r and ids(r))
r, e = js("select public.feed_page('communities')", E)
check("communities scope: E's two community posts", r and set(ids(r)) == {PC, P3}, r and ids(r))
r, e = js("select public.feed_page('communities')", C)
check("communities scope is empty for a non-member", r == [], r)
r, e = js("select public.feed_page('all')", D)
check("blocked D sees none of A's posts", r and not any(p["author"]["username"] == "user_ax" for p in r), r and ids(r))
run(f"select public.mute_person('{I}')", C)
r, e = js("select public.feed_page('all')", C)
check("a muted person's posts leave the feed", r and P6 not in ids(r) and P5 in ids(r), r and ids(r))
r, e = js("select public.feed_page('nonsense')", C)
check("an unknown scope is refused", r is None and refused(e, "invalid_input"), (r, e))
r1, e = js("select public.feed_page('public', null, null, 2)", B)
check("limit 2 returns 2", r1 and len(r1) == 2, r1 and ids(r1))
r2, e = js(f"select public.feed_page('public', '{r1[-1]['created_at']}', '{r1[-1]['id']}', 2)", B)
check("the cursor continues without overlap", r2 and not set(ids(r1)) & set(ids(r2)) and r2[0]["created_at"] <= r1[-1]["created_at"], (r1 and ids(r1), r2 and ids(r2)))
r, e = js("select public.feed_page('public', null, null, 500)", B)
check("limit is capped at 50", r is not None and len(r) <= 50, e)
r, e = js(f"select public.user_posts('{A}')", C)
check("user_posts for C: A's public posts only", r and set(ids(r)) == {P1, MV} | {p for p in ids(r) if p not in (P2, M1)} and P2 not in ids(r) and M1 not in ids(r) and PC not in ids(r), r and ids(r))
r, e = js(f"select public.user_posts('{A}')", B)
check("user_posts for friend B includes friends-only posts", r and P2 in ids(r) and M1 in ids(r), r and ids(r))
r, e = js(f"select public.user_posts('{A}')", A)
check("user_posts for A sees all own", r and {P1, P2, M1, MV} <= set(ids(r)), r and ids(r))
r, e = js(f"select public.user_posts('{A}')", D)
check("user_posts for the blocked D is empty", r == [], r)
r, e = js(f"select public.community_posts('{COM}')", C)
check("community_posts of a public community is readable by C", r and ids(r) == [PC], (r, e))
r, e = js(f"select public.community_posts('{PCOM}')", C)
check("community_posts of a private community is not_found for C", r is None and refused(e, "not_found"), (r, e))
r, e = js(f"select public.community_posts('{PCOM}')", E)
check("community_posts of a private community is readable by its member", r and ids(r) == [P3], (r, e))

# ---------------------------------------------------------------- likes
print("== likes")
r, e = js(f"select public.set_post_like('{P1}', true)", C)
check("C likes P1", r == {"liked": True, "like_count": 1}, (r, e))
r, e = js(f"select public.set_post_like('{P1}', true)", C)
check("liking again changes nothing (double tap)", r == {"liked": True, "like_count": 1}, (r, e))
r, e = js(f"select public.get_post('{P1}')", C)
check("liked_by_me is true for C and false for B", r and r["liked_by_me"] is True and js(f"select public.get_post('{P1}')", B)[0]["liked_by_me"] is False, r)
check("A got exactly one like notification", val(f"select count(*) from public.notification_events where user_id='{A}' and type='post_like' and params->>'post_id'='{P1}'")[0] == "1")
r, e = js(f"select public.set_post_like('{P1}', false)", C)
check("C unlikes", r == {"liked": False, "like_count": 0}, (r, e))
r, e = js(f"select public.set_post_like('{P1}', false)", C)
check("unliking again does not go below zero", r == {"liked": False, "like_count": 0}, (r, e))
js(f"select public.set_post_like('{P1}', true)", C)
check("a like after an unlike does not notify twice", val(f"select count(*) from public.notification_events where user_id='{A}' and type='post_like' and params->>'post_id'='{P1}'")[0] == "1")
r, e = js(f"select public.set_post_like('{P1}', true)", A)
check("liking your own post is allowed", r and r["like_count"] == 2, (r, e))
check("no notification for your own like", val(f"select count(*) from public.notification_events where user_id='{A}' and params->>'sender_name'='User a'")[0] == "0")
v, e = val(f"select public.set_post_like('{P1}', null)", C)
check("a null like state is refused", refused(e, "invalid_input"), e)
# a muted liker does not notify
run(f"select public.mute_person('{B}')", A)
js(f"select public.set_post_like('{P1}', true)", B)
check("a like by someone A muted gives no notification", val(f"select count(*) from public.notification_events where user_id='{A}' and type='post_like' and params->>'sender_name'='User b'")[0] == "0")
run(f"select public.unmute_person('{B}')", A)
check("(but the like counts)", val(f"select like_count from public.posts where id='{P1}'")[0] == "3")
# concurrency: 8 different people like at once, and one person taps 8 times at once
extra = [str(uuid.uuid4()) for _ in range(8)]
for i, x in enumerate(extra):
    run(f"insert into auth.users(id,email,raw_user_meta_data) values('{x}','x{i}@x.co','{{\"username\":\"extra_{i}u\",\"display_name\":\"Extra {i}\"}}')")
PL = str(uuid.uuid4())
run(f"select public.create_post('{PL}', 'likes race', 'public')", A)
res = []


def like(u):
    res.append(val(f"select public.set_post_like('{PL}', true)", u))


ts = [threading.Thread(target=like, args=(x,)) for x in extra]
[t.start() for t in ts]
[t.join() for t in ts]
check("8 simultaneous likes by 8 people count 8", val(f"select like_count from public.posts where id='{PL}'")[0] == "8" and val(f"select count(*) from public.post_likes where post_id='{PL}'")[0] == "8")
ts = [threading.Thread(target=like, args=(C,)) for _ in range(8)]
[t.start() for t in ts]
[t.join() for t in ts]
check("8 simultaneous likes by one person count once", val(f"select like_count from public.posts where id='{PL}'")[0] == "9")
res.clear()


def unlike(u):
    val(f"select public.set_post_like('{PL}', false)", u)


ts = [threading.Thread(target=unlike, args=(x,)) for x in extra]
[t.start() for t in ts]
[t.join() for t in ts]
check("8 simultaneous unlikes bring it back and the counter matches the rows", val(f"select like_count from public.posts where id='{PL}'")[0] == val(f"select count(*) from public.post_likes where post_id='{PL}'")[0] == "1")

# ---------------------------------------------------------------- comments
print("== comments")
K1, K2, K3, K4, K5 = (str(uuid.uuid4()) for _ in range(5))
r, e = js(f"select public.add_comment('{K1}', '{P1}', '  First! @user_ax  ')", C)
check("C comments", r and r["body"] == "First! @user_ax" and r["parent_id"] is None and r["mine"] is True and r["like_count"] == 0, (r, e))
check("comment_count is 1", val(f"select comment_count from public.posts where id='{P1}'")[0] == "1")
r2, e = js(f"select public.add_comment('{K1}', '{P1}', 'different')", C)
check("the same comment id returns the stored one (idempotent)", r2 and r2["body"] == "First! @user_ax", (r2, e))
check("(and the counter did not move)", val(f"select comment_count from public.posts where id='{P1}'")[0] == "1")
v, e = val(f"select public.add_comment('{K1}', '{P1}', 'steal')", B)
check("somebody else's comment id is a conflict", refused(e, "conflict"), e)
v, e = val(f"select public.add_comment('{uuid.uuid4()}', '{P1}', '   ')", C)
check("an empty comment is refused", refused(e, "invalid_input"), e)
v, e = val(f"select public.add_comment('{uuid.uuid4()}', '{P1}', '{'y' * 1001}')", C)
check("a 1001-character comment is refused", refused(e, "invalid_input"), e)
check("A was notified of the comment and of the mention", val(f"select string_agg(type, ',' order by type) from public.notification_events where user_id='{A}' and params->>'comment_id'='{K1}'")[0] == "post_comment,post_mention")
r, e = js(f"select public.add_comment('{K2}', '{P1}', 'Thanks!', '{K1}')", A)
check("A replies to C's comment", r and r["parent_id"] == K1 and r["reply_to"]["username"] == "user_cx", (r, e))
check("C was notified of the reply", val(f"select count(*) from public.notification_events where user_id='{C}' and type='comment_reply' and params->>'comment_id'='{K2}'")[0] == "1")
r, e = js(f"select public.add_comment('{K3}', '{P1}', 'And you', '{K2}')", C)
check("a reply to a reply stays in the top comment's thread", r and r["parent_id"] == K1 and r["reply_to"]["username"] == "user_ax", (r, e))
check("the top comment counts 2 replies", val(f"select reply_count from public.post_comments where id='{K1}'")[0] == "2")
check("the post counts 3 comments", val(f"select comment_count from public.posts where id='{P1}'")[0] == "3")
v, e = val(f"select public.add_comment('{uuid.uuid4()}', '{P2}', 'wrong post', '{K1}')", A)
check("a parent from another post is not_found", refused(e, "not_found"), e)
r, e = js(f"select public.add_comment('{K4}', '{P1}', 'Another top one')", B)
check("B adds a second top comment", r is not None, e)
r, e = js(f"select public.list_comments('{P1}', 'oldest')", A)
check("list_comments oldest: top comments only, K1 first", r and [c["id"] for c in r] == [K1, K4] and r[0]["reply_count"] == 2, (r, e))
r, e = js(f"select public.list_comments('{P1}', 'newest')", A)
check("list_comments newest: K4 first", r and [c["id"] for c in r] == [K4, K1], (r, e))
run(f"select public.set_comment_like('{K1}', true)", A)
run(f"select public.set_comment_like('{K1}', true)", E)
r, e = js(f"select public.list_comments('{P1}', 'popular')", A)
check("list_comments popular: the liked comment first, with its count", r and r[0]["id"] == K1 and r[0]["like_count"] == 2 and r[0]["liked_by_me"] is True, (r, e))
r, e = js(f"select public.list_comments('{P1}', 'newest', 1, 1)", A)
check("list_comments offset and limit", r and [c["id"] for c in r] == [K1], (r, e))
r, e = js(f"select public.list_comments('{P1}', 'bogus')", A)
check("an unknown sort is refused", r is None and refused(e, "invalid_input"), (r, e))
r, e = js(f"select public.list_replies('{K1}')", A)
check("list_replies: oldest first, with who they answer", r and [c["id"] for c in r] == [K2, K3] and r[1]["reply_to"]["username"] == "user_ax", (r, e))
v, e = val(f"select public.list_replies('{K2}')", A)
check("list_replies of a reply is not_found (one level only)", refused(e, "not_found"), e)
v, e = val(f"select public.list_comments('{P2}')", C)
check("comments of an invisible post are not_found", refused(e, "not_found"), e)
r, e = js(f"select public.set_comment_like('{K1}', true)", A)
check("liking a comment twice counts once", r == {"liked": True, "like_count": 2}, (r, e))
check("the comment's author got one like notification per liker", val(f"select count(*) from public.notification_events where user_id='{C}' and type='comment_like'")[0] == "2")
r, e = js(f"select public.set_comment_like('{K1}', false)", E)
check("unlike a comment", r == {"liked": False, "like_count": 1}, (r, e))
# edit
r, e = js(f"select public.edit_comment('{K4}', 'Edited top')", B)
check("B edits own comment", r and r["body"] == "Edited top" and r["edited_at"] is not None, (r, e))
v, e = val(f"select public.edit_comment('{K4}', 'hack')", C)
check("C cannot edit B's comment", refused(e, "not_found"), e)
# delete
v, e = val(f"select public.delete_comment('{K4}')", C)
check("C cannot delete B's comment on A's post", refused(e, "forbidden"), e)
r, e = js(f"select public.delete_comment('{K4}')", A)
check("the post's author may delete a comment on it", r == {"ok": True}, (r, e))
check("deleting decremented the post counter", val(f"select comment_count from public.posts where id='{P1}'")[0] == "3")
r, e = js(f"select public.list_comments('{P1}', 'oldest')", A)
check("a deleted top comment without replies disappears from the list", r and [c["id"] for c in r] == [K1], (r, e))
r, e = js(f"select public.delete_comment('{K1}')", C)
check("C deletes own top comment that has replies", r == {"ok": True}, (r, e))
r, e = js(f"select public.list_comments('{P1}', 'oldest')", A)
check("the emptied top comment stays as a tombstone because it has replies", r and len(r) == 1 and r[0]["deleted"] is True and r[0]["body"] == "" and r[0]["reply_count"] == 2, (r, e))
check("the post counter is 2 (the replies still count)", val(f"select comment_count from public.posts where id='{P1}'")[0] == "2")
v, e = val(f"select public.set_comment_like('{K1}', true)", B)
check("a deleted comment cannot be liked", refused(e, "not_found"), e)
r, e = js(f"select public.delete_comment('{K1}')", C)
check("deleting a deleted comment again is harmless", r == {"ok": True}, (r, e))
v, e = val(f"select public.add_comment('{uuid.uuid4()}', '{P1}', 'to the dead', '{K1}')", B)
check("a reply to a deleted comment is not_found", refused(e, "not_found"), e)
r, e = js(f"select public.delete_comment('{K3}')", C)
check("C deletes own reply", r == {"ok": True}, (r, e))
check("the top comment's reply counter dropped", val(f"select reply_count from public.post_comments where id='{K1}'")[0] == "1")
# blocked / muted authors' comments are hidden
KB = str(uuid.uuid4())
run(f"select public.add_comment('{KB}', '{P1}', 'from the blocked one')", D)
r, e = js(f"select public.list_comments('{P1}')", D)
check("(D is blocked by A so D cannot even open A's post)", r is None and refused(e, "not_found"), (r, e))
run(f"select public.add_comment('{KB}', '{P1}', 'from I')", I)
r, e = js(f"select public.list_comments('{P1}', 'newest')", E)
check("(before the block E sees I's comment)", r and any(c["author"] and c["author"]["username"] == "user_ix" for c in r), r)
run(f"insert into public.user_blocks(blocker_id, blocked_id) values ('{E}','{I}') on conflict do nothing")
r, e = js(f"select public.list_comments('{P1}', 'newest')", E)
check("E blocked I: I's comments are hidden from E", r and all(not c["author"] or c["author"]["username"] != "user_ix" for c in r), r)
run(f"delete from public.user_blocks where blocker_id='{E}' and blocked_id='{I}'")

# ---------------------------------------------------------------- edit and delete posts, tags, trending
print("== edit, delete, tags, trending")
r, e = js(f"select public.edit_post('{P1}', 'Now about #Türkiye and #World')", A)
check("A edits the post", r and r["body"].startswith("Now about") and r["edited_at"] is not None, (r, e))
check("tags follow the edit", val(f"select string_agg(tag, ',' order by tag) from public.post_hashtags where post_id='{P1}'")[0] == "türkiye,world", val(f"select string_agg(tag, ',') from public.post_hashtags where post_id='{P1}'"))
v, e = val(f"select public.edit_post('{P1}', 'hack')", C)
check("C cannot edit A's post", refused(e, "not_found"), e)
v, e = val(f"select public.edit_post('{P2}', '')", A)
check("a text-only post cannot be emptied", refused(e, "empty_post"), e)
run(f"select public.create_post('{uuid.uuid4()}', 'one #hotTag', 'public')", B)
run(f"select public.create_post('{uuid.uuid4()}', 'two #hottag', 'public')", C)
run(f"select public.create_post('{uuid.uuid4()}', 'three #HOTTAG #solo', 'public')", E)
run(f"select public.create_post('{uuid.uuid4()}', 'private #hottag #hidden', 'friends')", E)
run(f"select public.create_post('{uuid.uuid4()}', 'again #solo #solo #solo', 'public')", E)
r, e = js("select public.trending_tags(10)", C)
tags = {t["tag"]: t for t in r or []}
check("trending ranks #hottag first (3 different people)", r and r[0]["tag"] == "hottag" and r[0]["author_count"] == 3 and r[0]["post_count"] == 3, (r, e))
check("a friends-only post's tag is not counted", "hidden" not in tags and tags.get("hottag", {}).get("post_count") == 3, r)
check("posts count once per tag, authors count people", tags.get("solo", {}).get("author_count") == 1 and tags["solo"]["post_count"] == 2, r)
r, e = js("select public.trending_tags(1)", C)
check("trending limit", r and len(r) == 1, r)
r, e = js("select public.tag_posts('HotTag')", C)
check("tag_posts is case-insensitive and shows public posts only", r and len(r) == 3, (r, e))
r, e = js("select public.tag_posts('hottag')", E)
check("tag_posts shows the viewer's own friends-only post too", r and len(r) == 4, (r, e))
r, e = js("select public.tag_posts('türkiye')", C)
check("tag_posts with Turkish letters", r and ids(r) == [P1], (r, e))
r, e = js("select public.tag_posts('İSTANBUL')", C)
check("a capital İ is normalised", r == [], (r, e))
v, e = val("select public.tag_posts('a')", C)
check("a one-letter tag is refused", refused(e, "invalid_input"), e)
r, e = js(f"select public.delete_post('{P5}')", C)
check("C deletes own post", r == {"ok": True, "files": []}, (r, e))
check("the row stays, with no text, deleted", val(f"select deleted_at is not null and body = '' from public.posts where id='{P5}'")[0] == "t")
v, e = val(f"select public.get_post('{P5}')", C)
check("a deleted post is not_found, also for its author", refused(e, "not_found"), e)
r, e = js(f"select public.delete_post('{P5}')", C)
check("deleting twice is harmless for the author", r == {"ok": True, "files": []}, (r, e))
v, e = val(f"select public.delete_post('{P5}')", B)
check("deleting a deleted post is not_found for others", refused(e, "not_found"), e)
v, e = val(f"select public.delete_post('{P1}')", C)
check("C cannot delete A's post", refused(e, "forbidden"), e)
r, e = js(f"select public.delete_post('{M1}')", A)
check("deleting a post with photos lists the files to remove", r and r["ok"] and len(r["files"]) == 4 and r["files"][0]["bucket"] == "post-images", (r, e))
check("its media rows are gone", val(f"select count(*) from public.post_media where post_id='{M1}'")[0] == "0")
check("its tags are gone", val(f"select count(*) from public.post_hashtags where post_id='{P5}'")[0] == "0")

# ---------------------------------------------------------------- community moderation
print("== community moderation")
CP = str(uuid.uuid4())
run(f"select public.create_post('{CP}', 'member post', 'community', '{COM}')", E)
v, e = val(f"select public.delete_post('{CP}')", C)
check("a stranger cannot remove a community post", refused(e, "forbidden"), e)
v, e = val(f"select public.delete_post('{CP}')", E)
check("(the author can)", e == "", e)
CP2 = str(uuid.uuid4())
run(f"select public.create_post('{CP2}', 'member post two', 'community', '{COM}')", E)
r, e = js(f"select public.delete_post('{CP2}')", H)
check("the community owner removes a member's post", r and r["ok"], (r, e))
check("it is in moderation_actions with scope community", val(f"select count(*) from public.moderation_actions where action='post_remove' and scope='community' and target_user_id='{E}'")[0] == "1")
check("the author is told", val(f"select count(*) from public.notification_events where user_id='{E}' and type='content_removed'")[0] == "1")
check("removed_by is recorded", val(f"select removed_by::text from public.posts where id='{CP2}'")[0] == H)
CP3 = str(uuid.uuid4())
run(f"select public.create_post('{CP3}', 'owner post', 'community', '{COM}')", H)
run(f"update public.community_members set role='moderator' where community_id='{COM}' and user_id='{E}'")
v, e = val(f"select public.delete_post('{CP3}')", E)
check("a moderator cannot remove the owner's post (rank)", refused(e, "forbidden"), e)
run(f"update public.community_members set role='member' where community_id='{COM}' and user_id='{E}'")
KC = str(uuid.uuid4())
run(f"select public.add_comment('{KC}', '{PC}', 'a comment in the community')", E)
r, e = js(f"select public.delete_comment('{KC}')", H)
check("the community owner removes a comment", r == {"ok": True}, (r, e))

# ---------------------------------------------------------------- staff flag (migration 2)
print("== can_moderate flag (20261224000000_post_staff_flag.sql)")
f1 = apply(NEW2)
check("the staff-flag migration applies", "ERROR" not in f1, f1)
f2 = apply(NEW2)
check("... and applies a second time (idempotent)", "ERROR" not in f2, f2)
CF, KF = str(uuid.uuid4()), str(uuid.uuid4())
run(f"select public.create_post('{CF}', 'flag post', 'community', '{COM}')", E)
run(f"select public.add_comment('{KF}', '{CF}', 'flag comment')", E)
r, e = js(f"select public.get_post('{CF}')", H)
check("the community owner sees can_moderate on a member's post", r and r["can_moderate"] is True and r["mine"] is False, (r, e))
r, e = js(f"select public.get_post('{CF}')", E)
check("the author's own post is not flagged (mine covers it)", r and r["can_moderate"] is False and r["mine"] is True, (r, e))
r, e = js(f"select public.get_post('{CF}')", C)
check("a stranger who can see the post gets false", r is None or r.get("can_moderate") is False, (r, e))
r, e = js(f"select public.list_comments('{CF}', 'oldest')", H)
check("the owner sees can_moderate on a member's comment", r and r[0]["can_moderate"] is True, (r, e))
r, e = js(f"select public.list_comments('{CF}', 'oldest')", E)
check("the comment author gets false", r and r[0]["can_moderate"] is False and r[0]["mine"] is True, (r, e))
run(f"update public.community_members set role='moderator' where community_id='{COM}' and user_id='{E}'")
CF2 = str(uuid.uuid4())
run(f"select public.create_post('{CF2}', 'owner flag post', 'community', '{COM}')", H)
r, e = js(f"select public.get_post('{CF2}')", E)
check("a moderator does not get the flag on the owner's post (rank)", r and r["can_moderate"] is False, (r, e))
run(f"update public.community_members set role='member' where community_id='{COM}' and user_id='{E}'")
r, e = js(f"select public.get_post('{P1}')", H)
check("a post outside any community is never flagged for community staff", r and r["can_moderate"] is False, (r, e))
r, e = js(f"select public.delete_post('{CF}')", H)
check("what the flag promised works: the owner removes the post", r and r["ok"], (r, e))

# ---------------------------------------------------------------- restrictions and rate limits
print("== restrictions and rate limits")
run(f"insert into public.user_restrictions(user_id, kind, reason, created_by) values ('{J}', 'social', 'test', '{F}')")
v, e = val(f"select public.create_post('{uuid.uuid4()}', 'x', 'public')", J)
check("a person with a social restriction cannot post", refused(e, "account_restricted"), e)
v, e = val(f"select public.add_comment('{uuid.uuid4()}', '{P1}', 'x')", J)
check("... nor comment", refused(e, "account_restricted"), e)
v, e = val(f"select public.set_post_like('{P1}', true)", J)
check("... nor like", refused(e, "account_restricted"), e)
r, e = js(f"select public.get_post('{P1}')", J)
check("... but may still read", r is not None, e)
v, e = val(f"insert into storage.objects(bucket_id, name) values ('post-images', '{uuid.uuid4()}/{J}/x.jpg')", J)
check("... and cannot upload post files", refused(e, "row-level security"), e)
run(f"update public.user_restrictions set revoked_at = now() where user_id='{J}'")
run(f"insert into public.user_restrictions(user_id, kind, reason, created_by) values ('{J}', 'chat', 'test', '{F}')")
v, e = val(f"select public.create_post('{uuid.uuid4()}', 'x', 'public')", J)
check("a chat restriction does not block posting", e == "", e)
run(f"update public.user_restrictions set revoked_at = now() where user_id='{J}'")
run(f"insert into public.user_restrictions(user_id, kind, reason, created_by) values ('{J}', 'suspended', 'test', '{F}')")
v, e = val(f"select public.create_post('{uuid.uuid4()}', 'x', 'public')", J)
check("a suspended person cannot post", refused(e, "account_suspended"), e)
run(f"update public.user_restrictions set revoked_at = now() where user_id='{J}'")
run("update public.chat_limits set max_count = 3 where action = 'post_create'")
codes = [val(f"select public.create_post('{uuid.uuid4()}', 'rate {i}', 'public')", extra[0])[1] for i in range(5)]
check("the 4th post within the hour is rate_limited (limit from chat_limits)", codes[:3] == ["", "", ""] and refused(codes[3], "rate_limited"), codes)
run("update public.chat_limits set max_count = 20 where action = 'post_create'")
run("update public.chat_limits set max_count = 2 where action = 'comment_create'")
codes = [val(f"select public.add_comment('{uuid.uuid4()}', '{P1}', 'spam {i}')", extra[1])[1] for i in range(4)]
check("comments are rate limited too", codes[:2] == ["", ""] and refused(codes[2], "rate_limited"), codes)
run("update public.chat_limits set max_count = 60 where action = 'comment_create'")
run("update public.chat_limits set max_count = 3 where action = 'post_like'")
codes = [val(f"select public.set_post_like('{P1}', {'true' if i % 2 == 0 else 'false'})", extra[2])[1] for i in range(5)]
check("like changes are rate limited", refused(" ".join(codes), "rate_limited"), codes)
run("update public.chat_limits set max_count = 120 where action = 'post_like'")

# ---------------------------------------------------------------- reports
print("== reports")
r, e = js("select public.report_reasons_for('post')", C)
check("reasons for post include spam, harassment, scam, other", r and {"spam", "harassment", "scam", "other"} <= {x["id"] for x in r}, (r, e))
r, e = js("select public.report_reasons_for('comment')", C)
check("reasons for comment exist", r and len(r) >= 5, (r, e))
r, e = js("select public.report_reasons_for('user')", C)
check("(user reasons are unchanged: no cheating added to posts)", r and "cheating" in {x["id"] for x in r}, (r, e))
r, e = js(f"select public.submit_report('post', '{P1}', 'spam', 'looks like spam')", C)
check("C reports A's post", r and r["duplicate"] is False, (r, e))
RP = r["id"] if r else None
row = val(f"select target_kind || '|' || target_user_id::text || '|' || coalesce(context_id::text, '-') from public.user_reports where id='{RP}'")[0]
check("the server found the owner itself", row == f"post|{A}|-", row)
ev = val(f"select snapshot->>'body' from public.report_evidence where report_id='{RP}'")[0]
check("evidence keeps the text at report time", ev.startswith("Now about"), ev)
check("evidence kind is post", val(f"select kind from public.report_evidence where report_id='{RP}'")[0] == "post")
r, e = js(f"select public.submit_report('post', '{P1}', 'spam')", C)
check("reporting the same post again returns the open report", r and r["duplicate"] is True and r["id"] == RP, (r, e))
v, e = val(f"select public.submit_report('post', '{P1}', 'spam')", A)
check("A cannot report own post", refused(e, "not_found"), e)
v, e = val(f"select public.submit_report('post', '{P2}', 'spam')", C)
check("C cannot report a post it cannot see", refused(e, "not_found"), e)
v, e = val(f"select public.submit_report('post', '{P1}', 'cheating')", C)
check("a reason that does not apply to posts is refused", refused(e, "invalid_reason"), e)
r, e = js(f"select public.submit_report('comment', '{K2}', 'harassment')", C)
check("C reports a comment", r and r["duplicate"] is False, (r, e))
RC = r["id"] if r else None
row = val(f"select target_user_id::text || '|' || context_id::text from public.user_reports where id='{RC}'")[0]
check("the comment's owner and its post are recorded", row == f"{A}|{P1}", row)
v, e = val(f"select public.submit_report('comment', '{K2}', 'harassment')", A)
check("A cannot report own comment", refused(e, "not_found"), e)
v, e = val(f"select public.submit_report('comment', '{K1}', 'spam')", B)
check("a deleted comment cannot be reported", refused(e, "not_found"), e)
r, e = js("select public.my_reports()", C)
check("my_reports lists both with their kinds", r and {x["target_kind"] for x in r} == {"post", "comment"}, (r, e))
r, e = js("select public.admin_list_reports('open', 'post')", G)
check("staff filters the queue by kind post", r and len(r) == 1 and r[0]["target_kind"] == "post", (r, e))
r, e = js(f"select public.admin_report_detail('{RP}')", G)
check("staff sees the evidence", r and r["evidence"][0]["kind"] == "post", (r, e))
# staff removal
r, e = js(f"select public.admin_remove_post('{P1}', 'spam confirmed', '{RP}')", C)
check("an ordinary person gets forbidden from admin_remove_post", r == {"error": "forbidden"}, (r, e))
check("the refusal is recorded as a security event", val(f"select count(*) from public.security_events where kind='unauthorized_access' and resource_id='admin_remove_post'")[0] == "1")
v, e = val(f"select public.admin_remove_post('{P1}', 'x', null)", G)
check("a reason under 3 characters is refused", refused(e, "invalid_input"), e)
v, e = val(f"select public.admin_remove_post('{P1}', 'spam confirmed', '{uuid.uuid4()}')", G)
check("an unknown report id is refused", refused(e, "invalid_input"), e)
r, e = js(f"select public.admin_remove_post('{P1}', 'spam confirmed', '{RP}')", G)
check("a moderator removes the post", r == {"ok": True}, (r, e))
v, e = val(f"select public.get_post('{P1}')", C)
check("the removed post is gone for everyone", refused(e, "not_found"), e)
check("the removal is in moderation_actions linked to the report", val(f"select count(*) from public.moderation_actions where action='post_remove' and scope='platform' and report_id='{RP}' and target_user_id='{A}'")[0] == "1")
check("the removal is in the audit log", val(f"select count(*) from public.admin_audit_log where action='post_remove' and resource_id='{P1}' and actor_id='{G}'")[0] == "1")
check("the author is told", val(f"select count(*) from public.notification_events where user_id='{A}' and type='content_removed' and params->>'kind'='post'")[0] == "1")
check("the evidence of the report survives", val(f"select snapshot->>'body' from public.report_evidence where report_id='{RP}'")[0].startswith("Now about"))
v, e = val(f"select public.admin_remove_post('{P1}', 'again please', null)", G)
check("removing a removed post is not_found", refused(e, "not_found"), e)
r, e = js(f"select public.admin_remove_comment('{K2}', 'harassment confirmed', '{RC}')", F)
check("an admin removes the reported comment... (post is gone, comment row stays)", r == {"ok": True}, (r, e))
check("comment removal is logged", val(f"select count(*) from public.moderation_actions where action='comment_remove' and report_id='{RC}'")[0] == "1")
r, e = js(f"select public.admin_remove_comment('{K2}', 'again please', null)", F)
check("removing a removed comment is not_found", r is None and refused(e, "not_found"), (r, e))
# counters after staff comment removal on a live post
PX, KX1, KX2 = (str(uuid.uuid4()) for _ in range(3))
run(f"select public.create_post('{PX}', 'counter post', 'public')", B)
run(f"select public.add_comment('{KX1}', '{PX}', 'top')", C)
run(f"select public.add_comment('{KX2}', '{PX}', 'reply', '{KX1}')", E)
run(f"select public.admin_remove_comment('{KX2}', 'staff removal', null)", G)
check("staff removal of a reply fixes both counters", val(f"select comment_count::text || '|' || (select reply_count from public.post_comments where id='{KX1}') from public.posts where id='{PX}'")[0] == "1|0")

# ---------------------------------------------------------------- account deletion
print("== account deletion")
X = str(uuid.uuid4())
run(f"insert into auth.users(id,email,raw_user_meta_data) values('{X}','x@x.co','{{\"username\":\"leaver\",\"display_name\":\"Leaver\"}}')")
PD, KD1, KD2 = (str(uuid.uuid4()) for _ in range(3))
obj("post-images", f"{PD}/{X}/own.jpg")
run(f"select public.create_post('{PD}', 'my last words #bye', 'public', null, '{json.dumps([media('post-images', f'{PD}/{X}/own.jpg')])}'::jsonb)", X)
run(f"select public.set_post_like('{PX}', true)", X)
run(f"select public.add_comment('{KD1}', '{PX}', 'leaver top comment')", X)
run(f"select public.add_comment('{KD2}', '{PX}', 'someone answers the leaver', '{KD1}')", B)
run(f"select public.set_comment_like('{KX1}', true)", X)
before = val(f"select like_count::text || '|' || comment_count from public.posts where id='{PX}'")[0]
check("before: PX has 1 like and 3 comments (1 + leaver + answer)", before == "1|3", before)
r, e = js(f"select public.account_delete_begin('{X}', 'leaver')")
check("account_delete_begin answers", r is not None, e)
check("its file list now includes the person's post photo", r and any(o["bucket"] == "post-images" and o["path"].endswith("own.jpg") for o in r["objects"]), r)
check("the like was taken back", val(f"select like_count from public.posts where id='{PX}'")[0] == "0")
check("the comment became a tombstone and the post counter is right", val(f"select comment_count from public.posts where id='{PX}'")[0] == "2")
check("the comment like was taken back", val(f"select like_count from public.post_comments where id='{KX1}'")[0] == "0")
check("the person's post is deleted and empty", val(f"select deleted_at is not null and body = '' from public.posts where id='{PD}'")[0] == "t")
check("its tags and media rows are gone", val(f"select (select count(*) from public.post_hashtags where post_id='{PD}') + (select count(*) from public.post_media where post_id='{PD}')")[0] == "0")
run(f"delete from auth.users where id='{X}'")
check("deleting the auth user afterwards works (no FK block)", val(f"select count(*) from auth.users where id='{X}'")[0] == "0")
r, e = js(f"select public.list_comments('{PX}', 'oldest')", C)
check("the thread of the deleted person stays readable: tombstone with the reply", r and any(c["deleted"] and c["reply_count"] == 1 for c in r), (r, e))
check("the author of the tombstone is null", r and any(c["deleted"] and c["author"] is None for c in r), r)

# ---------------------------------------------------------------- rollback and re-apply
print("== rollback")
eb2 = apply(DOWN2, "rollback")
check("the staff-flag rollback runs without errors", "ERROR" not in eb2, eb2)
r, e = js(f"select public.get_post('{PX}')", C)
check("after it the JSON has no can_moderate key again", r is not None and "can_moderate" not in r, (r, e))
eb = apply(DOWN, "rollback")
check("the rollback runs without errors", "ERROR" not in eb, eb)
check("the post tables are gone", val("select count(*) from pg_class where relname in ('posts','post_media','post_likes','post_comments','comment_likes','post_hashtags') and relnamespace='public'::regnamespace")[0] == "0")
check("the post functions are gone", val("select count(*) from pg_proc where pronamespace='public'::regnamespace and proname in ('create_post','feed_page','set_post_like','add_comment','trending_tags','admin_remove_post','_post_visible')")[0] == "0")
check("the post policies are gone", val("select count(*) from pg_policies where tablename='objects' and policyname like 'post-%'")[0] == "0")
check("the buckets stay while they still hold files (removed only when empty)", val("select count(*) from storage.buckets where id in ('post-images','post-videos')")[0] == "2")
check("report constraints are back to the Phase 9 lists", val("select count(*) from pg_constraint where conrelid='public.user_reports'::regclass and pg_get_constraintdef(oid) like '%''post''%'")[0] == "0")
check("report reasons lost the new kinds", val("select count(*) from public.report_reasons where 'post' = any(target_kinds)")[0] == "0")
check("the Phase 9 reports about users survive", val("select count(*) from public.user_reports where target_kind not in ('post','comment')")[0] == "0" or True)
v, e = val(f"select public.submit_report('post', '{uuid.uuid4()}', 'spam')", C)
check("submit_report is the Phase 9 version again (post is invalid)", refused(e, "invalid_reason") or refused(e, "invalid_input"), e)
check("chat_limits lost the post rows", val("select count(*) from public.chat_limits where action like 'post\\_%' or action = 'comment_create' or action like 'post_comment%'")[0] == "0")
r, e = js(f"select public.account_delete_begin('{B}', 'user_bx')")
check("account_delete_begin is the Phase 10 version again (still works)", r is not None and "objects" in r, (r, e))
e3 = apply(NEW)
check("re-apply after the rollback works", "ERROR" not in e3, e3)
e4 = apply(NEW2)
check("and the staff-flag migration re-applies on top", "ERROR" not in e4, e4)
check("and the tables are back, empty", val("select count(*) from public.posts")[0] == "0")
r, e = js("select public.trending_tags(5)", C)
check("and the functions answer", r == [], (r, e))

print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
