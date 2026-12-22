"""Neon sign and advert atlas of the racing circuits (our own invented names, Inter font, SIL OFL 1.1): 1024 x 1024.
Left half: 8 wide signs (512 x 128). Right half: 8 upright signs (128 x 512, two rows of 4).
python3 -I tools/racing/build_signs.py <out.jpg>"""
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
F = '/usr/share/fonts/opentype/inter/'
f = lambda n, s: ImageFont.truetype(F + n + '.otf', s)
A = Image.new('RGB', (1024, 1024))
P, C, Y, G, O, W, V = (255, 40, 150), (40, 215, 255), (255, 214, 60), (70, 255, 140), (255, 110, 40), (240, 245, 255), (150, 90, 255)


def neon(size, draw):
    """Draws thin bright tubes and adds their glow."""
    k = 2; im = Image.new('RGB', (size[0] * k, size[1] * k)); draw(ImageDraw.Draw(im), k); im = im.resize(size, Image.LANCZOS)
    a = np.asarray(im, np.float32); g = sum(np.asarray(im.filter(ImageFilter.GaussianBlur(r)), np.float32) * w for r, w in ((3, .8), (9, .9), (20, .7)))
    core = a.max(-1, keepdims=True) / 255; o = a * .75 + 255 * core ** 3 * .35 + g
    return Image.fromarray(np.clip(o, 0, 255).astype(np.uint8))


wide = [('NITRO', P, C, 'InterDisplay-BlackItalic'), ('VELOCE', C, W, 'InterDisplay-ExtraLight'), ('MIDNIGHT', V, P, 'Inter-BoldItalic'), ('APEX//GP', Y, O, 'InterDisplay-BlackItalic'),
        ('KAIRO', G, W, 'Inter-Black'), ('LUMEN', O, Y, 'InterDisplay-Light'), ('ORBIT 24', C, V, 'InterDisplay-Bold'), ('SOCIALHUB', W, P, 'InterDisplay-BlackItalic')]
for i, (t, a, b, font) in enumerate(wide):
    def d(g, k, t=t, a=a, b=b, font=font):
        s = 84 * k
        while f(font, s).getlength(t) > 430 * k: s -= 2
        g.rounded_rectangle((10 * k, 10 * k, 502 * k, 118 * k), 16 * k, outline=b, width=4 * k)
        g.text((256 * k, 64 * k), t, font=f(font, s), fill=a, anchor='mm')
    A.paste(neon((512, 128), d), (0, i * 128))
tall = [('HOTEL', P, W), ('NEON', C, P), ('CLUB', V, C), ('RACE', O, Y), ('SUSHI', Y, P), ('LIVE', G, C), ('DRIFT', W, P), ('BAR', P, C)]
for i, (t, a, b) in enumerate(tall):
    def d(g, k, t=t, a=a, b=b):
        g.rounded_rectangle((12 * k, 12 * k, 116 * k, 500 * k), 18 * k, outline=b, width=4 * k); n = len(t); s = min(96, 440 // n)
        for j, ch in enumerate(t): g.text((64 * k, (256 + (j - (n - 1) / 2) * s * .98) * k), ch, font=f('InterDisplay-Black', int(s * .95) * k), fill=a, anchor='mm')
    A.paste(neon((128, 512), d), (512 + (i % 4) * 128, (i // 4) * 512))
A.save(sys.argv[1], quality=86, optimize=True)
