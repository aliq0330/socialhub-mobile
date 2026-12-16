#!/usr/bin/env python3
"""Fits one Meshy garment (a long-sleeve top) onto the woman's body and writes a skinned, light GLB for the app.

The Meshy garment is NOT used as it comes (2026-12-16, the beige ribbed top: 823,770 triangles, 29 MB, two layers, no skeleton,
about 1.5 times the body's size). It is re-fitted:

  1. warp      the garment's landmarks (hem, waist, bust, arm line, neck, sleeve end) are mapped onto the body's; sleeves are
               scaled along and around the arm axis.
  2. layers    Meshy's shell has an outer and an inner layer (two surfaces a few millimetres apart). Each UV island of the mesh
               is one layer; islands whose normals point away from the body are kept, the others dropped.
  3. weld      the seams between UV islands are welded, then the mesh is reduced to --tris triangles (quadric decimation).
  4. fit       every vertex is pushed to a clearance of --ease above the body surface (more at the hem), the surface is smoothed,
               small holes are filled and nothing is left inside the body.
  5. skin      each vertex takes the joints and weights of its nearest body vertices, so the garment plays every clip of the body.
  6. colour    one flat colour (the picture's mean): pictures cost memory and the ribbing cannot be seen at this size.

The full-resolution Meshy file is NOT committed (RULES.md M.3); pass its path:

    python3 tools/avatars/fit_garment.py --garment <Meshy_..._Sweater.glb> --body assets/avatars/female.glb \
        --out assets/avatars/clothes/female_top_beige_knit.glb --id female_top_beige_knit

Needs: python3.11+, numpy, pillow, scipy, fast-simplification (pip install scipy fast-simplification).

The landmark table below belongs to THAT garment on THAT body (a long-sleeve crew-neck top on the woman). A different garment
type needs its own table; every result is checked with front/side/back renders and clip poses before it is merged (RULES.md M.5).
"""
import argparse
import io
import json
import sys
from collections import defaultdict
from pathlib import Path

import fast_simplification
import numpy as np
from PIL import Image
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_avatars as ba  # noqa: E402  (the GLB reader/writer of the avatar build)

# ---- landmarks (metres). Garment space (Meshy file: centred, 1.9 m wide) -> body space (1.9 m tall model, feet at y = 0).
# garment y:   lowest edge  hem  waist  bust  arm line  neck  top
GARMENT_Y = [-0.45, -0.41, -0.10, 0.14, 0.28, 0.42, 0.50]


def body_y(hem):
    # body y:  below hem, hem, waist, bust, arm line, neck, above
    return [hem - 0.06, hem, 1.31, 1.44, 1.52, 1.61, 1.68]


SLEEVE_START_G, SLEEVE_END_G = 0.30, 0.95  # garment x where the sleeve begins / ends
SLEEVE_START_B, SLEEVE_END_B = 0.20, 0.62  # body x of the shoulder joint / of the wrist
ARM_Y_G, ARM_Y_B, ARM_Z_B = 0.28, 1.52, -0.045  # arm axis height in garment / body, arm axis depth in body
ARM_Z_G0, ARM_Z_SLOPE = -0.064, 0.117  # garment arm axis depth: z = ARM_Z_G0 + (|x| - 0.30) * slope
ARM_SCALE = 0.5  # sleeve radius ratio (before the fit pulls it onto the arm)
SNAP_R = 0.09  # metres: farther than this from the body a vertex is left alone


def accessor(doc, bin_, index):
    a = doc['accessors'][index]
    dt = {5126: '<f4', 5123: '<u2', 5125: '<u4', 5121: 'u1'}[a['componentType']]
    n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
    return np.frombuffer(ba.accessor_raw(doc, bin_, index), dtype=dt).reshape(a['count'], n)


