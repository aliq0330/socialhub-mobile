"""gen/<id>_* -> the app's files: assets/avatars/faces/<id>.glb, _face.jpg, _skin.jpg (only where the skin is its own), _mask.png, and engine/faceModelLandmarks.ts"""
import sys,json,struct,base64; sys.path.insert(0,str(__import__('pathlib').Path(__file__).resolve().parents[1]))
import numpy as np
from PIL import Image
from scipy import ndimage
import face_map as fm,paint
OUT=fm.AVATARS/'faces';OUT.mkdir(exist_ok=True);PX=.22/512;blur=ndimage.gaussian_filter
ROUGH={'male':.45,'female':.65}
def glb(x,sex):
    d=np.load(f'gen/{x}_patch.npz');Q=d['Q'].astype('<f4');F=d['F'];N=d['N'];q=Q[F].astype(float)
    F=F[np.linalg.norm(np.cross(q[:,1]-q[:,0],q[:,2]-q[:,0]),axis=1)>1e-11]  # no triangles without an area
    # vertices in the order of use
    u,i=np.unique(F.ravel(),return_index=True);o=u[np.argsort(i)];rk=np.zeros(len(Q),int);rk[o]=np.arange(len(o));F=rk[F];Q,N=Q[o],N[o];J,W,UV=d['J'][o],d['W'][o],d['UV'][o]
    wq=np.floor(W*65535).astype(int);wq[np.arange(len(wq)),wq.argmax(1)]+=65535-wq.sum(1);J=np.where(wq>0,J,0)
    n=np.c_[np.round(np.clip(N,-1,1)*127),np.zeros(len(N))].astype('i1');uv=np.round(np.clip(UV,0,1)*65535).astype('<u2')
    raw=(fm.AVATARS/f'{sex}.glb').read_bytes();bj=json.loads(raw[20:20+struct.unpack('<I',raw[12:16])[0]]);doc,bin_=fm.ba.read_glb(fm.AVATARS/f'{sex}.glb');sk=dict(bj['skins'][0]);ibm=np.frombuffer(fm.ba.accessor_raw(doc,bin_,sk['inverseBindMatrices']),'<f4')
    nt=doc['accessors'][doc['meshes'][0]['primitives'][0]['indices']]['count']//3;fl=np.zeros(nt,np.uint8);fl[d['ids']]=1
    P=[(Q,5126,'VEC3',34962,{'min':[float(v) for v in Q.min(0)],'max':[float(v) for v in Q.max(0)]}),(n,5120,'VEC3',34962,{'normalized':True}),(uv,5123,'VEC2',34962,{'normalized':True}),(J.astype('u1'),5121,'VEC4',34962,{}),(wq.astype('<u2'),5123,'VEC4',34962,{'normalized':True}),(F.astype('<u2').reshape(-1),5123,'SCALAR',34963,{}),(ibm.reshape(-1,16),5126,'MAT4',None,{})]
    b=b'';bv=[];ac=[]
    for i,(a,ct,ty,tg,ex) in enumerate(P):
        b+=b'\0'*(-len(b)%4);v=dict(buffer=0,byteOffset=len(b),byteLength=a.nbytes)
        if tg: v['target']=tg
        if i==1: v['byteStride']=4
        bv.append(v);b+=a.tobytes();ac.append(dict(bufferView=i,componentType=ct,count=len(a),type=ty,**ex))
    b+=b'\0'*(-len(b)%4);sk['inverseBindMatrices']=6
    # the nodes only name the joints: the app binds the mesh to the body's own skeleton
    j=json.dumps(dict(asset=dict(version='2.0',generator='tools/avatars/faces'),extensionsUsed=['KHR_mesh_quantization'],extensionsRequired=['KHR_mesh_quantization'],scene=0,scenes=bj['scenes'],nodes=[{k:v for k,v in n.items() if k not in('translation','rotation','scale','matrix')} for n in bj['nodes']],skins=[sk],
      meshes=[dict(name=x,primitives=[dict(attributes=dict(POSITION=0,NORMAL=1,TEXCOORD_0=2,JOINTS_0=3,WEIGHTS_0=4),indices=5,material=0)],extras=dict(hidesBodyTriangles=dict(count=nt,mask=base64.b64encode(np.packbits(fl,bitorder='little').tobytes()).decode())))],
      materials=[dict(name=x,doubleSided=True,pbrMetallicRoughness=dict(metallicFactor=0,roughnessFactor=ROUGH[sex]))],buffers=[dict(byteLength=len(b))],bufferViews=bv,accessors=ac),separators=(',',':')).encode();j+=b' '*(-len(j)%4)
    (OUT/f'{x}.glb').write_bytes(struct.pack('<4sII',b'glTF',2,28+len(j)+len(b))+struct.pack('<I4s',len(j),b'JSON')+j+struct.pack('<I4s',len(b),b'BIN\0')+b)
    return Q.astype(float),N,len(F)
def spot(m):
    """the smallest ellipse of the box's proportions that holds the part inside 0.88 of it (the app draws the feature inside that ellipse)"""
    r,c=np.where(m);r0,c0=(r.min()+r.max())/2,(c.min()+c.max())/2;hr,hc=(r.max()-r.min())/2+1,(c.max()-c.min())/2+1;k=np.hypot((r-r0)/hr,(c-c0)/hc).max()/.88
    X,Y=fm.to_metres(c0,r0,0,1.765);return {'x':X,'y':Y,'halfWidth':hc*k*PX,'halfHeight':hr*k*PX}
