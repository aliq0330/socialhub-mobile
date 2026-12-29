"""
Korsan Filosu, the third arena of Balon Savaşı: flying ships, sailing boats and islets with palms over a warm sea, made here from numbers (docs/BALLOONS.md, `kit.py`).
Meshes: isle0..12, far (islands in the sea), drift0..2 (ships that sail round), water (waterfalls and the foam round the islands).
How much a corner is planks (1), sand or cloth (0.5) or rock (0) is its fourth number.
"""
from kit import *
C = {k: lin(v) for k, v in dict(deck='#D9A566', deck2='#B97F43', hull='#9A5A30', hull2='#74401F', dark='#4A2A1A', gold='#F2B73A', red='#D93A34', cream='#FFF1D4', white='#FFFFFF', sand='#F4DCA0', sand2='#E2BD74', rock='#A98B7C', rock2='#80665F', rock3='#C9AE96', grass='#6DBB3C', grass2='#4E9A34', leaf='#3FA047', leaf2='#7CC94A', trunk='#A87B4C', yellow='#FFC21A', purple='#7A3EF0', iron='#3E4552', rope='#E8D6A8', stone='#D8CDB8', stone2='#AFA392', blue='#2E86C8', teal='#2FB6A8', orange='#F08A35', glow='#FFD27A', coral='#FF7F6E', bone='#FFF6E4').items()}
SEA = -14.5
far, water = Shape(), Shape()

def ring(hx, hy, e, n): t = (np.arange(n) + .5) / n * math.tau; c, q = np.cos(t), np.sin(t); k = (np.abs(c) ** e + np.abs(q) ** e) ** (-1 / e); return c * k * hx, q * k * hy
def hull_(s, hx, hy, deep, a, b, band, n=60, cells=9):
    """Planks bent round the ship, as wide as the engine's hull; a band in the colour of its people under the rail."""
    rows, cols = [], []; g = np.random.default_rng(int(hx * 7))
    for j in range(cells + 1):
        d = deep * (j / cells) ** .9; k = 1 - .42 * (d / deep) ** 2; x, y = ring(hx * (.5 + .5 * k), hy * k * (1 if j < cells else .55), 14 - 11 * j / cells, n)
        rows.append(np.stack([x, y, np.full(n, -d - (0 if j == 0 else .5 * (np.abs(x) / hx) ** 2 * -(j / cells) * 1.6))], 1)); cols.append(np.broadcast_to((band if j <= 1 else mix(a, b, j / cells) * g.uniform(.92, 1.1)), (n, 3)))
    surface(s, rows, np.array(cols), 1); s.add(rows[-1], [tuple(range(n))[::-1]], b * .8, 1)
    for j, w, c in ((1, .1, C['gold']), (4, .07, b * .9)): p = np.array(rows[j]) * [1.004, 1.008, 1]; path(s, [*p, p[0]], w, c, 5)
def rail(s, hx, hy, color, cap, gaps=()):
    for y in (-1, 1): s.box((-hx - .16, 0, -.1), (hx + .16, .18, .26), color, 0, (0, y * hy - (.0 if y > 0 else .18), 0)); s.box((-hx - .22, -.05, .26), (hx + .22, .23, .35), cap, 0, (0, y * hy - (.0 if y > 0 else .18), 0))
    for x in (-1, 1): s.box((0, -hy, -.1), (.18, hy, .26), color, 0, (x * hx - (.0 if x > 0 else .18), 0, 0)); s.box((-.05, -hy, .26), (.23, hy, .35), cap, 0, (x * hx - (.0 if x > 0 else .18), 0, 0))
