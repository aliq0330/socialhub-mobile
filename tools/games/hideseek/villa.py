"""
Hangisi Sahte (hideseek): the villa with its garden, daylight worked out beforehand, and the things one can turn into (docs/HIDE-SEEK.md).
  python tools/games/hideseek/villa.py <work folder> <repository> preview [ex ey ez  tx ty tz  name] | bake | things
The floor plan and the places come from `engine/villa.ts` (as JSON, from node). Coordinates here are the game's (x right, y up, z towards the viewer);
Blender gets (x, -z, y). Furniture: the pieces of the home builder (`assets/homes/models/`, made for this app), surfaces: `assets/homes/surfaces/` (CC0).
"""
import json, math, random, re, struct, subprocess, sys, time
from pathlib import Path
import bpy, numpy as np
from PIL import Image
W, REPO, MODE = Path(sys.argv[1]), Path(sys.argv[2]).resolve(), sys.argv[3]
W.mkdir(parents=True, exist_ok=True); t0 = time.time(); R = random.Random(7)
E = REPO / 'src/features/games/games/hideseek/engine/villa.ts'
PLAN = json.loads(subprocess.run(['node', '--no-warnings', '-e', f"import('{E}').then(s=>console.log(JSON.stringify({{place:s.PLACE,house:s.HOUSE,rooms:s.ROOMS,lines:s.LINES,wall:s.WALL,fixed:s.FIXED,pool:s.POOL,trees:s.TREES,things:s.THINGS,spots:s.SPOTS}})))"], capture_output=True, text=True, check=True).stdout)
SURF = json.loads((REPO / 'tools/homes/surfaces.json').read_text()); PIECES = json.loads((REPO / 'tools/homes/collection.json').read_text())
HT = PLAN['wall']['height']; PW, PH = PLAN['place']['w'], PLAN['place']['h']; HX, HZ = PLAN['house']['x'], PLAN['house']['z']
lin = lambda c: tuple(((v / 12.92) if v <= .04045 else ((v + .055) / 1.055) ** 2.4) for v in c)
hexed = lambda h: lin(tuple(int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)))
bpy.ops.wm.read_factory_settings(use_empty=True); scene = bpy.context.scene

# ------------------------------------------------------------------ one picture with sixteen surfaces: every field covers M metres
M = 2.0
TILES = dict(oak=('planks', (1.12, 1.04, .94)), parquet=('herringbone', (1.1, 1.0, .9)), carpet=('carpet', (.86, .8, 1.05)), play=('carpet', (.72, .95, 1.12)), tiles=('checker', (1.0, 1.06, 1.06)), aqua=('mosaic', (.62, 1.02, 1.08)), slab=('concrete', (1.05, 1.05, 1.08)), grass=('grass', (1.0, 1.0, 1.0)),
             pavers=('pavers', (1.1, 1.05, 1.0)), deck=('deck', (1.12, .98, .84)), plaster=('stucco', (1, 1, 1)), white=('plaster', (1, 1, 1)), stripes=('stripes', (1, 1, 1)), wood=('ash', (1, 1, 1)), hedge=('hedge', (1.0, 1.05, .9)), stone=('travertine', (1.04, 1.02, .98)))
