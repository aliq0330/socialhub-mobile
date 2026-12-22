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


ROBE = re.compile(r'male_top_(king|wizard|monk)$')  # one robe in three pictures; its skirt is woven anew (`skirt`)
# the line of the neck of the hooded jackets: the angle from the front (degrees) and the height (m)
ARMPIT = {'male': [0.225, 1.42, -0.02], 'female': [0.175, 1.44, -0.02]}  # where their sleeves were folded over themselves
NECKLINE = {'male': ([0, 9, 12, 17, 25, 44, 70, 100, 140, 180], [1.40, 1.441, 1.473, 1.505, 1.542, 1.585, 1.617, 1.624, 1.608, 1.600]),
            'female': ([0, 7.5, 10.5, 15.5, 23, 38, 65, 100, 140, 180], [1.40, 1.444, 1.494, 1.524, 1.547, 1.573, 1.597, 1.603, 1.590, 1.582])}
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
        if what == 'cloth' and ROBE.fullmatch(name):
            a, f = skirt(a, f, robe_picture(name, src.parent, dst.parent))
        if name.endswith('_hoodie'):
            a, f = lining(name, a, f, doc)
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
        if name.endswith('shoes_brown_boots'):
            a, f = lid(a, f)
        below.append((a[:, :3], f))
        out.append((a, f))
    A = np.concatenate([a for a, _ in out])
    off = np.cumsum([0] + [len(a) for a, _ in out])
    F = np.concatenate([f + o for (_, f), o in zip(out, off)])
    if '_hair_' not in name:
        ex = hidden(B, ex, A[:, :3], F, LONG.search(name) is not None, ROBE.fullmatch(name) is not None)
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


