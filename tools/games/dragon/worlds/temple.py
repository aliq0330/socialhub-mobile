"""Yılan Tapınağı: two terraces with an altar each, carved stones between them, and the lost city round the gorge (docs/DRAGON.md; how to run: `kit.py`).
Everything is the same after half a turn round the middle of the way, so that neither side sees less than the other."""
import math
import random
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from kit import NEST, R, START, TILE, Mesh, box, fbm, ico, lathe, light, nest_edge, noise3, outward, rock, rot, run, tube  # noqa: E402

ROWS = 11
EDGE = nest_edge(ROWS)
MID = EDGE / 2
WATER = -9.0
AWAY = 300.0
MOSS = (.085, .125, .030)

SURFACES = {
    'floor': dict(tex='plastered_stone_wall', size=2.4, tint=(3.3, 3.0, 2.3), bump=.6, moss=(MOSS, .13), patch=.8), 'block': dict(tex='stone_brick_wall_001', size=3.2, tint=(2.0, 1.9, 1.6), bump=.9, moss=(MOSS, .22)),
    'carved': dict(tex='plastered_stone_wall', size=1.7, tint=(3.0, 2.75, 2.1), bump=.6, moss=(MOSS, .14), patch=1.1), 'dark': dict(tex='rock_wall_08', size=3.0, tint=(1.1, 1.1, 1.0), bump=.9, moss=(MOSS, .27)),
    'cliff': dict(tex='mossy_rock', size=7.0, tint=(.62, .64, .52), bump=1.0, moss=((.06, .10, .025), .36)), 'bark': dict(tex='bark_brown_02', size=2.6, tint=(.75, .68, .55), bump=1.0), 'root': dict(tex='bark_brown_02', size=1.4, tint=(.70, .60, .46), bump=1.0),
    'leaf': dict(tint=(.065, .165, .030)), 'leaf2': dict(tint=(.115, .22, .035)), 'leaf3': dict(tint=(.035, .105, .032)), 'flower': dict(tint=(.75, .10, .16)),
    'gold': dict(tex='plastered_stone_wall', size=1.0, tint=(6.4, 3.7, .75), flat=((.12, .12, .12), .55), bump=.25), 'turq': dict(tex='plastered_stone_wall', size=.8, tint=(.5, 3.7, 3.2), flat=((.12, .12, .12), .5), bump=.25), 'red': dict(tint=(.42, .07, .035)),
    'flame': dict(glow=((1.0, .50, .13), 14.0)), 'black': dict(tint=(.03, .028, .025)),
    'scale': dict(tex='plastered_stone_wall', size=1.2, tint=(1.5, 2.3, 1.6), flat=((.12, .12, .12), .15), bump=.5, patch=1.4, dark=(.5, .6, .6), light=(1.3, 1.3, 1.0)), 'belly': dict(tex='plastered_stone_wall', size=1.2, tint=(4.4, 3.9, 2.5), flat=((.12, .12, .12), .4), bump=.3), 'tooth': dict(tint=(.78, .70, .52)), 'throat': dict(tint=(.35, .03, .03)),
}


def leaves(m, at, n, size, seed, spread=math.tau, turn=0.0, droop=.9, up=.9, share=.5):
    """A tuft of long leaves, each folded along its middle."""
    r = random.Random(seed)
    for k in range(n):
        a = turn + (k + r.random() * .8) / n * spread; l = size * r.uniform(.7, 1.2); w = l * r.uniform(.11, .17); pts = []; kind = r.choice(('leaf', 'leaf', 'leaf2', 'leaf3')); u0 = up * r.uniform(.6, 1.25)
        for t in (0, .5, 1): pts.append((t * l * (1 - .25 * t * droop), u0 * l * t - droop * l * t * t * .95, w * (math.sin(math.pi * min(1, t * .86 + .14)))))
        v = []; c, s = math.cos(a), math.sin(a)
        for d, y, q in pts: v += [(at[0] + c * d - s * q, at[1] + y + q * .35, at[2] + s * d + c * q), (at[0] + c * d, at[1] + y, at[2] + s * d), (at[0] + c * d + s * q, at[1] + y + q * .35, at[2] + s * d - c * q)]
        f = []
        for i in range(2): b = i * 3; f += [(b, b + 1, b + 3), (b + 1, b + 4, b + 3), (b + 1, b + 2, b + 4), (b + 2, b + 5, b + 4)]
        m.add(v, f, kind, share, True)


