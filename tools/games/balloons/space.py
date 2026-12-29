"""
Uzay İstasyonu, the fourth arena of Balon Savaşı: a station with a core of light, platforms that go round, rocks with crystals, a yard of ships among the stars, made here
from numbers (docs/BALLOONS.md, `kit.py`). Planet, moon and fog of stars are drawn by the game (`view/sky.ts`).
Meshes: isle0..10, far, drift0..1 (a shuttle and a freighter). How much a corner is plated metal (1), smooth (0.5) or rock (0) is its fourth number.
"""
from kit import *
C = {k: lin(v) for k, v in dict(white='#EEF2FA', pale='#C6D0E4', steel='#8794B4', steel2='#5B6788', dark='#2C3350', night='#171B30', cyan='#4FE3FF', blue='#3E8CFF', pink='#FF5FD0', lime='#9CFF6A', yellow='#FFC21A', purple='#7A3EF0', orange='#FF8A3C', red='#FF4D5E', gold='#F2B73A', rock='#8F7BA8', rock2='#5E4F7C', rock3='#BCA6CC', crystal='#6BFFE1', crystal2='#D07BFF', panel='#2A4FA8', glass='#8FD8FF').items()}
far = Shape()
class lit:
    """What is added inside shines."""
    def __init__(s, shape, power): s.s, s.p = shape, power
    def __enter__(s): s.s.shine = s.p
    def __exit__(s, *_): s.s.shine = 0

def plates(tone, ring_, line=None, r=9, n=12):
    """Sectors of plates with darker seams, and a coloured band."""
    def paint(x, y):
        d, a = np.hypot(x, y), np.arctan2(y, x) % math.tau; q = (np.floor(a / math.tau * n) + np.floor(d / 1.7)) % 2; c = np.where((q > 0)[:, None], tone, np.asarray(tone) * .86); c = np.where((np.abs(d - r * .82) < r * .055)[:, None], ring_, c); return c
    return paint
def strip(s, r0, r1, a0, a1, z, color, n=6):
    t = np.linspace(a0, a1, n + 1); v = [(R * math.cos(a), R * math.sin(a), z) for R in (r0, r1) for a in t]; s.add(v, [(i, n + 1 + i, n + 2 + i, i + 1) for i in range(n)], color, 1)
def body(s, r, deep, tone, trim, glow, n=48):
    """A station below: a thick rim with lights, a bowl, a cone with an engine."""
    s.lathe((0, 0, 0), [(r, 0), (r + .16, -.04), (r + .24, -.16), (r + .24, -.34), (r + .12, -.44)], n, C['white'], kind=.5)
    with lit(s, 1.35): s.lathe((0, 0, 0), [(r + .12, -.44), (r + .14, -.52), (r + .12, -.6)][::-1], n, glow)
    s.lathe((0, 0, 0), [(r + .12, -.6), (r + .26, -.7), (r + .2, -1.15), (r * .93, -1.3)][::-1], n, trim, kind=1); s.lathe((0, 0, 0), [(r * .93, -1.3), (r * .8, -deep * .56), (r * .5, -deep * .8), (r * .46, -deep * .84)][::-1], n, tone, kind=1)
    s.lathe((0, 0, 0), [(r * .46, -deep * .84), (r * .36, -deep), (r * .3, -deep * 1.22), (r * .36, -deep * 1.32), (r * .3, -deep * 1.34)][::-1], 28, C['steel2'], kind=.5)
    with lit(s, 1.6): s.lathe((0, 0, 0), [(r * .3, -deep * 1.34), (.001, -deep * 1.3)][::-1], 28, glow)
    for k in range(12):   # windows and ribs
        a = (k + .5) * math.tau / 12; c, q = math.cos(a), math.sin(a); R = r * .865; z = -(1.3 + deep * .56) / 2 - .02
        with lit(s, 1.1 if k % 3 else .5): s.box((-.05, -r * .1, -.16), (.06, r * .1, .16), C['glass'] if k % 3 else C['gold'], a, (R * c + .05 * c, R * q + .05 * q, z), 0)
        a = k * math.tau / 12; c, q = math.cos(a), math.sin(a); path(s, [((r + .1) * c, (r + .1) * q, -1.15), (r * .95 * c, r * .95 * q, -1.36), (r * .82 * c, r * .82 * q, -deep * .57), (r * .5 * c, r * .5 * q, -deep * .82)], .13, C['pale'], 6)
