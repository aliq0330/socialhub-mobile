"""A look at the models: a contact sheet (Cycles). Not part of the build.  PYTHONPATH=<bpy> python3 sheet.py out.png name…"""
import math
import sys

import bpy

import landmarks
import pieces

want = sys.argv[2:]
every = landmarks.build() + pieces.build()
models = [m for m in every if (m.name.startswith('city_') if want == ['cities'] else not m.name.startswith('city_') if want == ['pieces'] else not want or any(m.name.endswith(w) for w in want))]
bpy.ops.wm.read_factory_settings(use_empty=True)
cols = min(6, max(1, math.ceil(math.sqrt(len(models)))))
mat = bpy.data.materials.new('p')
mat.use_nodes = True
nt = mat.node_tree
at = nt.nodes.new('ShaderNodeVertexColor')
at.layer_name = 'c'
b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
b.inputs['Roughness'].default_value = 0.5
nt.links.new(at.outputs['Color'], b.inputs['Base Color'])
total = 0
for i, m in enumerate(models):
    x, y = (i % cols) * 1.05, -(i // cols) * 1.05
    me = bpy.data.meshes.new(m.name)
    vs = [tuple(v + __import__('mathutils').Vector((x, y, 0))) for t in m.tris for v in t[0]]
    me.from_pydata(vs, [], [(k, k + 1, k + 2) for k in range(0, len(vs), 3)])
    c = me.color_attributes.new('c', 'FLOAT_COLOR', 'CORNER')
    c.data.foreach_set('color', [q for t in m.tris for _ in range(3) for q in (*(t[2] if not t[3] else (0.75, 0.06, 0.05)), 1)])
    me.materials.append(mat)
    bpy.context.collection.objects.link(bpy.data.objects.new(m.name, me))
    total += len(m.tris)
    print(m.name, len(m.tris))
print('total', total)
rows = math.ceil(len(models) / cols)
s = bpy.context.scene
bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 0, -0.002))
g = bpy.data.materials.new('g')
g.use_nodes = True
next(n for n in g.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Base Color'].default_value = (0.25, 0.3, 0.35, 1)
bpy.context.object.data.materials.append(g)
w = bpy.data.worlds.new('w')
s.world = w
w.use_nodes = True
next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND').inputs[0].default_value = (0.75, 0.85, 1, 1)
sun = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN'))
sun.data.energy = 3
sun.data.angle = 0.1
sun.rotation_euler = (0.7, 0.2, -0.6)
bpy.context.collection.objects.link(sun)
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c'))
bpy.context.collection.objects.link(cam)
cam.data.type = 'ORTHO'
cam.data.ortho_scale = max(cols * 1.08, rows * 1.08 * 0.95 + 0.6)
cx, cy = (cols - 1) * 1.05 / 2, -(rows - 1) * 1.05 / 2
p = math.radians(52)
cam.location = (cx, cy - 20 * math.sin(p), 20 * math.cos(p) + 0.3)
cam.rotation_euler = (p, 0, 0)
s.camera = cam
s.render.engine = 'CYCLES'
s.cycles.samples = 24
s.cycles.use_denoising = False
s.render.resolution_x = 1500
s.render.resolution_y = int(1500 * max(0.35, min(1.4, (rows * 1.08 * 0.8 + 0.5) / (cols * 1.08))))
cam.data.ortho_scale = max(cols * 1.08, (rows * 1.05 * 0.8 + 0.6) * 1500 / s.render.resolution_y) if s.render.resolution_y <= 1500 else (rows * 1.05 * 0.8 + 0.6)
s.view_settings.view_transform = 'Standard'
s.render.filepath = sys.argv[1]
bpy.ops.render.render(write_still=True)
