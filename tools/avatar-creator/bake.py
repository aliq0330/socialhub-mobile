#!/usr/bin/env python3
"""Stage 2 of the avatar-creator bake (stage 1: prepare.py + the Ara exports it lists).

Reads the Ara 3D Gen exports (MakeHuman CC0 data) from <work>/<sex>/out and writes the app assets to
assets/avatar-creator/<sex>/:

  base.glb        skeleton (65 Mixamo-named bones + jaw/eyes) and the body split into parts (body, eyes, brows, lashes,
                  mouth, underwear); the 20 facial expression blend shapes stay real glTF morph targets (GPU).
  shapes.bin      every shape morph target (face + body) as sparse, int16-quantised vertex deltas (position + normal) per
                  part; the morph names, ranges, bone offsets and heights are in manifest.json. Each target is the exact
                  geometry difference between two exports of the same character, so it is MakeHuman's own anatomy.
  items/<id>.glb  one wardrobe item (hair, beard, clothes, shoes, hat, accessories) skinned to the same skeleton, with a
                  per-vertex binding to the 4 nearest body vertices (so it follows every body morph) and, in the manifest,
                  the body vertices MakeHuman hides under it (no body poking through clothes).
  anims.glb       the animation clips (bone rotations + hip translation).
  textures/*      every picture as a separate JPEG/PNG (React Native cannot decode pictures inside a GLB).
  manifest.json   everything the runtime needs to know about the files above.

Usage: python3 tools/avatar-creator/bake.py <work dir> [male|female ...]
Requires numpy and Pillow.
"""
import io
import json
import os
import struct
import sys
import time

import numpy as np
from PIL import Image

from correspond import correspond, prim_vertex_sets, shared_attr
from glbio import Glb, GlbWriter
from recipe import BIPOLAR, BROW_STYLES, CLIPS, EYE_COLORS, ITEMS, MACROS, SKIN_TEXTURES, UNIPOLAR

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT_ROOT = os.path.join(ROOT, 'assets', 'avatar-creator')
FORMAT_VERSION = 1

PARTS = {
    'body': ['Skin', 'Skin details', 'Mouth'],
    'eyes': ['Eyes'],
    'brows': ['Eyebrows'],
    'lashes': ['Eyelashes'],
    'mouth': ['Teeth', 'Tongue'],
    'underwear': ['Briefs'],
}
BASE_MATERIALS = {m for ms in PARTS.values() for m in ms}
# material -> (texture stem, max size, jpeg, neutralise for tinting)
BASE_TEXTURES = {
    'Skin': None,
    'Skin details': ('skin_details', 512, False, False),
    'Eyes': None,
    'Eyebrows': ('brows', 256, False, True),
    'Eyelashes': ('lashes', 256, False, False),
    'Teeth': ('teeth', 128, False, False),
    'Tongue': ('tongue', 128, True, False),
    'Briefs': ('underwear', 512, True, False),
}
POS_EPS = 2e-4  # 0.2 mm: smaller vertex movements are not stored
JOINT_EPS = 1e-5
TINT_SLOTS = {'hair', 'beard'}


def rle(sorted_idx):
    """Sorted int list -> [[start, length], ...]."""
    out = []
    for i in sorted_idx:
        i = int(i)
        if out and out[-1][0] + out[-1][1] == i:
            out[-1][1] += 1
        else:
            out.append([i, 1])
    return out


def image_from(g, tex_index):
    img = g.doc['textures'][tex_index]['source']
    raw, _ = g.image_bytes(img)
    return Image.open(io.BytesIO(raw))


def neutral(img):
    """Grey-scale picture with mean luminance ~0.62 over opaque pixels, alpha kept: a material colour then gives the real colour."""
    rgba = np.asarray(img.convert('RGBA')).astype(np.float32) / 255.0
    lum = rgba[..., 0] * 0.299 + rgba[..., 1] * 0.587 + rgba[..., 2] * 0.114
    opaque = rgba[..., 3] > 0.5
    mean = float(lum[opaque].mean()) if opaque.any() else 0.3
    g = np.clip(lum * (0.62 / max(mean, 0.02)), 0, 1)
    return Image.fromarray((np.stack([g, g, g, rgba[..., 3]], axis=-1) * 255).astype(np.uint8), 'RGBA')


