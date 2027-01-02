"""
What stands around the air hockey table in three of its four places (docs/HOCKEY.md): a frozen lake at night, a deck in orbit, the bottom of the sea. Like the arcade (`hall.py`) each is
one picture of everything that is seen from above the table, its light worked out once (Cycles); the phone draws one rectangle for it (`view/hall.ts`).

    python3 tools/games/hockey/places.py <work folder> <lake|orbit|deep> [samples]        needs `bpy` (5), `numpy`, `pillow`   ->   assets/games/hockey<name>/around.jpg

Shapes come from Kafa Topu's snow pitch and Efsane Geçitler (`tools/games/headball/pitches.py`, `tools/games/dragon/worlds/kit.py`), surfaces from Poly Haven (CC0).
x to the right, y up, z to the player; the table stands in the middle, 1.17 wide and 1.97 long.
"""
import math
import random
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'headball'))
from pitches import (Mesh, NAME, SURFACES, WORK, bulb, cabin, fbm, garland, glow, ground, ico, lathe, light, outward, pine, plain, quad, rock, rot, snowman, sur, tube, box)  # noqa: E402
import bpy  # noqa: E402
import kit  # noqa: E402  (pitches puts its folder on the path)
from PIL import Image  # noqa: E402

ROOT = Path(__file__).resolve().parents[3]
SAMPLES = int(sys.argv[2]) if len(sys.argv) > 2 else 24
# What the picture covers, seen from EYE: the same numbers stand in hall.ts and hall.py.
EYE = (0.0, 2.3, 1.5)
LONG, LOW, HIGH = 84, -84, 30
W, H = (1536, 1040) if SAMPLES >= 64 else (1024, 692)
R = random.Random(5)


def shader(name, build):
    """A surface of its own nodes: build(N, L, geometry) gives what goes into the output."""
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); out = nt.nodes.new('ShaderNodeOutputMaterial'); geo = nt.nodes.new('ShaderNodeNewGeometry')
    nt.links.new(build(nt.nodes, nt.links, geo), out.inputs[0]); return m


def node(N, kind, **inputs):
    n = N.new(kind)
    for k, v in inputs.items(): n.inputs[k.replace('_', ' ')].default_value = v
    return n


def ramp(N, L, source, stops):
    r = N.new('ShaderNodeValToRGB'); e = r.color_ramp.elements
    while len(e) < len(stops): e.new(.5)
    for q, (p, c) in zip(e, stops): q.position = p; q.color = (*c, 1)
    L.new(source, r.inputs[0]); return r.outputs[0]


def put(mesh, own=None):
    v, f, k, s, g = mesh.arrays(); me = bpy.data.meshes.new('m'); me.from_pydata(kit.b3(v).tolist(), [], np.asarray(f).tolist())
    names = sorted(set(k)); [me.materials.append((own or {}).get(n) or kit.SHADE[n]) for n in names]
    me.polygons.foreach_set('material_index', np.array([names.index(q) for q in k], np.int32)); me.polygons.foreach_set('use_smooth', np.asarray(g, bool)); me.update()
    o = bpy.data.objects.new('m', me); bpy.context.scene.collection.objects.link(o); return o


def sky(build):
    w = bpy.data.worlds.new('w'); bpy.context.scene.world = w; w.use_nodes = True; nt = w.node_tree; nt.nodes.clear(); out = nt.nodes.new('ShaderNodeOutputWorld'); at = nt.nodes.new('ShaderNodeTexCoord')
    nt.links.new(build(nt.nodes, nt.links, at.outputs['Generated']), out.inputs[0])


def stars(N, L, at, scale, size, power):
    """Points of light: the middle of some cells."""
    v = N.new('ShaderNodeTexVoronoi'); v.inputs['Scale'].default_value = scale; L.new(at, v.inputs['Vector'])
    near = node(N, 'ShaderNodeMapRange', From_Min=size, From_Max=0.0, To_Min=0.0, To_Max=1.0); L.new(v.outputs['Distance'], near.inputs['Value'])
    some = N.new('ShaderNodeSeparateColor'); L.new(v.outputs['Color'], some.inputs[0]); p = N.new('ShaderNodeMath'); p.operation = 'POWER'; L.new(some.outputs[0], p.inputs[0]); p.inputs[1].default_value = 9
    k = N.new('ShaderNodeMath'); k.operation = 'MULTIPLY'; L.new(near.outputs[0], k.inputs[0]); L.new(p.outputs[0], k.inputs[1]); q = N.new('ShaderNodeMath'); q.operation = 'MULTIPLY'; L.new(k.outputs[0], q.inputs[0]); q.inputs[1].default_value = power; return q.outputs[0]


def add(N, L, a, b): n = N.new('ShaderNodeAddShader'); L.new(a, n.inputs[0]); L.new(b, n.inputs[1]); return n.outputs[0]


def table():
    """Only its shadow and its colour on the ground; the game draws the table."""
    t = Mesh(); box(t, (0, .66, 0), (1.18, .28, 1.98), 'black'); [box(t, (x, .28, z), (.17, .56, .17), 'black') for x in (-.46, .46) for z in (-.82, .82)]; o = put(t); o.visible_camera = False


