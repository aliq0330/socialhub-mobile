"""The man's neck runs into his shoulders (the muscle between them was missing), and no join shows where a head sits on its body.

  python3 tools/avatars/body/shoulders.py          needs numpy, scipy, trimesh
  python3 tools/avatars/body/shoulders.py --chin   gives heads that lost their chin to an earlier `join` the one they were made with (from git)

One smooth field, a function of the place only, lifts what lies between neck and shoulder: the body, the necks of his heads and every garment of his
move by the same amount, so nothing comes through and nothing stands off. Every file is changed once (extras.shoulders / extras.join).
New garments are fitted to the body as it is now and must carry `shoulders: 1` (`tools/avatars/hair/build.py`, `tools/free-clothes/` write it).
"""
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
import trimesh
from scipy.spatial import cKDTree

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'heads'))
from geo import diffuse
from paint import ROOT, landmarks, smooth as step
from smooth import Glb, norm

A = ROOT / 'assets/avatars'
HIGH = .019
NECK = (.005, .013)  # so near to the body a point of a head is neck; what is farther off is chin and jaw


def lift(p):
    """How far a place moves up, metres."""
    x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
    across = step(.030, .066, x) * (1 - step(.082, .185, x))
    along = np.exp(-((z + .035) / .060) ** 2)
    return HIGH * across * along * step(1.47, 1.575, y) * (1 - step(1.655, 1.72, y))


def field(path):
    g = Glb(path)
    n = 0
    for m in g.doc['meshes']:
        ex = m.setdefault('extras', {})
        if ex.get('shoulders'):
            continue
        ex['shoulders'] = 1
        for prim in m['primitives']:
            at = prim['attributes']
            P, N = g.view(at['POSITION']), g.view(at['NORMAL'])
            if P.dtype != np.float32:
                raise SystemExit(f'{path.name}: positions are not floats')
            p = P.astype(float)
            d = lift(p)
            on = d > 1e-6
            n += int(on.sum())
            if not on.any():
                continue
            e = 1e-4
            grad = np.stack([(lift(p + e * np.eye(3)[k]) - lift(p - e * np.eye(3)[k])) / (2 * e) for k in range(3)], 1)
            s = 127. if N.dtype == np.int8 else 32767. if N.dtype == np.int16 else 1.
            v = N[:, :3] / s
            # the normal of the moved surface: n - grad (n.y) / (1 + dy)
            v = norm(v - grad * (v[:, 1] / (1 + grad[:, 1]))[:, None])
            P[:, 1] += d
            N[on, :3] = (np.round(v * s) if s > 1 else v)[on]
            acc = g.doc['accessors'][at['POSITION']]
            acc['min'], acc['max'] = P.min(0).tolist(), P.max(0).tolist()
    g.save(path)
    return n


def parts(path):
    g = Glb(path)
    pr = g.doc['meshes'][0]['primitives'][0]
    P, N = g.view(pr['attributes']['POSITION']), g.view(pr['attributes']['NORMAL'])
    return g, P, N, g.view(pr['indices'])[:, 0].astype(int).reshape(-1, 3)


def join(sex, ids, mid):
    """Round the height `mid` head and body lie on one surface with one light; below it the head goes inside, above it the body."""
    bg, BP, BN, BF = parts(A / f'bodies/{sex}.glb')
    if bg.doc['meshes'][0]['extras'].get('join'):
        return
    s = 127. if BN.dtype == np.int8 else 32767. if BN.dtype == np.int16 else 1.
    body = trimesh.Trimesh(BP.astype(float), BF, process=False)
    bn = norm(BN[:, :3] / s)
    q, inv = np.unique(np.round(BP / 1e-6).astype(np.int64), axis=0, return_inverse=True)
    inv = inv.ravel()
    bn = norm(np.stack([np.bincount(inv, bn[:, k]) for k in range(3)], 1))[inv]
    # an even light round the throat on the body too
    near = (np.abs(BP[:, 1] - mid) < .05) & (np.abs(BP[:, 0]) < .1)
    tree = cKDTree(BP[near])
    even = np.array([norm(bn[near][i].mean(0)[None])[0] for i in tree.query_ball_point(BP[near], .012)])
    w = (1 - step(.02, .05, np.abs(BP[near][:, 1] - mid)))[:, None]
    bn[near] = norm(bn[near] * (1 - w) + even * w)
    for id in ids:
        g, P, N, F = parts(A / f'heads/{id}.glb')
        p = P.astype(float)
        zone = np.where(p[:, 1] < mid + .035)[0]
        cp, _, tri = trimesh.proximity.closest_point(body, p[zone])
        bar = trimesh.triangles.points_to_barycentric(body.triangles[tri], cp).clip(0, 1)
        nb = norm((bn[BF[tri]] * bar[..., None]).sum(1))
        # only the neck: the chin hangs as low as the throat goes up, and was drawn on to it (the double chin the owner saw, 2026-12-29)
        w = ((1 - step(.012, .034, p[zone][:, 1] - mid)) * (1 - step(*NECK, np.linalg.norm(cp - p[zone], axis=1))))[:, None]
        p[zone] = p[zone] * (1 - w) + cp * w
        deep = np.clip((mid - p[zone][:, 1]) / .012, 0, 1)[:, None]
        p[zone] -= nb * .0022 * deep
        hn = N[:, :3] / s
        hn[zone] = norm(hn[zone] * (1 - w) + nb * w)
        P[:] = p
        N[:, :3] = np.round(hn * s) if s > 1 else hn
        g.doc['meshes'][0]['extras']['join'] = 1
        acc = g.doc['accessors'][g.doc['meshes'][0]['primitives'][0]['attributes']['POSITION']]
        acc['min'], acc['max'] = P.min(0).tolist(), P.max(0).tolist()
        g.save(A / f'heads/{id}.glb')
    high = np.clip((BP[:, 1] - mid) / .012, 0, 1) * (np.abs(BP[:, 0]) < .1)
    BP[:] = BP - bn * .0022 * high[:, None]
    BN[:, :3] = np.round(bn * s) if s > 1 else bn
    bg.doc['meshes'][0]['extras']['join'] = 1
    bg.save(A / f'bodies/{sex}.glb')


