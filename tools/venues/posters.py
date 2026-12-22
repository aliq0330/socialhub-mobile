"""Pictures drawn for the venues (no text, no brands): film posters, abstract canvases, court and pitch markings. python posters.py <assets/venues/art>"""
import math, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT = sys.argv[1]
os.makedirs(OUT, exist_ok=True)
K = 3  # drawn larger, then reduced
W, H = 256 * K, 384 * K
hexa = lambda c: tuple(int(c[i:i + 2], 16) for i in (1, 3, 5))


def sky(*stops, w=W, h=H):
    s = [(t, np.array(hexa(c), float)) for t, c in stops]
    y = np.linspace(0, 1, h)
    out = np.zeros((h, 3))
    for (a, ca), (b, cb) in zip(s, s[1:]):
        m = (y >= a) & (y <= b)
        t = ((y[m] - a) / (b - a))[:, None]
        out[m] = ca * (1 - t) + cb * t
    return Image.fromarray(np.repeat(out[:, None], w, 1).astype(np.uint8))


def ridge(d, base, amp, color, seed, w=W, h=H, rough=6):
    r = np.random.default_rng(seed)
    x = np.linspace(0, 1, 200)
    y = sum(r.uniform(.4, 1) / (k + 1) * np.sin(x * (k + 1) * r.uniform(3, 7) + r.uniform(0, 6)) for k in range(rough))
    pts = [(a * w, h * (base - amp * b)) for a, b in zip(x, y)]
    d.polygon(pts + [(w, h), (0, h)], fill=color)


def glow(im, x, y, r, color, k=1.0):
    g = Image.new('L', im.size, 0)
    ImageDraw.Draw(g).ellipse((x - r, y - r, x + r, y + r), fill=int(255 * k))
    g = g.filter(ImageFilter.GaussianBlur(r * .6))
    im.paste(Image.new('RGB', im.size, color), (0, 0), g)


def save(name, im, size=(256, 384), q=82):
    im = im.resize(size, Image.LANCZOS)
    a = np.asarray(im, float) + np.random.default_rng(1).normal(0, 2.5, (size[1], size[0], 1))
    Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save(f'{OUT}/{name}.jpg', quality=q, optimize=True)


# 1 lone boat under a huge moon
im = sky((0, '#071326'), (.55, '#1d4466'), (.62, '#0c2438'), (1, '#040a14'))
glow(im, W * .5, H * .4, W * .42, (120, 170, 200), .5)
d = ImageDraw.Draw(im)
d.ellipse((W * .18, H * .18, W * .82, H * .18 + W * .64), fill='#e9e2c8')
d.polygon([(W * .36, H * .64), (W * .64, H * .64), (W * .58, H * .675), (W * .41, H * .675)], fill='#050a12')
d.polygon([(W * .5, H * .4), (W * .5, H * .635), (W * .6, H * .635)], fill='#0b1a2a')
d.polygon([(W * .49, H * .44), (W * .49, H * .635), (W * .41, H * .635)], fill='#10253a')
for i in range(26):
    y = H * (.69 + .3 * (i / 26) ** 1.2)
    w = W * (.1 + .2 * abs(math.sin(i * 2.1)))
    d.rectangle((W * .5 - w, y, W * .5 + w * .8, y + 2 + i * .25), fill='#c9c3a5' if i % 3 else '#6f8b98')
save('poster1', im)
# 2 desert road into a red sun
im = sky((0, '#2a0f2e'), (.4, '#b5304a'), (.62, '#f39a4a'), (1, '#f6c06a'))
d = ImageDraw.Draw(im)
d.ellipse((W * .2, H * .28, W * .8, H * .28 + W * .6), fill='#ffe2a0')
ridge(d, .6, .05, '#7a2440', 4), ridge(d, .66, .03, '#4a1730', 8)
d.rectangle((0, H * .67, W, H), fill='#2a0e1e')
d.polygon([(W * .49, H * .67), (W * .51, H * .67), (W * .86, H), (W * .14, H)], fill='#120810')
for i in range(8):
    a, b = (i / 8) ** 1.8, ((i + .5) / 8) ** 1.8
    ya, yb = H * (.67 + .33 * a), H * (.67 + .33 * b)
    d.polygon([(W * (.5 - .008 * a - .001), ya), (W * (.5 + .008 * a + .001), ya), (W * (.5 + .012 * b + .001), yb), (W * (.5 - .012 * b - .001), yb)], fill='#f3b45a')
save('poster2', im)
# 3 ringed planet
im = sky((0, '#05060f'), (.6, '#171a3c'), (1, '#3b2a5c'))
d = ImageDraw.Draw(im)
r = np.random.default_rng(2)
for _ in range(260):
    x, y, s = r.uniform(0, W), r.uniform(0, H), r.uniform(.6, 3.2)
    d.ellipse((x - s, y - s, x + s, y + s), fill=tuple([int(r.uniform(120, 255))] * 3))
