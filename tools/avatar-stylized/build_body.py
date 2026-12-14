"""Builds one stylized body (male or female) for the app, from its Meshy source GLB.

    python build_body.py --sex male --src /path/to/male_source.glb --work /tmp/work [--from stage]

Stages (each caches its result in --work, so a later stage can be re-run alone with --from):
  prepare  scale to the fixed height, feet on the floor, simplify to ~24k triangles (head gets 7k)       body_prepare.py
  bake     new UV atlas (the head gets twice the texels) and its colour, baked from the full-detail source;   texture.py
           then the wrists are measured and the hands scaled about them (--hand-scale)                       rig.py
  rig      fit the MakeHuman skeleton (and so the 13 shared clips) to the body: pose, hands, registration,
           joint places and skin weights                                                                    rig.py, skinning.py
  face     face shape morphs, the tint masks (skin, iris), the painted brows replaced by four brow shapes    face.py
  write    assets/avatar-stylized/<sex>/: body.glb, body.jpg, mask.png, brows.png, body.json
The source GLBs are the owner's Meshy models (paid plan: the output belongs to the customer); they stay outside the
repository and only the simplified, rigged result is committed. See README.md."""
import argparse
import json
import os
import sys
import time

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
sys.path.insert(0, os.path.join(ROOT, 'tools', 'avatar-creator'))

import body_prepare  # noqa: E402
import face  # noqa: E402
import glbout  # noqa: E402
import rig  # noqa: E402
import skinning  # noqa: E402
import texture as T  # noqa: E402
from common import FOOT_TOP, HEAD_FROM, HEIGHT, MH_DIR, hand_x  # noqa: E402
import toes  # noqa: E402
from skeleton import Skeleton, load_fitted  # noqa: E402

STAGES = ['prepare', 'bake', 'rig', 'face', 'write']
t0 = time.time()


def log(*a):
    print(f'[{time.time() - t0:6.1f}s]', *a, flush=True)


def stage_prepare(a, W):
    pos, uv, tri, img = body_prepare.load_meshy(a.src)
    lo, hi = pos.min(0), pos.max(0)
    s = HEIGHT[a.sex] / (hi[1] - lo[1])
    pos = (pos - np.array([(lo[0] + hi[0]) / 2, lo[1], 0.0])) * s
    p, u, f, src, welded = body_prepare.simplify(pos, uv, tri, a.tris, HEIGHT[a.sex] * HEAD_FROM, a.head_tris, a.hand_tris, a.foot_tris)
    np.savez(f'{W}/body.npz', pos=p, uv=u, tri=f, weld=src, welded=welded)
    log(f'prepare: {len(tri)} -> {len(f)} triangles')


def stage_bake(a, W):
    d = np.load(f'{W}/body.npz')
    wp, wt, _ = T.weld(d['pos'], d['tri'])
    H = HEIGHT[a.sex]
    hx = hand_x(wp)
    lay = T.head_weighted(wp, neck_y=H * 0.80, chin_y=H * 0.86, scale=2.0)
    lay = T.hands_feet_weighted(lay, hx, FOOT_TOP, a.hand_texel, a.foot_texel)
    vmap, nuv, ntri = T.atlas(wp, wt, lay, 1024, padding=4)
    npos = wp[vmap]
    S = 2048
    tid, bary = T.raster(nuv, ntri, npos, S)
    filled = tid >= 0
    q = (npos[ntri[tid[filled]]] * bary[filled][..., None]).sum(1)
    spos, suv, stri, img = body_prepare.load_meshy(a.src)
    lo, hi = spos.min(0), spos.max(0)
    spos = (spos - np.array([(lo[0] + hi[0]) / 2, lo[1], 0.0])) * (H / (hi[1] - lo[1]))
    t, b, _ = T.Surface(spos, suv, stri).closest(q)
    quv = (suv[stri[t]] * b[..., None]).sum(1)
    col = np.zeros((S, S, 3), np.float32)
    col[filled] = T.sample(np.asarray(img, np.float32) / 255, quv)
    region = np.zeros((S, S), bool)
    region[filled] = np.abs(q[:, 0]) > hx - 0.02
    col, n_bad = T.repair_gray(col, filled, region)
    log(f'bake: {n_bad} grey texels repainted on the hands')
    col = T.dilate(col, filled, 24)
    Image.fromarray((np.clip(col, 0, 1) * 255).astype(np.uint8)).save(f'{W}/baked2048.png')
    # the hands are scaled after the colour is baked, so they keep their own texels
    wrists = []
    for side in (1, -1):
        curve = rig.arm_curve(wp, rig.rough_shoulder(wp, side), side)
        s_w, w = rig.find_wrist(wp, curve, side)
        wp = rig.shrink_hand(wp, curve, s_w, a.hand_scale, side)
        wrists.append(w)
        log(f'bake: wrist {"left" if side > 0 else "right"} at {np.round(w, 3).tolist()}, hand scale {a.hand_scale}')
    np.savez(f'{W}/atlas.npz', vmap=vmap, uv=nuv, tri=ntri, welded=wp, wtri=wt, wrists=np.array(wrists))
    log(f'bake: atlas {len(vmap)} vertices')


