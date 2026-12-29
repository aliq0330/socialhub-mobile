#!/usr/bin/env python3
"""Builds assets/avatars/pairs.glb: movements two people do together (the wedding: docs/PLACES.md section 7).

Both halves of a pair were recorded together and are kept in ONE space: the two bodies stand at the same point with the same turn, everything else
(where each one is, which way it looks) is in the clips. So the halves fit as long as they are played at the same second (`AvatarRig.seek`).

Sources:
  - CMU Graphics Lab Motion Capture Database (mocap.cs.cmu.edu; "free for all uses", the data itself may not be resold), as the bare skeletons of
    https://huggingface.co/datasets/codepawl/cmu-mocap-glb (`skeleton/<clip>/<clip>_skeleton.glb`): put them into <cmu> as `60_08.glb`, `61_08.glb`, ...
  - the owner's motion repository SeedeXR/fbx-animations-curated: <source>, as in build_clips.py

    v/bin/python tools/avatars/build_pairs.py --source <folder> --cmu <folder>       (a Python with bpy and numpy)
    then tools/avatars/body/fingers.py --fix --file pairs, and tools/avatars/body/pen.py: the hand round the pen

Bodies differ from the dancers, so hands that met would miss each other. `meet` puts every hand back to where it was in relation to the partner
(their hands first, then their body), and `ground` keeps the feet on the floor. Every half is made for both bodies: `<name>` on the man's,
`<name>.f` on the woman's; a couple of any two people fits.
"""
import argparse
import json
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'tools' / 'animations'))
import retarget as R  # noqa: E402

OUT = ROOT / 'assets' / 'avatars'
HEIGHT = {'m': 1.78, 'f': 1.66}
SKELETON = {'m': R.Skeleton(OUT / 'male.glb'), 'f': R.Skeleton(OUT / 'female.glb')}
FPS = 30
# CMU's bone names in Mixamo's words. The forearm's turn is the wrist's (the twist), the hand begins at `lhand`.
CMU = {'Hips': 'root', 'Spine': 'lowerback', 'Spine1': 'upperback', 'Spine2': 'thorax', 'Neck': 'lowerneck', 'Head': 'head'}
for S, s in (('Left', 'l'), ('Right', 'r')):
    CMU |= {S + 'Shoulder': s + 'clavicle', S + 'Arm': s + 'humerus', S + 'ForeArm': s + 'radius', S + 'Hand': s + 'hand', S + 'UpLeg': s + 'femur', S + 'Leg': s + 'tibia', S + 'Foot': s + 'foot', S + 'ToeBase': s + 'toes'}
JOINTS = list(CMU)


def load_cmu(path, start, end):
    """A take in the form of retarget.load_fbx, plus `pos`: where every joint is (frames, joints, 3), metres."""
    sk = R.Skeleton(path)
    kind = {5126: np.float32, 5122: np.int16, 5123: np.uint16}

    def read(i):
        a = sk.doc['accessors'][i]
        v = sk.doc['bufferViews'][a['bufferView']]
        n = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4}[a['type']]
        return np.frombuffer(sk.bin, kind[a['componentType']], a['count'] * n, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, n).astype(float)

    an = sk.doc['animations'][0]
    at = np.arange(int(start * FPS), int(end * FPS) + 1) / FPS
    track = {}
    for c in an['channels']:
        s = an['samplers'][c['sampler']]
        t, v = read(s['input'])[:, 0], read(s['output'])
        i = np.clip(np.searchsorted(t, at) - 1, 0, max(0, len(t) - 2))
        j = np.minimum(i + 1, len(t) - 1)
        k = np.clip((at - t[i]) / np.maximum(t[j] - t[i], 1e-6), 0, 1)[:, None]
        track[c['target']['node'], c['target']['path']] = R.slerp(v[i], v[j], k) if v.shape[1] == 4 else v[i] * (1 - k) + v[j] * k
    rot, pos = {}, {}

    def go(i):
        if i in rot:
            return
        n = sk.nodes[i]
        q = track.get((i, 'rotation'), np.broadcast_to(np.array(n.get('rotation', [0, 0, 0, 1]), float), (len(at), 4)))
        t = track.get((i, 'translation'), np.broadcast_to(np.array(n.get('translation', [0, 0, 0]), float), (len(at), 3)))
        p = sk.parent.get(i)
        if p is None:
            rot[i], pos[i] = q, t
        else:
            go(p)
            rot[i] = R.norm(R.qmul(rot[p], q))
            pos[i] = pos[p] + R.qrot(rot[p], t * sk.scale[p])

    for i in range(len(sk.nodes)):
        go(i)
    ids = [sk.by[CMU[j]] for j in JOINTS]
    turn = {j: sk.by['lwrist' if j == 'LeftForeArm' else 'rwrist' if j == 'RightForeArm' else CMU[j]] for j in JOINTS}
    root = sk.pos[sk.by['root']]
    where = np.stack([pos[i] for i in ids], 1)
    palm = np.stack([pos[sk.by['lfingers']], pos[sk.by['rfingers']]], 1)
    return {'fps': FPS, 'names': JOINTS, 'rest': np.array([sk.world[turn[j]] for j in JOINTS]), 'restP': np.array([sk.pos[i] - root for i in ids]), 'rot': np.stack([rot[turn[j]] for j in JOINTS], 1), 'pos': where, 'palm': palm}


