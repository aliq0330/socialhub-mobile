"""Kraken Koyu: a boat, the ribs of a broken ship, its stern with the chest, and the cove round it (docs/DRAGON.md; how to run: `kit.py`)."""
import math
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from kit import NEST, R, START, TILE, Mesh, box, chain, fbm, ico, in_round, lathe, light, nest_edge, nest_ring, noise3, outward, planks, rock, rot, run, tube  # noqa: E402

ROWS = 8
EDGE = nest_edge(ROWS)
SEA = -4.0
AWAY = 300.0       # what moves or stands many times is lit far from everything else

SURFACES = {
    'deck': dict(tex='weathered_brown_planks', size=2.4, tint=(.95, .80, .66), turn=(0, 0, 90)),
    'deckx': dict(tex='weathered_brown_planks', size=2.4, tint=(.95, .80, .66)),
    'old': dict(tex='rough_wood', size=1.5, tint=(.62, .50, .42)),
    'oldx': dict(tex='rough_wood', size=1.5, tint=(.62, .50, .42), turn=(0, 90, 90)),
    'hull': dict(tex='dark_wooden_planks', size=2.6, tint=(.9, .76, .66)),
    'green': dict(tex='moss_wood', size=2.2, tint=(.34, .42, .30), flat=((.20, .17, .13), .35)),
    'cliff': dict(tex='rock_face_03', size=11.0, tint=(.42, .50, .60), bump=1.0, moss=((.055, .065, .045), .14)),
    'stack': dict(tex='rock_face_03', size=5.0, tint=(.40, .47, .55), bump=1.0, moss=((.055, .065, .045), .16)),
    'sail': dict(tex='denim_fabric', size=3.0, tint=(1.0, .92, .80), flat=((.62, .56, .46), .8)),
    'rope': dict(tint=(.42, .31, .19)), 'iron': dict(tint=(.10, .10, .115)), 'brass': dict(tint=(.70, .45, .13)), 'gold': dict(tint=(.86, .50, .08)), 'ruby': dict(tint=(.75, .03, .07)), 'jade': dict(tint=(.03, .55, .34)),
    'red': dict(tint=(.42, .05, .045)), 'cream': dict(tint=(.80, .70, .52)),
    'flame': dict(glow=((1.0, .56, .18), 14.0)), 'window': dict(glow=((1.0, .50, .15), 5.0)),
    'skin': dict(tex='mossy_rock', size=1.7, tint=(.95, .42, .62), flat=((.34, .13, .22), .62), patch=.9, dark=(.45, .40, .60), light=(1.5, 1.2, 1.1), bump=.5),
    'sucker': dict(tint=(.86, .58, .56)), 'sucker2': dict(tint=(.40, .14, .20)),
}


def lantern(m, at, s=1.0, share=2.0):
    x, y, z = at; q = lambda r, h: (r * s, h * s)
    lathe(m, [q(.0, .46), q(.05, .45), q(.06, .38), q(.19, .31), q(.16, .29), q(.0, .29)], at, 'brass', 8, share, smooth=False); lathe(m, [q(.0, .29), q(.10, .28), q(.125, .16), q(.10, .04), q(.0, .03)], at, 'flame', 8, share); lathe(m, [q(.0, .04), q(.16, .04), q(.17, -.01), q(.13, -.04), q(.0, -.04)], at, 'brass', 8, share, smooth=False)
    for k in range(4): a = k / 4 * math.tau + .4; box(m, (x + math.cos(a) * .145 * s, y + .17 * s, z + math.sin(a) * .145 * s), (.018 * s, .28 * s, .018 * s), 'brass', share=share)


def barrel(m, at, s=1.0, tilt=None, share=1.1):
    lathe(m, [(0, .88 * s), (.27 * s, .88 * s), (.30 * s, .90 * s), (.345 * s, .68 * s), (.365 * s, .45 * s), (.345 * s, .22 * s), (.30 * s, .0), (0, .02)], at, 'hull', 14, share, tilt, False)
    for h, r in ((.70, .352), (.22, .352), (.84, .318), (.07, .318)): lathe(m, [(r * s, (h + .035) * s), ((r + .012) * s, (h + .03) * s), ((r + .012) * s, (h - .03) * s), (r * s, (h - .035) * s)], at, 'iron', 14, share, tilt, False)


