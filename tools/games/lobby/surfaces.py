"""
Surfaces of the dragon's hall as one picture of 4 x 4 fields (docs/GAME-LOBBY.md): every field is a small model with real edges, seen from the front.
Uses the modelling helpers of `tools/games/giantball/tiles.py`.
  python tools/games/lobby/surfaces.py <work folder> [names of fields to draw again]   ->  <work folder>/tiles.png
"""
import pathlib
SRC = (pathlib.Path(__file__).parent.parent / 'giantball/tiles.py').read_text()
i = SRC.index('import bpy'); exec(SRC[i:SRC.index('def bricks(')])
NAMES = ['basalt', 'slab', 'tile', 'rune', 'gold', 'scales', 'rock', 'flute', 'door', 'banner', 'wood', 'iron', 'coins', 'chest', 'carve', 'plain']
M.update(b0=mat('b0', (.115, .10, .13), .7, .2, dirt=.25), b1=mat('b1', (.145, .125, .165), .7, .2, dirt=.25), b2=mat('b2', (.09, .08, .105), .7, .2, dirt=.25), gap=mat('gap', (.018, .015, .02)), slab=mat('slab', (.12, .10, .14), .35, .22, 4, .3), slab2=mat('slab2', (.085, .075, .10), .35, .22, 4, .3),
         rock=mat('rock', (.13, .11, .14), .9, .3, 5, .3), au=mat('au', (.80, .50, .14), .3, .13, 7, .1), au2=mat('au2', (.55, .31, .07), .4, .15), wood=mat('wood', (.20, .10, .055), .6, .3), iron=mat('iron', (.13, .13, .15), .4, .2, dirt=.2), silk=mat('silk', (.30, .055, .10), .9, .08), silk2=mat('silk2', (.17, .03, .07), .9, .08), shell=mat('shell', (.74, .73, .72), .7, .05))
def poly(pts, z0, z1, m, bevel=.006):
    n = len(pts); me = bpy.data.meshes.new('p'); me.from_pydata([(x, y, z) for z in (z0, z1) for x, y in pts], [], [tuple(range(n))[::-1], tuple(range(n, 2 * n))] + [(k, (k + 1) % n, (k + 1) % n + n, k + n) for k in range(n)]); me.update(); o = bpy.data.objects.new('p', me); sc.collection.objects.link(o); bpy.context.view_layer.objects.active = o
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT')
    if bevel: b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = 2; b.limit_method = 'ANGLE'
    o.data.materials.append(M[m]); made.append(o)
FLAME = [(.5, .92), (.60, .74), (.72, .62), (.70, .76), (.80, .60), (.82, .42), (.74, .25), (.60, .13), (.5, .10), (.40, .13), (.26, .25), (.18, .42), (.22, .58), (.32, .72), (.31, .56), (.42, .68)]
at_ = lambda pts, x, y, s: [(x + (a - .5) * s, y + (b - .5) * s) for a, b in pts]
def bumps(m, z, s, k=.05, scale=3.0):
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=160, y_subdivisions=160, size=1.2, location=(.5, .5, z)); o = bpy.context.object; t = bpy.data.textures.new('t', 'VORONOI'); t.noise_scale = 1 / scale; d = o.modifiers.new('d', 'DISPLACE'); d.texture = t; d.strength = k; t.distance_metric = 'DISTANCE'; bpy.ops.object.shade_smooth(); o.data.materials.append(M[m]); made.append(o)
def basalt():
    slab(-.1, -.1, 1.1, 1.1, -.1, -.03, 'gap', 0); q = random.Random(2)
    for j, h in enumerate((0, .27, .5, .77)):
        t = (.27, .5, .77, 1)[j]; w = [0, .42, 1] if j % 2 else [-.2, .2, .68, 1.2]
        for a, b in zip(w, w[1:]): slab(a + .008, h + .008, b - .008, t - .008, -.1, q.uniform(0, .02), q.choice(['b0', 'b1', 'b2']), .016, 3)
def slab_(m, inlay):
    slab(-.1, -.1, 1.1, 1.1, -.1, -.02, 'gap', 0); slab(.006, .006, .994, .994, -.1, 0, m, .01)
    if inlay:
        for a, b, c, d in ((.07, .07, .93, .085), (.07, .915, .93, .93), (.07, .085, .085, .915), (.915, .085, .93, .915)): slab(a, b, c, d, -.01, .006, 'au', .003)
        for x in (.0775, .9225):
            for y in (.0775, .9225): poly([(x - .05, y), (x, y - .05), (x + .05, y), (x, y + .05)], -.01, .014, 'au')
def rune():
    slab(-.1, -.1, 1.1, 1.1, -.1, -.01, 'b2', 0)
    for y in (.03, .97): slab(-.1, y - .035, 1.1, y + .035, -.05, .03, 'au', .012)
    for i in range(4): x = .125 + i * .25; poly(at_(FLAME, x, .5, .30 if i % 2 else .24), -.02, .02, 'au' if i % 2 else 'au2', .008); poly([(x + .1, .5), (x + .125, .42), (x + .15, .5), (x + .125, .58)], -.02, .015, 'au2')
    for y in (.16, .84): slab(-.1, y - .01, 1.1, y + .01, -.02, .008, 'au2', .003)