def vine(m, a, b, sag, r=.045, seed=0):
    q = random.Random(seed); a, b = np.array(a, float), np.array(b, float); pts = [a + (b - a) * t - np.array((0, sag * 4 * t * (1 - t), 0)) + np.array([q.uniform(-.08, .08) for _ in range(3)]) for t in np.linspace(0, 1, 8)]; tube(m, pts, r, 'root', 4, .5, False)
    for p in pts[1:-1:2]: leaves(m, p, 4, .42, q.randrange(9999), droop=1.5, up=.2, share=.5)


def sun(m, at, r, mat='gold', tilt=None, rays=12, share=1.8, high=.05):
    """A carved sun: face disc, ring, rays."""
    t = np.eye(3) if tilt is None else tilt; at = np.array(at, float); lathe(m, [(0, high), (r * .40, high), (r * .46, high * .4), (r * .46, -.02)], at, mat, 20, share, tilt, False); lathe(m, [(r * .56, -.02), (r * .58, high * .9), (r * .68, high * .9), (r * .70, -.02)], at, mat, 24, share, tilt, False)
    for k in range(rays): a = k / rays * math.tau; c, s = math.cos(a), math.sin(a); w = r * .085; e = lambda d, q, y: np.array((c * d - s * q, y, s * d + c * q)); v = np.array([e(r * .76, -w, high * .8), e(r * .76, w, high * .8), e(r * (1.02 if k % 2 else 1.16), 0, high * .5), e(r * .76, -w * 1.3, -.02), e(r * .76, w * 1.3, -.02), e(r * (1.04 if k % 2 else 1.18), 0, -.02)]); m.add(v @ t.T + at, outward(v, [(0, 2, 1), (0, 1, 4), (0, 4, 3), (1, 2, 5), (1, 5, 4), (2, 0, 3), (2, 3, 5)]), mat, share)
    for s_ in (-1, 1): lathe(m, [(0, high * .5), (r * .07, 0)], at + t @ np.array((s_ * r * .16, high, -r * .08)), 'black', 7, share, tilt, False)
    box(m, at + t @ np.array((0, high, r * .17)), (r * .30, high * .5, r * .05), 'black', t, share, .005)


def glyph(m, at, s, seed, t, mat='carved', share=1.2):
    """A small sign of the old people: a frame with steps, a spiral or an eye in it; flat on the plane of `t`."""
    q = random.Random(seed); at = np.array(at, float); put = lambda x, z, w, d, h=.05, mm=None: box(m, at + t @ np.array((x * s, h * .5 * s * 4, z * s)), (w * s, h * s * 4, d * s), mm or mat, t, share, .012 * s)
    for x, z, w, d in ((0, -.46, 1, .09), (0, .46, 1, .09), (-.46, 0, .09, .9), (.46, 0, .09, .9)): put(x, z, w, d)
    kind = q.randrange(4)
    if kind == 0: [put(-.28 + .14 * i, .24 - .13 * i, .16, .12 + .0 * i) for i in range(5)]; put(.2, .22, .2, .2)
    elif kind == 1: lathe(m, [(.14 * s, .0), (.15 * s, .16 * s), (.27 * s, .16 * s), (.28 * s, 0)], at, mat, 12, share, t, False); lathe(m, [(0, .2 * s), (.08 * s, .12 * s), (.09 * s, 0)], at, mat, 8, share, t, False)
    elif kind == 2: [put(x, z, w, d) for x, z, w, d in ((0, -.26, .62, .1), (.26, 0, .1, .6), (0, .26, .6, .1), (-.2, .08, .1, .38), (.0, -.06, .36, .1))]
    else: [put(-.24 + .24 * i, 0, .11, .6 - .2 * (i % 2)) for i in range(3)]; put(0, -.27, .56, .08)


def fire(m, at, s=1.0, share=1.6):
    """A bowl of fire on a pillar's top; the flame itself is drawn by the app."""
    lathe(m, [(0, .06), (.26, .10), (.40, .30), (.46, .30), (.44, .14), (.22, -.06), (.16, -.16), (.26, -.22), (.0, -.22)] if s == 1 else [(r * s, y * s) for r, y in ((0, .06), (.26, .10), (.40, .30), (.46, .30), (.44, .14), (.22, -.06), (.16, -.16), (.26, -.22), (0, -.22))], at, 'gold', 14, share, None, False); lathe(m, [(0, .30 * s), (.30 * s, .24 * s), (.38 * s, .20 * s)], at, 'flame', 10, share, None, False)


