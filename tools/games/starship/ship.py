"""
Gemideki Hain, step 3: the ship, with its light worked out beforehand (docs/STARSHIP.md).
  python tools/games/starship/ship.py <work folder with tiles.png> <repository> preview [x y z  tx ty tz] | bake
The floor plan comes from `engine/ship.ts` (as JSON, from node). Blender: x towards the bow, y away from the viewer, z up; the game: z = -y.
"""
import bpy, json, math, random, subprocess, sys, time
import numpy as np
W, REPO, MODE = sys.argv[1], sys.argv[2], sys.argv[3]
t0 = time.time()
E = f'{REPO}/src/features/games/games/starship/engine/ship.ts'
PLAN = json.loads(subprocess.run(['node', '--no-warnings', '-e', f"import('{E}').then(s=>console.log(JSON.stringify({{rooms:s.ROOMS,walls:s.WALLS,doors:s.DOORS,blocks:s.BLOCKS,rounds:s.ROUNDS,vents:s.VENTS,jobs:s.JOBS,valves:s.VALVES,light:s.LIGHT_PANEL,pods:s.PODS,frame:s.FRAME,wall:s.WALL}})))"], capture_output=True, text=True, check=True).stdout)
HT, T = 1.45, PLAN['wall']
TILES = ['plate', 'light', 'grate', 'soft', 'wall', 'slots', 'ribs', 'skirt', 'white', 'dark', 'steel', 'hazard', 'crate', 'door', 'keys', 'roof']
SCREENS = ['radar', 'route', 'graph', 'code', 'body', 'cells', 'power', 'map', 'switches', 'stars', 'warm', 'bars', 'target', 'wave', 'lock', 'plain']
ACCENT = dict(garden=(.25, 1, .4), reactor=(.1, .8, 1), lab=(.62, .38, 1), mess=(1, .62, .22), cargo=(1, .42, .1), med=(.3, 1, .82), pods=(1, .22, .2), watch=(.25, .5, 1), shield=(1, .3, .75), comms=(1, .85, .2), bridge=(.2, .62, 1), hall=(.55, .8, 1))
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

# ------------------------------------------------------------------ floors
FLOOR = dict(hall=('plate', (1.05, 1.1, 1.2)), garden=('light', (.72, .86, .72)), reactor=('plate', (.8, .95, 1.1)), lab=('soft', (.8, .76, .92)), mess=('light', (1.0, .9, .78)), cargo=('plate', (1.35, 1.15, 1.0)), med=('soft', (.82, .95, .93)), pods=('plate', (1.2, 1.0, 1.05)), watch=('grate', (1.0, 1.1, 1.35)), shield=('light', (.86, .76, .9)), comms=('light', (.92, .88, .72)), bridge=('plate', (.85, 1.0, 1.4)))
for q, r in enumerate(PLAN['rooms']):
    name, tint = FLOOR[r['id']]; y = q * .0005  # a hair apart, so that every room gets its own place in the picture of light
    for x in range(r['x0'], r['x1']):
        for z in range(r['z0'], r['z1']):
            n, t = name, tint
            if r['id'] == 'reactor' and math.dist((x + .5, z + .5), (4, 12)) < 2.9: n, t = 'grate', (.9, 1.1, 1.25)
            if r['id'] == 'cargo' and (x in (17, 18) and z in (18, 19, 20) or x in (19, 20) and z in (20, 21, 22)): n, t = 'grate', (1.2, 1.1, 1)
            if r['id'] == 'bridge' and 8 <= z < 16 and x >= 32: n, t = 'light', (.42, .52, .78)
            if r['id'] == 'mess' and math.dist((x + .5, z + .5), (19, 3.7)) < 3: n, t = 'soft', (.98, .8, .6)
            k = R.uniform(.95, 1.05); quad('floor', [(x, y, z + 1), (x + 1, y, z + 1), (x + 1, y, z), (x, y, z)], n, (0, 0, 1, 1), tuple(c * k for c in t))
def mark(x0, z0, x1, z1, name='hazard', tint=(1, 1, 1), y=.008):
    """A band on the floor, repeated along its length."""
    along = x1 - x0 > z1 - z0; n = max(1, round((x1 - x0 if along else z1 - z0) / max(.5, min(1, 2 * (z1 - z0 if along else x1 - x0)))))
    for i in range(n):
        a, b = i / n, (i + 1) / n; p = (x0 + (x1 - x0) * a, z0, x0 + (x1 - x0) * b, z1) if along else (x0, z0 + (z1 - z0) * a, x1, z0 + (z1 - z0) * b)
        quad('solid', [(p[0], y, p[3]), (p[2], y, p[3]), (p[2], y, p[1]), (p[0], y, p[1])], name, (0, 0, 1, .24) if along else (0, 0, .24, 1), tint)
for z in (7, 15):  # a line of light in the middle of the long corridors
    for x in range(8, 30, 2): glow([(x + .2, .006, z + 1.03), (x + 1.2, .006, z + 1.03), (x + 1.2, .006, z + .97), (x + .2, .006, z + .97)], 'plain', (.35, .75, 1), .8)
mark(17.15, 11.05, 21.85, 11.3); mark(17.3, 18.55, 19.1, 18.75); mark(17.3, 20.45, 19.0, 20.62)
for x, z, r, c in ((19, 3.7, 2.75, 'mess'), (4, 12, 2.05, 'reactor'), (29, 4.3, 1.5, 'shield'), (29.6, 20.1, 1.35, 'comms'), (12, 13.2, .85, 'med'), (32, 12, 1.1, 'bridge')):
    disc('glow', (x, .009, z), r, 'plain', tuple(v * .9 for v in ACCENT[c]), 48, r - .05)

