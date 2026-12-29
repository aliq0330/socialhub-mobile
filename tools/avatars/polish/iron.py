"""Irons the small overlaps out of the garments of our own pattern (`modern/tailor.py`): where a few triangles of the fallen cloth lie face down there was a dark cut.

  python3 tools/avatars/polish/iron.py          needs numpy, scipy; may be run again
"""
import sys
from pathlib import Path

import numpy as np
from scipy.sparse import coo_matrix, diags
from scipy.spatial import cKDTree

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'heads'))
from smooth import Glb  # noqa: E402

A = Path(__file__).resolve().parents[3] / 'assets/avatars/clothes'
SEWN = ('female_top_pink_tee', 'male_top_white_tee')

RIM = .035


def iron(P, F):
    _, twin = np.unique(np.round(P, 5), axis=0, return_inverse=True)
    twin = twin.ravel()
    m = twin.max() + 1
    c = np.bincount(twin, minlength=m)[:, None]
    X = np.stack([np.bincount(twin, P[:, i], m) for i in range(3)], 1) / c
    T = twin[F]
    e = np.unique(np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1), axis=0)
    e = e[e[:, 0] != e[:, 1]]
    ed = np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1)
    u, k = np.unique(ed, axis=0, return_counts=True)
    rim = np.unique(u[(k == 1) & (u[:, 0] != u[:, 1])])  # neck, cuffs and hem are folded in on purpose
    away = cKDTree(X[rim]).query(X)[0] > RIM
    M = coo_matrix((np.ones(2 * len(e)), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(m, m)).tocsr()
    M = diags(1 / np.maximum(np.asarray(M.sum(1)).ravel(), 1)) @ M

    def down():
        f = np.cross(X[T[:, 1]] - X[T[:, 0]], X[T[:, 2]] - X[T[:, 0]])
        a = np.linalg.norm(f, axis=1)
        s = np.stack([np.bincount(T.ravel(), np.repeat(f[:, i], 3), m) for i in range(3)], 1)
        for _ in range(4):
            s = s + M @ s
        s = s[T].sum(1)
        s /= np.maximum(np.linalg.norm(s, axis=1), 1e-12)[:, None]
        return (a > 1e-9) & ((f * s).sum(1) < .35 * a) & away[T].all(1)

    first = down()
    touched = np.zeros(m, bool)
    for _ in range(30):
        bad = down()
        if not bad.any():
            break
        near = np.zeros(m)
        near[T[bad].ravel()] = 1
        for _ in range(2):
            near = np.maximum(near, .7 * (M @ near > 0))
        near *= away
        touched |= near > 0
        for _ in range(5):
            X += (near * .5)[:, None] * (M @ X - X)
    return X[twin], touched[twin], int(first.sum()), int(down().sum())


if __name__ == '__main__':
    for id_ in SEWN:
        g = Glb(A / f'{id_}.glb')
        p = g.doc['meshes'][0]['primitives'][0]
        a = p['attributes']
        P = g.view(a['POSITION'])
        F = g.view(p['indices'])[:, 0].astype(int).reshape(-1, 3)
        X, on, was, left = iron(P.astype(float), F)
        hem = np.abs(X - P).max()
        P[on] = X[on]
        acc = g.doc['accessors'][a['POSITION']]
        acc['min'], acc['max'] = P.min(0).tolist(), P.max(0).tolist()
        g.save(A / f'{id_}.glb')
        print(f'{id_}: {was} triangles lay face down, now {left}; {on.sum()} points moved, up to {hem * 1000:.1f} mm')
