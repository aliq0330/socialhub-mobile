"""What stands on the horizon of the natural worlds, worked out from a height map (no photograph has these mountains):

python3 -I tools/racing/build_panorama.py <out dir> <coast|forest|canyon|desert> ...
<world>_land.npy: 520 x 4096 x 4 (light, share covered), rows from 30 degrees above the horizon to 2 below, column 0 looking to -x, turning x -> z.
Each column walks outwards over the height map from the middle of the circuit and keeps what rises above everything nearer.
"""
import sys, math
import numpy as np
from PIL import Image
out = sys.argv[1]; N = 3584; CELL = 5.0
ss = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))

def noise(cells, seed):
    r = np.random.default_rng(seed).random((cells + 3, cells + 3), np.float32)
    return np.asarray(Image.fromarray(r).resize((N, N), Image.BICUBIC, box=(1, 1, cells + 1, cells + 1)))
def fbm(cells, octaves, seed, gain=.5): return sum(noise(min(N, cells * 2 ** k), seed + k) * gain ** k for k in range(octaves)) / sum(gain ** k for k in range(octaves))
def ridged(cells, octaves, seed, gain=.52):
    """Sharp crests, valleys filled: each octave is weaker where the ground is already low (like worn mountains)."""
    s, w, a, t = 0, 1, 1, 0
    for k in range(octaves):
        r = (1 - np.abs(noise(min(N, int(cells * 2.03 ** k)), seed + k) * 2 - 1)) ** 2; s = s + r * a * w; t += a; w = np.clip(r * 1.6, 0, 1); a *= gain
    return s / t
c = (np.arange(N, dtype=np.float32) - N / 2) * CELL; X, Z = np.meshgrid(c, c); R = np.hypot(X, Z); A = np.arctan2(Z, X)
turn = lambda deg: np.abs((np.degrees(A) - deg + 180) % 360 - 180)

def world(k):
    g = noise(900, 77) * .6 + noise(1800, 78) * .4
    if k == 'forest':
        h = (ridged(11, 9, 5) ** 1.35 * 1500 + fbm(26, 6, 40) * 260) * ss(900, 4200, R) * (.55 + .75 * fbm(5, 2, 9)) - 40
        rock = np.array([.30, .30, .31]); low = np.array([.055, .095, .04]) * (.55 + .9 * g)[..., None]
        def colour(sl, y): 
            t = ss(1.25, .8, sl + (g - .5) * .5) * ss(1000, 640, y + g * 160); s = ss(980, 1180, y + (g - .5) * 260) * ss(.95, .6, sl)
            c = rock * (.55 + .8 * g)[..., None]; c = c * (1 - t[..., None]) + low * t[..., None]; return c * (1 - s[..., None]) + np.array([.86, .9, .97]) * s[..., None]
        return h, colour, dict(sun=(.55, .62, .56), light=(3.4, 3.0, 2.4), amb=(.55, .68, .95), haze=(.62, .74, .92), reach=5200)
    if k == 'canyon':
        m = fbm(9, 7, 21) + .22 * ridged(20, 6, 33); st = np.floor(m * 9) / 9 + ss(.55, 1, (m * 9) % 1) / 9
        mesa = ss(.60, .92, st) * 620 + st * 170
        peaks = ridged(8, 9, 60) ** 1.2 * 2300 * ss(3600, 7000, R) * (.4 + .8 * ss(60, 150, turn(-40)))
        h = mesa * ss(700, 1700, R) * ss(9000, 5000, R) + peaks - 60
        def colour(sl, y):
            band = .5 + .5 * np.sin(y * .11 + g * 2.2); b2 = .5 + .5 * np.sin(y * .031 + 1)
            c = np.array([.46, .19, .095]) * (.6 + .6 * g)[..., None] * (1 - band[..., None] * .5) + np.array([.58, .37, .22]) * (band * .55)[..., None] * (.6 + .5 * b2)[..., None]
            f = ss(.5, .3, sl) * ss(560, 260, y); c = c * (1 - .55 * f[..., None]) + np.array([.12, .115, .05]) * (.55 * f)[..., None]
            far = ss(3600, 5200, R)[..., None]; c = c * (1 - far) + np.array([.2, .19, .23]) * (.6 + .8 * g)[..., None] * far
            s = ss(800, 1050, y + (g - .5) * 380) * ss(1.1, .65, sl); return c * (1 - s[..., None]) + np.array([.92, .9, .95]) * s[..., None]
        return h, colour, dict(sun=(-.72, .24, .65), light=(4.6, 2.5, 1.25), amb=(.50, .45, .72), haze=(.95, .55, .45), reach=6800)
    if k == 'desert':
        wind = X * .8 + Z * .6; d = fbm(16, 4, 4); saw = (wind / 330 + d * 5) % 1; dune = np.where(saw < .72, saw / .72, (1 - saw) / .28) ** 1.25
        dunes = (dune * 60 + fbm(7, 3, 12) * 170) * ss(400, 1500, R)
        m = fbm(8, 7, 90); mesa = ss(.60, .665, m) * 330 + ss(.67, .72, m) * 160
        h = dunes + mesa * ss(1700, 2700, R) * (1 + ss(4500, 8000, R) * 1.4) + ridged(9, 8, 14) ** 1.5 * 900 * ss(5200, 8200, R) - 40
        def colour(sl, y):
            sand = np.array([.78, .50, .27]) * (.8 + .35 * g)[..., None]; band = .5 + .5 * np.sin(y * .09 + g * 2)
            rock = np.array([.42, .20, .12]) * (.6 + .7 * g)[..., None] * (1 - .35 * band[..., None]); r = ss(.45, .75, sl + (g - .5) * .2)[..., None]; return sand * (1 - r) + rock * r
        return h, colour, dict(sun=(.55, .26, .79), light=(4.4, 2.8, 1.5), amb=(.55, .52, .66), haze=(1.05, .72, .48), reach=5200)
    west = ss(95, 45, turn(180)); isl = fbm(10, 7, 51)
    h = (ridged(12, 8, 52) ** 1.3 * 700 + isl * 260) * west * ss(700, 2600, R) + ss(.55, .74, isl) * (260 + 500 * ridged(20, 7, 55)) * ss(1700, 2600, R) * ss(9000, 6500, R) * (1 - west) - 22
    def colour(sl, y):
        gr = np.array([.07, .115, .045]) * (.6 + .9 * g)[..., None]; rock = np.array([.40, .35, .29]) * (.6 + .7 * g)[..., None]; r = np.maximum(ss(1.05, 1.5, sl + (g - .5) * .5), ss(16, 6, y))[..., None]; return gr * (1 - r) + rock * r
    return h, colour, dict(sun=(.55, .24, .80), light=(4.0, 2.9, 1.9), amb=(.55, .66, .92), haze=(.98, .80, .66), reach=5600)

