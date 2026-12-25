"""Gemideki Hain: the departure hall. Same surfaces, screens and light as the ship; space behind the window is drawn by the app."""
TILES.update(sheet(['plate', 'light', 'grate', 'soft', 'wall', 'slots', 'ribs', 'skirt', 'white', 'dark', 'steel', 'hazard', 'crate', 'door', 'keys', 'roof']))
GLOWS.update(sheet(['radar', 'route', 'graph', 'code', 'body', 'cells', 'power', 'map', 'switches', 'stars', 'warm', 'bars', 'target', 'wave', 'lock', 'plain']))
TILE_PIC, GLOW_PIC = f'{ASSETS}/starship/tiles.jpg', f'{ASSETS}/starship/screens.jpg'
AIR = ((.35, .5, 1), .12)
ICE, WARM, RED, GREEN = (.45, .8, 1), (1, .66, .3), (1, .3, .2), (.3, 1, .55)

# ---- floor: dark plates, a light way from the airlock to the window, soft tiles around the table
tx, tz, tr = L['TABLE']['x'], L['TABLE']['z'], L['TABLE']['r']
for x in range(XW):
    for z in range(ZW):
        n, t = 'plate', (1.0, 1.08, 1.25)
        if math.dist((x + .5, z + .5), (tx, tz)) < 2.6: n, t = 'soft', (.62, .74, .95)
        elif z == 3: n, t = 'light', (.8, .92, 1.15)
        elif x >= 10 and z >= 6: n, t = 'grate', (1.3, 1.15, 1)
        elif z >= 7: n, t = 'light', (.5, .6, .82)
        k = R.uniform(.7, .78); quad('floor', [(x, 0, z + 1), (x + 1, 0, z + 1), (x + 1, 0, z), (x, 0, z)], n, (0, 0, 1, 1), tuple(c * k for c in t))
def hazard(x0, z0, x1, z1):
    n = max(1, round(max(x1 - x0, z1 - z0)))
    for i in range(n):
        a, b = i / n, (i + 1) / n
        if x1 - x0 > z1 - z0: quad('solid', [(x0 + (x1 - x0) * a, .008, z1), (x0 + (x1 - x0) * b, .008, z1), (x0 + (x1 - x0) * b, .008, z0), (x0 + (x1 - x0) * a, .008, z0)], 'hazard', (0, 0, 1, .22))
        else: quad('solid', [(x0, .008, z0 + (z1 - z0) * b), (x1, .008, z0 + (z1 - z0) * b), (x1, .008, z0 + (z1 - z0) * a), (x0, .008, z0 + (z1 - z0) * a)], 'hazard', (0, 0, .22, 1))
hazard(.95, 2.1, 1.17, 4.5); hazard(11.1, 1.5, 11.32, 4.5)
disc('glow', (tx, .009, tz), 2.02, 'plain', ICE, 64, 1.96); disc('glow', (tx, .009, tz), 1.3, 'plain', tuple(c * .6 for c in ICE), 56, 1.27)
for x in (1.35, 2.35, 3.35, 9.0, 10.0): glow([(x, .007, 3.53), (x + .6, .007, 3.53), (x + .6, .007, 3.47), (x, .007, 3.47)], 'plain', ICE, .8)
# ---- walls
PAINT = (.8, .89, 1.02)
def column(p, a, w=.26, d=.16, c=ICE):
    """An upright beam with a line of light."""
    q = [p(a - w / 2, 0, 0), p(a + w / 2, 0, d)]; lo = (min(q[0][0], q[1][0]), 0, min(q[0][2], q[1][2])); hi = (max(q[0][0], q[1][0]), H + .06, max(q[0][2], q[1][2])); box('solid', lo, hi, 'steel', (.5, .57, .7), .035)
    glow([p(a - .022, .3, d + .004), p(a + .022, .3, d + .004), p(a + .022, H - .35, d + .004), p(a - .022, H - .35, d + .004)], 'plain', c)
