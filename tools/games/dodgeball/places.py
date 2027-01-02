"""
Three of the four places of Yakan Top, built and lit in Blender (docs/DODGEBALL.md): the beach at sundown, the roof over the city, the rink on the frozen lake. Shapes,
surfaces and the way both become one picture are those of Efsane Geçitler and Kafa Topu (`tools/games/dragon/worlds/kit.py`, `tools/games/headball/pitches.py`).

    python3 tools/games/dodgeball/places.py <work folder> <beach|roof|ice> <court|near|far> [samples]     -> assets/games/dodgeball<name>/<court|near|far>.{glb,jpg}
    python3 tools/games/dodgeball/places.py <work folder> <beach|roof|ice> look [x y z tx ty tz [lens]]   -> <work folder>/<name>.png

x to the right, y up, z towards the blue team. The court (`engine/court.ts`) has a picture of its own; its lines and paint, water, nets, blowers, sky and people are drawn
by the game (`view/place.ts`). Both teams look over the net: what stands behind one half is seen by the other.
"""
import math
import random
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'headball'))
from pitches import (Mesh, block, box, bulb, cabin, face, garland, glow, ground, lamp_post, lathe, leaves, pine, plain, quad, rock, rot, sur, tube,  # noqa: E402
                     NAME, SURFACES, WORK, fbm, ico, light, outward, run, snowman, window)

soft_box = box


def box(m, at, size, mat, turn=None, share=1.0, bevel=0.03, skip=()):
    """Thin boards have plain edges: nobody sees the soft ones, and each would take its own corner of the picture."""
    if min(size) > .2: return soft_box(m, at, size, mat, turn, share, bevel, skip)
    h = np.array(size, float) / 2; t = np.eye(3) if turn is None else turn; V, f = [], []
    for axis in range(3):
        for s in (-1, 1):
            if 'xyz'[axis] + ('-' if s < 0 else '+') in skip: continue
            u, w = (axis + 1) % 3, (axis + 2) % 3; i = len(V)
            for p, q in ((-1, -1), (1, -1), (1, 1), (-1, 1)): c = np.zeros(3); c[axis], c[u], c[w] = s * h[axis], p * h[u], q * h[w]; V.append(c)
            f += [(i, i + 1, i + 2), (i, i + 2, i + 3)] if s > 0 else [(i, i + 2, i + 1), (i, i + 3, i + 2)]
    m.add(np.array(V) @ t.T + np.array(at, float), f, mat, share); return m


BX, BZ = 5.75, 9.75  # BOARDS in engine/court.ts
VENTS = ((-2.7, 4.4), (2.7, -4.4), (2.7, 4.4), (-2.7, -4.4))  # engine/places.ts


def sheet(m, mat, x0, x1, z0, z1, step, share, height, hole=None):
    """Uneven ground; `hole` = x0, x1, z0, z1 that stay free for the court (its edges lie on lines of the grid)."""
    def line(a, b, cut): g = sorted(set([round(a + (b - a) * i / max(1, round((b - a) / step)), 3) for i in range(max(1, round((b - a) / step)) + 1)])); return sorted(set([q for q in g if all(abs(q - c) > step * .3 for c in cut)] + [c for c in cut if a < c < b]))
    xs, zs = line(x0, x1, hole[:2] if hole else ()), line(z0, z1, hole[2:] if hole else ()); w = len(xs); v = [(x, height(x, z), z) for z in zs for x in xs]; f = []
    for i in range(len(zs) - 1):
        for k in range(w - 1):
            if hole and xs[k] >= hole[0] - 1e-6 and xs[k + 1] <= hole[1] + 1e-6 and zs[i] >= hole[2] - 1e-6 and zs[i + 1] <= hole[3] + 1e-6: continue
            f += [(i * w + k, (i + 1) * w + k, i * w + k + 1), (i * w + k + 1, (i + 1) * w + k, (i + 1) * w + k + 1)]
    m.add(v, f, mat, share, True)


def both(build):
    """The same things behind both halves, turned to the middle."""
    return lambda m: [m.join(build(s), (0, 0, 0), 0 if s < 0 else math.pi) for s in (-1, 1)]


# ------------------------------------------------------------------ the beach
def palm(m, x, z, h, seed, y=0.0, lean=.5):
    q = random.Random(seed); a = q.random() * math.tau; n = 9; top = None; P = []
    for i in range(n + 1): t = i / n; P.append((x + math.cos(a) * lean * t ** 1.7 * h * .35, y + h * t, z + math.sin(a) * lean * t ** 1.7 * h * .35))
    tube(m, P, [.20 - .09 * i / n + (.035 if i % 2 else 0) for i in range(n + 1)], 'bark', 7, .8, False); top = np.array(P[-1])
    for k in range(3): v, f = ico(1); m.add(v * .15 + top + np.array((math.cos(k * 2.1) * .2, -.16, math.sin(k * 2.1) * .2)), f, 'nut', .8, True)
    for k in range(11):
        b = k / 11 * math.tau + q.uniform(-.2, .2); L = h * q.uniform(.40, .52); up = q.uniform(.15, .62); d = np.array((math.cos(b), 0, math.sin(b))); side = np.array((-d[2], 0, d[0])); N = 9; spine = []
        for i in range(N + 1): t = i / N; spine.append(top + d * L * t * (1 - .12 * t) + np.array((0, L * (up * t - (up + .55) * t * t), 0)))
        V, F_ = [], []
        for i in range(N):
            t = (i + .5) / N; wide = L * .30 * math.sin(math.pi * min(1, t * .88 + .12)) ** .7; c, e = spine[i], spine[i + 1]; fwd = (e - c)
            for s in (-1, 1):
                j = len(V); tip = (c + e) / 2 + side * s * wide + fwd * 1.3 + np.array((0, -wide * .42, 0)); V += [c, e, tip]; F_ += [(j, j + 1, j + 2)]
        m.add(V, F_, 'frond' if k % 3 else 'frond2', .5, True)


def parasol(m, x, z, a, b, seed, h=2.3):
    q = random.Random(seed); tilt = rot(q.uniform(-.18, .18), 0, q.uniform(-.18, .18)); tube(m, [(x, 0, z), (x, h, z)], .03, 'white', 6, .8); n = 10; R_, H = 1.35, .5
    for k in range(n):
        p, r = k / n * math.tau, (k + 1) / n * math.tau; at = lambda g, s, y: np.array((math.cos(g) * s, y, math.sin(g) * s)) @ tilt.T + np.array((x, h - .05, z)); mid = (p + r) / 2
        V = [at(p, 0, H * .9), at(p, R_ * .62, H * .55), at(r, R_ * .62, H * .55), at(p, R_, 0), at(r, R_, 0), at(mid, R_ * .99, -.16)]; f = [(0, 2, 1), (1, 2, 3), (2, 4, 3), (3, 4, 5)]; m.add(V, f, a if k % 2 else b, 1.0)


def lounger(m, x, z, turn, cloth):
    c = Mesh(); box(c, (0, .28, .25), (.62, .05, 1.3), 'plank', None, .9, .015); box(c, (0, .33, .25), (.56, .06, 1.26), cloth, None, 1.1, .025); t = rot(.62, 0, 0); box(c, (0, .52, -.66), (.62, .05, .72), 'plank', t, .9, .015); box(c, (0, .57, -.64), (.56, .06, .70), cloth, t, 1.1, .025); box(c, (0, .70, -.80), (.40, .08, .2), 'white', t, 1.0, .03)
    for s in (-1, 1): [box(c, (s * .27, .13, w), (.05, .27, .05), 'plank', None, .6, .01) for w in (-.35, .8)]
    m.join(c, (x, 0, z), turn)


def surfboard(m, x, z, tone, line, seed, h=2.2):
    q = random.Random(seed); t = rot(q.uniform(.08, .2), q.uniform(-.5, .5), q.uniform(-.12, .12)); n = 16
    for w, mat, z0 in ((1, tone, 0), (.22, line, .045)):
        ring = [(math.sin(k / n * math.tau) * .27 * w * (1 if w == 1 else 1), h * .5 + math.cos(k / n * math.tau) * h * .5 * (1 if w == 1 else .94), 0) for k in range(n)]
        V = [np.array((a, b, z0 + .045 * s)) for s in (-1, 1) for a, b, _ in ring] + [np.array((0, h / 2, z0 - .07)), np.array((0, h / 2, z0 + .07))]; f = [(k, n + k, (k + 1) % n) for k in range(n)] + [((k + 1) % n, n + k, n + (k + 1) % n) for k in range(n)] + [(2 * n, k, (k + 1) % n) for k in range(n)] + [(2 * n + 1, n + (k + 1) % n, n + k) for k in range(n)]
        V = np.array(V) @ t.T + np.array((x, -.15, z)); m.add(V, outward(V, f), mat, 1.1, True)


