#!/usr/bin/env python3
"""Fits one Meshy garment (a long-sleeve top) onto the woman's or the man's body and writes a skinned, light GLB for the app.

The Meshy garment is NOT used as it comes (2026-12-16, the beige ribbed top: 823,770 triangles, 29 MB, two layers, no skeleton,
about 1.5 times the body's size). It is re-fitted:

  1. warp      the garment's landmarks (hem, waist, bust, arm line, neck, sleeve end) are mapped onto the body's; sleeves are
               scaled along and around the arm axis.
  2. layers    Meshy's shell has an outer and an inner layer (two surfaces a few millimetres apart). Woman's top: each UV island
               is one layer; islands whose normals point away from the body are kept. Man's sweater (2026-12-16, 10,000
               triangles, a closed shell whose layers are one surface): rays from the body keep what they leave through first.
  3. weld      the seams between UV islands are welded, then the mesh is reduced to --tris triangles (quadric decimation), or
               cut in four per triangle while it is far below that; slits running into an opening are zipped shut.
  4. fit       every vertex is pushed to a clearance of --ease above the body surface (more at the hem), the surface is smoothed,
               small holes are filled and nothing is left inside the body.
  5. openings  the armholes and cuffs are cut exactly along planes (straight armhole seams, square cuffs, the folds the decimation
               left at the old cuffs removed); for the man also the hem and neckline, on their best planes. The man's sweater then
               falls straight from the chest over the waist (drape), and the last folds above the hem are relaxed.
  6. skin      each vertex takes the joints and weights of its nearest body vertices, so the garment plays every clip of the body.
  7. hidden    the body triangles the garment covers (never the arms) are listed in the mesh's extras; the app does not draw them.
  8. knit      UVs as a sewn top (body with shoulder seams, two sleeves), fitted by least squares to the stitch direction, and a
               procedural rib-knit colour + normal picture (the garment picture's mean colour), written beside the GLB.

The full-resolution Meshy file is NOT committed (RULES.md M.3); pass its path:

    python3 tools/avatars/fit_garment.py --garment <Meshy_..._Sweater.glb> --body assets/avatars/female.glb \
        --out assets/avatars/clothes/female_top_beige_knit.glb --id female_top_beige_knit
    python3 tools/avatars/fit_garment.py --garment <export_Meshy_AI_2026-12-16_89521d.glb> --body assets/avatars/male.glb \
        --profile male_sweater --out assets/avatars/clothes/male_sweater_taupe_knit.glb --id male_sweater_taupe_knit

Needs: python3.11+, numpy, pillow, scipy, fast-simplification (pip install scipy fast-simplification).

The landmark tables below (PROFILES) belong to THOSE garments on THOSE bodies (a long-sleeve crew-neck top on the woman, a
long-sleeve crew-neck sweater on the man). A different garment type needs its own profile; every result is checked with front/side/back renders and clip poses before it is merged (RULES.md M.5).
"""
import argparse
import base64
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
# One profile per garment on its body (--profile). The numbers were measured on that Meshy file and that body (slices of both).
#   garment_y      garment heights: lowest edge, hem, waist, bust/chest, arm line, neck, top
#   body_y         the same places on the body (the first two are hem - 0.06 and the hem, given by --hem)
#   sleeve_g/_b    garment x where the sleeve begins / ends; body x of the shoulder joint / of the wrist
#   arm_y_g/_b     arm axis height in the garment / the body; arm_z_b: arm axis depth on the body
#   arm_z_g0/slope garment arm axis depth: z = arm_z_g0 + (|x| - sleeve start) * slope
#   torso_top_g    highest garment y that is all torso (no sleeve) in the width match; arm_blend: garment x range where torso
#                  blends into sleeve, arm_blend_y: below this garment y nothing is sleeve
#   loose_from     body y below which the garment gets up to 14 mm more room towards the hem (over `loose_span` metres)
#   split_x        |x| of the armhole seams (the sleeves start here, past the shoulder cap)
#   wrist_x        body |x| of the wrist (the arm axis is measured up to here)
#   armpit_x       body |x| just outside the chest where the armpit is found
#   layers         how the outer layer is found: 'islands' (each UV island is one layer, voted by its normals) or 'rays'
#                  (a closed shell with thickness, whose layers are one surface: see outer_layer_by_rays)
#   square_hem_neck  also cut the hem and the neckline straight on their best planes (for ragged edges, like the cuffs)
#   drape          let the torso fall straight from the chest over the waist (see drape(); the woman's top is fitted)
#   arm_scale      sleeve cross-section ratio in the warp (the woman's loose sleeves are halved, the pull onto the arm does the rest)
PROFILES = {
    # the woman's beige ribbed top (Meshy "Beige Ribbed Sweater", 2026-12-16)
    'female_top': dict(
        GARMENT_Y=[-0.45, -0.41, -0.10, 0.14, 0.28, 0.42, 0.50], BODY_Y=[1.31, 1.44, 1.52, 1.61, 1.68], HEM=0.96,
        SLEEVE_START_G=0.30, SLEEVE_END_G=0.95, SLEEVE_START_B=0.20, SLEEVE_END_B=0.62,
        ARM_Y_G=0.28, ARM_Y_B=1.52, ARM_Z_B=-0.045, ARM_Z_G0=-0.064, ARM_Z_SLOPE=0.117,
        TORSO_TOP_G=0.18, ARM_BLEND=(0.25, 0.12), ARM_BLEND_Y=0.15, LOOSE_FROM=1.38, LOOSE_SPAN=0.38,
        SLEEVE_SPLIT_X=0.24, WRIST_X=0.66, ARMPIT_X=0.22, LAYERS='islands', ARM_SCALE=0.5, SQUARE_HEM_NECK=False, DRAPE=False),
    # the man's sweater (Meshy export_Meshy_AI_2026-12-16_89521d: already 10,000 triangles, made on a woman's form; the fit
    # puts it on the man's own surface, so its bust does not survive)
    'male_sweater': dict(
        GARMENT_Y=[-0.42, -0.384, -0.10, 0.12, 0.24, 0.39, 0.44], BODY_Y=[1.20, 1.36, 1.51, 1.63, 1.70], HEM=0.98,
        SLEEVE_START_G=0.28, SLEEVE_END_G=0.95, SLEEVE_START_B=0.20, SLEEVE_END_B=0.735,
        ARM_Y_G=0.24, ARM_Y_B=1.51, ARM_Z_B=-0.055, ARM_Z_G0=-0.07, ARM_Z_SLOPE=-0.05,
        TORSO_TOP_G=0.14, ARM_BLEND=(0.23, 0.12), ARM_BLEND_Y=0.12, LOOSE_FROM=1.25, LOOSE_SPAN=0.25,
        SLEEVE_SPLIT_X=0.26, WRIST_X=0.74, ARMPIT_X=0.22, LAYERS='rays', ARM_SCALE=1.1, SQUARE_HEM_NECK=True, DRAPE=True),
}
globals().update(PROFILES['female_top'])


