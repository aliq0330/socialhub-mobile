"""Paints the eyes, brows and lips of the ten heads: clean, drawn by numbers, with no trace of the pictures the models came with.

  python3 tools/avatars/heads/paint.py [ids]       needs numpy, scipy, Pillow

The form of the lids is that of the sculpt (`engine/faceLandmarks.ts`, marked by hand in lids.json); brows and lips follow `features.json`
(the middle line and thickness of each brow, the lips' outline, both sides alike). Written: assets/avatars/faces/<id>_face.jpg and
_mask.png, and the brightness numbers in the landmark files. The mask: red = between the lids .5, iris and lips 1; green = brows; blue = everything drawn.
Then `node tools/avatars/pictures/make.mjs` for the cards.
"""
import json, sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

ROOT = Path(__file__).resolve().parents[3]
FACES = ROOT / 'assets/avatars/faces'
ENG = ROOT / 'src/features/avatar/creator3d/engine'
N, OUT = 2048, 1024
SKIN = np.array([.992, .755, .640])

# iris colour, upper line (mm: towards the nose, outer), wing (mm out, mm up), lashes (count, mm), lower line, crease, lips (upper, lower; strength), brow (colour, inner end up mm, thickness)
LOOK = dict(
    male=dict(iris='#7a4a2b', line=(1.1, 2.5), wing=(1.2, .5), lash=(0, 0), low=.40, crease=.34, lips=('#cf8f7f', '#dba08f', .55), brow=('#3a2a21', 1.6, .92)),
    male_soft=dict(iris='#6b4a34', line=(1.0, 2.1), wing=(.8, .4), lash=(0, 0), low=.30, crease=.30, lips=('#cf8f80', '#dda392', .60), brow=('#5a4332', 1.0, .95)),
    male_sharp=dict(iris='#5d7387', line=(1.0, 2.3), wing=(1.2, .5), lash=(0, 0), low=.36, crease=.36, lips=('#c98a7c', '#d69a8a', .55), brow=('#33281f', 1.4, .85)),
    male_stubble=dict(iris='#7d8449', line=(1.0, 2.0), wing=(.8, .3), lash=(0, 0), low=.32, crease=.34, lips=('#c58474', '#d39584', .70), brow=('#584334', .4, .95)),
    male_slim=dict(iris='#4e3a30', line=(1.0, 2.1), wing=(1.3, .4), lash=(0, 0), low=.30, crease=.26, lips=('#cb8b7e', '#da9d8f', .60), brow=('#42342b', .6, 1.0)),
    female=dict(iris='#8a5630', line=(1.6, 3.7), wing=(2.6, 1.7), lash=(5, 2.6), low=.45, crease=.42, lips=('#d97a80', '#e9999a', .85), brow=('#6b4b38', .3, .95)),
    female_mature=dict(iris='#6d4a31', line=(1.5, 3.2), wing=(2.6, 1.4), lash=(5, 2.2), low=.42, crease=.44, lips=('#c8686d', '#dc8788', .85), brow=('#5d4333', .2, .95)),
    female_sweet=dict(iris='#3f8fd0', line=(1.6, 3.4), wing=(2.0, 1.3), lash=(5, 2.6), low=.40, crease=.40, lips=('#dc8289', '#eca3a4', .80), brow=('#775542', .2, .95)),
    female_fierce=dict(iris='#4f9a5b', line=(1.7, 3.8), wing=(3.6, 2.4), lash=(4, 2.4), low=.52, crease=.46, lips=('#bb3f4b', '#d2646a', .95), brow=('#3c2c25', .6, .92)),
    female_round=dict(iris='#a4622c', line=(1.5, 3.1), wing=(2.0, 1.2), lash=(5, 2.3), low=.38, crease=.38, lips=('#dc8377', '#ed9f90', .80), brow=('#6d4f3c', .2, .95)),
)


