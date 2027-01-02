"""
The three places of Kafa Topu that are built and lit in Blender (docs/ARENA.md, docs/HEADBALL.md): the court between the houses, the roof over the city, the night in the
snow. Two models with a picture each, the light in it; goals, players and people are drawn by the game.

    python3 tools/games/headball/pitches.py <work folder> <street|roof|snow> <near|far> [samples]           -> assets/games/headball<name>/<near|far>.{glb,jpg}
    python3 tools/games/headball/pitches.py <work folder> <street|roof|snow> look [x y z tx ty tz [lens]]   -> <work folder>/<name>.png

x to the right, y up, z towards the camera; the ball is played at z = 0, the camera stands at z = 22.
"""
import math
import random
import sys
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'dragon/worlds'))
from kit import Mesh, box, fbm, ico, lathe, light, outward, photo, rock, rot, run, tube  # noqa: E402

WORK, NAME = Path(sys.argv[1]), sys.argv[2]
sys.argv = [sys.argv[0], sys.argv[1], *sys.argv[3:]]
R = random.Random(11)
SURFACES = {}


def sur(name, tex, size, rgb, **more):
    """A photographed surface brought to this colour on the average (linear light)."""
    a = np.asarray(Image.open(photo(WORK, tex)[0]).convert('RGB').resize((64, 64))) / 255.0; mean = np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4).reshape(-1, 3).mean(0)
    SURFACES[name] = dict(tex=tex, size=size, tint=tuple(float(c / q) for c, q in zip(rgb, mean)), dark=(.80, .80, .84), light=(1.14, 1.12, 1.08), **more)


def plain(name, rgb): SURFACES[name] = dict(tint=rgb)
def glow(name, rgb, much): SURFACES[name] = dict(glow=(rgb, much))


def quad(m, a, b, c, d, mat, share=1.0): m.add([a, b, c, d], [(0, 1, 2), (0, 2, 3)], mat, share); return m
def face(m, x, y, w, h, z, mat, share=1.0): return quad(m, (x - w / 2, y, z), (x + w / 2, y, z), (x + w / 2, y + h, z), (x - w / 2, y + h, z), mat, share)


def ground(m, mat, x0, x1, z0, z1, n=10, share=1.0, y=0.0, wave=None):
    xs, zs = np.linspace(x0, x1, n * 2 + 1), np.linspace(z0, z1, n + 1); v = [(x, y + (wave(x, z) if wave else 0), z) for z in zs for x in xs]; w = len(xs)
    f = [t for i in range(n) for k in range(w - 1) for t in ((i * w + k, (i + 1) * w + k, i * w + k + 1), (i * w + k + 1, (i + 1) * w + k, (i + 1) * w + k + 1))]; m.add(v, f, mat, share, wave is not None); return m


def bulb(m, at, r=.07, mat='bulb', share=1.5): v, f = ico(1); m.add(v * r + np.array(at), f, mat, share)


def garland(m, a, b, sag, n, r=.07, mats=('bulb',)):
    a, b = np.array(a, float), np.array(b, float); P = [a + (b - a) * t - np.array((0, sag * 4 * t * (1 - t), 0)) for t in np.linspace(0, 1, n * 2 + 1)]; tube(m, P, .018, 'black', 3, .4, False)
    for i, p in enumerate(P[1::2]): bulb(m, p - np.array((0, r * 1.3, 0)), r, mats[i % len(mats)])


def lamp_post(m, x, z, h=4.6, arm=.9, mat='iron', side=1):
    lathe(m, [(.05, h), (.06, h * .5), (.09, .9), (.13, .8), (.13, .2), (.20, .12), (.20, 0)], (x, 0, z), mat, 10, .9); tube(m, [(x, h, z), (x + side * arm * .4, h + .35, z), (x + side * arm, h + .30, z)], .04, mat, 6, .9)
    at = (x + side * arm, h - .05, z); lathe(m, [(0, .36), (.10, .33), (.26, .12), (.28, .06), (.24, .06)], at, mat, 12, 1.2); lathe(m, [(.20, .07), (.17, -.06), (0, -.12)], at, 'bulb', 12, 1.2)


# ------------------------------------------------------------------ the street
def leaves(m, at, r, seed, mats, n=5, share=.55):
    """A crown: a few dark rough balls, and over them leaves that stand out, each a bent blade."""
    q = random.Random(seed); at = np.array(at, float); V, F_ = [], {k: [] for k in mats}
    for k in range(n):
        a = k / n * math.tau + q.random(); d = r * q.uniform(.35, .62) if k else 0; v, f = ico(2); s = r * q.uniform(.50, .68); c = at + np.array((math.cos(a) * d, q.uniform(-.25, .35) * r, math.sin(a) * d * .8)); v = v * (1 + (fbm(v * 2.6 + seed + k * 3.1) - .47)[:, None] * .9) * np.array((s, s * .82, s))
        m.add(v * .86 + c, outward(v, f), mats[-1], share * .7, True)
        for _ in range(int(20 + 62 * min(1, r))):
            p = np.array([q.gauss(0, 1) for _ in range(3)]); p /= np.linalg.norm(p); p[2] = abs(p[2]) * .9 if q.random() < .75 else p[2]; o = c + p * np.array((s, s * .82, s)) * q.uniform(.86, 1.12); u = np.cross(p, (q.uniform(-1, 1), q.uniform(-1, 1), q.uniform(-1, 1))); u /= max(1e-6, np.linalg.norm(u)); w = np.cross(p, u); l = (.10 + .16 * min(1.4, r)) * q.uniform(.7, 1.2)
            b = len(V); V += [o - u * l, o - w * l * .42 + p * l * .22, o + u * l * 1.1 - p * l * .1, o + w * l * .42 + p * l * .22]; F_[mats[q.randrange(len(mats) - 1)] if q.random() < .8 else mats[0]] += [(b, b + 1, b + 2), (b, b + 2, b + 3)]
    V = np.array(V)
    for k, f in F_.items():
        if f:
            f = np.array(f); fn = np.cross(V[f[:, 1]] - V[f[:, 0]], V[f[:, 2]] - V[f[:, 0]]); turn = fn[:, 2] < 0; f[turn] = f[turn][:, ::-1]; m.add(V, f, k, share)


def window(m, x, y, z, w, h, pane, frame='white', shutter=None, cross=True, sill=True):
    face(m, x, y, w, h, z + .02, pane, 1.0); t = .07
    for dx in (-w / 2, w / 2): box(m, (x + dx, y + h / 2, z + .05), (t, h + t, .12), frame, None, .9, .015, ('z-',))
    for dy in (0, h): box(m, (x, y + dy, z + .05), (w + t, t, .12), frame, None, .9, .015, ('z-',))
    if cross: box(m, (x, y + h / 2, z + .05), (.05, h, .07), frame, None, .8, .01, ('z-',)); box(m, (x, y + h * .68, z + .05), (w, .045, .07), frame, None, .8, .01, ('z-',))
    if sill: box(m, (x, y - .07, z + .12), (w + .30, .09, .30), 'stone', None, .9, .02, ('z-',))
    if shutter:
        for s in (-1, 1):
            box(m, (x + s * (w * .75 + .06), y + h / 2, z + .05), (w * .46, h + .06, .05), shutter, None, .9, .012, ('z-',))
            for k in range(6): box(m, (x + s * (w * .75 + .06), y + h * (k + .6) / 6.2, z + .085), (w * .36, .05, .03), shutter, None, .7, .008, ('z-',))


