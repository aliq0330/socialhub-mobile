"""Fits the hair of the packs to the avatars' heads and writes the garments (README.md in this folder).

    python3 tools/avatars/hair/build.py <folder of extracted hair (*.npz, extract.py)> <folder to write> [regular expression of ids]
"""
import json, re, struct, sys, base64
from pathlib import Path
from concurrent.futures import ProcessPoolExecutor

import numpy as np
import trimesh
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix, csr_matrix, diags
from scipy.sparse.csgraph import connected_components, dijkstra

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path.insert(0, str(ROOT / 'tools' / 'free-clothes'))
from common import body, glb, vnormals  # noqa: E402
from styles import HAIR  # noqa: E402

EYE = {'female': 1.75673, 'male': 1.75383}
CHIN = {'female': 1.642, 'male': 1.642}
# eyes and chin of the heads the packs were made on, metres under the top of the skull; front and back of the skull, half its width
PACK = {'w': dict(eye=.107, chin=.208, back=-.081, front=.093, half=.066), 'm': dict(eye=.100, chin=.200, back=-.080, front=.083, half=.066)}
OURS = {'female': dict(back=-.155, front=.068, half=.086), 'male': dict(back=-.145, front=.076, half=.088)}
TRIS = 9000


def head_of(sex):
    j, a = glb(str(ROOT / 'assets/avatars/heads' / f'{sex}.glb'))
    p = j['meshes'][0]['primitives'][0]
    return a(p['attributes']['POSITION']).astype(float), a(p['indices']).reshape(-1, 3).astype(int)


def weld(v, f, tol=2e-5):
    _, first, inv = np.unique(np.round(v / tol).astype(np.int64), axis=0, return_index=True, return_inverse=True)
    return v[first], inv.ravel()[f], inv.ravel()


def components(n, f):
    _, l = connected_components(coo_matrix((np.ones(len(f) * 2), (np.r_[f[:, 0], f[:, 1]], np.r_[f[:, 1], f[:, 2]])), shape=(n, n)), directed=False)
    return l[f[:, 0]]


def sphere(d, table, k=8):
    """A radius for each direction, read smoothly from (tree of directions, radii)."""
    tree, r = table
    e, i = tree.query(d, k=k)
    w = 1 / (e + .02) ** 2
    return (r[i] * w).sum(1) / w.sum(1)


def radii(p, c, half):
    """The skull round c, without ears and nose, as radius per direction."""
    q = p[(np.abs(p[:, 0]) < half * 1.02)]
    d = q - c
    r = np.linalg.norm(d, axis=1)
    keep = r > .03
    d, r = d[keep] / r[keep, None], r[keep]
    # the outermost skin of each direction
    t = cKDTree(d)
    top = np.array([r[i].max() for i in t.query_ball_point(d, .06)])
    ok = r > top - .012
    return cKDTree(d[ok]), r[ok]


def fit(raw, sex, opt):
    """The hair on our skull: the pack's head laid over ours (eyes on eyes, chin on chin), what is left of the difference taken up along the rays from the middle."""
    v, head = raw['v'].astype(float).copy(), raw['head'].astype(float).copy()
    kind, o = PACK[str(raw['kind'])], OURS[sex]
    top = head[:, 1].max()
    skull = head[head[:, 1] > top - .1]
    zoff = skull[:, 2].min() - kind['back']
    ys = [-1.6, -kind['chin'], -kind['eye'], 0, 1]
    eye, chin = 1.9 - EYE[sex], 1.9 - CHIN[sex]
    low = chin / kind['chin']
    yo = [-chin - (1.6 - kind['chin']) * low, -chin, -eye, 0, low]
    zs, xs = (o['front'] - o['back']) / (kind['front'] - kind['back']), o['half'] / kind['half']

    def lay(p):
        q = np.empty_like(p)
        q[:, 0] = p[:, 0] * xs
        q[:, 1] = 1.9 + np.interp(p[:, 1] - top, ys, yo)
        q[:, 2] = o['back'] + (p[:, 2] - zoff - kind['back']) * zs
        return q
    v, head = lay(v), lay(head)
    ours, _ = OURHEAD[sex]
    c = np.array([0, EYE[sex] + .03, (o['front'] + o['back']) / 2])
    theirs, mine = radii(head[head[:, 1] > EYE[sex] - .1], c, o['half']), radii(ours[ours[:, 1] > EYE[sex] - .1], c, o['half'])
    d = v - c
    r = np.linalg.norm(d, axis=1)
    d /= r[:, None]
    near = np.clip((v[:, 1] - (EYE[sex] - .11)) / .09, 0, 1)
    near = near * near * (3 - 2 * near)
    r += near * (sphere(d, mine) - sphere(d, theirs)) + near * opt.get('puff', .002)
    # nothing of it inside the skull
    least = sphere(d, mine) + .0025
    r = np.where(near > .02, np.maximum(r, least * near + r * (1 - near)), r)
    return c + d * r[:, None], c, mine


