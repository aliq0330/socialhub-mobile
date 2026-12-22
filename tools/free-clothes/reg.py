import sys; sys.path.insert(0,'.')
from common import *
import scipy.sparse as sp, scipy.sparse.linalg as spl, trimesh, time
from scipy.spatial import cKDTree
sex=sys.argv[1]; B=body(sex)
V,_,F,_,G=obj(D+'/3dobjs/base.obj')
def target(name):
    for l in open(f'{D}/targets/{name}.target'):
        if l[0]=='#' or not l.strip(): continue
        s=l.split(); V[int(s[0])]+=[float(x) for x in s[1:4]]
target(f'macrodetails/caucasian-{sex}-young'); target(f'macrodetails/universal-{sex}-young-averagemuscle-averageweight')
V*=0.1
sk=json.load(open(D+'/rigs/default.mhskel')); wj=json.load(open(D+'/rigs/default_weights.mhw'))['weights']
jt={k:V[v].mean(0) for k,v in sk['joints'].items()}
head=lambda b: jt[sk['bones'][b]['head']]
tail=lambda b: jt[sk['bones'][b]['tail']]
bodyF=F[G=='body']; used=np.unique(bodyF)
ymin=V[used][:,1].min(); V[:,1]-=ymin
for k in jt: jt[k]=jt[k]-[0,ymin,0]
P=B.jp
seg={}
def frame(d,up):
    d=d/np.linalg.norm(d); s=np.cross(up,d); s/=np.linalg.norm(s); u=np.cross(d,s); return np.stack([s,d,u],1)
def limb(a0,a1,b0,b1,up_a,up_b,sc):
    Fa=frame(a1-a0,up_a); Fb=frame(b1-b0,up_b); l=np.linalg.norm(b1-b0)/np.linalg.norm(a1-a0)
    M=Fb@np.diag([sc,l,sc])@Fa.T; return M,b0-M@a0
Z=np.array([0,0,1.]); Y=np.array([0,1.,0])
hipA=(head('upperleg01.L')+head('upperleg01.R'))/2; hipB=(P['LeftUpLeg']+P['RightUpLeg'])/2
nA=head('neck01'); nB=P['Neck']
shA=head('upperarm01.L'); shB=P['LeftArm']
sy=(nB-hipB)[1]/(nA-hipA)[1]; sx=shB[0]/shA[0]
S=np.diag([sx,sy,sx]); seg['torso']=(S,hipB-S@hipA)
print(sex,'height',V[used][:,1].max(),B.pos[:,1].max(),'torso scale',sx,sy)
# head
top=V[used][:,1].max(); hA=head('head'); hB=P['Head']
def hbox(p,y0,y1):
    q=p[(p[:,1]>y0)&(p[:,1]<=y1)&(abs(p[:,0])<.15)]; return q.min(0),q.max(0)
a0,a1=hbox(V[used],top-.09,top); bt=B.pos[:,1].max(); eyeA=(jt['eye.L____head'] if 'eye.L____head' in jt else head('eye.L'))[1]; k=(bt-{'female':1.75673,'male':1.75383}[sex])/(top-eyeA); b0,b1=hbox(B.pos,bt-.09*k,bt)
hs=np.array([(b1-b0)[0]/(a1-a0)[0],k,(b1-b0)[2]/(a1-a0)[2]]); H=np.diag(hs); c=np.array([0,top,(a0+a1)[2]/2]); cb=np.array([0,bt,(b0+b1)[2]/2]); seg['head']=(H,cb-H@c); print('head scale',hs)
for s,m in (('L','Left'),('R','Right')):
    seg['uarm'+s]=limb(head('upperarm01.'+s),head('lowerarm01.'+s),P[m+'Arm'],P[m+'ForeArm'],Z,Z,1)
    seg['larm'+s]=limb(head('lowerarm01.'+s),head('wrist.'+s),P[m+'ForeArm'],P[m+'Hand'],Z,Z,1)
    seg['hand'+s]=limb(head('wrist.'+s),head('finger3-1.'+s),P[m+'Hand'],P[m+'HandMiddle1'],Z,Z,1)
    seg['uleg'+s]=limb(head('upperleg01.'+s),head('lowerleg01.'+s),P[m+'UpLeg'],P[m+'Leg'],Z,Z,1)
    seg['lleg'+s]=limb(head('lowerleg01.'+s),head('foot.'+s),P[m+'Leg'],P[m+'Foot'],Z,Z,1)
    sg=1 if s=='L' else -1
    # foot: box to box in its own heel-toe direction
    def fbox(p):
        q=p[(p[:,0]*sg>0)&(p[:,1]<.07)&(p[:,1]>=-1)]; q=q[abs(q[:,0])<.5]; xz=q[:,[0,2]]; c=xz.mean(0); w,e=np.linalg.eigh(np.cov((xz-c).T)); d=e[:,1]; d=d if d[1]>0 else -d; r=np.array([d[1],-d[0]]); t=(xz-c)@d; u=(xz-c)@r
        return c+d*(t.min()+t.max())/2+r*(u.min()+u.max())/2,d,r,t.max()-t.min(),u.max()-u.min()
    ca,da,ra,La,Wa=fbox(V[used]); cb_,db,rb,Lb,Wb=fbox(B.pos)
    ys=P[m+'Foot'][1]/head('foot.'+s)[1]
    e3=lambda d:np.array([d[0],0,d[1]]); Fa=np.stack([e3(ra),Y,e3(da)],1); Fb=np.stack([e3(rb),Y,e3(db)],1)
    M=Fb@np.diag([Wb/Wa,ys,Lb/La])@Fa.T; seg['foot'+s]=(M,np.array([cb_[0],0,cb_[1]])-M@np.array([ca[0],0,ca[1]])); print('foot',s,La,Lb,Wa,Wb,ys)
