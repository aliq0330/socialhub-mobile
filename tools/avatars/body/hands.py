"""Hands with bones in them: right size for the arm, five real fingers on joints of their own, nails, knuckles, a wrist.

  python3 tools/avatars/body/hands.py [--out folder]          needs numpy, scipy, trimesh, embreex

The hands of the two bodies were mittens (fat fingers without joints or nails, a palm like a paddle) and 0.90 of the forearm long, people have 0.75 to 0.80.
hand.npz is the left hand of the CC0 base mesh of MakeHuman, young man and young woman, with its joints and skin weights; it is laid straight, scaled to LENGTH,
grown onto the wrist of the body and mirrored. The skeleton keeps its names; the finger joints move into the new fingers and are turned alike on both
bodies (run `fingers.py --fix` once after this).

bodies/<sex>.glb gets the new hands (each new triangle says which triangle of the old hand it stands for: cuffs and gloves go on hiding what they hid);
<sex>.glb, the body that garments are fitted to, keeps its triangles and is only led to the new size. Every file is changed once (extras.hands).
"""
import argparse
import base64
import copy
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / 'heads'))
sys.path.insert(0, str(HERE.parent / 'modern'))
from geo import diffuse, mesh, nearest, normals, occlusion, sm, unit  # noqa: E402
from smooth import Glb  # noqa: E402

ROOT = HERE.parents[2]
A = ROOT / 'assets/avatars'
FINGERS = ('Thumb', 'Index', 'Middle', 'Ring', 'Pinky')
#            wrist to tip   finger: thickness, length   palm: breadth   thumb: outward, down    slimmer wrist
LOOK = dict(male=dict(length=.198, thick=.97, long=1.03, broad=.97, thumb=(38, 14), wrist=.97, full=.07, bend=.085), female=dict(length=.168, thick=.90, long=1.06, broad=.94, thumb=(33, 13), wrist=.86, full=.05, bend=.070))
FAN = dict(Index=4.5, Middle=0., Ring=-4., Pinky=-9.5)  # degrees, to the thumb's side
BEND = (5., 6., 4.)  # a hand laid flat is never dead straight
CUT = -.050  # where the arm of the body ends and the new wrist begins, metres from the wrist joint
ON = .012  # from here on it is only the new hand
NAIL = (255, 205, 192)


def turn(axis, deg):
    a = np.radians(deg)
    x, y, z = axis
    K = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]])
    return np.eye(3) + np.sin(a) * K + (1 - np.cos(a)) * K @ K


def least(a, b):
    """The smallest turn that takes direction a to b."""
    v, c = np.cross(a, b), a @ b
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + K + K @ K / (1 + c)


def frame(u, up):
    n = unit((up - (up @ u) * u)[None])[0]
    return np.stack([u, n, np.cross(u, n)])  # rows: along, to the back of the hand, to the thumb


def joints_of(doc):
    """World place and turn of every node."""
    M, parent = {}, {c: i for i, n in enumerate(doc['nodes']) for c in n.get('children', [])}

    def m(i):
        if i in M:
            return M[i]
        n = doc['nodes'][i]
        x, y, z, w = n.get('rotation', (0, 0, 0, 1))
        T = np.eye(4)
        T[:3, :3] = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]) * np.array(n.get('scale', (1, 1, 1)))
        T[:3, 3] = n.get('translation', (0, 0, 0))
        M[i] = m(parent[i]) @ T if i in parent else T
        return M[i]
    return [m(i) for i in range(len(doc['nodes']))], parent


