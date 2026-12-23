"""python -I tools/homes/art.py <out dir>     Own abstract pictures for the frames (CC0): art1..art8_c.jpg, 768 px."""
import math, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
out, S, Q = sys.argv[1], 768, 2
N = S * Q
rgb = lambda h: tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))


def noise(n, f, seed, octaves=5):
    r = np.random.default_rng(seed)
    a = np.zeros((n, n), np.float32)
    for o in range(octaves):
        k = f * 2 ** o + 1
        a += np.asarray(Image.fromarray(r.random((k, k)).astype(np.float32)).resize((n, n), Image.BICUBIC)) * .5 ** o
    a -= a.min()
    return a / a.max()


def blob(cx, cy, r, seed, wob=.18, n=160, sx=1.0, sy=1.0):
    g = np.random.default_rng(seed)
    p = g.random(5) * 6.28
    t = np.linspace(0, math.tau, n, endpoint=False)
    q = r * (1 + wob * (np.sin(2 * t + p[0]) * .6 + np.sin(3 * t + p[1]) * .35 + np.sin(5 * t + p[2]) * .12))
    return [(cx + math.cos(a) * b * sx, cy + math.sin(a) * b * sy) for a, b in zip(t, q)]


def finish(im, i, grain=5):
    a = np.asarray(im.resize((S, S), Image.LANCZOS), np.float32)
    r = np.random.default_rng(i)
    paper = noise(S, 90, i + 50, 3)[..., None] - .5
    a = a + r.normal(0, grain, (S, S, 1)) + paper * 12
    Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save(os.path.join(out, f'art{i}_c.jpg'), quality=82, optimize=True)


def shape(im, pts, col, tex=0, seed=0):
    """A shape with the uneven colour of a brush."""
    m = Image.new('L', im.size, 0)
    ImageDraw.Draw(m).polygon(pts, fill=255)
    a = np.zeros((N, N, 3), np.float32) + rgb(col)
    if tex:
        a = a * (1 - tex + 2 * tex * noise(N, 14, seed)[..., None])
    im.paste(Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)), (0, 0), m)


u = lambda *a: [v * N for v in a]
# 1: calm shapes, wide format
im = Image.new('RGB', (N, N), rgb('#efe6d8'))
for x, y, r, s, c, sx in ((.3, .62, .3, 3, '#c9a184', 1.1), (.66, .36, .25, 8, '#7f8f7e', .9), (.52, .72, .17, 5, '#2f3a3a', 1.3), (.78, .7, .13, 2, '#d9b777', .8)):
    shape(im, blob(x * N, y * N, r * N, s, sx=sx), c, .12, s)
d = ImageDraw.Draw(im)
for k in range(5):
    d.line([(N * (.12 + k * .02 + .02 * math.sin(t * 5 + k)), N * (.1 + t * .8)) for t in np.linspace(0, 1, 80)], fill=rgb('#2f3a3a'), width=4)
finish(im, 1)
# 2: a stem with leaves
im = Image.new('RGB', (N, N), rgb('#f3ede1'))
shape(im, blob(.5 * N, .4 * N, .3 * N, 4, .06), '#d9a27f', .08, 4)
stem = [(N * (.5 + .05 * math.sin(t * 3)), N * (.95 - .82 * t)) for t in np.linspace(0, 1, 60)]
ImageDraw.Draw(im).line(stem, fill=rgb('#2c3b34'), width=9)
for i in range(9):
    x, y = stem[8 + i * 6]
    for s in (-1, 1):
        l, a = N * (.24 - i * .017), -math.pi / 2 + s * (1.05 - i * .05)
        pts = [(q / 24 * l, math.sin(q / 24 * math.pi) ** .9 * l * .16) for q in range(25)]
        pts += [(q, -w) for q, w in reversed(pts)]
        shape(im, [(x + q * math.cos(a) - w * math.sin(a), y + q * math.sin(a) + w * math.cos(a)) for q, w in pts], '#3f5a4c', .1, i)
finish(im, 2)
# 3: circles and arches
im = Image.new('RGB', (N, N), rgb('#ece3d3'))
d = ImageDraw.Draw(im)
for k, c in enumerate(('#b9573a', '#d98f5e', '#e6bf8e', '#ece3d3')):
    r = .36 - k * .085
    d.pieslice(u(.5 - r, .62 - r, .5 + r, .62 + r), 180, 360, fill=rgb(c))
    d.rectangle(u(.5 - r, .619, .5 + r, .86), fill=rgb(c))
d.ellipse(u(.6, .1, .82, .32), fill=rgb('#2f4858'))
d.rectangle(u(0, .86, 1, 1), fill=rgb('#2f4858'))
finish(im, 3, 7)
# 4, 5, 6: a set of three in ink and sand
for i, seed in ((4, 11), (5, 27), (6, 35)):
    im = Image.new('RGB', (N, N), rgb('#f2ebdf'))
    shape(im, blob(N * (.4 + .1 * (i % 2)), N * .45, .27 * N, seed, .2), ('#c7b299', '#8c9a8b', '#cf9a7c')[i - 4], .1, seed)
    shape(im, blob(N * (.62 - .12 * (i % 2)), N * .66, .17 * N, seed + 1, .2), '#2b2f33', .15, seed + 2)
    d = ImageDraw.Draw(im)
    g = np.random.default_rng(seed)
    p = g.random(4) * 6
    d.line([(N * (.5 + .33 * math.sin(t * 6.3 + p[0]) * (.5 + .5 * math.cos(t * 2.3 + p[1]))), N * (.5 + .36 * math.cos(t * 5.1 + p[2]))) for t in np.linspace(0, 1, 300)], fill=rgb('#1f2224'), width=7, joint='curve')
    finish(im, i)
# 7: hills in the evening
yy = np.linspace(0, 1, N)[:, None]
top, low = np.array(rgb('#e9c9a4')), np.array(rgb('#e08f6a'))
im = Image.fromarray(np.broadcast_to((top * (1 - yy) + low * yy)[:, None], (N, N, 3)).astype(np.uint8))
ImageDraw.Draw(im).ellipse(u(.56, .2, .76, .4), fill=rgb('#fbeed6'))
for k, c in enumerate(('#c97c68', '#9c5f63', '#6b4a5b', '#40364a', '#262338')):
    f = noise(N, 3 + k, 70 + k, 5)[0]
    shape(im, [(0, N)] + [(x, N * (.45 + k * .11 - .17 * f[x])) for x in range(0, N, 6)] + [(N, N * .6 + k * 9), (N, N)], c, .05, k)
finish(im, 7, 4)
# 8: poured colour
a, b = noise(N, 2, 91, 6), noise(N, 3, 92, 6)
t = np.sin((a * 5 + b * 3) * math.pi) * .5 + .5
P = np.array([rgb(c) for c in ('#f4efe6', '#c8d3d0', '#6f8f93', '#27434d', '#c9a468')], np.float32)
q = np.clip(t * 4, 0, 3.999)
k = q.astype(int)
f = (q - k)[..., None]
finish(Image.fromarray((P[k] * (1 - f) + P[k + 1] * f).astype(np.uint8)), 8, 3)
