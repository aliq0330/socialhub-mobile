"""Dev Top: the neon arcade beside the street, brick and wet asphalt, two corners in the colours of the teams. The giant ball turns in the app."""
TILES.update(sheet([None, None, None, None, 'shop', 'shutter', 'door', 'stone', 'asphalt', 'pave', 'truss', 'metal', 'paint', 'hazard', 'awning', 'white'])); ROW = .25 / 26
for i in range(5): TILES[f'brick{i}'], TILES[f'brickr{i}'] = [(x, ROW * (1 + 4 * i), x + .048, ROW * (7 + 4 * i)) for x in (.001, .201)]
GLOWS.update(sheet(['otel', 'sine', 'cay', 'kitap', 'kebap', 'plak', 'cicek', 'eczane', 'room1', 'room2', 'room3', 'room4', 'shelf1', 'shelf2', 'shelf3', None]), poster=(.75, .75, .875, .875), arrows=(.875, .75, 1, .875), plain=(.885, .885, .99, .99))
TILE_PIC, GLOW_PIC = f'{ASSETS}/giantball/tiles.jpg', f'{ASSETS}/giantball/signs.jpg'; AIR = ((.5, .5, 1), .16); GLOW = 5.0
RED, BLUE, AQUA, PINK, WARM = (1, .33, .2), (.18, .55, 1), (.3, 1, .95), (1, .35, .85), (1, .72, .4); STEEL = (.75, .82, 1.05); B, D0, D1 = L['BALL'], L['DOOR']['from'], L['DOOR']['to']

floor(lambda x, z: ('asphalt', quarter(x, z), (1.5, 1.5, 1.9)) if math.dist((x + .5, z + .5), (B['x'], B['z'])) > 2.6 else ('metal', (0, 0, 1, 1), (.62, .66, .9)))
def ring(r, w, tint, power=1.0, a0=0, a1=math.tau): lathe('glow', [(r, 0), (r - w, 0)], (B['x'], .012, B['z']), 'plain', tuple(c * power for c in tint), 64, a0, a1)
disc('solid', (B['x'], .008, B['z']), 2.75, 'white', (.06, .07, .13), 64, 1.2); ring(2.72, .06, BLUE, 1, 0, math.pi); ring(2.72, .06, RED, 1, math.pi, math.tau); ring(1.95, .03, (1, 1, 1), .8)
for i in range(3):
    for s, c in ((1, BLUE), (-1, RED)): x = B['x'] + s * (3.3 + i * .85); glow([(x, .012, B['z'] + .38), (x + s * .5, .012, B['z']), (x + s * .5 + s * .16, .012, B['z']), (x + s * .16, .012, B['z'] + .38)][:: -s], 'plain', c, .8); glow([(x, .012, B['z'] - .38), (x + s * .16, .012, B['z'] - .38), (x + s * .66, .012, B['z']), (x + s * .5, .012, B['z'])][:: -s], 'plain', c, .8)
for i in range(10): x = 5.2 + i * .36; flat('solid', x, 1.0, x + .2, 2.0, .010, 'white', (1.5, 1.5, 1.6)) if i < 10 else None

