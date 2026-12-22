#!/usr/bin/env python3
"""Sculpts the ENKAZ monster from signed distance fields and writes assets/monster.bin.

Nothing here comes from outside: the body is described below in code, turned into a surface with marching cubes, reduced, given bone
weights, ambient occlusion and a "heat" value (how strongly the cracks glow there), and sprinkled with the places where eaten rubble sits.

    python3 enkaz/tools/sculpt_monster.py [--res 0.05] [--tris 30000]        needs numpy, scipy, scikit-image, fast-simplification
"""
import argparse, json, os, struct
import numpy as np
from scipy.ndimage import map_coordinates, zoom, gaussian_filter
from scipy.spatial import cKDTree
from skimage.measure import marching_cubes
import fast_simplification

ap = argparse.ArgumentParser()
ap.add_argument('--res', type=float, default=0.05)
ap.add_argument('--tris', type=int, default=30000)
ap.add_argument('--out', default=os.path.join(os.path.dirname(__file__), '..', 'assets', 'monster.bin'))
A = ap.parse_args()
RNG = np.random.default_rng(7)

# ---- skeleton (metres of a 10 m tall monster; +x is its left, +z is forward) ------------------------------------------------------------
BONES = [  # name, parent, head, tail, weight radius
    ('pelvis', None, (0, 4.3, -0.1), (0, 5.2, -0.1), 1.15),
    ('spine', 'pelvis', (0, 5.2, -0.1), (0, 6.5, -0.05), 1.2),
    ('chest', 'spine', (0, 6.5, -0.05), (0, 8.1, 0.25), 1.75),
    ('neck', 'chest', (0, 8.1, 0.45), (0, 8.75, 1.15), 0.75),
    ('head', 'neck', (0, 8.75, 1.15), (0, 9.05, 2.9), 0.75),
    ('jaw', 'head', (0, 8.55, 1.3), (0, 8.0, 2.75), 0.42),
]
for s, x in (('L', 1), ('R', -1)):
    BONES += [
        ('arm' + s, 'chest', (2.15 * x, 7.75, 0.0), (3.35 * x, 5.45, -0.15), 0.85),
        ('fore' + s, 'arm' + s, (3.35 * x, 5.45, -0.15), (4.0 * x, 2.95, 0.55), 0.8),
        ('hand' + s, 'fore' + s, (4.0 * x, 2.95, 0.55), (4.15 * x, 1.5, 0.95), 0.75),
        ('thigh' + s, 'pelvis', (1.1 * x, 4.25, -0.1), (1.5 * x, 2.35, 0.45), 0.9),
        ('shin' + s, 'thigh' + s, (1.5 * x, 2.35, 0.45), (1.6 * x, 0.6, -0.2), 0.62),
        ('foot' + s, 'shin' + s, (1.6 * x, 0.6, -0.2), (1.7 * x, 0.15, 1.2), 0.55),
        ('rib' + s, 'chest', (0.95 * x, 7.0, 0.9), (0.15 * x, 7.0, 1.75), 0.3),
    ]
tail = [(0, 4.2, -0.9), (0, 3.6, -2.3), (0, 2.95, -3.75), (0, 2.45, -5.2), (0, 2.15, -6.7)]
for i in range(4):
    BONES.append((f'tail{i+1}', 'pelvis' if i == 0 else f'tail{i}', tail[i], tail[i + 1], 0.75 - 0.13 * i))
IDX = {b[0]: i for i, b in enumerate(BONES)}

# ---- distance helpers -------------------------------------------------------------------------------------------------------------------
def v(*a): return np.array(a, np.float32)
def length(p): return np.sqrt((p * p).sum(-1))
def capsule(p, a, b, ra, rb=None):
    rb = ra if rb is None else rb
    a, b = v(*a), v(*b); ab = b - a
    t = np.clip(((p - a) @ ab) / (ab @ ab), 0, 1)
    return length(p - a - t[..., None] * ab) - (ra + (rb - ra) * t)
def ellipsoid(p, c, r):
    r = v(*r); q = (p - v(*c)); k0 = length(q / r); k1 = length(q / (r * r))
    return k0 * (k0 - 1) / np.maximum(k1, 1e-4)
def rot(ax, deg):
    a = np.radians(deg); c, s = np.cos(a), np.sin(a)
    return {'x': np.array([[1, 0, 0], [0, c, -s], [0, s, c]]), 'y': np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]]),
            'z': np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])}[ax].astype(np.float32)
