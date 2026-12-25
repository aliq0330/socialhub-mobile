"""Scenery builder (Blender as a Python module): the licensed models of one world -> one GLB with all of them and one picture.

python3 -I tools/racing/build_models.py <dir with <source name>/m.glb> <out dir> <world>...      (list of models: models.json beside this file)
Per world: <world>.glb (nodes `name`, and `name.1` the far version), <world>_c.jpg (all pictures on one sheet), <world>_e.jpg (lit windows and
lamps, night worlds), <world>_p.jpg (the people's sheet). Corners are stored as whole numbers (KHR_mesh_quantization), about half the size.
People also carry `_RIG`: which leg (sign) and how much, how much lower leg, which arm and how much: the shader makes them walk.
"""
import bpy, sys, math, os, json, struct
import numpy as np
from mathutils import Matrix, Vector
from PIL import Image

src, out = sys.argv[1:3]
SPEC = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'models.json')))
ss = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))


def pixels(im):
    w, h = im.size; a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); return a.reshape(h, w, 4)[::-1]


def load(source, height, yaw):
    """The model standing on the ground, `height` metres tall, front to -Y; and its colour picture."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=f'{src}/{source}/m.glb')
    ms = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    bpy.ops.object.select_all(action='DESELECT')
    for m in ms: m.select_set(True)
    o = ms[0]; bpy.context.view_layer.objects.active = o
    if len(ms) > 1: bpy.ops.object.join()
    bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
    v = np.array([o.matrix_world @ Vector(c) for c in o.bound_box]); lo, hi = v.min(0), v.max(0)
    o.matrix_world = Matrix.Rotation(math.radians(yaw), 4, 'Z') @ Matrix.Scale(height / (hi[2] - lo[2]), 4) @ Matrix.Translation((-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, -lo[2])) @ o.matrix_world
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    imgs = [n.image for n in o.data.materials[0].node_tree.nodes if n.type == 'TEX_IMAGE' and n.image and n.image.colorspace_settings.name == 'sRGB']
    return o, pixels(imgs[0])[..., :3].copy()


def windows(o, c, how):
    """What shines at night: `win` windows switched on at random, `tech` the coloured lamps of machines, `both`."""
    sat = c.max(-1) - c.min(-1)
    tech = c * ss(.22, .5, sat)[..., None] * ss(.35, .7, c.max(-1))[..., None]
    if how == 'tech': return tech
    nt = o.data.materials[0].node_tree; sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 1
    t = nt.nodes.new('ShaderNodeTexImage'); nt.nodes.active = t; em = nt.nodes.new('ShaderNodeEmission'); g = nt.nodes.new('ShaderNodeNewGeometry')
    O = [n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'][0]; old = O.inputs[0].links[0].from_socket; nt.links.new(em.outputs[0], O.inputs[0]); res = []
    for k in ('Position', 'True Normal'):
        im = bpy.data.images.new(k, 1024, 1024, alpha=True, float_buffer=True); im.colorspace_settings.name = 'Non-Color'; im.generated_color = (0, 0, 0, 0)
        t.image = im; nt.links.new(g.outputs[k], em.inputs[0]); bpy.ops.object.bake(type='EMIT', margin=4); res.append(pixels(im))
    nt.links.new(old, O.inputs[0])
    P, N = res
    C = np.asarray(Image.fromarray((np.clip(c, 0, 1) * 255).astype(np.uint8)).resize((1024, 1024), Image.LANCZOS), np.float32) / 255
    L = C.mean(-1); blue = C[..., 2] - C[..., 0]; wall = np.median(L[P[..., 3] > 0])
    win = np.maximum(ss(.05, .16, blue), ss(wall * .8, wall * .55, L)) * (np.abs(N[..., 2]) < .5)
    side = np.abs(N[..., 0]) > np.abs(N[..., 1]); u = np.where(side, P[..., 1], P[..., 0]); z = P[..., 2]
    cell = np.floor(u / 2.4) * 12.9898 + np.floor(z / 3.3) * 78.233 + side * 37.7 + np.sign(np.where(side, N[..., 0], N[..., 1])) * 11.1
    h = np.abs(np.sin(cell) * 43758.5453) % 1; h2 = np.abs(np.sin(cell * 1.7 + 3) * 24634.6345) % 1
    frame = ss(.04, .1, (u / 2.4) % 1) * ss(.96, .9, (u / 2.4) % 1) * ss(.1, .2, (z / 3.3) % 1) * ss(.95, .85, (z / 3.3) % 1)
    street = ss(4.6, 4.2, z)
    on = np.maximum((h > .5) * (.35 + .65 * h2), street * .9)
    warm, cool = np.array([1, .66, .32]), np.array([.62, .82, 1.0])
    E = np.where(h2[..., None] > .7, cool, warm) * (win * frame * on)[..., None]
    if how == 'both': E = np.maximum(E * .7, np.asarray(Image.fromarray((np.clip(tech, 0, 1) * 255).astype(np.uint8)).resize((1024, 1024), Image.LANCZOS), np.float32) / 255 * 1.1)
    return E


def corners(o, person):
    """Triangles as arrays: corners that are alike in place, direction and picture are one."""
    me = o.data; me.calc_loop_triangles(); n = len(me.loops)
    co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    vi = np.empty(n, np.int32); me.loops.foreach_get('vertex_index', vi)
    no = np.empty(n * 3, np.float32); me.corner_normals.foreach_get('vector', no); no = no.reshape(-1, 3)
    uv = np.empty(n * 2, np.float32); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2) % 1.0000001
    tri = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('loops', tri)
    p = co[vi]; p = np.stack([p[:, 0], p[:, 2], -p[:, 1]], 1); q = np.stack([no[:, 0], no[:, 2], -no[:, 1]], 1); uv[:, 1] = 1 - uv[:, 1]
    return p[tri], q[tri], uv[tri]


def rig(p, H):
    x, y = p[:, 0], p[:, 1]; s = np.sign(x) + (x == 0)
    leg = ss(.535 * H, .45 * H, y) * ss(.0, .022 * H, np.abs(x)) * s
    shin = ss(.33 * H, .24 * H, y)
    arm = ss(.108 * H, .135 * H, np.abs(x)) * ss(.41 * H, .44 * H, y) * ss(.83 * H, .77 * H, y) * s
    leg = np.where(np.abs(arm) > .3, 0, leg); shin = np.where(np.abs(arm) > .3, 0, shin)
    return np.stack([leg, shin, arm, ss(.45 * H, .95 * H, y)], 1)


class Glb:
    def __init__(self): self.bin = bytearray(); self.acc, self.views, self.nodes, self.meshes = [], [], [], []
    def add(self, a, ctype, kind, norm=False, target=34962, bounds=False):
        while len(self.bin) % 4: self.bin.append(0)
        v = {'buffer': 0, 'byteOffset': len(self.bin), 'byteLength': a.nbytes, 'target': target}
        if target == 34962: v['byteStride'] = a.nbytes // len(a)
        self.bin += a.tobytes(); self.views.append(v)
        c = {'bufferView': len(self.views) - 1, 'componentType': ctype, 'count': len(a), 'type': kind}
        if norm: c['normalized'] = True
        if bounds: c['min'], c['max'] = a[:, :3].min(0).tolist(), a[:, :3].max(0).tolist()
        self.acc.append(c); return len(self.acc) - 1
    def mesh(self, name, p, n, uv, cell, person_h):
        size = float(np.abs(p).max()); q = np.zeros((len(p), 4), np.int16); q[:, :3] = np.round(p / size * 32767)
        N = np.zeros((len(p), 4), np.int8); N[:, :3] = np.round(n * 127)
        x0, y0, w, h = cell; U = np.round((np.array([x0, y0]) + (uv * .994 + .003) * np.array([w, h])) * 65535).astype(np.uint16)
        R = np.round(rig(p, person_h) * 127).astype(np.int8) if person_h else np.zeros((len(p), 4), np.int8)
        key = np.concatenate([q[:, :3].astype(np.int64), (N[:, :3] // 12).astype(np.int64), (U // 24).astype(np.int64)], 1)
        _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.reshape(-1)
        t = inv.reshape(-1, 3); t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]
        order = np.full(len(first), -1); k = 0          # corners in the order the triangles use them (kind to the chip's memory)
        flat = t.reshape(-1); u_, i_ = np.unique(flat, return_index=True); seq = u_[np.argsort(i_)]; order[seq] = np.arange(len(seq))
        q, N, U, R = q[first][seq], N[first][seq], U[first][seq], R[first][seq]; idx = order[flat]
        att = {'POSITION': self.add(q, 5122, 'VEC3', bounds=True), 'NORMAL': self.add(N, 5120, 'VEC3', True), 'TEXCOORD_0': self.add(U, 5123, 'VEC2', True)}
        if person_h: att['_RIG'] = self.add(R, 5120, 'VEC4', True)
        self.meshes.append({'primitives': [{'attributes': att, 'indices': self.add(idx.astype(np.uint16 if len(q) < 65536 else np.uint32), 5123 if len(q) < 65536 else 5125, 'SCALAR', target=34963)}]})
        s = size / 32767; self.nodes.append({'name': name, 'mesh': len(self.meshes) - 1, 'scale': [s, s, s]}); return len(idx) // 3, len(q)
    def save(self, path):
        while len(self.bin) % 4: self.bin.append(0)
        j = json.dumps({'asset': {'version': '2.0'}, 'extensionsUsed': ['KHR_mesh_quantization'], 'extensionsRequired': ['KHR_mesh_quantization'], 'scene': 0, 'scenes': [{'nodes': list(range(len(self.nodes)))}],
                        'nodes': self.nodes, 'meshes': self.meshes, 'accessors': self.acc, 'bufferViews': self.views, 'buffers': [{'byteLength': len(self.bin)}]}, separators=(',', ':')).encode()
        j += b' ' * (-len(j) % 4)
        open(path, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(j) + len(self.bin)) + struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(self.bin), 0x004E4942) + bytes(self.bin))


def pack(cells, side):
    """Squares of 2^n points on a sheet, biggest first (they always fit without gaps)."""
    at, x, y = {}, 0, 0; free = [(0, 0, side)]
    for name, s in sorted(cells.items(), key=lambda c: -c[1]):
        k = next((i for i, f in sorted(enumerate(free), key=lambda f: f[1][2]) if f[2] >= s), None)
        if k is None: raise SystemExit(f'sheet of {side} is full at {name}')
        x, y, w = free.pop(k)
        while w > s: w //= 2; free += [(x + w, y, w), (x, y + w, w), (x + w, y + w, w)]
        at[name] = (x, y, s)
    print('free on the sheet:', sum(f[2] ** 2 for f in free) / side ** 2); return at


for world in sys.argv[3:]:
    spec = SPEC[world]; glb = Glb(); total = 0
    sheets = {}
    for group, side in (('props', spec.get('sheet', 2048)), ('people', 1024)):
        rows = spec.get(group, {}); 
        if not rows: continue
        at = pack({n: r.get('px', 512 if group == 'props' else 256) for n, r in rows.items()}, side)
        C = np.zeros((side, side, 3), np.uint8); E = np.zeros((side, side, 3), np.uint8)
        for name, r in rows.items():
            person = group == 'people'; H = r.get('h', 1.75); o, c = load(r['src'], H, r.get('yaw', 0)); x, y, s = at[name]
            if r.get('flip'): c = c[:, ::-1]
            if r.get('lit') and spec.get('night'): e = windows(o, c, r['lit'])
            else: e = None
            tile = lambda a: np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).resize((s, s), Image.LANCZOS))
            C[y:y + s, x:x + s] = tile(c * np.array(r.get('tint', [1, 1, 1]), np.float32))
            if e is not None: E[y:y + s, x:x + s] = tile(e)
            made = []
            for level, tris in enumerate(r.get('tris', [1100] if person else [2600, 500])):
                have = len(o.data.polygons)
                if have > tris:
                    d = o.modifiers.new('d', 'DECIMATE'); d.ratio = tris / have; bpy.ops.object.modifier_apply(modifier='d')
                p, n, uv = corners(o, person); made.append(glb.mesh(name + (f'.{level}' if level else ''), p.reshape(-1, 3), n.reshape(-1, 3), uv.reshape(-1, 2), (x / side, y / side, s / side, s / side), H if person else 0))
                if level == 0: dim = (p.reshape(-1, 3).max(0) - p.reshape(-1, 3).min(0)).round(1).tolist()
            print(world, name, r['src'], 'size', dim, 'triangles/corners', made, flush=True)
        q = spec.get('quality', 82)
        Image.fromarray(C).save(f'{out}/{world}_{"c" if group == "props" else "p"}.jpg', quality=q, optimize=True)
        if group == 'props' and spec.get('night'): Image.fromarray(E).resize((side // 2, side // 2), Image.LANCZOS).save(f'{out}/{world}_e.jpg', quality=80, optimize=True)
    glb.save(f'{out}/{world}.glb'); print(world, 'glb', os.path.getsize(f'{out}/{world}.glb') // 1024, 'KB', len(glb.nodes), 'meshes')
