"""The home collection, part 1: living, sleeping, dining, working, storage. Every piece is drawn by code with kit.py (own work, CC0)."""
import math
import numpy as np
from kit import circle, curve, ellipse, rounded_rect, unit

PIECES = {}


def piece(pid, cat, slots, **meta):
    """slots: slot -> (finish, colour). meta: seats [[x, height, z, turn, 'sit' | 'lie']], place (floor default), light, act, step."""
    def deco(fn):
        PIECES[pid] = {'fn': fn, 'cat': cat, 'slots': slots, **meta}
        return fn
    return deco


DARK = ('blackmetal', '#1b1b1d')
BRASS = ('brass', '#c9a25c')
OAK = ('oak', '#ffffff')
WALNUT = ('walnut', '#ffffff')


def legs(k, slot, xs, zs, h, r0=.018, r1=.011, splay=.03, square=False):
    for x in xs:
        for z in zs:
            sx, sz = np.sign(x) * splay, np.sign(z) * splay
            if square:
                k.box(slot, (r0 * 2, h, r0 * 2), (x, 0, z), .003)
            else:
                k.tube(slot, [(x + sx, 0, z + sz), (x, h, z)], [r1, r0], sides=14)


# ---- sofas and armchairs ---------------------------------------------------------------------------------------------

def sofa(k, w, seats, d=.98, arm=.17, sh=.43, bh=.78, pillows=True, chaise=0):
    """Low, deep, soft: a plinth in shadow, loose seat and back cushions, slim round arms."""
    iw = w - 2 * arm
    k.box('legs', (w - .16, .06, d - .2), (0, 0, 0), .006)
    k.cushion('fabric', (w, .2, d), (0, .06, 0), r=.045, crown=0, wrinkle=0)
    for s in (-1, 1):
        k.cushion('fabric', (arm, .56, d - .02), (s * (w - arm) / 2, .07, 0), r=.065, crown=.012, pipe='fabric', wrinkle=.0015)
    k.cushion('fabric', (iw + .04, bh - .1, .2), (0, .08, -d / 2 + .1), r=.07, crown=.01, wrinkle=.0015)
    cw = iw / seats
    for i in range(seats):
        x = -iw / 2 + cw * (i + .5)
        deep = d - .2 + (chaise if chaise and i == seats - 1 else 0)
        k.cushion('fabric', (cw - .008, .19, deep), (x, sh - .185, .1 + (deep - (d - .2)) / 2), r=.055, crown=.026, sag=.006, pipe='fabric')
        k.cushion('fabric', (cw - .012, .42, .19), (x, sh - .02, -d / 2 + .285), r=.075, crown=.05, turn=(-11, 0, 0), wrinkle=.005)
    if chaise:
        x = -iw / 2 + cw * (seats - .5)
        k.cushion('fabric', (cw + arm - .01, .2, chaise + .05), (x + arm / 2, .06, d / 2 + chaise / 2 - .02), r=.045, crown=0, wrinkle=0)
        k.box('legs', (cw + arm - .16, .06, chaise), (x + arm / 2, 0, d / 2 + chaise / 2 - .08), .006)
    if pillows:
        k.pillow('pillow', .48, .48, .17, (-iw / 2 + .2, sh + .24, -d / 2 + .5), (64, 24, 0))
        k.pillow('pillow2', .44, .44, .16, (-iw / 2 + .5, sh + .2, -d / 2 + .53), (62, 4, 6))
        if seats > 2 or w > 2:
            k.pillow('pillow', .48, .48, .17, (iw / 2 - .2, sh + .24, -d / 2 + .5), (64, -22, 0))


SOFA = {'fabric': ('linen', '#d9d0c2'), 'pillow': ('velvet', '#8c5a3c'), 'pillow2': ('boucle', '#efe8dc'), 'legs': ('blackmetal', '#17171a')}
rowseats = lambda n, w, z=.05, h=.47: [[(i - (n - 1) / 2) * w, h, z, 0, 'sit'] for i in range(n)]

piece('sofa-line-2', 'living', SOFA, seats=rowseats(2, .74))(lambda k: sofa(k, 1.86, 2))
piece('sofa-line-3', 'living', SOFA, seats=rowseats(3, .73))(lambda k: sofa(k, 2.56, 3))
piece('sofa-line-chaise', 'living', {**SOFA, 'fabric': ('boucle', '#ece5d8')}, seats=rowseats(3, .83) + [[.83, .47, .75, 0, 'sit']])(lambda k: sofa(k, 2.84, 3, chaise=.68))


@piece('sofa-corner', 'living', {**SOFA, 'fabric': ('tweed', '#9aa0a3'), 'pillow': ('leather', '#b0673a')}, seats=[[-.95, .47, -.55, 0, 'sit'], [-.15, .47, -.55, 0, 'sit'], [.95, .47, .05, -90, 'sit'], [.95, .47, .85, -90, 'sit']])
def _(k):
    d, sh = .98, .43
    W, D = 2.86, 2.5
    for sx, sz, x, z in ((W, d, 0, -D / 2 + d / 2), (d, D - d, W / 2 - d / 2, d / 2)):
        k.cushion('fabric', (sx, .2, sz), (x, .06, z), r=.045, crown=0, wrinkle=0)
        k.box('legs', (sx - .16, .06, sz - .16), (x, 0, z), .006)
    k.cushion('fabric', (W, .68, .2), (0, .08, -D / 2 + .1), r=.07, crown=.01, wrinkle=.0015)
    k.cushion('fabric', (.2, .68, D - .2), (W / 2 - .1, .08, .1), r=.07, crown=.01, wrinkle=.0015)
    k.cushion('fabric', (.17, .56, d), (-W / 2 + .085, .07, -D / 2 + d / 2), r=.065, crown=.012, pipe='fabric', wrinkle=.0015)
    k.cushion('fabric', (d, .56, .17), (W / 2 - d / 2, .07, D / 2 - .085), r=.065, crown=.012, pipe='fabric', wrinkle=.0015)
    x0, x1 = -W / 2 + .17, W / 2 - d
    for i in range(2):
        cw = (x1 - x0) / 2
        x = x0 + cw * (i + .5)
        k.cushion('fabric', (cw - .008, .19, d - .2), (x, sh - .185, -D / 2 + .59), r=.055, crown=.026, sag=.006, pipe='fabric')
        k.cushion('fabric', (cw - .012, .42, .19), (x, sh - .02, -D / 2 + .285), r=.075, crown=.05, turn=(-11, 0, 0), wrinkle=.005)
    k.cushion('fabric', (d - .2, .19, d - .2), (W / 2 - .59, sh - .185, -D / 2 + .59), r=.055, crown=.026, pipe='fabric')
    k.cushion('fabric', (d - .22, .42, .19), (W / 2 - .58, sh - .02, -D / 2 + .285), r=.075, crown=.05, turn=(-11, 0, 0), wrinkle=.005)
    z0, z1 = -D / 2 + d, D / 2 - .17
    for i in range(2):
        cw = (z1 - z0) / 2
        z = z0 + cw * (i + .5)
        k.cushion('fabric', (d - .2, .19, cw - .008), (W / 2 - .59, sh - .185, z), r=.055, crown=.026, sag=.006, pipe='fabric')
        k.cushion('fabric', (cw - .012, .42, .19), (W / 2 - .285, sh - .02, z), r=.075, crown=.05, turn=(-11, -90, 0), wrinkle=.005)
    k.pillow('pillow', .5, .5, .17, (-W / 2 + .4, .67, -D / 2 + .5), (64, 24, 0))
    k.pillow('pillow2', .46, .46, .16, (-W / 2 + .72, .63, -D / 2 + .53), (62, 4, 6))
    k.pillow('pillow2', .5, .5, .17, (W / 2 - .5, .67, D / 2 - .42), (64, -70, 0))


