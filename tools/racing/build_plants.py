"""One sheet of plants per world from the cards of build_cards.py: python3 -I tools/racing/build_plants.py <cards dir> <out dir> [world ...]

Sheet 2048 x 2048: trees A (0,0) and B (1024,0) 1024 x 1024; slim trees C (0,1024) and D (512,1024) 512 x 1024; four strips of
undergrowth 1024 x 256 at (1024, 1024 + 256 k), each a small bed of a dozen plants standing one behind the other. 256 colours with a clear part.
"""
import sys, random
import numpy as np
from PIL import Image, ImageFilter
src, out = sys.argv[1:3]
def card(n): return Image.open(f'{src}/{n}.png').convert('RGBA')
def tone(im, gain=(1, 1, 1), gamma=1.0, sat=1.0):
    a = np.asarray(im, np.float32) / 255; c = a[..., :3] ** gamma * np.array(gain, np.float32); g = c.mean(-1, keepdims=True); c = g + (c - g) * sat
    return Image.fromarray((np.clip(np.concatenate([c, a[..., 3:]], -1), 0, 1) * 255 + .5).astype(np.uint8), 'RGBA')
def crop(im): return im.crop(im.getchannel('A').point(lambda v: 255 if v > 40 else 0).getbbox())
def pieces(n, **k):
    """The single plants of a card that shows several side by side."""
    im = tone(card(n), **k); a = (np.asarray(im)[..., 3] > 60).sum(0) > 0; r, on = [], None
    for x, v in enumerate(list(a) + [False]):
        if v and on is None: on = x
        elif not v and on is not None:
            if x - on > 14: r.append(crop(im.crop((on, 0, x, im.height))))
            on = None
    top = max(p.height for p in r); return [p for p in r if p.height > .3 * top and p.width < 2.6 * p.height and np.asarray(p)[..., 3].mean() > 5] or r
def over(base, im, x, y):
    t = Image.new('RGBA', base.size); t.paste(im, (int(x), int(y))); base.alpha_composite(t)
def strip(beds, seed, w=1024, h=256):
    """beds: (plants, how many, height share, brightness) from the back to the front."""
    rnd = random.Random(seed); s = Image.new('RGBA', (w, h))
    for plants, count, share, light in beds:
        for k in range(count):
            p = rnd.choice(plants); H = max(8, int(h * share * rnd.uniform(.72, 1))); W = max(4, int(p.width * H / p.height))
            if W > w * .45: H = int(H * w * .45 / W); W = int(w * .45)
            q = p.resize((W, H), Image.LANCZOS)
            if rnd.random() < .5: q = q.transpose(Image.FLIP_LEFT_RIGHT)
            over(s, tone(q, (light * rnd.uniform(.88, 1.1),) * 3), min(w - W - 4, max(4, (k + rnd.uniform(.1, .9)) / count * w - W / 2)), h - H - rnd.randint(0, 5))
    return s
def dense(n, w=512, h=1024, times=3, **k):
    """A fuller crown: the same tree behind itself, turned round, darker."""
    p = crop(tone(card(n), **k)); s = Image.new('RGBA', (w, h)); H = h - 6; W = min(w - 6, int(p.width * H / p.height))
    for j in range(times, 0, -1):
        f = 1 - .05 * (j - 1); q = p.resize((max(1, int(W * (1.06 - .1 * (j % 2)))), int(H * f)), Image.LANCZOS)
        if j % 2: q = q.transpose(Image.FLIP_LEFT_RIGHT)
        q = tone(q, (1 - .22 * (j - 1),) * 3); q = q.crop((0, 0, min(q.width, w), q.height)); over(s, q, (w - q.width) / 2, h - 3 - q.height)
    return s
def fit(n, w, h, **k):
    p = crop(tone(card(n), **k)); f = min((w - 8) / p.width, (h - 4) / p.height); p = p.resize((int(p.width * f), int(p.height * f)), Image.LANCZOS)
    s = Image.new('RGBA', (w, h)); over(s, p, (w - p.width) / 2, h - p.height - 2); return s
