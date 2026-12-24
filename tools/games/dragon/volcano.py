"""
Ejderha Geçidi: the inside of the volcano, with its light worked out beforehand (docs/DRAGON.md). Everything is made here, nothing is downloaded.

    pip install bpy numpy scipy scikit-image fast-simplification xatlas pillow
    python3 tools/games/dragon/volcano.py <work folder> near|far [samples]   -> assets/games/dragon/{near,far}.{glb,jpg}   (run both at once)
    python3 tools/games/dragon/volcano.py <work folder> look [x y z tx ty tz] -> <work folder>/look.png

near = ledge, nest and the two stone heads (what the players stand on and pass), far = the crater of basalt pillars.
The game's coordinates: x, y up, z towards the players; Blender: x, -z, y. Sizes are those of `engine/course.ts`.
"""
import json
import math
import random
import struct
import sys
import time
from pathlib import Path

import bpy
import numpy as np
import xatlas
from PIL import Image
from scipy import ndimage

sys.path.insert(0, str(Path(__file__).resolve().parent)); sys.argv, ARGS = [sys.argv[0]], sys.argv[1:]
import dragon as D  # noqa: E402

WORK = Path(ARGS[0]); MODE = ARGS[1]; WORK.mkdir(parents=True, exist_ok=True)
OUT = Path(__file__).resolve().parents[3] / 'assets/games/dragon'
F = np.float32; R = random.Random(11); T0 = time.time()
LAVA = -7.0
START = dict(half=4.6, back=7.0, wall=0.36)
NEST = dict(half=4.5, deep=8.6, corner=2.6, eggZ=4.6)
ROWS = 12
EDGE = -(0.9 + 1.9 / 2 + (ROWS - 1) * 2.8) - 1.9 / 2 - 0.9          # front edge of the nest while the light is baked
MATS = ['rock', 'rim', 'ember', 'stone', 'wood', 'straw', 'gold', 'bone', 'ruby', 'jade', 'lava', 'sky']


class Mesh:
    """Triangles with a material each, and how much of the picture they deserve (`share`)."""
    def __init__(self): self.v, self.f, self.m, self.s, self.n = [], [], [], [], 0

    def add(self, v, f, mat, share=1.0):
        v = np.asarray(v, float); f = np.asarray(f, int).reshape(-1, 3)
        self.v.append(v); self.f.append(f + self.n); self.m.append(np.full(len(f), MATS.index(mat)) if isinstance(mat, str) else np.asarray(mat)); self.s.append(np.full(len(f), share)); self.n += len(v)

    def arrays(self): return np.concatenate(self.v), np.concatenate(self.f), np.concatenate(self.m), np.concatenate(self.s)


def pillar(mesh, x, z, r, top, bottom, turn=0.0, lean=(0, 0), mat='rock', rim='rim', share=1.0, cap=1.0, sides=6, skip=None, bevel=0.07):
    """A six-sided basalt pillar with a bevelled top; `skip(nx, nz)` leaves out sides nobody can see."""
    a = turn + np.arange(sides) / sides * math.tau; ring = lambda k, y, d=(0, 0): np.stack([x + np.cos(a) * r * k + d[0], np.full(sides, y), z + np.sin(a) * r * k + d[1]], 1)
    b = bevel / r; lo, mid, up = ring(1.0, bottom), ring(1.0, top - bevel, lean), ring(1 - b, top, lean)
    for i in range(sides):
        j = (i + 1) % sides; mx, mz = np.cos(a[i] + math.pi / sides), np.sin(a[i] + math.pi / sides)
        if skip is None or not skip(mx, mz): mesh.add([lo[i], lo[j], mid[j], mid[i]], [(0, 2, 1), (0, 3, 2)], mat, share)
        mesh.add([mid[i], mid[j], up[j], up[i]], [(0, 2, 1), (0, 3, 2)], rim, cap)
    mesh.add(np.concatenate([up, [[x + lean[0], top + 0.0, z + lean[1]]]]), [(sides, (i + 1) % sides, i) for i in range(sides)], mat, cap)


def tube(mesh, pts, radii, mat, sides=5, share=1.0, ends=True):
    P = np.asarray(pts, float); T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); up = np.array([0.13, 1, 0.07]); v = []
    for p, t, r in zip(P, T, radii):
        s = np.cross(t, up); s /= np.linalg.norm(s); w = np.cross(s, t); a = np.arange(sides) / sides * math.tau; v += [p + s * np.cos(q) * r + w * np.sin(q) * r for q in a]
    f = []
    for i in range(len(P) - 1):
        for k in range(sides):
            a, b, c, d = i * sides + k, i * sides + (k + 1) % sides, (i + 1) * sides + k, (i + 1) * sides + (k + 1) % sides; f += [(a, c, b), (b, c, d)]
    if ends:
        for e in (0, len(P) - 1):
            v.append(P[e] + (T[e] if e else -T[e]) * radii[e] * 0.4); q = len(v) - 1
            for k in range(sides): a, b = e * sides + k, e * sides + (k + 1) % sides; f.append((q, a, b) if e == 0 else (q, b, a))
    mesh.add(v, f, mat, share)


def outward(v, f):
    """The same triangles, turned so that a closed body shows its outside."""
    v = np.asarray(v, float); f = np.asarray(f, int).reshape(-1, 3); c = v - v.mean(0); return f if np.einsum('ij,ij->i', c[f[:, 0]], np.cross(c[f[:, 1]], c[f[:, 2]])).sum() > 0 else f[:, ::-1]


def turned(mesh, prof, at, mat, n=16, share=1.0, tilt=None):
    a = np.arange(n) / n * math.tau; v = np.array([[math.cos(q) * r, y, math.sin(q) * r] for r, y in prof for q in a]); f = []
    for i in range(len(prof) - 1):
        for k in range(n): p, q, s, t = i * n + k, i * n + (k + 1) % n, (i + 1) * n + k, (i + 1) * n + (k + 1) % n; f += [(p, s, q), (q, s, t)]
    f = outward(v, f)
    if tilt is not None: v = v @ tilt.T
    mesh.add(v + np.array(at), f, mat, share)


