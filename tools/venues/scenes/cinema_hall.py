"""Cinema: a warm foyer with marble, lit film posters and a snack bar, and behind it a dark stepped hall with velvet seats, padded walls and hidden lines of light."""
from common import *


def build(layouts):
    S = Scene('cinema-hall', layouts)
    H, F = 7.6, 3.9  # hall and foyer ceilings
    W = -7.6  # the wall between them
    S.room = [-11, 11, 0, H, -13, 13]
    S.fine, S.size, S.key, S.grid = True, 2048, .6, 1.6
    S.envat, S.wb = [0, 2.6, 1.5], .45
    metals(S)
    S.mat('carpet', 'carpetblue', 1.4, tint='#8b7a86')
    S.mat('stepcarpet', 'carpetred', 1.2, tint='#8a4a50')
    S.mat('marble', 'checker', 2.0, gloss=.8, rough=.1)
    S.mat('pad', 'wool', .6, tint='#54505c', density=.8)
    S.mat('padred', 'velvet', .8, tint='#7d2230', density=.8)
    S.mat('dark', tint='#17181d', density=.4)
    S.mat('velvet', 'velvet', .8, tint='#961622', density=.8)
    S.mat('plaster', 'plaster', 2.5, tint='#e0cba6')
    S.mat('paper', 'deco', .95, tint='#2f6f63', gloss=.55, rough=.3)
    S.mat('walnut', 'walnutfine', 1.3, gloss=.55, rough=.27, tint='#9a7258')
    S.mat('stone', 'marblegrey', 1.6, gloss=.8, rough=.12)
    S.mat('blackstone', 'marbleblack', 1.6, gloss=.9, rough=.1)

    # ------------------------------------------------ the hall
    S.floor('carpet', -11, 11, W, 13)
    S.floor('dark', -11, 11, W, 13, H, up=False)
    rowz, rise = [4.6 - i * 1.5 for i in range(6)], .25
    T, back = 8.2, -3.75
    edges = [z + .7 for z in rowz]
    for i in range(1, 6):
        z1, z0 = edges[i], (edges[i + 1] if i < 5 else back)
        S.floor('stepcarpet', -T, T, z0, z1, rise * i)
        S.quad('stepcarpet', (-T, rise * (i - 1), z1), (T, rise * (i - 1), z1), (T, rise * i, z1), (-T, rise * i, z1), out=(0, rise * (i - .5), z1 - 1))
        S.box('brass', 0, rise * i - .015, z1 + .004, 2 * T, .018, .012)
        for x in (-7.6, -6.6, 0, 6.6, 7.6):
            glow(S, x, rise * i - .13, z1 + .006, .5, .03, .012, '#ffb870', 2.6)
            S.area(x, rise * i - .12, z1 + .03, .5, .04, .7, '#ffb060', to=(0, -.6, 1))
    S.quad('stepcarpet', (-T, 1.25, back), (T, 1.25, back), (T, 0, back - 2.4), (-T, 0, back - 2.4), out=(0, -1, back - 1))
    prof = [(edges[1], .0)] + [(edges[i], rise * i) for i in range(1, 6)] + [(back, 1.25), (back - 2.4, 0)]
    for sx in (-1, 1):
        # low side walls that follow the steps
        for i in range(1, 6):
            z1, z0 = edges[i], (edges[i + 1] if i < 5 else back)
            S.box('pad', sx * (T + .06), 0, (z0 + z1) / 2, .16, rise * i + .62, z1 - z0 + .02)
            S.box('brass', sx * (T + .06), rise * i + .62, (z0 + z1) / 2, .19, .03, z1 - z0 + .02)
        S.patch('pad', [[(sx * (T - .02), 0, back), (sx * (T - .02), 0, back - 2.4)], [(sx * (T - .02), 1.87, back), (sx * (T - .02), .62, back - 2.4)]], out=(sx * (T + 1), 1, back))
        S.patch('pad', [[(sx * (T + .14), 0, back), (sx * (T + .14), 0, back - 2.4)], [(sx * (T + .14), 1.87, back), (sx * (T + .14), .62, back - 2.4)]], out=(0, 1, back))
        S.patch('brass', [[(sx * (T - .04), 1.88, back), (sx * (T - .04), .63, back - 2.4)], [(sx * (T + .16), 1.88, back), (sx * (T + .16), .63, back - 2.4)]], out=(0, -5, back))
        S.solid(min(sx * T, sx * (T + .15)), max(sx * T, sx * (T + .15)), back - 2.4, edges[1] - .2)
    for i in range(1, 6):
        S.occluder(0, (edges[i] + back - 1) / 2, 2 * T, edges[i] - back + 1, 0, rise * i)
    # side walls: tall padded fins with light behind every second one
    for sx in (-1, 1):
        S.wall('dark', sx * 11, W, sx * 11, 13, 0, H, (0, 2))
        S.box('walnut', sx * 10.86, 0, (W + 12.4) / 2, .28, .5, 12.4 - W, top=True)
        n = 13
        for i in range(n):
            z = W + .75 + i * (12.0 - W) / n
            dep = .26 + .14 * math.sin(i * 1.3)
            S.box('padred' if i % 4 == 1 else 'pad', sx * (11 - dep / 2), .62, z, dep, 5.7, 1.18, bevel=.05)
            if i % 2 == 0:
                glow(S, sx * 10.94, .7, z + .77, .02, 5.4, .02, '#ffae62', 2.2)
                S.area(sx * 10.9, 3.4, z + .77, 5.4, .06, 60, '#ffb87a', to=(-sx, 0, 0))
    # ceiling: floating panels with a line of light around, and small stars
    for zc, w, d in ((8.2, 15, 3.6), (3.6, 17, 3.6), (-1.0, 17, 3.6), (-5.2, 15, 3.0)):
        S.box('pad', 0, H - .52 + (.12 if zc == 3.6 else 0), zc, w, .1, d, bottom=True, bevel=.03)
        for s in (-1, 1):
            S.area(s * (w / 2 - .2), H - .36, zc, .1, d - .3, 45, '#ffb87a', to=(0, 1, 0))
            glow(S, s * (w / 2 + .012), H - .47 + (.12 if zc == 3.6 else 0), zc, .012, .02, d - .1, '#ffb878', 2.4)
    r = np.random.default_rng(5)
    for _ in range(70):
        S.effect('string', r.uniform(-10, 10), H - .06, r.uniform(W + .5, 12), .07, c='#fff0d8', t=r.uniform(0, 6))
    for z in (-2.5, 2.0, 6.5):
        for x in (-9.4, 9.4):
            S.spot(x, H - .1, z, x * .95, 0, z, 260, '#ffc996', 90, .9, .1)
        S.spot(0, H - .1, z, 0, 0, z, 90, '#ffd3a8', 120, .9, .1)
    # the screen wall
    S.wall('dark', -11, 13, 11, 13, 0, H, (0, 0))
    S.box('dark', 0, .55, 12.86, 16.2, 6.75, .1)
    led(S, 0, 3.98, 12.78, 15.2, 6.2, 180, 2, 1900, '#0b2b57', '#e2793a', light='#e8d9d2', level=1.5, down=.12)
    S.box('blackstone', 0, 0, 12.0, 15.6, .42, 1.7, bevel=.02)
    glow(S, 0, .36, 11.142, 15.4, .025, .02, '#ffb066', 3)
    S.area(0, .3, 11.1, 15, .05, 22, '#ffa556', to=(0, -.8, -.6))
    S.solid(-7.8, 7.8, 11.15, 13)
    for sx in (-1, 1):
        S.curtain('velvet', sx * 8.1, 12.4, sx * 10.7, 12.4, 0, H - .3, folds=11, depth=.12, face=(0, 0))
        S.solid(min(sx * 7.9, sx * 11), max(sx * 7.9, sx * 11), 12.1, 13)
        S.prop('speakera', sx * 7.2, 11.75, 180, .42, s=.8)
    S.curtain('velvet', -10.7, 12.15, 10.7, 12.15, H - 1.0, H - .2, folds=44, depth=.1, face=(0, 0), per=6)
    # the wall to the foyer, seen from the hall: openings left and right with curtains, the projection window above
    op = [(1.3, 3.5, 0, 2.9), (18.5, 20.7, 0, 2.9)]
    S.wall('pad', -11, W, 11, W, 0, H, (0, 5), holes=op + [(10.1, 11.9, 4.75, 5.45)])
    for a, b in ((-9.7, -7.5), (7.5, 9.7)):
        reveal(S, 'walnut', a, W, b, W, 0, 2.9, (0, -1), .3)
        for q in (a + .18, b - .18):
            S.curtain('velvet', q - .22, W + .1, q + .22, W + .1, .02, 2.86, folds=4, depth=.05, face=(q, 5))
        S.box('brass', (a + b) / 2, 2.86, W + .1, 2.3, .04, .04, bottom=True)
    glow(S, 0, 4.8, W - .25, 1.7, .6, .02, '#ffd9a8', 1.2)
    S.prop('filmprojector', 0, W - .1, 0, 4.78, s=1.05)
    S.effect('beam', 0, 5.1, W + .2, .04, 2.9, 18, ry=0, rx=-math.pi / 2 + .055, c='#30415e', c2='#4a3d38', v=0)
    for a, b in ((-11, -9.7), (-7.5, 7.5), (9.7, 11)):
        S.occluder((a + b) / 2, W - .15, b - a, .3, 0, F)
        S.solid(a, b, W - .3, W)
    S.occluder(0, (W - 13) / 2, 22, 13 + W, F, H)

    # the back wall of the hall: buttoned panels between walnut ribs, lit posters, wall lamps, light on the backs of the seats
    for sx in (-1, 1):
        for x in (1.75, 4.05, 6.35):
            S.box('walnut', sx * (x - 1.15), 0, W + .09, .12, 4.6 if x < 2 else H - 1.0, .2, turn=True)
            for y, h_ in ((.6, 1.9), (2.56, 1.9), (4.52, 1.9)):
                if x < 2 and 3 < y:
                    continue
                S.box('padred' if (x > 2 and x < 5) else 'pad', sx * x, y, W + .07, 2.1, h_, .14, bevel=.05)
        S.box('walnut', sx * 7.42, 0, W + .09, .12, H - 1.0, .2, turn=True)
        S.box('brass', sx * 4.05, 1.62, W + .16, 1.26, 1.82, .05, bottom=True), S.picture(f'poster{2 if sx < 0 else 5}', f'poster{2 if sx < 0 else 5}', sx * 4.05, 2.53, W + .2, 1.12, 1.68, 0, glow=.9)
        S.spot(sx * 4.05, 5.6, W + 1.4, sx * 4.05, 2.4, W, 60, '#ffd9b0', 50, .8)
        for x in (2.9, 5.2):
            S.prop('sconce3', sx * x, W + .19, 0, 2.5, s=1.3), S.point(sx * x, 2.8, W + .5, 16, '#ffb878', r=.1)
        S.spot(sx * 4.5, H - .3, W + 1.2, sx * 3.5, 1.2, 1.5, 620, '#ffd2a2', 85, .9, .25)
    S.box('brass', 0, .56, W + .16, 14.8, .03, .03, bottom=True), S.box('walnut', 0, 6.55, W + .12, 15.0, .14, .26, bottom=True), S.area(0, 6.5, W + .5, 14.5, .1, 120, '#ffb878', to=(0, -1, -.3))
    # seats
    S.seats('row', 'cinemaseat', .02, top=.47)
    for p in S.props:
        if p['m'] == 'cinemaseat':
            p['y'] = rise * round((4.6 - p['z'] - .02) / 1.5)
    for x in (-5.2, -3.4, -1.6, 1.6, 3.4, 5.2):
        S.prop('sofa2', x, rowz[5] - .05, 0, rise * 5, s=.88)
    S.cushion('couple', .44)
    for x, i in ((-2.5, 2), (3.4, 1), (4.3, 3)):
        S.prop('popcornbox', x, rowz[i] + .35, 20, rise * i)

    # ------------------------------------------------ the foyer
    S.floor('marble', -11, 11, -13, W - .3)
    S.floor('plaster', -11, 11, -13, W - .3, F, up=False, cut=[(-8, 8, -12.2, -8.6)])
    S.floor('plaster', -8, 8, -12.2, -8.6, F + .3, up=False)
    reveal(S, 'plaster', -8, -12.2, 8, -12.2, F, F + .3, (0, 1), .001)
    for a, b, c, d in ((-8, -12.2, 8, -12.2), (-8, -8.6, 8, -8.6), (-8, -12.2, -8, -8.6), (8, -12.2, 8, -8.6)):
        S.quad('plaster', (a, F, b), (c, F, d), (c, F + .3, d), (a, F + .3, b), out=(0, F + .15, -10.4), inwards=True)
        strip(S, a, b, c, d, F + .1, 17, '#ffdcb4', to=(0, 1, 0), v=2.4)
    # art deco paper above panelled walnut
    S.wall('paper', -11, W - .3, 11, W - .3, 0, F, (0, -10), holes=op)
    for sx in (-1, 1):
        S.wall('paper', sx * 11, -13, sx * 11, W - .3, 0, F, (0, -10))
        wainscot(S, 'walnut', sx * 11, -13, sx * 11, W - .3, 1.05, (-sx, 0), foot=.18)
        S.box('brass', sx * 10.955, 1.09, (W - 13.3) / 2, .02, .02, 12.7 + W, bottom=True)
        wainscot(S, 'walnut', sx * 2.5, -13, sx * 11, -13, 1.05, (0, 1), foot=.18)
        S.prop('sconce3', sx * 2.95, -12.98, 0, 2.05, s=1.2), S.point(sx * 2.95, 2.3, -12.7, 7, '#ffc58a')
        S.aura((sx * 2.95, 2.25, -12.86), (sx * 2.95, 2.27, -12.86), .36, '#ffc58a', .3)
        S.box('walnut', sx * 1.45, 0, W - .33, .1, F, .08, turn=True)
    S.wall('paper', -11, -13, 11, -13, 0, F, (0, -10), holes=[(8.6, 13.4, 0, 2.9)])
    # glass entrance
    S.sky = dict(name='city', turn=.1, strength=.35, gain=1.25, max=20)
    reveal(S, 'walnut', -2.4, -13, 2.4, -13, 0, 2.9, (0, -1), .25)
    window(S, -2.4, -13.14, 2.4, -13.14, .02, 2.9, (0, 1), nx=4, ny=1, frame='brass')
    for x in (-.14, .14):
        S.tube('brass', [(x, .85, -13.02), (x, 1.5, -13.02)], .018, 8)
    for path in ([(-7.5, W - .3), (7.5, W - .3)], [(11, W - .3), (11, -13)], [(11, -13), (2.4, -13)], [(-2.4, -13), (-11, -13)], [(-11, -13), (-11, W - .3)]):
        trim(S, 'blackstone', path, 0, .18, -.03) if path[0][1] == path[1][1] == W - .3 else None
    crown(S, 'plaster', [(-11, -13), (11, -13), (11, W - .3), (-11, W - .3)], F, .12)
    # film posters in lit brass frames on the wall to the hall and by the door
    P = W - .3
    for i, x in enumerate((-6.2, -4.3, -2.4, 2.4, 4.3, 6.2)):
        S.box('brass', x, .82, P - .03, 1.36, 1.96, .07, bottom=True)
        S.picture(f'poster{i + 1}', f'poster{i + 1}', x, 1.8, P - .07, 1.2, 1.8, 180, glow=1.05)
        S.spot(x, F - .1, P - 1.1, x, 1.7, P, 8, '#ffe0ba', 50, .8, .05)
    # the wall in the middle: ribbed walnut with a big ring of light
    xs = np.linspace(-1.4, 1.4, 113)
    S.patch('walnut', [[(x, .18, P - .03 - .03 * abs(math.sin(i * math.pi / 4))) for i, x in enumerate(xs)], [(x, F - .15, P - .03 - .03 * abs(math.sin(i * math.pi / 4))) for i, x in enumerate(xs)]], out=(0, 2, 0), smooth=True, turn=True)
    a = np.linspace(0, 2 * math.pi, 40)
    neon(S, np.stack([.72 * np.cos(a), 2.15 + .72 * np.sin(a), np.full(40, P - .13)], 1), .02, '#ffd49a', 4, .22)
    S.point(0, 2.15, P - .3, 12, '#ffd09a', r=.3)
    S.prop('filmprojector', 0, P - .5, 200, .82)
    S.box('blackstone', 0, 0, P - .5, .7, .82, .7, bevel=.02, solid=True)
    # snack bar on the right
    S.box('walnut', 8.7, .1, -10.6, 1.0, .92, 4.3, turn=True)
    S.box('black', 8.7, 0, -10.6, .9, .1, 4.2, top=False)
    S.box('stone', 8.62, 1.02, -10.6, 1.2, .05, 4.5, bevel=.012, bottom=True)
    glow(S, 8.17, .96, -10.6, .02, .02, 4.2, '#ffc27c', 3)
    S.area(8.12, .94, -10.6, .05, 4.2, 12, '#ffbd78', to=(-.4, -1, 0))
    S.solid(8.05, 9.25, -12.85, -8.35)
    vitrine(S, 8.6, -9.4, 1.07, 1.3, -90, body='walnut', seed=4)
    S.prop('register', 8.6, -10.6, 90, 1.07, s=.8)
    for i in range(7):
        S.prop('popcornbox', 8.45 + (i % 2) * .17, -11.3 - (i // 2) * .17, 90, 1.07)
    for i in range(6):
        S.prop('takeaway', 8.45 + (i % 2) * .13, -12.05 - (i // 2) * .14, 0, 1.07)
    S.box('walnut', 10.75, 0, -10.6, .5, .95, 4.4, topmat='stone')
    for y in (1.5, 2.05):
        S.box('walnut', 10.83, y, -10.6, .3, .04, 4.2, bottom=True)
        strip(S, 10.9, -12.6, 10.9, -8.6, y - .02, 11, '#ffc78a', v=2)
        z = -12.5
        k = 0
        while z < -8.8:
            m = ['bottleset', 'popcornbox', 'takeaway', 'popcornbox', 'bottlesb', 'takeaway'][k % 6]
            S.prop(m, 10.83, z, -90, y + .04)
            z += .36 if m == 'bottleset' else .19
            k += 1
    S.prop('popcorncart', 10.1, -8.55, -90, solid=True)
    S.prop('microwave', 10.72, -9.6, -90, .95)
    # ticket desk on the left
    S.box('blackstone', -8.4, 0, -10.8, .9, 1.05, 3.0, bevel=.02, solid=True)
    S.box('brass', -7.93, .1, -10.8, .02, .03, 2.9)
    S.box('stone', -8.4, 1.05, -10.8, 1.05, .04, 3.1, bottom=True, bevel=.01)
    for z in (-11.5, -10.1):
        S.prop('monitor', -8.45, z, -90, 1.09, s=.62)
        S.prop('officechair', -9.5, z, 90)
        S.solid_box(-9.5, z, .55, .55)
    S.effect('screen', -10.93, 2.3, -10.8, 3.4, 1.4, ry=90, c='#c2452c', c2='#f0b04a', v=6)
    S.box('black', -10.97, 1.58, -10.8, .05, 1.44, 3.46)
    S.area(-10.85, 2.3, -10.8, 1.4, 3.2, 16, '#ffb48a', to=(1, 0, 0))
    rope(S, [(-6.6, -12.0), (-5.0, -12.0)], solid=True)
    rope(S, [(-6.6, -9.6), (-5.0, -9.6)], solid=True)
    # seats to wait on, plants, runner
    for x in (-3.9, 3.9):
        booth(S, x, -12.96, 2.2, 0, 'velvet', '#8c1722', wood='walnut')
        S.prop('roundcoffee', x, -11.75, 0, s=.62, solid=True)
        S.prop('popcornbox', x + .1, -11.7, 30, .285)
    rug(S, 0, -10.9, 2.0, 3.6, '#7d1b26', '#d9b46a')
    for x, z in ((-10.4, -8.5), (5.6, -12.5), (-5.6, -12.5)):
        S.prop('pachira', x, z, x * 30, solid=False)
        S.solid_box(x, z, .5, .5)
    chandelier(S, 'chandelier3', 0, -10.4, F + .3, 26, s=.75)
    for x in (-5.6, 5.6):
        for z in (-9.7, -11.2):
            S.spot(x, F + .25, z, x, 0, z, 20, '#ffe2c0', 100, .8, .08)
            S.disc('glow', x, F + .296, z, .1, 16, up=False, tint='#ffe2bd', alpha=g2a(5), lm=False)
    return S
