"""
Hırsız Polis, sample pictures of the neighbourhood, step 2: the place (everything made by code; textures and small things from fetch.py).
  python tools/games/copsrobbers/street.py <download folder> <repository> <work folder> build
  python tools/games/copsrobbers/street.py <download folder> <repository> <work folder> render <view> [width] [samples]
Metres; x to the east, y to the north, z up. These are pictures for a decision, not the files of the game.
"""
import json, math, os, random, sys, time
import bpy, bmesh, numpy as np
from mathutils import Matrix, Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
D, REPO, W, MODE = sys.argv[1:5]; t0 = time.time(); R = random.Random(7)
VIEWS = dict(   # eye, looks at, lens
    ustten=((-7, -42, 77), (0, -.6, 0), 40), kovalama=((9.3, .45, 2.5), (-6, -.1, 1.25), 25), dam=((-20.6, -10.6, 8.75), (-8, -9.3, 6.9), 23),
    karakol=((15.6, -1.4, 2.6), (29, -.6, 2.2), 24), siginak=((-14.0, 3.4, 2.5), (-28, -.6, 1.7), 24), kuyumcu=((-6.9, -.6, 2.35), (-9.5, 6.5, 1.75), 24))
if MODE == 'render':
    v = sys.argv[5]; wide = int(sys.argv[6]) if len(sys.argv) > 6 else 844; spp = int(sys.argv[7]) if len(sys.argv) > 7 else 16
    bpy.ops.wm.open_mainfile(filepath=f'{W}/street.blend'); s = bpy.context.scene; eye, to, lens = VIEWS[v]; c = s.camera; c.location = eye; c.rotation_euler = (Vector(to) - Vector(eye)).to_track_quat('-Z', 'Y').to_euler(); c.data.lens = lens
    s.render.resolution_x, s.render.resolution_y = wide, round(wide * 390 / 844); s.cycles.samples = spp; s.render.filepath = f'{W}/{v}.png'; bpy.context.view_layer.update()
    from bpy_extras.object_utils import world_to_camera_view as w2c
    json.dump({o.name[4:]: list(w2c(s, c, o.location)) for o in bpy.data.objects if o.name.startswith('tag_')}, open(f'{W}/{v}.json', 'w')); bpy.ops.render.render(write_still=True); print('picture', v, round(time.time() - t0)); sys.exit()

bpy.ops.wm.read_factory_settings(use_empty=True); scene = bpy.context.scene
from people import person
from PIL import Image
def lin(h): return tuple((c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4) for c in (int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)))
# ---------------------------------------------------------------- materials
MATS = {}
def plain(name, color, rough=.6, metal=0, glow=0):
    if name in MATS: return name
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF'].inputs; b['Base Color'].default_value = (*lin(color), 1); b['Roughness'].default_value = rough; b['Metallic'].default_value = metal
    if glow: b['Emission Color'].default_value = (*lin(color), 1); b['Emission Strength'].default_value = glow
    MATS[name] = m; return name
def surface(name, tex, size, tint=None, rough=.85, bump=.35, uv=False, gain=1.0, dirt=0.0):
    """A tiling picture put on by place (box projection), coloured by `tint`; `dirt` darkens it near the ground and in patches."""
    if name in MATS: return name
    m = bpy.data.materials.new(name); m.use_nodes = True; n, l = m.node_tree.nodes, m.node_tree.links; b = n['Principled BSDF']; b.inputs['Roughness'].default_value = rough; f = f'{D}/tex/{tex}_d.jpg'
    t = n.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(f, check_existing=True); g = n.new('ShaderNodeNewGeometry' if not uv else 'ShaderNodeUVMap')
    if uv: l.new(g.outputs[0], t.inputs[0])
    else: mp = n.new('ShaderNodeVectorMath'); mp.operation = 'SCALE'; mp.inputs['Scale'].default_value = 1 / size; l.new(g.outputs['Position'], mp.inputs[0]); l.new(mp.outputs[0], t.inputs[0]); t.projection = 'BOX'; t.projection_blend = .15
    c = t.outputs[0]; bw = n.new('ShaderNodeRGBToBW'); l.new(c, bw.inputs[0])
    def mix(kind, a, b_, fac=1.0):
        x = n.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = kind; x.clamp_result = False; x.inputs[0].default_value = fac if isinstance(fac, float) else 0
        if not isinstance(fac, float): l.new(fac, x.inputs[0])
        for i, v in ((6, a), (7, b_)):
            if isinstance(v, tuple): x.inputs[i].default_value = (*v, 1)
            else: l.new(v, x.inputs[i])
        return x.outputs[2]
    if tint:
        a = (np.asarray(Image.open(f).convert('RGB').resize((64, 64))) / 255.) ** 2.2; k = gain / float((a @ [.2126, .7152, .0722]).mean()); c = mix('MULTIPLY', bw.outputs[0], tuple(x * k for x in lin(tint)))
    elif gain != 1: c = mix('MULTIPLY', c, (gain,) * 3)
    if dirt:
        gg = n.new('ShaderNodeNewGeometry'); z = n.new('ShaderNodeSeparateXYZ'); l.new(gg.outputs['Position'], z.inputs[0]); r = n.new('ShaderNodeMapRange'); r.inputs[1].default_value = 0; r.inputs[2].default_value = 1.7; r.inputs[3].default_value = dirt; r.inputs[4].default_value = dirt * .22; l.new(z.outputs[2], r.inputs[0])
        no = n.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value = .9; no.inputs['Detail'].default_value = 5; l.new(gg.outputs['Position'], no.inputs[0]); q = n.new('ShaderNodeMath'); q.operation = 'MULTIPLY'; l.new(r.outputs[0], q.inputs[0]); l.new(no.outputs[0], q.inputs[1]); c = mix('MULTIPLY', c, (.42, .36, .3), q.outputs[0])
    l.new(c, b.inputs['Base Color'])
    if bump: u = n.new('ShaderNodeBump'); u.inputs['Strength'].default_value = bump; u.inputs['Distance'].default_value = .03; l.new(bw.outputs[0], u.inputs['Height']); l.new(u.outputs[0], b.inputs['Normal'])
    MATS[name] = m; return name
WALLS = dict(sari='#E7B75A', gul='#D98A78', mavi='#7FA9BE', krem='#EBDCBE', yesil='#9DB48A', kiremit='#C4694A', lila='#B79BC0', beyaz='#EDE8DC', turkuaz='#69ABA2', hardal='#CF9A3C')
for k, c in WALLS.items(): surface(k, 'painted_plaster_wall', 3.2, c, .92, .25, dirt=.75)
surface('tas', 'rustic_stone_wall', 2.4, None, .9, .6, gain=1.35, dirt=.4); surface('tugla', 'wall_bricks_plaster', 2.2, None, .9, .5, dirt=.3); surface('mermer', 'white_plaster_02', 2.5, '#DAD3C4', .45, .1, dirt=.4)
surface('parke', 'cobblestone_floor_08', 3.4, None, .7, .7, gain=.8); surface('kaldirim', 'rectangular_paving', 2.6, '#B4A58F', .85, .4); surface('teras', 'rectangular_paving', 2.0, '#C27A58', .85, .4); surface('beton', 'concrete_floor_worn_001', 3, '#A39C90', .9, .2)
surface('kiremitcati', 'clay_roof_tiles_02', 1, None, .8, .9, uv=True, gain=.95); surface('ahsap', 'oak_wood_planks', 1.6, '#8A5A36', .6, .25); surface('koyuahsap', 'wood_planks_dirt', 1.7, None, .8, .5, gain=.75); surface('kepenk', 'rusted_shutter', 1.6, '#59707C', .55, .5)
for k, c in dict(d_yesil='#2F6B57', d_mavi='#2D5C82', d_kahve='#6E4427', d_kirmizi='#93382E', d_beyaz='#EFEADF').items(): plain(k, c, .5)
plain('cam', '#0E1A22', .05); plain('camsicak', '#FFB45A', .4, glow=1.0); plain('camlos', '#A56A35', .25, glow=.25); plain('vitrin', '#F2A550', .4, glow=.65); plain('demir', '#23262B', .45, .8); plain('karanlik', '#0A0A0C', .95); plain('altin', '#FFC23A', .22, 1); plain('ampul', '#FFD08A', .4, glow=16)
plain('t_kirmizi', '#D2382E', .8); plain('t_beyaz', '#F6EFE2', .8); plain('t_yesil', '#2E8B57', .8); plain('t_mavi', '#2F6FB0', .8); plain('t_sari', '#F2B632', .8); plain('t_mor', '#7B4B94', .8); plain('ip', '#D9D2C2', .9); plain('alarm', '#FF1408', .3, glow=3); plain('mavilamba', '#3B82FF', .4, glow=9); plain('kirmizilamba', '#FF3B30', .4, glow=9)
plain('ekmek', '#C98A45', .8); plain('yaprak', '#4F7A35', .7); plain('toprak', '#5B4331', .95); plain('su', '#3E8FA0', .06); plain('cuval', '#C9A877', .95); plain('siyah', '#15161A', .85); plain('lacivert', '#16233F', .7); plain('celik', '#9AA3AB', .3, .9); plain('depo', '#D7DBDD', .5, .3)
# ---------------------------------------------------------------- meshes, gathered per material
G = {}
def add(mat, v, f, uv=None):
    a = G.setdefault(mat, ([], [], [])); k = len(a[0]); a[0].extend(tuple(p) for p in v); a[1].extend(tuple(i + k for i in q) for q in f); a[2].extend(uv or [(0, 0)] * sum(len(q) for q in f))
