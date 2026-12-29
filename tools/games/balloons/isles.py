"""
Balon Savaşı: the isles in the sky, made here from numbers (no foreign model or picture), with their light baked in Cycles (docs/BALLOONS.md).
  node tools/games/balloons/measures.mjs > <work>/measures.json
  python tools/games/balloons/isles.py <work> <repository> [preview|bake] [samples]     (Python with bpy 5, numpy, pillow)
The measures are the engine's own (`engine/isles.ts`). Every isle is one mesh round its own middle (they move): colours in the corners, a pattern in metres
(uv 0: `detail.jpg`), light in uv 1: for the ground a place in `light.jpg` (red = the sun, green = the sky), for all else the two values themselves, the sun's
with 2 added; so that the game can make any hour of the day of it.
Meshes: isle0..12, far (the isles all around), sails (wind mills), water; `plants` = points for grass, flowers and leaves: colour = sun, kind, size.
Blender: x right, y into the picture, z up; the game: x, z = -y.
"""
import bpy, bmesh, json, math, os, sys, time
import mathutils
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
W, REPO, MODE = sys.argv[1], sys.argv[2], (sys.argv[3] if len(sys.argv) > 3 else 'preview'); SAMPLES = int(sys.argv[4]) if len(sys.argv) > 4 else 64
OUT = f'{REPO}/assets/games/balloons'; os.makedirs(OUT, exist_ok=True); t0 = time.time()
M = json.load(open(f'{W}/measures.json')); rng = np.random.default_rng(7)
SUN = mathutils.Vector((.45, -.6, .66)).normalized()
lin = lambda h: np.array([((int(h[i:i + 2], 16) / 255 + .055) / 1.055) ** 2.4 if int(h[i:i + 2], 16) > 10 else int(h[i:i + 2], 16) / 255 / 12.92 for i in (1, 3, 5)])
C = {k: lin(v) for k, v in dict(grass='#7CC63F', grass2='#5FAE38', grass3='#A6DA55', rock='#B08D78', rock2='#8C6C66', rock3='#D0AE90', earth='#8A5A3C', path='#E9D3A2', path2='#CDB07C', wood='#B8763F', wood2='#8F5528', white='#F6EFE2', stone='#D8D2C6', stone2='#A9A4A6', yellow='#FFC21A', purple='#7A3EF0', red='#F0503C', roof='#E8573F', roof2='#3E8FE0', leaf='#4FA53A', leaf2='#7CC344', pink='#F59AC0', gold='#E9B23C', water='#58C8E8', dark='#4A3A44', rope='#E8D6A8').items()}

# ------------------------------------------------------------------ noise
G = rng.random((64, 64, 64))
def noise(p, s):
    p = np.asarray(p, float) * s; i = np.floor(p).astype(int); f = p - i; f = f * f * (3 - 2 * f); r = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1): r = r + G[(i[..., 0] + a) % 64, (i[..., 1] + b) % 64, (i[..., 2] + c) % 64] * (f[..., 0] if a else 1 - f[..., 0]) * (f[..., 1] if b else 1 - f[..., 1]) * (f[..., 2] if c else 1 - f[..., 2])
    return r * 2 - 1
mix = lambda a, b, t: a + (b - a) * t

