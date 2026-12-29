"""
Şeker Dünyası, the second arena of Balon Savaşı: a cake, cup cakes, jelly, ice cream and lollipops in a sky of cotton wool, made here from numbers (docs/BALLOONS.md, `kit.py`).
Meshes: isle0..12, turner (the lollipop that goes round), far, water (chocolate).
How much a corner is glazed (1), baked with sand (0.5) or a crumb (0) is its fourth number.
"""
from kit import *
C = {k: lin(v) for k, v in dict(pink='#FF8FC0', pink2='#F75FA2', rose='#FFC4DC', cream='#FFF4E2', white='#FFFFFF', sponge='#F2C27A', sponge2='#D99A4E', choco='#6B3A24', choco2='#4A2416', red='#F23350', mint='#7FE8C4', mint2='#3DCFA0', blue='#6CC8FF', blue2='#2F9BF0', yellow='#FFC21A', lemon='#FFE673', purple='#7A3EF0', lilac='#C9A6FF', orange='#FF9A3C', green='#7ED957', waffle='#E3A354', waffle2='#B9742F', gold='#F2BE4A').items()}
SPR = [C[k] for k in ('red', 'yellow', 'blue2', 'green', 'white', 'purple', 'orange')]
far, turner, water = Shape(), Shape(), Shape()

def glaze(s, r, color, seed, long=1.1, at=(0, 0, 0), n=None, thick=.2):
    """The rim of the icing: it rolls over the edge and runs down in drops."""
    at = np.array(at, float); m = n or int(r * 17) // 2 * 2; g = np.random.default_rng(seed); t = np.arange(m) / m * math.tau; d = np.full(m, .2)
    for a in np.arange(0, math.tau, 1.05 / r): a += g.uniform(-.15, .15) / r; w = g.uniform(.26, .42) / r; l = g.uniform(.3, 1) * long; e = np.abs((t - a + math.pi) % math.tau - math.pi) / w; d = np.maximum(d, .2 + l * np.clip(1 - e ** 2, 0, 1) ** .8)
    rows = []
    for R, z, u in ((r, 0, 0), (r + thick * .6, -.03, 0), (r + thick, -.14, 0), (r + thick * 1.05, -.2, .4), (r + thick * .95, -.2, .85), (r + thick * .3, -.2, 1), (r - .25, -.2, .94)): rows.append(np.stack([R * np.cos(t), R * np.sin(t), z - (d - .2) * u - (.06 if u else 0)], 1) + at)
    surface(s, rows, np.stack([np.broadcast_to(np.asarray(color) * k, (m, 3)) for k in (1, 1.04, 1, .97, .94, .85, .7)]), 1)
def layers(s, r, deep, list_, seed, at=(0, 0, 0), n=None):
    """A cake below: [(how far down, colour, crumb or glazed, how much it swells)]."""
    at = np.array(at, float); m = n or max(20, int(r * 6)); t = np.arange(m) / m * math.tau; d0 = .1; off = seed * 3.7
    for d1, color, kind, swell in list_:
        rows, cols = [], []
        for u in (0, .12, .5, .88, 1):
            d = d0 + (d1 - d0) * u; R = rock(r, deep * 1.03, d) + swell * math.sin(math.pi * u) ** .5 - .12; e = 0 if kind else .09 * noise(np.stack([np.cos(t) * R + off, np.sin(t) * R, np.full(m, d * 2)], 1), 1.3)
            rows.append(np.stack([(R + e) * np.cos(t), (R + e) * np.sin(t), np.full(m, -d)], 1) + at); cols.append(np.clip(color * (1.06 - .18 * u) * (1 + (0 if kind else .16 * noise(rows[-1], .8)))[..., None] if not kind else np.broadcast_to(color * (1.03 - .1 * u), (m, 3)), 0, 1))
        surface(s, rows, np.array(cols), kind); d0 = d1
    s.add(rows[-1], [tuple(range(m))[::-1]], list_[-1][1] * .8, list_[-1][2])
def sprinkles(s, r, n, free=lambda x, y: True, at=(0, 0, 0), size=1, inner=0):
    for i in range(n):
        a, d = rng.uniform(0, math.tau), r * math.sqrt(rng.uniform(inner, 1)); x, y, b = d * math.cos(a), d * math.sin(a), rng.uniform(0, math.pi)
        if free(x, y): l = .13 * size; s.tube((x - math.cos(b) * l + at[0], y - math.sin(b) * l + at[1], .02 + at[2]), (x + math.cos(b) * l + at[0], y + math.sin(b) * l + at[1], .02 + at[2]), .045 * size, .045 * size, SPR[i % 7], 4, kind=1)
