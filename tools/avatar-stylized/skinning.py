"""Skin weights and joint places for a stylized body, from the MakeHuman base registered onto it (rig.register).

The weights come from the closest point of the registered MakeHuman surface, then are smoothed a little over the stylized
mesh. Bones the stylized body has no use for are folded into their parent: the face bones (jaw, eyes) into Head, so the
painted face never tears. The MakeHuman finger weights are folded into the hand too, and the new hands' own finger weights
(hands.py) then share out the hand's weight over the finger bones."""
import numpy as np
import scipy.sparse as sp

from rig import dense_weights, top4
from texture import Surface

FOLD_INTO = {
    'HeadTop_End': 'Head', 'Jaw': 'Head', 'LeftEye': 'Head', 'RightEye': 'Head',
    'LeftToe_End': 'LeftToeBase', 'RightToe_End': 'RightToeBase', 'WeaponR': 'RightHand',
}


def fold_map(names):
    """Joint index -> the joint its weight goes to."""
    idx = {n: k for k, n in enumerate(names)}
    out = np.arange(len(names))
    for k, n in enumerate(names):
        if n in FOLD_INTO:
            out[k] = idx[FOLD_INTO[n]]
        for side in ('Left', 'Right'):
            if n.startswith(f'{side}Hand') and n != f'{side}Hand':
                out[k] = idx[f'{side}Hand']
    return out


def adjacency(n, tri):
    i = np.concatenate([tri[:, 0], tri[:, 1], tri[:, 2], tri[:, 1], tri[:, 2], tri[:, 0]])
    j = np.concatenate([tri[:, 1], tri[:, 2], tri[:, 0], tri[:, 0], tri[:, 1], tri[:, 2]])
    a = sp.coo_matrix((np.ones(len(i)), (i, j)), shape=(n, n)).tocsr()
    a.data[:] = 1.0
    return a


def transfer_weights(pos, tri, reg, reg_tri, joints, weights, names, smooth=4, hand_weights=None):
    """Per-vertex dense weights (n x joints) for the stylized mesh (pos, tri), from the registered MakeHuman mesh.
    hand_weights (n x joints, zero rows off the hands): the new hands' own finger weights (hands.finger_weights); on those
    vertices the hand's share of the transferred weight is spread over the hand and finger bones by them."""
    nj = len(names)
    dense = dense_weights(joints, weights, nj)
    fold = fold_map(names)
    folded = np.zeros_like(dense)
    for k in range(nj):
        folded[:, fold[k]] += dense[:, k]
    surf = Surface(reg, np.zeros((len(reg), 2)), reg_tri)
    t, b, _ = surf.closest(pos)
    w = (folded[reg_tri[t]] * b[..., None]).sum(1)
    # a light smoothing over the stylized surface: hides the seams of the closest-point lookup
    a = adjacency(len(pos), tri)
    deg = np.asarray(a.sum(1)).ravel()
    for _ in range(smooth):
        w = 0.5 * w + 0.5 * (a @ w) / deg[:, None]
    w = np.maximum(w, 0)
    w = w / w.sum(1, keepdims=True)
    if hand_weights is not None:
        idx = {n: k for k, n in enumerate(names)}
        for side in ('Left', 'Right'):
            cols = [k for k, n in enumerate(names) if n.startswith(f'{side}Hand')]
            hw = hand_weights[:, cols]
            on = hw.sum(1) > 0.5
            share = w[on, idx[f'{side}Hand']].copy()
            w[np.ix_(np.nonzero(on)[0], cols)] = 0.0
            w[np.ix_(np.nonzero(on)[0], cols)] = share[:, None] * hw[on] / hw[on].sum(1, keepdims=True)
    return w


def limit4(dense, min_weight=0.01):
    """Top four influences per vertex, tiny ones dropped, renormalised."""
    j, w = top4(dense)
    w = np.where(w < min_weight, 0, w)
    w = w / w.sum(1, keepdims=True)
    j = np.where(w > 0, j, 0)
    return j.astype(np.uint16), w.astype(np.float32)