def balcony(m, x, y, z, w, kind, q):
    box(m, (x, y - .08, z + .50), (w, .14, 1.0), 'stone', None, .9, .03, ('z-',)); rail = [(x - w / 2 + .05, z + .03), (x - w / 2 + .05, z + .96), (x + w / 2 - .05, z + .96), (x + w / 2 - .05, z + .03)]
    for h in (.06, .92): tube(m, [(a, y + h, b) for a, b in rail], .028, 'iron', 4, .7, False, False)
    for (a, b), (c, d) in zip(rail, rail[1:]):
        n = max(2, int(math.hypot(c - a, d - b) / .17))
        for k in range(n + 1): px, pz = a + (c - a) * k / n, b + (d - b) * k / n; tube(m, [(px, y + .05, pz), (px, y + .5, pz + (.06 if b == d else 0)), (px, y + .92, pz)], .012, 'iron', 3, .4, False, False)
    if kind == 'wash':
        colors = ['red', 'white', 'sea', 'sun', 'blue', 'rose']; px = x - w / 2 + .25; tube(m, [(x - w / 2, y + 1.55, z + 1.25), (x + w / 2, y + 1.55, z + 1.25)], .012, 'white', 3, .5, False)
        for s in (-1, 1): tube(m, [(x + s * (w / 2 - .05), y + .9, z + .96), (x + s * (w / 2 - .05), y + 1.56, z + 1.26)], .018, 'iron', 4, .5)
        while px < x + w / 2 - .25:
            ww, hh = q.uniform(.26, .48), q.uniform(.45, .85); n = 4; v = [(px + ww * i / n, y + 1.55 - hh * j / 3 - .02 * abs(i - 2), z + 1.25 + .05 * math.sin(i * 2.1 + px * 5) * j / 3) for j in range(4) for i in range(n + 1)]
            f = [t for j in range(3) for i in range(n) for t in ((j * 5 + i, (j + 1) * 5 + i, j * 5 + i + 1), (j * 5 + i + 1, (j + 1) * 5 + i, (j + 1) * 5 + i + 1))]; m.add(v, f, q.choice(colors), .9, True); px += ww + .08
    else:
        for k in range(4):
            px = x - w / 2 + .3 + k * (w - .6) / 3; box(m, (px, y + .80, z + 1.05), (.34, .18, .18), 'clay', None, .9, .02); leaves(m, (px, y + 1.0, z + 1.05), .22, int(px * 31) % 97, ('leaf', 'flower' if k % 2 else 'leaf2', 'leaf3'), 2, .7)


def awning(m, x, y, z, w, colors, deep=1.05):
    n = int(w / .32)
    for k in range(n):
        a, b = x - w / 2 + w * k / n, x - w / 2 + w * (k + 1) / n; c = colors[k % 2]; v = [(a, y, z), (b, y, z), (b, y - .42, z + deep), (a, y - .42, z + deep), ((a + b) / 2, y - .74, z + deep + .02), (a, y - .60, z + deep + .02), (b, y - .60, z + deep + .02)]
        m.add(v, [(0, 3, 1), (1, 3, 2), (3, 5, 2), (2, 5, 6), (5, 4, 6)], c, 1.1)


def house(m, x, w, z, floors, wall, seed, shop=None, trim='white', shutter=None, lit=.4):
    q = random.Random(seed); g, h = 3.5, 2.85; top = g + floors * h; box(m, (x, top / 2, z - 2), (w, top, 4), wall, None, 1.0, .04, ('z-', 'y-'))
    box(m, (x, g - .12, z + .08), (w + .1, .22, .34), 'stone', None, .9, .04, ('z-',)); box(m, (x, top + .1, z + .12), (w + .3, .28, .6), 'stone', None, .9, .05, ('z-',)); box(m, (x, top + .5, z - .15), (w, .55, .3), wall, None, .8, .03, ('z-',))
    for s in (-1, 1): box(m, (x + s * (w / 2 - .14), g + (top - g) / 2, z + .05), (.28, top - g, .14), trim, None, .8, .03, ('z-',))
    n = max(2, int(w / 1.9)); step = w / n
    for fl in range(floors):
        y = g + fl * h + .75
        for k in range(n):
            px = x - w / 2 + step * (k + .5); pane = 'lit' if q.random() < lit else 'lit2' if q.random() < .3 else 'glass'; door = n >= 3 and k == n // 2 and (fl + seed) % 2 == 0
            if door: window(m, px, y - .62, z, 1.25, 2.15, pane, trim, None, True, False); balcony(m, px, y - .66, z, min(step * 1.6, 2.7), 'wash' if (fl + seed) % 4 < 2 else 'pots', q)
            else:
                window(m, px, y, z, .95, 1.45, pane, trim, shutter)
                if q.random() < .28: box(m, (px + .1, y - .46, z + .22), (.74, .46, .36), 'white', None, 1.0, .04, ('z-',)); lathe(m, [(.17, .0), (.13, .015), (0, .01)], (px + .0, y - .46, z + .41), 'glass', 12, 1.2, rot(math.pi / 2, 0, 0), False)
    if shop:
        kind, c = shop; face(m, x, .0, w - .5, g - .35, z + .03, 'dark'); face(m, x - w * .16, .55, w * .5, 1.85, z + .06, 'shop', 1.2)
        for k in range(4): box(m, (x - w * .41 + w * .5 * k / 3, 1.5, z + .09), (.07, 1.95, .1), 'woodx', None, .9, .01, ('z-',))
        box(m, (x - w * .16, .27, z + .15), (w * .54, .55, .3), 'woodx', None, .9, .03, ('z-',)); face(m, x + w * .28, .0, 1.0, 2.3, z + .06, 'shop', .9); box(m, (x + w * .28, 2.35, z + .1), (1.15, .1, .14), 'woodx', None, .8, .02, ('z-',)); box(m, (x + w * .28 - .55, 1.15, z + .1), (.1, 2.4, .14), 'woodx', None, .8, .02, ('z-',)); box(m, (x + w * .28 + .55, 1.15, z + .1), (.1, 2.4, .14), 'woodx', None, .8, .02, ('z-',))
        awning(m, x, 2.95, z + .1, w - .5, c); box(m, (x, 3.16, z + .2), (w - .6, .36, .1), c[0], None, 1.0, .03, ('z-',))
        # shelves behind the glass, full
        for y in (1.28, 1.86):
            box(m, (x - w * .16, y, z + .09), (w * .5, .045, .05), 'woodx', None, .8, .01, ('z-',)); q2 = random.Random(seed + int(y * 9)); px = x - w * .39
            while px < x + w * .07: ww, hh = q2.uniform(.09, .17), q2.uniform(.16, .36); box(m, (px + ww / 2, y + hh / 2 + .02, z + .085), (ww, hh, .03), q2.choice(('clay', 'bread', 'red', 'sea', 'sun', 'cloth3', 'iron')), None, .9, .012, ('z-', 'y-')); px += ww + q2.uniform(.03, .10)
        # goods in the window: round loaves, bottles, fruit
        for k in range(9):
            px = x - w * .38 + w * .45 * k / 8
            if kind == 'bread': lathe(m, [(0, .10), (.14, .07), (.17, 0)], (px, .62, z + .22), 'bread', 9, 1.1)
            elif kind == 'tea': lathe(m, [(0, .30), (.05, .28), (.05, .2), (.09, .14), (.09, 0)], (px, .56, z + .22), ('red', 'sun', 'sea')[k % 3], 7, 1.0)
            else:
                for j in range(3): v, f = ico(1); m.add(v * .085 + np.array((px + (j - 1) * .11, .64 + (.09 if j == 1 else 0), z + .26)), f, ('red', 'sun', 'orange')[k % 3], 1.0, True)
    # the roof: tank, chimney, dish, aerial
    box(m, (x - w * .28, top + .95, z - 1.4), (.6, 1.2, .6), 'brick', None, .7, .03); lathe(m, [(0, 1.5), (.42, 1.42), (.45, 1.3), (.45, .3), (.42, .2), (0, .2)], (x + w * .22, top + .1, z - 1.6), 'metal', 14, .7)
    lathe(m, [(.42, .16), (.30, .06), (0, 0)], (x + w * .02, top + 1.15, z - .3), 'white', 14, .9, rot(1.0, .4, 0)); tube(m, [(x + w * .02, top + .2, z - .5), (x + w * .02, top + 1.2, z - .35)], .03, 'iron', 4, .6)
    ax = x + w * .36; tube(m, [(ax, top, z - .8), (ax, top + 2.2, z - .8)], .025, 'iron', 4, .5)
    for k in range(4): tube(m, [(ax - .5 + k * .08, top + 1.5 + k * .2, z - .8), (ax + .5 - k * .08, top + 1.5 + k * .2, z - .8)], .014, 'iron', 3, .4)


