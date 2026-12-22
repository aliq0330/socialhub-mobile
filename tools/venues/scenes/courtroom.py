"""Courtroom: walnut panelling between stone pilasters, a coffered ceiling, tall windows with morning light, a raised bench under brass scales, green leather, brass rails, wooden gallery benches."""
from common import *


def build(layouts):
    S = Scene('courtroom', layouts)
    X, Z, H = 10, 11, 6.6
    S.room = [-X, X, 0, H, -Z, Z]
    S.size, S.key, S.grid, S.wb = 1536, .8, 1.5, .7
    S.envat = [0, 2.0, 0]
    metals(S)
    S.mat('floor', 'parquet', 2.4, gloss=.5, rough=.2, tint='#d8b999')
    S.mat('wood', 'walnut', 1.5, gloss=.45, rough=.25)
    S.mat('dark', 'darkwood', 1.5, gloss=.45, rough=.25)
    S.mat('plaster', 'plaster', 3, tint='#ece3d2')
    S.mat('white2', tint='#f4efe4', density=.6)
    S.mat('stone', 'marblebeige', 2, gloss=.5, rough=.2, tint='#efe4d2')
    S.mat('carpet', 'fabric', .8, tint='#23473d')
    S.mat('carpet2', 'fabric', .8, tint='#7a2430')
    S.mat('leather', tint='#ffffff', gloss=.35, rough=.45)
    S.sky = dict(name='garden', turn=.05, strength=1.1, gain=1.0, max=30)
    S.sun = dict(dir=(-.8, .55, -.1), w=7, c=(1, .9, .74), angle=.9)

    S.floor('floor', -X, X, -Z, Z)
    S.box('carpet2', 0, 0, -5.2, 1.9, .008, 11.4)
    S.box('brass', -.95, 0, -5.2, .02, .012, 11.4), S.box('brass', .95, 0, -5.2, .02, .012, 11.4)
    S.box('carpet', 0, 0, 4.3, 13.2, .008, 4.9)
    # walls: panelling up to 3.2 m, plaster above, windows on the west side
    wz, ww, y0, y1 = [-7.6, -3.0, 1.6, 6.2], 1.9, 1.5, 5.4
    holes = [(z + Z - ww / 2, z + Z + ww / 2, y0, y1) for z in wz]
    S.wall('plaster', -X, -Z, -X, Z, 0, H, (0, 0), holes=holes)
    S.wall('plaster', X, -Z, X, Z, 0, H, (0, 0))
    S.wall('plaster', -X, -Z, X, -Z, 0, H, (0, 0), holes=[(X - 1.35, X + 1.35, 0, 3.1)])
    S.wall('plaster', -X, Z, X, Z, 0, H, (0, 0))
    for z in wz:
        reveal(S, 'white2', -X, z - ww / 2, -X, z + ww / 2, y0, y1, (-1, 0), .3)
        window(S, -X - .2, z - ww / 2, -X - .2, z + ww / 2, y0, y1, (1, 0), frame='white', nx=2, ny=4, t=.055, sill='stone')
        for s in (-1, 1):
            S.curtain('carpet2', -X + .16, z + s * (ww / 2 + .02), -X + .16, z + s * (ww / 2 + .5), 1.0, 5.75, folds=5, depth=.06, face=(0, z))
        S.tube('brass', [(-X + .16, 5.78, z - 1.6), (-X + .16, 5.78, z + 1.6)], .03, 8)
    hp = 1.35
    def dado(x0, z0, x1, z1, into, top, n):
        L = math.hypot(x1 - x0, z1 - z0)
        ry = math.degrees(math.atan2(-(z1 - z0), x1 - x0))
        cx, cz = (x0 + x1) / 2 + into[0] * .03, (z0 + z1) / 2 + into[1] * .03
        S.box('wood', cx, 0, cz, L, top, .06, ry)
        o = (into[0] * .06, into[1] * .06)
        panels(S, 'dark', x0 + o[0], z0 + o[1], x1 + o[0], z1 + o[1], .3, top - .12, into, n, m=.09, w=.05, d=.03)
        S.box('dark', cx + into[0] * .03, top, cz + into[1] * .03, L, .07, .14, ry, bottom=True)
        S.box('dark', cx + into[0] * .02, 0, cz + into[1] * .02, L, .2, .09, ry)
    dado(-X, -Z, -X, Z, (1, 0), hp, 18)
    dado(X, -Z, X, Z, (-1, 0), 3.2, 14)
    dado(-X, -Z, -1.6, -Z, (0, 1), 3.2, 6), dado(1.6, -Z, X, -Z, (0, 1), 3.2, 6)
    dado(-X, Z, X, Z, (0, -1), 3.6, 14)
    for z in (-10.4, -5.3, -.7, 3.9, 8.4):
        for s in (-1, 1):
            S.box('stone', s * (X - .12), 0, z, .24, H - .5, .62), S.box('stone', s * (X - .17), 0, z, .34, .5, .78)
            S.box('stone', s * (X - .18), H - .85, z, .36, .35, .82, bottom=True)
    # ceiling: coffers
    S.floor('plaster', -X, X, -Z, Z, H, up=False)
    for x in np.linspace(-X, X, 6):
        S.box('white2', x, H - .42, 0, .34, .42, 2 * Z, bottom=True, top=False)
    for z in np.linspace(-Z, Z, 6):
        S.box('white2', 0, H - .42, z, 2 * X, .42, .34, bottom=True, top=False)
    for i in range(5):
        for j in range(5):
            x, z = -8 + i * 4, -8.8 + j * 4.4
            trim(S, 'brass', [(x - 1.8, z - 2.0), (x + 1.8, z - 2.0), (x + 1.8, z + 2.0), (x - 1.8, z + 2.0)], H - .06, .03, .03, closed=True)
            if (i, j) not in ((1, 1), (3, 1), (1, 3), (3, 3)) and i % 2 == 0:
                downlight(S, x, z, H, 65, '#ffeed8')
    for x, z in ((-4, -4.4), (4, -4.4), (-4, 4.4), (4, 4.4)):
        chandelier(S, 'chandeliergold', x, z, H - .02, 130, '#ffe3bd', s=1.0)

    # doors
    reveal(S, 'dark', -1.35, -Z, 1.35, -Z, 0, 3.1, (0, -1), .22)
    for s in (-1, 1):
        S.box('wood', s * .67, 0, -Z - .18, 1.33, 3.1, .06)
        for y, h in ((.25, .8), (1.2, 1.7)):
            panels(S, 'dark', s * .67 - .62, -Z - .15, s * .67 + .62, -Z - .15, y, y + h, (0, 1), 1, w=.05, d=.03)
        S.tube('brass', [(s * .1, 1.0, -Z - .09), (s * .1, 1.45, -Z - .09)], .018, 8)
        S.box('dark', s * 1.47, 0, -Z + .1, .26, 3.35, .2)
    S.box('dark', 0, 3.35, -Z + .11, 3.4, .34, .26, bottom=True)
    S.prop('clockwall', 0, -Z + .04, 0, 4.7, s=1.8)

    # judge's dais, bench, wall
    d = .5
    S.floor('carpet', -5.2, 5.2, 7.6, Z, d)
    S.quad('carpet', (-5.2, 0, 6.8), (5.2, 0, 6.8), (5.2, d, 7.6), (-5.2, d, 7.6), out=(0, -1, 7.4))
    for s in (-1, 1):
        S.quad('carpet', (s * 5.2, d, 7.6), (s * 5.2, d, Z), (s * 5.7, 0, Z), (s * 5.7, 0, 7.6), out=(s * 5, -1, 9))
        S.patch('carpet', [[(s * 5.2, 0, 6.8), (s * 5.7, 0, 7.6)], [(s * 5.2, d, 7.6), (s * 5.2, d, 7.6)]], out=(0, -1, 8))
    BZ = 8.55
    S.box('wood', 0, 0, BZ - .2, 7.6, 1.62, .1), S.box('wood', 0, d, BZ + .1, 7.5, .74, .72, topmat='leather')
    S.box('dark', 0, 1.62, BZ - .16, 7.8, .07, .34, bottom=True)
    S.box('dark', 0, 0, BZ - .27, 7.7, .24, .08)
    panels(S, 'dark', -3.7, BZ - .25, 3.7, BZ - .25, .36, 1.48, (0, -1), 7, m=.08, w=.06, d=.035)
    S.box('wood', 0, 0, BZ - .3, 2.2, 1.78, .18), S.box('dark', 0, 1.78, BZ - .26, 2.36, .07, .38, bottom=True)
    for s in (-1, 1):
        S.box('wood', s * 3.75, 0, BZ + .02, .1, 1.62, .9)
    S.solid(-3.85, 3.85, 7.95, 9.05), S.occluder(0, 8.45, 7.6, .5, 0, 1.6)
    # brass scales on the front of the bench and, large, on the wall
    def scales(x, y, z, k, f):
        S.tube('brass', [(x, y - .5 * k, z), (x, y + .5 * k, z)], .022 * k, 8)
        S.tube('brass', [(x - .5 * k, y + .3 * k, z), (x, y + .4 * k, z), (x + .5 * k, y + .3 * k, z)], .02 * k, 8)
        S.lathe('brass', x, y + .5 * k, z, [(.02 * k, 0), (.055 * k, .04 * k), (.02 * k, .1 * k), (.001, .12 * k)], 10)
        S.lathe('brass', x, y - .56 * k, z, [(.2 * k, 0), (.2 * k, .03 * k), (.05 * k, .08 * k)], 16)
        for s in (-1, 1):
            q = x + s * .5 * k
            for u in (-.17, 0, .17):
                S.tube('brass', [(q, y + .3 * k, z), (q + u * k, y - .12 * k, z + (.08 * k * f if u == 0 else 0))], .006 * k, 4)
            S.lathe('brass', q, y - .2 * k, z, [(.02 * k, 0), (.13 * k, .03 * k), (.19 * k, .085 * k)], 16)
    scales(0, 1.2, BZ - .44, .72, -1)
    S.box('dark', 0, 0, Z - .09, 5.2, 5.4, .18), S.box('wood', 0, .2, Z - .2, 4.6, 4.9, .06)
    panels(S, 'dark', -2.2, Z - .23, 2.2, Z - .23, .7, 5.0, (0, -1), 1, m=.02, w=.08, d=.05)
    S.box('stone', 0, 5.4, Z - .16, 5.7, .22, .34, bottom=True)
    a = np.linspace(0, 2 * math.pi, 41)
    S.tube('brass', np.stack([1.05 * np.sin(a), 3.75 + 1.05 * np.cos(a), np.full(41, Z - .26)], 1), .035, 8)
    scales(0, 3.7, Z - .34, 1.25, -1)
    S.spot(0, 6.0, 8.8, 0, 3.7, Z, 130, '#ffe6bf', 45, .8)
    for s in (-1, 1):
        S.area(s * 2.72, 2.7, Z - .1, 4.6, .06, 40, '#ffd9a0', to=(s, 0, -.3))
        # flags on brass poles
        S.cyl('brass', s * 4.6, d, 10.3, .2, .05, 18), S.cyl('brass', s * 4.6, d, 10.3, .02, 2.9, 8)
        S.lathe('gold', s * 4.6, d + 2.9, 10.3, [(.01, 0), (.05, .06), (.001, .16)], 10)
        S.curtain('carpet2' if s < 0 else 'carpet', s * 4.6 - .2, 10.28, s * 4.6 + .26, 10.28, d + 1.2, d + 2.8, folds=3, depth=.07, face=(s * 4.6, 0))
        S.solid_box(s * 4.6, 10.3, .4, .4)
        S.prop('sconce2', s * 3.6, Z - .1, 180, 3.0, s=1.3), S.point(s * 3.6, 3.1, Z - .45, 14, '#ffd9a0')
    S.seats('judge', 'judgechair', .08, top=.52, y=d), S.seats('bench', 'judgechair', .08, top=.52, y=d)
    top = d + .74
    S.prop('gavel', .5, BZ + .12, 200, top, s=1.1)
    for x in (-2.4, 0, 2.4):
        S.prop('binder', x - .45, BZ + .1, 180 + x * 4, top), S.prop('notepads', x, BZ + .16, 176, top)
        S.prop('desklamp', x + .85, BZ + .05, 200, top)
        S.point(x + .7, top + .4, BZ + .15, 5, '#ffe2b0')
    # clerk
    S.box('wood', -3, 0, 6.2, 3.2, .76, .8, bevel=.015), S.box('leather', -3, .76, 6.2, 3.0, .006, .62, tint='#23473d')
    panels(S, 'dark', -4.5, 5.8, -1.5, 5.8, .12, .68, (0, -1), 3, m=.07, w=.05, d=.03)
    S.solid(-4.65, -1.35, 5.75, 6.62)
    S.prop('laptop', -3, 6.15, 0, .77), S.prop('books', -4.0, 6.2, 20, .77), S.prop('stationery', -2.0, 6.2, 180, .77)
    S.seats('clerk', 'officechair', .02, top=.5)
    # lawyers' tables
    for s in (-1, 1):
        x = s * 3.8
        S.box('wood', x, .7, 3.7, 3.4, .07, 1.0, bottom=True, bevel=.015), S.box('leather', x, .77, 3.7, 3.1, .005, .74, tint='#23473d' if s > 0 else '#5e1f2a')
        for q in (-1, 1):
            S.box('wood', x + q * 1.45, 0, 3.7, .5, .7, .9)
        S.box('wood', x, .2, 4.1, 2.5, .5, .05)
        S.solid_box(x, 3.7, 3.4, 1.0)
        S.prop('notepads', x - 1, 3.55, 5, .775), S.prop('binder', x + .9, 3.6, -8, .775), S.prop('books', x + .1, 3.8, 30, .775), S.prop('wineglass', x - .45, 3.75, 0, .775, s=.8)
        S.prop('desklamp', x + s * 1.4, 3.9, 160, .775), S.point(x + s * 1.2, 1.2, 3.75, 4, '#ffe2b0')
        for q in (-1.0, 1.0):
            S.cyl('black', x + q * .5, .775, 3.95, .05, .015, 12), S.tube('black', [(x + q * .5, .78, 3.95), (x + q * .5, 1.0, 3.9), (x + q * .5, 1.08, 3.82)], .008, 6)
    S.seats('prosecution', 'leatherchair', .1, top=.46, s=.78), S.seats('defence', 'leatherchair', .1, top=.46, s=.78)
    # witness stand
    w = .45
    S.floor('carpet', 5.72, 7.68, 5.5, 7.3, w), S.quad('carpet', (5.72, w, 7.3), (7.68, w, 7.3), (7.68, 0, 7.7), (5.72, 0, 7.7), out=(6.7, -1, 7))
    for x0, x1, za, zb in ((5.72, 5.84, 5.5, 7.3), (7.56, 7.68, 5.5, 7.3), (5.72, 7.68, 5.5, 5.62)):
        S.box('wood', (x0 + x1) / 2, 0, (za + zb) / 2, x1 - x0, 1.3, zb - za), S.box('dark', (x0 + x1) / 2, 1.3, (za + zb) / 2, x1 - x0 + .08, .06, zb - za + .08, bottom=True)
        S.solid(x0, x1 + .02, za, zb + .02)
    panels(S, 'dark', 5.8, 5.5, 7.6, 5.5, .2, 1.18, (0, -1), 2, m=.08, w=.05, d=.03)
    S.occluder(6.7, 5.56, 1.96, .12, 0, 1.3)
    S.tube('black', [(6.7, 1.36, 5.56), (6.7, 1.6, 5.6), (6.7, 1.68, 5.7)], .009, 6)
    S.seats('witness', 'leatherchair', .1, top=.46, y=w, s=.78)
    # the bar with its swing gate
    for s in (-1, 1):
        L = 8.9
        x = s * 5.15
        S.box('dark', x, .86, 1.0, L, .08, .16, bottom=True), S.box('dark', x, .08, 1.0, L, .07, .1, bottom=True)
        for q in np.linspace(x - L / 2 + .1, x + L / 2 - .1, 30):
            S.lathe('wood', q, .15, 1.0, [(.028, 0), (.028, .1), (.014, .16), (.036, .34), (.016, .54), (.026, .6), (.026, .71)], 7)
        S.box('wood', s * .72, 0, 1.0, .14, 1.06, .18), S.lathe('brass', s * .72, 1.06, 1.0, [(.05, 0), (.065, .05), (.001, .12)], 10)
        S.solid_box(x, 1.0, L, .24)
    # gallery benches
    for z in (-.1, -1.45, -2.8, -4.15):
        for x in (-2.05, 2.05):
            W = 2.55
            S.box('wood', x, .38, z + .02, W, .06, .48, bottom=True, bevel=.015)
            S.box('leather', x, .44, z + .02, W - .1, .045, .44, bevel=.02, tint='#23473d')
            S.box('wood', x, .4, z - .27, W, .62, .05), S.box('dark', x, 1.02, z - .27, W, .05, .1, bottom=True)
            for e in (-1, 1):
                S.box('wood', x + e * (W / 2 + .02), 0, z - .03, .06, .7, .58, bevel=.01), S.box('wood', x + e * (W / 2 + .02), .7, z - .25, .06, .36, .14)
            S.solid(x - W / 2 - .05, x + W / 2 + .05, z - .33, z - .2)
    S.cushion('gallery', .47)
    # books, busts, plants, pictures
    for z in (7.5, 9.6):
        S.prop('bookcase2' if z < 8 else 'bookcase1', X - .32, z, -90)
    S.solid(X - .6, X, 6.4, 10.8)
    for z in (-9.3, -.7):
        for s in (1,):
            S.box('stone', X - .5, 0, z, .44, 1.15, .44, bevel=.02), S.prop('marblebust', X - .5, z, -90, 1.15), S.solid_box(X - .5, z, .5, .5)
            S.spot(X - 1.8, 5.6, z, X - .5, 1.5, z, 40, '#ffe6c4', 30, .7)
    for x, z in ((-9.2, -10.1), (-9.2, 9.9), (3.4, -10.3)):
        S.cyl('stone', x, 0, z, .3, .5, 20, r2=.36), S.prop('tree_ficus', x, z, x * 30, .4, s=.72), S.solid_box(x, z, .66, .66)
    for z, a in ((-7.8, 'cliff'), (-3.0, 'road'), (3.6, 'boats')):
        painting(S, a, X - .02, 4.4, z, 1.5, -90, 'gold', border=.09)
        S.spot(X - 1.5, 6.0, z, X, 4.3, z, 45, '#ffe6c4', 50, .8)
    for x, a in ((-5.8, 'heron'), (5.8, 'rainyday')):
        painting(S, a, x, 4.5, -Z + .02, 1.4, 0, 'gold', border=.09)
    for x in (-8.9, -7.6):
        S.prop('gallinera', x, .1 - 10.3 + .2, 0) if x > -8 else None
    return S
