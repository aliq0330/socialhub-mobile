"""The one picture all hair shares: strands across (it repeats), root to tip down. Grey: the colour is the avatar's own choice (`engine/hairColor.ts`).

    python3 tools/avatars/hair/strands.py <folder to write>     -> hair_strands_base.jpg, hair_strands_normal.jpg
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, gaussian_filter1d

W, H = 512, 512
rng = np.random.default_rng(3)
y = np.arange(H) / H


def strands(n, wide, wave):
    """n strands, each a round ridge that wanders a little on its way down; also how far across each pixel lies on it."""
    height = np.zeros((H, W))
    tone = np.zeros((H, W))
    x = np.arange(W)
    for _ in range(n):
        x0 = rng.random() * W
        path = x0 + wave * (np.sin(2 * np.pi * (y * rng.uniform(.4, 1.3) + rng.random())) + .4 * np.sin(2 * np.pi * (y * rng.uniform(1.5, 3) + rng.random())))
        w = wide * rng.uniform(.6, 1.4) * (1 - .35 * y)
        d = (x[None] - path[:, None] + W / 2) % W - W / 2
        ridge = np.clip(1 - (d / w[:, None]) ** 2, 0, 1) ** .5 * rng.uniform(.55, 1)
        over = ridge > height
        tone[over] = rng.uniform(0, 1)
        height = np.maximum(height, ridge)
    return height, tone


locks, lt = strands(26, 17, 5)
fine, ft = strands(230, 3.2, 3)
hair, ht = strands(520, 1.3, 2)
h = locks * .5 + fine * .32 + hair * .18
grey = .60 + .20 * (h - h.mean()) / h.std() * .5 + .07 * (lt - .5) + .07 * (ft - .5) + .05 * (ht - .5)
grey = np.clip(gaussian_filter(grey, (1.2, .45), mode='wrap'), .25, .95)
relief = gaussian_filter(locks * 9 + fine * 2.6 + hair * .8, (3, .7), mode='wrap')
gx = (np.roll(relief, -1, 1) - np.roll(relief, 1, 1)) / 2
gy = gaussian_filter1d((np.roll(relief, -1, 0) - np.roll(relief, 1, 0)) / 2, 2, axis=0, mode='wrap')
n = np.dstack([-gx * .55, gy * .3, np.ones_like(gx)])
n /= np.linalg.norm(n, axis=2, keepdims=True)
out = Path(sys.argv[1])
# red: how long each little bunch of hairs is (the shader cuts the ends of a card along it, so no lock ends in a straight line)
col = np.arange(W)
long_ = np.zeros(W)
for _ in range(60):
    x0, w = rng.random() * W, rng.uniform(5, 20)
    long_ = np.maximum(long_, rng.uniform(.1, 1) * np.clip(1 - np.abs((col - x0 + W / 2) % W - W / 2) / w, 0, 1))
long_ = np.clip(long_ + rng.normal(0, .05, W), 0, 1)
red = np.repeat(long_[None], H, 0)
Image.fromarray((np.dstack([red, grey, grey]) * 255).astype(np.uint8)).save(out / 'hair_strands_base.jpg', quality=90, subsampling=0)
Image.fromarray(((n * .5 + .5) * 255).astype(np.uint8)).save(out / 'hair_strands_normal.jpg', quality=88)
