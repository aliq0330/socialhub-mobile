"""Saat Kulesi: the inside of a tower, the landings of its winding stair of gears, the bell, and the clockwork owl (docs/DRAGON.md; how to run: `kit.py`).
The way is straight in the rules and goes round in the picture: `bend` is the same as `view/bend.ts`."""
import math
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from kit import GEAR, NEST, R, START, TILE, Mesh, box, chain, gear, ico, in_round, lathe, light, nest_edge, nest_ring, outward, planks, rot, run, tube  # noqa: E402

ROWS = 14
RISE = .42
EDGE = nest_edge(ROWS)
ROUND = 13.0
WALL = 21.6
DEEP = -13.0
AWAY = 300.0
AXLE = 2.95
MID = np.array((-ROUND, 0, 0))


def bend(v, edge=EDGE):
    """From the straight way to the winding one: round `MID`, straight on both islands."""
    v = np.asarray(v, float); z = np.clip(v[:, 2], edge, 0); a = -z / ROUND; x = np.stack([-ROUND + (ROUND + v[:, 0]) * np.cos(a), v[:, 1], -(ROUND + v[:, 0]) * np.sin(a)], 1); rest = v[:, 2] - z; return x + np.stack([rest * np.sin(a), 0 * a, rest * np.cos(a)], 1)


def island(v):
    a = -EDGE / ROUND; c, s = math.cos(a), math.sin(a); v = np.asarray(v, float); q = np.stack([v[:, 0] * c + v[:, 2] * s, v[:, 1] + RISE * (ROWS + 1), -v[:, 0] * s + v[:, 2] * c], 1); return q + np.array((-ROUND + ROUND * c, 0, -ROUND * s))


def home(v):
    a = -EDGE / ROUND; c, s = math.cos(a), math.sin(a); q = np.asarray(v, float) - np.array((-ROUND + ROUND * c, RISE * (ROWS + 1), -ROUND * s)); return np.stack([q[:, 0] * c - q[:, 2] * s, q[:, 1], q[:, 0] * s + q[:, 2] * c], 1)


SURFACES = {
    'brick': dict(tex='castle_brick_07', size=3.4, tint=(.50, .50, .60), flat=((.16, .12, .12), .35), bump=.9), 'stone': dict(tex='stone_brick_wall_001', size=3.0, tint=(1.5, 1.4, 1.5), bump=.9), 'ashlar': dict(tex='plastered_stone_wall', size=2.2, tint=(3.1, 2.8, 2.7), bump=.4),
    'wood': dict(tex='dark_wooden_planks', size=2.2, tint=(1.5, 1.15, .85)), 'woodx': dict(tex='rough_wood', size=1.5, tint=(.78, .55, .38), turn=(0, 90, 90)), 'post': dict(tex='rough_wood', size=1.5, tint=(.70, .50, .36)),
    'plate': dict(tex='metal_plate', size=1.7, tint=(2.3, 1.75, 1.35), flat=((.20, .15, .10), .30)),
    'brass': dict(tex='plastered_stone_wall', size=1.1, tint=(4.7, 2.55, .62), flat=((.12, .12, .12), .45), patch=1.3, dark=(.60, .56, .62), bump=.25), 'bronze': dict(tex='plastered_stone_wall', size=1.4, tint=(2.7, 1.42, .52), flat=((.12, .12, .12), .4), patch=.9, bump=.3),
    'patina': dict(tex='plastered_stone_wall', size=1.6, tint=(1.5, 3.0, 2.5), flat=((.12, .12, .12), .4), bump=.3), 'iron': dict(tex='plastered_stone_wall', size=1.6, tint=(1.35, 1.35, 1.6), bump=.3), 'copper': dict(tex='plastered_stone_wall', size=1.2, tint=(4.2, 1.45, .62), flat=((.12, .12, .12), .5), bump=.25),
    'dial': dict(glow=((1.0, .70, .32), 1.9)), 'pane': dict(glow=((.42, .60, 1.0), 2.2)), 'flame': dict(glow=((1.0, .58, .2), 13.0)), 'black': dict(tint=(.02, .02, .025)), 'red': dict(tint=(.30, .03, .035)),
}


def lamp(m, at, s=1.0, share=2.0, mat='brass'):
    """A gas lamp: a ball of milk glass in brass claws."""
    q = lambda L: [(r * s, h * s) for r, h in L]; lathe(m, q([(0, .34), (.10, .31), (.16, .22), (.17, .14), (.13, .04), (0, 0)]), at, 'flame', 10, share); lathe(m, q([(0, .52), (.03, .46), (.05, .38), (.12, .34), (.13, .31), (.0, .30)]), at, mat, 8, share, None, False); lathe(m, q([(.0, .03), (.13, .05), (.14, .01), (.05, -.05), (.035, -.16), (0, -.16)]), at, mat, 8, share, None, False)


def rail(m, pts, mat='brass', high=.62, share=1.3):
    """A railing of turned posts under a round rail."""
    for a, b in zip(pts, pts[1:]):
        a, b = np.array(a, float), np.array(b, float); l = np.linalg.norm(b - a); n = max(1, round(l / .52))
        for k in range(n): p = a + (b - a) * k / n; lathe(m, [(.0, high), (.03, high - .02), (.022, high * .75), (.05, high * .5), (.022, high * .25), (.045, .03), (.06, 0)], p, mat, 6, share)
        tube(m, [a + (0, high, 0), b + (0, high, 0)], .045, mat, 7, share, False); tube(m, [a + (0, .12, 0), b + (0, .12, 0)], .025, mat, 5, share, False)


