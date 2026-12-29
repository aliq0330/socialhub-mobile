"""Nightclub: black and smoked brass, one violet-to-magenta wash and warm amber at the bar and the booths. A DJ stage before a wall of light, a mirror-black dance floor under a ring of
trusses, a raised VIP deck with velvet booths, a long backlit bar. Coloured light only where it has a job."""
from common import *

VIO, MAG, BLUE, AMB = '#8b4dff', '#ff3d8f', '#3d7bff', '#ffb469'


def hightable(S, x, z, i):
    """A round table to stand at, with a drink and a candle."""
    S.cyl('stone', x, 1.04, z, .33, .035, 26, bottom=True)
    S.cyl('brass', x, 1.028, z, .335, .012, 26, top=False, bottom=True)
    S.cyl('brass', x, 0, z, .035, 1.03, 10, top=False)
    S.cyl('brass', x, 0, z, .22, .02, 20)
    a = i * 2.3
    S.prop('cocktail', x + .17 * math.sin(a), z + .17 * math.cos(a), i * 50, 1.075)
    if i % 2:
        S.prop('wineglass', x - .16 * math.sin(a + .8), z - .16 * math.cos(a + .8), 0, 1.075)
    S.lathe('glass', x, 1.075, z, [(.03, 0), (.034, .065)], 12, alpha=.3)
    S.effect('flame', x, 1.095, z, .026, .046, t=i * 1.37)
    S.aura((x, 1.12, z), (x, 1.125, z), .22, AMB, .35)
    S.point(x, 1.22, z, 5, AMB, r=.03)
    S.solid_box(x, z, .5, .5)


def smooth(pts, n=5):
    """A smooth line through the points."""
    q = [np.array(pts[0], float), *(np.array(p, float) for p in pts), np.array(pts[-1], float)]
    out = []
    for a, b, c, d in zip(q, q[1:], q[2:], q[3:]):
        for t in np.linspace(0, 1, n + 1)[:-1]:
            out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return out + [q[-1]]


def wings(S, x, y, z):
    """A pair of wings drawn with light on the wall by the doors: who stands before it wears them. It looks along +z."""
    edge = lambda u: np.array((.13 + .72 * u, .24 + .72 * math.sin(.15 + 1.62 * u)))  # the bone of the wing, from the shoulder to the bend
    for s in (-1, 1):
        put = lambda pts: [(x + s * a * .84, y + b * .84, z) for a, b in pts]
        neon(S, put(smooth([edge(u) for u in np.linspace(0, 1, 6)])), .014, '#ffe9d2', 5, .2)
        for row, (reach, count, col) in enumerate(((1.0, 7, MAG), (.56, 6, VIO))):
            tip, side, long = [], [], []
            for i in range(count):  # feather beside feather
                u = i / (count - 1)
                a = math.radians(-86 + 84 * u ** 1.15)
                side.append(np.array((-math.sin(a), math.cos(a))))
                long.append(np.array((math.cos(a), math.sin(a))) * (.5 + .52 * math.sin(math.pi * (.12 + .55 * u))) * reach)
                tip.append(edge(u * .97))
            line = []
            for i, (r, w, d) in enumerate(zip(tip, side, long)):
                line += [r + d * .86 - w * .05, r + d * .97 - w * .028, r + d * 1.0 + w * .015, r + d * .88 + w * .062]
                if i + 1 < count:
                    line.append((r + d * .58 + tip[i + 1] + long[i + 1] * .58) / 2 + w * .02)
            neon(S, put(smooth([edge(0)] + line + [edge(1)], 3)), .011, col, 5, .16)
    a = np.linspace(0, 2 * math.pi, 25)[:-1]
    neon(S, np.stack([x + .22 * np.cos(a), np.full(24, y + .78) + .05 * np.sin(a), np.full(24, z)], 1), .011, AMB, 5, .2, closed=True)
    S.area(x, y, z + .3, 2.2, 1.6, 26, MAG, to=(0, -.1, 1))


# places both the scene and the app know (src/features/world/engine/layouts/nightclub.ts, tested)
CLUB = dict(front=9.25, steps=dict(x=4.3, w=1.5, d=1.75), smoke=(1.4, 3.2), wings=-4.9, desk=(2.2, -6.2), tables=((7.5, -5.2), (7.5, -1.4), (7.5, 2.6), (-5.6, -6.6), (5.2, -7.4)))


