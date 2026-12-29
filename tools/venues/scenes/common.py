"""Pieces several venues share: the usual surfaces, windows, mouldings, framed paintings, lamps that also light the bake, bars, stage rigs, ropes."""
import json, math, os
import numpy as np
from PIL import Image
from kit import MODELS, RNG, Scene, catenary, rot

ART = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..', 'assets', 'venues', 'art')
g2a = lambda v: math.sqrt(v / 16)  # display brightness of a glowing surface -> the alpha that carries it


def metals(S):
    S.mat('black', tint='#1b1b1d', gloss=.5, rough=.45, density=.5)
    S.mat('steel', tint='#b9bcc0', gloss=1, rough=.3, metal=.85, density=.5)
    S.mat('brass', tint='#d8b36a', gloss=1, rough=.22, metal=.9, density=.5)
    S.mat('gold', tint='#e2bd6e', gloss=1, rough=.3, metal=.85, density=.5)
    S.mat('glow', kind='glow')
    S.mat('glass', kind='glass', tint='#dfe9ea')
    S.mat('white', tint='#f1eee8', density=.7)
    S.mat('paint', tint='#ffffff', density=.7)
    S.mat('gloss', tint='#ffffff', gloss=.8, rough=.15, density=.7)


def glow(S, x, y, z, w, h, d, color, v, **k):
    """A shining box (tubes, light strips, lamp panels); v = brightness on screen. shine: how wide its halo is (venues with fine light)."""
    ry = k.get('ry', 0)
    shine = k.pop('shine', None)
    if S.fine and shine != 0 and v >= 2 and max(w, h, d) > .12:
        i = int(np.argmax((w, h, d)))
        a = np.zeros(3)
        a[i] = (w, h, d)[i] / 2
        a = rot(ry) @ a
        c = np.array([x, y + h / 2, z])
        S.aura(c - a, c + a, shine or min(.34, .1 + .035 * v), color, min(1, .16 + .05 * v))
    S.box('glow', x, y, z, w, h, d, tint=color, alpha=g2a(v), bottom=True, lm=False, **k)


def window(S, x0, z0, x1, z1, y0, y1, into, frame='black', nx=3, ny=2, t=.05, depth=.12, sill=None, glass=True, portal=True, tint=None):
    """Frame, bars and pane in a wall opening from (x0,z0) to (x1,z1); `into`: unit vector into the room."""
    L = math.hypot(x1 - x0, z1 - z0)
    ux, uz = (x1 - x0) / L, (z1 - z0) / L
    ry = math.degrees(math.atan2(-uz, ux))
    cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
    k = dict(tint=tint) if tint else {}
    for i in range(nx + 1):
        s = L * i / nx
        w = t * (1.5 if i in (0, nx) else 1)
        S.box(frame, x0 + ux * min(max(s, w / 2), L - w / 2), y0, z0 + uz * min(max(s, w / 2), L - w / 2), w, y1 - y0, depth, ry, top=False, **k)
    for j in range(ny + 1):
        y = y0 + (y1 - y0) * j / ny
        h = t * (1.5 if j in (0, ny) else 1)
        S.box(frame, cx, min(max(y - h / 2, y0), y1 - h), cz, L, h, depth * .9, ry, bottom=True, sides='ns', **k)
    if glass:
        S.quad('glass', (x0, y0, z0), (x1, y0, z1), (x1, y1, z1), (x0, y1, z0), alpha=.05, out=(cx - into[0], (y0 + y1) / 2, cz - into[1]))
    if sill:
        S.box(sill, cx + into[0] * .12, y0 - .05, cz + into[1] * .12, L + .16, .05, .34, ry, bottom=True)
    if portal:
        S.portal(cx - into[0] * .12, (y0 + y1) / 2, cz - into[1] * .12, L, y1 - y0, (into[0], 0, into[1])) if abs(into[1]) > .5 else S.portal(cx - into[0] * .12, (y0 + y1) / 2, cz, y1 - y0, L, (into[0], 0, into[1]))