def swirl(s, at, r, h, color, n=18, turns=2.6, kind=1, m=9):
    """A heap of whipped cream."""
    rows = []
    for j in range(m + 1): u = j / m; a = u * turns * math.tau; R = r * (1 - u) ** .75; t = np.arange(n) / n * math.tau; w = 1 + .16 * np.cos(5 * t + a); rows.append(np.stack([at[0] + R * w * np.cos(t), at[1] + R * w * np.sin(t), np.full(n, at[2] + h * (u ** .85) + (.04 if j == m else 0))], 1))
    surface(s, rows, np.array([np.broadcast_to(np.asarray(color) * (.86 + .14 * (j % 2 or j > 6)), (n, 3)) for j in range(m + 1)]), kind, flip=True)
def cane(s, points, r, a=None, b=None, n=10): p = np.array(points, float); path(s, p, r, None, n, [C['white'] if a is None else a, C['red'] if b is None else b])
def bar(p, q, step=.32): p, q = np.array(p, float), np.array(q, float); k = max(2, round(np.linalg.norm(q - p) / step)); return [p + (q - p) * i / k for i in range(k + 1)]
def spiral(s, at, r, thick, colors, yaw=0, flat=False, n=48, rings=7, arms=3, twist=2.6):
    """The sweet of a lollipop: a disc with colours that wind, upright or lying (`flat`). The net winds with them, so that their edges are clean."""
    band = arms * len(colors); w = max(1, round(n / band)); n = band * w
    def place(R, z, u):
        t = np.arange(n + 1) / n * math.tau - u * twist; x, y = R * np.cos(t), R * np.sin(t); return np.stack([x, y, np.full(n + 1, z)], 1) if flat else np.stack([x * math.cos(yaw) - z * math.sin(yaw), x * math.sin(yaw) + z * math.cos(yaw), y], 1)
    prof = [(max(.001, r * j / rings), thick / 2 * (1 if flat else 1.12 - .2 * (j / rings) ** 2), j / rings) for j in range(rings + 1)]; prof += [(r + thick * .3, thick * .32, 1), (r + thick * .42, 0, 1), (r + thick * .3, -thick * .32, 1)] + [(a, -b, u) for a, b, u in prof[::-1]]
    rows = np.array([place(R, z, u) + np.array(at) for R, z, u in prof])
    for k in range(band): surface(s, rows[:, k * w:(k + 1) * w + 1], colors[k % len(colors)], 1, True, False, not flat)
def cherry(s, x, y, z, r=.3): s.ball((x, y, z + r * .8), r, C['red'], 2, kind=1); s.tube((x, y, z + r * 1.6), (x + r * .5, y, z + r * 3), .03, .02, C['green'], 5, kind=1)
def berry(s, x, y, z, r=.42):
    s.lathe((x, y, z), [(.05 * r, 1.65 * r), (.34 * r, 1.5 * r), (.72 * r, .95 * r), (.92 * r, .45 * r), (.8 * r, .08 * r), (.4 * r, -.02 * r)][::-1], 14, C['red'], kind=1)
    for k in range(9 if r < 1 else 16): a = k * 2.4; u = .15 + .75 * k / (9 if r < 1 else 16); R = (.92 - .5 * u * u) * r; s.ball((x + R * math.cos(a), y + R * math.sin(a), z + (.25 + 1.15 * u) * r), .045 * r / .42, C['lemon'], 0 if r < 1 else 1)
def drop(s, x, y, r, h, color):
    """A gum drop in sugar."""
    s.lathe((x, y, 0), [(r * 1.04, 0), (r * 1.08, h * .16), (r * .98, h * .5), (r * .82, h * .82), (r * .58, h * .97), (.001, h)], 22, color, kind=.2)
def macaron(s, x, y, r, h, color):
    b = np.asarray(color) * .82; s.lathe((x, y, 0), [(r * .86, 0), (r * 1.02, h * .1), (r * 1.04, h * .3), (r * .98, h * .36), (r * 1.05, h * .4)], 22, color, kind=.6); s.lathe((x, y, 0), [(r * .92, h * .4), (r * .95, h * .5), (r * .92, h * .6)], 22, C['cream'], kind=1)
    s.lathe((x, y, 0), [(r * 1.05, h * .6), (r * .98, h * .64), (r * 1.04, h * .7), (r * .98, h * .88), (r * .7, h * .985), (.001, h)], 22, color, kind=.6); s.lathe((x, y, 0), [(r * 1.0, h * .57), (r * 1.06, h * .6), (r * 1.0, h * .63)], 22, b)
