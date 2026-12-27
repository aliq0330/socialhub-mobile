"""The boutique: wedding clothes and evening wear made from garments the app already has. Only the colour picture is new (cloth, lace, trimmings); mesh and folds
stay those of the original (`dyeOf` in engine/clothes.ts), and so does its licence.
python3 tools/free-clothes/boutique.py [id ...]   writes assets/avatars/clothes/<id>_base.jpg (then: node tools/packs.mjs, node tools/avatars/pictures/make.mjs <id>)
These garments cost coins (table `wardrobe_prices`, docs/PLACES.md §7). Needs numpy and Pillow."""
import os
import sys

import numpy as np
from PIL import Image, ImageFilter

DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets', 'avatars', 'clothes')


def load(name):
    return np.asarray(Image.open(os.path.join(DIR, f'{name}_base.jpg')).convert('RGB')).astype(np.float32) / 255


def save(name, a):
    Image.fromarray((np.clip(a, 0, 1) * 255).round().astype(np.uint8)).save(os.path.join(DIR, f'{name}_base.jpg'), quality=88, subsampling=0)


def rgb(h):
    return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255


def hsv(a):
    mx, mn = a.max(-1), a.min(-1)
    d = mx - mn + 1e-6
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    h = np.where(mx == r, ((g - b) / d) % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
    return h, d / (mx + 1e-6), mx


def soft(m, r=0.8):
    return np.asarray(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))).astype(np.float32)[..., None] / 255


def dye(a, mask, colour, depth=1.0):
    """`mask` in another colour; its folds stay, `depth` says how much of them."""
    v = a.max(-1)
    mid = max(np.median(v[mask]), 0.02) if mask.any() else 1
    shade = np.clip(1 + (v / mid - 1) * depth, 0.35, 1.35)[..., None]
    m = soft(mask)
    return a * (1 - m) + rgb(colour) * shade * m


def lace(h, w, step=64, seed=3):
    """0..1: a lace of flowers and dots, repeating."""
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    out = np.zeros((h, w), np.float32)
    for ox, oy, big in ((0, 0, 1.0), (step / 2, step / 2, 0.62)):
        u, v = (x + ox) % step - step / 2, (y + oy) % step - step / 2
        r, t = np.hypot(u, v), np.arctan2(v, u)
        petal = step * 0.36 * big * (0.62 + 0.38 * np.abs(np.cos(t * 2.5)))
        out = np.maximum(out, np.clip(1.6 - np.abs(r - petal) / 1.5, 0, 1))
        out = np.maximum(out, np.clip(1.6 - np.abs(r - petal * 0.52) / 1.2, 0, 0.8))
        out = np.maximum(out, np.clip(2.6 - r / 1.4, 0, 1))
    net = np.maximum(np.clip(1 - np.abs(((x + y) % 11) - 5.5) / 0.8, 0, 1), np.clip(1 - np.abs(((x - y) % 11) - 5.5) / 0.8, 0, 1)) * 0.28
    return np.maximum(out, net)


def pearls(h, w, step=13):
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    r = np.hypot(x % step - step / 2, y % step - step / 2)
    return np.clip((step * 0.42 - r) / 1.4, 0, 1), np.clip(1 - np.hypot(x % step - step * 0.38, y % step - step * 0.36) / 3.2, 0, 1)


def over(a, k, colour, mask=None):
    k = k if mask is None else k * mask
    return a * (1 - k[..., None]) + rgb(colour) * k[..., None]


def princess(cloth, second, metal, glow, cape):
    """The princess dress: skirt and sleeves with lace, bodice of beads, a train with a pearl border."""
    a = load('female_top_princess')
    h, s, v = hsv(a)
    H, W = v.shape
    y, x = np.mgrid[0:H, 0:W]
    left = x < W // 2
    fabric = left & (h > 270) & (h < 345) & (s > 0.2)
    dark = fabric & (v < 0.46)
    bodice = left & (h > 30) & (h < 62) & (s < 0.85) & (s > 0.2) & (v > 0.2)
    ground = left & ~fabric & ~bodice
    train = ~left & (h > 280) & (h < 340)
    b = dye(a, ground, cloth, 0)
    b = dye(b, fabric, cloth, 0.5)
    b = dye(b, dark, second, 0.4)
    b = dye(b, bodice, metal, 0.9)
    pattern = lace(H, W)
    # lace at the hem and the cuffs, thinner towards the waist
    fade = np.clip((y / H - 0.42) / 0.5, 0.0, 1) * 0.9 + 0.16
    b = over(b, pattern * fade * 0.8, glow, (fabric & ~dark).astype(np.float32))
    b = dye(b, train, cape, 0.45)
    edge = ~left & ~train
    b = dye(b, edge, cape, 0)
    beads, light = pearls(H, W)
    b = over(b, beads * 0.9, second, edge.astype(np.float32))
    b = over(b, light, '#ffffff', edge.astype(np.float32))
    inner = ~left & train
    near = np.clip((y / H - 0.62) / 0.34, 0, 1)
    b = over(b, pattern * near * 0.7, glow, inner.astype(np.float32))
    return b


