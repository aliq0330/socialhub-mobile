"""Mesh helpers of the head builder (numpy, scipy, trimesh with embree)."""
import numpy as np
import trimesh
from scipy import sparse
from scipy.sparse.linalg import factorized
from scipy.spatial import cKDTree

sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def weld(P, F, step=1e-5):
    k = np.round(P / step).astype(np.int64)
    _, first, inv = np.unique(k, axis=0, return_index=True, return_inverse=True)
    F = inv.ravel()[F]
    F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]
    return P[first], F, first


def compact(P, F, *more):
    u, i = np.unique(F, return_inverse=True)
    return (P[u], i.reshape(-1, 3), *[m[u] for m in more])


def normals(P, F):
    """Area-and-angle weighted vertex normals."""
    a, b, c = P[F[:, 0]], P[F[:, 1]], P[F[:, 2]]
    n = unit(np.cross(b - a, c - a))
    out = np.zeros_like(P)
    for i, (o, p, q) in enumerate(((a, b, c), (b, c, a), (c, a, b))):
        ang = np.arccos(np.clip((unit(p - o) * unit(q - o)).sum(1), -1, 1))
        np.add.at(out, F[:, i], n * ang[:, None])
    return unit(out)


def edges(F):
    return np.unique(np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1), axis=0)


def border(F):
    e, c = np.unique(np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1), axis=0, return_counts=True)
    return np.unique(e[c == 1])


def split(P, F, too_long, curved=True, rounds=6):
    """Splits every edge for which too_long(middle, length) holds; new points lie on the smooth surface (Phong tessellation).
    P may carry more columns than x, y, z (they are averaged; only with curved=False, or with curved='columns': columns 3 to 5 are the normals). Returns the points, the triangles and, per triangle, the one it came from."""
    src = np.arange(len(F))
    P = P.copy()
    own = curved == 'columns'
    N = P[:, 3:6].copy() if own else normals(P, F) if curved else np.zeros((len(P), 3))
    for _ in range(rounds):
        e = edges(F)
        A, B = P[e[:, 0]], P[e[:, 1]]
        mid = (A + B) / 2
        want = too_long(mid, np.linalg.norm((A - B)[:, :3], axis=1))
        if not want.any():
            break
        if curved:
            na, nb = N[e[:, 0]], N[e[:, 1]]
            m3 = mid[:, :3]
            pa = m3 - ((m3 - A[:, :3]) * na).sum(1, keepdims=True) * na
            pb = m3 - ((m3 - B[:, :3]) * nb).sum(1, keepdims=True) * nb
            ok = (na * nb).sum(1) > (0 if own else 0.3)
            mid[:, :3] = np.where(ok[:, None], m3 * 0.35 + (pa + pb) / 2 * 0.65, m3)
        key = e[:, 0].astype(np.int64) * len(P) + e[:, 1]
        new = np.full(len(e), -1)
        new[want] = len(P) + np.arange(want.sum())

        def m_of(i, j):
            lo, hi = np.minimum(F[:, i], F[:, j]), np.maximum(F[:, i], F[:, j])
            return new[np.searchsorted(key, lo.astype(np.int64) * len(P) + hi)]

        m = np.stack([m_of(0, 1), m_of(1, 2), m_of(2, 0)], 1)
        nb_ = unit(N[e[want, 0]] + N[e[want, 1]])
        if own:
            mid[want, 3:6] = nb_
        P2 = np.concatenate([P, mid[want]])
        N = np.concatenate([N, nb_])
        cnt = (m >= 0).sum(1)
        T, S = [F[cnt == 0]], [src[cnt == 0]]
        k = cnt == 3
        a, b, c = F[k].T
        x, y, z = m[k].T
        T += [np.c_[a, x, z], np.c_[x, b, y], np.c_[z, y, c], np.c_[x, y, z]]
        S += [src[k]] * 4
        for i in range(3):
            j, l = (i + 1) % 3, (i + 2) % 3
            k = (cnt == 1) & (m[:, i] >= 0)
            a, b, c, x = F[k, i], F[k, j], F[k, l], m[k, i]
            T += [np.c_[a, x, c], np.c_[x, b, c]]
            S += [src[k]] * 2
            k = (cnt == 2) & (m[:, i] < 0)
            a, b, c, y, z = F[k, i], F[k, j], F[k, l], m[k, j], m[k, l]
            s = np.linalg.norm((P2[a] - P2[y])[:, :3], axis=1) < np.linalg.norm((P2[b] - P2[z])[:, :3], axis=1)
            T += [np.c_[a, b, y][s], np.c_[a, y, z][s], np.c_[a, b, z][~s], np.c_[b, y, z][~s], np.c_[z, y, c]]
            q = src[k]
            S += [q[s], q[s], q[~s], q[~s], q]
        F, src, P = np.concatenate(T), np.concatenate(S), P2
    return P, F, src


