# Creates throwaway users, runs a Node script against the live project, deletes the users.
import sys,subprocess,json,os
here=os.path.dirname(os.path.abspath(__file__))
src=open(os.path.join(here,'live_rls.py')).read()
exec(src.split("tag=uuid.uuid4()")[0])
tag=uuid.uuid4().hex[:6]; PW="Passw0rd-"+tag
script=sys.argv[1] if len(sys.argv)>1 else 'realtime_probe.mjs'
n=int(sys.argv[2]) if len(sys.argv)>2 else 3
rc=1
print("autoconfirm on:",autoconfirm(True)); time.sleep(3)
try:
    T={}
    for i in range(n):
        k="abcdefghij"[i]; u=f"rt{k}_{tag}"; s,r=signup(f"rt-{k}-{tag}@example.com",PW,u); assert s==200 and "access_token" in r,(s,str(r)[:100]); T[k]={"token":r["access_token"],"id":r["user"]["id"],"username":u}
    tf=f"/tmp/socialhub-verify-{tag}.json"; json.dump(T,open(tf,'w'))
    env=dict(os.environ,NODE_USE_ENV_PROXY="1",NODE_EXTRA_CA_CERTS="/root/.ccr/ca-bundle.crt")
    rc=subprocess.run(["node","--no-warnings",os.path.join(here,script),tf],env=env,cwd=here).returncode
finally:
    try: os.remove(tf)
    except Exception: pass
    r=sql(f"delete from auth.users where email like 'rt-%-{tag}@example.com' returning id;"); print("deleted users:",len(r[1]) if isinstance(r[1],list) else r)
    sql("delete from public.virtual_rooms where host_id is null;")  # rooms of the deleted throwaway hosts
    print("leftover:",sql("select (select count(*) from public.virtual_rooms) rooms,(select count(*) from public.room_participants) parts,(select count(*) from public.room_messages) msgs,(select count(*) from public.world_events) ev;")[1])
    print("autoconfirm off:",autoconfirm(False))
sys.exit(rc)
