"""
Sculpts the dragon of Ejderha Geçidi (docs/DRAGON.md) out of formulas: no outside and no generated model.

    pip install numpy scipy scikit-image fast-simplification xatlas pillow
    python3 tools/games/dragon/dragon.py [--size 1024]      -> assets/games/dragon/{dragon.glb, dragon.jpg, dragon_dye.jpg}

Body, legs, head and jaw are distance fields melted into one skin; the wings are a frame of tapering rods with a sheet of skin between them. The surface
is thinned, laid flat (xatlas) and painted point by point: scales, belly plates, veins of the wings, folds darkened by the field itself. The dye picture
says which colour of the dragon a point takes (red: hide, green: wings and crest, blue: belly), so one model serves every dragon.
The dragon looks along +z, y is up; one unit is a metre before the scene makes it larger. The bones are moved in code (`view/dragon.ts`).
"""
import json
import struct
import sys
from pathlib import Path

import fast_simplification
import numpy as np
import xatlas
from PIL import Image
from scipy import ndimage
from skimage import measure

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'headball'))
from sculpt import ball, egg, length, path, rod, smax, smin, v3  # noqa: E402  the same formulas as the football players

OUT = Path(__file__).resolve().parents[3] / 'assets/games/dragon'
SIZE = int(sys.argv[sys.argv.index('--size') + 1]) if '--size' in sys.argv else 1024
F = np.float32
HIDE, BELLY, HORN, CREST, CLAW, EYE, MOUTH, TOOTH, WING, ARM = range(10)

# ------------------------------------------------------------------ the bones: name, parent, place
BONES = [
    ('root', None, (0, 0, 0)), ('hips', 'root', (0, 0, -0.75)), ('chest', 'root', (0, 0.1, 0.35)),
    ('neck1', 'chest', (0, 0.4, 1.3)), ('neck2', 'neck1', (0, 0.95, 1.85)), ('neck3', 'neck2', (0, 1.42, 2.3)), ('head', 'neck3', (0, 1.75, 2.7)), ('jaw', 'head', (0, 1.58, 2.98)),
    ('tail1', 'hips', (0, 0.05, -1.55)), ('tail2', 'tail1', (0, 0.08, -2.45)), ('tail3', 'tail2', (0, 0.1, -3.35)), ('tail4', 'tail3', (0, 0.1, -4.25)), ('tail5', 'tail4', (0, 0.1, -5.15)), ('tail6', 'tail5', (0, 0.1, -6.05)),
]
for side, s in (('L', 1), ('R', -1)):
    BONES += [(f'wing{side}1', 'chest', (0.5 * s, 0.62, 0.7)), (f'wing{side}2', f'wing{side}1', (1.95 * s, 1.25, 0.25)), (f'wing{side}3', f'wing{side}2', (3.15 * s, 1.1, 0.95)),
              (f'arm{side}', 'chest', (0.6 * s, -0.25, 0.75)), (f'hand{side}', f'arm{side}', (0.86 * s, -0.85, 0.5)), (f'leg{side}', 'hips', (0.55 * s, -0.2, -0.95)), (f'foot{side}', f'leg{side}', (0.86 * s, -0.95, -1.15))]
NAMES = [b[0] for b in BONES]
AT = {b[0]: np.array(b[2], float) for b in BONES}
PARENT = {b[0]: b[1] for b in BONES}

SPINE = [(0, 1.7, 2.65), (0, 1.38, 2.32), (0, 0.9, 1.9), (0, 0.38, 1.3), (0, 0.05, 0.6), (0, -0.02, -0.4), (0, 0.02, -1.3), (0, 0.08, -2.4), (0, 0.1, -3.4), (0, 0.1, -4.4), (0, 0.1, -5.4), (0, 0.1, -6.4), (0, 0.1, -7.1)]
THICK = [0.40, 0.37, 0.42, 0.60, 0.86, 0.84, 0.62, 0.43, 0.33, 0.25, 0.17, 0.10, 0.06]


def cone(p, a, b, r, flat=1.0):
    """A spike from a to b; `flat` < 1 makes it thin from side to side."""
    q = p.copy(); a2, b2 = list(a), list(b)
    q[..., 0] = (p[..., 0] - a[0]) / flat + a[0]
    b2[0] = (b[0] - a[0]) / flat + a[0]
    return rod(q, a2, b2, r, 0.012) * min(1.0, flat * 1.4)


def along(t):
    """A point on the back's line, 0 = head, 1 = end of the tail, and its thickness."""
    P = np.array(SPINE, float); seg = np.linalg.norm(np.diff(P, axis=0), axis=1); s = np.concatenate([[0], np.cumsum(seg)]) / seg.sum()
    return np.array([np.interp(t, s, P[:, i]) for i in range(3)]), np.interp(t, s, THICK)


