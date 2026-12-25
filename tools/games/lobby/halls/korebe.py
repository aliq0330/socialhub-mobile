"""Körebe: the fountain court of the palace. The surfaces are pieces of the game's own hall (`tools/games/korebe/atlas.py`); water and swinging lanterns live in the app."""
P = lambda *r: tuple(v / 900 for v in r)
TILES.update(star=P(4, 307, 206, 511), carpet=P(219, 302, 641, 504), plaster=P(655, 305, 828, 495), panel=P(164, 545, 352, 632), rail=P(164, 531, 352, 545), rosette=P(360, 524, 470, 636), coffer=P(478, 518, 603, 618), cream=P(610, 520, 716, 630), teal=P(724, 520, 824, 598),
             gold=P(3, 720, 100, 812), tulip=P(108, 722, 198, 812), silk=P(208, 700, 300, 808), kilim=P(314, 722, 420, 812), frieze=P(430, 722, 664, 798), wood=P(672, 702, 806, 806), moulding=P(84, 820, 366, 857), lattice=P(294, 4, 438, 270), arch=P(462, 8, 628, 266), curtain=P(112, 22, 232, 280), shaft=P(28, 80, 80, 210))
TILES['white'] = TILES['cream']
GLOWS.update(amber=P(376, 150, 402, 176), pane=P(350, 170, 384, 214))
TILE_PIC = GLOW_PIC = f'{ASSETS}/korebe/hall.jpg'; GLOW = 7.0
AIR = ((1, .92, .82), .2)
IVORY, GOLD, TEAL, MARBLE = (1.15, 1.12, 1.08), (1.25, 1.1, .9), (.9, 1.25, 1.2), (1.32, 1.36, 1.42)
D0, D1 = L['DOOR']['from'], L['DOOR']['to']; F = L['FOUNTAIN']

# ---- floor: ivory marble with lines of teal, carpets
def ground(x, z):
    far = max(abs(x + .5 - TX), abs(z + .5 - TZ)); r = quarter(x, z)
    return ('cream', r, (.98, .95, .92) if (x + z) % 2 else (.86, .82, .78))
floor(ground)
def line(x0, z0, x1, z1, w=.09, n='teal', t=TEAL, y=.006): flat('solid', min(x0, x1) - w / 2, min(z0, z1) - w / 2, max(x0, x1) + w / 2, max(z0, z1) + w / 2, y, n, t, (0, 0, 1, min(1, .2)))
for k, w, n, t in ((3.05, .2, 'teal', TEAL), (2.86, .05, 'gold', GOLD)):
    for a, b in (((-k, -k), (k, -k)), ((-k, k), (k, k)), ((-k, -k), (-k, k)), ((k, -k), (k, k))): line(TX + a[0], TZ + a[1], TX + b[0], TZ + b[1], w, n, t, .006 if a[1] == b[1] else .008)
disc('solid', (TX, .010, TZ), 2.5, 'teal', TEAL, 64, 2.36); disc('solid', (TX, .010, TZ), 2.30, 'gold', GOLD, 64, 2.25)
for i in range(8): a = (i + .5) / 8 * math.tau; add('solid', [(TX + math.sin(a + k) * r, .012, TZ + math.cos(a + k) * r) for k, r in ((0, 2.24), (.17, 1.85), (0, 1.45), (-.17, 1.85))], [(0, 1, 2, 3)], [at('silk' if i % 2 else 'teal', *q) for q in ((.5, 1), (.8, .5), (.5, 0), (.2, .5))], (1.3, 1.1, 1.1) if i % 2 else TEAL)
flat('solid', 5.0, 7.95, 8.0, 9.6, .014, 'carpet', (1.15, 1.1, 1.1)); flat('solid', 5.0, .35, 8.0, 1.75, .014, 'carpet', (1.15, 1.1, 1.1))
for x in (1.0, 10.9): flat('solid', x, 3.6, x + 1.1, 6.4, .012, 'kilim', (1.1, 1.05, 1.05))

