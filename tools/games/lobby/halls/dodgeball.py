"""Yakan Top: the changing room beside the court, one half blue, one half red, lemon lamps. The ball over the rack bounces in the app."""
TILES.update(sheet(['parquet', 'tiles', 'wall', 'metal', 'blueban', 'redban', 'bluepad', 'redpad', 'ceil', 'truss', 'paint', 'locker', 'wood', 'lemonban', 'leaf', 'white']))
GLOWS.update(sheet(['flying', 'bluesign', 'redsign', 'lemonball', 'whiteball', 'arrows', 'score', 'amber', 'plain']))
TILE_PIC, GLOW_PIC = f'{ASSETS}/dodgeball/lobby_tiles.jpg', f'{ASSETS}/dodgeball/lobby_glow.jpg'; AIR = ((.72, .8, 1), .24); GLOW = 5.0
BLUE, RED, LEMON, STEEL = (.25, .56, 1), (1, .3, .36), (1, .88, .28), (.85, .95, 1.3); BT, RT = (.09, .30, 1.2), (1.25, .10, .17); Q, D0, D1 = L['STAND'], L['DOOR']['from'], L['DOOR']['to']; MID = XW / 2
side = lambda x: x < MID; tint = lambda x: BT if side(x) else RT; lamp_ = lambda x: BLUE if side(x) else RED

# ---- floor: parquet with the lines of a court, painted halves around the rack
floor(lambda x, z: ('parquet', quarter(x, z), (1.3, 1.22, 1.15)))
o = (Q['x'], 0, Q['z'])
lathe('solid', [(2.7, .008), (.9, .008)], o, 'white', BT, 40, math.pi, math.tau); lathe('solid', [(2.7, .008), (.9, .008)], o, 'white', RT, 40, 0, math.pi); disc('solid', (o[0], .011, o[2]), 2.78, 'white', (1.5, 1.5, 1.5), 72, 2.68); disc('solid', (o[0], .011, o[2]), 1.62, 'white', (1.5, 1.5, 1.5), 60, 1.56)
W_ = (1.5, 1.5, 1.5)
def stripe(x0, z0, x1, z1, y=.010, t=W_): flat('solid', x0, z0, x1, z1, y, 'white', t)
stripe(MID - .04, .0, MID + .04, o[2] - 2.74); stripe(MID - .04, o[2] + 2.74, MID + .04, 8.7)
for x in (2.75, XW - 2.75): stripe(x - .04, 1.5, x + .04, 8.2)
for z in (1.46, 8.16): stripe(2.71, z, XW - 2.71, z + .08, .009)
for s in (-1, 1):
    for i in range(3): x = MID + s * (3.05 + i * .32); add('solid', [(x, .010, 7.35), (x + s * .16, .010, 7.35), (x + s * .36, .010, 7.6), (x + s * .16, .010, 7.85), (x, .010, 7.85), (x + s * .2, .010, 7.6)][:: -s], [(0, 1, 2, 5)[::1], (5, 2, 3, 4)] if s < 0 else [(0, 1, 2, 3), (0, 3, 4, 5)] if False else [(0, 1, 2, 3, 4, 5)], [at('white', .5, .5)] * 6, BT if s < 0 else RT)

# ---- walls: tiles below, padded stripe, steel panels above
for p, n in SIDES:
    col = (lambda t: tint(XW - t)) if p is front else (lambda t: tint(t)) if p is back else (lambda t, c=(BT if p is left else RT): c); lit = (lambda t: lamp_(XW - t)) if p is front else (lambda t: lamp_(t)) if p is back else (lambda t, c=(BLUE if p is left else RED): c)
    rows(p, n, [(0, .16, ['white'], (.2, .24, .44)), (.16, 1.5, ['tiles'], (1.2, 1.2, 1.25), 1), (1.72, 3.7, ['wall'], (1.15, 1.2, 1.35), 2), (3.7, H, ['wall'], (.7, .75, .95), 2)])
    for i in range(int(n)): panel(p, i, i + 1, 1.5, 1.72, 'white', col(i + .5), None, .012); shine(p, i, i + 1, 3.66, 3.71, 'plain', lit(i + .5), 1, .115)
    block(p, 0, n, 3.6, 3.76, .11, 'metal', (.4, .46, .8), .02, bottom=True); block(p, 0, n, .14, .2, .04, 'white', W_, .01)
