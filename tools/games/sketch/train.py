"""Trains the small drawing recogniser of "Çiz ve Tahmin Et" (matches against the computer, on the phone only).
Data: Google "Quick, Draw!" (CC BY 4.0), the first ~420 KB of each category's simplified .ndjson.
Usage: python3 -I train.py <folder with .nd files> <categories, one per line> <out .npz>"""
import json, os, sys, time
from multiprocessing import Pool
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from features import features, SIZE

SRC, CATS, OUT = sys.argv[1:4]
cats = [c for c in open(CATS).read().split('\n') if c]


def load(k):
    rng = np.random.default_rng(k)
    x, test = [], []
    for i, line in enumerate(open(f"{SRC}/{cats[k].replace(' ', '_')}.nd").read().split('\n')[:-1]):
        d = json.loads(line)
        if not d['recognized']:
            continue
        s = d['drawing']
        if i % 12 == 0:
            test.append(features(s))
            continue
        x.append(features(s))
        # Half finished drawings too: the computer looks while somebody draws.
        if len(s) > 2 and rng.random() < 0.5:
            x.append(features(s[: int(rng.integers(max(1, len(s) // 2), len(s)))]))
    return np.array(x), np.array(test)


if __name__ == '__main__':
    t0 = time.time()
    with Pool(4) as p:
        data = p.map(load, range(len(cats)), chunksize=4)
    X = np.concatenate([d[0] for d in data]); Y = np.concatenate([np.full(len(d[0]), i) for i, d in enumerate(data)])
    XT = np.concatenate([d[1] for d in data]); YT = np.concatenate([np.full(len(d[1]), i) for i, d in enumerate(data)])
    print('samples', X.shape, XT.shape, round(time.time() - t0), 's', flush=True)
    H, C = 112, len(cats)
    rng = np.random.default_rng(1)
    P = [rng.normal(0, np.sqrt(2 / SIZE), (SIZE, H)).astype(np.float32), np.zeros(H, np.float32), rng.normal(0, np.sqrt(1 / H), (H, C)).astype(np.float32), np.zeros(C, np.float32)]
    M = [np.zeros_like(p) for p in P]; V = [np.zeros_like(p) for p in P]
    step, B, E = 0, 512, 14
    total = E * (len(X) // B)
    for e in range(E):
        order = rng.permutation(len(X))
        for i in range(len(X) // B):
            j = order[i * B: (i + 1) * B]
            x, y = X[j], Y[j]
            h = np.maximum(0, x @ P[0] + P[1])
            keep = (rng.random(h.shape) < 0.85).astype(np.float32) / 0.85
            hd = h * keep
            z = hd @ P[2] + P[3]
            z -= z.max(1, keepdims=True)
            q = np.exp(z); q /= q.sum(1, keepdims=True)
            q *= 1; q[np.arange(B), y] -= 1; q /= B
            gh = (q @ P[2].T) * keep * (h > 0)
            G = [x.T @ gh, gh.sum(0), hd.T @ q, q.sum(0)]
            step += 1
            lr = 0.003 * 0.5 * (1 + np.cos(np.pi * step / total)) + 1e-5
            for k in range(4):
                g = G[k] + (1e-5 * P[k] if k % 2 == 0 else 0)
                M[k] = 0.9 * M[k] + 0.1 * g; V[k] = 0.999 * V[k] + 0.001 * g * g
                P[k] -= lr * (M[k] / (1 - 0.9 ** step)) / (np.sqrt(V[k] / (1 - 0.999 ** step)) + 1e-8)
        zt = np.maximum(0, XT @ P[0] + P[1]) @ P[2] + P[3]
        top = np.argsort(-zt, 1)
        print(e, 'top1', round((top[:, 0] == YT).mean(), 3), 'top5', round((top[:, :5] == YT[:, None]).any(1).mean(), 3), round(time.time() - t0), 's', flush=True)
    np.savez(OUT, *P)
