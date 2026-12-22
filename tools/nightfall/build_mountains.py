"""
NIGHTFALL: the snow mountains around the glacier base (own work: a landscape made of noise, lit and drawn once by Cycles).

  python tools/nightfall/build_mountains.py <out.png>      (Python with bpy and numpy)

The picture runs once around from the east over the south, 6 degrees under the horizon to 62 above, clear where the sky is;
`build_map_pictures.py` lays it over the photographed sky.
"""
import math
import sys

import bpy
import numpy as np

SUN_AZ, SUN_UP = 0.144, 24.0
out = sys.argv[-1]
SHARE = float(sys.argv[-2]) if len(sys.argv) > 2 and sys.argv[-2].replace('.', '').isdigit() else 1
rng = np.random.default_rng(11)
PERM = rng.random((256, 256))


def noise(x, y):
    xi, yi = np.floor(x).astype(int), np.floor(y).astype(int)
    fx, fy = x - xi, y - yi
    fx, fy = fx * fx * fx * (fx * (fx * 6 - 15) + 10), fy * fy * fy * (fy * (fy * 6 - 15) + 10)
    g = lambda a, b: PERM[a & 255, b & 255]
    return (g(xi, yi) * (1 - fx) + g(xi + 1, yi) * fx) * (1 - fy) + (g(xi, yi + 1) * (1 - fx) + g(xi + 1, yi + 1) * fx) * fy


def ridges(x, y):
    """Sharp crests with valleys between them; every finer layer only roughens what already stands high."""
    wx, wy = noise(x * 1.7 + 9, y * 1.7) - .5, noise(x * 1.7, y * 1.7 + 31) - .5
    x, y = x + wx * .55, y + wy * .55
    h, amp, weight = 0, 1.0, 1.0
    for o in range(9):
        n = (1 - np.abs(noise(x + o * 13.7, y + o * 7.1) * 2 - 1)) ** 2
        n = n * weight
        weight = np.clip(n * 1.55, 0, 1)
        h = h + n * amp
        x, y, amp = x * 2.03, y * 2.03, amp * .5
    return h


NA, NR = 3600, 420
a = np.linspace(0, math.tau, NA, endpoint=False)
r = 500 * (9.0 ** np.linspace(0, 1, NR))
A, R = np.meshgrid(a, r, indexing='ij')
X, Y = R * np.cos(A), R * np.sin(A)
H = ridges(X / 1500 + 40, Y / 1500 + 12)
side = noise(np.cos(A) * 1.6 + 5, np.sin(A) * 1.6 + 5)
rise = np.clip((R - 620) / 2300, 0, 1) ** 1.15
Z = -26 + rise * (H * 560 + side * 620 - 330) + noise(X / 90, Y / 90) * 9
# Scree: nothing stays steeper than the snow and stones can lie (crests keep a rock face).
for _ in range(60):
    for axis, step in ((0, R * (math.tau / NA)), (1, np.gradient(R, axis=1))):
        d = np.roll(Z, -1, axis) - Z
        if axis == 1:
            d[:, -1] = 0
        over = np.clip(np.abs(d) - step * 0.95, 0, None) * np.sign(d) * .24
        Z = Z + over - np.roll(over, 1, axis)
verts = np.stack([X, Y, Z], -1).reshape(-1, 3)
i = np.arange(NA)[:, None]
j = np.arange(NR - 1)[None]
q = np.stack([(i * NR + j), ((i + 1) % NA * NR + j), ((i + 1) % NA * NR + j + 1), (i * NR + j + 1)], -1).reshape(-1, 4)

bpy.ops.wm.read_factory_settings(use_empty=True)
me = bpy.data.meshes.new('m')
me.vertices.add(len(verts))
me.vertices.foreach_set('co', verts.astype(np.float32).ravel())
me.loops.add(q.size)
me.loops.foreach_set('vertex_index', q.astype(np.int32).ravel())
me.polygons.add(len(q))
me.polygons.foreach_set('loop_start', np.arange(0, q.size, 4, dtype=np.int32))
me.update(calc_edges=True)
me.shade_smooth()
ob = bpy.data.objects.new('m', me)
sc = bpy.context.scene
sc.collection.objects.link(ob)

