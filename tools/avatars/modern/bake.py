"""The light mesh, its picture layout, and the pictures: folds, seams and stitches of the tailor's mesh drawn into a normal map and a soft shade."""
import base64
import json
import struct

from pathlib import Path

import cv2
import numpy as np
import trimesh
from scipy.spatial import cKDTree

from fit import ROOT, unit
from common import glb


def sphere(n):
    i = np.arange(n) + .5
    y = 1 - 2 * i / n
    r = np.sqrt(1 - y * y)
    t = i * np.pi * (3 - 5 ** .5)
    return np.stack([np.cos(t) * r, y, np.sin(t) * r], 1)


def _mesh(V, F, U, tag):
    import bpy
    for m in list(bpy.data.meshes):
        bpy.data.meshes.remove(m)
    me = bpy.data.meshes.new('g')
    me.from_pydata(V.tolist(), [], F.tolist())
    l = me.uv_layers.new(name='uv')
    l.data.foreach_set('uv', U.reshape(-1).astype(np.float32))
    t = me.attributes.new('tag', 'FLOAT_COLOR', 'POINT')
    t.data.foreach_set('color', tag.astype(np.float32).ravel())
    ob = bpy.data.objects.new('g', me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def _read(me):
    me.calc_loop_triangles()
    n = len(me.loop_triangles)
    V = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', V)
    F = np.empty(n * 3, int); me.loop_triangles.foreach_get('vertices', F)
    L = np.empty(n * 3, int); me.loop_triangles.foreach_get('loops', L)
    U = np.empty(len(me.loops) * 2); me.uv_layers[0].data.foreach_get('uv', U)
    T = np.empty(len(me.vertices) * 4); me.attributes['tag'].data.foreach_get('color', T)
    return V.reshape(-1, 3), F.reshape(-1, 3), U.reshape(-1, 2)[L].reshape(-1, 3, 2), T.reshape(-1, 4)


def thin(V, F, U, tag, tris):
    import bpy
    if len(F) <= tris:
        return V, F, U, tag
    ob = _mesh(V, F, U, tag)
    mod = ob.modifiers.new('d', 'DECIMATE')
    mod.ratio = tris / len(F)
    mod.use_collapse_triangulate = True
    ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    r = _read(ev)
    bpy.data.objects.remove(ob)
    return r


def pack(V, F, U, tag, margin=.004):
    """The islands of the used pieces fill one square, all at one scale."""
    import bpy
    ob = _mesh(V, F, U, tag)
    bpy.context.view_layer.objects.active = ob
    for o in bpy.context.scene.objects:
        o.select_set(o == ob)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.average_islands_scale()
    bpy.ops.uv.pack_islands(rotate=True, margin=margin, margin_method='FRACTION', shape_method='CONCAVE')
    bpy.ops.object.mode_set(mode='OBJECT')
    r = _read(ob.data)
    bpy.data.objects.remove(ob)
    return r


def flat(V, F, U):
    """How a piece without a usable picture layout is unrolled."""
    import bpy
    ob = _mesh(V, F, U, np.zeros((len(V), 4)))
    bpy.context.view_layer.objects.active = ob
    for o in bpy.context.scene.objects:
        o.select_set(o == ob)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=.004)
    bpy.ops.object.mode_set(mode='OBJECT')
    r = _read(ob.data)
    bpy.data.objects.remove(ob)
    return r


