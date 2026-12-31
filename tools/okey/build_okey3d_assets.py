#!/usr/bin/env python3
"""Builds the pictures of the Okey table (docs/OKEY-3D.md, section 5).

    python3 tools/okey/build_okey3d_assets.py

Writes into assets/okey/:
  tiles_atlas.png  2048 x 2576 atlas of every tile face: 4 colours x 13 numbers + the false okey's star, each in three styles
                   (a dot in the number's colour, the golden face of the real okey, the red bullseye of an "islek" tile), one cell of tile
                   side colour, one with the back of a tile, and the faces of the tiles laid on the 101 grid (a large number, no dot; the
                   last one is the golden star of an okey that stands for another tile). The cell order is mirrored in
                   src/features/games/games/okey/render3d/atlas.ts (tested).
  ornament.png     the stitched flower in the middle of the cloth (white on nothing; the table colours it).
  room.jpg         the coffeehouse behind the 3D table: the evening panorama of the cafe (assets/venues/cafe-evening/env.jpg), small and out of focus.
Numbers are drawn with Sora ExtraBold, the app's own typeface (SIL Open Font Licence, assets/okey/THIRD_PARTY.md).
Cloth and wood are the shared pictures assets/games/textures/{felt,oak}.jpg.
"""
import math
import os

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'assets', 'okey')

# --- the atlas: keep in step with src/features/games/games/okey/render3d/atlas.ts ---
ATLAS_W = 2048
ATLAS_H = 2576
COLS = 16
CELL_W = 128
CELL_H = 184
FACES = 53  # 4 colours x 13 numbers, then the star
SIDE_CELL = FACES * 3
BACK_CELL = SIDE_CELL + 1
LOW_CELL = BACK_CELL + 1
INK = {0: (196, 28, 24), 1: (20, 20, 28), 2: (14, 82, 176), 3: (214, 126, 0)}
FACE_TOP = (253, 249, 240)
FACE_LOW = (240, 231, 210)
GOLD_TOP = (255, 236, 176)
GOLD_LOW = (238, 200, 112)
SIDE = (222, 208, 174)
BACK = (31, 106, 120)
BACK_LINE = (214, 172, 96)
ISLEK = (229, 37, 42)
FONT = os.path.join(ROOT, 'node_modules', '@expo-google-fonts', 'sora', '800ExtraBold', 'Sora_800ExtraBold.ttf')


