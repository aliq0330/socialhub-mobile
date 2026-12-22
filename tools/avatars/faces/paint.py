"""The painted parts of a generated front picture (it is pixel-aligned with the reference render): eyes, brows, lips, iris."""
import sys,json; sys.path.insert(0,str(__import__('pathlib').Path(__file__).resolve().parents[1]))
import numpy as np
from PIL import Image,ImageFilter
from scipy import ndimage
import face_map as fm
A=str(__import__('pathlib').Path(__file__).resolve().parents[3])+'/assets/avatars/'
N=512;rr,cc=np.mgrid[0:N,0:N];X=(cc+.5)/N*.22-.11;Y=1.765+.11-(rr+.5)/N*.22
CFG=json.load(open(__import__('pathlib').Path(__file__).with_name('faces.json')))
blur=ndimage.gaussian_filter
def view(im):  # crop of the 0.34 m picture (centre y 1.755) to the app's 0.22 m face view (centre y 1.765)
    W=im.size[0];s=W/.34;x0=(.17-.11)*s;y0=(1.755+.17-(1.765+.11))*s
    return np.asarray(im.convert('RGB').transform((N,N),Image.AFFINE,(.22*s/N,0,x0,0,.22*s/N,y0),Image.BICUBIC)).astype(float)
def fill(im,hole):
    """skin under a hole; solved at half size (fast), then a short relaxation at full size"""
    h2=ndimage.binary_dilation(hole,iterations=1)[::2,::2];s=np.stack([ndimage.zoom(fm.inpaint(im[::2,::2],h2,rounds=350)[:,:,c],2,order=1) for c in range(3)],2)
    o=np.where(hole[:,:,None],s,im);k=np.array([[0,1,0],[1,0,1],[0,1,0]])/4
    for _ in range(25):
        for c in range(3): o[:,:,c]=np.where(hole,ndimage.convolve(o[:,:,c],k,mode='nearest'),o[:,:,c])
    return o
def body(sex):
    rd=lambda n:np.asarray(Image.open(A+sex+n).convert('RGB')).astype(float)
    m=np.asarray(Image.open(A+sex+'_face_mask.png')).astype(float)/255
    return rd('_face.jpg'),rd('_face_skin.jpg'),ndimage.binary_dilation(m[:,:,1:3].max(2)>.15,iterations=6)
def big(mask,least):
    lab,n=ndimage.label(mask);sz=ndimage.sum(mask,lab,range(1,n+1));return lab,[i+1 for i in range(n) if sz[i]>least],sz
def soft(a,b,x): t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)
def even(m,s): return blur(m.astype(float),s)>.5  # an even outline
def iris_fit(lum,z):
    """the circle whose left and right arcs run best along the step from the white of the eye to the iris"""
    r0,c0=np.where(z);L=blur(lum,1.);ang=np.radians(np.r_[np.arange(-38,39,4),180+np.arange(-38,39,4)]);best=(-1,)
    for r in np.arange(15,38,1.):
        for cy in np.arange(r0.min(),r0.max()+1,1.5):
            for cx in np.arange(c0.min()+r*.7,c0.max()-r*.7+1,1.5):
                a=ndimage.map_coordinates(L,[cy+(r+2)*np.sin(ang),cx+(r+2)*np.cos(ang)],order=0);b=ndimage.map_coordinates(L,[cy+(r-2)*np.sin(ang),cx+(r-2)*np.cos(ang)],order=0)
                g=np.clip(a-b,0,90)*(a>120);h=min(g[:20].mean(),g[20:].mean());v=(h+.5*g.mean())*(1+.004*r)
                if v>best[0]: best=(v,cy,cx,r)
    return best
