"""Home: a lived-in open flat in the evening: oak herringbone, warm white walls with one sage wall, a deep sofa before a fireplace and the television, a kitchen with an island, a dining table by
the balcony door, a games corner, books, plants, pictures, rugs and many small lamps."""
from common import *

WARM = '#ffc98c'


def build(layouts):
    S = Scene('home', layouts)
    X, Z, H = 7, 6, 3.0
    S.room = [-X, X, 0, H, -Z, Z]
    S.size, S.key, S.grid, S.wb = 1536, .74, 1.0, .6
    S.envat = [-.5, 1.6, 0]
    metals(S)
    S.mat('floor', 'herringbone', 2.4, gloss=.4, rough=.25, tint='#e2bd92')
    S.mat('wall', 'plaster', 2.4, tint='#efe6d8')
    S.mat('sage', 'plaster', 2.4, tint='#94a38a')
    S.mat('ceil', tint='#f6f1e8')
    S.mat('oak', 'oak', 1.4, gloss=.3, rough=.3, tint='#d3a878')
    S.mat('walnut', 'walnut', 1.2, gloss=.4, rough=.28)
    S.mat('front', tint='#3f5a52', gloss=.3, rough=.4)
    S.mat('stone', 'marblewhite', 1.6, gloss=.8, rough=.1)
    S.mat('tile', 'tilewhite', .9, gloss=.7, rough=.12)
    S.mat('brick', 'brickold', 1.6, tint='#efe2d4')
    S.mat('linen', 'fabric', .7, tint='#ffffff')
    S.sky = dict(name='garden', turn=.05, strength=.55, gain=.62, max=14, light=(1, .8, .66), tint=[1, .84, .74])

    S.floor('floor', -X, X, -Z, Z), S.floor('ceil', -X, X, -Z, Z, H, up=False)
    W1, W2, BD, KW = (-.3, 3.9), (-5.1, -1.7), (-1.0, 1.5), (3.3, 5.3)  # window west (living), west (games), balcony door east, kitchen window north
    S.wall('wall', -X, -Z, -X, Z, 0, H, (0, 0), holes=[(W1[0] + Z, W1[1] + Z, .55, 2.6), (W2[0] + Z, W2[1] + Z, .85, 2.5)])
    S.wall('wall', X, -Z, X, Z, 0, H, (0, 0), holes=[(BD[0] + Z, BD[1] + Z, 0, 2.5)])
    S.wall('sage', -X, Z, .4, Z, 0, H, (0, 0)), S.wall('wall', .4, Z, X, Z, 0, H, (0, 0), holes=[(KW[0] - .4, KW[1] - .4, 1.15, 2.35)])
    S.wall('wall', -X, -Z, X, -Z, 0, H, (0, 0), holes=[(X - .5, X + .5, 0, 2.15)])
    reveal(S, 'ceil', -X, W1[0], -X, W1[1], .55, 2.6, (-1, 0), .22), reveal(S, 'ceil', -X, W2[0], -X, W2[1], .85, 2.5, (-1, 0), .22), reveal(S, 'ceil', X, BD[0], X, BD[1], 0, 2.5, (1, 0), .22), reveal(S, 'ceil', KW[0], Z, KW[1], Z, 1.15, 2.35, (0, 1), .22)
    window(S, -X - .14, W1[0], -X - .14, W1[1], .55, 2.6, (1, 0), frame='white', nx=3, ny=1, sill='oak'), window(S, -X - .14, W2[0], -X - .14, W2[1], .85, 2.5, (1, 0), frame='white', nx=3, ny=1, sill='oak')
    window(S, X + .14, BD[0], X + .14, BD[1], 0, 2.5, (-1, 0), frame='white', nx=2, ny=1), window(S, KW[0], Z + .14, KW[1], Z + .14, 1.15, 2.35, (0, -1), frame='white', nx=2, ny=1, sill='stone')
    # balcony outside: boards, rail with lamps, plants
    S.floor('oak', X + .2, X + 2.2, -2.2, 2.7, -.02), rail(S, [(X + 2.15, -2.2), (X + 2.15, 2.7)], 0, 1.0, 'black', 'black')
    for q in (-1.7, 2.2):
        S.prop('plantbush', X + 1.6, q, q * 50, s=1.1)
    S.bulbs([(X + 2.15, 1.15 + .12 * math.sin(i * 1.3), -2.1 + i * .43) for i in range(12)], .22)
    S.point(X + 1.4, 1.9, .3, 14, WARM)
    for z0, z1, h1, d in ((W1[0], W1[1], 2.74, .1), (W2[0], W2[1], 2.64, .1)):
        for s, zc in ((-1, z0 - .22), (1, z1 + .22)):
            S.curtain('linen', -X + d, zc - .3, -X + d, zc + .3, .03, h1, folds=5, depth=.05, face=(0, zc), tint='#e8dcc8')
        S.tube('brass', [(-X + d, h1 + .02, z0 - .6), (-X + d, h1 + .02, z1 + .6)], .018, 8)
    for zc in (BD[0] - .3, BD[1] + .3):
        S.curtain('linen', X - .1, zc - .26, X - .1, zc + .26, .03, 2.66, folds=5, depth=.05, face=(0, zc), tint='#e8dcc8')
    S.tube('brass', [(X - .1, 2.68, BD[0] - .7), (X - .1, 2.68, BD[1] + .7)], .018, 8)
    for p in ([(-X, -Z), (-.6, -Z)], [(.6, -Z), (X, -Z)], [(X, -Z), (X, BD[0])], [(X, BD[1]), (X, 3)], [(1.4, Z), (-X, Z)], [(-X, Z), (-X, -Z)]):
        trim(S, 'white', p, 0, .12, .02)
    for x in (-4.6, -1.4, 1.8, 5.0):
        S.box('oak', x, H - .16, 0, .16, .16, 2 * Z, top=False, bottom=True, turn=True)

    # ---- living room: television beside the fireplace, on the sage wall
    rug(S, -3.4, 3.3, 4.6, 3.3, '#d8c8ae', '#a2563c', inner='#e3d6bf')
    S.box('brick', -5.9, 0, 5.72, 1.7, H, .56), S.solid(-6.8, -5.0, 5.35, Z)
    S.box('black', -5.9, .32, 5.43, .95, .72, .03, bottom=True), S.box('oak', -5.9, 1.25, 5.5, 1.9, .09, .5, bottom=True, bevel=.01), S.box('stone', -5.9, 0, 5.3, 1.8, .06, .4)
    S.effect('flame', -5.9, .36, 5.38, .62, .5, t=2), S.effect('flame', -5.75, .36, 5.375, .4, .36, t=5), S.point(-5.9, .7, 5.2, 26, '#ff8a3a', r=.15), S.effect('glow', -5.9, .55, 5.3, 1.5, c='#ff8a3a')
    for q in (-.18, .05, .22):
        S.tube('walnut', [(-6.15 + q * .3, .37 + abs(q) * .2, 5.37), (-5.6 + q * .3, .4, 5.4)], .045, 7)
    S.prop('candleholders', -6.3, 5.5, 0, 1.34, s=.7), S.prop('clockmantel', -5.9, 5.52, 180, 1.34, s=.7), S.prop('vase3', -5.35, 5.5, 0, 1.34, s=.8)
    painting(S, 'bedroom', -5.9, 2.2, 5.43, .72, 180, 'oak', border=.05)
    S.prop('cabinet_modern', -3.0, 5.66, 180, s=1.1), S.solid(-4.5, -1.6, 5.35, Z)
    S.prop('tv', -3.0, 5.72, 180, .77, s=1.15), led(S, -3.0, .77 + .57, 5.66, 1.58, .85, 180, 2, 22, t=8, light='#9ab0e0', level=.5)
    S.prop('console', -2.0, 5.6, 180, .77), S.prop('plantsmall', -4.15, 5.65, 0, .77, s=1.2), S.prop('books', -1.7, 5.7, 180, .77, s=.8)
    S.prop('sofatan', -3.4, 1.42, 0, s=1.42), S.solid(-4.85, -1.95, .75, 1.15), S.cushion('s', .5)
    S.prop('pillows', -4.45, 1.35, 10, .5, s=.75)
    S.patch('linen', [[(-2.6 + u, y, z) for u in np.linspace(0, .7, 5)] for y, z in ((.3, 2.02), (.55, 1.98), (.6, 1.4), (1.12, 1.0), (1.14, .86), (.6, .8))], out=(-2.2, .3, 1.3), smooth=True, tint='#b5653f')
    S.prop('coffeetable2', -3.4, 3.25, 90, s=1.0), S.solid_box(-3.4, 3.25, 1.15, .6)
    S.prop('teaset', -3.6, 3.25, 20, .41), S.prop('books', -2.98, 3.2, 100, .41, s=.6), S.prop('gamepad', -3.25, 3.4, 40, .41)
    S.seats('a1', 'modernarm', .05, top=.43), S.seats('a2', 'midlounge', .05, top=.42)
    S.prop('floorlamp1', -1.35, 4.6, 0), S.point(-1.35, 1.35, 4.6, 26, WARM, r=.16), S.solid_box(-1.35, 4.6, .35, .35)
    S.prop('floorlamp3', -5.35, .65, 0), S.point(-5.35, 1.45, .65, 26, WARM, r=.15), S.solid_box(-5.35, .65, .3, .3)
    S.prop('beanbag', -.9, 1.7, 250, s=.8), S.solid_box(-.9, 1.7, .5, .5)
    S.prop('monstera', -6.4, 4.85, 30, s=1.1), S.solid_box(-6.4, 4.85, .5, .5)

    # ---- kitchen
    S.solid(.7, X, 5.2, Z), S.solid(6.2, X, 2.8, Z)
    S.box('front', 3.1, .1, 5.66, 4.9, .78, .62), S.box('black', 3.1, 0, 5.7, 4.8, .1, .5), S.box('stone', 3.1, .88, 5.64, 5.0, .04, .68, bottom=True, bevel=.01)
    for i in range(7):
        x = .98 + i * .7
        S.box('front', x, .14, 5.34, .66, .7, .02), S.box('brass', x, .74, 5.31, .3, .018, .025, bottom=True)
    S.wall('tile', .66, Z - .012, 6.9, Z - .012, .92, 1.15, (3, 0)), S.wall('tile', .66, Z - .012, KW[0], Z - .012, 1.15, 1.6, (3, 0)), S.wall('tile', KW[1], Z - .012, 6.9, Z - .012, 1.15, 1.6, (3, 0))
    for y in (1.6, 2.05):
        S.box('oak', 1.85, y, 5.83, 2.5, .04, .3, bottom=True)
        for i, x in enumerate(np.arange(.8, 3.0, .36)):
            S.prop(['cup', 'bowl', 'vase2', 'brasspot', 'cup', 'plantsmall', 'enamelpot'][(i + (y > 2) * 3) % 7], x, 5.83, 180, y + .04, s=[1.2, .8, .7, .7, 1.2, .8, .8][(i + (y > 2) * 3) % 7])
    S.area(1.85, 1.58, 5.8, 2.4, .1, 9, WARM), glow(S, 1.85, 1.585, 5.72, 2.3, .012, .02, WARM, 4)
    S.box('black', 1.7, .925, 5.62, .62, .012, .5), S.prop('enamelpot', 1.55, 5.7, 0, .935)
    S.box('steel', 4.3, .915, 5.62, .6, .012, .42), S.tube('steel', [(4.3, .92, 5.85), (4.3, 1.2, 5.85), (4.3, 1.26, 5.78), (4.3, 1.2, 5.66)], .014, 8)
    S.prop('cuttingboard', 2.5, 5.6, 10, .925), S.prop('microwave', 5.9, 5.65, 180, .92), S.prop('plantsmall', 3.6, 5.85, 0, 1.17), S.prop('plantsmall', 5.0, 5.85, 60, 1.17)
    S.box('front', 6.62, 0, 4.7, .7, 2.3, .8), S.prop('fridge', 6.52, 3.7, -90, s=1.05), S.box('front', 6.62, 0, 4.25, .7, 2.3, .06), S.box('front', 6.62, 2.0, 3.7, .7, .3, 1.05, bottom=True), S.box('front', 6.62, 0, 3.2, .7, 2.3, .06)
    S.box('oak', 4.0, .1, 2.85, 2.7, .8, .72), S.box('stone', 4.0, .9, 2.72, 3.0, .05, 1.08, bottom=True, bevel=.012), S.box('black', 4.0, 0, 2.9, 2.6, .1, .6), S.solid(2.55, 5.45, 2.35, 3.2)
    S.occluder(4, 2.8, 2.8, .9, 0, .95)
    S.seats('k', 'stoolb', .02, top=.8, s=.92)
    S.cushion('k', .73)
    S.prop('bowl', 4.0, 2.75, 0, .95, s=1.3), S.prop('apple', 3.94, 2.75, 0, 1.0), S.prop('apple', 4.07, 2.79, 90, 1.0), S.prop('bananas', 4.0, 2.68, 40, 1.02), S.prop('produce', 5.0, 2.8, 200, .95, s=.6), S.prop('carrotcake', 3.1, 2.8, 0, .95)
    for x in (3.1, 4.0, 4.9):
        pendant(S, 'pendant1', x, 2.72, 1.72, .95, 26, WARM, ceiling=H, s=.72)
    for x in (1.2, 5.9):
        downlight(S, x, 4.3, H, 34, '#ffe2bd')

    # ---- dining by the balcony door
    x, z = 4.2, -2.6
    rug(S, x, z, 3.5, 3.0, '#8fa39a', '#e8dcc4', inner='#9db0a6')
    S.box('oak', x, .71, z, 1.85, .05, .98, bottom=True, bevel=.012)
    for a in (-1, 1):
        for b in (-1, 1):
            S.tube('oak', [(x + a * .82, 0, z + b * .4), (x + a * .76, .72, z + b * .36)], .028, 8)
    S.solid_box(x, z, 1.75, .9)
    S.seats('d', 'bistrochair', .02, top=.47)
    S.prop('flowervase', x, z, 0, .76, s=.75), S.prop('placesetting', x - .45, z + .1, 10, .76), S.prop('teaset', x + .5, z - .1, 190, .76), S.prop('carrotcake', x + .25, z + .25, 0, .76)
    pendant(S, 'pendantring', x, z, 1.8, 1.1, 60, WARM, ceiling=H, s=.72, spot=False)
    S.prop('cabinet_vintage', 5.4, -5.62, 0, s=.95), S.solid(4.4, 6.4, -Z, -5.25)
    painting(S, 'apples', 2.9, 1.65, -Z + .02, .8, 0, 'oak'), painting(S, 'canvas3', X - .02, 1.65, -3.2, 1.0, -90, 'oak', w=.68), painting(S, 'canvas1', X - .02, 1.65, -4.2, 1.0, -90, 'oak', w=.68)
    S.prop('pachira', 6.4, -1.75, 0, s=.95), S.solid_box(6.4, -1.75, .5, .5)

    # ---- games corner
    x, z = -4.4, -3.3
    rug(S, x, z, 3.2, 3.0, '#7a3f34', '#d8c29c', inner='#87493c')
    S.prop('table_round1', x, z, 0, s=1.05), S.solid_box(x, z, .95, .95), S.prop('chess', x, z, 0, .8, s=.95), S.prop('cup', x + .38, z - .2, 0, .8), S.prop('cup', x - .36, z + .25, 90, .8)
    S.seats('game', 'tubchair', .1, top=.45, s=.94)
    pendant(S, 'pendantglobe', x, z, 1.8, .95, 40, WARM, ceiling=H, s=.8)
    S.prop('bookcase1', -4.2, -5.76, 0), S.prop('bookcase2', -6.1, -5.72, 0, s=1.1), S.solid(-6.8, -3.1, -Z, -5.45)
    S.prop('floorlamp2', -2.5, -5.5, 0), S.point(-2.5, 1.45, -5.5, 24, WARM, r=.15), S.solid_box(-2.5, -5.5, .3, .3)
    S.prop('plantbush', -6.4, -1.1, 0, s=1.1), S.solid_box(-6.4, -1.1, .5, .5)
    S.bulbs([(-X + .06, 2.72 + .05 * math.sin(i), -5.4 + i * .38) for i in range(11)], .18)

    # ---- front door, coats, shoes, mirror
    S.box('walnut', 0, 0, -Z - .1, 1.0, 2.15, .06), panels(S, 'walnut', -.45, -Z - .07, .45, -Z - .07, .15, .95, (0, 1), 1, m=.05, w=.05, d=.02), panels(S, 'walnut', -.45, -Z - .07, .45, -Z - .07, 1.1, 2.0, (0, 1), 1, m=.05, w=.05, d=.02)
    for s in (-1, 1):
        S.box('white', s * .56, 0, -Z + .02, .12, 2.2, .05)
    S.box('white', 0, 2.2, -Z + .02, 1.24, .12, .05, bottom=True), S.tube('brass', [(.38, 1.0, -Z - .02), (.28, 1.0, -Z - .02)], .014, 6)
    S.box('linen', 0, 0, -5.3, 1.1, .012, .7, tint='#6a5a48')
    S.prop('shoerack', 1.45, -5.75, 0), S.solid(1.0, 1.9, -Z, -5.5), S.prop('mirror', 1.45, -Z + .03, 0, 1.6, s=.8), S.box('oak', -1.35, 1.7, -Z + .03, .9, .09, .04, bottom=True)
    for i, c in enumerate(('#5a6b5c', '#b5653f', '#2f3a4a')):
        S.lathe('linen', -1.65 + i * .3, .85, -Z + .13, [(.13, 0), (.12, .4), (.09, .72), (.03, .84), (.001, .85)], 10, tint=c)
    for x, z in ((0, -4.4), (0, 0)):
        downlight(S, x, z, H, 38, '#ffe2bd')
    S.prop('ceilingfan', -1.4 - 1.6, 3.0, 20, H - .02, s=.9)
    return S
