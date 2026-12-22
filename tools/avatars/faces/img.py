import json,sys
from concurrent.futures import ThreadPoolExecutor
from meshy import *
K=("Edit this 3D game character render. Keep exactly the same camera, framing, head size and position, bald smooth skull, ears, neck, shoulders, "
"skin colour, soft lighting, plain white background and the same stylised anime 3D game look with painted eyes. Front view, perfectly symmetrical, looking straight at the camera. "
"Change only the face to a clearly different person: ")
P={'male':K+"a friendly, gentle young man in his twenties: softer rounder jaw and chin, slightly fuller cheeks, a small straight nose, larger open warm brown eyes with relaxed upper lids, "
"thick straight natural dark brown eyebrows, not frowning, natural lips with a light warm closed-mouth smile. No beard, no hair on the head, no accessories.",
'female':K+"an elegant mature woman around thirty: almond shaped, slightly narrower, gently upturned dark brown eyes with neat eyeliner and short lashes, defined high cheekbones, slimmer cheeks, "
"a refined straight nose, softly arched dark brown eyebrows, fuller natural rose lips, calm confident expression, closed mouth. No hair on the head, no accessories."}
def go(x):
    i=call('image-to-image',{'ai_model':'nano-banana-3','prompt':P[x],'reference_image_urls':[uri(f'ref/{x}.png')],'aspect_ratio':'1:1'})['result']
    open(f'gen/{x}_img_task.txt','w').write(i)
    d=wait('image-to-image',i,200); json.dump(d,open(f'gen/{x}_img.json','w'))
    if d['status']=='SUCCEEDED': get(d['image_urls'][0],f'gen/{x}_img.png')
    return x,i,d['status'],d.get('task_error')
with ThreadPoolExecutor(2) as e: [print(r) for r in e.map(go,sys.argv[1:] or P)]
print(call('balance'))
