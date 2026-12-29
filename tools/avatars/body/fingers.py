"""Fingers bend as fingers do: every clip, every frame, both avatars.

  python3 tools/avatars/body/fingers.py            the report: how far any joint leaves what a hand can do
  python3 tools/avatars/body/fingers.py --fix      lays the tracks that do so right again
  ... --file pairs | staff                         the same for the movements for two and for who works in a venue

The two skeletons came from an automatic rigger with their finger joints turned at random, and one set of clips plays on both: on the woman the middle joint of
the index finger went 43 degrees sideways and turned 38 degrees about itself. `hands.py` gives both the same finger turns; here the clips follow (those that
were made on the woman's old joints), and what is left outside the limits is led back: the two outer joints of a finger only bend, the first one also spreads
a little, nothing turns about itself, a fist closes the thumb over the fingers, and the little finger goes with the ring finger. New clips (`tools/avatars/build_clips.py`) go through `--fix` once more.
"""
import argparse
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import hands as H  # noqa: E402
from smooth import Glb  # noqa: E402

# the clips of the games on these two bodies have no finger tracks; the children of Körebe and Hangisi Sahte? are models of their own
# how far a joint goes, degrees: back, in; the first joint of a finger also spreads (to either side); nothing turns about itself
LIMIT = {'finger1': (-18, 85), 'finger2': (-2, 100), 'finger3': (-4, 70), 'thumb2': (-12, 50), 'thumb3': (-12, 65)}
SPREAD = 10
# a fist closes the thumb over the fingers (the clips left it standing off): from this much bend of the middle finger, its two joints together, to that much
FIST = (95, 150)
CLOSED = {'thumb1': (58, -6, -10), 'thumb2': 32, 'thumb3': 42}  # the root rolls into the palm, the other two bend
THUMB = 34  # the root of the thumb: a saddle, any way up to here
# the axes the clips bend about (along the hand, its back, to the thumb; of a left hand), read off all of them: 99 % of what the fingers do is about this one axis
MADE = {'finger': (-.10, .10, -.99), 'thumb2': (.23, .97, -.05), 'thumb3': (.06, .95, .30)}


def mat(q):
    q = q / np.linalg.norm(q, axis=-1, keepdims=True)
    x, y, z, w = np.moveaxis(q, -1, 0)
    return np.stack([np.stack([1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], -1), np.stack([2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], -1),
                     np.stack([2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)], -1)], -2)


def quat(M):
    from scipy.spatial.transform import Rotation
    q = Rotation.from_matrix(M).as_quat()
    for i in range(1, len(q)):
        if q[i] @ q[i - 1] < 0:
            q[i] = -q[i]
    return q


def rig(path):
    """World turns at rest, own turns, parents, by name, and the frame of each flat hand (along, back, to the thumb)."""
    g = Glb(path)
    M, parent = H.joints_of(g.doc)
    names = [n['name'].split(':')[-1] for n in g.doc['nodes']]
    W = {}
    for i, n in enumerate(names):
        u, _, v = np.linalg.svd(M[i][:3, :3])
        W[n] = u @ v
    own = {n: mat(np.array(g.doc['nodes'][i].get('rotation', (0, 0, 0, 1)), float)) for i, n in enumerate(names)}
    hand = {}
    for s in ('Left', 'Right'):
        d = M[names.index(s + 'HandMiddle1')][:3, 3] - M[names.index(s + 'Hand')][:3, 3]
        F = H.frame(H.unit(d[None])[0], np.array([0, 1., 0]))
        if F[2][2] < 0:  # to the thumb: the thumbs of a T pose look to the front
            F[2] = -F[2]
        hand[s] = F
    return dict(W=W, own=own, at={n: M[i][:3, 3] for i, n in enumerate(names)}, up={names[c]: names[p] for c, p in parent.items()}, hand=hand)


def thumb_axis(sex):
    """The axis a thumb of the new hand bends about: across it, level with its nail."""
    jw = rig(H.A / f'{sex}.glb')['at']
    Q, quads, W, names, new, nail = H.shape(sex, jw)
    q = quads[nail]
    q = Q[q[W[q][:, :, names.index('LeftHandThumb3')].mean(1) > .5]]
    up = H.unit(np.cross(q[:, 2] - q[:, 0], q[:, 3] - q[:, 1]).sum(0)[None])[0]
    along = H.unit((new['LeftHandThumb4'] - new['LeftHandThumb3'])[None])[0]
    h = H.unit(np.cross(up, along)[None])[0]
    F = rig(H.A / f'{sex}.glb')['hand']['Left']
    tip = np.cross(h, along) @ -F[2]  # bending in takes the tip to the fingers
    return F @ (h if tip > 0 else -h)


