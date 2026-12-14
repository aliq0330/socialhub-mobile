"""Jewellery and accessories: a chain and a watch for men; a pendant, hoops and a bangle for women; glasses and
sunglasses for both (different frames); a cap for men. Small hard pieces made from swept profiles, placed from
measurements of the body (eyes, ears, neck, wrist), each following the bone it sits on."""
import numpy as np

from itemkit import Part, smooth, unit, add_rim
from items import hair
import face
import rig


# -------------------------------------------------------------------------------------------------- geometry helpers

def sweep(path, closed, half_w, half_h, ref, seg=10, phase=0.0):
    """A tube along `path` with an elliptical profile (half_w across, half_h along `ref`, the per-point normal hint).
    Returns positions, triangles, local uv (s along the path, angle round the profile) and the ring centres."""
    path = np.asarray(path, float)
    m = len(path)
    if closed:
        tan = unit(np.roll(path, -1, 0) - np.roll(path, 1, 0))
    else:
        tan = unit(np.gradient(path, axis=0))
    ref = np.broadcast_to(np.asarray(ref, float), path.shape)
    nn = unit(ref - tan * (ref * tan).sum(1, keepdims=True))
    bb = np.cross(tan, nn)
    hw = np.broadcast_to(np.asarray(half_w, float), (m,))
    hh = np.broadcast_to(np.asarray(half_h, float), (m,))
    t = np.linspace(0, 2 * np.pi, seg, endpoint=False) + phase
    P = (path[:, None] + nn[:, None] * (np.cos(t)[None, :, None] * hh[:, None, None])
         + bb[:, None] * (np.sin(t)[None, :, None] * hw[:, None, None])).reshape(-1, 3)
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))])
    luv = np.stack([np.repeat(s, seg), np.tile(t, m)], 1)
    F = []
    rings = m if closed else m - 1
    for i in range(rings):
        i2 = (i + 1) % m
        for j in range(seg):
            j2 = (j + 1) % seg
            a, b, c, d = i * seg + j, i * seg + j2, i2 * seg + j, i2 * seg + j2
            F += [[a, c, b], [b, c, d]]
    P = list(P)
    luv = list(luv)
    if not closed:
        for end, sgn in ((0, -1), (m - 1, 1)):
            ci = len(P)
            P.append(path[end] + tan[end] * sgn * 0.0004)
            luv.append([s[end], 0.0])
            for j in range(seg):
                j2 = (j + 1) % seg
                a, b = end * seg + j, end * seg + j2
                F.append([ci, a, b] if sgn < 0 else [ci, b, a])
    P, F, luv = np.array(P), np.array(F), np.array(luv)
    return P, orient_f(P, F, path, seg, closed), luv


def orient_f(P, F, path, seg, closed):
    """Flips the triangles if they face into the tube."""
    nrm = rig.vertex_normals(P, F)
    ring = np.repeat(np.asarray(path), seg, 0)
    k = len(ring)
    if (nrm[:k] * (P[:k] - ring)).sum(1).mean() < 0:
        F = F[:, ::-1]
    return F


def disc(centre, normal, up, rx, ry, depth, seg=28):
    """A flat elliptical puck (front face, back face and the edge)."""
    nrm = unit(normal)
    u = unit(np.asarray(up, float) - nrm * (np.asarray(up, float) @ nrm))
    v = np.cross(nrm, u)
    t = np.linspace(0, 2 * np.pi, seg, endpoint=False)
    ring = (np.cos(t)[:, None] * v * rx + np.sin(t)[:, None] * u * ry)
    front = centre + ring + nrm * depth / 2
    back = centre + ring - nrm * depth / 2
    P = np.concatenate([[centre + nrm * depth / 2], front, [centre - nrm * depth / 2], back])
    F = []
    for j in range(seg):
        j2 = (j + 1) % seg
        F.append([0, 1 + j, 1 + j2])
        F.append([seg + 1, seg + 2 + j2, seg + 2 + j])
        a, b, c, d = 1 + j, 1 + j2, seg + 2 + j, seg + 2 + j2
        F += [[a, c, b], [b, c, d]]
    F = np.array(F)
    nr = rig.vertex_normals(P, F)
    if (nr[1:seg + 1] @ nrm).mean() < 0:
        F = F[:, ::-1]
    luv = np.concatenate([[[0, 0]], np.stack([np.cos(t), np.sin(t)], 1), [[0, 0]], np.stack([np.cos(t), np.sin(t)], 1)])
    return P, F, luv


