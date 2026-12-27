#!/usr/bin/env python3
"""Builds assets/avatars/clips.glb: every movement of the app's man and woman.

The movements are chosen from the owner's motion repository, SeedeXR/fbx-animations-curated (MIT; the FBX files stay out of this public repository):

    git clone https://github.com/SeedeXR/fbx-animations-curated.git <folder>
    python3 -m venv v && v/bin/pip install bpy numpy
    v/bin/python tools/avatars/build_clips.py --source <folder>

Then `node tools/avatars/pictures/make.mjs pose_` for the creator's cards. Everything about a clip is one line of CLIPS; the names are the ids of
`AVATAR_CLIPS` (src/features/avatar/creator3d/engine/types.ts). "<name>.f" is the woman's own version and is loaded under the plain name for her.
The travel speed of the walks and runs is written to info.json (`metresPerSecond`, on the 1.9 m model) so that the feet can keep pace with the floor.
"""
import argparse
import json
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'tools' / 'animations'))
import retarget as R  # noqa: E402

A = 'animations/'
OUT = ROOT / 'assets' / 'avatars'
SPINE = 'Spine2'
ARM = ('Shoulder', 'Arm', 'ForeArm', 'Hand')
# name: (file, options). Options: start / end (seconds), loop, place (retarget.py), fingers, pose = (pose file, sides whose arm it sets)
CLIPS = {
    'Idle': (A + 'idle/general/male-standing-idle-01', {}),
    'Idle.f': (A + 'idle/general/female-idle', {}),
    'Relaxed': (A + 'idle/general/weight-shift-idle', {}),
    'Hands_on_hips': (A + 'idle/general/female-standing-idle', {'pose': ('poses/postures/hands-on-hips-looking-over-shoulder', ('Left', 'Right'))}),
    'Walk': (A + 'locomotion/walk/male-hurried-walk', {'place': 'trend'}),
    'Walk.f': (A + 'locomotion/walk/female-walk', {}),
    'Run': (A + 'locomotion/run/standard-running', {}),
    'Run.f': (A + 'locomotion/run/female-run-forward', {}),
    'Sit': (A + 'postures/seated/sitting-with-breathing-idle', {}),
    'Sit_clap': (A + 'postures/seated/sitting-ethusiastic-clap', {}),
    'Sit_laugh': (A + 'postures/seated/sitting-while-laughing', {}),
    'Wave': (A + 'gestures/greeting/waving', {}),
    'Clap': (A + 'gestures/applause/clap-while-standing', {}),
    'Salute': (A + 'gestures/greeting/formal-military-salute', {}),
    'Bow': (A + 'combat-armed/bow/quick-formal-bow', {}),
    'Kiss': (A + 'gestures/affection/blowing-a-kiss', {}),
    'Laugh': (A + 'expressions/happy/laughing-standing', {}),
    'Cry': (A + 'expressions/sad/crying-and-rubbing-eyes', {}),
    'Celebrate': (A + 'expressions/victory-defeat/celebrating-after-a-win', {}),
    'Victory': (A + 'expressions/victory-defeat/big-vegas-victory-idle', {}),
    'Excited': (A + 'expressions/happy/super-excited', {}),
    'Think': (A + 'expressions/altered-state/thinking-while-standing', {}),
    'Yawn': (A + 'expressions/tired-bored/big-yawn-while-standing', {}),
    'Macarena': (A + 'dance/general/dancing-the-macarena', {}),
    'Twist': (A + 'dance/novelty/doing-the-twist-dance', {}),
    'Ymca': (A + 'dance/novelty/doing-the-ymca-dance', {}),
    'Salsa': (A + 'dance/latin/female-salsa-dancing', {}),
    'Rumba': (A + 'dance/latin/female-rumba-dancing-loop', {}),
    'Samba': (A + 'dance/latin/female-samba-pagode-variation-five-loop', {'end': 11}),
    'Belly_dance': (A + 'dance/club-world/belly-dancing-variation-one', {'end': 11}),
    'Hip_hop': (A + 'dance/hip-hop/hip-hop-dancing-with-arms', {'end': 11}),
    'Robot': (A + 'dance/hip-hop/robot-hip-hop-dance-variation-one', {}),
    'Shuffle': (A + 'dance/club-world/doing-the-shuffling-dance', {}),
    'K_pop': (A + 'dance/club-world/the-popular-k-pop-dance', {}),
    'Chicken': (A + 'dance/general/doing-the-chicken-dance', {}),
    # the wedding (docs/PLACES.md section 7)
    'Yes': (A + 'gestures/approval/hard-head-nod-yes', {}),
    'Kneel': (A + 'combat-unarmed/strike-leg/kneeling-on-one-knee-idle', {}),
    'Sign': (A + 'everyday/devices/entering-an-access-code', {'start': 2.2, 'end': 6}),
    'Throw': (A + 'everyday/object-handling/throwing-an-object-from-a-standard-pose', {'loop': False}),
    'Slow_dance': (A + 'dance/latin/female-rumba-dancing-loop', {'speed': 0.6, 'calm': 0.5, 'hold': 'lead'}),
    'Slow_follow': (A + 'dance/latin/female-rumba-dancing-loop', {'speed': 0.6, 'calm': 0.5, 'mirror': True, 'hold': 'follow'}),
}

