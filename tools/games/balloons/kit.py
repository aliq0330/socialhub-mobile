"""
What the scenes of Balon Savaşı share (`isles.py`, `candy.py`, `pirate.py`, `space.py`): shapes from numbers, Blender, the bake of the light (docs/BALLOONS.md).
  python tools/games/balloons/<scene>.py <work> <repository> [preview|bake] [samples]     (Python with bpy 5, numpy, pillow)
Every isle is one mesh round its own middle (they move): colours in the corners, a pattern in metres (uv 0: `detail.jpg`), light in uv 1: for the ground a place
in `light.jpg` (red = the sun, green = the sky), for all else the two values themselves, the sun's with 2 added; what shines by itself has 5 added and its strength.
Blender: x right, y into the picture, z up; the game: x, z = -y.
"""
import bpy, bmesh, json, math, os, sys, time
import mathutils
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
W, REPO, MODE = sys.argv[1], sys.argv[2], (sys.argv[3] if len(sys.argv) > 3 else 'preview'); SAMPLES = int(sys.argv[4]) if len(sys.argv) > 4 else 64
ID = os.path.splitext(os.path.basename(sys.argv[0]))[0]   # the arena of this scene
OUT = f'{REPO}/assets/games/balloons' + ('' if ID == 'isles' else ID); os.makedirs(OUT, exist_ok=True); t0 = time.time()
M = json.load(open(f'{W}/measures.json'))[ID]; rng = np.random.default_rng(7)
SUN = mathutils.Vector((.45, -.6, .66)).normalized()
lin = lambda h: np.array([((int(h[i:i + 2], 16) / 255 + .055) / 1.055) ** 2.4 if int(h[i:i + 2], 16) > 10 else int(h[i:i + 2], 16) / 255 / 12.92 for i in (1, 3, 5)])

# ------------------------------------------------------------------ noise
G = rng.random((64, 64, 64))
def noise(p, s):
    p = np.asarray(p, float) * s; i = np.floor(p).astype(int); f = p - i; f = f * f * (3 - 2 * f); r = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1): r = r + G[(i[..., 0] + a) % 64, (i[..., 1] + b) % 64, (i[..., 2] + c) % 64] * (f[..., 0] if a else 1 - f[..., 0]) * (f[..., 1] if b else 1 - f[..., 1]) * (f[..., 2] if c else 1 - f[..., 2])
    return r * 2 - 1
mix = lambda a, b, t: a + (b - a) * t

