"""Cargo pants and cargo shorts for the male body: the cargo pants of the earlier fitting study (v4: knee panels, side
cargo pockets with pointed flaps and a button, slanted front pockets, back pockets, belt loops, a waistband, a fly and
a back yoke, all stitched), made on the fixed male body.

The design was drawn in the source model's own units (Meshy's frame: centred, about 1.90 m tall); the body here is the
same model at 1.78 m, so the builder works in the source frame and maps the result back (OLD <-> NEW below)."""
import math

import numpy as np
import trimesh
from scipy.interpolate import PchipInterpolator

from itemkit import Part, smooth, unit, subdivide, taubin, submesh
import rig

# source frame -> body frame: new = (old - SHIFT) * SCALE (the male source GLB scaled to 1.78 m, feet on the floor). Since
# 2026-12-14 the male source is "Bald_Avatar_T-Pose" (also about 1.90 m tall in Meshy's frame, so the design keeps its size);
# the first male source was y -0.95171499..0.951083, x -0.59489..0.59455001.
SCALE = 1.78 / (0.950893 + 0.952036)
SHIFT = np.array([(-0.728776 + 0.728152) / 2, -0.952036, 0.0])

WAIST, XMAX = 0.18, 0.30
# the trousers end 1 cm below the shoe collar (they used to stop 4 mm above it: skin showed between hem and shoe)
LEN = {'pants': -0.836, 'shorts': -0.42}


def to_old(p):
    return p / SCALE + SHIFT


def to_new(p):
    return (p - SHIFT) * SCALE


def ridge(d, w):
    return np.exp(-(d / w) ** 2)


R = 0.10


def local(P):
    x, y, z = P[..., 0], P[..., 1], P[..., 2]
    sg = np.where(x >= 0, 1.0, -1.0)
    w = smooth((-0.02 - y) / 0.10)
    cx = sg * R * w
    a = np.arctan2((x - cx) * sg, z)
    return x, y, z, sg, a


def wrinkles(P, hem):
    x, y, z, sg, a = local(P)
    aa = np.abs(a)
    h = np.zeros(x.shape)
    win_f = smooth(1 - aa / np.radians(112))
    if hem < -0.6:
        for y0, sgn in [(-0.405, 1), (-0.445, -1), (-0.49, 1), (-0.54, -1)]:
            yc = y0 + 0.012 * np.cos(a) + 0.014 * (a / np.pi)
            h += 0.0042 * sgn * ridge(y - yc, 0.0095) * win_f
        win_b = smooth((aa - np.radians(100)) / np.radians(40))
        for y0, sgn in [(-0.41, 1), (-0.455, -1), (-0.50, 1)]:
            h += 0.0036 * sgn * ridge(y - (y0 + 0.01 * np.cos(a)), 0.009) * win_b
    win_s = smooth((aa - np.radians(135)) / np.radians(30))
    for y0, sgn in [(-0.115, 1), (-0.155, -1), (-0.19, 1)]:
        h += 0.0042 * sgn * ridge(y - (y0 - 0.02 * np.cos(a)), 0.011) * win_s
    vx, vy = np.abs(x), y + 0.055
    r = np.hypot(vx, vy)
    for i, phi in enumerate([-85, -62, -40, -18, 5]):
        dx, dy = math.cos(math.radians(phi)), math.sin(math.radians(phi))
        dl = np.abs(vx * dy - vy * dx)
        al = vx * dx + vy * dy
        h += 0.0030 * (1 if i % 2 == 0 else -1) * np.exp(-r / 0.17) * ridge(dl, 0.0085) * (al > 0) * smooth(r / 0.045)
    s_ = a * R
    h += smooth((y - (WAIST - 0.075)) / 0.04) * 0.0024 * np.sin(s_ / 0.0165 * 2 * np.pi)
    # gathered fabric at the hem
    if hem < -0.6:
        h += 0.0025 * np.sin(s_ / 0.012 * 2 * np.pi + y * 40) * smooth((hem + 0.06 - y) / 0.06)
    return h


def weave(P):
    x, y, z, sg, a = local(P)
    s_ = a * R
    return 0.5 * np.sin(2 * np.pi * (s_ + y) / 0.0034) + 0.5 * np.sin(2 * np.pi * (s_ - y) / 0.0034)


