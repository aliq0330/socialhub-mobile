"""
Körebe, step 2: one picture (2048 x 2048) with every piece of the owner's palace set, straightened, with its fine relief painted in as light and gloss.
  python tools/games/korebe/atlas.py <work folder>        after `pieces.py`; writes atlas.png, atlas.json (where each piece is), <docs/KOREBE.md>
"""
import json, sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd
W = sys.argv[1]
base = np.asarray(Image.open(f'{W}/front_base.png').convert('RGBA')).astype(np.float32) / 255
nor = np.asarray(Image.open(f'{W}/front_normal.png').convert('RGBA')).astype(np.float32) / 255
mr = np.asarray(Image.open(f'{W}/front_mr.png').convert('RGBA')).astype(np.float32) / 255
S = 2944 / 1.96; X0 = -.98; Z1 = -.5113 + 1.96 * 1536 / 2944
px = lambda b: (int(round((b[0] - X0) * S)), int(round((Z1 - b[3]) * S)), int(round((b[2] - X0) * S)), int(round((Z1 - b[1]) * S)))
# ---- relief as light: the lamp stands up and to the left; metal gets a gloss
n = nor[..., :3] * 2 - 1; n /= np.linalg.norm(n, axis=2, keepdims=True) + 1e-6
L = np.array([-.42, .62, .66]); L /= np.linalg.norm(L); H = L + np.array([0, 0, 1]); H /= np.linalg.norm(H)
lam = np.clip(n @ L, 0, 1); spec = np.clip(n @ H, 0, 1)
rough, metal = mr[..., 1], mr[..., 2]
lin = np.where(base[..., :3] <= .04045, base[..., :3] / 12.92, ((base[..., :3] + .055) / 1.055) ** 2.4)
shade = .5 + .76 * lam
gloss = metal * (.18 * spec ** 4 + .85 * spec ** 24) + (1 - rough) * .05 * spec ** 20
lit = lin * shade[..., None] * (1 + .12 * metal[..., None]) + gloss[..., None] * (lin * .8 + .2 * metal[..., None])
img = np.clip(np.where(lit <= .0031308, lit * 12.92, 1.055 * np.clip(lit, 0, 9) ** (1 / 2.4) - .055), 0, 1)
a = base[..., 3] > .5

P = dict(curtain=(.357, .029, .639, .477), lattice=(-.173, .059, .098, .477), arch=(.102, .057, .372, .47), star=(.629, .114, .941, .449), column=(-.307, .032, -.181, .484), frieze=(-.056, -.143, .311, .003),
         wainscot=(-.609, .056, -.318, .245), moulding=(-.054, -.242, .402, -.181), lantern=(-.244, -.305, -.081, .041), rosette=(.71, -.276, .889, -.094), spandrel=(.346, -.291, .586, .003), bracket=(.594, -.245, .803, .017),
         capital=(.828, -.097, .939, .013), plaster=(-.93, .1, -.64, .40), wood=(-.935, -.467, -.632, -.321), cream=(-.597, -.467, -.427, -.317), teal=(-.4, -.467, -.239, -.317), gold=(-.207, -.467, -.055, -.317), red=(-.026, -.466, .133, -.317), kilim=(.168, -.467, .338, -.318), tile=(.79, -.467, .932, -.317), grid=(.378, -.472, .57, -.315))
cut = {}
for k, b in P.items():
    x0, y0, x1, y1 = px(b); cut[k] = (img[y0:y1, x0:x1].copy(), a[y0:y1, x0:x1].copy(), b)
