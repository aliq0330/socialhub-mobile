"""Hangisi Sahte?: a classroom of the old school at night, moonlight through tall windows, warm lamps. The chair on the carpet that is not a chair lives in the app."""
TILES.update(sheet(['checker', 'planks', 'parquet', 'mosaic', 'tiles', 'concrete', 'paint', 'plaster', 'worn', 'oak', 'ply', 'metal', 'panels', 'books', None, None]))
q4 = lambda i, j, a, b, c, d: (i / 4 + a / 4, j / 4 + b / 4, i / 4 + c / 4, j / 4 + d / 4)
TILES.update(white=TILES['plaster'], worldmap=q4(2, 3, .02, .02, .98, .47), board=q4(2, 3, .02, .51, .98, .985), periodic=q4(3, 3, .01, .01, .57, .36), vending=q4(3, 3, .60, .02, .99, .48), locker=q4(3, 3, .005, .505, .248, .99), poster1=q4(3, 3, .505, .51, .745, .745), poster2=q4(3, 3, .755, .51, .995, .745), poster3=q4(3, 3, .505, .755, .745, .99), poster4=q4(3, 3, .755, .755, .995, .99))
GLOWS.update(sheet(['night', 'night2', 'owl', 'ask', 'amber', 'out']))
TILE_PIC, GLOW_PIC = f'{ASSETS}/hideseek/tiles.jpg', f'{ASSETS}/hideseek/lobby_glow.jpg'; AIR = ((.62, .72, 1), .5); GLOW = 4.0
WOOD, OAK, CREAM, BLUE, BRASS = (1.5, 1.4, 1.35), (1.35, 1.25, 1.2), (1.3, 1.24, 1.1), (.62, .9, 1.15), (1.6, 1.15, .45)
C, D, D0, D1 = L['CARPET'], L['DESK'], L['DOOR']['from'], L['DOOR']['to']

floor(lambda x, z: ('checker', quarter(x, z), (1.55, 1.5, 1.5)))
disc('solid', (C['x'], .010, C['z']), C['r'], 'plaster', (.10, .16, .42), 64, C['r'] - .16); disc('solid', (C['x'], .012, C['z']), C['r'] - .16, 'plaster', (1.5, .72, .16), 64, C['r'] - .3); disc('solid', (C['x'], .010, C['z']), C['r'] - .3, 'plaster', (.07, .42, .40), 64)
for i in range(16): a = i / 16 * math.tau; add('solid', [(C['x'] + math.sin(a + k) * r, .014, C['z'] + math.cos(a + k) * r) for k, r in ((0, 1.3), (.1, .82), (0, .6), (-.1, .82))], [(0, 1, 2, 3)], [at('plaster', .5, .5)] * 4, (1.6, 1.4, 1.0) if i % 2 else (1.5, .72, .16))

# ---- walls: oak wainscot, painted plaster, a rail
WIN = L['WINDOWS']; hole = [(ZW - w['to'], ZW - w['from'], .95, 3.35) for w in WIN]
LINES = [(0, .16, ['oak'], (.9, .85, .85)), (.16, 1.15, ['oak'], WOOD), (1.24, H, ['plaster'], (.42, .66, .70), 3)]
for p, n in SIDES:
    rows(p, n, LINES, hole if p is left else ()); block(p, 0, n, 1.12, 1.24, .07, 'ply', WOOD, .02) if p is not left else None; block(p, 0, n, 0, .15, .05, 'oak', (1.0, .95, .9), .02); block(p, 0, n, H - .2, H, .10, 'ply', OAK, .03, bottom=True)
    for i in range(int(n)):
        t = i + .5
        if p is left and any(h[0] - .1 < t < h[1] + .1 for h in hole): y1 = .82
        else: y1 = 1.02
        for a, b, c, d in ((t - .40, t + .40, .24, .27), (t - .40, t + .40, y1 - .03, y1), (t - .40, t - .37, .27, y1 - .03), (t + .37, t + .40, .27, y1 - .03)): block(p, a, b, c, d, .022, 'ply', OAK, .008, bottom=True)
