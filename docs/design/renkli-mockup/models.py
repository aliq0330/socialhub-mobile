import sys
from lib import *
A={}
def art(**kw):
    def d(f): A[f.__name__]=(f,kw); return f
    return d
W='#FFFDF6'; RED='#FF3448'; BLUE='#2A86FF'; YEL='#FFC01A'; GRN='#23C46B'; PUR='#7A3DFF'; PINK='#FF4FA3'; INK='#1C1433'; LIME='#C9F227'; ORG='#FF7A1F'; CYAN='#22D3F5'
def card(suit,label,col,loc,rot,back=False):
    o=[extr(rrect(1.5,2.1,.2),.09,M(W,.3),bevel=.03)]
    m=M(col)
    if back: o+=[extr(rrect(1.26,1.86,.14),.1,M(PUR),bevel=.02),extr(soft(star(.42)),.14,M(YEL),bevel=.04)]
    else:
        s={'h':heart(.85),'s':spade(.8),'d':[(0,.5),(.36,0),(0,-.5),(-.36,0)]}[suit]
        o.append((puffy(s,.14,m,(0,-.04,-.12)) if suit!='d' else extr(s,.16,m,(0,0,-.12),bevel=.05)))
        if suit=='s': o.append(extr([(-.04,0),(.04,0),(.17,-.36),(-.17,-.36)],.14,m,(0,0,-.32),bevel=.02))
        o.append(text(label,'Baloo2_800ExtraBold',.5,.12,m,(-.5,-.01,.74)))
    return grp(o,loc,rot)
@art()
def ludo():
    die(1.25,M(W,.2),M(RED),(0.1,0,.95),(18,-16,28))
    pawn(M(RED),(-1.05,-.25,-.1),.95,(0,-6,0)); pawn(M(BLUE),(1.15,.1,-.05),1,(0,8,0)); pawn(M(YEL),(.35,-.95,-.35),.8)
@art(rim='#FFB05A')
def okey():
    T=[('7',RED,-1.25,14),('8',INK,-.42,5),('9',BLUE,.42,-4),('10','#F2A900',1.25,-13)]
    for i,(n,c,x,r) in enumerate(T):
        g=[box((.86,.3,1.3),M('#FFF6DE',.25),bevel=.12),text(n,'Baloo2_800ExtraBold',.72 if len(n)<2 else .6,.1,M(c),(0,-.16,.18)),sph(.13,M(c),(0,-.15,-.38),(1,.35,1))]
        grp(g,(x,-.1*abs(i-1.5),1.02-.12*abs(i-1.5)),(-10,-r*-.8,0))
    box((3.9,1.0,.34),M('#A4551E',.35),(0,.05,.2),bevel=.14); box((3.9,.3,.5),M('#C06A2A',.35),(0,-.42,.28),bevel=.13)
@art(rim='#FF6BC1')
def trivia():
    text('?','PaytoneOne_400Regular',2.9,.7,M(YEL,.2),(0.05,0,1.85),(90,0,-8),bevel=.09)
    slathe([(0,0),(1.3,0),(1.42,.1),(1.36,.28),(1.1,.36),(0,.36)],M(PUR),(0,0,-.35)); slathe([(0,0),(.98,0),(1.0,.1),(.9,.34),(.5,.52),(0,.56)],M(RED),(0,0,.02))
    for x,z,r in((-1.15,2.3,.17),(1.2,1.4,.14),(1.15,2.6,.2)): extr(soft(star(r*1.5)),.16,M(CYAN),(x,-.2,z),bevel=.05)
@art()
def word_chain():
    for t,c,x,z,r in(('A',PINK,-.95,.55,(4,-9,16)),('B',CYAN,.95,.5,(4,8,-14)),('C',YEL,.02,1.85,(6,4,8))):
        grp([box((1.35,1.35,1.35),M(c),bevel=.24),extr(rrect(1.0,1.0,.18),.05,M(W),(0,-.67,0),bevel=.02),text(t,'Baloo2_800ExtraBold',1.05,.14,M(INK),(0,-.72,0))],(x,0,z),r)
    for i,(x,z,ry) in enumerate(((-.42,-.45,90),(0.0,-.55,0),(.42,-.45,90))): tor(.3,.085,M('#FFD35C',.2,.7),(x,-.75,z),(90,0,0) if i%2 else (60,30,0),(1.25,.9,1))
@art(rim='#FFD35C')
def memory():
    def tile(c,shape,sc,loc,rot): grp([box((1.55,.32,1.55),M(W),bevel=.15),extr(rrect(1.26,1.26,.2),.06,M(c),(0,-.155,0),bevel=.02),puffy(shape,.17,M(sc),(0,-.17,0))],loc,rot)
    s=soft(star(.55)); tile(CYAN,s,YEL,(-.95,.1,1.05),(0,-11,10)); tile(CYAN,s,YEL,(.95,.1,1.0),(0,10,-10)); tile(PINK,heart(.72),W,(0,-.75,-.25),(-14,3,0))
@art(rim='#7FE3FF')
def battleship():
    h=M('#4F6BFF'); 
    v=[(-2.1,.55),(2.35,.62),(1.75,-.5),(-1.7,-.5)]
    extr(soft(v,2),1.25,h,(0,0,.2),bevel=.18); extr(soft([(-1.95,.0),(2.0,.02),(1.7,-.55),(-1.68,-.55)],2),1.3,M(RED),(0,0,.12),bevel=.16)
    box((2.2,.95,.42),M(W),(-.1,0,.98),bevel=.12); box((1.2,.8,.45),M('#DCE4FF'),(-.25,0,1.36),bevel=.12); box((.8,.7,.16),M(CYAN,.1),(-.12,-.08,1.4),bevel=.05)
    for x in(-.65,-.1): cyl(.2,.7,M(RED),(x,0,1.85),bevel=.05); 
    for x in(-.65,-.1): cyl(.215,.16,M(W),(x,0,2.0),bevel=.03)
    for x,s in((1.35,1),(-1.5,-1)): sph(.32,h,(x,0,.95),(1,1,.8)); cyl(.085,.85,M('#33448F'),(x+s*.5,0,1.12),(0,s*72,0),bevel=.03)
    for x,r in((-1.7,.42),(-.85,.5),(0,.46),(.9,.5),(1.75,.42)): sph(r,M('#5FD8FF',.12),(x,-.45,-.42),(1.15,.9,.62))
    for x,z,r in((2.5,.1,.13),(2.75,.45,.08),(-2.4,.15,.11)): sph(r,M('#BDF1FF',.1),(x,-.3,z))
@art(rim='#FFD35C')
def categories():
    g=[box((2.3,.34,2.9),M('#FF9E1B'),bevel=.14),box((2.16,.3,2.7),M(W),(0.06,-.09,0),bevel=.08)]
    for i in range(4): g.append(tube([(-.7,-.25,-.35-i*.27),(.9,-.25,-.35-i*.27)],.028,M('#8FC7FF')))
    g.append(text('A','Baloo2_800ExtraBold',1.35,.16,M(RED),(.1,-.27,.58)))
    for i in range(6): g.append(tor(.17,.045,M('#C9CEE8',.15,.8),(-1.12,-.02,1.1-i*.44),(90,0,0),(1.2,1,1)))
    grp(g,(0,0,1.2),(-6,-9,10))
    p=[cyl(.2,2.0,M(BLUE),(0,0,0),bevel=.02),cyl(.205,.22,M('#D8DCEC',.15,.8),(0,0,1.05),bevel=.02),cyl(.2,.3,M(PINK),(0,0,1.28),bevel=.09),lathe([(.2,0),(.075,-.42),(.0001,-.6)],M('#FFDFB0'),(0,0,-1.0)),lathe([(.08,-.4),(.0001,-.62)],M(INK),(0,0,-.99))]
    grp(p,(1.35,-.75,.95),(12,28,0))
@art(rim='#7FE3FF',yaw=-24)
def chess():
    o=glb('assets/games/chess/chess.glb'); ms=[x for x in o if x.type=='MESH']

    for x in ms:
        n=(x.name+' '+(x.parent.name if x.parent else '')).lower()
        x.hide_render = x.name.lower()!='n'
    k=[x for x in ms if not x.hide_render][0]; me=k.data.copy(); s=2.9/max(k.dimensions)
    for i,(c,loc,sc,r) in enumerate((('#FFF3DC',(-.45,.2,0),1,20),('#6B3BFF',(1.0,-.35,0),.8,-25))):
        q=bpy.data.objects.new('kn',me.copy()); bpy.context.collection.objects.link(q); mw=k.matrix_world.to_3x3(); q.data.transform(mw.to_4x4()); q.data.materials.clear(); q.data.materials.append(M(c,.2)); q.data.shade_smooth()
        zs=[v.co.z for v in q.data.vertices]; cx=sum(v.co.x for v in q.data.vertices)/len(zs); cy=sum(v.co.y for v in q.data.vertices)/len(zs)
        for v in q.data.vertices: v.co=((v.co.x-cx)*s,(v.co.y-cy)*s,(v.co.z-min(zs))*s)
        q.location=loc; q.scale=(sc,)*3; q.rotation_euler=(0,0,math.radians(r+90))
    k.hide_render=True
@art(rim='#FFB05A')
def backgammon():
    def ch(c,c2,loc,rot=(0,0,0)): grp([cyl(.62,.26,M(c),bevel=.1),tor(.4,.045,M(c2),(0,0,.12)),tor(.4,.045,M(c2),(0,0,-.12))],loc,rot)
    for i in range(4): ch('#FFF3DC','#E2B565',(-.85,.1,i*.27),(0,0,0))
    for i in range(3): ch('#C2182E','#FF8A7A',(.55,.25,i*.27))
    ch('#C2182E','#FF8A7A',(-.05,-1.0,.5),(68,0,-14))
    die(.62,M(W,.2),M(INK),(.75,.1,1.22),(12,20,25)); die(.56,M(W,.2),M(INK),(1.1,-.95,.2),(0,0,-28))
