"""The eleven heads of Kafa Topu: one face with many measures (`FACES`), and hair, beards and headgear of their own. See sculpt.py."""
import numpy as np

from sculpt import F, ball, blend, both, box, egg, mesh, noise, path, rod, rot, smax, smin, step, v3

EYE = (0.335, 0.03, 0.18)
EYE_R = 0.128
MOUTH = -0.315

BASE = dict(jaw=1.0, chin=1.0, nose=1.0, wide=1.0, cheek=1.0, brow=1.0, lips=0.74, ears=1.0, long=0.0, stubble=0.0, freckles=0.0, blush=0.6, fade=0.0, lips_red=0.35, lash=0.0, browline=(1.0, 0.0))
"""browline = thickness of the brow, how angry it lies."""
FACES = {
    'short': dict(jaw=1.08, chin=1.15, nose=1.0, brow=1.1, stubble=0.35, fade=1, browline=(1.15, 0.05)),
    'mohawk': dict(jaw=0.94, chin=1.1, nose=1.25, brow=1.15, cheek=0.7, ears=1.15, long=0.02, fade=1, browline=(1.0, 0.07)),
    'curly': dict(jaw=1.0, chin=0.9, nose=1.05, wide=1.45, lips=1.12, cheek=1.1, browline=(1.05, 0.0)),
    'beard': dict(jaw=1.16, chin=1.2, nose=1.2, wide=1.2, brow=1.35, cheek=0.9, browline=(1.45, 0.08)),
    'cap': dict(jaw=0.95, chin=0.85, nose=0.85, cheek=1.35, ears=1.25, brow=0.8, freckles=1, blush=1.0, browline=(0.9, -0.02)),
    'ponytail': dict(jaw=0.84, chin=0.8, nose=0.72, brow=0.45, cheek=1.0, lips=1.05, ears=0.8, blush=0.9, lips_red=1.0, lash=1, browline=(0.62, 0.0)),
    'party': dict(jaw=1.08, chin=0.7, nose=1.2, wide=1.2, cheek=1.6, brow=0.8, blush=1.2, browline=(1.0, -0.04)),
    'bunny': dict(jaw=0.92, chin=0.85, nose=0.8, cheek=1.35, brow=0.7, blush=1.1, browline=(0.85, -0.03)),
    'viking': dict(jaw=1.18, chin=1.1, nose=1.35, wide=1.15, brow=1.4, cheek=1.0, browline=(1.5, 0.09)),
    'robot': dict(jaw=1.05, chin=1.1, nose=0.95, brow=1.0, stubble=0.2, browline=(1.05, 0.05)),
    'crown': dict(jaw=0.98, chin=1.15, nose=1.25, brow=1.0, cheek=0.8, long=0.02, browline=(1.0, 0.04)),
}
HEADS = tuple(FACES)
LO, HI = (-1.05, -0.78, -0.86), (0.86, 1.25, 0.86)


def skull(p, grow=0.0):
    """The round of the head, on which hair and helmets sit."""
    return smin(egg(p, (-0.05, 0.10, 0), (0.505 + grow, 0.47 + grow, 0.465 + grow)), egg(p, (0.07, -0.16, 0), (0.40 + grow, 0.38 + grow, 0.385 + grow)), 0.12)