def load_mixamo(path, start, end, turn=0.0, shift=(0, 0, 0)):
    """One of the owner's clips, set down in the pair's space: turned about the vertical, moved, for a person whose hips are 1 m high."""
    c = R.load_fbx(path)
    names = c['names']
    a, b = int(start * c['fps']), len(c['rot']) if end is None else int(end * c['fps']) + 1
    rot = c['rot'][a:b]
    unit = 1.0 / c['restHips'][1]
    # positions of the joints: from the rest skeleton and the turns
    parent = {'Hips': None, 'Spine': 'Hips', 'Spine1': 'Spine', 'Spine2': 'Spine1', 'Neck': 'Spine2', 'Head': 'Neck'}
    for S in ('Left', 'Right'):
        parent |= {S + 'Shoulder': 'Spine2', S + 'Arm': S + 'Shoulder', S + 'ForeArm': S + 'Arm', S + 'Hand': S + 'ForeArm', S + 'UpLeg': 'Hips', S + 'Leg': S + 'UpLeg', S + 'Foot': S + 'Leg', S + 'ToeBase': S + 'Foot'}
    si = {n: i for i, n in enumerate(names)}
    q = np.array([0, np.sin(turn / 2), 0, np.cos(turn / 2)])
    pos = {'Hips': (c['hips'][a:b] - np.array([c['restHips'][0], 0, c['restHips'][2]])) * unit}

    def off(child, up):
        t = R.qmul(rot[:, si[up]], R.qinv(np.broadcast_to(c['rest'][si[up]], rot[:, 0].shape)))
        return R.qrot(t, np.broadcast_to((c['restP'][si[child]] - c['restP'][si[up]]) * unit, (len(rot), 3)))

    for j, p in parent.items():
        if p:
            pos[j] = pos[p] + off(j, p)
    palm = np.stack([pos[s + 'Hand'] + off(s + 'HandMiddle1', s + 'Hand') * 0.8 for s in ('Left', 'Right')], 1)
    where = R.qrot(np.broadcast_to(q, (len(rot), len(JOINTS), 4)), np.stack([pos[j] for j in JOINTS], 1)) + np.array(shift)
    palm = R.qrot(np.broadcast_to(q, (len(rot), 2, 4)), palm) + np.array(shift)
    return {'fps': FPS, 'names': names, 'rest': c['rest'], 'restP': (c['restP'] - c['restP'][si['Hips']]) * unit, 'rot': R.qmul(np.broadcast_to(q, rot.shape), rot), 'pos': where, 'palm': palm}


# ---- a body in the pair's space
class Body:
    """Turns in the world of every bone and the hips' place, on one of our two bodies, in metres."""

    def __init__(self, clip, sex, scale, floor):
        self.sk = sk = SKELETON[sex]
        self.size = HEIGHT[sex] / 1.9
        self.sex, self.clip = sex, clip
        self.n = len(clip['rot'])
        si = {n: i for i, n in enumerate(clip['names'])}
        self.turn, self.feet, self.knee = {}, {}, {}
        for name, i in sk.by.items():
            if name not in si:
                continue
            rest = sk.world[i]
            d = R.AIM.get(name)
            if d and d in si:
                rest = R.qmul(R.between(sk.pos[sk.by[d]] - sk.pos[i], clip['restP'][si[d]] - clip['restP'][si[name]]), rest)
            t = R.qmul(clip['rot'][:, si[name]], R.qinv(np.broadcast_to(clip['rest'][si[name]], (self.n, 4))))
            self.turn[name] = R.norm(R.qmul(t, np.broadcast_to(rest, t.shape)))
        # over the floor everything is `floor` times the recording; the hips are as high as these legs make them
        self.hips = clip['pos'][:, JOINTS.index('Hips')] * [floor or 1, scale, floor or 1]
        if floor:
            self.ground()
            self.plant(floor)

    def bone(self, name):
        """From its parent joint's turn: how far the joint `name` is from its parent, in the world."""
        i = self.sk.by[name]
        p = self.sk.parent[i]
        up = self.sk.nodes[p]['name'].split(':')[-1]
        v = R.qrot(R.qinv(self.sk.world[p]), self.sk.pos[i] - self.sk.pos[p]) * self.size
        return up, v

    def at(self, name):
        if name == 'Hips':
            return self.hips
        up, v = self.bone(name)
        return self.at(up) + R.qrot(self.world(up), np.broadcast_to(v, (self.n, 3)))

    def world(self, name):
        if name in self.turn:
            return self.turn[name]
        i = self.sk.by[name]
        p = self.sk.parent[i]
        up = self.world(self.sk.nodes[p]['name'].split(':')[-1])
        return R.norm(R.qmul(up, np.broadcast_to(np.array(self.sk.nodes[i].get('rotation', [0, 0, 0, 1]), float), (self.n, 4))))

    def palm(self, side):
        """The middle of the palm, a little in front of the bones."""
        return self.at(side + 'Hand') * 0.3 + self.at(side + 'HandMiddle1') * 0.7

    def ground(self):
        """The lowest foot touches the floor: the hips rise or sink with it, softly."""
        low = np.min([self.at(s + 'ToeBase')[:, 1] - 0.012 for s in ('Left', 'Right')] + [self.at(s + 'Foot')[:, 1] - 0.094 for s in ('Left', 'Right')], 0)
        self.hips = self.hips - np.stack([np.zeros(self.n), soft(low, 3), np.zeros(self.n)], 1)

    def plant(self, floor):
        """The feet stand where the dancer's stood: a longer leg must not slide."""
        for side in ('Left', 'Right'):
            if floor is not None:
                want = self.at(side + 'Foot').copy()
                src = self.clip['pos'][:, JOINTS.index(side + 'Foot')]
                want[:, 0], want[:, 2] = src[:, 0] * floor, src[:, 2] * floor
                want[:, 1] = np.maximum(want[:, 1], 0.07)
                self.feet[side] = want
            want = self.feet[side]
            foot = self.turn[side + 'Foot']
            # a straight leg says little about where its knee is: in front of the hips
            i = self.sk.by['Hips']
            hips = R.qmul(self.turn['Hips'], R.qinv(np.broadcast_to(self.sk.world[i], (self.n, 4))))
            _, self.knee[side] = self.bend(side + 'UpLeg', side + 'Leg', side + 'Foot', want, 0.995, R.qrot(hips, np.broadcast_to([0.02 if side == 'Left' else -0.02, 0, 0.12], (self.n, 3))))
            self.turn[side + 'Foot'] = foot
            # thigh and shin look where the knee points: the recordings turn them about themselves where the markers were lost
            for up, down in (('UpLeg', 'Leg'), ('Leg', 'Foot')):
                i, j = self.sk.by[side + up], self.sk.by[side + down]
                rest = frame((self.sk.pos[j] - self.sk.pos[i])[None], np.array([[0, 0, 1.0]]))[0]
                was = self.at(side + down) - self.at(side + up)
                look = frame(was, self.knee[side])
                self.turn[side + up] = R.norm(R.qmul(R.qmul(look, R.qinv(np.broadcast_to(rest, look.shape))), np.broadcast_to(self.sk.world[i], look.shape)))

    def reach(self, side, goal):
        """The hand joint to `goal` (frames, 3); answers how far it stays away."""
        # never a straight, locked arm; an almost straight one says little about where its elbow is: down then
        return self.bend(side + 'Arm', side + 'ForeArm', side + 'Hand', goal, 0.985, (0, -0.02, 0), 3)[0]

    def bend(self, a, b, c, goal, most, hint=(0, 0, 0), smooth=1.5):
        root, mid, end = self.at(a), self.at(b), self.at(c)
        la, lb = np.linalg.norm(mid[0] - root[0]), np.linalg.norm(end[0] - mid[0])
        to = goal - root
        far = np.linalg.norm(to, axis=1, keepdims=True)
        d = np.clip(far, abs(la - lb) + 0.1, (la + lb) * most)
        ahead = to / far
        # the middle joint stays on the side it is on, turned along with the limb
        pole = R.qrot(R.between(end - root, to), mid - root) + np.array(hint)
        pole = soft(R.norm(pole - ahead * np.sum(pole * ahead, 1, keepdims=True)), smooth)
        pole = R.norm(pole - ahead * np.sum(pole * ahead, 1, keepdims=True))
        along = (la * la + d * d - lb * lb) / (2 * d)
        elbow = ahead * along + pole * np.sqrt(np.clip(la * la - along * along, 1e-6, None))
        wrist = ahead * d
        self.turn[a] = R.norm(R.qmul(R.between(mid - root, elbow), self.turn[a]))
        self.turn[b] = R.norm(R.qmul(R.between(end - mid, wrist - elbow), self.turn[b]))
        return np.linalg.norm(root + wrist - goal, axis=1), pole

    def made(self):
        """In the form of retarget.retarget. A child whose parent has no track keeps its rest turn."""
        sk = self.sk
        local = {}
        for bone, q in self.turn.items():
            i = sk.by[bone]
            p = sk.parent.get(i)
            pn = sk.nodes[p]['name'].split(':')[-1]
            up = self.world(pn) if pn in self.turn else np.broadcast_to(sk.world[p], (self.n, 4))
            v = R.norm(R.qmul(R.qinv(up), q))
            for k in range(1, self.n):
                if np.dot(v[k], v[k - 1]) < 0:
                    v[k] = -v[k]
            local[i] = v
        h = sk.by['Hips']
        p = sk.parent[h]
        pos = R.qrot(R.qinv(np.broadcast_to(sk.world[p], (self.n, 4))), self.hips / self.size - sk.pos[p]) / sk.scale[p]
        return {'rot': local, 'hips': pos, 'hipsNode': h, 'fps': FPS, 'speed': 0}


