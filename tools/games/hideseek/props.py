"""Hangisi Sahte (hideseek): everything that is a model, made light for a phone: the things one can turn into, and the pieces that stand still.
Usage: python props.py <work folder> [--place museum|toyshop] [sheet]   (Blender as a module: bpy; first `fetch.py`)  ->  <work folder>/[<place>/]props/{things,decor}/<id>.npz (v x y z, n, uv, f) and {things,decor}.png
Models: Poly Haven (CC0 1.0), and what is built here. Metres, x right, y up, the front towards +z, standing on the ground with the middle in 0/0.
Every kind keeps the picture its maker painted for it, only smaller: one field of the common picture a material."""
import json, math, sys
from pathlib import Path
import bpy, numpy as np
from mathutils import Matrix, Vector
from PIL import Image, ImageDraw, ImageFilter
W = Path(sys.argv[1]); PH = W / 'ph/models'; AT = sys.argv[sys.argv.index('--place') + 1] if '--place' in sys.argv else 'school'; OUT = (W if AT == 'school' else W / AT) / 'props'; [(OUT / k).mkdir(parents=True, exist_ok=True) for k in ('things', 'decor')]
# id: Poly Haven model, scale, turn in degrees, most triangles, field in the picture (256 or 512), which parts of the file
TH = dict(chair=('SchoolChair_01', 1, 0, 1100, 512), desk=('SchoolDesk_01', 1, 180, 900, 512), trashcan=('metal_trash_can', .92, 0, 900, 512, ['metal_trash_can', 'metal_trash_can_handle_left', 'metal_trash_can_handle_right']), labstool=('metal_stool_01', 1, 0, 900, 256), stool=('metal_stool_02', 1.25, 0, 900, 256),
          woodstool=('wooden_stool_01', 1.25, 0, 800, 256), chalkboard=('standing_chalkboard_01', 1, 0, 600, 256), carton=('cardboard_box_01', 1.3, 0, 500, 512), greenchair=('GreenChair_01', 1, 0, 1300, 512), wetfloor=('WetFloorSign_01', 1.15, 0, 228, 256), extinguisher=('korean_fire_extinguisher_01', 1.2, 0, 1100, 256),
          trashbag=('trashbag', 1.15, 0, 700, 256), bigclock=('vintage_grandfather_clock_01', .96, 0, 1000, 512), barrel=('barrel_03', 1, 0, 700, 256), armchair=('ArmChair_01', 1, 0, 1500, 512), plasticchair=('plastic_monobloc_chair_01', 1, 0, 900, 256), shelf=('painted_wooden_shelves', 1, 0, 524, 256),
          plant=('potted_plant_04', 3.4, 0, 1300, 256), bucket=('wooden_bucket_01', .8, 0, 800, 256), suitcase=('vintage_suitcase', 1, 0, 900, 256, ['vintage_suitcase_01_bottom', 'vintage_suitcase_01_clasp', 'vintage_suitcase_01_handle', 'vintage_suitcase_01_top']))
DE = {'office-desk': ('metal_office_desk', .85, 180, 900, 256), 'bookcase': ('wooden_bookshelf_worn', 1, 0, 1000, 512), 'laptop': ('classic_laptop', .9, 0, 700, 256), 'chemistry': ('chemistry_set', 1, 0, 2600, 256), 'microscope': ('industrial_microscope', 1, 0, 1100, 256, ['industrial_microscope']),
      'television-old': ('television_02', 1, 0, 500, 256), 'encyclopedia': ('book_encyclopedia_set_01', 1, 0, 900, 256), 'fire-alarm': ('fire_alarm', 1.4, 0, 250, 256), 'camera-eye': ('security_camera_01', 1, 0, 600, 256), 'clock': ('wall_clock', 1.35, 0, 500, 256), 'sofa': ('Sofa_01', 1, 0, 1700, 512), 'bench': ('WoodenTable_01', .89, 0, 700, 256),
      'rack': ('worn_metal_rack', 1, 0, 800, 256), 'broom': ('plastic_broom', 1, 0, 500, 256), 'stove': ('electric_stove', 1, 0, 1100, 256), 'cabinet': ('painted_wooden_cabinet', 1, 0, 900, 256), 'old-drawers': ('vintage_wooden_drawer_01', .76, 0, 1200, 256), 'boombox': ('boombox', 1, 0, 700, 256), 'jerrycan': ('plastic_jerrycan', 1, 0, 400, 256), 'box': ('cardboard_box_01', 1, 0, 300, 256), 'dartboard': ('dartboard', 1, 0, 200, 256)}

