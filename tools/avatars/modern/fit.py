"""Puts a tailored garment (worn by its own mannequin, arms hanging) on one of our bodies.

Our body takes the garment's own pose, the garment is laid on it, pushed off the skin as one soft cloth, given the body's joints and brought back to the
rest pose. So a hanging sleeve is what the tailor drew when the arm hangs, which is how the avatars stand.
"""
import json
import re
import sys
from pathlib import Path

import numpy as np
import scipy.sparse as sp
import scipy.sparse.csgraph
import scipy.sparse.linalg as spl
import trimesh
from scipy.spatial import cKDTree

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / 'tools/free-clothes'))
from common import body, vnormals

S = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


class Figure:
    """A body with its weights per bone (fingers count as hand)."""

    def __init__(self, sex):
        B = self.B = body(sex)
        J = B.names.index
        remap = np.arange(len(B.names))
        for i, n in enumerate(B.names):
            m = re.match(r'(Left|Right)Hand(Thumb|Index|Middle|Ring|Pinky)\d', n)
            if m:
                remap[i] = J(m[1] + 'Hand')
        self.sex, self.J, self.n = sex, J, len(B.names)
        self.W = np.zeros((len(B.pos), self.n))
        for k in range(4):
            np.add.at(self.W, (np.arange(len(B.pos)), remap[B.J[:, k]]), B.W[:, k])
        self.W /= self.W.sum(1, keepdims=True)
        arm = [J(s + x) for s in ('Left', 'Right') for x in ('Arm', 'ForeArm', 'Hand')]
        self.arm = self.W[:, arm].sum(1)
        self.names = B.names

    def pose(self, down):
        """Bone matrices with both arms turned to the direction `down` (left arm; the right one mirrored)."""
        J, jp = self.J, self.B.jp
        M = np.tile(np.eye(4), (self.n, 1, 1))
        if down is None:
            return M
        for side, sg in (('Left', 1), ('Right', -1)):
            a = jp[side + 'Arm']
            d0 = unit(jp[side + 'Hand'] - a)
            d1 = unit(np.array([sg * down[0], down[1], down[2]]))
            ax = np.cross(d0, d1)
            s, c = np.linalg.norm(ax), d0 @ d1
            ax /= s
            K = np.array([[0, -ax[2], ax[1]], [ax[2], 0, -ax[0]], [-ax[1], ax[0], 0]])
            ang = np.arctan2(s, c)
            sh = jp[side + 'Shoulder']
            part = .10  # the collar bone goes a little with the arm
            R0 = np.eye(3) + np.sin(ang * part) * K + (1 - np.cos(ang * part)) * K @ K
            R1 = np.eye(3) + np.sin(ang) * K + (1 - np.cos(ang)) * K @ K
            M[J(side + 'Shoulder'), :3, :3], M[J(side + 'Shoulder'), :3, 3] = R0, sh - R0 @ sh
            to = R0 @ a + sh - R0 @ sh
            for b in [i for i, n in enumerate(self.names) if n.startswith(side) and re.search('Arm|Hand', n)]:
                M[b, :3, :3], M[b, :3, 3] = R1, to - R1 @ a
        return M

    def idle(self):
        """As the avatar really stands in the app (stance.mjs)."""
        d = json.loads((Path(__file__).parent / f'stance_{self.sex}.json').read_text())
        key = {re.sub(r'^mixamorig\d*:?', '', k): v for k, v in d.items()}
        M = np.array([np.array(key[n]).reshape(4, 4).T for n in self.names])
        k = np.linalg.det(M[0, :3, :3]) ** (1 / 3)  # the app draws the avatar a little smaller than it is made
        M[:, :3] /= k
        return M

    def stand(self, down):
        self.M = self.idle() if isinstance(down, str) else self.pose(down)
        A = np.einsum('vb,bij->vij', self.W, self.M)
        self.p = np.einsum('vij,vj->vi', A, np.c_[self.B.pos, np.ones(len(self.B.pos))])[:, :3]
        q, inv = np.unique(np.round(self.B.pos / 1e-5).astype(np.int64), axis=0, return_inverse=True)
        self.face = inv.ravel()[self.B.idx]
        v = np.zeros((len(q), 3))
        v[inv.ravel()] = self.p
        n = vnormals(v, self.face)
        # cloth lies over the hollows and the small forms of the skin: it is laid on a softened body
        a = trimesh.Trimesh(v, self.face, process=False)
        e = a.edges_unique
        A = sp.csr_matrix((np.ones(2 * len(e)), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(len(v),) * 2)
        A = sp.diags(1 / np.asarray(A.sum(1)).ravel()) @ A
        for _ in range(14):
            v = v * .4 + (A @ v) * .6 + n * 2.2e-4
        n = vnormals(v, self.face)
        self.mesh = trimesh.Trimesh(v, self.face, process=False)
        # even points on the skin, each with its soft normal and its weights
        rng = np.random.default_rng(1)
        pts, fi = trimesh.sample.sample_surface(self.mesh, 60000, seed=1)
        bar = trimesh.triangles.points_to_barycentric(self.mesh.triangles[fi], pts).clip(0, 1)
        w = np.zeros((len(q), self.n))
        w[inv.ravel()] = self.W
        self.s = pts
        self.sn = unit((n[self.face[fi]] * bar[..., None]).sum(1))
        self.sw = (w[self.face[fi]] * bar[..., None]).sum(1)
        arm = [self.J(s + x) for s in ('Left', 'Right') for x in ('Arm', 'ForeArm', 'Hand')]
        self.sarm = self.sw[:, arm].sum(1)
        self.whole = self.part(self.sw[:, [i for i, x in enumerate(self.names) if 'Hand' in x]].sum(1) < .3)  # a hand beside the hip dents no hem
        return self

    AGREE = .035

    def gap(self, p, only=None, look=None):
        """How far off the skin, and the skin's direction there. `look`: the way the cloth faces; a back that sank into the body is not taken for a front."""
        t, s, sn = self.whole if only is None else only
        if look is None:
            d, i = t[0].query(p, k=5)
        else:
            d, i = t[1].query(np.c_[p, look * self.AGREE], k=5)
        w = 1 / (d + 1e-3) ** 2
        w /= w.sum(1, keepdims=True)
        n = unit((sn[i] * w[..., None]).sum(1))
        c = (s[i] * w[..., None]).sum(1)
        return ((p - c) * n).sum(1), n

    def part(self, mask):
        s, n = self.s[mask], self.sn[mask]
        return (cKDTree(s), cKDTree(np.c_[s, n * self.AGREE])), s, n

    def near(self, p, mask):
        s = self.s[mask]
        d, i = cKDTree(s).query(p, k=12)
        w = np.exp(-.5 * (d / np.maximum(d[:, :1] * .6, .012)) ** 2)
        w /= w.sum(1, keepdims=True)
        return (self.sw[mask][i] * w[..., None]).sum(1)


def graph(p, f, group, reach=.006):
    """Neighbours: along the cloth, and across the seams where two pieces lie on each other (never from a hanging sleeve to the side it touches)."""
    e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]])
    d, i = cKDTree(p).query(p, k=min(7, len(p)))
    j = np.repeat(np.arange(len(p)), i.shape[1] - 1)
    m = d[:, 1:].ravel() < reach
    k = i[:, 1:].ravel()
    m &= group[j] == group[k]
    e = np.concatenate([e, np.stack([j[m], k[m]], 1)])
    e = np.unique(np.sort(e, 1), axis=0)
    return e[e[:, 0] != e[:, 1]]


