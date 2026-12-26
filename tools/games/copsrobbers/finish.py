"""Hırsız Polis, the neighbourhood of the game, step 3: small files for the phone.
  python tools/games/copsrobbers/finish.py <work folder> <repository>   -> assets/games/copsrobbers/{town.glb, tiles.jpg, leaves.png, ground.jpg, light_<day>.jpg}, view/light.ts"""
import base64, json, pathlib, struct, sys
import bpy, numpy as np
from PIL import Image
W, REPO = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2]); OUT = REPO / 'assets/games/copsrobbers'; OUT.mkdir(parents=True, exist_ok=True); DAYS = ['noon', 'golden', 'night', 'cloudy']
RANGE, TINT = 4.0, 2.0   # the brightest light and tint a file can hold; the same numbers in view/town.ts
# ---------------------------------------------------------------- pictures
Image.open(W / 'atlas.png').convert('RGB').save(OUT / 'tiles.jpg', quality=88, optimize=True, subsampling=0); Image.open(W / 'ground.png').save(OUT / 'ground.jpg', quality=84, optimize=True)
l = np.asarray(Image.open(W / 'leaves.png').resize((1024, 1024))).astype(np.float32); a = l[..., 3:] / 255; c = l[..., :3].copy(); solid = a[..., 0] > .5   # the colour runs on under the clear part, so no dark rim appears from far
for _ in range(12):
    n = np.zeros_like(c); k = np.zeros(solid.shape + (1,))
    for d in ((0, 1), (0, -1), (1, 0), (-1, 0)): m = np.roll(solid, d, (0, 1))[..., None]; n += np.roll(c, d, (0, 1)) * m; k += m
    new = (~solid) & (k[..., 0] > 0); c[new] = (n / np.maximum(k, 1))[new]; solid |= new
c[~solid] = (60, 90, 45); Image.fromarray(np.uint8(np.concatenate([c, l[..., 3:]], 2))).quantize(255, method=Image.Quantize.FASTOCTREE).save(OUT / 'leaves.png', optimize=True)
def smooth(a, r=2, near=1.5, alike=.22):   # a little grain goes, edges of shadows and islands stay
    g = np.log(a + .03); out = np.zeros_like(a); weight = np.zeros(a.shape[:2] + (1,), np.float32)
    for dy in range(-r, r + 1):
        for dx in range(-r, r + 1): b = np.roll(a, (dy, dx), (0, 1)); far = ((np.roll(g, (dy, dx), (0, 1)) - g) ** 2).sum(-1, keepdims=True); w = np.exp(-(dx * dx + dy * dy) / (2 * near * near) - far / (2 * alike * alike)); out += b * w; weight += w
    return out / weight
code = lambda L: np.where((x := np.clip(L / RANGE, 0, 1)) <= .0031308, x * 12.92, 1.055 * np.maximum(x, 1e-9) ** (1 / 2.4) - .055)
import concurrent.futures as cf
def light(d):
    out = []
    for kind, q in (('light', 86), ('ground', 88)):
        L = np.maximum(np.load(W / f'{kind}_{d}.npy').astype(np.float32), 0); L = smooth(smooth(L, 2, 1.5, .3 if d in ('night', 'cloudy') else .22)); Image.fromarray(np.uint8(code(L) * 255 + .5)).save(OUT / f'{kind}_{d}.jpg', quality=q, optimize=True); out.append(f"{kind}_{d} {(OUT / f'{kind}_{d}.jpg').stat().st_size // 1024} KB")
    return out
if 'model' not in sys.argv: 
  with cf.ThreadPoolExecutor(2) as ex: print(*[x for r in ex.map(light, DAYS) for x in r], sep=', ')
