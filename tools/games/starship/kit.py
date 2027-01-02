"""
Gemideki Hain: what the three places are built with (docs/STARSHIP.md). Used by `place.py` and by the three `place_*.py`; draws nothing by itself.
The floor plan comes from `engine/places.ts` (as JSON, from node). Blender: x towards the right, y away from the viewer, z up; the game: z = -y.
"""
import json, math, random, subprocess, sys
import numpy as np
W, REPO, PLACE, MODE = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4]
AT = ['ship', 'polar', 'submarine'].index(PLACE)
E = f'{REPO}/src/features/games/games/starship/engine'
PLAN = json.loads(subprocess.run(['node', '--no-warnings', '-e', f"Promise.all([import('{E}/places.ts'), import('{E}/world.ts')]).then(([p, s]) => {{ const w = p.worldAt({AT}); console.log(JSON.stringify({{ rooms: w.rooms, walls: w.walls, doors: w.doors, blocks: w.blocks, rounds: w.rounds, vents: w.vents, jobs: w.jobs, valves: w.valves, light: w.light, monitor: w.monitor, frame: s.FRAME, wall: s.WALL }})); }})"], capture_output=True, text=True, check=True).stdout)
HT, T = 1.45, PLAN['wall']
# the sixteen fields of the picture of surfaces and of the screens; a place names its own surfaces
TILES = ['plate', 'light', 'grate', 'soft', 'wall', 'slots', 'ribs', 'skirt', 'white', 'dark', 'steel', 'hazard', 'crate', 'door', 'keys', 'roof']
SCREENS = ['radar', 'route', 'graph', 'code', 'body', 'cells', 'power', 'map', 'switches', 'stars', 'warm', 'bars', 'target', 'wave', 'lock', 'plain']
R = random.Random(5)
def room(x, z): return next((r['id'] for r in PLAN['rooms'] if r['x0'] <= x < r['x1'] and r['z0'] <= z < r['z1']), None)

groups = {}
def add(group, v, f, uv, tint=(1, 1, 1), smooth=False):
    """v in the game's coordinates (x, up, z); uv = one pair a point (or a face corner), tint = one colour or one a point."""
    v = np.asarray(v, float); uv = np.asarray(uv, float); t = np.broadcast_to(np.asarray(tint, float), (len(v), 3))
    groups.setdefault(group, []).append((np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1), f, uv, t, smooth))
def at(name, u, v, inset=.006):
    names = SCREENS if name in SCREENS else TILES; r, c = divmod(names.index(name), 4); u = inset + u * (1 - 2 * inset); v = inset + v * (1 - 2 * inset); return ((c + u) / 4, 1 - (r + 1 - v) / 4)
def quad(group, p, name, r=(0, 0, 1, 1), tint=(1, 1, 1)):
    """p = lower left, lower right, upper right, upper left as seen from the front."""
    add(group, p, [(0, 1, 2, 3)], [at(name, *q) for q in ((r[0], r[1]), (r[2], r[1]), (r[2], r[3]), (r[0], r[3]))], tint)
