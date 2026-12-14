"""Step 2 of the stylized avatar pipeline: give a stylized (Meshy) body the MakeHuman skeleton of the older creator, so the same
13 animation clips (idle, walk, run, sit, wave, dance, ...) drive it.

1. The MakeHuman body is scaled to the stylized body's height; each arm is scaled in two parts (shoulder to the stylized
   wrist, measured where the forearm widens into the hand, and the hand to the finger tips), and its arms and legs are turned
   to the stylized pose (A-pose or T-pose, palms forward), by skinning it with its own weights.
2. It is then pulled onto the stylized surface (non-rigid registration: closest points both ways, a smooth displacement field
   solved with a Laplacian term that is relaxed step by step).
3. Every stylized vertex takes the skin weights of the closest point of the registered MakeHuman body; fingers follow the hand
   bone rigidly (open hands).
4. Every joint moves with the surface around it; the skeleton is re-bound in the stylized pose (new inverse bind matrices).
"""
import numpy as np
import scipy.sparse as sp
import scipy.sparse.linalg as spla
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation as R

from glbio import Glb
from skeleton import Skeleton, rotation_between
from texture import Surface


def load_mh_body(path):
    g = Glb(path)
    mesh = next(m for m in g.doc['meshes'] if m.get('name') == 'body')
    prim = mesh['primitives'][0]
    pos = g.accessor(prim['attributes']['POSITION']).astype(np.float64)
    joints = g.accessor(prim['attributes']['JOINTS_0']).astype(np.int64)
    weights = g.accessor(prim['attributes']['WEIGHTS_0']).astype(np.float64)
    weights /= np.maximum(weights.sum(1, keepdims=True), 1e-12)
    tri = np.concatenate([g.accessor(p['indices']).reshape(-1, 3) for p in mesh['primitives']]).astype(np.int64)
    return pos, tri, joints, weights


def dense_weights(joints, weights, n_joints):
    w = np.zeros((len(joints), n_joints))
    for k in range(joints.shape[1]):
        np.add.at(w, (np.arange(len(joints)), joints[:, k]), weights[:, k])
    return w


def top4(w):
    j = np.argsort(-w, axis=1)[:, :4]
    v = np.take_along_axis(w, j, 1)
    v /= np.maximum(v.sum(1, keepdims=True), 1e-12)
    return j, v


def vertex_normals(p, f):
    n = np.zeros_like(p)
    fn = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]])
    for k in range(3):
        np.add.at(n, f[:, k], fn)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


def laplacian(n, f):
    i = np.concatenate([f[:, 0], f[:, 1], f[:, 2], f[:, 1], f[:, 2], f[:, 0]])
    j = np.concatenate([f[:, 1], f[:, 2], f[:, 0], f[:, 0], f[:, 1], f[:, 2]])
    a = sp.coo_matrix((np.ones(len(i)), (i, j)), shape=(n, n)).tocsr()
    a.data[:] = 1.0
    deg = np.asarray(a.sum(1)).ravel()
    return sp.diags(deg) - a, a


def line_fit(points):
    c = points.mean(0)
    _, _, vt = np.linalg.svd(points - c, full_matrices=False)
    return c, vt[0], vt


def segment_direction(pts, start, d, length, t0, t1, radius, iters=4):
    """Direction of a limb segment of `pts` starting at `start`, refined from the guess `d`: a line through the centres of thin
    slices across the limb (a plain PCA of the surface points is unreliable when a segment is short and thick, like a thigh)."""
    d = d / np.linalg.norm(d)
    for _ in range(iters):
        rel = pts - start
        t = rel @ d
        radial = np.linalg.norm(rel - np.outer(t, d), axis=1)
        centres = []
        for tk in np.linspace(t0, t1, 9) * length:
            sel = (np.abs(t - tk) < 0.012) & (radial < radius)
            if sel.sum() >= 6:
                centres.append(pts[sel].mean(0))
        if len(centres) < 4:
            break
        centres = np.array(centres)
        c, axis, _ = line_fit(centres)
        if axis @ d < 0:
            axis = -axis
        far = c + axis * ((start + d * length - c) @ axis)
        nd = far - start
        nd /= np.linalg.norm(nd)
        if np.arccos(np.clip(nd @ d, -1, 1)) < 1e-4:
            d = nd
            break
        d = nd
    return d


def _centre(pts, sel):
    return pts[sel].mean(0) if sel.sum() >= 6 else None


