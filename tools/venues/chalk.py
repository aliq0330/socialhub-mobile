"""The café's menu, drawn in chalk without a word (the app speaks more than one language): coffee, tea, lemonade and cake, each with its price in dots, under the outline
of a cat's head. python chalk.py <assets/venues/art>"""
import math, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

K, W, H = 3, 420, 600
r = np.random.default_rng(4)
board = np.full((H * K, W * K, 3), (31, 38, 35), float)
# wiped chalk left on the slate
cloud = sum(np.asarray(Image.fromarray((r.random((n * 3 // 2, n)) * 255).astype(np.uint8)).resize((W * K, H * K), Image.BICUBIC), float) * k for n, k in ((3, .5), (7, .3), (18, .2)))
board += ((cloud - cloud.mean()) * .11)[..., None]
ink = Image.new('L', (W * K, H * K), 0)
d = ImageDraw.Draw(ink)


def line(pts, w=3.2, closed=False, k=235):
    p = [(x * K + r.normal(0, .5), y * K + r.normal(0, .5)) for x, y in pts]
    if closed:
        p.append(p[0])
    d.line(p, fill=k, width=round(w * K), joint='curve')
    for x, y in p:
        q = w * K / 2
        d.ellipse((x - q, y - q, x + q, y + q), fill=k)


arc = lambda x, y, rx, ry, a, b, n=26: [(x + rx * math.cos(math.radians(t)), y + ry * math.sin(math.radians(t))) for t in np.linspace(a, b, n)]
wave = lambda x, y, h: [(x + 4 * math.sin(t * 5), y - h * t) for t in np.linspace(0, 1, 16)]
# the cat
cx, cy, s = W / 2, 92, 62
face = [(-.95, -.3), (-.92, -1.05), (-.4, -.68), (.4, -.68), (.92, -1.05), (.95, -.3)]
line([(cx + a * s, cy + b * s) for a, b in face], 4)
line(arc(cx, cy - .3 * s, .95 * s, 1.0 * s, 0, 180), 4)
for e in (-1, 1):
    line(arc(cx + e * .42 * s, cy - .1 * s, .17 * s, .15 * s, 180, 360), 4)
    for b in (.12, .3):
        line([(cx + e * .62 * s, cy + b * s), (cx + e * 1.35 * s, cy + (b * 1.6 - .12) * s)], 2.6)
line([(cx - 14, cy + 16), (cx - 7, cy + 23), (cx, cy + 15), (cx + 7, cy + 23), (cx + 14, cy + 16)], 3.4)
# a line with a flourish
line([(60, 178), (180, 178)], 2.6), line([(240, 178), (360, 178)], 2.6), line(arc(210, 178, 12, 7, 0, 360), 2.6)


def row(y, draw, price):
    draw(92, y)
    for i in range(12):
        x = 160 + i * 11
        line([(x, y + 14), (x + 1.5, y + 14)], 2.8, k=150)
    for i in range(price):
        line(arc(312 + i * 24, y + 10, 8, 8, 0, 360), 3)


def coffee(x, y):
    line([(x - 28, y - 14), (x - 22, y + 16), (x + 14, y + 16), (x + 20, y - 14)], 3.6, True)
    line(arc(x + 22, y - 1, 11, 9, -80, 80), 3.2), line(arc(x - 4, y + 23, 36, 5, 0, 180), 3)
    for a in (-14, -2, 10):
        line(wave(x + a, y - 22, 16), 2.4, k=170)


def tea(x, y):
    left = [(-13, -26), (-14, -16), (-8, -4), (-14, 10), (-9, 20)]
    line([(x + a, y + b) for a, b in left] + [(x - a, y + b) for a, b in left[::-1]], 3.6, True)
    line([(x - 13, y - 14), (x + 13, y - 14)], 2.4), line(arc(x, y + 24, 28, 5, 0, 360), 3)


def lemon(x, y):
    line([(x - 16, y - 24), (x - 12, y + 24), (x + 12, y + 24), (x + 16, y - 24)], 3.6, True)
    line([(x + 2, y + 14), (x + 12, y - 38), (x + 22, y - 42)], 3), line(arc(x + 24, y - 14, 12, 12, 0, 360), 3)
    for t in (0, 60, 120):
        line([(x + 24 - 9 * math.cos(math.radians(t)), y - 14 - 9 * math.sin(math.radians(t))), (x + 24 + 9 * math.cos(math.radians(t)), y - 14 + 9 * math.sin(math.radians(t)))], 1.8, k=170)


def cake(x, y):
    line([(x - 28, y), (x + 26, y - 14), (x + 26, y + 12), (x - 28, y + 22)], 3.6, True)
    line([(x - 28, y), (x - 2, y - 22), (x + 26, y - 14)], 3.2), line([(x - 28, y + 11), (x + 26, y - 1)], 2.4)
    line(arc(x + 6, y - 28, 6, 6, 0, 360), 3.4), line([(x - 36, y + 28), (x + 34, y + 28)], 3)


for i, (f, p) in enumerate(((coffee, 2), (tea, 1), (lemon, 2), (cake, 3))):
    row(236 + i * 88, f, p)
line([(28, 26), (28, 574), (392, 574), (392, 26)], 2.4, True, 120)
a = np.asarray(ink.filter(ImageFilter.GaussianBlur(1.2 * K / 3)), float) / 255
grain = np.asarray(Image.fromarray((r.random((H, W)) * 255).astype(np.uint8)).resize((W * K, H * K), Image.BILINEAR), float) / 255
a = np.clip(a * (.55 + .75 * grain), 0, 1)[..., None]
im = Image.fromarray(np.clip(board * (1 - a) + np.array([238, 232, 214]) * a, 0, 255).astype(np.uint8)).resize((W, H), Image.LANCZOS)
im.save(f'{sys.argv[1]}/menuchalk.jpg', quality=82, optimize=True)