def console_top():
    return .855


def build(layouts):
    S = Scene('nightclub', layouts)
    X, Z, H = 14, 14, 6.6
    S.room = [-X, X, 0, H, -Z, Z]
    S.fine, S.size, S.key, S.grid, S.wb = True, 2048, .46, 1.7, .3
    S.envat = [0, 2.0, 1]
    metals(S)
    S.mat('floor', 'marbleblack', 2.6, gloss=1, rough=.12, tint='#8d8898')
    S.mat('onyx', 'marblebeige', 1.3, gloss=.8, rough=.15, tint='#f0a04e')
    S.mat('dance', tint='#131218', gloss=1, rough=.05)
    S.mat('deck', 'parquetdark', 1.6, gloss=.5, rough=.25)
    S.mat('wall', 'concrete', 3, tint='#6b6474', gloss=.25, rough=.5)
    S.mat('deco', 'deco', 1.1, tint='#c79a52', gloss=.9, rough=.25, metal=.6)
    S.mat('brick', 'brickdark', 2.0, tint='#a08f98')
    S.mat('ceil', tint='#1a1a22', density=.35)
    S.mat('velvet', 'velvet', .7, tint='#ffffff', density=.9)
    S.mat('wood', 'walnutfine', 1.3, gloss=.6, rough=.24, tint='#8f6a52')
    S.mat('stone', 'marbleblack', 1.5, gloss=1, rough=.08)
    S.mat('foam', 'foam', 1.2, tint='#6a6672')
    S.mat('felt', tint='#101015', density=.4)

    D = (-6, 6, -4.2, 6.6)
    S.floor('floor', -X, X, -Z, Z, cut=[D, (-X, -8.6, -7, 7)])
    S.floor('dance', *D)
    S.effect('floor', (D[0] + D[1]) / 2, .012, (D[2] + D[3]) / 2, 12, 1, 10.8, c=VIO, c2=MAG, v=9)
    for a, b in (((D[0], D[2]), (D[1], D[2])), ((D[1], D[2]), (D[1], D[3])), ((D[1], D[3]), (D[0], D[3])), ((D[0], D[3]), (D[0], D[2]))):
        S.box('brass', (a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2, max(.05, abs(a[0] - b[0])), .008, max(.05, abs(a[1] - b[1])))
    S.wall('wall', -X, -Z, -X, Z, 0, H, (0, 0))
    S.wall('wall', X, -Z, X, Z, 0, H, (0, 0))
    S.wall('foam', -X, Z, X, Z, 0, H, (0, 0))
    S.wall('brick', -X, -Z, X, -Z, 0, H, (0, 0), holes=[(X - 1.6, X + 1.6, 0, 2.9)])
    S.floor('ceil', -X, X, -Z, Z, H, up=False)

    # ---- stage and DJ
    S.box('black', 0, 0, 11.6, 13, .95, 4.7, topmat='felt')
    # one walks up to the decks: a flight of steps on either side, open floor on the stage
    F, STEP = CLUB['front'], CLUB['steps']
    for s in (-1, 1):
        x0, x1 = s * STEP['x'] - STEP['w'] / 2, s * STEP['x'] + STEP['w'] / 2
        n = 5
        for i in range(n):
            d = STEP['d'] / n
            z0 = F - STEP['d'] + i * d
            S.box('black', (x0 + x1) / 2, 0, (z0 + F) / 2, x1 - x0, .95 * (i + 1) / (n + 1), F - z0, topmat='felt')
            glow(S, (x0 + x1) / 2, .95 * (i + 1) / (n + 1) - .03, z0 - .006, x1 - x0 - .06, .016, .012, MAG if i % 2 else VIO, 4)
        for x in (x0, x1):
            S.solid(x - .05, x + .05, F - STEP['d'] + .1, F)
            S.tube('brass', [(x, .0, F - STEP['d'] + .12), (x, .92, F - STEP['d'] + .12), (x, 1.75, F - .02), (x, .95, F + .1)], .018, 8)
    a, b = STEP['x'] - STEP['w'] / 2, STEP['x'] + STEP['w'] / 2
    for x0, x1 in ((-6.5, -b), (-a, a), (b, 6.5)):
        S.solid(x0, x1, F - .1, F + .1)
    for s in (-1, 1):
        S.solid(min(s * 6.42, s * 6.55), max(s * 6.42, s * 6.55), F, Z)
        S.solid_box(s * 5.75, 10.9, 1.1, 1.1), S.solid_box(s * 2.5, 9.9, 1.1, .6)
    S.solid(-1.85, 1.85, 10.18, 11.02)
    S.solid(-6.5, 6.5, 13.3, Z)
    S.occluder(0, 11.6, 13, 4.7, 0, .95)
    glow(S, 0, .9, 9.235, 13, .03, .02, MAG, 5)
    for i in range(13):
        S.box('brass', -6 + i, .06, 9.24, .03, .8, .02)
        S.box('felt', -5.5 + i, .08, 9.245, .9, .76, .02)
    S.box('stone', 0, .95, 10.6, 3.6, 1.02, .8, bevel=.04)
    glow(S, 0, 1.05, 10.19, 3.2, .035, .02, VIO, 6)
    glow(S, 0, 1.82, 10.19, 3.2, .035, .02, VIO, 6)
    S.effect('screen', 0, 1.46, 10.185, 3.0, .62, ry=180, v=1, c=VIO, c2=MAG, t=4)
    # within reach of whoever stands behind them (`Staff_dj` in tools/avatars/build_staff.py)
    for x in (-.57, 0, .57):
        S.prop('decks' if x else 'mixer', x, 10.67, 180, 1.97, s=S.fit('decks', .6) if x else S.fit('mixer', .5), tint=None if x else '#3a3a42')
    S.prop('laptop', 1.22, 10.66, 160, 1.97)
    S.prop('cocktail', -1.3, 10.7, 0, 1.97)
    for s in (-1, 1):
        S.prop('speakera', s * 5.75, 10.9, 180 - s * 14, .95, s=1.35)
        S.prop('speakera', s * 5.75, 10.9, 180 - s * 14, 2.57, s=1.1)
        S.prop('speakera', s * 7.6, 11.9, 180 - s * 20, 0, s=1.5)
        S.solid_box(s * 7.6, 11.9, 1.2, 1.2)
        S.prop('monitor', s * 2.5, 9.9, 90 - s * 20, .95)
    # the light wall: one screen, framed by vertical tubes that open like a fan
    led(S, 0, 3.75, 13.72, 9.6, 4.2, 180, 0, 520, VIO, MAG, light='#a85cff', level=1.0)
    S.box('black', 0, 1.5, 13.86, 9.9, 4.5, .22)
    for s in (-1, 1):
        for i in range(8):
            x = 5.3 + i * .52
            c = VIO if i % 2 else MAG
            neon(S, [(s * x, 1.2, 13.8 - i * .05), (s * (x + i * .1), 5.9, 13.8 - i * .05)], .018, c, 5, .26, .3)
        S.area(s * 7.2, 3.4, 13.5, 3.6, .3, 90, MAG, to=(0, 0, -1))

    # two tall screens carry the picture on beside the stage, and four nozzles on its edge blow the smoke (danceLights.ts)
    for s in (-1, 1):
        led(S, s * 11.0, 3.2, 13.9, 1.5, 4.6, 180, 0, 90, MAG if s > 0 else VIO, VIO if s > 0 else MAG, t=9 * s, light='#a85cff', level=.7)
        S.box('black', s * 11.0, .8, 13.97, 1.7, 4.85, .1)
        for x in CLUB['smoke']:
            S.cyl('steel', s * x, .95, F + .16, .07, .13, 12)
            S.cyl('black', s * x, .95, F + .16, .11, .05, 14)

    # ---- trusses, heads, beams, mirror ball
    ty = 5.5
    for a, b in (((-6.6, ty, -4.6), (6.6, ty, -4.6)), ((-6.6, ty, 7.0), (6.6, ty, 7.0)), ((-6.6, ty, -4.6), (-6.6, ty, 7.0)), ((6.6, ty, -4.6), (6.6, ty, 7.0))):
        truss(S, a, b, .3, tint='#55555c')
    for x in (-6.6, 6.6):
        for z in (-4.6, 7.0):
            S.box('steel', x, ty, z, .03, H - ty, .03, top=False, tint='#55555c')
    k = 0
    for z in (-4.6, 7.0):
        for x in (-5, -2.5, 0, 2.5, 5):
            S.prop('movinghead', x, z, 180 if z > 0 else 0, ty - .14)
            S.effect('beam', x, ty - .45, z, .07, .85, 5.2, rx=.28 if z > 0 else -.28, c=[VIO, MAG, BLUE][k % 3], c2=[MAG, VIO, VIO][k % 3], v=1, t=k * 1.3)
            S.effect('glow', x, ty - .45, z, .8, c=[VIO, MAG, BLUE][k % 3])
            S.spot(x, ty - .5, z, x * .5, 0, 1.2, 260, [VIO, MAG, BLUE][k % 3], 38, .5, .06)
            k += 1
    for i in range(6):
        S.effect('laser', -2.5 + i, 5.2, 9.0, .035, 1, 13, ry=180 + (i - 2.5) * 11, rx=1.18, c='#4dffb0' if i % 2 else MAG, v=.22, t=i)
    S.prop('discoball', 0, 1.2, 0, 5.7, s=1.15)
    S.box('steel', 0, 5.7, 1.2, .015, H - 5.7, .015, top=False)
    S.spot(3.5, 6.2, -3, 0, 5.1, 1.2, 60, '#ffffff', 20, .3)
    S.effect('spin', 0, .02, 1.2, 24, 1, 24, c='#ffffff', c2='#d9b8ff')
    S.point(0, 5.9, 1.2, 60, VIO, r=.5)

    # rings of light round the mirror ball
    a = np.linspace(0, 2 * math.pi, 61)[:-1]
    for R_, y, c, v in ((1.9, 5.25, MAG, 5), (3.0, 5.0, VIO, 5), (4.1, 4.75, AMB, 4)):
        neon(S, np.stack([R_ * np.sin(a), np.full(60, y), 1.2 + R_ * np.cos(a)], 1), .024, c, v, .24, .3, closed=True)
        S.tube('black', np.stack([(R_ + .045) * np.sin(a), np.full(60, y + .02), 1.2 + (R_ + .045) * np.cos(a)], 1), .03, 6, closed=True)
        for q in range(4):
            t = q * math.pi / 2 + .5
            S.box('steel', R_ * math.sin(t), y, 1.2 + R_ * math.cos(t), .008, H - y, .008, top=False)
    # framed fields of brass on the high walls, brick washed from below
    for z0, z1 in ((-13.6, -7.4), (-7.0, 7.0)):
        panels(S, 'brass', -X, z0, -X, z1, 4.5 if z0 > -8 else 1.0, 6.2, (1, 0), 3 if z0 > -8 else 2, m=.14, w=.03, d=.03)
        S.quad('deco', (-X + .012, 4.7, z0 + .3), (-X + .012, 4.7, z1 - .3), (-X + .012, 6.0, z1 - .3), (-X + .012, 6.0, z0 + .3), out=(-X - 1, 5, 0)) if z0 > -8 else None
    panels(S, 'brass', X, -13.6, X, -7.4, 1.0, 6.2, (-1, 0), 2, m=.14, w=.03, d=.03)
    S.quad('deco', (X - .012, 4.7, -6.7), (X - .012, 4.7, 4.3), (X - .012, 6.0, 4.3), (X - .012, 6.0, -6.7), out=(X + 1, 5, 0))
    for s in (-1, 1):
        S.area(s * (X - .5), 4.4, -1.2 if s > 0 else 0, .1, 11, 70, AMB, to=(s * .5, 1, 0))
        for x in (3.0, 6.6, 7.6, 10.4, 12.4):
            S.spot(s * x, .2, -Z + .35, s * x, 5, -Z + .02, 70, AMB if x != 6.6 else MAG, 45, .9, .05)
            S.cyl('black', s * x, 0, -Z + .35, .07, .12, 12)
    # ---- VIP deck
    dh = .36
    S.floor('deck', -X, -8.6, -7, 7, dh)
    S.quad('deck', (-8.6, dh, -7), (-8.6, dh, 7), (-7.8, 0, 7), (-7.8, 0, -7), out=(-9, -1, 0))
    glow(S, -7.79, .012, 0, .02, .015, 14, AMB, 3)
    for s in (-1, 1):
        S.patch('black', [[(-X, 0, s * 7), (-8.6, 0, s * 7), (-7.8, 0, s * 7)], [(-X, dh, s * 7), (-8.6, dh, s * 7), (-7.8, .001, s * 7)]], out=(-11, .1, 0))
        rail(S, [(-X + .1, s * 6.95), (-8.7, s * 6.95)], dh, .95, 'brass', 'brass')
        S.solid(-X, -8.55, min(s * 6.88, s * 7.05), max(s * 6.88, s * 7.05))
    col = '#5b1630'
    for i, z in enumerate((-4.7, 0, 4.7)):
        booth(S, -X + .3, z, 4.0, 90, 'velvet', col, seat=.45 + dh, back=1.35 + dh, d=.62, solid=False, wood='brass')
        S.box('black', -X + .6, 0, z, .6, dh + .1, 4.0)
        S.solid(-X, -13.1, z - 2.1, z + 2.1)
        for s in (-1, 1):
            booth(S, -11.9, z + s * 2.12, 2.6, 0 if s < 0 else 180, 'velvet', col, seat=.45 + dh, back=.95 + dh, d=.62, solid=False, wood='brass')
            S.box('black', -11.9, 0, z + s * 1.82, 2.55, dh + .1, .55)
            S.solid(-13.2, -10.6, min(z + s * 1.75, z + s * 2.2), max(z + s * 1.75, z + s * 2.2))
        S.cyl('stone', -12.0, dh + .5, z, .5, .04, 28, bottom=True)
        S.cyl('brass', -12.0, dh, z, .05, .5, 10, top=False)
        S.cyl('brass', -12.0, dh, z, .28, .02, 20)
        S.solid_box(-12, z, .75, .75)
        S.prop('winebottles', -12.1, z + .1, i * 70, dh + .54)
        S.prop('cocktail', -11.6, z, 0, dh + .54)  # the places before the seats stay free: the bartender serves there
        pendant(S, 'pendantring', -12, z, 2.75, 1.1, 80, AMB, ceiling=H, s=.72, spot=False)
        S.box('wood', -X + .05, 1.75, z, .08, 2.6, 3.9)
        for q in range(9):
            S.box('brass', -X + .1, 1.75, z - 1.8 + q * .45, .03, 2.6, .02)
        S.prop('sconce2', -X + .1, z - 2.35, 90, 2.6, s=1.3)
        S.point(-X + .4, 2.7, z - 2.35, 14, AMB)
    S.seat_tops.update({s['id']: .46 for s in S.layout['seats'] if s['id'].startswith('vip')})
    rope(S, [(-8.2, -6.6), (-8.2, -4.9)], .95), rope(S, [(-8.2, 4.9), (-8.2, 6.6)], .95)

    # ---- bar along the east wall
    S.box('wood', 10.35, 0, -1.2, .7, 1.08, 11.2)
    for q in range(9):
        S.box('brass', 9.965, .12, -6.75 + q * 11.1 / 8, .04, .9, .05)
    S.box('brass', 9.965, .24, -1.2, .04, .05, 11.15, bottom=True)
    # the front: art deco fans in brass between dark posts, lit from the edge of the top
    S.quad('deco', (9.978, .3, -6.75), (9.978, .3, 4.35), (9.978, .98, 4.35), (9.978, .98, -6.75), out=(11, .6, 0))
    S.box('stone', 10.3, 1.08, -1.2, .95, .06, 11.5, bottom=True, bevel=.02)
    glow(S, 9.9, 1.03, -1.2, .015, .03, 11.2, AMB, 5)
    S.area(9.85, 1.0, -1.2, .1, 11, 60, AMB)
    S.box('brass', 9.75, .22, -1.2, .04, .04, 11.2, bottom=True)
    S.solid(9.9, X, -7.0, 4.6)
    S.occluder(10.35, -1.2, .8, 11.2, 0, 1.12)
    S.seats('bar', 'stoolc', 0, top=.62, s=1.0)
    S.box('stone', X - .3, 0, -1.2, .6, .95, 11.2)
    S.box('black', X - .05, .95, -1.2, .1, 3.0, 11.4)
    # honey-coloured stone behind the bottles, lit from every shelf
    S.quad('onyx', (X - .112, .95, -6.7), (X - .112, .95, 4.3), (X - .112, 3.9, 4.3), (X - .112, 3.9, -6.7), out=(X + 1, 2, 0))
    for y in (.97, 1.32, 1.97, 2.62, 3.27):
        glow(S, X - .135, y, -1.2, .02, .02, 10.9, AMB, 4, shine=.2)
        S.area(X - .18, y + .03, -1.2, .05, 10.8, 60, AMB, to=(.6, 1, 0))
    S.area(X - .6, 2.4, -1.2, 1.6, 10.5, 90, AMB, to=(-1, 0, 0))
    r = np.random.default_rng(4)
    for y in (1.3, 1.95, 2.6, 3.25):
        S.quad('glass', (X - .1, y, -6.7), (X - .1, y, 4.3), (X - .42, y, 4.3), (X - .42, y, -6.7), alpha=.25, out=(X, y - 1, 0))
        S.box('brass', X - .42, y - .015, -1.2, .02, .03, 11.0, bottom=True)
    for z in np.linspace(-6.7, 4.3, 6):
        S.box('brass', X - .26, .95, z, .34, 2.75, .04)
    for j, y in enumerate((1.3, 1.95, 2.6)):
        for z in np.arange(-6.4, 4.2, .37):
            if min(abs(z - q) for q in np.linspace(-6.7, 4.3, 6)) > .2:
                S.prop('bottleset' if r.random() < .7 else 'winebottles', X - .27, z, -90 + r.uniform(-25, 25), y)
    for z in (-6.1, -4.1, -2.1, -.1, 1.9, 3.7):
        pendant(S, 'pendantglobe', 10.2, z, 2.35, .95, 16, AMB, ceiling=H, s=.6, spot=False)
    for z in (-5.15, -1.42, 1.08, 3.75):  # between the places of the stools
        S.prop('cocktail', 10.2, z, 0, 1.14)
    S.prop('register', 10.45, -3.92, 90, 1.14)
    # where the drinks are mixed: ice, glasses and bottles within reach
    for z in (-5.4, -2.2, 1.0, 3.2):
        S.prop('goblets', X - .3, z, -90, .95)
    S.prop('brasspot', X - .32, -.7, 0, .95), S.prop('cuttingboard', X - .3, -1.35, 90, .95)
    S.prop('winebottles', X - .32, -3.6, 20, .95), S.prop('bottleset', X - .32, 2.1, -80, .95)
    for i, (x, z) in enumerate(CLUB['tables']):
        hightable(S, x, z, i)

    # ---- entrance and lounge
    reveal(S, 'black', -1.6, -Z, 1.6, -Z, 0, 2.9, (0, -1), .3)
    for s in (-1, 1):
        S.box('wood', s * .8, 0, -Z - .22, 1.58, 2.9, .06)
        S.tube('brass', [(s * .12, .8, -Z - .12), (s * .12, 2.1, -Z - .12)], .025, 8)
        S.box('brass', s * 1.68, 0, -Z + .04, .16, 3.0, .08)
        S.prop('sconce2', s * 2.3, -Z + .02, 0, 2.2, s=1.3)
        S.point(s * 2.3, 2.3, -Z + .35, 14, AMB)
    S.box('brass', 0, 2.94, -Z + .04, 3.52, .16, .08, bottom=True)
    S.box('velvet', 0, 0, -11.6, 2.2, .012, 4.6, tint='#5b1630')
    rope(S, [(-1.5, -13.2), (-1.5, -11.6), (-1.5, -10)], .95, solid=True), rope(S, [(1.5, -13.2), (1.5, -11.6), (1.5, -10)], .95, solid=True)
    # the house's cat over the doors, the wings to be photographed in, a mirror for the last look
    neoncat(S, lambda p, q: (-p * 1.15, 4.15 + q * 1.15, -Z + .06), MAG, AMB, '#ffd9ec', 1.7)
    S.area(0, 4.15, -Z + .4, 1.2, 1.0, 30, MAG, to=(0, -.3, 1))
    wx = CLUB['wings']
    wings(S, wx, 1.2, -Z + .05)
    S.cyl('stone', wx, 0, -Z + .85, .62, .03, 36)
    a = np.linspace(0, 2 * math.pi, 41)[:-1]
    neon(S, np.stack([wx + .64 * np.sin(a), np.full(40, .02), -Z + .85 + .64 * np.cos(a)], 1), .012, VIO, 4, .16, closed=True)
    S.prop('console2', 4.75, -Z + .27, 0, solid=True)
    S.prop('goldmirror', 4.75, -Z + .05, 0, 1.25)
    for q in (-.55, .55):
        S.prop('candleholders', 4.75 + q, -Z + .27, 30, console_top(), s=.4)
    # the desk at the end of the carpet: who is on the door stands behind it
    dx, dz = CLUB['desk']
    S.box('wood', dx, 0, dz, .56, 1.02, .38, bevel=.012)
    S.box('stone', dx, 1.02, dz, .62, .035, .44, bottom=True, bevel=.01)
    glow(S, dx, .98, dz - .196, .5, .018, .012, AMB, 4)
    S.quad('deco', (dx - .22, .12, dz - .195), (dx + .22, .12, dz - .195), (dx + .22, .9, dz - .195), (dx - .22, .9, dz - .195), out=(dx, .5, dz + 1))
    S.lathe('brass', dx + .2, 1.055, dz, [(.05, 0), (.05, .012), (.008, .02), (.008, .2), (.06, .2), (.045, .27)], 14)
    S.aura((dx + .2, 1.24, dz), (dx + .2, 1.245, dz), .2, AMB, .4)
    S.point(dx + .2, 1.2, dz - .05, 5, AMB, r=.03)
    S.solid_box(dx, dz, .56, .38)
    for s in (-1, 1):
        cx = s * 8.9
        rug(S, cx, -11, 4.4, 4.2, '#2b1f3a', '#8a6a44', inner='#33254a')
        S.prop('sofachester', cx, -12.65, 0)
        S.prop('sofachester', cx, -9.35, 180)
        S.solid_box(cx, -12.95, 2.2, .5), S.solid_box(cx, -9.05, 2.2, .5)
        S.cyl('stone', cx, .38, -11, .45, .04, 26, bottom=True)
        S.cyl('brass', cx, 0, -11, .06, .38, 10, top=False)
        S.solid_box(cx, -11, .7, .7)
        S.prop('cocktail', cx + .15, -11.1, 0, .42), S.prop('candleholders', cx - .1, -10.9, 40, .42, s=.4)
        S.prop('floorlamp1', s * 11.0, -13.2, 0)
        S.point(s * 11.0, 1.75, -13.2, 24, AMB, r=.15)
        S.solid_box(s * 11.0, -13.2, .4, .4)
        S.prop('pachira', s * 12.8, -13.0, s * 60, s=1.35)
        S.solid_box(s * 12.8, -13.0, .6, .6)
        pendant(S, 'lanternchand', cx, -11, 2.7, 1.3, 110, AMB, ceiling=H, s=.8, spot=False)
        painting(S, 'nocturne' if s < 0 else 'canvas1', cx, 2.7, -Z + .02, 1.5, 0, 'brass')
        S.spot(cx, 5.2, -11.8, cx, 2.6, -Z, 60, AMB, 45, .8)
    S.cushion('l', .44), S.cushion('r', .44)
    # acoustic ribs with a soft violet wash on the free walls
    for i in range(11):
        z = 8.0 + i * .5
        if z < 13.6:
            S.box('wood', -X + .1, .2, z, .2, 5.6, .16)
    for i in range(15):
        z = 5.6 + i * .5
        if z < 13.6:
            S.box('wood', X - .1, .2, z, .2, 5.6, .16)
    for s, z in ((-1, 10.8), (1, 9.6)):
        S.area(s * (X - .5), .25, z, .1, 5, 60, VIO, to=(0, 1, 0))
        S.prop('stoola', s * 12.3, z, 0)
        S.cyl('stone', s * 12.9, 1.02, z + .8, .34, .03, 22, bottom=True)
        S.cyl('brass', s * 12.9, 0, z + .8, .04, 1.02, 8, top=False)
        S.cyl('brass', s * 12.9, 0, z + .8, .22, .02, 18)
        S.solid_box(s * 12.7, z + .4, 1.1, 1.3)
    for x in (-5.5, 0, 5.5):
        downlight(S, x, -7.6, H, 520, '#ffc99a')
    downlight(S, 0, -11.8, H, 420, '#ffc99a')
    for z in (-9.5, -6, 6):
        S.area(0, H - .1, z, 20, .06, 60, VIO)
        glow(S, 0, H - .03, z, 20, .025, .025, VIO, 3)
    return S