class Shape:
    """Corners are shared inside one part; every corner of a face carries colour and pattern: how much it is grass (1) or rock (0)."""
    def __init__(s): s.v, s.f, s.c, s.k, s.smooth, s.pic = [], [], [], [], [], []
    def add(s, v, f, color, kind=.5, smooth=False, pic=-1):
        n = len(s.v); v = [tuple(map(float, p)) for p in v]; s.v += v; s.f += [tuple(i + n for i in q) for q in f]; s.smooth += [smooth] * len(f); s.pic += [pic] * len(f)
        color = np.asarray(color, float); s.c += list(np.broadcast_to(color, (len(v), 3))); s.k += list(np.broadcast_to(kind, (len(v),)))
    def box(s, lo, hi, color, yaw=0, to=(0, 0, 0), tilt=0):
        p = np.array([(x, y, z) for z in (lo[2], hi[2]) for x, y in ((lo[0], lo[1]), (hi[0], lo[1]), (hi[0], hi[1]), (lo[0], hi[1]))], float)
        if tilt: c, q = math.cos(tilt), math.sin(tilt); p = np.stack([p[:, 0], p[:, 1] * c - p[:, 2] * q, p[:, 1] * q + p[:, 2] * c], 1)
        c, q = math.cos(yaw), math.sin(yaw); p = np.stack([p[:, 0] * c - p[:, 1] * q + to[0], p[:, 0] * q + p[:, 1] * c + to[1], p[:, 2] + to[2]], 1)
        s.add(p, [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], color)
    def tube(s, a, b, r0, r1, color, n=8, smooth=True, cap=True):
        a, b = np.array(a, float), np.array(b, float); d = (b - a) / np.linalg.norm(b - a); u = np.cross(d, (0, 0, 1) if abs(d[2]) < .9 else (1, 0, 0)); u /= np.linalg.norm(u); w = np.cross(d, u)
        ring = lambda o, r: [o + (u * math.cos(t) + w * math.sin(t)) * r for t in np.arange(n) / n * math.tau]
        s.add(ring(a, r0) + ring(b, r1), [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], color, smooth=smooth)
        if cap: s.add(ring(b, r1), [tuple(range(n))], color); s.add(ring(a, r0), [tuple(range(n))[::-1]], color)
    def lathe(s, at, prof, n, color, smooth=True, kind=.5, stripes=None, pic=-1):
        v = [(at[0] + r * math.cos(t), at[1] + r * math.sin(t), at[2] + z) for r, z in prof for t in np.arange(n) / n * math.tau]
        for i in range(n):
            f = [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(len(prof) - 1)]
            if stripes: s.add([v[q] for h in f for q in h], [tuple(range(k * 4, k * 4 + 4)) for k in range(len(f))], stripes[i * len(stripes) // n], kind, smooth, pic)
        if not stripes: s.add(v, [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(len(prof) - 1) for i in range(n)], color, kind, smooth)
    def ball(s, at, r, color, sub=2, bump=0, squash=1, kind=.5, smooth=True, low=None):
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1); v = np.array([q.co for q in bm.verts]); f = [tuple(q.index for q in g.verts) for g in bm.faces]; bm.free()
        if bump: v *= (1 + bump * noise(v + np.array(at), 1.7))[:, None]
        c = np.broadcast_to(np.asarray(color, float), (len(v), 3)) if low is None else mix(np.asarray(low)[None], np.asarray(color)[None], np.clip(v[:, 2:3] * .6 + .5, 0, 1))
        v = v * np.array([r, r, r * squash]) + np.array(at); s.add(v, f, c, kind, smooth)
rock = lambda r, deep, down: r * (.25 * max(0, 1 - down / deep) + .75 * math.sqrt(max(0, 1 - down / deep)))
DISCS = []  # every round piece of ground: middle, radius, how much of the picture it deserves
def disc(x, y, r, share=1): DISCS.append((x, y, r, share)); return len(DISCS) - 1
plants = []  # x, y, z, sun, kind (0 grass, 1 flower, 2 leaves, 3 ivy), size, isle
shapes, water = {}, Shape()

def isle(s, r, deep, seed, streams=(), paths=(), at=(0, 0, 0), step=.75):
    """The green top with its overhanging edge, and the rock below. Flat where people walk."""
    at = np.array(at, float); n = max(18, int(math.tau * r / step)); off = np.array([seed * 7.3, seed * 3.1, 0]); ang = np.arange(n) / n * math.tau
    rings = max(3, int(r / step)); v, c, k = [(0, 0, 0)], [], []
    for j in range(1, rings + 1): v += [(r * j / rings * math.cos(t), r * j / rings * math.sin(t), 0) for t in ang]
    v = np.array(v); q = noise(v + off, .33); h = noise(v + off, 1.1); c = mix(C['grass2'], C['grass'], np.clip(q[:, None] * .9 + .6, 0, 1)); c = mix(c, C['grass3'], np.clip(h[:, None] * .8 - .1, 0, .7)); k = np.ones(len(v))
    for (x0, y0), (x1, y1), w in paths:
        d = np.array([x1 - x0, y1 - y0]); l = np.clip(((v[:, 0] - x0) * d[0] + (v[:, 1] - y0) * d[1]) / (d @ d), 0, 1); e = np.hypot(v[:, 0] - x0 - l * d[0], v[:, 1] - y0 - l * d[1]) + h * .35
        t = np.clip((w - e) / .5, 0, 1); c = mix(c, mix(C['path2'], C['path'], np.clip(q[:, None] + .5, 0, 1)), t[:, None]); k = k * (1 - .5 * t)
    f = [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)] + [(1 + (j - 1) * n + i, 1 + j * n + i, 1 + j * n + (i + 1) % n, 1 + (j - 1) * n + (i + 1) % n) for j in range(1, rings) for i in range(n)]
    s.add(v + at, f, c, k, True, disc(at[0], at[1], r, 1 if step < 1 else .3))
    # the edge of grass that hangs over, with tongues
    m = n * (2 if step < 1 else 3); a2 = np.arange(m) / m * math.tau; tongue = np.array([.34 + .3 * max(0, noise(np.array([math.cos(t) * r, math.sin(t) * r, seed]), .9)) + (.34 if i % 4 == 0 else .16 if i % 2 == 0 else 0) * rng.uniform(.4, 1) for i, t in enumerate(a2)])
    rows = [(r, 0, 0), (r + .13, -.05, 0), (r + .2, -.18, 0), (r + .16, 0, .75), (r + .02, 0, 1)]; v, c = [], []
    for j, (R, z, u) in enumerate(rows):
        for i, t in enumerate(a2): v.append((R * math.cos(t), R * math.sin(t), z if not u else -.18 - tongue[i] * u)); c.append(mix(C['grass'], C['grass2'], min(1, j * .28)) * (1.12 if j == 1 else 1))
    s.add(np.array(v) + at, [(j * m + i, (j + 1) * m + i, (j + 1) * m + (i + 1) % m, j * m + (i + 1) % m) for j in range(len(rows) - 1) for i in range(m)], c, 1, True)
    # rock: big flat faces, in layers
    big = max(1, step / .75); seg = max(14, int(math.tau * r / 1.15 / big)); lay = max(6, int(deep / .95 / big)); v, c = [], []; ridge = np.array([1 + .13 * noise(np.array([math.cos(t) * 2.2, math.sin(t) * 2.2, seed * 3.3]), 1.4) for t in np.arange(seg) / seg * math.tau])
    for j in range(lay + 1):
        d = .12 + (deep * 1.02 - .12) * (j / lay) ** 1.15; R = rock(r, deep * 1.06, d) - (.18 if j == 0 else 0); shelf = 1 + (.05 if j % 3 == 1 else -.045 if j % 3 == 2 else 0)
        for i in range(seg):
            t = (i + (.5 if j % 2 else 0) + rng.uniform(-.2, .2)) / seg * math.tau; g = R * mix(1, ridge[i], min(1, j / 2)) * shelf * (1 + rng.uniform(-.05, .05) * min(1, j)); z = -d + rng.uniform(-.22, .22) * (0 < j < lay)
            v.append((g * math.cos(t), g * math.sin(t), z))
    faces = []
    for j in range(lay):
        for i in range(seg):
            a, b, e, h_ = j * seg + i, j * seg + (i + 1) % seg, (j + 1) * seg + i, (j + 1) * seg + (i + 1) % seg
            faces += [(a, e, b), (b, e, h_)] if j % 2 else [(a, e, h_), (a, h_, b)]
    v = np.array(v)
    for q in faces + [tuple(lay * seg + i for i in range(seg))[::-1]]:  # every face its own colour, a little of the next layer's
        z = v[list(q), 2].mean(); band = .5 + .5 * math.sin(z * 2.1 + noise(v[q[0]] + off, .5) * 2.5); col = mix(C['rock2'], C['rock'], band); col = mix(col, C['rock3'], max(0, rng.normal(0, .3)) * .8); col = mix(C['earth'], col, min(1, max(0, -z - .1) / 1.0)); col = mix(col, C['rock2'] * .8, max(0, -z / deep - .5))
        s.add(v[list(q)] + at, [tuple(range(len(q)))], col, 0)
def grow(i, r, n, free=lambda x, y: True, z=0, at=(0, 0)):
    for _ in range(n):
        a, d = rng.uniform(0, math.tau), r * math.sqrt(rng.uniform(0, 1)); x, y = d * math.cos(a), d * math.sin(a)
        if not free(x, y): continue
        flower = noise(np.array([x + i * 9, y, 5.]), .45) > .32 and rng.random() < .55; plants.append([x + at[0], y + at[1], z, 1, 1 if flower else 0, rng.uniform(.75, 1.25), i])
    for t in np.arange(0, math.tau, .55 / r):  # the edge is thick with it
        d = r - rng.uniform(.0, .35); x, y = d * math.cos(t), d * math.sin(t)
        if free(x, y): plants.append([x + at[0], y + at[1], z, 1, 0, rng.uniform(.9, 1.5), i])
    for _ in range(int(r * 2.6)): t = rng.uniform(0, math.tau); plants.append([(r + .16) * math.cos(t) + at[0], (r + .16) * math.sin(t) + at[1], z - .25, 1, 3, rng.uniform(.7, 1.6), i])