def reveal(S, mat, x0, z0, x1, z1, y0, y1, out, depth=.25, **k):
    """The thickness of the wall around an opening. `out`: unit vector out of the room."""
    a, b = np.array([x0, 0, z0]), np.array([x1, 0, z1])
    o = np.array([out[0], 0, out[1]]) * depth
    c = (a + b) / 2 + o / 2 + [0, (y0 + y1) / 2, 0]
    up = lambda p, y: p + [0, y, 0]
    for q in ((up(a, y0), up(a, y1)), (up(b, y0), up(b, y1)), (up(a, y0), up(b, y0)), (up(a, y1), up(b, y1))):
        S.quad(mat, q[0], q[1], q[1] + o, q[0] + o, out=c, inwards=True, **k)


def trim(S, mat, path, y, h, d, closed=False, bevel=0, holes=None, **k):
    """Skirting, crown or rail along the walls: path = corners (x, z) walked with the room on the left-hand side of the walk or right, given by d's sign."""
    pts = path + ([path[0]] if closed else [])
    for (ax, az), (bx, bz) in zip(pts, pts[1:]):
        L = math.hypot(bx - ax, bz - az)
        ux, uz = (bx - ax) / L, (bz - az) / L
        nx, nz = -uz * d, ux * d
        S.quad(mat, (ax + nx, y, az + nz), (bx + nx, y, bz + nz), (bx + nx, y + h, bz + nz), (ax + nx, y + h, az + nz), out=((ax + bx) / 2, y + h / 2, (az + bz) / 2), **k)
        top = y + h if y < 1.6 else y
        S.quad(mat, (ax, top, az), (bx, top, bz), (bx + nx, top, bz + nz), (ax + nx, top, az + nz), out=((ax + bx) / 2, top - (1 if y < 1.6 else -1), (az + bz) / 2), **k)


def crown(S, mat, path, y, r=.16, closed=True, side=1, **k):
    """A coved ceiling moulding; `y` is the ceiling."""
    prof = [(0, -r), (.03, -r), (.045, -r * .72), (r * .45, -r * .42), (r * .78, -r * .2), (r * .95, -.03), (r, 0)]
    pts = path + ([path[0]] if closed else [])
    for (ax, az), (bx, bz) in zip(pts, pts[1:]):
        L = math.hypot(bx - ax, bz - az)
        ux, uz = (bx - ax) / L, (bz - az) / L
        nx, nz = -uz * side, ux * side
        g = [[(ax + nx * s, y + h, az + nz * s), (bx + nx * s, y + h, bz + nz * s)] for s, h in prof]
        S.patch(mat, g, out=((ax + bx) / 2, y, (az + bz) / 2), **k)


def panels(S, mat, x0, z0, x1, z1, y0, y1, into, n, m=.12, d=.025, w=.05, **k):
    """Raised mouldings (rectangular frames) on a wall, n in a row."""
    L = math.hypot(x1 - x0, z1 - z0)
    ux, uz = (x1 - x0) / L, (z1 - z0) / L
    ry = math.degrees(math.atan2(-uz, ux))
    p = L / n
    for i in range(n):
        a, b = p * i + m, p * (i + 1) - m
        c = (a + b) / 2
        o = lambda s, q=d / 2: (x0 + ux * s + into[0] * q, z0 + uz * s + into[1] * q)
        for s, y, ww, hh in ((c, y0, b - a, w), (c, y1 - w, b - a, w), (a + w / 2, y0 + w, w, y1 - y0 - 2 * w), (b - w / 2, y0 + w, w, y1 - y0 - 2 * w)):
            X, Z = o(s)
            S.box(mat, X, y, Z, ww, hh, d, ry, bottom=True, **k)


