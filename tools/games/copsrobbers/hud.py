"""
Hırsız Polis, sample pictures, step 3: draws a sketch of the match's buttons and the names of the places on the pictures of street.py.
  python tools/games/copsrobbers/hud.py <work folder> <repository> <folder for the finished pictures>
"""
import json, os, sys
from PIL import Image, ImageDraw, ImageFilter, ImageFont
W, REPO, OUT = sys.argv[1:4]; os.makedirs(OUT, exist_ok=True); S = 2   # pictures are 1688 x 780, a phone of 844 x 390
F = lambda n, s: ImageFont.truetype(f'{REPO}/assets/fonts/games/{n}.ttf', s * S)
BIG, MID, SMALL = F('Oswald_700Bold', 20), F('Oswald_700Bold', 13), F('Oswald_700Bold', 11)
RED, BLUE, GOLD, INK, WHITE = (224, 72, 58), (52, 120, 224), (255, 196, 60), (16, 20, 32), (255, 255, 255)
class Pad:
    def __init__(s, name): s.im = Image.open(f'{W}/{name}.png').convert('RGBA'); s.name = name; s.ov = Image.new('RGBA', s.im.size); s.d = ImageDraw.Draw(s.ov)
    def box(s, x0, y0, x1, y1, c, a=170, r=10, line=None): s.d.rounded_rectangle([v * S for v in (x0, y0, x1, y1)], r * S, (*c, a), (*line, 230) if line else None, 2 * S)
    def text(s, x, y, t, f, c=WHITE, at='mm'): s.d.text((x * S, y * S), t, font=f, fill=(*c, 255), anchor=at)
    def ring(s, x, y, r, c, a=150, line=WHITE, w=2): s.d.ellipse([v * S for v in (x - r, y - r, x + r, y + r)], (*c, a), (*line, 210), w * S)
    def coin(s, x, y, r=6, on=True): s.ring(x, y, r, GOLD if on else INK, 255 if on else 120, (150, 100, 20) if on else (200, 200, 200), 1)
    def save(s): Image.alpha_composite(s.im, s.ov).convert('RGB').save(f'{OUT}/{s.name}.jpg', quality=90, optimize=True); print(s.name)
def match(p, clock, thieves, cops, side, jailed, news):
    p.box(332, 8, 512, 42, INK, 185, 12); p.box(332, 8, 388, 42, RED, 235, 12); p.box(456, 8, 512, 42, BLUE, 235, 12); p.text(360, 24, str(thieves), BIG); p.text(484, 24, str(cops), BIG); p.text(422, 24, clock, BIG)
    p.box(14, 10, 126, 34, RED if side == 'HIRSIZ' else BLUE, 225, 9); p.text(70, 21.5, side + ' TAKIMI', MID)
    p.box(700, 10, 792, 34, INK, 175, 9); p.text(710, 21.5, 'HAPİS', SMALL, at='lm')
    for i in range(4): p.ring(752 + i * 10.5, 22, 3.8, RED if i < jailed else (90, 96, 110), 255, WHITE, 1)
    p.ring(818, 22, 12, INK, 175); [p.box(812, 16.4 + i * 4.6, 824, 18 + i * 4.6, WHITE, 255, 1) for i in range(3)]
    n = p.d.textlength(news, font=MID) / S; p.box(422 - n / 2 - 12, 48, 422 + n / 2 + 12, 70, INK, 165, 9); p.text(422, 58.5, news, MID, GOLD)
    p.ring(96, 300, 52, INK, 70); p.ring(108, 284, 22, WHITE, 190)
def key(p, x, y, r, t, c): p.ring(x, y, r, c, 205); p.text(x, y, t, MID if r > 27 else SMALL)
p = Pad('kovalama'); match(p, '1:24', 7, 5, 'POLİS', 2, 'Kuyumcu soyuldu!'); key(p, 762, 304, 38, 'YAKALA', BLUE); key(p, 686, 334, 25, 'KOŞ', INK); key(p, 700, 266, 22, 'ZIPLA', INK); p.box(664, 366, 708, 371, INK, 190, 2); p.box(664, 366, 694, 371, (110, 220, 130), 255, 2); p.save()
p = Pad('kuyumcu'); match(p, '2:41', 3, 5, 'HIRSIZ', 1, 'Alarm! Polis geliyor'); key(p, 762, 304, 38, 'AL', RED); key(p, 686, 334, 25, 'KOŞ', INK); key(p, 700, 266, 22, 'ZIPLA', INK); p.box(664, 366, 708, 371, INK, 190, 2); p.box(664, 366, 702, 371, (110, 220, 130), 255, 2)
p.box(14, 42, 126, 66, INK, 175, 9); p.text(24, 53.5, 'ÇANTA', SMALL, at='lm'); [p.coin(82 + i * 15, 54, 6, i < 2) for i in range(3)]; p.box(364, 316, 480, 328, INK, 190, 5); p.box(366, 318, 440, 326, GOLD, 255, 4); p.text(422, 341, 'Altın alınıyor', MID); p.save()
for n in ('dam', 'karakol', 'siginak'): Pad(n).save()
p = Pad('ustten'); at = json.load(open(f'{W}/ustten.json')); NAMES = dict(karakol=('KARAKOL', BLUE), hapis=('HAPİS', BLUE), siginak=('SIĞINAK', RED), kuyumcu=('KUYUMCU', GOLD), bakkal=('BAKKAL', GOLD), banka=('BANKA', GOLD), konak=('KONAK', GOLD), pazar=('PAZAR', GOLD), meydan=('MEYDAN', INK), damlar=('DAMDAN DAMA ATLA', INK))
for k, (t, c) in NAMES.items():
    x, y = at[k][0] * 844, (1 - at[k][1]) * 390; n = p.d.textlength(t, font=MID) / S / 2 + 8; X = min(max(x, n + 4), 840 - n); p.d.polygon([v * S for v in (x - 5, y - 9, x + 5, y - 9, x, y - 1)], (*c, 240)); p.box(X - n, y - 31, X + n, y - 9, c, 240, 7); p.text(X, y - 20.5, t, MID, INK if c == GOLD else WHITE)
p.save()
