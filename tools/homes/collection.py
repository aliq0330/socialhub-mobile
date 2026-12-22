"""python -I tools/homes/collection.py [id ...]      Builds the home collection: assets/homes/models/<id>.glb and tools/homes/collection.json (sizes, slots, seats, lamps).
Every piece is modelled by code (kit.py) with two levels of detail; its crevices (ambient occlusion) are baked into the corner points. Needs numpy and bpy (mathutils)."""
import json, math, os, struct, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import bpy  # noqa: F401  (brings mathutils)
from mathutils.bvhtree import BVHTree
from mathutils import Vector
from kit import Piece, join, tidy, unit
from pieces_living import PIECES
import pieces_rooms  # noqa: F401
OUT = os.path.join(HERE, '../../assets/homes/models')
OPEN = {'glass', 'water', 'sheer', 'fire', 'light'}


def weld(q):
    key = np.concatenate([np.round(q.p * 20000), np.round(q.n * 60), np.round(q.uv * 2000)], 1).astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    q.p, q.n, q.uv, q.f = q.p[first], q.n[first], q.uv[first], inv.reshape(-1)[q.f]
    return tidy(q)


def occlusion(slots, meta, samples):
    """How open every point is to its surroundings (cosine weighted, 0.35 m reach); a floor or wall counts where the piece stands on it."""
    P, F, k = [], [], 0
    for name, q in slots.items():
        if meta['slots'][name][0] in OPEN:
            continue
        P.append(q.p), F.append(q.f + k)
        k += len(q.p)
    if not P:
        for q in slots.values():
            q.ao = np.ones(len(q.p))
        return
    P, F = np.concatenate(P), np.concatenate(F)
    tree = BVHTree.FromPolygons(P.tolist(), F.tolist())
    place = meta.get('place', 'floor')
    i = np.arange(samples) + .5
    r, a = np.sqrt(i / samples), i * 2.399963
    local = np.stack([r * np.cos(a), r * np.sin(a), np.sqrt(1 - r * r)], 1)
    reach = .4
    for name, q in slots.items():
        out = np.ones(len(q.p))
        t = unit(np.cross(q.n, np.where(np.abs(q.n[:, 1:2]) < .9, [[0, 1., 0]], [[1., 0, 0]])))
        b = np.cross(q.n, t)
        for v in range(len(q.p)):
            o = q.p[v] + q.n[v] * .004
            hit = 0.
            for l in local:
                d = t[v] * l[0] + b[v] * l[1] + q.n[v] * l[2]
                h = tree.ray_cast(Vector(o), Vector(d), reach)[3]
                if place in ('floor', 'top', 'any') and d[1] < -1e-3:
                    g = (o[1] + .002) / -d[1]
                    h = min(h if h is not None else 9, g)
                if place == 'wall' and d[2] < -1e-3:
                    h = min(h if h is not None else 9, (o[2] + .002) / -d[2])
                if h is not None and h < reach:
                    hit += (1 - h / reach) ** .6
            out[v] = 1 - hit / samples
        q.ao = np.clip(out, 0, 1)


