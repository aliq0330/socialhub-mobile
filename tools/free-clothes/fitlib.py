from common import *
import os,glob,trimesh,scipy.sparse as sp,scipy.sparse.linalg as spl
from scipy.spatial import cKDTree
from PIL import Image
class Reg: pass
_c={}
def reg(sex):
    if sex in _c: return _c[sex]
    r=np.load(f'{WORK}/reg_{sex}.npz'); R=Reg()
    for k in r.files: setattr(R,k,r[k])
    R.B=body(sex); R.mesh=trimesh.Trimesh(R.B.pos,R.B.idx,process=False); R.tree=cKDTree(R.V[R.used]); R.sex=sex
    R.fn=R.mesh.face_normals; _c[sex]=R; return R
def gap(R,p):
    cp,d,fi=trimesh.proximity.closest_point(R.mesh,p); T=R.B.idx[fi]
    b=trimesh.triangles.points_to_barycentric(R.B.pos[T],cp); n=(R.B.nor[T]*np.clip(b,0,1)[...,None]).sum(1); n/=np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-9)
    s=np.sign(((p-cp)*n).sum(1)); s[s==0]=1
    return s*d,n,cp
def find(name):
    c=glob.glob(f'{WORK}/packs/*/*/{name}/*.mhclo'); assert c,name; return c[0]
def mhmat(path):
    m={}
    for l in open(path,errors='ignore'):
        s=l.strip().split(None,1)
        if len(s)==2: m[s[0]]=s[1].strip()
    return m
def load(name,sex):
    R=reg(sex); p=find(name); d=os.path.dirname(p); h={}; rows=[]; on=False
    for l in open(p,errors='ignore'):
        s=l.split()
        if not s: continue
        if on:
            if s[0].lstrip('-').isdigit() and len(s) in(1,6,9): rows.append(s); continue
            if s[0]=='delete_verts': on=False
        if s[0]=='verts' and not rows: on=True; continue
        if s[0]=='#' and len(s)>2: h.setdefault('# '+s[1],' '.join(s[2:]))
        else: h[s[0]]=s[1:]
    ref=np.zeros((len(rows),3),int); w=np.zeros((len(rows),3)); o=np.zeros((len(rows),3))
    for i,s in enumerate(rows):
        if len(s)==1: ref[i]=int(s[0]); w[i]=[1,0,0]
        else: ref[i]=[int(x) for x in s[:3]]; w[i]=[float(x) for x in s[3:6]]; o[i]=[float(x) for x in s[6:9]] if len(s)==9 else 0
    Vd=R.V*10; sc=np.ones(3)
    for k,a in(('x_scale',0),('y_scale',1),('z_scale',2)):
        if k in h: sc[a]=abs(Vd[int(h[k][0]),a]-Vd[int(h[k][1]),a])/float(h[k][2])
    g=((Vd[ref]*w[...,None]).sum(1)+o*sc)/10
    of=os.path.join(d,h['obj_file'][0]); v,vt,f,ft,grp=obj(of)
    n=min(len(v),len(g)); assert len(v)==len(g),(name,len(v),len(g))
    wc=np.clip(w,0,None); wc/=wc.sum(1,keepdims=True); W=(R.W[ref]*wc[...,None]).sum(1)
    mat={}; g0=load(name,'female')['g'] if sex=='male' else g
    if 'material' in h:
        mp=os.path.join(d,' '.join(h['material'])); 
        if os.path.exists(mp): mat=mhmat(mp)
    return dict(name=name,g=g,g0=g0,W=W,f=f,ft=ft,vt=vt,mat=mat,dir=d,h=h,license=h.get('# license',''),author=h.get('# author',''))