def fingers(source):
    """How the fingers lie in a quiet hand and in one that holds another (the recordings of CMU have none), as turns seen from the hand."""
    out = []
    for file, at in (('idle/general/male-standing-idle-01', 1.0), ('gestures/greeting/2-people-shaking-hands-part-2-male', 1.9)):
        c = R.load_fbx(Path(source) / 'animations' / f'{file}.fbx')
        f = int(at * c['fps'])
        si = {n: i for i, n in enumerate(c['names'])}
        turn = {n: R.qmul(c['rot'][f, i], R.qinv(c['rest'][i])) for n, i in si.items() if 'Hand' in n}
        # the clip shakes with the right hand; the left one is its mirror image
        out.append({n: R.qmul(R.qinv(turn[n.split('Hand')[0] + 'Hand']), turn[n]) for n in turn if n not in ('LeftHand', 'RightHand')})
    rest, grip = out
    for n in list(grip):
        if n.startswith('Left'):
            grip[n] = grip[n.replace('Left', 'Right')] * np.array([1, -1, -1, 1.0])
    # the recordings have no little finger: it lies like its neighbour
    for shape in out:
        for n in [n for n in shape if 'Ring' in n]:
            shape.setdefault(n.replace('Ring', 'Pinky'), shape[n])
    return rest, grip


def close(body, hold, shapes):
    """Gives a body without fingers its fingers: `hold` (frames) says how much each hand holds."""
    rest, grip = shapes
    for n in rest:
        if n not in body.sk.by:
            continue
        side = 'Left' if n.startswith('Left') else 'Right'
        i, h = body.sk.by[n], body.sk.by[side + 'Hand']
        q = R.slerp(np.broadcast_to(rest[n], (body.n, 4)), np.broadcast_to(grip[n], (body.n, 4)), hold[side][:, None])
        hand = R.qmul(body.turn[side + 'Hand'], R.qinv(np.broadcast_to(body.sk.world[h], (body.n, 4))))
        body.turn[n] = R.norm(R.qmul(R.qmul(hand, q), np.broadcast_to(body.sk.world[i], (body.n, 4))))


def heads_up(body, degrees):
    """The markers on the dancers' caps say that they look at the floor; they looked at each other."""
    for name, share in (('Neck', 0.4), ('Head', 1.0)):
        i = body.sk.by[name]
        t = R.qmul(body.turn[name], R.qinv(np.broadcast_to(body.sk.world[i], (body.n, 4))))
        side = R.qrot(t, np.broadcast_to([1.0, 0, 0], (body.n, 3)))
        a = np.radians(-degrees * share) / 2
        body.turn[name] = R.norm(R.qmul(np.concatenate([side * np.sin(a), np.full((body.n, 1), np.cos(a))], 1), body.turn[name]))


