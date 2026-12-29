"""Cafe: a warm coffee and games house on a canal. Four square okey tables under brass lamps, small tables for two at the windows, a walnut bar in front of green glazed tiles,
a brick wall with a corner to talk in, a bench under the shop window and a corner to read in. Three lights: by day (here), at sunset (cafe_sunset.py) and in the
evening (cafe_evening.py); the furniture is the same in all of them."""
from common import *

OKEY = ((-2.3, -1.75), (1.35, -1.95), (-1.75, 1.45), (2.15, 1.3))
TAVLA = ((-5.35, 0), (-5.35, -3.9), (-5.35, 3.9))


# what the hour changes: the far view, the sun, how strongly the lamps count beside it, the brightness of the whole
HOURS = {
    'day': dict(sky=dict(name='canal', turn=.56, strength=1.0, gain=1.5, max=40, light=(1.0, .95, .88)), sun=dict(dir=(-.80, .47, -.30), w=11, c=(1.0, .84, .62), angle=.8), lamps=.7, key=1.0, fill=13, wb=.62, tables=1),
    'sunset': dict(sky=dict(name='harbour', picture='canal-sunset', band=[.16, .62], turn=.56, strength=.6, gain=1.1, max=30, light=(1.0, .82, .72)), sun=dict(dir=(-.93, .235, -.28), w=9, c=(1.0, .55, .26), angle=1.4), lamps=1.0, key=.8, fill=7, wb=.42, tables=1.3),
    'evening': dict(sky=dict(name='harbour', picture='canal-night', band=[.16, .62], turn=.56, strength=.04, gain=1.0, max=8, light=(.55, .65, 1.0)), sun=None, lamps=1.0, key=.45, fill=1.6, wb=.42, tables=2.6),
}


def bulbs(S, pts, gap, watts, color='#ffcf8a', sag=.16):
    """A cable with small bulbs from point to point under the ceiling."""
    for a, b in zip(pts, pts[1:]):
        a, b = np.array(a, float), np.array(b, float)
        L = np.linalg.norm(b - a)
        t = np.linspace(0, 1, 9)
        line = a + (b - a) * t[:, None] - np.outer(sag * 4 * t * (1 - t), [0, 1, 0])
        S.tube('black', line, .007, 4, lm=False, tint='#241a14')
        n = max(2, round(L / gap))
        for i in range(n):
            s = (i + .5) / n
            p = a + (b - a) * s - np.array([0, sag * 4 * s * (1 - s) + .05, 0])
            S.effect('string', *p, .17, .17, c=color, t=(i * 1.7) % 6)
            if i % 3 == 1:
                S.point(*p, watts, color, r=.03)


BISTRO = .752 * .82  # the top of the small round tables


def candle(S, x, y, z, i):
    """A low glass with a burning candle."""
    S.lathe('cream', x, y, z, [(.001, .004), (.03, .004), (.03, .035), (.001, .037)], 12)
    S.lathe('glass', x, y, z, [(.034, 0), (.038, .07)], 14, alpha=.16)
    S.effect('flame', x, y + .034, z, .028, .05, t=i * 1.37)
    S.aura((x, y + .06, z), (x, y + .065, z), .2, '#ffb15c', .3)
    S.point(x, y + .12, z, 1.6, '#ffb060', r=.02)


def cat(S, x, y, z, s):
    """The outline of a cat's head bent from one warm tube, with eyes, nose and whiskers, on a wall that looks along -x."""
    P = lambda a, b: (x, y + b * s, z - a * s)
    face = [(-.42, .30), (-.40, .56), (-.36, .60), (-.18, .42), (0, .45), (.18, .42), (.36, .60), (.40, .56), (.42, .30), (.47, .08), (.42, -.16), (.26, -.33), (0, -.39), (-.26, -.33), (-.42, -.16), (-.47, .08)]
    q = np.array(face + face[:3])
    line = []
    for i in range(len(face)):  # a smooth line through the points, sharp at the ears
        a, b, c, d = (np.array(face[(i + k - 1) % len(face)]) for k in range(4))
        for t in np.linspace(0, 1, 5)[:-1]:
            line.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    neon(S, [P(*p) for p in line], .011, '#ffb45e', 5, .22, closed=True)
    for e in (-1, 1):
        neon(S, [P(e * .19 + .07 * math.cos(t), .1 + .06 * math.sin(t)) for t in np.linspace(math.pi, 0, 7)], .009, '#c8f05a', 5, .1)
        for b in (-.06, -.13):
            neon(S, [P(e * .27, b), P(e * .62, b * 1.5 + .05)], .006, '#ffb45e', 4, .08)
    neon(S, [P(-.12, -.13), P(-.06, -.18), P(0, -.12), P(.06, -.18), P(.12, -.13)], .008, '#ff8f7a', 5, .1)