def features(p, m):
    """Skin without mouth, teeth."""
    q = both(p)
    j, c = m['jaw'], m['chin']
    d = skull(p)
    # jaw corners, chin, cheeks
    d = smin(d, egg(q, (0.10, -0.33, 0.20 * j), (0.22, 0.15, 0.15 * j)), 0.12)
    d = smin(d, egg(p, (0.33, -0.455 - m['long'], 0), (0.12 * c, 0.10 * c, 0.155 * c * j)), 0.09)
    d = smax(d, -(ball(p, (0.515, -0.50 - m['long'], 0), 0.022)), 0.05) if c > 1.12 else d
    d = smin(d, egg(q, (0.31, -0.135, 0.245), (0.10, 0.09 * m['cheek'], 0.10 * m['cheek'])), 0.09)
    # brow ridge, eye sockets
    d = smin(d, path(q, [(0.435, 0.165, 0.02), (0.425, 0.195, 0.16), (0.30, 0.17, 0.33)], [0.045 * m['brow'], 0.055 * m['brow'], 0.035 * m['brow']], 0.02), 0.07)
    d = smax(d, -egg(q, (0.45, 0.025, 0.185), (0.13, 0.115, 0.135)), 0.06)
    # lower lids: a soft roll under the eye
    lid = smax(np.abs(ball(q, EYE, EYE_R + 0.010)) - 0.024, (q[..., 1] - EYE[1]) * 0.94 + (q[..., 2] - EYE[2]) * 0.1 + 0.052, 0.018)
    lid = smax(lid, -(ball(q, EYE, EYE_R - 0.004)), 0.01)
    d = smin(d, lid, 0.03)
    # nose
    n, w = m['nose'], m['wide']
    d = smin(d, rod(p, (0.42, 0.10, 0), (0.545 + 0.05 * n, -0.10, 0), 0.045, 0.062 * n), 0.055)
    d = smin(d, egg(p, (0.555 + 0.055 * n, -0.125, 0), (0.083 * n, 0.075 * n, 0.088 * n * (0.6 + 0.4 * w))), 0.03)
    d = smin(d, egg(q, (0.52 + 0.02 * n, -0.15, 0.075 * n * w), (0.066, 0.052 * n, 0.05 * n)), 0.022)
    d = smax(d, -egg(q, (0.575 + 0.035 * n, -0.198 * (0.55 + 0.45 * n) - 0.002, 0.043 * n * w), (0.035, 0.022, 0.021 * w)), 0.018)
    # fold from the nose to the mouth corner
    d = smax(d, -path(q, [(0.52, -0.17, 0.145 * (0.7 + 0.3 * w)), (0.475, -0.26, 0.215), (0.43, -0.33, 0.235)], [0.006, 0.011, 0.004]), 0.05)
    # ears
    e = m['ears']
    turn = rot('y', 0.45) @ rot('z', 0.12)
    ear = egg(q, (-0.045, 0.0, 0.475), (0.10 * e, 0.145 * e, 0.045), turn)
    ear = smax(ear, -egg(q, (-0.02, 0.012, 0.525), (0.062 * e, 0.10 * e, 0.036), turn), 0.025)
    ear = smin(ear, path(q, [(0.03, 0.06 * e, 0.50), (-0.05, 0.085 * e, 0.515), (-0.075, -0.01, 0.51), (-0.03, -0.07 * e, 0.49)], [0.011, 0.013, 0.012, 0.012]), 0.02)
    ear = smin(ear, ball(q, (0.03, -0.035, 0.475), 0.02), 0.03)
    d = smin(d, ear, 0.03)
    # neck
    d = smin(d, rod(p, (-0.01, -0.38, 0), (0.0, -0.50, 0), 0.19, 0.15), 0.07)
    # temples a little hollow
    return smax(d, -ball(q, (0.27, 0.22, 0.62), 0.20), 0.07)


def mouth_line(z):
    return MOUTH + 0.028 * (z / 0.17) ** 2


def face(p, m):
    """Skin with an open mouth; the phone closes it (view/face.ts)."""
    d = features(p, m)
    q = both(p)
    L = m['lips']
    up = path(q, [(0.500, MOUTH + 0.058, 0.0), (0.487, MOUTH + 0.064, 0.06), (0.43, MOUTH + 0.036, 0.155)], [0.026 * L, 0.028 * L, 0.012], 0.01)
    low = path(q, [(0.488, MOUTH - 0.066, 0.0), (0.468, MOUTH - 0.055, 0.075), (0.425, MOUTH + 0.018, 0.158)], [0.036 * L, 0.031 * L, 0.012], 0.012)
    d = smin(smin(d, up, 0.028), low, 0.028)
    y = p[..., 1] - 0.028 * (p[..., 2] / 0.17) ** 2
    hole = egg(np.stack([p[..., 0], y, p[..., 2]], -1), (0.46, MOUTH - 0.002, 0), (0.17, 0.047, 0.158))
    return smax(d, -hole, 0.014)


def teeth(p):
    y = p[..., 1] - 0.028 * (p[..., 2] / 0.17) ** 2
    q = np.stack([p[..., 0], y, p[..., 2]], -1)
    row = np.maximum(np.abs(egg(q, (0.25, MOUTH + 0.03, 0), (0.195, 0.6, 0.160))) - 0.022, np.abs(q[..., 1] - MOUTH - 0.035) - 0.024)
    gaps = 0.004 * np.abs(np.cos(p[..., 2] / 0.036 * np.pi / 2)) ** 14
    return row + gaps


def tongue(p):
    return egg(p, (0.36, MOUTH - 0.056, 0), (0.12, 0.028, 0.095))


def scalp(p, front=0.36, low=-0.05, side=0.16):
    """> 0 where hair grows: above a line that comes down to the ears and the neck. In units of about a head."""
    x, y, z = p[..., 0], p[..., 1], np.abs(p[..., 2])
    line = np.where(x > 0.12, low + (front - low) * step(0.12, 0.34, x), low - 0.30 * step(0.05, -0.30, x))
    return y - line + side * 0 * z


# ------------------------------------------------------------------ hair
def grooves(p, d, deep=0.012, f=52.0, bend=0.5):
    """Combed strands along x."""
    a = np.arctan2(p[..., 2], p[..., 1] + 0.25) * (f / 4) + bend * 3 * p[..., 0] + 1.2 * noise(p, 6)
    return d + deep * (0.5 + 0.5 * np.sin(a * 3.1)) ** 2


def cap_of(p, grow, line, soft=0.05):
    return smax(skull(p, grow), -line, soft)


def lock(p, pts, radii):
    return path(p, pts, radii, 0.02)


def tufts(p, d, list_, k=0.025):
    for pts, r in list_:
        d = smin(d, lock(p, pts, r), k)
    return d


