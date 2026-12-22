import sys
from models import *
from models import A as _A
A={}
def art(**kw):
    def d(f): A[f.__name__]=(f,kw); return f
    return d
# ---- maskot: Limo. Limon gövde, tepesinde yaprak, mor kulaklık
PROF=smoothp([(0,0),(.55,.03),(.95,.3),(1.12,.85),(1.06,1.4),(.8,1.86),(.42,2.1),(.0,2.2)],10)
def rad(z):
    for (r0,z0),(r1,z1) in zip(PROF,PROF[1:]):
        if z0<=z<=z1 and z1>z0: return r0+(r1-r0)*(z-z0)/(z1-z0)
    return 0
def on(x,z,off=0):
    r=max(rad(z),.01); a=x/max(r,.2); n=Vector((math.sin(a),-math.cos(a),(rad(z-.03)-rad(z+.03))/.06*-1*-1)); n.normalize()
    return Vector((r*math.sin(a),-r*math.cos(a),z))+n*off
def dec(pts,c,h,mat,off=.0,rings=8):
    n=len(pts); v=[tuple(on(c[0],c[1],h+off))]; f=[]
    for k in range(1,rings+1):
        t=math.sin(math.pi/2*k/rings); hh=h*math.sqrt(max(0,1-t*t))+off
        for p in pts: v.append(tuple(on(c[0]+p[0]*t,c[1]+p[1]*t,hh-(.03 if k==rings else 0))))
    for i in range(n):
        f.append((0,1+i,1+(i+1)%n))
        for k in range(rings-1): a=1+k*n; f.append((a+i,a+n+i,a+n+(i+1)%n,a+(i+1)%n))
    return fin(mesh('d',v,f),mat)
def line(pts,r,mat): return tube([tuple(on(x,z,.012)) for x,z in smoothp(pts,10)],r,mat)
def ell(a,b,n=40): return [(a*math.cos(2*math.pi*i/n),b*math.sin(2*math.pi*i/n)) for i in range(n)]
K='#241540'
def limb(a,b,c,r0,r1,mat):
    p=smoothp([a,b,c],10); n=len(p); return tube(p,1,mat,radii=[r0+(r1-r0)*i/(n-1) for i in range(n)])