def start():
    m = Mesh(); h, b = START['half'], START['back']
    # stone floor laid in a fan, a brass ring in it, iron edge
    n = 9
    for i in range(n):
        for j in range(7):
            w, d = 2 * h / n, b / 7; off = (w / 2 if j % 2 else 0); x = -h + (i + .5) * w + off
            if x - w / 2 > h: continue
            lo, hi = max(-h, x - w / 2), min(h, x + w / 2)
            if hi - lo > .1: box(m, ((lo + hi) / 2, -.10 + R.uniform(-.006, .004), (j + .5) * d), (hi - lo - .02, .2, d - .02), 'ashlar', share=2.0, bevel=.02, skip=('y-',))
        if i == 0:
            for j in range(1, 7, 2): box(m, (-h + .26, -.1, (j + .5) * b / 7), (.49, .2, b / 7 - .02), 'ashlar', share=2.0, bevel=.02, skip=('y-',))
    a = np.arange(41) / 40 * math.tau
    for r, t in ((1.55, .05), (1.25, .03)): tube(m, [(math.cos(q) * r, .002, 3.3 + math.sin(q) * r) for q in a], t, 'brass', 5, 1.4, False)
    for k in range(12): q = k / 12 * math.tau; box(m, (math.cos(q) * 1.40, .0, 3.3 + math.sin(q) * 1.40), (.06 if k % 3 else .10, .03, .22), 'brass', rot(0, math.pi / 2 - q, 0), 1.4, .008)
    box(m, (0, -.30, .02), (2 * h + .1, .5, .18), 'iron', share=1.0); box(m, (0, -.13, .0), (2 * h + .16, .1, .26), 'brass', share=1.4, bevel=.03)
    box(m, (0, -1.1, b / 2), (2 * h - .2, 1.7, b - .3), 'stone', share=.4, skip=('y+',))
    for x in (-3.4, 0, 3.4): tube(m, [(x, -1.6, .5), (x, -3.2, 1.8), (x * 1.0, -5.6, 5.6)], [.26, .26, .34], 'iron', 6, .5, True, False)
    rail(m, [(-h + .14, 0, .75), (-h + .14, 0, b - .16)]); rail(m, [(h - .14, 0, .75), (h - .14, 0, b - .16)]); rail(m, [(-h + .14, 0, b - .16), (h - .14, 0, b - .16)])
    for s in (-1, 1):
        box(m, (s * (h - .16), .55, .42), (.46, 1.1, .46), 'stone', share=1.3, bevel=.05); box(m, (s * (h - .16), 1.14, .42), (.58, .12, .58), 'ashlar', share=1.5, bevel=.03); tube(m, [(s * (h - .16), 1.15, .42), (s * (h - .16), 2.25, .42)], [.075, .05], 'brass', 8, 1.3); lamp(m, (s * (h - .16), 2.36, .42), 1.5)
        gear(m, (s * (h - .16), .62, .67), .30, 10, .10, 'brass', tilt=rot(math.pi / 2, 0, 0), share=1.5)
    # tools and a spare wheel by the back rail
    gear(m, (-3.0, .74, 6.3), .78, 14, .14, 'copper', tilt=rot(1.25, .15, 0), share=1.3, spokes=5); gear(m, (-1.75, .42, 6.25), .42, 11, .12, 'bronze', tilt=rot(1.2, -.3, 0), share=1.3); box(m, (3.1, .32, 6.2), (1.15, .62, .6), 'wood', rot(0, -.1, 0), 1.3); box(m, (3.1, .66, 6.2), (1.22, .07, .66), 'post', rot(0, -.1, 0), 1.3); gear(m, (2.9, .80, 6.2), .24, 9, .09, 'brass', tilt=rot(.1, 0, .1), share=1.6); lathe(m, [(0, .5), (.05, .48), (.05, .30), (.14, .24), (.15, 0), (0, 0)], (3.45, .69, 6.15), 'copper', 9, 1.6)
    return m


