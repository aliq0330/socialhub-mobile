"""
Balon Savaşı: the clouds all around, drawn here from heaps of balls (no foreign picture), as one panorama that the game paints in any light.
  python tools/games/balloons/sky.py <work folder> <repository> [width]      (Python with bpy 5, numpy, pillow)  ->  assets/games/balloons/sky.jpg
Red = what the sun gives a cloud, green = what the sky gives it, blue = how much of a cloud is there. `view/sky.ts` mixes the colours.
Blender: x right, y into the picture, z up; the game: x, z = -y.
"""
import bpy, math, sys, os
import numpy as np
from PIL import Image
W, REPO = sys.argv[1:3]; WIDE = int(sys.argv[3]) if len(sys.argv) > 3 else 2048
os.makedirs(W, exist_ok=True); rng = np.random.default_rng(12)
bpy.ops.wm.read_factory_settings(use_empty=True); scene = bpy.context.scene
bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=5, radius=1); base = bpy.context.object
m = bpy.data.materials.new('cloud'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (.93, .93, .93, 1); b.inputs['Roughness'].default_value = 1; b.inputs['Specular IOR Level'].default_value = 0
base.data.materials.append(m); [setattr(p, 'use_smooth', True) for p in base.data.polygons]
kinds = []
for k in range(4):  # four balls with bumps of three sizes, like cauliflower
    o = base.copy(); o.data = base.data.copy(); scene.collection.objects.link(o)
    n = len(o.data.vertices); v = np.empty(n * 3); o.data.vertices.foreach_get('co', v); v = v.reshape(-1, 3); d = np.zeros(n)
    for count, size, high in ((14, .62, .30), (60, .32, .15), (240, .16, .07)):
        c = rng.normal(size=(count, 3)); c /= np.linalg.norm(c, axis=1, keepdims=True); far = np.arccos(np.clip(v @ c.T, -1, 1)) / size; d += high * np.sqrt(np.clip(1 - far.min(1) ** 2, 0, 1))
    v *= (.8 + d)[:, None]; o.data.vertices.foreach_set('co', v.ravel()); kinds.append(o.data); bpy.data.objects.remove(o)
bpy.data.objects.remove(base)
def puff(x, y, z, r):
    o = bpy.data.objects.new('p', kinds[rng.integers(4)]); o.location = (x, y, z); o.scale = (r * rng.uniform(.9, 1.2), r * rng.uniform(.9, 1.2), r * rng.uniform(.75, .95)); o.rotation_euler = rng.uniform(0, 6.3, 3); scene.collection.objects.link(o)
def heap(a, far, wide, high, low, n):
    """A cumulus: a flat foot, towers in the middle."""
    cx, cy = math.sin(a) * far, math.cos(a) * far; tx, ty = math.cos(a), -math.sin(a)
    towers = [(rng.uniform(-.55, .55) * wide, rng.uniform(.55, 1) * high) for _ in range(rng.integers(2, 5))]
    for _ in range(n):
        u = rng.normal(0, .36) * wide; top = max(h * math.exp(-((u - t) / (wide * .2)) ** 2) for t, h in towers) + high * .1
        q = rng.uniform(0, 1) ** .8; r = wide * rng.uniform(.08, .15) * (1.25 - .7 * q); w = rng.normal(0, .12) * wide
        puff(cx + tx * u + math.sin(a) * w, cy + ty * u + math.cos(a) * w, low + q * top, r)
for i in range(15): a = i / 15 * math.tau + rng.uniform(-.12, .12); heap(a, rng.uniform(330, 430), rng.uniform(90, 160), rng.uniform(45, 135), rng.uniform(-34, -14), 85)
for i in range(16): a = rng.uniform(0, math.tau); heap(a, rng.uniform(480, 640), rng.uniform(170, 260), rng.uniform(60, 120), -36, 60)
for i in range(11): a = rng.uniform(0, math.tau); heap(a, rng.uniform(300, 460), rng.uniform(40, 85), rng.uniform(10, 22), rng.uniform(120, 260), 34)
# the sea of clouds down to the horizon
for i in range(2600):
    a, r = rng.uniform(0, math.tau), 800 * rng.uniform(0, 1) ** .62; high = max(0, math.sin(r * .031 + a * 3) * math.sin(a * 5 + r * .017)) * 9
    puff(math.sin(a) * r, math.cos(a) * r, -44 + high - r * .01, rng.uniform(7, 17) * (.7 + r / 420))
cam = bpy.data.cameras.new('c'); cam.type = 'PANO'
cam.panorama_type = 'EQUIRECTANGULAR'
cam.clip_end = 3000; o = bpy.data.objects.new('c', cam); o.location = (0, 0, 6); o.rotation_euler = (math.pi / 2, 0, 0); scene.collection.objects.link(o); scene.camera = o
scene.render.engine = 'CYCLES'; scene.cycles.device = 'CPU'; scene.cycles.samples = 40; scene.cycles.use_denoising = True; scene.cycles.max_bounces = 7; scene.cycles.diffuse_bounces = 7
scene.render.resolution_x, scene.render.resolution_y, scene.render.film_transparent = WIDE, WIDE // 2, True
scene.render.image_settings.file_format = 'OPEN_EXR'; scene.view_settings.view_transform = 'Raw'
wd = bpy.data.worlds.new('w'); scene.world = wd; wd.use_nodes = True; bg = wd.node_tree.nodes['Background']
sun = bpy.data.lights.new('s', 'SUN'); sun.angle = .02; so = bpy.data.objects.new('s', sun); scene.collection.objects.link(so)
# the sun of the game: SUN in view/sky.ts (x .45, y .66, z .6 -> Blender y = -z)
import mathutils
so.rotation_euler = mathutils.Vector((.45, -.6, .66)).to_track_quat('Z', 'Y').to_euler()
got = {}
for name, s, a in (('sun', 3.0, 0), ('sky', 0, 1.0)):
    sun.energy = s; bg.inputs[1].default_value = a; bg.inputs[0].default_value = (1, 1, 1, 1); scene.render.filepath = f'{W}/{name}.exr'; bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(f'{W}/{name}.exr'); x = np.empty(len(im.pixels), np.float32); im.pixels.foreach_get(x); got[name] = x.reshape(WIDE // 2, WIDE, 4)[::-1]
A = got['sun'][..., 3]; q = lambda x: np.clip(x / np.maximum(A, .05), 0, 1) ** .5
print('sun', np.percentile(got['sun'][..., 0][A > .9], [5, 50, 95]), 'sky', np.percentile(got['sky'][..., 0][A > .9], [5, 50, 95]))
Image.fromarray((np.stack([q(got['sun'][..., 0]), q(got['sky'][..., 0]), A], 2) * 255 + .5).astype(np.uint8)).save(f'{REPO}/assets/games/balloons/sky.jpg', quality=86, subsampling=0)
