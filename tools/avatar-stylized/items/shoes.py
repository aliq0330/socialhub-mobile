"""Low sneakers for both bodies: an upper shaped over the smoothed foot (no toes), a flat cup sole, a padded collar
and a tongue; laces, eyelets, the toe cap, a side stripe and the stitching are baked into the maps."""
import numpy as np

from itemkit import Part, smooth, unit, submesh, taubin, fill_concave, add_rim, clip_by_field
import rig

CFG = {'male': {'collar': 0.112, 'tongue': 0.022, 'lace_from': 0.052, 'lace_to': 0.104, 'toe_ease': 0.012, 'ease': 0.008},
       'female': {'collar': 0.100, 'tongue': 0.020, 'lace_from': 0.040, 'lace_to': 0.092, 'toe_ease': 0.010, 'ease': 0.007}}
SOLE = 0.026


def foot_frame(body, side):
    pre = 'Left' if side > 0 else 'Right'
    ankle = body.joint(pre + 'Foot')
    toe = body.joint(pre + 'ToeBase')
    fwd = toe - ankle
    fwd[1] = 0
    fwd = unit(fwd)
    return ankle, fwd


def tongue_weight(P, ankle, fwd):
    """1 on the front of the ankle, where the tongue rises above the collar; 0 at the sides and the heel."""
    across = unit(np.cross([0, 1.0, 0], fwd))
    a = (P - ankle) @ fwd
    b = (P - ankle) @ across
    return smooth((a - 0.015) / 0.025) * smooth((0.032 - np.abs(b)) / 0.014)


def collar_height(cfg, P, ankle, fwd):
    """The opening: level round the heel and the sides; at the front the upper runs on as the padded tongue."""
    return cfg['collar'] + cfg['tongue'] * tongue_weight(P, ankle, fwd)


def build_one(body, sex, side):
    cfg = CFG[sex]
    ankle, fwd = foot_frame(body, side)
    sel_v = (body.pos[:, 1] < cfg['collar'] + 0.05) & ((body.pos[:, 0] * side) > 0.02)
    sel_t = sel_v[body.tri].all(1)
    V, F, used = submesh(body.pos, body.tri, sel_t)
    n0 = rig.vertex_normals(V, F)
    _, bn, _, _, _ = body.closest(V)
    if (n0 * bn).sum(1).mean() < 0:
        F = F[:, ::-1]
    # a smooth last: the toes and the arch disappear under the shoe
    V = taubin(V, F, 60)
    V = fill_concave(V, F, 60)
    n = rig.vertex_normals(V, F)
    a = (V - ankle) @ fwd
    ease = cfg['ease'] + (cfg['toe_ease'] - cfg['ease']) * smooth((a - 0.06) / 0.08)
    P = V + n * ease[:, None]
    P = body.push_out(P, 0.006)
    # the cup sole: flat underneath, a little proud of the upper
    low = smooth((SOLE - P[:, 1]) / 0.012)
    out = n.copy()
    out[:, 1] = 0
    out = unit(out)
    P = P + out * (0.003 * low)[:, None]
    flat = smooth((0.012 - P[:, 1]) / 0.012)
    P[:, 1] = P[:, 1] * (1 - flat) + (-0.001) * flat
    # toe spring: the front of the sole lifts a little
    P[:, 1] += 0.008 * smooth((a - 0.10) / 0.06) * smooth((0.03 - P[:, 1]) / 0.03)
    f = P[:, 1] - collar_height(cfg, P, ankle, fwd)
    P, F, _ = clip_by_field(P, F, f)
    from itemkit import adjacency
    import scipy.sparse.csgraph as csg
    _, lab = csg.connected_components(adjacency(len(P), F))
    big = np.bincount(lab[F[:, 0]]).argmax()
    P, F, _ = submesh(P, F, lab[F[:, 0]] == big)
    n = rig.vertex_normals(P, F)
    P2, F2, N2, L2 = add_rim(P, F, n, np.zeros((len(P), 2)), depth=0.007)
    parts = [Part(P2, F2, kind=0, nrm=N2, luv=L2)]
    for p in parts:
        p.side = side
    return parts


FRAMES = {}


def build(body, sex):
    parts = []
    for side in (1, -1):
        FRAMES[(sex, side)] = foot_frame(body, side)
        parts += build_one(body, sex, side)
    c = body.centroid
    hidden = c[:, 1] < CFG[sex]['collar'] - 0.03
    return parts, hidden


