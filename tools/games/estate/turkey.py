"""The relief map in the middle of the board: Turkey's outline (Natural Earth 1:50m, public domain, npm `world-atlas`), its mountains as we know them,
and the seven regions as colours (nearest of the provinces below)."""
import json
import math

import numpy as np

from kit import lin

LON0, LAT0, K = 35.3, 39.05, 0.352  # one degree of latitude on the board
KX = K * math.cos(math.radians(39))


def place(lon, lat):
    return (lon - LON0) * KX, (lat - LAT0) * K


# lon, lat, in the order of the fields' regions
PROVINCES = {
    'southeast': [(40.74, 37.31), (38.79, 37.16), (37.38, 37.06), (40.23, 37.92), (38.28, 37.76), (41.13, 37.88), (41.94, 37.93), (42.46, 37.52), (37.11, 36.72)],
    'east': [(43.1, 40.6), (43.38, 38.5), (41.27, 39.9), (39.5, 39.75), (38.32, 38.35), (39.22, 38.67), (40.5, 38.88), (41.5, 38.75), (42.1, 38.4), (43.05, 39.72), (44.05, 39.92), (42.7, 41.11), (43.74, 37.57), (39.55, 39.1), (44.3, 37.5), (38.6, 39.2)],
    'blacksea': [(40.52, 41.02), (39.72, 41.0), (36.33, 41.29), (38.39, 40.91), (37.88, 40.98), (35.15, 42.03), (33.78, 41.38), (31.79, 41.45), (32.34, 41.63), (41.82, 41.18), (35.83, 40.65), (36.55, 40.31), (34.95, 40.55), (31.61, 40.74), (32.62, 41.2), (39.48, 40.46), (40.22, 40.26), (31.16, 40.84)],
    'central': [(32.49, 37.87), (35.49, 38.73), (32.86, 39.93), (30.52, 39.78), (34.71, 38.62), (34.03, 38.37), (34.16, 39.15), (33.61, 40.6), (34.81, 39.82), (37.02, 39.75), (33.22, 37.18), (34.68, 37.97), (33.51, 39.84), (31.42, 38.35), (32.0, 39.3), (36.8, 39.0)],
    'south': [(34.63, 36.8), (35.32, 37.0), (30.71, 36.88), (36.16, 36.2), (36.25, 37.07), (36.93, 37.58), (30.55, 37.76), (30.29, 37.72), (32.0, 36.6), (33.5, 36.3), (31.3, 37.2), (29.9, 36.4)],
    'aegean': [(29.09, 37.77), (28.36, 37.2), (27.14, 38.42), (27.84, 37.85), (27.43, 38.61), (29.4, 38.67), (30.54, 38.76), (29.98, 39.42), (28.6, 38.6), (27.1, 39.1)],
    'marmara': [(29.06, 40.18), (29.0, 41.02), (26.56, 41.67), (27.22, 41.73), (27.51, 40.98), (26.41, 40.15), (27.89, 39.65), (30.4, 40.77), (29.92, 40.77), (29.98, 40.14), (28.5, 40.2), (29.27, 40.65)],
}
# Quiet tones of the regions' colours on the board.
TONES = {'southeast': '#D98E54', 'east': '#A78BD8', 'blacksea': '#58B383', 'central': '#E9C46A', 'south': '#F08A5D', 'aegean': '#5DB7DE', 'marmara': '#EE7A8B'}
# Mountains: lon, lat, width in degrees, height.
PEAKS = [(44.3, 39.7, 0.35, 1.5), (35.45, 38.53, 0.3, 1.1), (43.4, 37.4, 0.7, 0.95), (41.0, 40.75, 0.4, 0.95), (40.3, 40.7, 0.4, 0.8), (39.4, 40.55, 0.4, 0.75), (42.8, 38.95, 0.35, 0.7), (42.2, 39.3, 0.5, 0.7), (39.6, 39.4, 0.6, 0.75),
         (35.1, 37.75, 0.4, 0.85), (34.3, 37.35, 0.4, 0.7), (32.6, 36.75, 0.4, 0.6), (31.3, 37.35, 0.45, 0.65), (30.2, 36.7, 0.4, 0.75), (29.2, 36.75, 0.3, 0.5), (29.2, 40.05, 0.25, 0.7), (33.8, 41.1, 0.6, 0.55), (32.0, 40.8, 0.5, 0.45), (36.5, 38.2, 0.5, 0.6),
         (37.6, 38.1, 0.5, 0.6), (40.9, 38.5, 0.7, 0.5), (41.8, 40.2, 0.6, 0.6), (38.0, 40.3, 0.6, 0.5), (28.3, 38.2, 0.35, 0.35), (28.9, 39.3, 0.5, 0.35), (36.9, 39.6, 0.7, 0.35), (31.2, 38.9, 0.6, 0.25)]
LAKES = [(42.95, 38.62, 0.42, 0.26), (33.38, 38.75, 0.17, 0.33), (31.52, 37.78, 0.12, 0.24)]


