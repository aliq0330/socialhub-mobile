#!/usr/bin/env python3
"""Bakes Kenney "Car Kit" (CC0) vehicles into the small, texture-free GLBs SocialHub Racing draws.

Why: React Native has no glTF image decoder, so the Kenney palette texture (`colormap.png`) is sampled once per vertex here and
stored as vertex colours (COLOR_0). The triangles painted with the car's body colour go into a second primitive whose material is
named `paint` (head and tail lamps likewise go to `head` and `tail`); the paint's vertex colours become a grey-scale shading factor (swatch colour / swatch mean), so the app multiplies the
player's paint into them and keeps Kenney's gradient. Everything else is material `base`.

Output layout (read by `src/features/games/games/racing/rendering/carMesh.ts`): one node per part, no hierarchy, translation only.
`body` (child parts such as `spoiler` are merged into it) and `wheel-front-left`, `wheel-front-right`, `wheel-back-left`,
`wheel-back-right`. Attributes: POSITION float32, NORMAL signed-byte normalised (KHR_mesh_quantization, byteStride 4), COLOR_0
unsigned-byte normalised VEC4; indices uint16. Identical vertices are welded after the colours are baked.
Kenney axes are kept: +z forward, +y up, +x left, ground at y = 0 (the app scales the car to its length).

Usage (the Kenney pack is NOT in the repository; see src/features/games/games/racing/assets/THIRD_PARTY.md):
  python3 -I tools/racing/bake_cars.py "<Car Kit>/Models/GLB format" src/features/games/games/racing/rendering/carMeshes.data.ts
Requires numpy and Pillow. Deterministic: the same input gives byte-identical output.
"""
import base64
import json
import struct
import sys

import numpy as np
from PIL import Image

# app vehicle id -> (Kenney model, paint swatch (column, row) in the 8 x 4 colormap grid)
CARS = {
    'aurora_gt': ('sedan-sports', (6, 1)),
    'vortex_r': ('race', (6, 1)),
    'nomad_x': ('hatchback-sports', (3, 1)),
    'falcon_s': ('sedan', (6, 1)),
    'pulse_e': ('race-future', (7, 1)),
}
# Head lamps (yellow) and tail lamps (red) of the Kenney palette: their own materials, so the app can light them and brake.
LIGHTS = {'head': (1, 3), 'tail': (2, 3)}
MATERIALS = ('base', 'paint', 'head', 'tail')
WHEELS = ('wheel-front-left', 'wheel-front-right', 'wheel-back-left', 'wheel-back-right')
GRID = (8, 4)

COMPONENT = {5126: np.float32, 5123: np.uint16, 5125: np.uint32, 5121: np.uint8}
WIDTH = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


def read_glb(path):
    data = open(path, 'rb').read()
    magic, _version, _length = struct.unpack('<4sII', data[:12])
    if magic != b'glTF':
        raise ValueError(f'{path}: not a GLB')
    jlen = struct.unpack('<I', data[12:16])[0]
    gltf = json.loads(data[20:20 + jlen])
    off = 20 + jlen
    blen = struct.unpack('<I', data[off:off + 4])[0]
    binary = data[off + 8:off + 8 + blen]

    def accessor(i):
        a = gltf['accessors'][i]
        view = gltf['bufferViews'][a['bufferView']]
        dtype = COMPONENT[a['componentType']]
        n = WIDTH[a['type']]
        size = np.dtype(dtype).itemsize * n
        stride = view.get('byteStride', size)
        start = view.get('byteOffset', 0) + a.get('byteOffset', 0)
        rows = [np.frombuffer(binary, dtype=dtype, count=n, offset=start + k * stride) for k in range(a['count'])]
        return np.array(rows).reshape(a['count'], n)

    return gltf, accessor


def palette(path):
    srgb = np.asarray(Image.open(path).convert('RGB'), dtype=np.float64) / 255.0
    # glTF vertex colours are linear; the palette PNG is sRGB.
    return np.where(srgb <= 0.04045, srgb / 12.92, ((srgb + 0.055) / 1.055) ** 2.4)


def sample(img, uv):
    h, w, _ = img.shape
    x = np.clip((uv[:, 0] * w).astype(int), 0, w - 1)
    y = np.clip((uv[:, 1] * h).astype(int), 0, h - 1)  # glTF uv origin is the top-left corner
    return img[y, x]


def swatch_of(uv):
    col = np.clip((uv[:, 0] * GRID[0]).astype(int), 0, GRID[0] - 1)
    row = np.clip((uv[:, 1] * GRID[1]).astype(int), 0, GRID[1] - 1)
    return col, row