def charts(P, G, arm, legs=False):
    """The cloth is laid out as a tailor cuts it: front and back of the body, front and back of every sleeve or leg, the inside of a collar for itself."""
    import scipy.sparse as sp
    from scipy.sparse.csgraph import connected_components
    v = P[G]
    cr = np.cross(v[:, 1] - v[:, 0], v[:, 2] - v[:, 0])
    area = np.linalg.norm(cr, axis=1) / 2 + 1e-12
    fn = cr / (2 * area[:, None])
    a = np.r_[G[:, [0, 1]], G[:, [1, 2]], G[:, [2, 0]]]
    e = np.sort(a, 1)
    t = np.tile(np.arange(len(G)), 3)
    o = np.lexsort((e[:, 1], e[:, 0]))
    e, t = e[o], t[o]
    same = (e[1:] == e[:-1]).all(1)
    i, j, le = t[:-1][same], t[1:][same], np.linalg.norm(P[e[1:][same][:, 0]] - P[e[1:][same][:, 1]], axis=1)
    A = sp.csr_matrix((np.r_[le, le], (np.r_[i, j], np.r_[j, i])), shape=(len(G),) * 2)
    n = fn * area[:, None]
    B = A + sp.diags(np.asarray(A.sum(1)).ravel() * .3 + 1e-9)
    B = sp.diags(1 / np.asarray(B.sum(1)).ravel()) @ B
    for _ in range(25):
        n = B @ n
    n = unit(n)
    c = v.mean(1)
    m = trimesh.Trimesh(P, G, process=False)
    _, ray, loc = m.ray.intersects_id(c - fn * 1e-4, -fn, multiple_hits=False, return_locations=True)
    thin_ = np.zeros(len(G), bool)
    thin_[ray] = np.linalg.norm(loc - c[ray], axis=1) < .014
    mid = np.array([0, 0, np.median(c[:, 2])])
    radial = unit((c - mid) * [1, 0, 1])
    inner = thin_ & ((fn * radial).sum(1) < -.15)
    x = inner.astype(float)
    for _ in range(4):
        x = B @ x
    inner = (x > .5) & ((fn * radial).sum(1) < .2)
    part = np.where(arm, np.where(c[:, 0] > 0, 1, 2), 0)
    if legs:
        part = np.where(c[:, 0] > 0, 1, 2)
    lab = part * 4 + (n[:, 2] > 0) + 2 * inner
    while True:
        k = lab[i] == lab[j]
        _, comp = connected_components(sp.coo_matrix((np.ones(k.sum()), (i[k], j[k])), shape=(len(G),) * 2), directed=False)
        size = np.bincount(comp, area)
        small = size < .006 * area.sum()
        if not small.any():
            break
        cut = comp[i] != comp[j]
        I, J, L = np.r_[comp[i[cut]], comp[j[cut]]], np.r_[comp[j[cut]], comp[i[cut]]], np.r_[le[cut], le[cut]]
        X = sp.csr_matrix((L, (I, J)), shape=(len(size),) * 2)
        changed = False
        for q in np.argsort(size)[: max(1, small.sum())]:
            row = X[q]
            if small[q] and row.nnz:
                to = row.indices[np.argmax(row.data)]
                if small[to] and size[to] <= size[q]:
                    continue
                lab[comp == q] = lab[np.argmax(comp == to)]
                changed = True
        if not changed:
            break
    return comp


def unroll(P, G, U, tag, comp, margin):
    """Unwraps the charts and packs them at one scale."""
    import bpy
    ob = _mesh(P, G, U, tag)
    me = ob.data
    e = np.r_[G[:, [0, 1]], G[:, [1, 2]], G[:, [2, 0]]]
    f = np.tile(np.arange(len(G)), 3)
    e = np.sort(e, 1)
    o = np.lexsort((e[:, 1], e[:, 0]))
    e, f = e[o], f[o]
    same = (e[1:] == e[:-1]).all(1)
    cut = same & (comp[f[1:]] != comp[f[:-1]])
    seams = set(map(tuple, e[1:][cut].tolist()))
    for x in me.edges:
        x.use_seam = tuple(sorted(x.vertices)) in seams
    bpy.context.view_layer.objects.active = ob
    for o_ in bpy.context.scene.objects:
        o_.select_set(o_ == ob)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.unwrap(method='ANGLE_BASED', fill_holes=True, margin=.001)
    bpy.ops.uv.select_all(action='SELECT')
    try:
        bpy.ops.uv.minimize_stretch(fill_holes=True, iterations=60)
    except Exception:
        pass
    bpy.ops.uv.average_islands_scale()
    bpy.ops.uv.pack_islands(rotate=True, margin=margin, margin_method='FRACTION', shape_method='CONCAVE')
    bpy.ops.object.mode_set(mode='OBJECT')
    r = _read(me)
    bpy.data.objects.remove(ob)
    return r