def save_texture(img, path_no_ext, size, jpeg, make_neutral=False):
    if make_neutral:
        img = neutral(img)  # RGBA: grey + alpha (LA PNGs are not certain to upload through expo-gl)
    img.thumbnail((size, size), Image.LANCZOS)
    if jpeg:
        p = path_no_ext + '.jpg'
        img.convert('RGB').save(p, quality=85, optimize=True)
    else:
        p = path_no_ext + '.png'
        img.save(p, optimize=True)
    return os.path.basename(p)


def has_alpha(img):
    if img.mode not in ('RGBA', 'LA', 'P'):
        return False
    a = np.asarray(img.convert('RGBA'))[..., 3]
    return bool((a < 250).any())


class Base:
    """The base export split into parts with compact vertex buffers."""

    def __init__(self, path):
        self.g = Glb(path)
        g = self.g
        self.mesh = g.doc['meshes'][0]
        self.pos = shared_attr(g, 'POSITION')
        self.nrm = shared_attr(g, 'NORMAL')
        self.uv = g.accessor(self.mesh['primitives'][0]['attributes']['TEXCOORD_0']).astype(np.float32)
        self.joints = g.accessor(self.mesh['primitives'][0]['attributes']['JOINTS_0']).astype(np.uint16)
        self.weights = g.accessor(self.mesh['primitives'][0]['attributes']['WEIGHTS_0']).astype(np.float32)
        self.sets = prim_vertex_sets(g)
        self.parts = {}
        for part, mats in PARTS.items():
            prims = [p for p in self.mesh['primitives'] if g.doc['materials'][p['material']]['name'] in mats]
            if not prims:
                continue
            verts = np.unique(np.concatenate([g.accessor(p['indices']).ravel() for p in prims]))
            remap = np.full(len(self.pos), -1, np.int64)
            remap[verts] = np.arange(len(verts))
            tris = [(g.doc['materials'][p['material']]['name'], remap[g.accessor(p['indices']).ravel()]) for p in prims]
            self.parts[part] = {'verts': verts, 'remap': remap, 'tris': tris}
        self.face_names = self.mesh.get('extras', {}).get('targetNames', [])
        self.face = [g.accessor(t['POSITION']).astype(np.float32) for t in self.mesh['primitives'][0].get('targets', [])]
        skin = g.doc['skins'][0]
        self.joint_nodes = skin['joints']
        self.joint_names = [g.doc['nodes'][j]['name'] for j in skin['joints']]
        self.ibm = g.accessor(skin['inverseBindMatrices']).astype(np.float32)
        body = self.parts['body']['verts']
        self.height = float(self.pos[body][:, 1].max() - self.pos[body][:, 1].min())


def joint_translations(g):
    return {n['name']: np.array(n.get('translation', [0, 0, 0]), np.float64) for n in g.doc['nodes'] if 'mesh' not in n}


def variant_deltas(base, path):
    """Full-vertex position/normal deltas of a variant, its joint deltas and its body height."""
    v = Glb(path)
    c = correspond(base.g, v)
    vp, vn = shared_attr(v, 'POSITION'), shared_attr(v, 'NORMAL')
    ok = c >= 0
    dp = np.zeros_like(base.pos)
    dn = np.zeros_like(base.nrm)
    dp[ok] = vp[c[ok]] - base.pos[ok]
    dn[ok] = vn[c[ok]] - base.nrm[ok]
    # Underwear is regenerated per shape by Ara (different UVs): it takes the delta of the nearest body vertex instead.
    missing = np.where(~ok)[0]
    if len(missing):
        src = np.where(ok)[0]
        src = src[np.isin(src, base.parts['body']['verts'])]
        nn = nearest(base.pos[missing], base.pos[src], k=1)[0][:, 0]
        dp[missing] = dp[src[nn]]
        dn[missing] = 0
    jb, jv = joint_translations(base.g), joint_translations(v)
    joints = {}
    for name in base.joint_names:
        d = jv.get(name, jb[name]) - jb[name]
        if np.abs(d).max() > JOINT_EPS:
            joints[name] = [round(float(x), 6) for x in d]
    body = base.parts['body']['verts']
    pb = vp[np.unique(c[body][c[body] >= 0])]
    height = float(pb[:, 1].max() - pb[:, 1].min())
    return dp, dn, joints, height, int((~ok).sum())


