"""
Dev Top, step 3: the street, with its light worked out beforehand (docs/GIANTBALL.md).
  python tools/games/giantball/street.py <work folder with tiles.png> <repository> preview [x y z  tx ty tz  name] | bake [size]
Measures come from `engine/field.ts`. Written in the game's coordinates (x, up, z); Blender: (x, -z, up).
"""
import bpy, json, math, random, subprocess, sys, time
import numpy as np
from mathutils import Vector
W, REPO, MODE = sys.argv[1], sys.argv[2], sys.argv[3]
t0 = time.time()
E = f'{REPO}/src/features/games/games/giantball/engine/field.ts'
F = json.loads(subprocess.run(['node', '--no-warnings', '-e', f"import('{E}').then(s=>console.log(JSON.stringify({{X:s.X,Z:s.Z,CUT:s.CUT,TOP:s.TOP,GOAL:s.GOAL,BARS:s.BARS}})))"], capture_output=True, text=True, check=True).stdout)
X, Z, TOP, HALF, HIGH, DEEP = F['X'], F['Z'], F['TOP'], F['GOAL']['half'], F['GOAL']['high'], F['GOAL']['deep']
TILES = ['brick', 'stone', 'panel', 'glass', 'shop', 'shutter', 'door', 'wall', 'asphalt', 'pave', 'truss', 'metal', 'paint', 'hazard', 'awning', 'plain']
SIGNS = ['otel', 'sine', 'cay', 'kitap', 'kebap', 'plak', 'cicek', 'eczane', 'room0', 'room1', 'room2', 'room3', 'shop0', 'shop1', 'shop2', 'more']
QUARTER = dict(screen=(0, .5, .5, 1), arrows=(.5, .5, 1, 1), shop3=(0, 0, .5, .5), white=(.6, .1, .9, .4))
SET = .6   # the houses stand this far behind the wall a player touches, so a balcony never sticks out of it
FLOOR, BAY, GROUND = 3.2, 3.2, 4.4
R = random.Random(11)
groups = {}
def at(name, u, v, inset=.005):
    if name in QUARTER: x0, y0, x1, y1 = QUARTER[name]; u, v, name = x0 + (x1 - x0) * u, y0 + (y1 - y0) * v, 'more'
    names = SIGNS if name in SIGNS else TILES; r, c = divmod(names.index(name), 4); u = inset + u * (1 - 2 * inset); v = inset + v * (1 - 2 * inset); return ((c + u) / 4, 1 - (r + 1 - v) / 4)
def add(group, v, f, uv, tint=(1, 1, 1), smooth=False):
    v = np.asarray(v, float); groups.setdefault(group, []).append((np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1), f, np.asarray(uv, float), np.broadcast_to(np.asarray(tint, float), (len(v), 3)), smooth))
def quad(group, p, name, r=(0, 0, 1, 1), tint=(1, 1, 1)): add(group, p, [(0, 1, 2, 3)], [at(name, *q) for q in ((r[0], r[1]), (r[2], r[1]), (r[2], r[3]), (r[0], r[3]))], tint)

class Face:
    """An upright plane: `a` metres to the right (as seen from the front), height, `d` metres towards the viewer."""
    def __init__(s, x, z, nx, nz): l = math.hypot(nx, nz); s.o = (x, z); s.n = (nx / l, nz / l); s.u = (s.n[1], -s.n[0])
    def p(s, a, y, d=0): return (s.o[0] + s.u[0] * a + s.n[0] * d, y, s.o[1] + s.u[1] * a + s.n[1] * d)
    def rect(s, group, a0, y0, a1, y1, d, name, r=(0, 0, 1, 1), tint=(1, 1, 1)): quad(group, [s.p(a0, y0, d), s.p(a1, y0, d), s.p(a1, y1, d), s.p(a0, y1, d)], name, r, tint)
    def box(s, a0, y0, d0, a1, y1, d1, name='plain', tint=(1, 1, 1), group='solid', bottom=True, top=True, ends=True, front=None):
        fit = lambda w, h: (0, 0, min(1, w / BAY), min(1, h / BAY)); p = s.p
        s.rect(group, a0, y0, a1, y1, d1, front or name, fit(a1 - a0, y1 - y0), tint)
        if ends: quad(group, [p(a0, y0, d0), p(a0, y0, d1), p(a0, y1, d1), p(a0, y1, d0)], name, fit(d1 - d0, y1 - y0), tint); quad(group, [p(a1, y0, d1), p(a1, y0, d0), p(a1, y1, d0), p(a1, y1, d1)], name, fit(d1 - d0, y1 - y0), tint)
        if top: quad(group, [p(a0, y1, d1), p(a1, y1, d1), p(a1, y1, d0), p(a0, y1, d0)], name, fit(a1 - a0, d1 - d0), tint)
        if bottom: quad(group, [p(a0, y0, d0), p(a1, y0, d0), p(a1, y0, d1), p(a0, y0, d1)], name, fit(a1 - a0, d1 - d0), tint)
