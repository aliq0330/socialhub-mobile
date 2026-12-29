"""What is made from which source. Lengths in metres."""
from pathlib import Path

import cv2
import numpy as np

R = lambda *a: [i for x in a for i in (range(x[0], x[1] + 1) if isinstance(x, tuple) else [x])]


def g(sex, slot, id, src, kind, pieces, **o):
    return dict(sex=sex, slot=slot, id=id, src=src, kind=kind, pieces=pieces, **o)


def full(g, colour):
    """The id of a garment in one of its colours."""
    return colour if colour.startswith(g['sex']) else f"{g['sex']}_{g['slot']}_{colour}"


MM, CM = .001, .01
M_LONG = dict(wide=1.18, long=1.12, deep=1.14, cuff=1.0)
F_LONG = dict(wide=.98, long=1.12, deep=1.04, cuff=1.02)
F_WAIST, M_WAIST = 1.275, 1.20


def chest(up, wide=.20, x=0., file='catpa.webp'):
    """Our own print: Catpa's head, `up` metres above the lowest point of the garment, as wide as `wide`."""
    def on(col, maps):
        im = cv2.cvtColor(cv2.imread(str(Path(__file__).parent / 'prints' / file), cv2.IMREAD_UNCHANGED), cv2.COLOR_BGRA2RGBA).astype(np.float32) / 255
        h, w = im.shape[:2]
        im[..., :3] *= im[..., 3:]
        im = cv2.GaussianBlur(im, (0, 0), .8)
        p, n = maps['place'], maps['look']
        y0 = np.nanmin(p[..., 1])
        u = ((p[..., 0] - x) / wide + .5) * w
        v = (h / w / 2 - (p[..., 1] - y0 - up) / wide) * w
        front = np.nan_to_num(n[..., 2], nan=-1) > .15
        a = cv2.remap(im, np.where(front, u, -9).astype(np.float32), np.where(front, v, -9).astype(np.float32), cv2.INTER_AREA if False else cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=(0, 0, 0, 0))
        return col * (1 - a[..., 3:]) + a[..., :3] * .96
    return on


def jersey(then=None):
    """A t-shirt of our own pattern: the ribs of the collar band, its seam, and the double stitching of cuffs and hem. `then`: a print on top."""
    def on(col, maps):
        d, s = np.moveaxis(np.nan_to_num(maps['thread'], nan=1.), -1, 0)
        p = np.nan_to_num(maps['place'])
        neck = (np.abs(p[..., 0]) < .15) & (p[..., 1] > 1.40)
        band = neck * np.clip((.0165 - d) / .001 + .5, 0, 1)
        k = 1 - .12 * band * (.5 + .5 * np.sin(2 * np.pi * s / .0042)) - .30 * neck * np.exp(-((d - .0170) / .0009) ** 2)
        thread = .5 + .5 * np.clip(np.sin(2 * np.pi * s / .0055) * 3, -1, 1)
        for at in (.0172, .0205):
            k -= .13 * ~neck * thread * np.exp(-((d - at) / .0007) ** 2)
        col = col * k[..., None]
        return then(col, maps) if then else col
    return on


def knit(col, maps):
    """Wool: fine ribs along the body and the sleeves, two threads twisted together."""
    p = np.nan_to_num(maps['place'])
    round_ = np.arctan2(p[..., 0], p[..., 2]) * .17
    rib = np.sin(2 * np.pi * round_ / .0085)
    row = np.sin(2 * np.pi * (p[..., 1] / .006 + .25 * np.abs(rib)))
    n = cv2.GaussianBlur(np.random.default_rng(5).normal(size=col.shape[:2]).astype(np.float32), (0, 0), .8)
    return col * (1 + .085 * rib + .035 * row + .05 * n / n.std())[..., None]


