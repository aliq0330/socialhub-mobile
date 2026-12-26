"""Hırsız Polis: inside the old depot. Brick, planks, roof beams; the loot on a round table, a tea corner on the left, the cage with its door open on the right.
The surfaces are those of the neighbourhood (`tools/games/copsrobbers/tiles.py`); the player's own sack stands on the table in the app."""
TILES.update(sheet(['plaster', 'stone', 'brick', 'paving', 'rooftile', 'planks', 'dark', 'shutter', 'white', 'slats', None, None, None, None, None, None]))
P = lambda *r: tuple(v / 1932 for v in r)
TILES.update(kahvehane=P(968, 1028, 1447, 1084), karakol=P(968, 1150, 1447, 1205), hapis=P(1451, 1150, 1689, 1205), depo=P(1692, 1150, 1930, 1205), jars=P(968, 1210, 1447, 1446), tea=P(485, 1452, 964, 1688), rug=P(1451, 1753, 1567, 1869), wanted=P(1571, 1753, 1659, 1869), cay=P(1662, 1753, 1749, 1869), checks=P(1450, 1632, 1690, 1690), hop=P(975, 1780, 1372, 1905), warm=P(1571, 1452, 1689, 1628))
GLOWS.update(plain=P(1880, 1880, 1925, 1925), bulb=P(1880, 1880, 1925, 1925), window=P(1571, 1452, 1689, 1628))
TILE_PIC = GLOW_PIC = f'{ASSETS}/copsrobbers/tiles.jpg'; AIR = ((1, .85, .7), .16); GLOW = 5.0
WOOD, OLD, IRON, GOLD, ORANGE, BLUE, WARM = (.72, .42, .24), (1.35, 1.2, 1.05), (.10, .115, .14), (1.55, .84, .10), (1.6, .62, .12), (.22, .48, 1.5), (1, .76, .46)
T, C, G = L['TABLE'], L['COUNTER'], L['CAGE']; D0, D1 = L['DOOR']['from'], L['DOOR']['to']

# ---- floor: old planks, a rug under the table, hopscotch in chalk on the way in
floor(lambda x, z: ('dark', quarter(x, z), (1.2, 1.12, 1.05)))
disc('solid', (T['x'], .010, T['z']), 2.35, 'plaster', (1.0, .16, .13), 56, 0); disc('solid', (T['x'], .014, T['z']), 2.2, 'plaster', (1.5, 1.0, .5), 56, 2.08); disc('solid', (T['x'], .014, T['z']), 1.85, 'plaster', (.16, .26, .5), 56, 1.3); disc('solid', (T['x'], .016, T['z']), 1.62, 'plaster', (1.5, 1.0, .5), 8, 1.52)
for i in range(24): a = (i + .5) / 24 * math.tau; add('solid', [(T['x'] + math.sin(a + k) * r, .018, T['z'] + math.cos(a + k) * r) for k, r in ((0, 2.05), (.075, 1.97), (0, 1.89), (-.075, 1.97))], [(0, 1, 2, 3)], [at('plaster', *q) for q in ((.5, 1), (.8, .5), (.5, 0), (.2, .5))], (1.5, 1.35, 1.1))

# ---- walls: a stone foot, brick, a wooden edge under the beams
for p, n in SIDES:
    rows(p, n, [(0, 1.0, ['stone'], (1.15, 1.1, 1.05), 2), (1.0, 2.9, ['brick'], (1.3, 1.16, 1.06), 2), (2.9, H, ['brick'], (1.3, 1.16, 1.06), 2)])
    block(p, 0, n, .98, 1.08, .08, 'planks', WOOD, .02); block(p, 0, n, H - .34, H - .06, .12, 'planks', WOOD, .03, bottom=True)
def post(p, a, w=.3): block(p, a - w / 2, a + w / 2, 0, H - .3, .2, 'planks', WOOD, .03); block(p, a - w / 2 - .06, a + w / 2 + .06, 0, .34, .28, 'white', (.5, .47, .42), .04)
for p, at_ in ((back, (.2, 4.6, 9.4, XW - .2)), (front, (.2, 4.9, 9.1, XW - .2)), (left, (.2, ZW - .2)), (right, (.2, ZW - .2))): [post(p, a) for a in at_]

