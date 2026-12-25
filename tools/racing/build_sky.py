"""Skies, step 3: HDRI panorama + mountains (build_panorama.py) + towers (build_skyline.py) -> sky picture and the equirect the reflections are made from.

python3 -I tools/racing/build_sky.py <dir with <name>/m.hdr> <dir with *_land.npy, *_towers.npy> <out dir> [world ...]     (then: node tools/racing/build_env.mjs)
<world>_sky.jpg, 4096 x 1024: sqrt(colour / 3); the row for elevation e (0..90 degrees) is 1 - sqrt(e / 90), so the horizon gets the most points.
<world>_env.f32: 1024 x 512 float equirect (row 0 = top) with a plain ground half. The panorama is turned so that its sun stands where `look.sun` is.
"""
import bpy, sys, math, os
import numpy as np
from PIL import Image
D, L, O = sys.argv[1:4]
SCALE = 3.0
ss = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
# file, sun direction (x, y, z), median light, colour gain, colour strength, light of the ground, haze at the foot of the sky
T = {
    'city': ('kloppenheim_07_puresky', None, .035, (.55, .62, 1.25), .8, (.012, .012, .018), (.055, .04, .085)),
    'neo': ('qwantani_dusk_2_puresky', (.3, .1, .95), .085, (.80, .42, 1.35), 1.35, (.02, .015, .04), (.10, .055, .20)),
    'coast': ('wasteland_clouds_puresky', (.55, .155, .80), .50, (1.06, .96, .92), 1.25, (.16, .14, .12), None),
    'forest': ('kloofendal_48d_partly_cloudy_puresky', (.55, .62, .56), .55, (1.0, 1.0, 1.0), 1.05, (.09, .11, .06), None),
    'canyon': ('belfast_sunset_puresky', (-.72, .24, .65), .42, (1.12, .92, .95), 1.35, (.18, .10, .07), None),
    'desert': ('qwantani_sunset_puresky', (.55, .155, .79), .52, (1.12, .96, .84), 1.2, (.26, .17, .10), None),
}
for k, (f, sun, level, gain, sat, ground, foot) in T.items():
    if len(sys.argv) > 4 and k not in sys.argv[4:]: continue
    im = bpy.data.images.load(f'{D}/{f}/m.hdr'); w, h = im.size
    a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); up = a.reshape(h, w, 4)[::-1, :, :3][:h // 2].copy(); lum = up.mean(-1)
    small = lum.reshape(h // 16, 8, w // 8, 8).mean((1, 3)); r, c = np.unravel_index(small.argmax(), small.shape); el = 90 - (r + .5) / (h // 8) * 180; az = ((c + .5) / (w // 8) - .5) * 360
    want = math.degrees(math.atan2(sun[2], sun[0])) if sun else az; up = np.roll(up, int(round((want - az) / 360 * w)), 1)
    g = up.mean(-1, keepdims=True); up = np.maximum(g + (up - g) * sat, 0) * np.array(gain, np.float32); up *= level / np.median(up.mean(-1)); up = np.clip(up, 0, 60)
    g = up.max(-1, keepdims=True); m = ss(1.0, 3.2, g); up = up * (1 - m) + (g * np.array([1, .86, .68] if k not in ('forest',) else [1, .97, .92])) * m   # a bright sky goes pale, not yellow
    # The sky at the picture's own rows, then what stands on the horizon over it.
    H = 1024; e = (1 - (np.arange(H) + .5) / H) ** 2 * 90; W = 4096
    src = np.asarray([np.asarray(Image.fromarray(up[..., i]).resize((W, h // 2), Image.BICUBIC)) for i in range(3)]).transpose(1, 2, 0) if w != W else up
    y = (90 - e) / 90 * (h // 2) - .5; y0 = np.clip(np.floor(y).astype(int), 0, h // 2 - 1); y1 = np.minimum(y0 + 1, h // 2 - 1); t = (y - y0)[:, None, None]; sky = np.maximum(src[y0] * (1 - t) + src[y1] * t, 0)
    if foot is not None: m = np.exp(-e / 7)[:, None, None]; sky = sky * (1 - .75 * m) + np.array(foot) * .75 * m
    for layer in ('land', 'towers'):
        p = f'{L}/{k}_{layer}.npy'
        if not os.path.exists(p): continue
        q = np.load(p); n = len(q); yy = (30 - e) / 32 * n - .5; ok = yy > 0
        i0 = np.clip(np.floor(yy).astype(int), 0, n - 1); i1 = np.minimum(i0 + 1, n - 1); t = np.clip(yy - i0, 0, 1)[:, None, None]
        pre = q.copy(); pre[..., :3] *= pre[..., 3:]; s = (pre[i0] * (1 - t) + pre[i1] * t) * ok[:, None, None]
        if s.shape[1] != W: s = np.asarray([np.asarray(Image.fromarray(s[..., i].astype(np.float32)).resize((W, H), Image.BICUBIC)) for i in range(4)]).transpose(1, 2, 0)
        sky = sky * (1 - s[..., 3:]) + s[..., :3]
    enc = np.sqrt(np.clip(sky / SCALE, 0, 1)); Image.fromarray((enc * 255 + .5).astype(np.uint8)).save(f'{O}/{k}_sky.jpg', quality=84, optimize=True)
    print(k, 'sun at', round(el, 1), 'horizon', sky[-60:].mean((0, 1)).round(3), '10 degrees', sky[np.argmin(abs(e - 10))].mean(0).round(3), 'top', sky[:300].mean((0, 1)).round(3), os.path.getsize(f'{O}/{k}_sky.jpg') // 1024, 'KB')
    rows = np.clip(((1 - np.sqrt((90 - (np.arange(256) + .5) / 256 * 90) / 90)) * H).astype(int), 0, H - 1); up2 = sky[rows].reshape(256, 1024, 4, 3).mean(2).astype(np.float32)
    if sun: # the sun itself, softly, so that the cars get a clear highlight
        E = np.radians(90 - (np.arange(256) + .5) / 256 * 90)[:, None]; A = np.radians((np.arange(1024) + .5) / 1024 * 360 - 180)[None]; d = np.array(sun) / np.linalg.norm(sun)
        dot = np.cos(E) * np.cos(A) * d[0] + np.sin(E) * d[1] + np.cos(E) * np.sin(A) * d[2]; up2 = up2 + (np.exp((dot - 1) * 900) * (4 if k == 'neo' else 18))[..., None] * np.array([1, .8, .6])
    up2 = np.minimum(up2, 24)
    low = up2[::-1] * .22 + np.array(ground) if k in ('city', 'neo') else (lambda t: np.broadcast_to(np.array(ground), up2.shape) * (1 - .3 * t) + up2[-1:].mean(1, keepdims=True) * .25 * (1 - t) ** 6)(np.linspace(0, 1, 256)[:, None, None])
    np.concatenate([up2, low]).astype(np.float32).tofile(f'{O}/{k}_env.f32')
