"""Cuts the mascot picture into puppet parts. Hidden areas are filled with fur taken from the same picture."""
import sys,cv2,numpy as np
from scipy import ndimage as nd
src,out=sys.argv[1],sys.argv[2]
im=cv2.imread(src,-1).astype(np.float32); H,W=im.shape[:2]
A=im[...,3]/255; A[A<.03]=0
yy,xx=np.mgrid[0:H,0:W].astype(np.float32)
# colours bleed outwards so soft edges never show junk
solid=A>.97
idx=nd.distance_transform_edt(~solid,return_distances=False,return_indices=True)
C=im[...,:3].copy(); C[~solid]=C[idx[0],idx[1]][~solid]
def poly(p,f=0):
    m=np.zeros((H,W),np.uint8); cv2.fillPoly(m,[np.array(p,np.int32)],255,cv2.LINE_AA)
    m=m.astype(np.float32)/255
    return cv2.GaussianBlur(m,(0,0),f) if f else m
def ell(cx,cy,rx,ry,f=0,ang=0):
    m=np.zeros((H,W),np.uint8); cv2.ellipse(m,((cx,cy),(rx*2,ry*2),ang),255,-1,cv2.LINE_AA)
    m=m.astype(np.float32)/255
    return cv2.GaussianBlur(m,(0,0),f) if f else m
_s=solid&(C[...,1]<60)&(C[...,2]>80)&(C[...,0]>110)&(yy>200)&(yy<560)&(xx>470)&(xx<930)
PUR=np.median(C[_s],0); WHI=np.median(C[720:800,640:740].reshape(-1,3),0); print(PUR,WHI)
low=cv2.GaussianBlur(C,(0,0),9); detail=C-low
def fill(col,mask,known,dx,dy):
    """smooth colour from around the hole (known pixels), plus the fur grain from dx,dy away"""
    m=mask>0; c=col.copy(); w=(known&~m).astype(np.float32); c[~(known&~m)]=0
    acc=np.zeros_like(col); ww=np.zeros((H,W,1),np.float32)
    for s in (70,35,16,8):
        k=cv2.GaussianBlur(w,(0,0),s); b=cv2.GaussianBlur(c*w[...,None],(0,0),s)
        t=np.clip(k*3,0,1)[...,None]; v=b/np.maximum(k,1e-5)[...,None]
        acc=acc*(1-t)+v*t
    g=np.roll(detail,(dy,dx),(0,1)); r=col.copy(); r[m]=(acc+g)[m]
    f=cv2.GaussianBlur(mask.astype(np.float32),(0,0),1.5)[...,None]
    return np.where(m[...,None],r,col)
def save(n,col,a):
    cv2.imwrite(f'{out}/{n}.png',np.dstack([np.clip(col,0,255),np.clip(a,0,1)*255]).astype(np.uint8))

# --- head: everything above the chin line
chin=[(0,0),(W,0),(W,640),(1000,600),(930,570),(880,566),(845,584),(806,596),(760,598),(700,599),(620,598),(560,596),(520,592),(470,562),(440,543),(418,521),(385,540),(0,600)]
head=poly(chin,1.0)
B_,G_,R_=C[...,0],C[...,1],C[...,2]
lime=(G_>150)&(B_<110)
white=(G_>120)&(B_>120)
purple=(G_<75)&(R_>70)&(B_>90)
head*=1-cv2.GaussianBlur((lime&(yy>586)&(xx>530)&(xx<815)).astype(np.float32),(0,0),1)
# --- arms
armL=poly([(200,640),(330,640),(440,612),(505,600),(545,602),(552,640),(545,700),(533,727),(480,752),(400,772),(372,781),(330,792),(290,796),(200,780)],1.0)
armR=poly([(1110,640),(990,640),(905,622),(850,604),(800,602),(792,640),(800,690),(815,714),(860,742),(930,770),(985,800),(1110,800)],1.0)
armL*=1-np.clip(cv2.GaussianBlur((lime&(yy>768)&(xx<410)).astype(np.float32),(0,0),1.2)*1.6,0,1)
armL*=np.where((xx<395)&(yy>735),ell(316,720,78,71,1),1)
fadeL=np.clip((556-xx)/40,0,1); fadeR=np.clip((xx-788)/40,0,1)
nh=1-head
save('armL',C,A*armL*fadeL*nh); save('armR',C,A*armR*fadeR*nh)
# --- tail, with its hidden root and tip
tail=poly([(200,783),(290,795),(332,791),(372,781),(455,770),(452,900),(456,945),(458,962),(458,1020),(449,1072),(425,1085),(402,1108),(200,1130)],.8)
tc=fill(C,(((ell(395,1000,110,95)>0)&(tail<.95)&(xx>380))|((yy<796)&(yy>740)&(xx<470))),(tail>.99)&solid,-60,20)
col=PUR+np.roll(detail,(0,-90),(0,1))
t=np.clip((xx-436)/16,0,1)[...,None]*(yy>930)[...,None]; tc=tc*(1-t)+col*t
fl=np.clip(1604-np.arange(H),0,H-1); t=(np.clip((803-yy)/6,0,1)*(xx<470))[...,None]; tc=tc*(1-t)+C[fl]*t
ta=np.maximum(A*tail,0)
ta=np.maximum(ta,poly([(440,955),(540,985),(540,1070),(440,1095)],3)*(xx>440))
ta=np.maximum(ta,ell(352,826,62,48,1.2,-8)*(yy<800))
save('tail',tc,ta)
# --- bell
bell=np.maximum(np.maximum(ell(694,679,51,49,.8),ell(693,674,55,17,.8)),np.maximum(ell(688,620,20,20,.8),poly([(672,630),(708,630),(712,645),(668,645)],.8)))
save('bell',C,A*bell)
# --- body: no arms, no bell, no tail, neck grown upwards
bodyL=np.interp(yy[:,0],[560,600,640,690,727,760,800,830],[560,545,536,530,527,519,505,490])
bodyR=np.interp(yy[:,0],[560,600,640,690,727,760,800,830],[785,797,803,808,815,826,838,850])
side=np.clip((xx-bodyL[:,None])/5+.5,0,1)*np.clip((bodyR[:,None]-xx)/5+.5,0,1)
low_=yy>815
ba=np.where(low_,A*(1-tail),np.minimum(A,side))
ba*=np.where(yy<700,np.clip(1-armL*(xx<527)-armR*(xx>816),0,1),1)
ba=ba*nh
bc=C.copy()
hole=(bell>.01)|(nd.binary_dilation(bell>.05,iterations=6))
collar=hole&(yy<648); belly=hole&(yy>=640)
# collar columns: take the lime of the collar at its left of the bell
for y in range(596,650):
    row=np.where(collar[y])[0]
    if len(row):
        x0,x1=row[0]-1,row[-1]+1; t=(row-x0)/(x1-x0); bc[y,row]=C[y,x0]*(1-t)[:,None]+C[y,x1]*t[:,None]
