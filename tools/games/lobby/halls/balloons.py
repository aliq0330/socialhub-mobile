"""Balon Savaşı: the balloon workshop in the clouds: cream planks, striped canvas under the beams, a great window to the sky. The balloons over the basket live in the app."""
TILES.update(sheet(['floor', 'planks', 'sky', 'metal', 'wicker', 'yellow', 'purple', 'blue', 'wood', 'truss', 'how', 'gun', 'catch', 'plaster', 'light', 'white']))
GLOWS.update(sheet([None] * 8 + ['sign', 'arrows', 'amber', 'plain']), west=(0, 0, .25 * 2, .5), east=(.5, 0, 1, .5))
TILE_PIC, GLOW_PIC = f'{ASSETS}/balloons/lobby_tiles.jpg', f'{ASSETS}/balloons/lobby_glow.jpg'; AIR = ((.72, .86, 1), .28); GLOW = 4.0
YEL, PUR, RED, SKY, MINT, WHITE_ = (1.45, .85, .12), (.42, .16, 1.35), (1.4, .24, .26), (.22, .72, 1.4), (.22, 1.15, .75), (1.5, 1.45, 1.35); BRASS, WOOD, CREAM = (1.5, 1.05, .4), (1.15, 1.0, .9), (1.2, 1.18, 1.12)
B, G0, G1, GT = L['BASKET'], L['GATE']['from'], L['GATE']['to'], L['GATE']['top']; O = (B['x'], 0, B['z']); MID = (G0 + G1) / 2

# ---- floor: honey planks, a round carpet of canvas in the colours of the teams
floor(lambda x, z: ('floor', quarter(x, z), (1.25, 1.2, 1.12)))
n = 24
for i in range(n): a, b = i / n * math.tau, (i + 1) / n * math.tau; c = [YEL, WHITE_, PUR, WHITE_][i % 4]; add('solid', [(O[0] + math.sin(k) * r, .009, O[2] + math.cos(k) * r) for k, r in ((a, 1.5), (a, 2.7), (b, 2.7), (b, 1.5))], [(0, 1, 2, 3)], [at('white', .5, .5)] * 4, tuple(v * .92 for v in c))
disc('solid', (O[0], .012, O[2]), 2.78, 'white', BRASS, 72, 2.70)

# ---- walls: blue planks below, cream above, a rail between; the window
hole = [(G0, G1, .55, GT)]
for p, n in SIDES:
    rows(p, n, [(0, .16, ['white'], (.30, .20, .14)), (.16, 1.25, ['sky'], (1.05, 1.1, 1.15), 2), (1.37, H, ['planks'], (1.16, 1.14, 1.1), 2)], hole if p is back else ())
    for a, b in ([(0, G0 - .25), (G1 + .25, n)] if p is back else [(0, n)]): block(p, a, b, 1.25, 1.37, .08, 'wood', WOOD, .025)
    block(p, 0, n, .14, .2, .05, 'white', WHITE_, .012); block(p, 0, n, H - .3, H - .12, .16, 'wood', WOOD, .03, bottom=True)
def post(p, a, w=.3): block(p, a - w / 2, a + w / 2, 0, H, .2, 'wood', WOOD, .04); block(p, a - w / 2 - .04, a + w / 2 + .04, 0, .34, .25, 'metal', (.8, .66, .4), .03)
for p, q in ((back, (.16, 3.0, 11.0, XW - .16)), (front, (.16, 4.85, 9.15, XW - .16)), (left, (3.3,)), (right, (6.7,))): [post(p, a) for a in q]