def stage_rig(a, W):
    base = os.path.join(ROOT, MH_DIR, a.sex, 'base.glb')
    sk = Skeleton(base)
    P, F, J, Wt = rig.load_mh_body(base)
    at = np.load(f'{W}/atlas.npz')
    Q, QF = at['welded'], at['wtri']
    H = HEIGHT[a.sex]
    # the MakeHuman base scaled to the same height, its torso centred on the stylized torso (front to back)
    s = H / (P[:, 1].max() - P[:, 1].min())
    off = np.array([0.0, -P[:, 1].min() * s, 0.0])

    def band(X):
        return X[(X[:, 1] > 0.62 * H) & (X[:, 1] < 0.72 * H) & (np.abs(X[:, 0]) < 0.15)]

    def mid(X):
        return (X[:, 2].min() + X[:, 2].max()) / 2
    off[2] = mid(band(Q)) - mid(band(P * s))
    P0 = P * s + off
    sk.t *= s
    sk.t[sk.order[0]] += off
    wr = at['wrists']
    for side, w in ((1, wr[0]), (-1, wr[1])):
        k1, k2 = rig.fit_arm(P0, J, Wt, sk, Q, side, w)
        log(f'rig: {"left" if side > 0 else "right"} arm scaled {k1:.3f} (shoulder to wrist), hand {k2:.3f}')
    rest_world = sk.world()
    for side, w in ((1, wr[0]), (-1, wr[1])):
        rig.pose_to(P0, sk, Q, side, w)
    dense = rig.dense_weights(J, Wt, len(sk.names))
    posed = sk.skin(P0, J, Wt, rest_world=rest_world)
    for side in (1, -1):
        rig.roll_hands(sk, posed, dense, Q, side)
    posed = sk.skin(P0, J, Wt, rest_world=rest_world)
    sched = [(30.0, 2, 0.5), (10.0, 2, 0.7), (3.0, 2, 1.0), (1.0, 2, 1.0), (0.3, 2, 1.0), (0.1, 2, 1.0)]
    reg = rig.register(posed, F, Q, QF, sched, log=log)
    new = rig.place_joints(sk, posed, reg, Q, {'Left': wr[0], 'Right': wr[1]})
    sk.set_world_positions(new)
    dw = skinning.transfer_weights(Q, QF, reg, F, J, Wt, sk.names)
    n0 = len(sk.names)
    sk, dw = toes.add_toes(sk, dw, Q)
    log(f'rig: {len(sk.names) - n0} toe bones added')
    np.savez(f'{W}/skel.npz', t=sk.t, q=sk.q, s=sk.s, dense=dw, extra_names=np.array(sk.names[n0:]),
             extra_parents=np.array([sk.names[p] for p in sk.parent[n0:]]))
    log('rig: done')


def load_skeleton(a, W):
    sk = Skeleton(os.path.join(ROOT, MH_DIR, a.sex, 'base.glb'))
    d = np.load(f'{W}/skel.npz')
    return load_fitted(sk, d), d['dense']


def stage_face(a, W):
    at = np.load(f'{W}/atlas.npz')
    img = Image.open(f'{W}/baked2048.png').convert('RGB').resize((1024, 1024), Image.LANCZOS)
    out = face.build(a.sex, at['welded'], at['wtri'], at['vmap'], at['uv'], at['tri'], np.asarray(img).astype(np.float32) / 255, log=log)
    np.savez(f'{W}/face.npz', **{k: v for k, v in out.items() if isinstance(v, np.ndarray)})
    with open(f'{W}/face.json', 'w') as f:
        json.dump({k: v for k, v in out.items() if not isinstance(v, np.ndarray)}, f)
    log('face: done')


