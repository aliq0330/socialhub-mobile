#!/usr/bin/env python3
"""Stage 1 of the avatar-creator bake: writes one Ara character file per export (base, morph variants, wardrobe carriers,
texture variants) into <work>/<sex>/params/ and an argument list per batch into <work>/<sex>/batches/*.args.
Then run, for each batch:  npx --yes ara3d export $(cat <batch>.args) --no-animations --out <work>/<sex>/out
(and the clip export printed at the end). Stage 2 is bake.py.
Usage: python3 tools/avatar-creator/prepare.py <work dir> [male|female ...]"""
import copy
import json
import os
import sys

from recipe import BIPOLAR, BROW_STYLES, CLIPS, EYE_COLORS, ITEMS, MACROS, SKIN_TEXTURES, UNIPOLAR, base_params


def variants(sex):
    base = base_params(sex)
    out = [('base', base)]

    def mk(name, fn):
        p = copy.deepcopy(base)
        p['name'] = f'{sex}_{name}'
        fn(p)
        out.append((name, p))

    for mid, key, lo, hi, sexes in MACROS:
        if sex not in sexes:
            continue
        mk(f'm_{mid}_plus', lambda p, k=key, v=hi: p.__setitem__(k, v))
        mk(f'm_{mid}_minus', lambda p, k=key, v=lo: p.__setitem__(k, v))
    for mid, mods, sexes in BIPOLAR:
        if sex not in sexes:
            continue
        mk(f'm_{mid}_plus', lambda p, ms=mods: p['modifiers'].update({m: 1 for m in ms}))
        mk(f'm_{mid}_minus', lambda p, ms=mods: p['modifiers'].update({m: -1 for m in ms}))
    for mid, mods, sexes in UNIPOLAR:
        if sex not in sexes:
            continue
        mk(f'm_{mid}_plus', lambda p, ms=mods: p['modifiers'].update({m: 1 for m in ms}))
    for iid, slot, key, value, sexes in ITEMS:
        if sex not in sexes:
            continue
        def put(p, k=key, v=value):
            if k == 'accessories':
                p['accessories'] = [v]
            else:
                p[k] = v
        mk(f'i_{iid}', put)
    for e in EYE_COLORS:
        mk(f't_eyes_{e}', lambda p, v=e: p.__setitem__('eyes', v))
    for b in BROW_STYLES:
        mk(f't_brows_{b}', lambda p, v=b: p.__setitem__('eyebrows', v))
    for s in SKIN_TEXTURES[sex]:
        mk(f't_skin_{s}', lambda p, v=s: p.__setitem__('skin', v))
    return out


def main():
    work = sys.argv[1]
    sexes = sys.argv[2:] or ['male', 'female']
    for sex in sexes:
        pdir = os.path.join(work, sex, 'params')
        bdir = os.path.join(work, sex, 'batches')
        os.makedirs(pdir, exist_ok=True)
        os.makedirs(bdir, exist_ok=True)
        files = []
        for name, params in variants(sex):
            f = os.path.join(pdir, f'{name}.json')
            json.dump({'kind': 'ara-character', 'version': 1, 'params': params}, open(f, 'w'), indent=1)
            files.append(f)
        for i in range(0, len(files), 60):
            with open(os.path.join(bdir, f'b{i // 60:02d}.args'), 'w') as fh:
                fh.write(' '.join(f'--params {f}' for f in files[i:i + 60]))
        clip = copy.deepcopy(base_params(sex))
        clip['name'] = f'{sex}_clips'
        clip['animations'] = True
        cf = os.path.join(work, sex, 'clips.json')
        json.dump({'kind': 'ara-character', 'version': 1, 'params': clip}, open(cf, 'w'), indent=1)
        print(sex, len(files), 'exports;', 'clips: npx --yes ara3d export --params', cf, '--animations', ','.join(CLIPS), '--out', os.path.join(work, sex, 'clips'))


if __name__ == '__main__':
    main()
