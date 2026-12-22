import sys,os,subprocess,base64,struct,hashlib; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from fitlib import *
HERE=os.path.dirname(os.path.abspath(__file__))
def corner_uv(a): 
    uv=a['vt'][a['ft']].copy(); uv[...,1]=1-uv[...,1]; return uv
def simplify(a,n):
    k=hashlib.md5(a['name'].encode()).hexdigest()[:8]+str(os.getpid()); p0=a['g']; uv=corner_uv(a)
    json.dump(dict(pos=p0.ravel().tolist(),faces=a['f'].ravel().tolist(),uv=uv.ravel().tolist()),open(f'{WORK}/{k}.json','w'))
    subprocess.run(['node','--no-warnings',f'{HERE}/simp.mjs',f'{WORK}/{k}.json',f'{WORK}/{k}o.json',str(n)],check=True); r=json.load(open(f'{WORK}/{k}o.json')); os.remove(f'{WORK}/{k}.json'); os.remove(f'{WORK}/{k}o.json')
    p=np.array(r['pos']).reshape(-1,3); f=np.array(r['faces']).reshape(-1,3); uv=np.array(r['uv']).reshape(-1,2); uv[:,1]=1-uv[:,1]
    a=dict(a); nn_=cKDTree(p0).query(p)[1]; a['W']=a['W'][nn_]; a['g0']=a['g0'][nn_]; a['g']=p; a['f']=f; a['vt']=uv; a['ft']=np.arange(len(uv)).reshape(-1,3); return a
def subdivide(p,a,alpha=.7):
    q,g,inv=weld(p,a['f']) if True else 0; N=vnormals(q,g)[inv]; f=a['f']; ft=a['ft']; vt=a['vt']; n=len(p); W=a['W']
    def mids(t,m):
        e=np.sort(np.concatenate([t[:,[0,1]],t[:,[1,2]],t[:,[2,0]]]),1); u,i=np.unique(e,axis=0,return_inverse=True); return u,m+i.ravel().reshape(3,-1).T
    u,mi=mids(f,n); A,B=p[u[:,0]],p[u[:,1]]; M=(A+B)/2; pa=M-N[u[:,0]]*((M-A)*N[u[:,0]]).sum(1,keepdims=True); pb=M-N[u[:,1]]*((M-B)*N[u[:,1]]).sum(1,keepdims=True)
    crease=((N[u[:,0]]*N[u[:,1]]).sum(1)>.5)[:,None]; M=np.where(crease,M*(1-alpha)+alpha*(pa+pb)/2,M)
    ut,mt=mids(ft,len(vt)); VT=np.r_[vt,(vt[ut[:,0]]+vt[ut[:,1]])/2]
    def four(t,m): return np.concatenate([np.stack([t[:,0],m[:,0],m[:,2]],1),np.stack([m[:,0],t[:,1],m[:,1]],1),np.stack([m[:,2],m[:,1],t[:,2]],1),m])
    b=dict(a); b['f']=four(f,mi); b['ft']=four(ft,mt); b['vt']=VT; b['W']=np.r_[W,(W[u[:,0]]+W[u[:,1]])/2]; return np.r_[p,M],b
def weld(p,f,tol=2e-5):
    k=np.round(p/tol).astype(np.int64); u,i=np.unique(k,axis=0,return_inverse=True); i=i.ravel(); q=np.zeros((len(u),3)); q[i]=p; f=i[f]; f=f[(f[:,0]!=f[:,1])&(f[:,1]!=f[:,2])&(f[:,0]!=f[:,2])]; return q,f,i