def terrace():
    """One home: front edge at z = 0, walls round the other three sides, the altar in the middle at z = 4.6. The far one is the same, turned round."""
    m = Mesh(); h, b = START['half'], START['back']; nx, nz = 6, 5
    for i in range(nx):
        for j in range(nz):
            w, d = 2 * h / nx, b / nz; x, z = -h + (i + .5) * w, (j + .5) * d; box(m, (x, -.12 + R.uniform(-.008, .003), z), (w - .03, .24, d - .03), 'floor', rot(0, R.uniform(-.004, .004), 0), 2.0, .03, ('y-',))
            if (i * 7 + j * 3) % 8 == 1 and 0 < i < nx - 1 and j < 2: glyph(m, (x, -.03, z), .9, i * 9 + j, np.eye(3), 'carved', 1.4)
    box(m, (0, -.40, .05), (2 * h + .2, .34, .5), 'carved', share=1.2, bevel=.05); box(m, (0, -.95, .25), (2 * h - .1, .8, .7), 'block', share=.7, bevel=.06, skip=('y+',))
    for i in range(7): glyph(m, (-3.9 + 1.3 * i, -.95, -.11), .72, 40 + i, rot(-math.pi / 2, 0, 0), 'carved', .9)
    box(m, (0, -4.6, b / 2 + .3), (2 * h - .5, 7.0, b - .5), 'block', share=.35, bevel=.1, skip=('y+', 'y-'))
    # walls with a step, serpents' heads on their ends, fire behind
    for s in (-1, 1):
        for j in range(5): z = .95 + 1.28 * j; box(m, (s * (h + .02), .24, z + .2), (.50, .62, 1.24), 'block', rot(0, R.uniform(-.02, .02), 0), 1.0, .05)
        box(m, (s * (h + .02), .60, b / 2 + .45), (.62, .14, b - .95), 'carved', share=1.3, bevel=.04); serpent(m, (s * (h + .02), .52, .46), .36)
        box(m, (s * (h - .1), .8, b - .1), (.95, 2.0, .95), 'block', share=1.0, bevel=.07); box(m, (s * (h - .1), 1.88, b - .1), (1.15, .22, 1.15), 'carved', share=1.3, bevel=.05); fire(m, (s * (h - .1), 2.22, b - .1)); glyph(m, (s * (h - .1), .95, b - .1 - .50), .66, 70 + s, rot(-math.pi / 2, 0, 0), 'carved', 1.2)
    for i in range(5): box(m, (-h + .95 + 1.82 * i, .24, b + .04), (1.78, .62, .50), 'block', share=1.0, bevel=.05)
    box(m, (0, .60, b + .04), (2 * h - 1.0, .14, .62), 'carved', share=1.3, bevel=.04)
    # the altar: three rounds, the sun on top of it
    z = NEST['mid']; lathe(m, [(0, .14), (1.16, .14), (1.20, .10), (1.20, 0)], (0, 0, z), 'carved', 26, 1.4, None, False); lathe(m, [(0, .78), (.60, .78), (.66, .70), (.56, .60), (.56, .30), (.72, .18), (.74, .12)], (0, 0, z), 'carved', 20, 1.8, None, False); sun(m, (0, .79, z), .50, 'gold')
    for k in range(8): a = (k + .5) / 8 * math.tau; lathe(m, [(0, .05), (.06, .03), (.07, 0)], (math.sin(a) * .58, .45, z + math.cos(a) * .58), 'turq', 8, 1.8, rot(0, a, 0) @ rot(math.pi / 2, 0, 0), False)
    for x, zz, n, s, q in ((-3.9, 6.2, 9, .9, 1), (3.95, 5.4, 8, .8, 2), (-4.0, 2.9, 6, .55, 3), (3.9, 1.7, 5, .5, 4)): leaves(m, (x, 0, zz), n, s, q, share=.8)
    return m


