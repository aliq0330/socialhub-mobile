"""Car body builder, step 1 (Blender/Cycles): orient, cut the wheels, reduce, unwrap, bake.

python3 -I tools/racing/build_cars.py <id> <source.glb|.blend> <work dir>
Writes <work>/<id>.blend and <id>_{albedo,normal,ao,pos,nrm}.npy. Step 2: paint_cars.py. See docs/RACING-GAME.md.
Needs: pip install bpy numpy
"""
import bpy, bmesh, sys, math
import numpy as np
from mathutils import Matrix, Vector

# Source units (car about 1.9 long). front/rear: (y, z, radius) of the wheels, xi: inner face of the tyre.
CARS = {
    'vortex_r': dict(front=(-.515, -.102, .148), rear=(.602, -.094, .157), xi=.25, turn=True, tris=17000),
    'aurora_gt': dict(front=(-.539, -.127, .142), rear=(.537, -.127, .143), xi=.24, turn=True, tris=17000),
    'nomad_x': dict(front=(-.561, -.123, .144), rear=(.529, -.123, .144), xi=.23, turn=False, tris=0),
    'falcon_s': dict(front=(-.570, -.139, .147), rear=(.550, -.137, .146), xi=.26, turn=False, tris=0),
    'pulse_e': dict(front=(-.546, -.086, .150), rear=(.617, -.081, .156), xi=.26, turn=False, tris=0),
}


def only(o):
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o


def cut_wheels(o, c, n=36):
    """Cuts a clean round opening: the faces near each side of an n-gon are split along it, then the inside is removed."""
    bm = bmesh.new(); bm.from_mesh(o.data)
    for y, z, r in (c['front'], c['rear']):
        R = r * 1.045
        for i in range(n):
            a = 2 * math.pi * (i + .5) / n; ca, sa = math.cos(a), math.sin(a)
            half = math.pi / n + .02
            faces = []
            for f in bm.faces:
                if not any(abs(v.co.x) > c['xi'] for v in f.verts): continue
                hit = False
                ds = [((v.co.y - y) * ca + (v.co.z - z) * sa, -(v.co.y - y) * sa + (v.co.z - z) * ca) for v in f.verts]
                if min(d[0] for d in ds) < R < max(d[0] for d in ds):
                    w = R * math.tan(half)
                    hit = min(d[1] for d in ds) < w and max(d[1] for d in ds) > -w
                if hit: faces.append(f)
            if not faces: continue
            geom = set(faces)
            for f in faces: geom.update(f.edges); geom.update(f.verts)
            bmesh.ops.bisect_plane(bm, geom=list(geom), dist=1e-5, plane_co=Vector((0, y + R * ca, z + R * sa)), plane_no=Vector((0, ca, sa)))
        kill = []
        for f in bm.faces:
            p = f.calc_center_median()
            if abs(p.x) < c['xi'] - .02: continue
            dy, dz = p.y - y, p.z - z; a = math.atan2(dz, dy); q = (math.floor(a / (2 * math.pi / n)) + .5) * 2 * math.pi / n
            if dy * math.cos(q) + dz * math.sin(q) < R: kill.append(f)
        bmesh.ops.delete(bm, geom=kill, context='FACES')
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
    bm.to_mesh(o.data); bm.free(); o.data.update()
    print('faces left', len(o.data.polygons))