def smooth_loop(p, iters=3):
    for _ in range(iters):
        p = 0.25 * np.roll(p, 1, 0) + 0.5 * p + 0.25 * np.roll(p, -1, 0)
    return p


# -------------------------------------------------------------------------------------------------- measurements

def neck_loop(body, caster, y_front, y_back, clear, n=72):
    """A loop round the base of the neck, lying on the skin, lower at the front."""
    ny = body.joint('Neck')
    az = np.linspace(-np.pi, np.pi, n, endpoint=False)
    y = y_back + (y_front - y_back) * (0.5 + 0.5 * np.cos(az)) ** 1.6
    d = np.stack([np.sin(az), np.zeros(n), np.cos(az)], 1)
    org = np.stack([np.zeros(n), y, np.full(n, ny[2])], 1)
    r = caster.outer(org, d)
    p = org + d * (r + clear)[:, None]
    p = smooth_loop(p, 3)
    return body.push_out(p, clear), az


def wrist_caster(body, side):
    pre = 'Left' if side > 0 else 'Right'
    h = body.joint(pre + 'Hand')
    return hair.Caster(body, np.linalg.norm(body.centroid - h, axis=1) < 0.12)


def wrist_ring(body, caster, side, back, clear, n=40):
    pre = 'Left' if side > 0 else 'Right'
    h, f = body.joint(pre + 'Hand'), body.joint(pre + 'ForeArm')
    axis = unit(h - f)
    c = h - axis * back
    ref = unit(np.cross(axis, [0, 0, 1.0]))
    other = np.cross(axis, ref)
    t = np.linspace(0, 2 * np.pi, n, endpoint=False)
    d = np.cos(t)[:, None] * ref + np.sin(t)[:, None] * other
    r = caster.outer(c, d, far=0.12)
    r = np.where(np.isnan(r), np.nanmedian(r), r)
    p = c + d * (r + clear)[:, None]
    return smooth_loop(p, 2), c, axis


def ear_lobe(body, sex):
    P = body.pos
    ey = face.LANDMARKS[sex]['eye'][1]
    thr = 0.102 if sex == 'male' else 0.092
    m = (P[:, 0] > thr) & (P[:, 1] > ey - 0.08) & (P[:, 1] < ey + 0.03) & (P[:, 2] < 0.03)
    lobe = P[m][np.argmin(P[m, 1])]
    top = P[m][np.argmax(P[m, 1])]
    return lobe, top, P[m]


# -------------------------------------------------------------------------------------------------- items

def build_chain(body, sex):
    caster = hair.Caster(body)
    ny = body.joint('Neck')[1]
    if sex == 'male':
        loop, az = neck_loop(body, caster, ny - 0.050, ny - 0.034, 0.0035)
        r = 0.0021
    else:
        loop, az = neck_loop(body, caster, ny - 0.036, ny - 0.032, 0.0025)
        r = 0.0011
    P, F, L = sweep(loop, True, r, r, unit(loop - loop.mean(0)), seg=8)
    parts = [Part(P, F, kind=0, luv=L, weights=body.weights_at(P, F, 4))]
    if sex == 'female':
        # a small round pendant with a bail, hanging from the lowest point
        i = int(np.argmin(np.abs(az)))
        top = loop[i]
        _, bn, _, _, _ = body.closest(top[None])
        n = unit(bn[0] * [1, 0.35, 1])
        ctr = top + np.array([0, -0.009, 0]) + n * 0.0025
        ctr = body.push_out(ctr[None], 0.0075)[0]
        dp, df, dl = disc(ctr, n, [0, 1, 0], 0.0062, 0.0062, 0.0022)
        parts.append(Part(dp, df, kind=1, luv=dl * 0.0062, weights=body.weights_at(dp)))
        bail = np.array([top + n * 0.0005, (top + ctr) / 2 + n * 0.0012, ctr + np.array([0, 0.005, 0])])
        bp, bf, bl = sweep(bail, False, 0.0011, 0.0009, n, seg=6)
        parts.append(Part(bp, bf, kind=2, luv=bl, weights=body.weights_at(bp)))
    return parts, None