def belfry():
    """Platform of the bell, its front edge at z = 0."""
    m = Mesh(); h, d, c = NEST['half'], NEST['deep'], NEST['corner']; inside = lambda x, z: in_round(x, z, h - .28, d - .28, c - .2)
    planks(m, -h, h, -d, -.28, 0, 'wood', wide=.42, thick=.12, along='z', share=2.0, inside=lambda x, z: inside(x, z + .0), lengths=(2.0, 3.6))
    ring = nest_ring(48); n = len(ring)
    def strip(g0, y0, g1, y1, mat, share): a, b = (np.array([(x + dx * g, y, z + dz * g) for (x, z), (dx, dz) in ring]) for g, y in ((g0, y0), (g1, y1))); m.add(np.concatenate([a, b]), [t for k in range(n) for t in ((k, n + k, (k + 1) % n), ((k + 1) % n, n + k, n + (k + 1) % n))], mat, share)
    strip(-.34, -.012, -.30, .015, 'brass', 1.6); strip(-.30, .015, .02, .015, 'plate', 1.8); strip(.02, .015, .06, -.03, 'brass', 1.5); strip(.06, -.03, .06, -.42, 'bronze', 1.0); strip(.06, -.42, -.3, -.5, 'bronze', .6); strip(-.3, -.5, -1.6, -1.5, 'iron', .3)
    m.add(np.array([(x - dx * 1.6, -1.5, z - dz * 1.6) for (x, z), (dx, dz) in ring] + [(0, -1.5, -d / 2)]), [(k, n, (k + 1) % n) for k in range(n)], 'iron', .2)
    for k in range(0, n, 2): (x, z), (dx, dz) = ring[k]; lathe(m, [(0, .03), (.05, .02), (.06, 0)], (x - dx * .14, .015, z - dz * .14), 'brass', 7, 1.6)
    back = [(x + dx * -.06, 0, z + dz * -.06) for (x, z), (dx, dz) in ring if z < -2.4]
    k0 = [i for i, ((x, z), _) in enumerate(ring) if z < -2.4]; pts = [(ring[i][0][0] - ring[i][1][0] * .1, .015, ring[i][0][1] - ring[i][1][1] * .1) for i in k0]; rail(m, pts[::3] if (len(pts) - 1) % 3 == 0 else pts[::3] + [pts[-1]], high=.72)
    for s in (-1, 1): tube(m, [(s * 3.0, -1.5, -7), (s * 2.6, -3.4, -5.0), (s * 1.6, -6, -3.0)], [.2, .2, .26], 'iron', 6, .4, True, False)
    for s in (-1, 1): tube(m, [(s * (h - .5), .0, -7.3), (s * (h - .5), 1.9, -7.3)], [.10, .06], 'brass', 8, 1.3); lamp(m, (s * (h - .5), 2.04, -7.3), 1.6)
    # frame and bell
    z = -NEST['mid']; lathe(m, [(0, .10), (1.10, .10), (1.16, .05), (1.16, 0)], (0, 0, z), 'ashlar', 28, 1.4, None, False)
    for s in (-1, 1): box(m, (s * 1.02, 1.55, z), (.20, 3.1, .34), 'post', share=1.4, bevel=.04); box(m, (s * .96, 2.55, z), (.13, 1.0, .18), 'post', rot(0, 0, s * .62), 1.3); box(m, (s * 1.02, .28, z), (.28, .34, .46), 'iron', share=1.5); tube(m, [(s * 1.02, 2.8, z + .19), (s * 1.02, 2.8, z + .25)], .07, 'brass', 8, 1.5)
    box(m, (0, 3.12, z), (2.7, .30, .40), 'woodx', share=1.4, bevel=.05); lathe(m, [(0, .62), (.05, .58), (.10, .42), (.05, .30), (.16, .22), (.20, .0)], (0, 3.26, z), 'brass', 10, 1.5)
    tube(m, [(.9, 3.0, z + .28), (.93, 2.1, z + .42), (.9, 1.35, z + .46)], .03, 'red', 6, 1.4); lathe(m, [(0, .1), (.05, .06), (.055, -.1), (.09, -.16), (0, -.17)], (.9, 1.32, z + .46), 'red', 8, 1.6)
    return m


def bell_():
    """The bell alone, its axle at 0, so that it can swing."""
    m = Mesh(); z = -NEST['mid']
    bell = [(0, 1.72), (.10, 1.72), (.16, 1.62), (.34, 1.56), (.42, 1.44), (.45, 1.22), (.48, .98), (.545, .72), (.66, .50), (.80, .38), (.84, .36), (.84, .32), (.76, .31), (.64, .42), (.5, .68), (.0, 1.3)]
    lathe(m, bell, (0, .62, z), 'bronze', 30, 2.4)
    for y, r in ((1.98, .44), (1.68, .475), (1.24, .60), (1.10, .70)): lathe(m, [(r + .0, .025), (r + .028, .015), (r + .028, -.015), (r + .0, -.025)], (0, y, z), 'brass', 30, 1.8)
    for k in range(10): q = k / 10 * math.tau; box(m, (math.sin(q) * .505, 1.47, z + math.cos(q) * .505), (.12, .17, .03), 'brass', rot(0, q, 0), 1.8, .01)
    lathe(m, [(0, .34), (.03, .3), (.05, .1), (.14, -.02), (.16, -.14), (.08, -.24), (0, -.25)], (0, .98, z), 'iron', 10, 1.6); tube(m, [(0, 2.3, z), (0, 2.75, z), (.0, 3.0, z)], .10, 'iron', 7, 1.2)
    return m.map(lambda v: v - np.array((0, AXLE, z)))


