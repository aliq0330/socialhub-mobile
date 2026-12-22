"""Hotel lobby: a double-height hall of pale marble with a dark inlay, round columns with gilded rings, two crystal chandeliers, a glass front on a garden at dusk, a glowing onyx wall behind
the reception, bronze lifts, a gallery with a balustrade, two lounges, a library corner and a grand piano."""
from common import *

WARM = '#ffd6a4'


def build(layouts):
    S = Scene('hotel-lobby', layouts)
    X, Z, H = 14, 12, 7.6
    S.room = [-X, X, 0, H, -Z, Z]
    S.size, S.key, S.grid, S.wb = 1536, .72, 1.8, .6
    S.envat = [0, 2.0, -3.2]
    metals(S)
    S.mat('marble', 'marblewhite', 3.0, gloss=.9, rough=.16, tint='#f7efe2')
    S.mat('inlay', 'marbleblack', 2.0, gloss=1, rough=.06)
    S.mat('beige', 'marblebeige', 2.4, gloss=.9, rough=.08)
    S.mat('wall', 'marblebeige', 3.2, gloss=.35, rough=.25, tint='#f6ead6')
    S.mat('plaster', 'plaster', 3, tint='#f2e8d8')
    S.mat('mould', tint='#f8f2e6', density=.6)
    S.mat('wood', 'walnut', 1.6, gloss=.55, rough=.2)
    S.mat('bronze', tint='#b8854e', gloss=1, rough=.28, metal=.85, density=.6)
    S.mat('velvet', 'fabric', .7, tint='#ffffff')
    S.sky = dict(name='city', turn=.63, strength=.9, gain=1.0, max=20)

    S.floor('marble', -X, X, -Z, Z)
    for (x0, x1, z0, z1) in ((-X + .6, X - .6, -Z + .6, -Z + .8), (-X + .6, X - .6, Z - 4.9, Z - 4.7), (-X + .6, -X + .8, -Z + .6, Z - 4.7), (X - .8, X - .6, -Z + .6, Z - 4.7)):
        S.floor('inlay', x0, x1, z0, z1, .004)
    # the star in the middle
    for r0, r1, m in ((2.75, 2.95, 'inlay'), (1.35, 1.5, 'inlay'), (2.62, 2.7, 'bronze')):
        S.disc(m, 0, .005, .4, r1, 56, inner=r0)
    for i in range(8):
        a, w = i * math.pi / 4, math.pi / 8
        L = 2.6 if i % 2 == 0 else 1.9
        p = lambda t, q: (math.sin(t) * q, .006, .4 + math.cos(t) * q)
        S.patch('inlay', [[p(a, .0), p(a, 0)], [p(a - w * .75, .95), p(a, L)]], out=(0, -1, .4))
        S.patch('beige', [[p(a, .0), p(a, 0)], [p(a, L), p(a + w * .75, .95)]], out=(0, -1, .4))
    # ceiling: a big oval of light and coffers
    S.floor('plaster', -X, X, -Z, Z, H, up=False, cut=[(-9, 9, -8, 5.6)])
    S.floor('plaster', -9, 9, -8, 5.6, H + .5, up=False)
    c = [(-9, -8), (9, -8), (9, 5.6), (-9, 5.6)]
    for p, q in zip(c, c[1:] + c[:1]):
        S.quad('mould', (p[0], H, p[1]), (q[0], H, q[1]), (q[0], H + .5, q[1]), (p[0], H + .5, p[1]), out=(0, H + .2, -1), inwards=True)
        strip(S, *p, *q, H + .1, 7 * (abs(p[0] - q[0]) + abs(p[1] - q[1])), WARM, to=(0, 1, 0), v=1.8)
    trim(S, 'gold', c, H, .05, -.04, closed=True)
    crown(S, 'mould', [(-X, -Z), (X, -Z), (X, Z), (-X, Z)], H, .3)
    # walls
    S.wall('wall', -X, -Z, -X, Z, 0, H, (0, 0)), S.wall('wall', X, -Z, X, Z, 0, H, (0, 0)), S.wall('wall', -X, Z, X, Z, 0, H, (0, 0))
    for p in ([(X, -Z), (X, Z)], [(X, Z), (-X, Z)], [(-X, Z), (-X, -Z)]):
        trim(S, 'inlay', p, 0, .26, .05)
        trim(S, 'gold', p, .26, .025, .055)
    # glass front
    S.wall('wall', -X, -Z, X, -Z, 0, H, (0, 0), holes=[(1.0, 2 * X - 1.0, 0, 6.6)])
    reveal(S, 'mould', -X + 1, -Z, X - 1, -Z, 0, 6.6, (0, -1), .3)
    window(S, -X + 1, -Z - .2, X - 1, -Z - .2, 0, 6.6, (0, 1), frame='bronze', nx=10, ny=4, t=.07, depth=.16)
    for s in (-1, 1):
        for q in (12.75, 7.9):
            S.curtain('velvet', s * (q - .55), -Z + .22, s * (q + .3), -Z + .22, .02, 6.75, folds=6, depth=.08, face=(0, 0), tint='#d8c4a2')
    S.box('bronze', 0, 6.75, -Z + .2, 2 * X - 1.6, .09, .12, bottom=True)
    S.cyl('bronze', 0, 2.75, -Z + .1, 1.75, .25, 36, bottom=True)  # canopy of the round door
    for i in range(4):
        a = math.radians(20 + i * 90)
        S.quad('glass', (0, .03, -Z + .1), (1.6 * math.sin(a), .03, -Z + .1 + 1.6 * math.cos(a)), (1.6 * math.sin(a), 2.7, -Z + .1 + 1.6 * math.cos(a)), (0, 2.7, -Z + .1), alpha=.12)
        S.box('bronze', 1.6 * math.sin(a), 0, -Z + .1 + 1.6 * math.cos(a), .05, 2.75, .05, math.degrees(a), top=False)
    S.cyl('bronze', 0, 0, -Z + .1, .05, 2.75, 10, top=False)
    for s in (-1, 1):
        S.lathe('bronze', 0, 0, -Z + .1, [(1.72, 0), (1.72, .1)], 10, arc=(90 - 36, 90 + 36) if s > 0 else (270 - 36, 270 + 36))
        S.lathe('glass', 0, .1, -Z + .1, [(1.72, 0), (1.72, 2.65)], 10, arc=(90 - 36, 90 + 36) if s > 0 else (270 - 36, 270 + 36), alpha=.1)
        S.solid(min(s * 1.4, s * 1.75), max(s * 1.4, s * 1.75), -Z, -10.9)
    S.solid(-.9, .9, -Z, -11.3)
    rug(S, 0, -6.6, 2.4, 6.6, '#5a1e2a', '#c9a565')

    # columns
    for x in (-4.4, 4.4):
        for z in (-8.6, 5.9):
            S.box('inlay', x, 0, z, 1.0, .4, 1.0, bevel=.03), S.lathe('beige', x, .4, z, [(.46, 0), (.46, .06), (.38, .14), (.36, H - 1.5), (.36, H - 1.3)], 28)
            S.lathe('gold', x, .4, z, [(.47, .02), (.49, .05), (.47, .08)], 28)
            S.lathe('gold', x, H - .95, z, [(.37, 0), (.4, .04), (.38, .1), (.46, .3), (.58, .45), (.58, .5)], 28), S.box('mould', x, H - .45, z, 1.2, .45, 1.2, bottom=True)
            S.solid_box(x, z, .95, .95), S.occluder(x, z, .7, .7, 0, H)
            for a in range(4):
                S.area(x + .75 * math.sin(a * 1.57), .06, z + .75 * math.cos(a * 1.57), .08, .08, 9, WARM, to=(-.05 * math.sin(a * 1.57), 1, -.05 * math.cos(a * 1.57)))

    # pilasters with gilded capitals and wall lamps give the long walls a rhythm
    for s in (-1, 1):
        for z in (-7.6, 1.0, 9.0 if s < 0 else 9.6):
            S.box('beige', s * (X - .12), .26, z, .24, H - .9, .8, bevel=.02), S.box('gold', s * (X - .14), H - .9, z, .3, .06, .9, bottom=True), S.box('mould', s * (X - .15), H - .84, z, .34, .5, .95, bottom=True)
            S.box('gold', s * (X - .13), 1.0, z, .27, .03, .84, bottom=True)
        for z in (-7.6, 1.0):
            S.prop('sconce3', s * (X - .26), z, -s * 90, 2.6, s=1.5), S.point(s * (X - .62), 2.95, z, 34, WARM, r=.12)
        panels(S, 'gold', s * X, -7.0, s * X, .4, 4.9, 6.7, (-s, 0), 3, m=.25, w=.03, d=.02)
        panels(S, 'gold', s * X, 1.6, s * X, 8.4, 3.5 if s > 0 else 4.0, 6.7, (-s, 0), 3 if s > 0 else 2, m=.25, w=.03, d=.02)
    # a round table with a big bouquet on the star
    S.cyl('beige', 0, .74, .4, .8, .05, 40, bottom=True), S.lathe('gold', 0, 0, .4, [(.42, 0), (.42, .04), (.12, .12), (.08, .4), (.2, .7), (.3, .74)], 28), S.solid_box(0, .4, 1.3, 1.3)
    S.prop('goldvase', 0, .4, 0, .79, s=1.0), S.prop('flowerbunch', 0, .4, 40, 1.05, s=1.9), S.prop('flowerbunch', .06, .36, 160, 1.02, s=1.8), S.prop('flowerbunch', -.05, .45, 280, 1.02, s=1.8)

    # reception
    for x0, w in ((0, 8.4),):
        S.box('beige', x0, 0, 9.0, w, 1.12, .9, bevel=.02), S.box('inlay', x0, 1.12, 8.95, w + .2, .06, 1.1, bottom=True, bevel=.015)
        S.box('inlay', x0, 0, 9.0, w + .06, .14, .98)
        for q in np.arange(-3.9, 4.0, .3):
            S.box('gold', q, .22, 8.535, .03, .74, .02)
        glow(S, 0, 1.07, 8.5, w - .1, .03, .02, WARM, 5), S.area(0, 1.0, 8.42, w - .2, .1, 34, WARM)
    S.solid(-4.35, 4.35, 8.45, Z), S.occluder(0, 9, 8.4, 1, 0, 1.18)
    # the onyx wall, lit from behind
    S.box('wood', 0, 0, 11.86, 11.4, 5.4, .28), S.box('gold', 0, 5.4, 11.85, 11.5, .05, .32, bottom=True)
    if 'onyx' not in S.mats:
        S.mat('onyx', 'marblebeige', 3.4, kind='glow', tint='#ffb566')
    S.quad('onyx', (-4.1, 1.3, 11.71), (4.1, 1.3, 11.71), (4.1, 4.9, 11.71), (-4.1, 4.9, 11.71), out=(0, 3, 13), alpha=g2a(1.5), tint='#ffc27c', lm=False)
    S.area(0, 3.1, 11.5, 8, 3.4, 260, '#ffbf7e', to=(0, 0, -1))
    for q in np.linspace(-4.1, 4.1, 6):
        S.box('gold', q, 1.3, 11.7, .035, 3.6, .04)
    for y in (1.3, 3.1, 4.9):
        S.box('gold', 0, y - .017, 11.7, 8.24, .035, .04, bottom=True)
    for s in (-1, 1):
        for y in (1.5, 2.1, 2.7, 3.3, 3.9):
            S.box('wood', s * 4.95, y, 11.6, 1.2, .04, .3, bottom=True)
        for i, y in enumerate((1.54, 2.14, 2.74, 3.34)):
            S.prop(['vaseantique', 'horsestatue', 'vase1', 'books'][(i + (s > 0)) % 4], s * 4.95, 11.62, 180, y, s=[.65, 1.2, 1.0, 1.4][(i + (s > 0)) % 4])
        S.prop('laptop', s * 1.6, 9.05, 0 + s * 10, 1.18), S.prop('desklamp', s * 3.2, 9.0, 180, 1.18), S.prop('flowervase', s * 3.8, 8.85, s * 50, 1.18, s=1.2)
        S.prop('officechair', s * 1.6, 9.9, 180)
    for x in (-3, -1, 1, 3):
        pendant(S, 'pendantglobe', x, 8.9, 2.6, .95, 26, WARM, ceiling=H, s=.7, spot=False)

    # gallery along the north and west walls
    gy = 4.15
    for (x0, x1, z0, z1) in ((-X, -5.9, 9.9, Z), (5.9, X, 9.9, Z)):
        S.box('mould', (x0 + x1) / 2, gy - .3, (z0 + z1) / 2, x1 - x0, .3, z1 - z0, bottom=True, topmat='beige')
        S.box('gold', (x0 + x1) / 2, gy - .32, z0 - .01, x1 - x0, .04, .03, bottom=True)
        rail(S, [(x0 if x0 < 0 else x0, z0 + .06), (x1, z0 + .06)], gy, 1.0, 'bronze', 'bronze', gap=1.0)
        S.area((x0 + x1) / 2, gy - .33, 11, x1 - x0 - 1, 1.2, 80, WARM)
        for q in np.linspace(x0 + 1.4, x1 - 1.4, 3):
            glow(S, q, gy - .305, 10.9, .22, .012, .22, WARM, 5)
        for q in np.linspace(x0 + .8, x1 - .8, 4):
            S.prop('plantbush' if int(q * 10) % 2 else 'fern', q, 10.6, q * 60, gy, s=1.2)
    for s in (-1, 1):
        S.box('mould', s * 5.9, 0, 11.3, .3, gy - .3, 1.4)

    # lifts in the east wall
    for z in (3.4, 5.6, 7.8):
        S.box('inlay', X - .06, 0, z, .12, 3.0, 1.75), S.box('bronze', X - .1, 0, z, .1, 2.75, 1.44)
        for s in (-1, 1):
            S.box('bronze', X - .16, 0, z + s * .345, .03, 2.68, .67)
            panels(S, 'gold', X - .175, z + s * .345 - .31, X - .175, z + s * .345 + .31, .2, 2.5, (-1, 0), 1, m=.03, w=.02, d=.012)
        S.box('black', X - .15, 2.82, z, .05, .13, .5, bottom=True), glow(S, X - .18, 2.86, z, .015, .05, .14, '#ffb060', 6)
        S.spot(X - 1.2, H - .4, z, X - 1.0, 0, z, 90, WARM, 50, .8)
    glow(S, X - .1, 1.15, 4.5, .02, .07, .05, WARM, 5)
    S.prop('luggagecart', 11.6, 9.0, 60), S.solid_box(11.6, 9.0, .9, .9)
    S.prop('suitcase1', 11.6, 9.0, 60, .24, s=.36), S.prop('suitcase2', 11.62, 9.02, 66, .44, s=.33)
    for z in (2.2, 9.0):
        S.prop('sidetabletall', X - .5, z, 0), S.prop('vaseantique', X - .5, z, 0, .75, s=.75), S.solid_box(X - .5, z, .45, .45)

    # the two lounges
    for sx, col, art in ((-1, '#23413c', ('lilies', 'wave')), (1, '#3a2a2a', ('stoke', 'brook'))):
        x, z = sx * 8.2, -3.2
        rug(S, x, z, 6.2, 5.6, '#d9c7a4' if sx < 0 else '#c9ad8c', '#8a6b43', inner='#e2d3b4' if sx < 0 else '#d6bfa0')
        S.prop('sofachester' if sx < 0 else 'sofa1', x, z - 2.2, 0, s=1.0 if sx < 0 else 1.12), S.prop('sofachester' if sx < 0 else 'sofa1', x, z + 2.2, 180, s=1.0 if sx < 0 else 1.12)
        S.solid_box(x, z - 2.55, 2.2, .45), S.solid_box(x, z + 2.55, 2.2, .45)
        S.cyl('beige', x, .4, z, .62, .05, 32, bottom=True), S.cyl('gold', x, 0, z, .46, .4, 28, top=False), S.solid_box(x, z, 1.0, 1.0)
        S.prop('flowervase', x, z, 0, .45, s=1.1), S.prop('books', x + .3, z - .25, 40, .45, s=.7), S.prop('teaset', x - .3, z + .22, 20, .45)
        for q in (-1, 1):
            S.prop('sidetable', x + q * 1.65, z - 2.35, 0, s=.95), S.solid_box(x + q * 1.65, z - 2.35, .5, .45)
            S.prop('desklamp' if q > 0 else 'vase2', x + q * 1.65, z - 2.35, 0, .52)
        S.prop('floorlamp3', x + sx * 2.9, z + 2.2, 0, s=1.05), S.point(x + sx * 2.9, 1.5, z + 2.2, 26, WARM, r=.16), S.solid_box(x + sx * 2.9, z + 2.2, .35, .35)
        chandelier(S, 'chandelier1', x * .72, z + .4, H + .48, 420, WARM, s=1.9, soft=.4)
        painting(S, art[0], sx * (X - .02), 3.2, -5.2, 2.0, -sx * 90, 'gold', border=.1), painting(S, art[1], sx * (X - .02), 3.2, -1.4, 1.7, -sx * 90, 'gold', border=.1)
        for q in (-5.2, -1.4):
            S.spot(sx * (X - 1.9), 6.6, q, sx * X, 3.1, q, 90, WARM, 50, .8)
        S.box('wood', sx * (X - .3), 0, -3.3, .5, .85, 3.6, bevel=.015), S.box('inlay', sx * (X - .3), .85, -3.3, .56, .04, 3.7, bottom=True), S.solid(min(sx * (X - .6), sx * X), max(sx * (X - .6), sx * X), -5.2, -1.4)
        S.prop('goldvase', sx * (X - .3), -4.6, 0, .89), S.prop('marblebust', sx * (X - .3), -3.3, -sx * 90, .89), S.prop('goldvase', sx * (X - .3), -2.0, 0, .89)
    S.seats('l5', 'greenchair', .04, top=.49), S.seats('l6', 'greenchair', .04, top=.49), S.seats('m5', 'armchair1', .04, top=.46), S.seats('m6', 'armchair1', .04, top=.46)
    for q in 'lm':
        for i in (1, 2, 3, 4):
            S.cushion(f'{q}{i}', .45 if q == 'l' else .5)

    # library corner with the chess table
    rug(S, -9.6, 7.0, 5.6, 5.0, '#5a2a26', '#cbb084', inner='#6a332c')
    S.prop('table_round1', -9.2, 6.2, 0, s=1.0), S.prop('chess', -9.2, 6.2, 0, .762, s=1.05), S.solid_box(-9.2, 6.2, .9, .9)
    S.seats('chess', 'leatherchair', .1, top=.46, s=.82), S.seats('read', 'clubchair', .1, top=.42, s=.72)
    for z in (5.2, 7.4):
        S.prop('bookcase1', -X + .26, z, 90, s=1.1)
    S.solid(-X, -X + .5, 4.0, 8.6)
    S.prop('floorlamp3', -11.2, 10.4, 0), S.point(-11.2, 1.45, 10.4, 26, WARM, r=.16), S.solid_box(-11.2, 10.4, .35, .35)
    S.prop('clocktall', -13.4, 10.9, 135), S.solid_box(-13.4, 10.9, .6, .6)
    for q in (-12.2, -7.6):
        painting(S, 'heron' if q < -10 else 'cliff', q, 2.2, Z - .02, 1.2, 180, 'gold')

    # piano by the windows and big plants
    S.prop('piano', 9.6, -9.4, 20), S.solid(8.7, 10.6, -10.7, -8.1), S.prop('ottoman', 9.1, -7.7, 20), S.solid_box(9.1, -7.7, .6, .45)
    for x, z, k in ((-12.7, -10.8, 1), (12.9, -10.8, 1), (-5.9, -10.9, .85), (5.9, -10.9, .85), (-12.9, 2.6, .9), (6.3, 9.2, .8), (-5.6, 8.6, .8)):
        S.lathe('gold', x, 0, z, [(.22, 0), (.36, .3), (.4, .6), (.36, .62)], 24), S.prop('tree_ficus', x, z, x * 37, .5, s=k), S.solid_box(x, z, .8, .8)
    S.prop('luggagecart', -9.6, -10.2, 80), S.solid_box(-9.6, -10.2, 1.0, .7), S.prop('suitcase2', -9.6, -10.2, 80, .24, s=.36)
    for x, z in ((-2.8, -10), (2.8, -10), (0, 7.2), (-2.8, 7.2), (2.8, 7.2), (11.8, -8.4), (-11.8, -8.4), (11.8, .8), (-11.8, .8)):
        downlight(S, x, z, H, 130, WARM)
    return S