def post(p, a, t, w=.36): block(p, a - w / 2, a + w / 2, 0, H, .24, 'metal', (.62, .7, 1.1), .04); block(p, a - w / 2 - .03, a + w / 2 + .03, .0, 1.5, .28, 'bluepad' if t == 'b' else 'redpad', (1.15, 1.15, 1.2), .05)
for p, q in ((back, ((.2, 'b'), (4.9, 'b'), (9.1, 'r'), (XW - .2, 'r'))), (front, ((.2, 'r'), (XW - .2, 'b')))): [post(p, a, t) for a, t in q]

# ---- the tunnel to the court: two leaves, a frame of light, arrows
m = (D0 + D1) / 2
for a in (D0, m): block(back, a + .02, a + 1.48, .02, 2.75, .06, 'metal', (.55, .62, 1.0), .02); shine(back, a + .42, a + 1.08, 1.5, 2.3, 'amber', (.9, .95, 1.0), .9, .066); [block(back, a + u, a + v, y0, y1, .085, 'metal', STEEL, .01, bottom=True) for u, v, y0, y1 in ((.36, 1.14, 1.44, 1.5), (.36, 1.14, 2.3, 2.36), (.36, .42, 1.5, 2.3), (1.08, 1.14, 1.5, 2.3))]; block(back, a + .1, a + 1.4, 1.02, 1.12, .12, 'white', (1.6, 1.35, .3), .02, bottom=True)
panel(back, D0 + .02, m - .02, .1, .8, 'bluepad', (1.1, 1.1, 1.2), (0, 0, 1, .5), .066); panel(back, m + .02, D1 - .02, .1, .8, 'redpad', (1.1, 1.1, 1.2), (0, 0, 1, .5), .066)
for a in (D0 - .22, D1): block(back, a, a + .22, 0, 2.95, .2, 'white', (1.3, 1.32, 1.45), .04)
block(back, D0 - .22, D1 + .22, 2.75, 3.05, .24, 'white', (1.3, 1.32, 1.45), .05, bottom=True); shine(back, m - .45, m + .45, 3.1, 3.58, 'flying', (1, 1, 1), 1.0, .06, (.04, .25, .96, .76))
for i in (-1, 1): quad('glow', [back(m + i * .85 + s * .28, y, .245) for s, y in ((-1, 2.8), (1, 2.8), (1, 3.0), (-1, 3.0))], 'arrows', (0, .2, 1, .8) if i < 0 else (1, .2, 0, .8), (1, .95, .5))
for a, n, g in ((2.4, 'blueban', 'bluesign'), (XW - 2.4, 'redban', 'redsign')): panel(back, a - 1.45, a + 1.45, 1.85, 3.5, n, (1.2, 1.2, 1.2), (0, 0, 1, 1), .03)
light('POINT', 16, (1, .92, .6), (m, 2.5, .9), shadow_soft_size=.3)

# ---- lockers in the colours of the halves, shirts over open ones, benches
for d, p, t, s in zip(L['LOCKERS'], (left, right), (BT, RT), (1, -1)):
    n = 11; w = (d['z1'] - d['z0']) / n; a0 = ZW - d['z1'] if p is left else d['z0']; block(p, a0, a0 + n * w, 0, .12, .62, 'metal', (.3, .34, .55), .01); block(p, a0 - .03, a0 + n * w + .03, d['top'], d['top'] + .08, .64, 'wood', (1.2, 1.1, 1.05), .02, bottom=True)
    for i in range(n):
        a = a0 + i * w
        if i % 4 == 1:  # an open place with a shirt
            for u in (a, a + w - .03): block(p, u, u + .03, .12, d['top'], .58, 'wood', (1.1, 1.0, .95), .008)
            panel(p, a, a + w, .12, d['top'], 'wood', (.6, .55, .52), None, .05); block(p, a, a + w, .5, .56, .56, 'wood', (1.2, 1.1, 1.05), .01, bottom=True); c = a + w / 2; Y0 = 1.02; h = lambda u, y: p(c + u, y, .34); add('solid', [h(-.13, Y0), h(.13, Y0), h(.14, Y0 + .44), h(.24, Y0 + .40), h(.26, Y0 + .54), h(.1, Y0 + .66), h(0, Y0 + .60), h(-.1, Y0 + .66), h(-.26, Y0 + .54), h(-.24, Y0 + .40), h(-.14, Y0 + .44)], [(0, 1, 2, 5, 6), (2, 3, 4, 5), (0, 6, 7, 10), (7, 8, 9, 10)], [at('white', .5, .5)] * 11, tuple(v * 1.15 for v in t)); add('solid', [h(-.05, Y0 + .2), h(.05, Y0 + .2), h(.05, Y0 + .4), h(-.05, Y0 + .4)], [(0, 1, 2, 3)], [at('white', .5, .5)] * 4, W_) if False else None
            ball('solid', p(c, .71, .3), .15, 'white', (1.6, 1.25, .25), 16); tube('solid', [h(0, Y0 + .62), h(0, d['top'] - .1)], .01, 'metal', STEEL, 5); shine(p, a + .06, a + w - .06, d['top'] - .06, d['top'] - .02, 'plain', LEMON, .9, .5)
        else: block(p, a + .012, a + w - .012, .12, d['top'] - .01, .58, 'locker', tuple(v * 1.05 for v in t), .015, faces={('right' if p is left else 'left'): ('locker', (0, 0, 1, 1), tuple(v * 1.15 for v in t))})
