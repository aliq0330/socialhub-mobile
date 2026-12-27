"""Game arcade: midnight blue walls with thin lines of coloured light, a woven carpet of rings and diamonds in midnight blue and gold, two islands of cabinets, racing seats, basketball, air hockey, a tournament stage with a big
screen, a console lounge, warm wooden corners for cards and pool, and a prize counter with a snack bar."""
from common import *

PINK, CYAN, AMBER, VIOLET = '#ff4fa0', '#38c8ee', '#ffc070', '#8a5cff'


def line(S, a, b, c, v=5, w=.035):
    """A thin neon line between two points (x, y, z)."""
    neon(S, [a, b], w / 2, c, v, .3, .38)


def build(layouts):
    S = Scene('game-arcade', layouts)
    X, Z, H = 15, 12, 4.8
    S.room = [-X, X, 0, H, -Z, Z]
    S.fine, S.size, S.key, S.grid, S.wb = True, 2048, .92, 1.6, .7
    S.envat = [0, 2.0, 1]
    metals(S)
    S.mat('carpet', 'arcadeweave', 1.6, tint='#a59fb4')
    S.mat('wood', 'herringbone', 2.4, gloss=.5, rough=.27, tint='#b98d66')
    S.mat('paper', 'deco', 1.1, tint='#8478d0')
    S.mat('dado', 'walnutfine', 1.3, gloss=.5, rough=.3, tint='#8a6654')
    S.mat('wall', 'plaster', 3, tint='#5c5a96')
    S.mat('brick', 'brickdark', 2.0, tint='#c2a8b2')
    S.mat('ceil', tint='#2f3050', density=.4)
    S.mat('duct', tint='#23253c', gloss=.4, rough=.4, density=.4)
    S.mat('stage', 'parquetdark', 1.6, gloss=.7, rough=.18, tint='#a79cc0')
    S.mat('panel', 'walnutfine', 1.3, gloss=.5, rough=.27, tint='#a07a60')
    S.mat('stone', 'terrazzodark', 1.4, gloss=.8, rough=.12)
    S.mat('felt', 'fabric', .4, tint='#1f5a49')
    S.mat('leather', tint='#ffffff', gloss=.4, rough=.4)

    # floors: carpet in the middle, wood in the south corners
    west, east = (-X, -6.4, -Z, -3.6), (7.0, X, -Z, -2.6)
    S.floor('carpet', -X, X, -Z, Z, cut=[west, east])
    for f in (west, east):
        S.floor('wood', *f, .0)
    for (a, b, c, d) in ((-6.4, -6.4, -Z, -3.6), (-X, -6.4, -3.6, -3.6), (7, 7, -Z, -2.6), (7, X, -2.6, -2.6)):
        S.box('brass', (a + b) / 2, 0, (c + d) / 2, max(.03, b - a), .006, max(.03, d - c))
    # walls
    S.wall('wall', -X, -Z, -X, Z, 0, H, (0, 0))
    S.wall('wall', X, -Z, X, Z, 0, H, (0, 0))
    S.wall('wall', -X, Z, X, Z, 0, H, (0, 0))
    S.wall('brick', -X, -Z, X, -Z, 0, H, (0, 0), holes=[(X - 2, X + 2, 0, 3.1)])
    S.floor('ceil', -X, X, -Z, Z, H, up=False)
    trim(S, 'black', [(-X, -Z), (X, -Z), (X, Z), (-X, Z)], 0, .16, .04, closed=True)
    # one strong idea: lines of light that run up the walls and over the ceiling, pink to cyan
    for i, z in enumerate((-9, -4.5, 0, 4.5, 9)):
        c = [PINK, VIOLET, CYAN, VIOLET, PINK][i]
        for s in (-1, 1):
            line(S, (s * (X - .03), .3, z), (s * (X - .03), H - .55, z), c)
            line(S, (s * (X - .03), H - .55, z), (s * (X - 2.2), H - .06, z), c)
            S.area(s * (X - .15), 2.4, z, 3.6, .1, 26, c, to=(-s, 0, 0))
        line(S, (-X + 2.2, H - .06, z), (X - 2.2, H - .06, z), c)
        S.area(0, H - .12, z, 2 * X - 5, .1, 130, c)
        S.box('duct', 0, H - .32, z + 1.5, 2 * X - 1, .26, .5, bottom=True)
    # between the lines of light: dark panelled wood below, art deco paper above
    bays = [(-Z, -9.1), (-8.9, -4.6), (-4.4, -.1), (.1, 4.4), (4.6, 8.9), (9.1, Z)]
    for s in (-1, 1):
        for a, b in bays:
            wainscot(S, 'dado', s * X, a, s * X, b, 1.05, (-s, 0), foot=.16)
            S.quad('paper', (s * (X - .012), 1.09, a + .06), (s * (X - .012), 1.09, b - .06), (s * (X - .012), 3.9, b - .06), (s * (X - .012), 3.9, a + .06), out=(s * (X + 1), 2, (a + b) / 2))
            S.box('brass', s * (X - .02), 3.9, (a + b) / 2, .03, .03, b - a - .1, bottom=True)
    for a, b in ((-X, -8.1), (-8.0, -4.35), (4.35, 8.0), (8.1, X)):
        wainscot(S, 'dado', a, Z, b, Z, 1.05, (0, -1), foot=.16)
    # wooden baffles over the quiet corners
    for x0, x1, z0, z1 in ((west[0], west[1], west[2], west[3]), (east[0], east[1], east[2], east[3])):
        for x in np.arange(x0 + .5, x1 - .2, .55):
            S.box('panel', x, H - .62, (z0 + z1) / 2, .05, .26, z1 - z0 - .4, bottom=True, top=False, turn=True, density=.4)
    # entrance
    reveal(S, 'black', -2, -Z, 2, -Z, 0, 3.1, (0, -1), .3)
    S.sky = dict(name='city', turn=.38, strength=.5, gain=.8, max=20)
    window(S, -2, -Z - .2, 2, -Z - .2, 0, 3.1, (0, 1), nx=4, ny=1, t=.06)
    for d, c in ((0, PINK), (.16, CYAN)):
        a = [(-2.15 - d, .1, -Z + .05), (-2.15 - d, 3.2 + d, -Z + .05), (2.15 + d, 3.2 + d, -Z + .05), (2.15 + d, .1, -Z + .05)]
        for p, q in zip(a, a[1:]):
            line(S, p, q, c, 6)
    S.area(0, 2.9, -Z + .3, 4, .1, 45, '#ffd9e8')
    S.box('black', 0, 0, -10.9, 3.6, .012, 1.8)
    for s in (-1, 1):
        S.prop('vending1', s * 4.4, -11.3, 0)
        S.solid_box(s * 4.4, -11.4, .8, 1.15)
        S.spot(s * 4.4, 4.4, -9.4, s * 4.4, 1, -11.2, 60, '#fff0dc', 50, .7)
    S.prop('trash', 5.5, -11.6, 0)
    S.picture('mural', 'pixelmural', 0, 3.96, -Z + .03, 3.3, 1.1, 0, glow=1.3)

    # two islands of cabinets back to back, a dark plinth and a lit canopy over each
    kinds = ['arcade1', 'arcade3', 'arcade2', 'arcade5', 'arcade1', 'arcade3']
    glass = {'arcade1': (1.2, .097, .37, .31, .269), 'arcade5': (1.27, .058, .56, .38, .178)}

    def screen(m, x, z, ry, t):
        """The game that runs on a cabinet whose glass is dark: height, depth, width, height of the glass and how far it leans back."""
        if m in glass:
            y, d, w, h, lean = glass[m]
            S.effect('screen', x, y, z + (d if ry == 0 else -d), w, h, ry=ry, rx=-lean, v=4 if t % 2 else 5, t=t * 2.7)

    for k, zc in enumerate((-4.6, 1.0)):
        n = 6
        for i in range(n):
            x = -2.75 + i * 1.1
            m = kinds[(i + k * 2) % 6]
            back = {'arcade1': .4, 'arcade3': .47, 'arcade2': .43, 'arcade5': .55}
            S.prop(m, x, zc - back[m] - .04, 180)
            m2 = kinds[(i + 3 + k) % 6]
            S.prop(m2, x, zc + back[m2] + .04, 0)
            screen(m, x, zc - back[m] - .04, 180, i + k * 6)
            screen(m2, x, zc + back[m2] + .04, 0, i + k * 6 + 3)
            S.area(x, 1.3, zc - 1.05, .4, .3, 3.2, [CYAN, PINK, AMBER][i % 3], to=(0, 0, -1))
            S.area(x, 1.3, zc + 1.05, .4, .3, 3.2, [PINK, AMBER, CYAN][i % 3], to=(0, 0, 1))
        S.solid(-3.35, 3.35, zc - 1.0, zc + 1.0)
        S.occluder(0, zc, 6.6, 1.8, 0, 1.85)
        S.box('black', 0, 3.3, zc, 7.0, .14, 1.9, bottom=True)
        for s in (-1, 1):
            for x in (-3.3, 3.3):
                S.box('steel', x, 3.44, zc + s * .8, .02, H - 3.44, .02, top=False)
            glow(S, 0, 3.34, zc + s * .96, 7.0, .05, .02, PINK if k else CYAN, 5)
            glow(S, s * 3.51, 3.34, zc, .02, .05, 1.92, PINK if k else CYAN, 5)
            S.area(0, 3.27, zc + s * .75, 6.6, .12, 330, '#fff0e0')
            glow(S, 0, 3.288, zc + s * .75, 6.6, .01, .1, '#ffe9d2', 5, shine=.15)
            for i in range(6):
                S.aura((-2.75 + i * 1.1 - .12, 1.32, zc + s * .8), (-2.75 + i * 1.1 + .12, 1.32, zc + s * .8), .34, [CYAN, PINK, AMBER][(i + (s > 0)) % 3], .2)
    # racing seats along the west wall under a mural
    for i in range(5):
        z = -2 + i * 1.45
        S.prop('racer', -13.95, z, 90)
        S.area(-13.4, 1.4, z, .3, .4, 3.5, CYAN, to=(1, 0, 0))
        S.spot(-12.6, H - .2, z, -13.6, .8, z, 45, '#fff0e0', 55, .7)
    S.solid(-X, -13.75, -2.8, 4.55)
    S.cushion('race', .36)
    S.box('black', -X + .06, 2.2, .9, .1, 1.75, 6.6, bottom=True)
    led(S, -X + .13, 3.075, .9, 6.4, 1.6, 90, 5, 110, t=3, light='#d08ab0', level=.7)
    # basketball and dance along the east wall
    for i, z in enumerate((-.9, 1.7)):
        S.prop('hoops', X - .62, z, -90)
        S.spot(X - 2.6, H - .2, z, X - .8, 1, z, 80, '#ffe8d0', 60, .7)
    S.solid(X - 1.2, X, -2.15, 2.95)
    S.prop('dancemachine', X - 1.0, 4.35, -90)
    S.solid(X - 1.95, X, 3.3, 5.35)
    # air hockey, foosball, claws in the middle lanes
    for x, z, r_ in ((-7.6, .2, 0), (-7.6, 3.0, 0), (7.6, .8, 0)):
        S.prop('airhockey', x, z, r_, s=1.75)
        for s in (-1, 1):
            S.box('brass', x + s * .42, 2.35, z, .04, .04, 2.0, bottom=True)
            glow(S, x + s * .42, 2.34, z, .03, .01, 1.9, '#ffe2b8', 6)
            for q in (-.8, .8):
                S.box('black', x + s * .42, 2.39, z + q, .01, H - 2.39, .01, top=False)
        S.area(x, 2.33, z, .9, 1.9, 60, '#ffe2b8')
        S.solid_box(x, z, 1.15, 1.9, r_)
        S.occluder(x, z, 1.1, 1.8, 0, .9)
        S.spot(x, H - .2, z, x, .8, z, 110, '#fff2e2', 50, .7)
    S.prop('foosball', 7.6, 4.2, 0, solid=False)
    S.solid_box(7.6, 4.2, 1.4, 1.5)
    S.spot(7.6, H - .2, 4.2, 7.6, .8, 4.2, 100, '#fff2e2', 50, .7)
    for x, r_ in ((-6.05, 0), (6.05, 0)):
        for q in (-.47, .47):
            S.prop('claw', x + q, 11.35, 180)
        S.solid_box(x, 11.4, 1.9, 1.2)
        S.spot(x, H - .2, 9.6, x, 1, 11.2, 70, '#fff0e0', 55, .7)

    # tournament stage: screen, two players' desks, moving lights
    S.floor('stage', -5, 5, 8, Z, .35)
    S.quad('stage', (-5, 0, 7), (5, 0, 7), (5, .35, 8), (-5, .35, 8), out=(0, -1, 7.5))
    for s in (-1, 1):
        S.patch('black', [[(s * 5, 0, 7), (s * 5, 0, 8), (s * 5, 0, Z)], [(s * 5, .001, 7), (s * 5, .35, 8), (s * 5, .35, Z)]], out=(0, .1, 9))
        S.solid(min(s * 4.95, s * 5.08), max(s * 4.95, s * 5.08), 7, Z)
        glow(S, s * 5.01, .37, 10, .025, .02, 4, PINK, 5)
    glow(S, 0, .02, 6.99, 10, .02, .02, CYAN, 5)
    S.box('black', 0, 1.15, 11.86, 8.6, 3.1, .2, bottom=True)
    led(S, 0, 2.7, 11.74, 8.3, 2.8, 180, 1, 420, CYAN, PINK, light='#a898f0', level=.8)
    for s in (-1, 1):
        S.box('black', s * 1.75, .35, 10.1, .78, .72, 1.5, bevel=.03)
        glow(S, s * 1.35, .5, 10.1, .012, .5, 1.3, CYAN if s < 0 else PINK, 4)
        S.prop('tv', s * 1.5, 10.1, s * 90, 1.07, s=.5)
        S.solid_box(s * 1.75, 10.1, .8, 1.5)
        S.point(s * 2.2, 1.7, 10.1, 6, '#c8d8ff')
        S.prop('speakera', s * 4.4, 11.3, 180 - s * 18, .35)
        S.solid_box(s * 4.5, 11.4, .8, .8)
        S.effect('beam', s * 3.6, H - .55, 9.0, .06, .75, 4.0, rx=.25, c=CYAN if s < 0 else PINK, c2=VIOLET, v=.7, t=s)
        S.effect('beam', s * 1.4, H - .55, 9.0, .06, .7, 4.0, rx=.2, c=VIOLET, c2=PINK, v=.7, t=2 + s)
        for x in (3.6, 1.4):
            S.prop('movinghead', s * x, 9.0, 180, H - .42, s=.8)
        S.spot(s * 3.4, H - .3, 7.6, s * 2.4, 1.2, 10.1, 110, '#fff0e0', 45, .7)
    S.seats('match', 'gamingchair', .03, top=.5, y=.35)
    truss(S, (-5, H - .3, 9.0), (5, H - .3, 9.0), .28)
    S.prop('goldvase', 0, 10.3, 0, 1.15, s=.75)
    S.cyl('black', 0, .35, 10.3, .26, .8, 16)
    S.solid_box(0, 10.3, .55, .55)
    S.spot(0, H - .3, 8.4, 0, 1.5, 10.3, 60, '#ffe0a8', 25, .6)

    # console lounge in the north-west
    rug(S, -10.8, 8.7, 5.6, 4.4, '#3a2f66', '#c9bfe8', inner='#453878')
    S.prop('sofamid', -10.78, 7.2, 0)
    S.cushion('l1', .44), S.cushion('l2', .44), S.cushion('l3', .36), S.cushion('l4', .36)
    S.solid_box(-10.78, 6.95, 1.9, .55)
    S.prop('beanbag', -13.15, 8.5, 28)
    S.prop('beanbag', -8.35, 8.5, -28)
    S.box('panel', -10.8, 0, 11.55, 4.2, .42, .55, bevel=.02)
    S.solid_box(-10.8, 11.6, 4.2, .7)
    S.prop('tv', -10.8, 11.62, 180, .42, s=1.75)
    led(S, -10.8, 1.29, 11.52, 2.42, 1.3, 180, 4, 40, t=9, light='#8ea8e8', level=.6)
    S.prop('console', -12.3, 11.5, 180, .42)
    S.prop('roundcoffee', -10.8, 8.75, 0)
    S.solid_box(-10.8, 8.75, .7, .7)
    S.picture('poster-a', 'poster1', -X + .04, 2.4, 8.0, 1.2, 1.8, 90, glow=1.2)
    S.picture('poster-b', 'poster4', -X + .04, 2.4, 9.8, 1.2, 1.8, 90, glow=1.2)
    S.point(-10.8, 3.4, 8.4, 40, AMBER, r=.3)
    for x, z in ((-14.2, 11.3), (-14.3, 5.8)):
        S.prop('pachira', x, z, x * 50, s=1.15)
        S.solid_box(x, z, .5, .5)

    # card tables: blue cloth in walnut, leather chairs, low lamps, a shelf of games
    for i, (x, z) in enumerate(((-12.2, -9.2), (-12.2, -5.6), (-8.6, -9.2), (-8.6, -5.6))):
        S.prop('cardtable', x, z, i * 90)
        S.solid_box(x, z, .95, .95)
        pendant(S, 'brassdome', x, z, 1.8, .3, 42, AMBER, ceiling=H, bulb=.05)
        S.aura((x, 2.0, z), (x, 2.02, z), .3, AMBER, .3)
    S.seats('table', 'tubchair', .1, top=.5)
    S.prop('bookcase1', -X + .3, -7.4, 90)
    S.solid(-X, -X + .55, -8.6, -6.2)
    for i, (z, a) in enumerate(((-10.6, 'canvas2'), (-5.4, 'canvas3'))):
        painting(S, a, -X + .02, 2.3, z, 1.3, 90, 'black', w=.87)
    painting(S, 'cannons', -10.4, 2.5, -Z + .02, 1.3, 0, 'brass')
    S.spot(-10.4, H - .4, -10.4, -10.4, 2.4, -Z, 45, AMBER, 50, .8)
    S.box('panel', -6.4, 0, -8.6, .1, .95, 3.4, top=True)
    S.box('brass', -6.4, .95, -8.6, .14, .03, 3.4, bottom=True)
    S.solid(-6.5, -6.3, -10.3, -6.9)

    # pool: two tables with long lamps, darts, a cue rack
    for x in (9.4, 12.6):
        S.prop('pooltable', x, -7.2, 0, s=1.08)
        S.solid_box(x, -7.2, 1.3, 2.4)
        S.occluder(x, -7.2, 1.2, 2.3, 0, .9)
        S.box('brass', x, 2.05, -7.2, .34, .14, 1.7, bottom=False, bevel=.05)
        glow(S, x, 2.03, -7.2, .26, .02, 1.6, '#ffe6bc', 6)
        S.area(x, 2.0, -7.2, .26, 1.5, 75, '#ffdfb0')
        for z in (-7.8, -6.6):
            S.box('black', x, 2.19, z, .012, H - 2.19, .012, top=False)
    for z in (-10.2, -8.9):
        S.prop('dartboard', X - .12, z, -90, 1.95)
        S.spot(X - 1.4, 3.6, z, X, 1.95, z, 26, AMBER, 40, .8)
    S.box('panel', X - .05, 1.2, -9.55, .08, 1.5, 2.6, bottom=True)
    S.box('panel', X - .1, .7, -5.0, .16, 1.2, .9, bottom=True)
    for i in range(6):
        S.tube('panel', [(X - .2, .45, -5.32 + i * .13), (X - .16, 1.85, -5.32 + i * .13)], .012, 5, tint=['#e8c89a', '#c98a5a'][i % 2])
    painting(S, 'stoke', 11, 2.6, -Z + .02, 1.3, 0, 'brass')
    S.spot(11, H - .4, -10.4, 11, 2.5, -Z, 45, AMBER, 50, .8)
    for x in (7.9, 11):
        S.prop('stoola', x, -11.2, 0)
        S.solid_box(x, -11.2, .45, .45)

    # prize counter and snack bar in the north-east
    S.box('panel', 13.0, 0, 7.9, .7, 1.02, 4.6)
    S.box('stone', 13.0, 1.02, 7.9, .84, .06, 4.76, bottom=True, bevel=.02)
    glow(S, 12.63, .95, 7.9, .015, .03, 4.6, AMBER, 5)
    S.area(12.55, .9, 7.9, .1, 4.4, 20, AMBER)
    S.solid(12.62, X, 5.5, 10.3)
    S.occluder(13, 7.9, .7, 4.6, 0, 1.08)
    S.seats('bar', 'stoola', 0, top=.8)
    for y in (1.2, 1.85, 2.5):
        S.box('panel', X - .2, y, 7.9, .36, .04, 4.4, bottom=True)
        glow(S, X - .04, y + .05, 7.9, .02, .03, 4.3, AMBER, 5)
        S.area(X - .1, y + .1, 7.9, .05, 4.3, 14, AMBER, to=(-1, .3, 0))
    r = np.random.default_rng(8)
    toys = ['duck', 'football', 'whale', 'gnome', 'boombox', 'lantern', 'beachball', 'duck', 'console']
    sizes = {'duck': .3, 'football': .24, 'whale': .3, 'gnome': .36, 'boombox': .32, 'lantern': .34, 'beachball': .3, 'console': .3}
    for j, y in enumerate((1.24, 1.89, 2.54)):
        for i in range(8):
            m = toys[(i * 2 + j * 3) % len(toys)]
            S.prop(m, X - .2, 5.95 + i * .55, -90 + r.uniform(-20, 20), y, s=S.fit(m, sizes[m]))
    S.prop('register', 13.0, 9.3, -90, 1.08)
    for z in (6.4, 7.4, 8.4):
        pendant(S, 'pendantglobe', 12.5, z, 2.35, .95, 14, AMBER, ceiling=H, s=.5, spot=False)
    for x in (-3.6, 3.6):
        for z in (4.2,):
            downlight(S, x, z, H, 340, '#ffe6cc')
    for x, z in ((0, -8.4), (-3.4, -8.4), (3.4, -8.4), (0, 4.6), (10.4, .5), (10.4, 5), (-11, 5.4), (10.5, -4)):
        downlight(S, x, z, H, 420, '#ffe6cc')
    return S