def box(p, c, h, R=None, r=0.04):
    q = p - v(*c)
    if R is not None: q = q @ R
    q = np.abs(q) - v(*h) + r
    return length(np.maximum(q, 0)) + np.minimum(q.max(-1), 0) - r
def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h)
def smax(a, b, k): return -smin(-a, -b, k)
def field(shape, cells, seed):
    r = np.random.default_rng(seed); g = r.standard_normal((cells,) * 3).astype(np.float32)
    return g
def noise(p, scale, seed):
    g = np.pad(np.random.default_rng(seed).standard_normal((24,) * 3).astype(np.float32), 3, mode='wrap')
    q = (p * scale) % 24 + 3
    return map_coordinates(g, [q[..., 0], q[..., 1], q[..., 2]], order=1, mode='wrap')
def fbm(p, s, seed, o=3): return sum(noise(p, s * 2 ** i, seed + i) * 0.5 ** i for i in range(o))
def worley(p, scale, seed):
    """F2 - F1 of jittered cells: 0 on the crack between two plates."""
    r = np.random.default_rng(seed); n = 16; jit = r.random((n, n, n, 3)).astype(np.float32)
    lo = np.floor(p.min(axis=tuple(range(p.ndim - 1))) * scale).astype(int) - 1; hi = np.ceil(p.max(axis=tuple(range(p.ndim - 1))) * scale).astype(int) + 2
    ii = np.stack(np.meshgrid(*[np.arange(lo[i], hi[i]) for i in range(3)], indexing='ij'), -1).reshape(-1, 3)
    pts = (ii + jit[ii[:, 0] % n, ii[:, 1] % n, ii[:, 2] % n]) / scale
    d, i = cKDTree(pts).query(p.reshape(-1, 3), k=2, workers=-1)
    return ((d[:, 1] - d[:, 0]) * scale).reshape(p.shape[:-1]).astype(np.float32), i[:, 0].reshape(p.shape[:-1])