def cube(lo, hi, name, tint=(1, 1, 1), group='solid', cell=3.0, skip=()):
    """A box with the surface repeated every `cell` metres."""
    (x0, y0, z0), (x1, y1, z1) = lo, hi
    S = dict(front=((x0, y0, z1), (1, 0, 0), (0, 1, 0), x1 - x0, y1 - y0), back=((x1, y0, z0), (-1, 0, 0), (0, 1, 0), x1 - x0, y1 - y0), right=((x1, y0, z1), (0, 0, -1), (0, 1, 0), z1 - z0, y1 - y0), left=((x0, y0, z0), (0, 0, 1), (0, 1, 0), z1 - z0, y1 - y0), top=((x0, y1, z1), (1, 0, 0), (0, 0, -1), x1 - x0, z1 - z0), bottom=((x0, y0, z0), (1, 0, 0), (0, 0, 1), x1 - x0, z1 - z0))
    for k, (o, u, v, w, h) in S.items():
        if k in skip: continue
        nu, nv = max(1, round(w / cell)), max(1, round(h / cell)); o, u, v = map(np.array, (o, u, v))
        for i in range(nu):
            for j in range(nv): a, b, c, d = w * i / nu, w * (i + 1) / nu, h * j / nv, h * (j + 1) / nv; quad(group, [o + u * a + v * c, o + u * b + v * c, o + u * b + v * d, o + u * a + v * d], name, (0, 0, min(1, (b - a) / cell * 1.0 if nu > 1 else w / cell), min(1, (d - c) / cell if nv > 1 else h / cell)), tint)
lamps = []   # (place, energy, colour, size): what lights the street in the bake