def coins(m, at, rad, high, n, squash=1.0, stones=4):
    """A heap of gold: a soft mound under single coins."""
    a = np.arange(16) / 16 * math.tau; rings = [np.stack([at[0] + np.cos(a) * rad * q, np.full(16, at[1] + high * (1 - q * q)), at[2] + np.sin(a) * rad * q * squash], 1) for q in (1.0, .75, .45)]; f = []
    for j in range(2): f += [t for k in range(16) for t in ((j * 16 + k, j * 16 + 16 + k, j * 16 + (k + 1) % 16), (j * 16 + (k + 1) % 16, j * 16 + 16 + k, j * 16 + 16 + (k + 1) % 16))]
    m.add(np.concatenate(rings + [[[at[0], at[1] + high, at[2]]]]), f + [(32 + k, 48, 32 + (k + 1) % 16) for k in range(16)], 'gold', 1.4, True)
    for i in range(n + stones):
        q, b = math.sqrt(R.random()) * 1.04, R.random() * math.tau; p = (at[0] + math.cos(b) * rad * q, at[1] + high * (1 - min(1, q * q)) + .025, at[2] + math.sin(b) * rad * q * squash); t = rot(R.uniform(-.8, .8), R.random() * 6, R.uniform(-.8, .8))
        if i < n: lathe(m, [(0, .02), (.08, .02), (.098, .01), (.098, -.01), (0, -.02)], p, 'gold', 9, 1.4, t, False)
        else: s = R.uniform(.10, .15); lathe(m, [(0, .6 * s), (.6 * s, .6 * s), (s, .15 * s), (0, -s)], (p[0], p[1] + .05, p[2]), R.choice(('ruby', 'jade')), 8, 1.4, t, False)


def boat():
    m = Mesh(); h, b = START['half'], START['back']
    planks(m, -h, h, 0, b, 0, 'deck', wide=.46, thick=.12, along='z', share=2.6, lengths=(2.6, 4.2))
    for z in (.10, 2.3, 4.6, 6.8): box(m, (0, -.2, z), (2 * h, .2, .22), 'oldx', share=.5)
    # the hull: strakes that curve in towards the water
    prof = [(0.06, .0), (.10, -.45), (-.10, -1.5), (-.7, -2.8), (-1.5, SEA - .8)]
    for s in (-1, 1):
        for i in range(len(prof) - 1):
            (a, y0), (c, y1) = prof[i], prof[i + 1]; v = []
            for z in np.linspace(-.05, b + .1, 7): k = max(0, (z - 4.5) / 2.6); v += [(s * (h + a - k * .2 * i), y0, z), (s * (h + c - k * .25 * (i + 1)), y1, z)]
            f = [t for q in range(6) for t in ((2 * q, 2 * q + 2, 2 * q + 1), (2 * q + 1, 2 * q + 2, 2 * q + 3))]; m.add(v, f if s > 0 else [t[::-1] for t in f], 'hull', .7, False)
    for z, s in ((-.05, -1), (b + .1, 1)):
        for i in range(len(prof) - 1): (a, y0), (c, y1) = prof[i], prof[i + 1]; k = .2 * (s > 0); m.add([(-h - a + k * i, y0, z), (h + a - k * i, y0, z), (h + c - k * (i + 1), y1, z), (-h - c + k * (i + 1), y1, z)], [(0, 2, 1), (0, 3, 2)] if s > 0 else [(0, 1, 2), (0, 2, 3)], 'hull', .6)
    # gunwale on three sides, with ribs and a rail
    y = .62
    for s in (-1, 1):
        box(m, (s * (h - .05), .30, b / 2 + .35), (.12, .52, b - .7), 'hull', share=1.2); box(m, (s * (h - .08), y, b / 2 + .35), (.30, .12, b - .6), 'old', share=1.6, bevel=.04)
        for z in np.arange(.75, b, .95): box(m, (s * (h - .18), .28, z), (.15, .58, .16), 'old', share=1.2)
    box(m, (0, .30, b - .05), (2 * h, .52, .12), 'hull', share=1.2); box(m, (0, y, b - .08), (2 * h + .1, .12, .30), 'oldx', share=1.6, bevel=.04)
    for x in np.arange(-h + .9, h, 1.15): box(m, (x, .28, b - .18), (.16, .58, .15), 'old', share=1.2)
    # two posts with lanterns in front, oars, a heap of what was saved
    for s in (-1, 1):
        tube(m, [(s * (h - .1), -.5, .42), (s * (h - .1), 1.5, .42), (s * (h - .12), 2.75, .40)], [.13, .11, .08], 'old', 8, 1.4); tube(m, [(s * (h - .12), 2.62, .40), (s * (h - .5), 2.74, .30), (s * (h - .78), 2.66, .22)], [.05, .045, .035], 'iron', 5, 1.2); lantern(m, (s * (h - .78), 2.12, .22), 1.15)
        tube(m, [(s * (h - .1), .9, .42), (s * (h - .1), 1.02, .42)], .17, 'rope', 8)
        tube(m, [(s * (h - .34), .70, 2.0), (s * (h - .25), .78, 4.0), (s * (h - .30), .74, 6.3)], .045, 'old', 6, 1.0); box(m, (s * (h - .34), .69, 1.5), (.22, .04, 1.1), 'old', share=1.2)
    coins(m, (-2.9, .0, 6.15), .62, .34, 26, .6); coins(m, (3.1, .0, 6.2), .45, .22, 14, .7, 2)
    barrel(m, (-3.85, .0, 6.0)); barrel(m, (3.95, .0, 6.05), .92); barrel(m, (3.75, .0, 5.25), .86); box(m, (-1.5, .27, 6.28), (.8, .54, .6), 'hull', rot(0, .14, 0), 1.2); box(m, (-1.5, .56, 6.28), (.86, .06, .66), 'old', rot(0, .14, 0), 1.3)
    for k in range(5): a = np.arange(15) / 14 * math.tau; tube(m, [(1.4 + math.cos(q) * (.34 - .02 * k), .05 + .07 * k, 6.15 + math.sin(q) * (.34 - .02 * k)) for q in a], .038, 'rope', 5, 1.0, False)
    return m