# ------------------------------------------------------------------ walls: a panel a metre, a skirting, a line of light, a dark rim on top
KIND = dict(hall=['wall', 'slots', 'wall', 'ribs'], garden=['ribs', 'wall'], reactor=['slots', 'ribs'], lab=['wall', 'wall', 'slots'], mess=['wall', 'ribs'], cargo=['ribs', 'slots'], med=['wall'], pods=['slots', 'wall'], watch=['slots'], shield=['ribs', 'wall'], comms=['wall', 'slots'], bridge=['wall', 'ribs'])
PAINT = dict(hall=(.86, .92, 1.0), garden=(.82, .97, .84), reactor=(.7, .84, .95), lab=(.9, .84, 1.0), mess=(1.0, .88, .74), cargo=(.95, .78, .62), med=(.86, 1.0, .97), pods=(.95, .8, .78), watch=(.66, .76, 1.0), shield=(.98, .8, .93), comms=(1.0, .93, .7), bridge=(.62, .76, 1.0))
def side(x0, z0, x1, z1, nx, nz):
    """One side of a wall from its left end to its right end, seen from the front (nx, nz)."""
    L = math.dist((x0, z0), (x1, z1)); dx, dz = (x1 - x0) / L, (z1 - z0) / L
    cuts = [0]; first = x0 if abs(dx) > .5 else z0; s = dx if abs(dx) > .5 else dz
    c = [abs(k - first) for k in range(40) if .2 < (k - first) * s < L - .2]; cuts = [0] + sorted(c) + [L]
    for i, (a, b) in enumerate(zip(cuts, cuts[1:])):
        px, pz = x0 + dx * (a + b) / 2 + nx * .35, z0 + dz * (a + b) / 2 + nz * .35; r = room(px, pz)
        if r is None: continue
        P = lambda t, y, o=0.0: (x0 + dx * t + nx * o, y, z0 + dz * t + nz * o)
        n = KIND[r][(int(px) + int(pz)) % len(KIND[r])]; f = min(1, b - a); t = PAINT[r]
        quad('solid', [P(a, .16), P(b, .16), P(b, HT - .16), P(a, HT - .16)], n, (0, 0, f, 1), t)
        quad('solid', [P(a, 0, .03), P(b, 0, .03), P(b, .13, .03), P(a, .13, .03)], 'skirt', (0, 0, f, .3), (.9, .95, 1.1)); quad('solid', [P(a, .13, .03), P(b, .13, .03), P(b, .16), P(a, .16)], 'dark')
        quad('solid', [P(a, HT - .16), P(b, HT - .16), P(b, HT, .02), P(a, HT, .02)], 'dark', (0, 0, f, .2), (1.6, 1.7, 2.0))
        e = 'glow'; glow([P(a, HT - .125, .024), P(b, HT - .125, .024), P(b, HT - .09, .026), P(a, HT - .09, .026)], 'plain', ACCENT[r], 1.0)
for w in PLAN['walls']:
    x0, z0, x1, z1 = w['x0'], w['z0'], w['x1'], w['z1']
    for a in ((x0, z1, x1, z1, 0, 1), (x1, z0, x0, z0, 0, -1), (x1, z1, x1, z0, 1, 0), (x0, z0, x0, z1, -1, 0)):
        mx, mz = (a[0] + a[2]) / 2 - a[4] * .01, (a[1] + a[3]) / 2 - a[5] * .01  # an end that stands inside another wall is not seen
        if math.dist(a[:2], a[2:4]) > .3 or not any(o is not w and o['x0'] <= mx <= o['x1'] and o['z0'] <= mz <= o['z1'] for o in PLAN['walls']): side(*a)
xs = sorted({v for w in PLAN['walls'] for v in (w['x0'], w['x1'])}); zs = sorted({v for w in PLAN['walls'] for v in (w['z0'], w['z1'])})
for a, b in zip(zs, zs[1:]):  # the rim on top, without overlaps
    start = None
    for i, x in enumerate(xs):
        inside = i + 1 < len(xs) and any(w['x0'] <= x and xs[i + 1] <= w['x1'] and w['z0'] <= a and b <= w['z1'] for w in PLAN['walls'])
        if inside and start is None: start = x
        if not inside and start is not None: quad('solid', [(start, HT, b), (x, HT, b), (x, HT, a), (start, HT, a)], 'dark', (.1, .1, .9, .9), (1.9, 2.05, 2.5)); start = None

# ------------------------------------------------------------------ door frames in the colour of the room behind
for d in PLAN['doors']:
    F = PLAN['frame']; c = ACCENT[d['room']]
    for e, s in ((d['from'], 1), (d['to'], -1)):
        a, b = sorted((e - s * .02, e + s * F)); o = T + .05
        lo, hi = ((a, 0, d['at'] - o), (b, HT + .12, d['at'] + o)) if d['across'] else ((d['at'] - o, 0, a), (d['at'] + o, HT + .12, b)); box('solid', lo, hi, 'steel', (.62, .68, .8), .03)
        m = (a + b) / 2
        for q in (-1, 1):
            if d['across']: p = [(m - .025 * q, .2, d['at'] + q * (o + .004)), (m + .025 * q, .2, d['at'] + q * (o + .004)), (m + .025 * q, HT - .1, d['at'] + q * (o + .004)), (m - .025 * q, HT - .1, d['at'] + q * (o + .004))]
            else: p = [(d['at'] + q * (o + .004), .2, m + .025 * q), (d['at'] + q * (o + .004), .2, m - .025 * q), (d['at'] + q * (o + .004), HT - .1, m - .025 * q), (d['at'] + q * (o + .004), HT - .1, m + .025 * q)]
            glow(p, 'plain', c)
        t = [(a + .03, HT + .124, d['at'] + o - .05), (b - .03, HT + .124, d['at'] + o - .05), (b - .03, HT + .124, d['at'] - o + .05), (a + .03, HT + .124, d['at'] - o + .05)] if d['across'] else [(d['at'] - o + .05, HT + .124, b - .03), (d['at'] + o - .05, HT + .124, b - .03), (d['at'] + o - .05, HT + .124, a + .03), (d['at'] - o + .05, HT + .124, a + .03)]
        glow(t, 'plain', c, .9)
    if d['across']: quad('solid', [(d['from'], .006, d['at'] + .16), (d['to'], .006, d['at'] + .16), (d['to'], .006, d['at'] - .16), (d['from'], .006, d['at'] - .16)], 'steel', (0, 0, 1, .3), (.7, .75, .85))
    else: quad('solid', [(d['at'] - .16, .006, d['to']), (d['at'] + .16, .006, d['to']), (d['at'] + .16, .006, d['from']), (d['at'] - .16, .006, d['from'])], 'steel', (0, 0, .3, 1), (.7, .75, .85))
for v in PLAN['vents']: x, z = v['x'], v['z']; box('solid', (x - .46, 0, z - .46), (x + .46, .045, z + .46), 'steel', (.7, .74, .82), .02, faces=dict(top=('grate', (0, 0, 1, 1), (.75, .8, .95))))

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