PANE = dict(brick=(.24, .2, .76, .84), stone=(.22, .13, .78, .86), panel=(.05, .26, .95, .8), glass=(.012, .17, .988, .99))
WARM = [(1, .82, .55), (1, .74, .46), (1, .9, .72), (.75, .88, 1), (1, .66, .42)]
def house(f, a0, bays, floors, style, tint, shops, signs=(), balcony=0.0, lit=.36):
    w = BAY; top = GROUND + floors * FLOOR; a1 = a0 + bays * w
    for i in range(bays):
        a = a0 + i * w; kind = shops[i % len(shops)]
        if kind == 'door': f.rect('solid', a, 0, a + w, GROUND, 0, 'door', tint=(1.1, 1.05, 1)); f.rect('glow', a + w * .22, GROUND * .39, a + w * .78, GROUND * .72, .012, 'room0', tint=(1, .8, .5)); f.box(a + w * .38, GROUND * .93, 0, a + w * .62, GROUND * .97, .3, 'metal', (.6, .6, .7)); f.rect('glow', a + w * .4, GROUND * .925, a + w * .6, GROUND * .928, .2, 'white', tint=(1, .85, .6))
        elif kind == 'shutter': f.rect('solid', a, 0, a + w, GROUND, 0, 'shutter', tint=R.choice([(.8, .85, 1), (1, .75, .6), (.6, .9, .85)]))
        else:
            f.rect('solid', a, 0, a + w, GROUND, 0, 'shop', tint=R.choice([(1, 1, 1), (.75, .95, 1.1), (1.15, .8, .8), (.8, 1.05, .85)]))
            for k in (0, 1): b = a + w * (.016 + .5 * k); f.rect('glow', b, GROUND * .145, b + w * .468, GROUND * .832, .02, kind, (.5 * k, 0, .5 + .5 * k, 1), (1.05, 1.0, .95))
            if R.random() < .62:   # an awning over it
                c = R.choice([(1, .35, .3), (.35, .7, .95), (1, .75, .3), (.4, .85, .55), (.95, .95, .95)]); y1, y0 = GROUND * .86, GROUND * .7; p = f.p
                quad('solid', [p(a + .1, y0, 1.05), p(a + w - .1, y0, 1.05), p(a + w - .1, y1, .04), p(a + .1, y1, .04)], 'awning', (0, 0, 1, 1), c); quad('solid', [p(a + w - .1, y0 - .03, 1.05), p(a + .1, y0 - .03, 1.05), p(a + .1, y1 - .03, .04), p(a + w - .1, y1 - .03, .04)], 'plain', (0, 0, 1, 1), c); f.rect('solid', a + .1, y0 - .24, a + w - .1, y0, 1.052, 'awning', (0, 0, 1, .15), c)
    # signs above the shops: a band the length of the house
    f.box(a0, GROUND - .12, 0, a1, GROUND + .22, .34, 'metal' if style in ('glass', 'panel') else 'stone', (.9, .9, .95) if style in ('glass', 'panel') else tint)
    for j in range(floors):
        y = GROUND + j * FLOOR; high = y > TOP + 3
        for i in range(bays):
            a = a0 + i * w; k = R.uniform(.93, 1.06); f.rect('solid', a, y, a + w, y + FLOOR, 0, style, tint=tuple(c * k for c in tint)); q = PANE[style]
            if R.random() < lit * (1.25 if style == 'glass' else 1):
                t = R.choice(WARM); b = R.uniform(.45, 1.0); f.rect('glow', a + w * q[0], y + FLOOR * q[1], a + w * q[2], y + FLOOR * q[3], .012, R.choice(['room0', 'room1', 'room1', 'room2', 'room3']), tint=tuple(c * b for c in t))
            elif not high and style in ('brick', 'stone') and R.random() < .5: f.rect('solid', a + w * q[0] + .04, y + FLOOR * .6, a + w * q[2] - .04, y + FLOOR * q[3], .008, 'plain', tint=(.4, .36, .34))
            if not high and style in ('brick', 'stone') and R.random() < balcony and j % 2 == 0:
                f.box(a + .35, y + .04, 0, a + w - .35, y + .2, .58, 'stone', tint, bottom=True); f.box(a + .35, y + 1.02, .5, a + w - .35, y + 1.08, .58, 'metal', (.35, .36, .42))
                for n in range(9): c = a + .4 + n * (w - .8) / 8; f.box(c - .022, y + .2, .52, c + .022, y + 1.02, .56, 'metal', (.35, .36, .42), top=False, bottom=False, ends=False)
                if R.random() < .7: 
                    for n in range(5): c = a + .55 + n * .5; f.box(c, y + .2, .12, c + .34, y + .46, .42, 'plain', (.6, .3, .2)); f.box(c - .05, y + .44, .06, c + .4, y + .82, .5, 'plain', R.choice([(.2, .5, .2), (.3, .6, .25), (.8, .3, .45), (.25, .5, .3)]))
            elif not high and style == 'brick' and R.random() < .16: f.box(a + w * .32, y + FLOOR * .2, 0, a + w * .68, y + FLOOR * .36, .5, 'metal', (.9, .92, .95), front='shutter')
        if style in ('brick', 'stone') and j % 4 == 3: f.box(a0, y + FLOOR - .16, 0, a1, y + FLOOR + .06, .2, 'stone', tint if style == 'stone' else (.9, .8, .72))
    # corners of the house and its cornice
    if style in ('brick', 'stone'):
        c = tint if style == 'stone' else (.92, .82, .74); f.box(a0, 0, 0, a0 + .34, top, .16, 'stone', c, bottom=False); f.box(a1 - .34, 0, 0, a1, top, .16, 'stone', c, bottom=False)
        f.box(a0 - .05, top - .3, 0, a1 + .05, top + .5, .6, 'stone', c); f.box(a0 - .1, top + .5, -.4, a1 + .1, top + .8, .85, 'stone', c)
    else: f.box(a0, 0, 0, a0 + .22, top, .1, 'metal', (.7, .75, .85), bottom=False); f.box(a1 - .22, 0, 0, a1, top, .1, 'metal', (.7, .75, .85), bottom=False); f.box(a0, top, -.4, a1, top + 1.1, .2, 'metal', (.8, .85, .95))
    quad('solid', [f.p(a0, top, 0), f.p(a1, top, 0), f.p(a1, top, -9), f.p(a0, top, -9)], 'plain', (0, 0, 1, 1), (.3, .3, .35))
    # things on the roof
    c = a0 + bays * w * .5
    if style == 'brick':
        for k in range(8): a = k / 8 * math.tau; b = (k + 1) / 8 * math.tau; q = lambda t, y, r=1.7: f.p(c + math.cos(t) * r, y, -3 + math.sin(t) * r); quad('solid', [q(b, top + 2), q(a, top + 2), q(a, top + 5), q(b, top + 5)], 'shutter', (0, 0, 1, 1), (.9, .6, .45)); add('solid', [q(b, top + 5, 1.9), q(a, top + 5, 1.9), f.p(c, top + 6.4, -3)], [(0, 1, 2)], [at('plain', .5, .5)] * 3, (.5, .36, .3))
        for e in (-1.2, 1.2): f.box(c + e - .1, top, -2, c + e + .1, top + 2, -1.8, 'metal', (.5, .5, .55))
    elif style in ('glass', 'panel'): f.box(c - 2.4, top, -5, c + 2.4, top + 2.4, -1.5, 'shutter', (.8, .85, .9)); f.box(c + 1, top + 2.4, -3, c + 1.14, top + 9, -2.86, 'metal', (.7, .7, .75)); f.rect('glow', c + .9, top + 9, c + 1.24, top + 9.34, -2.85, 'white', tint=(1.5, .1, .1))
    for (name, a, y, wd, hg, out, color) in signs:
        a += a0
        if out:   # stands out from the wall like a flag, read from both sides; a player may brush it
            for e in (-1, 1):
                q = [f.p(a + e * .13, y, .12), f.p(a + e * .13, y, .12 + wd), f.p(a + e * .13, y + hg, .12 + wd), f.p(a + e * .13, y + hg, .12)]
                quad('glow', q if e < 0 else [q[1], q[0], q[3], q[2]], name, (0, 0, 1, 1), (1.25, 1.25, 1.25))
            f.box(a - .12, y - .08, .04, a + .12, y + hg + .08, .2 + wd, 'metal', (.4, .42, .5))
        else: f.box(a - .08, y - .08, 0, a + wd + .08, y + hg + .08, .2, 'metal', (.35, .37, .45)); f.rect('glow', a, y, a + wd, y + hg, .215, name, tint=(1.25, 1.25, 1.25))
        lamps.append((f.p(a + wd / 2, y + hg / 2, 1.7), 1100 * max(1, wd * hg / 9), color, 1.2))