def stern():
    """What is left of the ship: deck, chest, wheel, cabin with light in its windows. Its front edge at z = 0."""
    m = Mesh(); h, d, c = NEST['half'], NEST['deep'], NEST['corner']; inside = lambda x, z: in_round(x, z, h, d, c)
    planks(m, -h, h, -d, 0, 0, 'deck', wide=.40, thick=.12, along='z', share=2.4, inside=inside, lengths=(1.8, 3.4))
    ring = nest_ring(44); n = len(ring); mid = np.array((0, -d / 2))
    prof = [(-.05, -.12), (.10, -.35), (.02, -1.2), (-.55, -2.5), (-1.4, SEA - .8)]; rings = [np.array([(x + dx * g, y, z + dz * g) for (x, z), (dx, dz) in ring]) for g, y in prof]
    for a, b in zip(rings, rings[1:]): m.add(np.concatenate([a, b]), [t for k in range(n) for t in ((k, n + k, (k + 1) % n), ((k + 1) % n, n + k, n + (k + 1) % n))], 'hull', .5)
    m.add(np.concatenate([rings[0], [[mid[0], -.13, mid[1]]]]), [(n, (k + 1) % n, k) for k in range(n)], 'hull', .2)
    # bulwark: whole behind, broken stumps in front
    for k in range(0, n):
        (x, z), (dx, dz) = ring[k]; (x2, z2), _ = ring[(k + 1) % n]; l = math.hypot(x2 - x, z2 - z); a = math.atan2(x2 - x, z2 - z); px, pz = x + dx * .10, z + dz * .10
        if z > -1.2: continue
        back = z < -5.2; top = .85 if back else .30 + .35 * R.random()
        box(m, (px, top / 2 - .2, pz), (.13, top + .4, .13), 'old', rot(R.uniform(-.05, .05), a, R.uniform(-.05, .05)), .9)
        if back and l > .1: box(m, ((x + x2) / 2 + dx * .1, .86, (z + z2) / 2 + dz * .1), (.24, .11, l + .05), 'old', rot(0, a, 0), 1.1); box(m, ((x + x2) / 2 + dx * .1, .42, (z + z2) / 2 + dz * .1), (.07, .42, l + .02), 'hull', rot(0, a, 0), .9)
    # the chest: open, full
    z0 = -NEST['mid']
    box(m, (0, .30, z0), (1.5, .60, .95), 'hull', share=2.4, bevel=.04)
    for x in (-.68, 0, .68): box(m, (x, .31, z0), (.13, .64, 1.0), 'brass', share=2.2, bevel=.02)
    box(m, (0, .60, z0 + .475), (1.56, .10, .07), 'brass', share=2.2); box(m, (0, .36, z0 + .50), (.24, .30, .06), 'brass', share=2.4)
    lid = rot(-1.05, 0, 0); a = np.linspace(0, math.pi, 9); arc = [(math.cos(q) * .475, math.sin(q) * .36) for q in a]; v = [(x, y, zz + .475) for x in (-.75, .75) for zz, y in arc]; v = np.array(v) @ lid.T + np.array((0, .62, z0 - .47)); k9 = len(arc)
    m.add(v, [t for i in range(k9 - 1) for t in ((i, i + 1, k9 + i), (i + 1, k9 + i + 1, k9 + i))], 'hull', 2.2); m.add(v, [t[::-1] for i in range(k9 - 1) for t in ((i, i + 1, k9 + i), (i + 1, k9 + i + 1, k9 + i))], 'hull', 1.4); m.add(v, [(0, i + 1, i) for i in range(1, k9 - 1)] + [(k9, k9 + i, k9 + i + 1) for i in range(1, k9 - 1)], 'hull', 1.6); m.add(v, [(0, i, i + 1) for i in range(1, k9 - 1)] + [(k9, k9 + i + 1, k9 + i) for i in range(1, k9 - 1)], 'hull', 1.2)
    coins(m, (0, .50, z0), .68, .34, 40, .58, 7); coins(m, (.55, .0, z0 + .62), .30, .08, 14, .6, 1)
    # the cabin behind the deck
    zc = -d - 1.15; box(m, (0, 1.05, zc), (7.4, 3.0, 1.6), 'hull', share=1.0, skip=('z-', 'y-')); box(m, (0, 2.62, zc + .05), (7.9, .20, 2.0), 'oldx', share=1.0); box(m, (0, -2.2, zc), (7.0, 3.8, 1.6), 'hull', share=.35, skip=('z-', 'y-', 'y+'))
    for x in (-3.72, -1.9, 1.9, 3.72): box(m, (x, 1.05, zc + .82), (.24, 3.05, .14), 'old', share=1.2)
    box(m, (0, .98, zc + .82), (1.35, 2.15, .10), 'old', share=1.5); box(m, (0, 2.12, zc + .86), (1.6, .18, .16), 'oldx', share=1.3); lathe(m, [(0, .02), (.06, .015), (.07, 0), (0, -.02)], (.48, 1.0, zc + .90), 'brass', 8, 1.5, rot(1.57, 0, 0))
    for x in (-2.8, 2.8):
        box(m, (x, 1.25, zc + .79), (1.05, 1.05, .08), 'window', share=1.2)
        for q in (-.55, 0, .55): box(m, (x + q, 1.25, zc + .85), (.08, 1.18, .07), 'old', share=1.4); box(m, (x, 1.25 + q, zc + .85), (1.18, .08, .07), 'oldx', share=1.4)
    for x in np.arange(-3.7, 3.8, .62): lathe(m, [(.0, .80), (.05, .78), (.045, .6), (.085, .35), (.045, .1), (.06, 0)], (x, 2.72, zc + .95), 'old', 7, 1.1)
    box(m, (0, 3.56, zc + .95), (7.9, .12, .22), 'oldx', share=1.3)
    for s in (-1, 1): tube(m, [(s * 3.9, 2.6, zc + .9), (s * 4.0, 4.2, zc + 1.0), (s * 4.05, 4.5, zc + 1.0)], .06, 'iron', 6, 1.0); lantern(m, (s * 4.05, 4.45, zc + 1.0), 1.7, 1.8)
    # wheel, mast stump, loose things
    wx, wz = -2.75, -6.9; lathe(m, [(0, 1.0), (.10, 1.0), (.09, .5), (.20, .05), (.22, 0)], (wx, 0, wz), 'old', 8, 1.2); t = np.arange(21) / 20 * math.tau; tube(m, [(wx + math.cos(q) * .52, 1.15 + math.sin(q) * .52, wz + .16) for q in t], .045, 'old', 6, 1.4, False)
    for k in range(8): q = k / 8 * math.tau; tube(m, [(wx, 1.15, wz + .16), (wx + math.cos(q) * .52, 1.15 + math.sin(q) * .52, wz + .16), (wx + math.cos(q) * .74, 1.15 + math.sin(q) * .74, wz + .16)], [.03, .03, .04], 'old', 5, 1.3)
    lathe(m, [(.0, .09), (.12, .07), (.13, -.02)], (wx, 1.15, wz + .16), 'brass', 10, 1.4, rot(1.57, 0, 0))
    tube(m, [(2.9, -1, -7.2), (2.9, 1.4, -7.2), (3.0, 3.0, -7.25), (3.05, 3.6, -7.2)], [.36, .33, .30, .22], 'old', 12, 1.0)
    for k in range(7): q = k * .9; lathe(m, [(0, R.uniform(.3, .75)), (.05, .1), (.09, 0)], (3.03 + math.cos(q) * .16, 3.5, -7.2 + math.sin(q) * .16), 'old', 5, 1.0, rot(R.uniform(-.3, .3), 0, R.uniform(-.3, .3)), False)
    for y in (.5, .62, .74): tube(m, [(2.9 + math.cos(q) * .38, y, -7.2 + math.sin(q) * .38) for q in np.arange(13) / 12 * math.tau], .05, 'rope', 5, 1.0, False)
    barrel(m, (-3.9, 0, -5.0), .9); barrel(m, (3.95, .33, -4.2), .9, rot(1.5, 0, .3)); coins(m, (-3.3, 0, -3.0), .42, .16, 14, .7, 1)
    return m