def wall(p, n, rows, skip=lambda i: False):
    for i in range(n):
        panel(p, i, i + 1, 0, .16, 'skirt', (.9, .95, 1.1), (0, 0, 1, .3), .03); panel(p, i, i + 1, H - .22, H, 'dark', (1.6, 1.75, 2.1), (0, 0, 1, .2), .02)
        glow([p(i, H - .27, .026), p(i + 1, H - .27, .026), p(i + 1, H - .225, .026), p(i, H - .225, .026)], 'plain', ICE, .9)
        if skip(i): continue
        for y0, y1, k in rows: panel(p, i, i + 1, y0, y1, k[i % len(k)], PAINT)
ROWS = [(.16, 1.1, ('wall', 'slots', 'wall', 'ribs')), (1.1, 2.1, ('ribs', 'wall', 'wall', 'slots')), (2.1, 3.1, ('white', 'wall')), (3.1, H - .22, ('slots',))]
W0, W1, WL, WH = (L['WINDOW'][k] for k in ('from', 'to', 'low', 'high'))
cuts = sorted({0, W0, W1, XW, *range(XW + 1)})
for a, b in zip(cuts, cuts[1:]):  # the back wall leaves the window open: what is behind it is the sky of the app
    if b - a < .01: continue
    panel(back, a, b, 0, .16, 'skirt', (.9, .95, 1.1), (0, 0, 1, .3), .03); glow([back(a, H - .27, .026), back(b, H - .27, .026), back(b, H - .225, .026), back(a, H - .225, .026)], 'plain', ICE, .9)
    panel(back, a, b, H - .22, H, 'dark', (1.6, 1.75, 2.1), (0, 0, 1, .2), .02)
    if W0 <= (a + b) / 2 <= W1: panel(back, a, b, .16, WL, 'slots', PAINT, (0, 0, min(1, b - a), .6)); panel(back, a, b, WH, H - .22, 'white', PAINT)
    else: [panel(back, a, b, y0, y1, k[int(a) % len(k)], PAINT) for y0, y1, k in ROWS]
wall(right, ZW, ROWS); wall(front, XW, ROWS); D0, D1 = L['AIRLOCK']['from'], L['AIRLOCK']['to']; wall(left, ZW, ROWS)
# window: a deep frame with rounded corners, three posts, a sill
box('solid', (W0 - .16, WL - .14, -.2), (W1 + .16, WL, .2), 'white', (.82, .9, 1.02), .04); box('solid', (W0 - .16, WH, -.2), (W1 + .16, WH + .14, .12), 'white', (.82, .9, 1.02), .04, bottom=True)
for a in (W0 - .16, W1): box('solid', (a, WL, -.2), (a + .16, WH, .12), 'white', (.82, .9, 1.02), .04)
for i in range(1, 4): x = W0 + (W1 - W0) * i / 4; box('solid', (x - .045, WL, -.16), (x + .045, WH, .04), 'steel', (.6, .68, .82), .02)
for x, s in ((W0, 1), (W1, -1)):
    for y, q in ((WL, 1), (WH, -1)):
        p = [(x, y, 0), (x + s * .4, y, 0), (x, y + q * .4, 0)]; add('solid', p if s * q > 0 else [p[0], p[2], p[1]], [(0, 1, 2)], [at('steel', .5, .5)] * 3, (.6, .68, .82))
glow([(W0, WL + .004, .1), (W1, WL + .004, .1), (W1, WL + .004, .06), (W0, WL + .004, .06)], 'plain', ICE); glow([(W0, WL - .1, .204), (W1, WL - .1, .204), (W1, WL - .07, .204), (W0, WL - .07, .204)], 'plain', WARM)
for a in (.12, 2.32, 10.68, 12.88): column(back, a)
for a in (.12, ZW - D1 - .3, ZW - D0 + .3, 8.0): column(left, a)
for a in (.9, 5.0, 8.88): column(right, a)