CUBE = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
def cube(x0, y0, z0, x1, y1, z1, mat): add(mat, [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], CUBE)
def rod(a, b, r, mat, n=8):
    a, b = Vector(a), Vector(b); d = (b - a).normalized(); s = d.orthogonal().normalized(); t = d.cross(s); ring = [(s * math.cos(2 * math.pi * i / n) + t * math.sin(2 * math.pi * i / n)) * r for i in range(n)]
    add(mat, [a + q for q in ring] + [b + q for q in ring], [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)] + [tuple(range(n))[::-1], tuple(range(n, 2 * n))])
def ball(c, r, mat, n=12, flat=1.0):
    v = [(c[0] + r * math.sin(math.pi * j / n) * math.cos(2 * math.pi * i / n), c[1] + r * math.sin(math.pi * j / n) * math.sin(2 * math.pi * i / n), c[2] + r * flat * math.cos(math.pi * j / n)) for j in range(n + 1) for i in range(n)]
    add(mat, v, [(j * n + i, (j + 1) * n + i, (j + 1) * n + (i + 1) % n, j * n + (i + 1) % n) for j in range(n) for i in range(n)])
class Face:
    """A wall seen from outside: a to the right, z up, d out of the wall."""
    def __init__(s, x, y, n, wide): s.o = (x, y); s.n = {'S': (0, -1), 'N': (0, 1), 'E': (1, 0), 'W': (-1, 0)}[n]; s.u = (-s.n[1], s.n[0]); s.w = wide; s.k = n
    def p(s, a, z, d=0): return (s.o[0] + s.u[0] * a + s.n[0] * d, s.o[1] + s.u[1] * a + s.n[1] * d, z)
    def box(s, a0, z0, d0, a1, z1, d1, mat):
        q = [s.p(a, z, d) for z in (z0, z1) for a, d in ((a0, d0), (a1, d0), (a1, d1), (a0, d1))]; add(mat, q, CUBE)
    def quad(s, pts, mat, uv=None): add(mat, [s.p(*q) for q in pts], [tuple(range(len(pts)))], uv)
FONT = {}
def text(face, word, a, z, d, high, mat, font='Oswald_700Bold', deep=.025):
    if font not in FONT: FONT[font] = bpy.data.fonts.load(f'{REPO}/assets/fonts/games/{font}.ttf')
    c = bpy.data.curves.new(word, 'FONT'); c.body = word; c.font = FONT[font]; c.size = high; c.align_x = 'CENTER'; c.align_y = 'CENTER'; c.extrude = deep; c.materials.append(MATS[mat]); o = bpy.data.objects.new('yazi', c); o.location = face.p(a, z, d); o.rotation_euler = (math.pi / 2, 0, math.atan2(face.u[1], face.u[0])); bpy.context.collection.objects.link(o)
def lamp(p, color, energy, r=.15, kind='POINT', **k):
    l = bpy.data.lights.new('l', kind); l.energy = energy; l.color = color; l.shadow_soft_size = r
    for a, b in k.items(): setattr(l, a, b)
    o = bpy.data.objects.new('l', l); o.location = p; bpy.context.collection.objects.link(o); return o
WARM = (1, .62, .28)
def tag(name, p): o = bpy.data.objects.new('tag_' + name, None); o.location = p; bpy.context.collection.objects.link(o)
# ---------------------------------------------------------------- parts of houses
def window(f, a, z, wood, w=1.05, h=1.5, d=0, shutters=True, lit=None, box=True):
    lit = lit or R.choices(['cam', 'camsicak', 'camlos'], [.55, .2, .25])[0]; x0, x1 = a - w / 2, a + w / 2
    f.box(x0, z, d, x1, z + h, d + .03, lit); t = .09
    for q in ((x0 - t, z - t, x0, z + h + t), (x1, z - t, x1 + t, z + h + t), (x0, z - t, x1, z), (x0, z + h, x1, z + h + t)): f.box(q[0], q[1], d, q[2], q[3], d + .11, wood)
    f.box(a - .03, z, d, a + .03, z + h, d + .07, wood); f.box(x0, z + h * .66, d, x1, z + h * .66 + .05, d + .07, wood); f.box(x0 - .16, z - .17, d, x1 + .16, z - .09, d + .2, 'mermer')
    if lit != 'cam':
        for s in (-1, 1): f.box(a + s * w * .3 - w * .2, z, d + .031, a + s * w * .3 + w * .2 * (1 if s > 0 else .8), z + h, d + .04, 't_beyaz') if R.random() < .35 else None
    if shutters:
        for s in (-1, 1):
            b = a + s * (w / 2 + .09 + .27); f.box(b - .26, z - .05, d, b + .26, z + h + .05, d + .06, wood)
            for i in range(7): f.box(b - .2, z + .06 + i * h / 7, d + .06, b + .2, z + .06 + i * h / 7 + .1, d + .085, wood)
    if box and R.random() < .4:
        f.box(x0, z - .09, d + .11, x1, z + .1, d + .36, 'd_kahve')
        for i in range(9): c = f.p(x0 + .06 + i * (w - .1) / 8, z + .16 + R.random() * .08, d + .24); ball(c, .09, 'yaprak', 6); ball((c[0], c[1], c[2] + .07), .045, R.choice(['t_kirmizi', 't_sari', 't_mor', 't_beyaz']), 5)
def door(f, a, wood, w=1.1, h=2.25):
    f.box(a - w / 2 - .14, 0, 0, a + w / 2 + .14, h + .14, .1, 'mermer'); f.box(a - w / 2, .16, .1, a + w / 2, h, .13, wood)
    for s in (-1, 1):
        for z0, z1 in ((.3, .95), (1.1, 1.95)): f.box(a + s * w / 4 - .19, z0, .13, a + s * w / 4 + .19, z1, .16, wood)
    ball(f.p(a + .08, 1.05, .18), .04, 'altin', 6); f.box(a - w / 2 - .25, 0, 0, a + w / 2 + .25, .15, .45, 'mermer')
def rail(f, a0, a1, z, d, h=.95, step=.13):
    f.box(a0, z + h, d - .025, a1, z + h + .05, d + .025, 'demir'); f.box(a0, z + .08, d - .015, a1, z + .11, d + .015, 'demir')
    for i in range(int((a1 - a0) / step) + 1): b = a0 + i * step; f.box(b - .01, z, d - .01, b + .01, z + h, d + .01, 'demir')
def balcony(f, a, z, wood, w=2.6):
    f.box(a - w / 2, z - .16, 0, a + w / 2, z, 1.05, 'mermer'); rail(f, a - w / 2 + .04, a + w / 2 - .04, z, 1.0)
    for s in (-1, 1):
        for i in range(8): f.box(a + s * (w / 2 - .04) - .01, z, .08 + i * .125, a + s * (w / 2 - .04) + .01, z + .95, .1 + i * .125, 'demir')
        f.box(a + s * (w / 2 - .04) - .025, z + .95, 0, a + s * (w / 2 - .04) + .025, z + 1.0, 1.02, 'demir')
    f.box(a - .5, z, 0, a + .5, z + 2.1, .04, 'camlos'); f.box(a - .03, z, .04, a + .03, z + 2.1, .09, wood)
    for s in (-1, 1): f.box(a + s * .54 - .05, z, 0, a + s * .54 + .05, z + 2.15, .1, wood)
    f.box(a - .6, z + 2.1, 0, a + .6, z + 2.2, .1, wood)
