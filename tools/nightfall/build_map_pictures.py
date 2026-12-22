"""
NIGHTFALL: surfaces and sky of a map from Poly Haven pictures (CC0).

  python tools/nightfall/build_map_pictures.py <sources> <map id> assets/nightfall/maps/<map id>      (Python with bpy, numpy, pillow)

<sources>/tex/<asset id>/{c,n}.jpg (1k colour and OpenGL normal) and <sources>/hdri/<asset id>.hdr (4k). Prints the average of every
colour picture (linear light): `mean` in `render/surfaces.ts`. The sky picture runs once around (left edge = east, then south) from
6 degrees under the horizon to 62 above it; the sun of the photograph is turned (and, where it stands lower than the map wants, lifted) to
the map's own sun, and its disc is taken out: the shader draws it.
"""
import math
import os
import sys

import bpy
import numpy as np
from PIL import Image

LOW, HIGH = -6.0, 62.0
# surface: (asset, brightness, saturation, contrast, tint, size of the colour picture)
SETS = {
    'bazaar': {
        'sand': ('sandy_gravel_02', 1.0, 0.75, 1.15, (1, 1, 1), 512),
        'cobble': ('cobblestone_floor_04', 1.0, 0.35, 1.0, (1.06, 0.98, 0.86), 1024),
        'plaster': ('plastered_wall_04', 1.0, 0.6, 1.5, (1, 1, 1), 512),
        'worn': ('worn_plaster_wall', 1.05, 0.9, 0.9, (1.08, 1.0, 0.88), 1024),
        'sandstone': ('sandstone_blocks_05', 1.0, 0.9, 0.95, (1, 1, 1), 1024),
        'bricks': ('white_sandstone_bricks_03', 1.0, 0.85, 1.0, (1.03, 0.97, 0.9), 512),
    },
    'glacier': {
        'snow': ('snow_02', 1.0, 0.8, 0.75, (1, 1, 1), 512),
        'track': ('asphalt_snow', 1.0, 0.8, 0.85, (1, 1, 1), 512),
        'profile': ('box_profile_metal_sheet', 1.0, 0.0, 0.9, (1, 1, 1), 512),
        'rock': ('rock_face', 1.0, 0.3, 1.0, (1, 1, 1), 512),
    },
}
# The sky photograph and how bright it is taken; what stands on the horizon: the hills of another photograph, or `build_mountains.py`.
SKY = {
    'bazaar': ('kloofendal_38d_partly_cloudy_puresky', 1.15, 1.7, ('rogland_sunset', 1.0)),
    'glacier': ('horn-koppe_snow', 1.5, 1.25, ('mountains.png', 0.85)),
}
# Direction to the sun of each map (as in engine/maps): azimuth in turns from east over south, degrees up.
SUN = {'bazaar': (0.3464, 33.0), 'glacier': (0.144, 24.0)}


def lin(a):
    return np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)


def surfaces(src, map_id, out):
    for name, (asset, bright, sat, con, tint, size) in SETS[map_id].items():
        a = np.asarray(Image.open(f'{src}/tex/{asset}/c.jpg').convert('RGB')).astype(np.float32) / 255
        grey = a @ np.array([0.3, 0.6, 0.1], np.float32)
        a = grey[..., None] + (a - grey[..., None]) * sat
        m = a.mean((0, 1))
        a = np.clip((m + (a - m) * con) * bright * np.array(tint), 0, 1)
        im = Image.fromarray((a * 255 + 0.5).astype(np.uint8))
        im.resize((size, size), Image.LANCZOS).save(f'{out}/{name}_c.jpg', quality=82, optimize=True)
        im.resize((256, 256), Image.LANCZOS).save(f'{out}/{name}_c_lo.jpg', quality=82, optimize=True)
        Image.open(f'{src}/tex/{asset}/n.jpg').convert('RGB').resize((512, 512), Image.LANCZOS).save(f'{out}/{name}_n.jpg', quality=86, optimize=True)
        mean = lin(a).mean((0, 1))
        print(f"{map_id} {name:10s} mean {0.3 * mean[0] + 0.6 * mean[1] + 0.1 * mean[2]:.4f}  colour {np.round(mean, 3)}")


W, H = 4096, 768
WANT = HIGH - (np.arange(H) + 0.5) / H * (HIGH - LOW)


