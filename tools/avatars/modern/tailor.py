"""A t-shirt cut for our own bodies and hung on them by a cloth simulation: nobody else's sleeve has to be bent to our arm.

The pattern is laid out round the body with the arms held away (a straight trunk that falls from chest and shoulder blades, two straight sleeves), hem, cuffs
and neck are cut with clean edges, and Blender's cloth solver lets it fall while the arms go down to where the avatars carry them. The folds are the solver's.
"""
import numpy as np
import trimesh
import scipy.sparse as sp
from scipy import ndimage
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import ConvexHull, cKDTree
from skimage.measure import marching_cubes

from common import vnormals
from fit import S, unit
from shell import along, compact, smooth

ANGLES = np.linspace(-np.pi, np.pi, 181)[:-1]


def ring(q, ease):
    """How far a tape laid round the points lies from the middle, in every direction."""
    h = ConvexHull(q)
    n, c = h.equations[:, :2], -h.equations[:, 2] + ease
    d = np.c_[np.cos(ANGLES), np.sin(ANGLES)] @ n.T
    with np.errstate(divide='ignore', invalid='ignore'):
        r = np.where(d > 1e-6, c / d, np.inf)
    return r.min(1)


def polar(R, k, a):
    """R[k, angle] at the (fractional) row k and the angle a."""
    j = (a + np.pi) / (2 * np.pi) * len(ANGLES)
    return ndimage.map_coordinates(np.c_[R, R[:, :2]], [np.clip(k, 0, len(R) - 1), j % len(ANGLES)], order=1, mode='nearest')


def clip(P, F, s, *more):
    """Cuts the mesh along s = 0 and keeps s > 0; the edge is exact."""
    s = np.where(np.abs(s) < 1e-9, 1e-9, s)
    k = s[F] > 0
    n = k.sum(1)
    out, new, made = [F[n == 3]], [], {}

    def cut(a, b):
        key = (min(a, b), max(a, b))
        if key not in made:
            t = s[a] / (s[a] - s[b])
            made[key] = len(P) + len(new)
            new.append((a, b, t))
        return made[key]
    extra = []
    for f, q in zip(F[(n == 1) | (n == 2)], k[(n == 1) | (n == 2)]):
        lone = q.sum() == 1
        i = int(np.argmax(q)) if lone else int(np.argmin(q))
        a, b, c = f[i], f[(i + 1) % 3], f[(i + 2) % 3]
        ab, ac = cut(a, b), cut(a, c)
        extra += [(a, ab, ac)] if lone else [(ab, b, c), (ab, c, ac)]
    if new:
        a, b, t = np.array([x[0] for x in new]), np.array([x[1] for x in new]), np.array([x[2] for x in new])
        mix = lambda v: np.r_[v, v[a] + (v[b] - v[a]) * (t[:, None] if v.ndim > 1 else t)]
        P, more = mix(P), [mix(m) for m in more]
        out.append(np.array(extra))
    return compact(P, np.concatenate(out), *more)


def edges(G):
    """The open edges, as they run round the cloth."""
    e = np.r_[G[:, [0, 1]], G[:, [1, 2]], G[:, [2, 0]]]
    _, at, n = np.unique(np.sort(e, 1), axis=0, return_index=True, return_counts=True)
    return e[at[n == 1]]


def held(o):
    """The way the (left) arm is held while the pattern is laid out."""
    return unit(np.array(o.get('arms', (.52, -.854, 0)), float))