def turn_of(rx, ry, rz):
    cx, sx, cy, sy, cz, sz = math.cos(rx), math.sin(rx), math.cos(ry), math.sin(ry), math.cos(rz), math.sin(rz)
    return np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]) @ np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]]) @ np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])


def hexes(x0, x1, z0, z1, r):
    """Middles of a honeycomb."""
    out = []; dx, dz = r * math.sqrt(3), r * 1.5; j = 0; z = z0
    while z < z1 + dz:
        x = x0 + (dx / 2 if j % 2 else 0)
        while x < x1 + dx: out.append((x, z)); x += dx
        z += dz; j += 1
    return out


def clipped(poly, inside):
    """A convex polygon cut by half planes (nx, nz, d): keeps nx*x + nz*z <= d."""
    for nx, nz, d in inside:
        out = []
        for i in range(len(poly)):
            a, b = poly[i], poly[(i + 1) % len(poly)]; da, db = nx * a[0] + nz * a[1] - d, nx * b[0] + nz * b[1] - d
            if da <= 0: out.append(a)
            if (da < 0) != (db < 0) and da != db: t = da / (da - db); out.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
        poly = out
        if len(poly) < 3: return []
    return poly


def slab(mesh, poly, y, thick, mat='rock', gap=0.035, bevel=0.045, share=1.0):
    P = np.array(poly); c = P.mean(0); n = len(P); shrink = lambda g: c + (P - c) * np.maximum(0.05, 1 - g / np.maximum(np.linalg.norm(P - c, axis=1, keepdims=True), 1e-6))
    r3 = lambda Q, yy: np.stack([Q[:, 0], np.full(n, yy), Q[:, 1]], 1)
    lo, mid, up = r3(shrink(gap), y - thick), r3(shrink(gap), y - bevel), r3(shrink(gap + bevel), y)
    area = sum(P[i][0] * P[(i + 1) % n][1] - P[(i + 1) % n][0] * P[i][1] for i in range(n)); w = (0, 2, 1, 0, 3, 2) if area > 0 else (0, 1, 2, 0, 2, 3)
    for i in range(n):
        j = (i + 1) % n; mesh.add([lo[i], lo[j], mid[j], mid[i]], w, mat, share * 0.5); mesh.add([mid[i], mid[j], up[j], up[i]], w, 'rim', share)
    mesh.add(up, [(0, i + 1, i) if area > 0 else (0, i, i + 1) for i in range(1, n - 1)], mat, share)


# ------------------------------------------------------------------ the ledge
def ledge():
    m = Mesh(); h, b = START['half'], START['back']; frame = [(1, 0, h), (-1, 0, h), (0, 1, b), (0, -1, 0.0)]
    r = 0.78
    for x, z in hexes(-h - r, h + r, -r * 0.4, b + r, r):
        poly = clipped([(x + math.sin(k / 6 * math.tau) * r, z + math.cos(k / 6 * math.tau) * r) for k in range(6)], frame)
        if len(poly) >= 3 and abs(sum(poly[i][0] * poly[(i + 1) % len(poly)][1] - poly[(i + 1) % len(poly)][0] * poly[i][1] for i in range(len(poly)))) > 0.12: slab(m, poly, R.uniform(-0.012, 0.004), 0.3, share=3.2)
    m.add([(-h, -0.075, 0), (h, -0.075, 0), (h, -0.075, b), (-h, -0.075, b)], [(0, 2, 1), (0, 3, 2)], 'ember', 0.5)       # hot rock in the joints
    # pillars below: a bundle that carries the ledge
    for x, z in hexes(-h + 0.5, h - 0.5, 0.55, b - 0.3, 0.98):
        d = max(abs(x) / h, abs(z - b / 2) / (b / 2)); edge = d > 0.62
        if edge and abs(x) < h + 0.35 and -0.1 < z < b + 0.4: pillar(m, min(max(x, -h + 0.66), h - 0.66), min(max(z, 0.72), b - 0.66), 0.98 if edge else 0.9, -0.3 - (0 if edge else 0.3), LAVA - 0.6 - R.random(), 0, share=0.2, cap=0.2, bevel=0.1, skip=lambda nx, nz: (nx * x / h + nz * (z - b / 2) / (b / 2) < -0.1) or nz > 0.6)
    # the low wall on three sides: broken pillars
    def wall(x, z, k): pillar(m, x, z, 0.27 + 0.06 * R.random(), 0.55 + 0.6 * R.random() ** 2 + (0.9 if k else 0), -0.4, R.random(), (R.uniform(-.03, .03), R.uniform(-.03, .03)), share=0.8, bevel=0.05)
    s = 0.52; z = 1.0
    while z < b - 0.1:
        for x in (-h + 0.12, h - 0.12): wall(x, z, R.random() < 0.22)
        z += s
    x = -h + 0.3
    while x < h - 0.2: wall(x, b - 0.12, R.random() < 0.25); x += s
    for x in (-h + 0.02, h - 0.02):
        for k, (dx, dz, top) in enumerate(((0, 0, 2.1), (0.34, 0.34, 1.4), (-0.38, 0.28, 1.0), (0.05, 0.62, 0.8))): pillar(m, x + dx * (1 if x < 0 else -1) * -1, 0.62 + dz, 0.34, top, -0.5 if k else -3, 0.3 * k, share=0.8, bevel=0.06)
    return m