def tiles():
    n = 512; big = np.zeros((n * 4, n * 4, 3), np.float32)
    for i, (name, (src, tint)) in enumerate(TILES.items()):
        m = SURF[src].get('m') or 1; im = Image.open(REPO / f'assets/homes/surfaces/{src}_c.jpg').convert('RGB'); k = max(1, round(M / m)); one = np.asarray(im.resize((n // k, n // k), Image.LANCZOS), np.float32) / 255
        t = np.tile(one, (k + 1, k + 1, 1))[:n, :n]
        if name in ('plaster', 'white', 'stripes'): t = t / t.mean(); t = (1 + (t - 1) * (.45 if name == 'plaster' else 1)) * .86  # the wall's own colour does the rest; a calm surface
        if name == 'tiles': g = t.mean(-1, keepdims=True); t = np.array([.36, .62, .6]) * (1 - g) + np.array([.93, .95, .92]) * g + (t - g) * .3
        if name == 'grass': t = np.clip((t - t.mean((0, 1))) * .8 + np.array([.37, .54, .2]) * .95, 0, 1)
        r, c = divmod(i, 4); big[r * n:(r + 1) * n, c * n:(c + 1) * n] = np.clip(t * np.array(tint), 0, 1)
    Image.fromarray((big * 255).astype(np.uint8)).save(W / 'tiles.png')
if not (W / 'tiles.png').exists() or MODE != 'preview': tiles()
NAMES = list(TILES)
def at(name, u, v, inset=.008):
    r, c = divmod(NAMES.index(name), 4); u = inset + u * (1 - 2 * inset); v = inset + v * (1 - 2 * inset); return ((c + u) / 4, 1 - (r + 1 - v) / 4)

groups = {}
def add(g, v, f, uv, tint=(1, 1, 1), smooth=False):
    v = np.asarray(v, float); groups.setdefault(g, []).append((np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1), f, np.asarray(uv, float), np.broadcast_to(np.asarray(tint, float), (len(v), 3)), smooth))
def cuts(a, b, step=M): n0 = math.floor(a / step + 1e-6); out = [a] + [k * step for k in range(n0 + 1, math.ceil(b / step - 1e-6) + 1) if a + 1e-4 < k * step < b - 1e-4] + [b]; return out
def flat(g, x0, z0, x1, z1, y, name, tint=(1, 1, 1), vary=0, hole=None, up=True):
    """A level surface cut at the seams of its picture."""
    xs, zs = cuts(x0, x1), cuts(z0, z1)
    if hole: xs = sorted(set(xs + [v for v in (hole[0], hole[2]) if x0 < v < x1])); zs = sorted(set(zs + [v for v in (hole[1], hole[3]) if z0 < v < z1]))
    for a, b in zip(xs, xs[1:]):
        for c, d in zip(zs, zs[1:]):
            if hole and hole[0] - 1e-6 <= a and b <= hole[2] + 1e-6 and hole[1] - 1e-6 <= c and d <= hole[3] + 1e-6: continue
            q = lambda x, z: at(name, (x - math.floor((a + 1e-6) / M) * M) / M, 1 - (z - math.floor((c + 1e-6) / M) * M) / M); k = R.uniform(1 - vary, 1 + vary)
            p = [(a, y, d), (b, y, d), (b, y, c), (a, y, c)]; add(g, p if up else p[::-1], [(0, 1, 2, 3)], [q(x, z) for x, _, z in (p if up else p[::-1])], tuple(t * k for t in tint))
def side(g, a, b, y0, y1, name, tint=(1, 1, 1)):
    """An upright surface from a to b (x, z), seen with a on the left."""
    L = math.dist(a, b)
    for s, e in zip(cuts(0, L), cuts(0, L)[1:]):
        k = math.floor((s + 1e-6) / M) * M; pt = lambda t, y: (a[0] + (b[0] - a[0]) * t / L, y, a[1] + (b[1] - a[1]) * t / L)
        add(g, [pt(s, y0), pt(e, y0), pt(e, y1), pt(s, y1)], [(0, 1, 2, 3)], [at(name, (s - k) / M, y0 / M), at(name, (e - k) / M, y0 / M), at(name, (e - k) / M, y1 / M), at(name, (s - k) / M, y1 / M)], tint)
def box(g, x0, y0, z0, x1, y1, z1, name='white', tint=(1, 1, 1), top=None, bevel=0.0):
    b = min(bevel, (x1 - x0) / 3, (z1 - z0) / 3, (y1 - y0) / 3)
    side(g, (x0, z1), (x1, z1), y0, y1 - b, name, tint); side(g, (x1, z0), (x0, z0), y0, y1 - b, name, tint); side(g, (x0, z0), (x0, z1), y0, y1 - b, name, tint); side(g, (x1, z1), (x1, z0), y0, y1 - b, name, tint)
    n, t = top or (name, tint)
    if b:
        lo = [(x0, y1 - b, z1), (x1, y1 - b, z1), (x1, y1 - b, z0), (x0, y1 - b, z0)]; hi = [(x0 + b, y1, z1 - b), (x1 - b, y1, z1 - b), (x1 - b, y1, z0 + b), (x0 + b, y1, z0 + b)]
        for i in range(4): j = (i + 1) % 4; add(g, [lo[i], lo[j], hi[j], hi[i]], [(0, 1, 2, 3)], [at(n, .5, .5)] * 4, t)
    flat(g, x0 + b, z0 + b, x1 - b, z1 - b, y1, n, t)
def lathe(g, prof, to, name='white', tint=(1, 1, 1), n=14, smooth=True):
    v, uv, f = [], [], []; k = len(prof)
    for i in range(n + 1):
        a = i / n * math.tau
        for j, (r, y) in enumerate(prof): v.append((to[0] + math.sin(a) * r, to[1] + y, to[2] + math.cos(a) * r)); uv.append(at(name, abs(i / n * 4 % 2 - 1), j / max(1, k - 1)))
    for i in range(n):
        for j in range(k - 1): f.append((i * k + j, (i + 1) * k + j, (i + 1) * k + j + 1, i * k + j + 1))
    add(g, v, f, uv, tint, smooth)
def ball(g, to, r, name='hedge', tint=(1, 1, 1), squash=1.0, rough=.14, seg=10):
    """A round bush: a sphere with a wobbly skin."""
    v, uv, f = [], [], []; rows = seg // 2 + 1; ph = R.uniform(0, 6)
    for j in range(rows + 1):
        for i in range(seg + 1):
            a, h = i / seg * math.tau, j / rows * math.pi; k = r * (1 + rough * math.sin(3 * a + ph) * math.sin(2 * h + ph) + rough * .6 * math.sin(5 * a - ph + h * 3))
            v.append((to[0] + math.sin(a) * math.sin(h) * k, to[1] - math.cos(h) * k * squash, to[2] + math.cos(a) * math.sin(h) * k)); uv.append(at(name, abs(i / seg * 4 % 2 - 1), j / rows))
    for j in range(rows):
        for i in range(seg): q = seg + 1; f.append((j * q + i, j * q + i + 1, (j + 1) * q + i + 1, (j + 1) * q + i))
    add(g, v, f, uv, tint, True)

# ------------------------------------------------------------------ floors, garden, street
FLOOR = dict(kitchen=('tiles', (1.02, 1.05, 1.04)), bath=('aqua', (1, 1, 1)), bedroom=('carpet', (1.05, 1.0, 1.05)), kids=('play', (1.05, 1.05, 1.05)), dining=('oak', (1.05, 1.0, .95)), living=('parquet', (1.08, 1.02, .96)), garage=('slab', (.95, .97, 1.02)))
for r in PLAN['rooms']: n, t = FLOOR[r['id']]; flat('floor', r['x0'], r['z0'], r['x1'], r['z1'], 0, n, t, .03)
P = PLAN['pool']; pool = (P['x0'], P['z0'], P['x1'], P['z1'])
GREEN = (1.02, 1.04, .95)
flat('floor', 0, HZ, HX, PH, -.004, 'grass', GREEN, .05); flat('floor', HX, 0, PW, 12, -.004, 'stone', (1.02, 1.0, .97), .03, hole=pool); flat('floor', HX, 12, PW, PH, -.004, 'grass', GREEN, .05)
out = 13
for x0, z0, x1, z1 in ((-out, -out, PW + out, 0), (-out, PH, PW + out, PH + 1), (-out, 0, 0, PH), (PW, 0, PW + out, PH)): flat('floor', x0, z0, x1, z1, -.03, 'grass', (.9, .98, .86), .07)
flat('floor', -out, PH + 1, PW + out, PH + 2.4, -.02, 'pavers', (1.0, .98, .95), .03); flat('floor', -out, PH + 2.4, PW + out, PH + 8.4, -.08, 'slab', (.42, .44, .5), .03); flat('floor', -out, PH + 8.4, PW + out, PH + out, -.03, 'grass', (.9, .98, .86), .07)
for y0, y1, z, s in ((-.03, -.02, PH + 1, -1), (-.08, -.02, PH + 2.4, 1), (-.08, -.03, PH + 8.4, -1)): side('floor', *(((-out, z), (PW + out, z)) if s > 0 else ((PW + out, z), (-out, z))), y0, y1, 'slab', (.9, .9, .9))  # kerbs: no sky between two heights
for x in range(-12, 40, 3): flat('floor', x, PH + 5.33, x + 1.5, PH + 5.47, -.07, 'white', (1.1, 1.1, 1.05))
def slab(x0, z0, x1, z1, name='pavers', tint=(1.05, 1.0, .95), h=.012): flat('solid', x0, z0, x1, z1, h, name, tint, .04)
slab(8.4, 14.12, 13.6, 16.3, 'deck', (1.1, 1.0, .88)); slab(2.4, 14.12, 4.6, 15.2, 'pavers'); slab(16.9, 14.12, 18.9, PH, 'pavers'); slab(21.12, 10.4, 23, 13.6, 'slab', (1.05, 1.05, 1.08)); slab(22.4, 15.0, 26.8, 18.2, 'deck', (1.05, .95, .85))
for i, (x, z) in enumerate([(11, 16.9), (10.7, 17.7), (10.2, 18.4), (9.4, 18.7), (8.2, 18.6), (7.2, 18.9), (6.3, 19.4)] + [(19.6, 15.2), (20.4, 15.8), (21.3, 16.0)]): lathe('solid', [(.34, 0), (.34, .012), (.3, .022), (0, .022)], (x, 0, z), 'stone', (1, .98, .94), 9, False)
# the pool: a stone rim, tiled walls and ground
x0, z0, x1, z1 = pool; rim = .24
for a, b, c, d in ((x0 - rim, z0 - rim, x1 + rim, z0 + .04), (x0 - rim, z1 - .04, x1 + rim, z1 + rim), (x0 - rim, z0 + .04, x0 + .04, z1 - .04), (x1 - .04, z0 + .04, x1 + rim, z1 - .04)): box('solid', a, -.05, b, c, .07, d, 'white', (1.08, 1.07, 1.04), bevel=.03)
flat('solid', x0, z0, x1, z1, -.9, 'aqua', (.55, 1.05, 1.15)); side('solid', (x0, z0), (x1, z0), -.9, 0, 'aqua', (.6, 1.05, 1.15)); side('solid', (x1, z1), (x0, z1), -.9, 0, 'aqua', (.6, 1.05, 1.15)); side('solid', (x0, z1), (x0, z0), -.9, 0, 'aqua', (.6, 1.05, 1.15)); side('solid', (x1, z0), (x1, z1), -.9, 0, 'aqua', (.6, 1.05, 1.15))
# the fence: white pickets, a hedge behind them
def fence(a, b):
    L = math.dist(a, b); n = round(L / .22); ux, uz = (b[0] - a[0]) / L, (b[1] - a[1]) / L
    for i in range(n):
        x, z = a[0] + ux * (i + .5) * L / n, a[1] + uz * (i + .5) * L / n; w = (.065 if ux else .018, .065 if uz else .018); box('solid', x - w[0], 0, z - w[1], x + w[0], .74, z + w[1], 'white', (1.12, 1.1, 1.06), bevel=.02)
    for y in (.2, .54): t = .012; box('solid', min(a[0], b[0]) - t * (uz != 0), y, min(a[1], b[1]) - t * (ux != 0), max(a[0], b[0]) + t * (uz != 0), y + .07, max(a[1], b[1]) + t * (ux != 0), 'white', (1.05, 1.03, 1.0))
fence((0, PH), (16.9, PH)); fence((18.9, PH), (PW, PH)); fence((0, HZ + .2), (0, PH)); fence((PW, 0), (PW, PH)); fence((HX + .2, 0), (PW, 0))
for x, z, n in [(-1.2, z, 1) for z in np.arange(-1, PH + .5, 1.35)] + [(PW + 1.2, z, 1) for z in np.arange(-1, PH + .5, 1.35)] + [(x, -1.25, 1) for x in np.arange(.2, PW + 1, 1.35)]: ball('leaves', (x + R.uniform(-.15, .15), .55, z + R.uniform(-.1, .1)), R.uniform(.8, 1.0), 'hedge', (.68 * R.uniform(.85, 1.1), .82 * R.uniform(.9, 1.1), .55), .95, seg=8)
def tree(x, z, s=1.0, warm=False):
    lathe('solid', [(.2 * s, 0), (.13 * s, .3), (.11 * s, 1.5 * s), (.07 * s, 2.3 * s)], (x, 0, z), 'wood', (.75, .55, .4), 8); tint = (1.15, .72, .42) if warm else (.56, .88, .46)
    for dx, dy, dz, r in ((0, 2.75, 0, .95), (.6, 2.35, .25, .66), (-.55, 2.4, -.2, .7), (.1, 2.3, -.6, .62), (-.1, 2.25, .62, .6), (.15, 3.4, .05, .62)): ball('leaves', (x + dx * s, dy * s, z + dz * s), r * s, 'hedge', tuple(c * R.uniform(.9, 1.12) for c in tint), .85, seg=9)
for i, t in enumerate(PLAN['trees']): tree(t['x'], t['z'], 1.0 if i else 1.1, i == 2)
for x, z in ((-4, 4), (-5, 13), (-4.5, 20), (33, 3), (34, 11), (33, 18.5), (5, -5), (13, -5.5), (22, -5), (-3, 31.5), (8, 32), (19, 31.6), (30, 32)): tree(x, z, R.uniform(1.1, 1.5), R.random() < .3)
# flower beds along the house
for x0, x1 in ((5.0, 8.1), (14.0, 16.0), (19.0, 20.8)):
    if x0 == 5.0: continue
    box('solid', x0, 0, 14.13, x1, .1, 14.42, 'stone', (.8, .72, .62), top=('slab', (.42, .3, .22)))
def flowers(x0, z0, x1, z1, n):
    for _ in range(n):
        x, z, h = R.uniform(x0, x1), R.uniform(z0, z1), R.uniform(.12, .24); c = R.choice([(1.5, .45, .55), (1.6, 1.15, .3), (1.5, .75, 1.1), (1.4, 1.35, 1.3), (.85, .6, 1.5)]); ball('leaves', (x, h * .45, z), .1, 'hedge', (.55, .8, .45), .7, .2, 5); ball('leaves', (x, h + .03, z), .055, 'white', c, .8, .1, 4)
flowers(14.1, 14.2, 15.9, 14.36, 14); flowers(19.1, 14.2, 20.7, 14.36, 10); flowers(.3, 21.4, 7.5, 21.75, 42); flowers(19.5, 21.4, 22, 21.75, 14); flowers(PW - .5, 13.9, PW - .22, 21, 34); flowers(9.6, 21.4, 16.2, 21.75, 34)

# ------------------------------------------------------------------ walls: cut off at 1.5 m like a doll's house, every room its own colour
PAINT = dict(kitchen=('plaster', (.6, .98, .78)), bath=('aqua', (1.15, 1.1, 1.08)), bedroom=('plaster', (.86, .66, 1.05)), kids=('stripes', (.72, .92, 1.12)), dining=('plaster', (1.15, .7, .46)), living=('plaster', (1.15, .92, .52)), garage=('plaster', (.62, .78, .95)), garden=('white', (1.12, 1.08, 1.0)))
CORE = .0213; CAP = (1.18, 1.16, 1.12); TRIM = (1.2, 1.18, 1.14); SOCK = .1
def room(x, z): return next((r['id'] for r in PLAN['rooms'] if r['x0'] <= x < r['x1'] and r['z0'] <= z < r['z1']), 'garden')
def piece(l, a, b, y0, y1, ends=(False, False), sock=True):
    """A part of a wall from a to b along its line."""
    t = (PLAN['wall']['outer'] if l['outer'] else PLAN['wall']['inner']) / 2; c = l['at']; ac = l['across']
    seams = sorted({a, b} | {v for r in PLAN['rooms'] for v in ((r['x0'], r['x1']) if ac else (r['z0'], r['z1'])) if a < v < b})
    for s, e in zip(seams, seams[1:]):
        for sgn in (-1, 1):
            m = (s + e) / 2; rm = room(*((m, c + sgn * .3) if ac else (c + sgn * .3, m))); n, tint = PAINT[rm]; o = c + sgn * t
            p, q = ((s, o), (e, o)) if ac else ((o, s), (o, e)); flip = (sgn < 0) if ac else (sgn > 0); p, q = (q, p) if flip else (p, q); side('solid', p, q, y0, y1, n, tint)
            if sock and y0 == 0:
                w = .018; oo = o + sgn * w; p, q = ((s, oo), (e, oo)) if ac else ((oo, s), (oo, e)); p, q = (q, p) if flip else (p, q); side('solid', p, q, 0, SOCK, 'white', TRIM)
                lo, hi = sorted((o, oo)); flat('solid', *((s, lo, e, hi) if ac else (lo, s, hi, e)), SOCK, 'white', TRIM)
    x = (a, c - t, b, c + t) if ac else (c - t, a, c + t, b); flat('solid', *x, y1 + .0008 * PLAN['lines'].index(l), 'white', CAP)
    if y0 == 0: flat('solid', *x, CORE, 'white', CAP)  # the inside of a wall that is opened in the picture; `finish.py` lights it
    for k, (v, on) in enumerate(zip((a, b), ends)):
        if on:
            p, q = ((v, c - t), (v, c + t)) if ac else ((c - t, v), (c + t, v)); p, q = (p, q) if (k == 0) == ac else (q, p); side('solid', p, q, y0, y1, 'white', TRIM)
def frame(l, v, sgn):
    """The post beside an opening."""
    t = (PLAN['wall']['outer'] if l['outer'] else PLAN['wall']['inner']) / 2 + .03; c = l['at']; a, b = sorted((v - sgn * .012, v + sgn * .09)); box('solid', *((a, 0, c - t, b, HT + .02, c + t) if l['across'] else (c - t, 0, a, c + t, HT + .02, b)), 'white', TRIM, bevel=.012)
for l in PLAN['lines']:
    marks = sorted([(a, b, 'open') for a, b in l['open']] + [(a, b, 'glass') for a, b in l.get('glass', [])]); p = l['from'] - (PLAN['wall']['outer'] / 2 if l['outer'] and l['across'] else 0); end = l['to'] + (PLAN['wall']['outer'] / 2 if l['outer'] and l['across'] else 0)
    for a, b, k in marks:
        if a > p: piece(l, p, a, 0, HT, (False, True))
        if k == 'open':
            frame(l, a, -1); frame(l, b, 1)
            c, t = l['at'], (.14 if l['outer'] else PLAN['wall']['inner'] / 2); flat('solid', *((a, c - t, b, c + t) if l['across'] else (c - t, a, c + t, b)), .006, 'wood', (.8, .66, .52))
        else:
            piece(l, a, b, 0, .5); c, t = l['at'], PLAN['wall']['outer'] / 2; w = .035
            box('solid', *((a - .02, .5, c - t - .05, b + .02, .54, c + t + .05) if l['across'] else (c - t - .05, .5, a - .02, c + t + .05, .54, b + .02)), 'white', TRIM, bevel=.012)
            for u0, u1, y0, y1 in ((a, a + .06, .54, HT), (b - .06, b, .54, HT), ((a + b) / 2 - .025, (a + b) / 2 + .025, .54, HT), (a, b, HT - .06, HT + .005)): box('solid', *((u0, y0, c - w, u1, y1, c + w) if l['across'] else (c - w, y0, u0, c + w, y1, u1)), 'white', TRIM)
            pa, pb = ((a, c), (b, c)) if l['across'] else ((c, a), (c, b)); side('glass', pa, pb, .54, HT - .06, 'white', (.7, .95, 1.1))
        p = b
    if end > p: piece(l, p, end, 0, HT, (True, True))
# rugs and marks on the ground
def rug(x0, z0, x1, z1, tint, edge=None, name='carpet', y=.012):
    if edge: flat('solid', x0, z0, x1, z1, y, name, edge); flat('solid', x0 + .1, z0 + .1, x1 - .1, z1 - .1, y + .004, name, tint)
    else: flat('solid', x0, z0, x1, z1, y, name, tint)
rug(9.0, 7.35, 12.3, 9.55, (1.5, .95, .55), (1.6, 1.5, 1.3)); rug(2.1, 8.3, 4.7, 11.95, (.62, 1.05, 1.0), (1.5, 1.4, 1.25)); rug(12.0, 1.9, 15.0, 3.3, (1.45, .95, 1.1), (1.6, 1.5, 1.45)); rug(17.6, 2.2, 19.8, 4.6, (1.5, 1.2, .5), (1.5, .6, .5)); rug(8.0, 3.2, 9.4, 4.1, (1.2, 1.5, 1.45))
for x in (15.35, 20.35): flat('solid', x, 7.7, x + .08, 10.3, .006, 'white', (1.4, 1.1, .3))

# ------------------------------------------------------------------ to Blender: the shell
def picture_material(name, path):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = .8; b.inputs['Specular IOR Level'].default_value = 0
    t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(str(path)); u = nt.nodes.new('ShaderNodeUVMap'); u.uv_map = 'UVMap'; a = nt.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'tint'
    x = nt.nodes.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = 1; L = nt.links.new; L(u.outputs[0], t.inputs[0]); L(t.outputs[0], x.inputs[6]); L(a.outputs[0], x.inputs[7]); L(x.outputs[2], b.inputs['Base Color']); return m
SHELL = picture_material('shell', W / 'tiles.png'); shell = {}
for g, parts in (groups.items() if MODE != 'things' else ()):
    v = np.concatenate([p[0] for p in parts]); uv = np.concatenate([p[2] for p in parts]); tint = np.concatenate([p[3] for p in parts]); f, sm, o = [], [], 0
    for p in parts: f += [tuple(int(i) + o for i in q) for q in p[1]]; sm += [p[4]] * len(p[1]); o += len(p[0])
    me = bpy.data.meshes.new(g); me.from_pydata(v.tolist(), [], f); me.materials.append(SHELL); idx = np.empty(len(me.loops), int); me.loops.foreach_get('vertex_index', idx)
    me.uv_layers.new(name='UVMap').data.foreach_set('uv', uv[idx].ravel()); c = me.color_attributes.new('tint', 'FLOAT_COLOR', 'CORNER'); c.data.foreach_set('color', np.concatenate([tint[idx], np.ones((len(idx), 1))], 1).ravel()); me.polygons.foreach_set('use_smooth', sm)
    ob = bpy.data.objects.new(g, me); scene.collection.objects.link(ob); shell[g] = ob; print(g, sum(len(q) - 2 for q in f), 'triangles')

# ------------------------------------------------------------------ furniture of the home builder
CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}; NC = dict(SCALAR=1, VEC2=2, VEC3=3, VEC4=4)
def acc(g, b, i):
    a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; t = CT[a['componentType']]; n = NC[a['type']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); s = v.get('byteStride') or n * t().itemsize
    raw = np.frombuffer(b, np.uint8, (a['count'] - 1) * s + n * t().itemsize, o); ix = (np.arange(a['count'])[:, None] * s + np.arange(n * t().itemsize)[None]); x = raw[ix].reshape(-1).view(t).reshape(-1, n).astype(np.float64)
    return x / np.iinfo(t).max if a.get('normalized') else x
MATS = {}
def plain(name, color, rough=.7, glow=0.0):
    k = (name, color)
    if k in MATS: return MATS[k]
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Specular IOR Level'].default_value = 0
    if glow: b.inputs['Emission Color'].default_value = (*color, 1); b.inputs['Emission Strength'].default_value = glow
    MATS[k] = m; return m
SIMPLE = dict(glass=(.72, .88, .95), mirror=(.72, .84, .92), chrome=(.62, .65, .7), brushed=(.6, .62, .66), brass=(.85, .6, .25), water=(.2, .7, .85), blackgloss=(.05, .05, .07), blackmetal=None, plastic=None, paint=None, ceramic=None, light=(1.0, .93, .78), screen=(.12, .3, .55), leaf=None, grassblade=None, plume=None, wax=None, sheer=None, shade=None, fire=(1, .45, .1), dirt=(.2, .12, .07))
def surface(kind, color):
    c = hexed(color) if color.startswith('#') else (1, 1, 1)
    if kind in SIMPLE or not (REPO / f'assets/homes/surfaces/{kind}_c.jpg').exists():
        s = SIMPLE.get(kind); c = s if s else c
        if kind in ('leaf', 'grassblade') and color.lower() == '#ffffff': c = (.12, .32, .07)
        return plain(kind, tuple(c), glow=.6 if kind in ('light', 'screen', 'fire') else 0), 1
    k = (kind, color); m1 = SURF.get(kind, {}).get('m') or 1
    if k not in MATS:
        m = bpy.data.materials.new(kind); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = .8; b.inputs['Specular IOR Level'].default_value = 0
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(str(REPO / f'assets/homes/surfaces/{kind}_c.jpg'), check_existing=True); u = nt.nodes.new('ShaderNodeUVMap'); u.uv_map = 'UVMap'; x = nt.nodes.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = 1
        px = np.asarray(t.image.pixels[:4000 * 4]).reshape(-1, 4)[:, :3].mean() if False else (SURF.get(kind, {}).get('mean') or .7)
        gain = 1 / max(.3, px ** 2.2) if SURF.get(kind, {}).get('sat') == 0 else 1.25
        L = nt.links.new; L(u.outputs[0], t.inputs[0]); L(t.outputs[0], x.inputs[6]); x.inputs[7].default_value = (*(min(4, v * gain) for v in c), 1); L(x.outputs[2], b.inputs['Base Color']); MATS[k] = m
    return MATS[k], m1
def furniture(kind, x=0, z=0, r=0, y=0, scale=1.0, paint=None):
    f = (REPO / f'assets/homes/models/{kind}.glb').read_bytes(); l = struct.unpack('<I', f[12:16])[0]; g = json.loads(f[20:20 + l]); b = f[28 + l:]; node = g['nodes'][-1]; t, s = np.array(node.get('translation', [0, 0, 0])), np.array(node.get('scale', [1, 1, 1]))
    slots = dict(PIECES.get(kind, {}).get('slots', {})); slots.update(paint or {}); V, F, UV, mats, mi, o = [], [], [], [], [], 0
    for p in g['meshes'][node['mesh']]['primitives']:
        mt = g['materials'][p['material']]; name = mt.get('name', 'tint'); at_ = p['attributes']; v = acc(g, b, at_['POSITION']) * s + t; idx = acc(g, b, p['indices']).astype(int).ravel(); uv = acc(g, b, at_['TEXCOORD_0']) * mt.get('extras', {}).get('s', 1)
        q = REPO / f'assets/homes/models/{kind}_c.jpg'
        if q.exists() and slots.get(name, ['own'])[0] == 'own':
            m = MATS.get(kind) or picture_material(kind, q); MATS[kind] = m; w = 1; uv = np.stack([uv[:, 0], 1 - uv[:, 1]], 1)
        else: m, w = surface(*slots.get(name, ['paint', '#c8c8c8']))
        V.append(v); F.append(idx.reshape(-1, 3) + o); UV.append(uv / w); mats.append(m); mi += [len(mats) - 1] * (len(idx) // 3); o += len(v)
    V, F, UV = np.concatenate(V) * scale, np.concatenate(F), np.concatenate(UV); a = math.radians(r); c_, s_ = math.cos(a), math.sin(a)
    P = np.stack([V[:, 0] * c_ + V[:, 2] * s_ + x, V[:, 1] + y, -V[:, 0] * s_ + V[:, 2] * c_ + z], 1)
    return mesh(kind, P, F, UV, mats, mi)
def mesh(name, P, F, UV, mats, mi, tint=None):
    me = bpy.data.meshes.new(name); me.from_pydata(np.stack([P[:, 0], -P[:, 2], P[:, 1]], 1).tolist(), [], F.tolist() if hasattr(F, 'tolist') else F)
    for m in mats: me.materials.append(m)
    me.polygons.foreach_set('material_index', mi); idx = np.empty(len(me.loops), int); me.loops.foreach_get('vertex_index', idx); me.uv_layers.new(name='UVMap').data.foreach_set('uv', np.asarray(UV)[idx].ravel()); c = me.color_attributes.new('tint', 'FLOAT_COLOR', 'CORNER'); c.data.foreach_set('color', np.ones(len(idx) * 4))
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); ob = bpy.data.objects.new(name, me); scene.collection.objects.link(ob); bpy.context.view_layer.objects.active = ob; bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=.0005); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT'); bpy.ops.object.shade_smooth_by_angle(angle=math.radians(40)); return ob
def lighter(ob, most):
    n = sum(len(p.vertices) - 2 for p in ob.data.polygons)
    if n > most: m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = most / n; bpy.context.view_layer.objects.active = ob; bpy.ops.object.modifier_apply(modifier='d')
    return ob