# ---- airlock to the ship
zm = (D0 + D1) / 2
quad('solid', [(.035, .02, D1), (.035, .02, zm), (.035, 2.3, zm), (.035, 2.3, D1)], 'door', (0, 0, .5, 1), (1.1, 1.15, 1.3)); quad('solid', [(.035, .02, zm), (.035, .02, D0), (.035, 2.3, D0), (.035, 2.3, zm)], 'door', (.5, 0, 1, 1), (1.1, 1.15, 1.3))
box('solid', (0, 2.3, D0 - .16), (.24, 2.62, D1 + .16), 'white', (.82, .9, 1.02), .05, bottom=True)
for z in (D0 - .16, D1): box('solid', (0, 0, z), (.24, 2.3, z + .16), 'white', (.82, .9, 1.02), .04)
quad('solid', [(.05, .06, D1 - .05), (.05, .06, D0 + .05), (.05, .3, D0 + .05), (.05, .3, D1 - .05)], 'hazard', (0, 0, 1, .2))
screen(.1, 1.15, D1 + .62, .42, .5, 'lock', math.pi / 2)

# ---- the table of the blueprint
lathe('solid', [(.6, 0), (.58, .06), (.34, .12), (.26, .34), (.3, .56), (.6, .66), (tr - .05, .7), (tr, .73), (tr, .82), (tr - .05, .86), (tr - .16, .86), (tr - .2, .81), (0, .81)], (tx, 0, tz), 'white', (.78, .86, 1.0), 44, tints={0: (.2, .2, .24), 1: (.2, .2, .24), 11: (.1, .13, .2), 12: (.1, .13, .2)})
disc('glow', (tx, .864, tz), tr - .07, 'plain', ICE, 56, tr - .12); disc('glow', (tx, .815, tz), .46, 'plain', (.2, .6, .9), 44, .42); disc('glow', (tx, .815, tz), .12, 'plain', (.5, .9, 1), 24)

# ---- desk with the departures, left behind
d = L['DESK']; lh = lambda b, y0, y1, k=0: ((b['x0'] + k, y0, b['z0'] + k), (b['x1'] - k, y1, b['z1'] - k))
box('solid', *lh(d, 0, .78), 'dark', (1.6, 1.9, 2.4), .05); box('solid', (d['x0'], .78, d['z0'] + .3), (d['x1'], .86, d['z1'] + .04), 'keys', (.8, .9, 1.15), .02)
glow([(d['x0'] + .1, .12, d['z1'] + .004), (d['x1'] - .1, .12, d['z1'] + .004), (d['x1'] - .1, .16, d['z1'] + .004), (d['x0'] + .1, .16, d['z1'] + .004)], 'plain', ICE)
for i, n in enumerate(('radar', 'graph')): screen(d['x0'] + .48 + i * .95, .92, d['z0'] + .22, .82, .52, n, 0, .12)
screen(1.22, 1.72, .05, 1.5, .84, 'route')

# ---- planter and lamps, right behind
d = L['PLANTER']; box('solid', *lh(d, 0, .5), 'white', (.85, .92, 1.0), .05); box('solid', (d['x0'] + .07, .4, d['z0'] + .07), (d['x1'] - .07, .515, d['z1'] - .07), 'dark', (.9, .6, .4), .01)
glow([(d['x0'] + .1, .1, d['z1'] + .004), (d['x1'] - .1, .1, d['z1'] + .004), (d['x1'] - .1, .14, d['z1'] + .004), (d['x0'] + .1, .14, d['z1'] + .004)], 'plain', GREEN)
for i in range(6): plant(d['x0'] + .25 + i * .28, .5, d['z0'] + .32 + (i % 2 - .5) * .2, R.uniform(.7, 1.05), [0, 1, 0, 2, 1, 0][i], 11)
screen(11.75, 1.75, .05, 1.3, .8, 'map')

