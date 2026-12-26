"""
Hırsız Polis, sample pictures of the neighbourhood, step 1: textures, skies and things from Poly Haven (CC0).
  python3 tools/games/copsrobbers/fetch.py <download folder outside the repository>
"""
import json,os,sys,urllib.request as u
from concurrent.futures import ThreadPoolExecutor as P
D=sys.argv[1]
def get(url,to=None):
    r=u.urlopen(u.Request(url,headers={'User-Agent':'texture-fetch'}),timeout=60).read()
    if to: os.makedirs(os.path.dirname(to),exist_ok=True); open(to,'wb').write(r)
    return r
F=lambda a: json.loads(get('https://api.polyhaven.com/files/'+a))
def tex(a):
    f=F(a)
    for k,n in (('Diffuse','d'),('nor_gl','n'),('Rough','r')):
        if k in f: get(f[k]['1k']['jpg']['url'],f'{D}/tex/{a}_{n}.jpg')
    return a
def hdr(a): get(F(a)['hdri']['2k']['hdr']['url'],f'{D}/hdr/{a}.hdr'); return a
def mod(a):
    g=F(a)['gltf']['1k']['gltf']; get(g['url'],f'{D}/mod/{a}/{a}.gltf'); s=0
    for p,i in g['include'].items():
        if '..' in p or p.startswith('/'): raise ValueError(p)
        get(i['url'],f'{D}/mod/{a}/{p}'); s+=i['size']
    return f'{a} {s//1024}KB'
T='plastered_wall_04 white_plaster_02 painted_plaster_wall worn_plaster_wall wall_bricks_plaster cobblestone_floor_08 cobblestone_square rectangular_paving clay_roof_tiles_02 concrete_floor_worn_001 oak_wood_planks wood_planks_dirt rusted_shutter rustic_stone_wall'.split()
H='qwantani_sunset_puresky belfast_sunset_puresky industrial_sunset_puresky'.split()
M='street_lamp_01 island_tree_02 plastic_crate_01 plastic_crate_03 covered_car potted_plant_01 potted_plant_04 planter_box_01 planter_pot_clay outdoor_table_chair_set_01 exterior_aircon_unit metal_trash_can plastic_monobloc_chair_01 ladder_sectioned_01 painted_wooden_bench tea_set_01 wooden_crate_01 wooden_crate_02 wine_barrel_01 shrub_03 security_camera_01 cardboard_box_01 periwinkle_plant modular_electricity_poles'.split()
def t(f,a):
    try: return str(f(a))
    except Exception as e: return f'FAIL {a} {e}'
with P(12) as p:
    for r in [p.submit(t,f,a) for f,l in((tex,T),(hdr,H),(mod,M)) for a in l]: print(r.result(),flush=True)
