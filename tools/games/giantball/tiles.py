"""
Dev Top, step 1: the surfaces of the street as one picture of 4 x 4 fields (docs/GIANTBALL.md). A field is a small model with real edges, seen straight
from the front: window bays are 3.2 m wide and high, the other fields 3 m.
  python tools/games/giantball/tiles.py <work folder> [names of fields to draw again]   ->  <work folder>/tiles.png
"""
import bpy, math, random, sys
import numpy as np
OUT, ONLY = sys.argv[1], sys.argv[2:]
N, PX = 4, 512
NAMES = ['brick', 'stone', 'panel', 'glass', 'shop', 'shutter', 'door', 'wall', 'asphalt', 'pave', 'truss', 'metal', 'paint', 'hazard', 'awning', 'plain']
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 72; sc.cycles.use_denoising = True; sc.view_settings.view_transform = 'Standard'; sc.render.resolution_x = sc.render.resolution_y = PX
wd = bpy.data.worlds.new('w'); sc.world = wd; wd.use_nodes = True; wd.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1); wd.node_tree.nodes['Background'].inputs[1].default_value = .75
sun = bpy.data.lights.new('s', 'SUN'); sun.energy = 1.3; sun.angle = .3; so = bpy.data.objects.new('s', sun); so.rotation_euler = (math.radians(-38), math.radians(-16), 0); sc.collection.objects.link(so)
cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = 1; co = bpy.data.objects.new('c', cam); co.location = (.5, .5, 5); sc.collection.objects.link(co); sc.camera = co

def mat(name, color, rough=.8, grain=.12, scale=6, dirt=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']; L = nt.links.new; b.inputs['Roughness'].default_value = rough; b.inputs['Specular IOR Level'].default_value = .2
    geo = nt.nodes.new('ShaderNodeNewGeometry'); out = None
    for s, g in ((scale, grain), (scale * 9, grain * .8)) + (((2.2, dirt),) if dirt else ()):
        n = nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = s; n.inputs['Detail'].default_value = 9; L(geo.outputs['Position'], n.inputs['Vector'])
        r = nt.nodes.new('ShaderNodeMapRange'); r.inputs[1].default_value = .32; r.inputs[2].default_value = .68; r.inputs[3].default_value = 1 - g; r.inputs[4].default_value = 1 + g; L(n.outputs[0], r.inputs[0])
        x = nt.nodes.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = 1; L(r.outputs[0], x.inputs[7])
        if out is None: x.inputs[6].default_value = (*color, 1)
        else: L(out, x.inputs[6])
        out = x.outputs[2]
    L(out, b.inputs['Base Color']); return m
M = dict(mortar=mat('mortar', (.38, .36, .34), grain=.2), b0=mat('b0', (.40, .15, .10), dirt=.15), b1=mat('b1', (.47, .20, .13), dirt=.15), b2=mat('b2', (.33, .12, .09), dirt=.15), b3=mat('b3', (.52, .25, .16)),
         stone=mat('stone', (.66, .60, .50), grain=.07, dirt=.14), stone2=mat('stone2', (.56, .50, .42), grain=.08, dirt=.12), panel=mat('panel', (.50, .53, .57), grain=.05, dirt=.14), panel2=mat('panel2', (.36, .39, .44), grain=.05), frame=mat('frame', (.10, .11, .13), .5, .05), white=mat('white', (.78, .78, .76), .6, .05),
         pane=mat('pane', (.035, .05, .075), .15, .05), gold=mat('gold', (.52, .36, .16), .5, .1), seam=mat('seam', (.03, .03, .035)), metal=mat('metal', (.34, .37, .42), .4, .08, dirt=.12), dark=mat('dark', (.085, .095, .115), .6, .15), wood=mat('wood', (.26, .13, .07), .6, .25),
         tar=mat('tar', (.105, .11, .125), .9, .22, 9, .22), stone3=mat('stone3', (.40, .40, .41), .9, .12, 5, .12), chalk=mat('chalk', (.82, .83, .84), .8, .06, 7, .12), yellow=mat('yellow', (.86, .56, .05), .6, .1), cloth=mat('cloth', (.80, .80, .78), .9, .05), shell=mat('shell', (.72, .74, .77), .7, .04))
made = []
def slab(x0, y0, x1, y1, z0, z1, m, bevel=.006, seg=2, turn=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), rotation=(0, 0, turn)); o = bpy.context.object; o.scale = (x1 - x0, y1 - y0, z1 - z0); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel: b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = seg; b.limit_method = 'NONE'; bpy.ops.object.shade_smooth()
    o.data.materials.append(M[m]); made.append(o); return o
