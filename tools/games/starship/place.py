"""
Gemideki Hain, step 3: a place with its light worked out beforehand (docs/STARSHIP.md).
  python tools/games/starship/place.py <work folder with tiles.png> <repository> ship|polar|submarine  preview [x y z  tx ty tz  name] | bake
Floors, walls, doors and the light are the same work everywhere; what a place looks like is written in `place_<name>.py`, the tools in `kit.py`.
"""
import bpy, importlib, math, os, sys, time
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
t0 = time.time()
P = importlib.import_module(f'place_{PLACE}'); ACCENT, KIND, PAINT = P.ACCENT, P.KIND, P.PAINT
SCREEN_FILE = f'{REPO}/assets/games/starship/screens.jpg'

# ------------------------------------------------------------------ floors
for q, r in enumerate(PLAN['rooms']):
    name, tint = P.FLOOR[r['id']]; y = q * .0005  # a hair apart, so that every room gets its own place in the picture of light
    for x in range(r['x0'], r['x1']):
        for z in range(r['z0'], r['z1']):
            n, t = P.tile(r['id'], x, z, name, tint); k = R.uniform(.95, 1.05); quad('floor', [(x, y, z + 1), (x + 1, y, z + 1), (x + 1, y, z), (x, y, z)], n, (0, 0, 1, 1), tuple(c * k for c in t))

# ------------------------------------------------------------------ walls: a panel a metre, a skirting, a line of light, a dark rim on top
def side(x0, z0, x1, z1, nx, nz):
    """One side of a wall from its left end to its right end, seen from the front (nx, nz)."""
    L = math.dist((x0, z0), (x1, z1)); dx, dz = (x1 - x0) / L, (z1 - z0) / L
    cuts = [0]; first = x0 if abs(dx) > .5 else z0; s = dx if abs(dx) > .5 else dz
    c = [abs(k - first) for k in range(40) if .2 < (k - first) * s < L - .2]; cuts = [0] + sorted(c) + [L]
    for i, (a, b) in enumerate(zip(cuts, cuts[1:])):
        px, pz = x0 + dx * (a + b) / 2 + nx * .35, z0 + dz * (a + b) / 2 + nz * .35; r = room(px, pz)
        if r is None: continue
        Q = lambda t, y, o=0.0: (x0 + dx * t + nx * o, y, z0 + dz * t + nz * o)
        n = KIND[r][(int(px) + int(pz)) % len(KIND[r])]; f = min(1, b - a); t = PAINT[r]
        quad('solid', [Q(a, .16), Q(b, .16), Q(b, HT - .16), Q(a, HT - .16)], n, (0, 0, f, 1), t)
        quad('solid', [Q(a, 0, .03), Q(b, 0, .03), Q(b, .13, .03), Q(a, .13, .03)], 'skirt', (0, 0, f, .3), (.9, .95, 1.1)); quad('solid', [Q(a, .13, .03), Q(b, .13, .03), Q(b, .16), Q(a, .16)], 'dark')
        quad('solid', [Q(a, HT - .16), Q(b, HT - .16), Q(b, HT, .02), Q(a, HT, .02)], 'dark', (0, 0, f, .2), (1.6, 1.7, 2.0))
        if r in ACCENT: glow([Q(a, HT - .125, .024), Q(b, HT - .125, .024), Q(b, HT - .09, .026), Q(a, HT - .09, .026)], 'plain', ACCENT[r], 1.0)
for w in PLAN['walls']:
    x0, z0, x1, z1 = w['x0'], w['z0'], w['x1'], w['z1']
    for a in ((x0, z1, x1, z1, 0, 1), (x1, z0, x0, z0, 0, -1), (x1, z1, x1, z0, 1, 0), (x0, z0, x0, z1, -1, 0)):
        mx, mz = (a[0] + a[2]) / 2 - a[4] * .01, (a[1] + a[3]) / 2 - a[5] * .01  # an end that stands inside another wall is not seen
        if math.dist(a[:2], a[2:4]) > .3 or not any(o is not w and o['x0'] <= mx <= o['x1'] and o['z0'] <= mz <= o['z1'] for o in PLAN['walls']): side(*a)