def hair_short(p):
    d = cap_of(p, 0.035, scalp(p, 0.42, 0.20))
    all_ = []
    rng = np.random.default_rng(4)
    for i, z in enumerate(np.linspace(-0.27, 0.27, 7)):
        s = 1 - 0.55 * (z / 0.34) ** 2
        for back in (0.0, -0.20, -0.38):
            w = rng.uniform(-0.03, 0.03)
            h = (0.21 if back == 0 else 0.13 if back > -0.3 else 0.07) * s
            x0 = (0.36 + back) * (0.75 + 0.25 * s)
            y0 = 0.44 * s ** 0.35 if back == 0 else 0.53 * s ** 0.4
            all_.append(([(x0, y0 - 0.03, z), (x0 + 0.05, y0 + h * 0.75, z * 1.05 + w * 0.5), (x0 - 0.08, y0 + h * 1.25, z * 1.1 + w), (x0 - 0.23, y0 + h * 1.05, z * 1.12 + w * 1.6)], [0.085, 0.082, 0.06, 0.016]))
    return grooves(p, tufts(p, d, all_, 0.022), 0.009, 60)


def hair_mohawk(p):
    q = p.copy()
    d = np.maximum(skull(p, 0.03), np.abs(p[..., 2]) - 0.13)
    d = smax(d, -scalp(p, 0.42, -0.1), 0.03)
    for i, a in enumerate(np.linspace(0.42, 2.75, 9)):
        c, s = np.cos(a), np.sin(a)
        r0, h = 0.45, 0.30 + 0.09 * np.sin(np.pi * i / 8)
        at = lambda r, t=0.0: (r * np.cos(a + t) - 0.05, r * np.sin(a + t) + 0.09, 0)
        d = smin(d, path(q * v3(1, 1, 0.72), [at(r0), at(r0 + h * 0.55, 0.06), at(r0 + h, 0.24)], [0.115, 0.085, 0.012], 0.02), 0.018)
    return grooves(p, d, 0.010, 40, 0.0)


def curls(p, places, r):
    d = None
    for i, (c, k) in enumerate(places):
        q = ball(p, c, r * k)
        d = q if d is None else smin(d, q, 0.022)
    return d


def hair_curly(p):
    places = []
    n = 150
    for i in range(n):
        y = 1 - 2 * i / n
        a = i * 2.39996
        w = np.sqrt(max(0, 1 - y * y))
        c = np.array([np.cos(a) * w * 0.52 - 0.08, y * 0.50 + 0.17, np.sin(a) * w * 0.50])
        if (c[0] > 0.12 and c[1] < 0.42) or c[1] < -0.12 or (c[1] < 0.12 and c[0] > -0.12):
            continue
        places.append((c, 0.85 + 0.3 * ((i * 7) % 5) / 4))
    d = np.minimum(curls(p, places, 0.118), cap_of(p, 0.05, scalp(p, 0.44, 0.10)))
    # small rings in every curl
    return d + 0.010 * noise(p, 46) + 0.008 * noise(p, 24, 3)


def hair_slick(p):
    d = cap_of(p, 0.05, scalp(p, 0.40, 0.02))
    all_ = []
    for z in np.linspace(-0.30, 0.30, 7):
        s = np.sqrt(max(0.05, 1 - (z / 0.44) ** 2))
        all_.append(([(0.37 * s, 0.36 * s + 0.05, z), (0.22 * s, 0.54 * s + 0.05, z * 1.05), (-0.12, 0.60 * s + 0.05, z * 1.1), (-0.42 * s - 0.05, 0.42 * s, z)], [0.055, 0.075, 0.06, 0.03]))
    return grooves(p, tufts(p, d, all_, 0.03), 0.012, 64, 0.2)


def beard(p, long=0.0, full=1.0):
    q = both(p)
    g = 0.055 * full
    d = smin(skull(p, g), smin(egg(q, (0.12, -0.34, 0.21), (0.24 + g, 0.17 + g, 0.18 + g)), egg(p, (0.33, -0.47 - long * 0.3, 0), (0.15 + g, 0.13 + g + long * 0.45, 0.20 + g)), 0.09), 0.08)
    # upper edge: from the ear along the cheek to the corner of the mouth, free around the mouth
    edge = p[..., 1] - (-0.16 - 0.13 * step(0.0, 0.42, p[..., 0]))
    d = smax(d, edge, 0.04)
    d = smax(d, -(p[..., 0] + 0.06), 0.05)
    d = smax(d, -egg(p, (0.50, MOUTH - 0.012, 0), (0.17, 0.090, 0.150)), 0.03)
    for z, dx in ((0.0, 0.04), (0.10, 0.02), (0.20, -0.04), (0.29, -0.12)):
        d = smin(d, path(q, [(0.40 + dx, -0.42, z), (0.40 + dx, -0.56 - long * 0.6, z * 0.9), (0.33 + dx, -0.65 - long, z * 0.6)], [0.07, 0.06, 0.012]), 0.03)
    a = np.arctan2(p[..., 2], p[..., 0] + 0.1) * 26 + 2.2 * noise(p, 7)
    d = d + 0.013 * (0.5 + 0.5 * np.sin(a)) ** 2
    return smin(d, moustache(p), 0.012)


