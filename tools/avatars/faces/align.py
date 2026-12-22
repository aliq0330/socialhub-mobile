"""Aligns the Meshy head with the body's head (similarity + its own depth scale) on everything but the face, saves gen/<x>_fit.npz"""
import sys; sys.path.insert(0,str(__import__('pathlib').Path(__file__).resolve().parents[1]))
import numpy as np,trimesh
from scipy.spatial import cKDTree
import face_map as fm
def run(x):
    pos,nor,uv,idx,pic=fm.load_body(x.split('_')[0])
    m=trimesh.load(f'gen/{x}_3d.glb',force='mesh');V=np.asarray(m.vertices).copy();F=np.asarray(m.faces)
    body=trimesh.Trimesh(pos,idx,process=False)
    keep=(pos[idx][:,:,1].mean(1)>1.56)
    S,fi=trimesh.sample.sample_surface(body.submesh([np.where(keep)[0]],append=True),30000,seed=1)
    face=(S[:,2]>0.02)&(S[:,1]<1.80)&(S[:,1]>1.63)
    S=S[~face & (S[:,1]>1.60)]
    # start: the tops and the widths at eye height
    H=V[V[:,1]>V[:,1].max()-(V[:,1].max()-V[:,1].min())*.35]
    s=(S[S[:,1]>1.70][:,0].ptp() if hasattr(S,'ptp') else np.ptp(S[S[:,1]>1.70][:,0]))/np.ptp(H[:,0])
    sc=np.array([s,s,s]);t=np.array([0-np.mean([H[:,0].min(),H[:,0].max()])*s,1.9-V[:,1].max()*s,np.mean([S[S[:,1]>1.7][:,2].min(),pos[pos[:,1]>1.8][:,2].max()])-np.mean([H[:,2].min(),H[:,2].max()])*s])
    P,_=trimesh.sample.sample_surface(m,200000,seed=2)
    best=None
    for it in range(80):
        W=P*sc+t;d,i=cKDTree(W).query(S);k=d<np.quantile(d,.85)
        a=P[i[k]];b=S[k]
        # rows weighted equally; per axis scale and shift (pose is the same: no turn)
        for ax in range(3):
            A=np.stack([a[:,ax],np.ones(len(a))],1);q=np.linalg.lstsq(A,b[:,ax],rcond=None)[0]
            if ax<2: sc[ax],t[ax]=q
            else: sc[2],t[2]=q
        g=(sc[0]+sc[1])/2
    print(x,'scale',sc.round(4),'shift',t.round(4),'residual mm mean/median/90%',(d[k].mean()*1e3).round(2),(np.median(d)*1e3).round(2),(np.quantile(d,.9)*1e3).round(2))
    np.savez(f'gen/{x}_fit.npz',V=V*sc+t,F=F)
for x in sys.argv[1:]: run(x)
