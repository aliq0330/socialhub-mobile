"""
Gemideki Hain, step 2: what glows on board, one picture of 4 x 4 fields drawn here: screens, buttons, windows, signs without words.
  python3 -I tools/games/starship/screens.py <python packages> <repository>   ->  assets/games/starship/screens.jpg
"""
import math, random, sys
sys.path.insert(0, sys.argv[1])
from PIL import Image, ImageChops, ImageDraw, ImageFilter
N, PX, S = 4, 256, 3
NAMES = ['radar', 'route', 'graph', 'code', 'body', 'cells', 'power', 'map', 'switches', 'stars', 'warm', 'bars', 'target', 'wave', 'lock', 'plain']
P = PX * S
def field(bg='#04121C'):
    im = Image.new('RGB', (P, P), bg); d = ImageDraw.Draw(im); return im, d
def grid(d, tone, step=24):
    for i in range(0, P, step * S): d.line([(i, 0), (i, P)], fill=tone, width=2); d.line([(0, i), (P, i)], fill=tone, width=2)
def glow(im, r=5, k=1): b = im.filter(ImageFilter.GaussianBlur(r * S)); return ImageChops.screen(im, b if k == 1 else b.point(lambda v: int(v * k)))
R = random.Random(11); C = P // 2
def ring(d, r, w, c, a0=0, a1=360): d.arc([C - r, C - r, C + r, C + r], a0, a1, fill=c, width=w)
def radar():
    im, d = field(); 
    for r in (0.42, .3, .18): ring(d, int(P * r), 4, '#1E8C9C')
    d.line([(C, P * .06), (C, P * .94)], fill='#12586A', width=3); d.line([(P * .06, C), (P * .94, C)], fill='#12586A', width=3)
    for i in range(40): a = math.radians(-90 + i); t = i / 40; d.pieslice([P * .08, P * .08, P * .92, P * .92], -90 + i, -89 + i, fill=(int(10 + 20 * t), int(50 + 120 * t), int(60 + 110 * t)))
    for x, y, r in ((.3, .36, 9), (.66, .6, 7), (.42, .72, 6), (.72, .3, 5)): d.ellipse([P * x - r * S, P * y - r * S, P * x + r * S, P * y + r * S], fill='#FFB03A')
    return glow(im)
def route():
    im, d = field('#050C1E'); 
    for _ in range(90): x, y, r = R.random() * P, R.random() * P, R.choice([1, 1, 2]) * S / 2; d.ellipse([x - r, y - r, x + r, y + r], fill='#8FB4FF')
    for r, c in ((.4, '#2B4E9A'), (.28, '#2B4E9A')): d.ellipse([C - P * r, C - P * r * .55, C + P * r, C + P * r * .55], outline=c, width=4)
    d.ellipse([C - 60, C - 60, C + 60, C + 60], fill='#FFC24A'); d.ellipse([P * .2, P * .36, P * .28, P * .44], fill='#4AC8FF'); d.ellipse([P * .74, P * .58, P * .84, P * .68], fill='#FF7A5C')
    pts = [(P * .24 + (P * .55) * t, P * .4 + P * .23 * t - math.sin(t * math.pi) * P * .22) for t in [i / 30 for i in range(31)]]
    for i in range(0, 30, 2): d.line([pts[i], pts[i + 1]], fill='#9BFFE0', width=8)
    return glow(im)
def graph():
    im, d = field(); grid(d, '#0B2C3A')
    for c, k in (('#35E0C0', 1), ('#FFB03A', 2)): d.line([(P * .06 + P * .88 * i / 40, P * (.5 + .16 * math.sin(i * .35 * k + k) + .1 * math.sin(i * .9 + k)) + (k - 1.5) * P * .2) for i in range(41)], fill=c, width=8, joint='curve')
    return glow(im)
def code():
    im, d = field('#07110C')
    for r in range(9):
        x = P * .08
        while x < P * .86: w = R.randint(12, 60) * S; d.rounded_rectangle([x, P * .08 + r * P * .1, min(P * .92, x + w), P * .125 + r * P * .1], 6, fill=R.choice(['#2FE07A', '#1C8C4C', '#1C8C4C', '#B8FFD0'])); x += w + 8 * S
    return glow(im)
def body():
    im, d = field('#04161A'); grid(d, '#0A3038'); c = '#4CF0D8'
    d.ellipse([C - 46, P * .1, C + 46, P * .1 + 104], outline=c, width=7); d.rounded_rectangle([C - 78, P * .25, C + 78, P * .56], 40, outline=c, width=7)
    for s in (-1, 1): d.line([(C + s * 78, P * .3), (C + s * 130, P * .56)], fill=c, width=8); d.line([(C + s * 36, P * .56), (C + s * 46, P * .9)], fill=c, width=8)
    d.ellipse([C + 6, P * .31, C + 50, P * .31 + 44], fill='#FF5A6E'); d.line([(P * .04, P * .8), (P * .2, P * .8), (P * .24, P * .7), (P * .28, P * .9), (P * .32, P * .8)], fill='#FF5A6E', width=6); return glow(im)
