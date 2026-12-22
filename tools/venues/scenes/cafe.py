"""Cafe: a roomy corner coffee house on a canal. Herringbone oak, one brick wall, a green tiled wall behind a marble bar, big black steel windows, warm pendants."""
from common import *


def build(layouts):
    S = Scene('cafe', layouts)
    H = 3.9
    S.room = [-7, 7, 0, H, -7, 7]
    S.size, S.key = 1024, 1.25
    metals(S)
    S.mat('floor', 'herringbone', 2.6, gloss=.55, rough=.28)
    S.mat('tile', 'tilelong', .9, gloss=.7, rough=.12, tint='#6f8f7e')
    S.mat('tilefloor', 'checker', 1.6, gloss=.7, rough=.15)
    S.mat('brick', 'brick', 1.5)
    S.mat('wall', 'plaster', 2.5, tint='#ece2d0')
    S.mat('green', 'plaster', 2.5, tint='#4a5f54')
    S.mat('ceil', tint='#f3ece0', density=.45)
    S.mat('beam', 'midwood', 1.2, density=.6, tint='#c9a27c')
    S.mat('oak', 'oak', 1.4, gloss=.35, rough=.35)
    S.mat('walnut', 'walnut', 1.2, gloss=.45, rough=.3)
    S.mat('marble', 'marblewhite', 1.6, gloss=.9, rough=.08)
    S.mat('velvet', 'fabric', .5, tint='#2f5d53')
    S.mat('zinc', tint='#55585c', gloss=.7, rough=.3, metal=.4)
    S.sky = dict(name='canal', turn=.56, strength=1.1, gain=1.55, max=40, light=(1.0, .97, .93))
    S.sun = dict(dir=(-.72, .62, -.42), w=9, c=(1.0, .93, .82), angle=1.0)

    # floor, ceiling
    S.floor('floor', -7, 7, -7, 6.25)
    S.floor('tilefloor', -7, 7, 6.25, 7)
    S.floor('ceil', -7, 7, -7, 7, H, up=False)
    beams(S, 'beam', [-5.25, -1.75, 1.75, 5.25], -7, 7, H, .2, .26)
    # west: three tall windows; south: the shop front with the door
    wins = [(1.1, 4.1), (5.1, 8.9), (9.9, 12.9)]
    S.wall('wall', -7, -7, -7, 7, 0, H, (0, 0), holes=[(a, b, .62, 3.3) for a, b in wins], density=1)
    for a, b in wins:
        reveal(S, 'wall', -7, -7 + a, -7, -7 + b, .62, 3.3, (-1, 0))
        window(S, -7.16, -7 + a, -7.16, -7 + b, .62, 3.3, (1, 0), nx=4 if b - a > 3.3 else 3, ny=3, sill='walnut')
    fr = [(1.0, 4.9, .5), (5.6, 8.4, .02), (9.1, 13.0, .5)]
    S.wall('wall', -7, -7, 7, -7, 0, H, (0, 0), holes=[(a, b, c, 3.3) for a, b, c in fr])
    for a, b, c in fr:
        reveal(S, 'wall', -7 + a, -7, -7 + b, -7, c, 3.3, (0, -1))
        window(S, -7 + a, -7.16, -7 + b, -7.16, c, 3.3, (0, 1), nx=2 if c < .1 else 4, ny=3, sill='walnut' if c > .1 else None)
    for x in (-.12, .12):
        S.tube('brass', [(x, .85, -7.04), (x, 1.45, -7.04)], .016, 8)
    # east: brick
    S.wall('brick', 7, -7, 7, 7, 0, H, (0, 0))
    # north: wainscot, green wall, tiled back bar
    S.wall('green', -7, 7, 7, 7, 0, H, (0, 0), holes=[(2.4, 11.6, .9, 2.75)])
    S.quad('tile', (-4.6, .9, 6.985), (4.6, .9, 6.985), (4.6, 2.75, 6.985), (-4.6, 2.75, 6.985), out=(0, 1.8, 8))
    for a, b, c, d in ((-4.66, 4.66, 2.75, .05), (-4.66, 4.66, .88, .04)):
        S.box('walnut', 0, c, 6.98, b - a, d, .06, bottom=True)
    for path in ([(-7, -7), (-7, 7)], [(7, 7), (7, -7)], [(-7, 7), (-4.6, 7)], [(4.6, 7), (7, 7)]):
        trim(S, 'walnut', path, 0, .14, -.03)
    crown(S, 'ceil', [(-7, -7), (7, -7), (7, 7), (-7, 7)], H, .14)

    # the bar: fluted oak front, marble top with a waterfall end, brass foot rail
    S.box('oak', 0, .1, 5.55, 8.0, .92, 1.1, top=False, sides='ewn', turn=True)
    xs = np.linspace(-4, 4, 161)
    z = 5.0 - .028 * np.abs(np.sin(np.arange(161) * math.pi / 4)) ** .7
    S.patch('oak', [[(x, .1, q) for x, q in zip(xs, z)], [(x, 1.02, q) for x, q in zip(xs, z)]], out=(0, .5, 6), smooth=True, turn=True)
    S.box('black', 0, 0, 5.6, 7.9, .1, 1.04, top=False)
    S.box('marble', 0, 1.02, 5.5, 8.3, .05, 1.3, bevel=.012, bottom=True)
    for x in (-4.12, 4.12):
        S.box('marble', x, 0, 5.5, .06, 1.02, 1.3)
    S.tube('brass', [(-3.95, .2, 4.86), (3.95, .2, 4.86)], .022, 8)
    for x in (-3.6, -1.8, 0, 1.8, 3.6):
        S.box('brass', x, 0, 4.86, .03, .2, .03)
    strip(S, -4, 4.93, 4, 4.93, .98, 10, '#ffca86', v=1.2)
    S.solid(-4.15, 4.15, 4.86, 6.15)
    S.occluder(0, 5.5, 8.2, 1.2, 0, 1.0)
    # back bar with shelves
    S.box('oak', 0, .08, 6.76, 9.0, .82, .48, turn=True)
    S.box('black', 0, 0, 6.8, 8.9, .08, .4, top=False)
    S.box('marble', 0, .9, 6.74, 9.1, .04, .52, bottom=True)
    for i in range(1, 9):
        S.box('black', -4.5 + i, .1, 6.518, .012, .78, .006)
        S.box('brass', -4.5 + i - .12, .72, 6.512, .015, .1, .02)
        S.box('brass', -4.5 + i + .12, .72, 6.512, .015, .1, .02)
    for y in (1.55, 2.12):
        S.box('walnut', 0, y, 6.84, 8.6, .045, .29, bottom=True)
        strip(S, -4.2, 6.9, 4.2, 6.9, y - .012, 14, '#ffc887', v=2.2)
        for x in (-4, -2, 0, 2, 4):
            S.box('brass', x, y - .2, 6.95, .02, .2, .04)
    S.prop('espresso', -1.6, 5.75, 180, 1.07)
    S.prop('grinder', -.75, 5.8, 180, 1.07)
    S.prop('grinder', -2.45, 5.8, 175, 1.07)
    vitrine(S, 2.55, 5.45, 1.07, 1.7, 180)
    S.prop('register', .75, 5.7, 0, 1.07, s=.8)
    r = np.random.default_rng(3)
    for y in (1.595, 2.165):
        x = -4.1
        while x < 4.1:
            m = r.choice(['bottlesb', 'bottlesc', 'bottleset', 'cup', 'cup', 'takeaway', 'vase2', 'plantsmall', 'winebottles', 'enamelpot', 'bowl', 'books'], p=[.1, .1, .1, .16, .1, .12, .06, .08, .06, .05, .05, .02])
            w = {'bottleset': .32, 'winebottles': .68, 'plantsmall': .24, 'bowl': .34, 'enamelpot': .34, 'vase2': .28, 'books': .58}.get(m, .16)
            if x + w > 4.2:
                break
            S.prop(m, x + w / 2, 6.86, 180 + (r.uniform(-20, 20) if m not in ('winebottles', 'books') else 0), y, s=.95)
            x += w + r.uniform(.03, .12)
    for x, m, ry in ((-3.6, 'pans', 180), (-2.2, 'microwave', 180), (1.4, 'cuttingboard', 100), (3.4, 'teaset', 180), (3.95, 'plantbush', 0)):
        S.prop(m, x, 6.78, ry, .94, s=.8 if m == 'plantbush' else 1)
    for x, z, m, ry in ((-3.3, 5.35, 'cup', 20), (-3.12, 5.5, 'cup', 80), (-3.35, 5.62, 'cup', 140), (-.15, 5.45, 'takeaway', 0), (-.02, 5.6, 'takeaway', 0), (-.2, 5.7, 'takeaway', 0), (3.75, 5.3, 'flowervase', 0), (1.25, 5.35, 'chococake', 0)):
        S.prop(m, x, z, ry, 1.07)
    S.prop('croissant', 1.68 - .05, 5.3, 30, 1.07)

    # places to sit
    S.seats('stool', 'barstool', .02, top=.76)
    tables = ((-1.4, -1.1), (1.6, -1.1), (-4.4, .6), (-4.4, -2.6))
    for q in 'abcd':
        S.seats(f'{q}-', 'bistrochair', .04, top=.47)
    for i, (x, zz) in enumerate(tables):
        S.prop('table_round2', x, zz, i * 40, solid=True)
        S.prop('cup', x + .16, zz - .18, 40, .745)
        S.prop('cup', x - .15, zz + .2, 220, .745)
        S.prop(['croissant', 'flowervase', 'croissant', 'flowervase'][i], x - .05, zz - .02, 50, .745, s=.6 if i % 2 else 1)
    rug(S, -4.4, -1.0, 2.3, 5.2, '#6b2f28', '#d9c3a0')
    rug(S, .1, -1.1, 4.6, 2.5, '#35504a', '#d9c3a0')
    # the shared oak table in the middle
    S.seats('shared', 'diningchair2', .02, top=.47)
    S.box('oak', 0, .71, 1.75, 2.7, .05, .95, bevel=.012, bottom=True)
    for x in (-1.12, 1.12):
        S.box('black', x, 0, 1.75, .06, .71, .7, top=False)
        S.box('black', x, 0, 1.75, .09, .03, .84)
    S.box('black', 0, .2, 1.75, 2.2, .04, .04, bottom=True)
    S.solid(-1.35, 1.35, 1.28, 2.22)
    for x, zz, m, ry, k in ((0, 1.75, 'plantbush', 0, .62), (-.8, 1.5, 'laptop', 0, 1), (-.45, 1.5, 'cup', 0, 1), (.8, 2.0, 'laptop', 180, 1), (.45, 2.02, 'takeaway', 0, 1), (.75, 1.52, 'cup', 60, 1), (-.75, 2.0, 'books', 20, .55)):
        S.prop(m, x, zz, ry, .762, s=k)
    # the high window bar at the shop front
    S.box('walnut', 4.1, 1.03, -6.72, 3.7, .05, .46, bottom=True)
    for x in (2.4, 5.8):
        S.box('black', x, 0, -6.72, .05, 1.03, .4, top=False)
    S.solid(2.25, 5.95, -6.95, -6.5)
    S.seats('window', 'barstool', .02, top=.76)
    for x, m, ry in ((2.75, 'cup', 40), (3.65, 'takeaway', 0), (4.1, 'plantsmall', 0), (4.6, 'laptop', 180), (4.95, 'cup', 10), (5.5, 'cup', 0)):
        S.prop(m, x, -6.7, ry, 1.08)
    # the bench under the canal window
    booth(S, -6.95, 4.25, 2.7, 90, 'velvet', '#2f5d53')
    S.seats('bench-3', 'bistrochair', .04, top=.47)
    S.seats('bench-4', 'bistrochair', .04, top=.47)
    S.cushion('bench-1', .45)
    S.cushion('bench-2', .45)
    for i, zz in enumerate((3.6, 4.9)):
        S.box('marble', -5.55, .72, zz, .62, .03, .68, bevel=.01, bottom=True)
        S.cyl('black', -5.55, .03, zz, .03, .69, 10, top=False)
        S.cyl('black', -5.55, 0, zz, .22, .03, 20)
        S.solid_box(-5.55, zz, .6, .6)
        S.prop('cup', -5.68, zz - .12, 0, .752)
        S.prop('cocktail' if i else 'cup', -5.42, zz + .14, 90, .752)
    for zz in (3.1, 4.25, 5.35):
        S.prop('pillows', -6.72, zz, 90, .45, s=.62) if zz == 4.25 else None
    # chess by the brick wall
    S.seats('game', 'bistrochair', .02, top=.47)
    S.prop('tablewood', 5.0, 3.0, 90, solid=True)
    S.prop('chess', 5.0, 3.0, 0, .765, s=.9)
    # the lounge: leather sofa by the brick wall, two armchairs, rug, lamp, books, a green divider
    S.prop('ruga', 5.0, -3.0, 90, .004, s=1.15)
    S.prop('sofatan', 6.42, -3.0, -90)
    S.solid(6.35, 7, -4.05, -1.95)
    S.cushion('sofa', .44)
    S.seats('arm', 'midlounge', .05, top=.42)
    S.prop('coffeetable2', 4.75, -3.0, 0, solid=True)
    S.prop('books', 4.75, -2.75, 60, .4, s=.6)
    S.prop('teaset', 4.75, -3.2, 80, .4)
    planter(S, 3.25, -3.0, 2.2, .36, .62, 90, 'black', ['plantbush', 'fern', 'plantbush', 'calathea'], s=.8)
    S.prop('bookcase1', 6.8, .35, -90, solid=True)
    S.prop('sidetable', 6.6, -1.55, -90, solid=True)
    S.prop('floorlamp3', 6.6, -4.4, 0)
    S.point(6.55, 1.5, -4.4, 10, '#ffd9ae')
    for n, y, z, h in (('rainyday', 2.4, -3.0, 1.0), ('apples', 2.35, -1.6, .55), ('road', 2.35, -4.4, .55), ('nocturne', 1.95, 2.35, .6), ('stacks', 1.95, 3.3, .6), ('bedroom', 1.95, 4.4, .72), ('lilies', 2.7, 3.7, .5)):
        painting(S, n, 6.99, y, z, h, -90, 'black' if z > 0 else 'brass', mat_=.05 if z > 0 else 0)
    for z in (-4.4, -3.0, -1.6, 2.35, 3.3, 4.4):
        S.spot(5.9, 3.55, z, 7, 2.1, z, 22, '#ffe6c8', 55, .8, .04)
        S.cyl('black', 5.9, 3.5, z, .045, .16, 12, bottom=True)
    # greenery
    for m, x, z, ry, s in (('pachira', -6.4, -6.4, 0, 1), ('monstera', 6.3, 6.1, 40, 1.15), ('tree_ficus', -6.2, 6.35, 0, .72), ('plantbush', -6.55, 2.45, 0, 1.0), ('pachira', 6.45, 5.2, 90, .8), ('monstera', 1.75, -6.55, 0, .9)):
        S.prop(m, x, z, ry, s=s)
        S.solid_box(x, z, .55, .55)
    S.lathe('zinc', -6.2, 0, 6.35, [(.2, 0), (.27, .42), (.29, .44), (.26, .44), (.25, .38), (.001, .38)], 20)
    for zz in (-5.4, -4.7, -3.5, -1.3, .2, 1.3):
        S.prop('plantsmall' if int(abs(zz) * 10) % 3 else 'vase3', -6.98, zz, zz * 77, .625, s=1.1)
    planter(S, -4.0, -6.72, 3.0, .32, .5, 0, 'walnut', ['fern', 'plantbush', 'calathea'], s=.75, seed=9)
    S.prop('chalkboard', -1.85, -6.3, 160, solid=True)
    S.prop('ruga', 0, -5.6, 0, .004, s=.8)
    # hanging lamps
    for x in (-2.4, -.8, .8, 2.4):
        pendant(S, 'pendant3', x, 5.2, 2.05, 1.3, 26, '#ffe3c0', ceiling=H, bulb=.02)
    for x, zz in tables:
        pendant(S, 'pendantglobe', x, zz, 2.05, .95, 26, '#ffe3c0', ceiling=H, bulb=-.05)
    pendant(S, 'pendantring', 4.8, -3.0, 2.3, 1.1, 45, '#ffe3c0', ceiling=H, bulb=-.05)
    for x in (-.85, .85):
        pendant(S, 'industrialpendant', x, 1.75, 1.95, 1.2, 26, '#ffe3c0', ceiling=H, bulb=.1)
    pendant(S, 'pendant3', 5.0, 3.0, 2.0, 1.3, 26, '#ffe3c0', ceiling=H, bulb=.02)
    for zz in (3.6, 4.9):
        pendant(S, 'pendant3', -5.55, zz, 2.0, 1.3, 20, '#ffe3c0', ceiling=H, bulb=.02)
    return S
