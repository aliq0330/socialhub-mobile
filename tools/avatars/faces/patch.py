"""Face patch: the front of the body's head, refined, moved onto the Meshy head; its border stays on the body's own vertices."""
import sys; sys.path.insert(0,str(__import__('pathlib').Path(__file__).resolve().parents[1]))
import numpy as np,trimesh,json
from PIL import Image,ImageFilter
from scipy import ndimage,sparse
from scipy.sparse.linalg import spsolve
import face_map as fm, paint
A=str(__import__('pathlib').Path(__file__).resolve().parents[3])+'/assets/avatars/'
sm=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def weld(pos,idx):
    k=np.round(pos*1e5).astype(np.int64);u,first,inv=np.unique(k,axis=0,return_index=True,return_inverse=True);inv=inv.ravel()
    return pos[first],inv[idx],first
def edges(F): return np.sort(np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]),1)
def border(F):
    e,c=np.unique(edges(F),axis=0,return_counts=True);return e[c==1]
def refine(P,F,size,rounds=8):
    """splits inner edges longer than size(mid); border edges are never split, so the patch meets the body without cracks"""
    P=P.copy();b={tuple(e) for e in border(F)}
    for _ in range(rounds):
        e=np.unique(edges(F),axis=0);L=np.linalg.norm(P[e[:,0]]-P[e[:,1]],axis=1);mid=(P[e[:,0]]+P[e[:,1]])/2
        want=L>size(mid);want&=np.array([tuple(x) not in b for x in e])
        if not want.any(): break
        new={tuple(x):len(P)+i for i,x in enumerate(e[want])};P=np.concatenate([P,mid[want]]);out=[]
        for t in F:
            m=[new.get(tuple(sorted((t[i],t[(i+1)%3])))) for i in range(3)];n=sum(x is not None for x in m)
            if n==0: out.append(t);continue
            if n==3: a,b_,c=t;x,y,z=m;out+=[(a,x,z),(x,b_,y),(z,y,c),(x,y,z)];continue
            if n==1:
                i=next(i for i in range(3) if m[i] is not None);a,b_,c=t[i],t[(i+1)%3],t[(i+2)%3];out+=[(a,m[i],c),(m[i],b_,c)];continue
            i=next(i for i in range(3) if m[i] is None);a,b_,c=t[i],t[(i+1)%3],t[(i+2)%3];y,z=m[(i+1)%3],m[(i+2)%3]
            if np.linalg.norm(P[a]-P[y])<np.linalg.norm(P[b_]-P[z]): out+=[(a,b_,y),(a,y,z),(z,y,c)]
            else: out+=[(a,b_,z),(b_,y,z),(z,y,c)]
        F=np.array(out)
    return P,F
def lap(n,F):
    e=np.unique(edges(F),axis=0);w=sparse.coo_matrix((np.ones(len(e)*2),(np.r_[e[:,0],e[:,1]],np.r_[e[:,1],e[:,0]])),(n,n)).tocsr()
    return sparse.diags(1/np.maximum(np.asarray(w.sum(1)).ravel(),1))@w
def harmonic(D,free,W):
    n=len(D);I=sparse.identity(n).tocsr();L=(I-W);f=np.where(free)[0];k=np.where(~free)[0]
    out=D.copy();
    if len(f): out[f]=np.stack([spsolve(L[f][:,f].tocsc(),-(L[f][:,k]@D[k][:,c])) for c in range(3)],1)
    return out
def height(x,y):
    """the sculpted nose and mouth line to the heights they have in the picture"""
    c=paint.CFG[x];n,m=c['nose'],c['mouth'];return y+np.interp(y,[1.645,m[0],n[0],n[0]+.030],[0,m[1]-m[0],n[1]-n[0],0])
