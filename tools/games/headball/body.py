"""Shirt, limbs and football boots of the players of Kafa Topu. See sculpt.py. `_PART`: skin, second colour (shorts, boots), shirt, own colour."""
import numpy as np

from sculpt import F, blend, both, box, egg, length, mesh, noise, path, rod, rot, smax, smin, step, v3

SKIN, SECOND, CLOTH, OWN = v3(1, 0, 0, 0), v3(0, 1, 0, 0), v3(0, 0, 1, 0), v3(0, 0, 0, 1)
WHITE = (0.93, 0.93, 0.93)


def nearest(parts):
    field = lambda p: np.min(np.stack([d for d, _, _ in parts(p)]), 0)

    def paint(p, _n):
        got = parts(p)
        return blend(got, 0.0025)
    return field, paint


def trunk(p):
    q = both(p)
    y = p[..., 1]
    shirt = smin(egg(p, (0.0, 0.50, 0), (0.225, 0.20, 0.25)), egg(p, (0.015, 0.39, 0), (0.235, 0.12, 0.245)), 0.08)
    # folds of the cloth, pulled in at the hem
    shirt = shirt + 0.010 * np.sin(y * 46 + 6 * p[..., 2] + 3 * noise(p, 9)) * step(0.50, 0.38, y) * 0.8
    shirt = smax(shirt, -(y - 0.335), 0.02)
    collar = np.maximum(np.sqrt((np.sqrt(p[..., 0] ** 2 + p[..., 2] ** 2) - 0.15) ** 2 + (y - 0.655 - 0.25 * p[..., 0]) ** 2) - 0.032, -9)
    hem = np.maximum(np.abs(egg(p, (0.015, 0.39, 0), (0.24, 0.125, 0.25))) - 0.010, np.abs(y - 0.350) - 0.014)
    shorts = smin(egg(p, (0.0, 0.31, 0), (0.215, 0.085, 0.225)), egg(q, (0.01, 0.235, 0.115), (0.135, 0.095, 0.115)), 0.03)
    shorts = smax(shorts, -(y - 0.175), 0.012) + 0.006 * np.sin(p[..., 2] * 40 + 4 * noise(p, 8))
    side = np.maximum(shorts - 0.006, np.abs(p[..., 0]) - 0.022)
    return [(shirt, (0.94, 0.94, 0.94), CLOTH), (collar, WHITE, OWN), (hem, WHITE, OWN), (shorts, (0.95, 0.95, 0.95), SECOND), (np.where(q[..., 2] > 0.1, side, 9), (0.95, 0.95, 0.95), CLOTH)]


def arm(p):
    """Hangs down from the shoulder at the origin; the hand is a loose fist."""
    sleeve = smax(rod(p, (0, 0.0, 0), (0.015, -0.115, 0), 0.088, 0.092), -(p[..., 1] + 0.125), 0.012)
    cuff = np.sqrt((np.sqrt((p[..., 0] - 0.015) ** 2 + p[..., 2] ** 2) - 0.088) ** 2 + (p[..., 1] + 0.118) ** 2) - 0.016
    skin = rod(p, (0.01, -0.06, 0), (0.055, -0.205, 0), 0.056, 0.050)
    hand = egg(p, (0.075, -0.262, 0), (0.066, 0.068, 0.058))
    for i, z in enumerate((-0.036, -0.012, 0.012, 0.036)):
        hand = smin(hand, rod(p, (0.118, -0.248, z), (0.098, -0.305, z * 0.95), 0.0185), 0.010)
    hand = smin(hand, rod(p, (0.075, -0.225, 0.05), (0.135, -0.250, 0.040), 0.021), 0.012)
    return [(sleeve, (0.94, 0.94, 0.94), CLOTH), (cuff, WHITE, OWN), (smin(skin, hand, 0.03), (0.95, 0.95, 0.95), SKIN)]


