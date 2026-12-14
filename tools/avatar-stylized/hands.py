"""Slender hands with separate fingers for the stylized bodies (2026-12-14, owner: "parmaklar çok kalın ... kibar olsun, eller parmaklar
bitişik olmasın ... iskeleti korunsun, birbirine girmesin").

The Meshy hands are cartoon mittens: thick fingers fused along their length, a palm 4-5 cm thick, and no finger skin weights (the
fingers were folded into the hand bone, so they never bent). This stage cuts each hand off at the wrist and builds a new one:

1. The finger skeleton is the MakeHuman one (fitted and posed like the stylized arm by `build_body.fit_pose`), scaled about the
   wrist to the hand length of the body, knuckles a little wider apart and the fingers fanned out a few degrees so they never touch.
2. The surface is a signed distance field made of that skeleton: a tapered, slightly flattened capsule per phalanx (knuckles a
   touch fuller), metacarpal capsules blended into a palm, a thenar pad under the thumb, and a plug that is the body's own wrist
   cross-section, so the new hand starts exactly where the forearm ends. Fingers are joined to each other with a plain minimum
   (never blended), so there is always a gap between them. Marching cubes (1 mm), Taubin smoothing, quadric decimation.
3. The forearm keeps the body's own surface up to the wrist plane; a 4 mm strip zips the two rings together.

`hands.npz` keeps the designed joints, the wrist planes and, per vertex of the new hands, which finger part it belongs to; the bake
stage paints the hands (skin colour of the forearm, nails, soft creases) and the rig stage puts the finger joints on the design
and gives the hand vertices finger weights (each finger only to its own bones, so neighbours cannot pull on each other).
"""
import numpy as np
import pymeshlab
import shapely
import trimesh
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation as R
from skimage.measure import marching_cubes

FINGERS = ('Thumb', 'Index', 'Middle', 'Ring', 'Pinky')

# Wrist to the tip of the middle finger (m): the hands keep the length the owner approved on 2026-12-14 (0.88 of the Meshy hand).
HAND_LENGTH = {'female': 0.150, 'male': 0.163}

# Radius at the knuckle and at the tip of each finger (female); the male hand is MALE_SCALE thicker. A real female index finger is
# about 16 mm wide at the base: these are a little slimmer, the stylized "kibar" hand the owner asked for.
RADII = {'Thumb': (0.0084, 0.0068), 'Index': (0.0071, 0.0057), 'Middle': (0.0073, 0.0058), 'Ring': (0.0068, 0.0055),
         'Pinky': (0.0059, 0.0048)}
MALE_SCALE = 1.13
# Fingers fanned out about the palm normal (degrees, towards the thumb positive) and the knuckles spread across the palm.
SPREAD = {'Thumb': 0.0, 'Index': 4.0, 'Middle': 0.0, 'Ring': -4.5, 'Pinky': -10.0}
KNUCKLE_SPREAD = 1.12
FINGER_LENGTH = 0.86            # fingers (knuckle to tip) shorter than MakeHuman's fitted ones, the palm longer: natural proportions
# phalanx lengths (proximal, middle, distal) as shares of a finger; the thumb's two phalanges (proximal, distal)
PHALANX_RATIO = {'finger': np.array([1.0, 0.64, 0.47]) / 2.11, 'Thumb': np.array([1.0, 0.78]) / 1.78}
FLAT = 0.86                     # finger cross-section: height / width
PALM_FLAT = 0.74                # palm: thickness / width of its capsules
VOXEL = 0.0006
STRIP = 0.004                   # gap between the forearm cut and the new hand, bridged by a ring of triangles

# part labels of the new hands' vertices (bake paints by them, rig weights by them)
PALM, THENAR = 0, 1


def finger_part(f, k):
    """Label of phalanx k (1..3) of finger f (index in FINGERS)."""
    return 10 + 3 * f + (k - 1)


def smin(a, b, k):
    """Polynomial smooth minimum: blends two distance fields over a band of width k."""
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b * (1 - h) + a * h - k * h * (1 - h)


def capsule(P, a, b, ra, rb, flat=1.0, nrm=None):
    """Distance to a tapered capsule a->b (radius ra -> rb), its cross-section squashed to `flat` along `nrm`. Also returns the
    parameter along the axis (0..1) of the closest axis point."""
    ab = b - a
    L2 = ab @ ab
    t = np.clip(((P - a) @ ab) / L2, 0, 1)
    q = P - (a + t[:, None] * ab)
    if nrm is not None and flat != 1.0:
        h = q @ nrm
        q = q + np.outer(h * (1.0 / flat - 1.0), nrm)
    return np.linalg.norm(q, axis=1) - (ra + (rb - ra) * t), t


def hand_frame(jp, names, pre):
    """Hand axes from the skeleton: x wrist -> middle knuckle, y across towards the thumb, n the side the fingers curl to (palm)."""
    W = jp[names.index(f'{pre}Hand')]
    x = jp[names.index(f'{pre}HandMiddle1')] - W
    x /= np.linalg.norm(x)
    y = jp[names.index(f'{pre}HandIndex1')] - jp[names.index(f'{pre}HandPinky1')]
    y -= x * (y @ x)
    y /= np.linalg.norm(y)
    n = np.cross(x, y)
    curl = jp[names.index(f'{pre}HandMiddle4')] - jp[names.index(f'{pre}HandMiddle1')]
    if curl @ n < 0:
        n = -n
    return W, x, y, n


