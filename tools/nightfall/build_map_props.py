"""
NIGHTFALL: the things that stand on a map, from Poly Haven models (CC0): one GLB, one colour and one normal picture per map.

  python tools/nightfall/build_map_props.py <models folder> <map id> assets/nightfall/maps/<map id>     (Python with bpy, numpy, pillow)

<models folder>/<asset id>/<asset id>.gltf as Poly Haven serves it (1k). Every prop is a list of parts (asset, scale, place, turn, number
of triangles); the script thins them out, darkens their corners (vertex colours), puts all their pictures into one atlas (the normal
picture keeps the roughness in its blue channel) and writes a second, thinner mesh `<name>_far` for the distance and `engine/maps/<map id>.props.ts` with the bounds the collision uses.
Sizes in metres; x right, y away, z up while building; the game gets +Y up with the origin at the middle of the foot.
"""
import json
import math
import os
import random
import re
import struct
import sys

import bpy
import bmesh  # only there once bpy is loaded
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
from PIL import Image

ATLAS = 2048
P = lambda asset, tris, scale=1.0, at=(0, 0, 0), turn=0, only=None, tilt=(0, 0): dict(asset=asset, tris=tris, scale=scale, at=at, turn=turn, only=only, tilt=tilt)


def sacks(rows):
    rnd = random.Random(4)
    out = []
    for level, (n, deep) in enumerate(rows):
        for j in range(deep):
            for i in range(n):
                out.append(P('cement_bag', 110, 1.0, ((i - (n - 1) / 2) * 0.47 + rnd.uniform(-.02, .02), (j - (deep - 1) / 2) * 0.66, level * 0.165), rnd.uniform(-4, 4) + (180 if rnd.random() > .5 else 0)))
    return out


def heap(asset, scale, at, r, rows=(9, 5, 1), step=0.075, tris=26):
    """Fruit in a tub: rings that get smaller upward."""
    rnd = random.Random(len(asset) + int(at[0] * 100))
    out = []
    for level, n in enumerate(rows):
        q = r * (1 - level / len(rows)) if n > 1 else 0
        for i in range(n):
            a = i / n * math.tau + level
            out.append(P(asset, tris, scale, (at[0] + q * math.cos(a), at[1] + q * math.sin(a), at[2] + level * step), rnd.uniform(0, 360)))
    return out