def glb(levels, meta):
    """Same container as the venue models (tools/venues/glb.mjs): quantised points, byte normals; texture coordinates in metres as uint16 with their scale in the material."""
    chunks, views, acc, meshes, mats = [], [], [], [], []
    size = 0

    def view(a, target, stride=None):
        nonlocal size
        b = a.tobytes()
        b += b'\0' * (-len(b) % 4)
        views.append({'buffer': 0, 'byteOffset': size, 'byteLength': len(b), 'target': target, **({'byteStride': stride} if stride else {})})
        chunks.append(b)
        size += len(b)
        return len(views) - 1

    def accessor(a, kind, comp, **more):
        acc.append({'bufferView': view(a, more.pop('target', 34962), more.pop('stride', None)), 'componentType': comp, 'count': len(a) if a.ndim > 1 else a.size, 'type': kind, **more})
        return len(acc) - 1
    allp = np.concatenate([q.p for lv in levels for q in lv.values()])
    lo = allp.min(0)
    span = float((allp.max(0) - lo).max())
    for lv in levels:
        prims = []
        for name, q in lv.items():
            p = np.zeros((len(q.p), 4), np.uint16)
            p[:, :3] = np.round((q.p - lo) / span * 65535)
            n = np.zeros((len(q.p), 4), np.int8)
            n[:, :3] = np.round(np.clip(q.n, -1, 1) * 127)
            u0 = q.uv.min(0)
            us = float(max((q.uv - u0).max(), 1e-3))
            uv = np.round((q.uv - u0) / us * 65535).astype(np.uint16)
            c = np.full((len(q.p), 4), 255, np.uint8)
            c[:, 0] = np.round(q.ao * 255)
            at = {'POSITION': accessor(p, 'VEC3', 5123, stride=8, normalized=True, min=(p[:, :3].min(0) / 65535).tolist(), max=(p[:, :3].max(0) / 65535).tolist()),
                  'NORMAL': accessor(n, 'VEC3', 5120, stride=4, normalized=True), 'TEXCOORD_0': accessor(uv, 'VEC2', 5123, normalized=True), 'COLOR_0': accessor(c, 'VEC4', 5121, normalized=True)}
            f = q.f.astype(np.uint16 if len(q.p) < 65536 else np.uint32).reshape(-1)
            mats.append({'name': name, 'extras': {'s': round(us, 5)}})
            prims.append({'attributes': at, 'indices': accessor(f, 'SCALAR', 5123 if len(q.p) < 65536 else 5125, target=34963), 'material': len(mats) - 1})
        meshes.append({'primitives': prims})
    doc = {'asset': {'version': '2.0', 'generator': 'socialhub homes'}, 'extensionsUsed': ['KHR_mesh_quantization'], 'extensionsRequired': ['KHR_mesh_quantization'], 'scene': 0,
           'scenes': [{'nodes': list(range(len(meshes)))}], 'nodes': [{'mesh': i, 'name': f'lod{i}', 'translation': lo.tolist(), 'scale': [span] * 3} for i in range(len(meshes))],
           'meshes': meshes, 'materials': mats, 'accessors': acc, 'bufferViews': views, 'buffers': [{'byteLength': size}]}
    j = json.dumps(doc, separators=(',', ':')).encode()
    j += b' ' * (-len(j) % 4)
    return struct.pack('<IIIII', 0x46546c67, 2, 28 + len(j) + size, len(j), 0x4e4f534a) + j + struct.pack('<II', size, 0x004e4942) + b''.join(chunks)


def build(pid):
    meta = PIECES[pid]
    levels = []
    for lod in (0, 1):
        k = Piece(lod)
        meta['fn'](k)
        assert set(k.slots) == set(meta['slots']), (pid, set(k.slots) ^ set(meta['slots']))
        slots = {s: weld(join(k.slots[s])) for s in meta['slots']}
        for s, q in slots.items():  # pictures and screens fill their face from edge to edge
            if meta['slots'][s][0].startswith('art') or meta['slots'][s][0] == 'screen':
                a, b = q.p.min(0), q.p.max(0)
                q.uv = (q.p[:, :2] - a[:2]) / (b[:2] - a[:2])
        n = sum(len(q.p) for q in slots.values())
        occlusion(slots, meta, 24 if n < 12000 else 14)
        levels.append(slots)
    P = np.concatenate([q.p for q in levels[0].values()])
    data = glb(levels, meta)
    os.makedirs(OUT, exist_ok=True)
    open(os.path.join(OUT, pid + '.glb'), 'wb').write(data)
    tris = [sum(len(q.f) for q in lv.values()) for lv in levels]
    spec = {'cat': meta['cat'], 'place': meta.get('place', 'floor'), 'slots': meta['slots'], 'min': np.round(P.min(0), 3).tolist(), 'max': np.round(P.max(0), 3).tolist(), 'tris': tris}
    for key in ('seats', 'light', 'act', 'step', 'walk', 'top', 'mount', 'screen', 'water', 'art'):
        if key in meta:
            spec[key] = meta[key]
    print(pid, tris, len(data) // 1024, 'KB', np.round(P.max(0) - P.min(0), 2).tolist(), flush=True)
    return spec


if __name__ == '__main__':
    path = os.path.join(HERE, 'collection.json')
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    part = next((a for a in sys.argv if a.startswith('--part=')), None)
    ids = args or list(PIECES)
    if part:
        i, n = map(int, part[7:].split('/'))
        ids = ids[i::n]
    got = {}
    for pid in ids:
        try:
            got[pid] = build(pid)
        except Exception as e:
            print('FAIL', pid, repr(e)[:300], flush=True)
    import fcntl
    with open(os.path.join(HERE, '.lock'), 'w') as l:
        fcntl.flock(l, fcntl.LOCK_EX)
        spec = json.load(open(path)) if os.path.exists(path) else {}
        spec.update(got)
        spec = {k: spec[k] for k in PIECES if k in spec}
        with open(path, 'w') as f:
            f.write('{\n' + ',\n'.join(f'{json.dumps(k)}: {json.dumps(v)}' for k, v in spec.items()) + '\n}\n')