# ------------------------------------------------------------------ the nest (its front edge at z = 0, `at` moves it)
def rounded(t, grow=0.0):
    """A point of the nest's outline, t = 0..1, and its direction outwards."""
    h, d, c = NEST['half'] + grow, NEST['deep'] + 2 * grow, NEST['corner'] + grow; sides = [(2 * (h - c)), math.pi / 2 * c, d - 2 * c, math.pi / 2 * c] * 2; s = (t % 1) * sum(sides); z0 = grow
    corners = [((-(h - c), z0), (1, 0)), ((h - c, z0 - c), None), ((h, z0 - c), (0, -1)), ((h - c, z0 - d + c), None), ((h - c, z0 - d), (-1, 0)), ((-(h - c), z0 - d + c), None), ((-h, z0 - d + c), (0, 1)), ((-(h - c), z0 - c), None)]
    for i, l in enumerate(sides):
        if s <= l or i == 7:
            (x, z), dr = corners[i]
            if dr: return (x + dr[0] * s, z + dr[1] * s), (-dr[1], dr[0])
            a = {1: math.pi / 2, 3: 0, 5: -math.pi / 2, 7: math.pi}[i] - s / c
            return (x + math.cos(a) * c, z + math.sin(a) * c), (math.cos(a), math.sin(a))
        s -= l


def nest():
    m = Mesh(); n = 44
    ring = np.array([rounded(k / n)[0] for k in range(n)]); mid = ring.mean(0)
    # floor: the straw is painted from a real heap of straw (`straw_heap`)
    m.add(np.concatenate([np.stack([ring[:, 0], np.zeros(n), ring[:, 1]], 1), [[mid[0], 0, mid[1]]]]), [(n, k, (k + 1) % n) for k in range(n)], 'straw', 1.25)
    # bowl of rock below
    prof = [(0.0, 0.0), (0.12, -0.5), (-0.5, -1.3), (-1.4, -2.2)]
    rings = [np.stack([mid[0] + (ring[:, 0] - mid[0]) * (1 + g / 4), np.full(n, y), mid[1] + (ring[:, 1] - mid[1]) * (1 + g / 4)], 1) for g, y in prof]
    for a, b in zip(rings, rings[1:]): m.add(np.concatenate([a, b]), [t for k in range(n) for t in ((k, (k + 1) % n, n + k), ((k + 1) % n, n + (k + 1) % n, n + k))], 'wood', 0.35)
    for x, z in hexes(-3.4, 3.4, -7.6, -1.0, 1.02):
        q = math.hypot(x / 4.0, (z + 4.3) / 3.9)
        if 0.45 < q < 1: pillar(m, x, z, 1.02, -0.75 - 1.5 * q, LAVA - 0.8, 0, share=0.16, cap=0.2, bevel=0.1, skip=lambda nx, nz: nx * x / 4 + nz * (z + 4.3) / 3.9 < -0.1 or nz < -0.6)
    # the woven rim: branches along the edge, their backs a hand below the floor's height
    for k in range(150):
        t = R.random(); layer = R.random(); g = 0.02 + 0.42 * layer + R.uniform(-.05, .08); y = 0.0 - 0.95 * layer * layer + R.uniform(-.07, .02); span = R.uniform(0.045, 0.10); r = R.uniform(0.045, 0.11); pts = []
        up0, up1, o0, o1 = R.uniform(-.1, .12), R.uniform(-.1, .12), R.uniform(-.05, .3), R.uniform(-.05, .3)
        for i in range(5):
            u = i / 4; (x, z), _ = rounded(t + (u - 0.5) * span, g + o0 * (1 - u) ** 2 + o1 * u ** 2); pts.append((x, min(0.10, y + up0 * (1 - u) ** 2 + up1 * u ** 2 - r * 0.4 + 0.05 * math.sin(u * 7 + k)), z))
        tube(m, pts, [r * q for q in (0.7, 1, 0.95, 0.8, 0.45)], 'wood', 5, 0.8)
    # big twigs that stick out
    for k in range(26):
        t = k / 26 + R.uniform(-.012, .012); (x, z), _ = rounded(t, 0.2); (x2, z2), _ = rounded(t + R.uniform(-.03, .03), R.uniform(0.9, 1.5)); y = R.uniform(-.9, -.35)
        front = z > -0.6 and abs(x) < 4.2; top = R.uniform(-.5, 0.0) if front else R.uniform(.2, 1.1)
        tube(m, [(x, y, z), ((x + x2) / 2, (y + top) / 2 - .1, (z + z2) / 2), (x2, top, z2)], [0.11, 0.085, 0.03], 'wood', 5, 0.7)
    # treasure: heaps at the back and in the corners, out of everybody's way
    def coin(x, y, z, flat=False): turned(m, [(0.0, 0.022), (0.075, 0.022), (0.095, 0.012), (0.095, -0.012), (0.0, -0.022)], (x, y, z), 'gold', 9, 1.0, turn_of(R.uniform(-.25, .25) if flat else R.uniform(-1.2, 1.2), R.random() * 6, R.uniform(-.25, .25) if flat else R.uniform(-1.2, 1.2)))
    for cx, cz, rad, high, count in ((-2.6, -7.75, 0.95, 0.42, 46), (2.5, -7.8, 1.05, 0.5, 52), (-3.95, -5.6, 0.5, 0.22, 16), (3.95, -3.6, 0.5, 0.22, 16)):
        a = np.arange(14) / 14 * math.tau; dome = [np.stack([cx + np.cos(a) * rad * q, np.full(14, high * (1 - q * q) * 0.9), cz + np.sin(a) * rad * q * 0.72], 1) for q in (1.0, 0.72, 0.4)]
        m.add(np.concatenate(dome + [[[cx, high * 0.9, cz]]]), [t for j in range(2) for k in range(14) for t in ((j * 14 + k, j * 14 + 14 + k, j * 14 + (k + 1) % 14), (j * 14 + (k + 1) % 14, j * 14 + 14 + k, j * 14 + 14 + (k + 1) % 14))] + [(28 + k, 42, 28 + (k + 1) % 14) for k in range(14)], 'gold', 1.0)
        for _ in range(count): q, b = math.sqrt(R.random()) * 1.05, R.random() * math.tau; coin(cx + math.cos(b) * rad * q, max(0.02, high * (1 - q * q) * 0.9) + 0.03, cz + math.sin(b) * rad * q * 0.72)
        for _ in range(3):
            q, b = R.uniform(.2, .8), R.random() * math.tau; s = R.uniform(.11, .17); turned(m, [(0.0, 0.6 * s), (0.6 * s, 0.6 * s), (s, 0.15 * s), (0.0, -s)], (cx + math.cos(b) * rad * q, high * (1 - q * q) + 0.07, cz + math.sin(b) * rad * q * 0.72), R.choice(('ruby', 'jade')), 8, 1.0, turn_of(R.uniform(-.7, .7), R.random() * 6, R.uniform(-.7, .7)))
    # cup and crown
    turned(m, [(0.0, 0.0), (0.16, 0.0), (0.15, 0.03), (0.035, 0.07), (0.035, 0.2), (0.12, 0.27), (0.17, 0.4), (0.175, 0.5), (0.15, 0.5), (0.13, 0.38), (0.0, 0.3)], (-2.35, 0.36, -7.7), 'gold', 14, 1, turn_of(0.25, 0, 0.35))
    b = np.arange(20) / 20 * math.tau
    v = [(math.cos(q) * 0.24, 0, math.sin(q) * 0.24) for q in b] + [(math.cos(q) * 0.27, 0.27 if k % 4 == 0 else 0.12 if k % 2 else 0.1, math.sin(q) * 0.27) for k, q in enumerate(b)]; tilt = turn_of(-0.3, 0.4, 0.25)
    faces = [t for k in range(20) for t in ((k, 20 + k, (k + 1) % 20), ((k + 1) % 20, 20 + k, 20 + (k + 1) % 20))]; vv = np.array(v) @ tilt.T + np.array((2.55, 0.52, -7.7)); m.add(vv, faces, 'gold'); m.add(vv * 1.0, [(a_, c_, b_) for a_, b_, c_ in faces], 'gold')
    # bones in the rim
    for x, z, y, a, l in ((-4.75, -2.2, 0.0, 0.4, 0.95), (4.8, -6.4, 0.05, 1.9, 1.1), (3.3, -8.9, 0.1, 0.15, 0.9), (-4.7, -7.1, 0.1, 1.2, 0.9)):
        d = np.array((math.cos(a), 0.12, math.sin(a))) * l / 2; c = np.array((x, y + 0.12, z)); tube(m, [c - d, c - d * 0.5, c + d * 0.5, c + d], [0.075, 0.05, 0.05, 0.075], 'bone', 6, 0.9)
        for e in (-1, 1):
            for s in (-1, 1): p = c + d * e + np.array((-math.sin(a), 0, math.cos(a))) * 0.07 * s; turned(m, [(0.0, 0.085), (0.075, 0.045), (0.085, -0.02), (0.0, -0.085)], p, 'bone', 7, 0.9)
    # the egg's bed
    for k in range(34):
        a = k / 34 * math.tau * 3 + R.random() * .3; r = R.uniform(0.78, 1.02); y = R.uniform(0.02, 0.2); pts = [(math.cos(a + u * 0.8) * r, y + 0.06 * math.sin(u * 5 + k), -NEST['eggZ'] + math.sin(a + u * 0.8) * r) for u in (0, .33, .66, 1)]; tube(m, pts, [0.04, 0.05, 0.05, 0.03], 'wood' if k % 3 == 0 else 'straw', 4, 0.8)
    return m


