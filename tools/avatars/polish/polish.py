"""The last step of a garment: soft lines (README.md).

    python3 tools/avatars/polish/polish.py <folder of finished garments> <folder to write> [regular expression of ids]

Per garment mesh: edges that are open (hems, necks, plates of armour) become smooth curves, bends that were a few flat triangles become round,
the shading runs over the seams of the picture, plates of armour lose their inner side (it showed through as dark patches), and every
vertex learns what it is made of (`_SURFACE`: metal, roughness, and for a cape its place across and down the cloth, which `engine/cape.ts` moves).
Triangles, pictures, joints and the skin they hide otherwise stay. A garment that was polished before is refused (`extras.polished`).
Needs numpy, scipy, trimesh, rtree.
"""
import json
import re
import struct
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / 'heads'))
from geo import *  # noqa: E402,F401,F403
from geo import border, cKDTree, compact, diffuse, edges, mesh, normals, np, sm, sparse, split, trimesh, unit, weld  # noqa: E402

TYPES = {5126: '<f4', 5120: 'i1', 5121: 'u1', 5122: '<i2', 5123: '<u2', 5125: '<u4'}
SIZE = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
# the parts of a costume lie in their own rectangles of the picture (tools/free-clothes/costume.py)
RECT = {2: [(0, 0, .5, 1), (.5, 0, .5, 1)], 3: [(0, 0, .5, 1), (.5, 0, .5, .5), (.5, .5, .5, .5)], 4: [(0, 0, .5, .5), (.5, 0, .5, .5), (0, .5, .5, .5), (.5, .5, .5, .5)]}
MAIL, STEEL, BRASS, WOOL, SILK, VELVET, GOWN = (0.55, 0.52), (0.92, 0.36), (0.95, 0.33), (0, 0.8), (0, 0.55), (0, 0.72), (0, 0.6)
PARTS = {
    'knight': [('cloth', MAIL), ('plate', STEEL)],
    'black_knight': [('cloth', MAIL), ('plate', STEEL), ('cape', VELVET)],
    'spartan': [('cloth', WOOL), ('plate', BRASS), ('cape', VELVET)],
    'royal_guard': [('cloth', MAIL), ('plate', STEEL), ('cloth', WOOL), ('cape', VELVET)],
    'king': [('cloth', VELVET), ('cape', VELVET)],
    'queen': [('cloth', GOWN), ('cape', VELVET)],
    'princess': [('cloth', GOWN), ('cape', SILK)],
    'witch': [('cloth', WOOL), ('cape', VELVET)],
    'elf': [('cloth', GOWN), ('cape', SILK)],
}


LONG = re.compile(r'top_(king|wizard|monk|queen|princess|witch|goddess|elf)$')


def read(path):
    b = path.read_bytes()
    n = struct.unpack('<I', b[12:16])[0]
    doc = json.loads(b[20:20 + n])
    o = 28 + n

    def acc(i):
        a = doc['accessors'][i]
        v = doc['bufferViews'][a['bufferView']]
        dt = np.dtype(TYPES[a['componentType']])
        c = SIZE[a['type']]
        return np.ndarray((a['count'], c), dt, b, o + v.get('byteOffset', 0) + a.get('byteOffset', 0), (v.get('byteStride', dt.itemsize * c), dt.itemsize)).copy()
    return doc, acc


def loops(F):
    """Open edges as neighbours along the edge: for every border vertex its two border neighbours (others are left alone)."""
    e = np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1)
    e, c = np.unique(e, axis=0, return_counts=True)
    e = e[c == 1]
    d = np.bincount(e.ravel(), minlength=F.max() + 1)
    return e, d


