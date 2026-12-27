"""Plain t-shirts in more colours: a dyed garment is one flat colour picture; the mesh and the folds (normal map) are those of the original.
python3 tools/free-clothes/dye.py   writes assets/avatars/clothes/<id>_base.jpg (then: node tools/packs.mjs, node tools/avatars/pictures/make.mjs _tee)
A new colour is a line here, a `dyeOf` row in engine/clothes.ts, its id in types.ts, avatarAssets.ts, both languages, starterLook.ts and THIRD_PARTY.md."""
import os
from PIL import Image

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets', 'avatars', 'clothes')
COLOURS = {'green': '#4f8062', 'yellow': '#e6bd52', 'grey': '#9da1a8', 'burgundy': '#7d2b3c'}

for sex in ('female', 'male'):
    for name, colour in COLOURS.items():
        Image.new('RGB', (64, 64), colour).save(os.path.join(OUT, f'{sex}_top_{name}_tee_base.jpg'), quality=95, subsampling=0)