mat = bpy.data.materials.new('m')
mat.use_nodes = True
nt = mat.node_tree
N = nt.nodes.new
L = nt.links.new
bsdf = nt.nodes['Principled BSDF']
geo, sep = N('ShaderNodeNewGeometry'), N('ShaderNodeSeparateXYZ')
L(geo.outputs['Normal'], sep.inputs[0])
nz = N('ShaderNodeTexNoise')
nz.inputs['Scale'].default_value = 0.02
nz.inputs['Detail'].default_value = 9
L(geo.outputs['Position'], nz.inputs['Vector'])
add = N('ShaderNodeMath')
add.operation = 'MULTIPLY_ADD'
add.inputs[1].default_value = 0.6
L(nz.outputs[0], add.inputs[0])
L(sep.outputs['Z'], add.inputs[2])
ramp = N('ShaderNodeValToRGB')
ramp.color_ramp.elements[0].position = 0.9
ramp.color_ramp.elements[0].color = (0.05, 0.048, 0.052, 1)
ramp.color_ramp.elements[1].position = 0.97
ramp.color_ramp.elements[1].color = (0.82, 0.86, 0.93, 1)
L(add.outputs[0], ramp.inputs[0])
# Bands and stains in the bare rock.
stain, tone, paint = N('ShaderNodeTexNoise'), N('ShaderNodeValToRGB'), N('ShaderNodeMix')
stain.inputs['Scale'].default_value = 0.035
stain.inputs['Detail'].default_value = 12
stain.inputs['Distortion'].default_value = 1.2
L(geo.outputs['Position'], stain.inputs['Vector'])
tone.color_ramp.elements[0].position, tone.color_ramp.elements[1].position = 0.35, 0.68
tone.color_ramp.elements[0].color = (0.018, 0.018, 0.022, 1)
tone.color_ramp.elements[1].color = (0.14, 0.12, 0.11, 1)
L(stain.outputs[0], tone.inputs[0])
ramp.color_ramp.elements[0].color, ramp.color_ramp.elements[1].color = (0, 0, 0, 1), (1, 1, 1, 1)
paint.data_type = 'RGBA'
L(ramp.outputs[0], paint.inputs[0])
L(tone.outputs[0], paint.inputs[6])
paint.inputs[7].default_value = (0.82, 0.86, 0.93, 1)
L(paint.outputs[2], bsdf.inputs['Base Color'])
bsdf.inputs['Roughness'].default_value = 0.8
bump = N('ShaderNodeBump')
bump.inputs['Strength'].default_value = 0.6
bump.inputs['Distance'].default_value = 14
L(nz.outputs[0], bump.inputs['Height'])
L(bump.outputs[0], bsdf.inputs['Normal'])
# Air between here and there.
cam_data, haze, em = N('ShaderNodeCameraData'), N('ShaderNodeMath'), N('ShaderNodeEmission')
haze.operation = 'MULTIPLY'
haze.inputs[1].default_value = 1 / 9000
L(cam_data.outputs['View Distance'], haze.inputs[0])
em.inputs[0].default_value = (0.36, 0.52, 0.8, 1)
em.inputs[1].default_value = 0.8
mix = N('ShaderNodeMixShader')
L(haze.outputs[0], mix.inputs[0])
L(bsdf.outputs[0], mix.inputs[1])
L(em.outputs[0], mix.inputs[2])
L(mix.outputs[0], nt.nodes['Material Output'].inputs[0])
me.materials.append(mat)

sun = bpy.data.lights.new('s', 'SUN')
sun.energy = 3.6
sun.color = (1.0, 0.86, 0.68)
sun.angle = 0.01
so = bpy.data.objects.new('s', sun)
az = SUN_AZ * math.tau
# East is +x, south is -y here.
d = np.array([math.cos(az) * math.cos(math.radians(SUN_UP)), -math.sin(az) * math.cos(math.radians(SUN_UP)), math.sin(math.radians(SUN_UP))])
from mathutils import Vector  # noqa: E402

so.rotation_euler = Vector(-d).to_track_quat('-Z', 'Y').to_euler()
sc.collection.objects.link(so)
w = bpy.data.worlds.new('w')
sc.world = w
w.use_nodes = True
w.node_tree.nodes['Background'].inputs[0].default_value = (0.2, 0.36, 0.72, 1)
w.node_tree.nodes['Background'].inputs[1].default_value = 0.9
cam = bpy.data.cameras.new('c')
cam.type = 'PANO'
cam.clip_end = 20000
p = cam if hasattr(cam, 'panorama_type') else cam.cycles
p.panorama_type = 'EQUIRECTANGULAR'
p.latitude_min, p.latitude_max = math.radians(-6), math.radians(62)
co = bpy.data.objects.new('c', cam)
co.location = (0, 0, 6)
co.rotation_euler = (math.radians(90), 0, math.radians(90))
sc.collection.objects.link(co)
sc.camera = co
sc.render.engine = 'CYCLES'
sc.cycles.samples = 20
sc.cycles.use_denoising = True
sc.cycles.max_bounces = 2
sc.render.film_transparent = True
sc.view_settings.view_transform = 'Standard'
sc.render.resolution_x, sc.render.resolution_y = int(4096 * SHARE), int(768 * SHARE)
sc.render.image_settings.file_format = 'PNG'
sc.render.image_settings.color_mode = 'RGBA'
sc.render.filepath = out
bpy.ops.render.render(write_still=True)