def shape(sex, jw):
    """The new left hand in the place of the old one: points, quads, weights (by joint name), finger joints."""
    o, d = LOOK[sex], np.load(HERE / 'hand.npz')
    names = [str(n) for n in d['names']]
    V, J, T, W = d[sex].astype(float), d[sex + '_joints'].astype(float), d[sex + '_tips'].astype(float), d['weights'].astype(float)
    at = lambda n: names.index(n)
    wr, mid = J[at('LeftHand')], J[at('LeftHandMiddle1')]
    thumbwards = J[at('LeftHandIndex1')] - J[at('LeftHandPinky1')]
    u = unit((mid - wr)[None])[0]
    n = unit(np.cross(thumbwards, u)[None])[0]
    if n[1] < 0:
        n = -n
    src = frame(u, n)
    # the hand of the body: along the arm, a little down and to the front as it was, its back up
    old = unit((jw['LeftHandMiddle1'] - jw['LeftHand'])[None])[0]
    arm = unit((jw['LeftHand'] - jw['LeftForeArm'])[None])[0]
    dst = frame(unit((old * .6 + arm * .4)[None])[0], np.array([0, 1., 0]))
    if src[2] @ thumbwards < 0 or dst[2][2] < 0:
        raise SystemExit('the thumb is on the wrong side')
    chain = [J[at(f'LeftHandMiddle{k}')] for k in (1, 2, 3)] + [T[2]]
    k = o['length'] / (np.linalg.norm(mid - wr) + sum(np.linalg.norm(b - a) for a, b in zip(chain, chain[1:])) * o['long'])
    S = np.diag([1, 1, o['broad']]) * k
    R0 = dst.T @ S @ src  # palm
    home = jw['LeftHand']
    move = {'LeftHand': (R0, wr, home)}
    e = unit((wr - J[at('LeftForeArm')])[None])[0]
    F0 = frame(e, n)
    move['LeftForeArm'] = (frame(arm, np.array([0, 1., 0])).T * k @ F0, wr, home)
    new = {}
    for f, name in enumerate(FINGERS):
        P = [J[at(f'LeftHand{name}{i}')] for i in (1, 2, 3)] + [T[f]]
        p = home + R0 @ (P[0] - wr)
        if name == 'Thumb':
            far = unit((P[3] - P[0])[None])[0]
            a, b = np.radians(o['thumb'])
            want = dst.T @ np.array([np.cos(b) * np.cos(a), -np.sin(b), np.cos(b) * np.sin(a)])
            G = least(unit((dst.T @ src @ far)[None])[0], want) @ dst.T @ src
        side = dst[2]
        for i in range(3):
            seg = P[i + 1] - P[i]
            size = np.linalg.norm(seg) * k * (o['long'] if name != 'Thumb' else 1.)
            d0 = unit(seg[None])[0]
            thick = k * (o['thick'] if name != 'Thumb' else (1 + o['thick']) / 2)
            if name == 'Thumb':
                M = G
                to = M @ d0
            else:
                fan = turn(dst[1], FAN[name])
                hinge = fan @ side
                to = turn(hinge, -sum(BEND[:i + 1])) @ fan @ dst[0]
                if to @ dst[1] > .02:
                    raise SystemExit('a finger bends backwards')
                M = frame(to, dst[1]).T @ frame(d0, n)
            stretch = M @ (thick * np.eye(3) + (size / np.linalg.norm(seg) - thick) * np.outer(d0, d0))
            move[f'LeftHand{name}{i + 1}'] = (stretch, P[i], p)
            new[f'LeftHand{name}{i + 1}'] = p
            p = p + to * size
        new[f'LeftHand{name}4'] = p
    Q = np.zeros_like(V)
    for i, x in enumerate(names):
        R, a, b = move[x]
        Q += W[:, i:i + 1] * ((V - a) @ R.T + b)
    return Q, d['quads'].astype(int), W, names, new, d['nail']


def tris(q):
    return np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])


def slim(t, o):
    return 1 - (1 - o['wrist']) * sm(-.15, -.035, t)


def around(p, c, ax):
    """Place along the arm, distance from its axis and direction from it."""
    d = p - c
    t = d @ ax
    r = d - t[:, None] * ax
    l = np.linalg.norm(r, axis=1)
    return t, l, r / np.maximum(l, 1e-9)[:, None]


def body_arrays(g):
    pr = g.doc['meshes'][0]['primitives'][0]
    at = pr['attributes']
    v = {k: g.view(i) for k, i in at.items()}
    s = {np.dtype(np.int8): 127., np.dtype(np.uint8): 255., np.dtype(np.uint16): 65535.}
    f = {k: (x.astype(float) if k == 'JOINTS_0' else x / s.get(x.dtype, 1.)) for k, x in v.items()}
    return f, g.view(pr['indices'])[:, 0].astype(int).reshape(-1, 3)


