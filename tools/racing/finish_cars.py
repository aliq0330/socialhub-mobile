"""Car body builder, step 3 (Blender): modelled wheels, brakes and wheel wells, LOD, GLB export and studio pictures.

python3 -I tools/racing/finish_cars.py <id> <work dir> <maps dir> <out dir> <hdr> [glb|look|pic]
The GLB has no pictures: nodes body, body_lod, well, wheel_front, wheel_rear, brake_front, brake_rear (left side).
"""
import bpy, sys, math, json
import numpy as np
from mathutils import Matrix, Vector, Euler

k, W, M, O, HDR, MODE = sys.argv[1:7]
CARS = {
    'vortex_r': dict(front=(-.515, -.102, .148), rear=(.602, -.094, .157), out=.425, wid=.15, length=4.60, style='y', rim=(.32, .33, .35), lip=(.75, .76, .78), cal=(.9, .65, .02), paint=(.62, .012, .012)),
    'aurora_gt': dict(front=(-.539, -.127, .142), rear=(.537, -.127, .143), out=.432, wid=.15, length=4.45, style='ten', rim=(.035, .036, .04), lip=(.12, .12, .13), cal=(.75, .02, .015), paint=(.78, .80, .82)),
    'nomad_x': dict(front=(-.561, -.123, .144), rear=(.529, -.123, .144), out=.418, wid=.17, length=4.50, style='star', rim=(.05, .05, .055), lip=(.85, .85, .86), cal=(.02, .02, .02), paint=(.9, .16, .015)),
    'falcon_s': dict(front=(-.570, -.139, .147), rear=(.550, -.137, .146), out=.405, wid=.14, length=4.80, style='split', rim=(.10, .10, .11), lip=(.45, .46, .48), cal=(.75, .02, .015), paint=(.035, .04, .05)),
    'pulse_e': dict(front=(-.546, -.086, .150), rear=(.617, -.081, .156), out=.43, wid=.145, length=4.60, style='aero', rim=(.06, .065, .07), lip=(.0, .75, .95), cal=(.0, .55, .7), paint=(.62, .66, .70)),
}
c = CARS[k]
bpy.ops.wm.open_mainfile(filepath=f'{W}/{k}.blend')
sc = bpy.context.scene
body = bpy.data.objects['body']


class Mesh:
    def __init__(s): s.v, s.f, s.c, s.sm = [], [], [], []

    def quad(s, idx, col, smooth): s.f.append(idx); s.c.append(col); s.sm.append(smooth)

    def lathe(s, prof, n, cols, smooth=True):
        """Profile of (x, r) around the x axis; the outside is to the left of the profile's direction."""
        b = len(s.v)
        for x, r in prof:
            for i in range(n):
                a = 2 * math.pi * i / n; s.v.append((x, r * math.cos(a), r * math.sin(a)))
        for j in range(len(prof) - 1):
            for i in range(n):
                i2 = (i + 1) % n
                s.quad((b + j * n + i, b + j * n + i2, b + (j + 1) * n + i2, b + (j + 1) * n + i), cols[j] if isinstance(cols, list) else cols, smooth)

    def spoke(s, a0, a1, r0, r1, w0, w1, x0, x1, th, col):
        """Chamfered bar from (r0, angle a0) to (r1, a1), face at x0..x1."""
        b = len(s.v); rows = 5
        for i in range(rows):
            t = i / (rows - 1); r = r0 + (r1 - r0) * t; a = a0 + (a1 - a0) * t; w = w0 + (w1 - w0) * t; x = x0 + (x1 - x0) * t ** 1.6
            for dx, ww in ((-th, w), (-.035, w), (0, w * .55), (0, -w * .55), (-.035, -w), (-th, -w)):
                y, z = r, ww; s.v.append((x + dx, y * math.cos(a) - z * math.sin(a), y * math.sin(a) + z * math.cos(a)))
        for i in range(rows - 1):
            for j in range(5):
                p = b + i * 6 + j; s.quad((p, p + 1, p + 7, p + 6), col, False)

    def object(s, name, mats):
        me = bpy.data.meshes.new(name); me.from_pydata(s.v, [], s.f); me.update()
        o = bpy.data.objects.new(name, me); sc.collection.objects.link(o)
        for m in mats: me.materials.append(m)
        ca = me.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER')
        for p, col, sm in zip(me.polygons, s.c, s.sm):
            p.use_smooth = sm; p.material_index = col[3]
            for li in p.loop_indices: ca.data[li].color = (*col[:3], 1)
        return o


