"""Builds one venue from its scene file and bakes its light (Blender Cycles + Intel Open Image Denoise).

  python bake.py <venue module> <models dir> <hdr dir> <layouts.json> <out dir> [--fast] [--env-only]

Writes <out>/shell.npz (geometry), light.png (light map), env.png (the room's mirror picture) and scene.json, and for a venue with `S.fine` also dir.png (how the light
on the building changes when a surface is tilted) and corners.bin (the light on every corner of the furniture); build.mjs turns them into the files the app loads.
"""
import base64, importlib, json, math, os, struct, sys, time
from types import SimpleNamespace
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import bpy
from PIL import Image

args = [a for a in sys.argv[1:] if not a.startswith('--')]
FLAGS = {a for a in sys.argv[1:] if a.startswith('--')}
NAME, MODELS_DIR, HDR, LAYOUTS, OUT = args
FAST = '--fast' in FLAGS
os.makedirs(OUT, exist_ok=True)
T0 = time.time()
say = lambda *a: print(f'[{time.time() - T0:5.0f}s]', *a, flush=True)

mod = importlib.import_module(NAME)
S = mod.build(json.load(open(LAYOUTS)))
TEX = os.path.join(HERE, '..', '..', '..', 'assets', 'venues', 'textures')
SKY = json.load(open(os.path.join(HERE, '..', 'skies.json')))
ART = os.path.join(HERE, '..', '..', '..', 'assets', 'venues', 'art')


def tex_file(t):
    for d in (TEX, ART):
        for e in ('jpg', 'png'):
            f = os.path.join(d, f'{t}.{e}')
            if os.path.exists(f):
                return f
    raise FileNotFoundError(t)


# ---------------------------------------------------------------- light map layout
SIZE = S.size // 2 if FAST else S.size
lit = [p for p in S.patches if p['lm']]


def sizes(k):
    out = []
    for p in lit:
        w, h = p['size']
        d = k * p['density']
        out.append((min(SIZE - 4, max(2, round(w * d))) + 2, min(SIZE - 4, max(2, round(h * d))) + 2))
    return out


def pack(sz):
    """Shelves of falling height; returns the corners, or None when they do not fit."""
    order = sorted(range(len(sz)), key=lambda i: (-min(sz[i]), -max(sz[i])))
    # skyline packing, lying or standing whichever way is lower
    sky = [(0, 0, SIZE)]  # x, y, width
    place = [None] * len(sz)
    for i in order:
        best = None
        for turn in (False, True):
            w, h = sz[i][::-1] if turn else sz[i]
            for j in range(len(sky)):
                x = sky[j][0]
                if x + w > SIZE:
                    break
                y, left, q = 0, w, j
                while left > 0:
                    y = max(y, sky[q][1])
                    left -= sky[q][2]
                    q += 1
                if y + h <= SIZE and (best is None or (y + h, x) < best[0]):
                    best = ((y + h, x), x, y, w, h, turn)
            if w == h:
                break
        if best is None:
            return None
        _, x, y, w, h, turn = best
        place[i] = (x, y, w, h, turn)
        new = []
        for (sx, sy, sw) in sky:
            if sx + sw <= x or sx >= x + w:
                new.append((sx, sy, sw))
            else:
                if sx < x:
                    new.append((sx, sy, x - sx))
                if sx + sw > x + w:
                    new.append((x + w, sy, sx + sw - x - w))
        new.append((x, y + h, w))
        new.sort()
        sky = []
        for s in new:
            if sky and sky[-1][1] == s[1]:
                sky[-1] = (sky[-1][0], s[1], sky[-1][2] + s[2])
            else:
                sky.append(s)
    return place


area = sum(p['size'][0] * p['size'][1] * p['density'] ** 2 for p in lit)
lo, hi = 0.5, min(2.2 * SIZE / math.sqrt(area), 90)
place = pack(sizes(lo))
assert place, 'light map too small'
for _ in range(9):
    k = (lo + hi) / 2
    pl = pack(sizes(k))
    if pl:
        lo, place = k, pl
    else:
        hi = k
say(NAME, 'patches', len(S.patches), 'lit', len(lit), 'texels/m %.1f' % lo, 'props', len(S.props), 'area %.0f' % area)
for p, q in zip(lit, place):
    p['at'] = q

# ---------------------------------------------------------------- one mesh from all patches of a kind
E2B = lambda a: np.stack([a[..., 0], a[..., 2], a[..., 1]], -1)


def grid_mesh(patches):
    P, N, U, L, C, T, M, F = [], [], [], [], [], [], [], []
    names = []
    base = 0
    for p in patches:
        g, n = p['p'], p['n']
        r, c = g.shape[:2]
        uv = p['uv']
        if 'at' in p:
            x, y, w, h, turn = p['at']
            a = np.repeat(p['cols'][None], r, 0)
            b = np.repeat(p['rows'][:, None], c, 1)
            if turn:
                a, b = b, a
            l = np.stack([(x + 1 + a * (w - 2)) / SIZE, (y + 1 + b * (h - 2)) / SIZE], 2)
        else:
            l = np.zeros((r, c, 2))
        idx = np.arange(r * c).reshape(r, c) + base
        A, B, Cc, D = idx[:-1, :-1].ravel(), idx[:-1, 1:].ravel(), idx[1:, 1:].ravel(), idx[1:, :-1].ravel()
        quads = np.stack([A, B, Cc, D], 1)
        pp = g.reshape(-1, 3)
        # winding: the triangle's own normal must agree with the patch normal (engine axes, left-handed)
        d1, d2 = pp[quads[:, 1] - base] - pp[quads[:, 0] - base], pp[quads[:, 3] - base] - pp[quads[:, 0] - base]
        gn = np.cross(d2, d1)
        s = (gn * n.reshape(-1, 3)[quads[:, 0] - base]).sum(1)
        flip = s.sum() < 0
        if flip:
            quads = quads[:, ::-1]
        # flat shading unless smooth: the vertices of flat multi-cell patches share the plane anyway
        P.append(pp), N.append(n.reshape(-1, 3)), U.append(uv.reshape(-1, 2)), L.append(l.reshape(-1, 2))
        m = S.mats[p['mat']]
        al = p['alpha'] if p['alpha'] is not None else 1.0
        C.append(np.repeat([[*p['tint'], al]], r * c, 0))
        if p['mat'] not in names:
            names.append(p['mat'])
        F.append(quads)
        M.append(np.full(len(quads), names.index(p['mat'])))
        base += r * c
    if not P:
        return None
    return dict(p=np.concatenate(P), n=np.concatenate(N), uv=np.concatenate(U), lm=np.concatenate(L), c=np.concatenate(C), q=np.concatenate(F), m=np.concatenate(M), names=names)