# ---- the shutter to the street, half a metre up: evening light comes in below
for i in range(3): a = D0 + (D1 - D0) * i / 3; panel(back, a, a + (D1 - D0) / 3, .28, 3.0, 'shutter', (.55, .68, .8), (0, 0, 1, 1), .05)
shine(back, D0, D1, .02, .28, 'plain', (1.2, .8, .42), 1, .03)
block(back, D0 - .18, D0, 0, 3.2, .18, 'planks', WOOD, .03); block(back, D1, D1 + .18, 0, 3.2, .18, 'planks', WOOD, .03); block(back, D0 - .18, D1 + .18, 2.98, 3.24, .34, 'planks', WOOD, .05, bottom=True); block(back, D0, D1, .24, .32, .09, 'white', IRON, .02, bottom=True)
def sign(p, a, b, y0, y1, n, o=.16): panel(p, a, b, y0, y1, n, (1.35, 1.35, 1.35), (0, 0, 1, 1), o + .004); block(p, a - .06, b + .06, y0 - .06, y1 + .06, o, 'planks', (.4, .23, .13), .03, bottom=True)
sign(back, 6.0, 8.0, 3.42, 3.90, 'depo', .10)
for a, y, n, w, h in ((2.35, 1.5, 'wanted', .62, .82), (3.2, 1.62, 'wanted', .62, .82), (3.95, 1.4, 'cay', .5, .67), (10.0, 1.5, 'wanted', .62, .82), (10.9, 1.58, 'wanted', .62, .82)): panel(back, a - w / 2, a + w / 2, y, y + h, n, (1.2, 1.15, 1.05), (0, 0, 1, 1), .015)
for a in (3.0, 11.0): shine(back, a - .55, a + .55, 2.75, 3.85, 'window', (1.0, .95, .9), .55, .04, (.02, .05, .98, .98)); block(back, a - .65, a + .65, 2.65, 3.95, .035, 'white', (.62, .58, .5), .01, bottom=True); [block(back, a - .02 + q, a + .02 + q, 2.7, 3.9, .07, 'white', (.75, .7, .6), .01) for q in (-.55, 0, .55)]; [block(back, a - .57, a + .57, y, y + .04, .07, 'white', (.75, .7, .6), .01, bottom=True) for y in (2.74, 3.28, 3.82)]

def sack(x, z, s=1.0, y=0.0, tint=(1.35, .98, .62), turn=0):
    lathe('solid', [(.13 * s, .0), (.2 * s, .03 * s), (.25 * s, .14 * s), (.24 * s, .27 * s), (.17 * s, .39 * s), (.07 * s, .47 * s), (.06 * s, .50 * s), (.11 * s, .58 * s), (.05 * s, .56 * s), (0, .54 * s)], (x, y, z), 'plaster', tint, 18, tints={5: (.4, .2, .1), 6: (.4, .2, .1)})
def coins(x, z, y, r, n, seed=1):
    q = random.Random(seed)
    for i in range(n): a, d = q.random() * math.tau, r * math.sqrt(q.random()); lathe('solid', [(.055, 0), (.055, .014), (.045, .017), (0, .016)], (x + math.sin(a) * d, y + (1 - d / r) * r * .34 * q.uniform(.7, 1), z + math.cos(a) * d), 'white', GOLD, 10)
def heap(x, z, y, r, seed=1): lathe('solid', [(r, 0), (r * .8, r * .1), (r * .5, r * .23), (r * .2, r * .31), (0, r * .33)], (x, y, z), 'white', (1.2, .62, .07), 16); coins(x, z, y, r, int(150 * r), seed)
def crate(x, z, s=.6, y=0.0, turn=0.0, tint=OLD):
    box('solid', (-s / 2, 0, -s / 2), (s / 2, s, s / 2), 'dark', tint, .02, turn, (x, y, z)); [box('solid', (-s / 2 - .015, k, -s / 2 - .015), (s / 2 + .015, k + .07, s / 2 + .015), 'planks', WOOD, .01, turn, (x, y, z)) for k in (.02, s - .09)]
def barrel(x, z, h=.85, r=.3): lathe('solid', [(r * .8, 0), (r * .92, .12), (r, h * .5), (r * .92, h - .12), (r * .8, h), (r * .74, h), (r * .74, h - .04), (0, h - .04)], (x, 0, z), 'dark', OLD, 20); [lathe('solid', [(r * k + .008, y), (r * k + .012, y + .05)], (x, 0, z), 'white', IRON, 20) for y, k in ((.1, .915), (h - .16, .915))]
# corners: crates, barrels, sacks
crate(.5, .5, .8); crate(.55, .45, .6, .8, .3); crate(1.25, .4, .6, 0, -.15); sack(1.25, .98, .9); sack(1.28, .4, .8, .6)
barrel(13.6, .4); barrel(12.95, .45); crate(13.6, 1.05, .55, 0, .2); sack(12.9, 1.02, .85); sack(13.5, .42, .7, .85)