@art(rim='#FFD35C')
def pisti():
    card('s','A',INK,(-.95,.25,1.0),(0,-20,0)); card('d','10',RED,(.95,.12,1.0),(0,20,0)); card('h','J',PINK,(0,-.12,1.2),(-4,0,0))
    for x,z,r,c in((-1.7,2.35,.26,YEL),(1.75,2.3,.3,YEL),(1.5,-.15,.2,CYAN),(-1.6,-.1,.22,PINK)): extr(soft(star(r*1.3)),.2,M(c),(x,-.3,z),bevel=.06)
def crown(loc=(0,0,0),s=1,rot=(0,0,0)):
    g=GOLD(); n=100; v=[];f=[]
    for i in range(n):
        a=2*math.pi*i/n; t=(i/n*5)%1; h=.42+.55*(1-abs(t-.5)*2)
        for r,z in((.86,0),(.98,h),(.90,h),(.78,0)): v.append((r*math.sin(a),-r*math.cos(a),z))
    for i in range(n):
        k=(i+1)%n
        for q in range(4): w=(q+1)%4; f.append((i*4+q,k*4+q,k*4+w,i*4+w))
    m=mesh('cr',v,f); fin(m,g,smooth=False); b=m.modifiers.new('b','BEVEL'); b.width=.02; b.segments=3
    o=[m,tor(.84,.1,g,(0,0,.04)),tor(.88,.05,g,(0,0,.3))]
    for i in range(5):
        a=2*math.pi*(i+.5)/5; o.append(sph(.13,g,(.95*math.sin(a),-.95*math.cos(a),1.02)))
    for i in range(10): a=2*math.pi*i/10; o.append(sph(.1,M([RED,CYAN][i%2],.08),(.9*math.sin(a),-.9*math.cos(a),.17),(1,1,1)))
    return grp(o,loc,rot,s)
@art(rim='#FFD35C',yaw=-10)
def batak():
    m=M('#2B1B5E',.12); puffy(spade(2.6),.6,m,(0,0,1.1),c=(0,0)); extr(soft([(-.1,.5),(.1,.5),(.3,-.25),(.75,-.62),(-.75,-.62),(-.3,-.25)],2),.6,m,(0,0,-.15),bevel=.12)
    crown((0,-.02,2.72),.62,(-6,8,0))
@art(rim='#B57BFF',yaw=-8,pitch=8)
def vampire():
    skin=M('#D9CCFF'); hair=M('#1B1236',.2)
    extr(soft([(-1.55,.55),(-.75,-.5),(0,-.85),(.75,-.5),(1.55,.55),(1.05,-1.25),(-1.05,-1.25)],2),.5,M(RED),(0,.35,.42),bevel=.1)
    extr(soft([(-1.75,.75),(-.75,-.35),(.75,-.35),(1.75,.75),(1.25,-1.3),(-1.25,-1.3)],2),.35,M('#2A1550'),(0,.7,.4),bevel=.1)
    sph(1.05,skin,(0,0,1.05),(1,.9,1.0)); sph(1.1,hair,(0,.16,1.22),(1.0,.9,.96))
    extr(soft([(-.6,.35),(.6,.35),(0,-.35)],2),.3,hair,(0,-.86,1.72),(72,0,0),bevel=.08)
    for s in(-1,1):
        lathe([(.2,0),(.12,.3),(.0001,.62)],skin,(s*.98,.05,1.1),(0,s*62,0)); sph(.17,M(INK,.05),(s*.36,-.86,1.08),(.85,.35,1.15)); sph(.055,M('#FFFFFF',.1,emit=1),(s*.36-.05,-.94,1.17),(1,.5,1))
        sph(.15,M(PINK),(s*.62,-.72,.78),(1,.3,.6)); tube([(s*.18,-.93,1.38),(s*.52,-.84,1.46)],.045,hair)
        lathe([(.085,0),(.05,-.14),(.0001,-.24)],M('#FFFFFF'),(s*.16,-.93,.68))
    tube([(-.34,-.87,.74),(-.17,-.93,.67),(0,-.95,.65),(.17,-.93,.67),(.34,-.87,.74)],.035,M(INK))
    for x,z,s,r in((-1.3,2.35,.5,-14),(1.35,2.2,.58,12)):
        extr(soft([(0,.2),(.18,.42),(.24,.2),(.8,.45),(1.3,.1),(1.0,-.02),(.85,-.25),(.6,-.1),(.35,-.35),(0,-.3),(-.35,-.35),(-.6,-.1),(-.85,-.25),(-1.0,-.02),(-1.3,.1),(-.8,.45),(-.24,.2),(-.18,.42)],2),.2,M('#3C2A78'),(x,.3,z),(90,r,0),bevel=.06,scale=s)
@art()
def sketch():
    pl=soft([(-1.6,.2),(-1.2,1.15),(0,1.45),(1.3,1.1),(1.7,.1),(1.2,-.55),(.45,-.5),(.3,-1.05),(-.5,-1.25),(-1.4,-.8)],3)
    g=[extr(pl,.24,M('#FFD9A0'),bevel=.09,holes=[circ(.24,32,.62,-.05)])]
    for x,z,c in((-1.0,.35,RED),(-.55,.9,YEL),(.2,1.0,GRN),(.95,.72,BLUE),(-.85,-.42,PUR)): g.append(sph(.27,M(c,.15),(x,-.14,z),(1,.5,.95)))
    grp(g,(0,0,1),(-12,-8,10))
    p=[cyl(.13,2.3,M(PINK),(0,0,.2),bevel=.05),cyl(.16,.4,M('#D8DCEC',.15,.8),(0,0,-1.05),bevel=.03),slathe([(0,0),(.15,.02),(.2,-.22),(.1,-.5),(0,-.68)],M(CYAN),(0,0,-1.2))]
    grp(p,(1.0,-.85,1.35),(14,34,0))
def ball(r,col,num,loc,rot,stripe=False):
    m=M(W if stripe else col,.06,0,1); o=[sph(r,m)]
    if stripe: o.append(lathe([(math.sqrt(max(0,1-z*z))*r*1.004,z*r*1.004) for z in [-.5+i/20 for i in range(21)]],M(col,.06,0,1)))
    cap=[(.0001 if i==0 else r*1.008*math.sin(i*.47/12),r*1.008*math.cos(i*.47/12)) for i in range(13)]
    o.append(lathe(cap,M(W,.1),rot=(90,0,0))); o.append(text(num,'Baloo2_800ExtraBold',r*.62,.03,M(INK),(0,-r*1.0,0),bevel=.008)); return grp(o,loc,rot)
@art(rim='#7FE3FF',yaw=0)
def pool():
    ball(1.15,'#17131F','8',(0,0,1.15),(-14,0,-8)); ball(.82,'#FFB800','1',(-1.55,-.35,.82),(-10,10,14)); ball(.78,RED,'3',(1.5,-.5,.78),(-6,-12,-22)); ball(.62,BLUE,'10',(.25,-1.3,.5),(-20,6,6),True)
    grp([cyl(.1,3.6,M('#D98A3A'),bevel=.03),cyl(.105,.25,M(W),(0,0,1.85),bevel=.02),cyl(.11,.1,M(BLUE),(0,0,2.0),bevel=.03)],(.55,1.0,1.7),(0,48,0))
@art(rim='#FFF08A')
def golf():
    slathe([(0,-.45),(1.4,-.42),(1.85,-.2),(1.6,.1),(.9,.32),(0,.4)],M('#3FD65C')); cyl(.3,.06,M('#0D5C2B'),(.35,-.25,.41),bevel=.02)
    cyl(.05,2.6,M(W),(.35,-.25,1.65),bevel=.02); extr(soft([(0,.45),(1.25,.05),(0,-.42)],2),.14,M(RED),(.38,-.25,2.5),bevel=.05); sph(.09,GOLD(),(.35,-.25,2.98))
    sph(.6,M(W,.25,bump=9),(-.85,-.75,.72))
    for x,y,s in((1.2,-.7,.2),(-1.35,.35,.24),(1.1,.5,.18)): sph(s,M('#7BEB6B'),(x,y,.2),(1,1,1.1))
def bball(loc,r,rot=(0,0,0)):
    k=M('#4A1A08',.5); o=[sph(r,M('#FF7A1F',.42,bump=26))]
    for q in((0,0,0),(90,0,0),): o.append(tor(r*1.0,r*.022,k,rot=q))
    for s in(-1,1): o.append(tube([(r*1.005*math.cos(t)*.80*s*1.0+0,0,0) for t in [0,.01]],.001,k))
    for s in(-1,1):
        pts=[]
        for i in range(49):
            a=2*math.pi*i/48; v=Vector((s*(.62+.16*math.cos(2*a)),.8*math.cos(a),.8*math.sin(a))).normalized()*r*1.002; pts.append(tuple(v))
        o.append(tube(pts,r*.022,k,True))
    return grp(o,loc,rot)
@art(rim='#FFD35C',yaw=-24,pitch=10)
def hoops():
    extr(rrect(3.0,2.1,.26),.18,M(W),(0,.75,1.75),bevel=.06); 
    extr(rrect(2.72,1.82,.18),.2,M('#FF3448'),(0,.74,1.75),bevel=.02,holes=[rrect(2.5,1.6,.14)]); extr(rrect(1.2,.85,.1),.24,M('#FF3448'),(0,.74,1.45),bevel=.02,holes=[rrect(1.0,.65,.06)])
    tor(.78,.075,M(ORG),(0,-.25,1.02)); box((.5,.3,.16),M(ORG),(0,.55,1.02),bevel=.05)
    n=12
    for i in range(n):
        for d in(-1,1):
            P=[]
            for j in range(9):
                t=j/8; a=2*math.pi*(i+d*t*1.6)/n; r=.76-.32*t+.05*math.sin(t*6); P.append((r*math.cos(a),-.25+r*math.sin(a),1.0-1.15*t))
            tube(P,.024,M(W,.5))
    bball((.1,-.42,2.05),.68,(20,24,10))
