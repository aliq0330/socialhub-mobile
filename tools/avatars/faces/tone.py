"""closed loop: the painted parts, as rendered, get the colour the generated picture has relative to its skin"""
import sys;sys.path.insert(0,str(__import__('pathlib').Path(__file__).resolve().parents[1]));import numpy as np;from PIL import Image;from scipy import ndimage;import paint,face_map as fm
x=sys.argv[1];g=paint.view(Image.open(f'gen/{x}_img.png'));r=paint.view(Image.open(f'gen/{x}_front.png'))
a=np.asarray(Image.open(f'gen/{x}_newalpha.png'))/255.;h=ndimage.binary_dilation(a>.03,iterations=3)
gb=fm.inpaint(g,h,300);rb=fm.inpaint(r,h,300);want=np.clip(g/gb*rb,3,250);c=np.clip(ndimage.gaussian_filter(want,(1,1,0))/ndimage.gaussian_filter(np.maximum(r,3),(1,1,0)),.5,1.8)**.85
m=np.asarray(Image.open(f'gen/{x}_mouth.png'))>0;w=(a*m)[:,:,None];c=np.where(m[:,:,None],np.clip((want*w).sum((0,1))/(r*w).sum((0,1)),.5,1.8),c)
p=np.asarray(Image.open(f'gen/{x}_newface.jpg').convert('RGB')).astype(float);p=p*(1-a[:,:,None])+np.clip(p*c,0,252)*a[:,:,None]
print(x,'mean colour error',round(float(np.abs(want-r)[a>.5].mean()),1));Image.fromarray(p.round().astype('u1')).save(f'gen/{x}_newface.jpg',quality=94)