def hide(p):
    """The skin without horns, teeth and claws."""
    x = np.abs(p[..., 0]); q = np.stack([x, p[..., 1], p[..., 2]], -1)
    d = path(p, SPINE, THICK, 0.22)
    d = smin(d, egg(p, (0, -0.12, 0.45), (0.86, 0.86, 1.05)), 0.25)            # chest
    d = smin(d, egg(p, (0, -0.1, -0.95), (0.74, 0.66, 0.8)), 0.25)             # hips
    d = smin(d, egg(q, (0.45, 0.5, 0.65), (0.38, 0.32, 0.55)), 0.2)            # shoulders of the wings
    # legs, drawn up in flight
    d = smin(d, path(q, [(0.55, -0.3, 0.72), (0.86, -0.8, 0.42), (0.8, -1.12, 0.78)], [0.30, 0.20, 0.15], 0.06), 0.12)
    d = smin(d, egg(q, (0.8, -1.17, 0.88), (0.21, 0.13, 0.24)), 0.08)
    d = smin(d, egg(q, (0.62, -0.42, -0.85), (0.38, 0.55, 0.5)), 0.14)
    d = smin(d, path(q, [(0.72, -0.6, -0.65), (0.88, -0.98, -1.12), (0.84, -1.28, -0.86)], [0.28, 0.17, 0.15], 0.06), 0.1)
    d = smin(d, egg(q, (0.84, -1.33, -0.74), (0.23, 0.13, 0.28)), 0.08)
    # head
    h = egg(p, (0, 1.93, 2.95), (0.60, 0.52, 0.62))
    h = smin(h, egg(p, (0, 1.80, 3.58), (0.41, 0.26, 0.56)), 0.22)             # muzzle
    h = smin(h, egg(p, (0, 1.86, 3.88), (0.36, 0.21, 0.27)), 0.12)
    h = smin(h, egg(q, (0.19, 2.02, 4.0), (0.12, 0.10, 0.14)), 0.08)           # nostrils
    h = smax(h, -ball(q, (0.23, 2.06, 4.11), 0.06), 0.05)
    h = smin(h, egg(q, (0.44, 1.72, 2.98), (0.24, 0.24, 0.34)), 0.12)          # cheeks
    h = smin(h, path(q, [(0.13, 2.18, 3.52), (0.36, 2.40, 3.24), (0.56, 2.42, 2.86)], [0.075, 0.125, 0.10], 0.04), 0.09)   # brows
    h = smax(h, -(ball(q, (0.40, 2.085, 3.27), 0.21)), 0.04)                     # sockets of the eyes
    c = (0.375, 2.075, 3.235); o = q - v3(*c)                                  # lids: angry, lower towards the muzzle
    lid = smax(ball(q, c, 0.243), 0.045 + 0.34 * (o[..., 2]) - 0.42 * (o[..., 0] - 0.1) - o[..., 1], 0.03)
    under = smax(ball(q, c, 0.232), o[..., 1] + 0.135, 0.03)
    h = smin(smin(h, lid, 0.03), under, 0.03)
    h = smax(h, (1.60 - p[..., 1]) * np.where(p[..., 2] > 3.0, 1, 0.0) + np.where(p[..., 2] > 3.0, 0, -9), 0.04)
    return smin(d, h, 0.16)


def horns(p):
    x = np.abs(p[..., 0]); q = np.stack([x, p[..., 1], p[..., 2]], -1)
    d = path(q, [(0.27, 2.32, 2.78), (0.45, 2.72, 2.42), (0.55, 2.98, 1.95), (0.55, 3.10, 1.45), (0.48, 3.22, 1.02)], [0.175, 0.145, 0.11, 0.07, 0.012], 0.06)
    for a, b, r in (((0.5, 1.88, 2.72), (1.06, 2.05, 2.2), 0.115), ((0.48, 1.62, 2.72), (0.92, 1.56, 2.28), 0.09), ((0.13, 1.99, 3.86), (0.15, 2.28, 3.72), 0.07)):
        d = np.minimum(d, rod(q, a, b, r, 0.015))
    return d


def crest(p):
    d = np.full(p.shape[:-1], 9.0, F)
    for i, t in enumerate(np.linspace(0.035, 0.93, 22)):
        c, r = along(t); c2, _ = along(min(1, t + 0.01)); back = c2 - c; back /= np.linalg.norm(back); up = np.cross(back, (1, 0, 0)); up = up if up[1] > 0 else -up
        tall = 0.68 * np.sin(np.pi * np.clip(0.12 + t * 0.95, 0, 1)) ** 0.8 * (1 if i % 2 == 0 else 0.74)
        a = c + up * (r * 0.82); b = c + up * (r + tall) + back * tall * 0.75
        d = np.minimum(d, cone(p, a, b, 0.06 + tall * 0.27, 0.36))
    # the blade at the end of the tail
    q = p - v3(0, 0.1, -7.35); ax, az = np.abs(q[..., 0]), q[..., 2]
    leaf = np.maximum(ax * 0.86 + np.where(az < 0, -az * 0.52, az * 1.15) - 0.42, np.abs(q[..., 1]) - 0.055 * np.clip(1 - ax * 1.6, 0.2, 1))
    return np.minimum(d, leaf)


