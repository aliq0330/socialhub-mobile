"""python -I tools/homes/cars.py     Two cars of SocialHub Racing (CC0, assets/racing/THIRD_PARTY.md) as standing pieces for garage and drive:
assets/homes/models/<id>.glb + _c.jpg + _n.jpg, the format of the venue models (one picture; wheels painted from swatches in its lower edge)."""
import json, os, struct, sys
import numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
SRC, OUT = os.path.join(HERE, '../../assets/racing/cars'), os.path.join(HERE, '../../assets/homes/models')
CARS = {'coupe': 'falcon_s', 'supercar': 'pulse_e'}
S, BAND, N = 1024, 1 / 16, 16
KIND = {5126: np.float32, 5123: np.uint16, 5125: np.uint32, 5121: np.uint8}
W = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
for pid, src in CARS.items():
    b = open(f'{SRC}/{src}.glb', 'rb').read()
    n = struct.unpack('<I', b[12:16])[0]
    j, base = json.loads(b[20:20 + n]), 28 + n

    def read(i):
        a = j['accessors'][i]
        v = j['bufferViews'][a['bufferView']]
        k = KIND[a['componentType']]
        w = W[a['type']]
        return np.frombuffer(b, k, a['count'] * w, base + v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, w)
    nodes = {q['name']: q for q in j['nodes']}
    swatch = []

    def colour_uv(c):
        for i, s in enumerate(swatch):
            if np.abs(s - c).max() < .04:
                return i
        if len(swatch) < N:
            swatch.append(c)
            return len(swatch) - 1
        return int(np.argmin([np.abs(s - c).sum() for s in swatch]))
    levels = []
    for body in ('body', 'body_lod'):
        P, NN, UV, C, F, k = [], [], [], [], [], 0
        for name in (body, 'well', 'brake_front', 'brake_rear', 'wheel_front', 'wheel_rear'):
            at = np.array(nodes[name].get('translation', [0, 0, 0]))
            for side in ((1, -1) if name[:5] in ('brake', 'wheel') else (1,)):
                for p in j['meshes'][nodes[name]['mesh']]['primitives']:
                    a = p['attributes']
                    m = j['materials'][p['material']]['name']
                    q, nn, f = read(a['POSITION']) * [side, 1, 1] + at * [side, 1, 1], read(a['NORMAL']) * [side, 1, 1], read(p['indices']).reshape(-1, 3)
                    metal = np.zeros(len(q))
                    if 'TEXCOORD_0' in a:
                        uv = read(a['TEXCOORD_0']) * [1, 1 - BAND]
                    else:
                        col = np.round(read(a['COLOR_0'])[:, :3] / 65535, 2)
                        idx = np.array([colour_uv(c) for c in col])
                        uv = np.stack([(idx + .5) / N, np.full(len(q), 1 - BAND / 2)], 1)
                        metal[:] = .9 if m == 'rim' else 0
                    P.append(q), NN.append(nn), UV.append(uv), F.append((f if side > 0 else f[:, ::-1]) + k)
                    C.append(np.stack([metal, metal * 0, metal * 0 + 1, metal * 0 + 1], 1))
                    k += len(q)
        levels.append([np.concatenate(x) for x in (P, NN, UV, C, F)])
    lo = levels[0][0].min(0)
    span = float((levels[0][0].max(0) - lo).max())
    chunks, views, acc, size = [], [], [], 0

    def put(a, kind, comp, target=34962, stride=None, **more):
        global size
        d = a.tobytes()
        d += b'\0' * (-len(d) % 4)
        views.append({'buffer': 0, 'byteOffset': size, 'byteLength': len(d), 'target': target, **({'byteStride': stride} if stride else {})})
        chunks.append(d)
        size += len(d)
        acc.append({'bufferView': len(views) - 1, 'componentType': comp, 'count': len(a), 'type': kind, **more})
        return len(acc) - 1
    meshes = []
    for P, NN, UV, C, F in levels:
        p = np.zeros((len(P), 4), np.uint16)
        p[:, :3] = np.round(np.clip((P - lo) / span, 0, 1) * 65535)
        q = np.zeros((len(P), 4), np.int8)
        q[:, :3] = np.round(NN * 127)
        meshes.append({'primitives': [{'attributes': {
            'POSITION': put(p, 'VEC3', 5123, stride=8, normalized=True, min=(p[:, :3].min(0) / 65535).tolist(), max=(p[:, :3].max(0) / 65535).tolist()),
            'NORMAL': put(q, 'VEC3', 5120, stride=4, normalized=True),
            'TEXCOORD_0': put(np.round(np.clip(UV, 0, 1) * 65535).astype(np.uint16), 'VEC2', 5123, normalized=True),
            'COLOR_0': put(np.round(C * 255).astype(np.uint8), 'VEC4', 5121, normalized=True)},
            'indices': put(F.astype(np.uint16 if len(P) < 65536 else np.uint32).reshape(-1), 'SCALAR', 5123 if len(P) < 65536 else 5125, 34963), 'material': 0}]})
    doc = {'asset': {'version': '2.0', 'generator': 'socialhub homes'}, 'extensionsUsed': ['KHR_mesh_quantization'], 'extensionsRequired': ['KHR_mesh_quantization'], 'scene': 0, 'scenes': [{'nodes': [0, 1]}],
           'nodes': [{'mesh': i, 'name': f'lod{i}', 'translation': lo.tolist(), 'scale': [span] * 3} for i in (0, 1)], 'meshes': meshes, 'materials': [{'name': 'solid'}], 'accessors': acc, 'bufferViews': views, 'buffers': [{'byteLength': size}]}
    js = json.dumps(doc, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    open(f'{OUT}/{pid}.glb', 'wb').write(struct.pack('<IIIII', 0x46546c67, 2, 28 + len(js) + size, len(js), 0x4e4f534a) + js + struct.pack('<II', size, 0x004e4942) + b''.join(chunks))
    top = round(S * (1 - BAND))
    c = Image.new('RGB', (S, S))
    c.paste(Image.open(f'{SRC}/{src}_c.jpg').convert('RGB').resize((S, top), Image.LANCZOS), (0, 0))
    nm = np.asarray(Image.open(f'{SRC}/{src}_n.jpg').convert('RGB').resize((S // 2, top // 2), Image.LANCZOS))
    rough = np.asarray(Image.open(f'{SRC}/{src}_m.png').convert('RGB').resize((S // 2, top // 2), Image.LANCZOS))[..., 1]
    m = np.full((S // 2, S // 2, 3), 128, np.uint8)
    m[:top // 2, :, :2] = nm[..., :2]
    m[:top // 2, :, 2] = rough
    m[top // 2:, :, 2] = 90
    for i, s in enumerate(swatch):
        c.paste(tuple(int(255 * max(0, v) ** (1 / 2.2)) for v in s), (i * S // N, top, (i + 1) * S // N, S))
    c.save(f'{OUT}/{pid}_c.jpg', quality=82, optimize=True)
    Image.fromarray(m).save(f'{OUT}/{pid}_n.jpg', quality=84, subsampling=0, optimize=True)
    print(pid, [len(x[4]) for x in levels], span, len(swatch), [os.path.getsize(f'{OUT}/{pid}{e}') // 1024 for e in ('.glb', '_c.jpg', '_n.jpg')])
