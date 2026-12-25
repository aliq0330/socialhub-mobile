"""
What shines in the waiting halls, painted here from numbers (no foreign picture): 4 x 4 fields of 256.
  python tools/games/lobby/glows.py <repository> <game> [out]   ->  assets/games/<game>/lobby_glow.jpg  (dragon, hideseek, dodgeball)
"""
import math, random, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
REPO, GAME = sys.argv[1:3]; N, S = 256, 512; R = random.Random(7); G = np.random.default_rng(7)
font = lambda name, size: ImageFont.truetype(f'{REPO}/assets/fonts/games/{name}.ttf', size)
Y, X = np.mgrid[0:S, 0:S] / S
def cloud(n0=4, seed=0, octaves=5):
    """Soft noise that meets itself at the edges."""
    g = np.random.default_rng(seed); a = np.zeros((S, S)); w = 1
    for o in range(octaves):
        n = n0 * 2 ** o; q = g.random((n, n)); u, v = X * n, Y * n; i, j = u.astype(int), v.astype(int); f, h = u - i, v - j; f, h = f * f * (3 - 2 * f), h * h * (3 - 2 * h)
        a += w * ((q[j % n, i % n] * (1 - f) + q[j % n, (i + 1) % n] * f) * (1 - h) + (q[(j + 1) % n, i % n] * (1 - f) + q[(j + 1) % n, (i + 1) % n] * f) * h); w *= .5
    a -= a.min(); return a / a.max()
mix = lambda a, b, k: np.asarray(a, float) * (1 - k[..., None]) + np.asarray(b, float) * k[..., None]
step = lambda lo, hi, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - lo) / (hi - lo), 0, 1))
def draw(fn, back=(6, 7, 12), blur=(22, 7)):
    """A sign of light tubes."""
    im = Image.new('RGB', (S, S)); fn(ImageDraw.Draw(im)); a = np.asarray(im, np.float32) / 255; out = np.zeros_like(a) + np.array(back) / 255
    for b, k in zip(blur, (.8, .8)): out += np.asarray(im.filter(ImageFilter.GaussianBlur(b)), np.float32) / 255 * k
    heart = np.asarray(im.filter(ImageFilter.MinFilter(5)).filter(ImageFilter.GaussianBlur(1.4)), np.float32) / 255; return np.clip(out + a * .9 + heart.max(-1, keepdims=True) * .5, 0, 1)
def flat(fn, back): im = Image.new('RGB', (S, S), back); fn(ImageDraw.Draw(im)); return np.asarray(im, np.float32) / 255
white = np.ones((S, S, 3)); lamp = mix((1, .93, .8), (1, 1, 1), step(.5, 0, np.hypot(X - .5, Y - .5)))
F = [white] * 16

if GAME == 'dragon':
    c, d = cloud(4, 1), cloud(3, 2); crack = np.abs(c - .5) * 2; hot = step(.34, .02, crack) * (.5 + .7 * d); F[0] = np.clip(mix(mix((.16, .035, .03), (.95, .20, .03), step(.05, .7, hot)), (1, .82, .36), step(.62, 1.05, hot)), 0, 1)  # lava
    # the crater behind the window: evening smoke, rocks, a lake of fire
    s = mix((.62, .20, .10), (.12, .06, .16), step(.1, .75, 1 - Y)); s = mix(s, (.92, .42, .16), step(.42, .9, cloud(3, 5)) * step(1.0, .45, Y) * .5); ridge = lambda seed, h, a: h - a * (np.interp(X[0], np.linspace(0, 1, 90), np.convolve(np.random.default_rng(seed).random(90) * .45 + np.interp(np.linspace(0, 1, 90), np.linspace(0, 1, 8), np.random.default_rng(seed + 40).random(8)) * .8, np.ones(3) / 3, 'same')))[None]
    for seed, h, a, col in ((3, .66, .34, (.30, .10, .12)), (4, .80, .30, (.17, .06, .085)), (6, .95, .22, (.075, .03, .05))): k = step(0, .012, Y - ridge(seed, h, a)); s = mix(s, mix(col, (.85, .26, .06), step(.55, 1.05, Y) * .5), k)
    for x0 in (.23, .71): k = np.exp(-((X - x0 - .012 * np.sin(Y * 30)) / .012) ** 2) * step(.5, .6, Y); s = mix(s, (1, .66, .22), np.clip(k, 0, 1))
    BIG = np.clip(s, 0, 1); F[2] = mix((1, .30, .05), (1, .86, .42), step(.55, .05, np.hypot(X - .5, (Y - .62) * .8)))  # embers in a bowl
    F[3] = lamp
