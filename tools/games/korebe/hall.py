"""
Körebe, step 3: the palace hall from the pieces, with its light baked for day and evening (docs/KOREBE.md).
  python tools/games/korebe/hall.py <work folder> <repository> [preview|bake]
The numbers of the floor plan are those of `engine/hall.ts` (read from there). Blender: x right, y into the hall's back, z up; the game: x, z = -y.
"""
import bpy, bmesh, json, math, re, sys, time
import numpy as np
from mathutils import Matrix, Vector
W, REPO, MODE = sys.argv[1], sys.argv[2], (sys.argv[3] if len(sys.argv) > 3 else 'preview')
t0 = time.time()
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
A = json.load(open(f'{W}/atlas.json')); RECT = A['rect']; PZ = np.load(f'{W}/pieces.npz')
src = open(f'{REPO}/src/features/games/games/korebe/engine/hall.ts').read()
rounds = [tuple(float(v) for v in m) for m in re.findall(r'\{ x: (-?[\d.]+), z: (-?[\d.]+), r: ([\d.]+) \}', src)]
FOUNTAIN, COLUMNS, TABLES = rounds[0], rounds[1:5], rounds[5:7]
CARPETS = [tuple(float(v) for v in m) for m in re.findall(r'\{ x: (-?[\d.]+), z: (-?[\d.]+), w: ([\d.]+), d: ([\d.]+) \}', src)]
HX, HZ, HT = 7.0, 5.0, 4.25
assert len(CARPETS) == 4 and FOUNTAIN[2] == 1.05