def off_body(v, f, sex, opt):
    """Long hair lies on the shoulders and the back, with room for the clothes there."""
    B = BODY[sex]
    mesh = trimesh.Trimesh(B.pos, B.idx, process=False)
    v = v.copy()
    low = np.where(v[:, 1] < EYE[sex] - .13)[0]
    if not len(low):
        return v
    q, g, inv = weld(v, f)
    e = np.r_[g[:, [0, 1]], g[:, [1, 2]], g[:, [2, 0]]]
    A = csr_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(len(q),) * 2)
    A.data[:] = 1
    A = diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A
    lo = np.where(q[:, 1] < EYE[sex] - .13)[0]
    for step in range(6):
        cp, dist, fi = trimesh.proximity.closest_point(mesh, q[lo])
        n = mesh.face_normals[fi]
        s = np.where(((q[lo] - cp) * n).sum(1) < 0, -1, 1) * dist
        room = np.interp(q[lo, 1], [1.45, 1.60, 1.66], [opt.get('back', .030), opt.get('back', .026), .006])
        push = np.zeros_like(q)
        amount = np.maximum(room - s, 0)
        out = np.where(s[:, None] > .002, (q[lo] - cp) / np.maximum(dist, 1e-6)[:, None], n)
        push[lo] = out * amount[:, None]
        if amount.max() < 8e-4:
            break
        smooth = push
        for _ in range(4):
            smooth = np.maximum(A @ np.abs(smooth), 0) * np.sign(A @ smooth)
        push = np.where(np.linalg.norm(smooth, axis=1, keepdims=True) > np.linalg.norm(push, axis=1, keepdims=True), smooth, push)
        q += push
    return q[inv]


def fan(n):
    i = np.arange(n) + .5
    y = 1 - 2 * i / n
    r = np.sqrt(1 - y * y)
    t = i * np.pi * (3 - 5 ** .5)
    return np.c_[np.cos(t) * r, y, np.sin(t) * r]


def openness(points, normals, blockers, rays=64, both=False):
    """How much of the room each point sees (0..1), and whether any ray gets out."""
    D = fan(rays)
    free, total = np.zeros(len(points)), np.zeros(len(points))
    for d in D:
        c = normals @ d
        s = np.where((np.abs(c) if both else c) > .08)[0]
        if not len(s):
            continue
        side = np.sign(c[s])[:, None]
        hit = blockers.ray.intersects_any(points[s] + normals[s] * side * 4e-4, np.repeat(d[None], len(s), 0))
        w = np.abs(c[s]) * (1.25 if d[1] > 0 else 1)
        total[s] += w
        free[s] += w * ~hit
    return free / np.maximum(total, 1e-9)