@art(rim='#FF6BC1',yaw=-14,pitch=30)
def hockey():
    def mal(c,loc,rot): grp([slathe([(0,0),(.95,0),(1.02,.1),(.96,.26),(.6,.32),(.4,.36),(.36,.7),(.42,.9),(.3,1.06),(0,1.1)],M(c)),tor(.78,.05,M(W,emit=1),(0,0,.31))],loc,rot)
    mal(PINK,(-.95,.25,0),(0,0,0)); mal(CYAN,(1.05,.5,0),(0,0,0)); grp([cyl(.62,.3,M(YEL),bevel=.12),tor(.42,.04,M(W,emit=1.5),(0,0,.15))],(.1,-1.05,.35),(-42,12,0),1.15)
    pass
def flame(s,loc=(0,0,0),rot=(0,0,0),cols=(ORG,YEL,W),y=0):
    P=[(0,-.9),(.62,-.75),(.86,-.2),(.7,.35),(.42,.62),(.4,.2),(.18,.75),(-.02,1.45),(-.32,.85),(-.5,.45),(-.62,.1),(-.86,-.25),(-.62,-.75)]
    return grp([extr(soft(P),.5,M(cols[0],.25,emit=.25),bevel=.18),extr([(x*.62,z*.62-.28) for x,z in soft(P)],.66,M(cols[1],.25,emit=.35),bevel=.18),extr([(x*.3,z*.3-.5) for x,z in soft(P)],.78,M(cols[2],.25,emit=.4),bevel=.1)],loc,rot,s)
def football(r,loc,rot):
    k=M('#1B1730',.25); o=[sph(r,M(W,.18))]; g=(1+5**.5)/2; V=[Vector(p).normalized() for p in [(0,a,b*g) for a in(-1,1) for b in(-1,1)]+[(a,b*g,0) for a in(-1,1) for b in(-1,1)]+[(b*g,0,a) for a in(-1,1) for b in(-1,1)]]
    for p in V:
        nb=sorted([q for q in V if q is not p],key=lambda q:(q-p).length)[:5]; ax=p.orthogonal().normalized(); ay=p.cross(ax)
        cs=sorted([(p*.66+q*.34).normalized() for q in nb],key=lambda q:math.atan2(q.dot(ay),q.dot(ax))); rim=[]
        for i in range(5):
            for t in range(6): rim.append((cs[i].lerp(cs[(i+1)%5],t/6)).normalized())
        vs=[p*r*1.006]; fs=[]; n=len(rim)
        for kk in range(1,7):
            for q in rim: vs.append((p.lerp(q,kk/6)).normalized()*r*1.006)
        for i in range(n):
            fs.append((0,1+i,1+(i+1)%n))
            for kk in range(5): a=1+kk*n; fs.append((a+i,a+n+i,a+n+(i+1)%n,a+(i+1)%n))
        o.append(fin(mesh('pent',vs,fs),k))
        for q in nb:
            if V.index(q)>V.index(p): o.append(tube([tuple(((p*.66+q*.34).normalized().lerp((q*.66+p*.34).normalized(),t/6)).normalized()*r*1.0) for t in range(7)],r*.014,k))
    return grp(o,loc,rot)
@art(rim='#FFB05A',yaw=-6,pitch=8)
def headball():
    g=flame(1.75,(.65,.75,1.75),(0,34,0)); football(1.05,(-.35,-.3,.95),(14,-10,20))
@art(rim='#7FE3FF',yaw=-34,pitch=20)
def racing():
    red=M('#FF2A3C',.1,.1,1); k=M('#1A1626',.35)
    b=soft([(-2.0,.25),(-1.95,.85),(-1.1,.95),(-.35,1.0),(1.1,.72),(2.05,.5),(2.1,.22)],2); extr(b,1.7,red,bevel=.2)
    extr(soft([(-1.15,.9),(-.75,1.42),(.25,1.42),(.95,.8)],2),1.3,M('#152A55',.05,0,1),bevel=.16); extr(soft([(-.85,1.36),(-.65,1.5),(.15,1.5),(.35,1.38)],2),1.25,red,bevel=.06)
    box((4.05,.36,.06),M(W),(0.03,-.0,1.03),(0,9,0),bevel=.02) if 0 else None
    for y in(-.8,.8): box((.1,.08,.42),k,(-1.75,y*.7,1.15),bevel=.03)
    box((.5,1.75,.09),k,(-1.82,0,1.4),(0,-8,0),bevel=.04)
    for x in(-1.2,1.25):
        for y in(-.86,.86): grp([cyl(.44,.36,k,bevel=.12),cyl(.26,.4,M('#E8ECFF',.15,.85),bevel=.04),sph(.09,M(YEL),(0,0,.2))],(x,y,.38),(90 if y<0 else -90,0,0))
    for y in(-.55,.55): sph(.16,M('#FFF7C8',.1,emit=2),(1.98,y,.52),(.5,1.3,.7))
    text('7','Baloo2_800ExtraBold',.62,.05,M(W),(-.35,-.88,.62),(90,0,0)); 
@art(rim='#FFD35C',yaw=-14,pitch=12)
def subway():
    # Rüzgâr Kuryeleri: the courier Meltem as a toy, on the flying board, with the wind behind
    w=M('#F7F8FF',.14); c=M('#FF5A3C',.16); t=M('#19C9B4',.16); k=M('#141A33',.06,0,1); y=M(YEL,.14)
    L=lambda p,r0,r1,m: (lambda q: tube(q,1,m,radii=[r0+(r1-r0)*i/(len(q)-1) for i in range(len(q))]))(smoothp(p))
    g=[extr(soft([(-1.95,-.34),(-1.7,-.5),(1.2,-.52),(2.15,0),(1.2,.52),(-1.7,.5),(-1.95,.34)],3),.3,y,(0,0,0),(0,0,0),bevel=.13),
       extr(soft([(-1.5,-.27),(1.1,-.3),(1.65,0),(1.1,.3),(-1.5,.27)],3),.08,M('#7A3DF0',.2),(0,0,.16),(0,0,0),bevel=.03)]
    for x in(-1.05,.95): g.append(cyl(.27,.24,k,(x,0,-.2),bevel=.07)); g.append(cyl(.2,.1,M('#7DF6FF',.1,emit=1.6),(x,0,-.33),bevel=.04))
    for q in(-1,1): g.append(extr(soft([(-1.95,.1),(-1.35,.1),(-1.75,.75),(-2.15,.85)],2),.14,c,(0,q*.36,.05),bevel=.05))
    for x,h in((-.62,-.42),(.62,.42)):
        g.append(sph(.27,c,(x,-.06,.36),(1.25,1.05,.72))); g.append(L([(x,-.02,.45),(x*.95,-.12,.78),(h*.62,0,1.08)],.2,.24,w))
    g+=[sph(.5,t,(0,0,1.38),(.98,.82,1.02)),tor(.4,.07,k,(0,0,1.13),(0,0,0),(1.05,.9,1)),extr(soft(star(.2,.52)),.1,y,(.08,-.43,1.42),(84,0,0),bevel=.03)]
    g+=[L([(-.4,0,1.6),(-.85,-.1,1.42),(-1.2,-.22,1.62)],.17,.16,t),sph(.23,c,(-1.27,-.24,1.7)),L([(.4,0,1.6),(.82,-.15,1.5),(1.12,-.3,1.85)],.17,.16,t),sph(.23,c,(1.17,-.32,1.96))]
    g+=[sph(.86,w,(0,-.02,2.52),(1.05,1,.97)),sph(.7,k,(0,-.33,2.5),(1.0,.86,.86)),tor(.62,.07,c,(0,-.66,2.5),(90,0,0),(1.0,.86,1))]
    for q in(-1,1):
        g.append(sph(.13,M('#9DFBFF',.1,emit=1.7),(q*.27,-.895,2.6),(.72,.35,1.15))); g.append(extr(soft([(-.02,-.22),(.2,-.12),(.62,.42),(.1,.3)],2) if q>0 else soft([(.02,-.22),(-.2,-.12),(-.62,.42),(-.1,.3)],2),.18,c,(q*.84,0,2.62),bevel=.06))
    g.append(tube(smoothp([(-.2,-.9,2.34),(0,-.93,2.26),(.2,-.9,2.34)]),.04,M('#9DFBFF',.1,emit=1.7)))
    g.append(tor(.42,.15,c,(0,-.04,1.82),(0,0,0),(1.05,.95,.85)))
    g.append(L([(-.3,.2,1.85),(-.85,.42,2.02),(-1.35,.46,1.84),(-1.95,.42,2.1)],.17,.1,c))
    grp(g,(0,0,0),(0,-13,-10))
    for q,(x,z,l,r) in enumerate(((-1.7,.95,1.0,.07),(-2.3,.5,.55,.055))): tube([(x-l,.3,z-l*.23),(x,.3,z)],r,M('#E8FBFF',.1,emit=.5))
@art(rim='#5CFFB0',yaw=-10,pitch=12)
def nightfall():
    sph(1.15,M('#262B45',.16),(0,0,1.15)); cyl(.36,.34,M('#8E97BF',.2,.7),(.55,0,2.18),(0,28,0),bevel=.06)
    tube([(.68,0,2.4),(.85,0,2.7),(1.15,0,2.8),(1.4,0,2.65)],.07,M('#E8C08A')); extr(soft(star(.42,.42,7)),.3,M(YEL,emit=1.5),(1.5,-.02,2.6),bevel=.08); extr(soft(star(.24,.42,7)),.4,M(W,emit=2),(1.5,-.05,2.6),bevel=.05)
    extr(rrect(1.35,.62,.12),.24,M('#10131F'),(-.05,-1.05,1.2),(80,0,0),bevel=.05); text('00:12','Overpass_800ExtraBold',.38,.04,M('#54FFA0',emit=2.2),(-.05,-1.2,1.21),(80,0,0),bevel=.004)
    for x,c in((-.55,RED),(-.3,BLUE),(.45,YEL)): tube([(x,-1.02,.95),(x*1.2,-1.05,.55),(x*1.0,-.75,.25)],.05,M(c))