def flat_normals():
    """Patches that are not smooth but folded (a box's rounded edge, a moulding) get one normal per cell: they are cut into their cells."""
    out = []
    for p in S.patches:
        g = p['p']
        r, c = g.shape[:2]
        if p['smooth'] or (r == 2 and c == 2):
            out.append(p)
            continue
        n = p['n'].reshape(-1, 3)
        if (n @ n[0]).min() > 0.999:
            out.append(p)
            continue
        for i in range(r - 1):
            for j in range(c - 1):
                cell = g[i:i + 2, j:j + 2]
                nn = np.cross(cell[1, 0] - cell[0, 0], cell[0, 1] - cell[0, 0])
                ln = np.linalg.norm(nn)
                if ln < 1e-10:
                    nn = np.cross(cell[1, 1] - cell[0, 1], cell[0, 1] - cell[0, 0])
                    ln = np.linalg.norm(nn)
                    if ln < 1e-10:
                        continue
                nn = nn / ln
                if (nn * p['n'][i, j]).sum() < 0:
                    nn = -nn
                q = dict(p)
                q.update(p=cell, n=np.broadcast_to(nn, (2, 2, 3)).copy(), uv=p['uv'][i:i + 2, j:j + 2], rows=p['rows'][i:i + 2], cols=p['cols'][j:j + 2])
                out.append(q)
    return out


S.patches = flat_normals()
kinds = lambda p: S.mats[p['mat']].kind
solid = grid_mesh([p for p in S.patches if p['lm']])
extra = grid_mesh([p for p in S.patches if not p['lm']])

# ---------------------------------------------------------------- Blender scene
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = 'CYCLES'
sc.cycles.device = 'CPU'
sc.cycles.max_bounces = S.bounces
sc.cycles.diffuse_bounces = S.bounces
sc.cycles.transparent_max_bounces = 12
sc.cycles.caustics_reflective = False
sc.cycles.caustics_refractive = False
sc.cycles.sample_clamp_indirect = 6
sc.view_settings.view_transform = 'Raw'
sc.render.threads_mode = 'FIXED'
sc.render.threads = 4
images = {}


def image(path, data=False):
    if path not in images:
        im = bpy.data.images.load(path)
        im.colorspace_settings.name = 'Non-Color' if data else 'sRGB'
        images[path] = im
    return images[path]


def mesh_object(name, m, mats):
    me = bpy.data.meshes.new(name)
    v = E2B(m['p'])
    q = m['q']  # engine -> Blender swaps two axes: left-handed front faces become right-handed ones
    me.from_pydata(v.tolist(), [], q.tolist())
    order = np.zeros(len(me.loops), int)
    me.loops.foreach_get('vertex_index', order)
    uv = me.uv_layers.new(name='uv')
    a = m['uv'][order].copy()
    a[:, 1] = 1 - a[:, 1]
    uv.data.foreach_set('uv', a.ravel().astype(np.float32))
    l = me.uv_layers.new(name='lm')
    a = m['lm'][order].copy()
    a[:, 1] = 1 - a[:, 1]
    l.data.foreach_set('uv', a.ravel().astype(np.float32))
    c = me.color_attributes.new('tint', 'FLOAT_COLOR', 'POINT')
    col = np.concatenate([np.clip(m['c'][:, :3], 0, 4) ** 2.2, m['c'][:, 3:4]], 1)
    c.data.foreach_set('color', col.ravel().astype(np.float32))
    me.polygons.foreach_set('material_index', m['m'].astype(np.int32))
    for mt in mats:
        me.materials.append(mt)
    me.normals_split_custom_set_from_vertices(E2B(m['n']).tolist())
    ob = bpy.data.objects.new(name, me)
    sc.collection.objects.link(ob)
    return ob


bakeimg = bpy.data.images.new('bake', SIZE, SIZE, float_buffer=True, alpha=True)
bakeimg.colorspace_settings.name = 'Non-Color'


def nodes(name):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    o = t.nodes.new('ShaderNodeOutputMaterial')
    return m, t, o


TILT = []  # (tree, tilted normal, where it goes) of every surface


def surface(name, target):
    s = S.mats[name]
    m, t, o = nodes(name)
    at = t.nodes.new('ShaderNodeVertexColor')
    at.layer_name = 'tint'
    col = at.outputs['Color']
    if s.tex and s.kind in ('surface', 'glow'):
        im = t.nodes.new('ShaderNodeTexImage')
        im.image = image(tex_file(s.tex))
        uv = t.nodes.new('ShaderNodeUVMap')
        uv.uv_map = 'uv'
        t.links.new(uv.outputs[0], im.inputs[0])
        mx = t.nodes.new('ShaderNodeMix')
        mx.data_type = 'RGBA'
        mx.blend_type = 'MULTIPLY'
        mx.inputs[0].default_value = 1
        t.links.new(col, mx.inputs[6])
        t.links.new(im.outputs[0], mx.inputs[7])
        col = mx.outputs[2]
    if s.kind == 'surface':
        d = t.nodes.new('ShaderNodeBsdfDiffuse')
        t.links.new(col, d.inputs[0])
        t.links.new(d.outputs[0], o.inputs[0])
        if target and S.fine:
            tl = t.nodes.new('ShaderNodeAttribute')
            tl.attribute_name = 'tilted'
            TILT.append((t, tl.outputs['Vector'], d.inputs['Normal']))
        if target:
            b = t.nodes.new('ShaderNodeTexImage')
            b.image = bakeimg
            uv = t.nodes.new('ShaderNodeUVMap')
            uv.uv_map = 'lm'
            t.links.new(uv.outputs[0], b.inputs[0])
            t.nodes.active = b
    elif s.kind == 'glow':
        e = t.nodes.new('ShaderNodeEmission')
        t.links.new(col, e.inputs[0])
        k = t.nodes.new('ShaderNodeMath')
        k.operation = 'MULTIPLY'
        sq = t.nodes.new('ShaderNodeMath')
        sq.operation = 'MULTIPLY'
        t.links.new(at.outputs['Alpha'], sq.inputs[0])
        t.links.new(at.outputs['Alpha'], sq.inputs[1])
        t.links.new(sq.outputs[0], k.inputs[0])
        k.inputs[1].default_value = 16 * S.emit
        t.links.new(k.outputs[0], e.inputs[1])
        t.links.new(e.outputs[0], o.inputs[0])
    else:  # glass lets the light through, a little coloured
        g = t.nodes.new('ShaderNodeBsdfTransparent')
        g.inputs[0].default_value = (*[0.72 + 0.24 * x for x in s.tint], 1)
        t.links.new(g.outputs[0], o.inputs[0])
    return m


