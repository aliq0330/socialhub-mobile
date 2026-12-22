"""Whole costumes on the bodies: sets.py <clip> <time> <tag> <az,az> [dpr] [regex] writes js_<tag>.json for render.sh."""
from costumes import *
cl, tm, tag, az = sys.argv[1], float(sys.argv[2]), sys.argv[3], [int(x) for x in sys.argv[4].split(',')]; dpr = int(sys.argv[5]) if len(sys.argv) > 5 else 1; pat = sys.argv[6] if len(sys.argv) > 6 else '.'
os.makedirs('o/set', exist_ok=True); J = []
for s, i, tr, en, *w in SETS:
    if re.search(pat, f'{s}_{i}'): J.append(dict(out=f'o/set/{tag}_{s}_{i}.png', sex=s, items=[item(f'g/{s}_{l}_{x}') for l, x in zip(('top', 'bottom', 'shoes', 'hair'), w) if x], cams=[dict(az=z, y=1.0, d=5.0) for z in az], w=230 * dpr, h=420 * dpr, clip=cl, time=tm))
json.dump(J, open(f'js_{tag}.json', 'w'))
