"""The canal in front of the café at sunset and at night, made from its own daylight picture (assets/venues/skies/canal.jpg), so that the same houses stand
there at every hour: another sky, light on the walls from the setting sun, or lamps and lit windows in the dark.
    python hours.py <assets/venues/skies>          (numpy, scipy, Pillow)"""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage as N

dir_ = sys.argv[1]
im = np.asarray(Image.open(f'{dir_}/canal.jpg').convert('RGB'), float) / 255
H, W = im.shape[:2]
lin = im ** 2.2
lum = lin @ np.array([.2126, .7152, .0722])
yy, xx = np.mgrid[0:H, 0:W].astype(float)
wrap = lambda f, *a, **k: f(np.concatenate([a[0]] * 3, 1), *a[1:], **k)[:, W:2 * W]
rnd = np.random.default_rng(3)

# ---- the sky: smooth, joined to the upper edge, bluish or very bright
soft = N.gaussian_filter(lum ** .45, 1.2, mode=('nearest', 'wrap'))
edge = N.gaussian_gradient_magnitude(lum ** .45, 1.0, mode=('nearest', 'wrap'))
cool = im[..., 2] >= im[..., 0] - .015
can = (edge < .022) & (cool | (soft > .86)) & (yy < H * .80) & (soft > .34)
lab, _ = N.label(can)
sky = lab == np.bincount(lab[0]).argmax() if lab[0].any() else can
sky = np.isin(lab, np.unique(lab[0][lab[0] > 0]))
sky = N.binary_closing(np.pad(sky, 12, mode='edge'), iterations=7)[12:-12, 12:-12]
sky = N.binary_dilation(sky, iterations=2)
mask = np.clip(N.gaussian_filter(sky.astype(float), 1.0), 0, 1)[..., None]
# leaves and wires against the bright sky keep a pale rim: it goes dark with the rest
rim = N.binary_dilation(sky, iterations=16) & ~sky & cool & (lum > .12)
lin = lin * (1 - .8 * np.clip(N.gaussian_filter(rim.astype(float), 1.5), 0, 1))[..., None]
low = np.clip(yy / (H * .72), 0, 1)[..., None]

# places on the picture, measured on its two halves at 1800 points width
K = 2048 / 1800
A = lambda *q: [(x0 * K, y0 * K, x1 * K, y1 * K) for x0, y0, x1, y1 in q]
B_ = lambda *q: [(x0 * K + 2048, y0 * K, x1 * K + 2048, y1 * K) for x0, y0, x1, y1 in q]
LIT = [*A((392, 450, 436, 606), (468, 456, 514, 606), (656, 492, 684, 566), (416, 682, 520, 772), (472, 296, 512, 340), (902, 542, 926, 588), (906, 448, 922, 486), (760, 505, 780, 575), (1002, 508, 1012, 530), (1048, 560, 1062, 580), (4, 376, 24, 436), (4, 544, 22, 614)),
       *B_((718, 342, 734, 374), (908, 276, 940, 314), (916, 404, 938, 436), (786, 516, 806, 576), (620, 542, 634, 586), (912, 636, 942, 690), (788, 634, 806, 700), (176, 598, 196, 632), (102, 598, 118, 630), (260, 508, 278, 534), (134, 616, 160, 674),
           (1604, 420, 1626, 480), (1654, 552, 1680, 616), (1776, 376, 1800, 440), (1780, 544, 1800, 616), (1668, 716, 1760, 796), (1336, 646, 1352, 690), (1376, 588, 1384, 612), (1232, 594, 1240, 616), (1454, 668, 1476, 730))]
LAMPS = [(104 * K, 548 * K, 1.0), (1412 * K, 556 * K, 1.0), (812 * K + 2048, 574 * K, 1.0), (1000 * K, 622 * K, .6), (1070 * K, 600 * K, .4), (1312 * K + 2048, 606 * K, .6), (1232 * K + 2048, 598 * K, .35), (146 * K + 2048, 600 * K, .5), (1510 * K + 2048, 640 * K, .7)]
WATER = [(1050 * K, 1240 * K, 632 * K), (1050 * K + 2048, 1260 * K + 2048, 660 * K)]


def write(name, a, q=80):
    a = np.clip(a, 0, 1) ** (1 / 2.2)
    a += (rnd.random((H, W, 1)) - .5) / 255
    Image.fromarray((np.clip(a, 0, 1) * 255).round().astype(np.uint8)).save(f'{dir_}/{name}.jpg', quality=q, optimize=True)


def ramp(t, *stops):
    out = np.zeros((*t.shape[:2], 3))
    for i in range(3):
        out[..., i] = np.interp(t[..., 0], [s[0] for s in stops], [s[1][i] for s in stops])
    return out ** 2.2


def glow(x, y, r, flat=1.0):
    dx = np.abs(xx - x)
    dx = np.minimum(dx, W - dx)
    return np.exp(-(dx ** 2 + ((yy - y) * flat) ** 2) / (2 * r * r))[..., None]


