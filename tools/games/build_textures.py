"""Table surfaces of the 3D games: Poly Haven CC0 pictures (assets/games/THIRD_PARTY.md) made small for phones.
Usage: python3 -I tools/games/build_textures.py <folder with <name>_diff.* / <name>_nor.*> assets/games/textures [names to build, default all]"""
import pathlib
import sys

from PIL import Image, ImageOps, ImageStat

SRC, DST = map(pathlib.Path, sys.argv[1:3])
ONLY = sys.argv[3:]
# our name: (source name, size, sizes of the normal map or 0)
WANT = {'walnut': ('walnut_veneer', 1024, 512), 'darkwood': ('dark_wood', 1024, 512), 'velvet': ('velour_velvet', 512, 512), 'oak': ('wood_table_001', 1024, 512),
        'leather': ('brown_leather', 512, 512), 'parquet': ('herringbone_parquet', 1024, 512), 'stool': ('bar_chair_round_01', 512, 0)}


def find(name, kinds):
    for p in sorted(SRC.rglob('*')):
        if p.suffix.lower() in ('.jpg', '.png') and name in p.name and any(k in p.name.lower() for k in kinds):
            return p
    raise SystemExit(f'missing: {name} {kinds}')


DST.mkdir(parents=True, exist_ok=True)
for out, (name, size, nor) in WANT.items():
    if ONLY and out not in ONLY:
        continue
    Image.open(find(name, ('diff', 'col'))).convert('RGB').resize((size, size), Image.LANCZOS).save(DST / f'{out}.jpg', quality=82, optimize=True)
    if nor:
        Image.open(find(name, ('nor',))).convert('RGB').resize((nor, nor), Image.LANCZOS).save(DST / f'{out}_n.jpg', quality=84, optimize=True)
# Cloth and turf without a colour of their own, to be tinted by the game: the light and dark of the picture around a bright middle.
for out, name, size, depth in (('felt', 'velour_velvet', 512, 0.5), ('turf', 'leafy_grass', 512, 0.75)):
    if ONLY and out not in ONLY:
        continue
    g = ImageOps.autocontrast(Image.open(find(name, ('diff', 'col'))).convert('L').resize((size, size), Image.LANCZOS), 1)
    mean = ImageStat.Stat(g).mean[0]
    g.point(lambda v: max(0, min(255, 214 + (v - mean) * depth))).save(DST / f'{out}.jpg', quality=82, optimize=True)
for p in sorted(DST.iterdir()):
    print(p.name, p.stat().st_size // 1024, 'KB')
