"""The man's shoulders in his standing clip lay 1.5 cm in front of his neck on average (the right one 3.2 cm), the woman's 0.3 cm: the owner
saw it (2026-12-22). This turns both collar bones back about the vertical in every key of the clip, so the joints move back by `BACK` metres;
the arms hang from there as they did. Run it once on a new `clips.glb` (it writes `extras.shouldersSettled` and refuses a second run).

    python3 tools/avatars/settle_shoulders.py
"""
import json
import struct
from pathlib import Path

import numpy as np
from scipy.spatial.transform import Rotation as R

FILE = Path(__file__).resolve().parents[2] / 'assets' / 'avatars' / 'clips.glb'
CLIP, BACK = 'Idle', 0.016

raw = bytearray(FILE.read_bytes())
size = struct.unpack('<I', raw[12:16])[0]
doc = json.loads(raw[20:20 + size])
data = raw[28 + size:]
anim = next(a for a in doc['animations'] if a['name'] == CLIP)
if anim.get('extras', {}).get('shouldersSettled'):
    raise SystemExit('done before')
nodes = doc['nodes']
parent = {c: i for i, n in enumerate(nodes) for c in n.get('children', [])}
ACC = {5126: '<f4', 5122: '<i2', 5123: '<u2'}


def view(i):
    a = doc['accessors'][i]
    v = doc['bufferViews'][a['bufferView']]
    w = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4}[a['type']]
    dt = np.dtype(ACC[a['componentType']])
    return np.ndarray((a['count'], w), dt, data, v.get('byteOffset', 0) + a.get('byteOffset', 0), (v.get('byteStride', dt.itemsize * w), dt.itemsize))


tracks = {}
for c in anim['channels']:
    s = anim['samplers'][c['sampler']]
    tracks[c['target']['node'], c['target']['path']] = (view(s['input']).ravel().astype(float), view(s['output']))


def turn_of(i, t):
    """The turn of a node in the model at the time t (keys are close: the nearest two, mixed)."""
    q = np.array(nodes[i].get('rotation', [0, 0, 0, 1]), float)
    if (i, 'rotation') in tracks:
        times, v = tracks[i, 'rotation']
        k = int(np.clip(np.searchsorted(times, t) - 1, 0, max(len(times) - 2, 0)))
        a = v[k] / 32767
        b = v[min(k + 1, len(v) - 1)] / 32767
        f = np.clip((t - times[k]) / max(times[min(k + 1, len(times) - 1)] - times[k], 1e-6), 0, 1)
        q = a * (1 - f) + b * (f if a @ b > 0 else -f)
    r = R.from_quat(q)
    return turn_of(parent[i], t) * r if i in parent else r


for side in ('Left', 'Right'):
    i = next(k for k, n in enumerate(nodes) if n['name'].endswith(side + 'Shoulder'))
    arm = next(n for n in nodes if n['name'].endswith(side + 'Arm'))
    times, keys = tracks[i, 'rotation']
    assert keys.dtype == np.dtype('<i2')
    new = []
    for t, q in zip(times, keys):
        up, own = turn_of(parent[i], t), R.from_quat(q / 32767)
        reach = (up * own).apply(arm['translation'])
        # about the vertical, so that z of the arm's joint falls by BACK
        now = np.arctan2(reach[2], reach[0])
        d = np.hypot(reach[0], reach[2])
        z = np.clip((reach[2] - BACK) / d, -1, 1)
        want = np.arcsin(z) if reach[0] > 0 else np.pi - np.arcsin(z)
        r = up.inv() * R.from_rotvec([0, -(want - now), 0]) * up * own
        u = r.as_quat()
        u = u if u @ (q / 32767) > 0 else -u
        new.append(np.round(u * 32767))
    keys[:] = np.array(new)
anim.setdefault('extras', {})['shouldersSettled'] = BACK
s = json.dumps(doc, separators=(',', ':')).encode()
s += b' ' * (-len(s) % 4)
FILE.write_bytes(struct.pack('<4sII', b'glTF', 2, 28 + len(s) + len(data)) + struct.pack('<I4s', len(s), b'JSON') + s + struct.pack('<I4s', len(data), b'BIN\0') + data)
print('settled', len(s) + len(data) + 28)