def arm_curve(pts, shoulder, side):
    """Centre line of a stylized arm from the shoulder to the finger tips: centres of slices across the shoulder->tip line."""
    arm = pts[(pts[:, 0] * side) > 0.0]
    tip = arm[np.argmax(arm[:, 0] * side)]
    a = tip - shoulder
    reach = np.linalg.norm(a)
    a /= reach
    rel = arm - shoulder
    t = rel @ a
    radial = np.linalg.norm(rel - np.outer(t, a), axis=1)
    curve = [shoulder]
    for tk in np.arange(0.06, reach - 0.02, 0.015):
        c = _centre(arm, (np.abs(t - tk) < 0.008) & (radial < 0.10))
        if c is not None:
            curve.append(c)
    return np.array(curve)


def along(curve, dist):
    """Point at arc length `dist` along a polyline."""
    seg = np.linalg.norm(np.diff(curve, axis=0), axis=1)
    acc = np.concatenate([[0], np.cumsum(seg)])
    k = int(np.clip(np.searchsorted(acc, dist) - 1, 0, len(seg) - 1))
    f = (dist - acc[k]) / max(seg[k], 1e-9)
    return curve[k] + (curve[k + 1] - curve[k]) * f


def arc_at(curve, p):
    """Arc length along a polyline of the point of the polyline closest to p."""
    seg = np.diff(curve, axis=0)
    ln = np.linalg.norm(seg, axis=1)
    acc = np.concatenate([[0], np.cumsum(ln)])
    t = np.clip(((p - curve[:-1]) * seg).sum(1) / np.maximum(ln ** 2, 1e-12), 0, 1)
    d = np.linalg.norm(curve[:-1] + seg * t[:, None] - p, axis=1)
    k = int(np.argmin(d))
    return acc[k] + ln[k] * t[k]


def rough_shoulder(pts, side):
    """A start for the arm's centre line before any skeleton is fitted: the middle of the arm 21 cm from the mid-plane."""
    s = pts[np.abs(pts[:, 0] * side - 0.21) < 0.006]
    s = s[s[:, 1] > 0.7 * pts[:, 1].max()]
    return np.array([0.21 * side, (s[:, 1].min() + s[:, 1].max()) / 2, (s[:, 2].min() + s[:, 2].max()) / 2])


def find_wrist(pts, curve, side):
    """Arc length (along `curve`) and centre of the wrist: 1.5 cm before the point where the arm, seen from the front, starts
    to widen into the hand (1.3 times the narrowest forearm width so far, in 2 cm thick slices). Measured on the stylized surface itself: the
    MakeHuman hand is a much smaller share of the arm than a cartoon hand, so its proportions cannot place the wrist."""
    arm = pts[(pts[:, 0] * side) > 0.0]
    reach = np.linalg.norm(np.diff(curve, axis=0), axis=1).sum() + 0.02
    ss = np.arange(0.45 * reach, reach - 0.06, 0.004)
    ws = []
    for s in ss:
        p = along(curve, s)
        d = along(curve, s + 0.03) - along(curve, s - 0.03)
        d /= np.linalg.norm(d)
        u = np.cross(d, [0.0, 0.0, 1.0])
        u /= np.linalg.norm(u)
        rel = arm - p
        t = rel @ d
        rad = rel - np.outer(t, d)
        sel = (np.abs(t) < 0.01) & (np.linalg.norm(rad, axis=1) < 0.09)
        ws.append(np.ptp(rad[sel] @ u) if sel.sum() >= 8 else np.nan)
    ws = np.array(ws)
    # a median of three slices: the simplified mesh leaves a few slices with too few points
    med = np.array([np.nanmedian(ws[max(i - 1, 0):i + 2]) for i in range(len(ws))])
    lo = np.minimum.accumulate(np.where(np.isfinite(med), med, np.inf))
    # the hand: wider than 1.3 times the narrowest forearm so far, and staying so for the next 1.2 cm
    wide = med >= 1.3 * lo
    hand = np.array([wide[i:i + 4].all() for i in range(len(wide))])
    k = int(np.argmax(hand))
    if k == 0:
        raise ValueError('no hand found along the arm')
    th = 1.3 * lo[k]
    f = (th - med[k - 1]) / max(med[k] - med[k - 1], 1e-9)
    s_w = ss[k - 1] + (ss[k] - ss[k - 1]) * np.clip(f, 0, 1) - 0.015
    return s_w, along(curve, s_w)