def serpent(m, at, s, turn=0.0, mat='carved'):
    """A snake's head as masons cut it: blocks, looking towards -z."""
    q = Mesh(); box(q, (0, .30, .1), (1.0, .55, 1.3), mat, share=1.4, bevel=.14); box(q, (0, .22, -.75), (.84, .34, .8), mat, rot(-.16, 0, 0), 1.4, .12); box(q, (0, -.18, -.5), (.74, .20, 1.0), mat, rot(.20, 0, 0), 1.3, .08); box(q, (0, .02, -.35), (.6, .22, .8), 'black', share=.6)
    for e in (-1, 1):
        box(q, (e * .44, .48, -.28), (.24, .26, .36), mat, rot(0, 0, e * .2), 1.4, .08); lathe(q, [(0, .06), (.09, .03), (.10, -.02)], (e * .56, .47, -.30), 'turq', 9, 2.0, rot(0, 0, -e * math.pi / 2), False); box(q, (e * .30, -.02, -1.02), (.09, .26, .09), 'tooth', rot(.1, 0, 0), 1.5, .02)
        for k in range(3): box(q, (e * (.62 + .10 * k), .42 - .12 * k, .35 + .10 * k), (.10, .55, .34), mat, rot(0, e * .5, e * -.35), 1.1, .04)
    m.join(q, at, turn, s); return m


def stone():
    """What one steps on: a square pillar's top with a carving that shows little under moss."""
    m = Mesh(); w, d = TILE['w'], TILE['d']; box(m, (0, -.17, 0), (w, .34, d), 'floor', share=1.0, bevel=.045, skip=('y-',))
    for x, z, a, b in ((0, -d / 2 + .16, w - .28, .05), (0, d / 2 - .16, w - .28, .05), (-w / 2 + .16, 0, .05, d - .28), (w / 2 - .16, 0, .05, d - .28)): box(m, (x, .008, z), (a, .03, b), 'carved', share=1.3, bevel=.01, skip=('y-',))
    lathe(m, [(.60, -.01), (.61, .022), (.67, .022), (.68, -.01)], (0, 0, 0), 'carved', 24, 1.4, None, False)
    a = np.linspace(.3, 9.2, 30); tube(m, [(math.cos(q) * (.07 + .050 * q), .0, math.sin(q) * (.07 + .050 * q)) for q in a], [.030 + .002 * q for q in a], 'carved', 5, 1.4, True, False); lathe(m, [(0, .05), (.05, .03), (.06, -.01)], (.0, 0, 0), 'carved', 8, 1.4, None, False)
    for sx in (-1, 1):
        for sz in (-1, 1): box(m, (sx * (w / 2 - .32), .008, sz * (d / 2 - .32)), (.18, .03, .18), 'carved', rot(0, .78, 0), 1.3, .01, ('y-',))
    box(m, (0, -.48, 0), (w - .34, .34, d - .34), 'carved', share=.5, bevel=.05, skip=('y-', 'y+')); box(m, (0, -2.4, 0), (w - .6, 3.6, d - .6), 'block', share=.25, bevel=.06, skip=('y-', 'y+')); return m


def stone_sun():
    """What both sides fight for: a heavy disc of gold, the same face on both sides, standing upright round 0."""
    m = Mesh(); t = rot(math.pi / 2, 0, 0); lathe(m, [(0, .06), (.36, .06), (.40, .03), (.40, -.03), (.36, -.06), (0, -.06)], (0, 0, 0), 'gold', 24, 2.4, t, False); sun(m, (0, 0, .05), .36, 'gold', t, 12, 3.0, .035); sun(m, (0, 0, -.05), .36, 'gold', rot(-math.pi / 2, 0, 0), 12, 3.0, .035)
    for s in (-1, 1): lathe(m, [(0, .035), (.06, .02), (.075, -.01)], (0, .13, s * .09), 'turq', 8, 2.4, rot(s * math.pi / 2, 0, 0), False)
    return m


