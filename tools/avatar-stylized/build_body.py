"""Builds one stylized body (male or female) for the app, from its Meshy source GLB.

    python build_body.py --sex male --src /path/to/male_source.glb --hand /path/to/hand.glb --work /tmp/work [--from stage]

Stages (each caches its result in --work, so a later stage can be re-run alone with --from):
  prepare  scale to the fixed height, feet on the floor, simplify to ~24k triangles (head gets 7k)       body_prepare.py
  hands    the cartoon hands are replaced by the owner's Meshy hand (--hand), at the old hand's length times     hands.py
           --hand-scale, with its finger joints and finger weights
  bake     new UV atlas (the head gets twice the texels) and its colour, baked from the full-detail source;     texture.py
           the new hands take one plain square of the forearm's skin colour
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
import hands  # noqa: E402
import rig  # noqa: E402
import skinning  # noqa: E402
import texture as T  # noqa: E402
from common import HEAD_FROM, HEIGHT, MH_DIR  # noqa: E402
from skeleton import Skeleton  # noqa: E402

STAGES = ['prepare', 'hands', 'bake', 'rig', 'face', 'write']
t0 = time.time()


def log(*a):
    print(f'[{time.time() - t0:6.1f}s]', *a, flush=True)


def stage_prepare(a, W):
    pos, uv, tri, img = body_prepare.load_meshy(a.src)
    lo, hi = pos.min(0), pos.max(0)
    s = HEIGHT[a.sex] / (hi[1] - lo[1])
    pos = (pos - np.array([(lo[0] + hi[0]) / 2, lo[1], 0.0])) * s
    p, u, f, src, welded = body_prepare.simplify(pos, uv, tri, a.tris, HEIGHT[a.sex] * HEAD_FROM, a.head_tris)
    np.savez(f'{W}/body.npz', pos=p, uv=u, tri=f, weld=src, welded=welded)
    log(f'prepare: {len(tri)} -> {len(f)} triangles')


def stage_hands(a, W):
    d = np.load(f'{W}/body.npz')
    P, F, _ = T.weld(d['pos'], d['tri'])
    sk = Skeleton(os.path.join(ROOT, MH_DIR, a.sex, 'base.glb'))
    hp, hf, info, _ = hands.load(a.hand, a.hand_tris)
    names, wh = hands.finger_weights(hp, hf, info)
    P, F, hw, side, joints, wrists, xf = hands.graft_both(P, F, (hp, hf, info, names, wh), a.hand_scale, len(sk.names), sk.index)
    jn = sorted(joints)
    np.savez(f'{W}/hands.npz', pos=P, tri=F, hw=hw.astype(np.float32), side=side, joint_names=np.array(jn),
             joints=np.array([joints[n] for n in jn]), wrists=wrists,
             xf_W=np.array([x['W'] for x in xf]), xf_R=np.array([x['R'] for x in xf]), xf_k=np.array([x['k'] for x in xf]),
             xf_Ws=np.array([x['Ws'] for x in xf]), xf_m=np.array([x['m'] for x in xf]))
    for k, x in zip(('left', 'right'), xf):
        log(f'hands: {k} wrist at {np.round(x["W"], 3).tolist()}, hand scale to body {x["k"]:.4f}')
    log(f'hands: {len(F)} triangles ({len(hf)} per hand before the cut)')


def stage_bake(a, W):
    hd = np.load(f'{W}/hands.npz')
    wp, wt, inv = T.weld(hd['pos'], hd['tri'])
    hw = np.zeros((len(wp), hd['hw'].shape[1]), np.float32)
    hw[inv] = hd['hw']
    H = HEIGHT[a.sex]
    lay = T.head_weighted(wp, neck_y=H * 0.80, chin_y=H * 0.86, scale=2.0)
    # The new hands are not laid out in charts: their texture is one even skin tone, and a hand's many small finger
    # charts sat next to other charts (shorts, brows) whose colour bled into the fingers in the smaller mipmaps (grey
    # smudges between the fingers). All their vertices share one point in the middle of a plain skin square, reserved
    # in the atlas as a chart of its own and filled with the colour of the forearm just behind the seam.
    hand_f = (hw.sum(1) > 0)[wt].all(1)
    body_f = wt[~hand_f]
    tri_area = np.linalg.norm(np.cross(lay[body_f[:, 1]] - lay[body_f[:, 0]], lay[body_f[:, 2]] - lay[body_f[:, 0]]), axis=1).sum() / 2
    side = np.sqrt(tri_area * (48 / 1024) ** 2)
    n = len(wp)
    sq = np.array([[0, 0, 0], [side, 0, 0], [side, side, 0], [0, side, 0]], float) + [0.0, -10.0, 0.0]
    vmap, nuv, ntri = T.atlas(np.concatenate([wp, sq]), np.concatenate([body_f, [[n, n + 1, n + 2], [n, n + 2, n + 3]]]),
                              np.concatenate([lay, sq]), 1024, padding=4)
    assert len(ntri) == len(body_f) + 2
    dummy = np.isin(vmap, np.arange(n, n + 4))
    box = nuv[dummy]
    centre = (box.min(0) + box.max(0)) / 2
    # the square's two triangles stay in the mesh, folded to a point on a hand (no area, never seen): so the square is
    # part of the atlas for every later step (the face stage re-grows the charts into the empty texels)
    hv = np.unique(wt[hand_f])
    anchor = hv[np.argmin(np.linalg.norm(wp[hv] - hd['wrists'][0], axis=1))]
    wp = np.concatenate([wp, np.repeat(wp[anchor][None], 4, 0)])
    hw = np.concatenate([hw, np.repeat(hw[anchor][None], 4, 0)])
    wt = np.concatenate([wt, [[n, n + 1, n + 2], [n, n + 2, n + 3]]])
    # the hands' vertices: one more copy each, at the square's centre
    hmap = -np.ones(n, int)
    hmap[hv] = len(vmap) + np.arange(len(hv))
    vmap = np.concatenate([vmap, hv])
    nuv = np.concatenate([nuv, np.repeat(centre[None], len(hv), 0)])
    ntri = np.concatenate([ntri, hmap[wt[:-2][hand_f]]])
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
    c = T.sample(np.asarray(img, np.float32) / 255, quv)
    arm = np.zeros(len(q), bool)
    for i, sd in enumerate((1, -1)):
        tt = (q - hd['xf_W'][i]) @ hd['xf_R'][i][:, 0]
        arm |= (q[:, 0] * sd > 0.25) & (tt > hands.CUT - 0.04) & (tt < hands.CUT - 0.01)
    skin = np.median(c[arm], 0)
    col = np.zeros((S, S, 3), np.float32)
    col[filled] = c
    x0, y0 = np.floor(box.min(0) * S).astype(int)
    x1, y1 = np.ceil(box.max(0) * S).astype(int)
    col[y0:y1, x0:x1] = skin
    filled[y0:y1, x0:x1] = True
    col = T.dilate(col, filled, 24)
    Image.fromarray((np.clip(col, 0, 1) * 255).astype(np.uint8)).save(f'{W}/baked2048.png')
    log(f'bake: hands use a {x1 - x0}x{y1 - y0} texel skin square, colour {np.round(skin, 3).tolist()}')
    np.savez(f'{W}/atlas.npz', vmap=vmap, uv=nuv, tri=ntri, welded=wp, wtri=wt, wrists=hd['wrists'], hw=hw,
             joint_names=hd['joint_names'], joints=hd['joints'])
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
    # the finger joints on the new hands' own fingers (hands.analyse)
    for n, p in zip(at['joint_names'], at['joints']):
        new[sk.index[str(n)]] = p
    sk.set_world_positions(new)
    dw = skinning.transfer_weights(Q, QF, reg, F, J, Wt, sk.names, hand_weights=at['hw'])
    np.savez(f'{W}/skel.npz', t=sk.t, q=sk.q, s=sk.s, dense=dw)
    log('rig: done')


def load_skeleton(a, W):
    sk = Skeleton(os.path.join(ROOT, MH_DIR, a.sex, 'base.glb'))
    d = np.load(f'{W}/skel.npz')
    sk.t, sk.q, sk.s = d['t'], d['q'], d['s']
    return sk, d['dense']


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
    ap.add_argument('--tris', type=int, default=24000)
    ap.add_argument('--head-tris', type=int, default=7000)
    ap.add_argument('--hand', help="the owner's Meshy hand GLB (needed by the hands stage)")
    ap.add_argument('--hand-tris', type=int, default=3200)
    ap.add_argument('--hand-scale', type=float, default=0.88,
                    help="new hand length = the old cartoon hand's x this (the owner asked for smaller hands on 2026-12-14)")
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
