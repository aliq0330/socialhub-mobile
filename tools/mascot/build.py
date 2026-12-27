"""Catpa's pictures for the app, from the 24 cut-out poses (`cut.py`) and the small drawings (`sprites.cjs`).
    python3 tools/mascot/cut.py <work>/cut && node tools/mascot/sprites.cjs <work>/sprites
    python3 tools/mascot/build.py <work> [pose ...]     all: the stickers, the still pictures, the frame, the app icon
A sticker is 16 pictures of one loop, a 4 x 4 sheet: 288 px pictures (<id>.webp) and 176 px (<id>-s.webp), read by
`src/features/chat/components/StickerView.tsx`. The pose itself moves by bending the picture (body, tail, arm) and everything round it is
drawn here. Every movement is a whole number of rounds, so the loop has no jump. Needs numpy, scipy, pillow."""
import math, os, sys
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from PIL import Image
from scipy import ndimage as nd

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
FR, N, FOOT = 16, 576, 552           # pictures in a loop; drawing size of one; where the feet stand
TAU = 2 * math.pi
sn = lambda t, p=0: math.sin(TAU * (t + p))
hop = lambda t: abs(math.sin(math.pi * t))
W = sys.argv[1] if len(sys.argv) > 1 else '.'
_c = {}

def sprite(n):
    if n not in _c: _c[n] = Image.open(f'{W}/sprites/{n}.png').convert('RGBA')
    return _c[n]

def pose(n, h):
    """The cut-out on the drawing square, `h` high, standing on FOOT; premultiplied."""
    a = Image.open(f'{W}/cut/{n}.png').convert('RGBA'); p = np.array(a).astype(np.float32) / 255
    H, L = p.shape[:2]
    if n == 'kiss':                                                      # the heart drawn beside it: ours flies
        q = p[:int(H * .55), int(L * .835):]; pink = (q[..., 0] > .75) & (q[..., 1] < .62) & (q[..., 2] > .3) & (q[..., 3] > .02)
        q[..., 3][nd.binary_dilation(pink, iterations=5) & ~((q[..., 0] < .6) & (q[..., 3] > .9))] = 0; q[:, int(L * .035):, 3] = 0
    p[..., :3] *= p[..., 3:]
    im = [Image.fromarray(p[..., k]).resize((round(L * h / H), h), Image.LANCZOS) for k in range(4)]
    q = np.clip(np.dstack([np.asarray(i) for i in im]), 0, 1); o = np.zeros((N, N, 4), np.float32); w = q.shape[1]
    x = (N - w) // 2; o[FOOT - h:FOOT, x:x + w] = q
    return o, x, FOOT - h, w, h

Y, X = np.mgrid[:N, :N].astype(np.float32)

def bend(p, box, lean=0, sq=0, dx=0, dy=0, turns=()):
    """Bends the picture: `lean` degrees at the head and none at the feet, `sq` stretch, a hop, and `turns` = (x, y, radius, degrees), a soft
    turn of one part round its joint (parts of the box; the turn is full `radius` away from the joint, in the direction (ux, uy))."""
    x0, y0, w, h = box; cx = x0 + w / 2
    yy, xx = Y - dy, X - dx
    yy = FOOT - (FOOT - yy) / (1 + sq); xx = cx + (xx - cx) * (1 + sq * .6)
    u = np.clip((FOOT - yy) / h, 0, 1.2); a = math.radians(lean) * u
    rx, ry = xx - cx, yy - FOOT; xx, yy = cx + rx * np.cos(a) + ry * np.sin(a), FOOT - rx * np.sin(a) + ry * np.cos(a)
    for jx, jy, ux, uy, r, deg in turns:
        px, py = x0 + jx * w, y0 + jy * h; rx, ry = xx - px, yy - py
        far = (rx * ux + ry * uy) / (r * w); s = np.clip(far + .15, 0, 1); s = s * s * (3 - 2 * s) * np.clip((2.5 - far) / .6, 0, 1)
        side = np.clip(1.6 - np.abs(rx * -uy + ry * ux) / (r * w * (1.1 if ux < 0 else .75)), 0, 1); a = math.radians(deg) * s * side
        xx, yy = px + rx * np.cos(a) + ry * np.sin(a), py - rx * np.sin(a) + ry * np.cos(a)
    return np.dstack([nd.map_coordinates(p[..., k], [yy, xx], order=1) for k in range(4)])