for i, (w, h) in enumerate(zip(WIN, hole)):  # windows with bars, a deep sill, the night behind
    a, b, y0, y1 = h; m = (a + b) / 2; p = left; e = -.32
    for q in ([p(a, y0, 0), p(a, y0, e), p(a, y1, e), p(a, y1, 0)][::-1], [p(b, y0, 0), p(b, y0, e), p(b, y1, e), p(b, y1, 0)], [p(a, y1, 0), p(a, y1, e), p(b, y1, e), p(b, y1, 0)][::-1]): quad('solid', q[::-1], 'plaster', (0, 0, .3, 1), (.75, .85, .9))
    glow([p(a, y0, e), p(b, y0, e), p(b, y1, e), p(a, y1, e)], 'night' if i == 1 else 'night2', (1, 1, 1), 1.25)
    block(p, a - .1, b + .1, y0 - .12, y0, .24, 'ply', WOOD, .03, bottom=True); quad('solid', [p(a, y0, 0), p(b, y0, 0), p(b, y0, e), p(a, y0, e)], 'ply', (0, 0, 1, .3), WOOD)
    for u in (a, b): block(p, u - .09, u + .09, y0, y1 + .1, .07, 'ply', WOOD, .02)
    block(p, a - .16, b + .16, y1, y1 + .16, .11, 'ply', WOOD, .03, bottom=True)
    for u, wd in ((a + .03, .06), (m, .07), (b - .03, .06), ((a + m) / 2, .035), ((b + m) / 2, .035)): block(p, u - wd / 2, u + wd / 2, y0, y1, .05, 'ply', (1.7, 1.6, 1.5), .012, e + .06)
    for y in (y0 + .03, y0 + .85, y0 + 1.62, y1 - .03): block(p, a, b, y - .025, y + .025, .05, 'ply', (1.7, 1.6, 1.5), .012, e + .06, bottom=True)
    for s in (-1, 1):  # curtains, drawn aside
        t0 = (a - .52) if s < 0 else b + .06; v, uv, tt, f = [], [], [], []
        for k in range(17):
            u = k / 16; w_ = math.sin(u * math.tau * 3.5) * .05
            for j, y in enumerate((y1 + .2, y0 + .5, .28)): v.append(p(t0 + .46 * u, y, .17 + w_)); uv.append(at('plaster', .4 + .1 * u, j / 2)); g = .7 + .5 * (math.cos(u * math.tau * 3.5 + 1) * .5 + .5); tt.append((1.25 * g, .5 * g, .16 * g))
        for k in range(16):
            for j in range(2): f.append((k * 3 + j, k * 3 + j + 1, k * 3 + j + 4, k * 3 + j + 3))
        add('plants', v, f, uv, tt, True)
    tube('solid', [p(a - .6, y1 + .22, .17), p(b + .6, y1 + .22, .17)], .025, 'metal', BRASS)

# ---- the blackboard, the teacher's desk, a globe, a shelf full of books
b0, b1 = 1.9, 5.9
panel(back, b0, b1, 1.35, 2.95, 'board', (1.5, 1.6, 1.5), (0, 0, 1, 1), .05)
for q in ((b0 - .08, b0, 1.27, 3.03), (b1, b1 + .08, 1.27, 3.03), (b0, b1, 1.27, 1.35), (b0, b1, 2.95, 3.03)): block(back, *q, .08, 'ply', WOOD, .015, bottom=True)
block(back, b0, b1, 1.22, 1.27, .16, 'ply', WOOD, .01, bottom=True); [block(back, 2.3 + i * .22, 2.4 + i * .22, 1.27, 1.29, .1, 'plaster', c, .005) for i, c in enumerate(((1.8, 1.8, 1.8), (1.7, .8, .5), (.7, 1.5, 1.6)))]
light('AREA', 26, (1, .86, .62), (3.9, 3.35, .55), shape='RECTANGLE', size=3.4, size_y=.15, spread=math.radians(110), turn=(math.radians(38), 0, 0)); block(back, 2.3, 5.5, 3.28, 3.36, .42, 'metal', (.35, .5, .45), .02, bottom=True); glow([(2.35, 3.275, .4), (2.35, 3.275, .3), (5.45, 3.275, .3), (5.45, 3.275, .4)][::-1], 'amber', (1, .86, .6), 1.3)
def table(d, top='ply', tone=WOOD, h=.76):
    x0, x1, z0, z1 = (d[k] for k in ('x0', 'x1', 'z0', 'z1')); box('solid', (x0, h - .06, z0), (x1, h, z1), top, tone, .015, bottom=True)
    for x in (x0 + .05, x1 - .11):
        for z in (z0 + .05, z1 - .11): box('solid', (x, 0, z), (x + .06, h - .06, z + .06), 'metal', (.4, .5, .55), .008)