RED, CYAN, GOLD, GREEN, BLUE, ORANGE, PINK, MINT = (1, .2, .3), (.3, .8, 1), (1, .7, .25), (.25, 1, .6), (.35, .65, 1), (1, .45, .15), (1, .3, .85), (.3, 1, .75)
BR, BR2, ST, ST2, PA, GL = (1.05, .95, .95), (.9, 1.05, 1.15), (1.1, 1.05, 1.0), (.85, .95, 1.12), (.95, 1.0, 1.1), (1.0, 1.05, 1.2)
west, east = Face(-X - SET, Z - 12, 1, 0), Face(X + SET, -(Z - 12), -1, 0)   # 120 m each, 37.5 bays; a runs along the street
SPLIT = [6, 5, 7, 5, 6, 8]  # 37 bays and a little more
def row(f, order):
    a = .4
    for bays, (floors, style, tint, shops, signs, balcony) in zip(SPLIT, order): house(f, a, bays, floors, style, tint, shops, signs, balcony); a += bays * BAY + .16
S = lambda *x: list(x)
row(west, [(13, 'brick', BR, S('shop0', 'door', 'shop1'), [('otel', .9, 12, 2.6, 10.4, True, RED), ('kebap', 6.6, 5.2, 4.4, 2.6, False, ORANGE)], .3), (16, 'panel', PA, S('shop2', 'shutter', 'shop0', 'door'), [('eczane', 5, 5.1, 5, 2.6, False, MINT)], 0),
           (14, 'stone', ST, S('shop1', 'shop1', 'door', 'shop3'), [('sine', 11, 11, 2.7, 10.8, True, GOLD), ('cicek', 2, 5.1, 4.6, 2.6, False, GREEN)], .34), (18, 'glass', GL, S('shop2', 'shop0'), [('screen', 3, 17.5, 10, 10, False, PINK)], 0), (13, 'brick', BR2, S('door', 'shop3', 'shutter', 'shop1'), [('cay', 17.9, 13, 2.4, 9.6, True, GREEN), ('plak', 5.6, 5.2, 4.6, 2.6, False, PINK)], .3), (15, 'stone', ST2, S('shop0', 'shop2', 'door', 'shop1'), [('kitap', 9, 5.2, 5, 2.8, False, BLUE)], .3)])
row(east, [(15, 'stone', ST2, S('shop3', 'door', 'shop0'), [('kitap', 5, 5.2, 5, 2.8, False, BLUE), ('cay', 18, 12, 2.4, 9.6, True, GREEN)], .32), (18, 'glass', GL, S('shop0', 'shop2'), [('plak', 5.4, 5.1, 5, 2.7, False, PINK)], 0), (13, 'brick', BR, S('shop1', 'shutter', 'door', 'shop0'), [('otel', 1.2, 13, 2.7, 10.8, True, RED), ('kebap', 12, 5.2, 4.6, 2.7, False, ORANGE)], .3),
           (14, 'stone', ST, S('shop3', 'door'), [('screen', 3, 17.5, 10, 10, False, PINK), ('cicek', 5.6, 5.1, 4.6, 2.6, False, GREEN)], .2), (16, 'panel', PA, S('shutter', 'shop2', 'door', 'shop1'), [('eczane', 8, 5.1, 5, 2.6, False, MINT)], 0), (13, 'brick', BR2, S('shop0', 'door', 'shop3', 'shop1'), [('sine', 22, 12, 2.7, 10.8, True, GOLD), ('kebap', 6, 5.2, 4.6, 2.7, False, ORANGE)], .34)])
