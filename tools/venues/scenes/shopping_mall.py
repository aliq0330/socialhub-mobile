"""Shopping mall: a daylit atrium under a glass vault, shops with dressed windows along both sides, a pair of escalators that people ride to the food floor, two more floors of galleries,
a glass lift, a fountain, planted islands, hanging lights and a big screen."""
from common import *

WARM = '#ffe0b8'


def build(layouts):
    S = Scene('shopping-mall', layouts)
    X, Z, H = 22, 15, 14.5
    F, E = 4.2, 7.0  # the food floor's height and its edge
    F2 = 8.2
    S.room = [-X, X, 0, H, -Z, Z]
    S.size, S.key, S.grid, S.wb = 2048, .68, 2.2, .6
    S.envat = [0, 2.2, -2]
    metals(S)
    S.mat('floor', 'marblewhite', 3.2, gloss=.75, rough=.18, tint='#f6f1ea')
    S.mat('dark', 'terrazzodark', 2.4, gloss=.7, rough=.18)
    S.mat('terr', 'terrazzo', 2.4, gloss=.5, rough=.25, tint='#f3eadd')
    S.mat('plaster', 'plaster', 3.2, tint='#f6f3ee')
    S.mat('slab', tint='#f7f4ee', gloss=.2, rough=.4, density=.7)
    S.mat('wood', 'oak', 1.6, gloss=.3, rough=.3, tint='#d9b184')
    S.mat('shopfloor', 'planks', 2.2, gloss=.3, rough=.35, tint='#d8c0a0')
    S.mat('tilew', 'tilewhite', 1.0, gloss=.6, rough=.15)
    S.mat('green', 'tilelong', .9, gloss=.6, rough=.15, tint='#5d8a72')
    S.mat('cloth', 'fabric', .6)
    S.mat('soil', 'gravel', 1.2, tint='#5d4634')
    S.sky = dict(name='clouds', turn=-.3, strength=1.25, gain=1.0, max=9)
    a_, e_ = math.radians((.595 - .5 + .3) * 360), math.radians(46)
    S.sun = dict(dir=(math.sin(a_) * math.cos(e_), math.sin(e_), math.cos(a_) * math.cos(e_)), w=3.2, c=(1, .94, .84), angle=1.2)

    # ---- floors
    S.floor('floor', -X, X, -Z, E, cut=[(-17, 17, -14, -13.6), (-17, 17, 5.0, 5.4), (-17, -16.6, -13.6, 5.0), (16.6, 17, -13.6, 5.0)])
    for r in ((-17, 17, -14, -13.6), (-17, 17, 5.0, 5.4), (-17, -16.6, -13.6, 5.0), (16.6, 17, -13.6, 5.0)):
        S.floor('dark', *r)
    S.disc('dark', 0, .005, -7, 4.6, 56, inner=4.2), S.disc('terr', 0, .006, -7, 4.2, 56, inner=2.0)
    S.floor('terr', -X, X, E, Z, F)

    # ---- shells: side walls, back wall, glass front, vault
    for s in (-1, 1):
        S.wall('plaster', s * X, -Z, s * X, Z, 0, 12.2, (0, 0))
    S.wall('plaster', -X, Z, X, Z, F, 12.2, (0, 0), holes=[(6, 2 * X - 6, F2 + .3, 11.6)])
    window(S, -X + 6, Z + .1, X - 6, Z + .1, F2 + .3, 11.6, (0, -1), frame='white', nx=12, ny=2, t=.08, portal=False)
    S.wall('plaster', -X, -Z, X, -Z, 0, 12.2, (0, 0), holes=[(2, 2 * X - 2, 0, 11.4)])
    window(S, -X + 2, -Z - .15, X - 2, -Z - .15, 0, 11.4, (0, 1), frame='white', nx=16, ny=6, t=.08, depth=.2)
    a = np.linspace(0, math.pi, 17)
    arc = lambda x, r=0: np.stack([x, 12.2 + (3.4 + r) * np.sin(a), (Z - 1.5 + r) * np.cos(a)], 1) if np.ndim(x) else np.stack([np.full(17, x), 12.2 + (3.4 + r) * np.sin(a), (Z - 1.5 + r) * np.cos(a)], 1)
    for s in (-1, 1):
        S.floor('slab', -X, X, *sorted((s * (Z - 1.5), s * Z)), 12.2, up=False), S.box('slab', 0, 11.7, s * (Z - 1.6), 2 * X, .5, .2, bottom=True)
        strip(S, -X + .3, s * (Z - 1.75), X - .3, s * (Z - 1.75), 11.72, 420, WARM, v=4)
    for i, x in enumerate(np.linspace(-X, X, 12)):
        S.tube('white', arc(x), .13, 6), S.tube('steel', [(x, 12.35, -Z + 1.6), (x, 12.35, Z - 1.6)], .035, 5) if i % 2 else None
    for k in range(1, 16):
        S.tube('white', [(-X, 12.2 + 3.4 * math.sin(a[k]), (Z - 1.5) * math.cos(a[k])), (X, 12.2 + 3.4 * math.sin(a[k]), (Z - 1.5) * math.cos(a[k]))], .05 if k % 4 else .11, 5)
    S.patch('glass', np.stack([arc(-X, .05), arc(X, .05)]), alpha=.06)
    for s in (-1, 1):
        g = np.stack([arc(s * X), np.stack([np.full(17, s * X), np.full(17, 12.2), (Z - 1.5) * np.cos(a)], 1)])
        S.patch('plaster', g, out=(0, 13, 0), inwards=True, density=.5)

    # ---- the galleries: slabs on both sides (two floors) and the food floor's edge, all with glass rails
    G = 15.4  # inner edge of the side galleries
    for s in (-1, 1):
        for y in (F, F2):
            x0, x1 = sorted((s * G, s * X))
            S.floor('terr', x0, x1, -Z, E if y == F else Z, y), S.floor('slab', x0, x1, -Z, E if y == F else Z, y - .45, up=False)
            z1 = E if y == F else 11.4
            S.wall('slab', s * G, -Z, s * G, z1, y - .45, y, (0, 0)), S.box('gold', s * (G - .01), y - .47, (z1 - Z) / 2, .03, .05, z1 + Z, bottom=True)
            rail(S, [(s * (G + .08), -Z + .2), (s * (G + .08), z1)], y, 1.05, 'steel', 'steel', gap=1.8)
            strip(S, s * (G + .15), -Z + .3, s * (G + .15), z1 - .2, y - .47, 170, WARM, v=4)
            for z in np.arange(-12.8, 6.8, 3.2):
                downlight(S, s * 17.2, z, y - .45, 46, WARM)
        for z in (-9.8, -3.2, 3.4):  # columns
            S.lathe('slab', s * (G + .5), 0, z, [(.36, 0), (.36, .1), (.27, .16), (.27, F - .7), (.42, F - .45)], 20), S.solid_box(s * (G + .5), z, .6, .6)
            S.lathe('slab', s * (G + .5), F, z, [(.25, 0), (.25, 3.3), (.38, 3.55)], 16), S.lathe('slab', s * (G + .5), F2, z, [(.22, 0), (.22, 3.3), (.34, 3.55)], 16)
            S.lathe('gold', s * (G + .5), 0, z, [(.28, .3), (.3, .34), (.28, .38)], 20)
    for y in (F2,):
        S.floor('terr', -G, G, 11.4, Z, y), S.floor('slab', -G, G, 11.4, Z, y - .45, up=False), S.wall('slab', -G, 11.4, G, 11.4, y - .45, y, (0, 0))
        rail(S, [(-G, 11.5), (G, 11.5)], y, 1.05, 'steel', 'steel', gap=1.8), strip(S, -G, 11.55, G, 11.55, y - .47, 300, WARM, v=4)
    S.wall('slab', -X, E, -1.55, E, F - .5, F, (0, 0)), S.wall('slab', 1.55, E, X, E, F - .5, F, (0, 0)), S.box('gold', 0, F - .52, E - .01, 2 * G, .05, .03, bottom=True)
    for s in (-1, 1):
        rail(S, [(s * 1.65, E + .1), (s * X, E + .1)], F, 1.05, 'steel', 'steel', gap=1.7), S.solid(min(s * 1.56, s * X), max(s * 1.56, s * X), E - .06, E + .2)
    S.occluder(0, E + 4, 2 * X, 8, 0, F)

    # ---- the escalators
    n = 25
    zz = np.linspace(-1.7, 7.7, n)
    yy = np.clip((zz + 1) / 8, 0, 1) * F
    yy = np.convolve(np.pad(yy, 2, mode='edge'), np.ones(5) / 5, 'valid')
    slope = math.atan2(F, 8)
    for s in (-1, 1):
        x = s * .78
        S.box('steel', x, 0, -1.35, 1.16, .02, .75), S.box('steel', x, F + .001, 7.36, 1.16, .015, .75)
        S.effect('stairs', x, F / 2 + .035, 3.0, 1.0, 1, 8 / math.cos(slope), ry=0, rx=-slope, c='#9aa0a8', v=24, t=s)
        S.patch('black', np.array([[(x - .58, q + .01, z), (x + .58, q + .01, z)] for z, q in zip(zz, yy)]), out=(x, -30, 3), density=.5)
        for e in (-1, 1):
            xx = x + e * .64
            S.patch('steel', np.stack([np.stack([np.full(n, xx), yy - .5, zz], 1), np.stack([np.full(n, xx), yy + .2, zz], 1)]), out=(x, 2, 3), inwards=True, density=.5), S.patch('steel', np.stack([np.stack([np.full(n, xx + e * .08), np.maximum(yy - .9, 0), zz], 1), np.stack([np.full(n, xx + e * .08), yy + .2, zz], 1)]), out=(x, 2, 3), density=.5)
            S.patch('steel', np.stack([np.stack([np.full(n, xx), yy + .2, zz], 1), np.stack([np.full(n, xx + e * .08), yy + .2, zz], 1)]), out=(x, -30, 3), density=.4)
            S.patch('glass', np.stack([np.stack([np.full(n, xx + e * .04), yy + .2, zz], 1), np.stack([np.full(n, xx + e * .04), yy + .95, zz], 1)]), alpha=.12)
            S.tube('black', np.stack([np.full(n, xx + e * .04), yy + .98, zz], 1), .045, 6)
            S.tube('glow', np.stack([np.full(n, xx + e * .1), yy + .1, zz], 1), .015, 4, tint='#ffe2b8', alpha=g2a(5), lm=False)
    S.quad('slab', (-1.5, 0, 0.5), (1.5, 0, 0.5), (1.5, F - .5, E), (-1.5, F - .5, E), out=(0, 9, 0), density=.4)
    for x in (-1.5, 0, 1.5):
        S.solid(x - .06, x + .06, -1.0, E + .1)

    # ---- shops along the sides, the row under the food floor
    names = [('clothes', '#d9b9a0'), ('tech', '#c5d4e4'), ('books', '#b98d5c')]
    def shop(cx, cz, w, ry, kind, tint, front=16.9):
        """A lit window box: glass front 1.6 m before the back wall, a door, a sign without words, and goods."""
        R = rot(ry)
        P = lambda u, d, y=0: (cx + (R @ np.array([u, 0, d]))[0], y, cz + (R @ np.array([u, 0, d]))[2])
        depth = 2.6
        S.quad('shopfloor', P(-w / 2, 0, .012), P(w / 2, 0, .012), P(w / 2, -depth, .012), P(-w / 2, -depth, .012), out=(cx, -5, cz))
        m = P(0, 1, 2)
        S.quad('plaster', P(-w / 2, -depth, 0), P(w / 2, -depth, 0), P(w / 2, -depth, 3.4), P(-w / 2, -depth, 3.4), out=m, inwards=True, tint=tint)
        for u in (-1, 1):
            S.quad('plaster', P(u * w / 2, 0, 0), P(u * w / 2, -depth, 0), P(u * w / 2, -depth, 3.4), P(u * w / 2, 0, 3.4), out=P(0, -1, 1), inwards=True, tint=tint)
            S.box('wood' if kind == 'books' else 'black', *P(u * (w / 2 - .06), 0), .16, 3.6, .22, ry)
        S.quad('slab', P(-w / 2, 0, 3.2), P(w / 2, 0, 3.2), P(w / 2, -depth, 3.2), P(-w / 2, -depth, 3.2), out=(cx, 9, cz))
        head = P(0, .02, 2.75)
        S.box('wood' if kind in ('books', 'bakery') else 'black', head[0], 2.72, head[2], w, .95, .2, ry, bottom=True)
        for u, c, h in ((-w * .5 + .7, tint, .3), (-w * .5 + 1.15, '#ffffff', .3)):  # the sign: a mark, not a name
            q = P(u, .13)
            glow(S, q[0], 3.03, q[2], h, h, .03, c, 3.2, ry=ry)
        q = P(.35, .13)
        glow(S, q[0], 3.14, q[2], w - 3.0, .05, .03, '#fff4e4', 4, ry=ry)
        S.quad('glass', P(-w / 2 + .1, 0, .1), P(-.75, 0, .1), P(-.75, 0, 2.72), P(-w / 2 + .1, 0, 2.72), alpha=.1), S.quad('glass', P(.75, 0, .1), P(w / 2 - .1, 0, .1), P(w / 2 - .1, 0, 2.72), P(.75, 0, 2.72), alpha=.1)
        for u in (-.75, .75):
            S.box('black', *P(u, 0), .06, 2.72, .1, ry, top=False)
        S.quad('glass', P(-.72, 0, .05), P(.72, 0, .05), P(.72, 0, 2.7), P(-.72, 0, 2.7), alpha=.16), S.tube('brass', [P(.12, .06, .9), P(.12, .06, 1.6)], .018, 6), S.tube('brass', [P(-.12, .06, .9), P(-.12, .06, 1.6)], .018, 6)
        for u in (-w * .3, w * .3):
            q = P(u, -.9)
            S.area(q[0], 3.15, q[2], .6, .6, 85, '#fff1df'), S.box('glow', q[0], 3.17, q[2], .7, .02, .3, ry, bottom=True, tint='#fff4e6', alpha=g2a(8), lm=False)
        put = lambda m_, u, d, turn=0, y=0, **k: S.prop(m_, *[P(u, d)[i] for i in (0, 2)], ry + turn, y, **k)
        def shelf(u, d, l, y):
            S.box('wood', *P(u, d, y), l, .04, .36, ry, bottom=True)
        us = [u for u in np.linspace(-w / 2 + .75, w / 2 - .75, 6) if abs(u) > .9]
        if kind in ('clothes', 'dress'):
            for i, u in enumerate(us):
                put('bodice', u, -.6, (-1) ** i * 15, s=1.0)
            for u in (-w * .28, w * .28):
                S.tube('brass', [P(u - .8, -2.2, 0), P(u - .8, -2.2, 1.6), P(u + .8, -2.2, 1.6), P(u + .8, -2.2, 0)], .02, 6)
                for i, k in enumerate(np.linspace(-.65, .65, 9)):
                    q = P(u + k, -2.2, .75)
                    S.box('cloth', q[0], .8, q[2], .07, .78, .42, ry, bottom=True, bevel=.02, tint=['#a54838', '#e6dcc8', '#3d5a6c', '#c9a15c', '#6b7f63'][(i + int(u > 0) * 2) % 5])
            put('mirror', 0, -2.55, 0, 1.4)
            for u in (-w * .42, w * .42):
                put('bag1', u, -1.5, 20, .62, s=.8), S.box('wood', *P(u, -1.5), .5, .6, .5, ry)
        elif kind == 'tech':
            for u in (-w * .27, w * .27):
                S.box('wood', *P(u, -1.0, .8), 1.7, .05, .75, ry, bottom=True)
                for k in (-.75, .75):
                    S.box('black', *P(u + k, -1.0), .05, .8, .6, ry)
                put('laptop', u - .5, -1.0, 0, .85), put('laptop', u + .05, -1.0, 0, .85), put('console', u + .55, -1.0, 0, .85), put('gamepad', u + .55, -.8, 20, .85)
                q = P(u, -2.5)
                led(S, q[0], 1.95, q[2], 1.9, 1.05, ry, 6 if u < 0 else 2, 30, '#3f7dff', '#ff6a8a', t=u, light='#a8c4ff', level=.8)
        elif kind == 'books':
            for u in (-w * .3, w * .3):
                put('bookcase1', u, -2.35, 0, s=1.0)
            for u in (-w * .27, w * .27):
                S.box('wood', *P(u, -.8), 1.3, .7, .6, ry, bevel=.01), put('books', u - .3, -.8, 10, .7), put('books', u + .35, -.8, 190, .7), put('plantsmall', u, -.75, 0, .7)
            put('bookcase2', 0, -2.4)
        elif kind == 'toys':
            for i, u in enumerate(us):
                put(['springhorse', 'beachball', 'horsestatue', 'football', 'arcade4', 'beachball'][i % 6], u, -.8, 20, 0 if i % 6 in (0, 4) else .5, s=[.9, 1, 2, 1.3, .9, 1.2][i % 6])
                if i % 6 not in (0, 4):
                    S.box('wood', *P(u, -.8), .6, .5, .6, ry)
            for y in (1.0, 1.6, 2.2):
                shelf(0, -2.4, w - 1.2, y)
                for i, u in enumerate(np.linspace(-w / 2 + 1, w / 2 - 1, 8)):
                    put(['volleyball', 'football', 'boombox', 'beachball'][(i + int(y * 10)) % 4], u, -2.4, i * 40, y + .04, s=[1, 1, .8, .6][(i + int(y * 10)) % 4])
        elif kind == 'home':
            put('armchair1', -w * .3, -1.0, 15), put('floorlamp1', -w * .3 + .9, -1.3), put('sidetable', w * .22, -1.0), put('vaseantique', w * .22, -1.0, 0, .52, s=.8), put('modernarm', w * .38, -1.0, -20)
            for y in (1.2, 1.8, 2.4):
                shelf(0, -2.4, w - 1.4, y)
                for i, u in enumerate(np.linspace(-w / 2 + 1.1, w / 2 - 1.1, 7)):
                    put(['vase1', 'goldvase', 'vase2', 'candleholders', 'vase3', 'bowl', 'clockmantel'][(i + int(y * 5)) % 7], u, -2.4, 0, y + .04, s=[.9, .6, .8, .8, .7, .9, .6][(i + int(y * 5)) % 7])
        elif kind == 'sport':
            for i, u in enumerate(us):
                put(['surfboard1', 'football', 'surfboard2', 'volleyball'][i % 4], u, -.9 if i % 2 else -2.2, 0, .9 if i % 2 else .1, s=1.0 if i % 2 == 0 else 1.6)
                if i % 2:
                    S.box('black', *P(u, -.9), .5, .9, .5, ry)
            put('shoerack', 0, -2.3, 0, s=1.4), put('dartboard', -w * .2, -2.5, 0, 1.7), put('lifebuoy', w * .25, -2.5, 0, 1.9)
    ws, zs = 6.3, (-10.6, -3.4 - .45, 2.9)
    for k, z in enumerate((-10.9, -4.3, 2.3)):
        shop(-X + 2.75, z, ws, 90, ('dress', 'clothes', 'home')[k], ('#d8c3b4', '#e2c7b0', '#cbd2bd')[k]), shop(X - 2.75, z, ws, -90, ('toys', 'tech', 'sport')[k], ('#f0d9a2', '#c7d3e2', '#cfe0dc')[k])
    for s in (-1, 1):
        S.solid(min(s * (X - 2.85), s * X), max(s * (X - 2.85), s * X), -14.4, 5.7)
        for z in (-14.35, -7.6, -1.0, 5.6):
            S.box('slab', s * (X - 1.4), 0, z, 2.9, F - .45, .34 if abs(z) < 14 else .5)
        S.box('slab', s * (X - 2.68), 3.55, -4.4, .24, .3, 20.6)
    for x, k, t in ((-12.0, 'books', '#c89d6c'), (-5.4, 'home', '#d9cdb8'), (5.4, 'clothes', '#c9d0dc'), (12.0, 'sport', '#e6d2b0')):
        shop(x, E - .02, 6.2, 180, k, t)
    for x in (-15.3, -8.7, -1.9, 1.9, 8.7, 15.3):
        S.box('slab', x, 0, E + .5, .46 if abs(x) > 2 else .6, F - .5, 1.1)
    S.wall('slab', -X, E + .3, -15.5, E + .3, 0, F - .5, (0, 0)), S.wall('slab', 15.5, E + .3, X, E + .3, 0, F - .5, (0, 0)), S.solid(-X, -15.1, E - .4, E), S.solid(15.1, X, E - .4, E)
    # shop fronts of the upper floors: scenery, seen from below
    for s in (-1, 1):
        for y in (F, F2):
            for k, z in enumerate((-10.9, -4.3, 2.3)):
                x = s * (X - 2.0)
                S.box('black' if (k + (y > 5)) % 2 else 'wood', x, y + 2.65, z, .2, .75, 6.2, bottom=True)
                S.quad('glow', (s * (X - .3), y + .1, z - 2.95), (s * (X - .3), y + .1, z + 2.95), (s * (X - .3), y + 2.65, z + 2.95), (s * (X - .3), y + 2.65, z - 2.95), out=(0, y, z), inwards=True, tint=['#f2d9b8', '#cfdcf0', '#e8c9b4', '#d5e6d8'][(k + int(y)) % 4], alpha=g2a(.75), lm=False)
                S.quad('glass', (x, y, z - 3), (x, y, z + 3), (x, y + 2.65, z + 3), (x, y + 2.65, z - 3), alpha=.1), S.area(s * (X - 1.4), y + 2.6, z, 1, 5, 60, '#fff0dc')
                glow(S, x - s * .11, y + 2.95, z - 1.6, .02, .26, .26, ['#ff9a6a', '#8fc0ff', '#ffd76a'][k], 3.4), glow(S, x - s * .11, y + 3.05, z + .5, .02, .05, 2.8, '#fff4e4', 4)
                for q in (-3.1, 3.1):
                    S.box('slab', x, y, z + q, .3, 3.5, .4)
                S.prop('bodice' if k != 1 else 'pachira', s * (X - 1.1), z - 1.4, -s * 90, y), S.prop('bodice' if k == 0 else 'plantbush', s * (X - 1.1), z + 1.5, -s * 90, y, s=1.2 if k else 1)
            for z in (-13.4, 5.6):
                S.lathe('gold', s * 17.0, y, z, [(.2, 0), (.3, .3), (.28, .5)], 16), S.prop('plantbush', s * 17.0, z, z * 30, y + .42, s=1.2)

    # ---- fountain and planted islands
    S.solid_box(0, -7, 3.6, 2.2), S.solid_box(0, -7, 2.2, 3.6), S.solid_box(0, -7, 3.1, 3.1)
    S.lathe('slab', 0, 0, -7, [(1.7, 0), (1.7, .08), (1.62, .1), (1.62, .38), (1.8, .42), (1.8, .5), (1.46, .5), (1.44, .3), (0, .3)], 48)
    S.lathe('gold', 0, 0, -7, [(1.815, .44), (1.815, .475)], 48)
    S.lathe('slab', 0, 0, -7, [(.34, .3), (.3, .5), (.17, .72), (.14, 1.02), (.24, 1.14), (.66, 1.24), (.92, 1.4), (.95, 1.45), (.89, 1.45), (.6, 1.3), (0, 1.28)], 40)
    S.lathe('gold', 0, 0, -7, [(.11, 1.28), (.07, 1.5), (.09, 1.56), (.045, 1.72), (.0, 1.73)], 18)
    S.lathe('glow', 0, .0, -7, [(1.69, .015), (1.69, .045)], 48, tint=WARM, alpha=g2a(4), lm=False)
    S.effect('water', 0, .43, -7, 2.9, 1, 2.9, v=1, c='#9cc4c8', c2='#5b97a0'), S.effect('water', 0, 1.41, -7, 1.76, 1, 1.76, v=1, c='#a8ccd0', c2='#6aa4ac'), S.effect('jet', 0, 1.7, -7, .7, 1.1)
    for i in range(8):
        q = i * math.pi / 4
        S.effect('jet', 1.2 * math.sin(q), .43, -7 + 1.2 * math.cos(q), .45, .75)
    for s in (-1, 1):
        for z in (-10.4, -3.2):
            x = s * 7.2
            S.cyl('slab', x, 0, z, 1.15, .5, 36, bevel=.05), S.disc('soil', x, .52, z, 1.02, 30), S.lathe('wood', x, .0, z, [(1.18, .36), (1.5, .4), (1.5, .46), (1.18, .46)], 36, arc=(0, 360)), S.solid_box(x, z, 2.0, 2.0)
            S.prop('tree_ficus', x, z, z * 50, .45, s=1.15)
            for q in range(5):
                S.prop(['fern', 'plantbush', 'calathea'][q % 3], x + .68 * math.sin(q * 1.26), z + .68 * math.cos(q * 1.26), q * 70, .46, s=.75)
            S.lathe('glow', x, .02, z, [(1.17, 0), (1.17, .03)], 32, tint=WARM, alpha=g2a(4), lm=False)
    for s in (-1, 1):  # the benches: slatted wood on steel legs
        for z in (-10.4, -3.2):
            x = s * 6.2
            for k in range(4):
                S.box('wood', x - .18 + k * .12, .42, z, .1, .04, 1.7, bottom=True)
            for q in (-.7, .7):
                S.box('steel', x, 0, z + q, .4, .42, .05)
    S.cushion('b', .46)
    # lounge by the west shops
    rug(S, -11.1, 4.2, 3.6, 3.6, '#5d7f86', '#e6dcc8', inner='#6b8d94')
    S.prop('sofamid', -11.1, 2.72, 0, s=1.1), S.prop('sofamid', -11.1, 5.68, 180, s=1.1), S.solid_box(-11.1, 2.45, 2.0, .4), S.solid_box(-11.1, 5.95, 2.0, .4), S.prop('roundcoffee', -11.1, 4.2, 0, s=.8), S.solid_box(-11.1, 4.2, .75, .75), S.prop('books', -11.2, 4.2, 30, .37, s=.7), S.prop('plantsmall', -10.9, 4.35, 0, .37)
    S.cushion('l', .45)
    # kiosks: ice cream, coffee
    S.prop('icecart', 11.4, -11.4, 200), S.solid_box(11.4, -11.4, 1.6, 1.2)
    x, z = 11.2, 2.6
    S.box('green', x, 0, z, 2.6, 1.05, 1.4, bevel=.02), S.box('wood', x, 1.05, z, 2.8, .05, 1.6, bottom=True), S.solid_box(x, z, 2.7, 1.5)
    for a in (-1.2, 1.2):
        for b in (-.65, .65):
            S.box('black', x + a, 1.1, z + b, .05, 1.4, .05)
    S.box('wood', x, 2.5, z, 2.9, .3, 1.7, bottom=True), S.area(x, 2.45, z, 2.2, 1.0, 40, WARM), S.prop('espresso', x - .5, z, 180, 1.1), S.prop('displaycase', x + .7, z - .2, 180, 1.1, s=.8), S.prop('takeaway', x - 1.1, z - .4, 0, 1.1), S.prop('takeaway', x - 1.0, z - .25, 0, 1.1)
    S.prop('infokiosk', 3.4, -12.2, 180), S.solid_box(3.4, -12.2, .7, .3), S.prop('infokiosk', -3.4, -12.2, 180), S.solid_box(-3.4, -12.2, .7, .3)
    # the glass lift
    x, z = -5.6, 4.6
    for y in (0, F - .3, F2 - .3):
        S.box('steel', x, y, z, 2.0, .12, 2.0, bottom=True)
    for a in (-1, 1):
        for b in (-1, 1):
            S.box('steel', x + a, 0, z + b, .1, 12.0, .1)
        S.quad('glass', (x + a, 0, z - 1), (x + a, 0, z + 1), (x + a, 11.9, z + 1), (x + a, 11.9, z - 1), alpha=.08), S.quad('glass', (x - 1, 0, z + a), (x + 1, 0, z + a), (x + 1, 11.9, z + a), (x - 1, 11.9, z + a), alpha=.08)
    S.box('wood', x, 5.4, z, 1.7, .1, 1.7, bottom=True), S.box('slab', x, 7.7, z, 1.7, .12, 1.7, bottom=True), S.box('steel', x + .8, 5.5, z, .06, 2.2, 1.6), S.point(x, 7.4, z, 60, WARM), S.box('steel', x, 11.9, z, 2.2, .3, 2.2, bottom=True), S.tube('black', [(x, 7.8, z), (x, 11.9, z)], .03, 5)
    S.solid_box(x, z, 2.1, 2.1), S.box('steel', x, F - .1, 6.2, 1.6, .1, 1.7, bottom=True), S.occluder(x, z, 2.1, 2.1, 0, 12)

    # ---- the food floor
    for i, (x, m, c) in enumerate(((-16.5, 'pizza', '#c4523a'), (-9.9, 'burger', '#d9973a'), (-3.3, 'sushi', '#3f7f78'), (3.3, 'croissant', '#b98a4e'), (9.9, 'takeaway', '#5d8a72'), (16.5, 'bowl', '#a8455f'))):
        w = 5.6
        S.box('tilew' if i % 2 else 'green', x, F, 13.0, w, 1.05, .7, tint=c if i % 2 == 0 else '#ffffff'), S.box('wood', x, F + 1.05, 12.95, w + .1, .05, .85, bottom=True)
        S.wall('tilew', x - w / 2, 14.9, x + w / 2, 14.9, F, F + 3.4, (x, 0), tint=c), S.box('wood', x, F + 2.55, 12.8, w, .85, .16, bottom=True)
        for q in (-w / 2 - .1, w / 2 + .1):
            S.box('slab', x + q, F, 13.7, .3, 3.75, 2.3)
        glow(S, x - w / 2 + .7, F + 2.8, 12.7, .36, .36, .03, c, 3.6), glow(S, x + .4, F + 2.95, 12.7, w - 2.6, .05, .03, '#fff4e4', 4.5), glow(S, x, F + 2.53, 12.95, w - .4, .02, .08, '#fff0dc', 7)
        S.area(x, F + 2.5, 13.2, w - .6, .5, 110, '#fff0dc'), S.area(x, F + 2.5, 12.5, w - .6, .2, 60, '#fff0dc')
        for q in (-1.9, -.7, .6, 1.8):
            S.prop(m, x + q, 12.9, q * 50, F + 1.1, s=1.4 if m in ('burger', 'croissant', 'takeaway') else 1.0)
        S.prop('fridge', x + 2.0, 14.4, 180, F), S.prop('electricstove', x - 1.6, 14.5, 180, F), S.prop('hood', x - 1.6, 14.7, 180, F + 1.95), S.prop('brasspot', x - 1.6, 14.4, 0, F + .94), S.box('steel', x + .2, F, 14.5, 2.4, .92, .7)
        S.prop('produce', x + .2, 14.5, 180, F + .93)
    S.solid(-X, X, 12.55, Z)
    for (x, z) in ((-15.5, 10.4), (-10.8, 9.6), (-6.2, 10.6), (6.2, 10.6), (10.8, 9.6), (15.5, 10.4)):
        S.prop('table_round2', x, z, 0, F), S.solid_box(x, z, .7, .7), S.prop('burger' if x > 0 else 'sushi', x + .12, z, 30, F + .74), S.prop('takeaway', x - .18, z + .1, 0, F + .74)
        pendant(S, 'pendant1', x, z, F + 2.2, .95, 34, WARM, ceiling=F2 + 3.6 if abs(z) < 11.3 and abs(x) < G else F2 - .45, s=.7)
    S.seats('f', 'bistrochair', .02, y=F, top=.47)
    for x in (-18.9, -13.2, -3.2, 3.2, 13.2, 18.9):
        S.box('wood', x, F, 7.72, 2.4, .5, .5), S.box('soil', x, F + .5, 7.72, 2.3, .01, .4), S.solid_box(x, 7.72, 2.4, .5)
        for q in (-.9, -.3, .3, .9):
            S.prop(['fern', 'plantbush', 'calathea', 'fern'][int(q * 10) % 4], x + q, 7.72, q * 90, F + .48, s=.75)
    # the big screen over the food floor, banners and hanging lamps in the atrium
    led(S, 0, 10.0, 11.0, 7.2, 2.9, 180, 6, 260, '#ff8a5a', '#5a8aff', t=4, light='#ffd6c4', level=.7), S.box('black', 0, 8.45, 11.12, 7.4, 3.1, .18, bottom=True)
    for i, x in enumerate((-9.6, 9.6)):
        for j, z in enumerate((-12.0, -6.4, -.8)):
            S.effect('flag', x, 11.4, z, 1.3, 3.2, ry=90, v=1, t=i * 3 + j, c=['#e06a4a', '#3f8f8a', '#e8b04a'][j], c2='#fff6e8')
            S.tube('black', [(x, 11.4, z - .7), (x, 11.4, z + .7)], .02, 4), S.tube('black', [(x, 11.4, z), (x, 14.6, z)], .008, 3)
    r = np.random.default_rng(4)
    for i in range(16):  # a cloud of glass globes above the fountain
        q, d = i * 2.4, .5 + 2.6 * math.sqrt(i / 16)
        x, z, y = d * math.sin(q), -7 + d * math.cos(q), 6.6 + 2.6 * r.random()
        S.prop('pendantglobe', x, z, 0, y + .95 * .7, s=.7), S.tube('black', [(x, y + .66, z), (x, 14.9, z)], .008, 3), S.effect('glow', x, y + .25, z, 1.2, c='#ffd9a0')
    S.point(0, 7.6, -7, 260, WARM, r=.8)
    for x in (-12, -6, 6, 12):
        S.spot(x, 11.6, -13.2, x * .8, 0, -5, 420, WARM, 70, .8)
    # the entrance: doors, mats, plants
    for x in (-1.5, 0, 1.5):
        S.box('black', x, 0, -Z - .12, .07, 2.7, .12)
    S.box('black', 0, 2.7, -Z - .12, 3.1, .12, .14, bottom=True), S.box('cloth', 0, 0, -13.9, 3.2, .012, 1.4, tint='#4a4640')
    for x in (-4.4, 4.4, -13.2, 13.2):
        S.lathe('gold', x, 0, -14.1, [(.24, 0), (.36, .34), (.34, .62)], 20), S.prop('tree_ficus', x, -14.1, x * 40, .52, s=.85), S.solid_box(x, -14.1, .75, .75)
    for x, z in ((-13.8, -7.4), (13.8, -7.4), (13.8, -.8)):
        S.prop('trash', x, z, 0, s=.8), S.solid_box(x, z, .5, .5)
    S.box('slab', 0, -.3, -Z - 4, 2 * X, .28, 8, density=.3)
    return S