def raster(UV,F,val,N=512):
    """a per-vertex value drawn over the face view (where the surface folds over itself the smaller one wins)"""
    out=np.full((N,N),np.inf);P=UV*N
    for t in F:
        q=P[t];lo=np.clip(np.floor(q.min(0)-.5),0,N-1).astype(int);hi=np.clip(np.ceil(q.max(0)+.5),0,N-1).astype(int);d=(q[1,0]-q[0,0])*(q[2,1]-q[0,1])-(q[2,0]-q[0,0])*(q[1,1]-q[0,1])
        if abs(d)<1e-9: continue
        xs,ys=np.meshgrid(np.arange(lo[0],hi[0]+1)+.5,np.arange(lo[1],hi[1]+1)+.5)
        l1=((xs-q[0,0])*(q[2,1]-q[0,1])-(q[2,0]-q[0,0])*(ys-q[0,1]))/d;l2=((q[1,0]-q[0,0])*(ys-q[0,1])-(xs-q[0,0])*(q[1,1]-q[0,1]))/d;l0=1-l1-l2;k=(l0>-.02)&(l1>-.02)&(l2>-.02)
        s=out[lo[1]:hi[1]+1,lo[0]:hi[0]+1];np.minimum(s,np.where(k,l0*val[t[0]]+l1*val[t[1]]+l2*val[t[2]],np.inf),out=s)
    return np.where(np.isfinite(out),out,0)