# --- ödül simgeleri
def coin1(loc,rot,s=1): return grp([cyl(1,.26,GOLD(),bevel=.09),tor(.8,.07,M('#FFE07A',.18,.7,.6),(0,0,.12)),extr(soft(star(.55,.52)),.16,M('#FFF0A8',.18,.55,.6),(0,0,.13),(0,0,0),bevel=.05)],loc,rot,s)
@art(yaw=-20,pitch=6)
def coin(): coin1((0,0,0),(78,0,0))
@art()
def coins():
    for i in range(5): coin1((-.95,.2,i*.27),(0,0,i*30))
    for i in range(3): coin1((1.0,.35,i*.27),(0,0,i*50))
    coin1((.25,-.85,.95),(72,0,-12),1.02)
@art(rim='#FFF08A',yaw=-12,pitch=8)
def trophy():
    g=GOLD(); slathe([(0,1.2),(.12,1.2),(.45,1.35),(.85,1.75),(1.0,2.3),(1.04,2.95),(1.12,3.02),(1.02,3.08),(.92,3.0),(0,2.9)],g); slathe([(0,1.3),(.14,1.25),(.13,.9),(.24,.72),(.5,.62),(0,.6)],g)
    cyl(.72,.5,M(PUR),(0,0,.36),bevel=.1); cyl(.9,.2,M('#4A1FB8'),(0,0,.06),bevel=.07)
    for s in(-1,1): tube(smoothp([(s*.95,0,2.7),(s*1.4,0,2.75),(s*1.55,0,2.35),(s*1.25,0,1.9),(s*.7,0,1.7)]),.085,g)
    extr(soft(star(.46)),.2,M(W),(0,-.98,2.35),(84,0,0),bevel=.06)
@art(yaw=-14)
def quest():
    g=[box((2.3,.26,2.9),M(PUR),bevel=.2),box((1.95,.2,2.45),M(W),(0,-.1,-.08),bevel=.12),box((1.0,.36,.4),GOLD(),(0,-.05,1.4),bevel=.12)]
    for i,c in enumerate((GRN,GRN,'#D7D0F0')):
        z=.72-i*.72; g.append(box((.44,.12,.44),M(c),(-.58,-.22,z),bevel=.1)); g.append(tube([(-.1,-.22,z+.02),(.72-.2*i,-.22,z+.02)],.075,M('#BDB2E6')))
        if i<2: g.append(tube([(-.7,-.3,z),(-.6,-.3,z-.1),(-.45,-.3,z+.11)],.045,M(W)))
    grp(g,(0,0,1.4),(-6,-7,8))
@art()
def gift():
    box((2,2,1.45),M(PUR),(0,0,.72),bevel=.16); box((2.24,2.24,.5),M('#9A66FF'),(0,0,1.58),bevel=.14)
    for r in((.42,2.06,1.5),(2.06,.42,1.5)): box(r,M(LIME),(0,0,.73),bevel=.05)
    for r in((.46,2.3,.54),(2.3,.46,.54)): box(r,M(LIME),(0,0,1.58),bevel=.05)
    for s in(-1,1):
        tor(.42,.17,M(LIME),(s*.5,-.05,2.12),(90,s*-28,0),(1.15,.75,1))
    sph(.24,M(LIME),(0,-.05,1.98))
@art(rim='#FFF08A',yaw=-24,pitch=20)
def chest():
    w=M('#B4541C',.35); g=GOLD(); box((2.7,1.7,1.25),w,(0,0,.62),bevel=.14)
    P=[(.9*math.cos(math.radians(a)),.85*math.sin(math.radians(a))) for a in range(0,181,9)]
    grp([extr(P,2.7,M('#D46A24',.35),rot=(90,0,90),bevel=.1)]+[extr([(x*1.05,z*1.05) for x,z in P],.26,g,(xx,0,0),(90,0,90),bevel=.04) for xx in(-1.05,1.05)],(0,.78,1.3),(-58,0,0))
    for x in(-1.05,1.05): box((.26,1.78,1.32),g,(x,0,.62),bevel=.06)
    box((2.78,1.78,.2),g,(0,0,1.18),bevel=.06); box((.5,.24,.56),g,(0,-.86,.98),bevel=.1); sph(.09,M(INK),(0,-1.0,.96))
    import random; random.seed(4)
    for i in range(17): coin1((random.uniform(-.95,.95),random.uniform(-.55,.4),1.32+random.uniform(0,.42)),(random.uniform(-50,60),random.uniform(-40,40),0),.4)
    coin1((-.5,-1.35,.08),(4,0,20),.4); coin1((.75,-1.4,.3),(66,0,-20),.42); extr([(0,.34),(.3,.1),(0,-.34),(-.3,.1)],.3,M(CYAN,.05),(.35,-.3,1.9),bevel=.08); extr([(0,.3),(.26,.08),(0,-.3),(-.26,.08)],.3,M(PINK,.05),(-.5,-.2,1.95),(90,20,0),bevel=.08)
@art(yaw=-14)
def calendar():
    g=[box((2.5,.5,2.4),M(W),bevel=.24),box((2.52,.54,.75),M(RED),(0,0,.84),bevel=.24),text('7','PaytoneOne_400Regular',1.55,.18,M(PUR),(0,-.3,-.3))]
    for x in(-.62,.62): g.append(tube([(x,0,1.0),(x,0,1.45)],.11,GOLD()))
    grp(g,(0,0,1.3),(-6,-7,8))
@art(yaw=-8,pitch=6)
def streak(): flame(1.4)
@art(yaw=-10,pitch=16,rim='#FFF08A')
def crown_i(): crown()
@art(yaw=-10,pitch=6)
def bolt(): extr(soft([(.25,1.5),(-.95,-.15),(-.12,-.15),(-.4,-1.5),(.95,.3),(.12,.3),(.62,1.5)],2),.6,M(LIME,.15),bevel=.1)
@art(yaw=-14,pitch=6)
def heart_i(): puffy(heart(2.2,120),.62,M(PINK,.12),c=(0,.15))
@art(yaw=-12,pitch=10,rim='#FFB05A')
def rocket():
    g=[slathe([(0,2.6),(.35,2.2),(.72,1.4),(.8,.6),(.68,-.2),(.5,-.5),(0,-.5)],M(W)),slathe([(0,2.64),(.36,2.2),(.6,1.72),(.0,1.72)],M(RED)),tor(.36,.09,GOLD(),(0,-.74,1.0),(84,0,0)),sph(.34,M(CYAN,.05),(0,-.68,1.0),(1,.35,1)),cyl(.46,.24,M('#8E97BF',.2,.7),(0,0,-.55))]
    for a in(0,120,240): g.append(grp([extr(soft([(.55,.5),(1.25,-.35),(1.2,-.85),(.5,-.35)],2),.2,M(RED),bevel=.06)],rot=(0,0,a+90+180*0)))
    g.append(grp([flame(.62,(0,0,0),(180,0,0))],(0,0,-1.25))); grp(g,(0,0,0),(0,26,0))
@art(rim='#FF6BC1',pitch=16)
def cake():
    cyl(1.35,.8,M('#FFD9A0'),(0,0,.4),bevel=.12); cyl(1.38,.34,M(PINK),(0,0,.82),bevel=.15); cyl(.9,.62,M('#FFF6DE'),(0,0,1.25),bevel=.1); cyl(.93,.28,M(PUR),(0,0,1.56),bevel=.13)
    for i in range(12): a=2*math.pi*i/12; sph(.17,M(PINK),(1.3*math.cos(a),1.3*math.sin(a),.66-.06*(i%2)),(1,1,1.4))
    for i in range(8): a=2*math.pi*(i+.5)/8; sph(.14,M(W),(1.12*math.cos(a),1.12*math.sin(a),1.02))
    for x,c in((-.4,CYAN),(0,LIME),(.4,YEL)): cyl(.07,.6,M(c),(x,-.1,1.95),bevel=.02); sph(.1,M(YEL,emit=3),(x,-.1,2.36),(.8,.8,1.5))
@art(rim='#FF6BC1',yaw=-10,pitch=10)
def rose():
    r=M('#FF2E63',.25); r2=M('#FF6C93',.25)
    for a,m in((90,r),(210,r),(330,r)): t=math.radians(a); sph(.62,m,(.24*math.cos(t),.24*math.sin(t),2.62),(.8,.8,1.35),(16*-math.sin(t),16*math.cos(t),0))
    for a in(270,30,150): t=math.radians(a); sph(.62,r2,(.34*math.cos(t),.34*math.sin(t),2.45),(.78,.78,1.2),(24*-math.sin(t),24*math.cos(t),0))
    tube([(0,0,2),(.05,0,1),(0,0,-.2)],.09,M(GRN))
    for s,z in((1,1.05),(-1,.55)): sph(.5,M('#2FD873'),(s*.5,0,z+.1),(1.05,.4,.42),(0,-s*32,0))
