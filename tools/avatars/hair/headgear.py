"""The costume headgear over the strand hair: crowns, circlets, helmets and hats lose the painted hair and beard they were first built with, and lie over one of the
hairstyles of `build.py`, which takes every hair colour and swings. Needs numpy and pillow.

python3 tools/avatars/hair/headgear.py <folder with the pieces of tools/free-clothes, as cmake.py and polish.py leave them> assets/avatars/clothes [ids]

Writes `<id>.glb`, `<id>_base.jpg` (the headgear alone) and, where the hair must go in under a rim, `<id>_under.glb` (the hairstyle cut and pressed in there).
"""
import base64
import json
import re
import struct
import sys
from pathlib import Path

import numpy as np
from PIL import Image

KINDS = {5126: 'f4', 5123: 'u2', 5125: 'u4', 5121: 'u1', 5122: 'i2', 5120: 'i1'}
SIZES = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}

# tiles: the quarters of the picture that hold the headgear (column, row); ring: the quarter whose lower edge is the opening the head goes into.
# brim: how far down that quarter the cone goes, below it is the brim.
# circlet: taken from the queen's, laid on the hair at this height; tone: its metal.
GEAR = {
    'male_hair_king_crown': dict(hair='male_hair_long_waves', tiles=[(0, 1)], ring=(0, 1), crown=True),
    'male_hair_viking_helmet': dict(hair='male_hair_long_waves', tiles=[(1, 0), (0, 1)], ring=(1, 0), horns=True),
    'male_hair_wizard_hat': dict(hair='male_hair_long_waves', tiles=[(1, 0)], ring=(1, 0), brim=.25),
    'female_hair_viking_helmet': dict(hair='female_hair_long_brown', tiles=[(1, 0), (0, 1), (1, 1)], ring=(1, 0)),
    'female_hair_witch_hat': dict(hair='female_hair_long_brown', tiles=[(1, 0), (1, 1)], ring=(1, 0), brim=.5),
    'female_hair_queen_crown': dict(hair='female_hair_auburn_bob_bangs', circlet=0.0),
    'female_hair_princess_braid': dict(hair='female_hair_side_braid', circlet=0.0),
    'female_hair_goddess_bun': dict(hair='female_hair_braided_updo', circlet=0.0),
    'female_hair_elf_hair': dict(hair='female_hair_half_up', circlet=0.0, tone='#c9d2dc'),
}


def read(path):
    b = Path(path).read_bytes()
    n = struct.unpack('<I', b[12:16])[0]
    doc, data = json.loads(b[20:20 + n]), b[28 + n:]

    def take(i):
        a = doc['accessors'][i]
        v = doc['bufferViews'][a['bufferView']]
        t, c = np.dtype(KINDS[a['componentType']]), SIZES[a['type']]
        return np.ndarray((a['count'], c), t, data, v.get('byteOffset', 0) + a.get('byteOffset', 0), (v.get('byteStride') or t.itemsize * c, t.itemsize)).copy()

    p = doc['meshes'][0]['primitives'][0]
    return doc, {k: take(i) for k, i in p['attributes'].items()}, take(p['indices']).reshape(-1, 3).astype(np.int64), take(doc['skins'][0]['inverseBindMatrices'])


