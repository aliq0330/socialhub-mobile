"""Moves humanoid clips (FBX, Mixamo bone names) onto the skeletons of our own models.

Library for `tools/avatars/build_clips.py` and `tools/games/korebe/build_clips.py`. The clips come from the owner's choice, the public
repository SeedeXR/fbx-animations-curated (MIT); the FBX files are never committed here (docs/ANIMATIONS.md).

How: every bone's turn in the world, measured from the clip's own T-pose, is put on the same bone of our model. Limbs whose rest direction
differs (an arm that hangs a little lower in the bind pose) are first swung to the clip's rest direction, so an arm that points forward in the
clip points forward on our model too. Only rotations and the hips' movement are written (bone lengths stay the model's own).

Needs a Python with `bpy`, `numpy`.
"""
import json
import struct
from pathlib import Path

import numpy as np

P = 'mixamorig:'
CORE = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head'] + [s + b for s in ('Left', 'Right') for b in ('Shoulder', 'Arm', 'ForeArm', 'Hand', 'UpLeg', 'Leg', 'Foot', 'ToeBase')]
# bone -> the bone it points at: only these are swung to the clip's rest direction
AIM = {s + a: s + b for s in ('Left', 'Right') for a, b in (('Arm', 'ForeArm'), ('ForeArm', 'Hand'), ('UpLeg', 'Leg'), ('Leg', 'Foot'))}


# ---- quaternions, x y z w, arrays of shape (..., 4)
def qmul(a, b):
    ax, ay, az, aw = np.moveaxis(a, -1, 0)
    bx, by, bz, bw = np.moveaxis(b, -1, 0)
    return np.stack([aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx, aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz], -1)


def qinv(q):
    return q * np.array([-1, -1, -1, 1.0])


def qrot(q, v):
    u, w = q[..., :3], q[..., 3:]
    t = 2 * np.cross(u, v)
    return v + w * t + np.cross(u, t)


def norm(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def between(a, b):
    a, b = norm(a), norm(b)
    q = np.concatenate([np.cross(a, b), np.sum(a * b, -1, keepdims=True) + 1], -1)
    return norm(q)


def from_matrix(m):
    """(..., 3, 3) rotation (columns may be scaled) to a quaternion."""
    m = np.asarray(m, float)
    m = m / np.linalg.norm(m, axis=-2, keepdims=True)
    t = np.stack([1 + m[..., 0, 0] - m[..., 1, 1] - m[..., 2, 2], 1 - m[..., 0, 0] + m[..., 1, 1] - m[..., 2, 2], 1 - m[..., 0, 0] - m[..., 1, 1] + m[..., 2, 2], 1 + m[..., 0, 0] + m[..., 1, 1] + m[..., 2, 2]], -1)
    i = np.argmax(t, -1)
    o = np.zeros(m.shape[:-2] + (4,))
    a, b, c = m[..., 2, 1] - m[..., 1, 2], m[..., 0, 2] - m[..., 2, 0], m[..., 1, 0] - m[..., 0, 1]
    d, e, f = m[..., 1, 0] + m[..., 0, 1], m[..., 0, 2] + m[..., 2, 0], m[..., 2, 1] + m[..., 1, 2]
    cases = [np.stack([t[..., 0], d, e, a], -1), np.stack([d, t[..., 1], f, b], -1), np.stack([e, f, t[..., 2], c], -1), np.stack([a, b, c, t[..., 3]], -1)]
    for k in range(4):
        o = np.where((i == k)[..., None], cases[k], o)
    return norm(o)


def slerp(a, b, t):
    b = np.where(np.sum(a * b, -1, keepdims=True) < 0, -b, b)
    return norm(a * (1 - t) + b * t)


# ---- the clip
_cache = {}


def load_fbx(path):
    """World rotations and hips of every frame, y up, facing +z."""
    path = str(path)
    if path in _cache:
        return _cache[path]
    import bpy

    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=path, ignore_leaf_bones=True, automatic_bone_orientation=False)
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    act = arm.animation_data.action
    fps = bpy.context.scene.render.fps / bpy.context.scene.render.fps_base
    a, b = (int(round(v)) for v in act.frame_range)
    up = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]], float)
    names = [x.name for x in arm.data.bones]
    short = [n.split(':')[-1] for n in names]

    def mats(get):
        return np.array([up @ np.array(get(n).to_3x3()) for n in names]), np.array([up @ np.array(get(n).to_translation()) for n in names])

    w = arm.matrix_world.copy()
    rest_m, rest_p = mats(lambda n: w @ arm.data.bones[n].matrix_local)
    rot, hips = [], []
    h = short.index('Hips')
    for f in range(a, b + 1):
        bpy.context.scene.frame_set(f)
        w = arm.matrix_world.copy()
        m, p = mats(lambda n: w @ arm.pose.bones[n].matrix)
        rot.append(from_matrix(m))
        hips.append(p[h])
    out = {'fps': fps, 'names': short, 'rest': from_matrix(rest_m), 'restP': rest_p, 'rot': np.array(rot), 'hips': np.array(hips), 'restHips': rest_p[h]}
    _cache[path] = out
    return out