# ---- the body (half of it, mirrored through |x|) ----------------------------------------------------------------------------------------
def body(p0):
    p = p0.copy(); p[..., 0] = np.abs(p[..., 0])
    # torso: a wide barrel that falls to a thin waist
    d = ellipsoid(p, (0, 7.15, 0.0), (1.75, 1.35, 1.22))
    d = smin(d, ellipsoid(p, (1.25, 7.75, -0.15), (1.15, 0.95, 1.0)), 0.45)          # shoulder mass
    d = smin(d, ellipsoid(p, (0.75, 7.55, 0.78), (0.78, 0.62, 0.5)), 0.25)           # breast plates
    d = smin(d, ellipsoid(p, (0.55, 8.2, -0.65), (0.85, 0.75, 0.8)), 0.4)            # hump
    d = smin(d, capsule(p, (0, 4.4, -0.1), (0, 6.3, -0.1), 0.82, 0.98), 0.5)         # waist
    for i in range(4):                                                                # belly bands
        y = 5.05 + i * 0.42
        d = smin(d, capsule(p, (0.0, y, 0.62 + 0.03 * i), (0.52, y + 0.1, 0.42), 0.2), 0.1)
    d = smin(d, ellipsoid(p, (0.7, 4.3, -0.1), (0.85, 0.7, 0.8)), 0.35)              # hips
    # arms: enormous forearms
    d = smin(d, ellipsoid(p, (2.25, 7.7, -0.02), (0.92, 0.88, 0.9)), 0.35)
    d = smin(d, capsule(p, (2.35, 7.4, -0.05), (3.3, 5.55, -0.15), 0.66, 0.5), 0.3)
    d = smin(d, ellipsoid(p, (2.72, 6.65, 0.22), (0.5, 0.8, 0.46)), 0.2)
    d = smin(d, capsule(p, (3.35, 5.45, -0.15), (3.95, 3.2, 0.5), 0.62, 0.62), 0.22)
    d = smin(d, ellipsoid(p, (3.6, 4.55, 0.1), (0.82, 1.15, 0.8)), 0.3)
    d = smin(d, capsule(p, (3.35, 5.5, -0.5), (3.3, 5.7, -1.35), 0.3, 0.05), 0.16)   # elbow spur
    # hands
    d = smin(d, ellipsoid(p, (4.05, 2.55, 0.65), (0.62, 0.62, 0.55)), 0.2)
    for i, (dx, dz, l) in enumerate([(-0.4, 0.42, 1.0), (-0.02, 0.62, 1.15), (0.38, 0.5, 1.05)]):
        a = (4.05 + dx, 2.3, 0.65 + dz * 0.7); b = (4.08 + dx * 1.35, 1.75, 0.95 + dz); c = (4.05 + dx * 1.3, 1.75 - l * 0.55, 0.85 + dz * 0.9)
        d = smin(d, capsule(p, a, b, 0.27, 0.22), 0.1); d = smin(d, capsule(p, b, c, 0.22, 0.05), 0.06)
    d = smin(d, capsule(p, (3.6, 2.5, 0.75), (3.25, 1.9, 1.15), 0.24, 0.2), 0.12); d = smin(d, capsule(p, (3.25, 1.9, 1.15), (3.2, 1.3, 1.25), 0.2, 0.05), 0.06)
    # legs
    d = smin(d, capsule(p, (1.15, 4.1, -0.05), (1.5, 2.45, 0.42), 0.88, 0.56), 0.35)
    d = smin(d, ellipsoid(p, (1.5, 2.4, 0.62), (0.52, 0.55, 0.42)), 0.15)            # knee
    d = smin(d, capsule(p, (1.5, 2.3, 0.35), (1.6, 0.75, -0.15), 0.5, 0.4), 0.2)
    d = smin(d, ellipsoid(p, (1.6, 1.65, -0.12), (0.5, 0.75, 0.5)), 0.2)
    d = smin(d, box(p, (1.65, 0.33, 0.15), (0.6, 0.33, 0.75), None, 0.25), 0.2)
    for dx in (-0.38, 0.02, 0.42):
        d = smin(d, capsule(p, (1.65 + dx, 0.32, 0.7), (1.68 + dx * 1.25, 0.12, 1.45), 0.26, 0.09), 0.08)
    # tail
    for i in range(4):
        d = smin(d, capsule(p, tail[i], tail[i + 1], 0.7 - 0.16 * i, 0.54 - 0.15 * i), 0.3)
    # plates: every large surface is cracked into slabs of stone
    w1, id1 = worley(p, 1.05, 3); w2, id2 = worley(p, 2.6, 5)
    lift = (np.random.default_rng(9).random(int(id1.max()) + 1).astype(np.float32))[id1]
    lift2 = (np.random.default_rng(19).random(int(id2.max()) + 1).astype(np.float32))[id2]
    d = d - 0.13 * lift * np.clip(w1 * 5, 0, 1) - 0.05 * lift2 * np.clip(w2 * 4, 0, 1)
    d = d + 0.14 * np.clip(1 - w1 * 9, 0, 1) + 0.05 * np.clip(1 - w2 * 7, 0, 1)
    d = d + 0.035 * fbm(p, 1.6, 31)
    # spine: a row of broken slabs
    for i in range(7):
        t = i / 6; c = (0, 8.95 - 3.9 * t ** 1.15, -1.2 - 0.1 * np.sin(t * 3) + 0.35 * t)
        h = (0.13, 0.55 * (1 - 0.55 * t) + 0.12, 0.42 * (1 - 0.4 * t))
        d = np.minimum(d, box(p, c, h, rot('x', 38 + 12 * t), 0.05) + 0.03 * fbm(p, 3, 77))
    for i in range(3):
        c = (0.95 + 0.32 * i, 8.85 - 0.3 * i, -0.75 + 0.08 * i)
        d = np.minimum(d, box(p, c, (0.13, 0.5 - 0.09 * i, 0.3), rot('z', -22 - 14 * i) @ rot('x', 24), 0.05) + 0.03 * fbm(p, 3, 78))
    # the heart's chamber, opened towards the front
    cave = ellipsoid(p, (0, 7.02, 1.0), (0.98, 0.95, 1.05)) + 0.05 * fbm(p, 2.2, 90)
    d = smax(d, -cave, 0.12)
    return d