def write(path, name, doc, at, tri, bind, look, mask):
    used, tri = np.unique(tri, return_inverse=True)
    tri = tri.reshape(-1, 3)
    at = {k: v[used] for k, v in at.items()}
    rows = []
    for k, v in at.items():
        kind = {'f': 5126, 'u2': 5123, 'u1': 5121, 'i1': 5120}['f' if v.dtype.kind == 'f' else v.dtype.str[1:]]
        more = dict(min=v.min(0).tolist(), max=v.max(0).tolist()) if k == 'POSITION' else {} if v.dtype.kind == 'f' or k == 'JOINTS_0' else dict(normalized=True)
        rows.append((v, kind, f'VEC{v.shape[1]}', 34962, more))
    rows += [(tri.astype(np.uint16).ravel(), 5123, 'SCALAR', 34963, {}), (bind, 5126, 'MAT4', None, {})]
    data, views, accs = b'', [], []
    for i, (v, kind, ty, target, more) in enumerate(rows):
        data += b'\0' * (-len(data) % 4)
        view = dict(buffer=0, byteOffset=len(data))
        raw = v
        if target == 34962 and v.itemsize * v.shape[1] % 4:  # corners begin on whole words
            raw = np.zeros((len(v), -(-v.itemsize * v.shape[1] // 4) * 4 // v.itemsize), v.dtype)
            raw[:, :v.shape[1]] = v
            view['byteStride'] = raw.itemsize * raw.shape[1]
        view['byteLength'] = raw.nbytes
        if target:
            view['target'] = target
        views.append(view)
        data += raw.tobytes()
        accs.append(dict(bufferView=i, componentType=kind, count=len(v), type=ty, **more))
    data += b'\0' * (-len(data) % 4)
    n = len(at)
    skin = {**doc['skins'][0], 'inverseBindMatrices': n + 1}
    extras = {**doc['meshes'][0]['extras'], 'garmentLook': look, 'hidesBodyTriangles': mask}
    out = dict(asset=dict(version='2.0', generator='tools/avatars/hair'), extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'], scene=0, scenes=doc['scenes'], nodes=doc['nodes'], skins=[skin],
               meshes=[dict(name=name, extras=extras, primitives=[dict(attributes={k: i for i, k in enumerate(at)}, indices=n, material=0)])], materials=[{**doc['materials'][0], 'name': name}],
               buffers=[dict(byteLength=len(data))], bufferViews=views, accessors=accs)
    j = json.dumps(out, separators=(',', ':')).encode()
    j += b' ' * (-len(j) % 4)
    Path(path).write_bytes(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(data)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(data), b'BIN\0') + data)
    return len(tri)


TURN = 72
smooth = lambda t: np.clip(t, 0, 1) ** 2 * (3 - 2 * np.clip(t, 0, 1))


def polar(p, z0):
    a = np.arctan2(p[:, 0], p[:, 2] - z0)
    return a, np.hypot(p[:, 0], p[:, 2] - z0)


def table(angle, value, pick, soft=1.5):
    """A number for every direction round the head, without gaps and without jumps."""
    cell = ((angle / (2 * np.pi) % 1) * TURN).astype(int) % TURN
    out = np.array([pick(value[cell == i]) if (cell == i).any() else np.nan for i in range(TURN)])
    ok = ~np.isnan(out)
    x = np.arange(TURN)
    out = np.interp(x, np.r_[x[ok] - TURN, x[ok], x[ok] + TURN], np.r_[out[ok], out[ok], out[ok]])
    d = np.minimum(x, TURN - x)
    k = np.exp(-.5 * (d / soft) ** 2)
    return np.real(np.fft.ifft(np.fft.fft(out) * np.fft.fft(k / k.sum())))


def at_angle(t, angle):
    return np.interp(angle / (2 * np.pi) % 1 * TURN - .5, np.arange(-1, TURN + 1), np.r_[t[-1], t, t[0]])


def under(at, tri, ring, inside=.0045, deep=.05, over=.01):
    """The hair goes in under the opening `ring` (points of its edge), and what would stand inside the headgear is left out."""
    z0 = (ring[:, 2].min() + ring[:, 2].max()) / 2
    a, r = polar(ring, z0)
    wide, high = table(a, r, np.min, 1), table(a, ring[:, 1], np.min, 1)
    p = at['POSITION'].astype(float)
    a, r = polar(p, z0)
    top, most = at_angle(high, a), at_angle(wide, a) - inside
    t = smooth((p[:, 1] - top + deep) / deep)
    new = np.where(r > most, r + (most - r) * t, r)
    k = new / np.maximum(r, 1e-6)
    p = np.c_[p[:, 0] * k, np.minimum(p[:, 1], top + over + .002), z0 + (p[:, 2] - z0) * k]
    gone = (at['POSITION'][:, 1] > top + over)[tri].all(1)
    return {**at, 'POSITION': p.astype('f4')}, tri[~gone]


def lay(at, hair, lift, clear=.0022):
    """A circlet drawn wide enough (or close enough) to lie on the hair all the way round."""
    p = at['POSITION'].astype(float)
    p[:, 1] += lift
    z0 = (p[:, 2].min() + p[:, 2].max()) / 2
    a, r = polar(p, z0)
    ha, hr = polar(hair, z0)
    base = table(a, r, np.min, 2)
    foot = table(a, p[:, 1], np.min, 3)
    near = np.abs(hair[:, 1] - at_angle(foot, ha) - .006) < .013
    env = table(ha[near], hr[near], lambda v: np.percentile(v, 98), 2.2)
    env = np.maximum(env, table(ha[near], hr[near], np.max, 1) - .001)
    new = r - at_angle(base, a) + at_angle(env, a) + clear
    k = new / np.maximum(r, 1e-6)
    return {**at, 'POSITION': np.c_[p[:, 0] * k, p[:, 1], z0 + (p[:, 2] - z0) * k].astype('f4')}


def quarter(uv, tri):
    return np.floor(uv[tri].mean(1) * 2).astype(int)


def even_gold(px):
    """The gold of the king's crown without the rings of its first picture: every row as bright as the metal as a whole, with one soft sheen."""
    w = len(px) // 2
    part = px[w:, :w].astype(float)
    gold = (part[..., 0] > part[..., 2] * 1.6) & (part[..., 1] > part[..., 0] * .55)
    rows = np.array([part[i][gold[i]].mean(0) if gold[i].mean() > .9 else [np.nan] * 3 for i in range(w)])
    usual = np.nanpercentile(rows, 70, axis=0)
    for i in range(w):
        if not np.isnan(rows[i, 0]):
            part[i] = usual * (.96 + .07 * np.sin(i / w * 9.)) * (1 + .5 * (part[i] / rows[i] - 1))
    out = px.copy()
    out[w:, :w] = np.clip(part, 0, 255)
    return out


def main():
    src, out = Path(sys.argv[1]), Path(sys.argv[2])
    only = re.compile(sys.argv[3]) if len(sys.argv) > 3 else None
    for name, g in GEAR.items():
        if only and not only.search(name):
            continue
        hdoc, hat, htri, hbind = read(out / f"{g['hair']}.glb")
        from_ = name if 'circlet' not in g else 'female_hair_queen_crown'
        doc, at, tri, bind = read(src / f'{from_}.glb')
        uv = at['TEXCOORD_0'] / 65535.
        q = quarter(uv, tri)
        look = {k: v for k, v in doc['meshes'][0]['extras']['garmentLook'].items() if k != 'alphaTest'}
        n = doc['meshes'][0]['extras']['hidesBodyTriangles']['count']
        nothing = dict(count=n, mask=base64.b64encode(bytes((n + 7) // 8)).decode())
        im = Image.open(src / f'{from_}_base.jpg').convert('RGB')
        if 'circlet' in g:
            keep = q[:, 0] == 1
            sub = np.unique(tri[keep])
            part = lay({k: v[sub] for k, v in at.items()}, hat['POSITION'].astype(float), g['circlet'])
            at = {k: v.copy() for k, v in at.items()}
            at['POSITION'][sub] = part['POSITION']
            px = np.asarray(im).copy()
            if g.get('tone'):
                tone = np.array([int(g['tone'][i:i + 2], 16) for i in (1, 3, 5)]) / 255.
                lum = px.astype(float).mean(2, keepdims=True) / 165.
                px = np.clip(lum * tone * 235, 0, 255).astype('u1')
            px[:, :im.width // 2] = px[:, -3:].mean((0, 1)).astype('u1')
            im = Image.fromarray(px).resize((512, 512), Image.LANCZOS)
            kept = tri[keep]
        else:
            keep = np.zeros(len(tri), bool)
            for t in g['tiles']:
                keep |= (q == t).all(1)
            if g.get('horns'):
                keep |= (q == (1, 1)).all(1) & (uv[tri].mean(1)[:, 0] < .75)
            kept = tri[keep]
            m = (q == g['ring']).all(1)
            edge = at['POSITION'][np.unique(tri[m])].astype(float)
            if g.get('brim'):  # the brim hangs lower than the opening: the edge is where the cone begins
                cone = m & (uv[tri].mean(1)[:, 1] < g['brim'])
                edge = at['POSITION'][np.unique(tri[cone])].astype(float)
                a, _ = polar(edge, (edge[:, 2].min() + edge[:, 2].max()) / 2)
                edge = edge[edge[:, 1] < at_angle(table(a, edge[:, 1], np.min, 1), a) + .006]
            else:
                edge = edge[edge[:, 1] < edge[:, 1].min() + .014]
            hat, htri = under(hat, htri, edge, **(dict(inside=.015, deep=.07, over=-.022) if g.get('brim') else {}))
            hm = hdoc['meshes'][0]['extras']
            k = write(out / f'{name}_under.glb', f'{name}_under', hdoc, hat, htri, hbind, hm['garmentLook'], hm['hidesBodyTriangles'])
            print(f'{name}_under', k, 'triangles')
        if g.get('crown'):
            im = Image.fromarray(even_gold(np.asarray(im)))
        im.save(out / f'{name}_base.jpg', quality=90, optimize=True)
        if not (out / f'{name}_normal.jpg').exists():
            (out / f'{name}_normal.jpg').write_bytes((src / f'{from_}_normal.jpg').read_bytes())
        (out / f'{name}_alpha.png').unlink(missing_ok=True)
        print(name, write(out / f'{name}.glb', name, doc, at, kept, bind, look, nothing), 'triangles', im.size)


if __name__ == '__main__':
    main()