def lbs(R,p,w): return np.einsum('vs,sij,vj->vi',w,R.Ms,np.c_[p,np.ones(len(p))])
def transport(R,a,smooth=.02,k=24,kind=''):
    W=a['W']
    if kind=='hair': W=np.zeros_like(W); W[:,list(R.names).index('head')]=1
    if kind=='shoes':
        W=np.zeros_like(W); L=a['g'][:,0]>0; W[L,list(R.names).index('footL')]=1; W[~L,list(R.names).index('footR')]=1
    p=lbs(R,a['g'],W)
    dd,ii=R.tree.query(a['g'],k=k); s=np.maximum(smooth,dd[:,:1]*1.0); ww=np.exp(-.5*(dd/s)**2)+1e-12
    D=R.X-lbs(R,R.V[R.used],(lambda Z:(Z.__setitem__((slice(None),list(R.names).index('head')),1),Z)[1])(np.zeros((len(R.used),len(R.names)))) if kind=='hair' else R.W[R.used])
    if kind=='shoes':
        Z=np.zeros((len(R.used),len(R.names))); L=R.V[R.used][:,0]>0; Z[L,list(R.names).index('footL')]=1; Z[~L,list(R.names).index('footR')]=1; D=R.X-lbs(R,R.V[R.used],Z)
    if kind=='hair': # only the skull leads the hair, not the face, ears or neck
        v=R.V[R.used]; nm=vnormals(v,R.f); top=v[:,1].max(); ey=top-.115
        z0=(v[v[:,1]>top-.08][:,2].min()+v[v[:,1]>top-.08][:,2].max())/2
        ok=(v[:,1]>ey+.02)|((v[:,1]>ey-.06)&(v[:,2]<z0-.03)); ok&=(R.W[R.used][:,list(R.names).index('head')]>.9)
        t=cKDTree(v[ok]); dd,ii=t.query(a['g'],k=60); ii=np.where(ok)[0][ii]; s=np.maximum(.03,dd[:,:1]*1.0); ww=np.exp(-.5*(dd/s)**2)+1e-12
    ww/=ww.sum(1,keepdims=True); U=(D[ii]*ww[...,None]).sum(1)
    if kind=='shoes' and R.sex=='male':
        # a shoe is stiff: it keeps the shape it has on the base foot and takes one affine change per foot (toes never print through); only the shaft follows the leg
        F=reg('female'); pos={int(i):n for n,i in enumerate(R.used)}; q0=a['g0']; v=F.V[F.used]; y0=v[:,1].min(); ok=np.array([int(i) in pos for i in F.used]); X=np.zeros_like(v); X[ok]=R.X[[pos[int(i)] for i in F.used[ok]]]; S=np.zeros_like(U)
        for sg in(1,-1):
            m=ok&(v[:,0]*sg>0)&(v[:,1]<y0+.09); M=np.linalg.lstsq(np.c_[v[m],np.ones(m.sum())],X[m],rcond=None)[0]; q=q0[:,0]*sg>0; S[q]=np.c_[q0[q],np.ones(q.sum())]@M
        k_=np.clip((q0[:,1]-y0-.075)/.05,0,1)[:,None]; k_=k_*k_*(3-2*k_); return S*(1-k_)+(p+U)*k_
    return p+U
def graph(p,f):
    e=np.concatenate([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]); d,i=cKDTree(p).query(p,k=min(7,len(p)))
    j=np.repeat(np.arange(len(p)),i.shape[1]-1); q=i[:,1:].ravel(); m=d[:,1:].ravel()<.008; e=np.concatenate([e,np.stack([j[m],q[m]],1)])
    e=np.unique(np.sort(e,1),axis=0); e=e[e[:,0]!=e[:,1]]; l=np.linalg.norm(p[e[:,0]]-p[e[:,1]],axis=1); w=np.clip(.01/np.maximum(l,1e-3),.3,4)
    n=len(e); E=sp.csr_matrix((np.r_[w,-w],(np.r_[np.arange(n),np.arange(n)],np.r_[e[:,0],e[:,1]])),shape=(n,len(p))); return E.T@E
def pushout(R,p,f,ease,rounds=8,alpha=.6,gapfn=None):
    L=graph(p,f); L2=L@L; p=p.copy(); n=len(p)
    for r in range(rounds):
        g,nn,_=(gapfn or (lambda q:gap(R,q)))(p); need=np.maximum(0,ease-g)
        if need.max()<2e-4: break
        m=need>0; a=alpha*(.6**r); w=np.where(m,1.0,.02)
        A=(a*L+a*L2*.3+sp.diags(w)).tocsc(); u=spl.splu(A).solve(w[:,None]*nn*need[:,None]*1.05); 
        # never pull a vertex that needs room back in
        p=p+u
    g,nn,_=(gapfn or (lambda q:gap(R,q)))(p); need=np.maximum(0,ease*.6-g); p=p+nn*need[:,None]
    return p