# ---- two escape pods against the right wall, open towards the hall
for p in L['PODS']:
    o = (p['x'], 0, p['z']); q = p['r']; f = -math.pi / 2
    lathe('solid', [(q, 0), (q, .12), (q - .06, .18), (q - .1, .18)], o, 'steel', (.8, .8, .86), 32); lathe('solid', [(q - .1, .18), (q - .06, .5), (q - .08, 1.2), (q - .2, 1.62), (q - .42, 1.82), (0, 1.88)], o, 'white', (.95, .95, 1.0), 30, f + math.pi * .38, f + math.pi * 1.62)
    lathe('glow', [(q - .16, .24), (q - .16, 1.2), (q - .28, 1.56), (q - .46, 1.72)], o, 'plain', (.95, .5, .26), 14, f - math.pi * .34, f + math.pi * .34, tints={0: (.35, .1, .05), 3: (.3, .1, .05)}); disc('glow', (p['x'], .184, p['z']), q - .02, 'plain', (1, .5, .2), 32, q - .06)
    for s in (-1, 1): a = f + s * math.pi * .36; tube('solid', [(o[0] + math.sin(a) * (q - k), y, o[2] + math.cos(a) * (q - k)) for k, y in ((.06, .18), (.05, .9), (.1, 1.3), (.3, 1.7))], .04, 'white', (.98, .55, .2), 8)
tube('solid', bend((12.85, 2.2, 1.3), (12.85, 2.2, 4.7), (12.85, .1, 4.7), r=.25), .06, 'steel', (.95, .6, .25))

# ---- bench at the left wall
d = L['BENCH']; box('solid', (d['x0'] + .05, 0, d['z0'] + .1), (d['x1'] - .1, .3, d['z1'] - .1), 'dark', (1.4, 1.6, 2), .03); box('solid', (.08, .5, d['z0']), (.32, 1.02, d['z1']), 'white', (.18, .36, .7), .09)
for i in range(3): w = (d['z1'] - d['z0']) / 3; box('solid', (d['x0'], .3, d['z0'] + i * w + .02), (d['x1'], .5, d['z0'] + (i + 1) * w - .02), 'white', (.2, .42, .8), .07)
glow([(d['x1'] - .095, .08, d['z1'] - .15), (d['x1'] - .095, .08, d['z0'] + .15), (d['x1'] - .095, .12, d['z0'] + .15), (d['x1'] - .095, .12, d['z1'] - .15)], 'plain', ICE)
screen(.05, 1.5, 6.6, 1.5, .84, 'stars', math.pi / 2); lathe('solid', [(.16, 0), (.2, .03), (.24, .4), (.2, .4), (.19, .34), (0, .34)], (.5, 0, 8.45), 'white', (.88, .93, 1), 20, tints={4: (.12, .08, .05), 5: (.12, .08, .05)}); plant(.5, .33, 8.45, .75, 0, 11)

# ---- crates in front on the right, lockers behind them
for b, c in zip(L['CRATES'], ((.98, .56, .2), (.36, .62, .82))):
    h = min(b['x1'] - b['x0'], 1.0); n = ('crate', (0, 0, 1, 1), c); box('solid', *lh(b, .02, h), 'crate', c, .04, faces=dict(front=n, left=n, right=n, top=n, back=n))
n = ('crate', (0, 0, 1, 1), (.86, .88, .92)); box('solid', (11.6, 1.0, 6.95), (12.3, 1.6, 7.65), 'crate', (.9, .9, .9), .035, faces=dict(front=n, left=n, right=n, top=n, back=n))
screen(XW - .05, 1.5, 6.9, 1.5, .84, 'power', -math.pi / 2)

