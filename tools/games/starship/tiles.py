"""
Gemideki Hain, step 1: the surfaces of the ship as one picture of 4 x 4 fields (docs/STARSHIP.md). Every field is a small model with real edges, seen
straight from the front, so that seams, screws and slots have their own light.
  python tools/games/starship/tiles.py <work folder> [names of fields to draw again]   ->  <work folder>/tiles.png
"""
import bpy, math, random, sys
from mathutils import Vector
OUT, ONLY = sys.argv[1], sys.argv[2:]
N, PX = 4, 512
NAMES = ['plate', 'light', 'grate', 'soft', 'wall', 'slots', 'ribs', 'skirt', 'white', 'dark', 'steel', 'hazard', 'crate', 'door', 'keys', 'roof']

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 96; sc.cycles.use_denoising = True
sc.view_settings.view_transform = 'Standard'
sc.render.resolution_x = sc.render.resolution_y = PX
wd = bpy.data.worlds.new('w'); sc.world = wd; wd.use_nodes = True; wd.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1); wd.node_tree.nodes['Background'].inputs[1].default_value = .72
sun = bpy.data.lights.new('s', 'SUN'); sun.energy = 1.35; sun.angle = .25; so = bpy.data.objects.new('s', sun); so.rotation_euler = (math.radians(-38), math.radians(-14), 0); sc.collection.objects.link(so)
cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = 1; co = bpy.data.objects.new('c', cam); co.location = (.5, .5, 5); sc.collection.objects.link(co); sc.camera = co

def mat(name, color, rough=.5, metal=0.0, wear=.0, grain=.08, brushed=False):
    """Paint with a little unevenness; `wear`: bare edges."""
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']; L = nt.links.new
    b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    geo = nt.nodes.new('ShaderNodeNewGeometry'); mp = nt.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (2, 90, 2) if brushed else (5, 5, 5); L(geo.outputs['Position'], mp.inputs[0])
    n = nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 3; n.inputs['Detail'].default_value = 8; L(mp.outputs[0], n.inputs['Vector'])
    r = nt.nodes.new('ShaderNodeMapRange'); r.inputs[1].default_value = .3; r.inputs[2].default_value = .7; r.inputs[3].default_value = 1 - grain; r.inputs[4].default_value = 1 + grain; L(n.outputs[0], r.inputs[0])
    mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1; mx.inputs[6].default_value = (*color, 1); L(r.outputs[0], mx.inputs[7])
    out = mx.outputs[2]
    if wear:
        bv = nt.nodes.new('ShaderNodeBevel'); bv.inputs[0].default_value = .012; bv.samples = 8
        d = nt.nodes.new('ShaderNodeVectorMath'); d.operation = 'DOT_PRODUCT'; L(bv.outputs[0], d.inputs[0]); L(geo.outputs['Normal'], d.inputs[1])
        e = nt.nodes.new('ShaderNodeMapRange'); e.inputs[1].default_value = .995; e.inputs[2].default_value = .9; e.inputs[3].default_value = 0; e.inputs[4].default_value = wear; L(d.outputs['Value'], e.inputs[0])
        w = nt.nodes.new('ShaderNodeMix'); w.data_type = 'RGBA'; L(e.outputs[0], w.inputs[0]); L(out, w.inputs[6]); w.inputs[7].default_value = (.75, .78, .82, 1); out = w.outputs[2]
    L(out, b.inputs['Base Color'])
    return m
