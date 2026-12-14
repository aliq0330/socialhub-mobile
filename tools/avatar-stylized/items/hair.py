"""Hair for the stylized bodies: men and women have their own styles.

Every style is a shell over the scalp, cast from the head centre: columns run from a pole (the crown, or the bun for
the bun style) down to the hairline, then, for longer styles, on down as a falling curtain that never goes into the
head, the neck or the back. Strands, clumps and partings are baked into the detail and normal maps; the colour is the
hair colour the person picks (a tint of the map)."""
import numpy as np
import trimesh

import itemkit
from itemkit import Part, smooth, unit, submesh, add_rim, taubin
import ears
import face
import rig
import texture as T

N_COL = 96

# The hairline: height above the head centre (metres) by azimuth (degrees, 0 = the face, 180 = the nape).
# The man's has a temple recess and sideburns down to the middle of the ear; the woman's is rounder and comes lower in front of
# the ear. Over the ear (male azimuth 88-115 degrees, its top 1.1-1.6 cm under the centre; female 80-101, 1.8 cm under) both
# arch up to just under the centre, so the hair clears the ear by 7-10 mm instead of lying on its rim (the owner's phone
# checks, 2026-12-14); behind the ear the man's line follows the ear's back down, then sweeps to the nape.
HAIRLINE = {
    'male': [(0, 0.057), (25, 0.053), (45, 0.042), (60, 0.030), (70, 0.008), (76, -0.020), (80, -0.036), (84, -0.032),
             (88, -0.013), (92, -0.006), (100, -0.004), (110, -0.005), (115, -0.010), (121, -0.015), (126, -0.023),
             (131, -0.050), (135, -0.078), (143, -0.094), (160, -0.103), (180, -0.106)],
    'female': [(0, 0.052), (25, 0.049), (45, 0.040), (60, 0.026), (72, 0.002), (78, -0.016), (83, -0.006), (88, 0.000),
               (104, 0.000), (110, -0.008), (116, -0.038), (136, -0.066), (158, -0.086), (180, -0.092)],
}
# From the face landmarks (absolute heights): the top of the brows (peak + 5 mm) and the chin. The woman's long and bob
# styles end at heights given relative to the chin (they were drawn on the first female body, chin 1.403 m).
BROW_TOP = {s: face.LANDMARKS[s]['brow'][1][1] + 0.005 for s in ('male', 'female')}
CHIN = {s: face.LANDMARKS[s]['chin'] for s in ('male', 'female')}


def centre(body):
    return body.joint('Head') + np.array([0.0, 0.035, 0.0])


def azimuth(P, C):
    """World azimuth round the vertical axis through C, in radians (0 = front, + towards +x)."""
    return np.arctan2(P[..., 0] - C[0], P[..., 2] - C[2])


def hairline_y(sex, C, az):
    k = np.array(HAIRLINE[sex])
    return C[1] + np.interp(np.degrees(np.abs(az)), k[:, 0], k[:, 1])


class Caster:
    """Rays against the upper body (from outside, so the first hit is the outermost surface)."""

    def __init__(self, body, keep=None):
        if keep is None:
            keep = body.centroid[:, 1] > body.joint('Spine1')[1]
        P, F, _ = submesh(body.pos, body.tri, keep)
        self.mesh = trimesh.Trimesh(P, F, process=False)

    def outer(self, origins, dirs, far=0.45):
        origins = np.broadcast_to(origins, dirs.shape)
        o = origins + dirs * far
        d = np.full(len(dirs), np.nan)
        for a in range(0, len(dirs), 400):
            sl = slice(a, a + 400)
            loc, ri, _ = self.mesh.ray.intersects_location(o[sl], -dirs[sl], multiple_hits=False)
            if len(ri) == 0:
                continue
            d[a + ri] = far - np.linalg.norm(loc - o[sl][ri], axis=1)
        return d


def frame(pole):
    p = unit(pole)
    ref = np.array([0.0, 0.0, 1.0]) if abs(p[2]) < 0.9 else np.array([0.0, 1.0, 0.0])
    e1 = unit(ref - p * (ref @ p))
    e2 = np.cross(p, e1)
    return p, e1, e2