def tree(s, x, y, i, h=4.2, z=0, pink=False):
    p = [np.array([x, y, z - .1])]
    for j in range(1, 5): p.append(np.array([x + rng.normal(0, .06) * j, y + rng.normal(0, .06) * j, z + h * .62 * j / 4]))
    n = 8; ring = lambda j: [p[j] + np.array([math.cos(t), math.sin(t), 0]) * (.27 - j * .035) for t in np.arange(n) / n * math.tau]
    s.add([q for j in range(5) for q in ring(j)], [(j * n + k, j * n + (k + 1) % n, (j + 1) * n + (k + 1) % n, (j + 1) * n + k) for j in range(4) for k in range(n)], C['wood2'], .3, True)
    for a in range(5): t = a * math.tau / 5 + .4; s.tube((x + math.cos(t) * .2, y + math.sin(t) * .2, z + .18), (x + math.cos(t) * .5, y + math.sin(t) * .5, z - .05), .11, .05, C['wood2'], 6, cap=False)
    top = p[-1]; a, b = (C['leaf'] * .55, C['leaf']) if not pink else (C['pink'] * .5, C['pink'] * .8)
    for k in range(7):
        t = k * 2.4; d = 0 if k == 0 else rng.uniform(.65, .95); c = top + np.array([math.cos(t) * d, math.sin(t) * d, h * (.26 if k == 0 else rng.uniform(.04, .22))]); r = 1.05 if k == 0 else rng.uniform(.62, .85); s.ball(c, r * .84, b, 1 if i > 90 else 2, .16, .86, low=a)
        for _ in range(int(15 * r * r + 6) if i < 90 else 4):
            u = rng.normal(size=3); u /= np.linalg.norm(u)
            if u[2] < -.45: continue
            q = c + u * r * np.array([1, 1, .86]) * .92; plants.append([*q, 1 if not pink else 2, 2, rng.uniform(.8, 1.2), i])
def stone(s, x, y, r, h, i): 
    s.ball((x, y, h * .36), r * 1.06, C['rock3'], 2, .16, h * .62 / r, smooth=False, kind=0, low=C['rock2'])
def crate(s, x, y, r, h):
    w = r * .8
    for k, (dx, dy, yaw, z) in enumerate(((0, 0, .3, 0),)):
        s.box((-w, -w, 0), (w, w, h), C['wood'], yaw, (x, y, z)); e = .09
        for a in (-1, 1):
            for b in (-1, 1): s.box((a * w - e, b * w - e, -.0), (a * w + e, b * w + e, h + .03), C['wood2'], yaw, (x, y, z))
        for z0 in (0, h - .14):
            for q in range(4): s.box((-w - .04, -w - .06, z0), (w + .04, -w + .02, z0 + .16), C['wood2'], yaw + q * math.pi / 2, (x, y, z))
def fence(s, a, b, color):
    a, b = np.array(a, float), np.array(b, float); l = np.linalg.norm(b - a); n = max(1, round(l / 1.1)); d = (b - a) / l; yaw = math.atan2(d[1], d[0])
    for i in range(n + 1): p = a + d * l * i / n; s.box((-.07, -.07, 0), (.07, .07, .62), color, yaw, p); s.ball(p + np.array([0, 0, .66]), .1, C['gold'], 1)
    for z in (.26, .48): s.box((0, -.035, z), (l, .035, z + .08), color, yaw, a)
def balloons(s, x, y, z, colors, r, h, knot=(0, 0, 0)):
    for k, c in enumerate(colors):
        t = k * math.tau / max(1, len(colors)) + .5; d = r * 1.02 if len(colors) > 1 else 0; p = (x + math.cos(t) * d, y + math.sin(t) * d, z + h + (k % 2) * r * .5)
        s.lathe(p, [(.001, -1.28 * r), (.09 * r, -1.22 * r), (.05 * r, -1.14 * r), (.34 * r, -.95 * r), (.74 * r, -.5 * r), (.96 * r, 0), (.98 * r, .3 * r), (.82 * r, .72 * r), (.5 * r, .98 * r), (.001, 1.1 * r)], 16, c); s.tube((x, y, z), (p[0], p[1], p[2] - 1.25 * r), .02, .02, C['white'], 4, cap=False)

