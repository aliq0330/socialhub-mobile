import json, os, sys, urllib.request, urllib.error, uuid, time
REF="pdpbrxwvgbejshnalryq"; URL=f"https://{REF}.supabase.co"
ANON="sb_publishable_0g0xa6oJiaQvZQ_MWZup4A_Q0ZyBihX"; SBT=os.environ["SBT"]
MGMT={"Authorization":"Bearer "+SBT,"Content-Type":"application/json","User-Agent":"socialhub-setup/1.0"}
def pj(t):
    try: return json.loads(t)
    except Exception: return t
def http(method,url,headers=None,body=None,raw=None):
    data = raw if raw is not None else (json.dumps(body).encode() if body is not None else None)
    req=urllib.request.Request(url,data=data,method=method,headers=headers or {})
    try:
        r=urllib.request.urlopen(req,timeout=60); t=r.read(); return r.status,pj(t)
    except urllib.error.HTTPError as e:
        t=e.read(); 
        try: return e.code,json.loads(t)
        except Exception: return e.code,t.decode()[:200]
def autoconfirm(v): return http("PATCH",f"https://api.supabase.com/v1/projects/{REF}/config/auth",MGMT,{"mailer_autoconfirm":v})[0]
def sql(q): return http("POST",f"https://api.supabase.com/v1/projects/{REF}/database/query",MGMT,{"query":q})
passed=failed=0
def check(name,cond,info=""):
    global passed,failed
    if cond: passed+=1; print("  PASS",name)
    else: failed+=1; print("  FAIL",name,info)
def rest(token,method,path,body=None,extra=None):
    h={"apikey":ANON,"Authorization":"Bearer "+(token or ANON),"Content-Type":"application/json"}
    if extra: h.update(extra)
    return http(method,f"{URL}/rest/v1/{path}",h,body)
def signup(email,pw,username):
    return http("POST",f"{URL}/auth/v1/signup",{"apikey":ANON,"Content-Type":"application/json"},{"email":email,"password":pw,"data":{"username":username,"display_name":username.title()}})
def storage(token,method,path,raw=None,ctype=None):
    h={"apikey":ANON,"Authorization":"Bearer "+token}
    if ctype: h["Content-Type"]=ctype
    return http(method,f"{URL}/storage/v1/{path}",h,raw=raw)