def kind(n):
    return ('thumb' if 'Thumb' in n else 'finger') + n[-1]


def soft(x, lo, hi):
    """Held inside the limits, the last fifth of the way softly."""
    m, h = (lo + hi) / 2, (hi - lo) / 2
    y = (x - m) / h
    k = np.abs(y)
    return m + h * np.sign(y) * np.where(k < .8, k, .8 + .2 * np.tanh((k - .8) / .2))


def turned(axis, deg):
    from scipy.spatial.transform import Rotation
    axis = np.asarray(axis, float)
    return Rotation.from_rotvec(np.outer(np.radians(deg), axis / np.linalg.norm(axis))).as_matrix()


def amount(L, axis):
    """The part of a turn that is about this axis, degrees, and what is left of it."""
    axis = np.asarray(axis, float) / np.linalg.norm(axis)
    q = quat(L)
    a = (np.degrees(2 * np.arctan2(q[:, :3] @ axis, q[:, 3])) + 180) % 360 - 180
    return a, L @ np.swapaxes(turned(axis, a), 1, 2)


def lay(L, n, thumb, laid=False):
    """One track in the frame of a left hand: as a hand does it, and how far it was from that."""
    from scipy.spatial.transform import Rotation
    k = kind(n)
    if k == 'thumb1':
        v = Rotation.from_matrix(L).as_rotvec(degrees=True)
        size = np.linalg.norm(v, axis=1)
        to = np.where(size > THUMB * .8, soft(size, -THUMB, THUMB), size)
        v = v * (to / np.maximum(size, 1e-6))[:, None]
        return Rotation.from_rotvec(v, degrees=True).as_matrix(), np.maximum(size - (62 if laid else THUMB), 0).max(), size
    fan = np.radians(0 if 'thumb' in k else H.FAN[n.split('Hand')[1][:-1]])
    own = thumb if 'thumb' in k else (-np.sin(fan), 0, -np.cos(fan))  # square to the finger itself
    a, rest = amount(L, own if laid else MADE.get(k, MADE['finger']))
    lo, hi = LIMIT[k]
    out = np.maximum(np.maximum(lo - a, a - hi), 0)
    if 'thumb' in k:
        return turned(thumb, soft(a, lo, hi)), out.max(), a
    M = turned(own, soft(a, lo, hi))
    away = Rotation.from_matrix(rest).as_rotvec(degrees=True)
    if k == 'finger1':
        M = turned((0, 1, 0), soft(away[:, 1], -SPREAD, SPREAD)) @ M
        out = np.maximum(out, np.abs(away[:, 1]) - SPREAD)
    lost = np.linalg.norm(away * ([1, 0, 1] if k == 'finger1' else [1, 1, 1]), axis=1)
    return M, max(out.max(), lost.max() - 6), a


def close(L, n, thumb, share):
    """The thumb on its way to a closed fist."""
    from scipy.spatial.transform import Rotation, Slerp
    to = CLOSED[kind(n)]
    to = Rotation.from_rotvec(to, degrees=True) if isinstance(to, tuple) else Rotation.from_matrix(turned(thumb, [to])[0])
    out = L.copy()
    for i in np.where(share > 0)[0]:
        out[i] = Slerp([0, 1], Rotation.from_matrix(np.stack([L[i], to.as_matrix()])))(share[i]).as_matrix()
    return out


def finger(n):
    return 'Hand' in n and not n.endswith('Hand')


def little(g, an, names, tracks, bends, r):
    """The little finger has no tracks in any source (it stood off every fist): it goes with the ring finger."""
    doc = g.doc
    fan = np.radians(H.FAN['Pinky'])
    for n in [x for x in tracks if 'Ring' in x]:
        to = n.replace('Ring', 'Pinky')
        if to in tracks:
            continue
        acc, _, scale, _, F, _, _ = tracks[n]
        k = kind(n)
        W = r['W'][r['up'][to]]
        L = turned((-np.sin(fan), 0, -np.cos(fan)), soft(bends[n][1] * 1.04, *LIMIT[k]))
        q = quat(W.T @ F.T @ L @ F @ W @ r['own'][to])
        q = (np.round(q * scale) if scale > 1 else q).astype({1.: '<f4', 32767.: '<i2', 127.: 'i1'}[scale])
        g.bin.extend(b'\0' * (-len(g.bin) % 4))
        doc['bufferViews'].append({'buffer': 0, 'byteOffset': len(g.bin), 'byteLength': q.nbytes})
        g.bin.extend(q.tobytes())
        a = {x: y for x, y in doc['accessors'][acc].items() if x in ('componentType', 'normalized', 'type', 'count')}
        doc['accessors'].append({**a, 'bufferView': len(doc['bufferViews']) - 1})
        ch = next(c for c in an['channels'] if names[c['target']['node']] == n and c['target']['path'] == 'rotation')
        an['samplers'].append({**an['samplers'][ch['sampler']], 'output': len(doc['accessors']) - 1})
        an['channels'].append({'sampler': len(an['samplers']) - 1, 'target': {'node': names.index(to), 'path': 'rotation'}})