def put(im, name, x, y, size, a=1, rot=0):
    """A small drawing at (x, y) of the picture, both 0..1."""
    if size < .01 or a <= .01: return
    s = max(2, round(size * N)); q = sprite(name).resize((s, s), Image.LANCZOS)
    if rot: q = q.rotate(rot, Image.BICUBIC, expand=True)
    if a < 1: q.putalpha(q.getchannel('A').point(lambda v: int(v * a)))
    x0, y0 = round(x * N - q.width / 2), round(y * N - q.height / 2); b = (x0, y0, x0 + q.width, y0 + q.height)
    im.paste(Image.alpha_composite(im.crop(b), q), (x0, y0))

life = lambda u: min(1, u * 5, (1 - u) * 4)     # grows in and shrinks out, so nothing pops
def rise(im, t, items, y0=.62, y1=.10, sway=.02, turn=14):
    for i, (n, x, s) in enumerate(items):
        u = (t + i / len(items)) % 1; put(im, n, x + sway * sn(u, i * .3), y0 + (y1 - y0) * u, s * life(u), 1, turn * sn(u, i * .4))
def burst(im, t, at, deg, r0, r1, size, name='ray'):
    u = t % 1
    for d in deg: q = math.radians(d); r = r0 + (r1 - r0) * u; put(im, name, at[0] + r * math.sin(q), at[1] - r * math.cos(q), size * life(u), 1, -d)

TAIL = lambda d: (.27, .84, -.75, -.66, .22, d)     # the tail, turning round its root
SIT = lambda d: (.28, .92, -.75, -.66, .22, d)
S = {}      # id -> (height, t -> bend arguments, what is drawn behind, what is drawn in front)
def st(name, h, move, front=None, behind=None): S[name] = (h, move, front, behind)
no = None
st('hello', 490, lambda t: dict(lean=3 * sn(t), sq=.015 * sn(t * 2), turns=[TAIL(9 * sn(t)), (.77, .54, .78, -.63, .16, 17 * sn(t * 2))]),
   lambda im, t: burst(im, t * 2, (.80, .42), (20, 55, 90), .10, .15, .08))
st('love', 480, lambda t: dict(lean=4 * sn(t), sq=.03 * sn(t * 2), turns=[TAIL(9 * sn(t))]),
   lambda im, t: rise(im, t, [('heart', .13, .12), ('heart', .88, .13), ('heart', .20, .09), ('heart', .82, .09)]))
st('laugh', 460, lambda t: dict(lean=4 * sn(t), sq=.045 * sn(t * 4), dy=-10 * hop(t * 4), turns=[SIT(8 * sn(t * 2))]),
   lambda im, t: [put(im, 'drop', .5 + q * (.26 + .15 * u), .36 - .15 * math.sin(math.pi * u) + .16 * u, .07 * life(u), 1, -q * 50) for q in (-1, 1) for u in ((t * 2) % 1, (t * 2 + .5) % 1)])
st('like', 485, lambda t: dict(lean=3.5 * sn(t), sq=.02 * sn(t * 2), turns=[TAIL(9 * sn(t)), (.78, .60, .6, -.8, .15, 11 * sn(t * 2))]),
   lambda im, t: [put(im, 'spark', x, y, s * max(0, sn(t, p)), 1, 20 * sn(t)) for x, y, s, p in ((.92, .36, .13, 0), (.86, .24, .09, .3), (.95, .52, .08, .6))])
