"""
Sculpts the players of Kafa Topu (docs/ARENA.md, "The players of head football"): heads, hair, headgear, shirt, limbs and boots, out of nothing but
the formulas in this folder. Every shape is a distance field (how far is a point from the surface); soft unions melt the parts into one skin.

    pip install numpy scipy fast-simplification
    python3 tools/games/headball/sculpt.py [short beard ... body]      -> assets/games/headball/heads/<id>.glb, body.glb

A model has no pictures: each corner carries its light (the shade of the folds, a blush, stubble) and which colour of the player it takes
(`_PART`: skin, hair, shirt, own colour), so one head serves every skin tone and shirt. The face looks along +x, y is up.
"""
import json
import struct
import sys
from pathlib import Path

import fast_simplification
import numpy as np

OUT = Path(__file__).resolve().parents[3] / 'assets/games/headball'
F = np.float32


# ------------------------------------------------------------------ distance fields
def v3(*a):
    return np.array(a, F)


def length(p):
    return np.sqrt((p * p).sum(-1))


def ball(p, c, r):
    return length(p - v3(*c)) - r


def egg(p, c, r, turn=None):
    """An ellipsoid (a good enough distance near its surface); `turn` = 3x3 rotation of its axes."""
    q = p - v3(*c)
    if turn is not None:
        q = q @ turn
    r = v3(*r)
    k0 = length(q / r)
    k1 = length(q / (r * r))
    return k0 * (k0 - 1) / np.maximum(k1, 1e-6)


def rod(p, a, b, ra, rb=None):
    """A capsule from a to b whose thickness goes from ra to rb."""
    rb = ra if rb is None else rb
    a, b = v3(*a), v3(*b)
    ab = b - a
    t = np.clip(((p - a) @ ab) / (ab @ ab), 0, 1)
    return length(p - a - t[..., None] * ab) - (ra + (rb - ra) * t)


def path(p, pts, radii, k=0.0):
    """A bent tapering rod through several points."""
    d = None
    for i in range(len(pts) - 1):
        q = rod(p, pts[i], pts[i + 1], radii[i], radii[i + 1])
        d = q if d is None else (smin(d, q, k) if k else np.minimum(d, q))
    return d


def box(p, c, half, r=0.0, turn=None):
    q = p - v3(*c)
    if turn is not None:
        q = q @ turn
    q = np.abs(q) - (v3(*half) - r)
    return length(np.maximum(q, 0)) + np.minimum(q.max(-1), 0) - r


def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def smax(a, b, k):
    return -smin(-a, -b, k)


def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def rot(axis, a):
    c, s = np.cos(a), np.sin(a)
    m = {'x': [[1, 0, 0], [0, c, -s], [0, s, c]], 'y': [[c, 0, s], [0, 1, 0], [-s, 0, c]], 'z': [[c, -s, 0], [s, c, 0], [0, 0, 1]]}[axis]
    return np.array(m, F)


def both(p):
    """The same point on the +z side: what is written once is there left and right."""
    q = p.copy()
    q[..., 2] = np.abs(q[..., 2])
    return q


def noise(p, f, seed=0):
    """Soft, repeatable unevenness between -1 and 1."""
    x, y, z = (p[..., 0] * f, p[..., 1] * f, p[..., 2] * f)
    s = seed * 1.7
    return (np.sin(x * 1.3 + 1.7 * np.sin(y * 1.1 + s) + s) + np.sin(y * 1.7 + 1.3 * np.sin(z * 1.4 - s) + 2 + s) + np.sin(z * 1.5 + 1.9 * np.sin(x * 1.2 + s) + 4 - s)) / 3