def texels(sex):
    cfg = CFG[sex]

    def fn(tx):
        P, K, LUV = tx.P, tx.K, tx.LUV
        x, y, z = P[..., 0], P[..., 1], P[..., 2]
        side = np.where(x > 0, 1.0, -1.0)
        shade = np.full(x.shape, 0.8)
        trim = np.zeros(x.shape)
        second = np.zeros(x.shape)
        height = np.zeros(x.shape)
        A = np.zeros(x.shape)
        Bx = np.zeros(x.shape)
        for sd in (1, -1):
            ankle, fwd = FRAMES[(sex, sd)]
            across = unit(np.cross([0, 1.0, 0], fwd))
            m = side == sd
            A = np.where(m, (P - ankle) @ fwd, A)
            Bx = np.where(m, ((P - ankle) @ across) * sd, Bx)     # + towards the outside of each foot
        up = K == 0
        # sole: white band with a groove and a textured toe bumper
        sole = smooth((SOLE - y) / 0.002)
        second = np.where(up, sole, second)
        height = height + np.where(up, -0.0008 * np.clip((0.0012 - np.abs(y - SOLE)) / 0.0006, 0, 1), 0)
        height = height + np.where(up, 0.0003 * np.sin(y * 2600) * sole * smooth((0.02 - y) / 0.01), 0)
        # upper: leather grain
        grain = np.sin(x * 1900 + np.sin(z * 1300) * 2) * np.sin(z * 1700 + np.sin(y * 1500) * 2)
        height = height + np.where(up & (sole < 0.5), 0.00006 * grain, 0)
        # toe cap and heel counter: overlay panels outlined by stitching
        def stitch(d, at, dash_coord):
            return np.clip((0.0008 - np.abs(d - at)) / 0.0004, 0, 1) * (np.mod(dash_coord / 0.004, 1) < 0.65)
        toe_d = A - 0.105
        tr = stitch(toe_d, 0.0, y + x) + stitch(toe_d, 0.004, y + x)
        heel_d = -0.025 - A
        tr += stitch(heel_d, 0.0, y + x)
        # a side stripe (outer and inner side): a swoop from the sole near the heel up to the laces
        s_t = np.clip((A + 0.03) / 0.13, 0, 1)
        s_y = 0.034 + 0.045 * s_t ** 1.4
        stripe = (np.abs(y - s_y) < 0.006 * (1 - 0.5 * s_t)) & (A > -0.03) & (A < 0.10) & (np.abs(Bx) > 0.025)
        stripe_m = stripe.astype(float)
        # laces: crossing bars over the instep, with eyelets
        lf, lt = cfg['lace_from'], cfg['lace_to']
        on_top = (A > lf - 0.008) & (A < lt + 0.006) & (np.abs(Bx) < 0.026) & (y > 0.05) & (y < cfg['collar'] + 0.004)
        rows = np.linspace(lf, lt, 5)
        laces = np.zeros(x.shape)
        for a0 in rows:
            for sgn in (1, -1):
                d = (A - a0) - sgn * Bx * 0.35
                laces = np.maximum(laces, np.clip((0.0022 - np.abs(d)) / 0.0008, 0, 1) * (np.abs(Bx) < 0.018))
        eyelet = np.zeros(x.shape)
        for a0 in rows:
            for sgn in (1, -1):
                r = np.hypot(A - a0, Bx - sgn * 0.019)
                eyelet = np.maximum(eyelet, np.clip((0.0022 - np.abs(r - 0.0018)) / 0.0006, 0, 1))
        trim = np.where(up, np.clip(np.maximum.reduce([tr * 0.6, stripe_m, laces * on_top, eyelet * on_top * 0.8]), 0, 1), trim)
        height = height + np.where(up, 0.0012 * laces * on_top + 0.0005 * stripe_m - 0.0004 * eyelet * on_top, 0)
        shade = np.where(up, 0.8 * (1 - 0.15 * on_top * (1 - laces) * 0.5), shade)
        # the tongue above the laces: padded, slightly darker, with a small label
        tg = up & (y > cfg['collar'] - 0.002) & (np.abs(Bx) < 0.03)
        pad = np.clip((0.024 - np.abs(Bx)) / 0.01, 0, 1)
        shade = np.where(tg, 0.8 * (0.9 + 0.08 * pad), shade)
        height = np.where(tg, height + 0.0008 * pad, height)
        lab = tg & (np.abs(Bx) < 0.009) & (y > cfg['collar'] + cfg['tongue'] * 0.35) & (y < cfg['collar'] + cfg['tongue'] * 0.75)
        trim = np.where(lab, 0.7, trim)
        return {'shade': shade, 'trim': trim, 'second': second, 'height': height}
    return fn