@piece('sofa-curve', 'living', {'fabric': ('boucle', '#efe9de'), 'legs': WALNUT, 'pillow': ('velvet', '#b98a5a')}, seats=[[-.72, .45, .12, 18, 'sit'], [0, .45, 0, 0, 'sit'], [.72, .45, .12, -18, 'sit']])
def _(k):
    R = 2.4

    def wrap(p):  # bends a straight sofa around a circle in front of it
        a = p[:, 0] / R
        r = R - p[:, 2]
        return np.stack([np.sin(a) * r, p[:, 1], R - np.cos(a) * r], 1)
    for q in (k.cushion('fabric', (2.5, .34, .92), (0, .1, 0), r=.13, crown=.02, wrinkle=.002), k.cushion('fabric', (2.62, .66, .3), (0, .12, -.36), r=.145, crown=.02, wrinkle=.002)):
        q.bend(wrap)
    for x in (-1, 0, 1):
        k.cyl('legs', .045, .11, (0, 0, 0), .004).move((x * .95, 0, .15)).bend(wrap)
        if x:
            k.cyl('legs', .045, .11, (0, 0, 0), .004).move((x * .95, 0, -.33)).bend(wrap)
    k.pillow('pillow', .5, .34, .17, (-.82, .64, .13), (62, 26, 0))


@piece('daybed', 'living', {'fabric': ('leather', '#a5683f'), 'wood': WALNUT, 'metal': DARK}, seats=[[-.4, .45, .1, 0, 'sit'], [.4, .45, .1, 0, 'sit'], [0, .45, 0, 90, 'lie']])
def _(k):
    k.box('wood', (2.0, .05, .8), (0, .26, 0), .006)
    k.cushion('fabric', (1.94, .15, .76), (0, .31, 0), r=.04, crown=.012, pipe='fabric', wrinkle=.002)
    for i in range(5):
        for j in range(2):
            k.cyl('fabric', .012, .006, (-.72 + i * .36, .468, -.18 + j * .36), .002, segs=12)
    q = k.turned('fabric', [(0, -.38), (.08, -.375), (.1, -.35), (.105, 0), (.1, .35), (.08, .375), (0, .38)], turn=(90, 0, 0), at=(-.83, .56, 0))
    legs(k, 'metal', (-.88, .88), (-.32, .32), .26, .014, .014, 0)


@piece('armchair-tub', 'living', {'fabric': ('velvet', '#4c6357'), 'metal': BRASS}, seats=[[0, .46, .06, 0, 'sit']])
def _(k):
    # a shell that runs around the seat, highest at the back
    def shell(p):
        a = p[:, 0] / .42
        r = .40 + p[:, 2]
        top = np.clip((p[:, 1] - .12) / .5, 0, 1)
        y = p[:, 1] + top * (.13 * np.cos(a * .9) + .02)
        return np.stack([np.sin(a) * r * 1.02, y, -np.cos(a) * r + .02], 1)
    q = k.box('fabric', (1.94, .5, .1), (0, .14, 0), .048, fine=k.hi(26, 9), fn=None)
    q.bend(shell)
    k.cushion('fabric', (.62, .17, .62), (0, .29, .05), r=.07, crown=.04, sag=.005, pipe='fabric')
    k.slab('fabric', ellipse(.78, .76, k.hi(40, 14)), .16, (0, .14, .02), .03)
    k.cyl('metal', .3, .02, (0, 0, .02), .004)
    k.cyl('metal', .03, .14, (0, .01, .02), .002)
    for i in range(k.hi(13, 0)):  # upright channels on the outside
        a = -1.98 + i * .33
        k.tube('fabric', [(math.sin(a) * .465, .18, -math.cos(a) * .455 + .02), (math.sin(a) * .47, .62 + .13 * math.cos(a * .9), -math.cos(a) * .46 + .02)], .008, sides=6)


@piece('armchair-lounge', 'living', {'fabric': ('leather', '#2a2522'), 'wood': ('rosewood', '#ffffff'), 'metal': ('chrome', '#d8dadd')}, seats=[[0, .42, .04, 0, 'sit']])
def _(k):
    for w, h, y, z, tilt in ((.78, .36, .47, -.36, -24), (.72, .3, .78, -.51, -28), (.82, .62, .3, .06, 0)):
        if tilt:
            def f(p, w=w):
                return p + np.stack([0 * p[:, 0], 0 * p[:, 0], .16 * (p[:, 0] / w * 2) ** 2 * .5], 1)
            k.box('wood', (w, h, .02), (0, 0, 0), .009, fine=8, fn=f, grain='x').move((0, y, z), (tilt, 0, 0))
            k.cushion('fabric', (w - .1, h - .05, .11), (0, 0, 0), r=.045, crown=.022, wrinkle=.004, pipe='fabric').bend(f).move((0, y + .025, z + .07), (tilt, 0, 0))
        else:
            k.box('wood', (.8, .02, .62), (0, 0, 0), .009, fine=8, fn=lambda p: p + np.stack([0 * p[:, 0], .09 * (p[:, 0] / .4) ** 2, 0 * p[:, 0]], 1), grain='x').move((0, .28, .06), (-7, 0, 0))
            k.cushion('fabric', (.66, .13, .6), (0, 0, 0), r=.05, crown=.03, wrinkle=.004, pipe='fabric').move((0, .31, .07), (-7, 0, 0))
    for s in (-1, 1):
        k.cushion('fabric', (.09, .07, .36), (s * .42, .52, .04), r=.03, crown=.008)
        k.tube('metal', curve([(s * .4, .36, -.05), (s * .44, .44, 0), (s * .42, .52, .04)], 8), .012)
    k.cyl('metal', .03, .26, (0, .04, .02), .002)
    for i in range(5):
        a = i / 5 * math.tau
        k.tube('metal', [(0, .07, .02), (math.sin(a) * .33, .02, math.cos(a) * .33 + .02)], [.024, .013])


