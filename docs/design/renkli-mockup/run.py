import sys,time,traceback
from lib import *
import importlib
mods=sys.argv[1].split(','); names=sys.argv[2].split(','); res=int(sys.argv[3]) if len(sys.argv)>3 else 0; sm=int(sys.argv[4]) if len(sys.argv)>4 else 0
A={}
for m in mods: A.update(importlib.import_module(m).A)
if names==['all']: names=list(A)
for n in names:
    try:
        reset(); f,kw=A[n]; f(); kw=dict(kw); 
        if res: kw['res']=res
        if sm: kw['samples']=sm
        t=time.time(); shoot(n,**kw); print('DONE',n,round(time.time()-t,1),flush=True)
    except Exception: print('FAIL',n,traceback.format_exc()[-500:],flush=True)