def soft(v, sigma):
    """A gentle mean over neighbouring frames."""
    if sigma <= 0:
        return v
    r = int(sigma * 3)
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / sigma) ** 2)
    k /= k.sum()
    pad = np.concatenate([np.repeat(v[:1], r, 0), v, np.repeat(v[-1:], r, 0)])
    if v.ndim == 1:
        return np.convolve(pad, k, 'valid')
    return np.stack([np.convolve(pad[:, i], k, 'valid') for i in range(v.shape[1])], 1)


def ramp(d, near, far):
    k = np.clip((far - d) / (far - near), 0, 1)
    return k * k * (3 - 2 * k)


SIDES = ('Left', 'Right')
# what a hand may lie on, besides the other's hands
REFS = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm']


def meet(bodies, move=(True, True), near=0.13, far=0.24, gap=0.03, smooth=2.0):
    """Hands that met meet again. Two palms closer than `near` in the recording are pulled together, `far` and more are left alone; a hand on the partner's body keeps its place there."""
    A = bodies
    src = [b.clip for b in bodies]
    where = {}
    for i in (0, 1):
        for s in (0, 1):
            where[i, s] = A[i].palm(SIDES[s])
    grip = {}
    for s in (0, 1):
        for t in (0, 1):
            d = np.linalg.norm(src[0]['palm'][:, s] - src[1]['palm'][:, t], axis=1)
            grip[s, t] = soft(ramp(d, near, far), smooth)
    goal = {}
    for i in (0, 1):
        o = 1 - i
        for s in (0, 1):
            total, sum_ = np.full(len(where[i, s]), 0.25), where[i, s] * 0.25
            for r in REFS:
                j = JOINTS.index(r)
                rel = src[i]['palm'][:, s] - src[o]['pos'][:, j]
                w = np.exp(-((np.linalg.norm(rel, axis=1) / 0.17) ** 2)) * 1.6
                total = total + w
                sum_ = sum_ + (A[o].at(r) + rel) * w[:, None]
            goal[i, s] = sum_ / total[:, None]
    for s in (0, 1):
        for t in (0, 1):
            g = grip[s, t][:, None]
            a, b = goal[0, s], goal[1, t]
            if move == (True, True):
                m = (a + b) / 2
            elif move[0]:
                m = where[1, t]
            else:
                m = where[0, s]
            apart = R.norm(src[0]['palm'][:, s] - src[1]['palm'][:, t]) * gap / 2
            goal[0, s] = a * (1 - g) + (m + apart) * g
            goal[1, t] = b * (1 - g) + (m - apart) * g
    worst = {}
    for i in (0, 1):
        if not move[i]:
            continue
        for s in (0, 1):
            side = SIDES[s]
            push = soft(goal[i, s] - where[i, s], smooth)
            for _ in range(2):
                miss = A[i].reach(side, A[i].at(side + 'Hand') + (where[i, s] + push - A[i].palm(side)))
            worst[f'{i} {side}'] = round(float(np.percentile(miss, 98)), 3)
    held = np.max([g for g in grip.values()], 0)
    err = {}
    for (s, t), g in grip.items():
        on = g > 0.9
        if on.sum() > 5:
            err[SIDES[s][0] + SIDES[t][0]] = (int(on.sum()), round(float(np.percentile(np.linalg.norm(A[0].palm(SIDES[s]) - A[1].palm(SIDES[t]), axis=1)[on], 90)), 3))
    hold = [{SIDES[s]: np.max([grip[(s, t) if i == 0 else (t, s)] for t in (0, 1)], 0) for s in (0, 1)} for i in (0, 1)]
    return hold, {'held': round(float((held > 0.5).mean()), 2), 'palms': err, 'beyond reach': worst}


MOUTH = {'m': (0, 0.045, 0.125), 'f': (0, 0.04, 0.115)}


def middle(q):
    """The heading (about the vertical) of the hips' turns `q`, on average."""
    d = q.mean(0)
    return float(np.arctan2(d[0], d[2]))


def places(body, loop):
    """Where somebody stands at the beginning and at the end, and which way they look: x, z, heading in the pair's space."""
    i = body.sk.by['Hips']
    look = R.qrot(R.qmul(body.turn['Hips'], R.qinv(np.broadcast_to(body.sk.world[i], (body.n, 4)))), np.broadcast_to([0, 0, 1.0], (body.n, 3)))
    if loop:
        return [[float(body.hips[:, 0].mean()), float(body.hips[:, 2].mean()), 0.0]] * 2
    return [[float(body.hips[s, 0].mean()), float(body.hips[s, 2].mean()), middle(look[s])] for s in (slice(0, 4), slice(-4, None))]


def own(body, place):
    """Seen from where that person stood: the app puts them there, and standing goes over into the movement without a jump."""
    x, z, a = place
    q = np.array([0, np.sin(-a / 2), 0, np.cos(-a / 2)])
    body.hips = R.qrot(np.broadcast_to(q, (body.n, 4)), body.hips - np.array([x, 0, z]))
    for n in body.turn:
        body.turn[n] = R.norm(R.qmul(np.broadcast_to(q, (body.n, 4)), body.turn[n]))


def cut(body, a, b):
    for n in body.turn:
        body.turn[n] = body.turn[n][a:b]
    body.hips = body.hips[a:b]
    body.n = b - a