def hut(m, x, z, tone, seed, turn):
    """A bathing hut: boards in two colours, a pointed roof, a round window."""
    c = Mesh(); w, h, d = 2.1, 2.2, 1.9; n = 9; box(c, (0, .18, 0), (w + .3, .12, d + .8), 'plank', None, .8, .02)
    for k in range(n): box(c, (-w / 2 + w * (k + .5) / n, .24 + h / 2, d / 2), (w / n - .015, h, .07), tone if k % 2 else 'white', None, .9, .012, ('z-',))
    for s in (-1, 1): box(c, (s * w / 2, .24 + h / 2, 0), (.07, h, d), tone, None, .7, .012)
    c.add([(-w / 2, h + .24, d / 2 + .03), (w / 2, h + .24, d / 2 + .03), (0, h + 1.05, d / 2 + .03)], [(0, 1, 2)], 'white', .9)
    for s in (-1, 1): box(c, (s * w * .29, h + .66, .12), (w * .76, .09, d + .55), 'tile', rot(0, 0, -s * .66), .8, .02)
    box(c, (0, 1.2, d / 2 + .05), (.85, 1.85, .06), tone, None, 1.0, .02); tube(c, [(math.cos(a) * .2, 1.6 + math.sin(a) * .2, d / 2 + .1) for a in np.linspace(0, math.tau, 15)], .035, 'white', 5, 1, False); lathe(c, [(.19, .0), (0, .01)], (0, 1.6, d / 2 + .09), 'glass', 12, .8, rot(math.pi / 2, 0, 0), False)
    m.join(c, (x, 0, z), turn)


def thatch(m, x, y, z, r, h, seed):
    q = random.Random(seed)
    for k, (a, b, c, d) in enumerate(((1.0, 0, .62, .50), (.74, .38, .36, .80), (.46, .68, .02, 1.08))):
        n = 34; V = []
        for i in range(n): p = i / n * math.tau; s = r * a * q.uniform(.95, 1.05); V.append((x + math.cos(p) * s, y + h * b - q.uniform(.02, .20), z + math.sin(p) * s))
        for i in range(n): p = i / n * math.tau; V.append((x + math.cos(p) * r * c, y + h * d, z + math.sin(p) * r * c))
        f = [t for i in range(n) for t in ((i, n + i, (i + 1) % n), ((i + 1) % n, n + i, n + (i + 1) % n))]; m.add(V, outward(np.array(V), f), 'thatch', .8, False)


def stands(m, side, x=7.9, z0=1.2, z1=8.2, mat='plank', leg='post'):
    """Three steps of planks beside the court; `SEATS` in view/place.ts puts people on them."""
    for s in (-1, 1):
        for r in range(3):
            y, px = .5 + r * .5, side * (x + r * .85); zc, L = s * (z0 + z1) / 2, z1 - z0
            for k in range(2): box(m, (px + side * (k * .3 - .15), y, zc), (.27, .07, L), mat, None, 1.0, .015)
            for t in (.03, .35, .65, .97):
                for d in (-.16, .16): box(m, (px + side * d, y / 2 - .03, s * (z0 + L * t)), (.07, y - .06, .07), leg, None, .5, .01, ('y-', 'y+'))
                box(m, (px, y - .06, s * (z0 + L * t)), (.48, .06, .07), leg, None, .5, .01)
        for t in (0, .5, 1): box(m, (side * (x + 2.25), 1.35, s * (z0 + (z1 - z0) * t)), (.08, 2.7 if t != .5 else 2.0, .08), leg, None, .6, .015)
        box(m, (side * (x + 2.25), 2.2, s * (z0 + z1) / 2), (.07, .07, z1 - z0), leg, None, .7, .015)


