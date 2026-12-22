"""The sixteen pool balls as one picture (4 x 4 fields, each a full turn around the ball), drawn here.
Usage: python3 -I tools/games/build_pool.py <repository root>"""
import math
import pathlib
import sys

from PIL import Image, ImageDraw, ImageFont

ROOT = pathlib.Path(sys.argv[1])
W, H, S = 512, 256, 2
INK = ['#F6F0E0', '#F2B705', '#1B4FC4', '#D92B2B', '#5B2A9D', '#F07818', '#0E7A46', '#7E1D26', '#17181C']
IVORY = '#F8F2E2'
font = ImageFont.truetype(str(ROOT / 'assets/fonts/games/Overpass_800ExtraBold.ttf'), 58 * S)
atlas = Image.new('RGB', (W * 4, H * 4), IVORY)
for n in range(16):
    ink = INK[n if n <= 8 else n - 8]
    im = Image.new('RGB', (W * S, H * S), IVORY if n == 0 or n > 8 else ink)
    d = ImageDraw.Draw(im)
    w, h = im.size
    if n > 8:
        half = h * 0.21
        d.rectangle([0, h / 2 - half, w, h / 2 + half], fill=ink)
    if n == 0:
        # Six red spots, so that its spin can be seen; those on the poles are drawn as bands.
        r = h * 0.045
        for k in range(4):
            x = (k + 0.5) * w / 4
            d.ellipse([x - r, h / 2 - r, x + r, h / 2 + r], fill='#C8202C')
        d.rectangle([0, 0, w, r], fill='#C8202C')
        d.rectangle([0, h - r, w, h], fill='#C8202C')
    else:
        r = h * 0.175
        for x in (w / 4, 3 * w / 4):
            d.ellipse([x - r, h / 2 - r, x + r, h / 2 + r], fill='#FFFDF5')
            box = d.textbbox((0, 0), str(n), font=font)
            d.text((x - (box[0] + box[2]) / 2, h / 2 - (box[1] + box[3]) / 2), str(n), font=font, fill='#17181C')
            if n in (6, 9):
                d.rectangle([x - r * 0.3, h / 2 + r * 0.66, x + r * 0.3, h / 2 + r * 0.74], fill='#17181C')
    atlas.paste(im.resize((W, H), Image.LANCZOS), ((n % 4) * W, (n // 4) * H))
out = ROOT / 'assets/games/pool/balls.jpg'
atlas.save(out, quality=88, optimize=True)
print(out, out.stat().st_size // 1024, 'KB')