class Atlas:
    """A square picture in fields of 256."""
    def __init__(s, size): s.n = size // 256; s.im = Image.new('RGB', (size, size), (90, 88, 86)); s.free = np.ones((s.n, s.n), bool); s.size = size
    def put(s, pic, size):
        k = size // 256
        for r in range(s.n - k + 1):
            for c in range(s.n - k + 1):
                if s.free[r:r + k, c:c + k].all():
                    s.free[r:r + k, c:c + k] = False; s.im.paste(pic.resize((size, size), Image.LANCZOS), (c * 256, r * 256)); return (c / s.n, r / s.n, k / s.n)
        raise SystemExit('the picture is full')
def painted(folder, mat, doc):
    """The colour of a material, with the shade that its maker worked out for the corners."""
    pb = mat['pbrMetallicRoughness']; pic = lambda t: Image.open(folder / doc['images'][doc['textures'][t['index']]['source']]['uri'])
    if 'baseColorTexture' not in pb: return Image.new('RGB', (64, 64), tuple(int(max(0, c) ** (1 / 2.2) * 255) for c in pb.get('baseColorFactor', (.05, .05, .06, 1))[:3]))
    c = np.asarray(pic(pb['baseColorTexture']).convert('RGB').resize((512, 512), Image.LANCZOS), np.float32) / 255
    if 'metallicRoughnessTexture' in pb:
        a = np.asarray(pic(pb['metallicRoughnessTexture']).convert('RGB').resize((512, 512), Image.LANCZOS), np.float32) / 255; c = c * (.45 + .55 * a[..., :1]) * (1 + .12 * a[..., 2:3])
    return Image.fromarray((np.clip(c, 0, 1) * 255).astype(np.uint8))
def clean():
    for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
def read(ob, fields):
    """Numbers of a mesh: a point a corner, equal ones shared."""
    me = ob.data; me.calc_loop_triangles(); n = len(me.loops); idx = np.empty(n, int); me.loops.foreach_get('vertex_index', idx); co = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)[idx]
    uv = np.zeros(n * 2); me.uv_layers.active.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2); nv = np.empty(n * 3); me.corner_normals.foreach_get('vector', nv); nv = nv.reshape(-1, 3); mi = np.empty(n, int)
    for p in me.polygons: mi[p.loop_start:p.loop_start + p.loop_total] = p.material_index
    if fields is not None:
        u, v = np.clip(uv[:, 0], .004, .996), np.clip(1 - uv[:, 1], .004, .996); F = np.array(fields)[mi]; uv = np.stack([F[:, 0] + u * F[:, 2], F[:, 1] + v * F[:, 2]], 1)
    rows = np.concatenate([co[:, [0, 2]], -co[:, 1:2], nv[:, [0, 2]], -nv[:, 1:2], uv], 1); key = np.round(rows * np.array([3000] * 3 + [40] * 3 + [8192] * 2)).astype(np.int64); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    t = np.empty(len(me.loop_triangles) * 3, int); me.loop_triangles.foreach_get('loops', t); return rows[first], inv.ravel()[t]
def fewer(ob, most):
    n = sum(len(p.vertices) - 2 for p in ob.data.polygons)
    if ob.data.shape_keys: ob.shape_key_clear()
    if n > most: m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = most / n; bpy.context.view_layer.objects.active = ob; bpy.ops.object.modifier_apply(modifier='d')