def features(x):
    sex=x.split('_')[0];c=CFG[x];gen=np.maximum(view(Image.open(f'gen/{x}_img.png')),2);my=c['mouth'][1];man=sex=='male'
    lum=gen@[.299,.587,.114]
    up=(abs(X)<.079)&(abs(X)>.012)&(Y>1.732)&(Y<1.800)
    lowz=(X/.040)**2+((Y-my)/np.where(Y>my,.0125,c.get('low',.0105 if man else .0135)))**2<1
    sk=fill(gen,up|lowz);dif=np.linalg.norm(gen-sk,axis=2)
    hb=np.zeros((N,N),bool);he=hb.copy()
    for s in(-1,1):   # two strong parts per side: the upper one is the brow
        z=up&(X*s>0)
        for thr in(60,75,90,110,130):
            lab,ids,sz=big(z&(dif>thr),350)
            if len(ids)>=2: break
        ids=sorted(ids,key=lambda i:-sz[i-1])[:2];assert len(ids)==2,(x,s,ids)
        ids.sort(key=lambda i:rr[lab==i].mean());
        for i,m,k in((0,hb,.6),(1,he,.3)):   # without the shade that hangs on to them
            q=(lab==ids[i])&(dif>max(45,k*np.quantile(dif[lab==ids[i]],.85)));l2,i2,z2=big(q,0);m|=l2==1+int(np.argmax(z2))
    full=np.zeros((N,N),bool)
    for s in(-1,1): full|=ndimage.binary_fill_holes(ndimage.binary_closing(he&(X*s>0),iterations=4))
    satr=(gen.max(2)-gen.min(2))/gen.max(2);white=(satr<.15)&(lum>150)&up&(ndimage.distance_transform_edt(~full)<16)&(ndimage.distance_transform_edt(~hb)>5)
    lab,ids,_=big(white,25);white=np.isin(lab,ids)
    for s in(-1,1): z=X*s>0;full|=ndimage.binary_fill_holes(ndimage.binary_closing((full|white)&z,iterations=3))
    # skin with its real local shade round the features: only their own pixels are filled
    sk2=fill(gen,ndimage.binary_dilation(hb,iterations=5)|((ndimage.distance_transform_edt(~full)<10)&up)|lowz);d2=np.linalg.norm(gen-sk2,axis=2)
    db,de=ndimage.distance_transform_edt(~hb),ndimage.distance_transform_edt(~full)
    ba=np.clip((d2-16)/30,0,1)*np.clip((6.5-db)/2.5,0,1)*(db<=de)
    ea=np.clip((d2-10)/18,0,1)*up*np.clip((10-de)/4,0,1)*(1-np.clip(ba*3,0,1))*np.clip((db-1)/4,0,1);ea=np.maximum(ea,full*(1-ba))
    lab,ids,_=big(ea>.1,250);ea*=ndimage.binary_dilation(np.isin(lab,ids),iterations=2)
    # lips
    red=blur((gen[:,:,0]/gen[:,:,1])/(sk[:,:,0]/sk[:,:,1])-1,1.2);dark=blur((sk@[.299,.587,.114]-lum)/255,.6)
    lo,hi=c.get('lip',(.045,.05) if man else (.07,.09));l=np.clip((red-lo)/hi,0,1)*lowz
    line=np.clip((dark-.10)/.10,0,1)*(abs(Y-my)<.006)*(abs(X)<.036);l=np.maximum(l,line)
    lab,n=ndimage.label(l>.3);k=1+int(np.argmax(ndimage.sum(l,lab,range(1,n+1))));l*=ndimage.binary_dilation(lab==k,iterations=3)
    lipcore=lab==k
    if man:   # a man's mouth is a line: the lip shape for a lip colour follows it
        cols=np.where(lipcore.any(0))[0];cols=np.arange(cols.min(),cols.max()+1);w=np.clip((sk@[.299,.587,.114]-lum),0,None)*ndimage.binary_dilation(lipcore,iterations=2)
        wc=w[:,cols]**3;yc=(wc*rr[:,cols]).sum(0)/np.maximum(wc.sum(0),1e-6);p=np.polyfit(cols-255.5,yc,4,w=np.minimum(wc.sum(0),np.median(wc.sum(0))));half=(cols.max()-cols.min()+1)/2
        xn=(cc-255.5)/half;cur=np.polyval(p,np.clip(cc-255.5,-half,half));ins=np.clip(1-xn**2,0,1)
        lips=(cur-rr<=.17*half*ins**.7*(1-.18*np.exp(-(xn/.15)**2)))&(rr-cur<=.27*half*ins**.55)&(abs(xn)<1)
    else: lips=ndimage.binary_fill_holes(ndimage.binary_closing(lipcore,iterations=2))
    lips=even(lips,2.);lipm=blur(lips.astype(float),1.3)
    if not man: l=np.maximum(l,lipm*.0)
    ea,ba,la=blur(ea,.7),blur(ba,.6),blur(l,.7)
    # the iris: one size for both eyes
    iris=np.zeros((N,N));fits=[iris_fit(lum,full&(X*s>0)) for s in(-1,1)];R=max(f[3] for f in fits)+.5
    for s,f in zip((-1,1),fits): iris=np.maximum(iris,np.clip(R+.5-np.hypot(rr-f[1],cc-f[2]),0,1)*(full&(X*s>0)))
    return dict(gen=gen,skin=sk,skin2=sk2,eye=ea,brow=ba,lip=la,lipm=lipm,lips=lips,full=full,iris=iris,irisR=R*.22/N,lum=lum,my=my,zone=ndimage.binary_dilation(hb|full,iterations=8)|lowz)