def segof(b):
    s=b[-1] if b[-2:-1]=='.' else ''; n=b[:-2] if s else b
    if n.startswith('upperarm'): return 'uarm'+s
    if n.startswith('lowerarm'): return 'larm'+s
    if n.startswith(('wrist','finger','metacarpal')): return 'hand'+s
    if n.startswith('upperleg'): return 'uleg'+s
    if n.startswith('lowerleg'): return 'lleg'+s
    if n.startswith(('foot','toe')): return 'foot'+s
    if n.startswith(('root','spine','pelvis','clavicle','shoulder','breast','neck01','neck02')): return 'torso'
    return 'head'
names=list(seg); W=np.zeros((len(V),len(names)))
for b,l in wj.items():
    if l: a=np.array(l); np.add.at(W[:,names.index(segof(b))],a[:,0].astype(int),a[:,1])
nw=W.sum(1)==0; print('unweighted',nw.sum())
if nw.any(): t=cKDTree(V[~nw]); W[nw]=W[~nw][t.query(V[nw])[1]]
W/=W.sum(1,keepdims=True)
Ms=np.stack([np.c_[seg[n][0],seg[n][1]] for n in names])
def lbs(p,w): return np.einsum('vs,sij,vj->vi',w,Ms,np.c_[p,np.ones(len(p))])
X0=lbs(V,W)
# nonrigid
mp=-np.ones(len(V),int); mp[used]=np.arange(len(used)); f=mp[bodyF]; x0=X0[used]; n=len(used)
e=np.unique(np.sort(np.concatenate([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]),1),axis=0)
L=np.linalg.norm(V[used][e[:,0]]-V[used][e[:,1]],axis=1); ew=np.clip(.02/np.maximum(L,1e-4),.3,4)
E_=sp.csr_matrix((np.r_[ew,-ew],(np.r_[np.arange(len(e))]*0+0 if 0 else np.r_[np.arange(len(e)),np.arange(len(e))],np.r_[e[:,0],e[:,1]])),shape=(len(e),n)); LL=(E_.T@E_)
mesh=trimesh.Trimesh(B.pos,B.idx,process=False); fn=mesh.face_normals
hand=W[used][:,[names.index('handL'),names.index('handR')]].sum(1)
d=np.zeros((n,3)); t0=time.time()
for it,(al,cosm,maxd) in enumerate([(200,.3,.2),(100,.3,.15),(50,.4,.12),(20,.4,.1),(10,.5,.08),(5,.5,.06),(2,.5,.05),(1,.5,.04),(1,.5,.03),(.5,.5,.03)]):
    x=x0+d; nn=vnormals(x,f); cp,dist,fi=trimesh.proximity.closest_point(mesh,x)
    ok=((nn*fn[fi]).sum(1)>cosm)&(dist<maxd)&(hand<.5)
    w=ok*1.0; rhs=w[:,None]*(cp-x0); A=(LL*al+sp.diags(w+1e-6)).tocsc(); lu=spl.splu(A); d=lu.solve(rhs+1e-6*d)
    print(it,al,'ok',ok.mean().round(3),'dist mm',(np.median(dist[ok])*1000).round(2),(np.percentile(dist[ok],95)*1000).round(1),round(time.time()-t0,1))
x=x0+d
np.savez(f'reg_{sex}.npz',V=V,W=W,Ms=Ms,names=names,used=used,d=d,X=x,f=f,x0=x0,hand=hand)
print('done',time.time()-t0)