def run(name, fix, first):
    new, girl = rig(H.A / 'male.glb'), rig(H.A / 'female.glb')
    old = None
    if first:  # the joints of the woman before 2026-12-28, for the clips that were made on them
        with tempfile.NamedTemporaryFile(suffix='.glb') as t:
            t.write(subprocess.run(['git', 'show', f'{OLD}:assets/avatars/female.glb'], capture_output=True, cwd=H.ROOT, check=True).stdout)
            t.flush()
            old = rig(Path(t.name))
    worst = {}
    thumb = thumb_axis('male')
    path = H.A / f'{name}.glb'
    g = Glb(path)
    names = [n.get('name', '').split(':')[-1] for n in g.doc['nodes']]
    done = g.doc['asset'].setdefault('extras', {})
    if fix and done.get('fingers'):
        raise SystemExit(f'{name}.glb has been through this already')
    seen = set()
    for an in g.doc['animations']:
        hers = an['name'] in HERS or an['name'].endswith('.f')
        r = girl if hers else new
        tracks, bends = {}, {}
        for c in an['channels']:
            n = names[c['target']['node']]
            if c['target']['path'] != 'rotation' or not finger(n):
                continue
            sam = an['samplers'][c['sampler']]
            acc = sam['output']
            if acc in seen:
                raise SystemExit('two tracks share their numbers')
            seen.add(acc)
            Q = g.view(acc)
            scale = {5126: 1., 5122: 32767., 5120: 127.}[g.doc['accessors'][acc]['componentType']]
            R = mat(Q.astype(float) / scale)
            W = r['W'][r['up'][n]]
            if old and hers:
                Wo = old['W'][old['up'][n]]
                R = W.T @ Wo @ R @ old['own'][n].T @ Wo.T @ W @ r['own'][n]
            F = r['hand']['Left' if n.startswith('Left') else 'Right']
            L = F @ W @ R @ r['own'][n].T @ W.T @ F.T  # in a right hand this is the mirrored turn: the same numbers as in a left one
            L2, over, a = lay(L, n, thumb, done.get('fingers'))
            time = g.view(sam['input'])[:, 0].astype(float)
            tracks[n] = [acc, Q, scale, W, F, L2, time]
            bends[n] = (time, a)
            worst.setdefault(kind(n), []).append((over, f'{an["name"]} {n} {a.min():.0f}..{a.max():.0f}'))
        if not fix:
            continue
        for n, (acc, Q, scale, W, F, L2, time) in tracks.items():
            side = n[:-len(n.split('Hand')[1])]
            if 'Thumb' in n:
                mid = sum(np.interp(time, *bends[f'{side}Middle{k}']) if f'{side}Middle{k}' in bends else np.zeros(len(time)) for k in (1, 2))
                L2 = close(L2, n, thumb, H.sm(*FIST, mid))
            q = quat(W.T @ F.T @ L2 @ F @ W @ r['own'][n])
            Q[:] = np.round(q * scale) if scale > 1 else q
            a = g.doc['accessors'][acc]
            if 'min' in a:
                a['min'], a['max'] = Q.min(0).tolist(), Q.max(0).tolist()
        little(g, an, names, tracks, bends, r)
    if fix:
        done['fingers'] = 1
        g.doc['buffers'][0]['byteLength'] = len(g.bin)
        g.save(path)
    for k, w in sorted(worst.items()):
        w.sort(key=lambda x: -x[0])
        print(f'{k}: {sum(x[0] > 2 for x in w)} of {len(w)} tracks outside')
        for x in w[:4]:
            print('   %.0f over: %s' % x)
    return worst


OLD = '32c020b9'  # the last commit with the woman's old joints
HERS = {'Slow_follow'}  # and every "<name>.f"

if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--fix', action='store_true')
    ap.add_argument('--first', action='store_true', help='with --fix, once: the clips made on the old joints of the woman')
    ap.add_argument('--file', default='clips', help='clips, pairs (movements for two) or staff (who works in a venue)')
    a = ap.parse_args()
    run(a.file, a.fix, a.first)