# ------------------------------------------------------------------ from a field to a mesh
def surface(field, lo, hi, cell):
    """Surface nets: one corner per cell the surface goes through."""
    axes = [np.arange(a, b + cell, cell, F) for a, b in zip(lo, hi)]
    n = [len(a) for a in axes]
    vals = np.empty(n, F)
    for i in range(0, n[0], 16):
        g = np.stack(np.meshgrid(axes[0][i:i + 16], axes[1], axes[2], indexing='ij'), -1)
        vals[i:i + 16] = field(g.reshape(-1, 3)).reshape(g.shape[:3])
    inside = vals < 0
    corners = [(a, b, c) for a in (0, 1) for b in (0, 1) for c in (0, 1)]
    at = lambda arr, o: arr[o[0]:n[0] - 1 + o[0], o[1]:n[1] - 1 + o[1], o[2]:n[2] - 1 + o[2]]
    count = sum(at(inside, o).astype(np.int8) for o in corners)
    live = np.argwhere((count > 0) & (count < 8))
    index = np.full([m - 1 for m in n], -1, np.int64)
    index[tuple(live.T)] = np.arange(len(live))
    total = np.zeros((len(live), 3), F)
    many = np.zeros(len(live), F)
    for o in corners:
        for ax in range(3):
            if o[ax]:
                continue
            e = list(o)
            e[ax] = 1
            va = vals[tuple((live + o).T)]
            vb = vals[tuple((live + e).T)]
            cross = (va < 0) != (vb < 0)
            t = np.where(cross, va / np.where(cross, va - vb, 1), 0)
            pt = np.tile(np.array(o, F), (len(live), 1))
            pt[:, ax] = t
            total += pt * cross[:, None]
            many += cross
    verts = (live + total / many[:, None]) * cell + np.array(lo, F)
    faces = []
    for ax in range(3):
        u, w = [(1, 2), (2, 0), (0, 1)][ax]
        cut = [slice(1, n[i] - 1) for i in range(3)]
        cut[ax] = slice(0, n[ax] - 1)
        nxt = list(cut)
        nxt[ax] = slice(1, n[ax])
        a, b = inside[tuple(cut)], inside[tuple(nxt)]
        off = np.array([s.start for s in cut])
        for flip, hit in ((False, a & ~b), (True, ~a & b)):
            c = np.argwhere(hit) + off
            q = []
            for du, dw in ((1, 1), (0, 1), (0, 0), (1, 0)):
                k = c.copy()
                k[:, u] -= du
                k[:, w] -= dw
                q.append(index[tuple(k.T)])
            q = np.stack(q, 1)
            if flip:
                q = q[:, ::-1]
            faces += [q[:, [0, 1, 2]], q[:, [0, 2, 3]]]
    return verts.astype(F), np.concatenate(faces)


def gradient(field, p, e=0.004):
    g = np.stack([field(p + d) - field(p - d) for d in (v3(e, 0, 0), v3(0, e, 0), v3(0, 0, e))], -1)
    return g / np.maximum(length(g), 1e-9)[:, None]


def mesh(field, lo, hi, triangles, paint, around=None, hidden=None, cell=0.0115):
    """
    field -> a light mesh with normals and paint. `around` = everything else that throws shade; `hidden` = a field under which nothing is seen;
    `paint(p, n)` -> (tint rgb, part weights rgba).
    """
    v, f = surface(field, lo, hi, cell)
    if len(f) > triangles:
        v, f = fast_simplification.simplify(v, f.astype(np.int32), target_reduction=1 - triangles / len(f), agg=3)
        v = v.astype(F)
    for _ in range(3):
        v = v - gradient(field, v) * np.clip(field(v), -0.01, 0.01)[:, None]
    if hidden is not None:
        deep = hidden(v) < -0.02
        f = f[~deep[f].all(1)]
        used, f = np.unique(f, return_inverse=True)
        v, f = v[used], f.reshape(-1, 3)
    n = gradient(field, v)
    face = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    if (face * n[f].mean(1)).sum(-1).mean() < 0:
        f = f[:, ::-1]
    world = field if around is None else (lambda q: np.minimum(field(q), around(q)))
    shade = np.ones(len(v), F)
    for h, k in ((0.03, 0.55), (0.07, 0.5), (0.14, 0.45), (0.26, 0.4)):
        shade *= 1 - k * np.clip((h - world(v + n * h)) / h, 0, 1)
    tint, part = paint(v, n)
    tint = np.clip(tint * (0.42 + 0.58 * np.clip(shade * 1.12, 0, 1))[:, None], 0, 1)
    print(f'   {len(v)} corners, {len(f)} triangles')
    return v, n, tint, part, f