def pattern(fig, o):
    """The cloth before it falls. Gives points, triangles, a yes for sleeves, and for every point its way to the neck, the cuffs and the hem."""
    d = held(o)
    fig.stand(d)
    s, arm, h = fig.s, fig.sarm, o.get('grid', .010)
    head = fig.sw[:, [fig.J('Head'), fig.J('Neck')]].sum(1)
    trunk = s[(arm < .30) & (head < .25)]
    zc = np.median(trunk[(trunk[:, 1] > o['hem']) & (trunk[:, 1] < 1.35)][:, 2])
    ys = np.arange(o['hem'] - .06, 1.72, h)
    R = np.zeros((len(ys), len(ANGLES)))
    for i, y in enumerate(ys):
        q = trunk[np.abs(trunk[:, 1] - y) < .012][:, [0, 2]] - [0, zc]
        R[i] = ring(np.r_[q, q * [-1, 1]], o['ease']) if len(q) > 20 else 0
    for i in range(len(ys) - 2, -1, -1):  # cloth falls from what stands out; it only slowly comes in again
        R[i] = np.maximum(R[i], R[i + 1] - o['slope'] * h)
    R = ndimage.gaussian_filter(R, (3, 3), mode=('nearest', 'wrap'))
    lo, hi = np.array([-.52, ys[0], zc - .30]), np.array([.52, ys[-1], zc + .30])
    X = np.stack(np.meshgrid(*[np.arange(a, b, h) for a, b in zip(lo, hi)], indexing='ij'), -1)
    p = X.reshape(-1, 3)
    rho, a = np.hypot(p[:, 0], p[:, 2] - zc), np.arctan2(p[:, 2] - zc, p[:, 0])
    f = (rho - polar(R, (p[:, 1] - ys[0]) / h, a)) * .95
    tube = []
    for side, sg in (('Left', 1), ('Right', -1)):
        a0 = (fig.M[fig.J(side + 'Arm')] @ np.r_[fig.B.jp[side + 'Arm'], 1])[:3]
        ax = d * [sg, 1, 1]
        e1 = unit(np.array([0, 1, 0]) - ax * ax[1])
        e2 = np.cross(ax, e1)
        long = np.linalg.norm(fig.B.jp['LeftHand'] - fig.B.jp['LeftArm'])
        cuff = o['cuff'] * long
        q = s[(arm > .55) & (s[:, 0] * sg > 0)] - a0
        t, u = q @ ax, np.c_[q @ e1, q @ e2]
        ts = np.arange(-.03, cuff + .05, h)
        T = np.zeros((len(ts), len(ANGLES)))
        for i, x in enumerate(ts):
            m = np.abs(t - np.clip(x, .055, None)) < .012
            T[i] = ring(u[m], .008 + (o['loose'] - .008) * S(.0, cuff, x))
        T = ndimage.gaussian_filter(T, (6, 5), mode=('nearest', 'wrap'))
        q = p - a0
        t, v1, v2 = q @ ax, q @ e1, q @ e2
        g = np.hypot(v1, v2) - polar(T, (t - ts[0]) / h, np.arctan2(v2, v1))
        g = np.maximum(g, -(t - ts[0]))
        tube.append((a0, ax, cuff, e1, e2, T, ts[0]))
        k = .035
        w = np.clip(.5 + .5 * (f - g) / k, 0, 1)
        f = f * (1 - w) + g * w - k * w * (1 - w)
    # over the shoulders the cloth lies on the skin
    near = (np.abs(f) < .05) & (p[:, 1] > 1.30)
    g = np.full(len(p), .05)
    dist = cKDTree(s).query(p[near], distance_upper_bound=.05)[0]
    g[near] = np.where(np.isfinite(dist), np.clip(fig.gap(p[near])[0], -.05, .05), .05) - .007
    k = .02
    w = np.clip(.5 + .5 * (f - g) / k, 0, 1)
    f = f * (1 - w) + g * w - k * w * (1 - w)
    P, G, _, _ = marching_cubes(np.pad(f.reshape(X.shape[:3]), 1, constant_values=.05).astype(np.float32), 0, spacing=(h,) * 3)
    P = P + lo - h
    if np.einsum('ij,ij->', np.cross(P[G[:, 1]] - P[G[:, 0]], P[G[:, 2]] - P[G[:, 0]]), P[G].mean(1) - P.mean(0)) < 0:
        G = G[:, ::-1]
    P = smooth(P, G, 10)
    # ---- the scissors
    P, G = clip(P, G, P[:, 1] - (o['hem'] + o.get('tail', 0) * -(P[:, 2] - zc)))
    trunk_ = lambda P: np.hypot(P[:, 0], P[:, 2] - zc) - polar(R, (P[:, 1] - ys[0]) / h, np.arctan2(P[:, 2] - zc, P[:, 0]))
    for a0, ax, cuff, *_ in tube:
        off = trunk_(P)
        P, G = clip(P, G, np.where((P[:, 0] * ax[0] > 0) & (off > .012), cuff - (P - a0) @ ax, 1))
    n0 = fig.B.jp['Neck']
    a, front, back = o['neck']
    z = P[:, 2] - (n0[2] + (front - back) / 2)
    line = n0[1] - np.interp(P[:, 2] - n0[2], [-back, front], o['low'])  # the collar lies lower in front than at the back
    P, G = clip(P, G, np.maximum((np.hypot(P[:, 0] / a, z / ((front + back) / 2)) - 1) * .1, line - P[:, 1]))
    e = np.r_[G[:, :2], G[:, 1:]]
    _, part = connected_components(coo_matrix((np.ones(len(e)), e.T), shape=(len(P),) * 2), directed=False)
    P, G = compact(P, G[part[G[:, 0]] == np.bincount(part).argmax()])
    lab, off = np.zeros(len(P), bool), trunk_(P)
    for a0, ax, _, e1, e2, T, t0 in tube:  # a point belongs to what it lies on: the sleeve or the trunk
        t, v1, v2 = ((P - a0) @ x for x in (ax, e1, e2))
        lab |= (t > o.get('drop', .02)) & (P[:, 0] * ax[0] > 0) & (np.hypot(v1, v2) - polar(T, (t - t0) / h, np.arctan2(v2, v1)) < off)
    hold = np.ones(len(P))
    hold[np.unique(edges(G))] = 0
    P = smooth(P, G, 25, .5, -.5, hold)  # even triangles, the same shape
    b = np.unique(edges(G))
    kind = np.where(P[b, 1] < o['hem'] + .1, 2, np.where(np.abs(P[b, 0]) > a + .06, 1, 0))
    ways = np.stack([along(P, G, b[kind == i]) for i in range(3)], 1)
    return P, G, lab, ways