def ray_dirs(pole, alpha, beta):
    p, e1, e2 = frame(pole)
    a, b = np.broadcast_arrays(alpha, beta)
    return (np.cos(b)[..., None] * p + np.sin(b)[..., None] * (np.cos(a)[..., None] * e1 + np.sin(a)[..., None] * e2))


class Style:
    """What makes a style: its pole, thickness over the cap, where its curtain ends, and how it flares."""

    def __init__(self, name, pole=(0, 1, 0), thick=None, drop=None, flare=0.0, clear_low=0.018, rows=18, drop_rows=0,
                 line_shift=None):
        self.name, self.pole = name, np.array(pole, float)
        self.thick = thick or (lambda az, v, P: np.full(len(v), 0.006))
        self.drop = drop                  # drop(az) -> absolute y where the curtain ends (nan: no curtain)
        self.flare, self.clear_low = flare, clear_low
        self.rows, self.drop_rows = rows, drop_rows
        self.line_shift = line_shift      # line_shift(az) -> metres added to the hairline height


class Earless(itemkit.Body):
    """The body without its ears, for a curtain of hair that falls past them (the ears are hidden under it): cast against and
    pushed out of the whole body, a bob or long hair bulged round each ear (2026-12-14)."""

    def __init__(self, body, ear_tri):
        self.sex, self.names, self.sk = body.sex, body.names, body.sk
        P, F, _ = submesh(body.pos, body.tri, ~ear_tri)
        # the holes the ears leave are closed (flat): at an open rim the push-out took points over the hole for inside the head
        P, F = list(P), [F]
        directed = {(int(f[i]), int(f[(i + 1) % 3])) for f in F[0] for i in range(3)}
        for loop in itemkit.boundary_loops(F[0]):
            c = len(P)
            P.append(np.mean([P[v] for v in loop], 0))
            k = len(loop)
            fan = []
            for i in range(k):
                a, b = int(loop[i]), int(loop[(i + 1) % k])
                fan.append([b, a, c] if (a, b) in directed else [a, b, c])
            F.append(np.array(fan))
        P, F = np.array(P), np.concatenate(F)
        self.pos, self.tri = P, F
        self.nrm = rig.vertex_normals(P, F)
        self.surf = T.Surface(P, np.zeros((len(P), 2)), F)
        self.centroid = P[F].mean(1)
        self._body = body

    def joint(self, name):
        return self._body.joint(name)

    def closest(self, q):
        t, b, dist = self.surf.closest(q)
        p = (self.pos[self.tri[t]] * b[..., None]).sum(1)
        n = unit((self.nrm[self.tri[t]] * b[..., None]).sum(1))
        return p, n, t, b, dist


def ear_triangles(body):
    """The body triangles of the ears: in an ear's zone and standing out of the head."""
    z = ears.ZONE[body.sex]
    side = (np.abs(body.pos[body.tri][..., 0]) > z['x']).all(1)
    return (ears.zone(body.centroid, body.sex) > 0.3) & side