# ------------------------------------------------------------------ the frozen lake
def lake():
    sur('snow', 'snow_02', 2.4, (.80, .84, .92), bump=.5); sur('log', 'rough_wood', 1.2, (.30, .155, .07)); sur('woodx', 'rough_wood', 1.1, (.20, .09, .04)); sur('plank', 'brown_planks_03', 1.8, (.34, .19, .10)); sur('bark', 'bark_brown_02', 1.2, (.16, .11, .08)); sur('stone', 'rock_wall_08', 1.5, (.30, .31, .34)); sur('rock', 'rock_wall_08', 9, (.16, .19, .27))
    for n, c in dict(pine=(.022, .085, .062), ice=(.55, .74, .92), red=(.62, .04, .05), sun=(.82, .46, .05), sea=(.04, .36, .42), white=(.82, .84, .88), black=(.02, .02, .025), iron=(.05, .055, .07), carrot=(.85, .25, .03), peak=(.50, .60, .80)).items(): plain(n, c)
    glow('lit', (1.0, .66, .28), 3.2); glow('door', (1.0, .60, .26), 2.2); glow('bulb', (1.0, .74, .38), 8.0); glow('b_red', (1.0, .12, .08), 4.5); glow('b_green', (.16, 1.0, .35), 3.2); glow('b_blue', (.20, .5, 1.0), 4.5); glow('fire', (1.0, .46, .10), 9.0)

    def scene():
        def ice(N, L, geo):
            b = node(N, 'ShaderNodeBsdfPrincipled', Roughness=.13, IOR=1.31); pos = geo.outputs['Position']
            # deep blue with milky places; cracks are the borders of large cells, two sizes, bent by noise
            n = node(N, 'ShaderNodeTexNoise', Scale=.9, Detail=8); L.new(pos, n.inputs['Vector']); base = ramp(N, L, n.outputs[0], [(.30, (.010, .050, .10)), (.55, (.035, .13, .22)), (.75, (.16, .32, .44))])
            bend = N.new('ShaderNodeMixRGB'); bend.blend_type = 'ADD'; bend.inputs[0].default_value = .5; L.new(pos, bend.inputs[1]); n2 = node(N, 'ShaderNodeTexNoise', Scale=1.6, Detail=6); L.new(pos, n2.inputs['Vector']); L.new(n2.outputs['Color'], bend.inputs[2])
            white = None
            for scale, wide, much in ((.55, .012, .75), (1.7, .008, .32)):
                v = N.new('ShaderNodeTexVoronoi'); v.feature = 'DISTANCE_TO_EDGE'; v.inputs['Scale'].default_value = scale; L.new(bend.outputs[0], v.inputs['Vector']); line = ramp(N, L, v.outputs['Distance'], [(0, (much,) * 3), (wide, (much * .35,) * 3), (wide * 4, (0, 0, 0))])
                if white is None: white = line
                else: a = N.new('ShaderNodeMixRGB'); a.blend_type = 'ADD'; a.inputs[0].default_value = 1; L.new(white, a.inputs[1]); L.new(line, a.inputs[2]); white = a.outputs[0]
            # blown snow lies in thin sheets
            n3 = node(N, 'ShaderNodeTexNoise', Scale=.45, Detail=10, Roughness=.62); L.new(pos, n3.inputs['Vector']); dust = ramp(N, L, n3.outputs[0], [(.52, (0, 0, 0)), (.68, (.75, .75, .75))])
            c1 = N.new('ShaderNodeMixRGB'); L.new(white, c1.inputs[0]); L.new(base, c1.inputs[1]); c1.inputs[2].default_value = (.72, .86, .95, 1); c2 = N.new('ShaderNodeMixRGB'); L.new(dust, c2.inputs[0]); L.new(c1.outputs[0], c2.inputs[1]); c2.inputs[2].default_value = (.70, .78, .90, 1); L.new(c2.outputs[0], b.inputs['Base Color'])
            rr = N.new('ShaderNodeMath'); rr.operation = 'MULTIPLY_ADD'; L.new(dust, rr.inputs[0]); rr.inputs[1].default_value = .7; rr.inputs[2].default_value = .12; L.new(rr.outputs[0], b.inputs['Roughness']); return b.outputs[0]
        own = {'lake': shader('lake', ice)}; f = Mesh(); quad(f, (-7.4, 0, 8), (7.4, 0, 8), (7.4, 0, -7.2), (-7.4, 0, -7.2), 'lake'); put(f, own); m = Mesh(); q = random.Random(4)
        edge = lambda a: 5.3 + .7 * math.sin(a * 3 + .6) + .35 * math.sin(a * 7)
        # the shore: a ring of snow that rises to the trees
        n, rows = 90, 9; v = []
        for j in range(rows):
            for i in range(n): a = i / n * math.tau; r = edge(a) + j * 1.9 + (.0 if j else -.25); v.append((math.cos(a) * r, -.04 + (.0 if j == 0 else .16 + .22 * (j - 1) ** 1.15 + .12 * math.sin(a * 9 + j)), math.sin(a) * r))
        m.add(v, [t for j in range(rows - 1) for i in range(n) for t in ((j * n + i, (j + 1) * n + i, j * n + (i + 1) % n), (j * n + (i + 1) % n, (j + 1) * n + i, (j + 1) * n + (i + 1) % n))], 'snow', 1, True)
        rise = lambda r, a: max(0, -.04 + .16 + .22 * max(0, (r - edge(a)) / 1.9 - 1) ** 1.15)
        for k in range(70):
            a = q.uniform(0, math.tau); r = edge(a) + q.uniform(2.4, 12); x, z = math.cos(a) * r, math.sin(a) * r
            if abs(x + 4.6) < 2.6 and -11 < z < -4: continue
            if abs(x - 5.6) < 2.2 and -11 < z < -4: continue
            pine(m, x, z, q.uniform(3.4, 7.6), k + 5, rise(r, a) - .15)
        for k in range(24): a = k / 24 * math.tau + q.uniform(-.1, .1); r = edge(a) + .15; rock(m, (math.cos(a) * r, .02, math.sin(a) * r), (q.uniform(.25, .6), q.uniform(.14, .34), q.uniform(.25, .55)), 'snow' if k % 3 else 'stone', 2, .25, k, 1, None, True)
        cabin(m, -4.6, -8.3, 4.2, 2.3, 3, .42); cabin(m, 5.6, -8.6, 3.6, 2.1, 8, -.40)
        # a jetty with lanterns, a small tree of lights, snowmen, an ice hole with a stool
        for k in range(9): box(m, (.2, .22, -4.0 - k * .31), (1.3, .07, .27), 'plank', rot(0, q.uniform(-.02, .02), 0))
        for s in (-1, 1): [tube(m, [(.2 + s * .62, 0, z), (.2 + s * .62, 1.15 if k else 1.5, z)], .055, 'log', 6) for k, z in enumerate((-4.0, -5.1, -6.3))]
        for s in (-1, 1): lathe(m, [(0, .30), (.15, .18), (.12, .17)], (.2 + s * .62, 1.55, -4.0), 'iron', 4, 1, None, False); lathe(m, [(.085, .17), (.10, -.06), (0, -.06)], (.2 + s * .62, 1.55, -4.0), 'bulb', 4, 1, None, False)
        pine(m, 2.35, -5.6, 2.6, 77, .1); [bulb(m, (2.35 + math.cos(k * 2.4) * .30 * 2.6 * (1 - k / 34) ** .85 * .93, .42 + k / 34 * 2.1, -5.6 + math.sin(k * 2.4) * .30 * 2.6 * (1 - k / 34) ** .85 * .93), .034, ('b_red', 'bulb', 'b_green', 'bulb', 'b_blue')[k % 5]) for k in range(32)]
        snowman(m, -2.5, -4.9, .62, 'red', 'black'); snowman(m, -3.3, -4.5, .42, 'sea', 'red'); snowman(m, 4.1, -3.9, .5, 'sun', 'sea')
        post = [(-5.1, 2.9), (-5.4, -.4), (-4.4, -3.7), (-1.5, -5.6), (1.8, -6.2), (4.9, -4.5), (5.7, -.6), (5.3, 2.9)]
        for x, z in post: tube(m, [(x, 0, z), (x, 2.55, z)], .05, 'log', 6)
        for (a, b), (c, d) in zip(post, post[1:]): garland(m, (a, 2.5, b), (c, 2.5, d), .42, 11, .042, ('bulb', 'bulb', 'b_red', 'bulb', 'bulb', 'b_blue'))
        # mountains
        for dist, h0, seed in ((38, 11, 3.0), (54, 19, 9.0)):
            nx, ny = 90, 14; A = np.linspace(-1.75, 1.75, nx); v = []
            for j in range(ny):
                t = j / (ny - 1); p = np.stack([A * 3 + seed, np.full(nx, t * 1.6 + seed), np.zeros(nx)], 1); top = h0 * (.5 + .75 * np.abs(fbm(np.stack([A * 2.0 + seed, np.zeros(nx), np.zeros(nx)], 1), 4) * 2 - .95)); bump = (fbm(p * 2.2, 4) - .47) * 3.4 * t * (1 - t) * 3
                v += [(math.sin(a) * (dist + 9 * t), -1 + tp * t + q_, -math.cos(a) * (dist + 9 * t)) for a, tp, q_ in zip(A, top, bump)]
            f = [t for j in range(ny - 1) for i in range(nx - 1) for t in ((j * nx + i, j * nx + i + 1, (j + 1) * nx + i), (j * nx + i + 1, (j + 1) * nx + i + 1, (j + 1) * nx + i))]; V = np.array(v); F_ = np.array(f); nn = np.cross(V[F_[:, 1]] - V[F_[:, 0]], V[F_[:, 2]] - V[F_[:, 0]]); nn /= np.linalg.norm(nn, axis=1, keepdims=True); up = np.abs(nn[:, 1])
            for mat, sel in (('peak', up > .5), ('rock', up <= .5)): m.add(V, F_[sel], mat, 1, False)
        put(m)
        light('SUN', (14, 22, -24), (0, 0, 0), .9, (.48, .66, 1), .05); bpy.context.scene.collection.objects[-1].visible_glossy = False; light('AREA', (0, 26, 6), (0, 0, 0), 1500, (.40, .58, 1), 22); light('AREA', (0, 34, -24), (0, 6, -48), 20000, (.30, .52, 1), 30)
        for x, z in post: light('POINT', (x * .96, 2.25, z * .96), (0, 0, 0), 26, (1, .68, .36), .25)
        light('POINT', (.2, 1.7, -3.8), (0, 0, 0), 40, (1, .62, .28), .2); light('POINT', (-4.0, 1.4, -6.2), (0, 0, 0), 90, (1, .6, .28), .3); light('POINT', (5.0, 1.3, -6.5), (0, 0, 0), 80, (1, .6, .28), .3)

        def night(N, L, at):
            s = N.new('ShaderNodeSeparateXYZ'); L.new(at, s.inputs[0]); low = ramp(N, L, s.outputs[2], [(.0, (.050, .105, .20)), (.16, (.022, .050, .13)), (.55, (.006, .013, .050))]); g = N.new('ShaderNodeBackground'); L.new(low, g.inputs[0])
            # northern lights: curtains over the mountains
            mp = node(N, 'ShaderNodeMapping', Scale=(2.1, .8, .22)); L.new(at, mp.inputs['Vector']); wave = node(N, 'ShaderNodeTexNoise', Scale=2.6, Detail=5, Distortion=1.1); L.new(mp.outputs[0], wave.inputs['Vector']); k = ramp(N, L, wave.outputs[0], [(.45, (0, 0, 0)), (.58, (1, 1, 1)), (.72, (.1, .1, .1))]); tall = ramp(N, L, s.outputs[2], [(.10, (0, 0, 0)), (.19, (.05, .95, .48)), (.33, (.03, .36, .40)), (.50, (.13, .05, .34)), (.64, (0, 0, 0))])
            mx = N.new('ShaderNodeMixRGB'); mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1; L.new(k, mx.inputs[1]); L.new(tall, mx.inputs[2]); a = N.new('ShaderNodeBackground'); L.new(mx.outputs[0], a.inputs[0]); a.inputs[1].default_value = .55
            p = N.new('ShaderNodeBackground'); p.inputs[0].default_value = (.85, .92, 1, 1); L.new(stars(N, L, at, 90, .10, 26), p.inputs[1]); return add(N, L, add(N, L, g.outputs[0], a.outputs[0]), p.outputs[0])
        sky(night)
    return scene


