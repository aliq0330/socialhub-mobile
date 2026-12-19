#!/usr/bin/env python3
"""Builds the avatar wings (assets/avatars/wings/) from the Meshy wing GLB the owner uploaded (2026-12-19).

The full-resolution source file (16.7 MB) is NOT in the repository (RULES.md M.3); pass its path:

    python3 tools/avatars/build_wings.py --src Meshy_AI_Celestial_Wings_20261215_animate.glb --out assets/avatars/wings --id celestial

Needs: python3.11+, numpy, pillow (same as build_avatars.py).

What it writes (React Native cannot decode a picture inside a GLB, so pictures are separate files):
  <id>.glb          one skinned mesh + the wings' own 20-bone Meshy rig (two wing arms: the bones the runtime flutters), no pictures
  <id>_base.jpg     base colour, 1024 px
  <id>_normal.jpg   normal map, 1024 px
  <id>_mr.jpg       metallic (B) / roughness (G), 512 px
  <id>.json         what the runtime needs to place them (see below), read by the tests

The wings are not skinned to the body: the runtime hangs them on the body's upper-back bone (Spine2), at the middle of the two
collar bones, so every clip carries them. The values below are the ones the owner fitted in the wing lab page (2026-12-19) and
found exact for the body; the runtime reads them from <id>.json:
  centre   the middle of the wings' own bounding box (metres, in the file's space): the wings are moved so this point is the pivot
  scale    0.78 (of the 1.9 m model space, the same for both bodies: the runtime scales the models themselves)
  offset   [x, y, z] from the shoulder middle, in the model's own space: [0, 0, -0.12] (12 cm behind the collar bones)
  turn     the wings face the back: turned half a circle around the up axis
  arms     the two wing arm bones the flutter bends (the first turns with +angle, the second with -angle, around their own Y axis)
"""
import argparse
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_avatars import Writer, accessor_raw, read_glb, textures  # noqa: E402

TEX_SIZE = {'base': 1024, 'normal': 1024, 'mr': 512}
JPEG_Q = {'base': 86, 'normal': 88, 'mr': 80}

# what the owner's lab page fitted (defaults of its sliders)
SCALE = 0.78
OFFSET = [0.0, 0.0, -0.12]
ARM_BONES = ['Bone_002', 'Bone_004']


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--src', required=True)
    ap.add_argument('--out', required=True)
    ap.add_argument('--id', default='celestial')
    a = ap.parse_args()
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    doc, bin_ = read_glb(a.src)

    mesh_nodes = [i for i, n in enumerate(doc['nodes']) if 'mesh' in n]
    assert len(mesh_nodes) == 1 and len(doc['skins']) == 1, 'expected one skinned mesh'
    prim = doc['meshes'][0]['primitives'][0]
    w = Writer()
    attrs = {}
    for name in ('POSITION', 'NORMAL', 'TEXCOORD_0', 'JOINTS_0', 'WEIGHTS_0'):
        attrs[name] = w.add(accessor_raw(doc, bin_, prim['attributes'][name]), doc['accessors'][prim['attributes'][name]], 34962)
    indices = w.add(accessor_raw(doc, bin_, prim['indices']), doc['accessors'][prim['indices']], 34963)
    skin = dict(doc['skins'][0])
    skin['inverseBindMatrices'] = w.add(accessor_raw(doc, bin_, skin['inverseBindMatrices']), doc['accessors'][skin['inverseBindMatrices']])
    nodes = [dict(n) for n in doc['nodes']]
    names = [n['name'] for n in nodes]
    for b in ARM_BONES:
        assert b in names, f'no bone {b}'
    # the file's nodes get a "Wing_" prefix so no name can meet a node of the body (the animation mixer finds nodes by name)
    for n in nodes:
        n['name'] = 'Wing_' + n['name']
    new = {
        'asset': {'version': '2.0', 'generator': 'tools/avatars/build_wings.py'},
        'scene': 0,
        'scenes': doc['scenes'],
        'nodes': nodes,
        'skins': [skin],
        'meshes': [{'name': 'Wing_Mesh', 'primitives': [{'attributes': attrs, 'indices': indices, 'material': 0}]}],
        'materials': [{'name': 'Wings', 'doubleSided': True}],
    }
    (out / f'{a.id}.glb').write_bytes(w.glb(new))

    imgs = textures(doc, bin_)
    sizes = {}
    for k, im in imgs.items():
        im = im.convert('RGB')
        size = min(TEX_SIZE[k], im.width)
        if im.width != size:
            im = im.resize((size, size), Image.LANCZOS)
        im.save(out / f'{a.id}_{k}.jpg', 'JPEG', quality=JPEG_Q[k], optimize=True)
        sizes[k] = size

    pos = doc['accessors'][prim['attributes']['POSITION']]
    mn, mx = np.array(pos['min']), np.array(pos['max'])
    info = {
        'id': a.id,
        'triangles': doc['accessors'][prim['indices']]['count'] // 3,
        'vertices': pos['count'],
        'joints': len(skin['joints']),
        'size': [round(float(v), 4) for v in (mx - mn)],
        'centre': [round(float(v), 4) for v in (mn + mx) / 2],
        'scale': SCALE,
        'offset': OFFSET,
        'arms': ['Wing_' + b for b in ARM_BONES],
        'pictures': sizes,
    }
    (out / f'{a.id}.json').write_text(json.dumps(info, indent=2) + '\n')
    print(json.dumps(info, indent=2))
    for f in sorted(out.iterdir()):
        print(f.name, f.stat().st_size)


if __name__ == '__main__':
    main()