def design_joints(jp, names, sex, side, wrist):
    """Joint places of the new hand (dict name -> world point), from the fitted MakeHuman hand moved onto the measured wrist."""
    pre = 'Left' if side > 0 else 'Right'
    W0, x, y, n = hand_frame(jp, names, pre)
    jp = jp + (wrist - W0)
    W = wrist
    axis = np.cross(x, y)
    axis /= np.linalg.norm(axis)
    mid_y = (jp[names.index(f'{pre}HandMiddle1')] - W) @ y
    out = {}
    for f in FINGERS:
        chain = [jp[names.index(f'{pre}Hand{f}{k}')] for k in range(1, 5)]
        base = chain[0] - W
        if f != 'Thumb':
            base = base + y * ((base @ y - mid_y) * (KNUCKLE_SPREAD - 1.0))
        rot = R.from_rotvec(axis * np.radians(SPREAD[f])).as_matrix()
        segs = [b - a for a, b in zip(chain[:-1], chain[1:])]
        lens = np.array([np.linalg.norm(v) for v in segs])
        if f == 'Thumb':
            # the metacarpal as fitted; the two phalanges shorter, in their natural ratio
            new = np.concatenate([[lens[0]], (lens[1] + lens[2]) * FINGER_LENGTH * PHALANX_RATIO['Thumb']])
        else:
            new = lens.sum() * FINGER_LENGTH * PHALANX_RATIO['finger']
        pts = [W + base]
        for v, ln in zip(segs, new):
            pts.append(pts[-1] + rot @ (v / np.linalg.norm(v) * ln))
        for k, p in enumerate(pts):
            out[f'{pre}Hand{f}{k + 1}'] = p
    # scale about the wrist to the hand length (wrist to the tip of the middle finger's surface)
    r_tip = RADII['Middle'][1] * (MALE_SCALE if sex == 'male' else 1.0)
    reach = (out[f'{pre}HandMiddle4'] - W) @ x + r_tip
    k = (HAND_LENGTH[sex] - r_tip) / (reach - r_tip)
    for name in out:
        out[name] = W + (out[name] - W) * k
    return out, (W, x, y, n)


def wrist_section(Q, QF, W, d):
    """The body's cross-section in the wrist plane (W, normal d), as a shapely polygon in plane coordinates (u, v)."""
    u = np.cross(d, [0.0, 0.0, 1.0])
    u /= np.linalg.norm(u)
    v = np.cross(d, u)
    s = (Q - W) @ d
    tri = QF[(np.sign(s[QF]).min(1) < 0) & (np.sign(s[QF]).max(1) > 0)]
    pts = []
    for i, j in ((0, 1), (1, 2), (2, 0)):
        a, b = tri[:, i], tri[:, j]
        m = (s[a] < 0) != (s[b] < 0)
        t = s[a[m]] / (s[a[m]] - s[b[m]])
        pts.append(Q[a[m]] + (Q[b[m]] - Q[a[m]]) * t[:, None] - W)
    pts = np.concatenate(pts)
    pts = pts[np.linalg.norm(pts, axis=1) < 0.06]          # the plane also crosses the legs far away: the wrist only
    # the wrist is an oval: its convex outline is robust where the simplified mesh leaves slivers
    poly = shapely.MultiPoint(np.stack([pts @ u, pts @ v], 1)).convex_hull
    return poly, u, v


def finger_chain(J, pre, f):
    """The joints a finger's tube runs through: the thumb from its second joint (its first bone is inside the thenar pad)."""
    ks = (2, 3, 4) if f == 'Thumb' else (1, 2, 3, 4)
    return [J[f'{pre}Hand{f}{k}'] for k in ks]


def pad_dir(f, n, y):
    """The side of a finger its pad is on: the palm side; the thumb's pad faces the fingers as much as the palm."""
    if f == 'Thumb':
        v = 0.7 * n - 0.7 * y
        return v / np.linalg.norm(v)
    return n


class FingerPath:
    """A smooth centre line through a finger's joints (Catmull-Rom), sampled finely, with the radius along it."""

    def __init__(self, pts, r0, r1):
        pts = [np.asarray(p, float) for p in pts]
        ext = [2 * pts[0] - pts[1]] + pts + [2 * pts[-1] - pts[-2]]
        samples = []
        for i in range(1, len(ext) - 2):
            p0, p1, p2, p3 = ext[i - 1], ext[i], ext[i + 1], ext[i + 2]
            for t in np.linspace(0, 1, 60, endpoint=False):
                t2, t3 = t * t, t * t * t
                samples.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3))
        samples.append(pts[-1])
        self.p = np.array(samples)
        seg = np.linalg.norm(np.diff(self.p, axis=0), axis=1)
        self.s = np.concatenate([[0], np.cumsum(seg)])
        self.length = self.s[-1]
        # arc length of each joint
        self.js = np.array([self.s[np.argmin(np.linalg.norm(self.p - q, axis=1))] for q in pts])
        self.r0, self.r1 = r0, r1

    def at(self, s):
        s = np.clip(s, 0, self.length)
        k = np.clip(np.searchsorted(self.s, s) - 1, 0, len(self.s) - 2)
        f = (s - self.s[k]) / np.maximum(self.s[k + 1] - self.s[k], 1e-12)
        pt = self.p[k] + (self.p[k + 1] - self.p[k]) * f[..., None]
        tg = self.p[k + 1] - self.p[k]
        return pt, tg / np.linalg.norm(tg, axis=-1, keepdims=True)

    def radius(self, s):
        """Tapers from the knuckle to the tip, a touch fuller (3%) at the inner joints than between them."""
        r = self.r0 + (self.r1 - self.r0) * np.clip(s / self.length, 0, 1)
        for j in self.js[1:-1]:
            r = r * (1 + 0.03 * np.exp(-0.5 * ((s - j) / 0.003) ** 2))
        return r


def finger_paths(J, pre, sex):
    sc = MALE_SCALE if sex == 'male' else 1.0
    out = {}
    for f in FINGERS:
        r0, r1 = (r * sc for r in RADII[f])
        out[f] = FingerPath(finger_chain(J, pre, f), r0, r1)
    return out


def cut_at(path, f):
    """Arc length where a finger's tube starts: half way along the first phalanx, past the web."""
    return 0.45 * (path.js[1] - path.js[0])