def beach():
    sur('sand', 'aerial_beach_01', 5.0, (.70, .43, .20), bump=.35, flat=((.30, .30, .30), .25)); sur('sand2', 'aerial_beach_01', 4.0, (.60, .35, .155), bump=.5, flat=((.3, .3, .3), .25)); sur('wet', 'aerial_beach_01', 4.0, (.27, .155, .085), bump=.15, flat=((.3, .3, .3), .55))
    sur('plank', 'weathered_brown_planks', 1.8, (.46, .31, .20)); sur('post', 'rough_wood', 1.2, (.36, .23, .14)); sur('bark', 'bark_brown_02', .9, (.34, .24, .16)); sur('thatch', 'thatch_roof_angled', 1.6, (.52, .35, .16)); sur('cliff', 'cliff_side', 7.0, (.46, .30, .20)); sur('tile', 'painted_concrete', 1.4, (.56, .17, .10)); sur('stone', 'plastered_wall_04', 1.6, (.70, .62, .52))
    for n, c in dict(white=(.82, .78, .72), red=(.68, .05, .045), sun=(.90, .48, .04), sea=(.03, .42, .44), blue=(.05, .18, .56), rose=(.80, .20, .30), mint=(.22, .58, .42), orange=(.88, .26, .04), violet=(.36, .14, .50), glass=(.10, .16, .22), iron=(.06, .06, .07), black=(.02, .02, .02), nut=(.16, .07, .03), frond=(.085, .21, .035), frond2=(.17, .27, .05), leaf=(.10, .22, .05), leaf2=(.2, .3, .06), leaf3=(.07, .15, .04), dune=(.34, .36, .12), cloth=(.9, .62, .42), far=(.40, .30, .34)).items(): plain(n, c)
    glow('bulb', (1.0, .74, .40), 6.5); glow('shelf', (1.0, .62, .28), 1.1); glow('lit', (1.0, .7, .34), 1.6)
    low = lambda x, z: (0 if x < 6.1 else -.10 * (x - 6.1)) + (.0 if abs(z) < 10.2 and abs(x) < 6.1 else .07 * (fbm(np.array([[x * .5, z * .5, 3.3]]))[0] - .5) * min(1, max(abs(z) - 10.2, abs(x) - 6.1, 0)) * 2) + (.34 * max(0, min(1, (-x - 11.5) / 3)) * fbm(np.array([[x * .3, 1, z * .3]]))[0] if x < -11.5 else 0) + (.55 * max(0, min(1, (abs(z) - 15) / 6)) * fbm(np.array([[x * .22, 5, z * .3]]))[0] if x < 7 else 0)
    court = Mesh(); ground(court, 'sand', -BX - .1, BX + .1, -BZ - .1, BZ + .1, 12, 1.5)
    m = Mesh(); hole = (-BX - .1, BX + .1, -BZ - .1, BZ + .1); sheet(m, 'sand2', -13.5, 6.9, -14, 14, .95, .75, low, hole); sheet(m, 'wet', 6.9, 9.3, -14, 14, .8, .6, low); sheet(m, 'sand2', -34, 9.3, -40, -14, 2.0, .32, low); sheet(m, 'sand2', -34, 9.3, 14, 40, 2.0, .32, low); sheet(m, 'sand2', -34, -13.5, -14, 14, 2.0, .32, low)
    sheet(m, 'wet', 9.3, 13, -40, 40, 2.5, .25, low)
    # footprints beside the court, ropes and posts that carry the net (the net is drawn by the game)
    for s in (-1, 1):
        for k in range(6): z = -BZ - .1 + k * (2 * BZ + .2) / 5; tube(m, [(s * 5.9, 0, z), (s * 5.9, 2.35, z)], .055, 'post', 7, .9); bulb(m, (s * 5.9, 2.42, z), .085, ('red', 'sun', 'sea')[k % 3], 1.0)
        for k in range(1, 4): x = -5.9 + k * 2.95; tube(m, [(x, 0, s * 9.9), (x, 2.35, s * 9.9)], .055, 'post', 7, .9); bulb(m, (x, 2.42, s * 9.9), .085, ('sea', 'sun', 'red')[k % 3], 1.0)
    stands(m, -1)
    # benches for who is out
    for x in (-6.75,):
        for s in (-1, 1): box(m, (x - .32, .36, s * 4.3), (.34, .07, 4.4), 'plank', None, .9, .015); [box(m, (x - .32, .16, s * (4.3 + d)), (.28, .34, .1), 'post', None, .6, .015) for d in (-1.8, 0, 1.8)]
    # a walk of planks behind the stands with the huts along it
    for k in range(44): box(m, (-11.9, .06, -14.2 + k * .66), (1.7, .07, .60), 'plank', rot(0, 0, 0), .7, .012, ('y-',))
    for k, (z, tone) in enumerate(zip((-11.4, -8.3, -5.2, -2.1, 1.0, 4.1, 7.2, 10.3), ('sea', 'rose', 'sun', 'mint', 'orange', 'blue', 'red', 'violet'))): hut(m, -14.4, z + .4, tone, k, math.pi / 2)
    garland(m, (-12.9, 3.5, -13), (-12.9, 3.5, 0), .8, 16, .08); garland(m, (-12.9, 3.5, 0), (-12.9, 3.5, 13), .8, 16, .08); [tube(m, [(-12.9, 0, z), (-12.9, 3.6, z)], .06, 'post', 6, .7) for z in (-13, 0, 13)]

    # ---- behind the red half (seen by blue): the bar under palms
    a = Mesh(); x0, z0 = -2.6, -15.2
    for k in range(12): p = math.radians(-10 + k * 200 / 11); box(a, (x0 + math.cos(p) * 2.0, .55, z0 + math.sin(p) * 1.5), (.62, 1.1, .12), 'plank', rot(0, math.pi / 2 - p, 0), 1.0, .02)
    tube(a, [(x0 + math.cos(p) * 2.12, 1.14, z0 + math.sin(p) * 1.62) for p in np.radians(np.linspace(-12, 192, 22))], .13, 'post', 6, 1.0)
    for p in np.radians((20, 160, 235, 305)): tube(a, [(x0 + math.cos(p) * 1.9, 0, z0 + math.sin(p) * 1.45), (x0 + math.cos(p) * 1.9, 2.7, z0 + math.sin(p) * 1.45)], .09, 'post', 7, .8)
    thatch(a, x0, 2.65, z0, 3.3, 1.9, 4); box(a, (x0, 1.5, z0 - 1.5), (2.6, 2.1, .12), 'plank', None, .8, .02); face(a, x0, 1.2, 2.3, 1.2, z0 - 1.42, 'shelf', 1.0)
    for r in range(3):
        box(a, (x0, 1.22 + r * .42, z0 - 1.34), (2.3, .05, .18), 'post', None, .8, .01)
        for k in range(13): lathe(a, [(0, .30), (.025, .29), (.03, .20), (.055, .15), (.055, 0)], (x0 - 1.02 + k * .17, 1.25 + r * .42, z0 - 1.32), ('sea', 'orange', 'rose', 'mint', 'red', 'sun')[(k * 5 + r) % 6], 6, .9)
    for k in range(5): p = math.radians(22 + k * 34); x, z = x0 + math.cos(p) * 2.9, z0 + math.sin(p) * 2.35; lathe(a, [(0, .78), (.2, .77), (.2, .70), (.03, .68), (.04, .06), (.16, .03), (.16, 0)], (x, 0, z), ('red', 'sun', 'sea')[k % 3], 12, .9, None, False)
    for k in range(6): p = math.radians(10 + k * 32); bulb(a, (x0 + math.cos(p) * 2.7, 2.42, z0 + math.sin(p) * 2.6), .1, 'bulb', 1.2)
    box(a, (x0, 4.35 - .55, z0 + 2.9), (1.9, .62, .1), 'plank', rot(-.25, 0, 0), 1.0, .03); [bulb(a, (x0 - .75 + k * .3, 3.8 + .17 * (k % 2) - .08, z0 + 2.99), .075, 'bulb', 1.2) for k in range(6)]
    for x, z, h, seed in ((-6.6, -14.6, 6.2, 3), (1.9, -16.4, 7.0, 5), (5.2, -13.4, 5.2, 8), (-9.6, -17.4, 7.4, 11), (-16, -19, 8, 21), (4.2, -22, 7.6, 23), (-4, -23, 8.4, 24), (-12, -27, 8.8, 25), (-22, -12, 8.4, 31), (-22.5, 2, 9.0, 32), (-21.5, 13, 8.2, 33), (-27, -6, 9.5, 34), (-26.5, 9, 9.2, 35)): palm(a, x, z, h, seed, low(x, z) - .1)
    for k, (x, z, p, r) in enumerate(((3.9, -12.9, 'red', 'white'), (6.9, -14.8, 'sun', 'white'), (7.4, -19.4, 'sea', 'white'), (.9, -12.6, 'rose', 'sun'))): parasol(a, x, z, p, r, k); lounger(a, x + .85, z + .25, .25, r if r != 'white' else 'sea'); lounger(a, x - .85, z + .2, -.15, 'white')
    for k, (x, t, l) in enumerate(((-9.3, 'sea', 'white'), (-8.6, 'sun', 'red'), (-7.9, 'rose', 'white'))): surfboard(a, x, -13.2 + .2 * k, t, l, k + 3)
    # a rowing boat drawn up on the sand
    c = Mesh(); n = 12
    for lay, (w0, h0, w1, h1, mat) in enumerate(((.35, .0, .62, .30, 'blue'), (.62, .30, .74, .52, 'white'))):
        V = [];
        for i in range(n + 1): t = i / n * 2 - 1; g = (1 - abs(t) ** 2.4); V += [(-w0 * g, h0 + .24 * t * t, t * 1.9), (-w1 * g - .01, h1 + .28 * t * t, t * 2.05), (w0 * g, h0 + .24 * t * t, t * 1.9), (w1 * g + .01, h1 + .28 * t * t, t * 2.05)]
        f = [q for i in range(n) for s in (0, 2) for q in ((i * 4 + s, i * 4 + s + 1, i * 4 + s + 4), (i * 4 + s + 1, i * 4 + s + 5, i * 4 + s + 4))]; c.add(V, f + [t[::-1] for t in f], mat, 1.0)
    for z in (-.8, .1, 1.0): box(c, (0, .40, z), (1.15, .05, .24), 'plank', None, .9, .01)
    a.join(c, (8.6, -.1, -12.0), .5)

    # ---- behind the blue half (seen by red): the tower of the life guard, boards, a fire for the night
    b = Mesh(); q = Mesh(); h = 2.1
    for sx in (-1, 1): [tube(q, [(sx * 1.25, 0, sz * 1.05), (sx * 1.0, h, sz * .85)], .08, 'post', 6, .8) for sz in (-1, 1)]; tube(q, [(sx * 1.2, .2, 1.03), (-sx * 1.02, h - .1, .88)], .04, 'post', 5, .6)
    for k in range(9): box(q, (-1.28 + k * .32, h + .04, .1), (.30, .08, 2.9), 'plank', None, .8, .012)
    box(q, (0, h + 1.05, -.25), (2.0, 1.95, 1.7), 'red', None, .9, .04, ('y-',)); [box(q, (-.85 + k * .34, h + 1.05, .61), (.16, 1.95, .05), 'white', None, 1.0, .01) for k in range(6)]; face(q, 0, h + .85, 1.2, .85, .645, 'glass', 1.1); box(q, (0, h + 1.28, .66), (1.34, .07, .1), 'white', None, .9, .01); box(q, (0, h + .84, .68), (1.4, .07, .16), 'white', None, .9, .01)
    box(q, (0, h + 2.16, -.1), (2.5, .12, 2.5), 'white', rot(.10, 0, 0), .9, .03)
    for sx in (-1, 1): tube(q, [(sx * 1.38, h + .05, 1.5), (sx * 1.38, h + .95, 1.5), (sx * 1.38, h + .95, -1.2)], .035, 'white', 5, .8, True, False)
    tube(q, [(1.1, h + 2.1, .9), (1.1, h + 3.9, .9)], .03, 'white', 5, .7); q.add([(1.1, h + 3.85, .9), (1.1, h + 3.25, .9), (2.0, h + 3.6, 1.05), (2.0, h + 3.05, 1.05)], [(0, 1, 2), (1, 3, 2), (0, 2, 1), (1, 2, 3)], 'sun', 1.0)
    for k in range(8): box(q, (0, h * (1 - k / 8) - .05, 1.55 + k * .30), (1.0, .07, .28), 'plank', None, .8, .01)
    for k in range(2): tube(q, [((k * 2 - 1) * .95, h + 1.0 + math.sin(t) * .27, .72 + 0 * t) if False else ((k * 2 - 1) * .78 + math.cos(t) * .27, h + .30 + math.sin(t) * .27, 1.5) for t in np.linspace(0, math.tau, 17)], .07, 'orange' if k else 'white', 6, 1.0, False)
    b.join(q, (-2.2, 0, -15.6), .12)
    for k, (x, t, l) in enumerate((( -7.9, 'mint', 'white'), (-7.2, 'orange', 'sun'), (-6.5, 'blue', 'white'), (-5.8, 'red', 'sun'))): surfboard(b, x, -13.4 - .15 * (k % 2), t, l, k + 9)
    box(b, (-6.85, 1.1, -13.75), (3.2, .08, .08), 'post', None, .8, .015); [box(b, (x, .6, -13.8), (.09, 1.3, .09), 'post', None, .7, .015) for x in (-8.3, -5.4)]
    for k, (x, z, p, r) in enumerate(((3.1, -13.2, 'orange', 'white'), (6.0, -15.6, 'mint', 'white'), (-9.9, -14.9, 'blue', 'white'), (8.0, -12.2, 'violet', 'sun'))): parasol(b, x, z, p, r, k + 20); lounger(b, x + .85, z + .25, .2, p); lounger(b, x - .85, z + .2, -.2, 'white')
    for x, z, h_, seed in ((.9, -17.0, 6.6, 41), (-5.9, -17.3, 6.9, 42), (5.0, -19, 7.4, 43), (9.6, -16.8, 5.6, 47), (-12.5, -18, 8.0, 44), (-2, -24, 8.6, 45), (-8.5, -26, 8.8, 46)): palm(b, x, z, h_, seed, -.1)
    for k in range(9): p = k / 9 * math.tau; rock(b, (1.2 + math.cos(p) * .62, .08, -13.0 + math.sin(p) * .62), (.20, .16, .20), 'stone', 1, .3, k, .8)
    for k in range(5): p = k / 5 * math.tau; tube(b, [(1.2 + math.cos(p) * .48, .06, -13.0 + math.sin(p) * .48), (1.2, .62, -13.0)], .06, 'bark', 6, .9)
    for k in range(4): p = math.radians(-140 + k * 95); tube(b, [(1.2 + math.cos(p) * 1.7 - math.sin(p) * .7, .18, -13.0 + math.sin(p) * 1.5 + math.cos(p) * .7), (1.2 + math.cos(p) * 1.7 + math.sin(p) * .7, .18, -13.0 + math.sin(p) * 1.5 - math.cos(p) * .7)], .17, 'bark', 8, .8)
    m.join(a); m.join(b, (0, 0, 0), math.pi)
    # a castle of sand, a ball, buckets beside the court
    for x, z, s in ((-7.3, 10.9, 1.0),):
        for dx, dz, h_, r in ((0, 0, .7, .3), (.45, .3, .45, .2), (-.42, .25, .5, .22), (.1, -.5, .42, .2), (.55, -.3, .36, .17)):
            lathe(m, [(0, h_), (r * .8, h_), (r * .8, h_ - .08), (r, 0)], (x + dx * s, 0, z + dz * s), 'sand2', 12, 1.3, None, False); [box(m, (x + dx * s + math.cos(t) * r * .68, h_ + .03, z + dz * s + math.sin(t) * r * .68), (.07, .08, .07), 'sand2', None, 1, .01) for t in np.arange(6) / 6 * math.tau]
        m.add([(x, .7, z), (x, 1.1, z), (x + .3, .98, z + .02)], [(0, 1, 2), (0, 2, 1)], 'red', 1.0)
    v, f = ico(3)
    for k, mat in enumerate(('red', 'white', 'sun', 'white', 'blue', 'white')): c_ = (v[f].mean(1)); sel = (np.floor((np.arctan2(c_[:, 2], c_[:, 0]) / math.tau + .5) * 6).astype(int) % 6) == k; m.add(v * .34 + np.array((7.1, .2, -10.9)), f[sel], mat, 1.3, True)
    # grass on the dunes
    q = random.Random(77)
    for k in range(48):
        x, z = (q.uniform(-22, -16.6), q.uniform(-16, 16)) if k % 2 else (q.uniform(-16, 5), q.choice((-1, 1)) * q.uniform(18, 26)); y = low(x, z); V = []; f = []
        for j in range(7): p = q.random() * math.tau; L = q.uniform(.4, .8); i = len(V); V += [(x + math.cos(p) * .06, y, z + math.sin(p) * .06), (x - math.sin(p) * .05, y, z + math.cos(p) * .05), (x + math.cos(p) * L * .5, y + L, z + math.sin(p) * L * .5)]; f += [(i, i + 1, i + 2)]
        m.add(V, f, 'dune', .6, True)
    # ---- the cape with its lighthouse, and the pier with the wheel
    for k, (x, z, r, h_) in enumerate(((4, -47, 9, 5), (-8, -50, 12, 7), (-22, -46, 12, 8), (-34, -38, 10, 7), (13, -50, 6, 3.4), (-38, -18, 10, 6.5), (-40, 4, 11, 7.5), (-38, 24, 11, 6.5), (-28, 42, 13, 7.5), (-12, 49, 12, 6), (3, 50, 8, 4))): rock(m, (x, -1, z), (r, h_, r * .8), 'cliff', 3, .30, k + 3, .16); [rock(m, (x + math.cos(t) * r * .42, h_ * .58, z + math.sin(t) * r * .36), (1.5 + .5 * i, 1.0, 1.4), ('leaf', 'leaf2', 'leaf3')[i], 2, .5, k * 7 + i, .3, None, True) for i, t in enumerate((.5, 2.4, 4.4))]
    lathe(m, [(0, 15.6), (.9, 14.4), (.9, 14.2)], (6, 1, -47), 'red', 12, .4, None, False); lathe(m, [(.7, 14.2), (.7, 12.9)], (6, 1, -47), 'lit', 12, .5, None, False); lathe(m, [(1.15, 12.9), (1.15, 12.6), (.9, 12.5)], (6, 1, -47), 'white', 12, .4, None, False)
    for i in range(5): lathe(m, [(.9 + .11 * i, 12.5 - i * 2.1), (.9 + .11 * (i + 1), 12.5 - (i + 1) * 2.1)], (6, 1, -47), 'red' if i % 2 else 'white', 14, .4, None, False)
    box(m, (22, .9, 38), (26, .25, 3.4), 'plank', None, .3, .03); [tube(m, [(11 + k * 3.2, -2, 38 + s * 1.5), (11 + k * 3.2, .9, 38 + s * 1.5)], .16, 'post', 5, .3) for k in range(8) for s in (-1, 1)]
    wx, wy, wz = 27, 8.2, 38; ring = lambda r, z: [(wx + math.cos(t) * r, wy + math.sin(t) * r, wz + z) for t in np.linspace(0, math.tau, 33)]; [tube(m, ring(6.3, s * .5), .10, 'white', 4, .4, False) for s in (-1, 1)]; tube(m, ring(6.3, .62), .06, 'bulb', 4, .5, False); tube(m, ring(6.3, -.62), .06, 'bulb', 4, .5, False)
    for k in range(12): t = k / 12 * math.tau; [tube(m, [(wx, wy, wz + s * .5), (wx + math.cos(t) * 6.3, wy + math.sin(t) * 6.3, wz + s * .5)], .045, 'white', 3, .3) for s in (-1, 1)]; lathe(m, [(0, .55), (.62, .30), (.66, .1)], (wx + math.cos(t) * 6.3, wy + math.sin(t) * 6.3 - .75, wz), ('red', 'sun', 'sea', 'rose')[k % 4], 8, .5, None, False); lathe(m, [(.55, -.25), (.60, -.7), (0, -.85)], (wx + math.cos(t) * 6.3, wy + math.sin(t) * 6.3 - .75, wz), ('red', 'sun', 'sea', 'rose')[k % 4], 8, .5, None, False)
    for s in (-1, 1): [tube(m, [(wx + d, .9, wz + s * 1.3), (wx, wy, wz + s * .7)], .15, 'white', 5, .4) for d in (-3, 3)]
    hut(m, 15, 38, 'sun', 50, math.pi); hut(m, 18.5, 38, 'rose', 51, math.pi)

    def lights():
        light('SUN', (30, 13, -9), (0, 0, 0), 8.2, (1, .60, .28), .012); light('AREA', (-6, 32, 0), (0, 0, 0), 3000, (.50, .62, 1), 30); light('AREA', (26, 9, 0), (0, 0, 0), 1500, (1, .62, .42), 24)
        for s in (-1, 1): light('POINT', (-12.7, 2.9, s * 6.5), (0, 0, 0), 130, (1, .7, .4), .5)
        light('POINT', (-2.6, 2.1, -14.8), (0, 0, 0), 200, (1, .66, .34), .4); light('POINT', (-1.2, .8, 13.0), (0, 0, 0), 90, (1, .45, .14), .2)
    return m, court, lights, (.21, .23, .38)