def full(J, W, n):
    M = np.zeros((len(J), n))
    for k in range(4):
        np.add.at(M, (np.arange(len(J)), J[:, k].astype(int)), W[:, k])
    return M / M.sum(1, keepdims=True)


def four(M):
    o = np.argsort(-M, 1)[:, :4]
    w = np.take_along_axis(M, o, 1)
    w[w < .004] = 0
    q = np.floor(w / w.sum(1, keepdims=True) * 65535).astype(int)
    q[np.arange(len(q)), q.argmax(1)] += 65535 - q.sum(1)
    return np.where(q > 0, o, 0).astype('u1'), q.astype('<u2')


def clip(v, F, src, t, cut):
    """Triangles cut off at t = cut; new points on the cut edges carry every value of the edge."""
    out, extra, made = [], [], {}
    n = len(t)

    def on(a, b):
        key = (min(a, b), max(a, b))
        if key not in made:
            k = (cut - t[key[0]]) / (t[key[1]] - t[key[0]])
            made[key] = n + len(extra)
            extra.append((key[0], key[1], k))
        return made[key]
    keep = []
    for f, s in zip(F, src):
        inside = t[f] <= cut
        if inside.all():
            out.append(f); keep.append(s)
        elif inside.any():
            poly = []
            for a, b in zip(f, np.roll(f, -1)):
                if t[a] <= cut:
                    poly.append(a)
                if (t[a] <= cut) != (t[b] <= cut):
                    poly.append(on(a, b))
            for i in range(1, len(poly) - 1):
                out.append([poly[0], poly[i], poly[i + 1]]); keep.append(s)
    a, b, k = (np.array(x) for x in zip(*extra))
    new = {x: np.concatenate([y, y[a.astype(int)] * (1 - k[:, None]) + y[b.astype(int)] * k[:, None]]) for x, y in v.items()}
    return new, np.array(out), np.array(keep)


def nail_place(sex):
    """An unused corner of the skin pictures gets the colour of a nail (paler, pinker, smoother); returns its place."""
    from PIL import Image
    import cv2
    size = 1024
    used = np.zeros((size, size), np.uint8)
    for f in (f'{sex}.glb', f'bodies/{sex}.glb'):
        v, F = body_arrays(Glb(A / f))
        for t in np.round(v['TEXCOORD_0'][F] * size).astype(np.int32):
            cv2.fillConvexPoly(used, t, 1)
    free = cv2.distanceTransform(1 - used, cv2.DIST_C, 3)
    free[:40], free[-40:], free[:, :40], free[:, -40:] = 0, 0, 0, 0
    y, x = np.unravel_index(free.argmax(), free.shape)
    r = 14
    if free[y, x] < r + 4:
        raise SystemExit('no room for the nails in the picture')
    return (x + .5) / size, (y + .5) / size, r, Image


def paint_nails(sex, out, at):
    x, y, r, Image = at
    for name in (f'{sex}_', f'{sex}_under_'):
        for kind, colour in (('base', NAIL), ('normal', (128, 128, 255)), ('mr', (255, 118, 0))):
            f = A / f'{name}{kind}.jpg'
            if not f.exists():
                continue
            im = np.asarray(Image.open(f).convert('RGB')).copy()
            k = im.shape[0] / 1024
            i, j, q = int(x * im.shape[1]), int(y * im.shape[0]), int(r * k)
            im[j - q:j + q, i - q:i + q] = colour
            (out / f.name).parent.mkdir(parents=True, exist_ok=True)
            Image.fromarray(im).save(out / f.name, quality=93, subsampling=0)


