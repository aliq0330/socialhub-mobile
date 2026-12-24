#!/usr/bin/env python3
"""Yakan Top: the movements of the players (the app's own two avatars), from the owner's motion repository SeedeXR/fbx-animations-curated (MIT; the
FBX files stay out of this public repository). `tools/avatars/build_clips.py` says how to get the repository and Python.

    v/bin/python tools/games/dodgeball/build_clips.py --source <folder>
    node tools/animations/sheet.mjs assets/avatars/male.glb assets/games/dodgeball/clips.glb <folder>      # look at them

Writes assets/games/dodgeball/clips.glb and src/features/games/games/dodgeball/view/pace.ts (how fast the feet travel in each run). Made on the man's
skeleton; the woman plays the same clips, her hips a little lower (`view/players.ts`). Fingers follow the hand: nobody sees them move at this distance.
"""
import argparse
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / 'tools' / 'animations'))
import retarget as R  # noqa: E402

OUT = ROOT / 'assets' / 'games' / 'dodgeball'
BODY = ROOT / 'assets' / 'avatars' / 'male.glb'
S, L = 'sports-fitness/', 'locomotion/'
once = lambda a, b, speed=1.0, place='lock': {'start': a, 'end': b, 'loop': False, 'place': place, 'speed': speed}  # noqa: E731
# name: (file, options for retarget); a third entry 'level' keeps the hips at standing height (the game itself lifts a jump)
CLIPS = {
    'Ready': (S + 'soccer/goalkeeper-idle-without-ball', {}),
    'Hold': (S + 'soccer/goalkeeper-idle-holding-ball', {}),
    'Run': (L + 'run/medium-speed-running', {}),
    'Back': (L + 'run/backwards-running', {}),
    'Left': (S + 'soccer/soccer-strafe-left', {}),
    'Right': (S + 'soccer/soccer-strafe-right', {}),
    'Jump': ('traversal/jump/jumping-in-place', once(0.62, 1.16), 'level'),
    'Slide': (S + 'soccer/soccer-slide-tackle', once(0.13, 0.95)),
    'Throw': (S + 'football/quarterback-scramble-and-pass', once(5.0, 5.95)),
    'Pass': (S + 'soccer/soccer-sideline-throw-in', once(0.5, 1.3)),
    'Catch': (S + 'soccer/goalkeeper-catching-ball-medium-height', once(0.1, 1.0)),
    'Flip': ('reactions/hit-reaction/getting-hit-and-flipping-backwards', once(0.45, 1.75)),
    'Fly': ('reactions/death/dying-flying-backward', once(0.1, 1.9)),
    'Up': ('reactions/hit-reaction/getting-hit-and-flipping-backwards', once(1.75, 2.66)),
    'Idle': ('idle/general/male-standing-idle-01', {'end': 6}),
    'Clap': ('gestures/applause/clap-while-standing', {'end': 2.4}),
    'Cheer': ('expressions/victory-defeat/celebrating-after-a-win', {'end': 7}),
    'Excited': ('expressions/happy/super-excited', {}),
    'Sad': ('expressions/sad/standing-in-a-sad-disposition', {}),
    'Shame': ('expressions/sad/covering-face-in-shame-after-defeat', {}),
    'Dance1': ('dance/general/doing-the-chicken-dance', {'end': 8}),
    'Dance2': ('dance/novelty/doing-the-twist-dance', {'end': 8}),
    'Dance3': ('dance/club-world/the-popular-k-pop-dance', {'end': 8}),
    'Dance4': ('dance/latin/female-samba-pagode-variation-five-loop', {'end': 8}),
}
PACED = ('Run', 'Back', 'Left', 'Right')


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
    f = R.ClipFile(R.Skeleton(BODY), 'tools/games/dodgeball/build_clips.py')
    with ProcessPoolExecutor(4) as pool:
        made = dict(pool.map(one, [(source, n) for n in CLIPS]))
    for n in CLIPS:
        f.add(n, made[n])
    OUT.mkdir(parents=True, exist_ok=True)
    print(len(CLIPS), 'clips,', f.write(OUT / 'clips.glb') // 1024, 'KB', f.report)
    row = ', '.join(f"{n}: {made[n]['speed']:.2f}" for n in PACED)
    pace = ROOT / 'src/features/games/games/dodgeball/view/pace.ts'
    pace.parent.mkdir(parents=True, exist_ok=True)
    pace.write_text(f"/** Made by `tools/games/dodgeball/build_clips.py`: metres a second the feet travel in each run (on the 1.9 m model). */\nexport const PACE = {{ {row} }} as const;\n")


if __name__ == '__main__':
    main()