PAINTS = {'sofa-line-3': dict(fabric=['velvet', '#e0644a'], pillow=['velvet', '#f2b84b'], pillow2=['boucle', '#fbf3e4']), 'bed-panel': dict(fabric=['velvet', '#8f7fd8']), 'bed-bunk': dict(), 'coupe': dict(), 'hedge': dict(leaf=['hedge', '#9dc27a'])}
FAT = {'coupe': 5200, 'sofa-line-3': 2000, 'bed-panel': 2000, 'bed-bunk': 1500, 'swing-chair': 1000, 'bookcase-styled': 1500, 'hot-tub': 1000}

# ------------------------------------------------------------------ things made here
def solid(prof, n=16, color=(1, 1, 1), at_=(0, 0, 0), rx=0.0, rz=0.0, squash=(1, 1, 1)):
    v, f = [], []; k = len(prof)
    for i in range(n):
        a = i / n * math.tau
        for r, y in prof: v.append((math.sin(a) * r * squash[0], y * squash[1], math.cos(a) * r * squash[2]))
    for i in range(n):
        for j in range(k - 1): f.append((i * k + j, ((i + 1) % n) * k + j, ((i + 1) % n) * k + j + 1, i * k + j + 1))
    v = np.array(v); cx, sx, cz, sz = math.cos(rx), math.sin(rx), math.cos(rz), math.sin(rz); v = v @ np.array([[1, 0, 0], [0, cx, sx], [0, -sx, cx]]) @ np.array([[cz, sz, 0], [-sz, cz, 0], [0, 0, 1]]); return v + np.array(at_), f, color