# ---- our models
def read_glb(path):
    data = Path(path).read_bytes()
    n = struct.unpack('<I', data[12:16])[0]
    doc = json.loads(data[20:20 + n])
    return doc, data[28 + n:] if len(data) > 28 + n else b''


class Skeleton:
    def __init__(self, path):
        self.doc, self.bin = read_glb(path)
        nodes = self.doc['nodes']
        self.nodes = nodes
        self.parent = {c: i for i, n in enumerate(nodes) for c in n.get('children', [])}
        self.world = {}
        self.pos = {}
        self.scale = {}
        for i in range(len(nodes)):
            self._place(i)
        self.by = {n.get('name', '').split(':')[-1]: i for i, n in enumerate(nodes)}

    def _place(self, i):
        if i in self.world:
            return
        n = self.nodes[i]
        q = np.array(n.get('rotation', [0, 0, 0, 1]), float)
        t = np.array(n.get('translation', [0, 0, 0]), float)
        s = np.array(n.get('scale', [1, 1, 1]), float)
        p = self.parent.get(i)
        if p is None:
            self.world[i], self.pos[i], self.scale[i] = q, t, s
        else:
            self._place(p)
            self.world[i] = norm(qmul(self.world[p], q))
            self.pos[i] = self.pos[p] + qrot(self.world[p], t * self.scale[p])
            self.scale[i] = self.scale[p] * s


def overlay(clip, other, bones, anchor, start=0.0, end=None, share=1.0):
    """The clip with some bones (and their fingers) from another one, carried by `anchor` (the upper back); the other one is stretched to the same length."""
    names = clip['names']
    fps = other['fps']
    a = int(start * fps)
    b = len(other['rot']) - 1 if end is None else min(len(other['rot']) - 1, int(end * fps))
    n = len(clip['rot'])
    at = a + (np.arange(n) / max(1, n - 1) * (b - a) if b > a else np.zeros(n))
    lo = np.floor(at).astype(int)
    hi = np.minimum(lo + 1, max(a, b))
    rot = clip['rot'].copy()
    si, oi = {x: i for i, x in enumerate(names)}, {x: i for i, x in enumerate(other['names'])}
    fingers = [x for x in names if any(x.startswith(k) and x != k for k in bones if k.endswith('Hand'))]

    def turn(c, r, j):
        return qmul(r[:, j], qinv(c['rest'][j]))

    base = turn(clip, clip['rot'], si[anchor])
    for x in [*bones, *fingers]:
        if x not in si or x not in oi:
            continue
        o = slerp(other['rot'][lo], other['rot'][hi], (at - lo)[:, None, None])
        rel = qmul(qinv(turn(other, o, oi[anchor])), turn(other, o, oi[x]))
        q = norm(qmul(qmul(base, rel), np.broadcast_to(clip['rest'][si[x]], (n, 4))))
        rot[:, si[x]] = q if share >= 1 else slerp(rot[:, si[x]], q, share)
    return {**clip, 'rot': rot}


def tile(clip, times):
    """The clip several times in a row, still walking on."""
    step = clip['hips'][-1] - clip['hips'][0]
    step[1] = 0
    return {**clip, 'rot': np.concatenate([clip['rot'][: -1]] * times), 'hips': np.concatenate([clip['hips'][:-1] + step * k for k in range(times)])}


