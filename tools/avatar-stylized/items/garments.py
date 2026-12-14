"""T-shirts (male: regular fit crew neck; female: fitted, scoop neck, short sleeves) and the female A-line skirt."""
import math

import numpy as np

from itemkit import Part, smooth, unit, submesh, taubin, boundary_loops, boundary_vertices, fill_concave, add_rim, clip_by_field
import rig

TEE = {
    # both fitted and tucked in: the male tee into the trousers (its hem ends under the waistband), the female into the skirt.
    # Neckline (2026-12-14, second pair of bodies): their necks are thinner, sit 1.5-2 cm further back and meet the shoulders
    # a little lower, so the neckline is lower and narrower and its front is measured from the neck's own front (neck_z: how
    # far the front of the neck is behind the first bodies' neck front)
    'male': {'hem': 1.025, 'sleeve': 0.150, 'neck_back': 1.466, 'neck_front': 1.445, 'neck_w': 0.065, 'neck_z': -0.015,
             'arm_x': 0.17, 'neck_p': [0.0, 1.460, 0.0], 'neck_n': [0.0, 1.0, 0.42],
             'ease_chest': 0.004, 'ease_hem': 0.006, 'ease_sleeve': 0.007, 'flare': 0.004, 'over': 0.0},
    'female': {'hem': 0.960, 'sleeve': 0.115, 'neck_back': 1.360, 'neck_front': 1.318, 'neck_w': 0.070, 'neck_z': -0.021,
               'arm_x': 0.15, 'neck_p': [0.0, 1.328, 0.0], 'neck_n': [0.0, 1.0, 0.8],
               'ease_chest': 0.003, 'ease_hem': 0.003, 'ease_sleeve': 0.005, 'flare': 0.003, 'over': 0.0},
}


def neck_height(cfg, P):
    """Height of the neckline over (x, z): the back is level, the front dips in a curve (crew or scoop)."""
    x, z = P[..., 0], P[..., 2]
    front = smooth((z - cfg.get('neck_z', 0.0) + 0.02) / 0.06)
    dip = (cfg['neck_back'] - cfg['neck_front']) * np.clip(1 - (x / cfg['neck_w']) ** 2, 0, 1) ** 1.2
    return cfg['neck_back'] - front * dip


def arm_param(body, pts, side):
    pre = 'Left' if side > 0 else 'Right'
    a, f = body.joint(pre + 'Arm'), body.joint(pre + 'ForeArm')
    ax = unit(f - a)
    return (pts - a) @ ax, a, ax


def tee_regions(body, cfg, pts, w):
    """Per point: in the shirt (bool), and which edge would cut it: 0 hem, 1 neck, 2 left sleeve, 3 right sleeve."""
    nidx = body.sk.index
    neck_n = unit(np.array(cfg['neck_n']))
    neck_d = pts[:, 1] - neck_height(cfg, pts)
    keep = (pts[:, 1] > cfg['hem']) & (neck_d < 0)
    arms = {}
    for side in (1, -1):
        pre = 'Left' if side > 0 else 'Right'
        wa = w[:, [nidx[pre + n] for n in ('Arm', 'ForeArm', 'Hand')]].sum(1) + w[:, [k for k, n in enumerate(body.names) if n.startswith(pre + 'Hand')]].sum(1)
        t, _, _ = arm_param(body, pts, side)
        on_arm = (wa > 0.5) & ((pts[:, 0] * side) > 0)
        keep &= ~(on_arm & (t > cfg['sleeve']))
        arms[side] = (on_arm, t)
    return keep, neck_d, arms