def read_mesh(path):
    doc, bin_ = ba.read_glb(path)
    prim = doc['meshes'][0]['primitives'][0]
    att = prim['attributes']
    pos = accessor(doc, bin_, att['POSITION']).astype(np.float64)
    nor = accessor(doc, bin_, att['NORMAL']).astype(np.float64)
    idx = accessor(doc, bin_, prim['indices']).reshape(-1, 3).astype(np.int64)
    return doc, bin_, prim, pos, nor, idx


def vertex_normals(p, f):
    fn = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]])
    n = np.zeros_like(p)
    for k in range(3):
        np.add.at(n, f[:, k], fn)
    ln = np.linalg.norm(n, axis=1)
    ln[ln == 0] = 1
    return n / ln[:, None]


def band(p, y, xlim, tol=0.012):
    m = (np.abs(p[:, 1] - y) < tol) & (np.abs(p[:, 0]) < xlim)
    if m.sum() < 20:
        return None
    q = p[m]
    return q[:, 0].max() - q[:, 0].min(), q[:, 2].max() - q[:, 2].min(), (q[:, 2].max() + q[:, 2].min()) / 2


def smooth(v, k=3):
    v = np.array(v)
    o = v.copy()
    for i in range(len(v)):
        o[i] = v[max(0, i - k): i + k + 1].mean()
    return o


def warp(g, body, hem):
    """Garment vertices -> body proportions (coarse; the fit step does the rest)."""
    sy, fy = GARMENT_Y, body_y(hem)
    ys = np.arange(-0.38, 0.1801, 0.02)
    sx, sz, zs, zf = [], [], [], []
    for y in ys:
        a = band(g, y, 0.5)
        b = band(body, float(np.interp(y, sy, fy)), 0.35)
        sx.append(b[0] / a[0])
        sz.append(b[1] / a[1])
        zs.append(a[2])
        zf.append(b[2])
    sx, sz, zs, zf = map(smooth, (sx, sz, zs, zf))

    yc = np.clip(g[:, 1], ys[0], ys[-1])
    torso = np.c_[
        g[:, 0] * np.interp(yc, ys, sx),
        np.interp(g[:, 1], sy, fy),
        np.interp(yc, ys, zf) + (g[:, 2] - np.interp(yc, ys, zs)) * np.interp(yc, ys, sz),
    ]
    ax, sg = np.abs(g[:, 0]), np.sign(g[:, 0])
    xf = np.where(ax >= SLEEVE_START_G, SLEEVE_START_B + (ax - SLEEVE_START_G) * (SLEEVE_END_B - SLEEVE_START_B) / (SLEEVE_END_G - SLEEVE_START_G), ax * SLEEVE_START_B / SLEEVE_START_G)
    zc = ARM_Z_G0 + (np.clip(ax, SLEEVE_START_G, SLEEVE_END_G) - SLEEVE_START_G) * ARM_Z_SLOPE
    arm = np.c_[sg * xf, ARM_Y_B + (g[:, 1] - ARM_Y_G) * ARM_SCALE, ARM_Z_B + (g[:, 2] - zc) * ARM_SCALE]
    t = np.clip((ax - 0.25) / 0.12, 0, 1)
    t = t * t * (3 - 2 * t)
    t = np.where(g[:, 1] > 0.15, t, 0.0)
    return torso * (1 - t)[:, None] + arm * t[:, None]


class Body:
    """The body surface as 400,000 points with normals, for nearest-point queries."""

    def __init__(self, doc, bin_, prim, pos, nor, idx):
        self.pos, self.nor, self.idx = pos, nor, idx
        self.joints = accessor(doc, bin_, prim['attributes']['JOINTS_0']).astype(np.int64)
        self.weights = accessor(doc, bin_, prim['attributes']['WEIGHTS_0']).astype(np.float64)
        rng = np.random.default_rng(1)
        tri = pos[idx]
        area = np.linalg.norm(np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]), axis=1)
        m = 400000
        ti = rng.choice(len(idx), m, p=area / area.sum())
        u = rng.random((m, 2))
        fl = u.sum(1) > 1
        u[fl] = 1 - u[fl]
        bc = np.c_[1 - u.sum(1), u[:, 0], u[:, 1]]
        self.pts = (pos[idx[ti]] * bc[:, :, None]).sum(1)
        n = (nor[idx[ti]] * bc[:, :, None]).sum(1)
        self.nrm = n / np.linalg.norm(n, axis=1)[:, None]
        self.tree = cKDTree(self.pts)
        self.vtree = cKDTree(pos)


