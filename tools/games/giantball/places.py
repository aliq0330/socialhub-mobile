"""
Three of the four places of Dev Top, built and lit in Blender (docs/GIANTBALL.md): the winter square, the harbour, the moon base. Shapes, surfaces and the way both become
one picture are those of Efsane Geçitler and Kafa Topu (`tools/games/dragon/worlds/kit.py`, `tools/games/headball/pitches.py`).

    python3 tools/games/giantball/places.py <work folder> <winter|harbor|moon> <ground|walls> [samples]     -> assets/games/giantball<name>/<ground|walls>.{glb,jpg}
    python3 tools/games/giantball/places.py <work folder> <winter|harbor|moon> look [x y z tx ty tz [lens]] -> <work folder>/<name>.png

Every place is the same twice: what is built here is the half with z > 0, the game draws it a second time turned round (`view/square.ts`), so both teams see the same and the
picture is twice as fine. While the light is worked out the other half stands there too ("ghost"). Sizes are those of `engine/field.ts`: houses at x = 30, corners cut where
x + z = 90, a goal 26 wide and 15 high at z = 72, a bridge at z = 30, a cube over the middle, hooks hold up to a height of 42. Lines, boards, nets and sky are drawn by the game.
"""
import math
import random
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'headball'))
from pitches import (Mesh, awning, face, glow, lathe, pine, plain, quad, rock, rot, sur, tube, box as soft_box,  # noqa: E402
                     NAME, SURFACES, ico, light, run, snowman)

X, Z, CUT, TOP = 30.0, 72.0, 90.0, 42.0
GOAL = (13.0, 15.0, 13.0)
SIDE, EDGE, END = 60.0, math.hypot(12, 12), 36.0


def calm(name, tex, size, rgb, much=.7, **more):
    """A photographed surface with less of its stains: paint, not ruin."""
    sur(name, tex, size, rgb, **more); SURFACES[name]['flat'] = (tuple(c / t for c, t in zip(rgb, SURFACES[name]['tint'])), much)


def box(m, at, size, mat, turn=None, share=1.0, bevel=0.03, skip=()):
    """Plain edges for thin boards: each soft one would take its own corner of the picture."""
    if min(size) > .9: return soft_box(m, at, size, mat, turn, share, bevel, skip)
    h = np.array(size, float) / 2; t = np.eye(3) if turn is None else turn; V, f = [], []
    for axis in range(3):
        for s in (-1, 1):
            if 'xyz'[axis] + ('-' if s < 0 else '+') in skip: continue
            u, w = (axis + 1) % 3, (axis + 2) % 3; i = len(V)
            for p, q in ((-1, -1), (1, -1), (1, 1), (-1, 1)): c = np.zeros(3); c[axis], c[u], c[w] = s * h[axis], p * h[u], q * h[w]; V.append(c)
            f += [(i, i + 1, i + 2), (i, i + 2, i + 3)] if s > 0 else [(i, i + 2, i + 1), (i, i + 3, i + 2)]
    m.add(np.array(V) @ t.T + np.array(at, float), f, mat, share); return m


def bulb(m, at, r=.07, mat='bulb', share=1.5):
    """Eight corners are enough for a light: what one sees is its glow."""
    v = np.array(((1, 0, 0), (-1, 0, 0), (0, 1.15, 0), (0, -1.15, 0), (0, 0, 1), (0, 0, -1)), float) * r + np.array(at, float)
    m.add(v, [(0, 2, 4), (4, 2, 1), (1, 2, 5), (5, 2, 0), (4, 3, 0), (1, 3, 4), (5, 3, 1), (0, 3, 5)], mat, share)


def garland(m, a, b, sag, n, r=.07, mats=('bulb',)):
    a, b = np.array(a, float), np.array(b, float); P = [a + (b - a) * t - np.array((0, sag * 4 * t * (1 - t), 0)) for t in np.linspace(0, 1, n + 1)]; tube(m, P, .03, 'black', 3, .4, False)
    for i in range(n): bulb(m, (P[i] + P[i + 1]) / 2 - np.array((0, r * 1.3, 0)), r, mats[i % len(mats)])


def pane(m, x, y, z, w, h, glass, trim, shutter=None, cross=True):
    """A window: glass set back, a frame of four faces with a little depth, a cross, shutters."""
    t, d = .17, .13; face(m, x, y, w, h, z + .01, glass, 1.0); a, b = x - w / 2, x + w / 2; A = [(a, y), (b, y), (b, y + h), (a, y + h)]; B = [(a - t, y - t), (b + t, y - t), (b + t, y + h + t), (a - t, y + h + t)]
    for i in range(4):
        k = (i + 1) % 4; quad(m, (*B[i], z + d), (*B[k], z + d), (*A[k], z + d), (*A[i], z + d), trim, .8); quad(m, (*A[i], z + d), (*A[k], z + d), (*A[k], z), (*A[i], z), trim, .6); quad(m, (*B[i], z), (*B[k], z), (*B[k], z + d), (*B[i], z + d), trim, .5)
    if cross: face(m, x, y, .09, h, z + .05, trim, .7); face(m, x, y + h * .62, w, .08, z + .06, trim, .7)
    if shutter:
        for s in (-1, 1): c = x + s * (w * .78 + t); box(m, (c, y + h / 2, z + .05), (w * .42, h + .1, .1), shutter, None, .8, .0, ('z-',))


# Walls are built lying in front of one: x along the wall from 0, y up, z towards the square. These bring them to their place.
def right(m, part): m.join(part, (X, 0, 0), -math.pi / 2)                 # x = 30, along +z
def left(m, part): m.join(part, (-X, 0, SIDE), math.pi / 2)               # x = -30, back to z = 0
def corner_r(m, part): m.join(part, (X, 0, SIDE), -math.pi * .75)         # from (30, 60) to (18, 72)
def corner_l(m, part): m.join(part, (-18, 0, Z), math.pi * .75)           # from (-18, 72) to (-30, 60)
def end(m, part): m.join(part, (18, 0, Z), math.pi)                       # z = 72, from x = 18 to -18


def floor(mat, goal, share=1.0, goal_share=.5):
    """The ground of the half, cut along the middle line, and of the goal."""
    m = Mesh(); rows = [(0, X), (12, X), (24, X), (36, X), (48, X), (60, X), (66, 24), (Z, 18)]; n = 6; v = [(-w + 2 * w * i / n, 0, z) for z, w in rows for i in range(n + 1)]; f = []
    for r in range(len(rows) - 1):
        for i in range(n): a = r * (n + 1) + i; f += [(a, a + n + 1, a + 1), (a + 1, a + n + 1, a + n + 2)]
    m.add(v, f, mat, share); quad(m, (-GOAL[0], 0, Z), (-GOAL[0], 0, Z + GOAL[2]), (GOAL[0], 0, Z + GOAL[2]), (GOAL[0], 0, Z), goal, goal_share); return m


def goal_room(m, mat, back, share=.35):
    """The three walls and the roof of the goal; the net of the game hangs inside."""
    w, h, d = GOAL
    quad(m, (w, 0, Z), (w, 0, Z + d), (w, h, Z + d), (w, h, Z), mat, share); quad(m, (-w, 0, Z + d), (-w, 0, Z), (-w, h, Z), (-w, h, Z + d), mat, share)
    quad(m, (w, 0, Z + d), (-w, 0, Z + d), (-w, h, Z + d), (w, h, Z + d), back, share); quad(m, (-w, h, Z), (w, h, Z), (w, h, Z + d), (-w, h, Z + d), mat, share * .7)