def head(p0):
    p = p0.copy(); p[..., 0] = np.abs(p[..., 0])
    d = ellipsoid(p, (0, 8.95, 1.45), (0.78, 0.6, 0.85))
    d = smin(d, capsule(p, (0, 8.1, 0.3), (0, 8.85, 1.2), 0.8, 0.6), 0.3)            # neck
    d = smin(d, box(p, (0, 9.0, 2.25), (0.46, 0.27, 0.72), rot('x', 7), 0.16), 0.22)  # muzzle
    d = smin(d, capsule(p, (0.36, 9.33, 2.35), (0.66, 9.42, 1.45), 0.15, 0.26), 0.08) # brow
    d = smin(d, capsule(p, (0.62, 8.78, 1.35), (0.5, 8.72, 2.35), 0.24, 0.14), 0.1)   # cheek
    # crest of slabs that sweeps back like a crown
    for (x, y, z, h, a, b) in [(0.0, 9.75, 1.25, 0.5, -34, 0), (0.36, 9.7, 1.1, 0.62, -44, -20), (0.7, 9.45, 0.95, 0.55, -56, -42), (0.88, 9.05, 0.95, 0.42, -70, -66)]:
        d = np.minimum(d, box(p, (x, y, z), (0.1, h, 0.21), rot('z', b) @ rot('x', a), 0.04) + 0.025 * fbm(p, 3.4, 55))
    w, _ = worley(p, 2.8, 15)
    d = d + 0.05 * np.clip(1 - w * 7, 0, 1) - 0.035 * np.clip(w * 3, 0, 1) + 0.02 * fbm(p, 3, 41)
    d = smax(d, -ellipsoid(p, (0.47, 9.12, 2.12), (0.2, 0.115, 0.3)), 0.04)          # eye sockets
    d = smax(d, -box(p, (0, 8.5, 2.35), (0.36, 0.22, 0.95), rot('x', 10), 0.1), 0.05) # mouth roof
    for i in range(6):                                                                # upper teeth
        t = i / 5; x = 0.4 - 0.1 * t ** 3 * 2; z = 1.75 + 1.12 * t
        d = np.minimum(d, capsule(p, (x, 8.76 - 0.03 * t, z), (x * 0.95, 8.42 - 0.12 * (i % 2 == 0) - 0.08 * (i == 4), z + 0.05), 0.085, 0.012))
    d = np.minimum(d, capsule(p, (0.14, 8.78, 2.95), (0.12, 8.42, 3.02), 0.085, 0.012))
    return d

def jaw(p0):
    p = p0.copy(); p[..., 0] = np.abs(p[..., 0])
    d = capsule(p, (0.55, 8.6, 1.3), (0.42, 8.18, 2.0), 0.23, 0.18)
    d = smin(d, capsule(p, (0.42, 8.18, 2.0), (0.14, 8.1, 2.85), 0.18, 0.17), 0.1)
    d = smin(d, box(p, (0, 8.08, 2.1), (0.34, 0.07, 0.75), rot('x', 5), 0.06), 0.12)
    d = smin(d, capsule(p, (0.2, 8.0, 2.8), (0.24, 7.62, 2.98), 0.14, 0.03), 0.08)
    w, _ = worley(p, 3.0, 25); d = d + 0.04 * np.clip(1 - w * 7, 0, 1) + 0.015 * fbm(p, 4, 43)
    for i in range(5):
        t = i / 4; x = 0.38 - 0.16 * t ** 2; z = 1.85 + 0.98 * t
        d = np.minimum(d, capsule(p, (x, 8.2, z), (x * 0.98, 8.5 + 0.1 * (i % 2), z + 0.03), 0.075, 0.012))
    return d

def rib(p0, i, side):
    p = p0.copy(); p[..., 0] = p[..., 0] * side
    y = 7.75 - 0.44 * i; bow = 0.12 * np.sin(i * 1.3)
    a, b, c = (1.12, y + 0.05, 0.72), (0.86 + bow, y, 1.42), (0.07, y - 0.14, 1.72 - 0.05 * i)
    d = capsule(p, a, b, 0.24, 0.2); d = smin(d, capsule(p, b, c, 0.2, 0.09), 0.1)
    return d + 0.05 * fbm(p, 3, 60 + i) * 0.6