def gather(gltf, accessor, node_index, offset):
    """Triangles of one node (and its children), in the coordinates of the node given by `offset`."""
    node = gltf['nodes'][node_index]
    if 'rotation' in node or 'scale' in node or 'matrix' in node:
        raise ValueError(f"node {node.get('name')}: only translations are supported")
    out = []
    if 'mesh' in node:
        for prim in gltf['meshes'][node['mesh']]['primitives']:
            pos = accessor(prim['attributes']['POSITION']).astype(np.float64) + offset
            nor = accessor(prim['attributes']['NORMAL']).astype(np.float64)
            uv = accessor(prim['attributes']['TEXCOORD_0']).astype(np.float64)
            idx = accessor(prim['indices']).reshape(-1, 3).astype(np.int64)
            out.append((pos, nor, uv, idx))
    for child in node.get('children', []):
        t = np.array(gltf['nodes'][child].get('translation', [0, 0, 0]), dtype=np.float64)
        out.extend(gather(gltf, accessor, child, offset + t))
    return out


def split(parts, img, classes):
    """Groups triangles by material: `classes` maps a material name to its swatch; the rest is `base`.
    Returns {material: [pos, nor, col, idx]} with vertices copied per group."""
    names = ['base'] + list(classes)
    groups = {n: ([], [], [], []) for n in names}
    counts = {n: 0 for n in names}
    for pos, nor, uv, idx in parts:
        col, row = swatch_of(uv[idx].mean(axis=1))
        rest = np.ones(len(idx), dtype=bool)
        masks = []
        for name, (c, r) in classes.items():
            m = (col == c) & (row == r)
            masks.append((name, m))
            rest &= ~m
        masks.append(('base', rest))
        for name, mask in masks:
            tris = idx[mask]
            if len(tris) == 0:
                continue
            used, remap = np.unique(tris.reshape(-1), return_inverse=True)
            g = groups[name]
            g[0].append(pos[used])
            g[1].append(nor[used])
            g[2].append(sample(img, uv[used]))
            g[3].append(remap.reshape(-1, 3) + counts[name])
            counts[name] += len(used)
    out = {}
    for name, (p, n, c, i) in groups.items():
        if not p:
            continue
        out[name] = [np.concatenate(p), np.concatenate(n), np.concatenate(c), np.concatenate(i)]
    if 'paint' in out:
        # Shading factor around 1 (the paint colour is multiplied in by the app); 0.8 keeps headroom for the bright side.
        c = out['paint'][2]
        lum = c @ np.array([0.2126, 0.7152, 0.0722])
        factor = np.clip(lum / lum.mean() * 0.8, 0, 1)
        out['paint'][2] = np.repeat(factor[:, None], 3, axis=1)
    return out


def weld(pos, nor, col, idx):
    """Merges vertices that are equal after baking (same place, normal and colour); keeps the first one's order."""
    key = np.concatenate([np.round(pos, 5), np.round(nor * 127), np.round(col * 255)], axis=1)
    _, first, inverse = np.unique(key, axis=0, return_index=True, return_inverse=True)
    keep = np.sort(first)
    rank = np.empty(len(key), dtype=np.int64)
    rank[keep] = np.arange(len(keep))
    remap = rank[first[inverse.reshape(-1)]]
    return pos[keep], nor[keep], col[keep], remap[idx]


class Writer:
    def __init__(self):
        self.bin = bytearray()
        self.views = []
        self.accessors = []

    def add(self, arr, component, kind, normalized=False, minmax=False, stride=None):
        while len(self.bin) % 4:
            self.bin.append(0)
        if stride:
            padded = np.zeros((arr.shape[0], stride), dtype=np.uint8)
            padded[:, :arr.itemsize * arr.shape[1]] = np.ascontiguousarray(arr).view(np.uint8).reshape(arr.shape[0], -1)
            raw = padded.tobytes()
        else:
            raw = np.ascontiguousarray(arr).tobytes()
        view = {'buffer': 0, 'byteOffset': len(self.bin), 'byteLength': len(raw)}
        if stride:
            view['byteStride'] = stride
        self.views.append(view)
        self.bin.extend(raw)
        acc = {'bufferView': len(self.views) - 1, 'componentType': component, 'count': int(arr.shape[0]), 'type': kind}
        if normalized:
            acc['normalized'] = True
        if minmax:
            acc['min'] = [float(v) for v in arr.min(axis=0)]
            acc['max'] = [float(v) for v in arr.max(axis=0)]
        self.accessors.append(acc)
        return len(self.accessors) - 1