def container(s, x, y, r, h, tone, yaw=.3):
    w = r * .84; s.box((-w, -w, .06), (w, w, h - .04), tone, yaw, (x, y, 0)); e = .1
    for a in (-1, 1):
        for b in (-1, 1): s.box((a * w - e, b * w - e, 0), (a * w + e, b * w + e, h), C['steel2'], yaw, (x, y, 0))
    for z0 in (0, h - .14): [s.box((-w, -w - .05, z0), (w, -w + .04, z0 + .14), C['steel'], yaw + q * math.pi / 2, (x, y, 0)) for q in range(4)]
    with lit(s, 1.3): [s.box((-w * .45, -w - .03, h * .44), (w * .45, -w, h * .56), C['cyan'], yaw + q * math.pi / 2, (x, y, 0)) for q in range(4)]
def tank(s, x, y, r, h, glow):
    s.lathe((x, y, 0), [(r, 0), (r, .12), (r * .86, .16)], 20, C['steel2']); s.lathe((x, y, 0), [(r * .86, h * .84), (r, h * .88), (r * .96, h * .97), (r * .6, h), (.001, h)], 20, C['white'])
    with lit(s, 1.15): s.lathe((x, y, 0), [(r * .84, .16), (r * .84, h * .84)], 20, glow)
    [s.tube((x + r * .92 * math.cos(a), y + r * .92 * math.sin(a), .1), (x + r * .92 * math.cos(a), y + r * .92 * math.sin(a), h * .88), .05, .05, C['steel'], 6) for a in np.arange(5) * math.tau / 5]
def pole(s, x, y, h, glow):
    s.lathe((x, y, 0), [(.42, 0), (.38, .14), (.2, .24)], 14, C['steel2']); s.tube((x, y, .1), (x, y, h), .13, .09, C['white'], 10); [s.tube((x, y, z), (x, y, z + .12), .17, .17, C['steel'], 10) for z in (1.4, 2.6)]
    with lit(s, 1.6): s.ball((x, y, h + .16), .27, glow, 2); s.tube((x, y, h - .7), (x, y, h - .2), .13, .13, glow, 10, cap=False)
def crystal(s, x, y, z, h, tone, seed):
    g = np.random.default_rng(seed)
    for k in range(5):
        a = k * 2.4 + seed; l = h * (1 if k == 0 else g.uniform(.4, .7)); d = np.array([math.cos(a) * (.1 if k == 0 else .5), math.sin(a) * (.1 if k == 0 else .5), 1]); d /= np.linalg.norm(d); p = np.array([x, y, z - .15]) + np.array([math.cos(a), math.sin(a), 0]) * (0 if k == 0 else h * .16); w = l * .17
        with lit(s, .8): s.tube(p, p + d * l * .75, w * .8, w, tone * g.uniform(.7, 1.05), 5, False, cap=False); 
        with lit(s, 1.15): s.tube(p + d * l * .75, p + d * l, w, .01, tone, 5, False, cap=False)
def meteor(s, at, r, seed, sub=3, squash=.8, holes=5):
    g = np.random.default_rng(seed); bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1); v = np.array([q.co for q in bm.verts]); f = [tuple(q.index for q in h.verts) for h in bm.faces]; bm.free(); d = 1 + .2 * noise(v + seed, 1.3) + .08 * noise(v + seed, 3.1)
    for _ in range(holes): c = g.normal(size=3); c /= np.linalg.norm(c); w = g.uniform(.25, .5); e = np.linalg.norm(v - c, axis=1) / w; d += np.where(e < 1, -.12 * (1 - e ** 2), 0) + np.where((e >= 1) & (e < 1.4), .05 * (1.4 - e) / .4, 0)
    p = v * d[:, None] * r * [1, 1, squash]; q = np.clip(noise(v + seed, 2.0)[:, None] * .9 + .5, 0, 1); s.add(p + np.array(at), f, mix(C['rock2'][None], C['rock'][None], q), 0, sub > 1)