def shrink_hand(pts, curve, s_w, factor, side):
    """Scales one hand about the wrist centre by `factor`, blended in over the last 3 cm of the forearm so there is no step."""
    W = along(curve, s_w)
    d = W - along(curve, s_w - 0.06)
    d /= np.linalg.norm(d)
    out = pts.copy()
    sel = (pts[:, 0] * side) > 0.25
    t = (pts[sel] - W) @ d
    x = np.clip((t + 0.03) / 0.04, 0, 1)
    f = x * x * (3 - 2 * x)
    out[sel] = W + (pts[sel] - W) * (1.0 - (1.0 - factor) * f)[:, None]
    return out


def fit_arm(mh, joints, weights, sk, target_pts, side, wrist):
    """Scales one MakeHuman arm (mesh and joints) to the stylized arm in two parts: shoulder to wrist about the shoulder, and
    the hand about the wrist, so the MakeHuman wrist lands on the stylized wrist and its finger tips on the stylized ones.
    (A cartoon hand is about 38% of the arm, a MakeHuman one 29%: one factor for the whole arm, as the first version of this
    pipeline did, put the wrist joint 8 to 13 cm out on the palm and the hands bent in the middle when the arms came down.)
    Call before the rest pose is taken. Returns the two factors."""
    pre = 'Left' if side > 0 else 'Right'
    jp = sk.joint_positions()
    names = (f'{pre}Arm', f'{pre}ForeArm', f'{pre}Hand', f'{pre}HandMiddle1', f'{pre}HandMiddle2', f'{pre}HandMiddle3',
             f'{pre}HandMiddle4')
    chain = [jp[sk.index[n]] for n in names]
    l12 = np.linalg.norm(chain[1] - chain[0]) + np.linalg.norm(chain[2] - chain[1])
    lh = sum(np.linalg.norm(b - a) for a, b in zip(chain[2:], chain[3:]))
    curve = arm_curve(target_pts, chain[0], side)
    reach = np.linalg.norm(np.diff(curve, axis=0), axis=1).sum() + 0.02
    s_w = arc_at(curve, wrist)
    k1, k2 = s_w / l12, (reach - s_w) / lh
    dense = dense_weights(joints, weights, len(sk.names))
    for root, k in ((f'{pre}Arm', k1), (f'{pre}Hand', k2)):
        a = sk.index[root]
        below = [j for j in range(len(sk.names)) if j != a and _descends(sk, j, a)]
        jp = sk.joint_positions()
        S = jp[a].copy()
        w = dense[:, [a] + below].sum(1)
        mh[:] = S + (mh - S) * (1.0 + (k - 1.0) * w)[:, None]
        new = jp.copy()
        new[below] = S + (jp[below] - S) * k
        sk.set_world_positions(new)
    return k1, k2


def _descends(sk, j, a):
    while j >= 0:
        j = sk.parent[j]
        if j == a:
            return True
    return False


def pose_to(mh, sk, target_pts, side, wrist):
    """Turns the MakeHuman arm and leg of one side (+1 left, -1 right) so they point like the stylized body's: the wrist joint
    onto the stylized wrist (see find_wrist), the elbow at the MakeHuman share of the shoulder-to-wrist length."""
    pre = 'Left' if side > 0 else 'Right'
    jp = sk.joint_positions()
    S, E, Wr = (jp[sk.index[n]] for n in (f'{pre}Arm', f'{pre}ForeArm', f'{pre}Hand'))
    l1, l2 = np.linalg.norm(E - S), np.linalg.norm(Wr - E)
    curve = arm_curve(target_pts, S, side)
    s_w = arc_at(curve, wrist)
    elbow = along(curve, s_w * l1 / (l1 + l2))
    sk.rotate_world(f'{pre}Arm', rotation_between(E - S, elbow - S))
    jp = sk.joint_positions()
    E, Wr = jp[sk.index[f'{pre}ForeArm']], jp[sk.index[f'{pre}Hand']]
    sk.rotate_world(f'{pre}ForeArm', rotation_between(Wr - E, wrist - E))
    # legs: nearly vertical, so horizontal slices
    jp = sk.joint_positions()
    Hp, K, A = (jp[sk.index[n]] for n in (f'{pre}UpLeg', f'{pre}Leg', f'{pre}Foot'))
    leg = target_pts[((target_pts[:, 0] * side) > 0.02) & ((target_pts[:, 0] * side) < 0.32)]
    def ring(y):
        return _centre(leg, np.abs(leg[:, 1] - y) < 0.01)
    knee = ring(K[1])
    sk.rotate_world(f'{pre}UpLeg', rotation_between(K - Hp, knee - Hp))
    jp = sk.joint_positions()
    K, A = jp[sk.index[f'{pre}Leg']], jp[sk.index[f'{pre}Foot']]
    low = ring(A[1] + 0.06)
    shin = low - knee
    sk.rotate_world(f'{pre}Leg', rotation_between(A - K, shin))
    return curve