def windows(a, share, power, color):
    """Light behind the glass: curtains bright, bars and frames stay dark; a little of it falls on the wall around."""
    for i, (x0, y0, x1, y1) in enumerate(LIT):
        if (i * 7919 % 100) / 100 >= share:
            continue
        x0, y0, x1, y1 = (int(round(v)) for v in (x0, y0, x1, y1))
        part = lum[y0:y1, x0:x1]
        if part.size == 0:
            continue
        v = np.clip((part - np.percentile(part, 8)) / (np.percentile(part, 92) - np.percentile(part, 8) + 1e-6), 0, 1)
        h, w = part.shape
        fall = (.55 + .45 * np.sin(np.linspace(.2, np.pi - .5, h)))[:, None] * (.8 + .2 * np.sin(np.linspace(0, np.pi, w)))[None]
        side = lambda m: np.minimum(np.arange(m) + 1, m - np.arange(m))
        edge_ = np.minimum(side(w)[None], side(h)[:, None]) / 4
        k = np.clip(edge_, 0, 1) * (.3 + .7 * v) * fall * (.7 + .6 * ((i * 37 % 11) / 11))
        tone = np.array(color) * np.array([1, 1 - .12 * (i % 3), 1 - .2 * (i % 3)])
        a[y0:y1, x0:x1] += (k * power)[..., None] * tone
        a += (1 - mask) * glow((x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) * 1.3) * np.array(color) * power * .035 * (.3 + lin / (lin.max() + 1e-6))


def lamps(a, power, color):
    c = np.array(color)
    for x, y, k in LAMPS:
        a += (1 - mask) * lin * (glow(x, y + 60, 190 * k + 40) * 2.2 + glow(x, y + 20, 70 * k + 14) * 5) * c * power * k
        a += glow(x, y, 26 * k + 5) * c * .16 * power + glow(x, y, 7 * k + 2) * np.array([1, .9, .7]) * 1.2
    # lamps and windows draw long lines on the water
    for x0, x1, y0 in WATER:
        box = (xx > x0) & (xx < x1) & (yy > y0)
        blue = np.clip((lin[..., 2] - lin[..., 0] * .9) * 14 + .4, 0, 1) * box
        wave = .5 + .5 * np.sin(yy * .55 + np.sin(xx * .05) * 3 + rnd.random((H, 1)) * 2)
        for x, k in ((x0 + .30 * (x1 - x0), 1), (x0 + .46 * (x1 - x0), .8), (x0 + .64 * (x1 - x0), .6)):
            a += (blue * wave * np.exp(-((xx - x) / (8 + (yy - y0) * .09)) ** 2) * np.exp(-(yy - y0) / 230))[..., None] * c * .30 * k * power


# ---- sunset: the sun is low behind the brick house, the sky burns above the roofs
warm = np.exp(-((np.minimum(np.abs(xx - 2700), W - np.abs(xx - 2700))) / 900) ** 2)[..., None]
s = ramp(low, (0, (.30, .36, .58)), (.45, (.62, .50, .62)), (.72, (.93, .60, .48)), (.92, (1.0, .74, .46)), (1, (1.0, .80, .52)))
s = s * (.80 + .35 * warm) + warm * low ** 2 * np.array([.55, .26, .06])
clouds = N.gaussian_filter(rnd.random((H // 6, W // 6)), (2.2, 16), mode=('nearest', 'wrap')) + .6 * N.gaussian_filter(rnd.random((H // 6, W // 6)), (1, 6), mode=('nearest', 'wrap'))
clouds = np.kron(clouds, np.ones((6, 6)))
clouds = np.pad(clouds, ((0, H - clouds.shape[0]), (0, W - clouds.shape[1])), mode='edge')
clouds = N.gaussian_filter(clouds, 5, mode=('nearest', 'wrap'))
clouds = np.clip((clouds - clouds.mean()) / clouds.std() * .5, 0, 1)[..., None] * np.clip(1.25 - low, 0, 1) * np.clip(low * 2.2, 0, 1)
s = s * (1 - clouds * .5) + clouds * .5 * (np.array([1.0, .52, .38]) * (.5 + .5 * warm))
sunlit = np.clip((lum - .28) / .35, 0, 1)[..., None]
b = lin * (np.array([.42, .36, .44]) * (1 - sunlit) + np.array([.92, .55, .30]) * sunlit) * .95
a = b * (1 - mask) + s * mask
windows(a, .4, .55, (1.0, .62, .24))
write('canal-sunset', a)

# ---- night
n = ramp(low, (0, (.035, .05, .13)), (.6, (.07, .09, .21)), (1, (.17, .16, .28)))
stars = (rnd.random((H, W)) > .99975) * rnd.random((H, W))
stars = N.gaussian_filter(stars, .7)[..., None] * 2.4 * np.clip(1 - low * 1.1, 0, 1)
b = lin * np.array([.045, .060, .115])
a = b * (1 - mask) + (n + stars * np.array([.9, .95, 1])) * mask
lamps(a, .55, (1.0, .55, .20))
windows(a, 1, 1.0, (1.0, .56, .20))
write('canal-night', a)
print('sky share', round(float(sky.mean()), 3))