# ------------------------------------------------------------------ the roof
def parapet(m, x0, z0, x1, z1):
    L = math.hypot(x1 - x0, z1 - z0); t = rot(0, -math.atan2(z1 - z0, x1 - x0), 0); c = ((x0 + x1) / 2, 0, (z0 + z1) / 2); box(m, (c[0], .55, c[2]), (L, 1.1, .34), 'brick', t, .7, .03); box(m, (c[0], 1.15, c[2]), (L + .2, .14, .54), 'plaster', t, .7, .03)


def unit(m, x, z, turn=0.0, h=1.15):
    """An air conditioner with its fan."""
    c = Mesh(); box(c, (0, h / 2 + .12, 0), (1.5, h, 1.0), 'metal', None, .9, .04); [box(c, (s * .6, .06, 0), (.12, .12, .9), 'black', None, .5, .01) for s in (-1, 1)]; lathe(c, [(.42, .03), (.42, .0)], (0, h / 2 + .14, .5), 'iron', 18, .9, rot(math.pi / 2, 0, 0), False); lathe(c, [(.40, .012), (0, .012)], (0, h / 2 + .14, .5), 'black', 18, .9, rot(math.pi / 2, 0, 0), False)
    for k in range(5): a = k / 5 * math.tau; box(c, (math.cos(a) * .2, h / 2 + .14 + math.sin(a) * .2, .53), (.34, .13, .02), 'iron', rot(.3, 0, a), .9, .005)
    for r in (.14, .28, .41): tube(c, [(math.cos(a) * r, h / 2 + .14 + math.sin(a) * r, .58) for a in np.linspace(0, math.tau, 17)], .012, 'plaster', 3, .6, False)
    tube(c, [(.5, h + .1, -.2), (.5, h + .45, -.2), (1.2, h + .45, -.2), (1.2, 0, -.2)], .05, 'copper', 6, .7); m.join(c, (x, 0, z), turn)


