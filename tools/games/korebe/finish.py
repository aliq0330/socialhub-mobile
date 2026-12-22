"""Körebe, step 4: the baked light and the hall as small files for the phone (docs/KOREBE.md).
Usage: python finish.py <work folder of hall.py> <repo>  ->  assets/games/korebe/{hall.glb, hall.jpg, light_{hall,floor}_{day,night}.jpg}"""
import json, pathlib, struct, sys
import numpy as np
from PIL import Image

W, REPO = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
OUT = REPO / 'assets/games/korebe'
# the brightest light a picture can hold; `RANGE` in view/hall.ts
RANGE = 2.6

Image.open(W / 'atlas.png').convert('RGB').save(OUT / 'hall.jpg', quality=88, optimize=True, subsampling=0)
for hour in ('day', 'night'):
    for name in ('hall', 'floor'):
        f = W / f'light_{name}_{hour}.npy'
        if not f.exists():
            print('not baked yet:', f.name); continue
        x = np.clip(np.load(f).astype(np.float32) / RANGE, 0, 1)
        srgb = np.where(x <= .0031308, x * 12.92, 1.055 * np.maximum(x, 1e-9) ** (1 / 2.4) - .055)
        Image.fromarray((srgb * 255 + .5).astype(np.uint8)).save(OUT / f'light_{name}_{hour}.jpg', quality=90, optimize=True)

raw = (W / 'hall.glb').read_bytes()
n = struct.unpack_from('<I', raw, 12)[0]
g = json.loads(raw[20:20 + n]); blob = raw[28 + n:]
KIND = {5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
def acc(i):
    a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; w = dict(SCALAR=1, VEC2=2, VEC3=3)[a['type']]
    return np.frombuffer(blob, KIND[a['componentType']], a['count'] * w, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, w)
out, views, accs = bytearray(), [], []
def add(x, kind, target, norm=False, bounds=False):
    while len(out) % 4: out.append(0)
    views.append(dict(buffer=0, byteOffset=len(out), byteLength=x.nbytes, target=target)); out.extend(x.tobytes())
    a = dict(bufferView=len(views) - 1, componentType={'uint16': 5123, 'uint32': 5125, 'float32': 5126}[x.dtype.name], count=len(x) if kind != 'SCALAR' else x.size, type=kind)
    if norm: a['normalized'] = True
    if bounds: a.update(min=x.min(0).tolist(), max=x.max(0).tolist())
    accs.append(a); return len(accs) - 1
def uv(x):
    # a floor that repeats its picture leaves 0..1
    return add(x.astype(np.float32), 'VEC2', 34962) if x.min() < 0 or x.max() > 1 else add(np.round(x * 65535).astype(np.uint16), 'VEC2', 34962, True)
nodes, meshes, tris = [], [], 0
for node in g['nodes']:
    if 'mesh' not in node: continue
    p = g['meshes'][node['mesh']]['primitives'][0]; at = p['attributes']; pos = acc(at['POSITION']).astype(np.float32)
    assert not any(k in node for k in ('rotation', 'scale')), node['name']
    pos = pos + np.array(node.get('translation', (0, 0, 0)), np.float32)
    i = acc(p['indices']).ravel(); i = i.astype(np.uint16 if len(pos) < 65536 else np.uint32); tris += len(i) // 3
    attrs = dict(POSITION=add(pos, 'VEC3', 34962, bounds=True), TEXCOORD_0=uv(acc(at['TEXCOORD_0'])))
    if 'TEXCOORD_1' in at: attrs['TEXCOORD_1'] = uv(acc(at['TEXCOORD_1']))
    meshes.append(dict(name=node['name'], primitives=[dict(attributes=attrs, indices=add(i, 'SCALAR', 34963))])); nodes.append(dict(name=node['name'], mesh=len(meshes) - 1))
    print(node['name'], len(i) // 3, 'triangles', pos.min(0).round(2), pos.max(0).round(2))
doc = dict(asset=dict(version='2.0', generator='tools/games/korebe/finish.py'), extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'], scene=0, scenes=[dict(nodes=list(range(len(nodes))))], nodes=nodes, meshes=meshes, accessors=accs, bufferViews=views, buffers=[dict(byteLength=len(out))])
js = json.dumps(doc, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4); out += b'\0' * (-len(out) % 4)
(OUT / 'hall.glb').write_bytes(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(out)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(out), 0x004E4942) + out)
print(tris, 'triangles,', sum(f.stat().st_size for f in OUT.iterdir()) // 1024, 'KB in', OUT)
