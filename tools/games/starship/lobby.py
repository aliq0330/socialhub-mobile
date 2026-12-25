"""
Gemideki Hain: the departure hall, the room people wait in before a match (docs/GAME-LOBBY.md). Same surfaces, screens and light as the ship.
  python tools/games/starship/lobby.py <work folder with tiles.png> <repository> preview [x y z  tx ty tz  name] | bake [size]
  python tools/games/starship/finish.py <work folder> <repository> lobby
The plan comes from `starship/lobby/plan.ts`. The building kit (box, lathe, screen, plants, materials, baking) is that of `ship.py`: its marked parts run here.
"""
import pathlib, sys
SHIP = (pathlib.Path(__file__).parent / 'ship.py').read_text()
def part(a, b): i = SHIP.index(a); return SHIP[i:SHIP.index(b, i)] if b else SHIP[i:]
exec(part('import bpy', '# ------------------------------------------------------------------ floors'))
exec(part('def plant(', 'B = {}'))
L = json.loads(subprocess.run(['node', '--no-warnings', '-e', f"import('{REPO}/src/features/games/games/starship/lobby/plan.ts').then(s=>console.log(JSON.stringify(s)))"], capture_output=True, text=True, check=True).stdout)
XW, ZW, H = L['HALL']['w'], L['HALL']['h'], 3.3
ICE, WARM, RED, GREEN = (.45, .8, 1), (1, .66, .3), (1, .3, .2), (.3, 1, .55)

# ---- floor: dark plates, a light way from the airlock to the window, soft tiles around the table
tx, tz, tr = L['TABLE']['x'], L['TABLE']['z'], L['TABLE']['r']
for x in range(XW):
    for z in range(ZW):
        n, t = 'plate', (1.0, 1.08, 1.25)
        if math.dist((x + .5, z + .5), (tx, tz)) < 2.6: n, t = 'soft', (.62, .74, .95)
        elif z == 3: n, t = 'light', (.8, .92, 1.15)
        elif x >= 10 and z >= 6: n, t = 'grate', (1.3, 1.15, 1)
        elif z >= 7: n, t = 'light', (.5, .6, .82)
        k = R.uniform(.7, .78); quad('floor', [(x, 0, z + 1), (x + 1, 0, z + 1), (x + 1, 0, z), (x, 0, z)], n, (0, 0, 1, 1), tuple(c * k for c in t))
def hazard(x0, z0, x1, z1):
    n = max(1, round(max(x1 - x0, z1 - z0)))
    for i in range(n):
        a, b = i / n, (i + 1) / n
        if x1 - x0 > z1 - z0: quad('solid', [(x0 + (x1 - x0) * a, .008, z1), (x0 + (x1 - x0) * b, .008, z1), (x0 + (x1 - x0) * b, .008, z0), (x0 + (x1 - x0) * a, .008, z0)], 'hazard', (0, 0, 1, .22))
        else: quad('solid', [(x0, .008, z0 + (z1 - z0) * b), (x1, .008, z0 + (z1 - z0) * b), (x1, .008, z0 + (z1 - z0) * a), (x0, .008, z0 + (z1 - z0) * a)], 'hazard', (0, 0, .22, 1))
hazard(.95, 2.1, 1.17, 4.5); hazard(11.1, 1.5, 11.32, 4.5)
disc('glow', (tx, .009, tz), 2.02, 'plain', ICE, 64, 1.96); disc('glow', (tx, .009, tz), 1.3, 'plain', tuple(c * .6 for c in ICE), 56, 1.27)
for x in (1.35, 2.35, 3.35, 9.0, 10.0): glow([(x, .007, 3.53), (x + .6, .007, 3.53), (x + .6, .007, 3.47), (x, .007, 3.47)], 'plain', ICE, .8)
# the edge towards the viewer
for x in range(XW):
    quad('solid', [(x, -.34, ZW), (x + 1, -.34, ZW), (x + 1, 0, ZW), (x, 0, ZW)], 'skirt', (0, 0, 1, .4), (.9, .95, 1.1)); glow([(x, -.12, ZW + .004), (x + 1, -.12, ZW + .004), (x + 1, -.08, ZW + .004), (x, -.08, ZW + .004)], 'plain', ICE, .8)

