"""Ejderha Geçidi: the hall of the dragon keepers, cut into the volcano. Surfaces from `surfaces.py`, what shines from `glows.py`; egg, fire, lava and the dragon behind the window live in the app."""
TILES.update(sheet(['basalt', 'slab', 'tile', 'rune', 'gold', 'scales', 'rock', 'flute', 'door', 'banner', 'wood', 'iron', 'coins', 'chest', 'carve', 'white']))
GLOWS.update(sheet(['lava', None, 'ember', 'amber']), crater=(.5, .5, 1, 1))
TILE_PIC, GLOW_PIC = f'{ASSETS}/dragon/lobby_tiles.jpg', f'{ASSETS}/dragon/lobby_glow.jpg'; AIR = ((.62, .5, .85), .28); GLOW = 6.0
BAS, GOLD, DARK, FIRE = (2.0, 1.85, 2.15), (1.25, 1.2, 1.1), (1.5, 1.35, 1.6), (1, .42, .12)
D0, D1 = L['DOOR']['from'], L['DOOR']['to']; N = L['NEST']; Q = L['WINDOW']; CH = L['CHANNELS']

# ---- floor: polished slabs, gilded ones around the nest; two channels with lava under glass (drawn by the app at -0.05)
glassy = lambda x: any(c['x0'] - .001 <= x < c['x1'] - .01 for c in CH)
xs = sorted({*range(int(XW) + 1), *[c[k] for c in CH for k in ('x0', 'x1')]})
for a, b in zip(xs, xs[1:]):
    if any(c['x0'] <= (a + b) / 2 <= c['x1'] for c in CH): continue
    for z in range(int(ZW)):
        f = (a - int(a), b - int(a)); near = math.dist((int(a) + .5, z + .5), (N['x'], N['z'])) < 3.4; g = near and (int(a) + z) % 2 == 0; k = R.uniform(.88, 1.1)
        flat('floor', a, z, b, z + 1, 0, 'slab' if g else 'tile', tuple(c * k for c in ((2.3, 2.05, 2.3) if g else (2.1, 1.95, 2.35))), (f[0], 0, f[1] or 1, 1))
for c in CH:
    for x in (c['x0'], c['x1']): box('solid', (x - .07, 0, 0), (x + .07, .03, ZW), 'gold', GOLD, .012)
    for z in np.arange(1.25, ZW, 1.25): box('solid', (c['x0'], 0, z - .035), (c['x1'], .024, z + .035), 'gold', GOLD, .01)
    for x, q in ((c['x0'], (0, ZW)), (c['x1'], (ZW, 0))): quad('solid', [(x, -.3, q[0]), (x, -.3, q[1]), (x, 0, q[1]), (x, 0, q[0])][::-1], 'rock', (0, 0, 1, .1), DARK)
disc('solid', (N['x'], .008, N['z']), 2.75, 'gold', GOLD, 64, 2.66); disc('solid', (N['x'], .008, N['z']), 2.05, 'gold', GOLD, 56, 1.98)
for i in range(12):
    a = i / 12 * math.tau; c, s = math.cos(a), math.sin(a); e = lambda t, r: (N['x'] + s * r + c * t, .009, N['z'] + c * r - s * t); add('solid', [e(0, 2.6), e(.11, 2.14), e(0, 2.05), e(-.11, 2.14)], [(0, 1, 2, 3)], [at('gold', *q) for q in ((.5, 1), (.8, .3), (.5, 0), (.2, .3))], (1.5, .7, .5) if i % 2 else GOLD)

# ---- walls of basalt with a carved foot, a band of runes; the back one opens to the crater
WX0, WX1 = Q['from'], Q['to']; mid, half = (WX0 + WX1) / 2, (WX1 - WX0) / 2; rise = Q['high'] - Q['spring']
LINES = [(0, .9, ['carve'], BAS), (.9, 3.9, ['basalt'], BAS, 2), (3.9, 4.5, ['rune'], (1.7, 1.5, 1.5), 1), (4.5, H, ['basalt'], (1.6, 1.45, 1.7), 2)]
for p, n in SIDES: rows(p, n, LINES, [(WX0, WX1, Q['low'], Q['high'])] if p is back else ())
for p, n in SIDES:
    block(p, 0, n, .9, .98, .10, 'gold', GOLD, .02); block(p, 0, n, 5.05, H, .34, 'basalt', DARK, .04, bottom=True)
    for y0, y1, d in ((3.84, 3.92, .12), (4.48, 4.58, .16)):
        gap = half * math.sqrt(max(0, 1 - ((y0 - Q['spring']) / rise) ** 2)) + .12 if p is back else 0
        for a, b in (((0, mid - gap), (mid + gap, n)) if gap else ((0, n),)): block(p, a, b, y0, y1, d, 'gold', GOLD, .02, bottom=True)
