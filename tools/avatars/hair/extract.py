"""Takes the single hairs out of a downloaded pack: each hair with the head it was made on, in metres, the head's middle at x = z = 0 (README.md in this folder).

    python3 -I tools/avatars/hair/extract.py <short name> <pack.glb|.blend> <pattern of the hair objects, or *> <scale to metres> <folder to write>

`*`: the pack does not name its hairs; whatever is not one of its (many times repeated) bodies is hair. Needs `pip install bpy`.
"""
import bpy,sys,re,numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components as cc
name,path,hairpat,scale,folder=sys.argv[1],sys.argv[2],sys.argv[3],float(sys.argv[4]),sys.argv[5]
if path.endswith('.glb'):
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=path)
else: bpy.ops.wm.open_mainfile(filepath=path)
bpy.context.view_layer.update()
def get(o):
    m=o.data; m.calc_loop_triangles(); n=len(m.loop_triangles)
    v=np.empty(len(m.vertices)*3); m.vertices.foreach_get('co',v); M=np.array(o.matrix_world); v=(v.reshape(-1,3)@M[:3,:3].T+M[:3,3])*scale
    f=np.empty(n*3,int); m.loop_triangles.foreach_get('vertices',f); l=np.empty(n*3,int); m.loop_triangles.foreach_get('loops',l)
    uv=np.empty(len(m.loops)*2); m.uv_layers.active.data.foreach_get('uv',uv); uv=uv.reshape(-1,2)[l]
    # to glTF axes
    v=np.c_[v[:,0],v[:,2],-v[:,1]]
    return v,f.reshape(-1,3),uv.reshape(-1,3,2)
def parts(v,f):
    n,l=cc(coo_matrix((np.ones(len(f)*2),(np.r_[f[:,0],f[:,1]],np.r_[f[:,1],f[:,2]])),shape=(len(v),)*2),directed=False)
    return l,l[f[:,0]]
hairs={};body=[]
for o in bpy.context.scene.objects:
    if o.type!='MESH': continue
    v,f,uv=get(o)
    if hairpat!='*' and re.search(hairpat,o.name): hairs[o.name.split('_')[0]]=(v,f,uv); continue
    if hairpat!='*': body.append(v[np.unique(f)]); continue
    lv,lf=parts(v,f); cnt=np.bincount(lf); vals,mult=np.unique(cnt,return_counts=True)
    isb=np.isin(cnt,vals[(mult>=10)&(vals>=1500)]); body.append(v[np.unique(f[isb[lf]])]); k=~isb[lf]; hairs['all']=(v,f[k],uv[k])
body=np.concatenate(body)
# head tops: clusters of the bodies' highest points
top=body[body[:,1]>body[:,1].max()-.05*1]
heads=[]
for p in top[np.argsort(-top[:,1])]:
    if all(np.hypot(p[0]-h[0],p[2]-h[2])>.13 for h in heads): heads.append(p)
heads=np.array(heads); print(name,'heads',len(heads),'hairs',len(hairs))
out=[]
for n,(v,f,uv) in hairs.items():
    lv,lf=parts(v,f); K=lf.max()+1; 
    cen=np.zeros((K,3)); w=np.bincount(lf,minlength=K)
    # a strand belongs to the head next to its highest point
    fy=v[f].mean(1); order=np.lexsort((-fy[:,1],lf)); first=np.unique(lf[order],return_index=True); cen[first[0]]=fy[order][first[1]]
    h=np.argmin(np.hypot(cen[:,None,0]-heads[None,:,0],cen[:,None,2]-heads[None,:,2]),1)
    for q in np.unique(h):
        k=h[lf]==q
        if k.sum()<1200: continue
        c=heads[q]; b=body[(abs(body[:,0]-c[0])<.11)&(abs(body[:,2]-c[2])<.16)&(body[:,1]>c[1]-.33)]
        u,i=np.unique(f[k],return_inverse=True); off=np.array([c[0],0,0])
        out.append((n,q)); np.savez_compressed(f'{folder}/{name}_{len(out):02d}.npz',v=v[u]-off,f=i.reshape(-1,3),uv=uv[k],card=np.unique(lf[k],return_inverse=True)[1],head=b-off,src=n)
        print(name,len(out),n,k.sum(),'cards',len(np.unique(lf[k])),'head',b.shape[0],(b-off).min(0).round(3),(b-off).max(0).round(3))
