"""
Surfaces and shining pictures of Balon Savaşı's workshop: 4 x 4 fields each. Wood, steel and plaster are those of the other games (CC0, see
assets/games/THIRD_PARTY.md) in the colours of this one; wicker, striped canvas, posters, the clouds behind the window and the signs are painted here from numbers.
  python tools/games/lobby/workshop.py <repository>   ->  assets/games/balloons/lobby_{tiles,glow}.jpg
"""
import math, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
A = f'{sys.argv[1]}/assets/games'; N = 512; G = np.random.default_rng(4)
H, D = (Image.open(f'{A}/{p}').convert('RGB') for p in ('hideseek/tiles.jpg', 'dodgeball/lobby_tiles.jpg'))
def cut(im, c, r): q = im.width / 4; return im.crop((int(c * q), int(r * q), int((c + 1) * q), int((r + 1) * q))).resize((N, N), Image.LANCZOS)
def tone(im, col, k=1.0, soft=1.0):
    a = np.asarray(im, np.float32) / 255; g = a.mean(-1, keepdims=True); g = 1 + (g / g.mean() - 1) * soft; return Image.fromarray((np.clip(g * np.array(col) / 255 * k, 0, 1) * 255).astype(np.uint8))
Y, X = np.mgrid[0:N, 0:N] / N
pic = lambda a: Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))
def cloud(n0, seed, oct_=5):
    g = np.random.default_rng(seed); a = np.zeros((N, N)); w = 1
    for o in range(oct_):
        n = n0 * 2 ** o; q = g.random((n, n)); u, v = X * n, Y * n; i, j = u.astype(int), v.astype(int); f, h = u - i, v - j; f, h = f * f * (3 - 2 * f), h * h * (3 - 2 * h)
        a += w * ((q[j % n, i % n] * (1 - f) + q[j % n, (i + 1) % n] * f) * (1 - h) + (q[(j + 1) % n, i % n] * (1 - f) + q[(j + 1) % n, (i + 1) % n] * f) * h); w *= .5
    a -= a.min(); return a / a.max()
def wicker():
    n = 16; u, v = X * n, Y * n * 1.5; i, j = np.floor(u), np.floor(v); over = (i + j) % 2; f, h = u - i - .5, v - j - .5
    bow = np.where(over > 0, np.cos(f * math.pi) * (1 - (h * 2) ** 4), np.cos(h * math.pi) * (1 - (f * 2.6) ** 2).clip(0) * .8); strands = .9 + .1 * np.sin((np.where(over > 0, v, u)) * 40); d = (.55 + .55 * bow.clip(0)) * strands * (.9 + .2 * cloud(6, 3))
    return pic(d[..., None] * np.array([.93, .63, .33]))
def canvas(a, b):
    s = np.clip((np.sin(X * math.tau * 4) * 9) + .5, 0, 1)[..., None]; w = 1 + .05 * np.sin(Y * N * 1.57) * np.sin(X * N * 1.57); fold = 1 + .06 * np.sin(X * math.tau * 4 + 1.2) + .05 * (cloud(4, 6) - .5)
    return pic((np.array(a) / 255 * s + np.array(b) / 255 * (1 - s)) * (w * fold)[..., None])
YELLOW, PURPLE, CREAM, SKY, INK = (255, 194, 26), (122, 62, 240), (255, 246, 226), (120, 200, 250), (24, 52, 96)
def drop(d, x, y, r, col, line=INK, w=5):
    d.line([(x, y + r * 1.2), (x - r * .12, y + r * 1.7), (x + r * .1, y + r * 2.4)], fill=line, width=w); d.polygon([(x - r * .16, y + r * 1.32), (x + r * .16, y + r * 1.32), (x, y + r * 1.1)], fill=col); d.ellipse((x - r, y - r * 1.12, x + r, y + r * 1.18), fill=col); d.ellipse((x - r * .55, y - r * .75, x - r * .15, y - r * .25), fill=(255, 255, 255))
