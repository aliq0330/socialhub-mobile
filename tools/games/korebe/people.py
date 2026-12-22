"""
Körebe: the girl and the boy of the owner (Meshy, docs/KOREBE.md) for the game: geometry and skeleton in one file with a blindfold on the head bone, a
lighter one for weak phones, one picture with the relief painted in and one that says where the clothes take the player's colour.
  python tools/games/korebe/people.py <folder with girl.glb, boy.glb> <repository>
"""
import io, json, struct, subprocess, sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage as nd
SRC, REPO = Path(sys.argv[1]), Path(sys.argv[2]); OUT = REPO / 'assets/games/korebe'; OUT.mkdir(parents=True, exist_ok=True)
CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}; NC = dict(SCALAR=1, VEC2=2, VEC3=3, VEC4=4, MAT4=16)

def load(p):
    f = Path(p).read_bytes(); l = struct.unpack('<I', f[12:16])[0]; return json.loads(f[20:20 + l]), f[28 + l:]
def acc(g, b, i):
    a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; t = CT[a['componentType']]; n = NC[a['type']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); s = v.get('byteStride')
    if s and s != n * t().itemsize: return np.stack([np.frombuffer(b, t, n, o + k * s) for k in range(a['count'])])
    return np.frombuffer(b, t, a['count'] * n, o).reshape(-1, n)
def rot(q):
    x, y, z, w = q; return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])

class Out:
    def __init__(s): s.b = bytearray(); s.views = []; s.accs = []
    def add(s, a, kind, target=None, norm=False, bounds=False):
        while len(s.b) % 4: s.b += b'\0'
        v = dict(buffer=0, byteOffset=len(s.b), byteLength=a.nbytes)
        if target: v['target'] = target
        if a.ndim == 2 and target == 34962: v['byteStride'] = a.shape[1] * a.itemsize
        s.b += a.tobytes(); s.views.append(v); ct = [k for k, t in CT.items() if t == a.dtype.type][0]
        d = dict(bufferView=len(s.views) - 1, componentType=ct, count=len(a), type=kind)
        if norm: d['normalized'] = True
        if bounds: d['min'] = a.min(0).tolist(); d['max'] = a.max(0).tolist()
        s.accs.append(d); return len(s.accs) - 1
def pad3(a): return np.concatenate([a, np.zeros((len(a), 1), a.dtype)], 1)