@piece('pouf-round', 'living', {'fabric': ('velvet', '#b8876a'), 'metal': BRASS}, seats=[[0, .41, 0, 0, 'sit']])
def _(k):
    k.turned('fabric', [(0, .04), (.2, .04), (.262, .055), (.285, .1), (.29, .2), (.285, .3), (.262, .365), (.2, .395), (.1, .41), (0, .413)], segs=48)
    k.turned('fabric', [(.284, .325), (.294, .333), (.284, .341)], segs=48)
    k.cyl('metal', .262, .045, (0, 0, 0), .004, segs=48)


@piece('pouf-knit', 'living', {'fabric': ('knit', '#d6cbb8')}, seats=[[0, .38, 0, 0, 'sit']])
def _(k):
    q = k.turned('fabric', [(0, .0), (.16, .0), (.26, .05), (.305, .16), (.29, .28), (.2, .36), (.08, .385), (0, .375)], segs=60)

    def ribs(p):
        a = np.arctan2(p[:, 0], p[:, 2])
        r = np.hypot(p[:, 0], p[:, 2])
        w = 1 + .05 * np.abs(np.sin(a * 12)) * np.clip(r / .1, 0, 1)
        return p * np.stack([w, 0 * w + 1, w], 1)
    if k.lod == 0:
        q.bend(ribs)


@piece('bench-uph', 'bedroom', {'fabric': ('boucle', '#e8dfd0'), 'wood': OAK}, seats=[[-.35, .47, 0, 0, 'sit'], [.35, .47, 0, 0, 'sit']])
def _(k):
    k.cushion('fabric', (1.4, .15, .44), (0, .31, 0), r=.06, crown=.015, wrinkle=.002, pipe='fabric')
    k.box('wood', (1.3, .04, .36), (0, .275, 0), .004)
    legs(k, 'wood', (-.58, .58), (-.13, .13), .28, .022, .015, .03)


# ---- low tables ------------------------------------------------------------------------------------------------------

@piece('coffee-marble', 'living', {'top': ('calacatta', '#ffffff'), 'metal': BRASS}, top=.36)
def _(k):
    k.slab('top', rounded_rect(1.2, .7, .12, k.hi(9, 4)), .025, (0, .335, 0), .005)
    for s in (-1, 1):
        ring = np.array([(s * .42, .0, -.26), (s * .42, .0, .26), (s * .42, .325, .26), (s * .42, .325, -.26)])
        for a, b in ((0, 1), (1, 2), (2, 3), (3, 0)):
            q = ring[a], ring[b]
            size = np.abs(q[1] - q[0]) + .02
            c = (q[0] + q[1]) / 2
            k.box('metal', size, (c[0], c[1] - size[1] / 2 + .01, c[2]), .002)
    k.box('metal', (.84, .012, .02), (0, .004, 0), .002)


@piece('coffee-round', 'living', {'top': WALNUT, 'top2': ('nero', '#ffffff'), 'metal': DARK}, top=.4)
def _(k):
    k.cyl('top', .42, .028, (-.14, .372, 0), .008, segs=56)
    k.cyl('top2', .29, .022, (.36, .28, .2), .005, segs=48)
    for cx, cz, r, h in ((-.14, 0, .33, .372), (.36, .2, .22, .28)):
        for i in range(3):
            a = i / 3 * math.tau + .5
            k.tube('metal', [(cx + math.sin(a) * r * 1.05, 0, cz + math.cos(a) * r * 1.05), (cx + math.sin(a) * r, h, cz + math.cos(a) * r)], .009)
        k.tube('metal', circle(r * .99, h - .02, k.hi(36, 14), (cx, cz)), .006, closed=True, sides=6)


@piece('coffee-block', 'living', {'top': ('travertine', '#ffffff')}, top=.32)
def _(k):
    k.slab('top', rounded_rect(1.25, .75, .22, k.hi(10, 5)), .09, (0, .23, 0), .02)
    for x in (-.36, .36):
        k.slab('top', ellipse(.3, .46, k.hi(36, 14)), .23, (x, 0, 0), .008)


@piece('side-drum', 'living', {'top': ('carrara', '#ffffff'), 'metal': BRASS}, top=.5)
def _(k):
    k.cyl('top', .21, .02, (0, .48, 0), .005, segs=48)
    k.cyl('metal', .018, .47, (0, .01, 0), .002)
    k.turned('metal', [(0, 0), (.15, 0), (.152, .006), (.13, .014), (.03, .02), (.018, .04)], segs=40)


@piece('console-slim', 'living', {'top': ('oak', '#ffffff'), 'metal': DARK}, top=.8)
def _(k):
    k.box('top', (1.3, .03, .34), (0, .77, 0), .004)
    k.box('top', (1.22, .022, .28), (0, .2, 0), .003)
    for s in (-1, 1):
        for z in (-.14, .14):
            k.box('metal', (.02, .77, .02), (s * .6, 0, z), .002)
        k.box('metal', (.02, .02, .3), (s * .6, .75, 0), .002)
        k.box('metal', (.02, .02, .3), (s * .6, .18, 0), .002)


# ---- beds ------------------------------------------------------------------------------------------------------------