def half_city():
    """Behind the far home, seen by who comes from the near one; and one half of the walls of the gorge."""
    m = Mesh(); z0 = EDGE - 10.0; q = random.Random(5)
    # the pyramid with its stairs and the house on top, doors dark
    for i in range(7): s = 21 - i * 2.5; box(m, (0, -2.6 + i * 2.15, z0 - 11), (s, 2.2, s * .84), 'block' if i % 2 else 'dark', share=.8, bevel=.14, skip=('y-', 'z-')); box(m, (0, -1.6 + i * 2.15, z0 - 11), (s + .28, .32, s * .84 + .28), 'carved', share=.8, bevel=.06, skip=('z-',))
    for k in range(34): box(m, (0, -2.9 + k * .44, z0 - 2.0 - k * .262), (4.4, .46, .62), 'carved', share=.7, bevel=.03, skip=('y-', 'z-'))
    for s in (-1, 1):
        for k in range(5): box(m, (s * 2.65, -2.0 + k * 3.2, z0 - 1.85 - k * 1.9), (.75, 3.5, 2.2), 'carved', rot(.0, 0, 0), .7, .08, ('z-', 'y-'))
        serpent(m, (s * 2.65, -.9, z0 - .2), 1.05, math.pi, 'carved')
    top = -2.6 + 6 * 2.15 + 1.1; zt = z0 - 11; box(m, (0, top + 1.5, zt), (5.2, 3.0, 3.8), 'block', share=1.0, bevel=.08, skip=('y-', 'z-')); box(m, (0, top + 1.1, zt + 1.90), (1.5, 2.2, .10), 'black', share=.6); box(m, (0, top + 2.45, zt + 1.98), (2.3, .4, .35), 'carved', share=1.2); box(m, (0, top + 3.15, zt), (6.0, .42, 4.6), 'carved', share=1.0, bevel=.08, skip=('z-',)); sun(m, (0, top + 4.6, zt + .8), 1.25, 'gold', rot(math.pi / 2, 0, 0), 14, 1.5, .16); box(m, (0, top + 4.3, zt + .45), (3.9, 2.4, .6), 'block', share=.9, bevel=.1)
    for s in (-1, 1): fire(m, (s * 2.1, top + .32, zt + 3.2), 1.3)
    # pillars that lean, some broken, in two lines beside the way
    for s, z, hh, lean in ((1, EDGE + 5, 7.6, .03), (1, EDGE + 13.5, 4.8, -.05), (-1, EDGE + 1, 6.2, .06), (-1, EDGE + 9.5, 8.2, -.03)):
        x = s * (7.6 + .5 * q.random()); p = Mesh(); y = 0
        while y < hh + 6: t = .92; box(p, (0, y + t / 2, 0), (1.25, t - .03, 1.25), 'block' if int(y * 2) % 3 else 'carved', rot(0, q.uniform(-.06, .06), 0), .7, .08, ('y-',)); y += t
        if hh > 6: box(p, (0, y + .2, 0), (1.75, .42, 1.75), 'carved', share=.9, bevel=.08); serpent(p, (0, y + .6, 0), .95, -s * math.pi / 2)
        m.join(p.map(lambda v: v @ rot(0, 0, lean * s).T), (x, WATER - .6 + (0), z)); leaves(m, (x - s * .2, WATER + y * .99 - .2, z + .3), 7, 1.1, q.randrange(999), droop=1.3, share=.5)
        for k in range(3): vine(m, (x + q.uniform(-.6, .6), hh - 3.2 + 1.5, z + .64), (x + q.uniform(-.7, .7), hh - 8, z + .74), 0, .05, q.randrange(999))
    # walls of the gorge: rock below, ruins and forest above
    for s in (-1, 1):
        for k in range(5): z = MID - 2 - k * 7.6; rock(m, (s * (17.5 + 1.5 * math.sin(k * 2 + s)), WATER + 4.5, z), (6.0, 9.5, 6.4), 'cliff', 3, .5, 20 + k * 2 + (s > 0), .7, None, True)
        for k in range(4): z = MID - 5 - k * 8.5; x = s * (15.5 + 1.4 * math.cos(k * 3 + s)); hh = q.uniform(3.2, 5.8); box(m, (x, hh / 2 + .2, z), (4.2, hh, 4.6), 'dark' if k % 2 else 'block', rot(0, q.uniform(-.25, .25), 0), .7, .16); box(m, (x - s * 2.1, hh * .45, z), (.2, hh * .5, 1.5), 'black', rot(0, 0, 0), .4); box(m, (x, hh + .3, z), (4.7, .4, 5.1), 'carved', rot(0, q.uniform(-.2, .2), 0), .7, .08); leaves(m, (x - s * 1.5, hh + .5, z + 1), 10, 1.9, q.randrange(999), droop=1.3, share=.35); leaves(m, (x - s * 1.9, hh + .5, z - 1.5), 9, 1.6, q.randrange(999), droop=1.5, share=.35)
    # trees: trunks with boards at their feet, a roof of leaves, lianas over the gorge
    for s, z, hh in ((-1, EDGE + 6.5, 17), (1, EDGE - 1.5, 19), (1, MID - 4.5, 16)):
        x = s * 13.2; pts = [(x, WATER + 3, z), (x - s * .3, 1, z + .2), (x - s * .9, hh * .5, z + .6), (x - s * 1.4, hh, z + .2)]; tube(m, pts, [1.5, 1.05, .85, .6], 'bark', 10, .6)
        for k in range(5): a = k / 5 * math.tau; tube(m, [(x + math.cos(a) * .5, 2.6, z + math.sin(a) * .5), (x + math.cos(a) * 1.5, .6, z + math.sin(a) * 1.5), (x + math.cos(a) * 2.6, -1.2, z + math.sin(a) * 2.6), (x + math.cos(a) * 3.1, -3.4, z + math.sin(a) * 3.0)], [.36, .34, .28, .16], 'bark', 6, .5)
        for k in range(6): a = k / 6 * math.tau + .3; e = np.array((x - s * 1.4 + math.cos(a) * 5.0, hh + 1.6 + .8 * math.sin(k * 2), z + .2 + math.sin(a) * 5.0)); tube(m, [pts[-1], (np.array(pts[-1]) + e) / 2 + (0, .8, 0), e], [.45, .28, .10], 'bark', 6, .4); crown(m, e, 3.0, q.randrange(999)); crown(m, (np.array(pts[-1]) * .45 + e * .55) + (0, 1.0, 0), 2.6, q.randrange(999))
        vine(m, (x - s * 2, hh - 1, z), (x - s * 7.5, hh - 9.5, z + 3.5), 1.5, .06, q.randrange(999)); vine(m, (x - s * 3, hh + .5, z + 2), (x - s * 4.4, hh - 12, z + 2.5), .2, .05, q.randrange(999))
    for k in range(26): s = 1 if k % 2 else -1; leaves(m, (s * q.uniform(10.2, 12.6), q.uniform(-2.0, .3), MID - 1 - q.random() * 34), 8, q.uniform(1.3, 2.2), q.randrange(999), droop=1.1, share=.35)
    return m