for d in L['BENCHES']:
    x0, x1, z0, z1 = d['x0'], d['x1'], d['z0'], d['z1']
    for i in range(3): a = x0 + i * .205; box('solid', (a, .42, z0), (a + .185, .47, z1), 'wood', (1.3, 1.2, 1.1), .015, bottom=True)
    for z in (z0 + .3, (z0 + z1) / 2, z1 - .36): box('solid', (x0 + .04, 0, z), (x1 - .04, .42, z + .06), 'metal', STEEL, .01)
for x, z, t in ((1.8, 3.1, (1.5, 1.3, .3)), (12.2, 6.2, (1.4, 1.4, 1.5))): box('solid', (-.22, 0, -.36), (.22, .3, .36), 'white', t, .1, .1, (x, .47, z)); tube('solid', [(x, .74, z - .2), (x, .9, z - .1), (x, .9, z + .1), (x, .74, z + .2)], .02, 'white', (.2, .22, .4), 6)
for x, z in ((1.75, 5.6), (12.15, 3.4)): lathe('solid', [(.045, .47), (.045, .64), (.02, .68), (.02, .71), (0, .71)], (x, 0, z), 'white', (.4, 1.3, 1.5), 12)

# ---- carts full of balls beside the tunnel, the rack in the middle
def cart(d, t):
    x0, x1, z0, z1 = d['x0'], d['x1'], d['z0'], d['z1']
    for y in (.18, .58, .95): [tube('solid', q, .018, 'metal', STEEL, 6) for q in ([(x0, y, z0), (x1, y, z0)], [(x0, y, z1), (x1, y, z1)], [(x0, y, z0), (x0, y, z1)], [(x1, y, z0), (x1, y, z1)])]
    for x in (x0, x1): [tube('solid', [(x, .08, z), (x, .98, z)], .022, 'metal', STEEL, 6) or ball('solid', (x, .06, z), .06, 'white', (.2, .2, .26), 10) for z in (z0, z1)]
    for y in (.32, .70):
        for i in range(4):
            for j in range(2): ball('solid', (x0 + .2 + i * .335, y, z0 + .2 + j * .38), .155, 'white', [t, (1.6, 1.3, .25), (1.5, 1.5, 1.6)][(i + j + int(y * 10)) % 3], 14)
for d, t in zip(L['CARTS'], (BT, RT)): cart(d, t)
lathe('solid', [(.95, 0), (.95, .1), (.88, .15), (.7, .15)], o, 'white', (.5, .58, .95), 40); lathe('solid', [(.7, .15), (.62, .5), (.6, .56)], o, 'wall', (1.4, 1.5, 1.7), 36); lathe('solid', [(.6, .56), (.68, .6), (.68, .7), (.6, .74), (.2, .74), (.16, .7), (0, .7)], o, 'white', (1.35, 1.38, 1.5), 40); lathe('glow', [(.885, .152), (.80, .152)], o, 'plain', LEMON, 44); lathe('glow', [(.685, .63), (.685, .67)], o, 'plain', LEMON, 40)
for i in range(8): a = i / 8 * math.tau + .2; ball('solid', (o[0] + math.sin(a) * .42, .87, o[2] + math.cos(a) * .42), .15, 'white', BT if math.sin(a) < -.1 else RT if math.sin(a) > .1 else (1.6, 1.3, .25), 14)