def round_(p, q, blend=7):
    """Two who walk side by side, as a movement that goes round and round on the spot, looking along +z; and how fast they went."""
    n = len(p['rot'])
    best = None
    for i in range(blend, n - 28):
        for j in range(i + 28, min(n, i + 44)):
            d = np.mean([(2 * np.arccos(np.clip(np.abs((c['rot'][i] * c['rot'][j]).sum(1)), 0, 1))).mean() for c in (p, q)])
            if best is None or d < best[0]:
                best = (d, i, j)
    _, i, j = best
    H = JOINTS.index('Hips')
    way = (p['pos'][j, H] - p['pos'][i, H] + q['pos'][j, H] - q['pos'][i, H]) / 2 * [1, 0, 1] / (j - i)
    a = -np.arctan2(way[0], way[2])
    t = np.array([0, np.sin(a / 2), 0, np.cos(a / 2)])
    c0 = (p['pos'][i, H] + q['pos'][i, H]) / 2 * [1, 0, 1]
    for c in (p, q):
        gone = way * (np.arange(n) - i)[:, None]
        for key in ('pos', 'palm'):
            v = c[key] - c0 - gone[:, None]
            c[key] = R.qrot(np.broadcast_to(t, v.shape[:2] + (4,)), v)
        c['rot'] = R.qmul(np.broadcast_to(t, c['rot'].shape), c['rot'])
        k = ramp(-np.arange(j - blend, j), -(j - 1), -(j - blend))
        for key in ('pos', 'palm', 'rot'):
            v = c[key][i:j].copy()
            before = c[key][i - blend:i]
            w = k[:, None, None]
            v[-blend:] = R.slerp(v[-blend:].reshape(-1, 4), before.reshape(-1, 4), np.repeat(k, v.shape[1])[:, None]).reshape(before.shape) if key == 'rot' else v[-blend:] * (1 - w) + before * w
            # three rounds: what is smoothed over neighbouring pictures goes on over the seam, and the one in the middle is kept
            c[key] = np.concatenate([v, v, v, v[:1]])
        c['pace'] = float(np.linalg.norm(way) * FPS)
    return p, q


def spot(body, bone, x, y, z):
    """A place beside a bone, in metres as the body stands at rest (x to its left, z in front)."""
    i = body.sk.by[bone]
    t = R.qmul(body.world(bone), R.qinv(np.broadcast_to(body.sk.world[i], (body.n, 4))))
    return body.at(bone) + R.qrot(t, np.broadcast_to([float(x), y, z], (body.n, 3)))


def mouth(body):
    return spot(body, 'Head', *MOUTH[body.sex])


def frame(a, n):
    """The turn of something that points along `a` and looks as nearly as it can towards `n` (frames x 3)."""
    a = R.norm(a)
    n = R.norm(n - a * np.sum(n * a, 1, keepdims=True))
    return R.from_matrix(np.stack([a, n, np.cross(a, n)], 2))


def lay(body, side, ahead, palm, k):
    """Turns a hand, its fingers with it: they point `ahead`, the palm looks `palm` (directions in the world, frames x 3), by `k`."""
    i = body.sk.by[side + 'Hand']
    now = R.qmul(body.turn[side + 'Hand'], R.qinv(np.broadcast_to(body.sk.world[i], (body.n, 4))))
    rest = frame(np.array([[1.0 if side == 'Left' else -1.0, 0, 0]]), np.array([[0, -1.0, 0]]))
    want = R.qmul(frame(ahead, palm), R.qinv(np.broadcast_to(rest[0], (body.n, 4))))
    by = R.slerp(np.broadcast_to([0, 0, 0, 1.0], now.shape), R.norm(R.qmul(want, R.qinv(now))), k[:, None])
    for n in body.turn:
        if n.startswith(side + 'Hand'):
            body.turn[n] = R.norm(R.qmul(by, body.turn[n]))


def turn_all(body, q):
    """Everything above the hips leans by `q` (frames, 4) about the lower back; the arms come along."""
    for n in body.turn:
        if not any(k in n for k in ('Hips', 'Leg', 'Foot', 'Toe')):
            body.turn[n] = R.norm(R.qmul(q, body.turn[n]))


def kiss(bodies, move=(True, True), on=(1.0, 1.75), off=(5.3, 6.0)):
    """The kiss on our bodies: the mouths meet, her hands lie on his shoulders, his on her back."""
    A, B = bodies
    t = np.arange(A.n) / FPS
    k = ramp(-t, -on[1], -on[0]) * ramp(t, off[0], off[1])
    # both lean until the mouths meet halfway; who may not move is met by the other one
    for _ in range(6):
        ma, mb = mouth(A), mouth(B)
        ahead = np.array([0, 0, 1.0])
        middle = (ma + mb) / 2 if move == (True, True) else (mb if move[0] else ma)
        for i, (body, m, way) in enumerate(((A, ma, -1), (B, mb, 1))):
            if not move[i]:
                continue
            # the lips touch, they do not go through each other
            goal = middle + ahead * way * (0.004 if move == (True, True) else 0.008)
            base = body.at('Spine')
            q = R.between(m - base, goal - base)
            turn_all(body, R.slerp(np.broadcast_to([0, 0, 0, 1.0], q.shape), q, k[:, None]))
            # what the lean leaves: the head goes up or down, towards or away
            left = (goal - mouth(body)) * k[:, None]
            body.hips = body.hips + soft(left * [1, 0, 1], 2)
    for i, (body, other) in enumerate(((A, B), (B, A))):
        if not move[i]:
            continue
        for side, s in (('Left', 1), ('Right', -1)):
            if i == 1:  # on top of the other's shoulders, close to the neck
                goal = spot(other, 'Spine2', -s * 0.125, 0.155, -0.02)
                back = goal - spot(other, 'Spine2', -s * 0.15, 0.175, 0.08)
                lay(body, side, back, np.broadcast_to([0, -1.0, 0], back.shape), k)
            else:  # round the waist, on the small of the back
                goal = spot(other, 'Spine', -s * 0.125, 0.02, -0.075)
            now = body.palm(side)
            for _ in range(3):
                body.reach(side, body.at(side + 'Hand') + (now * (1 - k[:, None]) + goal * k[:, None] - body.palm(side)))
        body.plant(None)
    return [{x: k * 0.25 for x in SIDES}] * 2, {'mouths': [round(float(v), 3) for v in np.percentile(np.linalg.norm(mouth(A) - mouth(B), axis=1)[k > 0.95], [10, 50, 90])]}