def crown(m, at, r, seed):
    """A cloud of leaves: a lumpy ball."""
    v, f = ico(1); v = v * (1 + (fbm(v * 2.1 + seed * 1.3) - .47)[:, None] * 1.1) * np.array((r, r * .55, r)) + np.array(at); m.add(v, outward(v, f), 'leaf3' if seed % 2 else 'leaf', .35, False)
    q = random.Random(seed)
    for k in range(3): a = q.random() * math.tau; leaves(m, (at[0] + math.cos(a) * r * .75, at[1] + q.uniform(-.2, .3) * r, at[2] + math.sin(a) * r * .75), 6, r * .6, q.randrange(999), droop=1.5, up=.3, share=.3)


def city():
    m = Mesh(); h = half_city(); m.join(h)
    v, f, mm, s, g = h.arrays(); v = np.stack([-v[:, 0], v[:, 1], 2 * MID - v[:, 2]], 1); m.add(v, f, 'leaf'); m.m[-len(f):] = mm; m.s[-1] = s; m.g[-1] = g; return m


# ------------------------------------------------------------------ the snake
def snake_head():
    """Looks towards +z, neck at 0; its lower jaw is a part of its own."""
    m = Mesh(); v, f = ico(4); n = v.copy(); k = np.clip((n[:, 2] + 1) / 2, 0, 1)
    wide = np.interp(k, (0, .25, .5, .72, .9, 1), (.62, 1.08, 1.02, .66, .60, .55)); high = np.interp(k, (0, .3, .55, .78, 1), (.72, .74, .60, .42, .40)); v = np.stack([n[:, 0] * wide, np.where(n[:, 1] < 0, n[:, 1] * .10, n[:, 1] * high), n[:, 2] * 1.55 + 1.0], 1)
    hill = lambda at, r: np.exp(-((v - np.array(at)) ** 2).sum(1) / (r * r))
    for s in (-1, 1): v = v + hill((s * .34, .46, 1.25), .30)[:, None] * np.array((s * .05, .20, 0)) - hill((s * .62, .30, 1.45), .20)[:, None] * np.array((s * .16, .03, 0)) + hill((s * .24, .22, 2.35), .16)[:, None] * np.array((s * .05, .09, .02))
    v[:, 1] += .10 * np.exp(-(v[:, 0] / .10) ** 2) * (n[:, 1] > .1) * (k < .88); cut = np.abs(np.sin(v[:, 2] * 9 + np.abs(v[:, 0]) * 5)) * np.abs(np.sin(v[:, 0] * 9)); v[:, 1] += .045 * cut * (n[:, 1] > .25) * (k < .6); m.add(v, outward(v, f), 'scale', 1.0, True)
    for s in (-1, 1):
        face = rot(0, s * .80, 0) @ rot(math.pi / 2 - .22, 0, 0); e = np.array((s * .50, .33, 1.53)); lathe(m, [(.15, .03), (.17, .07), (.22, .06), (.25, -.03)], e, 'gold', 14, 1.6, face, False)
        # brow: a heavy carved ridge that runs down to the nose
        for i, (q, w, h) in enumerate((((.20, .47, 2.02), .17, .12), ((.33, .58, 1.76), .22, .16), ((.50, .66, 1.48), .25, .18), ((.66, .68, 1.18), .24, .17), ((.80, .64, .88), .20, .14))): box(m, (s * q[0], q[1], q[2]), (w, h, .36), 'turq' if i % 2 else 'gold', rot(.22 - .12 * i, s * -.42, s * -.30), 1.3, .045)
        for i in range(5): box(m, (s * (.50 + .11 * i), .02, 2.05 - .34 * i), (.13, .13, .30), 'gold' if i % 2 else 'scale', rot(0, s * -.34, 0), 1.2, .04)
        lathe(m, [(.02, .0), (.05, .02), (.07, .015), (.08, -.01)], (s * .20, .245, 2.40), 'turq', 9, 1.2, rot(1.0, s * .4, 0), False)
        for z, l in ((2.26, .50), (1.98, .20), (1.72, .19), (1.46, .18), (1.20, .17)): x = s * (.36 + (2.3 - z) * .25); lathe(m, [(.07 if l > .3 else .05, .0), (.05, -l * .5), (.0, -l)], (x, -.03, z + .06), 'tooth', 6, 1.4, rot(.16, 0, 0))
    box(m, (0, .46, 2.16), (.24, .09, .42), 'gold', rot(.20, 0, 0), 1.5, .03); sun(m, (0, .71, 1.02), .20, 'gold', rot(.10, 0, 0), 10, 1.6, .05)
    # crest of stone feathers
    for j, (z, n, l, w, lean) in enumerate(((.30, 11, 1.25, .36, .55), (.0, 13, 1.65, .42, .75))):
        for k in range(n): a = (k / (n - 1) - .5) * 3.5; v = np.array([(-w / 2, 0, 0), (-w * .55, l * .62, .02), (0, l, 0), (w * .55, l * .62, .02), (w / 2, 0, 0), (0, l * .1, .08), (0, l * .75, .07)]); f = [(0, 5, 1), (1, 5, 6), (1, 6, 2), (2, 6, 3), (3, 6, 5), (3, 5, 4), (4, 5, 0)]; t = rot(0, 0, -a) @ rot(-lean, 0, 0); p = np.array((math.sin(a) * .62, .12 + math.cos(a) * .38, z)); mat = ('turq', 'red', 'gold')[(k + j) % 3] if j else ('gold', 'turq')[k % 2]; m.add(v @ t.T + p, f, mat, 1.0); m.add(v @ t.T + p - np.array((0, 0, .02)), [q[::-1] for q in f], mat, .6)
    return m