xs = sorted({v for w in PLAN['walls'] for v in (w['x0'], w['x1'])}); zs = sorted({v for w in PLAN['walls'] for v in (w['z0'], w['z1'])})
for a, b in zip(zs, zs[1:]):  # the rim on top, without overlaps
    start = None
    for i, x in enumerate(xs):
        inside = i + 1 < len(xs) and any(w['x0'] <= x and xs[i + 1] <= w['x1'] and w['z0'] <= a and b <= w['z1'] for w in PLAN['walls'])
        if inside and start is None: start = x
        if not inside and start is not None: quad('solid', [(start, HT, b), (x, HT, b), (x, HT, a), (start, HT, a)], 'dark', (.1, .1, .9, .9), (1.9, 2.05, 2.5)); start = None

# ------------------------------------------------------------------ door frames in the colour of the room behind
for d in PLAN['doors']:
    F = PLAN['frame']; c = P.FRAME(d)
    for e, s in ((d['from'], 1), (d['to'], -1)):
        a, b = sorted((e - s * .02, e + s * F)); o = T + .05
        lo, hi = ((a, 0, d['at'] - o), (b, HT + .12, d['at'] + o)) if d['across'] else ((d['at'] - o, 0, a), (d['at'] + o, HT + .12, b)); box('solid', lo, hi, 'steel', (.62, .68, .8), .03)
        m = (a + b) / 2
        for q in (-1, 1):
            if d['across']: p = [(m - .025 * q, .2, d['at'] + q * (o + .004)), (m + .025 * q, .2, d['at'] + q * (o + .004)), (m + .025 * q, HT - .1, d['at'] + q * (o + .004)), (m - .025 * q, HT - .1, d['at'] + q * (o + .004))]
            else: p = [(d['at'] + q * (o + .004), .2, m + .025 * q), (d['at'] + q * (o + .004), .2, m - .025 * q), (d['at'] + q * (o + .004), HT - .1, m - .025 * q), (d['at'] + q * (o + .004), HT - .1, m + .025 * q)]
            glow(p, 'plain', c)
        t = [(a + .03, HT + .124, d['at'] + o - .05), (b - .03, HT + .124, d['at'] + o - .05), (b - .03, HT + .124, d['at'] - o + .05), (a + .03, HT + .124, d['at'] - o + .05)] if d['across'] else [(d['at'] - o + .05, HT + .124, b - .03), (d['at'] + o - .05, HT + .124, b - .03), (d['at'] + o - .05, HT + .124, a + .03), (d['at'] - o + .05, HT + .124, a + .03)]
        glow(t, 'plain', c, .9)
    if d['across']: quad('solid', [(d['from'], .006, d['at'] + .16), (d['to'], .006, d['at'] + .16), (d['to'], .006, d['at'] - .16), (d['from'], .006, d['at'] - .16)], 'steel', (0, 0, 1, .3), (.7, .75, .85))
    else: quad('solid', [(d['at'] - .16, .006, d['to']), (d['at'] + .16, .006, d['to']), (d['at'] + .16, .006, d['from']), (d['at'] - .16, .006, d['from'])], 'steel', (0, 0, .3, 1), (.7, .75, .85))
for v in PLAN['vents']: x, z = v['x'], v['z']; box('solid', (x - .46, 0, z - .46), (x + .46, .045, z + .46), 'steel', (.7, .74, .82), .02, faces=dict(top=('grate', (0, 0, 1, 1), (.75, .8, .95))))