def sphere(r, color, at_=(0, 0, 0), squash=(1, 1, 1), n=16, **k): m = n // 2 + 1; return solid([(r * math.sin(math.pi * j / m), -r * math.cos(math.pi * j / m)) for j in range(m + 1)], n, color, at_, squash=squash, **k)
def block(x0, y0, z0, x1, y1, z1, color, b=.012):
    c = [(x0, x1), (y0, y1), (z0, z1)]; v = []; f = []
    for ax in range(3):
        for s in (0, 1):
            o = [i for i in range(3) if i != ax]; q = []
            for a, d in ((0, 0), (1, 0), (1, 1), (0, 1)): p = [0, 0, 0]; p[ax] = c[ax][s]; p[o[0]] = c[o[0]][a] + (b if a == 0 else -b); p[o[1]] = c[o[1]][d] + (b if d == 0 else -b); q.append(tuple(p))
            if (s == 1) != (ax != 1): q = q[::-1]
            f.append(tuple(range(len(v), len(v) + 4))); v += q
    v = np.array(v); import itertools
    from mathutils import Vector
    import bmesh
    bm = bmesh.new(); [bm.verts.new(p) for p in v]; h = bmesh.ops.convex_hull(bm, input=bm.verts[:]); bm.normal_update(); bm.verts.index_update(); V = np.array([p.co[:] for p in bm.verts]); F = [tuple(p.index for p in q.verts) for q in bm.faces]; bm.free(); return V, F, color