def planks(a, b): return lambda x, y: mix(np.asarray(b)[None], np.asarray(a)[None], np.clip(noise(np.stack([x * .35, np.floor(y / .3) * 1.7, x * 0], 1), 1.0)[:, None] * .8 + .6, 0, 1))
def sail(s, x, y0, z0, z1, w0, w1, colors, belly=.9, emblem=None, m=8, n=14):
    """Cloth between two yards, full of wind (towards +x); seen from both sides."""
    for side in (1, -1):
        for k in range(n):
            u = np.array([k, k + 1]) / n * 2 - 1; rows = [[(x + side * .02 + belly * math.sin(math.pi * j / m) ** .8 * (1 - .55 * q * q), y0 + q * (w0 + (w1 - w0) * j / m), z0 + (z1 - z0) * j / m + (.35 * (1 - q * q) if j == 0 else 0)) for q in (u if side < 0 else u[::-1])] for j in range(m + 1)]; surface(s, rows, np.asarray(colors[k * len(colors) // n % len(colors)]), .5, True, False)
        if emblem: emblem(s, x + side * .06 + belly * .97, y0, (z0 + z1) / 2, side)
    for z, w in ((z0, w0), (z1, w1)): s.tube((x, y0 - w - .4, z), (x, y0 + w + .4, z), .11, .11, C['hull2'], 7, kind=1); [s.ball((x, y0 + e * (w + .42), z), .15, C['gold'], 1) for e in (-1, 1)]
def disc_(s, x, y, z, side, r, color, n=20, sx=1, sz=1, off=0): t = np.arange(n) / n * math.tau * side; s.add([(x + side * off, y + r * sx * math.cos(a), z + r * sz * math.sin(a)) for a in t], [tuple(range(n))], color)
def skull(s, x, y, z, side, r=1, tone=None):
    """A balloon that laughs like a skull: the sign of the fleet."""
    disc_(s, x, y, z + .12 * r, side, .95 * r, C['bone'], 24, 1, 1.05, .0); s.add([(x + side * .004, y + a * r * side, z + b * r) for a, b in ((-.42, -.68), (.42, -.68), (.34, -1.12), (-.34, -1.12))], [(0, 3, 2, 1)[::-1]], C['bone'])
    for e in (-1, 1): disc_(s, x, y + e * .36 * r, z + .1 * r, side, .25 * r, C['dark'], 14, 1, 1.15, .02)
    disc_(s, x, y, z - .28 * r, side, .1 * r, C['dark'], 3, 1, 1.4, .02); [s.add([(x + side * .02, y + (a + d) * r * side, z + b * r) for d, b in ((-.03, -.8), (.03, -.8), (.03, -1.08), (-.03, -1.08))], [(3, 2, 1, 0)[::-1]], C['dark']) for a in (-.18, 0, .18)]
def mast(s, x, y, h, r, z=0): s.tube((x, y, z - .1), (x, y, z + h), r, r * .55, C['deck2'], 12, kind=1); [s.tube((x, y, z + a), (x, y, z + a + .14), r * 1.12, r * 1.1, C['gold'], 12) for a in (.3, h * .42)]
def nest_(s, x, y, z): s.lathe((x, y, z), [(.3, -.5), (.85, 0), (1.0, .7), (1.08, .72), (1.08, .85), (.9, .85), (.8, .1), (.2, .1)], 14, C['hull'], kind=1)
def flag(s, x, y, z, w, h, color, sign=False):
    for j in range(6): g = lambda u: math.sin(u * 2.6) * .16 * u; a, b = w * j / 6, w * (j + 1) / 6; s.add([(x + a, y + g(a), z), (x + b, y + g(b), z), (x + b, y + g(b), z + h), (x + a, y + g(a), z + h)], [(0, 1, 2, 3), (3, 2, 1, 0)], color)
    if sign:
        q = Shape(); [skull(q, 0, 0, 0, e, h * .3) for e in (-1, 1)]; put(s, q, (x + w * .45, y + .13, z + h * .52), math.pi / 2)
def barrel(s, x, y, r, h, z=0, tone=None): s.lathe((x, y, z), [(r * .8, 0), (r * .96, h * .25), (r, h * .5), (r * .96, h * .75), (r * .8, h), (r * .72, h), (r * .7, h * .93), (.001, h * .93)], 16, C['hull'] if tone is None else tone, kind=1); [s.lathe((x, y, z), [(r * a, h * b - .04), (r * a + .035, h * b - .03), (r * a + .035, h * b + .03), (r * a, h * b + .04)], 16, C['iron']) for a, b in ((.9, .15), (.97, .36), (.97, .64), (.9, .85))]
def crate(s, x, y, r, h, z=0, yaw=.3):
    w = r * .8; s.box((-w, -w, 0), (w, w, h), C['deck'], yaw, (x, y, z)); e = .09
    for a in (-1, 1):
        for b in (-1, 1): s.box((a * w - e, b * w - e, 0), (a * w + e, b * w + e, h + .03), C['hull'], yaw, (x, y, z))
    for z0 in (0, h - .14): [s.box((-w - .04, -w - .06, z0), (w + .04, -w + .02, z0 + .16), C['hull'], yaw + q * math.pi / 2, (x, y, z)) for q in range(4)]
def cannon(s, x, y, z, yaw, k=1): c, q = math.cos(yaw), math.sin(yaw); a = lambda d, u=0: (x + c * d * k, y + q * d * k, z + u); s.tube(a(-.5), a(.75, .06), .2 * k, .15 * k, C['iron'], 12); s.tube(a(.72, .06), a(.88, .07), .2 * k, .2 * k, C['iron'], 12); s.tube(a(-.62), a(-.5), .1 * k, .2 * k, C['iron'], 10)
def lantern(s, x, y, z, h): s.tube((x, y, z), (x, y, z + h), .06, .05, C['iron'], 6); s.shine = 1.5; s.ball((x, y, z + h + .2), .17, C['glow'], 2, squash=1.2); s.shine = 0; s.lathe((x, y, z + h), [(.2, .36), (.05, .5), (.001, .55)], 8, C['gold']); s.lathe((x, y, z + h), [(.06, -.04), (.18, .02)], 8, C['gold'])
def port(s, x, y, z, side, along='x'): s.box((-.34, -.05, -.3), (.34, .05, .3), C['dark'] * .4, 0 if along == 'x' else math.pi / 2, (x, y, z)); s.box((-.4, -.09, .3), (.4, .07, .4), C['red'], 0 if along == 'x' else math.pi / 2, (x, y, z)); cannon(s, x, y + side * .05, z, side * math.pi / 2, .9)
def palm(s, x, y, i, h, z=0, seed=0, n=9):
    g = np.random.default_rng(seed + 3); a = g.uniform(0, 6.28); lean = .55; p = [np.array([x + math.cos(a) * lean * (j / 6) ** 2, y + math.sin(a) * lean * (j / 6) ** 2, z - .1 + h * j / 6]) for j in range(7)]
    for j in range(6): s.tube(p[j], p[j + 1], .25 - .02 * j, .19 - .02 * j, C['trunk'] * (1 if j % 2 else .86), 8, cap=False)
    top = p[-1]; [s.ball(top + np.array([math.cos(k * 2.1) * .24, math.sin(k * 2.1) * .24, -.12]), .17, C['hull2'], 1) for k in range(3)]
    for k in range(n):
        b = k * math.tau / n + g.uniform(-.15, .15); l = g.uniform(2.0, 2.6) * h / 4.4; up = g.uniform(.35, .75); u = np.array([math.cos(b), math.sin(b), 0]); w = np.array([-math.sin(b), math.cos(b), 0]); mid = [top + u * l * t + np.array([0, 0, up * l * .8 * t - 1.05 * l * t * t]) for t in np.linspace(0, 1, 6)]; wide = [.06, .3, .4, .36, .24, .02]
        tone = mix(C['leaf'], C['leaf2'], g.random())
        for e in (-1, 1): rows = [[m, m + w * e * q * h / 4.4 - np.array([0, 0, q * .45])] for m, q in zip(mid, wide)]; surface(s, rows, np.array([[tone * 1.15, tone * .8]] * 6), .5, True, False); surface(s, [r[::-1] for r in rows], np.array([[tone * .75, tone * 1.0]] * 6), .5, True, False)
def islet(s, r, deep, seed, stones):
    off = seed * 5.1; ground(s, r, lambda x, y: mix(C['sand2'][None], C['sand'][None], np.clip(noise(np.stack([x + off, y, x * 0], 1), .6)[:, None] + .7, 0, 1)), kind=.5)
    m = int(r * 9); t = np.arange(m) / m * math.tau; w = np.array([noise(np.array([math.cos(a) * 2, math.sin(a) * 2, seed]), 1.6) for a in t]); rows = [np.stack([R * np.cos(t), R * np.sin(t), z - np.maximum(0, w) * q], 1) for R, z, q in ((r, 0, 0), (r + .14, -.07, 0), (r + .16, -.3, .3), (r - .05, -.55, .5))]; surface(s, rows, np.array([np.broadcast_to(C['sand'] * k, (m, 3)) for k in (1, 1, .9, .7)]), .5)
    g = np.random.default_rng(seed); seg, lay = max(14, int(math.tau * r / 1.15)), 7; v = []
    for j in range(lay + 1):
        d = .25 + (deep * 1.02 - .25) * (j / lay) ** 1.15; R = rock(r, deep * 1.06, d) - (.15 if j == 0 else 0)
        for i in range(seg): a = (i + (.5 if j % 2 else 0) + g.uniform(-.2, .2)) / seg * math.tau; q = R * (1 + g.uniform(-.09, .09) * min(1, j)) * (1.05 if j % 3 == 1 else .96); v.append((q * math.cos(a), q * math.sin(a), -d + g.uniform(-.2, .2) * (0 < j < lay)))
    v = np.array(v); f = [t_ for j in range(lay) for i in range(seg) for a, b, e, h in ((j * seg + i, j * seg + (i + 1) % seg, (j + 1) * seg + i, (j + 1) * seg + (i + 1) % seg),) for t_ in (((a, e, b), (b, e, h)) if j % 2 else ((a, e, h), (a, h, b)))]
    for q in f + [tuple(lay * seg + i for i in range(seg))[::-1]]: z = v[list(q), 2].mean(); c = mix(C['rock2'], C['rock'], .5 + .5 * math.sin(z * 2.3 + seed)); c = mix(c, C['rock3'], abs(g.normal(0, .3))); s.add(v[list(q)], [tuple(range(len(q)))], c, 0)
    for k in range(9):   # stones, shells and a star fish on the sand
        a, d = g.uniform(0, 6.28), r * g.uniform(.55, .92); x, y = d * math.cos(a), d * math.sin(a)
        if all(math.hypot(x - p, y - q) > R + .4 for p, q, R, _ in stones): s.ball((x, y, .02), g.uniform(.1, .2), C['rock3'] if k % 3 else C['coral'], 1, .2, .6, smooth=k % 3 == 0)
    a = seed * 1.3; s.add([(1.2 * math.cos(a) + (.36 if i % 2 == 0 else .15) * math.cos(i * math.pi / 5), 1.2 * math.sin(a) + (.36 if i % 2 == 0 else .15) * math.sin(i * math.pi / 5), .03) for i in range(10)], [tuple(range(10))], C['orange'])
def balloons(s, x, y, z, colors, r, h):
    for k, c in enumerate(colors):
        t = k * math.tau / max(1, len(colors)) + .5; d = r * 1.02 if len(colors) > 1 else 0; p = (x + math.cos(t) * d, y + math.sin(t) * d, z + h + (k % 2) * r * .5)
        s.lathe(p, [(.001, -1.28 * r), (.09 * r, -1.22 * r), (.05 * r, -1.14 * r), (.34 * r, -.95 * r), (.74 * r, -.5 * r), (.96 * r, 0), (.98 * r, .3 * r), (.82 * r, .72 * r), (.5 * r, .98 * r), (.001, 1.1 * r)], 16, c); s.tube((x, y, z), (p[0], p[1], p[2] - 1.25 * r), .02, .02, C['rope'], 4, cap=False)

I = M['isles']
ENDS = [((r['ax'], -r['az'], r['ay']), (r['bx'], -r['bz'], r['by'])) for r in M['ropes']]
for i, q in enumerate(I):
    s = shapes[f'isle{i}'] = Shape(); r, side = q['r'], -1 if (q['z'] < 0 or (q['z'] == 0 and q['x'] > 0)) else 1; kind = q['kind']; stones = [(o['x'], -o['z'], o['r'], o['h']) for o in M['stones'] if o['on'] == i]
    if kind in ('heart', 'ship'):
        hx, hy, deep = q['hx'], q['hz'], q['deep']; team = C['red'] if kind == 'heart' else C['yellow'] if side < 0 else C['purple']; k = 1 if kind == 'heart' or side < 0 else -1
        floor(s, hx, hy, planks(C['deck'], C['deck2']), step=.6); hull_(s, hx, hy, deep, C['hull'], C['hull2'], team); rail(s, hx, hy, C['hull2'], C['gold'] if kind == 'heart' else team)
        if kind == 'heart': s.lathe((0, 0, 0), [(4.4, .012), (4.72, .012)], 64, C['cream'])
        else: s.lathe((0, 0, 0), [(1.5, .012), (1.75, .012)], 40, team); s.lathe((0, 0, 0), [(.001, .012), (1.0, .012)], 32, team)
        for x in np.arange(-hx + 2.4, hx - 1.8, 2.6): [port(s, x, e * hy * (1 - .42 * (1.7 / deep) ** 2), -1.7, e) for e in (-1, 1)]
        # the bow with its spar and figure, the stern with windows and lamps
        s.tube((k * (hx - .4), 0, -.7), (k * (hx + 5.4), 0, 1.5), .22, .1, C['hull2'], 9, kind=1); s.ball((k * (hx + 5.5), 0, 1.54), .18, C['gold'], 2); s.tube((k * (hx - .2), 0, -2.6), (k * (hx + 2.6), 0, .15), .3, .14, C['gold'], 8); s.ball((k * (hx + 1.0), 0, -.75), .55, C['bone'], 2, squash=1.1); [s.ball((k * (hx + 1.42), e * .22, -.68), .14, C['dark'], 1) for e in (-1, 1)]
        X = -k * (hx * (.5 + .5 * (1 - .42 * (2.0 / deep) ** 2)) + .12); s.box((-.14, -hy * .78, -2.9), (.14, hy * .78, -.9), C['hull2'], 0, (X, 0, 0)); s.shine = 1.15
        for a in np.linspace(-hy * .6, hy * .6, 5 if kind == 'heart' else 4): s.box((-.18, -.36, -2.6), (.18, .36, -1.25), C['glow'], 0, (X, a, 0))
        s.shine = 0; [s.box((-.24, -hy * .84, z - .08), (.24, hy * .84, z + .08), C['gold'], 0, (X, 0, 0)) for z in (-3.0, -.85)]; [lantern(s, -k * (hx - .1), a * hy * .9, .3, 1.1) for a in (-1, 1)]
        for x, y, R, h in stones:
            if h > 3:
                mast(s, x, y, h, R); first = x * k > 0
                stripe = [C['cream'], C['cream'], team] if kind != 'heart' else [C['cream'], C['red'], C['cream']]
                w = hy * .78; sail(s, x, y, 4.4, h - 1.1, w, w * .74, stripe if kind == 'heart' or first else [team, team, C['cream']], .95 * k, (lambda s_, a, b, c, e: skull(s_, a, b, c, e, 1.05)) if kind == 'heart' and k > 0 else None, n=12); nest_(s, x, y, h - 1.0); flag(s, x, y, h + .5, 1.7, 1.0, C['dark'] if kind == 'heart' else team, kind == 'heart'); s.tube((x, y, h - .1), (x, y, h + 1.6), .06, .05, C['gold'], 6)
                [s.tube((x + e * 1.9, a * hy * .98, .3), (x + e * .1, a * .3, h - 1.1), .03, .03, C['rope'] * .8, 4, cap=False) for a in (-1, 1) for e in (-1, 1)]
            elif R > .9: s.lathe((x, y, 0), [(R, 0), (R, .1), (R * .55, .18), (R * .5, h * .7), (R * .92, h * .78), (R * .96, h * .95), (R * .7, h), (.001, h)], 20, C['hull'], kind=1); [s.tube((x + math.cos(a) * .3, y + math.sin(a) * .3, h * .86), (x + math.cos(a) * (R + .25), y + math.sin(a) * (R + .25), h * .86), .06, .05, C['gold'], 6) for a in np.arange(8) * math.pi / 4]
            elif R >= .7: crate(s, x, y, R, h)
            else: barrel(s, x, y, R * .97, h, tone=C['hull'] if x > 0 else C['blue'] * .8)
        for a, b in ENDS:   # posts on which the ropes hang
            for p in (a, b):
                if abs(p[0] - q['x']) < hx and abs(p[1] + q['z']) < hy: x, y, z = p[0], p[1] + q['z'], p[2] - q['y']; s.tube((x, y, 0), (x, y, z + .3), .13, .1, C['deck2'], 9, kind=1); s.ball((x, y, z + .42), .2, C['gold'], 2); s.lathe((x, y, 0), [(.3, 0), (.26, .12), (.13, .2)], 10, C['iron'])
        if kind != 'heart': balloons(s, -k * (hx + .1), 0, .4, [team, C['white'], team], .8, 5.2)
    elif kind == 'deck':
        hx, hy = q['hx'], q['hz']; out = -1 if q['x'] < 0 else 1; floor(s, hx, hy, planks(C['deck'] * 1.04, C['deck2']), step=.6); s.box((-hx, -hy, -1.5), (hx, hy, -.06), C['hull']); s.box((-hx - .08, -hy - .08, -.14), (hx + .08, hy + .08, -.01), C['gold'])
        for y in (-1, 1): s.box((-hx, 0, 0), (hx, .16, .28), C['hull2'], 0, (0, y * hy - (.0 if y > 0 else .16), 0))
        s.box((0, -hy, 0), (.16, hy, .5), C['hull2'], 0, (out * hx - (.0 if out > 0 else .16), 0, 0)); s.box((-.05, -hy, .5), (.21, hy, .6), C['gold'], 0, (out * hx - (.0 if out > 0 else .16), 0, 0)); s.shine = 1.15
        for a in (-.6, .6): s.box((-.03, -.55, -1.2), (.03, .55, -.45), C['glow'], 0, (-out * (hx + .01), a * hy, 0))
        s.shine = 0; s.box((-.03, -.5, -1.5), (.04, .5, -.35), C['hull2'], 0, (-out * (hx + .01), 0, 0))
        for k in range(4): s.box((0, -.55, -1.5), (.3, .55, -1.5 + (k + 1) * .3), C['deck2'], 0, (-out * (hx + 1.35 - k * .3) - .15, hy * .72, 0))
        [lantern(s, out * (hx - .15), a * (hy - .2), .2, 1.3) for a in (-1, 1)]
        s.tube((out * (hx - .7), 0, 0), (out * (hx - .7), 0, .8), .1, .08, C['hull2'], 8); p = [(out * (hx - .85), .55 * math.cos(a), 1.05 + .55 * math.sin(a)) for a in np.linspace(0, math.tau, 17)]; path(s, p, .06, C['hull2'], 6); [s.tube((out * (hx - .85), 0, 1.05), (out * (hx - .85), .72 * math.cos(a), 1.05 + .72 * math.sin(a)), .035, .035, C['gold'], 5) for a in np.arange(8) * math.pi / 4]
    elif kind == 'boat':
        hx, hy = q['hx'], q['hz']; tone = C['teal'] if side < 0 else C['coral']; floor(s, hx, hy, planks(C['deck'], C['deck2']), step=.6); t = Shape(); hull_(t, hy, hx, q['deep'], C['hull'], C['hull2'], tone, 44, 6); put(s, t, yaw=math.pi / 2); rail(s, hx, hy, tone * .8, C['cream'])
        for y in (-1, 1): s.tube((0, y * (hy - .1), -.5), (0, y * (hy + 1.5), .9), .16, .07, C['hull2'], 8, kind=1); lantern(s, 0, y * (hy + 1.45), .9, .15)
        for x in (-1, 1):
            for y in (-1, 1): s.tube((x * hx, y * hy * .92, .2), (x * hx, y * hy * .92, 2.2), .08, .07, C['deck2'], 8, kind=1); balloons(s, x * hx, y * hy * .92, 2.1, [tone if x * y > 0 else C['white']], .5, 2.0)
            for j in range(7): u, w = -1 + j * 2 / 7, -1 + (j + 1) * 2 / 7; g = lambda t: 2.05 - .42 * (1 - t * t); s.tube((x * hx, u * hy * .92, g(u)), (x * hx, w * hy * .92, g(w)), .025, .025, C['rope'], 4, cap=False); v = (u + w) / 2; s.add([(x * hx, v * hy * .92 - .2, g(v)), (x * hx, v * hy * .92 + .2, g(v)), (x * hx, v * hy * .92, g(v) - .42)], [(0, 1, 2), (2, 1, 0)], [C['red'], C['yellow'], C['blue']][j % 3])
    elif kind == 'raft':
        n = 9
        for k in range(n): y = -r + (k + .5) * 2 * r / n; w = math.sqrt(max(.1, r * r - y * y)); s.box((-w - rng.uniform(-.08, .1), -r / n + .02, -.2), (w + rng.uniform(-.08, .1), r / n - .02, 0), mix(C['deck'], C['deck2'], rng.uniform(0, .8)) * rng.uniform(.95, 1.2), rng.normal(0, .01), (0, y, 0))
        for x in (-.55, .55): s.box((x * r - .1, -r * .8, -.4), (x * r + .1, r * .8, -.2), C['hull2'])
        for k in range(6): a = k * math.pi / 3; t = Shape(); barrel(t, 0, 0, .42, 1.0); put(s, t, (1.35 * math.cos(a) + .5 * math.sin(a), 1.35 * math.sin(a) - .5 * math.cos(a), -.62), a + math.pi, math.pi / 2, 0)
        s.lathe((0, 0, 0), [(r - .06, -.06), (r + .1, -.02), (r + .1, .1), (r - .06, .1)], 26, C['rope']); [s.ball(((r + .05) * math.cos(a), (r + .05) * math.sin(a), .08), .14, C['red'] if k % 2 else C['white'], 1) for k, a in enumerate(np.arange(10) * math.tau / 10)]
    else:
        islet(s, r, q['deep'], i, stones)
        for x, y, R, h in stones:
            if h > 3: palm(s, x, y, i, h, seed=i)
            elif R > .75: s.ball((x, y, h * .36), R * 1.06, C['rock3'], 2, .16, h * .62 / R, smooth=False, kind=0, low=C['rock2'])
            else:   # a chest full of gold
                w = R * .92; s.box((-w, -w * .66, 0), (w, w * .66, h * .55), C['hull'], .5, (x, y, 0)); [s.box((a - .06, -w * .7, 0), (a + .06, w * .7, h * .58), C['gold'], .5, (x, y, 0)) for a in (-w * .7, w * .7)]; [s.ball((x + rng.uniform(-.6, .6) * w * .8, y + rng.uniform(-.4, .4) * w * .8, h * .6 + rng.uniform(0, .14)), .12, C['gold'], 1) for _ in range(16)]
                t = Shape(); t.box((-w, 0, 0), (w, w * 1.25, h * .22), C['hull']); [t.box((a - .06, -.02, -.02), (a + .06, w * 1.29, h * .25), C['gold']) for a in (-w * .7, w * .7)]; put(s, t, (x - math.sin(.5) * w * .66, y + math.cos(.5) * w * .66, h * .55), .5, 1.95)
shapes['far'] = far

# ------------------------------------------------------------------ the islands in the sea, and ships that sail
def island(x, y, r, h, seed, steep=1.6, rocky=.55, n=40, m=13):
    """Beach, green, rock: a hill out of the sea."""
    g = np.random.default_rng(seed); t = np.arange(n) / n * math.tau; w = np.array([1 + .22 * noise(np.array([math.cos(a) * 1.7, math.sin(a) * 1.7, seed * 2.1]), 1) for a in t]); rows, cols, kinds = [], [], []
    for j in range(m):
        u = 1 - j / (m - 1); R = r * u * w; p = np.stack([x + R * np.cos(t), y + R * np.sin(t), R * 0], 1); b = noise(p * [1, 1, 0] + [0, 0, seed], .16); z = np.where(u > .82, (1 - u) / .18 * 1.6 - .8, .8 + h * (np.clip((.82 - u) / .82, 0, 1) ** (1 / steep if steep > 1 else 1 / steep)) * (1 + .3 * b)); p[:, 2] = SEA + z; rows.append(p)
        green = mix(C['grass2'][None], C['grass'][None], np.clip(b[:, None] + .5, 0, 1)); c = np.where((z < 1.3)[:, None], C['sand'][None], green); top = np.clip((z / h - rocky) * 6 + b * 2, 0, 1)[:, None]; cols.append(mix(c, mix(C['rock2'][None], C['rock3'][None], np.clip(b[:, None] + .5, 0, 1)), top)); kinds.append(np.where(top[:, 0] > .5, 0, .5))
    surface(far, rows, np.array(cols), np.array(kinds), flip=True); R = r * w
    for a, b_, k in ((.99, 1.1, 4), (1.1, 1.2, 4)): water.add([(x + R[i % n] * f * math.cos(t[i % n]), y + R[i % n] * f * math.sin(t[i % n]), SEA + .06) for f in (a, b_) for i in range(n)], [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], [(4, i % 2, 0 if (f == 0) == (a == .99) else 1) for f in (0, 1) for i in range(n)])
    return lambda a, u: (x + r * u * math.cos(a), y + r * u * math.sin(a))
def fort(x, y, z, k=1):
    for a in range(4):
        t = a * math.pi / 2 + .6; q = (x + 5.5 * k * math.cos(t), y + 5.5 * k * math.sin(t), z); far.lathe(q, [(2.1 * k, -3), (1.8 * k, 5 * k), (2.2 * k, 5.4 * k), (2.2 * k, 6.4 * k), (1.7 * k, 6.4 * k), (1.7 * k, 5.6 * k), (.001, 5.6 * k)], 12, C['stone'], False); far.lathe(q, [(2.3 * k, 6.3 * k), (.001, 9.4 * k)], 12, C['red']); far.lathe(q, [(.001, 6.3 * k), (2.3 * k, 6.3 * k)], 12, C['red'] * .6)
        t += math.pi / 4; far.box((-3.9 * k, -.5 * k, -3), (3.9 * k, .5 * k, 3.6 * k), C['stone'] * .95, t + math.pi / 2, (x + 3.9 * k * math.cos(t), y + 3.9 * k * math.sin(t), z)); [far.box((b * 1.2 * k - .35, -.55 * k, 3.6 * k), (b * 1.2 * k + .35, .55 * k, 4.3 * k), C['stone'], t + math.pi / 2, (x + 3.9 * k * math.cos(t), y + 3.9 * k * math.sin(t), z)) for b in range(-2, 3)]; cannon(far, x + 4.4 * k * math.cos(t), y + 4.4 * k * math.sin(t), z + 2.6 * k, t, 2.4 * k)
    flag(far, x, y, z + 11 * k, 4 * k, 2.4 * k, C['dark'], True); far.tube((x, y, z), (x, y, z + 13.6 * k), .2, .14, C['deck2'], 6)
def hut(x, y, z, yaw, w, tone): far.box((-w, -w * .8, -1), (w, w * .8, w * 1.2), C['deck'], yaw, (x, y, z)); far.lathe((x, y, z), [(w * 1.75, w * 1.05), (w * .9, w * 1.9), (.001, w * 2.5)], 9, tone, False); far.box((-.35 * w, -w * .86, -.2), (.35 * w, -w * .8, w * .85), C['dark'], yaw, (x, y, z))
def big_ship(tone, sails_):
    s = Shape(); hull_(s, 9, 3, 4.2, C['hull'], C['hull2'], tone, 36, 5); s.box((-8.9, -2.9, -.2), (8.9, 2.9, 0), C['deck']); s.box((-9, -2.9, 0), (-5.4, 2.9, 1.8), C['hull']); s.box((-9.15, -3.05, 1.7), (-5.3, 3.05, 2.0), C['gold']); s.box((5.6, -2.7, 0), (8.8, 2.7, 1.0), C['hull']); s.tube((8.6, 0, .4), (13, 0, 2.4), .2, .1, C['hull2'], 6); s.shine = 1.2; [s.box((-9.3, a - .4, -1.6), (-9.0, a + .4, -.5), C['glow']) for a in (-1.7, 0, 1.7)]; s.shine = 0
    for x, h in ((4.6, 10), (-.6, 12), (-6, 9)): s.tube((x, 0, 0), (x, 0, h), .26, .14, C['deck2'], 7); sail(s, x, 0, 2.6, h * .56, 3.6, 3.2, sails_, 1.2, None, 4, 6); sail(s, x, 0, h * .6, h - .6, 2.9, 2.1, sails_, .9, None, 4, 6); flag(s, x, 0, h, 1.8, 1, C['dark'])
    return s
p = island(-56, 50, 17, 9, 31); fort(-56, 50, SEA + 13.4); [palm(far, *p(a, .72), 99, 7, SEA + 3.4, k, 7) for k, a in enumerate((3.4, 4.1, 4.9, 5.6, .2, .9))]   # the fort whose cannons shoot
p = island(70, 40, 19, 27, 32, .62, .5); far.shine = 1.3; far.lathe((70, 40, SEA + 26), [(3.4, 1.5), (.001, 1.1)], 14, lin('#FF7A2A')); far.shine = 0   # a mountain with fire in it
for a, u in ((-2.4, 1), (-1.2, .8), (2.7, .9)):
    far.shine = 1.1; q = [(70 + 19 * d * math.cos(a + .2 * math.sin(d * 9)), 40 + 19 * d * math.sin(a + .2 * math.sin(d * 9)), SEA + 1.2 + 27 * (np.clip((.82 - d) / .82, 0, 1) ** (1 / .62)) + .1) for d in np.linspace(.12, .5 * u, 8)]; path(far, q, [.9, .8, .7, .65, .6, .5, .4, .2], lin('#FF8A30'), 6); far.shine = 0
[palm(far, *p(a, .8), 99, 7.5, SEA + 2, k + 9, 7) for k, a in enumerate((2.6, 3.2, 3.9, 4.6, 5.2))]; [hut(*p(a, .74), SEA + 2.6, a, 1.6, C['sand2']) for a in (3.55, 4.25)]
p = island(-64, -44, 15, 9, 33); q = (-64, -44, SEA + 13.5); far.ball(q, 7, C['rock3'], 3, .06, 1.05, 0, True, C['rock']); [far.ball((q[0] + 5.3, q[1] + e * 2.5 + 3.4, q[2] + .8), 1.9, C['dark'] * .35, 2) for e in (-1, 1)]; far.ball((q[0] + 6.4, q[1] + 3.6, q[2] - 2), .9, C['dark'] * .35, 1); [far.box((-.7, -.55, -1.4), (.7, .55, 1), C['bone'], .5, (q[0] + 5.2 - abs(k) * .25, q[1] + 3.2 + k * 1.25, q[2] - 5)) for k in range(-2, 3)]   # the rock that looks like a skull
[palm(far, *p(a, .78), 99, 7, SEA + 2.4, k + 20, 7) for k, a in enumerate((-1.2, -.5, .3, 1.2, 2.2))]
p = island(58, -50, 14, 7, 34); [hut(*p(a, .5), SEA + 6, a, 1.8, C['leaf2'] if k % 2 else C['sand2']) for k, a in enumerate((1.6, 2.6, 3.7))]; [palm(far, *p(a, .72), 99, 7.5, SEA + 3, k + 30, 7) for k, a in enumerate((.8, 1.5, 2.2, 3.1, 4.2, 5.4))]
for x, y, r, h, sd in ((-30, 88, 9, 6, 41), (28, 96, 11, 14, 42), (104, -8, 10, 7, 43), (-104, 6, 12, 16, 44), (22, -92, 9, 6, 45), (-30, -90, 10, 11, 46)): p = island(x, y, r, h, sd, n=26, m=9); [palm(far, *p(a, .7), 99, 6.5, SEA + 2.6, sd + k, 6) for k, a in enumerate((1.2, 3.1, 5))]
w = big_ship(C['blue'], [C['cream'], C['cream']]); put(far, w, (30, 60, SEA + .2), 2.2, .32, .12, 1.1)   # a wreck
for k in range(9): a = k * .7 + .3; d = 44 + (k * 17) % 26; far.ball((d * math.cos(a), d * math.sin(a), SEA - .2), 1 + (k % 3) * .8, C['rock'], 2, .3, 1.1, 0, False, C['rock2'])
for k, (tone, cloth) in enumerate(((C['red'], [C['red'], C['cream']]), (C['teal'], [C['cream'], C['teal']]), (C['dark'], [C['dark'] * 1.6, C['dark'] * 1.6]))): shapes[f'drift{k}'] = big_ship(tone, cloth)

def wood(n=512):
    """Planks: seams, grain, ends."""
    y, x = np.mgrid[0:n, 0:n] / n; g = np.random.default_rng(8); k = np.floor(y * 8).astype(int); f = y * 8 - k; tone = g.uniform(-.07, .07, 8)[k]; grain = soft(4, 11)[(y * n * 1).astype(int), (x * n * .5).astype(int)]
    lines = np.asarray(Image.fromarray((g.random((n // 2, 16)) * 255).astype(np.uint8)).resize((n, n), Image.BICUBIC), float) / 255; seam = np.clip(np.minimum(f, 1 - f) * 16, 0, 1); joint = np.abs((x + g.random(8)[k]) % 1 - .5) < .004
    return .46 + tone + .16 * (lines - .5) + .1 * (grain - .5) - .3 * (1 - seam) - .22 * joint
def broken(): a, b = tile(5, 1), tile(13, 2); return .5 + .22 * np.clip((a[1] - a[0]) * 5, 0, 1) - .16 + .12 * np.clip((b[1] - b[0]) * 6, 0, 1) - .06 + .28 * (soft(16, 4) - .5) + .16 * (soft(64, 5) - .5)
pattern(wood(), broken())
finish([((0, 42, 8), (0, 0, 0)), ((30, -34, 24), (0, 4, -2)), ((9, -9, 4.4), (-6, 8, 0)), ((-14, 22, 9), (-60, 46, -6)), ((-10, 34, 5), (3, 20, 2))], water)
