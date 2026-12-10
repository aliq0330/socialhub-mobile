#!/usr/bin/env python3
"""Turns a sculpted head (for example an AI-generated bust from an image-to-3D service) into one more shape morph target of
the avatar-creator base, so the base keeps its topology, skeleton, sliders, clothes, hair and expressions.

How it works:
  1. The scan is aligned to the base head: rough scale/translation from the neck (narrowest slice) and the top of the head,
     then a similarity ICP on the face (scale, rotation, translation).
  2. Every base head vertex is projected onto the scan along the scan's normal (point-to-plane, 4 nearest scan vertices).
     Only trusted projections are kept (normals agree, short distance, not inside the mouth); the rest of the head is filled
     by diffusion over the base mesh, and the result is lightly smoothed. Vertices that share a position (UV seams) move together.
  3. The displacement fades out over the neck, so the body below is unchanged.
  4. Eyeballs, teeth and tongue move rigidly with the skin around them (and so do the eye and jaw joints); brows and lashes
     follow the nearest skin vertices.
  5. The difference is appended to shapes.bin as `<morph>:plus` and listed in manifest.json as a unipolar morph.

Usage: python3 tools/avatar-creator/fit_face.py <male|female> <scan.glb> <morph id> [--dry-run] [--debug <dir>]
Options: --skin <variant> also bakes the scan's colours into a new skin picture (--base-skin, --size); --face-only uses only the
face of the scan (for a scan wearing a cap or wig).
Requires numpy and Pillow (scipy for --skin). Writes assets/avatar-creator/<sex>/shapes.bin, manifest.json and, with --skin,
textures/skin_<variant>.jpg. Re-running replaces the morph (its data is the last block of shapes.bin).

Used for the `realistic` face preset (2026-12-10):
  fit_face.py male   <Stoic Gaze ... .glb>               faceRealistic --skin realistic_male
  fit_face.py female <Neutral Portrait with Wig Cap .glb> faceRealistic --skin realistic_female --face-only
The two Meshy AI scans are not in the repository (17 MB and 13 MB); they are on branch `aliq0330-patch-1`, commit 5471718.
"""
import argparse
import io
import json
import os
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from glbio import Glb  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
POS_EPS = 2e-4  # same threshold as bake.py
JOINT_EPS = 1e-5
ROUNDS = 6         # non-rigid fitting rounds
STEP_LIMIT = 0.015  # metres: longest trusted projection per round
SMOOTH = 2          # light smoothing passes per round (removes scan noise, keeps features)


# ----------------------------------------------------------------------------------------------------------------- helpers

def nearest(q, pts, k=4, chunk=128):
    """Brute-force k nearest neighbours (indices, distances), float32."""
    q = q.astype(np.float32)
    pts = pts.astype(np.float32)
    idx = np.zeros((len(q), k), np.int64)
    dist = np.zeros((len(q), k), np.float32)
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


def vertex_normals(pos, tris):
    n = np.zeros_like(pos)
    f = np.cross(pos[tris[:, 1]] - pos[tris[:, 0]], pos[tris[:, 2]] - pos[tris[:, 0]])
    for c in range(3):
        np.add.at(n, tris[:, c], f)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


def edges_of(tris):
    e = np.concatenate([tris[:, [0, 1]], tris[:, [1, 2]], tris[:, [2, 0]]])
    e = np.sort(e, axis=1)
    e = np.unique(e, axis=0)
    return np.concatenate([e, e[:, ::-1]])  # both directions


def neighbour_mean(values, edges, count):
    acc = np.zeros_like(values)
    np.add.at(acc, edges[:, 0], values[edges[:, 1]])
    return acc / np.maximum(count, 1)[:, None]


def weld_groups(pos):
    """Index of a representative for each vertex: vertices at the same position (UV seams) share one."""
    key = np.round(pos / 1e-6).astype(np.int64)
    _, inv = np.unique(key, axis=0, return_inverse=True)
    return inv.reshape(-1)


