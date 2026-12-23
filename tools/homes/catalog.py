"""python -I tools/homes/catalog.py     Writes src/features/homes/engine/generated.ts: sizes, slots, seats and lamps of every piece of the catalogue and the mean colour of every surface.
Own pieces come from collection.json (collection.py), the others are models of the 3D venues (venue_items.json; files and licences: assets/venues, ASSET_CREDITS.md)."""
import json, os, struct
import numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '../..')
own = json.load(open(os.path.join(HERE, 'collection.json')))
venue = json.load(open(os.path.join(HERE, 'venue_items.json')))
surfaces = json.load(open(os.path.join(HERE, 'surfaces.json')))
num = lambda v: json.dumps(round(v, 3)) if isinstance(v, float) else json.dumps(v)


def ts(v):
    if isinstance(v, dict):
        return '{ ' + ', '.join(f"{k if k.isidentifier() else repr(k)}: {ts(x)}" for k, x in v.items()) + ' }'
    if isinstance(v, (list, tuple)):
        return '[' + ', '.join(ts(x) for x in v) + ']'
    if isinstance(v, str):
        return "'" + v + "'"
    if isinstance(v, bool):
        return 'true' if v else 'false'
    if isinstance(v, float) and v == int(v):
        return str(int(v))
    return num(v)


out = ['/* Written by tools/homes/catalog.py. Do not edit by hand. */', "import type { Piece } from './catalog.ts';", '', 'export const PIECES: Readonly<Record<string, Piece>> = {']
for k, p in own.items():
    q = {'cat': p['cat'], 'place': p['place'], 'min': p['min'], 'max': p['max'], 'slots': p['slots']}
    q.update({a: p[a] for a in ('seats', 'light', 'act', 'mount', 'screen', 'water', 'top') if a in p})
    q.update({a: True for a in ('step', 'walk') if p.get(a)})
    out.append(f"  '{k}': {ts(q)},")
for k, (cat, more) in venue.items():
    root = more.pop('root', 'venues')
    b = open(os.path.join(ROOT, f'assets/{root}/models/{k}.glb'), 'rb').read()
    j = json.loads(b[20:20 + struct.unpack('<I', b[12:16])[0]])
    node = j['nodes'][0]
    t, s = np.array(node.get('translation', [0, 0, 0])), np.array(node.get('scale', [1, 1, 1]))
    acc = [j['accessors'][p['attributes']['POSITION']] for p in j['meshes'][node['mesh']]['primitives']]
    lo, hi = np.min([a['min'] for a in acc], 0) * s + t, np.max([a['max'] for a in acc], 0) * s + t
    q = {'cat': cat, 'place': more.pop('place', 'floor'), 'min': [round(float(v), 3) for v in lo], 'max': [round(float(v), 3) for v in hi], 'slots': {'tint': ['own', '#ffffff']}, **more, 'pics': root}
    out.append(f"  '{k}': {ts(q)},")
out += ['};', '', '/** Surface: metres per tile and its mean colour (linear light). */', 'export const SURFACES: Readonly<Record<string, readonly [number, readonly [number, number, number]]>> = {']
for k, t in surfaces.items():
    if k[0] == '_':
        continue
    a = np.asarray(Image.open(os.path.join(ROOT, f'assets/homes/surfaces/{k}_c.jpg')).resize((64, 64)), np.float32) / 255
    out.append(f"  {k}: [{ts(float(t['m']))}, {ts([round(float(v), 3) for v in (a ** 2.2).mean((0, 1))])}],")
out += ['};', '']
open(os.path.join(ROOT, 'src/features/homes/engine/generated.ts'), 'w').write('\n'.join(out))
print(len(own), 'own', len(venue), 'venue', len(surfaces), 'surfaces')