def rgb(h):
    return np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def landmarks():
    out = {}
    for f in ('faceLandmarks.ts', 'faceModelLandmarks.ts'):
        s = (ENG / f).read_text()
        out.update(json.loads(s[s.index('= {\n') + 2:s.rindex('}') + 1]))
    return out


def shapes(id, lm):
    """Once: the brow and the lips out of the picture the model came with, as smooth curves (millimetres; brow for the avatar's left side)."""
    m = np.asarray(Image.open(FACES / f'{id}_mask.png').convert('RGB')) / 255
    face = np.asarray(Image.open(FACES / f'{id}_face.jpg').convert('RGB').resize((512, 512), Image.LANCZOS)) / 255
    h = m.shape[0]
    v = lm['view']
    X = (v['centerX'] - v['span'] / 2 + (np.arange(h) + .5) / h * v['span']) * 1000
    Y = (v['centerY'] + v['span'] / 2 - (np.arange(h) + .5) / h * v['span']) * 1000
    dark = np.clip((.70 - face.mean(2)) / .25, 0, 1)
    rows = []
    for s in (1, -1):
        a = m[..., 1] * dark
        for i in np.where(X * s > 5)[0]:
            c = a[:, i]
            if c.max() > .5:
                k = np.where(c > .45)[0]
                rows.append((X[i] * s, (Y[k[0]] + Y[k[-1]]) / 2, Y[k[0]] - Y[k[-1]]))
    r = np.array(rows)
    x0, x1 = np.percentile(r[:, 0], [.5, 99.5])
    t = (r[:, 0] - x0) / (x1 - x0)
    mid = np.polyfit(t, r[:, 1], 3)
    thick = np.polyfit(t, r[:, 2], 4)
    q = np.linspace(0, 1, 13)
    lips = []
    a = np.where(Y[:, None] < 1720, m[..., 0], 0)
    for i in range(h):
        c = a[:, i]
        if c.max() > .5:
            k = np.where(c > .5)[0]
            g = face[k, i].mean(1)
            lips.append((abs(X[i]), Y[k[0]], Y[k[-1]], (Y[k] * (g.max() - g + 1e-4) ** 4).sum() / ((g.max() - g + 1e-4) ** 4).sum()))
    r = np.array(lips)
    w = r[:, 0].max()
    t = r[:, 0] / w
    even = lambda y: np.polyfit(np.r_[t, -t], np.r_[y, y], 6)
    ql = np.linspace(0, 1, 11)
    return dict(brow=dict(x=np.round(x0 + q * (x1 - x0), 2).tolist(), y=np.round(np.polyval(mid, q), 2).tolist(), thick=np.round(np.maximum(np.polyval(thick, q), .3), 2).tolist()),
                lips=dict(half=round(float(w), 2), top=np.round(np.polyval(even(r[:, 1]), ql), 2).tolist(), low=np.round(np.polyval(even(r[:, 2]), ql), 2).tolist(), line=np.round(np.polyval(even(r[:, 3]), ql), 2).tolist()))


def lum(c):
    return c @ np.array([.2126, .7152, .0722])