def claws(p):
    x = np.abs(p[..., 0]); q = np.stack([x, p[..., 1], p[..., 2]], -1); d = np.full(p.shape[:-1], 9.0, F)
    for cx, y, z, w in ((0.8, -1.2, 1.05, 0.13), (0.84, -1.37, -0.52, 0.145)):
        for k in (-1, 0, 1):
            d = np.minimum(d, path(q, [(cx + k * w, y, z - abs(k) * 0.05), (cx + k * w * 1.15, y - 0.01, z + 0.14 - abs(k) * 0.05), (cx + k * w * 1.2, y - 0.12, z + 0.24 - abs(k) * 0.05)], [0.075, 0.055, 0.012]))
    return d


def upper_teeth(p):
    x = np.abs(p[..., 0]); q = np.stack([x, p[..., 1], p[..., 2]], -1); d = np.full(p.shape[:-1], 9.0, F)
    for cx, z, r, l in ((0.13, 4.02, 0.045, 0.13), (0.27, 3.88, 0.07, 0.24), (0.34, 3.66, 0.05, 0.14), (0.36, 3.46, 0.05, 0.15), (0.37, 3.28, 0.045, 0.12)):
        d = np.minimum(d, rod(q, (cx, 1.66, z), (cx * 0.98, 1.62 - l, z - 0.01), r, 0.01))
    return d


def jaw_skin(p):
    d = egg(p, (0, 1.42, 3.46), (0.34, 0.15, 0.52))
    d = smin(d, egg(p, (0, 1.44, 3.76), (0.28, 0.13, 0.24)), 0.08)
    d = smin(d, egg(p, (0, 1.42, 3.02), (0.42, 0.18, 0.30)), 0.14)
    trough = egg(p, (0, 1.60, 3.45), (0.25, 0.13, 0.44))
    return smax(d, -trough, 0.04)


def lower_teeth(p):
    x = np.abs(p[..., 0]); q = np.stack([x, p[..., 1], p[..., 2]], -1); d = np.full(p.shape[:-1], 9.0, F)
    for cx, z, r, l in ((0.09, 3.93, 0.035, 0.1), (0.2, 3.82, 0.055, 0.19), (0.27, 3.6, 0.04, 0.11), (0.29, 3.4, 0.04, 0.11)):
        d = np.minimum(d, rod(q, (cx, 1.46, z), (cx, 1.52 + l, z), r, 0.01))
    for z, l in ((3.85, 0.2), (3.6, 0.16), (3.35, 0.12)):
        d = np.minimum(d, rod(p, (0, 1.32, z), (0, 1.28 - l, z - 0.14), 0.06, 0.01))
    return d


def tongue(p):
    return path(p, [(0, 1.5, 3.05), (0, 1.55, 3.4), (0, 1.56, 3.7), (0, 1.6, 3.9)], [0.12, 0.13, 0.10, 0.04], 0.05)


def eyes(p):
    x = np.abs(p[..., 0]); q = np.stack([x, p[..., 1], p[..., 2]], -1)
    return ball(q, (0.375, 2.075, 3.235), 0.212)


# ---- the frame of a wing (left; the right one is its mirror image)
S, E, W = (0.5, 0.62, 0.7), (1.95, 1.25, 0.25), (3.15, 1.1, 0.95)
TIPS = [(6.4, 0.95, 0.1), (5.7, 0.55, -2.0), (4.2, 0.35, -2.95), (2.65, 0.28, -2.75)]
HOLD = (0.52, 0.25, -1.35)


def finger(k, v):
    """A finger bends a little on its way to the tip."""
    a, b = np.array(W), np.array(TIPS[k]); v = np.asarray(v)[..., None]
    bow = np.array([0.25, 0.32, 0.22]) * (1 if k < 3 else 0.6)
    return a + (b - a) * v + bow * (4 * v * (1 - v)) * 0.55


def frame(p):
    q = np.stack([np.abs(p[..., 0]), p[..., 1], p[..., 2]], -1)
    d = path(q, [S, E, W], [0.22, 0.15, 0.13], 0.08)
    for k in range(4):
        pts = [tuple(finger(k, v)) for v in np.linspace(0, 1, 6)]
        d = smin(d, path(q, pts, [0.105, 0.085, 0.068, 0.052, 0.036, 0.015]), 0.03)
    return d


def thumb(p):
    q = np.stack([np.abs(p[..., 0]), p[..., 1], p[..., 2]], -1)
    return path(q, [(3.15, 1.15, 1.0), (3.3, 1.28, 1.3), (3.28, 1.18, 1.55)], [0.09, 0.06, 0.01])


GROUPS = {
    # name: ([(field, part)], from, to, cell, triangles)
    'body': ([(hide, HIDE), (horns, HORN), (crest, CREST), (claws, CLAW), (upper_teeth, TOOTH), (eyes, EYE)], (-1.25, -1.65, -7.95), (1.25, 3.3, 4.35), 0.03, 11000),
    'jaw': ([(jaw_skin, HIDE), (lower_teeth, TOOTH), (tongue, MOUTH)], (-0.55, 1.0, 2.6), (0.55, 1.85, 4.15), 0.016, 1300),
    'arms': ([(frame, ARM), (thumb, CLAW)], (0.2, -0.05, -3.1), (6.6, 1.75, 1.75), 0.028, 1500),
}


def field(parts, p):
    return np.stack([f(p) for f, _ in parts], -1)


