"""Tools shared by the wardrobe items of the stylized bodies.

Every item is made for one fixed body (one per sex), in its bind pose, and is written as a skinned GLB on the same
skeleton as the body, so the app binds it to the body's bones as it is. An item is a set of parts (meshes with a kind
and, where it helps, a local 2D parameter); the parts get one UV atlas and three baked maps:

  detail.png  R: shading (0.8 = as tinted), G: trim mask (thread, rivets...: the trim colour), B: second colour mask
              (soles, brims...), A: 1. Linear data, not colour: the app tints it in the shader.
  normal.png  tangent-space normal map (OpenGL convention, +Y = +v), from a baked height field.

Body triangles an item covers are hidden by the app while the item is worn (a bit set over the body's triangles)."""
import base64
import os

import numpy as np
import cv2
import scipy.sparse as sp
from scipy.spatial import cKDTree

import glbout
import rig
import texture as T
from skeleton import Skeleton

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))


def smooth(x):
    x = np.clip(x, 0.0, 1.0)
    return x * x * (3 - 2 * x)


def unit(v):
    v = np.asarray(v, float)
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


class Body:
    """The fixed body an item is made for (bind pose), with its skin weights."""

    def __init__(self, sex, work):
        d = np.load(os.path.join(work, sex, 'final.npz'))
        self.sex = sex
        self.pos, self.tri = d['welded'], d['wtri']          # welded surface (for shape and weights)
        self.split_tri = d['tri']                            # the app's triangles (same order as the welded ones)
        self.nrm = rig.vertex_normals(self.pos, self.tri)
        self.dense = d['dense']
        self.surf = T.Surface(self.pos, np.zeros((len(self.pos), 2)), self.tri)
        self.tree = cKDTree(self.pos)
        base = os.path.join(ROOT, 'assets', 'avatar-creator', sex, 'base.glb')
        self.sk = Skeleton(base)
        s = np.load(os.path.join(work, sex, 'skel.npz'))
        self.sk.t, self.sk.q, self.sk.s = s['t'], s['q'], s['s']
        self.jp = self.sk.joint_positions()
        self.names = self.sk.names
        self.centroid = self.pos[self.tri].mean(1)

    def joint(self, name):
        return self.jp[self.sk.index[name]]

    def closest(self, q):
        t, b, dist = self.surf.closest(q)
        p = (self.pos[self.tri[t]] * b[..., None]).sum(1)
        n = unit((self.nrm[self.tri[t]] * b[..., None]).sum(1))
        return p, n, t, b, dist

    def signed_distance(self, q):
        p, n, _, _, _ = self.closest(q)
        return ((q - p) * n).sum(1), p, n

    def push_out(self, q, gap, iters=4):
        """Moves points that are inside the body, or closer than `gap`, out along the body normal."""
        q = q.copy()
        for _ in range(iters):
            sd, p, n = self.signed_distance(q)
            need = np.clip(gap - sd, 0, 0.05)
            if need.max() < 1e-5:
                break
            q += n * need[:, None]
        return q

    def weights_at(self, q, smooth_tri=None, smooth_iters=0):
        """Dense skin weights for points `q` from the closest body point (optionally smoothed over the item mesh)."""
        _, _, t, b, _ = self.closest(q)
        w = (self.dense[self.tri[t]] * b[..., None]).sum(1)
        if smooth_tri is not None and smooth_iters:
            a = adjacency(len(q), smooth_tri)
            deg = np.maximum(np.asarray(a.sum(1)).ravel(), 1)
            for _ in range(smooth_iters):
                w = 0.5 * w + 0.5 * (a @ w) / deg[:, None]
        return w / np.maximum(w.sum(1, keepdims=True), 1e-9)

    def rigid(self, n, joint):
        w = np.zeros((n, len(self.names)))
        w[:, self.sk.index[joint]] = 1.0
        return w


def adjacency(n, tri):
    i = np.concatenate([tri[:, 0], tri[:, 1], tri[:, 2], tri[:, 1], tri[:, 2], tri[:, 0]])
    j = np.concatenate([tri[:, 1], tri[:, 2], tri[:, 0], tri[:, 0], tri[:, 1], tri[:, 2]])
    a = sp.coo_matrix((np.ones(len(i)), (i, j)), shape=(n, n)).tocsr()
    a.data[:] = 1.0
    return a


def taubin(pos, tri, iters=20, lam=0.5, mu=-0.53, fixed=None):
    a = adjacency(len(pos), tri)
    deg = np.maximum(np.asarray(a.sum(1)).ravel(), 1)[:, None]
    p = pos.copy()
    for _ in range(iters):
        for k in (lam, mu):
            d = (a @ p) / deg - p
            if fixed is not None:
                d[fixed] = 0
            p = p + k * d
    return p


