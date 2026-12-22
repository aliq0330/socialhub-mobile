#!/usr/bin/env python3
"""NIGHTFALL soldier pictures: team colours, small sizes, and the first-person arms' own picture.

    python3 tools/nightfall/build_soldier_textures.py <source folder> assets/nightfall/models/soldiers

Run after build_soldiers.mjs (it writes arms_<side>.json, where each picture patch of the arms moved to).
Reads the pictures inside <id>_rig.glb and <id>_high.glb; writes <id>_c/_n/_m.jpg and arms_<side>_c/_n.jpg.
Team colours: defenders navy, attackers sand and charcoal. Skin and black gear keep their colour. Needs Pillow and numpy.
"""
import io
import json
import struct
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

Image.MAX_IMAGE_PIXELS = None
SRC, DST = Path(sys.argv[1]), Path(sys.argv[2])
TEAM = {"sentinel": "defenders", "visor": "defenders", "balaclava": "attackers", "shemagh": "attackers"}
RAMP = {
    "defenders": [(0.0, (0.02, 0.025, 0.04)), (0.18, (0.09, 0.115, 0.165)), (0.4, (0.2, 0.255, 0.345)), (0.7, (0.46, 0.53, 0.62)), (1.0, (0.85, 0.89, 0.94))],
    "attackers": [(0.0, (0.03, 0.027, 0.024)), (0.12, (0.13, 0.115, 0.1)), (0.3, (0.47, 0.385, 0.27)), (0.5, (0.68, 0.58, 0.43)), (1.0, (0.95, 0.89, 0.78))],
}


def pictures(path):
    d = path.read_bytes()
    n = struct.unpack("<I", d[12:16])[0]
    j = json.loads(d[20 : 20 + n])
    b = d[28 + n :]
    m = j["materials"][0]

    def get(t):
        v = j["bufferViews"][j["images"][j["textures"][t]["source"]]["bufferView"]]
        at = v.get("byteOffset", 0)
        return Image.open(io.BytesIO(b[at : at + v["byteLength"]])).convert("RGB")

    p = m["pbrMetallicRoughness"]
    return get(p["baseColorTexture"]["index"]), get(m["normalTexture"]["index"]), get(p["metallicRoughnessTexture"]["index"])


def fill(img, mask):
    """Grows the painted patches into the empty background, so small mip levels do not pull black into the seams."""
    a = np.asarray(img, np.float32) * mask[..., None]
    w = mask.astype(np.float32)
    levels = [(a, w)]
    while levels[-1][0].shape[0] > 4:
        a, w = levels[-1]
        a = a.reshape(a.shape[0] // 2, 2, a.shape[1] // 2, 2, 3).sum((1, 3))
        w = w.reshape(w.shape[0] // 2, 2, w.shape[1] // 2, 2).sum((1, 3))
        levels.append((a, w))
    out = levels[-1][0] / np.maximum(levels[-1][1], 1e-6)[..., None]
    for a, w in reversed(levels[:-1]):
        up = out.repeat(2, 0).repeat(2, 1)
        here = a / np.maximum(w, 1e-6)[..., None]
        k = np.minimum(1, w)[..., None]
        out = here * k + up * (1 - k)
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8))


def tint(img, team, pale=False):
    """`pale`: a wider skin range (the visor soldier's fair face); the others would let brown camouflage through."""
    a = np.asarray(img, np.float32) / 255
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    skin = np.clip((r - b - (0.12 if pale else 0.19)) * 10, 0, 1) * np.clip((r - (0.44 if pale else 0.5)) * 8, 0, 1) * np.clip((r - g - (0.045 if pale else 0.1)) * 18, 0, 1)
    skin = np.asarray(Image.fromarray((skin * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(3)), np.float32) / 255
    lum = a @ np.array([0.3, 0.59, 0.11], np.float32)
    xs = [x for x, _ in RAMP[team]]
    ramp = np.stack([np.interp(lum, xs, [c[k] for _, c in RAMP[team]]) for k in range(3)], -1)
    # A little of the original hue stays, so camouflage and straps still differ from each other.
    hue = a / np.maximum(lum, 0.02)[..., None]
    mixed = ramp * (1 + (hue - 1) * (0.25 if team == "defenders" else 0.45))
    k = skin[..., None]
    warm = np.clip(a * np.array([1.0, 0.97, 0.95]), 0, 1)
    return Image.fromarray((np.clip(mixed * (1 - k) + warm * k, 0, 1) * 255).astype(np.uint8))


def save(img, name, size, q):
    img.resize((size, size), Image.LANCZOS).save(DST / name, quality=q, optimize=True, progressive=False)
    print(name, size, (DST / name).stat().st_size // 1024, "KB")


for sid, team in TEAM.items():
    c, n, m = pictures(SRC / f"{sid}_rig.glb")
    c, n = c.resize((2048, 2048), Image.LANCZOS), n.resize((2048, 2048), Image.LANCZOS)
    mask = np.asarray(c).max(-1) > 6
    save(fill(tint(c, team, sid in ("visor", "shemagh", "balaclava")), mask), f"{sid}_c.jpg", 1024, 86)
    save(fill(n, mask), f"{sid}_n.jpg", 1024, 82)
    save(m, f"{sid}_m.jpg", 512, 82)

for side in ("defenders", "attackers"):
    info = json.loads((SRC / f"arms_{side}.json").read_text())
    c, n, _ = pictures(SRC / f"{info['source']}_high.glb")
    c = tint(c, side, True)
    size = 2048
    for tag, img, q, out_size in (("c", c, 88, 1024), ("n", n, 84, 1024)):
        out = Image.new("RGB", (size, size), (0, 0, 0))
        mask = np.zeros((size, size), bool)
        W = img.size[0]
        k = info["scale"]
        for x, y, w, h, X, Y in info["patches"]:
            pad = info["pad"] * 0.8
            box = (x - pad / k, y - pad / k, x + w + pad / k, y + h + pad / k)
            px = (round((X - pad) * size), round((Y - pad) * size), round((X + w * k + pad) * size), round((Y + h * k + pad) * size))
            if px[2] <= px[0] or px[3] <= px[1]:
                continue
            piece = img.resize((px[2] - px[0], px[3] - px[1]), Image.BICUBIC, box=tuple(min(W, max(0, v * W)) for v in box))
            out.paste(piece, px[:2])
            mask[px[1] : px[3], px[0] : px[2]] = np.asarray(piece).max(-1) > 6
        save(fill(out, mask), f"arms_{side}_{tag}.jpg", out_size, q)