def surface(parts, lo, hi, cell, tris):
    ax = [np.arange(a, b + cell, cell, F) for a, b in zip(lo, hi)]
    vol = np.empty([len(a) for a in ax], F)
    for i in range(0, len(ax[0]), 12):
        g = np.stack(np.meshgrid(ax[0][i:i + 12], ax[1], ax[2], indexing='ij'), -1)
        vol[i:i + 12] = field(parts, g).min(-1)
    v, f, _, _ = measure.marching_cubes(vol, 0.0, spacing=(cell,) * 3, gradient_direction='ascent')
    v = v + np.array(lo)
    v, f = fast_simplification.simplify(v.astype(F), f.astype(np.int32), target_count=tris, agg=3)
    return v, f


def normals_of(parts, p, e=0.006):
    g = np.zeros_like(p)
    for i in range(3):
        a = np.zeros(3, F); a[i] = e
        g[:, i] = field(parts, p + a).min(-1) - field(parts, p - a).min(-1)
    return g / np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-9)


def sheet():
    """The skin of the left wing: three pieces between the fingers and one down to the body. Points, triangles, weights, and u, v for the veins."""
    V, T, B, UV = [], [], [], []
    nu, nv = 9, 11

    def add(fun, weigh, piece):
        base = len(V)
        for j in range(nv + 1):
            for i in range(nu + 1):
                u, v = i / nu, j / nv; V.append(fun(u, v)); B.append(weigh(u, v)); UV.append((piece, u, v))
        for j in range(nv):
            for i in range(nu):
                a = base + j * (nu + 1) + i; b, c, d = a + 1, a + nu + 1, a + nu + 2
                T.extend([(a, c, b), (b, c, d)])
    for k in range(3):
        def fun(u, v, k=k):
            w = v * (1 - 0.26 * np.sin(np.pi * u)); p = finger(k, w) * (1 - u) + finger(k + 1, w) * u
            return p + np.array([0, -0.16, 0]) * np.sin(np.pi * u) * v
        add(fun, lambda u, v: {'wingL3': 1.0}, k)
    arm = [np.array(W), np.array(E), np.array(S)]

    def fun(u, v):
        top = arm[0] + (arm[1] - arm[0]) * u * 2 if u < 0.5 else arm[1] + (arm[2] - arm[1]) * (u * 2 - 1)
        low_edge = finger(3, 1.0) * (1 - u) + np.array(HOLD) * u + np.array([0, 0.12, 0.62]) * np.sin(np.pi * u)
        left = finger(3, v); p = top * (1 - v) + low_edge * v
        return p + (left - (arm[0] * (1 - v) + finger(3, 1.0) * v)) * (1 - u) ** 2 + np.array([0, -0.18, 0]) * np.sin(np.pi * u) * np.sin(np.pi * min(1, v * 0.8))

    def weigh(u, v):
        t = {'wingL3': max(0, 1 - u * 3), 'wingL2': max(0, 1 - abs(u - 0.3) * 3.2), 'wingL1': max(0, 1 - abs(u - 0.72) * 2.6), 'chest': max(0, (u - 0.72) / 0.28)}
        b = {'wingL3': (1 - u) ** 1.4, 'wingL2': u * (1 - u) * 1.1, 'wingL1': u * (1 - u) * 1.4, 'hips': u ** 1.6}
        w = {}
        for q, s in ((t, 1 - v), (b, v)):
            n = sum(q.values()) or 1
            for name, x in q.items(): w[name] = w.get(name, 0) + x / n * s
        return w
    add(fun, weigh, 3)
    return np.array(V, F), np.array(T, np.int32), B, np.array(UV, F)


# ------------------------------------------------------------------ bones
def seg(p, a, b):
    ab = b - a; t = np.clip(((p - a) @ ab) / max(ab @ ab, 1e-9), 0, 1)
    return np.linalg.norm(p - a - t[:, None] * ab, axis=1)


ENDS = {'root': (0, 0, 0.2), 'hips': AT['tail1'], 'chest': AT['neck1'], 'neck1': AT['neck2'], 'neck2': AT['neck3'], 'neck3': AT['head'], 'head': (0, 1.95, 4.0), 'jaw': (0, 1.42, 3.9), 'tail6': (0, 0.1, -7.7),
        'armL': AT['handL'], 'handL': (0.8, -1.2, 1.0), 'legL': (0.86, -0.75, -0.75), 'footL': (0.84, -1.33, -0.6), 'wingL1': AT['wingL2'], 'wingL2': AT['wingL3'], 'wingL3': (6.0, 0.8, -1.0)}
for n in list(ENDS):
    if n.endswith('L') or n.startswith('wingL'): ENDS[n.replace('L', 'R', 1)] = tuple(np.array(ENDS[n], float) * (-1, 1, 1))
for i in range(1, 6): ENDS[f'tail{i}'] = AT[f'tail{i + 1}']


