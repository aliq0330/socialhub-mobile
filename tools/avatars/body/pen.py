"""A pen lies in the hand that writes with it (the signatures at the wedding).

  python3 tools/avatars/body/pen.py          needs numpy, scipy; after `fingers.py --fix --file pairs` (`asset.extras.pen`)

`tools/avatars/build_pairs.py` leads the hand along the page beside the pen; which finger touches it was never asked. Here the real skin of the two right
hands closes round it: the tips of thumb and first finger on either side, the last joint of the middle finger under it, the shaft against the root of the first
finger, the little finger's side on the page. Then wrist, elbow and shoulder follow, second by second. Where the pen is and how it leans comes from the app: `PEN_WAY` and `SIGNING`
(`creator3d/engine/pairData.ts`), `lying` and `writing` (`world/rendering/three/register.ts`).
"""
import re
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from scipy.ndimage import gaussian_filter1d, maximum_filter1d
from scipy.optimize import least_squares
from scipy.spatial.transform import Rotation as Ro
from scipy.spatial.transform import Slerp

sys.path.insert(0, str(Path(__file__).resolve().parent))
import fingers as X  # noqa: E402
from arms import Body  # noqa: E402

SRC = Path(__file__).resolve().parents[3] / 'src/features'
SIZE = {'male': 1.78 / 1.9, 'female': 1.66 / 1.9}  # metres of one unit of the file (AVATAR_HEIGHT_CM)
PEN = .135  # its length
HOLD = .034  # so far from the tip the fingers hold it


def app():
    """What the app does with the pen: the seconds, the way of its tip (metres from the hips) and how it lies and leans."""
    s = (SRC / 'avatar/creator3d/engine/pairData.ts').read_text()
    when = {k: float(v) for k, v in re.findall(r'(\w+): ([\d.]+)', re.search(r'SIGNING = {(.*?)}', s)[1])}
    way = {r: np.array([float(v) for v in re.search(rf'  {r}: \[(-?[\d., -]+)\]', s[s.index('PEN_WAY'):])[1].split(',') if v.strip()]).reshape(-1, 3) for r in ('lead', 'follow')}
    s = (SRC / 'world/rendering/three/register.ts').read_text()
    return when, way, *(unit([float(v) for v in re.search(rf'const {n} = new THREE.Vector3\((.*?)\)', s)[1].split(',')]) for n in ('lying', 'writing'))


def unit(v):
    v = np.asarray(v, float)
    return v / np.linalg.norm(v, axis=-1, keepdims=True)


def thick(s):
    """The pen's radius, from its tip (`world/rendering/three/register.ts`)."""
    return np.interp(s, [0, .016, .066, .07, PEN], [.0006, .0036, .0052, .0054, .0042])


class Shown(Body):
    """The body the app shows: the skin of `bodies/` (the new hands) on the same joints."""

    def __init__(self, sex):
        super().__init__(sex)
        g = X.Glb(X.H.A / f'bodies/{sex}.glb')
        a = g.doc['meshes'][0]['primitives'][0]['attributes']
        s = g.doc['skins'][0]
        self.P, self.J, W = g.view(a['POSITION']).astype(float), g.view(a['JOINTS_0']).astype(int), g.view(a['WEIGHTS_0']).astype(float)
        self.W = W / W.sum(1, keepdims=True)
        self.names = [g.doc['nodes'][j]['name'].split(':')[-1] for j in s['joints']]
        self.B = g.view(s['inverseBindMatrices']).astype(float).reshape(-1, 4, 4).transpose(0, 2, 1)


