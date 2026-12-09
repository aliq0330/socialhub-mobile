# Phase 4 rules through the REAL API with real JWTs, including concurrent joins. Needs SBT (personal access token).
import sys, threading
src=open(__import__('os').path.join(__import__('os').path.dirname(__file__),'live_rls.py')).read()
exec(src.split("tag=uuid.uuid4()")[0])
tag=uuid.uuid4().hex[:6]; PW="Passw0rd-"+tag
def rpc(tok,name,args=None): return rest(tok,"POST",f"rpc/{name}",args or {})
users={}
def mk(n):
    s,r=signup(f"w4-{n}-{tag}@example.com",PW,f"w4{n}_{tag}"); assert s==200 and "access_token" in r,(s,str(r)[:100]); users[n]=(r["access_token"],r["user"]["id"])
print("autoconfirm on:",autoconfirm(True)); time.sleep(3)
try:
    for n in "abcdefgh": mk(n)
    tok={n:users[n][0] for n in users}; uid={n:users[n][1] for n in users}
    print("== lifecycle")
    s,v=rpc(tok["a"],"create_room",{"venue":"cafe","room_name":"Live 1","capacity":4,"access_mode":"public"}); check("A creates and joins",s==200 and v.get("room_id"),(s,v)); R=v["room_id"]; SA=v["session_id"]
    s,rows=rest(tok["a"],"GET",f"virtual_rooms?id=eq.{R}&select=id,host_id,max_capacity,access"); check("room readable by host",len(rows)==1 and rows[0]["host_id"]==uid["a"],(s,rows))
    s,x=rest(tok["a"],"GET",f"virtual_rooms?id=eq.{R}&select=password_hash"); check("password_hash column is not selectable",s in (400,401,403),(s,x))
    s,v=rpc(tok["a"],"create_room",{"venue":"cafe","room_name":"x","capacity":1}); check("invalid capacity rejected",s>=400 and "invalid_input" in str(v),(s,v))
    s,v=rpc(None,"create_room",{"venue":"cafe","room_name":"x","capacity":5}); check("anonymous cannot create rooms",s in (401,403),(s,v))
    s,v=rest(tok["a"],"POST","virtual_rooms",{"venue_id":"cafe","name":"forged","max_capacity":5}); check("direct room insert denied",s in (401,403),(s,v))
    s,v=rest(tok["a"],"PATCH","room_participants?left_at=is.null",{"left_at":None}); check("direct participant update denied",s in (401,403),(s,v))
    print("== concurrent joins into a room with 3 free seats (6 users at once)")
    res={}
    def j(n): res[n]=rpc(tok[n],"join_room",{"rid":R})
    th=[threading.Thread(target=j,args=(n,)) for n in "bcdefg"]; [t.start() for t in th]; [t.join() for t in th]
    ok=[n for n in res if res[n][0]==200]; full=[n for n in res if res[n][0]>=400 and "room_full" in str(res[n][1])]
    check("exactly 3 of 6 got in (capacity 4 incl. host)",len(ok)==3,(ok,{n:res[n][1] for n in res if n not in ok}))
    check("the other 3 were told room_full",len(full)==3,full)
    s,rows=rest(tok["a"],"GET",f"room_participants?room_id=eq.{R}&left_at=is.null&select=user_id"); check("database holds exactly 4 active members",len(rows)==4,len(rows))
    print("== lobby")
    s,rows=rpc(tok["a"],"list_rooms",{"venue":"cafe"}); check("lobby lists the full public room with its count",any(r["id"]==R and r["participant_count"]==4 and r["max_capacity"]==4 for r in rows),[ (r["id"][:6],r["participant_count"]) for r in rows])
    print("== one user, two rooms at once")
    s,v=rpc(tok["h"],"create_room",{"venue":"park","room_name":"H park","capacity":5}); RH=v["room_id"]
    s,v=rpc(tok["g"],"create_room",{"venue":"beach","room_name":"G beach","capacity":5}) if "g" not in ok else (0,None)
    res2={}
    s,vb=rpc(tok["f"],"create_room",{"venue":"mall","room_name":"F mall","capacity":5}); RF=vb["room_id"] if s==200 else None
    def jj(r): res2[r]=rpc(tok["e"],"join_room",{"rid":r})
    rooms=[x for x in (RH,RF) if x]
    th=[threading.Thread(target=jj,args=(r,)) for r in rooms]; [t.start() for t in th]; [t.join() for t in th]
    s,rows=rest(tok["e"],"GET",f"room_participants?user_id=eq.{uid['e']}&left_at=is.null&select=room_id"); check("racing joins leave E with exactly ONE active room",len(rows)==1,rows)
    print("== failed join must not cost the current room")
    cur=rows[0]["room_id"] if rows else None
    s,v=rpc(tok["e"],"join_room",{"rid":R}); check("joining the full room fails",s>=400,(s,v))
    s,rows=rest(tok["e"],"GET",f"room_participants?user_id=eq.{uid['e']}&left_at=is.null&select=room_id"); check("E is still in the previous room",len(rows)==1 and rows[0]["room_id"]==cur,rows)
    print("== private rooms")
    s,v=rpc(tok["a"],"create_room",{"venue":"cinema","room_name":"Locked","capacity":5,"access_mode":"password","room_password":"hunter22"}); RP=v["room_id"]
    s,v=rpc(tok["b"],"join_room",{"rid":RP}); check("password room: missing password",s>=400 and "password_required" in str(v),(s,v))
    s,v=rpc(tok["b"],"join_room",{"rid":RP,"room_password":"wrong"}); check("password room: wrong password",s>=400 and "wrong_password" in str(v),(s,v))
    s,v=rpc(tok["b"],"join_room",{"rid":RP,"room_password":"hunter22"}); check("password room: correct password joins",s==200,(s,v))
    print("== moderation")
    s,v=rpc(tok["b"],"kick_user",{"rid":RP,"target":uid["a"]}); check("member cannot kick the host",s>=400,(s,v))
    s,v=rpc(tok["a"],"set_moderator",{"rid":RP,"target":uid["b"],"make_moderator":True}); check("host promotes B",s in (200,204),(s,v))
    s,v=rpc(tok["a"],"mute_user",{"rid":RP,"target":uid["b"],"minutes":5}); check("host may mute a moderator",s in (200,204),(s,v))
    s,v=rpc(tok["a"],"ban_user",{"rid":RP,"target":uid["b"]}); check("host bans B",s in (200,204),(s,v))
    s,v=rpc(tok["b"],"join_room",{"rid":RP,"room_password":"hunter22"}); check("banned user cannot rejoin",s>=400 and "banned" in str(v),(s,v))
    print("== chat")
    s,v=rpc(tok["a"],"post_message",{"rid":RP,"message":"hello world"}); check("host posts",s==200 and v["body"]=="hello world",(s,v))
    for i in range(5): rpc(tok["a"],"post_message",{"rid":RP,"message":f"m{i}"})
    s,v=rpc(tok["a"],"post_message",{"rid":RP,"message":"spam"}); check("rate limited after 5 in 10 s",s>=400 and "rate_limited" in str(v),(s,v))
    s,rows=rest(tok["a"],"GET",f"room_messages?room_id=eq.{RP}&select=id,body,user_id&order=id.desc&limit=3"); check("history readable by members",s==200 and len(rows)==3,(s,rows))
    s,rows=rest(tok["c"],"GET",f"room_messages?room_id=eq.{RP}&select=id"); check("non-member reads no messages",rows==[],(s,rows))
    s,v=rest(tok["a"],"POST","room_messages",{"room_id":RP,"user_id":uid["a"],"body":"forged"}); check("direct message insert denied",s in (401,403),(s,v))
    print("== invite-only")
    s,v=rpc(tok["a"],"create_room",{"venue":"cinema","room_name":"Invite","capacity":5,"access_mode":"invite"}); RI=v["room_id"]
    s,v=rpc(tok["c"],"join_room",{"rid":RI}); check("invite-only: stranger refused",s>=400 and "not_allowed" in str(v),(s,v))
    s,rows=rpc(tok["c"],"list_rooms",{}); check("invite-only room not in stranger's lobby",not any(r["id"]==RI for r in rows),len(rows))
    print("== events")
    s,v=rpc(tok["a"],"create_event",{"event_title":"Live concert","event_description":"x","kind":"concert","venue":"concert-arena","start_time":time.strftime("%Y-%m-%dT%H:%M:%SZ",time.gmtime(time.time()+600)),"end_time":time.strftime("%Y-%m-%dT%H:%M:%SZ",time.gmtime(time.time()+7200)),"max_people":3,"access_mode":"public"}); check("create event",s==200 and v.get("id"),(s,v)); EV=v["id"]
    for n in "cd": s,v=rpc(tok[n],"rsvp_event",{"eid":EV,"going":True}); check(f"{n} RSVPs",s==200,(s,v))
    s,v=rpc(tok["e"],"rsvp_event",{"eid":EV,"going":True}); check("event capacity enforced",s>=400 and "event_full" in str(v),(s,v))
    s,v=rpc(tok["a"],"start_event",{"eid":EV}); check("owner starts (room created)",s==200 and v.get("room_id"),(s,v))
    s,v=rpc(tok["c"],"enter_event",{"eid":EV}); check("RSVPed user enters event room",s==200,(s,v))
    s,rows=rpc(tok["c"],"list_events",{}); check("event listed as live",any(e["id"]==EV and e["status"]=="live" for e in rows),rows)
    s,v=rpc(tok["a"],"end_event",{"eid":EV}); check("owner ends event",s in (200,204),(s,v))
    s,v=rpc(tok["f"],"quick_join",{"venue":"mall","capacity":10}); check("quick_join works",s==200,(s,v))
finally:
    print("== cleanup")
    r=sql(f"delete from auth.users where email like 'w4-%-{tag}@example.com' returning id;"); print("  deleted users:",len(r[1]) if isinstance(r[1],list) else r)
    sql("delete from public.virtual_rooms where host_id is null;"); sql("delete from public.world_events where owner_id not in (select id from public.profiles);")
    print("  leftover:",sql("select (select count(*) from public.profiles) p,(select count(*) from public.virtual_rooms) rooms,(select count(*) from public.room_participants) parts,(select count(*) from public.room_messages) msgs,(select count(*) from public.world_events) ev;")[1])
    print("autoconfirm off:",autoconfirm(False))
print(f"\nRESULT: {passed} passed, {failed} failed"); sys.exit(1 if failed else 0)