# ---- mess: counter, shelf, the round table with the alarm
b = B['counter'][0]; box('solid', *lohi(b, .08, .82), 'white', (.95, .9, .84), .03); box('solid', (b['x0'] - .03, .82, b['z0']), (b['x1'] + .03, .9, b['z1'] + .06), 'dark', (2.2, 2.0, 1.9), .025); box('solid', *lohi(b, 0, .08, .05), 'dark')
for i in range(3): x = b['x0'] + .1 + i * .97; quad('solid', [(x, .16, b['z1'] + .003), (x + .87, .16, b['z1'] + .003), (x + .87, .76, b['z1'] + .003), (x, .76, b['z1'] + .003)], 'wall', (.02, .24, .98, .96), (1.0, .72, .46))
box('solid', (15.1, .9, .2), (15.55, 1.42, .6), 'steel', (.8, .82, .88), .05); screen(15.32, 1.14, .605, .26, .18, 'bars', frame=False); glow([(15.18, .95, .606), (15.46, .95, .606), (15.46, 1.08, .606), (15.18, 1.08, .606)], 'warm')
for i, c in enumerate(((.9, .3, .2), (.95, .75, .3), (.35, .7, .85), (.9, .9, .92))): lathe('solid', [(.045, 0), (.05, .02), (.058, .14), (.05, .14), (.045, .1), (0, .1)], (17.05 + i * .17, .9, .42), 'white', c, 12)
screen(16.4, 1.0, .3, .62, .36, 'switches', 0, .25)
b = B['shelf'][0]; box('solid', *lohi(b, 0, 1.3), 'dark', (2.0, 1.9, 1.9), .03)
for r in range(3):
    for i in range(6): h = R.uniform(.16, .3); x = b['x0'] + .09 + i * .28; box('solid', (x, .1 + r * .4, b['z1'] - .1), (x + .22, .1 + r * .4 + h, b['z1'] + .03), 'white', R.choice([(.95, .5, .25), (.9, .85, .75), (.4, .65, .8), (.85, .3, .3), (.5, .75, .5)]), .02)
x, z, r = PLAN['rounds'][0]['x'], PLAN['rounds'][0]['z'], PLAN['rounds'][0]['r']
lathe('solid', [(.62, 0), (.6, .06), (.34, .12), (.26, .34), (.3, .6), (.7, .68), (r - .06, .7), (r, .73), (r, .79), (r - .04, .81)], (x, 0, z), 'white', (.95, .93, .92), 40, tints={0: (.2, .2, .24), 1: (.2, .2, .24)}); disc('solid', (x, .81, z), r - .04, 'dark', (2.4, 2.3, 2.4), 40)
disc('glow', (x, .8145, z), r - .12, 'plain', ACCENT['mess'], 48, r - .17); disc('glow', (x, .8145, z), .5, 'plain', (.2, .85, 1), 40, .47); disc('solid', (x, .816, z), .32, 'hazard', (1, 1, 1), 24); lathe('solid', [(.24, 0), (.24, .05), (.2, .08), (.17, .08)], (x, .815, z), 'steel', (.8, .82, .9), 24)
lathe('glow', [(.165, .07), (.165, .12), (.14, .16), (.08, .185), (0, .19)], (x, .815, z), 'plain', (1, .08, .06), 20)
glow([(18.1, .42, T + .012), (20.3, .42, T + .012), (20.3, 1.22, T + .012), (18.1, 1.22, T + .012)], 'stars', (1.5, 1.5, 1.5)); box('solid', (18.0, .34, T), (20.4, .42, T + .06), 'steel', (.8, .85, .95), .01); box('solid', (18.0, 1.22, T), (20.4, 1.29, T + .06), 'steel', (.8, .85, .95), .01)
for a in (18.0, 19.17, 20.32): box('solid', (a, .42, T), (a + .08, 1.22, T + .06), 'steel', (.8, .85, .95), .01)
pot(14.5, 6.4, 1.1, 0); pot(23.55, 6.4, 1.1, 1); pot(23.5, 2.3, .9, 3)

# ---- garden: beds of plants under coloured lamps
b = B['planter'][0]; box('solid', *lohi(b, 0, .5), 'white', (.9, .95, .92), .04); box('solid', (b['x0'] + .07, .4, b['z0'] + .07), (b['x1'] - .07, .515, b['z1'] - .07), 'dark', (.9, .6, .4), .01)
glow([(b['x0'] + .1, .1, b['z1'] + .004), (b['x1'] - .1, .1, b['z1'] + .004), (b['x1'] - .1, .14, b['z1'] + .004), (b['x0'] + .1, .14, b['z1'] + .004)], 'plain', ACCENT['garden'])
for i in range(8): plant(b['x0'] + .32 + i * .48, .5, 4.6 + (i % 2 - .5) * .24, R.uniform(.55, .8), [0, 1, 0, 2, 1, 0, 3, 1][i], 10)
box('solid', (7.0, .5, 4.86), (7.8, .74, 5.0), 'dark', (1.6, 1.8, 1.7), .02); screen(7.4, .54, 5.006, .6, .18, 'cells', frame=False)
b = B['shelf'][1]
for y in (.05, .5, .95): box('solid', (b['x0'], y, b['z0']), (b['x1'], y + .06, b['z1']), 'steel', (.75, .85, .8), .015); glow([(b['x0'] + .05, y + .02, b['z1'] + .004), (b['x1'] - .05, y + .02, b['z1'] + .004), (b['x1'] - .05, y + .045, b['z1'] + .004), (b['x0'] + .05, y + .045, b['z1'] + .004)], 'plain', (1, .35, .8))
for i in range(17): plant(b['x0'] + .22 + i * .335, (.56 if i % 2 else 1.01), b['z0'] + .3, R.uniform(.3, .42), R.choice([0, 1, 0, 2, 3]), 7)
for x in (4.0, 6.0, 8.0): lathe('solid', [(.0, .0), (.14, .0), (.15, .02), (.15, .3), (.0, .32)], (x + .9, .11, 2.4), 'white', (.5, .8, .6), 14)
pot(4.5, 6.5, 1.2, 1); pot(10.5, 3.4, 1.2, 0)

# ---- reactor: base and top of the core, pipes, the two valves
x, z, r = PLAN['rounds'][1]['x'], PLAN['rounds'][1]['z'], PLAN['rounds'][1]['r']
lathe('solid', [(r, 0), (r, .1), (r - .08, .14), (r - .1, .34), (r - .2, .42), (.8, .44), (.78, .5), (.7, .5)], (x, 0, z), 'steel', (.72, .8, .92), 32); lathe('solid', [(.7, 0), (.84, .03), (.86, .16), (.7, .24), (.4, .28), (.3, .42), (0, .44)], (x, 1.75, z), 'steel', (.72, .8, .92), 32)
for i in range(6):
    a = i / 6 * math.tau + .26; sx, sz = math.sin(a), math.cos(a); tube('solid', bend((x + sx * .95, .3, z + sz * .95), (x + sx * .98, 1.0, z + sz * .98), (x + sx * .8, 1.86, z + sz * .8), r=.3), .055, 'steel', (.95, .55, .25) if i % 2 else (.8, .85, .95))
    lathe('glow', [(.05, 0), (.05, .06), (0, .06)], (x + sx * 1.08, .37, z + sz * 1.08), 'plain', (.2, .9, 1), 8)
