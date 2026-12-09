"""Headless QC renders with Blender Cycles (CPU).  Used for the per-phase test screenshots."""
import math
import bpy
from mathutils import Vector


def _ensure_world():
    sc = bpy.context.scene
    if sc.world is None:
        sc.world = bpy.data.worlds.new("w")
    sc.world.use_nodes = True
    bg = sc.world.node_tree.nodes["Background"]
    bg.inputs[0].default_value = (0.09, 0.07, 0.14, 1)
    bg.inputs[1].default_value = 0.9


def render(path, views=(("front", 0),), target=(0, 0, 0.9), height=1.9, size=(700, 900), samples=24, ortho=True,
           cam_dist=7.0, clear_old=True, wire=False):
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.samples = samples
    sc.cycles.device = "CPU"
    sc.cycles.use_denoising = False
    sc.render.resolution_x, sc.render.resolution_y = size
    sc.render.image_settings.file_format = "PNG"
    _ensure_world()
    for ob in [o for o in bpy.data.objects if o.name.startswith("_pv_")]:
        bpy.data.objects.remove(ob, do_unlink=True)
    cam = bpy.data.cameras.new("_pv_cam")
    camo = bpy.data.objects.new("_pv_cam", cam)
    bpy.context.collection.objects.link(camo)
    if ortho:
        cam.type = "ORTHO"
        cam.ortho_scale = height * (size[1] / size[0]) if False else height
    sc.camera = camo
    lights = []
    for nm, rot, e in (("k", (0.9, 0.2, 0.6), 3.2), ("f", (1.2, 0.0, -2.2), 1.2)):
        ld = bpy.data.lights.new("_pv_" + nm, "SUN")
        ld.energy = e
        lo = bpy.data.objects.new("_pv_" + nm, ld)
        bpy.context.collection.objects.link(lo)
        lo.rotation_euler = rot
        lights.append(lo)
    import os
    base, ext = os.path.splitext(path)
    outs = []
    for v in views:
        name, az = v[0], v[1]
        el = math.radians(v[2]) if len(v) > 2 else 0.0
        a = math.radians(az)
        d = cam_dist
        camo.location = (target[0] + math.sin(a) * d * math.cos(el), target[1] - math.cos(a) * d * math.cos(el), target[2] + d * math.sin(el))
        # look at target
        direction = Vector(target) - camo.location
        camo.rotation_euler = direction.to_track_quat("-Z", "Y" if abs(direction.z) < abs(direction.length) * 0.99 else "X").to_euler()
        for lo, base_rot in zip(lights, (((0.9, 0.2, 0.6)), ((1.2, 0.0, -2.2)))):
            lo.rotation_euler = (base_rot[0], base_rot[1], base_rot[2] + a)
        sc.render.filepath = f"{base}_{name}{ext}"
        bpy.ops.render.render(write_still=True)
        outs.append(sc.render.filepath)
    for ob in [o for o in bpy.data.objects if o.name.startswith("_pv_")]:
        bpy.data.objects.remove(ob, do_unlink=True)
    return outs