def tee_field(body, cfg, V, W):
    """One cutting field per edge (f < 0 is cloth): hem, neckline, both sleeves."""
    neck_n = unit(np.array(cfg['neck_n']))
    fields = [cfg['hem'] - V[:, 1], V[:, 1] - neck_height(cfg, V)]
    nidx = body.sk.index
    for side in (1, -1):
        pre = 'Left' if side > 0 else 'Right'
        cols = [nidx[pre + n] for n in ('Arm', 'ForeArm')] + [k for k, n in enumerate(body.names) if n.startswith(pre + 'Hand')]
        t, a, ax = arm_param(body, V, side)
        rel = V - a
        radial = np.linalg.norm(rel - np.outer(rel @ ax, ax), axis=1)
        wa = W[:, cols].sum(1)
        # only the arm's own surface: the plane across the sleeve end must not notch the torso under the armpit
        on_arm = ((V[:, 0] * side) > cfg['arm_x'] - 0.04) & (radial < 0.075) & (t > 0.03) & (wa > 0.6)
        fields.append(np.where(on_arm, t - cfg['sleeve'], np.minimum(-0.01, -(wa - 0.6) * 0.0)))
    return fields


def build_tee(body, sex):
    cfg = TEE[sex]
    # generous selection, then exact cuts
    pre_keep = (body.pos[:, 1] > cfg['hem'] - 0.05) & (body.pos[:, 1] - neck_height(cfg, body.pos) < 0.05)
    keep_t = pre_keep[body.tri].all(1)
    V, F, used = submesh(body.pos, body.tri, keep_t)
    W = body.dense[used]
    V = taubin(V, F, 20)
    for k in range(4):
        f = tee_field(body, cfg, V, W)[k]
        V, F, (W,) = clip_by_field(V, F, f, (W,))
    import scipy.sparse.csgraph as csg
    from itemkit import adjacency
    _, lab = csg.connected_components(adjacency(len(V), F))
    big = np.bincount(lab[F[:, 0]]).argmax()
    V, F, u2 = submesh(V, F, lab[F[:, 0]] == big)
    W = W[u2]
    n = rig.vertex_normals(V, F)
    _, bn, _, _, _ = body.closest(V)
    if (n * bn).sum(1).mean() < 0:
        F = F[:, ::-1]
        n = -n
    neck_n = unit(np.array(cfg['neck_n']))
    neck_p = np.array(cfg['neck_p'])
    # bridge the hollows of the chest and back, then the ease
    V = fill_concave(V, F, 25 if sex == 'male' else 45, mask=smooth((V[:, 1] - cfg['hem'] - 0.05) / 0.12) * smooth((0.19 - np.abs(V[:, 0])) / 0.04))
    n = rig.vertex_normals(V, F)
    y = V[:, 1]
    top = cfg['neck_p'][1]
    k = smooth((top - 0.18 - y) / 0.3)                      # 0 at the chest, 1 at the hem
    ease = cfg['ease_chest'] + (cfg['ease_hem'] - cfg['ease_chest']) * k
    on_arm = np.zeros(len(V))
    for side in (1, -1):
        t, a, ax = arm_param(body, V, side)
        arm_w = smooth(((V[:, 0] * side) - 0.13) / 0.05) * smooth((t + 0.02) / 0.06)
        on_arm = np.maximum(on_arm, arm_w)
        ease = ease * (1 - arm_w) + arm_w * (cfg['ease_sleeve'] + cfg['flare'] * smooth((t - 0.04) / (cfg['sleeve'] - 0.04)))
    # soft folds at the waist (horizontal) for a little life in the silhouette
    ang = np.arctan2(V[:, 0], V[:, 2])
    ease = ease + 0.0015 * np.sin(ang * 9 + y * 30) * k
    P = V + n * ease[:, None]
    # minimum distance from the body: a thin fitted layer, and over the trousers' waistband (male) enough to clear it;
    # the lower part then falls straight from the chest instead of stepping out at the belt
    low = smooth((cfg['hem'] + 0.20 - V[:, 1]) / 0.11) if cfg['over'] else np.zeros(len(V))
    req = 0.003 + (cfg['over'] - 0.003) * low if cfg['over'] else np.full(len(V), 0.003)
    # alternate relaxing and pushing out: pushing along the body normals alone folds the cloth where the body
    # curves inwards (under the belly, at the small of the back)
    edge = np.zeros(len(P), bool)
    edge[boundary_vertices(F)] = True
    for _ in range(8):
        sd, bp, bnrm = body.signed_distance(P)
        P = P + bnrm * np.clip(req - sd, 0, 0.05)[:, None]
        P = taubin(P, F, 4, fixed=edge)
    sd, bp, bnrm = body.signed_distance(P)
    P = P + bnrm * np.clip(req - sd, 0, 0.05)[:, None]
    n = rig.vertex_normals(P, F)
    luv = np.zeros((len(P), 2))
    P2, F2, N2, L2 = add_rim(P, F, n, luv, depth=0.005)
    W2 = np.concatenate([W, np.zeros((len(P2) - len(P), W.shape[1]))])
    # rim vertices take the weights of the edge they fold from
    loops = boundary_loops(F)
    off = len(P)
    for loop in loops:
        W2[off:off + len(loop)] = W[np.array(loop)]
        off += len(loop)
    part = Part(P2, F2, kind=0, nrm=N2, luv=L2)
    part.weights = None
    # hide the body under the shirt (a little inside the edges)
    c = body.centroid
    wc = body.dense[body.tri].mean(1)
    inside, neck_d, arms = tee_regions(body, cfg, c, wc)
    hidden = inside & (c[:, 1] - neck_height(cfg, c) < -0.012) & (c[:, 1] > cfg['hem'] + 0.012)
    for side in (1, -1):
        on_arm, t = arms[side]
        hidden &= ~(on_arm & (t > cfg['sleeve'] - 0.015))
    return [part], hidden


