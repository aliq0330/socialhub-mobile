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
}


def one(job):
    source, name = job
    file, o = CLIPS[name]
    o = dict(o)
    sk = R.Skeleton(OUT / ('female.glb' if name.endswith('.f') else 'male.glb'))
    clip = R.load_fbx(Path(source) / f'{file}.fbx')
    if 'pose' in o:
        path, sides = o.pop('pose')
        clip = R.overlay(clip, R.load_fbx(Path(source) / f'{path}.fbx'), [s + b for s in sides for b in ARM], SPINE)
    made = R.retarget(clip, sk, **o)
    # walking and running begin with the same foot: the app lets one become the other in the middle of a step (`avatarRig.ts`)
    return name, R.left_first(sk, made) if name.split('.')[0] in ('Walk', 'Run') else made


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--source', required=True)
    ap.add_argument('--out', default=str(OUT))
    args = ap.parse_args()
    out = Path(args.out)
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