def blend(parts, soft=0.005):
    """[(distance, colour, weights)] -> every corner takes the paint of the part it lies on; at a border the two run into each other a little."""
    d = np.stack([np.broadcast_to(x, parts[0][0].shape) for x, _, _ in parts])
    k = np.exp(-(d - d.min(0)) / soft)
    k /= k.sum(0)
    return k.T @ np.array([c for _, c, _ in parts], F), k.T @ np.stack([w for _, _, w in parts])


# ------------------------------------------------------------------ the file
def glb(target, meshes, extras):
    """Positions in 16 bit, normals and paint in 8: about 20 bytes a corner."""
    blob = bytearray()
    views, accessors, nodes, out = [], [], [], []

    def put(arr, kind, comp, norm=False, target_=34962, stride=None, lo=None, hi=None):
        while len(blob) % 4:
            blob.append(0)
        b = arr.tobytes()
        view = {'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(b), 'target': target_}
        if stride:
            view['byteStride'] = stride
        blob.extend(b)
        views.append(view)
        a = {'bufferView': len(views) - 1, 'componentType': comp, 'count': len(arr), 'type': kind}
        if norm:
            a['normalized'] = True
        if lo is not None:
            a['min'], a['max'] = lo, hi
        accessors.append(a)
        return len(accessors) - 1

    for name, (v, n, tint, part, f) in meshes.items():
        lo, hi = v.min(0), v.max(0)
        mid, half = (lo + hi) / 2, float((hi - lo).max() / 2)
        q = np.round((v - mid) / half * 32767).astype(np.int16)
        q4 = np.concatenate([q, np.zeros((len(q), 1), np.int16)], 1)
        n4 = np.concatenate([np.round(n * 127).astype(np.int8), np.zeros((len(n), 1), np.int8)], 1)
        t4 = np.concatenate([np.round(tint * 255).astype(np.uint8), np.full((len(n), 1), 255, np.uint8)], 1)
        p4 = np.round(np.clip(part, 0, 1) * 255).astype(np.uint8)
        # Corners in the order the triangles need them: smaller after packing, faster to draw.
        order = np.full(len(v), -1, np.int64)
        flat = f.reshape(-1)
        _, first = np.unique(flat, return_index=True)
        seq = flat[np.sort(first)]
        order[seq] = np.arange(len(seq))
        q4, n4, t4, p4 = (x[seq] for x in (q4, n4, t4, p4))
        idx = order[flat].astype(np.uint16 if len(seq) < 65536 else np.uint32)
        prim = {'attributes': {
            'POSITION': put(q4, 'VEC3', 5122, True, stride=8, lo=[int(x) for x in q4[:, :3].min(0)], hi=[int(x) for x in q4[:, :3].max(0)]),
            'NORMAL': put(n4, 'VEC3', 5120, True, stride=4), 'COLOR_0': put(t4, 'VEC4', 5121, True), '_PART': put(p4, 'VEC4', 5121, True)},
            'indices': put(idx, 'SCALAR', 5123 if idx.dtype == np.uint16 else 5125, target_=34963)}
        out.append({'name': name, 'primitives': [prim]})
        nodes.append({'name': name, 'mesh': len(out) - 1, 'translation': [float(x) for x in mid], 'scale': [half] * 3})
    doc = {'asset': {'version': '2.0', 'generator': 'tools/games/headball/sculpt.py'}, 'extensionsUsed': ['KHR_mesh_quantization'], 'extensionsRequired': ['KHR_mesh_quantization'],
           'scene': 0, 'scenes': [{'nodes': list(range(len(nodes))), 'extras': extras}], 'nodes': nodes, 'meshes': out, 'accessors': accessors, 'bufferViews': views, 'buffers': [{'byteLength': len(blob)}]}
    text = json.dumps(doc, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    blob += b'\0' * (-len(blob) % 4)
    data = struct.pack('<III', 0x46546C67, 2, 28 + len(text) + len(blob)) + struct.pack('<II', len(text), 0x4E4F534A) + text + struct.pack('<II', len(blob), 0x004E4942) + bytes(blob)
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(data)
    print(f'{target.name}: {len(data) // 1024} KB')


if __name__ == '__main__':
    from body import body
    from heads import HEADS, head
    names = sys.argv[1:] or [*HEADS, 'body']
    for name in names:
        print(name)
        if name == 'body':
            glb(OUT / 'body.glb', *body())
        else:
            glb(OUT / 'heads' / f'{name}.glb', *head(name))