def street():
    sur('court', 'asphalt_02', 3.2, (.135, .30, .205), flat=((.25, .25, .25), .25)); sur('court2', 'asphalt_02', 3.2, (.42, .135, .085), flat=((.25, .25, .25), .25)); sur('road', 'asphalt_02', 2.6, (.16, .155, .15)); sur('pave', 'cobblestone_floor_08', 2.0, (.34, .31, .27))
    for n, c in dict(ochre=(.72, .44, .15), salmon=(.66, .28, .19), mint=(.33, .50, .40), cream=(.74, .62, .43), sky=(.28, .42, .55), rosew=(.58, .30, .30)).items(): sur(n, 'plastered_wall_04', 3.0, c, bump=.5)
    sur('stone', 'plastered_wall_04', 1.6, (.60, .55, .47)); sur('brick', 'red_brick_03', 1.8, (.36, .15, .09)); sur('wall', 'painted_concrete', 2.4, (.58, .54, .47)); sur('woodx', 'brown_planks_03', 1.2, (.24, .11, .05)); sur('bark', 'bark_brown_02', 1.2, (.20, .14, .09)); sur('metal', 'plastered_wall_04', 1.0, (.42, .45, .48))
    for n, c in dict(white=(.78, .76, .71), red=(.62, .045, .04), sun=(.85, .50, .04), sea=(.05, .42, .40), blue=(.06, .17, .52), rose=(.72, .20, .30), orange=(.80, .24, .03), dark=(.05, .04, .04), glass=(.10, .15, .20), iron=(.045, .05, .055), black=(.02, .02, .02), clay=(.45, .17, .08), leaf=(.10, .20, .035), leaf2=(.17, .28, .05), leaf3=(.07, .15, .04), flower=(.75, .10, .22), bread=(.62, .32, .10), cloth3=(.50, .40, .28), violet=(.27, .12, .52), cat=(.62, .30, .09)).items(): plain(n, c)
    glow('lit', (1.0, .58, .22), .95); glow('lit2', (.50, .56, .66), .42); glow('shop', (1.0, .56, .20), .85); glow('bulb', (1.0, .80, .48), 7.0)
    m = Mesh(); ground(m, 'court', -6.9, 6.9, -3.3, 5.5, 6, 1.5); ground(m, 'court2', -14, -6.9, -3.3, 5.5, 4, 1.1); ground(m, 'court2', 6.9, 14, -3.3, 5.5, 4, 1.1); ground(m, 'pave', -18, 18, -6.6, -3.3, 5, .8, -.02); ground(m, 'road', -18, 18, -9.0, -6.6, 5, .6, -.06)
    # the low wall round the court, painted by the children of the street
    L = 28.0; n = 56; paint = ['sun', 'red', 'sea', 'blue', 'rose', 'violet', 'orange', 'white']
    box(m, (0, .45, -3.55), (L, .9, .34), 'wall', None, 1.3, .04, ('z-', 'y-')); box(m, (0, .94, -3.55), (L, .10, .46), 'stone', None, 1.1, .03, ('z-',)); z = -3.372
    for k in range(7):
        x = -12 + k * 4; c, d, e = paint[k % 8], paint[(k + 3) % 8], paint[(k + 5) % 8]; face(m, x, .06, 3.86, .80, z, c, 1.7)
        if k % 4 == 0:
            for j in range(9): a, b = x - 1.9 + j * .42, .42; quad(m, (a, .08, z + .004), (a + .2, .08, z + .004), (a + .62, .84, z + .004), (a + .42, .84, z + .004), d, 1.7)
        elif k % 4 == 1:
            for r, mm in ((.36, d), (.25, e), (.13, 'white')): a = np.linspace(0, math.tau, 25)[:-1]; [m.add([(x + o + math.cos(t) * r, .46 + math.sin(t) * r, z + .004 * (1 + (.36 - r) * 20)) for t in a] + [(x + o, .46, z + .004 * (1 + (.36 - r) * 20))], [(i, (i + 1) % 24, 24) for i in range(24)], mm, 1.7) for o in (-1.3, 0, 1.3)]
        elif k % 4 == 2:
            pts = [(x - 1.9 + i * .38, .20 + .42 * (i % 2)) for i in range(11)]; [quad(m, (a, b, z + .004), (c2, d2, z + .004), (c2, d2 + .2, z + .004), (a, b + .2, z + .004), d, 1.7) for (a, b), (c2, d2) in zip(pts, pts[1:])]
        else:
            for o in (-1.35, -.45, .45, 1.35): t = np.arange(10) / 10 * math.tau + math.pi / 2; r = np.where(np.arange(10) % 2, .15, .36); m.add([(x + o + math.cos(a) * q, .45 + math.sin(a) * q, z + .004) for a, q in zip(t, r)] + [(x + o, .45, z + .004)], [(i, (i + 1) % 10, 10) for i in range(10)], d, 1.7)
    # posts of the fence (its wire is drawn by the game)
    for k in range(9): x = -14 + k * 3.5; tube(m, [(x, .9, -3.55), (x, 3.45, -3.55)], .05, 'iron', 7, .8); bulb(m, (x, 3.5, -3.55), .07, 'iron', .8)
    for y in (1.02, 3.42): tube(m, [(-14, y, -3.55), (14, y, -3.55)], .035, 'iron', 5, .7, False)
    # the houses
    for spec in ((-15.2, 5.2, 2, 'rosew', 3, ('fruit', ('leaf3', 'white')), 'white', None), (-9.9, 5.4, 2, 'ochre', 6, ('bread', ('red', 'white')), 'white', 'sea'), (-4.9, 4.5, 1, 'mint', 4, ('tea', ('sea', 'white')), 'white', None), (.3, 5.8, 2, 'cream', 9, ('bread', ('orange', 'white')), 'white', 'blue'), (5.8, 5.1, 1, 'salmon', 2, ('fruit', ('leaf3', 'sun')), 'white', None), (10.9, 5.0, 2, 'sky', 8, ('tea', ('blue', 'white')), 'white', None), (16.0, 5.1, 2, 'ochre', 5, ('fruit', ('red', 'sun')), 'white', 'leaf3')):
        x, w, fl, wall, seed, shop, trim, sh = spec; house(m, x, w, -9.2 - .25 * (seed % 3), fl, wall, seed, shop, trim, sh)
    # old tower of the hill behind, between the roofs
    for r0, r1, y0, y1, mat in ((2.3, 2.2, 8, 20.5, 'stone'), (2.75, 2.75, 20.5, 21.3, 'stone'), (2.1, 2.0, 21.3, 23.0, 'cream')): lathe(m, [(r1, y1), (r0, y0)], (-5.0, -6, -26), mat, 20, .5, None, False); lathe(m, [(0, y1), (r1, y1)], (-5.0, -6, -26), mat, 20, .3, None, False)
    lathe(m, [(0, 29.0), (.08, 27.4), (2.5, 23.0)], (-5.0, -6, -26), 'metal', 20, .5, None, False)
    for k in range(7): a = math.pi * (k / 6 - .5); p = (-5.0 + math.sin(a) * 2.12, 15.6, -26 + math.cos(a) * 2.12); box(m, p, (.5, 1.0, .1), 'lit', rot(0, a, 0), .8, .01)
    for x in (-8.2, 1.2, 8.6): lamp_post(m, x, -5.0, 4.7, .9, 'iron', 1 if x < 0 else -1)
    # trees in stone rings
    for x, z, r, seed in ((-11.4, -5.3, 1.9, 2), (-2.3, -5.6, 1.55, 5), (5.4, -5.5, 1.7, 8), (12.6, -5.2, 2.0, 12)):
        h = 2.7 + .2 * (seed % 3); tube(m, [(x, 0, z), (x + .08, h * .5, z), (x - .05, h, z)], [.20, .15, .12], 'bark', 8, .9); lathe(m, [(.62, .30), (.72, .30), (.74, 0)], (x, 0, z), 'stone', 14, .8, None, False)
        for s in (-1, 1): tube(m, [(x, h * .8, z), (x + s * r * .4, h + .5, z + .1)], [.09, .05], 'bark', 5, .7)
        leaves(m, (x, h + r * .55, z), r, seed, ('leaf', 'leaf2', 'leaf3'), 7, .5)
    # the simit cart
    x, z = 9.7, -4.5; box(m, (x, .75, z), (1.5, .55, .75), 'red', None, 1.3, .05); box(m, (x, 1.06, z), (1.62, .07, .86), 'sun', None, 1.2, .02); box(m, (x, 1.95, z), (1.66, .08, .95), 'red', None, 1.2, .02); awning(m, x, 2.2, z - .1, 1.75, ('red', 'white'), .65)
    for a in (-1, 1):
        for b in (-1, 1): tube(m, [(x + a * .74, 1.05, z + b * .36), (x + a * .74, 1.95, z + b * .36)], .025, 'sun', 5, .8)
        tube(m, [(x + a * .45 + math.cos(t) * .36, .38 + math.sin(t) * .36, z + .42) for t in np.linspace(0, math.tau, 17)], .035, 'dark', 5, 1.0, False); [tube(m, [(x + a * .45, .38, z + .42), (x + a * .45 + math.cos(t) * .34, .38 + math.sin(t) * .34, z + .42)], .014, 'sun', 3, .7) for t in np.arange(8) / 8 * math.tau]
    for j in range(3):
        for k in range(5 - j): px = x - .5 + k * .25 + j * .12; tube(m, [(px + math.cos(t) * .10, 1.20 + j * .11, z + .1 + math.sin(t) * .10) for t in np.linspace(0, math.tau, 11)], .038, 'bread', 5, 1.0, False)
    # a cat that watches, one that sleeps
    for x, mat in ((-6.1, 'cat'), (3.4, 'white')):
        lathe(m, [(0, .46), (.07, .44), (.11, .30), (.15, .12), (.14, 0)], (x, .99, -3.55), mat, 10, 1.4); v, f = ico(2); m.add(v * np.array((.105, .09, .09)) + np.array((x, 1.50, -3.50)), f, mat, 1.5, True)
        for s in (-1, 1): m.add([(x + s * .09, 1.55, -3.5), (x + s * .02, 1.58, -3.5), (x + s * .075, 1.67, -3.5), (x + s * .05, 1.56, -3.54)], [(0, 1, 2), (0, 2, 1), (0, 2, 3), (1, 3, 2)], mat, 1.4)
        tube(m, [(x + .1, 1.02, -3.55), (x + .28, .98, -3.45), (x + .30, .72, -3.36), (x + .24, .60, -3.36)], [.035, .035, .03, .02], mat, 6, 1.3)
    # lights and little flags over the street
    garland(m, (-12.8, 6.9, -8.7), (1.5, 6.4, -8.7), .9, 18, .08); garland(m, (1.5, 6.4, -8.7), (13.5, 6.9, -8.7), .8, 16, .08)
    for (ax, ay), (bx, by) in (((-14, 4.9), (-2.3, 4.6)), ((-2.3, 4.6), (12.6, 4.9))):
        n = 22
        for k in range(n): t, u = k / n, (k + .8) / n; y = lambda q: ay + (by - ay) * q - .9 * 4 * q * (1 - q) * .5; X = lambda q: ax + (bx - ax) * q; m.add([(X(t), y(t), -5.2), (X(u), y(u), -5.2), ((X(t) + X(u)) / 2, y(t) - .42, -5.16)], [(0, 2, 1)], ('red', 'sun', 'sea', 'white', 'blue')[k % 5], 1.0)

    def lights():
        light('SUN', (19, 10, 13), (0, 0, -6), 7.4, (1, .66, .36), .012); light('AREA', (0, 26, 12), (0, 0, -6), 1500, (.52, .66, 1), 22); light('AREA', (0, 5, 24), (0, 3, -8), 900, (1, .82, .70), 16)
        for x in (-15.2, -9.9, -4.9, .3, 5.8, 10.9, 16): light('AREA', (x - .6, 2.1, -8.6), (x - .6, .4, -6), 60, (1, .72, .40), 1.6)
        for x in (-7.3, .3, 7.7): light('POINT', (x, 4.3, -5), (0, 0, 0), 120, (1, .74, .42), .2)
    return m, lights, (.27, .32, .46)