def run(x):
    sex=x.split('_')[0];Q,N,nt=glb(x,sex);f=np.load(f'gen/{x}_feat.npz');X=paint.X
    pic=Image.open(f'gen/{x}_newface.png').convert('RGB');pic.save(OUT/f'{x}_face.jpg','JPEG',quality=93,optimize=True,subsampling=0);own=any(k in paint.CFG[x] for k in('beard','blush'))
    if own: Image.open(f'gen/{x}_newskin.png').convert('RGB').save(OUT/f'{x}_skin.jpg','JPEG',quality=91,optimize=True)
    brow=f['brow'];hard=ndimage.binary_dilation(brow>.35,iterations=1);eye=ndimage.binary_dilation((f['eye']>.04)|f['full'],iterations=2)&~hard;mouth=ndimage.binary_dilation((f['lip']>.05)|f['lips'],iterations=2)
    m=np.zeros((512,512,3));m[:,:,0]=np.maximum(f['iris'],f['lipm']);m[:,:,1]=blur(np.clip(brow*1.5,0,1),.5);m[:,:,2]=np.maximum(blur(eye.astype(float),1.),blur(mouth.astype(float),1.2))
    Image.fromarray((m.clip(0,1)*51).round().astype('u1')*5).save(OUT/f'{x}_mask.png',optimize=True)
    lum=np.asarray(pic).astype(float)@[.299,.587,.114]/255
    ir=(f['iris']>.9)&(lum>.10)&(lum<.68);e=[spot(m[:,:,2]*(paint.Y>1.72)*(X*s>0)>.02) for s in(-1,1)];b=[spot(m[:,:,1]*(X*s>0)>.02) for s in(-1,1)]
    for q in e: q['iris']=float(f['irisR'])
    mo=spot((m[:,:,2]*(paint.Y<1.72))>.02);mo['x']=0.;mo['y']=float(f['my']) if abs(mo['y']-float(f['my']))<.004 else mo['y']
    # the mouth's ellipse is centred on the line of the lips: grown to hold the part from there
    r,c=np.where((m[:,:,2]*(paint.Y<1.72))>.02);xx,yy=paint.X[r,c],paint.Y[r,c]-mo['y'];ax,ay=abs(xx).max(),abs(yy).max();k=np.hypot(xx/ax,yy/ay).max()/.88;mo['halfWidth'],mo['halfHeight']=ax*k,ay*k
    body=json.loads(fm.LANDMARKS_TS.read_text().split('FACE_LANDMARKS: Readonly<Record<Sex, FaceLandmarks>> = ')[1].rstrip().rstrip(';'))[sex]
    ey=(e[0]['y']+e[1]['y'])/2;nose,chin=landmarks(Q,N,mo['y'],body)
    lm={'view':body['view'],'frontZ':body['frontZ'],'eyes':e,'brows':b,'mouth':mo,'nose':nose,'chin':{**chin,'bottomY':body['chin']['bottomY']},'head':body['head'],
      'irisLuminance':float(lum[ir].mean()),'browLuminance':float((lum*(brow>.8)).sum()/(brow>.8).sum()),'skinLuminance':body['skinLuminance'],'lipLuminance':float((lum*f['lipm']).sum()/f['lipm'].sum()),'mouthSurface':surface(Q,mo['y'])}
    print(x,nt,'triangles;',{p.name.replace(x,''):p.stat().st_size//1024 for p in sorted(OUT.glob(x+'*'))},'KB; iris',round(lm['irisLuminance'],2),'brow',round(lm['browLuminance'],2),'lip',round(lm['lipLuminance'],2));return lm
def landmarks(Q,N,my,body):
    mid=abs(Q[:,0])<.012;z=mid&(Q[:,1]<body['head']['eyeY']-.01)&(Q[:,1]>my+.005);n=Q[z][Q[z][:,2].argmax()];c=mid&(Q[:,1]<my-.01)&(Q[:,1]>my-.08)&(N[:,2]>.2);C=Q[c];h=C[np.argmax(C[:,2]-.6*(C[:,1]-my))]
    return {'x':0.,'y':float(n[1]),'z':float(n[2])},{'x':0.,'y':float(h[1]),'z':float(h[2])}
def surface(Q,my):
    y=Q[:,1]-my;k=(abs(Q[:,0])<.044)&(y>-.028)&(y<.014)&(Q[:,2]>.02);A=np.c_[np.ones(k.sum()),Q[k,0]**2,y[k],y[k]**2];c=np.linalg.lstsq(A,Q[k,2],rcond=None)[0];return {'xx':float(c[1]),'y':float(c[2]),'yy':float(c[3])}
if __name__=='__main__':
    ids=list(paint.CFG);L={x:run(x) for x in ids};T=fm.LANDMARKS_TS.with_name('faceModelLandmarks.ts')
    T.write_text("""/**
 * GENERATED by tools/avatars/faces/export.py: do not edit by hand.
 *
 * Where the features of each face model are (see `faceLandmarks.ts`). View, head and the bottom of the chin are the body's own: the
 * skull and neck do not change.
 */
import type { FaceLandmarks } from './faceLandmarks.ts';
import type { FaceId } from './types.ts';

export const FACE_MODEL_LANDMARKS: Readonly<Record<FaceId, FaceLandmarks>> = """+json.dumps(fm.rounded(L),indent=2)+";\n")