def thin(v, f, uv, tag, tris):
    """Fewer triangles, cards kept whole (Blender's decimation respects the pictures' seams)."""
    import bpy
    for m in list(bpy.data.meshes):
        bpy.data.meshes.remove(m)
    me = bpy.data.meshes.new('h')
    me.from_pydata(v.tolist(), [], f.tolist())
    l = me.uv_layers.new(name='uv')
    l.data.foreach_set('uv', uv.reshape(-1))
    t = me.attributes.new('tag', 'FLOAT_COLOR', 'POINT')
    t.data.foreach_set('color', tag.astype(np.float32).ravel())
    ob = bpy.data.objects.new('h', me)
    bpy.context.scene.collection.objects.link(ob)
    mod = ob.modifiers.new('d', 'DECIMATE')
    mod.ratio = tris / len(f)
    mod.use_collapse_triangulate = True
    ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    ev.calc_loop_triangles()
    n = len(ev.loop_triangles)
    V = np.empty(len(ev.vertices) * 3); ev.vertices.foreach_get('co', V)
    F = np.empty(n * 3, int); ev.loop_triangles.foreach_get('vertices', F)
    L = np.empty(n * 3, int); ev.loop_triangles.foreach_get('loops', L)
    U = np.empty(len(ev.loops) * 2); ev.uv_layers[0].data.foreach_get('uv', U)
    T = np.empty(len(ev.vertices) * 4); ev.attributes['tag'].data.foreach_get('color', T)
    bpy.data.objects.remove(ob)
    return V.reshape(-1, 3), F.reshape(-1, 3), U.reshape(-1, 2)[L].reshape(-1, 3, 2), T.reshape(-1, 4)


def scalp(sex, cards, c, room):
    """The skin of the head under the hair, laid a hair's breadth over it and painted as hair: no bare skull between two locks."""
    p, f = OURHEAD[sex]
    q, g, _ = weld(p, f)
    n = vnormals(q, g)
    up = q[:, 1] > EYE[sex] - .09
    hit = np.zeros(len(q))
    D = [n]
    for d in fan(40):
        D.append(np.repeat(d[None], len(q), 0))
    tot = np.zeros(len(q))
    for d in D:
        s = np.where(up & ((n * d).sum(1) > .45))[0]
        loc, ray, _ = cards.ray.intersects_location(q[s] + n[s] * 1e-4, d[s], multiple_hits=False)
        far = np.linalg.norm(loc - q[s][ray], axis=1) < .08
        hit[s[ray[far]]] += 1
        tot[s] += 1
    cover = hit / np.maximum(tot, 1)
    e = np.r_[g[:, [0, 1]], g[:, [1, 2]], g[:, [2, 0]]]
    A = csr_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(len(q),) * 2)
    A.data[:] = 1
    A = diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A
    for _ in range(5):
        cover = np.maximum(cover * .5 + .5 * (A @ cover), np.where(cover > .97, 1, 0))
    k = (cover[g] > room).all(1) & up[g].all(1) & (np.abs(q[g][..., 0]).max(1) < OURS[sex]['half'] * 1.04)
    if not k.any():
        return None
    # one piece only: no island behind an ear
    l = components(len(q), g[k])
    big = np.isin(l, np.where(np.bincount(l) > 300)[0])
    g = g[k][big]
    u, i = np.unique(g, return_inverse=True)
    return q[u] + n[u] * .0016, i.reshape(-1, 3), n[u]