def use_profile(name):
    globals().update(PROFILES[name])


def body_y(hem):
    # body y:  below hem, hem, waist, bust/chest, arm line, neck, above
    return [hem - 0.06, hem, *BODY_Y]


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
    while m.sum() < 20 and tol < 0.04:  # a light mesh (an already reduced Meshy file) needs a thicker slice
        tol *= 1.5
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
    ys = np.arange(GARMENT_Y[1] + 0.03, TORSO_TOP_G + 0.0001, 0.02)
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
    t = np.clip((ax - ARM_BLEND[0]) / ARM_BLEND[1], 0, 1)
    t = t * t * (3 - 2 * t)
    t = np.where(g[:, 1] > ARM_BLEND_Y, t, 0.0)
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
    if LAYERS == 'rays':
        return outer_layer_by_rays(faces, w_pos, body)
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


def outer_layer_by_rays(faces, w_pos, body, per=30, reach=0.10):
    """For a garment made as a closed shell with thickness (an outer and an inner layer joined round every opening, so that
    no UV island and no normal vote tells the layers apart): rays go out along the body's normals from points spread over
    the skin (starting a little inside it, as the warped garment can lie inside the body), and the first garment triangle
    each ray leaves through (normal along the ray) is outer. The gaps left by triangles no ray met are closed later."""
    rng = np.random.default_rng(0)
    A, B, C = w_pos[faces[:, 0]], w_pos[faces[:, 1]], w_pos[faces[:, 2]]
    fnrm = np.cross(B - A, C - A)
    lo, hi = w_pos.min(0) - 0.02, w_pos.max(0) + 0.02
    tri = body.pos[body.idx]
    tri = tri[np.all((tri.mean(1) > lo) & (tri.mean(1) < hi), 1)]
    bn = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    area = np.linalg.norm(bn, axis=1)
    bn /= np.maximum(area, 1e-12)[:, None]
    ti = np.repeat(np.arange(len(tri)), np.maximum(1, np.round(area / area.mean() * per)).astype(int))
    u = rng.random((len(ti), 2))
    fl = u.sum(1) > 1
    u[fl] = 1 - u[fl]
    org = tri[ti, 0] + u[:, :1] * (tri[ti, 1] - tri[ti, 0]) + u[:, 1:] * (tri[ti, 2] - tri[ti, 0])
    dirs = bn[ti]
    # 4 cm inside on the torso, 2 cm on the thinner arms (never past the middle of the wrist)
    org -= dirs * np.where(np.abs(org[:, 0]) > 0.3, 0.02, 0.04)[:, None]
    tree = cKDTree((A + B + C) / 3)
    hit = np.zeros(len(faces), bool)
    for s in range(0, len(org), 4000):
        o, d = org[s:s + 4000], dirs[s:s + 4000]
        cand = tree.query_ball_point(o + d * reach / 2, reach / 2 + 0.03)
        ri = np.repeat(np.arange(len(o)), [len(c) for c in cand])
        fi = np.fromiter((f for c in cand for f in c), np.int64, len(ri))
        dd, e1, e2 = d[ri], B[fi] - A[fi], C[fi] - A[fi]
        pv = np.cross(dd, e2)
        det = np.sum(e1 * pv, 1)
        ok = np.abs(det) > 1e-12
        inv = 1 / np.where(ok, det, 1)
        tv = o[ri] - A[fi]
        uu = np.sum(tv * pv, 1) * inv
        qv = np.cross(tv, e1)
        vv = np.sum(dd * qv, 1) * inv
        tt = np.sum(e2 * qv, 1) * inv
        good = ok & (uu >= 0) & (vv >= 0) & (uu + vv <= 1) & (tt > 1e-5) & (tt < reach) & (np.sum(fnrm[fi] * dd, 1) > 0)
        ri, fi, tt = ri[good], fi[good], tt[good]
        order = np.lexsort((tt, ri))
        ri, fi = ri[order], fi[order]
        hit[fi[np.r_[True, ri[1:] != ri[:-1]]]] = True
    print(f'  outer triangles (met by {len(org)} rays from the body) {int(hit.sum())} of {len(faces)}')
    return faces[hit]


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


def boundary_components(pos, faces):
    """Boundary edges grouped into connected pieces: [(edges as (u, v) in face order, perimeter)]."""
    cnt = defaultdict(int)
    for a, b, c in faces:
        for u, v in ((a, b), (b, c), (c, a)):
            cnt[(min(u, v), max(u, v))] += 1
    edges = [(u, v) for a, b, c in faces for u, v in ((a, b), (b, c), (c, a)) if cnt[(min(u, v), max(u, v))] == 1]
    parent = {}

    def find(x):
        parent.setdefault(x, x)
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    for u, v in edges:
        parent[find(u)] = find(v)
    groups = defaultdict(list)
    for u, v in edges:
        groups[find(u)].append((u, v))
    return [(g, float(sum(np.linalg.norm(pos[u] - pos[v]) for u, v in g))) for g in groups.values()]