I = M['isles']
for i, q in enumerate(I):
    s = shapes[f'isle{i}'] = Shape(); r, side = q['r'], -1 if (q['z'] < 0 or (q['z'] == 0 and q['x'] > 0)) else 1; kind = q['kind']; stones = [(o['x'], -o['z'], o['r'], o['h']) for o in M['stones'] if o['on'] == i]
    if kind == 'heart':
        ground(s, r, plates(C['pale'], C['steel'], r=r, n=16), step=.6); body(s, r, q['deep'], C['steel'], C['dark'], C['cyan'], 56)
        with lit(s, 1.25): s.lathe((0, 0, 0), [(5.95, .014), (6.12, .014)], 72, C['cyan']); [strip(s, 2.2, 5.7, a - .022, a + .022, .014, C['cyan'], 1) for a in np.arange(8) * math.pi / 4]; [strip(s, 6.5, 7.0, a - .16, a + .16, .014, C['pink'], 5) for a in np.arange(8) * math.pi / 4 + math.pi / 8]
        s.lathe((0, 0, 0), [(1.5, 0), (1.56, .14), (1.4, .3), (1.3, .62), (1.46, .74), (1.46, .9), (1.3, .95), (.95, .95), (.8, .8), (.001, .8)], 32, C['steel2'], kind=.5)
        with lit(s, 1.6): s.lathe((0, 0, 0), [(1.36, .34), (1.33, .56)], 32, C['cyan']); s.lathe((0, 0, 0), [(.8, .82), (.001, .82)], 32, C['cyan'])
        for a in np.arange(4) * math.pi / 2 + math.pi / 4: s.box((-.2, -.3, 0), (.34, .3, .9), C['white'], a, (1.36 * math.cos(a), 1.36 * math.sin(a), 0))
    elif kind == 'home':
        team = C['yellow'] if q['z'] < 0 else C['purple']; hot = mix(team, C['white'], .15 if q['z'] < 0 else .3); k = 1 if q['z'] < 0 else -1
        ground(s, r, plates(C['pale'], team, r=r), step=.65); body(s, r, q['deep'], C['steel'], team * .9, hot)
        with lit(s, 1.2): s.lathe((0, 0, 0), [(1.6, .014), (1.78, .014)], 40, hot); s.lathe((0, 0, 0), [(.001, .014), (1.0, .014)], 32, hot); [strip(s, 2.1, 4.6, a - .02, a + .02, .014, hot, 1) for a in np.arange(6) * math.pi / 3]
        at = (0, k * (r + 3.6), .4)   # behind it the tower of the team: a dish, a sign of light, its balloons
        s.lathe(at, [(.001, -3), (.7, -2.6), (1.5, -1.2), (1.9, -.5), (2.0, -.1), (1.9, 0), (.001, 0)], 24, C['steel'], kind=1); s.box((-.35, -1.7, -.5), (.35, 1.7, -.2), C['steel2'], 0, (0, k * (r + 1.0), .1)); s.lathe(at, [(.9, 0), (.6, 1.2), (.42, 5.2)], 16, C['white'], kind=1)
        with lit(s, 1.35): [s.lathe(at, [(a, z), (a, z + .16)], 16, hot) for a, z in ((.6, 1.6), (.53, 2.9), (.47, 4.2))]
        s.lathe((0, at[1], at[2] + 5.2), [(.3, 0), (.9, .25), (1.6, .8), (2.0, 1.5), (1.94, 1.52), (1.5, .95), (.8, .42), (.001, .3)], 24, C['white']); s.tube((0, at[1], at[2] + 5.3), (0, at[1], at[2] + 7.2), .07, .05, C['steel'], 6)
        with lit(s, 1.6): s.ball((0, at[1], at[2] + 7.3), .26, hot, 2)
        for a in (.3, .8, math.pi - .3, math.pi - .8):   # rails of light
            x, y = (r - .2) * math.cos(a), (r - .2) * math.sin(a) * k; s.tube((x, y, 0), (x, y, .8), .06, .05, C['steel2'], 6)
            with lit(s, 1.3): s.ball((x, y, .9), .13, hot, 1)
        for j, c in enumerate((team, C['white'], team)): a = j * math.tau / 3 + .6; p = (3.0 * math.cos(a), at[1] + 1.3 * math.sin(a), 5.9 + j * .6); s.lathe(p, [(.001, -1.15), (.09, -1.1), (.05, -1.02), (.32, -.85), (.7, -.45), (.88, 0), (.9, .27), (.75, .66), (.46, .9), (.001, 1.0)], 16, c); s.tube((0, at[1], at[2] + 3.4), (p[0], p[1], p[2] - 1.1), .02, .02, C['white'], 4, cap=False)
    elif kind == 'side':   # a rock with a landing place
        ground(s, r, lambda x, y: mix(C['rock2'][None], C['rock'][None], np.clip(noise(np.stack([x, y, x * 0], 1), .5)[:, None] + .5, 0, 1)), kind=0); g = np.random.default_rng(3); seg, lay, v = 26, 7, []
        for j in range(lay + 1):
            d = q['deep'] * 1.02 * (j / lay) ** 1.1; R = rock(r, q['deep'] * 1.06, d) + (.05 if j == 0 else 0)
            for a in np.arange(seg) / seg * math.tau: w = 1 + .1 * noise(np.array([math.cos(a) * 2, math.sin(a) * 2, d]), 1.1) * min(1, j); v.append((R * w * math.cos(a), R * w * math.sin(a), -d + g.uniform(-.15, .15) * (0 < j < lay)))
        v = np.array(v); s.add(v, [(j * seg + a, (j + 1) * seg + a, (j + 1) * seg + (a + 1) % seg, j * seg + (a + 1) % seg) for j in range(lay) for a in range(seg)] + [tuple(lay * seg + a for a in range(seg))[::-1]], mix(C['rock2'][None], C['rock3'][None], np.clip(noise(v, .9)[:, None] * .8 + .35, 0, 1)), 0, True)
        s.lathe((0, 0, 0), [(1.9, .02), (2.1, .02)], 40, C['white'], kind=1)
        with lit(s, 1.25): s.lathe((0, 0, 0), [(2.25, .02), (2.36, .02)], 40, C['lime']); [s.ball((2.3 * math.cos(a), 2.3 * math.sin(a), .04), .11, C['lime'], 1) for a in np.arange(6) * math.pi / 3]
        for k in range(7): a = k * math.tau / 7 + .4; e = r - .25; crystal(s, e * math.cos(a), e * math.sin(a), -.5 if k % 2 else -.1, 1.7 if k % 2 else .8, C['crystal'] if k % 3 else C['crystal2'], k); 
        [crystal(s, 3.4 * math.cos(a), 3.4 * math.sin(a), -2.6, 1.9, C['crystal2'] if k % 2 else C['crystal'], k + 9) for k, a in enumerate(np.arange(5) * math.tau / 5)]
    else:
        glow = {'orbit': C['pink'] if i in (5, 6) else C['cyan'], 'lift': C['lime']}[kind]; n = 6 if kind == 'orbit' else 24; R = r / math.cos(math.pi / n) if n == 6 else r; d = q['deep']
        s.lathe((0, 0, 0), [(R, 0), (R * .62, 0)][::-1], n, C['pale'], False, kind=1); s.lathe((0, 0, 0), [(R * .62, 0), (.001, 0)][::-1], n, C['steel'], False, kind=1)
        s.lathe((0, 0, 0), [(R, 0), (R + .14, -.06), (R + .14, -.26), (R, -.34)][::-1], n, C['white'], False)
        with lit(s, 1.4): s.lathe((0, 0, 0), [(R, -.34), (R + .03, -.42), (R, -.5)][::-1], n, glow, False); s.lathe((0, 0, 0), [(R * .6, .014), (R * .655, .014)], n, glow, False); [strip(s, .5, r * .5, a - .05, a + .05, .014, glow, 1) for a in np.arange(3) * math.tau / 3 + .5]
        s.lathe((0, 0, 0), [(R, -.5), (R * .7, -d), (R * .3, -d - .1)][::-1], n, C['steel2'], False, kind=1)
        for a in np.arange(3) * math.tau / 3 + .5:
            x, y = r * .56 * math.cos(a), r * .56 * math.sin(a); s.lathe((x, y, 0), [(.2, -d + .1), (.24, -d - .3), (.42, -d - .7), (.36, -d - .7)][::-1], 14, C['steel'])
            with lit(s, 1.5): s.lathe((x, y, 0), [(.36, -d - .68), (.12, -d - 1.7), (.001, -d - 1.9)][::-1], 12, glow)
    for x, y, R, h in stones:
        if kind == 'heart' and x == 0: continue
        if h > 3: pole(s, x, y, h, C['cyan'] if kind == 'heart' else hot)
        elif R > .8: container(s, x, y, R, h, C['orange'] if kind == 'heart' else C['white'] if kind == 'side' else mix(team, C['white'], .25), .3)
        else: tank(s, x, y, R, h, C['pink'] if kind == 'heart' else hot)