shell = mesh_object('shell', solid, [surface(n, True) for n in solid['names']])
if extra:
    ex = mesh_object('extra', extra, [surface(n, False) for n in extra['names']])

# ---------------------------------------------------------------- furniture
GLTF = {5120: np.int8, 5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}


def read_glb(f):
    b = open(f, 'rb').read()
    n = struct.unpack_from('<I', b, 12)[0]
    j = json.loads(b[20:20 + n])
    at = 28 + n

    def acc(i):
        a = j['accessors'][i]
        v = j['bufferViews'][a['bufferView']]
        t = GLTF[a['componentType']]
        w = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
        st = v.get('byteStride', w * t().nbytes) // t().nbytes
        o = at + v.get('byteOffset', 0)
        r = np.frombuffer(b, t, a['count'] * st - (st - w) if False else min(a['count'] * st, (v['byteLength']) // t().nbytes), o)
        return r.reshape(-1, st)[:a['count'], :w]
    nd = j['nodes'][0]
    out = []
    for p in j['meshes'][0]['primitives']:
        a = p['attributes']
        out.append(dict(p=acc(a['POSITION']) / 65535 * np.array(nd['scale']) + np.array(nd['translation']), n=acc(a['NORMAL']) / 127, uv=acc(a['TEXCOORD_0']) / 65535, c=acc(a['COLOR_0']) / 255,
                        i=acc(p['indices']).reshape(-1, 3), m=j['materials'][p['material']]['name']))
    return out, j['scenes'][0]['extras']


def prop_material(mid, kind, tint):
    m, t, o = nodes(f'{mid}-{kind}')
    im = t.nodes.new('ShaderNodeTexImage')
    im.image = image(f'{MODELS_DIR}/{mid}_c.jpg')
    at = t.nodes.new('ShaderNodeVertexColor')
    at.layer_name = 'data'
    sep = t.nodes.new('ShaderNodeSeparateColor')
    t.links.new(at.outputs['Color'], sep.inputs[0])
    if kind == 'glass':
        g = t.nodes.new('ShaderNodeBsdfTransparent')
        g.inputs[0].default_value = (.82, .82, .82, 1)
        t.links.new(g.outputs[0], o.inputs[0])
        return m
    d = t.nodes.new('ShaderNodeBsdfDiffuse')
    t.links.new(im.outputs[0], d.inputs[0])
    e = t.nodes.new('ShaderNodeEmission')
    t.links.new(im.outputs[0], e.inputs[0])
    k = t.nodes.new('ShaderNodeMath')
    k.operation = 'MULTIPLY'
    k.inputs[1].default_value = 5 * S.emit
    t.links.new(sep.outputs[1], k.inputs[0])
    t.links.new(k.outputs[0], e.inputs[1])
    ad = t.nodes.new('ShaderNodeAddShader')
    t.links.new(d.outputs[0], ad.inputs[0])
    t.links.new(e.outputs[0], ad.inputs[1])
    last = ad.outputs[0]
    if kind == 'cut' and os.path.exists(f'{MODELS_DIR}/{mid}_n.jpg'):
        n = t.nodes.new('ShaderNodeTexImage')
        n.image = image(f'{MODELS_DIR}/{mid}_n.jpg', True)
        s2 = t.nodes.new('ShaderNodeSeparateColor')
        t.links.new(n.outputs[0], s2.inputs[0])
        gt = t.nodes.new('ShaderNodeMath')
        gt.operation = 'GREATER_THAN'
        gt.inputs[1].default_value = .38
        t.links.new(s2.outputs[2], gt.inputs[0])
        tr = t.nodes.new('ShaderNodeBsdfTransparent')
        mx = t.nodes.new('ShaderNodeMixShader')
        t.links.new(gt.outputs[0], mx.inputs[0])
        t.links.new(tr.outputs[0], mx.inputs[1])
        t.links.new(last, mx.inputs[2])
        last = mx.outputs[0]
    t.links.new(last, o.inputs[0])
    return m


T2B = lambda a: np.stack([a[..., 0], -a[..., 2], a[..., 1]], -1)  # three.js model space -> Blender
BOX = {}
PRIMS = {}
KIND = {}
meshes = {}
for mid in sorted({p['m'] for p in S.props}):
    prims, extras = read_glb(f'{MODELS_DIR}/{mid}.glb')
    me = bpy.data.meshes.new(mid)
    V, U, D, F, MI = [], [], [], [], []
    b = 0
    for k, pr in enumerate(prims):
        V.append(pr['p']), U.append(pr['uv']), D.append(pr['c']), F.append(pr['i'].astype(int) + b), MI.append(np.full(len(pr['i']), k))
        b += len(pr['p'])
        mt = prop_material(mid, pr['m'], None)
        KIND[mt.name] = pr['m']
        me.materials.append(mt)
        PRIMS.setdefault(mid, []).append(SimpleNamespace(p=pr['p'], n=pr['n'], uv=pr['uv'], c=pr['c'], i=pr['i'], mat=mt, material_kind=pr['m']))
    V, U, D, F = map(np.concatenate, (V, U, D, F))
    BOX[mid] = (V.min(0), V.max(0))
    me.from_pydata(T2B(V).tolist(), [], F.tolist())
    order = np.zeros(len(me.loops), int)
    me.loops.foreach_get('vertex_index', order)
    uv = me.uv_layers.new(name='uv')
    a = U[order].copy()
    a[:, 1] = 1 - a[:, 1]
    uv.data.foreach_set('uv', a.ravel().astype(np.float32))
    c = me.color_attributes.new('data', 'FLOAT_COLOR', 'POINT')
    c.data.foreach_set('color', np.concatenate([D[:, :3], np.ones((len(D), 1))], 1).ravel().astype(np.float32))
    me.polygons.foreach_set('material_index', np.concatenate(MI).astype(np.int32))
    me.polygons.foreach_set('use_smooth', np.ones(len(F), bool))
    meshes[mid] = me

from mathutils import Euler, Matrix, Vector


def place_matrix(p):
    """The app's own placement (three.js: turn y = pi - ry, tilt about own x) as a 4x4 in three.js axes."""
    ry = math.pi - math.radians(p['ry'])
    rx = math.radians(p['tilt'])
    cy, sy, cx, sx = math.cos(ry), math.sin(ry), math.cos(rx), math.sin(rx)
    Ry = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
    Rx = np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])
    m = np.eye(4)
    m[:3, :3] = Ry @ Rx * p['s']
    m[:3, 3] = [p['x'], p['y'], -p['z']]
    return m