def hand_frame(pts, wrist, d, thumb_hint=None):
    """Frame of a hand from its points past the wrist: long axis, thumb direction (across the palm) and palm normal."""
    rel = pts - wrist
    t = rel @ d
    sel = (t > 0.005) & (t < 0.22) & (np.linalg.norm(rel - np.outer(t, d), axis=1) < 0.10)
    h = pts[sel]
    c, _, vt = line_fit(h)
    # long axis: wrist -> finger tips (the farthest points); palm normal: the thinnest direction of the hand
    th = (h - wrist) @ d
    tips = h[th > np.percentile(th, 85)].mean(0)
    axis = tips - wrist
    axis /= np.linalg.norm(axis)
    normal = vt[2] - axis * (vt[2] @ axis)
    normal /= np.linalg.norm(normal)
    across = np.cross(normal, axis)
    if thumb_hint is not None:
        if (thumb_hint - c) @ across < 0:
            across = -across
    else:
        # the thumb sticks out on one side, nearer the wrist than the fingers
        rh = h - wrist
        ta = rh @ axis
        b = rh @ across
        near = (ta > 0.02) & (ta < 0.08)
        if near.sum() and b[near].max() < -b[near].min():
            across = -across
    normal = np.cross(axis, across)
    return np.stack([axis, across, normal], 1), c


def roll_hands(sk, mh_posed, mh_dense, target_pts, side, share=0.5):
    """Turns the hand (and part of the forearm twist) so the MakeHuman palm faces like the stylized palm."""
    pre = 'Left' if side > 0 else 'Right'
    jp = sk.joint_positions()
    wrist = jp[sk.index[f'{pre}Hand']]
    d = wrist - jp[sk.index[f'{pre}ForeArm']]
    d /= np.linalg.norm(d)
    hand_bones = [k for k, n in enumerate(sk.names) if n.startswith(f'{pre}Hand')]
    thumb_bones = [k for k, n in enumerate(sk.names) if n.startswith(f'{pre}HandThumb')]
    mh_hand = mh_posed[mh_dense[:, hand_bones].sum(1) > 0.5]
    thumb = mh_posed[mh_dense[:, thumb_bones].sum(1) > 0.5].mean(0)
    fm, _ = hand_frame(mh_hand, wrist, d, thumb_hint=thumb)
    side_pts = target_pts[(target_pts[:, 0] * side) > 0.0]
    # the stylized bodies stand with open palms forward, so their thumbs point away from the body, across the arm in the
    # front plane: outwards in an A-pose, up in a T-pose
    fq, cq = hand_frame(side_pts, wrist, d)
    fq, _ = hand_frame(side_pts, wrist, d, thumb_hint=cq + side * np.cross([0.0, 0.0, 1.0], d))
    rot = fq @ fm.T
    # twist about the forearm axis shared with the forearm, the rest (and any bend) on the hand
    rv = R.from_matrix(rot).as_rotvec()
    twist = d * (rv @ d)
    tw = R.from_rotvec(twist * share).as_matrix()
    sk.rotate_world(f'{pre}ForeArm', tw)
    sk.rotate_world(f'{pre}Hand', rot @ tw.T)
    return np.degrees(np.linalg.norm(rv)), np.degrees(rv @ d)