def painting(S, name, x, y, z, h, ry, frame='brass', border=.045, mat_=None, w=None, tint=None, depth=.05):
    """A framed picture hanging with its back at (x, y, z), looking along ry; y = its middle."""
    iw, ih = Image.open(f'{ART}/{name}.jpg').size
    W = w or h * iw / ih
    f = rot(ry) @ np.array([0, 0, 1.0])
    pad = mat_ or 0
    k = dict(tint=tint) if tint else {}
    oW, oH = W + 2 * (pad + border), h + 2 * (pad + border)
    c = lambda q: (x + f[0] * q, z + f[2] * q)
    r = rot(ry) @ np.array([1.0, 0, 0])
    X, Z = c(depth / 2)
    for sx, yy, ww, hh in ((0, y - oH / 2, oW, border), (0, y + oH / 2 - border, oW, border), (-(oW - border) / 2, y - oH / 2 + border, border, oH - 2 * border), ((oW - border) / 2, y - oH / 2 + border, border, oH - 2 * border)):
        S.box(frame, X + r[0] * sx, yy, Z + r[2] * sx, ww, hh, depth, ry, bottom=True, **k)
    X, Z = c(depth * .5)
    if pad:
        S.quad('white', *[(X + r[0] * a, y + b, Z + r[2] * a) for a, b in ((-W / 2 - pad, -h / 2 - pad), (W / 2 + pad, -h / 2 - pad), (W / 2 + pad, h / 2 + pad), (-W / 2 - pad, h / 2 + pad))], out=(x - f[0], y, z - f[2]))
        X, Z = c(depth * .5 + .012)
    S.picture('art-' + name, name, X, y, Z, W, h, ry, gloss=.25)


def pendant(S, model, x, z, y, drop, watts, color='#ffd9a8', ceiling=None, s=1.0, spot=True, bulb=None, r=.07, cable='black', **k):
    """A hanging lamp with its light. y = height of the lamp's lower rim; the cable runs up to the ceiling. drop = the model's own height."""
    S.prop(model, x, z, y=y + drop * s, s=s, **k)  # hanging models have their origin at the top
    if ceiling and ceiling - (y + drop * s) > .02:
        S.box(cable, x, y + drop * s, z, .012, ceiling - y - drop * s, .012, top=False)
    b = y + (bulb if bulb is not None else -.06)
    if spot:
        S.spot(x, b, z, x, 0, z, watts, color, angle=135, blend=.8, r=r)
        S.point(x, b, z, watts * .12, color, r=r)
    else:
        S.point(x, b, z, watts, color, r=r)


def strip(S, x0, z0, x1, z1, y, watts, color='#ffcf8f', to=(0, -1, 0), w=.05, v=3.0, vis=True):
    """A hidden light strip: a soft line of light along the edge from (x0,z0) to (x1,z1)."""
    L = math.hypot(x1 - x0, z1 - z0)
    cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
    ax = abs(x1 - x0) > abs(z1 - z0)
    if to[1]:
        S.area(cx, y, cz, L if ax else w, w if ax else L, watts, color, to=to)
    else:
        S.area(cx, y, cz, L if ax else w, w if ax else L, watts, color, to=to)
    if vis:
        glow(S, cx, y + (.004 if to[1] < 0 else -.024), cz, L if ax else .02, .02, .02 if ax else L, color, v)


