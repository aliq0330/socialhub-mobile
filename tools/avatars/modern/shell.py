"""One clean skin of a tailor's garment: pieces, linings, rims, ribbons and pockets lie on each other in his file; seen from outside they are one surface.

The cloth is thickened by a few millimetres in a fine grid, closed rings are filled level by level (what is inside a sleeve or a body belongs to nobody), and the
surface of that solid is taken. Where the filling lies open (hem, cuff, neck) there is no cloth near: that part of the surface goes again.
"""
import numpy as np
import scipy.sparse as sp
import trimesh
from scipy import ndimage
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree
from skimage.measure import marching_cubes


def smooth(P, G, rounds, lam=.5, mu=-.53, hold=None):
    e = np.unique(np.sort(np.r_[G[:, [0, 1]], G[:, [1, 2]], G[:, [2, 0]]], 1), axis=0)
    n = len(P)
    A = sp.csr_matrix((np.ones(2 * len(e)), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(n, n))
    A = sp.diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A
    P = P.copy()
    for _ in range(rounds):
        for k in (lam, mu):
            d = A @ P - P
            P += k * (d if hold is None else d * hold[:, None])
    return P


def compact(P, G, *more):
    ix = np.unique(G)
    to = np.full(len(P), -1)
    to[ix] = np.arange(len(ix))
    return P[ix], to[G], *[m[ix] for m in more]


def shell(V, F, C, h=.003, r=.0032, open_above=None, veils=True):
    """V, F: the tailor's mesh in metres; C: piece per triangle. Gives points, triangles and the piece each point lies on."""
    m = trimesh.Trimesh(V, F, process=False)
    count = int(min(2.6e6, m.area / 1.3e-6))
    s, fi = trimesh.sample.sample_surface(m, count, seed=0)
    s, fi = np.asarray(s, np.float32), np.asarray(fi)
    lo = s.min(0) - 5 * h
    dim = np.ceil((s.max(0) + 5 * h - lo) / h).astype(int) + 1
    near = np.zeros(dim, bool)
    q = np.round((s - lo) / h).astype(int)
    near[tuple(q.T)] = True
    band = ndimage.binary_dilation(near, iterations=int(np.ceil(r / h)) + 2)
    ix = np.argwhere(band)
    t = cKDTree(s, balanced_tree=False, compact_nodes=False)
    d, i = t.query(ix * h + lo, workers=2)
    f = np.full(dim, r * 2, np.float32)
    f[tuple(ix.T)] = d - r
    cloth = f < 0
    inside = np.zeros(dim, bool)
    for y in range(dim[1]):
        if open_above is None or lo[1] + y * h < open_above:
            veil = curtain(cloth[:, y], int(round(-lo[0] / h))) if veils else np.zeros_like(cloth[:, y])
            inside[:, y] = ndimage.binary_fill_holes(cloth[:, y] | veil) & ~veil
    f = np.where(inside & ~cloth, -r, f)
    del cloth, band, near
    P, G, _, _ = marching_cubes(f, 0, spacing=(h,) * 3)
    P = P + lo
    v = np.cross(P[G[:, 1]] - P[G[:, 0]], P[G[:, 2]] - P[G[:, 0]])
    if np.einsum('ij,ij->', v, P[G].mean(1) - P.mean(0)) < 0:
        G = G[:, ::-1]
    d, i = t.query(P, workers=2)
    far = d > r * 1.35
    G = G[~far[G].any(1)]
    P, G, i = compact(P, G, i)
    # only the big parts stay (crumbs from inside go)
    e = np.r_[G[:, :2], G[:, 1:]]
    _, lab = connected_components(sp.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(len(P),) * 2), directed=False)
    n = np.bincount(lab)
    G = G[(n > max(400, .004 * len(P)))[lab[G[:, 0]]]]
    P, G, i = compact(P, G, i)
    P = smooth(P, G, 6)
    G, inner = lining(P, G)
    P, G, i, inner = compact(P, G, i, inner)
    P = hems(P, G)
    return P, G, C[fi[i]], inner


def curtain(a, mid):
    """An open front or neck is hung with a curtain, so the inside counts as inside. The curtain itself is no cloth and leaves no surface."""
    v = np.zeros_like(a)
    x, z = np.nonzero(a)
    if len(x) < 20:
        return v
    c = (z.min() + z.max()) / 2
    k = np.arange(a.shape[1])
    if not a.any(1)[mid - 12:mid + 13].any():
        return v  # below the hem there are only two sleeves: no curtain from one to the other
    for front in (True, False):
        side = a & ((k > c) if front else (k <= c))
        has = side.any(1)
        if has[mid - 1:mid + 2].any() or not has[:mid].any() or not has[mid:].any():
            continue
        l, r = np.nonzero(has[:mid])[0][-1], mid + np.nonzero(has[mid:])[0][0]
        zl, zr = np.median(np.nonzero(side[l])[0]), np.median(np.nonzero(side[r])[0])
        n = int(max(r - l, abs(zr - zl)) * 2 + 2)
        t = np.linspace(0, 1, n)
        X, Z = np.round(l + (r - l) * t).astype(int), np.round(zl + (zr - zl) * t).astype(int)
        v[X, Z] = True
        v[X, np.minimum(Z + 1, a.shape[1] - 1)] = True  # no way through a corner
    return v


