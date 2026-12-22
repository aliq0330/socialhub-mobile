"""Pieces of the open-air venues: ground with hills around it, winding paths, trees, lamp posts, light strings, water, tents."""
from common import *


def noise2(x, z, seed=3):
    """Smooth random hills, about -1..1."""
    r = np.random.default_rng(seed)
    v = 0
    for i in range(7):
        a, f, p = r.uniform(0, 6.3), r.uniform(.03, .11), r.uniform(0, 6.3)
        v = v + np.sin((x * math.cos(a) + z * math.sin(a)) * f + p)
    return v / 4


def hills(S, mat, bx, bz, far=80, rise=5, seed=3, step=6.0, skip=None, start=1.0, density=.22, tint=None, valley=None):
    """Land around the walkable rectangle (|x| <= bx, |z| <= bz): flat at its edge, then slowly rising into low hills. skip(x, z): quads to leave out; valley(x, z): 0 where the land stays low."""
    def h(x, z):
        d = np.maximum(np.maximum(np.abs(x) - bx, np.abs(z) - bz), 0)
        k = np.clip((d - start) / 26, 0, 1)
        v = 1 if valley is None else np.clip(valley(x, z), 0, 1)
        return k * k * (3 - 2 * k) * (rise * (.75 + .6 * noise2(x, z, seed))) * v
    S.hill = h
    def sheet(xs, zs):
        g = np.array([[(x, float(h(x, z)), z) for x in xs] for z in zs])
        if skip is None:
            S.patch(mat, g, out=(0, -40, 0), smooth=True, density=density, uv=g[:, :, [0, 2]] / S.mats[mat].m, tint=tint)
        else:
            for i in range(len(zs) - 1):
                run = None
                for j in range(len(xs)):
                    ok = j < len(xs) - 1 and not skip((xs[j] + xs[j + 1]) / 2, (zs[i] + zs[i + 1]) / 2)
                    if ok and run is None:
                        run = j
                    if not ok and run is not None:
                        q = g[i:i + 2, run:j + 1]
                        S.patch(mat, q, out=(0, -40, 0), smooth=True, density=density, uv=q[:, :, [0, 2]] / S.mats[mat].m, tint=tint)
                        run = None
    ax = lambda a, b: np.linspace(a, b, max(2, int(abs(b - a) / step) + 1))
    sheet(ax(-far, far), ax(bz, far)), sheet(ax(-far, far), ax(-far, -bz))
    sheet(ax(bx, far), ax(-bz, bz)), sheet(ax(-far, -bx), ax(-bz, bz))


def curve(pts, n=8):
    """A smooth line through the points (Catmull-Rom)."""
    P = [np.asarray(p, float) for p in pts]
    P = [2 * P[0] - P[1]] + P + [2 * P[-1] - P[-2]]
    out = []
    for a, b, c, d in zip(P, P[1:], P[2:], P[3:]):
        for t in np.linspace(0, 1, n, endpoint=False):
            out.append(.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return np.array(out + [P[-2]])


def path(S, mat, pts, w, y=.015, edge=None, n=8, smooth=True):
    """A path along a smooth line of (x, z) points; edge: the surface of its kerb stones.
    Two paths that cross need different heights (y): at the same height each one shades the other and the light map gets a black hole there."""
    c = curve(pts, n) if smooth else np.asarray(pts, float)
    t = np.gradient(c, axis=0)
    t /= np.maximum(np.linalg.norm(t, axis=1, keepdims=True), 1e-9)
    s = np.stack([t[:, 1], -t[:, 0]], 1)
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))])
    k = S.mats[mat].m
    row = lambda o: np.stack([c[:, 0] + s[:, 0] * o, np.full(len(c), y), c[:, 1] + s[:, 1] * o], 1)
    g = np.stack([row(-w / 2), row(0), row(w / 2)])
    for e in (g[0], g[2]):  # a bend tighter than half the width folds the strip onto itself: the same black hole
        assert (np.sum(np.diff(e, axis=0)[:, [0, 2]] * np.diff(c, axis=0), axis=1) > 0).all(), f'path folds onto itself: {mat} {pts}'
    uv = np.stack([np.stack([L / k, np.full(len(c), o / k)], 1) for o in (-w / 2, 0, w / 2)])
    S.patch(mat, g, out=(c[:, 0].mean(), -5, c[:, 1].mean()), uv=uv)
    if edge:
        for o in (-1, 1):
            a, b = o * w / 2, o * (w / 2 + .14)
            q = np.stack([row(a), row(a) + [0, .05, 0], row(b) + [0, .05, 0], row(b) - [0, y, 0]])
            mid = row((a + b) / 2)
            S.patch(edge, q, out=(mid[:, 0].mean(), -5, mid[:, 2].mean()), density=.5)
    return c


def lamppost(S, x, z, ry=0, watts=40, color='#ffd39a', s=1.0, solid=True):
    S.prop('lamp_street', x, z, ry, s=s)
    S.point(x, 3.45 * s, z, watts, color, r=.14)
    S.effect('glow', x, 3.42 * s, z, 1.5, c='#ffcf8c')
    if solid:
        S.solid_box(x, z, .36, .36)