# ---- the table: loot in the middle, a lamp above; the front stays free for the player's own sack
o = (T['x'], 0, T['z']); lathe('solid', [(.5, 0), (.48, .06), (.14, .12), (.11, .5), (.3, .7), (T['r'] - .06, .72), (T['r'], .74), (T['r'], T['top'] - .012), (T['r'] - .02, T['top'])], o, 'planks', WOOD, 40); disc('solid', (o[0], T['top'], o[2]), T['r'] - .02, 'planks', (.95, .58, .34), 40)
heap(T['x'] - .12, T['z'] - .42, T['top'], .34, 3); coins(T['x'] - .55, T['z'] - .1, T['top'], .16, 9, 5); coins(T['x'] + .52, T['z'] - .3, T['top'], .15, 8, 6); sack(T['x'] + .42, T['z'] - .55, .62, T['top'])

# ---- tea corner
box('solid', (C['x1'] - .5, 0, C['z0']), (C['x1'], 1.0, C['z1']), 'planks', (.85, .24, .16), .04); box('solid', (C['x1'] - .6, 1.0, C['z0'] - .06), (C['x1'] + .1, 1.07, C['z1'] + .06), 'white', (1.15, 1.08, .98), .03, bottom=True); box('solid', (C['x1'] - .02, .12, C['z0'] + .02), (C['x1'] + .02, .2, C['z1'] - .02), 'white', GOLD, .01); box('solid', (C['x1'] - .02, .84, C['z0'] + .02), (C['x1'] + .02, .92, C['z1'] - .02), 'white', GOLD, .01)
c0, c1 = ZW - C['z1'], ZW - C['z0']; panel(left, c0 + .05, (c0 + c1) / 2, 1.2, 2.7, 'jars', (1.5, 1.45, 1.4), (0, 0, 1, 1), .06); panel(left, (c0 + c1) / 2, c1 - .05, 1.2, 2.7, 'tea', (1.5, 1.45, 1.4), (0, .02, 1, 1), .06); block(left, c0 - .05, c1 + .05, 1.1, 2.8, .055, 'planks', WOOD, .02, bottom=True); [block(left, a - .04, a + .04, 1.1, 2.8, .12, 'planks', WOOD, .02) for a in (c0, (c0 + c1) / 2, c1)]
sign(left, c0 + .5, c1 - .5, 3.02, 3.34, 'kahvehane', .10)
n = 14
for i in range(n):
    a, b = c0 - .15 + i * (c1 - c0 + .3) / n, c0 - .15 + (i + 1) * (c1 - c0 + .3) / n; t = (1.6, 1.5, 1.35) if i % 2 else (1.1, .15, .12)
    for q in ([left(a, 2.55, 1.0), left(b, 2.55, 1.0), left(b, 2.95, .1), left(a, 2.95, .1)], [left(a, 2.38, 1.0), left(b, 2.38, 1.0), left(b, 2.55, 1.0), left(a, 2.55, 1.0)], [left(b, 2.545, .995), left(a, 2.545, .995), left(a, 2.94, .1), left(b, 2.94, .1)]): quad('solid', q, 'plaster', (0, 0, 1, 1), t)
lathe('solid', [(.15, 1.07), (.19, 1.12), (.19, 1.4), (.11, 1.48), (.05, 1.52), (.07, 1.56), (0, 1.6)], (C['x1'] - .3, 0, C['z0'] + .5), 'white', (1.7, 1.0, .35), 22)
for i in range(5): q = (C['x1'] - .16, 0, C['z0'] + 1.15 + i * .45); lathe('solid', [(.075, 1.07), (.08, 1.08), (.02, 1.085)], q, 'white', (1.5, 1.4, 1.3), 14); lathe('solid', [(.028, 1.085), (.022, 1.13), (.034, 1.18), (.03, 1.18), (0, 1.172)], q, 'white', (1.3, .3, .06), 12)
for s in L['STOOLS']: o = (s['x'], 0, s['z']); lathe('solid', [(.19, 0), (.17, .05), (.05, .08), (.05, .55), (.15, .62)], o, 'planks', WOOD, 14); lathe('solid', [(.15, .62), (.22, .63), (.22, .69), (.19, .73), (0, .73)], o, 'plaster', (1.1, .2, .14), 20)

