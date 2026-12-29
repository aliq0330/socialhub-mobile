#!/usr/bin/env python3
"""Builds the textures and the table model of the 3D Okey table (docs/OKEY-3D.md, section 5).

    python3 tools/okey/build_okey3d_assets.py [--table path/to/okey-table.glb]

Writes into assets/okey/:
  tiles_atlas.png  2048 x 2048 atlas of every tile face: 4 colours x 13 numbers + the false okey's star, each in three ring styles
                   (plain ring, filled red ring of the real okey, red bullseye of an "islek" tile), plus one cell of tile side colour
                   and one of tile back colour. The cell order is mirrored in src/features/games/games/okey/render3d/atlas.ts (tested).
  rack_wood.png    512 x 128 honey-brown wood of the rack (seeded, so the same picture every run).
  table.glb        the Meshy table (owner's Meshy Pro account, task 01a297a1-d6c7-73af-aa2a-ae5939560f1b) with its picture removed:
  table.jpg        its picture as a separate 1024 x 1024 JPEG (React Native cannot decode pictures inside a GLB).
The Meshy source GLB is not in the repository; without --table the two table files are left as they are.
Numbers are drawn with DejaVu Sans Bold (system font; DejaVu licence, assets/okey/THIRD_PARTY.md).
"""
import argparse
import io
import json
import os
import random
import struct
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'assets', 'okey')

# --- the atlas: keep in step with src/features/games/games/okey/render3d/atlas.ts ---
ATLAS = 2048
COLS = 16
CELL_W = 128
CELL_H = 184
FACES = 53  # 4 colours x 13 numbers, then the star
SIDE_CELL = FACES * 3
BACK_CELL = SIDE_CELL + 1
INK = {0: (198, 47, 42), 1: (32, 32, 38), 2: (27, 95, 180), 3: (185, 120, 0)}
FACE_TOP = (251, 247, 236)
FACE_LOW = (228, 216, 188)
SIDE = (233, 223, 198)
BACK = (211, 192, 149)
RING = (207, 192, 155)
WILD = (198, 47, 42)
ISLEK = (229, 37, 42)
FONT = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'


def cell_box(cell):
    x = (cell % COLS) * CELL_W
    y = (cell // COLS) * CELL_H
    return x, y


def star(draw, cx, cy, r, fill):
    import math
    pts = []
    for i in range(10):
        a = -math.pi / 2 + i * math.pi / 5
        rr = r if i % 2 == 0 else r * 0.42
        pts.append((cx + math.cos(a) * rr, cy + math.sin(a) * rr))
    draw.polygon(pts, fill=fill)


def build_atlas():
    img = Image.new('RGB', (ATLAS, ATLAS), SIDE)
    grad = Image.new('RGB', (CELL_W, CELL_H))
    gd = ImageDraw.Draw(grad)
    for y in range(CELL_H):
        k = y / (CELL_H - 1)
        gd.line([(0, y), (CELL_W, y)], fill=tuple(round(FACE_TOP[i] * (1 - k) + FACE_LOW[i] * k) for i in range(3)))
    S = 4  # supersampling for smooth edges
    for ring in range(3):
        for face in range(FACES):
            cell = ring * FACES + face
            layer = Image.new('RGBA', (CELL_W * S, CELL_H * S), (0, 0, 0, 0))
            d = ImageDraw.Draw(layer)
            cx = CELL_W * S / 2
            if face == 52:
                star(d, cx, CELL_H * S * 0.44, CELL_W * S * 0.40, INK[1] + (255,))
            else:
                color, value = divmod(face, 13)
                value += 1
                text = str(value)
                font = ImageFont.truetype(FONT, (74 if value >= 10 else 104) * S)
                box = d.textbbox((0, 0), text, font=font)
                tw, th = box[2] - box[0], box[3] - box[1]
                d.text((cx - tw / 2 - box[0], CELL_H * S * 0.40 - th / 2 - box[1]), text, font=font, fill=INK[color] + (255,))
            # the ring under the number (the star has the same ring)
            ry = CELL_H * S * 0.80
            rr = CELL_W * S * 0.12
            if ring == 0:
                d.ellipse([cx - rr, ry - rr, cx + rr, ry + rr], outline=RING + (255,), width=round(5 * S))
            elif ring == 1:
                d.ellipse([cx - rr, ry - rr, cx + rr, ry + rr], fill=WILD + (255,))
            else:
                r2 = rr * 1.25
                d.ellipse([cx - r2, ry - r2, cx + r2, ry + r2], fill=ISLEK + (255,))
                r3 = rr * 0.5
                d.ellipse([cx - r3, ry - r3, cx + r3, ry + r3], fill=(255, 255, 255, 255))
            small = layer.resize((CELL_W, CELL_H), Image.LANCZOS)
            tile = grad.copy()
            tile.paste(small, (0, 0), small)
            img.paste(tile, cell_box(cell))
    x, y = cell_box(SIDE_CELL)
    img.paste(Image.new('RGB', (CELL_W, CELL_H), SIDE), (x, y))
    x, y = cell_box(BACK_CELL)
    img.paste(Image.new('RGB', (CELL_W, CELL_H), BACK), (x, y))
    img.save(os.path.join(OUT, 'tiles_atlas.png'), optimize=True)


def build_wood():
    import math
    rnd = random.Random(1007)
    W, H = 512, 128
    img = Image.new('RGB', (W, H))
    d = ImageDraw.Draw(img)
    top, low = (180, 131, 79), (158, 111, 64)
    for y in range(H):
        k = y / (H - 1)
        d.line([(0, y), (W, y)], fill=tuple(round(top[i] * (1 - k) + low[i] * k) for i in range(3)))
    grain = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    g = ImageDraw.Draw(grain)
    for _ in range(110):
        y = rnd.random() * H
        a = int((0.05 + rnd.random() * 0.16) * 1.5 * 255)
        col = (95 + int(rnd.random() * 30), 58 + int(rnd.random() * 20), 28 + int(rnd.random() * 14), a)
        f = 20 + rnd.random() * 45
        amp = 0.3 + rnd.random() * 0.9
        ph = rnd.random() * 6
        pts = [(x, y + math.sin(x / f + ph) * amp) for x in range(0, W + 6, 6)]
        g.line(pts, fill=col, width=1 if rnd.random() < 0.7 else 2)
    for _ in range(7):
        cx, cy = rnd.random() * W, rnd.random() * H
        rx, ry = 9 + rnd.random() * 20, 1 + rnd.random() * 1.5
        g.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=(85, 52, 24, int((0.06 + rnd.random() * 0.07) * 255)))
    img.paste(grain, (0, 0), grain)
    img.save(os.path.join(OUT, 'rack_wood.png'), optimize=True)