class Hand:
    """The right hand of one of the two as it closes, in metres from the wrist: along the hand, to its back, to the thumb."""

    def __init__(self, sex):
        self.b, self.r, self.k = Shown(sex), X.rig(X.H.A / f'{sex}.glb'), SIZE[sex]
        self.F, self.thumb = self.r['hand']['Right'], X.thumb_axis(sex)
        b = self.b
        part = np.array([n.startswith('RightHand') for n in b.names])
        own = lambda *n: (np.isin(b.names, n)[b.J] * b.W).sum(1)
        self.at = np.where((part[b.J] * b.W).sum(1) > .7)[0]
        self.rest = self.points({})
        tip = lambda n: own(n)[self.at] > .6
        way = {'Index': (0, -1, 0), 'Middle': (0, -.2, 1), 'Thumb': np.cross(self.thumb, unit((self.r['at']['RightHandThumb3'] - self.r['at']['RightHandThumb2']) @ self.F.T))}
        self.pad = {}
        for f, w in way.items():
            i = np.where(tip(f'RightHand{f}3'))[0]
            p = self.rest[i]
            out = p @ unit(w)
            ahead = p @ unit(self.rest[i].mean(0) - (self.r['at'][f'RightHand{f}2'] - self.r['at']['RightHand']) @ self.F.T * self.k)
            span = lambda v: (v - v.min()) / np.ptp(v)
            self.pad[f] = i[(span(out) > .6) & (span(ahead) > .3) & (span(ahead) < .85)]
        self.root = np.where(own('RightHandIndex1')[self.at] > .35)[0]

    def turns(self, a):
        """`a`: degrees. Index 1-3 and its spread, middle 1-3 and its spread, how much more the last two bend, the thumb's root (3), its two joints."""
        L = {}
        for f, (x, y, z, fan) in {'Index': a[0:4], 'Middle': a[4:8], 'Ring': (a[4] + a[8], a[5] + a[8], a[6] + a[8] / 2, a[7]), 'Pinky': (a[4] + 1.5 * a[8], a[5] + 1.5 * a[8], a[6] + a[8] / 2, a[7])}.items():
            r = np.radians(X.H.FAN[f])
            for i, v in enumerate((x, y, z)):
                L[f'RightHand{f}{i + 1}'] = X.turned((-np.sin(r), 0, -np.cos(r)), [v])[0]
            L[f'RightHand{f}1'] = X.turned((0, 1, 0), [fan])[0] @ L[f'RightHand{f}1']
        L['RightHandThumb1'] = Ro.from_rotvec(a[9:12], degrees=True).as_matrix()
        L['RightHandThumb2'], L['RightHandThumb3'] = X.turned(self.thumb, [a[12]])[0], X.turned(self.thumb, [a[13]])[0]
        out = {}
        for n, l in L.items():
            W = self.r['W'][self.r['up'][n]]
            out[n] = Ro.from_matrix(W.T @ self.F.T @ l @ self.F @ W @ self.r['own'][n])
        return out

    def points(self, turns):
        G = self.b.world(turns)
        return (self.b.skin(G, self.at) - self.r['at']['RightHand']) @ self.F.T * self.k


# found from many beginnings and looked at; `grip` closes them on the skin as it is now: bends / 10, the tip (cm from the wrist), the turn in the mirrored room
HELD = {'male': [2.815, 6.141, 1.295, 0.531, 4.581, 4.431, 3.399, -0.92, 0.906, 3.538, -0.991, -0.096, 2.072, 3.195, 10.515, -8.113, 0.206, -0.653, -2.54, -0.166],
        'female': [3.113, 5.439, 0.726, -0.057, 3.619, 5.567, 3.93, -0.123, 0.889, 2.256, -1.619, -0.29, 3.002, 2.879, 8.351, -6.537, 0.021, -0.793, -2.303, -0.209]}
LOW = np.array([10, 10, 0, -9, 20, 25, 10, -9, 4, -34, -34, -34, -10, -5], float)
HIGH = np.array([75, 85, 50, 9, 80, 95, 60, 9, 26, 34, 34, 34, 48, 62], float)