CONV = np.array([[1, 0, 0, 0], [0, 0, -1, 0], [0, 1, 0, 0], [0, 0, 0, 1.0]])
CORNERS = {}  # piece -> first corner in the joined mesh
small = lambda p: max((BOX[p['m']][1] - BOX[p['m']][0]) * p['s']) < .3 or p.get('noshadow') or p['wind'] or all(x.material_kind == 'cut' for x in PRIMS[p['m']])
fine = [i for i, p in enumerate(S.props) if S.fine and not small(p)]
if fine:
    # the pieces with light on their corners are one mesh: it is baked in one go
    V, N, U, D, F, MI, mats = [], [], [], [], [], [], []
    b = 0
    for i in fine:
        p = S.props[i]
        M = place_matrix(p)
        CORNERS[i] = b
        for pr in PRIMS[p['m']]:
            V.append(pr.p @ M[:3, :3].T + M[:3, 3])
            n = pr.n @ M[:3, :3].T
            N.append(n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9))
            U.append(pr.uv), D.append(pr.c), F.append(pr.i.astype(int) + b)
            mt = pr.mat
            if mt not in mats:
                mats.append(mt)
            MI.append(np.full(len(pr.i), mats.index(mt)))
            b += len(pr.p)
    V, N, U, D, F, MI = map(np.concatenate, (V, N, U, D, F, MI))
    me = bpy.data.meshes.new('corners')
    me.from_pydata(T2B(V).tolist(), [], F.tolist())
    for mt in mats:
        me.materials.append(mt)
    order = np.zeros(len(me.loops), int)
    me.loops.foreach_get('vertex_index', order)
    uv = me.uv_layers.new(name='uv')
    a = U[order].copy()
    a[:, 1] = 1 - a[:, 1]
    uv.data.foreach_set('uv', a.ravel().astype(np.float32))
    c = me.color_attributes.new('data', 'FLOAT_COLOR', 'POINT')
    c.data.foreach_set('color', np.concatenate([D[:, :3], np.ones((len(D), 1))], 1).ravel().astype(np.float32))
    me.polygons.foreach_set('material_index', MI.astype(np.int32))
    me.polygons.foreach_set('use_smooth', np.ones(len(F), bool))
    me.normals_split_custom_set_from_vertices(T2B(N).tolist())
    pieces = bpy.data.objects.new('corners', me)
    sc.collection.objects.link(pieces)
    CV, CN, CF, CM = V, N, F, MI
    CK = np.array([KIND[m.name] for m in mats])
    say('corners', len(V), 'of', len(fine), 'pieces')
for i, p in enumerate(S.props):
    if i in CORNERS:
        continue
    ob = bpy.data.objects.new(f"{p['m']}-{i}", meshes[p['m']])
    ob.matrix_world = Matrix((CONV @ place_matrix(p) @ np.linalg.inv(CONV)).tolist())
    if p.get('noshadow'):
        ob.visible_shadow = ob.visible_diffuse = False
    sc.collection.objects.link(ob)

# ---------------------------------------------------------------- probes: small invisible plates that catch the light from six sides
PT = 4  # texels along a plate
plates = []  # (centre, axis, sign, half sizes) in engine axes


def plate(c, axis, sign, ha, hb):
    a, b = [(1, 2), (0, 2), (0, 1)][axis]
    u, v = np.zeros(3), np.zeros(3)
    u[a], v[b] = ha, hb
    n = np.zeros(3)
    n[axis] = sign
    pts = np.array([c - u - v, c + u - v, c + u + v, c - u + v])
    plates.append((pts, n))


# the bytes are ordered in three.js axes: +x -x +y -y +z -z; three.js +z is the engine's -z
SIDES = [(0, 1), (0, -1), (1, 1), (1, -1), (2, -1), (2, 1)]
for p in S.props:
    lo3, hi3 = BOX[p['m']]
    corners = np.array([[x, y, z, 1] for x in (lo3[0], hi3[0]) for y in (lo3[1], hi3[1]) for z in (lo3[2], hi3[2])]).T
    w = (place_matrix(p) @ corners)[:3].T
    w[:, 2] *= -1
    a, b = w.min(0), w.max(0)
    c, h = (a + b) / 2, np.maximum((b - a) / 2, 0.01)
    for ax, s in SIDES:
        q = c.copy()
        q[ax] += s * (h[ax] + 0.012 + p['pad'])
        o1, o2 = [(1, 2), (0, 2), (0, 1)][ax]
        plate(q, ax, s, h[o1] * 0.72, h[o2] * 0.72)
