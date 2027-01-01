# The flame over a finished group: two white sheets (outside, inside), 24 pictures of a loop one under the other; the app gives them the colours of the theme.
import math,random
from PIL import Image,ImageDraw,ImageFilter
W,H,N,S=320,40,24,3
def sheet(m,blur,seed,path):
    rnd=random.Random(seed);n=30
    par=[(rnd.random()*6.28,2+int(rnd.random()*2)) for _ in range(n+1)]
    out=Image.new('L',(W,H*N))
    for k in range(N):
        t=k/N;im=Image.new('L',(W*S,H*S));acc=im
        for i,(a,f) in enumerate(par):
            w=2*math.pi
            edge=min(1,min(i,n-i)/2+.45)
            h=max(6,(17+9*math.sin(t*w*f+a)+6*math.sin(t*w*(f+1)+a*2))*m*edge)
            x=8+(W-16)*i/n;sway=6*math.sin(t*w*f+a+1)
            lay=Image.new('L',(W*S,H*S));d=ImageDraw.Draw(lay)
            pts=[]
            for q in range(13):
                u=q/12;hw=10*(1-u)**.8*(1+.5*math.sin(u*3.1));pts.append((x-hw+sway*u*u,H-1-h*u))
            for q in range(12,-1,-1):
                u=q/12;hw=10*(1-u)**.8*(1+.5*math.sin(u*3.1));pts.append((x+hw+sway*u*u,H-1-h*u))
            d.polygon([(a*S,b*S) for a,b in pts],fill=110)
            grad=Image.linear_gradient('L').resize((1,H*S)).resize((W*S,H*S))
            lay=Image.composite(lay,Image.new('L',lay.size),grad.point(lambda v:min(255,int(v*1.15))))
            from PIL import ImageChops
            acc=ImageChops.screen(acc,lay)
        fr=acc.resize((W,H),Image.LANCZOS).filter(ImageFilter.GaussianBlur(blur))
        out.paste(fr,(0,H*k))
    im=Image.new('RGBA',out.size,(255,255,255,0));im.putalpha(out);im.save(path,'WEBP',quality=70,method=6)
import sys
d=sys.argv[1]
sheet(1.45,1.6,3,d+'/flame-out.webp');sheet(.9,1,9,d+'/flame-in.webp')
