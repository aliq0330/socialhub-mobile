"""Pictures of the grown trees: bark (left) and leaves (right) side by side. python -I tree_pictures.py <models.json> <work> <ez-tree package>"""
import json, sys
import numpy as np
from PIL import Image

cfg, work, pkg = sys.argv[1:4]
A = f'{pkg}/src/lib/assets'
for mid, s in json.load(open(cfg)).items():
    if s['src'] != 'tree':
        continue
    t = json.load(open(f'{work}/{mid}.json'))['tree']
    H = 512
    bark = np.asarray(Image.open(f"{A}/bark/{t['bark']}_color_1k.jpg").convert('RGB').resize((H, H), Image.BOX), float) / 255
    ao = np.asarray(Image.open(f"{A}/bark/{t['bark']}_ao_1k.jpg").convert('L').resize((H, H), Image.BOX), float)[..., None] / 255
    nor = np.asarray(Image.open(f"{A}/bark/{t['bark']}_normal_1k.jpg").convert('RGB').resize((H, H), Image.BOX), float) / 255
    leaf = Image.open(f"{A}/leaves/{t['leaf']}_color.png").convert('RGBA')
    a = np.asarray(leaf, float) / 255
    al = a[..., 3:4]
    # colour spread under the holes, so that no light rim shows
    small = leaf.resize((32, 32), Image.BOX)
    sm = np.asarray(small, float) / 255
    mean = (a[..., :3] * al).sum((0, 1)) / al.sum()
    fill = np.where(al > 0.5, a[..., :3], mean)
    fill = np.asarray(Image.fromarray((fill * 255).astype(np.uint8)).resize((H, H), Image.BOX), float) / 255
    al = np.asarray(Image.fromarray((al[..., 0] * 255).astype(np.uint8)).resize((H, H), Image.BOX), float) / 255
    c = np.array([int(t['tint'][i:i + 2], 16) / 255 for i in (1, 3, 5)])
    lum = fill @ np.array([.3, .59, .11])
    rel = lum / lum[al > .5].mean()
    mix = .85 if t['bloom'] else .6
    col = fill * (1 - mix) + mix * c * np.clip(rel[..., None], .35, 1.6)
    out = np.concatenate([np.clip(bark * (0.4 + .6 * ao) * 1.1, 0, 1), np.clip(col, 0, 1)], 1)
    Image.fromarray((out * 255).astype(np.uint8)).save(f'{work}/{mid}_c.png')
    nr = np.full((H, H * 2, 3), .5)
    nr[:, :H, :2] = nor[..., :2]
    nr[:, :H, 2] = 1
    nr[:, H:, 2] = np.clip((al - .5) * 1.6 + .5, 0, 1)
    Image.fromarray((nr * 255).astype(np.uint8)).save(f'{work}/{mid}_n.png')
