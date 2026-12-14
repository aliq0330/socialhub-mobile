"""Hands of the stylized bodies from the owner's Meshy hand model (one open left hand with a piece of forearm, no skeleton).

The cartoon hands of the Meshy bodies are cut off just behind the wrist and this hand is put in their place (mirrored for the
right side), oriented like the old hand (palm forward), at the old hand's length times --hand-scale. The two cut rings are
matched in shape and zipped together. The hand gets its own finger skeleton: the four joints of every finger (MakeHuman
names: <side>Hand<Finger>1..4 = knuckle, middle joint, end joint, tip; for the thumb the base joint near the wrist, knuckle,
end joint, tip) are placed on the centre lines of this hand's fingers, and its vertices get finger weights, so the fingers
bend with the clips instead of following the hand rigidly.

Source frame (checked by `analyse`): fingers point to +y, the back of the hand faces +z, the thumb is on +x (a left hand).
The source GLB stays outside the repository (RULES.md M.3); only the built bodies are committed."""
import numpy as np
import scipy.sparse as sp
from scipy.sparse.csgraph import connected_components

import body_prepare
import rig
import texture as T

FINGERS = ('Thumb', 'Index', 'Middle', 'Ring', 'Pinky')
CUT = -0.012          # the seam: this far (metres) behind the wrist, along the forearm