PNG=bytes.fromhex("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000001e221bc330000000049454e44ae426082")
tag=uuid.uuid4().hex[:6]; PW="Passw0rd-"+tag
ea,eb=f"rls-a-{tag}@example.com",f"rls-b-{tag}@example.com"; ua,ub=f"alice_{tag}",f"bob_{tag}"
print("autoconfirm on:",autoconfirm(True)); time.sleep(3)
try:
    print("== sign-up + trigger")
    s,a=signup(ea,PW,ua); check("signup A returns session",s==200 and "access_token" in a,(s,str(a)[:150]))
    s,b=signup(eb,PW,ub); check("signup B returns session",s==200 and "access_token" in b,(s,str(b)[:150]))
    ta,tb=a["access_token"],b["access_token"]; ida,idb=a["user"]["id"],b["user"]["id"]
    s,rows=rest(ta,"GET","profiles?select=*"); check("A sees exactly own profile (B defaults to friends/private)",s==200 and len(rows)==1 and rows[0]["id"]==ida,(s,rows))
    check("profile username from metadata, normalised",rows[0]["username"]==ua)
    s,rows=rest(ta,"GET","user_settings?select=*"); check("settings row created with defaults",s==200 and len(rows)==1 and rows[0]["theme"]=="dark",(s,rows))
    s,rows=rest(ta,"GET","user_privacy_settings?select=*"); r=rows[0] if rows else {}
    check("privacy defaults are restrictive",r.get("profile_visibility")=="friends" and r.get("show_online_status") is False and r.get("allow_messages")=="friends",r)
    print("== username rules")
    s,v=rest(None,"POST","rpc/username_available",{"candidate":ua}); check("taken username unavailable (anon rpc)",s==200 and v is False,(s,v))
    s,v=rest(None,"POST","rpc/username_available",{"candidate":ua.upper()}); check("case-insensitive collision detected",v is False,(s,v))
    s,v=rest(None,"POST","rpc/username_available",{"candidate":"fresh_"+tag}); check("free username available",v is True,(s,v))
    for bad in ["admin","ab","has space","x"*21]:
        s,v=rest(None,"POST","rpc/username_available",{"candidate":bad}); check(f"invalid/reserved '{bad[:12]}' unavailable",v is False,(s,v))
    s,x=signup(f"rls-c-{tag}@example.com",PW,ua.upper()); 
    if s==200:
        rows=rest(x["access_token"],"GET","profiles?select=username")[1]; check("duplicate username at signup falls back to generated name (no failed signup)",rows and rows[0]["username"].startswith("user_"),rows)
        idc=x["user"]["id"]
    else: check("duplicate username at signup does not fail",False,(s,x)); idc=None
    s,x=http("POST",f"{URL}/auth/v1/signup",{"apikey":ANON,"Content-Type":"application/json"},{"email":f"rls-w-{tag}@example.com","password":"short"}); check("weak password rejected by Auth",s in (400,422),(s,str(x)[:120]))
    s,x=http("POST",f"{URL}/auth/v1/signup",{"apikey":ANON,"Content-Type":"application/json"},{"email":f"rls-w-{tag}@example.com","password":"allletterspw"}); check("password without digit rejected",s in (400,422),(s,str(x)[:120]))
    print("== profile RLS")
    s,rows=rest(ta,"PATCH",f"profiles?id=eq.{ida}",{"bio":"hello  "},{"Prefer":"return=representation"}); check("A updates own profile",s==200 and rows and rows[0]["bio"]=="hello",(s,rows))
    s,rows=rest(ta,"PATCH",f"profiles?id=eq.{idb}",{"bio":"hacked"},{"Prefer":"return=representation"}); check("A cannot update B's profile (0 rows)",s in (200,204) and not rows,(s,rows))
    s,rows=rest(tb,"GET",f"profiles?id=eq.{idb}&select=bio"); check("B's bio untouched",rows and rows[0]["bio"] in (None,),(rows))
    s,x=rest(ta,"PATCH",f"profiles?id=eq.{ida}",{"id":idb}); check("A cannot change own id (column privilege)",s>=400,(s,x))
    s,x=rest(ta,"PATCH",f"profiles?id=eq.{ida}",{"created_at":"2000-01-01"}); check("created_at not writable",s>=400,(s,x))
    s,x=rest(ta,"PATCH",f"profiles?id=eq.{ida}",{"username":ub}); check("taking B's username -> unique violation",s==409,(s,x))
    s,x=rest(ta,"PATCH",f"profiles?id=eq.{ida}",{"username":"admin"}); check("reserved username rejected",s>=400,(s,x))
    s,rows=rest(ta,"PATCH",f"profiles?id=eq.{ida}",{"username":"  Mixed_"+tag+" "},{"Prefer":"return=representation"}); check("username normalised to lower-case/trimmed",s==200 and rows[0]["username"]=="mixed_"+tag,(s,rows))
    s,x=rest(ta,"PATCH",f"profiles?id=eq.{ida}",{"avatar_url":"https://evil.example.com/x.png"}); check("external avatar URL rejected",s>=400,(s,x))
    s,x=rest(ta,"PATCH",f"profiles?id=eq.{ida}",{"avatar_url":f"{URL}/storage/v1/object/public/avatars/{idb}/x.png"}); check("avatar URL in B's folder rejected",s>=400,(s,x))
    s,x=rest(ta,"DELETE",f"profiles?id=eq.{ida}"); check("A cannot delete own profile (no DELETE grant)",s>=400,(s,x))
    s,x=rest(ta,"POST","profiles",{"id":idb,"username":"imposter"+tag}); check("A cannot insert profile as B",s>=400,(s,x))
    s,x=rest(None,"GET","profiles?select=*"); check("anon cannot read profiles",s in (401,403) or x==[],(s,x))
    print("== visibility")
    s,rows=rest(tb,"PATCH",f"user_privacy_settings?user_id=eq.{idb}",{"profile_visibility":"public"},{"Prefer":"return=representation"}); check("B sets own profile public",s==200 and rows,(s,rows))
    s,rows=rest(ta,"GET",f"profiles?id=eq.{idb}&select=username"); check("A can now read B's public profile",rows and rows[0]["username"]==ub,(s,rows))
    s,rows=rest(tb,"PATCH",f"user_privacy_settings?user_id=eq.{idb}",{"profile_visibility":"private"},{"Prefer":"return=representation"})
    s,rows=rest(ta,"GET",f"profiles?id=eq.{idb}&select=username"); check("private again -> hidden from A",s==200 and rows==[],(s,rows))
    s,x=rest(ta,"PATCH",f"user_privacy_settings?user_id=eq.{ida}",{"profile_visibility":"nonsense"}); check("invalid visibility value rejected",s>=400,(s,x))
    print("== settings / privacy RLS")
    s,rows=rest(ta,"PATCH",f"user_settings?user_id=eq.{ida}",{"theme":"light","notification_preferences":{"push":False}},{"Prefer":"return=representation"}); check("A updates own settings",s==200 and rows and rows[0]["theme"]=="light",(s,rows))
    s,rows=rest(ta,"PATCH",f"user_settings?user_id=eq.{idb}",{"theme":"light"},{"Prefer":"return=representation"}); check("A cannot update B's settings",not rows,(s,rows))
    s,rows=rest(ta,"GET",f"user_settings?user_id=eq.{idb}"); check("A cannot read B's settings",rows==[],(s,rows))
    s,rows=rest(ta,"GET",f"user_privacy_settings?user_id=eq.{idb}"); check("A cannot read B's privacy settings",rows==[],(s,rows))
    s,rows=rest(ta,"PATCH",f"user_privacy_settings?user_id=eq.{idb}",{"allow_messages":"everyone"},{"Prefer":"return=representation"}); check("A cannot update B's privacy",not rows,(s,rows))
    s,x=rest(ta,"PATCH",f"user_settings?user_id=eq.{ida}",{"theme":"neon"}); check("invalid theme rejected",s>=400,(s,x))
    s,x=rest(ta,"PATCH",f"user_settings?user_id=eq.{ida}",{"notification_preferences":"not-an-object"}); check("non-object notification prefs rejected",s>=400,(s,x))
    s,x=rest(ta,"POST","user_settings",{"user_id":idb,"theme":"dark"}); check("A cannot insert settings for B",s>=400,(s,x))
    print("== storage")
    path_a=f"{ida}/{uuid.uuid4().hex}.png"; path_b=f"{idb}/{uuid.uuid4().hex}.png"
    s,x=storage(ta,"POST",f"object/avatars/{path_a}",PNG,"image/png"); check("A uploads to own avatars folder",s==200,(s,x))
    s,x=storage(tb,"POST",f"object/avatars/{path_b}",PNG,"image/png"); check("B uploads to own folder",s==200,(s,x))
    s,x=storage(ta,"POST",f"object/avatars/{idb}/{uuid.uuid4().hex}.png",PNG,"image/png"); check("A cannot upload into B's folder",s in (400,401,403),(s,x))
    s,x=storage(ta,"POST",f"object/avatars/loose-{tag}.png",PNG,"image/png"); check("A cannot upload outside a user folder",s in (400,401,403),(s,x))
    s,x=storage(ta,"POST",f"object/avatars/{ida}/{uuid.uuid4().hex}.txt",b"hello","text/plain"); check("non-image mime rejected",s in (400,415),(s,x))
    s,x=storage(ta,"POST",f"object/avatars/{ida}/{uuid.uuid4().hex}.png",PNG+b"\0"*(5*1024*1024+10),"image/png"); check("file over 5 MB rejected",s in (400,413),(s,str(x)[:100]))
    s,x=storage(ta,"POST",f"object/profile-covers/{path_a}",PNG,"image/png"); check("A uploads cover to own folder",s==200,(s,x))
    s,x=storage(ta,"POST",f"object/profile-covers/{idb}/{uuid.uuid4().hex}.png",PNG,"image/png"); check("A cannot upload cover into B's folder",s in (400,401,403),(s,x))
    s,x=storage(ta,"DELETE",f"object/avatars/{path_b}"); gone=storage(tb,"GET",f"object/authenticated/avatars/{path_b}")[0]; check("A cannot delete B's file (still exists)",gone==200,(s,x,gone))
    s,x=storage(ta,"POST",f"object/avatars/{path_b}",PNG,"image/png",); check("A cannot overwrite B's file",s in (400,401,403,409),(s,x))
    pub=http("GET",f"{URL}/storage/v1/object/public/avatars/{path_a}"); check("public URL serves A's avatar anonymously",pub[0]==200,pub[0])
    url=f"{URL}/storage/v1/object/public/avatars/{path_a}"
    s,rows=rest(ta,"PATCH",f"profiles?id=eq.{ida}",{"avatar_url":url},{"Prefer":"return=representation"}); check("profile accepts avatar URL from own folder",s==200 and rows and rows[0]["avatar_url"]==url,(s,rows))
    s,x=storage(ta,"DELETE",f"object/avatars/{path_a}"); check("A deletes own avatar",s==200,(s,x))
    storage(ta,"DELETE",f"object/profile-covers/{path_a}"); storage(tb,"DELETE",f"object/avatars/{path_b}")
    print("== sign-in")
    s,x=http("POST",f"{URL}/auth/v1/token?grant_type=password",{"apikey":ANON,"Content-Type":"application/json"},{"email":ea,"password":PW}); check("sign-in with correct password",s==200 and "refresh_token" in x,(s,str(x)[:100]))
    rt=x.get("refresh_token") if isinstance(x,dict) else None
    s,x=http("POST",f"{URL}/auth/v1/token?grant_type=password",{"apikey":ANON,"Content-Type":"application/json"},{"email":ea,"password":"WrongPass1"}); check("wrong password -> invalid_credentials",s==400 and isinstance(x,dict) and x.get("error_code")=="invalid_credentials",(s,x))
    s,x=http("POST",f"{URL}/auth/v1/token?grant_type=password",{"apikey":ANON,"Content-Type":"application/json"},{"email":"nobody-"+tag+"@example.com","password":PW}); check("unknown account -> same invalid_credentials (no enumeration)",s==400 and x.get("error_code")=="invalid_credentials",(s,x))
    s,x=http("POST",f"{URL}/auth/v1/token?grant_type=refresh_token",{"apikey":ANON,"Content-Type":"application/json"},{"refresh_token":rt}); check("refresh token yields a new session",s==200 and "access_token" in x,(s,str(x)[:100]))
finally:
    print("== cleanup")
    r=sql(f"delete from auth.users where email like 'rls-%-{tag}@example.com' returning id;"); print("  deleted users:",len(r[1]) if isinstance(r[1],list) else r)
    print("  leftover profiles:",sql("select count(*) from public.profiles;")[1])
    print("  leftover storage objects:",sql("select count(*) from storage.objects;")[1])
    print("autoconfirm off:",autoconfirm(False))
print(f"\nRESULT: {passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
