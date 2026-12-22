"""Table surfaces of the 3D games: Poly Haven CC0 pictures (assets/games/THIRD_PARTY.md) made small for phones.
Usage: python3 -I tools/games/build_textures.py <folder with <name>_diff.* / <name>_nor.*> assets/games/textures"""
import pathlib
import sys

from PIL import Image

SRC, DST = map(pathlib.Path, sys.argv[1:3])
# our name: (source name, size, sizes of the normal map or 0)
WANT = {'walnut': ('walnut_veneer', 1024, 512), 'darkwood': ('dark_wood', 1024, 512), 'velvet': ('velour_velvet', 512, 512), 'oak': ('wood_table_001', 1024, 512)}


def find(name, kinds):
    for p in sorted(SRC.rglob('*')):
        if p.suffix.lower() in ('.jpg', '.png') and name in p.name and any(k in p.name.lower() for k in kinds):
            return p
    raise SystemExit(f'missing: {name} {kinds}')


DST.mkdir(parents=True, exist_ok=True)
for out, (name, size, nor) in WANT.items():
    Image.open(find(name, ('diff', 'col'))).convert('RGB').resize((size, size), Image.LANCZOS).save(DST / f'{out}.jpg', quality=82, optimize=True)
    if nor:
        Image.open(find(name, ('nor',))).convert('RGB').resize((nor, nor), Image.LANCZOS).save(DST / f'{out}_n.jpg', quality=84, optimize=True)
for p in sorted(DST.iterdir()):
    print(p.name, p.stat().st_size // 1024, 'KB')
