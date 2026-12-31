#!/usr/bin/env python3
"""Draws the stitched flower in the middle of the classic Okey cloth (docs/OKEY-TABLE.md, section 4).

    python3 tools/okey/build_ornament.py

Writes assets/okey/ornament.png: white on nothing; the table colours it.
"""
import math
import os

from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'assets', 'okey')


def main():
    os.makedirs(OUT, exist_ok=True)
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


if __name__ == '__main__':
    main()
