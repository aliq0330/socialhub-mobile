"""Stadium on a match evening: a striped pitch under roof floodlights, two walk-in stands with folding seats, a full ring of upper tiers with a light band, scoreboards, advertising screens,
goals, team benches, a VIP lounge, food stands, the main gate and the players' tunnel."""
from outdoor import *


def build(layouts):
    S = Scene('stadium', layouts)
    X, Z = 30, 22
    S.room = [-X, X, 0, 22, -Z, Z]
    S.envbox = [-X - 6, X + 6, 0, 22, -Z - 6, Z + 6]
    S.size, S.key, S.grid, S.wb, S.samples = 2048, .78, 3, .5, 64
    S.envat = [0, 1.8, -4]
    metals(S)
    S.mat('pitch', 'pitch', 2.6, tint='#f4ffdc')
    S.mat('grass', 'grass', 3.0, tint='#e4ecc8')
    S.mat('track', 'track', 2.4, tint='#e8b9a2')
    S.mat('conc', 'concretefloor', 3.2, gloss=.12, rough=.5, tint='#cfd3da')
    S.mat('wall', 'concrete', 3.0, tint='#8f9dc0')
    S.mat('step', 'concrete', 2.4, tint='#c3c8d0')
    S.mat('seat', 'seatrow', 1.0)
    S.mat('navy', tint='#1d2f5c', gloss=.25, rough=.4, density=.6)
    S.mat('red', tint='#c2283a', gloss=.25, rough=.4, density=.6)
    S.mat('roof', tint='#dfe5ee', density=.35)
    S.mat('carpet', 'carpetblue', 1.0, tint='#8fa4d8')
    S.sky = dict(name='dusk', turn=.02, strength=.22, gain=.6, max=6, light=(.8, .85, 1.2), tint=[.6, .66, 1])
    NAVY, WHITE, RED = '#2a4a9a', '#e9edf4', '#c8303f'

    # ---- pitch with mowing stripes and lines
    PX, PZ = 20.5, 10.0
    n = 14
    for i in range(n):
        S.floor('pitch', -PX + i * 2 * PX / n, -PX + (i + 1) * 2 * PX / n, -PZ, PZ, 0, tint='#ffffff' if i % 2 else '#c9d6b4')
    S.floor('pitch', -PX - 1.3, PX + 1.3, -PZ - 1.1, PZ + 1.1, 0, cut=[(-PX, PX, -PZ, PZ)], tint='#c4d2b0')
    S.floor('track', -PX - 3.0, PX + 3.0, -PZ - 1.9, PZ + 1.9, 0, cut=[(-PX - 1.3, PX + 1.3, -PZ - 1.1, PZ + 1.1)])
    S.floor('conc', -X - .8, X + .8, -Z - .8, Z + .8, 0, cut=[(-PX - 3.0, PX + 3.0, -PZ - 1.9, PZ + 1.9)])
    y, w = .013, .11
    L = lambda x0, x1, z0, z1: S.floor('paint', x0, x1, z0, z1, y, density=.4)
    for s in (-1, 1):
        L(-PX, PX, s * PZ - w / 2, s * PZ + w / 2), L(s * PX - w / 2, s * PX + w / 2, -PZ, PZ)
        for d, h in ((6.2, 6.4), (2.4, 3.4)):
            xx = s * (PX - d)
            L(xx - w / 2, xx + w / 2, -h, h)
            for q in (-h, h):
                L(min(xx, s * PX), max(xx, s * PX), q - w / 2, q + w / 2)
        S.disc('paint', s * (PX - 4.3), y, 0, .12, 14)
        a = math.degrees(math.acos(1.9 / 3.4))
        S.disc('paint', s * (PX - 4.3), y, 0, 3.45, 16, inner=3.34, arc=(-90 * s - a + 0, -90 * s + a), density=.4)
        for q in (-1, 1):
            b = {(-1, -1): 0, (-1, 1): 90, (1, 1): 180, (1, -1): 270}[(s, q)]
            S.disc('paint', s * PX, y, q * PZ, .8, 8, inner=.7, arc=(b, b + 90), density=.4)
            S.tube('white', [(s * PX, 0, q * PZ), (s * PX, 1.5, q * PZ)], .022, 6), S.effect('flag', s * PX, 1.32, q * PZ, .42, .3, ry=20 * q, c=RED, c2='#ffffff', t=s + q * 2)
    L(-w / 2, w / 2, -PZ, PZ), S.disc('paint', 0, y, 0, 3.45, 56, inner=3.34, density=.4), S.disc('paint', 0, y, 0, .14, 14), S.prop('football', 0, 0, 0, .013)
    # goals with nets
    for s in (-1, 1):
        g = s * PX
        for q in (-2.4, 2.4):
            S.cyl('white', g, 0, q, .06, 2.24, 10), S.tube('white', [(g, 2.2, q), (g + s * .75, 2.2, q), (g + s * 1.6, .03, q), (g, .03, q)], .02, 5)
        S.tube('white', [(g, 2.2, -2.4), (g, 2.2, 2.4)], .06, 10), S.tube('white', [(g + s * .75, 2.2, -2.4), (g + s * .75, 2.2, 2.4)], .02, 5), S.tube('white', [(g + s * 1.6, .03, -2.4), (g + s * 1.6, .03, 2.4)], .02, 5)
        net = lambda p, q_: S.tube('paint', [p, q_], .007, 3, tint='#e6eaf0', density=.2)
        for q in np.arange(-2.2, 2.3, .22):
            net((g + s * .75, 2.2, q), (g + s * 1.6, .03, q)), net((g, 2.2, q), (g + s * .75, 2.2, q))
        for t in np.linspace(0, 1, 11):
            p = (g + s * (.75 + .85 * t), 2.2 - 2.17 * t)
            net((p[0], p[1], -2.4), (p[0], p[1], 2.4))
            for q in (-2.4, 2.4):
                net((g, p[1], q), (p[0], p[1], q))
        S.solid(min(g, g + s * 1.6), max(g, g + s * 1.6), -2.5, -2.3), S.solid(min(g, g + s * 1.6), max(g, g + s * 1.6), 2.3, 2.5), S.solid(min(g + s * 1.4, g + s * 1.65), max(g + s * 1.4, g + s * 1.65), -2.5, 2.5)

    # ---- advertising screens along the touchlines and behind the goals
    def board(x, z, w_, ry, v, c, c2, t):
        S.box('black', x, .02, z, w_, .86, .14, ry), S.solid_box(x, z, w_, .2, ry)
        a = math.radians(ry)
        led(S, x + math.sin(a) * .085, .47, z + math.cos(a) * .085, w_ - .08, .74, ry, v, 40, c, c2, t=t, light=c, level=.8, down=.1)
    for s in (-1, 1):
        for x, w_, k in ((-11.2, 4.6, 0), (11.2, 4.6, 1)) if s < 0 else ((-9.2, 8.6, 0), (9.2, 8.6, 1)):
            board(x, s * 12.15, w_, 0 if s < 0 else 180, 0 if k else 1, '#3f7dff' if k else '#e0334a', '#ffffff' if k else '#ffb52e', k * 7 + s)
        for z in (-6.6, 6.6):
            board(s * 23.9, z, 6.0, -s * 90, 1 if z > 0 else 6, '#2fd0a0' if z > 0 else '#3f7dff', '#e8f0ff', z)
    # team benches with a curved shelter
    for s in (-1, 1):
        x = s * 5.4
        S.box('navy', x, 0, -11.72, 3.2, .42, .55, bevel=.02)
        for q in (-.8, 0, .8):
            S.box('red', x + q, .42, -11.62, .66, .09, .5, bottom=True, bevel=.03), S.box('red', x + q, .5, -11.9, .66, .62, .1, bevel=.03)
        a = np.linspace(-.15, 1.35, 9)
        pr = np.stack([-12.35 + 1.25 * (1 - np.cos(a)) + 0, 1.15 + 1.0 * np.sin(a)], 1)
        S.patch('glass', np.array([[(x - 1.75, p[1], p[0]), (x + 1.75, p[1], p[0])] for p in pr]), alpha=.14, smooth=True)
        for q in (-1.75, 0, 1.75):
            S.tube('white', [(x + q, 0, -12.36)] + [(x + q, p[1], p[0]) for p in pr], .03, 6)
        S.solid_box(x, -12.15, 3.6, .35)
        S.prop('cooler', x + 2.2, -11.8, 10), S.solid_box(x + 2.2, -11.8, .7, .45), S.prop('football', x - 2.1, -11.5, 0, 0), S.prop('football', x - 2.3, -11.75, 0, 0)
    S.cushion('t', .51)

    # ---- the two walk-in stands
    H_ = lambda i: .36 * i
    zr = lambda i: 13.5 + i
    for s in (-1, 1):
        S.floor('step', -13.4, 13.4, *sorted((s * 12.6, s * (zr(1) - .45))), .012)
        for i in range(1, 5):
            z0, z1 = zr(i) - .45, (zr(i + 1) - .45) if i < 4 else 22.4
            S.floor('step' if i < 4 else 'conc', -13.4, 13.4, *sorted((s * z0, s * z1)), H_(i))
            S.wall('step', -13.4, s * z0, 13.4, s * z0, H_(i - 1), H_(i), (0, 0), tint='#9aa3b4')
            S.box('paint', 0, H_(i) + .001, s * (z0 + .03), 26.8, .006, .05, tint='#f2c230')
            for ax in (0, -7.27, 7.27):
                S.box('step', ax, H_(i - 1), s * (z0 - .15), 1.0, .18, .3, tint='#dfe3ea'), S.box('paint', ax, H_(i - 1) + .181, s * (z0 - .28), 1.0, .004, .04, tint='#f2c230')
        for e in (-1, 1):  # side walls that follow the steps, with a rail
            for i in range(5):
                z0 = 12.6 if i == 0 else zr(i) - .45
                z1 = zr(i + 1) - .45 if i < 4 else 21.9
                S.box('wall', e * 13.55, 0, s * (z0 + z1) / 2, .3, H_(i) + .95, z1 - z0, tint='#7f8aa0')
            S.solid(min(e * 13.4, e * 13.72), max(e * 13.4, e * 13.72), min(s * 12.6, s * 21.9), max(s * 12.6, s * 21.9))
            S.tube('steel', [(e * 13.55, 1.35, s * 12.7), (e * 13.55, 1.35 + 1.44, s * 17.2), (e * 13.55, 2.79, s * 21.8)], .03, 6)
        for i in range(5):
            for e in (-1, 1):
                for b0 in (1.5, 8.0):
                    for k in range(8):
                        x = e * (b0 + .72 * k)
                        S.prop('stadiumseat', x, s * (zr(i) + .12), 180 if s > 0 else 0, H_(i), s=1.05, tint=None)
        for ax in (-7.27, 0, 7.27):  # handrails in the aisles
            S.tube('steel', [(ax, .0, s * 13.2), (ax, .95, s * 13.2), (ax, .95 + 1.44, s * 17.3), (ax, 1.44, s * 17.3)], .022, 6) if ax else None
        for x in (-10.4, -4.0, 4.0, 10.4):  # rail behind the last row
            S.tube('steel', [(x - 2.6, H_(4), s * 18.2), (x - 2.6, H_(4) + .95, s * 18.2), (x + 2.6, H_(4) + .95, s * 18.2), (x + 2.6, H_(4), s * 18.2)], .022, 6)
            S.quad('glass', (x - 2.55, H_(4) + .1, s * 18.2), (x + 2.55, H_(4) + .1, s * 18.2), (x + 2.55, H_(4) + .88, s * 18.2), (x - 2.55, H_(4) + .88, s * 18.2), alpha=.12)
            S.solid(x - 2.6, x + 2.6, min(s * 18.15, s * 18.3), max(s * 18.15, s * 18.3))
    for q in 'ns':
        for i in range(1, 6):
            S.cushion(f'{q}{i}-', .47)

    # ---- the ring: a wall, a band of light, the upper tiers, the roof
    def ringpts(d, m=9):
        hx, hz, r = X + .7 + d, Z + .7 + d, 7 + d
        out = []
        for cx, cz, a0 in ((hx - r, hz - r, 0), (hx - r, -hz + r, 90), (-hx + r, -hz + r, 180), (-hx + r, hz - r, 270)):
            for a in np.radians(np.linspace(a0, a0 + 90, m)):
                out.append((cx + r * math.sin(a), cz + r * math.cos(a)))
        # the straight sides get points of their own, so that the light on them has shape
        full = []
        for p, q in zip(out, out[1:] + out[:1]):
            L_ = math.hypot(q[0] - p[0], q[1] - p[1])
            k = max(1, int(L_ / 7)) if L_ > 9 else 1
            full += [(p[0] + (q[0] - p[0]) * j / k, p[1] + (q[1] - p[1]) * j / k) for j in range(k)]
        return full + full[:1]
    row = lambda d, y_: np.array([(x, y_, z) for x, z in ringpts(d)])
    base = ringpts(0)
    U = np.concatenate([[0], np.cumsum([math.hypot(q[0] - p[0], q[1] - p[1]) for p, q in zip(base, base[1:])])])
    U = U * round(U[-1] / 2) / (U[-1] / 2) / 2  # whole tiles of four seats round the ring
    band = lambda mat, a, b, v=None, inside=True, **k: S.patch(mat, np.stack([a, b]), out=(0, 6, 0), inwards=inside, smooth=False, uv=np.stack([np.stack([U, np.full(len(U), v[0])], 1), np.stack([U, np.full(len(U), v[1])], 1)]) if v else None, **k)
    band('wall', row(0, 0), row(0, 4.3))
    band('navy', row(-.12, 3.1), row(-.12, 4.35)), band('navy', row(0, 3.1), row(-.12, 3.1), inside=True), band('navy', row(-.12, 4.35), row(.9, 4.35), density=.4)
    for i, (p, q) in enumerate(zip(ringpts(-.13), ringpts(-.13)[1:])):  # the ribbon screen
        L_ = math.hypot(q[0] - p[0], q[1] - p[1])
        ry = math.degrees(math.atan2(-(p[0] + q[0]) / 2 if abs(q[0] - p[0]) < 1e-6 else 0, 0))
        nx, nz = (q[1] - p[1]) / L_, -(q[0] - p[0]) / L_
        if nx * (p[0] + q[0]) + nz * (p[1] + q[1]) > 0:
            nx, nz = -nx, -nz
        ry = math.degrees(math.atan2(nx, nz))
        x, z = (p[0] + q[0]) / 2, (p[1] + q[1]) / 2
        if L_ > 4:
            S.effect('screen', x + nx * .05, 3.72, z + nz * .05, L_ - .1, .8, ry=ry, c='#2f6bff' if i % 2 else '#e0334a', c2='#e8f0ff', v=1 if i % 3 else 0, t=i * 3.1)
        glow(S, x + nx * .03, 3.33, z + nz * .03, L_, .8, .02, '#3f6fd8' if i % 2 else '#d8465a', .22, ry=ry)
    rows, rise, deep = 11, .56, .92
    y0, d0 = 4.75, .9
    band('step', row(d0, 4.35), row(d0, y0), tint='#8c95a8')
    for i in range(rows):
        d, yy = d0 + i * deep, y0 + i * rise
        c = NAVY if i not in (4, 5) else WHITE
        band('step', row(d, yy), row(d + deep, yy), density=.35, tint='#8c95a8')
        band('step', row(d + deep, yy), row(d + deep, yy + rise), density=.3, tint='#8c95a8')
        band('seat', row(d + .38, yy + .36), row(d + .52, yy + .82), v=(1, 0), density=.5, tint=c)
        band('seat', row(d + .02, yy + .4), row(d + .4, yy + .37), v=(.98, .55), density=.4, tint=c)
    dt, yt = d0 + rows * deep, y0 + rows * rise
    band('wall', row(dt, yt), row(dt, yt + 3.4), density=.3, tint='#6d7892')
    # aisles down the upper tier
    pr, pl = ringpts(d0 + .3), ringpts(dt)
    for i in range(0, len(pr) - 1):
        (a, b), (c_, d_) = pr[i], pl[i]
        g = np.linspace(0, 1, rows + 1)
        ux, uz = d_ - b, -(c_ - a)
        L_ = math.hypot(ux, uz)
        ux, uz = ux / L_ * .45, uz / L_ * .45
        q = np.stack([[(a + (c_ - a) * t + e * ux, y0 + .62 + (yt - y0) * t, b + (d_ - b) * t + e * uz) for t in g] for e in (-1, 1)])
        S.patch('step', q, out=(0, -40, 0), density=.3, tint='#e3e7ee')
    # roof: a light shell on trusses, with the floodlights in its rim
    yr = yt + 3.6
    band('roof', row(-1.5, yr + .9), row(dt + 1.0, yr), density=.3)
    band('roof', row(-1.5, yr + .9), row(-1.5, yr + 1.7), density=.3, inside=True), band('navy', row(-1.55, yr + .75), row(-1.55, yr + 1.1), density=.3)
    rim, wall_ = ringpts(-1.4), ringpts(dt)
    for i in range(0, len(rim) - 1):
        S.tube('white', [(rim[i][0], yr + .55, rim[i][1]), ((rim[i][0] + wall_[i][0]) / 2, yr - .15, (rim[i][1] + wall_[i][1]) / 2), (wall_[i][0], yr - .9, wall_[i][1])], .13, 5, density=.2)
        (a, b), (c_, d_) = rim[i], rim[i + 1]
        L_ = math.hypot(c_ - a, d_ - b)
        if L_ < 3:
            continue
        x, z = (a + c_) / 2, (b + d_) / 2
        n_ = max(1, int(L_ / 3.4))
        for j in range(n_):
            t = (j + .5) / n_
            lx, lz = a + (c_ - a) * t, b + (d_ - b) * t
            r = math.hypot(lx, lz)
            ry = math.degrees(math.atan2(-lx, -lz))
            S.box('black', lx, yr + .28, lz, 2.0, .5, .3, ry, bottom=True)
            glow(S, lx - lx / r * .17, yr + .33, lz - lz / r * .17, 1.85, .4, .02, '#f4f8ff', 9, ry=ry), S.effect('glow', lx - lx / r * .5, yr + .5, lz - lz / r * .5, 4.2, c='#cfe0ff')
        S.area(x * .97, yr + .3, z * .97, L_, .6, 1500 * L_ / 7, '#f3f7ff', to=(-x * .62, -yr - .3, -z * .62))
    # the sky-side light of the rim falls on the upper tier too
    for x, z in ((0, 27), (0, -27), (35, 0), (-35, 0), (30, 22), (-30, 22), (30, -22), (-30, -22)):
        S.point(x, yr - .8, z, 700, '#e6eeff', r=.6)

    # ---- scoreboards at both ends
    for s, v in ((1, 3), (-1, 0)):
        x = s * (X + .1)
        S.box('black', x, 5.0, 0, .5, 5.6, 11.4, bottom=True, bevel=.03), led(S, x - s * .3, 7.95, 0, 10.8, 4.6, -s * 90, v, 420, '#2f6bff', '#ff4a5e', t=3, light='#8fb0ff', level=.7)
        for q in (-3.6, 3.6):
            S.box('steel', x + s * .3, 0, q, .3, 5.0, .3), S.solid_box(x, q, .7, .7)
        S.box('navy', x - s * .28, 5.06, 0, .06, .5, 11.2, bottom=True), S.box('gold', x - s * .3, 5.62, 0, .05, .04, 11.2, bottom=True)
    # hanging club banners on the wall
    for i, (x, z, ry) in enumerate([(s * 30.45, z, -s * 90) for s in (-1, 1) for z in (-9.6, 9.6)] + [(x, s * 22.45, 180 if s > 0 else 0) for s in (-1, 1) for x in (-20, -16.6, 16.6, 20)]):
        S.effect('flag', x, 3.05, z, 1.5, 2.6, ry=ry, v=1, t=i, c=NAVY if i % 2 else RED, c2='#ffffff')

    # ---- main gate (west) and the players' tunnel (east)
    for s, name in ((-1, 'gate'), (1, 'tunnel')):
        x = s * 29.2
        S.box('navy', x, 2.75, 0, 2.6, .5, 6.0, bottom=True, bevel=.02), S.box('gold', x - s * 1.31, 2.72, 0, .03, .04, 6.0, bottom=True)
        for q in (-2.85, 2.85):
            S.box('navy', x, 0, q, 2.6, 2.75, .3), S.solid_box(x, q, 2.6, .3)
        for q in (-1.6, 0, 1.6):
            glow(S, x, 2.71, q, 1.8, .02, .1, '#fff0d8', 6), S.area(x, 2.66, q, 1.8, .15, 70, '#fff0d8')
        S.box('black', s * 30.6, 0, 0, .1, 2.75, 5.4)
        if s < 0:
            for q in (-1.35, 0, 1.35):
                S.box('steel', s * 30.52, .02, q, .05, 2.6, 1.2), S.box('glass', s * 30.48, .1, q, .02, 2.4, 1.05, alpha=.2)
            for q in (-4.6, 4.6):
                S.prop('turnstile', -27.6, q, 90), S.solid_box(-27.6, q, 1.6, 1.6)
        else:
            S.floor('carpet', 23.6, 30.5, -2.4, 2.4, .012)
            for q in np.linspace(.6, 5.6, 4):
                a = np.linspace(0, math.pi, 13)
                S.tube('white', np.stack([np.full(13, 28.0 - q * .8), 2.35 * np.sin(a), 2.45 * np.cos(a)], 1), .05, 6)
            a = np.linspace(.0, math.pi, 13)
            S.patch('navy', np.stack([np.stack([np.full(13, xx), 2.33 * np.sin(a), 2.43 * np.cos(a)], 1) for xx in (23.6, 28.0)]), out=(26, 0, 0), smooth=True), S.patch('red', np.stack([np.stack([np.full(13, xx), 2.3 * np.sin(a), 2.4 * np.cos(a)], 1) for xx in (23.6, 28.0)]), out=(26, 0, 0), inwards=True, smooth=True)
            for q in (-2.5, 2.5):
                S.solid(23.6, 28.2, q - .12, q + .12)
            for q in (24.6, 27):
                S.point(q, 2.0, 0, 26, '#fff0d8')

    # ---- VIP lounge on the north deck, food stands on the south deck
    hy = H_(4)
    for s in (-1, 1):
        S.box('carpet', s * 6.7, hy, 20.4, 5.0, .012, 2.6), S.prop('sofamid', s * 6.7, 20.15, 180, hy + .012, s=1.32), S.solid_box(s * 6.7, 20.45, 2.6, .55)
        for q in (-1.9, 1.9):
            S.prop('bistrotable', s * 6.7 + q, 20.0, 0, hy, s=.8), S.solid_box(s * 6.7 + q, 20.0, .5, .5), S.prop('wineglass', s * 6.7 + q, 20.0, 0, hy + .6)
        for q in (-2.45, 2.45):
            S.prop('pachira', s * 6.7 + q, 21.2, q * 50, hy, s=.9), S.solid_box(s * 6.7 + q, 21.2, .5, .5)
        S.area(s * 6.7, hy + 2.55, 20.6, 4.4, .3, 90, '#ffe2bd'), S.box('navy', s * 6.7, hy + 2.6, 21.2, 5.4, .16, 2.6, bottom=True), glow(S, s * 6.7, hy + 2.58, 19.95, 5.2, .02, .05, '#ffe2bd', 6)
        for q in (-2.6, 2.6):
            S.cyl('white', s * 6.7 + q, hy, 20.05, .05, 2.6, 8), S.solid_box(s * 6.7 + q, 20.05, .2, .2)
    S.cushion('v', .5)
    S.box('navy', 0, hy, 20.7, 4.2, 1.05, .65, bevel=.02), S.box('gloss', 0, hy + 1.05, 20.65, 4.4, .05, .8, bottom=True), S.solid_box(0, 20.7, 4.3, .7), S.solid(-2.2, 2.2, 20.4, 21.9), S.prop('barshelf', 0, 21.7, 180, hy, s=1.2), glow(S, 0, hy + 1.0, 20.36, 4.1, .02, .02, '#ffd08a', 5)
    S.prop('bottleset', -1.4, 20.7, 180, hy + 1.1), S.prop('cocktail', .6, 20.6, 0, hy + 1.1), S.prop('cocktail', .9, 20.7, 0, hy + 1.1), S.area(0, hy + 2.6, 21.0, 3.5, .3, 60, '#ffd8a8')
    for k, (x, m) in enumerate(((-9, 'burger'), (0, 'popcornbox'), (9, 'pizza'))):
        S.box('red' if k % 2 == 0 else 'navy', x, hy, -20.5, 4.0, 1.05, .7, bevel=.02), S.box('gloss', x, hy + 1.05, -20.45, 4.2, .05, .85, bottom=True), S.solid(x - 2.2, x + 2.2, -21.9, -20.1)
        S.box('white', x, hy + 2.35, -20.9, 4.4, .5, 1.9, bottom=True), S.box('red' if k % 2 == 0 else 'navy', x, hy + 2.3, -19.95, 4.44, .6, .06, bottom=True)
        for q in (-2.1, 2.1):
            S.box('white', x + q, hy, -21.0, .12, 2.4, 1.7)
        S.box('wall', x, hy, -21.8, 4.2, 2.4, .1, tint='#e8ecf4'), S.area(x, hy + 2.3, -20.9, 3.8, .8, 90, '#fff0dc'), glow(S, x, hy + 2.29, -20.6, 3.6, .02, .12, '#fff4e4', 7)
        for i, q in enumerate((-1.4, -.5, .5, 1.4)):
            S.prop([m, 'takeaway', m, 'bottlesb'][i], x + q, -20.4, i * 50, hy + 1.1, s=1.3 if m != 'popcornbox' else 1.0)
        S.prop('fridge', x + 1.5, -21.4, 0, hy), S.prop('chalkboard', x - 1.2, -21.7, 0, hy + 1.35, s=.8)
        if k != 1:
            for q in (-2.9, 2.9):
                S.prop('bistrotable', x + q * .95, -19.2, 0, hy, s=.85), S.solid_box(x + q * .95, -19.2, .55, .55)

    # ---- the corners: training ground, camera platform, fan corner, team store
    for x, z in ((26.8, 18.6), (26.8, -18.6), (-26.8, 18.6), (-26.8, -18.6)):
        S.prop('floodlights', x, z, math.degrees(math.atan2(-x, -z)), s=1.7), S.solid_box(x, z, 1.4, 1.4), S.effect('glow', x - x * .01, 3.5, z - z * .015, 2.6, c='#dfe8ff'), S.spot(x, 3.5, z, 0, 0, 0, 900, '#f0f5ff', 70)
    S.box('black', 18.6, .9, 16.6, 2.6, .1, 2.2, bottom=True), S.solid_box(18.6, 16.6, 2.7, 2.3)
    for a in (-1.2, 1.2):
        for b in (-1.0, 1.0):
            S.box('steel', 18.6 + a, 0, 16.6 + b, .08, .9, .08), S.tube('steel', [(18.6 + a, 1, 16.6 + b), (18.6 + a, 1.95, 16.6 + b)], .02, 5)
    S.prop('videocam', 18.4, 16.3, 215, 1.0, s=1.0), S.prop('officechair', 19.1, 17.0, 215, 1.0)
    for x, z, ry in ((21.6, 18.3, 0), (22.5, 18.4, 10), (21.9, 19.2, 90)):
        S.prop('flightcase', x, z, ry, s=1.1), S.solid_box(x, z, 1.0, .7)
    S.prop('speakera', 16.4, 20.0, 200), S.solid_box(16.4, 20, .8, .8)
    S.disc('grass', 19.6, .012, -17.0, 3.6, 32)
    for i in range(6):
        S.lathe('red', 17.6 + i * .8, .0, -15.4 - .5 * (i % 2), [(.16, .012), (.15, .03), (.05, .32), (.03, .33)], 10, tint='#f08a2a')
    for i in range(7):
        S.prop('football', 21.2 + .24 * (i % 4) + .1 * (i // 4), -18.6 - .22 * (i // 4), i * 40, .012)
    for a, b, l_ in ((18.0, -19.4, 2.4), (21.0, -19.6, 2.4)):
        S.tube('white', [(a, .01, b), (a, 1.2, b), (a + l_, 1.2, b), (a + l_, .01, b)], .03, 6), S.solid_box(a + l_ / 2, b, l_, .2)
    for i, x in enumerate((-22.6, -18.4)):
        S.prop('stall', x, 18.2, 180, s=1.1), S.solid_box(x, 18.3, 3.2, 1.8)
        for q in (-1, -.3, .4, 1):
            S.prop('football' if i else 'bag1', x + q, 17.9, q * 60, .82, s=1.0 if i else .7)
        S.point(x, 2.2, 18.0, 60, '#ffd8a8')
    for x, z in ((-17.4, -16.0), (-20.4, -18.4)):
        S.prop('foosball', x, z, 20 if x > -19 else 100), S.solid_box(x, z, 1.7, 1.6)
    led(S, -16.4, 2.0, -21.9, 3.4, 1.9, 0, 3, 90, t=9, light='#a8c0ff'), S.box('black', -16.4, 1.0, -22.0, 3.6, 2.1, .12, bottom=True)
    for x, z in ((-15.2, -14.6), (15.2, -14.6), (15.2, 14.4), (-15.2, 14.6), (-24.8, 9.6), (-24.8, -9.6)):
        S.prop('trash', x, z, 0, s=.85), S.solid_box(x, z, .5, .5)
    for x in (-25.4,):
        for z in (-12.4, 12.4):
            planter(S, x, z, 2.6, .7, .55, 0, 'wall', ['plantbush', 'fern', 'tree_bush2'], s=.9, gap=.6)
    return S