def limo(face='happy',arms='wave',props=(),loc=(0,0,0),rot=(0,0,0),s=1,phones=True):
    B=M(LIME,.24,0,.6); D=M('#9ED60F',.26); k=M(K,.05,0,1); w=M('#FFFFFF',.08); wh=M('#FFFFFF',.1,emit=.8); o=[lathe([(max(r,.0001),z) for r,z in PROF],B,n=96)]
    o.append(dec(ell(.62,.42),(0,.52),.05,M('#E9FF8F',.3),off=-.01))
    # yaprak + sap
    o.append(tube(smoothp([(0,0,2.12),(.02,0,2.3),(.1,0,2.42)]),.07,M('#5B8A12')))
    leaf=smoothp([(0,0),(.3,.26),(.7,.3),(1.02,.05),(.72,-.16),(.32,-.16),(0,0)],8)[:-1]
    o.append(puffy(leaf,.1,M('#35C759',.22),(.08,0,2.38),(78,-24,-10),1,c=(.5,.06)))
    if phones:
        P=M(PUR,.2); o.append(tube([(1.1*math.cos(t)*1.0,0.02,1.22+1.02*math.sin(t)) for t in [math.pi*i/40 for i in range(41)]],.085,P))
        for q in(-1,1): o.append(cyl(.36,.24,P,(q*1.13,0,1.2),(0,90,0),bevel=.09)); o.append(cyl(.24,.1,M(CYAN),(q*1.25,0,1.2),(0,90,0),bevel=.04)); o.append(cyl(.32,.16,M('#3B1C8C',.5),(q*1.02,0,1.2),(0,90,0),bevel=.07))
    ez=1.3; ex=.37
    def eye(q,a=.185,b=.25,dz=0): o.append(dec(ell(a,b),(q*ex,ez+dz),.07,k)); o.append(dec(ell(a*.36,b*.32),(q*ex-.05,ez+dz+.09),.03,wh,off=.07)); o.append(dec(ell(a*.18,b*.16),(q*ex+.06,ez+dz-.1),.02,wh,off=.065))
    def mouth(a,b,z,tong=True):
        P=[(a*math.cos(math.radians(t)),b*math.sin(math.radians(t))) for t in range(180,361,9)]+[(a*x,.05*b*(1-x*x)*-1) for x in (.6,.2,-.2,-.6)]
        P=[(x,y+b*.45) for x,y in P]; o.append(dec(P,(0,z),.03,M('#5A0F3C',.3)))
        if tong: o.append(dec([(x*.55,y*.36) for x,y in ell(a,b)],(0,z-b*.24),.035,M('#FF5C8A',.3),off=.02))
    def cheeks(): 
        for q in(-1,1): o.append(dec(ell(.15,.095),(q*.72,1.03),.025,M('#FF8FB0',.4)))
    if face=='happy': eye(-1);eye(1);mouth(.27,.3,.95);cheeks()
    if face=='wink':
        eye(-1); o.append(line([(.2,1.27),(.37,1.38),(.55,1.27)],.045,k)); mouth(.25,.26,.95); cheeks()
    if face=='laugh':
        for q in(-1,1): o.append(line([(q*.2,1.24),(q*.37,1.42),(q*.55,1.24)],.05,k)); o.append(dec([(x*.09,y*.15) for x,y in heart(2)] if 0 else ell(.085,.13),(q*.72,1.12),.07,M('#48C8FF',.05)))
        mouth(.38,.42,.93)
    if face=='cry':
        for q in(-1,1): eye(q,.17,.21,.02); o.append(line([(q*.2,1.66),(q*.5,1.56)],.04,k)); o.append(dec(smoothp([(-.1,.12),(-.13,-.45),(0,-.55),(.13,-.45),(.1,.12),(-.1,.12)],6)[:-1],(q*.42,.98),.05,M('#48C8FF',.05)))
        o.append(line([(-.2,.78),(0,.9),(.2,.78)],.045,k))
    if face=='love':
        for q in(-1,1): o.append(dec(heart(.33,48),(q*.41,1.34),.1,M('#FF2E63',.12)))
        mouth(.27,.3,.93); cheeks()
    if face=='angry':
        for q in(-1,1): eye(q,.16,.19,-.03); o.append(line([(q*.14,1.5),(q*.34,1.56),(q*.6,1.7)],.06,k))
        o.append(line([(-.24,.86),(-.1,.95),(.1,.95),(.24,.86)],.05,k)); 
        for q in(-1,1): o.append(dec(ell(.19,.12),(q*.7,1.03),.025,M('#FF5A4A',.4)))
    if face=='cool':
        g=M('#17102E',.04,0,1)
        for q in(-1,1): o.append(dec([(x,y) for x,y in rrect(.62,.4,.14)],(q*.37,1.34),.1,g,off=.05)); o.append(dec([(x,y) for x,y in [(-.08,.1),(.02,.1),(-.08,-.08),(-.18,-.08)]],(q*.37-.02,1.37),.01,wh,off=.15))
        o.append(line([(-.12,1.46),(.12,1.46)],.05,g)); o.append(line([(-.2,.95),(.05,.88),(.28,1.0)],.045,k)); cheeks()
    if face=='shock': eye(-1,.2,.28,.03);eye(1,.2,.28,.03); o.append(dec(ell(.14,.2),(0,.84),.03,M('#5A0F3C',.3))); [o.append(line([(q*.24,1.76),(q*.5,1.76)],.04,k)) for q in(-1,1)]
    if face=='sleep':
        for q in(-1,1): o.append(line([(q*.2,1.32),(q*.37,1.22),(q*.55,1.32)],.045,k))
        o.append(dec(ell(.09,.11),(0,.93),.03,M('#5A0F3C',.3))); cheeks()
    if arms=='wave': o+= [limb((.98,0,1.0),(1.45,-.12,1.25),(1.62,-.18,1.85),.15,.2,B),limb((-.98,0,.95),(-1.35,-.12,.7),(-1.32,-.35,.38),.15,.2,B)]
    if arms=='up': o+= [limb((q*.98,0,1.0),(q*1.45,-.1,1.3),(q*1.5,-.12,1.95),.15,.2,B) for q in(-1,1)]
    if arms=='down': o+= [limb((q*.98,0,.95),(q*1.32,-.1,.7),(q*1.3,-.3,.36),.15,.2,B) for q in(-1,1)]
    if arms=='front': o+= [limb((q*.98,0,.85),(q*1.2,-.75,.55),(q*.58,-1.36,.42),.15,.2,B) for q in(-1,1)]
    if arms=='cheek': o+= [limb((q*.98,0,.85),(q*1.2,-.6,.75),(q*.78,-.98,.98),.15,.18,B) for q in(-1,1)]
    for q in(-1,1): o.append(sph(.3,D,(q*.45,-.15,.0),(1,1.25,.62)))
    o+=list(props); return grp(o,loc,rot,s)