def build_shell(body, sex, st, caster):
    C = centre(body)
    n = N_COL
    alpha = np.linspace(0, 2 * np.pi, n, endpoint=False)
    # 1. find the hairline along every column
    betas = np.radians(np.arange(2.0, 175.0, 1.5))
    D = ray_dirs(st.pole, alpha[:, None], betas[None, :])
    r = caster.outer(C, D.reshape(-1, 3)).reshape(n, len(betas))
    S = C + D * r[..., None]
    az = azimuth(S, C)
    line = hairline_y(sex, C, az)
    if st.line_shift is not None:
        line = line + st.line_shift(az)
    below = (S[..., 1] < line) | np.isnan(r)
    beta_line = np.zeros(n)
    for k in range(n):
        j = int(np.argmax(below[k])) if below[k].any() else len(betas) - 1
        j = max(j, 1)
        f0, f1 = S[k, j - 1, 1] - line[k, j - 1], S[k, j, 1] - line[k, j]
        t = np.clip(f0 / max(f0 - f1, 1e-9), 0, 1) if np.isfinite(f1) else 0.0
        beta_line[k] = betas[j - 1] + (betas[j] - betas[j - 1]) * t
    # 2. the cap: rows from the pole to the hairline
    R = st.rows
    v = (np.arange(1, R + 1) / R)
    B = beta_line[:, None] * v[None, :] ** 0.92
    D = ray_dirs(st.pole, alpha[:, None], B)
    r = caster.outer(C, D.reshape(-1, 3)).reshape(n, R)
    r = np.where(np.isnan(r), np.nanmedian(r), r)
    S = C + D * r[..., None]
    top_d = ray_dirs(st.pole, 0.0, 0.0).reshape(1, 3)
    top_r = caster.outer(C, top_d)[0]
    pole_pt = C + top_d[0] * top_r
    Ssurf = np.concatenate([pole_pt[None], S.transpose(1, 0, 2).reshape(-1, 3)])   # row-major: idx(j, k)
    _, bn, _, _, _ = body.closest(Ssurf)
    vv = np.concatenate([[0.0], np.repeat(v[:, None], n, 1).ravel()])
    out_dir = unit(bn + unit(Ssurf - C))
    thick = st.thick(azimuth(Ssurf, C), vv, Ssurf)
    # where no curtain goes on, the hair thins out to its edge (a cut edge as thick as the cap read as a helmet)
    az_s = azimuth(Ssurf, C)
    curtain = np.isfinite(st.drop(az_s)) if st.drop is not None else np.zeros(len(vv), bool)
    thick = thick * np.where(curtain, 1.0, 0.3 + 0.7 * smooth((1.0 - vv) / 0.16))
    cap = Ssurf + out_dir * thick[:, None]
    idx = lambda j, k: 1 + (j - 1) * n + (k % n)     # noqa: E731
    F = []
    for k in range(n):
        F.append([0, idx(1, k), idx(1, k + 1)])
    for j in range(1, R):
        for k in range(n):
            a, b, c, d = idx(j, k), idx(j, k + 1), idx(j + 1, k), idx(j + 1, k + 1)
            F += [[a, c, b], [b, c, d]]
    pos = list(cap)
    s_arc = np.zeros(len(cap))
    for k in range(n):
        prev = cap[0]
        acc = 0.0
        for j in range(1, R + 1):
            q = cap[idx(j, k)]
            acc += np.linalg.norm(q - prev)
            s_arc[idx(j, k)] = acc
            prev = q
    luv = [np.stack([s_arc, vv], 1)]
    # 3. the curtain: straight down from the hairline, outside the head, the neck and the back
    if st.drop is not None and st.drop_rows:
        M = st.drop_rows
        edge = np.array([cap[idx(R, k)] for k in range(n)])
        eaz = azimuth(edge, C)
        yend = st.drop(eaz)
        has = np.isfinite(yend) & (yend < edge[:, 1] - 0.004)
        base = len(pos)
        dmap = {}
        for k in np.nonzero(has)[0]:
            ys = edge[k, 1] + (yend[k] - edge[k, 1]) * np.arange(1, M + 1) / M
            dirh = np.array([np.sin(eaz[k]), 0.0, np.cos(eaz[k])])
            org = np.stack([np.full(M, C[0]), ys, np.full(M, C[2])], 1)
            hit = caster.outer(org, np.repeat(dirh[None], M, 0))
            rad0 = np.hypot(edge[k, 0] - C[0], edge[k, 2] - C[2])
            edge_th = thick[idx(R, k)]
            rad = rad0
            acc = s_arc[idx(R, k)]
            prev = edge[k]
            for i in range(M):
                low = smooth((CHIN[sex] + 0.02 - ys[i]) / 0.05)
                clear = edge_th + (max(st.clear_low, edge_th) - edge_th) * low
                want = (hit[i] if np.isfinite(hit[i]) else 0.0) + clear
                rad = max(rad, want) + st.flare * (i + 1) / M / M
                q = np.array([C[0] + rad * dirh[0], ys[i], C[2] + rad * dirh[2]])
                acc += np.linalg.norm(q - prev)
                prev = q
                dmap[(i, k)] = len(pos)
                pos.append(q)
                luv.append(np.array([[acc, 1.0 + (i + 1) / M]]))
        for k in range(n):
            k2 = (k + 1) % n
            if not (has[k] and has[k2]):
                continue
            for i in range(-1, M - 1):
                a = idx(R, k) if i < 0 else dmap[(i, k)]
                b = idx(R, k2) if i < 0 else dmap[(i, k2)]
                c, d = dmap[(i + 1, k)], dmap[(i + 1, k2)]
                F += [[a, c, b], [b, c, d]]
        del base
    P = np.array(pos)
    F = np.array(F)
    L = np.concatenate([l if l.ndim == 2 else l[None] for l in luv])
    used = np.unique(F)
    remap = -np.ones(len(P), int)
    remap[used] = np.arange(len(used))
    P, F, L = P[used], remap[F], L[used]
    # outward faces
    nrm = rig.vertex_normals(P, F)
    if (nrm * unit(P - C)).sum(1).mean() < 0:
        F = F[:, ::-1]
    # a little smoothing of the shell (the bottom edge of the curtain keeps its shape)
    P = taubin(P, F, 4)
    P = body.push_out(P, 0.0025)
    if st.drop is not None:
        # the curtain stays clear of a top worn under it (a tee sits up to ~1.5 cm off the back)
        low = P[:, 1] < body.joint('Neck')[1] - 0.04
        if low.any():
            P[low] = body.push_out(P[low], 0.024)
    nrm = rig.vertex_normals(P, F)
    return P, F, nrm, L, C