def outer_layer(g, faces, w_pos, body):
    """Keeps the faces of the UV islands whose normals point away from the body (the garment's outer layer)."""
    wn = vertex_normals(w_pos, faces)
    _, ix = body.tree.query(w_pos)
    outer_v = np.sum(wn * body.nrm[ix], 1) > 0
    e = np.r_[faces[:, [0, 1]], faces[:, [1, 2]]]
    graph = coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(len(w_pos), len(w_pos)))
    n_isl, lab = connected_components(graph, directed=False)
    frac = np.bincount(lab, weights=outer_v.astype(float)) / np.bincount(lab)
    keep_isl = frac > 0.5
    print(f'  UV islands {n_isl}, outer {int(keep_isl.sum())}')
    return faces[keep_isl[lab][faces].all(1)]


def weld(pos, faces):
    used = np.unique(faces)
    key = np.round(pos[used] / 1e-4).astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    vmap = -np.ones(len(pos), np.int64)
    vmap[used] = inv.reshape(-1)
    f = vmap[faces]
    f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
    return pos[used][first], f


def compact(pos, faces):
    used = np.unique(faces)
    remap = -np.ones(len(pos), np.int64)
    remap[used] = np.arange(len(used))
    return pos[used], remap[faces]


def drop_small_parts(pos, faces, min_tris=40):
    graph = coo_matrix((np.ones(len(faces) * 2), (np.r_[faces[:, 0], faces[:, 1]], np.r_[faces[:, 1], faces[:, 2]])), shape=(len(pos), len(pos)))
    _, lab = connected_components(graph, directed=False)
    tri_part = lab[faces[:, 0]]
    cnt = np.bincount(tri_part, minlength=lab.max() + 1)
    return compact(pos, faces[cnt[tri_part] >= min_tris])


def boundary_loops(faces):
    cnt = defaultdict(int)
    for a, b, c in faces:
        for u, v in ((a, b), (b, c), (c, a)):
            cnt[(min(u, v), max(u, v))] += 1
    nxt = defaultdict(list)
    for a, b, c in faces:
        for u, v in ((a, b), (b, c), (c, a)):
            if cnt[(min(u, v), max(u, v))] == 1:
                nxt[v].append(u)
    return nxt


def fill_holes(pos, faces, maxlen=40, max_size=0.03):
    nxt = boundary_loops(faces)
    seen, new_f, new_p, filled, open_ = set(), [], [], 0, 0
    for st in list(nxt):
        if st in seen:
            continue
        loop, cur = [st], st
        seen.add(st)
        while True:
            c = [x for x in nxt[cur] if x not in seen or x == st]
            if not c:
                break
            cur = c[0]
            if cur == st:
                break
            loop.append(cur)
            seen.add(cur)
            if len(loop) > maxlen + 1:
                break
        size = np.linalg.norm(np.ptp(pos[loop], axis=0)) if len(loop) >= 3 else 1.0
        # only gaps left by the layer vote (a few centimetres); the hem, cuffs and neckline are real openings and stay open
        if 3 <= len(loop) <= maxlen and cur == st and size < max_size:
            ci = len(pos) + len(new_p)
            new_p.append(pos[loop].mean(0))
            new_f += [(loop[(i + 1) % len(loop)], loop[i], ci) for i in range(len(loop))]
            filled += 1
        else:
            open_ += 1
    print(f'  holes filled {filled}, open edges (hem, cuffs, neck) {open_}')
    if new_p:
        pos = np.vstack([pos, np.array(new_p)])
        faces = np.vstack([faces, np.array(new_f, dtype=np.int64)])
    return pos, faces