disc('glow', (x, .505, z), .69, 'plain', (.35, .95, 1), 32); disc('glow', (x, .145, z), r - .02, 'plain', (.1, .7, 1), 48, r - .06)
box('solid', (5.05, .42, 11.7), (5.3, 1.0, 12.3), 'dark', (1.8, 2.0, 2.3), .03); screen(5.31, .56, 12, .46, .34, 'power', math.pi / 2, frame=False)
for vz in (9.4, 14.8):
    s = 1 if vz < 12 else -1
    tube('solid', bend((1.3, 0, vz - 1.0), (1.3, .8, vz - 1.0), (1.3, .8, vz + 1.0), (1.3, 0, vz + 1.0), r=.2), .085, 'steel', (.9, .5, .25)); tube('solid', bend((1.3, .06, vz + s * 1.0), (1.3, .06, vz + s * 1.4), (2.95, .06, 12 - s * .5), r=.2), .07, 'steel', (.9, .5, .25))
    lathe('solid', [(.12, -.12), (.13, -.1), (.13, .1), (.12, .12)], (1.3, .8, vz), 'steel', (.5, .55, .65), 12)
    ring = [(1.52, .8 + math.sin(i / 16 * math.tau) * .24, vz + math.cos(i / 16 * math.tau) * .24) for i in range(17)]; tube('solid', ring, .03, 'white', (.95, .12, .08), 6)
    for i in range(3): a = i / 3 * math.pi; tube('solid', [(1.52, .8 + math.sin(a) * .24, vz + math.cos(a) * .24), (1.52, .8 - math.sin(a) * .24, vz - math.cos(a) * .24)], .018, 'white', (.95, .12, .08), 5)
    tube('solid', [(1.3, .8, vz), (1.54, .8, vz)], .04, 'steel'); disc('glow', (1.95, .01, vz), .46, 'plain', (1, .35, .15), 32, .42)
for zz in (10.6, 13.4): tube('solid', bend((6.75, 0, zz), (6.75, 1.2, zz), (6.75, 1.2, zz + .5), (6.75, 0, zz + .5), r=.16), .05, 'steel', (.75, .82, .95))
box('solid', (2.0, .0, 7.13), (2.8, 1.2, 7.4), 'dark', (1.8, 1.9, 2.1), .04); screen(2.4, .66, 7.41, .5, .4, 'bars', frame=False); lathe('solid', [(.12, 0), (.12, .9), (.08, .96), (0, .97)], (3.1, 0, 7.36), 'white', (.95, .6, .2), 14)

# ---- lab
b = B['bench'][0]; box('solid', *lohi(b, .1, .8), 'white', (.88, .85, .98), .04); box('solid', (b['x0'] - .05, .8, b['z0'] - .05), (b['x1'] + .05, .87, b['z1'] + .05), 'white', (1, 1, 1), .025); box('solid', *lohi(b, 0, .1, .06), 'dark')
glow([(b['x0'] + .1, .14, b['z1'] + .004), (b['x1'] - .1, .14, b['z1'] + .004), (b['x1'] - .1, .18, b['z1'] + .004), (b['x0'] + .1, .18, b['z1'] + .004)], 'plain', ACCENT['lab'])
for i, c in enumerate(((.2, 1, .5), (1, .3, .6), (.3, .6, 1), (1, .8, .2), (.7, .3, 1))): px = 5.95 + i * .22; lathe('glow', [(.05, 0), (.085, .03), (.085, .08), (.035, .16)], (px, .872, 19.55), 'plain', c, 12); lathe('solid', [(.036, .16), (.034, .23), (.042, .24), (.03, .24)], (px, .872, 19.55), 'white', (.85, .9, 1), 10)
box('solid', (8.3, .87, 19.5), (8.7, .92, 19.85), 'dark', (1.7, 1.7, 2), .015); tube('solid', bend((8.5, .9, 19.78), (8.5, 1.22, 19.78), (8.5, 1.22, 19.6), r=.1), .035, 'white', (.9, .9, .95)); tube('solid', [(8.5, 1.3, 19.52), (8.5, 1.02, 19.66)], .045, 'dark', (2, 2, 2.4))
box('solid', (7.0, .87, 19.35), (7.8, .94, 19.6), 'dark', (1.8, 1.7, 2.2), .015); glow([(7.05, .944, 19.57), (7.75, .944, 19.57), (7.75, .944, 19.38), (7.05, .944, 19.38)], 'cells')
b = B['cabinet'][0]; box('solid', *lohi(b, 0, .72), 'white', (.84, .8, .95), .035, faces=dict(back=('wall', None, (.84, .8, .95))))
for i in range(6): box('solid', (b['x0'] + .2 + i * .72, .72, b['z0'] + .12), (b['x0'] + .66 + i * .72, .72 + R.uniform(.12, .32), b['z1'] - .1), 'white', R.choice([(.7, .75, .95), (.9, .7, .95), (.95, .95, 1)]), .03)
screen(5.2, .5, 17.14, .62, .5, 'body'); screen(6.9, .5, 17.14, .9, .5, 'graph'); lathe('solid', [(.3, 0), (.32, .04), (.32, .16), (.28, .2)], (10.45, 0, 21.4), 'steel', (.8, .8, .95), 20); lathe('glow', [(.26, .2), (.26, 1.1), (.2, 1.18)], (10.45, 0, 21.4), 'cells', (.8, .8, .8), 20); lathe('solid', [(.28, 1.14), (.3, 1.2), (.28, 1.3), (0, 1.34)], (10.45, 0, 21.4), 'steel', (.8, .8, .95), 20)

# ---- cargo
C = [((.98, .56, .2), 1), ((.36, .62, .82), 1), ((.92, .84, .62), 1)]
for b, (c, h) in zip(B['crate'], C):
    n = ('crate', (0, 0, 1, 1), c); m = dict(front=n, left=n, right=n, top=n, back=n); box('solid', *lohi(b, .02, 1.2), 'crate', c, .04, faces=m)
    glow([(b['x0'] + .12, .12, b['z1'] + .005), (b['x0'] + .34, .12, b['z1'] + .005), (b['x0'] + .34, .17, b['z1'] + .005), (b['x0'] + .12, .17, b['z1'] + .005)], 'plain', (.2, 1, .5))
