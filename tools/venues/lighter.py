"""Saves the bigger model pictures once more with a little less quality, for models whose sources are not at hand: python -I lighter.py <models dir> <quality> [model ...]
A picture is only replaced when it becomes at least a tenth smaller, so running it again changes nothing. Used once, 2026-12-27, to keep all venues under 60 MB (RULES.md K.2)."""
import io, os, sys
from PIL import Image

d, q, *names = sys.argv[1:]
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
    im.save(b, 'JPEG', quality=int(q), optimize=True, subsampling=1 if f.endswith('_c.jpg') else 0)
    if b.tell() < os.path.getsize(p) * .9:
        saved += os.path.getsize(p) - b.tell()
        open(p, 'wb').write(b.getvalue())
print('saved KB', saved // 1024)