def wall_with_goal(m, mat, top, share=.7):
    """The end of the square, built flat: 36 wide, the goal in its middle left open."""
    a, b = 18 - GOAL[0], 18 + GOAL[0]
    quad(m, (0, 0, 0), (a, 0, 0), (a, top, 0), (0, top, 0), mat, share); quad(m, (b, 0, 0), (END, 0, 0), (END, top, 0), (b, top, 0), mat, share); quad(m, (a, GOAL[1], 0), (b, GOAL[1], 0), (b, top, 0), (a, top, 0), mat, share)


def frame(m, t, d, mat, share=1.0):
    """Around the mouth of the goal (the glowing bar of the team's colour is the game's)."""
    a, b, h = 18 - GOAL[0], 18 + GOAL[0], GOAL[1]
    for x in (a - t / 2, b + t / 2): box(m, (x, h / 2, d / 2), (t, h, d), mat, None, share, .04, ('z-',))
    box(m, (18, h + t / 2, d / 2), (GOAL[0] * 2 + t * 2, t, d), mat, None, share, .04, ('z-',))


def once(build):
    """A half, and the same turned round for the light."""
    def both():
        parts, mid, lights = build(); ghost = Mesh(); ghost.join(parts['ground'], (0, 0, 0), math.pi); ghost.join(parts['walls'], (0, 0, 0), math.pi)
        groups = {'ground': {'ground': parts['ground']}, 'walls': {'walls': parts['walls'], 'middle': mid, 'thing': parts.get('thing') or Mesh()}, 'ghost': {'ghost': ghost}}
        if 'thing' not in parts: del groups['walls']['thing']
        return groups, lights
    return both


# ------------------------------------------------------------------ the winter square
def snow_cap(m, x, y, z, w, d, h=.22, seed=0, share=.5):
    """A cushion of snow on a ledge: thick in the middle of its depth, uneven along."""
    q = random.Random(seed); n = max(1, int(w / 2.0)); v = []; f = []
    for i in range(n + 1):
        t = -w / 2 + w * i / n; k = h * q.uniform(.7, 1.25) * (.55 if i in (0, n) else 1); v += [(x + t, y, z - d / 2), (x + t, y + k, z - d * .2), (x + t, y + k * .9, z + d * .25), (x + t, y - .04, z + d * .56)]
    for i in range(n):
        for j in range(3): a = i * 4 + j; f += [(a, a + 1, a + 4), (a + 1, a + 5, a + 4)]
    m.add(v, f, 'snow', share, True)


def town(length, seed, cells, top, arch=None):
    """A row of tall houses, each in its own colour, with shops below, snow on every ledge and steep roofs."""
    m = Mesh(); q = random.Random(seed); x = 0.0; n = len(cells)
    for i, (w, wall) in enumerate(cells):
        w = w * length / sum(c[0] for c in cells); c = x + w / 2; h = top + (i % 3 - 1) * 1.3; base = 6.2; storey = 4.4; floors = int((h - base - 1) / storey)
        if arch == i:  # an opening as high as three storeys: behind it stands the tree
            r = w * .36; H = 19.0; pts = [(c - r, 0)] + [(c - math.cos(a) * r, H - r + math.sin(a) * r) for a in np.linspace(0, math.pi, 13)] + [(c + r, 0)]
            for (a0, b0), (a1, b1) in zip(pts, pts[1:]):
                if a1 - a0 > 1e-3: quad(m, (a0, b0, 0), (a1, b1, 0), (a1, h, 0), (a0, h, 0), wall, .8)
                quad(m, (a0, b0, 0), (a0, b0, -2.2), (a1, b1, -2.2), (a1, b1, 0), 'stone', .6)
                mid = ((a0 + a1) / 2, (b0 + b1) / 2); L = math.hypot(a1 - a0, b1 - b0); box(m, (mid[0], mid[1], .1), (L + .12, .7, .36), 'stone', rot(0, 0, math.atan2(b1 - b0, a1 - a0)), .8, .03, ('z-',))
            quad(m, (x, 0, 0), (c - r, 0, 0), (c - r, h, 0), (x, h, 0), wall, .8); quad(m, (c + r, 0, 0), (x + w, 0, 0), (x + w, h, 0), (c + r, h, 0), wall, .8)
            for y in (21.6, 27.4):
                for a in (c - 5.4, c - 1.8, c + 1.8, c + 5.4): pane(m, a, y, 0, 1.6, 3.0, q.choice(('lit', 'lit2', 'pane')), 'trim', 'leaf' if seed % 2 else 'navy'); box(m, (a, y - .24, .2), (2.2, .18, .44), 'stone', None, .7, .02, ('z-',)); snow_cap(m, a, y - .15, .22, 2.1, .42, .16, int(a * 5 + y), .5)
            for y in (20.2, 32.6): box(m, (c, y, .16), (w, .34, .34), 'stone', None, .7, .02, ('z-',)); snow_cap(m, c, y + .17, .16, w, .4, .2, int(y) + seed)
        else:
            quad(m, (x, 0, 0), (x + w, 0, 0), (x + w, h, 0), (x, h, 0), wall, .9)
            # shops: a stone base, lit windows, a striped awning with snow on it
            k = max(1, round(w / 5.6)); s = w / k
            for j in range(k):
                a = x + s * (j + .5); face(m, a, .7, s - 1.5, 3.4, .05, 'shop' if (i + j) % 3 else 'shop2', 1.1)
                for d in np.linspace(-(s - 1.5) / 2, (s - 1.5) / 2, 4): box(m, (a + d, 2.4, .1), (.12, 3.5, .18), 'trim', None, .7, .01, ('z-',))
                box(m, (a, 2.9, .1), (s - 1.4, .12, .16), 'trim', None, .7, .01, ('z-',)); box(m, (a, .35, .16), (s - 1.1, .7, .34), 'stone', None, .8, .02, ('z-', 'y-'))
                awning(m, a, 5.1, .05, s - .9, (('red', 'white'), ('leaf', 'white'), ('navy', 'white'), ('sun', 'white'))[(i + j + seed) % 4], .95); snow_cap(m, a, 5.02, .28, s - .9, .5, .2, seed * 31 + i * 7 + j, .6)
            for a in (x + .35, x + w - .35): box(m, (a, base / 2, .12), (.62, base, .26), 'stone', None, .8, .03, ('z-', 'y-'))
            box(m, (c, base, .2), (w + .05, .36, .44), 'stone', None, .8, .03, ('z-',)); snow_cap(m, c, base + .17, .2, w, .5, .2, seed + i)
            bays = max(2, round(w / 3.1)); g = w / bays; kind = (i + seed) % 3
            for fl in range(floors):
                y = base + .95 + fl * storey
                for b in range(bays):
                    a = x + g * (b + .5); lit = q.random() < .58; pane(m, a, y, 0, 1.45, 2.55, ('pane', 'pane2')[q.random() < .3] if not lit else q.choice(('lit', 'lit', 'lit2')), 'trim', ('leaf', None, 'navy')[kind] if fl < floors - 1 and g > 2.9 else None)
                    box(m, (a, y - .12, .2), (1.95, .16, .44), 'stone', None, .7, .02, ('z-',)); snow_cap(m, a, y - .04, .22, 1.9, .42, .13, seed * 7 + fl * 13 + b + i * 97, .5)
                    if kind == 0: box(m, (a, y + 2.78, .12), (1.9, .22, .24), 'stone', None, .7, .02, ('z-',))
                if kind == 1 and fl % 2 == 0: box(m, (c, y - .62, .08), (w - .9, .14, .16), 'trim', None, .6, .02, ('z-',))
        # the eaves, a steep roof, windows in it, chimneys
        box(m, (c, h, .26), (w + .1, .5, .7), 'trim', None, .7, .04, ('z-',)); snow_cap(m, c, h + .24, .2, w, .9, .34, seed * 3 + i, .6)
        ridge = TOP + .6; quad(m, (x, h + .2, -.1), (x + w, h + .2, -.1), (x + w, ridge, -3.4), (x, ridge, -3.4), 'snow' if i % 2 else 'slate', .6)
        for j in range(max(1, round(w / 4.4))):
            a = x + (j + .5) * w / max(1, round(w / 4.4)); box(m, (a, h + 1.9, -.5), (1.7, 2.3, 1.5), wall, None, .6, .03, ('z-',)); face(m, a, h + 1.1, 1.0, 1.5, .27, 'lit' if q.random() < .6 else 'pane', .8); box(m, (a, h + 3.1, -.35), (2.1, .2, 1.9), 'trim', None, .5, .03); snow_cap(m, a, h + 3.2, -.35, 2.0, 1.8, .4, seed + j * 5 + i, .5)
        if i % 2 == 0: box(m, (x + w * .2, ridge - .6, -2.6), (1.0, 2.6, .95), 'brick', None, .5, .03); snow_cap(m, x + w * .2, ridge + .7, -2.6, 1.1, 1.1, .3, i)
        for a in (x + .1, x + w - .1): box(m, (a, (h + base) / 2, .1), (.24, h - base, .18), 'trim', None, .5, .02, ('z-',))
        x += w
    return m