def bay(f, a, z, h, wall, wood, w=3.0, deep=.85):
    """Cumba: the closed balcony of old Istanbul houses."""
    f.box(a - w / 2, z - .12, 0, a + w / 2, z + h, deep, wall); f.box(a - w / 2 - .06, z - .2, 0, a + w / 2 + .06, z - .1, deep + .06, wood); f.box(a - w / 2 - .12, z + h - .05, 0, a + w / 2 + .12, z + h + .08, deep + .14, wood)
    for s in (-1, 0, 1): b = a + s * (w / 2 - .2); add(wood, [f.p(b - .07, z - .2, 0), f.p(b + .07, z - .2, 0), f.p(b + .07, z - .2, deep), f.p(b - .07, z - .2, deep), f.p(b - .07, z - .95, 0), f.p(b + .07, z - .95, 0)], [(0, 1, 2, 3), (0, 3, 4), (1, 5, 2), (4, 3, 2, 5)])
    for i in range(3): window(f, a + (i - 1) * w / 3.2, z + .75, wood, .62, 1.45, deep, False, box=False)
    for s in (-1, 1): f.box(a + s * w / 2 - .06, z, deep - .02, a + s * w / 2 + .06, z + h - .05, deep + .05, wood)
def awning(f, a0, a1, z, colors, out=1.5, drop=.55):
    n = max(4, round((a1 - a0) / .32))
    for i in range(n):
        x0, x1 = a0 + (a1 - a0) * i / n, a0 + (a1 - a0) * (i + 1) / n; m = colors[i % 2]; f.quad([(x0, z, .02), (x1, z, .02), (x1, z - drop, out), (x0, z - drop, out)], m); q = [(x0, z - drop, out), (x1, z - drop, out)] + [(x1 - (x1 - x0) * k / 6, z - drop - .16 - .09 * math.sin(math.pi * k / 6), out) for k in range(7)]; f.quad(q, m)
    for x in (a0 + .05, a1 - .05): rod(f.p(x, z - .85, .05), f.p(x, z - drop - .02, out - .05), .018, 'demir')
def shop(f, a0, a1, name, board, letters, cloth, wood, font='Oswald_700Bold', goods=None):
    m = (a0 + a1) / 2; f.box(a0, 0, 0, a1, 3.05, .08, wood); f.box(a0 + .15, .55, .08, a1 - 1.45, 2.35, .1, 'vitrin'); f.box(a1 - 1.2, .1, .08, a1 - .25, 2.35, .1, 'camlos')
    for x in (a0 + .08, a1 - 1.38, a1 - 1.27, a1 - .2): f.box(x - .05, 0, .08, x + .05, 2.45, .17, wood)
    f.box(a0 + .1, .45, .08, a1 - 1.35, .55, .3, wood); f.box(a0 + .1, 2.35, .08, a1 - .15, 2.44, .18, wood)
    for i in range(1, max(2, round((a1 - a0 - 1.5) / 1.1))): x = a0 + .15 + i * (a1 - a0 - 1.6) / max(2, round((a1 - a0 - 1.5) / 1.1)); f.box(x - .025, .55, .1, x + .025, 2.35, .14, wood)
    f.box(a0 + .05, 2.62, .05, a1 - .05, 3.22, .2, board); text(f, name, m, 2.92, .21, .5, letters, font)
    if cloth: awning(f, a0 + .05, a1 - .05, 2.62, cloth)
    if goods: goods(f, a0 + .2, a1 - 1.5)
    lamp(f.p(m, 2.0, 1.3), WARM, 45, .3)
def shelves(kind):
    def go(f, a0, a1):
        for h in (.95, 1.42, 1.9) if kind != 'berber' else (.95,):
            f.box(a0 + .02, h - .04, .1, a1 - .02, h, .3, 'ahsap'); a = a0 + .14
            while a < a1 - .14:
                p = f.p(a, h, .2)
                if kind == 'ekmek': ball((p[0], p[1], h + .07), .12, 'ekmek', 8, .62); a += .25
                elif kind == 'banka': break
                else: w = R.uniform(.05, .08); k = R.uniform(.16, .32); c = R.choice(['t_kirmizi', 't_sari', 't_yesil', 't_mavi', 't_beyaz', 'd_kahve']); f.box(a - w, h, .13, a + w, h + k, .27, c) if R.random() < .55 else rod((p[0], p[1], h), (p[0], p[1], h + k), w, c, 9); a += .2
    return go
def pyramid(f, a0, a1):   # the goldsmith's window
    for i in range(int((a1 - a0) / .34)):
        b = a0 + .2 + i * .34; add('lacivert', [f.p(b - .13, .56, .13), f.p(b + .13, .56, .13), f.p(b + .13, .56, .3), f.p(b - .13, .56, .3), f.p(b, 1.0 + .3 * (i % 2), .2)], [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)])
        for k in range(4): ball(f.p(b, .7 + k * .12, .28 - k * .02), .085 - k * .008, 'altin', 9, .5)
def tileroof(x0, y0, x1, y1, z, over=.55, pitch=.42, wood='koyuahsap'):
    X0, Y0, X1, Y1 = x0 - over, y0 - over, x1 + over, y1 + over; w, d = X1 - X0, Y1 - Y0; h = min(w, d) / 2 * pitch; cube(X0, Y0, z, X1, Y1, z + .1, wood); z += .1
    if w >= d: a, b = (X0 + d / 2, (Y0 + Y1) / 2, z + h), (X1 - d / 2, (Y0 + Y1) / 2, z + h); F = [((X0, Y0), (X1, Y0), b, a), ((X1, Y1), (X0, Y1), a, b), ((X1, Y0), (X1, Y1), b), ((X0, Y1), (X0, Y0), a)]
    else: a, b = ((X0 + X1) / 2, Y0 + w / 2, z + h), ((X0 + X1) / 2, Y1 - w / 2, z + h); F = [((X1, Y0), (X1, Y1), b, a), ((X0, Y1), (X0, Y0), a, b), ((X0, Y0), (X1, Y0), a), ((X1, Y1), (X0, Y1), b)]
    for q in F:
        p = [Vector((*v, z)) if len(v) == 2 else Vector(v) for v in q]; u = (p[1] - p[0]).normalized(); n = u.cross(p[2] - p[0]).normalized(); s = n.cross(u); add('kiremitcati', p, [tuple(range(len(p)))], [((v - p[0]).dot(u) / 2.6, (v - p[0]).dot(s) / 2.6) for v in p])
    rod(a, b, .12, 'kiremit')
    for q in F:
        for e, r in ((q[1], q[2]), (q[0], q[-1])): rod((*e, z), r, .09, 'kiremit', 6)
    return z + h
def chimney(x, y, z, h=1.3): cube(x - .3, y - .25, z, x + .3, y + .25, z + h, 'tugla'); cube(x - .38, y - .33, z + h, x + .38, y + .33, z + h + .1, 'mermer'); rod((x, y, z + h), (x, y, z + h + .35), .11, 'kiremit')
def cloth(x0, y0, x1, y1, z, n=6):
    """A washing line with clothes."""
    a, b = Vector((x0, y0, z)), Vector((x1, y1, z)); L = (b - a).length; u = (b - a) / L; w = Vector((-u.y, u.x, 0)); sag = lambda t: -.045 * L * 4 * t * (1 - t) * .5
    q = [a + u * L * i / 16 + Vector((0, 0, sag(i / 16))) for i in range(17)]
    for i in range(16): rod(q[i], q[i + 1], .012, 'ip', 5)
    for i in range(n):
        t = (i + .7) / (n + .4); s = R.choice([.55, .7, .8]); h = R.choice([.7, .9, 1.1]); c = R.choice(['t_kirmizi', 't_beyaz', 't_mavi', 't_sari', 't_beyaz', 't_yesil']); shirt = R.random() < .5; ph = R.random() * 6; o = a + u * L * t + Vector((0, 0, sag(t)))
        def P(s_, h_): return o + u * s_ + Vector((0, 0, -h_)) + w * (.07 * math.sin(ph + s_ * 7 + h_ * 3) * h_ + .1 * h_ * h_)
        N = 6; ws = lambda k: s / 2 * (1.55 if shirt and k <= 1 else 1.0)
        v = [P((j / N * 2 - 1) * ws(k), h * k / N) for k in range(N + 1) for j in range(N + 1)]; add(c, v, [(k * 7 + j, k * 7 + j + 1, k * 7 + j + 8, k * 7 + j + 7) for k in range(N) for j in range(N)])
