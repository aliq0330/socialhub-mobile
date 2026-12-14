"""Five toe bones per foot (2026-12-14, owner: "ayak parmaklarına da iskelet ekle"). The MakeHuman rig has one ToeBase and one Toe_End per
foot, so the toes cannot move on their own. This adds LeftToe1..5 / RightToe1..5 (1 = big toe) as children of ToeBase, appended after
the 69 original joints, and moves the skin weight of the toes' vertices onto them (smooth across neighbouring toes). The clips have no
tracks for these bones yet, so they stay at rest and follow ToeBase; a future clip can bend them one by one."""
import numpy as np

# fractions of the toe row's width (medial to lateral): the big toe is wider than the others
EDGES = np.array([0.0, 0.30, 0.47, 0.64, 0.82, 1.0])


def smoothstep(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


def add_toes(sk, dense, Q):
    """sk: fitted Skeleton, dense: (n, joints) skin weights of the welded surface Q. Returns (sk, dense) with 10 more joints."""
    jp = sk.joint_positions()
    names, parents, where, cols = [], [], [], []
    dense = dense.copy()
    for side in ('Left', 'Right'):
        tb = sk.index[f'{side}ToeBase']
        ball = jp[tb]
        sgn = 1.0 if ball[0] >= 0 else -1.0
        wt = dense[:, tb]
        m = sgn * Q[:, 0]                                     # medial (small) to lateral (large)
        front = (wt > 0.15) & (Q[:, 2] > ball[2] - 0.005)
        lo, hi = np.percentile(m[front], [1, 99])
        edges = lo + (hi - lo) * EDGES
        centre = (edges[:-1] + edges[1:]) / 2
        sig = (edges[1:] - edges[:-1]) * 0.5
        share = np.exp(-0.5 * ((m[:, None] - centre[None]) / sig[None]) ** 2)
        share /= np.maximum(share.sum(1, keepdims=True), 1e-9)
        fade = smoothstep((Q[:, 2] - ball[2] + 0.004) / 0.012)
        new = (wt * fade)[:, None] * share
        dense[:, tb] = wt - new.sum(1)
        for k in range(5):
            names.append(f'{side}Toe{k + 1}')
            parents.append(f'{side}ToeBase')
            where.append(np.array([sgn * centre[k], ball[1], ball[2]]))
            cols.append(new[:, k])
    sk.append_joints(names, parents)
    pos = np.vstack([jp, np.array(where)])
    sk.set_world_positions(pos)
    return sk, np.hstack([dense, np.array(cols).T])