def fit_to_body(pos, faces, body, ease):
    def clearance(p):
        # a little more room towards the hem, so the garment does not hug the hips
        return ease + np.clip((1.38 - p[:, 1]) / 0.38, 0, 1) * 0.014

    def snap(p, only_outward):
        dist, ix = body.tree.query(p)
        q, nb = body.pts[ix], body.nrm[ix]
        w = np.clip((1.6 * SNAP_R - dist) / (0.6 * SNAP_R), 0, 1)
        e = clearance(p)
        if only_outward:
            w = np.where(np.sum((p - q) * nb, 1) < e, w, 0)
        return p + (q + nb * e[:, None] - p) * w[:, None]

    def push_out(p, rounds):
        for _ in range(rounds):
            dist, ix = body.tree.query(p)
            q, nb = body.pts[ix], body.nrm[ix]
            e = clearance(p)
            d = np.sum((p - q) * nb, 1)
            direction = np.where((d < 0)[:, None], nb, (p - q) / np.maximum(dist, 1e-6)[:, None])
            low = dist < e * 0.9
            p = np.where(low[:, None], p + direction * (e - dist)[:, None], p)
        return p

    nbrs = [set() for _ in range(len(pos))]
    for a, b, c in faces:
        nbrs[a] |= {b, c}
        nbrs[b] |= {a, c}
        nbrs[c] |= {a, b}
    nbi = [np.array(sorted(s)) for s in nbrs]
    loops = boundary_loops(faces)
    border = defaultdict(set)  # border vertex -> its two neighbours along the edge
    for v, us in loops.items():
        for u in us:
            border[v].add(u)
            border[u].add(v)
    border = {v: sorted(ns) for v, ns in border.items()}

    p = snap(pos, False)
    for _ in range(10):
        q = p.copy()
        for i, x in enumerate(nbi):
            if len(x):
                q[i] = 0.4 * p[i] + 0.6 * p[x].mean(0)
        # hem, cuffs and neckline: even out the edge (it is the visible outline of the garment)
        for v, ns in border.items():
            if len(ns) >= 2:
                q[v] = 0.5 * q[v] + 0.5 * p[ns].mean(0)
        p = snap(q, True)
        p = push_out(p, 3)
    # the outline once more, on its own: hem, cuffs and neckline come out of decimation with small waves
    for _ in range(25):
        q = p.copy()
        for v, ns in border.items():
            if len(ns) >= 2:
                q[v] = 0.2 * p[v] + 0.8 * p[ns].mean(0)
        p = push_out(q, 1)
    return push_out(p, 6)


def skin_weights(p, body):
    _, iv = body.vtree.query(p, k=4)
    dv = np.linalg.norm(body.pos[iv] - p[:, None, :], axis=2)
    wv = 1 / (dv + 1e-4)
    wv /= wv.sum(1)[:, None]
    joints = np.zeros((len(p), 4), np.uint16)
    weights = np.zeros((len(p), 4), np.float32)
    for i in range(len(p)):
        acc = defaultdict(float)
        for k in range(4):
            for s in range(4):
                w = body.weights[iv[i, k], s] * wv[i, k]
                if w > 0:
                    acc[body.joints[iv[i, k], s]] += w
        top = sorted(acc.items(), key=lambda t: -t[1])[:4]
        tot = sum(v for _, v in top)
        for s, (j, v) in enumerate(top):
            joints[i, s], weights[i, s] = j, v / tot
    return joints, weights


def mean_colour(doc, bin_):
    for im in doc.get('images', []):
        if im['mimeType'] == 'image/jpeg':
            raw, _ = ba.view_bytes(doc, bin_, im['bufferView'])
            return np.asarray(Image.open(io.BytesIO(raw)).convert('RGB').resize((64, 64))).reshape(-1, 3).mean(0)
    raise SystemExit('no base colour picture in the garment')


