"""What lives over the street: owl, sparrow, birds far away, butterfly, clouds, the moon; every one modelled here out of balls and cones (docs/HOME-STREET.md).
<python with bpy> tools/street/life.py <work folder> [name ...]"""
import math
import os
import random
import sys

import bpy
from mathutils import Vector

OUT = sys.argv[1] + '/life/'
os.makedirs(OUT, exist_ok=True)
ONLY = sys.argv[2:]


def lin(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c] + [1]


def stage(size, view, world='#DCE6FF', strength=.75, sun=2.6, warm='#FFF0D8', turn=(48, 0, 32)):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.samples = 32
    s.cycles.use_denoising = True
    s.render.film_transparent = True
    s.render.threads_mode, s.render.threads = 'FIXED', 1
    s.render.resolution_x, s.render.resolution_y = size
    s.view_settings.view_transform = 'Standard'
    s.render.image_settings.color_mode = 'RGBA'
    w = bpy.data.worlds.new('w')
    s.world = w
    w.use_nodes = True
    b = w.node_tree.nodes['Background']
    b.inputs[0].default_value, b.inputs[1].default_value = lin(world), strength
    l = bpy.data.lights.new('s', 'SUN')
    l.energy, l.color, l.angle = sun, lin(warm)[:3], .3
    o = bpy.data.objects.new('s', l)
    s.collection.objects.link(o)
    o.rotation_euler = [math.radians(a) for a in turn]
    c = bpy.data.cameras.new('c')
    c.type, c.ortho_scale = 'ORTHO', view
    cam = bpy.data.objects.new('c', c)
    s.collection.objects.link(cam)
    cam.location, cam.rotation_euler = (0, -20, 0), (math.radians(90), 0, 0)
    s.camera = cam


MATS = {}


def mat(color, rough=.8, glow=0.0):
    m = bpy.data.materials.new(color)
    m.use_nodes = True
    p = m.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = lin(color)
    p.inputs['Roughness'].default_value = rough
    p.inputs['Emission Color'].default_value = lin(color)
    p.inputs['Emission Strength'].default_value = glow
    return m


def smooth(o, m, parent):
    for p in o.data.polygons:
        p.use_smooth = True
    o.data.materials.append(m)
    o.parent = parent
    return o


def ball(m, at, size, parent=None, turn=(0, 0, 0)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=40, ring_count=24, location=at, rotation=[math.radians(a) for a in turn])
    o = bpy.context.object
    o.scale = size
    return smooth(o, m, parent)


def cone(m, at, r, h, parent=None, turn=(0, 0, 0), flat=1.0):
    bpy.ops.mesh.primitive_cone_add(vertices=28, radius1=r, depth=h, location=at, rotation=[math.radians(a) for a in turn])
    o = bpy.context.object
    o.scale = (1, flat, 1)
    return smooth(o, m, parent)


def group(at=(0, 0, 0), turn=(0, 0, 0)):
    o = bpy.data.objects.new('g', None)
    bpy.context.scene.collection.objects.link(o)
    o.location, o.rotation_euler = at, [math.radians(a) for a in turn]
    return o


def shoot(name):
    if ONLY and name.split('_')[0] not in ONLY:
        return
    bpy.context.scene.render.filepath = f'{OUT}{name}.png'
    bpy.ops.render.render(write_still=True)
    print('OK', name, flush=True)


# ---- the owl: sits, blinks, looks to both sides, spreads its wings ----------------------------------------------------------------------
def owl(name, look=0, shut=0.0, wings=0):
    stage((192, 192), 3.5, world='#C9C2FF', strength=.8, sun=2.4, warm='#FFE3B0')
    brown, dark, cream, beige = mat('#8A5F48'), mat('#5F3F3A'), mat('#F3DDBB'), mat('#D9AE7E')
    gold, black, white, beak = mat('#FFC93A', .25), mat('#1A1020', .1), mat('#FFFFFF', .3, 1), mat('#F09A32', .4)
    ball(brown, (0, 0, -.42), (.78, .66, .92))
    ball(cream, (0, -.2, -.5), (.58, .52, .74))
    for row, n in ((-.28, 3), (-.55, 4), (-.82, 3)):
        for i in range(n):
            x = (i - (n - 1) / 2) * .24
            ball(beige, (x, -.7 + abs(x) * .28 + abs(row + .5) * .12, row), (.075, .04, .06))
    cone(dark, (0, .35, -1.35), .3, .7, turn=(-160, 0, 0), flat=.5)
    for s in (-1, 1):
        if wings:
            g = group((s * .62, .05, -.02), (0, -s * (28 if wings == 1 else -14), 0))
            for i, (l, a) in enumerate(((.95, 0), (.86, 20), (.72, 42), (.55, 64))):
                r = math.radians(a)
                ball(dark if i % 2 else brown, (s * math.cos(r) * l * .5, .02 * i, -math.sin(r) * l * .5), (l * .56, .09, .2), g, (0, s * a, 0))
        else:
            ball(dark, (s * .72, -.02, -.48), (.2, .46, .68), None, (0, s * 9, 0))
        for i in (-1, 0, 1):
            ball(beak, (s * .28 + i * .1, -.5, -1.3), (.055, .13, .07))
    h = group((0, 0, .55), (0, 0, look))
    ball(brown, (0, 0, 0), (.84, .7, .66), h)
    for s in (-1, 1):
        cone(dark, (s * .55, -.02, .58), .2, .52, h, (0, s * 24, 0), .7)
        ball(cream, (s * .34, -.42, -.02), (.4, .3, .42), h)
        ball(gold, (s * .34, -.62, .02), (.27, .14, .27), h)
        ball(black, (s * .33, -.73, .02), (.165, .07, .17), h)
        ball(white, (s * .33 + .06, -.8, .1), (.05, .02, .05), h)
        if shut:
            ball(beige, (s * .34, -.64, .02), (.3, .2, .3), h)
            ball(dark, (s * .34, -.83, -.06), (.2, .03, .025), h)
    cone(beak, (0, -.78, -.14), .11, .3, h, (196, 0, 0))
    shoot(name)


