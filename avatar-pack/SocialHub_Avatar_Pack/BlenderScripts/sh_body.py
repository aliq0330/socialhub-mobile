"""Body mesh generation: Skin-modifier graph -> Catmull-Clark -> anatomical sculpt displacement.

The result is a single closed, quad-dominant mesh (no intersecting parts).  It is a *procedural base mesh*,
not a hand-sculpted/retopologised one; see Documentation/QUALITY_REPORT.md for the honest status.
"""
import math
import bmesh
import bpy
import numpy as np
from mathutils import Vector

import sh_spec as S


def _gauss(d2, r):
    return np.exp(-d2 / (2.0 * r * r))


# Anatomical sculpt bumps.  (centre(x,y,z), radius, amplitude along vertex normal [m], mirror_x)
# Positions authored for male in metres; female uses scaled z (see _scaled()).
MALE_BUMPS = [
    # pectorals / abs / shoulders / back / glutes / limbs
    ((0.085, -0.095, 1.385), 0.060, 0.016, True),   # pecs
    ((0.0, -0.105, 1.35), 0.030, -0.004, False),    # sternum groove
    ((0.040, -0.100, 1.215), 0.050, 0.007, True),   # upper abs
    ((0.040, -0.095, 1.115), 0.045, 0.006, True),   # lower abs
    ((0.190, 0.000, 1.495), 0.050, 0.010, True),    # trapezius / shoulder cap
    ((0.205, 0.000, 1.455), 0.055, 0.010, True),    # deltoid
    ((0.060, 0.090, 1.350), 0.080, 0.010, True),    # lats / back
    ((0.080, 0.100, 0.950), 0.075, 0.020, True),    # glutes
    ((0.095, -0.065, 0.730), 0.085, 0.012, True),   # quads
    ((0.095, 0.065, 0.360), 0.060, 0.016, True),    # calf
    ((0.335, 0.020, 1.465), 0.050, 0.008, True),    # biceps/triceps
    ((0.575, -0.010, 1.452), 0.055, 0.008, True),   # forearm
]
FEMALE_BUMPS = [
    ((0.068, -0.090, 1.335), 0.050, 0.024, True),   # bust
    ((0.0, -0.100, 1.318), 0.030, -0.005, False),   # cleavage groove
    ((0.040, -0.075, 1.090), 0.050, -0.004, True),  # waist
    ((0.160, 0.000, 1.395), 0.040, 0.005, True),    # shoulder cap
    ((0.080, 0.090, 0.915), 0.080, 0.016, True),    # glutes
    ((0.090, -0.060, 0.700), 0.080, 0.005, True),   # quads
    ((0.092, 0.060, 0.340), 0.050, 0.006, True),    # calf
    ((0.050, 0.075, 1.210), 0.060, 0.004, True),    # back
]


GAIN = 1.8


def _scaled(bumps, sex):
    out = []
    for c, r, a, m in bumps:
        out.append((c, r, a, m))
    return out


def build_skin_mesh(sex, levels=2, name="Body"):
    """Create the body object (applied modifiers).  Returns the object."""
    nodes, edges = S.build_nodes(sex)
    names = list(nodes.keys())
    idx = {n: i for i, n in enumerate(names)}
    me = bpy.data.meshes.new(name + "_mesh")
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    bm = bmesh.new()
    vs = [bm.verts.new(nodes[n][0]) for n in names]
    bm.verts.ensure_lookup_table()
    for a, b in edges:
        try:
            bm.edges.new((vs[idx[a]], vs[idx[b]]))
        except ValueError:
            pass
    bm.to_mesh(me)
    bm.free()
    bpy.context.view_layer.objects.active = ob
    ob.modifiers.new("Skin", "SKIN")
    me.skin_vertices.keys()
    sk = me.skin_vertices[0].data
    for n, i in idx.items():
        sk[i].radius = nodes[n][1]
    # root at pelvis
    sk[idx["pelvis"]].use_root = True
    sub = ob.modifiers.new("Sub", "SUBSURF")
    sub.levels = levels
    sub.render_levels = levels
    dg = bpy.context.evaluated_depsgraph_get()
    ev = ob.evaluated_get(dg)
    newme = bpy.data.meshes.new_from_object(ev)
    ob.modifiers.clear()
    old = ob.data
    ob.data = newme
    bpy.data.meshes.remove(old)
    for p in ob.data.polygons:
        p.use_smooth = True
    return ob


def sculpt_anatomy(ob, sex):
    me = ob.data
    n = len(me.vertices)
    co = np.empty(n * 3, dtype=np.float64)
    me.vertices.foreach_get("co", co)
    co = co.reshape(n, 3)
    nr = np.empty(n * 3, dtype=np.float64)
    me.vertices.foreach_get("normal", nr)
    nr = nr.reshape(n, 3)
    bumps = MALE_BUMPS if sex == "male" else FEMALE_BUMPS
    disp = np.zeros(n)
    for c, r, a, mir in bumps:
        for sgn in ((1, -1) if mir else (1,)):
            cc = np.array([c[0] * sgn, c[1], c[2]])
            d2 = ((co - cc) ** 2).sum(1)
            disp += a * GAIN * _gauss(d2, r)
    co = co + nr * disp[:, None]
    me.vertices.foreach_set("co", co.ravel())
    me.update()
    return ob


def mesh_arrays(ob):
    me = ob.data
    n = len(me.vertices)
    co = np.empty(n * 3); me.vertices.foreach_get("co", co)
    return co.reshape(n, 3)


def set_coords(ob, co):
    ob.data.vertices.foreach_set("co", np.ascontiguousarray(co, dtype=np.float64).ravel())
    ob.data.update()


def tri_count(ob):
    return sum(len(p.vertices) - 2 for p in ob.data.polygons)


def quad_ratio(ob):
    q = sum(1 for p in ob.data.polygons if len(p.vertices) == 4)
    return q / max(1, len(ob.data.polygons))
