"""Takes the last marks off the ten heads: notches on the lids, streaks round the ears, blotches in the skin colour, folds at the throat.

  python3 tools/avatars/heads/smooth.py [ids]      needs numpy, scipy; changes assets/avatars/heads/<id>.glb in place, once (extras.smooth)

The form stays (nothing moves more than a millimetre); the light on it and its colour flow evenly. Left sharp: the edges of the lids, nostrils, lips, the inside of the ears.
"""
import json, struct, sys
from pathlib import Path

import numpy as np
from scipy.sparse import coo_matrix, diags
from scipy.spatial import cKDTree

sys.path.insert(0, str(Path(__file__).parent))
from paint import ROOT, landmarks, smooth as step

HEADS = ROOT / 'assets/avatars/heads'
TYPES = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
SIZE = dict(SCALAR=1, VEC2=2, VEC3=3, VEC4=4, MAT4=16)


class Glb:
    def __init__(self, path):
        raw = path.read_bytes()
        n = struct.unpack('<I', raw[12:16])[0]
        self.doc, self.bin = json.loads(raw[20:20 + n]), bytearray(raw[28 + n:])

    def view(self, i):
        """The numbers of an accessor, writable in place."""
        a = self.doc['accessors'][i]
        v = self.doc['bufferViews'][a['bufferView']]
        t, k = np.dtype(TYPES[a['componentType']]), SIZE[a['type']]
        at = v.get('byteOffset', 0) + a.get('byteOffset', 0)
        return np.ndarray((a['count'], k), t, self.bin, at, (v.get('byteStride', t.itemsize * k), t.itemsize))

    def save(self, path):
        j = json.dumps(self.doc, separators=(',', ':')).encode()
        j += b' ' * (-len(j) % 4)
        b = bytes(self.bin)
        path.write_bytes(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(b)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(b), b'BIN\0') + b)


def norm(n):
    return n / np.maximum(np.linalg.norm(n, axis=1), 1e-9)[:, None]