class Shape:
    """Corners are shared inside one part; every corner of a face carries colour and pattern: how much it is grass (1) or rock (0)."""
    def __init__(s): s.v, s.f, s.c, s.k, s.smooth, s.pic, s.glow, s.shine = [], [], [], [], [], [], [], 0   # `shine`: what is added now lights by itself, this strong
    def add(s, v, f, color, kind=.5, smooth=False, pic=-1):
        n = len(s.v); v = [tuple(map(float, p)) for p in v]; s.v += v; s.f += [tuple(i + n for i in q) for q in f]; s.smooth += [smooth] * len(f); s.pic += [pic] * len(f); s.glow += [s.shine] * len(f)
        color = np.asarray(color, float); s.c += list(np.broadcast_to(color, (len(v), 3))); s.k += list(np.broadcast_to(kind, (len(v),)))
    def box(s, lo, hi, color, yaw=0, to=(0, 0, 0), tilt=0):
        p = np.array([(x, y, z) for z in (lo[2], hi[2]) for x, y in ((lo[0], lo[1]), (hi[0], lo[1]), (hi[0], hi[1]), (lo[0], hi[1]))], float)
        if tilt: c, q = math.cos(tilt), math.sin(tilt); p = np.stack([p[:, 0], p[:, 1] * c - p[:, 2] * q, p[:, 1] * q + p[:, 2] * c], 1)
        c, q = math.cos(yaw), math.sin(yaw); p = np.stack([p[:, 0] * c - p[:, 1] * q + to[0], p[:, 0] * q + p[:, 1] * c + to[1], p[:, 2] + to[2]], 1)
        s.add(p, [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], color)
    def tube(s, a, b, r0, r1, color, n=8, smooth=True, cap=True, kind=.5):
        a, b = np.array(a, float), np.array(b, float); d = (b - a) / np.linalg.norm(b - a); u = np.cross(d, (0, 0, 1) if abs(d[2]) < .9 else (1, 0, 0)); u /= np.linalg.norm(u); w = np.cross(d, u)
        ring = lambda o, r: [o + (u * math.cos(t) + w * math.sin(t)) * r for t in np.arange(n) / n * math.tau]
        s.add(ring(a, r0) + ring(b, r1), [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], color, kind, smooth)
        if cap: s.add(ring(b, r1), [tuple(range(n))], color, kind); s.add(ring(a, r0), [tuple(range(n))[::-1]], color, kind)
    def lathe(s, at, prof, n, color, smooth=True, kind=.5, stripes=None, pic=-1):
        if len(prof) == 2 and prof[0][1] == prof[1][1]: prof = sorted(prof, reverse=True)   # a ring painted on the ground looks up
        v = [(at[0] + r * math.cos(t), at[1] + r * math.sin(t), at[2] + z) for r, z in prof for t in np.arange(n) / n * math.tau]
        for i in range(n):
            f = [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(len(prof) - 1)]
            if stripes: s.add([v[q] for h in f for q in h], [tuple(range(k * 4, k * 4 + 4)) for k in range(len(f))], stripes[i * len(stripes) // n], kind, smooth, pic)
        if not stripes: s.add(v, [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(len(prof) - 1) for i in range(n)], color, kind, smooth)
    def ball(s, at, r, color, sub=2, bump=0, squash=1, kind=.5, smooth=True, low=None):
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1); v = np.array([q.co for q in bm.verts]); f = [tuple(q.index for q in g.verts) for g in bm.faces]; bm.free()
        if bump: v *= (1 + bump * noise(v + np.array(at), 1.7))[:, None]
        c = np.broadcast_to(np.asarray(color, float), (len(v), 3)) if low is None else mix(np.asarray(low)[None], np.asarray(color)[None], np.clip(v[:, 2:3] * .6 + .5, 0, 1))
        v = v * np.array([r, r, r * squash]) + np.array(at); s.add(v, f, c, kind, smooth)
rock = lambda r, deep, down: r * (.25 * max(0, 1 - down / deep) + .75 * math.sqrt(max(0, 1 - down / deep)))
DISCS = []  # every piece of ground: middle, half its width and depth, how much of the picture it deserves
def disc(x, y, r, share=1, ry=None): DISCS.append((x, y, r, share, ry or r)); return len(DISCS) - 1
plants = []  # x, y, z, sun, kind (0 grass, 1 flower, 2 leaves, 3 ivy), size, isle
shapes, water = {}, Shape()

def ground(s, r, paint, at=(0, 0, 0), step=.75, share=1, kind=1):
    """A flat round floor whose light comes from the picture. `paint(x, y)` = colours of many places at once (and, if it gives two, how much is what)."""
    at = np.array(at, float); n = max(20, int(math.tau * r / step)); ang = np.arange(n) / n * math.tau; rings = max(3, int(r / step))
    v = np.array([(0, 0, 0)] + [(r * j / rings * math.cos(t), r * j / rings * math.sin(t), 0) for j in range(1, rings + 1) for t in ang]); c = paint(v[:, 0], v[:, 1]); c, k = c if isinstance(c, tuple) else (c, np.full(len(v), kind))
    f = [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)] + [(1 + (j - 1) * n + i, 1 + j * n + i, 1 + j * n + (i + 1) % n, 1 + (j - 1) * n + (i + 1) % n) for j in range(1, rings) for i in range(n)]
    s.add(v + at, f, c, k, True, disc(at[0], at[1], r, share))