def moustache(p, curl=0.0, k=1.0):
    q = both(p)
    d = path(q, [(0.545, -0.228, 0.012), (0.525, -0.235, 0.07), (0.47, -0.268, 0.155), (0.41, -0.315 + curl, 0.215)], [0.026 * k, 0.034 * k, 0.028 * k, 0.008], 0.012)
    return d + 0.006 * np.sin(q[..., 2] * 150 + q[..., 1] * 90) * 0.7


def hair_young(p, seed=2, low=0.10, fringe=True):
    """Loose short hair with a fringe that looks out under a cap or a hat."""
    d = cap_of(p, 0.04, scalp(p, 0.36, low))
    all_ = []
    rng = np.random.default_rng(seed)
    if fringe:
        for z in np.linspace(-0.30, 0.30, 7):
            s = np.sqrt(max(0.1, 1 - (z / 0.46) ** 2))
            w = rng.uniform(-0.05, 0.05)
            all_.append(([(0.18 * s, 0.52 * s + 0.04, z), (0.40 * s + 0.02, 0.40 * s + 0.03, z + w * 0.4), (0.47 * s + 0.01, 0.24 * s + 0.06, z + w)], [0.07, 0.058, 0.012]))
    for s in (1, -1):
        for x in (-0.02, -0.16, -0.30):
            all_.append(([(x, 0.22, s * 0.46), (x - 0.01, 0.05, s * 0.50), (x - 0.02, low - 0.16 - (0.1 if x < -0.1 else 0), s * 0.47)], [0.05, 0.045, 0.010]))
    return grooves(p, tufts(p, d, all_, 0.022), 0.009, 56, 1.0)


def hair_pony(p):
    d = cap_of(p, 0.045, scalp(p, 0.38, 0.02))
    all_ = []
    for z in np.linspace(-0.33, 0.33, 8):
        s = np.sqrt(max(0.05, 1 - (z / 0.46) ** 2))
        all_.append(([(0.36 * s, 0.33 * s + 0.06, z), (0.16 * s, 0.55 * s + 0.05, z * 1.02), (-0.20, 0.56 * s + 0.04, z * 0.85), (-0.52, 0.36, z * 0.25)], [0.045, 0.062, 0.06, 0.05]))
    # two loose locks at the temples
    for s in (1, -1):
        all_.append(([(0.27, 0.36, s * 0.32), (0.27, 0.12, s * 0.43), (0.21, -0.12, s * 0.455), (0.25, -0.26, s * 0.43)], [0.035, 0.032, 0.026, 0.006]))
    d = grooves(p, tufts(p, d, all_, 0.03), 0.011, 60, 0.3)
    tail = None
    for i, (dy, dz) in enumerate(((0, 0), (0.03, 0.07), (0.03, -0.07), (-0.05, 0.05), (-0.05, -0.05))):
        t = path(p, [(-0.52, 0.38, 0), (-0.72, 0.46 + dy, dz), (-0.88, 0.26 + dy, dz * 1.7), (-0.90, -0.02 + dy * 2, dz * 1.6), (-0.80, -0.26 - dy, dz * 0.5)], [0.06, 0.10, 0.105, 0.08, 0.010], 0.03)
        tail = t if tail is None else smin(tail, t, 0.018)
    a = np.arctan2(p[..., 2], p[..., 0] + 0.6) * 14 + noise(p, 5) * 2
    return np.minimum(d, tail + 0.009 * (0.5 + 0.5 * np.sin(a)) ** 2)


def hair_wave(p):
    """Long royal waves."""
    d = cap_of(p, 0.05, scalp(p, 0.38, 0.05))
    all_ = []
    for s in (1, -1):
        for i, x in enumerate((0.16, 0.02, -0.14, -0.30)):
            w = 0.05 * (-1) ** i
            all_.append(([(x, 0.34, s * 0.40), (x + 0.02, 0.10, s * (0.53 + w * 0.4)), (x - 0.04, -0.14, s * (0.50 + w)), (x + 0.03, -0.36, s * (0.50 - w * 0.5)), (x + 0.07, -0.46, s * 0.42)] if x < 0.1 else [(x, 0.40, s * 0.34), (x + 0.08, 0.20, s * 0.47), (x - 0.02, 0.02, s * 0.53), (x - 0.10, -0.12, s * 0.52)], [0.06, 0.075, 0.075, 0.06, 0.012][: 5 if x < 0.1 else 4]))
    for z in (-0.3, -0.1, 0.1, 0.3):
        all_.append(([(-0.44, 0.2, z), (-0.56, -0.05, z * 1.1), (-0.50, -0.28, z * 1.1), (-0.56, -0.46, z)], [0.07, 0.08, 0.07, 0.012]))
    for z in np.linspace(-0.24, 0.24, 5):
        all_.append(([(0.10, 0.50, z), (0.36, 0.42, z * 1.1), (0.43, 0.30, z * 1.25 + 0.02)], [0.06, 0.055, 0.02]))
    return grooves(p, tufts(p, d, all_, 0.022), 0.011, 56, 1.4)


# ------------------------------------------------------------------ headgear: (field, colour, weights) lists
SKINC, HAIRC, CLOTH, OWN = v3(1, 0, 0, 0), v3(0, 1, 0, 0), v3(0, 0, 1, 0), v3(0, 0, 0, 1)
W = (0.95, 0.95, 0.95)