def tee_texels(sex):
    cfg = TEE[sex]
    neck_n = unit(np.array(cfg['neck_n']))
    neck_p = np.array(cfg['neck_p'])

    def fn(tx, body_joints=None):
        P = tx.P
        x, y, z = P[..., 0], P[..., 1], P[..., 2]
        size = x.shape[0]
        nd = neck_height(cfg, P) - y          # distance below the neckline
        hd = y - cfg['hem']
        # jersey knit: fine vertical wales
        ang = np.arctan2(x, z)
        wale = np.sin(ang * 0.16 / 0.0018) * 0.5 + 0.5
        height = 0.00012 * wale
        shade = 0.8 * (1 + 0.03 * (wale - 0.5))
        trim = np.zeros_like(x)

        def stitch(dist, at, gap=0.0045, dash=0.007, along=None):
            line = np.zeros_like(dist)
            for o in (at, at + gap):
                line = np.maximum(line, np.clip((0.0009 - np.abs(dist - o)) / 0.0005, 0, 1))
            if along is not None:
                line *= (np.mod(along, dash) / dash < 0.7)
            return line
        # collar: a ribbed band
        band = smooth((0.022 - nd) / 0.002) * (nd > -0.01)
        rib = np.sin(ang * 0.16 / 0.0024 * 2) * 0.5 + 0.5
        height = height + band * (0.0012 + 0.0003 * rib)
        shade = shade * (1 - 0.06 * band * (1 - rib))
        trim = np.maximum(trim, stitch(nd, 0.0235, 0.004, along=ang * 0.16) * 0.8)
        # bottom hem
        trim = np.maximum(trim, stitch(hd, 0.020, along=ang * 0.18) * 0.8)
        height = height + 0.0006 * smooth((0.022 - hd) / 0.003)
        # sleeves: hem stitching and a shoulder seam
        sleeve_on = np.zeros_like(x)
        for side in (1, -1):
            pre = 'Left' if side > 0 else 'Right'
            a, f = JOINTS[sex][pre + 'Arm'], JOINTS[sex][pre + 'ForeArm']
            ax = unit(f - a)
            t = (P - a) @ ax
            on = ((x * side) > 0.13) & (t > -0.03)
            sd = cfg['sleeve'] - t
            trim = np.maximum(trim, stitch(sd, 0.018, along=np.arctan2(z, x * side) * 0.05) * on * 0.8)
            height = height + 0.0006 * smooth((0.02 - sd) / 0.003) * on
            # armhole seam: a ring round the shoulder joint
            r_arm = np.linalg.norm(P - a * np.array([1, 1, 1]) - np.array([side * -0.01, 0.01, 0]), axis=-1)
            seam = np.clip((0.0009 - np.abs(r_arm - (0.085 if sex == 'male' else 0.07))) / 0.0005, 0, 1) * ((x * side) > 0.08)
            trim = np.maximum(trim, seam * (np.mod(y * 120, 1) < 0.7) * 0.7)
            sleeve_on = np.maximum(sleeve_on, on)
        # side seams (where the front meets the back under the arms)
        side_seam = np.clip((0.0012 - np.abs(z - (-0.02))) / 0.0006, 0, 1) * (np.abs(x) > 0.1) * (y < cfg['neck_p'][1] - 0.2) * (1 - sleeve_on)
        height = height - 0.0004 * side_seam
        # soft folds: across the waist and from the armpits
        folds = 0.0025 * np.sin(y * 70 + np.sin(ang * 3) * 1.5) * smooth((cfg['hem'] + 0.2 - y) / 0.12)
        height = height + folds * (1 - band)
        shade = shade * (1 + 22 * folds)
        return {'shade': shade, 'trim': np.clip(trim, 0, 1), 'height': height}
    return fn