def skin(v, group):
    """Four bones a point, by nearness; the chain of the back shares softly, legs and head are stiffer."""
    W4 = np.zeros((len(v), len(NAMES)))
    if group == 'jaw': W4[:, NAMES.index('jaw')] = 1; return W4
    use = [n for n in NAMES if (group == 'arms') == n.startswith('wing') and n not in ('jaw', 'root')]
    for n in use:
        d = seg(v, AT[n], np.array(ENDS[n], float)); r = 0.55 if n in ('hips', 'chest') else 0.3 if n.startswith(('neck', 'tail')) else 0.24
        k = np.maximum(d / r, 0.35) ** -5.0
        if n.startswith(('arm', 'hand', 'leg', 'foot')): k *= (np.sign(v[:, 0]) == np.sign(AT[n][0])) * np.clip((0.05 - v[:, 1]) * 2.2, 0, 1) * (1.4 if n[:4] in ('hand', 'foot') else 1) * np.clip((np.abs(v[:, 0]) - 0.32) * 4, 0, 1)
        if n == 'head': k *= np.clip((v[:, 2] - 2.35) * 3, 0, 1) * 5
        W4[:, NAMES.index(n)] = k
    if group == 'body':  # horns, crest of the head and muzzle are stiff
        far = (v[:, 1] > 2.35) | (v[:, 2] > 3.05); far &= v[:, 2] > 0.9; W4[far] = 0; W4[far, NAMES.index('head')] = 1
    return W4


# ------------------------------------------------------------------ paint
def fract(x): return x - np.floor(x)


def noise(p, f):
    """Soft noise from a small table of random numbers."""
    rng = np.random.default_rng(7); T = rng.random((32, 32, 32)).astype(F)
    return ndimage.map_coordinates(T, ((p * f) % 32).T, order=1, mode='grid-wrap')


def back_t(p):
    """How far along the back (0 head .. 1 tail) and the angle round it (0 = belly, pi = back)."""
    P = np.array(SPINE, float); L = np.linalg.norm(np.diff(P, axis=0), axis=1); s = np.concatenate([[0], np.cumsum(L)])
    best = np.full(len(p), 9e9); t = np.zeros(len(p)); c = np.zeros_like(p); fw = np.zeros_like(p)
    for i in range(len(L)):
        a, ab = P[i], P[i + 1] - P[i]; k = np.clip(((p - a) @ ab) / (ab @ ab), 0, 1); q = a + k[:, None] * ab; d = np.linalg.norm(p - q, axis=1); m = d < best
        best[m] = d[m]; t[m] = s[i] + k[m] * L[i]; c[m] = q[m]; fw[m] = ab / L[i]
    o = p - c; up = np.cross(fw, np.array([1.0, 0, 0])); up *= np.sign(up[:, 1:2] + 1e-9)
    return t, np.arctan2(np.abs(o[:, 0]), -(o * up).sum(1)), best


def scales(a, b, size):
    """Shingles: rows of round scales, each lying over the next. Returns light 0..1 and the dark line between them."""
    y = b / size; row = np.floor(y); x = a / size + 0.5 * (row % 2); fx, fy = fract(x) - 0.5, fract(y)
    # the scale of this row and the tip of the one above it
    r1 = np.sqrt(fx ** 2 + (fy * 0.9) ** 2); inside = r1 < 0.56
    r = np.where(inside, r1, np.sqrt((np.abs(fx) - 0.5) ** 2 + ((fy - 1) * 0.9) ** 2 * 0 + (fy * 0.9 - 0.0) ** 2))
    edge = np.clip(np.abs(r1 - 0.56) / 0.09, 0, 1)
    shade = np.where(inside, 1.08 - 0.42 * (r1 / 0.56) ** 2.2, 0.82)
    return shade, edge, row * 57.0 + np.floor(x + np.where(inside, 0, 0.5))