# ---- surface ---------------------------------------------------------------------------------------------------------------------------
def surface(f, lo, hi, res, tris):
    ax = [np.arange(lo[i], hi[i] + res, res, dtype=np.float32) for i in range(3)]
    g = np.empty([len(a) for a in ax], np.float32); step = 24
    for i in range(0, len(ax[0]), step):
        P = np.stack(np.meshgrid(ax[0][i:i + step], ax[1], ax[2], indexing='ij'), -1).astype(np.float32); g[i:i + step] = f(P)
    vtx, face, _, _ = marching_cubes(g, 0.0, spacing=(res,) * 3)
    face = face[:, ::-1]
    n0 = len(face)
    if tris < n0: vtx, face = fast_simplification.simplify(vtx.astype(np.float32), face.astype(np.int32), 1 - tris / n0, agg=5)
    # normals and hollows are read from the field itself: smoother than from the triangles
    q = vtx / res; gs = gaussian_filter(g, 0.7)
    grad = np.stack([map_coordinates(np.gradient(gs, res, axis=k), q.T, order=1) for k in range(3)], -1)
    nrm = grad / np.maximum(np.linalg.norm(grad, axis=1, keepdims=True), 1e-6)
    ao = np.zeros(len(vtx))
    for h in (0.12, 0.3, 0.6, 1.0):
        ao += np.clip(map_coordinates(g, ((vtx + nrm * h) / res).T, order=1, mode='nearest') / h, 0, 1)
    vtx = vtx + v(*lo)
    # turn the faces outwards
    fn = np.cross(vtx[face[:, 1]] - vtx[face[:, 0]], vtx[face[:, 2]] - vtx[face[:, 0]])
    if (fn * nrm[face[:, 0]]).sum() < 0: face = face[:, ::-1]
    print(f'  {n0} -> {len(face)} triangles'); return vtx.astype(np.float32), nrm.astype(np.float32), (ao / 4).astype(np.float32), face.astype(np.int32)

def seg(p, a, b):
    a, b = np.array(a, float), np.array(b, float); ab = b - a
    t = np.clip(((p - a) @ ab) / (ab @ ab), 0, 1); return np.linalg.norm(p - a - t[:, None] * ab, axis=1)
def weights(p, allowed):
    D = np.full((len(p), len(BONES)), 99.0)
    for n in allowed:
        i = IDX[n]; b = BONES[i]; D[:, i] = seg(p, b[2], b[3]) / b[4]
        if n[-1] == 'L': D[:, i] += np.where(p[:, 0] < -0.1, 50, 0)
        if n[-1] == 'R': D[:, i] += np.where(p[:, 0] > 0.1, 50, 0)
    m = D.min(1, keepdims=True); W = np.exp(-5.5 * (D - m)); order = np.argsort(-W, 1)[:, :4]
    w = np.take_along_axis(W, order, 1); w /= w.sum(1, keepdims=True); return order.astype(np.uint8), w.astype(np.float32)

r = A.res; parts = []
print('body'); V, N, O, F = surface(body, (-5.3, -0.15, -7.2), (5.3, 9.9, 2.4), r, int(A.tris * 0.66))
al = [b[0] for b in BONES if b[0] not in ('head', 'jaw', 'ribL', 'ribR')]; parts.append((V, N, O, F, *weights(V, al)))
print('head'); V, N, O, F = surface(head, (-1.6, 7.3, -0.6), (1.6, 10.7, 3.4), r * 0.62, int(A.tris * 0.2)); parts.append((V, N, O, F, *weights(V, ['neck', 'head'])))
print('jaw'); V, N, O, F = surface(jaw, (-1.0, 7.4, 0.8), (1.0, 9.1, 3.3), r * 0.55, int(A.tris * 0.07)); one = np.zeros((len(V), 4), np.uint8); one[:, 0] = IDX['jaw']; w1 = np.zeros((len(V), 4), np.float32); w1[:, 0] = 1; parts.append((V, N, O, F, one, w1))
for side, n in ((1, 'ribL'), (-1, 'ribR')):
    for i in range(4):
        lo, hi = ((-0.2, 5.8, 0.2), (1.7, 8.3, 2.2)) if side > 0 else ((-1.7, 5.8, 0.2), (0.2, 8.3, 2.2))
        V, N, O, F = surface(lambda p: rib(p, i, side), lo, hi, r * 0.8, int(A.tris * 0.012)); one = np.zeros((len(V), 4), np.uint8); one[:, 0] = IDX[n]; w1 = np.zeros((len(V), 4), np.float32); w1[:, 0] = 1
        parts.append((V, N, O, F, one, w1))
off = 0; Fs = []
for q in parts: Fs.append(q[3] + off); off += len(q[0])
V, N, O, J, W = [np.concatenate([q[i] for q in parts]) for i in (0, 1, 2, 4, 5)]; F = np.concatenate(Fs)