def snake_jaw():
    """Its joint at 0, along +z."""
    m = Mesh(); v, f = ico(3); k = np.clip((v[:, 2] + 1) / 2, 0, 1); wide = .86 - .40 * k ** 2.2; v = np.stack([v[:, 0] * wide, np.where(v[:, 1] > 0, v[:, 1] * .04, v[:, 1] * (.34 - .12 * k)), v[:, 2] * 1.28 + 1.15], 1); m.add(v, outward(v, f), 'belly', 1.0, True); lathe(m, [(0, .05), (.5, .045), (.55, .0)], (0, .02, 1.0), 'throat', 12, .9)
    for s in (-1, 1):
        for z, l in ((2.08, .34), (1.82, .17), (1.56, .16), (1.30, .15)): x = s * (.28 + (2.2 - z) * .24); lathe(m, [(0, l), (.035, l * .5), (.05, 0)], (x, .03, z), 'tooth', 6, 1.4)
    tube(m, [(0, .08, .9), (0, .12, 1.8), (0, .10, 2.5), (.14, .16, 2.95)], [.07, .06, .045, .01], 'red', 5, 1.2); tube(m, [(0, .10, 2.5), (-.14, .16, 2.95)], [.04, .01], 'red', 5, 1.2); return m


def snake_body():
    """Straight along +y from the neck (13) to the tail (0), back towards -z, belly towards +z; the app bends it."""
    m = Mesh(); L, n, k = 17.0, 68, 12; rad = lambda t: .72 * min(1, .12 + t * 2.1) ** .9 * (1 - .22 * max(0, t - .86) / .14); v = []
    for i in range(n + 1):
        t = i / n
        for j in range(k): a = j / k * math.tau; r = rad(t) * (1 + .035 * (i % 2)); v.append((math.sin(a) * r, t * L, math.cos(a) * r * .92))
    F = []; M = []
    for i in range(n):
        for j in range(k): low = j in (0, k - 1); F += [(i * k + j, i * k + (j + 1) % k, (i + 1) * k + j), (i * k + (j + 1) % k, (i + 1) * k + (j + 1) % k, (i + 1) * k + j)]; M += ['belly' if low else 'gold' if (j in (3, 8) and i % 4 == 0) else 'turq' if (j in (5, 6) and i % 4 < 2) else 'scale'] * 2
    m.add(v, F, 'scale', 1.0, True); m.m = M
    for i in range(6, n - 1, 2): t = i / n; r = rad(t); s = r * .55; m.add([(-s * .35, t * L - s * .5, -r * .86), (s * .35, t * L - s * .5, -r * .86), (0, t * L + s * .7, -r * .86), (0, t * L - s * .7, -r * .9 - s * .75)], [(0, 3, 1), (1, 3, 2), (2, 3, 0)], ('gold', 'turq', 'red')[i // 2 % 3], 1.2)
    return m


def lights():
    light('SUN', (12, 26, MID + 9), (0, 0, MID), 5.2, (1, .80, .52), .03); light('SUN', (-9, 20, MID - 12), (0, 0, MID), 1.5, (.55, .72, .90), .6)
    for s in (0, 1):
        for x in (-4.5, 4.5): z = START['back'] - .1; light('POINT', (x, 2.9, z if s == 0 else 2 * MID - z), (0, 0, 0), 260, (1, .52, .2), .25)
    light('AREA', (0, WATER + .5, MID), (0, 0, MID), 900, (.35, .75, .62), 16)
    for k in range(5): x = AWAY + 30 * k; light('AREA', (x + 5, 15, 7), (x, 0, 0), 2500, (1.0, .86, .62), 7); light('AREA', (x - 9, 5, 4), (x, 0, 0), 600, (.55, .80, .85), 8); light('AREA', (x, -9, 5), (x, 0, 0), 420, (.6, .9, .6), 8)


if __name__ == '__main__':
    put_at = lambda m, *by: m.map(lambda v: v + np.array(by, float)) and m; away = lambda k, y=0: (AWAY + 30 * k, y, 0)
    t = terrace(); other = Mesh().join(t, (0, 0, EDGE), math.pi); way = Mesh(); s = stone()
    for r in range(ROWS):
        for c in (-1, 0, 1): way.join(s, (c * TILE['step'], 0, -(TILE['gap'] + TILE['d'] / 2 + r * TILE['step'])))
    near = {'start': t, 'tile': put_at(stone(), *away(0)), 'sun': put_at(stone_sun(), *away(4))}
    guard = {'head': put_at(snake_head(), *away(1)), 'jaw': put_at(snake_jaw(), *away(2)), 'body': put_at(snake_body(), *away(3))}
    run('temple', SURFACES, {'near': near, 'far': {'city': city()}, 'guard': guard, 'stand': {'way': way, 'other': other}}, lights, sky=(.12, .17, .17), sizes={'guard': 1024}, shaped=('guard', 'near'), moved={'sun': away(4), 'tile': away(0), 'head': away(1), 'jaw': away(2), 'body': away(3)})