def elbow(P, W, of, side, jw, o):
    """The inside of the elbow bends over a longer stretch: in a deep bend the skin folded through itself and one saw through the arm."""
    e, h = jw[side + 'ForeArm'], jw[side + 'Hand']
    ax = unit((h - e)[None])[0]
    t = (P - e) @ ax
    s = 1 if side == 'Left' else -1
    a, f = of[side + 'Arm'], of[side + 'ForeArm']
    inner = sm(-.03, .02, P[:, 2] - e[2]) * (P[:, 0] * s > .3) * sm(-.14, -.10, t) * sm(.14, .10, t)
    both = W[:, a] + W[:, f]
    new = both * sm(-o['bend'] - .02, o['bend'] - .02, t)
    W = W.copy()
    W[:, f] += (new - W[:, f]) * inner
    W[:, a] = both - W[:, f]
    return W


def rim(P, F, c, ax):
    """The open edge of the arm at the cut, in order round its axis: points, angles."""
    t = np.where(np.abs((P - c) @ ax - CUT) < 1e-6)[0]
    t = t[(np.linalg.norm(P[t] - c, axis=1) < .12) & np.isin(t, F)]
    p = np.unique(np.round(P[t], 7), axis=0)
    a = angle(p, c, ax)
    o = np.argsort(a)
    return p[o], a[o]


def angle(p, c, ax):
    x = unit(np.cross(ax, [0, 1., 0])[None])[0]
    return np.arctan2((p - c) @ np.cross(ax, x), (p - c) @ x)


def weld(Q, T, W, horn, edge, c, ax):
    """The rim of the hand becomes the rim of the arm: its points go onto the arm's edge, the arm's points go into its edge."""
    E, ea = edge
    on = np.abs((Q - c) @ ax - CUT) < 1e-6
    ids = np.where(on)[0]
    a = angle(Q[ids], c, ax)
    base = c + ax * CUT
    n = len(E)
    for i, w in zip(ids, a):
        k = np.searchsorted(ea, w) % n
        p, q = E[k - 1], E[k]
        d = unit((Q[i] - base)[None])[0]
        nrm = np.cross(q - p, ax)
        Q[i] = base + d * ((p - base) @ nrm) / (d @ nrm)
    ang = np.full(len(Q), np.nan)
    ang[ids] = a
    newQ, newW, out, keep = [], [], [], []
    made = {}
    for f, h in zip(T, horn):
        pair = [j for j in range(3) if on[f[j]] and on[f[(j + 1) % 3]]]
        if not pair:
            out.append(f); keep.append(h)
            continue
        j = pair[0]
        A_, B_, top = f[j], f[(j + 1) % 3], f[(j + 2) % 3]
        step_ = (ang[B_] - ang[A_] + np.pi) % (2 * np.pi) - np.pi
        rel = ((ea - ang[A_] + np.pi) % (2 * np.pi) - np.pi) / step_
        inside = np.where((rel > 1e-4) & (rel < 1 - 1e-4) & (np.abs((ea - ang[A_] + np.pi) % (2 * np.pi) - np.pi) < abs(step_)))[0]
        row = [A_]
        for i in inside[np.argsort(rel[inside])]:
            if i not in made:
                made[i] = len(Q) + len(newQ)
                newQ.append(E[i])
                newW.append(W[A_] * (1 - rel[i]) + W[B_] * rel[i])
            row.append(made[i])
        row.append(B_)
        for u, v in zip(row, row[1:]):
            out.append([u, v, top]); keep.append(h)
    return np.concatenate([Q, newQ]), np.array(out), np.concatenate([W, newW]), np.array(keep)


