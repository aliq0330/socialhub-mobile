"""Packs the trained recogniser and four good drawings per category into assets/games/sketch/{net,doodles}.json.
Usage: python3 -I pack.py <folder with .nd files> <categories> <net.npz> <out folder>"""
import base64, json, os, sys
from multiprocessing import Pool
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from features import features

SRC, CATS, NET, OUT = sys.argv[1:5]
cats = [c for c in open(CATS).read().split('\n') if c]
P = [np.load(NET)[f'arr_{i}'] for i in range(4)]
# 90 characters without quote and backslash: two of them are one point.
ABC = ''.join(chr(c) for c in range(35, 127) if chr(c) not in '\\`')[:90]


def prob(f):
    z = np.maximum(0, f @ P[0] + P[1]) @ P[2] + P[3]
    q = np.exp(z - z.max())
    return q / q.sum()


def pick(k):
    rng = np.random.default_rng(k + 5)
    best = []
    for line in open(f"{SRC}/{cats[k].replace(' ', '_')}.nd").read().split('\n')[:-1]:
        d = json.loads(line)
        s = d['drawing']
        n = sum(len(x[0]) for x in s)
        if not d['recognized'] or len(s) > 16 or not 14 <= n <= 110:
            continue
        q = prob(features(s))[k]
        # Sure to be recognised, and with some detail.
        best.append((q + min(n, 70) / 70 * 0.35 + min(len(s), 6) * 0.02, rng.random(), s))
    best.sort(key=lambda x: -x[0])
    out = []
    for _, _, s in best[:12:3]:
        xs = [v for x in s for v in x[0]]; ys = [v for x in s for v in x[1]]
        size = max(max(xs) - min(xs), max(ys) - min(ys), 1)
        ox, oy = (size - max(xs) + min(xs)) / 2 - min(xs), (size - max(ys) + min(ys)) / 2 - min(ys)
        out.append(' '.join(''.join(ABC[round((a + ox) / size * 89)] + ABC[round((b + oy) / size * 89)] for a, b in zip(*x)) for x in s))
    return out


def pack(w):
    scale = float(np.abs(w).max()) / 127
    return {'scale': scale, 'data': base64.b64encode(np.round(w / scale).astype(np.int8).tobytes()).decode()}


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    with Pool(4) as p:
        art = p.map(pick, range(len(cats)))
    json.dump(dict(zip(cats, art)), open(f'{OUT}/doodles.json', 'w'), separators=(',', ':'), ensure_ascii=False)
    json.dump({'classes': cats, 'hidden': int(P[0].shape[1]), 'w1': pack(P[0]), 'b1': pack(P[1]), 'w2': pack(P[2]), 'b2': pack(P[3])}, open(f'{OUT}/net.json', 'w'), separators=(',', ':'))
    # A few feature vectors for the test that compares the TypeScript arithmetic with this one.
    sample = []
    for c in ('cat', 'house', 'umbrella', 'fish', 'sun'):
        s = json.loads(open(f"{SRC}/{c}.nd").readline())['drawing']
        sample.append({'name': c, 'drawing': s, 'features': [round(float(v), 4) for v in features(s)]})
    json.dump(sample, open(f'{OUT}/sample.json', 'w'), separators=(',', ':'))
    print({c: len(a) for c, a in zip(cats, art) if len(a) < 4})