# ------------------------------------------------------------------ the roof
def block(m, x, z, w, d, h, wall, seed, lit=.34, cell=(.95, 1.25), top=None):
    """A building of the city far away: walls with a grid of windows, some of them lit."""
    q = random.Random(seed); box(m, (x, h / 2 - 9, z), (w, h + 18, d), wall, None, .30, .03, ('z-', 'y-')); nx, ny = max(2, int(w / cell[0])), max(2, int((h + 2) / cell[1]))
    for j in range(ny):
        for i in range(nx):
            r = q.random(); mat = 'win' if r < lit * .6 else 'win2' if r < lit * .85 else 'win3' if r < lit else 'pane'; face(m, x - w / 2 + w * (i + .5) / nx, h - 1.0 - j * cell[1], w / nx * .55, cell[1] * .52, z + d / 2 + .03, mat, .34)
    if top == 'mast': tube(m, [(x, h, z), (x, h + 3.4, z)], [.10, .03], 'iron', 5, .3); bulb(m, (x, h + 3.45, z), .13, 'red_on', .6)
    if top == 'step': box(m, (x, h + 1.0, z), (w * .6, 2.0, d * .6), wall, None, .3, .03, ('z-', 'y-')); [face(m, x - w * .2 + w * .2 * i, h + .6, w * .11, .8, z + d * .3 + .03, 'win', .4) for i in range(3)]
    if top == 'tank': lathe(m, [(0, 2.3), (.9, 1.7), (.9, .5), (0, .5)], (x, h, z), 'iron', 10, .3); [tube(m, [(x + a, h, z + b), (x + a, h + .6, z + b)], .05, 'iron', 4, .2) for a in (-.6, .6) for b in (-.5, .5)]