def queen(cloth, panel, ground, metal, cape):
    """The queen's dress in satin: the wide panel, the gold hem band and a plain cape with small stars."""
    a = load('female_top_queen')
    h, s, v = hsv(a)
    H, W = v.shape
    y, x = np.mgrid[0:H, 0:W]
    left = (x < W // 2) & (y > 60)
    band = (y <= 60) & (x < W // 2)
    red = left & ((h < 15) | (h > 345)) & (s > 0.5) & (v > 0.3)
    white = left & (s < 0.25) & (v > 0.6)
    rest = left & ~red & ~white
    b = dye(a, rest, ground, 0)
    b = dye(b, red, cloth, 0.6)
    b = dye(b, white, panel, 0.4)
    b = dye(b, band & (v < 0.35), ground, 0)
    b = dye(b, band & (v >= 0.35), metal, 0.9)
    right = x >= W // 2
    gold = right & (h > 25) & (h < 55) & (s > 0.35) & (v > 0.45)
    wine = right & ~gold & (s > 0.4)
    fur = right & ~gold & ~wine
    b = dye(b, wine, cape, 0.5)
    b = dye(b, gold, metal, 0.8)
    b = dye(b, fur & (v < 0.5), panel, 0)
    b = dye(b, fur & (v >= 0.5), panel, 0.6)
    pattern = lace(H, W, 72)
    b = over(b, pattern * 0.35, '#ffffff', white.astype(np.float32))
    return b


def goddess(cloth, metal):
    a = load('female_top_goddess')
    h, s, v = hsv(a)
    H, W = v.shape
    y, x = np.mgrid[0:H, 0:W]
    band = (y < 82) & (x > W * 0.13)
    b = dye(a, ~band, cloth, 1.4)
    b = dye(b, band & (v < 0.3), cloth, 0)
    b = dye(b, band & (v >= 0.3), metal, 0.8)
    return b


def tuxedo(jacket, satin):
    """The dinner jacket: brocade in another colour; shirt, cuffs and bow stay."""
    a = load('male_top_dinner_jacket')
    h, s, v = hsv(a)
    H, W = v.shape
    y, x = np.mgrid[0:H, 0:W]
    shirt = (x > 0.45 * W) & (x < 0.6 * W) & (y > 0.42 * H) & (y < 0.6 * H) | (y > 0.61 * H) & (y < 0.68 * H) & (x > 0.45 * W) & (x < 0.62 * W)
    shirt |= (y > 0.385 * H) & (y < 0.45 * H) & (x > 0.38 * W) & (x < 0.68 * W)  # its collar
    white = (s < 0.12) & (v > 0.78) & ~shirt
    dark = (v < 0.25) & (s < 0.4)
    b = dye(a, white, jacket, 2.6)
    return dye(b, dark & (x < W * 0.35) & (y < H * 0.4), satin, 0.7)


def blazer(src, cloth, tie, pattern=None):
    a = load(src)
    h, s, v = hsv(a)
    H, W = v.shape
    y, x = np.mgrid[0:H, 0:W]
    neck = (x > 0.8 * W) & (y < 0.28 * H)
    shirt = (s < 0.12) & (v > 0.7) & ~neck
    button = (s < 0.35) & (v < 0.5) & (y < 0.14 * H) & (x > 0.55 * W) & (x < 0.8 * W)
    b = dye(a, ~shirt & ~neck & ~button, cloth, 1.2)
    b = dye(b, neck & ~((h > 200) & (h < 250) & (v < 0.5)), tie, 0.5)
    return b


def plain(src, colour, depth=1.0):
    a = load(src)
    return dye(a, np.ones(a.shape[:2], bool), colour, depth)


MAKE = {
    'female_top_bridal_gown': lambda: princess('#ebe3d6', '#d8c9ae', '#f1e6cf', '#ffffff', '#efe9de'),
    'female_top_pearl_gown': lambda: queen('#f3ece0', '#fdfbf6', '#ece2d0', '#d9b45c', '#f7f1e6'),
    'female_top_champagne_gown': lambda: goddess('#ecd6b8', '#c99a45'),
    'male_top_black_tuxedo': lambda: tuxedo('#1d1e24', '#0c0c10'),
    'male_top_wine_tuxedo': lambda: tuxedo('#5c1526', '#15100f'),
    'male_top_groom_suit': lambda: blazer('male_top_navy_blazer', '#24262d', '#d6d8de'),
    'male_bottom_black_dress_trousers': lambda: plain('male_bottom_navy_trousers', '#1b1c21', 1.0),
    'female_shoes_bridal_flats': lambda: plain('female_shoes_black_ballet_flats', '#f3ece0', 0.35),
    'female_top_emerald_gown': lambda: goddess('#0f6b4f', '#e2bd5e'),
    'female_top_midnight_gown': lambda: queen('#1a1d3f', '#2b2f63', '#12142b', '#e2bd5e', '#1f2350'),
    'female_top_rose_gown': lambda: princess('#e8a0b4', '#c9738d', '#f6dfb0', '#ffe9ef', '#e793ab'),
    'female_top_black_blazer': lambda: blazer('female_top_camel_blazer', '#1f2026', '#c9a45a'),
    'male_top_emerald_tuxedo': lambda: tuxedo('#0f4a3a', '#0c0c10'),
    'male_shoes_white_oxfords': lambda: plain('male_shoes_black_oxfords', '#efeae2', 0.0),
}

if __name__ == '__main__':
    for name in sys.argv[1:] or MAKE:
        save(name, MAKE[name]())
        print(name)