# ---------------------------------------------------------------- the model
class Glb:
    def __init__(s): s.out, s.views, s.accs, s.nodes, s.meshes = bytearray(), [], [], [], []
    def add(s, x, kind, target, norm=False, bounds=False):
        while len(s.out) % 4: s.out.append(0)
        stride = {}
        if target != 34963 and x.strides[0] % 4: x = np.concatenate([x, np.zeros((len(x), (-x.strides[0] % 4) // x.itemsize), x.dtype)], 1); stride = dict(byteStride=x.shape[1] * x.itemsize)
        s.views.append(dict(buffer=0, byteOffset=len(s.out), byteLength=x.nbytes, target=target, **stride)); s.out.extend(x.tobytes())
        a = dict(bufferView=len(s.views) - 1, componentType={'int8': 5120, 'uint8': 5121, 'int16': 5122, 'uint16': 5123, 'uint32': 5125, 'float32': 5126}[x.dtype.name], count=len(x) if kind != 'SCALAR' else x.size, type=kind)
        if norm: a['normalized'] = True
        if bounds: a.update(min=x.min(0).tolist(), max=x.max(0).tolist())
        s.accs.append(a); return len(s.accs) - 1
    def mesh(s, name, at, f, n): s.meshes.append(dict(name=name, primitives=[dict(attributes=at, indices=s.add(f.astype(np.uint16 if n < 65536 else np.uint32), 'SCALAR', 34963))])); s.nodes.append(dict(name=name, mesh=len(s.meshes) - 1)); print(name, f.size // 3, 'triangles', n, 'points')
    def part(s, name, at, v, q):   # its own corners, cut out of the arrays that `make` gives
        u, inv = np.unique(q, return_inverse=True); s.mesh(name, make(v[u]), inv.reshape(-1, 3), len(u))
    def save(s, path):
        doc = dict(asset=dict(version='2.0', generator='tools/games/copsrobbers/finish.py'), extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'], scene=0, scenes=[dict(nodes=list(range(len(s.nodes))))], nodes=s.nodes, meshes=s.meshes, accessors=s.accs, bufferViews=s.views, buffers=[dict(byteLength=len(s.out))])
        js = json.dumps(doc, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4); s.out += b'\0' * (-len(s.out) % 4); path.write_bytes(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(s.out)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(s.out), 0x004E4942) + s.out)
unit = lambda x: np.round(np.clip(x, 0, 1) * 65535).astype(np.uint16); byte = lambda x: np.round(np.clip(x, 0, 1) * 255).astype(np.uint8)
bpy.ops.wm.open_mainfile(filepath=str(W / 'town.blend')); g = Glb()
def corners(name):
    me = bpy.data.objects[name].data; me.calc_loop_triangles(); tri = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('loops', tri); lv = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', lv); co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); p = co.reshape(-1, 3)[lv]; p = np.stack([p[:, 0], p[:, 2], -p[:, 1]], 1)
    def uv(k): a = np.empty(len(me.loops) * 2, np.float32); me.uv_layers[k].data.foreach_get('uv', a); return a.reshape(-1, 2)
    def col(k): a = np.empty(len(me.loops) * 4, np.float32); me.color_attributes[k].data.foreach_get('color', a); return a.reshape(-1, 4)
    return p, tri, uv, col, lv
def welded(rows, tri): u, inv = np.unique(rows, axis=0, return_inverse=True); return u, inv.ravel()[tri]
for name in ('solid', 'far'):
    p, tri, uv, col, _ = corners(name); t, k = col('tint'), col('kind'); L = uv('light') if name == 'solid' else np.zeros((len(p), 2), np.float32); U = uv('UVMap'); tile = k[:, 0]; free = tile > 30
    # a tiling surface may begin anywhere: whole turns are taken off for every face, so that small numbers remain
    f = tri.reshape(-1, 3)
    me = bpy.data.objects[name].data; ls = np.empty(len(me.polygons), np.int32); lt = ls.copy(); me.polygons.foreach_get('loop_start', ls); me.polygons.foreach_get('loop_total', lt); lo = np.minimum.reduceat(U, ls); U = U - np.repeat(np.floor(lo), lt, 0) * (~free)[:, None]
    rows = np.concatenate([p.round(3), U.round(4), L.round(5), t.round(3), k[:, :2].round(2)], 1); v, idx = welded(rows, tri)
    def make(v):
        at = dict(POSITION=g.add(np.round(v[:, :3] * (400 if name == 'solid' else 200)).astype(np.int16), 'VEC3', 34962, bounds=True), TEXCOORD_0=g.add(v[:, 3:5].astype(np.float32), 'VEC2', 34962), COLOR_0=g.add(np.concatenate([byte(np.sqrt(np.clip(v[:, 7:10] / TINT, 0, 1))), byte(v[:, 10:11])], 1), 'VEC4', 34962, True), TEXCOORD_2=g.add(np.stack([v[:, 11], v[:, 12] * 200], 1).astype(np.uint8), 'VEC2', 34962))
        if name == 'solid': at['TEXCOORD_1'] = g.add(unit(np.stack([v[:, 5], 1 - v[:, 6]], 1)), 'VEC2', 34962, True)
        return at
    at = make(v) if name == 'far' else None
    if name == 'solid': print('light map used', round(100 * np.abs((a := L[f[:, 1]] - L[f[:, 0]])[:, 0] * (b := L[f[:, 2]] - L[f[:, 0]])[:, 1] - a[:, 1] * b[:, 0]).sum() / 2), '%')
    q = idx.reshape(-1, 3)
    if name == 'far': g.mesh(name, at, q, len(v))
    else:   # six parts of the town, so that what lies behind the camera is not drawn; thin things (rails, wires, clothes pegs) apart, weak phones leave the far ones out
        P = v[:, :3][q]; mid = P.mean(1); e = np.linalg.norm(np.roll(P, 1, 1) - P, axis=2); area = np.linalg.norm(np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]), axis=1) / 2; thin = 2 * area / np.maximum(e.max(1), 1e-6) < .034; cell = np.clip((mid[:, 0] + 40) // 26.67, 0, 2).astype(int) + 3 * (mid[:, 2] > 0)
        for part, sel in (('solid', ~thin), ('thin', thin)):
            for c in range(6): g.part(f'{part}{c}', at, v, q[(cell == c) & sel])
    print('largest repeat', np.abs(v[v[:, 11] < 30, 3:5]).max().round(1))
p, tri, uv, col, lv = corners('leaves'); grid = {d: np.load(W / f'grid_{d}.npz') for d in DAYS}; card = lv // 4; shade = col('shade')[:, 0]; U = uv('UVMap'); mid = np.zeros((card.max() + 1, 3)); np.add.at(mid, card, p / 4); lum = np.stack([grid[d]['leaves'][card] for d in DAYS], 1) * shade[:, None]
rows = np.concatenate([p.round(3), U.round(4), lum.round(3)], 1); v, idx = welded(rows, tri); g.mesh('leaves', dict(POSITION=g.add(v[:, :3].astype(np.float32), 'VEC3', 34962, bounds=True), TEXCOORD_0=g.add(unit(np.stack([v[:, 3], 1 - v[:, 4]], 1)), 'VEC2', 34962, True), COLOR_0=g.add(byte(np.sqrt(np.clip(v[:, 5:9] / RANGE, 0, 1))), 'VEC4', 34962, True)), idx, len(v))
g.save(OUT / 'town.glb')
# ---------------------------------------------------------------- light for people: sun or shade (a sign for a metre), sky and lamps (three signs for two metres)
A = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'; out = []
for d in DAYS:
    q = grid[d]; suns = [''.join('0123456789'[int(round(x * 9))] for x in row) for row in q['sun'].reshape(-1, 57)]; pr = [''.join(A[min(61, int(round(np.sqrt(max(0, x) / RANGE) * 61)))] for x in row.reshape(-1)) for row in q['probes']]; b = q['dir']; n = lambda a: '[' + ', '.join(f'{x:.3f}' for x in a) + ']'
    out.append(f"  {d}: {{\n    dir: {n((b[0], b[2], -b[1]))}, sun: {n(q['light'])}, high: {n(q['high'])}, low: {n(q['low'])},\n    street: '{''.join(suns[:38]) if q['sun'].any() else ''}',\n    roofs: '{''.join(suns[38:]) if q['sun'].any() else ''}',\n    sky: '{''.join(pr)}',\n  }},")
halos = json.load(open(W / 'lamps.json')) if (W / 'lamps.json').exists() else []
HALOS = '/** Lamps that shine into the camera: x, y, z, how big, 1 = blue (the police station). */\nexport const HALOS: readonly (readonly [number, number, number, number, 0 | 1])[] = [' + ', '.join(f'[{a[0]:.2f}, {a[2] + (.32 if w == 105 else -.02):.2f}, {-a[1]:.2f}, {3.0 if w == 105 else 1.3 if w < 40 else 1.7}, {1 if c[2] > .9 else 0}]' for a, c, w, _s, k in halos) + '];\n'
(REPO / 'src/features/games/games/copsrobbers/view/light.ts').write_text("/** Written by tools/games/copsrobbers/finish.py: where the sun stands, what the sky gives, and for people the sun (a sign for 1 m, 57 x 38, first the street, then the roofs) and the light of the sky and the lamps (three signs for 2 m, 29 x 19). */\nexport interface DayLight { dir: readonly [number, number, number]; sun: readonly [number, number, number]; high: readonly [number, number, number]; low: readonly [number, number, number]; street: string; roofs: string; sky: string }\nexport const LIGHT: Record<'noon' | 'golden' | 'night' | 'cloudy', DayLight> = {\n" + '\n'.join(out) + '\n};\n' + HALOS)
print({f.name: f.stat().st_size // 1024 for f in OUT.iterdir()}, 'KB')