n = ('crate', (0, 0, 1, 1), (.8, .3, .24)); box('solid', (17.75, 1.2, 19.15), (18.6, 1.95, 20.0), 'crate', (.8, .3, .24), .035, faces=dict(front=n, left=n, right=n, top=n, back=n))
n = ('crate', (0, 0, 1, 1), (.86, .88, .92)); box('solid', (14.7, 1.2, 21.7), (15.4, 1.8, 22.4), 'crate', (.9, .9, .9), .035, faces=dict(front=n, left=n, right=n, top=n, back=n))
b = B['tank'][0]
for z in (18.92, 19.88): lathe('solid', [(.44, 0), (.46, .05), (.46, 1.15), (.4, 1.3), (.2, 1.36), (.1, 1.36), (.1, 1.46), (0, 1.46)], (23.4, 0, z), 'steel', (.98, .62, .25), 24)
box('solid', (22.9, .3, 19.15), (23.1, .95, 19.65), 'dark', (1.8, 1.8, 2), .03); screen(22.895, .44, 19.4, .38, .4, 'power', -math.pi / 2, frame=False); tube('solid', bend((23.3, 1.42, 18.92), (23.3, 1.62, 18.92), (23.3, 1.62, 19.88), (23.3, 1.42, 19.88), r=.12), .04, 'steel')
box('solid', (18.6, .35, 17.12), (19.4, 1.15, 17.24), 'dark', (1.8, 1.8, 2), .03); screen(19.0, .47, 17.245, .56, .52, 'switches', frame=False)
box('solid', (14.12, .35, 19.0), (14.24, 1.15, 19.8), 'dark', (1.8, 1.8, 2), .03); screen(14.245, .47, 19.4, .56, .52, 'switches', math.pi / 2, frame=False); disc('glow', (14.9, .01, 19.4), .44, 'plain', (1, .85, .25), 32, .4)
tube('solid', bend((14.2, 1.3, 17.6), (14.2, 1.3, 20.6), (14.2, .3, 20.6), (14.2, .3, 22.9), r=.2), .06, 'steel', (.95, .6, .25))

# ---- med
for b in B['bed']:
    box('solid', *lohi(b, .1, .42, .04), 'white', (.86, .95, .95), .05); box('solid', *lohi(b, .42, .6), 'white', (.98, 1, 1), .07); box('solid', (b['x0'] + .02, .5, b['z0'] + .8), (b['x1'] - .02, .625, b['z1'] - .02), 'soft', (.35, .85, .8), .06); box('solid', (b['x0'] + .16, .58, b['z0'] + .12), (b['x1'] - .16, .7, b['z0'] + .5), 'white', (1, 1, 1), .06)
    box('solid', (b['x0'], 0, b['z0'] - .12), (b['x1'], 1.05, b['z0']), 'white', (.8, .95, .95), .04); screen((b['x0'] + b['x1']) / 2, .72, b['z0'] + .006, .5, .26, 'body', frame=False)
lathe('solid', [(.78, 0), (.76, .05), (.7, .07), (.0, .07)], (12, 0, 13.2), 'steel', (.8, .92, .95), 32); disc('glow', (12, .073, 13.2), .62, 'plain', (.3, 1, .85), 40, .56); disc('glow', (12, .073, 13.2), .2, 'plain', (.3, 1, .85), 24, .16)
screen(9.75, .5, 9.14, .62, .52, 'graph'); screen(14.2, .5, 9.14, .62, .52, 'bars'); box('solid', (14.35, 0, 14.4), (14.85, .8, 14.86), 'white', (.85, .97, .97), .04); pot(9.4, 14.55, .9, 1)

# ---- pods: three capsules ready to leave
for i, p in enumerate(PLAN['pods']):
    o = (p['x'], 0, p['z']); q = p['r']
    lathe('solid', [(q, 0), (q, .12), (q - .06, .18), (q - .1, .18)], o, 'steel', (.8, .8, .86), 28); lathe('solid', [(q - .1, .18), (q - .06, .5), (q - .08, 1.2), (q - .2, 1.62), (q - .42, 1.82), (0, 1.88)], o, 'white', (.95, .93, .93), 28, math.pi * .38, math.pi * 1.62, )
    lathe('glow', [(q - .16, .24), (q - .16, 1.2), (q - .28, 1.56), (q - .46, 1.72)], o, 'plain', (.95, .36, .26), 14, -math.pi * .34, math.pi * .34, tints={0: (.35, .06, .05), 3: (.3, .05, .05)}); disc('glow', (p['x'], .184, p['z']), q - .02, 'plain', (1, .3, .2), 32, q - .06)
    for s in (-1, 1): a = s * math.pi * .36; tube('solid', [(o[0] + math.sin(a) * (q - .06), .18, o[2] + math.cos(a) * (q - .06)), (o[0] + math.sin(a) * (q - .05), .9, o[2] + math.cos(a) * (q - .05)), (o[0] + math.sin(a) * (q - .1), 1.3, o[2] + math.cos(a) * (q - .1)), (o[0] + math.sin(a) * (q - .3), 1.7, o[2] + math.cos(a) * (q - .3))], .04, 'white', (.98, .5, .2), 6)
box('solid', (21.74, .35, 12.2), (21.88, 1.15, 13.0), 'dark', (1.8, 1.8, 2), .03); screen(21.735, .47, 12.6, .56, .52, 'lock', -math.pi / 2, frame=False)

# ---- watch
b = B['console'][0]; box('solid', *lohi(b, 0, .72), 'dark', (1.7, 1.8, 2.3), .04); box('solid', (b['x0'], .72, b['z0'] + .3), (b['x1'], .8, b['z1'] + .04), 'keys', (.8, .85, 1), .02, faces=dict(top=('keys', (0, 0, 1, .55), (.9, .95, 1.1))))
for i, n in enumerate(('radar', 'map', 'graph')): screen(b['x0'] + .5 + i * 1.0, .84, b['z0'] + .2, .86, .54, n, 0, .12)
box('solid', (27.2, 0, 13.7), (27.85, .74, 14.7), 'dark', (1.7, 1.8, 2.3), .04); glow([(27.25, .745, 14.65), (27.8, .745, 14.65), (27.8, .745, 13.75), (27.25, .745, 13.75)], 'map')