# ------------------------------------------------------------------ to Blender
bpy.ops.wm.read_factory_settings(use_empty=True); scene = bpy.context.scene
def material(name, picture, glows):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = .7; b.inputs['Specular IOR Level'].default_value = .0
    t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(picture); u = nt.nodes.new('ShaderNodeUVMap'); u.uv_map = 'UVMap'; a = nt.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'tint'
    x = nt.nodes.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = 1; L = nt.links.new; L(u.outputs[0], t.inputs[0]); L(t.outputs[0], x.inputs[6]); L(a.outputs[0], x.inputs[7])
    if glows: b.inputs['Base Color'].default_value = (0, 0, 0, 1); L(x.outputs[2], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = glows
    else: L(x.outputs[2], b.inputs['Base Color'])
    return m
MAT = dict(solid=material('solid', f'{W}/tiles.png', 0), glow=material('glow', SCREEN_FILE, 5.0))
objs = {}
for g, parts in groups.items():
    v = np.concatenate([p[0] for p in parts]); uv = np.concatenate([p[2] for p in parts]); tint = np.concatenate([p[3] for p in parts]); f, sm, o = [], [], 0
    for p in parts: f += [tuple(int(i) + o for i in q) for q in p[1]]; sm += [p[4]] * len(p[1]); o += len(p[0])
    me = bpy.data.meshes.new(g); me.from_pydata(v.tolist(), [], f); me.materials.append(MAT['glow' if g == 'glow' else 'solid']); idx = np.empty(len(me.loops), int); me.loops.foreach_get('vertex_index', idx)
    me.uv_layers.new(name='UVMap').data.foreach_set('uv', uv[idx].ravel()); c = me.color_attributes.new('tint', 'FLOAT_COLOR', 'CORNER'); c.data.foreach_set('color', np.concatenate([tint[idx], np.ones((len(idx), 1))], 1).ravel()); me.polygons.foreach_set('use_smooth', sm)
    ob = bpy.data.objects.new(g, me); scene.collection.objects.link(ob); objs[g] = ob; print(g, sum(len(q) - 2 for q in f), 'triangles')
    bpy.context.view_layer.objects.active = ob; ob.select_set(True); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=.0004); bpy.ops.object.mode_set(mode='OBJECT'); ob.select_set(False)
if 'plants' in objs: objs['plants'].data.materials[0] = MAT['solid']

# ------------------------------------------------------------------ light
wd = bpy.data.worlds.new('w'); scene.world = wd; wd.use_nodes = True; bg = wd.node_tree.nodes['Background']; bg.inputs[0].default_value = (*P.SKY[0], 1); bg.inputs[1].default_value = P.SKY[1]
def lamp(kind, energy, color, to, **k):
    d = bpy.data.lights.new('l', kind); d.energy = energy; d.color = color
    for a, b in k.items(): setattr(d, a, b)
    o = bpy.data.objects.new('l', d); o.location = (to[0], -to[2], to[1]); scene.collection.objects.link(o); return o
for r in PLAN['rooms']:
    if not P.POWER.get(r['id']): continue
    w, d = r['x1'] - r['x0'], r['z1'] - r['z0']; nx, nz = max(1, round(w / 4)), max(1, round(d / 4))
    for i in range(nx):
        for j in range(nz): lamp('AREA', P.POWER[r['id']] * w * d / nx / nz * .42, P.WHITE[r['id']], (r['x0'] + (i + .5) * w / nx, 3.1, r['z0'] + (j + .5) * d / nz), shape='DISK', size=.55, spread=math.radians(112))
for e, c, to, size in P.LAMPS: lamp('POINT', e, c, to, shadow_soft_size=size)
lamp('SUN', P.SUN[0], P.SUN[1], (0, 10, 0), angle=.2).rotation_euler = (math.radians(P.SUN[2][0]), math.radians(P.SUN[2][1]), 0)
scene.render.engine = 'CYCLES'; scene.cycles.device = 'CPU'; scene.cycles.use_denoising = True; scene.cycles.max_bounces = 4; scene.cycles.diffuse_bounces = 3; scene.cycles.sample_clamp_indirect = 4

