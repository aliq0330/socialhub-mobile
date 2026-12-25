"""The towers on the horizon of the city worlds, rendered all round (Blender as a Python module):
python3 -I tools/racing/build_skyline.py <dir with <source name>/m.glb> <out dir> <city|neo|desert|coast> [samples]   -> <world>_towers.npy, laid out like <world>_land.npy (build_panorama.py)
"""
import bpy, sys, math, random
import numpy as np
from mathutils import Vector
src, out, world = sys.argv[1:4]; samples = int(sys.argv[4]) if len(sys.argv) > 4 else 24
W = {
    'city': dict(n=230, near=520, far=2300, night=True, haze=(.055, .04, .085), reach=1700, glow=1.1, size=(70, 260), models='modern-office-skyscraper glass-skyscraper-tower hong-kong-apartment-tower mid-rise-office-building modern-office-building new-york-city-building art-deco-skyscraper television-tower apartment-tower-block'),
    'neo': dict(n=250, near=620, far=3000, night=True, haze=(.10, .055, .20), reach=1900, glow=2.2, size=(140, 620), models='futuristic-skyscraper futuristic-building vertical-farm-building cyberpunk-city-building glass-skyscraper-tower modern-office-skyscraper futuristic-building sci-fi-tech-pillar television-tower'),
    'desert': dict(n=34, near=1500, far=4600, night=False, haze=(1.0, .70, .47), reach=4200, glow=0, size=(240, 900), arc=(-150, -20), sun=(.55, .26, .79), models='futuristic-skyscraper futuristic-building vertical-farm-building glass-skyscraper-tower geodesic-dome sci-fi-reactor-core sci-fi-antenna-dish'),
    'coast': dict(n=70, near=900, far=2600, night=False, haze=(.95, .78, .65), reach=4200, glow=0, size=(45, 130), arc=(130, 235), sun=(.55, .24, .80), models='hotel-building apartment-tower-block glass-office-building modern-office-building modern-apartment-building hotel-building'),
}[world]
rnd = random.Random(7); bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; kinds = []
for m in dict.fromkeys(W['models'].split()):
    had = set(sc.objects); bpy.ops.import_scene.gltf(filepath=f'{src}/{m}/m.glb'); o = [x for x in sc.objects if x not in had and x.type == 'MESH'][0]
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM'); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    v = np.array([Vector(c) for c in o.bound_box]); kinds.append((m, o, v[:, 2].min(), np.ptp(v[:, 2]))); o.hide_render = True
    mat = o.data.materials[0]; nt = mat.node_tree; L = nt.links; N = nt.nodes; O = [n for n in N if n.type == 'OUTPUT_MATERIAL'][0]; surf = O.inputs[0].links[0].from_socket
    if W['night']:
        # Lit windows: cells in metres of the standing tower, some warm, some cold, most dark.
        g = N.new('ShaderNodeNewGeometry'); s = N.new('ShaderNodeSeparateXYZ'); L.new(g.outputs['Position'], s.inputs[0]); a = N.new('ShaderNodeMath'); a.operation = 'ADD'; L.new(s.outputs[0], a.inputs[0]); L.new(s.outputs[1], a.inputs[1])
        q = N.new('ShaderNodeCombineXYZ'); fl = []
        for sock, step, slot in ((a.outputs[0], 5.2, 0), (s.outputs[2], 5.6, 2)):
            d = N.new('ShaderNodeMath'); d.operation = 'DIVIDE'; d.inputs[1].default_value = step; L.new(sock, d.inputs[0]); f = N.new('ShaderNodeMath'); f.operation = 'FLOOR'; L.new(d.outputs[0], f.inputs[0]); L.new(f.outputs[0], q.inputs[slot])
        wn = N.new('ShaderNodeTexWhiteNoise'); wn.noise_dimensions = '3D'; L.new(q.outputs[0], wn.inputs[0]); r = N.new('ShaderNodeValToRGB'); r.color_ramp.interpolation = 'CONSTANT'; e = r.color_ramp.elements
        e[0].color = (0, 0, 0, 1); e[1].position = .77; e[1].color = (1, .55, .22, 1); c2 = e.new(.89); c2.color = (.75, .85, 1, 1); c3 = e.new(.965); c3.color = (.1, .8, 1, 1) if world == 'neo' else (1, .75, .45, 1)
        if world == 'neo': c4 = e.new(.984); c4.color = (1, .12, .65, 1)
        L.new(wn.outputs[0], r.inputs[0]); em = N.new('ShaderNodeEmission'); em.inputs[1].default_value = W['glow']; up = N.new('ShaderNodeSeparateXYZ'); L.new(g.outputs['Normal'], up.inputs[0]); ab = N.new('ShaderNodeMath'); ab.operation = 'ABSOLUTE'; L.new(up.outputs[2], ab.inputs[0]); lt = N.new('ShaderNodeMath'); lt.operation = 'LESS_THAN'; lt.inputs[1].default_value = .4; L.new(ab.outputs[0], lt.inputs[0])
        mu = N.new('ShaderNodeMixRGB'); mu.blend_type = 'MULTIPLY'; mu.inputs[0].default_value = 1; L.new(r.outputs[0], mu.inputs[1]); L.new(lt.outputs[0], mu.inputs[2]); L.new(mu.outputs[0], em.inputs[0]); ad = N.new('ShaderNodeAddShader'); L.new(surf, ad.inputs[0]); L.new(em.outputs[0], ad.inputs[1]); L.new(ad.outputs[0], O.inputs[0])
