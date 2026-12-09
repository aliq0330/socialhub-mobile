"""Modular garments, hair and accessories.

Garments are *fitted shells*: faces are cut out of the body surface (so every piece fits the exact body of its sex),
pushed out along the vertex normals, hems are snapped flat, then thickened with a Solidify modifier.
Each piece is its own object, skinned to the same humanoid skeleton (weights computed per piece),
so pieces can be exported as separate GLBs and attached to any avatar that uses the SocialHub skeleton.
This is a procedural proxy, not hand-tailored clothing (no seams, folds, buttons, texture).
"""
import math
import bmesh
import bpy
import numpy as np

import sh_spec as S
import sh_body
import sh_rig


# ------------------------------------------------------------------------------------------------
def _mat(name, rgb, rough=0.6, metal=0.0, vcol=False):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    lin = [(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4) for c in rgb]
    b.inputs["Base Color"].default_value = (lin[0], lin[1], lin[2], 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    return m


def make_material(name, rgb, rough=0.6, metal=0.0):
    return _mat(name, rgb, rough, metal)


def _body_arrays(body):
    me = body.data
    n = len(me.vertices)
    co = np.empty(n * 3); me.vertices.foreach_get("co", co); co = co.reshape(n, 3)
    nr = np.empty(n * 3); me.vertices.foreach_get("normal", nr); nr = nr.reshape(n, 3)
    return co, nr


def shell_from_faces(body, face_pred, name, offset, thick, vert_fix=None, mat=None, solidify=True, smooth_boundary=0):
    """face_pred(centroids)->bool mask; offset(co, nr)->(N,) metres; vert_fix(co)->co."""
    me = body.data
    co, nr = _body_arrays(body)
    polys = [list(p.vertices) for p in me.polygons]
    cen = np.array([co[v].mean(0) for v in polys])
    mask = face_pred(cen)
    sel = [polys[i] for i in np.nonzero(mask)[0]]
    used = sorted({v for f in sel for v in f})
    remap = {v: i for i, v in enumerate(used)}
    off = offset(co[used], nr[used])
    nco = co[used] + nr[used] * off[:, None]
    if vert_fix is not None:
        nco = vert_fix(nco)
    if smooth_boundary:
        nco = _smooth_boundary(nco, [[remap[v] for v in f] for f in sel], smooth_boundary)
    nme = bpy.data.meshes.new(name + "_mesh")
    nme.from_pydata([tuple(c) for c in nco], [], [[remap[v] for v in f] for f in sel])
    nme.update()
    ob = bpy.data.objects.new(name, nme)
    bpy.context.collection.objects.link(ob)
    for p in nme.polygons:
        p.use_smooth = True
    if solidify:
        bpy.context.view_layer.objects.active = ob
        ob.select_set(True)
        m = ob.modifiers.new("Solid", "SOLIDIFY")
        m.thickness = thick
        m.offset = -1.0
        m.use_rim = True
        bpy.ops.object.modifier_apply(modifier="Solid")
        ob.select_set(False)
    if mat is not None:
        ob.data.materials.append(mat)
    return ob


def _smooth_boundary(co, faces, iters):
    from collections import defaultdict
    ec = defaultdict(int)
    for f in faces:
        for i in range(len(f)):
            a, b = f[i], f[(i + 1) % len(f)]
            ec[(min(a, b), max(a, b))] += 1
    nb = defaultdict(set)
    for (a, b), c in ec.items():
        if c == 1:
            nb[a].add(b)
            nb[b].add(a)
    co = co.copy()
    for _ in range(iters):
        new = co.copy()
        for v, ns in nb.items():
            new[v] = 0.5 * co[v] + 0.5 * np.mean([co[n] for n in ns], axis=0)
        co = new
    return co


def _neck_cut(cen, sex, r=0.078, z0=1.465):
    zs = 0.944 if sex == "female" else 1.0
    cy = 0.0
    rr = r * (0.88 if sex == "female" else 1.0)
    return ((cen[:, 0] / rr) ** 2 + ((cen[:, 1] - 0.008) / (rr * 1.08)) ** 2 < 1.0) & (cen[:, 2] > z0 * zs - 0.01)


def top(body, sex, name, hem, sleeve_x, off, thick, mat, open_front=0.0, neck_r=0.078, strap=False, sleeveless=False,
        top_z=None):
    """T-shirt / jacket style top.  sleeve_x: lateral limit of the sleeve (None = sleeveless)."""
    zs = 0.944 if sex == "female" else 1.0
    arm_s = 0.84 if sex == "female" else 1.0
    sx_end = None if sleeve_x is None else sleeve_x * arm_s
    zsh = 1.452 * zs

    def pred(cen):
        ok = (cen[:, 2] >= hem) & (cen[:, 2] <= (1.60 * zs if top_z is None else top_z))
        # legs/head exclusions
        ok &= ~((cen[:, 2] < 1.0 * zs + 0.0) & (np.abs(cen[:, 0]) > 0.19) & (cen[:, 2] < 1.1))
        if sx_end is None:
            ok &= np.abs(cen[:, 0]) <= 0.19 * (0.84 if sex == "female" else 1.0) + (0.0 if not sleeveless else -0.0)
        else:
            ok &= np.abs(cen[:, 0]) <= sx_end
        ok &= ~_neck_cut(cen, sex, neck_r)
        # neck column
        ok &= ~((np.abs(cen[:, 0]) < 0.085) & (cen[:, 2] > 1.50 * zs) & ~(cen[:, 2] < 0))
        if strap:
            pass
        if open_front > 0:
            ok &= ~((np.abs(cen[:, 0]) < open_front) & (cen[:, 1] < 0.0))
        return ok

    def offset(co, nr):
        o = np.full(len(co), off)
        o = o + 0.4 * off * np.clip((1.30 * zs - co[:, 2]) / 0.3, 0, 1)         # looser toward the hem
        if sex == 'female':
            o = o + 0.024 * np.exp(-((co[:, 2] - 1.30 * zs) ** 2) / 0.006) * (nr[:, 1] < -0.15)   # room for the bust
        return o

    def fix(c):
        c = c.copy()
        c[:, 2] = np.maximum(c[:, 2], hem)
        if sx_end is not None:
            sgn = np.sign(c[:, 0])
            big = (np.abs(c[:, 0]) > sx_end) & (c[:, 2] > 1.25 * zs)
            c[big, 0] = sgn[big] * sx_end
        return c
    return shell_from_faces(body, pred, name, offset, thick, fix, mat)


def crop_top(body, sex, name, hem, top_z, off, thick, mat, strap=True):
    zs = 0.944 if sex == "female" else 1.0
    arm_s = 0.84 if sex == "female" else 1.0

    def pred(cen):
        ok = (cen[:, 2] >= hem) & (cen[:, 2] <= top_z) & (np.abs(cen[:, 0]) <= 0.20 * arm_s)
        if strap:
            xs = np.abs(cen[:, 0])
            st = (xs > 0.040) & (xs < 0.064) & (cen[:, 2] > top_z - 0.01) & (cen[:, 2] < 1.505 * zs) & (np.abs(cen[:, 1]) < 0.125)
            ok = ok | st
        return ok & ~_neck_cut(cen, sex, 0.04, z0=1.47)

    def offset(co, nr):
        return np.full(len(co), off) + 0.004 * np.exp(-((co[:, 2] - 1.31 * zs) ** 2) / 0.0035) * (nr[:, 1] < -0.2)

    def fix(c):
        c = c.copy()
        c[:, 2] = np.maximum(c[:, 2], hem)
        return c
    return shell_from_faces(body, pred, name, offset, thick, fix, mat)


def pants(body, sex, name, top_z, hem, off, thick, mat, flare=0.0, pockets=False):
    zs = 0.944 if sex == "female" else 1.0

    def pred(cen):
        return (cen[:, 2] >= hem) & (cen[:, 2] <= top_z) & (np.abs(cen[:, 0]) < 0.25)

    def offset(co, nr):
        o = np.full(len(co), off)
        o = o + flare * np.clip((0.40 - co[:, 2]) / 0.3, 0, 1)
        if pockets:
            for sx in (1, -1):
                cx = sx * 0.19 * (1.0 if sex == "male" else 0.97)
                w = np.exp(-(((co[:, 1] - 0.0) / 0.060) ** 4 + ((co[:, 2] - 0.62 * zs) / 0.075) ** 4))
                o = o + 0.016 * w * (nr[:, 0] * sx > 0.55)
            o = o + 0.006 * np.clip((1.0 - co[:, 2]) / 0.2, 0, 1)
        return o

    def fix(c):
        c = c.copy()
        c[:, 2] = np.clip(c[:, 2], hem, top_z)
        return c
    return shell_from_faces(body, pred, name, offset, thick, fix, mat)


def shoes(body, sex, name, top_z, off, thick, mat, sole=0.0):
    def pred(cen):
        return (cen[:, 2] <= top_z) & (np.abs(cen[:, 0]) < 0.25)

    def offset(co, nr):
        o = np.full(len(co), off)
        o = np.where(nr[:, 2] < -0.35, 0.0015, o)      # soles hug the foot
        return o

    def fix(c):
        c = c.copy()
        c[:, 2] = np.minimum(c[:, 2], top_z)
        return c
    return shell_from_faces(body, pred, name, offset, thick, fix, mat)


def skirt(sex, name, top_z, hem_z, mat, waist=(0.150, 0.112), hem_r=(0.28, 0.26), pleats=0, pleat_amp=0.012, thick=0.004,
          M=96, rings=16):
    bm = bmesh.new()
    rows = []
    for k in range(rings):
        t = k / (rings - 1)
        z = top_z + (hem_z - top_z) * t
        a = waist[0] + (hem_r[0] - waist[0]) * (t ** 0.85)
        b = waist[1] + (hem_r[1] - waist[1]) * (t ** 0.85)
        row = []
        for i in range(M):
            th = 2 * math.pi * i / M
            pl = 1.0 + (pleat_amp * t / max(a, 1e-3)) * (math.sin(th * pleats) if pleats else 0.0) * 6.0
            row.append(bm.verts.new((a * pl * math.cos(th), b * pl * math.sin(th) + 0.0, z)))
        rows.append(row)
    for k in range(rings - 1):
        for i in range(M):
            bm.faces.new((rows[k][i], rows[k][(i + 1) % M], rows[k + 1][(i + 1) % M], rows[k + 1][i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name + "_mesh")
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    for p in me.polygons:
        p.use_smooth = True
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    m = ob.modifiers.new("Solid", "SOLIDIFY")
    m.thickness = thick
    m.offset = 0.0
    bpy.ops.object.modifier_apply(modifier="Solid")
    ob.select_set(False)
    ob.data.materials.append(mat)
    return ob


# ------------------------------------------------------------------------------------------------
# Hair (fitted shell from the scalp + volume/strand modulation)
# ------------------------------------------------------------------------------------------------

def hair(body, sex, style, name, mat):
    h = S.head_frame(sex)
    male = sex == "male"
    top = h["top"]

    def hairline(cen):
        x, y, z = cen[:, 0], cen[:, 1], cen[:, 2]
        front = _smooth((h["cy"] - 0.02) - y, 0.0, 0.07)          # 1 at forehead
        back = _smooth(y - (h["cy"] + 0.02), 0.0, 0.06)
        zc_front = h["brow_z"] + (0.026 if male else 0.020)
        zc_side = h["ear_z"] + 0.020
        zc_back = h["ear_z"] - (0.048 if style in ("short", "wavy", "bun") else 0.075)
        zc = zc_side + (zc_front - zc_side) * front + (zc_back - zc_side) * back
        side = _smooth(np.abs(x), 0.045, 0.068)
        zc = zc + side * 0.0 + np.where(np.abs(x) > 0.060, 0.015, 0.0) * (1 - back)
        return (z > zc) & (z > h["ear_z"] - 0.085) & (z < top + 0.02)

    def pred(cen):
        return hairline(cen) & (cen[:, 2] > 1.50 * (0.944 if sex == "female" else 1.0))

    def offset(co, nr):
        th = np.arctan2(co[:, 1] - h["cy"], co[:, 0])
        o = np.full(len(co), 0.010 if style != "bun" else 0.009)
        o += 0.004 * np.sin(th * 26 + co[:, 2] * 70) * 0.5
        topw = _smooth(co[:, 2], h["brow_z"], top)
        if style == "wavy":      # volumetric swept-back / side hair for the male concept
            front_up = np.exp(-(((co[:, 1] - (h["cy"] - 0.07)) / 0.05) ** 2 + ((co[:, 2] - (top - 0.01)) / 0.035) ** 2))
            o += 0.022 * topw + 0.030 * front_up + 0.006 * np.sin(co[:, 0] * 120 + co[:, 1] * 40)
        elif style == "short":
            o += 0.010 * topw
        elif style == "bun":
            o += 0.007 * topw + 0.010 * _smooth(co[:, 1], h["cy"] - 0.05, h["cy"] - 0.09) * topw  # bangs
        return o

    ob = shell_from_faces(body, pred, name, offset, 0.006, None, mat, smooth_boundary=14)
    if style == "bun":
        # bun on top-back
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=24, v_segments=14, radius=0.052)
        for v in bm.verts:
            v.co.z *= 0.85
            v.co.x += 0.0
            v.co.y += h["cy"] + 0.068
            v.co.z += top + 0.004
        # twisted strand ridges
        for v in bm.verts:
            ang = math.atan2(v.co.y - (h["cy"] + 0.068), v.co.x)
            v.co += (v.co - __import__("mathutils").Vector((0, h["cy"] + 0.068, top + 0.004))) * 0.05 * math.sin(ang * 6 + v.co.z * 60)
        me2 = bpy.data.meshes.new("bun_m")
        bm.to_mesh(me2)
        bm.free()
        me2.materials.append(mat)
        bun = bpy.data.objects.new("bun", me2)
        bpy.context.collection.objects.link(bun)
        for p in me2.polygons:
            p.use_smooth = True
        bpy.ops.object.select_all(action="DESELECT")
        ob.select_set(True)
        bun.select_set(True)
        bpy.context.view_layer.objects.active = ob
        bpy.ops.object.join()
    return ob


def _smooth(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# ------------------------------------------------------------------------------------------------
# Accessories
# ------------------------------------------------------------------------------------------------

def torus(name, center, major, minor, axis="Z", mat=None, M=48, m=8, squash=(1, 1)):
    bm = bmesh.new()
    for i in range(M):
        pass
    verts = []
    for i in range(M):
        th = 2 * math.pi * i / M
        row = []
        for j in range(m):
            ph = 2 * math.pi * j / m
            r = major + minor * math.cos(ph)
            p = [r * math.cos(th) * squash[0], r * math.sin(th) * squash[1], minor * math.sin(ph)]
            if axis == "Y":
                p = [p[0], p[2], p[1]]
            elif axis == "X":
                p = [p[2], p[0], p[1]]
            row.append(bm.verts.new((p[0] + center[0], p[1] + center[1], p[2] + center[2])))
        verts.append(row)
    for i in range(M):
        for j in range(m):
            bm.faces.new((verts[i][j], verts[(i + 1) % M][j], verts[(i + 1) % M][(j + 1) % m], verts[i][(j + 1) % m]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name + "_m")
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    for p in me.polygons:
        p.use_smooth = True
    if mat:
        me.materials.append(mat)
    return ob


def join(objs, name):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    objs[0].name = name
    objs[0].data.name = name + "_mesh"
    return objs[0]