def landing():
    """A row that stands still: stone and brass, straight, hung at the wall. Its middle at 0."""
    m = Mesh(); w, d = 2 * (TILE['step'] + TILE['w'] / 2), TILE['d']
    for i in range(7): x = -w / 2 + (i + .5) * w / 7; box(m, (x, -.09, 0), (w / 7 - .02, .18, d - .18), 'ashlar', share=1.6, bevel=.025, skip=('y-',))
    for s in (-1, 1): box(m, (0, -.11, s * (d / 2 - .04)), (w, .26, .11), 'brass', share=1.6, bevel=.03)
    for s in (-1, 1): box(m, (s * (w / 2 + .03), -.11, 0), (.11, .26, d + .06), 'brass', share=1.4, bevel=.03)
    box(m, (0, -.36, 0), (w - .3, .36, d - .5), 'iron', share=.5)
    lathe(m, [(0, .022), (.44, .022), (.47, .012), (.47, -.01)], (0, 0, 0), 'bronze', 24, 2.0, None, False); gear(m, (0, .04, 0), .27, 10, .04, 'brass', share=2.0)
    for s in (-1, 1): tube(m, [(s * (w / 2 - .2), 0, -d / 2 + .2), (s * (w / 2 - .2), 1.45, -d / 2 + .2)], [.06, .04], 'brass', 7, 1.5); lamp(m, (s * (w / 2 - .2), 1.56, -d / 2 + .2), 1.1)
    for z in (-.55, .55): tube(m, [(w / 2 - .4, -.5, z), (w / 2 + 1.6, -1.3, z), (WALL - ROUND + .2, -3.4, z)], [.11, .11, .15], 'iron', 6, .5, True, False); tube(m, [(w / 2 - .2, -.3, z), (WALL - ROUND + .2, -.35, z)], .09, 'iron', 6, .5, True, False)
    return m


def wheel():
    """A gear one stands on: its top at 0."""
    m = Mesh(); gear(m, (0, 0, 0), GEAR, 20, .17, 'brass', .13, share=1.3)
    for r0, r1, y, mat in ((.96, 1.02, .018, 'bronze'), (.40, .46, .018, 'bronze')): lathe(m, [(r0, .0), (r0 + .015, y), (r1 - .015, y), (r1, 0)], (0, 0, 0), mat, 24, 1.4, None, False)
    for k in range(6): a = k / 6 * math.tau; box(m, (math.cos(a) * .70, .004, math.sin(a) * .70), (.46, .024, .15), 'copper', rot(0, -a, 0), 1.5, .012, ('y-',))
    for k in range(12): a = (k + .5) / 12 * math.tau; lathe(m, [(0, .03), (.03, .022), (.042, 0)], (math.cos(a) * 1.09, 0, math.sin(a) * 1.09), 'iron', 6, 1.6)
    lathe(m, [(0, .06), (.10, .055), (.17, .03), (.27, .02), (.28, 0)], (0, 0, 0), 'copper', 14, 1.6, None, False)
    lathe(m, [(.62, -.17), (.58, -.34), (.16, -.36), (.13, -1.1), (.16, -3.2)], (0, 0, 0), 'iron', 9, .4, None, False)
    return m


def pendulum():
    """Hangs from 0 down to -14; the weight swings across the way."""
    m = Mesh(); tube(m, [(0, 0, 0), (0, -13.3, 0)], [.07, .07], 'bronze', 6, .6, True, False); tube(m, [(-.22, -1, 0), (-.2, -12.8, 0)], .035, 'brass', 5, .6); tube(m, [(.22, -1, 0), (.2, -12.8, 0)], .035, 'brass', 5, .6)
    for y in (-1, -4.9, -8.9, -12.8): box(m, (0, y, 0), (.62, .10, .12), 'brass', share=1.0)
    disc = [(0, .17), (.36, .16), (.60, .10), (.72, .0), (.60, -.10), (.36, -.16), (0, -.17)]; lathe(m, disc, (0, -14, 0), 'brass', 30, 2.0, rot(math.pi / 2, 0, 0)); lathe(m, [(.50, .05), (.52, .09), (.57, .09), (.60, .04)], (0, -14, .09), 'copper', 30, 2.0, rot(math.pi / 2, 0, 0), False); lathe(m, [(.50, .05), (.52, .09), (.57, .09), (.60, .04)], (0, -14, -.09), 'copper', 30, 2.0, rot(-math.pi / 2, 0, 0), False)
    for s in (-1, 1): gear(m, (0, -14, s * .22), .26, 9, .08, 'copper', tilt=rot(s * math.pi / 2, 0, 0), share=2.0)
    lathe(m, [(0, 0), (.09, -.02), (.05, -.22), (0, -.34)], (0, -14.7, 0), 'bronze', 8, 1.6); return m