def weld_average(values, groups):
    n = groups.max() + 1
    acc = np.zeros((n, values.shape[1]))
    cnt = np.zeros(n)
    np.add.at(acc, groups, values)
    np.add.at(cnt, groups, 1)
    return (acc / cnt[:, None])[groups]


def umeyama(src, dst, w):
    """Weighted similarity transform (s, R, t) with dst ~ s R src + t."""
    w = w / w.sum()
    ms = (src * w[:, None]).sum(0)
    md = (dst * w[:, None]).sum(0)
    a = src - ms
    b = dst - md
    cov = (b * w[:, None]).T @ a
    u, d, vt = np.linalg.svd(cov)
    sgn = np.eye(3)
    if np.linalg.det(u @ vt) < 0:
        sgn[2, 2] = -1
    r = u @ sgn @ vt
    var = (w * (a ** 2).sum(1)).sum()
    s = np.trace(np.diag(d) @ sgn) / var
    t = md - s * r @ ms
    return s, r, t


def neck_and_top(pos, lo, hi, step):
    """Height of the narrowest horizontal slice (the neck) between lo and hi, and the top of the head."""
    top = pos[:, 1].max()
    best, neck = 1e9, None
    y = hi
    while y > lo:
        m = (pos[:, 1] < y) & (pos[:, 1] >= y - step)
        if m.sum() > 20:
            width = np.ptp(pos[m, 0])
            if width < best:
                best, neck = width, y - step / 2
        y -= step
    return neck, top


def quat_to_mat(q):
    x, y, z, w = q
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                     [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                     [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])


def joint_world_positions(g):
    nodes = g.doc['nodes']
    parent = {}
    for i, n in enumerate(nodes):
        for c in n.get('children', []):
            parent[c] = i
    cache = {}

    def world(i):
        if i in cache:
            return cache[i]
        n = nodes[i]
        m = np.eye(4)
        m[:3, :3] = quat_to_mat(n.get('rotation', [0, 0, 0, 1])) * np.array(n.get('scale', [1, 1, 1]))[None, :]
        m[:3, 3] = n.get('translation', [0, 0, 0])
        if i in parent:
            m = world(parent[i]) @ m
        cache[i] = m
        return m

    return {n.get('name'): world(i)[:3, 3] for i, n in enumerate(nodes) if n.get('name') and 'mesh' not in n}


# ------------------------------------------------------------------------------------------------------------------ loading

def load_base(path):
    g = Glb(path)
    parts = {}
    for node in g.doc['nodes']:
        if 'mesh' not in node:
            continue
        mesh = g.doc['meshes'][node['mesh']]
        prims = mesh['primitives']
        pos = g.accessor(prims[0]['attributes']['POSITION']).astype(np.float64)
        uv = g.accessor(prims[0]['attributes']['TEXCOORD_0']).astype(np.float64)
        tris = {}
        for p in prims:
            name = g.doc['materials'][p['material']]['name']
            tris[name] = g.accessor(p['indices']).reshape(-1, 3).astype(np.int64)
        parts[node['name']] = {'pos': pos, 'uv': uv, 'tris': tris}
    return g, parts


def load_scan(path):
    g = Glb(path)
    prim = g.doc['meshes'][0]['primitives'][0]
    pos = g.accessor(prim['attributes']['POSITION']).astype(np.float64)
    tris = g.accessor(prim['indices']).reshape(-1, 3).astype(np.int64)
    uv = g.accessor(prim['attributes']['TEXCOORD_0']).astype(np.float64)
    mat = g.doc['materials'][prim['material']]
    raw, _ = g.image_bytes(g.doc['textures'][mat['pbrMetallicRoughness']['baseColorTexture']['index']]['source'])
    color = np.asarray(Image.open(io.BytesIO(raw)).convert('RGB'), dtype=np.float32) / 255.0
    node = next(n for n in g.doc['nodes'] if 'mesh' in n)
    identity = [1.0, 0, 0, 0, 0, 1.0, 0, 0, 0, 0, 1.0, 0, 0, 0, 0, 1.0]
    if any(k in node for k in ('rotation', 'scale', 'translation')) or ('matrix' in node and node['matrix'] != identity):
        raise SystemExit('scan node has a transform; not supported')
    return pos, tris, vertex_normals(pos, tris), uv, color