def boundary_vertices(tri):
    e = np.sort(np.concatenate([tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [2, 0]]]), 1)
    u, c = np.unique(e, axis=0, return_counts=True)
    return np.unique(u[c == 1])


def submesh(pos, tri, keep_tri):
    t = tri[keep_tri]
    used = np.unique(t)
    remap = -np.ones(len(pos), int)
    remap[used] = np.arange(len(used))
    return pos[used], remap[t], used


def subdivide(pos, tri, attrs=()):
    """One loop of midpoint subdivision (4 triangles per triangle); attrs are per-vertex arrays interpolated too."""
    e = np.concatenate([tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [2, 0]]])
    es = np.sort(e, 1)
    u, inv = np.unique(es, axis=0, return_inverse=True)
    inv = inv.ravel()
    n = len(pos)
    mid = (pos[u[:, 0]] + pos[u[:, 1]]) / 2
    newp = np.concatenate([pos, mid])
    out_attrs = [np.concatenate([a, (a[u[:, 0]] + a[u[:, 1]]) / 2]) for a in attrs]
    m = len(tri)
    ab, bc, ca = inv[:m] + n, inv[m:2 * m] + n, inv[2 * m:] + n
    a, b, c = tri[:, 0], tri[:, 1], tri[:, 2]
    nt = np.concatenate([np.stack([a, ab, ca], 1), np.stack([ab, b, bc], 1), np.stack([ca, bc, c], 1), np.stack([ab, bc, ca], 1)])
    return newp, nt, out_attrs


class Part:
    """A mesh of an item. kind: an int the item's texel function uses; luv: optional local 2D parameter per vertex."""

    def __init__(self, pos, tri, kind=0, luv=None, nrm=None, weights=None, layout_scale=1.0, smooth_normals=True, morphs=None):
        self.morphs = morphs or {}           # name -> per-vertex position deltas (glTF morph targets)
        self.pos = np.asarray(pos, float)
        self.tri = np.asarray(tri, np.int64)
        self.kind = kind
        self.luv = np.zeros((len(self.pos), 2)) if luv is None else np.asarray(luv, float)
        self.nrm = rig.vertex_normals(self.pos, self.tri) if nrm is None else unit(nrm)
        self.weights = weights
        self.layout_scale = layout_scale


def merge(parts):
    pos, tri, kind, luv, nrm, w, lay = [], [], [], [], [], [], []
    off = 0
    for p in parts:
        pos.append(p.pos)
        tri.append(p.tri + off)
        kind.append(np.full(len(p.pos), p.kind))
        luv.append(p.luv)
        nrm.append(p.nrm)
        w.append(p.weights)
        lay.append(p.pos * p.layout_scale)
        off += len(p.pos)
    return (np.concatenate(pos), np.concatenate(tri), np.concatenate(kind), np.concatenate(luv), np.concatenate(nrm),
            np.concatenate(w), np.concatenate(lay))


def merge_morphs(parts):
    names = sorted({k for p in parts for k in p.morphs})
    return {k: np.concatenate([p.morphs.get(k, np.zeros((len(p.pos), 3))) for p in parts]) for k in names}


class Texels:
    """Per-texel values of the baked atlas: 3D position, normal, local parameter, kind, metres per texel."""

    def __init__(self, ok, P, N, LUV, K, tid, mpt):
        self.ok, self.P, self.N, self.LUV, self.K, self.tid, self.mpt = ok, P, N, LUV, K, tid, mpt


