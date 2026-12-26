#!/usr/bin/env python3
"""Hırsız Polis: the movements of thieves and policemen (the app's own two avatars), from the owner's motion repository SeedeXR/fbx-animations-curated (MIT;
the FBX files stay out of this public repository). `tools/avatars/build_clips.py` says how to get the repository and Python.

    v/bin/python tools/games/copsrobbers/build_clips.py --source <folder>
    node tools/animations/sheet.mjs assets/avatars/male.glb assets/games/copsrobbers/clips.glb <folder>      # look at them

Writes assets/games/copsrobbers/clips.glb and src/features/games/games/copsrobbers/view/pace.ts. Made on the man's skeleton; the woman plays the same clips, her hips a
little lower, and walks and runs in her own way ("<name>.f"). Every walk and run begins with the left foot in front (`kit/stage/mover.ts`).
"""
import argparse
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / 'tools' / 'animations'))
import retarget as R  # noqa: E402

BODY = ROOT / 'assets' / 'avatars' / 'male.glb'
L, T = 'locomotion/', 'traversal/'
once = lambda a, b, place='lock': {'start': a, 'end': b, 'loop': False, 'place': place}  # noqa: E731
# name: (file, options for retarget); 'level' keeps the hips at standing height (the game itself lifts and drops the body), 'step' begins with the left foot in front
CLIPS = {
    'Walk': (L + 'walk/male-walk-forward-01', {}, 'step'),
    'Walk.f': (L + 'walk/female-normal-walk', {}, 'step'),
    'Run': (L + 'run/medium-speed-running', {}, 'step'),
    'Run.f': (L + 'run/female-run-forward', {}, 'step'),
    'Sprint': (L + 'sprint/standard-sprint', {}, 'step'),
    'Dive': (T + 'fall-land/diving-from-a-run-pose', once(0.42, 0.86)),
    'Slide': ('sports-fitness/soccer/soccer-slide-tackle', once(0.13, 0.95)),
    'Rise': ('sports-fitness/soccer/standing-up-from-a-soccer-fall', once(0, 1.66)),
    'Hang': (T + 'hang-ledge/hanging-by-hands-gently-swaying', {}),
    'Leap': (T + 'jump/jumping-from-a-sprint', once(0.1, 0.56), 'level'),
    'Fall': (T + 'fall-land/mid-air-falling-idle', {}, 'level'),
    'Land': (T + 'fall-land/land-from-fall-a-to-standing-idle', once(0.26, 1.35)),
    'Caught': ('postures/standing-seated-pose/sitting-disbelief-with-hands-on-head', once(0.4, 3.4)),
    'Take': ('everyday/chores-labour/picking-fruit-at-eye-level', {}),
    'Free': ('everyday/doors-drawers/attempting-to-open-a-door', {}),
    'Nervous': ('idle/alert-scan/look-around-nervously', {}),
    'Shame': ('expressions/sad/covering-face-in-shame-after-defeat', {}),
    'Laugh': ('expressions/happy/laughing-standing', {'start': 0, 'end': 5}),
    'Whistle': ('gestures/conversation/short-yell-while-standing', once(0.75, 2.6)),
    'Throw': ('gestures/taunt-misc/taunting-throwing-arms-back', once(0.95, 2.2)),
}


def one(job):
    source, name = job
    file, o, *more = CLIPS[name]
    sk = R.Skeleton(BODY)
    clip = R.load_fbx(Path(source) / 'animations' / f'{file}.fbx')
    made = R.retarget(clip, sk, fingers=False, **o)
    if 'level' in more:
        made['hips'][:] = sk.nodes[made['hipsNode']]['translation']
    if 'step' in more:
        made = R.left_first(sk, made)
    return name, made


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--source', required=True)
    ap.add_argument('--files', action='store_true', help='only print the files that are needed')
    a = ap.parse_args()
    if a.files:
        print('\n'.join(f'animations/{c[0]}.fbx' for c in CLIPS.values()))
        return
    f = R.ClipFile(R.Skeleton(BODY), 'tools/games/copsrobbers/build_clips.py')
    with ProcessPoolExecutor(4) as pool:
        made = dict(pool.map(one, [(a.source, n) for n in CLIPS]))
    for n in CLIPS:
        f.add(n, made[n])
    print(len(CLIPS), 'clips,', f.write(ROOT / 'assets/games/copsrobbers/clips.glb') // 1024, 'KB', f.report)
    row = lambda s: ', '.join(f"{n}: {made[n + s]['speed']:.2f}" for n in ('Walk', 'Run', 'Sprint') if n + s in made)  # noqa: E731
    (ROOT / 'src/features/games/games/copsrobbers/view/pace.ts').write_text(f"/** Made by `tools/games/copsrobbers/build_clips.py`: metres a second the feet travel (on the 1.9 m model). */\nexport const PACE = {{ male: {{ {row('')} }}, female: {{ {row('.f')} }} }} as const;\n")


if __name__ == '__main__':
    main()