def shake(bodies, move=(True, True)):
    """The right hands meet halfway, thumbs up, palm on palm."""
    d = np.linalg.norm(bodies[0].clip['palm'][:, 1] - bodies[1].clip['palm'][:, 1], axis=1)
    k = soft(ramp(d, 0.2, 0.42), 2)
    where = [b.palm('Right') for b in bodies]
    middle = (where[0] + where[1]) / 2 if move == (True, True) else where[1 if move[0] else 0]
    for i, body in enumerate(bodies):
        if not move[i]:
            continue
        way = 1 if i == 0 else -1
        lay(body, 'Right', np.broadcast_to([way * 0.12, -0.12, way * 1.0], (body.n, 3)), np.broadcast_to([way * 1.0, 0.1, 0], (body.n, 3)), k)
        apart = np.array([-way * (0.021 if move == (True, True) else 0.042), 0, 0])
        for _ in range(3):
            goal = where[i] * (1 - k[:, None]) + (middle + apart) * k[:, None]
            body.reach('Right', body.at('RightHand') + goal - body.palm('Right'))
    return [{'Left': k * 0, 'Right': k}] * 2, {'palms': round(float(np.percentile(np.linalg.norm(bodies[0].palm('Right') - bodies[1].palm('Right'), axis=1)[k > 0.95], 90)), 3)}


def pair(a, b, shapes, floor=0.9, chin=0, meet=meet, loop=False, **how):
    """The four halves of a pair: the man leading and the woman following are fitted to each other, then the woman leading and the man following to those."""
    legs = lambda c: np.linalg.norm(c['restP'][c['names'].index('LeftUpLeg')] - c['restP'][c['names'].index('LeftLeg')]) + np.linalg.norm(c['restP'][c['names'].index('LeftLeg')] - c['restP'][c['names'].index('LeftFoot')])
    mine = lambda s: (np.linalg.norm(SKELETON[s].pos[SKELETON[s].by['LeftUpLeg']] - SKELETON[s].pos[SKELETON[s].by['LeftLeg']]) + np.linalg.norm(SKELETON[s].pos[SKELETON[s].by['LeftLeg']] - SKELETON[s].pos[SKELETON[s].by['LeftFoot']])) * HEIGHT[s] / 1.9
    k = {(c, x): mine(x) / legs(s) for c, s in (('a', a), ('b', b)) for x in 'mf'}
    out = {}
    lm, ff = Body(a, 'm', k['a', 'm'], floor), Body(b, 'f', k['b', 'f'], floor)
    hold, report = meet([lm, ff], **how)
    lf, fm = Body(a, 'f', k['a', 'f'], floor), Body(b, 'm', k['b', 'm'], floor)
    meet([lf, ff], move=(True, False), **how)
    meet([lm, fm], move=(False, True), **how)
    for body, h in ((lm, hold[0]), (lf, hold[0]), (fm, hold[1]), (ff, hold[1])):
        if 'LeftHandIndex1' not in body.turn:
            close(body, h, shapes)
        heads_up(body, chin)
    if loop:
        n = (lm.n - 1) // 3
        for body in (lm, lf, fm, ff):
            cut(body, n, 2 * n + 1)
    stand = [places(lm, loop), places(ff, loop)]
    for body, place in ((lm, stand[0]), (lf, stand[0]), (fm, stand[1]), (ff, stand[1])):
        own(body, place[0])
    out['lead'], out['lead.f'], out['follow'], out['follow.f'] = lm, lf, fm, ff
    report['stand'] = {role: [[round(v, 3) for v in x] for x in place] for role, place in zip(('lead', 'follow'), stand)}
    if loop:
        report['pace'] = round(a['pace'] * floor, 3)
    return out, {'legs': round(k['a', 'm'], 3), **report}


def mend(c):
    """Where the markers of a hip or a wrist were lost, the recording jumps about: between the good frames the joint goes smoothly, seen from its neighbour."""
    at = {n: i for i, n in enumerate(c['names'])}
    for name, by, most in (('Hips', 'Spine', 30), ('LeftForeArm', 'LeftArm', 45), ('RightForeArm', 'RightArm', 45), ('LeftHand', 'LeftForeArm', 60), ('RightHand', 'RightForeArm', 60)):
        q = R.norm(R.qmul(R.qinv(c['rot'][:, at[by]]), c['rot'][:, at[name]]))
        step = 2 * np.degrees(np.arccos(np.clip(np.abs((q[1:] * q[:-1]).sum(1)), 0, 1)))
        jumps = np.where(step > most)[0]
        n, i = len(q), 0
        while i < len(jumps):
            j = i
            while j + 1 < len(jumps) and jumps[j + 1] - jumps[j] < 0.6 * FPS:
                j += 1
            a, b = max(jumps[i] - 3, 0), min(jumps[j] + 4, n - 1)
            k = ramp(-np.arange(a, b + 1), -b, -a)[:, None] if b > a else 0
            m = b - a + 1
            q[a:b + 1] = R.slerp(np.broadcast_to(q[a], (m, 4)), np.broadcast_to(q[b], (m, 4)), k)
            i = j + 1
        c['rot'][:, at[name]] = R.norm(R.qmul(c['rot'][:, at[by]], q))
    return c