def main():
    k, src, out = sys.argv[1:4]
    c = CARS[k]
    if src.endswith('.blend'):
        bpy.ops.wm.open_mainfile(filepath=src)
    else:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.import_scene.gltf(filepath=src)
    hi = [o for o in bpy.context.scene.objects if o.type == 'MESH'][0]
    if c['turn']:
        hi.matrix_world = Matrix.Rotation(math.pi / 2, 4, 'Z') @ hi.matrix_world
    only(hi)
    bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    cut_wheels(hi, c)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 4
    lo = hi.copy(); lo.data = hi.data.copy(); lo.name = 'body'; sc.collection.objects.link(lo)
    lo.data.materials.clear()
    size = 2048
    if c['tris']:
        only(lo)
        m = lo.modifiers.new('d', 'DECIMATE'); m.ratio = c['tris'] / len(lo.data.polygons); m.use_symmetry = False
        bpy.ops.object.modifier_apply(modifier='d')
        while lo.data.uv_layers: lo.data.uv_layers.remove(lo.data.uv_layers[0])
        lo.data.uv_layers.new(name='UVMap')
        bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=.0025, area_weight=.3, correct_aspect=True, scale_to_bounds=False)
        bpy.ops.object.mode_set(mode='OBJECT')
        only(lo); bpy.ops.object.shade_smooth()
    print('tris', len(lo.data.polygons))
    mat = bpy.data.materials.new('bake'); mat.use_nodes = True; lo.data.materials.append(mat)
    nt = mat.node_tree; tex = nt.nodes.new('ShaderNodeTexImage'); nt.nodes.active = tex
    outn = [n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'][0]
    em = nt.nodes.new('ShaderNodeEmission'); geo = nt.nodes.new('ShaderNodeNewGeometry')
    bk = sc.render.bake; bk.margin = 8; bk.margin_type = 'EXTEND'

    def bake(name, kind, sel=False, size=size, **kw):
        im = bpy.data.images.new(name, size, size, alpha=True, float_buffer=True); im.colorspace_settings.name = 'Non-Color'
        im.generated_color = (0, 0, 0, 0)
        tex.image = im
        only(lo)
        if sel: hi.select_set(True)
        bpy.ops.object.bake(type=kind, use_selected_to_active=sel, cage_extrusion=.02 if sel else 0, max_ray_distance=.06 if sel else 0, use_clear=False, margin=8, **kw)
        a = np.empty(size * size * 4, np.float32); im.pixels.foreach_get(a)
        np.save(f'{out}/{k}_{name}.npy', a.reshape(size, size, 4)[::-1].astype(np.float16))

    nt.links.new(em.outputs[0], outn.inputs[0])
    nt.links.new(geo.outputs['Position'], em.inputs[0]); hi.hide_render = True
    bake('pos', 'EMIT')
    nt.links.new(geo.outputs['Normal'], em.inputs[0]); bake('nrm', 'EMIT')
    bsdf = [n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'][0]
    nt.links.new(bsdf.outputs[0], outn.inputs[0])
    sc.world = bpy.data.worlds.new('w'); sc.cycles.samples = 24
    bake('ao', 'AO', size=1024); sc.cycles.samples = 4
    hi.hide_render = False
    hm = hi.data.materials[0].node_tree
    base = [n for n in hm.nodes if n.type == 'BSDF_PRINCIPLED'][0]
    src_col = base.inputs['Base Color'].links[0].from_socket
    if c['tris']:
        bake('normal', 'NORMAL', True, normal_space='TANGENT')
        e2 = hm.nodes.new('ShaderNodeEmission'); o2 = [n for n in hm.nodes if n.type == 'OUTPUT_MATERIAL'][0]
        hm.links.new(src_col, e2.inputs[0]); hm.links.new(e2.outputs[0], o2.inputs[0])
        bake('albedo', 'EMIT', True)
    else:
        imgs = {}
        for n in hm.nodes:
            if n.type == 'TEX_IMAGE': imgs['albedo' if n.image.colorspace_settings.name == 'sRGB' else n.image.name] = n.image
        nmap = [n for n in hm.nodes if n.type == 'NORMAL_MAP'][0].inputs['Color'].links[0].from_node.image
        for nm, im in (('albedo', imgs['albedo']), ('normal', nmap)):
            w, h = im.size; a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(h, w, 4)[::-1]
            if nm == 'albedo': a = np.where(a <= .04045, a / 12.92, ((np.maximum(a, 0) + .055) / 1.055) ** 2.4)
            np.save(f'{out}/{k}_{nm}.npy', a.astype(np.float16))
    bpy.data.objects.remove(hi)
    bpy.ops.wm.save_as_mainfile(filepath=f'{out}/{k}.blend')


main()