k = SET / math.sqrt(2)
for sx in (-1, 1):
    for sz in (-1, 1):   # the cut corners, 17 m
        n = (-sx, -sz); f = Face(0, 0, *n); mid = (sx * (X + (X - 12)) / 2 + sx * k, sz * (Z + Z - 12) / 2 + sz * k); f.o = (mid[0] - f.u[0] * 8, mid[1] - f.u[1] * 8)
        house(f, 0, 5, 14 if sx * sz > 0 else 16, 'stone' if sx * sz > 0 else 'glass', ST if sx * sz > 0 else GL, S('shop1', 'door', 'shop0'), [('cicek' if sz > 0 else 'plak', 5.6, 5.1, 4.8, 2.7, False, GREEN if sz > 0 else PINK)], .3)
        for a in (-.36, 16.0): f.box(a, 0, -.4, a + .36, 44, .06, 'metal', (.55, .6, .7), bottom=False)
# ------------------------------------------------------------------ the ends: a gate house over the goal
for sz in (-1, 1):
    f = Face(0, sz * (Z + SET), 0, -sz)
    for a0, a1 in ((-18.6, -HALF - .9), (HALF + .9, 18.6)): 
        for j in range(5): f.rect('solid', a0, j * 3.1, a1, (j + 1) * 3.1, .1, 'wall', tint=(.85, .9, 1.05))
        lamps.append((f.p((a0 + a1) / 2, 9, 2.5), 300, (1, .8, .55), 1))
    for i in range(12):
        for j in range(12):
            a, y = -18.6 + i * 3.1, HIGH + .5 + j * 3.1
            if 3 <= j <= 6 and 2 <= i <= 9: continue
            f.rect('solid', a, y, a + 3.1, y + 3.1, .05, 'wall' if j < 3 else 'panel', tint=(.85, .9, 1.05))
            if j > 6 and R.random() < .4: q = PANE['panel']; f.rect('glow', a + 3.1 * q[0], y + 3.1 * q[1], a + 3.1 * q[2], y + 3.1 * q[3], .065, 'room1', tint=(.8, .75, .65))
    f.box(-19, HIGH + .5, 0, 19, HIGH + 1.3, .6, 'metal', (.8, .85, 1)); f.box(-19, HIGH + 9.4, 0, 19, HIGH + 9.8, .4, 'metal', (.8, .85, 1)); f.box(-19, 52.4, -.4, 19, 53.4, .5, 'metal', (.8, .85, 1))
    f.box(-12.8, 24.6, 0, 12.8, 37.6, .5, 'metal', (.35, .38, .46)); f.rect('board', -12.4, 25, 12.4, 37.2, .52, 'white'); lamps.append((f.p(0, 31, 5), 1500, (.75, .8, 1), 8))
    for a in (-16, 16): f.box(a - .7, 18, 0, a + .7, 40, .5, 'metal', (.5, .55, .66)); f.rect('team', a - .3, 18.4, a + .3, 39.6, .52, 'white')
    # the tunnel behind the goal, and the frame around it
    b = Face(0, sz * (Z + DEEP + .2), 0, -sz)
    for i in range(9):
        for j in range(5): a = -HALF - .2 + i * (2 * HALF + .4) / 9; b.rect('solid', a, j * 3.04, a + (2 * HALF + .4) / 9, (j + 1) * 3.04, 0, 'metal', tint=(.7, .74, .85))
    for sx in (-1, 1):
        g = Face(sx * (HALF + .2), sz * (Z + (DEEP if sx * sz < 0 else 0)) + (0 if sx * sz < 0 else 0), -sx, 0); g.o = (g.o[0], sz * (Z + DEEP / 2) - g.u[1] * DEEP / 2)
        for i in range(4):
            for j in range(5): g.rect('solid', i * DEEP / 4, j * 3.04, (i + 1) * DEEP / 4, (j + 1) * 3.04, 0, 'metal', tint=(.7, .74, .85))
    z0, z1 = sorted((sz * Z, sz * (Z + DEEP + .2)))
    for i in range(9): x0 = -HALF - .2 + i * (2 * HALF + .4) / 9; x1 = x0 + (2 * HALF + .4) / 9; quad('solid', [(x0, HIGH + .2, z0), (x1, HIGH + .2, z0), (x1, HIGH + .2, z1), (x0, HIGH + .2, z1)], 'truss', (0, 0, 1, 1), (.6, .65, .78))
    for a in (-7, 0, 7): lamps.append(((a, HIGH - .5, sz * (Z + DEEP / 2)), 260, (.9, .95, 1), 1.2))
    for a0, y0, a1, y1 in ((-HALF - .9, 0, -HALF, HIGH + .9), (HALF, 0, HALF + .9, HIGH + .9), (-HALF, HIGH, HALF, HIGH + .9)): f.box(a0, y0, 0, a1, y1, SET + .35, 'metal', (1.1, 1.15, 1.3)); f.rect('team', a0 + .22, y0 + (.22 if a1 - a0 > 2 else 0), a1 - .22, y1 - (.22 if a1 - a0 > 2 else 1.1), SET + .37, 'white')
