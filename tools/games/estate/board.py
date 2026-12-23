"""The printed faces of the 32 fields: assets/games/estate/board.png (2048 x 2048, with alpha: the paper's colour comes from the player's board).
28 fields of 256 x 409 in rows of eight, the outer edge below; under them the four corners of 412 x 412.
   PYTHONPATH=<folder with PIL> python3 tools/games/estate/board.py"""
import math
import pathlib
import random

from PIL import Image, ImageDraw, ImageFont

ROOT = pathlib.Path(__file__).resolve().parents[3]
FONT = str(ROOT / 'assets/fonts/games/DynaPuff_700Bold.ttf')
Q = 2  # drawn larger, then made smooth
REGION = {'southeast': '#C96A2B', 'east': '#7A5BC7', 'blacksea': '#1F8F5F', 'central': '#CF9A17', 'south': '#E2582F', 'aegean': '#1F8CC4', 'marmara': '#D13A5B'}
C, S, X, T = 'city', 'sight', 'surprise', 'tax'
FIELDS = [
    (C, 'Mardin', 80, 'southeast'), (C, 'Urfa', 90, 'southeast'), (S, 'Nemrut', 160, ''), (C, 'Antep', 110, 'southeast'), (X,), (C, 'Kars', 120, 'east'), (C, 'Van', 130, 'east'),
    (C, 'Erzurum', 140, 'east'), (C, 'Rize', 150, 'blacksea'), (C, 'Trabzon', 170, 'blacksea'), (S, 'Kapadokya', 160, ''), (C, 'Samsun', 180, 'blacksea'), (X,), (C, 'Konya', 190, 'central'),
    (C, 'Kayseri', 200, 'central'), (C, 'Ankara', 230, 'central'), (S, 'Pamukkale', 160, ''), (C, 'Mersin', 220, 'south'), (C, 'Adana', 240, 'south'), (X,), (C, 'Antalya', 270, 'south'),
    (C, 'Denizli', 260, 'aegean'), (C, 'Muğla', 290, 'aegean'), (S, 'Efes', 160, ''), (C, 'İzmir', 320, 'aegean'), (T,), (C, 'Bursa', 340, 'marmara'), (C, 'İstanbul', 400, 'marmara'),
]


def text(d, box, s, size, fill, shadow=None):
    x0, y0, x1, y1 = box
    f = ImageFont.truetype(FONT, size)
    while d.textlength(s, font=f) > (x1 - x0) and size > 8:
        size -= 1
        f = ImageFont.truetype(FONT, size)
    at = ((x0 + x1) / 2, (y0 + y1) / 2)
    if shadow:
        d.text((at[0], at[1] + size * 0.06), s, font=f, fill=shadow, anchor='mm')
    d.text(at, s, font=f, fill=fill, anchor='mm')


def mix(a, b, t):
    p, q = [[int(c[i:i + 2], 16) for i in (1, 3, 5)] for c in (a, b)]
    return tuple(round(x + (y - x) * t) for x, y in zip(p, q))


def field(i):
    w, h = 256 * Q, 409 * Q
    im = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    f = FIELDS[i]
    m = 7 * Q
    band = 118 * Q
    if f[0] in (C, S):
        col = REGION.get(f[3], '#B98A1E')
        # The band with the name, a lighter line above it.
        d.rounded_rectangle((m, h - band, w - m, h - m), 16 * Q, fill=col)
        d.rounded_rectangle((m, h - band, w - m, h - band + 40 * Q), 16 * Q, fill=mix(col, '#FFFFFF', 0.12))
        d.rectangle((m, h - band + 22 * Q, w - m, h - band + 60 * Q), fill=col)
        text(d, (m + 9 * Q, h - band + 6 * Q, w - m - 9 * Q, h - 50 * Q), f[1], 62 * Q, '#FFFFFF', mix(col, '#000000', 0.45))
        text(d, (m + 20 * Q, h - 52 * Q, w - m - 20 * Q, h - m - 6 * Q), f'₺{f[2]}', 38 * Q, mix(col, '#FFFFFF', 0.78))
        # A soft tone of the region where the buildings stand.
        d.rounded_rectangle((m, m, w - m, 200 * Q), 16 * Q, fill=(*mix(col, '#FFFFFF', 0.1), 66))
        if f[0] == S:
            for k in range(5):
                a, r = math.pi / 2 + k * 2 * math.pi / 5, 17 * Q
                x, y = w / 2 + (k - 2) * 40 * Q, h - band - 26 * Q
                star = [(x + (r if j % 2 == 0 else r * 0.42) * math.sin(j * math.pi / 5), y - (r if j % 2 == 0 else r * 0.42) * math.cos(j * math.pi / 5)) for j in range(10)]
                d.polygon(star, fill=(*mix(col, '#FFFFFF', 0.12), 255))
                del a
    else:
        col = '#7B35D6' if f[0] == X else '#3C4A63'
        d.rounded_rectangle((m, m, w - m, h - m), 16 * Q, fill=col)
        rnd = random.Random(i)
        if f[0] == X:
            for _ in range(16):
                x, y, s = rnd.uniform(24, 232) * Q, rnd.uniform(24, 385) * Q, rnd.uniform(16, 34) * Q
                text(d, (x - s, y - s, x + s, y + s), '?', int(s * 1.7), (*mix(col, '#FFFFFF', 0.16), 255))
            text(d, (0, h - 175 * Q, w, h - 20 * Q), '?', 190 * Q, '#FFD23F', '#3F1480')
        else:
            for k in range(-4, 12):
                d.line((k * 46 * Q, h - m, k * 46 * Q + 200 * Q, m), fill=mix(col, '#FFFFFF', 0.07), width=14 * Q)
            d.rounded_rectangle((0, 0, w, h), 0, outline=(0, 0, 0, 0), width=m)
            text(d, (0, h - 165 * Q, w, h - 20 * Q), '%', 160 * Q, '#FFC65C', '#18202F')
    return im.resize((256, 409), Image.LANCZOS)