def smooth(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


def unit(v):
    return v / np.linalg.norm(v, axis=-1, keepdims=True)


def adjacency(n, tri):
    i = np.concatenate([tri[:, 0], tri[:, 1], tri[:, 2]])
    j = np.concatenate([tri[:, 1], tri[:, 2], tri[:, 0]])
    a = sp.coo_matrix((np.ones(len(i)), (i, j)), shape=(n, n)).tocsr()
    return ((a + a.T) > 0).astype(np.float64)


def load(path, tris):
    """The source hand: analysed at full detail, cut 2.5 cm behind the wrist (the forearm is the body's) and simplified to
    `tris` triangles. Returns (welded positions, triangles, analysis, the full-detail surface for colour)."""
    pos, uv, tri, img = body_prepare.load_meshy(path)
    P0, F0, _ = T.weld(pos, tri, 1e-5)
    info = analyse(P0, F0)
    keep = (pos[tri].mean(1) @ info['axis']) > info['wrist'] @ info['axis'] - 0.15 * info['length']
    p, u, f, src, welded = body_prepare.simplify(pos, uv, tri[keep], tris, None, 0)
    P, F, _ = T.weld(p, f)
    # simplify leaves unreferenced vertices of the cut-away forearm out already; keep the largest piece only
    lab = _components(adjacency(len(P), F), np.ones(len(P), bool))
    big = np.argmax(np.bincount(lab))
    used = lab[F[:, 0]] == big
    P, F, _ = _compact(P, F[used])
    return P, F, info, (pos, uv, tri, img)


def _compact(P, F):
    used = np.unique(F)
    remap = -np.ones(len(P), int)
    remap[used] = np.arange(len(used))
    return P[used], remap[F], used


# ------------------------------------------------------------------------------------------------ the source hand

def _components(A, mask):
    idx = np.nonzero(mask)[0]
    _, lab = connected_components(A[idx][:, idx], directed=False)
    full = -np.ones(A.shape[0], int)
    full[idx] = lab
    return full


def _centre_line(P, sel, axis, tip_t, step):
    """Centres of slices across a finger (points `sel`), from its tip down, along `axis`."""
    pts = P[sel]
    t = pts @ axis
    out = []
    for tk in np.arange(tip_t - step, t.min(), -step):
        s = np.abs(t - tk) < step / 2
        if s.sum() >= 6:
            out.append((pts[s].min(0) + pts[s].max(0)) / 2)
    return np.array(out)


def analyse(P, F):
    """Wrist, frame, finger tips, webs and joints of the source hand (in source units).

    Every finger is the part above its web: the highest level at which it is a mesh piece of its own (no other tip in it).
    From the web-to-tip length F of a finger the joints follow average human proportions: end joint 0.30 F and middle joint
    0.66 F from the tip, the knuckle 1.22 F from the tip, inside the palm on the line of the finger. Thumb (web-to-tip T):
    end joint 0.52 T and knuckle 1.07 T from the tip, its base joint 0.8 T further towards the thumb side of the wrist."""
    n = len(P)
    A = adjacency(n, F)
    axis = np.array([0.0, 1.0, 0.0])
    # tips: the middle finger is the highest point; the others the highest points of the separate pieces near the top
    top = _components(A, P[:, 1] > 0.6 * P[:, 1].max())
    tips = {}
    for lab in np.unique(top[top >= 0]):
        k = np.nonzero(top == lab)[0]
        tips[int(k[np.argmax(P[k, 1])])] = P[k, 0].mean()
    if len(tips) != 4:
        raise ValueError(f'expected 4 finger tips, found {len(tips)}')
    order = sorted(tips, key=lambda k: tips[k], reverse=True)     # +x (index, next to the thumb) to -x (pinky)
    names = dict(zip(('Index', 'Middle', 'Ring', 'Pinky'), order))
    # the thumb: the farthest point out on +x, a little up
    names['Thumb'] = int(np.argmax(P @ unit(np.array([1.0, 0.25, 0.0]))))
    if P[names['Thumb'], 0] < P[names['Index'], 0]:
        raise ValueError('the thumb is not on +x: not a left hand seen from the back')
    # wrist: where the forearm starts to widen into the hand (as rig.find_wrist), on the y axis
    ys = np.arange(P[:, 1].min() + 0.1, P[names['Thumb'], 1], 0.01)
    w = np.array([np.ptp(P[np.abs(P[:, 1] - y) < 0.006, 0]) for y in ys])
    lo = np.minimum.accumulate(w)
    k = int(np.argmax((w >= 1.3 * lo) & (np.arange(len(w)) > 3)))
    span = P[names['Middle'], 1] - ys[k]
    y_w = ys[k] - 0.09 * span                     # ~1.5 cm before the widening on a 17 cm hand
    ring = P[np.abs(P[:, 1] - y_w) < 0.01]
    wrist = (ring.min(0) + ring.max(0)) / 2
    wrist[1] = y_w
    # webs: lower a cut level until the finger's piece takes in another tip
    tip_idx = {f: names[f] for f in FINGERS}
    web = {}
    for f in FINGERS:
        d = axis if f != 'Thumb' else unit(P[tip_idx[f]] - wrist)
        others = [tip_idx[g] for g in FINGERS if g != f]
        tt = P[tip_idx[f]] @ d
        level = None
        for lv in np.arange(tt - 0.1, (wrist @ d), -0.01):
            lab = _components(A, (P @ d) > lv)
            if any(lab[o] == lab[tip_idx[f]] and lab[o] >= 0 for o in others):
                break
            level = lv
        web[f] = level
    joints, pieces = {}, {}
    for f in FINGERS:
        tip = P[tip_idx[f]]
        d0 = axis if f != 'Thumb' else unit(tip - wrist)
        lab = _components(A, (P @ d0) > web[f])
        sel = lab == lab[tip_idx[f]]
        pieces[f] = sel
        line = _centre_line(P, sel, d0, tip @ d0, 0.01)
        # the finger's own direction: a line through its slice centres
        c = line.mean(0)
        _, _, vt = np.linalg.svd(line - c)
        d = vt[0] * np.sign(vt[0] @ d0)
        Fl = (tip - c) @ d + (c - line[-1]) @ d
        base = tip - d * Fl                       # the web, on the finger's line

        def on_line(dist):
            q = tip - d * dist
            s = sel & (np.abs((P - q) @ d) < 0.012)
            return (P[s].min(0) + P[s].max(0)) / 2 if s.sum() >= 6 else q
        if f == 'Thumb':
            ip, mcp = on_line(0.52 * Fl), tip - d * 1.07 * Fl
            # the base of the thumb's metacarpal: towards the thumb side of the wrist, 1.5 cm past it
            side = wrist + np.array([0.7 * np.ptp(ring[:, 0]) / 2, 0.09 * span, 0.0])
            cmc = mcp + unit(side - mcp) * 0.8 * Fl
            joints[f] = np.stack([cmc, mcp, ip, tip])
        else:
            dip, pip = on_line(0.30 * Fl), on_line(0.66 * Fl)
            mcp = tip - d * 1.22 * Fl
            # inside the palm: the middle of the palm's thickness there
            s = np.linalg.norm((P - mcp)[:, :2], axis=1) < 0.03
            if s.sum() >= 6:
                mcp[2] = (P[s, 2].min() + P[s, 2].max()) / 2
            joints[f] = np.stack([mcp, pip, dip, tip])
        del base
    return dict(wrist=wrist, axis=axis, thumb=np.array([1.0, 0.0, 0.0]), back=np.array([0.0, 0.0, 1.0]), joints=joints,
                pieces=pieces, web=web, tips=tip_idx, length=P[names['Middle'], 1] - wrist[1])


def finger_weights(P, F, info):
    """Per vertex of the source hand: weights over the hand bone and the finger bones, as {'Hand': w, 'Index1': w, ...}.

    A vertex belongs to the finger whose bone line is nearest; along a finger its weight moves from one bone to the next
    over a short band round each joint; at the knuckles it blends into the hand. Then a light smoothing over the mesh."""
    J = info['joints']
    segs = []          # (bone name, a, b, radius of the band at a)
    for f in FINGERS:
        j = J[f]
        for k in range(3):
            segs.append((f'{f}{k + 1}', j[k], j[k + 1]))
    names = ['Hand'] + [s[0] for s in segs]
    W = np.zeros((len(P), len(names)))
    # distance to every finger's chain (knuckle to tip) and the position along it
    best = np.full(len(P), np.inf)
    owner = np.full(len(P), -1)
    for fi, f in enumerate(FINGERS):
        j = J[f]
        for k in range(3):
            a, b = j[k], j[k + 1]
            ab = b - a
            t = np.clip(((P - a) @ ab) / (ab @ ab), 0, 1)
            d = np.linalg.norm(P - (a + np.outer(t, ab)), axis=1)
            better = d < best
            best[better] = d[better]
            owner[better] = fi
    for fi, f in enumerate(FINGERS):
        j = J[f]
        sel = owner == fi
        lens = np.linalg.norm(np.diff(j, axis=0), axis=1)
        acc = np.concatenate([[0], np.cumsum(lens)])
        d = unit(j[-1] - j[0])
        # arc position along the chain from the projection on each segment (the closest one)
        s = np.zeros(sel.sum())
        bd = np.full(sel.sum(), np.inf)
        Q = P[sel]
        for k in range(3):
            ab = j[k + 1] - j[k]
            t = ((Q - j[k]) @ ab) / (ab @ ab)
            tc = np.clip(t, 0, 1)
            dd = np.linalg.norm(Q - (j[k] + np.outer(tc, ab)), axis=1)
            m = dd < bd
            bd[m] = dd[m]
            s[m] = acc[k] + t[m] * lens[k]
        del d
        # bone k gets the stretch between joint k and k+1, with a band of 0.2 x the shorter bone round each joint;
        # before the first joint (the knuckle) the hand bone, blended over a wider band (the knuckle skin moves with both)
        cols = [names.index(f'{f}{k + 1}') for k in range(3)]
        prev = np.ones(len(s))
        out = np.zeros((len(s), 4))
        for k, jt in enumerate(acc[:3]):
            band = (0.45 if k == 0 else 0.2) * min(lens[max(k - 1, 0)], lens[k])
            nxt = smooth((s - (jt - band)) / (2 * band))
            out[:, k] = prev - nxt      # the part before joint k goes to the previous bone (or the hand for k=0)
            prev = nxt
        out[:, 3] = prev
        W[np.ix_(np.nonzero(sel)[0], [0] + cols)] = out
    W[owner < 0, 0] = 1.0
    # the palm: far from any finger chain (beyond its own thickness) it is the hand
    radius = 0.06 * info['length'] / 1.0
    far = smooth((best - radius) / radius)
    W = W * (1 - far)[:, None]
    W[:, 0] += far
    a = adjacency(len(P), F)
    deg = np.asarray(a.sum(1)).ravel()
    for _ in range(3):
        W = 0.5 * W + 0.5 * (a @ W) / deg[:, None]
    W /= W.sum(1, keepdims=True)
    return names, W


# ------------------------------------------------------------------------------------------------ onto the body

def boundary_loops(F):
    """Closed boundary loops of a triangle mesh, each as an ordered vertex list."""
    e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]])
    key = np.sort(e, 1)
    _, inv, cnt = np.unique(key, axis=0, return_inverse=True, return_counts=True)
    b = e[cnt[inv.ravel()] == 1]
    nxt = {int(a): int(c) for a, c in b}
    loops, seen = [], set()
    for start in nxt:
        if start in seen:
            continue
        loop, v = [], start
        while v not in seen and v in nxt:
            seen.add(v)
            loop.append(v)
            v = nxt[v]
        if v == start and len(loop) > 2:
            loops.append(np.array(loop))
    return loops


