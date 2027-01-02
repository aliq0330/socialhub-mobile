"""The arcade around the air hockey table: a room of real machines, its light worked out once (Cycles), kept as two pictures of everything that is
seen from above the table. The phone draws one rectangle for it (`src/features/games/games/hockey/view/hall.ts`).

    python3 tools/games/hockey/hall.py <work folder> [samples] [room|one|two]        needs `bpy` (5), `numpy`, `pillow`   ->   assets/games/hockey/hall.jpg, hall_neon.jpg

The machines are the ones of the arcade venue (assets/venues/models, CC0 / CC BY, ASSET_CREDITS.md). `hall.jpg` is the room under its white lamps, with
the curve 1 - exp(-light); `hall_neon.jpg` holds how much light the two neon colours bring to each point (red: the first, green: the second), so that every
table of the store dyes the same room.
"""
import math, os, sys
import bpy
import numpy as np
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../..'))
WORK = sys.argv[1]
SAMPLES = int(sys.argv[2]) if len(sys.argv) > 2 else 64
ONLY = sys.argv[3] if len(sys.argv) > 3 else ''  # room, one or two: only this light is worked out again, the others are read from the work folder
MODELS = f'{ROOT}/assets/venues/models'
# What the picture covers, seen from EYE (x right, y up, z to the player): the same numbers stand in hall.ts.
EYE = (0.0, 2.3, 1.5)
LONG, LOW, HIGH = 84, -84, 30
W, H = (1536, 1040) if SAMPLES >= 64 else (768, 520)
X, BACK, FRONT, TOP = 3.5, -3.3, 3.2, 3.7

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = 'CYCLES'
sc.cycles.samples = SAMPLES
sc.cycles.use_denoising = True
sc.cycles.max_bounces = 6
sc.cycles.sample_clamp_indirect = 4
sc.view_settings.view_transform = 'Raw'
at = lambda x, y, z: (x, -z, y)