def disc(x, y, r, z0, z1, m, n=28, bevel=.004):
    bpy.ops.mesh.primitive_cylinder_add(vertices=n, radius=r, depth=z1 - z0, location=(x, y, (z0 + z1) / 2)); o = bpy.context.object
    if bevel: b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = 2; b.limit_method = 'ANGLE'
    o.data.materials.append(M[m]); made.append(o); return o
R = random.Random(3)

def bricks(x0, y0, x1, y1, rows=26, per=9):
    """Only where there is no window: rows of bricks that meet at the left and right edge of the field."""
    h = 1 / rows; w = 1 / per
    for j in range(rows):
        for i in range(-1, per + 1):
            a, b = (i + (.5 if j % 2 else 0)) * w, (i + 1 + (.5 if j % 2 else 0)) * w; c, d = j * h, (j + 1) * h
            if d <= y0 or c >= y1 or b <= x0 or a >= x1: continue
            random.seed(((i % per) * 31 + j * 7) if 0 <= a and b <= 1 else j * 7 + 3)
            a, b, c, d = max(a, x0 - .1 if x0 <= 0 else x0), min(b, x1 + .1 if x1 >= 1 else x1), max(c, y0), min(d, y1)
            if b - a < .015 or d - c < .012: continue
            slab(a + .004, c + .003, b - .004, d - .003, -.03, .012 + random.random() * .004, random.choice(['b0', 'b1', 'b1', 'b2', 'b0', 'b3']), .003, 1)
def window(x0, y0, x1, y1, bars=(1, 2), frame='frame', deep=.05, w=.022):
    slab(x0, y0, x1, y1, -.12, -deep, 'pane', 0)
    for a, b, c, d in ((x0, y0, x0 + w, y1), (x1 - w, y0, x1, y1), (x0, y0, x1, y0 + w), (x0, y1 - w, x1, y1)): slab(a, b, c, d, -deep - .01, -deep + .03, frame, .004)
    for i in range(1, bars[0] + 1): x = x0 + (x1 - x0) * i / (bars[0] + 1); slab(x - w * .4, y0, x + w * .4, y1, -deep - .01, -deep + .022, frame, .003)
    for i in range(1, bars[1]): y = y0 + (y1 - y0) * i / bars[1]; slab(x0, y - w * .4, x1, y + w * .4, -deep - .01, -deep + .02, frame, .003)
def hole(m, x0, y0, x1, y1, z=0):
    """A wall of the field with an opening."""
    for a, b, c, d in ((-.1, -.1, x0, 1.1), (x1, -.1, 1.1, 1.1), (x0, -.1, x1, y0), (x0, y1, x1, 1.1)): slab(a, b, c, d, -.15, z, m, 0)
def brick():
    hole('mortar', .24, .2, .76, .84); bricks(0, 0, .24, 1); bricks(.76, 0, 1, 1); bricks(.24, 0, .76, .2); bricks(.24, .84, .76, 1)
    window(.24, .2, .76, .84, (1, 2), 'white'); slab(.2, .16, .8, .2, -.02, .06, 'stone', .008)
    for i in range(9): slab(.2 + i * .0667, .84, .2 + i * .0667 + .062, .925, -.02, .03, 'stone' if i == 4 else 'b3', .005)