def laplace(p, e):
    l = np.linalg.norm(p[e[:, 0]] - p[e[:, 1]], axis=1)
    w = np.clip(.01 / np.maximum(l, 1e-3), .3, 4)
    n = len(e)
    E = sp.csr_matrix((np.r_[w, -w], (np.r_[np.arange(n), np.arange(n)], np.r_[e[:, 0], e[:, 1]])), shape=(n, len(p)))
    return E.T @ E


def push(p, e, gapf, ease, rounds=9):
    """Off the skin as one cloth: the neighbours come along, so no dent shows the body."""
    L = laplace(p, e)
    L2 = L @ L
    p = p.copy()
    for r in range(rounds):
        g, n = gapf(p)
        need = np.maximum(0, ease - g)
        if need.max() < 4e-4:
            break
        a = 1.6 * .66 ** r
        w = np.where(need > 0, 1., .015)
        p += spl.splu((a * L + a * 1.0 * L2 + sp.diags(w)).tocsc()).solve(w[:, None] * n * need[:, None] * 1.05)
    g, n = gapf(p)
    return p + n * np.maximum(0, ease * .6 - g)[:, None]


def clear(fig, p, e, on, room=.0035):
    """The last hair: the real skin, not the softened one, stays under the cloth."""
    hand = fig.W[:, [i for i, x in enumerate(fig.names) if 'Hand' in x]].sum(1)
    t = trimesh.Trimesh(fig.p, fig.B.idx[(hand[fig.B.idx] < .3).all(1)], process=False)
    s, fi = trimesh.sample.sample_surface(t, 90000, seed=2)
    n = t.face_normals[fi]
    tree = cKDTree(s)
    p = p.copy()
    for _ in range(4):
        d, i = tree.query(p, k=4)
        g = ((p[:, None] - s[i]) * n[i]).sum(2).mean(1)
        m = (d[:, 0] < .03) & on
        step = np.where(m, np.maximum(0, room - g), 0)
        if step.max() < 5e-4:
            break
        move = unit(n[i].sum(1)) * step[:, None]
        soft = spread(move, p, e, 3)
        p += np.where(np.linalg.norm(soft, axis=1, keepdims=True) > np.linalg.norm(move, axis=1, keepdims=True), soft, move)
    return p