def spin(v, yaw, to): c, s = math.cos(yaw), math.sin(yaw); return [(x * c + z * s + to[0], y + to[1], -x * s + z * c + to[2]) for x, y, z in v]
def box(group, lo, hi, name='white', tint=(1, 1, 1), bevel=.03, yaw=0, to=(0, 0, 0), faces=None, bottom=False):
    """A box with rounded-off edges. `faces`: other surfaces, e.g. {'top': ('keys', (0, 0, 1, 1), tint)}; front = +z."""
    (x0, y0, z0), (x1, y1, z1) = lo, hi; b = min(bevel, (x1 - x0) / 3, (y1 - y0) / 3, (z1 - z0) / 3); faces = faces or {}
    fit = lambda a: (0, 0, min(1, a[0]), min(1, a[1]))
    P = dict(front=[(x0 + b, y0, z1), (x1 - b, y0, z1), (x1 - b, y1 - b, z1), (x0 + b, y1 - b, z1)], back=[(x1 - b, y0, z0), (x0 + b, y0, z0), (x0 + b, y1 - b, z0), (x1 - b, y1 - b, z0)],
             left=[(x0, y0, z0 + b), (x0, y0, z1 - b), (x0, y1 - b, z1 - b), (x0, y1 - b, z0 + b)], right=[(x1, y0, z1 - b), (x1, y0, z0 + b), (x1, y1 - b, z0 + b), (x1, y1 - b, z1 - b)],
             top=[(x0 + b, y1, z1 - b), (x1 - b, y1, z1 - b), (x1 - b, y1, z0 + b), (x0 + b, y1, z0 + b)])
    S = dict(front=(x1 - x0, y1 - y0), back=(x1 - x0, y1 - y0), left=(z1 - z0, y1 - y0), right=(z1 - z0, y1 - y0), top=(x1 - x0, z1 - z0))
    for side, p in P.items():
        n, r, t = faces.get(side, (name, None, tint)); quad(group, spin(p, yaw, to), n, r or fit(S[side]), t)
    if bottom: quad(group, spin([(x0 + b, y0, z0 + b), (x1 - b, y0, z0 + b), (x1 - b, y0, z1 - b), (x0 + b, y0, z1 - b)], yaw, to), name, (0, 0, 1, 1), tint)
    light = tuple(min(1, c * 1.12) for c in tint)
    ring = [(x0 + b, y1 - b, z1), (x1 - b, y1 - b, z1), (x1, y1 - b, z1 - b), (x1, y1 - b, z0 + b), (x1 - b, y1 - b, z0), (x0 + b, y1 - b, z0), (x0, y1 - b, z0 + b), (x0, y1 - b, z1 - b)]
    inner = [(x0 + b, y1, z1 - b), (x1 - b, y1, z1 - b), (x1 - b, y1, z1 - b), (x1 - b, y1, z0 + b), (x1 - b, y1, z0 + b), (x0 + b, y1, z0 + b), (x0 + b, y1, z0 + b), (x0 + b, y1, z1 - b)]
    for i in range(8):
        j = (i + 1) % 8; q = [ring[i], ring[j], inner[j], inner[i]] if i % 2 == 0 else [ring[i], ring[j], inner[i]]
        add(group, spin(q, yaw, to), [tuple(range(len(q)))], [at(name, .5, .5)] * len(q), light)
        if i % 2: a, c = ring[i], ring[j]; add(group, spin([(a[0], y0, a[2]), (c[0], y0, c[2]), c, a], yaw, to), [(0, 1, 2, 3)], [at(name, .5, .2), at(name, .52, .2), at(name, .52, .8), at(name, .5, .8)], light)
def lathe(group, profile, to, name='white', tint=(1, 1, 1), n=24, a0=0, a1=math.tau, tints=None):
    """A turned shape: (radius, height) from below to above on the outside."""
    v, uv, tt, f = [], [], [], []; k = len(profile); whole = abs(a1 - a0 - math.tau) < 1e-6; ln = np.append(0, np.cumsum([math.dist(a, b) for a, b in zip(profile, profile[1:])])); ln = ln / max(1, ln[-1])
    for i in range(n + 1):
        a = a0 + (a1 - a0) * i / n; u = abs(((i / n * 4) % 2) - 1)
        for j, (r, y) in enumerate(profile): v.append((to[0] + math.sin(a) * r, to[1] + y, to[2] + math.cos(a) * r)); uv.append(at(name, u, ln[j])); tt.append((tints or {}).get(j, tint))
    for i in range(n):
        for j in range(k - 1): f.append((i * k + j, (i + 1) * k + j, (i + 1) * k + j + 1, i * k + j + 1))
    add(group, v, f, uv, tt, True)