def run(x):
    sex=x.split('_')[0];pos,nor,uv,idx,pict=fm.load_body(sex);P0,F0,first=weld(pos,idx);N0=np.zeros_like(P0);np.add.at(N0,weld(pos,idx)[1].ravel(),nor[idx].reshape(-1,3));N0/=np.linalg.norm(N0,axis=1)[:,None]
    ft=dict(np.load(f'gen/{x}_feat.npz'));lm=json.loads(fm.LANDMARKS_TS.read_text().split('FACE_LANDMARKS: Readonly<Record<Sex, FaceLandmarks>> = ')[1].rstrip().rstrip(';'))[sex]
    my=float(ft['my']);cfg=paint.CFG[x];eb=np.maximum(ft['eye'],ft['brow'])
    c=P0[F0].mean(1);n=np.cross(P0[F0[:,1]]-P0[F0[:,0]],P0[F0[:,2]]-P0[F0[:,0]]);n/=np.linalg.norm(n,axis=1)[:,None]
    sel=(c[:,1]<1.835)&(c[:,1]>lm['chin']['bottomY']+.004)&(c[:,2]>lm['frontZ']+.018)&(abs(c[:,0])<.0965)
    # neck out: below the jaw only what looks forward
    sel&=~((c[:,1]<lm['chin']['y']+.004)&(c[:,2]<.02))
    comp=trimesh.graph.connected_components(trimesh.graph.face_adjacency(F0[sel]),nodes=np.arange(sel.sum()));big=max(comp,key=len);ids=np.where(sel)[0][big]
    # fill single-triangle notches so the border is smooth
    for _ in range(3):
        be={tuple(e) for e in border(F0[ids])};s=set(ids.tolist())
        add=[t for t in np.where(c[:,2]>-.02)[0] if t not in s and sum(tuple(sorted((F0[t][i],F0[t][(i+1)%3]))) in be for i in range(3))>=2]
        if not add: break
        ids=np.r_[ids,add]
    used,inv=np.unique(F0[ids],return_inverse=True);P=P0[used];F=inv.reshape(-1,3);NB=N0[used]
    size=lambda m:np.where((abs(m[:,0])<.034)&(m[:,1]<1.735)&(m[:,1]>my-.016)&(m[:,2]>.02),.0031,np.where((m[:,1]>1.80)|(abs(m[:,0])>.07),.014,.0098))
    nb=len(P);P,F=refine(P,F,size);W=lap(len(P),F)
    B=np.unique(border(F));isB=np.zeros(len(P),bool);isB[B]=True
    # rounder base before moving: the coarse facets go
    # distance from the border along the mesh
    e=np.unique(edges(F),axis=0);L=np.linalg.norm(P[e[:,0]]-P[e[:,1]],axis=1);G=sparse.coo_matrix((L,(e[:,0],e[:,1])),(len(P),)*2).tocsr()
    dist=sparse.csgraph.dijkstra(G,directed=False,indices=B,min_only=True);
    be=border(F);a0,b0=P[be[:,0]],P[be[:,1]];ab=b0-a0;tt=np.clip(((P[:,None]-a0)*ab).sum(2)/(ab**2).sum(1),0,1);dist=np.linalg.norm(P[:,None]-(a0+tt[:,:,None]*ab),axis=2).min(1)  # to the border's edges, not only its corners
    w=sm(.0005,.024,dist)
    d=np.load(f'gen/{x}_fit.npz');d={'V':d['V'].copy(),'F':d['F']}
    v=d['V'];front=sm(.0,.03,v[:,2]);v[:,1]+=(height(x,v[:,1])-v[:,1])*front
    if cfg.get('nose_back'): v[:,2]-=cfg['nose_back']*np.exp(-((v[:,1]-1.7165)/.016)**2-(v[:,0]/.020)**2)*front  # a pointed nose a little shorter and rounder
    T=trimesh.Trimesh(d['V'],d['F'],process=False);fc=T.triangles_center;T=T.submesh([np.where((fc[:,2]>-.06)&(fc[:,1]>1.58)&(fc[:,1]<1.88))[0]],append=True);assert 'embree' in type(T.ray).__module__,type(T.ray)
    C=np.array([0,1.715,lm['frontZ']+.01]);u=P-C;u/=np.linalg.norm(u,axis=1)[:,None]
    loc,ri,_=T.ray.intersects_location(C+u*.3,-u,multiple_hits=True);r=np.full(len(P),-1.)
    np.maximum.at(r,ri,((loc-C)*u[ri]).sum(1));r0=np.linalg.norm(P-C,axis=1);ok=(r>0)&(abs(r-r0)<.03);D=(np.where(ok,r,r0)-r0)[:,None]*u
    col=np.clip(((P[:,0]+.11)/.22*512).astype(int),0,511);row=np.clip(((1.875-P[:,1])/.22*512).astype(int),0,511)
    ebs=ndimage.binary_dilation(eb>.05,iterations=10);inEye=ebs[row,col]&(P[:,2]>0)
    D=harmonic(D,(inEye|~ok)&~isB,W)
    Q=P+D*w[:,None]
    # settle on the Meshy surface with an even net (not the eyes: they are painted, their ground stays smooth)
    from scipy.spatial import cKDTree;pts=trimesh.sample.sample_surface(T,700000,seed=3)[0];prox=cKDTree(pts);mv=~isB&~inEye
    for _ in range(6):
        S=Q+(W@Q-Q)*.5*w[:,None];hit=pts[prox.query(S[mv],k=6)[1]].mean(1);k=w[mv][:,None];Q[mv]=Q[mv]*(1-k)*.5+S[mv]*(1-k)*.5+hit*k
    # the net is coarser than the lip edges: two light smoothing steps there keep the edge even
    lips=mv&(abs(Q[:,0])<.036)&(abs(Q[:,1]-my)<.016)&(Q[:,2]>.02)
    for f in(.5,-.3,.5,-.3): Q[lips]=(Q+(W@Q-Q)*f)[lips]
    # the nostrils: the net falls into them in places; a smooth floor (their shade is lost with the painted skin anyway)
    ny=cfg['nose'][1];nos=mv&(abs(Q[:,0])<.024)&(Q[:,1]>ny-.007)&(Q[:,1]<ny+.010)&(Q[:,2]>.05)
    for f in(.6,-.25)*7: Q[nos]=(Q+(W@Q-Q)*f)[nos]
    S=Q.copy()
    for _ in range(12): S[inEye]=(S*.4+(W@S)*.6)[inEye]
    ring=inEye.copy()
    for _ in range(3): ring|=(W@ring.astype(float))>0
    ring&=~isB&(~inEye|((W@(~inEye).astype(float))>0))&(Q[:,1]>1.725)
    for f in(.6,)*8: S[ring]=(S+(W@S-S)*f*w[:,None])[ring]
    Q=S
    if cfg.get('cheeks'): k=cfg['cheeks']*np.exp(-((Q[:,1]-1.698)/.022)**2)*sm(.02,.055,abs(Q[:,0]))*w;Q[:,0]+=np.sign(Q[:,0])*k;Q[:,2]+=k*.6  # fuller cheeks
    m=trimesh.Trimesh(Q,F,process=False);NN=np.asarray(m.vertex_normals).copy();NN[:nb][isB[:nb]]=NB[isB[:nb]]
    wn=sm(.002,.020,dist)[:,None]
    q=NN.copy(); 
    # border normals are the body's; just inside they turn into the patch's own
    pr=trimesh.proximity.ProximityQuery(trimesh.Trimesh(P0,F0[ids],process=False));cp,_,ti=pr.on_surface(P);ba=np.clip(trimesh.triangles.points_to_barycentric(P0[F0[ids]][ti],cp),0,1);ba/=ba.sum(1,keepdims=True)
    NI=(N0[F0[ids]][ti]*ba[:,:,None]).sum(1);NI/=np.linalg.norm(NI,axis=1)[:,None]
    NN=NN*wn+NI*(1-wn);NN/=np.linalg.norm(NN,axis=1)[:,None]
    dev=np.linalg.norm(Q-P,axis=1);print(x,'patch from',len(ids),'to',len(F),'triangles',len(Q),'vertices; border',len(B),'; moved mm mean/max',(dev.mean()*1e3).round(2),(dev.max()*1e3).round(1),'min area',np.min(m.area_faces))
    UV=np.stack([(Q[:,0]+.11)/.22,(1.875-Q[:,1])/.22],1)
    inside=raster(UV,F,dist);pic,skin,g=paint.albedo(x,ft,inside,raster(UV,F,NN[:,2].clip(0,1)));print(x,'tone exponent',round(g,2))
    sv=lambda q,n:Image.fromarray(q.round().astype('u1')).save(f'gen/{x}_{n}.png')
    sv(pic,'newface');sv(skin,'newskin')
    # which body triangles the patch replaces
    bits=np.zeros((len(idx)+7)//8,np.uint8)
    for t in ids: bits[t>>3]|=1<<(t&7)
    import base64
    # weights: from the body, interpolated over the split edges = nearest is enough on the head; take the closest body triangle
    doc,bin_=fm.ba.read_glb(fm.AVATARS/f'{sex}.glb');at=doc['meshes'][0]['primitives'][0]['attributes']
    J=fm.accessor(doc,bin_,at['JOINTS_0'])[first];Wt=fm.accessor(doc,bin_,at['WEIGHTS_0'])[first].astype(float);Wt/=Wt.sum(1,keepdims=True)
    full=np.zeros((len(P0),52));np.put_along_axis(full,J.astype(int),0,1);np.add.at(full,(np.repeat(np.arange(len(P0)),4),J.astype(int).ravel()),Wt.ravel())
    fw=(full[F0[ids]][ti]*ba[:,:,None]).sum(1);o=np.argsort(-fw,1)[:,:4];ww=np.take_along_axis(fw,o,1);ww/=ww.sum(1,keepdims=True);o[ww<=0]=0
    np.savez(f'gen/{x}_patch.npz',Q=Q,F=F,N=NN,UV=UV,J=o,W=ww,ids=ids,src=np.r_[first[used],np.full(len(P)-nb,-1)],border=isB)
    json.dump({'pos':Q.ravel().tolist(),'nor':NN.ravel().tolist(),'uv':UV.ravel().tolist(),'idx':F.ravel().tolist(),'j':o.ravel().tolist(),'w':ww.ravel().tolist(),'mask':base64.b64encode(bits.tobytes()).decode()},open(f'gen/{x}_patch.json','w'))
if __name__=='__main__': [run(x) for x in sys.argv[1:]]