def soften_edges(P, F, rounds, most=0.007):
    """Taubin smoothing along open edges; the cloth beside them follows, so nothing folds."""
    e, d = loops(F)
    if not len(e):
        return P
    n = len(P)
    on = d == 2
    A = sparse.coo_matrix((np.ones(2 * len(e)), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), (n, n)).tocsr()
    A = sparse.diags(np.where(d > 0, 1 / np.maximum(d, 1), 0)) @ A
    Q = P.copy()
    for _ in range(rounds):
        for f in (0.55, -0.57):
            Q = Q + f * (A @ Q - Q) * on[:, None]
    move = Q - P
    far = np.linalg.norm(move, axis=1, keepdims=True)
    move *= np.minimum(1, most / np.maximum(far, 1e-9))
    # spread into the cloth: harmonic over three rings
    g = edges(F)
    B = sparse.coo_matrix((np.ones(2 * len(g)), (np.r_[g[:, 0], g[:, 1]], np.r_[g[:, 1], g[:, 0]])), (n, n)).tocsr()
    B = sparse.diags(1 / np.maximum(np.asarray(B.sum(1)).ravel(), 1)) @ B
    m = move.copy()
    for _ in range(6):
        m = np.where(d[:, None] > 0, move, (B @ m) * 0.8)
    return P + m


def even(P, F, rounds, hold):
    """Plain surfaces of metal: bumps of the thinning go (Taubin over the surface), open edges hold."""
    n = len(P)
    g = edges(F)
    B = sparse.coo_matrix((np.ones(2 * len(g)), (np.r_[g[:, 0], g[:, 1]], np.r_[g[:, 1], g[:, 0]])), (n, n)).tocsr()
    B = sparse.diags(1 / np.maximum(np.asarray(B.sum(1)).ravel(), 1)) @ B
    Q = P.copy()
    for _ in range(rounds):
        for f in (0.5, -0.52):
            Q = Q + f * (B @ Q - Q) * (~hold)[:, None]
    return Q


def body(sex):
    """The body as it was made (the garments were fitted to it)."""
    doc, acc = read(HERE.parents[2] / 'assets' / 'avatars' / f'{sex}.glb')
    p = doc['meshes'][0]['primitives'][0]
    P, F, _ = weld(acc(p['attributes']['POSITION']).astype(float), acc(p['indices']).reshape(-1, 3).astype(int))
    return P, F, diffuse(P, F, normals(P, F), 0.02), cKDTree(P), acc(p['indices']).size // 3


def away(B, P):
    """The direction away from the body at each point."""
    d, i = B[3].query(P, k=6)
    w = 1 / (d + 0.004) ** 2
    return unit((B[2][i] * w[:, :, None]).sum(1))


def outer_side(B, P, F):
    """The triangles of closed plates that face away from the body, without the holes that bumps leave."""
    c = P[F].mean(1)
    n = unit(np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]))
    s = (n * away(B, c)).sum(1)
    e = trimesh.graph.face_adjacency(F)
    A = sparse.coo_matrix((np.ones(2 * len(e)), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), (len(F),) * 2).tocsr()
    A = sparse.diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A
    for _ in range(5):
        s = 0.5 * s + 0.5 * (A @ s)
    pick = s > 0.12

    def islands(mask, small, area):
        q = e[mask[e].all(1)]
        for comp in trimesh.graph.connected_components(q, nodes=np.where(mask)[0], min_len=1):
            size = np.linalg.norm(np.cross(P[F[comp, 1]] - P[F[comp, 0]], P[F[comp, 2]] - P[F[comp, 0]]), axis=1).sum() / 2
            if len(comp) < small or size < area:
                yield comp
    for comp in list(islands(~pick, 0, 0.0028)):
        pick[comp] = True  # a hole smaller than 5 x 5 cm
    for comp in list(islands(pick, 10, 0.0012)):
        pick[comp] = False
    return pick