def terrace(x0, y0, x1, y1, z, wall, gaps=()):
    """A flat roof to run on. gaps: (side, from, to) openings in the low wall."""
    cube(x0, y0, z - .02, x1, y1, z + .03, 'teras'); h, t = .55, .2
    for s, lo, hi in (('S', x0, x1), ('N', x0, x1), ('W', y0, y1), ('E', y0, y1)):
        cut = sorted((a, b) for k, a, b in gaps if k == s); at = lo
        for a, b in cut + [(hi, hi)]:
            if a > at:
                for m, z0, z1, o in ((wall, z, z + h, 0), ('mermer', z + h, z + h + .07, .04)): cube(*{'S': (at, y0 - o, z0, a, y0 + t + o, z1), 'N': (at, y1 - t - o, z0, a, y1 + o, z1), 'W': (x0 - o, at, z0, x0 + t + o, a, z1), 'E': (x1 - t - o, at, z0, x1 + o, a, z1)}[s], m)
            at = b
def tank(x, y, z):
    for i in range(4): a = math.pi / 4 + i * math.pi / 2; rod((x + .4 * math.cos(a), y + .4 * math.sin(a), z), (x + .4 * math.cos(a), y + .4 * math.sin(a), z + .8), .03, 'demir', 5)
    rod((x, y, z + .8), (x, y, z + 1.9), .55, 'depo', 20); rod((x, y, z + 1.9), (x, y, z + 2.0), .3, 'depo', 14)
def dish(x, y, z, yaw):
    rod((x, y, z), (x, y, z + .9), .03, 'demir', 6); n = Vector((math.cos(yaw), math.sin(yaw), .55)).normalized(); s = n.orthogonal().normalized(); t = n.cross(s); c = Vector((x, y, z + 1.05)); v = [c - n * .1]
    for k in (.5, 1): v += [c + n * (-.1 + .16 * k * k) + (s * math.cos(i * math.pi / 8) + t * math.sin(i * math.pi / 8)) * .45 * k for i in range(16)]
    add('depo', v, [(0, 1 + i, 1 + (i + 1) % 16) for i in range(16)] + [(1 + i, 17 + i, 17 + (i + 1) % 16, 1 + (i + 1) % 16) for i in range(16)]); rod(c, c + n * .45, .015, 'demir', 5)
def pergola(x0, y0, x1, y1, z):
    for x in (x0, x1):
        for y in (y0, y1): cube(x - .06, y - .06, z, x + .06, y + .06, z + 2.2, 'ahsap')
    for i in range(7): x = x0 + (x1 - x0) * i / 6; cube(x - .04, y0 - .25, z + 2.2, x + .04, y1 + .25, z + 2.3, 'ahsap')
    for i in range(110): ball((R.uniform(x0 - .2, x1 + .2), R.uniform(y0 - .2, y1 + .2), z + 2.35 + R.uniform(-.12, .16)), R.uniform(.1, .22), 'yaprak', 5, .6)
def house(x0, y0, x1, y1, floors, wall, wood, roof='tile', sides='S', ground=None, base='tas', bays_=(), balconies=(), gaps=(), first=3.4, fl=3.0, noground=()):
    z = first + (floors - 1) * fl; cube(x0, y0, 0, x1, y1, z, wall); cube(x0 - .05, y0 - .05, 0, x1 + .05, y1 + .05, .55, base)
    for k in range(1, floors): q = first + (k - 1) * fl; cube(x0 - .06, y0 - .06, q - .08, x1 + .06, y1 + .06, q + .06, 'mermer')
    fs = dict(S=Face(x0, y0, 'S', x1 - x0), N=Face(x1, y1, 'N', x1 - x0), E=Face(x1, y0, 'E', y1 - y0), W=Face(x0, y1, 'W', y1 - y0))
    for s in sides:
        f = fs[s]; n = max(1, int(f.w / 2.35)); st = f.w / n
        for x in (0, f.w): f.box(x - .12, .55, 0, x + .12, z - .01, .045, 'mermer')
        for k in range(1, floors):
            q = first + (k - 1) * fl
            for i in range(n):
                a = st * (i + .5)
                if (s, k, i) in bays_ or (s, k, i - 1) in bays_: continue
                if (s, k, i) in balconies: balcony(f, a, q + .06, wood, min(2.6, st)); continue
                window(f, a, q + .85, wood)
            for (ss, kk, i) in bays_:
                if ss == s and kk == k: bay(f, st * (i + 1), q + .1, 2.65, wall, wood, min(3.1, st * 1.7))
        if s not in (ground or {}) and s not in noground:
            dr = R.randrange(n); [door(f, st * (i + .5), wood) if i == dr else window(f, st * (i + .5), 1.1, wood, shutters=False, box=False) for i in range(n)]
        elif ground and s in ground: ground[s](f)
    if roof == 'tile': top = tileroof(x0, y0, x1, y1, z); chimney(x0 + (x1 - x0) * .3, y0 + (y1 - y0) * .6, z + .6, 1.7)
    else: terrace(x0, y0, x1, y1, z, wall, gaps)
    return z, fs
# ---------------------------------------------------------------- ground
cube(-60, -60, -.3, 60, 60, 0, 'parke')
RED, GREEN, BLUE, YEL = ('t_kirmizi', 't_beyaz'), ('t_yesil', 't_beyaz'), ('t_mavi', 't_beyaz'), ('t_sari', 't_beyaz')
for x0, y0, x1, y1 in ((-22.2, 5.3, -4.8, 14.7), (4.8, 5.3, 22.7, 14.7), (-22.2, -14.7, -4.8, -5.3), (4.8, -14.7, 22.7, -5.3), (-60, 18, 60, 60), (-60, -60, 60, -18), (-60, -18, -27, 18), (27, -18, 60, 18)): cube(x0, y0, 0, x1, y1, .12, 'kaldirim')
# ---------------------------------------------------------------- the four blocks inside; every street has two ways out
house(-21, 6.5, -14.2, 13.5, 2, 'gul', 'd_beyaz', sides='SNEW', bays_={('S', 1, 0)}, balconies={('W', 1, 1)}, ground={'S': lambda f: shop(f, .3, 6.5, 'BAKKAL', 'd_yesil', 't_beyaz', GREEN, 'd_yesil', 'Lobster_400Regular', shelves('bakkal'))})
ZB, B_ = house(-11.8, 6.5, -6, 13.5, 2, 'sari', 'd_yesil', 'flat', 'SNEW', ground={'S': lambda f: shop(f, .2, 5.6, 'KUYUMCU', 'lacivert', 'altin', None, 'd_kahve', 'PlayfairDisplay_800ExtraBold', pyramid)}, gaps=[('W', 9.2, 10.8), ('S', -10.6, -9)])
house(6, 6.5, 12.4, 13.5, 2, 'krem', 'd_mavi', 'flat', 'SNEW', ground={'W': lambda f: shop(f, .4, 6.6, 'KAHVEHANE', 'd_kirmizi', 't_beyaz', RED, 'd_kirmizi', 'Lobster_400Regular', shelves('kahve'))}, gaps=[('E', 9.2, 10.8)], balconies={('S', 1, 1)})
house(14.8, 6.5, 21.6, 13.5, 2, 'beyaz', 'd_mavi', sides='SNEW', base='mermer', ground={'S': lambda f: shop(f, .3, 6.5, 'BANKA', 'd_mavi', 't_beyaz', None, 'mermer', 'RussoOne_400Regular')})
house(-21, -13.5, -13.6, -6.5, 2, 'kiremit', 'd_beyaz', 'flat', 'SNEW', gaps=[('E', -10.8, -9.2)], bays_={('N', 1, 1)}, balconies={('W', 1, 1)})
house(-11.2, -13.5, -6, -6.5, 2, 'turkuaz', 'd_beyaz', 'flat', 'SNEW', ground={'N': lambda f: shop(f, .2, 5.0, 'FIRIN', 'd_kahve', 't_beyaz', YEL, 'd_kahve', 'Lobster_400Regular', shelves('ekmek'))}, gaps=[('W', -10.8, -9.2)])
house(6, -13.5, 12.2, -6.5, 1, 'hardal', 'd_yesil', 'flat', 'SNEW', gaps=[('E', -10.8, -9.2)], ground={'N': lambda f: shop(f, .3, 5.9, 'BERBER', 't_beyaz', 't_kirmizi', BLUE, 'd_mavi', 'Lobster_400Regular', shelves('berber'))})
house(14.6, -13.5, 21.6, -6.5, 3, 'mavi', 'd_beyaz', sides='SNEW', bays_={('N', 1, 0), ('N', 2, 0), ('W', 1, 1)}, balconies={('W', 2, 0)})   # Konak
# planks over the alleys, stairs to the roofs
for x0, x1, y, z in ((-14.3, -11.7, 10, ZB), (12.2, 15.0, 10, ZB)):
    for i in range(4): cube(x0 - .5, y - .62 + i * .32, z + .06, x1 + .5, y - .34 + i * .32, z + .13, 'koyuahsap')
