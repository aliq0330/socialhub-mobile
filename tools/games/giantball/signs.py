"""
Dev Top, step 2: everything that glows in the street: neon signs, shop windows, lit rooms, the big screens (docs/GIANTBALL.md). Drawn here, nothing downloaded.
  python tools/games/giantball/signs.py <repository>   ->  assets/games/giantball/signs.jpg (4 x 4 fields; the names are in `street.py`)
The words are ordinary words of a Turkish street (hotel, cinema, tea, grill, books, records, flowers, pharmacy).
"""
import math, random, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
REPO = sys.argv[1]; F = f'{REPO}/assets/fonts/games'; S = 512; R = random.Random(8)
font = lambda name, size: ImageFont.truetype(f'{F}/{name}.ttf', size)
def neon(draw, back=(7, 7, 12), blur=(26, 9), size=(S, S)):
    """`draw(d)` paints on black; a glass tube gets a pale heart and light around it. `size`: the shape the sign has in the street."""
    im = Image.new('RGB', size); draw(ImageDraw.Draw(im)); a = np.asarray(im, np.float32) / 255; out = np.zeros_like(a) + np.array(back) / 255
    for b, k in zip(blur, (.9, .8)): out += np.asarray(im.filter(ImageFilter.GaussianBlur(b)), np.float32) / 255 * k
    heart = np.asarray(im.filter(ImageFilter.MinFilter(5)).filter(ImageFilter.GaussianBlur(1.4)), np.float32) / 255
    out = np.clip(out + a * .9 + heart.max(-1, keepdims=True) * .55, 0, 1); return np.asarray(Image.fromarray((out * 255).astype(np.uint8)).resize((S, S), Image.LANCZOS), np.float32) / 255
def words(text, name, size, color, shape=(800, 460), border=None):
    def go(d):
        lines = text.split('\n'); f = font(name, size); h = size * 1.12; y = shape[1] / 2 - h * (len(lines) - 1) / 2
        for l in lines: d.text((shape[0] / 2, y), l, fill=color, font=f, anchor='mm'); y += h
        if border: d.rounded_rectangle((24, 24, shape[0] - 24, shape[1] - 24), 50, outline=border, width=11)
    return neon(go, size=shape)
def tall(text, name, size, color, border): return words('\n'.join(text), name, size, color, (280, 1120), border)
def arrows():
    def go(d):
        for i in range(3):
            x = 60 + i * 150; d.line([(x, 70), (x + 110, S / 2), (x, S - 70)], fill=(255, 255, 255), width=46, joint='curve')
    return neon(go)
def room(tone, kind):
    """A lit room behind glass: gradient, a lamp, something in it, a curtain."""
    im = Image.new('RGB', (S, S)); px = np.zeros((S, S, 3), np.float32); y = np.linspace(0, 1, S)[:, None]; x = np.linspace(0, 1, S)[None]
    light = np.exp(-(((x - .5) / .5) ** 2 + ((y - .22) / .5) ** 2)); px[:] = (np.array(tone) / 255)[None, None] * (.42 + .75 * light)[..., None]; im = Image.fromarray((np.clip(px, 0, 1) * 255).astype(np.uint8)); d = ImageDraw.Draw(im); dark = tuple(int(c * .22) for c in tone); mid = tuple(int(c * .5) for c in tone)
    if kind == 0: d.rectangle((60, 300, 220, 512), fill=mid); [d.rectangle((66, 306 + i * 50, 214, 344 + i * 50), fill=dark) for i in range(4)]; d.line((340, 0, 340, 110), fill=dark, width=6); d.polygon([(290, 170), (390, 170), (366, 108), (314, 108)], fill=(255, 244, 214))
    if kind == 1: d.ellipse((236, 210, 306, 290), fill=dark); d.rounded_rectangle((206, 286, 338, 540), 50, fill=dark); d.rectangle((380, 330, 470, 512), fill=mid)
    if kind == 2: d.rectangle((90, 210, 330, 350), fill=(180, 225, 255)); d.rectangle((60, 380, 360, 512), fill=dark); d.ellipse((396, 300, 470, 380), fill=dark); d.rounded_rectangle((372, 372, 492, 540), 40, fill=dark)
    if kind == 3: [d.polygon([(i * 64, 0), (i * 64 + 50, 0), (i * 64 + 40, 512), (i * 64 + 10, 512)], fill=mid) for i in range(8)]
    for i in range(6):
        w = 22 - i * 2; d.rectangle((i * 18, 0, i * 18 + w, 512), fill=tuple(int(c * (.55 + .07 * (i % 2))) for c in tone)); d.rectangle((512 - i * 18 - w, 0, 512 - i * 18, 512), fill=tuple(int(c * (.55 + .07 * (i % 2))) for c in tone))
    return np.asarray(im.filter(ImageFilter.GaussianBlur(2.2)), np.float32) / 255