# ---- shield generator
x, z, r = PLAN['rounds'][2]['x'], PLAN['rounds'][2]['z'], PLAN['rounds'][2]['r']
lathe('solid', [(r, 0), (r, .1), (r - .1, .16), (.4, .2), (.3, .42), (.42, .5), (.44, .56), (.3, .58)], (x, 0, z), 'steel', (.9, .78, .9), 30)
for i in range(3): a = i / 3 * math.tau + .5; tube('solid', bend((x + math.sin(a) * .7, .14, z + math.cos(a) * .7), (x + math.sin(a) * .82, .9, z + math.cos(a) * .82), (x + math.sin(a) * .4, 1.55, z + math.cos(a) * .4), r=.4), .07, 'white', (.95, .85, .95))
box('solid', (28.7, .3, 4.95), (29.3, .85, 5.16), 'dark', (1.9, 1.7, 2), .03); screen(29, .38, 5.166, .44, .36, 'wave', frame=False)
box('solid', (30.1, 0, 2.13), (31.1, .7, 2.5), 'dark', (1.9, 1.7, 2), .03); screen(30.6, .74, 2.3, .9, .56, 'target'); glow([(26.6, .4, 2 + T + .012), (28.2, .4, 2 + T + .012), (28.2, 1.2, 2 + T + .012), (26.6, 1.2, 2 + T + .012)], 'stars', (1.5, 1.5, 1.5)); box('solid', (26.5, .32, 2 + T), (28.3, .4, 2 + T + .06), 'steel', (.9, .85, .95), .01)
pot(31.5, 6.4, 1.0, 2)

# ---- comms
b = B['console'][1]; box('solid', *lohi(b, 0, .72), 'dark', (2.0, 1.9, 1.6), .04)
for i, n in enumerate(('wave', 'code', 'switches')): screen(b['x0'] + .22, .78, b['z0'] + .5 + i * .95, .8, .5, n, math.pi / 2, .12)
x, z, r = PLAN['rounds'][3]['x'], PLAN['rounds'][3]['z'], PLAN['rounds'][3]['r']
lathe('solid', [(r, 0), (r, .12), (r - .08, .7), (r - .02, .78), (r - .02, .84), (r - .12, .86), (0, .86)], (x, 0, z), 'white', (.98, .94, .8), 30); disc('glow', (x, .866, z), .52, 'plain', (1, .85, .25), 40, .48); screen(29.6, .4, z + r - .03, .5, .28, 'code', frame=False)
pot(31.4, 21.4, 1.1, 3)

# ---- bridge
b = B['pilot'][0]; box('solid', *lohi(b, 0, .7), 'dark', (1.5, 1.8, 2.4), .05); box('solid', (b['x0'] - .03, .7, b['z0']), (b['x0'] + .4, .78, b['z1']), 'keys', (.8, .9, 1.2), .02)
for i in range(5): quad('solid', [(b['x0'] - .02, .784, b['z0'] + .05 + i * 1.02), (b['x0'] - .02, .784, b['z0'] + 1.0 + i * 1.02), (b['x0'] + .38, .784, b['z0'] + 1.0 + i * 1.02), (b['x0'] + .38, .784, b['z0'] + .05 + i * 1.02)], 'keys', (0, 0, 1, .55), (.8, .9, 1.2))
for i, n in enumerate(('graph', 'code', 'route', 'target', 'cells')): screen(b['x0'] + .55, .8, b['z0'] + .55 + i * 1.02, .9, .54, n, -math.pi / 2, .15)
x, z, r = PLAN['rounds'][4]['x'], PLAN['rounds'][4]['z'], PLAN['rounds'][4]['r']
lathe('solid', [(r, 0), (r, .04), (.1, .1), (.08, .4), (.2, .44)], (x, 0, z), 'steel', (.7, .8, 1), 20); box('solid', (x - .32, .42, z - .34), (x + .34, .6, z + .34), 'white', (.16, .3, .62), .08); box('solid', (x - .42, .5, z - .34), (x - .2, 1.32, z + .34), 'white', (.16, .3, .62), .09); box('solid', (x - .4, 1.22, z - .2), (x - .22, 1.5, z + .2), 'white', (.9, .93, 1), .07)
for s in (-1, 1): box('solid', (x - .22, .56, z + s * .34 - .05), (x + .26, .7, z + s * .34 + .05), 'white', (.6, .75, 1), .03)
for zz in (8.2, 10.3, 12.4, 14.5): glow([(36 - T - .012, .4, zz + 1.6), (36 - T - .012, .4, zz), (36 - T - .012, 1.25, zz), (36 - T - .012, 1.25, zz + 1.6)], 'stars', (1.6, 1.6, 1.7))
box('solid', (33.8, .35, 7.12), (34.6, 1.15, 7.24), 'dark', (1.7, 1.9, 2.3), .03); screen(34.2, .47, 7.245, .56, .52, 'switches', frame=False)

# ------------------------------------------------------------------ the hull between and around the rooms, engines, antennas
SHAPE = [(37.9, 12), (37.2, 6.6), (33.4, .9), (25.2, -1.1), (12.8, -1.1), (3.2, .9), (.1, 5.6), (-.9, 8), (-.9, 16), (.1, 18.4), (3.2, 23.0), (12.8, 24.2), (25.2, 24.2), (33.4, 23.0), (37.2, 17.4)]
def clip(poly):
    for a, b in zip(SHAPE, SHAPE[1:] + SHAPE[:1]):
        s = lambda p: (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]); out = []
        for p, q in zip(poly, poly[1:] + poly[:1]):
            sp, sq = s(p) <= 0, s(q) <= 0
            if sp: out.append(p)
            if sp != sq: t = s(p) / (s(p) - s(q)); out.append((p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t))
        poly = out
        if not poly: return []
    return poly
for x in range(-1, 38):
    for z in range(-2, 25):
        if room(x + .5, z + .5): continue
        p = clip([(x, z), (x, z + 1), (x + 1, z + 1), (x + 1, z)])
        if len(p) < 3: continue
        k = R.uniform(.86, 1.12); f = R.random() < .5; tone = (.95 * k, 1.0 * k, 1.16 * k) if R.random() > .06 else (1.5, .8, .4)
        add('roof', [(a, HT - .012, b) for a, b in p], [tuple(range(len(p)))], [at('roof', (a - x) if f else 1 - (a - x), 1 - (b - z)) for a, b in p], tone)
