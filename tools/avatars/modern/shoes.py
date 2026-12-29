"""Sneakers from a scan of one shoe: laid along the foot, cut down to a phone's size, folds and seams baked, the other foot is its mirror image.

  python3 tools/avatars/modern/shoes.py <folder of the downloaded sources> <folder to write>
"""
import sys
from pathlib import Path

import numpy as np

import fit
from bake import bake, charts, jpg, thin, unroll, write
from build import paint
from common import vnormals
from fit import S, unit
from source import load
from wardrobe import SHOES, full


def laid(V):
    """Toe towards +z, sole on the ground, 1 long."""
    V = V - V.mean(0)
    flat = V[V[:, 1] < np.percentile(V[:, 1], 25)][:, [0, 2]]
    w, e = np.linalg.eigh(np.cov(flat.T))
    d = e[:, 1]
    along = V[:, [0, 2]] @ d
    hi = V[:, 1] > np.percentile(V[:, 1], 92)  # the heel tab and the tongue are the highest, they lie behind the middle
    if along[hi].mean() > (along.min() + along.max()) / 2:
        d = -d
    r = np.array([[d[1], 0, -d[0]], [0, 1, 0], [d[0], 0, d[1]]])
    V = V @ r.T
    size = np.ptp(V[:, 2])
    return (V - [(V[:, 0].min() + V[:, 0].max()) / 2, V[:, 1].min(), V[:, 2].min()]) / size, r


def build(g, src, out):
    d = load(src / g['src'])
    V, r = laid(d['V'].astype(float))
    N = unit(d['N'].astype(float) @ r.T)
    F = d['F']
    P, G, U, tag = thin(V, F, np.zeros((len(F), 3, 2)), np.zeros((len(V), 4)), g['tris'] // 2)
    comp = charts(P, G, np.zeros(len(G), bool), False)
    P, G, U, tag = unroll(P, G, U, tag, comp, .003)
    k = .3  # baked at its true size, so the reach of the rays means what it means for cloth
    maps = bake(dict(V=P * k, F=G, U=U, N=vnormals(P, G)), dict(V=V * k, F=F, UV=d['UV'], N=N, M=d['M'], C=np.zeros(len(F), int), mats=d['mats']), size=1024, reach=.006)
    fig = fit.Figure(g['sex'])
    fig.stand(None)
    jp, body, bw = fig.B.jp, fig.p, fig.W
    verts, faces, uvs, W = [], [], [], []
    J = fig.J
    for side, sg in (('Left', 1), ('Right', -1)):
        toe = bw[:, [J(side + 'Foot'), J(side + 'ToeBase')]].sum(1) > .6
        f = body[toe]
        f = f[f[:, 1] < jp[side + 'Foot'][1] + .01]
        c, q = f.mean(0), f[:, [0, 2]] - f[:, [0, 2]].mean(0)
        e = np.linalg.eigh(np.cov(q.T))[1][:, 1]
        e = e * np.sign(e[1])
        t = q @ e
        long = np.ptp(t) * g['long']
        p = P * [long * g['wide'], long * g['high'], long]
        p[:, 1] = np.where(p[:, 1] < g['sole'], p[:, 1] * g['thin'], p[:, 1] - g['sole'] * (1 - g['thin']))
        p[:, 0] *= sg * g.get('foot', 1)
        p[:, 2] += t.min() - (long - np.ptp(t)) * .74
        mid = f[:, [0, 2]].mean(0) + e * 0
        x = np.array([e[1], -e[0]])
        n0 = sum(len(v) for v in verts)
        world = np.c_[p[:, [0]] * x[0] + p[:, [2]] * e[0] + mid[0], p[:, 1] + f[:, 1].min() - g.get('under', .006), p[:, [0]] * x[1] + p[:, [2]] * e[1] + mid[1]]
        # the opening goes round the ankle
        ball = (jp[side + 'ToeBase'][[0, 2]] - mid) @ e
        w = np.zeros((len(p), fig.n))
        b = S(ball - .03, ball + .05, p[:, 2])
        w[:, J(side + 'ToeBase')] = b * .85
        ankle = jp[side + 'Foot'][1]
        up = S(ankle - .01, ankle + .09, world[:, 1]) * .5
        w[:, J(side + 'Leg')] = up
        w[:, J(side + 'Foot')] = 1 - w[:, J(side + 'ToeBase')] - up
        verts.append(world)
        flip = sg * g.get('foot', 1) < 0
        faces.append((G[:, ::-1] if flip else G) + n0)
        uvs.append(U[:, ::-1] if flip else U)
        W.append(w)
    P2, G2, U2, W = np.concatenate(verts), np.concatenate(faces), np.concatenate(uvs), np.concatenate(W)
    top = min(np.percentile(v[:, 1], 88) for v in verts)
    foot = bw[:, [i for i, n in enumerate(fig.names) if n.endswith(('Foot', 'ToeBase', 'Leg', 'Toe_End'))]].sum(1) > .5
    hide = ((body[:, 1] < top - g.get('gap', .008)) & foot)[fig.B.idx].all(1)
    name = full(g, g['id'])
    write(out / f'{name}.glb', g['sex'], name, P2, G2, U2, vnormals(P2, G2), fit.four(W), hide, dict(roughness=.75))
    jpg(out / f'{name}_normal.jpg', maps['normal'] * .5 + .5, 86)
    for colour, dye in g['dyes'].items():
        jpg(out / f'{full(g, colour)}_base.jpg', paint(maps, dye, g), 86)
    print(name, len(G2), 'tri', 'top', round(top, 3), 'ankle', round(ankle, 3), 'hides', int(hide.sum()), 'long', round(long, 3))


if __name__ == '__main__':
    for g in SHOES:
        build(g, Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve())