def raster(U, size):
    """For every picture point: its triangle and the place in it (a thin rim of neighbours included)."""
    tri = np.full((size, size), -1, int)
    P = U * size - .5
    for t in range(len(P)):
        a = np.floor(P[t].min(0)).astype(int).clip(0, size - 1)
        b = np.ceil(P[t].max(0)).astype(int).clip(0, size - 1)
        X, Y = np.meshgrid(np.arange(a[0], b[0] + 1), np.arange(a[1], b[1] + 1))
        q = P[t]
        det = (q[1, 0] - q[0, 0]) * (q[2, 1] - q[0, 1]) - (q[2, 0] - q[0, 0]) * (q[1, 1] - q[0, 1])
        if abs(det) < 1e-9:
            continue
        w1 = ((X - q[0, 0]) * (q[2, 1] - q[0, 1]) - (q[2, 0] - q[0, 0]) * (Y - q[0, 1])) / det
        w2 = ((q[1, 0] - q[0, 0]) * (Y - q[0, 1]) - (X - q[0, 0]) * (q[1, 1] - q[0, 1])) / det
        r = .02
        ok = (w1 > -r) & (w2 > -r) & (w1 + w2 < 1 + r)
        core = (w1 >= 0) & (w2 >= 0) & (w1 + w2 <= 1)
        s = tri[a[1]:b[1] + 1, a[0]:b[0] + 1]
        s[core | (ok & (s < 0))] = t
    y, x = np.nonzero(tri >= 0)
    t = tri[y, x]
    q = P[t]
    det = (q[:, 1, 0] - q[:, 0, 0]) * (q[:, 2, 1] - q[:, 0, 1]) - (q[:, 2, 0] - q[:, 0, 0]) * (q[:, 1, 1] - q[:, 0, 1])
    w1 = ((x - q[:, 0, 0]) * (q[:, 2, 1] - q[:, 0, 1]) - (q[:, 2, 0] - q[:, 0, 0]) * (y - q[:, 0, 1])) / det
    w2 = ((q[:, 1, 0] - q[:, 0, 0]) * (y - q[:, 0, 1]) - (x - q[:, 0, 0]) * (q[:, 1, 1] - q[:, 0, 1])) / det
    b = np.stack([1 - w1 - w2, w1, w2], 1).clip(0, 1)
    return y, x, t, b / b.sum(1, keepdims=True)


def tangents(V, F, U):
    """Per triangle, as three.js works them out from the screen: not of unit length, one scale for both."""
    e1, e2 = V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]
    d1, d2 = U[:, 1] - U[:, 0], U[:, 2] - U[:, 0]
    det = d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]
    s = np.where(np.abs(det) < 1e-14, 1e-14, det)[:, None]
    T = (e1 * d2[:, 1:] - e2 * d1[:, 1:]) / s
    B = (e2 * d1[:, :1] - e1 * d2[:, :1]) / s
    k = np.maximum(np.linalg.norm(T, axis=1), np.linalg.norm(B, axis=1))[:, None] + 1e-12
    return T / k, B / k


def fetch(im, uv):
    h, w = im.shape[:2]
    x, y = (uv[:, 0] % 1) * w - .5, ((1 - uv[:, 1]) % 1) * h - .5
    x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int)
    fx, fy = (x - x0)[:, None], (y - y0)[:, None]
    g = lambda a, b: im[b % h, a % w].astype(float)
    return (g(x0, y0) * (1 - fx) + g(x0 + 1, y0) * fx) * (1 - fy) + (g(x0, y0 + 1) * (1 - fx) + g(x0 + 1, y0 + 1) * fx) * fy