def lm(dist, half=0.0011, aa=0.0005):
    return np.clip((half + aa - dist) / aa, 0, 1)


def gate(coord, dash=0.0105, duty=0.64):
    return (np.mod(coord, dash) / dash < duty).astype(float)


def shell(body, hem):
    """The leg tubes and seat, from the body surface (source frame), with the v4 ease profile."""
    sh_bot, sh_top = hem - 0.008, WAIST + 0.014
    old = to_old(body.pos)
    cen = old[body.tri].mean(1)
    sel = (cen[:, 1] <= sh_top + 0.05) & (cen[:, 1] >= sh_bot - 0.05) & (np.abs(cen[:, 0]) < XMAX)
    V, F, used = submesh(old, body.tri, sel)
    V = taubin(V, F, 40)
    vn = rig.vertex_normals(V, F)
    _, bn, _, _, _ = body.closest(to_new(V))
    if (vn * bn).sum(1).mean() < 0:
        F = F[:, ::-1]
        vn = -vn
    if hem < -0.6:
        prof = PchipInterpolator([-0.9, -0.82, -0.76, -0.65, -0.45, -0.2, 0.0, 0.10, 0.18, 0.3],
                                 [0.012, 0.013, 0.016, 0.019, 0.022, 0.021, 0.018, 0.014, 0.010, 0.010])
    else:
        prof = PchipInterpolator([-0.5, -0.42, -0.36, -0.2, 0.0, 0.10, 0.18, 0.3],
                                 [0.024, 0.026, 0.026, 0.024, 0.019, 0.015, 0.010, 0.010])
    y = V[:, 1]
    d = prof(y)
    sx = np.where(V[:, 0] >= 0, 1.0, -1.0)
    ang = np.arctan2(V[:, 2], V[:, 0] - sx * 0.10)
    cuffw = (1 - smooth((y - hem) / 0.14)) * (1.0 if hem < -0.6 else 0.0)
    d = d + cuffw * (0.003 * np.sin(y * 85 + ang * 2.0) + 0.0025 * np.sin(ang * 7 + y * 20)) \
        + 0.0012 * (np.sin(9 * V[:, 0] + 11 * y) + np.sin(13 * y + 7 * V[:, 2])) * smooth((y - hem) / 0.2) \
        + 0.004 * smooth((y - (WAIST - 0.04)) / 0.03)
    if hem < -0.6:
        # the hem falls over the shoe: a little looser at the bottom and more over the tongue and laces at the front
        low = 1 - smooth((y - hem) / 0.06)
        front = smooth((np.sin(ang) - 0.2) / 0.6)
        d = d + low * (0.003 + 0.009 * front)
    # the crotch and the inner thighs: little ease there (offsetting along those normals would hang the crotch down)
    down = smooth((-vn[:, 1] - 0.2) / 0.5)
    inner = smooth((0.07 - np.abs(V[:, 0])) / 0.05) * smooth((y + 0.16) / 0.12) * smooth((0.08 - y) / 0.06)
    d = d * (1 - 0.75 * np.maximum(down, inner))
    P = V + vn * d[:, None]
    P = to_old(body.push_out(to_new(P), 0.005 * SCALE))
    m = trimesh.Trimesh(P, F, process=False)
    m = trimesh.intersections.slice_mesh_plane(m, plane_normal=[0, 1, 0], plane_origin=[0, sh_bot, 0], cap=False)
    m = trimesh.intersections.slice_mesh_plane(m, plane_normal=[0, -1, 0], plane_origin=[0, sh_top, 0], cap=False)
    P, F = np.array(m.vertices), np.array(m.faces)
    return P, F