def _ring(P, loop, O, u, v):
    q = P[loop] - O
    th = np.arctan2(q @ v, q @ u)
    r = np.hypot(q @ u, q @ v)
    o = np.argsort(th)
    return th[o], r[o], loop[o]


def _interp_periodic(x, xp, fp):
    return np.interp(x, np.concatenate([xp - 2 * np.pi, xp, xp + 2 * np.pi]), np.concatenate([fp, fp, fp]))


def body_frame(Pb, side):
    """The stylized wrist (rig.find_wrist), the forearm direction there, the old hand's thumb direction (across the arm,
    square to it) and the old hand's length from the wrist."""
    curve = rig.arm_curve(Pb, rig.rough_shoulder(Pb, side), side)
    s_w, W = rig.find_wrist(Pb, curve, side)
    d = unit(W - rig.along(curve, s_w - 0.05))
    side_pts = Pb[(Pb[:, 0] * side) > 0.0]
    fq, cq = rig.hand_frame(side_pts, W, d)
    fq, _ = rig.hand_frame(side_pts, W, d, thumb_hint=cq + side * np.cross([0.0, 0.0, 1.0], d))
    across = unit(fq[:, 1] - d * (fq[:, 1] @ d))
    rel = side_pts - W
    t = rel @ d
    near = (t > 0) & (np.linalg.norm(rel - np.outer(t, d), axis=1) < 0.12)
    return W, d, across, float(t[near].max())


