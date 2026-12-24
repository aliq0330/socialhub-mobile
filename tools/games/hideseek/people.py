"""
Hangisi Sahte (hideseek): the woman and the man of the game (made and rigged in Meshy, docs/HIDE-SEEK.md): geometry and skeleton in one file, a lighter
one for weak phones and for people far away, one picture each.
  python tools/games/hideseek/people.py <folder with girl.glb, boy.glb> <repository>
"""
import io, json, struct, subprocess, sys
from pathlib import Path
import numpy as np
from PIL import Image
SRC, REPO = Path(sys.argv[1]), Path(sys.argv[2]); OUT = REPO / 'assets/games/hideseek'; OUT.mkdir(parents=True, exist_ok=True)
CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}; NC = dict(SCALAR=1, VEC2=2, VEC3=3, VEC4=4, MAT4=16)

def load(p):
    f = Path(p).read_bytes(); l = struct.unpack('<I', f[12:16])[0]; return json.loads(f[20:20 + l]), f[28 + l:]
def acc(g, b, i):
    a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; t = CT[a['componentType']]; n = NC[a['type']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); s = v.get('byteStride')
    if s and s != n * t().itemsize: return np.stack([np.frombuffer(b, t, n, o + k * s) for k in range(a['count'])])
    return np.frombuffer(b, t, a['count'] * n, o).reshape(-1, n)

class Out:
    def __init__(s): s.b = bytearray(); s.views = []; s.accs = []
    def add(s, a, kind, target=None, norm=False, bounds=False):
        while len(s.b) % 4: s.b += b'\0'
        v = dict(buffer=0, byteOffset=len(s.b), byteLength=a.nbytes)
        if target: v['target'] = target
        if a.ndim == 2 and target == 34962: v['byteStride'] = a.shape[1] * a.itemsize
        s.b += a.tobytes(); s.views.append(v); d = dict(bufferView=len(s.views) - 1, componentType=[k for k, t in CT.items() if t == a.dtype.type][0], count=len(a), type=kind)
        if norm: d['normalized'] = True
        if bounds: d['min'] = a.min(0).tolist(); d['max'] = a.max(0).tolist()
        s.accs.append(d); return len(s.accs) - 1

def strip(path, out):
    g, b = load(path); pr = g['meshes'][0]['primitives'][0]; at = pr['attributes']; P, N, UV, J, W = [acc(g, b, at[k]).copy() for k in ('POSITION', 'NORMAL', 'TEXCOORD_0', 'JOINTS_0', 'WEIGHTS_0')]; I = acc(g, b, pr['indices']).ravel().astype(np.uint16)
    if W.dtype != np.float32: W = W.astype(np.float32) / np.iinfo(W.dtype).max
    W = W / W.sum(1, keepdims=True); w8 = np.round(W * 255).astype(np.int32); w8[np.arange(len(w8)), w8.argmax(1)] += 255 - w8.sum(1)
    o = Out(); q = np.append(np.clip(np.round(N * 127), -127, 127).astype(np.int8), np.zeros((len(N), 1), np.int8), 1); sk = g['skins'][0]
    body = dict(attributes=dict(POSITION=o.add(P.astype(np.float32), 'VEC3', 34962, bounds=True), NORMAL=o.add(q, 'VEC3', 34962, True), TEXCOORD_0=o.add(np.round(np.clip(UV, 0, 1) * 65535).astype(np.uint16), 'VEC2', 34962, True), JOINTS_0=o.add(J.astype(np.uint8), 'VEC4', 34962), WEIGHTS_0=o.add(w8.astype(np.uint8), 'VEC4', 34962, True)), indices=o.add(I, 'SCALAR', 34963))
    nodes = [{k: v for k, v in n.items() if k in ('name', 'children', 'translation', 'rotation', 'scale')} for n in g['nodes']]; mn = [i for i, n in enumerate(g['nodes']) if 'mesh' in n][0]; nodes[mn] = dict(name='body', mesh=0, skin=0)
    ibm = o.add(acc(g, b, sk['inverseBindMatrices']).astype(np.float32), 'MAT4')
    d = dict(asset=dict(version='2.0', generator='tools/games/hideseek/people.py'), extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'], scene=0, scenes=g['scenes'], nodes=nodes, meshes=[dict(name='body', primitives=[body])], skins=[dict(joints=sk['joints'], inverseBindMatrices=ibm)], accessors=o.accs, bufferViews=o.views, buffers=[dict(byteLength=len(o.b))])
    js = json.dumps(d, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4); o.b += b'\0' * (-len(o.b) % 4)
    d8 = struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(o.b)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(o.b), 0x004E4942) + bytes(o.b)
    (OUT / f'{out}.glb').write_bytes(d8); print(out, len(I) // 3, 'triangles', len(P), 'points', len(d8) // 1024, 'KB')

for n in ('girl', 'boy'):
    strip(SRC / f'{n}.glb', n); g, b = load(SRC / f'{n}.glb'); v = g['bufferViews'][g['images'][0]['bufferView']]; o = v.get('byteOffset', 0)
    Image.open(io.BytesIO(b[o:o + v['byteLength']])).convert('RGB').resize((1024, 1024), Image.LANCZOS).save(OUT / f'{n}.jpg', quality=87, optimize=True)
    # the lighter one: the same skeleton, fewer triangles
    code = f"import bpy;bpy.ops.wm.read_factory_settings(use_empty=True);bpy.ops.import_scene.gltf(filepath={str(SRC / (n + '.glb'))!r});o=[x for x in bpy.data.objects if x.type=='MESH' and x.vertex_groups][0];bpy.context.view_layer.objects.active=o;m=o.modifiers.new('d','DECIMATE');m.ratio=.34;o.modifiers.move(len(o.modifiers)-1,0);bpy.ops.object.select_all(action='DESELECT');o.select_set(True);o.find_armature().select_set(True);bpy.ops.object.modifier_apply(modifier='d');bpy.ops.export_scene.gltf(filepath={str(SRC / (n + '_low.tmp.glb'))!r},export_format='GLB',use_selection=True,export_materials='NONE',export_animations=False)"
    subprocess.run([sys.executable, '-c', code], check=True, stdout=subprocess.DEVNULL); strip(SRC / f'{n}_low.tmp.glb', f'{n}_low')
