"""Dev Top, step 4: small files for the phone (docs/GIANTBALL.md).
Usage: python finish.py <work folder of street.py> <repository>  ->  assets/games/giantball/{street.glb, cars.glb, tiles.jpg, light.jpg, cars.jpg, asphalt.jpg}, view/shine.ts"""
import json, pathlib, struct, sys
import numpy as np
from PIL import Image
W, REPO = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2]); OUT = REPO / 'assets/games/giantball'
RANGE, TINT = 4.0, 2.0   # the brightest light and tint a file can hold; the same numbers in view/street.ts
Image.open(W / 'tiles.png').convert('RGB').save(OUT / 'tiles.jpg', quality=86, optimize=True, subsampling=0)
L = np.load(W / 'light.npy').astype(np.float32)
def smooth(a, r=2, near=1.5, alike=.2):   # a little grain goes, edges of shadows and islands stay
    g = np.log(a + .03); out = np.zeros_like(a); weight = np.zeros(a.shape[:2] + (1,), np.float32)
    for dy in range(-r, r + 1):
        for dx in range(-r, r + 1):
            b = np.roll(a, (dy, dx), (0, 1)); far = ((np.roll(g, (dy, dx), (0, 1)) - g) ** 2).sum(-1, keepdims=True); w = np.exp(-(dx * dx + dy * dy) / (2 * near * near) - far / (2 * alike * alike)); out += b * w; weight += w
    return out / weight
L = smooth(L); x = np.clip(L / RANGE, 0, 1); srgb = np.where(x <= .0031308, x * 12.92, 1.055 * np.maximum(x, 1e-9) ** (1 / 2.4) - .055)
Image.fromarray((srgb * 255 + .5).astype(np.uint8)).save(OUT / 'light.jpg', quality=88, optimize=True)

class Glb:
    def __init__(s): s.out, s.views, s.accs, s.nodes, s.meshes, s.tris = bytearray(), [], [], [], [], 0
    def add(s, x, kind, target, norm=False, bounds=False):
        while len(s.out) % 4: s.out.append(0)
        stride = {}
        if target != 34963 and x.strides[0] % 4: x = np.concatenate([x, np.zeros((len(x), 1), x.dtype)], 1); stride = dict(byteStride=x.shape[1] * x.itemsize)
        s.views.append(dict(buffer=0, byteOffset=len(s.out), byteLength=x.nbytes, target=target, **stride)); s.out.extend(x.tobytes())
        a = dict(bufferView=len(s.views) - 1, componentType={'int8': 5120, 'uint8': 5121, 'uint16': 5123, 'uint32': 5125, 'float32': 5126}[x.dtype.name], count=len(x) if kind != 'SCALAR' else x.size, type=kind)
        if norm: a['normalized'] = True
        if bounds: a.update(min=x.min(0).tolist(), max=x.max(0).tolist())
        s.accs.append(a); return len(s.accs) - 1
    def mesh(s, name, at, f, n): s.meshes.append(dict(name=name, primitives=[dict(attributes=at, indices=s.add(f.astype(np.uint16 if n < 65536 else np.uint32), 'SCALAR', 34963))])); s.nodes.append(dict(name=name, mesh=len(s.meshes) - 1)); s.tris += f.size // 3; print(name, f.size // 3, 'triangles', n, 'points')
    def save(s, path):
        doc = dict(asset=dict(version='2.0', generator='tools/games/giantball/finish.py'), extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'], scene=0, scenes=[dict(nodes=list(range(len(s.nodes))))], nodes=s.nodes, meshes=s.meshes, accessors=s.accs, bufferViews=s.views, buffers=[dict(byteLength=len(s.out))])
        js = json.dumps(doc, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4); s.out += b'\0' * (-len(s.out) % 4); path.write_bytes(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(s.out)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(s.out), 0x004E4942) + s.out)
unit = lambda x: np.round(np.clip(x, 0, 1) * 65535).astype(np.uint16)
byte = lambda x: np.round(np.clip(x, 0, 1) * 255).astype(np.uint8)

Z = np.load(W / 'street.npz'); g = Glb()
for n in ('floor', 'solid', 'glow', 'board', 'team', 'wire'):
    v, f = Z[f'{n}_v'], Z[f'{n}_f']; at = dict(POSITION=g.add(v[:, :3].copy(), 'VEC3', 34962, bounds=True))
    if n in ('solid', 'glow'): at.update(TEXCOORD_0=g.add(unit(np.stack([v[:, 3], 1 - v[:, 4]], 1)), 'VEC2', 34962, True), COLOR_0=g.add(byte(np.sqrt(np.clip(v[:, 7:10] / TINT, 0, 1))), 'VEC3', 34962, True))
    if n in ('solid', 'floor'): at.update(TEXCOORD_1=g.add(unit(np.stack([v[:, 5], 1 - v[:, 6]], 1)), 'VEC2', 34962, True))
    g.mesh(n, at, f, len(v))
g.save(OUT / 'street.glb'); print(g.tris, 'triangles in the street')
# light over the ground, 4 m a sign: people and the ball take the light of the place where they are
v, f = Z['floor_v'], Z['floor_f'].reshape(-1, 3); NX, NZ = 16, 44; shine = np.zeros((NZ, NX, 3)); count = np.zeros((NZ, NX))
for t in f:
    a, b, c = v[t]; 
    for p in np.random.default_rng(1).dirichlet((1, 1, 1), 40): q = a * p[0] + b * p[1] + c * p[2]; i, j = int(np.clip((q[2] + 88) / 4, 0, NZ - 1)), int(np.clip((q[0] + 32) / 4, 0, NX - 1)); shine[i, j] += L[int(np.clip((1 - q[6]) * len(L), 0, len(L) - 1)), int(np.clip(q[5] * len(L), 0, len(L) - 1))]; count[i, j] += 1
A = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'; s = shine / np.maximum(count, 1)[..., None]
rows = [''.join(A[min(61, int(round(float(q) / RANGE * 61)))] for c in row for q in c) for row in s]
(REPO / 'src/features/games/games/giantball/view/shine.ts').write_text("/** Written by tools/games/giantball/finish.py: the baked light on the ground, three signs (red, green, blue) for 4 m, a line for 4 m. */\nexport const SHINE: readonly string[] = [\n" + ''.join(f"  '{r}',\n" for r in rows) + '];\n')

# ------------------------------------------------------------------ the three reduced CC0 cars (source/), with wheels, one picture for all
raw = (REPO / 'tools/games/giantball/source/cars.bin').read_bytes(); n = struct.unpack('<I', raw[:4])[0]; head = json.loads(raw[4:4 + n]); at_ = 4 + n; sheet = Image.new('RGB', (1024, 1024), (20, 21, 24)); g = Glb(); SC = 1.24  # a little larger than life, as everything in the street
def take(count, wide):
    global at_
    x = np.frombuffer(raw, '<f4', count * wide, at_).reshape(-1, wide); at_ += count * wide * 4; return x
def wheel(x, y, z, r):   # tyre, rim, five spokes; all colours from the free quarter of the picture
    v, uv = [], []; w = .24; s = np.sign(x)
    def tri(*q): v.extend(q)
    ring = lambda rad, off: [(x + s * off, y + np.sin(a) * rad, z + np.cos(a) * rad) for a in np.linspace(0, 2 * np.pi, 15)]
    def band(a, b, tone):
        for i in range(14): q = [a[i], a[i + 1], b[i + 1], b[i]]; q = q if s > 0 else q[::-1]; v.extend([q[0], q[1], q[2], q[0], q[2], q[3]]); uv.extend([tone] * 6)
    dark, light, hole = (.55, .95), (.7, .95), (.85, .95)
    band(ring(r, -w / 2), ring(r, w / 2 - .03), dark); band(ring(r, w / 2 - .03), ring(r * .7, w / 2), dark); band(ring(r * .7, w / 2), ring(r * .64, w / 2), light); band(ring(r * .64, w / 2 - .04), ring(0, w / 2 - .04), hole)
    for k in range(5):
        a = k * 2 * np.pi / 5; c, d = np.array([0, np.sin(a), np.cos(a)]), np.array([0, np.cos(a), -np.sin(a)]); o = np.array([x + s * (w / 2 - .01), y, z]); q = [o + d * .05 * r, o + c * r * .66 + d * .09 * r, o + c * r * .66 - d * .09 * r, o - d * .05 * r]; q = q if s < 0 else q[::-1]; v.extend([q[0], q[1], q[2], q[0], q[2], q[3]]); uv.extend([light] * 6)
    return np.array(v, np.float32), np.array(uv, np.float32)
for i, h in enumerate(head):
    P, N, U = take(h['corners'], 3), take(h['corners'], 3), take(h['corners'], 2); [take(h['far'], k) for k in (3, 3, 2)]
    ox, oy = i % 2 * .5, i // 2 * .5; sheet.paste(Image.open(REPO / f"tools/games/giantball/source/{h['name']}.jpg"), (int(ox * 1024), int(oy * 1024))); U = np.stack([ox + np.clip(U[:, 0], .002, .998) * .5, oy + np.clip(U[:, 1], .002, .998) * .5], 1); Ps, Ns, Us = [P], [N], [U]
    for x, y, z, r in h['wheels']:
        for s in (1, -1): v, u = wheel(s * abs(x), r, z, r); t = v.reshape(-1, 3, 3); c = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]); c /= np.linalg.norm(c, axis=1, keepdims=True) + 1e-9; Ps.append(v); Ns.append(np.repeat(c, 3, 0)); Us.append(u)
    V = np.concatenate([np.concatenate(Ps) * SC, np.concatenate(Ns), np.concatenate(Us)], 1); V[:, 2] *= 1; V, inv = np.unique(V.round(4), axis=0, return_inverse=True)
    g.mesh(h['name'], dict(POSITION=g.add(V[:, :3].astype(np.float32), 'VEC3', 34962, bounds=True), NORMAL=g.add(np.round(V[:, 3:6] * 127).astype(np.int8), 'VEC3', 34962, True), TEXCOORD_0=g.add(unit(V[:, 6:8]), 'VEC2', 34962, True)), inv.ravel(), len(V))
px = np.asarray(sheet).copy(); px[512:, 512:] = (24, 25, 29); px[512:, 672:768] = (196, 200, 210); px[512:, 820:] = (12, 12, 15); Image.fromarray(px).save(OUT / 'cars.jpg', quality=86, optimize=True); g.save(OUT / 'cars.glb')
Image.open(REPO / 'tools/games/giantball/source/asphalt_c.jpg').convert('RGB').save(OUT / 'asphalt.jpg', quality=84, optimize=True)
print({f.name: f.stat().st_size // 1024 for f in OUT.iterdir()}, 'KB')