def graft(Pb, Fb, side, hand, scale, cut=CUT, blend=0.05):
    """Replaces one cartoon hand of the body (Pb, Fb) with the source hand. `hand` = (P, F, info, weights names, weights).
    Returns the new mesh, where its vertices come from, the hand's finger weights, its joints (world) and the transform
    for the colour lookup."""
    Ph, Fh, info, wnames, Wh = hand
    W, d, across, L_old = body_frame(Pb, side)
    normal = np.cross(d, across)
    m = np.array([side, 1.0, 1.0])
    # source frame: fingers, thumb, cross(fingers, thumb); mirrored for the right hand
    a_s, th_s = info['axis'], info['thumb'] * m
    Fs = np.stack([a_s, th_s, np.cross(a_s, th_s)], 1)
    Ft = np.stack([d, across, np.cross(d, across)], 1)
    Rm = Ft @ Fs.T
    k = L_old * scale / info['length']
    Ws = info['wrist'] * m

    def to_body(x):
        return W + ((x * m - Ws) * k) @ Rm.T

    H = to_body(Ph)
    FH = Fh[:, ::-1] if side < 0 else Fh.copy()
    # cut both just behind the wrist
    tb = (Pb - W) @ d
    region = (Pb[:, 0] * side) > 0.25
    drop = (tb[Fb].mean(1) > cut) & region[Fb].all(1)
    Fb2 = Fb[~drop]
    th_ = (H - W) @ d
    FH = FH[th_[FH].mean(1) > cut]
    H, FH, used = _compact(H, FH)
    Wsub = Wh[used]
    lb = [l for l in boundary_loops(Fb2) if np.abs(tb[l] - cut).mean() < 0.02 and (Pb[l, 0] * side).min() > 0.25]
    lh = [l for l in boundary_loops(FH) if np.abs(((H[l] - W) @ d) - cut).mean() < 0.02]
    if len(lb) != 1 or len(lh) != 1:
        raise ValueError(f'cut rings: body {len(lb)}, hand {len(lh)}')
    lb, lh = lb[0], lh[0]
    Pb = Pb.copy()
    Pb[lb] -= np.outer(((Pb[lb] - W) @ d) - cut, d)
    H[lh] -= np.outer(((H[lh] - W) @ d) - cut, d)
    Ob = Pb[lb].mean(0)
    Oh = H[lh].mean(0)
    tb_, rb, _ = _ring(Pb, lb, Ob, across, normal)
    th_r, rh, _ = _ring(H, lh, Oh, across, normal)
    # the hand's ring takes the body ring's shape, fading out over `blend` towards the fingers
    t = (H - W) @ d
    f = smooth((t - cut) / blend)
    q = H - Oh
    ang = np.arctan2(q @ normal, q @ across)
    rho = _interp_periodic(ang, tb_, rb) / np.maximum(_interp_periodic(ang, th_r, rh), 1e-6)
    radial = q - np.outer(q @ d, d)
    move = (radial * ((rho - 1.0) * (1 - f))[:, None]) + np.outer(1 - f, Ob - Oh - d * ((Ob - Oh) @ d))
    H = H + move
    # zip the two rings
    tb_, _, ob = _ring(Pb, lb, Ob, across, normal)
    th2, _, oh = _ring(H, lh, Ob, across, normal)
    nb = len(Pb)
    zip_ = []
    i = j = 0
    while i < len(ob) or j < len(oh):
        a_b, n_b = ob[i % len(ob)], ob[(i + 1) % len(ob)]
        a_h, n_h = oh[j % len(oh)] + nb, oh[(j + 1) % len(oh)] + nb
        ang_b = tb_[(i + 1) % len(ob)] + (2 * np.pi if i + 1 >= len(ob) else 0)
        ang_h = th2[(j + 1) % len(oh)] + (2 * np.pi if j + 1 >= len(oh) else 0)
        if j >= len(oh) or (i < len(ob) and ang_b <= ang_h):
            zip_.append([a_b, n_b, a_h])
            i += 1
        else:
            zip_.append([a_b, n_h, a_h])
            j += 1
    zip_ = np.array(zip_)
    P = np.concatenate([Pb, H])
    # outward: the zip's normals point away from the arm's axis
    nz = np.cross(P[zip_[:, 1]] - P[zip_[:, 0]], P[zip_[:, 2]] - P[zip_[:, 0]])
    out = P[zip_].mean(1) - Ob
    if (np.einsum('ij,ij->i', nz, out) < 0).mean() > 0.5:
        zip_ = zip_[:, ::-1]
    F = np.concatenate([Fb2, FH + nb, zip_])
    P, F, used2 = _compact(P, F)
    joints = {f: to_body(info['joints'][f]) for f in FINGERS}
    xform = dict(W=W, R=Rm, k=k, Ws=Ws, m=m)
    # used2: for every vertex of the new mesh, its index in [old body vertices, hand vertices]; the hand vertices' finger
    # weights are Wsub (in hand vertex order)
    return P, F, used2, nb, Wsub, joints, xform


