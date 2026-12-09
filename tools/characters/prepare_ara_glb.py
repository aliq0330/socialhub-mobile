#!/usr/bin/env python3
"""Prepares Ara 3D Gen character GLBs for the app (React Native cannot decode textures embedded in a GLB).

Input (made with `npx ara3d export --preset "Athletic man" --preset "Athletic woman" --detail low --animations ...`):
  <in_dir>/Athletic_man.glb, <in_dir>/Athletic_woman.glb
Output: assets/characters/ara/<male|female>.glb (no images) and assets/characters/ara/<male|female>/<material>.<jpg|png>
plus <male|female>/manifest.json. Textures are downscaled for phones; the hair texture is turned into a neutral grey-scale
mask so a hair colour (material colour multiplier) gives the real colour instead of darkening an already dark brown.
Usage: python3 tools/characters/prepare_ara_glb.py <in_dir>
Requires Pillow and numpy.
"""
import io
import json
import os
import struct
import sys

import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'assets', 'characters', 'ara')
SOURCES = {'male': 'Athletic_man.glb', 'female': 'Athletic_woman.glb'}

# material name -> (file stem, max size, jpeg?)
PLAN = {
    'Skin': ('skin', 1024, True),
    'Skin details': ('skin_details', 512, False),
    'Eyes': ('eyes', 512, False),
    'Eyebrows': ('eyebrows', 256, False),
    'Eyelashes': ('eyelashes', 256, False),
    'Teeth': ('teeth', 128, False),
    'Tongue': ('tongue', 128, True),
    'Shoes': ('shoes', 512, True),
    'Outfit': ('outfit', 1024, True),
    'Hair': ('hair', 1024, False),
}


def pad4(b: bytes, fill: bytes) -> bytes:
    return b + fill * ((4 - len(b) % 4) % 4)


def neutral_hair(img: Image.Image) -> Image.Image:
    """Grey-scale hair with mean luminance about 0.62 over opaque pixels, alpha kept."""
    rgba = np.asarray(img.convert('RGBA')).astype(np.float32) / 255.0
    lum = rgba[..., 0] * 0.299 + rgba[..., 1] * 0.587 + rgba[..., 2] * 0.114
    opaque = rgba[..., 3] > 0.5
    mean = float(lum[opaque].mean()) if opaque.any() else 0.3
    g = np.clip(lum * (0.62 / max(mean, 0.02)), 0, 1)
    out = np.stack([g, g, g, rgba[..., 3]], axis=-1)
    return Image.fromarray((out * 255).astype(np.uint8), 'RGBA')


def process(sex: str, src: str) -> None:
    data = open(src, 'rb').read()
    jlen, _ = struct.unpack('<II', data[12:20])
    doc = json.loads(data[20:20 + jlen])
    off = 20 + jlen
    blen, _ = struct.unpack('<II', data[off:off + 8])
    binary = data[off + 8:off + 8 + blen]

    tex_dir = os.path.join(OUT, sex)
    os.makedirs(tex_dir, exist_ok=True)
    manifest = {'id': f'ara_{sex}', 'materials': {}}

    def image_bytes(tex_index: int) -> bytes:
        img = doc['images'][doc['textures'][tex_index]['source']]
        v = doc['bufferViews'][img['bufferView']]
        return binary[v['byteOffset']:v['byteOffset'] + v['byteLength']]

    for mat in doc['materials']:
        name = mat['name']
        stem, size, jpeg = PLAN[name]
        pbr = mat['pbrMetallicRoughness']
        entry = {'alphaMode': mat.get('alphaMode', 'OPAQUE'), 'alphaCutoff': mat.get('alphaCutoff', 0.5), 'doubleSided': bool(mat.get('doubleSided', False)), 'color': pbr.get('baseColorFactor', [1, 1, 1, 1])[:3]}
        if 'baseColorTexture' in pbr:
            img = Image.open(io.BytesIO(image_bytes(pbr['baseColorTexture']['index'])))
            if name == 'Hair':
                img = neutral_hair(img)
            if max(img.size) > size:
                img = img.resize((size, size), Image.LANCZOS)
            if jpeg:
                fname = stem + '.jpg'
                img.convert('RGB').save(os.path.join(tex_dir, fname), 'JPEG', quality=82, optimize=True)
            else:
                fname = stem + '.png'
                img.convert('RGBA').save(os.path.join(tex_dir, fname), 'PNG', optimize=True)
            entry['file'] = fname
        manifest['materials'][name] = entry
        for key in ('baseColorTexture', 'metallicRoughnessTexture'):
            pbr.pop(key, None)
        mat.pop('normalTexture', None)
        mat.pop('occlusionTexture', None)
        mat.pop('emissiveTexture', None)
        pbr['baseColorFactor'] = [1, 1, 1, pbr.get('baseColorFactor', [1, 1, 1, 1])[3]]
    json.dump(manifest, open(os.path.join(tex_dir, 'manifest.json'), 'w'), indent=2)

    # Drop the image buffer views and compact the binary chunk, remapping buffer view indices.
    image_views = {img['bufferView'] for img in doc.get('images', [])}
    for key in ('images', 'textures', 'samplers'):
        doc.pop(key, None)
    new_binary = bytearray()
    remap = {}
    new_views = []
    for i, v in enumerate(doc['bufferViews']):
        if i in image_views:
            continue
        while len(new_binary) % 4:
            new_binary.append(0)
        nv = dict(v)
        nv['byteOffset'] = len(new_binary)
        new_binary += binary[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]
        remap[i] = len(new_views)
        new_views.append(nv)
    doc['bufferViews'] = new_views
    for acc in doc['accessors']:
        if 'bufferView' in acc:
            acc['bufferView'] = remap[acc['bufferView']]
        sp = acc.get('sparse')
        if sp:
            sp['indices']['bufferView'] = remap[sp['indices']['bufferView']]
            sp['values']['bufferView'] = remap[sp['values']['bufferView']]
    bin_bytes = pad4(bytes(new_binary), b'\0')
    doc['buffers'] = [{'byteLength': len(bin_bytes)}]
    jb = pad4(json.dumps(doc, separators=(',', ':')).encode(), b' ')
    total = 12 + 8 + len(jb) + 8 + len(bin_bytes)
    out = struct.pack('<III', 0x46546C67, 2, total) + struct.pack('<II', len(jb), 0x4E4F534A) + jb + struct.pack('<II', len(bin_bytes), 0x004E4942) + bin_bytes
    os.makedirs(OUT, exist_ok=True)
    open(os.path.join(OUT, f'{sex}.glb'), 'wb').write(out)
    tex_total = sum(os.path.getsize(os.path.join(tex_dir, f)) for f in os.listdir(tex_dir))
    print(sex, 'glb', len(out), 'bytes; textures', tex_total, 'bytes')


def main() -> None:
    in_dir = sys.argv[1]
    for sex, name in SOURCES.items():
        process(sex, os.path.join(in_dir, name))


if __name__ == '__main__':
    main()