def nearest(q, pts, k=4, chunk=256):
    """Brute-force k nearest neighbours (indices, distances)."""
    idx = np.zeros((len(q), k), np.int64)
    dist = np.zeros((len(q), k), np.float64)
    p2 = (pts ** 2).sum(1)
    for s in range(0, len(q), chunk):
        qq = q[s:s + chunk]
        d = (qq ** 2).sum(1)[:, None] + p2[None, :] - 2 * qq @ pts.T
        part = np.argpartition(d, k - 1, axis=1)[:, :k]
        pd = np.take_along_axis(d, part, axis=1)
        order = np.argsort(pd, axis=1)
        idx[s:s + chunk] = np.take_along_axis(part, order, axis=1)
        dist[s:s + chunk] = np.sqrt(np.maximum(np.take_along_axis(pd, order, axis=1), 0))
    return idx, dist


class ShapeWriter:
    """shapes.bin: for each (target, part) entry: uint16 indices, int16 xyz position deltas, int16 xyz normal deltas.
    Offsets, counts and scales are listed in the manifest (`shapes.entries`)."""

    def __init__(self):
        self.buf = io.BytesIO()
        self.entries = []

    def _align(self):
        pad = (4 - self.buf.tell() % 4) % 4
        self.buf.write(b'\0' * pad)

    def add(self, target, part, part_verts, dp_full, dn_full):
        dp = dp_full[part_verts]
        dn = dn_full[part_verts] if part == 'body' else np.zeros_like(dp)
        moved = np.where(np.linalg.norm(dp, axis=1) > POS_EPS)[0]
        if len(moved) == 0:
            return 0
        pscale = float(np.abs(dp[moved]).max()) / 32767.0
        nscale = float(np.abs(dn[moved]).max()) / 32767.0 if np.abs(dn[moved]).max() > 0 else 0.0
        self._align()
        off = self.buf.tell()
        self.buf.write(moved.astype(np.uint16).tobytes())
        self._align()
        poff = self.buf.tell()
        self.buf.write(np.round(dp[moved] / pscale).astype(np.int16).tobytes())
        self._align()
        noff = self.buf.tell()
        if nscale > 0:
            self.buf.write(np.round(dn[moved] / nscale).astype(np.int16).tobytes())
        self.entries.append({'target': target, 'part': part, 'count': int(len(moved)), 'indexOffset': off, 'positionOffset': poff,
                             'positionScale': pscale, 'normalOffset': noff if nscale > 0 else -1, 'normalScale': nscale})
        return int(len(moved))


def armature_nodes(g):
    """Copies of every non-mesh node (the armature), with the children remapped; returns (nodes, old->new, roots)."""
    keep = [i for i, n in enumerate(g.doc['nodes']) if 'mesh' not in n]
    remap = {old: new for new, old in enumerate(keep)}
    nodes = []
    for old in keep:
        n = dict(g.doc['nodes'][old])
        if 'children' in n:
            n['children'] = [remap[c] for c in n['children'] if c in remap]
        nodes.append(n)
    children = {c for n in nodes for c in n.get('children', [])}
    roots = [i for i in range(len(nodes)) if i not in children]
    return nodes, remap, roots


def material_entry(g, mi, tex_file, alpha_override=None):
    m = g.doc['materials'][mi]
    pbr = m.get('pbrMetallicRoughness', {})
    return {
        'name': m['name'],
        'texture': tex_file,
        'color': [round(float(x), 4) for x in pbr.get('baseColorFactor', [1, 1, 1, 1])],
        'roughness': float(pbr.get('roughnessFactor', 1)),
        'metalness': float(pbr.get('metallicFactor', 0)),
        'alphaMode': alpha_override or m.get('alphaMode', 'OPAQUE'),
        'alphaCutoff': float(m.get('alphaCutoff', 0.5)),
        'doubleSided': bool(m.get('doubleSided', False)),
    }