def material(name, color=(.5, .5, .5), rough=.6, metal=0, picture=None, bump=None, tile=1.0, glow=None, packed=False, coat=0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    b = next(x for x in n if x.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = .12
    if picture:
        t = n.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(picture)
        if tile != 1.0:
            c, s = n.new('ShaderNodeTexCoord'), n.new('ShaderNodeMapping'); s.inputs['Scale'].default_value = (tile, tile, tile)
            l.new(c.outputs['UV'], s.inputs['Vector']); l.new(s.outputs['Vector'], t.inputs['Vector'])
        if color == (.5, .5, .5): l.new(t.outputs['Color'], b.inputs['Base Color'])
        else:
            x = n.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = 1; x.inputs[7].default_value = (*color, 1)
            l.new(t.outputs['Color'], x.inputs[6]); l.new(x.outputs[2], b.inputs['Base Color'])
        m['picture'] = t.name
    if glow:
        b.inputs['Emission Color'].default_value = (1, 1, 1, 1); b.inputs['Emission Strength'].default_value = glow
    return m


def mesh(name, verts, faces, mat, uv=None):
    me = bpy.data.meshes.new(name); me.from_pydata([at(*v) for v in verts], [], faces); me.materials.append(mat)
    if uv:
        u = me.uv_layers.new(); [setattr(u.data[i], 'uv', uv[i]) for i in range(len(u.data))]
    o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); return o


def quad(name, a, b, c, d, mat, su=1, sv=1): return mesh(name, [a, b, c, d], [(0, 1, 2, 3)], mat, [(0, 0), (su, 0), (su, sv), (0, sv)])


def box(x, y, z, w, h, d, mat, bevel=.02, turn=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=at(x, y, z), rotation=(0, 0, math.radians(turn))); o = bpy.context.object
    o.scale = (w, d, h); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel: q = o.modifiers.new('b', 'BEVEL'); q.width = bevel; q.segments = 3
    o.data.materials.append(mat); return o


def tube(points, group, r=.016, closed=False):
    """A bent neon tube; `group`: 'one' or 'two', the two colours of the table."""
    c = bpy.data.curves.new('tube', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; c.bevel_resolution = 3
    s = c.splines.new('POLY'); s.points.add(len(points) - 1); s.use_cyclic_u = closed
    for p, v in zip(s.points, points): p.co = (*at(*v), 1)
    c.materials.append(NEON[group]); o = bpy.data.objects.new('tube', c); sc.collection.objects.link(o); return o


def prop(name, x, z, turn, scale=1.0, screen=0):
    """One machine of the venue: its near mesh, its front turned to +z at 0 degrees."""
    bpy.ops.import_scene.gltf(filepath=f'{MODELS}/{name}.glb')
    got = [o for o in bpy.context.selected_objects if o.type == 'MESH']
    for o in got[:]:
        if 'lod1' in o.name: bpy.data.objects.remove(o); got.remove(o)
    m = MADE.get(name)
    if not m:
        m = MADE[name] = material(name, rough=.42, picture=f'{MODELS}/{name}_c.jpg', coat=.25)
        if screen:
            # its bright places (screen, lettering) shine by themselves
            n, l = m.node_tree.nodes, m.node_tree.links; b = next(q for q in n if q.type == 'BSDF_PRINCIPLED'); t = n[m['picture']]
            v = n.new('ShaderNodeSeparateColor'); v.mode = 'HSV'; l.new(t.outputs['Color'], v.inputs['Color'])
            k = n.new('ShaderNodeMapRange'); k.interpolation_type = 'SMOOTHSTEP'; k.inputs['From Min'].default_value = .6; k.inputs['From Max'].default_value = .95; k.inputs['To Max'].default_value = screen
            l.new(v.outputs[2], k.inputs['Value']); l.new(t.outputs['Color'], b.inputs['Emission Color']); l.new(k.outputs['Result'], b.inputs['Emission Strength']); SCREENS.append((k, screen))
    bpy.ops.object.empty_add(location=at(x, 0, z), rotation=(0, 0, math.radians(turn))); e = bpy.context.object; e.scale = (scale,) * 3
    for o in got:
        w = o.matrix_world.copy(); o.parent = None; o.data = o.data.copy(); o.data.transform(w); o.matrix_world.identity()
        o.data.materials.clear(); o.data.materials.append(m)
        for p in o.data.polygons: p.material_index = 0
        o.parent = e


MADE, SCREENS = {}, []
NEON = {k: material(f'neon {k}', (0, 0, 0), glow=0) for k in ('one', 'two')}
TEX = f'{ROOT}/assets/venues/textures'
floor = material('floor', picture=f'{TEX}/arcadeweave.jpg', rough=.7, coat=.12)
wall = material('wall', (.16, .17, .30), rough=.55, picture=f'{TEX}/brickdark.jpg')
low = material('low', (.035, .04, .085), rough=.3, coat=.5)
steel = material('steel', (.30, .31, .36), rough=.28, metal=1)
black = material('black', (.012, .013, .024), rough=.5)
white = material('lamp', (0, 0, 0), glow=0)

quad('floor', (-X - 1, 0, FRONT + 1), (X + 1, 0, FRONT + 1), (X + 1, 0, BACK - .2), (-X - 1, 0, BACK - .2), floor, 5, 5)
quad('back', (-X, 0, BACK), (X, 0, BACK), (X, TOP, BACK), (-X, TOP, BACK), wall, 3.6, 1.9)
for s in (-1, 1): quad('side', (s * X, 0, FRONT), (s * X, 0, BACK), (s * X, TOP, BACK), (s * X, TOP, FRONT), wall, 3.4, 1.9)
quad('front', (X, 0, FRONT), (-X, 0, FRONT), (-X, TOP, FRONT), (X, TOP, FRONT), wall, 3.6, 1.9)
quad('ceiling', (-X, TOP, BACK), (X, TOP, BACK), (X, TOP, FRONT), (-X, TOP, FRONT), black)
# a dark panel along the walls, with a steel edge
box(0, .5, BACK + .03, X * 2, 1.0, .06, low, 0); box(0, 1.01, BACK + .04, X * 2, .03, .08, steel, .006)
for s in (-1, 1): box(s * (X - .03), .5, 0, .06, 1.0, FRONT - BACK, low, 0); box(s * (X - .04), 1.01, 0, .08, .03, FRONT - BACK, steel, .006)
# beams and pipes under the ceiling
for z in (-2.2, -.6, 1.0, 2.6): box(0, TOP - .12, z, X * 2, .2, .16, black, .01)
for x in (-2.3, 2.3): bpy.ops.mesh.primitive_cylinder_add(radius=.06, depth=FRONT - BACK, location=at(x, TOP - .34, 0), rotation=(math.pi / 2, 0, 0)); bpy.context.object.data.materials.append(steel)

# ---- the machines
B = BACK + .55
for n, x in (('arcade1', -2.95), ('arcade3', -2.05), ('arcade5', -1.15), ('arcade2', -.05), ('arcade1', 1.05), ('arcade3', 2.0), ('vending1', 2.95)):
    prop(n, x, B, 0, screen=5 if n != 'vending1' else 3)
for n, z in (('arcade2', -1.55), ('arcade5', -.45), ('arcade1', .7), ('arcade3', 1.75)): prop(n, -X + .58, z, 90, screen=5)
prop('dancemachine', X - 1.0, -1.2, -90, .92, screen=3)
prop('racer', X - 1.1, .55, -90, .95, screen=5)
prop('vending1', X - .7, 1.95, -90, screen=3)
for x, z in ((-2.35, -1.5), (-2.3, .7), (-2.02, -1.95), (1.05, -1.75)): prop('barstool', x, z, x * 40, .8)

# ---- neon: lines along the ceiling and the panels, and signs on the back wall
Y = TOP - .5
tube([(-X + .06, Y, FRONT), (-X + .06, Y, BACK + .06), (0, Y, BACK + .06)], 'one', .022); tube([(X - .06, Y, FRONT), (X - .06, Y, BACK + .06), (.06, Y, BACK + .06)], 'two', .022)
tube([(-X + .09, 1.07, FRONT), (-X + .09, 1.07, BACK + .09)], 'two', .012); tube([(X - .09, 1.07, FRONT), (X - .09, 1.07, BACK + .09)], 'one', .012)
Z = BACK + .07
ring = lambda x, y, r, n=40, a0=0, a1=2 * math.pi: [(x + math.cos(a0 + (a1 - a0) * i / n) * r, y + math.sin(a0 + (a1 - a0) * i / n) * r, Z) for i in range(n + 1)]
# a hungry circle with its dots, a ghost, a star, a bolt, a pad
tube(ring(-2.3, 2.55, .24, 32, .6, 2 * math.pi - .6) + [(-2.3, 2.55, Z)], 'two', closed=True)
for i in range(3): tube(ring(-1.95 + i * .2, 2.55, .03, 12), 'one', .012)
ghost = [(-1.25 + math.cos(a) * .2, 2.6 + math.sin(a) * .2, Z) for a in np.linspace(0, math.pi, 16)] + [(-1.45, 2.3, Z), (-1.37, 2.38, Z), (-1.3, 2.3, Z), (-1.25, 2.38, Z), (-1.2, 2.3, Z), (-1.13, 2.38, Z), (-1.05, 2.3, Z)]
tube(ghost, 'one', closed=True); [tube(ring(-1.25 + k * .07, 2.62, .025, 10), 'two', .012) for k in (-1, 1)]
tube([(math.sin(i * math.pi / 5) * (.3 if i % 2 == 0 else .13), 2.62 + math.cos(i * math.pi / 5) * (.3 if i % 2 == 0 else .13), Z) for i in range(10)], 'two', .02, True)
tube([(1.32, 2.9, Z), (1.1, 2.56, Z), (1.24, 2.56, Z), (1.14, 2.28, Z), (1.42, 2.66, Z), (1.27, 2.66, Z)], 'one', .018, True)
pad = [(2.3 + math.copysign(abs(math.cos(a)) ** .5, math.cos(a)) * .34, 2.58 + math.copysign(abs(math.sin(a)) ** .5, math.sin(a)) * .19, Z) for a in np.linspace(0, 2 * math.pi, 40)[:-1]]
tube(pad, 'two', closed=True); tube([(2.06, 2.58, Z), (2.2, 2.58, Z)], 'one', .012); tube([(2.13, 2.51, Z), (2.13, 2.65, Z)], 'one', .012); [tube(ring(x, y, .025, 10), 'one', .012) for x, y in ((2.42, 2.62), (2.5, 2.54))]
for s, g in ((-1, 'two'), (1, 'one')):
    for z in (-1.2, .6): tube([(s * (X - .05), 2.1, z - .35), (s * (X - .05), 2.75, z), (s * (X - .05), 2.1, z + .35)], g, .018, True); tube([(s * (X - .05), 2.24, z - .18), (s * (X - .05), 2.55, z), (s * (X - .05), 2.24, z + .18)], 'one' if g == 'two' else 'two', .012, True)

# ---- the white lamps, a large one over the table, and the table's own shadow on the floor
lamps = []
for x, z, p, r in [(0, 0, 120, .5)] + [(s * 2.5, z, 60, .12) for s in (-1, 1) for z in (-1.9, 0, 1.9)] + [(0, -2.2, 60, .12)]:
    d = bpy.data.lights.new('l', 'SPOT'); d.energy = p; d.shadow_soft_size = r; d.spot_size = math.radians(118 if x == 0 and z == 0 else 88); d.spot_blend = .8; d.color = (1, .9, .78)
    o = bpy.data.objects.new('l', d); o.location = at(x, TOP - .3, z); sc.collection.objects.link(o); lamps.append((d, p))
t = box(0, .66, 0, 1.18, .28, 1.98, low, .05); t.visible_camera = False
for x in (-.46, .46):
    for z in (-.82, .82): o = box(x, .28, z, .17, .56, .17, low, .03); o.visible_camera = False
# its neon edge shines on the floor
for s in (-1, 1): o = tube([(s * .6, .68, -.95), (s * .6, .68, .95)], 'one', .012); o.visible_camera = False

w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0, 0, 0, 1)
cam = bpy.data.cameras.new('c'); cam.type = 'PANO'; cam.panorama_type = 'EQUIRECTANGULAR'
cam.longitude_min, cam.longitude_max, cam.latitude_min, cam.latitude_max = [math.radians(v) for v in (-LONG, LONG, LOW, HIGH)]
o = bpy.data.objects.new('c', cam); o.location = at(*EYE); o.rotation_euler = (math.pi / 2, 0, 0); sc.collection.objects.link(o); sc.camera = o
sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = W, H, 100
sc.render.image_settings.file_format = 'OPEN_EXR'; sc.render.image_settings.color_mode = 'RGB'


def shot(name, lamp, one, two, screen):
    for d, p in lamps: d.energy = p * lamp
    for k, v in (('one', one), ('two', two)): next(x for x in NEON[k].node_tree.nodes if x.type == 'BSDF_PRINCIPLED').inputs['Emission Strength'].default_value = v
    for k, v in SCREENS: k.inputs['To Max'].default_value = v * screen
    sc.render.filepath = f'{WORK}/{name}.exr'; ONLY in ('', name) and bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(sc.render.filepath); im.colorspace_settings.name = 'Non-Color'
    px = np.empty(W * H * 4, np.float32); im.pixels.foreach_get(px)
    return px.reshape(H, W, 4)[::-1, :, :3]


room = shot('room', 1, 0, 0, 1)
one = shot('one', 0, 26, 0, 0).mean(2)
two = shot('two', 0, 0, 26, 0).mean(2)
curve = lambda a: ((1 - np.exp(-np.maximum(a, 0))) ** (1 / 2.2) * 255 + .5).astype(np.uint8)
out = f'{ROOT}/assets/games/hockey'
Image.fromarray(curve(room)).save(f'{out}/hall.jpg', quality=84, optimize=True)
Image.fromarray(curve(np.stack([one, two, np.zeros_like(one)], 2))).resize((W // 2, H // 2), Image.LANCZOS).save(f'{out}/hall_neon.jpg', quality=84, optimize=True)
A, C = np.array([.12, .89, 1.0]), np.array([1, .24, .6])
mix = room + one[..., None] * (A ** 2.2) * 1.6 + two[..., None] * (C ** 2.2) * 1.6
Image.fromarray(curve(mix)).save(f'{WORK}/look.png')