def tilt(p, a, y=0.0):
    """Into the frame of a hat that leans back by `a`."""
    return (p - v3(-0.03, y, 0)) @ rot('z', a)


def gear_cap(p):
    q = tilt(p, 0.20, 0.10)
    crown = smax(egg(q, (0, 0.02, 0), (0.565, 0.53, 0.53)), -(q[..., 1] - 0.10), 0.02)
    a = np.arctan2(q[..., 2], q[..., 0])
    seam = np.abs(np.sin(a * 3)) * np.sqrt(q[..., 0] ** 2 + q[..., 2] ** 2)
    crown = crown + 0.012 * (1 - step(0, 0.022, seam))
    band = np.maximum(egg(q, (0, 0.02, 0), (0.588, 0.553, 0.553)), np.abs(q[..., 1] - 0.13) - 0.034)
    bx = q[..., 0] - 0.40
    bend = q[..., 1] - 0.125 + 0.75 * q[..., 2] ** 2 + 0.10 * np.maximum(bx, 0) ** 2 * 2
    brim = smax(np.abs(bend) - 0.026, egg(q * v3(1, 0.02, 1), (0.42, 0, 0), (0.44, 0.44, 0.415)), 0.02)
    brim = smax(brim, -(q[..., 0] - 0.26), 0.02)
    button = egg(q, (0, 0.55, 0), (0.05, 0.03, 0.05))
    badge = np.maximum(egg(q, (0, 0.02, 0), (0.578, 0.543, 0.543)), length2(q[..., 1] - 0.30, q[..., 2]) - 0.115)
    star = 0.060 + 0.026 * np.cos(5 * np.arctan2(q[..., 1] - 0.30, q[..., 2]) - np.pi / 2 * 5)
    return [(crown, W, CLOTH), (band, (0.55, 0.55, 0.55), CLOTH), (brim, (0.8, 0.8, 0.8), CLOTH), (button, W, OWN),
            (np.maximum(badge, -(length2(q[..., 1] - 0.30, q[..., 2]) - star)), W, OWN), (np.maximum(badge, length2(q[..., 1] - 0.30, q[..., 2]) - star), (0.42, 0.42, 0.42), CLOTH)]


def length2(a, b):
    return np.sqrt(a * a + b * b)


def gear_band(p):
    d = np.sqrt((p[..., 0] + 0.54) ** 2 / 0.6 + (p[..., 1] - 0.375) ** 2 + p[..., 2] ** 2 + 1e-9)
    # a ring around the root of the tail
    a = (p - v3(-0.555, 0.385, 0)) @ rot('z', -0.35)
    r = length2(a[..., 1], a[..., 2]) - 0.085
    return [(length2(r, a[..., 0]) - 0.038 + 0.006 * np.sin(np.arctan2(a[..., 2], a[..., 1]) * 12), W, CLOTH)]


def gear_party(p):
    q = tilt(p, 0.12, 0.36)
    y = q[..., 1]
    r = length2(q[..., 0], q[..., 2])
    cone = np.maximum((r - 0.36 * (0.74 - y) / 0.74) * 0.9, np.maximum(-y - 0.0, y - 0.72))
    turn = np.arctan2(q[..., 2], q[..., 0])
    swirl = np.sin(turn + y * 17) > 0.25
    pom = ball(q, (0, 0.74, 0), 0.10) + 0.018 * noise(q, 40)
    rim = length2(r - 0.36, y) - 0.035 + 0.012 * noise(q, 34)
    return [(np.where(swirl, cone, cone + 0.004), W, CLOTH), (np.where(swirl, cone + 0.004, cone), W, OWN), (pom, (0.98, 0.80, 0.16), OWN), (rim, (0.98, 0.80, 0.16), OWN)]


def gear_bunny(p):
    q = both(p)
    lean = rot('x', -0.20) @ rot('z', 0.16)
    outer = egg(q, (-0.13, 0.84, 0.235), (0.075, 0.36, 0.135), lean) + 0.006 * noise(p, 40)
    outer = smax(outer, -egg(q, (-0.045, 0.83, 0.235), (0.05, 0.30, 0.085), lean), 0.03)
    inner = egg(q, (-0.095, 0.83, 0.235), (0.048, 0.31, 0.10), lean)
    a = (p - v3(-0.10, 0.08, 0)) @ rot('z', 0.08)
    ring = length2(np.maximum(np.abs(a[..., 0]) - 0.03, 0), length2(a[..., 1] / 1.0, a[..., 2]) - 0.545) - 0.022
    ring = np.maximum(ring, -a[..., 1])
    return [(outer, W, OWN), (inner, (0.98, 0.42, 0.55), OWN), (ring, W, CLOTH)]