def over(B, P, F, below, clear, most=0.03, only=None):
    """Lifts a layer until it lies `clear` metres over the layers below it; the lift is spread so that no dent shows."""
    T = mesh(*below)
    n = away(B, P)
    start = P - n * most
    ti, ri, loc = T.ray.intersects_id(start, n, multiple_hits=True, return_locations=True)
    h = ((loc - P[ri]) * n[ri]).sum(1)
    ok = h < most
    lift = np.zeros(len(P))
    np.maximum.at(lift, ri[ok], h[ok] + clear)
    if only is not None:
        lift *= only
    # triangles between two lifted points must clear it as well: the highest neighbour counts, then it is evened out
    g = edges(F)
    for _ in range(2):
        m = lift.copy()
        np.maximum.at(m, g[:, 0], lift[g[:, 1]])
        np.maximum.at(m, g[:, 1], lift[g[:, 0]])
        lift = m
    lift = np.maximum(diffuse(P, F, lift, 0.012), 0)
    return P + n * lift[:, None]


def bodies(F, n):
    return sparse.csgraph.connected_components(sparse.coo_matrix((np.ones(2 * len(F)), (np.r_[F[:, 0], F[:, 1]], np.r_[F[:, 1], F[:, 2]])), (n, n)))


def plain_metal(name, folder, a, wf, inv, f):
    """Straps that were painted as leather on steel look like stains at this size: they take the steel's own colour."""
    from PIL import Image
    im = np.asarray(Image.open(folder / f'{name}_base.jpg').convert('RGB')).astype(float)
    h, w = im.shape[:2]
    look = lambda q: im[np.clip((q[:, 1] * h).astype(int), 0, h - 1), np.clip((q[:, 0] * w).astype(int), 0, w - 1)]
    x = look(a[:, 6:8])
    k, lab = bodies(wf, inv.max() + 1)
    lab = lab[inv]
    v = np.where(lab == np.bincount(lab).argmax())[0]
    grey = v[np.argmin(np.abs(x[v] - np.median(x[v], 0)).sum(1))]
    t = a[f][:, :, 6:8]
    red = np.stack([(lambda c: c[:, 0] - c[:, 2])(look((t * np.array(m)[None, :, None]).sum(1))) for m in ((1 / 3,) * 3, (.6, .2, .2), (.2, .6, .2), (.2, .2, .6))], 1)
    for c in range(k):
        m = lab[f[:, 0]] == c
        if m.any() and (red[m] > 18).mean() > 0.08:
            a[lab == c, 6:8] = a[grey, 6:8]


def costume_of(name):
    return next((k for k in PARTS if re.fullmatch(rf'(fe)?male_top_{k}', name)), None)


