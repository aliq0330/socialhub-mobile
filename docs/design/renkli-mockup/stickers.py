# Limo's moving stickers for the chat (assets/art/stickers/*.webp).
# Each one is 16 frames of a loop, drawn with the same model as the reaction pictures and laid out as a 4 x 4 sheet;
# the app steps through the sheet (src/features/chat/components/StickerView.tsx). A sheet and not a GIF: soft edges on
# every ground, a third of the size, and it can stand still when the phone asks for less motion.
#   python stickers.py frames <name|all> [size] [samples]   -> .expo/renkli-mockup/st_<name>_<i>.png
#   python stickers.py sheets                               -> assets/art/stickers/<name>.webp, and <name>-s.webp (reactions, picker)
import sys,time
FR=16; COLS=4; SIZE=288; SMALL=176
S={}
def st(f): S[f.__name__]=f; return f
if len(sys.argv)>1 and sys.argv[1]=='frames':
    from models import *
    from models2 import limo,limb,on,dec,line,ell
    TAU=2*math.pi; sn=lambda t,p=0:math.sin(TAU*(t+p)); G=lambda:M(LIME,.24,0,.6); Y=lambda:M(YEL,.14)
    def body(face,arms,props=(),z=0,x=0,tilt=0,sq=0,turn=0):
        # sq > 0 is stretched, < 0 is squashed; the feet stay where they are
        k=1-sq*.5; limo(face,arms,props,(x,0,z-1.28),(0,tilt,turn),(k,k,1+sq))
    def arm(q,hand,elbow=None): 
        a=(q*.98,0,.95); e=elbow or ((a[0]+hand[0])/2+q*.18,(a[1]+hand[1])/2-.1,(a[2]+hand[2])/2-.05); return limb(a,e,hand,.15,.2,G())
    def hop(t): return abs(math.sin(math.pi*t))
    def rise(t,p): return (t+p)%1
    def fade(u): return min(1,u*5,(1-u)*4)     # things that float away grow in and shrink out, so the loop has no jump
    def hrt(x,y,z,s,c=RED): return puffy(heart(1.0,48),.2,M(c,.12),(x,y,z),scale=max(s,.001))
    def star_(s,c,loc,a): return puffy([((1 if k%2==0 else .48)*math.cos(math.pi*k/5+math.pi/2),(1 if k%2==0 else .48)*math.sin(math.pi*k/5+math.pi/2)) for k in range(10)],.3,M(c,.12),loc,(90,a,0),scale=max(s,.001))
    def note(x,z,s,c):
        m=M(c,.14); return grp([sph(.16,m,(0,0,0),(1.25,.8,.95)),tube([(.17,0,.02),(.17,0,.62)],.045,m),tube([(.17,0,.62),(.36,0,.5),(.42,0,.34)],.05,m)],(x,-.4,z),scale=max(s,.001))
    @st
    def hello(t):
        a=.42*sn(t*2); body('happy','none',[arm(1,(1.52+.5*math.sin(a),-.18,1.95-.12*abs(a)),(1.42,-.12,1.2)),arm(-1,(-1.32,-.35,.38),(-1.35,-.12,.7))],tilt=4*sn(t),sq=.025*sn(t*2))
    @st
    def love(t):
        body('love','cheek',sq=.05*sn(t*2),tilt=4*sn(t))
        for i,(x,c) in enumerate(((-1.3,RED),(1.32,PINK),(-1.0,PINK),(1.05,RED))):
            u=rise(t,i*.25); hrt(x+.12*sn(u),-.5,-.35+2.0*u,.5*fade(u),c)
    @st
    def laugh(t): body('laugh','cheek',z=.09*hop(t*2%1),sq=.07*sn(t*2),tilt=7*sn(t))
    @st
    def cry(t):
        body('cry','down',sq=.03*sn(t*2),x=.02*sn(t*4))
        for i in range(6):
            q=-1 if i%2 else 1; u=rise(t,i/6); s=fade(u); sph(.13*max(s,.01),M('#48C8FF',.05),(q*(.62+.75*u),-1.15,-.28+.75*u-1.75*u*u),(.85,.85,1.15))
    @st
    def angry(t):
        body('angry','down',x=.05*sn(t*4),sq=-.03+.03*sn(t*2))
        for i in range(6):
            q=-1 if i%2 else 1; u=rise(t,(i//2)/3); sph(.3*max(fade(u),.01)*(.7+.5*u),M('#FFFFFF',.5,coat=0),(q*(.95+.62*u),.1,.95+.55*u))
    @st
    def shock(t):
        h=hop(t); body('shock','cheek' if t<.0 else 'up',z=.2*h,sq=.11*h-.06*(1-h))
        for q in(-1,0,1): tube([(q*.95,-.1,1.45+.16*h-abs(q)*.22),(q*1.18,-.1,1.72+.2*h-abs(q)*.3)],.07,M(YEL,.12))
    @st
    def like(t):
        h=.5-.5*math.cos(TAU*t); g=Y(); y=-1.15-.3*h; z=.55+.22*h; k=1+.18*h
        th=grp([sph(.42,g,(0,0,0),(1.05,.8,.95)),tube([(-.18,-.05,.23),(-.2,-.07,.58),(-.14,-.07,.8)],.17,g)]+[tube([(.12,-.37,d),(.42,-.1,d)],.105,g) for d in(.22,.02,-.18)],(1.0,y-.2,z),scale=k)
        body('wink','none',[arm(-1,(-1.32,-.35,.38),(-1.35,-.12,.7)),limb((.98,0,.85),(1.32,(y)/2,.5),(1.03,y+.1,z-.12),.15,.19,G()),th],tilt=-4*h,sq=.04*h)
    @st
    def clap(t):
        c=abs(math.cos(TAU*t)); d=.2+.5*(1-c); g=Y(); o=[]
        for q in(-1,1):
            o+=[limb((q*.98,0,.85),(q*1.28,-.85,.45),(q*(d+.22),-1.3,.5),.15,.19,G()),sph(.36,g,(q*d,-1.5,.6),(.62,.8,1.05))]
            o+=[tube([(q*(d-.03+.05*k),-1.62+.16*k,.75),(q*(d-.1+.08*k),-1.62+.16*k,1.17-.05*k)],.1,g) for k in range(3)]
            if c>.55: o+=[tube([(q*math.cos(math.radians(a))*r,-1.55,.7+math.sin(math.radians(a))*r) for r in(.72,.72+.34*c)],.06,M(W,.1)) for a in(-6,26)]
        body('laugh','none',o,sq=.04*(c-.5),tilt=3*sn(t))
    @st
    def win(t):
        h=hop(t*2%1); body('laugh','up',[crown((0,0,2.05+.12*h),.62,(-6,0,0))],z=.24*h-.12,sq=.08*h-.06*(1-h))
        for i in range(8):
            u=rise(t,i/8); x=(-1.5,1.35,-.95,1.65,-1.7,1.0,-1.25,1.5)[i]; c=(PINK,CYAN,YEL,PUR,CYAN,YEL,PUR,PINK)[i]
            box((.17,.17,.05),M(c,.2),(x+.12*sn(u),-.4+.1*(i%3),1.8-3.3*u),(360*u+40*i,720*u,30*i),bevel=.02).scale=(max(fade(u),.01),)*3
    @st
    def dance(t):
        s=sn(t); b=abs(sn(t)); body('cool','none',[arm(1,(1.45,-.3,1.0+.75*max(s,0)-.35*max(-s,0))),arm(-1,(-1.45,-.3,1.0+.75*max(-s,0)-.35*max(s,0)))],x=.1*s,tilt=9*s,sq=.05*math.cos(2*TAU*t),z=.07*b)
        for i,(x,c) in enumerate(((-1.5,PINK),(1.35,CYAN),(-1.25,YEL),(1.55,PUR))): u=rise(t,i*.25); note(x+.12*sn(u),.1+1.35*u,.75*fade(u),c)
    @st
    def sleep(t):
        b=.5-.5*math.cos(TAU*t); body('sleep','down',tilt=-7,sq=.05*b-.02)
        for i in range(3): u=rise(t,i/3); text('Z','Baloo2_800ExtraBold',1.05,.2,M((W,CYAN,PINK)[i],.14),(.72+.72*u,-.7,.72+1.0*u),(90,-14,0),bevel=.03).scale=((.4+.6*u)*max(fade(u),.02),)*3
    @st
    def play(t):
        h=hop(t); a=90*t; body('wink','front',[die(.78,M(W,.2),M(RED),(0,-1.42,.62+.95*h),(10+360*t,8,24+a*0))],sq=.05*(h-.5),tilt=3*sn(t))
    @st
    def fire(t):
        # a flame behind him that flickers, sparks that rise from it
        for i,(x,z,k) in enumerate(((-1.0,-.25,.95),(1.0,-.25,.95),(-.42,.3,1.12),(.45,.22,1.08))):
            flame(k*(1+.09*sn(t*2,i*.33)),(x+.04*sn(t*2,i*.4),1.0,z+.05*sn(t*2,i*.33)),(0,(-16,16,-6,7)[i]+5*sn(t,i*.33),0),('#FF6A1F',YEL,W))
        body('cool','cheek',sq=.03*sn(t*2),tilt=3*sn(t))
        for i in range(6):
            u=rise(t,i/6); x=(-1.45,1.4,-1.2,1.55,-1.6,1.15)[i]; sph(.09*max(fade(u),.01),M((YEL,ORG)[i%2],.1,emit=2),(x+.12*sn(u*2),-.3,-.3+2.1*u))
    @st
    def gift(t):
        h=hop(t*2%1); g=[box((1.0,1.0,.75),M(PUR),(0,-1.5,.27),bevel=.09),box((1.1,1.1,.26),M('#9A66FF'),(0,-1.5,.7+.16*h),bevel=.08),box((.22,1.13,.8),M(PINK),(0,-1.5,.29),bevel=.03),box((.24,1.14,.3),M(PINK),(0,-1.5,.7+.16*h),bevel=.03)]+[tor(.2,.08,M(PINK),(q*.24,-1.5,.97+.16*h),(90,q*-28,0),(1.1,.75,1)) for q in(-1,1)]
        body('happy','front',[grp(g,(0,-.25,-.12+.05*h),(0,5*sn(t*2),0),scale=.78)],sq=.05*(h-.5),tilt=4*sn(t))
        for i in range(6):
            u=rise(t,i/6); x=(-1.45,1.4,-1.15,1.6,-1.65,1.15)[i]; a=star_(.17*max(fade(u),.01),(PINK,YEL,CYAN)[i%3],(x,-.5,-.2+1.9*u),360*u)
    @st
    def kiss(t):
        # one heart leaves his mouth, grows towards you and pops
        body('wink','cheek',tilt=-5+3*sn(t),sq=.05*sn(t*2))
        for i in range(2):
            u=rise(t,i/2); hrt(.1+1.05*u,-1.35-.4*u,.75+.95*u+.1*sn(u),(.22+.6*u)*fade(u),(RED,PINK)[i])
if __name__=='__main__' and sys.argv[1]=='frames':

    names=list(S) if sys.argv[2]=='all' else sys.argv[2].split(','); size=int(sys.argv[3]) if len(sys.argv)>3 else SIZE; sm=int(sys.argv[4]) if len(sys.argv)>4 else 28
    only=[int(x) for x in sys.argv[5].split(',')] if len(sys.argv)>5 else range(FR)
    for n in names:
        a=time.time()
        for i in only: reset(); S[n](i/FR); shoot(f'st_{n}_{i:02d}',res=size,yaw=-8,pitch=6,fixed=2.14,samples=sm,threads=1)
        print('DONE',n,round(time.time()-a,1),flush=True)
if __name__=='__main__' and sys.argv[1]=='sheets':
    import os,glob
    from PIL import Image
    R=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../..'))+'/'; O=R+'assets/art/stickers/'; os.makedirs(O,exist_ok=True)
    for f in sorted(glob.glob(R+'.expo/renkli-mockup/st_*_00.png')):
        n=os.path.basename(f)[3:-7]; im=[Image.open(f'{f[:-6]}{i:02d}.png').convert('RGBA') for i in range(FR)]; w=im[0].width; sh=Image.new('RGBA',(w*COLS,w*(FR//COLS)))
        for i,x in enumerate(im): sh.paste(x,((i%COLS)*w,(i//COLS)*w))
        sh.save(O+n+'.webp',quality=80,method=6,alpha_quality=90)
        sm=Image.new('RGBA',(SMALL*COLS,SMALL*(FR//COLS)))
        for i,x in enumerate(im): sm.paste(x.resize((SMALL,SMALL),Image.LANCZOS),((i%COLS)*SMALL,(i//COLS)*SMALL))
        sm.save(O+n+'-s.webp',quality=78,method=6,alpha_quality=88); print(n,os.path.getsize(O+n+'.webp'),os.path.getsize(O+n+'-s.webp'))