for k in range(W['n']):
    m, o, z0, H = kinds[k % len(kinds)] if k < len(kinds) * 2 else rnd.choice(kinds)
    lo, hi = W.get('arc', (0, 360)); a = math.radians(lo + (hi - lo) * (k * .618034 % 1)); r = W['near'] + (W['far'] - W['near']) * rnd.random() ** 1.3; tall = W['size'][0] + (W['size'][1] - W['size'][0]) * rnd.random() ** 2.4 * (.55 + .45 * r / W['far'])
    if 'dome' in m or 'reactor' in m or 'dish' in m: tall *= .4
    if m == 'television-tower' and k > len(kinds) * 2: continue
    c = bpy.data.objects.new('t', o.data); sc.collection.objects.link(c); s = tall / H; c.scale = (s, s, s); c.rotation_euler = (0, 0, rnd.random() * 6.3); c.location = (math.cos(a) * r, -math.sin(a) * r, -z0 * s - 6)
sc.render.engine = 'CYCLES'; sc.cycles.samples = samples; sc.cycles.use_denoising = True; sc.render.film_transparent = True; sc.cycles.max_bounces = 3
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam; cam.location = (0, 0, 9); cam.rotation_euler = (math.pi / 2, 0, 0); cam.data.type = 'PANO'; cam.data.panorama_type = 'EQUIRECTANGULAR'; cam.data.clip_end = 20000
wd = bpy.data.worlds.new('w'); sc.world = wd; wd.use_nodes = True; bg = wd.node_tree.nodes['Background']
bg.inputs[0].default_value = {'city': (.06, .07, .16, 1), 'neo': (.12, .08, .3, 1)}.get(world, (.5, .55, .8, 1)); bg.inputs[1].default_value = .7
if 'sun' in W:
    d = W['sun']; sun = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN')); sc.collection.objects.link(sun); sun.data.energy = 6.5; sun.data.color = (1, .7, .42); sun.rotation_euler = Vector((d[0], -d[2], d[1])).to_track_quat('Z', 'Y').to_euler()
sc.render.resolution_x, sc.render.resolution_y = 4096, 2920; w, h = 4096, 2920        # 520 rows for 32 degrees: 16.25 rows a degree
sc.render.use_border = True; sc.render.use_crop_to_border = True; sc.render.border_min_x, sc.render.border_max_x = 0, 1; sc.render.border_min_y, sc.render.border_max_y = 88 / 180, 120 / 180
sc.view_settings.view_transform = 'Raw' if 'Raw' in [i.identifier for i in type(sc.view_settings).bl_rna.properties['view_transform'].enum_items_static] else 'Standard'
sc.render.image_settings.file_format = 'OPEN_EXR'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.image_settings.color_depth = '16'
def shoot(name):
    sc.render.filepath = f'{out}/{world}_{name}.exr'; bpy.ops.render.render(write_still=True); im = bpy.data.images.load(sc.render.filepath); a = np.empty(im.size[0] * im.size[1] * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(im.size[1], im.size[0], 4)[::-1]; return a
light = shoot('light')
for m in {o.data.materials[0] for _, o, _, _ in kinds}:
    nt = m.node_tree; O = [n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'][0]; cd = nt.nodes.new('ShaderNodeCameraData'); d = nt.nodes.new('ShaderNodeMath'); d.operation = 'DIVIDE'; d.inputs[1].default_value = -W['reach']; nt.links.new(cd.outputs['View Distance'], d.inputs[0])
    e = nt.nodes.new('ShaderNodeMath'); e.operation = 'EXPONENT'; nt.links.new(d.outputs[0], e.inputs[0]); em = nt.nodes.new('ShaderNodeEmission'); nt.links.new(e.outputs[0], em.inputs[0]); nt.links.new(em.outputs[0], O.inputs[0])
sc.cycles.samples = 6; sc.cycles.use_denoising = False; sc.cycles.max_bounces = 0
clear = shoot('clear'); al = light[..., 3:]; c = light[..., :3]; k = np.clip(clear[..., :1] / np.maximum(clear[..., 3:], 1e-3), 0, 1)
rgb = c * k + al * (1 - k) * np.array(W['haze'], np.float32)      # both are already times the share covered
r = np.concatenate([rgb / np.maximum(al, 1e-3), al], -1); r = np.roll(r, -r.shape[1] // 4, 1); np.save(f'{out}/{world}_towers.npy', r.astype(np.float32)); print(r.shape, 'highest light', r[..., :3].max())
from PIL import Image
Image.fromarray((np.clip(r[..., :3] * r[..., 3:] + (1 - r[..., 3:]) * np.array([.03, .03, .08] if W['night'] else [.5, .65, .9]), 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)).save(f'{out}/{world}_towers.png')
