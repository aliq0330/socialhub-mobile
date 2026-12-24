#!/usr/bin/env python3
"""Ejderha Geçidi: the movements of the players (the app's own two avatars), from the owner's motion repository SeedeXR/fbx-animations-curated (MIT; the
FBX files stay out of this public repository). `tools/avatars/build_clips.py` says how to get the repository and Python.

    v/bin/python tools/games/dragon/build_clips.py --source <folder>
    node tools/animations/sheet.mjs assets/avatars/male.glb assets/games/dragon/clips.glb <folder>      # look at them

Writes assets/games/dragon/clips.glb and src/features/games/games/dragon/view/pace.ts (how fast the feet travel). Made on the man's skeleton; the woman
plays the same clips, her hips a little lower, and walks and runs in her own way ("<name>.f"). Every walk and run begins with the left foot in front, so
that one can become the other in the middle of a step (`kit/stage/mover.ts`).
"""
import argparse
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / 'tools' / 'animations'))
import retarget as R  # noqa: E402

OUT = ROOT / 'assets' / 'games' / 'dragon'
BODY = ROOT / 'assets' / 'avatars' / 'male.glb'
L, T = 'locomotion/', 'traversal/'
once = lambda a, b, place='lock': {'start': a, 'end': b, 'loop': False, 'place': place}  # noqa: E731
# name: (file, options for retarget); 'level' keeps the hips at standing height (the game itself lifts and drops the body), 'step' begins with the left foot in front
CLIPS = {
    'Walk': (L + 'walk/male-walk-forward-01', {}, 'step'),
    'Walk.f': (L + 'walk/female-normal-walk', {}, 'step'),
    'Run': (L + 'run/medium-speed-running', {}, 'step'),
    'Run.f': (L + 'run/female-run-forward', {}, 'step'),
    'Leap': (T + 'jump/running-jump-to-run-forward', once(0.6, 1.02), 'level'),
    'Hop': (T + 'jump/jumping-in-place', once(0.62, 0.98), 'level'),
    'Glide': (T + 'swim-float/floating', {}, 'level'),
    'Land': (T + 'jump/jumping-in-place', once(1.14, 1.62)),
    'Drop': (T + 'jump/jump-in-place', once(1.5, 2.3)),
    'Push': ('magic/casting/two-handed-casting-spell-fowards', once(1.12, 2.35)),
    'Fling': ('reactions/death/dying-flying-backward', once(0.12, 0.86), 'level'),
    'Flail': (T + 'swim-float/floating-in-air-flailing-arms', {}, 'level'),
}


def one(job):
    source, name = job
    file, o, *more = CLIPS[name]
    sk = R.Skeleton(BODY)
    made = R.retarget(R.load_fbx(Path(source) / 'animations' / f'{file}.fbx'), sk, fingers=False, **o)
    if 'level' in more:
        made['hips'][:] = sk.nodes[made['hipsNode']]['translation']
    if 'step' in more:
        made = R.left_first(sk, made)
    return name, made


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--source', required=True)
    source = ap.parse_args().source
    f = R.ClipFile(R.Skeleton(BODY), 'tools/games/dragon/build_clips.py')
    with ProcessPoolExecutor(4) as pool:
        made = dict(pool.map(one, [(source, n) for n in CLIPS]))
    for n in CLIPS:
        f.add(n, made[n])
    print(len(CLIPS), 'clips,', f.write(OUT / 'clips.glb') // 1024, 'KB', f.report)
    row = lambda s: ', '.join(f"{n}: {made[n + s]['speed']:.2f}" for n in ('Walk', 'Run'))  # noqa: E731
    (ROOT / 'src/features/games/games/dragon/view/pace.ts').write_text(f"/** Made by `tools/games/dragon/build_clips.py`: metres a second the feet travel (on the 1.9 m model). */\nexport const PACE = {{ male: {{ {row('')} }}, female: {{ {row('.f')} }} }} as const;\n")


if __name__ == '__main__':
    main()