if GAME == 'hideseek':
    for full in (True, False):
        sky = mix((.05, .09, .24), (.16, .27, .50), step(0, .8, Y)); moon = np.hypot(X - .66, Y - .27) + (0 if full else 9); sky = mix(sky, (.55, .68, .95), np.exp(-(moon / .2) ** 2) * .75); sky = mix(sky, (.98, .97, .90), step(.092, .084, moon)); sky = mix(sky, (.80, .80, .76), step(.02, .0, np.hypot(X - .635, Y - .255) + moon * 0 + (0 if full else 9)) * .7 + step(.016, .0, np.hypot(X - .69, Y - .30) + (0 if full else 9)) * .6)
        im = Image.fromarray((np.clip(sky, 0, 1) * 255).astype(np.uint8)); d = ImageDraw.Draw(im)
        for _ in range(46): x, y = R.randint(0, S), R.randint(0, 300); e = R.choice([1, 1, 2]); d.ellipse((x, y, x + e, y + e), fill=(220, 230, 255))
        def tree(x, y, a, l, w):
            if l < 9: return
            q = (x + math.cos(a) * l, y + math.sin(a) * l); d.line((x, y, *q), fill=(10, 14, 30), width=max(1, int(w))); [tree(*q, a + e + R.uniform(-.15, .15), l * R.uniform(.68, .8), w * .66) for e in (-.45, .4)]
        tree(70, S, -math.pi / 2 + .12, 120, 20); tree(430, S + 40, -math.pi / 2 - .1, 100, 16); d.polygon([(0, S)] + [(i * 64, 470 - 22 * math.sin(i * 1.7)) for i in range(9)] + [(S, S)], fill=(9, 13, 28))
        night = np.asarray(im.filter(ImageFilter.GaussianBlur(.8)), np.float32) / 255; F[0 if full else 1] = night if full else night[:, ::-1]
    def owl(dr): dr.ellipse((130, 96, 382, 430), outline=(255, 190, 70), width=13); [dr.ellipse((x - 46, 170, x + 46, 262), outline=(120, 240, 200), width=12) or dr.ellipse((x - 13, 203, x + 13, 229), fill=(255, 255, 255)) for x in (204, 308)]; dr.polygon([(240, 262), (272, 262), (256, 296)], outline=(255, 140, 60), width=9)
    F[2] = draw(owl)
    def ask(dr): dr.text((256, 262), '?', font=font('Bungee_400Regular', 430), anchor='mm', fill=(255, 176, 60))
    F[3] = draw(ask); F[4] = lamp
    def out(dr):  # the way out: somebody running, an arrow
        w = (235, 255, 240); dr.rounded_rectangle((20, 120, 492, 392), 30, fill=(20, 150, 90)); dr.ellipse((166, 146, 208, 188), fill=w)
        for q in ([(186, 200), (150, 276)], [(182, 206), (226, 236), (258, 222)], [(178, 206), (130, 214), (112, 250)], [(150, 276), (196, 306), (184, 366)], [(150, 276), (126, 326), (74, 330)]): dr.line(q, fill=w, width=26, joint='curve')
        dr.line((300, 256, 430, 256), fill=w, width=26); dr.line([(382, 200), (440, 256), (382, 312)], fill=w, width=26, joint='curve')
    F[5] = flat(out, (14, 90, 56))
if GAME == 'dodgeball':
    BLUE, RED, LEMON = (70, 150, 255), (255, 74, 96), (255, 226, 70)
    def ball(col): return lambda dr: [dr.ellipse((96, 96, 416, 416), outline=col, width=17), dr.arc((-70, 96, 230, 416), -50, 50, fill=col, width=15), dr.arc((282, 96, 582, 416), 130, 230, fill=col, width=15), dr.line((100, 256, 412, 256), fill=col, width=15)]
    F[0], F[1], F[2] = draw(lambda dr: (ball(LEMON)(dr), [dr.line((20, y, 20 + l, y), fill=LEMON, width=15) for y, l in ((176, 56), (256, 40), (336, 56))])), draw(ball(BLUE)), draw(ball(RED))
    F[3], F[4] = draw(ball(LEMON)), draw(ball((255, 255, 255)))
    def arrow(dr): [dr.line([(70 + i * 140, 90), (180 + i * 140, 256), (70 + i * 140, 422)], fill=(255, 240, 150), width=44, joint='curve') for i in range(3)]
    F[5] = draw(arrow)
    def board(dr):
        dr.rounded_rectangle((8, 8, 504, 504), 26, fill=(12, 16, 34), outline=(60, 74, 120), width=8); [dr.regular_polygon((176 + i * 80, 88, 34 if i == 1 else 24), 4 if i != 1 else 5, fill=(255, 226, 70)) for i in range(3)]
        for x, col, n in ((136, BLUE, '4'), (376, RED, '4')): dr.rounded_rectangle((x - 96, 156, x + 96, 396), 18, fill=tuple(int(v * .2) for v in col)); dr.text((x, 276), n, font=font('Bungee_400Regular', 200), anchor='mm', fill=col)
        dr.text((256, 276), ':', font=font('Bungee_400Regular', 110), anchor='mm', fill=(240, 244, 255)); [dr.ellipse((116 + i * 40, 430, 140 + i * 40, 454), fill=(255, 226, 70) if i < 4 else (50, 60, 96)) for i in range(8)]
    F[6] = flat(board, (6, 8, 18)); F[7] = lamp
small = [np.asarray(Image.fromarray((np.clip(f, 0, 1) * 255 + .5).astype(np.uint8)).resize((N, N), Image.LANCZOS)) for f in F]
sheet = np.concatenate([np.concatenate(small[i * 4:i * 4 + 4], 1) for i in range(4)], 0)
if GAME == 'dragon': sheet[2 * N:, 2 * N:] = (BIG * 255 + .5).astype(np.uint8)  # the crater takes four fields
Image.fromarray(sheet).save(sys.argv[3] if len(sys.argv) > 3 else f'{REPO}/assets/games/{GAME}/lobby_glow.jpg', quality=90, optimize=True, subsampling=0)