def grip(sex, writes, along):
    """Closes the hand: the bends, where the tip of the pen is in the hand, and how the hand is turned in the room."""
    h = Hand(sex)
    first = np.array(HELD[sex])

    def look(v):
        a, tip, R = v[:14] * 10, v[14:17] / 100, Ro.from_rotvec(v[17:20]).as_matrix()  # R: from the hand's frame (a right hand's is a left-handed one) to the room seen in a mirror
        P = h.points(h.turns(a))
        d = P - tip
        way = R.T @ (writes * [-1, 1, 1])
        s = d @ way
        off = d - s[:, None] * way
        far = np.linalg.norm(off, axis=1)
        gap = far - thick(np.clip(s, 0, PEN))
        gap = np.where(s < 0, np.hypot(np.maximum(far - .001, 0), s), gap)
        return a, P, R, s, off, far, gap, d @ R.T

    def miss(v, full=False, room_too=True):
        a, P, R, s, off, far, gap, room = look(v)
        out, side, where = [], {}, {}
        for f, to, w in (('Index', HOLD, 1), ('Thumb', HOLD + .004, 1), ('Middle', HOLD - .010, .8)):
            i = h.pad[f]
            c = np.exp(-gap[i] / .0015 - np.abs(s[i] - to) / .02)
            c /= c.sum()
            out += [w * (c @ gap[i]) / .0006, w * max(abs(c @ s[i] - to) - .003, 0) / .004]
            side[f], where[f] = unit(c @ off[i]), (c @ gap[i], c @ s[i])
        # three sides of the pen
        out += [max(side['Index'] @ side['Thumb'] + .35, 0) * 3, max(side['Index'] @ side['Middle'] + .1, 0) * 3, max(side['Thumb'] @ side['Middle'] + .1, 0) * 3]
        i = h.root
        c = np.exp(-gap[i] / .003)
        out.append((c @ gap[i] / c.sum()) / .003)
        deep = np.maximum(.0004 - gap, 0)
        out += [np.sqrt((deep ** 2).sum()) / .0012, deep.max() / .0008]
        out += list((a - first[:14] * 10) / 30) + list(np.maximum(LOW - a, 0) / 2) + list(np.maximum(a - HIGH, 0) / 2)
        if not room_too:
            return np.array(out)
        under = np.maximum(.0004 - room[:, 1], 0)
        low = np.sort(room[:, 1])[:12].mean()
        out += [np.sqrt((under ** 2).sum()) / .0015, (low - .001) / .002]
        go = R[:, 0] * [-1, 1, 1]  # along the hand, in the room
        out += list((go - along) * 4)
        if full:
            return dict(where={f: tuple(round(1000 * x, 1) for x in w) for f, w in where.items()}, web=round(1000 * float(gap[h.root].min()), 1), deep=round(1000 * float(-gap.min()), 1), under=round(1000 * float(-room[:, 1].min()), 1),
                        sides=[round(float(side[a] @ side[b]), 2) for a, b in (('Index', 'Thumb'), ('Index', 'Middle'), ('Thumb', 'Middle'))], go=go.round(2), bends=a.round())
        return np.array(out)

    o = least_squares(miss, first, loss='soft_l1', max_nfev=60, diff_step=1e-4)
    return h, o.x, miss(o.x, True)


def smooth(a, b, t):
    k = np.clip((t - a) / (b - a), 0, 1)
    return k * k * (3 - 2 * k)


def between(a, b, k):
    return Slerp([0, 1], Ro.concatenate([a, b]))(k)


def swing(a, b):
    """The smallest turn from one way to another."""
    c = np.cross(a, b)
    s = np.linalg.norm(c)
    return Ro.from_rotvec(c / max(s, 1e-9) * np.arctan2(s, a @ b))