# ------------------------------------------------------------------ the deck in orbit
def orbit():
    sur('hull', 'metal_plate', 1.6, (.30, .33, .40), bump=.25); SURFACES['hull']['flat'] = ((.8, .8, .8), .5)
    for n, c in dict(black=(.02, .022, .03), dark=(.045, .05, .07), white=(.70, .73, .78), cell=(.02, .05, .17), gold=(.62, .40, .10), red=(.6, .05, .05)).items(): plain(n, c)
    glow('cyan', (.12, .62, 1.0), 2.6); glow('violet', (.45, .20, 1.0), 2.8); glow('pane', (1.0, .80, .52), 3.5); glow('lamp', (1, .96, .9), 14.0); glow('warn', (1, .22, .10), 6.0)

    def scene():
        def steel(N, L, geo):
            b = node(N, 'ShaderNodeBsdfPrincipled', Metallic=.85, Roughness=.3); pos = geo.outputs['Position']
            # plates: rings cut into pieces, fine scratches
            n = node(N, 'ShaderNodeTexNoise', Scale=3.0, Detail=9); L.new(pos, n.inputs['Vector']); L.new(ramp(N, L, n.outputs[0], [(.3, (.11, .125, .165)), (.7, (.155, .175, .225))]), b.inputs['Base Color'])
            r = node(N, 'ShaderNodeMapRange', From_Min=.3, From_Max=.7, To_Min=.24, To_Max=.36); L.new(n.outputs[0], r.inputs['Value']); L.new(r.outputs[0], b.inputs['Roughness']); return b.outputs[0]

        def earth(N, L, geo):
            tc = N.new('ShaderNodeTexCoord'); at = tc.outputs['Object']; n = node(N, 'ShaderNodeTexNoise', Scale=1.7, Detail=14, Roughness=.56); L.new(at, n.inputs['Vector'])
            land = ramp(N, L, n.outputs[0], [(.515, (.004, .030, .105)), (.535, (.012, .085, .16)), (.542, (.16, .15, .07)), (.60, (.045, .10, .03)), (.70, (.22, .16, .09)), (.80, (.5, .48, .46))])
            mp = node(N, 'ShaderNodeMapping', Scale=(1, 1.5, 1)); L.new(at, mp.inputs['Vector']); c = node(N, 'ShaderNodeTexNoise', Scale=3.4, Detail=15, Roughness=.64, Distortion=1.5); L.new(mp.outputs[0], c.inputs['Vector']); cloud = ramp(N, L, c.outputs[0], [(.47, (0, 0, 0)), (.68, (1, 1, 1))])
            m = N.new('ShaderNodeMixRGB'); L.new(cloud, m.inputs[0]); L.new(land, m.inputs[1]); m.inputs[2].default_value = (.85, .88, .93, 1); d = N.new('ShaderNodeBsdfDiffuse'); L.new(m.outputs[0], d.inputs[0])
            # the air: blue light along the rim
            fr = N.new('ShaderNodeLayerWeight'); fr.inputs[0].default_value = .30; air = ramp(N, L, fr.outputs['Facing'], [(.35, (.0, .006, .02)), (.80, (.03, .16, .50)), (.97, (.22, .62, 1.3)), (1.0, (.5, .9, 1.6))]); e = N.new('ShaderNodeEmission'); L.new(air, e.inputs[0]); e.inputs[1].default_value = .75; return add(N, L, d.outputs[0], e.outputs[0])
        own = {'deck': shader('deck', steel), 'earth': shader('earth', earth)}; m = Mesh()
        # the deck: a round plate with a ring of light, open space below its edge, a rail of glass
        def ring(r0, r1, y0, y1, mat, n=96, smooth=False): lathe(m, [(r1, y0), (r1, y1), (r0, y1), (r0, y0)] if r0 else [(r1, y0), (r1, y1), (0, y1)], (0, 0, 0), mat, n, 1, None, smooth)
        ring(0, 2.95, -.22, 0, 'deck'); ring(2.95, 3.02, -.02, .035, 'cyan'); ring(3.02, 3.30, -.26, .08, 'hull'); ring(1.72, 1.75, -.01, .006, 'violet'); ring(3.30, 3.36, -.20, -.14, 'violet')
        for k in range(24):
            a = k / 24 * math.tau; box(m, (math.cos(a) * 2.34, .003, math.sin(a) * 2.34), (1.12, .008, .012), 'black', rot(0, -a, 0), 1, 0)
            if k % 2 == 0: box(m, (math.cos(a) * 3.16, .50, math.sin(a) * 3.16), (.05, .90, .05), 'white', rot(0, -a, 0), 1, .01)
            if k % 2: box(m, (math.cos(a) * 3.16, .10, math.sin(a) * 3.16), (.09, .02, .22), 'cyan' if k % 4 == 1 else 'lamp', rot(0, -a, 0), 1, 0)
        tube(m, [(math.cos(k / 72 * math.tau) * 3.16, .96, math.sin(k / 72 * math.tau) * 3.16) for k in range(73)], .035, 'white', 8, 1, False)
        # arms that carry the deck, modules left and right, wings of cells, a dish
        for s in (-1, 1):
            tube(m, [(s * 3.2, -.1, -.6), (s * 7.2, -.5, -4.4)], .16, 'hull', 10); tube(m, [(s * 3.0, -.1, -1.4), (s * 7.0, -.9, -4.9)], .07, 'white', 8)
            c = Mesh(); lathe(c, [(0, 2.7), (.55, 2.62), (1.0, 2.2), (1.05, -2.2), (.7, -2.6), (0, -2.7)], (0, 0, 0), 'white', 28); [lathe(c, [(1.10, h - .09), (1.10, h + .09)], (0, 0, 0), g_, 28, 1, None, False) for h, g_ in ((1.5, 'dark'), (.0, 'hull'), (-1.5, 'gold'))]
            for k in range(10): a = k / 10 * math.tau; box(c, (math.cos(a) * 1.06, .78, math.sin(a) * 1.06), (.05, .34, .26), 'pane', rot(0, -a, 0), 1, .01); box(c, (math.cos(a) * 1.06, -.75, math.sin(a) * 1.06), (.05, .2, .16), 'pane' if k % 3 else 'warn', rot(0, -a, 0), 1, .01)
            v, f, k_, s_, g_ = c.arrays(); M = rot(0, .5 * s, 0) @ rot(0, 0, 1.25 * s); [m.add((v @ M.T + np.array((s * 8.6, .2, -6.4))), f[[i for i, q in enumerate(k_) if q == mat]], mat, 1, mat in ('white',)) for mat in sorted(set(k_))]
            for h in (0, 1):
                x0 = s * (11.2 + h * 4.1); base = np.array((x0, 2.8 - h * .2, -9.5 - h * 1.2)); M = rot(.55, -s * .5, 0)
                box(m, base, (3.7, 6.4, .06), 'gold', M, 1, 0); [box(m, base + M @ np.array((-1.38 + i * .92, -2.72 + j * .78, .045)), (.84, .70, .02), 'cell', M, 1, 0) for i in range(4) for j in range(8)]
        lathe(m, [(0, 0), (.9, .16), (1.5, .55), (1.46, .6), (.85, .24), (0, .08)], (0, 3.3, -11.5), 'white', 32, 1, rot(.9, .5, 0)); tube(m, [(0, 3.3, -11.5), (.35, 4.0, -10.9)], .04, 'dark', 6); bulb(m, (.35, 4.0, -10.9), .09, 'warn'); tube(m, [(0, 3.2, -11.6), (0, -1.2, -12.4)], .14, 'hull', 8); tube(m, [(-8.6, -.6, -7.6), (0, -1.2, -12.4), (8.6, -.6, -7.6)], .22, 'hull', 10)
        # a satellite of stones far away
        for k in range(60): a = R.uniform(-1.3, 1.3); d = R.uniform(26, 46); rock(m, (math.sin(a) * d, R.uniform(1, 5) + 6 * math.sin(a * 1.2), -math.cos(a) * d), (R.uniform(.1, .5),) * 3, 'dark', 1, .4, k)
        put(m, own)
        v, f = ico(5); e = Mesh(); e.add(v, f, 'earth', 1, True); o = put(e, own); o.scale = (150,) * 3; o.location = (14, 128, -128)
        v, f = ico(4); e = Mesh(); e.add(v * (1 + (fbm(v * 2.4, 5) - .47)[:, None] * .05), f, 'white', 1, True); o = put(e); o.scale = (7,) * 3; o.location = (-46, 92, 34)
        light('SUN', (-40, 26, 14), (0, 0, 0), 4.2, (1, .95, .88), .008); light('AREA', (0, 7, 2), (0, 0, 0), 130, (.62, .70, 1), 4); light('AREA', (0, -14, -6), (0, 0, -4), 800, (.22, .48, 1), 22); light('POINT', (0, 2.4, -2.4), (0, 0, 0), 30, (.55, .4, 1), .5)

        def space(N, L, at):
            n = node(N, 'ShaderNodeTexNoise', Scale=2.0, Detail=12, Roughness=.66, Distortion=.6); L.new(at, n.inputs['Vector']); g = N.new('ShaderNodeBackground'); L.new(ramp(N, L, n.outputs[0], [(.44, (.0025, .003, .008)), (.58, (.022, .012, .060)), (.70, (.10, .035, .15)), (.82, (.24, .11, .22))]), g.inputs[0])
            p = N.new('ShaderNodeBackground'); p.inputs[0].default_value = (.92, .95, 1, 1); L.new(stars(N, L, at, 70, .11, 60), p.inputs[1]); q = N.new('ShaderNodeBackground'); q.inputs[0].default_value = (1, .86, .70, 1); L.new(stars(N, L, at, 150, .16, 14), q.inputs[1]); return add(N, L, add(N, L, g.outputs[0], p.outputs[0]), q.outputs[0])
        sky(space)
    return scene