# ---- the great window: two halves of the sky, an arch of brass, bars, a sill with flowers
for a, b, name in ((G0, MID, 'west'), (MID, G1, 'east')): shine(back, a, b, .55, GT, name, (1, 1, 1), .85, .015)
for a in (G0, MID, G1): block(back, a - .09, a + .09, .45, GT + .1, .15, 'white', WHITE_, .03)
for i in (1, 2, 4, 5): a = G0 + (G1 - G0) * i / 6; block(back, a - .025, a + .025, .55, GT, .07, 'white', WHITE_, .01)
for y in (1.6, 2.65): block(back, G0, G1, y - .025, y + .025, .07, 'white', WHITE_, .01, bottom=True)
block(back, G0 - .2, G1 + .2, GT, GT + .24, .24, 'wood', WOOD, .04, bottom=True); block(back, G0 - .25, G1 + .25, .40, .56, .34, 'wood', WOOD, .04, bottom=True)
for i in range(9): x = G0 + .35 + i * (G1 - G0 - .7) / 8; lathe('solid', [(.05, .56), (.09, .7), (.075, .7), (0, .68)], (x, 0, .22), 'white', [YEL, RED, PUR, SKY][i % 4], 12); plant(x, .67, .22, .22, [0, 0, 2, 3][i % 4], 6)
for i in range(3): light('AREA', 62, (.80, .90, 1), (G0 + 1 + i * 1.8, 2.3, .28), shape='RECTANGLE', size=1.8, size_y=2.8, turn=(0, math.pi, 0)) if False else light('POINT', 34, (.86, .94, 1), (G0 + 1 + i * 1.8, 2.3, .95), shadow_soft_size=.6)

# ---- drapes beside the window and under the ceiling: striped canvas that hangs in bows
def drape(p, a, b, y0, y1, name, sag=.0, o=.14, m=14):
    for i in range(m):
        u, v = i / m, (i + 1) / m; f = lambda t: (p(a + (b - a) * t, y0 + sag * (1 - (2 * t - 1) ** 2) * -1, o + .05 * math.sin(t * m * 1.1)), p(a + (b - a) * t, y1, o + .05 * math.sin(t * m * 1.1 + .5)))
        (q0, q1), (r0, r1) = f(u), f(v); quad('solid', [q0, r0, r1, q1], name, (u, 0, v, 1), (1.15, 1.12, 1.08))
drape(back, G0 - .95, G0 - .26, .35, GT + .1, 'yellow'); drape(back, G1 + .26, G1 + .95, .35, GT + .1, 'purple')
drape(back, G0 - .3, G1 + .3, GT - .12, GT + .5, 'yellow', .26, .3, 26)

# ---- left: a workbench, tools on the wall, balloons in the making
c = L['BENCH']; x1 = c['x1']
box('solid', (.05, .86, c['z0']), (x1, .98, c['z1']), 'light', (1.2, 1.1, 1.0), .03, bottom=True); [box('solid', (.1, 0, z), (x1 - .08, .87, z + .14), 'wood', WOOD, .02) for z in (c['z0'] + .06, 4.0, c['z1'] - .2)]
box('solid', (.1, .28, c['z0'] + .1), (x1 - .15, .34, c['z1'] - .1), 'wood', WOOD, .01, bottom=True)
for i, t in enumerate((YEL, PUR, RED, SKY, MINT, YEL, PUR)): z = c['z0'] + .5 + i * .53; box('solid', (.25, .34, z - .18), (.9, .66, z + .18), 'light', (.9, .8, .7), .02); [ball('solid', (.40 + k * .19, .68, z + (.06 if k % 2 else -.06)), .12, 'white', t, 12, True) for k in range(3)] if False else [ball('solid', (.40 + k * .19, .66, z + (.05 if k % 2 else -.05)), .13, 'white', t, 12) for k in range(3)]
for i, t in enumerate((YEL, PUR, SKY, RED)):  # tins of paint
    z = c['z0'] + .35 + i * .3; lathe('solid', [(.10, .98), (.10, 1.18), (.085, 1.18), (.08, 1.15), (0, 1.15)], (.35 + .12 * (i % 2), 0, z), 'metal', (1.2, 1.2, 1.2), 16, tints={3: t, 4: t})