# ---- front: steps to sit on, the board with the score, banners
d = L['STANDS']; n = 3; dp = (d['z1'] - d['z0']) / n
for i in range(n):
    z0, h = d['z0'] + i * dp, .34 + i * .34; box('solid', (d['x0'], 0, z0), (d['x1'], h - .05, d['z1']), 'wall', (.9, .95, 1.2), .02); box('solid', (d['x0'] - .03, h - .05, z0 - .04), (d['x1'] + .03, h, z0 + dp), 'wood', (1.3, 1.2, 1.1), .015, bottom=True)
    for j in range(14): x = d['x0'] + .28 + j * .51; box('solid', (x, h, z0 + .05), (x + .38, h + .035, z0 + dp - .08), 'white', tint(x + .2), .015)
    glow([(d['x0'] + .05, h - .10, z0 + .005 + dp * 0 - .006), (d['x0'] + .05, h - .07, z0 - .001 - .006), (d['x1'] - .05, h - .07, z0 - .007), (d['x1'] - .05, h - .10, z0 - .001 - .006)], 'plain', LEMON, .9)
block(front, MID - 1.0, MID + 1.0, 1.75, 3.5, .10, 'metal', (.3, .34, .6), .04, bottom=True); shine(front, MID - .92, MID + .92, 1.82, 3.43, 'score', (1, 1, 1), 1.0, .11, (.01, .02, .99, .98))
for a, n in ((3.9, 'redban'), (XW - 3.9, 'blueban')): panel(front, a - 1.35, a + 1.35, 1.95, 3.4, n, (1.2, 1.2, 1.2), (0, 0, 1, 1), .03)
for a, n in ((1.35, 'redsign'), (XW - 1.35, 'bluesign')): shine(front, a - .62, a + .62, 1.95, 3.2, n, (1, 1, 1), 1, .08, (.1, .1, .9, .9)); block(front, a - .66, a + .66, 1.9, 3.25, .07, 'white', (.08, .09, .16), .03, bottom=True)
for p, g, k in ((left, 'bluesign', BLUE), (right, 'redsign', RED)):
    for a in (2.6, 5.3, 8.0): block(p, a - .56, a + .56, 2.38, 3.5, .07, 'white', (.08, .09, .16), .03, bottom=True); shine(p, a - .52, a + .52, 2.42, 3.46, g if a != 5.3 else 'lemonball', (1, 1, 1), 1, .08, (.1, .1, .9, .9)); light('POINT', 11, k if a != 5.3 else LEMON, p(a, 2.9, .5), shadow_soft_size=.25)
for x, z in ((.75, .7), (XW - .75, .7), (.75, ZW - .75), (XW - .75, ZW - .75)): pot(x, z, 1.5, 0)

# ---- ceiling: panels, trusses, long lemon lamps
ceiling(lambda x, z: ('ceil', quarter(x, z, 1), (.42, .48, .78)))
for x in (2.33, 7.0, 11.67):
    for z in range(int(ZW)): quad('solid', [(x + .02, H - .5, z + 1), (x + .02, H - .5, z), (x + .02, H - .02, z), (x + .02, H - .02, z + 1)], 'truss', (0, 0, 1, 1), STEEL); quad('solid', [(x - .02, H - .5, z), (x - .02, H - .5, z + 1), (x - .02, H - .02, z + 1), (x - .02, H - .02, z)], 'truss', (0, 0, 1, 1), STEEL)
    beam((x, 0), (x, ZW), .18, .08, 'metal', STEEL, H - .48)
for x in (4.67, 9.33, 1.0, 13.0):
    for z in (2.6, 7.2): box('solid', (x - .2, H - .5, z - 1.4), (x + .2, H - .36, z + 1.4), 'white', (.3, .34, .56), .03, bottom=True); flat('glow', x - .15, z - 1.33, x + .15, z + 1.33, H - .505, 'plain', (1.1, 1.05, .86), (.1, .1, .9, .9), True); light('AREA', 105 if 2 < x < 12 else 62, (1, .95, .84), (x, H - .53, z), shape='RECTANGLE', size=.35, size_y=2.6, spread=math.radians(140))
light('POINT', 20, LEMON, (o[0], 1.7, o[2]), shadow_soft_size=.3)