@once
def winter():
    calm('snowy', 'snow_field_aerial', 7.0, (.72, .78, .92), .9, bump=1.6); calm('trod', 'snow_02', 3.2, (.60, .66, .80), .7, bump=1.2); sur('stone', 'plastered_wall_04', 2.4, (.44, .41, .40)); sur('brick', 'red_brick_03', 2.0, (.34, .13, .10)); sur('slate', 'rock_face_03', 2.6, (.09, .11, .16), bump=.5); sur('bark', 'bark_brown_02', 1.2, (.16, .09, .05)); sur('wood', 'brown_planks_03', 2.2, (.25, .13, .07))
    for n, c in (('wall1', (.62, .30, .20)), ('wall2', (.66, .52, .28)), ('wall3', (.28, .40, .46)), ('wall4', (.60, .36, .36)), ('wall5', (.36, .46, .34)), ('wall6', (.58, .54, .48))): sur(n, 'plastered_wall_04', 3.4, c, bump=.4)
    for n, c in dict(trim=(.72, .68, .62), white=(.80, .80, .82), snow=(.70, .75, .86), red=(.62, .04, .05), leaf=(.05, .22, .12), navy=(.06, .11, .30), sun=(.80, .42, .05), pane=(.05, .07, .14), pane2=(.09, .11, .20), iron=(.05, .05, .07), black=(.02, .02, .03), gold=(.80, .50, .12), pine=(.03, .13, .08), metal=(.28, .30, .36), carrot=(.85, .28, .03), dark=(.06, .04, .05)).items(): plain(n, c)
    glow('lit', (1.0, .62, .26), 2.3); glow('lit2', (1.0, .78, .46), 1.5); glow('shop', (1.0, .66, .30), 2.6); glow('shop2', (1.0, .50, .34), 2.0); glow('bulb', (1.0, .74, .36), 8.0); glow('b_red', (1.0, .10, .08), 5.0); glow('b_green', (.10, 1.0, .34), 3.6); glow('b_blue', (.16, .46, 1.0), 5.0); glow('star', (1.0, .80, .34), 9.0)
    g = floor('snowy', 'trod')
    # the tracks of the tram, trodden paths, snow piled up along the houses
    for s in (-1, 1):
        for d in (-.75, .75): box(g, (s * 17 + d, .012, 30), (.14, .024, 60), 'metal', None, .7, .0, ('y-',)); box(g, (s * 17 + d * 1.18, .006, 30), (.34, .012, 60), 'dark', None, .5, .0, ('y-',))
        quad(g, (s * 17 - 1.5, .003, 0), (s * 17 - 1.5, .003, 60), (s * 17 + 1.5, .003, 60), (s * 17 + 1.5, .003, 0), 'trod', 1.0)
    q = random.Random(4); m = Mesh()
    row = lambda *c: [(w, f'wall{k}') for w, k in c]
    right(m, town(SIDE, 1, row((12, 1), (10, 3), (13, 2), (11, 6), (14, 4)), 33)); left(m, town(SIDE, 2, row((13, 5), (12, 4), (10, 2), (13, 1), (12, 3)), 33))
    corner_r(m, town(EDGE, 3, row((17, 2),), 34.5, 0)); corner_l(m, town(EDGE, 4, row((17, 6),), 34.5, 0))
    # behind the arches: a court with a tall tree full of lights
    for s in (-1, 1):
        cx, cz = s * 30.5, 72.5; n = Mesh(); pine(n, 0, 0, 21, 5 + s, 0); m.join(n, (cx, 0, cz), 0, 1.0, .8)
        for k in range(70):
            t = k / 70; a = k * 2.4; r = 21 * .30 * (1 - t) ** .85 * .98 + .15; bulb(m, (cx + math.cos(a) * r, 21 * (.13 + t * .76), cz + math.sin(a) * r), .17, ('bulb', 'b_red', 'bulb', 'b_blue', 'bulb', 'b_green')[k % 6], .6)
        v, f = ico(1); m.add(v * .8 + np.array((cx, 21.3, cz)), f, 'star', .6)
        e, d = np.array((s * 1, 0, -1)) / math.sqrt(2), np.array((s * 1, 0, 1)) / math.sqrt(2); o = np.array((s * 24, 0, 66.0))
        p = lambda a, b, y: tuple(o + e * a + d * b + np.array((0, y, 0))); a = [p(-9, 2.2, 0), p(-9, 17, 0), p(9, 17, 0), p(9, 2.2, 0)]; a = a if s < 0 else a[::-1]; quad(m, *a, 'trod', .25)
        for (u0, w0), (u1, w1) in (((-9, 2.2), (-9, 17)), ((-9, 17), (9, 17)), ((9, 17), (9, 2.2))): c = [p(u0, w0, 0), p(u1, w1, 0), p(u1, w1, 26), p(u0, w0, 26)]; quad(m, *(c if s < 0 else c[::-1]), 'wall3', .18)
    # the town hall with the goal in it: the wall over it stays free for the board of the game
    t = Mesh(); wall_with_goal(t, 'wall6', 40.5); frame(t, 1.1, .5, 'stone'); goal_room(m, 'wood', 'dark')
    for x in (1.0, 4.0 - .2, END - 3.8, END - 1.0): box(t, (x, 20.2, .16), (.9, 40.4, .34), 'stone', None, .6, .04, ('z-', 'y-'))
    for y, h in ((17.3, .5), (38.2, .6), (40.6, .8)): box(t, (18, y, .25), (36, h, .6), 'stone', None, .6, .04, ('z-',)); snow_cap(t, 18, y + h / 2, .22, 36, .6, .3, int(y), .6)
    for s in (2.4, END - 2.4):
        for y in (2.2, 8.2, 13.4, 19.6, 25.6, 31.6): pane(t, s, y, 0, 1.3, 2.7, 'lit' if y != 13.4 else 'pane', 'trim'); snow_cap(t, s, y - .04, .2, 1.7, .42, .15, int(y), .5)
    lathe(t, [(0, .16), (2.3, .16), (2.55, .3), (2.7, .1), (2.7, 0)], (18, 42.6, 0), 'stone', 24, .8, rot(math.pi / 2, 0, 0), False); lathe(t, [(0, .2), (2.25, .2)], (18, 42.6, .04), 'lit2', 24, .9, rot(math.pi / 2, 0, 0), False)
    for a, r in ((.5, 1.3), (-1.2, 1.9)): box(t, (18 + math.sin(a) * r / 2, 42.6 + math.cos(a) * r / 2, .34), (.16, r, .08), 'black', rot(0, 0, -a), .8, .0, ('z-',))
    quad(t, (9, 40.9, -.3), (27, 40.9, -.3), (22, 50, -3), (14, 50, -3), 'snow', .4); end(m, t)
    # the bridge: a covered passage with arches below and lights
    b = Mesh(); box(b, (0, 22, 30), (60, 2, 2), 'wall6', None, .8, .03)
    for s in (-1, 1):
        for k in range(20): face_ = (-28.5 + k * 3, 21.45, 1.02); w = Mesh(); face(w, 0, 0, 1.9, 1.1, .01, 'lit' if (k * 7) % 5 else 'lit2', .9); [box(w, (d, .55, .06), (.1, 1.2, .12), 'trim', None, .6, .0, ('z-',)) for d in (-.95, 0, .95)]; b.join(w, (face_[0], face_[1], 30 + s * 1.0), 0 if s > 0 else math.pi)
        for y in (21.02, 22.95): box(b, (0, y, 30 + s * 1.08), (60, .2, .3), 'trim', None, .5, .02)
        garland(b, (-29.5, 21.0, 30 + s * 1.2), (-10, 21.0, 30 + s * 1.2), 1.3, 14, .15); garland(b, (-10, 21.0, 30 + s * 1.2), (10, 21.0, 30 + s * 1.2), 1.3, 14, .15, ('bulb', 'b_red')); garland(b, (10, 21.0, 30 + s * 1.2), (29.5, 21.0, 30 + s * 1.2), 1.3, 14, .15)
    for k in range(6): snow_cap(b, -25 + k * 10, 23.0, 30, 10, 2.3, .5, k, .6)
    m.join(b)
    # lights across the square, high over the heads
    for z0, y0, mats in ((8, 33, ('bulb',)), (19, 35, ('bulb', 'b_blue')), (43, 34, ('bulb', 'b_red')), (54, 35.5, ('bulb',))): garland(m, (-29.6, y0, z0), (0, y0 - 2.5, z0 + 1), 1.8, 17, .2, mats); garland(m, (0, y0 - 2.5, z0 + 1), (29.6, y0, z0), 1.8, 17, .2, mats)
    # stalls and firs close to the houses, low piles of snow
    for s in (-1, 1):
        for z0 in (5, 21, 37, 51): n = Mesh(); pine(n, 0, 0, 4.4, int(z0) + s, 0); m.join(n, (s * 29.3, 0, z0 + s * 2), 0, 1.0, .8); [bulb(m, (s * 29.3 + math.cos(k * 2.4) * 1.1 * (1 - k / 13), .9 + k * .28, z0 + s * 2 + math.sin(k * 2.4) * 1.1 * (1 - k / 13)), .1, ('bulb', 'b_red', 'b_blue')[k % 3], .6) for k in range(12)]
    for k in range(34):
        s = q.choice((-1, 1)); z0 = q.uniform(1, 59); rock(m, (s * 29.6, -.1, z0), (q.uniform(.5, 1.0), q.uniform(.3, .75), q.uniform(1.0, 2.2)), 'snow', 1, .2, k, .5, None, True)
    snowman(m, 27.6, 46, 1.25, 'red', 'black')
    c = Mesh(); box(c, (0, 30, 0), (8, 6, 8), 'navy', None, .8, .12); [box(c, (sx * 4.0, 30, sz * 4.0), (.5, 6.4, .5), 'gold', None, .8, .05) for sx in (-1, 1) for sz in (-1, 1)]
    for y in (26.9, 33.1):
        for k in range(4): a = k * math.pi / 2; box(c, (math.cos(a) * 4.0, y, math.sin(a) * 4.0), (.5, .5, 8.3), 'gold', rot(0, -a, 0), .7, .05)
    for k in range(4): box(c, (0, 33.5, -3 + k * 2), (8.4, .5, 2), 'snow', None, .6, .1)
    for sx in (-1, 1):
        for sz in (-1, 1): tube(c, [(sx * 3.8, 33.3, sz * 3.8), (sx * .6, 42.4, sz * .6)], .07, 'iron', 5, .5); bulb(c, (sx * 4.0, 26.3, sz * 4.0), .4, 'bulb', .8)

    # what stands about: a sledge with presents
    o = Mesh()
    for s in (-1, 1):
        tube(o, [(s * .75, .55, 1.95), (s * .75, .22, 1.75), (s * .75, .08, 1.35), (s * .75, .06, -1.6)], .06, 'gold', 6, 1.0)
        for z0 in (-1.2, 0, 1.1): tube(o, [(s * .75, .08, z0), (s * .62, .48, z0)], .05, 'wood', 5, .9)
        box(o, (s * .78, .78, -.1), (.08, .5, 3.1), 'red', None, 1.2, .0); box(o, (s * .79, 1.05, -.1), (.12, .08, 3.2), 'gold', None, 1.0, .0)
    for k in range(5): box(o, ((k - 2) * .3, .52, 0), (.27, .07, 3.3), 'wood', None, 1.2, .0)
    box(o, (0, .8, -1.65), (1.5, .6, .08), 'red', None, 1.2, .0)
    for (x0, z0, w, h, d), paper, band in (((-.32, .7, .7, .62, .8), 'leaf', 'sun'), ((.36, .75, .62, .8, .62), 'navy', 'white'), ((.05, -.35, 1.0, .7, .9), 'sun', 'red'), ((-.25, -1.15, .8, .95, .6), 'red', 'white'), ((.42, -1.15, .5, .55, .6), 'leaf', 'red')):
        box(o, (x0, .56 + h / 2, z0), (w, h, d), paper, None, 1.2, .0); box(o, (x0, .565 + h / 2, z0), (w + .02, h + .01, .12), band, None, 1.0, .0); box(o, (x0, .565 + h / 2, z0), (.12, h + .01, d + .02), band, None, 1.0, .0)
    place_ = Mesh(); place_.join(o, (8, 0, 44))

    def lights():
        light('AREA', (0, 60, 0), (0, 0, 0), 26000, (.30, .46, 1.0), 90)
        for z0 in (-54, -42, -18, -6, 6, 18, 42, 54): light('POINT', (0, 30, z0), (0, 0, 0), 1900, (1, .70, .38), 2.5)
        for s in (-1, 1):
            for z0 in (-52, -37, -22, -7, 7, 22, 37, 52): light('POINT', (s * 27.2, 4.6, z0), (0, 0, 0), 900, (1, .62, .30), .6)
            for u in (-1, 1): light('POINT', (s * 27, 11, u * 69), (0, 0, 0), 5200, (1, .66, .34), 2.0)
            light('AREA', (0, 14, s * 80), (0, 4, s * 60), 2200, (1, .72, .44), 12)
            for x in (-18, 0, 18): light('POINT', (x, 19.5, s * 30), (0, 0, 0), 1500, (1, .68, .36), 1.0)
    return dict(ground=g, walls=m, thing=place_), c, lights