nprops = len(S.props)
gx0, gx1, gz0, gz1 = S.b['minX'], S.b['maxX'], S.b['minZ'], S.b['maxZ']
gnx, gnz = max(2, round((gx1 - gx0) / S.grid)), max(2, round((gz1 - gz0) / S.grid))
gsx, gsz = (gx1 - gx0) / gnx, (gz1 - gz0) / gnz
step = (gsx + gsz) / 2
height = getattr(S, 'ground', None) or (lambda x, z: 0)
for j in range(gnz):
    for i in range(gnx):
        x, z = gx0 + (i + .5) * gsx, gz0 + (j + .5) * gsz
        for ax, s in SIDES:
            q = np.array([x, height(x, z) + S.gridat, z], float)
            q[ax] += s * .12
            plate(q, ax, s, .22, .22)

cols = 512 // PT
rows = math.ceil(len(plates) / cols)
probeimg = bpy.data.images.new('probe', cols * PT, rows * PT, float_buffer=True, alpha=True)
probeimg.colorspace_settings.name = 'Non-Color'
PV, PQ, PL, PN = [], [], [], []
for i, (pts, n) in enumerate(plates):
    x, y = (i % cols) * PT, (i // cols) * PT
    f = np.array([[x, y], [x + PT, y], [x + PT, y + PT], [x, y + PT]], float) / [cols * PT, rows * PT]
    q = [0, 1, 2, 3]
    g = np.cross(E2B(pts[1] - pts[0]), E2B(pts[3] - pts[0]))
    if g @ E2B(n) < 0:
        q = q[::-1]
    PV.append(pts), PQ.append(np.array(q) + i * 4), PL.append(f), PN.append(np.repeat(n[None], 4, 0))
mt, t, o = nodes('probe')
d = t.nodes.new('ShaderNodeBsdfDiffuse')
t.links.new(d.outputs[0], o.inputs[0])
b = t.nodes.new('ShaderNodeTexImage')
b.image = probeimg
uvn = t.nodes.new('ShaderNodeUVMap')
uvn.uv_map = 'lm'
t.links.new(uvn.outputs[0], b.inputs[0])
t.nodes.active = b
n4 = len(plates) * 4
lmuv = np.concatenate(PL)
probe = mesh_object('probe', dict(p=np.concatenate(PV), n=np.concatenate(PN), uv=lmuv, lm=lmuv, c=np.ones((n4, 4)), q=np.array(PQ), m=np.zeros(len(plates), int)), [mt])
for a in ('camera', 'diffuse', 'glossy', 'transmission', 'volume_scatter', 'shadow'):
    setattr(probe, f'visible_{a}', False)

# ---------------------------------------------------------------- lamps and sky
B = lambda p: Vector((p[0], p[2], p[1]))
for i, l in enumerate(S.lamps):
    k = l['k']
    li = bpy.data.lights.new(f'l{i}', {'point': 'POINT', 'spot': 'SPOT', 'area': 'AREA'}[k])
    li.energy = l['w']
    li.color = [c / max(l['c']) for c in l['c']]
    if k == 'point':
        li.shadow_soft_size = l['r']
    elif k == 'spot':
        li.shadow_soft_size = l['r']
        li.spot_size = math.radians(l['a'])
        li.spot_blend = l['b']
    else:
        li.shape = 'RECTANGLE'
        li.size, li.size_y = l['s']
        li.spread = math.radians(l['sp'])
        if l.get('portal'):
            li.cycles.is_portal = True
    ob = bpy.data.objects.new(f'l{i}', li)
    ob.location = B(l['p'])
    if 't' in l:
        ob.rotation_euler = (B(l['t']) - B(l['p'])).to_track_quat('-Z', 'Y').to_euler()
    ob.visible_camera = False
    sc.collection.objects.link(ob)

w = bpy.data.worlds.new('w')
sc.world = w
w.use_nodes = True
t = w.node_tree
t.nodes.clear()
o = t.nodes.new('ShaderNodeOutputWorld')
bg = t.nodes.new('ShaderNodeBackground')
t.links.new(bg.outputs[0], o.inputs[0])
if S.sky:
    e = t.nodes.new('ShaderNodeTexEnvironment')
    e.image = bpy.data.images.load(os.path.abspath(f"{HDR}/{SKY[S.sky['name']]['ref']}.hdr"))
    geo = t.nodes.new('ShaderNodeNewGeometry')
    sep = t.nodes.new('ShaderNodeSeparateXYZ')
    t.links.new(geo.outputs['Incoming'], sep.inputs[0])
    # the app looks the picture up with u = 0.5 + atan2(x, z_engine) / 2pi + turn; Blender's own lookup is u = 0.5 - atan2(y, x) / 2pi -> turned about the vertical axis
    tc = t.nodes.new('ShaderNodeTexCoord')
    mp = t.nodes.new('ShaderNodeMapping')
    mp.inputs['Rotation'].default_value = (0, 0, -math.radians(90) - S.sky.get('turn', 0) * 2 * math.pi)
    t.links.new(tc.outputs['Generated'], mp.inputs[0])
    t.links.new(mp.outputs[0], e.inputs[0])
    tint = t.nodes.new('ShaderNodeMix')
    tint.data_type = 'RGBA'
    tint.blend_type = 'MULTIPLY'
    tint.inputs[0].default_value = 1
    tint.inputs[7].default_value = (*S.sky.get('light', (1, 1, 1)), 1)
    clampn = t.nodes.new('ShaderNodeVectorMath')
    clampn.operation = 'MINIMUM'
    clampn.inputs[1].default_value = [S.sky.get('max', 60)] * 3
    t.links.new(e.outputs[0], clampn.inputs[0])
    t.links.new(clampn.outputs[0], tint.inputs[6])
    t.links.new(tint.outputs[2], bg.inputs[0])
    bg.inputs[1].default_value = S.sky.get('strength', 1.0)
    w.cycles.sampling_method = 'AUTOMATIC'
else:
    bg.inputs[0].default_value = (*S.world, 1)
if S.sun:
    li = bpy.data.lights.new('sun', 'SUN')
    li.energy = S.sun['w']
    li.color = [c / max(lin) for lin in [[x ** 2.2 for x in S.sun['c']]] for c in lin]
    li.angle = math.radians(S.sun.get('angle', 1.2))
    ob = bpy.data.objects.new('sun', li)
    ob.rotation_euler = (-B(S.sun['dir'])).to_track_quat('-Z', 'Y').to_euler()
    sc.collection.objects.link(ob)

import pyoidn


def denoise(a, kind):
    a = np.ascontiguousarray(a, dtype=np.float32)
    dev = pyoidn.Device(pyoidn.OIDN_DEVICE_TYPE_CPU)
    dev.commit()
    f = pyoidn.Filter(dev, kind)
    out = np.zeros_like(a)
    f.set_image(pyoidn.OIDN_IMAGE_COLOR, a, pyoidn.OIDN_FORMAT_FLOAT3, a.shape[1], a.shape[0])
    f.set_image(pyoidn.OIDN_IMAGE_OUTPUT, out, pyoidn.OIDN_FORMAT_FLOAT3, a.shape[1], a.shape[0])
    if kind == pyoidn.OIDN_FILTER_TYPE_RT:
        f.set_bool('hdr', True)
    f.commit()
    f.execute()
    return out


def bake(ob, img, spp):
    sc.cycles.samples = spp
    sc.cycles.use_adaptive_sampling = False
    for x in bpy.data.objects:
        x.select_set(False)
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    ob.data.uv_layers.active = ob.data.uv_layers['lm']
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=0, use_clear=True, target='IMAGE_TEXTURES', save_mode='INTERNAL')
    w, h = img.size
    px = np.empty(w * h * 4, np.float32)
    img.pixels.foreach_get(px)
    return px.reshape(h, w, 4)[::-1].copy()  # row 0 = top


