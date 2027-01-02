"""Cuts the holes of a garment into its mesh, so that it needs no picture of what is transparent.

  python3 tools/avatars/cut_holes.py <garment id> [...]      (numpy, scipy, Pillow)

The Spartan helmet was there in every browser and missing on the owner's phone: only the garments with an `_alpha.png` had never been seen on one. The
picture becomes a map of how far every point is from the rim of a hole: along a side of a triangle that is nearly a straight line, so large triangles
can be cut exactly. Only those at a rim are divided, down to sides of eighteen points of the picture; what lies in a hole is left out. Writes `assets/avatars/clothes/<id>.glb`, takes `alphaTest` out of its look and deletes `<id>_alpha.png`.
Afterwards: the line `alpha:` out of `avatarAssets.ts`, then `node tools/packs.mjs`.
"""
import json
import os
import struct
import sys

import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt

CLOTHES = os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'avatars', 'clothes')
TYPES = {5120: np.int8, 5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
WIDE = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
SIDE = 18.0
FINE = 4


def read(path):
    b = open(path, 'rb').read()
    n = struct.unpack('<I', b[12:16])[0]
    doc, blob = json.loads(b[20:20 + n]), b[28 + n:]

    def array(i):
        a = doc['accessors'][i]
        v, t, w = doc['bufferViews'][a['bufferView']], np.dtype(TYPES[a['componentType']]), WIDE[a['type']]
        step = v.get('byteStride', t.itemsize * w)
        at = v.get('byteOffset', 0) + a.get('byteOffset', 0)
        raw = np.frombuffer(blob, np.uint8, count=step * (a['count'] - 1) + t.itemsize * w, offset=at)
        rows = np.lib.stride_tricks.as_strided(raw, (a['count'], t.itemsize * w), (step, 1))
        return np.frombuffer(rows.tobytes(), t).reshape(a['count'], w)
    return doc, array


def cut(name):
    path, picture = os.path.join(CLOTHES, name + '.glb'), os.path.join(CLOTHES, name + '_alpha.png')
    doc, array = read(path)
    prim = doc['meshes'][0]['primitives'][0]
    look = next(o['extras']['garmentLook'] for o in doc['meshes'] + doc['nodes'] if 'garmentLook' in o.get('extras', {}))
    level = look.pop('alphaTest')
    alpha = np.asarray(Image.open(picture).convert('L')).astype(float) / 255
    high, wide = alpha.shape
    big = np.asarray(Image.fromarray(alpha.astype(np.float32)).resize((wide * FINE, high * FINE), Image.BILINEAR)) >= level
    far = (distance_transform_edt(big) - distance_transform_edt(~big)) / FINE
    kept = {k: array(i) for k, i in prim['attributes'].items()}
    whole = {k: {5120: 127, 5121: 255, 5123: 65535}[doc['accessors'][prim['attributes'][k]]['componentType']] for k, a in kept.items() if doc['accessors'][prim['attributes'][k]].get('normalized')}
    skin = kept['JOINTS_0'], kept['WEIGHTS_0'] / whole['WEIGHTS_0']
    joints = int(skin[0].max()) + 1
    loads = np.zeros((len(skin[0]), joints))
    np.add.at(loads, (np.arange(len(loads))[:, None], skin[0]), skin[1])
    plain = [k for k in kept if k not in ('JOINTS_0', 'WEIGHTS_0')]
    rows = [np.concatenate([*(kept[k][i] / whole.get(k, 1) for k in plain), loads[i]]) for i in range(len(loads))]
    uv_at = sum(kept[k].shape[1] for k in plain[:plain.index('TEXCOORD_0')])

    def seen(row):
        """How far the corner is from the rim (points of the picture): above 0 on the garment, below 0 in a hole."""
        x, y = np.clip(row[uv_at] * wide * FINE - .5, 0, wide * FINE - 1), np.clip(row[uv_at + 1] * high * FINE - .5, 0, high * FINE - 1)
        i, j = min(int(x), wide * FINE - 2), min(int(y), high * FINE - 2)
        f, g = x - i, y - j
        return (far[j, i] * (1 - f) + far[j, i + 1] * f) * (1 - g) + (far[j + 1, i] * (1 - f) + far[j + 1, i + 1] * f) * g
    solid = [seen(r) for r in rows]
    new = {}

    def between(a, b, t, kind):
        """The corner on a side, shared by both triangles of it: no gap."""
        key = (min(a, b), max(a, b), kind)
        if key not in new:
            new[key] = len(rows)
            lo, hi = (a, b) if a < b else (b, a)
            s = t(solid[lo], solid[hi])
            rows.append(rows[lo] * (1 - s) + rows[hi] * s)
            solid.append(seen(rows[-1]) if kind == 'half' else 0.0)
        return new[key]

    def long(a, b):
        d = (rows[a][uv_at:uv_at + 2] - rows[b][uv_at:uv_at + 2]) * (wide, high)
        return float(np.hypot(*d))

    # a side is divided when a rim can lie within its length: the same answer for both triangles of it
    def near(a, b):
        return min(abs(solid[a]), abs(solid[b])) < long(a, b) / 2
    index = array(prim['indices']).reshape(-1, 3).tolist()
    for _ in range(12):
        out, more = [], False
        for t in index:
            m = [between(t[k], t[(k + 1) % 3], lambda *_: .5, 'half') if long(t[k], t[(k + 1) % 3]) > SIDE and near(t[k], t[(k + 1) % 3]) else None for k in range(3)]
            n = sum(x is not None for x in m)
            if not n:
                out.append(t)
                continue
            more = True
            if n == 3:
                out += [[t[0], m[0], m[2]], [m[0], t[1], m[1]], [m[2], m[1], t[2]], m]
                continue
            k = next(k for k in range(3) if (m[k] is not None) and (n == 1 or m[(k + 1) % 3] is not None))
            a, b, c, x, y = t[k], t[(k + 1) % 3], t[(k + 2) % 3], m[k], m[(k + 1) % 3]
            out += [[a, x, c], [x, b, c]] if n == 1 else [[x, b, y], [a, x, y], [a, y, c]]
        index = out
        if not more:
            break
    cross = lambda p, q: p / (p - q)
    left = []
    for t in index:
        inside = [solid[v] >= 0 for v in t]
        n = sum(inside)
        if n == 3:
            left.append(t)
        elif n:
            k = next(k for k in range(3) if inside[k] == (n == 1) and inside[(k + 1) % 3] == inside[(k + 2) % 3])
            a, b, c = t[k], t[(k + 1) % 3], t[(k + 2) % 3]
            x, y = between(a, b, cross, 'rim'), between(a, c, cross, 'rim')
            left += [[a, x, y]] if n == 1 else [[x, b, c], [x, c, y]]
    left = [t for t in left if len(set(t)) == 3]
    used = sorted({v for t in left for v in t})
    place = {v: i for i, v in enumerate(used)}
    table = np.array([rows[v] for v in used])

    made, at = {}, 0
    for k in plain:
        w = kept[k].shape[1]
        part = table[:, at:at + w]
        at += w
        if k == 'NORMAL':
            part = part / np.maximum(1e-9, np.linalg.norm(part, axis=1, keepdims=True))
        made[k] = (np.round(part * whole[k]) if k in whole else part).astype(kept[k].dtype)
    loads = table[:, at:]
    best = np.argsort(-loads, axis=1, kind='stable')[:, :4]
    share = np.take_along_axis(loads, best, 1)
    share = np.round(share / share.sum(1, keepdims=True) * 255).astype(int)
    share[:, 0] += 255 - share.sum(1)
    best[share == 0] = 0
    made['JOINTS_0'], made['WEIGHTS_0'] = best.astype(kept['JOINTS_0'].dtype), share.astype(np.uint8)
    faces = np.array([[place[v] for v in t] for t in left], np.uint16 if len(used) < 65536 else np.uint32).reshape(-1, 1)

    others = {s['inverseBindMatrices']: array(s['inverseBindMatrices']) for s in doc['skins']}
    views, blob = [], b''

    def put(data, target, stride=None):
        nonlocal blob
        raw = data
        if stride:
            raw = np.zeros((len(data), stride), np.uint8)
            raw[:, :data.dtype.itemsize * data.shape[1]] = np.frombuffer(data.tobytes(), np.uint8).reshape(len(data), -1)
        raw = raw.tobytes()
        views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(raw), **({'byteStride': stride} if stride else {}), **({'target': target} if target else {})})
        blob += raw + b'\0' * (-len(raw) % 4)
        return len(views) - 1
    for k, i in prim['attributes'].items():
        a, size = doc['accessors'][i], made[k].dtype.itemsize * made[k].shape[1]
        a.update(bufferView=put(made[k], 34962, size + -size % 4), count=len(used))
        a.pop('byteOffset', None)
        if 'min' in a:
            a['min'], a['max'] = ([float(x) for x in f(made[k], 0)] for f in (np.min, np.max))
    a = doc['accessors'][prim['indices']]
    a.update(bufferView=put(faces, 34963), count=len(faces), componentType=5123 if faces.dtype == np.uint16 else 5125)
    a.pop('byteOffset', None)
    for i, m in others.items():
        doc['accessors'][i]['bufferView'] = put(m, None)
        doc['accessors'][i].pop('byteOffset', None)
    doc['bufferViews'], doc['buffers'] = views, [{'byteLength': len(blob)}]
    text = json.dumps(doc, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    was = os.path.getsize(path) + os.path.getsize(picture)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(text) + len(blob)) + struct.pack('<II', len(text), 0x4E4F534A) + text + struct.pack('<II', len(blob), 0x004E4942) + blob)
    os.remove(picture)
    print(f'{name}: {len(loads)} corners, {len(left)} triangles, {was // 1024} -> {os.path.getsize(path) // 1024} KB')


for garment in sys.argv[1:]:
    cut(garment)
