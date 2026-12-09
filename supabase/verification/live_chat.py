# Creates 4 throwaway users, runs live_chat.mjs (real service classes, real project), then removes everything it made:
# conversations, communities, uploaded files, the users, and switches email auto-confirm back off.
import sys, subprocess, json, os
here = os.path.dirname(os.path.abspath(__file__))
exec(open(os.path.join(here, 'live_rls.py')).read().split("tag=uuid.uuid4()")[0])
tag = uuid.uuid4().hex[:6]; PW = "Passw0rd-" + tag
rc = 1; tf = f"/tmp/socialhub-chat-{tag}.json"; cf = f"/tmp/socialhub-chat-created-{tag}.json"
print("autoconfirm on:", autoconfirm(True)); time.sleep(3)
users = {}
try:
    for k in "abcd":
        u = f"lc{k}_{tag}"; s, r = signup(f"lc-{k}-{tag}@example.com", PW, u)
        assert s == 200 and "access_token" in r, (s, str(r)[:100]); users[k] = {"token": r["access_token"], "id": r["user"]["id"], "username": u}
    json.dump(users, open(tf, 'w'))
    env = dict(os.environ, NODE_USE_ENV_PROXY="1", NODE_EXTRA_CA_CERTS="/root/.ccr/ca-bundle.crt")
    rc = subprocess.run(["node", "--no-warnings", os.path.join(here, "live_chat.mjs"), tf, cf], env=env, cwd=here).returncode
finally:
    ids = ",".join(f"'{u['id']}'" for u in users.values()) or "'00000000-0000-0000-0000-000000000000'"
    # files first (Storage rows cannot be deleted with SQL), through the Storage API with each owner's own token
    try:
        for f in json.load(open(cf)).get("files", []):
            for u in users.values():
                http("DELETE", f"{URL}/storage/v1/object/{f['bucket']}/{f['path']}", {"apikey": ANON, "Authorization": "Bearer " + u["token"]})
    except Exception as e: print("file cleanup note:", e)
    print("leftover storage objects (chat buckets):", sql("select count(*) from storage.objects where bucket_id like 'chat-%' or bucket_id in ('group-avatars','community-media')")[1])
    # conversations/communities have 'on delete set null' to users, so remove them explicitly
    sql(f"delete from public.communities where owner_id in ({ids}) or id in (select community_id from public.community_members where user_id in ({ids}));")
    sql(f"delete from public.conversations where id in (select conversation_id from public.conversation_members where user_id in ({ids})) or created_by in ({ids});")
    r = sql(f"delete from auth.users where email like 'lc-%-{tag}@example.com' returning id;"); print("deleted users:", len(r[1]) if isinstance(r[1], list) else r)
    for p in (tf, cf):
        try: os.remove(p)
        except Exception: pass
    print("leftover:", sql("select (select count(*) from public.conversations) conv,(select count(*) from public.messages) msgs,(select count(*) from public.communities) comm,(select count(*) from public.community_channels) ch,(select count(*) from public.notification_events) notif,(select count(*) from public.push_tokens) tok,(select count(*) from public.profiles) profiles,(select count(*) from auth.users) users;")[1])
    print("autoconfirm off:", autoconfirm(False))
sys.exit(rc)