def leg(p):
    """From the hip at the origin down to the studs at y = -0.30."""
    x, y, z = p[..., 0], p[..., 1], p[..., 2]
    thigh = rod(p, (0, 0.02, 0), (0.0, -0.10, 0), 0.080, 0.070)
    sock = rod(p, (0.0, -0.095, 0), (-0.02, -0.20, 0), 0.081, 0.074) + 0.003 * np.sin(y * 210)
    top = np.sqrt((np.sqrt(x ** 2 + z ** 2) - 0.077) ** 2 + (y + 0.088) ** 2) - 0.019
    # boot: heel, instep, toe
    boot = smin(egg(p, (-0.035, -0.195, 0), (0.108, 0.092, 0.092)), egg(p, (0.105, -0.216, 0), (0.158, 0.070, 0.094)), 0.07)
    boot = smin(boot, egg(p, (0.200, -0.226, 0), (0.090, 0.056, 0.086)), 0.05)
    boot = smax(boot, -(y + 0.262), 0.012)
    mouth_ = np.sqrt((np.sqrt((x + 0.02) ** 2 + z ** 2) - 0.080) ** 2 + (y + 0.130 - 0.25 * x) ** 2) - 0.017
    tongue = box(p, (0.052, -0.135, 0), (0.018, 0.045, 0.040), 0.014, rot('z', -0.55))
    sole = np.maximum(smin(egg(p, (-0.03, -0.262, 0), (0.118, 0.026, 0.098)), egg(p, (0.135, -0.262, 0), (0.168, 0.026, 0.100)), 0.04), -9)
    studs = None
    for sx, sz in ((-0.09, 0.045), (-0.09, -0.045), (0.06, 0.055), (0.06, -0.055), (0.17, 0.05), (0.17, -0.05), (0.245, 0)):
        d = rod(p, (sx, -0.265, sz), (sx, -0.290, sz), 0.020, 0.013)
        studs = d if studs is None else np.minimum(studs, d)
    laces = None
    for i in range(4):
        lx, ly = 0.075 + i * 0.030, -0.143 - i * 0.0165
        d = rod(both(p), (lx, ly + 0.010, 0.0), (lx + 0.004, ly - 0.012, 0.046), 0.0085)
        laces = d if laces is None else np.minimum(laces, d)
    # a sweeping stripe on both sides
    band = np.abs((x - 0.045) * 0.86 - (y + 0.215) * 1.15 - 0.9 * (y + 0.215) ** 2 * 4)
    stripe = np.maximum(boot - 0.005, np.maximum(np.abs(band - 0.0) - 0.017, np.maximum(-(np.abs(z) - 0.055), y + 0.165)))
    second = np.maximum(boot - 0.005, np.maximum(np.abs(band - 0.052) - 0.011, np.maximum(-(np.abs(z) - 0.055), y + 0.165)))
    toe = np.maximum(boot - 0.004, 0.225 - x)
    return [(thigh, (0.95, 0.95, 0.95), SKIN), (sock, (0.92, 0.92, 0.92), CLOTH), (top, WHITE, OWN), (boot, (0.95, 0.95, 0.95), SECOND), (mouth_, (0.62, 0.62, 0.62), SECOND), (tongue, (0.8, 0.8, 0.8), SECOND),
            (sole, WHITE, OWN), (studs, (0.16, 0.17, 0.20), OWN), (laces, WHITE, OWN), (stripe, WHITE, OWN), (second, WHITE, OWN), (toe, (0.72, 0.72, 0.72), SECOND)]


def body():
    out = {}
    for name, parts, lo, hi, n in (('trunk', trunk, (-0.32, 0.12, -0.34), (0.34, 0.76, 0.34), 5200), ('arm', arm, (-0.16, -0.40, -0.16), (0.24, 0.14, 0.16), 2600), ('leg', leg, (-0.22, -0.36, -0.17), (0.38, 0.14, 0.17), 5200)):
        field, paint = nearest(parts)
        out[name] = mesh(field, lo, hi, n, paint, cell=0.0085)
    return out, {}
