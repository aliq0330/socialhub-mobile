import json,sys; from catalog import C; from final import item
I={}
for s,l,n,i,*_ in C: I.setdefault((s,l),[]).append(i)
# one of everything: ten outfits a side (index into top, bottom, shoes, hair)
O=dict(female=[(0,0,0,1),(1,8,5,5),(2,4,4,0),(3,2,1,4),(4,6,6,3),(5,7,9,7),(6,5,8,2),(7,3,3,9),(8,9,7,8),(9,1,2,6)],
       male=[(0,0,0,1),(1,6,5,2),(2,3,9,5),(3,8,3,4),(4,2,6,3),(5,4,7,6),(6,9,1,0),(7,7,2,8),(8,1,8,7),(9,5,4,9)])
cl=sys.argv[1]; t=float(sys.argv[2]); tag=sys.argv[3]; az=[int(x) for x in sys.argv[4].split(',')]; dpr=int(sys.argv[5]) if len(sys.argv)>5 else 1
J=[]
for s in O:
    for k,(a,b,c,d) in enumerate(O[s]):
        its=[item('g/'+I[s,l][x]) for l,x in zip(('top','bottom','shoes','hair'),(a,b,c,d))]
        J.append(dict(out=f'o/fit/{tag}_{s}_{k}.png',sex=s,items=its,cams=[dict(az=z,y=.97,d=5.0) for z in az],w=230*dpr,h=420*dpr,clip=cl,time=t))
json.dump(J,open(f'jo_{tag}.json','w'))