def bake(parts, size, texel_fn, padding=6, log=print):
    """Atlas for the parts, then texel_fn(texels) -> dict(shade, trim, second, height) arrays over the valid texels.
    Returns (vertex arrays, triangles, detail RGBA uint8, normal RGB uint8)."""
    pos, tri, kind, luv, nrm, w, lay = merge(parts)
    vmap, uv, ntri = T.atlas(pos, tri, lay, size, padding=padding)
    npos, nnrm, nluv, nkind, nw = pos[vmap], nrm[vmap], luv[vmap], kind[vmap], w[vmap]
    tid, bary = T.raster(uv, ntri, npos, size)
    ok = tid >= 0
    tt = np.where(ok, tid, 0)

    def interp(attr):
        out = np.zeros((size, size) + attr.shape[1:])
        out[ok] = (attr[ntri[tt[ok]]] * bary[ok][..., None]).sum(1)
        return out
    P, N, LUV = interp(npos), unit(interp(nnrm)), interp(nluv)
    K = np.full((size, size), -1)
    K[ok] = nkind[ntri[tt[ok], 0]]
    # metres per texel (per triangle): the 3D length of one texel step, averaged over u and v
    e1 = npos[ntri[:, 1]] - npos[ntri[:, 0]]
    e2 = npos[ntri[:, 2]] - npos[ntri[:, 0]]
    u1 = (uv[ntri[:, 1]] - uv[ntri[:, 0]]) * size
    u2 = (uv[ntri[:, 2]] - uv[ntri[:, 0]]) * size
    area3 = np.linalg.norm(np.cross(e1, e2), axis=1)
    area2 = np.abs(u1[:, 0] * u2[:, 1] - u1[:, 1] * u2[:, 0])
    mpt_tri = np.sqrt(area3 / np.maximum(area2, 1e-12))
    mpt = np.zeros((size, size))
    mpt[ok] = mpt_tri[tt[ok]]
    tx = Texels(ok, P, N, LUV, K, tid, mpt)
    f = texel_fn(tx)
    shade = np.full((size, size), 0.8)
    trim = np.zeros((size, size))
    second = np.zeros((size, size))
    height = np.zeros((size, size))
    for name, arr in (('shade', shade), ('trim', trim), ('second', second), ('height', height)):
        if name in f:
            arr[ok] = f[name][ok] if f[name].shape == (size, size) else f[name]
    # normal map from the height field, in texture space: dh per texel step / metres per texel
    hx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) / 2
    hy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) / 2
    okx = ok & np.roll(ok, -1, 1) & np.roll(ok, 1, 1)
    oky = ok & np.roll(ok, -1, 0) & np.roll(ok, 1, 0)
    m = np.maximum(mpt, 1e-6)
    gx = np.where(okx, hx / m, 0.0)
    gy = np.where(oky, hy / m, 0.0)
    # image rows grow with v here (the raster uses uv * size directly), so +v is +row
    n = np.stack([-gx, -gy, np.ones_like(gx)], -1)
    n = unit(n)
    detail = np.stack([np.clip(shade, 0, 1.25) / 1.25, np.clip(trim, 0, 1), np.clip(second, 0, 1), np.ones_like(shade)], -1)
    normal = n * 0.5 + 0.5
    detail = T.dilate(detail.astype(np.float32), ok, 12)
    normal = T.dilate(normal.astype(np.float32), ok, 12)
    log(f'  baked {size}px: {ok.mean() * 100:.0f}% of the atlas used, {len(ntri)} triangles')
    verts = dict(pos=npos, nrm=nnrm, uv=uv, weights=nw, morphs={k: d[vmap] for k, d in merge_morphs(parts).items()})
    return verts, ntri, (detail * 255).round().astype(np.uint8), (normal * 255).round().astype(np.uint8)


def hide_bits(body, hidden):
    """The body triangles to hide, as base64 of a little-endian bit set (bit i = triangle i)."""
    bits = np.packbits(np.asarray(hidden, bool), bitorder='little')
    return base64.b64encode(bits.tobytes()).decode()


JPEG = [cv2.IMWRITE_JPEG_QUALITY, 92, cv2.IMWRITE_JPEG_SAMPLING_FACTOR, cv2.IMWRITE_JPEG_SAMPLING_FACTOR_444]


def write_maps(out_dir, item_id, detail, normal):
    """The detail map (R shade, G trim mask, B second-colour mask) and the normal map, as JPEG without chroma
    subsampling (the masks live in separate channels and must not bleed into each other)."""
    for name, img in (('d', detail[..., :3]), ('n', normal)):
        path = os.path.join(out_dir, f'{item_id}_{name}.jpg')
        cv2.imwrite(path, cv2.cvtColor(np.ascontiguousarray(img), cv2.COLOR_RGB2BGR), JPEG)
        old = os.path.join(out_dir, f'{item_id}_{name}.png')
        if os.path.exists(old):
            os.remove(old)


def write_item(body, out_dir, item_id, verts, tri, detail, normal, log=print, quality=None):
    os.makedirs(out_dir, exist_ok=True)
    from skinning import limit4
    j4, w4 = limit4(verts['weights'])
    glbout.write_skinned(os.path.join(out_dir, f'{item_id}.glb'), body.sk, [dict(
        name=item_id, pos=verts['pos'], nrm=verts['nrm'], uv=verts['uv'], joints=j4, weights=w4, tri=tri, material=item_id,
        targets=[(k, np.nonzero(np.abs(d).max(1) > 1e-6)[0], d[np.abs(d).max(1) > 1e-6]) for k, d in verts.get('morphs', {}).items()])],
        'SocialHub avatar-stylized items')
    write_maps(out_dir, item_id, detail, normal)
    log(f'  wrote {item_id}: {len(verts["pos"])} vertices, {len(tri)} triangles')