def polish(src, dst, name):
    doc, acc = read(src)
    prim = doc['meshes'][0]['primitives'][0]
    m = doc['meshes'][0]
    ex = m.get('extras') or prim.get('extras') or {}
    if 'alphaTest' in ex.get('garmentLook', {}) and not costume_of(name):  # hair cards and lace: single leaves with their own shading
        dst.write_bytes(src.read_bytes())
        return f'{name}: cut out by its picture, as built'
    if ex.get('polished'):
        raise SystemExit(f'{name} was polished before: start from the garment as it was built')
    look = ex.get('garmentLook', {})
    P, N, uv = acc(prim['attributes']['POSITION']).astype(float), acc(prim['attributes']['NORMAL']).astype(float), acc(prim['attributes']['TEXCOORD_0'])
    uvt = doc['accessors'][prim['attributes']['TEXCOORD_0']]
    uv = uv.astype(float) / (65535 if uvt['componentType'] == 5123 else 1)
    J, W = acc(prim['attributes']['JOINTS_0']).astype(int), acc(prim['attributes']['WEIGHTS_0'])
    W = W.astype(float) / (1 if W.dtype == np.dtype('<f4') else np.iinfo(W.dtype).max)
    F = acc(prim['indices']).reshape(-1, 3).astype(int)
    if N.max() > 1.5:
        N = N / 127
    before = len(F)
    kind = costume_of(name)
    nj = max(int(J.max()) + 1, 52)
    full = np.zeros((len(P), nj))
    np.add.at(full, (np.repeat(np.arange(len(P)), J.shape[1]), J.ravel()), W.ravel())
    surf = np.tile([look.get('metalness', 0), look.get('roughness', 0.95), 0.0, 0.0], (len(P), 1)).astype(float)
    part = np.zeros(len(F), int)
    if kind:
        parts = PARTS[kind]
        mid = uv[F].mean(1)
        for i, ((what, (metal, rough)), (x, y, w, h)) in enumerate(zip(parts, RECT[len(parts)])):
            t = (mid[:, 0] >= x) & (mid[:, 0] < x + w) & (mid[:, 1] >= y) & (mid[:, 1] < y + h)
            part[t] = i
            v = np.unique(F[t])
            surf[v, 0], surf[v, 1] = metal, rough
            if what == 'cape':
                surf[v, 2] = np.clip((uv[v, 0] - x) / w, 0, 1)
                surf[v, 3] = np.clip((uv[v, 1] - y) / h, 1 / 255, 1)
    A = np.c_[P, N, uv, surf, full]
    B = body(name.split('_')[0])
    out = []
    below = []  # the layers under the part at hand, as they came out
    for i in range(part.max() + 1):
        what = PARTS[kind][i][0] if kind else 'cloth'
        a, f = compact(A, F[part == i])
        wp, wf, inv = welded(a[:, :3], f)
        if what == 'plate':
            keep = outer_side(B, wp, wf)
            f = f[keep]
            a, f = compact(a, f)
            wp, wf, inv = welded(a[:, :3], f)
            wp = soften_edges(wp, wf, 14, 0.012)
            wp = even(wp, wf, 6, loops(wf)[1] > 0)
            wp = over(B, wp, wf, stack([(B[0], B[1]), *below]), 0.004)
            if not kind.startswith('spartan'):
                plain_metal(name, src.parent if (src.parent / f'{name}_base.jpg').exists() else dst.parent, a, wf, inv, f)
            a[:, 3:6] = 0  # the old shading of the plates is not kept
        elif what == 'cloth':
            q = soften_edges(wp, wf, 5)
            n = away(B, wp)
            wp = q - np.minimum(((q - wp) * n).sum(1), 0)[:, None] * n  # never closer to the skin than it was made
        if kind == 'king' and what == 'cloth':
            k, lab = bodies(wf, len(wp))
            for c in range(k):
                v = np.where(lab == c)[0]
                if wp[v, 1].min() > 1.25 and wp[v, 1].max() > 1.5 and abs(wp[v, 0]).max() < 0.5 and len(v) > 200:
                    t = lab[wf[:, 0]] == c
                    q, g = compact(wp, wf[t])
                    wp[np.unique(wf[t])] = over(B, q, g, compact(wp, wf[~t]), 0.005)
        if what == 'cape':
            wp = drape(B, wp, wf, a[np.unique(inv, return_index=True)[1], 6:8], stack(below))
            for j, (what_j, _) in enumerate(PARTS[kind][:i]):
                if what_j == 'plate':
                    q, g = out[j]
                    out[j] = compact(q, g[~pokes(B, q[:, :3], g, wp, wf)])
        if what == 'cloth' and LONG.search(name):  # a long skirt is one cloth: the two legs share it, so that a stride does not fold it through itself
            first = np.unique(inv, return_index=True)[1]
            w = a[first, 12:]
            k = (1 - sm(0.78, 1.0, wp[:, 1]))[:, None]
            soft = diffuse(wp, wf, w, 0.065)
            # layers that lie on each other (pleats) go the same way
            d, near = cKDTree(wp).query(wp, k=64, distance_upper_bound=0.07)
            g = np.exp(-(np.minimum(d, 1) / 0.035) ** 2)
            near = np.where(np.isfinite(d), near, 0)
            soft = (soft[near] * g[:, :, None]).sum(1) / g.sum(1)[:, None]
            w = w * (1 - k) + soft * k
            a[:, 12:] = w[inv]
        a[:, :3] = wp[inv]
        n = normals(wp, wf)[inv]
        old = a[:, 3:6]
        # a real crease (a sole, a collar's fold) keeps its own shading
        a[:, 3:6] = unit(np.where(((n * old).sum(1) < 0.5)[:, None] & (np.linalg.norm(old, axis=1) > 0.5)[:, None], old, n))
        if what != 'cape':
            a, f = round_bends(a, f, 0.55 if what == 'plate' else 0.15 if '_hair_' in name else 0.3 if '_shoes_' in name else 0.4)
        if what == 'cape':
            a, f = compact(a, f)
        below.append((a[:, :3], f))
        out.append((a, f))
    A = np.concatenate([a for a, _ in out])
    off = np.cumsum([0] + [len(a) for a, _ in out])
    F = np.concatenate([f + o for (_, f), o in zip(out, off)])
    if '_hair_' not in name:
        ex = hidden(B, ex, A[:, :3], F, LONG.search(name) is not None)
    write(dst, doc, prim, ex, A, F, name)
    return f'{name}: {before} -> {len(F)} triangles, {src.stat().st_size // 1024} -> {dst.stat().st_size // 1024} KB'