# ---- walls: brick with a steel foot, a line of light below the ceiling (red to the left, blue to the right)
BR = (1.15, 1.0, 1.15); LINES = [(0, .18, ['white'], (.16, .17, .26)), (.18, 1.0, ['metal'], (.42, .47, .72))]
def bricks(p, n, holes=()):
    rows(p, n, LINES[:2], holes)
    st = .8; cut = sorted({0, n, *[round(i * st, 3) for i in range(int(n / st) + 1)], *[h[k] for h in holes for k in (0, 1)]}); ys = [1.0 + i * .96 for i in range(int((H - 1) / .96) + 1)] + [H]
    for a, b in zip(cut, cut[1:]):
        for u, v in zip(ys, ys[1:]):
            if b - a < .02 or v - u < .02 or any(h[0] < (a + b) / 2 < h[1] and h[2] < (u + v) / 2 < h[3] for h in holes): continue
            f = (a / st) % 1; panel(p, a, b, u, v, ('brick' if int(a / st + .01) % 2 else 'brickr') + str((int(a / st + .01) // 2 * 3 + ys.index(u) * 2) % 5), BR, (f, 0, min(1, f + (b - a) / st), (v - u) / .96))
for p, n in SIDES: bricks(p, n); block(p, 0, n, 1.0, 1.08, .07, 'white', (.2, .22, .34), .02); block(p, 0, n, H - .36, H - .2, .16, 'white', (.12, .13, .2), .03, bottom=True)
for p, n, cs in ((back, XW, (RED, BLUE)), (front, XW, (BLUE, RED)), (left, ZW, (RED, RED)), (right, ZW, (BLUE, BLUE))):
    for i in range(int(n)): shine(p, i, i + 1, H - .4, H - .365, 'plain', cs[int(i >= n / 2)], 1, .165); shine(p, i, i + 1, .95, .985, 'plain', cs[int(i >= n / 2)], .7, .075)
def post(p, a, w=.34): block(p, a - w / 2, a + w / 2, 0, H, .22, 'metal', (.36, .4, .62), .03); block(p, a - w / 2 - .05, a + w / 2 + .05, 0, .3, .3, 'hazard', (1, 1, 1), .03)
for p, at_ in ((back, (.2, 4.55, 9.45, XW - .2)), (front, (.2, 4.9, 9.1, XW - .2)), (left, (3.6,)), (right, (5.75,))): [post(p, a) for a in at_]

# ---- the shutter to the street, arrows above
for i in range(4): a = D0 + (D1 - D0) * i / 4; [panel(back, a, a + (D1 - D0) / 4, .02 + j * 1.55, .02 + (j + 1) * 1.55, 'shutter', (1.0, 1.05, 1.35), (.1, .14, .9, .98), .05) for j in range(2)]
block(back, D0 - .2, D0, 0, 3.3, .16, 'metal', STEEL, .03); block(back, D1, D1 + .2, 0, 3.3, .16, 'metal', STEEL, .03); block(back, D0 - .2, D1 + .2, 3.1, 3.42, .34, 'metal', STEEL, .05, bottom=True); panel(back, D0, D1, .02, .24, 'hazard', (1, 1, 1), (0, 0, 1, .06), .06)
for i in range(3): quad('glow', [back(7 + s * .55 + (i - 1) * 1.15 * 1, y, .355) for s, y in ((-1, 3.13), (1, 3.13), (1, 3.4), (-1, 3.4))], 'arrows', (0, .28, 1, .72), (1.1, .95, .4))
shine(back, 6.35, 7.65, 3.55, 4.4, 'poster', (1, 1, 1), 1, .10); block(back, 6.28, 7.72, 3.48, 4.44, .09, 'white', (.1, .1, .16), .03, bottom=True)

# ---- a tea counter at the left wall
c = L['COUNTER']; box('solid', (c['x1'] - .5, 0, c['z0']), (c['x1'], 1.0, c['z1']), 'white', (.42, .12, .14), .05); box('solid', (c['x1'] - .58, 1.0, c['z0'] - .06), (c['x1'] + .1, 1.07, c['z1'] + .06), 'white', (1.35, 1.2, 1.1), .03, bottom=True); glow([(c['x1'] + .006, .12, c['z1'] - .1), (c['x1'] + .006, .12, c['z0'] + .1), (c['x1'] + .006, .17, c['z0'] + .1), (c['x1'] + .006, .17, c['z1'] - .1)], 'plain', RED)
for i in range(6): z = c['z0'] + .1 + i * .59; quad('solid', [(c['x1'] + .004, .3, z + .5), (c['x1'] + .004, .3, z), (c['x1'] + .004, .85, z), (c['x1'] + .004, .85, z + .5)], 'awning', (0, 0, .5, 1), (1.1, .7, .6))
for i, n in enumerate(('shelf1', 'shelf2', 'shelf1')): a = ZW - c['z1'] + i * 1.2; shine(left, a + .04, a + 1.16, 1.25, 2.45, n, (1, 1, 1), .85, .06, (0, .02, 1, .98)); block(left, a, a + 1.2, 1.2, 2.5, .055, 'metal', (.3, .33, .5), .01, bottom=True)
v, st = [], 12  # an awning in stripes
for i in range(st): a, b = ZW - c['z1'] - .1 + i * 3.8 / st, ZW - c['z1'] - .1 + (i + 1) * 3.8 / st; quad('solid', [left(a, 2.62, 1.15), left(b, 2.62, 1.15), left(b, 3.05, .1), left(a, 3.05, .1)], 'white', (0, 0, 1, 1), (1.5, 1.4, 1.3) if i % 2 else (1.3, .2, .16)); quad('solid', [left(a, 2.44, 1.15), left(b, 2.44, 1.15), left(b, 2.62, 1.15), left(a, 2.62, 1.15)], 'white', (0, 0, 1, 1), (1.5, 1.4, 1.3) if i % 2 else (1.3, .2, .16)); quad('solid', [left(a, 2.44, 1.145), left(a, 2.62, 1.145), left(b, 2.62, 1.145), left(b, 2.44, 1.145)], 'white', (0, 0, 1, 1), (.8, .4, .36)); quad('solid', [left(a, 3.045, .1), left(b, 3.045, .1), left(b, 2.615, 1.15), left(a, 2.615, 1.15)], 'white', (0, 0, 1, 1), (.8, .4, .36))
shine(left, ZW - 4.45, ZW - 3.55, 3.12, 4.3, 'cay', (1, 1, 1), 1, .10, (.05, .0, .95, 1)); block(left, ZW - 4.5, ZW - 3.5, 3.08, 4.34, .09, 'white', (.06, .06, .1), .03, bottom=True)
for i, t in enumerate(((1.4, .9, .3), (.3, .9, 1.2), (1.3, .35, .3))): lathe('solid', [(.05, 1.07), (.055, 1.2), (.05, 1.2), (.045, 1.1), (0, 1.1)], (c['x1'] - .2, 0, c['z0'] + .7 + i * .9), 'white', t, 12)
lathe('solid', [(.16, 1.07), (.2, 1.12), (.2, 1.42), (.12, 1.5), (.05, 1.54), (0, 1.56)], (c['x1'] - .32, 0, c['z1'] - .5), 'metal', (1.6, 1.4, 1.1), 20)
for s in L['STOOLS']: o = (s['x'], 0, s['z']); lathe('solid', [(.2, 0), (.19, .03), (.035, .05), (.035, .64), (.12, .68)], o, 'metal', STEEL, 16); lathe('solid', [(.12, .68), (.21, .69), (.22, .74), (.19, .78), (0, .78)], o, 'white', (1.4, .25, .2), 20)

# ---- machines on the right: three cabinets with screens
c = L['MACHINES']; n = 4; w = (c['z1'] - c['z0']) / n
for i in range(n):
    z = c['z0'] + (i + .5) * w; t = [(.2, .4, 1.5), (1.3, .25, .5), (.2, 1.0, .8), (1.3, .8, .2)][i]; g = [BLUE, PINK, AQUA, (1, .85, .3)][i]; k = lambda a, y, o: right(z + a, y, o); h = w / 2 - .05
    prof = [(.0, 0), (1.15, 0), (1.15, .85), (1.28, .95), (1.02, 1.08), (.86, 1.72), (1.05, 1.78), (1.05, 2.0), (0, 2.0)]
    for j, ((o0, y0), (o1, y1)) in enumerate(zip(prof[1:], prof[2:])):
        q = [k(-h, y0, o0), k(h, y0, o0), k(h, y1, o1), k(-h, y1, o1)]
        if j == 3: quad('solid', q, 'white', (0, 0, 1, 1), (.07, .07, .1)); e = lambda f, u: tuple(a + (b - a) * u for a, b in zip(k(f, y0 + .06, o0 + .006), k(f, y1 - .06, o1 + .006))); glow([e(-h + .08, 0), e(h - .08, 0), e(h - .08, 1), e(-h + .08, 1)], ['room3', 'poster', 'shelf3', 'poster'][i], (1, 1, 1), 1.0)
        elif j == 5: glow(q, 'plain', g, .9)
        else: quad('solid', q, 'white', (0, 0, 1, 1), t if j in (0, 6) else (.2, .2, .3))
    for s in (-1, 1): f = [k(s * h, y, o) for o, y in prof]; add('solid', f if s < 0 else f[::-1], [tuple(range(len(prof)))], [at('white', .5, .5)] * len(prof), t)
    glow([k(-h + .06, .25, 1.156), k(h - .06, .25, 1.156), k(h - .06, .62, 1.156), k(-h + .06, .62, 1.156)], 'arrows' if i % 2 else 'poster', g, .6); tube('solid', [k(-.12, 1.0, 1.18), k(-.12, 1.13, 1.2)], .012, 'metal', STEEL, 6); ball('solid', k(-.12, 1.15, 1.2), .035, 'white', (1.6, .2, .2), 10); [lathe('glow', [(.028, 0), (.026, .02), (0, .024)], tuple(a + b for a, b in zip(k(.05 + q * .08, 1.02, 1.15), (0, 0, 0))), 'plain', cc, 10) for q, cc in enumerate((RED, AQUA, (1, .9, .3)))]
shine(right, 2.45, 4.35, 2.45, 3.5, 'kebap', (1, 1, 1), 1, .10, (.02, .2, .98, .8)); block(right, 2.4, 4.4, 2.4, 3.55, .09, 'white', (.06, .06, .1), .03, bottom=True)
shine(right, 6.6, 7.6, 1.5, 3.3, 'sine', (1, 1, 1), 1, .10, (.08, 0, .92, 1)); block(right, 6.55, 7.65, 1.45, 3.35, .09, 'white', (.06, .06, .1), .03, bottom=True)
shine(left, 1.2, 3.0, 1.7, 2.9, 'cicek', (1, 1, 1), 1, .10, (.02, .1, .98, .9)); block(left, 1.15, 3.05, 1.65, 2.95, .09, 'white', (.06, .06, .1), .03, bottom=True)
for a, n in ((1.55, 'shelf3'), (10.5, 'shelf1')):  # shop windows in the back wall
    shine(back, a, a + 2.0, .75, 2.75, n, (1, 1, 1), .8, .05); block(back, a - .08, a + 2.08, .65, 2.83, .045, 'metal', (.3, .33, .5), .01, bottom=True); [block(back, a + q - .03, a + q + .03, .72, 2.78, .1, 'metal', STEEL, .012) for q in (0, 1.0, 2.0)]; [block(back, a - .03, a + 2.03, y, y + .06, .1, 'metal', STEEL, .012, bottom=True) for y in (.70, 2.74)]
    shine(back, a + .1, a + 1.9, 2.98, 3.95, 'kitap' if n == 'shelf1' else 'plak', (1, 1, 1), 1, .10, (.04, .12, .96, .88)); block(back, a + .05, a + 1.95, 2.93, 4.0, .09, 'white', (.06, .06, .1), .03, bottom=True)

# ---- front: two sofas in the colours of the teams under their goal nets, a big screen between
for d, t, g in zip(L['SOFAS'], ((1.5, .28, .18), (.16, .5, 1.5)), (RED, BLUE)):
    x0, x1, z0, z1 = d['x0'], d['x1'], d['z0'], d['z1']; box('solid', (x0, .08, z0 + .05), (x1, .3, z1), 'white', tuple(c * .5 for c in t), .05); n = 3; w = (x1 - x0 - .4) / n
    for i in range(n): a = x0 + .2 + i * w; box('solid', (a + .01, .3, z0), (a + w - .01, .5, z1 - .3), 'white', t, .08); box('solid', (a + .01, .45, z1 - .36), (a + w - .01, .98, z1 - .1), 'white', t, .1)
    for a in (x0, x1 - .2): box('solid', (a, .08, z0 + .02), (a + .2, .7, z1), 'white', tuple(c * .8 for c in t), .07)
    glow([(x0 + .1, .05, z0 + .046), (x0 + .1, .1, z0 + .046), (x1 - .1, .1, z0 + .046), (x1 - .1, .05, z0 + .046)], 'plain', g); m = (x0 + x1) / 2; a0, a1 = XW - x1, XW - x0
    for u, v in (((a0, 1.35), (a0, 3.5)), ((a1, 1.35), (a1, 3.5)), ((a0, 3.5), (a1, 3.5))): tube('solid', [front(u[0], u[1], .32), front(v[0], v[1], .32)], .06, 'white', (1.7, 1.7, 1.8), 10)
    for i in range(1, 12): u = a0 + (a1 - a0) * i / 12; tube('solid', [front(u, 1.35, .1), front(u, 3.44, .1), front(u, 3.5, .32)], .009, 'white', (1.2, 1.2, 1.35), 4)
    for i in range(8): y = 1.4 + i * .27; tube('solid', [front(a0, y, .32), front(a0 + .04, y, .1), front(a1 - .04, y, .1), front(a1, y, .32)], .009, 'white', (1.2, 1.2, 1.35), 4)
shine(front, 5.35, 8.65, 1.3, 3.3, 'room3', BLUE, .25, .06); block(front, 5.25, 8.75, 1.2, 3.4, .05, 'metal', (.25, .28, .42), .03, bottom=True); shine(front, 6.05, 7.95, 1.4, 3.2, 'poster', (1, 1, 1), 1.1, .08); [shine(front, a, a + .5, 1.9, 2.7, 'arrows', c, 1, .08, r) for a, c, r in ((5.45, BLUE, (1, 0, 0, 1)), (8.05, RED, (0, 0, 1, 1)))]
for q in L['PLANTS']: pot(q['x'], q['z'], 1.6, 0)

# ---- the stand of the ball, steel under the ceiling, lamps in the colours of the street
o = (B['x'], 0, B['z']); lathe('solid', [(1.2, 0), (1.2, .1), (1.12, .14), (1.0, .14)], o, 'metal', STEEL, 40); lathe('solid', [(1.0, .14), (.62, .3), (.55, .42), (.62, .5), (.5, .52), (0, .40)], o, 'metal', (.5, .56, .8), 40); lathe('glow', [(1.125, .145), (1.02, .145)], o, 'plain', AQUA, 48); lathe('glow', [(.63, .44), (.635, .48)], o, 'plain', PINK, 40)
ceiling(lambda x, z: ('metal', quarter(x, z), (.2, .22, .36)))
for z in (2.0, 5.0, 8.0): [quad('solid', [(x, H - .55, z), (x + 1, H - .55, z), (x + 1, H - .02, z), (x, H - .02, z)], 'truss', (0, 0, 1, 1), STEEL) or quad('solid', [(x + 1, H - .55, z - .02), (x, H - .55, z - .02), (x, H - .02, z - .02), (x + 1, H - .02, z - .02)], 'truss', (0, 0, 1, 1), STEEL) for x in range(int(XW))]; beam((0, z - .01), (XW, z - .01), .16, .08, 'metal', STEEL, H - .5)
for i, x in enumerate((2.2, 5.4, 8.6, 11.8)):
    for z in (2.0, 5.0, 8.0): t = [RED, WARM, WARM, BLUE][i]; lathe('solid', [(.17, H - .98), (.17, H - .7), (.08, H - .58)], (x, 0, z), 'white', (.12, .12, .18), 18); disc('glow', (x, H - .975, z), .15, 'plain', tuple(min(1.2, c * 1.0 + .25) for c in t), 18) if False else add('glow', [(x + math.sin(k) * .15, H - .97, z - math.cos(k) * .15) for k in np.linspace(0, math.tau, 19)[:-1]], [tuple(range(18))[::-1]], [at('plain', .5, .5)] * 18, tuple(min(1.2, c + .25) for c in t)); down(x, z, 46 if t is WARM else 58, tuple(min(1, c * .8 + .28) for c in t), H - .98, .3, 125)
for p, a, y, c, e in ((back, 2.5, 1.9, (.6, .75, 1), 24), (back, 11.5, 1.9, WARM, 24), (left, ZW - 4, 2.0, (.6, 1, .8), 22), (right, 3.4, 2.8, PINK, 26), (right, 7.1, 2.4, (1, .75, .3), 20), (left, 2.1, 2.3, (.6, 1, .6), 18), (front, 7, 2.3, (.8, .5, 1), 26)): light('POINT', e, c, p(a, y, .7), shadow_soft_size=.35)
light('POINT', 18, AQUA, (B['x'], .5, B['z'] + 1.5), shadow_soft_size=.3)
