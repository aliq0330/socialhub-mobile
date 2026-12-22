#!/usr/bin/env python3
"""Turns models that are already in this repository into the light files of ENKAZ.

    python3 enkaz/tools/build_assets.py          needs numpy, pillow, fast-simplification

people_*.bin  the ninja costume (body, gloves) with its skeleton and a few movements, for drawing all people in one call
cars.bin      three CC0 cars of SocialHub Racing, reduced; tex/ and cars/ their pictures and five wall and road pictures
Sources and licences: enkaz/THIRD_PARTY.md
"""
import json, os, struct
import numpy as np
from PIL import Image
import fast_simplification
ROOT = os.path.normpath(os.path.join(os.path.dirname(__file__), '..', '..')); OUT = os.path.join(ROOT, 'enkaz', 'assets')
CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}; NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}

class Glb:
    def __init__(s, path):
        b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; s.j = json.loads(b[20:20 + n]); s.b = b[28 + n:]
    def acc(s, i):
        a = s.j['accessors'][i]; v = s.j['bufferViews'][a['bufferView']]; T = CT[a['componentType']]; c = NC[a['type']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); st = v.get('byteStride', 0) or T().nbytes * c
        raw = np.frombuffer(s.b, np.uint8, count=st * (a['count'] - 1) + T().nbytes * c, offset=o); idx = np.arange(a['count'])[:, None] * st + np.arange(T().nbytes * c)[None]; r = np.frombuffer(raw[idx].tobytes(), T).reshape(a['count'], c)
        return r.astype(np.float32) / np.iinfo(T).max if a.get('normalized') else r
    def node(s, name): return next(i for i, n in enumerate(s.j['nodes']) if n.get('name') == name)
