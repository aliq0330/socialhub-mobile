"""
Hırsız Polis, the neighbourhood of the game, step 1: one picture for everything built (tiling surfaces, shop windows, house windows, signs, fruit).
  python tools/games/copsrobbers/tiles.py <download folder of fetch.py> <repository> <work folder>
-> <work>/atlas.png (2048), <work>/atlas.json (where what is, average colours), <work>/ground.png, <work>/leaves.png
"""
import json, math, os, random, subprocess, sys, time
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
D, REPO, W = sys.argv[1:4]; os.makedirs(W, exist_ok=True); t0 = time.time(); R = random.Random(5)
S = 2048; A = Image.new('RGB', (S, S), (128, 128, 128)); PAD = 32; IN = 448
to = lambda a: Image.fromarray(np.uint8(np.clip(a, 0, 1) * 255 + .5)); arr = lambda i: np.asarray(i.convert('RGB')).astype(np.float32) / 255
lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4); srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - .055)
info = dict(tiles={}, rects={}, pad=PAD / S, inner=IN / S)
def load(name, n=IN): return arr(Image.open(f'{D}/tex/{name}_d.jpg').resize((n, n), Image.LANCZOS))
def grey(a, mid=.8, contrast=1.0):   # only the relief of a surface, to be coloured by the corner's own tint
    l = (lin(a) @ [.2126, .7152, .0722]); l = l / l.mean(); l = 1 + (l - 1) * contrast; return srgb(np.repeat(np.clip(l * mid * .62, 0, 1)[..., None], 3, 2))
def sharpen(a, k=.6): b = arr(to(a).filter(ImageFilter.GaussianBlur(1.4))); return np.clip(a + (a - b) * k, 0, 1)
def tile(i, name, a, gain=1.0):
    a = srgb(np.clip(lin(sharpen(a)) * gain, 0, 1)); x, y = i % 4 * 512, i // 4 * 512; b = np.pad(a, ((PAD, PAD), (PAD, PAD), (0, 0)), 'wrap'); A.paste(to(b), (x, y)); info['tiles'][name] = dict(i=i, mean=lin(a).mean((0, 1)).tolist())
tile(0, 'plaster', grey(load('painted_plaster_wall'), .95, .85)); tile(1, 'stone', load('rustic_stone_wall'), 1.5); tile(2, 'brick', load('wall_bricks_plaster'), 1.15); tile(3, 'paving', grey(load('rectangular_paving'), .95, .9))
tile(4, 'rooftile', load('clay_roof_tiles_02'), 1.35); tile(5, 'planks', grey(load('oak_wood_planks'), .95, 1.2)); tile(6, 'darkplanks', load('wood_planks_dirt'), .85); tile(7, 'shutter', grey(load('rusted_shutter'), .95, .8)); tile(8, 'concrete', grey(load('concrete_floor_worn_001'), .95, .9))
def slats():   # louvres of a window's shutter, one shutter high and wide (its picture is not repeated)
    n = IN; y = np.arange(n) / n; k = (y * 14) % 1; v = np.clip(.42 + .75 * k - .25 * (k > .93), 0, 1.1)[:, None] * np.ones((1, n)); x = np.arange(n) / n; edge = (x < .13) | (x > .87) | (y[:, None] < .05) | (y[:, None] > .95) | (abs(y[:, None] - .5) < .025)
    v = np.where(edge, .97, v * .92); sh = np.ones_like(v); sh[:, int(.13 * n):int(.16 * n)] *= .7; v = v * sh + np.random.default_rng(3).normal(0, .012, v.shape); return srgb(np.clip(v * .6, 0, 1))[..., None].repeat(3, 2)
