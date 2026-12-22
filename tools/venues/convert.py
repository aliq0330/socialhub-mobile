"""Venue prop pipeline, step 1 (Blender): one source model -> a clean, normalised mesh + two small pictures.

  python -I convert.py <models.json> <source dir> <work dir> [shard of] [id ...]

Reads glTF/GLB sources (Poly Haven folders in <source>/ph/<id>/, Objaverse files in <source>/glb/<uid>.glb) and writes for every model
<work>/<id>.npz (positions, normals, uv, vertex data, triangles by class) and <id>_c.png (base colour) / <id>_n.png (normal xy + roughness, or alpha for leaves).
Vertex data: metalness, light given off, ambient occlusion. Step 2 (pack.mjs) simplifies the mesh and writes the GLB the app loads.
Model space: three.js axes (y up), the front looks along +z, the foot stands on y = 0, metres.
"""
import json, math, os, re, sys, traceback
import bpy
import numpy as np
from mathutils import Matrix, Vector

CFG, SRC, OUT = sys.argv[1:4]
rest = sys.argv[4:]
shard, of = (int(rest[0]), int(rest[1])) if len(rest) >= 2 and rest[0].isdigit() else (0, 1)
only = [a for a in rest if not a.isdigit()]
MODELS = json.load(open(CFG))
os.makedirs(OUT, exist_ok=True)


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.device = 'CPU'
    s.cycles.samples = 1
    s.cycles.use_denoising = False
    s.render.threads_mode = 'FIXED'
    s.render.threads = 2
    s.view_settings.view_transform = 'Standard'
    w = bpy.data.worlds.new('w')
    s.world = w


def principled(mat):
    if not mat or not mat.node_tree:
        return None
    for n in mat.node_tree.nodes:
        if n.type == 'BSDF_PRINCIPLED':
            return n
    return None


def linked_image(sock):
    """The picture behind a socket and the constant factor in front of it (glTF importer layouts)."""
    seen = 0
    while sock.is_linked and seen < 6:
        n = sock.links[0].from_node
        if n.type == 'TEX_IMAGE':
            return n
        nxt = None
        for i in n.inputs:
            if i.is_linked:
                nxt = i
                break
        if nxt is None:
            return None
        sock = nxt
        seen += 1
    return None


def value_of(sock):
    v = sock.default_value
    return tuple(v)[:3] if hasattr(v, '__len__') else float(v)


def material_class(mat, spec):
    """0 solid, 1 cut-out (leaves, nets), 2 glass."""
    if mat is None:
        return 0
    for key, cls in (('glass', 2), ('cut', 1), ('solid', 0)):
        if spec.get(key) and re.search(spec[key], mat.name, re.I):
            return cls
    p = principled(mat)
    if p is None:
        return 0
    a = p.inputs['Alpha']
    tr = p.inputs['Transmission Weight']
    if not tr.is_linked and tr.default_value > 0.5:
        return 2
    if not a.is_linked:
        return 2 if a.default_value < 0.9 else 0
    t = linked_image(a)
    if t and t.image and t.image.size[0]:
        px = np.array(t.image.pixels[:], dtype=np.float32)
        al = px[3::4] if t.image.channels == 4 else px[0::t.image.channels]
        if al.min() > 0.9:
            return 0
        mid = np.mean((al > 0.1) & (al < 0.9))
        return 2 if mid > 0.5 else 1
    return 0