def qmat(q): x, y, z, w = q; return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
def qmul(a, b): ax, ay, az, aw = a; bx, by, bz, bw = b; return np.array([aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx, aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz])
def write(name, head, bufs):
    js = json.dumps(head, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
    with open(os.path.join(OUT, name), 'wb') as f:
        f.write(struct.pack('<I', len(js))); f.write(js)
        for b in bufs: b = b.tobytes(); f.write(b); f.write(b'\0' * (-len(b) % 4))
    print(name, os.path.getsize(os.path.join(OUT, name)) // 1024, 'KB')

KEEP = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head'] + [s + n for s in ('Left', 'Right') for n in ('Shoulder', 'Arm', 'ForeArm', 'Hand', 'UpLeg', 'Leg', 'Foot', 'ToeBase')]
CLIPS = ['Idle', 'Run', 'Victory', 'Celebrate']; FPS = 30

def fewer(V, F, n):
    """The same skin with fewer triangles, made only of vertices that exist (so weights and pictures still fit)."""
    from scipy.spatial import cKDTree
    W, back = np.unique(np.round(V, 4), axis=0, return_inverse=True); v, f = fast_simplification.simplify(W.astype(np.float32), back.reshape(-1)[F].astype(np.int32), 1 - n / len(F), agg=5); i = cKDTree(V).query(v)[1][f]; return i[(i[:, 0] != i[:, 1]) & (i[:, 1] != i[:, 2]) & (i[:, 0] != i[:, 2])]
def people(sex):
    g = Glb(f'{ROOT}/assets/avatars/clothes/{sex}_top_ninja.glb'); body = Glb(f'{ROOT}/assets/avatars/bodies/{sex}.glb'); clips = Glb(f'{ROOT}/assets/avatars/clips.glb')
    nodes = g.j['nodes']; parent = {c: i for i, n in enumerate(nodes) for c in n.get('children', [])}
    short = lambda n: n.replace('mixamorig:', '').replace('mixamorig', '')
    def world(i):
        n = nodes[i]; M = np.eye(4); M[:3, :3] = qmat(n.get('rotation', [0, 0, 0, 1])) * np.array(n.get('scale', [1, 1, 1])); M[:3, 3] = n.get('translation', [0, 0, 0]); return world(parent[i]) @ M if i in parent else M
    byname = {short(n.get('name', '')): i for i, n in enumerate(nodes)}; joints = [k for k in KEEP if k in byname]; J = {k: i for i, k in enumerate(joints)}
    def up(i):
        while i is not None and short(nodes[i].get('name', '')) not in J: i = parent.get(i)
        return i
    def owner(name):
        i = up(byname[name]); return J[short(nodes[i]['name'])] if i is not None else 0
    def skin(gl, pick=None):
        me = gl.j['meshes'][0]['primitives'][0]; at = me['attributes']; P, N = gl.acc(at['POSITION']).astype(np.float64), gl.acc(at['NORMAL']).astype(np.float64); sk = gl.j['skins'][0]; jn, wt = gl.acc(at['JOINTS_0']).astype(int), gl.acc(at['WEIGHTS_0']).astype(np.float64)
        if wt.max() > 1.5: wt = wt / wt.sum(1, keepdims=True)
        wt = wt / wt.sum(1, keepdims=True); ib = gl.acc(sk['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1); names = [short(gl.j['nodes'][k]['name']) for k in sk['joints']]; M = np.stack([world(byname[n]) @ ib[i] for i, n in enumerate(names)])
        Mv = np.einsum('vk,vkij->vij', wt, M[jn]); p = np.einsum('vij,vj->vi', Mv[:, :3, :3], P) + Mv[:, :3, 3]; nn = np.einsum('vij,vj->vi', Mv[:, :3, :3], N); nn /= np.linalg.norm(nn, axis=1, keepdims=True) + 1e-9
        own = np.array([owner(n) for n in names]); uv = gl.acc(at['TEXCOORD_0']) if 'TEXCOORD_0' in at else np.zeros((len(P), 2)); F = gl.acc(me['indices']).reshape(-1, 3).astype(int)
        if pick: F = F[np.isin(own[jn[np.arange(len(jn)), wt.argmax(1)]][F], [J[k] for k in pick]).all(1)]
        used = np.unique(F); re = np.full(len(P), -1); re[used] = np.arange(len(used)); return p[used], nn[used], uv[used], own[jn[used]], wt[used], re[F]
    a = skin(g); b = skin(body, ['LeftHand', 'RightHand']); V = np.concatenate([a[0], b[0]]); N = np.concatenate([a[1], b[1]]); UVs = np.concatenate([a[2], b[2]]); JN = np.concatenate([a[3], b[3]]); W = np.concatenate([a[4], b[4]]); F = np.concatenate([a[5], b[5] + len(a[0])]); flag = np.concatenate([np.zeros(len(a[0])), np.ones(len(b[0]))])
    # height: stand on 0
    lo = V[:, 1].min(); H = V[:, 1].max() - lo; heads = {k: world(byname[k]) for k in joints}
    def rotq(M):
        m = M[:3, :3] / np.linalg.norm(M[:3, :3], axis=0); t = np.trace(m)
        if t > 0: s = 2 * np.sqrt(t + 1); q = [(m[2, 1] - m[1, 2]) / s, (m[0, 2] - m[2, 0]) / s, (m[1, 0] - m[0, 1]) / s, s / 4]
        else:
            i = int(np.argmax(np.diag(m))); j, k = (i + 1) % 3, (i + 2) % 3; s = 2 * np.sqrt(1 + m[i, i] - m[j, j] - m[k, k]); q = [0, 0, 0, (m[k, j] - m[j, k]) / s]; q[i] = s / 4; q[j] = (m[j, i] + m[i, j]) / s; q[k] = (m[k, i] + m[i, k]) / s
        q = np.array(q); return q / np.linalg.norm(q)
    info = []
    for k in joints:
        i = parent.get(byname[k]); i = up(i) if i is not None else None; par = J[short(nodes[i]['name'])] if i is not None else -1; M = heads[k]; q = rotq(M); pos = M[:3, 3]
        info.append({'name': k, 'parent': par, 'p': [round(float(x), 5) for x in pos], 'q': [round(float(x), 6) for x in q]})
    # movements: turn of every kept bone in the world, relative to the bind pose, and the place of the hips
    cn = clips.j['nodes']; cp = {c: i for i, n in enumerate(cn) for c in n.get('children', [])}; out = []; data = []
    for name in CLIPS:
        want = name + '.f' if sex == 'female' and any(x['name'] == name + '.f' for x in clips.j['animations']) else name; an = next(x for x in clips.j['animations'] if x['name'] == want); tr = {}
        for c in an['channels']: s_ = an['samplers'][c['sampler']]; tr[(short(cn[c['target']['node']]['name']), c['target']['path'])] = (clips.acc(s_['input'])[:, 0], clips.acc(s_['output']).astype(np.float64))
        T = max(t[-1] for t, _ in tr.values()); n = max(2, int(round(T * FPS)) + 1); fr = np.zeros((n, len(joints), 4), np.float32); hp = np.zeros((n, 3), np.float32)
        def at(key, t, d):
            if key not in tr: return np.array(d, float)
            ts, vs = tr[key]; i = int(np.clip(np.searchsorted(ts, t) - 1, 0, len(ts) - 2)) if len(ts) > 1 else 0
            if len(ts) == 1: return vs[0]
            f = np.clip((t - ts[i]) / max(ts[i + 1] - ts[i], 1e-6), 0, 1); x, y = vs[i], vs[i + 1]
            if len(x) == 4 and (x @ y) < 0: y = -y
            r = x + (y - x) * f; return r / np.linalg.norm(r) if len(x) == 4 else r
        for q in range(n):
            t = min(T, q / FPS); memo = {}
            def wq(i):
                if i in memo: return memo[i]
                nd = nodes[i]; nm = short(nd.get('name', '')); l = at((nm, 'rotation'), t, nd.get('rotation', [0, 0, 0, 1])); memo[i] = qmul(wq(parent[i]), l) if i in parent else np.array(l); return memo[i]
            for k in joints:
                w = wq(byname[k]); b0 = np.array(info[J[k]]['q']); r = qmul(w, b0 * np.array([-1, -1, -1, 1])); fr[q, J[k]] = r / np.linalg.norm(r)
            h = byname['Hips']; l = at(('Hips', 'translation'), t, nodes[h].get('translation', [0, 0, 0])); hp[q] = (world(parent[h]) @ np.array([*l, 1]))[:3] if h in parent else l
        out.append({'name': name, 'frames': n}); data += [np.round(fr * 32767).astype('<i2'), hp.astype('<f4')]
    order = np.argsort(-W, 1)[:, :4]; JN = np.take_along_axis(JN, order, 1); W = np.take_along_axis(W, order, 1); wq_ = np.round(W / W.sum(1, keepdims=True) * 255).astype(int); wq_[:, 0] += 255 - wq_.sum(1)
    pos = np.concatenate([V, flag[:, None]], 1).astype('<f4'); nq = np.pad(np.round(N * 127).astype(np.int8), ((0, 0), (0, 1)))
    far = fewer(V, F, 2300)
    write(f'people_{sex}.bin', {'verts': len(V), 'tris': len(F), 'far': len(far), 'height': round(float(H), 3), 'floor': round(float(lo), 4), 'joints': info, 'clips': out, 'fps': FPS}, [pos, nq, UVs.astype('<f4'), JN.astype(np.uint8), wq_.astype(np.uint8), F.astype('<u2'), far.astype('<u2'), *data])
    Image.open(f'{ROOT}/assets/avatars/clothes/{sex}_top_ninja_base.jpg').convert('RGB').resize((512, 512), Image.LANCZOS).save(f'{OUT}/tex/ninja_{sex}.jpg', quality=84)
    print(' ', sex, len(F), 'triangles, height', round(float(H), 2))

def cars():
    head, bufs = [], []
    for name in ('falcon_s', 'nomad_x', 'pulse_e'):
        g = Glb(f'{ROOT}/assets/racing/cars/{name}.glb'); me = g.j['meshes'][g.j['nodes'][g.node('body_lod')]['mesh']]['primitives'][0]; P = g.acc(me['attributes']['POSITION']).astype(np.float32); UV = g.acc(me['attributes']['TEXCOORD_0']); F = g.acc(me['indices']).reshape(-1, 3).astype(np.int32)
        made = []
        for n in (1500, 340):
            # reduce, then take the picture coordinates of the nearest corner of the full model that looks the same way
            v, f = fast_simplification.simplify(P, F, 1 - n / len(F), agg=6); fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); fn /= np.linalg.norm(fn, axis=1, keepdims=True) + 1e-9
            fc = P[F].mean(1); fN = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); fN /= np.linalg.norm(fN, axis=1, keepdims=True) + 1e-9; vp, vn, vu = [], [], []
            for t in range(len(f)):
                c = v[f[t]].mean(0); d = np.linalg.norm(fc - c, axis=1) + (1 - fN @ fn[t]) * 0.35; k = int(d.argmin()); A, B, C = P[F[k]]; uA, uB, uC = UV[F[k]]; M = np.stack([B - A, C - A], 1); inv = np.linalg.pinv(M)
                for q in range(3): st = inv @ (v[f[t, q]] - A); st = np.clip(st, -1.5, 2.5); vp.append(v[f[t, q]]); vn.append(fn[t]); vu.append(uA + (uB - uA) * st[0] + (uC - uA) * st[1])
            vp, vn, vu = np.array(vp), np.array(vn), np.array(vu)
            key = np.round(vp * 200).astype(int); _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.ravel(); smooth = np.zeros_like(vn)
            for q in range(len(vp)): same = np.where(inv == inv[q])[0]; near = same[(vn[same] @ vn[q]) > 0.6]; s = vn[near].sum(0); smooth[q] = s / np.linalg.norm(s)
            made.append([vp.astype('<f4'), smooth.astype('<f4'), vu.astype('<f4')])
        vp = made[0][0]
        wheels = [[*g.j['nodes'][g.node(w)]['translation'], float(g.acc(g.j['meshes'][g.j['nodes'][g.node(w)]['mesh']]['primitives'][0]['attributes']['POSITION'])[:, 1].max())] for w in ('wheel_front', 'wheel_rear')]
        head.append({'name': name, 'corners': len(vp), 'far': len(made[1][0]), 'wheels': wheels, 'min': vp.min(0).tolist(), 'max': vp.max(0).tolist()}); bufs += made[0] + made[1]
        Image.open(f'{ROOT}/assets/racing/cars/{name}_c.jpg').convert('RGB').resize((512, 512), Image.LANCZOS).save(f'{OUT}/tex/{name}.jpg', quality=84)
    write('cars.bin', head, bufs)

os.makedirs(f'{OUT}/tex', exist_ok=True); cars(); people('male'); people('female')
for t in ('concrete', 'brick', 'asphalt', 'panel', 'plate'):
    for k in 'cn': Image.open(f'{ROOT}/assets/nightfall/textures/{t}_{k}.jpg').convert('RGB').resize((512, 512), Image.LANCZOS).save(f'{OUT}/tex/{t}_{k}.jpg', quality=85)
Image.open(f'{ROOT}/assets/racing/world/rock.jpg').convert('RGB').resize((512, 512), Image.LANCZOS).save(f'{OUT}/tex/rock.jpg', quality=85)
