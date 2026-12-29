"""Tiling pictures and far views of the venues. python -I surfaces.py <download dir> <assets/venues> <work dir> [texture ...]
With names only those tiling pictures are made (sky:<name> makes one far view). A picture with "bump" also gets <name>_n.jpg: normal (red, green), roughness (blue, its mean moved to one half).
"src": "own" pictures are drawn by own_surfaces.py.
Tiling pictures: colour times ambient occlusion, brightness set to a fixed mean, small JPG. Far views: tone-mapped JPG for the app, the .hdr stays in <work dir> for the bake."""
import json, os, sys
import numpy as np
from PIL import Image

src, out, work, *names = sys.argv[1:]
here = os.path.dirname(os.path.abspath(__file__))
os.makedirs(f'{out}/textures', exist_ok=True)
os.makedirs(f'{out}/skies', exist_ok=True)
total = 0
for name, t in json.load(open(f'{here}/textures.json')).items():
    if name.startswith('_') or t['src'] == 'own' or (names and name not in names):
        continue
    if 'bump' in t:
        n = t['size'] if t['size'] <= 512 else 640
        nm = np.asarray(Image.open(f"{src}/tex/{t['ref']}_n.jpg").convert('RGB').resize((n, n), Image.LANCZOS), float) / 255
        r = np.asarray(Image.open(f"{src}/tex/{t['ref']}_r.jpg").convert('L').resize((n, n), Image.LANCZOS), float) / 255
        xy = np.clip((nm[..., :2] - .5 - (nm[..., :2].mean((0, 1)) - .5)) * t['bump'] + .5, 0, 1)
        im = Image.fromarray((np.dstack([xy, np.clip(r - r.mean() + .5, 0, 1)]) * 255 + .5).astype(np.uint8))
        im.save(f'{out}/textures/{name}_n.jpg', quality=76, optimize=True, subsampling=0)
        total += os.path.getsize(f'{out}/textures/{name}_n.jpg')
    a = np.asarray(Image.open(f"{src}/tex/{t['ref']}_c.jpg").convert('RGB'), float) / 255
    ao = f"{src}/tex/{t['ref']}_a.jpg"
    if os.path.exists(ao):
        o = np.asarray(Image.open(ao).convert('L').resize((a.shape[1], a.shape[0])), float)[..., None] / 255
        a = a * (0.35 + 0.65 * o)
    lum = a @ np.array([.3, .59, .11])
    if 'sat' in t:
        a = lum[..., None] + (a - lum[..., None]) * t['sat']
    a = np.clip(a, 1e-4, 1)
    # brighten with a curve (keeps the dark joints dark) until the mean fits
    lo, hi = .2, 5.0
    for _ in range(30):
        g = (lo + hi) / 2
        m = ((a ** g) @ np.array([.3, .59, .11])).mean()
        lo, hi = (g, hi) if m > t['mean'] else (lo, g)
    if .55 < g < 1.6:
        a = a ** g
    else:
        a = np.clip(a * t['mean'] / lum.mean(), 0, 1)
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).resize((t['size'], t['size']), Image.LANCZOS)
    im.save(f'{out}/textures/{name}.jpg', quality=78, optimize=True)
    total += os.path.getsize(f'{out}/textures/{name}.jpg')
print('textures KB', total // 1024)
far = [n[4:] for n in names if n.startswith('sky:')]
if names and not far:
    raise SystemExit

os.makedirs(f'{out}/art', exist_ok=True)
total = 0
for name, t in json.load(open(f'{here}/art.json')).items():
    if name.startswith('_') or far:
        continue
    im = Image.open(f"{src}/art/{t['id']}.jpg").convert('RGB')
    im.thumbnail((t['size'], t['size']), Image.LANCZOS)
    im.save(f'{out}/art/{name}.jpg', quality=80, optimize=True)
    total += os.path.getsize(f'{out}/art/{name}.jpg')
print('art KB', total // 1024)

import bpy  # reads the .hdr files
total = 0
for name, t in json.load(open(f'{here}/skies.json')).items():
    if name.startswith('_') or (far and name not in far):
        continue
    img = bpy.data.images.load(f"{src}/hdr/{t['ref']}.4k.hdr")
    w, h = img.size
    px = np.array(img.pixels[:], np.float32).reshape(h, w, 4)[::-1, :, :3]
    k = 2.0 ** t['ev']
    band = px[int(h * .3):int(h * .5)]
    key = np.exp(np.log(band.mean(2) + 1e-4).mean())
    x = px * k * (0.42 / key) ** 0.6
    x = x * (1 + x / 16) / (1 + x) * 1.35  # soft shoulder
    if 'sat' in t:
        l = (x @ np.array([.3, .59, .11]))[..., None]
        x = np.maximum(l + (x - l) * t['sat'], 0)
    s = np.clip(x, 0, 1) ** (1 / 2.2)
    a, b = t['band']  # only the rows that can be seen (the ground of the photo is covered by the venue)
    s = s[int(h * a):int(h * b)]
    im = Image.fromarray((s * 255).astype(np.uint8)).resize((t['size'], round(t['size'] / 2 * (b - a))), Image.LANCZOS)
    im.save(f'{out}/skies/{name}.jpg', quality=t.get('q', 76), optimize=True)
    total += os.path.getsize(f'{out}/skies/{name}.jpg')
print('skies KB', total // 1024)