tile(9, 'slats', slats())
def rect(name, img, x, y): A.paste(img, (x, y)); w, h = img.size; info['rects'][name] = dict(box=[(x + 1) / S, (y + 1) / S, (x + w - 1) / S, (y + h - 1) / S], mean=lin(arr(img)).mean((0, 1)).tolist())
# ------------------------------------------------------------------ signs, with typefaces of the app
def sign(name, word, x, y, w, h, board, ink, font, size, line=None, spread=0):
    k = 3; im = Image.new('RGB', (w * k, h * k), board); g = ImageDraw.Draw(im); g.rectangle((0, 0, w * k, h * k * .12), fill=tuple(min(255, int(c * 1.25 + 12)) for c in im.getpixel((5, 5)))); g.rectangle((0, h * k * .9, w * k, h * k), fill=tuple(int(c * .6) for c in im.getpixel((5, h * k // 2))))
    if line: g.rounded_rectangle((k * 5, k * 6, w * k - k * 5, h * k - k * 6), k * 7, outline=line, width=k * 2)
    f = ImageFont.truetype(f'{REPO}/assets/fonts/games/{font}.ttf', size * k); b = g.textbbox((0, 0), word, font=f); p = ((w * k - b[2] - b[0]) / 2, (h * k - b[3] - b[1]) / 2)
    g.text((p[0] + k * 1.5, p[1] + k * 2), word, font=f, fill=(0, 0, 0)); g.text(p, word, font=f, fill=ink); rect(name, im.resize((w, h), Image.LANCZOS), x, y)
X, Y = 1024, 1024
sign('s_bakkal', 'BAKKAL', X, Y, 512, 64, '#1F6B49', '#FFF6E0', 'Lobster_400Regular', 46, '#E9D9A6'); sign('s_kuyumcu', 'KUYUMCU', X + 512, Y, 512, 64, '#14203E', '#FFCB4D', 'PlayfairDisplay_800ExtraBold', 42, '#C99A35')
sign('s_kahve', 'KAHVEHANE', X, Y + 64, 512, 64, '#8E2A22', '#FFF1DC', 'Lobster_400Regular', 44, '#F0C98B'); sign('s_banka', 'BANKA', X + 512, Y + 64, 512, 64, '#1C4C7A', '#FFFFFF', 'RussoOne_400Regular', 42, '#9CC4E8')
sign('s_firin', 'FIRIN', X, Y + 128, 512, 64, '#5B351D', '#FFE9BF', 'Lobster_400Regular', 48, '#D9A766'); sign('s_berber', 'BERBER', X + 512, Y + 128, 512, 64, '#F2ECE0', '#C22F2B', 'Lobster_400Regular', 46, '#2E62A8')
sign('s_karakol', 'KARAKOL', X, Y + 192, 512, 64, '#143A78', '#FFFFFF', 'RussoOne_400Regular', 44, '#8FB7F2'); sign('s_hapis', 'HAPİS', X + 512, Y + 192, 256, 64, '#143A78', '#FFFFFF', 'RussoOne_400Regular', 40); sign('s_depo', 'ESKİ DEPO', X + 768, Y + 192, 256, 64, '#3A2A1E', '#F2B632', 'SairaStencilOne_400Regular', 40)
# ------------------------------------------------------------------ windows of homes: 8, 128 x 192
def pane(i):
    k = 4; w, h = 128 * k, 192 * k; lit = i >= 4; y = np.linspace(0, 1, h)[:, None]; x = np.linspace(0, 1, w)[None]
    if lit: base = np.array([1.0, .66, .30]) * (.62 + .45 * np.exp(-((x - .5) ** 2 * 5 + (y - [.35, .55, .3, .45][i - 4]) ** 2 * 6)))[..., None]
    else: base = np.array([.10, .15, .20]) * (1.2 - .5 * y)[..., None] + np.array([.42, .55, .68]) * (np.clip(1 - abs((x * .7 + y - [.55, .8, 1.1, .4][i]) * 5), 0, 1) * .5 + .22 * (1 - y))[..., None]
    im = to(srgb(np.clip(base, 0, 1)) if not lit else np.clip(base, 0, 1)); g = ImageDraw.Draw(im, 'RGBA'); cur = [(244, 236, 220), (232, 214, 190), (214, 190, 200), (200, 214, 208)][i % 4]
    if i % 4 != 2:   # curtains
        for s in (0, 1):
            pts = [(0 if not s else w, 0), ((.42 if not s else .58) * w, 0)] + [((.34 - .14 * math.sin(t * 1.57) if not s else .66 + .14 * math.sin(t * 1.57)) * w, t * h) for t in (.25, .5, .75, 1)] + [(0 if not s else w, h)]; g.polygon(pts, fill=(*[int(c * (.92 if lit else .5)) for c in cur], 255))
            for q in range(7): a = (q + .5) / 7 * .34 * w; a = a if not s else w - a; g.line([(a, 0), (a * (.72 if not s else 1) + (0 if not s else (w - a) * .28), h)], fill=(60, 40, 30, 46), width=k * 2)
    if i in (2, 6):   # a pot on the sill, a blind
        g.rectangle((0, 0, w, h * .3), fill=(*[int(c * (.95 if lit else .55)) for c in (236, 224, 200)], 255)); [g.line([(0, h * .3 * q / 8), (w, h * .3 * q / 8)], fill=(90, 70, 50, 90), width=k) for q in range(9)]
        g.polygon([(w * .4, h * .84), (w * .64, h * .84), (w * .6, h), (w * .44, h)], fill=(150, 78, 48, 255)); [g.ellipse((w * .52 + math.cos(a) * w * .13 * r - w * .05, h * .74 + math.sin(a) * h * .08 * r - h * .035, w * .52 + math.cos(a) * w * .13 * r + w * .05, h * .74 + math.sin(a) * h * .08 * r + h * .035), fill=(52, 92, 44, 255)) for a, r in [(R.random() * 6.3, R.random() * 1.2) for _ in range(26)]]
    im = im.filter(ImageFilter.GaussianBlur(k * .5)); g = ImageDraw.Draw(im, 'RGBA'); g.polygon([(0, 0), (w * .3, 0), (0, h * .28)], fill=(255, 255, 255, 26)); return im.resize((128, 192), Image.LANCZOS)
for i in range(8): rect(f'w{i}', pane(i), 1024 + i * 128, 1536)
# ------------------------------------------------------------------ shop windows and fruit, small renders
os.path.exists(f'{W}/v_bakkal.png') and 'again' not in sys.argv or subprocess.run([sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'windows.py'), W], check=True)
for n, (x, y) in dict(bakkal=(1024, 1280), kuyumcu=(1536, 1280), firin=(0, 1536), kahve=(512, 1536), berber=(0, 1792), banka=(512, 1792)).items(): rect(f'v_{n}', Image.open(f'{W}/v_{n}.png').convert('RGB').resize((512, 256), Image.LANCZOS), x, y)
for i in range(4): rect(f'f{i}', Image.open(f'{W}/f{i}.png').convert('RGB').resize((128, 128), Image.LANCZOS), 1024 + i * 128, 1728)
# ------------------------------------------------------------------ the rest: white, striped pole of the barber, police stripes, gold
rect('white', Image.new('RGB', (64, 64), (255, 255, 255)), 1984, 1984)
im = Image.new('RGB', (512, 1024), 'white'); g = ImageDraw.Draw(im); [g.polygon([(-200, a), (712, a - 460), (712, a - 460 + 110), (-200, a + 110)], fill=c) for i in range(16) for a, c in ((i * 256 - 700, '#C8302B'), (i * 256 - 572, '#2457A6'))]; rect('pole', im.resize((64, 128), Image.LANCZOS), 1856, 1728)
im = Image.new('RGB', (1024, 256), '#F4F6FA'); g = ImageDraw.Draw(im); [g.rectangle((i * 128 + (64 if j else 0), j * 128, i * 128 + 64 + (64 if j else 0), j * 128 + 128), fill='#1E4FA0') for i in range(8) for j in range(2)]; rect('police', im.resize((256, 64), Image.LANCZOS), 1536, 1728)
im = Image.new('RGB', (512, 512), '#8B2E26'); g = ImageDraw.Draw(im); [g.rectangle((m, m, 512 - m, 512 - m), outline=c, width=14) for m, c in ((16, '#E9C27A'), (54, '#2A3E5C'), (92, '#E9C27A'), (140, '#D9864C'))]; [g.polygon([(256, 180 - 0), (330, 256), (256, 332), (182, 256)], fill='#E9C27A') for _ in (0,)]; [g.polygon([(256, 206), (304, 256), (256, 306), (208, 256)], fill='#2A3E5C') for _ in (0,)]; rect('rug', im.resize((128, 128), Image.LANCZOS), 1536, 1856)
def poster(name, x, draw): im = Image.new('RGB', (384, 512), '#EFE3C6'); draw(ImageDraw.Draw(im)); rect(name, im.resize((96, 128), Image.LANCZOS), x, 1856)
fo = lambda n, s: ImageFont.truetype(f'{REPO}/assets/fonts/games/{n}.ttf', s)
def wanted(g):
    g.rectangle((10, 10, 374, 502), outline='#6B4A2A', width=6); g.text((192, 62), 'ARANIYOR', font=fo('AlfaSlabOne_400Regular', 60), fill='#4A2C16', anchor='mm'); g.ellipse((112, 130, 272, 320), fill='#D9A77E'); g.rectangle((104, 188, 280, 240), fill='#1A1A1E'); g.ellipse((138, 198, 172, 230), fill='#FFFFFF'); g.ellipse((212, 198, 246, 230), fill='#FFFFFF'); g.pieslice((104, 104, 280, 280), 180, 360, fill='#1A1A1E'); [g.rectangle((92, 340 + i * 26, 292, 353 + i * 26), fill='#1A1A1E') for i in range(3)]; g.text((192, 455), '100 ALTIN', font=fo('AlfaSlabOne_400Regular', 54), fill='#A5281E', anchor='mm')
def tea(g): g.rectangle((0, 0, 384, 512), fill='#A5281E'); g.text((192, 80), 'ÇAY', font=fo('Lobster_400Regular', 130), fill='#FFF1DC', anchor='mm'); g.polygon([(132, 190), (252, 190), (232, 290), (252, 400), (132, 400), (152, 290)], fill='#C8501E'); g.ellipse((96, 392, 288, 440), fill='#F4F0E6')
poster('p_wanted', 1664, wanted); poster('p_tea', 1760, tea)
L = Image.new('RGBA', (1024, 1024)); [L.paste(Image.open(f'{W}/l{i}.png'), (i % 2 * 512, i // 2 * 512)) for i in range(4)]; L.save(f'{W}/leaves.png'); im = Image.new('RGB', (1536, 576), 'black'); g = ImageDraw.Draw(im); q = 180; f_ = fo('Kalam_700Bold', 120)   # hopscotch in chalk, read from the left
for n, (a, b) in enumerate(((0, 1), (1, 1), (2, .5), (2, 1.5), (3, 1), (4, .5), (4, 1.5), (5, 1))): x, y = 40 + a * q, 18 + b * q; g.rounded_rectangle((x, y, x + q, y + q), 10, outline='white', width=11); g.text((x + q / 2, y + q / 2 - 4), str(n + 1), font=f_, fill='white', anchor='mm')
g.pieslice((40 + 6 * q - 150, 18 + q - 60, 40 + 6 * q + 150, 18 + 2 * q + 60), -90, 90, outline='white', width=11); g.text((40 + 6 * q + 70, 18 + 1.5 * q), '★', font=ImageFont.truetype(f'{REPO}/assets/fonts/games/Kalam_700Bold.ttf', 90), fill='white', anchor='mm') if False else None
n_ = np.random.default_rng(2).random((72, 192)); n_ = np.asarray(Image.fromarray(np.uint8(n_ * 255)).resize((1536, 576), Image.BICUBIC)) / 255; im = Image.fromarray(np.uint8(np.asarray(im) * np.clip(.35 + n_[..., None] * 1.1, 0, 1))); rect('chalk', im.resize((512, 192), Image.LANCZOS), 1024, 1856)
A.save(f'{W}/atlas.png'); json.dump(info, open(f'{W}/atlas.json', 'w'))
g = load('cobblestone_floor_08', 1024); Image.fromarray(np.uint8(np.clip(srgb(np.clip(lin(sharpen(g, .5)) * 1.12, 0, 1)), 0, 1) * 255)).save(f'{W}/ground.png'); print('atlas', round(time.time() - t0), 's')
