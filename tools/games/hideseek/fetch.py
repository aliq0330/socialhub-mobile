"""Hangisi Sahte (hideseek): the pictures and models of the old school that come from Poly Haven (CC0 1.0, https://polyhaven.com/license).
Usage: python fetch.py <work folder>  ->  <work folder>/ph/{models/<id>/..., textures/<id>.jpg}. What is there already is not fetched again."""
import json, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
W = Path(sys.argv[1]) / 'ph'
MODELS = """SchoolChair_01 SchoolDesk_01 metal_trash_can metal_stool_01 metal_stool_02 wooden_stool_01 standing_chalkboard_01 cardboard_box_01 drawer_cabinet GreenChair_01 WetFloorSign_01 korean_fire_extinguisher_01
plastic_crate_02 wooden_crate_02 marble_bust_01 trashbag vintage_grandfather_clock_01 television_02 football barrel_03 vintage_suitcase ArmChair_01 painted_wooden_chair_01 painted_wooden_cabinet plastic_monobloc_chair_01
metal_office_desk wooden_bookshelf_worn steel_frame_shelves_01 chemistry_set industrial_microscope book_encyclopedia_set_01 wall_clock Sofa_01 electric_stove dartboard fire_alarm security_camera_01 WoodenTable_01 vintage_wooden_drawer_01
boombox plastic_jerrycan bunsen_burner industrial_storage_cart wooden_bucket_01 plastic_broom Television_01 classic_laptop painted_wooden_shelves worn_metal_rack side_table_01 potted_plant_04
ceramic_vase_01 ceramic_vase_03 antique_ceramic_vase_01 concrete_cat_statue horse_head carved_wooden_elephant brass_vase_02 brass_goblets brass_pot_01 treasure_chest Ottoman_01 gothic_statue kite_shield horse_statue_01 cannon_01
CashRegister_01 bench_vice_01 dutch_ship_medium lifebuoy lion_head antique_estoc ornate_medieval_mace wooden_handle_saber ornate_war_hammer bull_head rubber_duck_toy""".split()
TEXTURES = """old_linoleum_flooring_01 wood_floor_worn worn_tile_floor square_tiles square_tiles_02 concrete_floor_worn_001 peeling_painted_wall painted_plaster_wall worn_plaster_wall damaged_plaster ceiling_interior dirty_tiles
wood_table_worn painted_metal_shutter blue_metal_plate wood_floor laminate_floor_02 interior_tiles white_plaster_02 plywood blue_plaster_weathered beige_wall_001 long_white_tiles old_wood_floor floor_tiles_06 grey_tiles rubber_tiles
marble_tiles marble_01 herringbone_parquet diagonal_parquet terrazzo_tiles sandstone_blocks_05 red_sandstone_tiles medieval_blocks_02 castle_brick_07 velour_velvet rubber_tiles dirty_carpet quatrefoil_jacquard_fabric large_sandstone_blocks_01""".split()
def get(url, to):
    if to.exists(): return
    to.parent.mkdir(parents=True, exist_ok=True); r = urllib.request.Request(url, headers={'User-Agent': 'asset-fetch/1.0'}); to.write_bytes(urllib.request.urlopen(r, timeout=90).read())
files = lambda i: json.loads(urllib.request.urlopen(urllib.request.Request(f'https://api.polyhaven.com/files/{i}', headers={'User-Agent': 'asset-fetch/1.0'}), timeout=60).read())
def model(i):
    if (W / 'models' / i / 'ok').exists(): return
    g = files(i)['gltf']['1k']['gltf']; get(g['url'], W / 'models' / i / f'{i}.gltf')
    for p, f in g['include'].items(): get(f['url'], W / 'models' / i / p)
    (W / 'models' / i / 'ok').write_text('')
def texture(i):
    if (W / 'textures' / f'{i}.jpg').exists(): return
    f = files(i); get(next(f[k] for k in ('Diffuse', 'diffuse', 'col_1', 'Color') if k in f)['1k']['jpg']['url'], W / 'textures' / f'{i}.jpg')
def tried(f, i):
    try: f(i); return None
    except Exception as e: return f'{i}: {e!r}'
# the shapes of the land for the globe and the map on the wall: Natural Earth, public domain; drawn without borders
get('https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_admin_0_countries.geojson', W.parent / 'land.json')
with ThreadPoolExecutor(8) as p: print([e for e in [*p.map(lambda i: tried(model, i), MODELS), *p.map(lambda i: tried(texture, i), TEXTURES)] if e], 'done')