def lining(name, a, f, doc):
    """The inside of a hood was crumpled layers lying on the neck in triangles of 4 to 10 cm: a torn edge round the neck. What lay on the skin there goes;
    a new lining follows the skin itself, 5 mm over it and moving with it, with a smooth line of the neck and an edge that turns in."""
    sex = name.split('_')[0]
    at = lambda p: np.degrees(np.abs(np.arctan2(p[:, 0], p[:, 2] + 0.055)))
    top = lambda p: np.interp(at(p), *NECKLINE[sex])
    skin, acc = read(HERE.parents[2] / 'assets' / 'avatars' / f'bodies/{sex}.glb')
    names = lambda d: [d['nodes'][j].get('name') for j in d['skins'][0]['joints']]
    assert names(skin) == names(doc)
    p = skin['meshes'][0]['primitives'][0]['attributes']
    SP, SF = acc(p['POSITION']).astype(float), acc(skin['meshes'][0]['primitives'][0]['indices']).reshape(-1, 3).astype(int)
    SJ, SW = acc(p['JOINTS_0']).astype(int), acc(p['WEIGHTS_0']).astype(float)
    T = mesh(SP, SF)
    # the folds under the arms: the cloth is drawn tight there, 9 mm over the skin
    wp, wf, inv = welded(a[:, :3], f)
    first = np.unique(inv, return_index=True)[1]
    k = sm(0.13, 0.06, np.linalg.norm((np.c_[np.abs(wp[:, 0]), wp[:, 1:]] - ARMPIT[sex]) * [1, 1, 0.7], axis=1))[:, None]
    w = a[first, 12:]
    a[:, 12:] = (w + (diffuse(wp, wf, w, 0.04) - w) * k)[inv]
    for _ in range(4):
        wp = wp + (diffuse(wp, wf, wp, 0.03) - wp) * k
        near, dist, tri = trimesh.proximity.closest_point(T, wp)
        out = T.face_normals[tri]
        lack = np.maximum(0.009 - ((wp - near) * out).sum(1), 0) * k[:, 0]
        wp = wp + out * np.minimum(lack, 0.04)[:, None]
    pocket = sm(0.075, 0.03, np.linalg.norm(wp - [0.0, 1.57, -0.2], axis=1))[:, None] * (sex == 'male')  # a small fold on the back of his hood
    for _ in range(3):
        wp = wp + (diffuse(wp, wf, wp, 0.014) - wp) * pocket
    a[:, :3] = wp[inv]
    k = np.maximum(k, pocket)
    a[k[inv, 0] > 0.3, 3:6] = 0  # the shading of the folds goes with them
    # the old lining
    neck = lambda p: (p[:, 1] > 1.44) & (np.hypot(p[:, 0], p[:, 2] + 0.055) < 0.16)
    a, f, _ = split(a, f, lambda m, l: (l > 0.025) & neck(m) & (trimesh.proximity.closest_point(T, m[:, :3])[1] < 0.03), curved=False, rounds=3)
    near, dist, tri = trimesh.proximity.closest_point(T, a[:, :3])
    far = np.hypot(a[:, 0], a[:, 2] + 0.055)
    reach = np.interp(at(a), [0, 120, 150, 180], [0.13, 0.13, 0.106, 0.106])
    gone = (0.013 + 0.012 * sm(0.12, 0.09, far) * sm(1.5, 1.53, a[:, 1])) * sm(1.475, 1.505, a[:, 1]) * sm(0, -0.02, far - reach)
    colour = a[np.argmin(np.linalg.norm(a[:, :3] - [0.06, 1.40, 0.12], axis=1)), 6:8]
    surface = a[0, 8:12]
    a, f = clip(a, f, dist - gone)
    wp, wf, _ = welded(a[:, :3], f)
    k, lab = bodies(wf, len(wp))
    size = np.bincount(lab[wf[:, 0]], mesh(wp, wf).area_faces, minlength=k)
    a, f = compact(a, f[size[lab[wf[:, 0]]] > 0.02])  # scraps
    # the new one
    w = np.zeros((len(SP), a.shape[1] - 12))
    np.add.at(w, (np.repeat(np.arange(len(SP)), SJ.shape[1]), SJ.ravel()), SW.ravel())
    w /= w.sum(1, keepdims=True)
    wp, wf, inv = welded(SP, SF)
    first = np.unique(inv, return_index=True)[1]
    n = unit(diffuse(wp, wf, normals(wp, wf), 0.01))
    q = np.c_[wp, n, np.tile(colour, (len(wp), 1)), np.tile(surface, (len(wp), 1)), w[first]]
    q, g = compact(q, wf[(wp[wf][:, :, 1] > 1.40).all(1) & (np.hypot(wp[wf][:, :, 0], wp[wf][:, :, 2] + 0.055) < 0.2).all(1)])
    q, g, _ = split(q, g, lambda m, l: (l > 0.014) & (np.abs(m[:, 1] - top(m)) < 0.016), curved='columns', rounds=3)
    q, g = clip(q, g, top(q) - q[:, 1])
    q, g = clip(q, g, q[:, 1] - np.maximum(top(q) - 0.13, 1.43))
    q[:, 3:6] = unit(q[:, 3:6])
    e = loops(g)[0]
    e = e[(np.abs(q[e, 1] - top(q[e].reshape(-1, q.shape[1])).reshape(-1, 2)) < 1e-3).all(1)]
    rim = np.unique(e)
    to = np.arange(len(q))
    for i in rim:  # the cut left points close to each other
        if to[i] == i:
            c = rim[np.linalg.norm(q[rim, :3] - q[i, :3], axis=1) < 0.0045]
            to[c[to[c] == c]] = i
    g = to[g]
    g = g[(g[:, 0] != g[:, 1]) & (g[:, 1] != g[:, 2]) & (g[:, 2] != g[:, 0])]
    _, first = np.unique(np.sort(g, axis=1), axis=0, return_index=True)
    g = g[first]
    for _ in range(4):  # teeth: a triangle that hangs on the edge by one side
        e = loops(g)[0]
        n_open = np.bincount(e.ravel(), minlength=len(q))
        own = {tuple(sorted(x)) for x in e.tolist()}
        sides = np.array([sum(tuple(sorted((t[i], t[(i + 1) % 3]))) in own for i in range(3)) for t in g.tolist()])
        near_top = (np.abs(q[g, 1] - top(q[g].reshape(-1, q.shape[1])).reshape(-1, 3)) < 0.03).all(1)
        off = near_top & ((sides >= 2) | (n_open[g] > 2).any(1) & (sides >= 1))
        if not off.any():
            break
        g = g[~off]
    e = loops(g)[0]
    e = e[(np.abs(q[e, 1] - top(q[e].reshape(-1, q.shape[1])).reshape(-1, 2)) < 0.03).all(1)]
    for _ in range(100):  # an even line, kept on the skin
        total, count = np.zeros((len(q), 3)), np.zeros(len(q))
        for i, j in (e.T, e.T[::-1]):
            np.add.at(total, i, q[j, :3])
            np.add.at(count, i, 1)
        two = count == 2
        q[two, :3] += 0.5 * (total[two] / 2 - q[two, :3])
    rim = np.unique(e)
    near, dist, tri = trimesh.proximity.closest_point(T, q[rim, :3])  # it may bridge the hollow over the collarbone, but not go into the skin
    q[rim, :3] += T.face_normals[tri] * np.maximum(-((q[rim, :3] - near) * T.face_normals[tri]).sum(1), 0)[:, None]
    q[:, :3] = even(q[:, :3], g, 6, np.isin(np.arange(len(q)), np.unique(loops(g)[0])))
    q[:, :3] += q[:, 3:6] * 0.005
    inner = q[rim].copy()
    under = np.zeros((len(q), 3))
    for i in range(3):
        np.add.at(under, g[:, i], q[g].mean(1)[:, :3] - q[g[:, i], :3])
    inner[:, :3] += unit(under[rim]) * 0.0015 - inner[:, 3:6] * 0.0042  # folded back under the cloth, clear of the skin
    m = len(q) + np.searchsorted(rim, e)
    q = np.r_[q, inner]
    way = {tuple(x) for x in np.r_[g[:, :2], g[:, 1:], g[:, [2, 0]]]}
    back = np.array([tuple(x) in way for x in e])  # the turned-in edge faces the way the cloth does
    e[back], m[back] = e[back][:, ::-1], m[back][:, ::-1]
    turn = np.r_[np.c_[e[:, 0], e[:, 1], m[:, 1]], np.c_[e[:, 0], m[:, 1], m[:, 0]]]
    return compact(np.r_[a, q], np.r_[f, g + len(a), turn + len(a)])