I = M['isles']
for i, q in enumerate(I):
    s = shapes[f'isle{i}'] = Shape(); r, side = q['r'], -1 if (q['z'] < 0 or (q['z'] == 0 and q['x'] > 0)) else 1   # the second of a pair is the first one, turned round
    stones = [(o['x'], -o['z'], o['r'], o['h']) for o in M['stones'] if o['on'] == i]; clear = lambda x, y, st=stones, e=.35: all(math.hypot(x - a, y - b) > c + e for a, b, c, _ in st)
    turn = lambda x, y, k=side: (x * -k, y * -k)
    if q['kind'] in ('bridge', 'lift'):
        if q['kind'] == 'bridge':
            hx, hy = q['hx'], q['hz']; n = 13
            for k in range(n): y = -hy + (k + .5) * 2 * hy / n; s.box((-hx - rng.uniform(0, .1), -hy / n + .03, -.16), (hx + rng.uniform(0, .1), hy / n - .03, 0), mix(C['wood'], C['wood2'], rng.uniform(0, .55)) * rng.uniform(.9, 1.25), rng.normal(0, .012), (0, y, 0))
            for x in (-1, 1): s.box((x * hx * .72 - .11, -hy + .1, -.36), (x * hx * .72 + .11, hy - .1, -.16), C['wood2'])
            for x in (-1, 1):
                for y in (-1, 1): p = (x * (hx + .02), y * (hy - .25), 0); s.tube((p[0], p[1], -.3), (p[0], p[1], .8), .09, .075, C['wood2'], 8); s.ball((p[0], p[1], .84), .12, C['gold'], 1); balloons(s, p[0], p[1], .82, [C['red'] if x * y > 0 else C['white']], .42, 1.9)
                for k in range(8): u, w = -1 + k / 4, -1 + (k + 1) / 4; g = lambda t: .72 - .34 * (1 - t * t); s.tube((x * (hx + .02), u * (hy - .25), g(u)), (x * (hx + .02), w * (hy - .25), g(w)), .03, .03, C['rope'], 5, cap=False)
        else:
            s.lathe((0, 0, 0), [(r - .3, 0), (.001, 0)], 28, None, False, stripes=[C['white'], C['red']] * 7, pic=disc(0, 0, r)); s.lathe((0, 0, 0), [(.001, -1.0), (.35, -1.0), (.5, -.5), (r - .5, -.42), (r + .02, -.3), (r + .1, -.1), (r + .06, .04), (r - .3, .04), (r - .3, 0)], 28, C['gold'])
            for k in range(10): t = k * math.tau / 10; s.ball(((r + .08) * math.cos(t), (r + .08) * math.sin(t), -.12), .07, C['white'], 1)
        continue
    kind = q['kind']; paths = []
    if kind == 'heart': paths = [((0, -r), (0, r), 1.15), ((-r * .72, -r * .55), (r * .72, r * .55), .9), ((-.01, 0), (.01, 0), 3.2)]
    elif kind == 'home': paths = [((0, 0), turn(0, -r)), ((0, 0), turn(r * .7, -r * .7))]; paths = [(a, b, 1.0) for a, b in paths] + [((-.01, 0), (.01, 0), 2.6)]
    elif kind == 'side': paths = [((0, 0), (-r if q['x'] > 0 else r, 0), .8), ((-.01, 0), (.01, 0), 1.6)]
    else: paths = [((-.01, 0), (.01, 0), 1.3)]
    isle(s, r, q['deep'], i + 1 if side < 0 else i, paths=paths); trod = lambda x, y, ps=paths, st=stones: clear(x, y) and all((lambda t: math.hypot(x - a[0] - t * (b[0] - a[0]), y - a[1] - t * (b[1] - a[1])))(min(1, max(0, ((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / ((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2)))) > w - .1 for a, b, w in ps)
    grow(i, r - .15, int(r * r * 3.1), trod)
    for k, (x, y, R, h) in enumerate(stones):
        if h > 3: tree(s, x, y, i, 4.4, pink=kind == 'side')
        elif R > 1.5:   # the fountain
            s.lathe((x, y, 0), [(R + .12, 0), (R + .12, .16), (R, .2), (R, .62), (R + .14, .66), (R + .14, .86), (R - .14, .86), (R - .2, .6), (R - .2, .3)], 24, C['stone']); s.lathe((x, y, 0), [(.42, .3), (.3, .62), (.22, 1.1), (.3, 1.4), (.95, 1.62), (1.02, 1.74), (.92, 1.76), (.2, 1.6), (.13, 2.0), (.001, 2.1)], 20, C['stone']); s.ball((x, y, 2.2), .2, C['gold'], 2)
            for w, (rr, zz) in enumerate(((R - .15, .7), (.9, 1.7))): water.lathe((x, y, 0), [(.12, zz), (rr, zz)], 24, (0, w, 1))
            water.lathe((x, y, 0), [(.98, 1.72), (1.12, 1.5), (1.2, .72)], 24, (1, 0, 1))
        elif h < 1.05 or kind == 'side': crate(s, x, y, R, h)
        else: stone(s, x, y, R, h, i)
    if kind == 'heart':
        for a in (0, math.pi):   # a brook to both edges, and over them
            c = lambda d, w: [(d * math.cos(a) - w * math.sin(a), d * math.sin(a) + w * math.cos(a))][0]
            for k in range(8): d0, d1 = R0 + (r + .1 - R0) * k / 8 if (R0 := 1.8) else 0, 1.8 + (r + .1 - 1.8) * (k + 1) / 8; w = lambda d: .42 + .07 * math.sin(d * 3); water.add([(*c(d0, -w(d0)), .025), (*c(d1, -w(d1)), .025), (*c(d1, w(d1)), .025), (*c(d0, w(d0)), .025)], [(0, 1, 2, 3)], [(1, d0 / 3, 0), (1, d1 / 3, 0), (1, d1 / 3, 1), (1, d0 / 3, 1)])
            for k in range(16): d = 1.95 + k * .5; [s.ball((*c(d + rng.uniform(-.1, .1), e * (.6 + rng.uniform(0, .1))), .0), rng.uniform(.11, .2), mix(C['stone'], C['stone2'], rng.random()), 1, .2, .55, kind=0, smooth=False) for e in (-1, 1) if d < r - .2]
            fall = [(r + .1, .025), (r + .3, -.05), (r + .42, -.5), (r + .5, -2), (r + .56, -5), (r + .6, -9), (r + .62, -13)]
            for (d0, z0), (d1, z1) in zip(fall, fall[1:]): w0, w1 = .45 + min(.5, -z0 * .06), .45 + min(.5, -z1 * .06); water.add([(*c(d0, -w0), z0), (*c(d1, -w1), z1), (*c(d1, w1), z1), (*c(d0, w0), z0)], [(0, 1, 2, 3)], [(2, -z0 / 3, 0), (2, -z1 / 3, 0), (2, -z1 / 3, 1), (2, -z0 / 3, 1)])
    if kind == 'home':
        team = C['yellow'] if q['z'] < 0 else C['purple']; k = 1 if q['z'] < 0 else -1   # behind it (Blender +y for the yellow) a little isle with the mast of the team
        at = (0, k * (r + 3.1), .9); isle(s, 1.7, 3.2, i + 9, at=at, step=.6); grow(i, 1.6, 10, z=at[2], at=at[:2])
        s.tube((0, at[1], at[2]), (0, at[1], at[2] + 6.2), .13, .09, C['white'], 10); s.ball((0, at[1], at[2] + 6.35), .22, C['gold'], 2); balloons(s, 0, at[1], at[2] + 2.2, [team, C['white'], team], .95, 4.6)
        for j in range(6):   # the flag
            x0, x1 = .1 + j * .42, .1 + (j + 1) * .42; g = lambda x: math.sin(x * 2.4) * .16; s.add([(x0, at[1] + g(x0), 5.0), (x1, at[1] + g(x1), 5.0), (x1, at[1] + g(x1), 6.6), (x0, at[1] + g(x0), 6.6)], [(0, 1, 2, 3), (3, 2, 1, 0)], team if j % 2 else team * .85)
        for a in (.55, 1.05, math.pi - .55, math.pi - 1.05): a *= k; a2 = a + .4 * (1 if abs(a) < 1.5 else -1) * k; e = r - .35; fence(s, (e * math.cos(a), e * math.sin(a), 0), (e * math.cos(a2), e * math.sin(a2), 0), C['white'])
        for a in (.2, math.pi - .2):   # lamps with pennants in the team's colour
            x, y = (r - .5) * math.cos(a), (r - .5) * math.sin(a) * k; s.tube((x, y, 0), (x, y, 2.5), .07, .05, C['wood2'], 7); s.ball((x, y, 2.6), .2, team, 2)
        s.lathe((0, 0, 0), [(1.55, .012), (1.75, .012)], 40, team * .9); s.lathe((0, 0, 0), [(.001, .012), (1.1, .012)], 40, team * .9)

# ------------------------------------------------------------------ far away: isles with houses, wind mills, a castle, water
far = shapes['far'] = Shape(); sails = Shape(); hubs = []
def house(s, x, y, z, yaw, w, d, h, wall, roof):
    c, q = math.cos(yaw), math.sin(yaw); t = lambda p: [(x + a * c - b * q, y + a * q + b * c, z + e) for a, b, e in p]
    s.box((-w, -d, -.5), (w, d, h), wall, yaw, (x, y, z)); o = .35; R = h + w * 1.05
    s.add(t([(-w - o, -d - o, h - .25), (0, -d - o, R), (0, d + o, R), (-w - o, d + o, h - .25)]), [(3, 2, 1, 0), (0, 1, 2, 3)], roof); s.add(t([(w + o, -d - o, h - .25), (0, -d - o, R), (0, d + o, R), (w + o, d + o, h - .25)]), [(0, 1, 2, 3), (3, 2, 1, 0)], roof * .9)
    for e in (-1, 1): s.add(t([(-w, e * d, h), (w, e * d, h), (0, e * d, R - .2)]), [(0, 1, 2)[::-e or 1]], wall)
    s.box((-.35, -d - .06, 0), (.35, -d, 1.5), C['wood2'], yaw, (x, y, z))
    for a in (-.62, .62): s.box((a * w - .25, -d - .05, h * .45), (a * w + .25, -d, h * .45 + .6), C['yellow'] * 1.1, yaw, (x, y, z))
    s.box((w * .4, d * .2, h), (w * .4 + .4, d * .2 + .4, R + .3), C['stone2'], yaw, (x, y, z))
def mill(s, x, y, z, yaw):
    s.lathe((x, y, z), [(1.7, -.3), (1.55, .5), (1.15, 4.4), (1.3, 4.5), (1.3, 4.7)], 14, C['white']); s.lathe((x, y, z), [(1.45, 4.6), (.9, 5.6), (.001, 6.3)], 14, C['roof'])
    hub = np.array([x + math.sin(yaw) * 1.75, y - math.cos(yaw) * 1.75, z + 4.6]); s.tube((x, y, z + 4.6), hub, .16, .16, C['wood2'], 7); hubs.append((*hub, yaw))
def island(x, y, z, r, deep, seed):
    isle(far, r, deep, seed, paths=[((-r, 0), (r * .6, -r * .3), 1.2)], at=(x, y, z), step=1.7); return x, y, z
x, y, z = island(-52, 46, 3, 13, 15, 21)   # a village with a mill
for a, d, w in ((.4, 6, 1.9), (1.7, 7, 1.6), (2.9, 5.5, 2.1), (4.4, 6.5, 1.7)): house(far, x + d * math.cos(a), y + d * math.sin(a), z, a + 1.9, w, w * 1.25, 2.4, C['white'], C['roof'] if a < 2 else C['roof2'])
mill(far, x + 1, y + 1, z, .85); tree(far, x + 9.5, y - 4, 99, 5, z); tree(far, x - 2, y - 9, 99, 5.5, z); tree(far, x - 9, y + 5, 99, 5, z, True)
x, y, z = island(66, 34, 11, 15, 19, 22)   # a castle
for a in range(4): t = a * math.pi / 2 + .5; q = (x + 5.5 * math.cos(t), y + 5.5 * math.sin(t), z); far.lathe(q, [(1.9, -.4), (1.7, 7), (2.1, 7.3), (2.1, 8.2), (1.7, 8.2)], 12, C['stone']); far.lathe(q, [(2.3, 8.1), (1.1, 10.4), (.001, 12.2)], 12, C['roof2'] if a % 2 else C['roof']); far.tube((q[0], q[1], z + 12), (q[0], q[1], z + 14), .07, .07, C['white'], 5); far.add([(q[0], q[1], z + 13), (q[0] + 1.6, q[1], z + 13.5), (q[0], q[1], z + 14)], [(0, 1, 2), (2, 1, 0)], C['yellow'] if a % 2 else C['purple'])
for a in range(4): t = a * math.pi / 2 + .5 + math.pi / 4; far.box((-3.9, -.55, -.3), (3.9, .55, 5), C['stone'] * .95, t + math.pi / 2, (x + 3.9 * math.cos(t), y + 3.9 * math.sin(t), z)); [far.box((k * 1.1 - .3, -.6, 5), (k * 1.1 + .3, .6, 5.7), C['stone'], t + math.pi / 2, (x + 3.9 * math.cos(t), y + 3.9 * math.sin(t), z)) for k in range(-3, 4)]
far.lathe((x, y, z), [(2.7, 0), (2.4, 11), (2.9, 11.5), (2.9, 12.6), (2.4, 12.6)], 14, C['white']); far.lathe((x, y, z), [(3.1, 12.5), (1.4, 16), (.001, 18.6)], 14, C['roof']); tree(far, x - 11, y - 5, 99, 6, z, True); tree(far, x + 4, y - 12, 99, 6, z); tree(far, x - 4, y - 12.5, 99, 5, z)
x, y, z = island(-62, -40, 9, 12, 14, 23); mill(far, x + 2, y + 2, z, 2.4); house(far, x - 5, y + 3, z, 2.2, 1.9, 2.4, 2.5, C['white'], C['roof2']); tree(far, x + 6, y - 5, 99, 5.5, z); tree(far, x - 4, y - 7, 99, 5, z, True)
x, y, z = island(56, -48, 2, 11, 13, 24); house(far, x, y, z, -2.5, 2.3, 3, 2.8, C['white'], C['roof']); house(far, x + 5, y + 4, z, -1.4, 1.6, 2, 2.2, C['white'], C['roof2']); tree(far, x - 6, y + 3, 99, 5.5, z); tree(far, x + 2, y - 7, 99, 5, z, True)
for x, y, z, r in ((-34, 74, 16, 6), (26, 82, -2, 7), (92, -6, 5, 8), (-88, 4, -1, 9), (20, -80, 13, 6), (-24, -76, 0, 7)): island(x, y, z, r, r * 1.25, int(x) % 17 + 30); tree(far, x + 1, y + 1, 99, r * .8, z, x < 0); tree(far, x - r * .4, y - r * .3, 99, r * .65, z)
for x, y, z, a, h in ((-52, 46, 3, -.75, 34), (66, 34, 11, -2.4, 40), (-62, -40, 9, .7, 36), (56, -48, 2, 2.3, 30)):   # their waterfalls
    R = {-52: 13, 66: 15, -62: 12, 56: 11}[x]; ux, uy = math.cos(a), math.sin(a); p = [(R * .5, .04), (R + .15, .04), (R + .9, -.5), (R + 1.3, -h * .3), (R + 1.5, -h)]
    for (d0, z0), (d1, z1) in zip(p, p[1:]): w0, w1 = 1.1 - z0 * .03, 1.1 - z1 * .03; q = lambda d, w, e: (x + ux * d - uy * w, y + uy * d + ux * w, z + e); water.add([q(d0, -w0, z0), q(d1, -w1, z1), q(d1, w1, z1), q(d0, w0, z0)], [(0, 1, 2, 3)], [(3, (d0 - z0) / 9, 0), (3, (d1 - z1) / 9, 0), (3, (d1 - z1) / 9, 1), (3, (d0 - z0) / 9, 1)])

# ------------------------------------------------------------------ pictures: the pattern, and the leaves
def pattern(n=512):
    def tile(cells, seed, k=2):
        r = np.random.default_rng(seed); p = r.random((cells, cells, 2)); y, x = np.mgrid[0:n, 0:n] / n * cells; d = np.full((k, n, n), 9.)
        for i in range(-1, 2):
            for j in range(-1, 2): a, b = np.floor(x).astype(int) + i, np.floor(y).astype(int) + j; q = p[b % cells, a % cells]; e = np.hypot(a + q[..., 0] - x, b + q[..., 1] - y); d = np.sort(np.concatenate([d, e[None]]), 0)[:k]
        return d
    def soft(cells, seed): r = np.random.default_rng(seed).random((cells, cells)); im = Image.fromarray((np.tile(r, (3, 3)) * 255).astype(np.uint8)).resize((n * 3, n * 3), Image.BICUBIC); return np.asarray(im, float)[n:2 * n, n:2 * n] / 255
    g = Image.new('L', (n * 2, n * 2), 105); d = ImageDraw.Draw(g); r = np.random.default_rng(3)
    for i in range(5200):
        x, y, a, l, v = *(r.random(2) * n * 2), r.normal(-1.57, .55), r.uniform(18, 46), int(np.clip(60 + i / 5200 * 130 + r.normal(0, 26), 20, 250))
        for ox in (0, -2 * n, 2 * n):
            for oy in (0, 2 * n): d.line((x + ox, y + oy, x + ox + math.cos(a) * l, y + oy + math.sin(a) * l), fill=v, width=int(r.integers(3, 7)))
    grass = np.asarray(g.resize((n, n), Image.LANCZOS), float) / 255
    a, b = tile(5, 1), tile(13, 2); stone_ = .5 + .22 * np.clip((a[1] - a[0]) * 5, 0, 1) - .16 + .12 * np.clip((b[1] - b[0]) * 6, 0, 1) - .06 + .28 * (soft(16, 4) - .5) + .16 * (soft(64, 5) - .5)
    sand = .5 + .4 * (soft(24, 6) - .5) + .3 * (soft(90, 7) - .5) + .12 * np.clip((tile(9, 8)[1] - tile(9, 8)[0]) * 4, 0, 1) - .06
    Image.fromarray((np.clip(np.stack([grass, stone_, sand], 2), 0, 1) * 255).astype(np.uint8)).save(f'{OUT}/detail.jpg', quality=84)
def leaves(n=256):
    """Red = shape, green = light and dark: grass, flowers, a bunch of leaves, ivy."""
    im = Image.new('RGB', (n * 8, n * 8)); d = ImageDraw.Draw(im); r = np.random.default_rng(5); N = n * 4
    def leaf(cx, cy, a, l, w, v, on=d):
        p = [(cx + math.cos(a) * l * t - math.sin(a) * w * math.sin(t * math.pi) ** .8 * e, cy + math.sin(a) * l * t + math.cos(a) * w * math.sin(t * math.pi) ** .8 * e) for e, ts in ((1, np.linspace(0, 1, 8)), (-1, np.linspace(1, 0, 8))) for t in ts]; on.polygon(p, fill=(255, v, 0)); on.line((cx, cy, cx + math.cos(a) * l * .85, cy + math.sin(a) * l * .85), fill=(255, max(0, v - 40), 0), width=5)
    for i in range(26):   # grass: blades from below
        x = N * (.5 + r.normal(0, .13)); h = N * r.uniform(.45, .93); b = r.normal(0, .2) * N; w = N * .022; v = int(110 + i * 5); p = [(x + b * t * t + e * w * (1 - t) ** .7, N - 4 - h * t) for e, ts in ((-1, np.linspace(0, 1, 9)), (1, np.linspace(1, 0, 9))) for t in ts]; d.polygon(p, fill=(255, v, 0))
    for i in range(12): x = N * (1.5 + r.normal(0, .14)); h = N * r.uniform(.25, .55); d.line((x, N, x + r.normal(0, 40), N - h), fill=(255, 90, 0), width=16)
    for i in range(6):
        x, y, R = N * (1.18 + .13 * i + r.normal(0, .02)), N * r.uniform(.16, .5), N * r.uniform(.07, .1); d.line((x, y, N * 1.5 + (x - N * 1.5) * .4, N), fill=(255, 90, 0), width=12)
        for k in range(6): a = k * math.tau / 6; d.ellipse((x + math.cos(a) * R * .75 - R * .62, y + math.sin(a) * R * .75 - R * .62, x + math.cos(a) * R * .75 + R * .62, y + math.sin(a) * R * .75 + R * .62), fill=(255, 225 if k % 2 else 200, 255))
        d.ellipse((x - R * .5, y - R * .5, x + R * .5, y + R * .5), fill=(255, 255, 128))
    for i in range(70): a, q = r.uniform(0, math.tau), N * .3 * math.sqrt(r.random()); leaf(N * .5 + math.cos(a) * q, N * 1.5 + math.sin(a) * q, a + r.normal(0, .5), N * r.uniform(.13, .2), N * .045, int(np.clip(90 + i * 2 + r.normal(0, 14), 50, 245)))
    for s in range(5):
        x = N * (1.14 + s * .18); L = N * r.uniform(.5, .93); d.line((x, N, x + r.normal(0, 20), N + L), fill=(255, 80, 0), width=10)
        for k in range(int(L / 46)): leaf(x, N + k * 46, r.uniform(.2, 2.9), N * .09, N * .034, int(r.integers(110, 230)))
    im.resize((n * 2, n * 2), Image.LANCZOS).save(f'{OUT}/leaves.jpg', quality=88, subsampling=0)
pattern(); leaves()

# ------------------------------------------------------------------ to Blender
bpy.ops.wm.read_factory_settings(use_empty=True); scene = bpy.context.scene; objs = {}
def paint(name):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = .85; b.inputs['Specular IOR Level'].default_value = 0; a = nt.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Color'; nt.links.new(a.outputs[0], b.inputs['Base Color']); return m
mat = paint('isle')
def build(name, s, to=(0, 0, 0), uv_scale=.42):
    me = bpy.data.meshes.new(name); me.from_pydata(s.v, [], s.f); me.materials.append(mat); me.polygons.foreach_set('use_smooth', s.smooth); idx = np.empty(len(me.loops), int); me.loops.foreach_get('vertex_index', idx)
    v = np.array(s.v); col = np.concatenate([np.clip(np.array(s.c), 0, 1), np.array(s.k)[:, None]], 1); at = me.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER'); at.data.foreach_set('color', col[idx].astype(np.float32).ravel())
    nrm = np.empty(len(me.polygons) * 3); me.polygons.foreach_get('normal', nrm); nrm = nrm.reshape(-1, 3); of = np.empty(len(me.loops), int)
    for p in me.polygons: of[p.loop_start:p.loop_start + p.loop_total] = p.index
    p, n = v[idx], nrm[of]; up = np.abs(n[:, 2:3]) > .62; ax = np.abs(n[:, 0:1]) > np.abs(n[:, 1:2]); uv = np.where(up, p[:, :2], np.where(ax, p[:, [1, 2]], p[:, [0, 2]])) * uv_scale
    l = me.uv_layers.new(name='UVMap'); l.data.foreach_set('uv', uv.astype(np.float32).ravel()); o = bpy.data.objects.new(name, me); o.location = to; scene.collection.objects.link(o); objs[name] = o; return o
for n, s in shapes.items(): q = I[int(n[4:])] if n.startswith('isle') else None; build(n, s, (q['x'], -q['z'], q['y']) if q else (0, 0, 0), .42 if q else .2); print(n, sum(len(f) - 2 for f in s.f), 'triangles')
still = {n: o for n, o in objs.items() if n == 'far' or I[int(n[4:])]['kind'] not in ('bridge', 'lift')}
# whether the sun reaches a plant
bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get(); kept = []
for p in plants:
    q = I[int(p[6])] if p[6] < 90 else None; o = mathutils.Vector((p[0] + (q['x'] if q else 0), p[1] - (q['z'] if q else 0), p[2] + (q['y'] if q else 0))); hit = scene.ray_cast(dg, o + SUN * (.32 if p[4] != 2 else .5) + mathutils.Vector((0, 0, .1)), SUN, distance=40)[0]; pink = p[3] == 2; kept.append((p[0], p[1], p[2], 0. if hit else 1., (p[4] + (.5 if pink else 0)) / 8, p[5] / 2, p[6] if p[6] < 90 else 15))
print('plants', len(kept))
P = Shape(); 
wd = bpy.data.worlds.new('w'); scene.world = wd; wd.use_nodes = True; bg = wd.node_tree.nodes['Background']; sun = bpy.data.lights.new('s', 'SUN'); sun.angle = math.radians(1.6); so = bpy.data.objects.new('s', sun); so.rotation_euler = SUN.to_track_quat('Z', 'Y').to_euler(); scene.collection.objects.link(so)
scene.render.engine = 'CYCLES'; scene.cycles.device = 'CPU'; scene.cycles.use_denoising = True; scene.cycles.max_bounces = 4; scene.cycles.diffuse_bounces = 3
if MODE == 'preview':
    bg.inputs[0].default_value = (.45, .68, 1, 1); bg.inputs[1].default_value = .9; sun.energy = 4; sun.color = (1, .93, .8)
    for h in hubs: pass
    cam = bpy.data.cameras.new('c'); cam.lens_unit = 'FOV'; cam.angle = math.radians(64); cam.clip_end = 900; ob = bpy.data.objects.new('c', cam); scene.collection.objects.link(ob); scene.camera = ob; scene.cycles.samples = 16; scene.view_settings.view_transform = 'Standard'
    for i, (a, b) in enumerate([((0, 42, 7), (0, 0, 0)), ((30, -34, 24), (0, 4, -2)), ((7, -7, 3), (-6, 8, 1)), ((-12, 20, 7), (-60, 46, 4))]):
        ob.location = a; ob.rotation_euler = (mathutils.Vector(b) - mathutils.Vector(a)).to_track_quat('-Z', 'Y').to_euler(); scene.render.resolution_x, scene.render.resolution_y = 900, 480; scene.render.filepath = f'{W}/view{i}.png'; bpy.ops.render.render(write_still=True)
    print('done', round(time.time() - t0)); sys.exit()

N = 2048
def corners(o, pic): return np.array([pic[p.index] for p in o.data.polygons for _ in range(p.loop_total)])
def pack(unit):
    """The discs as squares in rows, the largest first; None if they do not fit."""
    x = y = row = 0; at = {}
    for i in sorted(range(len(DISCS)), key=lambda i: -DISCS[i][2] * DISCS[i][3]):
        w = (2 * DISCS[i][2] * DISCS[i][3] * unit + 10) / N
        if x + w > 1: x = 0; y += row; row = 0
        if y + w > 1: return None
        at[i] = (x + 5 / N, y + 5 / N); x += w; row = max(row, w)
    return at
unit = 90
while (place := pack(unit)) is None: unit *= .99
print('dots a metre', round(unit)); unwrapped = {}
for n, o in objs.items():
    pic = corners(o, shapes[n].pic); idx = np.empty(len(pic), int); o.data.loops.foreach_get('vertex_index', idx); v = np.array(shapes[n].v)[idx]; uv = np.zeros((len(pic), 2)); unwrapped[n] = pic >= 0
    for i in set(pic[pic >= 0]): cx, cy, r, k = DISCS[i]; q = pic == i; uv[q] = np.array(place[i]) + (v[q, :2] - (cx, cy) + r) * k * unit / N
    o.data.uv_layers.new(name='light').data.foreach_set('uv', uv.astype(np.float32).ravel()); o.data.uv_layers['light'].active = True
nt = mat.node_tree; t = nt.nodes.new('ShaderNodeTexImage'); u = nt.nodes.new('ShaderNodeUVMap'); u.uv_map = 'light'; nt.links.new(u.outputs[0], t.inputs[0]); nt.nodes.active = t; scene.cycles.samples = SAMPLES
lit = {n: np.zeros((len(o.data.loops), 2)) for n, o in objs.items()}
for col_, which in enumerate(('sun', 'sky')):
    bg.inputs[0].default_value = (1, 1, 1, 1); bg.inputs[1].default_value = 1 if which == 'sky' else 0; sun.energy = math.pi if which == 'sun' else 0; im = bpy.data.images.new(which, N, N, float_buffer=True); t.image = im
    for part in (still, {n: o for n, o in objs.items() if n not in still}):   # what moves throws no shadow on the isles
        for n, o in objs.items(): o.visible_shadow = o.visible_diffuse = n in still or part is not still
        bpy.ops.object.select_all(action='DESELECT')
        for n, o in part.items(): o.select_set(True); bpy.context.view_layer.objects.active = o; a = o.data.color_attributes.get('lamp') or o.data.color_attributes.new('lamp', 'FLOAT_COLOR', 'CORNER'); o.data.color_attributes.active_color = a
        if any(unwrapped[n].any() for n in part): bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, target='IMAGE_TEXTURES', margin=5, margin_type='EXTEND', use_clear=part is still)
        bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, target='VERTEX_COLORS')
        for n, o in part.items():
            q = np.empty(len(o.data.loops) * 4, np.float32); o.data.color_attributes['lamp'].data.foreach_get('color', q); v = q.reshape(-1, 4)[:, :3].mean(1); idx = np.empty(len(v), int); o.data.loops.foreach_get('vertex_index', idx)
            count = np.bincount(idx); mean = np.bincount(idx, v) / np.maximum(count, 1); smooth = np.array([p.use_smooth for p in o.data.polygons for _ in range(p.loop_total)]); lit[n][:, col_] = np.where(smooth, mean[idx], v)
    x = np.empty(N * N * 4, np.float32); im.pixels.foreach_get(x); a = x.reshape(N, N, 4)[::-1, :, :3].mean(2); np.save(f'{W}/{which}.npy', a); print(which, np.percentile(a[a > .001], [5, 50, 95, 99.5]).round(3), round(time.time() - t0), flush=True)
# Boxes and posts stand in one another, and a corner inside another thing is black: their flat faces look for the light themselves, a little away from the corners.
bpy.context.view_layer.update(); up_ = mathutils.Vector((0, 0, 1)); G5 = math.pi * (3 - math.sqrt(5)); DOME = [(math.cos(k * G5) * math.sqrt((k + .5) / 28), math.sin(k * G5) * math.sqrt((k + .5) / 28), math.sqrt(1 - (k + .5) / 28)) for k in range(28)]
for part in (still, {n: o for n, o in objs.items() if n not in still}):
    for n, o in objs.items(): o.hide_viewport = n not in still and part is still
    bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get()
    for n, o in part.items():
        if n == 'far': continue
        me = o.data; kinds = np.empty(len(me.loops) * 4, np.float32); me.color_attributes['Color'].data.foreach_get('color', kinds); kinds = kinds.reshape(-1, 4)[:, 3]
        for f in me.polygons:
            if f.use_smooth or abs(kinds[f.loop_start] - .5) > .1 or unwrapped[n][f.loop_start]: continue
            nn = f.normal; c = f.center; t_ = nn.orthogonal().normalized(); b_ = nn.cross(t_)
            for l_ in range(f.loop_start, f.loop_start + f.loop_total):
                q = o.location + me.vertices[me.loops[l_].vertex_index].co.lerp(c, .3) + nn * .02; free = 0
                for x, y, z in DOME: d = t_ * x + b_ * y + nn * z; hit = scene.ray_cast(dg, q, d, distance=9)[0]; free += (1 if d.z > 0 else .45) * (.22 if hit else 1)
                lit[n][l_] = (max(0, nn.dot(SUN)) * (0 if nn.dot(SUN) <= 0 or scene.ray_cast(dg, q, SUN, distance=60)[0] else 1), free / len(DOME))
for o in objs.values(): o.hide_viewport = False
print('flat faces', round(time.time() - t0), flush=True)
for n, o in objs.items():
    a = o.data.color_attributes.get('lamp')
    if a: o.data.color_attributes.remove(a)
    o.data.color_attributes.active_color = o.data.color_attributes['Color']; l = o.data.uv_layers['light']; q = np.empty(len(o.data.loops) * 2, np.float32); l.data.foreach_get('uv', q); q = q.reshape(-1, 2); mine = np.clip(lit[n], 0, 1.25)
    # the export turns a picture upside down (1 - v): so do the values
    l.data.foreach_set('uv', np.where(unwrapped[n][:, None], q, np.stack([2 + mine[:, 0].round(2), 1 - mine[:, 1].round(2)], 1)).astype(np.float32).ravel())
a = [np.clip(np.load(f'{W}/{k}.npy') / 1.25, 0, 1) ** (1 / 2.2) for k in ('sun', 'sky')]; Image.fromarray((np.stack([a[0], a[1], a[1] * 0], 2) * 255 + .5).astype(np.uint8)).filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.GaussianBlur(.8)).save(f'{OUT}/light.jpg', quality=84, subsampling=0)
# the other parts: water (colour = kind, along, across), sails, plants
for x, y, z, yaw in hubs:
    for k in range(4):
        a = k * math.pi / 2; r = lambda u, w: (x + (u * math.cos(a) - w * math.sin(a)) * math.cos(yaw), y + (u * math.cos(a) - w * math.sin(a)) * math.sin(yaw), z + u * math.sin(a) + w * math.cos(a)); sails.add([r(.3, .1), r(3.9, .1), r(3.9, .95), r(.3, .75)], [(0, 1, 2, 3), (3, 2, 1, 0)], C['white']); sails.add([r(0, -.07), r(4, -.07), r(4, .1), r(0, .1)], [(0, 1, 2, 3), (3, 2, 1, 0)], C['wood2'])