for n,(fc,ar) in dict(r_laugh=('laugh','cheek'),r_cry=('cry','down'),r_love=('love','cheek'),r_cool=('cool','down'),r_angry=('angry','down'),r_shock=('shock','cheek')).items():
    def mk(fc=fc,ar=ar):
        def f(): limo(fc,ar)
        return f
    A[n]=(mk(),dict(yaw=-6,pitch=6,fixed=None,res=360))
@art(yaw=-10,pitch=8,res=760)
def limo_wave(): limo('happy','wave')
@art(yaw=-8,pitch=6,res=760)
def limo_win():
    limo('laugh','up',[crown((0,0,2.05),.62,(-6,0,0))])
    for s in(-1,1): coin1((s*1.75,-.2,2.45),(80,0,s*18),.36)
@art(yaw=-8,pitch=10,res=760)
def limo_dice(): limo('wink','front',[die(.78,M(W,.2),M(RED),(0,-1.42,.42),(10,8,24))])
@art(yaw=-10,pitch=8,res=640)
def limo_sleep(): limo('sleep','down')
@art(yaw=-10,pitch=8,res=760)
def limo_gift():
    g=[box((1.0,1.0,.75),M(PUR),(0,-1.5,.27),bevel=.09),box((1.1,1.1,.26),M('#9A66FF'),(0,-1.5,.7),bevel=.08),box((.22,1.13,.8),M(PINK),(0,-1.5,.29),bevel=.03),box((.24,1.14,.3),M(PINK),(0,-1.5,.7),bevel=.03)]+[tor(.2,.08,M(PINK),(q*.24,-1.5,.97),(90,q*-28,0),(1.1,.75,1)) for q in(-1,1)]
    limo('happy','front',[grp(g,(0,-.25,.1),scale=.82)])
# ---- profil çerçeveleri: iç yarıçap 1, görüntü yarısı 1.62
FX=dict(yaw=0,pitch=0,fixed=1.62,res=460,fov=10)
def around(n,fn,r,a0=0): 
    for i in range(n): a=a0+360*i/n; fn(i,a,(r*math.cos(math.radians(a)),0,r*math.sin(math.radians(a))))
@art(rim='#FFB05A',**FX)
def fr_flame():
    tor(1.1,.1,M('#FF5A1F',.2),rot=(90,0,0)); tor(1.1,.04,M(YEL,emit=1),(0,-.09,0),(90,0,0))
    around(10,lambda i,a,p: flame(.27+.1*(i%2),p,(0,90-a+14,0),(RED,ORG,YEL)),1.27,97)
@art(rim='#FF6BC1',**FX)
def fr_flower():
    tor(1.1,.075,M('#35C759',.25),rot=(90,0,0)); C=(PINK,'#FF9AC9',W,YEL,PUR)
    def fl(i,a,p):
        s=.2 if i%2 else .27; c=M(C[i%5]); g=[sph(s*.5,c,(s*.6*math.cos(t),0,s*.6*math.sin(t)),(1,.5,1)) for t in [2*math.pi*k/5 for k in range(5)]]; g.append(sph(s*.33,M(YEL if C[i%5]!=YEL else ORG),(0,-s*.25,0),(1,.6,1))); grp(g,(p[0],-.12,p[2]),(0,i*23,0))
    around(14,fl,1.17,77)
    around(7,lambda i,a,p: puffy(ell(.17,.075),.04,M('#2FD873'),p,(90,-a+30,0)),1.36,90)
