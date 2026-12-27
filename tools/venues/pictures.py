"""Venue prop pipeline, step 3: <work>/<id>_c.png and _n.png -> small JPG files next to the GLBs. python -I pictures.py <models.json> <work> <out> [id ...]"""
import json, os, sys
from PIL import Image

import math
import numpy as np

cfg, work, out = sys.argv[1:4]
SPECS = json.load(open(cfg))
NEON = np.array([[224, 51, 143], [37, 184, 214], [240, 180, 41], [122, 74, 224], [54, 201, 138]], float)


def paint(im, rects):
    """Brand names, game titles and characters on a model's picture are painted over with drawings of our own ('paint' in models.json: x0, y0, x1, y1 as parts of the picture, pattern)."""
    a = np.asarray(im).astype(float).copy()
    H, W = a.shape[:2]
    r = np.random.default_rng(5)
    for x0, y0, x1, y1, kind in rects:
        x0, x1, y0, y1 = int(x0 * W), int(x1 * W), int(y0 * H), int(y1 * H)
        w, h = x1 - x0, y1 - y0
        yy, xx = np.mgrid[0:h, 0:w]
        old = a[y0:y1, x0:x1]
        if kind[0] == '#':
            new = np.zeros((h, w, 3)) + [int(kind[i:i + 2], 16) for i in (1, 3, 5)]
        elif kind == 'dark':
            new = np.zeros((h, w, 3)) + 26
        elif kind == 'neon':  # slanted bands of colour
            t = (xx * .7 + yy) / max(6, min(w, h) * .32)
            new = NEON[np.floor(t).astype(int) % 5] * np.where((t % 1) < .62, .85, .12)[..., None]
        elif kind == 'blocks':  # a small game of falling blocks
            n = 9
            c = max(2, w // n)
            gx, gy = xx // c, yy // c
            rows = h // c + 1
            on = np.zeros((rows, n + 2), int)
            for i in range(n + 2):
                on[rows - 2 - r.integers(1, 4):, i] = r.integers(1, 6)
            on[2, 3:6] = 1
            on[3, 4] = 1
            v = on[gy, np.minimum(gx, n + 1)]
            new = np.where(((v > 0) & (xx % c > 0) & (yy % c > 0))[..., None], NEON[v - 1], np.array([14, 12, 40.0]))
        elif kind == 'dots':
            q = 14
            d = np.hypot(xx % q - q / 2, yy % q - q / 2)
            new = np.where((d < q * .28)[..., None], np.array([245, 190, 60.0]), np.array([190, 22, 26.0]))
        elif kind == 'rink':
            new = np.zeros((h, w, 3)) + [70, 160, 250]
            d = np.hypot(xx - w / 2, yy - h / 2)
            red = (abs(d - h * .2) < 1.3) | (abs(xx - w / 2) < 1.3)
            red |= (abs(np.hypot(xx, yy - h / 2) - h * .24) < 1.3) | (abs(np.hypot(xx - w, yy - h / 2) - h * .24) < 1.3)
            new[red] = [225, 60, 70]
            new[(abs(xx - w * .3) < 1.2) | (abs(xx - w * .7) < 1.2)] = [245, 245, 250]
        elif kind == 'arrows':
            u, v = (xx / w * 4) % 1 - .5, (yy / h * 3) % 1 - .5
            k = (xx * 4 // w + yy * 3 // h) % 4
            for i in range(4):
                m = k == i
                u[m], v[m] = u[m] * math.cos(i * math.pi / 2) - v[m] * math.sin(i * math.pi / 2), u[m] * math.sin(i * math.pi / 2) + v[m] * math.cos(i * math.pi / 2)
            arrow = ((abs(u) < .32 - (v + .3)) & (v > -.05) & (v < .3)) | ((abs(u) < .1) & (v > -.32) & (v <= -.04))
            new = np.where(arrow[..., None], NEON[k % 5], np.array([36, 22, 70.0]) * (1 + yy / h)[..., None])
        elif kind == 'dered':
            new = old.copy()
            m = old[..., 0] > old[..., 2] * 1.15
            new[m] = np.array([58, 86, 112.0]) * (old[m].mean(1, keepdims=True) / 90).clip(.5, 1.3)
        a[y0:y1, x0:x1] = new
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))


total = 0
for mid in sys.argv[4:] or SPECS:
    c = f'{work}/{mid}_c.png'
    if not os.path.exists(c):
        continue
    im = Image.open(c).convert('RGB')
    if SPECS[mid].get('paint'):
        im = paint(im, SPECS[mid]['paint'])
    if SPECS[mid].get('lift'):  # a picture that is too dark for the light of our scenes: gamma, then a gain per colour
        g, *k = SPECS[mid]['lift']
        im = Image.fromarray((np.clip((np.asarray(im, float) / 255) ** (1 / g) * np.array(k), 0, 1) * 255 + .5).astype(np.uint8))
    most = SPECS[mid].get('tex', 1024)
    if im.width > most:
        im = im.resize((most, im.height * most // im.width), Image.LANCZOS)
    im.save(f'{out}/{mid}_c.jpg', quality=78, optimize=True, subsampling=1)
    total += os.path.getsize(f'{out}/{mid}_c.jpg')
    n = f'{work}/{mid}_n.png'
    if os.path.exists(n):
        im = Image.open(n).convert('RGB')
        cut = json.load(open(f'{work}/{mid}.json'))['cut']
        if im.width > most:
            im = im.resize((most, im.height * most // im.width), Image.BOX)
        if not cut and im.width >= 256:
            im = im.resize((im.width // 2, im.height // 2), Image.BOX)
        im.save(f'{out}/{mid}_n.jpg', quality=72, optimize=True, subsampling=0)
        total += os.path.getsize(f'{out}/{mid}_n.jpg')
print('pictures', total // 1024, 'KB')