def roof():
    sur('turf', 'grass_ground', 1.4, (.075, .29, .085), flat=((.20, .20, .10), .45)); sur('deck', 'brown_planks_03', 2.0, (.38, .20, .10)); sur('conc', 'concrete_floor_01', 2.4, (.26, .25, .29)); sur('brick', 'red_brick_03', 1.8, (.34, .13, .09)); sur('plaster', 'plastered_wall_04', 2.2, (.50, .42, .40)); sur('wood', 'rough_wood', 1.4, (.34, .19, .09)); sur('metal', 'plastered_wall_04', 1.0, (.36, .40, .46))
    for i, c in enumerate(((.085, .075, .14), (.12, .085, .15), (.065, .075, .14), (.15, .10, .13))): plain(f'far{i}', c)
    for n, c in dict(white=(.76, .74, .72), iron=(.05, .05, .07), black=(.02, .02, .03), pane=(.045, .05, .10), red=(.62, .05, .05), sea=(.04, .40, .42), sun=(.85, .48, .04), rose=(.70, .14, .32), leaf=(.08, .22, .05), leaf2=(.15, .30, .06), leaf3=(.05, .15, .05), clay=(.48, .18, .09), cloth=(.62, .22, .12), cloth2=(.10, .28, .42), flower=(.8, .16, .4)).items(): plain(n, c)
    glow('win', (1.0, .62, .24), 2.3); glow('win2', (.50, .72, 1.0), 1.4); glow('win3', (1.0, .38, .52), 1.7); glow('bulb', (1.0, .78, .44), 8.0); glow('red_on', (1.0, .10, .08), 7.0); glow('neon', (1.0, .16, .50), 4.2); glow('neon2', (.15, .85, 1.0), 3.6); glow('neon3', (1.0, .72, .10), 3.8); glow('door', (1.0, .74, .42), 2.2)
    m = Mesh(); ground(m, 'turf', -6.7, 6.7, -3.2, 5.5, 6, 1.5, .0); ground(m, 'conc', -18, 18, -6.2, 5.5, 8, .55, -.05)
    for s in (-1, 1):
        for k in range(18): box(m, (s * (6.86 + k * .30), -.01, 1.1), (.28, .08, 8.8), 'deck', None, .8, .012, ('y-',))
    for k in range(7): box(m, (0, -.01, -3.36 - k * .30), (13.4, .08, .28), 'deck', None, .8, .012, ('y-', 'z-'))
    # the edge of the roof
    box(m, (0, .55, -6.3), (36, 1.1, .35), 'brick', None, .9, .03, ('z-', 'y-')); box(m, (0, 1.16, -6.3), (36.2, .14, .55), 'plaster', None, .9, .04, ('z-',))
    # the house over the stairs, its door open, a neon ball and letters made of light
    x, z = -9.4, -5.0; box(m, (x, 1.7, z), (4.0, 3.4, 2.2), 'brick', None, 1.0, .04, ('z-', 'y-')); box(m, (x, 3.5, z + .1), (4.4, .24, 2.7), 'plaster', None, .9, .04, ('z-',)); face(m, x + .9, 0, 1.05, 2.25, z + 1.13, 'door', 1.1)
    for a, b, w, h in ((x + .9, 2.32, 1.3, .14), (x + .32, 1.15, .13, 2.4), (x + 1.48, 1.15, .13, 2.4)): box(m, (a, b, z + 1.15), (w, h, .14), 'wood', None, .9, .02, ('z-',))
    box(m, (x + 1.95, 1.12, z + 1.5), (.08, 2.2, .95), 'sea', rot(0, .5, 0), 1.0, .02); cx, cy, cz = x - .8, 2.05, z + 1.2; ring = lambda r, n=25: [(cx + math.cos(a) * r, cy + math.sin(a) * r, cz) for a in np.linspace(0, math.tau, n)]; tube(m, ring(.72), .05, 'neon', 6, 1.6, False)
    five = [(cx + math.sin(k / 5 * math.tau) * .30, cy + math.cos(k / 5 * math.tau) * .30, cz) for k in range(6)]; tube(m, five, .04, 'neon2', 5, 1.5, False, False); [tube(m, [p, (cx + (p[0] - cx) * 2.3, cy + (p[1] - cy) * 2.3, cz)], .04, 'neon2', 5, 1.4) for p in five[:5]]
    box(m, (x - 1.2, 4.0, z), (1.0, .8, .9), 'metal', None, .9, .04); lathe(m, [(.34, .03), (.28, .05), (0, .04)], (x - 1.2, 4.0, z + .46), 'black', 14, 1.1, rot(math.pi / 2, 0, 0), False)
    lathe(m, [(.62, .22), (.45, .08), (0, 0)], (x + .9, 4.35, z + .2), 'white', 16, 1.0, rot(.9, -.4, 0)); tube(m, [(x + .9, 3.6, z), (x + .9, 4.4, z + .15)], .04, 'iron', 5, .7)
    # wooden water tank on its legs
    x, z = 10.2, -5.4; lathe(m, [(0, 5.9), (1.45, 4.9), (1.5, 4.8)], (x, 0, z), 'metal', 18, .9, None, False); lathe(m, [(1.32, 4.85), (1.32, 2.5), (0, 2.5)], (x, 0, z), 'wood', 18, 1.0, None, False)
    for y in (2.8, 3.5, 4.2, 4.65): tube(m, [(x + math.cos(a) * 1.34, y, z + math.sin(a) * 1.34) for a in np.linspace(0, math.tau, 19)], .03, 'iron', 4, .8, False)
    for a in (-1, 1):
        for b in (-1, 1): tube(m, [(x + a * .95, 2.5, z + b * .85), (x + a * 1.1, 0, z + b * .95)], .075, 'iron', 6, .8)
        tube(m, [(x + a * 1.08, .3, z + .93), (x - a * .97, 2.3, z + .87)], .03, 'iron', 4, .7)
    # a corner to sit in: pallets, cushions, plants, a grill that smokes
    for x0 in (4.6, 6.5): box(m, (x0, .22, -4.9), (1.75, .36, .95), 'wood', None, 1.0, .03); box(m, (x0, .50, -4.9), (1.68, .20, .90), 'cloth' if x0 < 5 else 'cloth2', None, 1.1, .08); box(m, (x0, .86, -5.35), (1.68, .62, .22), 'cloth' if x0 < 5 else 'cloth2', rot(-.15, 0, 0), 1.1, .08); [box(m, (x0 + s * .5, .78, -5.05), (.46, .42, .16), ('sun', 'rose')[s > 0], rot(-.3, 0, s * .15), 1.1, .07) for s in (-1, 1)]
    for x0, z0, h, seed in ((-6.2, -5.4, .9, 3), (-4.9, -5.5, .6, 4), (3.0, -5.4, 1.0, 6), (7.9, -5.3, .7, 7), (-12.4, -4.6, 1.0, 9), (12.9, -4.6, 1.0, 11), (0.2, -5.6, .55, 12)): lathe(m, [(.30, .5), (.34, .5), (.25, 0)], (x0, 0, z0), 'clay', 12, 1.0, None, False); tube(m, [(x0, .4, z0), (x0, .5 + h * .5, z0)], .04, 'wood', 5, .7); leaves(m, (x0, .55 + h * .7, z0), .30 + h * .42, seed, ('leaf', 'leaf2', 'flower' if seed % 2 else 'leaf', 'leaf3'), 4, .7)
    for x0 in (-2.9, 1.9): lathe(m, [(0, .9), (.14, .8), (.14, .55), (.2, .55), (.2, .48), (.14, .46), (.14, 0)], (x0, 0, -5.9), 'metal', 12, .8, None, False)
    # poles and strings of bulbs, goal to goal
    for x0 in (-12.6, -6.9, 0, 6.9, 12.6): tube(m, [(x0, 0, -3.5), (x0, 4.3, -3.5)], .05, 'wood', 6, .8); tube(m, [(x0, 4.25, -3.5), (x0, 4.3, -6.1)], .02, 'black', 3, .4)
    for a, b in ((-12.6, -6.9), (-6.9, 0), (0, 6.9), (6.9, 12.6)): garland(m, (a, 4.25, -3.5), (b, 4.25, -3.5), .55, 9, .085); garland(m, (a, 4.3, -6.1), (b, 4.3, -6.1), .6, 8, .075)
    # the city: three rows of houses, signs, the bridge with its lights
    q = random.Random(5); x = -24.0
    while x < 24:
        w = q.uniform(3.0, 4.8); h = q.uniform(2.0, 6.2) if abs(x) > 5 else q.uniform(1.0, 2.8); block(m, x + w / 2, -15 - q.random() * 2, w - .25, 4, h, f'far{q.randrange(4)}', int(x * 7) + 99, .50, (.72, .95), q.choice((None, None, 'step', None)) if abs(x - 1) > 6 else None); x += w
    x = -38.0
    while x < 38:
        w = q.uniform(3.4, 6.0); h = q.uniform(6, 15) if abs(x + w / 2 - 2) > 11 else q.uniform(1.4, 2.6); block(m, x + w / 2, -30 - q.random() * 4, w - .5, 5, h, f'far{q.randrange(4)}', int(x * 5) + 7, .50, (.85, 1.15), q.choice(('mast', 'step', None, 'mast')) if abs(x + w / 2 - 2) > 11 else None); x += w + q.uniform(0, 1.2)
    for sx, sy, w, h, mats in ((-13.5, 4.6, 3.0, 1.0, ('neon', 'neon3')), (11.8, 6.4, .9, 3.2, ('neon2', 'neon'))): box(m, (sx, sy + h / 2, -12.4), (w, h, .2), 'black', None, .7, .03); tube(m, [(sx - w / 2, sy, -12.25), (sx + w / 2, sy, -12.25), (sx + w / 2, sy + h, -12.25), (sx - w / 2, sy + h, -12.25), (sx - w / 2, sy, -12.25)], .07, mats[0], 4, .9, False, False); [tube(m, ([(sx - w / 2 + .35 + k * (w - .7) / 4, sy + .25, -12.22), (sx - w / 2 + .35 + k * (w - .7) / 4, sy + h - .25, -12.22)] if w > h else [(sx - w / 2 + .2, sy + .4 + k * (h - .8) / 4, -12.22), (sx + w / 2 - .2, sy + .4 + k * (h - .8) / 4, -12.22)]), .06, mats[1], 4, .9) for k in range(5)]
    for s in (-1, 1): t = 2 + s * 8.5; [box(m, (t + d, 7.0, -48), (.55, 22, .8), 'far3', None, .3, .03, ('z-',)) for d in (-1.1, 1.1)]; [box(m, (t, y, -48), (2.4, .5, .7), 'far3', None, .3, .03, ('z-',)) for y in (8.5, 13.0, 17.6)]; bulb(m, (t, 18.3, -48), .25, 'red_on', .6)
    cable = lambda x: 4.0 + 13.6 * ((x - 2) / 8.5) ** 2; pts = [(x, cable(x), -48) for x in np.linspace(-6.5, 10.5, 25)]; tube(m, pts, .10, 'far3', 4, .3, False); [bulb(m, p, .13, 'neon2' if i % 2 else 'win2', .5) for i, p in enumerate(pts)]; [tube(m, [(x, cable(x), -48), (x, 2.6, -48)], .035, 'far3', 3, .2) for x in np.linspace(-6, 10, 17)]; box(m, (2, 2.5, -48), (44, .5, 1.2), 'far3', None, .3, .03); [bulb(m, (x, 2.95, -47.3), .10, 'win', .4) for x in np.linspace(-18, 22, 36)]

    def lights():
        light('AREA', (-20, 14, -14), (0, 0, 0), 3600, (1, .42, .48), 20); light('AREA', (8, 22, 16), (0, 0, -3), 2600, (.48, .46, 1), 20); light('AREA', (0, 7, 17), (0, 1, -5), 560, (1, .76, .62), 10)
        for x in (-9.7, -3.4, 3.4, 9.7): light('POINT', (x, 3.5, -3.5), (0, 0, 0), 190, (1, .70, .36), .5); light('POINT', (x, 3.5, -6.0), (0, 0, 0), 80, (1, .70, .36), .4)
        light('POINT', (-10.2, 2.0, -3.2), (0, 0, 0), 90, (1, .2, .55), .3); light('POINT', (-8.5, 1.3, -3.2), (0, 0, 0), 60, (1, .7, .4), .3)
        for x in (-26, -9, 9, 26): light('AREA', (x, 4, -8), (x, 4, -30), 900, (.66, .40, .80), 8)
    return m, lights, (.075, .065, .16)