def stairs(x, y, dx, dy, z, n=17, wide=1.25, mat='mermer'):
    for i in range(n):
        h = z * (i + 1) / n; a, b = i * .3, (i + 1) * .3
        if dx: cube(min(x + dx * a, x + dx * b), y, 0, max(x + dx * a, x + dx * b), y + wide, h, mat)
        else: cube(x, min(y + dy * a, y + dy * b), 0, x + wide, max(y + dy * a, y + dy * b), h, mat)
stairs(12.3, -14.0, 0, 1, 3.4, 12, 1.2); cube(12.2, -10.4, 0, 13.5, -9.2, 3.4, 'tas')
stairs(-6.0, 14.2, 0, -1, ZB, 20, 1.15, 'tas'); stairs(-22.25, -14.2, 0, 1, ZB, 20, 1.15, 'tas')
# things on the roofs
tank(-7.2, 12.5, ZB); dish(-11.1, 12.7, ZB, -1.2); cloth(-11.2, 7.4, -6.6, 11.6, ZB + 2.0, 5); chimney(-7, 7.6, ZB)
pergola(7.2, 10.7, 11, 12.9, ZB); dish(11.7, 7.3, ZB, -.9); chimney(6.9, 7.4, ZB)
tank(-20, -7.5, ZB); dish(-14.4, -13, ZB, -2.2); cloth(-20.3, -12.6, -15, -12.2, ZB + 1.9, 6); chimney(-17.6, -7.2, ZB); tank(-6.9, -12.6, ZB); cloth(-10.6, -7.2, -6.6, -7.4, ZB + 1.8, 4); dish(-10.6, -12.9, ZB, -1.9)
pergola(7, -12.8, 10.4, -10.6, 3.4); tank(11.3, -7.4, 3.4)
for x, y in ((-20.4, -12.7), (-15.1, -12.9), (-15.1, -7.0), (-20.4, -9.4), (-10.6, -8.6), (-6.7, -9.4)):
    rod((x, y, ZB), (x, y, ZB + 2.05), .035, 'demir', 6) if (x, y) in ((-20.4, -12.7), (-15.1, -12.9)) else None
# washing over the streets
cloth(-9.2, -6.5, -8.6, 6.5, 6.7, 9); cloth(17.8, -5.6, 17.6, 6.5, 6.6, 9); cloth(-6, -8.4, 6, -7.6, 5.4 - 1.6 + .6, 0) if 0 else None
# ---------------------------------------------------------------- the houses around
col = list(WALLS); woods = ['d_beyaz', 'd_yesil', 'd_kahve', 'd_mavi']
def line(side, lo, hi, skip=()):
    x = lo; last = None; i = 0
    while x < hi - 3:
        w = min(R.choice([5.4, 6.2, 7.2]), hi - x); w = hi - x if hi - x - w < 4 else w; c = R.choice([k for k in col if k != last]); last = c; fl = R.choice([2, 3, 3, 4]); wd = R.choice(woods); dp = 8; n = max(1, int(w / 2.35)); by = {(side, 1, 0)} if n > 1 and R.random() < .55 else set(); ba = {(side, R.randrange(1, fl), n - 1)} if R.random() < .6 else set()
        by |= {(side, 2, 0)} if by and fl > 2 and R.random() < .6 else set(); ba -= {(side, k, 1) for (_, k, _i) in by} if n == 2 else set(); f = R.choice(['tile', 'tile', 'flat'])
        a = dict(S=(x, 19.2, x + w, 19.2 + dp), N=(x, -19.2 - dp, x + w, -19.2), W=(28.2, x, 28.2 + dp, x + w), E=(-28.2 - dp, x, -28.2, x + w))[side]; z, _ = house(*a, fl, c, wd, f, side, bays_=by, balconies=ba)
        if f == 'flat': tank((a[0] + a[2]) / 2 + 1, (a[1] + a[3]) / 2, z); dish(a[0] + 1.2, (a[1] + a[3]) / 2 - 1, z, -2)
        x += w; i += 1
line('S', -36, 36); line('N', -36, 36); line('W', 8.2, 19.2); line('W', -19.2, -8.2); line('E', 8.2, 19.2); line('E', -19.2, -8.2)
# ---------------------------------------------------------------- Karakol (east end) and the jail
x0, y0, x1, y1 = 28.2, -2.2, 37, 8.2; z = 6.6; cube(x0, y0, 0, x1, y1, z, 'beyaz'); cube(x0 - .06, y0 - .06, 0, x1, y1 + .06, .9, 'tas'); cube(x0 - .1, y0 - .1, 3.35, x1, y1 + .1, 3.55, 'd_mavi'); cube(x0 - .3, y0 - .3, z, x1 + .3, y1 + .3, z + .25, 'mermer'); terrace(x0, y0, x1, y1, z + .25, 'beyaz')
f = Face(x0, y1, 'W', y1 - y0)
def blinds(f, a, z):
    k = R.uniform(.25, .85); window(f, a, z, 'd_mavi', shutters=False, box=False, lit='camlos'); [f.box(a - .5, z + 1.46 - i * .075, .03, a + .5, z + 1.5 - i * .075, .055, 'depo') for i in range(int(k * 19))]
for a in (1.3, 3.3, 7.1, 9.1): blinds(f, a, 4.3)
for a in (1.5, 8.9): blinds(f, a, 1.35)
f.box(3.2, 0, 0, 7.2, .3, 1.9, 'mermer'); f.box(3.5, 0, 1.9, 6.9, .15, 2.3, 'mermer')
for a in (3.55, 6.85): rod(f.p(a, .3, 1.6), f.p(a, 3.3, 1.6), .17, 'mermer', 16); f.box(a - .25, 3.1, 1.35, a + .25, 3.3, 1.85, 'mermer'); rod(f.p(a, 2.05, 1.85), f.p(a, 2.3, 1.85), .1, 'mavilamba', 12)
f.box(3.1, 3.3, 0, 7.3, 3.95, 2.0, 'd_mavi'); text(f, 'KARAKOL', 5.2, 3.62, 2.01, .62, 't_beyaz', 'RussoOne_400Regular'); f.box(4.1, .3, 0, 6.3, 2.75, .06, 'camlos'); f.box(4.2, 1.2, .06, 6.2, 1.3, .12, 'altin')
for a in (4.1, 5.2, 6.3): f.box(a - .07, .3, .05, a + .07, 2.8, .14, 'd_mavi')
blinds(f, 5.2, 4.3); f.box(4.9, z + .8, .1, 5.5, z + 1.0, .5, 'demir'); ball(f.p(5.05, z + 1.1, .3), .16, 'mavilamba'); ball(f.p(5.35, z + 1.1, .3), .16, 'kirmizilamba')
lamp(f.p(5.2, 2.6, 1.0), WARM, 60, .3); lamp(f.p(3.55, 2.2, 2.2), (.25, .45, 1), 45, .1); lamp(f.p(6.85, 2.2, 2.2), (.25, .45, 1), 45, .1)
# the jail: a stone room open to the street behind bars
jy0, jy1 = -8.2, -2.4; H = 3.5; cube(33, jy0, 0, 33.4, jy1, H, 'tas'); cube(x0, jy0, 0, 33, jy0 + .4, H, 'tas'); cube(x0, jy1 - .3, 0, 33, jy1, H, 'tas'); cube(x0, jy0, .1, 33, jy1, .14, 'beton'); cube(x0 - .35, jy0 - .1, H, 33.6, jy1 + .1, H + .5, 'tas'); cube(x0 - .45, jy0 - .2, H + .5, 33.7, jy1 + .2, H + .65, 'mermer')
g = Face(x0, jy1, 'W', jy1 - jy0); g.box(1.5, H - .12, .3, 4.3, H + .62, .4, 'd_mavi'); text(g, 'HAPİS', 2.9, H + .25, .41, .58, 't_beyaz', 'RussoOne_400Regular')
for a in (.15, 5.65): g.box(a - .3, 0, -.4, a + .3, H, .12, 'tas')
for i in range(33):
    a = .5 + i * .15
    if 2.05 < a < 3.7: continue
    rod(g.p(a, .1, 0), g.p(a, H, 0), .028, 'celik', 7)
