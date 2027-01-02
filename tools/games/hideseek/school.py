"""Hangisi Sahte (hideseek): the old school at night, its light worked out beforehand (docs/HIDE-SEEK.md).
  python school.py <work folder> <repository> preview ex ey ez  tx ty tz  [name] [fov] [things] | bake
First `fetch.py` and `props.py`. The floor plan and the places come from `engine/school.ts` (as JSON, from node). Coordinates here are the game's (x right, y up,
z towards the viewer); Blender gets (x, -z, y). Two lights are worked out apart: what shines all the time (moon, lamps), and the tubes that flicker."""
import json, math, random, subprocess, sys, time
from pathlib import Path
import bpy, numpy as np
from mathutils import Vector
from PIL import Image, ImageDraw, ImageFilter
W, REPO, MODE = Path(sys.argv[1]), Path(sys.argv[2]).resolve(), sys.argv[3]; t0 = time.time(); R = random.Random(7)
AT = sys.argv[sys.argv.index('--place') + 1] if '--place' in sys.argv else 'school'; B = W; W = W if AT == 'school' else W / AT  # the other places have a folder of their own; what was fetched is common
E = REPO / f'src/features/games/games/hideseek/engine/{AT}.ts'; WALL_ = E.parent / 'world.ts'
PLAN = json.loads(subprocess.run(['node', '--no-warnings', '-e', f"Promise.all([import('{E}'),import('{WALL_}')]).then(([s,w])=>{{const p=s.{AT.upper()};console.log(JSON.stringify({{place:{{w:p.w,h:p.h}},rooms:p.rooms,lines:p.lines,wall:w.WALL,fixed:p.fixed,spots:p.spots}}))}})"], capture_output=True, text=True, check=True).stdout)
WALL = PLAN['wall']; PW, PH = PLAN['place']['w'], PLAN['place']['h']; ROOMS = PLAN['rooms']
bpy.ops.wm.read_factory_settings(use_empty=True); scene = bpy.context.scene
room = lambda x, z: next((r['id'] for r in ROOMS if r['x0'] <= x < r['x1'] and r['z0'] <= z < r['z1']), '')
high = lambda r: next((q.get('tall') for q in ROOMS if q['id'] == r), None) or WALL['height']
if AT != 'school': exec(compile((Path(__file__).parent / f'place_{AT}.py').read_text(), f'place_{AT}.py', 'exec'), globals())