def material(name, picture=None, color=(.8, .8, .8), glow=0, tint=None):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = .8; b.inputs['Specular IOR Level'].default_value = 0
    if picture:
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = picture; u = nt.nodes.new('ShaderNodeUVMap'); u.uv_map = 'UVMap'; nt.links.new(u.outputs[0], t.inputs[0]); nt.links.new(t.outputs[0], b.inputs['Base Color'])
        if tint: mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1; mx.inputs[7].default_value = (*tint, 1); nt.links.new(t.outputs[0], mx.inputs[6]); nt.links.new(mx.outputs[2], b.inputs['Base Color'])
        if glow: nt.links.new(t.outputs[0], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = glow
    else: b.inputs['Base Color'].default_value = (*color, 1)
    return m
FLOOR_TINT = (.52, .3, .17)  # the same number is in `view/hall.ts`
ATLAS = bpy.data.images.load(f'{W}/atlas.png')
M = dict(atlas=material('atlas', ATLAS), pane=material('pane', ATLAS, glow=1.0), floor=material('floor', bpy.data.images.load(f'{REPO}/assets/games/textures/parquet.jpg'), tint=FLOOR_TINT), water=material('water', color=(.1, .3, .33)), block=material('block', color=(.75, .62, .45)))

groups = {}
def add(group, v, f, uv, mat='atlas', smooth=False):
    """Collects triangles and quads: v = points, uv = one pair a point."""
    groups.setdefault((group, mat, smooth), []).append((np.asarray(v, float), [tuple(q) for q in f], np.asarray(uv, float)))
def at(name, u, v):
    """A place in a piece's picture: 0..1 from the left and from below."""
    x0, y0, x1, y1 = RECT[name]['at']; return (x0 + (x1 - x0) * u, y0 + (y1 - y0) * v)
def turn(v, yaw, to):
    c, s = math.cos(yaw), math.sin(yaw); v = np.asarray(v, float); return np.stack([v[:, 0] * c - v[:, 1] * s + to[0], v[:, 0] * s + v[:, 1] * c + to[1], v[:, 2] + to[2]], 1)

def piece(group, name, to, size, yaw=0, mirror=False, deep=None, cut=None, mesh=None):
    """A piece of the set: `to` = middle of its lower edge at its back, `size` = width, height; `deep` = depth in metres."""
    v = PZ[f'{mesh or name}_v'].astype(float); f = PZ[f'{mesh or name}_f']; b = RECT[name]['box']
    uv = np.array([at(name, np.clip((p[0] - b[0]) / (b[2] - b[0]), .003, .997), np.clip((p[2] - b[1]) / (b[3] - b[1]), .003, .997)) for p in v])
    if cut is not None:
        c = v[f].mean(1)[:, [0, 2]]; keep = np.ones(len(f), bool)
        poly = np.array(cut); inside = np.ones(len(f), bool)
        for i in range(len(poly)):
            p, q = poly[i], poly[(i + 1) % len(poly)]; inside &= ((q[0] - p[0]) * (c[:, 1] - p[1]) - (q[1] - p[1]) * (c[:, 0] - p[0])) * SIGN(poly) > 0
        f = f[~inside]
    mid = (b[0] + b[2]) / 2; back = v[:, 1].max(); w = np.empty_like(v)
    sx, sz = size[0] / (b[2] - b[0]), size[1] / (b[3] - b[1]); sy = deep / (back - v[:, 1].min()) if deep else (sx + sz) / 2
    w[:, 0] = (v[:, 0] - mid) * sx * (-1 if mirror else 1); w[:, 1] = (v[:, 1] - back) * sy; w[:, 2] = (v[:, 2] - b[1]) * sz
    if mirror: f = f[:, ::-1]
    add(group, turn(w, yaw, to), f, uv, smooth=True)
    return lambda x, z, y=0: turn([[(x - mid) * sx * (-1 if mirror else 1), (y - back) * sy, (z - b[1]) * sz]], yaw, to)[0]
def SIGN(poly): return 1 if sum(poly[i][0] * poly[(i + 1) % len(poly)][1] - poly[(i + 1) % len(poly)][0] * poly[i][1] for i in range(len(poly))) > 0 else -1

def quad(group, p, name, r=(0, 0, 1, 1), mat='atlas', cuts=(1, 1)):
    """p = lower left, lower right, upper right, upper left as seen from its front."""
    p = np.asarray(p, float); n, m = cuts; v = []; uv = []; f = []
    for j in range(m + 1):
        for i in range(n + 1):
            s, t = i / n, j / m; v.append((p[0] * (1 - s) + p[1] * s) * (1 - t) + (p[3] * (1 - s) + p[2] * s) * t); uv.append(at(name, r[0] + (r[2] - r[0]) * s, r[1] + (r[3] - r[1]) * t))
    for j in range(m):
        for i in range(n): k = j * (n + 1) + i; f.append((k, k + 1, k + n + 2, k + n + 1))
    add(group, v, f, uv, mat)
def box(group, lo, hi, faces, yaw=0, to=(0, 0, 0)):
    """faces: which side has which picture, e.g. {'front': ('red', rect)}"""
    (x0, y0, z0), (x1, y1, z1) = lo, hi
    P = dict(front=[(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)], back=[(x1, y1, z0), (x0, y1, z0), (x0, y1, z1), (x1, y1, z1)], left=[(x0, y1, z0), (x0, y0, z0), (x0, y0, z1), (x0, y1, z1)], right=[(x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1)], top=[(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)])
    for side, pic in faces.items():
        name, r = pic if isinstance(pic, tuple) else (pic, (0.02, .02, .98, .98)); quad(group, turn(P[side], yaw, to), name, r)
def lathe(group, profile, to, name, r=(.05, .05, .95, .95), n=16, half=False, sx=1.0):
    """A turned shape. The picture goes round it twice (mirrored, so that it closes); `half`: only the side the camera sees."""
    pts = np.array(profile, float); ln = np.append(0, np.cumsum(np.hypot(*np.diff(pts, axis=0).T))); ln /= ln[-1]; v = []; uv = []; f = []
    m = n // 2 if half else n
    for i in range(m + 1):
        a = -math.pi + math.pi * 2 * i / n if half else 2 * math.pi * i / n; u = abs(((i / n * 4) % 2) - 1)
        for (rad, z), t in zip(pts, ln): v.append((to[0] + math.cos(a) * rad * sx, to[1] + math.sin(a) * rad, to[2] + z)); uv.append(at(name, r[0] + (r[2] - r[0]) * u, r[1] + (r[3] - r[1]) * t))
    k = len(pts)
    for i in range(m):
        for j in range(k - 1): f.append((i * k + j, (i + 1) * k + j, (i + 1) * k + j + 1, i * k + j + 1))
    add(group, v, f, uv, smooth=True)
def pillow(group, to, size, name, yaw=0, lean=0.0, r=(.04, .04, .96, .96), n=8):
    """A stuffed cushion standing on its edge."""
    v = []; uv = []; f = []; w, h, d = size
    for side in (0, 1):
        base = len(v)
        for j in range(n + 1):
            for i in range(n + 1):
                s, t = i / n * 2 - 1, j / n * 2 - 1; puff = (max(0, 1 - s ** 4) * max(0, 1 - t ** 4)) ** .5; pinch = 1 - .07 * (1 - abs(s)) * abs(t) ** 3 - .07 * (1 - abs(t)) * abs(s) ** 3
                v.append((s * w / 2 * pinch, (-1 if side == 0 else 1) * puff * d / 2, h / 2 + t * h / 2 * pinch)); uv.append(at(name, r[0] + (r[2] - r[0]) * (s + 1) / 2, r[1] + (r[3] - r[1]) * (t + 1) / 2))
        for j in range(n):
            for i in range(n): k = base + j * (n + 1) + i; q = (k, k + 1, k + n + 2, k + n + 1); f.append(q if side == 0 else q[::-1])
    v = np.array(v); c, s = math.cos(lean), math.sin(lean); v = np.stack([v[:, 0], v[:, 1] * c + v[:, 2] * s, -v[:, 1] * s + v[:, 2] * c], 1)
    add(group, turn(v, yaw, to), f, uv, smooth=True)

# ------------------------------------------------------------------ walls
def wall(yaw, to, length, windows, bays):
    """`windows`: (middle, lower edge, width, height, piece). Local x runs along the wall, its front looks to -y."""
    P = lambda x, y, z: turn([[x, y, z]], yaw, to)[0]
    n = bays; w = length / n
    for i in range(n):
        x = -length / 2 + (i + .5) * w
        piece('hall', 'wainscot', P(x, 0, 0), (w * 1.004, 1.0), yaw, mirror=i % 2 == 1, deep=.13)
        piece('hall', 'frieze', P(x, 0, HT - .78), (w * 1.004, .6), yaw, deep=.13)
        piece('hall', 'moulding', P(x, 0, HT - .2), (w * 1.05, .2), yaw, deep=.2)
    # plaster with the openings left out
    cu = bpy.data.curves.new('w', 'CURVE'); cu.dimensions = '2D'; cu.fill_mode = 'BOTH'
    def spline(pts):
        s = cu.splines.new('POLY'); s.points.add(len(pts) - 1); s.use_cyclic_u = True
        for q, p in zip(s.points, pts): q.co = (p[0], p[1], 0, 1)
    spline([(-length / 2, .95), (length / 2, .95), (length / 2, HT - .7), (-length / 2, HT - .7)])
    for x, z, ww, hh, name in windows:
        b = RECT[name]['box']; mid = (b[0] + b[2]) / 2; h = np.array(A['hull'][name]); c = h.mean(0)
        spline([((p[0] - mid) / (b[2] - b[0]) * ww + x, (p[1] - b[1]) / (b[3] - b[1]) * hh + z) for p in c + (h - c) * 1.06])
    ob = bpy.data.objects.new('w', cu); scene.collection.objects.link(ob); me = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    v = np.array([q.co for q in me.vertices]); f = [tuple(p.vertices) for p in me.polygons]
    pts = np.array([P(q[0], 0, q[1]) for q in v]); L = lambda s: abs(((s / 2.6) % 2) - 1)
    uv = [at('plaster', .02 + .96 * L(q[0] + 1.3), .02 + .96 * (q[1] - .95) / (HT - 1.65)) for q in v]
    def front(q): a, b, c = (np.array(v[q[k]][:2]) for k in range(3)); return q if (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0 else q[::-1]
    add('hall', pts, [front(q) for q in f], uv)
    bpy.data.objects.remove(ob)
    for x, z, ww, hh, name in windows:
        put = piece('hall', name, P(x, .02, z), (ww, hh), yaw, deep=.2, cut=A['hull'][name]); b = RECT[name]['box']
        h = A['hull'][name]; h = h if SIGN(h) > 0 else h[::-1]
        add('panes', [put(p[0], p[1], .02) for p in h], [tuple(range(len(h)))], [at(name, (p[0] - b[0]) / (b[2] - b[0]), (p[1] - b[1]) / (b[3] - b[1])) for p in h], 'pane')
        # thin crossed bars, only to cut the sunlight: the carved lattice itself would let almost nothing through
        for k in range(-7, 8):
            for d in (-1, 1):
                p0, p1 = (x + k * .3 - d * 1.6, z - .4), (x + k * .3 + d * 1.6, z + 2.8); g = .028
                add('lattice', [P(p0[0] - g, .03, p0[1]), P(p0[0] + g, .03, p0[1]), P(p1[0] + g, .03, p1[1]), P(p1[0] - g, .03, p1[1])], [(0, 1, 2, 3)], np.zeros((4, 2)), 'block')
CREAM = (1.5, 2.3)
back = [(0, 1.08, 1.7, 2.62, 'lattice')] + [(s * 4.15, 1.08, *CREAM, 'arch') for s in (-1, 1)]
wall(0, (0, HZ, 0), HX * 2, back, 9)
side = [(x, 1.08, *CREAM, 'arch') for x in (-3.05, 0, 3.05)]
wall(math.pi / 2, (-HX, 0, 0), HZ * 2, side, 6)
wall(-math.pi / 2, (HX, 0, 0), HZ * 2, side, 6)
for s in (-1, 1):
    piece('hall', 'curtain', (s * 1.42, HZ - .08, .98), (1.5, 2.72), mirror=s < 0, deep=.24)
    piece('hall', 'star', (s * 2.75, HZ, 1.62), (1.02, 1.1), deep=.1); piece('hall', 'star', (s * 5.72, HZ, 1.62), (1.02, 1.1), deep=.1)
    for x in (-1.53, 1.53): piece('hall', 'star', (s * HX, x, 1.62), (1.02, 1.1), -s * math.pi / 2, deep=.1)
    piece('hall', 'column', (s * 6.72, HZ - .02, 0), (.52, HT - .74), deep=.22)
    piece('hall', 'column', (s * (HX - .02), 4.7, 0), (.5, HT - .74), -s * math.pi / 2, deep=.2)
    # cloth over the front windows of the side walls
    piece('hall', 'curtain', (s * (HX - .06), -4.35, .98), (1.35, 2.7), -s * math.pi / 2, mirror=s < 0, deep=.24)

# ------------------------------------------------------------------ columns, lanterns
for i, (x, z, r) in enumerate(COLUMNS):
    piece(f'column{i}', 'column', (x, -z + .3, 0), (.78, 3.62), deep=.62)
    for yaw in (math.pi / 2, -math.pi / 2): piece(f'column{i}', 'column', (x + math.copysign(.02, yaw), -z - .0, 0), (.6, 3.62), yaw, deep=.36)
    piece(f'column{i}', 'capital', (x, -z + .36, 3.4), (.98, .5), deep=.72)
    box(f'column{i}', (x - .5, -z - .42, 3.88), (x + .5, -z + .42, 4.02), dict(front=('gold', (.1, .4, .9, .6)), left=('gold', (.1, .4, .9, .6)), right=('gold', (.1, .4, .9, .6)), top=('gold', (.1, .1, .9, .9))))
LAMPS = [(-1.75, -1.3), (1.75, -1.3), (-5.1, -1.2), (5.1, -1.2), (0, -3.6)]   # game x, z
for x, z in LAMPS:
    piece('lamps', 'lantern', (x, -z, 2.72), (.44, .95), deep=.22)
    add('lamps', [(x - .008, -z, 3.6), (x + .008, -z, 3.6), (x + .008, -z, 5.6), (x - .008, -z, 5.6)], [(0, 1, 2, 3)], [at('gold', .5, .5)] * 4)

# ------------------------------------------------------------------ floor and carpets
v = [(-HX, -HZ - 2.2, 0), (HX, -HZ - 2.2, 0), (HX, HZ, 0), (-HX, HZ, 0)]; add('floor', v, [(0, 1, 2, 3)], [(p[0] / 2.4, p[1] / 2.4) for p in v], 'floor')
for x, z, w, d in CARPETS:
    long = w > d; a, b = (w, d) if long else (d, w)
    box('hall', (-a, -b, 0), (a, b, .018), dict(top=('carpet', (.004, .004, .996, .996)), front=('carpet', (0, .01, 1, .03)), left=('carpet', (0, .01, 1, .03)), right=('carpet', (0, .01, 1, .03))), 0 if long else math.pi / 2, (x, -z, 0))

# ------------------------------------------------------------------ divans with cushions
def divan(yaw, to, a, b, cushions):
    """Along a wall from a to b (local x), its front looks to -y."""
    n = max(1, round((b - a) / 1.5)); w = (b - a) / n
    for i in range(n):
        x0, x1 = a + i * w, a + (i + 1) * w
        box('hall', (x0, -.68, .06), (x1, 0, .3), dict(front=('star', (.03, .9, .97, .985)), left=('star', (.03, .9, .97, .985)), right=('star', (.03, .9, .97, .985))), yaw, to)
        q = [(-.7, .3), (-.74, .33), (-.74, .43), (-.7, .47), (-.62, .485), (0, .485)]; r0 = (.03, .03, .97, .97)
        ln = np.append(0, np.cumsum(np.hypot(*np.diff(np.array(q), axis=0).T))); ln /= ln[-1]; pts = []; uv = []; f = []
        for j, (y, z) in enumerate(q):
            for x, u in ((x0, 0.02), (x1, .98)): pts.append((x, y, z)); uv.append(at('kilim', u if i % 2 == 0 else 1 - u, .02 + .96 * ln[j]))
        for j in range(len(q) - 1): f.append((j * 2, j * 2 + 1, j * 2 + 3, j * 2 + 2))
        add('hall', turn(pts, yaw, to), f, uv, smooth=True)
        box('hall', (x0, -.715, .275), (x1, -.68, .31), dict(front=('gold', (.05, .45, .95, .55)), top=('gold', (.05, .45, .95, .55))), yaw, to)
    for x, name in cushions: pillow('hall', turn([[x, -.2, .48]], yaw, to)[0], (.66, .46, .24), name, yaw, .3)
C = ['red', 'tile', 'teal', 'tile', 'red', 'cream']
fill = lambda a, b, k=0: [(a + .45 + i * (b - a - .9) / max(1, round((b - a - .9) / .82)), C[(i + k) % 6]) for i in range(round((b - a - .9) / .82) + 1)]
divan(0, (0, HZ - .12, 0), -6.4, 6.4, fill(-6.4, 6.4))
divan(math.pi / 2, (-HX + .12, 0, 0), -3.7, 4.3, fill(-3.7, 4.2, 2))
divan(-math.pi / 2, (HX - .12, 0, 0), -4.3, 3.7, fill(-4.2, 3.7, 4))

# ------------------------------------------------------------------ the fountain
OCT = [(math.cos(math.pi / 8 + i * math.pi / 4), math.sin(math.pi / 8 + i * math.pi / 4)) for i in range(8)]
def ring(rad, z): return [(FOUNTAIN[0] + c * rad / math.cos(math.pi / 8) * .97, -FOUNTAIN[1] + s * rad / math.cos(math.pi / 8) * .97, z) for c, s in OCT]
R0 = FOUNTAIN[2]
for i in range(8):
    j = (i + 1) % 8; g = 'fountain'
    def band(lo, hi, name, r): quad(g, [lo[i], lo[j], hi[j], hi[i]], name, r)
    band(ring(R0, 0), ring(R0, .07), 'cream', (.1, .4, .9, .6)); band(ring(R0, .07), ring(R0 - .05, .09), 'cream', (.1, .4, .9, .5))
    band(ring(R0 - .05, .09), ring(R0 - .05, .4), 'frieze', ((i % 2) * .5, .27, (i % 2) * .5 + .5, .74))
    band(ring(R0 - .05, .4), ring(R0, .42), 'gold', (.1, .4, .9, .5)); band(ring(R0, .42), ring(R0, .5), 'cream', (.1, .4, .9, .6)); band(ring(R0, .5), ring(R0 - .2, .5), 'cream', (.1, .2, .9, .8)); band(ring(R0 - .2, .5), ring(R0 - .2, .2), 'teal', (.1, .2, .9, .8))
w = ring(R0 - .19, .41); add('water', w, [tuple(range(8))], [(p[0] / 2 + .5, p[1] / 2 + .5) for p in w], 'water')
lathe('fountain', [(.2, .3), (.17, .5), (.09, .56), (.08, .8), (.13, .86), (.36, .94), (.46, 1.03), (.47, 1.06), (.43, 1.06), (.3, 1.0), (.08, .97)], (0, 0, 0), 'cream', n=16)
lathe('fountain', [(.08, .97), (.06, 1.1), (.1, 1.14), (.06, 1.2), (.045, 1.28), (.075, 1.33), (.05, 1.4), (0, 1.47)], (0, 0, 0), 'gold', n=10)

# ------------------------------------------------------------------ tables with tea, vases
for x, z, r in TABLES:
    o = (x, -z, 0); q = [(c * r * .86, s * r * .86) for c, s in OCT]
    for i in range(8):
        j = (i + 1) % 8; a, b = q[i], q[j]
        quad('hall', [(o[0] + a[0], o[1] + a[1], 0), (o[0] + b[0], o[1] + b[1], 0), (o[0] + b[0], o[1] + b[1], .46), (o[0] + a[0], o[1] + a[1], .46)], 'star', (.02, .03, .98, .97))
    top = [(o[0] + c * r, o[1] + s * r, .5) for c, s in OCT]; low = [(o[0] + c * r, o[1] + s * r, .46) for c, s in OCT]
    add('hall', top, [tuple(range(8))], [at('star', .5 + c * .37, .5 + s * .37) for c, s in OCT]); [quad('hall', [low[i], low[(i + 1) % 8], top[(i + 1) % 8], top[i]], 'gold', (.1, .4, .9, .5)) for i in range(8)]
    lathe('hall', [(0, .505), (.26, .505), (.285, .53), (.27, .53), (0, .515)][1:], o, 'gold', n=20); add('hall', [(o[0] + math.cos(k * math.pi / 8) * .265, o[1] + math.sin(k * math.pi / 8) * .265, .517) for k in range(16)], [tuple(range(16))], [at('gold', .5 + .4 * math.cos(k * math.pi / 8), .5 + .4 * math.sin(k * math.pi / 8)) for k in range(16)])
    lathe('hall', [(.05, .52), (.095, .57), (.1, .63), (.06, .7), (.045, .73), (.06, .745), (.03, .78), (.015, .8), (.02, .82), (0, .835)], o, 'gold', n=12)
    for k in range(3): a = k * 2.1 + .6; lathe('hall', [(.02, .52), (.035, .55), (.03, .575), (.042, .6), (.036, .6), (0, .57)], (o[0] + .19 * math.cos(a), o[1] + .19 * math.sin(a), 0), 'red' if k % 2 else 'tile', n=8)
for x, y in ((-6.6, -4.35), (6.6, -4.35)):
    lathe('hall', [(.16, 0), (.2, .03), (.17, .07), (.3, .3), (.33, .5), (.26, .74), (.13, .88), (.12, .98), (.2, 1.06), (.17, 1.06), (.09, .96)], (x, y, 0), 'frieze', (.02, .24, .98, .76), n=18)

# what the camera never sees: a roof, so that the sun comes through the windows only
add('roof', [(-HX, -HZ, HT), (HX, -HZ, HT), (HX, HZ, HT), (-HX, HZ, HT)], [(0, 3, 2, 1)], np.zeros((4, 2)), 'block')

# ------------------------------------------------------------------ to Blender
objs = {}
for (g, mat, smooth), parts in groups.items():
    v = np.concatenate([p[0] for p in parts]); uv = np.concatenate([p[2] for p in parts]); f = []; o = 0
    for p in parts: f += [tuple(int(i) + o for i in q) for q in p[1]]; o += len(p[0])
    me = bpy.data.meshes.new(g); me.from_pydata(v.tolist(), [], f); me.materials.append(M[mat]); l = me.uv_layers.new(name='UVMap'); idx = np.empty(len(me.loops), int); me.loops.foreach_get('vertex_index', idx); l.data.foreach_set('uv', uv[idx].ravel())
    me.polygons.foreach_set('use_smooth', [smooth] * len(me.polygons)); me.validate(); ob = bpy.data.objects.new(f'{g}.{int(smooth)}', me); scene.collection.objects.link(ob); objs.setdefault(g, []).append(ob)
def join(obs, name):
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in obs]; bpy.context.view_layer.objects.active = obs[0]
    if len(obs) > 1: bpy.ops.object.join()
    obs[0].name = name; obs[0].data.name = name; return obs[0]
objs = {g: join(o, g) for g, o in objs.items()}
for g, o in objs.items():
    if g != 'lattice' : print(g, sum(len(p.vertices) - 2 for p in o.data.polygons), 'triangles')

# ------------------------------------------------------------------ light
wd = bpy.data.worlds.new('w'); scene.world = wd; wd.use_nodes = True; bg = wd.node_tree.nodes['Background']
def lamp(kind, name, energy, color, to, **k):
    d = bpy.data.lights.new(name, kind); d.energy = energy; d.color = color
    for a, b in k.items(): setattr(d, a, b)
    o = bpy.data.objects.new(name, d); o.location = to; scene.collection.objects.link(o); return o
lights = []
def mood(which):
    for o in lights: bpy.data.objects.remove(o)
    lights.clear(); objs['roof'].visible_camera = False; objs['panes'].visible_shadow = False; objs['panes'].visible_diffuse = False
    if which == 'day':
        bg.inputs[0].default_value = (.95, .9, .82, 1); bg.inputs[1].default_value = .75; lights.append(lamp('AREA', 'fill', 330, (1, .93, .82), (0, -.3, HT - .1), shape='RECTANGLE', size=13, size_y=9))
        for az, el, e in ((24, 36, 13), (-58, 38, 11)):  # through the back windows and through the left ones
            o = lamp('SUN', 'sun', e, (1, .8, .52), (0, 0, 9), angle=.006); o.rotation_euler = (math.radians(-(90 - el)), 0, math.radians(az)) ; lights.append(o)
        for x, z in LAMPS: lights.append(lamp('POINT', 'l', 16, (1, .66, .3), (x, -z - .1, 2.6), shadow_soft_size=.15))
    else:
        bg.inputs[0].default_value = (.2, .28, .62, 1); bg.inputs[1].default_value = .3; lights.append(lamp('AREA', 'fill', 60, (.55, .62, 1), (0, -.3, HT - .1), shape='RECTANGLE', size=13, size_y=9))
        o = lamp('SUN', 'moon', 1.2, (.5, .66, 1), (0, 0, 9), angle=.006); o.rotation_euler = (math.radians(-52), 0, math.radians(25)); lights.append(o)
        for x, z in LAMPS: lights.append(lamp('POINT', 'l', 95, (1, .6, .26), (x, -z - .1, 2.6), shadow_soft_size=.12))
        for x in (-3.4, 0, 3.4): lights.append(lamp('POINT', 'l', 42, (1, .62, .3), (x, -5.6, 3.3), shadow_soft_size=.4))
        for x in (-6.2, 6.2): lights.append(lamp('POINT', 'l', 30, (1, .55, .22), (x, 4.3, 1.5), shadow_soft_size=.2))
        for x, z, _ in TABLES: lights.append(lamp('POINT', 'l', 6, (1, .6, .3), (x, -z, 1.0), shadow_soft_size=.1))
scene.render.engine = 'CYCLES'; scene.cycles.device = 'CPU'; scene.cycles.use_denoising = True; scene.cycles.max_bounces = 5; scene.cycles.diffuse_bounces = 4; scene.cycles.sample_clamp_indirect = 4
scene.view_settings.view_transform = 'AgX' if MODE == 'preview' else 'Standard'

if MODE == 'preview':
    for m in ('panes',): objs[m].visible_camera = True
    c = bpy.data.cameras.new('c'); c.lens_unit = 'FOV'; c.angle = math.radians(58); co = bpy.data.objects.new('c', c); scene.collection.objects.link(co); scene.camera = co
    co.location = (0, -11.5, 6.4); co.rotation_euler = (math.radians(66), 0, 0); objs['lattice'].visible_camera = False
    scene.render.resolution_x, scene.render.resolution_y = 960, 608; scene.cycles.samples = 16
    for which in sys.argv[4:] or ['day', 'night']: mood(which); scene.render.filepath = f'{W}/view_{which}.png'; bpy.ops.render.render(write_still=True)
    print('done', round(time.time() - t0)); sys.exit()

# ------------------------------------------------------------------ bake: the floor has its own light picture, the rest shares one
SETS = [('floor', ['floor'], 1024, 1024), ('hall', [g for g in objs if g not in ('floor', 'panes', 'lattice', 'water', 'roof')], 2048, 2048)]
RANGE = 2.6
for g in objs:
    if g not in ('lattice', 'roof'): objs[g].data.uv_layers.new(name='light')
for name, members, w, h in SETS:
    obs = [objs[m] for m in members]; bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True); o.data.uv_layers['light'].active = True; o.data.uv_layers['light'].active_render = name == 'x'
    bpy.context.view_layer.objects.active = obs[0]
    if name == 'floor':
        co = np.array([obs[0].data.vertices[l.vertex_index].co for l in obs[0].data.loops]); uv = np.stack([(co[:, 0] + HX) / (2 * HX), (co[:, 1] + HZ + 2.2) / (2 * HZ + 2.2)], 1); obs[0].data.uv_layers['light'].data.foreach_set('uv', uv.ravel())
    else:
        bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=.0016, area_weight=0, correct_aspect=True, scale_to_bounds=False); bpy.ops.object.mode_set(mode='OBJECT')