def covers(fig, p, f, margin=.014, cone=.58, rays=72):
    """Which triangles of the body nobody sees under this garment, looked at in the pose the garment hangs in."""
    from bake import sphere
    B = fig.B
    q, inv = np.unique(np.round(B.pos / 1e-5).astype(np.int64), axis=0, return_inverse=True)
    inv = inv.ravel()
    v = np.zeros((len(q), 3))
    v[inv] = fig.p
    n = vnormals(v, inv[B.idx])
    out = [i for i, x in enumerate(fig.names) if re.search('Hand|Head|Foot|Toe', x)]
    ok = np.ones(len(q), bool)
    ok[inv[fig.W[:, out].sum(1) > .35]] = False
    m = trimesh.Trimesh(p, f, process=False)
    free = np.zeros(len(q))
    for d in sphere(rays):
        s = np.where(ok & (n @ d > cone))[0]
        free[s] += ~m.ray.intersects_any(v[s] - n[s] * .006, np.repeat(d[None], len(s), 0))
    cov = ok & (free == 0)
    # an island of bare skin inside the cloth is no opening
    e = np.unique(np.sort(np.r_[inv[B.idx][:, :2], inv[B.idx][:, 1:]], 1), axis=0)
    k = ~cov[e].any(1)
    _, lab = sp.csgraph.connected_components(sp.coo_matrix((np.ones(k.sum()), (e[k, 0], e[k, 1])), shape=(len(q),) * 2), directed=False)
    size = np.bincount(lab, ~cov)
    cov |= ok & (size[lab] < 60) & (cKDTree(p).query(v)[0] < .05)
    if cov.any() and not cov.all():
        limb = np.zeros(len(q), bool)  # a hand hanging beside the hip uncovers nothing there
        limb[inv] = fig.arm > .5
        for m_ in (limb, ~limb):
            o = m_ & ~cov
            if o.any():
                d = cKDTree(v[o]).query(v[m_])[0]
                cov[m_] &= d > margin
    return cov[inv[B.idx]].all(1)


def under(fig, p, f, far=.05, reach=.10):
    """Which triangles of the body lie right under the cloth and well away from its cuffs, hem and neck: nobody sees them, however the arms go."""
    B = fig.B
    q, inv = np.unique(np.round(B.pos / 1e-5).astype(np.int64), axis=0, return_inverse=True)
    inv = inv.ravel()
    v = np.zeros((len(q), 3))
    v[inv] = fig.p
    n = vnormals(v, inv[B.idx])
    out = [i for i, x in enumerate(fig.names) if re.search('Hand|Head|Foot|Toe', x)]
    ok = np.ones(len(q), bool)
    ok[inv[fig.W[:, out].sum(1) > .35]] = False
    w = np.unique(np.round(p / 1e-5).astype(np.int64), axis=0, return_inverse=True)[1].ravel()[f]  # corners that share a place are one
    e = np.sort(np.r_[w[:, :2], w[:, 1:], w[:, [2, 0]]], 1)
    key, at, k = np.unique(e, axis=0, return_index=True, return_counts=True)
    b, real = key[k == 1], np.r_[f[:, :2], f[:, 1:], f[:, [2, 0]]][at[k == 1]]
    # the seam of a sleeve or a pocket is an open edge as well, but no opening: only neck, hem and the two cuffs count
    ring = sp.csgraph.connected_components(sp.csr_matrix((np.ones(len(b)), b.T), shape=(w.max() + 1,) * 2))[1][b[:, 0]]
    ids = np.unique(ring)
    size = np.array([np.linalg.norm(p[real[ring == i][:, 0]] - p[real[ring == i][:, 1]], axis=1).sum() for i in ids])
    mid = np.array([p[real[ring == i]].mean((0, 1))[0] for i in ids])
    use = (np.abs(mid) < .07) & (size > .25)
    for sg in (1, -1):
        c = np.where((mid * sg > .07) & (size > .25))[0]
        if len(c):
            use[c[np.argmax(mid[c] * sg)]] = True
    ends = real[np.isin(ring, ids[use])].ravel()
    away = cKDTree(p[ends]).query(v)[0] > far
    m = trimesh.Trimesh(p, f, process=False)
    s = np.where(ok & away)[0]
    hit = np.zeros(len(q), bool)
    loc, ray, tri = m.ray.intersects_location(v[s] - n[s] * .008, n[s], multiple_hits=False)
    inside = (m.face_normals[tri] * n[s[ray]]).sum(1) > 0  # its own cloth, seen from within; not the shirt next to a bare arm
    hit[s[ray]] = inside & (np.linalg.norm(loc - v[s[ray]], axis=1) < reach)
    # the rest of the armpit: open skin that reaches no opening of the cloth is under it as well
    t = inv[B.idx]
    e = np.r_[t[:, :2], t[:, 1:]]
    e = e[~hit[e].any(1)]
    _, lab = sp.csgraph.connected_components(sp.coo_matrix((np.ones(len(e)), e.T), shape=(len(q),) * 2), directed=False)
    outside = np.bincount(lab, ~(ok & away))
    hit |= outside[lab] == 0
    return hit[t].all(1)