PROPS = {
    'bazaar': {
        'bz_car': [P('covered_car', 1700)],
        'bz_crates': [P('wooden_crate_01', 420, 1.35), P('wooden_crate_02', 420, 1.0, (0.02, 0.03, 0.46), 86), P('wooden_bucket_02', 300, 0.8, (-0.2, 0, 0.92), 12), P('ceramic_vase_02', 200, 1.1, (0.32, 0.05, 0.92))],
        'bz_chest': [P('wooden_crate_02', 700, 1.05, (0, 0, 0), 90)],
        'bz_barrel': [P('wine_barrel_01', 700, 1.12)],
        'bz_barrels': [P('wine_barrel_01', 600, 1.12), P('wine_barrel_01', 600, 1.12, (0.86, 0.08, 0), 70), P('wine_barrel_01', 600, 1.12, (0.4, -0.72, 0), 200)],
        'bz_pot': [P('planter_pot_clay', 420, 3.4)],
        'bz_pots': [P('planter_pot_clay', 300, 2.3), P('ceramic_pot', 320, 1.2, (0.62, 0.12, 0), 30), P('planter_pot_clay', 260, 1.5, (0.3, -0.42, 0), 80), P('antique_ceramic_vase_01', 260, 1.7, (-0.42, -0.4, 0), 100), P('brass_vase_01', 260, 1.0, (0.78, -0.4, 0))],
        'bz_stand': [P('wooden_table_02', 190, 1.0, (-0.58, 0, 0)), P('wooden_table_02', 190, 1.0, (0.58, 0, 0)), P('wooden_bucket_02', 300, 0.86, (-0.8, 0.02, 0.8), 8), *heap('food_pomegranate_01', 1.3, (-0.8, 0.02, 1.0), 0.17),
                     P('wooden_bucket_02', 300, 0.86, (-0.22, 0.02, 0.8), 60), *heap('lemon', 1.35, (-0.22, 0.02, 1.02), 0.17, (10, 6, 2), 0.06), P('brass_pot_01', 220, 1.0, (0.3, 0.12, 0.8)), P('brass_vase_01', 260, 0.75, (0.62, 0.14, 0.8)),
                     P('antique_ceramic_vase_01', 240, 1.0, (0.95, 0.06, 0.8)), P('ceramic_vase_02', 160, 0.9, (0.45, -0.16, 0.8)), P('wooden_crate_01', 260, 1.0, (-0.55, 0.02, 0.02), 4), P('brass_pot_01', 180, 1.2, (0.4, 0, 0.02)), P('antique_ceramic_vase_01', 200, 1.2, (0.85, 0, 0.02), 90)],
        'bz_fruit': [P('wooden_crate_01', 260, 1.05), P('wooden_bucket_02', 300, 1.0, (-0.0, 0.0, 0.36), 8), *heap('food_pomegranate_01', 1.4, (0, 0, 0.6), 0.2), P('wooden_bucket_02', 300, 1.0, (0.78, 0.1, 0), 50), *heap('lemon', 1.45, (0.78, 0.1, 0.26), 0.2, (11, 7, 2), 0.06)],
        'bz_bench': [P('painted_wooden_bench', 420, 1.3)],
        'bz_sacks': sacks([(4, 2), (4, 2), (4, 1), (3, 1), (3, 1)]),
        'bz_sacks_low': sacks([(3, 1), (3, 1), (2, 1), (2, 1)]),
        'bz_dresser': [P('WoodenTable_03', 700, 1.25), P('ceramic_pot', 220, 0.6, (-0.4, 0, 1.03)), P('brass_vase_01', 220, 0.55, (0.45, 0, 1.03))],
        'bz_boulder': [P('namaqualand_boulder_04', 900)],
        'bz_rocks': [P('namaqualand_boulder_02', 900)],
        'bz_cannon': [P('cannon_01', 1500, 1.25, only='cannon_01_(?!ball)')],
        'bz_military': [P('wooden_military_crate', 560), P('wooden_military_crate', 420, 1.0, (0.06, 0.03, 0.47), 6), P('old_military_crate', 380, 1.15, (0, 0, 0.94), -8, r'crate_(a|lid_a|cloth_a)$')],
        'bz_ladder': [P('wooden_ladder', 420, 1.5)],
        'bz_lpg': [P('small_lpg_tank', 380), P('small_lpg_tank', 380, 1.0, (0.5, 0.06, 0), 50)],
        'bz_bin': [P('metal_trash_can', 620, 1.0, only='can_rust')],
        'bz_aircon': [P('exterior_aircon_unit', 380, 1.0, only='rusted')],
        'bz_lamp': [P('street_lamp_01', 900, 1.15)],
        'bz_lantern': [P('street_lamp_02', 520, 0.8)],
        'bz_door': [P('large_castle_door', 800)],
        'bz_shutter': [P('rollershutter_door', 90, 1.0, only='door$')],
        'bz_plant': [P('planter_box_01', 500, 1.5)],
    },
    'glacier': {
        'gl_car': [P('covered_car', 1500)],
        'gl_barrel': [P('Barrel_01', 420, 1.06)],
        'gl_barrels': [P('barrel_03', 330), P('barrel_03', 330, 1.0, (0.7, 0.05, 0), 90), P('Barrel_01', 330, 1.06, (0.33, -0.64, 0), 40)],
        'gl_jersey': [P('concrete_road_barrier', 420, 1.25), P('concrete_road_barrier', 420, 1.25, (1.95, 0, 0), 180)],
        'gl_jersey_high': [P('concrete_road_barrier_02', 420, 1.3)],
        'gl_generator': [P('portable_generator', 1500, 1.7)],
        'gl_gas': [P('propane_tank', 330, 1.5), P('propane_tank', 330, 1.5, (0.56, 0.05, 0), 80), P('small_lpg_tank', 330, 1.1, (0.24, -0.5, 0))],
        'gl_jerry': [P('metal_jerrycan_green', 300, 1.1), P('metal_jerrycan_green', 300, 1.1, (0.05, 0.27, 0), 5), P('metal_jerrycan', 300, 1.1, (-0.05, -0.28, 0), -8)],
        'gl_utility': [P('utility_box_02', 460, 1.35)],
        'gl_utility_small': [P('utility_box_01', 380, 1.35)],
        'gl_rack': [P('worn_metal_rack', 420, 1.1), P('cardboard_box_01', 190, 1.0, (-0.22, 0, 0.42), 90), P('cardboard_box_01', 190, 1.0, (0.24, 0, 1.0), 80), P('plastic_crate_02', 260, 1.0, (-0.2, 0, 1.0)), P('metal_jerrycan_green', 220, 1.0, (0.26, 0, 0.42), 70), P('plastic_crate_02', 220, 1.0, (0.1, 0, 1.52), 3)],
        'gl_compressor': [P('old_military_compressor', 1500, 1.15)],
        'gl_truck': [P('hand_truck', 420)],
        'gl_chest': [P('wooden_military_crate', 420), P('metal_tool_chest', 700, 1.15, (0.02, 0, 0.47), 4, r'chest_(chest|lid|lock)$')],
        'gl_boxes': [P('cardboard_box_01', 260, 1.55), P('cardboard_box_01', 260, 1.55, (0.68, 0.04, 0), 184), P('cardboard_box_01', 260, 1.45, (0.32, 0.02, 0.53), 95)],
        'gl_crates': [P('old_military_crate', 1000, 1.35, (0, 0, 0), 0, r'crate_(a|lid_a|latch_a|loop_a)$'), P('old_military_crate', 1000, 1.35, (0.03, 0.02, 0.41), 180, r'crate_(a|lid_a|latch_a|loop_a)$'), P('old_military_crate', 560, 1.35, (0, 0, 0.82), 0, r'crate_(b|lid_b|cloth_b)$'), P('ammo_box', 260, 1.5, (0.35, -0.72, 0), 30), P('ammo_box', 260, 1.5, (0.05, -0.68, 0), 100)],
        'gl_radio': [P('wooden_table_02', 190), P('vintage_radio_transceiver', 1500, 1.35, (0.05, 0.05, 0.8), 0, r'transceiver(_dial|_microphone|_antenna)?$')],
        'gl_rock': [P('rock_07', 700, 9.5)],
        'gl_rock_big': [P('rock_09', 800, 34)],
        'gl_rock_wall': [P('rock_face_02', 900, 1.5)],
        'gl_flood': [P('flood_lights', 1100, 1.3, only='standing_double_a_(?!cable)')],
        'gl_lamp': [P('industrial_wall_lamp', 260, 1.6)],
        'gl_lamp_hang': [P('hanging_industrial_lamp', 380, 1.25)],
        'gl_security': [P('security_light', 420, 1.5)],
        'gl_power': [P('power_box_01', 420, 1.7)],
        'gl_trash': [P('trashbag', 320, 1.25), P('trashbag', 320, 1.1, (0.55, 0.12, 0), 110)],
    },
}
# Smaller pictures for small or far things; everything else gets 512 pixels.
SMALL = {'brass_vase_01', 'vintage_radio_transceiver', 'food_pomegranate_01', 'lemon', 'brass_pot_01', 'antique_ceramic_vase_01', 'ceramic_vase_02', 'wooden_bucket_02', 'painted_wooden_bench', 'concrete_road_barrier_02', 'worn_metal_rack', 'utility_box_01', 'namaqualand_boulder_02',
         'planter_pot_clay', 'WoodenTable_03',  'small_lpg_tank', 'propane_tank', 'metal_jerrycan', 'metal_jerrycan_green', 'plastic_crate_02', 'ammo_box', 'wicker_basket_02', 'ceramic_pot', 'power_box_01', 'hand_truck', 'industrial_wall_lamp', 'hanging_industrial_lamp', 'security_light', 'trashbag',
         'exterior_aircon_unit', 'old_military_crate', 'wooden_ladder', 'street_lamp_01', 'street_lamp_02', 'metal_trash_can', 'planter_box_01', 'cement_bag', 'cardboard_box_01', 'wooden_table_02', 'rollershutter_door', 'metal_tool_chest', 'flood_lights', 'Barrel_01', 'barrel_03'}