# ---------------------------------------------------------------------------------------------------------------------- fit

def fit(sex, scan_path, debug=None, face_only=False):
    base_dir = os.path.join(ROOT, 'assets', 'avatar-creator', sex)
    g, parts = load_base(os.path.join(base_dir, 'base.glb'))
    joints = joint_world_positions(g)
    body = parts['body']
    bpos = body['pos']
    btris = np.concatenate(list(body['tris'].values()))
    bnrm = vertex_normals(bpos, btris)
    mouth_inside = np.zeros(len(bpos), bool)
    mouth_inside[np.unique(body['tris']['Mouth'])] = True

    spos, stris, snrm, suv, scolor = load_scan(scan_path)

    # 1. rough alignment: neck slice and head top
    head_j, top_j = joints['Head'], joints['HeadTop_End']
    b_neck, b_top = neck_and_top(bpos, head_j[1] - 0.15, head_j[1] + 0.05, 0.005)
    s_neck, s_top = neck_and_top(spos, spos[:, 1].min() + 0.15 * np.ptp(spos[:, 1]), spos[:, 1].max() - 0.2 * np.ptp(spos[:, 1]), 0.01)
    scale = (b_top - b_neck) / (s_top - s_neck)
    b_head = bpos[:, 1] > b_neck
    s_head = spos[:, 1] > s_neck
    # centre: x/z of the head above the neck, y of the top
    bc = np.array([np.median(bpos[b_head, 0]), b_top, np.median(bpos[b_head, 2])])
    sc = np.array([np.median(spos[s_head, 0]), s_top, np.median(spos[s_head, 2])])
    s_al = (spos - sc) * scale + bc
    n_al = snrm.copy()
    print(f'  rough: base neck {b_neck:.3f} top {b_top:.3f}; scan neck {s_neck:.3f} top {s_top:.3f}; scale {scale:.4f}')

    # 2. similarity ICP on the face and skull (base vertices above the neck, not inside the mouth or eye openings)
    eye_l, eye_r = joints['LeftEye'], joints['RightEye']
    near_eye = np.minimum(np.linalg.norm(bpos - eye_l, axis=1), np.linalg.norm(bpos - eye_r, axis=1)) < 0.018
    icp_ok = b_head & ~mouth_inside & ~near_eye & (bpos[:, 1] > b_neck + 0.03)
    if face_only:
        icp_ok &= (bpos[:, 1] < (eye_l[1] + eye_r[1]) / 2 + 0.04) & (bpos[:, 2] > head_j[2] + 0.005)
    icp_set = np.where(icp_ok)[0]
    s_sub = np.where(s_al[:, 1] > b_neck - 0.02)[0]
    rng = np.random.default_rng(7)
    if len(s_sub) > 60000:
        s_sub = rng.choice(s_sub, 60000, replace=False)
    for it in range(40):
        idx, dist = nearest(bpos[icp_set], s_al[s_sub], k=1)
        q = s_al[s_sub][idx[:, 0]]
        nq = n_al[s_sub][idx[:, 0]]
        ok = ((bnrm[icp_set] * nq).sum(1) > 0.5) & (dist[:, 0] < max(0.03, np.percentile(dist[:, 0], 80)))
        s, r, t = umeyama(q[ok], bpos[icp_set][ok], np.ones(ok.sum()))
        s_al = (s * (r @ s_al.T)).T + t
        n_al = (r @ n_al.T).T
        if it % 8 == 0 or it == 39:
            print(f'  icp {it}: scale {s:.4f} mean {dist[ok, 0].mean() * 1000:.2f} mm, kept {ok.mean() * 100:.0f}%')

    # 3-4. non-rigid fit in rounds: project every head vertex onto the scan along the scan's normal (point-to-plane, 4 nearest
    # scan vertices), keep trusted projections (normals agree, short step, not inside the mouth or the eye openings), fill the
    # rest by diffusion over the base mesh, smooth lightly and weld UV seams; the next round starts from the moved surface, so
    # features further away (nose tip, brow) are reached step by step.
    region = bpos[:, 1] > b_neck - 0.06
    ridx = np.where(region)[0]
    groups = weld_groups(bpos)
    edges = edges_of(btris)
    count = np.bincount(edges[:, 0], minlength=len(bpos)).astype(np.float64)
    dd = np.zeros_like(bpos)
    blocked = mouth_inside[ridx] | near_eye[ridx]
    if face_only:  # scan with a cap or wig: the scalp and the back of the head only follow the face (diffusion)
        scalp = (bpos[:, 1] > (eye_l[1] + eye_r[1]) / 2 + 0.04) | (bpos[:, 2] < head_j[2] + 0.005)
        blocked |= scalp[ridx]
    for rnd in range(ROUNDS):
        cur = bpos + dd
        cnrm = vertex_normals(cur, btris)
        idx, dist = nearest(cur[ridx], s_al, k=4)
        w = 1.0 / np.maximum(dist, 1e-5)
        w /= w.sum(1, keepdims=True)
        qn = (n_al[idx] * w[:, :, None]).sum(1)
        qn /= np.linalg.norm(qn, axis=1, keepdims=True)
        qp = (s_al[idx] * w[:, :, None]).sum(1)
        off = ((qp - cur[ridx]) * qn).sum(1)
        agree = (cnrm[ridx] * qn).sum(1)
        t_ok = (agree > 0.5) & (np.abs(off) < STEP_LIMIT) & ~blocked
        target = dd.copy()
        target[ridx] += np.clip(off, -STEP_LIMIT, STEP_LIMIT)[:, None] * qn
        fixed = np.zeros(len(bpos), bool)
        fixed[ridx[t_ok]] = True
        nd = np.where(fixed[:, None], target, dd)
        for _ in range(150):
            nd = np.where(fixed[:, None], target, neighbour_mean(nd, edges, count))
            nd = weld_average(nd, groups)
        for _ in range(SMOOTH):
            nd = 0.5 * nd + 0.5 * neighbour_mean(nd, edges, count)
            nd = weld_average(nd, groups)
        dd = nd
        print(f'  round {rnd}: trusted {int(fixed.sum())} of {len(ridx)}, |step| mean {np.abs(off[t_ok]).mean() * 1000:.2f} mm')

    # 5. fade over the neck
    y = bpos[:, 1]
    lo, hi = b_neck - 0.05, b_neck + 0.01
    fade = np.clip((y - lo) / (hi - lo), 0, 1)
    fade = fade * fade * (3 - 2 * fade)
    dd *= fade[:, None]
    dd = weld_average(dd, groups)
    print(f'  body: max move {np.linalg.norm(dd, axis=1).max() * 1000:.1f} mm, '
          f'mean (face) {np.linalg.norm(dd[ridx], axis=1).mean() * 1000:.1f} mm')

    new_bpos = bpos + dd
    out = {'body': dd}
    joint_moves = {}

    def skin_mean(center, radius):
        m = np.linalg.norm(bpos - center, axis=1) < radius
        return dd[m].mean(0)

    # 6. eyes (rigid per side), mouth (rigid), brows and lashes (follow the skin)
    epos = parts['eyes']['pos']
    de = np.zeros_like(epos)
    for name, c in (('LeftEye', eye_l), ('RightEye', eye_r)):
        side = np.sign(c[0]) == np.sign(epos[:, 0])
        mv = skin_mean(c, 0.025)
        de[side] = mv
        joint_moves[name] = mv
    out['eyes'] = de
    mpos = parts['mouth']['pos']
    mv = dd[mouth_inside].mean(0)
    out['mouth'] = np.tile(mv, (len(mpos), 1))
    joint_moves['Jaw'] = mv
    for p in ('brows', 'lashes'):
        ppos = parts[p]['pos']
        i, dist2 = nearest(ppos, bpos, k=4)
        ww = 1.0 / np.maximum(dist2, 1e-5)
        ww /= ww.sum(1, keepdims=True)
        out[p] = (dd[i] * ww[:, :, None]).sum(1)
    height = float(new_bpos[:, 1].max() - new_bpos[:, 1].min())
    dn = vertex_normals(new_bpos, btris) - bnrm

    if debug:
        os.makedirs(debug, exist_ok=True)
        np.save(os.path.join(debug, f'{sex}_body_delta.npy'), dd)
        np.save(os.path.join(debug, f'{sex}_scan_aligned.npy'), s_al)
    ctx = {'pos': new_bpos, 'uv': body['uv'], 'tris': body['tris']['Skin'], 'fade': fade, 'scan': s_al, 'scan_tris': stris,
           'scan_uv': suv, 'scan_color': scolor, 'neck': b_neck}
    return out, dn, {k: [round(float(x), 6) for x in v] for k, v in joint_moves.items() if np.abs(v).max() > JOINT_EPS}, height, ctx