def sign(m, x, y, z, w, h, mats, kind):
    """A frame of neon with a picture of tubes: 0 a ball in flight, 1 a cup, 2 arrows, 3 a cat."""
    box(m, (x, y + h / 2, z), (w, h, .22), 'black', None, .6, .03); T = lambda p, r, mat, closed=False: tube(m, [(x + a * h, y + h / 2 + b * h, z + .2) for a, b in (p + [p[0]] if closed else p)], r, mat, 5, 1.2, False, False)
    tube(m, [(x - w / 2, y, z + .14), (x + w / 2, y, z + .14), (x + w / 2, y + h, z + .14), (x - w / 2, y + h, z + .14), (x - w / 2, y, z + .14)], .05, mats[0], 4, 1.0, False, False); C = lambda r, cx=0, cy=0, n=18, a0=0, a1=math.tau: [(cx + math.cos(t) * r, cy + math.sin(t) * r) for t in np.linspace(a0, a1, n)]
    if kind == 0: T(C(.30, .25), .05, mats[1]); T(C(.30, -.02, 0, 9, -.9, .9), .035, mats[1]); T(C(.30, .52, 0, 9, math.pi - .9, math.pi + .9), .035, mats[1]); [T([(-.62 + abs(k) * .12, k * .15), (-.18, k * .15)], .035, mats[2]) for k in (-1, 0, 1)]
    elif kind == 1: T([(-.22, .2), (.22, .2), (.17, -.25), (-.17, -.25)], .05, mats[1], True); T(C(.13, .25, .02, 9, -1.4, 1.4), .04, mats[1]); [T([(k * .13, .28), (k * .13 + .05, .33), (k * .13 - .03, .39), (k * .13 + .02, .45)], .028, mats[2]) for k in (-1, 0, 1)]
    elif kind == 2: [T([(-.35 + k * .35, -.25), (-.1 + k * .35, 0), (-.35 + k * .35, .25)], .055, mats[1 + k % 2]) for k in range(-1, 3)]
    else: T([(-.3, -.1), (-.3, .36), (-.12, .2), (.12, .2), (.3, .36), (.3, -.1)] + C(.31, 0, -.1, 9, 0, -math.pi), .05, mats[1]); [T(C(.045, s * .12, .0, 7), .03, mats[2]) for s in (-1, 1)]; [T([(s * .12, -.14), (s * .42, -.10 - j * .1)], .022, mats[2]) for s in (-1, 1) for j in (0, 1)]