# The hold of the slow dance: no such clip exists, so the steps are a rumba's and the arms are set here. Hands in metres seen by the leading one, who
# looks along +z at a partner HOLD_APART away; the app puts the two at that distance (src/features/places/engine/ceremony.ts).
HOLD_APART = 0.5
SIZE = {'lead': 1.78 / 1.9, 'follow': 1.66 / 1.9}
HANDS = {
    'lead': {'Left': (0.44, 1.30, 0.25), 'Right': (-0.13, 1.14, 0.60)},
    'follow': {'Left': (-0.19, 1.43, 0.02), 'Right': (0.44, 1.30, 0.25)},
}


def mirror(clip):
    """The same steps for the one opposite: left and right change places."""
    names = clip['names']
    at = {n: i for i, n in enumerate(names)}
    turn = R.qmul(clip['rot'], R.qinv(np.broadcast_to(clip['rest'], clip['rot'].shape)))
    rot = clip['rot'].copy()
    for n, i in at.items():
        j = at.get(n.replace('Left', 'Right') if 'Left' in n else n.replace('Right', 'Left'), i)
        rot[:, i] = R.norm(R.qmul(turn[:, j] * np.array([1, -1, -1, 1.0]), np.broadcast_to(clip['rest'][i], (len(rot), 4))))
    hips = clip['hips'].copy()
    hips[:, 0] = 2 * clip['restHips'][0] - hips[:, 0]
    return {**clip, 'rot': rot, 'hips': hips}


def calm(clip, still, share):
    """Smaller steps: every bone on the way to how `still` stands at its beginning."""
    at = {n: i for i, n in enumerate(still['names'])}
    rot = clip['rot'].copy()
    for i, n in enumerate(clip['names']):
        if n in at:
            turn = R.qmul(still['rot'][0, at[n]], R.qinv(still['rest'][at[n]]))
            stand = R.norm(R.qmul(turn, clip['rest'][i]))
            rot[:, i] = R.slerp(rot[:, i], np.broadcast_to(stand, (len(rot), 4)).copy(), share)
    hips = clip['hips'].copy()
    mean = hips.mean(0)
    hips[:, [0, 2]] = mean[[0, 2]] + (hips - mean)[:, [0, 2]] * (1 - share)
    return {**clip, 'rot': rot, 'hips': hips}


