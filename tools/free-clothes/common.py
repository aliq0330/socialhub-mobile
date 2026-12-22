import json,struct,numpy as np,re
import os
# The work folder is the current folder (outside the repository): packs/ (the unpacked asset packs), and everything built from them.
WORK=os.getcwd(); REPO=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
D=os.environ.get('MAKEHUMAN_DATA','')  # makehuman/data of a MakeHuman checkout (read only; reg.py needs it)
CT={5121:np.uint8,5123:np.uint16,5125:np.uint32,5126:np.float32,5120:np.int8,5122:np.int16}; NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
def glb(path):
    d=open(path,'rb').read(); n=struct.unpack('<I',d[12:16])[0]; j=json.loads(d[20:20+n]); b=d[28+n:]
    def acc(i):
        a=j['accessors'][i]; v=j['bufferViews'][a['bufferView']]; o=v.get('byteOffset',0)+a.get('byteOffset',0); c=NC[a['type']]; t=CT[a['componentType']]
        s=v.get('byteStride'); 
        if s and s!=c*t().itemsize:
            raw=np.frombuffer(b,np.uint8,offset=o,count=s*(a['count']-1)+c*t().itemsize); r=np.stack([np.frombuffer(raw[k*s:k*s+c*t().itemsize].tobytes(),t) for k in range(a['count'])])
        else: r=np.frombuffer(b,t,offset=o,count=a['count']*c).reshape(-1,c)
        return r
    return j,acc
class Body: pass
def body(sex):
    j,acc=glb(f'{REPO}/assets/avatars/{sex}.glb'); p=j['meshes'][0]['primitives'][0]; A=p['attributes']; B=Body(); B.sex=sex
    B.pos=acc(A['POSITION']).astype(float); B.nor=acc(A['NORMAL']).astype(float); B.idx=acc(p['indices']).reshape(-1,3).astype(int)
    B.J=acc(A['JOINTS_0']).astype(int); B.W=acc(A['WEIGHTS_0']).astype(float)
    if acc(A['WEIGHTS_0']).dtype!=np.float32: B.W/=np.iinfo(acc(A['WEIGHTS_0']).dtype).max
    sk=j['skins'][0]; ibm=acc(sk['inverseBindMatrices']).reshape(-1,4,4).transpose(0,2,1).astype(float)
    B.names=[j['nodes'][i]['name'].split(':')[-1] for i in sk['joints']]; B.jp={n:np.linalg.inv(m)[:3,3] for n,m in zip(B.names,ibm)}
    return B
def vnormals(v,f):
    n=np.zeros_like(v); fn=np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]])
    for k in range(3): np.add.at(n,f[:,k],fn)
    return n/np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-12)
def obj(path):
    v=[];vt=[];f=[];ft=[];g=[];cur='';groups=[]
    for line in open(path,errors='ignore'):
        s=line.split()
        if not s: continue
        if s[0]=='v': v.append([float(x) for x in s[1:4]])
        elif s[0]=='vt': vt.append([float(x) for x in s[1:3]])
        elif s[0]=='g': cur=' '.join(s[1:])
        elif s[0]=='f':
            a=[x.split('/') for x in s[1:]]; vi=[int(x[0])-1 for x in a]; ti=[int(x[1])-1 if len(x)>1 and x[1] else -1 for x in a]
            for k in range(1,len(vi)-1):
                f.append([vi[0],vi[k],vi[k+1]]); ft.append([ti[0],ti[k],ti[k+1]]); groups.append(cur)
    return np.array(v),np.array(vt) if vt else np.zeros((1,2)),np.array(f),np.array(ft),np.array(groups)