# ---- walls: panels below, plaster with tulips, a frieze, a gilded edge
for p, n in SIDES:
    m = 2; k = [i * m for i in range(int(n / m) + 1)] + ([n] if n % m else [])
    rows(p, n, [(0, .14, ['wood'], (.7, .7, .7)), (1.26, 3.7, ['plaster'], (1.12, 1.06, 1.0), 2)])
    for a, b in zip(k, k[1:]): panel(p, a, b, .14, 1.16, 'panel', (1.25, 1.3, 1.3), (0, 0, 1, 1), .02); panel(p, a, b, 3.86, 4.42, 'frieze', IVORY, (0, 0, 1, 1), .01)
    block(p, 0, n, 1.16, 1.26, .07, 'moulding', GOLD, .02); block(p, 0, n, 3.72, 3.86, .09, 'moulding', GOLD, .02, bottom=True); block(p, 0, n, 4.42, 4.62, .16, 'moulding', GOLD, .03, bottom=True); block(p, 0, n, 4.62, H, .30, 'cream', IVORY, .03, bottom=True)
def pillar(p, a, w=.44, d=.26):
    block(p, a - w / 2 - .05, a + w / 2 + .05, 0, .5, d + .05, 'teal', TEAL, .03); block(p, a - w / 2 - .06, a + w / 2 + .06, .5, .58, d + .07, 'gold', GOLD, .02); block(p, a - w / 2, a + w / 2, .58, 3.5, d, 'shaft', (1.2, 1.17, 1.12), .05)
    block(p, a - w / 2 - .05, a + w / 2 + .05, 3.5, 3.58, d + .06, 'gold', GOLD, .02, bottom=True); block(p, a - w / 2 - .02, a + w / 2 + .02, 3.58, 4.0, d + .04, 'tulip', IVORY, .03); block(p, a - w / 2 - .09, a + w / 2 + .09, 4.0, 4.14, d + .1, 'gold', GOLD, .03, bottom=True)
def curtain(p, a, b, y0, y1, side, o=.10):
    """A heavy curtain in folds, held back at the side."""
    n = 26; v, uv, tt, f = [], [], [], []
    for i in range(n + 1):
        u = i / n
        for j, y in enumerate((y1, y0 + (y1 - y0) * .72, y0 + (y1 - y0) * .42, y0 + (y1 - y0) * .2, y0)):
            pull = (1, .86, .52, .62, .7)[j]; t = a + (b - a) * u * pull if side < 0 else b - (b - a) * u * pull; w = math.sin(u * math.tau * 4.5) * .055 * (1 if j != 2 else .5); v.append(p(t, y, o + .06 + w)); uv.append(at('silk', .5 + .4 * math.sin(u * 9), j / 4)); s = .75 + .45 * (math.cos(u * math.tau * 4.5 + 1.2) * .5 + .5); tt.append((1.5 * s, 1.25 * s, 1.25 * s))
    for i in range(n):
        for j in range(4): q = (i * 5 + j, i * 5 + j + 1, i * 5 + j + 6, i * 5 + j + 5); f.append(q if side < 0 else q[::-1])
    add('plants', v, f, uv, tt, True); w = (b - a) * .54; t0, t1 = (a, a + w) if side < 0 else (b - w, b); block(p, t0 - .02, t1, y0 + (y1 - y0) * .40, y0 + (y1 - y0) * .44, .24, 'gold', GOLD, .02, bottom=True)
def rod(p, a, b, y): tube('solid', [p(a - .15, y, .16), p(b + .15, y, .16)], .035, 'gold', GOLD); [ball('solid', p(t, y, .16), .07, 'gold', GOLD, 12) for t in (a - .17, b + .17)]
def window(p, a, w=1.55, y0=.95, y1=3.55, n='arch', drape=True):
    panel(p, a - w / 2, a + w / 2, y0, y1, n, (1.3, 1.25, 1.2), (0, 0, 1, 1), .05); block(p, a - w / 2 - .06, a + w / 2 + .06, y0 - .1, y0, .22, 'gold', GOLD, .02, bottom=True)
    if drape: curtain(p, a - w / 2 - .42, a - .05, .2, 3.62, -1); curtain(p, a + .05, a + w / 2 + .42, .2, 3.62, 1); rod(p, a - w / 2 - .42, a + w / 2 + .42, 3.64)