def fill_holes(pos, faces, openings=4):
    """Closes every gap in the surface (left by the layer vote) with a fan round its centre; the `openings` longest boundaries
    (hem, neckline, the two cuffs) are the garment's real openings and stay open."""
    comps = sorted(boundary_components(pos, faces), key=lambda c: -c[1])
    new_p, new_f = [], []
    for edges, _ in comps[openings:]:
        vs = sorted({u for e in edges for u in e})
        ci = len(pos) + len(new_p)
        new_p.append(pos[vs].mean(0))
        new_f += [(v, u, ci) for u, v in edges]
    print(f'  openings kept {min(openings, len(comps))} (perimeters {[round(c[1], 2) for c in comps[:openings]]} m), gaps closed {max(0, len(comps) - openings)}')
    if new_p:
        pos = np.vstack([pos, np.array(new_p)])
        faces = np.vstack([faces, np.array(new_f, dtype=np.int64)])
    return pos, faces


def zip_slits(pos, faces, max_angle=30.0, max_gap=0.025):
    """Closes the slits that run into an opening from its edge (a crack between two outer-layer patches that reaches the
    hem): wherever the edge turns back on itself at a sharp point, the two vertices beside the point are joined, and
    again, until the edge has no such point left."""
    zipped = 0
    for _ in range(500):
        nxt = boundary_loops(faces)
        pair = defaultdict(set)
        for v, us in nxt.items():
            for u in us:
                pair[v].add(u)
                pair[u].add(v)
        best = None
        for v, ns in pair.items():
            if len(ns) != 2:
                continue
            a, b = sorted(ns)
            da, db = pos[a] - pos[v], pos[b] - pos[v]
            gap = np.linalg.norm(pos[a] - pos[b])
            cos = da @ db / max(np.linalg.norm(da) * np.linalg.norm(db), 1e-12)
            if cos > np.cos(np.radians(max_angle)) and gap < max_gap and (best is None or gap < best[0]):
                best = (gap, a, b)
        if best is None:
            break
        _, a, b = best
        pos = pos.copy()
        pos[a] = (pos[a] + pos[b]) / 2
        faces = np.where(faces == b, a, faces)
        faces = faces[(faces[:, 0] != faces[:, 1]) & (faces[:, 1] != faces[:, 2]) & (faces[:, 0] != faces[:, 2])]
        zipped += 1
    pos, faces = compact(pos, faces)
    print(f'  slits zipped: {zipped} vertex pairs joined')
    return pos, faces


def fit_to_body(pos, faces, body, ease):
    def clearance(p):
        # a little more room towards the hem, so the garment does not hug the hips
        return ease + np.clip((LOOSE_FROM - p[:, 1]) / LOOSE_SPAN, 0, 1) * 0.014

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
    p = push_out(p, 6)
    return untangle(p, faces, nbi, body, push_out)


def clip_plane(pos, faces, normal, point, keep='both', snap=0.002):
    """Cuts the surface exactly along a plane: triangles that cross it are split (new vertices on the plane, shared between
    neighbours), so the cut is a clean line instead of a zigzag of whole triangles. Vertices closer than `snap` are moved onto
    the plane first (no slivers). keep: 'both', or 'below' to drop everything on the side the normal points to."""
    normal = np.asarray(normal, float) / np.linalg.norm(normal)
    pos = pos.copy()
    d = (pos - point) @ normal
    near = np.abs(d) < snap
    pos[near] -= d[near, None] * normal
    d[near] = 0
    new_p, cache, out = [], {}, []

    def cut(a, b):
        key = (min(a, b), max(a, b))
        if key not in cache:
            t = d[a] / (d[a] - d[b])
            cache[key] = len(pos) + len(new_p)
            new_p.append(pos[a] + (pos[b] - pos[a]) * t)
        return cache[key]

    for tri in faces:
        s_ = np.sign(d[tri])
        if not ((s_ > 0).any() and (s_ < 0).any()):
            if keep == 'both' or not (s_ > 0).any():
                out.append(tri)
            continue
        for side in ((-1, 1) if keep == 'both' else (-1,)):
            poly = []
            for k in range(3):
                a, b = int(tri[k]), int(tri[(k + 1) % 3])
                if np.sign(d[a]) != -side:
                    poly.append(a)
                if np.sign(d[a]) * np.sign(d[b]) < 0:
                    poly.append(cut(a, b))
            for k in range(1, len(poly) - 1):
                out.append((poly[0], poly[k], poly[k + 1]))
    if new_p:
        pos = np.vstack([pos, np.array(new_p)])
    return compact(pos, np.array(out, np.int64))


def _upper_hull(x, y):
    """The upper convex hull of the points (x ascending), sampled back at x."""
    hull = []
    for p in zip(x, y):
        while len(hull) >= 2 and (hull[-1][0] - hull[-2][0]) * (p[1] - hull[-2][1]) - (hull[-1][1] - hull[-2][1]) * (p[0] - hull[-2][0]) >= 0:
            hull.pop()
        hull.append(p)
    h = np.array(hull)
    return np.interp(x, h[:, 0], h[:, 1])