def straw_heap():
    """Blades that lie on the nest's floor only while the light is worked out."""
    m = Mesh()
    for k in range(5200):
        a, q = R.random() * math.tau, math.sqrt(R.random()); x, z = math.cos(a) * q * 5.3, -4.3 + math.sin(a) * q * 5.1
        lie = math.atan2(z + 4.3, x) + math.pi / 2 + R.gauss(0, 0.65); l = R.uniform(0.25, 0.75); w = R.uniform(0.010, 0.022) * (2.4 if k % 40 == 0 else 1); y = 0.006 + 0.05 * R.random(); d = np.array((math.cos(lie), R.uniform(-.03, .03), math.sin(lie))) * l / 2; tube(m, [np.array((x, y, z)) - d, np.array((x, y + 0.012, z)), np.array((x, y, z)) + d], [w, w, w * 0.6], 'wood' if k % 40 == 0 else 'straw', 4)
    for k in range(70):
        a, q = R.random() * math.tau, math.sqrt(R.uniform(.05, 1)); turned(m, [(0.0, 0.02), (0.085, 0.02), (0.1, 0.01), (0.1, -0.012), (0.0, -0.02)], (math.cos(a) * q * 4.2, 0.05, -4.3 + math.sin(a) * q * 4.0), 'gold', 12, 1, turn_of(R.uniform(-.2, .2), 0, R.uniform(-.2, .2)))
    return m