def join_all(spec):
    dg = bpy.context.evaluated_depsgraph_get()
    drop = re.compile(spec['drop'], re.I) if spec.get('drop') else None
    keep = re.compile(spec['keep'], re.I) if spec.get('keep') else None
    made = []
    for o in list(bpy.context.scene.objects):
        if o.type != 'MESH':
            continue
        label = o.name + '|' + o.data.name
        if drop and drop.search(label):
            continue
        if keep and not keep.search(label):
            continue
        ev = o.evaluated_get(dg)
        me = bpy.data.meshes.new_from_object(ev, preserve_all_data_layers=True, depsgraph=dg)
        me.transform(o.matrix_world)
        if o.matrix_world.determinant() < 0:
            me.flip_normals()
        if not me.polygons:
            continue
        for uv in list(me.uv_layers)[1:]:
            me.uv_layers.remove(uv)
        if not me.uv_layers:
            me.uv_layers.new(name='src')
        me.uv_layers[0].name = 'src'
        for ca in list(me.color_attributes):
            if not spec.get('vcol'):
                me.color_attributes.remove(ca)
        ob = bpy.data.objects.new('p', me)
        made.append(ob)
    for o in list(bpy.context.scene.objects):
        bpy.data.objects.remove(o)
    for o in made:
        bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.objects.active = made[0]
    for o in made:
        o.select_set(True)
    if len(made) > 1:
        bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    if spec.get('dropmat'):
        r = re.compile(spec['dropmat'], re.I)
        bad = {i for i, s in enumerate(ob.material_slots) if s.material and r.search(s.material.name)}
        delete_faces(ob, lambda p: p.material_index in bad)
    if spec.get('box'):  # keep only what lies in this part of the source's bounding box (fractions x0,x1,y0,y1,z0,z1 in Blender axes)
        b = spec['box']
        co = np.array([v.co[:] for v in ob.data.vertices])
        lo, hi = co.min(0), co.max(0)
        rel = (co - lo) / np.maximum(hi - lo, 1e-9)
        comp = components(ob)
        ok = set()
        for c in np.unique(comp):
            m = rel[comp == c].mean(0)
            if b[0] <= m[0] <= b[1] and b[2] <= m[1] <= b[3] and b[4] <= m[2] <= b[5]:
                ok.add(int(c))
        delete_faces(ob, lambda p: int(comp[p.vertices[0]]) not in ok)
    return ob


def components(ob):
    me = ob.data
    parent = np.arange(len(me.vertices))

    def find(a):
        while parent[a] != a:
            parent[a] = parent[parent[a]]
            a = parent[a]
        return a

    # weld by position first, so split seams stay together
    key = {}
    for v in me.vertices:
        k = (round(v.co.x, 5), round(v.co.y, 5), round(v.co.z, 5))
        if k in key:
            parent[find(v.index)] = find(key[k])
        else:
            key[k] = v.index
    for e in me.edges:
        a, b = find(e.vertices[0]), find(e.vertices[1])
        if a != b:
            parent[a] = b
    return np.array([find(i) for i in range(len(me.vertices))])


def delete_faces(ob, bad):
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    flags = [bad(p) for p in ob.data.polygons]
    bm.faces.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[bm.faces[i] for i, f in enumerate(flags) if f], context='FACES')
    bm.to_mesh(ob.data)
    bm.free()


def normalise(ob, spec):
    me = ob.data
    me.transform(Matrix.Rotation(math.radians(spec.get('rx', 0)), 4, 'X'))
    me.transform(Matrix.Rotation(math.radians(spec.get('yaw', 0)), 4, 'Z'))
    co = np.array([v.co[:] for v in me.vertices])
    lo, hi = co.min(0), co.max(0)
    size = hi - lo
    if 'h' in spec:
        k = spec['h'] / size[2]
    elif 'w' in spec:
        k = spec['w'] / size[0]
    elif 'd' in spec:
        k = spec['d'] / size[1]
    else:
        k = spec.get('k', 1.0)
    st = spec.get('stretch', [1, 1, 1])
    c = (lo + hi) / 2
    base = hi[2] if spec.get('hang') else lo[2]
    if spec.get('mid'):
        base = c[2]
    me.transform(Matrix.Diagonal((k * st[0], k * st[1], k * st[2], 1)) @ Matrix.Translation(Vector((-c[0], -c[1], -base))))
    me.update()


def predecimate(ob, limit):
    n = sum(len(p.vertices) - 2 for p in ob.data.polygons)
    if n > limit:
        m = ob.modifiers.new('d', 'DECIMATE')
        m.ratio = limit / n
        bpy.ops.object.modifier_apply(modifier='d')