table(D, 'oak', (1.9, 1.7, 1.55), .8); box('solid', (D['x0'] + .06, .1, D['z0'] + .1), (D['x0'] + .62, .74, D['z1'] - .08), 'oak', WOOD, .02); box('solid', (D['x1'] - .62, .1, D['z0'] + .1), (D['x1'] - .06, .74, D['z1'] - .08), 'oak', WOOD, .02); box('solid', (D['x0'] + .6, .3, D['z1'] - .14), (D['x1'] - .6, .74, D['z1'] - .1), 'oak', WOOD, .01)
o = (D['x0'] + .35, .8, D['z0'] + .35); lathe('solid', [(.13, 0), (.13, .02), (.03, .04), (.025, .34)], o, 'metal', BRASS, 16); lathe('solid', [(.2, .30), (.19, .33), (.09, .46), (.03, .47)], o, 'metal', (.10, .62, .42), 20); lathe('glow', [(.0, .315), (.18, .315)], o, 'amber', (1, .86, .6), 18); light('POINT', 11, (1, .74, .4), (o[0] + .05, 1.0, o[2] + .25), shadow_soft_size=.08)
for i, c in enumerate(((1.3, .3, .2), (.2, .55, .9), (1.4, 1.0, .3), (.2, .8, .55))): box('solid', (-.17, 0, -.12), (.17, .05, .12), 'plaster', c, .01, R.uniform(-.3, .3), (D['x1'] - .5, .8 + i * .05, D['z0'] + .45))
g = L['GLOBE']; o = (g['x'], 0, g['z']); lathe('solid', [(.26, 0), (.24, .05), (.05, .1), (.035, .66), (.09, .7), (0, .7)], o, 'oak', WOOD, 18); ball('solid', (o[0], 1.02, o[2]), .27, 'worldmap', (1.5, 1.6, 1.6), 26); tube('solid', [(o[0] + math.sin(a) * .31, 1.02 - math.cos(a) * .31, o[2]) for a in np.linspace(0, math.pi, 13)], .016, 'metal', BRASS, 6)
s = L['SHELVES']; box('solid', (s['x0'], 0, 0), (s['x1'], s['top'], .08), 'oak', (.8, .75, .72), .01); n = 3
for i in range(n + 1): x = s['x0'] + (s['x1'] - s['x0'] - .06) * i / n; box('solid', (x, 0, 0), (x + .06, s['top'] - .04, s['z1']), 'oak', WOOD, .01)
for i in range(n): x = s['x0'] + (s['x1'] - s['x0']) * i / n; quad('solid', [(x + .05, .1, s['z1'] - .1), (x + 1.03, .1, s['z1'] - .1), (x + 1.03, s['top'] - .1, s['z1'] - .1), (x + .05, s['top'] - .1, s['z1'] - .1)], 'books', (.0, .0, 1, 1), (1.6, 1.55, 1.5))
box('solid', (s['x0'] - .06, s['top'] - .06, 0), (s['x1'] + .06, s['top'] + .04, s['z1'] + .05), 'oak', WOOD, .02, bottom=True); box('solid', (s['x0'], 0, 0), (s['x1'], .1, s['z1']), 'oak', WOOD, .01)
box('solid', (9.6, 2.54, .06), (10.2, 2.9, .42), 'ply', (1.7, 1.4, 1.0), .02); ball('solid', (11.0, 2.72, .26), .18, 'plaster', (1.6, .5, .15), 18); box('solid', (11.5, 2.54, .08), (12.2, 2.74, .4), 'plaster', (.25, .7, .65), .02)
panel(back, 7.0, 9.0, 1.6, 2.6, 'worldmap', (1.35, 1.35, 1.35), (0, 0, 1, 1), .03); [block(back, 6.96, 9.04, y, y + .05, .06, 'ply', WOOD, .01, bottom=True) for y in (1.56, 2.59)]
def clock(p, a, y, r=.26):
    k = lambda u, v, d: p(a + u, y + v, d); v = [k(math.sin(t) * r_, math.cos(t) * r_, d) for r_, d in ((r, .0), (r, .06), (r - .035, .07)) for t in np.linspace(0, math.tau, 29)]; add('solid', v, [(i * 29 + j, (i + 1) * 29 + j, (i + 1) * 29 + j + 1, i * 29 + j + 1)[::-1] for i in range(2) for j in range(28)], [at('oak', .5, .5)] * len(v), WOOD, True)
    add('glow', [k(math.sin(-t) * (r - .035), math.cos(-t) * (r - .035), .062) for t in np.linspace(0, math.tau, 29)[:-1]], [tuple(range(28))], [at('amber', .5, .5)] * 28, (.62, .60, .5))
    for t, l, w in ((-.5, .13, .014), (1.95, .19, .009)): s, c = math.sin(t), math.cos(t); add('solid', [k(s * u + c * q, c * u - s * q, .066) for u, q in ((-.02, -w), (-.02, w), (l, w), (l, -w))], [(0, 1, 2, 3)], [at('metal', .5, .5)] * 4, (.05, .05, .07))