arch = lambda k, r=0.0: (mid - math.cos(k) * (half + r), Q['spring'] + math.sin(k) * (rise + r))  # k 0..pi from left to right
M_ = 20
for i in range(M_):  # what is left of the wall above the arch, the deep inside of the opening, a gilded frame
    a, b = i / M_ * math.pi, (i + 1) / M_ * math.pi; (xa, ya), (xb, yb) = arch(a), arch(b); u = lambda x, y: ((x - WX0) / (WX1 - WX0), (y - Q['spring']) / rise)
    quad('solid', [(xa, ya, 0), (xb, yb, 0), (xb, Q['high'], 0), (xa, Q['high'], 0)], 'basalt', (u(xa, 0)[0], .2, u(xb, 0)[0], .9), BAS); quad('solid', [(xa, ya, 0), (xa, ya, -.6), (xb, yb, -.6), (xb, yb, 0)], 'basalt', (0, 0, 1, .5), DARK)
    (xc, yc), (xd, yd) = arch(a, .2), arch(b, .2); quad('solid', [(xa, ya, .1), (xb, yb, .1), (xd, yd, .1), (xc, yc, .1)], 'gold', (.1, .1, .5, .9), GOLD); quad('solid', [(xa, ya, 0), (xb, yb, 0), (xb, yb, .1), (xa, ya, .1)][::-1], 'gold', (.1, .1, .5, .9), GOLD); quad('solid', [(xc, yc, .1), (xd, yd, .1), (xd, yd, 0), (xc, yc, 0)], 'gold', (.1, .1, .5, .9), GOLD)
for x, s in ((WX0, 1), (WX1, -1)):
    q = [(x, Q['low'], 0), (x, Q['low'], -.6), (x, Q['spring'], -.6), (x, Q['spring'], 0)]; quad('solid', q[::-1] if s > 0 else q, 'basalt', (0, 0, .5, 1), DARK); box('solid', (min(x, x - s * .2), Q['low'], 0), (max(x, x - s * .2), Q['spring'], .1), 'gold', GOLD, .02)
box('solid', (WX0 - .3, Q['low'] - .16, -.6), (WX1 + .3, Q['low'], .3), 'carve', BAS, .05); box('solid', (WX0 - .32, Q['low'] - .05, -.02), (WX1 + .32, Q['low'] + .02, .32), 'gold', GOLD, .02)
for i in range(1, 5): x = WX0 + (WX1 - WX0) * i / 5; k = math.acos(max(-1, min(1, -(x - mid) / half))); tube('solid', [(x, Q['low'], -.3), (x, Q['spring'] + math.sin(k) * rise, -.3)], .035, 'gold', GOLD, 8); ball('solid', (x, Q['spring'], -.3), .085, 'gold', GOLD, 12)
tube('solid', [(WX0, Q['spring'], -.3), (WX1, Q['spring'], -.3)], .03, 'gold', GOLD, 8)

for i in range(24):  # the crater, far around the window; the picture once in the middle, mirrored beside it
    a, b = (-1.45 + 2.9 * k / 24 for k in (i, i + 1)); u = lambda k: (lambda t: t if t <= 1 else 2 - t)(abs(k / 1.1 + .5)); f = lambda k, y: (mid + math.sin(k) * 11.5, y, 1.2 - math.cos(k) * 11.5)
    glow([f(a, -5.5), f(b, -5.5), f(b, 9), f(a, 9)], 'crater', (1, 1, 1), .85, (u(a), 0, u(b), 1))