def spread(W, p, e, rounds):
    n = len(p)
    A = sp.csr_matrix((np.ones(2 * len(e)), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(n, n)) + sp.eye(n)
    A = sp.diags(1 / np.asarray(A.sum(1)).ravel()) @ A
    for _ in range(rounds):
        W = A @ W
    return W


def centre(p, t, bins=9, order=2, start=0.):
    """The middle line of a tube: a smooth curve through the middles of its rings."""
    lo, hi = np.percentile(t, [2, 98])
    lo += (hi - lo) * start
    T, C = [], []
    for a, b in zip(np.linspace(lo, hi, bins + 1)[:-1], np.linspace(lo, hi, bins + 1)[1:]):
        q = p[(t >= a) & (t <= b)]
        if len(q) > 12:
            T.append((a + b) / 2)
            C.append((q.min(0) + q.max(0)) / 2)
    A = np.vander(np.array(T), order + 1)
    k = np.linalg.lstsq(A, np.array(C), rcond=None)[0]
    return lambda x: np.vander(np.asarray(x), order + 1) @ k


class Between:
    """With the arms down a surface parts sleeve and body: the cloth of the body stays on its side of it, the sleeve on the other, as an arm presses cloth."""

    def __init__(self, fig):
        trunk, arm = fig.sarm < .2, fig.sarm > .6
        self.sides = []
        k = np.ones(5) / 5
        pad = lambda v: np.convolve(np.pad(np.array(v), 2, mode='edge'), k, 'valid')
        for side, sg in (('Left', 1), ('Right', -1)):
            x = fig.s[:, 0] * sg
            pit = (fig.M[fig.J(side + 'Arm')] @ np.r_[fig.B.jp[side + 'Arm'], 1])[1]
            top_ = pit - .075
            y_, mid, az = [], [], []
            arm_ = arm & (fig.sw[:, [i for i, n in enumerate(fig.names) if 'Hand' in n]].sum(1) < .1)
            for y in np.arange(.70, top_ + .03, .015):
                m = np.abs(fig.s[:, 1] - y) < .012
                a = m & arm_ & (x > 0)
                if a.sum() < 8:
                    continue
                z = np.median(fig.s[a][:, 2])
                near_ = np.abs(fig.s[:, 2] - z) < .055
                t = m & trunk & near_ & (x > 0)
                if not t.any() or not (a & near_).any():
                    continue
                mid.append((x[a & near_].min() + x[t].max()) / 2)
                az.append(z)
                y_.append(y)
            self.sides.append((sg, top_, np.array(y_), pad(mid), pad(az)))

    def __call__(self, p, sleeve):
        """Room to the parting surface (negative: on the wrong side) and the direction out."""
        g, n, y = np.ones(len(p)), np.zeros_like(p), p[:, 1]
        for sg, top_, ys, mid, az in self.sides:
            on = (p[:, 0] * sg > .03) & ((sleeve < .02) | (sleeve > .98))
            m, z = np.interp(y, ys, mid), np.interp(y, ys, az)
            off = np.maximum(0, np.abs(p[:, 2] - z) - .05) * 1.4 + np.maximum(0, y - top_) * 1.2 + np.maximum(0, ys[0] - y) * .8
            x = p[:, 0] * sg
            out = np.where(sleeve > .5, 1, -1)
            r = (x - m) * out + off - .003
            g[on], n[on, 0] = r[on], (sg * out)[on]
        return g, n


def put(fig, R, W):
    A = np.einsum('vb,bij->vij', W, fig.M)
    return np.einsum('vij,vj->vi', A, np.c_[R, np.ones(len(R))])[:, :3]


def rest(fig, p, W, n=None):
    """Back from the pose to the rest pose."""
    A = np.einsum('vb,bij->vij', W, fig.M)
    R, t = A[:, :3, :3], A[:, :3, 3]
    bad = np.abs(np.linalg.det(R)) < 1e-3  # half way between two opposite turns nothing is left of the space
    R[bad] += np.eye(3) * .1
    q = np.linalg.solve(R, (p - t)[..., None])[..., 0]
    if n is None:
        return q
    return q, unit(np.einsum('vji,vj->vi', R, n))


def settle(fig, p, on, z):
    """Lowers the garment until it lies on the shoulders (`on`: its points there), and finds the best place forwards and backwards."""
    best = None
    q = p[on]
    for dz in np.linspace(-z, z, 13):
        hi = .15
        while hi > -.15:  # from above, until it touches
            g, _n = fig.gap(q + [0, hi - .004, dz])
            if np.percentile(g, 6) < .001:
                break
            hi -= .004
        g, _n = fig.gap(p + [0, hi, dz])
        cost = np.maximum(0, .006 - g).mean() * 6 + hi * .15
        if best is None or cost < best[0]:
            best = (cost, hi, dz)
    return np.array([0, best[1], best[2]])


def top(fig, P, sleeve, o, others):
    """A garment with sleeves. `P` the light mesh, `sleeve` how much of a sleeve a point is (0 on the body pieces), `others`: more meshes that move along."""
    scale = np.array([o['wide'], o['long'], o.get('deep', o['wide'])])
    mid = np.array([(P[:, 0].min() + P[:, 0].max()) / 2, P[:, 1].max(), np.median(P[sleeve < .01][:, 2])])
    # the seam on top of the shoulder is what a garment hangs by
    seam = (sleeve > 0) & (sleeve < .35) if (sleeve > 0).any() else P[:, 1] > P[:, 1].max() - .05
    crown = np.percentile(P[seam][:, 1], 98)
    mid[1] = crown
    lay = lambda q: (q - mid) * scale + [0, fig.B.jp['LeftArm'][1] + .07, fig.B.jp['Neck'][2] + .02]
    P, others = lay(P), [(lay(q), s) for q, s in others]
    jp = fig.B.jp
    # the arms of the body take the direction of the sleeves
    L = (sleeve > .3) & (P[:, 0] > 0)
    R = (sleeve > .3) & (P[:, 0] < 0)
    q = np.r_[P[L], P[R] * [-1, 1, 1]]
    d = o.get('arm')
    if d is None:
        c = q - q.mean(0)
        d = np.linalg.svd(c[:: max(1, len(c) // 4000)], full_matrices=False)[2][0]
        d = d * (-1 if d[1] > 0 else 1)
    d = unit(np.array(d, float))
    fig.stand(d)
    ax = np.abs(P[:, 0])
    edge = np.percentile(ax[seam], 90)
    hang = fig.B.jp['LeftArm'][1] + .07
    on = (sleeve < .5) & (ax > .60 * edge) & (ax < edge) & (np.abs(P[:, 1] - hang) < .09)
    for _ in range(2):
        t = settle(fig, P, on, .05) + [0, o.get('up', 0), o.get('forward', 0)]
        P += t
        others = [(q + t, s) for q, s in others]
    # sleeves on the arms
    for sg, m in ((1, L), (-1, R)):
        flip = np.array([sg, 1, 1])
        a0 = (fig.M[fig.J(('Left' if sg > 0 else 'Right') + 'Arm')] @ np.r_[jp[('Left' if sg > 0 else 'Right') + 'Arm'], 1])[:3] * flip
        long = np.linalg.norm(jp['LeftHand'] - jp['LeftArm'])
        s = P[m] * flip
        t = (s - a0) @ d
        line = centre(s, t, order=1, start=.35)
        cuff = np.percentile(t, 99.5)
        from_ = np.percentile(t, 35)
        want = o['cuff'] * long
        k = want / cuff
        fat = o.get('fat', 1.)

        def move(q, w):
            z = q * flip
            t = (z - a0) @ d
            c = line(np.clip(t, from_, cuff))
            c = c + d * (t - (c - a0) @ d)[:, None]
            thin = fat * (1 - (1 - o.get('taper', 1)) * S(.2, .95, t / cuff))
            goal = a0 + d * (t * np.where(t > 0, k, 1))[:, None] + (z - c) * thin[:, None] + o.get('hang', np.zeros(3))
            return q + (goal * flip - q) * w[:, None]
        for i, (q, s_) in enumerate([(P, sleeve), *others]):
            on_ = (s_ > 0) & (q[:, 0] * sg > 0)
            q[on_] = move(q[on_], s_[on_])
    return P, others


def four(W):
    """A phone's skinning takes the four strongest bones of a point; what is thrown away has to be missing here already, or the cloth lies elsewhere there."""
    k = np.argpartition(-W, 4, axis=1)[:, 4:]
    W = W.copy()
    np.put_along_axis(W, k, 0, 1)
    return W / W.sum(1, keepdims=True)


def weights_top(fig, p, e, sleeve, back, rounds=3):
    """The body pieces follow the trunk, the sleeve follows the arm; round the armhole one runs over into the other along the cloth, as it is pulled in life."""
    torso = fig.near(p, fig.sarm < .06)
    arm = fig.near(p, fig.sarm > .5)
    # cloth that lies on top of the shoulder moves as the skin under it, arm and all
    g, n = fig.gap(p)
    k = (S(-.15, .35, n[:, 1]) * (1 - S(.05, .09, np.abs(g))))[:, None]
    torso = torso * (1 - k) + fig.near(p, np.ones(len(fig.s), bool)) * k
    for side, sg in (('Left', 1), ('Right', -1)):
        ids = [fig.J(side + x) for x in ('Shoulder', 'Arm', 'ForeArm', 'Hand')]
        off = p[:, 0] * sg < -.02
        torso[np.ix_(off, ids)] = 0
        arm[np.ix_(off, ids)] = 0
    for W in (torso, arm):
        W /= np.maximum(W.sum(1, keepdims=True), 1e-9)
    low = 1 - S(1.36, 1.46, p[:, 1])  # under the arm the side of the garment stays with the body, or it goes up like a sail
    is_arm, is_trunk = sleeve > .75, (sleeve < .02) & (back > .055 * (1 - low))
    fixed = is_arm | is_trunk
    W = np.where(is_arm[:, None], arm, torso)
    if (~fixed).any() and is_arm.any():
        l = np.linalg.norm(p[e[:, 0]] - p[e[:, 1]], axis=1)
        w = 1 / np.maximum(l, 2e-3)
        n = len(p)
        A = sp.csr_matrix((np.r_[w, w], (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(n, n))
        L = sp.diags(np.asarray(A.sum(1)).ravel() + 1e-6) - A
        f = ~fixed
        X = spl.splu(L[f][:, f].tocsc()).solve(-(L[f][:, fixed] @ W[fixed]) + 1e-6 * torso[f])
        W[f] = X
    W = W.clip(0)
    W /= W.sum(1, keepdims=True)
    return four(spread(W, p, e, rounds))


def weights_away(fig, p, e, on_arm, rim, rounds=8):
    """The weights of a garment that lies close to the skin, found while the arms stand away from the body: every point goes with the skin under it.
    on_arm: the points of the sleeves; rim: their way to the seam of the armhole. Only there both may have a say."""
    every = fig.near(p, np.ones(len(fig.s), bool))
    arm, trunk = fig.near(p, fig.sarm > .25), fig.near(p, fig.sarm < .35)
    k = S(.01, .06, rim)[:, None]
    W = every * (1 - k) + np.where(on_arm[:, None], arm, trunk) * k
    for side, sg in (('Left', 1), ('Right', -1)):
        ids = [fig.J(side + x) for x in ('Shoulder', 'Arm', 'ForeArm', 'Hand')]
        W[np.ix_(p[:, 0] * sg < -.02, ids)] = 0
    W /= np.maximum(W.sum(1, keepdims=True), 1e-9)
    return four(spread(W, p, e, rounds))


def handed(q, on_arm, W, p, p_arm):
    """The weights of cloth q for the same cloth with other points p: sleeves ask sleeves, the trunk the trunk."""
    out = np.zeros((len(p), W.shape[1]))
    for a, b in ((on_arm, p_arm), (~on_arm, ~p_arm)):
        d, i = cKDTree(q[a]).query(p[b], k=4)
        w = 1 / (d + 1e-4)
        out[b] = (W[a][i] * (w / w.sum(1, keepdims=True))[..., None]).sum(1)
    return four(out)


def simplex(W):
    """The nearest weights that are not negative and add up to one."""
    u = -np.sort(-W, axis=1)
    c = np.cumsum(u, 1) - 1
    k = np.arange(1, W.shape[1] + 1)
    r = (u - c / k > 0).sum(1)
    return np.maximum(W - (c[np.arange(len(W)), r - 1] / r)[:, None], 0)


def taut(fig, P, e, W, sleeve, back, soft=.28, rounds=5):
    """Arms up, a real shirt is drawn into a taut line from hip to elbow; bones alone blow it up like a sail. So the cloth round the armhole is
    pulled taut in a few poses first, and then the weights are looked for that bring it there. P: the cloth with the arms down (fig stands so); it stays as it is there."""
    n = len(P)
    A = sp.csr_matrix((np.ones(2 * len(e)), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(n, n))
    A = sp.diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A
    armpit = np.array([.17, 1.33, -.03])
    low = 1 - S(-.02, .10, P[:, 1] - armpit[1])  # the shoulder's top is right already
    free = low * np.where(sleeve > 0, 1 - S(.7, .99, sleeve), 1 - S(soft * .6, soft, back))
    f = np.where(free > .02)[0]
    if not len(f):
        return W
    fixed = np.where(free <= .02)[0]
    l = np.linalg.norm(P[e[:, 0]] - P[e[:, 1]], axis=1)
    c = 1 / np.maximum(l, 2e-3)
    L = sp.csr_matrix((np.r_[c, c], (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(n, n))
    L = (sp.diags(np.asarray(L.sum(1)).ravel() + 1e-7) - L).tocsr()
    solve = spl.splu(L[f][:, f].tocsc()).solve
    trunk = fig.near(P, fig.sarm < .06)
    trunk[:, [i for i, x in enumerate(fig.names) if re.search('Arm|Hand|Shoulder', x)]] = 0
    trunk /= np.maximum(trunk.sum(1, keepdims=True), 1e-9)
    down = fig.M
    R, R0 = rest(fig, P, W), rest(fig, P, trunk)
    poses, goals = [], []
    for d, a in (((.45, .9, 0), 1.), ((.95, .3, 0), .8), ((.25, .05, .95), .6)):
        fig.stand(d)
        q = put(fig, R, W)
        base = put(fig, R0, trunk)  # as if the arm had no say; what the arm adds is shared out evenly along the cloth
        u = q - base
        u[f] = solve(-(L[f][:, fixed] @ u[fixed]))
        q = base + u
        for i in range(24):
            q = q + (free * .5)[:, None] * (A @ q - q)
            if i % 6 == 5:
                g, nn = fig.gap(q[f])
                q[f] += nn * np.clip(.006 - g, 0, .03)[:, None]
        poses.append((fig.M.copy(), a))
        goals.append(q)
    fig.stand('idle')
    names = 'Hips Spine Spine1 Spine2 LeftShoulder LeftArm LeftForeArm RightShoulder RightArm RightForeArm'.split()
    ids = np.array([fig.J(x) for x in names])
    w0 = W[f][:, ids]
    w0 = w0 / np.maximum(w0.sum(1, keepdims=True), 1e-9)
    side = P[f, 0] > 0
    ban = np.zeros((len(f), len(ids)), bool)
    ban[side, 7:] = ban[~side, 4:7] = True
    w = w0.copy()
    for _ in range(rounds):
        full = W.copy()
        full[f] = 0
        full[np.ix_(f, ids)] = w
        flat = np.linalg.det(np.einsum('vb,bij->vij', w, down[ids][:, :3, :3])) < .25
        w[flat] = w[flat] * .5 + w0[flat] * .5
        full[np.ix_(f, ids)] = w
        r = np.c_[rest(fig, P, full)[f], np.ones(len(f))]
        X = np.concatenate([np.einsum('bij,vj->vib', M[ids][:, :3], r) * a for (M, a) in poses], 1)
        t = np.concatenate([q[f] * a for q, (_, a) in zip(goals, poses)], 1)
        c = X.mean(2, keepdims=True)
        X, t = X - c, t - c[..., 0]
        H = np.einsum('vib,vic->vbc', X, X) + np.eye(len(ids)) * .004
        b = np.einsum('vib,vi->vb', X, t) + .004 * w0
        step = 1 / np.linalg.norm(H, axis=(1, 2))[:, None]
        for _ in range(200):
            w = w - step * (np.einsum('vbc,vc->vb', H, w) - b)
            w[ban] = -9
            w = simplex(w)
    full = W.copy()
    full[f] = 0
    full[np.ix_(f, ids)] = w
    k = free[:, None]
    B = sp.eye(n) * .5 + A * .5
    for _ in range(6):
        full = full * (1 - k) + (B @ full) * k
    return four(W * (1 - np.minimum(k * 3, 1)) + full * np.minimum(k * 3, 1))


def legs(fig, P, o, others):
    """Trousers: waist, crotch and hem go to their places, each leg on its leg."""
    fig.stand(None)
    jp = fig.B.jp
    ys, yt = np.array(o['from']), np.array(o['to'])
    order = np.argsort(ys)

    def lay(q):
        q = q.copy()
        wide = np.interp(q[:, 1], ys[order], np.array(o['wide'])[order]) if np.ndim(o['wide']) else o['wide']  # a dress: one number for each height of `from`
        q[:, 1] = np.interp(q[:, 1], ys[order], yt[order], left=None, right=None) + np.where(q[:, 1] > ys.max(), q[:, 1] - ys.max(), 0) + np.where(q[:, 1] < ys.min(), q[:, 1] - ys.min(), 0)
        q[:, [0, 2]] = (q[:, [0, 2]] - o['mid']) * np.stack(np.broadcast_arrays(wide, o.get('deep', wide)), -1) + [0, o.get('forward', 0) + jp['Hips'][2]]
        return q
    P, others = lay(P), [lay(q) for q in others]
    crotch = o['to'][1]
    if o.get('skirt'):
        return P, others
    for sg, side in ((1, 'Left'), (-1, 'Right')):
        hip, ank = jp[side + 'UpLeg'], jp[side + 'Foot']
        m = (o['side'] * sg > 0) & (P[:, 1] < crotch - .02)
        line = centre(P[m], P[m][:, 1])
        for i, q in enumerate([P, *others]):
            on = o['side'] * sg > 0
            y = q[on][:, 1]
            axis = hip + (ank - hip) * ((hip[1] - y) / (hip[1] - ank[1]))[:, None]
            c = line(np.minimum(y, crotch - .02))
            w = S(crotch + .12, crotch - .10, y) if False else 1 - S(crotch - .10, crotch + .12, y)
            shift = (axis - c) * w[:, None]
            shift[:, 1] = 0
            shift[:, 2] += o.get('leg_forward', 0) * w
            shift[:, 0] += sg * o.get('apart', 0) * w
            q[on] += shift
    return P, others


def weights_legs(fig, p, e, o, rounds=6):
    J = fig.J
    every = np.ones(len(fig.s), bool)
    body_ = fig.sarm < .06
    W = fig.near(p, body_)
    crotch = o['to'][1]
    if o.get('skirt'):
        hip = fig.B.jp['LeftUpLeg'][1]
        knee = fig.B.jp['LeftLeg'][1]
        X = np.zeros_like(W)
        r = S(-.11, .11, p[:, 0])
        low = S(knee + .12, knee - .25, p[:, 1]) if False else 1 - S(knee - .25, knee + .12, p[:, 1])
        for side, w in (('Left', r), ('Right', 1 - r)):
            X[:, J(side + 'UpLeg')] = w * (1 - low * o.get('swing', .55))
            X[:, J(side + 'Leg')] = w * low * o.get('swing', .55)
        k = (1 - S(hip - .22, hip + .04, p[:, 1]))[:, None]
        # in the middle both legs pull: the hips hold it
        hold = (.45 * np.exp(-(p[:, 0] / .07) ** 2))[:, None] * k
        X = X * (1 - hold)
        X[:, J('Hips')] += hold[:, 0]
        W = W * (1 - k) + X * k
        rounds = 14
    else:
        for side, sg in (('Left', 1), ('Right', -1)):
            leg = fig.sw[:, [J(side + x) for x in ('UpLeg', 'Leg', 'Foot', 'ToeBase')]].sum(1) > .5
            m = (o['side'] * sg > 0) & (p[:, 1] < crotch + .02)
            X = fig.near(p[m], leg)
            for toe in ('Foot', 'ToeBase'):  # a hem hangs from the shin, it does not turn with the foot
                X[:, J(side + 'Leg')] += X[:, J(side + toe)]
                X[:, J(side + toe)] = 0
            k = (1 - S(crotch - .06, crotch + .02, p[m][:, 1]))[:, None]
            W[m] = W[m] * (1 - k) + X * k
    W /= W.sum(1, keepdims=True)
    return four(spread(W, p, e, rounds))