# ------------------------------------------------------------------ the bottom of the sea
def deep():
    sur('sand', 'aerial_beach_01', 3.4, (.46, .42, .30), bump=1.0); sur('rock', 'rock_wall_08', 2.4, (.12, .15, .17), bump=1.0); sur('ruin', 'plastered_stone_wall', 1.8, (.34, .37, .34), bump=.8)
    for n, c in dict(black=(.02, .022, .03), pink=(.72, .12, .26), orange=(.85, .26, .05), violet=(.34, .10, .55), teal=(.04, .42, .38), lime=(.25, .46, .07), weed=(.03, .17, .07), shell=(.80, .66, .52), gold=(.72, .44, .08)).items(): plain(n, c)
    glow('g_cyan', (.10, .85, 1.0), 4.5); glow('g_pink', (1.0, .22, .62), 4.5); glow('g_lime', (.35, 1.0, .35), 3.5); glow('g_gold', (1.0, .62, .18), 6.0)

    def scene():
        m = Mesh(); q = random.Random(12); n = 70; X = np.linspace(-16, 16, n); Z = np.linspace(-20, 8, n)
        def floor(x, z): d = math.hypot(x, z); far = max(0, d - 3.0); return .045 * math.sin(x * 3.1 + math.sin(z * 1.3)) * min(1, far) + .10 * far ** .9 * (.55 + .45 * math.sin(x * .7 + z * .5)) + .16 * max(0, d - 8) ** 1.1
        v = [(x, floor(x, z), z) for z in Z for x in X]; m.add(v, [t for j in range(n - 1) for i in range(n - 1) for t in ((j * n + i, (j + 1) * n + i, j * n + i + 1), (j * n + i + 1, (j + 1) * n + i, (j + 1) * n + i + 1))], 'sand', 1, True)
        for k in range(44):
            a = q.uniform(-math.pi * .5, math.pi * 1.5); r = q.uniform(3.4, 12); x, z = math.cos(a) * r, math.sin(a) * r * 1.05; s = q.uniform(.25, .9) * (1 + max(0, r - 6) * .28); rock(m, (x, floor(x, z) - s * .15, z), (s * q.uniform(.8, 1.4), s * q.uniform(.6, 1.5), s), 'rock', 3, .42, k, 1, None, r < 5)
        # corals: branches, fans, tubes, brains, and weeds that lean
        def branch(x, y, z, h, mat, tip, lean, depth):
            e = (x + lean[0] * h, y + h, z + lean[1] * h); tube(m, [(x, y, z), ((x + e[0]) / 2 + .02, y + h * .5, (z + e[2]) / 2), e], [.032 * (depth + 1), .026 * (depth + 1), .018 * (depth + 1)], mat, 6)
            if depth == 0: bulb(m, e, .035, tip); return
            for s in range(q.choice((2, 3))): branch(*e, h * .68, mat, tip, (lean[0] * .5 + q.uniform(-.75, .75), lean[1] * .5 + q.uniform(-.6, .6)), depth - 1)
        spot = lambda lo, hi, a0=-.25, a1=1.25: (lambda a, r: (math.cos(a) * r, -math.sin(a) * r))(q.uniform(a0, a1) * math.pi, q.uniform(lo, hi))
        for k in range(20): x, z = spot(2.9, 7.2); branch(x, floor(x, z), z, q.uniform(.26, .5), ('pink', 'orange', 'violet', 'teal')[k % 4], ('g_pink', 'g_gold', 'g_cyan', 'g_lime')[k % 4], (q.uniform(-.2, .2), q.uniform(-.2, .2)), 3)
        for k in range(16):
            x, z = spot(2.8, 6.5); y = floor(x, z); c = ('teal', 'violet', 'orange', 'pink')[k % 4]
            for j in range(q.randint(4, 8)): h = q.uniform(.25, .8); dx, dz = q.uniform(-.24, .24), q.uniform(-.24, .24); lathe(m, [(.045, 0), (.06, h), (.085, h + .03), (.06, h + .01), (.045, h - .1), (0, h - .1)], (x + dx, y - .03, z + dz), c, 12, 1, rot(dz * .8, 0, -dx * .8)); lathe(m, [(0, h - .07), (.05, h - .07)], (x + dx, y - .03, z + dz), ('g_cyan', 'g_pink', 'g_gold', 'g_lime')[k % 4], 10, 1, rot(dz * .8, 0, -dx * .8))
        for k in range(14): x, z = spot(2.9, 6.2); s = q.uniform(.2, .46); v, f = ico(4); v = v * s * (1 + .10 * np.sin(fbm(v * 3 + k, 3) * 60))[:, None] * (1, .72, 1); m.add(v + np.array((x, floor(x, z) + .04, z)), f, ('lime', 'pink', 'orange', 'teal')[k % 4], 1, True)
        for k in range(120):
            x, z = spot(3.4, 11); h = q.uniform(.6, 3.2); y = floor(x, z) - .05; w = q.uniform(.03, .07); ph = q.random() * 6; L_ = 9; pts = [(x + .16 * h * math.sin(ph + j * .55) * j / L_, y + h * j / L_, z + .10 * h * math.cos(ph + j * .5) * j / L_) for j in range(L_ + 1)]
            v = [p for a, b_, c in pts for p in ((a - w, b_, c), (a + w, b_, c + w * .6))]; m.add(v, [t for j in range(L_) for t in ((j * 2, j * 2 + 1, j * 2 + 2), (j * 2 + 1, j * 2 + 3, j * 2 + 2))], 'weed' if k % 3 else 'lime')
        # a sunken temple: columns, one of them fallen, an arch; a chest that still shines; a ship's rib far behind
        prof = [(.0, 0), (.44, 0), (.44, .14), (.34, .2), (.31, 1.2), (.28, 2.7), (.36, 2.82), (.42, 2.9), (.42, 3.05), (0, 3.05)]
        for x, z, h in ((-3.9, -4.6, 1), (-2.1, -6.0, 1), (2.2, -6.1, 1), (4.1, -4.7, .55), (-5.4, -2.2, .72), (5.6, -1.9, 1)):
            y = floor(x, z) - .15; lathe(m, [(r, min(p, 3.05 * h)) for r, p in prof], (x, y, z), 'ruin', 20, 1, rot(.03 * math.sin(x), 0, .04 * math.cos(z)))
            for k in range(14): a = k / 14 * math.tau; tube(m, [(x + math.cos(a) * .325, y + .25, z + math.sin(a) * .325), (x + math.cos(a) * .29, y + min(2.65, 3.0 * h), z + math.sin(a) * .29)], .022, 'ruin', 5)
        box(m, (0, 3.35, -6.05), (5.6, .42, .8), 'ruin', rot(0, 0, .02), 1, .05); m.add([(-2.5, 3.55, -6.05), (2.5, 3.6, -6.05), (0, 4.7, -6.05), (-2.5, 3.55, -6.6), (2.5, 3.6, -6.6), (0, 4.7, -6.6)], [(0, 1, 2), (0, 2, 5), (0, 5, 3), (1, 4, 5), (1, 5, 2)], 'ruin')
        lathe(m, prof, (-1.2, .34, -4.1), 'ruin', 20, 1, rot(0, .5, 0) @ rot(0, 0, -1.5)); box(m, (2.55, .32, -3.7), (.72, .40, .46), 'orange', rot(0, -.4, .05), 1, .03); box(m, (2.55, .30, -3.7), (.76, .07, .50), 'gold', rot(0, -.4, .05), 1, .01); box(m, (2.62, .72, -3.95), (.72, .10, .46), 'orange', rot(-.9, -.4, 0), 1, .03); [bulb(m, (2.55 + q.uniform(-.26, .26), .55 + q.uniform(0, .07), -3.68 + q.uniform(-.13, .13)), .045, 'g_gold' if k % 3 == 0 else 'gold') for k in range(26)]
        for k in range(7): z = -11.5 - k * .5; x0 = -7 + k * 1.7; tube(m, [(x0 - 1.1, .6, z), (x0 - 1.6, 2.4, z), (x0 - .9, 4.4 + .2 * k, z + .2)], [.16, .13, .07], 'black', 6)
        put(m)
        # the water: blue air that swallows what is far, shafts of light from above
        bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 6, 7)); w = bpy.context.object; w.scale = (34, 32, 18); mat = bpy.data.materials.new('water'); mat.use_nodes = True; nt = mat.node_tree; nt.nodes.clear(); out = nt.nodes.new('ShaderNodeOutputMaterial'); a = nt.nodes.new('ShaderNodeVolumeScatter'); a.inputs['Color'].default_value = (.20, .62, .86, 1); a.inputs['Density'].default_value = .045; a.inputs['Anisotropy'].default_value = .45
        b = nt.nodes.new('ShaderNodeVolumeAbsorption'); b.inputs['Color'].default_value = (.16, .62, .80, 1); b.inputs['Density'].default_value = .062; s = nt.nodes.new('ShaderNodeAddShader'); nt.links.new(a.outputs[0], s.inputs[0]); nt.links.new(b.outputs[0], s.inputs[1]); nt.links.new(s.outputs[0], out.inputs['Volume']); w.data.materials.clear(); w.data.materials.append(mat)
        for x, z, p in ((-3.4, -4.2, 2600), (1.2, -6.5, 3200), (4.6, -3.2, 2200), (0, .5, 1500), (-6.5, .5, 1800), (7, 1.5, 1500)):
            l = light('SPOT', (x + 2.6, 15, z - 1.0), (x, 0, z), p * 9, (.62, .93, 1), .05); l.data.spot_size = math.radians(13 if p != 1500 else 24); l.data.spot_blend = .7
        light('AREA', (0, 14, -2), (0, 0, -2), 2100, (.36, .74, 1), 20); light('POINT', (2.55, 1.0, -3.4), (0, 0, 0), 40, (1, .66, .22), .1)
        for x, z, c in ((-3.2, -2.9, (1, .25, .6)), (3.5, -2.6, (.1, .85, 1)), (-.4, -4.9, (.3, 1, .5)), (-4.6, .6, (.2, .7, 1)), (4.9, .9, (1, .4, .7))): light('POINT', (x, .7, z), (0, 0, 0), 46, c, .2)

        def water(N, L, at):
            s = N.new('ShaderNodeSeparateXYZ'); L.new(at, s.inputs[0]); g = N.new('ShaderNodeBackground'); L.new(ramp(N, L, s.outputs[2], [(.0, (.004, .05, .10)), (.35, (.012, .13, .23)), (.9, (.10, .46, .62))]), g.inputs[0]); return g.outputs[0]
        sky(water)
    return scene