def poster(k):
    im = Image.new('RGB', (N, N), [(255, 236, 190), (214, 238, 255), (236, 222, 255)][k]); d = ImageDraw.Draw(im); d.rectangle((14, 14, N - 15, N - 15), outline=INK, width=8)
    if k == 0:
        for x, y, c in ((150, 130, YELLOW), (256, 96, (255, 96, 110)), (362, 130, PURPLE)): drop(d, x, y, 58, c); d.line([(x, y + 90), (256, 372)], fill=INK, width=5)
        d.ellipse((226, 330, 286, 390), fill=INK); d.rounded_rectangle((222, 384, 290, 470), 22, fill=INK)
    elif k == 1:  # the parts of the balloon gun
        d.rounded_rectangle((90, 210, 330, 280), 34, fill=(255, 150, 40)); d.rectangle((326, 222, 400, 268), fill=INK); d.ellipse((392, 200, 432, 290), outline=INK, width=16); d.ellipse((150, 120, 250, 218), fill=SKY, outline=INK, width=8); d.polygon([(140, 276), (196, 276), (176, 372), (118, 372)], fill=INK)
        for a, b in (((200, 96), (200, 60)), ((420, 312), (450, 372)), ((230, 300), (270, 400))): d.line([a, b], fill=INK, width=5); d.ellipse((b[0] - 9, b[1] - 9, b[0] + 9, b[1] + 9), fill=INK)
        for i in range(3): d.line((60, 420 + i * 22, 330 - i * 70, 420 + i * 22), fill=(120, 150, 180), width=9)
    else:  # catch your friend
        d.ellipse((40, 320, 240, 420), fill=(110, 200, 90)); d.polygon([(60, 380), (220, 380), (150, 480)], fill=(150, 110, 90)); d.ellipse((130, 190, 180, 240), fill=INK); d.rounded_rectangle((126, 236, 184, 336), 24, fill=PURPLE); d.line([(176, 256), (330, 300)], fill=(255, 90, 80), width=11); d.ellipse((330, 260, 376, 306), fill=INK); d.rounded_rectangle((322, 300, 380, 390), 24, fill=YELLOW); d.line([(330, 384), (300, 440)], fill=INK, width=18); d.line([(372, 384), (404, 438)], fill=INK, width=18)
        drop(d, 110, 90, 44, PURPLE); drop(d, 200, 76, 44, PURPLE)
    return pic(np.asarray(im, np.float32) / 255 * (.94 + .1 * cloud(5, 9))[..., None])
F = [tone(cut(D, 0, 0), (236, 180, 112), 1, 1.1), tone(cut(H, 1, 0), (250, 236, 206), 1, .75), tone(cut(H, 1, 0), (126, 190, 232), 1, .75), cut(D, 3, 0),
     wicker(), canvas(YELLOW, CREAM), canvas(PURPLE, CREAM), canvas((86, 176, 240), CREAM),
     tone(cut(H, 1, 2), (176, 118, 72), 1, .9), cut(D, 1, 2), poster(0), poster(1),
     poster(2), tone(cut(D, 2, 2), (246, 240, 228), 1, .6), tone(cut(H, 2, 2), (232, 176, 110), 1, 1.0), Image.new('RGB', (N, N), (232, 235, 242))]
def save(F, name, n, q): Image.fromarray(np.concatenate([np.concatenate([np.asarray(f.resize((n, n), Image.LANCZOS)) for f in F[i * 4:i * 4 + 4]], 1) for i in range(4)], 0)).save(f'{A}/balloons/{name}.jpg', quality=q, optimize=True, subsampling=0 if name == 'lobby_glow' else -1)
save(F, 'lobby_tiles', 512, 82)

