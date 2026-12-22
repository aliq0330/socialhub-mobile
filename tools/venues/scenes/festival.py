"""Open-air festival at nightfall: a big arched stage with screens, beams and flames, a canopy of light strings over the square, an entrance arch, food trucks and market stalls, a striped tent,
a fire circle with straw bales, tall flags, the big wheel, and a camp of glowing tents on the hills."""
from outdoor import *

WARM, AMB, PINK, CYA, VIO = '#ffc27a', '#ff9a3c', '#ff4f7a', '#3fc8e8', '#7a5cff'


def build(layouts):
    S = Scene('festival', layouts)
    X, Z = 28, 22
    S.room = [-X, X, 0, 16, -Z, Z]
    S.envbox = [-40, 40, -.5, 30, -34, 34]
    S.size, S.key, S.grid, S.wb, S.samples = 2048, .5, 2.8, .3, 64
    S.envat = [0, 1.8, -2]
    metals(S)
    S.mat('grass', 'grass', 3.0, tint='#f0eccb')
    S.mat('far', 'grass', 7.0, tint='#dfe0b8')
    S.mat('path', 'gravel', 2.4, tint='#dcc5a2')
    S.mat('deck', 'deck', 1.6, tint='#e0c8a8')
    S.mat('stagefloor', 'darkwood', 1.6, gloss=.5, rough=.3, tint='#8d8a92')
    S.mat('wood', 'midwood', 1.2, tint='#ffe3bd')
    S.mat('cloth', 'fabric', .7, tint='#ffffff')
    S.mat('straw', 'thatch', .8, tint='#ffe2a0')
    S.mat('stone', 'stone', 1.4, tint='#d9d2c6')
    S.mat('soil', 'gravel', 1.2, tint='#6d5844')
    S.sky = dict(name='dusk', turn=.115, strength=.17, gain=.55, max=6, light=(.8, .82, 1.2), tint=[.72, .66, 1])
    S.fog = dict(color=[.045, .038, .075], near=50, far=130)

    # ---- ground
    S.floor('grass', -X, X, -Z, Z, density=1.1)
    hills(S, 'far', X, Z, 90, 8, 11, step=6)
    path(S, 'path', [(0, -24), (0, -17), (0, -12.4)], 4.6)
    S.disc('path', 0, .012, -6.5, 6.2, 40)
    path(S, 'path', [(-5.2, -9.5), (-9, -10.9), (-15, -11.2), (-22, -11)], 2.6, .02), path(S, 'path', [(5.2, -9.5), (10, -10.7), (16, -10.8), (22, -9)], 2.6, .02), path(S, 'path', [(0, -.6), (-1.3, 1.6), (-2.9, 4.2), (-2.6, 7.6), (0, 12.0)], 2.2, .02)
    path(S, 'path', [(-5.5, -4), (-10, -1.5), (-14.4, 3.4)], 2.0, .02), path(S, 'path', [(5.5, -4), (12, -1.6), (18.4, 2.2)], 2.0, .02)

    # ---- the stage
    h, x1, z0, z1 = 1.2, 8.5, 14.6, 21.8
    S.floor('stagefloor', -x1, x1, z0, z1, h), S.quad('black', (-x1, 0, z0), (x1, 0, z0), (x1, h, z0), (-x1, h, z0), out=(0, 0, z0 + 1))
    glow(S, 0, h - .05, z0 - .03, 2 * x1, .05, .03, AMB, 5), S.area(0, h - .15, z0 - .25, 17, .1, 90, AMB, to=(0, -.5, -1))
    for i in range(12):
        S.box('deck', -7.8 + i * 1.42, .06, z0 - .02, 1.36, 1.0, .03, turn=True)
    for s in (-1, 1):
        S.quad('deck', (s * x1, h, z0), (s * x1, h, z1), (s * (x1 + 3.4), 0, z1), (s * (x1 + 3.4), 0, z0), out=(s * x1, -1, 17))
        S.patch('black', [[(s * x1, 0, z0), (s * (x1 + 3.4), 0, z0)], [(s * x1, h, z0), (s * (x1 + 3.4), .001, z0)]], out=(s * 10, .5, z0 + 1))
        S.tube('steel', [(s * x1, h, z0 + .06), (s * x1, h + 1, z0 + .06), (s * (x1 + 3.4), 1.0, z0 + .06), (s * (x1 + 3.4), 0, z0 + .06)], .025, 6)
    S.solid(-x1 - 3.5, x1 + 3.5, z0 - .2, z0 + .12), S.occluder(0, 18.2, 17, 7.2, 0, h)
    # the roof: five arches of truss with a sail over them
    a = np.linspace(0, math.pi, 15)
    def arch(z, w, hh):
        return np.stack([w * np.cos(a), .2 + hh * np.sin(a) ** .8, np.full(15, z)], 1)
    rings = [arch(z, w, q) for z, w, q in ((13.6, 12.6, 11.2), (16.2, 12.0, 10.4), (18.8, 11.3, 9.6), (22.2, 10.4, 8.8))]
    for k, r_ in enumerate(rings):
        if k in (0, 3):
            for p, q in zip(r_, r_[1:]):
                truss(S, p, q, .5, .035, 'steel', 1.4, tint='#a9adb8')
        else:
            S.tube('steel', r_, .09, 6)
    sail = np.stack([np.stack([r_[:, 0] * 1.03, r_[:, 1] + .35, r_[:, 2]], 1) for r_ in rings])
    S.patch('cloth', sail, out=(0, 0, 18), smooth=True, density=.6, tint='#e8e4f4'), S.patch('cloth', sail - [0, .06, 0], out=(0, 0, 18), inwards=True, smooth=True, density=.6, tint='#c9c2e2')
    S.bulbs([tuple(p + [0, -.15, -.4]) for p in rings[0][1:-1]], .5, '#ffb070')
    back = rings[3]
    S.patch('black', np.stack([back, np.stack([back[:, 0], np.zeros(15), back[:, 2]], 1)]), out=(0, 3, 0), inwards=True, density=.4)
    S.box('black', 0, 1.9, 21.75, 13.4, 5.7, .25), led(S, 0, 4.75, 21.56, 13.0, 5.3, 180, 0, 1500, PINK, AMB, light='#ffa0a8', level=1.0, down=.15)
    for s in (-1, 1):
        S.box('black', s * 15.6, 3.0, 15.4, 5.2, 3.3, .22, ry=-s * 16, bottom=True), led(S, s * 15.56, 4.65, 15.25, 5.0, 3.1, 180 + s * 16, 6 if s < 0 else 1, 330, CYA, PINK, t=s * 3, light='#ff9ab8', level=.8)
        for q in (13.4, 17.8):
            truss(S, (s * q, 0, 15.2 if q < 15 else 16.4), (s * q, 6.6, 15.2 if q < 15 else 16.4), .34), S.solid_box(s * q, 15.2 if q < 15 else 16.4, .6, .6)
        S.prop('linearray', s * 10.3, 13.4, 180 + s * 8, 7.6, s=1.7), S.box('steel', s * 10.3, 7.4, 13.5, .04, .6, .04)
        for q in (0, 1):
            S.prop('speakera', s * (6.0 + q * 1.15), 13.7, 180, 0, s=.9)
        S.solid(min(s * 5.4, s * 7.8), max(s * 5.4, s * 7.8), 13.1, 14.4)
        S.prop('monitor', s * 3.2, 15.3, 90 - s * 8, h), S.prop('micstand', s * 3.0, 16.4, 180, h), S.prop('guitarstand' if s < 0 else 'bass', s * 4.2, 17.4, 180 - s * 14, h), S.solid_box(s * 4.2, 17.4, .5, .5)
        for q in range(3):
            S.prop('amp', s * (3.6 + q * .95), 20.3, 180, h, s=S.fit('amp', .92)), S.prop('amp', s * (3.6 + q * .95), 20.3, 180, h + .87, s=S.fit('amp', .92))
        S.solid(min(s * 3, s * 6.1), max(s * 3, s * 6.1), 19.8, 20.9)
        S.prop('flightcase', s * 7.6, 20.8, s * 12, h), S.solid_box(s * 7.6, 20.8, 1.1, .8)
        S.cyl('black', s * 7.2, h, 15.0, .16, .12, 14), S.effect('flame', s * 7.2, h, 15.0, .55, 1.9, t=s), S.point(s * 7.2, h + .8, 15.0, 70, '#ff9a4a', r=.2)
        S.solid(min(s * 12.3, s * 27.9), max(s * 12.3, s * 27.9), 18.4, 18.8)
        S.curtain('cloth', s * 12.3, 18.6, s * 27.9, 18.6, 0, 2.6, folds=40, depth=.09, face=(s * 18, 0), per=5, tint='#2c2a3a')
    S.box('black', 0, h, 19.4, 3.6, .4, 2.8, bevel=.02), S.prop('drums', 0, 19.4, 180, h + .4), S.solid(-1.8, 1.8, 18.0, 20.8)
    S.prop('micstand', 0, 15.9, 180, h), S.prop('synth', -6.6, 17.6, 160, h), S.solid_box(-6.6, 17.6, 1.4, .7), S.prop('decks', 6.7, 17.6, 200, h + .9, s=1.0), S.box('black', 6.7, h, 17.6, 1.5, .9, .7, 20, bevel=.02), S.solid_box(6.7, 17.6, 1.6, .9)
    k = 0
    for z, y, w, n in ((14.4, 8.6, 9.2, 8), (17.6, 8.2, 8.6, 6)):
        truss(S, (-w, y, z), (w, y, z), .42, .028, tint='#8d92a0')
        for i in range(n):
            x = -w * .88 + 1.76 * w * i / (n - 1)
            c, c2 = ((PINK, AMB), (VIO, CYA), (AMB, WARM))[k % 3]
            S.prop('movinghead', x, z, 180, y - .18, s=1.1), S.effect('beam', x, y - .55, z, .1, 1.2, 10.5, ry=180, rx=(.62 if z < 16 else .2) * (1 if i % 2 else .55), c=c, c2=c2, v=1, t=k * 1.9), S.effect('glow', x, y - .55, z, 1.3, c=c)
            S.spot(x, y - .6, z, x * .7, h, 17 + i % 3, 620, c if k % 3 != 2 else WARM, 44, .6, .08)
            k += 1
    for x in (-9.0, -4.5, 4.5, 9.0):  # beams into the sky from behind the stage
        S.effect('beam', x, 9.0, 22.6, .16, 2.2, 26, ry=180, rx=2.9 if abs(x) > 5 else 3.0, c=VIO if abs(x) > 5 else PINK, c2=CYA, v=.8, t=x)
    for x in (-5, 0, 5):
        S.spot(x, 8.2, 11.5, x * .6, 1.6, 17, 800, WARM, 34, .6, .08)
    for i in range(8):
        S.prop('barrier', -7 + i * 2, 12.3, 0, s=S.fit('barrier', 2.0))
    S.solid(-8.1, 8.1, 12.1, 12.55)
    # colour that spills over the crowd's ground
    for x, z, c in ((-9, 9, PINK), (9, 9, VIO), (0, 8, AMB), (-14, 12, CYA), (14, 12, PINK)):
        S.spot(x * .7, 8.4, 14, x, 0, z, 900, c, 58, .9, .2)

    # ---- mixing desk under a small roof
    x, z = 0, 3.6
    S.box('deck', x, 0, z, 3.6, .1, 2.8), S.box('black', x, .1, z + .7, 2.8, .8, .7, bevel=.02), S.prop('mixer', x - .55, z + .7, 0, .9, s=1.0), S.prop('laptop', x + .85, z + .7, 180, .9), S.prop('officechair', x - .5, z - .3, 10, .1), S.solid_box(x, z, 3.6, 2.8)
    for a_ in (-1.7, 1.7):
        for b in (-1.3, 1.3):
            S.cyl('steel', x + a_, 0, z + b, .05, 2.9, 8)
    S.lathe('cloth', x, 2.8, z, [(2.75, 0), (1.2, .55), (.001, 1.3)], 4, arc=(45, 405), tint='#e0564a'), S.lathe('cloth', x, 2.78, z, [(2.72, 0), (1.2, .52), (.001, 1.27)], 4, arc=(45, 405), inside=True, tint='#e0564a'), S.point(x, 2.7, z, 46, WARM)

    # ---- the square: a mast and a roof of light strings
    mx, mz = 0, -6.5
    S.cyl('wood', mx, 0, mz, .16, 7.6, 12), S.cyl('stone', mx, 0, mz, .9, .45, 24, bevel=.05), S.solid_box(mx, mz, 1.5, 1.5)
    for i in range(3):
        S.effect('flag', mx, 7.6 - i * .0, mz, 1.4 - i * .2, .8, ry=i * 120, c=[PINK, AMB, CYA][i], c2='#ffffff', t=i * 2) if i == 0 else None
    for i in range(10):
        q = math.radians(18 + i * 36)
        x, z = mx + 8.4 * math.sin(q), mz + 7.6 * math.cos(q)
        mast(S, x, z, 3.5, r=.07)
        lightstring(S, (mx, 6.9, mz), (x, 3.45, z), .7, .62, .34, 26 if i % 2 else 0)
        q2 = math.radians(18 + (i + 1) * 36)
        lightstring(S, (x, 3.45, z), (mx + 8.4 * math.sin(q2), 3.45, mz + 7.6 * math.cos(q2)), .35, .7, .3)
        S.prop('lantern', x, z, i * 30, .0, s=1.1) if i % 3 == 0 else None
    S.point(mx, 5.6, mz, 260, WARM, r=1.0)

    # ---- the gate: a timber arch with a ring of lamps, flags, ticket booths
    for s in (-1, 1):
        truss(S, (s * 3.2, 0, -20), (s * 3.2, 5.0, -20), .55, .04, 'steel', .9, tint='#a9adb8'), S.solid_box(s * 3.2, -20, .8, .8)
        S.box('cloth', s * 3.2, .2, -20.32, .9, 4.2, .02, tint=PINK if s < 0 else VIO), S.box('cloth', s * 3.2, .2, -19.68, .9, 4.2, .02, tint=PINK if s < 0 else VIO)
        S.box('wood', s * 6.6, 0, -20, 2.2, 1.05, 1.5, turn=True), S.box('wood', s * 6.6, 2.35, -20, 2.7, .12, 2.0, bottom=True), S.solid_box(s * 6.6, -20, 2.4, 1.7), S.point(s * 6.6, 2.2, -20, 40, WARM)
        for a_ in (-1, 1):
            for b in (-.65, .65):
                S.box('wood', s * 6.6 + a_, 1.05, -20 + b, .1, 1.3, .1)
        S.lathe('cloth', s * 6.6, 2.47, -20, [(1.95, 0), (1.0, .4), (.001, .95)], 4, arc=(45, 405), tint='#f2b04a')
        for i, z in enumerate((-17.4, -14.6)):
            S.cyl('white', s * 3.6, 0, z, .035, 4.6, 8), S.effect('flag', s * 3.6, 3.5, z, .72, 2.1, ry=0 if s > 0 else 180, c=[PINK, AMB, CYA, VIO][i + (s > 0) * 2], c2='#fff2d8', t=i + s), S.solid_box(s * 3.6, z, .25, .25)
        S.solid(min(s * 7.8, s * 27.9), max(s * 7.8, s * 27.9), -20.4, -19.9)
        for i in range(9):
            S.prop('barrier', s * (9.0 + i * 2.05), -20.15, 0, s=S.fit('barrier', 2.0))
    a2 = np.linspace(0, math.pi, 13)
    ar = np.stack([3.2 * np.cos(a2), 5.0 + 1.5 * np.sin(a2), np.full(13, -20)], 1)
    for p, q in zip(ar, ar[1:]):
        truss(S, p, q, .5, .035, 'steel', .8, tint='#a9adb8')
    S.box('black', 0, 4.35, -20, 5.6, 1.0, .3, bottom=True), led(S, 0, 4.85, -20.17, 5.4, .85, 180, 1, 60, PINK, AMB, light='#ffa070', level=.8), led(S, 0, 4.85, -19.83, 5.4, .85, 0, 0, 60, PINK, AMB, t=5, light='#ffa070', level=.8)
    S.bulbs([tuple(p + [0, .35, -.3]) for p in ar], .5, '#ffc07a'), S.bulbs([tuple(p + [0, .35, .3]) for p in ar], .5, '#ffc07a')

    # ---- food trucks and picnic tables
    for i, (x, m, ry) in enumerate(((-21.5, 'icetruck', 6), (-15.2, 'pizzatruck', -4))):
        S.prop(m, x, -14.2, ry, s=1.12), S.solid_box(x, -14.2, 5.0, 3.0), S.area(x, 2.6, -12.0, 2.6, .5, 110, WARM), S.effect('glow', x - 1.6, 2.9, -12.2, 1.2, c='#ffc67a'), S.effect('glow', x + 1.6, 2.9, -12.2, 1.2, c='#ffc67a')
        S.prop('chalkboard', x + 2.6, -11.6, 10, 0, s=1.0) if i else None
    def stall(x, z, ry, tint, goods, sc=1.0):
        S.prop('stall', x, z, ry, s=sc), S.solid_box(x, z, 3.0 * sc, 1.9 * sc, ry)
        R = rot(ry)
        for k_, q in enumerate((-1.0, -.45, .1, .6, 1.05)):
            p = R @ np.array([q * sc, 0, .1])
            S.prop(goods[k_ % len(goods)], x + p[0], z + p[2], q * 90, .83 * sc, s=.8)
        S.point(x, 2.0 * sc, z, 46, WARM), S.effect('glow', x, 2.05 * sc, z, .9, c='#ffc67a')
    stall(-9.6, -14.4, 0, None, ['burger', 'takeaway', 'croissant'], 1.1), stall(9.6, -14.4, 0, None, ['vase1', 'candleholders', 'bowl', 'vaseantique'], 1.1), stall(13.8, -14.4, 0, None, ['books', 'plantsmall', 'teaset'], 1.1), stall(18, -14.4, 0, None, ['produce', 'bananas', 'cocktail'], 1.1), stall(22.2, -14.4, 0, None, ['bag1', 'lantern', 'beachball'], 1.1)
    S.prop('icecart', 6.6, -13.2, 200), S.solid_box(6.6, -13.2, 1.6, 1.2)
    for i, (x, z) in enumerate(((-19, -7.4), (-14.4, -8.2), (-9.8, -7.4))):
        S.prop('picnictable', x, z, 90, s=.98), S.solid_box(x, z, 2.7, .8)
        S.prop(['pizza', 'burger', 'sushi'][i], x + .3, z, 30, .77), S.prop('lantern', x - .5, z, 20, .77, s=.6), S.point(x - .5, 1.1, z, 20, WARM), S.prop('cocktail', x + .8, z - .15, 0, .77)
    S.cushion('f', .46)
    for (x, z), (x2, z2) in (((-22.4, -9.8), (-16.6, -9.8)), ((-16.6, -9.8), (-11.6, -9.8)), ((-22.4, -5.4), (-16.6, -5.4)), ((-16.6, -5.4), (-11.6, -5.4))):
        lightstring(S, (x, 3.1, z), (x2, 3.1, z2), .45, .6, .28, 16)
    for x in (-22.4, -16.6, -11.6):
        for z in (-9.8, -5.4):
            mast(S, x, z, 3.2, r=.06)
    for x in (11.6, 15.9, 20.1):
        lightstring(S, (x - 2.1, 3.0, -12.9), (x + 2.1, 3.0, -12.9), .3, .55, .28, 12, wire=True)

    # ---- fire circle with straw bales, the striped tent
    fx, fz = -18.5, 6.0
    S.disc('soil', fx, .012, fz, 3.7, 32), S.prop('stonefirepit', fx, fz, 0, 0, s=1.15), S.prop('campfire', fx, fz, 0, .06, s=1.0), S.solid_box(fx, fz, 1.5, 1.5)
    S.effect('flame', fx, .24, fz, 1.1, 1.4, t=1), S.effect('flame', fx + .14, .24, fz + .1, .8, 1.0, t=4), S.effect('glow', fx, .7, fz, 5, c='#ff8a3c'), S.point(fx, .85, fz, 260, '#ff8f42', r=.3)
    for i in range(6):
        q = i / 6 * 2 * math.pi
        S.box('straw', fx + 2.75 * math.sin(q), 0, fz + 2.75 * math.cos(q), 1.25, .46, .55, math.degrees(q), bevel=.04)
    S.cushion('l', .46), S.prop('hay', -23.6, 8.6, 30, s=1.0), S.solid_box(-23.6, 8.6, 2.0, 1.6), S.prop('guitarstand', fx - 3.4, fz + 1.4, 60, 0), S.solid_box(fx - 3.4, fz + 1.4, .5, .5)
    tx, tz, tr = -20.6, 14.0, 3.9
    n = 16
    for i in range(n):  # wedges in two colours make the stripes
        a0, a1 = 360 / n * i, 360 / n * (i + 1)
        c = '#e0564a' if i % 2 else '#fbeed6'
        for ins in (False, True):
            S.lathe('cloth', tx, 2.5, tz, [(tr, 0), (tr * .55, .85), (tr * .2, 1.9), (.05, 3.1)], 2, arc=(a0, a1), tint=c, inside=ins, density=.6)
            S.lathe('cloth', tx, 2.12, tz, [(tr * .985, 0), (tr, .4)], 2, arc=(a0, a1), tint='#fbeed6' if i % 2 else '#e0564a', inside=ins, density=.6)
        if i % 2 == 0:
            q = math.radians(a0)
            S.cyl('wood', tx + tr * .97 * math.sin(q), 0, tz + tr * .97 * math.cos(q), .05, 2.6, 8), S.solid_box(tx + tr * .97 * math.sin(q), tz + tr * .97 * math.cos(q), .2, .2)
    S.cyl('wood', tx, 0, tz, .08, 5.6, 10), S.solid_box(tx, tz, .4, .4), S.effect('flag', tx, 5.45, tz, .9, .45, ry=30, c=AMB, c2='#ffffff'), S.point(tx, 2.9, tz, 150, WARM, r=.4), S.effect('glow', tx, 2.9, tz, 2.4, c='#ffc67a')
    rug(S, tx - 1.0, tz + .2, 2.6, 3.0, '#7a3f6a', '#f0c35a', 20, inner='#8a4a78'), rug(S, tx + 1.8, tz - .6, 1.8, 2.4, '#2f6f7a', '#f0d9ab', -15)
    for q, c in ((0, '#e0564a'), (70, '#f0c35a'), (140, '#3fa7a0'), (220, '#7a5cc8'), (290, '#e08a4a')):
        S.prop('beanbag', tx + 2.2 * math.sin(math.radians(q)), tz + 2.2 * math.cos(math.radians(q)), q + 180, s=.85), S.solid_box(tx + 2.3 * math.sin(math.radians(q)), tz + 2.3 * math.cos(math.radians(q)), .6, .6)
    S.seats('g', 'beanbag', .0, top=.36, s=.95)

    # ---- the big wheel and the games beside it
    wx, wz = 26.2, 6.0
    S.prop('ferris', wx, wz, 0, -13.05, s=1.45)  # the model has a stray piece 9 m below its deck: it goes under the ground
    S.solid(22.6, 28, .0, 12.0)
    for q in (.5, 11.5):
        S.spot(20.5, .5, q, wx, 10, wz, 900, PINK if q < 5 else CYA, 60, .8, .2)
    S.point(23.4, 10, wz, 700, '#ffd9a8', r=1.0)
    for i in range(6):
        S.prop('barrier', 22.4, .9 + i * 2.05, 90, s=S.fit('barrier', 2.0))
    for x, z, ry in ((17.6, 7.4, -70), (17.9, 10.4, -90)):
        S.prop('hoops', x, z, ry), S.solid_box(x, z, 2.2, 2.2)
    S.point(16.4, 3.0, 9.0, 90, '#ffd0a0', r=.3)
    S.box('wood', 17.6, .82, 3.4, 2.6, .06, .9, bottom=True), S.solid_box(17.6, 3.4, 2.6, .9), S.prop('backgammon', 17.0, 3.4, 0, .88, s=.9), S.prop('chess', 18.1, 3.4, 0, .88, s=.95)
    for q in (-1.2, 1.2):
        S.box('wood', 17.6 + q, 0, 3.4, .08, .82, .8)
    for x, z in ((-7.0, -16.4), (7.0, -17.2), (12.4, -5.0), (-12.8, -1.6), (11.6, 6.8), (-11.8, 8.6)):
        S.prop('trash', x, z, x * 20, s=.85), S.solid_box(x, z, .5, .5)
    for i, (x, z) in enumerate(((-14.2, 9.6), (14.6, 9.2), (-24.6, -2.0), (24.4, -4.6), (13.2, -7.6), (-6.8, -13.0 + 24))):
        S.cyl('white', x, 0, z, .04, 5.0, 8), S.effect('flag', x, 3.9, z, .72, 2.0, ry=i * 40, c=[CYA, PINK, AMB, VIO][i % 4], c2='#fff2d8', t=i * 2), S.solid_box(x, z, .25, .25)
    for x, z in ((-25.8, -17), (25.8, -17), (-25.6, 1.6), (12.8, 9.8), (-12.6, 11.2)):
        S.prop('floodlights', x, z, math.degrees(math.atan2(-x, -z)), s=1.6), S.solid_box(x, z, 1.2, 1.2), S.spot(x, 3.3, z, x * .3, 0, z * .3, 260, WARM, 80), S.effect('glow', x, 3.35, z, 2.0, c='#ffd9a8')

    # ---- trees, camp on the hills
    for k_, x, z, s_ in (('tree_oak', -25.4, -7.6, .9), ('tree_ash', 25.2, -8.6, .9), ('tree_ash', -26, 12.4 - 1.6, .8), ('tree_oak', 24.8, -13.4 + 23.6 + 6, .8)):
        tree(S, k_, x, z, s_)
    ok = lambda x, z: abs(x) < 6 and z < 0
    grove(S, ['tree_oak', 'tree_ash', 'tree_pine', 'tree_pine'], around(44, X, Z, 3, 26, 5, 6.5, ok), .9, 1.35, 2)
    r = np.random.default_rng(8)
    for i, (x, z) in enumerate(around(26, X, Z, 6, 30, 21, 4.5, ok)):
        y, ry, c = float(S.hill(x, z)), math.degrees(math.atan2(-x, -z)) + r.uniform(-40, 40), ['#f0a04a', '#5fb0b8', '#e8705a', '#f2dfae', '#9a86d8'][i % 5]
        R = rot(ry)
        P = lambda u, v, w: tuple(np.array([x, y - .1, z]) + R @ np.array([u, v, w]))
        for s_ in (-1, 1):  # a lamp inside: the cloth glows
            S.quad('glow', P(s_ * 1.0, 0, -1.2), P(s_ * 1.0, 0, 1.2), P(0, 1.45, 1.2), P(0, 1.45, -1.2), out=(x, y, z), tint=c, alpha=g2a(.5), lm=False)
        for w_ in (-1.2, 1.2):
            S.quad('glow', P(-1.0, 0, w_), P(1.0, 0, w_), P(0, 1.45, w_), P(0, 1.45, w_), out=(x, y, z), tint=c, alpha=g2a(.75), lm=False)
        if i % 3 == 0:
            S.point(x, y + 1.0, z, 60, WARM, r=.4)
    for i in range(46):
        x, z = r.uniform(-27, 27), r.uniform(-19, 12)
        if any(a_ - .4 < x < b + .4 and c_ - .4 < z < d + .4 for a_, b, c_, d in S.solids) or abs(x) < 3:
            continue
        S.prop('grasstuft', x, z, i * 40, 0, s=.8, wind=True)
    return S