if __name__ == '__main__':
    scene = dict(lake=lake, orbit=orbit, deep=deep)[NAME]()
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; r = sc.render; r.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = SAMPLES; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 6; sc.cycles.sample_clamp_indirect = 4; sc.cycles.volume_bounces = 1; sc.view_settings.view_transform = 'Raw'
    for k, spec in SURFACES.items(): kit.NAMES.append(k); kit.SHADE[k] = kit.surface(WORK, k, spec)
    scene(); table()
    cam = bpy.data.cameras.new('c'); cam.type = 'PANO'; cam.panorama_type = 'EQUIRECTANGULAR'; cam.clip_end = 2000
    cam.longitude_min, cam.longitude_max, cam.latitude_min, cam.latitude_max = [math.radians(v) for v in (-LONG, LONG, LOW, HIGH)]
    o = bpy.data.objects.new('c', cam); o.location = (EYE[0], -EYE[2], EYE[1]); o.rotation_euler = (math.pi / 2, 0, 0); sc.collection.objects.link(o); sc.camera = o
    r.resolution_x, r.resolution_y, r.resolution_percentage = W, H, 100; r.image_settings.file_format = 'OPEN_EXR'; r.image_settings.color_mode = 'RGB'; r.filepath = str(WORK / f'{NAME}.exr'); bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(r.filepath); im.colorspace_settings.name = 'Non-Color'; px = np.empty(W * H * 4, np.float32); im.pixels.foreach_get(px); px = px.reshape(H, W, 4)[::-1, :, :3]
    print('light', np.percentile(px.max(-1), (10, 50, 90, 99)).round(3)); pic = Image.fromarray((((1 - np.exp(-np.maximum(px, 0))) ** (1 / 2.2)) * 255 + .5).astype(np.uint8)); pic.save(WORK / f'{NAME}.png')
    if SAMPLES >= 64: out = ROOT / f'assets/games/hockey{NAME}'; out.mkdir(parents=True, exist_ok=True); pic.save(out / 'around.jpg', quality=86, optimize=True)