def hair_weights(body, P, C):
    """Head above the neck; the curtain below it follows the neck, then the upper back."""
    w = np.zeros((len(P), len(body.names)))
    ny = body.joint('Neck')[1]
    head = smooth((P[:, 1] - (ny - 0.02)) / 0.07)
    back = smooth(((ny - 0.05) - P[:, 1]) / 0.10)
    neck = np.clip(1 - head - back, 0, 1)
    w[:, body.sk.index['Head']] = head
    w[:, body.sk.index['Neck']] = neck
    w[:, body.sk.index['Spine2']] = back
    return w / w.sum(1, keepdims=True)


def tips(az, count, depth, phase=0.0):
    """A ragged end: `count` pointed clumps round the head, `depth` metres between the tip and the notch."""
    t = np.abs(np.mod(az * count / (2 * np.pi) + phase, 1.0) - 0.5) * 2      # 1 at a notch, 0 at a tip
    return depth * t ** 1.5


# -------------------------------------------------------------------------------------------------- the styles

def _top(v, at=0.75):
    return smooth((at - v) / at)


def male_styles(body):
    brow = BROW_TOP['male']
    rng = np.random.default_rng(7)
    tuft_dirs = unit(rng.normal(size=(46, 3)) * [1, 0.6, 1] + [0, 1.25, 0.15])
    C = centre(body)

    def short_thick(az, v, P):
        front = smooth((np.cos(az) - 0.2) / 0.8)
        return 0.004 + 0.012 * _top(v, 0.85) + 0.005 * front * _top(v, 1.0)

    def short_line(az):
        return -tips(az, 26, 0.005) * smooth((np.cos(az) - 0.45) / 0.3)

    def messy_thick(az, v, P):
        d = unit(P - C)
        tuft = np.zeros(len(P))
        for i, td in enumerate(tuft_dirs):
            c = np.clip(d @ td, -1, 1)
            ang = np.arccos(c)
            tuft = np.maximum(tuft, (0.8 + 0.2 * (i % 3)) * np.exp(-ang / 0.07))
        return 0.006 + 0.010 * _top(v, 0.9) + 0.022 * tuft * _top(v, 1.05)

    def messy_drop(az):
        y = brow + 0.020 + tips(az, 14, 0.020, 0.25)
        return np.where(np.abs(az) < np.radians(52), y, np.nan)

    part = np.radians(38)

    def swept_thick(az, v, P):
        side = smooth((part - az) / np.radians(110))        # the hair is swept away from the part, over to -x
        return 0.005 + (0.012 + 0.014 * side) * _top(v, 0.95) + 0.006 * smooth((np.cos(az) - 0.2) / 0.8) * _top(v, 1.0)

    def swept_drop(az):
        y = brow + 0.012 + 0.040 * smooth((az + np.radians(40)) / np.radians(75)) + tips(az, 20, 0.006)
        return np.where((az > -np.radians(62)) & (az < np.radians(30)), y, np.nan)

    return {
        'hair_short': Style('short', thick=short_thick, line_shift=short_line),
        'hair_messy': Style('messy', thick=messy_thick, drop=messy_drop, drop_rows=6, flare=0.004, rows=26),
        'hair_swept': Style('swept', thick=swept_thick, drop=swept_drop, drop_rows=6, flare=0.006),
    }