def prune(bm, most):
    """Screws, stitches and threads are loose pieces nobody sees from two metres: the smallest go until the rest can be thinned out."""
    left = set(bm.faces)
    parts = []
    while left:
        todo = [left.pop()]
        piece = []
        while todo:
            f = todo.pop()
            piece.append(f)
            for e in f.edges:
                for g in e.link_faces:
                    if g in left:
                        left.remove(g)
                        todo.append(g)
        parts.append((sum(f.calc_area() for f in piece), piece))
    # A loose piece keeps at least a dozen triangles however hard it is thinned.
    parts.sort(key=lambda p: p[0])
    total = sum(p[0] for p in parts)
    gone = []
    lost = 0
    while len(parts) > 1 and len(parts) * 12 > most and lost < total * 0.012:
        lost += parts[0][0]
        gone += parts.pop(0)[1]
    if gone:
        bmesh.ops.delete(bm, geom=gone, context='FACES')


def load(models, asset, only):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=f'{models}/{asset}/{asset}.gltf')
    objs = [o for o in bpy.data.objects if o not in before and o.type == 'MESH' and o.name != 'Icosphere' and o.data.uv_layers]
    if only:
        objs = [o for o in objs if re.search(only, re.sub(r'\.\d+$', '', o.name))]
    return objs