def skin(R,p,f,slot):
    B=R.B; n=len(p); nj=len(B.names); J=B.names.index
    remap=np.arange(nj)
    for i,nm in enumerate(B.names):
        m=re.match(r'(Left|Right)Hand(Thumb|Index|Middle|Ring|Pinky)\d',nm)
        if m: remap[i]=J(m[1]+'Hand')
    BW=np.zeros((len(B.pos),nj)); 
    for k in range(4): np.add.at(BW,(np.arange(len(B.pos)),remap[B.J[:,k]]),B.W[:,k])
    if slot=='hair':
        W=np.zeros((n,nj)); hy=B.jp['Head'][1]; ny=B.jp['Neck'][1]; sy=B.jp['Spine2'][1]; y=p[:,1]
        # stiff to the head down to the chin, then a soft hand-over to the upper back
        t=np.clip((hy-.03-y)/(hy-.03-sy),0,1); t=t*t*(3-2*t); W[:,J('Head')]=1-t; W[:,J('Neck')]=t*.35; W[:,J('Spine2')]=t*.65; return W
    q,g,inv=weld(p,f)
    if slot=='shoes':
        W=np.zeros((len(q),nj)); 
        for s,m in((q[:,0]>0,'Left'),(q[:,0]<=0,'Right')):
            a=J(m+'Foot'); b=J(m+'ToeBase'); ok=np.where(BW[:,a]+BW[:,b]>.7)[0]; d,i=cKDTree(B.pos[ok]).query(q[s],k=6); w=1/(d+2e-3); w/=w.sum(1,keepdims=True); X=(BW[ok][i]*w[...,None]).sum(1); Y=np.zeros_like(X); Y[:,[a,b]]=X[:,[a,b]]; W[s]=Y
            if q[:,1].max()>.32:  # the shaft of a high boot bends with the leg, not with the foot
                c=[J(m+x) for x in('UpLeg','Leg','Foot')]; ok=np.where(BW[:,c].sum(1)>.7)[0]; d,i=cKDTree(B.pos[ok]).query(q[s],k=6); w=1/(d+2e-3); w/=w.sum(1,keepdims=True); X=(BW[ok][i]*w[...,None]).sum(1); Z=np.zeros_like(X); Z[:,c]=X[:,c]; Z/=Z.sum(1,keepdims=True); k=np.clip((q[s][:,1:2]-.1)/.1,0,1); Y=Y/np.maximum(Y.sum(1,keepdims=True),1e-9); W[s]=Y*(1-k)+Z*k
    else:
        cp,d,fi=trimesh.proximity.closest_point(R.mesh,q); T=B.idx[fi]; b=np.clip(trimesh.triangles.points_to_barycentric(B.pos[T],cp),0,1); W=(BW[T]*b[...,None]).sum(1)
    e=np.concatenate([g[:,[0,1]],g[:,[1,2]],g[:,[2,0]]]); d,i=cKDTree(q).query(q,k=min(6,len(q))); j=np.repeat(np.arange(len(q)),i.shape[1]-1); m=d[:,1:].ravel()<.006; e=np.concatenate([e,e[:,::-1],np.stack([j[m],i[:,1:].ravel()[m]],1)]); e=np.unique(e,axis=0)
    A=sp.csr_matrix((np.ones(len(e)),(e[:,0],e[:,1])),shape=(len(q),)*2)+sp.eye(len(q)); A=sp.diags(1/np.asarray(A.sum(1)).ravel())@A
    for _ in range(3): W=A@W
    return W[inv]
def top4(W):
    i=np.argsort(-W,1)[:,:4]; w=np.take_along_axis(W,i,1); w/=w.sum(1,keepdims=True); q=np.floor(w*255).astype(int); q[:,0]+=255-q.sum(1); return i.astype(np.uint8),q.astype(np.uint8)
def dirs(n):
    i=np.arange(n); y=1-2*(i+.5)/n; r=np.sqrt(1-y*y); t=i*np.pi*(3-5**.5); return np.stack([np.cos(t)*r,y,np.sin(t)*r],1)
def rim(p,f):
    """How high a shoe may hide the leg: .2 for a shoe, just under the lowest point of its opening for a high boot."""
    if p[:,1].max()<=.32: return .2
    q,g,_=weld(p,f); E=np.sort(np.r_[g[:,[0,1]],g[:,[1,2]],g[:,[2,0]]],1); u,c=np.unique(E,axis=0,return_counts=True); y=q[np.unique(u[c==1]),1]; y=y[y>.55*p[:,1].max()]; return (np.percentile(y,4) if len(y) else p[:,1].max()-.1)-.02
