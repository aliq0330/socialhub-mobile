import json
from concurrent.futures import ThreadPoolExecutor
from meshy import *
def go(x):
    i=call('image-to-3d',{'ai_model':'meshy-7.5','input_task_id':open(f'gen/{x}_img_task.txt').read(),'should_texture':False,'should_remesh':True,'topology':'triangle','target_polycount':120000,'symmetry_mode':'on','target_formats':['glb']})['result']
    open(f'gen/{x}_3d_task.txt','w').write(i)
    d=wait('image-to-3d',i); json.dump(d,open(f'gen/{x}_3d.json','w'))
    if d['status']=='SUCCEEDED': get(d['model_urls']['glb'],f'gen/{x}_3d.glb')
    return x,i,d['status'],d.get('progress'),d.get('task_error')
with ThreadPoolExecutor(2) as e: [print(r) for r in e.map(go,('male','female'))]
print(call('balance'))