def stack(layers):
    n = np.cumsum([0] + [len(p) for p, _ in layers])
    return np.concatenate([p for p, _ in layers]), np.concatenate([f + k for (_, f), k in zip(layers, n)])


def pokes(B, P, F, CP, CF):
    """Triangles of a plate on the back that would come out through the cape."""
    c = P[F].mean(1)
    n = away(B, c)
    T = mesh(CP, CF)
    hit = lambda d: np.isin(np.arange(len(c)), T.ray.intersects_id(c - d * 0.004, d, multiple_hits=False)[1])
    ti, ri, loc = T.ray.intersects_id(c, -n, multiple_hits=False, return_locations=True)
    inside = np.zeros(len(c), bool)
    inside[ri[np.linalg.norm(loc - c[ri], axis=1) < 0.04]] = True
    return inside & ~hit(n) & (c[:, 1] > 1.35) & (c[:, 2] < 0.02)


def drape(B, P, F, place, below):
    """The cape is laid again over everything on the shoulders and the back, as one smooth cloth (a grid of 33 x 33 points and its lining)."""
    from scipy.ndimage import gaussian_filter as blur, maximum_filter
    _, lab = bodies(F, len(P))
    u, v = np.round(place[:, 0], 4), np.round(place[:, 1], 4)
    cols, rows = np.unique(u), np.unique(v)
    assert len(cols) == len(rows) == 33, (len(cols), len(rows))
    at = np.searchsorted(rows, v), np.searchsorted(cols, u)
    sides = [lab == c for c in (0, 1)]
    G = [np.zeros((33, 33, 3)) for _ in sides]
    for g, m in zip(G, sides):
        g[at[0][m], at[1][m]] = P[m]
    outer = int(G[1][20, 16, 2] < G[0][20, 16, 2])  # the back is towards -z
    X = G[1 - outer].copy()
    top = 1 - sm(8, 15, np.arange(33.0))[:, None]  # rows on the shoulders and the upper back
    T = mesh(*below)
    for step in range(5):
        S = np.stack([blur(X[..., i], (1.2, 1.4), mode='nearest') for i in range(3)], -1)
        S[:, :, 0] = X[:, :, 0]
        X = X + (S - X) * top[..., None]
        q = X.reshape(-1, 3)
        n = away(B, q)
        ti, ri, loc = T.ray.intersects_id(q - n * 0.03, n, multiple_hits=True, return_locations=True)
        h = ((loc - q[ri]) * n[ri]).sum(1)
        ok = h < 0.045
        lift = np.zeros(len(q))
        np.maximum.at(lift, ri[ok], h[ok] + 0.009)
        lift = blur(maximum_filter(lift.reshape(33, 33), 3), 1.1, mode='nearest') * top
        X = X + n.reshape(33, 33, 3) * lift[..., None]
    du, dv = np.gradient(X, axis=1), np.gradient(X, axis=0)
    n = unit(np.cross(du, dv).reshape(-1, 3)).reshape(33, 33, 3)
    if n[25, 16, 2] > 0:
        n = -n
    out = np.zeros_like(P)
    for i, m in enumerate(sides):
        out[m] = (X + n * (0.004 if i == outer else 0))[at[0][m], at[1][m]]
    return out