def own(kind):
    C = hexed; parts = []
    if kind == 'carton':
        parts = [block(-.29, 0, -.23, .29, .488, .23, C('#c9925a'), .008), block(-.3, .485, -.24, .3, .5, .02, C('#d6a068'), .004), block(-.3, .497, -.02, .3, .512, .24, C('#d9a56e'), .004), block(-.045, .3, -.236, .045, .516, .246, C('#f0dcae'), .003), block(-.2, .12, .228, -.05, .24, .234, C('#8a5a30'), .002), block(.08, .1, .228, .2, .13, .234, C('#8a5a30'), .002)]
    if kind == 'cone': parts = [block(-.2, 0, -.2, .2, .045, .2, C('#ff6a1f'), .02), solid([(.155, .045), (.115, .26)], 20, C('#ff6a1f')), solid([(.115, .26), (.088, .4)], 20, C('#ffffff')), solid([(.088, .4), (.07, .5)], 20, C('#ff6a1f')), solid([(.07, .5), (.052, .59)], 20, C('#ffffff')), solid([(.052, .59), (.034, .69), (.02, .7), (0, .7)], 20, C('#ff6a1f'))]
    if kind == 'beachball':
        r, y = .29, .29; n = 24; m = 12; cols = ['#ff4d5e', '#ffffff', '#ffc93c', '#ffffff', '#2ec4c6', '#ffffff']
        for s in range(6):
            v, f = [], []
            for i in range(5):
                a = (s * 4 + i) / n * math.tau
                for j in range(m + 1): h = math.pi * j / m; v.append((math.sin(a) * math.sin(h) * r, y - math.cos(h) * r, math.cos(a) * math.sin(h) * r))
            for i in range(4):
                for j in range(m): q = m + 1; f.append((i * q + j, (i + 1) * q + j, (i + 1) * q + j + 1, i * q + j + 1))
            parts.append((np.array(v), f, C(cols[s])))
        parts.append(sphere(.05, C('#ffffff'), (0, y + r - .035, 0), n=12))
    if kind == 'duck':
        Y = C('#ffd22e'); parts = [solid([(0, 0), (.2, .01), (.29, .1), (.3, .2), (.25, .3), (.12, .36), (0, .37)], 22, Y, squash=(.92, 1, 1.08)), sphere(.155, Y, (0, .5, .12), n=18), solid([(.1, 0), (.05, .1), (0, .17)], 12, Y, (0, .27, -.22), rx=-.75), solid([(.075, 0), (.06, .06), (0, .11)], 12, C('#ff8a1f'), (0, .475, .245), rx=1.5, squash=(1.2, 1, .55))]
        for s in (-1, 1): parts += [sphere(.026, C('#15131a'), (s * .078, .54, .25), n=10), sphere(.13, C('#ffbf1a'), (s * .25, .22, -.02), (.4, .62, 1.1), n=14)]
    if kind == 'bin': parts = [solid([(0, 0), (.17, 0), (.18, .02), (.215, .56), (.22, .57)], 24, C('#4aa3a2')), solid([(.228, .555), (.232, .6), (.21, .64), (.1, .69), (0, .7)], 24, C('#f4f1ea')), sphere(.03, C('#f4f1ea'), (0, .7, 0), n=10), solid([(.196, .2), (.208, .2), (.212, .26), (.2, .26)], 24, C('#f2b84b')), block(-.07, 0, .16, .07, .03, .25, C('#3a3f46'), .01)]
    if kind == 'gnome':
        parts = [solid([(0, 0), (.15, 0), (.18, .06), (.17, .22), (.12, .36), (0, .4)], 18, C('#2f7fd1')), solid([(.176, .13), (.19, .13), (.187, .17), (.17, .17)], 18, C('#4a2f1f')), sphere(.115, C('#f6c9a0'), (0, .45, .01), n=16), solid([(.0, 0), (.1, .03), (.115, .1), (.08, .19), (0, .22)], 14, C('#ffffff'), (0, .25, .055), squash=(1, 1, .75)), solid([(.125, .5), (.13, .53), (.09, .64), (.04, .76), (0, .83)], 18, C('#e23b3b')), sphere(.03, C('#f2a07a'), (0, .455, .125), n=10)]
        for s in (-1, 1): parts += [sphere(.055, C('#3a2a22'), (s * .075, .03, .1), (1, .75, 1.4), n=12), sphere(.014, C('#15131a'), (s * .042, .487, .108), n=8), sphere(.06, C('#2f7fd1'), (s * .16, .28, .03), (.8, 1.6, .9), n=12), sphere(.034, C('#f6c9a0'), (s * .165, .19, .06), n=10)]
    if kind == 'pumpkin':
        for i in range(10): a = i / 10 * math.tau; parts.append(sphere(.15, C('#ff8a24' if i % 2 else '#f5791a'), (math.sin(a) * .145, .2, math.cos(a) * .145), (1, 1.28, 1), n=12))
        parts.append(solid([(.045, 0), (.03, .07), (.035, .13), (0, .135)], 8, C('#5c7a2c'), (0, .355, 0), rz=.2))
    if kind == 'barrel':
        parts = [solid([(0, .02), (.21, .02), (.225, 0), (.265, .2), (.28, .41), (.265, .62), (.225, .82), (.205, .8), (0, .79)], 20, C('#a86a38'))]
        for y in (.1, .28, .54, .72): r = float(np.interp(y, [0, .2, .41, .62, .82], [.225, .265, .28, .265, .225])); parts.append(solid([(r - .012, y - .03), (r + .011, y - .027), (r + .011, y + .027), (r - .012, y + .03)], 20, C('#7d8794')))
    V, F, mats, mi, o = [], [], [], [], 0
    for i, (v, f, c) in enumerate(parts): V.append(v); F += [tuple(int(k) + o for k in q) for q in f]; mats.append(plain(f'{kind}{i}', tuple(c))); mi += [i] * len(f); o += len(v)
    P = np.concatenate(V); return mesh(kind, P, F, np.zeros((len(P), 2)), mats, mi)