def palm_sdf(P, J, pre, frame, sex, wrist_poly, wrist_uv, d, paths):
    """Signed distance of the palm with stubs of the fingers (each a little past its tube's start), and the nearest part."""
    W, x, y, n = frame
    sc = MALE_SCALE if sex == 'male' else 1.0
    part_d = []
    stubs = []
    for fi, f in enumerate(FINGERS):
        fp = paths[f]
        sc_ = cut_at(fp, f) + 0.006
        end, _ = fp.at(np.array(sc_))
        dk, _ = capsule(P, fp.p[0], end, fp.radius(0.0), fp.radius(sc_), FLAT, pad_dir(f, n, y))
        part_d.append((finger_part(fi, 2 if f == 'Thumb' else 1), dk))
        stubs.append(dk)
    palm = None
    for f in FINGERS[1:]:
        K = J[f'{pre}Hand{f}1']
        rk = RADII[f][0] * sc * 1.18
        s0 = W + x * 0.004 + y * (((K - W) @ y) * 0.55)
        dm, _ = capsule(P, s0, K - x * 0.003, 0.0115 * sc, rk, PALM_FLAT, n)
        palm = dm if palm is None else smin(palm, dm, 0.011 * sc)
    T2 = J[f'{pre}HandThumb2']
    T3 = J[f'{pre}HandThumb3']
    tdir = (T3 - T2) / np.linalg.norm(T3 - T2)
    dt, _ = capsule(P, W + x * 0.008 + y * 0.011 * sc + n * 0.001, T2 - tdir * 0.003, 0.0110 * sc, RADII['Thumb'][0] * sc * 1.08, 0.80, n)
    part_d.append((THENAR, dt))
    palm = smin(palm, dt, 0.016 * sc)
    # the heel of the hand (over the carpal bones): fills the hollow where the wrist, the thumb's pad and the palm meet
    dc, _ = capsule(P, W + x * 0.012 - y * 0.014 * sc + n * 0.003, W + x * 0.012 + y * 0.010 * sc + n * 0.003, 0.0105 * sc, 0.0105 * sc, 0.8, n)
    palm = smin(palm, dc, 0.012 * sc)
    part_d.append((PALM, palm))
    hand = smin(palm, np.min(np.stack(stubs[1:]), 0), 0.0035 * sc)     # a small web at the base of the fingers
    hand = smin(hand, stubs[0], 0.004 * sc)                             # the thumb rises out of the thenar pad
    rel = P - W
    # the wrist's cross-section carried on into the hand along a line that turns from the forearm's direction d to the hand's x
    # (the hand is a little bent at the wrist: a straight prism would stand out of the palm)
    ax_ = np.cross(d, x)
    sa = np.linalg.norm(ax_)
    if sa > 1e-6:
        ax_ /= sa
        ang = np.arctan2(sa, d @ x)
        th = -ang * np.clip((rel @ d) / 0.03, 0, 1)
        c_, s_ = np.cos(th)[:, None], np.sin(th)[:, None]
        rel = rel * c_ + np.cross(ax_, rel) * s_ + np.outer(rel @ ax_, ax_) * (1 - c_)
    t = rel @ d
    uu, vv = rel @ wrist_uv[0], rel @ wrist_uv[1]
    inside = shapely.contains_xy(wrist_poly, uu, vv)
    dist2 = shapely.distance(wrist_poly.boundary, shapely.points(uu, vv))
    plug = np.where(inside, -dist2, dist2)
    plug = plug + 0.45 * np.maximum(t - 0.006, 0) ** 1.0      # the wrist narrows into the palm (no step where it would end)
    plug = np.maximum(plug, t - 0.08)
    w = np.clip((t - STRIP) / 0.016, 0, 1)
    w = w * w * (3 - 2 * w)
    out = (1 - w) * plug + w * smin(plug, hand, 0.014 * sc)
    labels = np.array([p for p, _ in part_d])
    nearest = labels[np.argmin(np.stack([dd for _, dd in part_d]), 0)]
    return out, nearest


# rings around a finger: 14 vertices (12 on the little finger); rings 3.2 mm apart, 2 mm within 3.5 mm of a joint
RING_N = {'Thumb': 14, 'Index': 14, 'Middle': 14, 'Ring': 14, 'Pinky': 12}
RING_STEP, RING_STEP_JOINT, JOINT_ZONE = 0.0032, 0.0020, 0.0035
ZIP = 0.0015


def ring_frame(pad, tg):
    """Across a finger at a point with tangent tg: the sideways direction and the direction to its pad."""
    pn = pad - tg * (pad @ tg)
    pn = pn / np.linalg.norm(pn)
    return np.cross(tg, pn), pn


def finger_tube(fp, f, fi, n, y):
    """Vertices, triangles and part labels of one finger from its tube start to a rounded tip; ring 0 is the open base."""
    N = RING_N[f]
    s = cut_at(fp, f) + ZIP
    ss = []
    while s < fp.length - 1e-4:
        ss.append(s)
        near = np.min(np.abs(fp.js[1:] - s)) < JOINT_ZONE
        s += RING_STEP_JOINT if near else RING_STEP
    ss.append(fp.length)
    ss = np.array(ss)
    # the last ring before the tip joint could sit too close to it
    if len(ss) > 2 and ss[-1] - ss[-2] < 0.6 * RING_STEP_JOINT:
        ss = np.delete(ss, -2)
    C, T = fp.at(ss)
    r = fp.radius(ss)
    pad0 = pad_dir(f, n, y)
    th = np.linspace(0, 2 * np.pi, N, endpoint=False)
    rings = []
    s0 = ss[0]
    for c, tg, rr, sv in zip(C, T, r, ss):
        lat, pn = ring_frame(pad0, tg)
        # the pad side a little fuller than the back (faded in after the start so the base matches the palm's stub)
        a = 0.05 * np.clip((sv - s0) / 0.005, 0, 1)
        hp = np.where(np.sin(th) > 0, 1 + a, 1 - a) * FLAT
        rings.append(c + np.outer(np.cos(th) * rr, lat) + np.outer(np.sin(th) * rr * hp, pn))
    # rounded tip: a half ellipsoid past the last joint
    c, tg = C[-1], T[-1]
    lat, pn = ring_frame(pad0, tg)
    rt = r[-1]
    cap = rt * 1.05
    for u in (0.35, 0.6, 0.78, 0.9, 0.97):
        k = np.sqrt(1 - u * u)
        hp = np.where(np.sin(th) > 0, 1.05, 0.95) * FLAT
        rings.append(c + tg * (u * cap) + np.outer(np.cos(th) * rt * k, lat) + np.outer(np.sin(th) * rt * k * hp, pn))
    tip = c + tg * cap
    V = np.vstack(rings + [tip[None]])
    R_ = len(rings)
    F = []
    for i in range(R_ - 1):
        for j in range(N):
            a0, a1 = i * N + j, i * N + (j + 1) % N
            b0, b1 = a0 + N, a1 + N
            F += [[a0, a1, b1], [a0, b1, b0]]
    t_i = len(V) - 1
    for j in range(N):
        F.append([(R_ - 1) * N + j, (R_ - 1) * N + (j + 1) % N, t_i])
    F = np.array(F)
    # outward: the first quad's normal points away from the axis
    tri = V[F[0]]
    if np.cross(tri[1] - tri[0], tri[2] - tri[0]) @ (tri.mean(0) - C[0]) < 0:
        F = F[:, ::-1]
    # labels: by the joint each ring is past
    s_all = np.concatenate([np.repeat(ss, N), np.full(len(V) - len(ss) * N, fp.length)])
    first = 2 if f == 'Thumb' else 1
    bone = first + np.searchsorted(fp.js[1:-1], s_all, side='right')
    lab = np.array([finger_part(fi, int(b)) for b in bone])
    return V, F, lab


