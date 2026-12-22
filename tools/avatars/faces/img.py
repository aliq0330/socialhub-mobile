"""A new face drawn over the render of the current head (Meshy Image to Image, 4 credits each): python3 img.py <id> ..."""
import json,sys
from concurrent.futures import ThreadPoolExecutor
from meshy import *
K=("Edit this 3D game character render. Keep exactly the same camera, framing, head size and position, bald smooth skull, ears, neck, shoulders, "
"skin colour, soft lighting, plain white background and the same stylised anime 3D game look with painted eyes. Front view, perfectly symmetrical, looking straight at the camera. "
"Eyes, nose and mouth stay at the same height as in the picture. Change only the face to a clearly different person: ")
E_=" No hair on the head, no accessories, no earrings."
P={
'male_soft':K+"a friendly, handsome adult man around twenty-eight: defined masculine jaw and firm chin, light cheekbones, straight adult nose, warm brown eyes of medium size with relaxed upper lids, thick natural dark brown eyebrows, not frowning, natural lips with a clearly visible warm closed-mouth smile, corners of the mouth turned up. Clean shaven. He must look like a grown man, not a boy."+E_,
'male_sharp':K+"a tough adult man around thirty: strong square jaw, broad chin, pronounced cheekbones, straight strong nose, narrow steel grey eyes with a steady serious gaze, thick straight low black eyebrows, firm closed mouth with natural lips. Clean shaven."+E_,
'male_stubble':K+"a mature man around forty: short even dark stubble beard on the jaw, chin, upper lip and lower cheeks, strong jaw, slightly longer straight nose, calm hazel eyes with slightly hooded lids, full natural dark brown eyebrows, natural lips, calm closed mouth. The stubble is short and soft, the skin shows through."+E_,
'male_slim':K+"a slim elegant East Asian adult man around twenty-five: narrow face, slender jaw, high cheekbones, slim straight nose, long narrow monolid dark brown eyes gently upturned at the outer corners, thin straight black eyebrows, soft natural lips, cool calm closed mouth. Clean shaven."+E_,
'female_sweet':K+"a cute cheerful young adult woman around twenty: very large round bright blue eyes with long lashes, small button nose, soft cheeks, light brown softly rounded eyebrows, small pink lips with a sweet closed-mouth smile."+E_,
'female_fierce':K+"a bold confident adult woman around twenty-eight: strong defined jaw line and high cheekbones, sharp cat-like green eyes with winged black eyeliner, strong angular dark eyebrows, straight nose, full berry red lips, closed mouth, intense look."+E_,
'female_mature':K+"an elegant mature woman around thirty: almond shaped, slightly narrower, gently upturned dark brown eyes with neat eyeliner and short lashes, defined high cheekbones, slimmer cheeks, a refined straight nose, softly arched dark brown eyebrows, fuller natural rose lips, calm confident expression, closed mouth."+E_,
'female_round':K+"a warm friendly adult woman around twenty-five: round face with full soft cheeks, small rounded chin, short soft nose, gentle amber brown almond eyes with natural lashes, soft thick natural brown eyebrows, plump natural coral lips with a gentle closed-mouth smile."+E_}
def go(x):
    s=x.split('_')[0];i=call('image-to-image',{'ai_model':'nano-banana-3','prompt':P[x],'reference_image_urls':[uri(f'ref/{s}.png')],'aspect_ratio':'1:1'})['result']
    open(f'gen/{x}_img_task.txt','w').write(i);d=wait('image-to-image',i,100);json.dump(d,open(f'gen/{x}_img.json','w'))
    if d['status']=='SUCCEEDED': get(d['image_urls'][0],f'gen/{x}_img.png')
    return x,i,d['status'],d.get('task_error')
if __name__=='__main__':
    with ThreadPoolExecutor(7) as e: [print(r) for r in e.map(go,sys.argv[1:])]
    print(call('balance')['balance'])