# ------------------------------------------------------------------ stone heads
def heads():
    """The dragon's own head in stone, twice, over the lava on both sides of the glass."""
    file = WORK / 'head.npz'
    if not file.exists():
        def upper(p): return D.smax(D.hide(p), -(p[..., 2] - 2.05 + (p[..., 1] - 1.4) * 0.25), 0.05)
        def lower(p):
            a = 0.5; q = p - D.v3(0, 1.6, 2.98); y, z = q[..., 1].copy(), q[..., 2].copy(); q[..., 1] = y * math.cos(a) + z * math.sin(a); q[..., 2] = -y * math.sin(a) + z * math.cos(a); q += D.v3(0, 1.6, 2.98)
            return np.minimum(D.jaw_skin(q), D.lower_teeth(q))
        parts = [(lambda p: np.minimum(D.smin(upper(p), lower(p), 0.05), np.minimum(np.minimum(D.horns(p), D.upper_teeth(p)), D.eyes(p))), 0)]
        v, f = D.surface(parts, (-1.2, 0.4, 1.9), (1.2, 3.4, 4.35), 0.035, 4200); np.savez(file, v=v, f=f)
    z = np.load(file); v, f = z['v'].astype(float), outward(z['v'], z['f']); out = []
    for s in (-1, 1):
        m = Mesh(); q = (v - np.array((0, 1.8, 2.6))) * 2.5; a = -s * 0.62; c, d = math.cos(a), math.sin(a); q = q @ np.array([[c, 0, d], [0, 1, 0], [-d, 0, c]]).T; place = np.array((s * 9.6, 0.2, -11.0)); m.add(q + place, f, 'stone', 0.55)
        for x, dz, r, top in ((0, 0, 1.5, -1.9), (1.5, 1.2, 1.2, -1.2), (-1.4, 1.1, 1.2, -2.8), (1.6, -1.2, 1.3, 0.6), (-1.0, -1.7, 1.3, 1.4), (0.4, -2.6, 1.4, 2.8), (2.6, 0.2, 1.1, 2.0)): pillar(m, place[0] + s * x, place[2] + dz - 0.8, r, top, LAVA - 0.8, 0.2 * x, share=0.16, cap=0.3, bevel=0.12, skip=lambda nx, nz: nx * -s < -0.55 or nz < -0.75)
        out.append(m)
    return out


# ------------------------------------------------------------------ the crater
FALLS = ((-0.62, 1.7), (0.50, 1.9), (2.45, 2.0), (3.75, 1.7))      # angle (0 = away from the players, +: to the right) and half width in metres


def cave():
    m = Mesh(); cz, rx, rz = -22.0, 21.0, 41.0; r = 1.9
    P = []
    for x, z in hexes(-rx - 14, rx + 14, cz - rz - 14, cz + rz + 14, r):
        q = math.hypot(x / rx, (z - cz) / rz)
        d = (q - 1) * (rx * abs(x / rx) + rz * abs((z - cz) / rz)) / max(1e-6, abs(x / rx) + abs((z - cz) / rz))
        if -4.2 < d < 9.5: P.append((x, z, d))
    for x, z, d in P:
        a = math.atan2(x / rx, -(z - cz) / rz); fall = min(abs(((a - f + math.pi) % math.tau) - math.pi) * (rx * abs(math.cos(a)) + rz * abs(math.sin(a))) for f, _ in FALLS)
        wave = math.sin(a * 5 + 1) * 1.6 + math.sin(a * 11 + 2) * 1.1; high = LAVA + 1.2 + max(0, d + 4.2) ** 1.42 * 1.05 + wave * min(1, (d + 4) / 5) + R.uniform(-1.0, 1.3) * min(1.6, 0.5 + (d + 4) / 5)
        if d < -1.5 and R.random() < 0.35: continue
        if fall < 3.0 and d < 5.3: high = min(high, LAVA + 0.4 + max(0, d) * 0.12)
        elif fall < 2.6 and d < 8.2: high = 13.0 + 0.25 * (d - 5.3)
        ix, iz = -x / rx, -(z - cz) / rz; pillar(m, x, z, r * 0.985, high, LAVA - 0.7, 0.5236, share=1.0, bevel=0.16, skip=lambda nx, nz: nx * ix + nz * iz < -0.25)
    # wall behind the last pillars and the rim of the crater
    n = 60; prof = [(8.5, LAVA), (9.5, 12), (9, 20), (5.5, 27), (1.0, 31), (-2.0, 33.5)]; v = []
    for d, y in prof:
        for k in range(n): a = k / n * math.tau; g = d + (math.sin(a * 7) * 0.8 + math.sin(a * 13 + 1) * 0.6) * (1 if y > 0 else 0); v.append((math.sin(a) * (rx + g), y + (math.sin(a * 9 + 2) * 0.9 if y > 12 else 0), cz - math.cos(a) * (rz + g)))
    m.add(v, [t for j in range(len(prof) - 1) for k in range(n) for t in ((j * n + k, j * n + (k + 1) % n, j * n + n + k), (j * n + (k + 1) % n, j * n + n + (k + 1) % n, j * n + n + k))], 'rock', 0.6)
    return m


def fall_sheets(inset=0.0):
    """Lava that runs down the wall: x along, v = metres downwards."""
    out = []; cz, rx, rz = -22.0, 21.0, 41.0
    for a, w in FALLS:
        line = []
        for d, y in ((8.0, 14.1), (4.6, 13.5), (3.5, 12.9), (3.1, 11.0), (2.9, 7.0), (2.8, 2.0), (2.7, -3.0), (2.5, LAVA + 0.05)): line.append((math.sin(a) * (rx + d), y, cz - math.cos(a) * (rz + d)))
        side = np.array((math.cos(a) * rx, 0, math.sin(a) * rz)); side /= np.linalg.norm(side); out.append((np.array(line), side, w))
    return out


# ------------------------------------------------------------------ Blender
def b3(v): v = np.asarray(v, float); return np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1)