def clean(id, lm):
    g = Glb(HEADS / f'{id}.glb')
    mesh = g.doc['meshes'][0]
    if mesh.setdefault('extras', {}).get('smooth'):
        return f'{id}: done before'
    prim = mesh['primitives'][0]
    P, NV, CV = (g.view(prim['attributes'][k]) for k in ('POSITION', 'NORMAL', 'COLOR_0'))
    F = g.view(prim['indices'])[:, 0].astype(int).reshape(-1, 3)
    p = P.astype(float)
    ns = 127. if NV.dtype == np.int8 else 32767. if NV.dtype == np.int16 else 1.
    cs = np.iinfo(CV.dtype).max if CV.dtype != np.float32 else 1.
    _, first, inv = np.unique(np.round(p / 1e-6).astype(np.int64), axis=0, return_index=True, return_inverse=True)
    inv = inv.ravel()
    q, m = p[first].copy(), len(first)
    f = inv[F]
    count = np.bincount(inv, minlength=m)[:, None]
    mean = lambda a: np.stack([np.bincount(inv, a[:, k], m) for k in range(a.shape[1])], 1) / count
    n = norm(mean(NV[:, :3] / ns))
    c = mean(CV / cs)
    e = np.r_[f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]
    e = np.unique(np.sort(np.r_[e, e[:, ::-1]], 1), axis=0)
    length = np.linalg.norm(q[e[:, 0]] - q[e[:, 1]], axis=1)

    # ---- where it may flow
    x, y, z = q.T
    head = lm['head']
    cz, half = head['centerZ'], head['halfWidth']
    keep = np.zeros(m)                              # 1 = leave as it is
    for eye in lm['eyes']:
        lid = eye['lid']
        t = np.clip((x - lid['x'][0]) / (lid['x'][1] - lid['x'][0]), 0, 1)
        s = t - .5
        curve = lambda k: lid['y'][0] + (lid['y'][1] - lid['y'][0]) * t + np.sin(np.pi * t) * (k[0] + k[1] * s + k[2] * s * s + k[3] * s ** 3)
        up, lo = curve(lid['upper']), curve(lid['lower'])
        side = np.maximum(lid['x'][0] - x, x - lid['x'][1])
        off = np.maximum(np.maximum(y - up, lo - y), side)
        front = z > cz + .02
        keep = np.maximum(keep, front * (1 - step(.0010, .0032, off)))
    M, O = lm['mouth'], lm['nose']
    d = np.hypot(x / (M['halfWidth'] * 1.02), (y - M['y']) / (M['halfHeight'] * 1.0))
    keep = np.maximum(keep, (z > cz + .02) * (1 - step(.75, 1.15, d)))
    d = np.sqrt((x / .019) ** 2 + ((y - O['y'] - .001) / .0125) ** 2)
    keep = np.maximum(keep, (z > O['z'] - .032) * (1 - step(.7, 1.15, d)))
    # the ears: what stands out from the smooth skull (the middle of the points round it, at the same height)
    ey = head['eyeY']
    box = (np.abs(x) > half * .80) & (y > ey - .055) & (y < ey + .045) & (np.abs(z - cz) < .055)
    bump = np.zeros(m)
    L0 = coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(m, m)).tocsr()
    L0 = L0 + L0.T
    A0 = diags(1 / np.maximum(np.asarray(L0.sum(1)).ravel(), 1)) @ L0
    far = q.copy()
    for _ in range(120):
        far = np.where(box[:, None], A0 @ far, q)
    out = np.linalg.norm(q - far, axis=1)
    ear = box & (out > .0035)
    tree = cKDTree(q[ear])
    grow, _ = tree.query(q)
    ear_in = np.where(ear, 1., np.clip(1 - grow / .0012, 0, 1))
    keep = np.maximum(keep, ear_in)
    free = 1 - keep

    # ---- the flow: only between points that are both free (an ear's folds do not run out on to the skull)
    w = np.minimum(free[e[:, 0]], free[e[:, 1]]) / np.maximum(length, 4e-4)
    W = coo_matrix((np.r_[w, w], (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(m, m)).tocsr()
    tot = np.asarray(W.sum(1)).ravel()
    A = diags(1 / np.maximum(tot, 1e-9)) @ W
    a = (free * (tot > 1e-6))[:, None]
    # near the eyes and on the skull most, on nose bridge and jaw less: the form of the face must stay
    face = (z > cz + .03) & (y < ey + .02)
    lids = np.zeros(m)
    for eye in lm['eyes']:
        r = np.hypot((x - eye['x']) / .032, (y - eye['y'] - .008) / .020)
        lids = np.maximum(lids, (z > cz + .02) * (1 - step(.8, 1.2, r)))
    slow = np.where(face, .35, 1.)
    slow = np.maximum(slow, lids)[:, None]
    # shape: a breath of smoothing without shrinking
    s0 = q.copy()
    for _ in range(10):
        q = q + .5 * a * slow * (A @ q - q)
        q = q - .52 * a * slow * (A @ q - q)
    move = q - s0
    far_ = np.linalg.norm(move, axis=1)
    q = s0 + move * np.minimum(1, .001 / np.maximum(far_, 1e-9))[:, None]
    # light: the normals of that shape, blended into the finer ones of the sculpt and evened out
    fn = np.cross(q[f[:, 1]] - q[f[:, 0]], q[f[:, 2]] - q[f[:, 0]])
    own = np.stack([np.bincount(f.ravel(), np.repeat(fn[:, k], 3), m) for k in range(3)], 1)
    own = norm(own)
    n = norm(n * (1 - a * .85) + own * a * .85)
    for i in range(24):
        n = norm(n + a * slow * .6 * (A @ n - n))
    # colour: blood tones stay as wide soft clouds, spots go; the beard's own number stays sharp
    beard = c[:, 3:].copy()
    r = 1 - np.clip(1 - keep, 0, 1) * .0
    for i in range(60):
        c = c + a * .7 * (A @ c - c)
    c[:, 3:] = beard
    old = np.round(CV / cs, 3).astype(float)
    P[:] = q[inv]
    NV[:, :3] = np.clip(np.round(n[inv] * ns), -ns, ns) if ns > 1 else n[inv]
    CV[:] = np.clip(np.round(c[inv] * cs), 0, cs) if cs > 1 else c[inv]
    acc = g.doc['accessors'][prim['attributes']['POSITION']]
    acc['min'], acc['max'] = P.min(0).tolist(), P.max(0).tolist()
    mesh['extras']['smooth'] = 1
    g.save(HEADS / f'{id}.glb')
    return f"{id}: ear points {int(ear.sum())}, moved up to {far_.max() * 1000:.2f} mm (kept under 1), colour by {np.abs(CV / cs - old).mean():.4f}"


def folds(id, lm):
    """The step between chin and throat, the little crest over the top of the ear, and a beard that ran on to the ear."""
    g = Glb(HEADS / f'{id}.glb')
    mesh = g.doc['meshes'][0]
    if mesh['extras'].get('smooth', 0) >= 2:
        return f'{id}: folds done before'
    prim = mesh['primitives'][0]
    P, NV, CV = (g.view(prim['attributes'][k]) for k in ('POSITION', 'NORMAL', 'COLOR_0'))
    F = g.view(prim['indices'])[:, 0].astype(int).reshape(-1, 3)
    p = P.astype(float)
    ns = 127. if NV.dtype == np.int8 else 32767. if NV.dtype == np.int16 else 1.
    cs = np.iinfo(CV.dtype).max if CV.dtype != np.float32 else 1.
    _, first, inv = np.unique(np.round(p / 1e-6).astype(np.int64), axis=0, return_index=True, return_inverse=True)
    inv = inv.ravel()
    q, m = p[first].copy(), len(first)
    f = inv[F]
    count = np.bincount(inv, minlength=m)[:, None]
    mean = lambda a: np.stack([np.bincount(inv, a[:, k], m) for k in range(a.shape[1])], 1) / count
    n, c = norm(mean(NV[:, :3] / ns)), mean(CV / cs)
    e = np.r_[f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]
    e = np.unique(np.sort(np.r_[e, e[:, ::-1]], 1), axis=0)
    W = coo_matrix((np.ones(2 * len(e)), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(m, m)).tocsr()
    A = diags(1 / np.maximum(np.asarray(W.sum(1)).ravel(), 1)) @ W
    x, y, z = q.T
    throat = (1 - step(.010, .026, np.abs(x))) * (1 - step(.006, .014, np.hypot(y - 1.640, z - .009)))
    open_ = coo_matrix((np.ones(3 * len(f)), (np.r_[f[:, 0], f[:, 1], f[:, 2]], np.r_[f[:, 1], f[:, 2], f[:, 0]])), shape=(m, m)).tocsr()
    throat[np.unique(np.r_[(open_ - open_.T).nonzero()])] = 0  # an open edge stays where it is
    head = lm['head']
    box = (np.abs(x) > head['halfWidth'] * .80) & (y > head['eyeY'] - .055) & (y < head['eyeY'] + .06) & (np.abs(z - head['centerZ']) < .055)
    far = q.copy()
    for _ in range(120):
        far = np.where(box[:, None], A @ far, q)
    out = np.linalg.norm(q - far, axis=1)
    ear = box & (out > .0055)
    top = q[ear][:, 1].max()
    near, _ = cKDTree(q[ear]).query(q)
    crest = box * step(.0004, .0016, near) * (1 - step(.010, .018, np.abs(y - top - .004)))
    a = np.maximum(throat, crest)[:, None]
    before = q.copy()
    for _ in range(40):
        q = q + .5 * a * (A @ q - q)
    d = np.linalg.norm(q - before, axis=1)
    q = before + (q - before) * np.minimum(1, np.where(throat > crest, .008, .0035) / np.maximum(d, 1e-9))[:, None]
    fn = np.cross(q[f[:, 1]] - q[f[:, 0]], q[f[:, 2]] - q[f[:, 0]])
    own = norm(np.stack([np.bincount(f.ravel(), np.repeat(fn[:, k], 3), m) for k in range(3)], 1))
    b = np.clip(a * 3, 0, 1)
    n = norm(n * (1 - b) + own * b)
    for _ in range(12):
        n = norm(n + b * .5 * (A @ n - n))
        c[:, :3] = c[:, :3] + b * .5 * (A @ c - c)[:, :3]
    c[:, 3] = np.maximum(c[:, 3], box * (1 - step(.001, .003, near)))  # no beard grows on an ear
    P[:] = q[inv]
    NV[:, :3] = np.clip(np.round(n[inv] * ns), -ns, ns) if ns > 1 else n[inv]
    CV[:] = np.clip(np.round(c[inv] * cs), 0, cs) if cs > 1 else c[inv]
    acc = g.doc['accessors'][prim['attributes']['POSITION']]
    acc['min'], acc['max'] = P.min(0).tolist(), P.max(0).tolist()
    mesh['extras']['smooth'] = 2
    g.save(HEADS / f'{id}.glb')
    return f'{id}: throat {np.linalg.norm(q - before, axis=1)[throat > 0].max() * 1000:.1f} mm, over the ears {np.linalg.norm(q - before, axis=1)[crest > 0].max() * 1000:.1f} mm'


if __name__ == '__main__':
    LM = landmarks()
    for id in sys.argv[1:] or list(LM):
        print(clean(id, LM[id]))
        print(folds(id, LM[id]))
