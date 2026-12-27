"""Wedding hall: champagne damask between gilded mouldings, dusty rose velvet, parquet, tall arched windows on an evening lagoon, crystal chandeliers, a flower arch over the couple's table, a polished dance floor, ten round tables."""
from common import *


def arch_window(S, x, z, w, y0, y1, into, frame='gold'):
    """A tall window with a round head in a side wall at x. into: +1 / -1 along x."""
    r = w / 2
    ys = y1 - r
    window(S, x, z - r, x, z + r, y0, ys, (into, 0), frame=frame, nx=3, ny=3, t=.045, depth=.09)
    a = np.linspace(0, math.pi, 25)
    S.tube(frame, np.stack([np.full(25, x), ys + (r - .03) * np.sin(a), z + (r - .03) * np.cos(a)], 1), .04, 6)
    for q in (.25, .5, .75):
        S.tube(frame, [(x, ys, z), (x, ys + (r - .04) * math.sin(q * math.pi), z + (r - .04) * math.cos(q * math.pi))], .018, 5)
    S.tube(frame, np.stack([np.full(13, x), ys + r * .45 * np.sin(a[::2]), z + r * .45 * np.cos(a[::2])], 1), .018, 5)
    return ys


def flower_stand(S, x, z, h=1.0, y=0.0, s=.95):
    S.lathe('gold', x, y, z, [(.16, 0), (.16, .02), (.05, .05), (.022, .12), (.02, h * .5), (.03, h * .52), (.02, h * .56), (.022, h - .1), (.09, h - .02), (.1, h)], 14)
    S.prop('flowerbunch', x, z, x * 53 + z * 31, y + h - .16, s=s)
    S.prop('flowerbunch', x + .06, z - .05, x * 53 + z * 31 + 140, y + h - .24, s=s * .9)