def gear_viking(p):
    q = tilt(p, 0.24, 0.10)
    dome = smax(egg(q, (0, 0.0, 0), (0.60, 0.585, 0.56)), -(q[..., 1] - 0.10), 0.012) + 0.004 * noise(p, 22)
    s = both(q)
    gold = (0.95, 0.60, 0.16)
    rim = np.maximum(np.abs(egg(q, (0, 0, 0), (0.62, 0.605, 0.58))) - 0.018, np.abs(q[..., 1] - 0.135) - 0.052)
    ridge = np.maximum(egg(q, (0, 0, 0), (0.628, 0.613, 0.59)), np.minimum(np.abs(q[..., 2]) - 0.045, np.abs(q[..., 0]) - 0.045))
    ridge = np.maximum(ridge, -(q[..., 1] - 0.12))
    guard = box(q, (0.585, 0.02, 0), (0.022, 0.125, 0.042), 0.018, rot('z', 0.16))
    ang = np.arctan2(q[..., 2], q[..., 0])
    k = np.pi / 8
    af = (ang + k / 2) % k - k / 2
    rad = length2(q[..., 0], q[..., 2] * 1.07)
    studs = np.sqrt((rad - 0.605) ** 2 + (af * 0.6) ** 2 + (q[..., 1] - 0.135) ** 2) - 0.026
    horn = path(s, [(-0.05, 0.24, 0.50), (-0.05, 0.33, 0.70), (-0.02, 0.52, 0.83), (0.03, 0.74, 0.82)], [0.115, 0.105, 0.075, 0.010], 0.02)
    horn = horn + 0.006 * np.sin(s[..., 1] * 90 + s[..., 2] * 50)
    cuff = rod(s, (-0.05, 0.235, 0.50), (-0.05, 0.27, 0.575), 0.135)
    return [(dome, (0.55, 0.60, 0.68), OWN), (rim, gold, OWN), (ridge, gold, OWN), (guard, gold, OWN), (studs, (0.99, 0.80, 0.42), OWN), (cuff, gold, OWN)], [(horn, (0.93, 0.85, 0.68), OWN)]


def gear_robot(p):
    q = tilt(p, 0.18, 0.10)
    steel, dark, light = (0.42, 0.52, 0.64), (0.10, 0.13, 0.18), (0.62, 0.72, 0.82)
    shell = egg(q, (0, 0.0, 0), (0.60, 0.585, 0.565))
    cut = -(q[..., 1] - 0.13 + 0.28 * step(0.05, -0.25, q[..., 0]))
    dome = smax(shell, cut, 0.012)
    line = np.minimum(np.abs(np.abs(q[..., 2]) - 0.20), np.where(q[..., 1] > 0.14, np.abs(q[..., 0] + 0.10), 1))
    dome = dome + 0.014 * (1 - step(0.004, 0.016, line))
    crest = np.maximum(egg(q, (-0.02, 0.0, 0), (0.64, 0.625, 0.60)), np.maximum(np.abs(q[..., 2]) - 0.075, -(q[..., 1] - 0.20)))
    s = both(q)
    ear = np.maximum(length2(s[..., 0] + 0.02, s[..., 1] + 0.05) - 0.155, np.abs(s[..., 2] - 0.545) - 0.055) - 0.012
    hub = np.maximum(length2(s[..., 0] + 0.02, s[..., 1] + 0.05) - 0.075, np.abs(s[..., 2] - 0.60) - 0.03) - 0.008
    mast = rod(s, (-0.02, 0.05, 0.60), (-0.10, 0.60, 0.62), 0.016, 0.012)
    glow = [(np.maximum(np.abs(egg(q, (0, 0, 0), (0.612, 0.597, 0.577))) - 0.014, np.abs(q[..., 1] - 0.21) - 0.026) + 10 * (q[..., 0] < 0.02), (0.20, 0.95, 1.0), OWN),
            (ball(s, (-0.10, 0.62, 0.62), 0.045), (1.0, 0.32, 0.30), OWN), (hub, (0.20, 0.95, 1.0), OWN)]
    return [(dome, steel, OWN), (crest, light, OWN), (ear, dark, OWN), (mast, light, OWN)], glow


def gear_crown(p):
    q = tilt(p, 0.10, 0.44)
    y = q[..., 1]
    a = np.arctan2(q[..., 2], q[..., 0])
    r = length2(q[..., 0], q[..., 2])
    flare = 0.375 + 0.12 * y
    k = 2 * np.pi / 8
    af = (a + k / 2) % k - k / 2
    top = 0.13 + 0.20 * np.clip(1 - np.abs(af) / (k / 2), 0, 1) ** 1.25
    wall = np.maximum(np.abs(r - flare) - 0.020, np.maximum(y - top, -y - 0.03)) * 0.75
    rim = length2(np.abs(r - 0.372) - 0.012, np.minimum(np.abs(y + 0.02), np.abs(y - 0.10))) - 0.026
    tip = np.sqrt((r - flare) ** 2 + (af * 0.41) ** 2 + (y - 0.345) ** 2) - 0.042
    gold = (1.0, 0.62, 0.12)
    kg = k
    ag = (a + kg / 2) % kg - kg / 2
    i = np.floor((a + kg / 2) / kg).astype(int) % 2
    gem = np.sqrt((r - 0.395) ** 2 * 1.6 + (ag * 0.40) ** 2 * 0.8 + (y - 0.04) ** 2) - 0.045
    velvet = egg(q, (0, 0.03, 0), (0.345, 0.20, 0.345)) + 0.012 * np.cos(a * 8)
    return [(wall, gold, OWN), (rim, (1.0, 0.70, 0.22), OWN), (tip, (1.0, 0.74, 0.28), OWN)], [(np.where(i == 0, gem, gem + 10), (0.86, 0.03, 0.12), OWN), (np.where(i == 1, gem, gem + 10), (0.06, 0.28, 0.92), OWN), (velvet, (0.55, 0.03, 0.10), OWN)]