st('fire', 485, lambda t: dict(lean=2 * sn(t), sq=.025 * sn(t * 2), turns=[TAIL(9 * sn(t))]),
   lambda im, t: rise(im, t, [('flame', .14, .13), ('flame', .86, .15), ('flame', .22, .10), ('flame', .80, .10)], y0=.86, y1=.22, turn=8))
st('clap', 485, lambda t: dict(lean=2.5 * sn(t), sq=.035 * sn(t * 2), dy=-8 * hop(t * 2), turns=[TAIL(9 * sn(t))]),
   lambda im, t: burst(im, t * 2, (.66, .55), (42, 68, 94), .16, .25, .10))
st('shock', 480, lambda t: dict(dx=3 * sn(t * 4), sq=.03 * sn(t * 2), turns=[TAIL(12 * sn(t * 2))]),
   lambda im, t: [burst(im, t * 2, (.50, .34), (-62, -38, 38, 62), .34, .40, .10)])
st('cry', 465, lambda t: dict(lean=2 * sn(t), sq=.02 * sn(t * 2), turns=[SIT(4 * sn(t))]),
   lambda im, t: [put(im, 'drop', x + q * .10 * u, .50 + .40 * u * u, .075 * life(u)) for i, (x, q) in enumerate(((.37, -1), (.69, 1))) for u in ((t * 2 + i * .5) % 1, (t * 2 + i * .5 + .5) % 1)])
st('angry', 470, lambda t: dict(dx=3.5 * sn(t * 4), sq=.02 * sn(t * 2), turns=[TAIL(12 * sn(t * 2))]),
   lambda im, t: [put(im, 'bang', .84, .17, .13 + .025 * sn(t * 2)), *[put(im, 'puff', .5 + q * (.34 + .11 * u), .30 - .13 * u, .13 * life(u)) for q in (-1, 1) for u in [(t * 2) % 1] if q < 0 or u < 0]])
def confetti(im, t):
    for i in range(14):
        u = (t + i * .381) % 1; x = (i * .6180339) % 1; put(im, f'paper{i % 4 + 1}', .05 + .9 * x + .025 * sn(u * 2, i * .2), -.02 + 1.0 * u, .062 * life(u), 1, 360 * u + i * 50)
st('win', 480, lambda t: dict(lean=3 * sn(t), sq=.04 * sn(t * 2, .75), dy=-16 * hop(t * 2), turns=[TAIL(10 * sn(t))]),
   lambda im, t: [put(im, 'spark', .87, .12, .14 * max(0, sn(t)), 1, 20 * t), put(im, 'spark', .60, .07, .10 * max(0, sn(t, .5)))], confetti)
st('kiss', 490, lambda t: dict(lean=3.5 * sn(t), sq=.02 * sn(t * 2), turns=[TAIL(9 * sn(t))]),
   lambda im, t: [put(im, 'heart', .74 + .17 * u + .02 * sn(u), .47 - .36 * u, (.06 + .11 * u) * min(1, u * 6, (1 - u) * 5), 1, 14 * sn(u)) for u in (t, (t + .34) % 1, (t + .67) % 1)])
st('dance', 480, lambda t: dict(lean=8 * sn(t), sq=.035 * sn(t * 2), dy=-14 * hop(t * 2), turns=[TAIL(12 * sn(t, .25))]),
   lambda im, t: rise(im, t, [('note', .11, .13), ('note', .90, .14), ('note', .17, .10), ('note', .85, .10)], y0=.66, y1=.08, turn=18))
st('gift', 480, lambda t: dict(lean=3 * sn(t), sq=.025 * sn(t * 2), dy=-8 * hop(t * 2), turns=[TAIL(9 * sn(t))]),
   lambda im, t: [put(im, n, x, y, s * max(0, sn(t, p)), 1, 25 * sn(t)) for n, x, y, s, p in (('spark', .92, .34, .13, 0), ('star', .82, .20, .11, .33), ('spark', .94, .72, .10, .6), ('star', .10, .30, .10, .5))])