lathe('solid', [(.24, .98), (.24, 1.01), (.05, 1.04), (.05, 1.3), (.0, 1.32)], (.62, 0, 4.1), 'metal', (1.1, 1.1, 1.15), 20); ball('solid', (.62, 1.58, 4.1), .27, 'white', RED, 22)  # one is being blown up
for i in range(3): z = 4.9 + i * .42; tube('solid', [(.42, 1.06, z - .02), (.80, 1.06, z + .05)], .05, 'white', [SKY, YEL, PUR][i], 10); tube('solid', [(.78, 1.06, z + .05), (.92, 1.06, z + .07)], .035, 'white', (.25, .28, .4), 10); ball('solid', (.56, 1.15, z), .062, 'white', (1.2, 1.4, 1.5), 12); tube('solid', [(.48, 1.05, z), (.44, 1.0, z - .12)], .028, 'white', (.25, .28, .4), 8)
for a, name in ((ZW - 5.9, 'gun'), (ZW - 4.3, 'how'), (ZW - 2.65, 'catch')): panel(left, a - .62, a + .62, 1.75, 3.0, name, (1.12, 1.12, 1.12), (0, 0, 1, 1), .045); block(left, a - .69, a + .69, 1.68, 3.07, .04, 'light', (1.2, 1.1, 1.0), .015, bottom=True)
shine(left, 1.0, 2.7, 1.9, 3.6, 'sign', (1, 1, 1), 1.0, .10); block(left, .92, 2.78, 1.82, 3.68, .09, 'wood', (.6, .5, .5), .03, bottom=True); light('POINT', 14, (1, .75, .7), left(1.85, 2.7, .6), shadow_soft_size=.3)

# ---- right: shelves full of boxes and folded canvas, bunches of balloons that wait
c = L['RACK']; x0 = c['x0']
for z in (c['z0'], (c['z0'] + c['z1']) / 2 - .05, c['z1'] - .1): box('solid', (x0 + .05, 0, z), (XW - .02, 2.7, z + .1), 'wood', WOOD, .015)
for k, y in enumerate((.12, .95, 1.8, 2.66)): box('solid', (x0 + .02, y, c['z0']), (XW - .02, y + .06, c['z1']), 'light', (1.15, 1.05, .95), .012, bottom=True)
q = random.Random(3)
for y in (.18, 1.01, 1.86):
    z = c['z0'] + .18
    while z < c['z1'] - .5:
        w = q.uniform(.34, .52); t = q.choice([YEL, PUR, RED, SKY, MINT, WHITE_])
        if (z < (c['z0'] + c['z1']) / 2 + .06) and (z + w > (c['z0'] + c['z1']) / 2 - .08): z = (c['z0'] + c['z1']) / 2 + .1; continue
        if q.random() < .5: h = q.uniform(.3, .56); box('solid', (x0 + .1, y, z), (XW - .1, y + h, z + w), 'light', (1.1, .98, .86), .015); box('solid', (x0 + .092, y + h * .35, z + .06), (x0 + .13, y + h * .75, z + w - .06), 'white', t, .005)
        else:
            for j in range(3): tube('solid', [(x0 + .12, y + .1 + j * .17, z + w / 2), (XW - .12, y + .1 + j * .17, z + w / 2)], .085, ['yellow', 'purple', 'blue'][(j + int(z * 3)) % 3], (1.15, 1.15, 1.15), 14) if w > .2 else None
        z += w + .06
for z, cs in ((2.5, (YEL, RED, SKY)), (5.7, (PUR, MINT, YEL))):  # bunches above the shelf
    for k, t in enumerate(cs): p = (x0 + .45 + .12 * (k - 1), 3.35 + .16 * (k % 2), z + (k - 1) * .42); ball('solid', p, .29, 'white', t, 20); tube('solid', [(p[0], p[1] - .28, p[2]), (x0 + .5, 2.75, z)], .007, 'white', WHITE_, 4)
shine(right, 7.3, 8.7, 1.8, 3.2, 'arrows', (1, .9, .6), .5, .08, (0, .02, 1, .98)) if False else panel(right, 7.45, 8.75, 1.75, 3.05, 'how', (1.12, 1.12, 1.12), (0, 0, 1, 1), .045); block(right, 7.38, 8.82, 1.68, 3.12, .04, 'light', (1.2, 1.1, 1.0), .015, bottom=True)

