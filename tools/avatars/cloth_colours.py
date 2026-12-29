"""The colour and the length of every garment, for the light figure that stands in for people far away (`world/rendering/three/standIn.ts`).

    <python with numpy and Pillow> tools/avatars/cloth_colours.py      (again after adding or dyeing a garment)

Writes src/features/avatar/creator3d/engine/clothColours.ts: `id: 'rrggbb' + reach`. The colour is the middle one of what the mesh really shows of its picture;
the reach says how far the garment goes along the arm or the leg: 0 not at all, 1 to the elbow or knee, 2 to the wrist or ankle (from the joints it hangs on). Hair that takes a colour gets that colour in the app.
"""
import json
import re
import struct
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
CLOTHES = ROOT / 'assets/avatars/clothes'
TYPES = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
WIDTH = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


def glb(path):
    b = path.read_bytes()
    n = struct.unpack('<I', b[12:16])[0]
    j = json.loads(b[20:20 + n])
    data = b[28 + n:]

    def read(i):
        a = j['accessors'][i]
        v = j['bufferViews'][a['bufferView']]
        t, w = TYPES[a['componentType']], WIDTH[a['type']]
        size = np.dtype(t).itemsize * w
        stride = v.get('byteStride', size)
        at = v.get('byteOffset', 0) + a.get('byteOffset', 0)
        raw = np.lib.stride_tricks.as_strided(np.frombuffer(data, np.uint8, offset=at)[:stride * (a['count'] - 1) + size], (a['count'], size), (stride, 1))
        out = np.frombuffer(raw.tobytes(), t).reshape(a['count'], w).astype(float)
        return out / np.iinfo(t).max if a.get('normalized') else out
    return j, read


def main():
    src = (ROOT / 'src/features/avatar/creator3d/engine/clothes.ts').read_text()
    assets = (ROOT / 'src/features/avatar/creator3d/runtime/avatarAssets.ts').read_text()
    files = {m[1]: (m[2], m[3]) for m in re.finditer(r"(\w+): \{\s*mesh: 'clothes/([^']+)',\s*base: 'clothes/([^']+)'", assets)}
    rows = []
    for m in re.finditer(r"\{ id: '(\w+)', slot: '(\w+)'[^}]*\}", src):
        name, slot = m[1], m[2]
        mesh, base = files[name]
        j, read = glb(CLOTHES / mesh)
        pic = np.asarray(Image.open(CLOTHES / base).convert('RGB')).astype(float)
        cols, share = [], {}
        joints = [re.sub(r'^.*:', '', j['nodes'][n]['name']) for n in j['skins'][0]['joints']]
        for p in j['meshes'][0]['primitives']:
            a = p['attributes']
            uv = read(a['TEXCOORD_0']) % 1.0
            h, w = pic.shape[:2]
            cols.append(pic[np.minimum((uv[:, 1] * h).astype(int), h - 1), np.minimum((uv[:, 0] * w).astype(int), w - 1)])
            jo, we = read(a['JOINTS_0']).astype(int), read(a['WEIGHTS_0'])
            main_ = jo[np.arange(len(jo)), we.argmax(1)]
            for k, c in zip(*np.unique(main_, return_counts=True)):
                share[joints[k]] = share.get(joints[k], 0) + c / len(jo)
        c = np.median(np.concatenate(cols), 0).round().astype(int)
        up, low = (('Arm', 'ForeArm') if slot == 'top' else ('UpLeg', 'Leg'))
        s = lambda part: min(share.get('Left' + part, 0), share.get('Right' + part, 0))
        reach = 2 if s(low) > .03 else 1 if s(up) > .02 else 0
        rows.append(f"  {name}: '{c[0]:02x}{c[1]:02x}{c[2]:02x}{reach}',")
    out = ROOT / 'src/features/avatar/creator3d/engine/clothColours.ts'
    out.write_text("import type { ClothId } from './types.ts';\n\n/** Made by `tools/avatars/cloth_colours.py`, do not edit: the colour of each garment and how far it goes along the limb (0 not at all, 1 elbow or knee, 2 all of it). */\n"
                   "export const CLOTH_COLOURS: Record<ClothId, string> = {\n" + '\n'.join(rows) + '\n};\n')
    print(len(rows), 'garments')


if __name__ == '__main__':
    main()
