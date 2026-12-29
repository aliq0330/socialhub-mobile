"""No hole in the skin beside a garment: small islands of hidden skin that no cloth covers are shown again.

  [CLOTHES=folder] python3 tools/avatars/polish/holes.py [--look]          needs numpy, scipy, trimesh, embreex

A garment names the triangles of the body it hides (`extras.hidesBodyTriangles`). A few of them could lie away from the cloth (the bend of an elbow beside a
short sleeve): there one saw through the arm. A group of up to SMALL hidden triangles stays hidden only when cloth lies over it.
And the other way round: skin that was left visible deep inside a closed top (the armpits) came through the sleeve when an arm went forward. Everything that
can be reached from the chest without coming within EDGE of neck, cuffs or hem is hidden.
"""
import base64
import os
import sys
from pathlib import Path

import numpy as np
import trimesh
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'heads'))
from smooth import Glb  # noqa: E402

A = Path(__file__).resolve().parents[3] / 'assets/avatars'
CLOTHES = Path(os.environ.get('CLOTHES', A / 'clothes'))  # another folder: garments that are not registered yet
SMALL = 60
EDGE = .045


def body(sex):
    g = Glb(A / f'{sex}.glb')
    pr = g.doc['meshes'][0]['primitives'][0]
    P, F = g.view(pr['attributes']['POSITION']).astype(float), g.view(pr['indices'])[:, 0].astype(int).reshape(-1, 3)
    _, inv = np.unique(np.round(P, 5), axis=0, return_inverse=True)
    T = inv.ravel()[F]
    e = np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1)
    f = np.tile(np.arange(len(F)), 3)
    o = np.lexsort((e[:, 1], e[:, 0]))
    e, f = e[o], f[o]
    same = (e[1:] == e[:-1]).all(1)
    pairs = np.stack([f[1:][same], f[:-1][same]])
    n = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
    n /= np.maximum(np.linalg.norm(n, axis=1), 1e-12)[:, None]
    return P[F].mean(1), n, pairs, len(F)


def inside(P, F, c, pairs, count):
    """The triangles of the body that lie inside a closed top, or None where it is open in front."""
    _, t = np.unique(np.round(P, 5), axis=0, return_inverse=True)
    t = t.ravel()
    T = t[F]
    T = T[(T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 2] != T[:, 0])]
    e, k = np.unique(np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1), axis=0, return_counts=True)
    e = e[k == 1]
    if not len(e):
        return None
    m = t.max() + 1
    X = np.zeros((m, 3))
    X[t] = P
    _, lab = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(m, m)), directed=False)
    size = np.bincount(lab[e[:, 0]], np.linalg.norm(X[e[:, 0]] - X[e[:, 1]], axis=1), minlength=lab.max() + 1)
    rim = np.concatenate([X[e[size[lab[e[:, 0]]] > .15]].reshape(-1, 3), X[e[size[lab[e[:, 0]]] > .15]].mean(1)])
    if not len(rim):
        return None
    ok = cKDTree(rim).query(c)[0] > EDGE
    # a hem stands off the body: there its height counts, all round
    low = rim[(rim[:, 1] < 1.25) & (np.abs(rim[:, 0]) < .3)]
    if len(low):
        way = lambda a: np.stack([a[:, 0], a[:, 2] + .02], 1) / np.maximum(np.hypot(a[:, 0], a[:, 2] + .02), 1e-6)[:, None]
        ok &= np.abs(c[:, 1] - low[cKDTree(way(low)).query(way(c))[1], 1]) > EDGE
    k = ok[pairs].all(0)
    _, lab = connected_components(coo_matrix((np.ones(k.sum()), pairs[:, k]), shape=(count, count)), directed=False)
    start = np.argmin(np.linalg.norm(c - [0, 1.36, .11], axis=1))
    on = lab == lab[start]
    if not ok[start] or (np.abs(c[on, 0]) > np.abs(P[:, 0]).max()).any() or (c[on, 1] < P[:, 1].min()).any() or (c[on, 1] > min(1.62, P[:, 1].max())).any():
        return None
    return on


def run(look):
    B = {s: body(s) for s in ('male', 'female')}
    changed = 0
    for path in sorted(CLOTHES.glob('*.glb')):
        g = Glb(path)
        holders = [x['extras'] for x in (*g.doc['meshes'], *g.doc['nodes']) if 'hidesBodyTriangles' in x.get('extras', {})]
        if not holders:
            continue
        c, n, pairs, count = B[path.name.split('_')[0]]
        h = holders[0]['hidesBodyTriangles']
        bits = np.unpackbits(np.frombuffer(base64.b64decode(h['mask']), 'u1'), bitorder='little')[:count].astype(bool)
        k = bits[pairs].all(0)
        _, lab = connected_components(coo_matrix((np.ones(k.sum()), pairs[:, k]), shape=(count, count)), directed=False)
        size = np.bincount(lab[bits], minlength=lab.max() + 1)
        few = np.where(bits & (size[lab] <= SMALL))[0]
        P = np.concatenate([g.view(p['attributes']['POSITION']).astype(float) for m in g.doc['meshes'] for p in m['primitives']])
        F, at = [], 0
        for m in g.doc['meshes']:
            for p in m['primitives']:
                F.append(g.view(p['indices'])[:, 0].astype(int).reshape(-1, 3) + at)
                at += g.doc['accessors'][p['attributes']['POSITION']]['count']
        cloth = trimesh.Trimesh(P, np.concatenate(F), process=False)
        over = np.zeros(len(few), bool)
        hit = (np.zeros((0, 3)), np.zeros(0, int)) if not len(few) else cloth.ray.intersects_location(c[few] - n[few] * .012, n[few], multiple_hits=False)
        d = np.linalg.norm(hit[0] - c[few][hit[1]], axis=1)
        over[hit[1]] = d < .05
        gone = []
        for i in np.unique(lab[few]):
            m = lab[few] == i
            if over[m].mean() < .7:
                gone.extend(few[m])
        deep = inside(P, cloth.faces, c, pairs, count) if '_top_' in path.name else None
        more = 0 if deep is None else int((deep & ~bits).sum())
        if not gone and not more:
            continue
        changed += 1
        print(f'{path.name:42}{len(gone):5} shown again {more:5} hidden')
        if look:
            continue
        bits[gone] = False
        if more:
            bits |= deep
        new = base64.b64encode(np.packbits(bits, bitorder='little').tobytes()).decode()
        for x in holders:
            x['hidesBodyTriangles']['mask'] = new
        g.save(path)
    print(changed, 'garments')


if __name__ == '__main__':
    run('--look' in sys.argv)