# heat: hot at the heart, throat, joints and along the spine, cold on the outside of the plates
def near(c, r): return np.exp(-(np.linalg.norm(V - np.array(c), axis=1) / r) ** 2)
heat = 1.3 * near((0, 7.0, 0.9), 1.15) + 0.9 * near((0, 8.4, 1.7), 0.75) + 0.5 * near((0, 5.6, 0.4), 0.8)
for x in (1, -1):
    for c, rr in (((3.35, 5.45, -0.1), .75), ((4.0, 2.9, .5), .7), ((1.5, 2.4, .4), .7), ((2.2, 7.6, 0), .9), ((1.6, .7, -.1), .6), ((0.47, 9.12, 2.12), .26)): heat += 0.6 * near((c[0] * x, c[1], c[2]), rr)
heat = np.clip(heat * 0.8 + 0.55 * (1 - O) + 0.12, 0, 1).astype(np.float32)

# places for rubble: spread over the surface, big on back and shoulders, none on face, chest opening or palms
tri = V[F]; area = np.linalg.norm(np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]), axis=1)
pick = RNG.choice(len(F), 60000, p=area / area.sum()); u = np.sqrt(RNG.random(60000)); w_ = RNG.random(60000)
bc = np.stack([1 - u, u * (1 - w_), u * w_], 1); P = (tri[pick] * bc[..., None]).sum(1); Q = (N[F[pick]] * bc[..., None]).sum(1); Q /= np.linalg.norm(Q, axis=1, keepdims=True)
dom = J[F[pick][:, 0], np.argmax(W[F[pick][:, 0]], 1)]; ao = O[F[pick][:, 0]]; names = [b[0] for b in BONES]
def size(i):
    n = names[dom[i]]; p = P[i]
    if n in ('head', 'jaw', 'ribL', 'ribR', 'neck'): return 0
    if ao[i] < 0.45: return 0
    if abs(p[0]) < 1.35 and p[2] > 0.35 and 5.9 < p[1] < 8.3: return 0
    s = {'chest': .92, 'spine': .7, 'pelvis': .7, 'arm': .8, 'fore': .85, 'hand': .42, 'thigh': .72, 'shin': .6, 'foot': .45}.get(n.rstrip('LR'), .62)
    if n.startswith('tail'): s = .62 - .1 * int(n[4])
    if n == 'chest' and Q[i][2] < -.2: s *= 1.25
    return s
slots = []; pts = np.zeros((0, 3)); sz = np.zeros(0)
for i in range(len(P)):
    s = size(i)
    if not s: continue
    if len(pts) and (np.linalg.norm(pts - P[i], axis=1) < (sz + s) * 0.44).any(): continue
    pts = np.vstack([pts, P[i]]); sz = np.append(sz, s); slots.append((int(dom[i]), P[i], Q[i], s))
    if len(slots) >= 900: break
print(len(slots), 'places for rubble')

# ---- file: length of the JSON, JSON, buffers ---------------------------------------------------------------------------------------------
lo, hi = V.min(0), V.max(0); q16 = np.round((V - lo) / (hi - lo) * 65535).astype('<u2'); q16 = np.pad(q16, ((0, 0), (0, 1)))
nq = np.pad(np.round(N * 127).astype(np.int8), ((0, 0), (0, 1))); wq = np.round(W * 255).astype(np.int32); wq[:, 0] += 255 - wq.sum(1); wq = np.clip(wq, 0, 255).astype(np.uint8)
ah = np.stack([O, heat, np.zeros_like(O), np.zeros_like(O)], 1); ah = np.round(np.clip(ah, 0, 1) * 255).astype(np.uint8)
idx = F.astype('<u2') if len(V) < 65536 else F.astype('<u4'); assert len(V) < 65536
bufs = [q16.tobytes(), nq.tobytes(), J.tobytes(), wq.tobytes(), ah.tobytes(), idx.tobytes()]
head_ = {'verts': len(V), 'tris': len(F), 'min': lo.tolist(), 'max': hi.tolist(),
         'bones': [{'name': b[0], 'parent': -1 if b[1] is None else IDX[b[1]], 'head': b[2], 'tail': b[3]} for b in BONES],
         'slots': [[b, *[round(float(x), 3) for x in p], *[round(float(x), 3) for x in q], round(s, 2)] for b, p, q, s in slots]}
js = json.dumps(head_, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
os.makedirs(os.path.dirname(A.out), exist_ok=True)
with open(A.out, 'wb') as f:
    f.write(struct.pack('<I', len(js))); f.write(js)
    for b in bufs: f.write(b); f.write(b'\0' * (-len(b) % 4))
print('wrote', os.path.normpath(A.out), os.path.getsize(A.out) // 1024, 'KB', len(V), 'vertices', len(F), 'triangles')