def grid_patch(shell_mesh, shell_n, c, n, xy_fn, hfn, nx, ny, lift=0.0025):
    n = unit(n)
    up = unit(np.array([0, 1.0, 0]) - n * n[1])
    r = unit(np.cross(up, n))
    us, vs = np.linspace(-1, 1, nx), np.linspace(-1, 1, ny)
    U, Vv = np.meshgrid(us, vs)
    X, Yl = xy_fn(U, Vv)
    q = c + r * X[..., None] + up * Yl[..., None]
    cp, _, tri = trimesh.proximity.closest_point(shell_mesh, q.reshape(-1, 3))
    bary = trimesh.triangles.points_to_barycentric(shell_mesh.triangles[tri], cp)
    nn = unit((shell_n[shell_mesh.faces[tri]] * bary[..., None]).sum(1))
    h = hfn(U, Vv, X, Yl).reshape(-1)
    pts = cp + nn * (h[:, None] + lift)
    faces = []
    for j in range(ny - 1):
        for i in range(nx - 1):
            a0 = j * nx + i
            faces += [[a0, a0 + 1, a0 + nx], [a0 + 1, a0 + nx + 1, a0 + nx]]
    faces = np.array(faces)
    # outward winding
    fn = np.cross(pts[faces[:, 1]] - pts[faces[:, 0]], pts[faces[:, 2]] - pts[faces[:, 0]])
    if (fn @ n).mean() < 0:
        faces = faces[:, ::-1]
    luv = np.stack([X.reshape(-1), Yl.reshape(-1)], 1)
    # close the patch: a thin side wall down to the shell (so it reads as sewn-on cloth, not a floating sheet)
    ring = [j * nx for j in range(ny)][::-1] + list(range(nx)) + [j * nx + nx - 1 for j in range(ny)] + [(ny - 1) * nx + i for i in range(nx)][::-1]
    ring = list(dict.fromkeys(ring))
    base = len(pts)
    wall = pts[ring] - nn[ring] * (h[ring][:, None] + lift * 0.6)
    pts = np.concatenate([pts, wall])
    luv = np.concatenate([luv, luv[ring]])
    nn = np.concatenate([nn, nn[ring]])
    wf = []
    k = len(ring)
    for i in range(k):
        a, b = ring[i], ring[(i + 1) % k]
        a2, b2 = base + i, base + (i + 1) % k
        wf += [[a, b2, b], [a, a2, b2]]
    wf = np.array(wf)
    fn = np.cross(pts[wf[:, 1]] - pts[wf[:, 0]], pts[wf[:, 2]] - pts[wf[:, 0]])
    mid = pts[wf].mean(1) - pts[:base].mean(0)
    if (fn * mid).sum(1).mean() < 0:
        wf = wf[:, ::-1]
    return pts, np.concatenate([faces, wf]), luv, r, up, n


def cylinder(c, axis, radius, length, seg=20):
    axis = unit(axis)
    a = unit(np.cross(axis, [0, 1.0, 0]) if abs(axis[1]) < 0.9 else np.cross(axis, [1.0, 0, 0]))
    b = np.cross(axis, a)
    t = np.linspace(0, 2 * np.pi, seg, endpoint=False)
    ring = np.cos(t)[:, None] * a + np.sin(t)[:, None] * b
    # a slightly domed button: rim, face and centre
    pts = [c + ring * radius, c + ring * radius + axis * length, c + ring * radius * 0.7 + axis * length * 1.25, c + axis * length * 1.35]
    P = np.concatenate([pts[0], pts[1], pts[2], pts[3][None]])
    F = []
    for i in range(seg):
        j = (i + 1) % seg
        F += [[i, j, seg + j], [i, seg + j, seg + i]]
        F += [[seg + i, seg + j, 2 * seg + j], [seg + i, 2 * seg + j, 2 * seg + i]]
        F += [[2 * seg + i, 2 * seg + j, 3 * seg]]
    F = np.array(F)
    fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
    if (fn * (P[F].mean(1) - c)).sum(1).mean() < 0:
        F = F[:, ::-1]
    return P, F


def box(c, r, u, n, s):
    corners = np.array([[i, j, k] for i in (-1, 1) for j in (-1, 1) for k in (0, 1)], float)
    P = c + (corners[:, :1] * s[0] / 2) * r + (corners[:, 1:2] * s[1] / 2) * u + (corners[:, 2:] * s[2]) * n
    F = np.array([[0, 2, 6], [0, 6, 4], [1, 5, 7], [1, 7, 3], [0, 1, 3], [0, 3, 2], [4, 6, 7], [4, 7, 5], [0, 4, 5], [0, 5, 1], [2, 3, 7], [2, 7, 6]])
    fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
    flip = (fn * (P[F].mean(1) - P.mean(0))).sum(1) < 0
    F[flip] = F[flip][:, ::-1]
    return P, F


