#!/usr/bin/env python3
"""Prepares the SocialHub avatar-pack GLBs for the app.

React Native cannot decode images embedded in a GLB, so the eye texture is written out as a separate PNG and every
texture reference is removed from the GLB (the app attaches the PNG by material name, like the Rocketbox characters).
Input: avatar-pack/SocialHub_Avatar_Pack/Exports/SocialHub_<Sex>_Full.glb. Output: assets/characters/socialhub/<sex>.glb + <sex>_eye.png.
Usage: python3 tools/characters/prepare_socialhub_glb.py
"""
import json
import os
import struct

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SRC = os.path.join(ROOT, 'avatar-pack', 'SocialHub_Avatar_Pack', 'Exports')
OUT = os.path.join(ROOT, 'assets', 'characters', 'socialhub')


def pad4(b: bytes, fill: bytes) -> bytes:
    return b + fill * ((4 - len(b) % 4) % 4)


def main() -> None:
    os.makedirs(OUT, exist_ok=True)
    for sex in ('Male', 'Female'):
        data = open(os.path.join(SRC, f'SocialHub_{sex}_Full.glb'), 'rb').read()
        jlen, _ = struct.unpack('<II', data[12:20])
        doc = json.loads(data[20:20 + jlen])
        off = 20 + jlen
        blen, _ = struct.unpack('<II', data[off:off + 8])
        binary = data[off + 8:off + 8 + blen]

        view = doc['bufferViews'][doc['images'][0]['bufferView']]
        png = binary[view['byteOffset']:view['byteOffset'] + view['byteLength']]
        assert png[:8] == b'\x89PNG\r\n\x1a\n', 'eye image is not a PNG'
        open(os.path.join(OUT, f'{sex.lower()}_eye.png'), 'wb').write(png)

        for key in ('images', 'textures', 'samplers'):
            doc.pop(key, None)
        for mat in doc['materials']:
            mat.get('pbrMetallicRoughness', {}).pop('baseColorTexture', None)
        # The unreferenced PNG bytes stay inside the binary chunk (20 KB); dropping them would mean re-indexing every buffer view.

        jbytes = pad4(json.dumps(doc, separators=(',', ':')).encode(), b' ')
        bbytes = pad4(binary, b'\0')
        total = 12 + 8 + len(jbytes) + 8 + len(bbytes)
        out = struct.pack('<III', 0x46546C67, 2, total) + struct.pack('<II', len(jbytes), 0x4E4F534A) + jbytes + struct.pack('<II', len(bbytes), 0x004E4942) + bbytes
        open(os.path.join(OUT, f'{sex.lower()}.glb'), 'wb').write(out)
        print(sex, len(out), 'bytes; eye png', len(png), 'bytes')


if __name__ == '__main__':
    main()