def floor(s, hx, hy, paint, at=(0, 0, 0), step=.75, share=1, kind=1):
    """The same with corners."""
    at = np.array(at, float); nx, ny = max(2, round(2 * hx / step)), max(2, round(2 * hy / step)); x, y = np.meshgrid(np.linspace(-hx, hx, nx + 1), np.linspace(-hy, hy, ny + 1)); v = np.stack([x.ravel(), y.ravel(), x.ravel() * 0], 1); c = paint(v[:, 0], v[:, 1]); c, k = c if isinstance(c, tuple) else (c, np.full(len(v), kind)); w = nx + 1
    s.add(v + at, [(j * w + i, j * w + i + 1, (j + 1) * w + i + 1, (j + 1) * w + i) for j in range(ny) for i in range(nx)], c, k, True, disc(at[0], at[1], hx, share, hy))
def surface(s, rows, color, kind=.5, smooth=True, close=True, flip=False):
    """A net of rows of places, all of the same number; it looks out when they go down (or `flip`)."""
    rows = np.asarray(rows, float); m, n = rows.shape[:2]; color = np.asarray(color, float); c = color if color.ndim == 1 else color.reshape(-1, 3)
    s.add(rows.reshape(-1, 3), [(j * n + i, (j + 1) * n + i, (j + 1) * n + (i + 1) % n, j * n + (i + 1) % n)[::-1 if flip else 1] for j in range(m - 1) for i in range(n if close else n - 1)], c, kind if np.isscalar(kind) else np.asarray(kind).reshape(-1), smooth)
def path(s, points, r, color, n=8, colors=None):
    """A round bar along many places; `colors`: one after the other, for a candy cane."""
    p = np.array(points, float)
    for i in range(len(p) - 1): s.tube(p[i], p[i + 1], r if np.isscalar(r) else r[i], r if np.isscalar(r) else r[i + 1], colors[i % len(colors)] if colors else color, n, True, i in (0, len(p) - 2))
def put(to, s, at=(0, 0, 0), yaw=0, tilt=0, roll=0, scale=1):
    """A finished shape into another one: turned, leaning, larger or smaller."""
    m = np.array(mathutils.Euler((tilt, roll, yaw)).to_matrix()) * scale; n = len(to.v); to.v += [tuple(p) for p in np.array(s.v) @ m.T + np.array(at, float)]; to.f += [tuple(i + n for i in f) for f in s.f]
    for k in ('c', 'k', 'smooth', 'glow'): getattr(to, k).extend(getattr(s, k))
    to.pic += [-1] * len(s.f)