def rib():
    """One pair of the ship's ribs with what carries the planks; stands once a row, z = 0."""
    m = Mesh()
    for s in (-1, 1):
        pts = [(s * 1.2, SEA - .9, 0), (s * 3.6, SEA + .25, 0), (s * 5.3, -2.0, 0), (s * 6.0, .3, 0), (s * 6.05, 2.3, 0), (s * 5.55, 4.1, 0)]
        for i in range(len(pts) - 1):
            a, b = np.array(pts[i]), np.array(pts[i + 1]); c = (a + b) / 2; l = np.linalg.norm(b - a); an = math.atan2(-(b[0] - a[0]), b[1] - a[1]); w = .46 - .045 * i; box(m, c, (w, l + .14, .36), 'green' if i < 2 else 'old', rot(0, 0, an), .8 + .15 * i, .05)
        for k in range(3): lathe(m, [(0, R.uniform(.25, .7)), (.05, .1), (.10, -.1)], (s * (5.5 + .1 * k), 4.15, -.1 + .1 * k), 'old', 5, 1.2, rot(0, 0, s * .25 + R.uniform(-.2, .2)), False)
        # stringers that run on to the next rib
        box(m, (s * 5.72, -.55, -1.4), (.13, .36, 2.86), 'hull', rot(0, 0, s * -.32), .9); box(m, (s * 6.15, 1.15, -1.4), (.12, .30, 2.86), 'hull', share=.9)
        tube(m, [(s * 5.3, -.55, .0), (s * 3.7, -.62, .0)], .13, 'old', 6, .9)
    box(m, (0, -.52, 0), (11.2, .26, .30), 'oldx', share=.9, bevel=.04)
    for x in (-3.66, -1.94, -.86, .86, 1.94, 3.66): box(m, (x, -.33, -1.4), (.13, .16, 2.84), 'old', share=.6)
    return m