def shoot(p, n, hv, hf, high, reach):
    """From outside inwards: the outermost layer of the tailor's mesh near the light surface, looking the same way."""
    m = trimesh.Trimesh(hv, hf, process=False)
    hit = np.full(len(p), -1)
    q = p.copy()
    fn = unit(np.cross(hv[hf[:, 1]] - hv[hf[:, 0]], hv[hf[:, 2]] - hv[hf[:, 0]]))
    o = p + n * reach
    left = np.arange(len(p))
    for _ in range(4):
        idx, ray, loc = m.ray.intersects_id(o[left], -n[left], multiple_hits=False, return_locations=True)
        ray = left[ray]
        d = np.einsum('ij,ij->i', loc - p[ray], n[ray])
        good = (np.abs((fn[idx] * n[ray]).sum(1)) > .3) & (d > -reach)
        r = ray[good]
        hit[r], q[r] = idx[good], loc[good]
        again = ~good & (d > -reach)
        left = ray[again]
        o[left] = loc[again] - n[left] * 2e-5
        if not len(left):
            break
    lost = hit < 0
    if lost.any():
        s, _, fi = trimesh.proximity.closest_point(m, p[lost])
        hit[lost], q[lost] = fi, s
    bar = np.nan_to_num(trimesh.triangles.points_to_barycentric(hv[hf[hit]], q), nan=1 / 3).clip(0, 1)
    bar /= bar.sum(1, keepdims=True) + 1e-12
    return hit, q, (high['UV'][hf[hit]] * bar[..., None]).sum(1), unit((high['N'][hf[hit]] * bar[..., None]).sum(1))