spp = S.samples // 4 if FAST else S.samples // 2  # the denoiser does the rest
say('scene ready')
P = bake(probe, probeimg, max(32, spp // 2))[:, :, :3]
say('probes', len(plates))
vals = np.zeros((len(plates), 3))
for i in range(len(plates)):
    x, y = (i % cols) * PT, (i // cols) * PT
    c = P[y:y + PT, x:x + PT].reshape(-1, 3)
    l = c.sum(1)
    # texels that lie inside another thing see nothing: they do not count
    ok = l > 0.15 * np.sort(l)[-3:].mean()
    vals[i] = c[ok].mean(0) if ok.any() else 0
props6 = vals[:nprops * 6].reshape(-1, 6, 3)
grid6 = vals[nprops * 6:].reshape(gnz, gnx, 6, 3)
# cells inside something solid take the light of their neighbours
blocked = np.zeros((gnz, gnx), bool)
for j in range(gnz):
    for i in range(gnx):
        x, z = gx0 + (i + .5) * gsx, gz0 + (j + .5) * gsz
        blocked[j, i] = any(a - .02 < x < b + .02 and c - .02 < z < d + .02 for a, b, c, d in S.solids)
lum = grid6.sum(3).mean(2)
blocked |= lum < 0.12 * np.median(lum[~blocked]) if (~blocked).any() else False
if not blocked.all():
    ok = ~blocked
    zz, xx = np.where(ok)
    for j, i in zip(*np.where(blocked)):
        dd = (zz - j) ** 2 + (xx - i) ** 2
        w_ = 1 / (dd + .3) ** 2
        grid6[j, i] = (grid6[zz, xx] * w_[:, None, None]).sum(0) / w_.sum()
g2 = grid6.copy()
for dj, di, ww in ((0, 1, 1), (0, -1, 1), (1, 0, 1), (-1, 0, 1)):
    g2 += ww * grid6[np.clip(np.arange(gnz) + dj, 0, gnz - 1)][:, np.clip(np.arange(gnx) + di, 0, gnx - 1)]
grid6 = g2 / 5

# exposure: the light at head height in the open part of the venue is brought to the key the scene asks for
E = grid6[:, :, :, :].mean(2) @ np.array([.3, .59, .11])
free = E[~blocked] if (~blocked).any() else E.ravel()
gain = S.key / max(1e-6, float(np.exp(np.log(free + 1e-5).mean())))
# white balance: an eye gets used to lamp light, so part of the common tint is taken out
mean = grid6[~blocked].mean((0, 1)) if (~blocked).any() else grid6.mean((0, 1, 2))
wb = (mean @ np.array([.3, .59, .11]) / np.maximum(mean, 1e-6)) ** S.wb
gain = gain * wb
say('white balance', wb.round(2))
say('light at head height %.3f' % float(np.exp(np.log(free + 1e-5).mean())), 'gain', gain.round(3))

if '--env-only' not in FLAGS:
    A = bake(shell, bakeimg, spp)
    say('light map baked')
    L = A[:, :, :3]

    def edges(L):
        for p in lit:
            x, y, w, h, _ = p['at']
            r = L[y:y + h, x:x + w]
            r[0], r[-1] = r[1], r[-2]
            r[:, 0], r[:, -1] = r[:, 1].copy(), r[:, -2].copy()
        return L
    L = edges(L)
    # what lies inside a closed thing is black: fill it from around, so nothing dark creeps out along the joint
    L = denoise(L, pyoidn.OIDN_FILTER_TYPE_RT_LIGHTMAP)
    L = edges(L)

    def soft(r, axis, sig):
        n = r.shape[axis]
        d = np.arange(n)[:, None] - np.arange(n)[None]
        k = np.exp(-(d / sig) ** 2 / 2)
        k /= k.sum(1, keepdims=True)
        return np.moveaxis(np.tensordot(k, r, (1, axis)), 0, axis)
    # the denoiser cannot judge narrow strips (mouldings, frames): they are smoothed along their length instead
    raw = edges(A[:, :, :3].copy())
    for p in lit:
        x, y, w, h, _ = p['at']
        if min(w, h) <= 12:
            r = raw[y:y + h, x:x + w]
            for ax in (0, 1):
                r = soft(r, ax, 3.0 if r.shape[ax] > 12 else 1.6)
            L[y:y + h, x:x + w] = r
    if S.fine:
        # the same light on surfaces tilted along the wall (T) and up the wall (B): what the shader needs to light the bumps of brick, cloth and wood
        me = shell.data
        n = E2B(solid['n'])
        up = np.abs(n[:, 2]) > .9
        # the axes of the shader, which counts in three.js: T = x lying along the surface (floors) or up x normal (walls); B = normal x T
        n3 = solid['n'] * [1, 1, -1]
        T3 = np.where(up[:, None], np.array([1.0, 0, 0]) - n3 * n3[:, :1], np.cross(np.array([0, 1.0, 0]), n3))
        T3 /= np.maximum(np.linalg.norm(T3, axis=1, keepdims=True), 1e-9)
        B3 = np.cross(n3, T3)
        at_ = me.attributes.new('tilted', 'FLOAT_VECTOR', 'POINT')
        for t, a, b in TILT:
            t.links.new(a, b)
        lum0 = denoise(edges(A[:, :, :3].copy()), pyoidn.OIDN_FILTER_TYPE_RT_LIGHTMAP) @ np.array([.3, .59, .11])
        G = []
        for ax in (T3, B3):
            t3 = n3 + ax * .7
            t3 /= np.linalg.norm(t3, axis=1, keepdims=True)
            at_.data.foreach_set('vector', T2B(t3).ravel().astype(np.float32))
            me.update()
            q = bake(shell, bakeimg, max(16, spp // 2))[:, :, :3]
            q = denoise(edges(q.copy()), pyoidn.OIDN_FILTER_TYPE_RT_LIGHTMAP) @ np.array([.3, .59, .11])
            G.append((q - lum0 * (1 / math.sqrt(1.49))) / np.maximum(lum0, lum0.mean() * .04) / (.7 / math.sqrt(1.49)))
        D_ = np.stack(G, 2)
        D_ = np.stack([edges(D_[:, :, i:i + 1].copy())[:, :, 0] for i in (0, 1)], 2)
        D_ = (D_[0::2, 0::2] + D_[1::2, 0::2] + D_[0::2, 1::2] + D_[1::2, 1::2]) / 4
        np.save(f'{OUT}/dir.npy', D_)
        for t, a, b in TILT:
            t.links.remove(b.links[0])
        say('direction of the light')
        if fine:
            me = pieces.data
            ca = me.color_attributes.new('light', 'FLOAT_COLOR', 'POINT')
            me.color_attributes.active_color = ca
            sc.cycles.samples = 24 if FAST else S.corner_samples
            for x in bpy.data.objects:
                x.select_set(False)
            pieces.select_set(True)
            bpy.context.view_layer.objects.active = pieces
            bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, target='VERTEX_COLORS')
            C = np.zeros(len(me.vertices) * 4, np.float32)
            me.color_attributes['light'].data.foreach_get('color', C)
            C = C.reshape(-1, 4)[:, :3].astype(float)
            # one light for the corners that lie on one spot and look the same way; then a little smoothing along the mesh, which also closes the corners that stick in another thing
            key = np.round(np.concatenate([CV * 2000, CN * 4], 1)).astype(np.int64)
            _, first, spot = np.unique(key, axis=0, return_index=True, return_inverse=True)
            spot = spot.ravel()
            m = len(first)
            sum_ = np.zeros((m, 3))
            np.add.at(sum_, spot, C)
            c = sum_ / np.bincount(spot, minlength=m)[:, None]
            e = np.concatenate([CF[:, [0, 1]], CF[:, [1, 2]], CF[:, [2, 0]]])
            e = np.unique(np.sort(spot[e], 1), axis=0)
            e = e[e[:, 0] != e[:, 1]]
            like = np.maximum(0, (CN[first][e[:, 0]] * CN[first][e[:, 1]]).sum(1)) ** 4
            for step in range(3):
                w_ = np.zeros(m)
                acc = np.zeros((m, 3))
                l = c.sum(1)
                for a, b in ((0, 1), (1, 0)):
                    np.add.at(w_, e[:, a], like)
                    np.add.at(acc, e[:, a], c[e[:, b]] * like[:, None])
                near = acc / np.maximum(w_, 1e-6)[:, None]
                near[w_ < 1e-3] = c[w_ < 1e-3]
                stuck = (l < .25 * near.sum(1))[:, None]
                c = np.where(stuck, near * .7 + c * .3, c * .6 + near * .4)
            C = c[spot]
            # leaves and glass take the light of the six sides, as everywhere else
            loose = np.zeros(len(CV), bool)
            for k in range(len(CK)):
                if CK[k] != 'solid':
                    loose[np.unique(CF[CM == k])] = True
            for i in fine:
                a = CORNERS[i]
                b = a + sum(len(x.p) for x in PRIMS[S.props[i]['m']])
                w_ = loose[a:b]
                if w_.any():
                    n = CN[a:b][w_]
                    q = n * n
                    l6 = props6[i]
                    C[a:b][w_] = sum(np.where((n[:, k:k + 1] > 0), l6[2 * k], l6[2 * k + 1]) * q[:, k:k + 1] for k in range(3))
            np.save(f'{OUT}/corners.npy', C)
            say('light on corners')
    L = L * gain
    np.save(f'{OUT}/light.npy', L)

# ---------------------------------------------------------------- the room's mirror picture
cam = bpy.data.cameras.new('c')
cam.type = 'PANO'
cam.panorama_type = 'EQUIRECTANGULAR'
co = bpy.data.objects.new('c', cam)
at = S.envat or [(S.room[0] + S.room[1]) / 2, 1.7, (S.room[4] + S.room[5]) / 2]
co.location = B(at)
co.rotation_euler = Euler((math.pi / 2, 0, 0))  # looks along Blender +y = engine +z, up = +z
sc.collection.objects.link(co)
sc.camera = co
EW = 1024 if S.fine else 512
sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = (EW, EW // 2, 100)
sc.cycles.samples = 48 if FAST else 160
sc.render.image_settings.file_format = 'OPEN_EXR'
sc.render.image_settings.color_mode = 'RGB'
sc.render.filepath = os.path.abspath(f'{OUT}/env.exr')
bpy.ops.render.render(write_still=True)
im = bpy.data.images.load(sc.render.filepath)
px = np.empty(EW * EW // 2 * 4, np.float32)
im.pixels.foreach_get(px)
os.remove(sc.render.filepath)
Env = denoise(px.reshape(EW // 2, EW, 4)[::-1, :, :3], pyoidn.OIDN_FILTER_TYPE_RT) * gain
np.save(f'{OUT}/env.npy', Env)
say('mirror picture')

# ---------------------------------------------------------------- write
if '--env-only' in FLAGS:
    L = np.load(f'{OUT}/light.npy')
rng = S.range or float(np.clip(np.percentile(L.max(2), 99.7) * 1.1, 1.0, 8.0))
enc = lambda a, g: (np.clip(a / g[0], 0, 1) ** g[1] * 255 + .5).astype(np.uint8)
Image.fromarray(enc(L, (rng, 1 / 2.2))).save(f'{OUT}/light.png')
erng = float(np.clip(np.percentile(Env.max(2), 99.6), 1.0, 12.0))
Image.fromarray(enc(Env, (erng, .5))).save(f'{OUT}/env.png')
b64 = lambda a: base64.b64encode(enc(a * gain, (rng, .5)).tobytes()).decode()
batches = {}
where = {}
for i, p in enumerate(S.props):
    key = (p['m'], bool(p['wind']), i in CORNERS, bool(p['hangs']))
    where.setdefault(key, []).append(i)
    b = batches.setdefault(key, dict(m=p['m'], i=[], l=[], w=1 if p['wind'] else 0, h=1 if p['hangs'] else 0))
    b['i'] += [round(p['x'], 3), round(p['y'], 3), round(-p['z'], 3), round(math.pi - math.radians(p['ry']), 4), round(p['s'], 3), round(math.radians(p['tilt']), 4)]
    b['l'].append(props6[i])
props = []
if S.fine:
    C = np.load(f'{OUT}/corners.npy') if fine else np.zeros((0, 3))
    Image.fromarray(np.dstack([np.clip(np.load(f'{OUT}/dir.npy') / 3 + .5, 0, 1) * 255 + .5, np.full((SIZE // 2, SIZE // 2, 1), 128.0)]).astype(np.uint8)).save(f'{OUT}/dir.png')
    run, out = 0, []
    for key, b in batches.items():
        if key[2]:
            b['v'] = run
            for i in where[key]:
                n = sum(len(x.p) for x in PRIMS[key[0]])
                out.append(enc(C[CORNERS[i]:CORNERS[i] + n] * gain, (rng, .5)))
                run += n
    open(f'{OUT}/corners.bin', 'wb').write(np.concatenate(out).tobytes() if out else b'')
for b in batches.values():
    b['l'] = b64(np.array(b['l']))
    for k in ('w', 'h'):
        if not b[k]:
            del b[k]
    props.append(b)


def three_box(b):
    x0, x1, y0, y1, z0, z1 = b
    return [round(v, 3) for v in (x0, x1, y0, y1, -z1, -z0)]


g3 = grid6[::-1]  # rows run along three.js +z = engine -z
scene = dict(id=S.id, room=three_box(S.room), env=dict(at=[at[0], at[1], -at[2]], range=round(erng, 3), box=three_box(S.envbox or S.room), strength=S.envgain), range=round(rng, 4), exposure=S.exposure,
             props=props, fx=S.fx, occ=[three_box(o) for o in S.occ], grid=dict(x=gx0, z=-gz1, stepx=round(gsx, 4), stepz=round(gsz, 4), nx=gnx, nz=gnz, l=b64(g3)),
             sky=dict(name=S.sky.get('picture', S.sky['name']), band=S.sky.get('band', SKY[S.sky['name']]['band']), turn=S.sky.get('turn', 0), gain=S.sky.get('gain', 1), **({'tint': S.sky['tint']} if S.sky.get('tint') else {})) if S.sky else None,
             fog=S.fog, **({'fine': 1} if S.fine else {}))
mats = {n: dict(kind=m.kind, tex=m.tex, gloss=m.gloss, rough=m.rough, metal=m.metal, double=m.double, picture=m.picture, hangs=m.hangs) for n, m in S.mats.items() if any(p['mat'] == n for p in S.patches)}
json.dump(dict(scene=scene, mats=mats, seats=S.seat_tops, solids=[[round(v, 3) for v in s] for s in S.solids + [tuple_ for tuple_ in S.colliders_extra]]), open(f'{OUT}/scene.json', 'w'))
arr = {}
for key, m in (('a', solid), ('b', extra)):
    if m:
        P3 = m['p'] * [1, 1, -1]
        N3 = m['n'] * [1, 1, -1]
        q = m['q']  # engine front faces are clockwise in left-handed axes; flipping z makes them counter-clockwise in three.js
        tri = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])
        mi = np.concatenate([m['m'], m['m']])
        # keep only real triangles
        e1, e2 = P3[tri[:, 1]] - P3[tri[:, 0]], P3[tri[:, 2]] - P3[tri[:, 0]]
        cr = np.cross(e1, e2)
        good = np.linalg.norm(cr, axis=1) > 1e-9
        tri, mi, cr = tri[good], mi[good], cr[good]
        s = (cr * N3[tri[:, 0]]).sum(1)
        tri[s < 0] = tri[s < 0][:, ::-1]
        arr.update({f'{key}_p': P3.ravel().astype(np.float32), f'{key}_n': N3.ravel().astype(np.float32), f'{key}_uv': m['uv'].ravel().astype(np.float32), f'{key}_lm': m['lm'].ravel().astype(np.float32),
                    f'{key}_c': m['c'].ravel().astype(np.float32), f'{key}_t': tri.ravel().astype(np.uint32), f'{key}_k': mi.astype(np.int32)})
        json.dump(m['names'], open(f'{OUT}/names_{key}.json', 'w'))
np.savez(f'{OUT}/shell.npz', **arr)
say('written; range %.2f' % rng, 'triangles', sum(len(v) // 3 for k, v in arr.items() if k.endswith('_t')))
