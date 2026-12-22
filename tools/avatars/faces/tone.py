"""closed loop: the painted parts, as rendered, get the colour the generated picture has relative to its skin"""
import sys,numpy as np;from PIL import Image;from scipy import ndimage;import paint
for x in sys.argv[1:]:
    f=np.load(f'gen/{x}_feat.npz');g=f['gen'];r=paint.view(Image.open(f'gen/{x}_front.png'));eb=np.maximum(f['eye'],f['brow'])[:,:,None];l=f['lip'][:,:,None]
    h=ndimage.binary_dilation(np.maximum(eb,l)[:,:,0]>.03,iterations=4);gb=np.maximum(paint.fill(g,h),2);rb=np.maximum(paint.fill(r,h),2);want=np.clip(g/gb*rb,3,250);b=lambda q:ndimage.gaussian_filter(q,(1,1,0))
    c=np.clip(b(want)/b(np.maximum(r,3)),.5,1.8)**.85;cl=np.clip((want*l).sum((0,1))/(r*l).sum((0,1)),.5,1.8);c=np.where(l>eb,cl,c)
    p=np.asarray(Image.open(f'gen/{x}_newface.png').convert('RGB')).astype(float);a=np.maximum(eb,l);p=p*(1-a)+np.clip(p*c,0,252)*a
    print(x,'mean colour error',round(float(np.abs(want-r)[a[:,:,0]>.5].mean()),1));Image.fromarray(p.round().astype('u1')).save(f'gen/{x}_newface.png')