def retarget(clip, sk, fingers=True, start=0.0, end=None, loop=True, place='trend', blend=0.25, speed=1.0, arms=None):
    """{node index: (frames, 4) local rotations}, hips positions (frames, 3), fps. `place`: 'trend' takes the steady travel out, 'lock' holds the hips over one point, 'keep' leaves them."""
    fps = clip['fps']
    a = int(round(start * fps))
    b = len(clip['rot']) if end is None else min(len(clip['rot']), int(round(end * fps)) + 1)
    src = clip['rot'][a:b].copy()
    hips = clip['hips'][a:b].copy()
    if loop and blend > 0 and len(src) > 8:
        # the last moments bend towards the first picture, so that the loop has no jump
        n = min(int(blend * fps), len(src) // 3)
        for k in range(n):
            t = ((k + 1) / n) ** 2 * (3 - 2 * (k + 1) / n)
            i = len(src) - n + k
            src[i] = slerp(src[i], src[0], t)
            hips[i, 1] = hips[i, 1] * (1 - t) + hips[0, 1] * t
    names = clip['names']
    si = {n: i for i, n in enumerate(names)}
    delta = {}
    for name, i in sk.by.items():
        if name not in si or (not fingers and name not in CORE):
            continue
        j = si[name]
        rest = sk.world[i]
        d = AIM.get(name)
        if d and d in sk.by and d in si:
            want = clip['restP'][si[d]] - clip['restP'][j]
            have = sk.pos[sk.by[d]] - sk.pos[i]
            rest = qmul(between(have, want), rest)
        turn = qmul(src[:, j], qinv(clip['rest'][j]))
        delta[i] = norm(qmul(turn, np.broadcast_to(rest, turn.shape)))
    if arms:
        arms(sk, delta)
    # world turns to local ones; a bone without a track follows its parent as it does at rest
    world, local = {}, {}
    frames = len(src)

    def solve(i):
        if i in world:
            return world[i]
        p = sk.parent.get(i)
        up = solve(p) if p is not None else np.broadcast_to([0, 0, 0, 1.0], (frames, 4))
        if i in delta:
            world[i] = delta[i]
            local[i] = norm(qmul(qinv(up), delta[i]))
        else:
            world[i] = norm(qmul(up, np.broadcast_to(np.array(sk.nodes[i].get('rotation', [0, 0, 0, 1]), float), (frames, 4))))
        return world[i]

    for i in delta:
        solve(i)
    for i in local:
        q = local[i]
        for k in range(1, frames):
            if np.dot(q[k], q[k - 1]) < 0:
                q[k] = -q[k]
    h = sk.by['Hips']
    ratio = sk.pos[h][1] / clip['restHips'][1]
    move = (hips - clip['restHips']) * ratio
    gone = (len(hips) - 1) / fps
    travel = float(np.hypot(*(move[-1] - move[0])[[0, 2]]) / gone) if gone > 0 else 0.0
    for x in (0, 2):
        if place == 'trend':
            move[:, x] -= np.linspace(0, move[-1, x] - move[0, x], frames)
            move[:, x] -= np.mean(move[:, x])
        elif place == 'lock':
            move[:, x] = 0
    p = sk.parent.get(h)
    pos = sk.pos[h] + move
    if p is not None:
        pos = qrot(qinv(np.broadcast_to(sk.world[p], (frames, 4))), pos - sk.pos[p]) / sk.scale[p]
    return {'rot': local, 'hips': pos, 'hipsNode': h, 'fps': fps * speed, 'speed': travel * speed}


# ---- the file
def left_ahead(sk, made):
    """How far the left foot stands in front of the right one, picture by picture."""
    n = len(made['hips'])
    world, pos = {}, {}

    def go(i):
        if i in pos:
            return
        node = sk.nodes[i]
        q = made['rot'].get(i, np.broadcast_to(np.array(node.get('rotation', [0, 0, 0, 1]), float), (n, 4)))
        t = np.broadcast_to(np.array(node.get('translation', [0, 0, 0]), float), (n, 3))
        p = sk.parent.get(i)
        if p is None:
            world[i], pos[i] = q, t
            return
        go(p)
        world[i] = norm(qmul(world[p], q))
        pos[i] = pos[p] + qrot(world[p], t * sk.scale[p])

    for f in ('LeftFoot', 'RightFoot'):
        go(sk.by[f])
    return pos[sk.by['LeftFoot']][:, 2] - pos[sk.by['RightFoot']][:, 2]


def left_first(sk, made, at=0.0):
    """A walk or a run that begins with the left foot furthest in front (or has it there at the share `at` of its step): clips made this way can take over from each other in the middle of a step."""
    ahead = left_ahead(sk, made)[:-1]
    k = (int(np.argmax(ahead)) - round(at * len(ahead))) % len(ahead)

    def turned(a):
        return np.concatenate([a[k:-1], a[:k], a[k:k + 1]])

    rot = {i: turned(q) for i, q in made['rot'].items()}
    for q in rot.values():
        for j in range(1, len(q)):
            if np.dot(q[j], q[j - 1]) < 0:
                q[j] = -q[j]
    return {**made, 'rot': rot, 'hips': turned(made['hips'])}


def thin(times, values, limit):
    """Leaves out keys that lie on the line between their neighbours. `limit` in the value's own unit."""
    keep = [0]
    i = 0
    n = len(times)
    while i < n - 1:
        j = i + 2
        best = i + 1
        while j < n and j - i <= 24:
            t = ((times[i + 1:j] - times[i]) / (times[j] - times[i]))[:, None]
            line = values[i] * (1 - t) + values[j] * t
            if values.shape[1] == 4:
                line = norm(line)
            if np.max(np.abs(line - values[i + 1:j])) > limit:
                break
            best = j
            j += 1
        keep.append(best)
        i = best
    return np.array(keep)


class ClipFile:
    """Writes a skeleton and its clips: rotations as normalised 16 bit numbers, only the keys that matter."""

    def __init__(self, sk, generator, limit=0.0022):
        self.sk, self.generator, self.limit = sk, generator, limit
        self.bin, self.views, self.acc, self.anims, self.times, self.report = bytearray(), [], [], [], {}, {}

    def _add(self, arr, kind, comp, norm_=False, bounds=False):
        while len(self.bin) % 4:
            self.bin.append(0)
        raw = arr.tobytes()
        self.views.append({'buffer': 0, 'byteOffset': len(self.bin), 'byteLength': len(raw)})
        self.bin += raw
        a = {'bufferView': len(self.views) - 1, 'componentType': comp, 'count': len(arr), 'type': kind}
        if norm_:
            a['normalized'] = True
        if bounds:
            a['min'], a['max'] = [float(arr.min())], [float(arr.max())]
        self.acc.append(a)
        return len(self.acc) - 1

    def _time(self, t):
        key = t.tobytes()
        if key not in self.times:
            self.times[key] = self._add(t, 'SCALAR', 5126, bounds=True)
        return self.times[key]

    def add(self, name, r):
        times = np.arange(len(r['hips'])) / r['fps']
        samplers, channels = [], []

        def track(node, path, values, limit):
            k = thin(times, values, limit)
            if len(k) == 2 and np.max(np.abs(values[0] - values[-1])) < limit:
                k = k[:1]
            t = times[k].astype(np.float32)
            v = values[k]
            out = self._add(np.round(np.clip(v, -1, 1) * 32767).astype(np.int16), 'VEC4', 5122, True) if path == 'rotation' else self._add(v.astype(np.float32), 'VEC3', 5126)
            samplers.append({'input': self._time(t), 'output': out, 'interpolation': 'LINEAR'})
            channels.append({'sampler': len(samplers) - 1, 'target': {'node': int(node), 'path': path}})

        for node, q in sorted(r['rot'].items()):
            rest = np.array(self.sk.nodes[node].get('rotation', [0, 0, 0, 1]), float)
            # a finger that never leaves its rest pose needs no track
            if np.max(1 - np.abs(q @ rest)) < 1e-6:
                continue
            track(node, 'rotation', q, self.limit)
        track(r['hipsNode'], 'translation', r['hips'], 0.0012)
        # every clip ends at its own length, also when the last key was thinned away
        self.anims.append({'name': name, 'samplers': samplers, 'channels': channels})
        self.report[name] = round(float(times[-1]), 3)

    def write(self, path):
        nodes = [{k: v for k, v in n.items() if k not in ('mesh', 'skin')} for n in self.sk.doc['nodes']]
        doc = {'asset': {'version': '2.0', 'generator': self.generator}, 'scene': self.sk.doc.get('scene', 0), 'scenes': self.sk.doc['scenes'], 'nodes': nodes, 'animations': self.anims, 'accessors': self.acc, 'bufferViews': self.views, 'buffers': [{'byteLength': len(self.bin)}]}
        j = json.dumps(doc, separators=(',', ':')).encode()
        j += b' ' * (-len(j) % 4)
        b = bytes(self.bin) + b'\0' * (-len(self.bin) % 4)
        Path(path).write_bytes(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(b)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(b), b'BIN\0') + b)
        return len(j) + len(b) + 28