def outline(path):
    d = json.load(open(path))
    s, t = d['transform']['scale'], d['transform']['translate']

    def arc(i):
        x = y = 0
        out = []
        for dx, dy in d['arcs'][i if i >= 0 else ~i]:
            x += dx
            y += dy
            out.append((x * s[0] + t[0], y * s[1] + t[1]))
        return out if i >= 0 else out[::-1]
    g = next(g for g in d['objects']['countries']['geometries'] if g.get('id') == '792')
    rings = []
    for poly in g['arcs']:
        r = []
        for i in poly[0]:
            r += arc(i)[1 if r else 0:]
        rings.append(r[:-1])
    return [r for r in rings if len(r) > 12]


def noise(x, y):
    v = 0
    for k, (f, a) in enumerate([(3.1, 0.5), (6.7, 0.28), (13.9, 0.16)]):
        v += a * math.sin(f * x + 1.7 * k + math.sin(f * 0.8 * y + k)) * math.sin(f * y * 1.13 + 2.3 * k + math.sin(f * 0.7 * x))
    return v


def height(lon, lat):
    h = 0.12 + sum(p[3] * math.exp(-(((lon - p[0]) * 0.78) ** 2 + (lat - p[1]) ** 2) / (2 * p[2] ** 2)) for p in PEAKS)
    return h * (1 + 0.45 * noise(lon, lat)) + 0.06 * noise(lon * 1.7, lat * 1.7)


def region(lon, lat):
    return min(((lon - a) ** 2 * 0.61 + (lat - b) ** 2, r) for r, ps in PROVINCES.items() for a, b in ps)[1]


def inside(p, ring):
    x, y = p
    hit = False
    for (x1, y1), (x2, y2) in zip(ring, ring[1:] + ring[:1]):
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
            hit = not hit
    return hit


def build(path, step=0.165):
    from mathutils import Vector
    from mathutils.geometry import delaunay_2d_cdt
    co, no, col = [], [], []
    foot, up = -0.02, 0.05
    names = list(PROVINCES)
    for ring in outline(path):
        # The coast in even steps.
        pts = []
        for a, b in zip(ring, ring[1:] + ring[:1]):
            n = max(1, round(math.dist(a, b) / step))
            pts += [(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n) for i in range(n)]
        verts = [Vector(p) for p in pts]
        xs, ys = [p[0] for p in ring], [p[1] for p in ring]
        row = 0
        y = min(ys)
        while y < max(ys):
            x = min(xs) + (row % 2) * step * 0.6
            while x < max(xs):
                q = (x + 0.02 * math.sin(x * 91 + y * 37), y + 0.02 * math.sin(x * 53 - y * 71))
                if inside(q, ring) and min(math.dist(q, p) for p in pts) > step * 0.5:
                    verts.append(Vector(q))
                x += step * 1.2
            y += step * 0.95
            row += 1
        out = delaunay_2d_cdt(verts, [], [list(range(len(pts)))], 1, 1e-6)
        vs, faces = out[0], out[2]
        coast = [min(math.dist(v, p) for p in pts) for v in vs]
        lake = [any(((v.x - a) / w) ** 2 + ((v.y - b) / h) ** 2 < 1 for a, b, w, h in LAKES) for v in vs]
        z = [up + (0 if lk else 0.27 * max(0, height(v.x, v.y)) * min(1, 0.25 + d / 0.5)) for v, d, lk in zip(vs, coast, lake)]
        p3 = np.array([[*place(v.x, v.y), h] for v, h in zip(vs, z)])
        for f in faces:
            a, b, c = f
            n = np.cross(p3[b] - p3[a], p3[c] - p3[a])
            if n[2] < 0:
                b, c, n = c, b, -n
            if np.linalg.norm(n) < 1e-9:
                continue
            n = n / np.linalg.norm(n)
            mid = [(vs[a][k] + vs[b][k] + vs[c][k]) / 3 for k in (0, 1)]
            top = (z[a] + z[b] + z[c]) / 3 - up
            base = lin(TONES[region(*mid)]) if sum(lake[i] for i in f) < 3 else lin('#3FB6D9')
            snow = max(0, min(1, (top - 0.2) / 0.1))
            tone = [t * (0.86 + 0.22 * min(1, top * 5)) * (1 - snow) + snow * 0.92 for t in base]
            for i in (a, b, c):
                co.append(p3[i]); no.append(n); col.append(tone)
        k = len(pts)
        area = sum(pts[i][0] * pts[(i + 1) % k][1] - pts[(i + 1) % k][0] * pts[i][1] for i in range(k))
        for i in range(k):
            a, b = i, (i + 1) % k
            pa, pb = np.array([*place(*pts[a]), up + 0.27 * 0.25 * max(0, height(*pts[a]))]), np.array([*place(*pts[b]), up + 0.27 * 0.25 * max(0, height(*pts[b]))])
            qa, qb = np.array([pa[0], pa[1], foot]), np.array([pb[0], pb[1], foot])
            n = np.array([(pb - pa)[1], -(pb - pa)[0], 0]) * (1 if area > 0 else -1)
            n = n / (np.linalg.norm(n) + 1e-9)
            quad = [pa, qa, qb, pa, qb, pb] if area > 0 else [pa, qb, qa, pa, pb, qb]
            for q in quad:
                co.append(q); no.append(n); col.append(lin('#F3DDB0'))
    del names
    f = lambda a: np.stack([np.asarray(a)[:, 0], np.asarray(a)[:, 2], -np.asarray(a)[:, 1]], 1)
    return f(co), f(no), np.asarray(col)