# ------------------------------------------------------------------ bridges and the cube
for B in F['BARS']:
    lo, hi = (B['x0'], B['y0'], B['z0']), (B['x1'], B['y1'], B['z1'])
    if hi[1] < 25:
        cube((lo[0] - 1, lo[1], lo[2]), (hi[0] + 1, hi[1], hi[2]), 'truss', (.95, 1.0, 1.2), cell=2, skip=('left', 'right'))
        for z, s in ((lo[2] - .02, -1), (hi[2] + .02, 1)):
            f = Face(0, z, 0, s)
            for y in (lo[1] + .02, hi[1] - .16): f.rect('glow', -X, y, X, y + .14, .02, 'white', tint=(1.4, .9, .4))
            f.box(-6.4, lo[1] - .3, 0, 6.4, hi[1] + .9, .25, 'metal', (.3, .33, .42))
            for i in range(4): f.rect('glow', -6 + i * 3, lo[1] - .1, -3 + i * 3, hi[1] + .7, .27, 'arrows', (0, 0, 1, 1) if s < 0 else (1, 0, 0, 1), (1.6, 1.0, .25))
        lamps.append(((0, lo[1] - .6, (lo[2] + hi[2]) / 2), 420, (1, .72, .4), 3)); lamps.append(((-18, lo[1] - .6, (lo[2] + hi[2]) / 2), 300, (1, .72, .4), 2)); lamps.append(((18, lo[1] - .6, (lo[2] + hi[2]) / 2), 300, (1, .72, .4), 2))
    else:
        cube(lo, hi, 'metal', (.5, .55, .7), cell=2.7)
        for x, z, nx, nz in ((0, hi[2], 0, 1), (0, lo[2], 0, -1), (hi[0], 0, 1, 0), (lo[0], 0, -1, 0)): f = Face(x, z, nx, nz); f.rect('board', -3.7, lo[1] + .4, 3.7, hi[1] - .4, .05, 'white'); f.box(-4.1, hi[1] - .3, 0, 4.1, hi[1] + .2, .3, 'metal', (.8, .85, 1)); f.box(-4.1, lo[1] - .2, 0, 4.1, lo[1] + .3, .3, 'metal', (.8, .85, 1))
        for a in (-3, 3):
            for b in (-3, 3): cube((a - .05, hi[1], b - .05), (a + .05, TOP + 3, b + .05), 'metal', (.4, .4, .5), cell=3, skip=('top', 'bottom'))
        lamps.append(((0, lo[1] - .8, 0), 900, (.75, .85, 1), 5))
# ------------------------------------------------------------------ the net of lights over the street: wires with bulbs
for i in range(17):
    z = -64 + i * 8; n = 14
    for j in range(n):
        a, b = [(-X - 1 + (2 * X + 2) * q / n, TOP + 3.2 - 2.2 * math.sin(math.pi * q / n)) for q in (j, j + 1)]
        for e in ((0, .05), (.05, 0)): quad('wire', [(a[0], a[1] - e[0], z - e[1]), (b[0], b[1] - e[0], z + 0 - e[1]), (b[0], b[1] + e[0], z + e[1]), (a[0], a[1] + e[0], z + e[1])], 'plain', (0, 0, 1, 1), (.1, .1, .12))
        c = [(1, .8, .5), (1, .45, .35), (.45, .85, 1), (1, .85, .35)][(i + j) % 4]; x, y = b[0], b[1] - .22
        if j < n - 1:
            v = [(x, y + .26, z), (x + .2, y, z), (x, y, z + .2), (x - .2, y, z), (x, y, z - .2), (x, y - .26, z)]; add('glow', v, [(0, 2, 1), (0, 3, 2), (0, 4, 3), (0, 1, 4), (5, 1, 2), (5, 2, 3), (5, 3, 4), (5, 4, 1)], [at('white', .5, .5)] * 6, tuple(1.6 * q for q in c))
    if i % 2 == 0: lamps.append(((-12, TOP + 1, z), 700, (1, .84, .62), 7)); lamps.append(((12, TOP + 1, z), 700, (1, .84, .62), 7))
