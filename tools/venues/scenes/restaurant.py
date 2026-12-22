"""Restaurant: terracotta plaster and oak, big arched windows on an evening harbour, green velvet booths, white tablecloths under low brass lamps, an open kitchen with a wood oven,
a glazed private room with one long table, a wall of wine."""
from common import *
from wedding_registry_office import arch_window

WARM = '#ffca8a'


def build(layouts):
    S = Scene('restaurant', layouts)
    X, Z, H = 11, 10, 4.6
    S.room = [-X, X, 0, H, -Z, Z]
    S.size, S.key, S.grid, S.wb = 1536, .62, 1.4, .6
    S.envat = [-1, 1.9, -1]
    metals(S)
    S.mat('floor', 'patio', 3.2, gloss=.4, rough=.25, tint='#e8c3a2')
    S.mat('wood', 'oak', 1.6, gloss=.35, rough=.3, tint='#c79a6b')
    S.mat('dark', 'walnut', 1.4, gloss=.45, rough=.25)
    S.mat('plaster', 'plaster', 2.6, tint='#e2b48e')
    S.mat('cream', 'plaster', 2.6, tint='#efe3cf')
    S.mat('brick', 'brick', 2.2, tint='#e6c0a0')
    S.mat('tile', 'tilewhite', 1.2, gloss=.7, rough=.12)
    S.mat('green', 'tilelong', .9, gloss=.7, rough=.12, tint='#4f7a5e')
    S.mat('stone', 'marblewhite', 1.8, gloss=.8, rough=.1)
    S.mat('velvet', 'fabric', .6, tint='#ffffff')
    S.mat('linen', tint='#f7f1e6', density=.9)
    S.sky = dict(name='harbour', turn=.13, strength=1.0, gain=1.15, max=30, light=(1, .88, .76))
    S.sun = dict(dir=(-.85, .32, -.25), w=6, c=(1, .74, .5), angle=1.0)

    KZ = 7.4  # the kitchen lies behind this line
    S.floor('floor', -X, X, -Z, Z)
    S.floor('cream', -X, X, -Z, Z, H, up=False)
    for x in np.arange(-9.6, 10, 2.4):
        S.box('wood', x, H - .3, 0, .22, .3, 2 * Z, top=False, bottom=True, turn=True)
    # west wall: arched windows
    ws, ww, y0, y1 = [-6.6, -3.4, -.2, 3.0], 2.3, .75, 3.7
    S.wall('plaster', -X, -Z, -X, Z, 0, H, (0, 0), holes=[(z + Z - ww / 2, z + Z + ww / 2, y0, y1) for z in ws])
    for z in ws:
        reveal(S, 'cream', -X, z - ww / 2, -X, z + ww / 2, y0, y1, (-1, 0), .24)
        ys = arch_window(S, -X - .16, z, ww, y0, y1, 1, frame='black')
        a = np.linspace(0, math.pi / 2, 9)
        for s in (-1, 1):
            S.patch('plaster', [[(-X + .001, y1, z + s * ww / 2 * math.cos(t)) for t in a], [(-X + .001, ys + ww / 2 * math.sin(t), z + s * ww / 2 * math.cos(t)) for t in a]], out=(-X - 2, 3, z))
        S.box('wood', -X + .1, y0 - .05, z, .34, .05, ww + .2, bottom=True)
        S.prop('plantsmall', -X + .1, z - .8, z * 40, y0), S.prop('vase2', -X + .08, z + .85, 0, y0, s=.8)
    S.wall('plaster', X, -Z, X, Z, 0, H, (0, 0))
    S.wall('brick', -X, -Z, X, -Z, 0, H, (0, 0), holes=[(X - 1.5, X + 1.5, 0, 2.9), (2.2, 6.4, .6, 3.0)])
    S.wall('green', -X, Z, X, Z, 0, H, (0, 0))
    for p in ([(-X, -Z), (-1.5, -Z)], [(1.5, -Z), (X, -Z)], [(X, -Z), (X, Z)], [(-X, Z), (-X, -Z)]):
        trim(S, 'dark', p, 0, .16, .03)
    window(S, -1.5, -Z - .14, 1.5, -Z - .14, 0, 2.9, (0, 1), nx=2, ny=3)
    window(S, -8.8, -Z - .14, -4.6, -Z - .14, .6, 3.0, (0, 1), nx=4, ny=2, sill='wood')
    reveal(S, 'cream', -1.5, -Z, 1.5, -Z, 0, 2.9, (0, -1), .22), reveal(S, 'cream', -8.8, -Z, -4.6, -Z, .6, 3.0, (0, -1), .22)
    for s in (-1, 1):
        S.tube('brass', [(s * .09, .95, -Z - .05), (s * .09, 1.55, -Z - .05)], .018, 8)
        S.prop('tree_ficus', s * 2.35, -9.3, s * 40, .35, s=.62), S.cyl('dark', s * 2.35, 0, -9.3, .28, .46, 18), S.solid_box(s * 2.35, -9.3, .6, .6)
        S.prop('sconce3', s * 1.85, -Z + .02, 0, 2.2, s=1.2), S.point(s * 1.85, 2.45, -Z + .3, 9, WARM)
    S.box('carpet' if 'carpet' in S.mats else 'velvet', 0, 0, -8.9, 2.4, .012, 1.5, tint='#4a2a20')

    # host stand
    S.box('dark', 1.6, 0, -7.5, 1.05, 1.08, .5, bevel=.02), S.box('stone', 1.6, 1.08, -7.5, 1.2, .04, .62, bottom=True), S.solid_box(1.6, -7.5, 1.1, .55)
    panels(S, 'brass', 1.1, -7.24, 2.1, -7.24, .15, .95, (0, 1), 2, m=.05, w=.015, d=.012)
    S.prop('flowervase', 1.95, -7.5, 0, 1.12), S.prop('binder', 1.45, -7.45, 0, 1.12, s=1.3), S.prop('lantern', 1.2, -7.5, 30, 1.12, s=.9)

    # booths by the windows
    G = '#2f5a48'
    for i, z in enumerate(ws):
        for s in (-1, 1):
            booth(S, -9.78, z + s * 1.22, 1.72, 0 if s < 0 else 180, 'velvet', G, seat=.46, back=1.12, d=.5, wood='dark', solid=False, parts=2)
            S.solid(-10.7, -8.9, min(z + s * 1.02, z + s * 1.36), max(z + s * 1.02, z + s * 1.36))
        S.box('stone', -9.72, .72, z, 1.6, .04, .82, bottom=True, bevel=.012), S.box('dark', -9.72, .68, z, 1.5, .04, .72, bottom=True)
        S.cyl('black', -9.72, 0, z, .05, .7, 10, top=False), S.cyl('black', -9.72, 0, z, .3, .025, 20)
        S.solid_box(-9.72, z, 1.4, .6)
        S.prop('candelabra' if i % 2 else 'flowervase', -9.72, z, 90, .76, s=.75)
        for x in (-10.15, -9.4):
            for s in (-1, 1):
                S.disc('gloss', x, .772, z + s * .24, .125, 20, tint='#ffffff'), S.disc('gloss', x, .776, z + s * .24, .08, 16, tint='#f2ece0')
                S.prop('wineglass', x + .16, z + s * .12, 0, .76)
        S.prop('pizza' if i % 2 == 0 else 'sushi', -9.72 + .02, z - .02 + (.0), 20, .79, s=.8) if i in (0, 3) else None
        pendant(S, 'pendant1', -9.72, z, 1.85, .95, 52, WARM, ceiling=H, s=.85)
    S.cushion('booth', .47)

    # round tables with cloths
    for i, (x, z) in enumerate(((-4.7, -4.4), (-4.7, -.4), (-3.6, 3.4), (2.7, -2.4), (2.7, 2.0))):
        a = np.linspace(0, 2 * math.pi, 49)
        k = 1 + .05 * np.sin(a * 12)
        S.patch('linen', [[(x + r_ * q * math.sin(t), y, z + r_ * q * math.cos(t)) for t, q in zip(a, kk)] for r_, y, kk in ((.6, .32, k), (.585, .6, 1 + (k - 1) * .5), (.57, .745, k * 0 + 1), (.555, .76, k * 0 + 1))], out=(x, .5, z), smooth=True)
        S.disc('linen', x, .76, z, .556, 40)
        S.cyl('dark', x, 0, z, .3, .34, 20)
        S.solid_box(x, z, .95, .95)
        S.prop('flowervase' if i % 2 == 0 else 'candelabra', x, z, i * 60, .76, s=.62)
        for q in range(4):
            t = math.pi / 4 + q * math.pi / 2
            S.disc('gloss', x + .37 * math.sin(t), .765, z + .37 * math.cos(t), .125, 20, tint='#ffffff'), S.disc('gloss', x + .37 * math.sin(t), .769, z + .37 * math.cos(t), .08, 16, tint='#efe8da')
            S.prop('wineglass', x + .28 * math.sin(t + .55), z + .28 * math.cos(t + .55), 0, .76)
        pendant(S, 'pendantglobe', x, z, 1.95, .95, 60, WARM, ceiling=H, s=.95)
    for q in 'abcde':
        S.seats(q + '-', 'tubchair', .1, top=.45, s=.95)

    # card table and the wine wall
    x, z = 7.6, -5.6
    rug(S, x, z, 3.6, 3.4, '#6b2a2a', '#d8c29a', inner='#7a3430')
    S.prop('table_round1', x, z, 0), S.solid_box(x, z, .95, .95), S.prop('backgammon', x, z, 20, .762, s=.9)
    S.seats('game', 'leatherchair', .1, top=.46, s=.8)
    pendant(S, 'pendant3', x, z, 1.95, 1.3, 60, WARM, ceiling=H, s=.75)
    S.box('dark', X - .2, 0, -5.4, .4, 3.3, 7.0, top=True, bevel=0)
    for y in np.arange(.3, 3.2, .42):
        S.box('black', X - .41, y, -5.4, .02, .02, 6.8, bottom=True)
        for zz in np.arange(-8.55, -2.2, .72):
            S.prop('winebottles', X - .4, zz, -90, y + .02)
    for zz in np.linspace(-8.8, -2.0, 5):
        S.box('brass', X - .42, .1, zz, .04, 3.15, .05)
    glow(S, X - .42, 3.27, -5.4, .03, .03, 6.9, WARM, 4), S.area(X - .7, 3.35, -5.4, .1, 6.6, 55, WARM, to=(.3, -1, 0))
    S.solid(X - .5, X, -8.95, -1.85)
    for zz in (-8.9,):
        S.prop('winebarrel', 9.4, zz, 0), S.prop('winebarrel', 8.4, zz, 60), S.solid(7.9, 9.9, -9.4, -8.4)
        S.prop('goldvase', 9.4, zz, 0, .9, s=.7), S.prop('bottleset', 8.4, zz, 20, .9)

    # private dining room: glass and dark frames
    rx, rz = 5.9, 1.6
    for zz in np.arange(rz, KZ - .01, 1.16):
        S.box('dark', rx, 0, zz, .1, H - .3, .1, top=False)
    for xx in np.arange(rx, X, 1.275):
        S.box('dark', xx, 0, rz, .1, H - .3, .1, top=False) if not 7.7 < xx < 8.9 else None
    for y in (.0, .9, 2.6, H - .5):
        S.box('dark', rx, y, (rz + KZ) / 2, .08, .08, KZ - rz, bottom=True)
        if y > 2:
            S.box('dark', (rx + X) / 2, y, rz, X - rx, .08, .08, bottom=True)
        else:
            S.box('dark', (rx + 7.7) / 2, y, rz, 7.7 - rx, .08, .08, bottom=True), S.box('dark', (9.2 + X) / 2, y, rz, X - 9.2, .08, .08, bottom=True)
    S.box('dark', 7.7, 0, rz, .1, H - .3, .1, top=False), S.box('dark', 9.2, 0, rz, .1, H - .3, .1, top=False)
    S.quad('glass', (rx, 0, rz), (rx, 0, KZ), (rx, 2.6, KZ), (rx, 2.6, rz), alpha=.1), S.quad('glass', (rx, 0, rz), (7.7, 0, rz), (7.7, 2.6, rz), (rx, 2.6, rz), alpha=.1), S.quad('glass', (9.2, 0, rz), (X, 0, rz), (X, 2.6, rz), (9.2, 2.6, rz), alpha=.1)
    S.solid(rx - .08, rx + .08, rz, KZ), S.solid(rx, 7.75, rz - .08, rz + .08), S.solid(9.15, X, rz - .08, rz + .08)
    x, z = 8.4, 4.8
    rug(S, x, z, 3.6, 5.2, '#23413a', '#cdb98c', inner='#2a4d44')
    S.box('dark', x, .69, z, 1.12, .07, 4.3, bottom=True, bevel=.015)
    for s in (-1, 1):
        S.box('dark', x, 0, z + s * 1.5, .7, .69, .1), S.box('brass', x, .05, z + s * 1.5, .74, .03, .13)
    S.solid_box(x, z, 1.0, 4.2)
    S.box('linen', x, .762, z, .36, .004, 4.1)
    for q in (-1.2, 0, 1.2):
        S.prop('candelabra', x, z + q, 90, .765, s=.8), S.effect('glow', x, 1.25, z + q, .4, c='#ffca86')
    for q in (-.6, .6):
        S.prop('flowervase', x, z + q, q * 80, .765, s=.6)
    for i in range(4):
        for s in (-1, 1):
            S.disc('gloss', x + s * .36, .766, z - 1.5 + i, .13, 20, tint='#ffffff'), S.disc('gold', x + s * .36, .7645, z - 1.5 + i, .145, 20)
            S.prop('wineglass', x + s * .24, z - 1.5 + i + .2, 0, .762)
    S.seats('p-', 'greenchair', .05, top=.48)
    for q in (-1.1, 1.1):
        chandelier(S, 'chandelierwheel', x, z + q, H - .3, 60, WARM, s=.62)
    painting(S, 'jatte', X - .02, 2.2, 3.4, 1.35, -90, 'gold', border=.08), painting(S, 'stacks', X - .02, 2.2, 6.0, 1.1, -90, 'gold', border=.08)
    for zz in (3.4, 6.0):
        S.spot(X - 1.3, 4.0, zz, X, 2.1, zz, 26, WARM, 55, .8)

    # open kitchen
    S.box('green', 0, 0, KZ - .35, 10.4, 1.05, .16), S.box('stone', 0, 1.05, KZ - .28, 10.6, .05, .75, bottom=True, bevel=.015)
    glow(S, 0, 1.0, KZ - .64, 10.4, .025, .015, WARM, 4), S.area(0, .95, KZ - .7, 10, .1, 26, WARM)
    S.solid(-5.4, 5.85, KZ - .5, Z), S.occluder(0, KZ - .25, 10.4, .6, 0, 1.1)
    S.solid(-X, -5.3, 7.2, Z)
    S.seats('bar', 'barstool', .02, top=.76)
    S.box('dark', 0, 2.55, KZ - .2, 10.6, .12, .5, bottom=True)
    for xx in (-5.2, 0, 5.2):
        S.box('black', xx, 2.67, KZ - .2, .04, H - 2.67 - .3, .04, top=False)
    for xx in np.arange(-4.6, 4.8, 1.02):
        S.prop('wineglass', xx, KZ - .2, 0, 2.68, s=1.1), S.prop('bottleset', xx + .45, KZ - .15, xx * 60, 2.67)
    for xx in (-4.2, -2.1, 0, 2.1, 4.2):
        S.prop('pendant1', xx, KZ - .28, 0, 2.55, s=.62), S.spot(xx, 1.95, KZ - .28, xx, 0, KZ - .28, 40, WARM, 110, .8)
    for xx, m, s_ in ((-4.4, 'pizza', 1), (-3.6, 'pizza', 1), (3.6, 'sushi', 1), (4.5, 'burger', 1.3), (2.6, 'placesetting', 1), (-2.4, 'cuttingboard', 1), (-1.2, 'placesetting', 1)):
        S.disc('gloss', xx, 1.104, KZ - .22, .2, 24, tint='#ffffff') if m in ('pizza', 'burger') else None
        S.prop(m, xx, KZ - .22, xx * 30, 1.108, s=s_)
    # back line: range with hood, worktops, shelves, wood oven
    S.box('steel', -1.8, 0, 9.55, 6.6, .9, .8), S.box('steel', -1.8, .9, 9.55, 6.7, .04, .86, bottom=True)
    for xx in np.arange(-4.6, 1.2, .82):
        S.box('steel', xx, .12, 9.14, .74, .7, .02), S.box('black', xx, .74, 9.12, .5, .025, .03, bottom=True)
    for xx in (-3.6, -2.7):
        S.prop('electricstove', xx, 9.4, 180, s=1.02), S.prop('hood', xx, 9.6, 180, 1.95, s=1.1)
        S.point(xx, 1.85, 9.4, 14, '#fff0dc')
        S.prop('enamelpot', xx - .1, 9.35, 0, .94), S.prop('brasspot', xx + .15, 9.6, 0, .94, s=.8)
    for y in (1.55, 2.05):
        S.box('wood', .2, y, 9.78, 2.6, .04, .34, bottom=True)
        for i, xx in enumerate(np.arange(-.9, 1.4, .38)):
            S.prop(['brasspot', 'vase2', 'bowl', 'enamelpot', 'teaset', 'vase1'][(i + int(y * 10)) % 6], xx, 9.78, 180, y + .04, s=.8)
    S.area(.2, 2.6, 9.5, 2.6, .2, 40, '#fff0dc')
    S.prop('pans', -.2, 9.45, 180, .94, s=.8), S.prop('produce', .8, 9.45, 160, .94)
    # the wood oven: a tiled dome with a brick mouth and a fire
    ox, oz = 3.8, 9.3
    S.box('brick', ox, 0, oz, 2.4, 1.0, 1.4), S.box('stone', ox, 1.0, oz, 2.5, .06, 1.5, bottom=True)
    S.lathe('green', ox, 1.06, oz + .1, [(1.05, 0), (1.03, .3), (.9, .62), (.65, .87), (.3, 1.02), (.001, 1.06)], 28)
    S.cyl('black', ox, 2.05, oz + .1, .14, H - 2.05, 14, top=False)
    a = np.linspace(0, math.pi, 13)
    S.tube('brick', np.stack([ox + .4 * np.cos(a), 1.06 + .42 * np.sin(a), np.full(13, oz - 1.0)], 1), .08, 6)
    S.patch('black', [[(ox + .37 * math.cos(t), 1.07, oz - .985) for t in a], [(ox + .37 * math.cos(t), 1.07 + .4 * math.sin(t), oz - .985) for t in a]], out=(ox, 1.2, oz))
    S.effect('flame', ox, 1.08, oz - 1.0, .5, .32, t=1), S.point(ox, 1.3, oz - 1.15, 22, '#ff8a3a', r=.12), S.effect('glow', ox, 1.22, oz - 1.05, .9, c='#ff9a4a')
    for xx in (2.2, -5.0):
        S.prop('shelfsteel' if xx < 0 else 'fridge', xx if xx > 0 else -5.6, 9.55, 180)
    for xx in np.arange(-10.2, -6.4, 1.3):
        S.prop(['shelfsteel', 'fridge', 'cabinetdrawer'][int((xx + 10.2) / 1.3) % 3], xx, 9.5, 180)
    S.box('dark', -7.9, 0, 7.3, 6.2, 1.1, .12), S.box('dark', -7.9, 1.1, 7.3, 6.3, .05, .3, bottom=True)
    planter(S, -8.2, 7.05, 4.4, .36, .5, 0, 'dark', ['fern', 'calathea', 'anthurium'], solid=True, s=.7, gap=.55)
    for xx in (-9, -7, -4, -1, 2):
        downlight(S, xx, 8.6, H, 70, '#fff2e0')

    # a planted divider with a service sideboard in the middle of the room, rugs under the round tables
    planter(S, -.95, 1.0, .5, 2.6, .62, 0, 'dark', ['plantbush', 'fern', 'monstera'], solid=True, s=.7, gap=.5)
    S.box('dark', -.95, 0, -2.6, .6, .92, 1.7, bevel=.01), S.box('stone', -.95, .92, -2.6, .68, .04, 1.8, bottom=True), S.solid_box(-.95, -2.6, .62, 1.75)
    S.prop('bottleset', -.95, -3.1, 90, .96), S.prop('flowervase', -.95, -2.3, 30, .96, s=1.1), S.prop('candleholders', -.95, -1.95, 0, .96, s=.8)
    for x, z in ((-4.7, -4.4), (-4.7, -.4), (-3.6, 3.4), (2.7, -2.4), (2.7, 2.0)):
        rug(S, x, z, 2.9, 2.9, '#75402e', '#d9bd92', inner='#87503a')
    # pictures, plants, sideboard
    painting(S, 'sisters', 4.6, 2.2, -Z + .02, 1.3, 0, 'brass'), S.spot(4.6, 4.0, -8.9, 4.6, 2.2, -Z, 30, WARM, 50, .8)
    S.prop('cabinet_vintage', 6.6, -9.62, 0), S.solid(5.6, 7.6, -Z, -9.25)
    for x, z in ((-10.4, -9.4), (-10.4, 5.9), (5.3, .9), (-1.0, 5.0 - 10.2)):
        if z > -5.3 and z < -5 and x == -1.0:
            continue
        S.prop('tree_ficus', x, z, x * 30, .35, s=.68), S.cyl('dark', x, 0, z, .3, .48, 18), S.solid_box(x, z, .62, .62)
    for x, z in ((-1, -6.8), (-1, 0), (0, 3.8), (6.6, -1.2), (9, -1.4)):
        downlight(S, x, z, H, 65, WARM)
    return S