def neon(S, pts, r, color, v, shine=.3, level=None, closed=False):
    """A bent tube of light with its shine."""
    S.tube('glow', pts, r, 6, closed=closed, tint=color, alpha=g2a(v), lm=False)
    if S.fine:
        k = min(1, .16 + .05 * v) if level is None else level
        p = [np.asarray(q, float) for q in pts]
        step = max(1, len(p) // 10)
        q = p[::step] + ([p[0]] if closed else [p[-1]] if (len(p) - 1) % step else [])
        for a, b in zip(q, q[1:]):
            S.aura(a, b, shine, color, k)


def neoncat(S, P, line_='#ffb45e', eyes='#c8f05a', nose='#ff8f7a', r=1.0):
    """The outline of a cat's head bent from one tube, with eyes, nose and whiskers. P lays a point of the drawing (right, up) into the room, r makes the tubes thicker."""
    face = [(-.42, .30), (-.40, .56), (-.36, .60), (-.18, .42), (0, .45), (.18, .42), (.36, .60), (.40, .56), (.42, .30), (.47, .08), (.42, -.16), (.26, -.33), (0, -.39), (-.26, -.33), (-.42, -.16), (-.47, .08)]
    q = np.array(face + face[:3])
    line = []
    for i in range(len(face)):  # a smooth line through the points, sharp at the ears
        a, b, c, d = (np.array(face[(i + k - 1) % len(face)]) for k in range(4))
        for t in np.linspace(0, 1, 5)[:-1]:
            line.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    neon(S, [P(*p) for p in line], .011 * r, line_, 5, .22, closed=True)
    for e in (-1, 1):
        neon(S, [P(e * .19 + .07 * math.cos(t), .1 + .06 * math.sin(t)) for t in np.linspace(math.pi, 0, 7)], .009 * r, eyes, 5, .1)
        for b in (-.06, -.13):
            neon(S, [P(e * .27, b), P(e * .62, b * 1.5 + .05)], .006 * r, line_, 4, .08)
    neon(S, [P(-.12, -.13), P(-.06, -.18), P(0, -.12), P(.06, -.18), P(.12, -.13)], .008 * r, nose, 5, .1)


def rope(S, pts, h=.95, metal='brass', cloth='#7d1226', r=.02, sag=.22, solid=False):
    """Stanchions with a velvet rope between them."""
    for x, z in pts:
        S.cyl(metal, x, 0, z, .15, .02, 14)
        S.cyl(metal, x, .02, z, .024, h, 8, top=False)
        S.lathe(metal, x, h, z, [(.024, 0), (.045, .02), (.05, .05), (.03, .085), (.001, .095)], 10)
    if 'rope' not in S.mats:
        S.mat('rope', tint='#ffffff', density=.5)
    for (ax, az), (bx, bz) in zip(pts, pts[1:]):
        S.tube('rope', catenary((ax, h - .05, az), (bx, h - .05, bz), sag, 10), r, 6, tint=cloth)
    if solid:
        for (ax, az), (bx, bz) in zip(pts, pts[1:]):
            S.solid(min(ax, bx) - .1, max(ax, bx) + .1, min(az, bz) - .1, max(az, bz) + .1)


def truss(S, a, b, w=.32, t=.022, mat='steel', step=.5, tint='#8d9095'):
    """A square stage truss from a to b (engine points)."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    d = b - a
    L = np.linalg.norm(d)
    d = d / L
    up = np.array([0, 1, 0.0]) if abs(d[1]) < .9 else np.array([1, 0, 0.0])
    s = np.cross(up, d)
    s /= np.linalg.norm(s)
    u = np.cross(d, s)
    C = [(s * i + u * j) * w / 2 for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    k = dict(tint=tint, density=.25)
    bar = lambda p, q, r: S.tube(mat, [p, q], r, 4, **k)
    for c in C:
        bar(a + c, b + c, t)
    n = max(1, round(L / step))
    for i in range(n):
        p, q = a + d * (L * i / n), a + d * (L * (i + 1) / n)
        for f in range(4):
            c0, c1 = C[f], C[(f + 1) % 4]
            (bar(p + c0, q + c1, t * .55) if (i + f) % 2 else bar(p + c1, q + c0, t * .55))


def rail(S, pts, y=0.0, h=1.0, posts='steel', top='steel', glass=True, r=.025, gap=1.4, tint=None):
    """A balustrade: posts, a handrail and glass sheets."""
    k = dict(tint=tint) if tint else {}
    for (ax, az), (bx, bz) in zip(pts, pts[1:]):
        L = math.hypot(bx - ax, bz - az)
        n = max(1, round(L / gap))
        for i in range(n + 1):
            s = i / n
            S.box(posts, ax + (bx - ax) * s, y, az + (bz - az) * s, .035, h, .035, top=False, **k)
        S.tube(top, [(ax, y + h, az), (bx, y + h, bz)], r, 6, **k)
        if glass:
            S.quad('glass', (ax, y + .08, az), (bx, y + .08, bz), (bx, y + h - .06, bz), (ax, y + h - .06, az), alpha=.1)


def beams(S, mat, xs, z0, z1, y, w=.18, h=.22, along='z', **k):
    for x in xs:
        if along == 'z':
            S.box(mat, x, y - h, (z0 + z1) / 2, w, h, z1 - z0, top=False, bottom=True, turn=True, **k)
        else:
            S.box(mat, (z0 + z1) / 2, y - h, x, z1 - z0, h, w, top=False, bottom=True, **k)


def scatter(n, box, seed, avoid=(), gap=.6):
    """n random places in a rectangle, away from each other and from the listed rectangles."""
    r = np.random.default_rng(seed)
    out = []
    for _ in range(n * 40):
        if len(out) >= n:
            break
        x, z = r.uniform(box[0], box[1]), r.uniform(box[2], box[3])
        if any(a <= x <= b and c <= z <= d for a, b, c, d in avoid) or any((x - u) ** 2 + (z - v) ** 2 < gap * gap for u, v, *_ in out):
            continue
        out.append((x, z, r.uniform(0, 360), r.uniform(.85, 1.15)))
    return out


def booth(S, x, z, w, ry, cloth, color, seat=.45, d=.55, back=.95, parts=None, wood='walnut', solid=True, base='black'):
    """An upholstered bench with its back at (x, z), looking along ry: plinth, seat cushions, a buttoned back made of upright rolls."""
    R = rot(ry)
    at = lambda a, b: (x + (R @ np.array([a, 0, b]))[0], z + (R @ np.array([a, 0, b]))[2])
    X, Z = at(0, d / 2 - .02)
    S.box(base, X, 0, Z, w, .1, d - .08, ry, top=False)
    S.box(wood, X, .1, Z, w, seat - .24, d - .02, ry, top=False)
    n = parts or max(1, round(w / .75))
    for i in range(n):
        a = -w / 2 + w * (i + .5) / n
        X, Z = at(a, d / 2 + .02)
        S.box(cloth, X, seat - .15, Z, w / n - .008, .15, d, ry, bevel=.035, tint=color)
    m = max(3, round(w / .16))
    a = np.linspace(-w / 2, w / 2, m * 4 + 1)
    out = .1 + .035 * np.abs(np.sin(np.arange(m * 4 + 1) * math.pi / 4)) ** .6
    g = []
    for y, k in ((seat - .02, 1.15), (seat + (back - seat) * .5, 1.05), (back - .03, .9), (back, .55), (back, 0)):
        g.append([(at(p, q * k)[0], y, at(p, q * k)[1]) for p, q in zip(a, out)])
    X, Z = at(0, -1)
    S.patch(cloth, g, out=(X, seat, Z), smooth=True, tint=color)
    for e in (-w / 2, w / 2):
        S.quad(cloth, *[(at(e, b)[0], y, at(e, b)[1]) for b, y in ((0, seat - .02), (.12, seat - .02), (.09, back), (0, back))], out=(at(0, .05)[0], seat, at(0, .05)[1]), tint=color)
    S.box(wood, *[v for v in (at(0, .02)[0], back - .005, at(0, .02)[1])], w + .02, .03, .1, ry, bottom=True)
    if solid:
        X, Z = at(0, d / 2)
        S.solid_box(X, Z, w, d, ry)


def vitrine(S, x, z, y, w, ry, body='oak', trim_='brass', h=.62, d=.52, seed=1):
    """A glass pastry case standing on a counter, filled with cakes and croissants, lit from inside."""
    R = rot(ry)
    at = lambda a, b: (x + (R @ np.array([a, 0, b]))[0], z + (R @ np.array([a, 0, b]))[2])
    r = np.random.default_rng(seed)
    S.box(body, x, y, z, w, .05, d, ry)
    S.box(trim_, x, y + h, z, w, .02, d, ry, bottom=True)
    for a in (-w / 2 + .01, w / 2 - .01):
        for b in (-d / 2 + .01, d / 2 - .01):
            S.box(trim_, *[v for v in (at(a, b)[0], y + .05, at(a, b)[1])], .018, h - .05, .018, ry, top=False)
    S.box('white', x, y + .33, z, w - .04, .012, d - .06, ry, bottom=True)
    glow(S, at(0, d / 2 - .05)[0], y + h - .02, at(0, d / 2 - .05)[1], w - .1, .012, .02, '#ffe2b8', 4, ry=ry)
    S.area(at(0, .1)[0], y + h - .03, at(0, .1)[1], w - .1 if abs(R[0, 0]) > .5 else .1, .1 if abs(R[0, 0]) > .5 else w - .1, 5, '#ffe6c4')
    for a, b, c, e in ((-w / 2, d / 2, w / 2, d / 2), (-w / 2, -d / 2, -w / 2, d / 2), (w / 2, -d / 2, w / 2, d / 2)):
        p, q = at(a, b), at(c, e)
        S.quad('glass', (p[0], y + .05, p[1]), (q[0], y + .05, q[1]), (q[0], y + h, q[1]), (p[0], y + h, p[1]), alpha=.06)
    for lvl, yy in ((0, y + .052), (1, y + .344)):
        a = -w / 2 + .18
        k = lvl
        while a < w / 2 - .12:
            m = ['chococake', 'croissant', 'carrotcake', 'croissant'][k % 4]
            if m == 'croissant':
                for b in (-.12, 0, .12):
                    S.prop(m, *at(a, b), ry + 90 + r.uniform(-12, 12), yy)
                    S.prop(m, *at(a + .1, b), ry + 90 + r.uniform(-12, 12), yy)
                a += .32
            else:
                S.prop(m, *at(a, 0), r.uniform(0, 360), yy)
                a += .32
            k += 1


def planter(S, x, z, w, d, h, ry, mat, plants, tint=None, solid=True, seed=5, gap=.38, s=1.0, soil='soil'):
    """A long box with plants, for dividing a room."""
    if soil not in S.mats:
        S.mat(soil, tint='#3a2a1e', density=.5)
    k = dict(tint=tint) if tint else {}
    S.box(mat, x, 0, z, w, h, d, ry, top=False, **k)
    S.box(soil, x, h - .06, z, w - .04, .02, d - .04, ry)
    R = rot(ry)
    r = np.random.default_rng(seed)
    n = max(1, round(w / gap))
    for i in range(n):
        a = -w / 2 + w * (i + .5) / n
        p = R @ np.array([a, 0, r.uniform(-.04, .04)])
        S.prop(plants[i % len(plants)], x + p[0], z + p[2], r.uniform(0, 360), h - .05, s=s * r.uniform(.85, 1.12))
    if solid:
        S.solid_box(x, z, w, d, ry)


def rug(S, x, z, w, d, color, edge='#e4d6bd', ry=0, inner=None, y=.006):
    """A woven rug with a border."""
    if 'weave' not in S.mats:
        S.mat('weave', 'fabric', .35, tint='#ffffff')
    S.box('weave', x, 0, z, w, y + .004, d, ry, tint=edge, top=False)
    R, Y = rot(ry), y + .004
    f = lambda px, pz: np.array([x, Y, z]) + R @ np.array([px, 0, pz])
    rings = [(0, .08, edge), (.08, .21, color), (.21, .235, edge)]
    for i0, i1, c in rings:  # one flat layer: borders and field lie side by side, not on top of each other
        a, b, e, g = w / 2 - i0, d / 2 - i0, w / 2 - i1, d / 2 - i1
        for q in (((-a, -b), (a, -b), (e, -g), (-e, -g)), ((a, -b), (a, b), (e, g), (e, -g)), ((a, b), (-a, b), (-e, g), (e, g)), ((-a, b), (-a, -b), (-e, -g), (-e, g))):
            S.quad('weave', *[f(*t) for t in q], out=(x, Y - 1, z), tint=c)
    e, g = w / 2 - .235, d / 2 - .235
    S.quad('weave', f(-e, -g), f(e, -g), f(e, g), f(-e, g), out=(x, Y - 1, z), tint=inner or color)


CHANDELIERS = {'chandelier1': (1.7, .62, .62, 8), 'chandelier2': (1.5, .6, .45, 8), 'chandelier3': (1.7, .62, .5, 10), 'chandeliergold': (1.7, .62, .4, 8), 'chandelierwheel': (1.5, .72, .58, 8), 'lanternchand': (1.3, .6, .35, 4), 'pendantring': (1.1, .9, .6, 0)}


def chandelier(S, model, x, z, top, watts, color='#ffdcb4', s=1.0, ceiling=None, soft=.3, shine=True):
    """A chandelier hanging from `top`, its light and the soft shine of its bulbs."""
    h, at, r, n = CHANDELIERS[model]
    S.prop(model, x, z, 0, top, s=s)
    if ceiling and ceiling > top + .02:
        S.box('brass', x, top, z, .02, ceiling - top, .02, top=False)
    y = top - h * s * at
    S.point(x, y - .1, z, watts, color, r=soft)
    if S.fine:
        S.aura((x, y, z), (x, y + .02, z), 1.1 * s, '#ffc98a', .3)
    if shine:
        for i in range(n):
            a = i / n * 2 * math.pi
            S.effect('glow', x + math.sin(a) * r * s, y + .06, z + math.cos(a) * r * s, .5 * s, c='#ffca86')


def downlight(S, x, z, y, watts, color='#ffe2c0', angle=95, r=.09, v=5):
    """A round lamp let into the ceiling."""
    S.spot(x, y - .03, z, x, 0, z, watts, color, angle, .8, .07)
    S.disc('glow', x, y - .006, z, r, 16, up=False, tint='#ffe8cc', alpha=g2a(v), lm=False)
    S.disc('white', x, y - .004, z, r + .03, 16, up=False, inner=r)


def led(S, x, y, z, w, h, ry, v, watts, c='#ffffff', c2=None, t=0, light=None, level=1.2, down=.2):
    """A moving screen with its middle at (x, y, z). The bake and the room's mirror picture get a plain shining sheet in its place."""
    f = rot(ry) @ np.array([0, 0, 1.0])
    r = rot(ry) @ np.array([1.0, 0, 0])
    S.effect('screen', x, y, z, w, h, ry=ry, v=v, c=c, c2=c2, t=t)
    b = [(x - f[0] * .015 + r[0] * a, y + q, z - f[2] * .015 + r[2] * a) for a, q in ((-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2))]
    S.quad('glow', *b, tint=light or c, alpha=g2a(level), out=(x - f[0], y, z - f[2]), lm=False)
    side = abs(f[0]) > .7
    S.area(x + f[0] * .2, y, z + f[2] * .2, *((h, w) if side else (w, h)), watts, light or c, to=(f[0], -down, f[2]))


def wainscot(S, wood, x0, z0, x1, z1, h, into, n=None, rail=None, foot=.15, d=.03, stile=.09, y0=0.0, off=.012, cap=True, **k):
    """Panelled wood on a wall from (x0,z0) to (x1,z1): sunk fields between raised stiles, a skirting and a rounded cap. rail: another wood for skirting and cap."""
    L = math.hypot(x1 - x0, z1 - z0)
    ux, uz = (x1 - x0) / L, (z1 - z0) / L
    ry = math.degrees(math.atan2(-uz, ux))
    n = n or max(1, round(L / .62))
    rail = rail or wood
    at = lambda s, q: (x0 + ux * s + into[0] * q, z0 + uz * s + into[1] * q)
    a, b = at(0, off), at(L, off)
    S.quad(wood, (a[0], y0, a[1]), (b[0], y0, b[1]), (b[0], y0 + h, b[1]), (a[0], y0 + h, a[1]), out=((a[0] + b[0]) / 2 - into[0], y0 + h / 2, (a[1] + b[1]) / 2 - into[1]), turn=True, **k)
    X, Z = at(L / 2, (off + d) / 2 + .006)
    t = d - off
    S.box(rail, X, y0, Z, L, foot, t + .024, ry, bevel=.008, **k)
    S.box(wood, X, y0 + h - .1, Z, L, .1, t + .012, ry, top=False, bottom=True, **k)
    if cap:
        X2, Z2 = at(L / 2, (off + d) / 2 + .016)
        S.box(rail, X2, y0 + h, Z2, L, .036, t + .044, ry, bevel=.012, bottom=True, **k)
    p = (L - stile) / n
    for i in range(n + 1):
        X, Z = at(stile / 2 + p * i, (off + d) / 2 + .006)
        S.box(wood, X, y0 + foot, Z, stile, h - .1 - foot, t + .012, ry, top=False, turn=True, **k)
    # a small slanted moulding round every sunk field
    m = .022
    for i in range(n):
        s0, s1 = stile + p * i, p * (i + 1)
        a0, a1 = y0 + foot, y0 + h - .1
        q0, q1 = d + .006, off + .004
        o = [at(s0, q0) + (a0,), at(s1, q0) + (a0,), at(s1, q0) + (a1,), at(s0, q0) + (a1,)]
        j = [at(s0 + m, q1) + (a0 + m,), at(s1 - m, q1) + (a0 + m,), at(s1 - m, q1) + (a1 - m,), at(s0 + m, q1) + (a1 - m,)]
        c = at((s0 + s1) / 2, -1)
        for e in range(4):
            u, v, w, z = o[e], o[(e + 1) % 4], j[(e + 1) % 4], j[e]
            S.quad(rail, *[(r[0], r[2], r[1]) for r in (u, v, w, z)], out=(c[0], (a0 + a1) / 2, c[1]), density=.6, **k)
