"""The people in the stands, step 2: the pictures of draw.mjs become one sheet (eight looks across, three poses down): people.jpg the colours, mask.jpg where
somebody is (red) and where the top is that the game dyes (green).     python3 tools/games/crowd/build.py <work folder>"""
import os, sys
import numpy as np
from PIL import Image, ImageFilter

W, H = 128, 256
out = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../../assets/games/crowd'))
os.makedirs(out, exist_ok=True)
people, mask = Image.new('RGB', (W * 8, H * 3)), Image.new('RGB', (W * 8, H * 3))
for i in range(8):
    for k in range(3):
        load = lambda n: Image.open(f'{sys.argv[1]}/{n}.webp').convert('RGBA')
        whole, top = load(f'{i}_{k}'), load(f'{i}_{k}_top')
        a = np.asarray(whole, np.float32); cover = a[..., 3:] / 255
        small = lambda x: np.stack([np.asarray(Image.fromarray(x[..., c]).resize((W, H), Image.BOX)) for c in range(x.shape[2])], 2)
        rgb, c = small(a[..., :3] * cover), small(cover)
        rgb = rgb / np.maximum(c, 1e-3)
        # the colours run on past the edge of the body, so that nothing of the background shines through there
        known = c[..., 0] > .05; img = rgb * known[..., None]; w = known.astype(np.float32)
        for _ in range(6):
            s = sum(np.roll(np.roll(img, y, 0), x, 1) for y in (-1, 0, 1) for x in (-1, 0, 1)); n = sum(np.roll(np.roll(w, y, 0), x, 1) for y in (-1, 0, 1) for x in (-1, 0, 1))
            new = (w == 0) & (n > 0); img[new] = (s / np.maximum(n, 1)[..., None])[new]; w[new] = 1
        people.paste(Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)), (i * W, k * H))
        t = small(np.asarray(top, np.float32)[..., 3:] / 255)
        mask.paste(Image.fromarray(np.clip(np.concatenate([c, np.minimum(c, t), c * 0], 2) * 255, 0, 255).astype(np.uint8)), (i * W, k * H))
people.save(f'{out}/people.jpg', quality=84, optimize=True)
mask.save(f'{out}/mask.jpg', quality=82, optimize=True, subsampling=0)