def bedding(k, w, l, y, z0, slot='duvet', fold=True, throw=True, pillows=2, hang=.3):
    """Mattress, duvet with folds, pillows and a throw. The head of the bed lies at z0, the feet along +z."""
    k.cushion('sheet', (w, .24, l), (0, y, z0 + l / 2), r=.05, crown=.004, wrinkle=0, pipe='sheet')
    top = y + .24
    rng = np.random.default_rng(4)
    waves = [(rng.uniform(1.5, 7), rng.uniform(1.5, 9), rng.uniform(0, 6), rng.uniform(.3, 1)) for _ in range(9)]
    z1, zl = z0 + (.72 if fold else .55), z0 + l + .02
    framed = hang < .2  # inside a frame the duvet is tucked in

    def cloth(over, lift, start, end, drop, seedshift=0, rough=1.0):
        def fn(u, v):
            half = w / 2 + over
            s = (u - .5) * 2 * (half + drop)
            side = np.clip(np.abs(s) - half, 0, None)
            x = np.sign(s) * np.minimum(np.abs(s), half)
            zz = start + v * (end - start + drop)
            foot = np.clip(zz - end, 0, None)
            z = np.minimum(zz, end)
            n = sum(a * np.sin(fx * s * 2.2 + p + seedshift + 1.3 * np.sin(fz * zz * 1.1 + p)) * np.cos(fz * zz * 1.7 + p * 2 + fx * s * .6) for fx, fz, p, a in waves) / 4
            edge = np.exp(-((np.abs(s) - half) / .06) ** 2) + np.exp(-((zz - end) / .06) ** 2)
            puff = lift * (1 - np.clip(np.abs(s) / half, 0, 1) ** 6) * (1 - np.clip((zz - start) / max(end - start, 1e-6), 0, 1) ** 8 * .7)
            hem = 1 + 1.2 * np.maximum(side, foot) / max(drop, 1e-6)
            yy = top + .012 + puff + n * .014 * rough - edge * .018
            fall = np.maximum(side, foot)
            yy = np.where(fall > 0, top - .006 - fall, yy)
            out = .022 * np.sin(zz * 21 + seedshift) * np.sin(zz * 8.3 + 1) * hem * rough
            outz = .022 * np.sin(s * 19 + seedshift) * np.sin(s * 7.1 + 2) * hem * rough
            x = x + np.where(side > 0, np.sign(s) * (.012 + np.abs(out)), 0)
            z = z + np.where(foot > 0, .012 + np.abs(outz), 0)
            return np.stack([x, yy, z], -1)
        return fn
    k.sheet(slot, lambda u, v: cloth(-.02 if framed else .015, .05, z1, zl - (.05 if framed else 0), hang, 0, .25 if framed else 1.0)(1 - u, v), 50, 50, two=False)
    if fold:  # the turned-back end
        k.cushion(slot, (w + (-.02 if framed else .06), .055, .3), (0, top + .045, z1 + .08), r=.026, crown=.012, wrinkle=.006)
    if throw:
        k.sheet('throw', lambda u, v: cloth(-.01 if framed else .03, .068, zl - .62, zl - .14, .0, 2.0, 1.1)(1 - u, v) + np.stack([0 * u, 0 * u + .004, 0 * u], -1), 44, 9, two=False)
        for s in () if framed else (-1, 1):
            def flap(u, v, s=s):
                zz = zl - .62 + v * .48
                return np.stack([s * (w / 2 + .055 + .014 * np.sin(zz * 30) * (u + .4)), top + .012 - u * .34, zz], -1)
            k.sheet('throw', (lambda u, v, f=flap: f(u, v)) if s < 0 else (lambda u, v, f=flap: f(1 - u, v)), 8, 24)
    pw = (w - .16) / 2
    for s in ((-1, 1) if pillows > 1 else (0,)):
        x = s * (pw / 2 + .03)
        k.pillow('sheet', pw, .5, .2, (x, top + .2, z0 + .2), (58, 0, 0))
        k.pillow(slot, pw - .06, .46, .19, (x, top + .15, z0 + .36), (40, 0, 0))
    if pillows > 1 and w > 1.3:
        k.pillow('throw', .5, .32, .15, (0, top + .17, z0 + .55), (50, 0, 0))


BED = {'fabric': ('linen', '#b9afa0'), 'sheet': ('linen', '#f6f3ee'), 'duvet': ('linen', '#f1ede5'), 'throw': ('knit', '#a8734f'), 'wood': WALNUT}
lie = lambda w, y=.62: [[-w / 4, y, .1, 0, 'lie'], [w / 4, y, .1, 0, 'lie']]


@piece('bed-panel', 'bedroom', BED, seats=lie(1.8))
def _(k):
    w, l = 1.8, 2.0
    k.box('wood', (w + .02, .1, l - .1), (0, 0, .05), .004)
    k.cushion('fabric', (w + .12, .24, l + .08), (0, .1, .03), r=.035, crown=0, wrinkle=0)
    n = 7
    for i in range(n):  # upholstered head panel in upright channels
        cw = (w + .5) / n
        k.cushion('fabric', (cw, 1.06, .11), (-(w + .5) / 2 + cw * (i + .5), .1, -l / 2 - .06), r=.045, crown=.02, wrinkle=.002)
    bedding(k, w, l, .28, -l / 2)


@piece('bed-platform', 'bedroom', {**{s: v for s, v in BED.items() if s != 'fabric'}, 'wood': OAK, 'duvet': ('linen', '#cdd3cf'), 'throw': ('tweed', '#5d6a63')}, seats=lie(1.6, .55))
def _(k):
    w, l = 1.6, 2.0
    k.box('wood', (w + .3, .07, l + .22), (0, .2, .03), .01, grain='z')
    k.box('wood', (w - .3, .2, l - .4), (0, 0, 0), .006)
    k.box('wood', (w + .3, .62, .04), (0, .27, -l / 2 - .07), .01, turn=(-6, 0, 0), grain='x')
    bedding(k, w, l, .25, -l / 2 + .02)


