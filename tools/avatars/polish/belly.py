"""The belly does not go with the legs: skin, trousers and tops.

  [CLOTHES=folder] python3 tools/avatars/polish/belly.py [--look] [name part]          needs numpy, scipy; writes asset.extras.belly: once for every file

The bodies came out of the auto-rigger with a say of the thighs up to the navel, and every garment took its weights from that skin. A thigh that goes up
turns what lies above the hip joint backwards: in a run the belly caved in, shirt and all, and stood off again below (seen by the owner, 2026-12-29).
Above the joint the legs now have less with every centimetre and nothing from SPAN on, what they lose goes to the hips; below the joint nothing changes.
Skin and cloth get the same treatment, so what lay over the skin still does.
"""
import os
import re
import sys
from pathlib import Path

import numpy as np
from scipy.sparse import coo_matrix, diags

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'heads'))
from geo import diffuse  # noqa: E402
from smooth import Glb  # noqa: E402

A = Path(__file__).resolve().parents[3] / 'assets/avatars'
CLOTHES = Path(os.environ.get('CLOTHES', A / 'clothes'))  # another folder: garments that are not registered yet
SPAN = .14  # so far above the hip joint a thigh has no say at all (body file units, 1.9 = the whole body)
# (at the height of the joint; the limit opens to 1 within so much below it): a top hangs a little freer than the skin, what is worn under it follows (`tuck.ts`)
SKIN, TOP = (.50, .10), (.46, .13)


EVEN = 12  # rounds
WIDE = .035


def ramp(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


def most(y, joint, kind):
    at, below = kind
    up = at * (1 - ramp((y - joint) / SPAN))
    return np.where(y > joint, up, at + (1 - at) * ramp((joint - y) / below))


def joints(sex):
    g = Glb(A / f'{sex}.glb')
    s = g.doc['skins'][0]
    B = g.view(s['inverseBindMatrices']).astype(float).reshape(-1, 4, 4).transpose(0, 2, 1)
    return {g.doc['nodes'][j]['name'].split(':')[-1]: np.linalg.inv(b)[:3, 3] for j, b in zip(s['joints'], B)}


def calm(P, F, J, W, names, joint, kind):
    """New joints and weights, four a point. The cut is evened out over the cloth, points that lie on a seam of the picture stay one."""
    n, k = len(P), len(names)
    legs = [i for i, x in enumerate(names) if x.endswith('Leg')]
    M = np.zeros((n, k))
    for c in range(4):
        np.add.at(M, (np.arange(n), J[:, c]), W[:, c])
    _, twin = np.unique(np.round(P, 5), axis=0, return_inverse=True)
    twin = twin.ravel()
    m = twin.max() + 1
    X = np.stack([np.bincount(twin, M[:, c], m) for c in range(k)], 1) / np.bincount(twin, minlength=m)[:, None]
    y = np.bincount(twin, P[:, 1], m) / np.bincount(twin, minlength=m)
    has = X[:, legs].sum(1)
    top = most(y, joint, kind)
    cut = has > top + 1e-3
    if not cut.any():
        return J, W, 0
    X[:, legs] *= np.where(cut, top / np.maximum(has, 1e-9), 1)[:, None]
    X[:, names.index('Hips')] += np.where(cut, has - top, 0)
    T = twin[F]
    e = np.unique(np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1), axis=0)
    A = coo_matrix((np.ones(2 * len(e)), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(m, m)).tocsr()
    A = diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A
    near = cut.astype(float)
    for _ in range(6):
        near = np.maximum(near, A @ near)
    for _ in range(EVEN):
        X += near[:, None] * .6 * (A @ X - X)
    # and from bone to bone of the trunk the cloth runs over within a hand's breadth (the skin's own weights jump within a centimetre: a tooth in every bend)
    V = np.stack([np.bincount(twin, P[:, c], m) for c in range(3)], 1) / np.bincount(twin, minlength=m)[:, None]
    T = T[(T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 2] != T[:, 0])]
    trunk = (1 - ramp((y - joint - .20) / .12)) * ramp((y - joint + .22) / .10)
    X = diffuse(V, T, X, .001 + WIDE * trunk)
    X = X.clip(0) / X.clip(0).sum(1, keepdims=True)
    near = np.maximum(near, trunk)
    # A phone takes four joints a point. Where both thighs, the hips and two of the spine had a say, now one and now another was thrown away: a tooth in
    # the belly. Where the thighs begin the spine speaks with one voice, and what is thrown away has faded to nothing before.
    k_ = (1 - ramp((y - joint - SPAN) / .08))[:, None]
    high = [names.index('Spine1'), names.index('Spine2')]
    X[:, names.index('Spine')] += (X[:, high] * k_).sum(1)
    X[:, high] *= 1 - k_
    J2 = np.argsort(-X, 1)[:, :5]
    W2 = np.take_along_axis(X, J2, 1)
    J2, W2 = J2[:, :4], W2[:, :4] - W2[:, 4:]
    W2 /= W2.sum(1, keepdims=True)
    on = near[twin] > .02
    J, W = J.copy(), W.copy()
    J[on], W[on] = J2[twin][on], W2[twin][on]
    return J, W, int(cut.sum())


def run(look, part):
    H = {s: joints(s) for s in ('male', 'female')}
    files = [A / f'{s}.glb' for s in H] + sorted((A / 'bodies').glob('*.glb')) + sorted(CLOTHES.glob('*_top_*.glb')) + sorted(CLOTHES.glob('*_bottom_*.glb'))
    for path in files:
        if part and not re.search(part, f'{path.parent.name}/{path.name}'):
            continue
        g = Glb(path)
        if g.doc['asset'].get('extras', {}).get('belly'):
            continue
        joint = H[path.stem.split('_')[0]]['LeftUpLeg'][1]
        names = [g.doc['nodes'][j]['name'].split(':')[-1] for j in g.doc['skins'][0]['joints']]
        n, seen = 0, set()
        for m in g.doc['meshes']:
            for p in m['primitives']:
                a = p['attributes']
                if a['WEIGHTS_0'] in seen:
                    continue
                seen.add(a['WEIGHTS_0'])
                F = g.view(p['indices'])[:, 0].astype(int).reshape(-1, 3)
                P, J, Q = g.view(a['POSITION']).astype(float), g.view(a['JOINTS_0']), g.view(a['WEIGHTS_0'])
                one = {5126: 1., 5123: 65535., 5121: 255.}[g.doc['accessors'][a['WEIGHTS_0']]['componentType']]
                W = Q.astype(float) / one
                W /= W.sum(1, keepdims=True)
                J2, W2, k = calm(P, F, J.astype(int), W, names, joint, TOP if '_top_' in path.name else SKIN)
                n += k
                if k and not look:
                    q = W2 * one
                    if one > 1:
                        q = np.floor(q + .5)
                        q[np.arange(len(q)), q.argmax(1)] += one - q.sum(1)
                    J[:], Q[:] = J2, q
        print(f'{f'{path.parent.name}/{path.name}':44} {n:6} points')
        if not look:
            g.doc['asset'].setdefault('extras', {})['belly'] = 1
            g.save(path)


if __name__ == '__main__':
    rest = [a for a in sys.argv[1:] if not a.startswith('--')]
    run('--look' in sys.argv, rest[0] if rest else '')