shapes['far'] = far

# ------------------------------------------------------------------ far away: the yard, rocks, satellites
def panel(s, a, b, w, up=(0, 0, 1)):
    """A wing of solar cells."""
    a, b = np.array(a, float), np.array(b, float); d = (b - a) / np.linalg.norm(b - a); l = np.linalg.norm(b - a); u = np.cross(d, up); u /= np.linalg.norm(u); n = max(2, round(l / 2.2)); o = np.cross(u, d) * .06
    for k in range(n):
        for e in (-1, 1): p = [a + d * l * (k + t) / n + u * w * v for t, v in ((.04, e * .06), (.96, e * .06), (.96, e), (.04, e))]; p = p if e > 0 else p[::-1]; s.add([x + o for x in p], [(0, 1, 2, 3)], C['panel'], 1); s.add([x - o for x in p], [(3, 2, 1, 0)], C['panel'] * .7, 1)
    s.tube(a, b, .16, .16, C['pale'], 6)
def module(s, a, b, r, tone, glow=None):
    a, b = np.array(a, float), np.array(b, float); d = (b - a) / np.linalg.norm(b - a); s.tube(a, b, r, r, tone, 14, kind=1); s.tube(a - d * r * .4, a, r * .6, r, C['steel'], 14); s.tube(b, b + d * r * .4, r, r * .6, C['steel'], 14); [s.tube(a + (b - a) * t - d * .15, a + (b - a) * t + d * .15, r * 1.06, r * 1.06, C['steel2'], 14) for t in (.25, .75)]
    if glow is not None:
        with lit(s, 1.2): s.tube(a + (b - a) * .47, a + (b - a) * .53, r * 1.03, r * 1.03, glow, 14, cap=False)