def picture(mat, socket):
    node = next((n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if not node:
        return None
    s = node.inputs.get(socket)
    seen = [s.links[0].from_node] if s and s.links else []
    while seen:
        n = seen.pop()
        if n.type == 'TEX_IMAGE' and n.image:
            return bpy.path.abspath(n.image.filepath)
        for i in n.inputs:
            for l in i.links:
                seen.append(l.from_node)
    return None


def build(models, map_id, out):
    spec = PROPS[map_id]
    cells = {}
    result = {}
    shifts = {}
    # Every thing twice: near, and with a third of the triangles for the distance.
    jobs = [(n, p) for n, p in spec.items()] + [(n + '_far', [dict(q, tris=max(10, q['tris'] * 0.3)) for q in p]) for n, p in spec.items()]
    for name, parts in jobs:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        verts, faces, fuv, fcell, fnor = [], [], [], [], []
        for part in parts:
            objs = load(models, part['asset'], part['only'])
            assert objs, (name, part['asset'])
            bpy.ops.object.select_all(action='DESELECT')
            for o in objs:
                o.select_set(True)
            bpy.context.view_layer.objects.active = objs[0]
            for o in objs:
                o.data = o.data.copy()
            bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
            if len(objs) > 1:
                bpy.ops.object.join()
            o = bpy.context.view_layer.objects.active
            bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
            # Glass is left out: the lamp's own glow stands for it.
            drop = [i for i, s in enumerate(o.material_slots) if 'glass' in s.material.name.lower()]
            bm = bmesh.new()
            bm.from_mesh(o.data)
            bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index in drop], context='FACES')
            bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0002)
            bmesh.ops.triangulate(bm, faces=bm.faces)
            prune(bm, part['tris'] * 1.6)
            bm.to_mesh(o.data)
            bm.free()
            tris = len(o.data.polygons)
            if tris > part['tris']:
                m = o.modifiers.new('d', 'DECIMATE')
                m.ratio = part['tris'] / tris
                m.use_collapse_triangulate = True
                bpy.ops.object.modifier_apply(modifier='d')
            me = o.data
            me.shade_smooth()
            me.set_sharp_from_angle(angle=math.radians(48))
            pts = np.array([o.matrix_world @ v.co for v in me.vertices])
            mid = (pts.min(0) + pts.max(0)) / 2
            T = Matrix.Translation(Vector(part['at'])) @ Matrix.Rotation(math.radians(part['turn']), 4, 'Z') @ Matrix.Scale(part['scale'], 4) @ Matrix.Translation(Vector((-mid[0], -mid[1], -pts[:, 2].min())))
            R = T.to_3x3().normalized()
            base = len(verts)
            verts += [T @ v.co for v in me.vertices]
            uvl = me.uv_layers.active.data
            nor = me.corner_normals
            mats = [s.material for s in o.material_slots]
            for p in me.polygons:
                mat = mats[p.material_index]
                files = (picture(mat, 'Base Color'), picture(mat, 'Normal'), picture(mat, 'Roughness'))
                key = files[0]
                assert key, (name, mat.name)
                cells.setdefault(key, dict(files=files, size=256 if part['asset'] in SMALL else 512, asset=part['asset']))
                faces.append([base + i for i in p.vertices])
                fuv.append([tuple(uvl[l].uv) for l in p.loop_indices])
                fnor.append([R @ nor[l].vector for l in p.loop_indices])
                fcell.append(key)
            bpy.ops.object.delete()
        # Middle of the foot at the origin.
        a = np.array(verts)
        shift = np.array([(a[:, 0].min() + a[:, 0].max()) / 2, (a[:, 1].min() + a[:, 1].max()) / 2, a[:, 2].min()])
        shift = shifts.setdefault(name.removesuffix('_far'), shift)
        verts = [Vector(v) for v in (a - shift)]
        tree = BVHTree.FromPolygons(verts, faces)
        rays = []
        for i in range(24):
            z = 1 - (i + .5) / 24
            r = math.sqrt(1 - z * z)
            rays.append(Vector((r * math.cos(i * 2.4), r * math.sin(i * 2.4), z)))
        ao = {}

        def shade(p, n):
            k = (round(p.x, 3), round(p.y, 3), round(p.z, 3), round(n.x, 1), round(n.y, 1), round(n.z, 1))
            if k not in ao:
                q = n.to_track_quat('Z', 'Y')
                hit = 0
                for r in rays:
                    d = q @ r
                    o_ = p + n * 0.02
                    if tree.ray_cast(o_, d, 0.7)[0] is not None or (d.z < -0.05 and o_.z / -d.z < 0.5):
                        hit += 1
                ao[k] = 1 - 0.75 * hit / len(rays)
            return ao[k]

        out_v, index, seen = [], [], {}
        for f, uv, nn, c in zip(faces, fuv, fnor, fcell):
            for i in range(3):
                p, n = verts[f[i]], nn[i].normalized()
                if n.length < 0.5:  # two sides that share a corner cancel out
                    n = (verts[f[1]] - verts[f[0]]).cross(verts[f[2]] - verts[f[0]]).normalized()
                    if n.length < 0.5:
                        n = Vector((0, 0, 1))
                k = (f[i], round(uv[i][0], 4), round(uv[i][1], 4), round(n.x, 1), round(n.y, 1), round(n.z, 1), c)
                if k not in seen:
                    seen[k] = len(out_v)
                    out_v.append((p, n, uv[i], c, shade(p, n)))
                index.append(seen[k])
        result[name] = (out_v, index)
        b = np.array([v[0] for v in out_v])
        print(f'{name:18s} tris {len(index) // 3:5d} verts {len(out_v):5d}  size {np.round(b.max(0) - b.min(0), 2)}')

    # ------------------------------------------------------------ the atlas
    order = sorted(cells.items(), key=lambda kv: -kv[1]['size'])
    grid = np.zeros((8, 8), bool)
    for key, c in order:
        n = c['size'] // 256
        for y in range(0, 9 - n):
            spot = next((x for x in range(0, 9 - n, 1) if not grid[y:y + n, x:x + n].any()), None)
            if spot is not None:
                grid[y:y + n, spot:spot + n] = True
                c['at'] = (spot * 256, y * 256)
                break
        else:
            raise SystemExit(f'the atlas is full at {key} ({len(cells)} pictures)')
    print('atlas cells', len(cells), 'used', int(grid.sum()), 'of 64')
    color = Image.new('RGB', (ATLAS, ATLAS), (90, 80, 70))
    normal = Image.new('RGB', (ATLAS, ATLAS), (128, 128, 200))
    PAD = 4
    for key, c in cells.items():
        n = c['size'] - 2 * PAD

        def put(img, to, resample=Image.LANCZOS):
            a = np.asarray(img.resize((n, n), resample))
            a = np.pad(a, ((PAD, PAD), (PAD, PAD), (0, 0)), mode='edge')
            to.paste(Image.fromarray(a), c['at'])

        put(Image.open(c['files'][0]).convert('RGB'), color)
        rough = np.full((n, n), 0.8)
        if c['files'][2]:
            rough = np.asarray(Image.open(c['files'][2]).convert('RGB').resize((n, n), Image.LANCZOS))[..., 1] / 255
        nn = np.asarray(Image.open(c['files'][1]).convert('RGB').resize((n, n), Image.LANCZOS)) if c['files'][1] else np.full((n, n, 3), 128, np.uint8)
        put(Image.fromarray(np.dstack([nn[..., 0], nn[..., 1], (rough * 255).astype(np.uint8)])), normal)
    os.makedirs(out, exist_ok=True)
    color.save(f'{out}/props_c.jpg', quality=86, subsampling=0)
    normal.save(f'{out}/props_n.jpg', quality=86, subsampling=0)
    color.resize((1024, 1024), Image.LANCZOS).save(f'{out}/props_c_lo.jpg', quality=82)
    normal.resize((1024, 1024), Image.LANCZOS).save(f'{out}/props_n_lo.jpg', quality=84, subsampling=0)

    # ------------------------------------------------------------ the GLB (position float, normal byte, uv short, colour byte)
    blob = bytearray()
    views, acc, meshes, nodes = [], [], [], []

    def add(data, target, ctype, count, kind, extra=None, stride=None):
        while len(blob) % 4:
            blob.append(0)
        views.append(dict(buffer=0, byteOffset=len(blob), byteLength=len(data), target=target, **({'byteStride': stride} if stride else {})))
        blob.extend(data)
        acc.append(dict(bufferView=len(views) - 1, componentType=ctype, count=count, type=kind, **(extra or {})))
        return len(acc) - 1

    bounds = {}
    for name, (vs, index) in result.items():
        pos = np.array([(v[0].x, v[0].z, -v[0].y) for v in vs], np.float32)
        nor = np.array([(v[1].x, v[1].z, -v[1].y, 0) for v in vs])
        nor = np.clip(np.round(nor * 127), -127, 127).astype(np.int8)
        uv = np.zeros((len(vs), 2))
        for i, v in enumerate(vs):
            c = cells[v[3]]
            n = c['size'] - 2 * PAD
            u, w = min(1, max(0, v[2][0])), min(1, max(0, v[2][1]))
            uv[i] = ((c['at'][0] + PAD + u * n) / ATLAS, (c['at'][1] + PAD + (1 - w) * n) / ATLAS)
        uv = np.round(uv * 65535).astype(np.uint16)
        col = np.array([[int(v[4] * 255)] * 3 + [255] for v in vs], np.uint8)
        assert len(vs) < 65536
        a = dict(
            POSITION=add(pos.tobytes(), 34962, 5126, len(vs), 'VEC3', dict(min=[float(x) for x in pos.min(0)], max=[float(x) for x in pos.max(0)])),
            NORMAL=add(nor.tobytes(), 34962, 5120, len(vs), 'VEC3', dict(normalized=True), 4),
            TEXCOORD_0=add(uv.tobytes(), 34962, 5123, len(vs), 'VEC2', dict(normalized=True)),
            COLOR_0=add(col.tobytes(), 34962, 5121, len(vs), 'VEC4', dict(normalized=True)),
        )
        meshes.append(dict(name=name, primitives=[dict(attributes=a, indices=add(np.array(index, np.uint16).tobytes(), 34963, 5123, len(index), 'SCALAR'), material=0)]))
        nodes.append(dict(name=name, mesh=len(meshes) - 1))
        if name.endswith('_far'):
            continue
        lo, hi = pos.min(0), pos.max(0)
        bounds[name] = dict(min=[round(float(x), 2) + 0.0 for x in lo], max=[round(float(x), 2) + 0.0 for x in hi], tris=len(index) // 3)
    while len(blob) % 4:
        blob.append(0)
    doc = dict(asset=dict(version='2.0', generator='build_map_props.py'), extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'], scene=0, scenes=[dict(nodes=list(range(len(nodes))))],
               nodes=nodes, meshes=meshes, materials=[dict(name='props')], accessors=acc, bufferViews=views, buffers=[dict(byteLength=len(blob))])
    js = json.dumps(doc, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    with open(f'{out}/props.glb', 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(blob)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(blob), 0x004E4942) + blob)
    json.dump(bounds, open(f'{out}/props.json', 'w'), indent=1)
    here = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../src/features/games/games/nightfall/engine/maps')
    with open(f'{here}/{map_id}.props.ts', 'w') as f:
        f.write(f"/** Written by tools/nightfall/build_map_props.py: bounds (metres, origin at the middle of the foot) of the models in assets/nightfall/maps/{map_id}/props.glb. */\n")
        f.write(f"export const {map_id.upper()}_PROPS = {{\n")
        for k, b in bounds.items():
            f.write(f"  {k}: {{ min: {b['min']}, max: {b['max']} }},\n")
        f.write("} satisfies Record<string, { min: [number, number, number]; max: [number, number, number] }>;\n")
    print('assets used:', ', '.join(sorted({c['asset'] for c in cells.values()})), '| total tris', sum(b['tris'] for b in bounds.values()), 'glb KB', (len(js) + len(blob)) // 1024)


if __name__ == '__main__':
    build(sys.argv[1], sys.argv[2], sys.argv[3])