def build_hand(J, pre, frame, sex, wrist_poly, wrist_uv, d, log=print):
    """The new hand of one side: a palm meshed from its distance field (with finger stubs), cut at each finger's tube start and at
    the wrist plane + STRIP, plus one tube per finger zipped onto the stubs. Returns (vertices, faces, part labels)."""
    W, x, y, n = frame
    paths = finger_paths(J, pre, sex)
    ends = [paths[f].at(np.array(cut_at(paths[f], f) + 0.012))[0] for f in FINGERS]
    pts = np.array(ends + [J[f'{pre}Hand{f}1'] for f in FINGERS[1:]] + [W, J[f'{pre}HandThumb1']])
    lo = pts.min(0) - 0.025
    hi = pts.max(0) + 0.025
    ax = [np.arange(lo[i], hi[i], VOXEL) for i in range(3)]
    G = np.stack(np.meshgrid(*ax, indexing='ij'), -1).reshape(-1, 3)
    keep = ((G - W) @ d) > -0.012
    vals = np.full(len(G), 0.05)
    vals[keep], _ = palm_sdf(G[keep], J, pre, frame, sex, wrist_poly, wrist_uv, d, paths)
    vol = vals.reshape(len(ax[0]), len(ax[1]), len(ax[2]))
    verts, faces, _, _ = marching_cubes(vol, 0.0, spacing=(VOXEL,) * 3)
    m = trimesh.Trimesh(verts + lo, faces[:, ::-1], process=True)
    if m.volume < 0:
        m.invert()
    m = max(m.split(only_watertight=False), key=lambda c: len(c.faces))
    ms = pymeshlab.MeshSet()
    ms.add_mesh(pymeshlab.Mesh(m.vertices, m.faces))
    ms.apply_coord_taubin_smoothing(stepsmoothnum=12)
    cm = ms.current_mesh()
    m = trimesh.Trimesh(cm.vertex_matrix(), cm.face_matrix(), process=True)
    # simplify the closed palm first, then cut it: the cut loops get as many vertices as the simplified surface has edges round a
    # finger (about a tube ring's worth), not the hundreds of the dense surface
    ms = pymeshlab.MeshSet()
    ms.add_mesh(pymeshlab.Mesh(np.asarray(m.vertices), np.asarray(m.faces)))
    ms.meshing_decimation_quadric_edge_collapse(targetfacenum=PALM_TRIS, preservenormal=True, qualitythr=0.7)
    ms.apply_coord_taubin_smoothing(stepsmoothnum=8)
    cm = ms.current_mesh()
    PV, PF = cm.vertex_matrix().copy(), cm.face_matrix().copy()
    cuts = []
    for f in FINGERS:
        fp = paths[f]
        C, Tg = fp.at(np.array(cut_at(fp, f)))
        cuts.append((C, Tg))
        rel = PV - C
        ax_d = rel @ Tg
        rad = np.linalg.norm(rel - np.outer(ax_d, Tg), axis=1)
        local = ((rad < 2.2 * fp.radius(0.0)) & (ax_d > -0.006))[PF].all(1)
        PV, PF = slice_part(PV, PF, local, C, -Tg)
    t = (PV - W) @ d
    local = ((np.linalg.norm(PV - W, axis=1) < 0.09) & (t < STRIP + 0.012))[PF].all(1)
    PV, PF = slice_part(PV, PF, local, W + d * STRIP, d)
    # every open edge loop belongs to a finger cut or to the wrist: put its vertices on that plane, no tiny edges on it
    planes = cuts + [(W + d * STRIP, d)]
    loops = boundary_loops(PF)
    loop_of_plane = {}
    for lp in loops:
        c = PV[lp].mean(0)
        k = int(np.argmin([np.linalg.norm(c - pc) for pc, _ in planes]))
        pc, pn_ = planes[k]
        PV[lp] -= np.outer((PV[lp] - pc) @ pn_, pn_)
        if k < len(FINGERS):
            f = FINGERS[k]
            fp = paths[f]
            PF, lp = reduce_loop(PV, PF, lp, RING_N[f])
            lat, pdn = ring_frame(pad_dir(f, n, y), pn_)
            r = fp.radius(np.array(cut_at(fp, f)))
            rel = PV[lp] - pc
            th = np.unwrap(np.arctan2((rel @ pdn) / FLAT, rel @ lat))
            sgn = 1.0 if th[-1] > th[0] else -1.0
            th = th[0] + sgn * np.arange(len(lp)) * 2 * np.pi / len(lp)
            # the loop on the finger's own cross-section, evenly round: the tube continues it without a step
            PV[lp] = pc + np.outer(np.cos(th) * r, lat) + np.outer(np.sin(th) * r * FLAT, pdn)
        else:
            even_loop(PV, lp)
        loop_of_plane[k] = lp
    assert sorted(loop_of_plane) == list(range(len(planes))) and len(loops) == len(planes), 'hands: palm cut loops do not match'
    log(f'hands: {pre} cut loops ' + ' '.join(str(len(loop_of_plane[k])) for k in sorted(loop_of_plane)))
    _, plab = palm_sdf(PV, J, pre, frame, sex, wrist_poly, wrist_uv, d, paths)
    allV, allF, allL = [PV], [PF], [plab]
    nv = len(PV)
    for fi, f in enumerate(FINGERS):
        TV, TF, TL = finger_tube(paths[f], f, fi, n, y)
        base = np.arange(RING_N[f]) + nv
        allV.append(TV)
        allF.append(TF + nv)
        allL.append(TL)
        Vcur = np.vstack(allV)
        strip = zip_loops(Vcur, loop_of_plane[fi], base, cuts[fi][0], cuts[fi][1])
        if len(strip) != len(loop_of_plane[fi]) + RING_N[f]:
            log(f'hands: WARNING {pre}{f} seam {len(strip)} triangles for rings {len(loop_of_plane[fi])}+{RING_N[f]}')
        _cnt = np.unique(np.sort(np.concatenate([strip[:, [0, 1]], strip[:, [1, 2]], strip[:, [2, 0]]]), 1), axis=0, return_counts=True)[1]
        if (_cnt > 2).any():
            log(f'hands: WARNING {pre}{f} seam folds')
        strip = orient_strip(Vcur, strip, cuts[fi][0], cuts[fi][1])
        allF.append(strip)
        nv += len(TV)
    V = np.vstack(allV)
    F = np.vstack(allF)
    L = np.concatenate(allL)
    used = np.zeros(len(V), bool)
    used[F] = True
    remap = np.cumsum(used) - 1
    V, F, L = V[used], remap[F], L[used]
    wrist_loop = remap[loop_of_plane[len(FINGERS)]]
    # blend each finger into its stub: smooth a band from 8 mm before the seam to 4 mm past it (fading out), so no crease shows
    w = np.zeros(len(V))
    for fi, f in enumerate(FINGERS):
        C, Tg = cuts[fi]
        rel = V - C
        ax_d = rel @ Tg
        rad = np.linalg.norm(rel - np.outer(ax_d, Tg), axis=1)
        near = rad < 2.0 * paths[f].radius(0.0)
        w = np.maximum(w, np.where(near, np.clip(1 - np.where(ax_d < 0, -ax_d / 0.008, ax_d / 0.004), 0, 1), 0))
    V = smooth_band(V, F, w)
    log(f'hands: {pre} hand {len(F)} triangles (palm {len(PF)})')
    return V, F, L, wrist_loop