def build(layouts, hour='day'):
    S = Scene('cafe', layouts)
    now = HOURS[hour]
    lamp = now['lamps']
    H, X, Z = 3.6, 6.5, 6.5
    S.room = [-X, X, 0, H, -Z, Z]
    S.fine, S.size, S.key, S.wb = True, 2048, now['key'], now['wb']
    S.samples, S.corner_samples = 64, 96  # three lights of one room; the denoiser does the rest, more is not seen
    metals(S)
    S.mat('floor', 'herringbone', 2.4, gloss=.5, rough=.36, tint='#c9a27c')
    S.mat('tile', 'zellige', .8, gloss=.95, rough=.1, tint='#2f7a5e')
    S.mat('brick', 'brick', 1.7, tint='#e9cdb8')
    S.mat('wall', 'plaster', 2.5, tint='#ead9bd')
    S.mat('ceil', 'plaster', 3.0, tint='#f2e7d3', density=.7)
    S.mat('walnut', 'walnutfine', 1.3, gloss=.5, rough=.3, tint='#a5826a')
    S.mat('dark', 'walnutfine', 1.3, gloss=.5, rough=.32, tint='#735341')
    S.mat('marble', 'marbleblack', 1.5, gloss=1, rough=.07)
    S.mat('cream', tint='#efe3cc', gloss=.3, rough=.4)
    S.mat('mirror', tint='#2a2c2c', gloss=1, rough=.03, metal=1, density=.3)
    S.mat('velvet', 'velvet', .6, tint='#5e8a6c')
    # the cable of a lamp: gone where it would stand between the camera and the player
    S.mat('cable', tint='#17120f', hangs=True, density=.4)
    S.sky, S.sun = dict(now['sky']), now['sun'] and dict(now['sun'])

    # floor with a dark border, ceiling with crossing beams
    b = .42
    S.floor('floor', -X + b, X - b, -Z + b, 5.95)
    for r in ((-X, X, -Z, -Z + b), (-X, -X + b, -Z + b, 5.95), (X - b, X, -Z + b, 5.95), (-X, X, 5.95, Z)):
        S.floor('dark', *r)
    S.floor('ceil', -X, X, -Z, Z, H, up=False)
    beams(S, 'dark', [-3.6, 0, 3.6], -Z, Z, H, .2, .24)
    beams(S, 'dark', [-4.3, 0, 4.3], -X, X, H, .14, .14, along='x')

    # west: three black steel windows on the canal
    wins = [(-5.2, -2.6), (-1.3, 1.3), (2.6, 5.2)]
    S.wall('wall', -X, -Z, -X, Z, 0, H, (0, 0), holes=[(a + Z, c + Z, .8, 3.05) for a, c in wins])
    for a, c in wins:
        reveal(S, 'wall', -X, a, -X, c, .8, 3.05, (-1, 0))
        window(S, -X - .16, a, -X - .16, c, .8, 3.05, (1, 0), nx=4, ny=3, t=.035, sill='walnut')
        wainscot(S, 'walnut', -X, a, -X, c, .74, (1, 0), 4, 'dark', cap=False)
    for a, c in ((-Z, -5.28), (-2.52, -1.38), (1.38, 2.52), (5.28, Z)):
        wainscot(S, 'walnut', -X, a, -X, c, 1.12, (1, 0), None, 'dark')
    # south: the glazed door between two shop windows
    fr = [(-4.9, -1.9, .8, 3.05), (-1.0, 1.0, .02, 3.05), (1.9, 4.9, .8, 3.05)]
    S.wall('wall', -X, -Z, X, -Z, 0, H, (0, 0), holes=[(a + X, c + X, y0, y1) for a, c, y0, y1 in fr])
    for a, c, y0, y1 in fr:
        reveal(S, 'wall', a, -Z, c, -Z, y0, y1, (0, -1))
        door = y0 < .1
        window(S, a, -Z - .16, c, -Z - .16, y0, 2.4 if door else y1, (0, 1), nx=2 if door else 4, ny=2 if door else 3, t=.06 if door else .035, sill=None if door else 'walnut')
        if door:
            window(S, a, -Z - .16, c, -Z - .16, 2.4, y1, (0, 1), nx=4, ny=1, t=.035)
            S.box('dark', 0, .06, -Z - .16, 1.86, .34, .09, bottom=True)
            for x in (-.1, .1):
                S.tube('brass', [(x, .9, -Z - .06), (x, 1.5, -Z - .06)], .016, 8)
        else:
            wainscot(S, 'walnut', a, -Z, c, -Z, .74, (0, 1), 5, 'dark', cap=False)
    for a, c in ((-X, -4.98), (-1.82, -1.06), (1.06, 1.82), (4.98, X)):
        wainscot(S, 'walnut', a, -Z, c, -Z, 1.12, (0, 1), None, 'dark')
    # east: brick, a low skirting
    S.wall('brick', X, -Z, X, Z, 0, H, (0, 0))
    trim(S, 'dark', [(X, Z), (X, -Z)], 0, .15, -.03)
    # north: glazed tiles behind the bar, framed in walnut
    S.wall('wall', -X, Z, X, Z, 0, H, (0, 0), holes=[(X - 4.3, X + 4.3, .9, 2.95)])
    S.quad('tile', (-4.3, .9, Z - .012), (4.3, .9, Z - .012), (4.3, 2.95, Z - .012), (-4.3, 2.95, Z - .012), out=(0, 1.8, 8))
    S.box('dark', 0, 2.95, Z - .05, 8.8, .12, .12, bevel=.02, bottom=True)
    for x in (-4.35, 4.35):
        S.box('dark', x, 0, Z - .05, .12, 2.95, .1, top=False, turn=True)
    for a, c in ((-X, -4.41), (4.41, X)):
        wainscot(S, 'walnut', a, Z, c, Z, 1.12, (0, -1), None, 'dark')
    crown(S, 'cream', [(-X, -Z), (X, -Z), (X, Z), (-X, Z)], H, .12)

    # the bar: fluted walnut, black marble, brass rail and foot
    bx, z0 = 3.0, 4.35
    n = 193
    xs = np.linspace(-bx, bx, n)
    q = z0 - .026 * np.abs(np.sin(np.arange(n) * math.pi / 4)) ** .7
    S.patch('walnut', [[(x, .14, e) for x, e in zip(xs, q)], [(x, 1.0, e) for x, e in zip(xs, q)]], out=(0, .5, 6), smooth=True, turn=True)
    S.box('walnut', 0, .14, z0 + .35, 2 * bx, .9, .7, top=False, sides='ewn', turn=True)
    S.box('black', 0, 0, z0 + .38, 2 * bx - .06, .14, .64, top=False)
    S.box('brass', 0, .14, z0 - .02, 2 * bx + .02, .035, .03, bevel=.008, bottom=True)
    S.box('dark', 0, .99, z0 - .012, 2 * bx + .04, .06, .06, bevel=.01, bottom=True)
    S.box('marble', 0, 1.05, z0 + .27, 2 * bx + .24, .045, 1.02, bevel=.012, bottom=True)
    S.tube('brass', [(-bx + .02, .21, z0 - .2), (bx - .02, .21, z0 - .2)], .023, 12)
    for x in (-bx + .1, -1.5, 0, 1.5, bx - .1):
        S.tube('brass', [(x, .21, z0 - .2), (x, .21, z0)], .012, 8)
        S.lathe('brass', x, .185, z0 - .2, [(.001, 0), (.032, .006), (.032, .044), (.001, .05)], 12)
    strip(S, -bx + .1, z0 - .05, bx - .1, z0 - .05, 1.03, 12, '#ffc27a', v=2.4)
    S.solid(-bx - .1, bx + .1, z0 - .1, z0 + .8)
    S.occluder(0, z0 + .3, 2 * bx + .2, .95, 0, 1.0)
    # back bar: panelled cupboards, two lit shelves full of glass and china
    S.box('walnut', 0, .1, 6.22, 8.4, .78, .5, top=False, sides='ewn')
    wainscot(S, 'walnut', -4.2, 5.97, 4.2, 5.97, .78, (0, -1), 10, 'dark', foot=.1, y0=.1, off=.0, d=.02, cap=False)
    S.box('black', 0, 0, 6.25, 8.3, .1, .42, top=False)
    S.box('marble', 0, .88, 6.2, 8.5, .04, .58, bevel=.01, bottom=True)
    for i in range(10):
        x = -4.2 + 8.4 * (i + .5) / 10
        S.box('brass', x + (.26 if i % 2 == 0 else -.26), .56, 5.925, .014, .13, .02, bevel=.004, bottom=True)
    for y in (1.52, 2.13):
        S.box('dark', 0, y, 6.33, 8.1, .042, .28, bevel=.008, bottom=True)
        strip(S, -4.0, 6.4, 4.0, 6.4, y - .012, 17, '#ffbf74', v=3.4)
        for x in (-3.9, -1.95, 0, 1.95, 3.9):
            S.box('brass', x, y - .2, 6.44, .022, .2, .06, bottom=True)
    r = np.random.default_rng(6)
    wid = {'bottleset': .33, 'winebottles': .68, 'plantsmall': .25, 'enamelpot': .34, 'vase2': .26, 'books': .58, 'teaset': .5, 'brassvase': .2, 'brassvaseb': .22, 'goblets': .36, 'bookset': .62}
    for y in (1.562, 2.172):
        x, last = -3.95, ''
        while x < 3.95:
            m = r.choice(['bottlesb', 'bottlesc', 'bottleset', 'cup', 'takeaway', 'vase2', 'plantsmall', 'winebottles', 'enamelpot', 'brassvase', 'brassvaseb', 'goblets', 'teaset'], p=[.14, .13, .14, .13, .05, .05, .07, .07, .05, .05, .04, .05, .03])
            w = wid.get(m, .16)
            if m == last or x + w > 4.0:
                x += .06
                last = ''
                continue
            for j in range(3 if m == 'cup' else 1):
                S.prop(m, x + w / 2, 6.34, 180 + (r.uniform(-20, 20) if m not in ('winebottles', 'bookset') else 0), y, s=.95)
                x += w * (.75 if m == 'cup' else 1)
            x += r.uniform(.03, .09)
            last = m
    # the machine looks at the one who works at it, its lit back at the room
    S.prop('espresso', -1.75, z0 + .36, 0, 1.095)
    S.prop('grinder', -.95, z0 + .38, 0, 1.095)
    S.prop('grinder', -2.58, z0 + .38, 8, 1.095)
    S.effect('steam', -1.98, 1.2, z0 + .62, .16, .42, c='#f4ece2', v=.5, t=1.1)
    vitrine(S, 1.2, z0 + .3, 1.095, 1.5, 180, body='dark')
    S.prop('register', 2.45, z0 + .4, 0, 1.095, s=.8)
    for x, m, ry, s in ((-3.3, 'pans', 180, 1), (-2.1, 'microwave', 180, 1), (-.6, 'teaset', 190, 1), (.5, 'enamelpot', 170, 1), (1.6, 'cuttingboard', 100, 1), (2.6, 'teaset', 170, 1), (3.6, 'plantbush', 0, .7)):
        S.prop(m, x, 6.2, ry, .92, s=s)
    # tea ready to be carried out
    S.lathe('brass', .05, 1.095, z0 + .12, [(.001, 0), (.18, 0), (.19, .018), (.185, .02), (.175, .006), (.001, .005)], 28)
    for a in range(5):
        t = a * 72
        S.prop('teaglass', .05 + .105 * math.sin(math.radians(t)), z0 + .12 + .105 * math.cos(math.radians(t)), t, 1.101)
    S.prop('cup', -.35, z0 + .1, 30, 1.095)
    S.effect('steam', .05, 1.17, z0 + .12, .2, .3, c='#f4ece2', v=.4, t=2.3)
    S.prop('flowervase', -2.86, z0 + .16, 40, 1.095, s=.62)
    S.prop('croissant', .42, z0 + .13, 70, 1.108)
    S.prop('croissant', .5, z0 + .05, 20, 1.108)
    S.box('white', .46, 1.095, z0 + .09, .24, .012, .2, 0, bevel=.005)
    for a, b in ((0, 0), (.1, .02), (.05, .1)):
        S.prop('takeaway', 2.02 + a, z0 + .02 + b, a * 900, 1.095, s=.92)
    S.prop('teaglass', 2.75, z0 + .08, 70, 1.095)
    S.seats('stool', 'stoolb', .02, top=.74, s=1.12)

    # the okey tables: square, one chair on each side
    for i, (x, z) in enumerate(OKEY):
        S.prop('okeytable', x, z, i * 90, solid=True)
        # the tea on its corner (game_tables.py) steams
        a = math.radians(i * 90)
        S.effect('steam', x + .385 * (math.cos(a) - math.sin(a)), .82, z - .385 * (math.sin(a) + math.cos(a)), .1, .24, c='#f4ece2', v=.35, t=i * 1.3)
        pendant(S, 'brassdome', x, z, 1.72, .3, 46 * lamp * now['tables'], '#ffcf96', ceiling=H, bulb=.05, r=.05, cable='cable', hangs=True)
        S.aura((x, 1.77, z), (x, 1.78, z), .3, '#ffc27a', .3)
    # two old rugs tie the tables together
    S.prop('ruga', 1.35, -1.95, 90, .004, s=.98)
    S.prop('ruga', -1.75, 1.45, 0, .004, s=.98)
    turn = np.random.default_rng(12)
    for s in S.layout['seats']:
        if s['id'].startswith(('okey', 'a-', 'b-', 'c-')):
            a = s['rot']
            S.prop('cafechair', s['x'] - math.sin(a) * .03, s['z'] - math.cos(a) * .03, math.degrees(a) + turn.uniform(-7, 7), s=1.07)
            S.seat_tops[s['id']] = .455
    # small tables for two at the windows
    for i, (x, z) in enumerate(TAVLA):
        S.prop('tavlatable', x, z, 0, solid=True)
        S.prop('backgammon', x, z, 0, .721, s=.86)
        S.prop('teaglass', x + .28, z - .28, 40, .721)
        S.prop('teaglass', x - .28, z + .28, 220, .721)
        S.effect('steam', x + .28, .8, z - .28, .1, .24, c='#f4ece2', v=.35, t=i * 1.9)
        pendant(S, 'brassdome', x, z, 1.85, .3, 26 * lamp * now['tables'], '#ffcf96', ceiling=H, bulb=.05, s=.85, r=.05, cable='cable', hangs=True)
        S.aura((x, 1.89, z), (x, 1.9, z), .26, '#ffc27a', .28)
    # the corner to talk in, in front of the brick
    S.prop('ruga', 4.75, -3.35, 90, .004, s=1.2)
    S.prop('sofatan', 5.95, -3.35, -90, s=1.08)
    S.prop('pillows', 5.86, -4.1, -78, .43, s=.62)
    S.solid(5.75, X, -4.5, -2.2)
    S.cushion('sofa', .44)
    for s in S.layout['seats']:
        if s['id'].startswith('arm'):
            a = s['rot']
            S.prop('midlounge', s['x'] - math.sin(a) * .06, s['z'] - math.cos(a) * .06, math.degrees(a))
            S.seat_tops[s['id']] = .4
    S.prop('roundcoffee', 4.55, -3.35, 0, s=.78, solid=True)
    S.prop('bookset', 4.4, -3.5, 30, .352, s=.42)
    S.prop('teaset', 4.68, -3.15, 100, .352, s=.8)
    S.effect('steam', 4.6, .43, -3.2, .12, .26, c='#f4ece2', v=.35, t=.6)
    S.prop('floorlamp3', 6.05, -5.1, 0)
    S.point(6.0, 1.5, -5.1, 14 * lamp, '#ffbf80')
    S.aura((6.05, 1.5, -5.1), (6.05, 1.52, -5.1), .5, '#ffbf80', .22)
    S.prop('sidetable', 6.1, -1.75, -90, solid=True)
    S.prop('brassvase', 6.1, -1.75, 0, S_top(S, 'sidetable'))
    # brick wall: books and paintings under small brass lights
    for z in (.35, 1.5):
        S.prop('bookcase1', X - .2, z, -90, solid=True)
    S.prop('clocktall', X - .28, 2.75, -90, solid=True)
    for nme, y, z, h in (('rainyday', 1.95, -4.35, .62), ('lilies', 2.05, -3.3, .82), ('road', 1.95, -2.25, .62)):
        painting(S, nme, X - .01, y, z, h, -90, 'brass', border=.05)
        S.tube('brass', [(X, y + h / 2 + .17, z), (X - .16, y + h / 2 + .2, z)], .01, 6)
        S.tube('brass', [(X - .16, y + h / 2 + .19, z - .16), (X - .16, y + h / 2 + .19, z + .16)], .018, 8)
        S.spot(X - .3, y + h / 2 + .22, z, X, y - .1, z, 9, '#ffd6a0', 100, .8, .04)
        S.aura((X - .16, y + h / 2 + .17, z - .14), (X - .16, y + h / 2 + .17, z + .14), .16, '#ffc98a', .3)
    # north-east: two chairs to read in, a round table, a cat of light on the bricks
    S.prop('table_round2', 5.62, 4.45, 20, s=.8, solid=True)
    S.prop('bookset', 5.7, 4.6, 60, .594, s=.36)
    S.prop('cup', 5.5, 4.28, 10, .594)
    S.effect('steam', 5.5, .66, 4.28, .1, .22, c='#f4ece2', v=.35, t=3.1)
    for s in S.layout['seats']:
        if s['id'].startswith('nook'):
            S.prop('tubchair', s['x'], s['z'], math.degrees(s['rot']), solid=False)
            S.seat_tops[s['id']] = .45
    S.prop('ruga', 5.4, 4.45, 0, .004, s=.72)
    cat(S, X - .035, 2.12, 4.45, .56)
    S.point(X - .4, 2.1, 4.45, 7, '#ffb070', r=.2)
    S.prop('floorlamp3', 6.1, 6.05, 0)
    S.point(6.05, 1.5, 6.0, 11 * lamp, '#ffbf80')
    S.aura((6.1, 1.5, 6.05), (6.1, 1.52, 6.05), .5, '#ffbf80', .22)
    # the menu in chalk beside the bar, and on the other side a clock that tells the real time
    painting(S, 'menuchalk', -5.45, 2.02, Z - .01, 1.45, 180, 'dark', border=.06)
    S.spot(-5.45, 2.98, Z - .55, -5.45, 1.9, Z, 10 * lamp, '#ffd6a0', 100, .8, .04)
    S.tube('brass', [(-5.45, 2.98, Z), (-5.45, 3.0, Z - .5)], .01, 6)
    S.tube('brass', [(-5.75, 2.99, Z - .5), (-5.15, 2.99, Z - .5)], .018, 8)
    S.lathe('dark', 0, 0, 0, [(.001, 0), (.27, 0), (.29, .02), (.285, .045), (.25, .05), (.245, .03), (.001, .03)], 40, at=(5.45, 2.15, Z), look=180)
    S.effect('clock', 5.45, 2.15, Z - .034, .49, .49, ry=180, c='#f3e8d2', c2='#2a1c14')
    # under the shop window: an upholstered bench, two small round tables, a chair on the other side of each
    booth(S, -3.35, -Z + .06, 2.7, 0, 'velvet', '#7fae8d', seat=.46, d=.56, back=.8, parts=4)
    S.cushion('bench', .46)
    for i, x in enumerate((-3.95, -2.75)):
        S.prop('bistrotable', x, -5.42, 30 * i, s=.82)
        S.solid_box(x, -5.42, .56, .56)  # round: a square as wide as the top would close the way out of the corner
        S.prop('flowervase', x + .2, -5.55, 80 * i, BISTRO, s=.3)
    S.seats('bistro', 'bistrochair', .02, top=.46)
    S.prop('laptop', -3.97, -5.25, 184, BISTRO, s=.92)
    S.prop('cup', -4.2, -5.5, 0, BISTRO)
    S.effect('steam', -4.2, BISTRO + .07, -5.5, .1, .22, c='#f4ece2', v=.35, t=4.4)
    S.prop('cup', -2.95, -5.3, 120, BISTRO)
    S.prop('croissant', -2.72, -5.28, 40, BISTRO + .012)
    S.box('white', -2.72, BISTRO, -5.28, .17, .01, .17, 20, bevel=.004)
    S.prop('notepads', -2.6, -5.62, 15, BISTRO, s=.55)
    S.prop('pillows', -4.45, -6.2, 18, .45, s=.5)
    S.prop('chalkboard', 1.5, -5.75, 160, solid=True)
    # the same drawing on both of its boards, a hair in front of the slate
    for back in (0, 180):
        r = rot(160 + back)
        on = lambda a, h: np.array([1.5, 0, -5.75]) + r @ np.array([a, h, .2336 - (h - .243) * .2127])
        b = [[on(.27, .28), on(-.27, .28)], [on(.27, 1.05), on(-.27, 1.05)]]
        S.patch('art-menuchalk', b, out=np.array([1.5, .6, -5.75]), uv=[[(0, 1), (1, 1)], [(0, 0), (1, 0)]])
    # greenery
    for m, x, z, ry, s in (('monstera', -5.95, -1.95, 20, .95), ('pachira', -5.95, 1.95, 0, .9), ('monstera', -5.85, 5.95, 40, 1.05), ('pachira', -1.45, -6.0, 30, .85), ('monstera', 3.45, -5.95, 0, .85), ('plantbush', 5.9, -5.95, 0, .9)):
        S.prop(m, x, z, ry, s=s)
        S.solid_box(x, z, .5, .5)
    for i, z in enumerate((-4.9, -4.2, -3.1, -1.0, .95, 2.95, 4.6, 5.0)):
        S.prop('plantsmall' if i % 3 else 'brassvase', -X + .06, z, z * 77, .8, s=1.05)
    for i, x in enumerate((-4.4, -3.2, -2.3, 2.4, 3.5, 4.5)):
        S.prop('plantsmall' if i % 2 else 'brassvaseb', x, -Z + .06, x * 50, .8, s=1.05)
    S.prop('ruga', 0, -5.55, 0, .004, s=.8)
    # lamps over the bar
    for x in (-2.0, 0, 2.0):
        pendant(S, 'brassdome', x, z0 + .15, 2.02, .3, 30 * lamp, '#ffcf96', ceiling=H, bulb=.05, r=.05, cable='cable', hangs=True)
        S.aura((x, 2.06, z0 + .15), (x, 2.07, z0 + .15), .28, '#ffc27a', .28)
    # small bulbs on a cable round the room, under the beams
    bulbs(S, [(-6.3, 3.0, -6.3), (-6.3, 3.05, 0), (-6.3, 3.0, 6.3)], .5, 2.4)
    bulbs(S, [(6.38, 3.1, 6.3), (6.38, 3.1, 0), (6.38, 3.1, -6.3)], .55, 2.4)
    bulbs(S, [(-6.3, 3.12, -6.3), (0, 3.2, -6.36), (6.38, 3.12, -6.3)], .55, 2.0, sag=.1)
    # a soft warm fill from the beams, so that ceiling and corners do not sink
    for x, z in ((-2.6, -3.4), (2.6, -3.4), (-2.6, 2.6), (2.6, 2.6)):
        S.area(x, 2.5, z, 4.2, 4.2, HOURS[hour]['fill'], '#ffd9ae', to=(0, 1, 0))
    if hour != 'evening':
        # the sun stands in the room: a thin sheet of light at every bar of the canal windows, and the dust that dances in it
        d = np.array(now['sun']['dir'])
        for a, c in wins:
            for k in (.22, .5, .78):
                S.shaft((-X, .85, a + (c - a) * k), (-X, 3.0, a + (c - a) * k), -d, 4.6, '#ffe2b4' if hour == 'day' else '#ff9d52', .5 if hour == 'day' else .62)
        S.effect('motes', -3.6, 1.4, 0, 5.2, 2.4, 11, c='#ffe9c8' if hour == 'day' else '#ffb877', v=70)
    else:
        for i, (x, z) in enumerate(TAVLA):
            candle(S, x + .3, .721, z + .3, i)
        for i, x in enumerate((-3.75, -2.55)):
            candle(S, x, BISTRO, -5.62, i + 3)
        candle(S, 4.35, .352, -3.15, 6)
        candle(S, 5.72, .594, 4.28, 7)
        for i, x in enumerate((-1.4, .85, 2.62)):
            candle(S, x, 1.095, z0 + .05, i + 8)
    return S


def S_top(S, model):
    from kit import MODELS
    return MODELS[model]['h'] + .002