# ---- the cage: bars, its door wide open, a bunk, the police's own wall behind it
x0, z0, z1, top = G['x0'], G['z0'], G['z1'], G['top']; bars = lambda pts, r=.022: [tube('solid', [(x, .06, z), (x, top, z)], r, 'white', (.34, .38, .44), 7) for x, z in pts]
door = (3.55, 4.75)  # open between these
bars([(x0, z0 + i * .165) for i in range(int((z1 - z0) / .165) + 1) if not door[0] < z0 + i * .165 < door[1]]); bars([(x0 + .165 * i, z1) for i in range(1, 15)]); bars([(x0 + .165 * i, z0) for i in range(1, 15)])
for y in (.06, 1.5, top):
    for a, b in ((z0, door[0]), (door[1], z1)) + (((door[0], door[1]),) if y == top else ()): box('solid', (x0 - .035, y - .03, a), (x0 + .035, y + .03, b), 'white', IRON, .008, bottom=True)
    for z in (z0, z1): box('solid', (x0, y - .03, z - .035), (XW, y + .03, z + .035), 'white', IRON, .008, bottom=True)
for z in (z0, z1, *door): box('solid', (x0 - .05, 0, z - .05), (x0 + .05, top + .05, z + .05), 'white', IRON, .01)
for i in range(8): u = i / 7 * 1.12; tube('solid', [(x0 + .09 + u * .97, .12, door[1] - u * .2), (x0 + .09 + u * .97, 2.86, door[1] - u * .2)], .02, 'white', (.34, .38, .44), 7)
for y in (.12, 1.5, 2.86): tube('solid', [(x0 + .06, y, door[1]), (x0 + 1.2, y, door[1] - .23)], .03, 'white', IRON, 7)
panel(right, z0, z1, .0, 1.0, 'white', (.2, .32, .66), (0, 0, 1, 1), .02); [panel(right, z0 + i, z0 + i + 1, 1.0, top, 'plaster', (1.15, 1.18, 1.2), (0, 0, 1, 1), .02) for i in range(4)]; [panel(right, z0 + i, z0 + i + 1, 1.0, 1.2, 'checks', (1.3, 1.3, 1.3), (0, 0, 1, 1), .03) for i in range(4)]
box('solid', (12.9, .4, 1.55), (13.95, .5, 3.4), 'planks', WOOD, .02, bottom=True); box('solid', (12.92, .5, 1.58), (13.93, .62, 3.38), 'plaster', (.55, .56, .6), .05); box('solid', (13.05, .62, 1.62), (13.85, .76, 2.05), 'plaster', (1.3, 1.28, 1.2), .06); [box('solid', (x, 0, z), (x + .08, .4, z + .08), 'planks', WOOD, .01) for x in (12.95, 13.8) for z in (1.6, 3.25)]
block(right, 2.35, 4.45, 3.3, 3.86, .1, 'planks', (.4, .23, .13), .03, bottom=True); panel(right, 2.4, 4.4, 3.35, 3.81, 'hapis', (1.4, 1.4, 1.4), (0, 0, 1, 1), .105)
sign(right, 6.4, 8.8, 2.3, 2.72, 'karakol', .10); [panel(right, a, a + .62, 1.25, 2.07, 'wanted', (1.2, 1.15, 1.05), (0, 0, 1, 1), .015) for a in (6.7, 7.9)]
for a, h in ((ZW - 8.6, 0), (ZW - 7.8, .1)): panel(left, a, a + .5, 1.4 + h, 2.07 + h, 'cay', (1.2, 1.15, 1.05), (0, 0, 1, 1), .015)