def plank():
    """One raft of boards, seen from above all the time."""
    m = Mesh(); w, d = TILE['w'], TILE['d']; x = -w / 2; i = 0
    while x < w / 2 - .05:
        q = min((.40, .34, .45, .36, .42, .3)[i % 6], w / 2 - x); over = (0.0, .05, -.03, .04, .0, -.04)[i % 6]; box(m, (x + q / 2, -.07 - (.0, .012, .004, .014, .002, .01)[i % 6], over / 2), (q - .025, .14, d - .02 + over), 'deck', rot(0, (.0, .01, -.012, .006, -.01, .0)[i % 6], 0), 1, .025); x += q; i += 1
    for z in (-.58, .58): box(m, (0, -.20, z), (w - .1, .12, .20), 'oldx', share=.5)
    for z in (-.58, .58):
        for q in (-.9, -.52, -.12, .3, .68, .96): lathe(m, [(0, .016), (.03, .01), (.036, -.004)], (q, 0, z), 'iron', 6, 1.5)
    tube(m, [(-.98, .03, -.62), (-.90, .05, -.2), (-1.0, .03, .2), (-.94, .05, .62)], .03, 'rope', 5, 1.0)
    return m


def cove():
    m = Mesh(); cz = -24
    # cliffs in a horseshoe, open to the moon
    for k in range(30):
        a = math.radians(-168 + 336 * k / 29); gap = abs(a) < .52
        if gap: continue
        far = 1 + .12 * math.sin(k * 2.3); x, z = math.sin(a) * 36 * far, cz - math.cos(a) * 46 * far; high = 12 + 5 * math.sin(k * 1.7) + 5 * abs(math.sin(a)); rock(m, (x, high * .38 + SEA, z), (9.5, high, 9.5), 'cliff', 3, .55, k, .55, None, True, 2.4)
    for x, z, s, h, q in ((-13.5, -3, 2.6, 3.4, 51), (14.5, -10, 3.2, 5.2, 52), (-15.5, -26, 3.4, 6.5, 53), (13.6, -31, 2.4, 3.2, 54), (-9.5, -45, 2.8, 4.0, 55), (16, 4, 3.0, 4.0, 56), (-18, 9, 3.4, 5.6, 57), (9.8, 2.5, 1.2, 1.1, 58), (-9.6, -13, 1.1, .9, 59), (10.4, -21, 1.3, 1.2, 60)): rock(m, (x, SEA + h * .25, z), (s, h, s), 'stack', 3, .5, q, 1.4, None, True)
    # the bow of the ship stands out of the sea on the left
    b = Mesh(); n = 9
    for s in (-1, 1):
        v = []
        for i in range(n):
            t = i / (n - 1); z = t * 11
            for j in range(6): y = j / 5 * 6.2; half = 3.0 * (1 - t ** 2.2) * (.30 + .70 * (y / 6.2) ** .6) + .06; v.append((s * half, y + t * 1.6, z + y * .22 * t))
        f = [t_ for i in range(n - 1) for j in range(5) if not (i < 2 and j < 3 and (i + j) % 2) for t_ in ((i * 6 + j, (i + 1) * 6 + j, i * 6 + j + 1), ((i + 1) * 6 + j, (i + 1) * 6 + j + 1, i * 6 + j + 1))]; b.add(v, f if s < 0 else [t_[::-1] for t_ in f], 'hull', 1.0); b.add(v, f[::-1] if s > 0 else [t_[::-1] for t_ in f], 'hull', .5)
        tube(b, [(s * 3.05, 6.3, 0), (s * 2.9, 6.9, 4), (s * 1.9, 7.5, 8), (s * .1, 8.1, 12.4)], .2, 'old', 6, 1.0)
    for i in range(7): t = i / 7; half = 2.9 * (1 - t ** 2.2); box(b, (0, 6.0 + t * 1.6, t * 11 + .2), (half * 2, .16, .5), 'deckx', share=.9)
    tube(b, [(0, 7.9, 11.5), (0, 9.6, 16), (0, 10.9, 19.5)], [.28, .2, .1], 'old', 8, .9); tube(b, [(0, 3.5, 2.5), (0, 9, 2.0), (0, 14.5, 1.4)], [.34, .28, .18], 'old', 10, .9); tube(b, [(-3.6, 11, 1.7), (0, 11.1, 1.6), (3.9, 10.7, 1.8)], [.1, .14, .09], 'old', 7, .9)
    sail(b, [(-3.4, 10.9, 1.75), (3.6, 10.6, 1.85)], 6.0, 5)
    for s in (-1, 1): chain(b, (0, 14.0, 1.5), (s * 2.9, 6.6, 3.5), .2, 'rope', .035, .5, .5)
    m.join(b.map(lambda v: v @ rot(-.42, 0, .16).T), (-11.6, SEA - 2.2, -19), .5)
    # a mast that fallen leans on the cliff on the right, with its yard and a torn sail
    t = Mesh(); tube(t, [(0, -2, 0), (0, 8, .2), (0, 17, .6)], [.42, .36, .2], 'old', 10, .9); tube(t, [(-4.6, 10.4, .5), (0, 10.5, .2), (4.8, 10.2, .5)], [.12, .18, .1], 'old', 8, .9); sail(t, [(-4.2, 10.2, .55), (4.4, 10.0, .55)], 7.0, 9); lathe(t, [(.75, .9), (.8, .85), (.62, .0), (.4, -.1)], (0, 14.0, .4), 'hull', 12, 1.0, None, False)
    m.join(t.map(lambda v: v @ rot(.16, 0, -.36).T), (9.6, SEA - 1.0, -14.5), -.35)
    return m


