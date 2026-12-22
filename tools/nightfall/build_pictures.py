#!/usr/bin/env python3
"""NIGHTFALL painted pictures: baked light, evening sky with the city, windows, wall signs and dirt. All drawn here, no outside source.

    python3 tools/nightfall/build_pictures.py <work folder of bake_light.mts> assets/nightfall/textures
    python3 tools/nightfall/build_pictures.py <work folder of bake_light.mts> assets/nightfall/maps/<map id> light      (only the baked light)

light_lamp.jpg  sqrt(lamp light / 6), six slices in 2 x 3 (engine/lightGrid.ts)     light_sky.jpg  R open sky, G puddles, B moonlight
sky.jpg         R clouds, G city silhouette, B lit city windows (all round, from 4 degrees below to 41 above the horizon)
windows.jpg     8 windows (4 x 2): upper row dark, lower row lit                    decals.jpg     4 x 4 paint and dirt marks (coverage)
grime.jpg       tiling: R blotches, G streaks running down, B fine wear
Needs Pillow and numpy.
"""
import json
import math
import random
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

WORK, DST = Path(sys.argv[1]), Path(sys.argv[2])
rng = np.random.default_rng(7)
random.seed(7)


def save(a, name, q=90, sub=0):
    img = a if isinstance(a, Image.Image) else Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))
    img.save(DST / name, quality=q, subsampling=sub, optimize=True)
    print(name, img.size, (DST / name).stat().st_size // 1024, "KB")


def blur(a, r, wrap=False):
    n = int(r * 3)
    k = np.exp(-0.5 * (np.arange(-n, n + 1) / r) ** 2)
    k /= k.sum()
    p = np.pad(a, n, mode="wrap" if wrap else "edge").astype(np.float32)
    p = np.apply_along_axis(np.convolve, 0, p, k, "valid")
    return np.apply_along_axis(np.convolve, 1, p, k, "valid").astype(np.float32)


def noise(w, h, cells, octaves=5):
    """Tiling value noise, 0..1."""
    out = np.zeros((h, w), np.float32)
    amp = 1.0
    tot = 0.0
    for _ in range(octaves):
        cx, cy = cells
        g = rng.random((cy, cx)).astype(np.float32)
        x = np.arange(w) * cx / w
        y = np.arange(h) * cy / h
        x0, y0 = x.astype(int), y.astype(int)
        fx, fy = x - x0, y - y0
        fx, fy = fx * fx * (3 - 2 * fx), (fy * fy * (3 - 2 * fy))[:, None]
        a, b = g[y0 % cy][:, x0 % cx], g[y0 % cy][:, (x0 + 1) % cx]
        c, d = g[(y0 + 1) % cy][:, x0 % cx], g[(y0 + 1) % cy][:, (x0 + 1) % cx]
        out += amp * ((a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy)
        tot += amp
        amp *= 0.52
        cells = (cx * 2, cy * 2)
    return out / tot


# ---------------------------------------------------------------- baked light
info = json.loads((WORK / "bake.json").read_text())
W, H, N = info["w"], info["h"], info["slices"]
lamp = np.fromfile(WORK / "lamp.f32", np.float32).reshape(N, H, W, 3)
sky = np.fromfile(WORK / "sky.f32", np.float32).reshape(N, H, W)
moon = np.fromfile(WORK / "moon.f32", np.float32).reshape(N, H, W)
solid = np.fromfile(WORK / "solid.u8", np.uint8).reshape(N, H, W).astype(bool)


def grow(a, bad):
    """Fills places inside walls from the nearest free place, so the light does not bleed dark edges."""
    a, bad = a.copy(), bad.copy()
    for _ in range(14):
        if not bad.any():
            break
        s = np.zeros_like(a)
        n = np.zeros(bad.shape, np.float32)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            ok = ~np.roll(bad, (dy, dx), (0, 1))
            s += np.roll(a, (dy, dx), (0, 1)) * (ok[..., None] if a.ndim == 3 else ok)
            n += ok
        hit = bad & (n > 0)
        a[hit] = s[hit] / (n[hit][..., None] if a.ndim == 3 else n[hit])
        bad &= ~hit
    return a


ys, xs = np.mgrid[0:H, 0:W]
px = info["x0"] + (xs + 0.5) * info["cell"]
pz = info["z0"] + (ys + 0.5) * info["cell"]
puddle = np.zeros((H, W), np.float32)
ragged = noise(W, H, (48, 40), 4)
for p in info["puddles"]:
    d = np.hypot((px - p["x"]) / p["rx"], (pz - p["z"]) / p["rz"])
    puddle = np.maximum(puddle, np.clip((1.12 - d - (ragged - 0.5) * 0.9) * 2.2, 0, 1))
# Shallow wet patches besides the named puddles (it does not rain on a map with a sun).
if not info.get("sun"):
    puddle = np.maximum(puddle, 0.62 * np.clip((noise(W, H, (22, 18), 4) - 0.6) * 9, 0, 1))
A = np.zeros((H * 3, W * 2, 3), np.float32)
S = np.zeros((H * 3, W * 2, 3), np.float32)
for s in range(N):
    l = grow(lamp[s], solid[s])
    if info.get("sun"):  # the bounce was worked out every 50 cm
        l = np.stack([blur(l[..., c], 1.6) for c in range(3)], -1)
    # One bounce: the lit ground lights what is around it.
    small = np.stack([blur(l[..., c], 14) for c in range(3)], -1) * (~solid[s])[..., None]
    l = l + small * 0.32
    r, c = s // 2, s % 2
    A[r * H : (r + 1) * H, c * W : (c + 1) * W] = np.sqrt(np.clip(l / 6, 0, 1))
    S[r * H : (r + 1) * H, c * W : (c + 1) * W, 0] = blur(grow(sky[s], solid[s]), 1.2)
    S[r * H : (r + 1) * H, c * W : (c + 1) * W, 1] = puddle
    S[r * H : (r + 1) * H, c * W : (c + 1) * W, 2] = blur(grow(moon[s], solid[s]), 0.8)
save(A, "light_lamp.jpg", 90)
save(S, "light_sky.jpg", 90)
(DST / "light.json").write_text(json.dumps({"fingerprint": info["fingerprint"], "width": W * 2, "height": H * 3}) + "\n")
if "light" in sys.argv[3:]:
    raise SystemExit

# ---------------------------------------------------------------- sky and city
SW, SH = 2048, 512
UP, DOWN = 41.0, -4.0
row = lambda deg: (UP - deg) / (UP - DOWN) * SH
clouds = noise(SW, SH, (10, 9), 6)
bands = noise(SW, SH, (6, 22), 4)
cl = np.clip((clouds * 0.62 + bands * 0.38 - 0.46) * 3.4, 0, 1)
elev = np.linspace(UP, DOWN, SH)[:, None]
cl *= np.clip((UP - elev) / 12, 0, 1) * np.clip((elev + 1) / 5, 0.25, 1)
city = Image.new("L", (SW, SH), 0)
lights = Image.new("L", (SW, SH), 0)
dc, dl = ImageDraw.Draw(city), ImageDraw.Draw(lights)
# Three rows of buildings: the far ones pale (mist), the near ones solid.
for depth, (count, lo, hi, tone) in enumerate([(120, 5, 17, 95), (90, 3.5, 11, 160), (75, 2.5, 7, 225)]):
    for i in range(count):
        x = (i + random.random() * 0.7) / count * SW
        w = random.uniform(16, 38) * (1.0 if depth else 0.75)
        h = lo + (hi - lo) * random.random() ** 2.4
        top, bot = row(h), SH
        for off in (0, -SW, SW):
            dc.rectangle([x + off, top, x + w + off, bot], fill=tone)
        style = i % 5
        if style == 0:
            dc.rectangle([x + w * 0.25, top - 5, x + w * 0.75, top], fill=tone)
        elif style == 1:
            dc.line([x + w * 0.5, top - 14, x + w * 0.5, top], fill=tone, width=1)
        elif style == 2:
            dc.polygon([(x, top), (x + w, top), (x + w, top - 6)], fill=tone)
        step = 4 if depth else 3
        lit = random.uniform(0.1, 0.4)
        yy = top + 3
        while yy < row(0.3):
            xx = x + 2
            while xx < x + w - 2:
                if random.random() < lit:
                    b = random.choice([110, 160, 220, 255])
                    dl.rectangle([xx, yy, xx + (1 if depth else 0), yy + 1], fill=int(b * (0.5 + depth * 0.25)))
                elif depth:
                    dl.rectangle([xx, yy, xx + 1, yy + 1], fill=0)
                xx += step
            yy += step + 1
# A crane and two chimneys: the works district.
for cx, ch in ((420, 20), (1490, 23)):
    b, t = row(0), row(ch)
    dc.line([cx, b, cx, t], fill=235, width=4)
    dc.line([cx - 46, t + 8, cx + 130, t + 8], fill=235, width=3)
    dc.line([cx, t - 8, cx + 120, t + 7], fill=235, width=1)
    dc.line([cx, t - 8, cx - 44, t + 7], fill=235, width=1)
    dl.ellipse([cx - 2, t - 11, cx + 2, t - 7], fill=255)
for cx, cw, ch in ((980, 15, 19), (1012, 13, 16)):
    dc.polygon([(cx - cw, row(0)), (cx + cw, row(0)), (cx + cw * 0.7, row(ch)), (cx - cw * 0.7, row(ch))], fill=230)
    dl.ellipse([cx - 2, row(ch) + 3, cx + 2, row(ch) + 7], fill=255)
sil = np.asarray(city.filter(ImageFilter.GaussianBlur(0.5)), np.float32) / 255
win = np.asarray(lights.filter(ImageFilter.GaussianBlur(0.45)), np.float32) / 255
save(np.stack([cl, sil, np.clip(win * 1.4, 0, 1)], -1), "sky.jpg", 88)

# ---------------------------------------------------------------- windows
TW, TH = 256, 256
sheet = Image.new("RGB", (TW * 4, TH * 2))


def window(lit, kind):
    im = Image.new("RGB", (TW, TH), (30, 34, 40))
    d = ImageDraw.Draw(im)
    x = np.linspace(0, 1, TW)[None, :]
    y = np.linspace(0, 1, TH)[:, None]
    if lit:
        warm = np.array([[255, 196, 118], [255, 178, 92], [205, 226, 255], [255, 206, 140]][kind], np.float32)
        glow = np.clip(1.12 - 0.75 * y - 0.25 * np.abs(x - 0.45), 0.2, 1.1)
        im = Image.fromarray(np.clip(warm * glow[..., None], 0, 255).astype(np.uint8))
        d = ImageDraw.Draw(im)
        if kind == 0:  # an office: shelves and a lamp
            for k in range(3):
                d.rectangle([20, 118 + k * 40, 120, 124 + k * 40], fill=(96, 62, 34))
                for b in range(9):
                    hh = random.randint(14, 28)
                    d.rectangle([24 + b * 11, 118 + k * 40 - hh, 32 + b * 11, 118 + k * 40], fill=random.choice([(120, 60, 40), (70, 74, 84), (150, 110, 60)]))
            d.polygon([(168, 60), (206, 60), (218, 88), (156, 88)], fill=(255, 238, 196))
            d.line([187, 0, 187, 60], fill=(70, 50, 34), width=3)
        elif kind == 1:  # half closed blinds
            for k in range(0, 150, 11):
                d.rectangle([0, k, TW, k + 7], fill=(168, 112, 60))
        elif kind == 2:  # strip lights in a hall
            for k in (40, 78):
                d.rectangle([18, k, 238, k + 9], fill=(255, 255, 255))
            d.rectangle([0, 170, TW, TH], fill=(96, 108, 124))
            d.rectangle([40, 130, 96, TH], fill=(74, 84, 98))
        else:  # curtains
            for k in range(0, TW, 14):
                s = 0.62 + 0.3 * abs(math.sin(k * 0.21))
                if k < 84 or k > 172:
                    d.rectangle([k, 0, k + 13, TH], fill=tuple(int(c * s) for c in (214, 142, 86)))
    else:
        base = (np.array([26, 34, 46], np.float32) + np.clip(1 - y * 1.3, 0, 1)[..., None] * np.array([34, 48, 66], np.float32)) * (0.9 + 0.2 * (((x + y * 0.4) * 3) % 1 > 0.7))[..., None]
        im = Image.fromarray(np.broadcast_to(np.clip(base, 0, 255), (TH, TW, 3)).astype(np.uint8))
        d = ImageDraw.Draw(im)
        if kind == 1:
            for k in range(0, TH, 13):
                d.rectangle([0, k, TW, k + 8], fill=(56, 60, 66))
        elif kind == 2:  # broken pane
            c = (150, 92)
            pts = [(c[0] + math.cos(a) * r, c[1] + math.sin(a) * r) for a, r in ((k * 0.7, random.uniform(20, 66)) for k in range(9))]
            d.polygon(pts, fill=(5, 6, 9))
            for q in pts:
                d.line([c[0] + (q[0] - c[0]) * 2.1, c[1] + (q[1] - c[1]) * 2.1, *q], fill=(120, 140, 160), width=1)
        elif kind == 3:  # boarded up
            for k in range(5):
                yy = 8 + k * 50
                s = random.uniform(0.8, 1.1)
                d.polygon([(0, yy + random.randint(-6, 6)), (TW, yy + random.randint(-6, 6)), (TW, yy + 42), (0, yy + 42)], fill=tuple(int(c * s) for c in (92, 72, 52)))
                for q in (22, 232):
                    d.ellipse([q - 3, yy + 16, q + 3, yy + 22], fill=(30, 26, 24))
    # Frame, cross bars and the shadow the frame throws on the glass.
    fr = (52, 56, 60) if not lit else (40, 40, 42)
    a = np.asarray(im, np.float32)
    edge = np.clip(np.minimum(np.minimum(x, 1 - x), np.minimum(y, 1 - y)) * 9, 0.35, 1)
    im = Image.fromarray(np.clip(a * edge[..., None], 0, 255).astype(np.uint8))
    d = ImageDraw.Draw(im)
    if kind != 3 or lit:
        d.rectangle([TW // 2 - 5, 0, TW // 2 + 5, TH], fill=fr)
        d.rectangle([0, 84, TW, 92], fill=fr)
    d.rectangle([0, 0, TW - 1, TH - 1], outline=fr, width=13)
    d.line([0, 1, TW, 1], fill=(96, 102, 108), width=2)
    d.rectangle([0, TH - 16, TW, TH], fill=(74, 78, 82))
    return im


for r in range(2):
    for c in range(4):
        sheet.paste(window(r == 1, c), (c * TW, r * TH))
save(sheet, "windows.jpg", 88)

# ---------------------------------------------------------------- paint marks (white = painted)
C = 256
marks = Image.new("L", (C * 4, C * 4), 0)


def cell(i, im, worn=0.45):
    a = np.asarray(im, np.float32) / 255
    n = noise(C, C, (9, 9), 5)
    f = noise(C, C, (40, 40), 3)
    a = a * np.clip((n * 0.7 + f * 0.3 - worn + 0.18) * 7, 0.08, 1)
    a[:4], a[-4:], a[:, :4], a[:, -4:] = 0, 0, 0, 0
    marks.paste(Image.fromarray((a * 255).astype(np.uint8)), (i % 4 * C, i // 4 * C))


def blank():
    im = Image.new("L", (C, C), 0)
    return im, ImageDraw.Draw(im)


def text(s, size, gap=True):
    im, d = blank()
    f = ImageFont.load_default(size)
    b = d.textbbox((0, 0), s, font=f)
    d.text(((C - b[2] - b[0]) / 2, (C - b[3] - b[1]) / 2), s, font=f, fill=255, stroke_width=5, stroke_fill=255)
    if gap:  # stencil bridges
        d.rectangle([C // 2 - 4, 0, C // 2 + 4, C], fill=0)
    return im


for i, s in enumerate(("A", "B")):
    im = text(s, 190)
    ImageDraw.Draw(im).rectangle([14, 14, C - 15, C - 15], outline=255, width=9)
    cell(i, im, 0.38)
cell(2, text("07", 150))
cell(3, text("12", 150))
im, d = blank()  # hazard stripes
for k in range(-C, C * 2, 64):
    d.polygon([(k, 170), (k + 32, 170), (k + 32 + 84, 86), (k + 84, 86)], fill=255)
cell(4, im, 0.36)
im, d = blank()  # arrow
d.polygon([(24, 104), (150, 104), (150, 62), (234, 128), (150, 194), (150, 152), (24, 152)], fill=255)
cell(5, im)
im, d = blank()  # warning triangle
d.polygon([(128, 26), (236, 218), (20, 218)], fill=255)
d.polygon([(128, 66), (204, 200), (52, 200)], fill=0)
d.polygon([(136, 92), (108, 144), (128, 144), (118, 186), (152, 130), (130, 130), (146, 92)], fill=255)
cell(6, im, 0.32)
im, d = blank()  # no entry
d.ellipse([28, 28, 228, 228], fill=255)
d.rectangle([62, 110, 194, 146], fill=0)
cell(7, im, 0.32)


def tag(seed):
    """Sprayed scribble: soft, with drips; no letters of any language."""
    r = random.Random(seed)
    im, d = blank()
    fine = []
    a, b, c = r.uniform(3.2, 4.4), r.uniform(0, 6), r.uniform(26, 40)
    for t in range(420):
        q = t / 420
        fine.append((38 + q * 176 + c * math.sin(q * 6.283 * a + b), 122 + 46 * math.sin(q * 6.283 * a * 1.02 + b + 1.5) + 18 * math.sin(q * 5 + b)))
    for p in fine:
        w = 8
        d.ellipse([p[0] - w, p[1] - w, p[0] + w, p[1] + w], fill=235)
    for k in range(5):
        p = r.choice(fine)
        d.line([p[0], p[1], p[0], min(C - 8, p[1] + r.uniform(24, 70))], fill=200, width=4)
    return im.filter(ImageFilter.GaussianBlur(1.6))


for k in range(3):
    cell(8 + k, tag(20 + k), 0.2)
im, d = blank()  # torn poster
d.polygon([(40, 18), (214, 24), (208, 196), (176, 236), (46, 228)], fill=255)
for k in range(5):
    d.rectangle([64, 60 + k * 30, 64 + random.randint(70, 128), 70 + k * 30], fill=130)
cell(11, im, 0.3)
im, d = blank()  # lane line
d.rectangle([108, 0, 148, C], fill=255)
cell(12, im, 0.42)
im, d = blank()  # drain
d.rounded_rectangle([36, 36, 220, 220], 14, fill=255)
for k in range(7):
    d.rectangle([54, 56 + k * 22, 202, 66 + k * 22], fill=30)
cell(13, im, 0.1)
im, d = blank()  # cracks
r = random.Random(3)
for k in range(7):
    x, y, a = 128.0, 128.0, k * 0.9 + r.random() * 0.4
    for t in range(34):
        a += r.uniform(-0.45, 0.45)
        nx, ny = x + math.cos(a) * 6, y + math.sin(a) * 6
        d.line([x, y, nx, ny], fill=230, width=max(1, 4 - t // 9))
        x, y = nx, ny
cell(14, im, 0.0)
yy, xx = np.mgrid[0:C, 0:C]  # oil stain
dd = np.hypot(xx - 128, yy - 128) / 110 + (noise(C, C, (6, 6), 4) - 0.5) * 0.9
cell(15, Image.fromarray((np.clip((1 - dd) * 2.5, 0, 1) * 255).astype(np.uint8)), 0.0)
save(marks.convert("L"), "decals.jpg", 86)

# ---------------------------------------------------------------- dirt
G = 512
blot = np.clip((noise(G, G, (5, 5), 6) - 0.5) * 2.2 + 0.5, 0, 1)
st = noise(G, G, (64, 3), 4)
st = np.clip((st - 0.48) * 3.2, 0, 1)
wear = noise(G, G, (48, 48), 4)
save(np.stack([blot, st, wear], -1), "grime.jpg", 84)