def female_styles(body):
    brow = BROW_TOP['female']

    def long_thick(az, v, P):
        return 0.006 + 0.009 * _top(v, 0.9) + 0.004 * (v > 0.6)

    def long_drop(az):
        a = np.degrees(np.abs(az))
        side = CHIN['female'] - 0.008 + tips(az, 30, 0.012)
        back = 1.17 + tips(az, 22, 0.035, 0.5)
        y = side + (back - side) * smooth((a - 108) / 30)
        frame_ = smooth((a - 48) / 10)
        return np.where(a > 48, y * frame_ + 1.62 * (1 - frame_), np.nan)

    def widest(az):
        # the curtain falls from the widest part of the head, not from the nape
        a = np.degrees(np.abs(az))
        k = np.array(HAIRLINE['female'])
        base = np.interp(a, k[:, 0], k[:, 1])
        return np.maximum(-0.018 - base, 0) * smooth((a - 70) / 25)

    def bob_thick(az, v, P):
        return 0.007 + 0.011 * _top(v, 0.9) + 0.004 * (v > 0.5)

    def bob_drop(az):
        a = np.degrees(np.abs(az))
        bang = brow + 0.006 + tips(az, 40, 0.003)
        side = CHIN['female'] + 0.025 - 0.010 * smooth((a - 120) / 60)
        return bang + (side - bang) * smooth((a - 42) / 14)

    bun_dir = unit(np.array([0, 0.78, -0.62]))

    def bun_thick(az, v, P):
        return 0.0035 + 0.003 * _top(v, 0.6)

    return {
        'hair_long': Style('long', thick=long_thick, drop=long_drop, drop_rows=26, flare=0.010, clear_low=0.032,
                           line_shift=widest),
        'hair_bob': Style('bob', thick=bob_thick, drop=bob_drop, drop_rows=12, flare=0.012),
        'hair_bun': Style('bun', pole=bun_dir, thick=bun_thick, rows=22),
    }


STYLES = {'male': male_styles, 'female': female_styles}
META = {}


def bun_part(body, C, caster, pole):
    """The bun: a squashed ball of coiled hair on the back of the crown, with a band at its base."""
    p, e1, e2 = frame(pole)
    r0 = caster.outer(C, pole[None])[0]
    rad, h = 0.040, 0.034
    centre_ = C + p * (r0 + h * 0.62)
    nu, nv = 40, 18
    P, L = [], []
    for j in range(nv + 1):
        t = j / nv * np.pi
        for i in range(nu):
            a = i / nu * 2 * np.pi
            q = centre_ + p * (np.cos(t) * h) + (np.cos(a) * e1 + np.sin(a) * e2) * (np.sin(t) * rad)
            P.append(q)
            L.append([a, t])
    P, L = np.array(P), np.array(L)
    F = []
    for j in range(nv):
        for i in range(nu):
            a, b = j * nu + i, j * nu + (i + 1) % nu
            c, d = a + nu, b + nu
            F += [[a, c, b], [b, c, d]]
    F = np.array(F)
    # drop the part buried in the scalp
    sd, _, _ = body.signed_distance(P)
    keep = (sd[F] > -0.004).all(1)
    P2, F2, used = submesh(P, F, keep)
    nrm = rig.vertex_normals(P2, F2)
    if (nrm * unit(P2 - centre_)).sum(1).mean() < 0:
        F2 = F2[:, ::-1]
        nrm = -nrm
    return Part(P2, F2, kind=1, nrm=nrm, luv=L[used]), centre_


def hat_morph(P, C, caster):
    """The 'hat' morph target: under the crown of the cap the hair lies flat on the scalp (the cap has room for 4 mm)."""
    from items.accessories import brim_y
    d = unit(P - C)
    r_head = caster.outer(C, d)
    r = np.linalg.norm(P - C, axis=1)
    az = azimuth(P, C)
    under = smooth((P[:, 1] - (brim_y(C, az) - 0.006)) / 0.010)
    target = np.minimum(r, np.where(np.isnan(r_head), r, r_head + 0.0035))
    return d * ((target - r) * under)[:, None]


# the styles whose curtain covers the ears: built round the head without its ears, the ears hidden while worn
OVER_EARS = ('long', 'bob')