def bake(low, high, size=1024, reach=.008, strength=.7, stitches=1.):
    """low: V F U(corners) N(vertices); high: V F UV N M C mats. Gives maps as pictures (bottom row = v 0)."""
    V, F, U, N = low['V'], low['F'], low['U'], low['N']
    y, x, t, b = raster(U, size)
    p = (V[F[t]] * b[..., None]).sum(1)
    n = unit((N[F[t]] * b[..., None]).sum(1))
    hv, hf = high['V'], high['F']
    if low.get('S') is not None:
        # the light mesh still knows its place in the tailor's own layout: his normals and his cloth are read there, no ray can meet a lining
        uv = (low['S'][t] * b[..., None]).sum(1)
        cu = high['UV'][hf].mean(1)
        cp = high['C']
        _, k = cKDTree(cu).query(low['S'].mean(1))
        pc = cp[k]
        vp = np.zeros(len(hv), int)
        vp[hf.ravel()] = np.repeat(cp, 3)
        d, i = cKDTree(np.c_[high['UV'], vp * 9.]).query(np.c_[uv, pc[t] * 9.], k=6)
        w = np.exp(-.5 * (d / np.maximum(d[:, 1:2], 1e-5)) ** 2)
        hn = high['N'][i]
        # both sides of the cloth lie on one place of the layout: all look the way the light mesh looks
        hn = unit((hn * np.where((hn * n[:, None]).sum(2) < 0, -1, 1)[..., None] * w[..., None]).sum(1))
        tri = np.zeros(len(hv), int)
        tri[hf.ravel()] = np.repeat(np.arange(len(hf)), 3)
        hit = tri[i[:, 0]]
        q = p
    else:
        hit, q, uv, hn = shoot(p, n, hv, hf, high, reach)
    col = np.ones((len(p), 3))
    mat = high['M'][hit]
    HT, HB = tangents(hv, hf, high['UV'][hf])
    for i, a in enumerate(high['mats']):
        s = mat == i
        if not s.any():
            continue
        f = np.array(a['factor'])
        col[s] = (fetch(a['base'], uv[s]) / 255 if a['base'] is not None else 1) * f
        if a['normal'] is not None and stitches:
            k = fetch(a['normal'], uv[s]) / 127.5 - 1
            T, B = HT[hit[s]], HB[hit[s]]
            hn[s] = unit(T * k[:, :1] * stitches + B * k[:, 1:2] * stitches + hn[s] * np.maximum(k[:, 2:], .2))
    flip = (hn * n).sum(1) < 0
    hn[flip] *= -1
    # soft shade
    small = np.arange(0, len(p))[(x % 2 == 0) & (y % 2 == 0)]
    ao = np.zeros(len(small))
    wsum = np.zeros(len(small))
    m = trimesh.Trimesh(V, F, process=False)
    o = p[small] + n[small] * 3e-3
    for d in sphere(56):
        c = (hn[small] * d).sum(1)
        on = c > .05
        loc, ray, _ = m.ray.intersects_location(o[on] + d * 3e-3, np.repeat(d[None], on.sum(), 0), multiple_hits=False)
        far = np.full(on.sum(), 1.)
        dd = np.linalg.norm(loc - o[on][ray], axis=1)
        far[ray] = np.clip(dd / .11, 0, 1) ** .7
        ao[on] += far * c[on]
        wsum[on] += c[on]
    A = np.full((size // 2, size // 2), np.nan)
    A[y[small] // 2, x[small] // 2] = ao / np.maximum(wsum, 1e-6)
    A = fill(A[..., None])[..., 0]
    A = cv2.resize(cv2.GaussianBlur(A.astype(np.float32), (0, 0), .8), (size, size), interpolation=cv2.INTER_CUBIC).clip(0, 1)
    T, B = tangents(V, F, U)
    M = np.stack([T[t], B[t], n], 2)
    g = np.abs(np.linalg.det(M)) > 1e-3
    k = np.tile([0., 0, 1], (len(p), 1))
    k[g] = np.linalg.solve(M[g], hn[g][..., None])[..., 0]
    k[:, 2] = np.maximum(k[:, 2], .25)
    k[:, :2] /= k[:, 2:] * strength
    ln = np.linalg.norm(k[:, :2], axis=1, keepdims=True)
    k[:, :2] *= np.minimum(1, 1.6 / np.maximum(ln, 1e-9))
    k = unit(np.c_[k[:, :2], np.ones(len(k))])

    def picture(v, c):
        im = np.full((size, size, c), np.nan)
        im[y, x] = v.reshape(len(v), c)
        return im
    used = np.zeros((size, size), bool)
    used[y, x] = True
    return dict(normal=fill(picture(k, 3)), colour=fill(picture(col, 3)), shade=A, used=used, piece=picture(high['C'][hit].astype(float), 1)[..., 0], place=picture(p, 3), look=picture(n, 3), thread=picture(uv, 2))


def fill(im, rounds=5):
    """Colours run over the rims of the islands, so no seam shows from afar."""
    im = im.astype(np.float32)
    ok = ~np.isnan(im[..., 0])
    base = np.where(ok[..., None], im, 0)
    out, w = base.copy(), ok.astype(np.float32)
    done = ok.copy()
    for s in (1, 2, 4, 8, 16, 64):
        a = cv2.GaussianBlur(base, (0, 0), s)
        if a.ndim == 2:
            a = a[..., None]
        b = cv2.GaussianBlur(w, (0, 0), s)
        m = ~done & (b > 1e-3)
        out[m] = (a[m] / b[m][:, None])
        done |= m
    if not done.all():
        out[~done] = out[ok].mean(0)
    return out


def jpg(path, im, q):
    """`im`: 0..1 RGB, row 0 = v 0 (the bottom of the picture)."""
    a = (im[::-1].clip(0, 1) * 255).round().astype(np.uint8)
    while True:
        _, b = cv2.imencode('.jpg', a[..., ::-1], [cv2.IMWRITE_JPEG_QUALITY, q, cv2.IMWRITE_JPEG_OPTIMIZE, 1, cv2.IMWRITE_JPEG_PROGRESSIVE, 0])
        if len(b) < 290 * 1024:  # no picture of a garment is larger than that (avatars.test.ts)
            break
        q -= 2
    Path(path).write_bytes(b.tobytes())


def corners(V, F, U, N, W):
    """One vertex per place and picture point."""
    uv = U.reshape(-1, 2)
    key = np.c_[F.ravel(), np.round(uv * 8e3).astype(int)]
    _, ix, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    o = np.argsort(ix)
    r = np.empty_like(o)
    r[o] = np.arange(len(o))
    s = F.ravel()[ix[o]]
    return V[s], uv[ix[o]], N[s], W[s], r[inv.ravel()]


def write(path, sex, name, V, F, U, N, W, hides, look, surface=None):
    p, uv, n, w, idx = corners(V, F, U, N, W)
    i = np.argsort(-w, 1)[:, :4]
    k = np.take_along_axis(w, i, 1)
    k /= k.sum(1, keepdims=True)
    q = np.floor(k * 255).astype(int)
    q[:, 0] += 255 - q.sum(1)
    raw = (ROOT / f'assets/avatars/{sex}.glb').read_bytes()
    bj = json.loads(raw[20:20 + struct.unpack('<I', raw[12:16])[0]])
    _, acc = glb(str(ROOT / f'assets/avatars/{sex}.glb'))
    sk = dict(bj['skins'][0])
    ibm = acc(sk['inverseBindMatrices']).astype(np.float32)
    v = p.astype(np.float32)
    nb = np.c_[np.clip(np.round(n * 127), -127, 127).astype(np.int8), np.zeros(len(n), np.int8)]
    t = np.c_[uv[:, 0], 1 - uv[:, 1]].clip(0, 1)
    P = [(v, 5126, 'VEC3', 34962, dict(min=v.min(0).tolist(), max=v.max(0).tolist())), (nb, 5120, 'VEC3', 34962, dict(normalized=True)), ((t * 65535).round().astype(np.uint16), 5123, 'VEC2', 34962, dict(normalized=True)),
         (i.astype(np.uint8), 5121, 'VEC4', 34962, {}), (q.astype(np.uint8), 5121, 'VEC4', 34962, dict(normalized=True)), (idx.astype(np.uint16), 5123, 'SCALAR', 34963, {}), (ibm, 5126, 'MAT4', None, {})]
    b, views, accs = b'', [], []
    for j, (x, ct, ty, target, extra) in enumerate(P):
        b += b'\0' * (-len(b) % 4)
        view = dict(buffer=0, byteOffset=len(b), byteLength=x.nbytes)
        if target:
            view['target'] = target
        if j == 1:
            view['byteStride'] = 4
        views.append(view)
        b += x.tobytes()
        accs.append(dict(bufferView=j, componentType=ct, count=len(x), type=ty, **extra))
    b += b'\0' * (-len(b) % 4)
    sk['inverseBindMatrices'] = 6
    mask = base64.b64encode(np.packbits(hides, bitorder='little').tobytes()).decode()
    extras = dict(hidesBodyTriangles=dict(count=len(hides), mask=mask), garmentLook=dict(wrap='clamp', metalness=0, **look), polished=1, shoulders=1)
    d = dict(asset=dict(version='2.0', generator='tools/avatars/modern'), extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'], scene=0, scenes=bj['scenes'], nodes=bj['nodes'], skins=[sk],
             meshes=[dict(name=name, extras=extras, primitives=[dict(attributes=dict(POSITION=0, NORMAL=1, TEXCOORD_0=2, JOINTS_0=3, WEIGHTS_0=4), indices=5, material=0)])],
             materials=[dict(name=name, doubleSided=True, pbrMetallicRoughness=dict(metallicFactor=0, roughnessFactor=look['roughness']))], buffers=[dict(byteLength=len(b))], bufferViews=views, accessors=accs)
    j = json.dumps(d, separators=(',', ':')).encode()
    j += b' ' * (-len(j) % 4)
    path.write_bytes(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(b)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(b), b'BIN\0') + b)