def fall(fig, P, G, o):
    """The cloth solver: the arms go down, the cloth hangs."""
    import bpy
    down = held(o)
    fig.stand('idle')
    end, F = fig.mesh.vertices.copy(), fig.mesh.faces.copy()
    a = (fig.M[fig.J('LeftArm')] @ np.r_[fig.B.jp['LeftArm'], 1])[:3]
    b = (fig.M[fig.J('LeftForeArm')] @ np.r_[fig.B.jp['LeftForeArm'], 1])[:3]
    goal = unit(b - a)
    keys = []
    for t in np.linspace(0, 1, 7):
        fig.stand(unit(down * (1 - t) + goal * t))
        w = S(.5, 1, t)
        keys.append(fig.mesh.vertices * (1 - w) + end * w)
    fig.stand('idle')
    # only the part of the body the cloth can touch
    out = fig.W[:, [fig.J(x) for x in ('Head', 'LeftHand', 'RightHand', 'LeftForeArm', 'RightForeArm')]].sum(1)[fig.B.idx].min(1) > .6
    keep = (end[F][:, :, 1] > o['hem'] - .12).all(1) & ~out
    ix, F = np.unique(F[keep], return_inverse=True)
    F, keys = F.reshape(-1, 3), [k[ix] for k in keys]
    for c in (bpy.data.objects, bpy.data.meshes):
        for x in list(c):
            c.remove(x)
    sc = bpy.context.scene
    sc.gravity = (0, -9.81, 0)
    sc.render.fps = 25
    sc.frame_start, sc.frame_end = 1, 400

    def add(name, V, F):
        me = bpy.data.meshes.new(name)
        me.from_pydata(V.tolist(), [], F.tolist())
        me.update()
        ob = bpy.data.objects.new(name, me)
        sc.collection.objects.link(ob)
        return ob
    body = add('body', keys[0], F)
    body.shape_key_add(name='k0')
    first, step = 12, 14
    for i, v in enumerate(keys[1:], 1):
        k = body.shape_key_add(name=f'k{i}')
        k.data.foreach_set('co', v.astype(np.float32).ravel())
        for at, val in ((first + (i - 1) * step, 0), (first + i * step, 1), (first + (i + 1) * step, 0 if i < len(keys) - 1 else 1)):
            k.value = val
            k.keyframe_insert('value', frame=at)
    try:  # straight on from key to key
        for fc in body.data.shape_keys.animation_data.action.layers[0].strips[0].channelbags[0].fcurves:
            for q in fc.keyframe_points:
                q.interpolation = 'LINEAR'
    except Exception:
        pass
    m = body.modifiers.new('c', 'COLLISION')
    body.collision.thickness_outer = .003
    body.collision.thickness_inner = .02
    body.collision.cloth_friction = o.get('rub', .6)
    body.collision.damping = .3
    ob = add('cloth', P, G)
    mod = ob.modifiers.new('cloth', 'CLOTH')
    q, c = mod.settings, mod.collision_settings
    q.quality = o.get('quality', 7)
    q.mass = .15 * o.get('heavy', 1)
    q.air_damping = 2
    q.tension_stiffness = 40
    q.compression_stiffness = 20
    q.shear_stiffness = 12
    q.bending_model = 'ANGULAR'
    q.bending_stiffness = o.get('stiff', 15.)
    q.tension_damping = q.compression_damping = q.shear_damping = 8
    q.bending_damping = 1.5
    c.distance_min = .003
    c.collision_quality = 3
    c.use_self_collision = True
    c.self_distance_min = .003
    last = first + (len(keys) - 1) * step + o.get('rest', 60)
    mod.point_cache.frame_start, mod.point_cache.frame_end = 1, last
    dg = bpy.context.evaluated_depsgraph_get()
    import time
    t0 = time.time()
    for f in range(1, last + 1):
        sc.frame_set(f)
        if f % 20 == 0:
            print(f'  cloth {f}/{last}, {len(P)} points, {time.time() - t0:.0f} s', flush=True)
    me = ob.evaluated_get(dg).to_mesh()
    V = np.empty(len(me.vertices) * 3)
    me.vertices.foreach_get('co', V)
    return V.reshape(-1, 3)