# ------------------------------------------------------------------ light
def day():
    wd = bpy.data.worlds.new('w'); scene.world = wd; wd.use_nodes = True; bg = wd.node_tree.nodes['Background']; bg.inputs[0].default_value = (.72, .86, 1, 1); bg.inputs[1].default_value = .78
    d = bpy.data.lights.new('sun', 'SUN'); d.energy = 3.3; d.color = (1, .9, .74); d.angle = math.radians(2.2); o = bpy.data.objects.new('sun', d); scene.collection.objects.link(o)
    from mathutils import Vector
    o.rotation_euler = Vector((.55, .42, -1.0)).to_track_quat('-Z', 'Y').to_euler()  # from the front left, so that what faces the viewer is lit
scene.render.engine = 'CYCLES'; scene.cycles.device = 'CPU'; scene.cycles.use_denoising = True; scene.cycles.max_bounces = 4; scene.cycles.diffuse_bounces = 3; scene.cycles.sample_clamp_indirect = 4; scene.view_settings.view_transform = 'Standard'
def camera(e, a, fov=52):
    from mathutils import Vector
    c = bpy.data.cameras.new('c'); c.lens_unit = 'FOV'; c.angle = math.radians(fov); co = bpy.data.objects.new('c', c); scene.collection.objects.link(co); scene.camera = co; co.location = (e[0], -e[2], e[1]); co.rotation_euler = Vector((a[0] - e[0], -(a[2] - e[2]), a[1] - e[1])).to_track_quat('-Z', 'Y').to_euler()
