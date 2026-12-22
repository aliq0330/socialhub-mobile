#!/usr/bin/env python3
"""Builds the app's two avatars (assets/avatars/) from the two Meshy GLB files the owner uploaded (2026-12-16).

The full-resolution source files are NOT in the repository (it is public, RULES.md M.3); pass their paths:

    python3 tools/avatars/build_avatars.py --male  <Meshy_AI_Crimson_Sentinel_..._animate.glb> \
                                          --female <Meshy_AI_Female_Character_20k_Poly_..._animate.glb> \
                                          --out assets/avatars

Needs: python3.11+, numpy, pillow.

Since 2026-12-22 `clips.glb` comes from `tools/avatars/build_clips.py` (docs/ANIMATIONS.md). This script still writes one from the source files' own
animations: run `build_clips.py` after it.

What it writes (React Native cannot decode a picture inside a GLB, so pictures are separate files):
  male.glb / female.glb   one skinned mesh + the Meshy "mixamorig" skeleton (52 joints), no pictures, no animations
  <sex>_base.jpg          base colour, 1024 px
  <sex>_normal.jpg        normal map, 1024 px
  <sex>_mr.jpg            metallic (B) / roughness (G), 512 px
  clips.glb               the skeleton + every animation of the man's file (13 clips) and the woman's walking and running
                          (name suffix ".f" is dropped on load: the woman's own Walking / Running replace the man's)
  info.json               what was built (heights, joints, clip names), read by the tests

Only joint rotations and the hips' translation are kept in the clips (bone lengths differ between the two bodies).
Root motion: a clip whose hips move sideways (stepping, standing up) is made "in place": the hips' x/z track is held at the
first frame's value so the avatar does not walk out of its spot in a room (the vertical motion and every joint rotation stay).
"""
import argparse
import io
import json
import struct
import sys
from pathlib import Path

import numpy as np
from PIL import Image

TEX_SIZE = {'base': 1024, 'normal': 1024, 'mr': 512}
JPEG_Q = {'base': 88, 'normal': 92, 'mr': 85}
LOCK_RANGE = 0.15  # metres: a hips x/z excursion above this is root motion, not sway


def read_glb(path):
    data = Path(path).read_bytes()
    jlen = struct.unpack('<I', data[12:16])[0]
    doc = json.loads(data[20:20 + jlen])
    off = 20 + jlen
    blen = struct.unpack('<I', data[off:off + 4])[0]
    return doc, data[off + 8:off + 8 + blen]


def view_bytes(doc, bin_, i):
    v = doc['bufferViews'][i]
    o = v.get('byteOffset', 0)
    return bin_[o:o + v['byteLength']], v


def accessor_raw(doc, bin_, ai):
    """The tightly packed bytes of an accessor (no stride, no sparse in Meshy exports: checked)."""
    a = doc['accessors'][ai]
    assert 'sparse' not in a, 'sparse accessor'
    raw, view = view_bytes(doc, bin_, a['bufferView'])
    assert not view.get('byteStride'), 'strided view'
    n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}[a['type']]
    size = {5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4}[a['componentType']]
    o = a.get('byteOffset', 0)
    return raw[o:o + a['count'] * n * size]


class Writer:
    """Collects accessors into one new binary buffer."""

    def __init__(self):
        self.bin = bytearray()
        self.views = []
        self.accessors = []

    def add(self, raw, template, target=None):
        while len(self.bin) % 4:
            self.bin.append(0)
        view = {'buffer': 0, 'byteOffset': len(self.bin), 'byteLength': len(raw)}
        if target:
            view['target'] = target
        self.bin += raw
        self.views.append(view)
        acc = {k: v for k, v in template.items() if k not in ('bufferView', 'byteOffset', 'sparse')}
        acc['bufferView'] = len(self.views) - 1
        self.accessors.append(acc)
        return len(self.accessors) - 1

    def glb(self, doc):
        doc = dict(doc)
        doc['buffers'] = [{'byteLength': len(self.bin)}]
        doc['bufferViews'] = self.views
        doc['accessors'] = self.accessors
        j = json.dumps(doc, separators=(',', ':')).encode()
        j += b' ' * (-len(j) % 4)
        b = bytes(self.bin) + b'\0' * (-len(self.bin) % 4)
        return struct.pack('<4sII', b'glTF', 2, 12 + 8 + len(j) + 8 + len(b)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(b), b'BIN\0') + b