PALM_TRIS = 3400


def smooth_band(V, F, w, iters=24):
    """Taubin smoothing (no shrinking) of the vertices with weight w > 0, each moved by its weight; the rest stay put."""
    e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]])
    e = np.unique(np.sort(e, 1), axis=0)
    e = np.vstack([e, e[:, ::-1]])
    deg = np.bincount(e[:, 0], minlength=len(V)).astype(float)
    w = w * w * (3 - 2 * w)
    V = V.copy()
    for k in range(iters * 2):
        avg = np.zeros_like(V)
        np.add.at(avg, e[:, 0], V[e[:, 1]])
        lap = avg / np.maximum(deg, 1)[:, None] - V
        V += (0.5 if k % 2 == 0 else -0.53) * w[:, None] * lap
    return V


def slice_part(V, F, local, origin, normal):
    """Cuts the faces marked `local` by a plane, keeping the side `normal` points to; the other faces stay as they are."""
    nv, nf = trimesh.intersections.slice_faces_plane(V, F[local], normal, origin)[:2]
    m = trimesh.Trimesh(np.vstack([V, nv]), np.vstack([F[~local], nf + len(V)]), process=False)
    m.merge_vertices(digits_vertex=9)
    m.remove_unreferenced_vertices()
    m.update_faces(m.nondegenerate_faces())
    m = max(m.split(only_watertight=False), key=lambda c: len(c.faces))
    return np.asarray(m.vertices).copy(), np.asarray(m.faces).copy()


def reduce_loop(V, F, lp, count):
    """Collapses the shortest edges of one open loop (only where the surface stays a manifold) until it has `count` vertices.
    Returns the faces and the loop; the removed vertices stay in V, unreferenced."""
    lp = list(lp)
    while len(lp) > count:
        Q = V[lp]
        e = np.linalg.norm(Q - np.roll(Q, -1, 0), axis=1)
        done = False
        for i in np.argsort(e):
            a, b = lp[i], lp[(i + 1) % len(lp)]
            fa, fb = (F == a).any(1), (F == b).any(1)
            if len((set(F[fa].ravel()) - {a}) & (set(F[fb].ravel()) - {b})) != 1:
                continue
            V[a] = 0.5 * (V[a] + V[b])
            F = F.copy()
            F[F == b] = a
            F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]
            lp.pop((i + 1) % len(lp))
            done = True
            break
        if not done:
            break
    return F, np.array(lp)


def even_loop(V, lp):
    """Moves a closed loop's vertices along it to even spacing (same order, same first vertex): no sliver at a cut."""
    Q = V[lp]
    seg = np.linalg.norm(np.roll(Q, -1, 0) - Q, axis=1)
    s = np.concatenate([[0], np.cumsum(seg)])
    L = s[-1]
    target = np.arange(len(lp)) * L / len(lp)
    Qc = np.vstack([Q, Q[:1]])
    k = np.clip(np.searchsorted(s, target, side='right') - 1, 0, len(lp) - 1)
    f = (target - s[k]) / np.maximum(seg[k], 1e-12)
    V[lp] = Qc[k] + (Qc[k + 1] - Qc[k]) * f[:, None]


def boundary_loops(faces):
    e = np.concatenate([faces[:, [0, 1]], faces[:, [1, 2]], faces[:, [2, 0]]])
    key = np.sort(e, 1)
    u, inv, c = np.unique(key, axis=0, return_inverse=True, return_counts=True)
    b = u[c == 1]
    nb = {}
    for a, c2 in b:
        nb.setdefault(a, []).append(c2)
        nb.setdefault(c2, []).append(a)
    seen, loops = set(), []
    for v0 in list(nb):
        if v0 in seen:
            continue
        out, prev, cur = [v0], -1, v0
        seen.add(v0)
        while True:
            nx = [v for v in nb[cur] if v != prev]
            if not nx or nx[0] == v0:
                break
            prev, cur = cur, nx[0]
            if cur in seen:
                break
            seen.add(cur)
            out.append(cur)
        loops.append(np.array(out))
    return loops


def orient_strip(P, strip, C, axis):
    fn = np.cross(P[strip[:, 1]] - P[strip[:, 0]], P[strip[:, 2]] - P[strip[:, 0]])
    c = P[strip].mean(1) - C
    radial = c - np.outer(c @ axis, axis)
    if (np.einsum('ij,ij->i', fn, radial) < 0).mean() > 0.5:
        strip = strip[:, ::-1]
    return strip


def loop_of(vertices, faces, sel=None):
    """The ordered boundary loop (vertex indices) of an open mesh; with `sel`, the loop whose vertices satisfy sel."""
    e = np.sort(np.concatenate([faces[:, [0, 1]], faces[:, [1, 2]], faces[:, [2, 0]]]), 1)
    u, c = np.unique(e, axis=0, return_counts=True)
    b = u[c == 1]
    if sel is not None:
        b = b[sel[b[:, 0]] & sel[b[:, 1]]]
    nb = {}
    for a, c2 in b:
        nb.setdefault(a, []).append(c2)
        nb.setdefault(c2, []).append(a)
    start = b[0, 0]
    out, prev, cur = [start], -1, start
    while True:
        nx = [v for v in nb[cur] if v != prev]
        if not nx or nx[0] == start:
            break
        prev, cur = cur, nx[0]
        out.append(cur)
    return np.array(out)