def write(h, x, role, turns):
    """The new tracks of one signing: `turns(t)` gives every joint of the clip as it is."""
    when, way, lying, writing = app()
    n = len(way[role])
    T = np.arange(n) / 30
    b, k = h.b, h.k
    R = Ro.from_rotvec(x[17:20]).as_matrix()
    S = np.diag([-1., 1, 1])
    here = x[14:17] / 100 + R.T @ (S @ writing) * HOLD  # where in the hand the pen is held
    skin = h.points(h.turns(x[:14] * 10)) - here
    hand0 = S @ R  # the hand's frame in the room while it writes
    held = smooth(when['take'], when['begin'], T) * (1 - smooth(when['end'], when['down'], T))
    near = smooth(.15, when['take'], T) * (1 - smooth(when['down'], 6.85, T))
    page = way[role][:, 1].min()
    across = unit(np.cross(hand0[:, 0], [0, 1, 0]))
    goals = []
    for i in range(n):
        d = unit(lying * (1 - held[i]) + writing * held[i])
        at = way[role][i] + d * HOLD
        # over the pen that lies there the wrist comes up, so that no finger goes into the page
        best = None
        for up in range(0, 31, 3):
            M = Ro.from_rotvec(-np.radians(up) * across).as_matrix() @ hand0
            low = (skin @ M.T)[:, 1].min() + at[1] - page
            if best is None or low > best[1] + .0006:
                best = (up, low)
            if low > -.0005:
                break
        goals.append((*best, *at))
    goals = np.array(goals)
    up = gaussian_filter1d(goals[:, 0], 3)
    lift = np.zeros(n)
    rigid = [Ro.from_rotvec(-np.radians(u) * across).as_matrix() @ hand0 for u in up]
    for i in range(n):
        lift[i] = max(0, page - ((skin @ rigid[i].T)[:, 1].min() + goals[i, 3]))
    lift = gaussian_filter1d(maximum_filter1d(lift, 5), 1.5)
    F, names = h.F, ('RightArm', 'RightForeArm', 'RightHand')
    grip = h.turns(x[:14] * 10)
    loose = h.turns(x[:14] * 10 * np.r_[np.full(8, .6), 1, np.full(5, .5)])
    out = {m: [] for m in (*names, *grip)}
    swivel, frames = [], []
    turn_of = lambda M: Ro.from_matrix(np.linalg.svd(M[:3, :3])[0] @ np.linalg.svd(M[:3, :3])[2])
    rest_hand = Ro.from_matrix(h.r['W']['RightHand'])
    for i in range(n):
        q = turns(T[i])
        G = b.world(q)
        hips, A, E, H = (G[m][:3, 3] for m in ('Hips', 'RightArm', 'RightForeArm', 'RightHand'))
        want = Ro.from_matrix(rigid[i] @ F) * rest_hand  # rest place of the wrist's frame -> the room
        turn = between(turn_of(G['RightHand']), want, near[i])
        wrist = hips + (goals[i, 2:5] + [0, lift[i], 0] - rigid[i] @ here) / k
        frames.append((q, G, hips, A, E, H, turn, H * (1 - near[i]) + wrist * near[i]))
        _, _, _, A, E, H, turn, to = frames[-1]
        a, c = np.linalg.norm(E - A), np.linalg.norm(H - E)
        D = to - A
        dist = min(np.linalg.norm(D), (a + c) * .995)
        e = unit(D)
        m = (a * a - c * c + dist * dist) / (2 * dist)
        r = np.sqrt(max(a * a - m * m, 0))
        side = unit((E - A) - ((E - A) @ e) * e)
        other = np.cross(e, side)
        go = (turn * rest_hand.inv()).as_matrix() @ F.T[:, 0]
        cost = []
        for g in range(-70, 71, 5):
            t = np.radians(g)
            P = A + e * m + r * (np.cos(t) * side + np.sin(t) * other)
            bend = np.degrees(np.arccos(np.clip(unit(to - P) @ go, -1, 1)))
            # the forearm over the table, from its edge on
            low = max(min((P + (to - P) * s - hips)[1] * k - (page + .012) for s in (.45, .7, .9)), -1)
            cost.append(near[i] * (max(bend - 15, 0) ** 2 / 100 + (min(low, 0) * 100) ** 2 / 2) + (g / 30) ** 2)
        swivel.append(np.arange(-70, 71, 5)[int(np.argmin(cost))])
    swivel = gaussian_filter1d(np.array(swivel, float), 5)
    worst = [0, 0]
    for i, (q, G, hips, A, E, H, turn, to) in enumerate(frames):
        a, c = np.linalg.norm(E - A), np.linalg.norm(H - E)
        D = to - A
        dist = min(np.linalg.norm(D), (a + c) * .995)
        worst[0] = max(worst[0], (np.linalg.norm(D) - dist) * k)
        e = unit(D)
        m = (a * a - c * c + dist * dist) / (2 * dist)
        r = np.sqrt(max(a * a - m * m, 0))
        side = unit((E - A) - ((E - A) @ e) * e)
        t = np.radians(swivel[i])
        P = A + e * m + r * (np.cos(t) * side + np.sin(t) * np.cross(e, side))
        to = A + e * dist
        up_old, fore_old = turn_of(G['RightArm']), turn_of(G['RightForeArm'])
        s1 = swing(unit(E - A), unit(P - A))
        upper = s1 * up_old
        s2 = swing(s1.apply(unit(H - E)), unit(to - P))
        fore = s2 * s1 * fore_old
        # half of what the hand turns about the forearm is the forearm's
        axis = unit(to - P)
        rest = (turn * (s2 * s1 * turn_of(G['RightHand'])).inv()).as_quat()
        twist = 2 * np.arctan2(rest[:3] @ axis, rest[3])
        twist = (twist + np.pi) % (2 * np.pi) - np.pi
        fore = Ro.from_rotvec(axis * twist * .5) * fore
        worst[1] = max(worst[1], near[i] * np.degrees(np.arccos(np.clip(axis @ ((turn * rest_hand.inv()).as_matrix() @ F.T[:, 0]), -1, 1))))
        out['RightArm'].append(turn_of(G[h.r['up']['RightArm']]).inv() * upper)
        out['RightForeArm'].append(upper.inv() * fore)
        out['RightHand'].append(fore.inv() * turn)
        for j in grip:
            out[j].append(between(loose[j], grip[j], near[i]))
    print(f'   short of the pen {worst[0] * 1000:.0f} mm, the wrist bends {worst[1]:.0f} degrees, lifted {lift.max() * 1000:.0f} mm, elbow {swivel.min():.0f}..{swivel.max():.0f}')
    return T, {j: Ro.concatenate(v) for j, v in out.items()}


