"""Cuts the owner's 24 pictures of Catpa (source/sheet-1..6.webp, four poses each on a light blue ground) out of their ground.
    python3 tools/mascot/cut.py <out folder>      -> <out>/<pose>.png, transparent, cropped to the cat
The ground is told by its hue (red well under green and blue), so the white fur stays; loose marks drawn beside the cat are dropped,
because `build.py` draws its own, moving. Needs numpy, scipy, pillow."""
import os, sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd

HERE = os.path.dirname(os.path.abspath(__file__))
SHEETS = {
    1: ('hello', 'love', 'laugh', 'like'), 2: ('fire', 'clap', 'shock', 'cry'), 3: ('angry', 'win', 'kiss', 'dance'),
    4: ('gift', 'sleep', 'play', 'thanks'), 5: ('shy', 'think', 'cool', 'bored'), 6: ('please', 'morning', 'birthday', 'dunno'),
}
# Blue things that belong to the cat (tears), as boxes of the sheet: x0, y0, x1, y1.
KEEP = {2: [(840, 860, 900, 945), (1035, 855, 1090, 940)]}

def cut(sheet):
    c = np.asarray(Image.open(f'{HERE}/source/sheet-{sheet}.webp')).astype(float)
    r, low = c[..., 0], np.maximum(np.minimum(c[..., 1], c[..., 2]), 1)
    hue = (low - r) / low
    ground = np.median(hue[:12])
    a = 1 - np.clip((hue - .06) / (ground * .86 - .06), 0, 1)
    for x0, y0, x1, y1 in KEEP.get(sheet, []): a[y0:y1, x0:x1] = 1
    # small bluish glints inside the cat (eyes, headphones, glasses) are the cat
    lab, n = nd.label(a < .97)
    size = nd.sum(np.ones_like(a), lab, range(1, n + 1)); mean = nd.mean(a, lab, range(1, n + 1))
    for i in range(n):
        if size[i] < 5e4 and (mean[i] > .45 or size[i] < 60): a[lab == i + 1] = 1
    bg = np.array([np.median(c[:12, :, k]) for k in range(3)])
    w = a[..., None]
    fg = np.where(w > .02, np.clip((c - (1 - w) * bg) / np.maximum(w, .15), 0, 255), 0)
    # the rim: no light of the ground on it, and half a pixel in
    rim = nd.binary_dilation(a < .5, iterations=5); spill = np.clip(np.minimum(fg[..., 1], fg[..., 2]) - fg[..., 0], 0, None) * rim
    for x0, y0, x1, y1 in KEEP.get(sheet, []): spill[y0:y1, x0:x1] = 0
    fg[..., 1] -= spill; fg[..., 2] -= spill
    a = np.minimum(a, np.clip(nd.gaussian_filter(nd.grey_erosion(a, 3), .6) * 1.15, 0, 1))
    lab, n = nd.label(a > .25); size = nd.sum(np.ones_like(a), lab, range(1, n + 1))
    out = {}
    for i in np.argsort(-size)[:4]:
        m = nd.binary_dilation(lab == i + 1, iterations=3); ys, xs = np.where(m)
        k = (2 if ys.mean() > 627 else 0) + (1 if xs.mean() > 627 else 0)
        box = np.s_[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
        out[SHEETS[sheet][k]] = np.dstack([fg, np.where(m, a, 0) * 255])[box].round().astype('uint8')
    return out

if __name__ == '__main__':
    os.makedirs(sys.argv[1], exist_ok=True)
    for s in SHEETS:
        for name, px in cut(s).items(): Image.fromarray(px).save(f'{sys.argv[1]}/{name}.png'); print(name, px.shape)