def paint(p, n, part, group, uv3):
    """Light of the surface (grey), colour of its own, and dye for every point."""
    N = len(p); col = np.ones((N, 3)); dye = np.zeros((N, 3)); g = np.ones(N)
    t, ang, _ = back_t(p); big = noise(p, 1.3); fine = noise(p, 9.0)
    skin_ = np.isin(part, (HIDE, ARM))
    head = (p[:, 2] > 2.75) & (p[:, 1] > 1.2)
    size = np.where(head, 0.085, np.clip(0.15 - np.maximum(0, t - 5) * 0.011, 0.075, 0.15))
    around = np.where(head, np.arctan2(p[:, 0], p[:, 1] - 1.9) * 0.6, ang * np.interp(t, np.linspace(0, 12, 13), np.interp(np.linspace(0, 12, 13), np.linspace(0, 10.4, 13), THICK)) * 1.02)
    s, e, idn = scales(around, np.where(head, -p[:, 2], t), size)
    tone = fract(np.sin(idn * 12.9898) * 43758.5)
    m = skin_; g[m] = (s * (0.55 + 0.45 * e) * (0.88 + 0.2 * tone) * (0.86 + 0.28 * big))[m]
    # darker on the back, towards the tail's end and on hands and feet
    dorsal = np.clip((ang - 1.7) / 1.3, 0, 1); g[m] *= (1.06 - 0.36 * dorsal)[m]
    limb = np.clip((-0.75 - p[:, 1]) / 0.6, 0, 1); g[m] *= (1 - 0.45 * limb)[m]
    dye[m, 0] = 1
    # belly plates from the throat to the tail
    under = np.where(p[:, 2] > 2.6, 0, np.clip((0.95 - ang) / 0.1, 0, 1)) * (t < 9.5) * (np.abs(p[:, 0]) < 0.62) * (group == 'body') * skin_
    if group == 'jaw': under = np.clip((-n[:, 1] - 0.25) * 4, 0, 1) * (part == HIDE)
    plate = fract(t / 0.24) if group != 'jaw' else fract(p[:, 2] / 0.16)
    lamp = (0.72 + 0.4 * plate) * (0.5 + 0.5 * np.clip(np.minimum(plate, 1 - plate) / 0.09, 0, 1)) * (0.92 + 0.12 * fine)
    g = g * (1 - under) + lamp * under; dye[:, 0] *= 1 - under; dye[:, 2] = under
    # a line of the belly's light along the sides
    m = np.isin(part, (CREST,)); base = np.clip(noise(p, 5) * 0.3 + 0.85, 0, 1.2); dye[m] = (0, 1, 0); g[m] = (base * 1.0)[m]
    m = part == ARM; dye[m] = (1, 0, 0); g[m] = ((0.80 + 0.22 * big + 0.10 * fine) * np.interp(np.linalg.norm(np.abs(p) * (1, 0, 1) - np.array((3.15, 0, 0.95)), axis=1), [0, 3.6], [1.0, 0.6]))[m]
    if group == 'sheet':
        k, u, v = uv3.T; dye[:] = (0, 1, 0)
        rib = np.clip(np.minimum(u, 1 - u) / 0.12, 0, 1); vein = 0
        for f, off in ((5, 0.0), (9, 0.4)):
            w = np.abs(fract(v * f + off + np.sin(u * 6 + k) * 0.35 + big * 0.7) - 0.5); vein = np.maximum(vein, np.clip(1 - w / 0.055, 0, 1) * (0.55 if f == 5 else 0.3) * np.sin(np.pi * u))
        g = (0.66 + 0.34 * rib) * (1.12 - 0.42 * v) * (1 - vein * 0.5) * (0.85 + 0.25 * big)
        g *= 1 - 0.45 * np.clip((v - 0.93) / 0.07, 0, 1)
    # what has a colour of its own
    def own(mask, rgb, light): col[mask] = np.array(rgb); dye[mask] = 0; g[mask] = np.broadcast_to(light, (N,))[mask]
    own(part == HORN, (0.93, 0.80, 0.58), (0.72 + 0.28 * np.clip(np.abs(fract(length((p - v3(0, 2.0, 2.9)).astype(F)) / 0.13) - 0.5) / 0.2, 0, 1)) * np.interp(length((p - v3(0, 2.0, 2.9)).astype(F)), [0.4, 1.2, 2.0], [0.55, 0.9, 1.08]))
    own(part == CLAW, (0.30, 0.22, 0.20), 0.9 + 0.3 * fine)
    own(part == TOOTH, (1.0, 0.95, 0.82), 1.0)
    if group == 'jaw':
        low = (part == TOOTH) & (p[:, 1] < 1.36); own(low, (0.93, 0.80, 0.58), 0.9)
        own((part == HIDE) & (n[:, 1] > 0.35) & (np.abs(p[:, 0]) < 0.27) & (p[:, 2] > 3.02), (0.62, 0.10, 0.12), 0.8)
    own(part == MOUTH, (0.93, 0.32, 0.36), 0.95)
    if group == 'body': own((part == HIDE) & (n[:, 1] < -0.6) & (p[:, 2] > 3.02) & (p[:, 1] < 1.66) & (np.abs(p[:, 0]) < 0.34), (0.55, 0.09, 0.11), 0.75)
    # eyes: amber, a slit, a light that is painted in, a dark rim
    m = part == EYE
    if m.any():
        o = np.stack([np.abs(p[:, 0]) - 0.375, p[:, 1] - 2.075, p[:, 2] - 3.235], -1) / 0.212; look = np.array([0.52, 0.02, 0.854]); side = np.cross((0, 1, 0), look); ups = np.cross(look, side)
        a, b, c = o @ side, o @ ups, o @ look; r = np.sqrt(a * a + b * b); e3 = np.ones((N, 3)) * (1, 0.97, 0.9)
        iris = r < 0.66; e3[iris] = np.stack([np.interp(r, [0, 0.35, 0.66], [1, 1, 0.92]), np.interp(r, [0, 0.35, 0.66], [0.93, 0.72, 0.30]), np.interp(r, [0, 0.35, 0.66], [0.35, 0.12, 0.03])], -1)[iris]
        e3[(r >= 0.62) & (r < 0.70)] = (0.25, 0.06, 0.03); slit = (np.abs(a) / 0.17 + (np.abs(b) / 0.56) ** 2) < 1; e3[slit] = (0.04, 0.02, 0.03)
        e3[np.sqrt((a - 0.2) ** 2 + (b - 0.26) ** 2) < 0.13] = 1; e3[c < 0.1] = (0.15, 0.05, 0.05); e3 *= np.clip(1.25 - np.clip(b, 0, 1) * 0.55, 0, 1)[:, None]
        col[m] = e3[m]; dye[m] = 0; g[m] = 1
    return g, col, dye