# ------------------------------------------------------------------ the snow
def pine(m, x, z, h, seed, y=0.0):
    q = random.Random(seed); tube(m, [(x, y, z), (x, y + h * .9, z)], [.045 * h, .02], 'bark', 6, .5); n = 6; rows = 7
    for j in range(rows):
        t = j / rows; r = h * .30 * (1 - t) ** .85 + .06; yy = y + h * (.16 + t * .74); d = h * .23 * (1 - t * .55); k = 9; o = q.random(); ring = []
        for i in range(k * 2): a = (i / (k * 2) + o) * math.tau; s = r * (1.0 if i % 2 == 0 else .62) * q.uniform(.88, 1.08); ring.append((x + math.cos(a) * s, yy - (.13 if i % 2 == 0 else .02) * h * .55, z + math.sin(a) * s))
        top = (x, yy + d, z); c = k * 2; f = [(i, c, (i + 1) % c) for i in range(c)]; v = np.array(ring + [top]); m.add(v, outward(v, f), 'pine', .5)
        # snow lies on every branch
        v2 = v.copy(); mid = np.array((x, yy, z)); v2[:-1] = mid + (v[:-1] - mid) * np.array((.80, 1, .80)); v2[:-1, 1] += .045 * h * .5 + (v[:-1, 1] - yy) * -.35; v2[-1, 1] += .05; m.add(v2, outward(v2, f), 'snow', .6)