def write_skinned_glb(path, armature_src, meshes, extras=None, quantize=False):
    """meshes: list of (name, vertex arrays dict, [(material name, tri indices)], face targets [(name, sparse idx, vals)])."""
    nodes, remap, roots = armature_nodes(armature_src)
    skin_src = armature_src.doc['skins'][0]
    doc = {'asset': {'version': '2.0', 'generator': 'SocialHub avatar-creator bake (MakeHuman CC0 via Ara 3D Gen)'},
           'scenes': [{'nodes': []}], 'scene': 0, 'nodes': nodes, 'meshes': [], 'materials': [], 'skins': []}
    if extras:
        doc['asset']['extras'] = extras
    w = GlbWriter(doc)
    ibm = armature_src.accessor(skin_src['inverseBindMatrices']).astype(np.float32)
    doc['skins'].append({'joints': [remap[j] for j in skin_src['joints']], 'inverseBindMatrices': w.add(ibm, 'MAT4')})
    if 'skeleton' in skin_src and skin_src['skeleton'] in remap:
        doc['skins'][0]['skeleton'] = remap[skin_src['skeleton']]
    mat_index = {}
    for name, va, tris, targets in meshes:
        if quantize:
            # KHR_mesh_quantization: int8 normals, uint16 UVs, uint8 joints and weights (about 40% smaller files)
            n8 = np.zeros((len(va['NORMAL']), 4), np.int8)
            nrm = va['NORMAL'] / np.maximum(np.linalg.norm(va['NORMAL'], axis=1, keepdims=True), 1e-9)
            n8[:, :3] = np.clip(np.round(nrm * 127), -127, 127).astype(np.int8)
            uv = va['TEXCOORD_0']
            uv_ok = uv.min() >= 0 and uv.max() <= 1
            wq = np.round(va['WEIGHTS_0'] / np.maximum(va['WEIGHTS_0'].sum(1, keepdims=True), 1e-9) * 255).astype(np.int32)
            wq[np.arange(len(wq)), wq.argmax(1)] += 255 - wq.sum(1)
            assert va['JOINTS_0'].max() < 256
            attrs = {
                'POSITION': w.add(va['POSITION'].astype(np.float32), 'VEC3', 34962, minmax=True),
                'NORMAL': w.add_padded_vec3(n8),
                'TEXCOORD_0': w.add(np.round(uv * 65535).astype(np.uint16), 'VEC2', 34962, normalized=True) if uv_ok else w.add(uv.astype(np.float32), 'VEC2', 34962),
                'JOINTS_0': w.add(va['JOINTS_0'].astype(np.uint8), 'VEC4', 34962),
                'WEIGHTS_0': w.add(wq.astype(np.uint8), 'VEC4', 34962, normalized=True),
            }
            doc.setdefault('extensionsUsed', []).append('KHR_mesh_quantization')
            doc.setdefault('extensionsRequired', []).append('KHR_mesh_quantization')
        else:
            attrs = {
                'POSITION': w.add(va['POSITION'].astype(np.float32), 'VEC3', 34962, minmax=True),
                'NORMAL': w.add(va['NORMAL'].astype(np.float32), 'VEC3', 34962),
                'TEXCOORD_0': w.add(va['TEXCOORD_0'].astype(np.float32), 'VEC2', 34962),
                'JOINTS_0': w.add(va['JOINTS_0'].astype(np.uint16), 'VEC4', 34962),
                'WEIGHTS_0': w.add(va['WEIGHTS_0'].astype(np.float32), 'VEC4', 34962),
            }
        for extra in ('_BINDIDX', '_BINDW'):
            if extra in va:
                arr = va[extra]
                attrs[extra] = w.add(arr, 'VEC4', 34962, normalized=arr.dtype == np.uint8)
        tacc = []
        for tname, idx, vals in targets:
            tacc.append({'POSITION': w.add_sparse(len(va['POSITION']), idx, vals)})
        prims = []
        for mname, tri in tris:
            if mname not in mat_index:
                mat_index[mname] = len(doc['materials'])
                doc['materials'].append({'name': mname, 'pbrMetallicRoughness': {'baseColorFactor': [1, 1, 1, 1], 'metallicFactor': 0, 'roughnessFactor': 1}})
            n = len(va['POSITION'])
            prim = {'attributes': attrs, 'indices': w.add(tri.astype(np.uint16 if n < 65536 else np.uint32), 'SCALAR', 34963), 'material': mat_index[mname]}
            if tacc:
                prim['targets'] = tacc
            prims.append(prim)
        mesh = {'name': name, 'primitives': prims}
        if targets:
            mesh['extras'] = {'targetNames': [t[0] for t in targets]}
            mesh['weights'] = [0.0] * len(targets)
        doc['meshes'].append(mesh)
        doc['nodes'].append({'name': name, 'mesh': len(doc['meshes']) - 1, 'skin': 0})
        doc['scenes'][0]['nodes'].append(len(doc['nodes']) - 1)
    doc['scenes'][0]['nodes'] = roots + doc['scenes'][0]['nodes']
    w.write(path)