def build(body, variant='pants'):
    hem = LEN[variant]
    P, F = shell(body, hem)
    sm = trimesh.Trimesh(P, F, process=False)
    sn = rig.vertex_normals(P, F)
    parts = [Part(P, F, kind=0, nrm=sn)]

    def surf_leg(y0, side, theta, wy=0.02):
        mk = (np.abs(P[:, 1] - y0) < wy) & (np.sign(P[:, 0]) == side)
        ii = np.where(mk)[0]
        c = P[ii].mean(0)
        dr = np.array([side * np.sin(theta), np.cos(theta)])
        sc = (P[ii, 0] - c[0]) * dr[0] + (P[ii, 2] - c[2]) * dr[1]
        jj = ii[np.argsort(-sc)][:8]
        return P[jj].mean(0), unit(sn[jj].mean(0))

    def surf_ang(y0, theta, wy=0.012):
        ii = np.where(np.abs(P[:, 1] - y0) < wy)[0]
        cx, cz = P[ii, 0].mean(), P[ii, 2].mean()
        dr = np.array([np.sin(theta), np.cos(theta)])
        sc = (P[ii, 0] - cx) * dr[0] + (P[ii, 2] - cz) * dr[1]
        jj = ii[np.argsort(-sc)][:6]
        return P[jj].mean(0), unit(sn[jj].mean(0))

    PW, PH, PD = 0.105, 0.125, 0.020
    if variant == 'shorts':
        PH = 0.105

    def hmain(U, Vv, X, Yl, w=PW, h=PH, d=PD):
        x = np.clip(X / (w / 2), -1, 1)
        yy = np.clip(Yl / (h / 2), -1, 1)
        f = np.sqrt(np.clip(1 - np.abs(x) ** 6, 0, 1)) * np.sqrt(np.clip(1 - np.abs(yy) ** 6, 0, 1))
        return d * f * (0.38 + 0.62 * (1 - (yy + 1) / 2) ** 0.8)
    pocket_y = -0.30 if variant == 'pants' else -0.27
    for side in (1, -1):
        c0, n0 = surf_leg(pocket_y, side, math.radians(68))
        n0 = unit(np.array([n0[0], 0.0, n0[2]]))
        pts, fc, luv, r_, u_, n_ = grid_patch(sm, sn, c0, n0, lambda U, V: (U * PW / 2, V * PH / 2), hmain, 15, 17)
        parts.append(Part(pts, fc, kind=1, luv=luv))
        FH, ftop = 0.052, PH / 2 + 0.004

        def fxy(U, V, FH=FH, ftop=ftop):
            yb = (ftop - FH) + np.abs(U) * 0.014
            return U * PW / 2, yb + (V + 1) / 2 * (ftop - yb)

        def fh(U, V, X, Yl):
            return hmain(U, V, X, Yl) + 0.0045 + 0.003 * np.sqrt(np.clip(1 - np.abs(U) ** 6, 0, 1))
        pts2, fc2, luv2, r2, u2, n2 = grid_patch(sm, sn, c0, n0, fxy, fh, 17, 9)
        parts.append(Part(pts2, fc2, kind=2, luv=luv2))
        # button on the flap tip
        k = 2 * 17 + 17 // 2
        bp = pts2[k]
        bnrm = unit(n0)
        bP, bF = cylinder(bp + bnrm * 0.001, bnrm, 0.0085, 0.0035)
        parts.append(Part(bP, bF, kind=4))
    for th in (math.radians(158), math.radians(-158)):
        c0, n0 = surf_ang(0.045, th)
        BW, BH = 0.085, 0.09

        def bxy(U, V):
            yb = -BH / 2 + (1 - np.abs(U)) * (-0.012)
            return U * BW / 2, yb + (V + 1) / 2 * (BH / 2 - yb)

        def bh(U, V, X, Yl):
            return 0.0045 * np.sqrt(np.clip(1 - np.abs(U) ** 6, 0, 1)) * np.sqrt(np.clip(1 - np.abs(V) ** 6, 0, 1))
        pts3, fc3, luv3, _, _, _ = grid_patch(sm, sn, c0, n0, bxy, bh, 13, 13)
        parts.append(Part(pts3, fc3, kind=3, luv=luv3))
    for deg in (28, -28, 90, -90, 145, -145, 180):
        p, n = surf_ang(WAIST - 0.026, math.radians(deg))
        n_ = unit(n)
        up_ = unit(np.array([0, 1.0, 0]) - n_ * n_[1])
        r_ = unit(np.cross(up_, n_))
        bP, bF = box(p + n_ * 0.0005, r_, up_, n_, [0.014, 0.058, 0.0045])
        parts.append(Part(bP, bF, kind=5, luv=np.zeros((len(bP), 2)), smooth_normals=False))
    p, n = surf_ang(WAIST - 0.020, 0.0)
    bP, bF = cylinder(p + unit(n) * 0.001, unit(n), 0.011, 0.0035)
    parts.append(Part(bP, bF, kind=4))
    # into the body frame: positions (normals are unchanged by the uniform scale)
    for pt in parts:
        pt.old = pt.pos
        pt.pos = to_new(pt.pos)
        pt.layout_scale = 1.0
    hidden_old = to_old(body.centroid)
    hidden = (hidden_old[:, 1] <= WAIST + 0.004) & (hidden_old[:, 1] >= hem + 0.006) & (np.abs(hidden_old[:, 0]) < XMAX)
    return parts, hidden