if MODE == 'preview':
    scene.view_settings.view_transform = 'AgX'; c = bpy.data.cameras.new('c'); c.lens_unit = 'FOV'; c.angle = math.radians(50); co = bpy.data.objects.new('c', c); scene.collection.objects.link(co); scene.camera = co
    v = [float(a) for a in sys.argv[5:11]] or [18, 27, 32, 18, 0, 12.5]; e, a = np.array(v[:3]), np.array(v[3:]); from mathutils import Vector
    co.location = (e[0], -e[2], e[1]); co.rotation_euler = Vector((a[0] - e[0], -(a[2] - e[2]), a[1] - e[1])).to_track_quat('-Z', 'Y').to_euler()
    out = sys.argv[11] if len(sys.argv) > 11 else 'view'; scene.render.resolution_x, scene.render.resolution_y = 1100, 760; scene.cycles.samples = 20; scene.render.filepath = f'{W}/{out}.png'; bpy.ops.render.render(write_still=True); print('done', round(time.time() - t0)); sys.exit()

# ------------------------------------------------------------------ bake: floor and everything else share one picture of light
SIZE = int(sys.argv[5]) if len(sys.argv) > 5 else 2048
obs = [objs[g] for g in ('floor', 'solid', 'plants')]
for o in obs: o.data.uv_layers.new(name='light'); o.data.uv_layers['light'].active = True
bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in obs]; bpy.context.view_layer.objects.active = obs[0]
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=.0009, area_weight=0, correct_aspect=True, scale_to_bounds=False)
bpy.ops.object.mode_set(mode='OBJECT')
im = bpy.data.images.new('light', SIZE, SIZE, float_buffer=True)
nt = MAT['solid'].node_tree; t = nt.nodes.new('ShaderNodeTexImage'); t.image = im; u = nt.nodes.new('ShaderNodeUVMap'); u.uv_map = 'light'; nt.links.new(u.outputs[0], t.inputs[0]); nt.nodes.active = t
# the hull is large and simple: its light is kept in the colours of its corners
ro = objs['roof']; a = ro.data.color_attributes.new('baked', 'FLOAT_COLOR', 'CORNER'); ro.data.color_attributes.active_color = a; bpy.ops.object.select_all(action='DESELECT'); ro.select_set(True); bpy.context.view_layer.objects.active = ro
scene.cycles.samples = 256; bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, target='VERTEX_COLORS')
bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in obs]; bpy.context.view_layer.objects.active = obs[0]
scene.cycles.samples = 128; s = time.time(); bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=4, margin_type='EXTEND', use_clear=True)
px = np.empty(SIZE * SIZE * 4, np.float32); im.pixels.foreach_get(px); L = px.reshape(SIZE, SIZE, 4)[::-1, :, :3]; np.save(f'{W}/light.npy', L.astype(np.float16)); print('baked in', round(time.time() - s), 's; percentiles', np.percentile(L, (50, 90, 99, 99.9)).round(2))
for o in objs.values(): o.data.uv_layers['UVMap'].active_render = True
# plain numbers for `finish.py`: a point a corner, equal ones shared
out = {}
for g, o in objs.items():
    me = o.data; me.calc_loop_triangles(); n = len(me.loops); idx = np.empty(n, int); me.loops.foreach_get('vertex_index', idx); co = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)[idx]
    a = np.empty(n * 2); me.uv_layers['UVMap'].data.foreach_get('uv', a); b = np.zeros(n * 2)
    if g not in ('glow', 'roof'): me.uv_layers['light'].data.foreach_get('uv', b)
    c = np.empty(n * 4); me.color_attributes['tint'].data.foreach_get('color', c)
    if g == 'roof': k = np.empty(n * 4); me.color_attributes['baked'].data.foreach_get('color', k); print('hull light', np.percentile(k, (50, 99)).round(2)); c = c * k
    tri = np.empty(len(me.loop_triangles) * 3, int); me.loop_triangles.foreach_get('loops', tri)
    rows = np.concatenate([np.stack([co[:, 0], co[:, 2], -co[:, 1]], 1), a.reshape(-1, 2), b.reshape(-1, 2), c.reshape(-1, 4)[:, :3]], 1).round(5); u, inv = np.unique(rows, axis=0, return_inverse=True); out[f'{g}_v'] = u.astype(np.float32); out[f'{g}_f'] = inv.ravel()[tri]
np.savez(f'{W}/ship.npz', **out); print('done', round(time.time() - t0))