@piece('bed-canopy', 'bedroom', {**{s: v for s, v in BED.items() if s != 'wood'}, 'metal': DARK, 'curtain': ('linen', '#fbf8f2'), 'duvet': ('velvet', '#3f4f5e'), 'fabric': ('velvet', '#6b7884')}, seats=lie(1.8, .64))
def _(k):
    w, l, h = 1.8, 2.05, 2.15
    hw, hl = w / 2 + .07, l / 2 + .07
    for x in (-hw, hw):
        for z in (-hl, hl):
            k.box('metal', (.035, h, .035), (x, 0, z), .003)
        k.box('metal', (.035, .035, 2 * hl), (x, h - .035, 0), .003)
        k.box('metal', (.035, .06, 2 * hl), (x, .26, 0), .003)
    for z in (-hl, hl):
        k.box('metal', (2 * hw, .035, .035), (0, h - .035, z), .003)
        k.box('metal', (2 * hw, .06, .035), (0, .26, z), .003)
    k.cushion('fabric', (w + .06, .8, .1), (0, .3, -hl + .09), r=.045, crown=.015, wrinkle=.001)
    bedding(k, w, l, .3, -l / 2)
    for sx in (-1, 1):
        for sz in (-1, 1):
            def drape(u, v, sx=sx, sz=sz):
                fold = np.sin(u * 28) * .028 * (.5 + .5 * v)
                return np.stack([sx * (hw + .002) + fold, (h - .05) * (1 - v) + .01, sz * (hl - .05 - u * .34 * (1 - .35 * np.sin(v * math.pi) ** 2))], -1)
            k.sheet('curtain', drape, 40, 10)


@piece('bed-single', 'bedroom', {**{s: v for s, v in BED.items() if s != 'fabric'}, 'wood': ('whiteoak', '#ffffff'), 'duvet': ('linen', '#a9bfca'), 'throw': ('knit', '#e6c56e')}, seats=[[0, .55, .1, 0, 'lie']])
def _(k):
    w, l = .95, 2.0
    for z, h in ((-l / 2 - .03, .92), (l / 2 + .03, .5)):
        k.box('wood', (w + .1, h - .22, .035), (0, .22, z), .012, grain='x')
        for x in (-w / 2 - .03, w / 2 + .03):
            k.box('wood', (.05, h + .02, .05), (x, 0, z), .008)
    for x in (-w / 2 - .02, w / 2 + .02):
        k.box('wood', (.03, .14, l), (x, .22, 0), .005)
    bedding(k, w, l, .26, -l / 2, pillows=1, hang=.08)


@piece('bed-bunk', 'kids', {**{s: v for s, v in BED.items() if s != 'fabric'}, 'wood': ('ash', '#ffffff'), 'duvet': ('linen', '#e9b8a6'), 'throw': ('knit', '#7ea7a0')}, seats=[[0, .5, .1, 0, 'lie']])
def _(k):
    w, l = .95, 2.0
    for x in (-w / 2 - .035, w / 2 + .035):
        for z in (-l / 2 - .035, l / 2 + .035):
            k.box('wood', (.06, 1.72, .06), (x, 0, z), .008)
        for y in (.2, 1.18):
            k.box('wood', (.03, .13, l), (x, y, 0), .005)
        k.box('wood', (.025, .09, l if x < 0 else l - .55), (x, 1.56, 0 if x < 0 else -.275), .005)
        k.box('wood', (.025, .07, l if x < 0 else l - .55), (x, 1.42, 0 if x < 0 else -.275), .005)
    for z in (-l / 2 - .035, l / 2 + .035):
        for y in (.3, .44, 1.28, 1.42, 1.56):
            k.box('wood', (w, .09, .025), (0, y, z), .005)
    for i in range(5):
        k.box('wood', (.03, .03, .42), (w / 2 + .1, .28 + i * .28, l / 2 - .25), .008)
    for z in (l / 2 - .46, l / 2 - .04):
        k.box('wood', (.035, 1.62, .045), (w / 2 + .1, 0, z), .006)
    bedding(k, w, l, .22, -l / 2, throw=False, pillows=1, hang=.08)
    bedding(k, w, l, 1.2, -l / 2, slot='throw', throw=False, pillows=1, hang=.08)


@piece('crib', 'kids', {'wood': ('whiteoak', '#ffffff'), 'sheet': ('linen', '#f7f4ee'), 'duvet': ('knit', '#bcd0c5')})
def _(k):
    w, l, h = .66, 1.26, .86
    for x in (-w / 2, w / 2):
        for z in (-l / 2, l / 2):
            k.box('wood', (.045, h, .045), (x, 0, z), .01)
        for y in (.24, h - .06):
            k.box('wood', (.03, .05, l), (x, y, 0), .008)
        for i in range(k.hi(13, 7)):
            z = -l / 2 + l * (i + 1) / k.hi(14, 8)
            k.tube('wood', [(x, .27, z), (x, h - .04, z)], .009, sides=8, caps=False)
    for z in (-l / 2, l / 2):
        k.box('wood', (w, h - .3, .024), (0, .24, z), .006, grain='x')
        k.box('wood', (w, .05, .035), (0, h - .06, z), .008)
    k.cushion('sheet', (w - .06, .12, l - .06), (0, .3, 0), r=.03, crown=.006, wrinkle=0)
    k.cushion('duvet', (w - .1, .05, l * .55), (0, .42, l * .17), r=.024, crown=.02, wrinkle=.006)
    k.pillow('sheet', .4, .26, .07, (0, .45, -l / 2 + .2))


# ---- tables and chairs -----------------------------------------------------------------------------------------------

@piece('dining-long', 'dining', {'top': OAK, 'metal': DARK}, top=.75)
def _(k):
    k.slab('top', rounded_rect(2.2, 1.0, .05, 4), .045, (0, .705, 0), .008, grain='x')
    for s in (-1, 1):
        for a, b in (((s * .78, 0, -.38), (s * .86, .705, .3)), ((s * .78, 0, .38), (s * .86, .705, -.3))):
            k.tube('metal', [a, b], .02, sides=4)
    k.tube('metal', [(-.82, .35, 0), (.82, .35, 0)], .012)


@piece('dining-round', 'dining', {'top': ('calacatta', '#ffffff'), 'base': ('paint', '#f3f0ea')}, top=.75)
def _(k):
    k.cyl('top', .65, .025, (0, .725, 0), .008, segs=72)
    k.turned('base', [(0, 0), (.33, 0), (.335, .008), (.3, .02), (.14, .1), (.07, .3), (.055, .45), (.08, .62), (.2, .71), (.26, .725), (0, .725)], segs=48, crease=60)