clock(back, 8.0, 3.15)

# ---- the door to the corridor: two leaves with a pane, the sign above
m = (D0 + D1) / 2; hw = (D1 - D0) / 2
for a, s in ((D0, 1), (m, -1)):
    block(right, a + .015, a + hw - .015, .02, 2.5, .05, 'oak', (1.9, 1.6, 1.4), .015); shine(right, a + .2, a + hw - .2, 1.4, 2.2, 'amber', (.9, .62, .3), .55, .056); [block(right, a + .2 + i * (hw - .43), a + .23 + i * (hw - .43), 1.4, 2.2, .07, 'ply', OAK, .006) for i in (0, 1)]; block(right, a + hw / 2 - .015, a + hw / 2 + .015, 1.4, 2.2, .07, 'ply', OAK, .006); block(right, a + .2, a + hw - .2, 1.36, 1.4, .07, 'ply', OAK, .006, bottom=True); block(right, a + .2, a + hw - .2, 2.2, 2.24, .07, 'ply', OAK, .006, bottom=True)
    block(right, a + .16, a + hw - .16, .3, 1.15, .065, 'oak', (1.6, 1.35, 1.2), .02); h_ = a + hw - .1 if s > 0 else a + .1; block(right, h_ - .025, h_ + .025, 1.02, 1.24, .11, 'metal', BRASS, .015, bottom=True)
for a in (D0 - .16, D1): block(right, a, a + .16, 0, 2.62, .12, 'ply', WOOD, .03)
block(right, D0 - .22, D1 + .22, 2.55, 2.74, .16, 'ply', WOOD, .03, bottom=True); block(right, m - .36, m + .36, 2.98, 3.34, .08, 'metal', (.2, .35, .28), .02, bottom=True); glow([right(m - .33, 3.0, .085), right(m + .33, 3.0, .085), right(m + .33, 3.32, .085), right(m - .33, 3.32, .085)], 'out', (1, 1, 1), .8, (.02, .2, .98, .8))

# ---- lockers and a bench at the front, pictures, a sign that asks
k = L['LOCKERS']; n = 8; wd = (k['x1'] - k['x0']) / n; a0 = XW - k['x1']; block(front, a0, XW - k['x0'], 0, .1, .54, 'metal', (.15, .2, .24), .01)
for i in range(n): c = [(.34, 1.0, 1.02), (1.7, .72, .2), (.34, 1.0, 1.02), (.2, .62, .85)][i % 4]; block(front, a0 + i * wd + .012, a0 + (i + 1) * wd - .012, .1, k['top'], .52, 'plaster', tuple(v * .62 for v in c), .015); quad('solid', [front(a0 + (i + j) * wd + s, y, .525) for j, s, y in ((0, .04, .16), (1, -.04, .16), (1, -.04, k['top'] - .06), (0, .04, k['top'] - .06))], 'locker', (.08, .03, .92, .97), tuple(v * 1.9 for v in c))
for i, (x, w_, h_, c) in enumerate(((a0 + .5, .5, .32, (1.6, 1.3, .9)), (a0 + 1.7, .4, .5, (1.5, .4, .3)), (a0 + 3.5, .62, .28, (.3, .8, .8)))): block(front, x - w_ / 2, x + w_ / 2, k['top'], k['top'] + h_, .42, 'ply', c, .02)
b = L['BENCH']; box('solid', (b['x0'], .4, b['z0']), (b['x1'], .47, b['z1'] - .08), 'ply', WOOD, .02, bottom=True); [box('solid', (x, 0, b['z0'] + .08), (x + .07, .4, b['z1'] - .16), 'metal', (.4, .5, .55), .01) for x in (b['x0'] + .25, (b['x0'] + b['x1']) / 2, b['x1'] - .32)]
for i, n_ in enumerate(('poster1', 'poster2', 'poster3', 'poster4')): a = 1.75 + i * 1.02; panel(front, a, a + .78, 1.65, 2.5, n_, (1.35, 1.3, 1.25), (0, 0, 1, 1), .02); [block(front, u, v, y0, y1, .035, 'ply', OAK, .006, bottom=True) for u, v, y0, y1 in ((a - .03, a + .81, 1.61, 1.65), (a - .03, a + .81, 2.5, 2.54), (a - .03, a, 1.65, 2.5), (a + .78, a + .81, 1.65, 2.5))]
shine(front, 5.95, 6.95, 1.75, 2.95, 'ask', (1, 1, 1), 1.0, .06, (.1, .03, .9, .97)); block(front, 5.9, 7.0, 1.7, 3.0, .05, 'metal', (.1, .1, .14), .02, bottom=True); light('POINT', 9, (1, .62, .24), front(6.45, 2.3, .6), shadow_soft_size=.25)
panel(right, 1.5, 3.3, 1.55, 2.65, 'periodic', (1.35, 1.35, 1.35), (0, 0, 1, 1), .03); [block(right, 1.46, 3.34, y, y + .05, .06, 'ply', WOOD, .01, bottom=True) for y in (1.51, 2.64)]
shine(right, 8.0, 8.9, 1.6, 2.7, 'owl', (1, 1, 1), 1.0, .06, (.14, .08, .86, .94)); block(right, 7.95, 8.95, 1.55, 2.75, .05, 'metal', (.1, .1, .14), .02, bottom=True); light('POINT', 7, (.6, 1, .75), right(8.45, 2.1, .6), shadow_soft_size=.25)