# ---- walls
PAINT = (.8, .89, 1.02)
def panel(p, a, b, y0, y1, name, tint=PAINT, r=None, o=0.0): quad('solid', [p(a, y0, o), p(b, y0, o), p(b, y1, o), p(a, y1, o)], name, r or (0, 0, min(1, b - a), min(1, y1 - y0)), tint)
def column(p, a, w=.26, d=.16, c=ICE):
    """An upright beam with a line of light."""
    q = [p(a - w / 2, 0, 0), p(a + w / 2, 0, d)]; lo = (min(q[0][0], q[1][0]), 0, min(q[0][2], q[1][2])); hi = (max(q[0][0], q[1][0]), H + .06, max(q[0][2], q[1][2])); box('solid', lo, hi, 'steel', (.5, .57, .7), .035)
    glow([p(a - .022, .3, d + .004), p(a + .022, .3, d + .004), p(a + .022, H - .35, d + .004), p(a - .022, H - .35, d + .004)], 'plain', c)
def wall(p, n, rows, skip=lambda i: False):
    for i in range(n):
        panel(p, i, i + 1, 0, .16, 'skirt', (.9, .95, 1.1), (0, 0, 1, .3), .03); panel(p, i, i + 1, H - .22, H, 'dark', (1.6, 1.75, 2.1), (0, 0, 1, .2), .02)
        glow([p(i, H - .27, .026), p(i + 1, H - .27, .026), p(i + 1, H - .225, .026), p(i, H - .225, .026)], 'plain', ICE, .9)
        if skip(i): continue
        for y0, y1, k in rows: panel(p, i, i + 1, y0, y1, k[i % len(k)])
    a, b = p(0, H, 0), p(n, H, -.24); quad('solid', [p(0, H, 0), p(n, H, 0), p(n, H, -.24), p(0, H, -.24)], 'dark', (.1, .1, .9, .9), (1.9, 2.05, 2.5))
ROWS = [(.16, 1.1, ('wall', 'slots', 'wall', 'ribs')), (1.1, 2.1, ('ribs', 'wall', 'wall', 'slots')), (2.1, H - .22, ('white',))]
back = lambda t, y, o=0.0: (t, y, o); left = lambda t, y, o=0.0: (o, y, ZW - t); right = lambda t, y, o=0.0: (XW - o, y, t)
W0, W1, WL, WH = (L['WINDOW'][k] for k in ('from', 'to', 'low', 'high'))
cuts = sorted({0, W0, W1, XW, *range(XW + 1)})
for a, b in zip(cuts, cuts[1:]):  # the back wall leaves the window open: what is behind it is the sky of the app
    if b - a < .01: continue
    panel(back, a, b, 0, .16, 'skirt', (.9, .95, 1.1), (0, 0, 1, .3), .03); glow([back(a, H - .27, .026), back(b, H - .27, .026), back(b, H - .225, .026), back(a, H - .225, .026)], 'plain', ICE, .9)
    panel(back, a, b, H - .22, H, 'dark', (1.6, 1.75, 2.1), (0, 0, 1, .2), .02); quad('solid', [back(a, H, 0), back(b, H, 0), back(b, H, -.24), back(a, H, -.24)], 'dark', (.1, .1, .9, .9), (1.9, 2.05, 2.5))
    if W0 <= (a + b) / 2 <= W1: panel(back, a, b, .16, WL, 'slots', PAINT, (0, 0, min(1, b - a), .6)); panel(back, a, b, WH, H - .22, 'white')
    else: [panel(back, a, b, y0, y1, k[int(a) % len(k)]) for y0, y1, k in ROWS]
wall(right, ZW, ROWS); D0, D1 = L['AIRLOCK']['from'], L['AIRLOCK']['to']; wall(left, ZW, ROWS)
# window: a deep frame with rounded corners, three posts, a sill
box('solid', (W0 - .16, WL - .14, -.2), (W1 + .16, WL, .2), 'white', (.82, .9, 1.02), .04); box('solid', (W0 - .16, WH, -.2), (W1 + .16, WH + .14, .12), 'white', (.82, .9, 1.02), .04, bottom=True)
for a in (W0 - .16, W1): box('solid', (a, WL, -.2), (a + .16, WH, .12), 'white', (.82, .9, 1.02), .04)
for i in range(1, 4): x = W0 + (W1 - W0) * i / 4; box('solid', (x - .045, WL, -.16), (x + .045, WH, .04), 'steel', (.6, .68, .82), .02)
for x, s in ((W0, 1), (W1, -1)):
    for y, q in ((WL, 1), (WH, -1)):
        p = [(x, y, 0), (x + s * .4, y, 0), (x, y + q * .4, 0)]; add('solid', p if s * q > 0 else [p[0], p[2], p[1]], [(0, 1, 2)], [at('steel', .5, .5)] * 3, (.6, .68, .82))