def chain_texels(sex):
    def fn(tx):
        K, L, P = tx.K, tx.LUV, tx.P
        s, t = L[..., 0], L[..., 1]
        link = 0.0032 if sex == 'male' else 0.0022
        ph = np.mod(s / link, 2.0)
        # alternating links: one seen face-on (a ring), the next edge-on (a bar)
        ring = np.where(ph < 1, np.abs(np.sin(np.pi * ph)), 0.6 + 0.4 * np.abs(np.sin(np.pi * ph)))
        shade = 0.8 * (0.55 + 0.55 * ring * (0.75 + 0.25 * np.cos(t)))
        height = 0.00025 * ring
        pend = K == 1
        rr = np.hypot(L[..., 0], L[..., 1]) / 0.0062
        shade = np.where(pend, 0.8 * (1.05 - 0.25 * smooth((rr - 0.78) / 0.08) * smooth((0.92 - rr) / 0.05) + 0.1 * (rr < 0.55)), shade)
        height = np.where(pend, 0.0004 * smooth((0.85 - rr) / 0.1), height)
        shade = np.where(K == 2, 0.85, shade)
        return {'shade': shade, 'height': height}
    return fn


def build_hoops(body, sex):
    lobe, top, ear = ear_lobe(body, sex)
    parts = []
    for side in (1, -1):
        lb = lobe * [side, 1, 1]
        rad = 0.0105
        ctr = lb + np.array([0.0035 * side, -rad + 0.0015, 0.002])
        t = np.linspace(0, 2 * np.pi, 40, endpoint=False)
        ring = ctr + np.stack([np.full(40, 0.0), np.cos(t) * rad, np.sin(t) * rad], 1)
        ring = ring + np.stack([np.sin(t) * 0.0, np.zeros(40), np.zeros(40)], 1)
        P, F, L = sweep(ring, True, 0.0013, 0.0013, np.repeat([[side, 0, 0]], 40, 0), seg=8)
        parts.append(Part(P, F, kind=0, luv=L, weights=body.rigid(len(P), 'Head')))
    return parts, None


def metal_texels(fn_extra=None):
    def fn(tx):
        K, L = tx.K, tx.LUV
        t = L[..., 1]
        shade = 0.8 * (0.85 + 0.25 * np.cos(t - 0.6) ** 2)
        return {'shade': shade, 'height': np.zeros(shade.shape)}
    return fn


def build_bangle(body, sex):
    caster = wrist_caster(body, 1)
    loop, c, axis = wrist_ring(body, caster, 1, 0.022, 0.0045)
    P, F, L = sweep(loop, True, 0.0032, 0.0016, unit(loop - c), seg=10)
    w = body.weights_at(P, F, 2)
    return [Part(P, F, kind=0, luv=L, weights=w)], None


def build_watch(body, sex):
    caster = wrist_caster(body, 1)
    loop, c, axis = wrist_ring(body, caster, 1, 0.024, 0.0022)
    P, F, L = sweep(loop, True, 0.0092, 0.0013, unit(loop - c), seg=12)
    parts = [Part(P, F, kind=0, luv=L, weights=body.weights_at(P, F, 2))]
    # the case on the back of the wrist (the outer side of the left arm in the rest pose)
    out = unit(np.array([1.0, 0.0, 0.0]) - axis * axis[0])
    d = unit(loop - c) @ out
    top = loop[int(np.argmax(d))]
    ctr = top + out * 0.0035
    cp, cf, cl = disc(ctr, out, axis, 0.0115, 0.0115, 0.0055, seg=32)
    parts.append(Part(cp, cf, kind=1, luv=cl * 0.0115, weights=body.weights_at(cp)))
    return parts, None


def watch_texels(tx):
    K, L = tx.K, tx.LUV
    s, t = L[..., 0], L[..., 1]
    shade = np.full(K.shape, 0.8)
    trim = np.zeros(K.shape)
    second = np.zeros(K.shape)
    height = np.zeros(K.shape)
    strap = K == 0
    # strap: leather grain, edge stitching, holes
    across = np.cos(t)
    edge = np.abs(np.sin(t)) > 0.8
    shade = np.where(strap, 0.8 * (0.9 + 0.06 * np.sin(s * 2500) * np.sin(t * 7)), shade)
    trim = np.where(strap & (np.abs(np.abs(across) - 0.82) < 0.05) & (np.mod(s / 0.003, 1) < 0.6), 0.5, trim)
    del edge
    case = K == 1
    rr = np.hypot(L[..., 0], L[..., 1]) / 0.0115
    bezel = case & (rr > 0.78)
    dial = case & (rr <= 0.78)
    trim = np.where(bezel, 1.0, trim)
    second = np.where(dial, 1.0, second)
    ang = np.arctan2(L[..., 1], L[..., 0])
    ticks = dial & (rr > 0.6) & (rr < 0.72) & (np.abs(np.mod(ang / (np.pi / 6) + 0.5, 1) - 0.5) < 0.08)
    hand1 = dial & (rr < 0.55) & (np.abs(np.sin(ang - 1.1)) * rr < 0.035) & (np.cos(ang - 1.1) > 0)
    hand2 = dial & (rr < 0.4) & (np.abs(np.sin(ang + 2.0)) * rr < 0.045) & (np.cos(ang + 2.0) > 0)
    shade = np.where(ticks | hand1 | hand2, 0.15, shade)
    height = np.where(bezel, 0.0005, height)
    return {'shade': shade, 'trim': trim, 'second': second, 'height': height}


