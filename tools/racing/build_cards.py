"""Plant cards: real tree, bush, fern and grass models (Poly Haven, mint.gg; CC0) rendered straight from the side with a clear background.

python3 -I tools/racing/build_cards.py <model.gltf|glb> <out.png> <w px> <h px> <yaw deg> [names of the parts to keep, comma separated | -] [samples]
Prints the size of what is seen in metres. Light is soft and from above, so that a card fits every world; the shader adds sun and mood.
"""
import bpy, sys, math
import numpy as np
from mathutils import Vector
from PIL import Image, ImageFilter
src, out, w, h, yaw = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), math.radians(float(sys.argv[5]))
keep = sys.argv[6].split(',') if len(sys.argv) > 6 and sys.argv[6] != '-' else None
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src); sc = bpy.context.scene
ms = [o for o in sc.objects if o.type == 'MESH']
if keep: 
    for o in ms: o.hide_render = not any(k in o.name for k in keep)
    ms = [o for o in ms if not o.hide_render]
bpy.context.view_layer.update()
d = Vector((math.sin(yaw), -math.cos(yaw), 0)); right = Vector((math.cos(yaw), math.sin(yaw), 0))
v = np.concatenate([(np.array([c for c in o.data.vertices[0].co]) * 0 + np.array([o.matrix_world @ Vector(c) for c in o.bound_box])) for o in ms])
z0, z1 = v[:, 2].min(), v[:, 2].max(); u = v @ np.array(right); u0, u1 = u.min(), u.max(); H, W = z1 - z0, u1 - u0
scale = max(H / h, W / w); fw, fh = scale * w, scale * h
sc.render.engine = 'CYCLES'; sc.cycles.samples = int(sys.argv[7]) if len(sys.argv) > 7 else 20; sc.cycles.use_denoising = True; sc.cycles.transparent_max_bounces = 24; sc.cycles.max_bounces = 5; sc.render.film_transparent = True
sc.view_settings.view_transform = 'Standard'; wd = bpy.data.worlds.new('w'); sc.world = wd; wd.use_nodes = True; bg = wd.node_tree.nodes['Background']; bg.inputs[0].default_value = (.86, .93, 1, 1); bg.inputs[1].default_value = 1.0
c = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(c); sc.camera = c; c.data.type = 'ORTHO'; c.data.ortho_scale = max(fw, fh); c.data.clip_end = 1000
c.location = right * ((u0 + u1) / 2) + Vector((0, 0, z0 + fh / 2)) + d * 90 + Vector((0,0,0)); c.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
s = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN')); s.data.energy = 2.2; s.data.angle = .3; s.rotation_euler = (math.radians(38), 0, yaw + math.radians(30)); sc.collection.objects.link(s)
sc.render.resolution_x, sc.render.resolution_y = w, h; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.filepath = out; bpy.ops.render.render(write_still=True)
a = np.asarray(Image.open(out), np.float32) / 255; al = a[..., 3:]; acc = a[..., :3] * al; res = a[..., :3].copy(); done = al > .9
for r in (2, 5, 12, 30, 80):    # colour bled into the clear part: no dark rim in the small versions of the picture
    B = np.stack([np.asarray(Image.fromarray((x * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)), np.float32) / 255 for x in (acc[..., 0], acc[..., 1], acc[..., 2], al[..., 0])], -1)
    ok = (~done) & (B[..., 3:] > .02); res = np.where(ok, B[..., :3] / np.maximum(B[..., 3:], .02), res); done |= ok
Image.fromarray((np.clip(np.concatenate([res, np.where(al > .04, al, 0)], -1), 0, 1) * 255 + .5).astype(np.uint8)).save(out)
print('CARD', out.split('/')[-1], 'metres', round(fw, 2), round(fh, 2), [o.name for o in ms][:12])
