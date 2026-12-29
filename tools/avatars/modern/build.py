"""Modern clothes from tailors' files.

  python3 tools/avatars/modern/build.py <folder of the downloaded sources> <folder to write> [regular expression of ids]

What goes in and which piece is which: wardrobe.py. How it works: README.md.
"""
import hashlib
import re
import sys
import time
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import cv2
import numpy as np
import trimesh

import fit
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree

from bake import bake, charts, jpg, thin, unroll, write
sys.path.append(str(Path(__file__).resolve().parents[1] / 'heads'))
from geo import diffuse  # noqa: E402
import tailor
from shell import along, patches, shell
from shell import smooth as fit_smooth
from wardrobe import GARMENTS, full
from common import vnormals
from fit import ROOT, S, unit
from source import load

import os
DEBUG = os.environ.get('DEBUG')
GREY = np.array([.299, .587, .114])


def hexes(h):
    return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255


def armpit(v):
    """The height of the underarm: there a sleeve reaches furthest towards the body; below it, it hangs free."""
    v = v[v[:, 0] > 0]
    return np.median(v[v[:, 0] < np.percentile(v[:, 0], .4)][:, 1])


def crotch(V, F):
    """The height where trousers part into two legs: below it no part of the cloth reaches over the middle."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    lo, hi = V[:, 1].min(), V[:, 1].max()
    w = np.unique(np.round(V / 1e-5).astype(np.int64), axis=0, return_inverse=True)[1].ravel()
    x, top = V[F][:, :, 0].mean(1), V[F][:, :, 1].max(1)
    n = w.max() + 1
    for y in np.arange(hi - .15 * (hi - lo), lo + .1 * (hi - lo), -.008):
        k = top < y
        f = w[F[k]]
        e = np.r_[f[:, :2], f[:, 1:]]
        _, lab = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(n, n)), directed=False)
        c = lab[f[:, 0]]
        size, right = np.bincount(c), np.bincount(c, x[k] > 0)
        big = size > .05 * len(f)
        r = right[big] / size[big]
        if (np.minimum(r, 1 - r) < .15).all():
            return y - .008
    raise ValueError('no legs')


def seam(V, F, split):
    """Pattern pieces that are only laid side by side: the middle seam goes on below `split` as long as the legs meet at the front and at the back; where the two meet is the crotch."""
    q = np.unique(F)
    side = legs_of(V, F, split)[q]
    p = V[q]
    low = p[:, 1] < split
    L, R = p[low & (side > 0)], p[low & (side < 0)]
    d, _ = cKDTree(R).query(L)
    L = L[d < .004]
    y = split
    while y > split - .16:
        z = np.sort(L[np.abs(L[:, 1] - y) < .006][:, 2])
        if len(z) < 2 or np.diff(z).max() < .03:
            break
        y -= .004
    return y


def legs_of(V, F, split):
    """+1 for the left leg, -1 for the right one: below the crotch the cloth is two tubes, wherever they swing."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    _, w = np.unique(np.round(V / 1e-5).astype(np.int64), axis=0, return_inverse=True)
    f = w.ravel()[F[(V[F][:, :, 1] < split).all(1)]]
    e = np.r_[f[:, :2], f[:, 1:]]
    n = w.max() + 1
    _, lab = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(n, n)), directed=False)
    x = np.bincount(lab, np.bincount(w.ravel(), V[:, 0], n)) / np.bincount(lab, np.bincount(w.ravel(), minlength=n))
    return np.sign(x[lab[w.ravel()]])


def even(P, G, X, twin, size):
    """Values of the points, evened out over the cloth (`size` metres, one per point)."""
    first = np.unique(twin, return_index=True)[1]
    T = twin[G]
    T = T[(T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 2] != T[:, 0])]
    n = len(first)
    S_ = np.bincount(twin, size, n) / np.bincount(twin, minlength=n)
    V = np.stack([np.bincount(twin, X[:, c], n) for c in range(X.shape[1])], 1) / np.bincount(twin, minlength=n)[:, None]
    return diffuse(P[first], T, V, S_)[twin]