def fewer(T, q, most=.12):
    """Only the keys that are needed: what lies between two of them is off by less than `most` degrees."""
    keep, a = [0], 0
    while a < len(T) - 1:
        b = min(a + 40, len(T) - 1)
        while b > a + 1:
            mid = np.arange(a + 1, b)
            s = Slerp([T[a], T[b]], q[[a, b]])(T[mid])
            if np.degrees((s.inv() * q[mid]).magnitude()).max() < most:
                break
            b = a + max(1, (b - a) * 2 // 3) if b - a > 2 else a + 1
        keep.append(b)
        a = b
    return np.array(keep)


def solve(sex):
    _, _, _, writing = app()
    return grip(sex, writing, unit([.5, .25, .83]))


def main():
    path = X.H.A / 'pairs.glb'
    g = X.Glb(path)
    done = g.doc['asset'].setdefault('extras', {})
    if not done.get('fingers') or done.get('pen'):
        raise SystemExit('pairs.glb: first `fingers.py --fix --file pairs`, and this only once')
    names = [n.get('name', '').split(':')[-1] for n in g.doc['nodes']]
    with ProcessPoolExecutor(2) as pool:
        hold = dict(zip(SIZE, pool.map(solve, SIZE)))
    for sex, (_, _, r) in hold.items():
        print(sex, {k: str(v).replace('np.float64', '') for k, v in r.items()})

    def put(a, like):
        g.bin.extend(b'\0' * (-len(g.bin) % 4))
        g.doc['bufferViews'].append({'buffer': 0, 'byteOffset': len(g.bin), 'byteLength': a.nbytes})
        g.bin.extend(a.tobytes())
        g.doc['accessors'].append({**like, 'count': len(a), 'bufferView': len(g.doc['bufferViews']) - 1})
        return len(g.doc['accessors']) - 1

    for an in g.doc['animations']:
        if not an['name'].startswith('Signing_'):
            continue
        sex = 'female' if an['name'].endswith('.f') else 'male'
        h, x, _ = hold[sex]
        tr, ch = {}, {}
        for c in an['channels']:
            if c['target']['path'] != 'rotation':
                continue
            s = an['samplers'][c['sampler']]
            q = g.view(s['output']).astype(float)
            t = g.view(s['input'])[:, 0].astype(float)
            n = names[c['target']['node']]
            tr[n], ch[n] = (Slerp(t, Ro.from_quat(q)), t[0], t[-1]), c
        turns = lambda t: {n: s(np.clip(t, a, b)) for n, (s, a, b) in tr.items()}
        print(an['name'])
        T, new = write(h, x, 'lead' if 'lead' in an['name'] else 'follow', turns)
        for n, q in new.items():
            i = fewer(T, q)
            v = q[i].as_quat()
            for j in range(1, len(v)):
                if v[j] @ v[j - 1] < 0:
                    v[j] = -v[j]
            t = T[i].astype('<f4')
            t[-1] = np.float32(tr[n][2]) if n in tr else t[-1]
            sampler = {'input': put(t, {'componentType': 5126, 'type': 'SCALAR', 'min': [float(t[0])], 'max': [float(t[-1])]}), 'interpolation': 'LINEAR',
                       'output': put(np.round(v * 32767).astype('<i2'), {'componentType': 5122, 'normalized': True, 'type': 'VEC4'})}
            an['samplers'].append(sampler)
            if n in ch:
                ch[n]['sampler'] = len(an['samplers']) - 1
            else:
                an['channels'].append({'sampler': len(an['samplers']) - 1, 'target': {'node': names.index(n), 'path': 'rotation'}})
    done['pen'] = 1
    g.doc['buffers'][0]['byteLength'] = len(g.bin)
    g.save(path)


if __name__ == '__main__':
    main()
