"""Hangisi Sahte (hideseek), last step: small files for the phone (docs/HIDE-SEEK.md).
Usage: python finish.py <work folder of villa.py> <repository>  ->  assets/games/hideseek/{villa.glb, things.glb, tiles.jpg, light.jpg, stuff.jpg, things.jpg}, view/shine.ts"""
import json, pathlib, struct, sys
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt
W, REPO = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2]); OUT = REPO / 'assets/games/hideseek'
RANGE = 2.4  # the brightest light the picture can hold; `RANGE` in view/villa.ts
TINT = 2.0   # tints go up to twice as bright; `TINT` in view/villa.ts
def smooth(a, r=2, near=1.4, alike=.2):
    """The bake is a little grainy: smoothed where neighbours are nearly alike, edges of shadows and islands stay."""
    g = np.log(a + .04); out = np.zeros_like(a); weight = np.zeros(a.shape[:2] + (1,), np.float32)
    for dy in range(-r, r + 1):
        for dx in range(-r, r + 1):
            b = np.roll(a, (dy, dx), (0, 1)); far = ((np.roll(g, (dy, dx), (0, 1)) - g) ** 2).sum(-1, keepdims=True); w = np.exp(-(dx * dx + dy * dy) / (2 * near * near) - far / (2 * alike * alike)); out += b * w; weight += w
    return out / weight
def fill(a):
    """Empty places (between the islands, and ground that something stands on) take the nearest light: no dark seams from far away, no black inside a hedge that opens."""
    i, j = distance_transform_edt(a.max(-1) < 1e-3, return_distances=False, return_indices=True); return a[i, j]
def srgb(x): x = np.clip(x, 0, 1); return np.where(x <= .0031308, x * 12.92, 1.055 * np.maximum(x, 1e-9) ** (1 / 2.4) - .055)
def save(x, name, q): Image.fromarray((srgb(x) * 255 + .5).astype(np.uint8)).save(OUT / name, quality=q, optimize=True)
tiles = Image.open(W / 'tiles.png').convert('RGB'); tiles.save(OUT / 'tiles.jpg', quality=86, optimize=True)
L = fill(smooth(np.load(W / 'light.npy').astype(np.float32))); save(L / RANGE, 'light.jpg', 88)
save(fill(np.load(W / 'stuff.npy').astype(np.float32)), 'stuff.jpg', 88); save(fill(np.load(W / 'things.npy').astype(np.float32)), 'things.jpg', 88)

