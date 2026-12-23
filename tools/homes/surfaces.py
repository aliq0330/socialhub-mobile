"""Tiling surfaces of the home builder. python -I surfaces.py <download dir> <assets/homes/surfaces>
<name>_c.jpg: colour with a little of its ambient occlusion, brightness set to the wanted mean. <name>_n.jpg: normal x, normal y (OpenGL), roughness.
Drawn here (own work): slats, damask, deco, botanic, stripes, seamroof."""
import json, math, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

src, out = sys.argv[1:3]
here = os.path.dirname(os.path.abspath(__file__))
os.makedirs(out, exist_ok=True)
L = np.array([.3, .59, .11])


def load(p, mode='RGB'):
    return np.asarray(Image.open(p).convert(mode), np.float32) / 255


def to_mean(a, mean):
    lum = a @ L
    a = np.clip(a, 1e-4, 1)
    lo, hi = .15, 6.0
    for _ in range(30):
        g = (lo + hi) / 2
        m = ((a ** g) @ L).mean()
        lo, hi = (g, hi) if m > mean else (lo, g)
    return a ** g if .5 < g < 1.8 else np.clip(a * mean / lum.mean(), 0, 1)


def normal_of(h, k):
    """Normal x, y of a tiling height picture (OpenGL: green points up)."""
    dx = (np.roll(h, 1, 1) - np.roll(h, -1, 1)) * k
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    n = 1 / np.sqrt(dx * dx + dy * dy + 1)
    return np.stack([dx * n * .5 + .5, dy * n * .5 + .5], 2)


def tiled(size, draw, soft=0):
    """Draws a black and white shape that repeats without a seam."""
    s = size * 3
    im = Image.new('L', (s, s), 0)
    d = ImageDraw.Draw(im)
    for ox in range(-1, 4):
        for oy in range(-1, 4):
            draw(d, ox * size, oy * size, size)
    if soft:
        im = im.filter(ImageFilter.GaussianBlur(soft))
    return np.asarray(im.crop((size, size, 2 * size, 2 * size)), np.float32) / 255