st('sleep', 366, lambda t: dict(sq=.045 * sn(t)),
   lambda im, t: [put(im, 'z', .56 + .30 * u + .02 * sn(u * 2), .36 - .29 * u, (.07 + .11 * u) * min(1, u * 6, (1 - u) * 5), 1, -12) for u in (t, (t + .34) % 1, (t + .67) % 1)])
st('play', 470, lambda t: dict(lean=4 * sn(t), sq=.03 * sn(t * 2), dy=-9 * hop(t * 2), turns=[SIT(9 * sn(t))]),
   lambda im, t: [put(im, 'star', x, y, s * max(0, sn(t, p)), 1, 40 * sn(t)) for x, y, s, p in ((.90, .30, .13, 0), (.10, .34, .11, .4), (.92, .60, .09, .6), (.80, .12, .09, .25))])
st('thanks', 495, lambda t: dict(lean=5 * sn(t), sq=.015 * sn(t * 2), turns=[TAIL(8 * sn(t))]),
   lambda im, t: rise(im, t, [('flower', .12, .12), ('heart', .88, .11), ('flower', .83, .10), ('heart', .18, .08)]))
st('shy', 480, lambda t: dict(lean=5 * sn(t), sq=.015 * sn(t * 2), turns=[TAIL(10 * sn(t))]),
   lambda im, t: rise(im, t, [('heart', .88, .08), ('heart', .13, .08)], y0=.36, y1=.06))
st('think', 465, lambda t: dict(lean=3.5 * sn(t), turns=[SIT(9 * sn(t))]),
   lambda im, t: [put(im, 'question', x, y + .012 * sn(t, p), s * (1 + .12 * sn(t * 2, p)), 1, r + 6 * sn(t, p)) for x, y, s, r, p in ((.87, .15, .19, -12, 0), (.95, .34, .10, 10, .3), (.12, .17, .11, 14, .6))])
st('cool', 490, lambda t: dict(lean=3 * sn(t), sq=.015 * sn(t * 2), turns=[TAIL(9 * sn(t))]),
   lambda im, t: [put(im, 'spark', .69, .315, .17 * max(0, sn(t)) ** 2, 1, 50 * t), put(im, 'spark', .90, .40, .10 * max(0, sn(t, .4))), put(im, 'spark', .12, .30, .10 * max(0, sn(t, .65)))])
st('bored', 455, lambda t: dict(lean=1.5 * sn(t), sq=.03 * sn(t), turns=[SIT(8 * sn(t * 2))]),
   lambda im, t: [put(im, 'dot', x, .14, .055 + .035 * max(0, sn(t, -i * .16))) for i, x in enumerate((.76, .85, .94))])
st('please', 465, lambda t: dict(lean=3 * sn(t), sq=.02 * sn(t * 2), turns=[SIT(8 * sn(t))]),
   lambda im, t: [put(im, 'spark', x, y, s * max(0, sn(t, p)), 1, 20 * sn(t)) for x, y, s, p in ((.88, .22, .12, 0), (.12, .22, .10, .5), (.92, .46, .08, .3))])
st('morning', 485, lambda t: dict(lean=2.5 * sn(t), sq=.025 * sn(t), turns=[TAIL(7 * sn(t))]),
   lambda im, t: [put(im, 'steam', x, .50 - .15 * u, .13 * life(u), .8 * math.sin(math.pi * u), 8 * sn(u)) for x, u in ((.665, t), (.665, (t + .5) % 1))], lambda im, t: put(im, 'sun', .87, .15, .22 + .01 * sn(t * 2), 1, -45 * t))
st('birthday', 520, lambda t: dict(lean=2.5 * sn(t), sq=.025 * sn(t * 2), turns=[TAIL(8 * sn(t))]), no, confetti)
st('dunno', 500, lambda t: dict(lean=3 * sn(t), sq=.03 * sn(t), turns=[TAIL(8 * sn(t))]),
   lambda im, t: [put(im, 'question', x, y + .015 * sn(t, p), s, 1, r + 8 * sn(t, p)) for x, y, s, r, p in ((.13, .14, .16, 14, 0), (.90, .16, .17, -14, .5))])