def build(sex, out):
    g = Glb(A / f'bodies/{sex}.glb')
    doc = g.doc
    me = doc['meshes'][0]
    if me['extras'].get('hands'):
        return print(f'{sex}: done before')
    o = LOOK[sex]
    M, parent = joints_of(doc)
    id = {n['name'].split(':')[-1]: i for i, n in enumerate(doc['nodes'])}
    jw = {k: M[i][:3, 3] for k, i in id.items()}
    sk = doc['skins'][0]['joints']
    of = {doc['nodes'][j]['name'].split(':')[-1]: i for i, j in enumerate(sk)}
    v, F = body_arrays(g)
    tri = me['extras']['bodyTriangles']
    own = np.frombuffer(base64.b64decode(tri['of']), '<u2').astype(int)
    X = dict(P=v['POSITION'], N=v['NORMAL'][:, :3], U=v['TEXCOORD_0'], C=v['COLOR_0'][:, :3], W=full(v['JOINTS_0'], v['WEIGHTS_0'], len(sk)))
    whole = mesh(X['P'].copy(), F.copy())
    oldF, oldOf = F.copy(), own.copy()
    left = shape(sex, jw)
    places = {}
    parts = []
    for side in (1, -1):
        Side = 'Left' if side > 0 else 'Right'
        X['W'] = elbow(X['P'], X['W'], of, Side, jw, o)
        flip = np.array([side, 1., 1.])
        home = jw[Side + 'Hand']
        shift = home - jw['LeftHand'] * flip  # the two arms are not mirrored to the last millimetre
        Q, quads, W, names, new, isnail = left
        Q, arm = Q * flip + shift, unit((jw[Side + 'Hand'] - jw[Side + 'ForeArm'])[None])[0]
        for k, p in new.items():
            places[k.replace('Left', Side)] = p * flip + shift
        T = tris(quads)
        horn = np.concatenate([isnail, isnail])
        if side < 0:
            T = T[:, ::-1]
        # ---- the arm of the body, a little slimmer to the wrist, cut off before it
        t, l, r = around(X['P'], home, arm)
        near = (X['P'][:, 0] * side > jw[Side + 'ForeArm'][0] * side)
        X['P'] = np.where(near[:, None], X['P'] - r * (l * (1 - slim(t, o)))[:, None], X['P'])
        t = np.where(near, t, -1.)
        X, F, own = clip(X, F, own, t, CUT)
        # ---- the new hand, cut at the same place
        t = around(Q, home, arm)[0]
        cutd, T, ids = clip(dict(Q=Q, W=W), T, np.arange(len(T)), -t, -CUT)
        near, back = np.unique(T, return_inverse=True)
        Q, T, W2, horn = cutd['Q'][near], back.reshape(-1, 3), cutd['W'][near], horn[ids]
        # its wrist grows out of the arm: form, light and weights
        t, l, r = around(Q, home, arm)
        full_wrist = 1 + o['full'] * np.exp(-(t / .024) ** 2) * (W2[:, 2:].sum(1) < .05)
        Q = home + t[:, None] * arm + r * (l * full_wrist)[:, None]
        l = l * full_wrist
        k = 1 - sm(CUT + .004, ON, t)
        zone = np.where(k > 0)[0]
        c = home + t[zone][:, None] * arm
        loc, ri, _ = whole.ray.intersects_location(c + r[zone] * .12, -r[zone], multiple_hits=False)
        R = np.full(len(zone), np.nan)
        R[ri] = np.linalg.norm(loc - c[ri], axis=1)
        if np.isnan(R).any() or R.max() > .08:
            raise SystemExit(f'{sex}: the wrist does not find the arm')
        Q[zone] = c + r[zone] * (l[zone] * (1 - k[zone]) + R * slim(t[zone], o) * k[zone])[:, None]
        Q, T, W2, horn = weld(Q, T, W2, horn, rim(X['P'], F, home, arm), home, arm)
        t = around(Q, home, arm)[0]
        Wn = np.zeros((len(Q), len(sk)))
        for i, x in enumerate(names):
            Wn[:, of[x.replace('Left', Side)]] += W2[:, i]
        N = normals(Q, T)
        i, ba, _ = nearest(whole, Q)
        mix = lambda a: (a[oldF[i]] * ba[..., None]).sum(1)
        base = dict(N=v['NORMAL'][:, :3], C=v['COLOR_0'][:, :3], W=full(v['JOINTS_0'], v['WEIGHTS_0'], len(sk)), U=v['TEXCOORD_0'])
        kk = sm(CUT + .022, CUT + .002, t)[:, None]
        N = unit(N * (1 - kk) + unit(mix(base['N'])) * kk)
        Wn = Wn * (1 - kk) + mix(base['W']) * kk
        ring = np.where((np.abs(around(base_p := v['POSITION'].astype(float), home, arm)[0] - CUT) < .012) & (base_p[:, 0] * side > .3))[0]
        # a hem of 6 mm under the skin of the arm: no hair-thin gap between the two edges
        e = np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1)
        e, many = np.unique(e, axis=0, return_counts=True)
        e = e[(many == 1) & (np.abs(t[e] - CUT) < 1e-5).all(1)]
        lip = np.unique(e)
        under = np.full(len(Q), -1)
        under[lip] = len(Q) + np.arange(len(lip))
        rl = around(Q[lip], home, arm)[2]
        hem = np.concatenate([np.c_[e, under[e[:, 0]]], np.c_[e[:, 1], under[e[:, 1]], under[e[:, 0]]]])
        Q = np.concatenate([Q, Q[lip] - arm * .006 - rl * .0007])
        N, Wn, t, kk = (np.concatenate([a, a[lip]]) for a in (N, Wn, t, kk))
        cb = mix(base['C'])
        cb = np.concatenate([cb, cb[lip]])
        face = np.cross(Q[hem[:, 1]] - Q[hem[:, 0]], Q[hem[:, 2]] - Q[hem[:, 0]])
        bad = (face * N[hem[:, 0]]).sum(1) < 0
        hem[bad] = hem[bad][:, ::-1]
        T, horn = np.concatenate([T, hem]), np.concatenate([horn, np.zeros(len(hem), bool)])
        # the nails have points of their own: a clean edge of the colour
        edge = np.unique(T[horn])
        twin = np.arange(len(Q))
        twin[edge] = len(Q) + np.arange(len(edge))
        T = np.where(horn[:, None], twin[T], T)
        Q, N, Wn, t, kk = (np.concatenate([a, a[edge]]) for a in (Q, N, Wn, t, kk))
        parts.append(dict(P=Q, F=T, N=N, W=Wn, nails=len(edge), kk=kk, Cb=np.concatenate([cb, cb[edge]]), ring=ring, stand=oldOf[nearest(whole, Q[T].mean(1))[0]], t=t))
    # ---- everything together: the soft shade of the hollows, seen by the whole body
    P = np.concatenate([X['P']] + [p['P'] for p in parts])
    n0 = len(X['P'])
    off = [n0, n0 + len(parts[0]['P'])]
    F2 = np.concatenate([F] + [p['F'] + a for p, a in zip(parts, off)])
    ao = occlusion(mesh(P, F2), P[n0:], np.concatenate([p['N'] for p in parts]), reach=.05)
    skin = pick(sex, v['TEXCOORD_0'], np.concatenate([p['ring'] for p in parts]))
    C, U = [X['C']], [X['U']]
    horn_at = nail_place(sex)
    paint_nails(sex, out, horn_at)
    for p, a in zip(parts, off):
        s = ao[a - n0:a - n0 + len(p['P'])]
        s = diffuse(p['P'], p['F'], s, .0025)
        nail = np.arange(len(p['P'])) >= len(p['P']) - p['nails']
        C.append(shade(s) * (1 - p['kk']) + p['Cb'] * p['kk'])
        U.append(np.where(nail[:, None], horn_at[:2], skin))
    J4, W4 = four(np.concatenate([X['W']] + [p['W'] for p in parts]))
    N = unit(np.concatenate([X['N']] + [p['N'] for p in parts]))
    own = np.concatenate([own] + [p['stand'] for p in parts])
    used, first = np.unique(F2.ravel(), return_index=True)
    order = used[np.argsort(first)]
    rank = np.zeros(len(P), int)
    rank[order] = np.arange(len(order))
    lead(sex, out, places, v['POSITION'].astype(float))
    move_joints(g, places, M, parent, id)
    write(g, out / f'bodies/{sex}.glb', dict(POSITION=P[order].astype('<f4'), NORMAL=np.round(np.c_[N[order], np.zeros(len(order))] * 127).astype('i1'), TEXCOORD_0=np.concatenate(U)[order].astype('<f4'),
          COLOR_0=np.round(np.c_[np.concatenate(C)[order], np.ones(len(order))] * 255).astype('u1'), JOINTS_0=J4[order], WEIGHTS_0=W4[order]), rank[F2], own)
    print(f'{sex}: {len(oldF)} -> {len(F2)} triangles, a hand {len(parts[0]["F"])}, {len(order)} points')