# glasses --------------------------------------------------------------------------------------

def face_z(caster, x, y):
    org = np.stack([x, y, np.full(len(x), 0.0)], 1)
    return caster.outer(org, np.repeat([[0, 0, 1.0]], len(x), 0), far=0.3)


def lens_outline(shape, n=48):
    t = np.linspace(0, 2 * np.pi, n, endpoint=False)
    if shape == 'rect':
        # a rounded rectangle (squircle), a little wider at the top
        e = 4.0
        x = np.sign(np.cos(t)) * np.abs(np.cos(t)) ** (2 / e) * 0.0255
        y = np.sign(np.sin(t)) * np.abs(np.sin(t)) ** (2 / e) * 0.0165
        x = x * (1 + 0.05 * (y > 0))
    elif shape == 'round':
        x, y = np.cos(t) * 0.0215, np.sin(t) * 0.0205
    elif shape == 'aviator':
        x = np.cos(t) * 0.0265
        y = np.sin(t) * 0.021 - 0.004 * (np.sin(t) < 0) * np.abs(np.sin(t)) ** 1.5
        y = y + 0.003 * (np.sin(t) > 0)
    else:   # cat eye: the outer top corner sweeps up
        x, y = np.cos(t) * 0.0245, np.sin(t) * 0.0175
        ang = np.angle(np.exp(1j * (t - np.radians(35))))          # 0 at the outer top corner
        up = np.exp(-(ang / 0.75) ** 2)
        y = y + 0.0075 * up
        x = x + 0.0045 * up
        y = y - 0.002 * np.exp(-((np.angle(np.exp(1j * (t - np.radians(250))))) / 0.9) ** 2)
    return np.stack([x, y], 1), t


def build_glasses(body, sex, shape, lenses):
    caster = hair.Caster(body)
    L = face.LANDMARKS[sex]
    ex, ey = L['eye']
    zb = float(np.nanmax(face_z(caster, np.array([0.0, 0.01, -0.01]), np.full(3, ey + 0.004))))
    z0 = zb + 0.006
    parts = []
    ol, t = lens_outline(shape)
    hinge = {}
    for side in (1, -1):
        cx = side * (ex + 0.004)
        x = cx + ol[:, 0] * side
        y = ey + 0.002 + ol[:, 1]
        z = z0 - 2.6 * (x ** 2)
        fz = face_z(caster, x, y)
        z = np.maximum(z, np.where(np.isnan(fz), -1, fz + 0.007))
        rim = np.stack([x, y, z], 1)
        rim = smooth_loop(rim, 1)
        ctr = rim.mean(0)
        P, F, Lu = sweep(rim, True, 0.0017 if shape != 'round' else 0.0013, 0.0021, np.repeat([[0, 0, 1.0]], len(rim), 0), seg=8)
        parts.append(Part(P, F, kind=0, luv=Lu))
        if lenses:
            n = len(rim)
            lp = np.concatenate([[ctr + [0, 0, 0.0015]], rim])
            lf = np.array([[0, 1 + j, 1 + (j + 1) % n] for j in range(n)])
            nr = rig.vertex_normals(lp, lf)
            if nr[0, 2] < 0:
                lf = lf[:, ::-1]
            luv = np.concatenate([[[0, 0]], ol])
            parts.append(Part(lp, lf, kind=1, luv=luv))
        k = int(np.argmax(x * side))
        hinge[side] = rim[k] + np.array([0.0015 * side, 0.004, -0.002])
        if side == 1:
            inner_top = rim[int(np.argmax(-x * side + y * 0.6))]
        else:
            inner_top_r = rim[int(np.argmax(-x * side + y * 0.6))]
    # the bridge: an arch between the two rims
    a, b = inner_top_r, inner_top
    br = np.array([a + (b - a) * f + np.array([0, 0.004 * np.sin(np.pi * f), 0.002 * np.sin(np.pi * f)]) for f in np.linspace(0, 1, 9)])
    P, F, Lu = sweep(br, False, 0.0012, 0.0016, np.repeat([[0, 0, 1.0]], len(br), 0), seg=8)
    parts.append(Part(P, F, kind=0, luv=Lu))
    # the temples: back along the side of the head, over the ear root, then down behind the ear
    lobe, top, ear = ear_lobe(body, sex)
    ear_top = top[1]
    for side in (1, -1):
        h = hinge[side]
        zs = np.linspace(h[2], ear[:, 2].min() - 0.018, 26)
        pts = []
        for z in zs:
            f = smooth((h[2] - z) / (h[2] - ear[:, 2].max() + 1e-6))
            y = h[1] + (ear_top + 0.004 - h[1]) * f
            back = smooth((ear[:, 2].min() + 0.002 - z) / 0.016)
            y = y - 0.016 * back
            org = np.array([[0.0, y, z]])
            hit = caster.outer(org, np.array([[side * 1.0, 0, 0]]), far=0.3)[0]
            # over the ear itself the outermost hit is the ear: use the head under it (a little inside)
            if ear[:, 2].min() - 0.004 < z < ear[:, 2].max() + 0.004 and y < ear_top + 0.006:
                hit = min(hit, abs(top[0]) - 0.008)
            x = max(abs(h[0]) * (1 - f) + 0.0 * f, hit + 0.0035) * side
            pts.append([x, y, z])
        pts = np.array(pts)
        pts[0] = h
        for _ in range(2):
            pts[1:-1] = 0.25 * pts[:-2] + 0.5 * pts[1:-1] + 0.25 * pts[2:]
        P, F, Lu = sweep(pts, False, 0.0011, 0.0026, np.repeat([[0, 1.0, 0]], len(pts), 0), seg=8)
        parts.append(Part(P, F, kind=2, luv=Lu))
    for p in parts:
        p.weights = body.rigid(len(p.pos), 'Head')
    return parts, None