def hidden(B, ex, P, F, long):
    """Skin that lies wholly under the cloth, or would come out through it by a few millimetres, is not drawn."""
    import base64
    h = ex.get('hidesBodyTriangles')
    if not h or h['count'] != len(B[1]):
        return ex
    bits = np.unpackbits(np.frombuffer(base64.b64decode(h['mask']), np.uint8), bitorder='little')
    T = mesh(P, F)
    n = B[2]
    ti, ri, loc = T.ray.intersects_id(B[0] - n * 0.006, n, multiple_hits=True, return_locations=True)
    d = np.linalg.norm(loc - (B[0] - n * 0.006)[ri], axis=1)
    under = np.zeros(len(B[0]), bool)
    under[ri[d < 0.018]] = True
    if long:  # and under a long skirt all of the leg but its last part: in a run the cloth would show it
        ti, ri, loc = T.ray.intersects_id(B[0], n * [1, 0, 1], multiple_hits=True, return_locations=True)
        ok = np.linalg.norm(loc - B[0][ri], axis=1) < 0.35
        legs = np.zeros(len(B[0]), bool)
        legs[ri[ok]] = True
        low = P[(P[:, 1] < 0.6) & (P[:, 2] > -0.1), 1]
        y = B[0][:, 1]
        under |= legs & (y < 0.9) & (y > np.quantile(low, 0.02) + 0.12) & (abs(B[0][:, 0]) < 0.35)
    more = under[B[1]].all(1)
    bits[:len(more)] |= more.astype(np.uint8)
    return dict(ex, hidesBodyTriangles=dict(h, mask=base64.b64encode(np.packbits(bits, bitorder='little').tobytes()).decode()))


def welded(P, F):
    k = np.round(P / 1e-5).astype(np.int64)
    _, first, inv = np.unique(k, axis=0, return_index=True, return_inverse=True)
    inv = inv.ravel()
    return P[first], inv[F], inv


def round_bends(a, f, most):
    """Edges whose two ends face well apart are split and the new point put on the curve through both (at most `most` more triangles)."""
    size0 = len(f)
    for angle in (22, 30, 40):
        cos = np.cos(np.radians(angle))
        b, g, _ = split(a, f, lambda m, l: (l > 0.009) & (np.linalg.norm(m[:, 3:6], axis=1) < np.sqrt((1 + cos) / 2)), curved='columns', rounds=2)
        if len(g) <= size0 * (1 + most):
            break
    else:
        return a, f
    b[:, 3:6] = unit(b[:, 3:6])
    return b, g