def sail(m, yard, deep, seed):
    (x0, y0, z0), (x1, y1, z1) = yard; n, k = 14, 9; v = []
    for j in range(k + 1):
        for i in range(n + 1): u, w = i / n, j / k; v.append((x0 + (x1 - x0) * u * (1 - .06 * w) + .2 * math.sin(w * 5 + seed), y0 + (y1 - y0) * u - w * deep, z0 + (z1 - z0) * u + math.sin(u * math.pi) * math.sin(w * 2.6) * 1.1 + .12 * math.sin(u * 17 + seed)))
    hole = lambda i, j: noise3(np.array([[i * .42 + seed, j * .5, 3.3]]))[0] + .5 * (j / k) ** 2 > .80; f = [t for j in range(k) for i in range(n) if not hole(i, j) for t in ((j * (n + 1) + i, (j + 1) * (n + 1) + i, j * (n + 1) + i + 1), (j * (n + 1) + i + 1, (j + 1) * (n + 1) + i, (j + 1) * (n + 1) + i + 1))]
    m.add(v, f, 'sail', .8, True); m.add([(x, y, z - .03) for x, y, z in v], [q[::-1] for q in f], 'sail', .8, True)


def head():
    """The kraken from the front (+z): mantle, brows, the roots of its arms. Eyes are drawn by the app."""
    m = Mesh(); v, f = ico(5); v = v.copy(); n = v.copy(); r = np.ones(len(v))

    def bump(at, size, much): a = np.array(at, float); a /= np.linalg.norm(a); return much * np.exp(-((n - a) ** 2).sum(1) / (2 * size * size))
    for s in (-1, 1): r += bump((s * .58, .40, .70), .15, .30) + bump((s * .26, .30, .9), .12, .12) + bump((s * .46, .10, .86), .13, -.22) + bump((s * .8, -.25, .5), .25, .10)
    for k in range(26): q = R.random() * math.tau; h = R.uniform(.25, .95); r += bump((math.cos(q) * math.sqrt(1 - h * h), h, math.sin(q) * math.sqrt(1 - h * h)), R.uniform(.05, .09), R.uniform(.04, .10))
    r += bump((0, .1, 1), .2, -.05) + bump((0, 1, -.35), .5, .20) + (fbm(n * 2.6, 4) - .47) * .16 + (fbm(n * 9, 2) - .37) * .05
    r += .03 * np.sin(np.arctan2(n[:, 0], n[:, 2]) * 11) * np.clip(.2 - n[:, 1], 0, 1); v = n * r[:, None] * np.array((2.5, 3.3, 2.7)); m.add(v, outward(v, f), 'skin', 1.0, True)
    for s in (-1, 1):
        for x, y, z, l in ((.9, -2.2, 2.1, 1), (2.1, -1.9, 1.3, 1.2)): tube(m, [(s * x, y, z), (s * x * 1.35, y - .5, z + 1.0), (s * x * 1.7, y - 1.5, z + 1.7), (s * x * 1.9, y - 3.0, z + 1.9)], [1.0, .85, .7, .55], 'skin', 12, .8)
    return m