def own(name, t):
    n = t['px']
    y, x = np.mgrid[0:n, 0:n] / n
    if name == 'slats':  # upright wooden slats on dark felt: 6 slats per tile
        wood = np.asarray(Image.fromarray((load(f'{src}/oak_c.jpg') * 255).astype(np.uint8)).resize((n, n)), np.float32) / 255
        u = (x * 12) % 1
        face = np.clip((np.minimum(u, 1 - u) - .14) / .05, 0, 1)
        tint = .85 + .3 * np.random.default_rng(3).random(12)[(x * 12).astype(int)]
        c = wood * tint[..., None] * face[..., None] + (1 - face[..., None]) * .03
        return c, normal_of(face, 5), .5 + .4 * (1 - face)
    if name == 'stripes':
        u = np.clip((np.abs(((x * 4) % 1) - .5) - .25) * 40 + .5, 0, 1)
        return np.stack([.8 + .2 * u] * 3, 2), normal_of(u, .2), .75 - .15 * u
    if name == 'seamroof':  # standing-seam metal sheet: two seams per metre
        u = np.minimum((x * 2) % 1, 1 - (x * 2) % 1)
        seam = np.clip(1 - u / .035, 0, 1)
        grain = np.random.default_rng(1).normal(0, 1, (n, n))
        for ax in (0, 1):
            grain = sum(np.roll(grain, k, ax) for k in range(-3, 4)) / 7
        c = .8 - .25 * np.clip(1 - np.abs(u - .05) / .02, 0, 1) + grain * .1
        return np.stack([c] * 3, 2), normal_of(seam, 4), np.clip(.42 + grain * .6, .2, .7)
    if name == 'deco':  # fans
        # rows from top to bottom cover one another like scales
        s = n
        im = Image.new('L', (s * 3, s * 3), 0)
        d = ImageDraw.Draw(im)
        for row in range(-2, 14):
            for col in range(-1, 8):
                cx, cy = (col + .5 * (row % 2)) * s / 2, row * s / 4
                r0 = s / 4
                d.ellipse([cx - r0, cy - r0, cx + r0, cy + r0], fill=0)
                for k in range(5, 0, -1):
                    r = r0 * k / 5
                    d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=255, width=max(2, s // 150))
        g = np.asarray(im.crop((s, s, 2 * s, 2 * s)), np.float32) / 255
        gold = np.array([1.0, .82, .5])
        c = .78 * (1 - g[..., None]) + gold * g[..., None]
        return c, normal_of(g, .8), .8 - .5 * g
    if name == 'boucle':  # looped yarn: small curls that lie over one another
        r = np.random.default_rng(5)
        h = np.zeros((n, n), np.float32)
        q = 15
        gy, gx = np.mgrid[-q:q + 1, -q:q + 1].astype(np.float32)
        for i in range(26000):
            cx, cy, a = r.integers(n), r.integers(n), r.random() * 6.283
            e = 1 + .5 * r.random()
            u, v = (gx * math.cos(a) + gy * math.sin(a)) * e, (gy * math.cos(a) - gx * math.sin(a)) / e
            d = np.abs(np.hypot(u, v) - 8.5)
            z = np.sqrt(np.clip(1 - (d / 4.2) ** 2, 0, 1)) + i / 26000 * .25 * (d < 4.2)
            iy, ix = (cy + gy.astype(int)) % n, (cx + gx.astype(int)) % n
            on = d < 4.2
            h[iy[on], ix[on]] = np.maximum(h[iy, ix] * .55, z)[on]
        return np.stack([.5 + .5 * np.clip(h, 0, 1.1) ** .6] * 3, 2), normal_of(h, 2.2), np.full((n, n), .95)
    if name == 'calacatta':  # white marble with bold grey-gold veins
        r = np.random.default_rng(21)

        def noise(f, seed):
            g = np.random.default_rng(seed).random((f, f)).astype(np.float32)
            fx, fy = x * f, y * f
            x0, y0 = fx.astype(int), fy.astype(int)
            tx, ty = fx - x0, fy - y0
            tx, ty = tx * tx * (3 - 2 * tx), ty * ty * (3 - 2 * ty)
            at = lambda i, j: g[(y0 + j) % f, (x0 + i) % f]
            return (at(0, 0) * (1 - tx) + at(1, 0) * tx) * (1 - ty) + (at(0, 1) * (1 - tx) + at(1, 1) * tx) * ty

        def fbm(f, seed, octaves=6):
            return sum(noise(f * 2 ** i, seed + i) * .5 ** i for i in range(octaves)) / 2
        c = np.zeros((n, n, 3), np.float32) + [.95, .945, .93]
        c -= (fbm(3, 60)[..., None] - .5) * np.array([.09, .085, .075])
        for seed, f, w, k in ((1, 1, .010, .8), (9, 2, .006, .55), (30, 3, .003, .4)):
            v = np.abs(((x + y * (1 if seed != 9 else 2) + (fbm(2, seed) - .5) * 1.5) * f) % 1 - .5)
            wide = w * (1 + 5 * np.clip(fbm(4, seed + 90) - .42, 0, 1) * 4)
            line = np.exp(-v / wide) * np.clip((fbm(3, seed + 50) - .3) * 3, 0, 1)
            halo = np.exp(-v / (wide * 7)) * .25
            m = np.clip((line + halo) * k, 0, 1)[..., None]
            tone = np.array([.42, .42, .43]) * (1 - fbm(2, seed + 70)[..., None]) + np.array([.62, .5, .36]) * fbm(2, seed + 70)[..., None]
            c = c * (1 - m) + tone * m
        return c, np.full((n, n, 2), .5, np.float32), np.full((n, n), .13)
    if name == 'hedge':  # small leaves over leaves, dark in the depth
        r = np.random.default_rng(8)
        h = np.zeros((n, n), np.float32)
        c = np.zeros((n, n, 3), np.float32) + [.12, .16, .1]
        q = 30
        gy, gx = np.mgrid[-q:q + 1, -q:q + 1].astype(np.float32)
        N = 3600
        for i in range(N):
            cx, cy, a, l = r.integers(n), r.integers(n), r.random() * 6.283, r.uniform(15, 25)
            u, v = gx * math.cos(a) + gy * math.sin(a), gy * math.cos(a) - gx * math.sin(a)
            w = l * .42 * np.clip(1 - (u / l) ** 2, 0, 1)
            on = np.abs(v) < w
            depth = i / N
            iy, ix = (cy + gy.astype(int)) % n, (cx + gx.astype(int)) % n
            rib = np.clip(1 - np.abs(v) / 1.6, 0, 1)
            col = (np.array([.75, .95, .55]) + r.uniform(-.12, .12, 3)) * (.3 + .7 * depth)
            c[iy[on], ix[on]] = (col * (1 + .18 * rib[..., None] + .1 * (v / np.maximum(w, 1))[..., None]))[on]
            h[iy[on], ix[on]] = (depth * 14 + 2.5 * (1 - (v / np.maximum(w, 1e-3)) ** 2) - rib)[on]
        return c, normal_of(h, .22), np.full((n, n), .62)
    if name == 'damask':
        def leaf(d, cx, cy, s, a, l, w):
            pts = []
            for i in range(25):
                q = i / 24
                r = math.sin(q * math.pi) ** .8 * w
                pts.append((q * l, r))
            pts += [(p[0], -p[1]) for p in reversed(pts)]
            ca, sa = math.cos(a), math.sin(a)
            d.polygon([(cx + (px * ca - py * sa) * s, cy + (px * sa + py * ca) * s) for px, py in pts], fill=255)

        def draw(d, ox, oy, s):
            for cx, cy in ((.25, .5), (.75, 0), (.75, 1)):
                X, Y = ox + cx * s, oy + cy * s
                for sgn in (1, -1):
                    for a, l, w in ((90, .24, .045), (50, .21, .035), (15, .17, .03), (-20, .15, .026), (-55, .17, .026), (-90, .2, .04)):
                        aa = math.radians(a)
                        leaf(d, X, Y, s, aa if sgn > 0 else math.pi - aa, l, w)
                d.ellipse([X - .035 * s, Y - .035 * s, X + .035 * s, Y + .035 * s], fill=0)
                d.ellipse([X - .02 * s, Y - .02 * s, X + .02 * s, Y + .02 * s], fill=255)
        g = tiled(n, draw, .8)
        return np.stack([.76 + .2 * g] * 3, 2), normal_of(g, .5), .8 - .42 * g
    # botanic: branches with leaves in two soft greens on a light ground
    layers = []
    for seed, shade in ((1, 0), (2, 1), (3, 2)):
        r = np.random.default_rng(seed * 7)
        stems = [(r.random(), r.random(), r.uniform(-.5, .5)) for _ in range(5)]

        def draw(d, ox, oy, s, stems=stems):
            for sx, sy, bend in stems:
                a, x0, y0 = -math.pi / 2 + bend, ox + sx * s, oy + sy * s
                for i in range(13):
                    x1, y1 = x0 + math.cos(a) * s * .026, y0 + math.sin(a) * s * .026
                    d.line([x0, y0, x1, y1], fill=255, width=3)
                    for sg in (1, -1):
                        l = s * (.062 - .0032 * i)
                        la = a + sg * .95
                        pts = [(math.sin(q / 12 * math.pi) * l * .24, q / 12 * l) for q in range(13)]
                        pts += [(-p, q) for p, q in reversed(pts)]
                        d.polygon([(x1 + q * math.cos(la) - p * math.sin(la), y1 + q * math.sin(la) + p * math.cos(la)) for p, q in pts], fill=255)
                    x0, y0, a = x1, y1, a + bend * .09
        layers.append(tiled(n, draw, .7))
    c = np.zeros((n, n, 3)) + [.93, .92, .87]
    for g, col in zip(layers, ([.74, .8, .7], [.55, .66, .53], [.36, .47, .37])):
        c = c * (1 - g[..., None]) + np.array(col) * g[..., None]
    return c, normal_of(layers[2], .3), np.full((n, n), .82)


total = 0
only = set(sys.argv[3:])
for name, t in json.load(open(f'{here}/surfaces.json')).items():
    if name[0] == '_' or only and name not in only:
        continue
    if t['src'] == 'own':
        c, nxy, r = own(name, t)
        c = np.clip(c, 0, 1)
    else:
        c = load(f'{src}/{name}_c.jpg')
        side = c.shape[0]
        if os.path.exists(f'{src}/{name}_a.jpg'):
            o = np.asarray(Image.open(f'{src}/{name}_a.jpg').convert('L').resize((c.shape[1], side)), np.float32)[..., None] / 255
            c = c * (.4 + .6 * o)
        if 'sat' in t:
            l = (c @ L)[..., None]
            c = np.clip(l + (c - l) * t['sat'], 0, 1)
        if 'con' in t:
            c = np.clip(c.mean((0, 1)) + (c - c.mean((0, 1))) * t['con'], 0, 1)
        c = to_mean(c, t['mean'])
        if 'tint' in t:
            c = np.clip(c * np.array(t['tint']), 0, 1)
        nxy = load(f'{src}/{name}_n.jpg')[..., :2]
        r = load(f'{src}/{name}_r.jpg', 'L')
        if 'rough' in t:  # polished stone: the scan's own roughness keeps only its pattern
            r = np.clip((r - r.mean()) * .5 + t['rough'], .05, 1)
    if t.get('rot'):  # the grain always runs along v
        c, r = np.rot90(c), np.rot90(r)
        nxy = np.rot90(nxy)
        nxy = np.stack([1 - nxy[..., 1], nxy[..., 0]], 2)
    px = t['px']
    npx = t.get('npx', 512 if px >= 512 else px)
    Image.fromarray((np.clip(c, 0, 1) * 255 + .5).astype(np.uint8)).resize((px, px), Image.LANCZOS).save(f'{out}/{name}_c.jpg', quality=80, optimize=True)
    r = np.asarray(Image.fromarray(r.astype(np.float32)).resize((nxy.shape[1], nxy.shape[0]), Image.BILINEAR))
    m = np.stack([nxy[..., 0], nxy[..., 1], r], 2)
    Image.fromarray((np.clip(m, 0, 1) * 255 + .5).astype(np.uint8)).resize((npx, npx), Image.BOX if m.shape[0] % npx == 0 else Image.LANCZOS).save(f'{out}/{name}_n.jpg', quality=82, subsampling=0, optimize=True)
    total += os.path.getsize(f'{out}/{name}_c.jpg') + os.path.getsize(f'{out}/{name}_n.jpg')
print('surfaces KB', total // 1024)