def write(dst, doc, prim, ex, A, F, name):
    o = np.unique(F.ravel(), return_index=True)
    order = o[0][np.argsort(o[1])]
    rank = np.zeros(len(A), int)
    rank[order] = np.arange(len(order))
    A, F = A[order], rank[F]
    full = A[:, 12:]
    j = np.argsort(-full, 1)[:, :4]
    w = np.take_along_axis(full, j, 1)
    w /= w.sum(1, keepdims=True)
    q = np.floor(w * 255 + 1e-6).astype(int)
    q[np.arange(len(q)), q.argmax(1)] += 255 - q.sum(1)
    j = np.where(q > 0, j, 0)
    p4 = A[:, :3].astype('<f4')
    norm = np.c_[np.round(np.clip(A[:, 3:6], -1, 1) * 127), np.zeros(len(A))].astype('i1')
    uv = A[:, 6:8]
    packed = uv.min() >= 0 and uv.max() <= 1
    arrays = [('POSITION', p4, 5126, 'VEC3', {'min': [float(v) for v in p4.min(0)], 'max': [float(v) for v in p4.max(0)]}), ('NORMAL', norm, 5120, 'VEC3', {'normalized': True}),
              ('TEXCOORD_0', np.round(uv * 65535).astype('<u2') if packed else uv.astype('<f4'), 5123 if packed else 5126, 'VEC2', {'normalized': True} if packed else {}),
              ('JOINTS_0', j.astype('u1'), 5121, 'VEC4', {}), ('WEIGHTS_0', q.astype('u1'), 5121, 'VEC4', {'normalized': True})]
    if np.ptp(A[:, 8:12], axis=0).max() > 0:
        arrays.append(('_SURFACE', np.round(A[:, 8:12].clip(0, 1) * 255).astype('u1'), 5121, 'VEC4', {'normalized': True}))
    sk = doc['skins'][0]
    ibm = write.ibm
    items = [(a, ct, ty, 34962, e) for _, a, ct, ty, e in arrays] + [(F.reshape(-1).astype('<u2' if len(A) < 65536 else '<u4'), 5123 if len(A) < 65536 else 5125, 'SCALAR', 34963, {})]
    if ibm is not None:
        items.append((ibm.astype('<f4'), 5126, 'MAT4', None, {}))
    buf, bv, ac = b'', [], []
    for i, (a, ct, ty, tg, e) in enumerate(items):
        buf += b'\0' * (-len(buf) % 4)
        v = dict(buffer=0, byteOffset=len(buf), byteLength=a.nbytes)
        if tg:
            v['target'] = tg
        if tg == 34962:
            v['byteStride'] = a.nbytes // len(a)
        bv.append(v)
        buf += a.tobytes()
        ac.append(dict(bufferView=i, componentType=ct, count=len(a), type=ty, **e))
    buf += b'\0' * (-len(buf) % 4)
    n = len(arrays)
    out = {k: v for k, v in doc.items() if k not in ('accessors', 'bufferViews', 'buffers', 'meshes', 'skins')}
    out['skins'] = [dict(sk, **({'inverseBindMatrices': n + 1} if ibm is not None else {}))]
    if ibm is None:
        out['skins'][0].pop('inverseBindMatrices', None)
    p = dict(prim, attributes={k: i for i, (k, *_) in enumerate(arrays)}, indices=n)
    p.pop('extras', None)
    out['meshes'] = [dict(doc['meshes'][0], primitives=[p], extras=dict(ex, polished=1))]
    for key in ('extensionsUsed', 'extensionsRequired'):
        out[key] = sorted({*out.get(key, []), 'KHR_mesh_quantization'})
    out.update(buffers=[dict(byteLength=len(buf))], bufferViews=bv, accessors=ac)
    s = json.dumps(out, separators=(',', ':')).encode()
    s += b' ' * (-len(s) % 4)
    dst.write_bytes(struct.pack('<4sII', b'glTF', 2, 28 + len(s) + len(buf)) + struct.pack('<I4s', len(s), b'JSON') + s + struct.pack('<I4s', len(buf), b'BIN\0') + buf)


write.ibm = None


def one(job):
    src, dst = job
    doc, acc = read(src)
    i = doc['skins'][0].get('inverseBindMatrices')
    write.ibm = acc(i) if i is not None else None
    return polish(src, dst, src.stem)


if __name__ == '__main__':
    from concurrent.futures import ProcessPoolExecutor
    a, b = Path(sys.argv[1]), Path(sys.argv[2])
    want = re.compile(sys.argv[3] if len(sys.argv) > 3 else '.')
    jobs = [(p, b / p.name) for p in sorted(a.glob('*.glb')) if want.search(p.stem)]
    with ProcessPoolExecutor(4) as e:
        for line in e.map(one, jobs):
            print(line)