def piping(colour, at=0., wide=.007, gap=.022, n=2):
    """Stripes down the outer side of the legs."""
    c = np.array([int(colour[i:i + 2], 16) for i in (1, 3, 5)]) / 255

    def on(col, maps):
        p, l = maps['place'], maps['look']
        side = np.nan_to_num(l[..., 0] * np.sign(p[..., 0]), nan=-1) > .35
        m = np.zeros(col.shape[:2], np.float32)
        for k in range(n):
            z = np.abs(np.nan_to_num(p[..., 2], nan=9) - at - (k - (n - 1) / 2) * gap)
            m = np.maximum(m, np.clip((wide - z) / .0015 + .5, 0, 1))
        m = (m * side)[..., None]
        return col * (1 - m) + c * m
    return on


def check(dark, light, wide=.062, metre=.645):
    """A woven check: broad dark bands both ways, a thin light thread between them. It runs along the threads of the cut pieces (the tailor's flat pattern, `metre` of it a metre)."""
    c = [np.array([int(x[i:i + 2], 16) for i in (1, 3, 5)]) / 255 for x in (dark, light)]

    def on(col, maps):
        q = np.nan_to_num(maps['thread']) / metre
        for k in (0, 1):
            u = (q[..., k] / wide) % 1
            band = (np.clip((.25 - np.abs(u - .5)) * wide / .0015 + .5, 0, 1) * .55)[..., None]
            line = (np.clip((.0011 - np.abs(((u + .5) % 1) - .5) * wide) / .0008 + .5, 0, 1) * .5)[..., None]
            col = col * (1 - band) + c[0] * band
            col = col * (1 - line) + c[1] * line
        return col
    return on


# the tailor's tie hangs open, a hand below the collar: its knot, drawn on the shirt up to where the collar closes (half its width, from, to)
KNOT = [(.013, 1.46, 1.505), (.017, 1.495, 1.525), (.021, 1.515, 1.562)]


def suit(cloth, lapel, tie, vest, shirt='#f1eee7'):
    """Jacket, lapels, tie, waistcoat and shirt of the tailor's suit."""
    return dict(all=cloth, parts=[([2, 4, 5, 6, 14], vest, .16, .80), ([7, 15, 16, 40, 41], shirt, .072, 1.05), ([39, 51], lapel), ([39, 51], shirt, .062), ([39, 51], shirt, .09, 1.575), ([33], shirt, .06, 1.05), ([52], tie, .07, 1.0), ([17, 18], lapel, .17, 1.14), ([36, 53], lapel)], over=[([7, 15, 16, 33, 39, 40, 41, 51], tie, *k) for k in KNOT])