def bake(src_dir, model, paint_swatch, img):
    gltf, accessor = read_glb(f'{src_dir}/{model}.glb')
    scene_nodes = gltf['scenes'][gltf.get('scene', 0)]['nodes']
    by_name = {gltf['nodes'][i].get('name'): i for i in scene_nodes}
    missing = [n for n in ('body',) + WHEELS if n not in by_name]
    if missing:
        raise ValueError(f'{model}: missing parts {missing}')
    w = Writer()
    nodes, meshes = [], []
    seen = {}
    materials = [{'name': m, 'pbrMetallicRoughness': {'metallicFactor': 0, 'roughnessFactor': 1}} for m in MATERIALS]
    # The body takes every scene node that is not a wheel (e.g. a top-level `spoiler`), in the body's coordinates.
    body_t = np.array(gltf['nodes'][by_name['body']].get('translation', [0, 0, 0]), dtype=np.float64)
    order = ['body'] + list(WHEELS)
    for name in order:
        idx = by_name[name]
        t = np.array(gltf['nodes'][idx].get('translation', [0, 0, 0]), dtype=np.float64)
        parts = gather(gltf, accessor, idx, np.zeros(3))
        if name == 'body':
            for other, j in by_name.items():
                if other not in order:
                    ot = np.array(gltf['nodes'][j].get('translation', [0, 0, 0]), dtype=np.float64)
                    parts.extend(gather(gltf, accessor, j, ot - body_t))
        groups = split(parts, img, {'paint': paint_swatch, **LIGHTS} if name == 'body' else {})
        welded = {k: weld(*v) for k, v in groups.items()}
        digest = b''.join(k.encode() + b''.join(np.ascontiguousarray(a).tobytes() for a in v) for k, v in sorted(welded.items()))
        if digest in seen:  # identical parts (front and back wheels) share one mesh
            nodes.append({'name': name, 'mesh': seen[digest], 'translation': [round(float(v), 6) for v in t]})
            continue
        prims = []
        for mat, key in enumerate(MATERIALS):
            if key not in groups:
                continue
            pos, nor, col, ind = welded[key]
            if len(pos) > 65535:
                raise ValueError(f'{model}/{name}: too many vertices for uint16 indices')
            rgba = np.concatenate([np.round(col * 255), np.full((len(col), 1), 255)], axis=1).astype(np.uint8)
            prims.append({
                'attributes': {
                    'POSITION': w.add(pos.astype(np.float32), 5126, 'VEC3', minmax=True),
                    'NORMAL': w.add(np.round(np.clip(nor, -1, 1) * 127).astype(np.int8), 5120, 'VEC3', normalized=True, stride=4),
                    'COLOR_0': w.add(rgba, 5121, 'VEC4', normalized=True),
                },
                'indices': w.add(ind.reshape(-1).astype(np.uint16), 5123, 'SCALAR'),
                'material': mat,
            })
        meshes.append({'name': name, 'primitives': prims})
        seen[digest] = len(meshes) - 1
        nodes.append({'name': name, 'mesh': len(meshes) - 1, 'translation': [round(float(v), 6) for v in t]})
    doc = {
        'asset': {'version': '2.0', 'generator': 'SocialHub tools/racing/bake_cars.py',
                  'copyright': 'Kenney Car Kit (www.kenney.nl), CC0 1.0'},
        'extensionsUsed': ['KHR_mesh_quantization'], 'extensionsRequired': ['KHR_mesh_quantization'],
        'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}],
        'nodes': nodes, 'meshes': meshes, 'materials': materials,
        'accessors': w.accessors, 'bufferViews': w.views, 'buffers': [{'byteLength': len(w.bin)}],
    }
    js = json.dumps(doc, separators=(',', ':'), sort_keys=True).encode('ascii')
    js += b' ' * (-len(js) % 4)
    bn = bytes(w.bin) + b'\0' * (-len(w.bin) % 4)
    total = 12 + 8 + len(js) + 8 + len(bn)
    return (struct.pack('<4sII', b'glTF', 2, total) + struct.pack('<I4s', len(js), b'JSON') + js
            + struct.pack('<I4s', len(bn), b'BIN\0') + bn)


def main():
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    src_dir, out = sys.argv[1], sys.argv[2]
    img = palette(f'{src_dir}/Textures/colormap.png')
    lines = [
        '// GENERATED by tools/racing/bake_cars.py from Kenney "Car Kit" 3.1 (CC0 1.0, www.kenney.nl). Do not edit by hand.',
        '// Licence record: src/features/games/games/racing/assets/THIRD_PARTY.md. Each value is a base64 GLB (see the script).',
        '/* eslint-disable */',
        'export const CAR_MESHES: Readonly<Record<string, { model: string; glb: string }>> = {',
    ]
    for car_id, (model, swatch) in CARS.items():
        glb = bake(src_dir, model, swatch, img)
        print(f'{car_id}: {model} -> {len(glb)} bytes', file=sys.stderr)
        lines.append(f"  {car_id}: {{ model: '{model}', glb: '{base64.b64encode(glb).decode('ascii')}' }},")
    lines.append('};')
    open(out, 'w').write('\n'.join(lines) + '\n')


if __name__ == '__main__':
    main()