def part_arrays(base, part):
    v = base.parts[part]['verts']
    return {'POSITION': base.pos[v], 'NORMAL': base.nrm[v], 'TEXCOORD_0': base.uv[v], 'JOINTS_0': base.joints[v], 'WEIGHTS_0': base.weights[v]}


def bake_sex(work, sex):
    t0 = time.time()
    src = os.path.join(work, sex, 'out')
    out = os.path.join(OUT_ROOT, sex)
    os.makedirs(os.path.join(out, 'textures'), exist_ok=True)
    os.makedirs(os.path.join(out, 'items'), exist_ok=True)
    f = lambda name: os.path.join(src, f'{sex}_{name}.glb')
    base = Base(f('base'))
    manifest = {'formatVersion': FORMAT_VERSION, 'sex': sex, 'source': 'MakeHuman CC0 via Ara 3D Gen (ara3d CLI); baked by tools/avatar-creator',
                'units': 'metres', 'baseHeight': round(base.height, 4), 'parts': {}, 'materials': {}, 'faceShapes': base.face_names,
                'morphs': {}, 'items': {}, 'variants': {'eyes': {}, 'brows': {}, 'skins': {}}, 'clips': [], 'joints': base.joint_names}

    # --- base textures and materials
    g = base.g
    tex_dir = os.path.join(out, 'textures')
    for part, mats in PARTS.items():
        if part not in base.parts:
            continue
        manifest['parts'][part] = {'vertexCount': int(len(base.parts[part]['verts'])), 'materials': [m for m, _ in base.parts[part]['tris']]}
    for mi, m in enumerate(g.doc['materials']):
        name = m['name']
        if name not in BASE_TEXTURES:
            continue
        if BASE_TEXTURES[name] is None:
            manifest['materials'][name] = material_entry(g, mi, None)
            continue
        stem, size, jpeg, neut = BASE_TEXTURES[name]
        pbr = m.get('pbrMetallicRoughness', {})
        tex = None
        if 'baseColorTexture' in pbr:
            tex = save_texture(image_from(g, pbr['baseColorTexture']['index']), os.path.join(tex_dir, stem), size, jpeg, neut)
        manifest['materials'][name] = material_entry(g, mi, tex)
        if neut:
            manifest['materials'][name]['tintable'] = True
    # the skin and eye pictures of the base are the first variant of the lists below: refer to those files
    manifest['materials']['Skin']['texture'] = f'skin_{SKIN_TEXTURES[sex][0]}.jpg'
    manifest['materials']['Eyes']['texture'] = f'eyes_{EYE_COLORS[0]}.png'

    # --- texture variants (eyes, brows, skins)
    def variant_texture(file_name, material, stem, size, jpeg, neut=False):
        vg = Glb(f(file_name))
        for m in vg.doc['materials']:
            if m['name'] == material and 'baseColorTexture' in m.get('pbrMetallicRoughness', {}):
                return save_texture(image_from(vg, m['pbrMetallicRoughness']['baseColorTexture']['index']), os.path.join(tex_dir, stem), size, jpeg, neut)
        return None

    for e in EYE_COLORS:
        manifest['variants']['eyes'][e] = variant_texture(f't_eyes_{e}', 'Eyes', f'eyes_{e}', 512, False)
    for b in BROW_STYLES:
        vg = Glb(f(f't_brows_{b}'))
        same = prim_vertex_sets(vg).get('Eyebrows')
        if same is None or len(same) != len(base.sets['Eyebrows']):
            print(f'  brows {b}: different mesh ({0 if same is None else len(same)} vs {len(base.sets["Eyebrows"])} vertices), skipped')
            continue
        manifest['variants']['brows'][b] = variant_texture(f't_brows_{b}', 'Eyebrows', f'brows_{b}', 256, False, True)
    for s in SKIN_TEXTURES[sex]:
        manifest['variants']['skins'][s] = variant_texture(f't_skin_{s}', 'Skin', f'skin_{s}', 1024, True)

    # --- shape morph targets
    shapes = ShapeWriter()
    recipe = []
    for mid, key, lo, hi, sexes in MACROS:
        if sex in sexes:
            recipe.append((mid, 'macro', True))
    for mid, mods, sexes in BIPOLAR:
        if sex in sexes:
            recipe.append((mid, 'bipolar', True))
    for mid, mods, sexes in UNIPOLAR:
        if sex in sexes:
            recipe.append((mid, 'unipolar', False))
    for mid, kind, two in recipe:
        entry = {'kind': kind, 'targets': {}}
        for sign in (('plus', 'minus') if two else ('plus',)):
            dp, dn, joints, height, unmatched = variant_deltas(base, f(f'm_{mid}_{sign}'))
            counts = {}
            for part in base.parts:
                n = shapes.add(f'{mid}:{sign}', part, base.parts[part]['verts'], dp, dn)
                if n:
                    counts[part] = n
            entry['targets'][sign] = {'vertices': counts, 'joints': joints, 'height': round(height, 4), 'unmatched': unmatched}
            if not counts:
                print(f'  WARNING {mid}:{sign} moves no vertex')
        manifest['morphs'][mid] = entry
    with open(os.path.join(out, 'shapes.bin'), 'wb') as fh:
        fh.write(shapes.buf.getvalue())
    manifest['shapes'] = {'file': 'shapes.bin', 'entries': shapes.entries}

    # --- base GLB: parts with their facial expression shapes (sparse POSITION targets)
    meshes = []
    for part, info in base.parts.items():
        va = part_arrays(base, part)
        targets = []
        for name, d in zip(base.face_names, base.face):
            dd = d[info['verts']]
            moved = np.where(np.linalg.norm(dd, axis=1) > POS_EPS)[0]
            if len(moved):
                targets.append((name, moved, dd[moved]))
        meshes.append((part, va, [(m, t) for m, t in info['tris']], targets))
    write_skinned_glb(os.path.join(out, 'base.glb'), g, meshes, {'parts': list(base.parts)})

    # --- wardrobe items
    body_part = base.parts['body']
    skin_verts = base.sets['Skin']
    skin_local = body_part['remap'][skin_verts]
    body_pos = base.pos[skin_verts]
    for iid, slot, key, value, sexes in ITEMS:
        if sex not in sexes:
            continue
        path = f(f'i_{iid}')
        if not os.path.exists(path):
            print(f'  item {iid}: export missing, skipped')
            continue
        cg = Glb(path)
        cnames = [cg.doc['nodes'][j]['name'] for j in cg.doc['skins'][0]['joints']]
        assert cnames == base.joint_names, f'{iid}: joint order differs'
        cmesh = cg.doc['meshes'][0]
        prims = [p for p in cmesh['primitives'] if cg.doc['materials'][p['material']]['name'] not in BASE_MATERIALS]
        if not prims:
            print(f'  item {iid}: no new geometry, skipped')
            continue
        # body vertices MakeHuman removed under this item
        c = correspond(base.g, cg, materials=PARTS['body'])
        hidden = np.where(c[body_part['verts']] < 0)[0]
        cpos = shared_attr(cg, 'POSITION')
        verts = np.unique(np.concatenate([cg.accessor(p['indices']).ravel() for p in prims]))
        remap = np.full(len(cpos), -1, np.int64)
        remap[verts] = np.arange(len(verts))
        attr0 = cmesh['primitives'][0]['attributes']
        va = {
            'POSITION': cpos[verts].astype(np.float32),
            'NORMAL': shared_attr(cg, 'NORMAL')[verts].astype(np.float32),
            'TEXCOORD_0': cg.accessor(attr0['TEXCOORD_0'])[verts].astype(np.float32),
            'JOINTS_0': cg.accessor(attr0['JOINTS_0'])[verts].astype(np.uint16),
            'WEIGHTS_0': cg.accessor(attr0['WEIGHTS_0'])[verts].astype(np.float32),
        }
        nn, dist = nearest(va['POSITION'].astype(np.float64), body_pos, k=4)
        wts = 1.0 / np.maximum(dist, 1e-4) ** 2
        wts /= wts.sum(1, keepdims=True)
        va['_BINDIDX'] = skin_local[nn].astype(np.uint16)
        q = np.round(wts * 255).astype(np.int32)
        q[:, 0] += 255 - q.sum(1)  # exact sum 255
        va['_BINDW'] = q.astype(np.uint8)
        tris = []
        mats = []
        for k, p in enumerate(prims):
            mi = p['material']
            m = cg.doc['materials'][mi]
            mkey = f'{iid}#{k}'
            pbr = m.get('pbrMetallicRoughness', {})
            tex = None
            alpha = None
            if 'baseColorTexture' in pbr:
                img = image_from(cg, pbr['baseColorTexture']['index'])
                transparent = has_alpha(img)
                size = 512
                tex = save_texture(img, os.path.join(tex_dir, f'item_{iid}_{k}'), size, not transparent, slot in TINT_SLOTS)
                if transparent and m.get('alphaMode', 'OPAQUE') == 'OPAQUE':
                    alpha = 'MASK'
            entry = material_entry(cg, mi, tex, alpha)
            if slot in TINT_SLOTS:
                entry['tintable'] = True
                entry['color'] = [1, 1, 1, entry['color'][3]]
            manifest['materials'][mkey] = entry
            tris.append((mkey, remap[cg.accessor(p['indices']).ravel()]))
            mats.append(mkey)
        write_skinned_glb(os.path.join(out, 'items', f'{iid}.glb'), cg, [(iid, va, tris, [])], quantize=True)
        manifest['items'][iid] = {'slot': slot, 'file': f'items/{iid}.glb', 'materials': mats, 'vertexCount': int(len(verts)),
                                  'triangles': int(sum(len(t) for _, t in tris) // 3), 'hideBody': rle(hidden),
                                  'maxBindDistance': round(float(dist[:, 0].max()), 4)}

    # --- clips
    cg = Glb(os.path.join(work, sex, 'clips', f'{sex}_clips.glb'))
    nodes, remap, roots = armature_nodes(cg)
    doc = {'asset': {'version': '2.0', 'generator': 'SocialHub avatar-creator bake (CMU motion via Ara 3D Gen)'}, 'scenes': [{'nodes': roots}], 'scene': 0,
           'nodes': nodes, 'animations': []}
    w = GlbWriter(doc)
    for a in cg.doc['animations']:
        samplers, channels = [], []
        for ch in a['channels']:
            node = ch['target'].get('node')
            if node not in remap or ch['target']['path'] == 'weights':
                continue
            s = a['samplers'][ch['sampler']]
            inp = cg.accessor(s['input']).astype(np.float32)
            outp = cg.accessor(s['output']).astype(np.float32)
            kind = {3: 'VEC3', 4: 'VEC4'}[outp.shape[1]]
            samplers.append({'input': w.add(inp, 'SCALAR', minmax=True), 'output': w.add(outp, kind), 'interpolation': s.get('interpolation', 'LINEAR')})
            channels.append({'sampler': len(samplers) - 1, 'target': {'node': remap[node], 'path': ch['target']['path']}})
        doc['animations'].append({'name': a['name'], 'samplers': samplers, 'channels': channels})
        manifest['clips'].append(a['name'])
    w.write(os.path.join(out, 'anims.glb'))

    with open(os.path.join(out, 'manifest.json'), 'w') as fh:
        json.dump(manifest, fh, separators=(',', ':'))
    print(f'{sex}: {len(manifest["morphs"])} morphs, {len(shapes.entries)} shape entries, {len(manifest["items"])} items, {time.time() - t0:.1f} s')


def main():
    work = sys.argv[1]
    for sex in sys.argv[2:] or ['male', 'female']:
        bake_sex(work, sex)


if __name__ == '__main__':
    main()
