"""The houses of the street, step 3: the drawings of render.py as small pictures, the light of the windows on its own, and the far town (docs/HOME-STREET.md).
python3 tools/street/build.py <work folder> [evening] [day] [town] [life]
Only the named parts are made again; without a name all of them. `pictures.ts` is written from what lies in the folder."""
import pathlib
import random
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

WORK = pathlib.Path(sys.argv[1]) / 'o'
ROOT = pathlib.Path(__file__).resolve().parents[2]
OUT = ROOT / 'assets/street'
LIFE = pathlib.Path(sys.argv[1]) / 'life'
OUT.mkdir(parents=True, exist_ok=True)
STYLES = ['cottage', 'villa', 'tower', 'treehouse', 'lighthouse', 'dome', 'castle']
PARTS = sys.argv[2:] or ['evening', 'day', 'town', 'life']


def save(im, name):
    im.save(OUT / f'{name}.webp', quality=82, method=6, alpha_quality=88)


def picture(name):
    return Image.open(WORK / f'{name}.png').convert('RGBA')


def light(dark, lit, name, warm=(1, 1, 1)):
    """Only what shines: the lit picture where it is brighter than the dark one, see-through elsewhere."""
    a, b = (np.asarray(picture(n)).astype(np.float32) for n in (dark, lit))
    more = (b[..., :3] - a[..., :3]).max(-1)
    alpha = np.clip((more - 10) / 34, 0, 1) * b[..., 3]
    save(Image.fromarray(np.dstack([b[..., :3] * warm, alpha]).astype(np.uint8)), name)


def home(shut, open_, name):
    """By day: only what is different when somebody is in (the open door, the windows without curtains)."""
    a, b = (np.asarray(picture(n)).astype(np.float32) for n in (shut, open_))
    apart = np.abs(b[..., :3] - a[..., :3]).max(-1)
    mask = Image.fromarray((np.clip((apart - 9) / 16, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.GaussianBlur(.7))
    save(Image.fromarray(np.dstack([b[..., :3], np.asarray(mask) / 255 * b[..., 3]]).astype(np.uint8)), name)


def strip(name, cells, size):
    """The pictures of one movement side by side."""
    im = Image.new('RGBA', (size * len(cells), size))
    for i, c in enumerate(cells):
        im.paste(Image.open(LIFE / f'{name}_{c}.png').convert('RGBA').resize((size, size), Image.LANCZOS), (i * size, 0))
    save(im, name)


def drawn(w, h, draw, name):
    """Drawn four times as large, so that its edges are smooth."""
    im = Image.new('RGBA', (w * 4, h * 4))
    draw(ImageDraw.Draw(im))
    save(im.resize((w, h), Image.LANCZOS), name)


if 'evening' in PARTS:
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

if 'day' in PARTS:
    for s in STYLES:
        for roof in range(10):
            save(picture(f'{s}_{roof}_day'), f'{s}_{roof}_day')
        home(f'{s}_0_day', f'{s}_in', f'{s}_in')
    for n in [f'own_{k}' for k in ('low', 'gable', 'flat', 'hip')] + [f'flats_{n}' for n in range(1, 8)]:
        save(picture(f'{n}_day'), f'{n}_day')
        home(f'{n}_day', f'{n}_in', f'{n}_in')
    save(picture('free_day'), 'free_day')

if 'town' in PARTS:
    # the far town: a row of blocks that repeats, white, coloured by the theme; its windows are a second picture
    W, H, rnd = 1200, 300, random.Random(7)
    town, panes, awake = (Image.new('RGBA', (W, H)) for _ in range(3))
    a, b, e = (ImageDraw.Draw(q) for q in (town, panes, awake))
    odd = random.Random(3)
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
                    (e if odd.random() < .28 else b).rectangle((u, y, u + 7, y + 10), fill='white')
        x += w
    save(town, 'town')
    save(panes, 'panes')
    save(awake, 'panes_awake')  # those that go out and on again at night

if 'life' in PARTS:
    strip('owl', ('sit', 'blink', 'left', 'right', 'up', 'down'), 160)
    strip('sparrow', ('sit', 'nod', 'up', 'down'), 112)
    for i in range(3):
        soft = Image.open(LIFE / f'cloud_{i}.png').convert('RGBA')
        a = np.asarray(soft).astype(np.float32)
        a[..., :3][a[..., 3] < 8] = 255
        k = np.linspace(1, .55, a.shape[0])[:, None]  # thinner towards its foot
        a[..., 3] *= k
        save(Image.fromarray(a.astype(np.uint8)).filter(ImageFilter.GaussianBlur(2.2)), f'cloud_{i}')
    save(Image.open(LIFE / 'moon.png').convert('RGBA').resize((168, 168), Image.LANCZOS), 'moon')
    # a round light, white; the theme colours it
    y, x = np.mgrid[-1:1:128j, -1:1:128j]
    g = np.clip(1 - np.hypot(x, y), 0, 1) ** 1.9 * 255
    save(Image.fromarray(np.dstack([np.full((128, 128, 3), 255), g]).astype(np.uint8)), 'glow')

    # birds far away: three positions of the wings, white
    def flock(d):
        for i, up in enumerate((9, 1, -7)):
            o = i * 160
            for q in (-1, 1):
                p = [(o + 80 + q * 4, 62), (o + 80 + q * 34, 62 - up * 4), (o + 80 + q * 72, 66 - up * 2), (o + 80 + q * 34, 72 - up * 4), (o + 80 + q * 4, 76)]
                d.polygon(p, fill='white')
            d.ellipse((o + 70, 56, o + 90, 82), fill='white')
    drawn(120, 32, flock, 'bird')

    # a butterfly from above, white with a darker edge: the theme colours it
    def fly(d):
        for q in (-1, 1):
            c = 80
            for a, b, r, t, f in ((36, 50, 34, 30, '#FFFFFF'), (28, 100, 24, 24, '#EDEDED')):
                d.ellipse((c + q * a - r, b - t, c + q * a + r, b + t), fill=f)
            d.ellipse((c + q * 42 - 10, 34, c + q * 42 + 10, 54), fill='#B9B9B9')
        d.ellipse((74, 34, 86, 126), fill='#4A4A4A')
    drawn(40, 40, fly, 'butterfly')

names = sorted(f.stem for f in OUT.glob('*.webp'))
lines = ['// Written by tools/street/build.py: do not edit by hand.', "/** The pictures of the street on the Home tab (`docs/HOME-STREET.md`), by the names `pictureOf` gives. */", 'export const STREET_PICTURES: Readonly<Record<string, number>> = {']
lines += [f"  {n}: require('../../../../assets/street/{n}.webp')," for n in names]
(ROOT / 'src/features/map/street/pictures.ts').write_text('\n'.join(lines) + '\n};\n')
print(len(names), 'pictures,', sum(f.stat().st_size for f in OUT.glob('*.webp')) // 1024, 'KB')