@art()
def korebe():
    Y=M('#FFC93A',.22); C=M('#E0264B',.3); r=1.35
    o=[sph(r,Y)]
    R_=lambda z: math.sqrt(max(r*r-z*z,0))
    o.append(slathe([(R_(.0)+.0,.0),(R_(.05)+.09,.04),(R_(.2)+.11,.2),(R_(.45)+.11,.45),(R_(.6)+.09,.62),(R_(.66)-.02,.68)],C))
    for z in(.22,.44): o.append(tor(R_(z)+.115,.022,M('#A3122F',.35),(0,0,z)))
    kx,ky=1.28,-.42
    o.append(sph(.27,C,(kx+.06,ky,.36),(1,.9,1.1)))
    for q in([(0,0,0),(.42,-.05,.30),(.80,-.02,.22),(1.05,0,.42)],[(0,0,0),(.38,-.05,-.22),(.62,-.05,-.62),(.95,0,-.80)]):
        o.append(tube([(kx+a,ky+b,.36+c) for a,b,c in smoothp(q,10)],.17,C,radii=[.75+.5*i/30 for i in range(31)]))
    m=[(.62*math.cos(a),.62*math.sin(a)*.86) for a in [math.pi+math.pi*i/30 for i in range(31)]]
    def onb(x,z,off): return -math.sqrt(max(r*r-x*x-z*z,.01))-off
    o.append(extr(soft(m,2),.3,M('#5A0F2C',.35),(0,onb(0,-.45,-.1),-.2),(90,0,0),bevel=.04))
    o.append(extr(soft([(-.46,-.03),(.46,-.03),(.40,-.17),(-.40,-.17)],2),.34,M(W,.2),(0,onb(0,-.4,-.09),-.2),(90,0,0),bevel=.03))
    o.append(sph(.27,M('#FF5C7C',.3),(0,onb(0,-.6,-.09),-.62),(1,.3,.6)))
    for s in(-1,1): o.append(sph(.2,M('#FF9A5A',.35),(s*.86,onb(.86,-.28,-.05),-.28),(1,.35,.7)))
    grp(o,(0,0,0),(0,-9,-4))
    for x,z,s,c in((-1.75,-.55,.42,-20),(1.75,-.95,.36,24)):
        b=[slathe([(0,.62),(.2,.6),(.34,.4),(.42,.0),(.62,-.32),(.62,-.42),(.0,-.42)],GOLD()),sph(.16,M('#8A4B00',.3),(0,0,-.5)),tor(.13,.045,GOLD(),(0,0,.72),(90,0,0))]
        grp(b,(x,-.6,z),(0,c,0),s*1.35)
    for x,z,s,c in((-1.5,1.2,.34,PINK),(1.7,1.45,.26,CYAN)): extr(soft(star(1,.5)),.4,M(c),(x,-.3,z),(90,0,12),bevel=.1,scale=s)
@art(rim='#7FE3FF',yaw=-14,pitch=10)
def bowling():
    def pin(loc,rot=(0,0,0),k=1):
        prof=[(0,0),(.27,.0),(.34,.06),(.43,.32),(.5,.66),(.48,.92),(.36,1.24),(.235,1.5),(.21,1.68),(.24,1.86),(.29,2.02),(.28,2.18),(.18,2.32),(0,2.37)]
        grp([slathe(prof,M(W,.12,0,1)),tor(.262,.045,M(RED,.15),(0,0,1.47),(0,0,0),(1,1,.8)),tor(.232,.045,M(RED,.15),(0,0,1.62),(0,0,0),(1,1,.8))],loc,rot,k)
    pin((-.05,.55,.35),(0,-3,0),1.12); pin((-1.2,.35,.2),(0,-19,0),1.0); pin((1.25,.5,.35),(0,24,0),1.0)
    b=[sph(1.08,M('#5B3BFF',.05,.1,1))]
    for x,z in((-.2,.36),(.2,.42),(.04,.02)): b.append(sph(.145,M('#120A3A',.3),(x,-math.sqrt(1.1-x*x-z*z),z),(1,.4,1)))
    grp(b,(.35,-1.0,.55),(-6,8,-10))
    for x,z,r,c in((-1.75,2.5,.3,YEL),(1.85,2.75,.26,CYAN),(-1.5,-.35,.22,PINK),(1.95,.1,.2,YEL)): extr(soft(star(r*1.3)),.2,M(c),(x,-.6,z),bevel=.06)
@art(rim='#FFF08A',yaw=-8,pitch=8)
def colorstorm():
    flame_=[(0,-.42),(.28,-.36),(.4,-.1),(.32,.16),(.2,.3),(.18,.1),(.06,.36),(-.02,.66),(-.16,.4),(-.24,.2),(-.3,.05),(-.4,-.12),(-.28,-.36)]
    drop=[(0,.6),(.3,.12),(.36,-.14),(.24,-.38),(0,-.46),(-.24,-.38),(-.36,-.14),(-.3,.12)]
    leaf=[(-.42,-.42),(-.3,-.12),(-.34,.2),(-.1,.44),(.44,.5),(.46,.0),(.24,-.3),(-.1,-.32)]
    def c(col,dark,loc,rot,sh,k=1):
        o=[extr(rrect(1.5,2.1,.24),.1,M(W,.25),bevel=.03),extr(rrect(1.3,1.9,.17),.115,M(col,.14),bevel=.02)]
        if sh=='sun':
            o.append(extr(circ(.3,48),.2,M(W,.1),(0,0,0),bevel=.06))
            for i in range(8): a=math.pi*i/4; o.append(extr(rrect(.12,.24,.05),.2,M(W,.1),(.5*math.sin(a),0,.5*math.cos(a)),(90,45*i,0),bevel=.04))
        else: o.append(extr(soft([(x*1.25,z*1.25) for x,z in sh]),.2,M(W,.1),bevel=.07))
        for sx,sz in((-.46,.7),(.46,-.7)): o.append(sph(.1,M(W,.1),(sx,-.05,sz),(1,.5,1)))
        grp(o,loc,rot,k)
    c(BLUE,INK,(-1.12,.35,1.15),(0,-30,0),drop); c(GRN,INK,(-.42,.12,1.42),(0,-10,0),leaf); c(YEL,INK,(.42,-.1,1.42),(0,10,0),'sun'); c('#FF4A32',INK,(1.12,-.34,1.12),(0,31,0),flame_)
    extr(soft([(.25,1.5),(-.95,-.15),(-.12,-.15),(-.4,-1.5),(.95,.3),(.12,.3),(.62,1.5)],2),.5,M('#FFE23A',.1,.1,1,emit=.25),(-.1,-.95,.35),(82,0,8),bevel=.1)
    for x,z,r,q in((-1.9,2.3,.16,BLUE),(1.95,2.35,.19,'#FF4A32'),(-1.75,-.15,.15,YEL),(1.8,-.2,.15,GRN)): sph(r,M(q,.08),(x,-.5,z))
@art(rim='#FFD35C',yaw=-26,pitch=10)
def forbidden():
    o=[slathe([(.42,-.95),(.46,-.9),(.46,-.35),(.52,-.2),(.72,.25),(1.12,.92),(1.2,1.0),(1.14,1.04),(1.02,.98),(.62,.3),(.0,.1)],M(RED,.12)),tor(1.16,.1,M(W,.15),(0,0,1.0)),cyl(.44,.22,M(W,.15),(0,0,-.98),bevel=.07),cyl(.3,.26,M(INK,.2),(0,0,-1.18),bevel=.09),
       tube([(-.0,-.46,-.75),(-.0,-.95,-.72),(-.0,-1.0,-.3),(-.0,-.5,-.22)],.11,M(INK,.2))]
    grp(o,(-.35,-.1,1.35),(74,0,46),1.12)
    g=[extr(rrect(2.1,1.0,.24),.16,M(W,.2),bevel=.05)]
    for i,(w,z) in enumerate(((1.45,.2),(1.0,-.2))): g.append(extr(rrect(w,.17,.08),.06,M(INK,.3),((w-1.45)/2,-.09,z),bevel=.02))
    g.append(extr(rrect(2.35,.19,.09),.1,M(RED,.12),(0,-.17,.02),(90,-19,0),bevel=.04)); grp(g,(1.05,-.95,.15),(-8,-9,18))
    for x,z,ry,c in((1.35,2.75,-58,YEL),(1.95,2.15,-80,YEL),(.65,3.1,-34,YEL)): extr(rrect(.62,.16,.08),.16,M(c,.12),(x,-.3,z),(90,ry,0),bevel=.05)
@art(rim='#8CFFD8',yaw=-10,pitch=5)
def hideseek():
    # a school locker that only pretends: eyes in the dark behind its half open door, two feet, and the torch that looks for it, under the moon
    T=M('#1FA79A',.16); D=M('#127F78',.2); w=M(W,.12); k=M('#132043',.12); Y=M('#FFD23F',.2)
    o=[box((1.7,1.0,2.9),T,(0,0,0),bevel=.12),box((1.42,.12,2.62),M('#0B1733',.4),(0,-.47,0),bevel=.05),box((1.84,1.12,.2),D,(0,0,1.48),bevel=.07),box((1.84,1.12,.2),D,(0,0,-1.48),bevel=.07)]
    for s,z in((-1,.5),(1,.55)): o+=[sph(.33,w,(s*.35,-.6,z),(1,.5,1.18)),sph(.17,k,(s*.35+.1,-.75,z-.02),(1,.45,1.1)),sph(.06,M('#FFFFFF',.05,emit=1),(s*.35+.04,-.84,z+.08),(1,.5,1))]
    o.append(tube([(.03+.33*math.sin(math.radians(b)),-.66,.22-.36*math.cos(math.radians(b))) for b in range(-62,63,8)],.05,M(W,.1,emit=.6)))
    door=[box((1.42,.1,2.62),T,(-.71,0,0),bevel=.05)]
    for z in(.95,.77,.59): door.append(box((.8,.06,.08),D,(-.71,-.06,z),bevel=.02))
    door+=[box((.5,.05,.3),M('#FFF3C4',.3),(-.71,-.06,.1),bevel=.02),cyl(.09,.16,Y,(-1.22,-.1,-.25),(90,0,0),bevel=.03)]
    o.append(grp(door,(-.72,-.52,0),(0,0,62)))
    for s in(-1,1): o+=[tube([(s*.42,0,-1.5),(s*.46,-.02,-1.72),(s*.45,-.05,-1.9)],.1,k),sph(.3,M('#FF7A45',.18),(s*.5,-.22,-1.98),(1,1.45,.6))]
    grp(o,(.1,.1,1.5),(0,-5,-8),.92)
    t=[slathe([(0,-.95),(.2,-.95),(.24,-.88),(.24,.3),(.42,.62),(.42,.86),(.0,.86)],M('#E2463A',.18)),tor(.42,.06,M('#FFC93C',.12,.5),(0,0,.86)),cyl(.36,.06,M('#FFF6C8',.1,emit=3),(0,0,.88)),sph(.08,Y,(0,-.25,.1))]
    grp(t,(1.35,-1.3,.15),(-20,-52,0),.95)
    moon=[(.62*math.cos(a),.62*math.sin(a)) for a in (math.radians(55+250*n/28) for n in range(29))]+[(.27+.5*math.cos(a),.5*math.sin(a)) for a in (math.radians(275-190*n/20) for n in range(21))]
    grp([extr(moon,.2,M('#FFE27A',.2,emit=.5),(0,0,0),bevel=.06)],(1.6,.2,2.7),(0,-24,0),1.05)
    for x,z,r,c in((-1.9,2.75,.2,'#FFF3C4'),(-1.95,.2,.17,'#5AC8FF'),(1.95,1.6,.15,'#8CFFD8')): extr(soft(star(r*1.35)),.16,M(c),(x,-.3,z),bevel=.05)