def build_table(src):
    b = open(src, 'rb').read()
    magic, _version, _length = struct.unpack('<4sII', b[:12])
    if magic != b'glTF':
        sys.exit('not a GLB file')
    jlen = struct.unpack('<I', b[12:16])[0]
    j = json.loads(b[20:20 + jlen])
    off = 20 + jlen
    blen = struct.unpack('<I', b[off:off + 4])[0]
    binary = b[off + 8:off + 8 + blen]
    image_view = j['images'][0]['bufferView']
    iv = j['bufferViews'][image_view]
    picture = Image.open(io.BytesIO(binary[iv.get('byteOffset', 0):iv.get('byteOffset', 0) + iv['byteLength']])).convert('RGB')
    picture.resize((1024, 1024), Image.LANCZOS).save(os.path.join(OUT, 'table.jpg'), quality=86, optimize=True, progressive=False)
    # new buffer without the picture: copy the other views, 4-byte aligned
    views = []
    data = bytearray()
    remap = {}
    for i, v in enumerate(j['bufferViews']):
        if i == image_view:
            continue
        while len(data) % 4:
            data.append(0)
        start = v.get('byteOffset', 0)
        nv = dict(v)
        nv['byteOffset'] = len(data)
        data += binary[start:start + v['byteLength']]
        remap[i] = len(views)
        views.append(nv)
    while len(data) % 4:
        data.append(0)
    j['bufferViews'] = views
    for a in j['accessors']:
        a['bufferView'] = remap[a['bufferView']]
    j['buffers'] = [{'byteLength': len(data)}]
    for key in ('images', 'textures', 'samplers'):
        j.pop(key, None)
    for m in j['materials']:
        pbr = m.setdefault('pbrMetallicRoughness', {})
        pbr.pop('baseColorTexture', None)
    j['asset'] = {'version': '2.0', 'generator': 'socialhub tools/okey/build_okey3d_assets.py'}
    js = json.dumps(j, separators=(',', ':')).encode()
    while len(js) % 4:
        js += b' '
    total = 12 + 8 + len(js) + 8 + len(data)
    out = struct.pack('<4sII', b'glTF', 2, total) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(data), b'BIN\x00') + bytes(data)
    open(os.path.join(OUT, 'table.glb'), 'wb').write(out)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--table', help='the Meshy okey-table GLB (not in the repository)')
    args = ap.parse_args()
    os.makedirs(OUT, exist_ok=True)
    build_atlas()
    build_wood()
    if args.table:
        build_table(args.table)
    for f in sorted(os.listdir(OUT)):
        print(f, os.path.getsize(os.path.join(OUT, f)))


if __name__ == '__main__':
    main()
