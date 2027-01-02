"""Hangisi Sahte (hideseek), last step: small files for the phone (docs/HIDE-SEEK.md).
Usage: python finish.py <work folder of school.py and props.py> <repository> [--place museum|toyshop] [things]  ->  assets/games/hideseek/{school.glb, things.glb, tiles.jpg, light.jpg, flicker.jpg, still.jpg, things.jpg}, view/shine.ts"""
import json, pathlib, struct, sys
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt, gaussian_filter
W, REPO = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2]); AT = sys.argv[sys.argv.index('--place') + 1] if '--place' in sys.argv else 'school'; W = W if AT == 'school' else W / AT; OUT = REPO / ('assets/games/hideseek' + ('' if AT == 'school' else AT)); OUT.mkdir(exist_ok=True)
RANGE = 2.0  # the brightest light the pictures can hold; `RANGE` in view/school.ts
TINT = 2.0   # tints go up to twice as bright; `TINT` in view/school.ts
def smooth(a, r=4, near=2.4, alike=.42):
    """The bake is grainy: every point becomes the mean of neighbours whose surroundings are alike (compared after a first blur, so that a grain is no edge); edges of shadows stay. Twice."""
    for turn_ in range(2):
        p = np.pad(a, ((r, r), (r, r), (0, 0)), 'edge'); g = np.log(gaussian_filter(p, (1.5 - .6 * turn_, 1.5 - .6 * turn_, 0)) + .02); out = np.zeros_like(p); weight = np.zeros(p.shape[:2] + (1,), np.float32)
        for dy in range(-r, r + 1):
            for dx in range(-r, r + 1):
                b = np.roll(p, (dy, dx), (0, 1)); far = ((np.roll(g, (dy, dx), (0, 1)) - g) ** 2).sum(-1, keepdims=True); w = np.exp(-(dx * dx + dy * dy) / (2 * near * near) - far / (2 * alike * alike)); out += b * w; weight += w
        a = (out / weight)[r:-r, r:-r]
    return a
def inside(q):
    """Floors, ceilings and walls reach into the wall beside them (up to 15 cm, 5 points): in there it is black or as bright as outdoors. Those rows take the light of the first ones in the room."""
    for turn_ in range(4):
        if len(q) > 16:
            m = [float(np.median(r.mean(-1))) + .002 for r in q[:7]]; hidden = [k for k in range(5) if not .6 < m[k] / m[6] < 1.7]
            if hidden: q = np.concatenate([np.repeat(q[hidden[-1] + 2][None], hidden[-1] + 2, 0), q[hidden[-1] + 2:]])
        q = np.rot90(q)
    return q
def tidy(a):
    """Patch by patch, so that nothing runs from one surface into another: dark places under and inside something take the nearest light, then smoothed; one point more all round."""
    out = np.zeros_like(a)
    for x, y, w, h, _ in PATCHES:
        q = a[y:y + h, x:x + w]; dark = q.max(-1) < 1e-3
        if dark.any() and not dark.all(): i, j = distance_transform_edt(dark, return_distances=False, return_indices=True); q = q[i, j]
        q = inside(q)
        if min(w, h) > 5: q = smooth(q)
        elif max(w, h) < 8: q = q * .5 + q.mean((0, 1), keepdims=True) * .5
        out[y - 1:y + h + 1, x - 1:x + w + 1] = np.pad(q, ((1, 1), (1, 1), (0, 0)), 'edge')
    return out
class Glb:
    def __init__(s): s.out = bytearray(); s.views, s.accs, s.nodes, s.meshes, s.tris = [], [], [], [], 0
    def add(s, x, kind, target, norm=False, bounds=False):
        while len(s.out) % 4: s.out.append(0)
        stride = {}
        if target != 34963:
            if x.strides[0] % 4: x = np.concatenate([x, np.zeros((len(x), 4 - x.shape[1] * x.itemsize % 4), x.dtype)] if x.itemsize == 1 else [x, np.zeros((len(x), 1), x.dtype)], 1)
            x = np.ascontiguousarray(x); stride = dict(byteStride=x.shape[1] * x.itemsize)
        s.views.append(dict(buffer=0, byteOffset=len(s.out), byteLength=x.nbytes, target=target, **stride)); s.out.extend(x.tobytes()); n = dict(VEC2=2, VEC3=3, VEC4=4).get(kind)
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
uv = lambda v, i: unit(np.stack([v[:, i], 1 - v[:, i + 1]], 1)); side = lambda n: np.append(np.clip(np.round(n * 127), -127, 127).astype(np.int8), np.zeros((len(n), 1), np.int8), 1)
g = Glb()
for p in sorted((W / 'props/things').glob('*.npz')):
    q = np.load(p); v, f = q['v'], q['f']; g.mesh(p.stem, dict(POSITION=g.add(v[:, :3].astype(np.float32), 'VEC3', 34962, bounds=True), NORMAL=g.add(side(v[:, 3:6]), 'VEC3', 34962, True), TEXCOORD_0=g.add(unit(v[:, 6:8]), 'VEC2', 34962, True), COLOR_0=g.add(byte(np.repeat(q['ao'][:, None], 3, 1)), 'VEC3', 34962, True)), f, len(v))
