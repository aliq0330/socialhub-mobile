"""Sky builder, step 1: HDRI panoramas -> sky picture (upper half) and the equirect the reflections are made from.

python3 -I tools/racing/build_sky.py <hdri dir> <out dir> [city coast mountain]   (bpy only reads the .hdr files; then: node tools/racing/build_env.mjs)
<id>_sky.jpg holds sqrt(colour / SCALE); <id>_env.npy is a 1024 x 512 float equirect (row 0 = top) with a plain ground half.
The panorama is turned so that its sun stands where `look.sun` of the circuit is; the printed elevation goes into tracks.ts.
"""
import bpy, sys, math
import numpy as np
from PIL import Image, ImageFilter
D, O = sys.argv[1:3]
SCALE = 3.0
T = {
    'city': ('shanghai_bund', None, .9, (.012, .012, .018)),
    'coast': ('the_sky_is_on_fire', (-.6, -.78), 1.0, (.16, .11, .09)),
    'mountain': ('kloofendal_48d_partly_cloudy_puresky', (.45, .3), 1.0, (.10, .12, .07)),
}
ss = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
for k, (f, sun, gain, ground) in T.items():
    if len(sys.argv) > 3 and k not in sys.argv[3:]: continue
    im = bpy.data.images.load(f'{D}/{f}.hdr'); w, h = im.size
    a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(h, w, 4)[::-1, :, :3].copy()
    up = a[:h // 2].copy(); L = up.mean(-1)
    small = L.reshape(h // 16, 8, w // 8, 8).mean((1, 3)); r, c = np.unravel_index(small.argmax(), small.shape)
    el = 90 - (r + .5) / (h // 8) * 180; az = ((c + .5) / (w // 8) - .5) * 360
    E = (90 - (np.arange(h // 2) + .5) / h * 180)[:, None]                       # elevation of each row
    A = (np.arange(w) + .5) / w * 360 - 180
    if k == 'coast':
        # Houses, trees and the lamp post of the photo are covered with the sky above them, mirrored downwards (no edge to see).
        away = np.abs((A - az + 180) % 360 - 180)[None]
        lim = 3.0 + 13.0 * ss(38, 60, away) + 17 * np.exp(-((A + 97) / 11) ** 2)[None]
        row = np.clip(((90 - lim - 1.5) / 180 * h).astype(int), 0, h // 2 - 1)[0]
        smear = up[row, np.arange(w)]
        blur = np.asarray([np.convolve(np.pad(smear[:, i], 240, 'wrap'), np.hanning(481) / np.hanning(481).sum(), 'same')[240:-240] for i in range(3)]).T
        m = ss(1.5, 0, E - lim)[..., None]; fade = np.clip(E / np.maximum(lim, 1), 0, 1)[..., None]
        warm = blur[None] * (1 - fade) * np.array([1.25, .85, .7]) + blur[None] * fade
        src = np.clip(((90 - (2 * lim + 3 - E)) / 180 * h).astype(int), 0, h // 2 - 1)
        flip = up[src, np.arange(w)[None]]
        fill = flip * (.35 + .65 * fade ** .7) + warm * (.65 - .65 * fade ** .7)
        up = up * (1 - m) + fill * m
        g = up.mean(-1, keepdims=True); up = np.maximum(g + (up - g) * 1.35, 0) * np.array([1.12, .95, .9])
    if sun is not None:
        want = math.degrees(math.atan2(sun[1], sun[0])); up = np.roll(up, int(round((want - az) / 360 * w)), 1)
    if k == 'coast':   # the top of the lamp post
        y0, y1, x0, x1 = 660, 740, 2860, 2960; W2 = np.outer(np.hanning(y1 - y0), np.hanning(x1 - x0))[..., None] ** .35; up[y0:y1, x0:x1] = up[y0:y1, x0:x1] * (1 - W2) + up[y0:y1, x0 - 130:x1 - 130] * W2
    norm = gain * .55 / np.median(up.mean(-1)) if k != 'city' else 1
    up = np.clip(up * norm, 0, 60)
    print(k, 'elevation', round(el, 1), 'norm', round(norm, 3), 'horizon', (up[-60:-8].mean((0, 1))).round(3), 'top', up[:200].mean((0, 1)).round(3))
    if k != 'city':
        s = np.sqrt(np.clip(up / SCALE, 0, 1)); s = Image.fromarray((s * 255 + .5).astype(np.uint8))
        if s.size != (4096, 1024): s = s.resize((4096, 1024), Image.LANCZOS)
        s.save(f'{O}/{k}_sky.jpg', quality=84, optimize=True)
    e = up.reshape(h // 8, 4, w // 4, 4, 3).mean((1, 3)).astype(np.float32); e = np.minimum(e, 24)
    if k == 'city':
        lum = e.mean(-1, keepdims=True); e = np.maximum(lum + (e - lum) * 1.15, 0); e *= np.array([.75, .8, 1.25], np.float32)
        low = e[::-1] * .22 + np.array(ground)
    else:
        low = np.broadcast_to(np.array(ground, np.float32), e.shape).copy(); t = np.linspace(0, 1, e.shape[0])[:, None, None]; low = low * (1 - .3 * t) + e[-1:].mean(1, keepdims=True) * .25 * (1 - t) ** 6
    e = np.concatenate([e, low]).astype(np.float32); np.save(f'{O}/{k}_env.npy', e); e.tofile(f'{O}/{k}_env.f32')
    Image.fromarray((np.clip(e, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)).save(f'{O}/{k}_prev.png')