def tower():
    """Brick round everything, four great dials, windows, rings of iron, the roof and the clockwork on the walls."""
    m = Mesh(); N = 60; ring = lambda r, y: np.array([(MID[0] + math.cos(k / N * math.tau) * r, y, math.sin(k / N * math.tau) * r) for k in range(N)])
    dials = [math.radians(q) for q in (-62, 28, 118, 208)]; wins = [math.radians(q) for q in range(-17, 343, 45)]
    off = lambda a, b: abs((a - b + math.pi) % math.tau - math.pi)
    prof = [(WALL, DEEP - 3), (WALL, -6), (WALL, -1), (WALL, 3), (WALL, 7.4), (WALL, 17.6), (WALL, 20)]; V = np.concatenate([ring(r, y) for r, y in prof])
    m.add(V, [t for i in range(len(prof) - 1) for k in range(N) for t in ((i * N + k, i * N + (k + 1) % N, (i + 1) * N + k), (i * N + (k + 1) % N, (i + 1) * N + (k + 1) % N, (i + 1) * N + k))], 'brick', 1.0)
    # bands and pillars
    for y, r, h, mat in ((-6.4, .5, .7, 'stone'), (3.1, .42, .5, 'ashlar'), (7.3, .7, .6, 'ashlar'), (17.7, .8, .8, 'ashlar')):
        A = [ring(WALL + .05, y - h / 2), ring(WALL - r * .6, y - h / 2), ring(WALL - r, y - h * .1), ring(WALL - r, y + h / 2), ring(WALL + .05, y + h / 2)]; m.add(np.concatenate(A), [t for i in range(4) for k in range(N) for t in ((i * N + k, i * N + (k + 1) % N, (i + 1) * N + k), (i * N + (k + 1) % N, (i + 1) * N + (k + 1) % N, (i + 1) * N + k))], mat, 1.0)
    at = lambda a, r, y: (MID[0] + math.cos(a) * r, y, math.sin(a) * r)
    for k in range(16):
        a = math.radians(5.5 + k * 22.5)
        if min(off(a, d) for d in dials) > .24: box(m, at(a, WALL - .28, 12.5), (.7, 10.0, 1.1), 'stone', rot(0, -a, 0), .9, .08); box(m, at(a, WALL - .36, 16.9), (1.0, .5, 1.5), 'ashlar', rot(0, -a, 0), 1.0, .06)
        box(m, at(a, WALL - .25, -1.6), (.6, 9.0, 1.3), 'stone', rot(0, -a, 0), .7, .08)
    # windows: tall, round on top, moonlight behind bars
    for a in wins:
        for y0, h in ((-1.4, 3.2),) if min(off(a, d) for d in dials) < .3 else ((-1.4, 3.2), (10.2, 4.4)):
            w = .95; pts = [(-w, 0), (w, 0)] + [(math.cos(q) * w, h + math.sin(q) * w) for q in np.linspace(0, math.pi, 9)]; side = np.array((-math.sin(a), 0, math.cos(a))); base = np.array(at(a, WALL - .10, y0)); v = [base + side * x + np.array((0, y, 0)) for x, y in pts]; m.add(v, [(0, i, i + 1) for i in range(1, len(v) - 1)], 'pane', 1.2); m.add(v, [(0, i + 1, i) for i in range(1, len(v) - 1)], 'pane', .1)
            inn = lambda x, y, r=.2: tuple(base + side * x + np.array((-math.cos(a) * r, y, -math.sin(a) * r))); frame = [inn(x * 1.14, y * 1.02 - .06, .12) for x, y in [pts[0]] + [(-w, h)] + [p for p in reversed(pts[3:-1])] + [(w, h), pts[1]]]
            tube(m, frame, .20, 'ashlar', 5, 1.0, True, False); box(m, inn(0, -.12, .2), (.6, .24, 2.6), 'ashlar', rot(0, -a, 0), 1.0, .04)
            for x in (-.48, 0, .48): tube(m, [inn(x, 0, .06), inn(x, h + math.sqrt(max(0, w * w - x * x)), .06)], .035, 'black', 4, .9, False)
            for y in np.arange(.8, h + .5, .9): tube(m, [inn(-w, y, .06), inn(w, y, .06)], .03, 'black', 4, .9, False)
    # the dials, seen from behind: glowing glass, iron numbers and hands the wrong way round
    for i, a in enumerate(dials):
        c = np.array(at(a, WALL - .55, 12.5)); side = np.array((-math.sin(a), 0, math.cos(a))); up = np.array((0, 1.0, 0)); n = np.array((-math.cos(a), 0, -math.sin(a))); P = lambda r, q, o=0.0: tuple(c + side * (math.sin(q) * r) + up * (math.cos(q) * r) + n * o); q = np.arange(37) / 36 * math.tau
        v = [P(4.3, x) for x in q[:-1]] + [tuple(c)]; f = [(k, (k + 1) % 36, 36) for k in range(36)]; k0 = np.cross(np.array(v[1]) - v[0], c - np.array(v[0])); m.add(v, f if k0 @ n > 0 else [t[::-1] for t in f], 'dial', 1.5)
        tube(m, [P(4.45, x, .12) for x in q], .30, 'brass', 6, 1.1, False); tube(m, [P(3.05, x, .06) for x in q], .07, 'black', 4, 1.0, False); tube(m, [P(4.02, x, .06) for x in q], .07, 'black', 4, 1.0, False)
        for k in range(12):
            x = k / 12 * math.tau; bars = (3, 1, 2, 3, 2, 1, 2, 3, 3, 2, 1, 2)[k]
            for j in range(bars): dx = (j - (bars - 1) / 2) * .085; tube(m, [P(3.20, x + dx, .05), P(3.88, x + dx * .84, .05)], .065, 'black', 4, 1.0)
        for x in np.arange(60) / 60 * math.tau: s0 = .035; v = [P(3.92, x - s0 / 4, .05), P(3.92, x + s0 / 4, .05), P(4.12, x + s0 / 4, .05), P(4.12, x - s0 / 4, .05)]; k1 = np.cross(np.array(v[1]) - v[0], np.array(v[2]) - v[0]); m.add(v, [(0, 1, 2), (0, 2, 3)] if k1 @ n > 0 else [(0, 2, 1), (0, 3, 2)], 'black', .7)
        for r, x, w in ((3.5, -.06 + .0 * i, .15), (2.3, -.42, .21)): v = [P(-.7, x, .16), P(.5, x - w / .9, .16), P(r, x, .16), P(.5, x + w / .9, .16)]; v2 = [tuple(np.array(z) + n * .06) for z in v]; m.add(v + v2, outward(np.array(v + v2), [(0, 1, 2), (0, 2, 3), (4, 6, 5), (4, 7, 6), (0, 4, 5), (0, 5, 1), (1, 5, 6), (1, 6, 2), (2, 6, 7), (2, 7, 3), (3, 7, 4), (3, 4, 0)]), 'black', 1.0)
        gear(m, tuple(c + n * .9), 1.0, 18, .22, 'bronze', tilt=np.stack([side, n, np.cross(side, n)], 1), share=1.1, spokes=5); gear(m, P(1.55, 2.2, 1.0), .62, 12, .2, 'brass', tilt=np.stack([side, n, np.cross(side, n)], 1), share=1.1, spokes=4); tube(m, [tuple(c + n * .1), tuple(c + n * 1.5)], .13, 'iron', 7, .8)
    # clockwork on the wall between the dials
    for a, y, r, t, mat in ((-.45, 4.8, 2.0, 24, 'bronze'), (-.57, 2.0, 1.1, 15, 'brass'), (1.25, 1.2, 2.3, 26, 'copper'), (1.40, 4.9, 1.3, 16, 'brass'), (2.9, 2.1, 1.9, 22, 'bronze'), (3.05, 5.0, 1.0, 13, 'copper'), (4.4, .6, 2.2, 25, 'brass'), (4.55, 4.0, 1.3, 16, 'bronze'), (.55, -4.3, 2.4, 26, 'bronze'), (2.2, -4.0, 2.0, 22, 'brass'), (-1.9, -3.8, 2.4, 26, 'copper'), (-1.0, -5.2, 1.9, 22, 'bronze')):
        n = np.array((-math.cos(a), 0, -math.sin(a))); side = np.array((-math.sin(a), 0, math.cos(a))); gear(m, at(a, WALL - .75, y), r, t, .26, mat, tilt=np.stack([side, n, np.cross(side, n)], 1), share=.9, spokes=6); tube(m, [at(a, WALL, y), at(a, WALL - 1.1, y)], .2, 'iron', 7, .7)
    # roof: beams that meet over the middle
    for k in range(8): a = k / 8 * math.pi; box(m, (MID[0], 19.2 + .05 * k, 0), (2 * WALL, .55, .5), 'wood', rot(0, a, 0), .6, .06)
    for k in range(16): a = k / 16 * math.tau; p, q = np.array(at(a, WALL - .4, 18)), np.array((MID[0], 27, 0)); tube(m, [p, (p + q) / 2, q], [.28, .24, .2], 'wood', 5, .5, False, False)
    top = np.concatenate([ring(WALL + .2, 19.6), ring(.3, 28)]); m.add(top, [t for k in range(N) for t in ((k, (k + 1) % N, N + k), ((k + 1) % N, N + (k + 1) % N, N + k))], 'wood', .25)
    # the floor far below: dark clockwork
    for x, z, r, t, y, mat in ((-13, 0, 6.5, 44, DEEP + .6, 'bronze'), (-3.2, -3, 3.6, 28, DEEP + 1.4, 'brass'), (-22, 6, 4.2, 32, DEEP + 1.2, 'copper'), (-14, 13, 3.8, 30, DEEP + 1.5, 'brass'), (-11, -13.5, 4.3, 32, DEEP + .9, 'copper'), (-24, -8, 3.4, 26, DEEP + 1.6, 'brass'), (-1.5, 8, 3.9, 30, DEEP + .8, 'bronze')): gear(m, (x, y, z), r, t, .5, mat, share=.35, spokes=7)
    m.add(np.concatenate([ring(WALL, DEEP - 1), [[MID[0], DEEP - 1, 0]]]), [(k, N, (k + 1) % N) for k in range(N)], 'iron', .15)
    return m