print('things', g.tris, 'triangles'); g.write(OUT / 'things.glb'); Image.open(W / 'props/things.png').convert('RGB').save(OUT / 'things.jpg', quality=85, optimize=True)
if 'things' in sys.argv: sys.exit()  # only the things again
PATCHES = np.load(W / 'school.npz')['patches'].astype(int)
def srgb(x): x = np.clip(x, 0, 1); return np.where(x <= .0031308, x * 12.92, 1.055 * np.maximum(x, 1e-9) ** (1 / 2.4) - .055)
def eight(x): rg = np.random.default_rng(1); return np.clip(srgb(x) * 255 + rg.random((*x.shape[:2], *[1] * (x.ndim - 2))), 0, 255).astype(np.uint8)  # a little noise: no steps in the dark
S_, F_ = [tidy(np.load(W / f'{k}.npy').astype(np.float32)) for k in ('steady', 'flicker')]
Image.fromarray(eight(S_ / RANGE)).save(OUT / 'light.jpg', quality=88, optimize=True, subsampling=0)
grey = F_.mean(-1); Image.fromarray(eight(grey / RANGE)).save(OUT / 'flicker.jpg', quality=78, optimize=True)
Image.open(W / 'tiles.png').convert('RGB').save(OUT / 'tiles.jpg', quality=85, optimize=True); Image.open(W / 'props/decor.png').convert('RGB').save(OUT / 'still.jpg', quality=82, optimize=True)

Z = np.load(W / 'school.npz'); g = Glb(); CELL = .5; H, WD = 46, 72; shine = np.zeros((H, WD, 4)); count = np.zeros((H, WD))
rooms = [k[:-2] for k in Z.files if k.endswith('_v')]
for n in rooms:
    v, f = Z[f'{n}_v'], Z[f'{n}_f']; f = f.reshape(-1, 3); f = f[~np.isnan(v[f][:, :, 0]).any(1)].reshape(-1, *Z[f'{n}_f'].shape[1:]); v = np.nan_to_num(v)  # a wire without a length has no place
    at = dict(POSITION=g.add(v[:, :3].astype(np.float32), 'VEC3', 34962, bounds=True))
    if n.endswith('+'):  # what stands still: its own picture, the light in its points
        a = Z[f'{n}_a']; c = np.concatenate([Z['still_steady'][a], Z['still_flicker'][a].mean(-1, keepdims=True)], 1) / RANGE
        at |= dict(NORMAL=g.add(side(v[:, 3:6]), 'VEC3', 34962, True), TEXCOORD_0=g.add(unit(v[:, 6:8]), 'VEC2', 34962, True), COLOR_0=g.add(byte(np.sqrt(np.clip(c, 0, 1))), 'VEC4', 34962, True))
    elif n in ('glow', 'glass'): at |= dict(TEXCOORD_0=g.add(unit(v[:, 3:5]), 'VEC2', 34962, True), COLOR_0=g.add(byte(v[:, 7:10] / TINT), 'VEC3', 34962, True))
    else:
        at |= dict(NORMAL=g.add(side(v[:, 10:13]), 'VEC3', 34962, True), TEXCOORD_0=g.add(uv(v, 3), 'VEC2', 34962, True), TEXCOORD_1=g.add(uv(v, 5), 'VEC2', 34962, True), COLOR_0=g.add(byte(np.sqrt(np.clip(v[:, 7:10] / TINT, 0, 1))), 'VEC3', 34962, True))
        for t in f.reshape(-1, 3):  # the light on the ground: things and people take the light of the place where they stand
            p = v[t]
            if abs(p[:, 1]).max() > .003: continue
            a, b, c = p[:, [0, 2, 5, 6]]; m = max(2, int(max(np.ptp(p[:, 0]), np.ptp(p[:, 2])) / .1))
            for i in range(m):
                for j in range(m - i):
                    q = a + (b - a) * (i + .33) / m + (c - a) * (j + .33) / m; x, z = int(q[0] / CELL), int(q[1] / CELL)
                    if 0 <= x < WD and 0 <= z < H: y_, x_ = int((1 - q[3]) * (len(S_) - 1)), int(q[2] * (len(S_) - 1)); shine[z, x] += [*S_[y_, x_], grey[y_, x_]]; count[z, x] += 1
    g.mesh(n, at, f, len(v))
print('school', g.tris, 'triangles'); g.write(OUT / ('school.glb' if AT == 'school' else 'place.glb'))
A = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'; s = shine / np.maximum(count, 1)[..., None]; i, j = distance_transform_edt(count < 1, return_distances=False, return_indices=True); s = s[i, j]
rows = [''.join(A[min(61, int(round(math_ * 61)))] for c in row for math_ in np.sqrt(np.clip(c / RANGE, 0, 1)).tolist()) for row in s]
(REPO / f'src/features/games/games/hideseek/view/shine{"" if AT == "school" else AT.capitalize()}.ts').write_text("/** Written by tools/games/hideseek/finish.py: the light on the ground, four signs (red, green, blue, what flickers; square roots) for every half metre, a line for every half metre of z. */\nexport const SHINE: readonly string[] = [\n" + ''.join(f"  '{r}',\n" for r in rows) + '];\n')
print({f.name: f.stat().st_size // 1024 for f in OUT.iterdir()})