def pits(P, G, sleeve, twin):
    """1 in the armpits, 0 from a hand's breadth on."""
    T = G[(sleeve[G] > .5).any(1) & (sleeve[G] <= .5).any(1)]
    seam = P[np.unique(T)]
    out = np.zeros(len(P))
    for s_ in (1, -1):
        q = seam[seam[:, 0] * s_ > 0]
        q = q[q[:, 1] < np.percentile(q[:, 1], 18)].mean(0)
        out = np.maximum(out, np.exp(-(np.linalg.norm(P - q, axis=1) / .085) ** 2))
    return out


def cut_and_sew(g, src):
    """A garment of our own pattern (tailor.py), hanging on the body: the same things `build` gets out of a tailor's file."""
    fig = fit.Figure(g['sex'])
    o = g['sewn']
    code = hashlib.md5(repr((sorted((k, v) for k, v in o.items() if k != 'folds'), 6)).encode()).hexdigest()  # the number: a new one after a change of the pattern or the fall
    kept = src / 'shells' / f'sewn_{code}.npz'
    if not kept.exists():
        flat, G, arm, ways = tailor.pattern(fig, o)
        kept.parent.mkdir(exist_ok=True)
        np.savez(kept, P=tailor.fall(fig, flat, G, o), G=G, arm=arm, ways=ways, flat=flat)
    z = np.load(kept)
    P, G, arm, ways, flat = (z[k] for k in ('P', 'G', 'arm', 'ways', 'flat'))
    # The pattern itself with the arms let down is the clean form (straight cuffs, a round neck); the folds of the cloth that really fell are laid on the trunk of it.
    fig.stand(tailor.held(o))
    e = np.unique(np.sort(np.r_[G[:, [0, 1]], G[:, [1, 2]], G[:, [2, 0]]], 1), axis=0)
    lab = patches(P, G, arm)
    d = along(P, G, np.unique(G[(lab[G].sum(1) % 3) > 0]))
    W = fit.weights_away(fig, flat, e, lab, d)
    R = fit.rest(fig, flat, W)
    fig.stand('idle')
    form = fit.put(fig, R, W)
    m = (np.where(lab, 0, S(.0, .09, d)) * S(.0, .07, ways[:, 0]) * S(.0, .06, ways[:, 2]) * o.get('folds', .5))[:, None]
    low, fine = form + m * .8 * (fit_smooth(P, G, 40, .5, -.51) - form), form + m * (fit_smooth(P, G, 10, .5, -.51) - form)
    high = tailor.detailed(fine, G, ways)
    return fig, low, G, np.zeros(len(P)), arm, high, (low, lab, W)