def disc(group, to, r, name='white', tint=(1, 1, 1), n=24, r0=0):
    if r0: lathe(group, [(r, 0), (r0, 0)], to, name, tint, n); return
    add(group, [(to[0] + math.sin(i / n * math.tau) * r, to[1], to[2] + math.cos(i / n * math.tau) * r) for i in range(n)], [tuple(range(n))], [at(name, .5 + .5 * math.sin(i / n * math.tau), .5 - .5 * math.cos(i / n * math.tau)) for i in range(n)], tint)
def tube(group, pts, r, name='steel', tint=(1, 1, 1), n=8):
    pts = [np.array(p, float) for p in pts]; v, uv, f = [], [], []; up = np.array((.123, .987, .1))
    for i, p in enumerate(pts):
        d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]); d /= np.linalg.norm(d); a = np.cross(d, up); a /= np.linalg.norm(a); b = np.cross(a, d)
        for k in range(n): t = k / n * math.tau; v.append(p + (a * math.cos(t) + b * math.sin(t)) * r); uv.append(at(name, abs(k / n * 2 - 1), (i * .37) % 1))
    for i in range(len(pts) - 1):
        for k in range(n): f.append((i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k))
    add(group, v, [q[::-1] for q in f], uv, tint, True)
def bend(*pts, r=.18, n=4):
    """A line with rounded corners."""
    P = [np.array(p, float) for p in pts]; out = [P[0]]
    for a, b, c in zip(P, P[1:], P[2:]):
        u, w = (a - b), (c - b); q = min(r, np.linalg.norm(u) / 2, np.linalg.norm(w) / 2); s, e = b + u / np.linalg.norm(u) * q, b + w / np.linalg.norm(w) * q
        out += [s * (1 - t) ** 2 + b * 2 * t * (1 - t) + e * t * t for t in [i / n for i in range(n + 1)]]
    return out + [P[-1]]
def glow(p, name='plain', tint=(1, 1, 1), power=1.0, r=(0, 0, 1, 1), g='glow'): quad(g, p, name, r, tuple(c * power for c in tint))
def strip(x0, y, z0, x1, z1, h, tint, out=(0, 0)):
    """A thin line of light on a wall."""
    glow([(x0 + out[0], y, z0 + out[1]), (x1 + out[0], y, z1 + out[1]), (x1 + out[0], y + h, z1 + out[1]), (x0 + out[0], y + h, z0 + out[1])], 'plain', tint)
def screen(x, y, z, w, h, name, yaw=0, lean=0.0, frame=True):
    """A screen; its middle below at x, y, z."""
    c, s = math.cos(lean), math.sin(lean); q = lambda a, b, d: (a, b * c + d * s, -b * s + d * c)
    p = [q(-w / 2, 0, 0), q(w / 2, 0, 0), q(w / 2, h, 0), q(-w / 2, h, 0)]; glow(spin(p, yaw, (x, y, z)), name)
    if frame:
        o = .035; b = [q(-w / 2 - o, -o, -.006), q(w / 2 + o, -o, -.006), q(w / 2 + o, h + o, -.006), q(-w / 2 - o, h + o, -.006)]; quad('solid', spin(b, yaw, (x, y, z)), 'dark', (0, 0, 1, 1), (1.3, 1.3, 1.45))

def mark(x0, z0, x1, z1, name='hazard', tint=(1, 1, 1), y=.008):
    """A band on the floor, repeated along its length."""
    along = x1 - x0 > z1 - z0; n = max(1, round((x1 - x0 if along else z1 - z0) / max(.5, min(1, 2 * (z1 - z0 if along else x1 - x0)))))
    for i in range(n):
        a, b = i / n, (i + 1) / n; p = (x0 + (x1 - x0) * a, z0, x0 + (x1 - x0) * b, z1) if along else (x0, z0 + (z1 - z0) * a, x1, z0 + (z1 - z0) * b)
        quad('solid', [(p[0], y, p[3]), (p[2], y, p[3]), (p[2], y, p[1]), (p[0], y, p[1])], name, (0, 0, 1, .24) if along else (0, 0, .24, 1), tint)

