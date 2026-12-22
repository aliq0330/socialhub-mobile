"""Beach at sunset: a boardwalk with painted huts, loungers under thatched umbrellas, a tiki bar, curtained cabanas, a volleyball court, a fire pit under strings of lights, a lifeguard tower,
palms, and a pier that leads out over the water towards the sun."""
from outdoor import *

WARM = '#ffc27a'


def build(layouts):
    S = Scene('beach', layouts)
    X, Z = 25, 18
    SHORE = 11.0
    S.room = [-X, X, 0, 14, -Z, Z]
    S.envbox = [-60, 60, -.5, 40, -40, 80]
    S.size, S.key, S.grid, S.wb, S.samples = 2048, .74, 2.6, .25, 64
    S.envat = [0, 1.7, 8]
    metals(S)
    S.mat('sand', 'sand', 3.2, tint='#ffe9cb')
    S.mat('far', 'sand', 6.0, tint='#f3dcb8')
    S.mat('wet', 'sand', 3.2, tint='#b99b78', gloss=.75, rough=.22)
    S.mat('deck', 'deck', 1.8, tint='#d8b48c')
    S.mat('wood', 'midwood', 1.2, tint='#ffe6c4')
    S.mat('bark', 'walnut', .8, tint='#c9a98a')
    S.mat('cut', 'oak', .5, tint='#f0d2a4')
    S.mat('hut', 'plaster', 1.6)
    S.mat('thatch', 'thatch', 1.2, tint='#f0d9ab')
    S.mat('linen', 'fabric', .7, tint='#ffffff')
    S.mat('soil', 'gravel', 1.2, tint='#6d5844')
    S.mat('stone', 'stone', 1.4, tint='#e9ddc8')
    S.sky = dict(name='shore', turn=.075, strength=.8, gain=1.02, max=8, light=(1.08, .96, .9))
    a = math.radians((.6 - .5 - .075) * 360)
    S.sun = dict(dir=(math.sin(a) * .985, .175, math.cos(a) * .985), w=4.2, c=(1, .68, .4), angle=1.0)
    S.fog = dict(color=[.62, .5, .47], near=60, far=190)

    # ---- sand, shore, sea
    S.floor('sand', -X, X, -Z, 8.6, density=1.1)
    prof = [(8.6, 0), (9.6, -.03), (11, -.12), (13, -.4), (18, -1.4), (30, -4)]
    for (z0, h0), (z1, h1) in zip(prof, prof[1:]):
        for x0, x1 in ((-90, -X), (-X, X), (X, 90)):
            S.quad('wet' if z0 >= 9.6 else 'sand', (x0, h0, z0), (x1, h0, z0), (x1, h1, z1), (x0, h1, z1), nu=4, out=(0, -60, z0), density=.45 if x0 == -X else .15)
    S.effect('water', 0, -.02, SHORE + 58, 190, 1, 122, v=2, t=SHORE - .6, c='#3f8a86', c2='#123d54')
    hills(S, 'far', X, Z, 90, 5, 9, skip=lambda x, z: z > 8, valley=lambda x, z: np.clip((6 - z) / 14, 0, 1), step=6)

    # ---- boardwalk
    S.box('deck', 0, 0, -13, 2 * X, .16, 3.2, topmat='deck')
    for s in (-1, 1):
        S.quad('deck', (-X, 0.0, -13 + s * 2.0), (X, 0.0, -13 + s * 2.0), (X, .16, -13 + s * 1.6), (-X, .16, -13 + s * 1.6), out=(0, -20, -13), density=.6)
    for x in np.arange(-22.5, 23, 5):
        S.cyl('bark', x, 0, -15.1, .07, 1.05, 8), S.tube('wood', catenary((x, .95, -15.1), (x + 5, .95, -15.1), .16, 8), .025, 5) if x < 20 else None
        S.solid_box(x, -15.1, .25, .25)
    for x in (-20, -10, 0, 10, 20):
        S.cyl('wood', x, 0, -11.0, .06, 2.7, 8), S.prop('lantern', x, -11.0, x * 9, 2.7, s=1.1), S.point(x, 2.95, -11.0, 40, WARM), S.effect('glow', x, 2.95, -11.0, 1.1, c='#ffc67a'), S.solid_box(x, -11.0, .25, .25)
    for x in (-10.5, 4.5):
        S.prop('paintedbench', x, -14.1, 0, .16, s=1.15), S.solid_box(x, -14.35, 1.25, .25)
    S.cushion('w', .46)
    # painted huts behind the boardwalk
    for i, (x, c) in enumerate(((-14.6, '#e8765c'), (-10.9, '#f4efe2'), (-7.2, '#4fa3a0'), (-3.5, '#f0c35a'), (.2, '#5b86b8'), (3.9, '#f4efe2'), (7.6, '#e08a6a'))):
        z = -17.0
        S.box('hut', x, .1, z, 2.6, 2.3, 1.9, tint=c, top=False)
        for q in (-1.02, -.72, .72, 1.02):
            S.box('hut', x + q, .1, z + .955, .035, 2.6, .02, tint=c)
        for s in (-1, 1):
            S.quad('wood', (x, 3.45, z - 1.2), (x, 3.45, z + 1.25), (x + s * 1.6, 2.2, z + 1.25), (x + s * 1.6, 2.2, z - 1.2), out=(x, 0, z), tint='#f4efe6')
            S.patch('hut', [[(x - 1.3, 2.4, z + s * .95), (x + 1.3, 2.4, z + s * .95)], [(x, 3.42, z + s * .95), (x, 3.42, z + s * .95)]], out=(x, 2.6, z), tint=c)
            S.tube('white', [(x + s * 1.6, 2.2, z + 1.27), (x, 3.47, z + 1.27)], .05, 4), S.box('white', x + s * 1.28, .1, z + .96, .1, 2.3, .06)
        S.box('white', x, .1, z + .97, 1.0, 1.95, .05), S.box('hut', x, .14, z + .99, .84, 1.85, .05, tint=c if c != '#f4efe2' else '#7fb0b8'), S.box('wood', x, 0, z + 1.3, 1.6, .1, .7)
        S.solid(x - 1.4, x + 1.4, -18, z + 1.0)
        S.prop('sconce3', x + .85, z + 1.0, 0, 1.75), S.point(x + .85, 1.95, z + 1.25, 14, WARM)
        if i % 2 == 0:
            S.prop('surfboard1', x - .95, z + 1.12, 0, .12, s=.95, tilt=-6)
    # showers and bikes corner: board rack
    for i in range(4):
        S.prop('surfboard1' if i % 2 else 'surfboard2', 12.4 + i * .62, -16.4, 0 if i % 2 else 90, .05 if i % 2 else 1.0, s=1.0)
    S.box('wood', 13.3, .9, -16.75, 3.0, .1, .1, bottom=True), S.box('wood', 13.3, .2, -16.75, 3.0, .1, .1, bottom=True), S.solid(11.7, 15, -17, -16)
    for q in (-1.4, 1.4):
        S.box('wood', 13.3 + q, 0, -16.75, .1, 1.2, .1)
    S.prop('icecart', 17.8, -16.2, 15), S.solid_box(17.8, -16.2, 1.8, 1.3), S.prop('lifebuoy', 20.2, -15.12, 0, .95)

    # ---- bar: the thatched kiosk with a long counter round it
    bx, bz = -17, -6.4
    S.disc('deck', bx, .02, bz, 5.2, 40)
    S.lathe('wood', bx, .02, bz, [(5.2, 0), (5.2, -.02)], 40)
    thatchroof(S, bx, bz, 2.55, 3.5, 1.9, 22)
    for a_ in (-1, 1):
        for b in (-1, 1):
            S.cyl('bark', bx + a_ * 2.0, .02, bz + b * 2.0, .09, 3.0, 10)
    for q in range(8):  # rafters
        a_ = q * math.pi / 4
        S.tube('bark', [(bx + 3.3 * math.sin(a_), 2.62, bz + 3.3 * math.cos(a_)), (bx, 4.05, bz)], .045, 6)
    S.box('wood', bx - .3, .02, bz - 1.55, 2.6, .95, .55, turn=True), S.box('deck', bx - .3, .97, bz - 1.55, 2.7, .05, .62, bottom=True), S.box('wood', bx - .3, 1.02, bz - 1.78, 2.6, 1.15, .06, turn=True)
    for y in (1.35, 1.75):
        S.box('deck', bx - .3, y, bz - 1.66, 2.5, .035, .22, bottom=True)
        for q in (-1.0, -.55, -.1, .4, .85):
            S.prop(['bottleset', 'cocktail', 'winebottles'][int(abs(q) * 10) % 2], bx - .3 + q, bz - 1.66, 0, y + .035, s=.8)
    S.prop('fridge', bx + 1.45, bz - 1.5, 0, .02, s=.95), S.prop('winebarrel', bx - 1.75, bz + .4, 40, .02), S.prop('produce', bx - 1.75, bz + .4, 0, .92), S.prop('bananas', bx - .9, bz - 1.5, 0, 1.02), S.prop('lanternchand', bx, bz, 0, 3.3, s=.8)
    S.prop('surfboard1', bx - 1.9, bz - 2.25, 180, .05, s=1.0)
    S.solid_box(bx, bz, 4.4, 4.4)
    for (x, z, w, d) in ((-14.4, -6.4, .62, 3.6), (-17, -3.75, 3.6, .62)):
        S.box('wood', x, .02, z, w - .12, 1.0, d - .1, turn=w < d), S.box('deck', x, 1.02, z, w, .06, d, bottom=True, bevel=.015, turn=w < d), S.solid_box(x, z, w, d)
        for q in (-1.2, -.4, .5, 1.2):
            S.prop(['cocktail', 'bottleset', 'cocktail', 'bananas'][int(q * 10) % 4], x + (q if w > d else 0), z + (0 if w > d else q), q * 80, 1.08)
    S.seats('k', 'stoolc', .02, top=.78), S.cushion('k', .78)
    for x, z in ((-13.4, -9.4), (-13.4, -2.9), (-20.6, -2.9), (-20.6, -9.6)):
        mast(S, x, z, 3.0, r=.06)
    P = [(-13.4, 2.9, -9.4), (-13.4, 2.9, -2.9), (-20.6, 2.9, -2.9), (-20.6, 2.9, -9.6)]
    for p, q in zip(P, P[1:] + P[:1]):
        lightstring(S, p, q, .4, .6, .28, 16)
    S.point(bx, 2.4, bz, 70, WARM, r=.3)
    for i, (x, z) in enumerate(((-21.4, -1.0), (-19.8, .4))):
        S.prop('winebarrel', x, z, i * 50), S.solid_box(x, z, .8, .8), S.prop('cocktail', x + .1, z, 0, .9), S.prop('candleholders', x - .12, z + .1, 0, .9, s=.6)

    # ---- loungers under straw umbrellas
    for i, x in enumerate((-9.5, -4.9, 4.4)):
        S.cyl('wood', x, 0, 1.9, .045, 2.5, 8), thatchroof(S, x, 1.9, 1.98, 1.75, 1.0, 18), S.solid_box(x, 1.9, .3, .3)
        for s in (-1, 1):
            S.prop('lounger', x + s * .95, 2.2, 0, s=1.02)
            S.box('linen', x + s * .95, .36, 2.75, .5, .025, .7, tint=['#e8765c', '#4fa3a0', '#f0c35a'][i])
        S.cyl('wood', x, .0, 2.65, .2, .36, 16), S.solid_box(x, 2.65, .4, .4), S.prop('cocktail', x + .06, 2.65, 0, .36), S.prop('bowl', x - .07, 2.7, 0, .36, s=.5)
        S.prop('cooler' if i % 2 else 'bag1', x + .3, .9, 20, 0, s=.8)
    S.cushion('t', .38)
    # parasols further down the beach
    for i, (x, z) in enumerate(((19.0, 1.0), (21.6, -.6), (-1.0 + 10.6, -.6), (30, 3), (35.5, 2), (41, 4), (-29, 3.4), (-35, 1.6), (-42, 4))):
        S.prop('umbrellab' if i % 2 else 'umbrellac', x, z, i * 40, 0, s=1.05)
        for s in (-1, 1):
            S.prop('deckchair', x + s * .75, z + .5, 6 * s, 0)
        if abs(x) < X:
            S.solid_box(x, z + .4, 2.3, 1.1)

    # ---- cabanas with curtains
    for x in (-18.6, -14.2):
        z = 3.4
        S.box('deck', x, 0, z, 2.9, .12, 2.5), S.solid(x - 1.5, x + 1.5, z - 1.4, z - .28)
        for a_ in (-1, 1):
            for b in (-1, 1):
                S.box('wood', x + a_ * 1.38, .12, z + b * 1.18, .09, 2.3, .09), S.solid_box(x + a_ * 1.38, z + b * 1.18, .2, .2)
                S.curtain('linen', x + a_ * 1.38, z + b * .72, x + a_ * 1.38, z + b * 1.12, .16, 2.38, folds=3, depth=.05, face=(x, z), tint='#fdf6e8')
                S.curtain('linen', x + a_ * 1.38, z + b * .72, x + a_ * 1.38, z + b * 1.12, .16, 2.38, folds=3, depth=.05, face=(x + a_ * 9, z), tint='#fdf6e8')
            S.box('wood', x, 2.36, z + a_ * 1.18, 2.9, .09, .09, bottom=True), S.box('wood', x + a_ * 1.38, 2.36, z, .09, .09, 2.5, bottom=True)
        for q in np.linspace(-1.3, 1.3, 9):
            S.box('wood', x + q, 2.45, z, .05, .08, 2.7, bottom=True)
        S.patch('linen', np.stack([np.stack([np.full(9, x + u), 2.56 - .1 * np.sin(np.linspace(0, math.pi * 2, 9)) ** 2, np.linspace(z - 1.2, z + 1.2, 9)], 1) for u in (-1.35, 1.35)]), out=(x, 0, z), smooth=True, tint='#fdf6e8')
        S.box('linen', x, .12, z - .6, 2.4, .34, 1.1, bevel=.06, tint='#e9dcc4'), S.box('linen', x, .46, z - 1.08, 2.4, .5, .18, bevel=.06, tint='#e9dcc4')
        for q, c in ((-.8, '#4fa3a0'), (.0, '#f0c35a'), (.8, '#e8765c')):
            S.box('linen', x + q, .47, z - .92, .42, .4, .14, tilt=0, bevel=.06, tint=c)
        S.prop('lantern', x + 1.0, z + .85, 20, .12, s=1.0), S.point(x + 1.0, .5, z + .85, 14, WARM), S.prop('lanternchand', x, z, 0, 2.4, s=.6), S.point(x, 1.95, z, 24, WARM)
    S.cushion('c', .47)

    # ---- fire pit with logs, light strings on poles
    fx, fz = 9.5, 5.0
    S.prop('stonefirepit', fx, fz, 0, 0, s=1.0), S.prop('campfire', fx, fz, 0, .06, s=.85), S.solid_box(fx, fz, 1.3, 1.3)
    S.effect('flame', fx, .22, fz, .95, 1.15, t=1), S.effect('flame', fx + .12, .22, fz + .1, .7, .8, t=4), S.effect('glow', fx, .6, fz, 4.2, c='#ff8a3c'), S.point(fx, .75, fz, 190, '#ff8f42', r=.25)
    for i in range(4):
        a = i * math.pi / 2 + math.pi
        x, z, ry = fx + 1.95 * math.sin(a), fz + 1.95 * math.cos(a), math.degrees(a) + 90
        ux, uz = math.cos(a), -math.sin(a)
        q = np.array([[x - ux * .85, .23, z - uz * .85], [x, .23, z], [x + ux * .85, .23, z + uz * .85]])
        log(S, 'bark', q[0], q[2], .23, 'cut')
    S.cushion('f', .46)
    poles = [(fx + 4.0 * math.sin(a_), fz + 3.6 * math.cos(a_)) for a_ in np.radians([45, 135, 225, 315])]
    for x, z in poles:
        mast(S, x, z, 3.3, r=.06)
    for i in range(4):
        (x, z), (x2, z2) = poles[i], poles[(i + 1) % 4]
        lightstring(S, (x, 3.2, z), (x2, 3.2, z2), .5, .6, .28, 14)
    lightstring(S, (poles[0][0], 3.2, poles[0][1]), (poles[2][0], 3.2, poles[2][1]), .6, .6, .28), lightstring(S, (poles[1][0], 3.2, poles[1][1]), (poles[3][0], 3.2, poles[3][1]), .6, .6, .28)

    # ---- volleyball
    nx, nz = 14.5, -4.6
    for s in (-1, 1):
        S.cyl('wood', nx, 0, nz + s * 4.1, .06, 2.6, 8), S.solid_box(nx, nz + s * 4.1, .3, .3)
        for a_, b in ((nx - 6.2, nx + 6.2),):
            S.box('linen', nx, .004, nz + s * 3.8, 12.4, .012, .07, tint='#2f6f9a')
        S.box('linen', nx + s * 6.2, .004, nz, .07, .012, 7.6, tint='#2f6f9a')
    S.solid(nx - .06, nx + .06, nz - 4.1, nz + 4.1)
    for y in (1.55, 2.42):
        S.tube('linen', catenary((nx, y, nz - 4.1), (nx, y, nz + 4.1), .03, 6), .022, 4, tint='#f0c35a')
    for q in np.arange(-3.9, 4.0, .3):
        S.tube('white', [(nx, 1.55, nz + q), (nx, 2.4, nz + q)], .006, 3, density=.1)
    for y in np.arange(1.7, 2.4, .17):
        S.tube('white', [(nx, y, nz - 4.05), (nx, y, nz + 4.05)], .006, 3, density=.1)
    S.prop('volleyball', nx - 2.2, nz + 1.0, 30), S.prop('beachball', nx + 5.0, nz - 4.6, 30)
    S.prop('lifeguard', 21, 6.4, 180), S.solid_box(21, 6.2, 3.7, 5.0), S.point(21, 3.4, 3.6, 70, WARM, r=.2)
    S.effect('flag', 19.4, 3.9, 8.2, .9, .55, ry=20, c='#e2483a', c2='#f4c542', t=2), S.cyl('white', 19.4, 0, 8.2, .025, 4.2, 6), S.solid_box(19.4, 8.2, .2, .2)

    # ---- pier with lamps, a ladder, the bench at its head
    q = np.array([8.1, 9.6, 13, 17.9])
    for i in range(3):
        z0, z1 = [(8.1, 9.6), (9.6, 17.9), (17.9, 19.0)][i]
        h0, h1 = (0.0, .42) if i == 0 else (.42, .42)
        S.quad('deck', (-1.55, h0, z0), (1.55, h0, z0), (1.55, h1, z1), (-1.55, h1, z1), out=(0, -9, z0), turn=True)
        for s in (-1, 1):
            S.quad('wood', (s * 1.55, h0 - .3, z0), (s * 1.55, h0 - .3, z1), (s * 1.55, h1, z1), (s * 1.55, h0, z0), out=(0, 0, z0), density=.4)
    S.wall('wood', -1.55, 19.0, 1.55, 19.0, .1, .42, (0, 40), density=.4)
    for z in (9.7, 11.8, 13.9, 16.0, 18.1):
        for s in (-1, 1):
            S.cyl('bark', s * 1.5, -1.6, z, .075, 3.05, 8), S.solid_box(s * 1.52, z, .2, .2)
            if z < 18:
                S.tube('wood', catenary((s * 1.5, 1.36, z), (s * 1.5, 1.36, z + 2.1), .12, 6), .022, 5)
            if s * (1 if int(z * 10) % 4 == 1 else -1) > 0 or z > 18:
                S.prop('lantern', s * 1.5, z, z * 30, 1.45, s=.75), S.point(s * 1.5, 1.65, z, 16, WARM), S.effect('glow', s * 1.5, 1.65, z, .8, c='#ffc67a')
    for s in (-1, 1):
        S.solid(min(s * 1.46, s * 1.6), max(s * 1.46, s * 1.6), 9.6, 18)
    S.prop('benchpark2', 0, 16.9, 0, .42, s=1.1), S.solid_box(0, 16.6, 1.5, .25), S.cushion('p', .47)
    S.solid(-X, -1.62, 13.4, Z), S.solid(1.62, X, 13.4, Z)
    S.prop('rowboat', -6.4, 10.6, 120, -.05), S.solid_box(-6.4, 10.6, 3.2, 2.2), S.prop('boat', 5.8, 14.8, 75, -.22), S.prop('boat', -14.5, 16.5, 100, -.22), S.prop('rowboat', 24, 21, 40, -.2)

    # ---- palms, hammock, plants, shells
    palms = [(-22.6, -9.6, 1), (-23.4, -2.2, .9), (-12.0, -9.2, .95), (-8.2, -8.6, 1.0), (2.2, -9.0, .92), (8.4, -9.4, 1.05), (22.6, -9.8, 1), (23.2, 1.2, .92), (-22.8, 7.2, .95), (17.2, 8.0, .85), (-11.0, 7.0, .9), (14.0, 1.8, .88), (17.7, 2.6, .95), (-1.2, 5.6 - 11.4, .8)]
    for i, (x, z, k) in enumerate(palms):
        tree(S, 'palma' if i % 2 else 'palmb', x, z, k, True, trunk=.45)
    S.prop('hammock', 15.85, 2.2, 78, .5, s=1.2), S.solid(14.2, 17.5, 1.7, 2.8)
    grove(S, ['palma', 'palmb'], around(26, X, Z, 2, 26, 7, 5, lambda x, z: z > 6), .85, 1.2, 5)
    r = np.random.default_rng(6)
    for i, (x, z) in enumerate(around(46, X - .4, Z - .4, 0, 14, 17, 2.4, lambda x, z: z > 5 or (abs(z + 13) < 2.2) or (abs(x) < 16 and z < -15))):
        S.prop(['tree_bush2', 'grasstuft', 'fern', 'grasstuft', 'tree_bush'][i % 5], x, z, i * 70, float(S.hill(x, z)) - .05, s=[.6, 2.2, 1.6, 2.6, .7][i % 5], wind=True)
    for i in range(40):
        x, z = r.uniform(-24, 24), r.uniform(-9.5, 9)
        if any(a - .4 < x < b + .4 and c - .4 < z < d + .4 for a, b, c, d in S.solids):
            continue
        if i % 3 == 0:
            S.prop('grasstuft', x, z, i * 40, 0, s=.8, wind=True)
        else:
            S.prop('rock1', x, z, i * 60, -.02, s=.07 + .06 * r.random())
    for x, z in ((-7.0, -10.4), (10.8, -10.4)):
        S.prop('trash', x, z, 0, s=.8), S.solid_box(x, z, .5, .5)
    return S
