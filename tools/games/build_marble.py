"""White marble with grey veins, worked out in code and tileable (our own picture): assets/games/textures/marble.jpg"""
import numpy as np
from PIL import Image

N = 1024
rng = np.random.default_rng(11)


def noise(cells):
    """Smooth noise that repeats at the edges."""
    g = rng.random((cells, cells))
    t = np.arange(N) / N * cells
    i, f = t.astype(int), t % 1
    f = f * f * f * (f * (f * 6 - 15) + 10)
    a, b = g[i % cells], g[(i + 1) % cells]
    left = a[:, i % cells] * (1 - f) + a[:, (i + 1) % cells] * f
    right = b[:, i % cells] * (1 - f) + b[:, (i + 1) % cells] * f
    return left * (1 - f[:, None]) + right * f[:, None]


def cloud(start, octaves, fall=0.5):
    out, amp, total = 0, 1.0, 0
    for k in range(octaves):
        out = out + noise(start * 2 ** k) * amp
        total += amp
        amp *= fall
    return out / total


y, x = np.mgrid[0:N, 0:N] / N
warp = cloud(3, 6) * 2.2 + cloud(6, 5) * 0.7
def veins(count, across, thin):
    return np.clip(1 - np.abs(np.sin(np.pi * (count * x + across * y + warp * 1.6))) * thin, 0, 1)
v = veins(2, 1, 11) ** 1.5 * 0.62 * cloud(4, 4) * 1.7 + veins(3, -2, 26) ** 2 * 0.5 * cloud(5, 3) * 1.6 + veins(5, 4, 40) ** 2 * 0.25
haze = (cloud(2, 6) - 0.5) * 0.35
c = np.clip(0.95 - np.clip(v, 0, 1) * 0.52 - np.clip(haze, -0.03, 1), 0, 1)
rgb = np.stack([c ** 1.0, c ** 1.015, c ** 1.045], -1)
Image.fromarray((np.clip(rgb, 0, 1) * 255).astype(np.uint8)).save('assets/games/textures/marble.jpg', quality=86, optimize=True)