def station(x, y, z, k, yaw):   # a wheel with spokes
    s = Shape(); n = 40; R = 13; t = np.arange(n) / n * math.tau
    rows = [np.stack([(R + 1.7 * math.cos(a)) * np.cos(t), (R + 1.7 * math.cos(a)) * np.sin(t), np.full(n, 1.7 * math.sin(a))], 1) for a in np.linspace(0, math.tau, 13)[::-1]]; surface(s, rows, C['white'], 1)
    with lit(s, 1.25):
        for zz in (.5, -.5): s.lathe((0, 0, 0), [(R + 1.66, zz - .12), (R + 1.66, zz + .12)], n, C['gold']); 
        s.lathe((0, 0, 0), [(R - 1.72, -.18), (R - 1.72, .18)][::-1], n, C['cyan'])
    for a in np.arange(6) * math.pi / 3: module(s, (3 * math.cos(a), 3 * math.sin(a), 0), ((R - 2) * math.cos(a), (R - 2) * math.sin(a), 0), .55, C['pale'])
    s.lathe((0, 0, 0), [(.001, -6), (1.4, -5.6), (2, -4), (2, -2), (3.2, -1.4), (3.2, 1.4), (2, 2), (2, 5), (1.2, 6), (.001, 6.2)], 24, C['steel'], kind=1)
    with lit(s, 1.3): s.lathe((0, 0, 0), [(3.24, -.35), (3.24, .35)], 24, C['cyan'])
    for e in (-1, 1): panel(s, (0, 0, e * 6.4), (0, 0, e * 15), 3.4, (1, 0, 0))
    put(far, s, (x, y, z), yaw, .5, .3, k)