def panorama(path, az, up, quiet):
    """The strip of a photographed sphere, turned so that its sun stands at `az`; `up`: height its sun is moved to (None = as it is)."""
    im = bpy.data.images.load(os.path.abspath(path))
    w, h = im.size
    a = np.empty(w * h * 4, np.float32)
    im.pixels.foreach_get(a)
    a = a.reshape(h, w, 4)[::-1, :, :3]
    lum = a.sum(2)
    y, x = np.unravel_index(lum.argmax(), lum.shape)
    sun_up, sun_u = 90 - (y + 0.5) / h * 180, x / w
    print(os.path.basename(path), 'sun', round(sun_up, 2), '->', up)
    if quiet:
        # Take the disc and its star out: near the sun nothing is brighter than the ring around it.
        E, L = np.meshgrid(np.radians(90 - (np.arange(h) + 0.5) / h * 180), (np.arange(w) + 0.5) / w * math.tau, indexing='ij')
        s = math.radians(sun_up)
        dist = np.degrees(np.arccos(np.clip(np.sin(E) * math.sin(s) + np.cos(E) * math.cos(s) * np.cos(L - sun_u * math.tau), -1, 1)))
        ring = np.median(a[(dist > 7) & (dist < 8)], 0)
        k = np.clip((9 - dist) / 6, 0, 1)[..., None]
        a = np.where(dist[..., None] < 9, a * (1 - k) + np.minimum(a, ring * 1.35) * k, a)
    from_el = np.interp(WANT, [-90, 5, up, 90], [-90, 5, sun_up, 90]) if up else WANT
    rows = np.clip((90 - from_el) / 180 * h - 0.5, 0, h - 1.001)
    cols = ((np.arange(W) + 0.5) / W - az + sun_u) % 1 * w - 0.5
    r0, c0 = np.floor(rows).astype(int), np.floor(cols).astype(int)
    fr, fc = (rows - r0)[:, None, None], (cols - c0)[None, :, None]
    g = lambda r, c: a[r][:, c % w]
    return (g(r0, c0) * (1 - fc) + g(r0, c0 + 1) * fc) * (1 - fr) + (g(r0 + 1, c0) * (1 - fc) + g(r0 + 1, c0 + 1) * fc) * fr


def hills(p):
    """1 where the ground of a photograph is: in every column the sky ends where the blue breaks off for good."""
    blue = p[..., 2]
    deg = H / (HIGH - LOW)
    top = int((HIGH - 26) * deg)
    line = np.full(W, H)
    for c in range(W):
        col = blue[:, c]
        run = np.convolve(col, np.ones(int(2.5 * deg)) / int(2.5 * deg), 'full')[:H]
        for y in range(top, H - int(1.2 * deg)):
            if (col[y:y + int(1.2 * deg)] < run[y - 6] * 0.62).mean() > 0.9:
                line[c] = y
                break
    pad = np.pad(line, 4, 'wrap')
    line = np.median(np.stack([pad[k:k + W] for k in range(9)]), 0)
    return np.clip((np.arange(H)[:, None] - line[None] - 3) / 3 + 0.5, 0, 1)


def sky(src, map_id, out, az, up):
    asset, gain, rich, (far, far_gain) = SKY[map_id]
    p = panorama(f'{src}/hdri/{asset}.hdr', az, up, True) * gain
    grey = p @ np.array([0.3, 0.6, 0.1])
    p = np.maximum(0, grey[..., None] + (p - grey[..., None]) * rich)
    if far.endswith('.png'):
        m = np.asarray(Image.open(f'{src}/hdri/{far}').convert('RGBA')).astype(np.float32) / 255
        p = p * (1 - m[..., 3:]) + lin(m[..., :3]) * m[..., 3:] * far_gain
    else:
        q = panorama(f'{src}/hdri/{far}.hdr', az, None, False)
        k = hills(q)[..., None]
        # Its own low sun shone over the ridge: there the hill is only as bright as the rest of its shaded side.
        ground = np.where(k[..., 0] > 0.9, q.sum(2), np.nan)
        x = np.arange(W) / W
        near = np.clip(1.6 - np.abs((x - az + 0.5) % 1 - 0.5) * 360 / 14, 0, 1)[None, :, None]
        most = np.nanmedian(ground[:, np.abs((x - az + 0.5) % 1 - 0.5) < 0.09]) * 1.5
        s = q.sum(2, keepdims=True)
        q = q * (1 - near + near * np.minimum(1, most / np.maximum(s, 1e-4)))
        grey = q.mean(2, keepdims=True)
        q = q * (1 - near * 0.7) + grey * np.array([1.05, 1.0, 0.92]) * near * 0.7
        p = p * (1 - k) + q * k * far_gain
    # Keeps the bright side of the sky from turning flat white; the shader undoes it: x / (1 + x * 0.5), then a square root.
    p = np.sqrt(np.clip(p / (1 + p * 0.5), 0, 1))
    Image.fromarray((p * 255 + 0.5).astype(np.uint8)).save(f'{out}/sky.jpg', quality=84, optimize=True)
    for e in (1, 5, 12, 25, 45, 60):
        v = p[int((HIGH - e) / (HIGH - LOW) * H)] ** 2
        v = v / (1 - v * 0.5)
        print('   ', e, 'degrees', np.round(np.median(v, 0), 3), 'sun side', np.round(v[int(az % 1 * W) % W], 3))


if __name__ == '__main__':
    src, map_id, out = sys.argv[1:4]
    os.makedirs(out, exist_ok=True)
    surfaces(src, map_id, out)
    sky(src, map_id, out, *SUN[map_id])
