"""Hands that lie on the body, not in it.

  python3 tools/avatars/body/arms.py          needs numpy, scipy; once, after fingers.py --fix (`asset.extras.arms`)

The clips were made on the man of the first day. On our bodies a hanging hand went up to 9 cm into the woman's hip, and in a chair both had their hands in
their thighs. Every arm is turned out of the shoulder just as far as the hand needs to come to lie on the cloth, for every key of the clip, and evened out
over time. The man's turns go into the shared clips, the woman's into `<clip>.a`: only the two upper arms, laid over the shared clip for her
(`runtime/avatarRig.ts`); her own clips (`<clip>.f`) are changed themselves. The slow dances stay: there the hands lie on the partner.
"""
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from scipy.ndimage import gaussian_filter1d, maximum_filter1d
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation as Ro
from scipy.spatial.transform import Slerp

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'heads'))
from smooth import Glb  # noqa: E402

A = Path(__file__).resolve().parents[3] / 'assets/avatars'
ROOM = .013  # the cloth between skin and hand (file units)
MOST = 32  # degrees: more would be another movement
EVEN = .10  # seconds
SKIP = {'Slow_dance', 'Slow_follow'}


def short(n):
    return n.get('name', '').split(':')[-1]


class Body:
    def __init__(self, sex):
        g = Glb(A / f'{sex}.glb')
        self.nodes, self.roots = g.doc['nodes'], g.doc['scenes'][g.doc.get('scene', 0)]['nodes']
        s = g.doc['skins'][0]
        pr = g.doc['meshes'][0]['primitives'][0]
        a = pr['attributes']
        P = g.view(a['POSITION']).astype(float)
        J, W = g.view(a['JOINTS_0']).astype(int), g.view(a['WEIGHTS_0']).astype(float)
        W /= W.sum(1, keepdims=True)
        F = g.view(pr['indices'])[:, 0].astype(int).reshape(-1, 3)
        self.names = [short(self.nodes[j]) for j in s['joints']]
        self.B = g.view(s['inverseBindMatrices']).astype(float).reshape(-1, 4, 4).transpose(0, 2, 1)
        share = lambda *keys: (np.array([any(k in n for k in keys) for n in self.names])[J] * W).sum(1)
        trunk = (share('Arm', 'Hand', 'Shoulder', 'Head', 'Neck') < .2)[F].all(1)
        self.P, self.J, self.W = P, J, W
        used, inv = np.unique(F[trunk], return_inverse=True)
        self.trunk, self.faces = used, inv.reshape(-1, 3)
        hand = np.where(share('Hand') > .9)[0]
        self.hand = {k: hand[P[hand, 0] * sg > 0][::7] for k, sg in (('Left', 1), ('Right', -1))}

    def world(self, turns):
        G = {}

        def go(i, M):
            n = self.nodes[i]
            T = np.eye(4)
            if 'matrix' in n:
                T = np.array(n['matrix']).reshape(4, 4).T
            else:
                T[:3, :3] = turns.get(short(n), Ro.from_quat(n.get('rotation', [0, 0, 0, 1]))).as_matrix() * np.array(n.get('scale', [1, 1, 1]))
                T[:3, 3] = n.get('translation', [0, 0, 0])
            G[short(n)] = M @ T
            for c in n.get('children', []):
                go(c, G[short(n)])
        for r in self.roots:
            go(r, np.eye(4))
        return G

    def skin(self, G, at):
        X = np.stack([G[n] @ b for n, b in zip(self.names, self.B)])
        K = (X[self.J[at]] * self.W[at][..., None, None]).sum(1)
        return np.einsum('vij,vj->vi', K, np.c_[self.P[at], np.ones(len(at))])[:, :3]


def lay(job):
    """The turns of both upper arms of one clip, as (keys, 3) rotation vectors in the space of the shoulder."""
    sex, tracks, times = job
    body = Body(sex)
    out = {k: np.zeros((len(times), 3)) for k in ('Left', 'Right')}
    slerp = {n: (Slerp(t, Ro.from_quat(q)) if len(t) > 1 else None, t, Ro.from_quat(q)) for n, (t, q) in tracks.items()}
    for i, now in enumerate(times):
        turns = {n: (s(np.clip(now, t[0], t[-1])) if s else r[0]) for n, (s, t, r) in slerp.items()}
        G = body.world(turns)
        V = body.skin(G, body.trunk)
        T = V[body.faces]
        c = T.mean(1)
        n = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0])
        n /= np.maximum(np.linalg.norm(n, axis=1), 1e-12)[:, None]
        tree = cKDTree(c)
        for side in out:
            H = body.skin(G, body.hand[side])
            o = G[side + 'Arm'][:3, 3]
            Q = Ro.identity()
            for _ in range(12):
                X = Q.apply(H - o) + o
                d, k = tree.query(X)
                deep = ROOM - ((X - c[k]) * n[k]).sum(1)
                deep[d > .16] = 0
                w = np.maximum(deep, 0)
                if w.max() < .002:
                    break
                m = n[k][w > .5 * w.max()].mean(0)
                p = X[np.argmax(w)] - o
                ax = np.cross(p, m)
                L = np.linalg.norm(ax)
                if L < 1e-6:
                    break
                Q = Ro.from_rotvec(ax / L * min(w.max() / L * np.linalg.norm(m), .12) * .8) * Q
            v = Q.as_rotvec()
            v *= min(1, np.radians(MOST) / max(np.linalg.norm(v), 1e-9))
            W = G[side + 'Shoulder'][:3, :3]
            out[side][i] = (W / np.linalg.norm(W, axis=0)).T @ v
    step = np.median(np.diff(times)) if len(times) > 1 else 1
    s = EVEN / step
    for side, v in out.items():
        # as far as the worst moment round it needs, then even: no jerk when a hand meets the hip
        size = np.linalg.norm(v, axis=1)
        want = maximum_filter1d(size, 2 * int(np.ceil(s)) + 1, mode='nearest')
        way = gaussian_filter1d(v, s, axis=0, mode='nearest')
        way /= np.maximum(np.linalg.norm(way, axis=1), 1e-9)[:, None]
        v[:] = way * gaussian_filter1d(want, s, mode='nearest')[:, None]
        if size.max() < np.radians(1.5):
            v[:] = 0
    return out


