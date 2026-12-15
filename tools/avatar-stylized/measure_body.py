"""Measures a rigged GLB body (T pose, Y up, +Z front, metres) and prints a Markdown report: height, circumferences from horizontal
and arm cross-sections, widths and depths, landmarks, and the skeleton's joint heights and bone lengths.

Used for the owner's new Meshy female candidate (docs/NEW-FEMALE-MODEL-MEASUREMENTS.md); useful for any body when clothes are made
for it outside the app (e.g. in Meshy). Needs only numpy. The source GLB is passed as an argument and is never written anywhere.

    python3 tools/avatar-stylized/measure_body.py /path/to/body.glb > report.md

"circumference (slice)" follows the surface (it dips into a cleavage); "circumference (tape)" is the convex hull of the same slice,
what a tape measure passing over the bust or hips would read. Joint names have a leading "mixamorig:" removed.
"""
import json
import struct
import sys
from collections import defaultdict

import numpy as np


def load_glb(path):
    data = open(path, 'rb').read()
    off, doc, bin_ = 12, None, None
    while off < len(data):
        n, kind = struct.unpack('<I4s', data[off:off + 8])
        if kind == b'JSON':
            doc = json.loads(data[off + 8:off + 8 + n])
        elif kind == b'BIN\0':
            bin_ = data[off + 8:off + 8 + n]
        off += 8 + n
    return doc, bin_


def accessor(doc, bin_, i):
    a = doc['accessors'][i]
    b = doc['bufferViews'][a['bufferView']]
    comps = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
    dtype = {5126: np.float32, 5123: np.uint16, 5125: np.uint32, 5121: np.uint8}[a['componentType']]
    off = b.get('byteOffset', 0) + a.get('byteOffset', 0)
    return np.frombuffer(bin_, dtype=dtype, count=a['count'] * comps, offset=off).reshape(a['count'], comps)