for h in (.5, 1.75, 3.0): g.box(.45, h, -.04, 2.05, h + .08, .04, 'celik'); g.box(3.75, h, -.04, 5.35, h + .08, .04, 'celik')
for a in (2.05, 3.72): g.box(a - .07, .1, -.07, a + .07, H, .07, 'demir')
g.box(2.05, 2.75, -.05, 3.72, 2.87, .05, 'demir')
for i in range(10): a = 2.2 + i * .15; rod(g.p(a, .2, .02), g.p(a, 2.7, .02), .028, 'celik', 7); rod(g.p(a, 2.87, 0), g.p(a, H, 0), .028, 'celik', 7)
for h in (.2, 1.3, 2.62): g.box(2.12, h, -.02, 3.65, h + .1, .07, 'demir')
g.box(3.3, 1.12, .05, 3.6, 1.55, .16, 'altin'); g.box(3.42, 1.25, .16, 3.48, 1.38, .17, 'karanlik'); g.box(.6, .5, -4.2, 5.2, .6, -3.6, 'koyuahsap'); lamp((30.4, -5.3, 3.1), (1, .8, .55), 260, .25)
# ---------------------------------------------------------------- Sığınak (west end): an old depot with its shutter half open
x0, y0, y1, z = -28.2, -5.6, 5.0, 5.4; cube(-37, y0, 0, -33, y1, z, 'tugla'); cube(-33, y0, 0, x0, y0 + .4, 3.7, 'tugla'); cube(-33, y1 - .4, 0, x0, y1, 3.7, 'tugla'); cube(-33, y0, 3.7, x0, y1, z, 'tugla'); cube(-33.0, y0, .1, x0, y1, .14, 'beton'); f = Face(x0, y0, 'E', y1 - y0)
f.box(.4, 0, -.4, 2.6, 3.7, 0, 'tugla'); f.box(8.0, 0, -.4, 10.2, 3.7, 0, 'tugla'); f.box(2.6, 2.35, -.2, 8.0, 3.7, -.1, 'kepenk'); f.box(2.6, 2.27, -.24, 8.0, 2.37, -.06, 'demir')
for a in (2.6, 8.0): f.box(a - .1, 0, -.1, a + .1, 3.8, .1, 'demir')
f.box(2.3, 3.7, -.1, 8.3, 4.0, .15, 'koyuahsap'); f.box(2.9, 4.2, 0, 7.7, 5.0, .1, 'koyuahsap'); text(f, 'ESKİ DEPO', 5.3, 4.6, .11, .58, 't_sari', 'SairaStencilOne_400Regular'); tileroof(-37, y0, x0, y1, z, .5, .34)
for a in (1.3, 9.3): f.box(a - .5, 1.2, 0, a + .5, 2.5, .03, 'camlos'); [f.box(a - .5 + i * .2 - .015, 1.2, .03, a - .5 + i * .2 + .015, 2.5, .07, 'demir') for i in range(6)]; f.box(a - .6, 1.1, 0, a + .6, 1.2, .16, 'koyuahsap'); f.box(a - .6, 2.5, 0, a + .6, 2.6, .12, 'koyuahsap')
def sack(x, y, z, s=1.0, open_=True):
    n = 14; pr = [(.0, .0), (.3, .02), (.36, .14), (.35, .34), (.26, .5), (.17, .56), (.2, .63)]; v = [(x + r * s * math.cos(2 * math.pi * i / n) * (1 + .06 * math.sin(i * 2.6)), y + r * s * math.sin(2 * math.pi * i / n), z + h * s) for r, h in pr for i in range(n)]; add('cuval', v, [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(len(pr) - 1) for i in range(n)])
    if open_: [ball((x + R.uniform(-.13, .13) * s, y + R.uniform(-.13, .13) * s, z + (.6 + R.uniform(0, .07)) * s), .06 * s, 'altin', 8, .5) for _ in range(12)]
def heap(x, y, z, r=.5):
    for _ in range(170): a, q = R.random() * 6.28, math.sqrt(R.random()); ball((x + r * q * math.cos(a), y + r * q * math.sin(a), z + .5 * r * (1 - q) + .03), .06, 'altin', 7, .4)
for p in ((-30.4, -1.9), (-30.0, 1.9), (-31, 1.2), (-31.2, -2.6)): sack(*p, .14, 1.25)
heap(-30.8, -.3, .14, .95); lamp((-30.4, -.3, 3.2), WARM, 420, .3); lamp((-28.9, -.3, 2.1), WARM, 60, .2)
# ---------------------------------------------------------------- the square
MODS = {}
def thing(name, p, yaw=0, scale=1.0, only=None):
    if name not in MODS:
        b0 = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f'{D}/mod/{name}/{name}.gltf'); new = [o for o in bpy.data.objects if o not in b0]; MODS[name] = [(o.name, o.data, o.matrix_world.copy()) for o in new if o.type == 'MESH']; [bpy.data.objects.remove(o) for o in new]
    M = Matrix.Translation(p) @ Matrix.Rotation(math.radians(yaw), 4, 'Z') @ Matrix.Scale(scale, 4)
    for n, d, m in MODS[name]:
        if only and not any(k in n for k in only): continue
        o = bpy.data.objects.new('esya', d); o.matrix_world = M @ (Matrix.Translation(-m.translation) @ m if only else m); bpy.context.collection.objects.link(o)
def ring(x, y, r, z0, z1, w, mat, n=28):
    for i in range(n):
        a, b = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n; q = [(x + k * math.cos(t), y + k * math.sin(t), h) for h in (z0, z1) for k, t in ((r - w, a), (r, a), (r, b), (r - w, b))]; add(mat, q, CUBE)
ring(0, 10.5, 1.75, 0, .5, .4, 'mermer'); rod((0, 10.5, .3), (0, 10.5, .44), 1.4, 'toprak', 24); thing('island_tree_02', (.2, 11.6, .35), 30, 2.35)
cx, cy = 0, 3.2   # Çeşme
cube(cx - 1.35, cy - .5, 0, cx + 1.35, cy + .5, 2.7, 'mermer'); cube(cx - 1.6, cy - .75, 2.7, cx + 1.6, cy + .75, 2.85, 'mermer'); tileroof(cx - 1.35, cy - .5, cx + 1.35, cy + .5, 2.85, .4, .6, 'mermer'); f = Face(cx - 1.35, cy - .5, 'S', 2.7)
f.quad([(.55, .8, .01), (2.15, .8, .01)] + [(1.35 + .8 * math.cos(t * math.pi / 10), 1.6 + .75 * math.sin(t * math.pi / 10), .01) for t in range(11)], 'turkuaz'); f.box(.35, 0, 0, 2.35, .6, .75, 'mermer'); f.box(.5, .6, .1, 2.2, .61, .65, 'su'); rod(f.p(1.35, 1.15, 0), f.p(1.35, 1.1, .22), .035, 'altin')
def stall(x, y, colors, fruit, yaw=0):
    M = Matrix.Translation((x, y, 0)) @ Matrix.Rotation(math.radians(yaw), 4, 'Z'); k = {m: len(a[0]) for m, a in G.items()}
    for a in (-1.25, 1.25):
        for b, h in ((-.7, 2.15), (.7, 2.6)): cube(a - .04, b - .04, 0, a + .04, b + .04, h, 'ahsap')
    cube(-1.3, -.75, .72, 1.3, .6, .8, 'ahsap'); cube(-1.25, -.72, .1, 1.25, -.68, .72, 'koyuahsap')
    for i in range(9): x0, x1 = -1.5 + i / 3, -1.5 + (i + 1) / 3; m = colors[i % 2]; add(m, [(x0, -1.05, 2.05), (x1, -1.05, 2.05), (x1, .95, 2.72), (x0, .95, 2.72)], [(0, 1, 2, 3)]); add(m, [(x0, -1.05, 2.05), (x1, -1.05, 2.05), (x1, -1.05, 1.86), ((x0 + x1) / 2, -1.05, 1.8), (x0, -1.05, 1.86)], [(0, 1, 2, 3, 4)])
    for i, c in enumerate(fruit):
        a = -.95 + i * .63
        for m in ((a - .28, -.62, a + .28, -.58), (a - .28, .42, a + .28, .46), (a - .3, -.62, a - .26, .46), (a + .26, -.62, a + .3, .46)): cube(m[0], m[1], .8, m[2], m[3], .98, 'ahsap')
        for u in range(4):
            for v in range(8): ball((a - .19 + u * .127, -.52 + v * .13, .93 + .05 * (v % 2) + .03 * (u % 2)), .072, c, 7)
    for m, a in G.items(): a[0][k.get(m, 0):] = [tuple(M @ Vector(p)) for p in a[0][k.get(m, 0):]]