# ---- pupils' desks with chairs, a paper plane, a satchel
def chair(x, z, yaw, tone=OAK):
    t = (x, 0, z); [box('solid', (a, 0, b), (a + .035, .43 if b > 0 else .84, b + .035), 'metal', (.4, .5, .55), .006, yaw, t) for a in (-.19, .155) for b in (-.19, .155)]; box('solid', (-.21, .43, -.2), (.21, .465, .21), 'ply', tone, .015, yaw, t, bottom=True); box('solid', (-.21, .62, -.2), (.21, .84, -.17), 'ply', tone, .012, yaw, t, bottom=True)
for d, y in zip(L['DESKS'], (-1.35, -1.75)): table(d); chair(d['x1'] + .42, (d['z0'] + d['z1']) / 2, y)
d = L['DESKS'][0]; box('solid', (-.15, 0, -.11), (.15, .04, .11), 'plaster', (.2, .55, 1.0), .008, .3, (d['x0'] + .4, .76, d['z0'] + .35)); d = L['DESKS'][1]; add('solid', spin([(0, .02, -.2), (-.14, .06, .14), (0, .05, .14), (.14, .06, .14)], .8, (d['x0'] + .55, .77, d['z0'] + .35)), [(0, 1, 2), (0, 2, 3)], [at('plaster', .5, .5)] * 4, (1.9, 1.9, 1.9))
pot(.55, .6, 1.5, 0); pot(XW - .55, ZW - .6, 1.5, 0); chair(D['x0'] + 1.1, .45, .1, WOOD)

# ---- ceiling with beams, three hanging lamps
ceiling(lambda x, z: ('panels', quarter(x, z, 1), (.62, .78, .86)))
for z in (2.4, 5.0, 7.6): beam((0, z), (XW, z), .22, .2, 'oak', WOOD)
for x, z in ((3.4, 2.4), (9.6, 2.4), (6.5, 5.0), (3.4, 7.6), (9.6, 7.6)):
    tube('solid', [(x, 3.05, z), (x, H, z)], .012, 'metal', (.2, .2, .22), 6); o = (x, 0, z); lathe('solid', [(.33, 2.84), (.31, 2.88), (.17, 3.0), (.05, 3.06), (0, 3.06)], o, 'metal', (.10, .52, .40), 28); lathe('solid', [(.05, 3.0), (.16, 2.96), (.32, 2.842)][::-1], o, 'plaster', (1.8, 1.6, 1.2), 28); ball('glow', (x, 2.92, z), .075, 'amber', (1.2, 1.05, .8), 14); light('POINT', 120, (1, .80, .54), (x, 2.84, z), shadow_soft_size=.1)
for w in WIN: light('AREA', 95, (.42, .60, 1), (-.25, 2.3, (w['from'] + w['to']) / 2), shape='RECTANGLE', size=1.9, size_y=2.3, spread=math.radians(100), turn=(0, math.radians(-62), 0))
light('AREA', 60, (.8, .86, 1), (TX, H - .3, TZ), shape='DISK', size=3, spread=math.radians(160))