def zip_loops(P, la, lb, W, d):
    """Triangles joining two rings la, lb (vertex indices into P) around the axis (W, d), both walked the same way round."""
    ref = np.array([0.0, 0.0, 1.0]) if abs(d[2]) < 0.8 else np.array([0.0, 1.0, 0.0])
    u = np.cross(d, ref)
    u /= np.linalg.norm(u)
    v = np.cross(d, u)

    def ang(ix):
        r = P[ix] - W
        return np.arctan2(r @ v, r @ u)
    out = []
    for lp in (la, lb):
        a = np.unwrap(ang(lp))
        if a[-1] < a[0]:
            lp = lp[::-1]
        out.append(lp)
    la, lb = out
    # start both at the vertex nearest angle 0, parameters 0..1 by angle
    aa = np.mod(ang(la), 2 * np.pi)
    ab = np.mod(ang(lb), 2 * np.pi)
    la, aa = np.roll(la, -int(np.argmin(aa))), np.roll(aa, -int(np.argmin(aa)))
    lb, ab = np.roll(lb, -int(np.argmin(ab))), np.roll(ab, -int(np.argmin(ab)))
    ta = np.concatenate([aa, [2 * np.pi]])
    tb = np.concatenate([ab, [2 * np.pi]])
    A = np.concatenate([la, la[:1]])
    B = np.concatenate([lb, lb[:1]])
    i = j = 0
    tris = []
    while i < len(la) or j < len(lb):
        if j >= len(lb) or (i < len(la) and ta[i + 1] <= tb[j + 1]):
            tris.append([A[i], A[i + 1], B[j]])
            i += 1
        else:
            tris.append([A[i], B[j + 1], B[j]])
            j += 1
    return np.array(tris)


def snap_ring(P, ring_ref, ring, C, d):
    """Moves each vertex of `ring` (in its plane) to the radius the reference ring has at its angle round C."""
    c = P[ring_ref].mean(0)
    c = c - d * ((c - C) @ d)
    ref = np.array([0.0, 0.0, 1.0]) if abs(d[2]) < 0.8 else np.array([0.0, 1.0, 0.0])
    u = np.cross(d, ref)
    u /= np.linalg.norm(u)
    v = np.cross(d, u)
    rr = P[ring_ref] - c
    a_ref = np.arctan2(rr @ v, rr @ u)
    r_ref = np.hypot(rr @ v, rr @ u)
    o = np.argsort(a_ref)
    a_ref, r_ref = a_ref[o], r_ref[o]
    a_ref = np.concatenate([a_ref[-1:] - 2 * np.pi, a_ref, a_ref[:1] + 2 * np.pi])
    r_ref = np.concatenate([r_ref[-1:], r_ref, r_ref[:1]])
    q = P[ring] - c
    h = q @ d
    a = np.arctan2(q @ v, q @ u)
    r = np.interp(a, a_ref, r_ref)
    P[ring] = c + np.outer(h, d) + np.outer(np.cos(a) * r, u) + np.outer(np.sin(a) * r, v)


def _min_angle(P, f):
    t = P[f]
    out = 180.0
    for i in range(3):
        u, v = t[(i + 1) % 3] - t[i], t[(i + 2) % 3] - t[i]
        c = u @ v / max(np.linalg.norm(u) * np.linalg.norm(v), 1e-20)
        out = min(out, np.degrees(np.arccos(np.clip(c, -1, 1))))
    return out


def flip_caps(P, F, max_angle=160.0):
    """Flips the long edge of every 'cap' triangle (one angle over max_angle: a sliver the simplification left) where that
    makes both triangles better. In a pose such a sliver folds over and shows as a black speck. Returns faces, flips made."""
    F = F.copy()
    edge_face = {}
    for k, f in enumerate(F):
        for i in range(3):
            edge_face[(f[i], f[(i + 1) % 3])] = k
    flips = 0
    for k in range(len(F)):
        f = F[k]
        t = P[f]
        angs = []
        for i in range(3):
            u, v = t[(i + 1) % 3] - t[i], t[(i + 2) % 3] - t[i]
            angs.append(np.degrees(np.arccos(np.clip(u @ v / max(np.linalg.norm(u) * np.linalg.norm(v), 1e-20), -1, 1))))
        i = int(np.argmax(angs))
        if angs[i] < max_angle:
            continue
        c = f[i]
        a, b = f[(i + 1) % 3], f[(i + 2) % 3]           # the long edge a->b is opposite the wide angle at c
        k2 = edge_face.get((b, a))
        if k2 is None:
            continue
        g = F[k2]
        e = [v for v in g if v != a and v != b][0]
        if (c, e) in edge_face or (e, c) in edge_face:
            continue
        n1, n2 = np.array([c, a, e]), np.array([c, e, b])
        before = min(_min_angle(P, f), _min_angle(P, g))
        after = min(_min_angle(P, n1), _min_angle(P, n2))
        nrm = lambda q: np.cross(P[q[1]] - P[q[0]], P[q[2]] - P[q[0]])   # noqa: E731
        if after <= before or nrm(n1) @ nrm(f) <= 0 or nrm(n2) @ nrm(f) <= 0:
            continue
        for q in (f, g):
            for j in range(3):
                edge_face.pop((q[j], q[(j + 1) % 3]), None)
        F[k], F[k2] = n1, n2
        for kk in (k, k2):
            for j in range(3):
                edge_face[(F[kk][j], F[kk][(j + 1) % 3])] = kk
        flips += 1
    return F, flips


def snap_to_plane(pos, tri, W, d, eps):
    """Moves vertices near W (within 8 cm) that are closer than eps to the plane (W, d) onto it, nearest first, never all three
    vertices of a triangle."""
    pos = pos.copy()
    s = (pos - W) @ d
    cand = np.nonzero((np.abs(s) < eps) & (np.abs(s) > 1e-9) & (np.linalg.norm(pos - W, axis=1) < 0.08))[0]
    on = np.abs(s) <= 1e-9
    faces_of = {}
    for k, f in enumerate(tri):
        for v in f:
            if v in faces_of or abs(s[v]) < eps:
                faces_of.setdefault(v, []).append(k)
    for v in cand[np.argsort(np.abs(s[cand]))]:
        if any(on[tri[k]].sum() + (0 if on[v] else 1) >= 3 for k in faces_of.get(v, [])):
            continue
        pos[v] -= s[v] * d
        on[v] = True
    return pos