# ------------------------------------------------------------------ the owl, looking towards +z, its breast at 0
def feathers(m, rows, at, mat):
    """Plates that lie over one another in rings. rows: (height, radius x, radius z, count, length, width, lean)."""
    for j, (y, rx, rz, n, l, w, lean) in enumerate(rows):
        for k in range(n):
            a = (k + .5 * (j % 2)) / n * math.tau; c, s = math.sin(a), math.cos(a); p = np.array((c * rx, y, s * rz)) + np.array(at)
            v = np.array([(-w / 2, 0, 0), (-w / 2, -l * .62, .02), (0, -l, .05), (w / 2, -l * .62, .02), (w / 2, 0, 0), (0, -l * .3, .055), (0, -l * .75, .065)]); f = [(0, 1, 5), (1, 6, 5), (1, 2, 6), (2, 3, 6), (3, 5, 6), (3, 4, 5), (4, 0, 5)]; t = rot(0, a, 0) @ rot(-lean, 0, 0); m.add(v @ t.T + p, [q[::-1] for q in f], mat if (k + j) % 5 else 'copper', 1.0)


def owl():
    m = Mesh(); lathe(m, [(0, 1.45), (.5, 1.35), (.95, .85), (1.10, .1), (1.0, -.7), (.62, -1.35), (0, -1.55)], (0, 0, 0), 'iron', 18, .5)
    feathers(m, [(1.25, .66, .60, 14, .62, .36, .55), (.92, .92, .86, 17, .66, .38, .30), (.55, 1.06, 1.00, 19, .68, .39, .14), (.15, 1.12, 1.05, 20, .68, .39, .0), (-.25, 1.09, 1.02, 19, .66, .39, -.16), (-.65, .97, .92, 17, .62, .38, -.34), (-1.0, .76, .72, 14, .58, .36, -.55)], (0, 0, 0), 'brass')
    # a window in the breast with the work behind it
    lathe(m, [(.50, .06), (.56, .11), (.64, .09), (.66, 0)], (0, -.05, 1.02), 'copper', 24, 1.6, rot(math.pi / 2, 0, 0), False); gear(m, (0, -.05, 1.10), .33, 12, .07, 'bronze', tilt=rot(math.pi / 2, 0, 0), share=1.8, spokes=5); gear(m, (.24, .16, 1.05), .17, 9, .06, 'brass', tilt=rot(math.pi / 2, 0, 0), share=1.8); gear(m, (-.22, -.28, 1.05), .18, 9, .06, 'copper', tilt=rot(math.pi / 2, 0, 0), share=1.8); lathe(m, [(0, 0), (.5, 0)], (0, -.05, 1.0), 'black', 18, .8, rot(math.pi / 2, 0, 0))
    # tail, legs, claws, the key in the back
    for k in range(7): a = (k - 3) * .17; v = np.array([(-.15, 0, 0), (-.20, -1.5, 0), (0, -1.72, 0), (.20, -1.5, 0), (.15, 0, 0), (0, -.8, .05)]); t = rot(0, 0, a) @ rot(.62, 0, 0); f = [(0, 1, 5), (1, 2, 5), (2, 3, 5), (3, 4, 5), (4, 0, 5)]; p = np.array((math.sin(a) * .3, -1.0, -.55 - .02 * abs(k - 3))); m.add(v @ t.T + p, f, 'bronze', 1.0); m.add(v @ t.T + p, [q[::-1] for q in f], 'bronze', 1.0)
    for s in (-1, 1):
        tube(m, [(s * .42, -1.2, .2), (s * .46, -1.75, .36)], [.17, .12], 'bronze', 8, 1.2)
        for q in (-.5, 0, .5, 3.1): d = np.array((math.sin(q), 0, math.cos(q))); p = np.array((s * .46, -1.75, .36)); tube(m, [p, p + d * .26 - (0, .05, 0), p + d * .42 - (0, .22, 0), p + d * .40 - (0, .42, 0)], [.09, .08, .06, .015], 'iron', 6, 1.3)
    tube(m, [(0, .2, -.95), (0, .2, -1.45)], .07, 'bronze', 7, 1.2)
    for s in (-1, 1): tube(m, [(s * .05, .2, -1.45)] + [(s * (.05 + .27 * (1 - math.cos(q))), .2 + .24 * math.sin(q), -1.45) for q in np.linspace(.4, math.tau - .4, 10)] + [(s * .05, .2, -1.45)], .05, 'bronze', 6, 1.2, False)
    return m