class Glb:
    def __init__(s): s.out = bytearray(); s.views, s.accs, s.nodes, s.meshes, s.tris = [], [], [], [], 0
    def add(s, x, kind, target, norm=False, bounds=False):
        while len(s.out) % 4: s.out.append(0)
        stride = {}
        if target != 34963:
            if x.strides[0] % 4: x = np.concatenate([x, np.zeros((len(x), 4 - x.shape[1] * x.itemsize % 4), x.dtype)] if x.itemsize == 1 else [x, np.zeros((len(x), 1), x.dtype)], 1)
            x = np.ascontiguousarray(x); stride = dict(byteStride=x.shape[1] * x.itemsize)
        s.views.append(dict(buffer=0, byteOffset=len(s.out), byteLength=x.nbytes, target=target, **stride)); s.out.extend(x.tobytes()); n = dict(VEC2=2, VEC3=3).get(kind)
        a = dict(bufferView=len(s.views) - 1, componentType={'int8': 5120, 'uint8': 5121, 'uint16': 5123, 'uint32': 5125, 'float32': 5126}[x.dtype.name], count=len(x) if kind != 'SCALAR' else x.size, type=kind)
        if norm: a['normalized'] = True
        if bounds: a.update(min=x[:, :n].min(0).tolist(), max=x[:, :n].max(0).tolist())
        s.accs.append(a); return len(s.accs) - 1
    def mesh(s, name, at, f, points):
        s.meshes.append(dict(name=name, primitives=[dict(attributes=at, indices=s.add(f.astype(np.uint16 if points < 65536 else np.uint32), 'SCALAR', 34963))])); s.nodes.append(dict(name=name, mesh=len(s.meshes) - 1)); s.tris += len(f) // 3
    def write(s, path):
        doc = dict(asset=dict(version='2.0', generator='tools/games/hideseek/finish.py'), extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'], scene=0, scenes=[dict(nodes=list(range(len(s.nodes))))], nodes=s.nodes, meshes=s.meshes, accessors=s.accs, bufferViews=s.views, buffers=[dict(byteLength=len(s.out))])
        js = json.dumps(doc, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4); s.out += b'\0' * (-len(s.out) % 4); path.write_bytes(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(s.out)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(s.out), 0x004E4942) + s.out); print(path.name, s.tris, 'triangles', path.stat().st_size // 1024, 'KB')
unit = lambda x: np.round(np.clip(x, 0, 1) * 65535).astype(np.uint16); byte = lambda x: np.round(np.clip(x, 0, 1) * 255).astype(np.uint8)
CORE = .0213  # `CORE` in villa.py: the inside of the walls has no light of its own
uv = lambda v, i: unit(np.stack([v[:, i], 1 - v[:, i + 1]], 1))
Z = np.load(W / 'shell.npz'); g = Glb(); CELL = .5; H, WD = 44, 56; shine = np.zeros((H, WD, 3)); count = np.zeros((H, WD))
for n in ('floor', 'solid', 'leaves', 'glass'):
    v, f = Z[f'{n}_v'].copy(), Z[f'{n}_f']
    if n == 'solid':
        flat_ = np.abs(L[2:-2:4, 2:-2:4].mean(-1) - .62); r, c = np.unravel_index(flat_.argmin(), flat_.shape); v[np.abs(v[:, 1] - CORE) < 1e-4, 5:7] = ((c * 4 + 2.5) / L.shape[1], 1 - (r * 4 + 2.5) / L.shape[0])
    g.mesh(n, dict(POSITION=g.add(v[:, :3].copy(), 'VEC3', 34962, bounds=True), TEXCOORD_0=g.add(uv(v, 3), 'VEC2', 34962, True), TEXCOORD_1=g.add(uv(v, 5), 'VEC2', 34962, True), COLOR_0=g.add(byte(np.sqrt(np.clip(v[:, 7:10] / TINT, 0, 1))), 'VEC3', 34962, True)), f, len(v))
    if n == 'floor':  # the light on the ground: things and people take the light of the place where they stand
        for t in f.reshape(-1, 3):
            p = v[t]; a, b, c = p[:, [0, 2, 5, 6]]
            if min(a[0], b[0], c[0]) > 28 or max(a[0], b[0], c[0]) < 0 or max(a[1], b[1], c[1]) < 0 or min(a[1], b[1], c[1]) > 22: continue
            m = max(2, int(max(np.ptp(p[:, 0]), np.ptp(p[:, 2])) / .12))
            for i in range(m):
                for j in range(m - i):
                    q = a + (b - a) * (i + .33) / m + (c - a) * (j + .33) / m; x, z = int(q[0] / CELL), int(q[1] / CELL)
                    if 0 <= x < WD and 0 <= z < H: shine[z, x] += L[int((1 - q[3]) * (len(L) - 1)), int(q[2] * (len(L) - 1))]; count[z, x] += 1
S = np.load(W / 'stuff.npz'); v, f = S['v'], S['f']; g.mesh('stuff', dict(POSITION=g.add(v[:, :3].copy(), 'VEC3', 34962, bounds=True), TEXCOORD_0=g.add(uv(v, 3), 'VEC2', 34962, True)), f, len(v)); g.write(OUT / 'villa.glb')
T = np.load(W / 'things.npz'); g = Glb()
for k in T.files:
    if not k.endswith('_v'): continue
    v, f = T[k], T[k[:-2] + '_f']; q = np.append(np.clip(np.round(v[:, 8:11] * 127), -127, 127).astype(np.int8), np.zeros((len(v), 1), np.int8), 1); g.mesh(k[:-2], dict(POSITION=g.add(v[:, :3].copy(), 'VEC3', 34962, bounds=True), NORMAL=g.add(q, 'VEC3', 34962, True), TEXCOORD_0=g.add(uv(v, 3), 'VEC2', 34962, True)), f, len(v))
g.write(OUT / 'things.glb')
A = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'; s = shine / np.maximum(count, 1)[..., None]
s[count == 0] = np.median(s[count > 0], 0)
rows = [''.join(A[min(61, int(round(float(q) / RANGE * 61)))] for c in row for q in c) for row in s]
(REPO / 'src/features/games/games/hideseek/view/shine.ts').write_text("/** Written by tools/games/hideseek/finish.py: the daylight on the ground, three signs (red, green, blue) for every half metre, a line for every half metre of z. */\nexport const SHINE: readonly string[] = [\n" + ''.join(f"  '{r}',\n" for r in rows) + "];\n")
print({f.name: f.stat().st_size // 1024 for f in OUT.iterdir()})