bf=fill(C,hole|(yy<650),solid&(yy>655)&(xx>560)&(xx<800),0,-150)
wb=ell(690,810,112,166,7)[...,None]
wc=WHI+np.roll(detail,(-170,0),(0,1)); pc=PUR+np.roll(detail,(-120,170),(0,1))
bf=wc*wb+pc*(1-wb)
fs=cv2.GaussianBlur(nd.binary_dilation(hole,iterations=2).astype(np.float32),(0,0),3)[...,None]*(yy>=648)[...,None]
bc=bc*(1-fs)+bf*fs
edge=(yy>=644)&(yy<652)&hole; t=np.clip((yy-644)/8,0,1)[...,None]; bc=np.where(edge[...,None],bc*(1-t)+bf*t,bc)
neck=ell(672,592,132,40,2)*(yy<606)
nc=np.zeros_like(bc)+np.array([120,22,70],np.float32)+detail*0
k=(ba<neck)[...,None]; bc=np.where(k&(yy<606)[...,None],nc,bc); ba=np.maximum(ba,neck)
save('body',bc,ba)
# --- head without eyes; eyes as their own pictures
eL=ell(570,352,91,83); eL=np.maximum(eL,poly([(480,350),(500,300),(560,270),(620,285),(660,340),(655,400),(600,434),(520,428)]))
eR=np.maximum(ell(847,387,76,36),ell(905,392,26,24))
brow=ell(840,309,46,27,0,12)
hm=(eL>.0)|(eR>0)|(brow>0); hm=nd.binary_dilation(hm,iterations=3)
fur=solid&(head>.99)
hc=fill(C,hm,fur&~nd.binary_dilation(hm,iterations=3),0,0)
gr=np.where((xx<720)[...,None],np.roll(detail,(-190,-10),(0,1)),np.roll(detail,(-190,30),(0,1)))
gL=np.roll(detail,(0,0),(0,1))
# fur grain: a clean purple patch of the forehead/cheek (centre 465..560, 215..260 is too small) -> tile from belly-side torso fur
patch=detail[800:1040,480:560]; patch=detail[985:1075,480:580]
pt=np.concatenate([patch,patch[:,::-1]],1); pt=np.concatenate([pt,pt[::-1]],0)
g=np.tile(pt,(H//pt.shape[0]+1,W//pt.shape[1]+1,1))[:H,:W]
ring=nd.binary_dilation(hm,iterations=26)&~nd.binary_dilation(hm,iterations=4)&fur&purple
base=np.broadcast_to(PUR,C.shape)+np.clip((350-yy)/90,-1,1)[...,None]*10
f=cv2.GaussianBlur(nd.binary_erosion(hm,iterations=5).astype(np.float32),(0,0),3)[...,None]
f=np.maximum(f,nd.binary_erosion(hm,iterations=3).astype(np.float32)[...,None])
hc=C*(1-f)+(base+g)*f
save('head',hc,A*head)
am=cv2.GaussianBlur(nd.binary_erosion(ell(570,354,85,77)>.5,iterations=1).astype(np.float32),(0,0),1)
# eye outline: dark/white/green pixels, not fur
save('eyeOpen',C,am)
lum=C.max(2); dark=np.clip((105-lum)/45,0,1)*nd.binary_erosion(eR>0,iterations=1)
dark=cv2.GaussianBlur(dark.astype(np.float32),(0,0),.6)
save('eyeShut',C,np.clip(dark*1.3,0,1))
bd=np.clip((95-C[...,2])/30,0,1)*nd.binary_erosion(brow>0,iterations=1); save('brow',C,np.clip(cv2.GaussianBlur(bd.astype(np.float32),(0,0),1)*1.4,0,1))
names=['armL','armR','tail','bell','body','head','eyeOpen','eyeShut']
sh=np.zeros((H//2*2,W//2*4,3),np.float32)
for i,n in enumerate(names):
    p=cv2.imread(f'{out}/{n}.png',-1).astype(np.float32); a=p[...,3:]/255
    q=cv2.resize(p[...,:3]*a+np.array([90,170,90])*(1-a),(W//2,H//2)); sh[i//4*(H//2):i//4*(H//2)+H//2,i%4*(W//2):i%4*(W//2)+W//2]=q
cv2.imwrite('sheet.png',sh.astype(np.uint8))