def owl_head():
    """Its neck at 0."""
    m = Mesh(); v, f = ico(3); v = v * np.array((1.02, .82, .84)) + np.array((0, .62, .05)); m.add(v, outward(v, f), 'iron', .6, True)
    feathers(m, [(1.42, .30, .26, 9, .46, .34, 1.1), (1.25, .68, .58, 14, .50, .36, .72), (.95, .94, .78, 17, .52, .37, .28), (.58, 1.03, .86, 18, .52, .38, -.02), (.22, .96, .80, 17, .46, .38, -.30)], (0, 0, .05), 'brass')
    for s in (-1, 1):
        t = rot(math.pi / 2 - .06, 0, 0); t = rot(0, s * .30, 0) @ t
        lathe(m, [(.28, .02), (.32, .12), (.40, .14), (.45, .06), (.58, .03), (.60, -.06)], (s * .42, .74, .80), 'copper', 26, 2.0, t, False); lathe(m, [(0, .0), (.30, .02)], (s * .42, .74, .80), 'black', 20, 1.4, t)
        for k in range(16): a = k / 16 * math.tau; p = np.array((s * .42, .74, .80)) + t @ np.array((math.cos(a) * .50, .05, math.sin(a) * .50)); lathe(m, [(0, .025), (.025, .015), (.03, 0)], p, 'brass', 5, 1.5, t, False)
        for k in range(4): q = np.array([(-.10, 0, 0), (0, .72 - .12 * k, -.06), (.10, 0, 0), (0, .2, .06)]); tt = rot(-.35, 0, -s * (.42 + .20 * k)); p = np.array((s * (.52 + .10 * k), 1.22 - .07 * k, .15)); m.add(q @ tt.T + p, [(0, 3, 1), (1, 3, 2), (0, 1, 2)], 'bronze', 1.2); m.add(q @ tt.T + p, [(0, 1, 3), (1, 2, 3)], 'bronze', .3)
    v = np.array([(-.15, .70, .98), (.15, .70, .98), (0, .84, 1.02), (0, .58, 1.34), (0, .26, 1.26), (-.10, .46, 1.0), (.10, .46, 1.0)]); m.add(v, outward(v, [(0, 3, 2), (1, 2, 3), (0, 5, 3), (1, 3, 6), (5, 4, 3), (6, 3, 4), (5, 6, 4)]), 'copper', 2.0); return m


