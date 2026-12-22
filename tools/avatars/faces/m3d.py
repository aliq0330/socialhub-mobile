"""The untextured head of a drawn face (Meshy 7.5 Image to 3D, 20 credits each): python3 m3d.py <id> ..."""
import json,sys
from concurrent.futures import ThreadPoolExecutor
from meshy import *
def go(x):
    i=call('image-to-3d',{'ai_model':'meshy-7.5','input_task_id':open(f'gen/{x}_img_task.txt').read(),'should_texture':False,'should_remesh':True,'topology':'triangle','target_polycount':120000,'symmetry_mode':'on','target_formats':['glb']})['result']
    open(f'gen/{x}_3d_task.txt','w').write(i);d=wait('image-to-3d',i,100);json.dump(d,open(f'gen/{x}_3d.json','w'))
    if d['status']=='SUCCEEDED': get(d['model_urls']['glb'],f'gen/{x}_3d.glb')
    return x,i,d['status'],d.get('progress'),d.get('task_error')
with ThreadPoolExecutor(4) as e: [print(r) for r in e.map(go,sys.argv[1:])]
print(call('balance')['balance'])
