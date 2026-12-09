"""Vertex correspondence between two exports of the same character with different shape settings.

The exporter welds coincident vertices, so two exports can differ by a few vertices and their order can shift. Every base
vertex is matched to the variant vertex in the same material with the same UV; ties (welded copies, hard edges) are broken
by the nearest position after normalising each material's bounding box (this survives the large height changes)."""
import numpy as np


def prim_vertex_sets(g):
    """material name -> sorted unique vertex indices used by that material's primitive(s)."""
    out = {}
    m = g.doc['meshes'][0]
    for p in m['primitives']:
        name = g.doc['materials'][p['material']]['name']
        idx = np.unique(g.accessor(p['indices']).ravel())
        out[name] = np.union1d(out.get(name, np.zeros(0, np.int64)), idx)
    return out


def shared_attr(g, attr):
    m = g.doc['meshes'][0]
    return g.accessor(m['primitives'][0]['attributes'][attr]).astype(np.float64)


def correspond(base, var, materials=None):
    """Returns an int array: base vertex -> variant vertex (or -1 when unmatched)."""
    bpos, vpos = shared_attr(base, 'POSITION'), shared_attr(var, 'POSITION')
    buv, vuv = shared_attr(base, 'TEXCOORD_0'), shared_attr(var, 'TEXCOORD_0')
    bsets, vsets = prim_vertex_sets(base), prim_vertex_sets(var)
    result = np.full(len(bpos), -1, dtype=np.int64)
    for name, bidx in bsets.items():
        if materials is not None and name not in materials:
            continue
        vidx = vsets.get(name)
        if vidx is None or len(vidx) == 0:
            continue
        # normalise positions per material
        def norm(pos, idx):
            lo, hi = pos[idx].min(0), pos[idx].max(0)
            return (pos[idx] - lo) / np.maximum(hi - lo, 1e-9)
        bn, vn = norm(bpos, bidx), norm(vpos, vidx)
        key = lambda uv: np.round(uv * 1e5).astype(np.int64)
        bk, vk = key(buv[bidx]), key(vuv[vidx])
        groups = {}
        for j, k in enumerate(map(tuple, vk)):
            groups.setdefault(k, []).append(j)
        for i, k in enumerate(map(tuple, bk)):
            cand = groups.get(k)
            if not cand:
                continue
            if len(cand) == 1:
                result[bidx[i]] = vidx[cand[0]]
            else:
                c = np.array(cand)
                d = ((vn[c] - bn[i]) ** 2).sum(1)
                result[bidx[i]] = vidx[c[np.argmin(d)]]
    return result