# ------------------------------------------------------------------ plants
def plant(x, y, z, s=1.0, kind=0, n=9):
    g0, g1 = [((.05, .26, .07), (.24, .72, .2)), ((.04, .3, .16), (.2, .82, .5)), ((.22, .1, .3), (.72, .36, .9)), ((.3, .24, .03), (.95, .8, .2))][kind]
    for i in range(n):
        a = i / n * math.tau + R.uniform(-.3, .3); l = s * R.uniform(.7, 1.1); w = l * .2; tilt = R.uniform(.5, 1.15); v, tt, f = [], [], []
        for k in range(5):
            t = k / 4; d = l * t; h = math.sin(tilt) * d - .55 * t * t * l * .7; o = math.cos(tilt) * d; ww = w * math.sin(math.pi * min(.98, .12 + t * .86)); c = [p + (q - p) * t for p, q in zip(g0, g1)]
            for e in (-1, 0, 1): v.append((x + math.sin(a) * o + math.cos(a) * ww * e, y + h + (0 if e else -.02 * s), z + math.cos(a) * o - math.sin(a) * ww * e)); tt.append(c if e else [q * .75 for q in c])
            if k: b = k * 3; f += [(b - 3, b - 2, b + 1, b), (b - 2, b - 1, b + 2, b + 1)]
        add('plants', v, f, [at('white', .5, .5)] * len(v), tt, True)
def pot(x, z, s=1.0, kind=0, y=0): lathe('solid', [(.12 * s, 0), (.17 * s, .02), (.2 * s, .3 * s), (.17 * s, .3 * s), (.16 * s, .26 * s), (0, .26 * s)], (x, y, z), 'white', (.9, .92, .95), 16, tints={4: (.12, .08, .05), 5: (.12, .08, .05)}); plant(x, y + .24 * s, z, .55 * s, kind)


B = {}
for b in PLAN['blocks']: B.setdefault(b['kind'], []).append(b)
def lohi(b, y0, y1, k=0): return (b['x0'] + k, y0, b['z0'] + k), (b['x1'] - k, y1, b['z1'] - k)
def job(kind, where): return next(j for j in PLAN['jobs'] if j['kind'] == kind and j['room'] == where)
def panel(j, name, body=(1.8, 1.8, 2), surface='dark', low=.35, high=1.15, half=.4):
    """A panel on the wall for a job (or the fuse box) with a screen in it."""
    o = (j['x'], 0, j['z']); box('solid', (-half, low, -.02), (half, high, .1), surface, body, .03, j['r'], o); a = high - low - .24
    c = spin([(0, low + .12, .106)], j['r'], o)[0]; screen(*c, half * 2 - .24, a, name, j['r'], frame=False)
def plates(poly, tones, tile='roof', y=HT - .012, flip=True):
    """Fills what lies between the rooms inside an outline with a surface, a field a metre."""
    def clip(p):
        for a, b in zip(poly, poly[1:] + poly[:1]):
            s = lambda q: (b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]); out = []
            for c, d in zip(p, p[1:] + p[:1]):
                sc, sd = s(c) <= 0, s(d) <= 0
                if sc: out.append(c)
                if sc != sd: t = s(c) / (s(c) - s(d)); out.append((c[0] + (d[0] - c[0]) * t, c[1] + (d[1] - c[1]) * t))
            p = out
            if not p: return []
        return p
    for x in range(-3, 40):
        for z in range(-3, 27):
            if room(x + .5, z + .5): continue
            p = clip([(x, z), (x, z + 1), (x + 1, z + 1), (x + 1, z)])
            if len(p) < 3: continue
            f = flip and R.random() < .5; add('roof', [(a, y, b) for a, b in p], [tuple(range(len(p)))], [at(tile, (a - x) if f else 1 - (a - x), 1 - (b - z)) for a, b in p], tones())