def from_shape(v, f, c, mine):
    """Picture places for hair that came without: down a lock by the way along it from its root, across it by the side of its middle line."""
    q, g, _ = weld(v, f, 5e-5)
    n = len(q)
    e = np.r_[g[:, [0, 1]], g[:, [1, 2]], g[:, [2, 0]]]
    w = np.maximum(np.linalg.norm(q[e[:, 0]] - q[e[:, 1]], axis=1), 1e-6)
    G = coo_matrix((w, (e[:, 0], e[:, 1])), shape=(n, n)).tocsr()
    _, lab = connected_components(G, directed=False)
    d = q - c
    r = np.linalg.norm(d, axis=1)
    off = r - sphere(d / r[:, None], mine) + np.maximum(c[1] - .03 - q[:, 1], 0) * 2
    uv = np.zeros((n, 2))
    order = np.argsort(lab, kind='stable')
    cuts = np.flatnonzero(np.diff(lab[order])) + 1
    for ids in np.split(order, cuts):
        if len(ids) < 3:
            continue
        S = G[ids][:, ids]
        a = int(np.argmax(dijkstra(S, False, 0)))
        da = dijkstra(S, False, a)
        b = int(np.argmax(np.where(np.isfinite(da), da, -1)))
        root = a if off[ids[a]] < off[ids[b]] else b
        t = dijkstra(S, False, root)
        L = max(t.max(), 1e-4)
        t = t / L
        k = max(2, min(9, len(ids) // 4 + 1))
        at = np.linspace(0, 1, k)
        W = np.exp(-((t[:, None] - at[None]) / (.7 / k)) ** 2) + 1e-9
        mid = (W.T @ q[ids]) / W.sum(0)[:, None]
        way = np.gradient(mid, axis=0)
        way /= np.linalg.norm(way, axis=1)[:, None] + 1e-9
        M = np.c_[[np.interp(t, at, mid[:, j]) for j in range(3)]].T
        D = np.c_[[np.interp(t, at, way[:, j]) for j in range(3)]].T
        side = np.cross(D, q[ids] - c)
        side /= np.linalg.norm(side, axis=1)[:, None] + 1e-9
        uv[ids] = np.c_[((q[ids] - M) * side).sum(1) / .085, t]
    return q, g, uv[g]


def build(item, src, out):
    name, spec = item
    sex = spec['sex']
    z = np.load(src / f"{spec['src']}.npz")
    raw = dict(v=z['v'], head=z['head'], kind='w' if spec['src'][0] == 'w' else 'm')
    f, uv = z['f'], z['uv'].astype(float)
    area = np.linalg.norm(np.cross(raw['v'][f[:, 1]] - raw['v'][f[:, 0]], raw['v'][f[:, 2]] - raw['v'][f[:, 0]]), axis=1)
    f, uv = f[area > 1e-10], uv[area > 1e-10]
    v, c, mine = fit(raw, sex, spec)
    if 'edit' in spec:
        v = spec['edit'](v, c)
    if 'above' in spec:
        f, uv = (a[v[f][..., 1].mean(1) > spec['above']] for a in (f, uv))
    v = off_body(v, f, sex, spec)

    bare = np.ptp(uv.reshape(-1, 2), axis=0).max() < .01
    if bare:
        v, f, uv = from_shape(v, f, c, mine)

    # ---- the cards: corners that share place and picture place belong together
    corner = np.c_[v[f.ravel()] / 2e-5, uv.reshape(-1, 2) / 3e-4]
    _, first, inv = np.unique(np.round(corner).astype(np.int64), axis=0, return_index=True, return_inverse=True)
    inv = inv.ravel()
    V, F, U = v[f.ravel()][first], inv.reshape(-1, 3), uv.reshape(-1, 2)[first]
    card = components(len(V), F)
    _, card = np.unique(card, return_inverse=True)
    n = card.max() + 1
    vc = np.zeros(len(V), int)
    vc[F.ravel()] = np.repeat(card, 3)
    lo, hi = np.full((n, 2), 1e9), np.full((n, 2), -1e9)
    np.minimum.at(lo, vc, U)
    np.maximum.at(hi, vc, U)
    size = np.maximum(hi - lo, 1e-5)
    t = (U - lo[vc]) / size[vc]
    # strands run along the longer way of a card on the head; some packs lie on their side in the picture
    T3, P3 = t[F], V[F]
    d1, d2 = T3[:, 1] - T3[:, 0], T3[:, 2] - T3[:, 0]
    det = d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]
    good = np.abs(det) > 1e-7
    q1, q2 = P3[:, 1] - P3[:, 0], P3[:, 2] - P3[:, 0]
    k = np.where(good, 1 / np.where(good, det, 1), 0)[:, None]
    pu, pv = (q1 * d2[:, 1:2] - q2 * d1[:, 1:2]) * k, (q2 * d1[:, :1] - q1 * d2[:, :1]) * k
    w3 = np.linalg.norm(np.cross(q1, q2), axis=1) * good
    lu, lv = np.bincount(card, np.linalg.norm(pu, axis=1) * w3, n), np.bincount(card, np.linalg.norm(pv, axis=1) * w3, n)
    side = (lu > lv * 1.15) & (not bare)
    t = np.where(side[vc][:, None], t[:, ::-1], t)
    # which way the hair grows: its root is the end nearer to the skull
    d = V - c
    r = np.linalg.norm(d, axis=1)
    off = r - sphere(d / r[:, None], mine) + np.maximum(EYE[sex] - V[:, 1], 0) * 2
    def end(m):
        w = np.bincount(vc[m], minlength=n)
        return np.bincount(vc[m], off[m], n) / np.maximum(w, 1), w > 0
    a, ha = end(t[:, 1] < .2)
    b, hb = end(t[:, 1] > .8)
    flip = ha & hb & (b < a) & (not bare)
    grow = np.where(flip[vc], 1 - t[:, 1], t[:, 1])
    # some packs bring their own eyebrows
    flo, fhi = np.full((n, 3), 9.), np.full((n, 3), -9.)
    np.minimum.at(flo, vc, V); np.maximum.at(fhi, vc, V)
    brow = (flo[:, 1] > EYE[sex] - .012) & (fhi[:, 1] < EYE[sex] + .055) & (flo[:, 2] > c[2] + .035) & (np.abs((flo + fhi)[:, 0] / 2) < .065)
    # the width of a card in metres decides how many strands lie on it
    e1 = V[F]
    surface = np.bincount(card, np.linalg.norm(np.cross(e1[:, 1] - e1[:, 0], e1[:, 2] - e1[:, 0]), axis=1) / 2, n)
    ys = np.zeros(n); yl = np.full(n, 9.); yh = np.full(n, -9.)
    box_lo, box_hi = np.full((n, 3), 9.), np.full((n, 3), -9.)
    np.minimum.at(box_lo, vc, V); np.maximum.at(box_hi, vc, V)
    length = np.maximum(np.linalg.norm(box_hi - box_lo, axis=1), .01)
    width = np.clip(surface / length, .004, .12)
    rnd = np.random.default_rng(7).random((n, 2))
    P = np.c_[t[:, 0] * (width / .085)[vc] + rnd[vc, 0], grow]
    tag = np.c_[grow, rnd[vc, 1], np.zeros(len(V)), np.ones(len(V))]

    # ---- the side a card shows is the outer one
    def outward(V, F):
        m = V[F].mean(1)
        away = m - c
        low = m[:, 1] < c[1] - .03
        away[low, 1] *= .15
        fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
        return (fn * away).sum(1) < 0
    # a whole card turns, not single triangles of it
    turn = np.bincount(card, np.where(outward(V, F), -1, 1) * np.linalg.norm(np.cross(e1[:, 1] - e1[:, 0], e1[:, 2] - e1[:, 0]), axis=1), n) < 0
    F = np.where(turn[card][:, None], F[:, ::-1], F)

    # ---- what nobody can see is left out
    cards = trimesh.Trimesh(V, F, process=False)
    skull = trimesh.Trimesh(*OURHEAD[sex], process=False)
    all_ = trimesh.util.concatenate([cards, skull])
    fn = cards.face_normals
    seen = openness(V[F].mean(1), fn, all_, 90, both=True) > .012
    vis = np.zeros(len(V), bool)
    vis[F[seen].ravel()] = True
    keep = vis[F].any(1) & ~brow[card]
    before = len(F)
    F = F[keep]
    cap = scalp(sex, trimesh.Trimesh(V, F, process=False), c, spec.get('scalp', .80))
    limit = spec.get('tris', TRIS) - (min(len(cap[1]), 700) if cap else 0)
    if len(F) > limit:
        W, g, _ = weld(V, F, 1e-7)
        u, i = np.unique(F, return_inverse=True)
        V2, F2, U2, T2 = thin(V[u], i.reshape(-1, 3), P[F].reshape(-1, 3, 2), tag[u], limit)
    else:
        u, i = np.unique(F, return_inverse=True)
        V2, F2, U2, T2 = V[u], i.reshape(-1, 3), P[F], tag[u]
    # soft light: the form of the whole head of hair, with the card's own bend on it
    q, g, wi = weld(V2, F2)
    N = vnormals(V2, F2)
    round_ = V2 - np.c_[np.zeros(len(V2)), np.maximum(np.minimum(V2[:, 1], c[1]), 0), np.full(len(V2), c[2])]
    round_ /= np.linalg.norm(round_, axis=1)[:, None]
    N = N * .62 + round_ * .38 * np.where((N * round_).sum(1) < 0, 0, 1)[:, None]
    N /= np.maximum(np.linalg.norm(N, axis=1), 1e-9)[:, None]
    if cap:
        cv, cf, cn = cap
        k = min(1, 700 / len(cf))
        if k < 1:
            cv, cf, _, _ = thin(cv, cf, np.zeros((len(cf), 3, 2)), np.zeros((len(cv), 4)), 700)
            cn = vnormals(cv, cf)
        dv = cv - c
        ang = np.arctan2(dv[:, 0], dv[:, 2] + .06)
        cu = np.c_[ang * 1.1, np.clip(.05 + .3 * (1.9 - cv[:, 1]) / .25, 0, 1)]
        F2 = np.r_[F2, cf + len(V2)]
        U2 = np.r_[U2, cu[cf]]
        V2, N = np.r_[V2, cv], np.r_[N, cn]
        T2 = np.r_[T2, np.c_[np.full(len(cv), .04), np.full(len(cv), .15), np.zeros((len(cv), 2))]]
    # how far down the hair is coloured: long hair by the head of hair as a whole, so that no lock changes colour beside its neighbour
    top, low = V2[:, 1].max(), V2[:, 1].min()
    whole = np.clip((top - V2[:, 1]) / (top - low), 0, 1)
    far = np.clip((EYE[sex] - .12 - low) / .15, 0, 1)
    T2[:, 0] = whole * (.35 + .55 * far) + T2[:, 0] * (.35 - .25 * far)
    # soft shade between the locks
    mesh = trimesh.util.concatenate([trimesh.Trimesh(V2, F2, process=False), skull])
    ao = openness(V2 + N * .0015, N, mesh, 80)
    T2[:, 2] = np.clip(ao * 1.35, 0, 1) ** .8
    down = np.clip((EYE[sex] - .10 - V2[:, 1]) / .45, 0, 1)
    T2[:, 3] = down ** 1.2
    write(out / f'{name}.glb', sex, name, V2, F2, U2, N, T2, spec)
    return f"{name:28s} {before:6d} -> {len(F2):5d}  cap {len(cap[1]) if cap else 0:4d}  y {V2[:,1].min():.2f}  {(out / f'{name}.glb').stat().st_size // 1024} KB"


def write(path, sex, name, V, F, U, N, T, spec):
    B = BODY[sex]
    uv = U.reshape(-1, 2)
    key = np.c_[F.ravel(), np.round(uv * 4e3).astype(int)]
    _, ix, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    inv = inv.ravel()
    o = np.argsort(ix)
    rank = np.empty_like(o)
    rank[o] = np.arange(len(o))
    ix, inv = ix[o], rank[inv]
    src = F.ravel()[ix]
    p, uv, n, t = V[src].astype(np.float32), uv[ix].astype(np.float32), N[src], T[src]
    # stiff to the head down to the chin, then a soft hand-over to the neck and the upper back
    J = B.names.index
    hy, sy = B.jp['Head'][1] - .03, B.jp['Spine2'][1]
    s = np.clip((hy - p[:, 1]) / (hy - sy), 0, 1)
    s = s * s * (3 - 2 * s)
    joints = np.tile(np.array([J('Head'), J('Neck'), J('Spine2'), 0], np.uint8), (len(p), 1))
    w = np.c_[1 - s, s * .35, s * .65, np.zeros(len(p))]
    wq = np.floor(w * 255).astype(int)
    wq[:, 0] += 255 - wq.sum(1)
    raw = (ROOT / f'assets/avatars/{sex}.glb').read_bytes()
    k = struct.unpack('<I', raw[12:16])[0]
    bj = json.loads(raw[20:20 + k])
    _, acc = glb(str(ROOT / f'assets/avatars/{sex}.glb'))
    sk = dict(bj['skins'][0])
    ibm = acc(sk['inverseBindMatrices']).astype(np.float32)
    nb = np.c_[np.clip(np.round(n * 127), -127, 127).astype(np.int8), np.zeros(len(n), np.int8)]
    tb = np.clip(np.round(t * 255), 0, 255).astype(np.uint8)
    idx = inv.astype(np.uint16)
    P = [(p, 5126, 'VEC3', 34962, dict(min=p.min(0).tolist(), max=p.max(0).tolist())), (nb, 5120, 'VEC3', 34962, dict(normalized=True)), (uv, 5126, 'VEC2', 34962, {}),
         (joints, 5121, 'VEC4', 34962, {}), (wq.astype(np.uint8), 5121, 'VEC4', 34962, dict(normalized=True)), (idx, 5123, 'SCALAR', 34963, {}), (ibm, 5126, 'MAT4', None, {}), (tb, 5121, 'VEC4', 34962, dict(normalized=True))]
    b, views, accs = b'', [], []
    for i, (x, ct, ty, target, extra) in enumerate(P):
        b += b'\0' * (-len(b) % 4)
        view = dict(buffer=0, byteOffset=len(b), byteLength=x.nbytes)
        if target:
            view['target'] = target
        if i == 1:
            view['byteStride'] = 4
        views.append(view)
        b += x.tobytes()
        accs.append(dict(bufferView=i, componentType=ct, count=len(x), type=ty, **extra))
    b += b'\0' * (-len(b) % 4)
    sk['inverseBindMatrices'] = 6
    nt = len(B.idx)
    extras = dict(hidesBodyTriangles=dict(count=nt, mask=base64.b64encode(bytes((nt + 7) // 8)).decode()), garmentLook=dict(wrap='repeat', roughness=.5, metalness=0), polished=1, shoulders=1)
    d = dict(asset=dict(version='2.0', generator='tools/avatars/hair'), extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'], scene=0, scenes=bj['scenes'], nodes=bj['nodes'], skins=[sk],
             meshes=[dict(name=name, extras=extras, primitives=[dict(attributes=dict(POSITION=0, NORMAL=1, TEXCOORD_0=2, JOINTS_0=3, WEIGHTS_0=4, _HAIR=7), indices=5, material=0)])],
             materials=[dict(name=name, doubleSided=True, pbrMetallicRoughness=dict(metallicFactor=0, roughnessFactor=.5))], buffers=[dict(byteLength=len(b))], bufferViews=views, accessors=accs)
    j = json.dumps(d, separators=(',', ':')).encode()
    j += b' ' * (-len(j) % 4)
    path.write_bytes(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(b)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(b), b'BIN\0') + b)


BODY = {s: body(s) for s in ('male', 'female')}
OURHEAD = {s: head_of(s) for s in ('male', 'female')}


def job(a):
    import traceback
    try:
        return build(*a)
    except Exception:
        return f'FAIL {a[0][0]} ' + traceback.format_exc()[-500:]


if __name__ == '__main__':
    src, out = Path(sys.argv[1]), Path(sys.argv[2])
    out.mkdir(parents=True, exist_ok=True)
    items = [(k, s) for k, s in HAIR.items() if len(sys.argv) < 4 or re.search(sys.argv[3], k)]
    with ProcessPoolExecutor(4) as pool:
        for line in pool.map(job, [(i, src, out) for i in items]):
            print(line, flush=True)