def drape(pos, faces, body, top=1.42, bins=36, step=0.02, cap=0.025):
    """A loose knit falls from the chest instead of following the waist in. Round the torso's centre line, angle by angle,
    the garment's distance from it is read down the body (1 cm rows, from `top` to just above the hem) and replaced by
    its upper hull: the cloth hangs straight from the chest to the hips over the hollow of the waist and the small of the
    back. Every vertex moves out by its row's shortfall (never in, at most `cap`), blended in over the first 6 cm below
    `top`. Runs after the hem is cut straight; the rows reach down to it."""
    sleeve = np.abs(pos[:, 0]) > SLEEVE_SPLIT_X
    ys = np.arange(top, pos[np.abs(pos[:, 0]) < SLEEVE_SPLIT_X, 1].min(), -step)[::-1]  # ascending, ending at `top`
    bsel = np.abs(body.pos[:, 0]) < 0.2
    zc = np.array([body.pos[bsel & (np.abs(body.pos[:, 1] - y) < 0.02), 2].mean() for y in ys])
    zv = np.interp(pos[:, 1], ys, zc)
    ang = np.arctan2(pos[:, 2] - zv, pos[:, 0])
    rad = np.hypot(pos[:, 2] - zv, pos[:, 0])
    ai = np.floor((ang + np.pi) / (2 * np.pi) * bins).astype(int) % bins
    yi = np.round((pos[:, 1] - ys[0]) / step).astype(int)
    inside = (~sleeve) & (yi >= 0) & (yi < len(ys))
    grid = np.full((len(ys), bins), np.nan)
    for i, j in set(zip(yi[inside], ai[inside])):
        grid[i, j] = np.median(rad[inside & (yi == i) & (ai == j)])
    short = np.zeros_like(grid)
    for j in range(bins):
        col = grid[:, j]
        ok = ~np.isnan(col)
        if ok.sum() < 3:
            continue
        col = np.interp(ys, ys[ok], col[ok])
        short[:, j] = _upper_hull(ys, col) - col
    for _ in range(3):  # round it off round the body and down it
        short = (short * 2 + np.roll(short, 1, 1) + np.roll(short, -1, 1)) / 4
        short[1:-1] = (short[1:-1] * 2 + short[:-2] + short[2:]) / 4
    short = np.minimum(short, cap)
    rows = np.clip((pos[:, 1] - ys[0]) / step, 0, len(ys) - 1)
    r0 = np.floor(rows).astype(int)
    r1 = np.minimum(r0 + 1, len(ys) - 1)
    f = rows - r0
    add = short[r0, ai] * (1 - f) + short[r1, ai] * f
    w = np.clip((top - pos[:, 1]) / 0.06, 0, 1) * np.clip((SLEEVE_SPLIT_X - np.abs(pos[:, 0])) / 0.03, 0, 1)
    new_r = rad + add * w
    out = pos.copy()
    out[:, 0] = new_r * np.cos(ang)
    out[:, 2] = zv + new_r * np.sin(ang)
    moved = np.linalg.norm(out - pos, axis=1)
    print(f'  draped: {int((moved > 0.002).sum())} vertices moved out, up to {1000 * moved.max():.0f} mm')
    return out


def relax_folds(pos, faces, body, rounds=40, ease=0.008):
    """The folds the ragged lower edge leaves just above the cut hem: each round the corners of the folded triangles and
    their neighbours (two rings) move to the mean of their neighbours, kept `ease` above the skin, the rim on its height."""
    nb = [set() for _ in range(len(pos))]
    for a, b, c in faces:
        nb[a] |= {b, c}
        nb[b] |= {a, c}
        nb[c] |= {a, b}
    nb = [np.array(sorted(x)) for x in nb]
    rim = set(boundary_loops(faces))
    before = int(flipped_faces(pos, faces, body).sum())
    for _ in range(rounds):
        bad = flipped_faces(pos, faces, body)
        if not bad.any():
            break
        verts = set(np.unique(faces[bad]).tolist())
        for _ in range(2):
            verts |= {int(u) for v in list(verts) for u in nb[v]}
        idx = np.array(sorted(verts))
        q = pos.copy()
        q[idx] = np.array([pos[nb[v]].mean(0) for v in idx])
        r = np.array([v in rim for v in idx])
        q[idx[r], 1] = pos[idx[r], 1]
        d, ix = body.tree.query(q[idx])
        gap = np.sum((q[idx] - body.pts[ix]) * body.nrm[ix], 1)
        low = gap < ease
        q[idx[low]] += body.nrm[ix[low]] * (ease - gap[low])[:, None]
        pos = q
    print(f'  folds relaxed: {before} -> {int(flipped_faces(pos, faces, body).sum())} folded triangles')
    return pos


def subdivide(pos, faces):
    """Each triangle into four at its edge midpoints (for a garment whose outer layer alone is much coarser than --tris)."""
    e = np.sort(np.r_[faces[:, [0, 1]], faces[:, [1, 2]], faces[:, [2, 0]]], 1)
    uniq, inv = np.unique(e, axis=0, return_inverse=True)
    mid = len(pos) + inv.reshape(3, -1)
    a, b, c = faces.T
    ab, bc, ca = mid
    new = np.r_[np.c_[a, ab, ca], np.c_[ab, b, bc], np.c_[ca, bc, c], np.c_[ab, bc, ca]]
    return np.vstack([pos, pos[uniq].mean(1)]), new