def texels(tx, hem, variant):
    """Shading, stitches (trim) and height of every texel; texel positions are mapped back to the source frame."""
    P = to_old(tx.P)
    K, LUV = tx.K, tx.LUV
    size = K.shape[0]
    shade = np.full((size, size), 0.8)
    trim = np.zeros((size, size))
    second = np.zeros((size, size))
    height = np.zeros((size, size))
    sh = K == 0
    x, y, z, sg, a = local(P)
    s_ = a * R
    wv = weave(P)
    wr = wrinkles(P, hem)
    height = np.where(sh, wr + 0.00022 * wv, height)
    bright = 1 + 0.05 * wv + 0.02 * (np.random.RandomState(1).rand(size, size) - 0.5)
    bright *= 1 + 0.5 * np.clip(wr / 0.0045, -1, 0.25) * 0.18
    bright *= np.where(y > WAIST - 0.040, 1.05, 1.0)
    if variant == 'pants':
        bright *= np.where(y < hem + 0.050, 1 + 0.09 * np.sin(s_ / 0.0058 * 2 * np.pi), 1.0)
    stitch = np.zeros((size, size))
    groove = np.zeros((size, size))

    def vseam(a0deg, ya, yb, offs=(0.0,)):
        nonlocal stitch, groove
        dd = np.abs(a - math.radians(a0deg)) * R
        inside = ((y > ya) & (y < yb)).astype(float)
        for o in offs:
            stitch = np.maximum(stitch, lm(np.abs(dd - o)) * gate(y) * inside)
        groove = np.maximum(groove, lm(dd, 0.0007, 0.0006) * inside)

    def hline(y0, amask=1.0, offs=(0.0,), groove_on=True):
        nonlocal stitch, groove
        for o in offs:
            stitch = np.maximum(stitch, lm(np.abs(y - y0 - o)) * gate(s_) * amask)
        if groove_on:
            groove = np.maximum(groove, lm(np.abs(y - y0), 0.0007, 0.0006) * amask)
    vseam(100, hem, WAIST - 0.04, offs=(-0.0035, 0.0035))
    vseam(-90, hem, -0.07, offs=(-0.0035, 0.0035))
    front = (np.abs(a) < math.radians(105)).astype(float)
    if variant == 'pants':
        vseam(38, hem + 0.062, -0.075)
        hline(-0.40, front)
        hline(-0.565, front)
    if variant == 'pants':
        hline(hem + 0.052, 1.0, offs=(0.0, 0.0072), groove_on=False)
    else:
        hline(hem + 0.022, 1.0, offs=(0.0, 0.006), groove_on=False)
    hline(WAIST + 0.006, 1.0, offs=(0.0, -0.005), groove_on=False)
    hline(WAIST - 0.040, 1.0, offs=(0.0, -0.005))
    back = ((z < 0) & (np.abs(x) < 0.22)).astype(float)
    yl = 0.105 - 0.045 * np.maximum(0, 1 - np.abs(x) / 0.19)
    for o in (0.0, -0.005):
        stitch = np.maximum(stitch, lm(np.abs(y - yl - o)) * gate(x) * back)
    groove = np.maximum(groove, lm(np.abs(y - yl), 0.0007, 0.0006) * back)
    fr = (z > 0).astype(float)
    xf = np.where(y >= 0.02, 0.018, 0.018 * np.clip(1 - ((0.02 - y) / 0.075) ** 2, 0, 1))
    inf = ((y > -0.055) & (y < WAIST - 0.040)).astype(float) * fr * (x > 0)
    stitch = np.maximum(stitch, lm(np.abs(x - xf)) * gate(y) * inf)
    groove = np.maximum(groove, lm(np.abs(x - xf), 0.0007, 0.0006) * inf)
    cf = ((y > -0.06) & (y < 0.02)).astype(float) * fr
    groove = np.maximum(groove, lm(np.abs(x), 0.0006, 0.0006) * cf)
    tt = np.linspace(0, 1, 70)
    fsel = (z > 0) & (y > -0.09) & (y < WAIST - 0.03) & (np.abs(x) < 0.22) & sh
    for sd in (1, -1):
        cx_, cy_ = sd * (0.085 + 0.075 * tt ** 1.2), 0.17 - 0.22 * tt
        dmin = np.full(fsel.sum(), 9.0)
        xs, ys = x[fsel], y[fsel]
        for px_, py_ in zip(cx_, cy_):
            dmin = np.minimum(dmin, np.hypot(xs - px_, ys - py_))
        m1 = np.zeros((size, size))
        m1[fsel] = lm(dmin) * gate(np.hypot(xs - sd * 0.085, ys - 0.17))
        stitch = np.maximum(stitch, m1)
        g2 = np.zeros((size, size))
        g2[fsel] = lm(dmin, 0.0007, 0.0006)
        groove = np.maximum(groove, g2)
    bright *= 1 - 0.28 * groove
    height = np.where(sh, height - 0.0006 * groove, height)
    shade = np.where(sh, 0.8 * bright, shade)
    trim = np.where(sh, stitch, trim)
    # patches: local metric coordinates (X, Y) in metres
    X, Y = LUV[..., 0], LUV[..., 1]
    for kind, (W_, H_, top_line) in {1: (0.105, 0.125 if variant == 'pants' else 0.105, True), 2: (0.113, 0.052, False), 3: (0.085, 0.09, True)}.items():
        m = K == kind
        if not m.any():
            continue
        if kind == 2:
            Yc = Y - (0.125 / 2 + 0.004 - 0.052 / 2 if variant == 'pants' else 0.105 / 2 + 0.004 - 0.052 / 2)
        else:
            Yc = Y
        wvp = 0.5 * np.sin(2 * np.pi * (X + Yc) / 0.0034) + 0.5 * np.sin(2 * np.pi * (X - Yc) / 0.0034)
        dl, dr_, db, dt = X + W_ / 2, W_ / 2 - X, Yc + H_ / 2, H_ / 2 - Yc
        ins = 0.009
        inside = (dl > ins - 0.002) & (dr_ > ins - 0.002) & (db > ins - 0.002) & (dt > ins - 0.002)
        L = lambda d: np.clip((0.0011 + 0.0005 - np.abs(d)) / 0.0005, 0, 1)
        g = lambda c: (np.mod(c, 0.0105) / 0.0105 < 0.64)
        st = np.maximum.reduce([L(dl - ins) * g(Yc) * inside, L(dr_ - ins) * g(Yc) * inside, L(db - ins) * g(X) * inside, L(dt - ins) * g(X) * inside])
        if top_line:
            st = np.maximum(st, L(dt - 0.021) * g(X) * (dl > ins) * (dr_ > ins))
        edge = smooth(np.minimum.reduce([dl, dr_, db, dt]) / 0.004)
        shade = np.where(m, 0.8 * (1 + 0.05 * wvp) * (0.9 + 0.1 * edge), shade)
        trim = np.where(m, st, trim)
        height = np.where(m, 0.00022 * wvp - 0.0004 * st, height)
    m = K == 5   # belt loops
    shade = np.where(m, 0.82, shade)
    m = K == 4   # buttons: second colour, a ring on the face
    rr = np.linalg.norm(tx.LUV, axis=-1)
    shade = np.where(m, 0.85, shade)
    second = np.where(m, 1.0, second)
    return {'shade': shade, 'trim': trim, 'second': second, 'height': height}