def build(g, src, out):
    t0 = time.time()
    if g.get('sewn'):
        fig, P, G, inner, arm, high, hung = cut_and_sew(g, src)
        return finish(dict(g, pieces=[0]), fig, P, G, np.zeros(len(P), int), inner, arm, high, out, t0, hung=hung)
    d = dict(load(src / g['src']))
    if g.get('turn'):  # a figure that does not look at us
        a = np.radians(g['turn'])
        R_ = np.array([[np.cos(a), 0, np.sin(a)], [0, 1, 0], [-np.sin(a), 0, np.cos(a)]])
        d['V'], d['N'] = d['V'] @ R_.T, d['N'] @ R_.T
    C = d['C']
    # every piece with its box: which ones belong to this garment, which ones are sleeves
    count = np.bincount(C)
    many = np.where(count >= g.get('least', 250))[0]
    box = {}
    for c in many:
        v = d['V'][np.unique(d['F'][C == c])] * g['unit']
        box[c] = np.r_[v.min(0), v.max(0)]
    p = g['pieces']
    if isinstance(p, dict):
        p = [c for c in many if box[c][1] >= p.get('lo', -9) and box[c][4] <= p.get('hi', 9) and box[c][4] >= p.get('over', -9) and box[c][0] >= p.get('left', -9) and box[c][3] <= p.get('right', 9)]
    p = [c for c in p if c not in g.get('skip', [])]
    g = dict(g, pieces=p)
    x = np.array([box[c][[0, 3]] for c in p])
    mid_x = (x.min() + x.max()) / 2
    if g['kind'] == 'top' and not g.get('cut') and not g.get('sleeveless'):
        w_ = (x.max() - x.min()) / 2
        g['sleeves'] = [c for c, (l, r) in zip(p, x - mid_x) if l * r > 0 and max(abs(l), abs(r)) > .84 * w_ and min(abs(l), abs(r)) > .13 * w_] + g.get('sleeves', [])
    keep = np.isin(C, p)
    F, M, C = d['F'][keep], d['M'][keep], C[keep]
    ix, inv = np.unique(F, return_inverse=True)
    F = inv.reshape(-1, 3)
    V, UV, N = d['V'][ix].astype(float), d['UV'][ix].astype(float), d['N'][ix].astype(float)
    V = V * g['unit']
    if g['kind'] == 'legs':  # the waist says where the middle is, a leg may swing
        q = V[V[:, 1] > V[:, 1].max() - .05][:, 0]
        mid_x = (q.min() + q.max()) / 2
    V = V - [mid_x, 0, 0]
    fig = fit.Figure(g['sex'])
    # which points are sleeves; hanging sleeves and the two legs are moved off what they touch before the skin is taken
    x = V[:, 0].copy()
    y0, y1 = V[:, 1].min(), V[:, 1].max()
    if g['kind'] == 'top':
        in_arm = np.zeros(len(V), bool)
        if g.get('sleeves'):
            in_arm[np.unique(F[np.isin(C, g['sleeves'])])] = True
        elif g.get('cut'):  # one-piece shirts: the sleeve lies outside this line (x, y at the armpit; x, y on the shoulder)
            x1, c1, x2, c2 = g['cut']
            n = unit(np.array([c2 - c1, -(x2 - x1)]))
            in_arm = ((np.c_[np.abs(x), V[:, 1] - y0] - [x1, c1]) @ n > 0) & (V[:, 1] - y0 > c1)
        pit = None
        pit = g.get('pit') or armpit(V[in_arm]) if in_arm.any() else None
        if pit:
            low_ = in_arm & (V[:, 1] < pit)  # their folds turn with them
            N[low_, 1] += np.sign(x[low_]) * g.get('away', .22) * N[low_, 0]
            V[in_arm, 0] += np.sign(x[in_arm]) * g.get('away', .22) * np.maximum(0, pit - V[in_arm, 1])
    split = crotch(V, F) if g['kind'] == 'legs' and not g.get('skirt') else None
    if split:
        split = seam(V, F, split)
        g['from'] = (g['from'][0], split, *g['from'][2:])
    ramp = lambda y: .05 * (1 - S(split - .18, split, y))
    if split:
        side = legs_of(V, F, split)
        t = np.clip((split - V[:, 1]) / .18, 0, 1)
        N[:, 1] += side * .05 * 6 * t * (1 - t) / .18 * N[:, 0]
        V[:, 0] += side * ramp(V[:, 1])
    how = (g.get('grid', .003), g.get('ply', .0032), g.get('open'), g['kind'] == 'top' or bool(g.get('skirt')))
    kept = src / 'shells' / (hashlib.md5(repr((g['src'], sorted(map(int, g['pieces'])), g['unit'], g.get('away'), g.get('pit'), g.get('cut'), sorted(map(int, g.get('sleeves', []))), split, how, 6)).encode()).hexdigest() + '.npz')
    if kept.exists():  # the slow part of a second try
        z = np.load(kept)
        P, G, on, inner = z['P'], z['G'], z['on'], z['inner']
    else:
        P, G, on, inner = shell(V, F, C, *how)
        kept.parent.mkdir(exist_ok=True)
        np.savez(kept, P=P, G=G, on=on, inner=inner)
    if g.get('trim'):  # a waistband that is missing: the edge is cut straight
        G, on = G[(P[G][:, :, 1] < g['trim']).all(1)], on
        P[:, 1] = np.where(P[:, 1] > g['trim'] - .004, g['trim'], P[:, 1])
        ix, inv = np.unique(G, return_inverse=True)
        P, on, inner, G = P[ix], on[ix], inner[ix], inv.reshape(-1, 3)
    if g.get('floor'):  # a hem that is cut to ribbons: shorter, and straight
        G = G[(P[G][:, :, 1] > g['floor']).all(1)]
        P[:, 1] = np.where(P[:, 1] < g['floor'] + .004, g['floor'], P[:, 1])
    # crumbs: a shred of lining that hangs on nothing
    _, part = connected_components(coo_matrix((np.ones(2 * len(G)), (np.r_[G[:, 0], G[:, 0]], np.r_[G[:, 1], G[:, 2]])), shape=(len(P),) * 2), directed=False)
    size = np.bincount(part[G[:, 0]], np.linalg.norm(np.cross(P[G[:, 1]] - P[G[:, 0]], P[G[:, 2]] - P[G[:, 0]]), axis=1) / 2, part.max() + 1)
    print(g['id'], 'pieces (cm2)', np.round(np.sort(size[size > 0])[::-1][:12] * 1e4).astype(int))
    G = G[size[part[G[:, 0]]] > g.get('crumb', .03 if g['slot'] == 'bottom' else .02 if g['kind'] == 'top' else .005) * size.max()]
    ix, inv = np.unique(G, return_inverse=True)
    P, on, inner, G = P[ix], on[ix], inner[ix], inv.reshape(-1, 3)
    lab = None
    if g['kind'] == 'top' and in_arm.any():
        lab = np.isin(on, g['sleeves']) if g.get('sleeves') else in_arm[np.unique(F)][cKDTree(V[np.unique(F)]).query(P)[1]]
    # ---- the cloth of the pictures
    high = dict(V=V, F=F, UV=UV, N=unit(N), M=M, C=C, mats=d['mats'])
    if g.get('plain'):  # an ornament of the source that is not wanted (a print, a patch): only the folds of the whole
        high = dict(V=P, F=G, UV=np.zeros((len(P), 2)), N=vnormals(fit_smooth(P, G, 8), G), M=np.zeros(len(G), int), C=on[G[:, 0]], mats=[dict(base=None, normal=None, factor=np.ones(3))])
    return finish(g, fig, P, G, on, inner, lab, high, out, t0, split, ramp, pit if g['kind'] == 'top' else None)