def cabin(m, x, z, w, h, seed, turn=0.0):
    c = Mesh(); d = 3.0; n = int(h / .24)
    for k in range(n): tube(c, [(-w / 2 - .18, .12 + k * .24, d / 2), (w / 2 + .18, .12 + k * .24, d / 2)], .135, 'log', 7, .9); [tube(c, [(s * w / 2, .24 + k * .24, d / 2 + .2), (s * w / 2, .24 + k * .24, -d / 2)], .135, 'log', 6, .6) for s in (-1, 1)]
    g = w * .42; c.add([(-w / 2, h, d / 2), (w / 2, h, d / 2), (0, h + g, d / 2)], [(0, 1, 2)], 'log', .9)
    for s in (-1, 1):
        a = np.array((0, h + g + .1, 0)); b = np.array((s * (w / 2 + .75), h - .55 * g / (w / 2) * .75 - .02, 0)); u = (b - a) / np.linalg.norm(b - a); nrm = np.array((-u[1] * s, u[0] * s, 0)) * (1 if (-u[1] * s * 0 + u[0] * s) > 0 else -1); l = np.linalg.norm(b - a); e = 10
        for mat, lo, hi, z0, z1 in (('log', 0, .12, d / 2 + .7, -d / 2), ('snow', .12, .42, d / 2 + .78, -d / 2)):
            v = []
            for i in range(e + 1):
                t = i / e; p = a + u * l * t * (1.02 if mat == 'snow' else 1); th = hi if mat == 'log' else lo + (hi - lo) * (1 - .85 * max(0, t - .86) / .14) * (1 + .15 * math.sin(i * 1.7 + seed)); v += [tuple(p + nrm * lo + (0, 0, z0)), tuple(p + nrm * th + (0, 0, z0 - (.10 if mat == 'snow' else 0))), tuple(p + nrm * th + (0, 0, z1)), tuple(p + nrm * lo + (0, 0, z1))]
            f = [t for i in range(e) for k in range(4) for t in ((i * 4 + k, (i + 1) * 4 + k, i * 4 + (k + 1) % 4), (i * 4 + (k + 1) % 4, (i + 1) * 4 + k, (i + 1) * 4 + (k + 1) % 4))] + [(e * 4, e * 4 + 2, e * 4 + 1), (e * 4, e * 4 + 3, e * 4 + 2)]; c.add(v, outward(np.array(v), f), mat, .8)
        for k in range(9): t = .12 + k * .10; p = a + u * l * t; L = .18 + .28 * random.Random(seed * 31 + k + s).random(); lathe(c, [(0, -L), (.035, 0)], (p[0], p[1] + .02, d / 2 + .74), 'ice', 5, .8)
    window(c, -w * .24, .95, d / 2 + .10, .95, 1.05, 'lit', 'woodx'); window(c, w * .27, .0, d / 2 + .10, .95, 1.95, 'door', 'woodx', None, False, False); window(c, 0, h + .12, d / 2 - .02, .55, .55, 'lit', 'woodx', None, True, False); box(c, (-w * .24, .86, d / 2 + .3), (1.3, .12, .3), 'snow', None, .9, .05)
    tube(c, [(w * .22, h + g * .3, -.3), (w * .22, h + g + .8, -.3)], .24, 'stone', 7, .7, True, False); box(c, (w * .22, h + g + .86, -.3), (.62, .16, .62), 'snow', None, .8, .06)
    a = np.linspace(0, math.tau, 15); tube(c, [(w * .27 + math.cos(q) * .22, 1.45 + math.sin(q) * .22, d / 2 + .16) for q in a], .07, 'pine', 6, 1.2, False); bulb(c, (w * .27, 1.23, d / 2 + .24), .05, 'red', 1.2); m.join(c, (x, 0, z), turn)


def snowman(m, x, z, s, scarf, hat):
    for y, r in ((.48, .52), (1.18, .38), (1.70, .27)): v, f = ico(3); v = v * r * (1 + (fbm(v * 2 + x) - .47)[:, None] * .12); m.add(v * s + np.array((x, y * s, z)), f, 'snow', 1.1, True)
    at = lambda a, b, c: (x + a * s, b * s, z + c * s); tube(m, [at(0, 1.70, .25), at(.02, 1.69, .62)], [.055 * s, .008 * s], 'carrot', 6, 1.3)
    for q in (-.1, .1): bulb(m, at(q, 1.79, .235), .035 * s, 'black', 1.2)
    for k in range(5): bulb(m, at((k - 2) * .055, 1.585 + abs(k - 2) * .018, .245), .02 * s, 'black', 1.0)
    for y in (1.10, 1.26, .62): bulb(m, at(0, y, .385 if y > 1 else .51), .04 * s, 'black', 1.0)
    tube(m, [at(math.sin(q) * .25, 1.47, math.cos(q) * .25) for q in np.linspace(0, math.tau, 13)], .07 * s, scarf, 6, 1.2, False); tube(m, [at(.12, 1.45, .28), at(.18, 1.2, .40), at(.17, .95, .44)], .065 * s, scarf, 5, 1.2)
    lathe(m, [(0, .40), (.19, .39), (.20, .06), (.32, .04), (.32, 0)], at(0, 1.89, 0), hat, 14, 1.2, rot(.05, 0, -.12), False) if hat == 'black' else (lathe(m, [(0, .36), (.16, .22), (.26, 0)], at(0, 1.84, 0), hat, 12, 1.2), bulb(m, at(0, 2.22, 0), .075 * s, 'white'))
    for q in (-1, 1): tube(m, [at(q * .33, 1.25, 0), at(q * .68, 1.48, .08), at(q * .90, 1.66, .10)], [.03 * s, .024 * s, .014 * s], 'bark', 4, .9); tube(m, [at(q * .68, 1.48, .08), at(q * .84, 1.45, .16)], .014 * s, 'bark', 3, .8)