def shader(name):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; N, L = nt.nodes, nt.links; N.clear(); out = N.new('ShaderNodeOutputMaterial'); d = N.new('ShaderNodeBsdfDiffuse')
    geo = N.new('ShaderNodeNewGeometry')

    def noise(scale, detail=6, rough=0.6): n = N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = detail; n.inputs['Roughness'].default_value = rough; L.new(geo.outputs['Position'], n.inputs['Vector']); return n.outputs[0]

    def ramp(x, stops):
        r = N.new('ShaderNodeValToRGB'); e = r.color_ramp.elements
        while len(e) < len(stops): e.new(0.5)
        for q, (p, c) in zip(e, stops): q.position = p; q.color = (*c, 1)
        L.new(x, r.inputs[0]); return r.outputs[0]

    def mix(a, b, f=1.0, kind='MULTIPLY'): n = N.new('ShaderNodeMixRGB'); n.blend_type = kind; (L.new(f, n.inputs[0]) if not isinstance(f, float) else setattr(n.inputs[0], 'default_value', f)); L.new(a, n.inputs[1]); L.new(b, n.inputs[2]); return n.outputs[0]

    def cracks(scale, width=0.05):
        n = N.new('ShaderNodeTexVoronoi'); n.feature = 'DISTANCE_TO_EDGE'; n.inputs['Scale'].default_value = scale; w = N.new('ShaderNodeVectorMath'); w.operation = 'ADD'; w2 = N.new('ShaderNodeTexNoise'); w2.inputs['Scale'].default_value = scale * 1.5; sc = N.new('ShaderNodeVectorMath'); sc.operation = 'SCALE'; sc.inputs['Scale'].default_value = 0.35 / scale
        L.new(geo.outputs['Position'], w2.inputs['Vector']); L.new(w2.outputs[1], sc.inputs[0]); L.new(geo.outputs['Position'], w.inputs[0]); L.new(sc.outputs[0], w.inputs[1]); L.new(w.outputs[0], n.inputs['Vector']); return ramp(n.outputs[0], [(0, (.35, .3, .32)), (width, (1, 1, 1))])
    glow = {'ember': ((1.0, .27, .04), 3.2), 'lava': ((1.0, .27, .045), 5.6), 'sky': ((.40, .42, 1.0), 1.0)}
    if name in glow:
        e = N.new('ShaderNodeEmission'); e.inputs[0].default_value = (*glow[name][0], 1); e.inputs[1].default_value = glow[name][1]
        if name == 'ember': L.new(ramp(noise(0.9, 3), [(.38, (.25, .02, .0)), (.62, (1.0, .30, .04))]), e.inputs[0])
        L.new(e.outputs[0], out.inputs[0]); return m
    far = 0.35 if MODE == 'far' else 1.0
    if name in ('rock', 'rim', 'stone'):
        base = ramp(noise(0.55 * far, 5), [(.3, (.095, .085, .125)), (.5, (.150, .130, .170)), (.7, (.235, .185, .205))] if name == 'rock' else [(.3, (.24, .20, .25)), (.7, (.48, .39, .40))] if name == 'rim' else [(.3, (.21, .165, .175)), (.7, (.40, .30, .265))])
        c = mix(base, ramp(noise(5.5 * far, 8, .7), [(.25, (.55, .52, .55)), (.75, (1.3, 1.28, 1.25))])); c = mix(c, cracks(1.3 * far, .035), 0.45 if name == 'stone' or MODE == 'far' else 0.75)
    elif name == 'wood': c = mix(ramp(noise(3.2, 6), [(.3, (.115, .055, .030)), (.7, (.36, .195, .095))]), ramp(noise(19, 4), [(.3, (.6, .55, .5)), (.7, (1.25, 1.2, 1.15))]))
    elif name == 'straw': c = mix(ramp(noise(2.0, 5), [(.3, (.44, .24, .075)), (.7, (.80, .53, .19))]), ramp(noise(23, 3), [(.3, (.65, .6, .55)), (.7, (1.2, 1.2, 1.15))]))
    elif name == 'gold': c = ramp(noise(8, 3), [(.3, (.72, .36, .045)), (.7, (1.0, .72, .18))])
    else: rgb = N.new('ShaderNodeRGB'); rgb.outputs[0].default_value = (*dict(bone=(.74, .62, .46), ruby=(.72, .02, .08), jade=(.02, .55, .32))[name], 1); c = rgb.outputs[0]
    L.new(c, d.inputs[0]); b = N.new('ShaderNodeBump'); b.inputs['Strength'].default_value = 0.55; b.inputs['Distance'].default_value = 0.05 / far; L.new(noise(4.2 * far, 8, .65), b.inputs['Height']); L.new(b.outputs[0], d.inputs['Normal']); L.new(d.outputs[0], out.inputs[0]); return m


def put(name, v, f, mats, uv=None, smooth=None):
    me = bpy.data.meshes.new(name); me.from_pydata(b3(v).tolist(), [], np.asarray(f).tolist())
    for k in MATS: me.materials.append(SHADE[k])
    me.polygons.foreach_set('material_index', np.asarray(mats, np.int32)); me.polygons.foreach_set('use_smooth', np.asarray(smooth if smooth is not None else np.zeros(len(f), bool)))
    if uv is not None: u = me.uv_layers.new(name='UV'); u.data.foreach_set('uv', np.asarray(uv, F)[np.asarray(f).ravel()].ravel())
    me.update(); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o


SMOOTH = [MATS.index(k) for k in ('stone', 'wood', 'straw', 'bone')]


def shift(m, by): v, f, k, s = m.arrays(); return v + np.array(by), f, k, s


def write(name, meshes):
    out, views, accs, nodes, ms = bytearray(), [], [], [], []

    def add(x, kind, target, norm=False, bounds=False):
        while len(out) % 4: out.append(0)
        x = np.ascontiguousarray(x); extra = {}
        if target == 34962 and x.shape[1] * x.itemsize % 4: x = np.concatenate([x, np.zeros((len(x), 1), x.dtype)], 1); extra = dict(byteStride=x.shape[1] * x.itemsize)
        views.append(dict(buffer=0, byteOffset=len(out), byteLength=x.nbytes, target=target, **extra)); out.extend(x.tobytes())
        a = dict(bufferView=len(views) - 1, componentType={'uint16': 5123, 'uint32': 5125, 'float32': 5126}[x.dtype.name], count=x.size if kind == 'SCALAR' else len(x), type=kind)
        if norm: a['normalized'] = True
        if bounds: a.update(min=x.min(0).tolist(), max=x.max(0).tolist())
        accs.append(a); return len(accs) - 1
    for n, v, f, uv in meshes:
        at = dict(POSITION=add(v.astype(F), 'VEC3', 34962, bounds=True), TEXCOORD_0=add(np.round(np.clip(uv, 0, 1) * 65535).astype(np.uint16), 'VEC2', 34962, True))
        ms.append(dict(name=n, primitives=[dict(attributes=at, indices=add(f.ravel().astype(np.uint16 if len(v) < 65536 else np.uint32), 'SCALAR', 34963))])); nodes.append(dict(name=n, mesh=len(ms) - 1)); print(n, len(f), 'triangles', len(v), 'points')
    doc = dict(asset=dict(version='2.0', generator='tools/games/dragon/volcano.py'), extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'], scene=0, scenes=[dict(nodes=list(range(len(nodes))))], nodes=nodes, meshes=ms, accessors=accs, bufferViews=views, buffers=[dict(byteLength=len(out))])
    js = json.dumps(doc, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4); out += b'\0' * (-len(out) % 4)
    (OUT / f'{name}.glb').write_bytes(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(out)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(out), 0x004E4942) + out)


bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene; scene.render.engine = 'CYCLES'; scene.cycles.device = 'CPU'; scene.cycles.max_bounces = 5; scene.cycles.diffuse_bounces = 4; scene.render.threads_mode = 'FIXED'; scene.render.threads = 4
SHADE = {k: shader(k) for k in MATS}
w = bpy.data.worlds.new('w'); scene.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.03, .02, .04, 1)


def lights():
    # the lake
    put('lake', [(-34, LAVA, 26), (34, LAVA, 26), (34, LAVA, -72), (-34, LAVA, -72)], [(0, 1, 2), (0, 2, 3)], [MATS.index('lava')] * 2)
    for line, side, wd in fall_sheets(): n = len(line); put('fall', np.concatenate([line - side * wd, line + side * wd]), [t for i in range(n - 1) for t in ((i, i + 1, n + i), (n + i, i + 1, n + i + 1))], [MATS.index('lava')] * (2 * n - 2))
    # daylight through the crater's mouth, cool against the lava, and a warm key from the front left that gives the shapes a side
    for kind, at, to, power, tone, size in (('AREA', (0, -22, 31), (0, -22, 0), 9500, (.42, .52, 1.0), 24), ('AREA', (-16, -2, 22), (0, -14, 0), 5200, (.86, .80, .95), 8)):
        l = bpy.data.lights.new('l', kind); l.energy = power * 1.6; l.color = tone; l.size = size; o = bpy.data.objects.new('l', l); from mathutils import Vector as V; at = (at[0], -at[1], at[2]); to = (to[0], -to[1], to[2]); o.location = at; o.rotation_euler = (V(to) - V(at)).to_track_quat('-Z', 'Y').to_euler(); scene.collection.objects.link(o)
    # the egg shines on its bed
    l = bpy.data.lights.new('egg', 'POINT'); l.energy = 260; l.color = (1, .72, .28); l.shadow_soft_size = 0.7; o = bpy.data.objects.new('egg', l); o.location = (0, -(EDGE - NEST['eggZ']), 1.3); scene.collection.objects.link(o)


START_M, NEST_M, HEADS, CAVE = ledge(), nest(), heads(), cave()
parts = {'start': shift(START_M, (0, 0, 0)), 'nest': shift(NEST_M, (0, 0, EDGE)), 'headL': HEADS[0].arrays(), 'headR': HEADS[1].arrays(), 'cave': CAVE.arrays()}
near = ['start', 'nest', 'headL', 'headR']; lights()
print({k: len(p[1]) for k, p in parts.items()})

if MODE == 'look':
    for n, (v, f, k, s) in parts.items(): put(n, v, f, k, smooth=np.isin(k, SMOOTH))
    v, f, k, _ = shift(straw_heap(), (0, 0, EDGE)); put('heap', v, f, k)
    from mathutils import Vector as V
    a = [float(x) for x in ARGS[2:8]] or [0, 5.2, 13.5, 0, 0, -12]; cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); cam.data.lens = 24; cam.location = (a[0], -a[2], a[1]); cam.rotation_euler = (V((a[3], -a[5], a[4])) - cam.location).to_track_quat('-Z', 'Y').to_euler(); scene.collection.objects.link(cam); scene.camera = cam
    scene.render.resolution_x, scene.render.resolution_y = 840, 560; scene.cycles.samples = 14; scene.cycles.use_denoising = True; scene.render.filepath = str(WORK / 'look.png'); bpy.ops.render.render(write_still=True); print('look', round(time.time() - T0)); sys.exit()

SIZE = 2048; mine = near if MODE == 'near' else ['cave']
for n in parts:
    if n not in mine: v, f, k, s = parts[n]; put(n, v, f, k, smooth=np.isin(k, SMOOTH))


def soup(p):
    v, f, k, s = p; smooth = np.isin(k, SMOOTH); corner = f.ravel(); s3 = np.repeat(s, 3); fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); fn /= np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-9)
    n3 = np.where(np.repeat(smooth, 3)[:, None], 0, np.repeat(fn, 3, 0)); q = np.round(np.concatenate([v[corner], n3, s3[:, None], np.repeat(smooth, 3)[:, None]], 1), 3); _, first, idx = np.unique(q, axis=0, return_index=True, return_inverse=True)
    return v[corner[first]], idx.reshape(-1, 3), k, np.sqrt(s3[first])


S = [soup(parts[n]) for n in mine]; texel = 0.0; t1 = time.time()
total = sum(float((np.linalg.norm(np.cross((v * s[:, None])[f[:, 1]] - (v * s[:, None])[f[:, 0]], (v * s[:, None])[f[:, 2]] - (v * s[:, None])[f[:, 0]]), axis=1) / 2).sum()) for v, f, k, s in S); texel = math.sqrt(SIZE * SIZE * 0.78 / total)
while True:
    atlas = xatlas.Atlas(); [atlas.add_mesh((v * s[:, None]).astype(F), f.astype(np.uint32)) for v, f, k, s in S]; c = xatlas.ChartOptions(); c.max_iterations = 1; o = xatlas.PackOptions(); o.resolution = SIZE; o.padding = 3; o.texels_per_unit = texel; o.bilinear = True; atlas.generate(c, o)
    print('picture', atlas.width, atlas.height, atlas.atlas_count, 'texels a metre', round(texel, 1), round(time.time() - t1), 's')
    if atlas.atlas_count == 1 and max(atlas.width, atlas.height) <= SIZE: break
    texel *= 0.94