def shoot(name, w=1200, h=800, n=16): scene.render.resolution_x, scene.render.resolution_y = w, h; scene.cycles.samples = n; scene.render.filepath = str(W / f'{name}.png'); bpy.ops.render.render(write_still=True); print('done', name, round(time.time() - t0), 's')
def glass_look():
    if 'glass' in shell:
        m = plain('pane', (.75, .92, 1.0)); m.node_tree.nodes['Principled BSDF'].inputs['Alpha'].default_value = .25; shell['glass'].data.materials[0] = m; shell['glass'].visible_shadow = False
def out_mesh(o, layers, normals=False):
    """Plain numbers for `finish.py`: a point a corner, equal ones shared: x y z | layers | tint | normal."""
    me = o.data; me.calc_loop_triangles(); n = len(me.loops); idx = np.empty(n, int); me.loops.foreach_get('vertex_index', idx); co = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)[idx]; cols = [np.stack([co[:, 0], co[:, 2], -co[:, 1]], 1)]
    for l in layers: a = np.zeros(n * 2); me.uv_layers[l].data.foreach_get('uv', a); cols.append(a.reshape(-1, 2))
    a = np.empty(n * 4); me.color_attributes['tint'].data.foreach_get('color', a); cols.append(a.reshape(-1, 4)[:, :3])
    if normals: nv = np.empty(n * 3); me.corner_normals.foreach_get('vector', nv); nv = nv.reshape(-1, 3); cols.append(np.stack([nv[:, 0], nv[:, 2], -nv[:, 1]], 1))
    rows = np.concatenate(cols, 1); key = np.round(rows * np.array([2000] * 3 + [16384] * (2 * len(layers)) + [200] * 3 + ([60] * 3 if normals else []))).astype(np.int64); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); tri = np.empty(len(me.loop_triangles) * 3, int); me.loop_triangles.foreach_get('loops', tri); return rows[first].astype(np.float32), inv.ravel()[tri]
