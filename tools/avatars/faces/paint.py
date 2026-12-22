"""New face picture (albedo, 512 or 1024, the app's 0.22 m view) from the generated front picture, which is pixel-aligned with the reference render."""
import sys; sys.path.insert(0,str(__import__('pathlib').Path(__file__).resolve().parents[1]))
import numpy as np
from PIL import Image,ImageFilter
from scipy import ndimage
import face_map as fm
A=str(__import__('pathlib').Path(__file__).resolve().parents[3])+'/assets/avatars/'
N=512
def view(im):  # crop of the 0.34 m picture (centre y 1.755) to the 0.22 m view (centre y 1.765)
    W=im.size[0]; s=W/.34; x0=(.17-.11)*s; y0=(1.755+.17-(1.765+.11))*s
    return np.asarray(im.convert('RGB').transform((N,N),Image.AFFINE,(.22*s/N,0,x0,0,.22*s/N,y0),Image.BICUBIC)).astype(float)
def run(x):
    ref=view(Image.open(f'ref/{x}.png')); gen=view(Image.open(f'gen/{x}_img.png'))
    face=np.asarray(Image.open(A+x+'_face.jpg').convert('RGB')).astype(float); skin=np.asarray(Image.open(A+x+'_face_skin.jpg').convert('RGB')).astype(float)
    m=np.asarray(Image.open(A+x+'_face_mask.png')).astype(float)/255
    old=ndimage.binary_dilation(m[:,:,1:3].max(2)>.15,iterations=6)
    return ref,gen,face,skin,old
def relskin(im,hole):
    return fm.inpaint(im,hole,rounds=400)
if __name__=='__main__':
    for x in('male','female'):
        ref,gen,face,skin,old=run(x)
        d=np.linalg.norm(gen-ref,axis=2)
        Image.fromarray(np.concatenate([ref,gen,face,np.repeat(d[:,:,None]*3,3,2),np.repeat(old[:,:,None]*255.,3,2)],1).clip(0,255).astype('u1')).save(f'gen/{x}_dbg.png')