def chin(sex, ids, mid, made='32c020b9'):
    """Chin and jaw as they were before `join`; the neck stays joined, and the skin between them is one surface again."""
    bg, BP, _, BF = parts(A / f'bodies/{sex}.glb')
    body = trimesh.Trimesh(BP.astype(float), BF, process=False)
    for id in ids:
        g, P, N, F = parts(A / f'heads/{id}.glb')
        extras = g.doc['meshes'][0]['extras']
        if extras.get('chin'):
            continue
        with tempfile.TemporaryDirectory() as t:
            f = Path(t) / 'h.glb'
            f.write_bytes(subprocess.run(['git', 'show', f'{made}:assets/avatars/heads/{id}.glb'], cwd=ROOT, check=True, capture_output=True).stdout)
            _, OP, ON, OF = parts(f)
        assert (OF == F).all(), id
        o, p = OP.astype(float), P.astype(float)
        if sex == 'male':
            o[:, 1] += lift(o)
        zone = np.where((o[:, 1] < mid + .040) & (o[:, 1] > mid - .03) & (o[:, 2] > -.05))[0]
        cp, far, _ = trimesh.proximity.closest_point(body, o[zone])
        w = np.zeros(len(p))
        w[zone] = step(*NECK, far)
        # one value for the points of one place, evened out along the skin
        q, first, inv = np.unique(np.round(o / 1e-6).astype(np.int64), axis=0, return_index=True, return_inverse=True)
        inv = inv.ravel()
        T = inv[F]
        w = diffuse(o[first], T[(T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 2] != T[:, 0])], w[first][:, None], np.full(len(first), .003))[inv]
        was = p.copy()
        p = p * (1 - w) + o * w
        s = 127. if N.dtype == np.int8 else 32767. if N.dtype == np.int16 else 1.
        n0 = norm(N[:, :3] / s)
        fn = np.cross(p[F[:, 1]] - p[F[:, 0]], p[F[:, 2]] - p[F[:, 0]])
        own = norm(np.stack([np.bincount(T.ravel(), np.repeat(fn[:, k], 3), len(first)) for k in range(3)], 1))[inv]
        moved = np.clip(np.linalg.norm(p - was, axis=1) / .002, 0, 1)
        moved = diffuse(p[first], T[(T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 2] != T[:, 0])], moved[first][:, None], np.full(len(first), .004))[inv]
        n = norm(n0 * (1 - moved) + own * moved)
        P[:] = p
        N[:, :3] = np.round(n * s) if s > 1 else n
        extras['chin'] = 1
        acc = g.doc['accessors'][g.doc['meshes'][0]['primitives'][0]['attributes']['POSITION']]
        acc['min'], acc['max'] = P.min(0).tolist(), P.max(0).tolist()
        g.save(A / f'heads/{id}.glb')
        print(f'{id}: {int((w > .5).sum())} points back, up to {np.linalg.norm(p - was, axis=1).max() * 1000:.0f} mm')


if __name__ == '__main__':
    ids = list(landmarks())
    if '--chin' in sys.argv:
        chin('male', [i for i in ids if i.startswith('male')], 1.642)
        chin('female', [i for i in ids if i.startswith('female')], 1.622)
        raise SystemExit
    for f in [A / 'male.glb', A / 'bodies/male.glb', *sorted((A / 'heads').glob('male*.glb')), *sorted((A / 'clothes').glob('male_*.glb'))]:
        n = field(f)
        if n:
            print(f'{f.name}: {n} points')
    join('male', [i for i in ids if i.startswith('male')], 1.642)
    join('female', [i for i in ids if i.startswith('female')], 1.622)
