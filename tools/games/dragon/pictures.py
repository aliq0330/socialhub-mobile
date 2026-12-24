"""
Ejderha Geçidi: one small picture for everything that burns or shines (docs/DRAGON.md); it repeats without a seam in both directions.
    pip install numpy scipy pillow
    python3 tools/games/dragon/pictures.py     -> assets/games/dragon/heat.jpg
Red: the crust on the lava (0 = open crack, 1 = thick crust). Green: soft clouds (smoke, flames, embers inside the glass). Blue: cracks of breaking glass.
"""
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.spatial import cKDTree

OUT = Path(__file__).resolve().parents[3] / 'assets/games/dragon'
N = 512
rng = np.random.default_rng(3)
Y, X = np.mgrid[0:N, 0:N] / N


def clouds(first, octaves, seed):
    r = np.random.default_rng(seed); out = np.zeros((N, N)); amp = 1.0
    for o in range(octaves):
        g = r.random((first * 2 ** o,) * 2); n = len(g); fx, fy = X * n, Y * n; ix, iy = fx.astype(int), fy.astype(int); u, v = fx - ix, fy - iy; u, v = u * u * (3 - 2 * u), v * v * (3 - 2 * v)
        out += amp * ((g[iy % n, ix % n] * (1 - u) + g[iy % n, (ix + 1) % n] * u) * (1 - v) + (g[(iy + 1) % n, ix % n] * (1 - u) + g[(iy + 1) % n, (ix + 1) % n] * u) * v); amp *= 0.5
    return (out - out.min()) / np.ptp(out)


def edges(points, bend, amount):
    """Distance to the nearest border between two cells."""
    p = np.concatenate([points + (a, b) for a in (-1, 0, 1) for b in (-1, 0, 1)]); q = np.stack([X + (clouds(4, 4, bend) - 0.5) * amount, Y + (clouds(4, 4, bend + 1) - 0.5) * amount], -1).reshape(-1, 2)
    d, i = cKDTree(p).query(q, 2); mid = (p[i[:, 0]] + p[i[:, 1]]) / 2; n = p[i[:, 1]] - p[i[:, 0]]; n /= np.linalg.norm(n, axis=1, keepdims=True); return np.abs(((mid - q) * n).sum(1)).reshape(N, N)


big, small = edges(rng.random((16, 2)), 20, 0.16), edges(rng.random((70, 2)), 30, 0.10)
crust = np.clip(big / 0.055, 0, 1) ** 0.7 * (0.72 + 0.28 * np.clip(small / 0.018, 0, 1)) * (0.72 + 0.42 * clouds(8, 5, 5))
soft = np.clip((clouds(4, 6, 9) - 0.5) * 1.35 + 0.5, 0, 1)
hub = np.concatenate([rng.normal((0.5, 0.5), 0.10, (26, 2)), rng.random((40, 2))]) % 1
glass = np.clip(1 - edges(hub, 40, 0.03) / 0.0052, 0, 1)
Image.fromarray((np.stack([np.clip(crust, 0, 1), soft, glass], -1) * 255 + 0.5).astype(np.uint8)).save(OUT / 'heat.jpg', quality=90, optimize=True, subsampling=0)
print('heat.jpg', (OUT / 'heat.jpg').stat().st_size // 1024, 'KB')