def folds(parts, p, n):
    """Darker where the surface is close to other surface: read from the field itself."""
    a = np.zeros(len(p))
    for h, w in ((0.06, 0.45), (0.14, 0.32), (0.3, 0.23), (0.55, 0.16)): a += w * np.clip(1 - field(parts, (p + n * h).astype(F)).min(-1) / h, 0, 1)
    return np.clip(1 - a * 1.05, 0.22, 1)


# ------------------------------------------------------------------ together
def build():
    V, N, T, WT, PART, GRP, UV3, k = [], [], [], [], [], [], [], 0
    for name, (parts, lo, hi, cell, tris) in GROUPS.items():
        v, f = surface(parts, lo, hi, cell, tris)
        n = normals_of(parts, v); part = np.array([q for _, q in parts])[field(parts, v).argmin(-1)]; w = skin(v, name)
        copies = [(1, 'L')] if name != 'arms' else [(1, 'L'), (-1, 'R')]
        for s, side in copies:
            v2, n2, f2, w2 = v * (s, 1, 1), n * (s, 1, 1), f if s > 0 else f[:, ::-1], w
            if side == 'R': w2 = np.zeros_like(w); w2[:, [NAMES.index(q.replace('wingL', 'wingR')) for q in NAMES if q.startswith('wingL')]] = w[:, [NAMES.index(q) for q in NAMES if q.startswith('wingL')]]
            V.append(v2); N.append(n2); T.append(f2 + k); WT.append(w2); PART.append(part); GRP += [name] * len(v); UV3.append(np.zeros((len(v), 3))); k += len(v)
        print(name, len(f), 'triangles')
    v, f, b, uv3 = sheet()
    fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); n = np.zeros_like(v)
    for i in range(3): np.add.at(n, f[:, i], fn)
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    if n[:, 1].mean() < 0: f = f[:, ::-1]; n = -n
    for s, side in ((1, 'L'), (-1, 'R')):
        w = np.zeros((len(v), len(NAMES)))
        for i, d in enumerate(b):
            for q, x in d.items(): w[i, NAMES.index(q.replace('wingL', f'wing{side}'))] = x
        V.append(v * (s, 1, 1)); N.append(n * (s, 1, 1)); T.append((f if s > 0 else f[:, ::-1]) + k); WT.append(w); PART.append(np.full(len(v), WING)); GRP += ['sheet'] * len(v); UV3.append(uv3); k += len(v)
    return np.concatenate(V).astype(F), np.concatenate(N).astype(F), np.concatenate(T).astype(np.uint32), np.concatenate(WT), np.concatenate(PART), np.array(GRP), np.concatenate(UV3)


def picture(V, N, T, PART, GRP, UV3, uv, size):
    """Paints the flat picture: every pixel finds its place on the body and asks `paint`."""
    H = np.zeros((size, size), np.int32) - 1; bar = np.zeros((size, size, 3), F); px = uv * (size - 1)
    for i, t in enumerate(T):
        a, b, c = px[t]; lo = np.floor(np.minimum(np.minimum(a, b), c) - 1).astype(int).clip(0, size - 1); hi = np.ceil(np.maximum(np.maximum(a, b), c) + 1).astype(int).clip(0, size - 1)
        gx, gy = np.meshgrid(np.arange(lo[0], hi[0] + 1), np.arange(lo[1], hi[1] + 1)); den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(den) < 1e-9: continue
        w0 = ((b[1] - c[1]) * (gx - c[0]) + (c[0] - b[0]) * (gy - c[1])) / den; w1 = ((c[1] - a[1]) * (gx - c[0]) + (a[0] - c[0]) * (gy - c[1])) / den; w2 = 1 - w0 - w1
        m = (w0 > -1e-3) & (w1 > -1e-3) & (w2 > -1e-3); H[gy[m], gx[m]] = i; bar[gy[m], gx[m]] = np.stack([w0, w1, w2], -1)[m]
    ys, xs = np.nonzero(H >= 0); tri = T[H[ys, xs]]; w = bar[ys, xs][..., None]
    P = (V[tri] * w).sum(1); Nn = (N[tri] * w).sum(1); Nn /= np.maximum(np.linalg.norm(Nn, axis=1, keepdims=True), 1e-9); U = (UV3[tri] * w).sum(1); G = GRP[tri[:, 0]]
    img = np.zeros((size, size, 3), F); dye = np.zeros((size, size, 3), F)
    for name in ('body', 'jaw', 'arms', 'sheet'):
        for c in np.array_split(np.nonzero(G == name)[0], 24):
            if len(c) == 0: continue
            p, n = P[c], Nn[c]; q = p * np.array([np.sign(p[:, 0]) + (p[:, 0] == 0), np.ones(len(c)), np.ones(len(c))]).T if name == 'arms' else p
            if name == 'sheet': part = np.full(len(c), WING); ao = 1.0
            else:
                parts = GROUPS[name][0]
                part = np.array([k for _, k in parts])[field(parts, p.astype(F)).argmin(-1)]; ao = folds(parts, p, n)
            if name == 'body': ao = np.where(part == EYE, np.maximum(ao, 0.8), ao)
            g, col, d = paint(p, n, part, name, U[c]); img[ys[c], xs[c]] = np.clip(col * (g * ao)[:, None], 0, 1); dye[ys[c], xs[c]] = d
    # colours run out over the seams
    far = ndimage.distance_transform_edt(H < 0, return_distances=False, return_indices=True)
    return img[far[0], far[1]], dye[far[0], far[1]]