def hold(part):
    size = SIZE[part]

    def arms(sk, delta):
        frames = len(delta[sk.by['Hips']])
        chain = ['Hips', 'Spine', 'Spine1', 'Spine2']
        for side, sign in (('Left', 1), ('Right', -1)):
            x, y, z = HANDS[part][side]
            if part == 'follow':
                x, z = -x, HOLD_APART - z
            goal = np.array([x, y, z]) / size
            pos = np.broadcast_to(sk.pos[sk.by['Hips']], (frames, 3)).astype(float)
            names = [*chain, side + 'Shoulder', side + 'Arm']
            for a, b in zip(names, names[1:]):
                i, j = sk.by[a], sk.by[b]
                pos = pos + R.qrot(R.qmul(delta[i], R.qinv(np.broadcast_to(sk.world[i], delta[i].shape))), np.broadcast_to(sk.pos[j] - sk.pos[i], (frames, 3)))
            up, low, hand = (sk.by[side + b] for b in ('Arm', 'ForeArm', 'Hand'))
            la, lb = np.linalg.norm(sk.pos[low] - sk.pos[up]), np.linalg.norm(sk.pos[hand] - sk.pos[low])
            to = goal - pos
            far = np.clip(np.linalg.norm(to, axis=-1, keepdims=True), 0.05, (la + lb) * 0.995)
            ahead = to / np.linalg.norm(to, axis=-1, keepdims=True)
            pole = np.array([sign * 0.75, -0.62, -0.15])
            pole = pole - ahead * (ahead @ pole)[:, None]
            pole /= np.linalg.norm(pole, axis=-1, keepdims=True)
            along = (la * la + far * far - lb * lb) / (2 * far)
            elbow = ahead * along + pole * np.sqrt(np.clip(la * la - along * along, 0, None))
            wrist = ahead * far - elbow
            rest_a, rest_b = sk.pos[low] - sk.pos[up], sk.pos[hand] - sk.pos[low]
            turn_a = np.array([R.between(rest_a, e) for e in elbow])
            turn_b = np.array([R.between(rest_b, w) for w in wrist])
            old = {k: v for k, v in delta.items() if sk.nodes[k].get('name', '').split(':')[-1].startswith(side + 'Hand')}
            delta[up] = R.norm(R.qmul(turn_a, np.broadcast_to(sk.world[up], (frames, 4))))
            delta[low] = R.norm(R.qmul(turn_b, np.broadcast_to(sk.world[low], (frames, 4))))
            for k in old:  # a quiet, open hand
                delta[k] = R.norm(R.qmul(turn_b, np.broadcast_to(sk.world[k], (frames, 4))))
    return arms


def one(job):
    source, name = job
    file, o = CLIPS[name]
    o = dict(o)
    sk = R.Skeleton(OUT / ('female.glb' if name.endswith('.f') or o.get('hold') == 'follow' else 'male.glb'))
    clip = R.load_fbx(Path(source) / f'{file}.fbx')
    if 'pose' in o:
        path, sides = o.pop('pose')
        clip = R.overlay(clip, R.load_fbx(Path(source) / f'{path}.fbx'), [s + b for s in sides for b in ARM], SPINE)
    if o.pop('mirror', False):
        clip = mirror(clip)
    if 'calm' in o:
        clip = calm(clip, R.load_fbx(Path(source) / (A + 'idle/general/male-standing-idle-01.fbx')), o.pop('calm'))
    if 'hold' in o:
        o['arms'] = hold(o.pop('hold'))
    made = R.retarget(clip, sk, **o)
    # walking and running begin with the same foot: the app lets one become the other in the middle of a step (`avatarRig.ts`)
    return name, R.left_first(sk, made) if name.split('.')[0] in ('Walk', 'Run') else made


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--source', required=True)
    ap.add_argument('--out', default=str(OUT))
    ap.add_argument('--only', help='names, for a look at new ones in another folder')
    args = ap.parse_args()
    out = Path(args.out)
    for n in list(CLIPS):
        if args.only and n not in args.only.split(','):
            del CLIPS[n]
    f = R.ClipFile(R.Skeleton(OUT / 'male.glb'), 'tools/avatars/build_clips.py')
    with ProcessPoolExecutor(4) as pool:
        made = dict(pool.map(one, [(args.source, n) for n in CLIPS]))
    report = {}
    for n in CLIPS:
        f.add(n, made[n])
        report[n] = {'seconds': f.report[n], 'source': CLIPS[n][0] + '.fbx'}
        if n.split('.')[0] in ('Walk', 'Run'):
            report[n]['metresPerSecond'] = round(made[n]['speed'], 3)
    size = f.write(out / 'clips.glb')
    info = json.loads((OUT / 'info.json').read_text())
    info['clips'] = report
    (out / 'info.json').write_text(json.dumps(info, indent=2, ensure_ascii=False) + '\n')
    print(len(CLIPS), 'clips,', size // 1024, 'KB')


if __name__ == '__main__':
    main()