# ---- pillars: fluted stone between gilded rings, scales at the foot
for q in L['PILLARS']:
    o = (q['x'], 0, q['z']); r = q['r'] - .06
    lathe('solid', [(r + .1, 0), (r + .1, .16), (r + .04, .22)], o, 'basalt', BAS, 12); lathe('solid', [(r + .04, .22), (r + .06, .5), (r, 1.05)], o, 'scales', (2.1, 1.9, 1.9), 28); lathe('solid', [(r, 1.05), (r + .05, 1.08), (r + .05, 1.16), (r, 1.19)], o, 'gold', GOLD, 28); lathe('solid', [(r - .02, 1.19), (r - .06, 3.7)], o, 'flute', BAS, 28)
    lathe('solid', [(r - .04, 3.7), (r + .04, 3.73), (r + .04, 3.82), (r, 3.85)], o, 'gold', GOLD, 28); lathe('solid', [(r - .04, 3.85), (r + .1, 4.25), (r + .3, 4.55)], o, 'scales', (2.1, 1.9, 1.9), 28); lathe('solid', [(r + .3, 4.55), (r + .34, 4.58), (r + .34, H)], o, 'basalt', BAS, 4, math.pi / 4, math.pi / 4 + math.tau)
    for a in (0, math.pi):  # a lantern of iron on each side
        x, z = o[0], o[2] + math.cos(a) * (r + .02); s = math.cos(a); box('solid', (x - .03, 2.5, min(z, z + s * .2)), (x + .03, 2.56, max(z, z + s * .2)), 'iron', (2, 2, 2.2), .01, bottom=True); c = (x, 0, z + s * .2); lathe('solid', [(.1, 2.02), (.12, 2.06), (.1, 2.1)], c, 'gold', GOLD, 10); lathe('glow', [(.07, 2.1), (.085, 2.24), (.06, 2.38)], c, 'ember', (1.0, .75, .5), 10); lathe('solid', [(.11, 2.38), (.05, 2.48), (0, 2.52)], c, 'gold', GOLD, 10)