def cmu(folder, a, b, start, end):
    p, q = (mend(load_cmu(Path(folder) / f'{x}.glb', start, end)) for x in (a, b))
    # the middle of the two is the middle of the pair's space
    mid = (p['pos'][:, 0] + q['pos'][:, 0]) / 2
    c = np.array([(mid[:, 0].min() + mid[:, 0].max()) / 2, 0, (mid[:, 2].min() + mid[:, 2].max()) / 2])
    for x in (p, q):
        x['pos'] = x['pos'] - c
        x['palm'] = x['palm'] - c
    return p, q


def facing(source, a, b, gap, start=0.0, end=None):
    """Two of the owner's clips that belong together, face to face along z, `gap` metres apart (for people whose hips are 1 m high)."""
    base = Path(source) / 'animations'
    return load_mixamo(base / f'{a}.fbx', start, end, 0, (0, 0, -gap / 2)), load_mixamo(base / f'{b}.fbx', start, end, np.pi, (0, 0, gap / 2))


G = 'gestures/'
PAIRS = {
    'Kissing': lambda o: facing(o.source, G + 'affection/kissing-a-shorter-person-for-a-long-period', G + 'affection/kissing-a-taller-person-for-a-long-period', 0.4),
    'Handshake': lambda o: facing(o.source, G + 'greeting/2-people-shaking-hands-part-2-male', G + 'greeting/2-people-shaking-hands-part-1-female', 1.18),
    'Salsa_pair': lambda o: cmu(o.cmu, '60_08', '61_08', 3.2, 54),
    'Arm_in_arm': lambda o: round_(*cmu(o.cmu, '20_02', '21_02', 0, 1.86)),
    'Hand_in_hand': lambda o: round_(*cmu(o.cmu, '22_08', '23_08', 0, 1.83)),
    # found and looked at (2026-12-28), not in the app: `--only` makes them
    'High_five': lambda o: cmu(o.cmu, '20_11', '21_11', 0, 1.9),
    'Chicken_pair': lambda o: cmu(o.cmu, '20_01', '21_01', 0, 10.6),
    'Whirl': lambda o: cmu(o.cmu, '20_10', '21_10', 0, 4.3),
    'Hands_on_shoulders': lambda o: cmu(o.cmu, '22_05', '23_05', 0, 4.3),
    'Pass_a_drink': lambda o: cmu(o.cmu, '22_13', '23_13', 0, 7.6),
}
APP = ('Kissing', 'Handshake', 'Salsa_pair', 'Arm_in_arm')

HOW = {'Kissing': {'floor': 1.0, 'meet': kiss}, 'Handshake': {'floor': 1.0, 'meet': shake}, 'Arm_in_arm': {'chin': 17, 'loop': True}, 'Hand_in_hand': {'chin': 17, 'loop': True}}
DANCERS = {'chin': 17}


DATA = ROOT / 'src/features/avatar/creator3d/engine/pairData.ts'


def data(report):
    """What the app must know about the movements for two."""
    lines = ['/** GENERATED by tools/avatars/build_pairs.py: do not edit. See `pairs.ts`. */', '', '/** Where each of the two stands at the beginning and at the end: x, z and heading in the pair\'s space (metres, radians; heading 0 looks along +z, x is to the left then). */', 'export const PAIR_STAND = {']
    for name, r in report.items():
        lines.append(f"  {name}: {{ lead: {json.dumps(r['stand']['lead'])}, follow: {json.dumps(r['stand']['follow'])} }},")
    lines += ['} as const;', '', '/** Metres a second at which the walk arm in arm was recorded (on our bodies). */', f"export const ARM_IN_ARM_PACE = {report['Arm_in_arm']['pace']};", '', '/** The seconds of the two signings: the pen is taken, it writes from `begin` to `end`, it lies down again. */', f'export const SIGNING = {json.dumps(SIGN)} as const;', '/** Where the pen lies, seen like the points below. */', f"export const PEN_REST = [{REST_X}, {round(PAPER + 0.004, 4)}, {REST_Z}] as const;", '']
    lines += ['/** The tip of the pen 30 times a second, from the hips of who writes: metres to their left, up, in front. */', 'export const PEN_WAY = {']
    for which in ('lead', 'follow'):
        p = pen(which, np.arange(int(SIGN['seconds'] * FPS) + 1) / FPS)
        lines.append(f"  {which}: {json.dumps([round(float(v), 4) for v in p.reshape(-1)], separators=(', ', ': '))},")
    lines += ['} as const;', '']
    return '\n'.join(lines).replace('"', '')


# ---- the signature at the registrar's table
DESK = {'top': 0.768, 'seat': 0.5, 'above': 0.1}  # the table's top and the chair's, and how high the hips are over it (ThreeWorldView: HIP_ABOVE_SEAT)
PAPER = DESK['top'] + 0.03 - DESK['seat'] - DESK['above']  # the page over the hips
WRITE = {'x': -0.03, 'z': 0.46}  # where the signature begins, from the hips: x to the left, z in front
SIGN = {'take': 0.9, 'begin': 1.7, 'end': 5.2, 'down': 6.1, 'seconds': 7.0}


def signature(which, k):
    """The pen's way along a name, `k` 0..1: metres to the right and up the page."""
    k = np.asarray(k, float)
    if which == 'lead':  # a tall first letter, a wave that dies away, and a line back under it
        write, u = np.clip(k / 0.74, 0, 1), np.clip((k - 0.74) / 0.26, 0, 1)
        x = 0.004 + 0.088 * write + 0.0085 * np.sin(write * 2 * np.pi * 5.5) - 0.0085 * np.sin(0)
        y = (0.026 * np.exp(-((write - 0.07) / 0.075) ** 2) + 0.0085 * (1 - 0.55 * write)) * (0.5 - 0.5 * np.cos(write * 2 * np.pi * 5.5)) + 0.014 * np.exp(-((write - 0.62) / 0.05) ** 2)
        return x - u * 0.082, y - 0.011 * np.sin(u * np.pi / 2) - 0.002 * np.sin(u * 7)
    # round letters that lean, a big loop in the middle, and a flourish that runs out to the right
    write, u = np.clip(k / 0.8, 0, 1), np.clip((k - 0.8) / 0.2, 0, 1)
    turn = write * 2 * np.pi * 6
    y = (0.0075 + 0.02 * np.exp(-((write - 0.05) / 0.06) ** 2) + 0.017 * np.exp(-((write - 0.55) / 0.07) ** 2)) * (0.5 - 0.5 * np.cos(turn))
    x = 0.074 * write + 0.007 * np.sin(turn) + 0.3 * y
    return x + 0.045 * u, y + 0.012 * np.sin(u * np.pi) - 0.006 * u


