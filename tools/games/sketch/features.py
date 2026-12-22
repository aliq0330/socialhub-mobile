"""Turns a drawing into 264 numbers: how much line runs in which direction in each cell of an 8 x 8 grid, and its proportions.
The same arithmetic is in src/features/games/games/sketch/view/recognise.ts (a test compares both)."""
import numpy as np

N, O = 8, 4
SIZE = N * N * O + 8


def features(strokes):
    pts = [np.stack([np.asarray(s[0], float), np.asarray(s[1], float)], 1) for s in strokes if len(s[0]) > 0]
    out = np.zeros(SIZE, np.float32)
    if not pts:
        return out
    allp = np.concatenate(pts)
    lo, hi = allp.min(0), allp.max(0)
    size = max((hi - lo).max(), 1e-6)
    mid = (lo + hi) / 2
    a = np.concatenate([p[:-1] for p in pts]) if any(len(p) > 1 for p in pts) else np.zeros((0, 2))
    b = np.concatenate([p[1:] for p in pts]) if len(a) else a
    total = 0.0
    if len(a):
        a = (a - mid) / size + 0.5
        b = (b - mid) / size + 0.5
        d = b - a
        length = np.hypot(d[:, 0], d[:, 1])
        k = np.maximum(1, np.ceil(length * 32)).astype(int)
        i = np.repeat(np.arange(len(a)), k)
        first = np.cumsum(k) - k
        t = (np.arange(k.sum()) - first[i] + 0.5) / k[i]
        w = (length / k)[i]
        p = a[i] + d[i] * t[:, None]
        ang = np.mod(np.arctan2(d[:, 1], d[:, 0]), np.pi)[i] / np.pi * O
        g = np.clip(p * N - 0.5, 0, N - 1.0001)
        c = np.floor(g).astype(int)
        f = g - c
        o0 = np.floor(ang).astype(int) % O
        fo = ang - np.floor(ang)
        grid = np.zeros((N, N, O))
        for dx in (0, 1):
            for dy in (0, 1):
                for do in (0, 1):
                    v = w * (f[:, 0] if dx else 1 - f[:, 0]) * (f[:, 1] if dy else 1 - f[:, 1]) * (fo if do else 1 - fo)
                    np.add.at(grid, (np.minimum(c[:, 1] + dy, N - 1), np.minimum(c[:, 0] + dx, N - 1), (o0 + do) % O), v)
        total = float(length.sum())
        g2 = np.sqrt(grid.reshape(-1))
        out[: N * N * O] = g2 / max(np.linalg.norm(g2), 1e-6) * 4
    span = (hi - lo) / size
    n = len(pts)
    out[N * N * O:] = [span[0], span[1], min(n, 12) / 6, min(total, 16) / 8, 1.0 if n == 1 else 0.0, 1.0 if n > 5 else 0.0, min(total / n, 6) / 3, 1.0]
    return out