def node_matrix(n):
    x, y, z, w = n.get('rotation', [0, 0, 0, 1])
    rot = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                    [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                    [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
    m = np.eye(4)
    m[:3, :3] = rot * np.array(n.get('scale', [1, 1, 1]))
    m[:3, 3] = n.get('translation', [0, 0, 0])
    return m


def joints_world(doc):
    nodes = doc['nodes']
    parent = {c: i for i, n in enumerate(nodes) for c in n.get('children', [])}
    out, par_name = {}, {}
    for i, n in enumerate(nodes):
        name = n.get('name', '').replace('mixamorig:', '')
        if 'mesh' in n or not name or name.endswith('Armature'):
            continue
        m, j = node_matrix(n), i
        while j in parent:
            j = parent[j]
            m = node_matrix(nodes[j]) @ m
        out[name] = m[:3, 3]
        if i in parent:
            par_name[name] = nodes[parent[i]].get('name', '').replace('mixamorig:', '')
    return out, par_name


class Body:
    def __init__(self, path):
        self.doc, bin_ = load_glb(path)
        prim = self.doc['meshes'][0]['primitives'][0]
        self.v = accessor(self.doc, bin_, prim['attributes']['POSITION']).astype(float)
        self.f = accessor(self.doc, bin_, prim['indices']).reshape(-1, 3).astype(int)
        self.joints, self.parent = joints_world(self.doc)

    def loops(self, h, axis=1):
        """Cross-section at coordinate h along axis; returns closed loops with perimeter and extents."""
        v, f = self.v, self.f
        d = v[f, axis] - h
        cross = ~((d > 0).all(1) | (d <= 0).all(1))
        segs = []
        for t in np.nonzero(cross)[0]:
            pts = []
            for i, j in ((0, 1), (1, 2), (2, 0)):
                p, q = v[f[t, i]], v[f[t, j]]
                if (p[axis] - h) * (q[axis] - h) < 0:
                    pts.append(p + (h - p[axis]) / (q[axis] - p[axis]) * (q - p))
            if len(pts) == 2:
                segs.append(pts)
        key = lambda p: (round(p[0] * 1e5), round(p[1] * 1e5), round(p[2] * 1e5))
        par = {}

        def find(x):
            while par.setdefault(x, x) != x:
                par[x] = par[par[x]]
                x = par[x]
            return x

        for p, q in segs:
            par[find(key(p))] = find(key(q))
        groups = defaultdict(list)
        for p, q in segs:
            groups[find(key(p))].append((p, q))
        out = []
        for g in groups.values():
            pts = np.array([[p, q] for p, q in g]).reshape(-1, 3)
            out.append({'per': sum(np.linalg.norm(p - q) for p, q in g), 'pts': pts})
        return out


def hull_perimeter(pts2):
    pts = sorted(map(tuple, pts2))
    cr = lambda o, a, b: (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    lo, up = [], []
    for p in pts:
        while len(lo) >= 2 and cr(lo[-2], lo[-1], p) <= 0:
            lo.pop()
        lo.append(p)
    for p in reversed(pts):
        while len(up) >= 2 and cr(up[-2], up[-1], p) <= 0:
            up.pop()
        up.append(p)
    h = lo[:-1] + up[:-1]
    return sum(np.hypot(h[i][0] - h[(i + 1) % len(h)][0], h[i][1] - h[(i + 1) % len(h)][1]) for i in range(len(h)))


def pick(loops, cond):
    c = [l for l in loops if l['per'] > 0.1 and cond(l['pts'])]
    return max(c, key=lambda l: l['per']) if c else None


def torso_at(body, h):
    """The loop that straddles the centre line (the trunk); arms are excluded below the shoulders."""
    l = pick(body.loops(h), lambda p: p[:, 0].min() < -0.01 and p[:, 0].max() > 0.01 and abs(p[:, 0].mean()) < 0.02)
    if l is None:
        return None
    p = l['pts']
    inner = p[np.abs(p[:, 0]) < 0.2]
    return {'slice': l['per'], 'tape': hull_perimeter(inner[:, [0, 2]]), 'w': p[:, 0].max() - p[:, 0].min(),
            'd': p[:, 2].max() - p[:, 2].min(), 'front': p[:, 2].max(), 'back': p[:, 2].min()}


def cm(x, nd=1):
    return f'{x * 100:.{nd}f}'


def main(path):
    b = Body(path)
    v = b.v
    H = v[:, 1].max() - v[:, 1].min()
    out = []
    w = out.append
    w('## 1. General')
    w(f'- Triangles {len(b.f)}, vertices {len(v)}; height **{cm(H)} cm** (floor to top of head); T-pose span (finger tip to finger tip) **{cm(v[:, 0].max() - v[:, 0].min())} cm**.')
    w(f'- Bounding box: x {cm(v[:, 0].min())} … {cm(v[:, 0].max())}, y {cm(v[:, 1].min())} … {cm(v[:, 1].max())}, z {cm(v[:, 2].min())} … {cm(v[:, 2].max())} (cm). +X is the body\'s left, +Z is the front.')

    # crotch: lowest height where the two legs are one loop
    lo, hi = 0.85, 1.0
    for _ in range(14):
        mid = (lo + hi) / 2
        n = len([l for l in b.loops(mid) if l['per'] > 0.2])
        lo, hi = (mid, hi) if n >= 2 else (lo, mid)
    crotch = hi

    w('\n## 2. Trunk, every 2 cm (cm; "front"/"back" = z of the surface, front positive)')
    w('| height | slice | tape | width | depth | front | back |\n|---|---|---|---|---|---|---|')
    trunk = {}
    for h in np.arange(0.94, 1.341, 0.02):
        t = torso_at(b, round(h, 3))
        if t:
            trunk[round(h, 3)] = t  # above 1.34 the arms join the trunk: not measured
            w(f"| {cm(h, 0)} | {cm(t['slice'])} | {cm(t['tape'])} | {cm(t['w'])} | {cm(t['d'])} | {cm(t['front'])} | {cm(t['back'])} |")

    fine = {round(h, 3): torso_at(b, round(h, 3)) for h in np.arange(0.93, 1.341, 0.005)}
    fine = {k: t for k, t in fine.items() if t}
    waist_h = min((k for k in fine if 1.10 <= k <= 1.24), key=lambda k: fine[k]['slice'])
    hip_h = max((k for k in fine if crotch + 0.005 <= k <= 1.0), key=lambda k: fine[k]['tape'])
    bust_h = max((k for k in fine if 1.26 <= k <= 1.34), key=lambda k: fine[k]['tape'])
    m = (v[:, 1] > 1.2) & (v[:, 1] < 1.36) & (np.abs(v[:, 0]) < 0.2)
    apex = v[m][np.argmax(v[m, 2])]
    under = torso_at(b, 1.24)

    w('\n## 3. Landmarks')
    w('| landmark | height (cm) | circumference (cm) | note |\n|---|---|---|---|')
    w(f"| Top of head | {cm(H)} | | |")
    w(f"| Crotch (legs join) | {cm(crotch)} | | inseam = this value |")
    w(f"| Hip, widest (tape) | {cm(hip_h)} | {cm(fine[hip_h]['tape'])} | slice {cm(fine[hip_h]['slice'])}; width {cm(fine[hip_h]['w'])}, depth {cm(fine[hip_h]['d'])} |")
    w(f"| Waist, narrowest | {cm(waist_h)} | {cm(fine[waist_h]['slice'])} | width {cm(fine[waist_h]['w'])}, depth {cm(fine[waist_h]['d'])} |")
    w(f"| Underbust (fixed 124) | 124.0 | {cm(under['tape'])} | slice {cm(under['slice'])} |")
    w(f"| Bust, fullest (tape) | {cm(bust_h)} | {cm(fine[bust_h]['tape'])} | slice {cm(fine[bust_h]['slice'])}; width {cm(fine[bust_h]['w'])}, depth {cm(fine[bust_h]['d'])} |")
    w(f"| Bust apex (most forward point) | {cm(apex[1])} | | x = ±{cm(abs(apex[0]))} (apex distance {cm(2 * abs(apex[0]))}), z = {cm(apex[2])} |")

    w('\n## 4. Neck and head, every 2 cm')
    w('| height | circumference | width | depth |\n|---|---|---|---|')
    for h in np.arange(1.40, 1.711, 0.02):
        l = pick(b.loops(round(h, 3)), lambda p: abs(p[:, 0].mean()) < 0.02 and p[:, 0].max() - p[:, 0].min() < 0.3)
        if l:
            p = l['pts']
            w(f"| {cm(h, 0)} | {cm(l['per'])} | {cm(p[:, 0].max() - p[:, 0].min())} | {cm(p[:, 2].max() - p[:, 2].min())} |")

    w('\n## 5. Left arm, every 2 cm out from the centre line (cross-section across the arm)')
    w('| x from centre | circumference | height range | depth range |\n|---|---|---|---|')
    for x in np.arange(0.12, 0.621, 0.02):
        l = pick(b.loops(round(x, 3), axis=0), lambda p: p[:, 1].min() > 1.2)
        if l:
            p = l['pts']
            w(f"| {cm(x, 0)} | {cm(l['per'])} | {cm(p[:, 1].min())} … {cm(p[:, 1].max())} | {cm(p[:, 2].min())} … {cm(p[:, 2].max())} |")

    w('\n## 6. Left leg, every 4 cm (one leg) and both legs together (tape)')
    w('| height | one leg | width | depth | both legs (tape) |\n|---|---|---|---|---|')
    for h in np.arange(0.02, crotch, 0.04):
        h = round(h, 3)
        loops = b.loops(h)
        l = pick(loops, lambda p: p[:, 0].mean() > 0.02)
        allp = np.concatenate([x['pts'] for x in loops if x['per'] > 0.1])
        both = hull_perimeter(allp[np.abs(allp[:, 0]) < 0.3][:, [0, 2]])
        if l:
            p = l['pts']
            w(f"| {cm(h, 0)} | {cm(l['per'])} | {cm(p[:, 0].max() - p[:, 0].min())} | {cm(p[:, 2].max() - p[:, 2].min())} | {cm(both)} |")
    sole = v[(v[:, 1] < 0.08) & (v[:, 0] > 0.02)]
    w(f"\nFoot (left): length {cm(sole[:, 2].max() - sole[:, 2].min())}, width {cm(sole[:, 0].max() - sole[:, 0].min())} (z {cm(sole[:, 2].min())} … {cm(sole[:, 2].max())}).")

    w('\n## 7. Skeleton (rest pose, world position in cm and bone length to the parent)')
    w('| joint | x | y | z | length to parent |\n|---|---|---|---|---|')
    kids = defaultdict(list)
    for name, pn in b.parent.items():
        if name in b.joints:
            kids[pn if pn in b.joints else None].append(name)

    def walk(name, depth):
        pos, pn = b.joints[name], b.parent.get(name)
        ln = cm(np.linalg.norm(pos - b.joints[pn])) if pn in b.joints else ''
        w(f"| {'· ' * depth}{name} | {cm(pos[0])} | {cm(pos[1])} | {cm(pos[2])} | {ln} |")
        for c in sorted(kids[name], key=lambda n: (-b.joints[n][1] if depth < 3 else 0, n)):
            walk(c, depth + 1)

    for root in kids[None]:
        walk(root, 0)
    print('\n'.join(out))


if __name__ == '__main__':
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