glow([(W0, WL + .004, .1), (W1, WL + .004, .1), (W1, WL + .004, .06), (W0, WL + .004, .06)], 'plain', ICE); glow([(W0, WL - .1, .204), (W1, WL - .1, .204), (W1, WL - .07, .204), (W0, WL - .07, .204)], 'plain', WARM)
for a in (.12, 2.32, 10.68, 12.88): column(back, a)
for a in (.12, ZW - D1 - .3, ZW - D0 + .3, 8.0): column(left, a)
for a in (.9, 5.0, 8.88): column(right, a)

# ---- airlock to the ship
zm = (D0 + D1) / 2
quad('solid', [(.035, .02, D1), (.035, .02, zm), (.035, 2.3, zm), (.035, 2.3, D1)], 'door', (0, 0, .5, 1), (1.1, 1.15, 1.3)); quad('solid', [(.035, .02, zm), (.035, .02, D0), (.035, 2.3, D0), (.035, 2.3, zm)], 'door', (.5, 0, 1, 1), (1.1, 1.15, 1.3))
box('solid', (0, 2.3, D0 - .16), (.24, 2.62, D1 + .16), 'white', (.82, .9, 1.02), .05, bottom=True)
for z in (D0 - .16, D1): box('solid', (0, 0, z), (.24, 2.3, z + .16), 'white', (.82, .9, 1.02), .04)
quad('solid', [(.05, .06, D1 - .05), (.05, .06, D0 + .05), (.05, .3, D0 + .05), (.05, .3, D1 - .05)], 'hazard', (0, 0, 1, .2))
screen(.1, 1.15, D1 + .62, .42, .5, 'lock', math.pi / 2)

# ---- the table of the blueprint
lathe('solid', [(.6, 0), (.58, .06), (.34, .12), (.26, .34), (.3, .56), (.6, .66), (tr - .05, .7), (tr, .73), (tr, .82), (tr - .05, .86), (tr - .16, .86), (tr - .2, .81), (0, .81)], (tx, 0, tz), 'white', (.78, .86, 1.0), 44, tints={0: (.2, .2, .24), 1: (.2, .2, .24), 11: (.1, .13, .2), 12: (.1, .13, .2)})
disc('glow', (tx, .864, tz), tr - .07, 'plain', ICE, 56, tr - .12); disc('glow', (tx, .815, tz), .46, 'plain', (.2, .6, .9), 44, .42); disc('glow', (tx, .815, tz), .12, 'plain', (.5, .9, 1), 24)

# ---- desk with the departures, left behind
d = L['DESK']; lh = lambda b, y0, y1, k=0: ((b['x0'] + k, y0, b['z0'] + k), (b['x1'] - k, y1, b['z1'] - k))
box('solid', *lh(d, 0, .78), 'dark', (1.6, 1.9, 2.4), .05); box('solid', (d['x0'], .78, d['z0'] + .3), (d['x1'], .86, d['z1'] + .04), 'keys', (.8, .9, 1.15), .02)
glow([(d['x0'] + .1, .12, d['z1'] + .004), (d['x1'] - .1, .12, d['z1'] + .004), (d['x1'] - .1, .16, d['z1'] + .004), (d['x0'] + .1, .16, d['z1'] + .004)], 'plain', ICE)
for i, n in enumerate(('radar', 'graph')): screen(d['x0'] + .48 + i * .95, .92, d['z0'] + .22, .82, .52, n, 0, .12)
screen(1.22, 1.72, .05, 1.5, .84, 'route')

# ---- planter and lamps, right behind
d = L['PLANTER']; box('solid', *lh(d, 0, .5), 'white', (.85, .92, 1.0), .05); box('solid', (d['x0'] + .07, .4, d['z0'] + .07), (d['x1'] - .07, .515, d['z1'] - .07), 'dark', (.9, .6, .4), .01)
glow([(d['x0'] + .1, .1, d['z1'] + .004), (d['x1'] - .1, .1, d['z1'] + .004), (d['x1'] - .1, .14, d['z1'] + .004), (d['x0'] + .1, .14, d['z1'] + .004)], 'plain', GREEN)
for i in range(6): plant(d['x0'] + .25 + i * .28, .5, d['z0'] + .32 + (i % 2 - .5) * .2, R.uniform(.7, 1.05), [0, 1, 0, 2, 1, 0][i], 11)
screen(11.75, 1.75, .05, 1.3, .8, 'map')