JOINTS = {}


def set_joints(body):
    JOINTS[body.sex] = {n: body.joint(n) for n in body.names}


SKIRT = {'waist': 1.005, 'hem': 0.70, 'pleats': 14}


def build_skirt(body):
    """An A-line skirt from rings: the body's own cross-section at the waist and hips, flaring to the hem; pleated."""
    p = body.pos
    rings = []
    ys = np.linspace(SKIRT['waist'], SKIRT['hem'], 22)
    na = 96
    angs = np.linspace(-np.pi, np.pi, na, endpoint=False)
    prev_r = None
    hip_r = None
    for i, y in enumerate(ys):
        arm_cols = [k for k, nm in enumerate(body.names) if ('Arm' in nm or 'Hand' in nm) and 'Shoulder' not in nm]
        not_arm = body.dense[:, arm_cols].sum(1) < 0.2
        sl = p[(np.abs(p[:, 1] - y) < 0.012) & not_arm]
        if y < 0.80:
            sl = None   # below the crotch the legs separate: the skirt just flares from the widest ring
        if sl is not None and len(sl) > 20:
            cz = (sl[:, 2].max() + sl[:, 2].min()) / 2
            a = np.arctan2(sl[:, 0], sl[:, 2] - cz)
            rr = np.hypot(sl[:, 0], sl[:, 2] - cz)
            r = np.zeros(na)
            for k, an in enumerate(angs):
                d = np.abs(np.angle(np.exp(1j * (a - an))))
                m = d < 0.2
                r[k] = rr[m].max() if m.any() else 0
            r = np.maximum(r, 0.05)
            centre_z = cz
            if prev_r is not None:
                r = np.maximum(r, prev_r)          # never narrower than above (cloth falls from the hips)
            hip_r = r
        else:
            t = (ys[i - 1] - y) / (SKIRT['waist'] - SKIRT['hem'])
            r = prev_r * (1 + 0.20 * (ys[i - 1] - y) / 0.30)
        prev_r = r
        u = (SKIRT['waist'] - y) / (SKIRT['waist'] - SKIRT['hem'])
        ease = 0.008 + 0.003 * smooth(u / 0.3)
        pleat = 0.004 * smooth((u - 0.08) / 0.25) * np.abs(np.sin(angs * SKIRT['pleats'] / 2))
        R = r + ease + pleat
        rings.append(np.stack([np.sin(angs) * R, np.full(na, y), centre_z + np.cos(angs) * R], 1))
    V = np.concatenate(rings)
    F = []
    for i in range(len(ys) - 1):
        for k in range(na):
            a, b = i * na + k, i * na + (k + 1) % na
            c, d = a + na, b + na
            F += [[a, c, b], [b, c, d]]
    F = np.array(F)
    n = rig.vertex_normals(V, F)
    if (n * (V - np.array([0, V[:, 1].mean(), centre_z]))).sum(1).mean() < 0:
        F = F[:, ::-1]
        n = -n
    V = body.push_out(V, 0.007)
    luv = np.stack([np.tile(angs, len(ys)), np.repeat((SKIRT['waist'] - ys), na)], 1)
    P2, F2, N2, L2 = add_rim(V, F, rig.vertex_normals(V, F), luv, depth=0.004)
    # weights: the waist follows the hips; lower down, each side follows its thigh a little (walking moves the hem)
    nidx = body.sk.index
    w = np.zeros((len(P2), len(body.names)))
    u = np.clip((SKIRT['waist'] - P2[:, 1]) / (SKIRT['waist'] - SKIRT['hem']), 0, 1)
    leg = 0.62 * smooth((u - 0.15) / 0.7)
    side = smooth((P2[:, 0] + 0.04) / 0.08)
    w[:, nidx['Hips']] = 1 - leg
    w[:, nidx['LeftUpLeg']] = leg * side
    w[:, nidx['RightUpLeg']] = leg * (1 - side)
    top = smooth((P2[:, 1] - (SKIRT['waist'] - 0.06)) / 0.05)
    w[:, nidx['Spine']] = top * 0.5
    w[:, nidx['Hips']] -= top * 0.5 * (1 - leg)
    w = np.maximum(w, 0)
    w /= w.sum(1, keepdims=True)
    part = Part(P2, F2, kind=0, nrm=N2, luv=L2, weights=w)
    c = body.centroid
    # down to just above the hem (not only to the crotch): the second female body's own shorts reach the mid thigh, and a thigh
    # swinging forward while walking would show them through the skirt
    hidden = (c[:, 1] < SKIRT['waist'] - 0.01) & (c[:, 1] > SKIRT['hem'] + 0.02) & (np.abs(c[:, 0]) < 0.25)
    return [part], hidden