def stone():
    hole('stone', .22, .13, .78, .86); window(.22, .13, .78, .86, (1, 3), 'frame', .07)
    for a, b in ((.14, .22), (.78, .86)): slab(a, .1, b, .9, -.02, .035, 'stone', .01)
    slab(.12, .9, .88, .955, -.02, .06, 'stone', .012); slab(.16, .955, .84, .975, -.02, .035, 'stone2', .006); slab(.1, .06, .9, .11, -.02, .075, 'stone', .012)
    for y in (0, 1): slab(-.1, y - .012, 1.1, y + .012, -.02, .02, 'stone2', .006)
    for x in (0, 1):
        for i in range(8): slab(x - .07, i / 8 + .006, x + .07, (i + 1) / 8 - .006, -.02, .016, 'stone' if i % 2 else 'stone2', .006)
def panel():
    hole('panel', .05, .26, .95, .8); window(.05, .26, .95, .8, (2, 1), 'frame', .045, .018); slab(-.1, .2, 1.1, .255, -.02, .05, 'panel2', .008); slab(-.1, .8, 1.1, .83, -.02, .03, 'panel2', .006)
    for x in (.0, 1): slab(x - .004, -.1, x + .004, 1.1, -.02, .002, 'seam', 0)
    slab(-.1, -.004, 1.1, .004, -.02, .002, 'seam', 0); slab(-.1, .996, 1.1, 1.004, -.02, .002, 'seam', 0)
def glass():
    slab(-.1, -.1, 1.1, 1.1, -.1, -.03, 'pane', 0)
    for x in (0, .5, 1): slab(x - .012, -.1, x + .012, 1.1, -.05, .03, 'metal', .004)
    slab(-.1, 0, 1.1, .17, -.05, -.005, 'dark', .003)
    for y in (0, .17, 1): slab(-.1, y - .01, 1.1, y + .01, -.05, .022, 'metal', .004)
def shop():
    slab(-.1, -.1, 1.1, 1.1, -.1, -.05, 'pane', 0); slab(-.1, -.1, 1.1, .14, -.06, .02, 'wood', .006); slab(-.1, .86, 1.1, 1.1, -.06, .035, 'dark', .008); slab(-.1, .835, 1.1, .86, -.06, .05, 'gold', .005)
    for x in (0, .5, 1): slab(x - .016, 0, x + .016, .86, -.06, .035, 'wood', .006)
    for x in (0, .5): slab(x + .06, .03, x + .44, .11, 0, .032, 'wood', .012)
def shutter():
    slab(-.1, -.1, 1.1, 1.1, -.1, -.02, 'seam', 0)
    for i in range(20): slab(-.1, i / 20 + .004, 1.1, (i + 1) / 20 - .004, -.03, .012, 'metal', .012)
    slab(-.1, 0, 1.1, .05, -.02, .03, 'dark', .008); slab(.44, .05, .56, .075, .0, .045, 'yellow', .006)
def door():
    hole('stone2', .16, 0, .84, .84); slab(.16, 0, .84, .84, -.15, -.06, 'dark', 0)
    for k in (0, 1): x = .2 + k * .305; slab(x, .02, x + .295, .8, -.08, -.03, 'wood', .008); slab(x + .05, .38, x + .245, .74, -.06, -.02, 'pane', .006); slab(x + .05, .08, x + .245, .32, -.05, -.018, 'wood', .012); disc(x + (.27 if k == 0 else .025), .36, .012, -.03, .01, 'gold')
    slab(.1, .84, .9, .9, -.02, .07, 'stone', .012)
    for a in (.08, .84): slab(a, 0, a + .08, .84, -.02, .04, 'stone', .01)