def bake_image(ob, mats, name, size, setup, color=False, kind='EMIT'):
    img = bpy.data.images.new(name, size, size, alpha=False, float_buffer=not color)
    if not color:
        img.colorspace_settings.name = 'Non-Color'
    undo = []
    for m in mats:
        nt = m.node_tree
        t = nt.nodes.new('ShaderNodeTexImage')
        t.image = img
        nt.nodes.active = t
        for n in nt.nodes:
            n.select = n == t
        undo.append(setup(m) if setup else None)
    bpy.context.scene.render.bake.margin = 6
    bpy.ops.object.bake(type=kind, margin=6, use_clear=True)
    for m, u in zip(mats, undo):
        if u:
            u()
        nt = m.node_tree
        nt.nodes.remove(nt.nodes.active)
    a = np.array(img.pixels[:], dtype=np.float32).reshape(size, size, 4)[::-1, :, :3].copy()
    return a


def emit_from(sockname, scale=None):
    """Rewires the material so that it gives off the value of one Principled input."""
    def setup(m):
        nt = m.node_tree
        out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL' and n.is_active_output)
        old = out.inputs['Surface'].links[0].from_socket if out.inputs['Surface'].is_linked else None
        e = nt.nodes.new('ShaderNodeEmission')
        p = principled(m)
        src = p.inputs[sockname] if p else None
        if p is None:
            e.inputs['Color'].default_value = (0.6, 0.6, 0.6, 1)
        elif src.is_linked:
            nt.links.new(src.links[0].from_socket, e.inputs['Color'])
        else:
            v = src.default_value
            e.inputs['Color'].default_value = tuple(v)[:4] if hasattr(v, '__len__') else (v, v, v, 1)
        if sockname == 'Emission Color' and p:
            s = p.inputs['Emission Strength']
            if s.is_linked:
                nt.links.new(s.links[0].from_socket, e.inputs['Strength'])
            else:
                e.inputs['Strength'].default_value = min(1.0, s.default_value)
        nt.links.new(e.outputs[0], out.inputs['Surface'])

        def undo():
            nt.nodes.remove(e)
            if old:
                nt.links.new(old, out.inputs['Surface'])
        return undo
    return setup


def bake_vertex(ob, name, setup, mats, kind='EMIT'):
    me = ob.data
    ca = me.color_attributes.new(name=name, type='FLOAT_COLOR', domain='POINT')
    me.color_attributes.active_color = ca
    undo = [setup(m) for m in mats] if setup else []
    bpy.ops.object.bake(type=kind, target='VERTEX_COLORS')
    for u in undo:
        u()
    a = np.zeros(len(me.vertices) * 4, dtype=np.float32)
    me.color_attributes[name].data.foreach_get('color', a)
    a = a.reshape(-1, 4)[:, :3].copy()
    me.color_attributes.remove(me.color_attributes[name])
    return a


def write_png(path, arr):
    from PIL import Image
    Image.fromarray(np.clip(arr * 255 + 0.5, 0, 255).astype(np.uint8)).save(path)


def srgb(x):
    x = np.clip(x, 0, 1)
    return np.where(x <= 0.0031308, x * 12.92, 1.055 * np.power(x, 1 / 2.4) - 0.055)


def resize(arr, size):
    from PIL import Image
    chans = [np.asarray(Image.fromarray(arr[:, :, i].astype(np.float32), 'F').resize((size, size), Image.BOX if arr.shape[0] > size else Image.BILINEAR)) for i in range(arr.shape[2])]
    return np.stack(chans, 2)