def node_index(doc, name):
    return next(i for i, n in enumerate(doc['nodes']) if n['name'] == name)


def convert_animations(doc, bin_, w, names, rename=None, lock=True):
    """Copies the named animations into the writer; returns (animations, report)."""
    hips = node_index(doc, 'mixamorig:Hips')
    out, report = [], {}
    cache = {}

    def copy(ai, edit=None):
        key = (ai, edit is not None)
        if key not in cache:
            raw = accessor_raw(doc, bin_, ai)
            if edit is not None:
                raw = edit(np.frombuffer(raw, dtype=np.float32).reshape(-1, 3).copy()).astype(np.float32).tobytes()
            cache[key] = w.add(raw, doc['accessors'][ai])
        return cache[key]

    for a in doc['animations']:
        if a['name'] not in names:
            continue
        samplers, channels, sampler_map = [], [], {}
        locked = False
        for ch in a['channels']:
            s = a['samplers'][ch['sampler']]
            tgt = ch['target']
            # Only rotations (every joint) and the hips' translation are kept: the skeletons of the man and the woman have
            # different bone lengths, so other translations would stretch the other body; scale tracks are all 1.
            if tgt['path'] == 'scale' or (tgt['path'] == 'translation' and tgt['node'] != hips):
                continue
            edit = None
            if lock and tgt['node'] == hips and tgt['path'] == 'translation':
                v = np.frombuffer(accessor_raw(doc, bin_, s['output']), dtype=np.float32).reshape(-1, 3)
                if max(np.ptp(v[:, 0]), np.ptp(v[:, 2])) > LOCK_RANGE:
                    locked = True

                    def edit(arr):
                        arr[:, 0] = arr[0, 0]
                        arr[:, 2] = arr[0, 2]
                        return arr
            key = (ch['sampler'], edit is not None)
            if key not in sampler_map:
                samplers.append({'input': copy(s['input']), 'output': copy(s['output'], edit), 'interpolation': s.get('interpolation', 'LINEAR')})
                sampler_map[key] = len(samplers) - 1
            channels.append({'sampler': sampler_map[key], 'target': {'node': tgt['node'], 'path': tgt['path']}})
        dur = float(doc['accessors'][a['samplers'][0]['input']]['max'][0])
        name = rename(a['name']) if rename else a['name']
        out.append({'name': name, 'samplers': samplers, 'channels': channels})
        report[name] = {'seconds': round(dur, 3), 'inPlaceLocked': locked}
    return out, report


def textures(doc, bin_):
    """base / normal / mr pictures as PIL images, found through the material."""
    mat = doc['materials'][0]
    pbr = mat['pbrMetallicRoughness']
    idx = {'base': pbr['baseColorTexture']['index'], 'normal': mat['normalTexture']['index'], 'mr': pbr['metallicRoughnessTexture']['index']}
    out = {}
    for k, ti in idx.items():
        src = doc['textures'][ti]['source']
        raw, _ = view_bytes(doc, bin_, doc['images'][src]['bufferView'])
        out[k] = Image.open(io.BytesIO(raw))
    return out


def save_pictures(imgs, out, sex):
    sizes = {}
    for k, im in imgs.items():
        im = im.convert('RGB')
        size = min(TEX_SIZE[k], im.width)
        if im.width != size:
            im = im.resize((size, size), Image.LANCZOS)
        im.save(out / f'{sex}_{k}.jpg', 'JPEG', quality=JPEG_Q[k], optimize=True)
        sizes[k] = size
    return sizes