M = dict(
    graphite=mat('graphite', (.115, .13, .165), .45, 0, .25), seam=mat('seam', (.018, .021, .03), .6), pale=mat('pale', (.5, .53, .58), .5, 0, .15), white=mat('white', (.74, .76, .78), .45, 0, .2, .04), shell=mat('shell', (.66, .69, .73), .5, 0, .25, .05),
    dark=mat('dark', (.055, .062, .08), .5, 0, .3), steel=mat('steel', (.42, .45, .5), .35, .0, .2, .16, True), yellow=mat('yellow', (.86, .5, .035), .5, 0, .2), hull=mat('hull', (.2, .225, .28), .5, 0, .3, .1), rubber=mat('rubber', (.04, .043, .05), .8), crate=mat('crate', (.72, .74, .76), .5, 0, .45, .08),
)
made = []
def slab(x0, y0, x1, y1, z0, z1, m, bevel=.008, seg=3):
    bpy.ops.mesh.primitive_cube_add(size=1, location=((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)); o = bpy.context.object; o.scale = (x1 - x0, y1 - y0, z1 - z0); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel: b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = seg; b.limit_method = 'NONE'; bpy.ops.object.shade_smooth()
    o.data.materials.append(M[m]); made.append(o); return o
def disc(x, y, r, z0, z1, m, n=24, bevel=.004):
    bpy.ops.mesh.primitive_cylinder_add(vertices=n, radius=r, depth=z1 - z0, location=(x, y, (z0 + z1) / 2)); o = bpy.context.object
    if bevel: b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = 2; b.limit_method = 'ANGLE'
    o.data.materials.append(M[m]); made.append(o); return o
def screw(x, y, z=.03): disc(x, y, .011, z - .01, z + .004, 'steel'); slab(x - .009, y - .0018, x + .009, y + .0018, z, z + .006, 'seam', 0)
def base(m='seam'): slab(-.2, -.2, 1.2, 1.2, -.2, 0, m, 0)
S = .006  # half a seam: the fields meet each other in the middle of one

def plate():
    base(); slab(S, S, 1 - S, 1 - S, -.02, .03, 'graphite', .01)
    for x in (.06, .94):
        for y in (.06, .94): screw(x, y)
    slab(.2, .478, .8, .484, .02, .0305, 'seam', 0); slab(.2, .516, .8, .522, .02, .0305, 'seam', 0)
def light():
    base()
    for i in range(2):
        for j in range(2): slab(i * .5 + S, j * .5 + S, i * .5 + .5 - S, j * .5 + .5 - S, -.02, .03, 'pale', .009)
    disc(.5, .5, .04, .01, .034, 'graphite')
def grate():
    base('dark')
    for i in range(12): slab(i / 12 + .012, .03, i / 12 + .071, .97, -.05, .02, 'graphite', .008)
    for y in (0, .5, 1): slab(-.1, y - .03, 1.1, y + .03, -.02, .032, 'graphite', .008)
def soft():
    base()
    for i in range(4):
        for j in range(4): slab(i / 4 + .008, j / 4 + .008, i / 4 + .242, j / 4 + .242, -.02, .03, 'white', .03, 5)
def wall():
    base(); slab(S, S, 1 - S, 1 - S, -.02, .03, 'white', .012); slab(.09, .3, .91, .9, .02, .036, 'seam', .004); slab(.1, .31, .9, .89, .02, .05, 'shell', .016)
    slab(.09, .1, .91, .22, .02, .04, 'graphite', .01)
    for x in (.05, .95):
        for y in (.05, .95): screw(x, y)
    for i in range(3): slab(.14 + i * .05, .79, .17 + i * .05, .83, .045, .053, 'seam', .002)
def slots():
    base(); slab(S, S, 1 - S, 1 - S, -.02, .03, 'white', .012); slab(.12, .34, .88, .86, .02, .034, 'dark', .008)
    for i in range(8): o = slab(.15, .375 + i * .06, .85, .405 + i * .06, .03, .05, 'shell', .006); o.rotation_euler.x = .5
    slab(.09, .1, .91, .22, .02, .04, 'graphite', .01)
    for x in (.05, .95): screw(x, .95)
def ribs():
    base(); slab(S, S, 1 - S, 1 - S, -.02, .03, 'shell', .012)
    for i in range(3): slab(.08 + i * .3, .28, .3 + i * .3, .93, .02, .055, 'white', .02)
    slab(.09, .1, .91, .22, .02, .04, 'graphite', .01)
def skirt():
    base('dark'); slab(-.1, 0, 1.1, 1, -.02, .02, 'dark', .0)
    for i in range(5): slab(-.1, .06 + i * .19, 1.1, .16 + i * .19, .01, .05, 'graphite', .012)
def white(): base('white')
def dark(): base('dark')
def steel(): base('steel')
def hazard():
    base('dark'); slab(-.1, -.1, 1.1, 1.1, -.1, .02, 'dark', 0)
    for i in range(-2, 9): o = slab(i / 4 - .06, -.8, i / 4 + .065, 1.8, .01, .026, 'yellow', .003); o.rotation_euler.z = math.radians(-45); o.location.x = .5 + (i - 3) * .25; o.location.y = .5
def crate():
    base('dark'); slab(.0, .0, 1, 1, -.02, .02, 'crate', .01); slab(.13, .13, .87, .87, .01, .024, 'seam', .003); slab(.14, .14, .86, .86, .0, .02, 'crate', .01)
    for a in ((0, 0, 1, .1), (0, .9, 1, 1), (0, 0, .1, 1), (.9, 0, 1, 1)): slab(*a, .01, .055, 'crate', .014)
    for x in (.05, .95):
        for y in (.05, .95): slab(x - .05, y - .05, x + .05, y + .05, .03, .07, 'steel', .012); screw(x, y, .072)
    slab(.36, .44, .64, .56, .01, .06, 'graphite', .02); slab(.4, .475, .6, .525, .05, .066, 'seam', .008)
def door():
    base(); slab(S, S, .5 - .003, 1 - S, -.02, .03, 'shell', .014); slab(.5 + .003, S, 1 - S, 1 - S, -.02, .03, 'shell', .014)
    for k in (0, 1):
        x0 = .06 if k == 0 else .54; slab(x0, .5, x0 + .4, .9, .02, .035, 'seam', .006); slab(x0 + .012, .512, x0 + .388, .888, .02, .05, 'pale', .02); slab(x0, .1, x0 + .4, .42, .02, .046, 'graphite', .016)
def keys():
    base('dark'); slab(.02, .02, .98, .98, -.02, .02, 'graphite', .02); random.seed(4)
    for i in range(9):
        for j in range(5): slab(.08 + i * .0955, .1 + j * .1, .155 + i * .0955, .18 + j * .1, .01, .045, random.choice(['shell', 'shell', 'pale', 'yellow' if j == 4 else 'shell']), .012)
    for i in range(4): disc(.17 + i * .22, .79, .07, .01, .03, 'seam'); disc(.17 + i * .22, .79, .055, .02, .07, 'steel', 32, .012); slab(.166 + i * .22, .79, .176 + i * .22, .84, .06, .074, 'seam', .002)
def roof():
    base(); slab(S, S, 1 - S, .62 - S, -.02, .03, 'hull', .012); slab(S, .62 + S, .55 - S, 1 - S, -.02, .03, 'hull', .012); slab(.55 + S, .62 + S, 1 - S, 1 - S, -.02, .045, 'hull', .012)
    for i in range(4): slab(.62 + i * .085, .7, .66 + i * .085, .92, .04, .05, 'seam', .004)
    slab(.12, .16, .5, .44, .02, .05, 'hull', .02); disc(.75, .3, .1, .02, .05, 'hull'); disc(.75, .3, .05, .04, .06, 'seam')

import numpy as np
sheet = np.zeros((N * PX, N * PX, 4), np.float32)
for i, name in enumerate(NAMES):
    sc.render.filepath = f'{OUT}/tile_{name}.png'
    if not ONLY or name in ONLY:
        for o in made: bpy.data.objects.remove(o)
        made.clear(); globals()[name](); bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(sc.render.filepath); px = np.empty(PX * PX * 4, np.float32); im.pixels.foreach_get(px); r, c = divmod(i, N)
    y = (N - 1 - r) * PX; sheet[y:y + PX, c * PX:(c + 1) * PX] = px.reshape(PX, PX, 4)
im = bpy.data.images.new('sheet', N * PX, N * PX); im.pixels.foreach_set(sheet.ravel()); im.filepath_raw = f'{OUT}/tiles.png'; im.file_format = 'PNG'; im.save()
print('done')
