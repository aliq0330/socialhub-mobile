"""Tiling surfaces drawn here, not downloaded: python -I own_surfaces.py <assets/venues>
Each is a height field and a colour field on a torus; the bumps come from the heights, so colour and relief always fit. Writes textures/<name>.jpg and <name>_n.jpg."""
import os, sys
import numpy as np
from PIL import Image

out = sys.argv[1]
rng = np.random.default_rng(11)


def noise(n, cells, seed=None):
    """Smooth noise that repeats, 0..1."""
    r = rng.random((cells, cells))
    t = np.arange(n) / n * cells
    i = t.astype(int)
    f = t - i
    f = f * f * (3 - 2 * f)
    j = (i + 1) % cells
    a = r[i][:, i] * (1 - f) + r[i][:, j] * f
    b = r[j][:, i] * (1 - f) + r[j][:, j] * f
    return a * (1 - f[:, None]) + b * f[:, None]


def save(name, color, height, rough, depth, metres):
    """height in 0..1 times `depth` metres over a tile `metres` wide."""
    n = height.shape[0]
    k = depth * n / metres / 2
    dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * k
    dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * k
    l = np.sqrt(dx * dx + dy * dy + 1)
    nm = np.dstack([-dx / l * .5 + .5, dy / l * .5 + .5, np.clip(rough - rough.mean() + .5, 0, 1)])
    Image.fromarray((np.clip(color, 0, 1) * 255 + .5).astype(np.uint8)).save(f'{out}/textures/{name}.jpg', quality=84, optimize=True)
    nm = Image.fromarray((np.clip(nm, 0, 1) * 255 + .5).astype(np.uint8))
    if n > 640:
        nm = nm.resize((640, 640), Image.LANCZOS)
    nm.save(f'{out}/textures/{name}_n.jpg', quality=78, optimize=True, subsampling=0)
    print(name, os.path.getsize(f'{out}/textures/{name}.jpg') // 1024, os.path.getsize(f'{out}/textures/{name}_n.jpg') // 1024, 'KB')


N = 512
Y, X = np.mgrid[0:N, 0:N] / N

# glazed hand-made tiles, 8 by 8 on the picture (0.8 m): every tile has its own tone and leans a little; white, the scene gives the colour
c = 8
i, j = (X * c).astype(int), (Y * c).astype(int)
u, v = X * c - i, Y * c - j
edge = np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v))
tile = np.clip((edge - .022) / .05, 0, 1)
tile = tile * tile * (3 - 2 * tile)
tone = rng.random((c, c))[j, i]
lx, ly = (rng.random((2, c, c)) - .5)[:, j, i]
wave = noise(N, 24) * .6 + noise(N, 50) * .4
h = tile * (.72 + .5 * lx * (u - .5) + .5 * ly * (v - .5) + .14 * wave)
col = (.62 + .3 * tone + .12 * wave)[..., None] * np.array([1, 1, 1]) * (.45 + .55 * tile[..., None])
save('zellige', col, h, .55 - .4 * tile + .1 * wave, .004, .8)

# billiard cloth
F = 256
f = np.mean([np.roll(rng.random((F, F)), s, 0) for s in range(1)], 0)
f = (f + np.roll(f, 1, 0) + np.roll(f, 1, 1) + np.roll(f, (1, 1), (0, 1))) / 4
save('felt', (.74 + .28 * (f - .5) + .08 * (noise(F, 6) - .5))[..., None] * np.ones(3), f, np.full((F, F), .5), .0006, .4)


def smooth(d, w):
    t = np.clip(.5 - d / w, 0, 1)
    return t * t * (3 - 2 * t)


# damask: a mirrored leaf ornament in two rows, the second moved by half; the ornament is a little lighter and smoother than its ground
def ornament(x, y):
    x = np.abs(x)
    m = np.zeros_like(x)
    a = np.arctan2(y, x)
    r = np.hypot(x, y)
    m = np.maximum(m, smooth(r - (.10 + .035 * np.cos(6 * a)), .02))
    for s in (1, -1):
        yy = y * s
        for (cx, cy, w, l, t) in ((.0, .27, .055, .15, 0), (.13, .17, .045, .13, .75), (.2, .02, .04, .11, 1.35), (.11, .36, .03, .09, .5)):
            px, py = x - cx, yy - cy
            q = px * np.cos(t) - py * np.sin(t)
            p = px * np.sin(t) + py * np.cos(t)
            leaf = np.abs(q) - w * np.sqrt(np.clip(1 - (p / l) ** 2, 0, 1)) * (1 - .35 * p / l)
            m = np.maximum(m, smooth(np.where(np.abs(p) < l, leaf, 1), .014) * (1 - .55 * smooth(np.abs(q) - .004, .008)))
        ring = np.abs(np.hypot(x - .3, (yy - .27) * .85) - .11) - .012
        m = np.maximum(m, smooth(ring, .014) * (np.arctan2(yy - .27, x - .3) > -1.9))
    return m


