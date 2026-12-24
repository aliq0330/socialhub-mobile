"""Yakan Top, the last step: the three baked lights as one small picture each for hall and court (docs/DODGEBALL.md).
  python tools/games/dodgeball/finish.py <work folder of hall.py> <repository>  ->  assets/games/dodgeball/light_{hall,court}.jpg"""
import sys
import numpy as np
from PIL import Image, ImageFilter
W, REPO = sys.argv[1], sys.argv[2]
RANGE = (2.2, 1.6, 1.6)  # the same numbers in view/hall.ts: lamps, blue neon, red neon
for name in ('hall', 'court'):
    out = []
    for which, top in zip(('hall', 'b', 'r'), RANGE):
        x = np.clip(np.load(f'{W}/light_{name}_{which}.npy').astype(np.float32) / top, 0, 1); print(name, which, 'mean', round(float(x.mean() * top), 3), 'cut off', round(float((x >= 1).mean() * 100), 2), '%')
        s = np.where(x <= .0031308, x * 12.92, 1.055 * np.maximum(x, 1e-9) ** (1 / 2.4) - .055)
        im = Image.fromarray((s * 255 + .5).astype(np.uint8)).filter(ImageFilter.MedianFilter(3))
        if name == 'court': im = im.filter(ImageFilter.GaussianBlur(2.2))
        out.append(np.asarray(im))
    Image.fromarray(np.stack(out, 2)).save(f'{REPO}/assets/games/dodgeball/light_{name}.jpg', quality=90, optimize=True, subsampling=0)