def graft_both(Pb, Fb, hand, scale, n_joints, joint_index):
    """Both hands. Returns the mesh, per-vertex hand weights over the whole skeleton (n x n_joints; zero rows off the
    hands), the finger joints {joint name: world position}, the wrists and the colour transforms."""
    P, F, info, wnames, Wh = hand
    HW = np.zeros((len(Pb), n_joints))
    side_of = np.zeros(len(Pb), np.int8)
    joints, wrists, xforms = {}, [], []
    for side in (1, -1):
        pre = 'Left' if side > 0 else 'Right'
        cols = [joint_index[pre + ('Hand' if n == 'Hand' else 'Hand' + n)] for n in wnames]
        Pb, Fb, used, nb, Wsub, J, xf = graft(Pb, Fb, side, hand, scale)
        add = np.zeros((len(Wsub), n_joints))
        add[:, cols] = Wsub
        HW = np.concatenate([HW, add])[used]
        side_of = np.concatenate([side_of, np.full(len(Wsub), side, np.int8)])[used]
        for f in FINGERS:
            for k in range(4):
                joints[f'{pre}Hand{f}{k + 1}'] = J[f][k]
        wrists.append(xf['W'])
        xforms.append(xf)
    return Pb, Fb, HW, side_of, joints, np.array(wrists), xforms