# ------------------------------------------------------------------ small things along the houses
for f in (west, east):
    a = 3.0
    while a < 118:
        k = R.random()
        if k < .34:   # a tree in a box, close to the wall
            f.box(a - .5, 0, .05, a + .5, .6, 1.05, 'stone', (.7, .72, .78), bottom=False)
            for _ in range(16): q = R.uniform(0, math.tau); r = R.uniform(.1, .52); y = R.uniform(.7, 2.6); s = R.uniform(.22, .42); f.box(a + math.cos(q) * r - s, y - s, .55 + math.sin(q) * r - s, a + math.cos(q) * r + s, y + s, .55 + math.sin(q) * r + s * .9, 'plain', (.12 + R.random() * .1, .34 + R.random() * .2, .14))
        elif k < .5: f.box(a - .36, 0, .1, a + .36, 1.05, .75, 'metal', (.4, .62, .5), bottom=False); f.box(a - .42, 1.05, .05, a + .42, 1.17, .8, 'metal', (.3, .5, .4))
        elif k < .68: f.box(a - .9, .42, .2, a + .9, .5, .7, 'shutter', (.9, .6, .4)); f.box(a - .8, 0, .25, a - .7, .42, .65, 'metal', (.4, .42, .5)); f.box(a + .7, 0, .25, a + .8, .42, .65, 'metal', (.4, .42, .5))
        # a lantern on the wall
        c = a + 2.6; f.box(c - .05, 5.6, 0, c + .05, 5.7, .55, 'metal', (.25, .26, .3)); f.box(c - .16, 5.16, .4, c + .16, 5.58, .7, 'white', (1.7, 1.25, .75), group='glow'); f.box(c - .2, 5.58, .36, c + .2, 5.66, .74, 'metal', (.25, .26, .3))
        lamps.append((f.p(c, 4.9, 1.1), 330, (1, .7, .38), .3))
        a += R.uniform(6.6, 9.2)
# the ground: a plain sheet, drawn by the game (`view/street.ts`); small fields so that its light has somewhere to live
w0, d0 = X + SET + .2, Z + DEEP + .4
for i in range(12):
    for j in range(36): x0, x1, z0, z1 = -w0 + i * w0 / 6, -w0 + (i + 1) * w0 / 6, -d0 + j * d0 / 18, -d0 + (j + 1) * d0 / 18; quad('floor', [(x0, 0, z1), (x1, 0, z1), (x1, 0, z0), (x0, 0, z0)], 'plain', (.2, .2, .8, .8), (.16, .17, .2))