for (ax, az), (bx, bz) in zip(SHAPE, SHAPE[1:] + SHAPE[:1]):
    n = max(1, round(math.dist((ax, az), (bx, bz))))
    for i in range(n):
        p, q = [(ax + (bx - ax) * t, az + (bz - az) * t) for t in (i / n, (i + 1) / n)]; c = (18, 11.5)
        w = lambda e, k: (c[0] + (e[0] - c[0]) * k, c[1] + (e[1] - c[1]) * k); a0, b0, a1, b1 = p, q, w(p, 1.02), w(q, 1.02)
        for y0, y1, e0, e1, t in ((HT - .3, HT - .012, 1.02, 1.0, 'dark'), (-.2, HT - .3, 1.02, 1.02, 'ribs'), (-1.3, -.2, .93, 1.02, 'skirt')):
            quad('roof', [(w(q, e0)[0], y0, w(q, e0)[1]), (w(p, e0)[0], y0, w(p, e0)[1]), (w(p, e1)[0], y1, w(p, e1)[1]), (w(q, e1)[0], y1, w(q, e1)[1])], t, (0, 0, 1, 1), (.55, .6, .74) if t != 'dark' else (1.5, 1.6, 2))
        if i % 2 == 0: glow([(w(q, 1.0205)[0], .55, w(q, 1.0205)[1]), (w(p, 1.0205)[0], .55, w(p, 1.0205)[1]), (w(p, 1.0205)[0], .75, w(p, 1.0205)[1]), (w(q, 1.0205)[0], .75, w(q, 1.0205)[1])], 'warm', (.9, .9, .9))
for x0, z0, w, d, h in ((11.4, 2.2, 2, 3.2, .5), (24.4, 2.6, 1.2, 2.8, .4), (33.2, 3.4, 1.8, 2, .5), (11.4, 18.4, 2, 3.4, .55), (24.4, 18.6, 1.2, 3, .4), (33, 18.6, 1.8, 2, .45), (1.4, 3.8, 1.8, 2, .5), (1.4, 18.4, 1.8, 1.8, .5)):
    box('roof', (x0, HT - .02, z0), (x0 + w, HT + h, z0 + d), 'roof', (.95, 1.0, 1.16), .12, faces=dict(top=('slots', None, (.5, .54, .68)))); glow([(x0 + .2, HT + h * .4, z0 + d + .004), (x0 + w - .2, HT + h * .4, z0 + d + .004), (x0 + w - .2, HT + h * .5, z0 + d + .004), (x0 + .2, HT + h * .5, z0 + d + .004)], 'plain', (1, .7, .35))
for z in (9, 12, 15):
    def nozzle(prof, name, tint, g): 
        v, uv, tt, f = [], [], [], []; n = 24; k = len(prof)
        for i in range(n + 1):
            a = i / n * math.tau
            for j, (r, l) in enumerate(prof): v.append((-.8 - l, .55 + math.sin(a) * r, z + math.cos(a) * r)); uv.append(at(name, abs(i / n * 8 % 2 - 1), j / max(1, k - 1))); tt.append(tint[j] if isinstance(tint, list) else tint)
        for i in range(n):
            for j in range(k - 1): f.append((i * k + j, i * k + j + 1, (i + 1) * k + j + 1, (i + 1) * k + j))
        add(g, v, [q[::-1] for q in f], uv, tt, True)
    nozzle([(.7, 0), (.95, .3), (1.0, .8), (1.15, 1.5), (1.02, 1.5), (.7, .7)], 'steel', (.6, .65, .8), 'roof'); nozzle([(.7, .7), (0, .62)], 'plain', (.4, .85, 1), 'glow')
tube('roof', [(24.9, HT, 1.2), (24.9, HT + 1.6, 1.2)], .035); lathe('glow', [(.05, 0), (.05, .08), (0, .1)], (24.9, HT + 1.6, 1.2), 'plain', (1, .1, .1), 8); lathe('roof', [(.1, 0), (.12, .3), (.7, .75), (.74, .78), (.6, .72), (0, .42)], (12.4, HT + .4, 20.0), 'white', (.8, .85, 1), 24)

# ------------------------------------------------------------------ to Blender
bpy.ops.wm.read_factory_settings(use_empty=True); scene = bpy.context.scene
def material(name, picture, glows):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = .7; b.inputs['Specular IOR Level'].default_value = .0
    t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(picture); u = nt.nodes.new('ShaderNodeUVMap'); u.uv_map = 'UVMap'; a = nt.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'tint'
    x = nt.nodes.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = 1; L = nt.links.new; L(u.outputs[0], t.inputs[0]); L(t.outputs[0], x.inputs[6]); L(a.outputs[0], x.inputs[7])
    if glows: b.inputs['Base Color'].default_value = (0, 0, 0, 1); L(x.outputs[2], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = glows
    else: L(x.outputs[2], b.inputs['Base Color'])
    return m
MAT = dict(solid=material('solid', f'{W}/tiles.png', 0), glow=material('glow', f'{REPO}/assets/games/starship/screens.jpg', 5.0))
objs = {}
for g, parts in groups.items():
    v = np.concatenate([p[0] for p in parts]); uv = np.concatenate([p[2] for p in parts]); tint = np.concatenate([p[3] for p in parts]); f, sm, o = [], [], 0
    for p in parts: f += [tuple(int(i) + o for i in q) for q in p[1]]; sm += [p[4]] * len(p[1]); o += len(p[0])
    me = bpy.data.meshes.new(g); me.from_pydata(v.tolist(), [], f); me.materials.append(MAT['glow' if g == 'glow' else 'solid']); idx = np.empty(len(me.loops), int); me.loops.foreach_get('vertex_index', idx)
    me.uv_layers.new(name='UVMap').data.foreach_set('uv', uv[idx].ravel()); c = me.color_attributes.new('tint', 'FLOAT_COLOR', 'CORNER'); c.data.foreach_set('color', np.concatenate([tint[idx], np.ones((len(idx), 1))], 1).ravel()); me.polygons.foreach_set('use_smooth', sm)
    ob = bpy.data.objects.new(g, me); scene.collection.objects.link(ob); objs[g] = ob; print(g, sum(len(q) - 2 for q in f), 'triangles')
    bpy.context.view_layer.objects.active = ob; ob.select_set(True); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=.0004); bpy.ops.object.mode_set(mode='OBJECT'); ob.select_set(False)
if 'plants' in objs: objs['plants'].data.materials[0] = MAT['solid']

# ------------------------------------------------------------------ light
wd = bpy.data.worlds.new('w'); scene.world = wd; wd.use_nodes = True; bg = wd.node_tree.nodes['Background']; bg.inputs[0].default_value = (.35, .5, 1, 1); bg.inputs[1].default_value = .12
def lamp(kind, energy, color, to, **k):
    d = bpy.data.lights.new('l', kind); d.energy = energy; d.color = color
    for a, b in k.items(): setattr(d, a, b)
    o = bpy.data.objects.new('l', d); o.location = (to[0], -to[2], to[1]); scene.collection.objects.link(o); return o
