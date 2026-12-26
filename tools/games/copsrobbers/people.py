"""
Hırsız Polis, sample pictures: the app's two avatars in the registered clothes, standing in a moment of a registered clip, with a mask or a cap.
Used by street.py. The skin is worked out here (not by Blender), so every garment follows the same skeleton.
"""
import base64, json, math, struct
import bpy, numpy as np
from mathutils import Matrix, Quaternion, Vector
CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}; NC = dict(SCALAR=1, VEC2=2, VEC3=3, VEC4=4, MAT4=16)
_f = {}
BACK = 0.0   # behind this the mask is only a ribbon around the head, without holes for the eyes
def load(p):
    if p not in _f: b = open(p, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; _f[p] = json.loads(b[20:20 + n]), b[28 + n:]
    return _f[p]
def acc(g, b, i):
    a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; t = CT[a['componentType']]; n = NC[a['type']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); s = v.get('byteStride') or n * t().itemsize
    x = np.stack([np.frombuffer(b, t, n, o + k * s) for k in range(a['count'])]) if s != n * t().itemsize else np.frombuffer(b, t, a['count'] * n, o).reshape(-1, n)
    x = x.astype(np.float64); return x / np.iinfo(t).max if a.get('normalized') else x
def pose(repo, clip, t):
    """name -> turn (and the hips' place) at second t; clip = 'file:name'"""
    f, c = clip.split(':'); g, b = load(f"{repo}/assets/{'avatars' if f == 'avatar' else 'games/' + f}/clips.glb"); an = [a for a in g['animations'] if a['name'] == c][0]; out = {}
    for ch in an['channels']:
        s = an['samplers'][ch['sampler']]; ti = acc(g, b, s['input'])[:, 0]; y = acc(g, b, s['output']); i = int(np.clip(np.searchsorted(ti, t), 1, len(ti) - 1)) if len(ti) > 1 else 0; j = max(i - 1, 0)
        u = float(np.clip((t - ti[j]) / max(ti[i] - ti[j], 1e-6), 0, 1)); n = g['nodes'][ch['target']['node']]['name'].replace('.', ''); k = ch['target']['path']
        out[n, k] = Quaternion((y[j][3], *y[j][:3])).slerp(Quaternion((y[i][3], *y[i][:3])), u) if k == 'rotation' else Vector(y[j] * (1 - u) + y[i] * u)
    return out
def joints(g, p):
    par = {c: i for i, n in enumerate(g['nodes']) for c in n.get('children', [])}; W = {}
    def w(i):
        if i in W: return W[i]
        n = g['nodes'][i]; nm = n.get('name', '').replace('.', ''); r = n.get('rotation', [0, 0, 0, 1])
        m = Matrix.LocRotScale(p.get((nm, 'translation'), Vector(n.get('translation', (0, 0, 0)))), p.get((nm, 'rotation'), Quaternion((r[3], *r[:3]))), Vector(n.get('scale', (1, 1, 1))))
        W[i] = w(par[i]) @ m if i in par else m; return W[i]
    return {n.get('name', '').replace('.', ''): np.array(w(i)) for i, n in enumerate(g['nodes'])}
def mat(repo, base, tint=None, mask=False, sex='male', rough=.62):
    m = bpy.data.materials.new(base); m.use_nodes = True; n, l = m.node_tree.nodes, m.node_tree.links; s = n['Principled BSDF']; s.inputs['Roughness'].default_value = rough
    t = n.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(f'{repo}/assets/avatars/{base}', check_existing=True); c = t.outputs[0]
    def mix(kind, a, b, f=1.0):
        x = n.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = kind
        x.inputs[0].default_value = 1.0 if not hasattr(f, 'links') else 0
        if hasattr(f, 'links'): l.new(f, x.inputs[0])
        l.new(a, x.inputs[6]); x.inputs[7].default_value = (*b, 1); return x.outputs[2]
    if tint == 'stripes':   # a burglar's jersey: rings around body and sleeves, by the place in the rest pose
        at = n.new('ShaderNodeAttribute'); at.attribute_name = 'rest'; xyz = n.new('ShaderNodeSeparateXYZ'); l.new(at.outputs['Vector'], xyz.inputs[0]); o = {}
        for k, i in (('arm', 0), ('body', 1)):
            v = xyz.outputs[i]; q = v
            for op, z in (('ABSOLUTE', None), ('MULTIPLY', 13.5), ('FRACT', None), ('GREATER_THAN', .5)):
                x = n.new('ShaderNodeMath'); x.operation = op; l.new(q, x.inputs[0]); q = x.outputs[0]
                if z is not None: x.inputs[1].default_value = z
            o[k] = q
        ab = n.new('ShaderNodeMath'); ab.operation = 'ABSOLUTE'; l.new(xyz.outputs[0], ab.inputs[0]); far = n.new('ShaderNodeMath'); far.operation = 'GREATER_THAN'; far.inputs[1].default_value = .215; l.new(ab.outputs[0], far.inputs[0])
        pick = n.new('ShaderNodeMix'); l.new(far.outputs[0], pick.inputs[0]); l.new(o['body'], pick.inputs[2]); l.new(o['arm'], pick.inputs[3]); base2 = n.new('ShaderNodeMix'); base2.data_type = 'RGBA'; l.new(pick.outputs[0], base2.inputs[0]); base2.inputs[6].default_value = (.02, .02, .025, 1); base2.inputs[7].default_value = (.82, .8, .75, 1); c = base2.outputs[2]
    elif tint: c = mix('MULTIPLY', c, tint)
    if mask:   # a burglar's mask, drawn over the skin by the place of the face in the rest pose (eyes: engine/faceLandmarks.ts)
        at = n.new('ShaderNodeAttribute'); at.attribute_name = 'rest'; xyz = n.new('ShaderNodeSeparateXYZ'); l.new(at.outputs['Vector'], xyz.inputs[0])
        def f(op, a, b=None):
            x = n.new('ShaderNodeMath'); x.operation = op
            for i, v in enumerate((a, b)):
                if v is None: continue
                if hasattr(v, 'links'): l.new(v, x.inputs[i])
                else: x.inputs[i].default_value = v
            return x.outputs[0]
        X, Y = xyz.outputs[0], xyz.outputs[1]; ax = f('ABSOLUTE', X)
        band = f('LESS_THAN', f('ABSOLUTE', f('SUBTRACT', Y, 1.757)), f('ADD', .031, f('MULTIPLY', f('COSINE', f('MULTIPLY', ax, 62.0)), -.005)))
        dx, dy = f('DIVIDE', f('SUBTRACT', ax, .0425), .029), f('DIVIDE', f('SUBTRACT', Y, 1.751), .0165)
        c = mix('MIX', c, (.012, .012, .016), f('MULTIPLY', band, f('MAXIMUM', f('GREATER_THAN', f('ADD', f('MULTIPLY', dx, dx), f('MULTIPLY', dy, dy)), 1.0), f('LESS_THAN', xyz.outputs[2], BACK))))
    l.new(c, s.inputs['Base Color'])
    import os
    k = f'{repo}/assets/avatars/' + base.replace('_base.jpg', '_alpha.png')
    if '_hair_' in base and os.path.exists(k): a = n.new('ShaderNodeTexImage'); a.image = bpy.data.images.load(k, check_existing=True); a.image.colorspace_settings.name = 'Non-Color'; l.new(a.outputs[0], s.inputs['Alpha'])
    k = f'{repo}/assets/avatars/' + base.replace('_base.jpg', '_normal.jpg')
    if os.path.exists(k): a = n.new('ShaderNodeTexImage'); a.image = bpy.data.images.load(k, check_existing=True); a.image.colorspace_settings.name = 'Non-Color'; q = n.new('ShaderNodeNormalMap'); l.new(a.outputs[0], q.inputs['Color']); l.new(q.outputs[0], s.inputs['Normal'])
    return m
def person(repo, sex, wear, clip, t, loc, yaw, mask=False, extras=()):
    """wear: garment id or (id, tint). extras: functions(name of a bone's matrix getter) -> objects in rest space of a bone. Faces -y at yaw 0."""
    A = f'{repo}/assets/avatars/'; p = pose(repo, clip, t); hide = None; objs = []; g0, b0 = load(A + sex + '.glb'); J = joints(g0, p); R0 = joints(g0, {})
    turn = np.array(Matrix.Translation(loc) @ Matrix.Rotation(math.radians(yaw), 4, 'Z') @ Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1))))
    items = [(w if isinstance(w, tuple) else (w, None)) for w in wear]
    for w, _ in items:
        g, _b = load(f'{A}clothes/{w}.glb'); e = (g['meshes'][0].get('extras') or {}).get('hidesBodyTriangles')
        if e: bits = np.unpackbits(np.frombuffer(base64.b64decode(e['mask'] + '==='), np.uint8), bitorder='little')[:e['count']]; bits = np.pad(bits, (0, e['count'] - len(bits))); hide = bits if hide is None else hide | bits
    for w, tint in [(None, None)] + items:
        g, b = load(f'{A}clothes/{w}.glb') if w else (g0, b0); pr = g['meshes'][0]['primitives'][0]; at = pr['attributes']; P, N, UV, JI, WE = [acc(g, b, at[k]) for k in ('POSITION', 'NORMAL', 'TEXCOORD_0', 'JOINTS_0', 'WEIGHTS_0')]; I = acc(g, b, pr['indices']).astype(int).reshape(-1, 3)
        if w is None and hide is not None and len(hide) == len(I): I = I[hide == 0]
        sk = g['skins'][0]; ib = acc(g, b, sk['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1); M = np.stack([J[g['nodes'][j]['name'].replace('.', '')] @ ib[k] for k, j in enumerate(sk['joints'])])
        WE = WE / WE.sum(1, keepdims=True); S = np.einsum('vk,vkij->vij', WE, M[JI.astype(int)]); V = np.einsum('vij,vj->vi', S, np.c_[P, np.ones(len(P))]); V = (turn @ np.c_[V[:, :3], np.ones(len(V))].T).T[:, :3]
        me = bpy.data.meshes.new(w or sex); me.from_pydata(V.tolist(), [], I.tolist()); uv = me.uv_layers.new(); lv = np.array([l.vertex_index for l in me.loops]); uv.data.foreach_set('uv', np.c_[UV[lv, 0], 1 - UV[lv, 1]].ravel())
        me.attributes.new('rest', 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', P.ravel()); me.shade_smooth()
        me.materials.append(mat(repo, f'clothes/{w}_base.jpg' if w else f'{sex}_base.jpg', tint, mask and not w, sex)); o = bpy.data.objects.new(w or sex, me); bpy.context.collection.objects.link(o); objs.append(o)
    def follow(bone): n = 'mixamorig:' + bone; return Matrix(turn @ J[n] @ np.linalg.inv(R0[n]) @ np.array(Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, -1, 0, 0), (0, 0, 0, 1)))))   # rest place in Blender's axes -> now
    for bone, make in extras:
        for o in make(): o.matrix_world = follow(bone) @ o.matrix_world; objs.append(o)
    return objs
