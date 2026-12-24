#!/usr/bin/env python3
"""Körebe: the movements of the girl and the boy, from the owner's motion repository SeedeXR/fbx-animations-curated (MIT; the FBX files stay out of this
public repository). `tools/avatars/build_clips.py` says how to get the repository and Python.

    v/bin/python tools/games/korebe/build_clips.py --source <folder>

Writes assets/games/korebe/{girl,boy}_clips.glb and src/features/games/games/korebe/view/pace.ts (how fast the feet of each walk travel).
"""
import argparse
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / 'tools' / 'animations'))
import retarget as R  # noqa: E402

A, OUT = 'animations/', ROOT / 'assets' / 'games' / 'korebe'
ARMS = [s + b for s in ('Left', 'Right') for b in ('Shoulder', 'Arm', 'ForeArm', 'Hand')]
CAREFUL, GROPE = A + 'locomotion/walk/careful-walk', A + 'creatures/zombie/zombie-walking'
WALK = {'girl': A + 'locomotion/walk/female-walk', 'boy': A + 'locomotion/walk/male-hurried-walk'}
RUN = {'girl': A + 'locomotion/run/female-run-forward', 'boy': A + 'locomotion/run/standard-running'}
# name: (file or one for each, options for retarget, arms = (file, start, end, times the walk is repeated first))
CLIPS = {
    'Idle': (A + 'idle/general/male-standing-idle-01', {}, None),
    'Alert': (A + 'idle/alert-scan/nervously-looking-around-left-to-right-loop', {}, None),
    'Walk': (WALK, {}, None),
    'Run': (RUN, {}, None),
    'Sneak': (A + 'locomotion/sneak-prone/female-ninja-sneak-walk', {}, None),
    'Crouch': (A + 'idle/general/crouch-idle', {}, None),
    'Clap': (A + 'gestures/applause/clap-while-standing', {'end': 2.4}, None),
    'Reach': (A + 'everyday/object-handling/reaching-out-gesture', {'start': 1.2, 'end': 3.2, 'loop': False, 'speed': 1.7}, None),
    'Laugh': (A + 'expressions/happy/laughing-standing', {}, None),
    'Cheer': (A + 'expressions/happy/super-excited', {}, None),
    'Shock': (A + 'expressions/fear-surprise/being-terrified-while-standing', {'start': 1, 'end': 6}, None),
    'Shame': (A + 'expressions/sad/covering-face-in-shame-after-defeat', {}, None),
    'BlindIdle': (A + 'idle/general/male-standing-idle-01', {}, (CAREFUL, 0, None, 1)),
    'BlindWalk': (WALK, {}, (CAREFUL, 0, None, 3)),
    'BlindRun': (WALK, {'speed': 1.35}, (GROPE, 0, None, 2, .72)),
    'Lunge': (A + 'locomotion/run/running-to-tackle', {'start': .55, 'end': 1.12, 'loop': False, 'place': 'lock'}, None),
    'Stumble': (A + 'reactions/stagger/brief-stumble-while-jogging', {'start': .3, 'end': 1.7, 'loop': False, 'place': 'lock'}, None),
    'Listen': (A + 'idle/general/crouch-idle', {'end': 4}, (CAREFUL, 0, 1.2, 1)),
    'Dance1': (A + 'dance/general/doing-the-chicken-dance', {'end': 9}, None),
    'Dance2': (A + 'dance/novelty/doing-the-twist-dance', {'end': 9}, None),
    'Dance3': (A + 'dance/club-world/the-popular-k-pop-dance', {'end': 9}, None),
}
PACED = ('Walk', 'Run', 'Sneak', 'BlindWalk', 'BlindRun')


def one(job):
    source, who, name = job
    file, o, arms = CLIPS[name]
    path = lambda f: Path(source) / f'{f[who] if isinstance(f, dict) else f}.fbx'  # noqa: E731
    clip = R.load_fbx(path(file))
    if arms:
        other, start, end, times, share = (*arms, 1.0)[:5]
        if times > 1:
            clip = R.tile(clip, times)
        clip = R.overlay(clip, R.load_fbx(path(other)), ARMS, 'Spine2', start, end, share)
    sk = R.Skeleton(OUT / f'{who}.glb')
    made = R.retarget(clip, sk, **o)
    # all of them begin with the same foot in front: one becomes the other in the middle of a step (`view/people.ts`)
    return who, name, R.left_first(sk, made) if name in PACED else made


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--source', required=True)
    source = ap.parse_args().source
    files = {w: R.ClipFile(R.Skeleton(OUT / f'{w}.glb'), 'tools/games/korebe/build_clips.py') for w in ('girl', 'boy')}
    with ProcessPoolExecutor(4) as pool:
        made = {(w, n): r for w, n, r in pool.map(one, [(source, w, n) for w in files for n in CLIPS])}
    for w, f in files.items():
        for n in CLIPS:
            f.add(n, made[w, n])
        print(w, f.write(OUT / f'{w}_clips.glb') // 1024, 'KB', f.report)
    row = lambda w: ', '.join(f"{n}: {made[w, n]['speed']:.2f}" for n in PACED)  # noqa: E731
    (ROOT / 'src/features/games/games/korebe/view/pace.ts').write_text(f"/** Made by `tools/games/korebe/build_clips.py`: metres a second the feet travel in each movement. */\nexport const PACE = {{\n  girl: {{ {row('girl')} }},\n  boy: {{ {row('boy')} }},\n}} as const;\n")


if __name__ == '__main__':
    main()