# ---- front: two benches in the colours of the sides with stripes and checks behind them, a board with keys between
for d, t, k in zip(L['BENCHES'], (ORANGE, BLUE), (0, 1)):
    a0, a1, b0, b1 = d['x0'], d['x1'], d['z0'], d['z1']; box('solid', (a0, .36, b0), (a1, .44, b1 - .1), 'planks', WOOD, .02, bottom=True); box('solid', (a0 + .04, .44, b0 + .03), (a1 - .04, .54, b1 - .12), 'plaster', t, .05); [box('solid', (a0, y, b1 - .1), (a1, y + .16, b1 - .04), 'planks', WOOD, .02) for y in (.62, .86)]; [box('solid', (x, 0, z), (x + .09, .36 if z < b1 - .3 else 1.05, z + .09), 'planks', WOOD, .01) for x in (a0 + .1, a1 - .19) for z in (b0 + .06, b1 - .14)]
    u0, u1 = XW - a1, XW - a0; panel(front, u0, u1, 1.55, 3.05, 'plaster', (1.1, 1.04, .95), (0, 0, 1, 1), .06); block(front, u0 - .07, u1 + .07, 1.48, 3.12, .055, 'planks', WOOD, .02, bottom=True)
    if k: [panel(front, u0 + i * .8, u0 + i * .8 + .8, y, y + .2, 'checks', (1.3, 1.3, 1.3), (0, 0, 1, 1), .07) for i in range(4) for y in (1.62, 2.78)]
    else: [panel(front, u0, u1, y, y + .15, 'plaster', (.07, .07, .08), (0, 0, 1, .2), .07) for y in (1.6, 1.9, 2.2, 2.5, 2.8)]
panel(front, 5.4, 8.6, 1.3, 3.1, 'planks', (.85, .5, .3), (0, 0, 1, 1), .06); block(front, 5.3, 8.7, 1.2, 3.2, .055, 'planks', (.4, .23, .13), .02, bottom=True)
for i in range(6): panel(front, 5.62 + (i % 3) * 1.0, 6.3 + (i % 3) * 1.0, 1.42 + (i // 3) * .84, 2.12 + (i // 3) * .84, ('wanted', 'rug', 'wanted', 'cay', 'wanted', 'rug')[i], (1.25, 1.2, 1.1), (0, 0, 1, 1), .075)

# ---- the roof: planks and beams, enamel lamps on chains, a string of bulbs across
ceiling(lambda x, z: ('dark', quarter(x, z), (.62, .56, .5)))
for z in (1.7, 4.2, 6.7, 9.0): beam((0, z), (XW, z), .24, .3, 'planks', WOOD)
for x in (3.4, 10.6): beam((x, 0), (x, ZW), .18, .16, 'planks', WOOD, H - .3)
def lampion(x, z, y, e, r=.3): lathe('solid', [(r, y), (r * .86, y + .1), (r * .3, y + .24), (.05, y + .3), (.02, H)], (x, 0, z), 'white', (.08, .24, .2), 20); lathe('solid', [(r * .96, y + .004), (r * .3, y + .2)][::-1], (x, 0, z), 'white', (1.6, 1.55, 1.4), 20); ball('glow', (x, y + .06, z), .085, 'bulb', (1.1, .86, .5), 12); light('POINT', e, WARM, (x, y - .16, z), shadow_soft_size=.16)
for q in L['LAMPS']: lampion(q['x'], q['z'], 3.0, 120)
lampion(T['x'], T['z'], 2.75, 95, .36)
for (ax, az), (bx, bz) in (((.3, 1.7), (6.9, 1.7)), ((7.1, 1.7), (13.7, 1.7)), ((.3, 9.0), (6.9, 9.0)), ((7.1, 9.0), (13.7, 9.0))):
    pts = [(ax + (bx - ax) * i / 12, 3.95 - .42 * math.sin(i / 12 * math.pi), az + .14) for i in range(13)]; tube('solid', pts, .008, 'white', (.05, .05, .05), 4); [ball('glow', (p[0], p[1] - .06, p[2]), .045, 'bulb', [(1.2, .85, .4), (1.2, .4, .25), (.4, .75, 1.2)][i % 3], 8) for i, p in enumerate(pts[1:-1])]; light('AREA', 26, WARM, ((ax + bx) / 2, 3.4, az + .2), shape='RECTANGLE', size=5, size_y=.2, spread=math.radians(170))
light('AREA', 60, (1, .7, .4), (7, .3, .35), shape='RECTANGLE', size=3.6, size_y=.3, spread=math.radians(160), turn=(math.radians(90), 0, 0)); light('POINT', 30, (.7, .82, 1), (12.9, 2.6, 3.4), shadow_soft_size=.25); light('POINT', 26, WARM, (1.0, 2.2, 4.1), shadow_soft_size=.25)