def glasses_texels(tx):
    K, L = tx.K, tx.LUV
    t = L[..., 1]
    shade = np.where(K == 1, 0.8, 0.8 * (0.88 + 0.22 * np.cos(t - 0.5) ** 4))
    second = (K == 1).astype(float)
    # lenses: a soft reflection band across the top
    lx, ly = L[..., 0], L[..., 1]
    refl = (K == 1) * smooth((ly - lx * 0.4 - 0.004) / 0.004) * smooth((0.012 - (ly - lx * 0.4)) / 0.004)
    shade = shade + 0.35 * refl
    return {'shade': shade, 'second': second, 'height': np.zeros(K.shape)}


# cap ------------------------------------------------------------------------------------------

BRIM = [(0, 0.046), (35, 0.043), (65, 0.033), (90, 0.024), (120, 0.008), (150, -0.014), (180, -0.024)]


def brim_y(C, az):
    k = np.array(BRIM)
    return C[1] + np.interp(np.degrees(np.abs(az)), k[:, 0], k[:, 1])


def build_cap(body, sex):
    caster = hair.Caster(body)
    C = hair.centre(body)
    n, R = 72, 16
    alpha = np.linspace(-np.pi, np.pi, n, endpoint=False)
    betas = np.radians(np.arange(2.0, 150.0, 1.5))
    D = hair.ray_dirs([0, 1, 0], alpha[:, None], betas[None, :])
    r = caster.outer(C, D.reshape(-1, 3)).reshape(n, len(betas))
    S = C + D * r[..., None]
    az = hair.azimuth(S, C)
    below = S[..., 1] < brim_y(C, az)
    bl = np.array([betas[max(int(np.argmax(b)), 1)] for b in below])
    v = np.arange(1, R + 1) / R
    B = bl[:, None] * v[None, :]
    D = hair.ray_dirs([0, 1, 0], alpha[:, None], B)
    r = caster.outer(C, D.reshape(-1, 3)).reshape(n, R)
    S = C + D * r[..., None]
    topd = np.array([[0, 1.0, 0]])
    top = C + topd[0] * caster.outer(C, topd)[0]
    # the crown stands off the scalp (room for flattened hair), a little more on top
    off = 0.010 + 0.006 * (1 - v)[None, :] ** 2
    dirs = unit(S - C)
    crown = S + dirs * off[..., None]
    crown_top = top + np.array([0, 0.016, 0])
    pos = [crown_top] + list(crown.transpose(1, 0, 2).reshape(-1, 3))
    idx = lambda j, k: 1 + (j - 1) * n + (k % n)    # noqa: E731
    F = [[0, idx(1, k), idx(1, k + 1)] for k in range(n)]
    for j in range(1, R):
        for k in range(n):
            a, b, c, d = idx(j, k), idx(j, k + 1), idx(j + 1, k), idx(j + 1, k + 1)
            F += [[a, c, b], [b, c, d]]
    P = np.array(pos)
    F = np.array(F)
    if (rig.vertex_normals(P, F) * unit(P - C)).sum(1).mean() < 0:
        F = F[:, ::-1]
    ang = np.concatenate([[0], np.tile(alpha, R)])
    vv = np.concatenate([[0], np.repeat(v, n)])
    Lc = np.stack([ang, vv], 1)
    P2, F2, N2, L2 = add_rim(P, F, rig.vertex_normals(P, F), Lc, depth=0.006)
    parts = [Part(P2, F2, kind=0, nrm=N2, luv=L2)]
    # the visor: a gently curved plate out from the front of the crown
    edge = crown[:, -1]
    eaz = hair.azimuth(edge, C)
    m = 15
    sel = np.argsort(np.abs(eaz))
    cols = np.sort(sel[np.abs(eaz[sel]) < np.radians(62)])
    cols = cols[np.argsort(eaz[cols])]
    rows = 9
    vp, vl = [], []
    for k in cols:
        a = eaz[k]
        length = 0.072 * np.cos(np.clip(a / np.radians(62), -1, 1) * np.pi / 2) ** 0.6
        dirh = unit(np.array([np.sin(a) * 0.55, 0, np.cos(a)]))
        for i in range(rows):
            f = i / (rows - 1)
            q = edge[k] + dirh * length * f + np.array([0, -0.010 * f - 0.010 * (np.sin(a) ** 2) * f, 0])
            vp.append(q)
            vl.append([a, f])
    vp = np.array(vp)
    vf = []
    nc = len(cols)
    for c in range(nc - 1):
        for i in range(rows - 1):
            a0, b0 = c * rows + i, (c + 1) * rows + i
            vf += [[a0, a0 + 1, b0], [b0, a0 + 1, b0 + 1]]
    vf = np.array(vf)
    vn = rig.vertex_normals(vp, vf)
    if vn[:, 1].mean() < 0:
        vf = vf[:, ::-1]
        vn = -vn
    vp2, vf2, vn2, vl2 = add_rim(vp, vf, vn, np.array(vl), depth=0.005)
    parts.append(Part(vp2, vf2, kind=1, nrm=vn2, luv=vl2))
    # the button on top
    bp, bf, bl = disc(crown_top + np.array([0, 0.002, 0]), [0, 1, 0], [0, 0, 1], 0.0075, 0.0075, 0.004, seg=20)
    parts.append(Part(bp, bf, kind=2, luv=bl))
    for p in parts:
        p.weights = body.rigid(len(p.pos), 'Head')
    return parts, None