def clean_openings(pos, faces, body):
    """Straight armhole seams (the sleeve pieces start exactly at |x| = SLEEVE_SPLIT_X) and clean cuffs: each sleeve is cut
    off square to the arm just inside its uneven end, which also removes the folded triangles the decimation leaves there."""
    for sx in (1, -1):
        pos, faces = clip_plane(pos, faces, (sx, 0, 0), np.array([sx * SLEEVE_SPLIT_X, 0, 0]))
    cuts = []
    for sx in (1, -1):
        # found again after each cut (the cut renumbers the vertices)
        rims = [np.array(sorted({u for e in edges for u in e})) for edges, _ in boundary_components(pos, faces)]
        rim = next(r for r in rims if pos[r, 0].mean() * sx > 0.4)
        c = pos[rim].mean(0)
        # the arm's direction at the wrist, from the garment itself (the centres of two slices along the sleeve)
        inner = pos[(np.abs(pos[:, 0] - (c[0] - sx * 0.10)) < 0.01)]
        axis = c - inner.mean(0)
        axis /= np.linalg.norm(axis)
        t = (pos[rim] - c) @ axis
        cut_at = c + axis * (np.percentile(t, 5) - 0.006)
        before = len(rim)
        pos, faces = clip_plane(pos, faces, axis, cut_at, keep='below')
        cuts.append((axis, cut_at))
        print(f'  cuff at x={c[0]:+.3f}: uneven by {1000 * (t.max() - t.min()):.0f} mm over {before} rim vertices, cut square '
              f'{1000 * (t.max() - np.percentile(t, 5) + 0.006):.0f} mm from its tip')
    if SQUARE_HEM_NECK:
        for name, up in (('hem', -1), ('neck', 1)):
            rims = [np.array(sorted({u for e in edges for u in e})) for edges, _ in boundary_components(pos, faces)]
            rims = [r for r in rims if np.abs(pos[r, 0].mean()) < 0.2]
            rim = (min if up < 0 else max)(rims, key=lambda r: pos[r, 1].mean())
            c = pos[rim].mean(0)
            axis = np.linalg.svd(pos[rim] - c)[2][2]  # the normal of the rim's best plane
            axis *= np.sign(axis[1]) * up
            t = (pos[rim] - c) @ axis
            cut_at = c + axis * (np.percentile(t, 5) - 0.004)
            pos, faces = clip_plane(pos, faces, axis, cut_at, keep='below')
            cuts.append((axis, cut_at))
            print(f'  {name} at y={c[1]:.3f}: uneven by {1000 * (t.max() - t.min()):.0f} mm, cut on its plane '
                  f'{1000 * (t.max() - np.percentile(t, 5) + 0.004):.0f} mm in from its outermost point')
    pos, faces = drop_small_parts(pos, faces)
    # the last 3 cm of each sleeve: even out the little flaps the decimation left at the old cuff (the rim stays on its plane)
    nb = [set() for _ in range(len(pos))]
    for a, b, c in faces:
        nb[a] |= {b, c}
        nb[b] |= {a, c}
        nb[c] |= {a, b}
    nb = [np.array(sorted(x)) for x in nb]
    rim_nb = {v: sorted(ns) for v, ns in boundary_loops(faces).items()}
    rim_pairs = defaultdict(set)
    for v, us in rim_nb.items():
        for u in us:
            rim_pairs[v].add(u)
            rim_pairs[u].add(v)
    for axis, at in cuts:
        dist = (at - pos) @ axis
        zone = np.where((dist >= 0) & (dist < 0.03))[0]
        on_rim = [v for v in zone if v in rim_pairs and dist[v] < 1e-4]
        for _ in range(12):
            q = pos.copy()
            for v in zone:
                if v in rim_pairs and dist[v] < 1e-4:
                    m = pos[sorted(rim_pairs[v])].mean(0)
                    q[v] = 0.5 * pos[v] + 0.5 * (m - ((m - at) @ axis) * axis)
                else:
                    q[v] = 0.5 * pos[v] + 0.5 * pos[nb[v]].mean(0)
            # keep the clearance above the skin
            d, ix = body.tree.query(q[zone])
            gap = np.sum((q[zone] - body.pts[ix]) * body.nrm[ix], 1)
            low = gap < 0.008
            q[zone[low]] += body.nrm[ix[low]] * (0.008 - gap[low])[:, None]
            pos = q
        print(f'  cuff smoothed: {len(zone)} vertices, {len(on_rim)} on the rim')
    return pos, faces


def flipped_faces(p, faces, body):
    """Triangles that face into the body: they show their dark inside as slivers."""
    fn = np.cross(p[faces[:, 1]] - p[faces[:, 0]], p[faces[:, 2]] - p[faces[:, 0]])
    area = np.linalg.norm(fn, axis=1)
    _, ix = body.tree.query(p[faces].mean(1))
    facing = np.sum(fn * body.nrm[ix], 1) / np.maximum(area, 1e-12)
    return (facing < 0.05) | (area < 1e-9)


def untangle(p, faces, nbi, body, push_out, rounds=60):
    """Relax the corners of folded-over triangles towards their neighbours until the cloth faces outwards everywhere."""
    for r in range(rounds):
        bad = flipped_faces(p, faces, body)
        if not bad.any():
            break
        verts = np.unique(faces[bad])
        # widen the area a little each round so stubborn folds get room to open
        if r > 10:
            verts = np.unique(np.concatenate([nbi[v] for v in verts] + [verts]))
        q = p.copy()
        for v in verts:
            if len(nbi[v]):
                q[v] = p[nbi[v]].mean(0)
        p = push_out(q, 2)
    print(f'  folded triangles left after untangling: {int(flipped_faces(p, faces, body).sum())}')
    return p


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
    """Mean colour of the garment's base colour picture (the material's baseColorTexture; any image format)."""
    try:
        tex = doc['materials'][0]['pbrMetallicRoughness']['baseColorTexture']['index']
        im = doc['images'][doc['textures'][tex]['source']]
    except (KeyError, IndexError):
        raise SystemExit('no base colour picture in the garment')
    raw, _ = ba.view_bytes(doc, bin_, im['bufferView'])
    return np.asarray(Image.open(io.BytesIO(raw)).convert('RGB').resize((64, 64))).reshape(-1, 3).mean(0)


# ---- knit: a rib-knit picture (knit columns of V stitches between recessed purl columns) and the UVs that wrap it round the body.
# The Meshy file's own ribbing is almost all geometry (its normal map tilts about one degree), so it cannot survive the reduction
# to 10,000 triangles; the knit is drawn again here, in real size, with the ribs running down the body and along the sleeves.
KNIT_TILE_M = 0.048  # one picture covers 4.8 x 4.8 cm of the 1.9 m model
KNIT_COLUMNS, KNIT_ROWS = 6, 8  # rib columns and stitch rows per picture (a column is 8 mm, a stitch 6 mm)


def _roll_blur(a, r=1):
    out = a.copy()
    for _ in range(r):
        out = (out * 4 + np.roll(out, 1, 0) + np.roll(out, -1, 0) + np.roll(out, 1, 1) + np.roll(out, -1, 1)) / 8
    return out