def convert(mid, spec):
    reset()
    if spec['src'] == 'ph':
        f = f"{SRC}/ph/{spec['ref']}/{spec['ref']}.gltf"
    else:
        f = f"{SRC}/glb/{spec['ref']}.glb"
    bpy.ops.import_scene.gltf(filepath=f)
    ob = join_all(spec)
    normalise(ob, spec)
    predecimate(ob, spec.get('pre', 60000))
    me = ob.data
    if not me.materials:
        me.materials.append(bpy.data.materials.new('plain'))
    for i, m in enumerate(me.materials):
        if m is None:
            me.materials[i] = bpy.data.materials.new('plain')
    # one user per slot
    mats = []
    for m in me.materials:
        if m not in mats:
            mats.append(m)
    for m in mats:
        m.use_backface_culling = False
        if principled(m) is None:
            m.use_nodes = True
        for n in list(m.node_tree.nodes):
            if n.type == 'TEX_IMAGE' and not n.inputs['Vector'].is_linked:
                u = m.node_tree.nodes.new('ShaderNodeUVMap')
                u.uv_map = 'src'
                m.node_tree.links.new(u.outputs[0], n.inputs['Vector'])
            if n.type == 'UVMAP':
                n.uv_map = 'src'
            if n.type == 'NORMAL_MAP':
                n.uv_map = 'src'
        p = principled(m)
        for key in ('tint', 'rough', 'metal'):
            v = spec.get(key)
            if v is None:
                continue
            for pat, val in (v.items() if isinstance(v, dict) else [('.', v)]):
                if re.search(pat, m.name, re.I) and p:
                    sock = p.inputs[{'tint': 'Base Color', 'rough': 'Roughness', 'metal': 'Metallic'}[key]]
                    if key == 'tint' and isinstance(val, str):
                        val = [int(val[i:i + 2], 16) / 255 for i in (1, 3, 5)]
                        val = [x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in val] + [1]
                    if key == 'tint' and spec.get('mul') and sock.is_linked:
                        mix = m.node_tree.nodes.new('ShaderNodeMix')
                        mix.data_type = 'RGBA'
                        mix.blend_type = 'MULTIPLY'
                        mix.inputs[0].default_value = 1
                        m.node_tree.links.new(sock.links[0].from_socket, mix.inputs[6])
                        mix.inputs[7].default_value = val
                        m.node_tree.links.new(mix.outputs[2], sock)
                        continue
                    for l in list(sock.links):
                        m.node_tree.links.remove(l)
                    sock.default_value = val
    cls = [material_class(m, spec) for m in me.materials]
    uv = np.zeros(len(me.loops) * 2, dtype=np.float32)
    me.uv_layers['src'].data.foreach_get('uv', uv)
    uv = uv.reshape(-1, 2)
    tex = spec.get('tex', 512)
    textured = any(n.type == 'TEX_IMAGE' for m in mats for n in m.node_tree.nodes)
    inside = uv.min() > -0.01 and uv.max() < 1.01 and np.ptp(uv, axis=0).min() > 0.05
    keep = len(mats) == 1 and principled(mats[0]) is not None and textured and inside and not spec.get('atlas')
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    layer = 'src'
    if not keep:
        atlas = me.uv_layers.new(name='atlas')
        me.uv_layers.active = atlas
        atlas.active_render = True
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.004, area_weight=0.3)
        bpy.ops.object.mode_set(mode='OBJECT')
        layer = 'atlas'
        bpy.context.scene.render.bake.margin = 6
    size = min(2048, tex * 2)
    has_n = any(principled(m) and principled(m).inputs['Normal'].is_linked for m in mats)
    has_r = any(principled(m) and principled(m).inputs['Roughness'].is_linked for m in mats)
    cut = 1 in cls
    if keep:  # the pictures as they are: no baking blur
        m = mats[0]
        p = principled(m)

        def img(sock):
            t = linked_image(p.inputs[sock])
            if not t or not t.image or not t.image.size[0]:
                return None
            w, h = t.image.size
            ch = t.image.channels
            a = np.array(t.image.pixels[:], dtype=np.float32).reshape(h, w, ch)[::-1]
            if ch == 1:
                a = np.repeat(a, 4, 2)
            cs = t.image.colorspace_settings.name
            return a, cs

        got = img('Base Color')
        if got is None or spec.get('tint') is not None:
            base = bake_image(ob, mats, 'c', size, emit_from('Base Color'), True)
            base = resize(base, tex)
        else:
            a = got[0]
            f = [1, 1, 1]
            n = p.inputs['Base Color'].links[0].from_node
            if n.type == 'MIX':
                for i in n.inputs:
                    if i.type == 'RGBA' and not i.is_linked:
                        f = list(i.default_value)[:3]
            al = a[:, :, 3:4] if a.shape[2] == 4 else np.ones_like(a[:, :, :1])
            if cut:
                k = (al > 0.4).astype(np.float32)
                base = bleed(a[:, :, :3], k)
            else:
                base = a[:, :, :3]
            base = resize(base, tex) * srgb(np.array(f)) if max(f) < 0.999 or min(f) < 0.999 else resize(base, tex)
            alpha = resize(al, tex)[:, :, 0]
        nm = img('Normal')
        rg = img('Roughness')
        n2 = resize(nm[0][:, :, :2], tex) if nm else None
        rough = resize(rg[0][:, :, 1:2], tex)[:, :, 0] if rg else np.full((tex, tex), p.inputs['Roughness'].default_value, np.float32)
        if cut and 'alpha' not in dir():
            alpha = resize(bake_image(ob, mats, 'a', size, emit_from('Alpha')), tex)[:, :, 0]
    else:
        base = resize(bake_image(ob, mats, 'c', size, emit_from('Base Color'), True), tex)
        rough = resize(bake_image(ob, mats, 'r', size, emit_from('Roughness')), tex)[:, :, 0]
        n2 = resize(bake_image(ob, mats, 'n', size, None, kind='NORMAL'), tex)[:, :, :2] if has_n else None
        alpha = resize(bake_image(ob, mats, 'a', size, emit_from('Alpha')), tex)[:, :, 0] if cut else None
    g = spec.get('gain')
    if g:
        base = np.clip(base * np.array(g if isinstance(g, list) else [g] * 3), 0, 1)
    if spec.get('sat') is not None:
        l = base @ np.array([.3, .59, .11])
        base = np.clip(l[..., None] + (base - l[..., None]) * spec['sat'], 0, 1)
    metal = bake_vertex(ob, 'metal', emit_from('Metallic'), mats)[:, 0]
    emis = bake_vertex(ob, 'emis', emit_from('Emission Color'), mats).max(1)
    if spec.get('noemit'):
        emis[:] = 0
    # parts that shine (lamp shades, bulbs): by material name, or by height (share of the model's height)
    for pat, val in (spec.get('glow') or {}).items():
        for poly in me.polygons:
            m = me.materials[poly.material_index]
            if re.search(pat, m.name, re.I):
                for vi in poly.vertices:
                    emis[vi] = val
    if spec.get('glowz'):
        zs = np.array([v.co.z for v in me.vertices])
        zr = (zs - zs.min()) / np.ptp(zs)
        a, b, val = spec['glowz']
        emis[(zr >= a) & (zr <= b)] = val
    s = bpy.context.scene
    s.cycles.samples = 48
    s.world.light_settings.distance = spec.get('ao', 0.35) * max(ob.dimensions)
    # a floor below, so that the foot of a piece darkens too
    if not spec.get('hang') and not spec.get('mid') and not spec.get('nofloor'):
        d = max(ob.dimensions) * 2
        fm = bpy.data.meshes.new('floor')
        fm.from_pydata([(-d, -d, -0.002), (d, -d, -0.002), (d, d, -0.002), (-d, d, -0.002)], [], [(0, 1, 2, 3)])
        fo = bpy.data.objects.new('floor', fm)
        s.collection.objects.link(fo)
    ao = bake_vertex(ob, 'ao', None, mats, 'AO')[:, 0]
    s.cycles.samples = 1
    me.calc_loop_triangles()
    nt = len(me.loop_triangles)
    tl = np.zeros(nt * 3, np.int32)
    me.loop_triangles.foreach_get('loops', tl)
    tm = np.zeros(nt, np.int32)
    me.loop_triangles.foreach_get('material_index', tm)
    lv = np.zeros(len(me.loops), np.int32)
    me.loops.foreach_get('vertex_index', lv)
    ln = np.array([n.vector[:] for n in me.corner_normals], np.float32)
    co = np.zeros(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get('co', co)
    co = co.reshape(-1, 3)
    uv = np.zeros(len(me.loops) * 2, np.float32)
    me.uv_layers[layer].data.foreach_get('uv', uv)
    uv = uv.reshape(-1, 2)
    P = co[lv]
    P = np.stack([P[:, 0], P[:, 2], -P[:, 1]], 1)
    N = np.stack([ln[:, 0], ln[:, 2], -ln[:, 1]], 1)
    V = np.stack([metal[lv], emis[lv], ao[lv]], 1)
    if 'glassalpha' in spec:
        pass
    klass = np.array([cls[i] if i < len(cls) else 0 for i in tm], np.int32)
    np.savez(f'{OUT}/{mid}.npz', p=P.astype(np.float32), n=N.astype(np.float32), uv=np.clip(np.stack([uv[:, 0], 1 - uv[:, 1]], 1), 0, 1).astype(np.float32), v=np.clip(V, 0, 1).astype(np.float32), t=tl.reshape(-1, 3), k=klass)
    write_png(f'{OUT}/{mid}_c.png', base)
    nr = np.zeros((tex, tex, 3), np.float32)
    nr[:, :, :2] = 0.5 if n2 is None else n2
    nr[:, :, 2] = alpha if cut else rough
    want_n = spec.get('nr', True) and (has_n or has_r or cut)
    if os.path.exists(f'{OUT}/{mid}_n.png'):
        os.remove(f'{OUT}/{mid}_n.png')
    if want_n or cut:
        write_png(f'{OUT}/{mid}_n.png', nr)
    json.dump({'tris': nt, 'size': [round(float(x), 3) for x in np.ptp(P, 0)], 'rough': round(float(np.median(rough)), 3), 'cut': bool(cut), 'mats': [[m.name, c] for m, c in zip(me.materials, cls)], 'kept': bool(keep), 'nr': bool(want_n or cut)}, open(f'{OUT}/{mid}.json', 'w'))
    print('OK', mid, nt, [round(float(x), 2) for x in np.ptp(P, 0)], 'keep' if keep else 'atlas', cls, flush=True)


def bleed(rgb, k):
    """Colours spread outwards from the opaque part, so that a leaf has no white or black rim."""
    from PIL import Image
    h, w = k.shape[:2]
    acc = rgb * k
    out = acc.copy()
    done = k.copy()
    s = 2
    while s <= 256 and s <= min(h, w):
        f = lambda a: np.stack([np.asarray(Image.fromarray(a[:, :, i].astype(np.float32), 'F').resize((max(1, w // s), max(1, h // s)), Image.BOX).resize((w, h), Image.BILINEAR)) for i in range(a.shape[2])], 2)
        c, m = f(acc), f(k)
        hole = (done < 0.5) & (m > 1e-4)
        out = np.where(hole, c / np.maximum(m, 1e-4), out)
        done = np.where(hole, 1, done)
        s *= 2
    return out


ids = only or [m for i, m in enumerate(MODELS) if i % of == shard]
for mid in ids:
    if mid.startswith('_'):
        continue
    sp = MODELS[mid]
    if sp['src'] not in ('ph', 'oj'):
        continue
    if not only and os.path.exists(f'{OUT}/{mid}.json') and json.dumps(sp, sort_keys=True) == (open(f'{OUT}/{mid}.spec').read() if os.path.exists(f'{OUT}/{mid}.spec') else ''):
        continue
    try:
        convert(mid, sp)
        open(f'{OUT}/{mid}.spec', 'w').write(json.dumps(sp, sort_keys=True))
    except Exception as e:
        traceback.print_exc()
        print('FAIL', mid, e, flush=True)