def write(name, V, N, T, WT, uv):
    top = np.argsort(-WT, 1)[:, :4]; w = np.take_along_axis(WT, top, 1); w /= np.maximum(w.sum(1, keepdims=True), 1e-9); w8 = np.round(w * 255).astype(int); w8[:, 0] += 255 - w8.sum(1); top[w8 == 0] = 0
    out, views, accs = bytearray(), [], []

    def add(x, kind, target=None, norm=False, bounds=False):
        while len(out) % 4: out.append(0)
        x = np.ascontiguousarray(x); extra = {}
        if target == 34962 and x.strides[0] % 4: x = np.concatenate([x, np.zeros((len(x), 4 - x.shape[1] * x.itemsize % 4 if x.itemsize == 1 else 1), x.dtype)], 1); extra = dict(byteStride=x.shape[1] * x.itemsize)
        views.append(dict(buffer=0, byteOffset=len(out), byteLength=x.nbytes, **({'target': target} if target else {}), **extra)); out.extend(x.tobytes())
        a = dict(bufferView=len(views) - 1, componentType={'int8': 5120, 'uint8': 5121, 'uint16': 5123, 'uint32': 5125, 'float32': 5126}[x.dtype.name], count=x.size if kind == 'SCALAR' else len(x), type=kind)
        if norm: a['normalized'] = True
        if bounds: a.update(min=x.min(0).tolist(), max=x.max(0).tolist())
        accs.append(a); return len(accs) - 1
    at = dict(POSITION=add(V.astype(F), 'VEC3', 34962, bounds=True), NORMAL=add(np.round(N * 127).astype(np.int8), 'VEC3', 34962, True), TEXCOORD_0=add(np.round(uv * 65535).astype(np.uint16), 'VEC2', 34962, True), JOINTS_0=add(top.astype(np.uint8), 'VEC4', 34962), WEIGHTS_0=add(w8.astype(np.uint8), 'VEC4', 34962, True))
    idx = add(T.reshape(-1).astype(np.uint16 if len(V) < 65536 else np.uint32), 'SCALAR', 34963)
    inv = np.stack([np.eye(4) for _ in NAMES]).astype(F)
    for i, n in enumerate(NAMES): inv[i, 3, :3] = -AT[n]
    ibm = add(inv.reshape(-1, 16), 'MAT4')
    nodes = [dict(name=n, translation=(AT[n] - (AT[PARENT[n]] if PARENT[n] else 0)).tolist(), **({'children': c} if (c := [NAMES.index(q) for q in NAMES if PARENT[q] == n]) else {})) for n in NAMES]
    nodes += [dict(name='dragon', mesh=0, skin=0)]
    doc = dict(asset=dict(version='2.0', generator='tools/games/dragon/dragon.py'), extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'], scene=0, scenes=[dict(nodes=[0, len(NAMES)])], nodes=nodes,
               meshes=[dict(name='dragon', primitives=[dict(attributes=at, indices=idx)])], skins=[dict(joints=list(range(len(NAMES))), inverseBindMatrices=ibm, skeleton=0)], accessors=accs, bufferViews=views, buffers=[dict(byteLength=len(out))])
    js = json.dumps(doc, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4); out += b'\0' * (-len(out) % 4)
    (OUT / name).write_bytes(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(out)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(out), 0x004E4942) + out)
    print(name, len(T), 'triangles', len(V), 'points', (OUT / name).stat().st_size // 1024, 'KB')


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    V, N, T, WT, PART, GRP, UV3 = build()
    atlas = xatlas.Atlas(); atlas.add_mesh(V, T, N); o = xatlas.PackOptions(); o.resolution = SIZE; o.padding = 4; c = xatlas.ChartOptions(); c.max_iterations = 3; c.normal_deviation_weight = 1.2; atlas.generate(c, o)
    m, t, uv = atlas[0]; V, N, WT, PART, GRP, UV3 = (x[m] for x in (V, N, WT, PART, GRP, UV3)); T = t
    write('dragon.glb', V, N, T, WT, uv)
    img, dye = picture(V, N, T, PART, GRP, UV3, uv, SIZE)
    Image.fromarray((np.clip(img, 0, 1) * 255 + 0.5).astype(np.uint8)[::1]).save(OUT / 'dragon.jpg', quality=86, optimize=True)
    Image.fromarray((np.clip(dye, 0, 1) * 255 + 0.5).astype(np.uint8)).resize((SIZE // 2, SIZE // 2), Image.BILINEAR).save(OUT / 'dragon_dye.jpg', quality=88, optimize=True, subsampling=0)


if __name__ == '__main__':
    main()