# ------------------------------------------------------------------ to Blender
bpy.ops.wm.read_factory_settings(use_empty=True); scene = bpy.context.scene
def material(name, picture, glows):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = .7; b.inputs['Specular IOR Level'].default_value = .0; L = nt.links.new
    a = nt.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'tint'; x = nt.nodes.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = 1; L(a.outputs[0], x.inputs[7]); x.inputs[6].default_value = (1, 1, 1, 1)
    if picture: t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(picture); u = nt.nodes.new('ShaderNodeUVMap'); u.uv_map = 'UVMap'; L(u.outputs[0], t.inputs[0]); L(t.outputs[0], x.inputs[6])
    if glows: b.inputs['Base Color'].default_value = (0, 0, 0, 1); L(x.outputs[2], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = glows
    else: L(x.outputs[2], b.inputs['Base Color'])
    return m
MAT = dict(solid=material('solid', f'{W}/tiles.png', 0), glow=material('glow', f'{REPO}/assets/games/giantball/signs.jpg', 2.2), floor=material('floor', None, 0), white=material('white', None, 1.6))
objs = {}
for g, parts in groups.items():
    v = np.concatenate([p[0] for p in parts]); uv = np.concatenate([p[2] for p in parts]); tint = np.concatenate([p[3] for p in parts]); f, sm, o = [], [], 0
    for p in parts: f += [tuple(int(i) + o for i in q) for q in p[1]]; sm += [p[4]] * len(p[1]); o += len(p[0])
    me = bpy.data.meshes.new(g); me.from_pydata(v.tolist(), [], f); me.materials.append(MAT[g if g in MAT else 'solid' if g == 'wire' else 'white']); idx = np.empty(len(me.loops), int); me.loops.foreach_get('vertex_index', idx)
    me.uv_layers.new(name='UVMap').data.foreach_set('uv', uv[idx].ravel()); c = me.color_attributes.new('tint', 'FLOAT_COLOR', 'CORNER'); c.data.foreach_set('color', np.concatenate([tint[idx], np.ones((len(idx), 1))], 1).ravel()); me.polygons.foreach_set('use_smooth', sm)
    ob = bpy.data.objects.new(g, me); scene.collection.objects.link(ob); objs[g] = ob; print(g, sum(len(q) - 2 for q in f), 'triangles')

# ------------------------------------------------------------------ light
wd = bpy.data.worlds.new('w'); scene.world = wd; wd.use_nodes = True; bg = wd.node_tree.nodes['Background']; bg.inputs[0].default_value = (.24, .3, .72, 1); bg.inputs[1].default_value = .24
def lamp(kind, energy, color, to, **k):
    d = bpy.data.lights.new('l', kind); d.energy = energy; d.color = color
    for a, b in k.items(): setattr(d, a, b)
    o = bpy.data.objects.new('l', d); o.location = (to[0], -to[2], to[1]); scene.collection.objects.link(o); return o
for to, e, c, s in lamps: lamp('POINT', e * 1.0, c, to, shadow_soft_size=s)
lamp('SUN', .4, (.62, .72, 1), (0, 10, 0), angle=.12).rotation_euler = (math.radians(28), math.radians(-24), 0)
scene.render.engine = 'CYCLES'; scene.cycles.device = 'CPU'; scene.cycles.use_denoising = True; scene.cycles.max_bounces = 4; scene.cycles.diffuse_bounces = 3; scene.cycles.sample_clamp_indirect = 4; scene.cycles.use_light_tree = True

if MODE == 'preview':
    scene.view_settings.view_transform = 'AgX'; c = bpy.data.cameras.new('c'); c.lens_unit = 'FOV'; c.angle = math.radians(72); co = bpy.data.objects.new('c', c); scene.collection.objects.link(co); scene.camera = co
    v = [float(a) for a in sys.argv[4:10]] or [0, 9, 40, 0, 12, -40]; e, a = np.array(v[:3]), np.array(v[3:])
    co.location = (e[0], -e[2], e[1]); co.rotation_euler = Vector((a[0] - e[0], -(a[2] - e[2]), a[1] - e[1])).to_track_quat('-Z', 'Y').to_euler()
    out = sys.argv[10] if len(sys.argv) > 10 else 'view'; scene.render.resolution_x, scene.render.resolution_y = 1200, 620; scene.cycles.samples = 16; scene.render.filepath = f'{W}/{out}.png'; bpy.ops.render.render(write_still=True); print('done', round(time.time() - t0)); sys.exit()

# ------------------------------------------------------------------ bake: the ground and the houses share one picture of light
SIZE = int(sys.argv[4]) if len(sys.argv) > 4 else 2048
obs = [objs[g] for g in ('floor', 'solid')]
for o in obs: o.data.uv_layers.new(name='light'); o.data.uv_layers['light'].active = True
bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in obs]; bpy.context.view_layer.objects.active = obs[0]
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=.0005)
bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=.0006, area_weight=0, correct_aspect=True, scale_to_bounds=False); bpy.ops.object.mode_set(mode='OBJECT')
im = bpy.data.images.new('light', SIZE, SIZE, float_buffer=True)
for k in ('solid', 'floor'): nt = MAT[k].node_tree; t = nt.nodes.new('ShaderNodeTexImage'); t.image = im; u = nt.nodes.new('ShaderNodeUVMap'); u.uv_map = 'light'; nt.links.new(u.outputs[0], t.inputs[0]); nt.nodes.active = t
scene.cycles.samples = 96; s = time.time(); bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=3, margin_type='EXTEND', use_clear=True)
px = np.empty(SIZE * SIZE * 4, np.float32); im.pixels.foreach_get(px); L = px.reshape(SIZE, SIZE, 4)[::-1, :, :3]; np.save(f'{W}/light.npy', L.astype(np.float16)); print('baked in', round(time.time() - s), 's; percentiles', np.percentile(L, (50, 90, 99, 99.9)).round(2))
out = {}
for g, o in objs.items():   # plain numbers for `finish.py`: a point a corner, equal ones shared
    me = o.data; me.calc_loop_triangles(); n = len(me.loops); idx = np.empty(n, int); me.loops.foreach_get('vertex_index', idx); co = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)[idx]
    a = np.empty(n * 2); me.uv_layers['UVMap'].data.foreach_get('uv', a); b = np.zeros(n * 2)
    if 'light' in me.uv_layers: me.uv_layers['light'].data.foreach_get('uv', b)
    c = np.empty(n * 4); me.color_attributes['tint'].data.foreach_get('color', c); T = np.empty(len(me.loop_triangles) * 3, int); me.loop_triangles.foreach_get('loops', T)
    V = np.concatenate([co[:, :1], co[:, 2:], -co[:, 1:2], a.reshape(-1, 2), b.reshape(-1, 2), c.reshape(-1, 4)[:, :3]], 1); V, inv = np.unique(V.round(5), axis=0, return_inverse=True); out[f'{g}_v'] = V.astype(np.float32); out[f'{g}_f'] = inv.ravel()[T]
np.savez_compressed(f'{W}/street.npz', **out); print('done', round(time.time() - t0))
