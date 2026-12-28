"""Saves the bigger model pictures once more with a little less quality, for models whose sources are not at hand: python -I lighter.py <models dir> <quality> [--small] [model ...]
A picture is only replaced when it becomes at least a tenth smaller, so running it again changes nothing. Used 2026-12-27, and 2026-12-28 for the models that only hidden venues show (quality 55, --small), to keep all venues under 60 MB (RULES.md K.2)."""
import io, os, sys
from PIL import Image

small = '--small' in sys.argv
d, q, *names = [a for a in sys.argv[1:] if a != '--small']
saved = 0
for f in sorted(os.listdir(d)):
    p = f'{d}/{f}'
    if not f.endswith(('_c.jpg', '_n.jpg')) or os.path.getsize(p) < 60_000 or (names and f[:-6] not in names):
        continue
    b = io.BytesIO()
    im = Image.open(p)
    # a cut-out picture (grey) holds the edges of leaves: it stays as it is
    if im.mode != 'RGB':
        continue
    # `--small`: bumps wider than 512 become half as wide
    if small and f.endswith('_n.jpg') and im.size[0] > 512:
        im = im.resize((im.size[0] // 2, im.size[1] // 2), Image.LANCZOS)
    im.save(b, 'JPEG', quality=int(q), optimize=True, subsampling=1 if f.endswith('_c.jpg') else 0)
    if b.tell() < os.path.getsize(p) * .9:
        saved += os.path.getsize(p) - b.tell()
        open(p, 'wb').write(b.getvalue())
print('saved KB', saved // 1024)