def dish(x, y, z, r, a): t = Shape(); t.lathe((0, 0, 0), [(.001, 0), (r * .5, r * .12), (r * .85, r * .38), (r, r * .62), (r * .97, r * .64), (r * .8, r * .42), (.001, r * .08)], 20, C['white']); t.tube((0, 0, 0), (0, 0, r * .9), .1, .08, C['steel'], 6); t.shine = 1.5; t.ball((0, 0, r * .95), r * .1, C['red'], 1); t.shine = 0; put(far, t, (x, y, z), a, .7)
def satellite(x, y, z, yaw, k=1): t = Shape(); t.box((-1, -1, -1.4), (1, 1, 1.4), C['gold']); [panel(t, (e * 1.1, 0, 0), (e * 8, 0, 0), 1.5) for e in (-1, 1)]; t.lathe((0, 0, 1.4), [(.2, 0), (1.3, .5), (1.6, 1.1), (1.2, .6), (.001, .2)], 14, C['white']); put(far, t, (x, y, z), yaw, .4, .3, k)
station(-62, 58, 8, 1.15, .5)
def yard(x, y, z):   # a platform with domes and towers, like a small town
    s = Shape(); ground(s, 15, plates(C['pale'], C['steel'], r=15, n=20), step=1.7, share=.3); d = s.pic; s.pic = [-1] * len(d); DISCS.pop(); body(s, 15, 7, C['steel'], C['dark'], C['pink'], 40)
    for k, (a, dd, r) in enumerate(((.3, 8, 3.2), (1.9, 7.5, 2.6), (3.4, 9, 3.0), (4.9, 8, 2.4))):
        p = (dd * math.cos(a), dd * math.sin(a), 0); s.lathe(p, [(r * 1.1, 0), (r * 1.1, .7), (r, .8)], 20, C['steel2'])
        with lit(s, .75): s.lathe(p, [(r, .8), (r * .92, .8 + r * .45), (r * .62, .8 + r * .82), (.001, .8 + r)], 20, C['glass'])
        [path(s, [(p[0] + r * 1.02 * math.cos(b) * c, p[1] + r * 1.02 * math.sin(b) * c, .8 + r * 1.02 * q_) for c, q_ in ((1, 0), (.92, .45), (.62, .82), (.02, 1))], .12, C['white'], 5) for b in np.arange(6) * math.pi / 3]
    for a, dd, h, w, c in ((1.1, 9.5, 13, 1.5, 'cyan'), (2.6, 4, 17, 1.9, 'pink'), (4.2, 5, 11, 1.4, 'gold'), (5.7, 6, 14.5, 1.6, 'cyan')):
        p = (dd * math.cos(a), dd * math.sin(a), 0); s.lathe(p, [(w * 1.2, 0), (w, 1.2), (w * .9, h * .7), (w * .5, h * .9), (.12, h), (.06, h * 1.18)], 12, C['white'], kind=1)
        with lit(s, 1.2): [s.lathe(p, [(w * (1.03 - .12 * u), h * u), (w * (1.025 - .12 * u), h * u + .3)], 12, C[c]) for u in (.18, .32, .46, .6)]; s.ball((p[0], p[1], h * 1.2), .28, C[c], 1)
    put(far, s, (x, y, z))
yard(70, 40, 3)
for k, (x, y, z, r) in enumerate(((-66, -42, 6, 10), (52, -52, -4, 9), (24, 82, -8, 8), (-30, 88, 20, 7), (96, -12, 14, 9), (-96, 8, -6, 12), (18, -84, 16, 7), (-24, -82, -6, 9))): meteor(far, (x, y, z), r, k + 2, 3, .8); [crystal(far, x + r * .8 * math.cos(a), y + r * .8 * math.sin(a), z + r * .42, r * .55, C['crystal'] if (k + j) % 2 else C['crystal2'], k + j) for j, a in enumerate((.6, 2.8, 4.7))]
for k in range(46): a, d = k * 2.399, 44 + (k * 23) % 60; meteor(far, (d * math.cos(a), d * math.sin(a), -16 + (k * 37) % 46 if d > 60 else -14 - (k * 5) % 10), 1 + (k * 7 % 10) * .24, k, 1, .8, 0)
module(far, (-70, -40, 15), (-62, -44, 15), 2, C['white'], C['cyan']); module(far, (-66, -42, 12), (-66, -42, 18), 1.3, C['pale']); panel(far, (-62, -44, 17), (-52, -49, 19), 2.6); panel(far, (-70, -40, 17), (-80, -35, 19), 2.6); dish(-66, -42, 19, 3.2, 1.0)
satellite(34, -38, 17, .5, .9); satellite(-38, 30, 22, 1.4, .8); satellite(86, -44, 26, 2.1, 1.3); dish(52, -52, 3.4, 3.4, -1.4)
def shuttle():
    s = Shape(); f = lambda x, w, h, z: np.stack([np.full(14, x), w * np.cos(np.arange(14) / 14 * math.tau), z + h * np.sin(np.arange(14) / 14 * math.tau)], 1); surface(s, [f(*q) for q in ((7, .02, .02, -.1), (6.4, .55, .4, 0), (5, 1.05, .85, .1), (3, 1.4, 1.25, .3), (-3.5, 1.5, 1.35, .3), (-5, 1.35, 1.2, .35), (-5.6, .9, .8, .4))], C['white'], 1); s.add(f(-5.6, .9, .8, .4), [tuple(range(14))], C['dark'])
    for e in (-1, 1): p = [(1.5, e * 1.2, 0), (-3.4, e * 5, -.1), (-5, e * 5, -.1), (-4.6, e * 1.2, 0)]; p = p if e > 0 else p[::-1]; s.add([(a, b, c + .12) for a, b, c in p], [(0, 1, 2, 3)], C['pale'], 1); s.add(p, [(3, 2, 1, 0)], C['steel2'], 1); s.tube((-3, e * 5, 0), (-6, e * 5, .1), .3, .4, C['red'], 10); s.shine = 1.7; s.tube((-6, e * 5, .1), (-8.2, e * 5, .1), .34, .02, C['cyan'], 8, cap=False); s.shine = 0
    s.add([(-2.6, .08, 1.5), (-5.2, .08, 1.5), (-6, .08, 3.6), (-4.8, .08, 3.6)], [(0, 1, 2, 3), (3, 2, 1, 0)], C['red']); s.shine = 1; s.ball((3.9, 0, .8), .85, C['glass'], 2, squash=.7); s.shine = 1.7; s.tube((-5.6, 0, .4), (-9, 0, .4), .75, .02, C['cyan'], 10, cap=False); s.shine = 0; return s