def roof():
    sur('rubber', 'rubberized_track', 1.6, (.17, .16, .21), bump=.25); sur('conc', 'concrete_floor_01', 2.4, (.23, .22, .27)); sur('brick', 'red_brick_03', 1.8, (.32, .12, .09)); sur('plaster', 'plastered_wall_04', 2.2, (.48, .42, .43)); sur('wood', 'rough_wood', 1.4, (.34, .19, .09)); sur('plank', 'weathered_brown_planks', 1.8, (.42, .25, .15)); sur('post', 'metal_plate', 1.4, (.15, .16, .20)); sur('metal', 'plastered_wall_04', 1.2, (.40, .43, .48)); sur('corr', 'corrugated_iron', 1.6, (.06, .30, .36)); sur('corr2', 'corrugated_iron', 1.6, (.52, .13, .10)); sur('grate', 'metal_plate', .8, (.17, .17, .20))
    for i, c in enumerate(((.085, .075, .15), (.13, .085, .16), (.065, .080, .15), (.16, .10, .14))): plain(f'far{i}', c)
    for n, c in dict(white=(.78, .76, .74), iron=(.06, .06, .085), black=(.02, .02, .03), pane=(.045, .05, .10), red=(.62, .05, .05), sea=(.04, .40, .42), sun=(.85, .48, .04), rose=(.70, .14, .32), leaf=(.08, .22, .05), leaf2=(.15, .30, .06), leaf3=(.05, .15, .05), clay=(.48, .18, .09), cloth=(.62, .22, .12), cloth2=(.10, .28, .42), flower=(.8, .16, .4), copper=(.55, .26, .12), deep=(.012, .012, .02)).items(): plain(n, c)
    glow('win', (1.0, .62, .24), 2.2); glow('win2', (.50, .72, 1.0), 1.4); glow('win3', (1.0, .38, .52), 1.7); glow('bulb', (1.0, .78, .44), 8.0); glow('red_on', (1.0, .10, .08), 7.0); glow('neon', (1.0, .14, .48), 4.4); glow('neon2', (.12, .80, 1.0), 3.8); glow('neon3', (1.0, .66, .08), 4.0); glow('neon4', (.40, 1.0, .40), 3.2); glow('door', (1.0, .74, .42), 2.2)
    court = Mesh(); ground(court, 'rubber', -BX - .1, BX + .1, -BZ - .1, BZ + .1, 8, 1.5)
    m = Mesh(); hole = (-BX - .1, BX + .1, -BZ - .1, BZ + .1); sheet(m, 'conc', -12, 12, -17, 17, 2.4, .6, lambda x, z: 0, hole)
    # the blowers in the floor: a ring, blades in the dark below, bars over them
    for x, z in VENTS:
        lathe(m, [(.92, .0), (.92, .045), (.80, .045), (.78, .012)], (x, 0, z), 'metal', 28, 1.6, None, False); lathe(m, [(.79, .006), (0, .006)], (x, 0, z), 'deep', 28, 1.2, None, False)
        for k in range(5): a = k / 5 * math.tau; box(m, (x + math.cos(a) * .40, .012, z + math.sin(a) * .40), (.70, .008, .24), 'grate', rot(0, -a + .35, 0), 1.3, .002, ('y-',))
        for r in (.2, .4, .6): tube(m, [(x + math.cos(a) * r, .034, z + math.sin(a) * r) for a in np.linspace(0, math.tau, 25)], .014, 'metal', 4, 1.0, False)
        for k in range(6): a = k / 6 * math.pi; tube(m, [(x - math.cos(a) * .79, .034, z - math.sin(a) * .79), (x + math.cos(a) * .79, .034, z + math.sin(a) * .79)], .015, 'metal', 4, 1.0, False)
        for k in range(12): a, b = k / 12 * math.tau, (k + .5) / 12 * math.tau; m.add([(x + math.cos(a) * 1.0, .004, z + math.sin(a) * 1.0), (x + math.cos(b) * 1.0, .004, z + math.sin(b) * 1.0), (x + math.cos(b) * 1.13, .004, z + math.sin(b) * 1.13), (x + math.cos(a) * 1.13, .004, z + math.sin(a) * 1.13)], [(0, 2, 1), (0, 3, 2)], 'sun', 1.3)
    # posts of the cage
    for s in (-1, 1):
        for k in range(6): z = -BZ - .15 + k * (2 * BZ + .3) / 5; tube(m, [(s * 5.92, 0, z), (s * 5.92, 3.6, z)], .05, 'iron', 7, .8); tube(m, [(s * 5.92, 3.6, z), (s * 6.5, 4.3, z)], .035, 'iron', 5, .5); bulb(m, (s * 6.55, 4.3, z), .11, 'bulb', .9)
        for k in range(1, 4): x = -5.92 + k * 2.96; tube(m, [(x, 0, s * 9.92), (x, 3.6, s * 9.92)], .05, 'iron', 7, .8)
        for y in (.08, 1.8, 3.6): tube(m, [(s * 5.92, y, -9.92), (s * 5.92, y, 9.92)], .028, 'iron', 4, .6, False); tube(m, [(-5.92, y, s * 9.92), (5.92, y, s * 9.92)], .028, 'iron', 4, .6, False)
    stands(m, -1); stands(m, 1)
    for x in (-1, 1):
        for s in (-1, 1): box(m, (x * 7.1, .36, s * 4.3), (.34, .07, 4.4), 'plank', None, .9, .015); [box(m, (x * 7.1, .16, s * (4.3 + d)), (.26, .34, .1), 'post', None, .6, .015) for d in (-1.8, 0, 1.8)]
    for a in ((-12, -17, 12, -17), (-12, 17, 12, 17), (-12, -17, -12, 17), (12, -17, 12, 17)): parapet(m, *a)
    for s in (-1, 1): unit(m, s * 10.9, -11.4, -s * math.pi / 2); unit(m, s * 10.9, 11.4, -s * math.pi / 2); [tube(m, [(s * 11.55, .25 + .22 * k, -16), (s * 11.55, .25 + .22 * k, 16)], .09, ('copper', 'metal')[k], 6, .4, False) for k in (0, 1)]

    # ---- behind the red half: the house over the stairs, the tank, a wall of light
    a = Mesh(); x, z = -7.6, -14.4; box(a, (x, 1.75, z), (4.2, 3.5, 2.6), 'brick', None, .9, .04, ('y-',)); box(a, (x, 3.6, z), (4.6, .24, 3.0), 'plaster', None, .8, .04); face(a, x + .9, 0, 1.05, 2.3, z + 1.33, 'door', 1.1)
    for p, r, w, h in ((x + .9, 2.37, 1.3, .14), (x + .32, 1.18, .13, 2.4), (x + 1.48, 1.18, .13, 2.4)): box(a, (p, r, z + 1.35), (w, h, .14), 'wood', None, .9, .02, ('z-',))
    sign(a, x - .9, 1.1, z + 1.42, 1.7, 1.5, ('neon2', 'neon', 'neon3'), 3); sign(a, 1.6, 1.9, -15.6, 6.2, 2.5, ('neon', 'neon3', 'neon2'), 0); [box(a, (1.6 + d, .95, -15.7), (.16, 1.9, .16), 'iron', None, .5, .02) for d in (-2.6, 0, 2.6)]
    x, z = 8.6, -14.2; lathe(a, [(0, 6.3), (1.65, 5.2), (1.7, 5.05)], (x, 0, z), 'metal', 20, .8, None, False); lathe(a, [(1.5, 5.15), (1.5, 2.6), (0, 2.6)], (x, 0, z), 'wood', 20, .9, None, False)
    for y in (2.9, 3.6, 4.3, 4.9): tube(a, [(x + math.cos(t) * 1.52, y, z + math.sin(t) * 1.52) for t in np.linspace(0, math.tau, 21)], .03, 'iron', 4, .7, False)
    for p in (-1, 1):
        for r in (-1, 1): tube(a, [(x + p * 1.0, 2.6, z + r * 1.0), (x + p * 1.15, 0, z + r * 1.1)], .08, 'iron', 6, .7)
        tube(a, [(x + p * 1.1, .3, z + 1.1), (x - p * 1.02, 2.4, z + 1.0)], .03, 'iron', 4, .6)
    for x0, seed in ((-4.4, 3), (5.6, 5), (-2.6, 6)): box(a, (x0, .3, -15.6), (1.5, .6, .6), 'wood', None, .9, .03); leaves(a, (x0, .95, -15.55), .55, seed, ('leaf', 'flower' if seed % 2 else 'leaf2', 'leaf3'), 4, .6)
    # ---- behind the blue half: two containers, one on the other, with a stage on top; cushions; a wall sign
    b = Mesh(); box(b, (-6.6, 1.25, -14.6), (6.0, 2.5, 2.4), 'corr', None, .8, .05, ('y-',)); box(b, (-7.6, 3.75, -14.7), (4.0, 2.45, 2.4), 'corr2', None, .8, .05, ('y-',))
    for x0, y0, w, mat in ((-5.4, .5, 1.7, 'door'), (-7.9, .5, 1.7, 'win'), (-7.6, 3.1, 2.6, 'win')): face(b, x0, y0, w, 1.35, -13.38, mat, .9); box(b, (x0, y0 + 1.42, -13.3), (w + .2, .1, .2), 'iron', None, .8, .02); box(b, (x0, y0 - .05, -13.3), (w + .2, .1, .2), 'iron', None, .8, .02); box(b, (x0, y0 + .68, -13.34), (.06, 1.4, .08), 'iron', None, .7, .01)
    for k in range(7): bulb(b, (-9.4 + k * .95, 2.62, -13.25), .09, 'bulb', 1.0)
    sign(b, -4.7, 2.75, -14.0, 1.5, 1.5, ('neon3', 'neon2', 'neon'), 1); sign(b, 3.0, 1.9, -15.6, 5.6, 2.3, ('neon2', 'neon', 'neon3'), 2); [box(b, (3.0 + d, .95, -15.7), (.16, 1.9, .16), 'iron', None, .5, .02) for d in (-2.3, 0, 2.3)]
    for x0, c in ((6.4, 'cloth'), (8.3, 'cloth2')): box(b, (x0, .2, -13.6), (1.75, .36, .95), 'wood', None, .9, .03); box(b, (x0, .48, -13.6), (1.68, .2, .9), c, None, 1.0, .08); box(b, (x0, .84, -14.05), (1.68, .62, .22), c, rot(-.15, 0, 0), 1.0, .08); [box(b, (x0 + s * .5, .76, -13.75), (.46, .42, .16), ('sun', 'rose')[s > 0], rot(-.3, 0, s * .2), 1.0, .07) for s in (-1, 1)]
    for x0, seed in ((9.9, 8), (5.0, 9), (-1.6, 10)): lathe(b, [(.34, .6), (.38, .6), (.28, 0)], (x0, 0, -14.9), 'clay', 12, .9, None, False); leaves(b, (x0, 1.25, -14.9), .55, seed, ('leaf', 'leaf2', 'leaf3'), 4, .6)
    lathe(b, [(.62, .22), (.45, .08), (0, 0)], (-9.1, 5.7, -14.4), 'white', 16, .9, rot(.9, -.4, 0)); tube(b, [(-9.1, 4.9, -14.6), (-9.1, 5.7, -14.45)], .04, 'iron', 5, .6)
    m.join(a); m.join(b, (0, 0, 0), math.pi)
    for s in (-1, 1): garland(m, (-11.6, 4.4, s * 12.2), (0, 4.9, s * 12.2), .8, 15, .09); garland(m, (0, 4.9, s * 12.2), (11.6, 4.4, s * 12.2), .8, 15, .09); [tube(m, [(x, 0, s * 12.2), (x, h, s * 12.2)], .05, 'iron', 6, .6) for x, h in ((-11.6, 4.5), (0, 5.0), (11.6, 4.5))]
    # ---- the city on all four sides
    for side, (turn, near_, wide) in enumerate(((0, 30, 34), (math.pi, 30, 34), (math.pi / 2, 26, 42), (-math.pi / 2, 26, 42))):
        c = Mesh(); q = random.Random(40 + side); x = -wide
        while x < wide:
            w = q.uniform(3.6, 6.2); h = q.uniform(1.5, 6.8) - 1.5; block(c, x + w / 2, -near_ - q.random() * 3, w - .35, 4, h, f'far{q.randrange(4)}', side * 131 + int(x * 7) + 99, .42, (1.0, 1.3), q.choice((None, 'step', 'tank', None))); x += w
        x = -wide - 14
        while x < wide + 14:
            w = q.uniform(4.6, 8.0); h = q.uniform(7, 20); block(c, x + w / 2, -near_ - 17 - q.random() * 6, w - .6, 5, h, f'far{q.randrange(4)}', side * 77 + int(x * 5) + 7, .40, (1.35, 1.75), q.choice(('mast', 'step', None))); x += w + q.uniform(0, 1.6)
        sign(c, (-11, 9, -4, 12)[side], 4.6, -near_ + 1.4, (3.4, 2.6, 3.6, 2.8)[side], (1.9, 2.8, 2.0, 2.8)[side], (('neon2', 'neon', 'neon3'), ('neon', 'neon2', 'neon4'), ('neon3', 'neon4', 'neon2'), ('neon4', 'neon3', 'neon'))[side], (1, 3, 2, 1)[side]); m.join(c, (0, 0, 0), turn)

    def lights():
        light('AREA', (-22, 15, -16), (0, 0, 0), 4200, (1, .42, .52), 20); light('AREA', (20, 18, 18), (0, 0, 0), 4000, (.42, .50, 1), 20); light('AREA', (0, 12, 0), (0, 0, 0), 620, (1, .84, .70), 12)
        for s in (-1, 1):
            for z in (-7.9, -2.6, 2.6, 7.9): light('SPOT', (s * 6.5, 4.4, z), (s * 1.5, 0, z), 260, (1, .78, .48), .25).data.spot_size = 2.3
            for x in (-6, 6): light('POINT', (x, 3.6, s * 12.2), (0, 0, 0), 150, (1, .72, .38), .5)
        light('AREA', (1.6, 3.1, -14.9), (1.6, .5, -6), 260, (1, .25, .5), 3); light('AREA', (-3.0, 3.0, 14.9), (-3, .5, 6), 220, (.2, .75, 1), 3); light('POINT', (-6.7, 1.6, -12.4), (0, 0, 0), 90, (1, .7, .4), .3); light('POINT', (6.4, 1.6, 12.3), (0, 0, 0), 100, (1, .7, .4), .3)
        for s in (-1, 1): light('AREA', (0, 2, s * 22), (0, 2, s * 50), 1800, (.66, .40, .80), 12); light('AREA', (s * 18, 2, 0), (s * 40, 2, 0), 1800, (.66, .40, .80), 12)
    return m, court, lights, (.085, .070, .17)


# ------------------------------------------------------------------ the rink on the frozen lake
def icicles(m, x0, x1, y, z, n, seed, mat='ice'):
    q = random.Random(seed)
    for k in range(n): L = q.uniform(.12, .5); lathe(m, [(0, -L), (.045, 0)], (x0 + (x1 - x0) * (k + q.random()) / n, y, z), mat, 5, .8)


