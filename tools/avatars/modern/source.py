"""Reads a downloaded garment (GLB): corners, pictures and its pattern pieces, the largest first (piece numbers are used by wardrobe.py)."""
import pickle
from pathlib import Path

import numpy as np
import trimesh
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components


def load(folder):
    folder = Path(folder)
    cache = folder / 'pieces.pkl'
    if cache.exists():
        return pickle.loads(cache.read_bytes())
    s = trimesh.load(folder / 'm.glb')
    V, F, UV, N, M, mats, key, o = [], [], [], [], [], [], {}, 0
    for node in sorted(s.graph.nodes_geometry):
        t, name = s.graph[node]
        g = s.geometry[name]
        v = trimesh.transform_points(g.vertices, t)
        uv = getattr(g.visual, 'uv', None)
        m = getattr(g.visual, 'material', None)
        nm = getattr(m, 'name', '?')
        if nm not in key:
            key[nm] = len(mats)
            b, q, f = (getattr(m, k, None) for k in ('baseColorTexture', 'normalTexture', 'baseColorFactor'))
            mats.append(dict(base=None if b is None else np.asarray(b.convert('RGB')), normal=None if q is None else np.asarray(q.convert('RGB')),
                             factor=np.ones(3) if f is None else np.array(f[:3], float) / (255 if max(f) > 1 else 1)))
        V.append(v)
        F.append(g.faces + o)
        UV.append(np.zeros((len(v), 2)) if uv is None else np.asarray(uv))
        N.append(np.asarray(g.vertex_normals) @ np.linalg.inv(t[:3, :3]))
        M.append(np.full(len(g.faces), key[nm]))
        o += len(v)
    V, F, UV, N, M = (np.concatenate(x) for x in (V, F, UV, N, M))
    N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12
    _, w = np.unique(np.round(V / (np.ptp(V[:, 1]) * 1e-6)).astype(np.int64), axis=0, return_inverse=True)
    f = w.ravel()[F]
    k = f.max() + 1
    e = np.r_[f[:, :2], f[:, 1:]]
    _, lab = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(k, k)), directed=False)
    c = lab[f[:, 0]]
    order = np.argsort(-np.bincount(c), kind='stable')
    rank = np.empty_like(order)
    rank[order] = np.arange(len(order))
    d = dict(V=V, F=F, UV=UV, N=N, M=M, C=rank[c], mats=mats)
    cache.write_bytes(pickle.dumps(d))
    return d