def main():
    path = A / 'clips.glb'
    g = Glb(path)
    done = g.doc['asset'].setdefault('extras', {})
    if done.get('arms') or not done.get('fingers'):
        raise SystemExit('once, and after fingers.py --fix')
    names = [short(n) for n in g.doc['nodes']]
    own = {a['name'][:-2] for a in g.doc['animations'] if a['name'].endswith('.f')}
    jobs, what = [], []
    for a in g.doc['animations']:
        if a['name'].split('.')[0] in SKIP:
            continue
        tr = {}
        for c in a['channels']:
            if c['target']['path'] == 'rotation':
                s = a['samplers'][c['sampler']]
                acc = g.doc['accessors'][s['output']]
                q = g.view(s['output']).astype(float)
                tr[names[c['target']['node']]] = (g.view(s['input'])[:, 0].astype(float).copy(), q / np.linalg.norm(q, axis=1)[:, None], c, s, acc)
        keys = max((tr[k + 'Arm'][0] for k in ('Left', 'Right') if k + 'Arm' in tr), key=len)
        T = np.linspace(keys[0], keys[-1], max(2, min(len(keys), int((keys[-1] - keys[0]) * 15) + 2)))
        for sex in (['female'] if a['name'].endswith('.f') else ['male'] if a['name'] in own else ['male', 'female']):
            jobs.append((sex, {k: v[:2] for k, v in tr.items()}, T))
            what.append((a, tr, T, sex))
    with ProcessPoolExecutor(4) as pool:
        turns = list(pool.map(lay, jobs))

    def put(acc_of, q):
        scale = {5126: 1., 5122: 32767., 5120: 127.}[acc_of['componentType']]
        q = (np.round(q * scale) if scale > 1 else q).astype({1.: '<f4', 32767.: '<i2', 127.: 'i1'}[scale])
        g.bin.extend(b'\0' * (-len(g.bin) % 4))
        g.doc['bufferViews'].append({'buffer': 0, 'byteOffset': len(g.bin), 'byteLength': q.nbytes})
        g.bin.extend(q.tobytes())
        g.doc['accessors'].append({**{k: v for k, v in acc_of.items() if k in ('componentType', 'normalized', 'type', 'count')}, 'bufferView': len(g.doc['bufferViews']) - 1})
        return len(g.doc['accessors']) - 1

    more = []
    for (a, tr, T, sex), out in zip(what, turns):
        apart = {'name': a['name'] + '.a', 'channels': [], 'samplers': []}
        for side, v in out.items():
            big = np.degrees(np.linalg.norm(v, axis=1).max())
            if big < 1.5 or side + 'Arm' not in tr:
                continue
            t, q, c, s, acc = tr[side + 'Arm']
            q2 = (Ro.from_rotvec(np.stack([np.interp(t, T, v[:, i]) for i in range(3)], 1)) * Ro.from_quat(q)).as_quat()
            q2 *= np.where((q2 * q).sum(1) < 0, -1, 1)[:, None]
            k = put(acc, q2)
            print(f'{a["name"]:15}{sex:8}{side:6}{big:4.0f} degrees')
            if sex == 'female' and not a['name'].endswith('.f'):
                apart['samplers'].append({**s, 'output': k})
                apart['channels'].append({'sampler': len(apart['samplers']) - 1, 'target': c['target']})
            else:
                s['new'] = k
        if apart['channels']:
            more.append(apart)
    for a in g.doc['animations']:
        for s in a['samplers']:
            if 'new' in s:
                s['output'] = s.pop('new')
    for a in more:  # they shared the sampler before the man's own turn was written into it
        for s in a['samplers']:
            s.pop('new', None)
    g.doc['animations'].extend(more)
    g.doc['buffers'][0]['byteLength'] = len(g.bin)
    done['arms'] = 1
    g.save(path)


if __name__ == '__main__':
    main()
