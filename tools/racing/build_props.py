"""Scenery builder (Blender): licensed models -> small GLBs without pictures + one colour JPEG, and tree cards.

python3 -I tools/racing/build_props.py prop <name> <src.glb> <out dir> <triangles> <height m> <texture px> <lit 0|1> [yaw deg]
python3 -I tools/racing/build_props.py card <name> <src.glb|.gltf> <out dir> <hdr> <w px> <h px> [yaw deg]
`lit` towers also get <name>_e.jpg: windows switched on at random (night circuit). A card is <name>.png (RGBA), printed with its
width / height in the model's proportions.
"""
import bpy, sys, math, os
import numpy as np
from mathutils import Matrix, Vector

mode, name, src, out = sys.argv[1:5]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
sc = bpy.context.scene
ms = [o for o in sc.objects if o.type == 'MESH']


def bounds(objs):
    v = np.array([o.matrix_world @ Vector(c) for o in objs for c in o.bound_box]); return v.min(0), v.max(0)


def pixels(im):
    w, h = im.size; a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); return a.reshape(h, w, 4)[::-1]


def save(a, path, size, q=84):
    from PIL import Image
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).resize((size, size), Image.LANCZOS); im.save(path, quality=q, optimize=True)


if mode == 'prop':
    tris, height, size, lit = int(sys.argv[5]), float(sys.argv[6]), int(sys.argv[7]), sys.argv[8] == '1'
    yaw = math.radians(float(sys.argv[9])) if len(sys.argv) > 9 else 0
    o = ms[0]
    bpy.ops.object.select_all(action='DESELECT')
    for m in ms: m.select_set(True)
    bpy.context.view_layer.objects.active = o
    if len(ms) > 1: bpy.ops.object.join()
    bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
    lo, hi = bounds([o]); s = height / (hi[2] - lo[2])
    o.matrix_world = Matrix.Rotation(yaw, 4, 'Z') @ Matrix.Scale(s, 4) @ Matrix.Translation((-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, -lo[2])) @ o.matrix_world
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    nt = o.data.materials[0].node_tree
    col = [n.image for n in nt.nodes if n.type == 'TEX_IMAGE' and n.image.colorspace_settings.name == 'sRGB'][0]
    c = pixels(col)[..., :3].copy()
    if len(o.data.polygons) > tris:
        d = o.modifiers.new('d', 'DECIMATE'); d.ratio = tris / len(o.data.polygons); bpy.ops.object.modifier_apply(modifier='d')
    if lit:
        sc.render.engine = 'CYCLES'; sc.cycles.samples = 1
        t = nt.nodes.new('ShaderNodeTexImage'); nt.nodes.active = t; em = nt.nodes.new('ShaderNodeEmission'); g = nt.nodes.new('ShaderNodeNewGeometry')
        O = [n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'][0]; nt.links.new(em.outputs[0], O.inputs[0]); res = []
        for k in ('Position', 'True Normal'):
            im = bpy.data.images.new(k, 1024, 1024, alpha=True, float_buffer=True); im.colorspace_settings.name = 'Non-Color'; im.generated_color = (0, 0, 0, 0)
            t.image = im; nt.links.new(g.outputs[k], em.inputs[0]); bpy.ops.object.bake(type='EMIT', margin=6); res.append(pixels(im))
        P, N = res
        from PIL import Image
        C = np.asarray(Image.fromarray((np.clip(c, 0, 1) * 255).astype(np.uint8)).resize((1024, 1024), Image.LANCZOS), np.float32) / 255
        L = C.mean(-1); blue = C[..., 2] - C[..., 0]
        wall = np.median(L[(P[..., 3] > 0)])
        ss = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
        win = np.maximum(ss(.05, .16, blue), ss(wall * .8, wall * .55, L)) * (np.abs(N[..., 2]) < .5)
        side = np.abs(N[..., 0]) > np.abs(N[..., 1]); u = np.where(side, P[..., 1], P[..., 0]); z = P[..., 2]
        cell = np.floor(u / 3.1) * 12.9898 + np.floor(z / 3.6) * 78.233 + side * 37.7 + np.sign(np.where(side, N[..., 0], N[..., 1])) * 11.1
        h = np.abs(np.sin(cell) * 43758.5453) % 1; h2 = np.abs(np.sin(cell * 1.7 + 3) * 24634.6345) % 1
        frame = ss(.04, .1, (u / 3.1) % 1) * ss(.96, .9, (u / 3.1) % 1) * ss(.1, .2, (z / 3.6) % 1) * ss(.95, .85, (z / 3.6) % 1)
        on = (h > .56) * (.35 + .65 * h2)
        warm, cool = np.array([1, .66, .32]), np.array([.62, .82, 1.0])
        tint = np.where(h2[..., None] > .72, cool, warm)
        E = tint * (win * frame * on)[..., None]
        if name == 'cyber': E = np.maximum(E * .6, C * ss(.18, .4, C.max(-1) - C.min(-1))[..., None] * 1.2)
        crown = ss(.955, .965, z / height) * .0
        save(E + crown[..., None], f'{out}/{name}_e.jpg', size)
    save(c, f'{out}/{name}_c.jpg', size)
    o.data.materials.clear(); m = bpy.data.materials.new('m'); o.data.materials.append(m); o.name = name
    for a in list(o.data.color_attributes): o.data.color_attributes.remove(a)
    bpy.ops.export_scene.gltf(filepath=f'{out}/{name}.glb', export_format='GLB', use_selection=True, export_image_format='NONE', export_yup=True, export_tangents=False, export_animations=False)
    lo, hi = bounds([o]); print('PROP', name, len(o.data.polygons), 'size', (hi - lo).round(1).tolist())
else:
    hdr, w, h = sys.argv[5], int(sys.argv[6]), int(sys.argv[7]); yaw = math.radians(float(sys.argv[8])) if len(sys.argv) > 8 else 0
    lo, hi = bounds(ms); H = hi[2] - lo[2]; W = H * w / h
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.cycles.use_denoising = True; sc.cycles.transparent_max_bounces = 32; sc.render.film_transparent = True
    sc.view_settings.view_transform = 'Standard'
    wd = bpy.data.worlds.new('w'); sc.world = wd; wd.use_nodes = True; e = wd.node_tree.nodes.new('ShaderNodeTexEnvironment'); e.image = bpy.data.images.load(hdr)
    bg = wd.node_tree.nodes['Background']; bg.inputs[1].default_value = .9; wd.node_tree.links.new(e.outputs[0], bg.inputs[0])
    d = Vector((math.sin(yaw), -math.cos(yaw), 0)); mid = Vector(((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2))
    c = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(c); sc.camera = c; c.data.type = 'ORTHO'; c.data.ortho_scale = max(H, W) * 1.01; c.data.clip_end = 1000
    c.location = mid + d * 60; c.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
    s = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN')); s.data.energy = 1.6; s.data.angle = .1; s.rotation_euler = (math.radians(50), 0, yaw + math.radians(35)); sc.collection.objects.link(s)
    sc.render.resolution_x, sc.render.resolution_y = w, h; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
    sc.render.filepath = f'{out}/{name}.png'; bpy.ops.render.render(write_still=True)
    # Colour is bled into the transparent area, so that mipmaps do not give the leaves a dark rim.
    from PIL import Image, ImageFilter
    a = np.asarray(Image.open(f'{out}/{name}.png'), np.float32) / 255; al = a[..., 3:]; acc = a[..., :3] * al; wt = al.copy(); res = a[..., :3].copy(); done = al > .9
    for r in (2, 5, 12, 30, 80):
        B = np.stack([np.asarray(Image.fromarray((x * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)), np.float32) / 255 for x in (acc[..., 0], acc[..., 1], acc[..., 2], wt[..., 0])], -1)
        ok = (~done) & (B[..., 3:] > .02); res = np.where(ok, B[..., :3] / np.maximum(B[..., 3:], .02), res); done |= ok
    Image.fromarray((np.clip(np.concatenate([res, np.where(al > .04, al, 0)], -1), 0, 1) * 255 + .5).astype(np.uint8)).save(f'{out}/{name}.png', optimize=True)
    print('CARD', name, 'height', H, 'used width', hi[0] - lo[0], hi[1] - lo[1])
