"""
The rooms people wait in before a match (docs/GAME-LOBBY.md), one a game, with their light worked out beforehand.
  python tools/games/lobby/build.py <work folder> <repository> <game> preview [x y z  tx ty tz  name] | bake [size]
  python tools/games/lobby/finish.py <work folder> <repository> <game>
Every hall is one file in `halls/`; its plan (sizes, places) is the game's own `lobby/plan.ts`. The building kit (box, lathe, screen, plants, materials,
baking) is that of the ship, `tools/games/starship/ship.py`: its marked parts run here. Coordinates: x right, y up, z towards the viewer, metres.
"""
import bpy, json, math, os, pathlib, random, subprocess, sys, time
import numpy as np
W, REPO, GAME, MODE = sys.argv[1:5]; W = f'{W}/{GAME}'; os.makedirs(W, exist_ok=True)
del sys.argv[3]  # the parts of the ship read what follows: <work> <repository> <mode> ...
t0 = time.time(); HERE = pathlib.Path(__file__).parent; SHIP = (HERE.parent / 'starship/ship.py').read_text(); ASSETS = f'{REPO}/assets/games'
def part(a, b): i = SHIP.index(a); return SHIP[i:SHIP.index(b, i)] if b else SHIP[i:]
L = json.loads(subprocess.run(['node', '--no-warnings', '-e', f"import('{REPO}/src/features/games/games/{GAME}/lobby/plan.ts').then(s=>console.log(JSON.stringify(s)))"], capture_output=True, text=True, check=True).stdout)
XW, ZW, H = L['HALL']['w'], L['HALL']['h'], L['HALL']['high']; TX, TZ = L['PLAN']['heart']['x'], L['PLAN']['heart']['z']

