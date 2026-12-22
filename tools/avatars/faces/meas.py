"""Heights of the nose and mouth line: sculpted (creases of the 3D head) and drawn (darkest rows of the picture)"""
import sys,numpy as np,trimesh,paint
from PIL import Image
for x in sys.argv[1:]:
    d=np.load(f'gen/{x}_fit.npz');T=trimesh.Trimesh(d['V'],d['F'],process=False);ys=np.arange(1.63,1.73,.0005)
    zz=[]
    for xx in(-.004,0,.004):
        o=np.stack([np.full_like(ys,xx),ys,np.full_like(ys,.3)],1);loc,ri,_=T.ray.intersects_location(o,np.tile([0,0,-1.],(len(ys),1)),multiple_hits=False);z=np.full(len(ys),np.nan);z[ri]=loc[:,2];zz.append(z)
    z=np.nanmean(zz,0);mins=[(round(float(ys[i]),4),round(float(z[i]),4)) for i in range(3,len(ys)-3) if z[i]==np.nanmin(z[i-3:i+4])];mx=[(round(float(ys[i]),4),round(float(z[i]),4)) for i in range(3,len(ys)-3) if z[i]==np.nanmax(z[i-3:i+4])]
    g=paint.view(Image.open(f'gen/{x}_img.png'));c=g[:,246:266].mean((1,2));Y=1.875-(np.arange(512)+.5)/512*.22;k=(Y>1.63)&(Y<1.73);i=[j for j in np.where(k)[0] if c[j]==c[j-5:j+6].min()]
    print(x,'sculpt minima',mins,'maxima',mx,'\n   picture dark rows',[(round(float(Y[j]),4),int(c[j])) for j in i])