def write(objs, normals):
    """One small file (KHR_mesh_quantization): places in whole numbers (the node gives the scale back), colours (as their square roots) and normals in bytes, the pattern in 1024ths, the light in 4096ths."""
    out, js, views, access = bytearray(), dict(asset=dict(version='2.0'), scene=0, extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'], materials=[{}]), [], []
    def put_(a, target, stride=None):
        while len(out) % 4: out.append(0)
        views.append(dict(buffer=0, byteOffset=len(out), byteLength=a.nbytes, target=target, **(dict(byteStride=stride) if stride else {}))); out.extend(a.tobytes()); return len(views) - 1
    nodes, meshes, total = [], [], [0, 0]
    for name, o in objs.items():
        me = o.data; me.calc_loop_triangles(); n = len(me.loops); idx = np.empty(n, int); me.loops.foreach_get('vertex_index', idx); co = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)[idx][:, [0, 2, 1]] * [1, 1, -1]
        c = me.color_attributes['Color']; q = np.empty(len(c.data) * 4, np.float32); c.data.foreach_get('color', q); q = q.reshape(-1, 4); q = q if c.domain == 'CORNER' else q[idx]
        unit = 32000 / max(1e-6, np.abs(co).max()); cols = [np.round(co * unit), np.zeros((n, 1)), np.round(np.concatenate([np.sqrt(np.clip(q[:, :3], 0, 1)), q[:, 3:]], 1) * 255)]
        nr = np.zeros((n, 3))
        if normals: nr = np.empty(n * 3, np.float32); me.corner_normals.foreach_get('vector', nr); nr = nr.reshape(-1, 3)[:, [0, 2, 1]] * [1, 1, -1]
        cols += [np.round(nr * 127), np.zeros((n, 1))]; uv = [l for l in ('UVMap', 'light') if l in me.uv_layers]
        for l, k in zip(uv, (1024, 4096)): a = np.empty(n * 2, np.float32); me.uv_layers[l].data.foreach_get('uv', a); a = a.reshape(-1, 2).copy(); a[:, 1] = 1 - a[:, 1] if l == 'light' else -a[:, 1]; cols.append(np.clip(np.round(a * k), -32767, 32767))
        rows = np.concatenate(cols, 1).astype(np.int32); kept, back = np.unique(rows, axis=0, return_inverse=True); back = back.reshape(-1); t = np.empty(len(me.loop_triangles) * 3, int); me.loop_triangles.foreach_get('loops', t); t = back[t].reshape(-1, 3); t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]
        # triangles that lie next to each other share corners: in the order in which they are used
        first = np.full(len(kept), -1); order = np.unique(t.reshape(-1), return_index=True); order = order[0][np.argsort(order[1])]; first[order] = np.arange(len(order)); kept = kept[order]; t = first[t].reshape(-1); m = len(kept)
        def attr(a, kind, dtype, comp, norm=False):
            a = np.ascontiguousarray(a.astype(dtype)); x = dict(bufferView=put_(a, 34962, a.shape[1] * a.itemsize), componentType=comp, count=m, type=kind)
            if norm: x['normalized'] = True
            if comp == 5122 and kind == 'VEC3': x['min'] = a[:, :3].min(0).tolist(); x['max'] = a[:, :3].max(0).tolist()
            access.append(x); return len(access) - 1
        A = dict(POSITION=attr(kept[:, 0:4], 'VEC3', np.int16, 5122), COLOR_0=attr(kept[:, 4:8], 'VEC4', np.uint8, 5121, True))
        if normals: A['NORMAL'] = attr(kept[:, 8:12], 'VEC3', np.int8, 5120, True)
        for k in range(len(uv)): A[f'TEXCOORD_{k}'] = attr(kept[:, 12 + 2 * k:14 + 2 * k], 'VEC2', np.int16, 5122)
        big = m > 65535; access.append(dict(bufferView=put_(t.astype(np.uint32 if big else np.uint16), 34963), componentType=5125 if big else 5123, count=len(t), type='SCALAR'))
        meshes.append(dict(name=name, primitives=[dict(attributes=A, indices=len(access) - 1, material=0)])); nodes.append(dict(name=name, mesh=len(meshes) - 1, scale=[1 / unit] * 3)); total[0] += m; total[1] += len(t) // 3
    while len(out) % 4: out.append(0)
    js.update(nodes=nodes, meshes=meshes, accessors=access, bufferViews=views, buffers=[dict(byteLength=len(out))], scenes=[dict(nodes=list(range(len(nodes))))]); j = json.dumps(js, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
    with open(f'{OUT}/isles.glb', 'wb') as f: f.write(b'glTF' + np.array([2, 28 + len(j) + len(out), len(j)], '<u4').tobytes() + b'JSON' + j + np.array([len(out)], '<u4').tobytes() + b'BIN\0' + bytes(out))
    print('written', total[0], 'corners', total[1], 'triangles', os.path.getsize(f'{OUT}/isles.glb'))
# ------------------------------------------------------------------ the pattern: three pictures in one, each closes at its edges
def tile(cells, seed, k=2, n=512):
    """Distance to the nearest two of scattered points."""
    r = np.random.default_rng(seed); p = r.random((cells, cells, 2)); y, x = np.mgrid[0:n, 0:n] / n * cells; d = np.full((k, n, n), 9.)
    for i in range(-1, 2):
        for j in range(-1, 2): a, b = np.floor(x).astype(int) + i, np.floor(y).astype(int) + j; q = p[b % cells, a % cells]; e = np.hypot(a + q[..., 0] - x, b + q[..., 1] - y); d = np.sort(np.concatenate([d, e[None]]), 0)[:k]
    return d
def soft(cells, seed, n=512): r = np.random.default_rng(seed).random((cells, cells)); im = Image.fromarray((np.tile(r, (3, 3)) * 255).astype(np.uint8)).resize((n * 3, n * 3), Image.BICUBIC); return np.asarray(im, float)[n:2 * n, n:2 * n] / 255
# blue: fine sand; clouds and air are made of it too, so it is the same in every arena
sand = lambda: .5 + .4 * (soft(24, 6) - .5) + .3 * (soft(90, 7) - .5) + .12 * np.clip((tile(9, 8)[1] - tile(9, 8)[0]) * 4, 0, 1) - .06
def pattern(red, green): Image.fromarray((np.clip(np.stack([red, green, sand()], 2), 0, 1) * 255).astype(np.uint8)).save(f'{OUT}/detail.jpg', quality=86, subsampling=0)

# ------------------------------------------------------------------ to Blender
scene, objs = None, {}
def paint(name):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = .85; b.inputs['Specular IOR Level'].default_value = 0; a = nt.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Color'; nt.links.new(a.outputs[0], b.inputs['Base Color'])
    if MODE == 'preview': g = nt.nodes.new('ShaderNodeVertexColor'); g.layer_name = 'Glow'; nt.links.new(a.outputs[0], b.inputs['Emission Color']); nt.links.new(g.outputs[0], b.inputs['Emission Strength'])
    return m
mat = None
def build(name, s, to=(0, 0, 0), uv_scale=.42):
    me = bpy.data.meshes.new(name); me.from_pydata(s.v, [], s.f); me.materials.append(mat); me.polygons.foreach_set('use_smooth', s.smooth); idx = np.empty(len(me.loops), int); me.loops.foreach_get('vertex_index', idx)
    v = np.array(s.v); col = np.concatenate([np.clip(np.array(s.c), 0, 1), np.array(s.k)[:, None]], 1); at = me.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER'); at.data.foreach_set('color', col[idx].astype(np.float32).ravel())
    if MODE == 'preview' and any(s.glow): g = me.color_attributes.new('Glow', 'FLOAT_COLOR', 'CORNER'); q = np.repeat(np.array(s.glow, np.float32), [len(f) for f in s.f]); g.data.foreach_set('color', np.repeat(q, 4))
    nrm = np.empty(len(me.polygons) * 3); me.polygons.foreach_get('normal', nrm); nrm = nrm.reshape(-1, 3); of = np.empty(len(me.loops), int)
    for p in me.polygons: of[p.loop_start:p.loop_start + p.loop_total] = p.index
    p, n = v[idx], nrm[of]; up = np.abs(n[:, 2:3]) > .62; ax = np.abs(n[:, 0:1]) > np.abs(n[:, 1:2]); uv = np.where(up, p[:, :2], np.where(ax, p[:, [1, 2]], p[:, [0, 2]])) * uv_scale
    l = me.uv_layers.new(name='UVMap'); l.data.foreach_set('uv', uv.astype(np.float32).ravel()); o = bpy.data.objects.new(name, me); o.location = to; scene.collection.objects.link(o); objs[name] = o; return o
def finish(views, water=None, sails=None, hubs=(), moving=lambda q: q.get('sway') or q.get('orbit') or q.get('turns') or q['deep'] <= 1, normals=False):
    """Builds everything in Blender, renders the views or bakes the light, and writes the files of the arena."""
    global scene, mat
    I = M['isles']; bpy.ops.wm.read_factory_settings(use_empty=True); scene = bpy.context.scene; mat = paint('isle')
    for n, s in shapes.items(): q = I[int(n[4:])] if n.startswith('isle') else None; build(n, s, (q['x'], -q['z'], q['y']) if q else (0, 400 + 60 * int(n[5:]), 0) if n.startswith('drift') else (0, 0, 0), .42 if q else .2); print(n, sum(len(f) - 2 for f in s.f), 'triangles')
    still = {n: o for n, o in objs.items() if n == 'far' or (n.startswith('isle') and not moving(I[int(n[4:])]))}
    # whether the sun reaches a plant
    bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get(); kept = []
    for p in plants:
        q = I[int(p[6])] if p[6] < 90 else None; o = mathutils.Vector((p[0] + (q['x'] if q else 0), p[1] - (q['z'] if q else 0), p[2] + (q['y'] if q else 0))); hit = scene.ray_cast(dg, o + SUN * (.32 if p[4] != 2 else .5) + mathutils.Vector((0, 0, .1)), SUN, distance=40)[0]; pink = p[3] == 2; kept.append((p[0], p[1], p[2], 0. if hit else 1., (p[4] + (.5 if pink else 0)) / 8, p[5] / 2, p[6] if p[6] < 90 else 15))
    print('plants', len(kept))
    wd = bpy.data.worlds.new('w'); scene.world = wd; wd.use_nodes = True; bg = wd.node_tree.nodes['Background']; sun = bpy.data.lights.new('s', 'SUN'); sun.angle = math.radians(1.6); so = bpy.data.objects.new('s', sun); so.rotation_euler = SUN.to_track_quat('Z', 'Y').to_euler(); scene.collection.objects.link(so)
    scene.render.engine = 'CYCLES'; scene.cycles.device = 'CPU'; scene.cycles.use_denoising = True; scene.cycles.max_bounces = 4; scene.cycles.diffuse_bounces = 3
    if MODE == 'preview':
        bg.inputs[0].default_value = (.45, .68, 1, 1); bg.inputs[1].default_value = .9; sun.energy = 4; sun.color = (1, .93, .8)
        cam = bpy.data.cameras.new('c'); cam.lens_unit = 'FOV'; cam.angle = math.radians(64); cam.clip_end = 900; ob = bpy.data.objects.new('c', cam); scene.collection.objects.link(ob); scene.camera = ob; scene.cycles.samples = 16; scene.view_settings.view_transform = 'Standard'
        for i, (a, b) in enumerate(views):
            ob.location = a; ob.rotation_euler = (mathutils.Vector(b) - mathutils.Vector(a)).to_track_quat('-Z', 'Y').to_euler(); scene.render.resolution_x, scene.render.resolution_y = 900, 480; scene.render.filepath = f'{W}/view{i}.png'; bpy.ops.render.render(write_still=True)
        print('done', round(time.time() - t0)); sys.stdout.flush(); os._exit(0)

    N = 2048
    def corners(o, pic): return np.array([pic[p.index] for p in o.data.polygons for _ in range(p.loop_total)])
    def pack(unit):
        """The discs as squares in rows, the largest first; None if they do not fit."""
        x = y = row = 0; at = {}
        for i in sorted(range(len(DISCS)), key=lambda i: -DISCS[i][4] * DISCS[i][3]):
            w, h = ((2 * DISCS[i][q] * DISCS[i][3] * unit + 10) / N for q in (2, 4))
            if x + w > 1: x = 0; y += row; row = 0
            if y + h > 1: return None
            at[i] = (x + 5 / N, y + 5 / N); x += w; row = max(row, h)
        return at
    unit = 90
    while (place := pack(unit)) is None: unit *= .99
    print('dots a metre', round(unit)); unwrapped = {}
    for n, o in objs.items():
        pic = corners(o, shapes[n].pic); idx = np.empty(len(pic), int); o.data.loops.foreach_get('vertex_index', idx); v = np.array(shapes[n].v)[idx]; uv = np.zeros((len(pic), 2)); unwrapped[n] = pic >= 0
        for i in set(pic[pic >= 0]): cx, cy, r, k, ry = DISCS[i]; q = pic == i; uv[q] = np.array(place[i]) + (v[q, :2] - (cx, cy) + (r, ry)) * k * unit / N
        o.data.uv_layers.new(name='light').data.foreach_set('uv', uv.astype(np.float32).ravel()); o.data.uv_layers['light'].active = True
    nt = mat.node_tree; t = nt.nodes.new('ShaderNodeTexImage'); u = nt.nodes.new('ShaderNodeUVMap'); u.uv_map = 'light'; nt.links.new(u.outputs[0], t.inputs[0]); nt.nodes.active = t; scene.cycles.samples = SAMPLES
    lit = {n: np.zeros((len(o.data.loops), 2)) for n, o in objs.items()}
    for col_, which in enumerate(('sun', 'sky')):
        bg.inputs[0].default_value = (1, 1, 1, 1); bg.inputs[1].default_value = 1 if which == 'sky' else 0; sun.energy = math.pi if which == 'sun' else 0; im = bpy.data.images.new(which, N, N, float_buffer=True); t.image = im
        for part in (still, {n: o for n, o in objs.items() if n not in still}):   # what moves throws no shadow on the isles
            for n, o in objs.items(): o.visible_shadow = o.visible_diffuse = n in still or part is not still
            bpy.ops.object.select_all(action='DESELECT')
            for n, o in part.items(): o.select_set(True); bpy.context.view_layer.objects.active = o; a = o.data.color_attributes.get('lamp') or o.data.color_attributes.new('lamp', 'FLOAT_COLOR', 'CORNER'); o.data.color_attributes.active_color = a
            if any(unwrapped[n].any() for n in part): bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, target='IMAGE_TEXTURES', margin=5, margin_type='EXTEND', use_clear=part is still)
            bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, target='VERTEX_COLORS')
            for n, o in part.items():
                q = np.empty(len(o.data.loops) * 4, np.float32); o.data.color_attributes['lamp'].data.foreach_get('color', q); v = q.reshape(-1, 4)[:, :3].mean(1); idx = np.empty(len(v), int); o.data.loops.foreach_get('vertex_index', idx)
                count = np.bincount(idx); mean = np.bincount(idx, v) / np.maximum(count, 1); smooth = np.array([p.use_smooth for p in o.data.polygons for _ in range(p.loop_total)]); lit[n][:, col_] = np.where(smooth, mean[idx], v)
        x = np.empty(N * N * 4, np.float32); im.pixels.foreach_get(x); a = x.reshape(N, N, 4)[::-1, :, :3].mean(2); np.save(f'{W}/{which}.npy', a); print(which, np.percentile(a[a > .001], [5, 50, 95, 99.5]).round(3), round(time.time() - t0), flush=True)
    # Boxes and posts stand in one another, and a corner inside another thing is black: their flat faces look for the light themselves, a little away from the corners.
    bpy.context.view_layer.update(); up_ = mathutils.Vector((0, 0, 1)); G5 = math.pi * (3 - math.sqrt(5)); DOME = [(math.cos(k * G5) * math.sqrt((k + .5) / 28), math.sin(k * G5) * math.sqrt((k + .5) / 28), math.sqrt(1 - (k + .5) / 28)) for k in range(28)]
    for part in (still, {n: o for n, o in objs.items() if n not in still}):
        for n, o in objs.items(): o.hide_viewport = n not in still and part is still
        bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get()
        for n, o in part.items():
            if n == 'far': continue
            me = o.data; kinds = np.empty(len(me.loops) * 4, np.float32); me.color_attributes['Color'].data.foreach_get('color', kinds); kinds = kinds.reshape(-1, 4)[:, 3]
            for f in me.polygons:
                if f.use_smooth or abs(kinds[f.loop_start] - .5) > .1 or unwrapped[n][f.loop_start]: continue
                nn = f.normal; c = f.center; t_ = nn.orthogonal().normalized(); b_ = nn.cross(t_)
                for l_ in range(f.loop_start, f.loop_start + f.loop_total):
                    q = o.location + me.vertices[me.loops[l_].vertex_index].co.lerp(c, .3) + nn * .02; free = 0
                    for x, y, z in DOME: d = t_ * x + b_ * y + nn * z; hit = scene.ray_cast(dg, q, d, distance=9)[0]; free += (1 if d.z > 0 else .45) * (.22 if hit else 1)
                    lit[n][l_] = (max(0, nn.dot(SUN)) * (0 if nn.dot(SUN) <= 0 or scene.ray_cast(dg, q, SUN, distance=60)[0] else 1), free / len(DOME))
        # the same for round things that begin and end inside another: a post in the ground and in its lamp has no other corners
        for n, o in part.items():
            me = o.data; idx = np.empty(len(me.loops), int); me.loops.foreach_get('vertex_index', idx); sum_, much = np.zeros((len(me.vertices), 2)), np.zeros(len(me.vertices))
            for f in me.polygons:
                if not f.use_smooth or unwrapped[n][f.loop_start]: continue
                nn = f.normal; c = f.center; t_ = nn.orthogonal().normalized(); b_ = nn.cross(t_)
                for l_ in range(f.loop_start, f.loop_start + f.loop_total):
                    if lit[n][l_][1] > .14: continue
                    q = o.location + me.vertices[idx[l_]].co.lerp(c, .4) + nn * .02; free = 0
                    for x, y, z in DOME[::2]: d = t_ * x + b_ * y + nn * z; hit = scene.ray_cast(dg, q, d, distance=9)[0]; free += (1 if d.z > 0 else .45) * (.22 if hit else 1)
                    sum_[idx[l_]] += (max(0, nn.dot(SUN)) * (0 if nn.dot(SUN) <= 0 or scene.ray_cast(dg, q, SUN, distance=60)[0] else 1), free / 14); much[idx[l_]] += 1
            on = much[idx] > 0; lit[n][on] = np.maximum(lit[n][on], (sum_ / np.maximum(much, 1)[:, None])[idx][on])
    for o in objs.values(): o.hide_viewport = False
    print('flat faces', round(time.time() - t0), flush=True)
    for n, o in objs.items():
        a = o.data.color_attributes.get('lamp')
        if a: o.data.color_attributes.remove(a)
        o.data.color_attributes.active_color = o.data.color_attributes['Color']; l = o.data.uv_layers['light']; q = np.empty(len(o.data.loops) * 2, np.float32); l.data.foreach_get('uv', q); q = q.reshape(-1, 2); mine = np.clip(lit[n], 0, 1.25); glow = np.repeat(np.array(shapes[n].glow, float), [len(f) for f in shapes[n].f])
        # the export turns a picture upside down (1 - v): so do the values
        l.data.foreach_set('uv', np.where(glow[:, None] > 0, np.stack([5 + glow, glow * 0], 1), np.where(unwrapped[n][:, None], q, np.stack([2 + mine[:, 0].round(2), 1 - mine[:, 1].round(2)], 1))).astype(np.float32).ravel())
    a = [np.clip(np.load(f'{W}/{k}.npy') / 1.25, 0, 1) ** (1 / 2.2) for k in ('sun', 'sky')]; Image.fromarray((np.stack([a[0], a[1], a[1] * 0], 2) * 255 + .5).astype(np.uint8)).filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.GaussianBlur(.8)).save(f'{OUT}/light.jpg', quality=84, subsampling=0)
    # the other parts: water (colour = kind, along, across), sails, plants
    def plain(name, v, f, c):
        me = bpy.data.meshes.new(name); me.from_pydata([tuple(map(float, p)) for p in v], [], f); me.materials.append(mat); at = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); at.data.foreach_set('color', np.asarray(c, np.float32).ravel()); o = bpy.data.objects.new(name, me); scene.collection.objects.link(o); objs[name] = o; return me
    if water is not None and water.v: w = np.array(water.c); plain('water', water.v, water.f, np.concatenate([w[:, :1] / 4, w[:, 1:2] / 16, w[:, 2:], np.ones((len(w), 1))], 1))
    if sails is not None and sails.v: sc = np.array(sails.c); plain('sails', sails.v, sails.f, np.concatenate([sc, np.ones((len(sc), 1))], 1))
    if kept:
        np.random.default_rng(1).shuffle(kept)
        # seven whole numbers each (hundredths): x, y, z, sun, kind (9 = the hub of a wind mill: its direction instead of the sun), size, isle
        rows = [(h[0], h[2], -h[1], h[3], 9, 1, 15) for h in hubs] + [(p[0], p[2], -p[1], p[3], p[4] * 8, p[5] * 2, p[6]) for p in kept]; (np.array(rows) * 100).round().astype('<i2').tofile(f'{OUT}/plants.bin')
    write(objs, normals)
    print('done', round(time.time() - t0)); sys.stdout.flush(); os._exit(0)