@piece('dining-oval', 'dining', {'top': ('nero', '#ffffff'), 'base': WALNUT}, top=.75)
def _(k):
    k.slab('top', ellipse(2.4, 1.1, k.hi(64, 24), 2.4), .025, (0, .725, 0), .006, grain='x')
    n = k.hi(22, 11)
    for x in (-.62, .62):  # drum feet made of upright rods
        for i in range(n):
            a = i / n * math.tau
            k.tube('base', [(x + math.sin(a) * .24, 0, math.cos(a) * .24), (x + math.sin(a) * .24, .725, math.cos(a) * .24)], .03, sides=8, caps=False)


@piece('desk-studio', 'office', {'top': WALNUT, 'metal': DARK, 'front': ('paint', '#e9e4da')}, top=.75)
def _(k):
    k.box('top', (1.6, .035, .75), (0, .715, 0), .006)
    k.box('front', (.42, .3, .6), (.55, .415, -.02), .004)
    for i in range(2):
        k.box('front', (.4, .135, .018), (.55, .425 + i * .145, .285), .003)
        k.box('metal', (.12, .012, .014), (.55, .49 + i * .145, .3), .003)
    for x in (-.74, .74):
        for z in (-.31, .31):
            k.box('metal', (.035, .715, .035), (x, 0, z), .003)
        k.box('metal', (.035, .03, .62), (x, .08, 0), .003)


@piece('desk-gaming', 'gaming', {'top': ('paint', '#19191c'), 'metal': DARK, 'light': ('light', '#7a5cff'), 'pad': ('knit', '#26262b')}, top=.74, light=[0, .69, -.2, .5, '#7a5cff', 5])
def _(k):
    ring = curve([(-.8, -.36), (.8, -.36)], 2).tolist() + [(.8, .32), (.62, .38)] + curve([(.45, .36), (0, .26), (-.45, .36)], 9).tolist() + [(-.62, .38), (-.8, .32)]
    k.slab('top', np.array(ring), .028, (0, .712, 0), .006)
    k.box('light', (1.5, .006, .012), (0, .706, -.35), .002)
    k.box('pad', (.9, .004, .34), (0, .74, .04), .002)
    for s in (-1, 1):
        k.box('metal', (.06, .03, .72), (s * .62, 0, 0), .008)
        k.box('metal', (.05, .68, .09), (s * .62, .03, -.05), .008)
        k.box('light', (.004, .5, .012), (s * .648, .1, -.05), .001)
        k.box('metal', (.05, .03, .62), (s * .62, .682, 0), .006)
    k.box('metal', (1.2, .05, .02), (0, .64, -.05), .004)


@piece('chair-shell', 'dining', {'fabric': ('leather', '#8f5b3d'), 'wood': OAK}, seats=[[0, .47, .03, 0, 'sit']])
def _(k):
    def shape(p):  # a flat pad becomes seat and back in one line
        t = p[:, 2] * 1.0
        y, z = np.zeros(len(p)), np.zeros(len(p))
        s = np.clip(-(t) - .1, 0, None)
        bend = np.clip(s / .14, 0, 1)
        a = bend * math.radians(76)
        z = np.where(s <= 0, t, -.1 - np.sin(np.minimum(a, math.radians(76))) / math.radians(76) * .14 * 1.0 - np.clip(s - .14, 0, None) * math.cos(math.radians(76)))
        y = np.where(s <= 0, 0, (1 - np.cos(a)) / math.radians(76) * .14 + np.clip(s - .14, 0, None) * math.sin(math.radians(76)))
        cup = (p[:, 0] / .25) ** 2
        return np.stack([p[:, 0] * (1 - .12 * bend), y + cup * .035 * (1 - bend) + p[:, 1] * np.cos(a), z + cup * .06 * bend + p[:, 1] * np.sin(a)], 1)
    q = k.box('fabric', (.5, .045, .86), (0, -.0225, -.2), .02, fine=k.hi(16, 6))
    q.bend(shape).move((0, .45, .05))
    k.box('wood', (.3, .025, .3), (0, .41, .0), .006)
    legs(k, 'wood', (-.13, .13), (-.12, .14), .42, .017, .011, .07)


@piece('chair-uph', 'dining', {'fabric': ('velvet', '#3f5a63'), 'metal': DARK}, seats=[[0, .48, .03, 0, 'sit']])
def _(k):
    k.cushion('fabric', (.5, .09, .48), (0, .4, .02), r=.04, crown=.015, pipe='fabric', wrinkle=.001)
    q = k.cushion('fabric', (.92, .36, .065), (0, 0, 0), r=.03, crown=.012, wrinkle=.001, pipe='fabric')
    q.bend(lambda p: np.stack([np.sin(p[:, 0] / .29) * (.265 - p[:, 2]), p[:, 1] + .02 * np.cos(p[:, 0] / .29), .02 - np.cos(p[:, 0] / .29) * (.265 - p[:, 2])], 1)).move((0, .5, .0))
    legs(k, 'metal', (-.18, .18), (-.16, .18), .41, .011, .008, .05)


@piece('chair-wood', 'dining', {'wood': ('whiteoak', '#ffffff'), 'fabric': ('linen', '#d8d1c4')}, seats=[[0, .46, .02, 0, 'sit']])
def _(k):
    k.cushion('fabric', (.46, .05, .44), (0, .41, .02), r=.022, crown=.01, wrinkle=.001)
    k.box('wood', (.46, .03, .42), (0, .39, .02), .006)
    for s in (-1, 1):
        k.tube('wood', curve([(s * .23, 0, .23), (s * .215, .4, .2), (s * .24, .66, .17)], 9), curve([(.012, 0), (.018, 0), (.014, 0)], 9)[:, 0])
        k.tube('wood', curve([(s * .22, 0, -.25), (s * .2, .42, -.19), (s * .2, .7, -.24)], 9), curve([(.012, 0), (.018, 0), (.014, 0)], 9)[:, 0])
    # one bent bar is armrest and back
    k.tube('wood', curve([(-.245, .665, .2), (-.265, .675, .0), (-.2, .72, -.21), (0, .75, -.28), (.2, .72, -.21), (.265, .675, 0), (.245, .665, .2)], 32), .017, flat=1.7)