# ---- corners at the back: bottles of gas, crates with more
for i, t in enumerate((RED, SKY, YEL, MINT)): x = .32 + i * .36; z = .40 + .12 * (i % 2); lathe('solid', [(.155, 0), (.155, 1.12), (.12, 1.24), (.055, 1.3), (.055, 1.36), (.0, 1.36)], (x, 0, z), 'white', t, 20); lathe('solid', [(.03, 1.36), (.03, 1.44), (.075, 1.45), (.075, 1.49), (0, 1.49)], (x, 0, z), 'metal', BRASS, 12); lathe('solid', [(.159, .5), (.159, .62)], (x, 0, z), 'white', WHITE_, 20)
tube('solid', [(.03, 1.0, .62), (1.62, 1.0, .62)], .02, 'metal', BRASS, 8)
k = L['CRATES']
for (x, z, y, s) in ((12.3, .1, 0, .82), (13.16, .1, 0, .8), (12.72, .12, .82, .74)): box('solid', (x, y, z), (x + s, y + s, z + s), 'light', (1.05, .92, .8), .02); [box('solid', (x - .012, y + v, z - .012), (x + s + .012, y + v + .08, z + s + .012), 'wood', WOOD, .01) for v in (.03, s - .11)]; panel(lambda t, yy, o=0.0: (x + t, y + yy, z + s + o), .2, s - .2, .2, s - .2, 'yellow' if x < 13 else 'purple', (1.1, 1.1, 1.1), (0, 0, 1, 1), .014)
for i, t in enumerate((YEL, PUR, RED)): ball('solid', (12.95 + (i - 1) * .3, 1.76 + .1 * (i % 2), .5), .2, 'white', t, 18)

# ---- front: two sofas in the colours of the teams, posters and a round clock-like target between
for d, t, name in zip(L['SOFAS'], (YEL, PUR), ('yellow', 'purple')):
    x0, x1, z0, z1 = d['x0'], d['x1'], d['z0'], d['z1']; box('solid', (x0, .06, z0 + .05), (x1, .3, z1), 'wicker', (1.3, 1.3, 1.3), .04); n = 3; w = (x1 - x0 - .4) / n
    for i in range(n): a = x0 + .2 + i * w; box('solid', (a + .01, .3, z0), (a + w - .01, .5, z1 - .3), 'white', t if i % 2 == 0 else WHITE_, .08); box('solid', (a + .01, .45, z1 - .36), (a + w - .01, .98, z1 - .1), 'white', WHITE_ if i % 2 == 0 else t, .1)
    for a in (x0, x1 - .2): box('solid', (a, .06, z0 + .02), (a + .2, .7, z1), 'wicker', (1.3, 1.3, 1.3), .05)
    a0 = XW - (x0 + x1) / 2; panel(front, a0 - 1.45, a0 + 1.45, 1.7, 3.5, name, (1.12, 1.1, 1.08), (0, 0, 1, 1), .03); block(front, a0 - 1.52, a0 + 1.52, 3.5, 3.6, .1, 'wood', WOOD, .02, bottom=True)
    for i, c_ in enumerate((YEL, RED, PUR)): q_ = front(a0 + (i - 1) * .55, 2.75 - .1 * (i % 2 == 0), .06); ball('solid', q_, .27, 'white', c_, 20); tube('solid', [(q_[0], q_[1] - .27, q_[2]), front(a0, 1.85, .05)], .009, 'white', (.3, .3, .5), 4)
for r, t, k_ in ((.95, WHITE_, .03), (.78, RED, .036), (.6, WHITE_, .042), (.42, SKY, .048), (.22, YEL, .054)): m_ = 40; add('solid', [front(7 + math.sin(i / m_ * math.tau) * r, 2.45 + math.cos(i / m_ * math.tau) * r, k_) for i in range(m_)][::-1], [tuple(range(m_))], [at('white', .5, .5)] * m_, t)
tube('solid', [front(7 + math.sin(i / 40 * math.tau) * .97, 2.45 + math.cos(i / 40 * math.tau) * .97, .05) for i in range(41)], .035, 'metal', BRASS, 8)
for a, u in ((7.12, 2.52), (6.7, 2.2)): tube('solid', [front(a, u, .05), front(a + .05, u + .03, .34)], .018, 'white', PUR, 6)
light('POINT', 16, (1, .9, .75), front(7, 2.7, .9), shadow_soft_size=.4)