# ------------------------------------------------------------------ a whole head
def union(parts):
    return lambda p: np.min(np.stack([d for d, _, _ in parts(p)]), 0)


def painted(parts):
    """Each corner takes the colour of the part it lies on."""
    def paint(p, _n):
        got = parts(p)
        return blend(got, 0.002)
    return paint


def head(name):
    m = {**BASE, **FACES[name]}
    skin = lambda p: np.minimum(face(p, m), np.minimum(teeth(p), tongue(p)))
    hairs = {
        'short': hair_short, 'mohawk': hair_mohawk, 'curly': hair_curly,
        'beard': lambda p: np.minimum(hair_slick(p), beard(p)),
        'cap': lambda p: smax(hair_young(p), (tilt(p, 0.20, 0.10))[..., 1] - 0.16, 0.02),
        'ponytail': hair_pony, 'party': lambda p: np.minimum(hair_young(p, 5, 0.06), moustache(p, 0.05, 1.05)),
        'bunny': lambda p: hair_young(p, 9, 0.04),
        'viking': lambda p: np.minimum(smax(hair_slick(p), (tilt(p, 0.24, 0.10))[..., 1] - 0.14, 0.02), beard(p, 0.12, 1.15)),
        'robot': None,
        'crown': lambda p: np.minimum(hair_wave(p), goatee(p)),
    }
    hair = hairs[name]
    gears = {'cap': gear_cap, 'ponytail': gear_band, 'party': gear_party, 'bunny': gear_bunny}
    metals = {'viking': gear_viking, 'robot': gear_robot, 'crown': gear_crown}
    soft = gears.get(name)
    metal = None
    glow = None
    if name in metals:
        metal = lambda p: metals[name](p)[0]
        if name == 'robot':
            glow = lambda p: metals[name](p)[1]
        else:
            soft = lambda p: metals[name](p)[1]
    everything = [f for f in (skin, hair, soft and union(soft), metal and union(metal), glow and union(glow)) if f]
    rest = lambda mine: (lambda p: np.min(np.stack([f(p) for f in everything if f is not mine]), 0)) if len(everything) > 1 else None

    def skin_paint(p, n):
        q = both(p)
        x, y, z = p[..., 0], p[..., 1], q[..., 2]
        f_skin, f_teeth, f_tongue = face(p, m), teeth(p), tongue(p)
        t = np.full((len(p), 3), 0.92, F)
        w = np.tile(SKINC, (len(p), 1))
        mix = lambda col, k: t * (1 - k[:, None]) + t * v3(*col) * k[:, None]
        # blush: cheeks, nose, ears
        b = m['blush']
        t = mix((1.0, 0.70, 0.62), b * 0.9 * np.exp(-((x - 0.36) ** 2 + (y + 0.13) ** 2 * 1.6 + (z - 0.27) ** 2) / 0.016))
        t = mix((1.0, 0.74, 0.66), np.clip(b, 0, 1) * 0.8 * np.exp(-((x - 0.62) ** 2 + (y + 0.13) ** 2 + z ** 2) / 0.010))
        t = mix((1.0, 0.72, 0.62), 0.55 * step(0.45, 0.50, z) * step(0.15, 0.02, x))
        # shade around the eyes
        t = mix((0.70, 0.54, 0.52), 0.55 * np.exp(-((x - 0.37) ** 2 + (y - 0.03) ** 2 * 1.4 + (z - 0.18) ** 2) / 0.018))
        if m['lash']:
            t = mix((0.42, 0.20, 0.30), 0.75 * np.exp(-((x - 0.40) ** 2 + (y - 0.13) ** 2 * 5 + (z - 0.20) ** 2) / 0.012))
        # lips
        L = m['lips']
        up = path(q, [(0.500, MOUTH + 0.058, 0.0), (0.487, MOUTH + 0.064, 0.06), (0.43, MOUTH + 0.036, 0.155)], [0.026 * L, 0.028 * L, 0.012])
        low = path(q, [(0.488, MOUTH - 0.066, 0.0), (0.468, MOUTH - 0.055, 0.075), (0.425, MOUTH + 0.018, 0.158)], [0.036 * L, 0.031 * L, 0.012])
        lip = step(0.014, -0.004, np.minimum(up, low))
        red = m['lips_red']
        t = mix((1 - 0.08 * red, 0.62 - 0.34 * red, 0.60 - 0.22 * red), lip * 0.9)
        # inside of the mouth
        yy = y - 0.028 * (z / 0.17) ** 2
        deep = step(0.004, -0.012, egg(np.stack([x, yy, z], -1), (0.44, MOUTH - 0.002, 0), (0.17, 0.052, 0.160))) * step(0.52, 0.46, x)
        t = t * (1 - deep[:, None]) + v3(0.20, 0.03, 0.04) * deep[:, None]
        w = w * (1 - deep[:, None]) + OWN * deep[:, None]
        # stubble and the shaved sides take the colour of the hair
        grain = 0.75 + 0.25 * noise(p, 90)
        if m['stubble']:
            area = step(-0.17, -0.27, y - 0.10 * step(0.25, -0.02, x)) * step(-0.12, 0.02, x) * step(-0.60, -0.50, y) * (1 - lip)
            lipdist = np.exp(-((y - MOUTH) ** 2 + (z * 0.5) ** 2) / 0.004) * step(0.3, 0.45, x) * step(MOUTH + 0.05, MOUTH, y) * 0.5
            k = np.clip(area * (1 - lipdist) * m['stubble'] * grain, 0, 1) * (1 - deep)
            w = w * (1 - k[:, None]) + HAIRC * k[:, None]
        if m['fade']:
            k = step(-0.10, 0.24, scalp(p, 0.40, 0.02)) * (1 - step(0.44, 0.50, z) * step(0.10, 0.02, x) * step(0.16, 0.12, y)) * 0.85 * grain
            w = w * (1 - k[:, None]) + HAIRC * k[:, None]
        elif hair is not None:
            k = step(0.05, 0.0, hair(p)) * 0.8 * (1 - deep)
            w = w * (1 - k[:, None]) + HAIRC * k[:, None]
        if m['freckles']:
            s = noise(p, 62, 2) * noise(p, 47, 5)
            t = mix((0.78, 0.55, 0.42), step(0.16, 0.34, s) * np.exp(-((y + 0.09) ** 2 / 0.006 + (z - 0.17) ** 2 / 0.02)) * step(0.25, 0.35, x))
        is_teeth = (f_teeth < f_skin) & (f_teeth < f_tongue)
        is_tongue = (f_tongue < f_skin) & ~is_teeth
        t[is_teeth], w[is_teeth] = v3(0.96, 0.95, 0.90), OWN
        t[is_tongue], w[is_tongue] = v3(0.80, 0.22, 0.24), OWN
        return t, w

    def hair_paint(p, n):
        # lighter tips and combed streaks
        k = 0.80 + 0.14 * noise(p, 30, 1) + 0.12 * step(0.2, 0.75, p[..., 1])
        return np.clip(k, 0.55, 1)[:, None] * np.ones((1, 3), F), np.tile(HAIRC, (len(p), 1))

    top = (lambda p: np.minimum(hair(p), union(metal)(p) if metal else 9)) if hair else (union(metal) if metal else None)
    if soft and name == 'cap':
        inner = top
        top = lambda p: np.minimum(inner(p), union(soft)(p))
    out = {'skin': mesh(skin, LO, HI, 7600, skin_paint, rest(skin), top)}
    brow_t, angry = m['browline']
    if hair:
        cover = union(metal) if metal else union(soft) if soft and name in ('cap', 'party') else None
        out['hair'] = mesh(hair, LO, HI, {'curly': 7000, 'mohawk': 4200}.get(name, 5600), hair_paint, rest(hair), cover)
    if soft:
        out['cloth'] = mesh(union(soft), LO, HI, 3600 if name != 'crown' else 2600, painted(soft), rest(soft))
    if metal:
        out['metal'] = mesh(union(metal), LO, HI, 5200, painted(metal), rest(metal), None, 0.014)
    if glow:
        out['glow'] = mesh(union(glow), LO, HI, 1400, painted(glow), None, None, 0.014)
    # One brow, around its own middle, of the +z side; the phone mirrors and turns it.
    b = brow_t
    pts = [(0.018, -0.004, -0.105), (0.018, 0.016, -0.02), (-0.045, 0.004, 0.105)]
    brow = lambda p: path(p, pts, [0.032 * b, 0.034 * b, 0.010], 0.015) + 0.004 * np.sin(p[..., 2] * 120 + p[..., 1] * 260)
    out['brow'] = mesh(brow, (-0.13, -0.10, -0.18), (0.10, 0.10, 0.18), 360, lambda p, n: (np.full((len(p), 3), 0.72, F), np.tile(HAIRC, (len(p), 1))), cell=0.008)
    return out, {'eye': EYE, 'eyeR': EYE_R, 'brow': [0.452 + 0.022 * m['brow'], 0.215, 0.165], 'angry': angry, 'lash': m['lash'], 'mouth': MOUTH}


def goatee(p):
    d = egg(p, (0.40, -0.50, 0), (0.085, 0.10, 0.075))
    d = smin(d, path(p, [(0.43, -0.50, 0), (0.45, -0.60, 0), (0.42, -0.70, 0)], [0.06, 0.045, 0.008]), 0.03)
    d = smax(d, p[..., 1] + 0.415, 0.02) + 0.007 * np.sin(np.arctan2(p[..., 2], p[..., 0] - 0.3) * 22)
    return np.minimum(d, moustache(p, 0.06, 0.8))