def lead(sex, out, places, old):
    """The body that garments are fitted to: its own triangles, led to the size of the new hands."""
    g = Glb(A / f'{sex}.glb')
    me = g.doc['meshes'][0]
    ex = me.setdefault('extras', {})
    if ex.get('hands'):
        return
    o = LOOK[sex]
    M, parent = joints_of(g.doc)
    id = {n['name'].split(':')[-1]: i for i, n in enumerate(g.doc['nodes'])}
    at = me['primitives'][0]['attributes']
    P = g.view(at['POSITION'])
    p = P.astype(float)
    for side, s in (('Left', 1), ('Right', -1)):
        home, elbow = M[id[side + 'Hand']][:3, 3], M[id[side + 'ForeArm']][:3, 3]
        ax = unit((home - elbow)[None])[0]
        t, l, r = around(p, home, ax)
        far = p[:, 0] * s > elbow[0] * s
        k = o['length'] / t[far].max()
        small = sm(-.01, .05, t)
        t2 = np.where(t > 0, t * (1 + (k - 1) * small), t)
        q = home + t2[:, None] * ax + r * (l * slim(t, o) * (1 + (k * .92 / o['wrist'] - 1) * small))[:, None]
        p = np.where(far[:, None], q, p)
    P[:] = p
    acc = g.doc['accessors'][at['POSITION']]
    acc['min'], acc['max'] = P.min(0).tolist(), P.max(0).tolist()
    move_joints(g, places, M, parent, id)
    ex['hands'] = 1
    g.save(out / f'{sex}.glb')