# ---- front wall: a closed gate with the lines of the hangar, lockers, screens
def fr(a, b, y0, y1, d, n, t, r=None): block(front, a, b, y0, y1, d, n, t, .03, faces=dict(back=(n, r, t)))
gx = XW / 2; g0, g1 = gx - 1.5, gx + 1.5
for a, u in ((g0, 0), (gx, .5)): panel(front, a, a + 1.5, .02, 2.7, 'door', (1.05, 1.1, 1.28), (u, 0, u + .5, 1), .06)
panel(front, g0, g1, .02, .3, 'hazard', (1, 1, 1), (0, 0, 1, .15), .07)
fr(g0 - .22, g0, 0, 2.9, .3, 'white', (.82, .9, 1.02)); fr(g1, g1 + .22, 0, 2.9, .3, 'white', (.82, .9, 1.02)); block(front, g0 - .22, g1 + .22, 2.7, 3.0, .34, 'white', (.82, .9, 1.02), .05, bottom=True)
shine(front, g0 + .2, g1 - .2, 2.8, 2.86, 'plain', ICE, 1, .345); [shine(front, a, a + .05, .4, 2.5, 'plain', ICE, .9, .305) for a in (g0 - .135, g1 + .085)]
b = L['LOCKERS']
for i in range(5): a = XW - b['x1'] + i * .6; block(front, a + .01, a + .59, .1, 2.05, .5, 'steel', [(.7, .82, 1.0), (.95, .6, .3)][i == 2], .03); panel(front, a + .06, a + .54, .2, 1.95, 'ribs', [(.62, .74, .95), (.9, .55, .25)][i == 2], (0, 0, .5, 1), .505); shine(front, a + .4, a + .5, 1.5, 1.56, 'plain', GREEN if i % 2 else RED, 1, .51)
block(front, XW - b['x1'] - .02, XW - b['x0'] + .02, 0, .1, .54, 'dark', (1.4, 1.6, 2), .02)
for a, n in ((.9, 'code'), (2.55, 'cells')): x, _, z = front(a + .65, 0, .05); screen(x, 1.5, z, 1.4, .84, n, math.pi)
block(front, .3, 3.5, .5, .62, .5, 'white', (.2, .42, .8), .05, bottom=True); shine(front, .35, 3.45, .46, .5, 'plain', ICE, .9, .4)
for a in (.12, 3.75, 4.55, 8.4, XW - .12): column(front, a)

# ---- ceiling: plates between ribs, long lamps
ceiling(lambda x, z: ('dark', (0, 0, 1, 1), (1.0, 1.1, 1.35)) if (x + z) % 3 else ('slots', (0, 0, 1, 1), (.5, .58, .74)))
for x in (.0, 3.25, 6.5, 9.75, XW): beam((x, 0), (x, ZW), .34, .2, 'steel', (.42, .48, .62))
for z in (1.6, 4.5, 7.4):
    beam((0, z), (XW, z), .22, .14, 'steel', (.36, .42, .55))
    for x in (1.62, 4.87, 8.12, 11.37): box('solid', (x - 1.0, H - .12, z - .75), (x + 1.0, H - .02, z - .35), 'white', (.7, .8, .95), .03, bottom=True); flat('glow', x - .9, z - .68, x + .9, z - .42, H - .125, 'plain', (.75, .9, 1.1), (.1, .1, .9, .9), True)

for x in (1.62, 4.87, 8.12, 11.37):
    for z in (1.05, 3.95, 6.85): down(x, z, 40, (.8, .89, 1) if 3 < x < 10 else (1, .86, .72) if x > 6.5 else (.72, .85, 1), H - .1)
light('AREA', 60, (.35, .6, 1), (6.5, 2.0, -.6), shape='RECTANGLE', size=7.6, size_y=2.3, spread=math.radians(150), turn=(math.radians(75), 0, 0))
light('POINT', 26, (.25, .8, 1), (tx, 1.25, tz), shadow_soft_size=.4); light('POINT', 14, (1, .55, .2), (11.6, 1.0, 3.0), shadow_soft_size=.4); light('POINT', 8, (.4, 1, .6), (11.7, .9, 1.1), shadow_soft_size=.3)
light('POINT', 16, (.5, .8, 1), (gx, 2.4, ZW - .8), shadow_soft_size=.3)