def hides(R,p,f,slot,opt={}):
    B=R.B; n=len(B.pos); J=B.names.index; dom=np.array(B.names)[B.J[np.arange(n),B.W.argmax(1)]]; arm=np.array([bool(re.search('(Arm|Hand)',x)) for x in dom]); x,y,z=B.pos.T
    ax=B.jp['LeftArm'][0]
    allow={'top':~np.isin(dom,['LeftHand','RightHand'])&(np.abs(x)<(.7 if R.sex=='male' else .68)),'full':~np.isin(dom,['LeftHand','RightHand'])&(np.abs(x)<(.7 if R.sex=='male' else .68))&(bool(opt.get('feet'))|~np.isin(dom,['LeftFoot','LeftToeBase','RightFoot','RightToeBase'])),'bottom':~arm&~np.isin(dom,['LeftFoot','LeftToeBase','RightFoot','RightToeBase']),'shoes':y<rim(p,f),'hair':(dom=='Head')&((y>EYE[R.sex]+.035)|(z<B.jp['Head'][2]-.01))}[slot]
    reach={'full':opt.get('reach',.13),'top':.1,'bottom':.13,'shoes':.13 if p[:,1].max()>.32 else .09,'hair':.3}[slot]; margin={'full':.022,'top':.022,'bottom':.022,'shoes':.008,'hair':.035}[slot]
    m=trimesh.Trimesh(p,f,process=False); D=dirs(48); ids=np.where(allow)[0]; soft=slot in('top','bottom','full'); cosmin=.4 if soft else .2
    hit=np.zeros(len(ids)); tot=np.zeros(len(ids))
    for d in list(D)+[None]:
        c=np.ones(len(ids)) if d is None else B.nor[ids]@d; s=c>cosmin; o=B.pos[ids[s]]+B.nor[ids[s]]*.0005; dv=B.nor[ids[s]] if d is None else np.repeat(d[None],len(o),0)
        loc,ir,_=m.ray.intersects_location(o,dv,multiple_hits=False); h=np.zeros(len(o),bool); dd=np.linalg.norm(loc-o[ir],axis=1); h[ir[dd<reach]]=True; w=3 if d is None else 1; hit[s]+=h*w; tot[s]+=w
    back={'full':.014,'top':.014,'bottom':.014,'shoes':.03,'hair':0}[slot]; out=np.zeros(len(ids),bool)
    if back:
        loc,ir,_=m.ray.intersects_location(B.pos[ids]+B.nor[ids]*.0005,-B.nor[ids],multiple_hits=False); out[ir[np.linalg.norm(loc-B.pos[ids][ir],axis=1)<back]]=True
    r=np.where(out,1.,hit/tot); cov=np.zeros(n,bool); cov[ids]=r>(.8 if soft else opt.get('hide',.8) if slot=='shoes' else .97)
    if soft or (slot=='shoes' and opt.get('hide',.8)<1):
        # specks the rays escape through (a pocket's slit, the crotch, an armpit) close when the skin round them is covered
        t=cKDTree(B.pos[ids]); nb=t.query_ball_point(B.pos[ids],.03)
        for _ in range(3): c=cov[ids]; cov[ids]=c|np.array([c[q].mean()>.72 for q in nb])
    if soft and cov.any():
        # an island of bare skin inside the cloth (an armpit, the crook of an elbow, a clasp) is no opening: only skin joined to the rest of the body stays
        from scipy.sparse.csgraph import connected_components
        q_,g_,inv_=weld(B.pos,B.idx); cq=np.ones(len(q_),bool); np.logical_and.at(cq,inv_,cov); g2=g_[~cq[g_].any(1)]
        A_=sp.csr_matrix((np.ones(len(g2)*2),(np.r_[g2[:,0],g2[:,1]],np.r_[g2[:,1],g2[:,2]])),shape=(len(q_),)*2); _,l_=connected_components(A_,False); n_=np.bincount(l_); ext=np.zeros(len(n_))
        for a_ in range(3): lo_=np.full(len(n_),9.); hi_=np.full(len(n_),-9.); np.minimum.at(lo_,l_,q_[:,a_]); np.maximum.at(hi_,l_,q_[:,a_]); ext=np.maximum(ext,hi_-lo_)
        gm=trimesh.Trimesh(p,f,process=False).bounds; small=(ext<.11)[l_]&(~cq); near=cKDTree(p).query(q_)[0]<.05; cq|=small&near; al_=np.zeros(n,bool); al_[ids]=True; cov|=cq[inv_]&(al_|(near[inv_]&(slot in('top','full'))&(np.abs(x)<.68)))
    if slot in('top','full') and not opt.get('sleeveless'):
        ay=B.jp['LeftArm'][1]; pit=(np.abs(x)>ax-.05)&(np.abs(x)<ax+.075)&(y<ay+.0)&(y>ay-.18); cov|=pit&(cKDTree(p).query(B.pos)[0]<.05)
    margin=np.where(arm[cov]&(np.abs(x[cov])>ax+.05),.035,margin)
    if cov.any() and not cov.all(): d=cKDTree(B.pos[~cov]).query(B.pos[cov])[0]; k=np.where(cov)[0]; cov[k[d<margin]]=False
    if slot=='shoes' and opt.get('foot'): cov|=(y<opt['foot'])&allow
    fl=cov[B.idx].all(1); return fl