def castle(m, x, z, turn):
    """Ice blocks stacked to a gate with two towers, lit from inside."""
    c = Mesh(); q = random.Random(5)
    for s in (-1, 1):
        for j in range(9):
            n = 12; r = 1.25 - .02 * j
            for k in range(n): a = (k + .5 * (j % 2)) / n * math.tau; box(c, (s * 3.1 + math.cos(a) * r, .26 + j * .5, math.sin(a) * r), (.20, .47, 2 * r * math.sin(math.pi / n) - .02), 'ice' if (k * 7 + j * 3) % 5 else 'ice2', rot(0, -a, 0), .6, .03)
        for k in range(8): a = k / 8 * math.tau; box(c, (s * 3.1 + math.cos(a) * 1.25, 4.85, math.sin(a) * 1.25), (.24, .5, .5), 'snow', rot(0, -a, 0), .6, .05)
        lathe(c, [(0, 7.4), (.08, 7.2), (1.0, 5.0), (1.05, 4.9)], (s * 3.1, 0, 0), 'ice2', 10, .7, None, False); tube(c, [(s * 3.1, 7.3, 0), (s * 3.1, 8.4, 0)], .03, 'iron', 4, .5); c.add([(s * 3.1, 8.35, 0), (s * 3.1, 7.85, 0), (s * 3.1 + .8, 8.1, .1)], [(0, 1, 2), (0, 2, 1)], 'red' if s < 0 else 'blue', 1.0)
        for j in (1.5, 3.2): face(c, s * 3.1, j, .42, .8, 1.32, 'glowice', 1.0)
    for j in range(7):
        for k in range(8):
            x0 = -1.75 + (k + .25 + .5 * (j % 2)) * .44; y = .26 + j * .5
            if math.hypot(x0, max(0, y - 1.2)) < 1.18: continue
            box(c, (x0, y, .1), (.42, .47, .7), 'ice' if (k + j * 2) % 4 else 'ice2', None, .7, .03)
    for k in range(5): box(c, (-1.6 + k * .8, 3.95, .1), (.42, .5, .74), 'snow', None, .7, .06)
    face(c, 0, 0, 2.3, 2.3, -.3, 'glowice', .8); icicles(c, -1.1, 1.1, 2.35, .48, 9, 3); m.join(c, (x, 0, z), turn)


def ice():
    sur('ice0', 'snow_field_aerial', 6.0, (.20, .42, .62), bump=.10, flat=((.6, .6, .6), .62)); sur('snow', 'snow_02', 2.4, (.78, .83, .92), bump=.5); sur('drift', 'snow_02', 3.0, (.66, .76, .90), bump=.4); sur('log', 'rough_wood', 1.2, (.30, .155, .07)); sur('woodx', 'rough_wood', 1.1, (.20, .09, .04)); sur('plank', 'brown_planks_03', 1.8, (.36, .20, .10)); sur('post', 'rough_wood', 1.1, (.24, .12, .06)); sur('bark', 'bark_brown_02', 1.2, (.16, .11, .08)); sur('stone', 'plastered_wall_04', 1.0, (.30, .29, .31)); sur('rock', 'rock_face_03', 9.0, (.16, .19, .29))
    for n, c in dict(pine=(.022, .085, .062), ice=(.46, .70, .92), ice2=(.28, .56, .88), red=(.66, .04, .06), blue=(.04, .16, .62), sun=(.85, .48, .05), sea=(.04, .36, .42), white=(.82, .84, .88), black=(.02, .02, .025), iron=(.05, .055, .07), carrot=(.85, .25, .03), leaf=(.03, .1, .06), glass=(.1, .15, .2), peak=(.50, .60, .80), kick=(.85, .62, .08)).items(): plain(n, c)
    glow('lit', (1.0, .66, .28), 3.2); glow('door', (1.0, .60, .26), 2.2); glow('bulb', (1.0, .74, .38), 8.0); glow('b_red', (1.0, .12, .08), 4.5); glow('b_green', (.16, 1.0, .35), 3.2); glow('b_blue', (.20, .5, 1.0), 4.5); glow('fire', (1.0, .46, .10), 9.0); glow('glowice', (.20, .75, 1.0), 2.0)
    hill = lambda x, z: .10 * math.sin(x * .9 + z) * min(1, max(0, abs(x) - 6.1, abs(z) - 10.1)) + .22 * max(0, max(abs(z) - 17, abs(x) - 13)) ** .9
    court = Mesh(); ground(court, 'ice0', -BX - .1, BX + .1, -BZ - .1, BZ + .1, 8, 1.5)
    m = Mesh(); hole = (-BX - .1, BX + .1, -BZ - .1, BZ + .1); sheet(m, 'drift', -14, 14, -18, 18, 1.6, .55, hill, hole); [sheet(m, 'drift', -44, 44, s * 30 - 12, s * 30 + 12, 3.2, .22, hill) for s in (-1, 1)]; [sheet(m, 'drift', s * 29 - 15, s * 29 + 15, -18, 18, 3.0, .22, hill) for s in (-1, 1)]
    # boards of the rink: white with a yellow foot, a coloured rail, rounded corners are left to the eye by snow
    for s in (-1, 1):
        for k in range(8):
            z = -BZ + (k + .5) * 2 * BZ / 8; t = 'blue' if z > 0 else 'red'; box(m, (s * 5.9, .42, z), (.12, .84, 2 * BZ / 8 - .03), 'white', None, 1.1, .02); box(m, (s * 5.9, .09, z), (.15, .16, 2 * BZ / 8 - .03), 'kick', None, 1.0, .01); box(m, (s * 5.9, .87, z), (.20, .09, 2 * BZ / 8), t, None, 1.0, .02)
            for d in (-.6, .6): quad(m, *([(s * 5.835, .30, z + d - .35), (s * 5.835, .30, z + d + .05), (s * 5.835, .74, z + d + .35), (s * 5.835, .74, z + d - .05)][::1 if s > 0 else -1]), t, 1.2)
        for k in range(5):
            x = -BX + (k + .5) * 2 * BX / 5; t = 'blue' if s > 0 else 'red'; box(m, (x, .42, s * 9.9), (2 * BX / 5 - .03, .84, .12), 'white', None, 1.1, .02); box(m, (x, .09, s * 9.9), (2 * BX / 5 - .03, .16, .15), 'kick', None, 1.0, .01); box(m, (x, .87, s * 9.9), (2 * BX / 5, .09, .20), t, None, 1.0, .02)
            for d in (-.6, .6): quad(m, *([(x + d - .35, .30, s * 9.835), (x + d + .05, .30, s * 9.835), (x + d + .35, .74, s * 9.835), (x + d - .05, .74, s * 9.835)][::-1 if s > 0 else 1]), t, 1.2)
        for k in range(26): rock(m, (s * 6.2, .0, -9.9 + k * .79), (.24, .30 + .1 * math.sin(k * 1.7), .46), 'snow', 2, .22, k, .6, None, True)
        for k in range(15): rock(m, (-5.6 + k * .8, .0, s * 10.22), (.46, .30 + .1 * math.sin(k * 1.9), .24), 'snow', 2, .22, k + 60, .6, None, True)
    stands(m, -1); stands(m, 1)
    for x in (-1, 1):
        for s in (-1, 1): box(m, (x * 7.1, .36, s * 4.3), (.34, .07, 4.4), 'plank', None, .9, .015); [box(m, (x * 7.1, .16, s * (4.3 + d)), (.26, .34, .1), 'log', None, .6, .015) for d in (-1.8, 0, 1.8)]; tube(m, [(x * 10.4, 0, s * 9.4), (x * 10.4, 4.4, s * 9.4)], .08, 'log', 7, .7); rock(m, (x * 10.4, 4.42, s * 9.4), (.16, .12, .16), 'snow', 2, .2, 3, .8, None, True); tube(m, [(x * 10.4, 0, s * .4), (x * 10.4, 4.4, s * .4)], .08, 'log', 7, .7)
    mats = ('b_red', 'bulb', 'b_green', 'bulb', 'b_blue')
    for x in (-1, 1): garland(m, (x * 10.4, 4.3, -9.4), (x * 10.4, 4.3, 0), .8, 13, .10, mats); garland(m, (x * 10.4, 4.3, 0), (x * 10.4, 4.3, 9.4), .8, 13, .10, mats)
    # ---- behind the red half: the castle of ice; behind the blue one: huts and a fire
    a = Mesh(); castle(a, 0, -15.4, 0); snowman(a, -6.2, -12.6, 1.05, 'red', 'black'); snowman(a, 6.4, -12.8, .8, 'sea', 'red'); snowman(a, 7.4, -13.3, .55, 'sun', 'sea')
    for x, h, r in ((-9.2, 2.4, .5), (8.9, 2.9, .55), (-10.2, 1.5, .4), (9.9, 1.7, .42)):
        for k in range(3): t = rot(.15 * k, k * 2.1, .22 * (k - 1)); lathe(a, [(0, h * (1 - .2 * k)), (r * .7, h * .72 * (1 - .2 * k)), (r * .55, 0)], (x + .35 * (k - 1), 0, -14.2 + .3 * k), 'ice2' if k else 'ice', 6, .9, t, False)
    b = Mesh(); cabin(b, -4.6, -16.0, 4.8, 2.5, 3, .18); cabin(b, 4.9, -16.4, 4.6, 2.4, 8, -.22)
    lathe(b, [(.62, .55), (.55, .2), (0, .2)], (0, 0, -13.0), 'iron', 12, 1.0, None, False); [lathe(b, [(0, .75 + .25 * (k % 2)), (.15, .22), (.10, 0)], (math.cos(k * 1.3) * .24, .42, -13.0 + math.sin(k * 1.3) * .24), 'fire', 6, 1.2) for k in range(7)]
    for k in range(5): p = math.radians(-150 + k * 72); tube(b, [(math.cos(p) * 1.9 - math.sin(p) * .6, .2, -13.0 + math.sin(p) * 1.5 + math.cos(p) * .6), (math.cos(p) * 1.9 + math.sin(p) * .6, .2, -13.0 + math.sin(p) * 1.5 - math.cos(p) * .6)], .2, 'log', 8, .8)
    # a sledge with presents, a fir with lights
    for s in (-1, 1): tube(b, [(8.4 + s * .4, .06, -12.0), (8.4 + s * .4, .06, -13.6), (8.4 + s * .4, .35, -14.0), (8.4 + s * .4, .6, -13.9)], .045, 'red', 5, .9)
    for k in range(5): box(b, (8.4, .32, -12.2 - k * .3), (1.0, .06, .25), 'plank', None, .9, .01)
    for k, (dx, dz, s, mat, rib) in enumerate(((-.2, -12.5, .5, 'blue', 'sun'), (.25, -13.1, .45, 'red', 'white'), (-.15, -13.2, .32, 'sun', 'red'))): y = .35 + s / 2; box(b, (8.4 + dx, y, dz), (s, s, s), mat, rot(0, k * .4, 0), 1.0, .02); box(b, (8.4 + dx, y, dz), (s + .02, s + .02, .08), rib, rot(0, k * .4, 0), 1.0, .005); box(b, (8.4 + dx, y, dz), (.08, s + .02, s + .02), rib, rot(0, k * .4, 0), 1.0, .005)
    pine(b, -9.4, -13.6, 5.2, 90); [bulb(b, (-9.4 + math.cos(k * 2.4) * (1.35 * (1 - k / 30) + .05), .95 + k * .135, -13.6 + math.sin(k * 2.4) * (1.35 * (1 - k / 30) + .05)), .075, mats[k % 5], 1.0) for k in range(28)]
    m.join(a); m.join(b, (0, 0, 0), math.pi)
    # the forest and the mountains all around
    q = random.Random(21)
    for k in range(64):
        t = k / 64 * math.tau + q.uniform(-.03, .03); r = q.uniform(21, 29); x, z = math.sin(t) * r * .92, math.cos(t) * r * 1.05; pine(m, x, z, q.uniform(4.6, 8.2), k, hill(x, z) - .2)
    for x, z, h in ((-12.9, -11.8, 4.6), (12.8, -11.5, 5.0), (-12.9, 11.6, 4.8), (12.9, 12.0, 4.4), (-13.4, 3.4, 4.2), (13.5, -3.0, 4.4)): pine(m, x, z, h, int(x * 9) + 300, hill(x, z) - .1)
    n, ny = 96, 9; A = np.linspace(0, math.tau, n, endpoint=False); ring = np.stack([np.cos(A) * 2.2 + 9, np.sin(A) * 2.2 + 4, np.zeros(n)], 1); top = 13 + 20 * np.abs(fbm(ring * .9, 4) * 2 - .95) + 5 * fbm(ring * 2.6 + 3, 3); v = []
    for j in range(ny):
        t = j / (ny - 1); r = 44 + 22 * t; p = np.stack([np.cos(A) * 3.1 + 8, np.sin(A) * 3.1 + 8, np.full(n, t * 2.1)], 1); w = fbm(p * 2.4, 4) - .47; v += [(math.sin(a) * (r + wi * 8 * (1 - t)), -1 + tp * t + wi * 9 * t * (1 - t) * 3, math.cos(a) * (r + wi * 8 * (1 - t))) for a, tp, wi in zip(A, top, w)]
    f = [t for j in range(ny - 1) for i in range(n) for t in ((j * n + i, (j + 1) * n + i, j * n + (i + 1) % n), (j * n + (i + 1) % n, (j + 1) * n + i, (j + 1) * n + (i + 1) % n))]; V = np.array(v); F_ = np.array(f); nn = np.cross(V[F_[:, 1]] - V[F_[:, 0]], V[F_[:, 2]] - V[F_[:, 0]]); nn /= np.linalg.norm(nn, axis=1, keepdims=True)
    c = V[F_].mean(1); wrong = (nn * -c * np.array((1, 0, 1))).sum(1) < 0; F_[wrong] = F_[wrong][:, ::-1]; up = np.abs(nn[:, 1]) + (c[:, 1] / 20 - .45) * .5
    for mat, sel in (('peak', up > .46), ('rock', up <= .46)): m.add(V, F_[sel], mat, .10, False)

    def lights():
        light('AREA', (-14, 26, 12), (0, 0, 0), 5200, (.44, .60, 1), 20); light('SUN', (14, 24, -20), (0, 0, 0), .6, (.50, .70, 1), .1); light('AREA', (10, 20, -14), (0, 0, 0), 1700, (.30, 1, .70), 18)
        for x in (-1, 1):
            for z in (-7.5, -2.5, 2.5, 7.5): light('SPOT', (x * 9.8, 5.2, z), (x * 1.2, 0, z), 340, (1, .84, .62), .3).data.spot_size = 1.7; light('POINT', (x * 10.2, 3.2, z), (0, 0, 0), 55, (1, .72, .42), .5)
        light('POINT', (0, 1.5, 13.0), (0, 0, 0), 420, (1, .44, .12), .35); light('POINT', (0, 1.3, -14.0), (0, 0, 0), 190, (.25, .75, 1), .5); light('AREA', (0, 3, -11.5), (0, 2.5, -15.5), 260, (.55, .80, 1), 5)
        for x in (-3.6, 5.5): light('POINT', (x, 1.5, 13.6), (0, 0, 0), 120, (1, .62, .28), .4)
        for s in (-1, 1): light('AREA', (0, 30, s * 22), (0, 8, s * 58), 15000, (.34, .62, 1), 30); light('AREA', (s * 20, 30, 0), (s * 56, 8, 0), 15000, (.34, .62, 1), 30)
    return m, court, lights, (.055, .090, .17)