def gold(): bumps('au', 0, 1, .02, 9)
def scales():
    slab(-.1, -.1, 1.1, 1.1, -.1, -.05, 'gap', 0)
    for j in range(8, -2, -1):
        for i in range(-1, 6):
            x = (i + (.5 if j % 2 else 0)) / 5 + .1; y = j / 8; k = [(x - .1, y + .16), (x - .098, y + .05), (x - .06, y - .02), (x, y - .06), (x + .06, y - .02), (x + .098, y + .05), (x + .1, y + .16)]
            poly(k, -.05, .0 + (8 - j) * .004, 'b1' if (i + j) % 3 else 'b0', .014); poly([(x - .008, y + .12), (x, y - .02), (x + .008, y + .12)], 0, .012 + (8 - j) * .004, 'au2', .002)
def rock(): bumps('rock', 0, 1, .14, 2.4)
def flute():
    slab(-.1, -.1, 1.1, 1.1, -.1, -.03, 'b2', 0)
    for i in range(-1, 9): bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=.056, depth=1.3, location=((i + .5) / 8, .5, -.012), rotation=(math.pi / 2, 0, 0)); o = bpy.context.object; bpy.ops.object.shade_smooth(); o.data.materials.append(M['b1']); made.append(o)
def door():
    slab(-.1, -.1, 1.1, 1.1, -.1, -.03, 'gap', 0)
    for i in range(6): slab(i / 6 + .004, -.1, (i + 1) / 6 - .004, 1.1, -.05, 0, 'wood', .008)
    for y in (.12, .5, .88):
        slab(-.1, y - .045, 1.1, y + .045, -.02, .025, 'iron', .008)
        for i in range(6): disc((i + .5) / 6, y, .02, 0, .042, 'au', 16, .008)
    slab(.94, -.1, 1.1, 1.1, -.02, .03, 'iron', .008)
def banner():
    slab(-.1, -.1, 1.1, 1.1, -.1, 0, 'silk', 0)
    for x in (.06, .94): slab(x - .022, -.1, x + .022, 1.1, -.01, .008, 'au', .004)
    disc(.5, .52, .34, -.01, .008, 'au', 48, .004); disc(.5, .52, .305, -.01, .012, 'silk2', 48, .003); poly(at_(FLAME, .5, .53, .52), 0, .022, 'au', .006); poly(at_(FLAME, .5, .46, .26), 0, .03, 'silk', .004)
def wood():
    slab(-.1, -.1, 1.1, 1.1, -.1, -.03, 'gap', 0)
    for i in range(5): slab(-.1, i / 5 + .004, 1.1, (i + 1) / 5 - .004, -.05, 0, 'wood', .008)
def iron():
    slab(-.1, -.1, 1.1, 1.1, -.1, 0, 'iron', 0)
    for x in (.06, .94):
        for y in (.06, .35, .65, .94): disc(x, y, .022, 0, .02, 'iron', 16, .008)
def coins():
    slab(-.1, -.1, 1.1, 1.1, -.1, 0, 'au2', 0); q = random.Random(4)
    for i in range(330): bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=.055, depth=.012, location=(q.uniform(-.05, 1.05), q.uniform(-.05, 1.05), .02 + i * .0004), rotation=(q.uniform(-.5, .5), q.uniform(-.5, .5), 0)); o = bpy.context.object; b = o.modifiers.new('b', 'BEVEL'); b.width = .003; b.segments = 1; o.data.materials.append(M['au'] if i % 4 else M['au2']); made.append(o)
def chest():
    wood()
    for x in (.05, .5, .95): slab(x - .045, -.1, x + .045, 1.1, -.02, .025, 'au2', .008)
    for y in (.05, .95): slab(-.1, y - .045, 1.1, y + .045, -.02, .03, 'au2', .008)
    slab(.42, .36, .58, .6, 0, .06, 'au', .012); disc(.5, .5, .022, .05, .066, 'gap', 16, 0); slab(.492, .42, .508, .5, .05, .066, 'gap', 0)
def carve():
    slab(-.1, -.1, 1.1, 1.1, -.1, -.02, 'b2', 0)
    for a, b, c, d in ((-.1, -.1, 1.1, .07), (-.1, .93, 1.1, 1.1), (-.1, .07, .07, .93), (.93, .07, 1.1, .93)): slab(a, b, c, d, -.05, .03, 'b1', .014, 3)
    for a, b, c, d in ((.09, .09, .91, .11), (.09, .89, .91, .91), (.09, .11, .11, .89), (.89, .11, .91, .89)): slab(a, b, c, d, -.03, .01, 'au', .004)
    disc(.5, .5, .3, -.05, .01, 'b0', 48, .012); poly(at_(FLAME, .5, .5, .5), 0, .05, 'b1', .014); poly(at_(FLAME, .5, .45, .24), .03, .06, 'au', .008)
tile = lambda: slab_('slab2', False)
one = slab
exec(SRC[SRC.index('def plain('):].replace('globals()[name]()', "(slab_('slab', True) if name == 'slab' else globals()[name]())"))