final, obs = [], []
for i, n in enumerate(mine):
    v, f, k, _ = S[i]; m, t, uv = atlas[i]; uv = uv * np.array((atlas.width, atlas.height)) / SIZE; final.append((n, v[m], t, uv))
# one object for all: a second one would write its margins over the first one's islands
base_ = np.cumsum([0] + [len(q[1]) for q in final]); kinds = np.concatenate([s_[2] for s_ in S])
obs = [put('all', np.concatenate([q[1] for q in final]), np.concatenate([q[2] + base_[i] for i, q in enumerate(final)]), kinds, np.concatenate([q[3] for q in final]), np.isin(kinds, SMOOTH))]
img = bpy.data.images.new('b', SIZE, SIZE, float_buffer=True); half = bpy.data.images.new('h', SIZE // 2, SIZE // 2, float_buffer=True)
heap = None
if MODE == 'near': v, f, k, _ = shift(straw_heap(), (0, 0, EDGE)); heap = put('heap', v, f, k); heap.hide_render = True


def bake(image, kind, samples, clear=True, margin=4, **kw):
    for k in MATS:
        nt = SHADE[k].node_tree; t = nt.nodes.get('to') or nt.nodes.new('ShaderNodeTexImage'); t.name = 'to'; t.image = image; nt.nodes.active = t
    scene.cycles.samples = samples; t = time.time(); bpy.ops.object.bake(type='DIFFUSE', pass_filter=kind, margin=margin, margin_type='EXTEND', use_clear=clear, **kw); n = image.size[0]; px = np.empty(n * n * 4, F); image.pixels.foreach_get(px); print(kind, n, round(time.time() - t), 's'); return px.reshape(n, n, 4)[..., :3].copy()


def choose(objs): bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in objs]; bpy.context.view_layer.objects.active = objs[-1]


samples = int(ARGS[2]) if len(ARGS) > 2 else 96
choose(obs); col = bake(img, {'COLOR'}, 6)
# for the light the pattern of a surface does not matter, only how bright it is as a whole: many times faster
for k_, c_ in dict(rock=(.15, .13, .17), rim=(.35, .29, .32), stone=(.30, .23, .22), wood=(.22, .12, .06), straw=(.60, .38, .13), gold=(.85, .54, .11)).items():
    nt = SHADE[k_].node_tree; d = nt.nodes['Diffuse BSDF']; nt.links.remove(d.inputs[0].links[0]); d.inputs[0].default_value = (*c_, 1)
if heap: heap.hide_render = True
lit = bake(half, {'DIRECT', 'INDIRECT'}, samples, margin=3)
if heap:
    # the floor of the nest takes colour and light of the heap that lies on it
    v, f, k, _ = S[mine.index('nest')]; m, t, uv = atlas[mine.index('nest')]; uv = uv * np.array((atlas.width, atlas.height)) / SIZE
    floor = put('floor', v[m], t[(k == MATS.index('straw')) & (v[m][t][:, :, 1].max(1) < 1e-6)], k[(k == MATS.index('straw')) & (v[m][t][:, :, 1].max(1) < 1e-6)], uv); heap.hide_render = False
    only = np.zeros((SIZE, SIZE), bool); kw = dict(use_selected_to_active=True, cage_extrusion=0.16, max_ray_distance=0.4); choose([heap, floor]); a = bake(img, {'COLOR'}, 6, margin=2, **kw); b = bake(img, {'DIRECT', 'INDIRECT'}, samples // 2, margin=2, **kw)
    floor.hide_render = True; mask = (a.sum(-1) > 1e-4)
else: mask = None


def smooth_light(a, r=2, near_=1.4, alike=.25):
    g = np.log(a + .02); out = np.zeros_like(a); wsum = np.zeros(a.shape[:2] + (1,), F)
    for dy in range(-r, r + 1):
        for dx in range(-r, r + 1): q = np.roll(a, (dy, dx), (0, 1)); far = ((np.roll(g, (dy, dx), (0, 1)) - g) ** 2).sum(-1, keepdims=True); w_ = np.exp(-(dx * dx + dy * dy) / (2 * near_ * near_) - far / (2 * alike * alike)); out += q * w_; wsum += w_
    return out / wsum


lit = smooth_light(smooth_light(lit)); lit = np.stack([ndimage.zoom(lit[..., c_], 2, order=1) for c_ in range(3)], -1)
pic = col * lit
if mask is not None: b = smooth_light(b, 1, 1.0, .3); pic = np.where(mask[..., None], a * b, pic)
print('light: ', np.percentile(pic, (50, 90, 99, 99.9)).round(3))
np.save(WORK / f'{MODE}.npy', pic.astype(np.float16)); RANGE = 1.6
x = np.clip(pic / RANGE, 0, 1); srgb = np.where(x <= .0031308, x * 12.92, 1.055 * np.maximum(x, 1e-9) ** (1 / 2.4) - .055)
Image.fromarray((srgb * 255 + .5).astype(np.uint8)).save(OUT / f'{MODE}.jpg', quality=84, optimize=True)
# the nest is written with its front edge at z = 0
write(MODE, [(n, v - (np.array((0, 0, EDGE)) if n == 'nest' else 0), f, uv) for n, v, f, uv in final])
print(MODE, 'done in', round(time.time() - T0), 's', {p.name: p.stat().st_size // 1024 for p in OUT.iterdir()})