def fir1():
    im = card('fir1').crop((118, 0, 395, 1024)); im.save(f'{src}/fir1c.png'); return dense('fir1c', times=2)
grass = lambda **k: pieces('gm', **k)
LEAF = dict(gain=(.98, 1.06, .8), gamma=.92, sat=1.08); DARK = dict(gain=(1.3, 1.4, 1.0), gamma=.66, sat=1.0)
WORLDS = {
    'forest': lambda: [fit('it1', 1024, 1024, **LEAF), fit('jac', 1024, 1024, gain=(1.15, 1.22, .9), gamma=.8, sat=1.05), dense('fir2', gain=(1.1, 1.25, 1.0), gamma=.85), fir1(),
        strip([(grass(gain=(.75, 1.1, .5)), 14, .8, .7), (pieces('fern', gain=(.92, 1.0, .75), gamma=.92), 9, .75, .85), (pieces('fern', gain=(.95, 1.03, .75), gamma=.92), 8, .55, 1.1)], 1),
        strip([(pieces('per', **LEAF), 9, .95, .8), (grass(gain=(.8, 1.15, .5)), 16, .8, .85), (pieces('per', **LEAF), 9, .75, 1.1), (pieces('urs'), 6, .3, 1.2)], 2),
        strip([(pieces('sl', **LEAF), 7, 1, .7), (pieces('net', **LEAF), 10, .7, .9), (pieces('fern', gain=(.92, 1.0, .75), gamma=.92), 7, .45, 1.1)], 3),
        strip([(grass(gain=(.8, 1.15, .5)), 22, .85, .75), (grass(gain=(.95, 1.25, .55)), 22, .65, 1.05)], 4)],
    'coast': lambda: [fit('it2', 1024, 1024, **LEAF), fit('did', 1024, 1024, gain=(1, 1.1, .85)), fit('palm1', 512, 1024), fit('palm2', 512, 1024),
        strip([(pieces('pac', **LEAF), 9, 1, .75), (pieces('fern', gain=(.95, 1.03, .75), gamma=.92), 9, .6, 1.0)], 1),
        strip([(grass(gain=(.95, 1.2, .55)), 18, .7, .85), (pieces('gaz', gamma=.75, sat=1.4), 12, .5, 1.25), (pieces('urs', gamma=.75, sat=1.5), 10, .35, 1.3)], 2),
        strip([(pieces('sl', **LEAF), 8, 1, .8), (pieces('did', gain=(1, 1.1, .85)), 6, .75, .95), (pieces('sl', **LEAF), 7, .6, 1.05)], 3),
        strip([(grass(gain=(1.15, 1.1, .7)), 26, .9, .85), (grass(gain=(1.25, 1.2, .75)), 24, .6, 1.1)], 4)],
    'town': lambda: [fit('jac', 1024, 1024, gain=(1.1, 1.18, .88), gamma=.76, sat=1.05), fit('it1', 1024, 1024, **LEAF), dense('sl1', times=3, gain=(.8, .98, .62), gamma=.95), fit('ts', 512, 1024, **LEAF),
        strip([(pieces('sl', **LEAF), 16, .9, .7), (pieces('sl', **LEAF), 16, .75, .95), (pieces('did', gain=(.9, 1.1, .8)), 12, .55, 1.05)], 1),
        strip([(pieces('per', gamma=.8, sat=1.3), 12, .9, .85), (pieces('gaz', gamma=.75, sat=1.4), 14, .5, 1.2), (pieces('urs', gamma=.75, sat=1.5), 12, .35, 1.3)], 2),
        strip([(pieces('pac', **LEAF), 9, 1, .8), (pieces('fern', gain=(.95, 1.03, .75), gamma=.92), 10, .6, 1.05)], 3),
        strip([(grass(gain=(.85, 1.2, .55)), 24, .85, .8), (grass(gain=(1, 1.3, .6)), 22, .6, 1.05)], 4)],
    'canyon': lambda: [fit('ts', 1024, 1024, **LEAF), fit('sbbig', 1024, 1024, **DARK), dense('fir2', gain=(1.1, 1.2, .95), gamma=.85), fit('q1', 512, 1024),
        strip([(grass(gain=(1.35, 1.15, .6)), 24, .9, .8), (grass(gain=(1.5, 1.25, .65)), 22, .6, 1.1)], 1),
        strip([(pieces('roo', **DARK), 9, .95, .8), (grass(gain=(1.35, 1.15, .6)), 14, .7, 1), (pieces('roo', **DARK), 7, .6, 1.1)], 2),
        strip([(pieces('sl', gain=(1.15, 1.2, .95), gamma=.85), 9, 1, .8), (pieces('sh4', gamma=.85), 7, .7, 1.05), (grass(gain=(1.4, 1.2, .6)), 10, .5, 1.05)], 3),
        strip([(pieces('sh2', gamma=.8), 8, 1, .85), (pieces('gaz', gamma=.75, sat=1.4), 9, .4, 1.15), (grass(gain=(1.4, 1.2, .6)), 12, .5, 1.05)], 4)],
    'desert': lambda: [fit('ts', 1024, 1024, gain=(1.2, 1.15, .7), gamma=.85), fit('did', 1024, 1024, gain=(1.15, 1.1, .8)), fit('palm2', 512, 1024), fit('q2', 512, 1024, gain=(1.15, 1.1, 1)),
        strip([(grass(gain=(1.6, 1.3, .7)), 24, .85, .8), (grass(gain=(1.75, 1.4, .75)), 20, .55, 1.1)], 1),
        strip([(pieces('roo', gain=(1.6, 1.4, .95), gamma=.62), 8, .9, .85), (grass(gain=(1.6, 1.3, .7)), 12, .6, 1.05)], 2),
        strip([(pieces('sh2', gain=(1.2, 1.1, .9), gamma=.75), 9, 1, .85), (pieces('sh2', gain=(1.3, 1.15, .9), gamma=.75), 8, .65, 1.1)], 3),
        strip([(pieces('gaz', gamma=.75, sat=1.2), 10, .6, .95), (pieces('sl', gain=(1.4, 1.25, .85), gamma=.85), 6, .8, .9), (grass(gain=(1.6, 1.3, .7)), 9, .4, 1.1)], 4)],
}
pieces('sb')[-1].save(f'{src}/sbbig.png'); pieces('sl')[-1].save(f'{src}/sl1.png')
AT = [(0, 0), (1024, 0), (0, 1024), (512, 1024)] + [(1024, 1024 + 256 * k) for k in range(4)]
for world in sys.argv[3:] or WORLDS:
    s = Image.new('RGBA', (2048, 2048))
    for im, at in zip(WORLDS[world](), AT): s.paste(im, at)
    a = np.asarray(s, np.float32) / 255; al = a[..., 3:]; acc = a[..., :3] * al; res = a[..., :3].copy(); done = al > .85
    for r in (2, 6, 16, 50):
        B = np.stack([np.asarray(Image.fromarray((x * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)), np.float32) / 255 for x in (acc[..., 0], acc[..., 1], acc[..., 2], al[..., 0])], -1)
        ok = (~done) & (B[..., 3:] > .02); res = np.where(ok, B[..., :3] / np.maximum(B[..., 3:], .02), res); done |= ok
    im = Image.fromarray((np.clip(np.concatenate([res, np.where(al > .06, al, 0)], -1), 0, 1) * 255 + .5).astype(np.uint8), 'RGBA')
    im.save(f'{src}/{world}_full.png'); im.quantize(256, method=Image.Quantize.FASTOCTREE).save(f'{out}/{world}_plants.png', optimize=True); print(world)