def unwrap(obs, margin):
    for o in obs: o.data.uv_layers.new(name='light'); o.data.uv_layers['light'].active = True
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in obs]; bpy.context.view_layer.objects.active = obs[0]
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=margin, area_weight=0, correct_aspect=True, scale_to_bounds=False); bpy.ops.object.mode_set(mode='OBJECT')
def bake(obs, size, kind, samples):
    """One picture for all. They are baked as one joined copy: piece by piece Blender prepares the whole scene again for each (sixteen minutes instead of three)."""
    whole = []
    for o in obs: c = o.copy(); c.data = o.data.copy(); scene.collection.objects.link(c); whole.append(c)
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in whole]; bpy.context.view_layer.objects.active = whole[0]; bpy.ops.object.join(); joined = bpy.context.view_layer.objects.active
    for o in obs: o.hide_render = True
    im = bpy.data.images.new('light', size, size, float_buffer=True)
    for m in {m for o in obs for m in o.data.materials}:
        nt = m.node_tree; t = nt.nodes.new('ShaderNodeTexImage'); t.image = im; u = nt.nodes.new('ShaderNodeUVMap'); u.uv_map = 'light'; nt.links.new(u.outputs[0], t.inputs[0]); nt.nodes.active = t
    bpy.ops.object.select_all(action='DESELECT'); joined.data.uv_layers['light'].active = True; joined.select_set(True); bpy.context.view_layer.objects.active = joined; scene.cycles.samples = samples; s = time.time()
    if kind == 'light': bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=4, margin_type='EXTEND', use_clear=True)
    else: bpy.ops.object.bake(type='COMBINED', margin=5, margin_type='EXTEND', use_clear=True)
    bpy.data.objects.remove(joined, do_unlink=True)
    for o in obs: o.hide_render = False
    px = np.empty(size * size * 4, np.float32); im.pixels.foreach_get(px); L = px.reshape(size, size, 4)[::-1, :, :3]; print(kind, 'baked in', round(time.time() - s), 's; percentiles', np.percentile(L, (50, 90, 99, 99.9)).round(2)); return L

if MODE == 'things':
    day(); bpy.data.objects.remove(bpy.data.objects['sun'], do_unlink=True); bg = scene.world.node_tree.nodes['Background']; bg.inputs[0].default_value = (.95, .97, 1, 1); bg.inputs[1].default_value = .62
    d = bpy.data.lights.new('sun', 'SUN'); d.energy = 1.5; d.color = (1, .95, .86); d.angle = math.radians(60); o = bpy.data.objects.new('sun', d); scene.collection.objects.link(o); o.rotation_euler = (math.radians(12), 0, 0)
    me = bpy.data.meshes.new('g'); me.from_pydata([(-9, -90, -.002), (90, -90, -.002), (90, 9, -.002), (-9, 9, -.002)], [], [(0, 1, 2, 3)]); me.materials.append(plain('ground', (.6, .6, .6))); scene.collection.objects.link(bpy.data.objects.new('g', me))
    THING_PAINT = {'chair-uph': dict(fabric=['velvet', '#3f8f8a']), 'armchair-tub': dict(fabric=['velvet', '#f0a63a']), 'pouf-round': dict(fabric=['velvet', '#e86a8a']), 'chair-office': dict(), 'toilet': dict()}
    obs = []
    for i, t in enumerate(PLAN['things']):
        ob = own(t['id']) if t.get('own') else furniture(t['id'], scale=t.get('scale', 1), paint=THING_PAINT.get(t['id'])); ob = lighter(ob, 900); ob.name = t['id']; ob.location = ((i % 6) * 3.5, -(i // 6) * 3.5, 0); obs.append(ob)
    bpy.context.view_layer.update()
    if len(sys.argv) > 4: camera((8.7, 11, 24), (8.7, 0, 7), 48); shoot('things', 1400, 1000, 24); sys.exit()
    unwrap(obs, .0022); L = bake(obs, 2048, 'both', 64); np.save(W / 'things.npy', L.astype(np.float16)); out = {}
    for ob in obs: out[ob.name + '_v'], out[ob.name + '_f'] = out_mesh(ob, ['light'], True); lo, hi = out[ob.name + '_v'][:, :3].min(0), out[ob.name + '_v'][:, :3].max(0); print(ob.name, len(out[ob.name + '_f']) // 3, 'size', (hi - lo).round(2), 'low', lo.round(2))
    np.savez(W / 'things.npz', **out); print('done', round(time.time() - t0)); sys.exit()

stuff = []
for f in PLAN['fixed']:
    ob = lighter(furniture(f['p'], f['x'], f['z'], f['r'], f.get('y', 0), paint=PAINTS.get(f['p'])), FAT.get(f['p'], 1100)); stuff.append(ob)
print('furniture', sum(len(p.vertices) - 2 for o in stuff for p in o.data.polygons), 'triangles')
day(); glass_look()
if MODE == 'preview':
    kinds = {t['id']: t for t in PLAN['things']}
    for s in PLAN['spots']:
        if R.random() > .7: continue
        t = kinds[R.choice(s['k'])]; ob = own(t['id']) if t.get('own') else furniture(t['id'], scale=t.get('scale', 1)); a = math.radians(s['r']); ob.rotation_euler = (0, 0, a); ob.location = (s['x'], -s['z'], 0)
    v = [float(a) for a in sys.argv[4:10]] or [14, 24, 30, 14, 0, 11]; camera(v[:3], v[3:], 50); shoot(sys.argv[10] if len(sys.argv) > 10 else 'view'); sys.exit()
obs = [shell[g] for g in ('floor', 'solid', 'leaves')]
if '--stuff' not in sys.argv:
    unwrap(obs, .0009); L = bake(obs, 2048, 'light', 48); np.save(W / 'light.npy', L.astype(np.float16)); out = {}
    for g in ('floor', 'solid', 'leaves'): out[g + '_v'], out[g + '_f'] = out_mesh(shell[g], ['UVMap', 'light'])
    v, f = out_mesh(shell['glass'], ['UVMap', 'UVMap']); out['glass_v'], out['glass_f'] = v, f; np.savez(W / 'shell.npz', **out)
if '--shell' not in sys.argv:
    unwrap(stuff, .0012); L = bake(stuff, 2048, 'both', 48); np.save(W / 'stuff.npy', L.astype(np.float16)); V, F, o = [], [], 0
    for ob in stuff: v, f = out_mesh(ob, ['light']); V.append(v); F.append(f + o); o += len(v)
    np.savez(W / 'stuff.npz', v=np.concatenate(V), f=np.concatenate(F))
print('done', round(time.time() - t0))