def cells():
    im, d = field('#0C0A1C')
    for r in range(5):
        for q in range(5):
            x, y = P * (.1 + q * .19 + (r % 2) * .05), P * (.12 + r * .18); c = R.choice(['#8A5CFF', '#5C3CC0', '#FF6AD0', '#2E2260']); pts = [(x + math.cos(math.radians(60 * k + 30)) * 58, y + math.sin(math.radians(60 * k + 30)) * 58) for k in range(6)]; d.polygon(pts, outline=c, fill=c if c != '#2E2260' else None)
    return glow(im, 4, .7)
def power():
    im, d = field('#1A0A04')
    for i in range(10): d.arc([P * .1, P * .1, P * .9, P * .9], 140 + i * 26, 160 + i * 26, fill='#FF7A2A' if i < 7 else '#5A2410', width=70)
    d.polygon([(C + 20, P * .3), (C - 60, P * .54), (C - 6, P * .54), (C - 24, P * .72), (C + 60, P * .46), (C + 8, P * .46)], fill='#FFE08A'); return glow(im)
def map_():
    im, d = field('#04141E'); c = '#3FC8FF'
    for x0, y0, x1, y1 in ((4, 2, 11, 7), (1, 7, 7, 17), (4, 17, 11, 22), (14, 0, 24, 7), (14, 17, 24, 23), (9, 9, 15, 15), (17, 9, 22, 15), (24, 9, 28, 15), (26, 2, 32, 7), (26, 17, 32, 22), (30, 7, 36, 17)):
        k = P * .9 / 36; o = P * .05; q = P * .5 - 11.5 * k; d.rounded_rectangle([o + x0 * k + 5, q + y0 * k + 5, o + x1 * k - 5, q + y1 * k - 5], 10, outline=c, width=5, fill='#0A3A52')
    return glow(im)
def switches():
    im, d = field('#14161C')
    for r in range(4):
        for q in range(5): x, y = P * (.1 + q * .18), P * (.1 + r * .22); d.rounded_rectangle([x, y, x + P * .1, y + P * .12], 12, fill=R.choice(['#FF4A4A', '#FFC23A', '#4CE08A', '#3FA8FF', '#2A2F3A', '#2A2F3A']))
    return glow(im, 6)
def stars():
    im, d = field('#02030A')
    for _ in range(170): x, y, r = R.random() * P, R.random() * P, R.choice([1, 1, 1, 2, 3]) * S / 2; d.ellipse([x - r, y - r, x + r, y + r], fill=R.choice(['#FFFFFF', '#BFD4FF', '#FFE2B8']))
    n = Image.new('RGB', (P, P)); e = ImageDraw.Draw(n)
    for _ in range(14): x, y, r = R.random() * P, P * .5 + R.gauss(0, .16) * P, R.randint(50, 150); e.ellipse([x - r, y - r, x + r, y + r], fill=R.choice(['#1A1440', '#0C2A4A', '#301238']))
    return ImageChops.screen(glow(im, 2), n.filter(ImageFilter.GaussianBlur(70)))
def warm():
    im, d = field('#FFE9C4'); return im
def bars():
    im, d = field('#08101E')
    for i in range(9): h = P * (.2 + R.random() * .62); x = P * (.07 + i * .098); d.rounded_rectangle([x, P * .92 - h, x + P * .066, P * .92], 10, fill='#4C8CFF' if i % 3 else '#9BE0FF')
    return glow(im)
def target():
    im, d = field('#180810'); ring(d, int(P * .38), 8, '#FF5A7A'); ring(d, int(P * .22), 8, '#FF5A7A')
    for a in range(4): d.line([(C + math.cos(a * math.pi / 2) * P * .16, C + math.sin(a * math.pi / 2) * P * .16), (C + math.cos(a * math.pi / 2) * P * .46, C + math.sin(a * math.pi / 2) * P * .46)], fill='#FFB0C0', width=8)
    return glow(im)
def wave():
    im, d = field('#0E1204'); grid(d, '#222C0A')
    for k in range(3): d.line([(P * i / 60, C + math.sin(i * .42 + k * .7) * P * .3 * math.sin(i / 60 * math.pi)) for i in range(61)], fill=['#F0E03A', '#8C8420', '#4A4610'][k], width=8 - k * 2, joint='curve')
    return glow(im)
def lock():
    im, d = field('#0A1A12'); d.rounded_rectangle([C - 120, C - 20, C + 120, C + 170], 30, fill='#5CF09A'); d.arc([C - 80, C - 170, C + 80, C + 50], 180, 360, fill='#5CF09A', width=34); d.ellipse([C - 26, C + 40, C + 26, C + 92], fill='#0A1A12'); return glow(im)
def plain(): return field('#FFFFFF')[0]
sheet = Image.new('RGB', (N * PX, N * PX))
for i, n in enumerate(NAMES): sheet.paste(globals()[n if n != 'map' else 'map_']().resize((PX, PX), Image.LANCZOS), (i % N * PX, i // N * PX))
out = f'{sys.argv[2]}/assets/games/starship/screens.jpg'
import os; os.makedirs(os.path.dirname(out), exist_ok=True); sheet.save(out, quality=88, optimize=True, subsampling=0); print(out, os.path.getsize(out) // 1024, 'KB')