def shade(ao):
    a = np.clip((ao - .25) / .55, 0, 1) ** .8
    floor = np.array([.62, .42, .36])
    return floor + (1 - floor) * a[:, None]


def pick(sex, uv, ring):
    """One place of the skin picture that has the colour of the forearm."""
    from PIL import Image
    im = np.asarray(Image.open(A / f'{sex}_base.jpg').convert('RGB')).astype(float)
    px = np.clip((uv[ring] * im.shape[0]).astype(int), 2, im.shape[0] - 3)
    c = np.array([im[y - 2:y + 3, x - 2:x + 3].reshape(-1, 3).mean(0) for x, y in px])
    flat = np.array([np.ptp(im[y - 2:y + 3, x - 2:x + 3].reshape(-1, 3), axis=0).max() for x, y in px])
    want = np.median(c, axis=0)
    i = (np.abs(c - want).sum(1) + flat).argmin()
    return (px[i] + .5) / im.shape[0]


def move_joints(g, places, M, parent, id):
    """The finger joints into the new fingers. Both bodies get the turns of the man's (an automatic rigger had turned the woman's at random: one clip bent her fingers sideways); `fingers.py` leads her own clips after."""
    doc = g.doc
    ibm = g.view(doc['skins'][0]['inverseBindMatrices'])
    one = {n['name'].split(':')[-1]: n.get('rotation', [0, 0, 0, 1]) for n in Glb(A / 'male.glb').doc['nodes']}
    done = {i: m.copy() for i, m in enumerate(M)}
    for side in ('Left', 'Right'):
        for f in FINGERS:
            for k in (1, 2, 3):
                i = id[f'{side}Hand{f}{k}']
                p = parent[i]
                inv = np.linalg.inv(done[p])
                n = dict(doc['nodes'][i], rotation=one[f'{side}Hand{f}{k}'])
                doc['nodes'][i]['rotation'] = list(n['rotation'])
                w = done[p] @ joints_of({'nodes': [{x: y for x, y in n.items() if x in ('rotation', 'scale')}]})[0][0]
                w[:3, 3] = places[f'{side}Hand{f}{k}']
                doc['nodes'][i]['translation'] = [float(x) for x in (inv @ w)[:3, 3]]
                done[i] = w
                s = doc['skins'][0]['joints'].index(i)
                ibm[s] = np.linalg.inv(w).T.ravel()  # columns first