@art(rim='#7FE3FF',yaw=-16,pitch=8)
def starship():
    # a fat little ship with somebody behind its window whose eyes glow, a planet and a crystal of ice
    hull=M(W,.14,0,1); nav=M('#2F5BFF',.14,0,1); org=M('#FF7A2A',.14,0,1)
    o=[slathe([(0,-1.15),(.52,-1.12),(.82,-.82),(1.0,-.2),(.98,.45),(.78,1.05),(.42,1.55),(.0,1.82)],hull),
       slathe([(.80,1.0),(.66,1.27),(.43,1.56),(.2,1.75),(0,1.86)],nav),tor(.995,.075,nav,(0,0,-.12)),tor(.80,.06,org,(0,0,1.0)),
       slathe([(.0,-1.1),(.5,-1.12),(.62,-1.4),(.5,-1.42),(.0,-1.2)],M('#3A4260',.3,.4))]
    def on(z): return -math.sqrt(max(.98**2-(z-.2)**2*.12,0))
    o+=[cyl(.54,.2,nav,(0,-.93,.5),(90,0,0),bevel=.08),cyl(.43,.2,M('#0A0F26',.05,0,1),(0,-.99,.5),(90,0,0),bevel=.05)]
    for s in(-1,1):
        o.append(extr(soft([(-.17,.07),(.02,.0),(.15,-.05),(.12,-.12),(-.1,-.12),(-.18,-.04)] if s>0 else [(.17,.07),(-.02,.0),(-.15,-.05),(-.12,-.12),(.1,-.12),(.18,-.04)],2),.1,M('#FF2E4A',.2,0,1,emit=3),(-s*.18,-1.11,.52),bevel=.02))
    fin=soft([(0,.55),(.62,-.1),(.72,-.75),(.42,-.62),(0,-.5)],2)
    for a in(0,180): o.append(grp([extr(fin,.2,org,(0,0,0),bevel=.06)],(.86*math.cos(math.radians(a)),0,-.5),(0,0,a)))
    o.append(grp([extr(fin,.2,org,(0,0,0),bevel=.06)],(0,-.8,-.72),(0,0,-90),.8))
    o+=[puffy(soft([(0,-1.15),(.42,-.35),(.36,.15),(0,.3),(-.36,.15),(-.42,-.35)],2),.3,M('#FF7A2A',.2,0,1,emit=1.2),(0,0,-1.78)),puffy(soft([(0,-.62),(.22,-.15),(.18,.15),(0,.24),(-.18,.15),(-.22,-.15)],2),.36,M('#FFE27A',.2,0,1,emit=2),(0,-.08,-1.7))]
    grp(o,(.1,.1,1.35),(0,24,0),1.08)
    grp([sph(.5,M(PUR,.2,0,1)),tor(.78,.075,M('#FFC93A',.18,0,1),(0,0,0),(1,1,1))],(-1.62,.5,2.35),(24,-20,0))
    ice=M('#8FE6FF',.05,0,1)
    for x,z,h,t,r in((-1.5,-.35,1.15,-9,.34),(-1.02,-.5,.75,14,.25),(-1.95,-.52,.68,-24,.23)):
        grp([lathe([(.0001,-.5*h),(r,-.42*h),(r*1.05,.32*h),(.0001,.62*h)],ice,n=6)],(x,-.75,z+.25),(0,t,10))
    for x,z,r,c in((1.75,2.75,.2,YEL),(-.7,3.0,.14,W),(1.95,.3,.15,CYAN)): extr(soft(star(r*1.4)),.16,M(c,.12),(x,-.5,z),bevel=.05)
@art(rim='#FF8A5C',yaw=-12,pitch=6)
def giantball():
    # a football as big as the houses it is squeezed between, and the hook that pulls it
    lit=M('#FFE27A',.2,emit=2.4); cool=M('#7FF6FF',.2,emit=2.2)
    def house(x,y,w,h,c,k):
        o=[box((w,.9,h),M(c,.3),(0,0,h/2),bevel=.09),box((w+.12,1.0,.16),M('#2A1A5E',.3),(0,0,h),bevel=.05)]
        n=max(2,round(w/.36)); m=round((h-.3)/.42)
        for i in range(n):
            for j in range(m): o.append(box((.17,.06,.23),lit if (i*3+j*5+k)%4 else cool,((i-(n-1)/2)*w/n*.92,-.45,.36+j*.42),bevel=.02))
        return grp(o,(x,y,-.55))
    house(-1.62,.75,1.0,3.1,'#7A3DFF',0); house(1.72,.8,1.0,2.6,'#FF5A3C',1); house(-.62,1.25,.86,3.75,'#2F6BFF',2); house(.72,1.3,.9,3.4,'#FF4FA3',3)
    football(1.42,(0,-.55,.72),(14,-12,18))
    for r,z in((1.62,-.62),): tor(r,.05,M('#4DF0E0',.2,emit=2.6),(0,-.55,z))
    rope=M('#4DF0E0',.2,emit=2.4); steel=M('#E8ECFF',.14,.85)
    tube([(.62,-1.95,1.42),(1.2,-1.7,2.1),(1.8,-1.3,2.95)],.075,rope)
    grp([sph(.17,M('#FFC01A',.16,.4),(0,0,0))]+[grp([tube([(0,0,0),(0,0,.34),(.2,0,.5),(.36,0,.32)],.065,steel)],(0,0,0),(0,0,a)) for a in(20,140,260)],(.62,-1.95,1.36),(150,30,0),1.75)
def town():
    # the pieces of the game itself (assets/games/estate/estate.glb): name -> function that puts one there, in a colour
    p=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../../assets/games/estate/estate.glb')
    bpy.ops.import_scene.gltf(filepath=p); src={o.name:o for o in bpy.context.selected_objects if o.type=='MESH'}
    def paint(c):
        m=bpy.data.materials.new('town'); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']; L=m.node_tree.links
        a=m.node_tree.nodes.new('ShaderNodeVertexColor'); mix=m.node_tree.nodes.new('ShaderNodeMix'); mix.data_type='RGBA'; mix.blend_type='MULTIPLY'; mix.inputs[0].default_value=1
        L.new(a.outputs[0],mix.inputs[6]); mix.inputs[7].default_value=lin(c); L.new(mix.outputs[2],b.inputs['Base Color']); b.inputs['Roughness'].default_value=.34; b.inputs['Coat Weight'].default_value=.4; return m
    white=paint('#FFFFFF')
    def put(name,loc,s=1,turn=0,c='#E2343B'):
        out=[]
        for n in(name,name+'_tint'):
            if n not in src: continue
            o=src[n].copy(); bpy.context.collection.objects.link(o); o.data=o.data.copy(); o.data.materials.clear(); o.data.materials.append(paint(c) if n.endswith('_tint') else white); out.append(o)
        return grp(out,loc,(0,0,turn),s)
    def done():
        for o in src.values(): bpy.data.objects.remove(o,do_unlink=True)
    return put,done
@art(rim='#FFD35C',yaw=-24,pitch=20)
def estate():
    # three fields of the board: the Galata Tower, a red skyscraper and a house, a balloon above, a die and coins in front
    put,done=town()
    for x,c in((-1.42,'#D13A5B'),(0,'#E2582F'),(1.42,'#1F8CC4')):
        box((1.34,2.5,.3),M('#FBF1DC',.3),(x,-.25,-.15),bevel=.13); box((1.12,.62,.08),M(c,.16),(x,-1.02,.02),bevel=.04)
        for k in(-.32,0,.32): extr(soft(star(.13)),.05,M('#FFE7A3',.2),(x+k,-1.02,.075),(0,0,0),bevel=.02)
    put('city_istanbul',(-1.42,.35,0),1.62,0); put('tower',(0,.35,0),1.5,8); put('house',(1.42,.35,0),1.5,-8,'#2B7BF3')
    grp([put('pawn_balloon',(0,0,0),2.6,0,'#FF4C6A')]+[sph(r,M(W,.4),(x,y,z)) for x,y,z,r in((-.62,-.1,.02,.3),(-.25,-.42,.0,.36),(.25,-.42,.04,.4),(.66,-.12,.0,.32),(.05,.3,.0,.36),(-.95,-.2,-.08,.2),(1.0,-.25,-.08,.2))],(1.1,.2,1.5),(0,6,0),.92)
    die(.86,M(W,.1),M(INK,.2),(.62,-1.95,.34),(14,-10,28))
    coin1((-.62,-1.95,.16),(62,0,-14),.42); coin1((-1.35,-1.75,-.02),(18,10,0),.4)
    done()

def disc2(c,c2,loc,rot=(0,0,0),s=1,crowned=False):
    o=[slathe([(0,0),(.62,0),(.7,.06),(.7,.14),(.66,.18),(.7,.22),(.7,.32),(.62,.38),(.5,.38),(.44,.33),(0,.33)],M(c,.2)),tor(.34,.035,M(c2,.2,.8),(0,0,.34))]
    o+=[extr(soft(star(.24,.5,8)),.05,M(c2,.2,.8),(0,0,.34),(0,0,0),bevel=.01)]
    if crowned: o.append(crown((0,0,.62),.34))
    return grp(o,loc,rot,s)