def snow():
    sur('snow', 'snow_02', 2.4, (.80, .84, .92), bump=.5); sur('pack', 'snow_02', 3.0, (.60, .71, .86), bump=.35); sur('log', 'rough_wood', 1.2, (.30, .155, .07)); sur('woodx', 'rough_wood', 1.1, (.20, .09, .04)); sur('plank', 'brown_planks_03', 1.8, (.34, .19, .10)); sur('bark', 'bark_brown_02', 1.2, (.16, .11, .08)); sur('stone', 'plastered_wall_04', 1.0, (.30, .29, .31)); sur('rock', 'rock_face_03', 9.0, (.16, .19, .29))
    for n, c in dict(pine=(.022, .085, .062), ice=(.55, .74, .92), red=(.62, .04, .05), sun=(.82, .46, .05), sea=(.04, .36, .42), white=(.82, .84, .88), black=(.02, .02, .025), iron=(.05, .055, .07), carrot=(.85, .25, .03), leaf=(.03, .1, .06), glass=(.1, .15, .2), peak=(.50, .60, .80)).items(): plain(n, c)
    glow('lit', (1.0, .66, .28), 3.2); glow('door', (1.0, .60, .26), 2.2); glow('bulb', (1.0, .74, .38), 8.0); glow('b_red', (1.0, .12, .08), 4.5); glow('b_green', (.16, 1.0, .35), 3.2); glow('b_blue', (.20, .5, 1.0), 4.5); glow('fire', (1.0, .46, .10), 9.0)
    m = Mesh(); hill = lambda x, z: .10 * math.sin(x * .9 + z) + .16 * max(0, -z - 4) ** .9 + .5 * max(0, abs(x) - 8.2) ** .8 * .35; ground(m, 'pack', -6.9, 6.9, -3.0, 5.5, 8, 1.5); ground(m, 'snow', -24, 24, -17, -3.0, 16, .55, .0, hill); ground(m, 'snow', -24, -6.9, -3.0, 5.5, 8, .6, .0, hill); ground(m, 'snow', 6.9, 24, -3.0, 5.5, 8, .6, .0, hill)
    # banks shovelled up round the pitch
    for k in range(38): x = -7.0 + k * .38; rock(m, (x, .05, -3.25 + .07 * math.sin(k * 2.1)), (.36, .30 + .08 * math.sin(k * 1.3), .30), 'snow', 2, .22, k, .8, None, True)
    for s in (-1, 1): [rock(m, (s * 7.35, .05, -3.0 + k * .46), (.30, .24, .34), 'snow', 2, .22, 50 + k, .7, None, True) for k in range(17)]
    # benches of planks in three steps, snow on what nobody sits on
    for s in (-1, 1):
        for r in range(3): x = s * 4.0; z, y = -4.5 - r * .85, .55 + r * .55; box(m, (x, y, z), (6.4, .10, .62), 'plank', None, 1.0, .02); box(m, (x, y / 2 - .05, z - .25), (6.4, y - .1, .08), 'plank', None, .8, .02, ('z-',)); [box(m, (x + d, y / 2, z), (.12, y, .5), 'log', None, .7, .02) for d in (-3.1, 0, 3.1)]
        x = s * 4.0; box(m, (x, 2.75, -6.95), (6.6, .09, .09), 'log', None, .8, .02); [box(m, (x + d, 1.9, -6.95), (.12, 1.8, .12), 'log', None, .7, .02) for d in (-3.2, -1.6, 0, 1.6, 3.2)]
    for x, z, w, h, seed, t in ((-11.6, -7.4, 4.0, 2.3, 3, .32), (.2, -11.2, 4.6, 2.5, 5, 0), (11.8, -7.6, 4.2, 2.3, 8, -.34)): cabin(m, x, z, w, h, seed, t)
    q = random.Random(21)
    for k in range(26):
        x = -22 + k * 1.75 + q.uniform(-.6, .6); z = -13.2 - q.random() * 3.2
        pine(m, x, z, q.uniform(4.2, 7.0), k, hill(x, z) - .1)
    for x, z, h in ((-15.2, -5.0, 4.6), (-8.4, -5.6, 3.4), (8.5, -5.9, 3.6), (15.4, -4.8, 4.9), (-3.9, -9.6, 4.4), (4.4, -9.4, 4.0)): pine(m, x, z, h, int(x * 9) + 200, hill(x, z) - .1)
    # mountains under the sky: one wide ridge, snow on what looks up
    for base, dist, h0, seed in ((-2, -46, 15, 3.0), (-2, -62, 23, 9.0)):
        nx, ny = 64, 14; X = np.linspace(-62, 62, nx); v = []
        for j in range(ny):
            t = j / (ny - 1); p = np.stack([X * .09 + seed, np.full(nx, t * 1.6 + seed), np.zeros(nx)], 1); top = h0 * (.50 + .75 * np.abs(fbm(np.stack([X * .055 + seed, np.zeros(nx), np.zeros(nx)], 1), 4) * 2 - .95) + .12 * np.sin(X * .11 + seed)); v += [(x, base + tp * t + (q_ - .47) * 3.0 * t * (1 - t) * 3, dist - 14 * t + (q2 - .47) * 9 * (1 - t)) for x, tp, q_, q2 in zip(X, top, fbm(p * 5, 4), fbm(p * 7 + 4, 4))]
        f = [t for j in range(ny - 1) for i in range(nx - 1) for t in ((j * nx + i, j * nx + i + 1, (j + 1) * nx + i), (j * nx + i + 1, (j + 1) * nx + i + 1, (j + 1) * nx + i))]; V = np.array(v); F_ = np.array(f); n = np.cross(V[F_[:, 1]] - V[F_[:, 0]], V[F_[:, 2]] - V[F_[:, 0]]); n /= np.linalg.norm(n, axis=1, keepdims=True); up = np.abs(n[:, 1]) + (V[F_[:, 0]][:, 1] / h0 - .45) * .5
        for mat, sel in (('peak', up > .48), ('rock', up <= .48)): m.add(V, F_[sel], mat, .10, False)
    # lanterns on posts, coloured lights from hut to hut, fire in iron baskets, snowmen
    for x in (-10.0, -7.6, 7.6, 10.0, 0): z = -3.9; tube(m, [(x, 0, z), (x, 2.7, z)], .065, 'log', 6, .9); tube(m, [(x, 2.6, z), (x + .5, 2.75, z)], .045, 'log', 5, .8); lathe(m, [(0, .30), (.17, .18), (.14, .17)], (x + .48, 2.35, z), 'iron', 4, 1.3, None, False); lathe(m, [(.10, .17), (.12, -.10), (0, -.10)], (x + .48, 2.35, z), 'bulb', 4, 1.3, None, False); lathe(m, [(.17, -.10), (.17, -.14), (0, -.14)], (x + .48, 2.35, z), 'iron', 4, 1.0, None, False); rock(m, (x, 2.74, z), (.13, .08, .13), 'snow', 2, .2, 4, 1.0, None, True)
    mats = ('b_red', 'bulb', 'b_green', 'bulb', 'b_blue')
    for a, b in ((-12.0, -7.1), (-7.1, 0), (0, 7.1), (7.1, 12.0)): garland(m, (a, 3.9, -7.1), (b, 3.9, -7.1), .7, 10, .09, mats)
    for x in (-7.1, 0, 7.1): tube(m, [(x, 0, -7.1), (x, 4.0, -7.1)], .07, 'log', 6, .7)
    snowman(m, -9.0, -2.2, 1.0, 'red', 'black'); snowman(m, 9.2, -2.4, .88, 'sea', 'red'); snowman(m, 10.3, -2.9, .6, 'sun', 'sea')
    for x in (-5.9, 5.9):
        lathe(m, [(.36, .78), (.30, .30), (0, .30)], (x + math.copysign(1.9, x), 0, -4.3), 'iron', 10, 1.0, None, False); [lathe(m, [(0, .55 + .2 * (k % 2)), (.10, .16), (.07, 0)], (x + math.copysign(1.9, x) + math.cos(k * 1.3) * .13, .66, -4.3 + math.sin(k * 1.3) * .13), 'fire', 6, 1.2) for k in range(5)]

    def lights():
        light('AREA', (-14, 24, 12), (0, 0, -6), 5200, (.44, .58, 1), 18); light('AREA', (0, 8, 22), (0, 1, -5), 900, (.78, .84, 1), 12); light('SUN', (10, 20, -30), (0, 0, 0), .55, (.50, .68, 1), .1)
        for x in (-9.5, -7.1, 8.1, 10.5, .5): light('POINT', (x, 2.3, -3.6), (0, 0, 0), 150, (1, .64, .30), .2)
        for x in (-7.8, 7.8): light('POINT', (x, 1.3, -4.1), (0, 0, 0), 170, (1, .44, .12), .3)
        for x, z in ((-11.1, -5.4), (.9, -8.9), (11.1, -5.6)): light('POINT', (x, 1.4, z), (0, 0, 0), 120, (1, .62, .28), .4)
        for x in (-9, -3, 3, 9): light('POINT', (x, 3.2, -6.9), (0, 0, 0), 50, (1, .72, .42), .5)
        light('AREA', (0, 30, -25), (0, 6, -55), 26000, (.34, .55, 1), 30)
    return m, lights, (.055, .085, .17)


if __name__ == '__main__':
    m, lights, sky = dict(street=street, roof=roof, snow=snow)[NAME]()
    # two pictures: what stands near the ball, and everything behind it
    v, f, k, s, g = m.arrays(); back = v[f].mean(1)[:, 2] < -7.15; parts = {}
    for name, sel in (('near', ~back), ('far', back)): q = Mesh(); used, idx = np.unique(f[sel], return_inverse=True); q.v, q.f, q.m, q.s, q.g, q.n = [v[used]], [idx.reshape(-1, 3)], [a for a, b in zip(k, sel) if b], [s[sel]], [g[sel]], len(used); parts[name] = {name: q}
    run(NAME, SURFACES, parts, lights, sky=sky, folder='headball')
