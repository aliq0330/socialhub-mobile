#!/usr/bin/env python3
"""Balon Savaşı: the movements of the players (the app's own two avatars), from the owner's motion repository SeedeXR/fbx-animations-curated (MIT; the
FBX files stay out of this public repository). `tools/avatars/build_clips.py` says how to get the repository and Python.

    v/bin/python tools/games/balloons/build_clips.py --source <folder>
    node tools/animations/sheet.mjs assets/avatars/male.glb assets/games/balloons/clips.glb <folder>      # look at them

Writes assets/games/balloons/clips.glb and src/features/games/games/balloons/view/pace.ts (how fast the feet travel in each run). Made on the man's
skeleton; the woman plays the same clips, her hips a little lower (`view/players.ts`). Fingers follow the hand: nobody sees them move at this distance.
"""
import argparse
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / 'tools' / 'animations'))
import retarget as R  # noqa: E402

OUT = ROOT / 'assets' / 'games' / 'balloons'
BODY = ROOT / 'assets' / 'avatars' / 'male.glb'
L = 'locomotion/'
once = lambda a, b, speed=1.0, place='lock': {'start': a, 'end': b, 'loop': False, 'place': place, 'speed': speed}  # noqa: E731
# name: (file, options for retarget); a third entry 'level' keeps the hips at standing height (the game itself lifts a jump)
CLIPS = {
    'Idle': ('idle/general/male-standing-idle-01', {'end': 6}),
    'Run': (L + 'run/medium-speed-running', {}),
    # in step with the run above, whatever foot that begins with
    'Walk': (L + 'walk/male-walk-forward-01', {}),
    'Walk.f': (L + 'walk/female-normal-walk', {}),
    'Back': (L + 'run/backwards-running', {}),
    'Left': ('sports-fitness/soccer/soccer-strafe-left', {}),
    'Right': ('sports-fitness/soccer/soccer-strafe-right', {}),
    'Jump': ('traversal/jump/jumping-in-place', once(0.62, 1.16), 'level'),
    'Float': ('traversal/swim-float/floating', {}, 'level'),
    'Drop': ('traversal/fall-land/falling-in-the-air-idle', {}, 'level'),
    'Flail': ('traversal/swim-float/floating-in-air-flailing-arms', {}, 'level'),
    'Hang': ('traversal/hang-ledge/hanging-by-hands-gently-swaying', {}, 'level'),
    'Thrown': ('reactions/hit-reaction/getting-hit-and-flipping-backwards', once(0.45, 1.75)),
    # a balloon bursts right behind the head: only the upper half plays it, whatever the legs do
    'Pop': ('reactions/hit-reaction/getting-hit-from-back', once(0.62, 3.0, 2.3)),
    'Aim': ('combat-armed/pistol/idle-with-aimed-pistol', {'end': 2}),
    'Lob': ('sports-fitness/football/quarterback-scramble-and-pass', once(5.0, 5.95)),
    'Pull': ('traversal/swing-rope/mime-pulling-a-rope', {'end': 5}),
    'Cheer': ('expressions/victory-defeat/celebrating-after-a-win', {'end': 7}),
    'Clap': ('gestures/applause/clap-while-standing', {'end': 2.4}),
    'Sad': ('expressions/sad/standing-in-a-sad-disposition', {}),
    'Dance1': ('dance/novelty/doing-the-twist-dance', {'end': 8}),
    'Dance2': ('dance/club-world/the-popular-k-pop-dance', {'end': 8}),
    'Dance3': ('dance/latin/female-samba-pagode-variation-five-loop', {'end': 8}),
    'Dance4': ('traversal/jump/ecstatic-jumping-with-both-legs-and-arms', {}),
}
PACED = ('Walk', 'Run', 'Back', 'Left', 'Right')


def one(job):
    source, name = job
    file, o, *more = CLIPS[name]
    made = R.retarget(R.load_fbx(Path(source) / 'animations' / f'{file}.fbx'), R.Skeleton(BODY), fingers=False, **o)
    if 'level' in more:
        made['hips'][:] = made['hips'].mean(0)
        made['hips'][:] = R.Skeleton(BODY).nodes[made['hipsNode']]['translation']
    return name, made


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--source', required=True)
    source = ap.parse_args().source
    f = R.ClipFile(R.Skeleton(BODY), 'tools/games/balloons/build_clips.py')
    with ProcessPoolExecutor(4) as pool:
        made = dict(pool.map(one, [(source, n) for n in CLIPS]))
    sk = R.Skeleton(BODY)
    ahead = R.left_ahead(sk, made['Run'])[:-1]
    for n in ('Walk', 'Walk.f'):
        made[n] = R.left_first(sk, made[n], int(ahead.argmax()) / len(ahead))
    for n in CLIPS:
        f.add(n, made[n])
    OUT.mkdir(parents=True, exist_ok=True)
    print(len(CLIPS), 'clips,', f.write(OUT / 'clips.glb') // 1024, 'KB', f.report)
    row = ', '.join(f"{n}: {made[n]['speed']:.2f}" for n in PACED)
    pace = ROOT / 'src/features/games/games/balloons/view/pace.ts'
    pace.parent.mkdir(parents=True, exist_ok=True)
    pace.write_text(f"/** Made by `tools/games/balloons/build_clips.py`: metres a second the feet travel in each run (on the 1.9 m model). */\nexport const PACE = {{ {row} }} as const;\n")


if __name__ == '__main__':
    main()
