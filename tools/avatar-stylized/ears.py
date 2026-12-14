"""The ears of the stylized bodies (2026-12-14, owner: "kulak çok kötü duruyor ... parlaklık ayrı gibi görünmesin").

Meshy painted the ears pinker and darker than the head round them (and baked dark shading into their folds and their back), so in
the app an ear looked like a separate, pasted-on piece. `even_colour` brings the ear's texels to the colour of the skin round it,
keeping a softened copy of their light and shade. `zone` says how much a point belongs to an ear (also used by the hair: a curtain
of hair falls past the ear instead of bulging over it).

The zones were measured on the bodies (bind pose, metres): the ear stands out of the head from about 9.5 cm to 12 cm off the
middle, between the heights and depths below."""
import numpy as np

# centre (height, depth) and half sizes of each ear's zone, seen from the side
ZONE = {
    'male': {'y': 1.609, 'z': -0.060, 'ry': 0.042, 'rz': 0.034, 'x': 0.080},
    'female': {'y': 1.495, 'z': -0.055, 'ry': 0.040, 'rz': 0.031, 'x': 0.072},
}


def _smooth(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


def zone(P, sex, grow=1.0):
    """How much each point (N x 3) belongs to an ear: 1 inside the zone, falling to 0 over its outer fifth."""
    z = ZONE[sex]
    e = np.hypot((P[..., 1] - z['y']) / (z['ry'] * grow), (P[..., 2] - z['z']) / (z['rz'] * grow))
    side = _smooth((np.abs(P[..., 0]) - z['x']) / 0.008)
    return _smooth((1.0 - e) / 0.2) * side


def _lum(c):
    return c @ np.array([0.2126, 0.7152, 0.0722])


def even_colour(col, filled, q, sex, keep=0.45):
    """col: S x S x 3 texture (linear 0..1), filled: its texel mask, q: the body point of each filled texel. The ear's texels take the
    colour of the skin round the ear; their brightness keeps `keep` of its variation round that skin's brightness."""
    w = zone(q, sex)
    ring = (zone(q, sex, grow=1.6) > 0.5) & (w < 0.01) & (np.abs(q[:, 0]) > ZONE[sex]['x'] - 0.01)
    c = col[filled]
    if ring.sum() < 50 or not (w > 0).any():
        return col, 0
    ref = np.median(c[ring], 0)
    lref = _lum(ref)
    L = np.maximum(_lum(c), 1e-4)
    target = ref[None] * ((L / lref) ** keep)[:, None]
    out = c * (1 - w[:, None]) + target * w[:, None]
    col = col.copy()
    col[filled] = out
    return col, int((w > 0.5).sum())