@art(rim='#FFB05A')
def checkers():
    # a corner of the inlaid board with a crowned disc in front
    g=[box((3.3,3.3,.34),M('#7A3A1C',.3),(0,0,-.2),bevel=.1)]
    for i in range(4):
        for j in range(4): g.append(box((.68,.68,.06),M('#F4CE98' if (i+j)%2 else '#8E4A26',.24),(-1.05+i*.7,-1.05+j*.7,0),bevel=.02))
    for s in(-1,1): g.append(box((3.1,.05,.03),M('#E9B54A',.2,.9),(0,s*1.52,-.02),bevel=.01)); g.append(box((.05,3.1,.03),M('#E9B54A',.2,.9),(s*1.52,0,-.02),bevel=.01))
    grp(g,(0,.5,0),(18,0,38))
    disc2('#FFF0D2','#C08A2E',(-.95,.35,.18),(18,0,0),.92); disc2('#FFF0D2','#C08A2E',(.98,.75,.35),(18,0,0),.86)
    disc2('#D3222E','#FFD25A',(0,-.62,.12),(14,0,0),1.22); crown((0,-.66,1.02),.5,(6,0,0))
@art(rim='#8FC0FF')
def fourup():
    # the blue frame with four in a row and one more disc falling in
    holes=[circ(.33,40,-1.2+c*.8,-.8+r*.8) for c in range(4) for r in range(3)]
    b=M('#1E5BFF',.18); grp([extr(rrect(3.4,2.6,.24),.16,b,(0,-.2,0),bevel=.03,holes=holes),extr(rrect(3.4,2.6,.24),.16,b,(0,.2,0),bevel=.03,holes=holes)],(0,0,1.1))
    P={(0,0):0,(1,0):1,(2,0):1,(3,0):0,(1,1):0,(0,1):1,(2,2):0,(3,1):1}
    P={(0,0):0,(1,0):1,(2,0):0,(3,0):1,(0,1):1,(1,1):0,(2,1):1,(3,1):0,(2,2):0}
    for (c,r),w in P.items():
        m='#FF2A3C' if w==0 else '#FFC81E'; x,z=-1.2+c*.8,.3+r*.8
        cyl(.37,.2,M(m,.18),(x,0,z),(90,0,0),bevel=.05); extr(soft(star(.17)),.06,M('#FFE9A8' if w==0 else '#FFF6D8',.2),(x,-.11,z),bevel=.015)
    for s in(-1,1): cyl(.13,2.95,M('#12389E',.2),(s*1.86,0,1.3),bevel=.05); sph(.2,M('#12389E',.2),(s*1.86,0,2.9)); box((.42,1.9,.26),M('#12389E',.2),(s*1.86,0,-.3),bevel=.1)
    cyl(.42,.24,M('#FF2A3C',.18),(1.2,-.1,3.0),(90,14,0),bevel=.06); extr(soft(star(.2)),.07,M('#FFE9A8',.2),(1.2,-.24,3.0),bevel=.015)
@art(rim='#9BE8B0')
def mangala():
    # the carved board with glass stones, some of them in the air
    w=M('#C98146',.32); d=M('#5A2E14',.5); g=[extr(rrect(4.4,1.9,.9),.55,w,(0,0,0),(0,0,0),bevel=.1)]
    cols=['#17A9D8','#FFB01E','#F0304E','#2FBF6A','#F6FAFF']; import random; R=random.Random(4)
    for i in range(3):
        for j in(-1,1):
            x,y=-.82+i*.82,j*.44; g+=[sph(.36,d,(x,y,.32),(1,1,.18)),tor(.37,.03,M('#F2C661',.2,.9),(x,y,.36))]
            for k in range(3+(i+j)%2): g.append(sph(.125,M(cols[(i*2+j+k)%5],.05,0,1),(x+math.cos(k*2.2+i)*.16,y+math.sin(k*2.2+i)*.16,.47),(1.1,1,.72)))
    for s in(-1,1):
        g+=[sph(.32,d,(s*1.72,0,.32),(1,1.9,.18)),tor(.32,.03,M('#F2C661',.2,.9),(s*1.72,0,.36),(0,0,0),(1,1.9,1))]
        for k in range(6): g.append(sph(.125,M(cols[(k+s)%5],.05,0,1),(s*1.72+(k%2-.5)*.24,-.36+.15*k,.48),(1.1,1,.72)))
    grp(g,(0,0,.2),(34,0,-10))
    for k,(x,z,r) in enumerate(((-1.35,1.75,.2),(-.6,2.25,.23),(.25,2.42,.25),(1.05,2.1,.22))): sph(r,M(cols[k],.04,0,1),(x,-.5,z),(1.1,1,.78),(10,k*20,0))
@art(rim='#FFB3B8')
def domino():
    def tile(a,b,loc,rot,s=1,c='#FFF4DE',p='#1C1433'):
        o=[box((1.1,.34,2.1),M(c,.2),(0,0,0),bevel=.12),box((1.1,.12,2.1),M('#7A1C2E',.2),(0,.16,0),bevel=.05),box((.84,.04,.05),M('#E2B04A',.2,.9),(0,-.175,0),bevel=.01),sph(.075,M('#FFD35C',.15,1),(0,-.18,0),(1,.5,1))]
        for n,z0 in((a,.52),(b,-.52)):
            q=([(0,0)] if n%2 else [])+([(-.28,.28),(.28,-.28)] if n>1 else [])+([(.28,.28),(-.28,-.28)] if n>3 else [])+([(-.28,0),(.28,0)] if n>5 else [])
            o+=[sph(.11,M(p,.2),(x,-.165,z0+z),(1,.35,1)) for x,z in q]
        return grp(o,loc,rot,s)
    tile(6,6,(-.62,-.35,1.15),(-4,-13,8),1.12,p='#D3222E'); tile(5,3,(.95,.2,1.05),(-4,17,-10),.98,p='#1C5BD8'); tile(4,2,(.25,-1.1,-.1),(-66,0,24),.74)
def pcard(rank,suit,loc,rot,s=1,paper='#FFFDF6',extra=None):
    """A real playing card: rounded, gold edged, with a thick sign."""
    c=M({'h':'#E01F3D','d':'#E01F3D','s':'#1B1B2A','c':'#1B1B2A'}[suit],.18)
    o=[extr(rrect(1.62,2.3,.2),.09,M(paper,.28),bevel=.03),extr(rrect(1.46,2.14,.15),.092,M('#D9A93C',.2,.9),bevel=.01),extr(rrect(1.42,2.10,.14),.098,M(paper,.28),bevel=.01)]
    def sign(k,x,z,flip=0):
        if suit=='h': puffy2=puffy(heart(.62*k),.09*k,c,(0,0,0))
        elif suit=='s': puffy2=grp([puffy(spade(.62*k),.09*k,c,(0,0,.05*k)),extr([(-.03*k,0),(.03*k,0),(.13*k,-.3*k),(-.13*k,-.3*k)],.09,c,(0,0,-.12*k),bevel=.02)],(0,0,0),(0,0,0))
        elif suit=='d': puffy2=extr([(0,.5*k),(.35*k,0),(0,-.5*k),(-.35*k,0)],.12,c,(0,0,0),bevel=.04)
        else: puffy2=grp([sph(.2*k,c,(0,0,.2*k),(1,.4,1)),sph(.2*k,c,(-.19*k,0,-.08*k),(1,.4,1)),sph(.2*k,c,(.19*k,0,-.08*k),(1,.4,1))],(0,0,0),(0,0,0))
        return grp([puffy2],(x,-.07,z),(0,flip,0))
    if extra is None: o.append(sign(1.25,0,-.02))
    else: o+=extra
    for f,x,z in((0,-.52,.82),(180,.52,-.82)): o.append(grp([text(rank,'Baloo2_800ExtraBold',.44,.1,c,(0,0,0))],(x,-.02,z),(0,f,0)))
    return grp(o,loc,rot,s)
@art(rim='#FFC46B',yaw=-8,pitch=4)
def king():
    pcard('K','h',(-.98,.42,.92),(-4,-22,6),.98); pcard('K','s',(1.0,.42,.92),(-4,22,-6),.98)
    pcard('K','h',(0,-.05,.98),(-6,0,0),1.12,extra=[puffy(heart(1.0),.26,M('#E01F3D',.12),(0,-.1,-.26))])
    crown((0,-.34,1.62),.86,(-8,7,0))
    for x,z,r in((-1.75,2.45,.2),(1.8,2.35,.24),(1.95,-.35,.17),(-1.95,-.2,.19)): extr(soft(star(r*1.4)),.14,M('#FFD35C',.15,.8),(x,-.3,z),bevel=.05)
@art(rim='#7CC8FF',yaw=-8)
def rummy51():
    for i,(r,x,z,a) in enumerate((('5',-1.15,.98,-24),('6',-.4,1.26,-8),('7',.4,1.26,8),('8',1.15,.98,24))): pcard(r,'d' if i%2 else 'd',(x,.3-i*.13,z),(-4,a,0),.92)
    g=GOLD()
    grp([text('51','Baloo2_800ExtraBold',2.6,.5,g,(0,0,0))],(0,-1.05,-.2),(-10,-5,0))
    grp([text('51','Baloo2_800ExtraBold',2.6,.34,M('#15346E',.2),(0,0,0))],(.1,-.78,-.3),(-10,-5,0))
@art(rim='#FF7A8A',yaw=-8,pitch=4)
def bluff():
    pcard('3','c',(-.95,.42,.95),(-4,-24,8),1.0); pcard('A','s',(.98,.42,.95),(-4,22,-8),1.0)
    v=M('#C3162F',.16); k=M('#12060C',.3)
    n=[(-1.75,.62),(-1.2,.78),(-.6,.55),(0,.36),(.6,.55),(1.2,.78),(1.75,.62),(1.62,.02),(1.2,-.5),(.66,-.56),(.3,-.22),(0,-.06),(-.3,-.22),(-.66,-.56),(-1.2,-.5),(-1.62,.02)]
    o=[extr(soft(n,3),.3,M('#FFC94A',.16,.9),(0,.03,0),bevel=.1,scale=1.06),extr(soft(n,3),.34,v,(0,-.05,0),bevel=.13)]
    for s in(-1,1):
        eye=[(-.5,-.06),(-.24,.32),(.2,.4),(.56,.2),(.26,-.26),(-.2,-.3)]
        o+=[extr(soft([(s*x,z) for x,z in eye],3),.1,M('#FFC94A',.16,.9),(s*.74,-.3,.1),(90,-s*9,0),bevel=.03,scale=1.18),extr(soft([(s*x,z) for x,z in eye],3),.12,k,(s*.74,-.33,.1),(90,-s*9,0),bevel=.02)]
        o+=[sph(.13,M('#FFFFFF',.05,emit=1),(s*.74+.06,-.4,.06),(1,.35,1)),sph(.062,M('#12060C',.05),(s*.74+.1,-.46,.06),(1,.35,1))]
    o.append(sph(.17,M('#39E6A2',.06),(0,-.33,.36),(1,.6,1.25)))
    grp(o,(0,-.62,.35),(-6,-6,0),1.02)
    for i,(x,z,a) in enumerate(((1.0,1.62,-22),(1.36,1.5,-40),(1.6,1.2,-58))): extr(soft([(-.12,-.5),(-.2,.1),(-.1,.62),(0,.78),(.1,.62),(.2,.1),(.12,-.5)],3),.1,M(['#FF4F6A','#FFC94A','#FF4F6A'][i],.3),(x,-.5+i*.08,z),(90,-a,0),bevel=.04,scale=1.7)