# --------------------------------------------------------------------------------------------------------------- skin bake

def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def bilinear(img, uv):
    h, w = img.shape[:2]
    x = np.clip(uv[:, 0] * w - 0.5, 0, w - 1.001)
    y = np.clip(uv[:, 1] * h - 0.5, 0, h - 1.001)
    x0, y0 = np.floor(x).astype(np.int64), np.floor(y).astype(np.int64)
    fx, fy = (x - x0)[:, None], (y - y0)[:, None]
    return (img[y0, x0] * (1 - fx) * (1 - fy) + img[y0, x0 + 1] * fx * (1 - fy) +
            img[y0 + 1, x0] * (1 - fx) * fy + img[y0 + 1, x0 + 1] * fx * fy)


def rasterize(uv, tris, size):
    """Texels (row, col) covered by the triangles in UV space, with the triangle and barycentric coordinates of each."""
    rows, cols, tri_ids, bary = [], [], [], []
    for ti, t in enumerate(tris):
        p = uv[t] * size
        lo = np.floor(p.min(0)).astype(int)
        hi = np.ceil(p.max(0)).astype(int)
        xs, ys = np.meshgrid(np.arange(max(lo[0], 0), min(hi[0], size)), np.arange(max(lo[1], 0), min(hi[1], size)))
        if xs.size == 0:
            continue
        c = np.stack([xs.ravel() + 0.5, ys.ravel() + 0.5], 1)
        v0, v1 = p[1] - p[0], p[2] - p[0]
        den = v0[0] * v1[1] - v1[0] * v0[1]
        if abs(den) < 1e-12:
            continue
        d = c - p[0]
        b1 = (d[:, 0] * v1[1] - v1[0] * d[:, 1]) / den
        b2 = (v0[0] * d[:, 1] - d[:, 0] * v0[1]) / den
        b0 = 1 - b1 - b2
        inside = (b0 >= -1e-4) & (b1 >= -1e-4) & (b2 >= -1e-4)
        if not inside.any():
            continue
        rows.append(ys.ravel()[inside])
        cols.append(xs.ravel()[inside])
        tri_ids.append(np.full(inside.sum(), ti))
        bary.append(np.stack([b0[inside], b1[inside], b2[inside]], 1))
    return np.concatenate(rows), np.concatenate(cols), np.concatenate(tri_ids), np.concatenate(bary)