# ---- what shines: two halves of the clouds behind the window (four fields each), a sign, an arrow, a lamp
step = lambda lo, hi, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - lo) / (hi - lo), 0, 1))
mix = lambda a, b, k: a * (1 - k[..., None]) + np.asarray(b, float) * k[..., None]
def view(seed):
    s = mix(np.ones((N, N, 3)) * (.20, .52, .93), (.74, .90, 1.0), step(.05, .85, Y)); s = mix(s, (1, .96, .84), np.exp(-((X - (1 if seed == 1 else 0)) ** 2 * 6 + (Y - .3) ** 2 * 7)) * .55)
    for k, (lo, hi, c) in enumerate(((.55, .8, .35), (.7, .98, 1.0))):
        q = cloud(3 + k, seed * 7 + k); r = cloud(7, seed * 5 + k); m = step(.44, .60, q * .75 + r * .25 + (step(lo, hi, Y) - .42) * .9); shade = step(.2, .9, r + (q - .5)); s = mix(s, np.array((.80, .87, .97)) * (1 - 0 * k), m * .94); s = mix(s, (1, 1, 1), m * shade * .9)
    im = pic(s); d = ImageDraw.Draw(im)
    for x, y, r, c in (((340, 150, 40, (255, 90, 90)), (120, 250, 22, (255, 200, 60))) if seed == 1 else ((190, 190, 30, (120, 90, 240)), (400, 110, 18, (80, 200, 150)))):  # hot-air balloons
        d.ellipse((x - r, y - r * 1.1, x + r, y + r), fill=c); d.polygon([(x - r * .8, y + r * .55), (x + r * .8, y + r * .55), (x + r * .22, y + r * 1.5), (x - r * .22, y + r * 1.5)], fill=c); d.ellipse((x - r * .42, y - r * 1.1, x + r * .42, y + r), fill=(255, 250, 235)); d.polygon([(x - r * .34, y + r * .6), (x + r * .34, y + r * .6), (x + r * .1, y + r * 1.5), (x - r * .1, y + r * 1.5)], fill=(255, 250, 235)); d.rectangle((x - r * .2, y + r * 1.65, x + r * .2, y + r * 2), fill=(140, 90, 50))
    # an isle far away
    x, y = (170, 372) if seed == 1 else (330, 350); d.ellipse((x - 62, y - 12, x + 62, y + 14), fill=(110, 196, 96)); d.polygon([(x - 58, y + 6), (x + 58, y + 6), (x + 20, y + 60), (x - 8, y + 84), (x - 30, y + 48)], fill=(150, 130, 150)); [d.ellipse((x + a - 13, y - 34, x + a + 13, y - 4), fill=(74, 160, 84)) for a in (-26, 4, 28)]
    return im.filter(ImageFilter.GaussianBlur(.8))
def draw(fn, blur=(20, 7)):
    im = Image.new('RGB', (N, N)); fn(ImageDraw.Draw(im)); a = np.asarray(im, np.float32) / 255; out = np.zeros_like(a) + np.array((14, 20, 40)) / 255
    for b in blur: out += np.asarray(im.filter(ImageFilter.GaussianBlur(b)), np.float32) / 255 * .8
    heart = np.asarray(im.filter(ImageFilter.MinFilter(5)).filter(ImageFilter.GaussianBlur(1.4)), np.float32) / 255; return pic(out + a * .9 + heart.max(-1, keepdims=True) * .5)
def sign(d):
    for x, y, c in ((150, 190, YELLOW), (362, 190, PURPLE), (256, 140, (255, 100, 120))): d.ellipse((x - 72, y - 82, x + 72, y + 84), outline=c, width=14); d.arc((x - 44, y - 54, x + 10, y + 10), 170, 270, fill=c, width=10); d.line([(x, y + 92), (256, 440)], fill=(255, 240, 200), width=8)
def arrow(d): [d.line([(70 + i * 140, 90), (180 + i * 140, 256), (70 + i * 140, 422)], fill=(255, 226, 120), width=44, joint='curve') for i in range(3)]
white = np.ones((N, N, 3)); lamp = pic(mix(white * (1, .90, .72), (1, 1, 1), step(.5, 0, np.hypot(X - .5, Y - .5))))
W1, W2 = view(1), view(2); half = lambda im, c, r: im.crop((c * 256, r * 256, c * 256 + 256, r * 256 + 256))
E = [half(W1, 0, 0), half(W1, 1, 0), half(W2, 0, 0), half(W2, 1, 0), half(W1, 0, 1), half(W1, 1, 1), half(W2, 0, 1), half(W2, 1, 1), draw(sign), draw(arrow), lamp, pic(white)] + [pic(white)] * 4
save(E, 'lobby_glow', 256, 88)