p = Image.new('RGBA', (W, W), (0, 0, 0, 0))
q = ImageDraw.Draw(p)
for i in range(60):
    t = i / 60
    q.ellipse((W * .25 + t * 40, W * .25 + t * 16, W * .75 + t * 40 - t * 60, W * .75 + t * 16 - t * 60), fill=(int(150 + 90 * t), int(70 + 90 * t), int(90 + 50 * t), 255))
rg = Image.new('RGBA', (W, W), (0, 0, 0, 0))
q = ImageDraw.Draw(rg)
for i in range(14):
    a = W * (.32 + i * .011)
    q.ellipse((W / 2 - a, W / 2 - a * .24, W / 2 + a, W / 2 + a * .24), outline=(240, 200, 170, 210 if i % 4 else 90), width=7)
front = rg.copy()
q = ImageDraw.Draw(front)
q.rectangle((0, 0, W, W / 2), fill=(0, 0, 0, 0))
al = rg.rotate(18, resample=Image.BICUBIC)
im.paste(al, (0, int(H * .1)), al), im.paste(p, (0, int(H * .1)), p)
al = front.rotate(18, resample=Image.BICUBIC)
im.paste(al, (0, int(H * .1)), al)
d = ImageDraw.Draw(im)
ridge(d, .86, .035, '#0a0a18', 5)
d.ellipse((W * .47, H * .79, W * .53, H * .79 + W * .06), fill='#e9e4ff')
d.rectangle((W * .482, H * .82, W * .518, H * .85), fill='#e9e4ff')
save('poster3', im)
# 4 city at night, one lit window
im = sky((0, '#0a1a20'), (.7, '#2b5a5a'), (1, '#e08a4a'))
d = ImageDraw.Draw(im)
r = np.random.default_rng(7)
for layer, c in ((0, '#1b3f42'), (1, '#10282c'), (2, '#07141a')):
    x = -20
    while x < W:
        w = r.uniform(50, 130)
        h = H * r.uniform(.22, .52) * (1 - .18 * layer)
        d.rectangle((x, H - h, x + w, H), fill=c)
        for yy in np.arange(H - h + 24, H, 34):
            for xx in np.arange(x + 12, x + w - 16, 26):
                if r.random() < .16 + .08 * layer:
                    d.rectangle((xx, yy, xx + 11, yy + 17), fill=['#f2c572', '#d99a4a', '#8fb8b0'][int(r.integers(3))])
        x += w + r.uniform(0, 12)
d.ellipse((W * .62, H * .1, W * .84, H * .1 + W * .22), fill='#f2ead0')
save('poster4', im)
# 5 pines and a cabin in the snow
im = sky((0, '#c9d9e6'), (.5, '#eef0ee'), (1, '#ffffff'))
d = ImageDraw.Draw(im)
ridge(d, .5, .09, '#a9bccb', 9), ridge(d, .58, .06, '#7f98ab', 12)
r = np.random.default_rng(4)
for row, c in ((0, '#4f6b7a'), (1, '#2c4552'), (2, '#152832')):
    for i in range(12):
        x, s = r.uniform(0, W), (.55 + row * .35) * r.uniform(.8, 1.2)
        y = H * (.72 + row * .11)
        for t in range(5):
            d.polygon([(x, y - s * (330 - t * 50)), (x - s * (24 + t * 17), y - s * (240 - t * 55)), (x + s * (24 + t * 17), y - s * (240 - t * 55))], fill=c)
d.rectangle((W * .42, H * .8, W * .62, H * .88), fill='#7a2e22')
d.polygon([(W * .39, H * .805), (W * .52, H * .74), (W * .65, H * .805)], fill='#ffffff')
d.rectangle((W * .49, H * .82, W * .55, H * .86), fill='#ffd77a')
save('poster5', im)
# 6 dancer of circles (romance)
im = sky((0, '#f4c9b8'), (1, '#c8566a'))
d = ImageDraw.Draw(im)
for i in range(16):
    a = i * .42
    R = W * (.05 + i * .021)
    x, y = W * .5 + math.cos(a) * i * 9, H * .42 + math.sin(a) * i * 9
    d.ellipse((x - R, y - R, x + R, y + R), outline=['#7a1f3a', '#fff2e4', '#a8324c'][i % 3], width=9)
d.ellipse((W * .44, H * .38, W * .56, H * .38 + W * .12), fill='#7a1f3a')
d.line([(W * .5, H * .62), (W * .5, H * .93)], fill='#5a1730', width=10)
for s in (-1, 1):
    d.ellipse((W * .5 + (0 if s > 0 else -W * .16), H * .74, W * .5 + (W * .16 if s > 0 else 0), H * .74 + W * .08), fill='#5a1730')