def bake_skin(sex, ctx, variant, base_skin, size, face_only, joints):
    """Projects the scan's colour picture onto the base skin picture (UV of the base) for the head, fading into the base skin
    over the neck; the scan's colours are scaled so their average matches the base skin on the face (no seam at the neck,
    skin tints keep working). With face_only, the scalp and the back of the head keep the base skin (scan caps, wigs)."""
    from scipy.spatial import cKDTree

    base_dir = os.path.join(ROOT, 'assets', 'avatar-creator', sex)
    tex_dir = os.path.join(base_dir, 'textures')
    base = np.asarray(Image.open(os.path.join(tex_dir, f'skin_{base_skin}.jpg')).convert('RGB').resize((size, size), Image.LANCZOS),
                      dtype=np.float32) / 255.0
    pos, uv, tris, fade = ctx['pos'], ctx['uv'], ctx['tris'], ctx['fade']
    keep = fade.copy()
    if face_only:
        eye_y = (joints['LeftEye'][1] + joints['RightEye'][1]) / 2
        head_z = joints['Head'][2]
        keep *= 1 - smoothstep(eye_y + 0.02, eye_y + 0.055, pos[:, 1])   # below the hairline, with a wide blend
        keep *= smoothstep(head_z - 0.01, head_z + 0.025, pos[:, 2])     # in front of the ears
    use = tris[keep[tris].max(1) > 0]
    rows, cols, tid, bary = rasterize(uv, use, size)
    tv = use[tid]
    tpos = (pos[tv] * bary[:, :, None]).sum(1)
    tw = (keep[tv] * bary).sum(1)

    # scan colour samples: 10 points per triangle (barycentric grid) near the head
    s, st, suv, scol = ctx['scan'], ctx['scan_tris'], ctx['scan_uv'], ctx['scan_color']
    st = st[s[st][:, :, 1].max(1) > ctx['neck'] - 0.08]
    grid = np.array([(i, j, 3 - i - j) for i in range(4) for j in range(4 - i)], np.float64) / 3.0
    spos = np.einsum('gk,tkd->tgd', grid, s[st]).reshape(-1, 3)
    suvs = np.einsum('gk,tkd->tgd', grid, suv[st]).reshape(-1, 2)
    cols_s = bilinear(scol, suvs)
    tree = cKDTree(spos)
    dist, idx = tree.query(tpos, k=4)
    w = 1.0 / np.maximum(dist, 1e-5)
    w /= w.sum(1, keepdims=True)
    col = (cols_s[idx] * w[:, :, None]).sum(1)
    conf = 1 - smoothstep(0.002, 0.006, dist[:, 0])
    weight = tw * conf

    core = weight > 0.9
    under = base[rows[core], cols[core]]
    gain = under.mean(0) / np.maximum(col[core].mean(0), 1e-4)
    col = np.clip(col * gain, 0, 1)
    print(f'  skin: {len(rows)} texels, colour gain {np.round(gain, 3).tolist()}, '
          f'far (> 6 mm) {(conf == 0).mean() * 100:.1f}%')

    layer = np.zeros_like(base)
    wmap = np.zeros(base.shape[:2], np.float32)
    layer[rows, cols] = col
    wmap[rows, cols] = weight
    covered = np.zeros(base.shape[:2], bool)
    covered[rows, cols] = True
    for _ in range(3):  # pad the edges of the UV island so filtering does not show the old skin at the seams
        grow = np.zeros_like(covered)
        acc = np.zeros_like(layer)
        accw = np.zeros_like(wmap)
        cnt = np.zeros_like(wmap)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            sc = np.roll(np.roll(covered, dy, 0), dx, 1)
            acc += np.roll(np.roll(layer, dy, 0), dx, 1) * sc[:, :, None]
            accw += np.roll(np.roll(wmap, dy, 0), dx, 1) * sc
            cnt += sc
        grow = ~covered & (cnt > 0)
        layer[grow] = acc[grow] / cnt[grow][:, None]
        wmap[grow] = accw[grow] / cnt[grow]
        covered |= grow
    out = base * (1 - wmap[:, :, None]) + layer * wmap[:, :, None]
    name = f'skin_{variant}.jpg'
    Image.fromarray(np.round(out * 255).astype(np.uint8)).save(os.path.join(tex_dir, name), quality=90, optimize=True)
    mpath = os.path.join(base_dir, 'manifest.json')
    manifest = json.load(open(mpath))
    manifest['variants']['skins'][variant] = name
    with open(mpath, 'w') as fh:
        json.dump(manifest, fh, separators=(',', ':'))
    print(f'  wrote textures/{name} ({os.path.getsize(os.path.join(tex_dir, name)) // 1024} KB, {size}x{size})')