stall(-3.4, -9.2, RED, ['t_kirmizi', 't_sari', 't_yesil', 't_mor'], 90); stall(3.4, -8.4, GREEN, ['t_sari', 't_kirmizi', 't_kirmizi', 't_yesil'], -90); stall(-3.4, -13, BLUE, ['t_yesil', 't_mor', 't_sari', 't_kirmizi'], 90); stall(3.4, -12.4, YEL, ['t_kirmizi', 't_yesil', 't_sari', 't_mor'], -90)
# lights: lamps, bulbs over the street
for x, y, w in ((-20, 4.6, 0), (-7.0, -4.6, 0), (6.8, 4.6, 0), (9.4, -4.9, 0), (-3.9, -4.9, 0), (25.4, 9.6, 90), (-24.6, -4.9, 90)): thing('street_lamp_01', (x, y, 0), w, 1.0); ball((x, y, 3.32), .1, 'ampul', 10, 1.4); lamp((x, y, 3.05), WARM, 90, .12)
def bulbs(a, b, n=14, sag=.7):
    a, b = Vector(a), Vector(b); q = [a.lerp(b, i / n) - Vector((0, 0, sag * 4 * (i / n) * (1 - i / n))) for i in range(n + 1)]
    for i in range(n): rod(q[i], q[i + 1], .012, 'demir', 5)
    for p in q[1:-1]: ball((p.x, p.y, p.z - .1), .065, 'ampul', 8, 1.2)
bulbs((-6, 6.5, 5.4), (6, -6.5, 3.6)); bulbs((6, 6.5, 5.4), (-6, -6.5, 5.4)); bulbs((-14.2, 6.5, 5.3), (-13.6, -6.5, 5.3)); bulbs((13, 6.5, 5.2), (14.6, -6.5, 5.2))
for i in range(9): ball((-10.6 + i * .9 if i < 0 else 0, 0, -5), .01, 'ampul', 4) if 0 else None
# small things along the way: something to jump over, slide under, hide behind
for x, y in ((4.0, 8.0), (3.9, 10.6), (4.3, 13)):
    thing('outdoor_table_chair_set_01', (x - .2, y, .0), R.uniform(-20, 20), 1)
thing('covered_car', (-17.6, 4.0, 0), 90); thing('covered_car', (10.2, -4.1, 0), -90)
for p, y in (((-12.6, 5.9, .12), 10), ((-12.7, 5.4, .12), 40), ((-12.6, 5.9, .46), 15), ((13.2, -5.9, .12), 5), ((13.8, -6.0, .12), 80), ((13.4, -5.9, .46), 30)): thing('wooden_crate_01', p, y, 1.15)
for p in ((-20.4, 6.0), (-15.0, 5.95), (-10.8, -6.0), (15.3, 5.95), (21.0, 5.95), (6.4, -6.0)): thing('planter_box_01', (*p, .12), 0, 1.1); [ball((p[0] + R.uniform(-.42, .42), p[1] + R.uniform(-.14, .14), .6 + R.uniform(0, .2)), R.uniform(.06, .1), 'yaprak', 6) for _ in range(55)]; [ball((p[0] + R.uniform(-.42, .42), p[1] + R.uniform(-.16, .16), .8 + R.uniform(0, .08)), .05, R.choice(['t_kirmizi', 't_sari', 't_beyaz']), 5) for _ in range(12)]
for p, y in (((-19.4, 6.05, .12), 0), ((-18.9, 6.05, .12), 8), ((-18.4, 6.05, .12), 0)): thing('plastic_crate_03', p, y, 1.25)
for p, y in (((-26.2, 3.2, 0), 30), ((-26.0, -4.4, 0), 100), ((26.8, -9.2, .0), 0)): thing('metal_trash_can', p, y, 1.0, ['metal_trash_can_rust', ] if 0 else None)
for p, y in (((-27.2, 4.2, .12), 20), ((-27.3, 3.6, .12), 70), ((-27.2, 4.0, .62), 40), ((-31.6, 3.2, .14), 0)): thing('wooden_crate_02', p, y, 1.1)
for p in ((-27.4, -4.9, .12), (-27.0, -5.6, .12), (12.9, 5.8, .12)): thing('wine_barrel_01', p, 0, 1.0)
for p, y in (((-2.6, 4.4, 0), 90), ((-2.0, 9, 0), 60), ((2.4, 9.6, 0), 250), ((22.2, 6.0, .12), 90)): thing('painted_wooden_bench', p, y, 1.15)
for p, y in (((-8.7, -9.1, ZB + .03), 140), ((-9.6, -9.6, ZB + .03), 230), ((8.4, 11.6, ZB + .03), 20), ((9.6, 11.9, ZB + .03), 200), ((-17.4, -8.6, ZB + .03), 160)): thing('plastic_monobloc_chair_01', p, y, 1.0)
for p in ((-15.0, -7.1, ZB + .03), (-14.4, -7.1, ZB + .03), (-20.3, -10.2, ZB + .03), (-10.7, -11.4, ZB + .03), (-6.6, -8.4, ZB + .03), (-18.8, -13.0, ZB + .03), (-6.7, 9, ZB + .03), (8, -7.2, 3.43)): cube(p[0] - .22, p[1] - .22, p[2], p[0] + .22, p[1] + .22, p[2] + .36, R.choice(['kiremit', 'd_mavi', 'd_beyaz'])); [ball((p[0] + R.uniform(-.2, .2), p[1] + R.uniform(-.2, .2), p[2] + .42 + R.uniform(0, .38)), R.uniform(.06, .1), 'yaprak', 6) for _ in range(45)]; [ball((p[0] + R.uniform(-.24, .24), p[1] + R.uniform(-.24, .24), p[2] + .7 + R.uniform(0, .15)), .05, R.choice(['t_kirmizi', 't_sari', 't_mor']), 5) for _ in range(8)]
for i in range(9): ball((-3.2 - i * .8 + R.uniform(-.2, .2), .7 + R.uniform(-.25, .25), .035), .075, 'altin', 9, .3)   # coins that fell out of the thief's sack
# far away: the hills of the city and an old stone tower
def far(x, y, z, w, d, h, c): cube(x - w / 2, y - d / 2, z - 14, x + w / 2, y + d / 2, z + h, c); tileroof(x - w / 2, y - d / 2, x + w / 2, y + d / 2, z + h, .3, .5, 'mermer'); [Face(x - w / 2, y - d / 2, 'S', w).box(.8 + i * 1.9, z + 1.2 + k * 2.9, 0, 1.7 + i * 1.9, z + 2.6 + k * 2.9, .05, R.choice(['cam', 'cam', 'camsicak'])) for i in range(int((w - 1) / 1.9)) for k in range(int(h / 2.9))]; [Face(x - w / 2, y + d / 2, 'W', d).box(.8 + i * 1.9, z + 1.2 + k * 2.9, 0, 1.7 + i * 1.9, z + 2.6 + k * 2.9, .05, R.choice(['cam', 'cam', 'camsicak'])) for i in range(int((d - 1) / 1.9)) for k in range(int(h / 2.9))]
for k in range(6):
    for i in range(-9, 10): far(i * 9 + R.uniform(-2, 2) + (k % 2) * 4, 36 + k * 11 + R.uniform(-1.5, 1.5), k * 3.2, R.uniform(6.5, 8.5), 8, R.choice([6, 9, 9, 12]), R.choice(col))
for k in range(6):
    for i in range(-4, 4): far(46 + k * 11 + R.uniform(-1, 1), i * 9 + (k % 2) * 4, k * 3.0, 8, R.uniform(6.5, 8.5), R.choice([6, 9, 12]), R.choice(col)); far(-46 - k * 11 + R.uniform(-1, 1), i * 9 + (k % 2) * 4, k * 1.2, 8, R.uniform(6.5, 8.5), R.choice([5, 6, 9]), R.choice(col))
tx, ty = 62, 40; rod((tx, ty, 0), (tx, ty, 44), 6, 'tas', 28); rod((tx, ty, 44), (tx, ty, 45), 7, 'mermer', 28); rod((tx, ty, 45), (tx, ty, 49), 5.4, 'tas', 28); n = 28; add('d_mavi', [(tx + 6.2 * math.cos(2 * math.pi * i / n), ty + 6.2 * math.sin(2 * math.pi * i / n), 49) for i in range(n)] + [(tx, ty, 60)], [(i, (i + 1) % n, n) for i in range(n)])
for i in range(10): a = i * math.pi / 5; ball((tx + 5.3 * math.cos(a), ty + 5.3 * math.sin(a), 47), .8, 'camsicak', 8)
# ---------------------------------------------------------------- people
def obj(name, v, f, mat, smooth=True):
    me = bpy.data.meshes.new(name); me.from_pydata(v, [], f); me.materials.append(MATS[mat]); me.shade_smooth() if smooth else None; o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); return o