def lining(P, G, keep=.045):
    """The side of the cloth that looks at the body is only drawn near a hem, a cuff or a neck, where one sees into the garment."""
    m = trimesh.Trimesh(P, G, process=False)
    n, c = m.face_normals, m.triangles_center
    _, ray, loc = m.ray.intersects_id(c - n * 1e-4, -n, multiple_hits=False, return_locations=True)
    thin = np.zeros(len(G), bool)
    hit = m.ray.intersects_first(c - n * 1e-4, -n)
    thin[ray] = np.linalg.norm(loc - c[ray], axis=1) < .016
    facing = np.zeros(len(G))
    for tilt in (0, .35, -.35):  # inside a garment one meets the cloth on the other side of the body
        q = n * [1, 0, 1] + [0, tilt, 0]
        q /= np.linalg.norm(q, axis=1, keepdims=True) + 1e-9
        _, ray, loc = m.ray.intersects_id(c + n * 1e-3, q, multiple_hits=False, return_locations=True)
        facing[ray] += (np.linalg.norm(loc - c[ray], axis=1) > .05)
    v = np.zeros(len(P))
    w = np.zeros(len(P))
    np.add.at(v, G.ravel(), np.repeat((thin & (facing > 1)).astype(float), 3))
    np.add.at(w, G.ravel(), 1)
    inner = v / np.maximum(w, 1) > .5
    e = np.r_[G[:, :2], G[:, 1:]]
    A = sp.coo_matrix((np.ones(2 * len(e)), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(len(P),) * 2).tocsr()
    A = sp.diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A
    x = inner.astype(float)
    for _ in range(10):
        x = A @ x
    inner = x > .5
    # a lining has its cloth on the other side; where both sides were taken for one (a sleeve that lies on the body), the side that sees less far is the cloth
    side = inner[G].all(1)
    for _ in range(2):
        both = side & (hit >= 0) & side[hit]
        wrong = both & (facing <= facing[hit])
        side &= ~wrong
        x = np.zeros(len(P))
        np.add.at(x, G.ravel(), np.repeat(side.astype(float), 3))
        x /= np.maximum(w, 1)
        for _ in range(4):
            x = A @ x
        inner = x > .5
        side = inner[G].all(1)
    lone = side & ((hit < 0) | side[hit])
    inner[np.unique(G[lone])] = False
    if not inner.any():
        return G, inner
    d = along(P, G, np.where(~inner)[0])
    return G[~(inner & (d > keep))[G].any(1)], inner


def hems(P, G, rounds=60):
    """Open edges run smoothly."""
    e = np.sort(np.r_[G[:, [0, 1]], G[:, [1, 2]], G[:, [2, 0]]], 1)
    u, k = np.unique(e, axis=0, return_counts=True)
    b = u[k == 1]
    n = len(P)
    A = sp.csr_matrix((np.ones(2 * len(b)), (np.r_[b[:, 0], b[:, 1]], np.r_[b[:, 1], b[:, 0]])), shape=(n, n))
    deg = np.asarray(A.sum(1)).ravel()
    on = deg == 2
    A = sp.diags(1 / np.maximum(deg, 1)) @ A
    P = P.copy()
    for _ in range(rounds):
        for w in (.5, -.52):
            P[on] += w * ((A @ P)[on] - P[on])
    # and the cloth beside them follows
    return smooth(P, G, 3)


def patches(P, G, label, rounds=12):
    """A yes/no per point, cleaned: every part of it is one piece without freckles."""
    e = np.unique(np.sort(np.r_[G[:, [0, 1]], G[:, [1, 2]], G[:, [2, 0]]], 1), axis=0)
    n = len(P)
    A = sp.csr_matrix((np.ones(2 * len(e)), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(n, n))
    A = sp.diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A
    x = label.astype(float)
    for _ in range(rounds):
        x = A @ x
    label = x > .5
    for want in (True, False):
        m = label == want
        k = m[e[:, 0]] & m[e[:, 1]]
        _, lab = connected_components(sp.coo_matrix((np.ones(k.sum()), (e[k, 0], e[k, 1])), shape=(n, n)), directed=False)
        size = np.bincount(lab, m)
        label = np.where(m & (size[lab] < .06 * n), ~label, label)
    return label


def along(P, G, start):
    """Way along the cloth from the points `start`."""
    from scipy.sparse.csgraph import dijkstra
    e = np.r_[G[:, [0, 1]], G[:, [1, 2]], G[:, [2, 0]]]
    M = sp.coo_matrix((np.linalg.norm(P[e[:, 0]] - P[e[:, 1]], axis=1) + 1e-6, (e[:, 0], e[:, 1])), shape=(len(P),) * 2).tocsr()
    d = dijkstra(M, directed=False, indices=start, min_only=True)
    return np.where(np.isfinite(d), d, 1.)