def clip(a, f, h):
    """Keeps what has h >= 0, cut exactly along h = 0."""
    b, g = below_cut(np.c_[a, h][:, np.r_[0, a.shape[1], 2:a.shape[1], 1]], f, np.ones(len(f), bool), 0.0)
    return compact(b[:, np.r_[0, a.shape[1], 2:a.shape[1]]], g)


def lid(a, f):
    """Closes the shafts of boots a little under their rim: the leg is not drawn under a long skirt, and an empty boot showed when the hem flew up.
    The lining of the shaft stays 2 mm inside the leather (it came through in one place)."""
    a = a.copy()
    out, g = [a], [f]
    n = len(a)
    for side in (-1, 1):
        on = f[(a[f, 0].mean(1) * side) > 0]
        v = np.unique(on)
        y = a[v, 1].max() - 0.07
        ring = a[v][np.abs(a[v, 1] - y) < 0.016]
        c = (ring[:, [0, 2]].min(0) + ring[:, [0, 2]].max(0)) / 2

        def reach(d, h, leather):
            """How far from the middle the leather (its outer side), or the innermost layer, is in the directions d at the heights h."""
            T = trimesh.Trimesh(a[:, :3], on, process=False)
            r = np.full(len(d), np.nan)
            ti, ri, loc = T.ray.intersects_id(np.c_[np.full(len(d), c[0]), h, np.full(len(d), c[1])], np.c_[d[:, 0], np.zeros(len(d)), d[:, 1]], multiple_hits=True, return_locations=True)
            far = np.hypot(loc[:, 0] - c[0], loc[:, 2] - c[1])
            if leather:
                keep = (T.face_normals[ti][:, [0, 2]] * d[ri]).sum(1) > 0.3
                ri, far = ri[keep], far[keep]
            (np.fmax if leather else np.fmin).at(r, ri, far)
            return r
        d = a[v][:, [0, 2]] - c
        r = np.linalg.norm(d, axis=1)
        d = d / np.maximum(r, 1e-6)[:, None]
        inside = ((a[v][:, [3, 5]] * d).sum(1) < -0.3) & (a[v, 1] > y - 0.03)
        R = reach(d, a[v, 1], True)
        pull = inside & (r > R - 0.002) & (r < R + 0.012)
        a[v[pull], 0], a[v[pull], 2] = (c + d[pull] * (R[pull] - 0.002)[:, None]).T
        t = np.arange(16) / 16 * 2 * np.pi
        e = np.c_[np.sin(t), np.cos(t)]
        r = reach(e, np.full(16, y), False)
        r = np.where(np.isfinite(r), r, np.nanmin(r))
        new = np.tile(ring.mean(0), (17, 1))
        new[:, 12:] /= new[:, 12:].sum(1, keepdims=True)
        new[:16, [0, 2]], new[:, 1] = c + e * (np.minimum(r, np.minimum(np.roll(r, 1), np.roll(r, -1)) + 0.004) - 0.002)[:, None], y
        new[16, [0, 2]] = c
        new[:, 3:6] = 0, 1, 0
        new[:, 6:8] = a[v[np.argmin(a[v, 1])], 6:8]  # the colour of the sole
        out.append(new)
        g.append(np.array([[n + i, n + (i + 1) % 16, n + 16] for i in range(16)]))
        n += 17
    return np.concatenate(out), np.concatenate(g)