def window(kind):
    """Shop windows: shelves with goods, cakes under lamps, records, flowers."""
    base = [(255, 206, 130), (255, 168, 140), (150, 190, 255), (190, 255, 190)][kind]; px = np.zeros((S, S, 3), np.float32); y = np.linspace(0, 1, S)[:, None]; x = np.linspace(0, 1, S)[None]
    lamp = sum(np.exp(-(((x - c) / .16) ** 2 + ((y - .08) / .55) ** 2)) for c in (.18, .5, .82)); px[:] = (np.array(base) / 255)[None, None] * (.34 + .72 * lamp)[..., None]; im = Image.fromarray((np.clip(px, 0, 1) * 255).astype(np.uint8)); d = ImageDraw.Draw(im); wood = tuple(int(c * .32) for c in base)
    for r in range(3):
        y0 = 190 + r * 112; d.rectangle((0, y0, 512, y0 + 12), fill=wood); q = 14
        while q < 490:
            w, h = R.randint(18, 44), R.randint(34, 84); c = R.choice([(214, 60, 60), (240, 190, 70), (70, 150, 200), (240, 236, 220), (90, 170, 110), (160, 90, 190), (60, 60, 80)])
            if kind == 0: d.rectangle((q, y0 - h, q + w, y0), fill=c)
            elif kind == 1: d.pieslice((q, y0 - w, q + w + 10, y0 + w), 180, 360, fill=c); d.ellipse((q + w * .4, y0 - w - 8, q + w * .4 + 12, y0 - w + 4), fill=(255, 80, 90))
            elif kind == 2: d.ellipse((q, y0 - w - 14, q + w + 14, y0), fill=(24, 24, 32)); d.ellipse((q + w * .36, y0 - w * .7 - 6, q + w * .36 + 14, y0 - w * .7 + 8), fill=c)
            else: d.rectangle((q + 6, y0 - 26, q + w, y0), fill=(150, 90, 60)); [d.ellipse((a, b, a + 24, b + 24), fill=R.choice([c, (90, 170, 80), (255, 150, 190)])) for a, b in [(q + R.randint(-6, w), y0 - 30 - R.randint(6, 40)) for _ in range(4)]]
            q += w + R.randint(10, 22)
    d.rectangle((0, 480, 512, 512), fill=wood); return np.asarray(im.filter(ImageFilter.GaussianBlur(1.2)), np.float32) / 255
def screen():
    y = np.linspace(0, 1, S)[:, None]; x = np.linspace(0, 1, S)[None]; px = np.stack([.95 - .75 * y + 0 * x, .18 + .3 * y + .2 * x, .5 + .5 * x + 0 * y], -1) * .85; im = Image.fromarray((np.clip(px, 0, 1) * 255).astype(np.uint8)); d = ImageDraw.Draw(im)
    for i in range(16): a = i / 16 * math.tau; d.polygon([(256, 256), (256 + 520 * math.cos(a), 256 + 520 * math.sin(a)), (256 + 520 * math.cos(a + .2), 256 + 520 * math.sin(a + .2))], fill=tuple(int(c * 1.12) for c in im.getpixel((256, 300))))
    d.ellipse((116, 96, 396, 376), fill=(255, 255, 255), outline=(20, 16, 44), width=12)
    for a in range(5): t = -math.pi / 2 + a * math.tau / 5; q = [(256 + math.cos(t) * 104 + 36 * math.cos(t + k * math.tau / 5), 236 + math.sin(t) * 104 + 36 * math.sin(t + k * math.tau / 5)) for k in range(5)]; d.polygon(q, fill=(20, 16, 44))
    d.regular_polygon((256, 236, 44), 5, fill=(20, 16, 44)); d.text((256, 440), 'DEV TOP', fill=(255, 255, 255), font=font('Bungee_400Regular', 86), anchor='mm', stroke_width=8, stroke_fill=(20, 16, 44)); return np.asarray(im, np.float32) / 255
fields = [tall('OTEL', 'Bungee_400Regular', 205, (255, 60, 90), (90, 200, 255)), tall('SİNE', 'Limelight_400Regular', 215, (255, 190, 60), (255, 70, 60)), tall('ÇAY', 'Bungee_400Regular', 225, (70, 255, 170), (255, 220, 90)), words('Kitap', 'Pacifico_400Regular', 250, (110, 190, 255)),
          words('Kebap', 'Lobster_400Regular', 270, (255, 120, 50)), words('PLAK', 'Righteous_400Regular', 240, (255, 80, 220)), words('Çiçek', 'Pacifico_400Regular', 245, (120, 255, 130)), words('ECZANE', 'Anton_400Regular', 250, (80, 255, 200)),
          room((255, 196, 116), 0), room((255, 222, 170), 1), room((120, 170, 255), 2), room((255, 160, 110), 3), window(0), window(1), window(2), None]
# the last field: a quarter each of flowers, arrows, the big screen, plain white
last = np.ones((S, S, 3), np.float32); half = lambda a: np.asarray(Image.fromarray((a * 255).astype(np.uint8)).resize((256, 256), Image.LANCZOS), np.float32) / 255
last[:256, :256] = half(screen()); last[:256, 256:] = half(arrows()); last[256:, :256] = half(window(3)); fields[15] = last
sheet = np.concatenate([np.concatenate(fields[i * 4:i * 4 + 4], 1) for i in range(4)], 0)
Image.fromarray((sheet * 255 + .5).astype(np.uint8)).save(f'{REPO}/assets/games/giantball/signs.jpg', quality=88, optimize=True, subsampling=0); print('done')
# the figures of the score, for the boards
row = Image.new('L', (1000, 160)); d = ImageDraw.Draw(row)
for i in range(10): d.text((i * 100 + 50, 82), str(i), fill=255, font=font('Bungee_400Regular', 128), anchor='mm')
row.save(f'{REPO}/assets/games/giantball/digits.jpg', quality=88, optimize=True)