def wall():
    slab(-.1, -.1, 1.1, 1.1, -.1, 0, 'seam', 0)
    for j in range(4):
        for i in range(-1, 3): o = .25 if j % 2 else 0; slab(i * .5 + o + .005, j / 4 + .005, i * .5 + .5 + o - .005, j / 4 + .245, -.03, .016, 'stone' if (i + j) % 3 else 'stone2', .008)
def asphalt():
    slab(-.1, -.1, 1.1, 1.1, -.1, 0, 'tar', 0)
    for i in range(420): x, y, r = R.random(), R.random(), R.uniform(.0016, .0045); disc(x, y, r, -.01, .0015, R.choice(['tar', 'stone3', 'dark']), 6, 0)
def pave():
    slab(-.1, -.1, 1.1, 1.1, -.1, 0, 'seam', 0)
    for j in range(5):
        for i in range(-1, 4): o = .165 * (j % 2); slab(i / 3 + o + .004, j / 5 + .004, (i + 1) / 3 + o - .004, (j + 1) / 5 - .004, -.03, .012, 'stone3', .006)
def truss():
    base = slab(-.1, -.1, 1.1, 1.1, -.2, -.16, 'seam', 0)
    for y in (.0, .88): slab(-.1, y, 1.1, y + .12, -.02, .05, 'metal', .01)
    for x in (-.05, .45, .95): slab(x, -.1, x + .1, 1.1, -.05, .03, 'metal', .008)
    for k in (0, 1): cx = .25 + k * .5; slab(cx - .4, .47, cx + .4, .53, -.06, .015, 'metal', .008, 2, math.radians(52 if k == 0 else -52))
    for x in (0, .5, 1):
        for y in (.06, .94): disc(x, y, .024, 0, .065, 'dark')
def metal():
    slab(-.1, -.1, 1.1, 1.1, -.1, 0, 'seam', 0)
    for i in range(2):
        for j in range(2):
            slab(i * .5 + .006, j * .5 + .006, i * .5 + .494, j * .5 + .494, -.03, .02, 'metal', .012)
            for a in (.05, .45):
                for b in (.05, .45): disc(i * .5 + a, j * .5 + b, .009, .01, .026, 'dark', 10)
def paint():
    slab(-.1, -.1, 1.1, 1.1, -.1, 0, 'chalk', 0)
    for i in range(170): x, y, r = R.random(), R.random(), R.uniform(.002, .012); disc(x, y, r, -.01, .0015, 'tar', 7, 0)
def hazard():
    slab(-.1, -.1, 1.1, 1.1, -.1, 0, 'dark', 0)
    for i in range(-3, 5): slab(i * .5 - .125, -.8, i * .5 + .125, 1.8, -.05, .004, 'yellow', 0, 1, math.radians(-45))
def awning():
    slab(-.1, -.1, 1.1, 1.1, -.1, 0, 'cloth', 0)
    for i in range(4): slab(i / 4, -.1, i / 4 + .125, 1.1, -.05, .002, 'b1', 0)
def plain(): slab(-.1, -.1, 1.1, 1.1, -.1, 0, 'shell', 0)

sheet = np.zeros((N * PX, N * PX, 4), np.float32)
for i, name in enumerate(NAMES):
    sc.render.filepath = f'{OUT}/tile_{name}.png'
    if not ONLY or name in ONLY:
        for o in made: bpy.data.objects.remove(o)
        made.clear(); globals()[name](); bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(sc.render.filepath); px = np.empty(PX * PX * 4, np.float32); im.pixels.foreach_get(px); r, c = divmod(i, N)
    y = (N - 1 - r) * PX; sheet[y:y + PX, c * PX:(c + 1) * PX] = px.reshape(PX, PX, 4)
im = bpy.data.images.new('sheet', N * PX, N * PX); im.pixels.foreach_set(sheet.ravel()); im.filepath_raw = f'{OUT}/tiles.png'; im.file_format = 'PNG'; im.save(); print('done')