def replace_hands(Q, QF, jp, names, sex, wrists, log=print):
    """Cuts both hands off the welded body (Q, QF) at the wrist planes and puts the new hands on. Returns the new mesh, the designed
    joints, per side (W, d, x, y, n), and per vertex the hand part label (-1: not a new hand vertex)."""
    joints = {}
    frames = []
    pos, tri = Q.copy(), QF.copy()
    part = np.full(len(pos), -1)
    for side, wr in ((1, wrists[0]), (-1, wrists[1])):
        pre = 'Left' if side > 0 else 'Right'
        J, frame = design_joints(jp, names, sex, side, np.asarray(wr, float))
        W = frame[0]
        fa = jp[names.index(f'{pre}ForeArm')] + (W - jp[names.index(f'{pre}Hand')])
        d = W - fa
        d /= np.linalg.norm(d)
        joints.update(J)
        frames.append((W, d) + frame[1:])
        # the body without this hand: cut exactly at the wrist plane (only the arm of this side)
        # (the plane meets nothing else of the body: the hands stand out sideways in the A or T pose)
        # body vertices within 2.5 mm of the plane are first put on it: the cut then leaves no sliver triangles (one that folds
        # over in a pose shows as a black speck on the forearm)
        pos = snap_to_plane(pos, tri, W, d, 0.0025)
        cut = trimesh.Trimesh(pos, tri, process=False).slice_plane(W, -d)
        cut.merge_vertices(digits_vertex=9)
        cut.remove_unreferenced_vertices()
        pos_c, tri_c = np.asarray(cut.vertices), np.asarray(cut.faces)
        poly, u, v = wrist_section(pos, tri, W, d)
        hv, hfaces, lab, ring_h = build_hand(J, pre, frame, sex, poly, (u, v), d, log)
        nb = len(pos_c)
        P = np.vstack([pos_c, hv])
        s_c = (pos_c - W) @ d
        near = np.linalg.norm(pos_c - W, axis=1) < 0.08
        ring_b = loop_of(pos_c, tri_c, (np.abs(s_c) < 1e-7) & near)
        # the hand's wrist ring onto the arm's own cross-section (moved along d): no step where they meet
        snap_ring(P, ring_b, ring_h + nb, W, d)
        strip = orient_strip(P, zip_loops(P, ring_b, ring_h + nb, W, d), W, d)
        F = np.vstack([tri_c, hfaces + nb, strip])
        sd = (P - W) @ d
        band = (np.linalg.norm(P - W, axis=1) < 0.08) * np.clip(1 - np.abs(sd - STRIP / 2) / 0.014, 0, 1)
        P = smooth_band(P, F, band, iters=20)
        part_c = np.full(nb, -1)
        old_part = part
        if (old_part >= 0).any():
            tree_src = pos[old_part >= 0]
            dd, ii = cKDTree(tree_src).query(pos_c)
            part_c[dd < 1e-9] = old_part[old_part >= 0][ii[dd < 1e-9]]
        part = np.concatenate([part_c, lab])
        pos, tri = P, F
        log(f'hands: {pre} wrist rings body {len(ring_b)} / hand {len(ring_h)} vertices')
    tri, flips = flip_caps(pos, tri)
    log(f'hands: {flips} sliver triangles of the body flipped')
    return pos, tri, joints, frames, part


# ---------------------------------------------------------------------------------------------------------------------------
# paint and skin weights of the new hands (bake and rig stages)

def save(path, joints, frames, P, part):
    names = sorted(joints)
    np.savez(path, names=np.array(names), joints=np.array([joints[k] for k in names]), frames=np.array([np.stack(f) for f in frames]),
             hand_pos=P[part >= 0], hand_part=part[part >= 0])


def load(path):
    h = np.load(path)
    joints = {str(k): v for k, v in zip(h['names'], h['joints'])}
    return joints, [tuple(f) for f in h['frames']], h['hand_pos'], h['hand_part']


def labels_for(P, hand_pos, hand_part):
    """Part label of every vertex of P (-1: not a new hand vertex), found by position."""
    d, i = cKDTree(hand_pos).query(P)
    return np.where(d < 1e-7, hand_part[i], -1)


def _chain(joints, pre, f):
    return [joints[f'{pre}Hand{f}{k}'] for k in range(1, 5)]


def _along(P, ch):
    """Arc parameter (m, from the first joint; negative behind it) of the closest point of polyline ch, the segment index and the
    offset from the axis."""
    best = np.full(len(P), np.inf)
    s_out = np.zeros(len(P))
    seg = np.zeros(len(P), int)
    off = np.zeros((len(P), 3))
    acc = 0.0
    for k, (a, b) in enumerate(zip(ch[:-1], ch[1:])):
        ab = b - a
        L = np.linalg.norm(ab)
        t = np.clip(((P - a) @ ab) / (L * L), 0, 1)
        q = P - (a + t[:, None] * ab)
        dist = np.linalg.norm(q, axis=1)
        m = dist < best
        best[m], s_out[m], seg[m], off[m] = dist[m], acc + t[m] * L, k, q[m]
        acc += L
    # before the first joint the parameter goes negative (a palm point behind a knuckle is not "at" the knuckle)
    ab = ch[1] - ch[0]
    L0 = np.linalg.norm(ab)
    s0 = (P - ch[0]) @ ab / L0
    back = (seg == 0) & (s0 < 0)
    s_out[back] = s0[back]
    return s_out, seg, off