def model(name, scale, turn, most, size, parts=None, atlas=None):
    clean(); folder = PH / name; doc = json.loads((folder / f'{name}.gltf').read_text()); bpy.ops.import_scene.gltf(filepath=str(folder / f'{name}.gltf')); obs = [o for o in bpy.context.selected_objects if o.type == 'MESH' and (not parts or o.name.split('.')[0] in parts)]
    bpy.context.view_layer.update()
    where = [o.matrix_world.copy() for o in obs]
    for o, m in zip(obs, where): o.data = o.data.copy(); o.data.transform(m); o.parent = None; o.matrix_world = Matrix()
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in obs]; bpy.context.view_layer.objects.active = obs[0]; bpy.ops.object.join(); ob = bpy.context.view_layer.objects.active
    # panes of glass would hide what is behind them
    pane = [i for i, m in enumerate(ob.material_slots) if 'glass' in m.material.name and 'chemistry' not in m.material.name]
    if pane:
        import bmesh
        bm = bmesh.new(); bm.from_mesh(ob.data); bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index in pane], context='FACES'); bm.to_mesh(ob.data); bm.free()
    fewer(ob, most); bpy.ops.object.shade_smooth_by_angle(angle=math.radians(42)); C = np.array([v.co[:] for v in ob.data.vertices]); lo, hi = C.min(0), C.max(0); ob.data.transform(Matrix.Rotation(math.radians(turn), 4, 'Z') @ Matrix.Scale(scale, 4) @ Matrix.Translation((-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, -lo[2])))
    mats = {m['name']: m for m in doc['materials']}; fields = []; seen = {}
    for s in ob.material_slots:
        k = s.material.name.split('.')[0] if s.material.name not in mats else s.material.name; dark = mats[k].get('alphaMode') == 'BLEND' and 'glass' in k
        if k not in seen: seen[k] = atlas.put(painted(folder, mats[k], doc), size if not dark and len(seen) == 0 else 256) if not dark or 'chemistry' in k else None
        fields.append(seen[k])
    fields = [f or next(x for x in fields if x) for f in fields]; uv_ = [u for d in ob.data.uv_layers.active.data for u in d.uv]; out = [u for u in uv_ if u < -.02 or u > 1.02]
    if out: print(name, 'corners outside its picture:', len(out) // 2, 'of', len(uv_) // 2)
    return read(ob, fields)

# ------------------------------------------------------------------ built here
SW = {}
def swatches(atlas):
    """Colours for the pieces built here: small fields with a little life in them, and four real surfaces."""
    im = Image.new('RGB', (512, 512)); names = ['bone', 'boneDark', 'red', 'chrome', 'white', 'blue', 'aqua', 'black', 'orange', 'leather', 'skin', 'gold', 'WOOD', 'PLY', 'STEEL', 'cream']; tone = dict(bone='#d9cfb4', boneDark='#8f8468', red='#a32222', chrome='#b9bfc6', white='#dcdcd6', blue='#27599c', aqua='#7fc4dd', black='#17181b', orange='#d9571e', leather='#6d3f28', skin='#e2d8c0', gold='#c39a45', cream='#e8dfc8')
    pics = dict(WOOD='wood_table_worn', PLY='plywood', STEEL='blue_metal_plate'); rg = np.random.default_rng(3)
    for i, n in enumerate(names):
        r, c = divmod(i, 4)
        if n in pics: p = Image.open(W / f'ph/textures/{pics[n]}.jpg').convert('RGB').resize((128, 128))
        else: base = np.array([int(tone[n][k:k + 2], 16) for k in (1, 3, 5)], np.float32); g = Image.fromarray((rg.random((16, 16)) * 255).astype(np.uint8)).resize((128, 128), Image.BICUBIC); p = Image.fromarray(np.clip(base * (.95 + .1 * np.asarray(g, np.float32)[..., None] / 255), 0, 255).astype(np.uint8))
        im.paste(p, (c * 128, r * 128)); SW[n] = (c, r)
    x, y, k = atlas.put(im, 512)
    for n, (c, r) in SW.items(): SW[n] = (x + c * k / 4, y + r * k / 4, k / 4)
def shape(prof, n, sw, at=(0, 0, 0), rx=0., rz=0., squash=(1, 1, 1)):
    v, uv, f = [], [], []; k = len(prof); L = np.cumsum([0] + [math.dist(prof[i], prof[i + 1]) for i in range(k - 1)]); L = L / max(L[-1], 1e-6)
    for i in range(n + 1):
        a = i / n * math.tau
        for j, (r, y) in enumerate(prof): v.append((math.sin(a) * r * squash[0], y * squash[1], math.cos(a) * r * squash[2])); uv.append((.06 + .88 * abs(i / n * 2 % 2 - 1), .06 + .88 * (1 - L[j])))
    for i in range(n):
        for j in range(k - 1): f.append((i * k + j, (i + 1) * k + j, (i + 1) * k + j + 1, i * k + j + 1))
    v = np.array(v); cx, sx, cz, sz = math.cos(rx), math.sin(rx), math.cos(rz), math.sin(rz); v = v @ np.array([[1, 0, 0], [0, cx, sx], [0, -sx, cx]]) @ np.array([[cz, sz, 0], [-sz, cz, 0], [0, 0, 1]]); return v + np.array(at), np.array(uv), f, sw
def sphere(r, sw, at=(0, 0, 0), squash=(1, 1, 1), n=12, **k): m = max(4, n // 2); return shape([(r * math.sin(math.pi * j / m), -r * math.cos(math.pi * j / m)) for j in range(m + 1)], n, sw, at, squash=squash, **k)
def rod(a, b, r, sw, n=6, r2=None):
    a, b = np.array(a, float), np.array(b, float); d = b - a; l = np.linalg.norm(d); d /= l; o = np.cross(d, (0, 0, 1) if abs(d[2]) < .9 else (1, 0, 0)); o /= np.linalg.norm(o); p = np.cross(d, o); v, uv, f = [], [], []
    for i in range(n + 1):
        t = i / n * math.tau; q = o * math.cos(t) + p * math.sin(t); v += [a + q * r, b + q * (r2 or r)]; uv += [(.1 + .8 * abs(i / n * 2 % 2 - 1), .9), (.1 + .8 * abs(i / n * 2 % 2 - 1), .1)]
    for i in range(n): f.append((i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2))
    return np.array(v), np.array(uv), f, sw
def block(x0, y0, z0, x1, y1, z1, sw, top=0., front=None):
    """A box, narrower at the top by `top`; `front` = another field for the side towards +z."""
    P = [(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1), (x0 + top, y1, z0 + top), (x1 - top, y1, z0 + top), (x1 - top, y1, z1 - top), (x0 + top, y1, z1 - top)]; out = []
    for q, w in (((3, 2, 6, 7), front or sw), ((1, 0, 4, 5), sw), ((0, 3, 7, 4), sw), ((2, 1, 5, 6), sw), ((7, 6, 5, 4), sw), ((0, 1, 2, 3), sw)): out.append((np.array([P[i] for i in q], float), np.array([(.02, .98), (.98, .98), (.98, .02), (.02, .02)]), [(0, 1, 2, 3)], w))
    return out
def built(parts):
    """The parts as one thing."""
    clean(); V, F, UV, o = [], [], [], 0
    for v, uv, f, sw in parts:
        if isinstance(sw, str): sw = SW[sw]
        sx = sw[2]; sy = sw[3] if len(sw) > 3 else sw[2]; V.append(v); UV.append(np.stack([sw[0] + (.03 + .94 * uv[:, 0]) * sx, sw[1] + (.03 + .94 * uv[:, 1]) * sy], 1)); F += [tuple(int(k) + o for k in q) for q in f]; o += len(v)
    V, UV = np.concatenate(V), np.concatenate(UV); me = bpy.data.meshes.new('b'); me.from_pydata(np.stack([V[:, 0], -V[:, 2], V[:, 1]], 1).tolist(), [], F); idx = np.empty(len(me.loops), int); me.loops.foreach_get('vertex_index', idx); me.uv_layers.new(name='UVMap').data.foreach_set('uv', UV[idx].ravel())
    ob = bpy.data.objects.new('b', me); bpy.context.scene.collection.objects.link(ob); bpy.context.view_layer.objects.active = ob; ob.select_set(True); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=.0004); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT'); bpy.ops.object.shade_smooth_by_angle(angle=math.radians(42)); return read(ob, None)
def skeleton():
    b, d = 'bone', 'boneDark'; P = [shape([(0, 0), (.2, 0), (.2, .025), (.03, .04), (0, .04)], 12, 'black'), rod((0, .03, -.06), (0, 1.5, -.06), .012, 'chrome')]
    P += [sphere(.095, b, (0, 1.665, .0), (.86, 1.08, 1.05), 14), *block(-.045, 1.545, .02, .045, 1.6, .085, b), sphere(.026, 'black', (-.036, 1.66, .078), n=8), sphere(.026, 'black', (.036, 1.66, .078), n=8), sphere(.013, 'black', (0, 1.618, .092), (1, 1.4, 1), 6), *[z for x in (-.03, -.015, 0, .015, .03) for z in block(x - .002, 1.565, .083, x + .002, 1.59, .088, 'black')]]
    P += [rod((0, y, -.035), (0, y + .045, -.035), .022, b if i % 2 else d, 6) for i, y in enumerate(np.arange(.98, 1.54, .047))]
    for i in range(8):
        y, w = 1.42 - i * .045, .088 + .05 * math.sin((i + 1.4) / 9 * math.pi); pts = [(math.sin(a) * w, y - .035 * (1 - math.cos(a)) / 2 - (.02 if i > 5 else 0), -.035 + (1 - math.cos(a)) * .062) for a in np.linspace(.12, math.pi - (.12 if i < 6 else .9), 6)]
        for s in (-1, 1): P += [rod((p[0] * s, p[1], p[2]), (q[0] * s, q[1], q[2]), .0085, b, 4) for p, q in zip(pts, pts[1:])]
    P += [*block(-.018, 1.17, .08, .018, 1.42, .094, b), shape([(.03, 0), (.115, .05), (.13, .12), (.09, .13), (.04, .06)], 12, b, (0, .87, -.02), squash=(1.05, 1, .7))]
    for s in (-1, 1):
        P += [rod((.0, 1.46, .02), (s * .175, 1.45, -.01), .011, b, 5), *block(min(s * .06, s * .15), 1.28, -.075, max(s * .06, s * .15), 1.42, -.06, b, .01), sphere(.028, b, (s * .185, 1.435, -.01), n=8), rod((s * .185, 1.43, -.01), (s * .215, 1.13, .0), .014, b, 5, .012), sphere(.02, b, (s * .216, 1.12, 0), n=6)]
        P += [rod((s * .21, 1.12, -.008), (s * .225, .87, .05), .009, b, 4), rod((s * .228, 1.12, .008), (s * .245, .87, .06), .008, b, 4), sphere(.022, b, (s * .235, .85, .056), (1, 1, .7), 6)]
        P += [rod((s * (.215 + k * .013), .84, .058), (s * (.212 + k * .016), .74 + abs(k - 1.5) * .012, .07), .006, b, 4) for k in range(4)]
        P += [sphere(.03, b, (s * .1, .93, -.01), n=8), rod((s * .105, .92, -.01), (s * .09, .5, .01), .019, b, 6, .015), sphere(.029, b, (s * .09, .485, .01), n=8), rod((s * .084, .475, .008), (s * .084, .09, -.01), .015, b, 5, .011), rod((s * .106, .46, -.004), (s * .1, .09, -.015), .008, b, 4), *block(s * .09 - .03, .045, -.05, s * .09 + .03, .085, .13, b, .012)]
    return P
def globe(atlas):
    geo = json.loads((W / 'land.json').read_text()); im = Image.new('RGB', (1024, 1024), '#3f7ea6'); g = ImageDraw.Draw(im); tone = {'Africa': '#c9a24d', 'Europe': '#b8785a', 'Asia': '#cfb765', 'North America': '#7f9c5a', 'South America': '#a0b05e', 'Oceania': '#b98a4e', 'Antarctica': '#dfe2dc'}
    for q in geo['features']:
        c = q['geometry']['coordinates']; col = tone.get(q['properties'].get('CONTINENT'), '#c9b27a')
        for poly in (c if q['geometry']['type'] == 'MultiPolygon' else [c]): p = [((x + 180) / 360 * 1024, (90 - y) / 180 * 1024) for x, y in poly[0]]; g.polygon(p, fill=col); g.line(p + p[:1], fill=col, width=3)
    for i in range(1, 12): g.line([(i * 85.3, 0), (i * 85.3, 1024)], fill='#6d9db5', width=1)
    for i in range(1, 6): g.line([(0, i * 170.6), (1024, i * 170.6)], fill='#6d9db5', width=1)
    im.save(W / 'world.png'); f = atlas.put(im.filter(ImageFilter.GaussianBlur(.7)), 512); R, y = .235, .82; n, m = 22, 12; v, uv, fc = [], [], []
    for i in range(n + 1):
        for j in range(m + 1): a, h = i / n * math.tau, j / m * math.pi; v.append((math.sin(a) * math.sin(h) * R, math.cos(h) * R, math.cos(a) * math.sin(h) * R)); uv.append((i / n, j / m))
    for i in range(n):
        for j in range(m): q = m + 1; fc.append((i * q + j, i * q + j + 1, (i + 1) * q + j + 1, (i + 1) * q + j))
    t = .41; v = np.array(v) @ np.array([[math.cos(t), math.sin(t), 0], [-math.sin(t), math.cos(t), 0], [0, 0, 1]]) + np.array([0, y, 0]); P = [(v, np.array(uv), fc, f), shape([(0, 0), (.21, 0), (.22, .03), (.06, .07), (.03, .14), (.045, .26), (.025, .4), (.03, .52), (0, .53)], 14, 'WOOD')]
    ring = [(math.sin(a) * .262, y + math.cos(a) * .262, 0) for a in np.linspace(t - .1, t + math.pi + .1, 15)]; return P + [rod(p, q, .011, 'gold', 5) for p, q in zip(ring, ring[1:])]
def locker_front():
    im = Image.new('RGB', (512, 512), '#4d6a70'); g = ImageDraw.Draw(im); steel = np.asarray(Image.open(W / 'ph/textures/blue_metal_plate.jpg').convert('L').resize((512, 512)), np.float32); g.rectangle((14, 8, 498, 504), outline='#2f4348', width=7); g.rectangle((24, 18, 488, 494), outline='#6d8a8f', width=3)
    for y0 in (56, 398):
        for k in range(5): g.rectangle((150, y0 + k * 11, 362, y0 + k * 11 + 4), fill='#1f2d31')
    g.rectangle((404, 236, 438, 296), fill='#aab4b8'); g.rectangle((412, 246, 430, 286), fill='#3c464a'); g.rectangle((196, 140, 316, 176), fill='#d8d2c0'); a = np.asarray(im, np.float32) * (.72 + .6 * steel / 255 * (1 if steel.mean() < 1 else 60 / steel.mean()))[..., None] ; return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
def own(kind, atlas):
    if AT != 'school' and kind in OWN: return OWN[kind]()
    if kind == 'skeleton': return skeleton()
    if kind == 'globe': return globe(atlas)
    if kind == 'locker': pic = locker_front(); pic.save(W / 'locker.png'); f = atlas.put(pic, 512); side = (f[0] + f[2] * .06, f[1] + f[2] * .46, f[2] * .2); return [*block(-.24, .06, -.23, .24, 1.85, .23, side, front=f), *block(-.22, 0, -.21, .22, .07, .2, 'black')]
    if kind == 'gymball': return [sphere(.32, 'blue', (0, .315, 0), n=22), *[shape([(.322 * math.sin(h), .322 * -math.cos(h)), (.325 * math.sin(h + .03), .325 * -math.cos(h + .03)), (.322 * math.sin(h + .06), .322 * -math.cos(h + .06))], 22, 'blue', (0, .315, 0)) for h in np.arange(.6, 2.6, .28)]]
    if kind == 'cone': return [*block(-.2, 0, -.2, .2, .04, .2, 'orange'), *[shape([(a, y0), (b, y1)], 18, c) for a, y0, b, y1, c in ((.155, .04, .115, .26, 'orange'), (.115, .26, .088, .4, 'white'), (.088, .4, .07, .5, 'orange'), (.07, .5, .052, .59, 'white'), (.052, .59, .032, .69, 'orange'))], shape([(.032, .69), (.022, .7), (0, .69)], 18, 'orange')]
    if kind == 'vault':
        P = []
        for i in range(4): a, b = .40 - i * .028, .40 - (i + 1) * .028; y = i * .2; P += block(-a - .1, y + .012, -a * .72, a + .1, y + .195, a * .72, 'PLY' if i % 2 else 'WOOD', .026)
        for s in (-1, 1): P += block(-.09, .33, s * .245 - .004, .09, .37, s * .245 + .004, 'black')
        return P + [*block(-.4, .8, -.235, .4, .93, .235, 'leather', .03), *block(-.36, .93, -.2, .36, .975, .2, 'leather', .05)]
    if kind == 'cooler': return [*block(-.17, 0, -.17, .17, .92, .17, 'white', .008), *block(-.15, .52, .162, .15, .78, .172, 'black'), *block(-.08, .6, .17, -.03, .65, .21, 'red'), *block(.03, .6, .17, .08, .65, .21, 'blue'), *block(-.13, .47, .16, .13, .5, .24, 'chrome'), shape([(.05, .9), (.06, .95), (.145, 1.0), (.15, 1.1), (.142, 1.12), (.15, 1.14), (.15, 1.27), (.13, 1.315), (0, 1.32)], 16, 'aqua')]
    if kind == 'drum':
        P = [shape([(.3, .16), (.305, .17), (.305, .62), (.3, .63)], 24, 'red'), shape([(.29, .655), (0, .66)], 24, 'cream'), *[shape([(.303, y), (.32, y + .004), (.32, y + .034), (.29, y + .04)], 24, 'chrome') for y in (.14, .62)]]
        for i in range(6): a = i / 6 * math.tau; s, c = math.sin(a) * .325, math.cos(a) * .325; P.append(rod((s, .17, c), (s, .64, c), .008, 'chrome', 4))
        return P + [rod((math.sin(a) * .325, 0, math.cos(a) * .325), (math.sin(a) * .325, .34, math.cos(a) * .325), .012, 'chrome', 5) for a in (.5, 2.6, 4.7)]
def shaded(v, f):
    """Corners and folds lie in the shade: for every point, how much of the open it sees (a few rays upwards and sideways, the ground below counts)."""
    from mathutils.bvhtree import BVHTree
    P = [Vector(p) for p in v[:, :3]]; tree = BVHTree.FromPolygons(P, f.reshape(-1, 3).tolist()); rg = np.random.default_rng(2); D = rg.normal(size=(40, 3)); D /= np.linalg.norm(D, axis=1)[:, None]; out = np.ones(len(v)); far = .45 * max(np.ptp(v[:, :3], 0))
    for i, p in enumerate(P):
        n_ = Vector(v[i, 3:6]); hit = all_ = 0
        for d in D:
            d = Vector(d); k = d.dot(n_)
            if k < .12: continue
            all_ += k; q = tree.ray_cast(p + n_ * .006, d, far)
            if q[0] is not None: hit += k * (1 - q[3] / far)
        out[i] = 1 - .82 * hit / max(all_, 1e-6)
    # equal places alike, so that no seam shows
    key = np.round(v[:, :3] * 1500).astype(int); _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.ravel(); return (np.bincount(inv, out) / np.bincount(inv))[inv]
def shifted(m, dy=0., s=1., t=(0, 0)): v, f = m; v = v.copy(); v[:, :3] *= s; v[:, 1] += dy; v[:, 0] += t[0]; v[:, 2] += t[1]; return v, f
def both(*ms): V, F, o = [], [], 0; [(V.append(v), F.append(f + sum(len(x) for x in V[:-1]))) for v, f in ms]; return np.concatenate(V), np.concatenate(F)

ORDER = ['chair', 'desk', 'trashcan', 'labstool', 'stool', 'woodstool', 'chalkboard', 'carton', 'greenchair', 'wetfloor', 'extinguisher', 'crates', 'trashbag', 'bust', 'bigclock', 'tvset', 'barrel', 'suitcase', 'armchair', 'plasticchair', 'shelf', 'plant', 'bucket', 'locker', 'skeleton', 'globe', 'gymball', 'cone', 'vault', 'cooler', 'drum']
if AT != 'school': exec(compile((Path(__file__).parent / f'things_{AT}.py').read_text(), f'things_{AT}.py', 'exec'), globals())
if 'sheet' in sys.argv:
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; n = 0; made = {g: {p.stem: (np.load(p)['v'], np.load(p)['f']) for p in sorted((OUT / g).glob('*.npz'))} for g in ('things', 'decor')}
    def mat(p): m = bpy.data.materials.new('m'); m.use_nodes = True; t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(str(p)); m.node_tree.links.new(t.outputs[0], m.node_tree.nodes['Principled BSDF'].inputs[0]); return m
    for g, all_ in made.items():
        if not all_: continue
        m = mat(OUT / f'{g}.png')
        for k in (ORDER if g == 'things' else all_):
            v, f = all_[k]; me = bpy.data.meshes.new(k); me.from_pydata(np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1).tolist(), [], f.reshape(-1, 3).tolist()); me.materials.append(m); me.uv_layers.new().data.foreach_set('uv', np.stack([v[f, 6], 1 - v[f, 7]], 1).ravel()); ob = bpy.data.objects.new(k, me); sc.collection.objects.link(ob); c, r = n % 11, n // 11; ob.location = (c * 1.5, r * 2.6, 0) if AT == 'school' or g == 'things' else (c * 8 - 20, r * 8 + 14, 0); ob.rotation_euler[2] = -.5; n += 1
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.6, .65, .7, 1); d = bpy.data.lights.new('s', 'SUN'); d.energy = 2.4; o = bpy.data.objects.new('s', d); sc.collection.objects.link(o); o.rotation_euler = (.7, .4, .2)
    c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = 17; o = bpy.data.objects.new('c', c); sc.collection.objects.link(o); sc.camera = o; e = math.radians(58); o.location = (7.5, 5 - 30 * math.sin(e), 30 * math.cos(e) + .3); o.rotation_euler = (e, 0, 0); sc.render.engine = 'CYCLES'; sc.cycles.samples = 10; sc.cycles.use_denoising = True; sc.render.resolution_x, sc.render.resolution_y = 2000, 1100; sc.render.filepath = str(OUT.parent / 'props.png'); bpy.ops.render.render(write_still=True); sys.exit()