def surface_band(body, tri_mask, offset, gap=0.004, smooth_iters=15, subdiv=0):
    """A shell over the body triangles in tri_mask, `offset(points, normals)` metres out, smoothed, never inside the body."""
    p, t, used = submesh(body.pos, body.tri, tri_mask)
    n = body.nrm[used]
    for _ in range(subdiv):
        p, t, (n,) = subdivide(p, t, (n,))
        n = unit(n)
    p = taubin(p, t, smooth_iters)
    n = rig.vertex_normals(p, t)
    # outward: agree with the body normals
    _, bn, _, _, _ = body.closest(p)
    if (n * bn).sum(1).mean() < 0:
        t = t[:, ::-1]
        n = -n
    q = p + n * offset(p, n)[:, None]
    q = body.push_out(q, gap)
    return q, t


def boundary_loops(tri):
    """Boundary edges chained into loops (lists of vertex indices)."""
    e = np.concatenate([tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [2, 0]]])
    es = np.sort(e, 1)
    u, inv, c = np.unique(es, axis=0, return_inverse=True, return_counts=True)
    inv = inv.ravel()
    bd = e[c[inv] == 1]                      # directed boundary edges (keep the triangle's orientation)
    nxt = {}
    for a, b in bd:
        nxt[int(a)] = int(b)
    loops, seen = [], set()
    for s in list(nxt):
        if s in seen:
            continue
        loop, v = [], s
        while v not in seen and v in nxt:
            seen.add(v)
            loop.append(v)
            v = nxt[v]
        if len(loop) > 2:
            loops.append(loop)
    return loops


def fill_concave(p, tri, iters=30, mask=None, step=0.5):
    """Lets cloth bridge hollows (between pecs, the cleavage, the spine groove): concave vertices move out."""
    a = adjacency(len(p), tri)
    deg = np.maximum(np.asarray(a.sum(1)).ravel(), 1)[:, None]
    p = p.copy()
    for _ in range(iters):
        n = rig.vertex_normals(p, tri)
        lap = (a @ p) / deg - p
        out = np.maximum((lap * n).sum(1), 0)
        if mask is not None:
            out = out * mask
        p = p + n * (out * step)[:, None]
    return p


def add_rim(pos, tri, nrm, luv, depth=0.004, loops=None):
    """Folds every open edge inwards by `depth` (a hem), so cut cloth reads as having a thickness."""
    loops = boundary_loops(tri) if loops is None else loops
    P, F, N, UV = [pos], [tri], [nrm], [luv]
    off = len(pos)
    for loop in loops:
        k = len(loop)
        idx = np.array(loop)
        P.append(pos[idx] - nrm[idx] * depth)
        N.append(-nrm[idx])
        UV.append(luv[idx])
        f = []
        for i in range(k):
            a, b = idx[i], idx[(i + 1) % k]
            a2, b2 = off + i, off + (i + 1) % k
            # boundary edge a->b belongs to a triangle with this orientation; the rim continues it outward-facing
            f += [[b, a, a2], [b, a2, b2]]
        F.append(np.array(f))
        off += k
    return np.concatenate(P), np.concatenate(F), unit(np.concatenate(N)), np.concatenate(UV)


def clip_by_field(pos, tri, f, attrs=()):
    """Keeps the part of the mesh where f < 0, cutting triangles exactly along f = 0 (new vertices on the edges).
    attrs: per-vertex arrays interpolated onto the new vertices."""
    f = np.asarray(f, float).copy()
    f[np.abs(f) < 1e-9] = -1e-9
    P = [p for p in pos]
    A = [list(a) for a in attrs]
    edge_cache = {}

    def cut(i, j):
        key = (min(i, j), max(i, j))
        if key in edge_cache:
            return edge_cache[key]
        t = f[i] / (f[i] - f[j])
        P.append(pos[i] + (pos[j] - pos[i]) * t)
        for k, a in enumerate(attrs):
            A[k].append(a[i] + (a[j] - a[i]) * t)
        edge_cache[key] = len(P) - 1
        return edge_cache[key]
    out = []
    for a, b, c in tri:
        ins = [f[a] < 0, f[b] < 0, f[c] < 0]
        n = sum(ins)
        if n == 3:
            out.append([a, b, c])
        elif n == 0:
            continue
        else:
            v = [a, b, c]
            # rotate so that the lone vertex (inside if n == 1, outside if n == 2) comes first
            k = ins.index(True) if n == 1 else ins.index(False)
            v = v[k:] + v[:k]
            p, q, r = v
            pq, pr = cut(p, q), cut(p, r)
            if n == 1:
                out.append([p, pq, pr])
            else:
                out.append([pq, q, r])
                out.append([pq, r, pr])
    P = np.array(P)
    out = np.array(out)
    used = np.unique(out)
    remap = -np.ones(len(P), int)
    remap[used] = np.arange(len(used))
    return P[used], remap[out], [np.array(a)[used] for a in A]