EYE={'female':1.75673,'male':1.75383}
def write(path,R,name,p,a,W,flags,look):
    # one vertex per (position, uv)
    # a triangle whose UVs are one point has no tangent: the normal map would draw it black, so its corners are spread a hair apart
    tu=a['vt'][a['ft']].copy(); d1=tu[:,1]-tu[:,0]; d2=tu[:,2]-tu[:,0]; dg=np.abs(d1[:,0]*d2[:,1]-d1[:,1]*d2[:,0])<2e-8; e_=.0015; tu[dg]+=np.array([[0,0],[e_,0],[0,e_]])*np.where(tu[dg].max(1)>.99,-1,1)[:,None,:]
    uv=tu.reshape(-1,2); uv[:,1]=1-uv[:,1]; fr=a['f'].ravel(); key=np.c_[fr,np.round(uv*2e4).astype(int)]; _,ix,inv=np.unique(key,axis=0,return_index=True,return_inverse=True); inv=inv.ravel()
    # vertex order by first use (better for the cache)
    o=np.argsort(ix); rk=np.empty_like(o); rk[o]=np.arange(len(o)); ix=ix[o]; inv=rk[inv]; src=fr[ix]; UV=uv[ix]
    q,g,wi=weld(p,a['f']); N=vnormals(q,g)[wi]; N2=vnormals(p,a['f']); fl_=(N*N2).sum(1)<.25; N[fl_]=N2[fl_]; N=N[src]
    # two faces back to back cancel out: a zero normal is drawn black, so such a corner takes the normal of its own triangle
    z_=np.linalg.norm(N,axis=1)<.5
    if z_.any(): T_=p[a['f']]; F_=np.cross(T_[:,1]-T_[:,0],T_[:,2]-T_[:,0]); F_/=np.linalg.norm(F_,axis=1)[:,None]+1e-12; N[z_]=F_[ix[z_]//3]; N[np.linalg.norm(N,axis=1)<.5]=[0,0,1]
    ji,wq=top4(W[src]); idx=inv.astype(np.uint16 if len(ix)<65535 else np.uint32); V=p[src].astype(np.float32)
    nb=np.c_[np.clip(np.round(N*127),-127,127).astype(np.int8),np.zeros(len(N),np.int8)]
    shift=np.floor(UV.min(0)+1e-6); UV=UV-shift
    if UV.max()<=1.0001 and UV.min()>=-1e-4: ut=(np.clip(UV,0,1)*65535).round().astype(np.uint16); uc=(5123,True)
    else: ut=UV.astype(np.float32); uc=(5126,False)
    raw=open(f'{REPO}/assets/avatars/{R.sex}.glb','rb').read(); n=struct.unpack('<I',raw[12:16])[0]; bj=json.loads(raw[20:20+n]); _,acc=glb(f'{REPO}/assets/avatars/{R.sex}.glb'); sk=dict(bj['skins'][0]); ibm=acc(sk['inverseBindMatrices']).astype(np.float32)
    P=[(V,5126,'VEC3',34962,{'min':V.min(0).tolist(),'max':V.max(0).tolist()}),(nb,5120,'VEC3',34962,{'normalized':True}),(ut,uc[0],'VEC2',34962,{'normalized':True} if uc[1] else {}),(ji,5121,'VEC4',34962,{}),(wq,5121,'VEC4',34962,{'normalized':True}),(idx,5123 if idx.dtype==np.uint16 else 5125,'SCALAR',34963,{}),(ibm,5126,'MAT4',None,{})]
    b=b'';bv=[];ac=[]
    for i,(x,ct,ty,tg,ex) in enumerate(P):
        b+=b'\0'*(-len(b)%4); v=dict(buffer=0,byteOffset=len(b),byteLength=x.nbytes); 
        if tg: v['target']=tg
        if i==1: v['byteStride']=4
        bv.append(v); b+=x.tobytes(); ac.append(dict(bufferView=i,componentType=ct,count=len(x),type=ty,**ex))
    b+=b'\0'*(-len(b)%4); sk['inverseBindMatrices']=6; nt=len(R.B.idx); mask=base64.b64encode(np.packbits(flags,bitorder='little').tobytes()).decode()
    d=dict(asset=dict(version='2.0',generator='tools/free-clothes'),extensionsUsed=['KHR_mesh_quantization'],extensionsRequired=['KHR_mesh_quantization'],scene=0,scenes=bj['scenes'],nodes=bj['nodes'],skins=[sk],meshes=[dict(name=name,primitives=[dict(attributes=dict(POSITION=0,NORMAL=1,TEXCOORD_0=2,JOINTS_0=3,WEIGHTS_0=4),indices=5,material=0)],extras=dict(hidesBodyTriangles=dict(count=nt,mask=mask),garmentLook=look))],
      materials=[dict(name=name,doubleSided=True,pbrMetallicRoughness=dict(baseColorFactor=[1,1,1,1],metallicFactor=look['metalness'],roughnessFactor=look['roughness']))],buffers=[dict(byteLength=len(b))],bufferViews=bv,accessors=ac)
    j=json.dumps(d,separators=(',',':')).encode(); j+=b' '*(-len(j)%4); open(path,'wb').write(struct.pack('<4sII',b'glTF',2,28+len(j)+len(b))+struct.pack('<I4s',len(j),b'JSON')+j+struct.pack('<I4s',len(b),b'BIN\0')+b); return len(ix),len(idx)//3
def srgb2lin(x): return np.where(x<=.04045,x/12.92,((x+.055)/1.055)**2.4)
def recolour(im,opt,used):
    """tint: '#rrggbb' - the picture's own light and dark (its folds, stitches, weave) kept, its colour replaced."""
    x=np.asarray(im.convert('RGB')).astype(float)/255
    if opt.get('tint'):
        c=np.array([int(opt['tint'][i:i+2],16) for i in(1,3,5)])/255; l=x@[.3,.59,.11]; m=max(np.median(l[used]),.04); r=np.clip(l/m,0,3); k=opt.get('contrast',.8); r=1+(r-1)*k; y=np.clip(c*np.clip(r,.25,1.6)[...,None],0,1); mix=opt.get('mix',1.); mk=np.full(x.shape[:2],mix)
        if opt.get('satmin'): sa=(x.max(2)-x.min(2))/np.maximum(x.max(2),1e-3); mk=mix*np.clip((sa-opt['satmin'])/.12+.5,0,1)
        x=x*(1-mk[...,None])+y*mk[...,None]
    if opt.get('floor') and not opt.get('ramp'):
        c=np.array([int(opt['floor'][i:i+2],16) for i in(1,3,5)])/255; k=np.clip((.2-x@[.3,.59,.11])/.08,0,1)[...,None]; x=x*(1-k)+c*k
    if opt.get('median'):
        from PIL import ImageFilter; x=np.asarray(Image.fromarray((np.clip(x,0,1)*255).astype(np.uint8)).filter(ImageFilter.MedianFilter(opt['median'])))/255.
    if opt.get('ramp'):
        lo,hi=[np.array([int(c[i:i+2],16) for i in(1,3,5)])/255 for c in opt['ramp']]; l=x@[.3,.59,.11]; a,b=np.percentile(l[used],opt.get('pct',(5,95))); t=np.clip((l-a)/max(b-a,1e-3),0,1)[...,None]; x=lo+(hi-lo)*t
    if opt.get('floor') and opt.get('ramp'):
        c=np.array([int(opt['floor'][i:i+2],16) for i in(1,3,5)])/255; x=np.maximum(x,c)
    if opt.get('gain'): x=np.clip(x*opt['gain'],0,1)
    if opt.get('sat') is not None: l=(x@[.3,.59,.11])[...,None]; x=np.clip(l+(x-l)*opt['sat'],0,1)
    return Image.fromarray((x*255+.5).astype(np.uint8))
def usedmask(a,S):
    from PIL import ImageDraw
    m=Image.new('L',(S,S)); d=ImageDraw.Draw(m); uv=a['vt'][a['ft']].copy(); uv[...,1]=1-uv[...,1]; uv=(uv-np.floor(uv.mean(1,keepdims=True)))*S
    for t in uv: d.polygon([tuple(x) for x in t],fill=255,outline=255)
    return m
def bleed(im,al):
    """colour under transparent texels: taken from the nearest opaque ones, so no halo appears at the cut edge"""
    from scipy.ndimage import distance_transform_edt as edt
    x=np.asarray(im.convert('RGB')); k=np.asarray(al)>150
    if not k.any() or k.all(): return im
    i=edt(~k,return_distances=False,return_indices=True); return Image.fromarray(x[i[0],i[1]])
def pictures(a,out,opt,slot):
    S=opt.get('size',1024 if slot in('top','bottom','full') else 512); SN=opt.get('nsize',512); t=opt.get('tex') or a['mat'].get('diffuseTexture'); um=usedmask(a,S); used=np.asarray(um)>0; al=None
    if t: im=Image.open(os.path.join(a['dir'],t)).convert('RGBA').resize((S,S),Image.LANCZOS)
    else:
        c=[float(v) for v in a['mat'].get('diffuseColor','.8 .8 .8').split()]; im=Image.new('RGBA',(S,S),tuple(int(v*255) for v in c)+(255,))
    A=im.getchannel('A'); av=np.asarray(A)[used]
    if av.size and (av<128).mean()>.004 and not opt.get('noalpha'): al=A; im=bleed(im,A)
    if al is None and not opt.get('keepbg'):
        from scipy.ndimage import binary_dilation; z=binary_dilation(used,iterations=6); x=np.asarray(im.convert('RGB')).copy(); x[~z]=x[used].mean(0) if used.any() else 128; im=Image.fromarray(x).convert('RGBA')
    im=recolour(im,opt,used&(np.asarray(A)>150)); q=86
    def save(i,p,lim):
        q=86
        while True:
            i.save(p,quality=q,optimize=True,subsampling=0 if q>80 else 2)
            if os.path.getsize(p)<lim or q<50: return
            q-=6
    save(im.convert('RGB'),out+'_base.jpg',opt.get('maxkb',170)*1024)
    nt=a['mat'].get('normalmapTexture') if opt.get('normal',True) else None
    if nt and os.path.exists(os.path.join(a['dir'],nt)):
        x=np.asarray(Image.open(os.path.join(a['dir'],nt)).convert('RGB').resize((SN,SN),Image.LANCZOS)).astype(float); x[...,1]=255-x[...,1]; k=opt.get('nk',1.); x=128+(x-128)*[k,k,1]; save(Image.fromarray(np.clip(x,0,255).astype(np.uint8)),out+'_normal.jpg',90*1024)
    else: Image.new('RGB',(64,64),(128,128,255)).save(out+'_normal.jpg',quality=90)
    if al is not None: al.save(out+'_alpha.png',optimize=True)
    elif os.path.exists(out+'_alpha.png'): os.remove(out+'_alpha.png')
    return al is not None
def layered(R,p,e,rounds=5,rad=.014):
    p=p.copy()
    for r in range(rounds):
        g,nn,_=gap(R,p); need=np.maximum(0,e-g)
        if need.max()<3e-4: break
        nb=cKDTree(p).query_ball_point(p,rad); s=np.array([need[q].max() for q in nb]); s=np.array([s[q].mean() for q in nb]); d=np.array([nn[q].mean(0) for q in nb]); d/=np.linalg.norm(d,axis=1)[:,None]+1e-9; p+=d*s[:,None]
    return p
def closeseams(p,f,tol=.006):
    q,g,inv=weld(p,f); E=np.sort(np.r_[g[:,[0,1]],g[:,[1,2]],g[:,[2,0]]],1); u,c=np.unique(E,axis=0,return_counts=True); b=u[c==1]; v=np.unique(b)
    if len(v)<4: return p
    nbr={int(x):{int(x)} for x in v}
    for x,y in b: nbr[int(x)].add(int(y)); nbr[int(y)].add(int(x))
    far={x:set().union(*[nbr[y] for y in nbr[x]]) for x in nbr}; t=cKDTree(q[v]); best={}
    for i,l in enumerate(t.query_ball_point(q[v],tol)):
        x=int(v[i]); l=[int(v[j]) for j in l if int(v[j]) not in far[x]]
        if l: best[x]=min(l,key=lambda y:np.linalg.norm(q[x]-q[y]))
    q=q.copy(); n=0
    for x,y in best.items():
        if best.get(y)==x and x<y: q[x]=q[y]=(q[x]+q[y])/2; n+=1
    m=set(best); q0=q.copy()
    for x,y in best.items():
        if np.linalg.norm(q[x]-q[y])>1e-7 and best.get(y)!=x: q[x]=q0[y]
    return q[inv]
def subset(a,keep):
    f=a['f'][keep]; ft=a['ft'][keep]; u,i=np.unique(f,return_inverse=True); a=dict(a); a['f']=i.reshape(-1,3); a['ft']=ft; a['g']=a['g'][u]; a['g0']=a['g0'][u]; a['W']=a['W'][u]; return a
def build(sex,slot,name,id_,opt={},outdir='q'):
    R=reg(sex); a=load(name,sex)
    if opt.get('part'): a=opt['part'](a) if callable(opt['part']) else PARTS[opt['part']](a)
    lim=opt.get('tris',{'hair':9500,'full':9500}.get(slot,7000))
    if len(a['f'])>lim*1.05: a=simplify(a,lim)
    p=transport(R,a,kind=slot,smooth=opt.get('smooth',(.2 if sex=='male' else .07) if slot=='shoes' else .02))
    if opt.get('scale'): c=p.mean(0); p=(p-c)*np.array(opt['scale'])+c
    if opt.get('move'): p=p+np.array(opt['move'])
    if opt.get('len'): y0=opt.get('len_from',{'top':1.36,'full':1.36,'bottom':.9}.get(slot,1.6)); m=p[:,1]<y0; p[m,1]=y0-(y0-p[m,1])*opt['len']
    while len(a['f'])<opt.get('subd',1900): p,a=subdivide(p,a)
    e=np.full(len(p),opt.get('ease',{'full':.007,'top':.007,'bottom':.005,'shoes':.001,'hair':.004}[slot])); t=cKDTree(R.B.pos)
    def env(kind,add,cap):
        f_=f'{WORK}/env_{kind}_{sex}.npy'
        if not os.path.exists(f_): return
        E=np.load(f_); x=np.minimum(E[t.query(p,k=3)[1]].max(1),cap); np.maximum(e,np.where(x>0,x+add,0),out=e)
    if slot=='top' and not opt.get('tucked'): env('bottom',.004,.02)
    if slot in('bottom','full') and not opt.get('slim'): env('shoes',.008,.034)
    if slot=='hair': m=p[:,1]<R.B.jp['Neck'][1]+.05; e[m]=opt.get('back',.03)
    if slot=='shoes':
        lo=p[:,1].min(); y1=.03; m=p[:,1]<y1
        if lo<-.012: p[m,1]=y1-(y1-p[m,1])*(y1+.012)/(y1-lo)
    g0=gap(R,p)[0]
    if slot=='bottom':
        # a waistband sits close, so that a top falls over it without a flare
        g,nn,_=gap(R,p); k=np.clip((p[:,1]-1.0)/.08,0,1); lim=.011; g2=np.where(g>0,lim*(1-np.exp(-g/lim)),g); p=p-nn*((g-g2)*k)[:,None]
        if opt.get('slim'): g,nn,_=gap(R,p); k=np.clip((.3-p[:,1])/.06,0,1); g2=np.where(g>0,.006*(1-np.exp(-g/.006)),g); p=p-nn*((g-g2)*k)[:,None]
    if slot=='shoes':
        up=p[:,1]>.055; e=np.where(up,np.where((p[:,1]>.11)&(p[:,1].max()>.19),.011,.002),-1); p=pushout(R,p,a['f'],e,alpha=4)
    elif slot=='hair': p=pushout(R,p,a['f'],e,alpha=opt.get('alpha',.6))
    else: p=closeseams(pushout(R,layered(R,p,e),a['f'],e,alpha=opt.get('alpha',.6)),a['f'],opt.get('seam',.006))
    g=gap(R,p)[0]
    W=skin(R,p,a['f'],slot); fl=hides(R,p,a['f'],slot,opt); look=dict(wrap='clamp',roughness=opt.get('rough',{'shoes':.6,'hair':.7}.get(slot,.88)),metalness=0)
    uv=a['vt'][a['ft']]; 
    if (uv.max()>1.001 or uv.min()<-.001): look['wrap']='repeat'
    if slot in('bottom','full') and p[:,1].min()<.2 and not opt.get('slim'):
        # a long loose leg: whatever a boot has above its hem is not drawn (runtime/bodyMask.ts, clipAbove)
        q_,g_,_i=weld(p,a['f']); E_=np.sort(np.r_[g_[:,[0,1]],g_[:,[1,2]],g_[:,[2,0]]],1); u_,c_=np.unique(E_,axis=0,return_counts=True); yy=q_[np.unique(u_[c_==1]),1]; yy=yy[yy<p[:,1].min()+.09]; look['hem']=round(float(np.percentile(yy,90)) if len(yy) else float(p[:,1].min()+.03),3)
    o=f'{outdir}/{id_}'; al=pictures(a,o,opt,slot)
    if al: look['alphaTest']=opt.get('cut',.4)
    nv,nt=write(o+'.glb',R,id_,p,a,W,fl,look)
    kb=sum(os.path.getsize(x) for x in glob.glob(o+'.glb')+glob.glob(o+'_base.jpg')+glob.glob(o+'_normal.jpg')+glob.glob(o+'_alpha.png'))//1024
    np.savez(f'{outdir}/{id_}.npz',p=p,f=a['f'],g=g)
    return al,f"{id_} v{nv} t{nt} in {np.mean(g0<0):.2f}->{(g<0).sum()} gap {np.median(g)*1000:.0f}/{np.percentile(g,95)*1000:.0f}mm y {p[:,1].min():.2f}-{p[:,1].max():.2f} x{abs(p[:,0]).max():.2f} hid {fl.mean():.2f} {kb}KB {'alpha' if al else ''} {look['wrap']}"
def comps(a):
    from scipy.sparse.csgraph import connected_components
    q,g,inv=weld(a['g'],a['f']); f=inv[a['f']]; n=len(q); A=sp.csr_matrix((np.ones(len(f)*2),(np.r_[f[:,0],f[:,1]],np.r_[f[:,1],f[:,2]])),shape=(n,n)); _,l=connected_components(A,False); return l[f[:,0]]
def split(a,kind):
    l=comps(a); y=a['g'][a['f']][...,1].mean(1); keep=np.ones(len(l),bool); xm=a['g'][a['f']][...,0].mean(1); big=max(np.bincount(l))
    for c in np.unique(l):
        m=l==c; lo,hi=y[m].min(),y[m].max(); mid=(lo+hi)/2
        leg=mid<.86 if hi<1.1 else False
        if kind=='up' and leg: keep[m]=False
        if kind=='down' and not leg: keep[m]=False
        if kind=='upnocuff' and (leg or (hi-lo<.12 and np.abs(xm[m]).min()>.4)): keep[m]=False
        if kind=='nosock2' and hi-y.min()>.17: keep[m]=False
        if kind=='nosock' and lo>.028 and hi>.16: keep[m]=False
    return subset(a,keep)
def uvsplit(a,up):
    from scipy.sparse.csgraph import connected_components
    f=a['ft']; n=len(a['vt']); A=sp.csr_matrix((np.ones(len(f)*2),(np.r_[f[:,0],f[:,1]],np.r_[f[:,1],f[:,2]])),shape=(n,n)); _,l=connected_components(A,False); l=l[f[:,0]]; y=a['g'][a['f']][...,1].mean(1); keep=np.zeros(len(l),bool)
    for c in np.unique(l): m=l==c; keep[m]=(y[m].mean()>1.02)==up
    return subset(a,keep)
PARTS={k:(lambda a,k=k:split(a,k)) for k in('up','down','nosock','nosock2','upnocuff')}; PARTS['uvup']=lambda a:uvsplit(a,True); PARTS['uvdown']=lambda a:uvsplit(a,False)
CAMS={'full':[dict(az=20,y=.95,d=4.8),dict(az=200,y=.95,d=4.8)],'top':[dict(az=20,at='chest',d=2.9),dict(az=200,at='chest',d=2.9)],'bottom':[dict(az=20,y=.55,d=3.4),dict(az=200,y=.55,d=3.4)],'shoes':[dict(az=35,el=20,at='feet',d=1.5),dict(az=100,el=8,at='feet',d=1.5)],'hair':[dict(az=20,at='head',d=1.7,dy=.02),dict(az=150,at='head',d=1.7,dy=.02)]}
def item(o): 
    it=dict(glb=f'/w/{o}.glb',base=f'/w/{o}_base.jpg',normal=f'/w/{o}_normal.jpg')
    if os.path.exists(f'{o}_alpha.png'): it['alpha']=f'/w/{o}_alpha.png'
    return it
def job(j):
    import traceback
    try: return j,build(*j)
    except Exception as x: return j,(None,f'FAIL {j[:3]} {x!r} '+' | '.join(traceback.format_exc().splitlines()[-5:-1]))
def batch(jobs):
    from concurrent.futures import ProcessPoolExecutor
    with ProcessPoolExecutor(4) as ex: return list(ex.map(job,jobs))