for a in (2.15, 6.5, 10.85): window(back, a, n='lattice' if a == 6.5 else 'arch', w=1.7 if a == 6.5 else 1.55)
for a in (.28, 4.3, 8.7, XW - .28): pillar(back, a)
for p in (left, right):
    for a in (.28, 2.0, ZW - 2.0, ZW - .28): pillar(p, a)
    for a in (3.4, 5.0, 6.6): window(p, a, 1.25, 1.55, 3.5, 'arch', False)
for a in (.28, 4.2, 8.8, XW - .28): pillar(front, a)
for a in (2.2, 10.8): window(front, a)

# ---- the door to the game: carved leaves under a gilded frame
a0, a1 = XW - D1, XW - D0; m = (a0 + a1) / 2
for a in (a0, m): [panel(front, a + .02, a + (a1 - a0) / 2 - .02, .1 + i * 1.08, .1 + (i + 1) * 1.08 - .03, 'star', (1.35, 1.3, 1.3), (0, 0, 1, 1), .06) for i in range(3)]; ball('solid', front(m + (.1 if a > a0 else -.1), 1.35, .13), .05, 'gold', GOLD, 12)
block(front, a0 - .24, a0, 0, 3.4, .2, 'gold', GOLD, .04); block(front, a1, a1 + .24, 0, 3.4, .2, 'gold', GOLD, .04); block(front, a0 - .3, a1 + .3, 3.36, 3.62, .26, 'moulding', GOLD, .04, bottom=True); panel(front, m - .34, m + .34, 3.55, 4.23, 'rosette', (1.3, 1.3, 1.3), (0, 0, 1, 1), .19)

# ---- fountain: basin with eight sides, a bowl on a stem
fx, fz, fr = F['x'], F['z'], F['r']; o = (fx, 0, fz)
lathe('solid', [(fr, 0), (fr, .1), (fr - .07, .13), (fr - .07, .46), (fr, .5), (fr, .58), (fr - .05, .61), (fr - .2, .61), (fr - .23, .57), (fr - .23, .3), (0, .3)], o, 'cream', MARBLE, 8, math.pi / 8, math.pi / 8 + math.tau, {9: (.35, .8, .85), 10: (.35, .8, .85)})
for i in range(8):
    a = i / 8 * math.tau; q = (fr - .07) * math.cos(math.pi / 8) + .012; c, s = math.cos(a), math.sin(a); e = lambda t, y: (fx + s * q + c * t, y, fz + c * q - s * t); quad('solid', [e(-.33, .17), e(.33, .17), e(.33, .43), e(-.33, .43)], 'frieze', (.1, .1, .6, .9), (1.3, 1.25, 1.2))
lathe('solid', [(.24, .3), (.2, .36), (.1, .46), (.085, .8), (.12, .86), (.2, .92), (.42, 1.02), (.5, 1.1), (.5, 1.14), (.45, 1.14), (.38, 1.09), (0, 1.07)], o, 'cream', MARBLE, 32); lathe('solid', [(.1, 1.07), (.055, 1.16), (.05, 1.3), (.1, 1.36), (.05, 1.46), (0, 1.5)], o, 'gold', GOLD, 20); disc('solid', (fx, 1.146, fz), .5, 'gold', GOLD, 40, .455)

# ---- divans with cushions, low tables with tea, urns with plants
for d, p, s in zip(L['DIVANS'], (left, right), (1, -1)):
    x0, x1 = d['x0'], d['x1']; z0, z1 = d['z0'], d['z1']; box('solid', (x0, 0, z0), (x1, .2, z1), 'star', (1.1, 1.0, .9), .03); box('solid', (x0 + (.0 if s < 0 else 0), .2, z0), (x1, .27, z1), 'moulding', GOLD, .02)
    n = 3; l = (z1 - z0) / n
    for i in range(n): a, b = z0 + i * l + .02, z0 + (i + 1) * l - .02; box('solid', (min(x0, x1) + .02, .27, a), (max(x0, x1) - .02, .46, b), 'silk', (1.5, 1.2, 1.2), .07, faces=dict(top=('kilim', (0, 0, 1, 1), (1.25, 1.15, 1.15))))
    for i in range(6):
        a = z0 + .45 + i * (z1 - z0 - .9) / 5; bx = .2 if s > 0 else XW - .2; box('solid', (-.1, 0, -.36), (.1, .5, .36), ['teal', 'silk', 'gold'][i % 3], [(1.3, 1.6, 1.5), (1.7, 1.3, 1.3), (1.2, 1.05, .8)][i % 3], .09, 0, (bx, .47, a))