# -------------------------------------------------------------------------------------------------------------------- write

def write(sex, morph_id, deltas, dn, joint_moves, height):
    base_dir = os.path.join(ROOT, 'assets', 'avatar-creator', sex)
    mpath = os.path.join(base_dir, 'manifest.json')
    spath = os.path.join(base_dir, 'shapes.bin')
    manifest = json.load(open(mpath))
    data = bytearray(open(spath, 'rb').read())
    target = f'{morph_id}:plus'
    if any(e['target'] == target for e in manifest['shapes']['entries']):
        # re-run: drop the old entries; their bytes stay in the file only if they are not at the end
        old = [e for e in manifest['shapes']['entries'] if e['target'] == target]
        start = min(e['indexOffset'] for e in old)
        if all(e['indexOffset'] >= start for e in manifest['shapes']['entries'] if e['target'] == target) and \
                all(e['indexOffset'] < start for e in manifest['shapes']['entries'] if e['target'] != target):
            del data[start:]
        manifest['shapes']['entries'] = [e for e in manifest['shapes']['entries'] if e['target'] != target]
    counts = {}
    for part, dp in deltas.items():
        dpn = dn if part == 'body' else np.zeros_like(dp)
        moved = np.where(np.linalg.norm(dp, axis=1) > POS_EPS)[0]
        if len(moved) == 0:
            continue
        pscale = float(np.abs(dp[moved]).max()) / 32767.0
        nmax = float(np.abs(dpn[moved]).max())
        nscale = nmax / 32767.0 if nmax > 0 else 0.0

        def align():
            data.extend(b'\0' * ((4 - len(data) % 4) % 4))
        align()
        ioff = len(data)
        data.extend(moved.astype(np.uint16).tobytes())
        align()
        poff = len(data)
        data.extend(np.round(dp[moved] / pscale).astype(np.int16).tobytes())
        align()
        noff = len(data)
        if nscale > 0:
            data.extend(np.round(dpn[moved] / nscale).astype(np.int16).tobytes())
        manifest['shapes']['entries'].append({'target': target, 'part': part, 'count': int(len(moved)), 'indexOffset': ioff,
                                              'positionOffset': poff, 'positionScale': pscale,
                                              'normalOffset': noff if nscale > 0 else -1, 'normalScale': nscale})
        counts[part] = int(len(moved))
    manifest['morphs'][morph_id] = {'kind': 'unipolar', 'targets': {'plus': {'vertices': counts, 'joints': joint_moves,
                                                                             'height': round(height, 4), 'unmatched': 0}}}
    open(spath, 'wb').write(bytes(data))
    with open(mpath, 'w') as fh:
        json.dump(manifest, fh, separators=(',', ':'))
    print(f'  wrote {target}: {counts}, joints {list(joint_moves)}, shapes.bin {len(data)} bytes')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('sex', choices=['male', 'female'])
    ap.add_argument('scan')
    ap.add_argument('morph')
    ap.add_argument('--dry-run', action='store_true')
    ap.add_argument('--debug')
    ap.add_argument('--skin', help='also bake the scan colours into a new skin picture with this variant id')
    ap.add_argument('--base-skin', help='skin variant the new picture starts from (default: the first one)')
    ap.add_argument('--size', type=int, default=2048)
    ap.add_argument('--face-only', action='store_true', help='use only the face of the scan (cap or wig on it): the scalp and the back of the head keep the base shape and skin')
    a = ap.parse_args()
    deltas, dn, joint_moves, height, ctx = fit(a.sex, a.scan, a.debug, a.face_only)
    if a.dry_run:
        return
    write(a.sex, a.morph, deltas, dn, joint_moves, height)
    if a.skin:
        manifest = json.load(open(os.path.join(ROOT, 'assets', 'avatar-creator', a.sex, 'manifest.json')))
        base_skin = a.base_skin or next(iter(manifest['variants']['skins']))
        g, _ = load_base(os.path.join(ROOT, 'assets', 'avatar-creator', a.sex, 'base.glb'))
        bake_skin(a.sex, ctx, a.skin, base_skin, a.size, a.face_only, joint_world_positions(g))


if __name__ == '__main__':
    main()