# ---- the sparrow, from its side --------------------------------------------------------------------------------------------------------
def sparrow(name, nod=0, wing=None):
    stage((144, 144), 3.0)
    back, belly, cap, dark, beak, black = mat('#A8693F'), mat('#F4E6D2'), mat('#7C452C'), mat('#4C2F28'), mat('#F2B544', .4), mat('#17101A', .1)
    white = mat('#FFFFFF', .3, 1)
    g = group((0, 0, 0), (0, 0 if wing is None else 14, 0))
    ball(back, (0, 0, 0), (.82, .56, .6), g, (0, 18, 0))
    ball(belly, (.12, -.1, -.14), (.7, .53, .5), g, (0, 14, 0))
    ball(dark, (-.98, .02, .2), (.52, .16, .1), g, (0, 24, 0))
    if wing is None:
        ball(cap, (-.2, -.46, .02), (.56, .14, .32), g, (0, 24, 0))
        ball(dark, (-.45, -.5, .06), (.36, .11, .15), g, (0, 26, 0))
        for x in (-.02, .2):
            bpy.ops.mesh.primitive_cylinder_add(radius=.03, depth=.4, location=(x, -.1, -.72))
            smooth(bpy.context.object, dark, g)
    else:
        ball(cap, (-.18, -.5, wing * .5), (.36, .12, .72), g, (0, wing * -22, 0))
        ball(dark, (-.36, -.44, wing * .72), (.24, .08, .52), g, (0, wing * -30, 0))
    h = group((.58, 0, .44), (0, nod, 0))
    h.parent = g
    ball(cap, (0, 0, .06), (.44, .42, .42), h)
    ball(belly, (.1, -.12, -.08), (.36, .34, .3), h)
    ball(black, (.2, -.38, .08), (.075, .05, .08), h)
    ball(white, (.23, -.43, .11), (.025, .02, .025), h)
    cone(beak, (.5, -.05, -.02), .12, .3, h, (0, 92, 0))
    shoot(name)


# ---- clouds: heaps of balls, soft and a little see-through at the edge (build.py) --------------------------------------------------------
def cloud(name, seed, n):
    stage((420, 220), 8.4, world='#D3E4FF', strength=.86, sun=.95, warm='#FFF6E6', turn=(38, 0, 30))
    m, r = mat('#FFFFFF', 1), random.Random(seed)
    for i in range(n):
        x = (i / (n - 1) - .5) * 5.4
        size = .5 + .95 * math.cos(x / 5.4 * math.pi) ** .8 * r.uniform(.75, 1.1)
        ball(m, (x + r.uniform(-.2, .2), r.uniform(-.5, .5), size * .62 - .95), (size * 1.12, size, size))
    ball(m, (0, 0, -.95), (3.1, .8, .42))
    shoot(name)


def moon():
    stage((256, 256), 2.3, world='#8E9BFF', strength=.62, sun=3.5, warm='#FFF4D8', turn=(74, 0, 34))
    m = mat('#FFF0C8', 1)
    t = m.node_tree
    P = t.nodes['Principled BSDF']
    tc = t.nodes.new('ShaderNodeTexCoord').outputs['Object']
    n = t.nodes.new('ShaderNodeTexNoise')
    n.inputs['Scale'].default_value, n.inputs['Detail'].default_value = 1.9, 4
    t.links.new(tc, n.inputs['Vector'])
    ramp = t.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[1].position = .42, .58
    ramp.color_ramp.elements[0].color, ramp.color_ramp.elements[1].color = lin('#EBD9B4'), lin('#FFF8E4')
    t.links.new(n.outputs['Fac'], ramp.inputs['Fac'])
    t.links.new(ramp.outputs['Color'], P.inputs['Base Color'])
    bpy.ops.mesh.primitive_uv_sphere_add(segments=256, ring_count=128)
    o = bpy.context.object
    r = random.Random(12)
    holes = []
    for _ in range(46):
        a, b = r.uniform(-1.3, 1.3), r.uniform(-1.2, 1.2)
        holes.append((Vector((math.sin(a) * math.cos(b), -math.cos(a) * math.cos(b), math.sin(b))), r.choice((.05, .07, .09, .12, .17, .24))))
    for v in o.data.vertices:
        d = v.co.normalized()
        h = 0.0
        for c, w in holes:
            q = (d - c).length / w
            if q < 1.35:
                h += w * (.2 * (q * q - 1) if q < 1 else .1 * (1 - (q - 1) / .35) * (q - 1) * 4)
        v.co = d * (1 + h * .55)
    smooth(o, m, None)
    shoot('moon')


for f, a in (('sit', {}), ('blink', {'shut': 1}), ('left', {'look': -48}), ('right', {'look': 48}), ('up', {'wings': 1}), ('down', {'wings': 2})):
    owl('owl_' + f, **a)
for f, a in (('sit', {}), ('nod', {'nod': 38}), ('up', {'wing': 1}), ('down', {'wing': -1})):
    sparrow('sparrow_' + f, **a)
for i, (seed, n) in enumerate(((3, 7), (11, 5), (24, 8))):
    cloud(f'cloud_{i}', seed, n)
if not ONLY or 'moon' in ONLY:
    moon()