def finer(P, G, times=2):
    """Loop's subdivision: the smooth cloth behind the light mesh."""
    m = trimesh.Trimesh(P, G, process=False)
    v, f = trimesh.remesh.subdivide_loop(m.vertices, m.faces, iterations=times)
    return v, f


def detailed(P, G, ways):
    """The cloth the pictures are taken of: fine enough for the band of the collar and the turned hems. Its layout is not a layout but the way to the nearest edge and the way along it."""
    b = edges(G)
    follow = {i: j for i, j in b.tolist()}
    s = np.zeros(len(P))
    left = set(follow)
    while left:
        i = start = left.pop()
        way = 0.
        while True:
            s[i] = way
            j = follow[i]
            way += np.linalg.norm(P[j] - P[i])
            left.discard(j)
            i = j
            if j == start or j not in follow:
                break
    on = np.unique(b)
    to_edge = s[on][cKDTree(P[on]).query(P)[1]]
    v, f = finer(P, G, 3)
    w, _ = finer(ways, G, 3)
    q, _ = finer(np.c_[ways.min(1), to_edge, to_edge * 0], G, 3)
    n = vnormals(v, f)
    band, turned = 1 - S(.0155, .0175, w[:, 0]), 1 - S(.0205, .0225, w[:, 1:].min(1))
    v = v + n * (band * .0014 + turned * .0005 - .0006 * np.exp(-((w[:, 1:].min(1) - .0195) / .0012) ** 2))[:, None]
    return dict(V=v, F=f, UV=q[:, :2], N=vnormals(v, f), M=np.zeros(len(f), int), C=np.zeros(len(f), int), mats=[dict(base=None, normal=None, factor=np.ones(3))])
