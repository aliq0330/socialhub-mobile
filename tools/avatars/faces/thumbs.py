"""the small pictures of the face list: assets/avatars/faces/<id>_thumb.webp"""
import json,os
from pathlib import Path
HERE=Path(__file__).resolve().parent;REPO=HERE.parents[2]
from PIL import Image
ids=list(json.load(open(HERE/'faces.json')));J=[]
for x in ['male','female']+ids: J.append(dict(out=f'gen/thumb/{x}.png',sex=x.split('_')[0],w=432,h=432,bg='#c9d3e3',cams=[dict(ortho=.225,y=1.735,el=0,d=3,az=14)],**({'facePatch':f'/w/gen/{x}'} if x in ids else {})))
json.dump(J,open('gen/thumbs.json','w'));os.system(f'node {REPO}/tools/free-clothes/shot.cjs gen/thumbs.json 1')
for j in J:
    x=os.path.basename(j['out'])[:-4];Image.open(j['out']).convert('RGB').resize((216,216),Image.LANCZOS).save(f'{REPO}/assets/avatars/faces/{x}_thumb.webp',quality=82,method=6)