def laplacian(P, F):
    """Cotangent stiffness L (positive semi-definite) and lumped masses."""
    n = len(P)
    I, J, W = [], [], []
    A = np.zeros(n)
    for i in range(3):
        a, b, c = P[F[:, i]], P[F[:, (i + 1) % 3]], P[F[:, (i + 2) % 3]]
        cr = np.linalg.norm(np.cross(b - a, c - a), axis=1)
        w = np.clip(((b - a) * (c - a)).sum(1) / np.maximum(cr, 1e-14), 0.02, 20) / 2
        I += [F[:, (i + 1) % 3], F[:, (i + 2) % 3]]
        J += [F[:, (i + 2) % 3], F[:, (i + 1) % 3]]
        W += [w, w]
        np.add.at(A, F[:, i], cr / 6)
    W = sparse.coo_matrix((np.concatenate(W), (np.concatenate(I), np.concatenate(J))), (n, n)).tocsr()
    return sparse.diags(np.asarray(W.sum(1)).ravel()) - W, np.maximum(A, 1e-12)


def diffuse(P, F, X, size, free=None):
    """Gaussian-like smoothing of the vertex values X over the surface; `size` metres (a number or one per vertex). Vertices that are not free keep their value."""
    L, A = laplacian(P, F)
    s = np.broadcast_to(np.asarray(size, float), len(P))
    # each row: x - s²/2 * (1/A) L x = b  -> a row-wise screened equation keeps a varying size simple
    M = sparse.identity(len(P)) + sparse.diags(s * s / 2 / A) @ L
    B = X.reshape(len(P), -1).astype(float)
    if free is not None:
        D = sparse.diags(free.astype(float))
        M = D @ M + sparse.diags((~free).astype(float))
    f = factorized(M.tocsc())
    return np.stack([f(B[:, c]) for c in range(B.shape[1])], 1).reshape(X.shape)


def grow(F, n, mask, rounds):
    m = mask.astype(bool).copy()
    e = edges(F)
    for _ in range(rounds):
        k = m[e[:, 0]] | m[e[:, 1]]
        m[e[k].ravel()] = True
    return m


def mesh(P, F):
    return trimesh.Trimesh(P, F, process=False)


def outer_hit(T, C, U):
    """Distance from C along each unit direction to the outermost surface of T (-1: none), the triangle and its barycentric weights."""
    loc, ri, ti = T.ray.intersects_location(C + U * 0.6, -U, multiple_hits=False)
    r, tri, ba = np.full(len(U), -1.0), np.zeros(len(U), int), np.zeros((len(U), 3))
    r[ri] = ((loc - C) * U[ri]).sum(1)
    tri[ri] = ti
    ba[ri] = np.clip(trimesh.triangles.points_to_barycentric(T.triangles[ti], loc), 0, 1)
    return r, tri, ba


def nearest(T, P):
    """Closest point on T: triangle and barycentric weights (chunks keep the memory small)."""
    tri, ba, pt = np.zeros(len(P), int), np.zeros((len(P), 3)), np.zeros((len(P), 3))
    for s in range(0, len(P), 20000):
        cp, _, ti = trimesh.proximity.closest_point(T, P[s:s + 20000])
        tri[s:s + 20000] = ti
        pt[s:s + 20000] = cp
        ba[s:s + 20000] = np.nan_to_num(np.clip(trimesh.triangles.points_to_barycentric(T.triangles[ti], cp), 0, 1), nan=1 / 3)
    ba /= ba.sum(1, keepdims=True)
    return tri, ba, pt


def occlusion(T, P, N, rays=192, reach=0.22, seed=1):
    """Share of the open hemisphere above each point (cosine weighted), 1 = nothing near; near things count more."""
    rng = np.random.default_rng(seed)
    g = (np.arange(rays) + 0.5) / rays
    ph = np.pi * (1 + 5 ** 0.5) * np.arange(rays)
    r = np.sqrt(g)
    D = np.stack([r * np.cos(ph), r * np.sin(ph), np.sqrt(1 - g)], 1)
    up = np.where(abs(N[:, 1:2]) < 0.9, [[0, 1, 0]], [[1, 0, 0]])
    X = unit(np.cross(up, N))
    Y = np.cross(N, X)
    out = np.zeros(len(P))
    turn = rng.uniform(0, 2 * np.pi, len(P))
    for d in D:
        c, s = np.cos(turn), np.sin(turn)
        dx, dy = d[0] * c - d[1] * s, d[0] * s + d[1] * c
        W = dx[:, None] * X + dy[:, None] * Y + d[2] * N
        o = P + N * 0.0006 + W * 0.0004
        ti, ri, loc = T.ray.intersects_id(o, W, multiple_hits=False, return_locations=True)
        dist = np.full(len(P), np.inf)
        dist[ri] = np.linalg.norm(loc - o[ri], axis=1)
        out += np.clip(dist / reach, 0, 1) ** 0.5
    return out / rays


__all__ = [n for n in dir() if not n.startswith('_')]