bpy.ops.wm.read_factory_settings(use_empty=True); made = {'things': {}, 'decor': {}}; T, D = Atlas(2048), Atlas(2048); swatches(T)
def small(name, *a, atlas=T): return model(name, *a, atlas=atlas)
big = sorted(ORDER, key=lambda k: -(TH[k][4] if k in TH else 512 if k in ('globe', 'locker') else 0))
for k in big:
    if k in TH: q = TH[k]; made['things'][k] = small(*q)
    elif k == 'crates': c = small('plastic_crate_02', 1, 0, 700, 256); made['things'][k] = both(shifted(c), shifted(c, .245, .99, (.012, -.01)))
    elif AT != 'school' and k in MADE: made['things'][k] = MADE[k]()
    elif k == 'bust': made['things'][k] = both(shifted(small('marble_bust_01', 1.15, 0, 1100, 256), .88), built([*block(-.2, 0, -.2, .2, .1, .2, 'WOOD'), *block(-.165, .1, -.165, .165, .82, .165, 'WOOD'), *block(-.2, .82, -.2, .2, .88, .2, 'WOOD', .012)]))
    elif k == 'tvset': made['things'][k] = both(shifted(small('side_table_01', 1, 0, 400, 256)), shifted(small('Television_01', 1, 0, 600, 256), .552))
    else: made['things'][k] = built(own(k, T))
for k, q in sorted(DE.items(), key=lambda q: -q[1][4]): made['decor'][k] = small(*q, atlas=D)
if 'old-drawers' in DE: q = made['decor']['old-drawers']; lo = shifted(q, 0, .87); made['decor']['drawers'] = both(lo, shifted(lo, lo[0][:, 1].max()))  # a cabinet with many drawers
if AT != 'school':
    swatches(D)
    for k in STILL: made['decor'][k] = built(own(k, D))
for g, all_ in made.items():
    for k, (v, f) in all_.items(): lo, hi = v[:, :3].min(0), v[:, :3].max(0); np.savez(OUT / g / f'{k}.npz', v=v, f=f, ao=shaded(v, f) if g == 'things' else np.ones(len(v))); print(f'{g}/{k}: {len(f) // 3} triangles, {len(v)} points, size', (hi - lo).round(2), 'r %.2f' % (max(hi[0] - lo[0], hi[2] - lo[2]) / 2))
T.im.save(OUT / 'things.png'); D.im.save(OUT / 'decor.png')