def pen(which, t):
    """Where the tip is, from the hips (x to the left, y up, z in front); up in the air before and after."""
    t = np.asarray(t, float)
    k = np.clip((t - SIGN['begin']) / (SIGN['end'] - SIGN['begin']), 0, 1)
    # a hand begins and ends slowly
    x, y = signature(which, k)
    p = np.stack([WRITE['x'] - x, np.full(len(t), PAPER), WRITE['z'] + y], 1)
    rest = np.array([REST_X, PAPER + 0.004, REST_Z])
    away = ramp(t, SIGN['take'], SIGN['begin']) + ramp(-t, -SIGN['down'], -SIGN['end'])
    lift = np.sin(np.clip(away, 0, 1) * np.pi) * 0.045
    return p * (1 - away[:, None]) + rest * away[:, None] + np.stack([0 * lift, lift, 0 * lift], 1)


REST_X, REST_Z = -0.155, 0.475  # the pen lies on the page to the right of the lines, its other end to the writer


# how far each joint of the right hand is bent (degrees, from the hand): the pen lies between thumb and first finger, the others are folded under
HOLDS_PEN = {f'RightHand{f}{i + 1}': np.array([0, 0, np.sin(np.radians(a) / 2), np.cos(np.radians(a) / 2)])
             for f, bend in (('Index', (38, 82, 105)), ('Middle', (52, 112, 150)), ('Ring', (62, 135, 175)), ('Pinky', (68, 145, 185))) for i, a in enumerate(bend)}


def signing(source, which, sex, shapes):
    c = load_mixamo(Path(source) / 'animations/postures/seated/male-writing-while-seated.fbx', 1.0, None)
    # there and back again: the recording is shorter than a signature takes
    n = len(c['rot']) - 1
    go = n - np.abs(np.arange(int(SIGN['seconds'] * FPS) + 1) % (2 * n) - n)
    for key in ('rot', 'pos', 'palm'):
        c[key] = c[key][go]
    body = Body(c, sex, 1.0, None)
    body.hips = np.zeros((body.n, 3)) + [0, 0.6, 0]
    t = np.arange(body.n) / FPS
    # over the table: from the lower back
    lean = np.radians(-6 if sex == 'm' else -2) * (1 + 0.15 * np.sin(t * 0.9)) / 2
    turn_all(body, np.stack([np.sin(lean), 0 * t, 0 * t, np.cos(lean)], 1))
    heads_up(body, 8)
    # fingers round the pen; the other hand lies flat
    for n in [n for n in body.turn if 'Hand' in n and n not in ('LeftHand', 'RightHand')]:
        del body.turn[n]
    close(body, {'Left': t * 0, 'Right': t * 0 + 1}, (shapes[0], shapes[1] | HOLDS_PEN))
    k = ramp(-t, -SIGN['take'], -0.15) * ramp(t, SIGN['down'], 6.85)
    tip = pen(which, t) + body.hips
    goal = tip + np.array([-0.082, 0.05, -0.092]) * (1.14 if sex == 'm' else 1)
    # the other hand holds the page
    for side, at in (('Right', goal), ('Left', body.hips + np.array([0.19, PAPER + 0.035, 0.4]))):
        far = ((k if side == 'Right' else ramp(-t, -1.0, -0.2) * ramp(t, 6.0, 6.8)))[:, None]
        quiet = body.hips + np.array([-0.2 if side == 'Right' else 0.2, PAPER + 0.045, 0.34])
        if side == 'Right':
            lay(body, side, np.broadcast_to([0.6, -0.12, 0.72], (body.n, 3)), np.broadcast_to([0.8, -0.55, -0.6], (body.n, 3)), k)
        else:
            lay(body, side, np.broadcast_to([-0.45, -0.12, 0.9], (body.n, 3)), np.broadcast_to([0, -1.0, 0], (body.n, 3)), np.full(body.n, 0.9))
        for _ in range(3):
            miss = body.reach(side, quiet * (1 - far) + at * far)
        print('signing', which, sex, side, 'misses by', round(float(miss.max()), 3))
    return body


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--source', required=True)
    ap.add_argument('--cmu', required=True)
    ap.add_argument('--out', default=str(OUT))
    ap.add_argument('--only')
    o = ap.parse_args()
    f = R.ClipFile(SKELETON['m'], 'tools/avatars/build_pairs.py')
    report = {}
    shapes = fingers(o.source)
    for name, make in PAIRS.items():
        if name not in (o.only.split(',') if o.only else APP):
            continue
        a, b = make(o)
        halves, report[name] = pair(a, b, shapes, **HOW.get(name, DANCERS))
        for half, body in halves.items():
            role, _, sex = half.partition('.')
            f.add(f'{name}_{role}' + ('.f' if sex else ''), body.made())
        print(name, json.dumps(report[name]), flush=True)
    if not o.only or 'Signing' in o.only:
        for which in ('lead', 'follow'):
            for sex in 'mf':
                f.add(f'Signing_{which}' + ('.f' if sex == 'f' else ''), signing(o.source, which, sex, shapes).made())
    if not o.only:
        DATA.write_text(data(report))
    size = f.write(Path(o.out) / 'pairs.glb')
    print(len(f.anims), 'halves,', size // 1024, 'KB')


if __name__ == '__main__':
    main()