def register(src, src_tri, dst, dst_tri, schedule, log=print):
    """Non-rigid registration of mesh `src` onto surface `dst`. Returns the moved `src` vertices."""
    n = len(src)
    L, _ = laplacian(n, src_tri)
    LtL = (L.T @ L).tocsr()
    dst_surf = Surface(dst, np.zeros((len(dst), 2)), dst_tri)
    dst_n = vertex_normals(dst, dst_tri)
    x = src.copy()
    for lam, steps, rev_w in schedule:
        for _ in range(steps):
            xn = vertex_normals(x, src_tri)
            # forward: every source vertex towards its closest point on the target
            t, b, dist = dst_surf.closest(x)
            cp = (dst[dst_tri[t]] * b[..., None]).sum(1)
            cn = (dst_n[dst_tri[t]] * b[..., None]).sum(1)
            ok = (np.einsum('ij,ij->i', xn, cn) > 0.3) & (dist < 0.12)
            wf = ok.astype(float)
            rows = [sp.diags(wf)]
            rhs = [wf[:, None] * (cp - x)]
            # backward: every target vertex pulls its closest source point (fills heads, hands and limbs that are bigger)
            if rev_w > 0:
                src_surf = Surface(x, np.zeros((n, 2)), src_tri)
                tt, bb, dd = src_surf.closest(dst)
                sn = (xn[src_tri[tt]] * bb[..., None]).sum(1)
                okr = (np.einsum('ij,ij->i', sn, dst_n) > 0.3) & (dd < 0.12)
                m = int(okr.sum())
                r = np.repeat(np.arange(m), 3)
                c = src_tri[tt[okr]].reshape(-1)
                B = sp.coo_matrix((bb[okr].reshape(-1), (r, c)), shape=(m, n)).tocsr()
                p = (x[src_tri[tt[okr]]] * bb[okr][..., None]).sum(1)
                rows.append(rev_w * B)
                rhs.append(rev_w * (dst[okr] - p))
            A = sp.vstack(rows).tocsr()
            Rh = np.concatenate(rhs, 0)
            M = (A.T @ A + lam * LtL + 1e-8 * sp.eye(n)).tocsc()
            solve = spla.factorized(M)
            atb = A.T @ Rh
            u = np.stack([solve(atb[:, k]) for k in range(3)], 1)
            x = x + u
        t, b, dist = dst_surf.closest(x)
        log(f'  lambda {lam:g}: median {np.median(dist) * 1000:.1f} mm, 95% {np.percentile(dist, 95) * 1000:.1f} mm')
    return x


def joint_from_surface(joint, surf_before, surf_after, k=40):
    """Where a joint goes when the surface around it moves: the mean move of its k closest surface points, weighted by distance."""
    tree = cKDTree(surf_before)
    d, idx = tree.query(joint, k=k)
    w = 1.0 / np.maximum(d, 1e-4) ** 2
    move = ((surf_after[idx] - surf_before[idx]) * w[..., None]).sum(1) / w.sum(1, keepdims=True)
    return joint + move


def centre_in_limb(pts, joint, axis, radius, half=0.012):
    """Moves a joint to the middle of the limb's cross-section through it (perpendicular to `axis`), keeping its place along the limb."""
    axis = axis / np.linalg.norm(axis)
    rel = pts - joint
    t = rel @ axis
    radial = rel - np.outer(t, axis)
    sel = (np.abs(t) < half) & (np.linalg.norm(radial, axis=1) < radius)
    if sel.sum() < 8:
        return joint
    u = np.cross(axis, [0.0, 0.0, 1.0] if abs(axis[2]) < 0.9 else [1.0, 0.0, 0.0])
    u /= np.linalg.norm(u)
    v = np.cross(axis, u)
    ru, rv = radial[sel] @ u, radial[sel] @ v
    return joint + u * (ru.min() + ru.max()) / 2 + v * (rv.min() + rv.max()) / 2


def place_joints(sk, posed, reg, target, wrists):
    """Joint places for the registered body: the surface displacement around each joint, then the spine and head on the
    mid-plane in the middle of the body's depth, and elbows, wrists, knees and ankles in the middle of their limb; the wrists
    on the measured stylized wrists ({'Left': point, 'Right': point})."""
    jp = sk.joint_positions()
    new = joint_from_surface(jp, posed, reg)
    for name in ('Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head'):
        k = sk.index[name]
        # the neck joint sits about level with the jaw: its slice would take in the chin, so the neck's depth is read 3.5 cm
        # lower, on the neck alone (on the second pair of bodies the jaw slice put the joint 4.5 cm in front of the neck)
        y = new[k, 1] - (0.035 if name == 'Neck' else 0.0)
        sl = target[(np.abs(target[:, 1] - y) < 0.01) & (np.abs(target[:, 0]) < 0.12)]
        new[k, 0] = 0.0
        new[k, 2] = (sl[:, 2].min() + sl[:, 2].max()) / 2
    for side in ('Left', 'Right'):
        for name, parent, radius in (('ForeArm', 'Arm', 0.08), ('Hand', 'ForeArm', 0.06), ('Leg', 'UpLeg', 0.11), ('Foot', 'Leg', 0.08)):
            k, p = sk.index[side + name], sk.index[side + parent]
            if name == 'Hand':
                new[k] = wrists[side]
            new[k] = centre_in_limb(target, new[k], new[k] - new[p], radius)
    return new