save('poster6', im)
# 7..10 abstract canvases: calm blocks and arcs
pal = [['#e9dfcf', '#c96f4a', '#2f4a4a', '#e3b04b', '#8a9a86'], ['#efe9df', '#1f3a5a', '#7fa3b8', '#d9a07a', '#22262e'], ['#ddd3c2', '#6b4a3a', '#b58a5a', '#3a4a3a', '#efe6d6'], ['#f3efe8', '#b03a4a', '#e8a48a', '#4a3a5a', '#d8c9a8']]
for n, c in enumerate(pal):
    r = np.random.default_rng(20 + n)
    im = Image.new('RGB', (W, H), c[0])
    d = ImageDraw.Draw(im)
    for i in range(7):
        x, y, s = r.uniform(.1, .9) * W, r.uniform(.1, .9) * H, r.uniform(.14, .36) * W
        col = c[1 + i % 4]
        k = i % 3
        if k == 0:
            d.pieslice((x - s, y - s, x + s, y + s), r.choice([0, 90, 180, 270]), r.choice([0, 90, 180, 270]) + 180, fill=col)
        elif k == 1:
            d.ellipse((x - s * .6, y - s * .6, x + s * .6, y + s * .6), fill=col)
        else:
            d.rounded_rectangle((x - s * .3, y - s * 1.3, x + s * .3, y + s * 1.3), s * .3, fill=col)
    for i in range(3):
        y = H * r.uniform(.1, .9)
        d.arc((-W * .2, y - W * .7, W * 1.2, y + W * .7), 200, 340, fill=c[4], width=6)
    save(f'canvas{n + 1}', im)
print('drawn', len([f for f in os.listdir(OUT) if f.startswith(('poster', 'canvas'))]))

# the arcade's carpet: glowing confetti on midnight blue; tiles seamlessly
r = np.random.default_rng(3)
im = Image.new('RGB', (1536, 1536), '#14122b')
d = ImageDraw.Draw(im)
neon = ['#e0338f', '#25b8d6', '#f0b429', '#7a4ae0', '#36c98a']
for i in range(64):
    x, y, s, a, c, k = r.uniform(0, 1536), r.uniform(0, 1536), r.uniform(50, 120), r.uniform(0, 6.28), neon[i % 5], i % 4
    for ox in (-1536, 0, 1536):
        for oy in (-1536, 0, 1536):
            X, Y = x + ox, y + oy
            if not (-200 < X < 1736 and -200 < Y < 1736):
                continue
            if k == 0:
                d.line([(X + s * (t - 2) * .5 * math.cos(a) - (18 if t % 2 else -18) * math.sin(a), Y + s * (t - 2) * .5 * math.sin(a) + (18 if t % 2 else -18) * math.cos(a)) for t in range(5)], fill=c, width=9, joint='curve')
            elif k == 1:
                d.polygon([(X + s * .4 * math.cos(a + j * 2.094), Y + s * .4 * math.sin(a + j * 2.094)) for j in range(3)], outline=c, width=8)
            elif k == 2:
                d.ellipse((X - s * .25, Y - s * .25, X + s * .25, Y + s * .25), outline=c, width=8)
            else:
                d.ellipse((X - 9, Y - 9, X + 9, Y + 9), fill=c)
save('../textures/arcadecarpet', im, (512, 512))
# rows of folding seats for the far stands of the stadium: four seats, seen from the front
from PIL import ImageDraw as _D, ImageFilter as _F
im = Image.new('RGB', (1024, 256), '#4a4d52')
d = _D.Draw(im)
for i in range(4):
    x = i * 256
    d.rounded_rectangle((x + 16, 14, x + 240, 262), 46, fill='#dfe3ea')
    d.rounded_rectangle((x + 30, 26, x + 226, 262), 38, fill='#f4f6fa')
    d.rounded_rectangle((x + 92, 60, x + 164, 82), 10, fill='#8d939c')
    for y in (120, 160, 200):
        d.line((x + 44, y, x + 212, y), fill='#d3d8e0', width=5)
im = im.filter(_F.GaussianBlur(1.6))
save('../textures/seatrow', im, (512, 128))
# a mural of falling blocks and small invaders, for the arcade's wall
im = Image.new('RGB', (96, 32), '#171436')
p = im.load()
for x in range(96):
    for y in range(32):
        p[x, y] = tuple(int(v) for v in np.array([23, 20, 54]) * (1 + .9 * y / 32))
sprites = ['00100100 00111100 01011010 11111111 10111101 10100101 00011000', '0011110 0111111 1110000 1100000 1110000 0111111 0011110', '0011100 0111110 1101011 1111111 1111111 1111111 1010101']
for i, (sx, sy, k, c) in enumerate([(6, 5, 0, '#e0338f'), (20, 14, 0, '#25b8d6'), (34, 5, 0, '#36c98a'), (50, 12, 1, '#f0b429'), (74, 12, 2, '#e0338f'), (84, 12, 2, '#25b8d6')]):
    for j, row in enumerate(sprites[k].split()):
        for q, b in enumerate(row):
            if b == '1' and sx + q < 96:
                p[sx + q, sy + j] = hexa(c)
for x in range(60, 74, 3):
    p[x, 15] = hexa('#f6e7b0')
h = r.integers(1, 6, 48)
for i in range(48):
    for y in range(h[i]):
        c = np.array(hexa(neon[(i // 2 + y) % 5])) * .7
        for a in (0, 1):
            p[i * 2 + a, 31 - y] = tuple(int(v) for v in c)
save('pixelmural', im.resize((1536, 512), Image.NEAREST), (768, 256))