def plain(name, v, f, c):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(map(float, p)) for p in v], [], f); me.materials.append(mat); at = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); at.data.foreach_set('color', np.asarray(c, np.float32).ravel()); o = bpy.data.objects.new(name, me); scene.collection.objects.link(o); objs[name] = o; return me
w = np.array(water.c); plain('water', water.v, water.f, np.concatenate([w[:, :1] / 4, w[:, 1:2] / 16, w[:, 2:], np.ones((len(w), 1))], 1))
sc = np.array(sails.c); plain('sails', sails.v, sails.f, np.concatenate([sc, np.ones((len(sc), 1))], 1))
np.random.default_rng(1).shuffle(kept)
# seven whole numbers each (hundredths): x, y, z, sun, kind (9 = the hub of a wind mill: its direction instead of the sun), size, isle
rows = [(h[0], h[2], -h[1], h[3], 9, 1, 15) for h in hubs] + [(p[0], p[2], -p[1], p[3], p[4] * 8, p[5] * 2, p[6]) for p in kept]; (np.array(rows) * 100).round().astype('<i2').tofile(f'{OUT}/plants.bin')
bpy.ops.object.select_all(action='DESELECT')
for o in objs.values(): o.location = (0, 0, 0); o.select_set(True)
bpy.ops.export_scene.gltf(filepath=f'{OUT}/isles.glb', export_format='GLB', use_selection=True, export_materials='EXPORT', export_vertex_color='ACTIVE', export_all_vertex_colors=True, export_active_vertex_color_when_no_material=True, export_normals=False, export_texcoords=True, export_apply=True, export_yup=True)
print('done', round(time.time() - t0))