def band(P, UV, W, J, head, eye):
    """A folded cloth round the head at the height of the eyes, a knot and two ends at the back."""
    own = (W * (J == head)).sum(1) > .5; H = P[own]; y0, z_front = eye[1], eye[2]
    c = H[np.abs(H[:, 1] - y0) < .05][:, [0, 2]]; c = (c.min(0) + c.max(0)) / 2; n = 40; rows = 6; h = .044; V = []; F = []; rad = np.zeros((rows, n))
    for j in range(rows):
        y = y0 + (j / (rows - 1) * 2 - 1) * h; s = H[np.abs(H[:, 1] - y) < .02]; a = np.arctan2(s[:, 0] - c[0], s[:, 2] - c[1]); r = np.hypot(s[:, 0] - c[0], s[:, 2] - c[1])
        for i in range(n):
            t = i / n * 2 * np.pi - np.pi; d = np.abs((a - t + np.pi) % (2 * np.pi) - np.pi); near = d < .22; rad[j, i] = np.percentile(r[near], 92) if near.any() else np.nan
    for j in range(rows): k = np.isfinite(rad[j]); rad[j] = np.interp(np.arange(n), np.arange(n)[k], rad[j][k], period=n)
    rad = nd.gaussian_filter(rad, (1, 1.6), mode=('nearest', 'wrap')); rad = np.maximum(rad, nd.maximum_filter(rad, (3, 3), mode=('nearest', 'wrap')) * .985) + .009
    for j in range(rows):
        e = 1 - .012 * (abs(j / (rows - 1) * 2 - 1) ** 6) / .12
        for i in range(n):
            t = i / n * 2 * np.pi - np.pi; back = max(0, -np.cos(t)); r = rad[j, i] * e + .003 * np.sin(j * 2.6 + np.sin(t * 2)); V.append((c[0] + np.sin(t) * r, y0 + (j / (rows - 1) * 2 - 1) * h * (1 - .35 * back ** 3) + .012 * back, c[1] + np.cos(t) * r))
    for j in range(rows - 1):
        for i in range(n): k = (i + 1) % n; F += [(j * n + i, j * n + k, (j + 1) * n + k), (j * n + i, (j + 1) * n + k, (j + 1) * n + i)]
    zb = c[1] - rad[rows // 2, 0]; y = y0 + .012
    b = len(V); m = 8
    for j in range(5):
        for i in range(m): a = i / m * 2 * np.pi; q = np.sin(np.pi * j / 4); V.append((c[0] + np.cos(a) * .026 * (.35 + .65 * q), y + np.sin(a) * .03 * (.35 + .65 * q), zb - .004 - .016 * j / 2))
    for j in range(4):
        for i in range(m): k = (i + 1) % m; F += [(b + j * m + i, b + (j + 1) * m + k, b + j * m + k), (b + j * m + i, b + (j + 1) * m + i, b + (j + 1) * m + k)]
    for s in (-1, 1):
        b = len(V)
        for j in range(7):
            t = j / 6
            for u in (-1, 1): V.append((c[0] + s * (.012 + .055 * t) + u * (.014 + .013 * t), y - .01 - .2 * t - (u * .02 * s if j == 6 else 0), zb - .03 - .03 * np.sin(t * 3)))
        for j in range(6): k = b + j * 2; F += [(k, k + 1, k + 3), (k, k + 3, k + 2), (k, k + 3, k + 1), (k, k + 2, k + 3)]
    V = np.array(V, np.float32); F = np.array(F, np.uint16); N = np.zeros_like(V); fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    for k in range(3): np.add.at(N, F[:, k], fn)
    flat = np.linalg.norm(N, axis=1) < 1e-9; N[flat] = (0, 0, -1); return V, N / np.linalg.norm(N, axis=1, keepdims=True), F

def strip(path, name, eyes=None, out=None):
    g, b = load(path); pr = g['meshes'][0]['primitives'][0]; at = pr['attributes']; P, N, UV, J, W = [acc(g, b, at[k]).copy() for k in ('POSITION', 'NORMAL', 'TEXCOORD_0', 'JOINTS_0', 'WEIGHTS_0')]; I = acc(g, b, pr['indices']).ravel().astype(np.uint16)
    if W.dtype != np.float32: W = W.astype(np.float32) / np.iinfo(W.dtype).max
    W = W / W.sum(1, keepdims=True); w8 = np.round(W * 255).astype(np.int32); w8[np.arange(len(w8)), w8.argmax(1)] += 255 - w8.sum(1)
    sk = g['skins'][0]; head = [i for i, j in enumerate(sk['joints']) if g['nodes'][j]['name'] == 'mixamorig:Head'][0]
    if eyes is None:  # where the eyes were painted, found in the picture
        e = [P[np.argmin(np.hypot(*(UV - np.array(q)).T))] for q in EYES[name]]; eyes = np.mean(e, 0); print(name, 'eyes', np.round(e, 3).tolist())
    o = Out(); q = lambda n: np.append(np.clip(np.round(n * 127), -127, 127).astype(np.int8), np.zeros((len(n), 1), np.int8), 1)
    uv = np.clip(UV, 0, 1); body = dict(attributes=dict(POSITION=o.add(P.astype(np.float32), 'VEC3', 34962, bounds=True), NORMAL=o.add(q(N), 'VEC3', 34962, True), TEXCOORD_0=o.add(np.round(uv * 65535).astype(np.uint16), 'VEC2', 34962, True), JOINTS_0=o.add(J.astype(np.uint8), 'VEC4', 34962), WEIGHTS_0=o.add(w8.astype(np.uint8), 'VEC4', 34962, True)), indices=o.add(I, 'SCALAR', 34963))
    BV, BN, BF = band(P, UV, W, J, head, eyes); j = np.zeros((len(BV), 4), np.uint8); j[:, 0] = head; w = np.zeros((len(BV), 4), np.uint8); w[:, 0] = 255
    cloth = dict(attributes=dict(POSITION=o.add(BV, 'VEC3', 34962, bounds=True), NORMAL=o.add(q(BN), 'VEC3', 34962, True), JOINTS_0=o.add(j, 'VEC4', 34962), WEIGHTS_0=o.add(w, 'VEC4', 34962, True)), indices=o.add(BF.ravel(), 'SCALAR', 34963))
    nodes = [{k: v for k, v in n.items() if k in ('name', 'children', 'translation', 'rotation', 'scale')} for n in g['nodes']]; mn = [i for i, n in enumerate(g['nodes']) if 'mesh' in n][0]; nodes[mn] = dict(name='body', mesh=0, skin=0); nodes.append(dict(name='blindfold', mesh=1, skin=0)); par = [n for n in nodes if mn in n.get('children', [])]
    (par[0]['children'] if par else g['scenes'][0]['nodes']).append(len(nodes) - 1)
    ibm = o.add(acc(g, b, sk['inverseBindMatrices']).astype(np.float32), 'MAT4')
    for a in o.accs:  # three-part normals are stored in four bytes
        if a['type'] == 'VEC3' and a['componentType'] == 5120: pass
    d = dict(asset=dict(version='2.0', generator='tools/games/korebe/people.py'), extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'], scene=0, scenes=g['scenes'], nodes=nodes, meshes=[dict(name='body', primitives=[body]), dict(name='blindfold', primitives=[cloth])], skins=[dict(joints=sk['joints'], inverseBindMatrices=ibm)], accessors=o.accs, bufferViews=o.views, buffers=[dict(byteLength=len(o.b))])
    js = json.dumps(d, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4); o.b += b'\0' * (-len(o.b) % 4); d8 = struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(o.b)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(o.b), 0x004E4942) + bytes(o.b)
    (OUT / f'{out or name}.glb').write_bytes(d8); print(out or name, len(I) // 3, 'triangles', len(d8) // 1024, 'KB'); return eyes

def pictures(name):
    g, b = load(SRC / f'{name}.glb'); m = g['materials'][0]; get = lambda i: Image.open(io.BytesIO(b[(v := g['bufferViews'][g['images'][g['textures'][i]['source']]['bufferView']]).get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']])).convert('RGB')
    c = np.asarray(get(m['pbrMetallicRoughness']['baseColorTexture']['index'])).astype(np.float32) / 255; n = np.asarray(get(m['normalTexture']['index'])).astype(np.float32) / 127.5 - 1
    # relief as light and shade: hollows darker, edges lighter
    curve = nd.sobel(nd.gaussian_filter(n[..., 0], 1.2), 1) - nd.sobel(nd.gaussian_filter(n[..., 1], 1.2), 0); k = np.clip(1 + .11 * curve, .72, 1.2); tilt = np.clip(.86 + .16 * n[..., 2], .7, 1.02); c2 = np.clip(c * (k * tilt)[..., None], 0, 1)
    mx, mn = c.max(2), c.min(2); s = (mx - mn) / (mx + 1e-6); red = (c[..., 0] == mx); hue = np.where(red, (c[..., 1] - c[..., 2]) / (mx - mn + 1e-6) * 60, 180)
    dye = red & (hue > -45) & (hue < (12 if name == 'girl' else 13)) & (s > .58) & (mx > .16)
    skin = red & (hue > 5) & (hue < 32) & (s < .52) & (mx > .82); nearskin = nd.uniform_filter(skin.astype(np.float32), 61) > .34; dye &= ~nearskin
    dye = nd.gaussian_filter(nd.binary_opening(dye, iterations=1).astype(np.float32), 1.0)
    Image.fromarray((c2 * 255).astype(np.uint8)).resize((1024, 1024), Image.LANCZOS).save(OUT / f'{name}.jpg', quality=86, optimize=True); Image.fromarray((dye * 255).astype(np.uint8)).resize((512, 512), Image.BOX).save(OUT / f'{name}_dye.jpg', quality=80, optimize=True); print(name, 'coloured part', round(float(dye.mean()), 3))
# the pupils in the two pictures (u, v from the upper left)
EYES = dict(girl=[(.5405, .403), (.076, .228)], boy=[(.5515, .403), (.5515, .4585)])
for n in ('girl', 'boy'):
    eye = strip(SRC / f'{n}.glb', n); pictures(n)
    # the lighter one: the same skeleton, fewer triangles
    code = f"import bpy;bpy.ops.wm.read_factory_settings(use_empty=True);bpy.ops.import_scene.gltf(filepath={str(SRC / (n + '.glb'))!r});o=[x for x in bpy.data.objects if x.type=='MESH' and x.vertex_groups][0];bpy.context.view_layer.objects.active=o;m=o.modifiers.new('d','DECIMATE');m.ratio=.42;o.modifiers.move(len(o.modifiers)-1,0);bpy.ops.object.select_all(action='DESELECT');o.select_set(True);o.find_armature().select_set(True);bpy.ops.object.modifier_apply(modifier='d');bpy.ops.export_scene.gltf(filepath={str(SRC / (n + '_low.tmp.glb'))!r},export_format='GLB',use_selection=True,export_materials='NONE',export_animations=False)"
    subprocess.run([sys.executable, '-c', code], check=True, stdout=subprocess.DEVNULL); strip(SRC / f'{n}_low.tmp.glb', n, eye, f'{n}_low')