def arm():
    """A straight arm along +y, one metre = one metre, suckers towards +z; the app bends it."""
    m = Mesh(); L, n, k = 13.0, 52, 14; rad = lambda t: .62 * (1 - t) ** .85 + .055; v = []
    for i in range(n + 1):
        t = i / n
        for j in range(k): a = j / k * math.tau; r = rad(t) * (1 + .05 * math.sin(a * 3 + t * 31)); flat = .86 if math.cos(a) > .3 else 1; v.append((math.sin(a) * r, t * L, math.cos(a) * r * flat))
    v.append((0, L + .05, 0)); m.add(v, [t for i in range(n) for j in range(k) for t in ((i * k + j, i * k + (j + 1) % k, (i + 1) * k + j), (i * k + (j + 1) % k, (i + 1) * k + (j + 1) % k, (i + 1) * k + j))] + [(n * k + j, n * k + (j + 1) % k, (n + 1) * k) for j in range(k)], 'skin', 1, True)
    y = 1.6; i = 0
    while y < L - .9:
        r = rad(y / L); s = r * .36
        for side in (-1, 1): a = side * .48; lathe(m, [(0, -.06 * s), (s * .50, .0), (s * .98, .20 * s), (s * .98, -.35 * s)], (math.sin(a) * r * .99, y + (s * .5 if side > 0 else 0), math.cos(a) * r * .87), 'sucker', 7, 1.5, rot(0, a, 0) @ rot(math.pi / 2, 0, 0))
        y += s * 2.25; i += 1
    return m