def knit_pictures(colour, size=512, seed=3):
    """Returns (base colour RGB uint8, normal map RGB uint8), both tile without a seam in u and v."""
    rng = np.random.default_rng(seed)
    v_, u_ = np.mgrid[0:size, 0:size] / size  # v down the picture, u across
    col_w = KNIT_TILE_M * 1000 / KNIT_COLUMNS  # mm
    row_h = KNIT_TILE_M * 1000 / KNIT_ROWS
    cu = u_ * KNIT_COLUMNS
    fx = cu - np.floor(cu)
    knit_share = 0.8
    x_mm = (fx / knit_share - 0.5) * col_w * knit_share
    rv = v_ * KNIT_ROWS
    fy = rv - np.floor(rv)
    h = np.zeros_like(u_)
    a = np.radians(30)
    for dy_row in (-1, 0, 1):
        y_mm = -(fy - 0.5 + dy_row) * row_h  # up the body (v of the picture runs down the body)
        for s in (-1, 1):
            # one leg of the V: it rises from the middle of the column outwards; the legs of the next stitch overlap it
            cx = s * 1.25
            dx, dy = x_mm - cx, y_mm
            along = dx * s * np.sin(a) + dy * np.cos(a)
            across = dx * np.cos(a) - dy * s * np.sin(a)
            lobe = 1 - (along / 4.3) ** 2 - (across / 1.55) ** 2
            leg = np.sqrt(np.clip(lobe, 0, 1))
            ply = 1 + 0.10 * np.cos(2 * np.pi * (along * 0.55 + across * 1.2 * s) / 1.4)  # the twist of the yarn
            h = np.maximum(h, leg * ply)
    in_knit = fx < knit_share
    purl = 0.12 + 0.08 * (0.5 + 0.5 * np.cos(2 * np.pi * rv * 2))
    h = np.where(in_knit, np.maximum(h, 0.05), purl)
    h = _roll_blur(h, 2) + rng.normal(0, 0.025, h.shape)
    h = _roll_blur(h, 1)
    px_mm = KNIT_TILE_M * 1000 / size
    depth_mm = 1.1
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * px_mm) * depth_mm
    gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / (2 * px_mm) * depth_mm
    n = np.dstack([-gx, gy, np.ones_like(h)])  # green: +v of the UVs points down the picture, so the sign is flipped
    n /= np.linalg.norm(n, axis=2)[:, :, None]
    normal = ((n * 0.5 + 0.5) * 255).round().astype(np.uint8)
    hn = (h - h.min()) / (h.max() - h.min())
    shade = 0.74 + 0.26 * hn
    fibre = 1 + rng.normal(0, 0.035, h.shape)
    fibre = _roll_blur(fibre, 1)
    shade = shade / (shade * fibre).mean()  # the picture's mean stays the garment's colour
    base = np.clip(np.asarray(colour)[None, None, :] * (shade * fibre)[:, :, None] * 1.06, 0, 255).astype(np.uint8)
    return base, normal


def _tangent_frames(pos, faces):
    """Per triangle: unit normal, area and the gradients of the three corner hat functions (grad f = sum f_i * g_i)."""
    p0, p1, p2 = pos[faces[:, 0]], pos[faces[:, 1]], pos[faces[:, 2]]
    cr = np.cross(p1 - p0, p2 - p0)
    area2 = np.maximum(np.linalg.norm(cr, axis=1), 1e-12)
    n = cr / area2[:, None]
    g = np.stack([np.cross(n, p2 - p1), np.cross(n, p0 - p2), np.cross(n, p1 - p0)], 1) / area2[:, None, None]
    return n, area2 / 2, g


def _fit_field(nv, faces, g, area, target, shift, period, anchor, keep=1e-4):
    """Least squares: the per-vertex function whose gradient in each triangle is closest to `target` (area weighted). A corner's
    value is the vertex value + shift * period (the wrap-around of a tube). `anchor` holds the value weakly in place (fixes the
    free constant; the weight is tiny, so it bends nothing)."""
    from scipy.sparse.linalg import spsolve
    w = np.sqrt(area)
    rows, cols, vals, rhs = [], [], [], []
    nt = len(faces)
    for axis in range(3):  # x, y and z component of the gradient (the target lies in the triangle's plane)
        r = np.arange(nt) + axis * nt
        for k in range(3):
            rows.append(r)
            cols.append(faces[:, k])
            vals.append(w * g[:, k, axis])
        rhs.append(w * (target[:, axis] - (g[:, :, axis] * shift).sum(1) * period))
    rows.append(np.arange(nv) + 3 * nt)
    cols.append(np.arange(nv))
    vals.append(np.full(nv, keep))
    rhs.append(keep * anchor)
    a = coo_matrix((np.concatenate(vals), (np.concatenate(rows), np.concatenate(cols))), shape=(3 * nt + nv, nv)).tocsr()
    return spsolve((a.T @ a).tocsc(), a.T @ np.concatenate(rhs))