def wrap(t):
    return (t + .5) % 1 - .5


m = np.maximum(ornament(wrap(X * 2 - .5) / 1.0, wrap(Y - .25) * 1.25), ornament(wrap(X * 2), wrap(Y - .75) * 1.25))
weave = (np.sin(X * 2 * np.pi * 128) * np.sin(Y * 2 * np.pi * 128)) * .5 + .5
col = .82 + .12 * m + .05 * (weave - .5) + .03 * (noise(N, 9) - .5)
save('damask', col[..., None] * np.ones(3), m * .8 + weave * .15, .62 - .28 * m, .0012, .6)

# art deco fans: rows of shells with fine ribs, each row covers the foot of the one above
rows, cols = 8, 4
best = np.zeros((N, N))
hh = np.zeros((N, N))
for k in range(rows * 2 + 4):
    cy = (k - 1) / (rows * 1.0) - .1
    if cy > 1.3:
        break
    off = .5 * (k % 2)
    x = wrap(X * cols - off)
    y = (cy - Y) * cols
    r = np.hypot(x, y)
    inside = (r < .5) & (y > -.02)
    a = np.arctan2(y, x)
    ribs = .5 + .5 * np.cos(a * 18)
    rim = np.maximum(smooth(np.abs(r - .47) - .012, .012), smooth(np.abs(r - .38) - .006, .01))
    line = np.maximum(rim, (1 - smooth(r - .12, .02)) * smooth(r - .38, .01) * (ribs > .86))
    best = np.where(inside, line, best)
    hh = np.where(inside, .5 + .5 * line, hh)
save('deco', (.3 + .7 * best)[..., None] * np.ones(3), hh, .6 - .35 * best, .0015, .8)

# a woven carpet for the arcade: overlapping rings and stepped diamonds in thin threads of plum, petrol and old gold on midnight blue
N = 1024
Y, X = np.mgrid[0:N, 0:N] / N
yarn = .5 + .5 * np.sin(X * 2 * np.pi * 160) * np.sin(Y * 2 * np.pi * 160)
fluff = noise(N, 256) * .5 + noise(N, 128) * .5
col = np.array([.075, .08, .19]) * np.ones((N, N, 3)) * (1 + .35 * (noise(N, 5) - .5))[..., None]
lines = np.zeros((N, N))


def thread(d, w, c, a=1.0):
    global col, lines
    m = smooth(np.abs(d) - w, .003) * a
    col = col * (1 - m[..., None]) + np.array(c) * m[..., None]
    lines = np.maximum(lines, m)


GOLD, PLUM, PETROL = (.80, .56, .27), (.62, .18, .47), (.13, .50, .60)
for ox, oy in ((0, 0), (.5, .5)):
    x, y = wrap(X - ox), wrap(Y - oy)
    r = np.hypot(x, y)
    for q, (w, c) in {.353: (.006, PLUM), .325: (.0022, GOLD), .30: (.0022, PLUM)}.items():
        thread(r - q, w, c)
for ox, oy in ((.5, 0), (0, .5)):
    x, y = np.abs(wrap(X - ox)), np.abs(wrap(Y - oy))
    for q, w, c in ((.135, .005, PETROL), (.108, .002, GOLD), (.08, .002, PETROL)):
        thread((x + y) * .7071 - q, w, c)
    solid = smooth((x + y) * .7071 - .045, .003)
    col = col * (1 - solid[..., None]) + np.array(GOLD) * solid[..., None]
for ox, oy in ((0, 0), (.5, .5)):
    r = np.hypot(wrap(X - ox), wrap(Y - oy))
    thread(r - .06, .005, PETROL)
    thread(r - .035, .002, GOLD)
col = col * (.74 + .3 * yarn + .25 * (fluff - .5))[..., None]
save('arcadeweave', col, yarn * .7 + fluff * .3 + lines * .25, np.full((N, N), .5), .0022, 2.0)