for q in L['TABLES']:
    o = (q['x'], 0, q['z']); r = q['r']; lathe('solid', [(r * .75, 0), (r * .7, .06), (.12, .16), (.1, .34), (r * .8, .42), (r, .44), (r, .49), (r - .03, .505), (0, .505)], o, 'wood', (1.3, 1.1, 1.0), 24, tints={6: GOLD, 5: GOLD}); disc('solid', (o[0], .51, o[2]), r * .82, 'gold', GOLD, 32)
    lathe('solid', [(.07, .51), (.12, .56), (.11, .64), (.05, .7), (.06, .73), (.02, .78), (0, .79)], (o[0] - .08, 0, o[2] - .06), 'gold', (1.4, 1.2, .9), 16)
    for i in range(3): a = 1 + i * 1.5; g = (o[0] + math.sin(a) * .23, 0, o[2] + math.cos(a) * .23); lathe('solid', [(.05, .512), (.05, .52), (.022, .53), (.032, .56), (.026, .59), (.036, .62), (0, .615)], g, 'silk', (2.2, 1.2, .8), 10)
for q in L['URNS']: o = (q['x'], 0, q['z']); lathe('solid', [(.2, 0), (.22, .05), (.16, .1), (.3, .32), (.34, .5), (.27, .68), (.2, .74), (.25, .8), (.22, .8), (.2, .74), (0, .74)], o, 'teal', (1.4, 1.9, 1.8), 24, tints={0: GOLD, 1: GOLD, 6: GOLD, 7: GOLD, 9: (.1, .07, .05), 10: (.1, .07, .05)}); plant(q['x'], .74, q['z'], 1.15, 0, 14); plant(q['x'], .95, q['z'], .8, 0, 8)

# ---- ceiling: a coffered one of wood with a gilded star in the middle; the lanterns themselves hang in the app
for x in range(0, int(XW), 1):
    for z in range(0, int(ZW), 1): flat('solid', x, z, x + 1, z + 1, H, 'coffer', (1.15, 1.05, 1.0), (0, 0, 1, 1), True)
for x in (3.25, 9.75): beam((x, 0), (x, ZW), .3, .22, 'moulding', GOLD)
for z in (TZ - 3.25, TZ + 3.25): beam((0, z), (XW, z), .3, .21, 'moulding', GOLD)
flat('solid', TX - 2.2, TZ - 2.2, TX + 2.2, TZ + 2.2, H - .02, 'star', (1.35, 1.3, 1.3), (0, 0, 1, 1), True); lathe('solid', [(2.36, H - .12), (2.24, H - .12)][::-1], (TX, 0, TZ), 'gold', GOLD, 48)
for q in L['LANTERNS']: light('POINT', 130, (1, .84, .62), (q['x'], 3.0, q['z']), shadow_soft_size=.28)
light('AREA', 280, (1, .93, .82), (TX, H - .35, TZ), shape='DISK', size=3, spread=math.radians(150))
for x in (2.15, 6.5, 10.85): light('AREA', 42, (1, .9, .72), (x, 2.4, .5), shape='RECTANGLE', size=1.4, size_y=2.2, spread=math.radians(120), turn=(math.radians(70), 0, 0))
light('POINT', 22, (.5, .95, 1), (fx, .75, fz), shadow_soft_size=.3)
light('POINT', 40, (1, .74, .42), (6.5, 3.0, ZW - .9), shadow_soft_size=.25)