# ---- pictures: a name = a piece (left, top, right, bottom; 0..1) of the sheet of surfaces, or of the sheet of what shines
TILES, GLOWS = {}, {}; TILE_PIC = GLOW_PIC = None
def sheet(names, n=4):
    """A sheet of n x n equal fields, names from left to right, line by line."""
    return {k: ((i % n) / n, (i // n) / n, (i % n + 1) / n, (i // n + 1) / n) for i, k in enumerate(names) if k}
SCREENS = GLOWS
exec(part('R = random.Random(5)', '# ------------------------------------------------------------------ floors').replace("def room(x, z)", "def _room(x, z)"))
exec(part('def plant(', 'B = {}'))
def at(name, u, v, inset=.006):
    x0, y0, x1, y1 = GLOWS[name] if name in GLOWS else TILES[name]; u = inset + u * (1 - 2 * inset); v = inset + v * (1 - 2 * inset)
    return (x0 + (x1 - x0) * u, 1 - (y1 - (y1 - y0) * v))

# ---- walls: `p` turns (along the wall from its left end, height, out of the wall into the room) into a place
back = lambda t, y, o=0.0: (t, y, o); left = lambda t, y, o=0.0: (o, y, ZW - t); right = lambda t, y, o=0.0: (XW - o, y, t); front = lambda t, y, o=0.0: (XW - t, y, ZW - o)
SIDES = ((back, XW), (right, ZW), (front, XW), (left, ZW)); YAW = {back: 0, left: math.pi / 2, right: -math.pi / 2, front: math.pi}
def panel(p, a, b, y0, y1, name, tint=(1, 1, 1), r=None, o=0.0): quad('solid', [p(a, y0, o), p(b, y0, o), p(b, y1, o), p(a, y1, o)], name, r or (0, 0, min(1, b - a), min(1, y1 - y0)), tint)
def shine(p, a, b, y0, y1, name='white', tint=(1, 1, 1), power=1.0, o=.01, r=(0, 0, 1, 1)): glow([p(a, y0, o), p(b, y0, o), p(b, y1, o), p(a, y1, o)], name, tint, power, r)
def block(p, a, b, y0, y1, d, name, tint=(1, 1, 1), bevel=.03, o=0.0, **k):
    """A box that stands on a wall."""
    q, s = p(a, y0, o), p(b, y1, o + d); box('solid', tuple(min(i, j) for i, j in zip(q, s)), tuple(max(i, j) for i, j in zip(q, s)), name, tint, bevel, **k)
def rows(p, n, lines, holes=()):
    """A wall in steps of a metre. lines: (from, to, names, tint[, how many metres a picture is wide]); holes: (a, b, y0, y1) stay open."""
    cuts = sorted({0, n, *[i for i in range(int(n) + 1)], *[h[k] for h in holes for k in (0, 1)]})
    for y0, y1, names, tint, *wide in lines:
        for a, b in zip(cuts, cuts[1:]):
            if b - a < .01: continue
            ys = [(y0, y1)]
            for h in holes:
                if h[0] < (a + b) / 2 < h[1]: ys = [q for u, v in ys for q in ((u, min(v, h[2])), (max(u, h[3]), v)) if q[1] - q[0] > .005]
            for u, v in ys:
                m = wide[0] if wide else 1; f = (a % m) / m; panel(p, a, b, u, v, names[int(a) // m % len(names)], tint, (f, (u - y0) / (y1 - y0), f + (b - a) / m, (v - y0) / (y1 - y0)))
def flat(group, x0, z0, x1, z1, y, name, tint=(1, 1, 1), r=(0, 0, 1, 1), down=False):
    p = [(x0, y, z1), (x1, y, z1), (x1, y, z0), (x0, y, z0)]; quad(group, p[::-1] if down else p, name, r, tint)
def floor(pick):
    for x in range(int(XW)):
        for z in range(int(ZW)): n, r, t = pick(x, z); flat('floor', x, z, x + 1, z + 1, 0, n, t, r)
def ceiling(pick, y=None):
    for x in range(int(XW)):
        for z in range(int(ZW)): n, r, t = pick(x, z); flat('solid', x, z, x + 1, z + 1, H if y is None else y, n, t, r, True)
quarter = lambda x, z, n=2: ((x % n) / n, 1 - (z % n + 1) / n, (x % n + 1) / n, 1 - (z % n) / n)
"""A picture laid over n x n metres."""
def beam(a, b, w, d, name, tint=(1, 1, 1), y=None):
    """A beam under the ceiling along x or z."""
    y = H if y is None else y; (x0, z0), (x1, z1) = a, b
    if z0 == z1: box('solid', (x0, y - d, z0 - w / 2), (x1, y, z0 + w / 2), name, tint, .02, bottom=True)
    else: box('solid', (x0 - w / 2, y - d, z0), (x0 + w / 2, y, z1), name, tint, .02, bottom=True)
def ball(group, to, r, name, tint=(1, 1, 1), n=20, half=False):
    m = n // 2; lathe(group, [(math.sin(i / m * (math.pi / 2 if half else math.pi)) * r, -math.cos(i / m * (math.pi / 2 if half else math.pi)) * r) for i in range(m + 1)], to, name, tint, n)
LAMPS = []
def light(kind, energy, color, to, **k): LAMPS.append((kind, energy, color, to, k))
def down(x, z, energy, color, y=None, size=.7, spread=130): light('AREA', energy, color, (x, (H if y is None else y) - .12, z), shape='DISK', size=size, spread=math.radians(spread))

AIR = ((.6, .7, 1), .1); GLOW = 5.0
exec(compile((HERE / f'halls/{GAME}.py').read_text(), f'{GAME}.py', 'exec'))
for k in ('floor', 'solid', 'plants', 'glow'):
    if k not in groups: add(k, [(0, -.5, 0), (.01, -.5, 0), (0, -.5, .01)], [(0, 1, 2)], [at(next(iter(GLOWS if k == 'glow' else TILES)), .5, .5)] * 3)

exec(part('# ------------------------------------------------------------------ to Blender', 'WHITE = dict(').replace("f'{W}/tiles.png'", 'TILE_PIC').replace("f'{REPO}/assets/games/starship/screens.jpg', 5.0", 'GLOW_PIC, GLOW'))
bg.inputs[0].default_value = (*AIR[0], 1); bg.inputs[1].default_value = AIR[1]
for kind, energy, color, to, k in LAMPS:
    turn = k.pop('turn', None); o = lamp(kind, energy, color, to, **k)
    if turn: o.rotation_euler = turn
exec(part("scene.render.engine = 'CYCLES'", '# ------------------------------------------------------------------ bake').replace('math.radians(50)', 'math.radians(74)').replace('= 1100, 760', '= 840, 580').replace('samples = 20', 'samples = 10'))
if len(sys.argv) < 5: sys.argv.append('1280')
json.dump(dict(w=XW, h=ZW), open(f'{W}/size.json', 'w'))
bake = part('# ------------------------------------------------------------------ bake', None); cut = bake.index('# the hull is large')  # there is no hull here
exec(bake[:cut] + bake[bake.index("bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in obs]", cut):].replace('ship.npz', 'hall.npz').replace('samples = 128', 'samples = 80').replace('samples = 80', 'sample_clamp_indirect = 4; scene.cycles.samples = 80'))