def corner(kind):
    n = 412 * Q
    im = Image.new('RGBA', (n, n), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    m = 8 * Q
    col = {'start': '#17A673', 'storm': '#34567C', 'festival': '#D6347F', 'airport': '#2C8FD9'}[kind]
    d.rounded_rectangle((m, m, n - m, n - m), 26 * Q, fill=col)
    lay = Image.new('RGBA', (n, n), (0, 0, 0, 0))
    e = ImageDraw.Draw(lay)
    light = mix(col, '#FFFFFF', 0.16)
    rnd = random.Random(3)
    if kind == 'start':
        for k in range(6):
            x = n * (0.86 - k * 0.17)
            e.polygon([(x, n * 0.14), (x - n * 0.09, n * 0.14), (x - n * 0.2, n * 0.5), (x - n * 0.09, n * 0.86), (x, n * 0.86), (x - n * 0.11, n * 0.5)], fill=light)
    elif kind == 'storm':
        for _ in range(70):
            x, y, s = rnd.uniform(0, n), rnd.uniform(0, n), rnd.uniform(20, 46) * Q
            e.line((x, y, x - s * 0.4, y + s), fill=mix(col, '#BFE6FF', 0.4), width=5 * Q)
    elif kind == 'festival':
        for k in range(12):
            a = k * math.pi / 6
            e.polygon([(n / 2, n / 2), (n / 2 + n * math.cos(a), n / 2 + n * math.sin(a)), (n / 2 + n * math.cos(a + math.pi / 12), n / 2 + n * math.sin(a + math.pi / 12))], fill=light)
        for _ in range(46):
            x, y, s = rnd.uniform(24, 388) * Q, rnd.uniform(24, 388) * Q, rnd.uniform(5, 10) * Q
            e.rectangle((x - s, y - s * 0.6, x + s, y + s * 0.6), fill=rnd.choice(['#FFD23F', '#2EC4B6', '#FFFFFF', '#8AC926', '#FF9F6B']))
    else:
        for r in (0.44, 0.32, 0.2):
            e.ellipse((n * (0.5 - r), n * (0.5 - r), n * (0.5 + r), n * (0.5 + r)), outline=light, width=13 * Q)
        for x, y, s in [(0.2, 0.24, 1), (0.74, 0.2, 0.8), (0.8, 0.76, 1.1), (0.22, 0.8, 0.8)]:
            for dx, dy, r in [(-0.06, 0, 0.045), (0, -0.018, 0.06), (0.065, 0.002, 0.042)]:
                e.ellipse((n * (x + (dx - r) * s), n * (y + (dy - r) * s), n * (x + (dx + r) * s), n * (y + (dy + r * 0.7) * s)), fill=mix(col, '#FFFFFF', 0.5))
    mask = Image.new('L', (n, n), 0)
    ImageDraw.Draw(mask).rounded_rectangle((m, m, n - m, n - m), 26 * Q, fill=255)
    im.paste(lay, (0, 0), Image.composite(lay.split()[3], Image.new('L', (n, n), 0), mask))
    d.rounded_rectangle((m + 6 * Q, m + 6 * Q, n - m - 6 * Q, n - m - 6 * Q), 22 * Q, outline=mix(col, '#FFFFFF', 0.45), width=5 * Q)
    return im.resize((412, 412), Image.LANCZOS)


if __name__ == '__main__':
    out = Image.new('RGBA', (2048, 2048), (0, 0, 0, 0))
    for i in range(len(FIELDS)):
        out.paste(field(i), (i % 8 * 256, i // 8 * 409))
    for k, kind in enumerate(('start', 'storm', 'festival', 'airport')):
        out.paste(corner(kind), (k * 412, 1636))
    out = out.quantize(255, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE)
    out.save(ROOT / 'assets/games/estate/board.png', optimize=True)
    print((ROOT / 'assets/games/estate/board.png').stat().st_size, 'bytes')