def garment_uvs(pos, faces, body):
    """UVs in picture tiles for a knitted fabric. Three pieces, as a real top is sewn: the body (a tube with a seam on top of
    each shoulder) and the two sleeves (tubes, seam under the arm). In each piece the stitch rows follow a direction field
    (body: down the front and back, over the shoulder towards the front or the back; sleeves: along the arm to the cuff) and
    the columns run across it; the UVs are the least-squares fit to that field, so the stitches keep their size and stay
    straight where the field allows and any stretch is spread out evenly instead of swirling. Returns (vertex index per new
    vertex, uv per new vertex, new faces)."""
    # torso axis depth per height, from the garment itself
    ys = np.arange(0.9, 1.7, 0.02)
    zc = []
    for y in ys:
        m = (np.abs(pos[:, 1] - y) < 0.012) & (np.abs(pos[:, 0]) < 0.12)
        zc.append((pos[m, 2].max() + pos[m, 2].min()) / 2 if m.sum() > 5 else np.nan)
    zc = np.array(zc)
    ok = ~np.isnan(zc)
    zc = np.interp(ys, ys[ok], zc[ok])
    # arm axis per |x|, from the body
    xs = np.arange(0.20, WRIST_X, 0.02)
    ay, az = [], []
    bp = body.pos
    for x in xs:
        m = (np.abs(np.abs(bp[:, 0]) - x) < 0.012) & (bp[:, 1] > 1.38) & (bp[:, 1] < 1.68)
        ay.append((bp[m, 1].max() + bp[m, 1].min()) / 2)
        az.append((bp[m, 2].max() + bp[m, 2].min()) / 2)
    ay, az = smooth(ay, 2), smooth(az, 2)
    # the armpit: lowest point of the body under the shoulder joint
    m = (np.abs(np.abs(bp[:, 0]) - ARMPIT_X) < 0.01) & (bp[:, 1] > 1.2)
    armpit_y = float(bp[m, 1].min())

    # a whole number of stitch columns round the body, from the median perimeter under the arms
    perims = []
    for y in np.arange(1.0, armpit_y - 0.04, 0.02):
        m = np.abs(pos[:, 1] - y) < 0.006
        sl = pos[m]
        if len(sl) > 20:
            ang = np.arctan2(sl[:, 0], sl[:, 2] - np.interp(y, ys, zc))
            o = sl[np.argsort(ang)]
            perims.append(np.linalg.norm(np.diff(np.vstack([o, o[:1]])[:, [0, 2]], axis=0), axis=1).sum())
    columns = round(float(np.median(perims)) / KNIT_TILE_M)
    arm_cols = round(2 * np.pi * 0.045 / KNIT_TILE_M)

    n_t, area, grads = _tangent_frames(pos, faces)
    cent = pos[faces].mean(1)
    sleeve = np.abs(cent[:, 0]) > SLEEVE_SPLIT_X
    side = np.sign(cent[:, 0])
    # front or back panel of the body, split along the top of the shoulders
    front = cent[:, 2] > np.interp(cent[:, 1], ys, zc)

    # the direction the rows run in (the +v direction: down the body, out along the arm), projected into each triangle
    d = np.zeros_like(cent)
    d[:, 1] = -1
    d[~sleeve, 2] += np.where(front[~sleeve], 0.35, -0.35)  # over the shoulder tops (flat), down towards the front or back
    ax = np.abs(cent[:, 0])
    dy = np.gradient(ay, xs)
    dz = np.gradient(az, xs)
    arm_dir = np.c_[side, np.interp(ax, xs, dy), np.interp(ax, xs, dz)]
    d[sleeve] = arm_dir[sleeve]
    d -= n_t * np.sum(d * n_t, 1)[:, None]
    d /= np.maximum(np.linalg.norm(d, axis=1), 1e-9)[:, None]
    across = np.cross(n_t, d)  # +u: round the body, the same way on every piece

    # vertex copies per piece: the body, each sleeve; on top of the shoulders the front and back panels are separate
    ntri = len(faces)
    piece = np.where(sleeve, np.where(side > 0, 1, 2), 0)
    vert_piece = defaultdict(set)
    for t in range(ntri):
        for v in faces[t]:
            vert_piece[int(v)].add((int(piece[t]), bool(front[t])))
    shoulder_seam = {v for v, ps in vert_piece.items()
                     if {(0, True), (0, False)} <= ps and pos[v, 1] > armpit_y + 0.03}
    keys, src = {}, []
    lf = np.zeros_like(faces)
    for t in range(ntri):
        for k in range(3):
            v = int(faces[t, k])
            key = (v, int(piece[t]), bool(front[t]) if (piece[t] == 0 and v in shoulder_seam) else None)
            if key not in keys:
                keys[key] = len(src)
                src.append(v)
            lf[t, k] = keys[key]
    src = np.array(src)
    lp = pos[src]

    # raw angle round each tube: decides the wrap-around (which corner of a triangle lies across the tube's seam)
    def raw_angle(p, is_sleeve):
        if is_sleeve:
            a_ = np.abs(p[:, 0])
            return np.arctan2(p[:, 2] - np.interp(a_, xs, az), p[:, 1] - np.interp(a_, xs, ay))
        return np.arctan2(p[:, 0], p[:, 2] - np.interp(p[:, 1], ys, zc))

    lpiece = np.zeros(len(src), np.int64)
    lpiece[lf.ravel()] = np.repeat(piece, 3)
    ang = np.where(lpiece > 0, raw_angle(lp, True), raw_angle(lp, False))
    da = ang[lf] - ang[lf[:, :1]]
    shift = np.where(da > np.pi, -1, np.where(da < -np.pi, 1, 0)).astype(np.float64)
    period = np.where(sleeve, arm_cols, columns).astype(np.float64)
    # round the sleeves the +u direction (normal x row direction) is the angle's opposite on the right arm, the same on the left
    turn = np.where(sleeve, -side, 1.0)
    vturn = np.where(lpiece > 0, np.where(lp[:, 0] > 0, -1.0, 1.0), 1.0)
    anchor_u = ang * np.where(lpiece > 0, arm_cols, columns) / (2 * np.pi) * vturn
    shift_u = shift * turn[:, None]
    u = _fit_field(len(src), lf, grads, area, across / KNIT_TILE_M, shift_u, period, anchor_u)
    v = _fit_field(len(src), lf, grads, area, d / KNIT_TILE_M, np.zeros_like(shift), 0.0, -lp[:, 1] / KNIT_TILE_M)
    uv_c = u[lf] + shift_u * period[:, None]
    v_c = v[lf]

    # the new vertices: one per (piece vertex, uv); corners of the same vertex with the same uv are shared
    keys2, out_v, out_uv, new_faces = {}, [], [], np.zeros_like(faces)
    for t in range(ntri):
        for k in range(3):
            key = (int(lf[t, k]), round(float(uv_c[t, k]), 4))
            idx = keys2.get(key)
            if idx is None:
                idx = keys2[key] = len(out_v)
                out_v.append(int(src[lf[t, k]]))
                out_uv.append((uv_c[t, k], v_c[t, k]))
            new_faces[t, k] = idx
    print(f'  knit: {columns} columns round the body, {arm_cols} round each sleeve, {len(shoulder_seam)} vertices on the shoulder seams')
    return np.array(out_v), np.array(out_uv, np.float32), new_faces