# ---- nest: a rock with steps, a ring of thorns; the egg is the app's
o = (N['x'], 0, N['z']); lathe('solid', [(1.25, 0), (1.25, .16), (1.18, .2), (1.05, .2)], o, 'rock', BAS, 32); lathe('solid', [(1.05, .2), (1.02, .52), (.96, .56)], o, 'scales', (2.1, 1.9, 1.9), 32); lathe('solid', [(.96, .56), (1.0, .59), (1.0, .66), (.94, .69)], o, 'gold', GOLD, 32); lathe('solid', [(.94, .69), (.7, .66), (.4, .6), (0, .58)], o, 'coins', (1.2, 1.15, 1.05), 28)
for i in range(24):  # curved thorns that end in a point
    a = i / 24 * math.tau + R.uniform(-.07, .07); top, twist, wide = R.uniform(1.0, 1.34), R.uniform(.35, .7), R.uniform(.05, .068); n = 7; v, f = [], []
    for k in range(n + 1):
        t = k / n; b = a + twist * t * t; r = .84 + math.sin(t * 2.4) * .24; c = np.array((o[0] + math.sin(b) * r, .60 + (top - .60) * t, o[2] + math.cos(b) * r)); out = np.array((math.sin(b), .25, math.cos(b))); side = np.array((math.cos(b), 0, -math.sin(b))); w = wide * (1 - t) ** .7
        v += [tuple(c + out * math.cos(q) * w + side * math.sin(q) * w) for q in (e / 6 * math.tau for e in range(6))]
    for k in range(n): f += [(k * 6 + e, k * 6 + (e + 1) % 6, k * 6 + 6 + (e + 1) % 6, k * 6 + 6 + e) for e in range(6)]
    add('solid', v, f, [at('rock', (e % 6) / 6, (e // 6) / n) for e in range(len(v))], [(.55 + .9 * (e // 6) / n, .30 + .42 * (e // 6) / n, .30 + .16 * (e // 6) / n) for e in range(len(v))], True)

# ---- bowls of fire under the window (the flames live in the app)
for q in L['FIRES']: o = (q['x'], 0, q['z']); lathe('solid', [(.26, 0), (.26, .06), (.1, .14), (.07, .6), (.12, .72), (.32, .86), (.38, 1.0), (.36, 1.02), (.3, .95), (0, .9)], o, 'iron', (2.2, 2.0, 2.2), 24, tints={5: GOLD, 6: GOLD, 7: GOLD}); disc('glow', (o[0], .965, o[2]), .31, 'ember', (1, .8, .6), 24)

# ---- the gate to the bridge: iron-bound leaves under a head of gold
a0, a1 = XW - D1, XW - D0; m = (a0 + a1) / 2; hw = (a1 - a0) / 2
panel(front, a0, m, 0, 3.0, 'door', (2.0, 1.75, 1.6), (0, 0, 1, 1), .10); quad('solid', [front(m, 0, .10), front(a1, 0, .10), front(a1, 3.0, .10), front(m, 3.0, .10)], 'door', (1, 0, 0, 1), (2.0, 1.75, 1.6))
for a in (a0 - .42, a1): block(front, a, a + .42, 0, 3.3, .36, 'scales', (2.1, 1.9, 1.9), .06); block(front, a - .05, a + .47, 0, .3, .42, 'gold', GOLD, .03); block(front, a - .05, a + .47, 3.2, 3.42, .42, 'gold', GOLD, .03, bottom=True)
block(front, a0 - .1, a1 + .1, 3.0, 3.36, .3, 'rune', (1.7, 1.5, 1.5), .04, bottom=True); panel(front, m - .55, m + .55, 3.42, 4.4, 'banner', (1.3, 1.2, 1.2), (0, 0, 1, 1), .14)
for s in (-1, 1): lathe('solid', [(.1, 0), (.13, .03), (.1, .06)], front(m + s * .16, 1.3, .12), 'gold', GOLD, 14)

# ---- banners on the side walls and beside the gate, torches between them
def flag(p, a, y0=1.5, y1=3.7, w=1.15):
    q = [p(a - w / 2, y0 + .32, .07), p(a, y0, .10), p(a + w / 2, y0 + .32, .07), p(a + w / 2, y1, .07), p(a, y1, .1), p(a - w / 2, y1, .07)]; k = lambda u, v: at('banner', u, v); add('solid', [q[0], q[1], q[4], q[5]], [(0, 1, 2, 3)], [k(0, .15), k(.5, 0), k(.5, 1), k(0, 1)], (1.5, 1.4, 1.5)); add('solid', [q[1], q[2], q[3], q[4]], [(0, 1, 2, 3)], [k(.5, 0), k(1, .15), k(1, 1), k(.5, 1)], (1.35, 1.25, 1.35))
    tube('solid', [p(a - w / 2 - .12, y1, .09), p(a + w / 2 + .12, y1, .09)], .035, 'gold', GOLD); [ball('solid', p(a + s * (w / 2 + .14), y1, .09), .07, 'gold', GOLD, 10) for s in (-1, 1)]
def torch(p, a, y=2.0):
    block(p, a - .05, a + .05, y - .25, y - .15, .22, 'iron', (2, 2, 2.2), .01, bottom=True); c = p(a, 0, .2); lathe('solid', [(.03, y - .5), (.05, y - .2), (.1, y), (.09, y + .02), (0, y)], c, 'gold', GOLD, 10); lathe('glow', [(.07, y), (.085, y + .1), (.05, y + .24), (0, y + .4)], c, 'ember', (1, .8, .6), 10); light('POINT', 13, (1, .5, .18), p(a, y + .3, .45), shadow_soft_size=.12)
for a in (1.6, XW - 1.6): flag(back, a); 
for p in (left, right): [flag(p, a) for a in (2.0, 5.0, 8.0)]; [torch(p, a) for a in (3.5, 6.5)]
for a in (2.6, XW - 2.6): torch(front, a); flag(front, a + (1.35 if a > 7 else -1.35))

# ---- the hoard: a chest, a hill of coins; the rack with shields
h = L['HOARD']; cx, cz = (h['x0'] + h['x1']) / 2, (h['z0'] + h['z1']) / 2
lathe('solid', [(.95, 0), (.8, .14), (.5, .32), (.2, .42), (0, .44)], (cx + .1, 0, cz + .05), 'coins', (1.5, 1.4, 1.2), 26)
box('solid', (-.5, 0, -.32), (.5, .42, .32), 'chest', (2, 1.7, 1.4), .03, -.35, (cx - .1, .22, cz + .25)); add('solid', spin([(math.cos(k) * 0 + x, .42 + math.sin(k) * .32, -math.cos(k) * .32) for x in (-.5, .5) for k in np.linspace(0, math.pi, 9)], -.35, (cx - .1, .22, cz + .25)), [(i, i + 1, i + 10, i + 9)[::-1] for i in range(8)] + [tuple(range(9))[::-1], tuple(range(9, 18))], [at('chest', j, i / 8) for j in (0, 1) for i in range(9)], (2, 1.7, 1.4))
for i in range(26): a, r = R.uniform(0, math.tau), R.uniform(.5, .95); lathe('solid', [(.06, 0), (.06, .018), (0, .018)], (min(cx + math.cos(a) * r, XW - .15), .01, min(cz + math.sin(a) * r * .8, ZW - .1)), 'gold', (1.6, 1.4, 1.1), 10)
h = L['RACK']; box('solid', (h['x0'], 0, h['z0'] + .45), (h['x1'], .45, h['z1']), 'wood', (2.0, 1.6, 1.35), .04)
for i in range(3):  # round shields against the wall
    x = h['x0'] + .42 + i * .7; c = front(XW - x, .95, .22); v = [(math.sin(k) * r, math.cos(k) * r, d) for r, d in ((.36, 0), (.33, .05), (.12, .09), (0, .15)) for k in np.linspace(0, math.tau, 25)]; f = [(i_ * 25 + j, i_ * 25 + j + 1, i_ * 25 + 26 + j, i_ * 25 + 25 + j) for i_ in range(3) for j in range(24)]
    add('solid', [(c[0] - a, c[1] + b, c[2] - d) for a, b, d in v], f, [at('banner' if i == 1 else 'scales', .5 + a / .75, .5 + b / .75) for a, b, d in v], (2.0, 1.7, 1.7), True)

# ---- ceiling: ribs of stone, chains with rings of lamps
ceiling(lambda x, z: ('basalt', quarter(x, z), (1.15, 1.05, 1.25)))
for x in (3.0, 7.0, 11.0): beam((x, 0), (x, ZW), .5, .42, 'carve', (1.6, 1.45, 1.7))
for z in (1.7, 7.4): beam((0, z), (XW, z), .5, .40, 'carve', (1.6, 1.45, 1.7))
for x, z in ((5.0, 4.5), (9.0, 4.5)):
    for s in (-1, 1): tube('solid', [(x + s * .5, 3.95, z), (x, H, z)], .018, 'iron', (2, 2, 2.2), 5); tube('solid', [(x, 3.95, z + s * .5), (x, H, z)], .018, 'iron', (2, 2, 2.2), 5)
    lathe('solid', [(.48, 3.9), (.54, 3.9), (.54, 3.98), (.48, 3.98), (.48, 3.9)], (x, 0, z), 'gold', GOLD, 28)
    for i in range(6): a = i / 6 * math.tau; c = (x + math.sin(a) * .51, 0, z + math.cos(a) * .51); lathe('solid', [(.05, 3.98), (.045, 4.1), (0, 4.1)], c, 'white', (1.1, 1.0, .85), 8); lathe('glow', [(.022, 4.1), (.034, 4.15), (0, 4.26)], c, 'ember', (1, .85, .6), 6)
    light('POINT', 120, (1, .66, .34), (x, 3.75, z), shadow_soft_size=.4)
for c in CH: light('AREA', 230, (1, .30, .06), ((c['x0'] + c['x1']) / 2, .04, ZW / 2), shape='RECTANGLE', size=.9, size_y=ZW, spread=math.radians(170), turn=(math.pi, 0, 0))
for q in L['FIRES']: light('POINT', 42, (1, .46, .14), (q['x'], 1.45, q['z']), shadow_soft_size=.2)
light('AREA', 150, (1, .42, .22), (mid, 2.7, -.3), shape='RECTANGLE', size=5.4, size_y=3.4, spread=math.radians(160), turn=(math.radians(80), 0, 0)); light('POINT', 26, (1, .7, .3), (N['x'], 1.9, N['z']), shadow_soft_size=.35)
for x, z in ((3.4, 8.8), (10.6, 8.8), (7, 6.6), (7, 9.0)): down(x, z, 36, (.8, .74, 1), H - .5, 1.2, 140)
