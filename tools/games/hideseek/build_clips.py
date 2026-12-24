#!/usr/bin/env python3
"""Hangisi Sahte (hideseek): the movements of the woman and the man, from the owner's motion repository SeedeXR/fbx-animations-curated (MIT; the FBX files
stay out of this public repository). `tools/avatars/build_clips.py` says how to get the repository and Python.

    v/bin/python tools/games/hideseek/build_clips.py --source <folder>

Writes assets/games/hideseek/{girl,boy}_clips.glb and src/features/games/games/hideseek/view/pace.ts (how fast the feet of each run travel).
"""
import argparse
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / 'tools' / 'animations'))
import retarget as R  # noqa: E402

A, OUT = 'animations/', ROOT / 'assets' / 'games' / 'hideseek'
# name: (file or one for each, options for retarget)
CLIPS = {
    'Idle': (A + 'idle/general/male-standing-idle-01', {}),
    'Alert': (A + 'idle/alert-scan/nervously-looking-around-left-to-right-loop', {}),
    'Walk': ({'girl': A + 'locomotion/walk/female-normal-walk', 'boy': A + 'locomotion/walk/male-walk-forward-01'}, {}),
    # an easy run whose own pace is the game's: the feet neither hurry nor hang
    'Run': (A + 'locomotion/run/slow-run-forward', {}),
    'Touch': (A + 'locomotion/run/running-to-tackle', {'start': .55, 'end': 1.12, 'loop': False, 'place': 'lock'}),
    'Dizzy': (A + 'expressions/altered-state/rocking-back-and-forth-as-if-dizzy', {}),
    'Strike': (A + 'magic/casting/casting-a-magic-spell-wide-with-two-arms', {'loop': False, 'speed': 1.6}),
    'Caught': (A + 'creatures/zombie/zombie-getting-hit-and-falling-onto-back', {'loop': False, 'place': 'lock', 'speed': 1.25}),
    'Count': (A + 'expressions/sad/covering-face-in-shame-after-defeat', {}),
    'Cheer': (A + 'expressions/happy/super-excited', {}),
    'Sad': (A + 'expressions/victory-defeat/aj-defeat-idle', {'end': 6}),
    'Dance1': (A + 'dance/hip-hop/dancing-the-running-man', {'end': 8}),
    'Dance2': (A + 'dance/club-world/doing-the-shuffling-dance', {'end': 8}),
    'Dance3': (A + 'dance/general/dancing-the-macarena', {'end': 8}),
}
PACED = ('Walk', 'Run')


def one(job):
    source, who, name = job
    file, o = CLIPS[name]
    path = Path(source) / f'{file[who] if isinstance(file, dict) else file}.fbx'
    sk = R.Skeleton(OUT / f'{who}.glb')
    made = R.retarget(R.load_fbx(path), sk, **o)
    # both begin with the same foot in front: one becomes the other in the middle of a step (`kit/stage/mover.ts`)
    return who, name, R.left_first(sk, made) if name in PACED else made


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--source', required=True)
    source = ap.parse_args().source
    files = {w: R.ClipFile(R.Skeleton(OUT / f'{w}.glb'), 'tools/games/hideseek/build_clips.py') for w in ('girl', 'boy')}
    with ProcessPoolExecutor(4) as pool:
        made = {(w, n): r for w, n, r in pool.map(one, [(source, w, n) for w in files for n in CLIPS])}
    for w, f in files.items():
        for n in CLIPS:
            f.add(n, made[w, n])
        print(w, f.write(OUT / f'{w}_clips.glb') // 1024, 'KB', f.report)
    row = lambda w: ', '.join(f"{n}: {made[w, n]['speed']:.2f}" for n in PACED)  # noqa: E731
    (ROOT / 'src/features/games/games/hideseek/view/pace.ts').write_text(f"/** Made by `tools/games/hideseek/build_clips.py`: metres a second the feet travel in each movement. */\nexport const PACE = {{\n  girl: {{ {row('girl')} }},\n  boy: {{ {row('boy')} }},\n}} as const;\n")


if __name__ == '__main__':
    main()
