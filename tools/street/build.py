"""The houses of the street, step 3: the drawings of render.py as small pictures, the light of the windows on its own, and the far town (docs/HOME-STREET.md).
python3 tools/street/build.py <work folder>"""
import pathlib
import random
import sys

import numpy as np
from PIL import Image, ImageDraw

WORK = pathlib.Path(sys.argv[1]) / 'o'
ROOT = pathlib.Path(__file__).resolve().parents[2]
OUT = ROOT / 'assets/street'
OUT.mkdir(parents=True, exist_ok=True)
STYLES = ['cottage', 'villa', 'tower', 'treehouse', 'lighthouse', 'dome', 'castle']
names = []


def save(im, name):
    im.save(OUT / f'{name}.webp', quality=82, method=6, alpha_quality=88)
    names.append(name)


def picture(name):
    return Image.open(WORK / f'{name}.png').convert('RGBA')


def light(dark, lit, name, warm=(1, 1, 1)):
    """Only what shines: the lit picture where it is brighter than the dark one, see-through elsewhere."""
    a, b = (np.asarray(picture(n)).astype(np.float32) for n in (dark, lit))
    more = (b[..., :3] - a[..., :3]).max(-1)
    alpha = np.clip((more - 10) / 34, 0, 1) * b[..., 3]
    save(Image.fromarray(np.dstack([b[..., :3] * warm, alpha]).astype(np.uint8)), name)


for s in STYLES:
    for roof in range(10):
        save(picture(f'{s}_{roof}'), f'{s}_{roof}')
    light(f'{s}_0', f'{s}_lit', f'{s}_lit')
for k in ('low', 'gable', 'flat', 'hip'):
    save(picture(f'own_{k}'), f'own_{k}')
    light(f'own_{k}', f'own_{k}_lit', f'own_{k}_lit', (1, .85, .45))  # their rooms are drawn white
for n in range(1, 8):
    save(picture(f'flats_{n}'), f'flats_{n}')
    light(f'flats_{n}', f'flats_{n}_lit', f'flats_{n}_lit')
save(picture('free'), 'free')

# the far town: a row of blocks that repeats, white, coloured by the theme; its windows are a second picture
W, H, rnd = 1200, 300, random.Random(7)
town, panes = Image.new('RGBA', (W, H)), Image.new('RGBA', (W, H))
a, b = ImageDraw.Draw(town), ImageDraw.Draw(panes)
a.rectangle((0, 268, W, H), fill='white')
x = 0
while x < W:
    w = min(rnd.randint(56, 96), W - x)
    if W - x - w < 40:
        w = W - x
    top = rnd.randint(40, 190)
    a.rectangle((x + 7, top, x + w - 7, H), fill='white')
    for y in range(top + 16, 262, 24):
        for u in range(x + 18, x + w - 22, 17):
            if rnd.random() < .3:
                b.rectangle((u, y, u + 7, y + 10), fill='white')
    x += w
save(town, 'town')
save(panes, 'panes')

lines = ['// Written by tools/street/build.py: do not edit by hand.', '/* eslint-disable @typescript-eslint/no-require-imports */', "/** The pictures of the street on the Home tab (`docs/HOME-STREET.md`), by the names `pictureOf` gives. */", 'export const STREET_PICTURES: Readonly<Record<string, number>> = {']
lines += [f"  {n}: require('../../../../assets/street/{n}.webp')," for n in names]
(ROOT / 'src/features/map/street/pictures.ts').write_text('\n'.join(lines) + '\n};\n')
print(len(names), 'pictures,', sum(f.stat().st_size for f in OUT.glob('*.webp')) // 1024, 'KB')