for k in sys.argv[2:]:
    h, colour, L = world(k); h = h.astype(np.float32)
    gx = np.gradient(h, CELL, axis=1); gz = np.gradient(h, CELL, axis=0); inv = 1 / np.sqrt(1 + gx * gx + gz * gz); s = np.array(L['sun']); s = s / np.linalg.norm(s)
    lit = np.clip((-gx * s[0] + s[1] - gz * s[2]) * inv, 0, 1); flat = np.hypot(s[0], s[2]); shade = np.zeros_like(h) + 9
    for j in range(1, 46):     # does something towards the sun stand higher than its ray?
        d = 9 * j ** 1.45; dx, dz = int(round(d * s[0] / flat / CELL)), int(round(d * s[2] / flat / CELL)); H = np.roll(h, (-dz, -dx), (0, 1)); shade = np.minimum(shade, (h + d * s[1] / flat - H) / (d * .06 + 2))
    lit *= ss(-1, .6, shade); occ = np.clip(.75 + (h - np.asarray(Image.fromarray(h).resize((N // 32, N // 32), Image.BOX).resize((N, N), Image.BICUBIC))) / 260, .4, 1.15)
    col = colour(np.hypot(gx, gz), h).astype(np.float32) * (np.array(L['light'], np.float32) * lit[..., None] + np.array(L['amb'], np.float32) * (inv * .5 + .5)[..., None] * occ[..., None])
    W, ROWS = 4096, 520; TOP = 30.0; STEP = 32.0 / ROWS
    a = (np.arange(W * 2) + .5) / (W * 2) * 2 * np.pi - np.pi; ca, sa = np.cos(a), np.sin(a); el_of = TOP - (np.arange(ROWS) + .5) * STEP
    far = [380.0]
    while far[-1] < N / 2 * CELL * .98: far.append(far[-1] * 1.0011 + .6)
    far = np.array(far, np.float32); haze = np.array(L['haze'], np.float32); img = np.zeros((ROWS, W * 2, 4), np.float32); highest = -9
    for i in range(W * 2):
        x, z = (ca[i] * far / CELL + N / 2).astype(int).clip(0, N - 1), (sa[i] * far / CELL + N / 2).astype(int).clip(0, N - 1)
        el = np.maximum.accumulate(np.degrees(np.arctan2(h[z, x] - 9, far))); at = np.searchsorted(el, el_of); m = at < len(far); at = at[m]
        f = (1 - np.exp(-(far[at] / L['reach']) ** 1.25))[:, None]; img[m, i, :3] = col[z[at], x[at]] * (1 - f) + haze * f * .92; img[m, i, 3] = 1; highest = max(highest, el[-1])
    img = img.reshape(ROWS, W, 2, 4); al = img[..., 3].mean(2); rgb = (img[..., :3] * img[..., 3:]).sum(2) / np.maximum(img[..., 3:].sum(2), 1e-3)
    np.save(f'{out}/{k}_land.npy', np.concatenate([rgb, al[..., None]], -1).astype(np.float32))
    Image.fromarray((np.clip(rgb * al[..., None] + (1 - al[..., None]) * np.array([.5, .65, .9]), 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)).save(f'{out}/{k}_land.png'); print(k, 'highest', h.max(), 'degrees', highest)