def material(name, rough, metal, emit=0):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree
    b = [n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'][0]; a = nt.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Color'
    nt.links.new(a.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    return m


TYRE, RIM = material('tyre', .82, 0), material('rim', .28, 1)


def wheel(name, wid):
    m = Mesh(); h = wid / 2; n = 44
    T = (.018, .018, .019, 0); T2 = (.03, .03, .031, 0); D = (.012, .012, .013, 0)
    rim, lip = (*c['rim'], 1), (*c['lip'], 1); barrel = tuple(v * .35 for v in c['rim']) + (1,)
    # tyre: shoulder, tread with two grooves, side wall
    m.lathe([(h - .02, .70), (h + .015, .76), (h + .02, .86), (h - .02, .955), (h - .08, .99), (h * .42, 1.0), (h * .40, .985), (h * .30, .985), (h * .28, 1.0), (-h * .28, 1.0), (-h * .3, .985), (-h * .4, .985), (-h * .42, 1.0), (-h + .08, .99), (-h + .02, .95), (-h - .02, .86), (-h, .68)],
            n, [T, T, T2, T, T, D, D, D, T, D, D, D, T, T, T, T])
    m.lathe([(h - .02, .70), (h + .005, .725), (h - .005, .69), (h - .05, .665), (h - .12, .655), (-h, .64)][::1], n, [lip, lip, lip, rim, barrel])
    # back plate, so that nobody looks through the wheel
    m.lathe([(-h * .55, .65), (-h * .55, .0)], n, [(.006, .006, .007, 0)], False)
    x = h - .06; st = c['style']; tau = 2 * math.pi
    if st == 'y':
        for i in range(7):
            a = tau * i / 7
            m.spoke(a, a, .12, .40, .055, .045, x - .10, x - .07, .10, rim)
            for d in (-.2, .2): m.spoke(a, a + d, .36, .675, .035, .03, x - .075, x - .01, .08, rim)
    elif st == 'ten':
        for i in range(10): a = tau * i / 10; m.spoke(a, a, .12, .675, .045, .036, x - .10, x - .01, .09, rim)
    elif st == 'star':
        for i in range(6): a = tau * i / 6; m.spoke(a, a, .10, .66, .10, .062, x - .2, x - .17, .10, rim)
        for i in range(24): a = tau * (i + .5) / 24; m.lathe  # rivets are left out: too small to see
    elif st == 'split':
        for i in range(5):
            a = tau * i / 5
            for d in (-.13, .13): m.spoke(a + d * .7, a + d * 1.35, .13, .675, .05, .045, x - .10, x - .01, .09, rim)
    else:
        for i in range(9): a = tau * i / 9; m.spoke(a, a + .42, .12, .675, .06, .15, x - .06, x - .015, .06, rim)
        m.lathe([(x + .012, .655), (x + .016, .625), (x, .61)], n, [lip, lip])
    m.lathe([(x - .12, .19), (x - .055, .165), (x - .04, .1), (x - .035, .0)], 20, [rim, rim, lip if st != 'aero' else rim])
    for i in range(5):
        a = tau * (i + .5) / 5; b = len(m.v)
        for q in range(6):
            aa = tau * q / 6; m.v.append((x - .03, .125 * math.cos(a) + .018 * math.cos(aa), .125 * math.sin(a) + .018 * math.sin(aa)))
        m.quad(tuple(b + q for q in range(6)), (.3, .3, .32, 1), False)
    return m.object(name, [TYRE, RIM])


def brake(name, wid):
    m = Mesh(); h = wid / 2; st = (.42, .42, .43, 1); cal = (*c['cal'], 0)
    m.lathe([(h * .25, .56), (h * .25, .2)], 36, [st], False)
    b = len(m.v); n = 8
    for i in range(n + 1):
        a = math.radians(150 + 60 * i / n)   # behind the hub
        for x, r in ((h * .1, .35), (h * .52, .37), (h * .55, .58), (h * .1, .61)): m.v.append((x, r * -math.cos(a) * -1, r * math.sin(a)))
    for i in range(n):
        for j in range(3): p = b + i * 4 + j; m.quad((p, p + 1, p + 5, p + 4), cal, False)
    for e in (0, n): m.quad(tuple(b + e * 4 + j for j in range(4)), cal, False)
    return m.object(name, [TYRE, RIM])


def well():
    m = Mesh(); D = (.006, .006, .007, 0)
    for y, z, r in (c['front'], c['rear']):
        for side in (1, -1):
            b = len(m.v); n = 16; R = r * 1.1; x0, x1 = .19, c['out'] - .055
            for i in range(n + 1):
                a = math.radians(-12 + 204 * i / n)
                for x in (x1, x0): m.v.append((side * x, y + R * math.cos(a), z + R * math.sin(a)))
            for i in range(n): m.quad((b + 2 * i, b + 2 * i + 1, b + 2 * i + 3, b + 2 * i + 2), D, True)
            q = len(m.v); m.v.append((side * x0, y, z))
            for i in range(n): m.quad((q, b + 2 * i + 1, b + 2 * i + 3), D, False)
    return m.object('well', [TYRE])


def recalc(o, inside=False):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(inside=inside); bpy.ops.object.mode_set(mode='OBJECT')


yf, zf, rf = c['front']; yr, zr, rr = c['rear']
bb = np.array([v.co[:] for v in body.data.vertices]); scale = c['length'] / (bb[:, 1].max() - bb[:, 1].min())
ground = min(zf - rf, zr - rr); mid = (yf + yr) / 2
wf, wr = wheel('wheel_front', c['wid'] / rf), wheel('wheel_rear', c['wid'] * 1.06 / rr)
bf, br = brake('brake_front', c['wid'] / rf), brake('brake_rear', c['wid'] / rr)
wl = well()
for o in (wf, wr, bf, br): recalc(o)
hub = lambda y, z, r, wd: (c['out'] - wd / 2, y, z)
place = {wf: (yf, zf, rf, c['wid']), bf: (yf, zf, rf, c['wid']), wr: (yr, zr, rr, c['wid'] * 1.06), br: (yr, zr, rr, c['wid'])}
for o, (y, z, r, wd) in place.items():
    o.location = hub(y, z, r, c['wid']); o.scale = (r, r, r)

if MODE == 'glb':
    lod = body.copy(); lod.data = body.data.copy(); lod.name = 'body_lod'; sc.collection.objects.link(lod)
    bpy.ops.object.select_all(action='DESELECT'); lod.select_set(True); bpy.context.view_layer.objects.active = lod
    d = lod.modifiers.new('d', 'DECIMATE'); d.ratio = 5200 / len(lod.data.polygons); bpy.ops.object.modifier_apply(modifier='d')
    T0 = Matrix.Scale(scale, 4) @ Matrix.Translation((0, -mid, -ground))
    for o in (body, lod, wl): o.data.transform(T0); o.data.update()
    for o in place:
        o.data.transform(Matrix.Scale(o.scale[0] * scale, 4)); o.scale = (1, 1, 1); o.location = T0 @ Vector(o.location)
    plain = bpy.data.materials.new('body')
    for o in (body, lod): o.data.materials.clear(); o.data.materials.append(plain)
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(filepath=f'{O}/{k}.glb', export_format='GLB', use_selection=True, export_image_format='NONE', export_yup=True, export_normals=True, export_tangents=False, export_vertex_color='ACTIVE', export_attributes=False, export_animations=False, export_cameras=False, export_lights=False)
    print(k, 'glb', len(body.data.polygons), len(lod.data.polygons), len(wf.data.polygons), 'wheelbase', (yr - yf) * scale, 'r', rf * scale, rr * scale, 'half', bb[:, 0].max() * scale)
    sys.exit()

# pictures ------------------------------------------------------------------------------------------------------------
m = bpy.data.materials.new('b'); m.use_nodes = True; nt = m.node_tree; N = nt.nodes; Lk = nt.links.new
b = [n for n in N if n.type == 'BSDF_PRINCIPLED'][0]
def tex(n, cs='Non-Color'):
    t = N.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(f'{M}/{k}_{n}.' + ('png' if n == 'm' else 'jpg')); t.image.colorspace_settings.name = cs; return t.outputs[0]
sep = N.new('ShaderNodeSeparateColor'); Lk(tex('m'), sep.inputs[0])
mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; col = tex('c', 'sRGB'); Lk(sep.outputs[0], mx.inputs['Factor'])
Lk(col, mx.inputs[6]); mx.inputs[7].default_value = (*c['paint'], 1); Lk(mx.outputs[2], b.inputs['Base Color'])
Lk(sep.outputs[1], b.inputs['Roughness']); Lk(sep.outputs[0], b.inputs['Coat Weight']); b.inputs['Coat Roughness'].default_value = .03
nm = N.new('ShaderNodeNormalMap'); Lk(tex('n'), nm.inputs[1]); Lk(nm.outputs[0], b.inputs['Normal'])
gp = N.new('ShaderNodeNewGeometry'); sx = N.new('ShaderNodeSeparateXYZ'); Lk(gp.outputs['Position'], sx.inputs[0])
back = N.new('ShaderNodeMath'); back.operation = 'GREATER_THAN'; back.inputs[1].default_value = 0; Lk(sx.outputs[1], back.inputs[0])
lamp = N.new('ShaderNodeMix'); lamp.data_type = 'RGBA'; lamp.inputs[6].default_value = (1, 1, 1, 1); lamp.inputs[7].default_value = (1, .02, .015, 1); Lk(back.outputs[0], lamp.inputs['Factor'])
Lk(lamp.outputs[2], b.inputs['Emission Color']); st = N.new('ShaderNodeMath'); st.operation = 'MULTIPLY'; st.inputs[1].default_value = 5; Lk(sep.outputs[2], st.inputs[0]); Lk(st.outputs[0], b.inputs['Emission Strength'])
body.data.materials.clear(); body.data.materials.append(m)
for o in list(place):
    q = o.copy(); sc.collection.objects.link(q); q.location.x *= -1; q.rotation_euler = (0, 0, math.pi)
    if o.name.startswith('brake'): q.rotation_euler = (0, 0, 0); q.scale.x *= -1
sc.render.engine = 'CYCLES'; sc.cycles.use_denoising = True; sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'
w = bpy.data.worlds.new('w2'); sc.world = w; w.use_nodes = True; e = w.node_tree.nodes.new('ShaderNodeTexEnvironment'); e.image = bpy.data.images.load(HDR)
bg = w.node_tree.nodes['Background']; w.node_tree.links.new(e.outputs[0], bg.inputs[0])
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam
def view(az, el, dist, lens, tz=0):
    d = Vector((math.cos(el) * math.sin(az), -math.cos(el) * math.cos(az), math.sin(el))); cam.location = d * dist + Vector((0, 0, tz)); cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler(); cam.data.lens = lens
floor = bpy.data.meshes.new('f'); floor.from_pydata([(-9, -9, ground), (9, -9, ground), (9, 9, ground), (-9, 9, ground)], [], [(0, 1, 2, 3)]); fo = bpy.data.objects.new('f', floor); sc.collection.objects.link(fo)
if MODE == 'look':
    sc.cycles.samples = 10; sc.render.resolution_x = 900; sc.render.resolution_y = 520; sc.render.resolution_percentage = 80
    fm = bpy.data.materials.new('fm'); fm.use_nodes = True; fm.node_tree.nodes['Principled BSDF'].inputs[0].default_value = (.05, .05, .055, 1); floor.materials.append(fm)
    for i, (a, e_) in enumerate(((.62, .16), (math.pi - .6, .2))):
        view(a, e_, 4.2, 70, -.02); sc.render.filepath = f'{O}/L_{k}_{i}.png'; bpy.ops.render.render(write_still=True)
else:
    # The picture of the car menu: transparent, with a soft shadow.
    sc.cycles.samples = 48; sc.render.resolution_x = 760; sc.render.resolution_y = 380; sc.render.film_transparent = True; fo.is_shadow_catcher = True
    bg.inputs[1].default_value = 1.15
    a = bpy.data.objects.new('a', bpy.data.lights.new('a', 'AREA')); a.data.energy = 26; a.data.size = 2.4; a.location = (0, -.2, 1.7); sc.collection.objects.link(a)
    r = bpy.data.objects.new('r', bpy.data.lights.new('r', 'AREA')); r.data.energy = 18; r.data.size = 1; r.data.color = (.35, .6, 1); r.location = (-2, 1.6, .8); r.rotation_euler = (Vector((2, -1.6, -.8))).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(r)
    view(.68, .13, 4.3, 84, -.02); sc.render.image_settings.color_mode = 'RGBA'; sc.render.filepath = f'{W}/{k}_pic.png'; bpy.ops.render.render(write_still=True)
    from PIL import Image
    Image.open(f'{W}/{k}_pic.png').save(f'{O}/{k}.webp', quality=86, method=6)