def _smooth(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


def weights(P, part, joints, frames, names, dense):
    """Skin weights for the new hand vertices (rows of `dense` where part >= 0): every finger vertex only on its own finger's
    bones (blended over a few millimetres at each joint) and the hand bone; the palm on the hand bone, the thenar pad partly on
    the thumb's first bone; within 2 cm of the wrist the weights the registration gave are blended in."""
    dense = dense.copy()
    idx = {n: k for k, n in enumerate(names)}
    for side, (W, d, x, y, n) in zip((1, -1), frames):
        pre = 'Left' if side > 0 else 'Right'
        sel = (part >= 0) & (((P - W) @ d) > -0.001) & (np.sign(P[:, 0]) == np.sign(W[0]))
        rows = np.nonzero(sel)[0]
        if not len(rows):
            continue
        new = np.zeros((len(rows), dense.shape[1]))
        hand = idx[f'{pre}Hand']
        lab = part[rows]
        Pr = P[rows]
        new[:, hand] = 1.0
        for fi, f in enumerate(FINGERS):
            ch = _chain(joints, pre, f)
            lens = [np.linalg.norm(b - a) for a, b in zip(ch[:-1], ch[1:])]
            js = np.concatenate([[0], np.cumsum(lens)])
            mine = (lab >= finger_part(fi, 1)) & (lab <= finger_part(fi, 3))
            if f == 'Thumb':
                mine |= lab == THENAR
            if not mine.any():
                continue
            s_, _, _ = _along(Pr[mine], ch)
            bones = [idx[f'{pre}Hand{f}{k}'] for k in (1, 2, 3)]
            w = np.zeros((mine.sum(), 4))           # hand, bone1, bone2, bone3
            # weight of "at or past joint k": a soft step at each joint
            if f == 'Thumb':
                # the thumb's first bone is its metacarpal inside the pad: from the hand to it gradually, over its first half
                past = [_smooth((s_ - 0.15 * lens[0]) / (0.6 * lens[0]))]
            else:
                past = [_smooth((s_ + 0.004) / 0.008)]
            for k in (1, 2):
                h = min(0.004, 0.3 * min(lens[k - 1], lens[k]))
                past.append(_smooth((s_ - js[k] + h) / (2 * h)))
            w[:, 0] = 1 - past[0]
            w[:, 1] = past[0] - past[1]
            w[:, 2] = past[1] - past[2]
            w[:, 3] = past[2]
            if f == 'Thumb':
                pad = lab[mine] == THENAR
                w[pad, 1] *= 0.7
                w[pad, 0] = 1 - w[pad, 1:].sum(1)
            sub = np.nonzero(mine)[0]
            new[sub] = 0.0
            new[sub, hand] = w[:, 0]
            for k in range(3):
                new[sub, bones[k]] += w[:, k + 1]
        # near the wrist the registered weights (hand and forearm) take over
        t = (Pr - W) @ d
        b = _smooth((t - STRIP) / 0.016)[:, None]
        dense[rows] = (1 - b) * dense[rows] + b * new
    return dense / dense.sum(1, keepdims=True)


def paint(col, filled, q, part_tex, frames, joints):
    """Paints the new hands on the baked colour: the skin colour of the forearm, nails, pinker finger tips and soft creases.
    col: (S, S, 3) colour, filled: texels in use, q: their 3D points, part_tex: their part labels (-1 elsewhere)."""
    out = col.copy()
    cf = col[filled]
    for side, (W, d, x, y, n) in zip((1, -1), frames):
        pre = 'Left' if side > 0 else 'Right'
        t = (q - W) @ d
        on_side = np.sign(q[:, 0]) == np.sign(W[0])
        ref = on_side & (t > -0.07) & (t < -0.025) & (np.linalg.norm(q - W, axis=1) < 0.12)
        base = np.median(cf[ref], 0)
        zone = on_side & (t > -0.02) & (np.linalg.norm(q - W, axis=1) < 0.25)
        b = _smooth((t[zone] + 0.02) / 0.016)
        paintc = np.tile(base, (zone.sum(), 1))
        qz = q[zone]
        lab = part_tex[zone]
        for fi, f in enumerate(FINGERS):
            mine = (lab >= finger_part(fi, 1)) & (lab <= finger_part(fi, 3))
            if not mine.any():
                continue
            ch = _chain(joints, pre, f)
            lens = [np.linalg.norm(bb - a) for a, bb in zip(ch[:-1], ch[1:])]
            js = np.concatenate([[0], np.cumsum(lens)])
            s_, seg, off = _along(qz[mine], ch)
            r = np.maximum(np.linalg.norm(off, axis=1), 1e-6)
            dors = -(off @ n) / r                     # +1 on the back of the finger, -1 on the pad
            fx = ch[3] - ch[2]
            fx /= np.linalg.norm(fx)
            lat = np.abs(off @ np.cross(fx, n)) / r
            c = paintc[mine]
            # finger tips a little pinker
            tip = _smooth((s_ - (js[3] - 0.010)) / 0.008)
            c = c * (1 - 0.35 * tip[:, None]) + c * np.array([1.04, 0.93, 0.93]) * (0.35 * tip[:, None])
            # creases across the pad side at each finger joint, a faint line
            for k in (1, 2) if f != 'Thumb' else (2,):
                cr = np.exp(-0.5 * ((s_ - js[k]) / 0.0009) ** 2) * _smooth((-dors - 0.2) / 0.4)
                c = c * (1 - 0.10 * cr[:, None])
            # knuckles on the back: a touch deeper in colour
            for k in (0, 1, 2):
                kn = np.exp(-0.5 * ((s_ - js[k]) / 0.0025) ** 2) * _smooth((dors - 0.3) / 0.4)
                c = c * (1 - 0.05 * kn[:, None]) + c * np.array([1.02, 0.95, 0.95]) * (0.05 * kn[:, None])
            # nails: the back of the last bone, from 42% of it to the tip; lighter and pinker, a pale free edge
            nl = js[2] + 0.42 * lens[2]
            along_n = _smooth((s_ - nl) / 0.0012) * _smooth((js[3] + 0.0045 - s_) / 0.0012)
            across_n = _smooth((dors - 0.25) / 0.2) * _smooth((0.78 - lat) / 0.12)
            nail = (along_n * across_n)[:, None]
            nail_c = c * 0.62 + np.array([0.93, 0.80, 0.78]) * 0.38
            edge = _smooth((s_ - (js[3] - 0.0005)) / 0.0015)[:, None]
            nail_c = nail_c * (1 - 0.5 * edge) + np.array([0.96, 0.92, 0.88]) * (0.5 * edge)
            c = c * (1 - nail) + nail_c * nail
            # a darker line just around the nail
            rim = (np.exp(-0.5 * ((s_ - nl) / 0.0006) ** 2) * across_n)[:, None]
            c = c * (1 - 0.08 * rim)
            paintc[mine] = c
        # palm: a little pinker in the middle, lines of the palm left out (they read as dirt at this size)
        palm = lab == PALM
        if palm.any():
            pc = (qz[palm] - W)
            front = _smooth(((pc @ n) - 0.002) / 0.006)
            paintc[palm] = paintc[palm] * (1 - 0.08 * front[:, None]) + paintc[palm] * np.array([1.03, 0.95, 0.95]) * (0.08 * front[:, None])
        cz = cf[zone]
        cf[zone] = cz * (1 - b[:, None]) + paintc * b[:, None]
    out[filled] = cf
    return out