# ---- the carpet lies in perspective in the set: straightened
q = np.array([[-.905, .008], [-.306, .008], [-.281, -.279], [-.93, -.279]]); src = np.array([[(x - X0) * S, (Z1 - z) * S] for x, z in q])
cw, ch = 1010, 452; dst = np.array([[0, 0], [cw, 0], [cw, ch], [0, ch]], float)
A = []; B = []
for (u, v), (x, y) in zip(dst, src): A += [[u, v, 1, 0, 0, 0, -u * x, -v * x], [0, 0, 0, u, v, 1, -u * y, -v * y]]; B += [x, y]
h = np.append(np.linalg.solve(np.array(A), np.array(B)), 1).reshape(3, 3)
yy, xx = np.mgrid[0:ch, 0:cw] + .5; d = h[2, 0] * xx + h[2, 1] * yy + 1; sx = (h[0, 0] * xx + h[0, 1] * yy + h[0, 2]) / d; sy = (h[1, 0] * xx + h[1, 1] * yy + h[1, 2]) / d
cut['carpet'] = (np.stack([nd.map_coordinates(img[..., i], [sy, sx], order=1, mode='nearest') for i in range(3)], 2), np.ones((ch, cw), bool), None)
# ---- windows: what shines through the holes is painted behind them (it is lit by itself in the game); the outline of the opening goes to the scene
from scipy.spatial import ConvexHull
hull = {}
for k in ('lattice', 'arch'):
    im, al, b = cut[k]; lab, m = nd.label(~al); edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]])))
    hole = np.isin(lab, [i for i in range(1, m + 1) if i not in edge])
    ys, xs = np.nonzero(hole); pts = np.stack([xs, ys], 1).astype(float); hu = pts[ConvexHull(pts).vertices]; c = hu.mean(0); hu = c + (hu - c) * 1.03
    hull[k] = [[float(b[0] + x / S), float(b[3] - y / S)] for x, y in hu]
    H_, W_ = al.shape; y, x = np.mgrid[0:H_, 0:W_]; t = y / H_
    sky = np.stack([1.0 - .10 * t, .93 - .2 * t, .74 - .34 * t], 2) + (.1 * np.exp(-(((x / W_ - .35) / .3) ** 2 + ((t - .35) / .25) ** 2)))[..., None]
    soft = nd.gaussian_filter(hole.astype(np.float32), .8)[..., None]; near = nd.gaussian_filter(hole.astype(np.float32), 5)[..., None]
    im = im * (1 - .25 * near) + np.array([1, .78, .42]) * near * .22
    cut[k] = (np.clip(im * (1 - soft) + sky * soft, 0, 1), al | hole, b)
SIZE, PAD = 2048, 6
order = sorted(cut, key=lambda k: -cut[k][1].shape[0]); out = np.zeros((SIZE, SIZE, 3), np.float32); mask = np.zeros((SIZE, SIZE), bool); rect = {}
def place(scale):
    x = y = row = 0; r = {}
    left = list(order)
    while left:
        row = 0; x = 0
        for k in list(left):
            h_, w_ = [int(np.ceil(v * scale)) for v in cut[k][1].shape]
            if x + w_ + 2 * PAD <= SIZE and (row == 0 or h_ + 2 * PAD <= row):
                r[k] = (x + PAD, y + PAD, w_, h_); x += w_ + 2 * PAD; row = max(row, h_ + 2 * PAD); left.remove(k)
        y += row
        if y > SIZE: return None
    return r
s = 1.0
while (r := place(s)) is None: s -= .02
print('scale', round(s, 2))
for k, (x, y, w, h_) in r.items():
    im, al, b = cut[k]
    idx = nd.distance_transform_edt(~al, return_distances=False, return_indices=True); im = im[idx[0], idx[1]]
    pic = np.asarray(Image.fromarray((im * 255).astype(np.uint8)).resize((w, h_), Image.LANCZOS)).astype(np.float32) / 255
    out[y:y + h_, x:x + w] = pic; mask[y:y + h_, x:x + w] = True
    rect[k] = dict(box=b, at=[x / SIZE, 1 - (y + h_) / SIZE, (x + w) / SIZE, 1 - y / SIZE])
idx = nd.distance_transform_edt(~mask, return_distances=False, return_indices=True); out = out[idx[0], idx[1]]
Image.fromarray((out * 255).astype(np.uint8)).save(f'{W}/atlas.png')
json.dump(dict(rect=rect, hull=hull), open(f'{W}/atlas.json', 'w'))