def build(layouts):
    S = Scene('wedding-registry-office', layouts)
    X, Z, H = 12, 15, 6.4
    S.room = [-X, X, 0, H, -Z, Z]
    S.fine, S.size, S.key, S.grid = True, 2048, .66, 1.7
    S.envat, S.corner_samples = [0, 2.2, 1], 128
    metals(S)
    S.mats['gold'].metal, S.mats['gold'].rough = .7, .26
    S.mat('ivory', 'damask', 1.25, gloss=.35, rough=.42, tint='#d3b487')
    S.mat('mould', tint='#efdfc0', gloss=.25, rough=.4, density=.6)
    S.mat('ceil', 'plaster', 3, tint='#f4e4c6', density=.5)
    S.mat('marble', 'herringbone', 2.6, gloss=.6, rough=.36, tint='#b98a62')
    S.mat('border', 'marbleblack', 1.6, gloss=1, rough=.07)
    S.mat('dance', 'marblebeige', 1.8, gloss=1, rough=.05, tint='#f3dcbb')
    S.mat('danceblack', 'marbleblack', 1.8, gloss=1, rough=.04)
    S.mat('silk', 'jacquard', .7, tint='#e2c497', gloss=.3, rough=.4, density=.8)
    S.mat('blush', 'velvet', .8, tint='#8e3f48', density=.8)
    S.mat('carpet', 'wool', .8, tint='#6e2733')
    S.mat('cloth', 'jacquard', .6, tint='#f0dfc4', gloss=.15, rough=.5, density=.8)
    S.sky = dict(name='harbour', turn=.13, strength=1.0, gain=1.25, max=30, light=(1.0, .92, .84))
    S.sun = dict(dir=(-.86, .34, -.2), w=5, c=(1, .78, .55), angle=1.2)

    S.mat('moss', tint='#24361f', density=.4)
    # floor: beige marble, a grey border, the dance floor inlaid
    D = (-4, 4, 0.0, 8.0)
    S.floor('marble', -X, X, -Z, Z, cut=[(-4.35, 4.35, -.35, 8.35)])
    S.floor('border', -4.35, 4.35, -.35, 8.35, cut=[D])
    n = 8
    for i in range(n):
        for j in range(n):
            S.floor('dance' if (i + j) % 2 == 0 else 'danceblack', -4 + i, -3 + i, j, j + 1)
    S.tube('gold', [(-4.35, .004, -.35), (4.35, .004, -.35), (4.35, .004, 8.35), (-4.35, .004, 8.35)], .012, 4, closed=True)
    S.tube('gold', [(-4, .004, 0), (4, .004, 0), (4, .004, 8), (-4, .004, 8)], .012, 4, closed=True)
    # ceiling with three coffers, coved light
    cof = [(-7.6, 7.6, -13, -6.6), (-7.6, 7.6, -4.6, 8.8), (-7.6, 7.6, 10.4, 14)]
    S.floor('ceil', -X, X, -Z, Z, H - .5, up=False, cut=[(a, b, c, d) for a, b, c, d in cof])
    for a, b, c, d in cof:
        S.floor('ceil', a, b, c, d, H, up=False)
        for p, q in (((a, c), (b, c)), ((b, c), (b, d)), ((b, d), (a, d)), ((a, d), (a, c))):
            S.quad('ceil', (p[0], H - .5, p[1]), (q[0], H - .5, q[1]), (q[0], H, q[1]), (p[0], H, p[1]), out=((a + b) / 2, H - .3, (c + d) / 2), inwards=True)
            strip(S, *p, *q, H - .32, 6 * abs(p[0] - q[0] + p[1] - q[1]), '#ffd9a8', to=(0, 1, 0), v=1.6)
        crown(S, 'mould', [(a, c), (b, c), (b, d), (a, d)], H, .2)
        trim(S, 'gold', [(a, c), (b, c), (b, d), (a, d)], H - .5, .035, .03, closed=True)
    # side walls: four arched windows left, mirrored niches with paintings right, pilasters between
    zs = [-11.4, -5.6, .2, 6.0]
    ww, y0, y1 = 2.6, .7, 4.9
    ys = y1 - ww / 2
    S.wall('ivory', -X, -Z, -X, Z, 0, H - .5, (0, 0), holes=[(z + Z - ww / 2, z + Z + ww / 2, y0, y1) for z in zs])
    for z in zs:
        reveal(S, 'mould', -X, z - ww / 2, -X, z + ww / 2, y0, y1, (-1, 0), .22)
        arch_window(S, -X - .14, z, ww, y0, y1, 1)
        # the corners beside the round head
        a = np.linspace(0, math.pi / 2, 9)
        for s in (-1, 1):
            g = [[(-X - .12, y1, z + s * ww / 2 * math.cos(t)) for t in a], [(-X - .12, ys + ww / 2 * math.sin(t), z + s * ww / 2 * math.cos(t)) for t in a]]
            S.patch('mould', g, out=(-X - 2, 3, z))
        for s in (-1, 1):
            S.curtain('silk', -X + .2, z + s * (ww / 2 + .1), -X + .2, z + s * (ww / 2 + .75), .02, 5.25, folds=6, depth=.07, face=(0, z))
            S.tube('gold', [(-X + .13, 1.5, z + s * (ww / 2 + .08)), (-X + .3, 1.42, z + s * (ww / 2 + .42)), (-X + .13, 1.5, z + s * (ww / 2 + .78))], .022, 6)
        S.curtain('blush', -X + .24, z - ww / 2 - .8, -X + .24, z + ww / 2 + .8, 4.95, 5.4, folds=22, depth=.06, face=(0, z), per=6)
        S.tube('gold', [(-X + .2, 5.42, z - ww / 2 - .95), (-X + .2, 5.42, z + ww / 2 + .95)], .035, 8)
    S.wall('ivory', X, -Z, X, Z, 0, H - .5, (0, 0))
    for z, art in zip(zs, ('lilies', 'jatte', 'sisters', 'clouds')):
        if z < -11:
            continue
        painting(S, art, X - .02, 3.1, z, 1.7, -90, 'gold', border=.09)
        S.spot(X - 1.2, 5.7, z, X, 3.0, z, 50, '#ffe2bd', 60, .8, .06)
        for s in (-1, 1):
            S.spot(X - .5, .3, z + s * 1.9, X - .1, 4, z + s * 1.9, 26, '#ffc48a', 50, .9, .05)
    for sx in (-1, 1):
        for z in (-14.3, -8.5, -2.7, 3.1, 8.9):
            S.box('mould', sx * (X - .06), 0, z, .12, H - .5, .55)
            S.box('mould', sx * (X - .09), 0, z, .18, .35, .68)
            S.box('gold', sx * (X - .1), H - .92, z, .2, .05, .62, bottom=True)
            S.box('mould', sx * (X - .1), H - .86, z, .22, .36, .68, bottom=True)
    # panelled lower walls; every damask field above them has its own gilded frame
    pil = (-14.3, -8.5, -2.7, 3.1, 8.9)
    for a, b in ((-Z, -14.6), (-14.0, -8.8), (-8.2, -3.0), (-2.4, 2.8), (3.4, 8.6), (9.2, Z)):
        wainscot(S, 'mould', X, a, X, b, 1.0, (-1, 0), rail='mould', foot=.26)
        if b - a > 2:
            panels(S, 'gold', X, a + .1, X, b - .1, 1.2, 5.5, (-1, 0), 1, m=.12, w=.035, d=.03)
    for a, b in ((-14.0, -12.75), (-10.05, -8.8), (-8.2, -6.95), (-4.25, -3.0), (-2.4, -1.15), (1.55, 2.8), (3.4, 4.65), (7.35, 8.6), (9.2, 14.8)):
        wainscot(S, 'mould', -X, a, -X, b, 1.0, (1, 0), rail='mould', foot=.26)
    panels(S, 'gold', -X, 9.3, -X, 14.6, 1.2, 5.5, (1, 0), 2, m=.12, w=.035, d=.03)
    for z in pil[1:4]:
        S.prop('sconce3', -X + .13, z, 90, 2.6, s=1.35)
        S.point(-X + .4, 2.85, z, 9, '#ffc98a')
        S.aura((-X + .28, 2.85, z), (-X + .28, 2.87, z), .42, '#ffc98a', .3)
        S.prop('sconce3', X - .13, z, -90, 2.6, s=1.35)
        S.point(X - .4, 2.85, z, 9, '#ffc98a')
        S.aura((X - .28, 2.85, z), (X - .28, 2.87, z), .42, '#ffc98a', .3)
    for s in (-1, 1):
        for z in pil:
            for q in (-.15, 0, .15):
                S.box('gold', s * (X - .125), .42, z + q, .012, H - 1.5, .012)
        # mirrors over gilded consoles on both sides of the doors
        S.prop('console2', s * 6.9, -Z + .32, 0, s=1.15)
        S.solid_box(s * 6.9, -Z + .3, 1.6, .6)
        S.prop('goldmirror', s * 6.9, -Z + .08, 0, 1.35, s=1.45)
        S.prop('goldvase', s * 6.9 - .0, -Z + .34, 0, .98, s=.62)
        S.prop('flowerbunch', s * 6.9, -Z + .34, s * 40, 1.36, s=.7)
        for q in (-.55, .55):
            S.prop('candelabra', s * 6.9 + q, -Z + .34, 0, .98, s=.8)
            S.aura((s * 6.9 + q, 1.45, -Z + .36), (s * 6.9 + q, 1.47, -Z + .36), .3, '#ffc98a', .3)
        S.spot(s * 6.9, 5.6, -Z + 1.6, s * 6.9, 1.4, -Z, 60, '#ffdcb0', 55, .8, .06)
    # end walls
    S.wall('ivory', -X, -Z, X, -Z, 0, H - .5, (0, 0), holes=[(X - 1.7, X + 1.7, 0, 3.4)])
    S.wall('ivory', -X, Z, X, Z, 0, H - .5, (0, 0))
    for a, b in ((-X, -2.0), (2.0, X)):
        wainscot(S, 'mould', a, -Z, b, -Z, 1.0, (0, 1), rail='mould', foot=.26)
        panels(S, 'gold', a + .15, -Z, b - .15, -Z, 1.2, 5.5, (0, 1), 3, w=.035, d=.03)
    # double doors, white with gold mouldings
    reveal(S, 'mould', -1.7, -Z, 1.7, -Z, 0, 3.4, (0, -1), .2)
    for s in (-1, 1):
        S.box('mould', s * .85, 0, -Z - .16, 1.68, 3.38, .06)
        for y, h in ((.25, .8), (1.25, 1.9)):
            panels(S, 'gold', s * .85 - .8, -Z - .13, s * .85 + .8, -Z - .13, y, y + h, (0, 1), 1, w=.03, d=.02)
        S.tube('gold', [(s * .12, 1.0, -Z - .06), (s * .12, 1.5, -Z - .06)], .02, 8)
        S.box('mould', s * 1.82, 0, -Z + .05, .26, 3.55, .12)
    S.box('mould', 0, 3.42, -Z + .06, 4.1, .3, .2, bottom=True)
    S.box('gold', 0, 3.72, -Z + .07, 4.3, .05, .26, bottom=True)
    crown(S, 'mould', [(-X, -Z), (X, -Z), (X, Z), (-X, Z)], H - .5, .24)

    for z in (-14, -5.6, 9.6):
        S.area(0, 4.4, z, 16, .8, 90, '#ffdcb0', to=(0, 1, 0))
    for sx in (-1, 1):
        S.area(sx * 9.8, 4.4, 0, .8, 26, 170, '#ffdcb0', to=(0, 1, 0))
    # the stage
    sx0, z0, hh = 7.2, 9.4, .3
    S.floor('carpet', -sx0, sx0, z0, Z, hh)
    S.quad('carpet', (-sx0, 0, z0 - .9), (sx0, 0, z0 - .9), (sx0, hh, z0), (-sx0, hh, z0), out=(0, -1, z0))
    for s in (-1, 1):
        S.quad('mould', (s * sx0, 0, z0), (s * sx0, 0, Z), (s * sx0, hh, Z), (s * sx0, hh, z0), out=(0, .1, 12))
        S.patch('mould', [[(s * sx0, 0, z0 - .9), (s * sx0, 0, z0)], [(s * sx0, .001, z0 - .9), (s * sx0, hh, z0)]], out=(0, .1, 9))
        S.solid(min(s * 7.15, s * 7.3), max(s * 7.15, s * 7.3), z0 - .9, 14.98)
    glow(S, 0, .03, z0 - .92, 2 * sx0, .02, .02, '#ffd9a0', 2.5)
    # draped backdrop with folds, blush in the middle, warm uplights
    S.curtain('silk', -7.4, 14.75, 7.4, 14.75, hh, 5.75, folds=46, depth=.1, face=(0, 0), per=6)
    for s in (-1, 1):
        S.curtain('blush', s * 2.5, 14.5, s * 3.7, 14.5, hh, 5.75, folds=7, depth=.11, face=(0, 0))
        for q in (1.0, 5.4, 6.6):
            S.spot(s * q, hh + .1, 14.3, s * q, 5, 14.75, 70, '#ffc9a0', 60, .9, .06)
        pts = [(s * (3.7 + 3.7 * t), 5.7 - 1.0 * math.sin(t * math.pi) - .1, 14.35) for t in np.linspace(0, 1, 11)]
        S.tube('silk', pts, .11, 8)
    # a curtain of small lights on the silk
    for i, x in enumerate(np.linspace(-6.9, 6.9, 24)):
        if 2.4 < abs(x) < 3.8:
            continue
        S.bulbs([(x, y + (i % 3) * .22, 14.5) for y in np.arange(1.2, 5.2, .85)], .2, '#ffdca8')
    # flower arch
    R, cy = 2.05, 1.75
    a = np.linspace(-.12 * math.pi, 1.12 * math.pi, 41)
    S.tube('gold', np.stack([R * np.cos(a), cy + hh + R * np.sin(a) * 1.05, np.full(41, 13.7)], 1), .035, 8)
    r = np.random.default_rng(11)
    for i, t in enumerate(np.linspace(-.1 * math.pi, 1.1 * math.pi, 25)):
        k = 1.05 if i % 2 else .85
        S.prop('flowerbunch', R * math.cos(t) + r.uniform(-.08, .08), 13.75, 180 + r.uniform(-35, 35), cy + hh + R * 1.05 * math.sin(t) - .1, s=k, tilt=62)
    for s in (-1, 1):
        for q, zz, k in ((2.1, 13.5, 1.15), (2.6, 13.2, .95), (1.75, 13.15, .8)):
            S.prop('flowerbunch', s * q, zz, 180 + s * 20, hh - .02, s=k, tilt=30)
    # the couple's table
    S.box('cloth', 0, hh, 11.55, 5.3, .76, .95, bevel=.03)
    S.curtain('cloth', -2.68, 11.02, 2.68, 11.02, hh, hh + .755, folds=26, depth=.03, face=(0, 0), per=6)
    S.box('blush', 0, hh + .762, 11.55, 1.5, .006, 1.0)
    S.solid(-2.7, 2.7, 11.02, 12.05)
    for x, k in ((0, 1.15), (-1.2, .8), (1.2, .8)):
        S.prop('flowerbunch', x, 11.42, 180 + x * 20, hh + .72, s=k, tilt=38)
    for x in (-2.2, 2.2):
        S.prop('candelabra', x, 11.5, 0, hh + .77)
        S.effect('glow', x, hh + .77 + .6, 11.5, .5, c='#ffca86')
    for x in (-1.75, -.55, .55, 1.75):
        S.prop('wineglass', x + .2, 11.75, 0, hh + .77)
    S.prop('binder', 2.35, 11.65, -90, hh + .77)
    S.seats('partner', 'greenchair', .04, top=.5 - 0, y=hh)
    for q in ('witness', 'registrar'):
        S.seats(q, 'chiavari', .02, top=.5, y=hh)
    # chandeliers
    chandelier(S, 'chandelier3', 0, 4.0, H - .02, 330, s=1.55)
    for x, z in ((-4.4, -9.8), (4.4, -9.8), (0, -9.8)):
        chandelier(S, 'chandelier3', x, z, H - .02, 150, s=1.1)
    for x, z in ((-5.6, 7.4), (5.6, 7.4), (-5.6, -2.6), (5.6, -2.6), (-4.6, 12.2), (4.6, 12.2)):
        chandelier(S, 'chandelier3', x, z, H - .02, 135, s=.95)
    # warm light up the walls between the windows
    for z in (-8.5, -2.7, 3.1):
        for s in (-1, 1):
            S.spot(s * (X - .6), .25, z, s * (X - .12), 4.5, z, 40, '#ffb97a', 40, .9, .05)
    # guest tables
    for i, (x, z) in enumerate(((-8.7, 6.2), (8.7, 6.2), (-8.7, 1.8), (8.7, 1.8), (-8.7, -2.6), (8.7, -2.6), (-4.3, -5.0), (4.3, -5.0), (-8.7, -7.2), (8.7, -7.2))):
        S.prop('roundtable', x, z, i * 25, tint='#ecd3b4')
        S.solid_box(x, z, 1.45, 1.45)
        S.prop('goldvase', x, z, 0, .76, s=.62)
        S.prop('flowerbunch', x, z, i * 47, 1.13, s=.72)
        S.prop('flowerbunch', x, z, i * 47 + 120, 1.08, s=.62)
        for k in range(3):
            a = k * 2.094 + .5
            S.prop('candleholders', x + .27 * math.sin(a), z + .27 * math.cos(a), k * 100, .76, s=.42)
        for k in range(6):
            a = math.pi / 6 + k * math.pi / 3
            px, pz = x + .68 * math.sin(a), z + .68 * math.cos(a)
            S.disc('gloss', px, .772, pz, .13, 20, tint='#ffffff')
            S.disc('gold', px, .771, pz, .15, 20)
            S.prop('wineglass', x + .55 * math.sin(a + .3), z + .55 * math.cos(a + .3), 0, .765)
    S.seats('guest', 'chiavari', .02, top=.5)
    # runner and flowers from the door to the dance floor
    S.box('carpet', 0, 0, -7.7, 1.8, .008, 14.4)
    for s in (-1, 1):
        S.box('gold', s * .84, .0, -7.7, .035, .0125, 14.4)
    for z in (-12.4, -9.6, -7.0, -2.2):
        for s in (-1, 1):
            flower_stand(S, s * 1.55, z)
            S.solid_box(s * 1.55, z, .34, .34)
    # welcome table with the guest book, sweets and an easel picture
    S.prop('longtable', -6.0, -13.6, 0, s=1.25)
    S.solid_box(-6.0, -13.6, 1.85, 1.2)
    S.prop('flowervase', -6.6, -13.7, 0, .95)
    S.prop('binder', -5.9, -13.3, 0, .95)
    S.prop('candelabra', -5.3, -13.7, 20, .95)
    S.prop('carrotcake', -5.7, -13.8, 0, .95)
    # the cake, beside the stage
    S.prop('roundtable', -9.6, 12.2, 0, s=.8)
    S.solid_box(-9.6, 12.2, 1.4, 1.4)
    S.prop('weddingcake', -9.6, 12.2, 0, .61, s=1.25)
    S.spot(-8.2, 5.8, 10.6, -9.6, 1.2, 12.2, 70, '#ffe6c8', 40, .8)
    for s in (-1, 1):
        flower_stand(S, -9.6 + s * 1.15, 13.1, .9)
    # the grand piano
    S.prop('piano', 9.3, 12.4, 215, solid=False)
    S.solid(8.2, 10.5, 11.1, 13.7)
    S.prop('ottoman', 8.35, 10.85, 215)
    S.solid_box(8.35, 10.85, .55, .5)
    # photo corner: a gold ring with flowers before a wall of leaves, a love seat, warm lights
    S.box('moss', X - .04, 0, -11.75, .08, 3.6, 5.0)
    S.box('gold', X - .06, 3.6, -11.75, .14, .06, 5.1, bottom=True)
    for j, y in enumerate(np.arange(.1, 3.4, .42)):
        for zz in np.arange(-14.0, -9.4, .5):
            S.prop('tree_bush2', X - .02, zz + (.25 if j % 2 else 0), -90 + r.uniform(-25, 25), y, s=.62, tilt=70, tint='#a9b58a')
    a = np.linspace(0, 2 * math.pi, 49)
    S.tube('gold', np.stack([np.full(49, X - .95), 1.55 + 1.3 * np.sin(a), -11.8 + 1.3 * np.cos(a)], 1), .03, 8)
    for t in np.linspace(.75 * math.pi, 1.6 * math.pi, 7):
        S.prop('flowerbunch', X - .95, -11.8 + 1.3 * math.cos(t), -90 + t * 9, 1.5 + 1.3 * math.sin(t), s=.6, tilt=60)
    S.prop('sofa1', X - 1.55, -11.8, -90)
    S.solid(X - 2.0, X, -14.2, -9.5)
    for s in (-1, 1):
        S.spot(X - 3.4, 4.8, -11.8 + s * 1.6, X - .6, 1.3, -11.8, 60, '#ffe6cc', 60, .8)
    for x, z in ((-11.2, -14.2), (-11.2, 14.0), (11.2, 14.2), (3.0, -14.3), (-3.0, -14.3)):
        S.prop('tree_ficus', x, z, x * 40, .1, s=.72, tint='#8fa67e')
        S.box('mould', x, 0, z, .55, .5, .55, bevel=.02)
        S.box('gold', x, .42, z, .57, .02, .57)
        S.solid_box(x, z, .56, .56)
    for x in (-10.4, -8.6, 8.6, 10.4):
        for z in (4, -.4, -5):
            downlight(S, x, z, H - .5, 45)
    return S