def lights():
    light('SUN', (-7, 17, -26), (0, 0, -8), 7.0, (.50, .70, 1.0), .05)                       # the moon stands behind the ship
    light('SUN', (9, 16, 18), (0, 0, -10), 3.6, (.50, .62, .92), .4)                         # and the clouds give some of it back
    for at in ((-3.82, 2.35, .3), (3.82, 2.35, .3)): light('POINT', at, (0, 0, 0), 330, (1, .60, .25), .12)
    for x in (-4.05, 4.05): light('POINT', (x, 4.75, EDGE - NEST['deep'] - .1), (0, 0, 0), 520, (1, .58, .24), .15)
    for x in (-2.8, 2.8): light('AREA', (x, 1.3, EDGE - NEST['deep'] - .2), (x, 0, EDGE - 3), 120, (1, .55, .2), .9)
    light('POINT', (0, 1.6, EDGE - NEST['mid']), (0, 0, 0), 160, (1, .74, .30), .4)
    # soft even light for what is lit by itself
    for x in (AWAY, AWAY + 30, AWAY + 60, AWAY + 90): light('AREA', (x - 3, 16, 8), (x, 2, 0), 3600, (.80, .86, 1.0), 12); light('AREA', (x + 9, 3, 6), (x, 2, 0), 700, (1, .78, .55), 6)


if __name__ == '__main__':
    put_at = lambda m, *by: m.map(lambda v: v + np.array(by, float)) and m
    ribs = Mesh()
    for r in range(ROWS + 1): ribs.join(rib(), (0, 0, -(TILE['gap'] + TILE['d'] / 2 + (r - .5) * TILE['step'])))
    groups = {
        'near': {'start': boat(), 'nest': put_at(stern(), 0, 0, EDGE), 'rib': put_at(rib(), AWAY, 0, 0), 'tile': put_at(plank(), AWAY + 30, 0, 0)},
        'far': {'cove': cove()},
        'guard': {'head': put_at(head(), AWAY + 60, 0, 0), 'arm': put_at(arm(), AWAY + 90, 0, 0)},
        'stand': {'ribs': ribs},
    }
    run('kraken', SURFACES, groups, lights, sky=(.055, .075, .115), sizes={'guard': 1024}, shaped=('guard', 'near'), moved={'nest': (0, 0, EDGE), 'rib': (AWAY, 0, 0), 'tile': (AWAY + 30, 0, 0), 'head': (AWAY + 60, 0, 0), 'arm': (AWAY + 90, 0, 0)})