def skirt_texels(tx):
    a, d = tx.LUV[..., 0], tx.LUV[..., 1]
    L = SKIRT['waist'] - SKIRT['hem']
    shade = 0.8 * (1 + 0.05 * np.sin(a * 600) * 0.0)
    # twill weave
    s = a * 0.17
    weave = 0.5 + 0.5 * np.sin((s + d) / 0.0022 * 2 * np.pi)
    height = 0.00015 * weave
    shade = 0.8 * (1 + 0.04 * (weave - 0.5))
    # pleat shading: inner folds darker
    pl = np.abs(np.sin(a * SKIRT['pleats'] / 2))
    fold = smooth((d - 0.03) / 0.08)
    shade = shade * (1 - 0.18 * (1 - pl) * fold)
    height = height + 0.0015 * pl * fold
    trim = np.zeros_like(a)

    def line(dist, at):
        return np.clip((0.0009 - np.abs(dist - at)) / 0.0005, 0, 1)
    # waistband with stitching and a centre-back zip line
    wb = d < 0.035
    shade = np.where(wb, shade * 1.04, shade)
    height = height + 0.001 * smooth((0.035 - d) / 0.003)
    dash = (np.mod(s / 0.007, 1) < 0.7)
    trim = np.maximum(trim, (line(d, 0.005) + line(d, 0.032)) * dash)
    trim = np.maximum(trim, (line(L - d, 0.015) + line(L - d, 0.019)) * dash)
    zipl = np.clip((0.0012 - np.abs(np.angle(np.exp(1j * (a - np.pi))) * 0.17)) / 0.0006, 0, 1) * (d < 0.16)
    trim = np.maximum(trim, zipl * 0.6)
    return {'shade': shade, 'trim': np.clip(trim, 0, 1), 'height': height}
