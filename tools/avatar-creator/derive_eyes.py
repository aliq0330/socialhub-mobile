"""Derive the hazel and amber iris pictures from the baked MakeHuman (CC0) eye textures.

MakeHuman ships no hazel or amber eyes. Both are made here from its own pictures, so they keep the same iris detail, layout
and licence (CC0, derived work recorded in assets/characters/THIRD_PARTY.md):
  hazel = green outer iris with a light brown ring around the pupil (radial blend of eyes_green and eyes_brownlight)
  amber = eyes_brownlight turned golden (hue moved to ~34 degrees, more saturation and light)
The iris is found as the pixels that differ between the blue and the brown picture; the two irises are told apart by side.
Writes eyes_hazel.png and eyes_amber.png next to the others and adds them to manifest.json `variants.eyes`.

Run from the repository root:  python3 tools/avatar-creator/derive_eyes.py
Then regenerate the asset table:  python3 tools/avatar-creator/gen_assets_ts.py
"""
import colorsys
import json
import os

import numpy as np
from PIL import Image

ROOT = os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'avatar-creator')


def load(path):
    return np.asarray(Image.open(path).convert('RGBA')).astype(np.float32) / 255.0


def iris_mask(tex_dir):
    blue = load(os.path.join(tex_dir, 'eyes_blue.png'))
    brown = load(os.path.join(tex_dir, 'eyes_brown.png'))
    return np.abs(blue[..., :3] - brown[..., :3]).sum(-1) > 30 / 255.0


def radial(mask):
    """Normalised distance from each iris centre (0 at the pupil centre, 1 at the iris edge); irises split by x > y."""
    h, w = mask.shape
    yy, xx = np.mgrid[0:h, 0:w]
    out = np.full(mask.shape, 9.0, dtype=np.float32)
    for side in (xx > yy, xx <= yy):
        m = mask & side
        if not m.any():
            continue
        cy, cx = yy[m].mean(), xx[m].mean()
        d = np.hypot(yy - cy, xx - cx)
        radius = np.percentile(d[m], 97)
        out = np.where(side, d / radius, out)
    return out


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def to_golden(rgb):
    flat = rgb.reshape(-1, 3)
    res = np.empty_like(flat)
    for i, (r, g, b) in enumerate(flat):
        h, s, v = colorsys.rgb_to_hsv(r, g, b)
        res[i] = colorsys.hsv_to_rgb(0.095, min(1.0, s * 1.2), min(1.0, v * 1.1 + 0.02))
    return res.reshape(rgb.shape)


def derive(sex):
    tex_dir = os.path.join(ROOT, sex, 'textures')
    mask = iris_mask(tex_dir)
    r = radial(mask)
    iris = smoothstep(1.08, 0.92, r)  # soft iris edge
    green = load(os.path.join(tex_dir, 'eyes_green.png'))
    light = load(os.path.join(tex_dir, 'eyes_brownlight.png'))

    inner = smoothstep(0.62, 0.42, r)[..., None]  # light brown around the pupil
    hazel = green.copy()
    hazel[..., :3] = green[..., :3] * (1 - inner) + light[..., :3] * inner

    amber = light.copy()
    golden = to_golden(light[..., :3])
    k = iris[..., None]
    amber[..., :3] = light[..., :3] * (1 - k) + golden * k

    for name, img in (('hazel', hazel), ('amber', amber)):
        rgba = Image.fromarray((np.clip(img, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA')
        # 256-colour palette like the MakeHuman originals (a third of the size of a full-colour PNG)
        rgba.quantize(256, method=Image.Quantize.FASTOCTREE).save(os.path.join(tex_dir, f'eyes_{name}.png'), optimize=True)

    path = os.path.join(ROOT, sex, 'manifest.json')
    with open(path) as f:
        manifest = json.load(f)
    eyes = manifest['variants']['eyes']
    eyes['hazel'] = 'eyes_hazel.png'
    eyes['amber'] = 'eyes_amber.png'
    with open(path, 'w') as f:
        json.dump(manifest, f, separators=(',', ':'))
    print(sex, 'iris pixels', int(mask.sum()))


if __name__ == '__main__':
    for sex in ('male', 'female'):
        derive(sex)