GARMENTS = [
    # ---- him
    g('male', 'top', 'white_tee', None, 'top', [0], sewn=dict(arms=(.80, -.60, 0), hem=.97, cuff=.40, ease=.014, loose=.022, slope=.05, low=(.02, .10), neck=(.088, .095, .075), folds=.14), ease=.007, depth=.4, low=.965, uneven=.0015, hide=.03, reach=.012, tris=8000, dyes={'white_tee': dict(all='#ecebe7', print=jersey()), 'green_tee': dict(all='#5f7a5c', print=jersey()), 'yellow_tee': dict(all='#dfb552', print=jersey()), 'grey_tee': dict(all='#8d9096', print=jersey()), 'burgundy_tee': dict(all='#6d2a35', print=jersey()), 'black_tee': dict(all='#26262a', print=jersey()), 'catpa_tee': dict(all='#efece4', print=jersey(chest(.40)))}),
    g('male', 'top', 'varsity_jacket', 'varsity', 'top', dict(lo=.86, over=.93), pit=1.23, sleeves=[17, 18, 19, 20, 21, 23, 39, 40], unit=MM, tris=10000, dyes={'varsity_jacket': dict(), 'burgundy_varsity_jacket': dict(ramp=('#6a2230', '#ece4d6'))}, **M_LONG),
    g('male', 'top', 'grey_hoodie', 'hoodie', 'top', R((0, 14)), plain=True, unit=1, tris=9000, dyes={'grey_hoodie': '#9a9ea6', 'black_hoodie': '#26262a', 'cream_hoodie': '#ddd3c0'}, **M_LONG),
    g('male', 'top', 'sage_sweatshirt', 'sweat', 'top', dict(), unit=MM, tris=8000, dyes={'sage_sweatshirt': '#8d9a80', 'navy_sweatshirt': '#2c3650', 'charcoal_sweater': dict(all='#55565e', print=knit), 'green_cable_knit': dict(all='#4c6b4d', print=knit), 'male_sweater_taupe_knit': dict(all='#9c8b76', print=knit)}, **M_LONG),
    g('male', 'top', 'blue_shirt', 'cowboy', 'top', R((0, 6), (7, 29)), unit=MM, up=-.055, pit=1.25, away=.34, fat=1.2, depth=.45, tris=10000, dyes={'blue_shirt': '#8fa9c8', 'white_shirt': '#eeece6', 'check_shirt': dict(all='#93333a', print=check('#1d2029', '#e6d9c8')), 'black_shirt': '#2a2a2f'}, **{**M_LONG, 'cuff': .97}),
    g('male', 'top', 'groom_suit', 'suitm', 'top', dict(lo=.8, over=1.2), skip=[8, 9, 10, 11, 12, 13, 19], unit=MM, tris=11000, least=400, dyes={
        'groom_suit': suit('#1e1f24', '#1e1f24', '#a9adb8', '#25262c'), 'black_tuxedo': suit('#151518', '#09090b', '#0d0d10', '#151518'), 'wine_tuxedo': suit('#5b1c2b', '#121215', '#121215', '#1b1b1f'),
        'emerald_tuxedo': suit('#16473a', '#101214', '#101214', '#1a1c1e'), 'dinner_jacket': suit('#e7e2d6', '#dcd6c8', '#131316', '#1c1c20'), 'navy_blazer': suit('#27324d', '#27324d', '#7c2b38', '#2e3a58')}, flow=.006, fat=.80, taper=.86,  **{**M_LONG, 'cuff': 1.035}, cuffs=True, dots=1.53, closed=(.082, .66)),
    g('male', 'bottom', 'baggy_jeans', 'varsity', 'legs', R(0, 1, 3, 4, 7, 11, (24, 27), 30, 31, (33, 36), 42, 43), unit=MM, **{'from': (1.118, .78, 0)}, to=(M_WAIST, .98, .045), mid=[0, -.02], wide=1.12, tris=8000, dyes={'baggy_jeans': dict(all='#5d7ba3', cloth=.6), 'black_baggy_jeans': dict(all='#34353a', cloth=.5)}),
    g('male', 'bottom', 'khaki_cargo', 'cargo', 'legs', R((0, 14), 27), unit=1, **{'from': (.987, .74, .064)}, to=(M_WAIST, .98, .05), mid=[0, -.07], wide=1.14, tris=8500, dyes={'khaki_cargo': dict(all='#8b8463', cloth=.6), 'black_cargo': dict(all='#303136', cloth=.5)}),
    g('male', 'bottom', 'khaki_shorts', 'teeshort', 'legs', dict(hi=1.11), unit=MM, **{'from': (1.105, .78, .505)}, to=(M_WAIST, .98, .66), mid=[0, 0], wide=1.12, tris=6000, dyes={'khaki_shorts': '#a3946f', 'navy_shorts': '#2c3650'}),
    g('male', 'bottom', 'grey_joggers', 'denim', 'legs', [1, 2, 3], unit=10, trim=1.045, plain=True, **{'from': (1.045, .78, 0)}, to=(M_WAIST, .98, .05), mid=[0, 0], wide=1.14, tris=8000, dyes={'grey_joggers': '#8e9197', 'black_track_pants': dict(all='#232327', print=piping('#e8e6e1'))}),
    # ---- her
    g('female', 'top', 'pink_tee', None, 'top', [0], sewn=dict(arms=(.80, -.60, 0), hem=1.05, cuff=.34, ease=.009, loose=.020, slope=.10, low=(.02, .10), neck=(.080, .092, .07), folds=.10), ease=.007, depth=.4, low=.965, uneven=.0015, hide=.03, reach=.012, tris=8000, dyes={'pink_tee': dict(all='#e8b9bd', print=jersey()), 'green_tee': dict(all='#8fa98a', print=jersey()), 'yellow_tee': dict(all='#ecca78', print=jersey()), 'grey_tee': dict(all='#a3a5ab', print=jersey()), 'burgundy_tee': dict(all='#7a2f3c', print=jersey()), 'white_tee': dict(all='#f0eee9', print=jersey()), 'catpa_tee': dict(all='#d9cdf0', print=jersey(chest(.30, .19)))}),
    g('female', 'top', 'camel_blazer', 'suitw2', 'top', dict(lo=.77, over=1.2), skip=[], unit=MM, tris=9500, reach=.012, dyes={'camel_blazer': dict(all='#b98a5a', cloth=.5), 'black_blazer': dict(all='#2a2a2f', cloth=.4), 'white_blazer': dict(all='#ebe7df', cloth=.4)}, **F_LONG),
    g('female', 'top', 'leather_jacket', 'leather', 'top', dict(), unit=1, tris=9500, rough=.55, dyes={'leather_jacket': '#2a282b', 'red_leather_jacket': '#7d2430'}, **dict(F_LONG, wide=.96)),
    g('female', 'top', 'lilac_hoodie', 'hoodie', 'top', R((0, 14)), unit=1, plain=True, tris=9000, dyes={'lilac_hoodie': '#b7a4d6', 'cream_hoodie': '#e6dccb', 'black_hoodie': '#26262a'}, **F_LONG),
    g('female', 'top', 'cream_sweater', 'sweat', 'top', dict(), unit=MM, tris=8000, dyes={'cream_sweater': dict(all='#e9e0d0', print=knit), 'beige_knit': dict(all='#cdb393', print=knit), 'burgundy_cable_knit': dict(all='#74293a', print=knit), 'pink_sweater': dict(all='#dfa9b4', print=knit)}, **F_LONG),
    g('female', 'top', 'fitted_crop', 'croptop', 'top', dict(), unit=MM, tris=7500, dyes={'fitted_crop': '#2a2a2e', 'white_fitted_crop': '#efece6'}, **dict(F_LONG, wide=.94)),
    g('female', 'bottom', 'cream_trousers', 'wideleg', 'legs', dict(), unit=MM, **{'from': (1.15, .86, 0)}, to=(F_WAIST, 1.03, .035), mid=[0, .02], wide=1.02, tris=8000, dyes={'cream_trousers': dict(all='#ddd0b8'), 'black_wide_trousers': dict(all='#2a2a2f')}),
    g('female', 'bottom', 'khaki_cargo', 'cargo', 'legs', R((0, 14), 27), unit=1, **{'from': (.987, .74, .064)}, to=(F_WAIST - .03, 1.03, .05), mid=[0, -.07], wide=1.02, tris=8500, dyes={'khaki_cargo': dict(all='#968c6c', cloth=.6), 'black_cargo': dict(all='#303136', cloth=.5)}),
    g('female', 'bottom', 'sky_plaid_skirt', 'jk', 'legs', [0, 1, 17, 18], unit=MM, skirt=True, **{'from': (1.13, .90, .68)}, to=(F_WAIST, 1.08, .86), mid=[0, .02], wide=1.0, tris=6500, dyes={'sky_plaid_skirt': dict()}),
    g('female', 'top', 'varsity_jacket', 'varsity', 'top', dict(lo=.86, over=.93), pit=1.23, sleeves=[17, 18, 19, 20, 21, 23, 39, 40], unit=MM, tris=10000, dyes={'varsity_jacket': dict(ramp=('#2f5747', '#ece4d6')), 'pink_varsity_jacket': dict(ramp=('#d98fa6', '#f7f0ea'))}, **F_LONG),
    g('female', 'top', 'floral_dress', 'sundress', 'legs', dict(), unit=.25, turn=-90, skirt=True, covers=True, **{'from': (1.226, .99, .75, .625, .22)}, to=(1.62, 1.44, 1.30, 1.08, .66), mid=[0, 0], wide=1.0, tris=8000, dyes={'floral_dress': dict()}),
    # dresses for a wedding or an evening: the heights of shoulder, bust, waist, hip, knee and hem of the tailor's figure and of ours
    g('female', 'top', 'bridal_gown', 'tiered', 'legs', [0, 2, 3, 4, 5, 11], unit=1, skirt=True, covers=True, swing=.92, long=.05, flow=.014, hug=1.38, sleeveless=True, calm=(1.18, .016), low=.97, uneven=0, grain=.004, relief=.08, **{'from': (1.445, 1.28, 1.12, .90, .50, .174)}, to=(1.585, 1.455, 1.305, 1.07, .60, .13), mid=[0, .02], wide=[1.0, 1.0, .93, 1.12, 1.10, 1.06], tris=11000, dyes={'bridal_gown': '#f2eee6', 'rose_gown': '#d693a2'}),
    g('female', 'top', 'champagne_gown', 'satin', 'legs', dict(), unit=MM, skirt=True, covers=True, swing=.92, long=.05, flow=.012, hug=1.51, low=.97, uneven=0, grain=.004, relief=.08, rough=.42, **{'from': (1.553, 1.44, 1.28, 1.12, .90, .50, .18)}, to=(1.655, 1.575, 1.455, 1.305, 1.07, .60, .13), mid=[0, .02], wide=[.95, 1.0, 1.0, .95, 1.12, 1.10, 1.10], tris=9000, dyes={'champagne_gown': '#d3b88c', 'emerald_gown': '#125a45'}),
    g('female', 'top', 'pearl_gown', 'halter', 'legs', [0, 2, 3, 4, 7, 8, 11, 12, 13, 14, 15, 16, 17, 18], unit=1, skirt=True, covers=True, swing=.92, long=.05, flow=.014, hug=1.46, low=.97, uneven=0, grain=.004, relief=.08, **{'from': (1.455, 1.28, 1.12, .90, .50, .05)}, to=(1.60, 1.455, 1.305, 1.07, .60, .09), mid=[0, .02], wide=[1.0, 1.0, .93, 1.12, 1.12, 1.12], tris=11000, dyes={'pearl_gown': '#e9dfcd', 'midnight_gown': '#1d2850'}),
    g('female', 'bottom', 'baggy_jeans', 'varsity', 'legs', R(0, 1, 3, 4, 7, 11, (24, 27), 30, 31, (33, 36), 42, 43), unit=MM, **{'from': (1.118, .78, 0)}, to=(F_WAIST - .03, 1.03, .04), mid=[0, -.02], wide=1.0, tris=8000, dyes={'baggy_jeans': dict(all='#7f9cc0', cloth=.6), 'white_baggy_jeans': dict(all='#e6e2d9', cloth=.4)}),
]

# ---- sneakers (shoes.py): times the length of the foot, how wide and high for that length, the sole pressed flat to `thin` below `sole`
DAD = dict(src='dad', slot='shoes', kind='shoes', id='chunky_sneakers', tris=9000, depth=.9)
SHOES = [
    dict(DAD, sex='male', long=1.2, wide=1.02, high=1.08, sole=.05, thin=.6, dyes={'chunky_sneakers': dict(ramp=('#8f8c88', '#f3f1ec')), 'black_chunky_sneakers': dict(ramp=('#111114', '#55565c'))}),
    dict(DAD, sex='female', long=1.2, wide=1.02, high=1.08, sole=.05, thin=.6, dyes={'chunky_sneakers': dict(ramp=('#9a9591', '#f5f2ed')), 'pink_chunky_sneakers': dict(ramp=('#b06a80', '#f6d3da'))}),
]