@art(rim='#7FE3FF',**FX)
def fr_ice():
    m=M('#8FE6FF',.05); m2=M('#D9F7FF',.05); tor(1.1,.085,m2,rot=(90,0,0))
    around(18,lambda i,a,p: lathe([(.0001,-.1),(.085,0),(.075,.16+.12*(i%3)),(.0001,.3+.16*(i%3))],m if i%2 else m2,p,(0,90-a,0),1.1,6),1.13,90)
@art(rim='#FFF08A',**FX)
def fr_gold():
    g=GOLD(); tor(1.1,.1,g,rot=(90,0,0)); tor(1.02,.03,M(PUR,emit=.4),(0,-.08,0),(90,0,0)); crown((0,-.05,1.14),.36,(-8,0,0))
    for s in(-1,1):
        for k,(l,a) in enumerate(((.62,38),(.55,16),(.46,-6),(.36,-28))): puffy(ell(l*.5,.12),.06,g,(s*(1.2+l*.33*math.cos(math.radians(a))),-.06-.03*k,-.1+k*-.13+.35*math.sin(math.radians(a))+.12),(90,-s*a if s>0 else a,0))
    extr([(0,.17),(.15,.05),(0,-.17),(-.15,.05)],.16,M(CYAN,.05),(0,-.14,-1.12),bevel=.05)
@art(rim='#C9F227',**FX)
def fr_limo():
    tor(1.1,.1,M(LIME,.2),rot=(90,0,0)); tor(1.1,.035,M(W,emit=.8),(0,-.09,0),(90,0,0))
    leaf=smoothp([(0,0),(.3,.26),(.7,.3),(1.02,.05),(.72,-.16),(.32,-.16),(0,0)],8)[:-1]
    puffy(leaf,.1,M('#35C759',.22),(.0,-.05,1.16),(90,-32,0),.52,c=(.5,.06)); puffy(leaf,.1,M('#6BE37A',.22),(-.02,-.05,1.16),(90,-148,0),.4,c=(.5,.06))
    for a in(215,235,305,325): p=(1.12*math.cos(math.radians(a)),-.1,1.12*math.sin(math.radians(a))); sph(.1,M(YEL if a in(215,325) else PINK),p)
    extr(soft(star(.24)),.16,M(YEL),(0,-.12,-1.12),bevel=.05)
@art(rim='#22D3EE',**FX)
def fr_neon():
    tor(1.1,.07,M('#2A1468',.3),rot=(90,0,0)); tor(1.16,.035,M(CYAN,emit=3),(0,-.07,0),(90,0,0)); tor(1.04,.03,M(PINK,emit=3),(0,-.07,0),(90,0,0))
    tor(1.27,.022,M(PUR,emit=2),(0,-.05,0),(90,0,0))
    around(12,lambda i,a,p: sph(.1 if i%3 else .17,M((CYAN,PINK,YEL)[i%3] if i%3 else YEL,emit=1.2),(p[0],-.14,p[2])),1.27,90)
@art(rim='#FF6BC1',**FX)
def fr_champion():
    g=GOLD(); tor(1.1,.1,M(PINK,.12),rot=(90,0,0)); tor(1.1,.035,g,(0,-.09,0),(90,0,0))
    for s in(-1,1):
        for k in range(7):
            a=-68+k*20; r=1.27; p=(s*r*math.cos(math.radians(a)),-.08,r*math.sin(math.radians(a))); puffy(ell(.2,.085),.05,g,p,(90,-(a+58) if s>0 else a+58+180,0))
    extr(soft(star(.34)),.18,M(YEL),(0,-.14,1.16),bevel=.05); extr(soft(star(.18)),.14,M(W),(0,-.24,1.16),bevel=.04)
    sph(.12,M(PINK,.05),(0,-.12,-1.12))
@art(yaw=-12,pitch=8,res=520)
def star_i(): puffy(soft(star(1.25,.52)),.5,M(YEL,.12)); [puffy(soft(star(r,.5)),.12,M(c),p) for r,c,p in((.26,PINK,(-1.15,-.3,.85)),(.2,CYAN,(1.2,-.3,.7)),(.18,W,(.95,-.4,-.95)))]