# ---- the stage of the basket and the basket: wicker, a brass rim, sandbags, four ropes that end above
lathe('solid', [(1.25, 0), (1.25, .10), (1.2, .13), (0, .13)], O, 'light', (1.15, 1.05, .95), 48); lathe('solid', [(1.262, .03), (1.262, .07)], O, 'white', BRASS, 48)
def wick(prof, inner=False):
    m_ = 28
    for i in range(m_):
        a, b = i / m_ * math.tau, (i + 1) / m_ * math.tau
        for j, ((r0, y0), (r1, y1)) in enumerate(zip(prof, prof[1:])):
            q_ = [(O[0] + math.sin(k_) * r, y, O[2] + math.cos(k_) * r) for k_, r, y in ((a, r0, y0), (b, r0, y0), (b, r1, y1), (a, r1, y1))]; quad('solid', q_[::-1] if inner else q_, 'wicker', ((i % 4) / 4, j / 2, (i % 4 + 1) / 4, (j + 1) / 2), (1.45, 1.4, 1.3))
wick([(.60, .13), (.68, .55), (.74, .98)]); wick([(.54, .2), (.62, .55), (.68, .98)], True); disc('solid', (O[0], .2, O[2]), .56, 'light', (.8, .7, .6), 28)
tube('solid', [(O[0] + math.sin(i / 32 * math.tau) * .71, 1.0, O[2] + math.cos(i / 32 * math.tau) * .71) for i in range(33)], .06, 'white', (.75, .30, .14), 10)
for i in range(4):
    a = i * math.pi / 2 + math.pi / 4; s_, c_ = math.sin(a), math.cos(a); tube('solid', [(O[0] + s_ * .71, 1.0, O[2] + c_ * .71), (O[0] + s_ * .1, 1.75, O[2] + c_ * .1)], .014, 'white', WHITE_, 5)
    ball('solid', (O[0] + s_ * .84, .62, O[2] + c_ * .84), .12, 'wicker', (1.5, 1.45, 1.4), 14); tube('solid', [(O[0] + s_ * .84, .72, O[2] + c_ * .84), (O[0] + s_ * .74, 1.0, O[2] + c_ * .74)], .012, 'white', WHITE_, 5)
ball('solid', (O[0], 1.76, O[2]), .07, 'metal', BRASS, 14)

# ---- under the ceiling: planks, beams, flags on strings, canvas, warm lamps
ceiling(lambda x, z: ('planks', quarter(x, z), (.78, .76, .74)))
for z in (.9, 3.6, 6.4, 9.1): beam((0, z), (XW, z), .24, .3, 'wood', WOOD, H - .05)
for x in (3.4, 10.6): beam((x, 0), (x, ZW), .16, .16, 'wood', WOOD, H - .35)
for row, (z, y) in enumerate(((2.2, 4.55), (7.8, 4.55))):
    for a, b in ((.2, 4.8), (4.8, 9.2), (9.2, XW - .2)):
        pt = lambda t: (a + (b - a) * t, y - .55 * (1 - (2 * t - 1) ** 2), z); tube('solid', [pt(i / 12) for i in range(13)], .01, 'white', WHITE_, 4)
        for i in range(9): u = (i + .5) / 9; (x_, y_, z_), (x2, y2, _) = pt(u - .042), pt(u + .042); tri = [(x_, y_, z_), (x2, y2, z_), ((x_ + x2) / 2, min(y_, y2) - .34, z_)]; c_ = [YEL, PUR, RED, SKY, MINT][(i + row * 2) % 5]; add('solid', tri, [(0, 1, 2)[::-1]], [at('white', .5, .5)] * 3, c_); add('solid', [(p_[0], p_[1], p_[2] - .004) for p_ in tri], [(0, 1, 2)], [at('white', .5, .5)] * 3, c_)
for x in (1.9, 5.3, 8.7, 12.1):
    for z in (2.6, 6.0, 8.6): lathe('solid', [(.26, H - 1.0), (.2, H - .86), (.07, H - .74), (.06, H - .66)], (x, 0, z), 'white', (.95, .32, .16) if (x < 7) else (.34, .18, .9), 20); tube('solid', [(x, H - .68, z), (x, H - .05, z)], .012, 'white', (.3, .3, .4), 5); add('glow', [(x + math.sin(k_) * .22, H - .985, z - math.cos(k_) * .22) for k_ in np.linspace(0, math.tau, 19)[:-1]], [tuple(range(18))[::-1]], [at('amber', .5, .5)] * 18, (1, .92, .75)); down(x, z, 31, (1, .88, .70), H - 1.0, .4, 140)