def write(g, path, arrays, F, own):
    """The same file with new arrays."""
    doc = copy.deepcopy(g.doc)
    ibm = np.array(g.view(doc['skins'][0]['inverseBindMatrices'])).astype('<f4')
    comp = {'<f4': 5126, 'f4': 5126, 'i1': 5120, 'u1': 5121, 'u2': 5123}
    kind = {2: 'VEC2', 3: 'VEC3', 4: 'VEC4', 16: 'MAT4', 1: 'SCALAR'}
    blob, views, acc = bytearray(), [], []

    def put(a, target=None, **more):
        blob.extend(b'\0' * (-len(blob) % 4))
        step = a.itemsize * a.shape[1]
        if target == 34962 and step % 4:
            raise SystemExit('a vertex must be a multiple of four bytes')
        views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': a.nbytes, **({'target': target} if target else {}), **({'byteStride': step} if target == 34962 else {})})
        acc.append({'bufferView': len(views) - 1, 'componentType': comp[a.dtype.str.lstrip('<|')], 'count': len(a), 'type': kind[a.shape[1]], **more})
        blob.extend(a.tobytes())
        return len(acc) - 1
    at = {}
    for k, a in arrays.items():
        more = {'normalized': True} if k in ('NORMAL', 'COLOR_0', 'WEIGHTS_0') else {}
        if k == 'POSITION':
            more = {'min': a.min(0).tolist(), 'max': a.max(0).tolist()}
        if k == 'NORMAL':
            more = {'normalized': True}
        at[k] = put(a, 34962, **more)
        if k == 'NORMAL':  # three numbers in four bytes
            acc[-1]['type'] = 'VEC3'
    if len(arrays['POSITION']) > 65535:
        raise SystemExit('too many points')
    pr = doc['meshes'][0]['primitives'][0]
    pr['attributes'], pr['indices'] = at, put(F.astype('<u2').reshape(-1, 1), 34963)
    doc['skins'][0]['inverseBindMatrices'] = put(ibm)
    ex = doc['meshes'][0]['extras']
    ex['bodyTriangles']['of'] = base64.b64encode(own.astype('<u2').tobytes()).decode()
    ex['hands'] = 1
    doc['accessors'], doc['bufferViews'] = acc, views
    blob.extend(b'\0' * (-len(blob) % 4))
    doc['buffers'] = [{'byteLength': len(blob)}]
    g.doc, g.bin = doc, blob
    path.parent.mkdir(parents=True, exist_ok=True)
    g.save(path)


def heads(sex, out):
    """The heads carry the same skeleton as the body: its finger joints go along (no point of a head hangs on them)."""
    b = Glb(out / f'bodies/{sex}.glb')
    names = [b.doc['nodes'][j]['name'] for j in b.doc['skins'][0]['joints']]
    ibm = np.asarray(b.view(b.doc['skins'][0]['inverseBindMatrices']))
    rest = {n['name']: n for n in b.doc['nodes']}
    for path in sorted((out / 'heads').glob('*.glb')):
        if not path.stem.split('_')[0] == sex:
            continue
        g = Glb(path)
        assert [g.doc['nodes'][j]['name'] for j in g.doc['skins'][0]['joints']] == names, path.name
        g.view(g.doc['skins'][0]['inverseBindMatrices'])[:] = ibm
        for j in g.doc['skins'][0]['joints']:
            n = g.doc['nodes'][j]
            for k in ('translation', 'rotation', 'scale'):
                if k in rest[n['name']]:
                    n[k] = rest[n['name']][k]
        g.save(path)


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', type=Path, default=A)
    ap.add_argument('--heads', action='store_true', help='only bring the skeleton of the heads into line (after a head was built anew)')
    a = ap.parse_args()
    for sex in ('male', 'female'):
        if not a.heads:
            build(sex, a.out)
        heads(sex, a.out)