@art(rim='#FFD35C',yaw=-10,pitch=6)
def dodgeball():
    # a ball tearing through a ring of light, its tail in both team colours, sparks around it
    b=[sph(1.0,M('#FF4A1C',.16,0,1))]
    for z in(-.5,.5): r=math.sqrt(1-z*z); b.append(tor(r+.005,.055,M('#FFF1D6',.2),(0,0,z)))
    b+=[puffy(soft(star(.62)),.12,M('#FFF1D6',.2),(0,0,.97),(0,0,0))]
    grp(b,(.62,-.35,1.72),(62,0,28),1.5)
    def tail(col,y,w,l,dz,e): puffy(soft([(.35,w),(-.6,w*.86),(-l*.62,w*.5),(-l,0),(-l*.62,-w*.5),(-.6,-w*.86),(.35,-w)],3),.3,M(col,.2,0,1,emit=e),(.35,y,1.5+dz),(90,-42,0),1.18)
    tail(BLUE,.45,.92,3.6,.16,.25); tail(RED,.35,.78,3.2,-.16,.25); tail('#FFC01A',.12,.6,2.9,.02,.7); tail('#FFF6D0',-.12,.3,2.2,.04,1.2)
    tor(1.84,.12,M('#FFD93A',.15,0,1,emit=.9),(.72,.1,1.75),(74,18,0)); tor(2.16,.05,M(W,.15,0,1,emit=.8),(.74,.2,1.77),(74,18,0))
    for a,r,s in((8,2.3,.24),(44,2.35,.2),(80,2.3,.24),(-28,2.35,.2),(118,2.35,.18)):
        extr([(-.09*s/.2,0),(0,.55*s/.2),(.09*s/.2,0),(0,-.2*s/.2)],.12,M(YEL,.12,0,1,emit=.5),(.72+r*math.cos(math.radians(a)),-.1,1.75+r*.95*math.sin(math.radians(a))),(90,90-a,0),bevel=.03)
@art(rim='#FF9A3C',yaw=-12,pitch=9)
def copsrobbers():
    # a sack with a thief's mask, full of gold; the police cap already sits on it, coins jump out
    j=M('#D9A55E',.62); d=M('#8A5A2E',.6); g=GOLD()
    slathe([(0,-1.35),(1.0,-1.32),(1.5,-.98),(1.66,-.3),(1.5,.42),(1.05,.98),(.66,1.24),(.6,1.36)],j,scale=1)
    slathe([(.6,1.34),(.8,1.5),(1.02,1.72),(1.0,1.8),(.86,1.72),(.62,1.5),(0,1.42)],j)
    for z,r in((1.27,.66),(1.4,.64)): tor(r,.075,d,(0,0,z))
    m=[(-1.42,.12),(-1.0,.4),(-.5,.42),(0,.24),(.5,.42),(1.0,.4),(1.42,.12),(1.1,-.38),(.55,-.46),(.16,-.12),(0,-.06),(-.16,-.12),(-.55,-.46),(-1.1,-.38)]
    k=M('#15131F',.3); parts=[extr(soft(m,3),.42,k,(0,0,0),bevel=.12)]
    for s in(-1,1): parts+=[sph(.33,M('#FFFFFF',.06),(s*.62,-.2,0),(1,.42,.86)),sph(.16,M('#17131F',.05),(s*.62+.09,-.33,.02),(1,.4,1)),sph(.05,M('#FFFFFF',.05,emit=1),(s*.62+.15,-.41,.09),(1,.4,1))]
    grp(parts,(0,-1.52,.2),(4,0,0),1.0)
    tube([(.05+.5*math.sin(a),-1.60-.07*math.cos(a),-.42-.34*math.cos(a)) for a in [(-1.25+2.6*i/16) for i in range(17)]],.055,k)
    # the cap
    n=M('#1D3E9E',.34); b=M('#101426',.22)
    cap=[slathe([(.92,0),(.95,.05),(.95,.34),(1.0,.42),(1.42,.72),(1.46,.84),(1.3,.95),(.7,1.02),(0,1.04)],n),lathe([(.965,.04),(.985,.08),(.985,.3),(.965,.34)],b)]
    v=[(-.92,.1),(-.72,-.34),(-.36,-.62),(0,-.7),(.36,-.62),(.72,-.34),(.92,.1),(.5,-.12),(0,-.2),(-.5,-.12)]
    cap+=[extr(soft(v,3),.09,b,(0,-.66,.0),(14,0,0),bevel=.03),extr(star(.42,.58,6),.2,g,(0,-1.46,.7),(66,0,0),bevel=.04),sph(.14,M('#3D86FF',.08),(0,-1.58,.75),(1,.6,1))]
    grp(cap,(.34,-.12,1.62),(-10,16,-8),1.06)
    coin=lambda x,y,z,r,s: grp([cyl(.36,.1,g,bevel=.03),tor(.3,.03,g,(0,0,.055)),extr(star(.17),.05,M('#FFF1B0',.12,1),(0,0,.06),(0,0,0),bevel=.01)],(x,y,z),r,s)
    for q in((-1.35,-.5,1.55,(62,24,0),1.0),(-1.85,-.3,.95,(80,-34,0),.86),(-.85,-.6,2.15,(50,-12,0),.8),(1.95,-.4,.7,(70,36,0),.95),(1.75,-.9,-1.12,(22,10,0),1.05),(-1.7,-.95,-1.16,(16,-12,0),1.05),(-1.1,-1.35,-1.3,(8,8,0),.92),(1.15,-1.45,-1.3,(8,-8,0),.92)): coin(*q)
@art(rim='#8FD0FF',yaw=-10,pitch=7)
def balloons():
    # three balloons carry a small isle with a tree; one has a star, a dart flies in, small clouds below
    prof=[(0,1.12),(.42,1.05),(.8,.8),(1.0,.36),(1.0,-.05),(.86,-.5),(.58,-.92),(.26,-1.22),(.08,-1.36),(.07,-1.42),(.17,-1.55),(.1,-1.56),(0,-1.5)]
    knots=[]
    def bal(c,loc,rot,s,mark=None):
        o=[slathe(prof[::-1],M(c,.07,0,1))]
        if mark: o.append(puffy(soft(star(.5)),.1,M('#FFF6D8',.15),(0,-.98,.28),(83,0,0)))
        o.append(tube([(-.66,-.52,.56),(-.5,-.58,.78),(-.26,-.62,.92)],.06,M('#FFFFFF',.1,emit=.5)))
        grp(o,loc,rot,s)
    bal('#7A3EF0',(-1.12,.25,2.05),(0,-20,0),.98); bal('#FF4B6E',(1.18,.2,2.0),(0,21,0),.94); bal('#FFC21A',(.04,-.45,2.52),(4,2,0),1.14,True)
    r=M('#FFF1D8',.5)
    for a in((-.62,.2,.64),(.68,.16,.66),(.0,-.38,.76)): tube([a,(a[0]*.5,a[1],.3),(0,-.05,-.12)],.026,r)
    # the isle
    slathe([(0,-1.75),(.22,-1.62),(.5,-1.28),(.86,-.98),(1.22,-.62),(1.34,-.4),(1.2,-.3),(0,-.28)],M('#8C6A55',.75))
    slathe([(0,-.5),(1.28,-.52),(1.52,-.42),(1.56,-.26),(1.4,-.12),(.9,-.04),(0,.0)],M('#4CC63A',.55))
    for k in range(9): t=k*math.tau/9+.2; sph(.24,M('#3FB232',.6),(1.34*math.cos(t),1.34*math.sin(t),-.42),(1,1,1.25))
    tube([(-.82,-.1,-.1),(-.78,-.12,.2),(-.86,-.1,.42)],.09,M('#8A5230',.7))
    for x,z,q in((-.9,.62,.32),(-1.12,.46,.22),(-.64,.5,.24)): sph(q,M('#2FAA3F',.6),(x,-.12,z))
    for x,y,c in((.62,-1.0,'#FF6FA8'),(.95,-.72,'#FFFFFF'),(-.3,-1.12,'#FFD23F')): sph(.09,M(c,.4),(x,y,-.02)); sph(.045,M('#FFB300',.4),(x,y-.06,.04))
    # the dart
    d=[cyl(.075,.8,M('#F4F7FF',.2),(0,0,0),bevel=.02),lathe([(.12,0),(.11,.12),(.0001,.5)],M('#FF4B3E',.15),(0,0,.4))]+[extr([(0,0),(.26,-.2),(.26,-.5),(0,-.34)],.05,M('#2F7DE0',.25),(0,0,-.2),(90,0,a),bevel=.015) for a in(0,120,240)]
    grp(d,(1.72,-1.0,.62),(0,-48,0),1.05)
    for x,y,z,q in((-1.5,-.3,-1.35,.42),(-1.08,-.5,-1.45,.34),(-1.88,-.3,-1.42,.28),(1.45,-.2,-1.5,.4),(1.05,-.4,-1.6,.28),(1.82,-.3,-1.58,.26)): sph(q,M('#FFFFFF',.8,emit=.12),(x,y,z),(1.15,.9,.8))