WHITE = dict(hall=(.75, .87, 1), garden=(.85, 1, .8), reactor=(.5, .85, 1), lab=(.88, .8, 1), mess=(1, .82, .6), cargo=(1, .8, .58), med=(.85, 1, .98), pods=(1, .72, .66), watch=(.5, .66, 1), shield=(1, .76, .95), comms=(1, .92, .66), bridge=(.52, .74, 1))
POWER = dict(hall=9, garden=15, reactor=10, lab=17, mess=16, cargo=11, med=18, pods=10, watch=9, shield=13, comms=13, bridge=10)
for r in PLAN['rooms']:
    w, d = r['x1'] - r['x0'], r['z1'] - r['z0']; nx, nz = max(1, round(w / 4)), max(1, round(d / 4))
    for i in range(nx):
        for j in range(nz): lamp('AREA', POWER[r['id']] * w * d / nx / nz * .42, WHITE[r['id']], (r['x0'] + (i + .5) * w / nx, 3.1, r['z0'] + (j + .5) * d / nz), shape='DISK', size=.55, spread=math.radians(112))
lamp('POINT', 90, (.2, .75, 1), (4, 1.1, 12), shadow_soft_size=.5); lamp('POINT', 40, (1, .3, .8), (29, 1.0, 4.3), shadow_soft_size=.35); lamp('POINT', 20, (1, .3, .2), (19.5, 1.2, 11.2), shadow_soft_size=.4); lamp('POINT', 14, (.3, 1, .85), (12, .4, 13.2), shadow_soft_size=.4)
lamp('SUN', .5, (.65, .78, 1), (0, 10, 0), angle=.2).rotation_euler = (math.radians(35), math.radians(-20), 0)
scene.render.engine = 'CYCLES'; scene.cycles.device = 'CPU'; scene.cycles.use_denoising = True; scene.cycles.max_bounces = 4; scene.cycles.diffuse_bounces = 3; scene.cycles.sample_clamp_indirect = 4

if MODE == 'preview':
    scene.view_settings.view_transform = 'AgX'; c = bpy.data.cameras.new('c'); c.lens_unit = 'FOV'; c.angle = math.radians(50); co = bpy.data.objects.new('c', c); scene.collection.objects.link(co); scene.camera = co
    v = [float(a) for a in sys.argv[4:10]] or [18, 27, 32, 18, 0, 12.5]; e, a = np.array(v[:3]), np.array(v[3:]); from mathutils import Vector
    co.location = (e[0], -e[2], e[1]); co.rotation_euler = Vector((a[0] - e[0], -(a[2] - e[2]), a[1] - e[1])).to_track_quat('-Z', 'Y').to_euler()
    out = sys.argv[10] if len(sys.argv) > 10 else 'view'; scene.render.resolution_x, scene.render.resolution_y = 1100, 760; scene.cycles.samples = 20; scene.render.filepath = f'{W}/{out}.png'; bpy.ops.render.render(write_still=True); print('done', round(time.time() - t0)); sys.exit()

# ------------------------------------------------------------------ bake: floor and everything else share one picture of light
SIZE = int(sys.argv[4]) if len(sys.argv) > 4 else 2048
obs = [objs[g] for g in ('floor', 'solid', 'plants')]
for o in obs: o.data.uv_layers.new(name='light'); o.data.uv_layers['light'].active = True
bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in obs]; bpy.context.view_layer.objects.active = obs[0]
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=.0009, area_weight=0, correct_aspect=True, scale_to_bounds=False)
bpy.ops.object.mode_set(mode='OBJECT')
im = bpy.data.images.new('light', SIZE, SIZE, float_buffer=True)
nt = MAT['solid'].node_tree; t = nt.nodes.new('ShaderNodeTexImage'); t.image = im; u = nt.nodes.new('ShaderNodeUVMap'); u.uv_map = 'light'; nt.links.new(u.outputs[0], t.inputs[0]); nt.nodes.active = t
# the hull is large and simple: its light is kept in the colours of its corners
ro = objs['roof']; a = ro.data.color_attributes.new('baked', 'FLOAT_COLOR', 'CORNER'); ro.data.color_attributes.active_color = a; bpy.ops.object.select_all(action='DESELECT'); ro.select_set(True); bpy.context.view_layer.objects.active = ro
scene.cycles.samples = 256; bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, target='VERTEX_COLORS')
bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in obs]; bpy.context.view_layer.objects.active = obs[0]
scene.cycles.samples = 128; s = time.time(); bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=4, margin_type='EXTEND', use_clear=True)
px = np.empty(SIZE * SIZE * 4, np.float32); im.pixels.foreach_get(px); L = px.reshape(SIZE, SIZE, 4)[::-1, :, :3]; np.save(f'{W}/light.npy', L.astype(np.float16)); print('baked in', round(time.time() - s), 's; percentiles', np.percentile(L, (50, 90, 99, 99.9)).round(2))
for o in objs.values(): o.data.uv_layers['UVMap'].active_render = True
# plain numbers for `finish.py`: a point a corner, equal ones shared
out = {}
for g, o in objs.items():
    me = o.data; me.calc_loop_triangles(); n = len(me.loops); idx = np.empty(n, int); me.loops.foreach_get('vertex_index', idx); co = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)[idx]
    a = np.empty(n * 2); me.uv_layers['UVMap'].data.foreach_get('uv', a); b = np.zeros(n * 2)
    if g not in ('glow', 'roof'): me.uv_layers['light'].data.foreach_get('uv', b)
    c = np.empty(n * 4); me.color_attributes['tint'].data.foreach_get('color', c)
    if g == 'roof': k = np.empty(n * 4); me.color_attributes['baked'].data.foreach_get('color', k); print('hull light', np.percentile(k, (50, 99)).round(2)); c = c * k
    tri = np.empty(len(me.loop_triangles) * 3, int); me.loop_triangles.foreach_get('loops', tri)
    rows = np.concatenate([np.stack([co[:, 0], co[:, 2], -co[:, 1]], 1), a.reshape(-1, 2), b.reshape(-1, 2), c.reshape(-1, 4)[:, :3]], 1).round(5); u, inv = np.unique(rows, axis=0, return_inverse=True); out[f'{g}_v'] = u.astype(np.float32); out[f'{g}_f'] = inv.ravel()[tri]
np.savez(f'{W}/ship.npz', **out); print('done', round(time.time() - t0))