def build_body(doc, bin_, sex, out):
    w = Writer()
    mesh_nodes = [i for i, n in enumerate(doc['nodes']) if 'mesh' in n]
    assert len(mesh_nodes) == 1 and len(doc['skins']) == 1, 'expected one skinned mesh'
    prim = doc['meshes'][0]['primitives'][0]
    attrs = {}
    for name in ('POSITION', 'NORMAL', 'TEXCOORD_0', 'JOINTS_0', 'WEIGHTS_0'):
        attrs[name] = w.add(accessor_raw(doc, bin_, prim['attributes'][name]), doc['accessors'][prim['attributes'][name]], 34962)
    indices = w.add(accessor_raw(doc, bin_, prim['indices']), doc['accessors'][prim['indices']], 34963)
    skin = dict(doc['skins'][0])
    skin['inverseBindMatrices'] = w.add(accessor_raw(doc, bin_, skin['inverseBindMatrices']), doc['accessors'][skin['inverseBindMatrices']])
    new = {
        'asset': {'version': '2.0', 'generator': 'tools/avatars/build_avatars.py'},
        'scene': 0,
        'scenes': doc['scenes'],
        'nodes': doc['nodes'],
        'skins': [skin],
        'meshes': [{'name': 'Body', 'primitives': [{'attributes': attrs, 'indices': indices, 'material': 0}]}],
        'materials': [{'name': 'Avatar', 'doubleSided': True}],
    }
    (out / f'{sex}.glb').write_bytes(w.glb(new))
    pos = doc['accessors'][prim['attributes']['POSITION']]
    return {
        'triangles': doc['accessors'][prim['indices']]['count'] // 3,
        'vertices': pos['count'],
        'height': round(pos['max'][1] - pos['min'][1], 4),
        'joints': len(skin['joints']),
    }


def build_clips(male, female, out):
    doc, bin_ = male
    w = Writer()
    names = {a['name'] for a in doc['animations']}
    anims, report = convert_animations(doc, bin_, w, names)
    # the woman's own walking and running (same skeleton, her proportions): stored as "<name>.f"
    fdoc, fbin = female
    # the woman's node list equals the man's (same Meshy rig): checked by the names
    assert [n['name'] for n in fdoc['nodes']] == [n['name'] for n in doc['nodes']], 'skeletons differ'
    f_anims, f_report = convert_animations(fdoc, fbin, w, {'Walking', 'Running'}, rename=lambda n: n + '.f')
    nodes = [{k: v for k, v in n.items() if k not in ('mesh', 'skin')} for n in doc['nodes']]
    new = {'asset': {'version': '2.0', 'generator': 'tools/avatars/build_avatars.py'}, 'scene': 0, 'scenes': doc['scenes'], 'nodes': nodes, 'animations': anims + f_anims}
    (out / 'clips.glb').write_bytes(w.glb(new))
    return {**report, **f_report}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--male', required=True)
    ap.add_argument('--female', required=True)
    ap.add_argument('--out', default='assets/avatars')
    args = ap.parse_args()
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    src = {'male': read_glb(args.male), 'female': read_glb(args.female)}
    info = {}
    for sex, (doc, bin_) in src.items():
        body = build_body(doc, bin_, sex, out)
        body['pictures'] = save_pictures(textures(doc, bin_), out, sex)
        hips = doc['nodes'][node_index(doc, 'mixamorig:Hips')]
        body['hipsRestY'] = round(hips['translation'][1], 4)
        info[sex] = body
    info['clips'] = build_clips(src['male'], src['female'], out)
    (out / 'info.json').write_text(json.dumps(info, indent=2, ensure_ascii=False) + '\n')
    for p in sorted(out.iterdir()):
        print(f'{p.name:22s}{p.stat().st_size // 1024:6d} KB')


if __name__ == '__main__':
    sys.exit(main())
