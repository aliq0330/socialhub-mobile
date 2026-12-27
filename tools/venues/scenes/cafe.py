"""Cafe: a warm coffee and games house on a canal. Four square okey tables under brass lamps, small tables for two at the windows, a walnut bar in front of green glazed tiles,
a brick wall with a corner to talk in."""
from common import *

OKEY = ((-2.3, -1.75), (1.35, -1.95), (-1.75, 1.45), (2.15, 1.3))
TAVLA = ((-5.35, 0), (-5.35, -3.9), (-5.35, 3.9))


def build(layouts):
    S = Scene('cafe', layouts)
    H, X, Z = 3.6, 6.5, 6.5
    S.room = [-X, X, 0, H, -Z, Z]
    S.fine, S.size, S.key = True, 2048, 1.0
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
    S.sky = dict(name='canal', turn=.56, strength=1.0, gain=1.5, max=40, light=(1.0, .95, .88))
    S.sun = dict(dir=(-.80, .47, -.30), w=11, c=(1.0, .84, .62), angle=.8)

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
    S.prop('espresso', -1.75, z0 + .42, 180, 1.095)
    S.prop('grinder', -.95, z0 + .45, 180, 1.095)
    S.prop('grinder', -2.58, z0 + .45, 172, 1.095)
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
    S.prop('teaglass', 2.75, z0 + .08, 70, 1.095)
    S.seats('stool', 'stoolb', .02, top=.74, s=1.12)

    # the okey tables: square, one chair on each side
    for i, (x, z) in enumerate(OKEY):
        S.prop('okeytable', x, z, i * 90, solid=True)
        pendant(S, 'brassdome', x, z, 1.72, .3, 46, '#ffcf96', ceiling=H, bulb=.05, r=.05)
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
        pendant(S, 'brassdome', x, z, 1.85, .3, 26, '#ffcf96', ceiling=H, bulb=.05, s=.85, r=.05)
        S.aura((x, 1.89, z), (x, 1.9, z), .26, '#ffc27a', .28)
    # the corner to talk in, in front of the brick
    S.prop('ruga', 4.75, -3.35, 90, .004, s=1.2)
    S.prop('sofachester', 5.88, -3.35, -90)
    S.solid(5.75, X, -4.5, -2.2)
    S.cushion('sofa', .46)
    for s in S.layout['seats']:
        if s['id'].startswith('arm'):
            a = s['rot']
            S.prop('midlounge', s['x'] - math.sin(a) * .06, s['z'] - math.cos(a) * .06, math.degrees(a))
            S.seat_tops[s['id']] = .4
    S.prop('roundcoffee', 4.55, -3.35, 0, s=.78, solid=True)
    S.prop('bookset', 4.4, -3.5, 30, .352, s=.42)
    S.prop('teaset', 4.68, -3.15, 100, .352, s=.8)
    S.prop('floorlamp3', 6.05, -5.1, 0)
    S.point(6.0, 1.5, -5.1, 14, '#ffbf80')
    S.aura((6.05, 1.5, -5.1), (6.05, 1.52, -5.1), .5, '#ffbf80', .22)
    S.prop('sidetable', 6.1, -1.75, -90, solid=True)
    S.prop('brassvase', 6.1, -1.75, 0, S_top(S, 'sidetable'))
    # brick wall: books and paintings under small brass lights
    for z in (.35, 1.5):
        S.prop('bookcase1', X - .2, z, -90, solid=True)
    S.prop('clocktall', X - .28, 2.75, -90, solid=True)
    for nme, y, z, h in (('nocturne', 1.95, -4.35, .62), ('lilies', 2.05, -3.3, .82), ('road', 1.95, -2.25, .62), ('rainyday', 1.95, 4.0, .85)):
        painting(S, nme, X - .01, y, z, h, -90, 'brass', border=.05)
        S.tube('brass', [(X, y + h / 2 + .17, z), (X - .16, y + h / 2 + .2, z)], .01, 6)
        S.tube('brass', [(X - .16, y + h / 2 + .19, z - .16), (X - .16, y + h / 2 + .19, z + .16)], .018, 8)
        S.spot(X - .3, y + h / 2 + .22, z, X, y - .1, z, 9, '#ffd6a0', 100, .8, .04)
        S.aura((X - .16, y + h / 2 + .17, z - .14), (X - .16, y + h / 2 + .17, z + .14), .16, '#ffc98a', .3)
    # south wall: mirror over a console beside the door is no use between windows; coats and a board instead
    S.prop('chalkboard', -1.55, -5.85, 200, solid=True)
    # greenery
    for m, x, z, ry, s in (('monstera', -5.95, -1.95, 20, .95), ('pachira', -5.95, 1.95, 0, .9), ('pachira', 5.95, 5.75, 90, 1.0), ('monstera', 5.9, 4.95, 140, .8), ('monstera', -5.85, 5.95, 40, 1.05), ('pachira', 1.55, -6.0, 30, .85), ('plantbush', 3.4, -6.0, 0, .95)):
        S.prop(m, x, z, ry, s=s)
        S.solid_box(x, z, .5, .5)
    for i, z in enumerate((-4.9, -4.2, -3.1, -1.0, .95, 2.95, 4.6, 5.0)):
        S.prop('plantsmall' if i % 3 else 'vase3', -X + .06, z, z * 77, .8, s=1.05)
    for i, x in enumerate((-4.4, -3.2, -2.3, 2.4, 3.5, 4.5)):
        S.prop('plantsmall' if i % 2 else 'brassvaseb', x, -Z + .06, x * 50, .8, s=1.05)
    S.prop('ruga', 0, -5.55, 0, .004, s=.8)
    # lamps over the bar
    for x in (-2.0, 0, 2.0):
        pendant(S, 'brassdome', x, z0 + .15, 2.02, .3, 30, '#ffcf96', ceiling=H, bulb=.05, r=.05)
        S.aura((x, 2.06, z0 + .15), (x, 2.07, z0 + .15), .28, '#ffc27a', .28)
    # a soft warm fill from the beams, so that ceiling and corners do not sink
    for x, z in ((-1.8, -3.6), (1.8, -3.6), (-1.8, 3.0), (1.8, 3.0), (5, 1.5), (5, -3.4)):
        S.area(x, 2.7, z, 1.6, 1.6, 16, '#ffd9ae', to=(0, 1, 0))
    return S


def S_top(S, model):
    from kit import MODELS
    return MODELS[model]['h'] + .002