# ------------------------------------------------------------------ one picture with sixteen surfaces: every field covers M metres
M = 2.0; n = 512
if AT == 'school':
    NAMES = ['checker', 'planks', 'gymfloor', 'mosaic', 'whitetile', 'concrete', 'paint', 'plaster', 'worn', 'oak', 'ply', 'metal', 'ceiling', 'books', 'pics', 'pics2']
    def tiles():
        tex = lambda k: Image.open(B / f'ph/textures/{k}.jpg').convert('RGB'); big = Image.new('RGB', (n * 4, n * 4)); arr = lambda im: np.asarray(im, np.float32) / 255; img = lambda a: Image.fromarray((np.clip(np.broadcast_to(a, (*a.shape[:2], 3)), 0, 1) * 255).astype(np.uint8)); rg = np.random.default_rng(5)
        def grey(k, to=.72, much=1.0): a = arr(tex(k).resize((n, n), Image.LANCZOS)); g = a.mean(-1, keepdims=True); return img((g / g.mean() - 1) * much * to + to)
        def twice(k): one = tex(k).resize((n // 2, n // 2), Image.LANCZOS); im = Image.new('RGB', (n, n)); [im.paste(one, (x * n // 2, y * n // 2)) for x in (0, 1) for y in (0, 1)]; return im
        def calm(k, much): a = arr(tex(k).resize((n, n), Image.LANCZOS)); g = a.mean(-1, keepdims=True); return img(a * (1 - much) + g * much * np.array([1.12, .98, .86]))
        P = dict(checker=img(arr(tex('floor_tiles_06').resize((n, n), Image.LANCZOS)) * np.array([1.0, 1.02, 1.0])), planks=tex('wood_floor'), gymfloor=tex('laminate_floor_02'), mosaic=twice('square_tiles'), whitetile=twice('long_white_tiles'), concrete=grey('concrete_floor_worn_001', .5, 1.3), plaster=grey('painted_plaster_wall', .78, 1.2), oak=calm('wood_table_worn', .5), ply=tex('plywood'), metal=grey('blue_metal_plate', .62, .75))
        a = arr(tex('peeling_painted_wall').resize((n, n), Image.LANCZOS)); red = np.clip((a[..., :1] - a[..., 1:2]) * 5, 0, 1); g = a.mean(-1, keepdims=True); base = g[red[..., 0] > .6].mean(); P['paint'] = img(red * np.clip(.72 + (g - base) * 1.6, 0, 1) + (1 - red) * a * .85)  # the paint loses its colour (the wall's own does that), what lies under it keeps it
        P['worn'] = img(arr(tex('worn_plaster_wall').resize((n, n), Image.LANCZOS)) * 1.12)
        # a hung ceiling: plates of 50 cm in thin rails, stains, one that is missing
        a = np.full((n, n, 3), .8, np.float32) * (1 + (rg.random((n, n, 1)) - .5) * .09); holes = rg.random((n, n)) > .985; a[holes] *= .72; im = img(a); g = ImageDraw.Draw(im, 'RGBA')
        for i in range(4):
            for j in range(4): k = int(rg.integers(-9, 9)); g.rectangle((i * 128, j * 128, i * 128 + 127, j * 128 + 127), fill=(0, 0, 0, max(0, k)))
        for (x, y, r) in ((330, 90, 46), (352, 120, 30), (70, 420, 38)):
            for q in range(12): g.ellipse((x - r + q * 2, y - r * .8 + q * 2, x + r - q * 2, y + r * .8 - q * 2), fill=(120, 88, 40, 7 if q < 11 else 0), outline=(110, 78, 34, 16) if q < 2 else None)
        for i in range(4): g.line((i * 128, 0, i * 128, n), fill=(238, 238, 232, 255), width=4); g.line((0, i * 128, n, i * 128), fill=(238, 238, 232, 255), width=4); g.line((i * 128 + 4, 0, i * 128 + 4, n), fill=(40, 40, 40, 120)); g.line((0, i * 128 + 4, n, i * 128 + 4), fill=(40, 40, 40, 120))
        P['ceiling'] = im
        # five shelves full of books
        im = Image.new('RGB', (n, n), '#171310'); g = ImageDraw.Draw(im); tones = ['#7c2f28', '#2f4a5c', '#3f5a3a', '#8a6a34', '#5a3a2a', '#6a6458', '#30303a', '#8d8064', '#4a2f45', '#93482c', '#28524c', '#a69a7a']
        for row in range(5):
            y1 = int((row + 1) * n / 5) - 3; x = 2
            while x < n - 6:
                if R.random() < .035: x += R.randint(10, 26); continue
                w, h = R.randint(6, 15), R.randint(62, 90); c = R.choice(tones); g.rectangle((x, y1 - h, x + w - 1, y1), fill=c); g.line((x, y1 - h, x, y1), fill='#0f0c0a'); g.line((x + 1, y1 - h + 1, x + 1, y1), fill=tuple(min(255, int(int(c[i:i + 2], 16) * 1.35)) for i in (1, 3, 5)))
                if R.random() < .7: q = R.randint(8, 20); g.rectangle((x + 2, y1 - h + q, x + w - 2, y1 - h + q + R.randint(3, 9)), fill=R.choice(['#c9b27a', '#d8d2bc', '#1b1815', '#b48a44']))
                x += w
            g.rectangle((0, y1 + 1, n, y1 + 3), fill='#0c0a08')
        P['books'] = im
        # pictures: 0..256 the map of the world, 256..512 the blackboard
        im = Image.new('RGB', (n, n), '#2b2b2b'); wm = Image.open(W / 'world.png').resize((n - 16, 240), Image.LANCZOS); im.paste('#e6dcc0', (0, 0, n, 256)); im.paste(wm, (8, 8)); g = ImageDraw.Draw(im); g.rectangle((0, 0, n - 1, 255), outline='#4a3320', width=4)
        bd = Image.new('RGB', (n * 2, 512), '#20382f'); sm = Image.fromarray((rg.random((14, 26)) * 255).astype(np.uint8)).resize(bd.size, Image.BICUBIC).filter(ImageFilter.GaussianBlur(6)); bd = Image.blend(bd, Image.merge('RGB', [sm.point(lambda v: 60 + v // 5)] * 3), .3); q = ImageDraw.Draw(bd, 'RGBA'); ch = (226, 232, 222, 190)
        q.line((90, 420, 90, 90), fill=ch, width=4); q.line((60, 390, 400, 390), fill=ch, width=4); q.line([(90 + i * 6, 390 - (i / 46) ** 2 * 260) for i in range(46)], fill=(244, 214, 120, 200), width=4); q.ellipse((470, 130, 690, 350), outline=ch, width=4); q.line((580, 240, 690, 240), fill=ch, width=3); q.polygon([(740, 370), (960, 370), (850, 160)], outline=ch); q.line((740, 370, 960, 370, 850, 160, 740, 370), fill=ch, width=4); q.line((850, 160, 850, 370), fill=(240, 150, 140, 190), width=3)
        for y in (70, 105): x = 480; [(q.line((x + i * 24, y, x + i * 24 + R.randint(8, 18), y + R.randint(-8, 8)), fill=ch, width=4), q.arc((x + i * 24, y - 12, x + i * 24 + 16, y + 8), 0, R.randint(120, 330), fill=ch, width=3)) for i in range(18)]
        im.paste(bd.filter(ImageFilter.GaussianBlur(.8)).resize((n, 256), Image.LANCZOS), (0, 256)); P['pics'] = im
        # 0..256: the elements; below: the front of a vending machine (two high fields), doors of lockers, four sheets of paper
        im = Image.new('RGB', (n, n), '#d8d2c0'); g = ImageDraw.Draw(im); g.rectangle((0, 0, 299, 189), fill='#e4dfd0'); cols = ['#c96f5a', '#cfa04f', '#8fae62', '#5f9fae', '#8a78b4', '#c98aa2', '#a9a294']
        for r_ in range(7):
            for c in range(18):
                if (r_ == 0 and 0 < c < 17) or (r_ in (1, 2) and 1 < c < 12): continue
                g.rectangle((12 + c * 15.4, 12 + r_ * 17, 12 + c * 15.4 + 13, 12 + r_ * 17 + 14), fill=cols[min(6, (c * 7) // 18) if c not in (0, 17) else (0 if c == 0 else 4)]); g.rectangle((15 + c * 15.4, 15 + r_ * 17, 20 + c * 15.4, 18 + r_ * 17), fill='#2a2622')
        for r_ in range(2): [g.rectangle((58 + c * 15.4, 142 + r_ * 17, 58 + c * 15.4 + 13, 142 + r_ * 17 + 14), fill=cols[(5 + r_) % 7]) for c in range(14)]
        g.rectangle((0, 0, 299, 189), outline='#40362a', width=3)
        x0 = 304; g.rectangle((x0, 0, n, 255), fill='#8f2a26'); g.rectangle((x0 + 10, 14, x0 + 146, 186), fill='#0d1418'); g.rectangle((x0 + 156, 60, x0 + 196, 130), fill='#1c1c1f'); g.rectangle((x0 + 20, 204, x0 + 140, 240), fill='#141416'); g.rectangle((x0 + 162, 66, x0 + 190, 84), fill='#69c4a0')
        for r_ in range(5):
            for c in range(6): g.rectangle((x0 + 16 + c * 22, 22 + r_ * 33, x0 + 32 + c * 22, 46 + r_ * 33), fill=R.choice(['#d9b13a', '#c4462f', '#3f8fbf', '#5fa84a', '#d8d2c4', '#8a4fa0', '#e07a2e'])); g.rectangle((x0 + 18 + c * 22, 30 + r_ * 33, x0 + 30 + c * 22, 36 + r_ * 33), fill='#f2efe6')
            g.line((x0 + 10, 49 + r_ * 33, x0 + 146, 49 + r_ * 33), fill='#59636a', width=2)
        lk = Image.open(W / 'props/things.png')  # the door of a locker is the one that props.py painted
        import importlib.util as iu
        front = Image.open(W / 'locker.png').resize((128, 256), Image.LANCZOS); im.paste(front, (0, 256)); im.paste(Image.blend(front, Image.new('RGB', front.size, '#7a4030'), .22), (128, 256))
        for i, (bg, a_, b_) in enumerate((('#e8dcc0', '#b0482c', '#2c4a5a'), ('#dfe4e0', '#3f7a5a', '#c79a3a'), ('#efe6d6', '#30406a', '#a83a3a'), ('#e2d2b8', '#6a4a7a', '#4a8a8a'))):
            x, y = 256 + (i % 2) * 128, 256 + (i // 2) * 128; g.rectangle((x, y, x + 127, y + 127), fill=bg)
            if i == 0: g.ellipse((x + 30, y + 22, x + 98, y + 90), fill=a_); g.polygon([(x + 14, y + 104), (x + 64, y + 50), (x + 114, y + 104)], fill=b_)
            if i == 1: [g.rectangle((x + 18 + k * 20, y + 90 - h, x + 32 + k * 20, y + 90), fill=(a_, b_)[k % 2]) for k, h in enumerate((30, 52, 40, 66, 58))]
            if i == 2: [g.ellipse((x + 64 - r_, y + 56 - r_, x + 64 + r_, y + 56 + r_), outline=(a_, b_)[k % 2], width=6) for k, r_ in enumerate((44, 32, 20, 8))]
            if i == 3: g.rectangle((x + 18, y + 16, x + 110, y + 76), fill=a_); g.ellipse((x + 44, y + 26, x + 84, y + 66), fill=b_)
            [g.line((x + 16, y + 102 + k * 8, x + R.randint(70, 112), y + 102 + k * 8), fill='#6a6258', width=3) for k in range(3)]
        P['pics2'] = im
        for i, k in enumerate(NAMES): big.paste(P[k].resize((n, n), Image.LANCZOS), (i % 4 * n, i // 4 * n))
        big.save(W / 'tiles.png')
if '--tiles' in sys.argv or not (W / 'tiles.png').exists(): tiles()
def at(name, u, v, inset=.008):
    r, c = divmod(NAMES.index(name), 4); u = inset + u * (1 - 2 * inset); v = inset + v * (1 - 2 * inset); return ((c + u) / 4, 1 - (r + 1 - v) / 4)
if AT == 'school':
    MAP, BOARD, TABLE, VEND, DOOR1, DOOR2 = ('pics', 0, 0, 1, .5), ('pics', 0, .5, 1, 1), ('pics2', 0, 0, .586, .37), ('pics2', .594, 0, 1, .5), ('pics2', 0, .5, .25, 1), ('pics2', .25, .5, .5, 1); SHEET = [('pics2', .5 + .25 * (i % 2), .5 + .25 * (i // 2), .75 + .25 * (i % 2), .75 + .25 * (i // 2)) for i in range(4)]

groups = {}; HERE = 'hall'; PATCH = []
def add(v, f, uv, tint=(1, 1, 1), smooth=False, g=None, lit=None):
    """One patch: it has one rectangle of its own in the picture of the light. `lit` = every point in that rectangle, and its size in metres; four points without it are a rectangle themselves."""
    v = np.asarray(v, float); d = lambda i, j: float(np.linalg.norm(v[i] - v[j]))
    if lit is None: assert len(v) == 4; lit = (((0, 0), (1, 0), (1, 1), (0, 1)), (max(d(0, 1), d(2, 3)), max(d(1, 2), d(3, 0))))
    PATCH.append(lit[1]); groups.setdefault(g or HERE, []).append((np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1), f, np.asarray(uv, float), np.broadcast_to(np.asarray(tint, float), (len(v), 3)), smooth, (len(PATCH) - 1, np.asarray(lit[0], float))))
def cuts(a, b, step=M): n0 = math.floor(a / step + 1e-6); return [a] + [k * step for k in range(n0 + 1, math.ceil(b / step - 1e-6) + 1) if a + 1e-4 < k * step < b - 1e-4] + [b]
def flat(x0, z0, x1, z1, y, name, tint=(1, 1, 1), vary=0, up=True):
    """A level surface cut at the seams of its picture."""
    xs, zs = cuts(x0, x1), cuts(z0, z1); V, F, U, T, L = [], [], [], [], []
    for a, b in zip(xs, xs[1:]):
        for c, d in zip(zs, zs[1:]):
            q = lambda x, z: at(name, (x - math.floor((a + 1e-6) / M) * M) / M, 1 - (z - math.floor((c + 1e-6) / M) * M) / M); k = R.uniform(1 - vary, 1 + vary); p = [(a, y, d), (b, y, d), (b, y, c), (a, y, c)]; p = p if up else p[::-1]; F.append(tuple(range(len(V), len(V) + 4))); V += p; U += [q(x, z) for x, _, z in p]; T += [tuple(t * k for t in tint)] * 4; L += [((x - x0) / max(1e-6, x1 - x0), (z - z0) / max(1e-6, z1 - z0)) for x, _, z in p]
    add(V, F, U, np.array(T), lit=(L, (x1 - x0, z1 - z0)))
def side(a, b, y0, y1, name, tint=(1, 1, 1), shift=0.):
    """An upright surface from a to b (x, z), seen with a on the left."""
    W_ = math.dist(a, b); V, F, U, L = [], [], [], []
    for s, e in zip(cuts(shift, shift + W_), cuts(shift, shift + W_)[1:]):
        k = math.floor((s + 1e-6) / M) * M
        for y, Y in zip(cuts(y0, y1), cuts(y0, y1)[1:]):
            h = math.floor((y + 1e-6) / M) * M; F.append(tuple(range(len(V), len(V) + 4)))
            for t, yy in ((s, y), (e, y), (e, Y), (s, Y)): w = (t - shift) / W_; V.append((a[0] + (b[0] - a[0]) * w, yy, a[1] + (b[1] - a[1]) * w)); U.append(at(name, (t - k) / M, (yy - h) / M)); L.append((w, (yy - y0) / max(1e-6, y1 - y0)))
    add(V, F, U, tint, lit=(L, (W_, y1 - y0)))
def picture(a, b, y0, y1, field, tint=(1, 1, 1), g=None):
    name, u0, v0, u1, v1 = field; add([(a[0], y0, a[1]), (b[0], y0, b[1]), (b[0], y1, b[1]), (a[0], y1, a[1])], [(0, 1, 2, 3)], [at(name, u0, 1 - v1), at(name, u1, 1 - v1), at(name, u1, 1 - v0), at(name, u0, 1 - v0)], tint, g=g)
class Turn:
    """Pieces are built around 0/0 with the front towards +z and then put in their place."""
    def __init__(s, x, z, r, y=0): s.x, s.z, s.a, s.y = x, z, math.radians(r), y
    def __enter__(s): global groups; s.old, groups = groups, {}; return s
    def __exit__(s, *_):
        global groups; mine, groups = groups, s.old; c, q = math.cos(s.a), math.sin(s.a)
        for g, parts in mine.items():
            for v, f, uv, t, sm, lt in parts: X, Z, Y = v[:, 0], -v[:, 1], v[:, 2]; groups.setdefault(g, []).append((np.stack([X * c + Z * q + s.x, -(-X * q + Z * c + s.z), Y + s.y], 1), f, uv, t, sm, lt))
def box(x0, y0, z0, x1, y1, z1, name='plaster', tint=(1, 1, 1), top=None, bottom=False, back=True):
    side((x0, z1), (x1, z1), y0, y1, name, tint); side((x0, z0), (x0, z1), y0, y1, name, tint); side((x1, z1), (x1, z0), y0, y1, name, tint)
    if back: side((x1, z0), (x0, z0), y0, y1, name, tint)
    flat(x0, z0, x1, z1, y1, *(top or (name, tint)))
    if bottom: flat(x0, z0, x1, z1, y0, name, tint, up=False)
def lathe(prof, to, name='metal', tint=(1, 1, 1), seg=12):
    v, uv, f = [], [], []; k = len(prof)
    for i in range(seg + 1):
        a = i / seg * math.tau
        for j, (r, y) in enumerate(prof): v.append((to[0] + math.sin(a) * r, to[1] + y, to[2] + math.cos(a) * r)); uv.append(at(name, .1 + .8 * abs(i / seg * 4 % 2 - 1), .1 + .8 * j / max(1, k - 1)))
    for i in range(seg):
        for j in range(k - 1): f.append((i * k + j, (i + 1) * k + j, (i + 1) * k + j + 1, i * k + j + 1))
    add(v, f, uv, tint, True, lit=([(i / seg, j / max(1, k - 1)) for i in range(seg + 1) for j in range(k)], (max(q[0] for q in prof) * 5, sum(math.dist(p, q) for p, q in zip(prof, prof[1:])))))
def pipe(a, b, r, tint=(.6, .6, .6), name='metal', seg=6):
    a, b = np.array(a, float), np.array(b, float); d = b - a; l = np.linalg.norm(d); d /= l; o = np.cross(d, (0, 0, 1) if abs(d[2]) < .9 else (1, 0, 0)); o /= np.linalg.norm(o); p = np.cross(d, o); v, uv, f = [], [], []
    for i in range(seg + 1): t = i / seg * math.tau; q = o * math.cos(t) + p * math.sin(t); v += [a + q * r, b + q * r]; uv += [at(name, .2 + .5 * abs(i / seg * 2 - 1), .1), at(name, .2 + .5 * abs(i / seg * 2 - 1), .1 + min(.8, l / M))]
    for i in range(seg): f.append((i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2))
    add(v, f, uv, tint, True, lit=([(i / seg, e) for i in range(seg + 1) for e in (0, 1)], (r * 6, l)))
def glow(v, tone, flick=0.0): add(v, [(0, 1, 2, 3)], [(flick, 0)] * 4, tone, g='glow')
def shine(a, b, y0, y1, tone, flick=0.0): glow([(a[0], y0, a[1]), (b[0], y0, b[1]), (b[0], y1, b[1]), (a[0], y1, a[1])], tone, flick)

# ------------------------------------------------------------------ rooms: floor, ceiling, walls painted in two colours as in every old school
if AT == 'school':
    LOOK = {  # floor and its tint, lower wall, its tint, how high, upper wall and its tint
        'classa': ('planks', (1, .95, .9), 'paint', (.55, .82, .74), 1.25, 'plaster', (1.0, .98, .88)), 'classb': ('planks', (.95, .92, .9), 'paint', (.62, .78, .95), 1.25, 'plaster', (.98, .97, .92)),
        'lab': ('mosaic', (.95, 1.05, 1.05), 'whitetile', (.8, .95, .92), 1.25, 'plaster', (.88, .98, .95)), 'library': ('planks', (.72, .62, .56), 'oak', (1.5, 1.35, 1.2), 1.0, 'plaster', (.88, .72, .56)),
        'corridor': ('checker', (1, 1, 1), 'paint', (.52, .76, .62), 1.35, 'plaster', (.98, .96, .84)), 'hall': ('checker', (1.0, .97, .92), 'oak', (1.45, 1.3, 1.15), 1.1, 'plaster', (.95, .88, .72)),
        'gym': ('gymfloor', (.98, .85, .7), 'ply', (1.0, .9, .78), 2.0, 'plaster', (.92, .94, .95)), 'store': ('concrete', (1.1, 1.1, 1.1), 'worn', (.95, .95, .92), 1.3, 'worn', (1.0, .99, .95)),
        'canteen': ('checker', (1.05, .92, .8), 'whitetile', (.95, .92, .8), 1.45, 'plaster', (1.0, .9, .68)), 'toilets': ('mosaic', (1.05, 1.08, 1.1), 'whitetile', (.92, 1.0, 1.0), 2.05, 'worn', (.98, 1.0, 1.0)),
        'music': ('planks', (1.0, .82, .72), 'oak', (1.4, 1.1, 1.0), 1.0, 'plaster', (.82, .5, .42))}
SOCK, DARK = .11, (.32, .3, .28); FRAME = (1.12, 1.12, 1.08)
for r in ROOMS:
    HERE = r['id']; name, tint = LOOK[HERE][:2]; flat(r['x0'], r['z0'], r['x1'], r['z1'], 0, name, tint, .04); h = high(HERE); flat(r['x0'], r['z0'], r['x1'], r['z1'], h, *(ROOF[HERE] if AT != 'school' else ('ceiling', (.92, .92, .9)) if HERE not in ('gym', 'store') else ('concrete', (.95, .95, .98))), .05, up=False)
def strip(line, sgn, a, b, y0, y1, ends=True):
    """A part of a wall on one of its sides, in the colours of that room."""
    t = (WALL['outer'] if line['outer'] else WALL['inner']) / 2; c = line['at']; ac = line['across']; seams = sorted({a, b} | {v for r in ROOMS for v in ((r['x0'], r['x1']) if ac else (r['z0'], r['z1'])) if a < v < b})
    for s, e in zip(seams, seams[1:]):
        global HERE; m = (s + e) / 2; rm = room(*((m, c + sgn * .4) if ac else (c + sgn * .4, m)))
        if not rm: continue
        HERE = rm; _, _, low, lt, mid, up, ut = LOOK[rm]; top = min(y1, high(rm)) if y1 < 90 else high(rm); o = c + sgn * t
        def put(yy0, yy1, name, tint, off=0.):
            if yy1 - yy0 < .003: return
            oo = o + sgn * off; p, q = ((s, oo), (e, oo)) if ac else ((oo, s), (oo, e)); p, q = (q, p) if ((sgn < 0) if ac else (sgn > 0)) else (p, q); side(p, q, yy0, yy1, name, tint, s if p[0 if ac else 1] == s else -e % M)
        put(max(y0, 0), min(top, mid), low, lt); put(max(y0, mid), min(top, mid + .045), 'plaster', DARK, .004); put(max(y0, mid + .045), top, up, ut)
        if y0 <= 0: put(0, min(SOCK, top), 'plaster', DARK, .012)
def reveal(line, a, b, y0, y1, tint, name='plaster', floor=False):
    """The thickness of the wall around an opening."""
    t = (WALL['outer'] if line['outer'] else WALL['inner']) / 2 + .015; c = line['at']; ac = line['across']; P = (lambda u, w: (u, w)) if ac else (lambda u, w: (w, u))
    for u, s in ((a, 1), (b, -1)): p, q = P(u, c + t), P(u, c - t); p, q = (p, q) if (s > 0) == ac else (q, p); side(p, q, y0, y1, name, tint)
    x = (a, c - t, b, c + t) if ac else (c - t, a, c + t, b); flat(*x, y1, name, tint, up=False)
    if floor: flat(*x, y0, name, tint)
def bar(line, u0, u1, y0, y1, w, tint, name='plaster', off=0.):
    c = line['at'] + off; box(*((u0, y0, c - w, u1, y1, c + w) if line['across'] else (c - w, y0, u0, c + w, y1, u1)), name, tint, bottom=True)
PANES = []
for l in PLAN['lines']:
    marks = sorted([(a, b, 0, WALL['arch'] if b - a > 3 else WALL['door'], 'open') for a, b in l['open']] + [(*g, 'glass') for g in l.get('glass', [])]); inside = 1 if l['at'] == 0 else -1
    for sgn in (-1, 1):
        p = l['from']
        for a, b, y0, y1, k in marks:
            strip(l, sgn, p, a, 0, 99)
            if y0 > 0: strip(l, sgn, a, b, 0, y0)
            strip(l, sgn, a, b, y1, 99); p = b
        strip(l, sgn, p, l['to'], 0, 99)
    for a, b, y0, y1, k in marks:
        m = (a + b) / 2; HERE = room(*((m, l['at'] + .4 * inside) if l['across'] else (l['at'] + .4 * inside, m))) or 'corridor'
        if k == 'open':
            reveal(l, a, b, y0, y1, (.55, .5, .44), 'oak')
            for off in (-1, 1):  # the frame on both sides
                t = (WALL['inner'] / 2 + .02) * off
                for u0, u1, q0, q1 in ((a - .07, a, 0, y1 + .07), (b, b + .07, 0, y1 + .07), (a, b, y1, y1 + .07)): bar(l, u0, u1, q0, q1, .018, (.95, .88, .8), 'oak', t)
        else:
            reveal(l, a, b, y0, y1, (.9, .9, .86), floor=True); w = .035
            for u0, u1, q0, q1 in ((a, a + .06, y0, y1), (b - .06, b, y0, y1), (a, b, y0, y0 + .06), (a, b, y1 - .06, y1), *[(a + (b - a) * i / (3 if b - a > 2.3 else 2) - .025, a + (b - a) * i / (3 if b - a > 2.3 else 2) + .025, y0, y1) for i in range(1, 3 if b - a > 2.3 else 2)], *([(a, b, y0 + (y1 - y0) * .68, y0 + (y1 - y0) * .68 + .045)] if y1 - y0 > 1 else [])): bar(l, u0, u1, q0, q1, w, FRAME)
            c = l['at'] - inside * .05; pa, pb = ((a, c), (b, c)) if l['across'] else ((c, a), (c, b)); pa, pb = (pa, pb) if (inside > 0) == l['across'] else (pb, pa); add([(pa[0], y0, pa[1]), (pb[0], y0, pb[1]), (pb[0], y1, pb[1]), (pa[0], y1, pa[1])], [(0, 1, 2, 3)], [(0, 0), (1, 0), (1, 1), (0, 1)], g='glass'); PANES.append((l, a, b, y0, y1, inside))
            if .5 < y0 < 1.5 and HERE != 'toilets' and AT == 'school':  # a radiator under it
                with Turn(*((m, l['at'] + inside * .24) if l['across'] else (l['at'] + inside * .24, m)), {(True, 1): 0, (True, -1): 180, (False, 1): 90, (False, -1): -90}[(l['across'], inside)]):
                    rw = min(1.5, b - a - .5); k_ = round(rw / .075)
                    for i in range(k_): x = -rw / 2 + (i + .5) * rw / k_; box(x - .027, .12, -.05, x + .027, .72, .05, 'plaster', (1.02, 1.0, .93), back=False)
                    pipe((-rw / 2 - .1, .18, 0), (rw / 2 + .1, .18, 0), .014, (.9, .9, .85), 'plaster', 5)
def leaf(room_, x, z, r, w, h=2.2):
    """An open door against the wall: hinge at x/z, it lies along `r`."""
    global HERE; HERE = room_
    with Turn(x, z, r):
        T_ = (1.25, 1.12, 1.0); box(0, .015, 0, w, h, .045, 'ply', T_); 
        for z_, s in ((.046, 1), (-.001, -1)):
            p = lambda x0, x1: ((x0, z_), (x1, z_)) if s > 0 else ((x1, z_), (x0, z_)); side(*p(w * .28, w * .72), 1.25, 1.85, 'plaster', (.12, .17, .24)); side(*p(.06, w - .06), .06, .3, 'metal', (.75, .72, .66)); side(*p(w - .13, w - .05), .95, 1.17, 'metal', (1.2, 1.15, 1.0))
        box(w - .16, 1.03, .045, w - .04, 1.055, .085, 'metal', (1.3, 1.25, 1.1), bottom=True)
if AT == 'school':
    for rm, x, z, r, w in (('classa', 2.42, 7.36, 0, 1.3), ('classa', 6.08, 7.4, 180, 1.3), ('classb', 10.92, 7.36, 0, 1.3), ('classb', 14.58, 7.4, 180, 1.3), ('lab', 19.62, 7.36, 0, 1.3), ('lab', 22.98, 7.4, 180, 1.3), ('library', 26.98, 7.4, 180, 1.2), ('library', 32.38, 7.4, 180, .85), ('library', 34.22, 7.36, 0, .85), ('gym', 5.38, 10.64, 180, .95), ('gym', 7.42, 10.6, 0, .95), ('store', 20.98, 10.64, 180, 1.3), ('toilets', 31.42, 10.6, 0, 1.2), ('canteen', 24.98, 14.14, 180, 1.0), ('music', 33.88, 14.94, 180, 1.2), ('canteen', 27.86, 19.58, 90, 1.4), ('gym', 12.86, 16.78, 90, .95), ('gym', 12.86, 18.82, -90, .95)): leaf(rm, x, z, r, w)
    # suspended pipes and rails, bases of the ceilings
    HERE = 'corridor'
    for x0, x1 in ((0.2, 18), (18, 35.8)): pipe((x0, 2.93, 7.75), (x1, 2.93, 7.75), .05, (.8, .78, .7)); pipe((x0, 2.98, 7.9), (x1, 2.98, 7.9), .025, (.85, .5, .4))
    HERE = 'store'; [pipe((18.7, 2.85, z), (27.8, 2.85, z), r_, c) for z, r_, c in ((13.2, .07, (.75, .72, .66)), (13.45, .05, (.8, .45, .35)), (12.95, .035, (.7, .75, .75)))]
    HERE = 'gym'; [box(.15, 4.85, z - .09, 12.9, 5.2, z + .09, 'metal', (.75, .82, .88), bottom=True) for z in (13, 15.6, 18.2, 20.8)]
    # lines on the floor of the gym
    def stroke(x0, z0, x1, z1, tint, y=.004): flat(x0, z0, x1, z1, y, 'plaster', tint)
    for x0, z0, x1, z1 in ((2.6, 11.3, 11.8, 11.36), (2.6, 22.1, 11.8, 22.16), (2.6, 11.3, 2.66, 22.1), (11.74, 11.3, 11.8, 22.1), (2.6, 16.7, 11.8, 16.76)): stroke(x0, z0, x1, z1, (1.15, 1.12, 1.05))
    for z0, z1 in ((11.36, 14.4), (19.0, 22.1)): stroke(5.7, z0, 5.75, z1, (.95, .3, .2)); stroke(8.65, z0, 8.7, z1, (.95, .3, .2)); stroke(5.7, z1 - .05 if z0 < 15 else z0, 8.7, z1 if z0 < 15 else z0 + .05, (.95, .3, .2))
    for i in range(40): a, b = i / 40 * math.tau, (i + 1) / 40 * math.tau; add([(7.2 + math.sin(t) * q, .005, 16.73 + math.cos(t) * q) for t, q in ((a, 1.5), (a, 1.56), (b, 1.56), (b, 1.5))], [(0, 1, 2, 3)], [at('plaster', .5, .5)] * 4, (1.15, 1.12, 1.05))

# ------------------------------------------------------------------ what never moves
DECOR = {p.stem: np.load(p) for p in (W / 'props/decor').glob('*.npz')}; decor = {}
def prop(kind, x, z, r, y=0., s=1.):
    q = DECOR[kind]; v, f = q['v'].copy(), q['f']; a = math.radians(r); c, k = math.cos(a), math.sin(a)
    for i, j in ((0, 2), (3, 5)): X, Z = v[:, i].copy(), v[:, j].copy(); v[:, i], v[:, j] = X * c + Z * k, -X * k + Z * c
    v[:, :3] *= s; v[:, 0] += x; v[:, 1] += y; v[:, 2] += z; decor.setdefault(HERE, []).append((v, f))
def shelfbox(w, d, h, tint=(1.35, 1.2, 1.05)):
    """Shelves full of books, seen from the front."""
    box(-w / 2, 0, -d / 2, -w / 2 + .04, h, d / 2, 'oak', tint); box(w / 2 - .04, 0, -d / 2, w / 2, h, d / 2, 'oak', tint); flat(-w / 2, -d / 2, w / 2, d / 2, h, 'oak', tint); rows = 5; ph = (h - .1) / rows
    for i in range(rows + 1): y = .06 + i * ph; box(-w / 2 + .04, y - .02, -d / 2, w / 2 - .04, y + .015, d / 2, 'oak', tint, bottom=i > 1, back=False)
    for s, e in zip(cuts(0, w - .08), cuts(0, w - .08)[1:]):
        for i in range(rows): y = .06 + i * ph + .012; u = R.uniform(0, max(0, 1 - (e - s) / M)); j = R.randrange(5); add([(-w / 2 + .04 + s, y, d / 2 - .07), (-w / 2 + .04 + e, y, d / 2 - .07), (-w / 2 + .04 + e, y + ph - .035, d / 2 - .07), (-w / 2 + .04 + s, y + ph - .035, d / 2 - .07)], [(0, 1, 2, 3)], [at('books', u, j / 5 + .008, 0), at('books', u + (e - s) / M, j / 5 + .008, 0), at('books', u + (e - s) / M, j / 5 + .197, 0), at('books', u, j / 5 + .197, 0)], (1.05, 1.0, .95))
def table(w, d, h, top='ply', tint=(1.1, 1.05, 1.0), leg=(.5, .52, .55)):
    box(-w / 2, h - .045, -d / 2, w / 2, h, d / 2, top, tint, bottom=True)
    for x in (-w / 2 + .07, w / 2 - .07):
        for z in (-d / 2 + .07, d / 2 - .07): pipe((x, 0, z), (x, h - .04, z), .02, leg)
        pipe((x, .16, -d / 2 + .07), (x, .16, d / 2 - .07), .013, leg, seg=4)
def piece(q):
    p, w, d, h = q['p'], q['w'], q['d'], q['h']; x, z, r, y = q['x'], q['z'], q['r'], q.get('y', 0)
    if p in DECOR: prop(p, x, z, r, y); return
    if AT != 'school':
        with Turn(x, z, r, y): own(p, x, z, w, d, h, r)
        return
    with Turn(x, z, r, y):
        f = d / 2
        if p == 'board': box(-w / 2, 0, -f, w / 2, h, f, 'oak', (1.4, 1.2, 1.05)); picture((-w / 2 + .06, f + .004), (w / 2 - .06, f + .004), .06, h - .06, BOARD, (1.25, 1.3, 1.25)); box(-w / 2, -.03, f, w / 2, .0, f + .1, 'oak', (1.4, 1.2, 1.05), bottom=True); [box(u, 0, f + .03, u + .08, .015, f + .045, 'plaster', (1.2, 1.2, 1.15)) for u in (-.9, -.2, .75)]; box(.3, 0, f + .02, .47, .05, f + .08, 'oak', (.9, .8, .8))
        elif p in ('worldmap', 'periodic'): picture((-w / 2, f), (w / 2, f), 0, h, MAP if p == 'worldmap' else TABLE, (1, .98, .92)); [pipe((-w / 2 - .03, yy, f), (w / 2 + .03, yy, f), .016, (1.2, 1.0, .8), 'oak', 5) for yy in (0, h)]
        elif p == 'posters': k = max(2, round(w / .85)); [picture((-w / 2 + i * w / k + .06, f), (-w / 2 + (i + 1) * w / k - .06, f), R.uniform(0, .06), h - R.uniform(0, .06), SHEET[(i + int(x)) % 4], (.95, .93, .88)) for i in range(k)]
        elif p == 'noticeboard':
            box(-w / 2, 0, -f, w / 2, h, f, 'oak', (1.3, 1.15, 1.0)); side((-w / 2 + .05, f + .003), (w / 2 - .05, f + .003), .05, h - .05, 'worn', (.95, .62, .36))
            for i in range(9): u, v_ = -w / 2 + .12 + (i % 5) * (w - .4) / 5 + R.uniform(0, .06), .12 + (i // 5) * .45 + R.uniform(0, .08); s_ = R.uniform(.2, .3); picture((u, f + .008), (u + s_ * .8, f + .008), v_, v_ + s_, SHEET[R.randrange(4)], (1, .98, .92))
        elif p == 'lab-bench':
            box(-w / 2 + .05, .08, -f + .06, w / 2 - .05, h - .04, f - .06, 'plaster', (.62, .75, .74)); box(-w / 2, h - .05, -f, w / 2, h, f, 'plaster', (.2, .22, .23), bottom=True); box(-w / 2 + .1, 0, -f + .12, w / 2 - .1, .08, f - .12, 'plaster', DARK)
            for s in (-1, 1):
                for i in range(5): u = -w / 2 + .1 + i * (w - .2) / 5; q0, q1 = ((u + .02, s * (f - .055)), (u + (w - .2) / 5 - .02, s * (f - .055))); side(*((q0, q1) if s > 0 else (q1, q0)), .14, h - .1, 'plaster', (.78, .9, .88)); box(u + .3, h - .2, s * (f - .05) - .008, u + .42, h - .185, s * (f - .05) + .008, 'metal', (1.1, 1.1, 1.1), bottom=True)
            for u in (-w / 2 + .35, w / 2 - .35): box(u - .2, h, -.17, u + .2, h + .012, .17, 'metal', (1.1, 1.12, 1.14), top=('metal', (.35, .36, .38))); pipe((u, h, -.2), (u, h + .28, -.2), .013, (1.2, 1.2, 1.2)); pipe((u, h + .28, -.2), (u, h + .28, -.04), .013, (1.2, 1.2, 1.2)); pipe((u, h + .28, -.04), (u, h + .2, -.04), .011, (1.2, 1.2, 1.2))
        elif p == 'fume-hood': box(-w / 2, 0, -f, w / 2, .85, f, 'plaster', (.62, .75, .74)); box(-w / 2, .85, -f, w / 2, .9, f, 'plaster', (.22, .24, .25)); box(-w / 2, 1.85, -f, w / 2, h, f, 'metal', (.95, 1.0, 1.0), bottom=True); [box(u, .9, -f, u + .06, 1.85, f, 'metal', (.95, 1.0, 1.0)) for u in (-w / 2, w / 2 - .06)]; side((-w / 2, -f + .02), (w / 2, -f + .02), .9, 1.85, 'whitetile', (.8, .9, .9)); [side((u + .02, f + .003), (u + w / 3 - .02, f + .003), .08, .78, 'plaster', (.78, .9, .88)) for u in (-w / 2, -w / 6, w / 6)]; pipe((0, h, 0), (0, 3.1, 0), .14, (.9, .92, .95), seg=10); shine((-w / 2 + .2, -f + .06), (w / 2 - .2, -f + .06), 1.76, 1.8, (.5, 1.2, .9))
        elif p in ('book-row',):
            for s in (0, 180):
                with Turn(0, 0, s):
                    with Turn(0, d / 4, 0): shelfbox(w, d / 2, h)
        elif p == 'book-wall': shelfbox(w, d, h)
        elif p == 'low-shelf': shelfbox(w, d, h * 2.1) if False else None; box(-w / 2, 0, -f, w / 2, h, f - .06, 'oak', (1.3, 1.1, .95)); [box(-w / 2 + i * w / 4 - .02, 0, -f, -w / 2 + i * w / 4 + .02, h, f, 'oak', (1.35, 1.2, 1.05)) for i in range(5)]; [box(-w / 2, yy, f - .3, w / 2, yy + .03, f, 'oak', (1.35, 1.2, 1.05), bottom=True) for yy in (.04, .46, h - .03)]; [picture((-w / 2 + i * w / 4 + .03, f - .05), (-w / 2 + (i + 1) * w / 4 - .03, f - .05), y0, y0 + .36, ('books', .1 * i, .2 * ((i + j) % 5) + .005, .1 * i + .37, .2 * ((i + j) % 5) + .19)) for i in range(4) for j, y0 in enumerate((.075, .495)) if (i + j) % 4 != 3]
        elif p in ('read-table', 'long-table', 'kitchen-table'): table(w, d, h, *(('oak', (1.5, 1.3, 1.15), (.4, .3, .25)) if p == 'read-table' else ('ply', (1.05, 1.0, .92)) if p == 'long-table' else ('metal', (1.25, 1.27, 1.3))))
        elif p in ('counter', 'desk-front'):
            c = ('oak', (1.45, 1.25, 1.1)) if p == 'desk-front' or HERE == 'library' else ('whitetile', (.9, .92, .86)); box(-w / 2, 0, -f, w / 2, h - .04, f - .05, *c); box(-w / 2 - .03, h - .05, -f, w / 2 + .03, h, f + .02, 'oak' if c[0] == 'oak' else 'metal', (1.5, 1.35, 1.2) if c[0] == 'oak' else (1.2, 1.22, 1.25), bottom=True); box(-w / 2, 0, f - .05, w / 2, .1, f - .03, 'plaster', DARK)
            if HERE == 'canteen': [pipe((-w / 2, .8 + .06 * i, f + .1 + .07 * i), (w / 2, .8 + .06 * i, f + .1 + .07 * i), .014, (1.2, 1.2, 1.2)) for i in range(0)]; [pipe((u, h, .1), (u, h + .45, .1), .015, (1.1, 1.1, 1.1)) for u in (-w / 2 + .1, 0, w / 2 - .1)]; box(-w / 2 + .05, h + .44, -.1, w / 2 - .05, h + .46, .28, 'metal', (1.0, 1.1, 1.15), bottom=True)
        elif p == 'lockers':
            k = round(w / .375); dw = w / k; box(-w / 2, .08, -f, w / 2, h, f - .012, 'metal', (.6, .85, .9), back=False); box(-w / 2, 0, -f, w / 2, .08, f - .05, 'plaster', DARK, back=False); side((-w / 2, f - .011), (w / 2, f - .011), .08, h, 'plaster', (.1, .13, .14))
            for i in range(k):
                u = -w / 2 + i * dw; fld = DOOR2 if (i * 7 + int(x)) % 11 == 3 else DOOR1; tn = R.uniform(.88, 1.1)
                if (i * 5 + int(x)) % 13 == 6:  # one that does not shut any more
                    a = .6; e = (u + .01 + math.cos(a) * (dw - .02), f + math.sin(a) * (dw - .02)); picture((u + .01, f), e, .1, h - .02, fld, (tn,) * 3); picture(e, (u + .01, f), .1, h - .02, fld, (tn * .6,) * 3)
                else: picture((u + .008, f), (u + dw - .008, f), .1, h - .02, fld, (tn,) * 3)
        elif p == 'trophies':
            box(-w / 2, 0, -f, w / 2, .5, f, 'oak', (1.35, 1.15, 1.0)); box(-w / 2, h - .1, -f, w / 2, h, f, 'oak', (1.35, 1.15, 1.0), bottom=True); side((-w / 2, -f + .02), (w / 2, -f + .02), .5, h - .1, 'oak', (.9, .75, .65)); [box(u, .5, -f, u + .05, h - .1, f, 'oak', (1.35, 1.15, 1.0)) for u in (-w / 2, -.025, w / 2 - .05)]; box(-w / 2, 1.12, -f, w / 2, 1.14, f - .04, 'plaster', (1.0, 1.1, 1.1), bottom=True)
            for i in range(9):
                u, yy = -w / 2 + .22 + (i % 5) * .44, .5 if i < 5 else 1.14; k = R.uniform(.8, 1.25); c = R.choice([(1.5, 1.05, .35), (1.3, 1.3, 1.35), (1.3, .75, .4)]); lathe([(.06 * k, 0), (.06 * k, .04), (.015, .07 * k), (.015, .15 * k), (.06 * k, .22 * k), (.075 * k, .33 * k), (.06 * k, .33 * k), (0, .2 * k)], (u + (.2 if i > 4 else 0), yy, 0), 'metal', c, 8)
            shine((-w / 2 + .1, f - .06), (w / 2 - .1, f - .06), h - .13, h - .105, (1.4, 1.1, .7))
        elif p == 'stand':
            for i in range(3): box(-w / 2, 0, -f + i * 0, w / 2, .4 * (3 - i), -f + (i + 1) * d / 3, 'ply', (1.0, .92, .85)) if False else box(-w / 2, 0, -f + i * d / 3, w / 2, .4 * (3 - i), -f + (i + 1) * d / 3, 'ply', (1.0, .9, .8), top=('ply', ((.75, 1.0, 1.05), (1.0, .85, .7), (.75, 1.0, 1.05))[i]))
        elif p == 'hoop':
            box(-w / 2, .0, .52, w / 2, h, .56, 'plaster', (1.15, 1.15, 1.12), bottom=True); [box(u0, v0, .562, u1, v1, .565, 'plaster', (1.0, .28, .2)) for u0, v0, u1, v1 in ((-.3, .2, .3, .235), (-.3, .6, .3, .635), (-.3, .2, -.265, .635), (.265, .2, .3, .635), (-w / 2, 0, w / 2, .04), (-w / 2, h - .04, w / 2, h), (-w / 2, 0, -w / 2 + .04, h), (w / 2 - .04, 0, w / 2, h))]
            [pipe((u, .3, 0), (u, .3, .52), .025, (.7, .72, .75)) for u in (-.35, .35)]; [pipe((u, 1.0, 0), (u, .4, .52), .02, (.7, .72, .75)) for u in (-.35, .35)]; ring = [(math.sin(a) * .23, .2, .82 + math.cos(a) * .23) for a in np.linspace(0, math.tau, 13)]; [pipe(a, b, .013, (1.4, .5, .2), seg=5) for a, b in zip(ring, ring[1:])]; pipe((0, .2, .56), (0, .2, .6), .03, (1.4, .5, .2)); [pipe(ring[i], (ring[i][0] * .55, -.2, .82 + (ring[i][2] - .82) * .55), .006, (1.2, 1.2, 1.15), 'plaster', 3) for i in range(12)]
        elif p == 'mats': [box(-w / 2 + R.uniform(-.03, .03), i * .14, -f + R.uniform(-.03, .03), w / 2 + R.uniform(-.03, .03), i * .14 + .13, f, 'plaster', ((.3, .5, .85), (.9, .4, .3))[i % 2]) for i in range(4)]
        elif p == 'wall-bars': [box(u - .03, 0, -f, u + .03, h, f, 'oak', (1.5, 1.3, 1.1)) for u in (-w / 2, 0, w / 2)]; [pipe((-w / 2, .2 + i * .17, f - .03), (w / 2, .2 + i * .17, f - .03), .018, (1.5, 1.3, 1.1), 'oak', 5) for i in range(14)]
        elif p == 'pillar': box(-w / 2, 0, -f, w / 2, 1.1, f, 'oak', (1.45, 1.3, 1.15)); box(-w / 2, 1.1, -f, w / 2, h, f, 'plaster', (.95, .88, .72)); box(-w / 2 - .02, 0, -f - .02, w / 2 + .02, .12, f + .02, 'plaster', DARK)
        elif p == 'boiler': lathe([(.36, .1), (.36, 1.55), (.3, 1.66), (.1, 1.72), (0, 1.72)], (0, 0, 0), 'metal', (.95, .9, .8), 16); pipe((0, 1.7, 0), (0, 2.85, 0), .05, (.8, .45, .35)); pipe((.2, 1.6, 0), (.2, 2.85, 0), .035, (.7, .75, .75)); [pipe((u, 0, .1), (u, .12, .1), .03) for u in (-.25, .25)]; box(-.14, .5, .3, .14, .85, .4, 'metal', (.5, .52, .55)); lathe([(.05, 0), (.05, .02), (0, .02)], (0, 0, 0), 'plaster', (1, 1, 1), 8); shine((-.08, .41), (-.04, .41), .74, .78, (1.6, .25, .1))
        elif p == 'vending': box(-w / 2, .05, -f, w / 2, h, f - .01, 'metal', (.75, .25, .22)); picture((-w / 2, f), (w / 2, f), .05, h, VEND, (1.1, 1.1, 1.1)); shine((-w / 2 + .06, f + .006), (w / 2 - .32, f + .006), h - .14, h - .1, (.9, 1.3, 1.6)); shine((w / 2 - .22, f + .006), (w / 2 - .08, f + .006), 1.32, 1.4, (.3, 1.4, .8))
        elif p == 'menu': box(-w / 2, 0, -f, w / 2, h, f, 'oak', (1.3, 1.15, 1.0)); side((-w / 2 + .05, f + .003), (w / 2 - .05, f + .003), .05, h - .05, 'plaster', (.12, .14, .14)); [box(-w / 2 + .15, h - .2 - i * .12, f + .004, -w / 2 + .15 + R.uniform(.5, 1.1), h - .17 - i * .12, f + .006, 'plaster', (1.1, 1.1, 1.0)) for i in range(5)]
        elif p == 'stall': box(-w / 2, .14, -f, w / 2, h, f, 'plaster', (.45, .7, .72), bottom=True); [pipe((u, 0, 0), (u, .14, 0), .02) for u in (-w / 2 + .1, w / 2 - .06)]; box(-w / 2 - .02, .0, -.035, -w / 2 + .02, 2.1, .035, 'metal', (1, 1, 1)) if False else None
        elif p == 'wc': lathe([(.0, 0), (.12, 0), (.11, .15), (.19, .36), (.2, .4), (.15, .41), (.1, .3), (0, .28)], (0, 0, .08), 'plaster', (1.18, 1.18, 1.15), 12); box(-.2, .4, -f, .2, .78, -f + .19, 'plaster', (1.18, 1.18, 1.15), bottom=True); box(-.03, .6, -f + .19, .03, .63, -f + .21, 'metal', (1.2, 1.2, 1.2))
        elif p == 'sinks': [(box(u - .27, h - .16, -f, u + .27, h, f, 'plaster', (1.18, 1.18, 1.15), top=('plaster', (.95, .97, .97)), bottom=True), lathe([(.17, 0), (.12, -.06), (0, -.09)], (u, h + .004, .04), 'plaster', (.7, .74, .74), 10), pipe((u, h, -f + .06), (u, h + .16, -f + .06), .014, (1.2, 1.2, 1.2)), pipe((u, h + .16, -f + .06), (u, h + .13, -f + .2), .012, (1.2, 1.2, 1.2)), pipe((u, 0, -f + .1), (u, h - .16, -f + .1), .025, (.9, .9, .9))) for u in (-1.05, -.35, .35, 1.05)]
        elif p == 'mirror': box(-w / 2, 0, -f, w / 2, h, f, 'metal', (.9, 1.0, 1.05)); side((-w / 2 + .03, f + .003), (w / 2 - .03, f + .003), .03, h - .03, 'plaster', (.42, .52, .56))
        elif p == 'piano':
            c = (.55, .42, .36); box(-w / 2, 0, -f, w / 2, h, -f + .3, 'oak', c); box(-w / 2, .55, -f + .3, w / 2, .72, f, 'oak', c, bottom=True); [box(u, 0, f - .12, u + .1, .55, f - .02, 'oak', c) for u in (-w / 2, w / 2 - .1)]; box(-w / 2 + .1, .72, f - .2, w / 2 - .1, .735, f - .03, 'plaster', (1.2, 1.18, 1.08)); k = 36
            [box(-w / 2 + .1 + (i + .68) * (w - .2) / k, .735, f - .2, -w / 2 + .1 + (i + 1.2) * (w - .2) / k, .75, f - .1, 'plaster', (.08, .08, .09), back=False) for i in range(k - 1) if i % 7 not in (2, 6)]; box(-.3, .95, -f + .3, .3, 1.2, -f + .33, 'oak', (.7, .55, .45)); side((-.12, -f + .335), (.12, -f + .335), .97, 1.18, 'plaster', (1.15, 1.12, 1.0)); box(-w / 2 - .02, h, -f, w / 2 + .02, h + .03, -f + .32, 'oak', c)
        elif p == 'podium': box(-w / 2 + .05, 0, -f + .05, w / 2 - .05, h - .1, f - .05, 'oak', (1.4, 1.2, 1.05)); box(-w / 2, h - .1, -f, w / 2, h, f, 'oak', (1.5, 1.3, 1.1), bottom=True)
        else: raise SystemExit(f'nobody knows how {p} looks')
for q in PLAN['fixed']: HERE = room(q['x'], q['z']); piece(q)
if AT != 'school': about()
# what lies about on the shelves and desks
if AT == 'school':
    HERE = 'store'
    for i, (x, z, r_) in enumerate(((23.5, 10.95, 0), (24.5, 10.95, 0), (25.5, 10.95, 0), (26.5, 10.95, 0), (19, 12.6, 90), (19, 11.6, 90))):
        for j, y in enumerate((.43, .92, 1.41)):
            if (i * 3 + j) % 4 != 1: prop('jerrycan' if (i + j) % 5 == 2 else 'box', x + (R.uniform(-.12, .12) if r_ == 0 else 0), z + (R.uniform(-.12, .12) if r_ else 0), r_ + R.uniform(-20, 110), y, R.uniform(.8, .98))
    HERE = 'hall'; prop('television-old', 15.1, 19.3, 180, 1.08); HERE = 'music'; prop('dartboard', 35.84, 17.6, -90, 0, .01) if False else None; HERE = 'classb'

# ------------------------------------------------------------------ lamps: x, z, length, along x, tone, power, whether it flickers; dead tubes hang there too
if AT == 'school':
    LAMPS = [('corridor', 4.2, 9, 1.5, 1, (1, .93, .78), 46, 0), ('corridor', 11.4, 9, 1.5, 1, 0, 0, 0), ('corridor', 16.2, 9, 1.5, 1, (.8, .95, 1), 44, 1), ('corridor', 23.6, 9, 1.5, 1, (1, .93, .78), 46, 0), ('corridor', 29, 9, 1.5, 1, 0, 0, 0), ('corridor', 33.6, 9, 1.5, 1, (.8, .95, 1), 38, 1),
             ('classa', 3, 3.6, 1.5, 1, 0, 0, 0), ('classa', 6.2, 5.4, 1.5, 1, (1, .9, .72), 26, 0), ('classa', 6.2, 1.9, 1.5, 1, 0, 0, 0), ('classb', 11.2, 5.4, 1.5, 1, (.78, .95, 1), 26, 1), ('classb', 14.4, 3.6, 1.5, 1, (1, .9, .72), 20, 0), ('lab', 19.6, 3.6, 1.5, 1, (.62, 1, .86), 30, 0), ('lab', 23.2, 3.6, 1.5, 1, (.7, 1, .9), 30, 1),
             ('toilets', 30.4, 12.2, 1.2, 1, (.75, .95, 1), 32, 1), ('toilets', 34, 12.4, 1.2, 1, (.85, .97, 1), 24, 0), ('store', 21.8, 12.2, 1.2, 1, (1, .85, .6), 26, 0), ('store', 26, 12.4, 1.2, 1, 0, 0, 0), ('canteen', 22.4, 20, 1.5, 1, (1, .86, .62), 40, 0), ('canteen', 25.8, 20, 1.5, 1, 0, 0, 0), ('canteen', 21.6, 14.9, 1.2, 1, (1, .9, .75), 26, 1), ('hall', 15.75, 16.6, 1.5, 0, (1, .86, .62), 58, 0), ('hall', 15.75, 11.8, 1.5, 0, 0, 0, 0)]
    HANG = [('gym', 4.6, 14.3, 4.5, (1, .88, .66), 130), ('gym', 9.8, 14.3, 4.5, 0, 0), ('gym', 4.6, 19.5, 4.5, 0, 0), ('gym', 9.8, 19.5, 4.5, (1, .88, .66), 130), ('library', 29.45, 5.6, 2.35, (1, .76, .46), 60), ('library', 31.75, 1.6, 2.35, (1, .76, .46), 40), ('library', 35.1, 2.75, 1.75, (1, .74, .42), 18), ('music', 32, 19.4, 2.35, (1, .74, .46), 70), ('music', 30.2, 16.6, 2.35, (1, .74, .46), 40)]
suns = []
def lamp(kind, x, y, z, tone, power, flick, size=.2, along=None):
    d = bpy.data.lights.new('l', kind); d.energy = power; d.color = tone
    if kind == 'AREA': d.shape = 'RECTANGLE'; d.size, d.size_y = (along[0], .16) if along[1] else (.16, along[0])
    else: d.shadow_soft_size = size
    o = bpy.data.objects.new('l', d); scene.collection.objects.link(o); o.location = (x, -z, y); suns.append((o, flick)); return o
for rm, x, z, L, ax, tone, power, flick in LAMPS:
    HERE = rm; h = high(rm); a, b = (L / 2, .11) if ax else (.11, L / 2); box(x - a, h - .09, z - b, x + a, h - .02, z + b, 'plaster', (1.1, 1.1, 1.06), bottom=True); a, b = a - .04, b - .03; c = tuple(v * 1.6 for v in tone) if tone else (.12, .13, .14)
    glow([(x - a, h - .092, z - b), (x + a, h - .092, z - b), (x + a, h - .092, z + b), (x - a, h - .092, z + b)], c, float(flick))
    if tone: lamp('AREA', x, h - .1, z, tone, power, flick, along=(L - .1, ax))
if AT != 'school': lights()
else:
    for rm, x, z, y, tone, power in HANG:
        HERE = rm; pipe((x, y + .22, z), (x, high(rm), z), .008, (.3, .3, .3), seg=4); lathe([(.24, 0), (.2, .1), (.07, .2), (.04, .25), (0, .25)], (x, y, z), 'metal', (.45, .55, .5) if rm == 'gym' else (.75, .5, .3), 14); lathe([(0, .19), (.06, .17), (.18, .08), (.225, 0)], (x, y, z), 'plaster', (1.1, 1.05, .95), 14)
        r_ = .06; c = tuple(v * 1.7 for v in tone) if tone else (.1, .1, .1); [glow([(x + sx * r_, y + .04, z + sz * r_) for sx, sz in q], c) for q in (((-1, -1), (1, -1), (1, 1), (-1, 1)),)]
        if tone: lamp('POINT', x, y - .03, z, tone, power * .55, 0, .07)
# green signs over the ways out, and what shines by itself
for x, z, r_ in SIGNS if AT != 'school' else ((15.75, 22.8, 180), (6.8, 7.64, 0), (31, 10.36, 180), (0.17, 9, 90), (35.83, 9, -90)):
    HERE = room(x, z)
    with Turn(x, z, r_, 2.72): box(-.2, -.08, -.02, .2, .08, .03, 'plaster', (.15, .3, .2), bottom=True); shine((-.18, .034), (.18, .034), -.06, .06, (.15, 1.25, .55)); shine((-.05, .037), (.04, .037), -.03, .03, (1.2, 1.5, 1.3))
    lamp('POINT', x + math.sin(math.radians(r_)) * .12, 2.68, z + math.cos(math.radians(r_)) * .12, (.2, 1, .5), 2.2, 0, .05)
if AT == 'school': lamp('POINT', 19.7, 1.3, 21.05, (.6, .9, 1), 11, 0, .25); lamp('POINT', 30.2, 1.35, 8.35, (1, .8, .5), 4, 0, .2); lamp('POINT', 17.7, 1.35, 13.2, (1, .8, .5), 4, 0, .2); lamp('POINT', 24.6, 1.6, 2.2, (.5, 1, .85), 5, 0, .1)

# ------------------------------------------------------------------ to Blender
def material(path, tinted=True):
    m = bpy.data.materials.new('m'); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = .85; b.inputs['Specular IOR Level'].default_value = 0; t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(str(path), check_existing=True); u = nt.nodes.new('ShaderNodeUVMap'); u.uv_map = 'UVMap'; L = nt.links.new; L(u.outputs[0], t.inputs[0])
    if not tinted: L(t.outputs[0], b.inputs['Base Color']); return m
    a = nt.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'tint'; x = nt.nodes.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = 1; L(t.outputs[0], x.inputs[6]); L(a.outputs[0], x.inputs[7]); L(x.outputs[2], b.inputs['Base Color']); return m
SIZE, SAMPLES = (2048, 128) if '--fast' not in sys.argv else (1024, 24)
def pack():
    """A rectangle for every patch, sized by its metres: big ones finely, small ones with a few points; long rows, the high ones first."""
    lo, hi = 2., 80.
    def lay(q):
        size = []
        for w, h in PATCH: k = q if w * h > .6 else q * .6 if w * h > .06 else q * .35; size.append((max(2, math.ceil(w * k)), max(2, math.ceil(h * k))))
        turned = [h > w for w, h in size]; box_ = [(max(p), min(p)) for p in size]; out = [None] * len(size); x = y = row = 0
        for i in sorted(range(len(size)), key=lambda i: (-box_[i][1], -box_[i][0])):
            w, h = box_[i][0] + 2, box_[i][1] + 2
            if w > SIZE: return None
            if x + w > SIZE: x, y, row = 0, y + row, 0
            row = max(row, h)
            if y + h > SIZE: return None
            out[i] = (x + 1, y + 1, *box_[i], turned[i]); x += w
        return out
    for _ in range(14):
        m = (lo + hi) / 2
        if lay(m): lo = m
        else: hi = m
    print('light:', round(lo, 1), 'points a metre,', len(PATCH), 'patches'); return lay(lo)
PLACE = pack()
def spot(part):
    i, l = part[5]; x, y, w, h, t = PLACE[i]; a, b = (l[:, 1], l[:, 0]) if t else (l[:, 0], l[:, 1]); return np.stack([(x + a * w) / SIZE, 1 - (y + b * h) / SIZE], 1)
SHELL, DEC = material(W / 'tiles.png'), material(W / 'props/decor.png', False); shell, still = {}, {}
def emit(): m = bpy.data.materials.new('glow'); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']; a = nt.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'tint'; nt.links.new(a.outputs[0], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = 1; b.inputs['Base Color'].default_value = (0, 0, 0, 1); return m
for g, parts in groups.items():
    v = np.concatenate([p[0] for p in parts]); uv = np.concatenate([p[2] for p in parts]); tint = np.concatenate([p[3] for p in parts]); lit = np.concatenate([spot(p) for p in parts]); f, sm, o = [], [], 0
    for p in parts: f += [tuple(int(i) + o for i in q) for q in p[1]]; sm += [p[4]] * len(p[1]); o += len(p[0])
    me = bpy.data.meshes.new(g); me.from_pydata(v.tolist(), [], f); idx = np.empty(len(me.loops), int); me.loops.foreach_get('vertex_index', idx); me.uv_layers.new(name='UVMap').data.foreach_set('uv', uv[idx].ravel()); me.uv_layers.new(name='light').data.foreach_set('uv', lit[idx].ravel()); c = me.color_attributes.new('tint', 'FLOAT_COLOR', 'CORNER'); c.data.foreach_set('color', np.concatenate([tint[idx], np.ones((len(idx), 1))], 1).ravel()); me.polygons.foreach_set('use_smooth', sm)
    me.materials.append(SHELL if g not in ('glow', 'glass') else emit()); ob = bpy.data.objects.new(g, me); scene.collection.objects.link(ob); shell[g] = ob
for g, parts in decor.items():
    V, F, o = [], [], 0
    for v, f in parts: V.append(v); F.append(f.reshape(-1, 3) + o); o += len(v)
    V, F = np.concatenate(V), np.concatenate(F); me = bpy.data.meshes.new(g + '+'); me.from_pydata(np.stack([V[:, 0], -V[:, 2], V[:, 1]], 1).tolist(), [], F.tolist()); me.uv_layers.new(name='UVMap').data.foreach_set('uv', np.stack([V[F.ravel(), 6], 1 - V[F.ravel(), 7]], 1).ravel()); me.materials.append(DEC); me.polygons.foreach_set('use_smooth', [True] * len(F)); ob = bpy.data.objects.new(g + '+', me); scene.collection.objects.link(ob); still[g] = (ob, V, F)
tri = lambda o: sum(len(p.vertices) - 2 for p in o.data.polygons)
print('triangles', {g: tri(o) for g, o in shell.items()}, 'still', {g: len(q[2]) for g, q in still.items()}, 'all', sum(map(tri, shell.values())) + sum(len(q[2]) for q in still.values()))
shell['glass'].hide_render = MODE == 'bake'

# ------------------------------------------------------------------ night
wd = bpy.data.worlds.new('w'); scene.world = wd; wd.use_nodes = True; bg = wd.node_tree.nodes['Background']; bg.inputs[0].default_value = (.16, .27, .52, 1); bg.inputs[1].default_value = .9 if AT == 'school' else SKY
moon = bpy.data.lights.new('moon', 'SUN'); moon.energy = 7.5 if AT == 'school' else MOONLIGHT; moon.color = (.55, .74, 1); moon.angle = math.radians(1.2); mo = bpy.data.objects.new('moon', moon); scene.collection.objects.link(mo); mo.rotation_euler = Vector(MOON if AT != 'school' else (.4, -1.0, -.7)).to_track_quat('-Z', 'Y').to_euler(); suns.append((mo, 0))
if AT == 'school':
    lamp('POINT', 15.6, 4.6, 28.2, (1, .62, .28), 900, 0, .2)  # the lamp in the street, in front of the entrance
    lamp('POINT', 24.5, 4.4, 28.5, (1, .62, .28), 420, 0, .2)
scene.render.engine = 'CYCLES'; scene.cycles.device = 'CPU'; scene.cycles.use_denoising = True; scene.cycles.max_bounces = 5; scene.cycles.diffuse_bounces = 4; scene.cycles.sample_clamp_indirect = 3; scene.view_settings.view_transform = 'Standard'
if MODE == 'preview':
    a = sys.argv[4:]; e, t = [float(v) for v in a[:3]], [float(v) for v in a[3:6]]; name = a[6] if len(a) > 6 else 'view'; m = shell['glass'].data.materials[0]; m.node_tree.nodes['Principled BSDF'].inputs['Alpha'].default_value = 0
    if 'things' in a:
        TM = material(W / 'props/things.png', False)
        for s in PLAN['spots']:
            if R.random() > .75: continue
            q = np.load(W / f"props/things/{R.choice(s['k'])}.npz"); v, f = q['v'], q['f']; me = bpy.data.meshes.new('t'); me.from_pydata(np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1).tolist(), [], f.reshape(-1, 3).tolist()); me.uv_layers.new(name='UVMap').data.foreach_set('uv', np.stack([v[f, 6], 1 - v[f, 7]], 1).ravel()); me.materials.append(TM); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); o = bpy.data.objects.new('t', me); scene.collection.objects.link(o); o.location = (s['x'], -s['z'], 0); o.rotation_euler[2] = math.radians(s['r'])
    c = bpy.data.cameras.new('c'); c.lens_unit = 'FOV'; c.angle = math.radians(float(a[7]) if len(a) > 7 else 90); co = bpy.data.objects.new('c', c); scene.collection.objects.link(co); scene.camera = co; co.location = (e[0], -e[2], e[1]); co.rotation_euler = Vector((t[0] - e[0], -(t[2] - e[2]), t[1] - e[1])).to_track_quat('-Z', 'Y').to_euler(); c.clip_start = .05
    scene.render.resolution_x, scene.render.resolution_y = 960, 444; scene.cycles.samples = 24; scene.render.filepath = str(W / f'{name}.png'); bpy.ops.render.render(write_still=True); print('done', name, round(time.time() - t0), 's'); sys.exit()

# ------------------------------------------------------------------ the light, twice: all that shines all the time, and what flickers
obs = [o for g, o in shell.items() if g not in ('glow', 'glass')]
def numbers(o):
    """Plain numbers for `finish.py`: a point a corner, equal ones shared: x y z | picture | light | tint | normal."""
    me = o.data; me.calc_loop_triangles(); n = len(me.loops); idx = np.empty(n, int); me.loops.foreach_get('vertex_index', idx); co = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)[idx]; cols = [np.stack([co[:, 0], co[:, 2], -co[:, 1]], 1)]
    for l in ('UVMap', 'light') if 'light' in me.uv_layers else ('UVMap', 'UVMap'): a = np.zeros(n * 2); me.uv_layers[l].data.foreach_get('uv', a); cols.append(a.reshape(-1, 2))
    a = np.empty(n * 4); me.color_attributes['tint'].data.foreach_get('color', a); cols.append(a.reshape(-1, 4)[:, :3]); nv = np.empty(n * 3); me.corner_normals.foreach_get('vector', nv); nv = nv.reshape(-1, 3); cols.append(np.stack([nv[:, 0], nv[:, 2], -nv[:, 1]], 1))
    rows = np.concatenate(cols, 1); key = np.round(rows * np.array([2000] * 3 + [16384] * 4 + [200] * 3 + [40] * 3)).astype(np.int64); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); tri = np.empty(len(me.loop_triangles) * 3, int); me.loop_triangles.foreach_get('loops', tri); return rows[first], inv.ravel()[tri]
out = {}
for g, o in shell.items(): out[g + '_v'], out[g + '_f'] = numbers(o)
def joined(list_):
    c_ = []
    for o in list_: c = o.copy(); c.data = o.data.copy(); scene.collection.objects.link(c); c_.append(c)
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in c_]; bpy.context.view_layer.objects.active = c_[0]; bpy.ops.object.join(); return bpy.context.view_layer.objects.active
whole = joined(obs); keep = [q[0] for q in still.values()]; props = joined(keep); order = [len(o.data.vertices) for o in keep]; props.data.color_attributes.new('baked', 'FLOAT_COLOR', 'POINT'); props.data.color_attributes.active_color = props.data.color_attributes['baked']
for o in obs + keep: o.hide_render = True
im = bpy.data.images.new('light', SIZE, SIZE, float_buffer=True); nt = SHELL.node_tree; t = nt.nodes.new('ShaderNodeTexImage'); t.image = im; u = nt.nodes.new('ShaderNodeUVMap'); u.uv_map = 'light'; nt.links.new(u.outputs[0], t.inputs[0]); nt.nodes.active = t; whole.data.uv_layers['light'].active = True; shell['glow'].hide_render = True
sky = bg.inputs[1].default_value
for name, which in (('steady', 0), ('flicker', 1)):
    for o, fl in suns: o.hide_render = fl != which
    for o in bpy.data.objects:
        if o.type == 'LIGHT' and not any(o == q for q, _ in suns): o.hide_render = which == 1
    bg.inputs[1].default_value = sky if which == 0 else 0; scene.cycles.samples = SAMPLES if which == 0 else SAMPLES * 2 // 3; s = time.time(); scene.render.bake.use_pass_color = False
    bpy.ops.object.select_all(action='DESELECT'); whole.select_set(True); bpy.context.view_layer.objects.active = whole; bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=1, margin_type='EXTEND', use_clear=True, target='IMAGE_TEXTURES')
    px = np.empty(SIZE * SIZE * 4, np.float32); im.pixels.foreach_get(px); L = px.reshape(SIZE, SIZE, 4)[::-1, :, :3]; np.save(W / f'{name}.npy', L.astype(np.float16)); print(name, 'baked in', round(time.time() - s), 's; percentiles', np.percentile(L, (25, 50, 75, 90, 99, 99.9)).round(3), flush=True)
    scene.cycles.samples = SAMPLES * 4; bpy.ops.object.select_all(action='DESELECT'); props.select_set(True); bpy.context.view_layer.objects.active = props; bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, use_clear=True, target='VERTEX_COLORS')
    c = np.empty(len(props.data.vertices) * 4, np.float32); props.data.color_attributes['baked'].data.foreach_get('color', c); out['still_' + name] = c.reshape(-1, 4)[:, :3]; print('still', np.percentile(out['still_' + name], (25, 50, 75, 90, 99)).round(3), round(time.time() - t0), 's', flush=True)
o_ = 0
for (g, (ob, V, F)) in still.items(): out[g + '+_v'], out[g + '+_f'] = V, F.ravel(); out[g + '+_a'] = np.arange(o_, o_ + len(V)); o_ += len(V)
np.savez(W / 'school.npz', patches=np.array(PLACE, float), **out); print('done', round(time.time() - t0), 's')