def cell_box(cell):
    x = (cell % COLS) * CELL_W
    y = (cell // COLS) * CELL_H
    return x, y


def star(draw, cx, cy, r, fill, lean=1.0):
    pts = []
    for i in range(10):
        a = -math.pi / 2 + i * math.pi / 5
        rr = r if i % 2 == 0 else r * 0.45
        pts.append((cx + math.cos(a) * rr * lean, cy + math.sin(a) * rr))
    draw.polygon(pts, fill=fill)


def ground(top, low):
    img = Image.new('RGB', (CELL_W, CELL_H))
    d = ImageDraw.Draw(img)
    for y in range(CELL_H):
        k = y / (CELL_H - 1)
        d.line([(0, y), (CELL_W, y)], fill=tuple(round(top[i] * (1 - k) + low[i] * k) for i in range(3)))
    return img


S = 4  # supersampling for smooth edges


def number(text, size, wide, ink, lean=1.0):
    """The digits of a number, close together, narrowed by `lean` and squeezed to `wide` when they are wider."""
    font = ImageFont.truetype(FONT, size * S)
    canvas = Image.new('RGBA', (CELL_W * S * 3, CELL_H * S * 2), (0, 0, 0, 0))
    d = ImageDraw.Draw(canvas)
    x = CELL_W * S
    for ch in text:
        d.text((x, 0), ch, font=font, fill=ink + (255,))
        x += d.textlength(ch, font=font) - size * S * 0.035
    glyphs = canvas.crop(canvas.getbbox())
    w = min(wide * S, glyphs.width * lean)
    if w < glyphs.width:
        glyphs = glyphs.resize((round(w), glyphs.height), Image.LANCZOS)
    return glyphs


def build_atlas():
    img = Image.new('RGB', (ATLAS_W, ATLAS_H), SIDE)
    ivory, gold = ground(FACE_TOP, FACE_LOW), ground(GOLD_TOP, GOLD_LOW)

    def put(cell, face, paper, size, wide, mid, dot, lean=1.0):
        layer = Image.new('RGBA', (CELL_W * S, CELL_H * S), (0, 0, 0, 0))
        d = ImageDraw.Draw(layer)
        cx = CELL_W * S / 2
        color, value = divmod(face, 13)
        ink = INK[1] if face == 52 else INK[color]
        if face == 52:
            star(d, cx, CELL_H * S * (mid + 0.02), CELL_W * S * (0.36 if dot else 0.62), ink + (255,), lean)
        else:
            glyphs = number(str(value + 1), size, wide, ink, lean)
            layer.alpha_composite(glyphs, (round(cx - glyphs.width / 2), round(CELL_H * S * mid - glyphs.height / 2)))
        ry = CELL_H * S * 0.80
        rr = CELL_W * S * 0.105
        if dot == 'ink' and face != 52:
            d.ellipse([cx - rr, ry - rr, cx + rr, ry + rr], fill=ink + (255,))
        elif dot == 'bull':
            for k, fill in ((1.7, ISLEK), (1.15, (255, 255, 255)), (0.6, ISLEK)):
                d.ellipse([cx - rr * k, ry - rr * k, cx + rr * k, ry + rr * k], fill=fill + (255,))
        small = layer.resize((CELL_W, CELL_H), Image.LANCZOS)
        tile = paper.copy()
        tile.paste(small, (0, 0), small)
        img.paste(tile, cell_box(cell))

    for face in range(FACES):
        put(face, face, ivory, 88, 104, 0.36, 'ink')
        put(FACES + face, face, gold, 88, 104, 0.36, 'ink')
        put(FACES * 2 + face, face, ivory, 88, 104, 0.36, 'bull')
        # A cell of the grid is nearly square: the face is drawn narrow and gets its shape back when the tile fills the cell.
        put(LOW_CELL + face, face, gold if face == 52 else ivory, 192, 112, 0.48, None, 0.64)
    back = Image.new('RGBA', (CELL_W * S, CELL_H * S), tuple(FACE_TOP) + (255,))
    d = ImageDraw.Draw(back)
    box = [11 * S, 11 * S, (CELL_W - 11) * S, (CELL_H - 11) * S]
    stripes = Image.new('RGBA', back.size, BACK + (255,))
    sd = ImageDraw.Draw(stripes)
    for i in range(-24, 30):
        sd.line([(i * 13 * S, CELL_H * S), (i * 13 * S + CELL_H * S * 0.6, 0)], fill=tuple(min(255, c + 26) for c in BACK) + (255,), width=5 * S)
    mask = Image.new('L', back.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle(box, radius=13 * S, fill=255)
    back.paste(stripes, (0, 0), mask)
    d.rounded_rectangle(box, radius=13 * S, outline=BACK_LINE + (255,), width=3 * S)
    img.paste(back.convert('RGB').resize((CELL_W, CELL_H), Image.LANCZOS), cell_box(BACK_CELL))
    img.paste(Image.new('RGB', (CELL_W, CELL_H), SIDE), cell_box(SIDE_CELL))
    img.quantize(256, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).save(os.path.join(OUT, 'tiles_atlas.png'), optimize=True)


def build_ornament():
    n = 512
    k = 4
    line = Image.new('L', (n * k, n * k), 0)
    d = ImageDraw.Draw(line)
    c = n * k / 2
    unit = c / 126

    def ring(r, w):
        d.ellipse([c - r * unit, c - r * unit, c + r * unit, c + r * unit], outline=255, width=round(w * unit))

    ring(122, 1.5)
    ring(116, 0.9)
    ring(30, 1.3)

    def bezier(p, turn, w):
        pts = []
        for i in range(41):
            t = i / 40
            u = 1 - t
            x = u ** 3 * p[0][0] + 3 * u * u * t * p[1][0] + 3 * u * t * t * p[2][0] + t ** 3 * p[3][0]
            y = u ** 3 * p[0][1] + 3 * u * u * t * p[1][1] + 3 * u * t * t * p[2][1] + t ** 3 * p[3][1]
            pts.append((c + (x * math.cos(turn) - y * math.sin(turn)) * unit, c + (x * math.sin(turn) + y * math.cos(turn)) * unit))
        d.line(pts, fill=255, width=round(w * unit), joint='curve')

    for i in range(16):
        a = i * math.pi / 8
        far = 104 if i % 2 == 0 else 86
        for s in (-1, 1):
            bezier([(0, -far), (17 * s, -72), (17 * s, -54), (0, -34)], a, 1.2)
    small = line.resize((n, n), Image.LANCZOS)
    out = Image.new('RGBA', (n, n), (255, 255, 255, 0))
    out.putalpha(small)
    out.save(os.path.join(OUT, 'ornament.png'), optimize=True)


def build_room():
    src = Image.open(os.path.join(ROOT, 'assets', 'venues', 'cafe-evening', 'env.jpg')).convert('RGB')
    w, h = src.size
    wide = Image.new('RGB', (w * 3, h))
    for i in range(3):
        wide.paste(src, (w * i, 0))
    soft = wide.filter(ImageFilter.GaussianBlur(w / 90)).crop((w, 0, w * 2, h)).resize((512, 256), Image.LANCZOS)
    soft.save(os.path.join(OUT, 'room.jpg'), quality=82, optimize=True, progressive=False)


def main():
    os.makedirs(OUT, exist_ok=True)
    build_atlas()
    build_ornament()
    build_room()
    for f in sorted(os.listdir(OUT)):
        print(f, os.path.getsize(os.path.join(OUT, f)))


if __name__ == '__main__':
    main()