def write_glb(path, body_doc, body_bin, pos, nor, faces, joints, weights, colour, name):
    w = ba.Writer()

    def add(arr, typ, ct, target, minmax=False):
        t = {'componentType': ct, 'count': len(arr), 'type': typ}
        if minmax:
            t['min'], t['max'] = arr.min(0).tolist(), arr.max(0).tolist()
        return w.add(arr.tobytes(), t, target)

    p32, n32 = pos.astype(np.float32), nor.astype(np.float32)
    attrs = {
        'POSITION': add(p32, 'VEC3', 5126, 34962, True),
        'NORMAL': add(n32, 'VEC3', 5126, 34962),
        'JOINTS_0': add(joints, 'VEC4', 5123, 34962),
        'WEIGHTS_0': add(weights, 'VEC4', 5126, 34962),
    }
    idx = w.add(faces.astype(np.uint32).reshape(-1).tobytes(), {'componentType': 5125, 'count': int(faces.size), 'type': 'SCALAR'}, 34963)
    skin = dict(body_doc['skins'][0])
    skin['inverseBindMatrices'] = w.add(ba.accessor_raw(body_doc, body_bin, skin['inverseBindMatrices']), body_doc['accessors'][skin['inverseBindMatrices']])
    doc = {
        'asset': {'version': '2.0', 'generator': 'tools/avatars/fit_garment.py'},
        'scene': 0,
        'scenes': body_doc['scenes'],
        'nodes': body_doc['nodes'],
        'skins': [skin],
        'meshes': [{'name': name, 'primitives': [{'attributes': attrs, 'indices': idx, 'material': 0}]}],
        'materials': [{'name': name, 'doubleSided': True, 'pbrMetallicRoughness': {'baseColorFactor': [*(colour / 255).round(4).tolist(), 1], 'metallicFactor': 0, 'roughnessFactor': 0.95}}],
    }
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    Path(path).write_bytes(w.glb(doc))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--garment', required=True)
    ap.add_argument('--body', default='assets/avatars/female.glb')
    ap.add_argument('--out', required=True)
    ap.add_argument('--id', required=True)
    ap.add_argument('--tris', type=int, default=10000)
    ap.add_argument('--ease', type=float, default=0.009, help='clearance above the body, metres')
    ap.add_argument('--hem', type=float, default=0.96, help='height of the lower edge on the 1.9 m body, metres')
    args = ap.parse_args()

    gdoc, gbin, _, gpos, _, gfaces = read_mesh(args.garment)
    bdoc, bbin, bprim, bpos, bnor, bidx = read_mesh(args.body)
    print(f'garment: {len(gfaces)} triangles; body: {len(bidx)} triangles')
    body = Body(bdoc, bbin, bprim, bpos, bnor, bidx)

    wpos = warp(gpos, bpos, args.hem)
    faces = outer_layer(gpos, gfaces, wpos, body)
    pos, faces = weld(wpos, faces)
    pos, faces = fast_simplification.simplify(pos, faces, target_reduction=1 - args.tris / len(faces), agg=7)
    pos, faces = drop_small_parts(pos, faces)
    pos, faces = fill_holes(pos, faces)
    pos = fit_to_body(pos, faces, body, args.ease)
    nor = vertex_normals(pos, faces)
    joints, weights = skin_weights(pos, body)
    colour = mean_colour(gdoc, gbin)
    write_glb(args.out, bdoc, bbin, pos, nor, faces, joints, weights, colour, args.id)

    d, ix = body.tree.query(pos)
    gap = np.sum((pos - body.pts[ix]) * body.nrm[ix], 1) * 1000
    print(f'{args.id}: {len(faces)} triangles, {len(pos)} vertices, bounds {pos.min(0).round(3)} .. {pos.max(0).round(3)}')
    print(f'  gap to the body (mm): mean {gap.mean():.1f}, 95% {np.percentile(gap, 95):.1f}, inside the body: {(gap < 0).sum()}; colour {colour.round(0)}; {Path(args.out).stat().st_size // 1024} KB')
    print(json.dumps({'id': args.id, 'triangles': int(len(faces)), 'colour': [int(c) for c in colour.round(0)]}))


if __name__ == '__main__':
    sys.exit(main())
