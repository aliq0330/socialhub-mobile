"""Hırsız Polis, step 1b: looks into the shop windows, crates of fruit and leaves on black, rendered once so that the phone draws one flat picture.  python windows.py <work folder>  (called by tiles.py)"""
import math, random, sys
import bpy
from mathutils import Vector
W = sys.argv[1]; R = random.Random(11)
def srgb(h): return tuple((c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4) for c in (int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)))
M = {}
def mat(c, rough=.55, metal=0, glow=0):
    k = (c, rough, metal, glow)
    if k not in M: m = bpy.data.materials.new(str(k)); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF'].inputs; b['Base Color'].default_value = (*srgb(c), 1); b['Roughness'].default_value = rough; b['Metallic'].default_value = metal; b['Emission Color'].default_value = (*srgb(c), 1); b['Emission Strength'].default_value = glow; M[k] = m
    return M[k]
def done(o, m, smooth=True): o.data.materials.append(m); o.data.shade_smooth() if smooth else None; return o
def box(x0, y0, z0, x1, y1, z1, m): bpy.ops.mesh.primitive_cube_add(size=1, location=((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)); o = bpy.context.object; o.scale = (x1 - x0, y1 - y0, z1 - z0); return done(o, m, False)
def ball(x, y, z, r, m, s=(1, 1, 1), rot=0): bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=12, radius=r, location=(x, y, z), rotation=(0, 0, rot)); o = bpy.context.object; o.scale = s; return done(o, m)
def can(x, y, z, r, h, m): bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=r, depth=h, location=(x, y, z + h / 2)); return done(bpy.context.object, m)
def cone(x, y, z, r, h, m): bpy.ops.mesh.primitive_cone_add(vertices=20, radius1=r, radius2=r * .35, depth=h, location=(x, y, z + h / 2)); return done(bpy.context.object, m)
def torus(x, y, z, r, q, m, rot=(math.pi / 2, 0, 0)): bpy.ops.mesh.primitive_torus_add(location=(x, y, z), rotation=rot, major_radius=r, minor_radius=q, major_segments=28, minor_segments=8); return done(bpy.context.object, m)
def light(x, y, z, e, c=(1, .78, .5), s=.6): l = bpy.data.lights.new('l', 'AREA'); l.energy = e; l.color = c; l.size = s; o = bpy.data.objects.new('l', l); o.location = (x, y, z); o.rotation_euler = (Vector((0, .4, .5)) - Vector((x, y, z))).to_track_quat('-Z', 'Y').to_euler(); bpy.context.collection.objects.link(o)
def fresh():
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
def shot(name, w, h, eye, at, wide, world=.25, alpha=False):
    s = bpy.context.scene; c = bpy.data.cameras.new('c'); c.type = 'ORTHO' if wide else 'PERSP'; c.ortho_scale = wide or 1; o = bpy.data.objects.new('c', c); o.location = eye; o.rotation_euler = (Vector(at) - Vector(eye)).to_track_quat('-Z', 'Y').to_euler(); bpy.context.collection.objects.link(o); s.camera = o
    s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'; s.cycles.samples = 40; s.cycles.use_denoising = True; s.render.resolution_x, s.render.resolution_y = w, h; s.view_settings.view_transform = 'Standard'; s.render.film_transparent = alpha; s.render.image_settings.color_mode = 'RGBA' if alpha else 'RGB'
    if not s.world: s.world = bpy.data.worlds.new('w'); s.world.use_nodes = True
    s.world.node_tree.nodes['Background'].inputs[1].default_value = world; s.render.filepath = f'{W}/{name}.png'; bpy.ops.render.render(write_still=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
def room(back, floor, shelf=()):
    box(-2.2, 1.1, 0, 2.2, 1.2, 2, mat(back, .9)); box(-2.2, -.4, -.1, 2.2, 1.2, 0, mat(floor, .6)); box(-2.1, -.4, 0, -2.0, 1.2, 2, mat(back, .9)); box(2.0, -.4, 0, 2.1, 1.2, 2, mat(back, .9)); light(0, -.2, 1.9, 34); light(-1.2, -1.2, 1.3, 12, (1, .9, .75), 1.2); light(1.3, -1.2, 1.3, 12, (1, .9, .75), 1.2)
    for z in shelf: box(-2, .55, z - .05, 2, 1.1, z, mat('#7A4A26', .5)); box(-2, .5, z - .06, 2, .55, z + .015, mat('#93602F', .5))
COL = ['#D2382E', '#F2B632', '#2E8B57', '#2F6FB0', '#F1E8D6', '#7B4B94', '#E07A2E']
room('#8A5A33', '#6E4427', (.62, 1.22)); 
for z in (.62, 1.22, 0):   # bakkal: jars, tins, boxes, bottles
    x = -1.88
    while x < 1.86:
        k = R.random(); c = R.choice(COL); w = R.uniform(.09, .14)
        if k < .3: can(x, .78, z, w * .8, R.uniform(.22, .36), mat(c, .35)); can(x, .78, z + .1, w * .82, .1, mat('#F6EFE2', .5))
        elif k < .55: h = R.uniform(.28, .46); box(x - w, .68, z, x + w, .92, z + h, mat(c, .6)); box(x - w * .7, .675, z + h * .35, x + w * .7, .68, z + h * .75, mat('#F6EFE2', .6))
        elif k < .8: can(x, .78, z, .065, .26, mat(R.choice(['#7A2E1A', '#2E6B3A', '#B9782E']), .12)); can(x, .78, z + .26, .026, .12, mat('#D9B45A', .3, .5))
        else: ball(x, .8, z + .13, .13, mat('#E9D9A6', .4), (1, 1, 1.05)); can(x, .8, z + .24, .07, .05, mat('#A5281E', .4))
        x += w * 2 + .04
shot('v_bakkal', 1024, 512, (0, -4, .98), (0, 1, .94), 3.9); fresh()
room('#1C2B52', '#14203E', (.0,)); [light(x, .1, 1.7, 7, (1, .95, .85), .2) for x in (-1.4, 0, 1.4)]; G = mat('#FFC23A', .16, 1)   # kuyumcu
for x in (-1.6, -.8, 0, .8, 1.6): cone(x, .75, .1, .2, .62, mat('#1B1C28', .8)); ball(x, .75, .86, .13, mat('#1B1C28', .8)); [torus(x, .72 - .02 * i, .56 - .07 * i, .15 + .035 * i, .017 + .004 * (i == 1), G, (math.pi / 2 + .5, 0, 0)) for i in range(3)]; ball(x, .5, .37, .045, mat(['#E02A3A', '#2ECC71', '#3B82FF'][round(x * 1.25) % 3], .08))
for i in range(11): x = -1.8 + i * .36; box(x - .11, .12, 0, x + .11, .36, .1, mat('#7A1E2E', .8)); torus(x, .22, .15, .055, .015, G, (math.pi / 2.4, 0, 0)); ball(x, .18, .215, .024, mat('#EAF6FF', .02))
for i in range(5): x = -1.7 + i * .85; can(x + .35, .95, 1.0, .1, .03, G); torus(x + .35, .93, 1.3, .17, .03, G)
shot('v_kuyumcu', 1024, 512, (0, -4, .98), (0, 1, .74), 3.9, .4); fresh()
room('#B98A52', '#8A5A33', (.55, 1.1, 1.6)); B = [mat(c, .75) for c in ('#C98A45', '#B8743A', '#D9A35C')]   # fırın
for z in (0, .55, 1.1):
    x = -1.8
    while x < 1.85: k = R.random(); b = R.choice(B); (ball(x, .78, z + .13, .2, b, (1, .9, .62)), x := x + .42) if k < .5 else (ball(x, .75, z + .1, .13, b, (1.0, 2.2, .75), R.uniform(-.2, .2)), x := x + .3) if k < .8 else (torus(x, .7, z + .17, .13, .05, mat('#A8652E', .7), (math.pi / 2 - .3, 0, 0)), x := x + .38)
shot('v_firin', 1024, 512, (0, -4, 1.0), (0, 1, .88), 3.9); fresh()
room('#6B3A24', '#5A3520', (1.25,)); box(-1.9, .5, 0, 1.9, .95, .72, mat('#7A4A26')); box(-2, .42, .72, 2, 1, .78, mat('#E9DFC8', .3)); can(-1.3, .72, .78, .2, .5, mat('#D9A35C', .2, .9)); ball(-1.3, .72, 1.34, .16, mat('#D9A35C', .2, .9), (1, 1, .8)); can(-1.3, .72, 1.45, .05, .12, mat('#D9A35C', .2, .9))   # kahvehane: samovar, tea glasses
for i in range(8): x = -.8 + i * .33; can(x, .66, .78, .085, .012, mat('#F6F2E8', .2)); cone(x, .66, .795, .048, .11, mat('#A8401A', .1)); can(x, .82, 1.25, .06, .15, mat(R.choice(COL), .4))
for i in range(4): torus(-1.5 + i * 1.0, 1.05, 1.7, .16, .03, mat('#E9C27A', .4, .5)); ball(-1.5 + i, 1.08, 1.7, .14, mat('#F6F2E8', .4), (1, .1, 1))
shot('v_kahve', 1024, 512, (0, -4, 1.05), (0, 1, .92), 3.9); fresh()
room('#CFE3EA', '#C9C2B4')   # berber: mirrors, chairs
for x in (-1.2, 0, 1.2):
    box(x - .42, 1.02, .75, x + .42, 1.08, 1.75, mat('#E9F2F6', .02, 1)); [box(x + s * .45 - .03, .98, .72, x + s * .45 + .03, 1.08, 1.78, mat('#C22F2B', .4)) for s in (-1, 1)]; box(x - .3, .35, .42, x + .3, .8, .54, mat('#8E1F1F', .35)); box(x - .3, .78, .5, x + .3, .9, 1.12, mat('#8E1F1F', .35)); can(x, .56, 0, .06, .42, mat('#C9D0D8', .15, 1)); can(x, .56, 0, .24, .04, mat('#C9D0D8', .15, 1)); [can(x - .3 + i * .15, .95, .72, .035, .2, mat(R.choice(['#3FA6C9', '#F2B632', '#6FCF8A']), .1)) for i in range(5)]
shot('v_berber', 1024, 512, (0, -4, .98), (0, 1, .9), 3.9, .6); fresh()
room('#E8E1D2', '#A9A294'); box(-1.9, .5, 0, 1.9, .8, .85, mat('#7A4A26', .35)); box(-2, .45, .85, 2, .9, .92, mat('#D9D2C4', .15))   # banka: counter with brass bars, vault door
for i in range(24): can(-1.8 + i * .158, .6, .92, .013, .75, mat('#E0B24A', .2, 1))
box(-1.95, .56, 1.66, 1.95, .64, 1.72, mat('#E0B24A', .2, 1)); torus(0, .98, 1.05, .5, .06, mat('#9AA3AB', .25, 1)); can(0, 1.0, .0, .01, .01, mat('#9AA3AB')); o = can(0, 1.02, 1.03, .48, .08, mat('#AEB6BE', .3, 1)); o.rotation_euler[0] = math.pi / 2; torus(0, .88, 1.05, .16, .025, mat('#E0B24A', .2, 1)); [ball(x, .72, .98, .06, mat('#FFC23A', .16, 1), (1.6, .8, .6)) for x in (-1.5, -1.3, -1.4, 1.3, 1.5)]
shot('v_banka', 1024, 512, (0, -4, 1.0), (0, 1, .92), 3.9, .5); fresh()
for i, (c, c2, r, s) in enumerate((('#C62B22', '#7FA843', .1, (1, 1, .9)), ('#F2A21E', '#F6C24A', .105, (1, 1, .95)), ('#5B2A7A', '#7A3A96', .06, (1, 1, 1.1)), ('#6BA832', '#8CC24A', .1, (1.05, 1, .95)))):   # crates of fruit from above
    box(-.7, -.7, -.12, .7, .7, -.1, mat('#6E4427')); n = 7 if r > .08 else 11
    for a in range(n):
        for b in range(n): ball(-.6 + a * 1.2 / (n - 1) + R.uniform(-.02, .02), -.6 + b * 1.2 / (n - 1) + (a % 2) * .05, R.uniform(-.03, .06), r, mat(c if R.random() < .85 else c2, .3), s)
    light(-1, -1, 2.2, 60, (1, .95, .85), 1); shot(f'f{i}', 256, 256, (0, 0, 4), (0, 0.0001, 0), 1.3, .5); fresh()
# leaves on black: a twig of the plane tree, vine, geranium with flowers, ivy
def leaf(p, size, a, tilt, c, lobes):
    pts = []; n = 26
    for i in range(n): t = i / n * 2 * math.pi; q = 1 + (.32 * math.cos(lobes * t) if lobes else 0); w = 1 if lobes else .55; pts.append((math.sin(t) * q * size * w, math.cos(t) * q * size, .02 * math.cos(2 * t)))
    me = bpy.data.meshes.new('leaf'); me.from_pydata(pts, [], [tuple(range(n))]); o = bpy.data.objects.new('leaf', me); o.location = p; o.rotation_euler = (tilt[0], tilt[1], a); bpy.context.collection.objects.link(o); me.materials.append(mat(c, .45))
def rod(a, b, r, c): a, b = Vector(a), Vector(b); bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=r, depth=(b - a).length, location=(a + b) / 2, rotation=(b - a).to_track_quat('Z', 'Y').to_euler()); done(bpy.context.object, mat(c, .8))
def twig(name, greens, lobes, size, count, flowers=()):
    ends = []
    for i in range(9): a = i * 2 * math.pi / 9 + R.uniform(-.2, .2); e = (math.cos(a) * R.uniform(.55, .8), math.sin(a) * R.uniform(.55, .8), 0); rod((0, 0, 0), e, .012, '#5B4331'); ends.append(e)
    for i in range(count): e = R.choice(ends); k = math.sqrt(R.random()); p = (e[0] * k + R.uniform(-.2, .2), e[1] * k + R.uniform(-.2, .2), R.uniform(0, .5)); d = math.hypot(p[0], p[1]); q = min(1, .86 / max(d, .01)); leaf((p[0] * q, p[1] * q, p[2]), size * R.uniform(.7, 1.15), R.random() * 6.3, (R.uniform(-.7, .7), R.uniform(-.7, .7)), R.choice(greens), lobes)
    for i in range(18 if flowers else 0): a, d = R.random() * 6.3, math.sqrt(R.random()) * .75; c = R.choice(flowers); [ball(d * math.cos(a) + .05 * math.cos(b), d * math.sin(a) + .05 * math.sin(b), .56, .045, mat(c, .5), (1, 1, .5)) for b in (0, 1.26, 2.5, 3.8, 5.0)]
    light(-1.4, -1.6, 3, 90, (1, .97, .9), 1.5); shot(name, 512, 512, (0, 0, 4), (0, .0001, 0), 2.04, .9, True); fresh()
twig('l0', ['#5C8A36', '#4F7A2E', '#6E9A42', '#83A84C'], 5, .13, 210); twig('l1', ['#4F8A3A', '#3F7530', '#6BA046'], 3, .14, 170); twig('l2', ['#3F7A3A', '#4F8C44'], 0, .1, 170, ('#D93A4A', '#F06A8A', '#F6EFE2')); twig('l3', ['#2F5F34', '#3C7340', '#28522E'], 3, .1, 260)
print('windows done')