def wing():
    """The right wing (+x), its shoulder at 0: three ranks of blades on a jointed arm."""
    m = Mesh(); joint = [np.array(p) for p in ((0, 0, 0), (1.25, .42, -.02), (2.5, .30, .06), (3.3, -.05, .04))]; tube(m, joint, [.17, .15, .11, .06], 'bronze', 8, 1.2)
    for p in joint[1:3]: gear(m, tuple(p + np.array((0, 0, .16))), .25, 10, .10, 'copper', tilt=rot(math.pi / 2, 0, 0), share=1.6)
    def along(t): i = min(2, int(t * 3)); u = t * 3 - i; return joint[i] + (joint[i + 1] - joint[i]) * u
    for n, l0, l1, w, z, mat in ((11, 1.7, 2.5, .36, -.07, 'bronze'), (11, 1.15, 1.35, .33, .0, 'brass'), (12, .6, .62, .29, .07, 'copper')):
        for k in range(n):
            t = (k + .4) / n; p = along(t) + np.array((0, .02, z)); a = -.10 + t ** 1.6 * 1.25; l = l0 + (l1 - l0) * math.sin(t * 2.4); v = np.array([(-w / 2, 0, 0), (-w * .55, -l * .7, 0), (-w * .1, -l, 0), (w * .5, -l * .78, 0), (w / 2, 0, 0), (0, -l * .15, .045), (0, -l * .8, .03)]); f = [(0, 1, 5), (1, 6, 5), (1, 2, 6), (2, 3, 6), (3, 5, 6), (3, 4, 5), (4, 0, 5)]; q = rot(0, .10 + .04 * (k % 2), a); m.add(v @ q.T + p, f, mat, 1.0); m.add(v @ q.T + p - (0, 0, .004), [g[::-1] for g in f], mat, .8)
    return m


def lights():
    light('AREA', (MID[0], 18.6, 0), (MID[0], 0, 0), 5200, (.62, .66, .86), 20)
    for i, q in enumerate((-62, 28, 118, 208)): a = math.radians(q); light('AREA', (MID[0] + math.cos(a) * (WALL - 1.9), 12.5, math.sin(a) * (WALL - 1.9)), (MID[0], 2, 0), 2100, (1, .76, .44), 6)
    for q in range(-17, 343, 45): a = math.radians(q); light('AREA', (MID[0] + math.cos(a) * (WALL - .7), .9, math.sin(a) * (WALL - .7)), (MID[0], -2, 0), 300, (.45, .62, 1), 2.4)
    for p in ((-4.44, 2.65, .42), (4.44, 2.65, .42)): light('POINT', p, (0, 0, 0), 240, (1, .62, .28), .22)
    for p in island([(4.0, 2.4, -7.3), (-4.0, 2.4, -7.3)]): light('POINT', p, (0, 0, 0), 260, (1, .62, .28), .22)
    light('POINT', tuple(island([(0, 3.9, -3.0)])[0]), (0, 0, 0), 300, (1, .80, .5), .5); light('POINT', (MID[0], DEEP + 4, 0), (0, 0, 0), 1500, (1, .42, .16), 2.0)
    for r in range(4, ROWS, 5):
        for s in (-1, 1): p = bend([(s * 3.7, RISE * (r + 1) + 1.8, -(TILE['gap'] + TILE['d'] / 2 + r * TILE['step']) - .75)])[0]; light('POINT', p, (0, 0, 0), 90, (1, .62, .28), .16)
    for k in range(7): x = AWAY + 30 * k; light('AREA', (x - 4, 15, 9), (x, 0, 0), 3000, (1.0, .92, .80), 11); light('AREA', (x + 9, 2, 7), (x, 0, 0), 900, (.55, .68, 1), 7); light('AREA', (x, -12, 4), (x, 0, 0), 500, (1, .6, .3), 9)


if __name__ == '__main__':
    put_at = lambda m, *by: m.map(lambda v: v + np.array(by, float)) and m; away = lambda k: (AWAY + 30 * k, 0, 0)
    stairs = Mesh(); g, l = wheel(), landing()
    for r in range(ROWS):
        z = -(TILE['gap'] + TILE['d'] / 2 + r * TILE['step']); a = -z / ROUND; y = RISE * (r + 1)
        if r % 5 == 4: p = bend([(0, y, z)])[0]; stairs.join(l, p, a)
        else:
            for c in (-1, 0, 1):
                if c != (r * 2) % 3 - 1: p = bend([(c * TILE['step'], y, z)])[0]; stairs.join(g, p, a)
    near = {'start': start(), 'nest': belfry().map(island), 'bell': bell_().map(lambda v: island(v + np.array((0, AXLE, -NEST['mid'])))), 'landing': put_at(landing(), *away(0)), 'tile': put_at(wheel(), *away(1)), 'pendulum': put_at(pendulum(), AWAY + 60, 13, 0)}
    guard = {'body': put_at(owl(), *away(3)), 'head': put_at(owl_head(), *away(4)), 'wing': put_at(wing(), *away(5))}
    run('clock', SURFACES, {'near': near, 'far': {'tower': tower()}, 'guard': guard, 'stand': {'stairs': stairs}}, lights, sky=(.02, .024, .04), sizes={'guard': 1024}, shaped=('guard', 'near'),
        moved={'nest': home, 'bell': lambda v: home(v) - np.array((0, AXLE, -NEST['mid'])), 'landing': away(0), 'tile': away(1), 'pendulum': (AWAY + 60, 13, 0), 'body': away(3), 'head': away(4), 'wing': away(5)})