def build(body, sex, item_id):
    st = STYLES[sex](body)[item_id]
    hidden = None
    shape_body = body
    if st.name in OVER_EARS:
        hidden = ear_triangles(body)
        shape_body = Earless(body, hidden)
        caster = Caster(shape_body)
    else:
        caster = Caster(body)
    P, F, nrm, L, C = build_shell(shape_body, sex, st, caster)
    P2, F2, N2, L2 = add_rim(P, F, nrm, L, depth=0.003)
    w = hair_weights(body, P2, C)
    morphs = {'hat': hat_morph(P2, C, caster)} if sex == 'male' else {}
    parts = [Part(P2, F2, kind=0, nrm=N2, luv=L2, weights=w, morphs=morphs)]
    meta = {'C': C, 'pole': unit(st.pole), 'style': st.name, 'sex': sex}
    if st.name == 'bun':
        bp, bc = bun_part(body, C, caster, unit(st.pole))
        bp.weights = body.rigid(len(bp.pos), 'Head')
        parts.append(bp)
        meta['bun'] = bc
    META[item_id] = meta
    return parts, hidden


# -------------------------------------------------------------------------------------------------- the maps

def texels(item_id):
    def fn(tx):
        m = META[item_id]
        C, pole, style = m['C'], m['pole'], m['style']
        P, K, LUV = tx.P, tx.K, tx.LUV
        p, e1, e2 = frame(pole)
        rel = P - C
        if style == 'bun':
            psi = np.arctan2(rel @ e2, rel @ e1)
        else:
            psi = azimuth(P, C)
        s = LUV[..., 0]
        v = LUV[..., 1]
        # strands: fine streaks round the pole (whole numbers per turn, so the back seam is invisible), wavy along s
        wav = 0.5 * np.sin(s * 38.0) + 0.3 * np.sin(s * 91.0 + 1.3)
        if style == 'swept':
            wav = wav + s * 9.0           # the strands lean over to the side
        f1 = np.sin(150 * psi + wav * 2.0)
        f2 = np.sin(330 * psi + wav * 3.1 + 0.7)
        f3 = np.sin(620 * psi + wav * 4.2 + 2.1)
        streak = 0.5 * f1 + 0.3 * f2 + 0.2 * f3
        # clumps: broad soft grooves
        clump = 0.5 + 0.5 * np.sin(36 * psi + wav * 1.2)
        groove = (1 - clump) ** 3
        crown = smooth(s / 0.03)          # no streaks right at the pole (the whorl)
        shade = 0.8 * (0.86 + 0.10 * streak * crown - 0.16 * groove * crown)
        height = 0.00025 * streak * crown - 0.0012 * groove * crown
        # partings
        if style in ('long', 'bob'):
            part = np.exp(-((psi / 0.035) ** 2)) * smooth((0.11 - s) / 0.03) * (v < 1)
            shade = shade * (1 - 0.35 * part)
            height = height - 0.002 * part
        if style == 'swept':
            part = np.exp(-(((psi - np.radians(38)) / 0.03) ** 2)) * smooth((0.10 - s) / 0.03) * (v < 1)
            shade = shade * (1 - 0.35 * part)
            height = height - 0.002 * part
        # the ends of a curtain are a little lighter and thinner
        ends = smooth((v - 1.75) / 0.25) * (v > 1)
        shade = shade * (1 + 0.06 * ends)
        trim = np.zeros(shade.shape)
        if style == 'bun':
            bk = K == 1
            a, t = LUV[..., 0], LUV[..., 1]
            coil = np.sin(a * 22 + t * 9.0)
            coil2 = np.sin(a * 55 + t * 21.0 + 0.5)
            g2 = (0.5 - 0.5 * np.sin(a * 6 + t * 3.0)) ** 3
            shade = np.where(bk, 0.8 * (0.86 + 0.08 * coil + 0.05 * coil2 - 0.14 * g2), shade)
            height = np.where(bk, 0.0003 * coil - 0.0012 * g2, height)
            band = bk & (t > 2.25) & (t < 2.55)
            trim = np.where(band, 1.0, trim)
            height = np.where(band, height + 0.0012, height)
        return {'shade': shade, 'trim': trim, 'second': np.zeros(shade.shape), 'height': height}
    return fn