@piece('stool-bar', 'kitchen', {'fabric': ('leather', '#c4a27c'), 'metal': DARK}, seats=[[0, .72, .02, 0, 'sit']])
def _(k):
    k.cushion('fabric', (.42, .08, .4), (0, .64, 0), r=.036, crown=.012, wrinkle=.001, pipe='fabric')
    q = k.cushion('fabric', (.66, .17, .05), (0, 0, 0), r=.024, crown=.008, wrinkle=.001)
    q.bend(lambda p: np.stack([np.sin(p[:, 0] / .24) * (.23 - p[:, 2]), p[:, 1], .03 - np.cos(p[:, 0] / .24) * (.23 - p[:, 2])], 1)).move((0, .76, 0))
    for s in (-1, 1):
        k.tube('metal', [(s * .15, .78, -.16), (s * .14, .66, -.14)], .008)
    legs(k, 'metal', (-.15, .15), (-.14, .14), .65, .011, .011, .05)
    y = .2
    q = .15 + .05 * (1 - y / .65)
    c = [(-q, y, -q + .01), (q, y, -q + .01), (q, y, q - .01), (-q, y, q - .01)]
    for i in range(4):
        k.tube('metal', [c[i], c[(i + 1) % 4]], .008, sides=8)


@piece('chair-office', 'office', {'fabric': ('tweed', '#2f3338'), 'metal': ('chrome', '#c9ccd0'), 'plastic': ('plastic', '#1c1d20')}, seats=[[0, .48, .04, 0, 'sit']])
def _(k):
    k.cushion('fabric', (.5, .09, .48), (0, .42, .03), r=.042, crown=.012, wrinkle=.001, pipe='plastic')
    q = k.cushion('fabric', (.47, .62, .05), (0, 0, 0), r=.022, crown=.008, wrinkle=0)
    q.bend(lambda p: np.stack([p[:, 0] * (1 - .12 * np.clip((p[:, 1] - .3) / .3, 0, 1) ** 2), p[:, 1], p[:, 2] + .22 * p[:, 0] ** 2 / .235 - .06 * np.sin(p[:, 1] / .62 * math.pi) * -1], 1)).move((0, .55, -.27), (-7, 0, 0))
    k.tube('plastic', curve([(0, .42, -.05), (0, .43, -.25), (0, .56, -.32), (0, .86, -.33)], 14), .022, flat=1.6)
    for s in (-1, 1):
        k.tube('plastic', curve([(s * .2, .42, .0), (s * .29, .45, -.02), (s * .29, .62, -.02)], 9), .014)
        k.box('plastic', (.07, .025, .25), (s * .29, .62, .02), .01)
    k.cyl('metal', .025, .27, (0, .15, 0), .002)
    k.cyl('plastic', .035, .1, (0, .12, 0), .003)
    for i in range(5):
        a = i / 5 * math.tau
        x, z = math.sin(a), math.cos(a)
        k.tube('metal', [(0, .13, 0), (x * .3, .085, z * .3)], [.024, .014])
        k.turned('plastic', [(0, -.022), (.026, -.022), (.03, -.018), (.03, .018), (.026, .022), (0, .022)], (x * .3, .03, z * .3), 14, (0, math.degrees(a), 90))


# ---- storage ---------------------------------------------------------------------------------------------------------

def carcass(k, slot, w, h, d, y=0, t=.018):
    k.box(slot, (w, t, d), (0, y, 0), .002)
    k.box(slot, (w, t, d), (0, y + h - t, 0), .002)
    for s in (-1, 1):
        k.box(slot, (t, h - 2 * t, d), (s * (w - t) / 2, y + t, 0), .002)
    k.box(slot, (w - 2 * t, h - 2 * t, .008), (0, y + t, -d / 2 + .006), .001)


@piece('tv-unit', 'living', {'wood': WALNUT, 'front': ('slats', '#ffffff'), 'metal': DARK}, top=.46)
def _(k):
    w, d = 2.0, .42
    carcass(k, 'wood', w, .34, d, .12)
    k.box('front', (.64, .3, .018), (-.65, .14, d / 2 - .008), .002, grain='y')
    k.box('front', (.64, .3, .018), (.65, .14, d / 2 - .008), .002, grain='y')
    k.box('wood', (.62, .012, d - .04), (0, .285, 0), .002)
    legs(k, 'metal', (-.86, .86), (-.14, .14), .12, .01, .01, 0)


@piece('sideboard', 'dining', {'wood': OAK, 'front': ('paint', '#dcd7cb'), 'metal': BRASS}, top=.8)
def _(k):
    w, h, d = 1.7, .64, .45
    carcass(k, 'wood', w, h, d, .16, .022)
    n = 4
    cw = (w - .05) / n
    for i in range(n):
        x = -(w - .05) / 2 + cw * (i + .5)
        k.box('front', (cw - .005, h - .052, .02), (x, .186, d / 2 - .008), .003)
        s = 1 if i % 2 == 0 else -1
        k.box('metal', (.012, .16, .018), (x + s * (cw / 2 - .035), .42, d / 2 + .009), .004)
    legs(k, 'metal', (-.74, .74), (-.16, .16), .16, .012, .009, .02)


@piece('nightstand', 'bedroom', {'wood': WALNUT, 'metal': BRASS}, top=.48)
def _(k):
    w, d = .48, .4
    carcass(k, 'wood', w, .34, d, .14)
    for i in range(2):
        k.box('wood', (w - .044, .145, .018), (0, .161 + i * .151, d / 2 - .009), .003, grain='x')
        k.cyl('metal', .011, .02, (0, .234 + i * .151, d / 2 - .002), .003, turn=(90, 0, 0), segs=20)
    legs(k, 'metal', (-.19, .19), (-.15, .15), .14, .009, .009, 0)


@piece('dresser', 'bedroom', {'wood': OAK, 'front': ('paint', '#ece7dd'), 'metal': DARK}, top=.82)
def _(k):
    w, h, d = 1.3, .7, .46
    carcass(k, 'wood', w, h, d, .12, .022)
    for r in range(3):
        for c in range(2):
            x = (c - .5) * (w - .044) / 2
            k.box('front', ((w - .05) / 2 - .003, .213, .02), (x, .147 + r * .219, d / 2 - .008), .003)
            k.box('metal', (.14, .01, .016), (x, .147 + r * .219 + .17, d / 2 + .009), .004)
    legs(k, 'wood', (-.56, .56), (-.17, .17), .12, .02, .015, .01)


