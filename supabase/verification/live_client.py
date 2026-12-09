import re,sys,subprocess,json,os
src=open(__import__('os').path.join(__import__('os').path.dirname(__file__),'live_rls.py')).read()
exec(src.split("tag=uuid.uuid4()")[0])
tag=uuid.uuid4().hex[:6]; PW="Passw0rd-"+tag
rc=1
print("autoconfirm on:",autoconfirm(True)); time.sleep(3)
try:
    T={}
    for n in "abc":
        u=f"cl{n}_{tag}"; s,r=signup(f"cl-{n}-{tag}@example.com",PW,u); assert s==200 and "access_token" in r,(s,str(r)[:100]); T[n]={"token":r["access_token"],"id":r["user"]["id"],"username":u}
    json.dump(T,open('/tmp/socialhub-verify-tokens.json','w'))
    env=dict(os.environ,NODE_USE_ENV_PROXY="1",NODE_EXTRA_CA_CERTS="/root/.ccr/ca-bundle.crt")
    rc=subprocess.run(["node",__import__('os').path.join(__import__('os').path.dirname(__file__),'client_live.mjs'),"/tmp/socialhub-verify-tokens.json"],env=env).returncode
finally:
    os.path.exists('/tmp/socialhub-verify-tokens.json') and os.remove('/tmp/socialhub-verify-tokens.json')
    r=sql(f"delete from auth.users where email like 'cl-%-{tag}@example.com' returning id;"); print("deleted users:",len(r[1]) if isinstance(r[1],list) else r)
    print("leftover:",sql("select (select count(*) from public.profiles) p,(select count(*) from public.friendships) f,(select count(*) from public.avatars) a,(select count(*) from public.avatar_saved_looks) l,(select count(*) from storage.objects) o;")[1])
    print("autoconfirm off:",autoconfirm(False))
sys.exit(rc)