def below_cut(a, f, on, y):
    """Cuts the triangles `on` at the height `y`: what lies under it goes."""
    out, new, made = [], [], {}

    def cut(i, j):
        k = (min(i, j), max(i, j))
        if k not in made:
            t = (y - a[k[0], 1]) / (a[k[1], 1] - a[k[0], 1])
            made[k] = len(a) + len(new)
            new.append(a[k[0]] * (1 - t) + a[k[1]] * t)
        return made[k]
    for tri, yes in zip(f, on):
        up = a[tri, 1] >= y
        if not yes or up.all():
            out.append(tri)
        elif up.any():
            i = int(np.argmax(up)) if up.sum() == 1 else int(np.argmin(up))
            p, q, r = tri[i], tri[(i + 1) % 3], tri[(i + 2) % 3]
            if up.sum() == 1:
                out.append([p, cut(p, q), cut(p, r)])
            else:
                out += [[cut(p, q), q, r], [cut(p, q), r, cut(p, r)]]
    return np.r_[a, np.array(new)] if new else a, np.array(out)


def robe_picture(name, folder, to):
    """Paints the new skirt (half of it, 0.75 m round and 1.09 m down) over the old one: the colour and the weave of the robe, stars, a woven hem.
    Returns its place in the picture."""
    from PIL import Image, ImageDraw
    from scipy.ndimage import gaussian_filter as blur
    im = np.asarray(Image.open(folder / f'{name}_base.jpg').convert('RGB')).astype(float).copy()
    size = im.shape[0]
    wide = 0.5 if name.endswith('king') else 1  # the king's cape has the other half of his picture
    place = 0.012 * wide, 0.475, 0.504 * wide, 0.99
    x0, y0, x1, y1 = [round(v * size) for v in place]
    w, h = x1 - x0, y1 - y0
    old = im[y0:y0 + round(0.35 * size), x0:x1]
    colour = np.median(old.reshape(-1, 3), 0)
    wool = np.asarray(Image.open(folder / 'male_top_monk_base.jpg').convert('L')).astype(float)[486:830, 60:440]
    wool /= blur(wool, 9)
    wool = np.clip(wool / np.median(wool, 1, keepdims=True), 0.86, 1.14)  # without the lines of the old seams
    wool = np.r_[wool, wool[::-1]][:h][:, np.r_[np.arange(380), np.arange(380)[::-1]][:w]]
    soft = blur(np.random.default_rng(7).normal(size=(h, w)), (70, 16))
    down = np.linspace(0, 1, h)[:, None]
    new = colour * (wool * (1 + 0.05 * soft / soft.std()) * (1.04 - 0.12 * down))[..., None]
    if name.endswith('wizard'):
        rng = np.random.default_rng(4)
        sky = Image.new('L', (w * 4, h * 4))
        put = []
        for _ in range(4000):
            x, y = rng.uniform(0.05, 0.70), rng.uniform(0.06, 1.0)
            if all(np.hypot(x - p, y - q) > 0.135 for p, q in put):
                put.append((x, y))
                r, t = rng.uniform(0.015, 0.023), rng.uniform(0, 1.2)
                star = [((x + r * (1 if i % 2 else 0.45) * np.sin(t + i * np.pi / 5)) / 0.75 * w * 4, (y + r * (1 if i % 2 else 0.45) * np.cos(t + i * np.pi / 5)) / 1.09 * h * 4) for i in range(10)]
                ImageDraw.Draw(sky).polygon(star, fill=255)
        m = np.asarray(sky.resize((w, h), Image.LANCZOS))[..., None] / 255
        new = new * (1 - m) + np.array([234, 215, 149]) * m
    if not name.endswith('monk'):
        band = max(round(0.024 / 1.09 * h), 6)
        yy, xx = np.mgrid[:band, :w]
        gold = np.array([206, 156, 62]) * (1 + 0.14 * np.sin(xx * np.pi / 3 + (yy // 3 % 2) * np.pi))[..., None]
        gold[[0, -1]] *= 0.7
        new[-band:] = gold
    edge = 6  # the colours run on round the panel, for the small copies of the picture
    ya, yb, xa, xb = max(y0 - edge, 0), min(y1 + edge, size), max(x0 - edge, 0), min(x1 + edge, size)
    dy, dx = np.gradient(wool)
    flat = np.stack([-dx * 1.2, dy * 1.2, np.ones_like(dx)], -1)  # the relief: the weave alone, without the seams and pleats that were there
    flat = 127.5 + 127.5 * unit(flat.reshape(-1, 3)).reshape(flat.shape)
    relief = np.asarray(Image.open(folder / f'{name}_normal.jpg').convert('RGB')).astype(float).copy()
    if relief.shape[0] != size:
        relief = np.asarray(Image.fromarray(relief.astype(np.uint8)).resize((size, size), Image.LANCZOS)).astype(float)
    pick = np.ix_(np.clip(np.arange(ya, yb) - y0, 0, h - 1), np.clip(np.arange(xa, xb) - x0, 0, w - 1))
    relief[ya:yb, xa:xb] = flat[pick]
    Image.fromarray(relief.clip(0, 255).round().astype(np.uint8)).save(to / f'{name}_normal.jpg', 'JPEG', quality=88, optimize=True)
    im[ya:yb, xa:xb] = new[pick]
    Image.fromarray(im.clip(0, 255).round().astype(np.uint8)).save(to / f'{name}_base.jpg', 'JPEG', quality=90, optimize=True)
    return (x0 + 1) / size, (y0 + 1) / size, (x1 - 1) / size, (y1 - 1) / size


def skirt(a, f, panel, belt=1.181, hem=0.088, cols=60, rows=36):
    """The skirt of a robe was made of pleats folded over each other, which came through each other in a stride. It becomes one sheet from the belt
    to the hem: the outline of the old one, evened out, with soft waves. Its picture is the `panel` that `robe_picture` paints where the old skirt lay in the picture."""
    from scipy.ndimage import gaussian_filter as blur, maximum_filter
    wp, wf, _ = welded(a[:, :3], f)
    _, lab = bodies(wf, len(wp))
    long = [c for c in np.unique(lab) if wp[lab == c, 1].min() < 0.2 and wp[lab == c, 1].max() > 1.5]
    assert len(long) == 1, long
    on = lab[wf[:, 0]] == long[0]
    T = trimesh.Trimesh(a[:, :3], f[on], process=False)
    old = f[on]
    axis = np.array([0.0, -0.02])

    def outside(ang, y):
        d = np.c_[np.sin(ang), np.zeros(len(ang)), np.cos(ang)]
        o = np.c_[axis[0] + d[:, 0] * 0.6, y, axis[1] + d[:, 2] * 0.6]
        ti, ri, loc = T.ray.intersects_id(o, -d, multiple_hits=False, return_locations=True)
        tri, at = np.full(len(ang), -1), np.zeros((len(ang), 3))
        tri[ri], at[ri] = ti, loc
        return tri, at
    Y = np.linspace(belt, hem, rows + 1)
    ang = np.arange(cols) / cols * 2 * np.pi
    gy, ga = np.meshgrid(Y, ang, indexing='ij')
    tri, at = outside(ga.ravel(), np.maximum(gy.ravel(), hem + 0.012))
    r = np.where(tri >= 0, np.hypot(at[:, 0] - axis[0], at[:, 2] - axis[1]), np.nan).reshape(gy.shape)
    for i in range(rows + 1):  # a ray that met no cloth takes its neighbours' reach
        ok = np.isfinite(r[i])
        r[i] = np.interp(np.arange(cols), np.where(ok)[0], r[i][ok], period=cols)
    first = r[0].copy()
    wide = blur(maximum_filter(r, (3, 5), mode=('nearest', 'wrap')), (2.0, 2.2), mode=('nearest', 'wrap'))
    down = np.linspace(0, 1, rows + 1)[:, None]
    wide += 0.007 * down * np.sin(ga * 11 + 0.8 * np.sin(ga * 3))
    wide += sm(0.45, 0.15, gy) * (0.02 + 0.04 * sm(0.0, 0.8, -np.cos(ga)))  # room for the boots, most behind the heels
    t = sm(0, 0.12, down)
    r = first * (1 - t) + wide * t
    X = np.stack([axis[0] + np.sin(ga) * r, gy, axis[1] + np.cos(ga) * r], -1)

    def near(tri_i, q):
        """All columns of the old cloth at points of (or beside) one of its triangles."""
        v = a[old[tri_i]]
        e1, e2, w = v[1, :3] - v[0, :3], v[2, :3] - v[0, :3], q - v[0, :3]
        g = np.array([[e1 @ e1, e1 @ e2], [e1 @ e2, e2 @ e2]])
        s = np.linalg.solve(g + np.eye(2) * 1e-12, np.stack([w @ e1, w @ e2]))
        return v[0] + s[0][:, None] * (v[1] - v[0]) + s[1][:, None] * (v[2] - v[0])
    corner = np.zeros((*gy.shape, a.shape[1]))
    tri = tri.reshape(gy.shape)
    at = at.reshape(*gy.shape, 3)
    for i in range(rows + 1):
        for j in range(cols):
            k = tri[i, j]
            if k < 0:
                k = T.nearest.on_surface(X[i, j][None])[2][0]
                at[i, j] = T.nearest.on_surface(X[i, j][None])[0][0]
                tri[i, j] = k
            corner[i, j] = near(k, at[i, j][None])[0]
    corner[..., :3], corner[..., 3:6] = X, 0  # without the shading of the old pleats
    u0, v0, u1, v1 = panel
    corner[..., 6] = u0 + (u1 - u0) * np.abs((ga / np.pi) % 2 - 1)  # the right half of the skirt is the mirror of the left one
    corner[..., 7] = v0 + (v1 - v0) * (belt - gy) / (belt - hem)
    k = len(a) + np.arange((rows + 1) * cols).reshape(rows + 1, cols)
    c = [k[:-1], k[1:], np.roll(k, -1, 1)[1:], np.roll(k, -1, 1)[:-1]]
    G = np.concatenate([np.stack([c[0], c[1], c[2]], -1).reshape(-1, 3), np.stack([c[0], c[2], c[3]], -1).reshape(-1, 3)])
    b, g = below_cut(np.r_[a, corner.reshape(-1, a.shape[1])], f, on, belt)
    g = np.r_[g, G]
    b[:, 12:] = np.maximum(b[:, 12:], 0)
    b[:, 12:] /= b[:, 12:].sum(1, keepdims=True)
    return compact(b, g)


def hidden(B, ex, P, F, long, robe=False):
    """Skin that lies wholly under the cloth, or would come out through it by a few millimetres, is not drawn."""
    import base64
    h = ex.get('hidesBodyTriangles')
    if not h or h['count'] != len(B[1]):
        return ex
    bits = np.unpackbits(np.frombuffer(base64.b64decode(h['mask']), np.uint8), bitorder='little').astype(bool)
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
        shin = (legs | robe) & (y < 0.9) & (y > np.quantile(low, 0.02) + (0.07 if robe else 0.12)) & (abs(B[0][:, 0]) < 0.35)
        under |= shin
    more = under[B[1]].all(1)
    if robe:  # worn over closed boots (`lid`): no scrap of the shin beside them
        more |= shin[B[1]].any(1)
    bits[:len(more)] |= more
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