def lolly(s, x, y, h, r, colors, yaw, z=0): s.tube((x, y, z - .1), (x, y, z + h), .1, .1, C['white'], 9, kind=1); spiral(s, (x, y, z + h + r * .9), r, .34, colors, yaw); s.lathe((x, y, z), [(.4, 0), (.34, .1), (.12, .16)], 12, C['white'], kind=1)
def candle(s, x, y, h, color, r=.13, z=0): cane(s, bar((x, y, z), (x, y, z + h), .3), r, C['white'], color, 7); s.tube((x, y, z + h), (x, y, z + h + .12), .025, .02, C['choco2'], 4); s.shine = 1.5; s.lathe((x, y, z + h + .1), [(.001, 0), (.1, .1), (.075, .22), (.001, .42)], 8, lin('#FFC24A')); s.shine = 0
def cup(s, r, deep, a, b, at=(0, 0, 0), n=None):
    """The folded paper of a cup cake."""
    m = n or int(r * 16) // 4 * 4; t = np.arange(m) / m * math.tau; rows, cols = [], []
    for u in (0, .03, .33, .66, 1): d = .5 + (deep - .5) * u; R = rock(r, deep * 1.35, d) - .1 + (.16 if u == 0 else 0); f = 1 + .035 * np.where(np.arange(m) % 4 < 2, 1, -1); rows.append(np.stack([R * f * np.cos(t), R * f * np.sin(t), np.full(m, -d)], 1) + np.array(at)); cols.append(np.where(((np.arange(m) // 4) % 2 == 0)[:, None], a, b) * (1.05 - .3 * u))
    surface(s, rows, np.array(cols), .5, False); s.add(rows[-1], [tuple(range(m))[::-1]], np.asarray(b) * .6)
def cone(s, r, deep, at=(0, 0, 0)):
    """A waffle that holds the ice cream."""
    at = np.array(at, float); R = lambda u: (r * .9) * (1 - u) + .12; s.lathe(at, [(R(u), -.7 - (deep * 1.55 - .7) * u) for u in (0, .3, .6, 1)], 22, C['waffle'], kind=.35); s.lathe(at, [(r * .93, -1.05), (r * 1.02, -1.0), (r * 1.02, -.62), (r * .9, -.55)], 22, C['waffle2'], kind=.35)
    for way in (-1, 1):
        for k in range(9):
            p = [(lambda u, a: (R(u) * 1.01 * math.cos(a), R(u) * 1.01 * math.sin(a), -.7 - (deep * 1.55 - .7) * u))(j / 5, k * math.tau / 9 + way * j * .24) for j in range(6)]
            for a, b in zip(p, p[1:]): s.tube(np.array(a) + at, np.array(b) + at, .085, .07, C['waffle2'], 4, cap=False)
def scoop(s, r, color, seed):
    """A ball of ice cream, cut flat to walk on, with its frill."""
    g = np.random.default_rng(seed); m = int(r * 15); t = np.arange(m) / m * math.tau; w = sum(g.uniform(.3, 1) * np.cos(k * t + g.uniform(0, 6)) for k in (7, 11, 17)) / 2; rows = []
    for R, z, a in ((r, 0, 0), (r + .2, -.08, .01), (r + .36, -.35, .05), (r + .3, -.75, .12), (r + .18, -1.0, .24), (r - .1, -1.1, .3), (r - .7, -.95, .1)): rows.append(np.stack([(R + a * w) * np.cos(t), (R + a * w) * np.sin(t), z - np.abs(w) * a * .8], 1))
    surface(s, rows, np.array([np.broadcast_to(np.asarray(color) * k, (m, 3)) for k in (1, 1.05, 1.02, .97, .92, .8, .6)]), .85)
def iced(a, b, c=None, wind=0, r=1, seed=0):
    """Icing: two tones that flow into each other, or wind round the middle."""
    def paint(x, y):
        d = np.hypot(x, y) / r; q = noise(np.stack([x + seed * 9, y, x * 0], 1), .4); u = np.clip(q * .9 + .5, 0, 1) if not wind else np.clip(np.sin((np.arctan2(y, x) * wind + d * 9)) * 2.2 + .5, 0, 1); k = mix(np.asarray(a)[None], np.asarray(b)[None], u[:, None]); return k if c is None else mix(k, np.asarray(c)[None], np.clip((d - .8) * 6, 0, 1)[:, None])
    return paint
def star(s, r, color, z=.014, points=5): v = [((r if i % 2 == 0 else r * .45) * math.sin(i * math.pi / points), (r if i % 2 == 0 else r * .45) * math.cos(i * math.pi / points), z) for i in range(points * 2)]; s.add(v + [(0, 0, z)], [(i, (i + 1) % (points * 2), points * 2)[::-1] for i in range(points * 2)], color, 1)

I = M['isles']
FLAVOUR = {5: ('mint', 'mint2'), 7: ('blue', 'blue2')}
for i, q in enumerate(I):
    s = shapes[f'isle{i}'] = Shape(); r, side = q['r'], -1 if (q['z'] < 0 or (q['z'] == 0 and q['x'] > 0)) else 1; one = i if side < 0 or i == 0 else i - 1; kind = q['kind']
    stones = [(o['x'], -o['z'], o['r'], o['h']) for o in M['stones'] if o['on'] == i]; clear = lambda x, y, st=stones, e=.35: all(math.hypot(x - a, y - b) > c + e for a, b, c, _ in st)
    if kind == 'heart':
        ground(s, r, iced(C['pink'], C['rose'], C['pink'], 0, r, 3)); glaze(s, r, C['pink'], 5, 1.5)
        layers(s, r, q['deep'], [(1.7, C['sponge'], 0, .05), (2.15, C['cream'], 1, .28), (3.4, C['sponge2'] * .75, 0, .05), (3.85, C['pink2'], 1, .24), (5.0, C['sponge'], 0, .05), (5.4, C['cream'], 1, .2), (6.7, C['choco'], 0, .05)], 4)
        s.lathe((0, 0, 0), [(6.02, .012), (6.3, .012)], 72, C['white'], kind=1); s.lathe((0, 0, 0), [(1.7, .012), (2.0, .012)], 40, C['white'], kind=1); sprinkles(s, r - .6, 220, clear)
        for k in range(26):
            a = k * math.tau / 26; x, y = (r - .12) * math.cos(a), (r - .12) * math.sin(a); swirl(s, (x, y, -.04), .46, .42, C['white'], 10, 1.4, m=5)
            if k % 13 == 3: berry(s, x * 1.02, y * 1.02, .22, .4)
            elif k % 13 in (0, 7): cherry(s, x * 1.02, y * 1.02, .24, .22)
    elif kind == 'home':
        tone, hue = ((C['yellow'], C['lemon']) if q['z'] < 0 else (C['purple'], C['lilac'])); k = 1 if q['z'] < 0 else -1
        ground(s, r, iced(hue, mix(hue, C['white'], .55), tone, 0, r, i)); glaze(s, r, mix(hue, tone, .55), 11, 1.0); cup(s, r, q['deep'] * .82, C['white'], tone); sprinkles(s, r - .5, 120, clear)
        star(s, 1.5, tone); s.lathe((0, 0, 0), [(1.95, .013), (2.2, .013)], 40, tone, kind=1)
        for a in (.2, .62, 1.02, math.pi - .2, math.pi - .62, math.pi - 1.02): candle(s, (r - .45) * math.cos(a), (r - .45) * math.sin(a) * k, 1.5 if abs(math.cos(a)) > .9 else 1.05, tone)
        at = (0, k * (r + 3.4), .7)   # behind it a small one with the great lollipop of the team
        ground(s, 1.9, iced(C['white'], hue, None, 0, 2, i), at, .6, .4); glaze(s, 1.9, C['white'], 9, .7, at); cup(s, 1.9, 2.2, tone, C['white'], at); lolly(s, 0, at[1], 5.4, 2.1, [tone, C['white'], hue, C['white']], 0, at[2])
        for a in (.6, 2.5): cherry(s, 1.3 * math.cos(a), at[1] + 1.3 * math.sin(a) * k, at[2], .34)
        balloons_ = [tone, C['white'], tone]
        for w, c in enumerate(balloons_): a = w * math.tau / 3 + .6; p = (2.9 * math.cos(a), at[1] + 1.2 * math.sin(a), 6.8 + w * .7); s.lathe(p, [(.001, -1.15), (.09, -1.1), (.05, -1.02), (.32, -.85), (.7, -.45), (.88, 0), (.9, .27), (.75, .66), (.46, .9), (.001, 1.0)], 16, c, kind=1); s.tube((0, at[1], at[2] + 3), (p[0], p[1], p[2] - 1.1), .02, .02, C['white'], 4, cap=False)
    elif kind == 'jelly':
        tone = C['red'] if r > 3 else C['green']; m = int(r * 17) // 8 * 8; t = np.arange(m) / m * math.tau; rows, cols = [], []; f = np.abs(np.cos(t * (8 if r > 3 else 6))) ** .7
        for u, d, w in ((.0, 0, 0), (.05, .06, .02), (.12, .22, .05), (.0, .6, .08), (-.08, 1.2, .1), (.12, q['deep'] * .82, .12)): R = r + u + (f - .6) * w * r * .6; rows.append(np.stack([R * np.cos(t), R * np.sin(t), np.full(m, -d)], 1)); cols.append(mix(tone * 1.0, mix(tone, C['white'], .35), (f * .55 + .1)[:, None]) * (1.1 - d * .16))
        ground(s, r, lambda x, y, tone=tone, r=r: mix(tone, mix(tone, C['white'], .5), np.clip(np.cos(np.hypot(x, y) / r * 9) * .5 + .3, 0, 1)[:, None])); surface(s, rows, np.array(cols), 1); d = q['deep'] * .82
        s.lathe((0, 0, 0), [(.001, -d - .5), (r * .45, -d - .48), (r * .55, -d - .3), (r * 1.1, -d - .12), (r * 1.32, -d + .1), (r * 1.3, -d + .16), (r * 1.05, -d - .02)], 34, C['white'], kind=1); s.lathe((0, 0, 0), [(r * 1.3, -d + .16), (r * 1.33, -d + .13), (r * 1.31, -d + .08)], 34, C['gold'], kind=1)
        for k in range(8 if r > 3 else 6): a = k * math.tau / (8 if r > 3 else 6) + .2; swirl(s, (r * 1.14 * math.cos(a), r * 1.14 * math.sin(a), -d), .3, .42, C['white'], 9, 1.2, m=5)
    elif kind == 'step':
        a, b = (C[k] for k in FLAVOUR[5 if one == 5 else 7]); ground(s, r, iced(a, mix(a, C['white'], .45), None, 2, r, i)); scoop(s, r, a, i); cone(s, r, q['deep']); sprinkles(s, r - .4, 46)
        for k in range(7): t = k * math.tau / 7; s.ball(((r + .1) * math.cos(t), (r + .1) * math.sin(t), -.02), .2, C['red'] if k % 2 else C['white'], 2, kind=1)
    else:
        spiral(s, (0, 0, -.2), r - .12, .4, [C['orange'], C['white'], C['pink2'], C['white']] if side < 0 else [C['pink2'], C['white'], C['orange'], C['white']], flat=True, n=48, rings=7, arms=3, twist=1.5); s.lathe((0, 0, 0), [(.001, -.9), (.3, -.9), (.55, -.42), (r - .4, -.38)], 20, C['white'], kind=1); s.tube((0, 0, -.6), (0, 0, -6.5), .2, .16, C['white'], 10, kind=1); s.tube((0, 0, -1.3), (0, 0, -1.7), .24, .24, C['red'], 10, kind=1)
    for x, y, R, h in stones:
        if kind == 'heart' and R < .7 and h < 3 and x == 0: cane(s, bar((0, 0, 0), (0, 0, h), .28), .46, n=16); s.lathe((0, 0, 0), [(.95, 0), (.9, .16), (.6, .3), (.48, .3)], 24, C['white'], kind=1); s.ball((0, 0, h + .22), .5, C['red'], 2, kind=1); s.lathe((0, 0, h), [(.52, -.1), (.6, 0), (.52, .1)], 20, C['gold'], kind=1)
        elif h > 3: lolly(s, x, y, h - .2, 1.15, [C['red'], C['white'], C['yellow'], C['white']] if x > 0 else [C['blue2'], C['white'], C['pink2'], C['white']], math.atan2(y, x) * .5)
        elif R > .8: macaron(s, x, y, R, h, C['mint'] if x * side < 0 else C['pink'])
        else: drop(s, x, y, R, h, [C['green'], C['orange'], C['red'], C['blue2']][int(abs(x * 3) + abs(y) * 2) % 4])
# the arms that go round: over them one jumps
Y, L = M['sweeper']['y'], M['sweeper']['r']
for k in (-1, 1): cane(turner, bar((0, k * .4, Y), (0, k * (L - .9), Y), .34), .17, n=12); spiral(turner, (0, k * (L - .15), Y), .72, .4, [C['red'], C['white'], C['yellow'], C['white']], math.pi / 2, arms=2, n=32, rings=4); turner.lathe((0, k * (L - .85), Y - .12), [(.22, 0), (.26, .12), (.22, .24)], 10, C['gold'], kind=1)
turner.lathe((0, 0, Y - .24), [(.5, 0), (.58, .06), (.58, .42), (.5, .48)], 22, C['gold'], kind=1)
shapes['turner'] = turner

# ------------------------------------------------------------------ far away
shapes['far'] = far
def cotton(x, y, z, h, tone):
    cane(far, bar((x, y, z - .3), (x, y, z + h * .55), .9), h * .035, n=6)
    for k in range(6): a = k * 2.4; d = 0 if k == 0 else h * .16; far.ball((x + d * math.cos(a), y + d * math.sin(a), z + h * (.82 if k == 0 else .62 + .1 * (k % 2))), h * (.2 if k == 0 else .16), tone * 1.02, 2 if k < 3 else 1, .14, .9, low=tone * .72)
def island(x, y, z, r, seed, top, drip, body):
    ground(far, r, iced(top, mix(top, C['white'], .4), None, 0, r, seed), (x, y, z), 1.7, .3); glaze(far, r, drip, seed, 2.4, (x, y, z), int(r * 7), .35); layers(far, r, r * 1.05, body, seed, (x, y, z), int(r * 2.6)); sprinkles(far, r - 1, int(r * 2.4), at=(x, y, z), size=2.6)
    for k in range(int(r * 1.5)): a = k * math.tau / int(r * 1.5); swirl(far, (x + (r - .2) * math.cos(a), y + (r - .2) * math.sin(a), z - .1), .8, .9, C['white'], 6, 1, m=3)
CAKE = lambda r, a, b: [(r * .3, a, 0, .1), (r * .38, C['cream'], 1, .4), (r * .66, b, 0, .1), (r * .73, C['pink2'], 1, .35), (r * .98, a, 0, .1)]
def house(x, y, z, yaw, w, h, roof):
    c, q = math.cos(yaw), math.sin(yaw); t = lambda p: [(x + a * c - b * q, y + a * q + b * c, z + e) for a, b, e in p]; d = w * 1.2; o = .4; R = h + w * 1.15
    far.box((-w, -d, -.3), (w, d, h), C['sponge2'], yaw, (x, y, z))
    for e in (-1, 1): far.add(t([(-w, e * d, h), (w, e * d, h), (0, e * d, R - .2)]), [(0, 1, 2)[::-e or 1]], C['sponge2'])
    far.add(t([(-w - o, -d - o, h - .3), (0, -d - o, R), (0, d + o, R), (-w - o, d + o, h - .3)]), [(3, 2, 1, 0), (0, 1, 2, 3)], roof, 1); far.add(t([(w + o, -d - o, h - .3), (0, -d - o, R), (0, d + o, R), (w + o, d + o, h - .3)]), [(0, 1, 2, 3), (3, 2, 1, 0)], roof, 1)
    for a, b in (((-w - o, h - .3), (0, R)), ((w + o, h - .3), (0, R))): path(far, t([(a[0] + (b[0] - a[0]) * u, -d - o, a[1] + (b[1] - a[1]) * u) for u in np.linspace(0, 1, 7)]), .16, C['white'], 6)
    for a in (-w, w): path(far, t([(a, -d - .02, 0), (a, -d - .02, h)]), .14, C['white'], 6)
    far.box((-.42, -d - .08, 0), (.42, -d, 1.7), C['choco'], yaw, (x, y, z)); far.shine = 1.1
    for a in (-.62, .62): far.box((a * w - .3, -d - .06, h * .5), (a * w + .3, -d, h * .5 + .65), lin('#FFD77A'), yaw, (x, y, z))
    far.shine = 0
def donut(x, y, z, r, tone, tilt, yaw):
    n, m = 28, 12; t, u = np.meshgrid(np.arange(n) / n * math.tau, np.arange(m) / m * math.tau); g = np.random.default_rng(int(abs(x))); w = .5 + .28 * np.cos(t * 6 + 1) + .2 * np.cos(t * 11); R = r + r * .42 * np.cos(u); p = np.stack([R * np.cos(t), R * np.sin(t), r * .42 * np.sin(u)], -1); c, q = math.cos(tilt), math.sin(tilt); p = np.stack([p[..., 0], p[..., 1] * c - p[..., 2] * q, p[..., 1] * q + p[..., 2] * c], -1); c, q = math.cos(yaw), math.sin(yaw); p = np.stack([p[..., 0] * c - p[..., 1] * q + x, p[..., 0] * q + p[..., 1] * c + y, p[..., 2] + z], -1)
    on = (np.sin(u) > -.55 + w * .5); col = np.where(on[..., None], tone, C['sponge2']); f = [(j * n + i, j * n + (i + 1) % n, (j + 1) % m * n + (i + 1) % n, (j + 1) % m * n + i) for j in range(m) for i in range(n)]; far.add(p.reshape(-1, 3), f, col.reshape(-1, 3), on.reshape(-1).astype(float), True)
    for _ in range(int(r * 9)): j, i = g.integers(1, 6), g.integers(0, n); a = p[j, i]; b = p[j, (i + 1) % n]; e = (b - a) / np.linalg.norm(b - a) * .4; o = (a - np.array([x, y, z])) * .02; far.tube(a + o - e * .6, a + o + e * .6, .13, .13, SPR[g.integers(0, 7)], 4, kind=1)
def icecream(x, y, z, r, tones):
    far.lathe((x, y, z), [(.1, -r * 3.2), (r * .55, -r * 1.5), (r, 0), (r * 1.06, .1 * r), (r * .95, .2 * r)], 16, C['waffle'], kind=.35)
    for k, c in enumerate(tones): far.ball((x, y, z + r * (.75 + k * 1.05)), r * (1.05 - k * .15), c, 3, .05, .95, kind=.85, low=c * .8)
    cherry(far, x, y, z + r * (1.4 + (len(tones) - 1) * 1.05 + .2), r * .3)
x, y, z = -54, 46, 3; island(x, y, z, 13, 21, C['mint'], C['mint'], CAKE(13, C['sponge'], C['sponge2']))   # a village of gingerbread
for a, d, w in ((.4, 6.5, 1.9), (1.7, 7.2, 1.6), (2.9, 6, 2.1), (4.4, 6.8, 1.7)): house(x + d * math.cos(a), y + d * math.sin(a), z, a + 1.9, w, 2.5, C['pink2'] if a < 2 else C['choco'])
cotton(x + 9.5, y - 4, z, 8, C['pink']); cotton(x - 2, y - 9.5, z, 9, C['blue']); cotton(x - 9.5, y + 4, z, 8, C['lilac']); lolly(far, x + 1, y + 1, 9, 3, [C['red'], C['white'], C['yellow'], C['white']], .85, z)
x, y, z = 66, 36, 9; island(x, y, z, 15, 22, C['pink'], C['pink2'], CAKE(15, C['sponge2'] * .8, C['sponge']))   # a castle of sugar
for a in range(4): t = a * math.pi / 2 + .5; q = (x + 6 * math.cos(t), y + 6 * math.sin(t), z); far.lathe(q, [(2, -.4), (1.8, 8), (2.2, 8.4), (2.2, 9.2), (1.8, 9.2)], 14, C['white'], kind=.7); swirl(far, (q[0], q[1], z + 9), 2.4, 4.4, C['pink'] if a % 2 else C['blue'], 14, 2.2); cherry(far, q[0], q[1], z + 13, .5); [far.lathe((q[0], q[1], z + h), [(1.98, -.15), (2.08, 0), (1.98, .15)], 14, C['pink2'], kind=1) for h in (2.5, 5)]
far.lathe((x, y, z), [(3.1, 0), (2.8, 12), (3.3, 12.6), (3.3, 13.8), (2.8, 13.8)], 16, C['rose'], kind=.7); swirl(far, (x, y, z + 13.6), 3.5, 6.5, C['white'], 16, 2.6); berry(far, x, y, z + 19.2, 1.4)
for a in range(4): t = a * math.pi / 2 + .5 + math.pi / 4; far.box((-3.9, -.6, -.3), (3.9, .6, 5.4), C['rose'], t + math.pi / 2, (x + 4.1 * math.cos(t), y + 4.1 * math.sin(t), z)); [far.ball((x + 4.1 * math.cos(t) - math.sin(t) * k * 1.3, y + 4.1 * math.sin(t) + math.cos(t) * k * 1.3, z + 5.6), .42, SPR[(k + a) % 7], 1, kind=1) for k in range(-3, 4)]
cotton(x - 11.5, y - 5, z, 9, C['blue']); cotton(x + 4, y - 12.5, z, 9, C['pink'])
x, y, z = -62, -42, 7; island(x, y, z, 12, 23, C['lemon'], C['yellow'], CAKE(12, C['choco'], C['sponge2'])); icecream(x + 1, y + 1, z + 6.5, 2.6, [C['pink'], C['mint'], C['cream']]); [cane(far, [(x + s_ * 6 + 1.6 * (1 - math.cos(u)) * s_ * -1 if v > 1 else x + s_ * 6, y - 4, z + (v * 7 if v <= 1 else 7 + 1.6 * math.sin(u))) for v, u in [(k / 9, 0) for k in range(10)] + [(2, k * .4) for k in range(1, 9)]], .5, n=9) for s_ in (-1, 1)]; cotton(x - 5, y + 6, z, 8, C['pink'])
x, y, z = 56, -48, 1; island(x, y, z, 11, 24, C['rose'], C['white'], CAKE(11, C['sponge'], C['choco'])); house(x, y, z, -2.5, 2.4, 3, C['red']); cotton(x - 6, y + 3, z, 8, C['lilac']); cotton(x + 5, y - 6, z, 7, C['pink']); lolly(far, x + 5.5, y + 5, 6, 2.1, [C['green'], C['white'], C['lemon'], C['white']], -1, z)
donut(-34, 76, 15, 6, C['pink2'], .9, .3); donut(30, 86, -1, 7, C['choco'], .5, -.5); donut(94, -6, 7, 6.5, C['blue'], 1.1, 1.3); donut(-90, 6, 3, 7, C['mint2'], .8, -1.2); icecream(20, -84, 14, 4, [C['blue'], C['cream']]); icecream(-26, -80, 5, 4.6, [C['pink'], C['cream'], C['choco']]); donut(104, 58, 24, 5, C['pink'], .4, .8); icecream(-104, 60, 12, 6, [C['mint'], C['pink']])
for k, h in enumerate(('#FF5D6E', '#FF9F45', '#FFE25A', '#6EDB7A', '#5DB8FF', '#A77BF3')):   # a rainbow behind the village
    a = np.linspace(-.12, math.pi + .12, 46); R = 74 - k * 2.1; rows = [[(-20 + (R - e) * math.cos(t) * .94, 118 + (R - e) * math.cos(t) * .34, -26 + (R - e) * math.sin(t)) for t in a] for e in (0, 2.1)]; far.shine = .62; surface(far, rows, lin(h), 1, True, False); surface(far, rows[::-1], lin(h), 1, True, False); far.shine = 0
# chocolate: a well on the cake runs over both edges, and falls from the far cakes
def fall(x, y, z, a, d, w, h, wide=1):
    ux, uy = math.cos(a), math.sin(a); p = [(d, .03), (d + .3, -.04), (d + .5, -.5), (d + .62, -2.4), (d + .7, -5.5), (d + .75, -h)]
    for (d0, z0), (d1, z1) in zip(p, p[1:]): q = lambda e, b, g: (x + ux * e - uy * b, y + uy * e + ux * b, z + g); water.add([q(d0, -w, z0), q(d1, -w, z1), q(d1, w, z1), q(d0, w, z0)], [(0, 1, 2, 3)], [(2 + (wide > 1), -z0 / 3 / wide, 0), (2 + (wide > 1), -z1 / 3 / wide, 0), (2 + (wide > 1), -z1 / 3 / wide, 1), (2 + (wide > 1), -z0 / 3 / wide, 1)])
for x, y, z, a, d, h in ((-54, 46, 3, -.75, 13.2, 34), (66, 36, 9, -2.4, 15.2, 40), (-62, -42, 7, .7, 12.2, 36), (56, -48, 1, 2.3, 11.2, 30)): fall(x, y, z, a, d, 1.5, h, 3)

pattern(.46 + .1 * (soft(9, 3) - .5) + .06 * (soft(40, 9) - .5), .5 + .34 * (soft(48, 4) - .5) + .3 * (soft(110, 5) - .5) - .22 * np.clip(1 - tile(22, 2)[0] * 3.2, 0, 1))
finish([((0, 42, 7), (0, 0, 0)), ((30, -34, 24), (0, 4, -2)), ((8, -9, 4.4), (-6, 8, 0)), ((-12, 20, 8), (-60, 46, 5)), ((-10, 34, 4), (3, 20, 1))], water, normals=True)