if __name__ == '__main__':
    m, court, lights, sky = dict(beach=beach, roof=roof, ice=ice)[NAME]()
    # two pictures: what stands round the court, and everything behind it
    v, f, k, s, g = m.arrays(); c = v[f].mean(1); far = (np.abs(c[:, 2]) > 17.4) | (np.abs(c[:, 0]) > (13.2 if NAME != 'beach' else 16.2)); parts = {}
    if NAME == 'ice': g = g | far  # the forest far away: soft cones take less of the picture
    # the two ends are parts of their own: the game leaves out the one the camera stands in
    end = ~far & ((np.abs(c[:, 2]) > 10.7) | ((np.abs(c[:, 2]) > 9.8) & (np.abs(c[:, 0]) < 5.85) & (NAME != 'ice')))
    for name, sel in (('near', ~far & ~end), ('red', end & (c[:, 2] < 0)), ('blue', end & (c[:, 2] > 0)), ('far', far)): q = Mesh(); used, idx = np.unique(f[sel], return_inverse=True); q.v, q.f, q.m, q.s, q.g, q.n = [v[used]], [idx.reshape(-1, 3)], [a for a, b in zip(k, sel) if b], [s[sel]], [g[sel]], len(used); parts.setdefault('far' if name == 'far' else 'near', {})[name] = q
    parts['court'] = {'court': court}
    if 'look' in sys.argv and abs(float((sys.argv + ['9'] * 9)[sys.argv.index('look') + 3])) > 9: del parts['near']['blue' if float(sys.argv[sys.argv.index('look') + 3]) > 0 else 'red']
    run(NAME, SURFACES, parts, lights, sky=sky, folder='dodgeball', sizes=dict(court=1536), pad=2)
    if 'look' not in sys.argv:
        # the largest pieces first, so that an old phone can leave out the small ones; what is far away needs a smaller picture
        import subprocess
        from PIL import Image
        root = Path(__file__).resolve().parents[3]; group = sys.argv[2]; out = root / f'assets/games/dodgeball{NAME}'
        subprocess.run([sys.executable, str(root / 'tools/games/dragon/worlds/order.py'), str(out / f'{group}.glb')], check=True)
        if group == 'far': Image.open(out / 'far.jpg').resize((1280, 1280), Image.LANCZOS).save(out / 'far.jpg', quality=86, optimize=True)