def finish(g, fig, P, G, on, inner, lab, high, out, t0, split=None, ramp=None, pit=None, hung=None):
    """One clean skin of cloth becomes the garment: light, unrolled, drawn, laid on the body, given its joints. `lab`: which points are sleeves."""
    n0 = len(G)
    if lab is not None:
        lab = patches(P, G, lab)
        rim = np.unique(G[(lab[G].sum(1) % 3) > 0])
        d_ = along(P, G, rim)
        sleeve_v, back = np.where(lab, S(0, g.get('soft', .10), d_), 0), np.where(lab, 0, d_.clip(0, .3))
    else:
        sleeve_v, back = np.zeros(len(P)), np.full(len(P), .3)
    tag = np.c_[sleeve_v, back, inner, np.where(P[:, 0] > 0, 1, 0)]
    if DEBUG:
        np.savez(out / f"{g['sex']}_{g['slot']}_{g['id']}_shell.npz", P=P, G=G, sleeve=sleeve_v)
    P, G, U, tag = thin(P, G, np.zeros((len(G), 3, 2)), tag, g.get('tris', 8000))
    comp = charts(P, G, (tag[:, 0] > 0)[G].mean(1) > .5, g['kind'] == 'legs' and not g.get('skirt'))
    P, G, U, tag = unroll(P, G, U, tag, comp, g.get('margin', .003))
    # a strip that was unrolled to a dot takes the colour of whatever lies beside it on the picture: above `dots` it gets that of the cloth beside it on the body
    area = np.linalg.norm(np.cross(P[G[:, 1]] - P[G[:, 0]], P[G[:, 2]] - P[G[:, 0]]), axis=1)
    a_, b_ = U[:, 1] - U[:, 0], U[:, 2] - U[:, 0]
    flat = np.abs(a_[:, 0] * b_[:, 1] - a_[:, 1] * b_[:, 0])
    dot = flat < .007 * area * np.median(flat[area > 0] / area[area > 0])
    dot &= P[G][:, :, 1].min(1) > g.get('dots', 9)
    if dot.any() and not dot.all():
        n_ = vnormals(P, G)
        k = cKDTree(np.c_[P, n_ * .02][G[~dot]].mean(1)).query(np.c_[P, n_ * .02][G[dot]].mean(1))[1]
        U = U.copy()
        U[dot] = U[~dot][k].mean(1, keepdims=True)
        print(g['id'], 'dots on the picture:', dot.sum(), 'triangles')
    sleeve = tag[:, 0]
    # two points that share a seam of the picture are one point of the cloth
    twin = np.unique(np.round(P / 1e-6).astype(np.int64), axis=0, return_inverse=True)[1].ravel()
    share = np.bincount(twin).astype(float)

    def sewn(X):
        return np.stack([np.bincount(twin, X[:, c]) / share for c in range(X.shape[1])], 1)[twin]
    # ---- pictures, in the pose the tailor drew
    ln = vnormals(P, G)
    maps = bake(dict(V=P, F=G, U=U, N=ln), high, size=g.get('px', 1024), reach=g.get('reach', .007), stitches=g.get('stitches', 1.))
    # which outer triangle lies over a point of the lining
    lin = tag[:, 2] > .5
    if lin.any():
        cover = G[~lin[G].any(1)]
        sheet = trimesh.Trimesh(P, cover, process=False)
        q, far, fi = trimesh.proximity.closest_point(sheet, P[lin])
        if (far > .014).any():  # no lining after all: nothing lies over it
            tag[np.where(lin)[0][far > .014], 2] = 0
            lin, q, fi = tag[:, 2] > .5, q[far <= .014], fi[far <= .014]
        under = cover[fi]
        under_w = np.nan_to_num(trimesh.triangles.points_to_barycentric(P[under], q), nan=1 / 3).clip(0, 1)
        under_w /= under_w.sum(1, keepdims=True)
    if split:
        g['side'] = np.where(tag[:, 3] > .5, 1, -1)
        P[:, 0] -= g['side'] * ramp(P[:, 1])  # and the legs stand again as he drew them
    if g['kind'] == 'top' and pit and g.get('back'):  # and the sleeves hang again as he drew them
        P[:, 0] -= np.where(sleeve > 0, np.sign(P[:, 0]), 0) * g.get('away', .22) * np.maximum(0, pit - P[:, 1])
    u1, u2 = U[:, 1] - U[:, 0], U[:, 2] - U[:, 0]
    ua = np.abs(u1[:, 0] * u2[:, 1] - u1[:, 1] * u2[:, 0])
    note = f' {n0} -> , {comp.max() + 1} charts, layout {ua.sum() / 2:.2f}, seen {maps["used"].mean():.2f}'
    # ---- on the body
    if g.get('sewn'):
        pass  # it hangs there already
    elif g['kind'] == 'top':
        P, moved = fit.top(fig, P, sleeve, g, [])
    else:
        P, moved = fit.legs(fig, P, g, [])
    side = np.where(sleeve > .3, np.sign(P[:, 0]), 0)
    if split:
        side = np.where(P[:, 1] < g['to'][1] - .03, g['side'], 0)
    e = fit.graph(P, G, side)
    stage = [('laid', P.copy())]
    ease = g.get('ease', .007) - .004 * (tag[:, 2] > .5)  # the inner side of a hem lies under the outer one

    def skin():
        """The room between cloth and skin: sleeves ask the arm, the body of a garment the trunk."""
        if g['kind'] != 'top':
            foot = fig.sw[:, [i for i, n_ in enumerate(fig.names) if 'Foot' in n_ or 'Toe' in n_]].sum(1)
            only = fig.part((fig.sarm < .3) & (foot < .5))
            return lambda p: fig.gap(p, only, None if g.get('skirt') else vnormals(p, G))
        torso, limb = fig.part(fig.sarm < .3), fig.part(fig.sarm > .3)
        s_, z_ = sleeve > .5, (sleeve < .05) & (tag[:, 1] > .05)

        def f(p):
            look = vnormals(p, G)
            (a, na), (b, nb), (c, nc) = fig.gap(p, torso, look), fig.gap(p, limb, look), fig.gap(p, None, look)
            return np.where(s_, b, np.where(z_, a, c)), np.where(s_[:, None], nb, np.where(z_[:, None], na, nc))
        return f
    if not g.get('sewn'):
        P = sewn(fit.push(P, e, skin(), ease))
    if g['kind'] == 'top':
        if hung:  # its weights were found with the arms away from the body
            W = fit.handed(*hung, P, sleeve > 0)
        else:
            W = fit.weights_top(fig, P, e, sleeve, tag[:, 1])
        if not hung:  # once more with the arms down, as they hang most of the time
            R = fit.rest(fig, P, W)
            fig.stand('idle')
            P = fit.put(fig, R, W)
        stage.append(('down', P.copy()))
        own, between = skin(), fit.Between(fig)

        def both(p):
            a, na = own(p)
            b, nb = between(p, sleeve)
            b = b + ease
            return np.minimum(a, b), np.where((b < a)[:, None], nb, na)
        P = sewn(fit.push(P, e, both, ease))
    else:
        W = fit.weights_legs(fig, P, e, g)
    if g.get('calm'):  # a bodice without the creases of the tailor's figure
        w = fit.S(g['calm'][0], g['calm'][0] + .08, P[:, 1])
        P = even(P, G, P, twin, .0005 + g['calm'][1] * w)
    P = sewn(fit.clear(fig, P, e, P[:, 1] > .14))
    if g.get('hug'):  # shoulders of a dress: with the arms down the straps lie on the skin again
        R = fit.rest(fig, P, W)
        fig.stand('idle')
        P = fit.put(fig, R, W)
        w = fit.S(g['hug'], g['hug'] + .06, P[:, 1])
        trunk = None if g.get('sleeveless') else fig.part(fig.sarm < .35)  # a wide shoulder lies on the arm too, a strap must not reach for it
        for _ in range(8):
            a, na = fig.gap(P, trunk, None)
            P = sewn(P + even(P, G, -na * (np.clip(a - ease, -.01, .05) * w * .5)[:, None], twin, np.full(len(P), .010)))
    if g.get('taut'):
        W = fit.taut(fig, P, e, W, sleeve, tag[:, 1], g.get('taut', .28))
    if g.get('sewn') or g.get('cuffs'):
        soft = pits(P, G, sleeve, twin)
        W = even(P, G, W, twin, .002 + .034 * soft)
    if g.get('cuffs'):  # a wide cuff hangs from the forearm: the hand turns inside it, the thumb never lifts it
        names = fig.names
        for side_ in ('Left', 'Right'):
            hand = [i for i, n_ in enumerate(names) if side_ + 'Hand' in n_]
            palm = W[:, fig.J(side_ + 'Hand')] * .25
            lost = W[:, hand].sum(1) - palm
            W[:, hand] = 0
            W[:, fig.J(side_ + 'Hand')] = palm
            W[:, fig.J(side_ + 'ForeArm')] += lost
    W = fit.four(sewn(W))
    ln = vnormals(P, G)
    # the inner side of hems and collars lies under the outer one, whatever the body does
    lin = tag[:, 2] > .5
    if lin.any():
        P[lin] = Pin = (P[under] * under_w[..., None]).sum(1) - (ln[under] * under_w[..., None]).sum(1) * .0028
        W[lin] = fit.four((W[under] * under_w[..., None]).sum(1))
        ln[lin] = -unit((ln[under] * under_w[..., None]).sum(1))
    if g.get('calm'):  # the lining of a smoothed bodice came out in front of the cloth here and there (sharp pale patches): it goes back under it
        _, na = fig.gap(P, None, None)
        look = np.cross(P[G[:, 1]] - P[G[:, 0]], P[G[:, 2]] - P[G[:, 0]])
        inward = (unit(look) * unit(na[G].sum(1))).sum(1) < 0
        only = np.setdiff1d(np.unique(G[inward]), np.unique(G[~inward]))  # never the edge, where the two meet
        only = only[P[only, 1] > g['calm'][0]]
        if len(only):
            q, far, fi = trimesh.proximity.closest_point(trimesh.Trimesh(P, G[~inward], process=False), P[only])
            near = far < .014
            P[only[near]] = q[near] - trimesh.Trimesh(P, G[~inward], process=False).face_normals[fi[near]] * .003
            print(g['id'], 'lining back under the cloth:', near.sum(), 'points')
    R, RN = fit.rest(fig, P, W, ln)
    if g.get('sewn'):  # jersey: the light flows over it, and no crease of the armpit stays a black tooth when the arm goes up
        RN = unit(even(R, G, RN, twin, .008 + .022 * soft))
    if g.get('flow'):  # fine cloth: no crease of the source stays a hard dark or bright spot
        RN = unit(even(R, G, RN, twin, np.full(len(P), g['flow'])))
        if g.get('skirt'):  # cloth under a bust looks at the floor, and the few points there make one dark spot of it: it never looks down further than this
            low = np.where((R[:, 1] > 1.2) & (R[:, 1] < 1.52), .14, 9.)
            RN = unit(even(R, G, unit(np.stack([RN[:, 0], np.where(RN[:, 1] < 0, -low * np.tanh(-RN[:, 1] / low), RN[:, 1]), RN[:, 2]], 1)), twin, np.where(low < 1, .03, .006)))
    if g.get('sewn') or g.get('flow'):
        xy = maps['normal'][..., :2]
        far = np.linalg.norm(xy, axis=-1, keepdims=True)
        most = g.get('relief', .24)
        xy = xy * (most * np.tanh(far / most) / np.maximum(far, 1e-6))
        maps['normal'] = np.concatenate([xy, np.sqrt(1 - (xy ** 2).sum(-1, keepdims=True))], -1)
    if DEBUG:
        stage += [('pushed', P.copy()), ('rest', R.copy())]
        np.savez(out / f"{g['sex']}_{g['slot']}_{g['id']}.npz", G=G, sleeve=sleeve, body=fig.mesh.vertices, bodyF=fig.mesh.faces, back=tag[:, 1], **dict(stage))
    # ---- the skin it covers
    fl = fit.covers(fig, P, G) | fit.under(fig, P, G[~lin[G].all(1)] if lin.any() else G, g.get('hide', .05))
    if g.get('long'):  # under a long skirt there are only feet
        c = fig.B.pos[fig.B.idx].mean(1)[:, 1]  # with the arms out: hands that hang beside the skirt are not under it
        fl |= (c < 1.0) & (c > P[:, 1].min() + g['long'])
    if g.get('closed'):  # a buttoned jacket with long sleeves: from beside the neck to the wrists nothing of the skin is ever seen
        q = fig.B.pos[fig.B.idx].mean(1)
        fl |= (np.abs(q[:, 0]) > g['closed'][0]) & (np.abs(q[:, 0]) < g['closed'][1]) & (q[:, 1] > 1.05) & (q[:, 1] < 1.655)  # the slope from shoulder to neck too, never the head: the ears are as wide
    look = dict(roughness=g.get('rough', .88))
    if g['slot'] == 'bottom' and not g.get('skirt'):
        look['hem'] = round(float(R[:, 1].min()) + .02, 3)
    name = f"{g['sex']}_{g['slot']}_{g['id']}"
    write(out / f'{name}.glb', g['sex'], name, R, G, U, RN, W, fl, look)
    jpg(out / f'{name}_normal.jpg', maps['normal'] * .5 + .5, 86)
    for colour, dye in g['dyes'].items():
        im = paint(maps, dye, g)
        jpg(out / f"{full(g, colour)}_base.jpg", im, 86)
    return f"{name}:{note} {len(G)} tri, hides {int(fl.sum())}, y {R[:, 1].min():.2f}-{R[:, 1].max():.2f}, {(out / f'{name}.glb').stat().st_size // 1024} KB, {time.time() - t0:.0f} s"