# ---- two escape pods against the right wall, open towards the hall
for p in L['PODS']:
    o = (p['x'], 0, p['z']); q = p['r']; f = -math.pi / 2
    lathe('solid', [(q, 0), (q, .12), (q - .06, .18), (q - .1, .18)], o, 'steel', (.8, .8, .86), 32); lathe('solid', [(q - .1, .18), (q - .06, .5), (q - .08, 1.2), (q - .2, 1.62), (q - .42, 1.82), (0, 1.88)], o, 'white', (.95, .95, 1.0), 30, f + math.pi * .38, f + math.pi * 1.62)
    lathe('glow', [(q - .16, .24), (q - .16, 1.2), (q - .28, 1.56), (q - .46, 1.72)], o, 'plain', (.95, .5, .26), 14, f - math.pi * .34, f + math.pi * .34, tints={0: (.35, .1, .05), 3: (.3, .1, .05)}); disc('glow', (p['x'], .184, p['z']), q - .02, 'plain', (1, .5, .2), 32, q - .06)
    for s in (-1, 1): a = f + s * math.pi * .36; tube('solid', [(o[0] + math.sin(a) * (q - k), y, o[2] + math.cos(a) * (q - k)) for k, y in ((.06, .18), (.05, .9), (.1, 1.3), (.3, 1.7))], .04, 'white', (.98, .55, .2), 8)
tube('solid', bend((12.85, 2.2, 1.3), (12.85, 2.2, 4.7), (12.85, .1, 4.7), r=.25), .06, 'steel', (.95, .6, .25))

# ---- bench at the left wall
d = L['BENCH']; box('solid', (d['x0'] + .05, 0, d['z0'] + .1), (d['x1'] - .1, .3, d['z1'] - .1), 'dark', (1.4, 1.6, 2), .03); box('solid', (.08, .5, d['z0']), (.32, 1.02, d['z1']), 'white', (.18, .36, .7), .09)
for i in range(3): w = (d['z1'] - d['z0']) / 3; box('solid', (d['x0'], .3, d['z0'] + i * w + .02), (d['x1'], .5, d['z0'] + (i + 1) * w - .02), 'white', (.2, .42, .8), .07)
glow([(d['x1'] - .095, .08, d['z1'] - .15), (d['x1'] - .095, .08, d['z0'] + .15), (d['x1'] - .095, .12, d['z0'] + .15), (d['x1'] - .095, .12, d['z1'] - .15)], 'plain', ICE)
screen(.05, 1.5, 6.6, 1.5, .84, 'stars', math.pi / 2); lathe('solid', [(.16, 0), (.2, .03), (.24, .4), (.2, .4), (.19, .34), (0, .34)], (.5, 0, 8.45), 'white', (.88, .93, 1), 20, tints={4: (.12, .08, .05), 5: (.12, .08, .05)}); plant(.5, .33, 8.45, .75, 0, 11)

# ---- crates in front on the right, lockers behind them
for b, c in zip(L['CRATES'], ((.98, .56, .2), (.36, .62, .82))):
    h = min(b['x1'] - b['x0'], 1.0); n = ('crate', (0, 0, 1, 1), c); box('solid', *lh(b, .02, h), 'crate', c, .04, faces=dict(front=n, left=n, right=n, top=n, back=n))
n = ('crate', (0, 0, 1, 1), (.86, .88, .92)); box('solid', (11.6, 1.0, 6.95), (12.3, 1.6, 7.65), 'crate', (.9, .9, .9), .035, faces=dict(front=n, left=n, right=n, top=n, back=n))
screen(XW - .05, 1.5, 6.9, 1.5, .84, 'power', -math.pi / 2)

exec(part('# ------------------------------------------------------------------ to Blender', 'WHITE = dict('))
for x in (2.2, 6.5, 10.8):
    for z in (1.9, 5.0, 7.6): lamp('AREA', 62, (.8, .89, 1) if x == 6.5 else (1, .86, .72) if x > 6.5 else (.72, .85, 1), (x, 3.2, z), shape='DISK', size=.7, spread=math.radians(125))
lamp('AREA', 60, (.35, .6, 1), (6.5, 2.0, -.6), shape='RECTANGLE', size=7.6, size_y=2, spread=math.radians(150)).rotation_euler = (math.radians(75), 0, 0)
lamp('POINT', 26, (.25, .8, 1), (tx, 1.25, tz), shadow_soft_size=.4); lamp('POINT', 14, (1, .55, .2), (11.6, 1.0, 3.0), shadow_soft_size=.4); lamp('POINT', 8, (.4, 1, .6), (11.7, .9, 1.1), shadow_soft_size=.3)
exec(part("scene.render.engine = 'CYCLES'", '# ------------------------------------------------------------------ bake'))
if len(sys.argv) < 5: sys.argv.append('1024')
bake = part('# ------------------------------------------------------------------ bake', None)
# there is no hull here
cut = bake.index('# the hull is large'); exec(bake[:cut] + bake[bake.index("bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in obs]", cut):])