def hidden_body_triangles(gpos, gfaces, body, reach=0.04, margin=0.03):
    """The body triangles the garment covers everywhere (all three corners under it, away from its openings). The app does not
    draw them while the garment is worn: nothing of the body (or its underwear) can poke through the garment, in any pose.
    The arms are never hidden: looking into a sleeve must show the arm, not the sky through the other sleeve. Returns a bit mask (bit t of byte t // 8, lowest bit first) as base64, with the number of triangles."""
    from scipy.sparse.csgraph import dijkstra
    e = np.r_[gfaces[:, [0, 1]], gfaces[:, [1, 2]], gfaces[:, [2, 0]]]
    ln = np.linalg.norm(gpos[e[:, 0]] - gpos[e[:, 1]], axis=1)
    graph = coo_matrix((ln, (e[:, 0], e[:, 1])), shape=(len(gpos), len(gpos))).tocsr()
    room = np.full(len(gpos), np.inf)
    for edges, _ in boundary_components(gpos, gfaces):
        rim = sorted({u for edge in edges for u in edge})
        d = dijkstra(graph, directed=False, indices=rim, min_only=True)
        room = np.minimum(room, d - margin)
    d, ix = cKDTree(gpos).query(body.pos)
    # the arms stay drawn: looking along a sleeve would otherwise show the sky through the other sleeve
    covered_v = (d < reach) & (room[ix] > 0) & (np.abs(body.pos[:, 0]) < SLEEVE_SPLIT_X - 0.04)
    hide = covered_v[body.idx].all(1)
    print(f'  body triangles hidden under the garment: {int(hide.sum())} of {len(hide)}')
    return {'count': int(len(hide)), 'mask': base64.b64encode(np.packbits(hide, bitorder='little').tobytes()).decode('ascii')}


def write_glb(path, body_doc, body_bin, pos, nor, uv, faces, joints, weights, colour, name, hides):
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
        'TEXCOORD_0': add(uv.astype(np.float32), 'VEC2', 5126, 34962),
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
        # read by the app (three.js puts a mesh's extras in its userData): body triangles not drawn while this is worn
        'meshes': [{'name': name, 'primitives': [{'attributes': attrs, 'indices': idx, 'material': 0}], 'extras': {'hidesBodyTriangles': hides}}],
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
    ap.add_argument('--hem', type=float, default=None, help="height of the lower edge on the 1.9 m body, metres (default: the profile's)")
    ap.add_argument('--profile', default='female_top', choices=sorted(PROFILES), help='landmarks of the garment on its body')
    args = ap.parse_args()
    use_profile(args.profile)
    if args.hem is None:
        args.hem = HEM

    gdoc, gbin, _, gpos, _, gfaces = read_mesh(args.garment)
    bdoc, bbin, bprim, bpos, bnor, bidx = read_mesh(args.body)
    print(f'garment: {len(gfaces)} triangles; body: {len(bidx)} triangles')
    body = Body(bdoc, bbin, bprim, bpos, bnor, bidx)

    wpos = warp(gpos, bpos, args.hem)
    faces = outer_layer(gpos, gfaces, wpos, body)
    pos, faces = weld(wpos, faces)
    if len(faces) > args.tris * 1.05:
        pos, faces = fast_simplification.simplify(pos, faces, target_reduction=1 - args.tris / len(faces), agg=7)
    pos, faces = drop_small_parts(pos, faces)
    pos, faces = fill_holes(pos, faces)
    if LAYERS == 'rays':
        pos, faces = zip_slits(pos, faces)
    while len(faces) * 4 <= args.tris * 1.25:
        pos, faces = subdivide(pos, faces)
        print(f'  subdivided to {len(faces)} triangles')
    pos = fit_to_body(pos, faces, body, args.ease)
    pos, faces = clean_openings(pos, faces, body)
    if DRAPE:
        pos = drape(pos, faces, body)
        pos = relax_folds(pos, faces, body)
    print(f'  folded triangles after cleaning the openings: {int(flipped_faces(pos, faces, body).sum())}')
    nor = vertex_normals(pos, faces)
    joints, weights = skin_weights(pos, body)
    colour = mean_colour(gdoc, gbin)
    hides = hidden_body_triangles(pos, faces, body)
    src, uv, faces = garment_uvs(pos, faces, body)
    pos, nor, joints, weights = pos[src], nor[src], joints[src], weights[src]
    write_glb(args.out, bdoc, bbin, pos, nor, uv, faces, joints, weights, colour, args.id, hides)
    base, normal = knit_pictures(colour)
    stem = str(Path(args.out).with_suffix(''))
    Image.fromarray(base).save(stem + '_base.jpg', 'JPEG', quality=90, optimize=True)
    Image.fromarray(normal).save(stem + '_normal.jpg', 'JPEG', quality=94, optimize=True)

    d, ix = body.tree.query(pos)
    gap = np.sum((pos - body.pts[ix]) * body.nrm[ix], 1) * 1000
    print(f'{args.id}: {len(faces)} triangles, {len(pos)} vertices, bounds {pos.min(0).round(3)} .. {pos.max(0).round(3)}')
    print(f'  gap to the body (mm): mean {gap.mean():.1f}, 95% {np.percentile(gap, 95):.1f}, inside the body: {(gap < 0).sum()}; colour {colour.round(0)}; {Path(args.out).stat().st_size // 1024} KB')
    print(json.dumps({'id': args.id, 'triangles': int(len(faces)), 'colour': [int(c) for c in colour.round(0)]}))


if __name__ == '__main__':
    sys.exit(main())