for which in ('day', 'night'):
    mood(which)
    for name, members, w, h in SETS:
        im = bpy.data.images.new(f'{name}_{which}', w, h, float_buffer=True); obs = [objs[m] for m in members]
        for m in M.values():
            nt = m.node_tree; t = nt.nodes.get('bake') or nt.nodes.new('ShaderNodeTexImage'); t.name = 'bake'; t.image = im
            u = nt.nodes.get('bakeuv') or nt.nodes.new('ShaderNodeUVMap'); u.name = 'bakeuv'; u.uv_map = 'light'; nt.links.new(u.outputs[0], t.inputs[0]); nt.nodes.active = t
        bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in obs]; bpy.context.view_layer.objects.active = obs[0]
        scene.cycles.samples = 220 if name == 'floor' else 110; s = time.time()
        bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=5, margin_type='EXTEND', use_clear=True)
        px = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(px); np.save(f'{W}/light_{name}_{which}.npy', px.reshape(h, w, 4)[::-1, :, :3].astype(np.float16)); print(name, which, 'baked in', round(time.time() - s), 's, brightest', np.percentile(px.reshape(-1, 4)[:, :3], [50, 95, 99.5]).round(2), flush=True)

# ------------------------------------------------------------------ the model for the game
for g in ('lattice', 'roof'): bpy.data.objects.remove(objs.pop(g))
for g, o in objs.items():
    for m in ('UVMap', 'light'): pass
    o.data.uv_layers['UVMap'].active_render = True
bpy.ops.object.select_all(action='SELECT'); [o.select_set(o.type == 'MESH') for o in scene.objects]
bpy.ops.export_scene.gltf(filepath=f'{W}/hall.glb', export_format='GLB', use_selection=True, export_materials='NONE', export_normals=False, export_texcoords=True, export_apply=True, export_yup=True)
print('done', round(time.time() - t0))