def paint(maps, dye, g):
    """The dye: one colour, or colours per piece, or the cloth's own picture; the soft shade of the folds on top."""
    own = maps['colour']
    size = own.shape[0]
    dye = dye if isinstance(dye, dict) else dict(all=dye)
    if dye.get('all'):
        col = np.tile(hexes(dye['all']), (size, size, 1))
        if dye.get('cloth'):  # the weave and the wash of the cloth itself, in another colour
            l = own @ GREY
            m = np.median(l[maps['used']])
            col = col * ((l / m) ** dye['cloth'])[..., None]
    else:
        col = own ** dye.get('gamma', 1) * dye.get('gain', 1)
        if 'sat' in dye:
            l = (col @ GREY)[..., None]
            col = l + (col - l) * dye['sat']
    piece = maps['piece']
    if dye.get('flat'):  # every piece in its own middle colour: prints and letters of the source are gone
        for k in np.unique(piece[~np.isnan(piece)]):
            m = piece == k
            col[m] = np.median(own[m], axis=0)
        inside = ~np.isnan(piece)
        near = cv2.distanceTransformWithLabels((~inside).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)[1]
        of = np.zeros((near.max() + 1, 3))
        of[near[inside]] = col[inside]
        col = np.where(inside[..., None], col, of[near])
    if dye.get('ramp'):  # another pair of colours: dark parts, light parts
        l = col @ GREY
        a, b = np.percentile(l[maps['used']], [3, 99])
        l = np.clip((l - a) / (b - a), 0, 1)[..., None]
        l = l * l * (3 - 2 * l)
        col = hexes(dye['ramp'][0]) * (1 - l) + hexes(dye['ramp'][1]) * l
    if dye.get('parts'):
        inside = ~np.isnan(piece)
        x, y = np.nan_to_num(maps['place'][..., 0], nan=9), np.nan_to_num(maps['place'][..., 1], nan=-9)
        which, colours = np.zeros((size, size), int), [None]

        def lay(parts):
            for pieces, c, *box in parts:  # box: only this near to the middle, above this height, below that one
                on = np.isin(piece, pieces)
                if box:
                    on &= (np.abs(x) < box[0]) & (y > (box[1] if len(box) > 1 else -9)) & (y < (box[2] if len(box) > 2 else 9))
                if c not in colours:
                    colours.append(c)
                which[on] = colours.index(c)
        lay(dye['parts'])
        # no crumbs of a piece that lies just under another one
        for k in range(1, len(colours)):
            n_, lab, stat, _ = cv2.connectedComponentsWithStats((which == k).astype(np.uint8), connectivity=8)
            which[np.isin(lab, [i for i in range(1, n_) if stat[i, 4] < 3e-4 * size * size])] = 0
        lay(dye.get('over', []))  # drawn on a part, and may cut it in two
        # an edge as clean as a seam; two pieces of one colour have none between them
        w = np.stack([cv2.GaussianBlur(((which == k) & inside).astype(np.float32), (0, 0), 2.2) for k in range(len(colours))], -1) + 1e-6
        w = (w / w.sum(-1, keepdims=True)) ** 5
        w /= w.sum(-1, keepdims=True)
        col = sum((col if c is None else hexes(c)) * w[..., k:k + 1] for k, c in enumerate(colours))
    if dye.get('print'):
        col = dye['print'](col, maps)
    # a breath of unevenness: cloth is never one number
    rng = np.random.default_rng(3)
    a = cv2.GaussianBlur(rng.normal(size=(size, size)).astype(np.float32), (0, 0), 1.1)
    b = cv2.GaussianBlur(rng.normal(size=(size, size)).astype(np.float32), (0, 0), 14)
    col = col * (1 + g.get('grain', .020) * a / a.std() + g.get('uneven', .012) * b / b.std())[..., None]
    # the shade was taken with the arms down: what lies under them may not stay black when they go up
    s = cv2.medianBlur(maps['shade'].astype(np.float32), 5)[..., None]
    low = g.get('low', .55)
    s = low + (1 - low) * np.clip(s, 0, 1)
    s = s ** g.get('depth', .45 if g['slot'] == 'bottom' else .8)
    warm = np.array([1., .96, .94])
    return col * (s + (1 - s) * .10 * warm)


def job(a):
    i, src, out = a
    g = GARMENTS[i]
    sys.path.insert(0, str(ROOT / 'tools/free-clothes'))
    try:
        return build(g, src, out)
    except Exception:
        import traceback
        return f"{g['sex']} {g['id']}: " + traceback.format_exc()


if __name__ == '__main__':
    src, out = Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve()
    out.mkdir(parents=True, exist_ok=True)
    want = re.compile(sys.argv[3] if len(sys.argv) > 3 else '.')
    todo = [(i, src, out) for i, g in enumerate(GARMENTS) if want.search(f"{g['sex']}_{g['slot']}_{g['id']}")]
    with ProcessPoolExecutor(int(os.environ.get("JOBS", 3)), max_tasks_per_child=1) as ex:
        for r in ex.map(job, todo):
            print(r, flush=True)
