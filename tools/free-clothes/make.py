from final import *
from catalog import C
def envs(kind,sex,ids,out):
    B=reg(sex).B; E=np.zeros(len(B.pos)); t=cKDTree(B.pos)
    for i in ids:
        z=np.load(f'{out}/{i}.npz'); p=z['p']; g=z['g']; m=(p[:,1]>.95) if kind=='bottom' else (p[:,1]>.05)&(p[:,1]<.25)
        q=np.concatenate([p[z['f']].mean(1),p]); gg=np.concatenate([g[z['f']].max(1),g]); m=(q[:,1]>.95) if kind=='bottom' else (q[:,1]>.05)&(q[:,1]<.25)
        for r in t.query(q[m],k=4)[1].T: np.maximum.at(E,r,gg[m])
    np.save(f'{WORK}/env_{kind}_{sex}.npy',E)
if __name__=='__main__':
    out='g'; os.makedirs(out,exist_ok=True); pat=sys.argv[1] if len(sys.argv)>1 else '.'; sh=[]; nm=lambda n: os.path.basename(os.path.dirname(find(n)))
    for slots in (['shoes'],['bottom'],['top','hair']):
        J=[(s,l,n,i,o,out) for s,l,n,i,_,_,o in C if l in slots and re.search(pat,i)]
        J=[(s,l,(n if glob.glob(f'packs/*/*/{n}') else nm(n+'*')),i,o,out) for s,l,n,i,o,out in J]
        if not J: continue
        for j,(al,msg) in batch(J):
            print(msg)
            if al is not None: sh.append(dict(out=f'{out}/{j[3]}.png',sex=j[0],items=[item(f'{out}/{j[3]}')],cams=CAMS[j[1]],w=230,h=300,clip='Idle_11'))
        for s in('female','male'):
            ids=[i for x,l,n,i,_,_,o in C if not o.get('noenv') and x==s and l==slots[0] and os.path.exists(f'{out}/{i}.npz')]
            if slots[0]!='top' and ids: envs(slots[0],s,ids,out)
    json.dump(sh,open('jg.json','w'))