def cap_texels(tx):
    K, L = tx.K, tx.LUV
    a, v = L[..., 0], L[..., 1]
    shade = np.full(K.shape, 0.8)
    trim = np.zeros(K.shape)
    height = np.zeros(K.shape)
    crown = K == 0
    # six panels: seams at +-30, +-90, +-150 degrees, with a stitch on each side
    seam_d = np.abs(np.mod(a - np.radians(30), np.radians(60)) - np.radians(30))
    seam = crown & (seam_d < 0.02)
    stitch = crown & (np.abs(seam_d - 0.05) < 0.012) & (np.mod(v / 0.05, 1) < 0.6) & (v > 0.12)
    height = np.where(seam, -0.0012, height)
    trim = np.where(stitch, 0.7, trim)
    # twill
    tw = np.sin((a * 0.11 + v * 0.13) * 2600)
    shade = np.where(crown, 0.8 * (0.94 + 0.04 * tw), shade)
    # visor: rows of stitching parallel to the front edge
    vis = K == 1
    f = v
    vst = vis & ((np.abs(f - 0.55) < 0.018) | (np.abs(f - 0.72) < 0.018) | (np.abs(f - 0.88) < 0.018)) & (np.mod(a / 0.03, 1) < 0.6)
    trim = np.where(vst, 0.7, trim)
    shade = np.where(vis, 0.8 * 0.96, shade)
    shade = np.where(K == 2, 0.8 * 0.92, shade)
    return {'shade': shade, 'trim': trim, 'height': height}