def albedo(x,f,dist,nz):
    """(face picture, its bare skin): the painted parts laid on the body's own skin; dist (view-sized, metres): how far a pixel is inside the patch"""
    sex=x.split('_')[0];c=CFG[x];face,skin,old=body(sex);ref=np.maximum(view(Image.open(f'ref/{sex}.png')),2);gen=f['gen'];lum=lambda q:q@[.299,.587,.114]
    rb=np.maximum(fill(ref,old),2);m=old&(np.linalg.norm(ref-rb,axis=2)>60)
    # tone curve of the render, measured on the avatar's own painted eyes and brows
    g=float(np.clip(np.median(np.log(np.clip(face[m],4,255)/skin[m]).sum(1)/np.minimum(np.log(np.clip(ref[m],4,255)/rb[m]).sum(1),-.05)),.7,1.4))
    inside=soft(.003,.016,dist)
    if c.get('beard') or c.get('blush'):
        # what the new skin has over the old one: stubble (darker), a blush (redder); never at the patch's edge, never round the eyes or the nose
        gs=np.where(f['zone'][:,:,None],f['skin2'],gen);rel=np.clip(gs/rb,.2,1.3)
        if c.get('beard'):
            low=np.clip(1-lum(blur(gs,(5,5,0)))/lum(blur(rb,(5,5,0))),0,1)
            z=soft(1.742,1.722,Y)*np.where(abs(X)<.030,soft(1.7015,1.6965,Y),1);z=np.maximum(z*(1-soft(.052,.040,abs(X))*soft(1.692,1.702,Y)),0)
            k=(blur(blur(soft(.05,.13,low)*z,3)*soft(.004,.034,dist)*soft(.03,.30,nz),2))[:,:,None]
            # one even colour, the hairs drawn on it where the face looks forward (on the sides of the jaw they would smear)
            hair=lum(gs)/np.maximum(blur(lum(gs),6),1);hair=1+(np.clip(hair,.6,1.4)-1)*soft(.35,.75,nz)
            tint=np.array(c['beard'])*hair[:,:,None]
        else:
            k=sum(np.exp(-((X-s*.050)/.020)**2-((Y-1.7215)/.012)**2) for s in(-1,1))[:,:,None]*inside[:,:,None];t=blur(rel,(5,5,0));tint=(t/lum(t)[:,:,None])**1.4
        skin=skin*(1+k*(tint-1))
    base=np.maximum(f['skin2'],2);r=np.clip(gen/base,.004,1.6)**g
    # the lips have real relief: one even colour with a third of the picture's own shading
    w=f['lip'][:,:,None];mean=(r*w).sum((0,1))/w.sum();rl=mean*(r/mean)**.35
    pic=skin
    for k,q in(('lip',rl),('brow',r),('eye',r)): pic=pic*(1-f[k][:,:,None])+np.clip(skin*q,0,255)*f[k][:,:,None]
    # the white of the eyes: not tinted by the peach skin
    sat=(gen.max(2)-gen.min(2))/gen.max(2);white=blur(((lum(gen)>165)&(sat<.17)&f['full']).astype(float),.8)[:,:,None]
    pic=pic*(1-white)+np.clip(gen*1.03,0,250)*white
    return pic.clip(0,255),skin.clip(0,255),g
if __name__=='__main__':
    ids=[a for a in sys.argv[1:]];rows=[]
    for x in ids:
        f=features(x);np.savez_compressed(f'gen/{x}_feat.npz',**f);o=f['gen'].copy()
        for k,col in(('eye',(0,80,255)),('brow',(0,200,0)),('lipm',(255,0,200)),('iris',(255,220,0))): m=f[k][:,:,None]*.55;o=o*(1-m)+np.array(col)*m
        crop=lambda q:q.clip(0,255).astype('u1')[150:480,56:456]
        rows.append(np.concatenate([crop(f['gen']),crop(o),crop(np.repeat(np.maximum(np.maximum(f['eye'],f['brow']),f['lip'])[:,:,None]*255,3,2))],1));print(x,[tuple(np.round(v,1)) for v in [f['irisR']*1e3]] if 0 else round(f['irisR']*1e3,1),'mm iris')
    Image.fromarray(np.concatenate(rows)).save(f'gen/feat_{ids[0]}.png')