def paint(id, lm, shape):
    L = LOOK[id]
    woman = id.startswith('female')
    v = lm['view']
    x = (v['centerX'] - v['span'] / 2 + (np.arange(N) + .5) / N * v['span']) * 1000
    y = (v['centerY'] + v['span'] / 2 - (np.arange(N) + .5) / N * v['span']) * 1000
    x, y = x.astype(np.float32), y.astype(np.float32)
    GX, GY = np.meshgrid(x, y)
    pic = np.ones((N, N, 3), np.float32) * SKIN.astype(np.float32)
    red, green, blue = np.zeros((3, N, N), np.float32)
    AA = 1000 * v['span'] / N  # one pixel, mm
    edge = lambda d: np.clip(.5 - d / (1.6 * AA), 0, 1)  # inside where d < 0

    win = np.s_[:, :]

    def lay(a, colour):
        pic[win] += a[..., None] * (np.asarray(colour, np.float32) - pic[win])
    dark = rgb('#22140f') if woman else rgb('#241812')
    rng = np.random.default_rng(3)
    for k, eye in enumerate(lm['eyes']):
        side = -1 if k == 0 else 1
        lid = eye['lid']
        x0, x1 = lid['x'][0] * 1000, lid['x'][1] * 1000
        W = x1 - x0
        i = np.where(np.abs(x - (x0 + x1) / 2) < W)[0]
        j = np.where(np.abs(y - eye['irisY'] * 1000) < 20)[0]
        win = np.s_[j[0]:j[-1] + 1, i[0]:i[-1] + 1]
        X, Y = GX[win], GY[win]
        near = (np.abs(X - (x0 + x1) / 2) < W) & (np.abs(Y - eye['irisY'] * 1000) < 30)
        T = np.clip((X - x0) / W, 0, 1)

        def curve(c, t):
            s = t - .5
            return (lid['y'][0] + (lid['y'][1] - lid['y'][0]) * t) * 1000 + np.sin(np.pi * t) * (c[0] + c[1] * s + c[2] * s * s + c[3] * s ** 3) * 1000
        up, lo = curve(lid['upper'], T), curve(lid['lower'], T)
        inside = (X > x0) & (X < x1)
        o = T if side > 0 else 1 - T          # 0 at the nose, 1 at the temple
        # the slope takes the lines' thickness across, not up
        su, sl = np.gradient(up, axis=1) / AA, np.gradient(lo, axis=1) / AA
        cu, cl = 1 / np.sqrt(1 + np.minimum(su * su, 6)), 1 / np.sqrt(1 + np.minimum(sl * sl, 6))
        du, dl = (Y - up) * cu, (Y - lo) * cl     # above the upper lid / above the lower lid, mm
        out_x = (X - (x1 if side > 0 else x0)) * side   # past the outer corner
        in_x = ((x0 if side > 0 else x1) - X) * side    # past the inner corner
        corner_y = lid['y'][1 if side > 0 else 0] * 1000
        # ---- soft warmth on the lid and under the eye, and the fold over it
        gap = 4.4 if woman else 3.2
        fold = np.exp(-((du - gap * (.55 + .45 * np.clip(np.sin(np.pi * o), 0, 1) ** .7)) / .42) ** 2) * smooth(.03, .30, o) * (1 - smooth(.80, 1, o)) * inside
        lay(near * L['crease'] * fold, rgb('#8d5140'))
        shadow = np.exp(-np.maximum(du, 0) / (2.6 if woman else 2.0)) * (du > 0) * np.clip(np.sin(np.pi * o), 0, 1) ** .8 * inside
        lay(near * (.26 if woman else .20) * shadow, rgb('#a5604a'))
        under = np.exp(-np.maximum(-dl, 0) / 1.5) * (dl < 0) * np.sin(np.pi * T) * inside
        lay(near * .13 * under, rgb('#b06a55'))
        # ---- the ball
        open_ = np.minimum(edge(du), edge(-dl)) * inside * near
        white = np.array([.955, .945, .935]) - .10 * np.exp(-np.maximum(-du, 0) / 1.6)[..., None] * np.array([1, 1.05, 1.02])
        white = white - .07 * np.clip(np.abs(T - .5) * 2, 0, 1)[..., None] ** 3 * np.array([.4, 1.2, 1.1])
        lay(open_, white)
        flesh = np.exp(-(((X - (x0 if side > 0 else x1)) * side) / 1.5) ** 2 - ((Y - lid['y'][0 if side > 0 else 1] * 1000) / 1.4) ** 2)
        lay(open_ * np.clip(flesh * 1.2, 0, .85), rgb('#d98c7c'))
        # ---- the iris
        R = eye['iris'] * 1000
        dx, dy = X - eye['irisX'] * 1000, Y - eye['irisY'] * 1000
        r = np.hypot(dx, dy) / R
        a = np.arctan2(dy, dx)
        base = rgb(L['iris'])
        fibre = sum(np.sin(a * f + p) * w for f, p, w in ((23, .4, .30), (37, 1.7, .28), (61, 2.9, .22), (11, .9, .20)))
        light = 1 + .10 * fibre * smooth(.35, .6, r) * (1 - smooth(.8, .95, r))
        light = light * (.74 + .62 * smooth(.45, -.9, dy / R) * smooth(.30, .75, r))
        light = light + .30 * np.exp(-((r - .52) / .10) ** 2)
        col = base * light[..., None]
        col = col * (1 - .62 * smooth(.80, .98, r))[..., None]
        disc = edge((r - 1) * R) * open_
        lay(disc, np.clip(col, 0, 1))
        lay(disc * (1 - smooth(.36, .42, r)), rgb('#120c0a'))
        lay(open_ * .55 * np.exp(-np.maximum(-du, 0) / (.13 * R)) * (r < 1.02), rgb('#140d0b'))
        # both eyes catch the same light: from the avatar's left
        big = np.hypot((dx - .34 * R) / (.25 * R), (dy - .36 * R) / (.29 * R))
        lay(open_ * edge((big - 1) * .26 * R), np.array([1, 1, 1.]))
        small = np.hypot(dx + .36 * R, dy + .42 * R) / (.12 * R)
        lay(open_ * .75 * edge((small - 1) * .12 * R), np.array([1, 1, 1.]))
        # ---- the lashes' line: thin towards the nose, fuller outside, out into a point
        a0, a1 = L['line']
        at = lambda f: np.array([x0 + W * (f if side > 0 else 1 - f), curve(lid['upper'], np.array(f if side > 0 else 1 - f))], float).reshape(2)

        def stroke(points, radii):
            d = np.full(X.shape, 99., np.float32)
            for (px, py), q in zip(points, radii):
                np.minimum(d, np.hypot(X - px, Y - py) - q, out=d)
            return edge(d) * near
        f = np.linspace(0, 1, 160)
        P = np.array([at(k) for k in f])
        way = np.gradient(P, axis=0)
        way /= np.linalg.norm(way, axis=1)[:, None]
        up_ = np.stack([-way[:, 1], way[:, 0]], 1) * side
        q = (a0 * smooth(0, .12, f) + (a1 - a0) * smooth(.10, .78, f)) * (1 - .55 * smooth(.88, 1, f)) / 2 + .06
        ink = stroke(P + up_ * (q - .12)[:, None], q)
        # outside it runs on into a point, in one curve with the lid
        wx, wy = L['wing']
        bez = lambda A, B, C, k: (1 - k)[:, None] ** 2 * A + 2 * ((1 - k) * k)[:, None] * B + k[:, None] ** 2 * C
        k = np.linspace(0, 1, 70)
        corner = np.array([x1 if side > 0 else x0, corner_y])
        for low_, start in ((0, .74), (.35, .86), (.7, .94)):
            A = at(start) + np.array([0, a1 * .45])
            ink = np.maximum(ink, stroke(bez(A, corner + [side * .05 * W * (1 - low_), max(wy, .3) * .55 * (1 - low_)], corner + [side * wx, wy], k), a1 * .47 * (1 - k) ** .75 * (1 - .35 * low_) + .05))
        cnt, long_ = L['lash']
        for n in range(cnt):
            e = n / max(cnt - 1, 1)
            g = .56 + .40 * e
            ang = np.radians(72 - 40 * e)
            ln = long_ * (.70 + .45 * e)
            A = at(g) + np.array([0, a1 * .35])
            to = np.array([side * np.cos(ang), np.sin(ang)])
            # they leave outward and curl up
            B = A + (to * [1.25, .75]) * ln * .55
            C = A + (to * [1.0, 1.0]) * (ln + a1 * .4) + [0, .25]
            ink = np.maximum(ink, stroke(bez(A, B, C, k[::2]), .34 * (1 - k[::2]) ** .8 + .03))
        lay(ink, dark)
        below = np.exp(-((dl + .22) / .30) ** 2) * smooth(.18, .75, o) * inside * near
        lay(L['low'] * below * (1 - ink), rgb('#4a2a20'))
        red[win] = np.maximum(red[win], open_ * .5 + disc * .5)
        gone = smooth(0, 3.5, np.minimum(np.minimum(du + 12, 12 - du), np.minimum(W * .42 - np.abs(X - (x0 + x1) / 2) + W * .28, 30)))
        blue[win] = np.maximum(blue[win], np.where(near, np.maximum(gone, np.maximum(ink, open_)), 0) * (np.abs(pic[win] - SKIN).max(2) > .002))
    blue = np.clip(gaussian_filter(blue, 2.0) * 1.6, 0, 1)
    win = np.s_[:N * 3 // 5, :]
    X, Y = GX[win], GY[win]
    # ---- brows: fine hairs in one clean form, soft where they begin
    B, (bc, lift, slim) = shape['brow'], L['brow']
    bx = np.array(B['x'])
    for side in (1, -1):
        U = X * side
        t = (U - bx[0]) / (bx[-1] - bx[0])
        mid = np.interp(U, bx, B['y']) + lift * (1 - np.clip(t, 0, 1)) ** 1.4
        th = np.interp(U, bx, B['thick']) * slim * (1 - .92 * smooth(.62, 1.0, t)) * (.55 + .45 * smooth(0, .25, t))
        d = np.abs(Y - mid) - th / 2
        body = edge(d) * (t > 0) * (t < 1)
        lean = np.radians(18) * (1 - t) + .02
        # the hairs run along the brow, steeper at the nose
        u = U * np.cos(lean) + (Y - mid) * np.sin(lean) * 3
        w = (Y - mid) * np.cos(lean) - U * np.sin(lean) * .55
        noise = gaussian_filter(rng.random((N // 2, N // 2)), (1.0, 10.0))
        noise = (noise - noise.mean()) / noise.std()
        i = np.clip(((w + 40) / 80 * N * .9).astype(int) % (N // 2), 0, N // 2 - 1)
        j = np.clip((u / (AA * 1.4)).astype(int) % (N // 2), 0, N // 2 - 1)
        hair = 1 + .16 * np.clip(noise[i, j], -1.8, 1.8)
        a = body * smooth(-.01, .22, t) * np.clip(.86 + .10 * hair, 0, 1)
        lay(a, np.clip(rgb(bc) * hair[..., None], 0, 1))
        green[win] = np.maximum(green[win], a)
    # ---- lips
    win = np.s_[N * 3 // 5:, :]
    X, Y = GX[win], GY[win]
    P, (cu_, cl_, much) = shape['lips'], L['lips']
    s = np.clip(np.abs(X) / P['half'], 0, 1)
    q = np.linspace(0, 1, 11)
    top, low, mid = (np.interp(s, q, P[k]) for k in ('top', 'low', 'line'))
    end = P['line'][-1]
    top, low = np.maximum(top, mid + .15), np.minimum(low, mid - .15)
    taper = np.sqrt(np.clip(1 - s ** 4, 0, 1))
    top, low = mid + (top - mid) * taper, mid + (low - mid) * taper
    inside = np.minimum(edge(Y - top), edge(low - Y)) * (np.abs(X) < P['half'])
    soft = gaussian_filter(inside, 2.2)
    upper = Y > mid
    tone = np.where(upper[..., None], rgb(cu_) * (1 - .10 * np.clip((top - Y) / np.maximum(top - mid, .3), 0, 1))[..., None],
                    rgb(cl_) * (1 + .07 * np.exp(-((Y - (mid + low) / 2) / np.maximum((mid - low) * .22, .2)) ** 2) * (1 - s ** 2) - .07 * np.clip((mid - Y) / np.maximum(mid - low, .3), 0, 1) ** 3)[..., None])
    lay(soft * much, np.clip(tone, 0, 1))
    seam = np.exp(-((Y - mid) / (.30 + .12 * (1 - s))) ** 2) * (1 - smooth(.92, 1.03, np.abs(X) / P['half']))
    lay(seam * (.72 if woman else .55), rgb('#7a3a34'))
    shade = np.exp(-((Y - (low - 1.6)) / 1.1) ** 2) * (1 - smooth(.25, .7, s))
    lay(shade * .12, rgb('#a5604a'))
    red[win] = np.maximum(red[win], soft)
    blue[win] = np.maximum(blue[win], np.clip(gaussian_filter(np.maximum(np.maximum(soft, seam), shade * .9), 3) * 1.5, 0, 1))

    k = np.linspace(0, 1, 60) * P['half'] / 1000
    four, two, at_ = np.linalg.lstsq(np.stack([k ** 4, k ** 2, np.ones(60)], 1), np.interp(k * 1000 / P['half'], q, P['line']) / 1000, rcond=None)[0]
    lip = dict(at=round(at_, 5), two=round(two, 3), four=round(four, 1), half=round(P['half'] / 1000, 5))

    small = lambda im: np.asarray(Image.fromarray((np.clip(im, 0, 1) * 255 + .5).astype(np.uint8)).resize((OUT, OUT), Image.BOX))
    p, m = small(pic), small(np.dstack([red, green, blue]))
    Image.fromarray(p).save(FACES / f'{id}_face.jpg', quality=93, subsampling=0)
    Image.fromarray(m).save(FACES / f'{id}_mask.png', optimize=True)
    f, g = p / 255, m / 255
    yy = np.linspace(y[0], y[-1], OUT)[:, None] * np.ones((1, OUT))
    mean = lambda w: float(lum((f * w[..., None]).sum((0, 1)) / w.sum()))
    bright = (f.max(2) - f.min(2) < .1) & (f.min(2) > .75)
    return dict(irisLuminance=mean((g[..., 0] > .9) & (yy > 1720) & ~bright), browLuminance=mean((g[..., 1] > .8)), lipLuminance=mean((g[..., 0] > .9) & (yy < 1720)),
                skinLuminance=float(lum(SKIN)), pictureSkin=[np.round(SKIN, 5).tolist()] * 2, lashes=max(L['line']) / 1000, lipLine=lip)


if __name__ == '__main__':
    LM = landmarks()
    store = Path(__file__).with_name('features.json')
    done = json.loads(store.read_text()) if store.exists() else {}
    for id, lm in LM.items():
        if id not in done:
            done[id] = shapes(id, lm)
    store.write_text(json.dumps(done, indent=1) + '\n')
    want = sys.argv[1:] or list(LM)
    with ProcessPoolExecutor(4) as pool:
        got = dict(zip(want, pool.map(paint, want, [LM[k] for k in want], [done[k] for k in want])))
    for f in ('faceLandmarks.ts', 'faceModelLandmarks.ts'):
        s = (ENG / f).read_text()
        a, b = s.index('= {\n') + 2, s.rindex('}') + 1
        d = json.loads(s[a:b])
        for id in d:
            if id in got:
                g = dict(got[id])
                lash = g.pop('lashes')
                for e in d[id]['eyes']:
                    e['lid']['lashes'] = lash
                d[id].update({k: (round(v, 5) if isinstance(v, float) else v) for k, v in g.items()})
        (ENG / f).write_text(s[:a] + json.dumps(d, indent=2) + s[b:])
    for id in want:
        print(id, {k: v for k, v in got[id].items() if 'Lum' in k})
