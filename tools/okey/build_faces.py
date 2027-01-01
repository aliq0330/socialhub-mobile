#!/usr/bin/env python3
"""Draws what is printed on the tiles of the 3D Okey table (docs/OKEY-TABLE.md, section 8).

    python3 tools/okey/build_faces.py

Writes assets/okey/faces.png, 2048 x 512: white ink on black, 16 cells a row, each the whole top of a tile (stretched to 128 x 256). The scene gives
the ink its colour. Upper row: numbers 1 - 13 with a paw under them, then the star. Lower row: large numbers for the tiles on the cloth, the star, a paw alone.
"""
import os

from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
FONT = os.path.join(ROOT, 'node_modules', '@expo-google-fonts', 'sora', '800ExtraBold', 'Sora_800ExtraBold.ttf')
W, H = 128, 256
K = 4
# a tile is 1.26 times as long as it is wide: everything is drawn in that shape and stretched into its cell
TW, TH = W * K, round(W * K * 1.26)


def paw(d, cx, cy, size):
    """The paw of `components/OkeyIcon.tsx`, 24 x 24."""
    s = size / 24
    at = lambda x, y: (cx + (x - 12.2) * s, cy + (y - 12.3) * s)
    for x, y, rx, ry in ((5, 11.2, 2.5, 3.2), (9.7, 6.6, 2.6, 3.4), (14.9, 6.6, 2.6, 3.4), (19.4, 11.2, 2.5, 3.2)):
        a, b = at(x, y)
        d.ellipse([a - rx * s, b - ry * s, a + rx * s, b + ry * s], fill=255)
    pts = []
    here = (12.2, 11.5)
    for c in ((-3.4, 0, -6.4, 4, -6.4, 6.8), (0, 2.3, 2, 3, 3.7, 2.6), (1.8, -.4, 3.6, -.4, 5.4, 0), (1.7, .4, 3.7, -.3, 3.7, -2.6), (0, -2.8, -3, -6.8, -6.4, -6.8)):
        p = [here] + [(here[0] + c[i], here[1] + c[i + 1]) for i in (0, 2, 4)]
        for i in range(21):
            t = i / 20
            u = 1 - t
            pts.append(at(*(u ** 3 * p[0][k] + 3 * u * u * t * p[1][k] + 3 * u * t * t * p[2][k] + t ** 3 * p[3][k] for k in (0, 1))))
        here = p[3]
    d.polygon(pts, fill=255)


def star(d, cx, cy, r):
    from math import cos, pi, sin
    d.polygon([(cx + (r if i % 2 == 0 else r * .42) * sin(i * pi / 5), cy - (r if i % 2 == 0 else r * .42) * cos(i * pi / 5)) for i in range(10)], fill=255)


def number(img, text, cy, high, wide):
    """`text` with capitals `high` tall, never wider than `wide`: two digits are as tall as one, only narrower."""
    font = ImageFont.truetype(FONT, 400)
    box = font.getbbox(text)
    one = Image.new('L', (box[2] - box[0], box[3] - box[1]), 0)
    ImageDraw.Draw(one).text((-box[0], -box[1]), text, font=font, fill=255)
    w = min(round(one.width * high / one.height), round(wide))
    one = one.resize((w, round(high)), Image.LANCZOS)
    img.paste(one, (round(TW / 2 - w / 2), round(cy - high / 2)))


def main():
    sheet = Image.new('L', (W * 16, H * 2), 0)
    for row in (0, 1):
        for col in range(15):
            cell = Image.new('L', (TW, TH), 0)
            d = ImageDraw.Draw(cell)
            if col < 13 and row == 0:
                number(cell, str(col + 1), TH * .36, TH * .45, TW * .8)
                paw(d, TW / 2, TH * .8, TW * .3)
            elif col < 13:
                number(cell, str(col + 1), TH * .5, TH * .68, TW * .84)
            elif col == 13:
                star(d, TW / 2, TH * (.45 if row == 0 else .52), TW * .42)
            elif row == 1:
                paw(d, TW / 2, TH / 2, TW * .62)
            sheet.paste(cell.resize((W, H), Image.LANCZOS), (col * W, row * H))
    sheet.convert('RGB').save(os.path.join(ROOT, 'assets', 'okey', 'faces.png'), optimize=True)


if __name__ == '__main__':
    main()