def freighter():
    s = Shape(); s.box((-9, -.6, -.6), (7, .6, .6), C['steel2']); [s.box((-7.5 + k * 3.6, e * .7 if e > 0 else -2.9, -1.2), (-4.4 + k * 3.6, 2.9 if e > 0 else -.7, 1.2), [C['orange'], C['blue'], C['white'], C['red']][(k + (e > 0) * 2) % 4]) for k in range(4) for e in (-1, 1)]; s.box((7, -1.6, -1.2), (10.4, 1.6, 1.5), C['white']); s.box((-11.4, -2.4, -1.6), (-9, 2.4, 1.6), C['steel']); s.shine = 1.2; s.box((10.4, -1.2, .3), (10.5, 1.2, 1.0), C['glass']); s.shine = 1.7; [s.tube((-11.4, e, 0), (-15, e, 0), .9, .03, C['pink'], 10, cap=False) for e in (-1.3, 1.3)]; s.shine = 0; return s
shapes['drift0'], shapes['drift1'] = shuttle(), freighter()

def metal(n=512):
    """Plates of several sizes with seams and rivets."""
    y, x = np.mgrid[0:n, 0:n] / n; g = np.random.default_rng(6); o = np.full((n, n), .47)
    def seam(u, w): return np.clip(1 - np.abs((u + .5) % 1 - .5) / w, 0, 1)
    o += g.uniform(-.05, .05, (4, 4))[(y * 4).astype(int), (x * 4).astype(int)]; o -= .26 * np.maximum(seam(x * 4, .02), seam(y * 4, .02)); half = ((np.floor(x * 4) + np.floor(y * 4) * 3) % 4 == 1); o -= .16 * np.where(half, seam(x * 8, .03), 0); half = ((np.floor(x * 4) * 2 + np.floor(y * 4)) % 5 == 2); o -= .16 * np.where(half, seam(y * 12, .05), 0)
    fx, fy = np.abs((x * 4) % 1 - .5), np.abs((y * 4) % 1 - .5); o += .12 * (np.hypot(fx - .42, fy - .42) < .025); return o + .08 * (soft(90, 2) - .5) + .1 * (soft(7, 9) - .5)
def craters(): a, b = tile(6, 1), tile(15, 2); return .5 + .3 * np.clip((a[0] - .22) * 3, -1, .4) + .16 * np.clip((b[0] - .25) * 3, -1, .4) + .24 * (soft(20, 4) - .5) + .16 * (soft(80, 5) - .5)
pattern(metal(), craters())
finish([((0, 44, 8), (0, 0, 0)), ((30, -34, 24), (0, 4, -2)), ((8, -8, 4.4), (-6, 8, 0)), ((-14, 22, 9), (60, 40, 4)), ((-10, 36, 5), (3, 22, 2))], normals=True)