def wardrobe(k, w, h, d, n, handle=True):
    k.box('wood', (w, .07, d - .05), (0, 0, -.02), .002)
    k.box('wood', (w, h - .07, d - .022), (0, .07, -.011), .003, grain='y')
    cw = w / n
    for i in range(n):
        x = -w / 2 + cw * (i + .5)
        k.box('front', (cw - .005, h - .08, .02), (x, .075, d / 2 - .01), .003, grain='y')
        if handle:
            s = 1 if i % 2 == 0 else -1
            k.box('metal', (.012, .42, .022), (x + s * (cw / 2 - .04), .92, d / 2 + .011), .005)


piece('wardrobe-2', 'bedroom', {'wood': ('whiteoak', '#ffffff'), 'front': ('whiteoak', '#ffffff'), 'metal': DARK})(lambda k: wardrobe(k, 1.0, 2.3, .6, 2))
piece('wardrobe-4', 'bedroom', {'wood': ('paint', '#d9d3c7'), 'front': ('paint', '#d9d3c7'), 'metal': BRASS})(lambda k: wardrobe(k, 2.0, 2.4, .6, 4))


@piece('wardrobe-open', 'bedroom', {'wood': WALNUT, 'metal': DARK, 'cloth': ('linen', '#e8e2d6'), 'cloth2': ('tweed', '#3f4a52'), 'cloth3': ('velvet', '#9c6b52'), 'light': ('light', '#ffe2b8')}, light=[0, 2.1, .1, .9, '#ffdcae', 4])
def _(k):
    w, h, d = 1.6, 2.3, .58
    carcass(k, 'wood', w, h, d, 0, .022)
    k.box('wood', (.022, h - .044, d - .02), (.2, .022, 0), .002)
    k.box('light', (w - .06, .006, .012), (0, h - .03, d / 2 - .05), .001)
    k.tube('metal', [(-w / 2 + .02, 2.0, 0), (.2, 2.0, 0)], .012)
    k.box('wood', (.96, .02, d - .04), (-.3, 2.1, 0), .002)
    for i in range(4):
        k.box('wood', (.56, .02, d - .04), (.5, .45 + i * .45, 0), .002)
    for i in range(2):
        k.box('wood', (.94, .19, .02), (-.3, .03 + i * .2, d / 2 - .02), .003, grain='x')
        k.box('metal', (.16, .01, .014), (-.3, .17 + i * .2, d / 2 - .004), .004)
    n = k.hi(11, 7)
    for i in range(n):
        x = -w / 2 + .1 + i * (.84 / (n - 1))
        L = (.95, 1.15, .8)[i % 3]
        s = ('cloth', 'cloth2', 'cloth3', 'cloth')[i % 4]
        k.cushion(s, (.05, L, .42), (x, 1.93 - L, 0), r=.022, crown=.008, wrinkle=.004).bend(lambda p, L=L: np.stack([p[:, 0], p[:, 1], p[:, 2] * (1 - .55 * np.clip((p[:, 1] - 1.83) / .1, 0, 1))], 1))
    for j in range(4):
        for i in range(3):
            y = .47 + j * .45
            k.cushion(('cloth', 'cloth2', 'cloth3')[(i + j) % 3], (.38, .055, .3), (.5, y + i * .056, 0), r=.024, crown=.006, wrinkle=.003)


@piece('shelf-open', 'living', {'wood': OAK, 'metal': DARK})
def _(k):
    w, h, d = 1.2, 2.0, .34
    for x in (-w / 2 + .012, 0, w / 2 - .012):
        for z in (-d / 2 + .012, d / 2 - .012):
            k.box('metal', (.02, h, .02), (x, 0, z), .002)
        k.box('metal', (.02, .02, d), (x, h - .02, 0), .002)
    for i in range(5):
        k.box('wood', (w, .025, d - .01), (0, .12 + i * .46, 0), .003)


@piece('bookcase-styled', 'office', {'wood': WALNUT, 'book': ('paint', '#b0563c'), 'book2': ('paint', '#e8dfcc'), 'book3': ('paint', '#31485a'), 'decor': ('ceramic', '#f0ece4'), 'metal': BRASS})
def _(k):
    w, h, d = 1.1, 2.2, .32
    carcass(k, 'wood', w, h, d, 0, .024)
    rng = np.random.default_rng(9)
    ys = [.024, .46, .9, 1.34, 1.78]
    for y in ys[1:]:
        k.box('wood', (w - .048, .022, d - .02), (0, y - .022, 0), .002)
    k.box('wood', (.022, .418, d - .02), (.1, .46, 0), .002)
    k.box('wood', (.022, .418, d - .02), (-.15, 1.34, 0), .002)
    for r, y in enumerate(ys):
        spans = {0: [(-.5, .1)], 1: [(-.5, -.1), (.16, .5)], 2: [(-.2, .5)], 3: [(-.5, -.2), (-.1, .28)], 4: [(.0, .5)]}[r]
        for a, b in spans:
            x = a
            while x < b - .03:
                t, bh = rng.uniform(.018, .045), rng.uniform(.2, .32)
                k.box(('book', 'book2', 'book3', 'book2')[rng.integers(4)], (t - .001, bh, rng.uniform(.16, .22)), (x + t / 2, y, .02), .002)
                x += t
    k.turned('decor', [(0, 0), (.05, 0), (.085, .06), (.09, .11), (.05, .18), (.028, .23), (.034, .26), (.026, .26), (.02, .23)], (-.34, .9, .03), 32)
    k.turned('decor', [(0, 0), (.07, 0), (.1, .05), (.07, .1), (.05, .1), (.06, .06)], (.4, 1.34, .02), 32)
    k.turned('metal', [(0, 0), (.05, 0), (.05, .01), (.008, .02), (.008, .1), (.06, .1), (.075, .17), (.06, .24), (0, .25)], (-.32, 1.78, 0), 28, crease=60)
    k.turned('decor', [(0, 0), (.06, 0), (.075, .08), (.05, .17), (.03, .2), (.02, .2)], (.35, .024, .02), 28)


@piece('shoe-bench', 'living', {'wood': OAK, 'fabric': ('linen', '#b7ab97')}, seats=[[-.25, .48, 0, 0, 'sit'], [.25, .48, 0, 0, 'sit']])
def _(k):
    carcass(k, 'wood', 1.0, .42, .36, 0, .022)
    k.box('wood', (.95, .018, .32), (0, .2, 0), .002)
    k.box('wood', (.018, .37, .32), (0, .022, 0), .002)
    k.cushion('fabric', (.98, .06, .35), (0, .42, 0), r=.028, crown=.01, wrinkle=.002, pipe='fabric')
