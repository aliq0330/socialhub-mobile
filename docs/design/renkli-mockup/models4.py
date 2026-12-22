# Pictures for empty screens (part 5): one friendly object per kind of "nothing here yet".
import mathutils
from models import *
from models2 import *
def rbox(w,h,r=.3,n=8):
    o=[]
    for cx,cy,a0 in((w/2-r,h/2-r,0),(-w/2+r,h/2-r,90),(-w/2+r,-h/2+r,180),(w/2-r,-h/2+r,270)):
        o+=[(cx+r*math.cos(math.radians(a0+90*i/n)),cy+r*math.sin(math.radians(a0+90*i/n))) for i in range(n+1)]
    return o
@art(yaw=-14,pitch=8,res=440)
def e_talk():
    extr(rbox(2.1,1.35,.5),.5,M(PUR,.14),(-.3,.25,.45),bevel=.16); extr([(-1.05,-.1),(-.35,-.1),(-1.1,-.75)],.4,M(PUR,.14),(0,.25,.0),bevel=.1)
    [sph(.15,M(W,.1),(x,-.1,.48)) for x in(-.85,-.3,.25)]
    extr(rbox(1.5,1.0,.42),.45,M(LIME,.14),(.62,-.45,-.55),bevel=.14); extr([(.9,-.9),(1.3,-.9),(1.35,-1.4)],.35,M(LIME,.14),(0,-.45,0),bevel=.08)
    [sph(.12,M(W,.1),(x,-.72,-.52)) for x in(.25,.62,.99)]
@art(yaw=-10,pitch=6,res=440)
def e_people():
    for x,y,z,s,c,h in((-.72,.35,.1,.9,CYAN,ORG),(.72,.35,.1,.9,ORG,YEL),(0,-.35,-.12,1.15,PUR,PINK)):
        sph(.52*s,M(h,.14),(x,y,z+.72*s)); o=sph(.86*s,M(c,.14),(x,y,z-.52*s)); o.scale=(1,.8,.78)
@art(yaw=-8,pitch=6,res=440)
def e_search():
    tor(.85,.17,M(PUR,.12),(-.25,0,.35),(90,0,0)); cyl(.8,.08,M('#BFF3FF',.05),(-.25,.04,.35),(90,0,0)); tube([(.4,0,-.3),(1.15,0,-1.05)],.2,M(YEL,.12)); tube([(.36,0,-.26),(.56,0,-.46)],.13,GOLD())
    extr(soft(star(.42,.5)),.16,M(PINK,.12),(-.3,-.1,.32),bevel=.05)
@art(yaw=-14,pitch=10,res=440)
def e_globe():
    sph(1.05,M('#2FA8FF',.12)); 
    for a,b,w,h in((-25,28,.5,.34),(-8,-22,.3,.44),(48,20,.36,.42),(-62,-14,.3,.3),(40,-42,.32,.2)):
        n=mathutils.Vector((math.cos(math.radians(b))*math.sin(math.radians(a)),-math.cos(math.radians(b))*math.cos(math.radians(a)),math.sin(math.radians(b))))
        o=sph(1,M('#39D67A',.2),tuple(n*.98)); o.scale=(w,h,.12); o.rotation_euler=n.to_track_quat('Z','Y').to_euler()
    tor(1.5,.07,M(YEL,.12),rot=(72,14,0)); sph(.2,M(PINK,.1),(1.42,-.35,.38))
@art(yaw=-14,pitch=6,res=440)
def e_shield():
    P=[(0,1.25),(.55,1.02),(1.05,.95),(1.0,.05),(.62,-.75),(0,-1.25),(-.62,-.75),(-1.0,.05),(-1.05,.95),(-.55,1.02)]
    extr(soft(P),.36,M(PUR,.12),bevel=.12); extr(soft([(x*.74,y*.74) for x,y in P]),.22,M(CYAN,.12),(0,-.2,0),bevel=.08); tube([(-.36,-.42,.0),(-.08,-.42,-.3),(.42,-.42,.36)],.11,M(W,.1))
@art(yaw=-10,pitch=6,res=440)
def e_bell():
    lathe([(0,.95),(.3,.9),(.55,.6),(.66,.1),(.78,-.4),(1.02,-.7),(1.0,-.84),(0,-.84)],M(YEL,.12)); sph(.24,M(ORG,.12),(0,0,-.95)); tor(.2,.07,M(ORG,.12),(0,0,1.08),(90,0,0)); sph(.3,M(RED,.1),(.72,-.45,.72))
@art(yaw=-12,pitch=6,res=440)
def e_photo():
    extr(rbox(1.9,1.6,.28),.2,M(PINK,.14),(-.2,.3,.2),(90,-10,0),bevel=.08); extr(rbox(2.1,1.75,.28),.22,M(W,.14),(.1,0,-.1),(90,6,0),bevel=.08); extr(rbox(1.75,1.35,.18),.1,M('#7CD8FF',.2),(.1,-.13,-.06),(90,6,0),bevel=.03)
    sph(.22,M(YEL,.12),(-.35,-.22,.3)); extr([(-.7,-.62),(.05,.12),(.45,-.62)],.12,M('#39D67A',.2),(.1,-.22,-.04),(90,6,0),bevel=.04); extr([(-.1,-.62),(.4,-.1),(.8,-.62)],.12,M(LIME,.2),(.1,-.3,-.04),(90,6,0),bevel=.04)
@art(yaw=-12,pitch=8,res=440)
def e_key():
    extr(rbox(1.7,1.4,.3),.6,M(PUR,.12),(0,0,-.35),bevel=.12); tor(.55,.15,GOLD(),(0,0,.4),(90,0,0)); cyl(.2,.1,M(YEL,.1),(0,-.42,-.25),(90,0,0)); extr([(-.07,0),(.07,0),(.12,-.42),(-.12,-.42)],.1,M(YEL,.1),(0,-.42,-.3),bevel=.02)
# Limo, the two chat reactions the mockup did not have (clapping and thumbs up); the other faces are in models2.py.
def _L(): return M(LIME,.24,0,.6)
@art(yaw=-6,pitch=6,res=360)
def r_clap():
    g=M(YEL,.14); o=[limb((q*.98,0,.85),(q*1.2,-.85,.45),(q*.45,-1.3,.45),.15,.19,_L()) for q in(-1,1)]
    for q in(-1,1):
        o.append(sph(.36,g,(q*.2,-1.5,.55),(.62,.8,1.05)))
        o+=[tube([(q*(.17+.05*k),-1.62+.16*k,.7),(q*(.1+.08*k),-1.62+.16*k,1.12-.05*k)],.1,g) for k in range(3)]
        o+=[tube([(q*math.cos(math.radians(a))*r,-1.55,.62+math.sin(math.radians(a))*r) for r in(.72,1.0)],.065,M(W,.1)) for a in(-8,24)]
    limo('laugh','none',o)
@art(yaw=-6,pitch=6,res=360)
def r_like():
    g=M(YEL,.14)
    limo('wink','none',[limb((-.98,0,.95),(-1.35,-.12,.7),(-1.32,-.35,.38),.15,.2,_L()),limb((.98,0,.85),(1.3,-.6,.5),(1.05,-1.1,.6),.15,.19,_L()),
      sph(.42,g,(1.0,-1.35,.72),(1.05,.8,.95)),tube([(.82,-1.4,.95),(.8,-1.42,1.3),(.86,-1.42,1.52)],.17,g)]+[tube([(1.12,-1.72,z),(1.42,-1.45,z)],.105,g) for z in(.94,.74,.54)])