def stage_write(a, W):
    out_dir = os.path.join(ROOT, 'assets', 'avatar-stylized', a.sex)
    os.makedirs(out_dir, exist_ok=True)
    at = np.load(f'{W}/atlas.npz')
    fz = np.load(f'{W}/face.npz')
    with open(f'{W}/face.json') as f:
        info = json.load(f)
    sk, dense = load_skeleton(a, W)
    j4, w4 = skinning.limit4(dense)
    vm = at['vmap']
    Q, QF = at['welded'], at['wtri']
    targets = []
    for k, name in enumerate(info['morphs']):
        delta = fz['morph'][k][vm]
        idx = np.nonzero(np.abs(delta).max(1) > 1e-6)[0]
        targets.append((name, idx, delta[idx]))
    glbout.write_skinned(os.path.join(out_dir, 'body.glb'), sk, [dict(
        name='body', pos=Q[vm], nrm=rig.vertex_normals(Q, QF)[vm], uv=at['uv'], joints=j4[vm], weights=w4[vm], tri=at['tri'],
        material='skin', targets=targets)], 'SocialHub avatar-stylized build_body.py (Meshy body, MakeHuman CC0 skeleton)')
    Image.fromarray((fz['color'] * 255).astype(np.uint8)).save(os.path.join(out_dir, 'body.jpg'), quality=90)
    Image.fromarray((fz['mask'] * 255).astype(np.uint8)).save(os.path.join(out_dir, 'mask.png'), optimize=True)
    Image.fromarray((fz['brows'] * 255).astype(np.uint8), 'RGBA').save(os.path.join(out_dir, 'brows.png'), optimize=True)
    hips = sk.index['Hips']
    mh = Skeleton(os.path.join(ROOT, MH_DIR, a.sex, 'base.glb'))
    manifest = {
        'version': 1,
        'sex': a.sex,
        'height': HEIGHT[a.sex],
        'hipsRestY': float(sk.t[hips][1]),
        'clipHipsY': float(mh.t[mh.index['Hips']][1]),
        'morphs': info['morphs'],
        'skinBase': info['skinBase'],
        'irisBaseLum': info['irisBaseLum'],
        'browShapes': info['browShapes'],
        'landmarks': info['landmarks'],
        'triangles': int(len(at['tri'])),
        'vertices': int(len(vm)),
    }
    glbout.dump_json(os.path.join(out_dir, 'body.json'), manifest)
    np.savez(f'{W}/final.npz', pos=Q[vm], nrm=rig.vertex_normals(Q, QF)[vm], tri=at['tri'], uv=at['uv'], vmap=vm, welded=Q, wtri=QF,
             joints=j4, weights=w4, dense=dense)
    log('write:', out_dir)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--sex', required=True, choices=['male', 'female'])
    ap.add_argument('--src', help='the Meshy source GLB (needed by prepare and bake)')
    ap.add_argument('--work', required=True)
    ap.add_argument('--from', dest='start', default='prepare', choices=STAGES)
    ap.add_argument('--only', action='store_true', help='run just the --from stage')
    ap.add_argument('--tris', type=int, default=31000)
    ap.add_argument('--head-tris', type=int, default=7000)
    ap.add_argument('--hand-tris', type=int, default=5600, help='both hands together')
    ap.add_argument('--foot-tris', type=int, default=2400, help='both feet together')
    ap.add_argument('--hand-texel', type=float, default=1.7, help='atlas: hands blown up by this factor (texel density x factor^2)')
    ap.add_argument('--foot-texel', type=float, default=1.4)
    ap.add_argument('--hand-scale', type=float, default=0.88,
                    help='hands scaled about the wrists (the owner asked for smaller hands on 2026-12-14)')
    a = ap.parse_args()
    W = os.path.join(a.work, a.sex)
    os.makedirs(W, exist_ok=True)
    run = STAGES[STAGES.index(a.start):]
    if a.only:
        run = run[:1]
    for st in run:
        globals()[f'stage_{st}'](a, W)


if __name__ == '__main__':
    main()