# ------------------------------------------------------------------ the harbour
def container(m, x, y, z, mat, turn=0.0, doors=False, L=6.0, H=2.6, D=2.4, share=.8):
    """Six metres of ribbed steel; only the sides one can see."""
    n = Mesh(); k = 15; w = L / k; v, f = [], []
    for i in range(k * 2 + 1):
        t = -L / 2 + L * i / (k * 2); d = D / 2 - (.09 if (i // 1) % 2 else 0); v += [(t, .12, d), (t, H - .12, d)]
    for i in range(k * 2): a = i * 2; f += [(a, a + 2, a + 1), (a + 1, a + 2, a + 3)]
    n.add(v, f, mat, 1.0); quad(n, (-L / 2, H, D / 2), (L / 2, H, D / 2), (L / 2, H, -D / 2), (-L / 2, H, -D / 2), mat, .5)
    for s in (-1, 1): a = [(s * L / 2, 0, D / 2), (s * L / 2, 0, -D / 2), (s * L / 2, H, -D / 2), (s * L / 2, H, D / 2)]; quad(n, *(a if s > 0 else a[::-1]), mat, .5)
    for y0 in (.07, H - .07): box(n, (0, y0, D / 2), (L, .16, .1), 'frame', None, .6, .0, ('z-',))
    for s in (-1, 1): box(n, (s * (L / 2 - .07), H / 2, D / 2), (.16, H, .1), 'frame', None, .6, .0, ('z-',))
    if doors:
        for d in (-1.2, -.5, .5, 1.2): tube(n, [(d, .2, D / 2 + .08), (d, H - .2, D / 2 + .08)], .035, 'steel', 4, .5)
        for d in (-.85, .85): box(n, (d, 1.1, D / 2 + .1), (.5, .06, .06), 'steel', None, .6, .0)
    m.join(n, (x, y, z), turn, 1.0, share)


def stacks(length, seed, top, low=0):
    """A wall of containers, each row a little in or out."""
    m = Mesh(); q = random.Random(seed); tones = ('c_red', 'c_blue', 'c_green', 'c_sun', 'c_grey', 'c_white', 'c_rust', 'c_teal'); n = round(length / 6.1); L = length / n - .1; last = {}
    for r in range(int(math.ceil(top / 2.62))):
        for i in range(n):
            t = q.choice([c for c in tones if c != last.get(i) and c != last.get(i - 1)]); last[i] = t
            if r * 2.62 > top - 8 and q.random() < .12: continue
            container(m, (i + .5) * length / n + q.uniform(-.06, .06), r * 2.62, -1.2 - q.choice((0, 0, .18, .3)), t, 0, q.random() < .15, L, 2.55, 2.4, 1.0 if r < 6 else .6)
    return m


@once
def harbor():
    sur('conc', 'concrete_floor_01', 5.0, (.30, .30, .33), bump=.4); sur('conc2', 'concrete_floor_01', 3.0, (.22, .22, .25), bump=.5); calm('hull', 'painted_concrete', 7.0, (.10, .13, .20), bump=.2); calm('hull2', 'painted_concrete', 7.0, (.50, .09, .07), bump=.3); sur('brick', 'red_brick_03', 2.6, (.40, .17, .12)); sur('wood', 'rough_wood', 2.4, (.24, .15, .09)); sur('corr', 'corrugated_iron', 3.0, (.34, .37, .42)); calm('yellow', 'painted_concrete', 4.0, (.84, .44, .04), bump=.2)
    for n, c in (('c_red', (.56, .07, .05)), ('c_blue', (.05, .20, .48)), ('c_green', (.06, .30, .20)), ('c_sun', (.78, .40, .05)), ('c_grey', (.34, .36, .40)), ('c_white', (.66, .66, .64)), ('c_rust', (.34, .13, .07)), ('c_teal', (.05, .36, .42))): calm(n, 'painted_concrete', 3.0, c, bump=.25)
    for n, c in dict(frame=(.16, .16, .19), steel=(.52, .54, .58), white=(.80, .80, .80), iron=(.07, .07, .09), black=(.02, .02, .03), pane=(.07, .11, .16), red=(.62, .05, .04), dark=(.05, .05, .07), tyre=(.03, .03, .035), rope=(.52, .40, .24), sun=(.86, .46, .03)).items(): plain(n, c)
    glow('bulb', (1.0, .80, .52), 8.0); glow('lit', (1.0, .72, .38), 2.0); glow('lit2', (.72, .88, 1.0), 2.2); glow('red_on', (1.0, .10, .07), 7.0); glow('flood', (1.0, .90, .74), 10.0)
    g = floor('conc', 'conc2')
    # rails of the crane, joints of the slabs, stripes of warning along the quay
    for s in (-1, 1):
        for d in (-.18, .18): box(g, (s * 24 + d, .012, 30), (.09, .024, 60), 'steel', None, .7, .0, ('y-',))
        quad(g, (s * 24 - .5, .004, 0), (s * 24 - .5, .004, 60), (s * 24 + .5, .004, 60), (s * 24 + .5, .004, 0), 'dark', .6)
        for k in range(30): z0 = 1 + k * 2; v = [(s * 28.2, .006, z0 - .5), (s * 28.9, .006, z0 + .2), (s * 28.9, .006, z0 + 1.0), (s * 28.2, .006, z0 + .3)]; quad(g, *(v[::-1] if s > 0 else v), 'sun', .7)
    for k in range(1, 8): box(g, (0, .005, k * 8), (56, .01, .1), 'dark', None, .5, .0, ('y-',))
    for k in range(-3, 4): box(g, (k * 8, .005, 30), (.1, .01, 60), 'dark', None, .5, .0, ('y-',))
    m = Mesh(); q = random.Random(8)
    # on the right the ship: a dark hull with a red belly, rows of round windows, the white decks over it
    h = Mesh(); quad(h, (0, 0, 0), (60, 0, 0), (60, 5.5, 0), (0, 5.5, 0), 'hull2', 1.0); quad(h, (0, 5.5, 0), (60, 5.5, 0), (60, 21, 0), (0, 21, 0), 'hull', .9); box(h, (30, 5.5, .06), (60, .5, .14), 'white', None, .8, .0, ('z-',)); box(h, (30, 21, .2), (60, .5, .5), 'white', None, .7, .03, ('z-',))
    for k in range(11): box(h, (3 + k * 5.4, 10.5, .03), (.12, 21, .08), 'frame', None, .5, .0, ('z-',))
    for r in (11.5, 16.2):
        for k in range(18): x0 = 2.2 + k * 3.3; lathe(h, [(0, .03), (.52, .03)], (x0, r, .02), 'lit' if (k * 5 + int(r)) % 7 < 3 else 'pane', 14, 1.0, rot(math.pi / 2, 0, 0), False); lathe(h, [(.5, .1), (.72, .1), (.74, 0)], (x0, r, .02), 'steel', 14, .8, rot(math.pi / 2, 0, 0), False)
    for y, d in ((21.3, -.9), (25.6, -1.5), (29.9, -2.1), (34.2, -2.7)):
        quad(h, (0, y, d), (60, y, d), (60, y + 4.3, d), (0, y + 4.3, d), 'white', .7); box(h, (30, y + 4.25, d + .35), (60, .22, 1.0), 'c_white', None, .6, .02)
        for k in range(17): x0 = 2 + k * 3.5; face(h, x0, y + 1.2, 2.3, 1.7, d + .03, 'lit2' if (k * 3 + int(y)) % 5 < 2 else 'pane', .9); box(h, (x0, y + 1.1, d + .08), (2.6, .12, .16), 'steel', None, .5, .0, ('z-',))
        for z0 in (.5, 1.0): tube(h, [(0, y + z0 - .02, d + 1.0), (60, y + z0 - .02, d + 1.0)], .035, 'steel', 4, .4, False)
        for k in range(21): tube(h, [(k * 3, y - .1, d + 1.0), (k * 3, y + 1.0, d + 1.0)], .03, 'steel', 4, .4, False)
    box(h, (30, 40.2, -3.3), (60, 3.6, .8), 'c_red', None, .5, .03, ('z-',))
    for k in range(5): lathe(h, [(1.1, 0), (1.1, .5), (.55, .5), (.55, 0)], (6 + k * 12, 2.9, .05), 'tyre', 18, .9, rot(math.pi / 2, 0, 0), True); [tube(h, [(6 + k * 12 + d, 3.9, .2), (6 + k * 12 + d, 7.0, .1)], .05, 'rope', 4, .5) for d in (-.3, .3)]
    right(m, h)
    left(m, stacks(SIDE, 5, 41)); corner_r(m, stacks(EDGE, 6, 41)); corner_l(m, stacks(EDGE, 7, 41))
    # the end: a brick shed with the goal as its gate, a roof like a saw
    t = Mesh(); wall_with_goal(t, 'brick', 38, .8); frame(t, 1.2, .6, 'yellow'); goal_room(m, 'corr', 'dark')
    for k in range(int(36 / 1.5)): x0 = .75 + k * 1.5; box(t, (x0, 16.95, .62), (.75, 1.15, .05), 'black', rot(0, 0, .5), .6, .0, ('z-',))
    for y in (17.9, 37.6): box(t, (18, y, .2), (36, .5, .5), 'conc2', None, .6, .03, ('z-',))
    for s in (2.4, END - 2.4):
        for y in (2.6, 8.0, 20.4, 26.0, 31.6): face(t, s, y, 2.6, 3.6, .04, 'lit' if y in (8.0, 26.0) else 'pane', 1.0); [box(t, (s + d, y + 1.8, .08), (.1, 3.7, .12), 'frame', None, .6, .0, ('z-',)) for d in (-1.3, -.43, .43, 1.3)]; [box(t, (s, y + d, .08), (2.7, .1, .12), 'frame', None, .6, .0, ('z-',)) for d in (0, 1.2, 2.4, 3.6)]; box(t, (s, y - .15, .16), (3.1, .24, .36), 'conc2', None, .6, .02, ('z-',))
    for k in range(4): x0 = k * 9; t.add([(x0, 38, 0), (x0 + 9, 38, 0), (x0 + 9, 43.5, 0)], [(0, 1, 2)], 'brick', .7); quad(t, (x0, 38, 0), (x0 + 9, 43.5, 0), (x0 + 9, 43.5, -6), (x0, 38, -6), 'corr', .4)
    end(m, t)
    # the bridge: the girder of the crane, with its cab and its wheels
    b = Mesh()
    for s in (-1, 1):
        for y in (21.15, 22.85): box(b, (0, y, 30 + s * .85), (60, .3, .3), 'yellow', None, .8, .02)
        for k in range(24): x0 = -30 + k * 2.5; tube(b, [(x0, 21.2, 30 + s * .85), (x0 + 1.25, 22.8, 30 + s * .85), (x0 + 2.5, 21.2, 30 + s * .85)], .075, 'yellow', 4, .6, False)
    for y in (21.06, 22.98): box(b, (0, y, 30), (60, .08, 1.5), 'frame', None, .6, .0)
    for s in (-1, 1): [box(b, (s * 24, y, 30 + d), (1.1, 1.0, 1.1), 'yellow', None, .7, .04) for y, d in ((20.6, .0), (23.6, .0))]
    for k in range(7): x0 = -27 + k * 9; box(b, (x0, 20.8, 30), (1.0, .3, .7), 'frame', None, .6, .02); box(b, (x0, 20.6, 30), (.8, .1, .5), 'flood', None, .8, .0)
    box(b, (9, 19.8, 30), (2.6, 2.4, 2.0), 'yellow', None, .9, .06)
    for s in (-1, 1): w = Mesh(); face(w, 0, 0, 2.1, 1.3, .01, 'lit2', 1.0); b.join(w, (9, 19.6, 30 + s * 1.01), 0 if s > 0 else math.pi)
    m.join(b)
    # the legs of the crane stand against the walls; masts with floodlights; barrels and pallets at their feet
    for s in (-1, 1):
        for d in (-1, 1): box(m, (s * 29.5, 10.5, 30 + d * 3.2), (.8, 21, .8), 'yellow', rot(d * .09, 0, 0), .8, .04, ('y-',))
        for y in (5, 12): box(m, (s * 29.5, y, 30), (.5, .5, 6.6 - y * .12), 'yellow', None, .7, .03)
        for z0 in (11, 49): box(m, (s * 29.7, 15, z0), (.4, 30, .4), 'frame', None, .6, .02, ('y-',)); [box(m, (s * 29.35, 29 + k * 1.0, z0 + j * 1.1), (.3, .75, .9), 'flood', None, .8, .02) for k in (0, 1) for j in (-1, 0, 1)]
    for k in range(9): z0 = q.uniform(3, 57); lathe(m, [(0, 1.15), (.42, 1.15), (.45, 1.1), (.42, .75), (.45, .72), (.42, .4), (.45, .36), (.42, 0)], (-29.2, 0, z0), ('c_blue', 'c_red', 'c_sun')[k % 3], 12, .8, None, False)
    for s in (-1, 1): garland(m, (s * 29.4, 31, 11), (0, 28.5, 16), 1.6, 15, .16); garland(m, (0, 28.5, 47), (s * 29.4, 31, 49), 1.6, 15, .16)
    # over the middle hangs a container from four ropes
    c = Mesh(); box(c, (0, 30, 0), (8, 6, 8), 'hull', None, .8, .06)
    for sx in (-1, 1):
        for sz in (-1, 1): box(c, (sx * 3.85, 30, sz * 3.85), (.6, 6.2, .6), 'yellow', None, .8, .03); tube(c, [(sx * 3.8, 33, sz * 3.8), (sx * .8, 40, sz * .8)], .07, 'iron', 5, .5)
    for y in (27.1, 32.9):
        for k in range(4): a = k * math.pi / 2; box(c, (math.cos(a) * 3.85, y, math.sin(a) * 3.85), (.6, .6, 8.1), 'yellow', rot(0, -a, 0), .7, .03)
    box(c, (0, 40.6, 0), (3, 1.4, 3), 'yellow', None, .6, .05); tube(c, [(0, 41, 0), (0, 50, 0)], .12, 'iron', 5, .4)
    # what stands about: a pallet with crates and two barrels
    o = Mesh(); box(o, (0, .12, 0), (2.2, .24, 3.6), 'wood', None, 1.0, .0, ()); box(o, (0, .78, -.85), (1.9, 1.1, 1.6), 'wood', None, 1.3, .0); box(o, (-.1, .68, .75), (1.5, .9, 1.3), 'c_teal', None, 1.3, .0)
    for a in (-.95, 0, .95): box(o, (a, .78, -.03), (.12, 1.14, .04), 'frame', None, 1.0, .0); box(o, (0, 1.36, -.85 + a * .7), (1.94, .05, .12), 'frame', None, 1.0, .0)
    for d in (-.35, .55): lathe(o, [(0, 1.15), (.33, 1.15), (.35, 1.1), (.32, .8), (.35, .76), (.32, .45), (.35, .4), (.33, .24)], (d, 0, 1.45), 'c_red', 12, 1.3, None, False)
    place_ = Mesh(); place_.join(o, (8, 0, 44))

    def lights():
        light('AREA', (0, 70, 0), (0, 0, 0), 60000, (.86, .66, .80), 110)
        for z0 in (-49, -11, 11, 49):
            for s in (-1, 1): light('SPOT', (s * 28.6, 30, z0), (-s * 6, 0, z0 * .8), 26000, (1, .82, .58), .8).data.spot_size = 1.5
        for s in (-1, 1):
            light('AREA', (0, 14, s * 80), (0, 4, s * 60), 2600, (1, .78, .5), 12)
            for x in (-18, 0, 18): light('POINT', (x, 20, s * 30), (0, 0, 0), 1500, (1, .84, .62), .8)
    return dict(ground=g, walls=m, thing=place_), c, lights


# ------------------------------------------------------------------ the moon base
def module(m, x, w, y, h, d, kind, seed):
    """One panel of the base: a white shell with soft edges, seams, and a window, a grille, pipes or a hatch."""
    q = random.Random(seed); box(m, (x, y + h / 2, d / 2 - .3), (w - .12, h - .12, d + .6), 'shell' if seed % 5 else 'shell2', None, .9, .0, ('z-',))
    z = d + .02
    if kind == 'window': face(m, x, y + h * .28, w * .72, h * .46, z, 'cyan' if seed % 3 else 'warm', 1.0); [box(m, (x + k * w * .36, y + h * .51, z), (.16, h * .5, .2), 'metal', None, .7, .0, ('z-',)) for k in (-1, 0, 1)]; [box(m, (x, y + h * k, z), (w * .76, .16, .2), 'metal', None, .7, .0, ('z-',)) for k in (.27, .75)]
    elif kind == 'grille': face(m, x, y + h * .2, w * .7, h * .6, z, 'black', .8); [box(m, (x, y + h * (.24 + .065 * k), z + .05), (w * .7, h * .03, .14), 'metal', rot(.5, 0, 0), .6, .0) for k in range(9)]
    elif kind == 'pipes': [tube(m, [(x + k * w * .12, y + .1, z + .22), (x + k * w * .12, y + h - .1, z + .22)], .16, ('orange', 'metal', 'metal', 'gold')[(k + 2) % 4], 8, .7, False) for k in (-2, -1, 0, 1, 2)]; [box(m, (x, y + h * k, z + .2), (w * .62, .22, .5), 'metal', None, .6, .0) for k in (.2, .8)]
    elif kind == 'hatch': lathe(m, [(0, .16), (h * .24, .16), (h * .27, .24), (h * .31, .2), (h * .33, 0)], (x, y + h / 2, z), 'metal', 20, .9, rot(math.pi / 2, 0, 0), False); lathe(m, [(h * .05, .28), (h * .05, .2)], (x, y + h / 2, z), 'orange', 8, .7, rot(math.pi / 2, 0, 0), False); [box(m, (x, y + h / 2, z + .24), (h * .34, .12, .1), 'orange', rot(0, 0, a), .7, .0) for a in (.5, -.5)]
    elif kind == 'foil': face(m, x, y + h * .12, w * .8, h * .76, z, 'gold', .9); [box(m, (x, y + h * k, z + .02), (w * .82, .06, .06), 'shell2', None, .5, .0) for k in (.36, .62)]
    else: [box(m, (x + k * w * .22, y + h * .5, z), (.05, h * .8, .05), 'seam', None, .5, .0) for k in (-1, 1)]; face(m, x, y + h * .62, w * .2, h * .1, z + .01, 'orange' if seed % 2 else 'seam', .8)


def base(length, seed, top=21.0):
    """Panels below, the ribs of the open dome over them: between the ribs one sees the stars."""
    m = Mesh(); q = random.Random(seed); n = round(length / 6); w = length / n; y = 0.0
    box(m, (length / 2, .5, .35), (length, 1.0, .9), 'metal', None, .7, .0, ('z-', 'y-')); box(m, (length / 2, 1.02, .6), (length, .07, .5), 'strip', None, .9, .0)
    y = 1.05
    for r, h in enumerate((6.4, 5.4, 4.4, 3.7)):
        for k in range(n): module(m, (k + .5) * w, w, y, h, (.5, .25, .1, 0)[r], (('window', 'hatch', 'plain', 'pipes', 'window', 'grille', 'plain'), ('window', 'plain', 'window', 'grille', 'window', 'foil'), ('plain', 'pipes', 'window', 'plain', 'grille', 'window'), ('plain', 'window', 'grille', 'plain', 'plain'))[r][(k * 3 + seed * 2 + r) % (7, 6, 6, 5)[r]], seed * 101 + r * 17 + k)
        y += h
    box(m, (length / 2, y + .2, .1), (length, .5, .9), 'metal', None, .6, .0, ('z-',)); box(m, (length / 2, y + .1, .58), (length, .09, .05), 'strip', None, .9, .0, ('z-',)); tops = TOP + .5
    for k in range(n + 1): x = k * w; box(m, (x, (y + tops) / 2, -.1), (.55, tops - y, .8), 'shell', None, .7, .0, ('z-',)); box(m, (x, (y + tops) / 2, .31), (.12, tops - y, .04), 'strip' if k % 2 else 'orange', None, .6, .0, ('z-',))
    for yy in (y + 7, y + 14, tops): box(m, (length / 2, yy, -.15), (length, .5, .6), 'shell', None, .6, .0, ('z-',))
    return m


def crater(m, x, z, r, seed, y=.0):
    """A ring of raised dust, flat enough to run over."""
    q = random.Random(seed); n = 20; rings = ((1.25, .0), (1.0, .11), (.82, .03), (.0, .012)); v = []; f = []
    for s, h in rings[:3]: v += [(x + math.cos(k / n * math.tau) * r * s * q.uniform(.96, 1.05), y + h * min(1, r / 2) + .004, z + math.sin(k / n * math.tau) * r * s * q.uniform(.96, 1.05)) for k in range(n)]
    v.append((x, y + .012, z))
    for j in range(2):
        for k in range(n): a, b = j * n + k, j * n + (k + 1) % n; f += [(a, a + n, b), (b, a + n, b + n)]
    for k in range(n): f.append((2 * n + k, 3 * n, 2 * n + (k + 1) % n))
    m.add(v, f, 'dust', .9, True)


@once
def moon():
    sur('dust', 'aerial_beach_01', 5.0, (.34, .345, .39), bump=1.6, patch=.12); sur('dust2', 'rock_face_03', 9.0, (.34, .34, .38), bump=1.0); calm('deck', 'metal_plate', 4.0, (.17, .19, .24), .75, bump=.5); calm('shell', 'painted_concrete', 6.0, (.50, .53, .60), .82, bump=.15); calm('shell2', 'painted_concrete', 5.0, (.30, .34, .42), .8, bump=.15)
    for n, c in dict(seam=(.30, .32, .37), metal=(.24, .26, .31), orange=(.86, .30, .03), gold=(.62, .34, .08), black=(.02, .02, .03), white=(.82, .82, .84), solar=(.03, .06, .20), iron=(.08, .09, .11)).items(): plain(n, c)
    glow('cyan', (.26, .80, 1.0), 2.0); glow('warm', (1.0, .72, .40), 2.1); glow('strip', (.45, .90, 1.0), 6.0); glow('flood', (.92, .96, 1.0), 10.0); glow('red_on', (1.0, .12, .08), 7.0)
    g = floor('dust', 'deck'); q = random.Random(21)
    # the landing place in the middle, a road of plates to the goal, small craters
    n = 48; v = [(0, .008, 0)] + [(math.cos(a) * 12.4, .008, math.sin(a) * 12.4) for a in np.linspace(0, math.pi, n + 1)]; g.add(v, [(0, k + 2, k + 1) for k in range(n)], 'deck', 1.0)
    for r, mat in ((12.5, 'orange'), (11.9, 'seam'), (6.0, 'seam')): p = [(math.cos(a) * r, .02, math.sin(a) * r) for a in np.linspace(0, math.pi, n + 1)]; p2 = [(math.cos(a) * (r + .35), .02, math.sin(a) * (r + .35)) for a in np.linspace(0, math.pi, n + 1)]; g.add(p + p2, [t for k in range(n) for t in ((k, k + 1, k + n + 1), (k + 1, k + n + 2, k + n + 1))], mat, .9)
    for k in range(10): z0 = 14.6 + k * 5.7; quad(g, (-5.0, .008, z0 - 2.6), (-5.0, .008, z0 + 2.6), (5.0, .008, z0 + 2.6), (5.0, .008, z0 - 2.6), 'deck', .9); [box(g, (s * 4.6, .012, z0), (.16, .02, 2.2), 'strip', None, .8, .0, ('y-',)) for s in (-1, 1)]
    for x0, z0, r in ((-18, 9, 3.2), (17, 20, 2.3), (-12, 27, 1.7), (22, 41, 3.0), (-22, 45, 2.4), (13, 52, 2.0), (-14, 60, 1.6), (25, 8, 1.5), (-25, 27, 1.9), (11, 36, 1.2), (-9, 44, 1.1)): crater(g, x0, z0, r, int(x0 * 7 + z0))
    m = Mesh(); right(m, base(SIDE, 1)); left(m, base(SIDE, 2)); corner_r(m, base(EDGE, 3)); corner_l(m, base(EDGE, 4))
    # the end: the gate of the hangar
    t = Mesh(); wall_with_goal(t, 'shell2', 41, .7); frame(t, 1.4, .9, 'metal'); goal_room(m, 'deck', 'iron')
    for k in range(5): box(t, (18 + (k - 2) * 6.2, 15.7, .96), (3.6, .22, .1), 'strip', None, .9, .0, ('z-',))
    for s in (2.5, END - 2.5):
        for r, (y, h) in enumerate(((1, 6.5), (7.6, 6.5), (17.5, 6), (23.6, 6), (29.7, 6), (35.8, 5))): module(t, s, 4.4, y, h, .3, ('hatch', 'window', 'pipes', 'foil', 'window', 'grille')[r], int(s) + r * 3 + 1)
    for y in (17.2, 38.2): box(t, (18, y, .2), (36, .5, .8), 'metal', None, .6, .0, ('z-',)); box(t, (18, y - .05, .62), (36, .1, .06), 'strip', None, .8, .0, ('z-',))
    box(t, (18, 41.2, -.2), (36, .9, 1.4), 'shell', None, .6, .0, ('z-',)); end(m, t)
    # a tube to walk through across the square, with windows all along
    b = Mesh(); box(b, (0, 22, 30), (60, 1.9, 1.7), 'shell', None, .8, .03)
    for s in (-1, 1):
        w = Mesh()
        for k in range(15): face(w, -28 + k * 4, 21.5, 2.9, 1.0, .88, 'cyan' if k % 4 else 'warm', .9); [box(w, (-28 + k * 4 + d, 22, .92), (.14, 1.2, .16), 'metal', None, .6, .0, ('z-',)) for d in (-1.5, 1.5)]
        for k in range(16): box(w, (-30 + k * 4, 22, .5), (.5, 2.0, 1.0), 'metal', None, .7, .0, ('z-',))
        box(w, (0, 21.04, .9), (60, .12, .1), 'strip', None, .8, .0); b.join(w, (0, 0, 30), 0 if s > 0 else math.pi)
    for k in range(7): x0 = -27 + k * 9; box(b, (x0, 20.95, 30), (1.3, .16, .9), 'flood', None, .8, .0)
    m.join(b)
    # outside: rocks at the foot of the walls, mountains under the stars, dishes and panels on the roofs
    for k in range(26): s = q.choice((-1, 1)); rock(m, (s * 29.3, .0, q.uniform(2, 58)), (q.uniform(.3, .8), q.uniform(.3, .8), q.uniform(.4, 1.0)), 'dust2', 1, .35, k, .6)
    for s, a0 in ((1, 0), (-1, 0)):
        for k in range(9): a = -.1 + k * .21; r = 150; rock(m, (s * math.cos(a) * r, 10, math.sin(a) * r * .95), (34, 24 + 20 * ((k * 7) % 4) / 3, 26), 'dust2', 2, .45, 60 + k + (s > 0) * 20, .045)
    for s in (-1, 1):
        for z0 in (14, 46):
            tube(m, [(s * 33, 20, z0), (s * 33, 47, z0)], .3, 'metal', 6, .3); lathe(m, [(4.2, 2.2), (2.4, .8), (0, .1)], (s * 33, 48, z0), 'white', 18, .3, rot(.5, s * 1.0, s * .5)); bulb(m, (s * 33, 51, z0), .35, 'red_on', .4)
    c = Mesh(); box(c, (0, 30, 0), (8, 6, 8), 'seam', None, .8, .1)
    for sx in (-1, 1):
        for sz in (-1, 1): box(c, (sx * 3.9, 30, sz * 3.9), (.6, 6.4, .6), 'shell', None, .8, .0)
    for y in (26.95, 33.05):
        for k in range(4): a = k * math.pi / 2; box(c, (math.cos(a) * 3.9, y, math.sin(a) * 3.9), (.6, .6, 8.3), 'shell', rot(0, -a, 0), .7, .0); box(c, (math.cos(a) * 4.22, y, math.sin(a) * 4.22), (.05, .14, 7.4), 'strip', rot(0, -a, 0), .8, .0)
    for s in (-1, 1):
        box(c, (s * 8.6, 34.6, 0), (7.4, .16, 3.6), 'solar', rot(0, 0, s * .12), .8, .0); [box(c, (s * (5.6 + k * 1.5), 34.6 + (k * 1.5 - 3) * .12, 0), (.09, .22, 3.7), 'shell', rot(0, 0, s * .12), .6, .0) for k in range(5)]; tube(c, [(s * 2, 33.6, 0), (s * 5, 34.2, 0)], .14, 'metal', 6, .6)
    lathe(c, [(1.9, 36.6), (1.0, 35.6), (0, 35.3)], (0, 0, 0), 'white', 18, .8); tube(c, [(0, 33, 0), (0, 35.4, 0)], .25, 'metal', 6, .6)
    # a small rover without a driver
    o = Mesh(); box(o, (0, .95, 0), (1.5, .5, 2.9), 'shell', None, 1.2, .0); box(o, (0, 1.3, -.7), (1.3, .35, 1.2), 'gold', None, 1.2, .0); box(o, (0, 1.42, .75), (1.9, .08, 1.3), 'solar', rot(-.12, 0, 0), 1.2, .0); tube(o, [(.5, 1.4, -1.1), (.5, 2.1, -1.1)], .05, 'metal', 5, .8); box(o, (.5, 2.15, -1.05), (.5, .26, .26), 'shell2', None, 1.2, .0)
    for sx in (-1, 1):
        for z0 in (-1.1, 0, 1.1): lathe(o, [(.0, .17), (.40, .17), (.46, .1), (.46, -.1), (.40, -.17), (0, -.17)], (sx * .95, .46, z0), 'iron', 12, 1.0, rot(0, 0, math.pi / 2), False)
        box(o, (sx * .4, .98, 1.47), (.28, .16, .04), 'flood', None, 1.0, .0)
    place_ = Mesh(); place_.join(o, (8, 0, 44))

    def lights():
        light('AREA', (0, 90, 0), (0, 0, 0), 30000, (.40, .58, 1.0), 120)
        for z0 in (-54, -36, -18, 0, 18, 36, 54):
            for s in (-1, 1): light('SPOT', (s * 28.5, 21, z0), (-s * 4, 0, z0), 13000, (.90, .95, 1.0), .5).data.spot_size = 1.5
        for s in (-1, 1):
            light('AREA', (0, 14, s * 80), (0, 4, s * 60), 2600, (.7, .9, 1), 12)
            for x in (-18, 0, 18): light('POINT', (x, 20, s * 30), (0, 0, 0), 1700, (.85, .94, 1), .8)
    return dict(ground=g, walls=m, thing=place_), c, lights


if __name__ == '__main__':
    groups, lights = dict(winter=winter, harbor=harbor, moon=moon)[NAME]()
    sky = dict(winter=(.014, .026, .075), harbor=(.17, .13, .19), moon=(.010, .012, .020))[NAME]
    run(NAME, SURFACES, groups, lights, sky=sky, folder='giantball', pad=2, sizes=dict(ground=2048, walls=3072), moved=dict(thing=(8, 0, 44)), hidden=('thing',))
    if 'look' not in sys.argv:
        # the largest pieces first, so that an old phone can leave out the small ones
        import subprocess
        root = Path(__file__).resolve().parents[3]; subprocess.run([sys.executable, str(root / 'tools/games/dragon/worlds/order.py'), str(root / f'assets/games/giantball{NAME}/{sys.argv[2]}.glb')], check=True)
