"""Small files for the phone from a baked hall (docs/GAME-LOBBY.md).
Usage: python finish.py <work folder of build.py> <repository> <game>  ->  assets/games/<game>/{lobby.glb, lobby_light.jpg}, <game>/lobby/shine.ts"""
import json, pathlib, struct, sys
import numpy as np
from PIL import Image

GAME = sys.argv[3]; W, REPO = pathlib.Path(sys.argv[1]) / GAME, pathlib.Path(sys.argv[2])
OUT = REPO / f'assets/games/{GAME}'
# the brightest light the picture can hold; `RANGE` in kit/lobby/room.ts
RANGE = 3.0
L = np.load(W / 'light.npy').astype(np.float32)
# the bake is a little grainy: smoothed where neighbours are nearly alike, edges of shadows and islands stay (a bilateral filter)
def smooth(a, r=3, near=1.8, alike=.22):
    g = np.log(a + .04); out = np.zeros_like(a); weight = np.zeros(a.shape[:2] + (1,), np.float32)
    for dy in range(-r, r + 1):
        for dx in range(-r, r + 1):
            b = np.roll(a, (dy, dx), (0, 1)); far = ((np.roll(g, (dy, dx), (0, 1)) - g) ** 2).sum(-1, keepdims=True)
            w = np.exp(-(dx * dx + dy * dy) / (2 * near * near) - far / (2 * alike * alike)); out += b * w; weight += w
    return out / weight
# single dots of light that a lamp behind a corner left behind: brighter than nearly everything around them
def calm(a):
    for _ in range(3):
        own = a.mean(-1); lum = np.stack([np.roll(own, (y, x), (0, 1)) for y in range(-2, 3) for x in range(-2, 3) if x or y]); lone = (own > .02) & ((lum > own * .75).sum(0) < 7) & ((lum > own * .12).sum(0) > 9)
        ys, xs = np.nonzero(lone); near = np.stack([a[(ys + y) % len(a), (xs + x) % len(a)] for y in range(-2, 3) for x in range(-2, 3) if x or y]); order = np.argsort(near.mean(-1), 0)[12]; a = a.copy(); a[ys, xs] = near[order, np.arange(len(ys))]
    return a
L[..., :3] = smooth(smooth(calm(L[..., :3])))
x = np.clip(L / RANGE, 0, 1)
srgb = np.where(x <= .0031308, x * 12.92, 1.055 * np.maximum(x, 1e-9) ** (1 / 2.4) - .055)
Image.fromarray((srgb * 255 + .5).astype(np.uint8)).save(OUT / 'lobby_light.jpg', quality=88, optimize=True)

Z = np.load(W / 'hall.npz')
out, views, accs, nodes, meshes, tris = bytearray(), [], [], [], [], 0
def add(x, kind, target, norm=False, bounds=False):
    while len(out) % 4: out.append(0)
    stride = {} if target == 34963 or x.strides[0] % 4 == 0 else None
    if stride is None: x = np.concatenate([x, np.zeros((len(x), 1), x.dtype)], 1); stride = dict(byteStride=x.shape[1] * x.itemsize)
    views.append(dict(buffer=0, byteOffset=len(out), byteLength=x.nbytes, target=target, **stride)); out.extend(x.tobytes())
    a = dict(bufferView=len(views) - 1, componentType={'uint8': 5121, 'uint16': 5123, 'uint32': 5125, 'float32': 5126}[x.dtype.name], count=len(x) if kind != 'SCALAR' else x.size, type=kind)
    if norm: a['normalized'] = True
    if bounds: a.update(min=x.min(0).tolist(), max=x.max(0).tolist())
    accs.append(a); return len(accs) - 1
unit = lambda x: np.round(np.clip(x, 0, 1) * 65535).astype(np.uint16)
TINT = 3.0  # tints go up to three times as bright; `TINT` in kit/lobby/room.ts
size = json.load(open(W / 'size.json')); SIZE = (int(size['h']), int(size['w']))
shine = np.zeros((*SIZE, 3)); count = np.zeros(SIZE)
for g in ('floor', 'solid', 'plants', 'glow'):
    v, f = Z[f'{g}_v'], Z[f'{g}_f']; i = f.astype(np.uint16 if len(v) < 65536 else np.uint32); tris += len(f) // 3
    at = dict(POSITION=add(v[:, :3].copy(), 'VEC3', 34962, bounds=True), TEXCOORD_0=add(unit(np.stack([v[:, 3], 1 - v[:, 4]], 1)), 'VEC2', 34962, True), TEXCOORD_1=add(unit(np.stack([v[:, 5], 1 - v[:, 6]], 1)), 'VEC2', 34962, True), COLOR_0=add(np.round(np.sqrt(np.clip(v[:, 7:10] / TINT, 0, 1)) * 255).astype(np.uint8), 'VEC3', 34962, True))
    meshes.append(dict(name=g, primitives=[dict(attributes=at, indices=add(i, 'SCALAR', 34963))])); nodes.append(dict(name=g, mesh=len(meshes) - 1)); print(g, len(f) // 3, 'triangles', len(v), 'points')
    if g == 'floor':
        for t in f.reshape(-1, 3):
            c = v[t].mean(0); a, b = int(c[2]), int(c[0]); px = L[int((1 - c[6]) * (len(L) - 1)), int(c[5] * (len(L) - 1))]; shine[a, b] += px; count[a, b] += 1
doc = dict(asset=dict(version='2.0', generator='tools/games/lobby/finish.py'), extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'], scene=0, scenes=[dict(nodes=list(range(len(nodes))))], nodes=nodes, meshes=meshes, accessors=accs, bufferViews=views, buffers=[dict(byteLength=len(out))])
js = json.dumps(doc, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4); out += b'\0' * (-len(out) % 4)
(OUT / 'lobby.glb').write_bytes(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(out)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(out), 0x004E4942) + out)

# the light on the floor, a letter triple a metre (0..61 = 0..RANGE): people take the light of the place where they stand
A = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'
s = shine / np.maximum(count, 1)[..., None]
rows = [''.join(A[min(61, int(round(float(q) / RANGE * 61)))] for c in row for q in c) for row in s]
(REPO / f'src/features/games/games/{GAME}/lobby/shine.ts').write_text("/** Written by tools/games/lobby/finish.py: the baked light on the floor, three signs (red, green, blue) a metre, a line a metre of z. */\nexport const SHINE: readonly string[] = [\n" + ''.join(f"  '{r}',\n" for r in rows) + "];\n")
print(tris, 'triangles,', [(f.name, f.stat().st_size // 1024) for f in OUT.glob('lobby*')], 'KB')