def lathe(p, c, mat, n=28, sx=1.0, sy=1.0): return obj('l', [(c[0] + r * sx * math.cos(2 * math.pi * i / n), c[1] + r * sy * math.sin(2 * math.pi * i / n), c[2] + z) for r, z in p for i in range(n)], [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(len(p) - 1) for i in range(n)], mat)
def cap():   # rest place of the head: the crown is at 1.90 m, the face looks to -y
    c = (0, .012, 1.80); o = [lathe([(.108, 0), (.112, .035), (.111, .04)], c, 'siyah', sy=1.12), lathe([(.111, .04), (.15, .085), (.155, .1), (.13, .125), (.06, .14), (0, .142)], c, 'lacivert', sy=1.1)]
    v = []; n = 14
    for k, (r, z) in enumerate(((.104, .012), (.185, -.022))): v += [(r * math.sin(a) * (.98 if k else 1), .012 - r * math.cos(a) * 1.12, 1.80 + z - (.012 * abs(math.sin(a)) if k else 0)) for a in (math.radians(-66 + 132 * i / n) for i in range(n + 1))]
    b = obj('v', v, [(i, i + 1, n + 2 + i, n + 1 + i) for i in range(n)], 'siyah'); s = b.modifiers.new('s', 'SOLIDIFY'); s.thickness = .006; o.append(b); o.append(obj('r', [(.022 * math.cos(t) * k, -.128 - .006 * (1 - k) * 4, 1.868 + .026 * math.sin(t) * k) for k in (1, .01) for t in (i * math.pi / 6 for i in range(12))], [(i, (i + 1) % 12, 12 + (i + 1) % 12, 12 + i) for i in range(12)], 'altin')); return o
def beanie(): c = (0, .012, 1.795); return [lathe([(.112, 0), (.12, .006), (.122, .04), (.114, .048)], c, 'siyah', sy=1.13), lathe([(.113, .044), (.113, .07), (.098, .108), (.062, .134), (.0, .143)], c, 'siyah', sy=1.13)]
def loot():
    n = 18; pr = [(0, 0), (.15, .015), (.215, .1), (.22, .22), (.17, .34), (.075, .42), (.06, .45), (.1, .52)]; o = [lathe(pr, (.05, .30, 1.02), 'cuval', n)]
    o.append(lathe([(.078, .425), (.082, .44), (.078, .455)], (.05, .30, 1.02), 'd_kahve', n))
    c = bpy.data.curves.new('para', 'FONT'); c.body = '₺'; c.size = .26; c.align_x = 'CENTER'; c.align_y = 'CENTER'; c.extrude = .004; c.font = bpy.data.fonts.load('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', check_existing=True); c.materials.append(MATS['d_kahve']); t = bpy.data.objects.new('para', c); t.location = (.05, .525, 1.2); t.rotation_euler = (math.pi / 2, 0, math.pi); bpy.context.collection.objects.link(t); bpy.context.view_layer.update(); o.append(t); return o
NAVY = (.05, .085, .2)
COP = ['male_top_navy_polo', 'male_bottom_navy_trousers', 'male_shoes_black_oxfords', 'male_hair_black_crop']; COPW = [('female_top_white_blouse', NAVY), 'female_bottom_black_leggings', 'female_shoes_black_runners', 'female_hair_ponytail']; ROB = [('male_top_charcoal_sweater', 'stripes'), 'male_bottom_black_jeans', 'male_shoes_black_runners']; ROBW = [('female_top_grey_turtleneck', 'stripes'), 'female_bottom_black_leggings', 'female_shoes_black_runners', 'female_hair_ponytail']
def cop(clip, t, p, yaw, w=False): person(REPO, 'female' if w else 'male', COPW if w else COP, clip, t, p, yaw, extras=[('Head', cap)])
def thief(clip, t, p, yaw, w=False, bag=True): person(REPO, 'female' if w else 'male', ROBW if w else ROB, clip, t, p, yaw, True, ([] if w else [('Head', beanie)]) + ([('Spine2', loot)] if bag else []))
cop('avatar:Run.f', .12, (5.7, -.75, 0), -92); thief('avatar:Run.f', .4, (.4, .15, 0), -90); cop('avatar:Run.f', .3, (3.2, 2.0, 0), -110, True) if 0 else None; thief('avatar:Run.f', .1, (-5.2, 1.3, 0), -84, True)
thief('dragon:Leap', .3, (-12.4, -9.8, ZB + .8), 90); cop('avatar:Run.f', .2, (-17.7, -10.3, ZB + .03), 92, True); thief('avatar:Run.f', .33, (-8.6, -11.2, ZB + .03), 80, True, False)   # on the roofs
thief('avatar:Think', 1.5, (28.7, -4.0, .14), -80, False, False); thief('avatar:Wave', .25, (28.8, -6.9, .14), -95, True, False); thief('dodgeball:Pass', .32, (26.9, -5.6, .12), 92, False, False); cop('avatar:Run.f', .2, (23.6, 1.6, 0), 60)   # the jail
thief('dodgeball:Pass', .3, (-9.7, 5.55, .12), 172); cop('avatar:Run.f', .28, (-13.2, 3.2, 0), 78, True); ball((-8.9, 6.35, 3.62), .17, 'alarm', 14); lamp((-8.9, 5.9, 3.6), (1, .08, .05), 160, .1)   # the goldsmith's alarm
thief('avatar:Run.f', .15, (-24.4, .9, 0), -84); thief('avatar:Celebrate', 2.2, (-29.6, .9, .14), 70, True, False); cop('dodgeball:Up', .12, (-19.6, -1.6, 0), -90)   # the hiding place
for n_, p in dict(karakol=(30, 3, 8.6), hapis=(29.5, -5.3, 4.8), siginak=(-30, 0, 7.4), kuyumcu=(-9, 6.4, 7.6), bakkal=(-17.6, 6.4, 8.4), banka=(18.2, 6.4, 8.4), konak=(18, -8, 11.6), pazar=(0, -11, 3.4), meydan=(0, 1, 2.6), damlar=(-14, -10, 7.4)).items(): tag(n_, p)
# ---------------------------------------------------------------- into Blender, light
for m, (v, f, uv) in G.items():
    me = bpy.data.meshes.new(m); me.from_pydata(v, [], f); me.uv_layers.new().data.foreach_set('uv', np.array(uv, dtype=np.float32).ravel()); bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free(); me.materials.append(MATS[m]); o = bpy.data.objects.new(m, me); bpy.context.collection.objects.link(o)
    if m in ('altin', 'yaprak', 'cuval', 'ampul') or m.startswith('t_'): me.shade_smooth()
w = bpy.data.worlds.new('w'); scene.world = w; w.use_nodes = True; n, l = w.node_tree.nodes, w.node_tree.links; e = n.new('ShaderNodeTexEnvironment'); e.image = bpy.data.images.load(f'{D}/hdr/{os.environ.get("SKY", "qwantani_sunset_puresky")}.hdr'); mp = n.new('ShaderNodeMapping'); tc = n.new('ShaderNodeTexCoord'); mp.inputs['Rotation'].default_value[2] = math.radians(float(os.environ.get('TURN', 0))); l.new(tc.outputs['Generated'], mp.inputs[0]); l.new(mp.outputs[0], e.inputs[0]); l.new(e.outputs[0], n['Background'].inputs[0]); n['Background'].inputs[1].default_value = 1.0
s = lamp((0, 0, 50), (1, .66, .36), 5.5, kind='SUN'); s.data.angle = math.radians(1.2); az, el = math.radians(212), math.radians(27); d = Vector((math.cos(az) * math.cos(el), math.sin(az) * math.cos(el), math.sin(el))); s.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
c = bpy.data.cameras.new('c'); c.clip_end = 600; o = bpy.data.objects.new('c', c); bpy.context.collection.objects.link(o); scene.camera = o
scene.render.engine = 'CYCLES'; y = scene.cycles; y.device = 'CPU'; y.use_denoising = True; y.max_bounces = 5; y.diffuse_bounces = 3; y.sample_clamp_indirect = 3; y.use_light_tree = True; y.use_adaptive_sampling = True; scene.view_settings.view_transform = 'AgX'; scene.view_settings.look = 'AgX - Medium High Contrast'; scene.view_settings.exposure = .25
os.makedirs(W, exist_ok=True); bpy.ops.wm.save_as_mainfile(filepath=f'{W}/street.blend', compress=False); print('built', sum(len(m[1]) for m in G.values()), 'faces', round(time.time() - t0), 's')