def picture(name, t, still=False):
    h, move, front, behind = S[name]
    if name not in _c: _c[name] = pose(name, h)
    p, *box = _c[name]
    q = p if still else bend(p, box, **move(t))
    a = q[..., 3:]; rgb = np.where(a > 0, q[..., :3] / np.maximum(a, 1e-4), 0)
    cat = Image.fromarray((np.clip(np.dstack([rgb, a]), 0, 1) * 255).round().astype('uint8'))
    im = Image.new('RGBA', (N, N))
    if behind and not still: behind(im, t)
    # a white rim, as on the app icon: the app's own ground is purple too
    rim = np.clip((5.5 - nd.distance_transform_edt(q[..., 3] < .5)) / 1.5 + .5, 0, 1)
    im.alpha_composite(Image.fromarray(np.dstack([np.full((N, N, 3), 255.), rim * 255]).round().astype('uint8')))
    im.alpha_composite(cat)
    if front and not still: front(im, t)
    return im

def shrink(im, s):
    a = np.asarray(im).astype(np.float32) / 255; a = np.dstack([a[..., :3] * a[..., 3:], a[..., 3]])
    q = np.clip(np.dstack([np.asarray(Image.fromarray(a[..., k]).resize((s, s), Image.LANCZOS)) for k in range(4)]), 0, 1)
    return Image.fromarray((np.clip(np.dstack([q[..., :3] / np.maximum(q[..., 3:], 1e-3), q[..., 3]]), 0, 1) * 255).round().astype('uint8'))

def sticker(name):
    fr = [picture(name, i / FR) for i in range(FR)]; note = name
    for size, tail, quality in ((288, '', 74), (176, '-s', 78)):
        sheet = Image.new('RGBA', (size * 4, size * 4))
        for i, f in enumerate(fr): sheet.paste(shrink(f, size), (i % 4 * size, i // 4 * size))
        file = f'{ROOT}/assets/art/stickers/{name}{tail}.webp'; sheet.save(file, quality=quality, alpha_quality=88, method=6); note += f' {os.path.getsize(file) // 1024}K'
    return note

def others():
    os.makedirs(f'{ROOT}/assets/art/catpa', exist_ok=True)
    for name, file in (('hello', 'wave'), ('win', 'win'), ('play', 'dice')): shrink(picture(name, 0, True), 444).save(f'{ROOT}/assets/art/catpa/{file}.webp', quality=88, method=6)
    g = lambda n, s: shrink(sprite(n), s)
    g('app-frame', 400).save(f'{ROOT}/assets/art/frames/catpa.webp', quality=88, method=6)
    a = f'{ROOT}/assets/'; sprite('app-icon').convert('RGB').save(a + 'icon.png', optimize=True); sprite('app-mark').save(a + 'splash-icon.png', optimize=True)
    g('app-foreground', 512).save(a + 'android-icon-foreground.png', optimize=True); g('app-mono', 432).save(a + 'android-icon-monochrome.png', optimize=True)
    y = np.linspace(0, 1, 512)[:, None, None]; bg = np.array([154, 59, 255]) * (1 - y) + np.array([106, 18, 214]) * y
    Image.fromarray(np.repeat(bg, 512, 1).round().astype('uint8')).save(a + 'android-icon-background.png', optimize=True)
    r = Image.new('L', (960, 960)); from PIL import ImageDraw; ImageDraw.Draw(r).rounded_rectangle((0, 0, 959, 959), 215, fill=255)
    f = sprite('app-icon').resize((960, 960), Image.LANCZOS); f.putalpha(r); shrink(f, 48).save(a + 'favicon.png', optimize=True)

if __name__ == '__main__':
    names = sys.argv[2:] or list(S)
    with ProcessPoolExecutor() as ex:
        for n in ex.map(sticker, names): print(n, flush=True)
    if len(sys.argv) < 3: others()