def tree(S, kind, x, z, s=1.0, solid=True, y=0.0, trunk=.55):
    S.prop(kind, x, z, (x * 57 + z * 91) % 360, y, s=s, wind=True)
    if solid:
        S.solid_box(x, z, trunk * s, trunk * s)


def grove(S, kinds, spots, lo=.8, hi=1.15, seed=1, solid=False):
    r = np.random.default_rng(seed)
    for i, (x, z) in enumerate(spots):
        y = float(S.hill(x, z)) - .1 if hasattr(S, 'hill') else 0
        tree(S, kinds[int(r.integers(len(kinds)))], x, z, float(r.uniform(lo, hi)), solid, y)


def around(n, bx, bz, d0, d1, seed, gap=4.0, skip=None):
    """n places outside the walkable rectangle, d0..d1 metres away from it."""
    r = np.random.default_rng(seed)
    out = []
    for _ in range(n * 60):
        x, z = r.uniform(-bx - d1, bx + d1), r.uniform(-bz - d1, bz + d1)
        d = max(abs(x) - bx, abs(z) - bz)
        if d < d0 or d > d1 or (skip and skip(x, z)) or any((x - a) ** 2 + (z - b) ** 2 < gap * gap for a, b in out):
            continue
        out.append((x, z))
        if len(out) == n:
            break
    return out


def lightstring(S, a, b, sag=.6, gap=.7, size=.3, watts=0, color='#ffd08a', wire=True):
    """A string of bulbs from a to b (engine points)."""
    L = float(np.linalg.norm(np.subtract(a, b)))
    p = catenary(a, b, sag, max(4, int(L / gap)))
    if wire:
        S.tube('black', p[::2] if len(p) % 2 else p, .012, 3)
    S.bulbs([tuple(q - [0, .05, 0]) for q in p[1:-1]], size, color)
    if watts:
        for t in (.25, .5, .75):
            q = p[int(len(p) * t)]
            S.point(q[0], q[1] - .1, q[2], watts, color, r=.25)


def mast(S, x, z, h, mat='wood', r=.07, solid=True):
    S.cyl(mat, x, 0, z, r, h, 8, r2=r * .8)
    if solid:
        S.solid_box(x, z, .3, .3)


def flowerbed(S, pts_in, pts_out, soil='soil', edge='stone', flowers=('daisies',), n=40, seed=2, s=1.0, y=.09):
    """A bed between two lines of (x, z) points, with a kerb, planted at random."""
    a, b = np.asarray(pts_in, float), np.asarray(pts_out, float)
    lift = lambda q, h: np.stack([q[:, 0], np.full(len(q), h), q[:, 1]], 1)
    mid = (a.mean(0) + b.mean(0)) / 2
    S.patch(soil, np.stack([lift(a, y), lift((a + b) / 2, y + .1), lift(b, y)]), out=(mid[0], -5, mid[1]), smooth=True)
    for q, o in ((a, b), (b, a)):
        d = q - o
        d = d / np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-9) * .12
        S.patch(edge, np.stack([lift(q, y), lift(q, y + .07), lift(q + d, y + .07), lift(q + d, 0)]), out=(mid[0], -5, mid[1]) if len(q) < 3 else (float((q + d / 2)[:, 0].mean()), -5, float((q + d / 2)[:, 1].mean())), density=.5)
    r = np.random.default_rng(seed)
    for i in range(n):
        k, t = r.uniform(0, len(a) - 1.001), r.uniform(.14, .86)
        j = int(k)
        p = (a[j] * (1 - k + j) + a[j + 1] * (k - j)) * (1 - t) + (b[j] * (1 - k + j) + b[j + 1] * (k - j)) * t
        S.prop(flowers[int(r.integers(len(flowers)))], p[0], p[1], float(r.uniform(0, 360)), y + .04 + .08 * (1 - abs(t - .5) * 2), s=s * float(r.uniform(.8, 1.2)), wind=True)


def log(S, mat, a, b, r=.23, cut='straw'):
    """A lying trunk from a to b with sawn ends."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    S.tube(mat, np.stack([a, (a + b) / 2, b]), r, 12)
    d = (b - a) / np.linalg.norm(b - a)
    s = np.cross([0, 1, 0], d)
    t = np.linspace(0, 2 * math.pi, 13)
    for c, o in ((a, a + d), (b, b - d)):
        rim = c + r * (np.outer(np.cos(t), s) + np.outer(np.sin(t), [0, 1, 0]))
        S.patch(cut, np.stack([np.repeat(c[None], 13, 0), rim]), out=o)


def thatchroof(S, x, z, y, r, h, seg=20):
    """A straw roof in two overlapping layers, seen from below too."""
    S.lathe('thatch', x, y, z, [(r, 0), (r * .985, .14), (r * .55, h * .5), (r * .5, h * .56)], seg), S.lathe('thatch', x, y + h * .46, z, [(r * .62, 0), (r * .6, .12), (r * .2, h * .46), (.001, h * .62)], seg)
    S.lathe('thatch', x, y + .02, z, [(r * .98, 0), (.05, h * .85)], seg, inside=True, tint='#b9a988')
