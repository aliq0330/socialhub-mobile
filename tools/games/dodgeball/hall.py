"""
Yakan Top: the sports hall, made here from numbers (no foreign model or picture), with its light baked in Cycles (docs/DODGEBALL.md).
  python tools/games/dodgeball/hall.py <work folder> <repository> [preview|bake]      (Python with bpy 5, numpy, pillow)
The light picture holds three lights in its three colours: red = the lamps of the hall, green = the neon of the blue half, blue = the neon of the red
half. The game adds them up in any colour and strength it likes (`view/hall.ts`): moods, and the flash of a hit, without a single lamp.
Blender: x right, y into the hall, z up; the game: x, z = -y.
"""
import bpy, math, os, sys, time
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
W, REPO, MODE = sys.argv[1], sys.argv[2], (sys.argv[3] if len(sys.argv) > 3 else 'preview')
OUT = f'{REPO}/assets/games/dodgeball'
os.makedirs(W, exist_ok=True)
t0 = time.time()
BX, BZ = 5.75, 9.75  # BOARDS in engine/court.ts
rng = np.random.default_rng(4)

# ------------------------------------------------------------------ pictures
N = 1024; C = N // 4
atlas = Image.new('RGB', (N, N), '#20283F')
def tile(i, draw):
    """Drawn twice as large, then made small: clean edges."""
    im = Image.new('RGB', (C * 2, C * 2)); draw(ImageDraw.Draw(im), im, C * 2); im = im.resize((C, C), Image.LANCZOS); atlas.paste(im, ((i % 4) * C, (i // 4) * C))
def flat(c): return lambda d, im, n: d.rectangle((0, 0, n, n), fill=c)
def seats(d, im, n):
    d.rectangle((0, 0, n, n), fill='#26304F')
    for i in range(4): x = i * n // 4; d.rounded_rectangle((x + 14, 60, x + n // 4 - 14, n - 40), 26, fill='#3A4A7A'); d.rounded_rectangle((x + 24, 74, x + n // 4 - 24, n // 2), 18, fill='#4A5E98')
def wall(d, im, n):
    d.rectangle((0, 0, n, n), fill='#3A4570')
    for i in range(8):
        x = i * n // 8; d.rectangle((x, 0, x + 5, n), fill='#2B3458'); d.rectangle((x + 5, 0, x + 9, n), fill='#4B588C')
    for j in range(2, 14):
        for i in range(8):
            for k in (18, 40): d.ellipse((i * n // 8 + k, j * n // 16, i * n // 8 + k + 6, j * n // 16 + 6), fill='#2F395F')
def board(a, b, mark):
    def go(d, im, n):
        d.rectangle((0, 0, n, n), fill=a)
        for i in range(-2, 6): x = i * n // 4; d.polygon([(x, n), (x + n // 8, n), (x + n // 8 + n // 2, 0), (x + n // 2, 0)], fill=b)
        d.rectangle((0, 0, n, 26), fill='#FFFFFF'); d.rectangle((0, n - 26, n, n), fill='#FFFFFF')
        if mark: r = n // 5; m = n // 2; d.ellipse((m - r - 14, m - r - 14, m + r + 14, m + r + 14), fill='#FFFFFF'); ball(d, m, m, r, a)
    return go
def ball(d, x, y, r, c):
    d.ellipse((x - r, y - r, x + r, y + r), fill=c); w = max(6, r // 9)
    d.arc((x - r * 1.9, y - r, x - r * .1, y + r), -62, 62, fill='#FFFFFF', width=w); d.arc((x + r * .1, y - r, x + r * 1.9, y + r), 118, 242, fill='#FFFFFF', width=w); d.line((x - r, y, x + r, y), fill='#FFFFFF', width=w)
def banner(a, b):
    def go(d, im, n):
        d.rectangle((0, 0, n, n), fill=a); m = n // 2
        for k in range(3): y = n * (.62 + k * .13); d.polygon([(0, y), (m, y + n * .12), (n, y), (n, y + n * .06), (m, y + n * .18), (0, y + n * .06)], fill=b)
        r = n // 5; d.ellipse((m - r - 16, n * .3 - r - 16, m + r + 16, n * .3 + r + 16), fill='#FFFFFF'); ball(d, m, int(n * .3), r, b)
    return go
def truss(d, im, n):
    d.rectangle((0, 0, n, n), fill='#151A2C'); d.rectangle((0, 0, n, 50), fill='#8792B5'); d.rectangle((0, n - 50, n, n), fill='#8792B5')
    for i in range(4): x = i * n // 4; d.line((x, n - 25, x + n // 8, 25), fill='#7480A6', width=26); d.line((x + n // 8, 25, x + n // 4, n - 25), fill='#7480A6', width=26)
def pad(c, e):
    def go(d, im, n):
        d.rectangle((0, 0, n, n), fill=c)
        for i in range(4):
            for j in range(4): d.rounded_rectangle((i * n // 4 + 8, j * n // 4 + 8, (i + 1) * n // 4 - 8, (j + 1) * n // 4 - 8), 24, outline=e, width=7)
    return go
def rubber(d, im, n):
    d.rectangle((0, 0, n, n), fill='#2C3552'); p = rng.integers(0, n, (2600, 2))
    for i, (x, y) in enumerate(p): d.ellipse((x, y, x + 5, y + 5), fill=['#3B4872', '#232B45', '#46568A'][i % 3])
def door(d, im, n):
    d.rectangle((0, 0, n, n), fill='#1B2138'); d.rectangle((n * .08, n * .06, n * .48, n), fill='#53628F'); d.rectangle((n * .52, n * .06, n * .92, n), fill='#53628F')
    for x in (.18, .62): d.rounded_rectangle((n * x, n * .16, n * (x + .2), n * .44), 16, fill='#BFD7FF')
NAMES = dict(seats=0, wall=1, blue=2, red=3, bannerb=4, bannerr=5, truss=6, rubber=7, padb=8, padr=9, step=10, white=11, wood=12, door=13, dark=14, boardw=15)
for name, d in dict(seats=seats, wall=wall, blue=board('#1E62FF', '#1650DA', True), red=board('#FF2F4E', '#D81F3C', True), bannerb=banner('#1C55E0', '#7FC2FF'), bannerr=banner('#E22442', '#FFB08F'), truss=truss, rubber=rubber, padb=pad('#2A6BFF', '#6FA0FF'), padr=pad('#FF3B56', '#FF8A97'), step=flat('#38446E'), white=flat('#E9EEFA'), wood=flat('#B98452'), door=door, dark=flat('#161B2E'), boardw=board('#F2B705', '#FFD34D', True)).items(): tile(NAMES[name], d)
atlas.save(f'{OUT}/hall.jpg', quality=88)

# the paint of the court: red = the field of paint, green = lines, blue = planks (their light and dark)
FW, FH = 1024, 1736  # 11.5 x 19.5 m
S = FW / (2 * BX); up = 2
def px(x, z): return ((x + BX) * S * up, (z + BZ) * S * up)
paint = Image.new('L', (FW * up, FH * up), 0); line = Image.new('L', (FW * up, FH * up), 0); p, l = ImageDraw.Draw(paint), ImageDraw.Draw(line)
def rect(d, x0, z0, x1, z1, fill, r=0): a, b = px(x0, z0), px(x1, z1); d.rounded_rectangle((*a, *b), r * S * up, fill=fill)
CX, CZ, LW = 5.25, 9.25, .035
rect(p, -BX, -BZ, BX, BZ, 90)
rect(p, -CX, -CZ, CX, CZ, 0)
for s in (-1, 1): z0, z1 = sorted((s * 2.6, s * CZ)); rect(p, -CX, z0, CX, z1, 255)
def ring(d, r, w, fill): a, b = px(-r, -r), px(r, r); d.ellipse((*a, *b), outline=fill, width=int(w * S * up))
a, b = px(-1.7, -1.7), px(1.7, 1.7); p.ellipse((*a, *b), fill=0)
for z in (-CZ, CZ): rect(l, -CX - LW, z - LW, CX + LW, z + LW, 255)
for x in (-CX, CX): rect(l, x - LW, -CZ, x + LW, CZ, 255)
rect(l, -CX, -.05, CX, .05, 255); ring(l, 1.7, .07, 255)
for z in (-2.6, 2.6):
    for k in range(14): x = -CX + k * .75 + .1; rect(l, x, z - LW, x + .5, z + LW, 255)
# the ball in the middle, and arrows of paint behind the attack line
r = 1.05; c = np.array(px(0, 0)); ball(l, *[int(v) for v in c], int(r * S * up), 150)
for s in (-1, 1):
    for k in range(3):
        z = s * (5.0 + k * .62); w, h, t = 1.25, .55, .22
        p.polygon([px(-w, z + s * h), px(0, z), px(w, z + s * h), px(w, z + s * (h + t)), px(0, z + s * t), px(-w, z + s * (h + t))], fill=150)
planks = np.zeros((FH, FW)); n = 84; edges = np.linspace(0, FW, n + 1).astype(int)
for i in range(n):
    y = -rng.integers(0, 260)
    while y < FH:
        h = rng.integers(150, 330); v = rng.normal(150, 22); a, b = max(0, y), min(FH, y + h)
        if b > a:
            w = edges[i + 1] - edges[i]; g = np.interp(np.arange(b - a), np.arange(0, b - a + 12, 12), rng.normal(0, 7, len(np.arange(0, b - a + 12, 12))))
            planks[a:b, edges[i]:edges[i + 1]] = v + g[:, None] + rng.normal(0, 5, (1, w)); planks[b - 1:b, edges[i]:edges[i + 1]] -= 40
        y += h
    planks[:, edges[i]] -= 26
small = lambda im: np.asarray(im.resize((FW, FH), Image.LANCZOS), float)
Image.fromarray(np.stack([small(paint), small(line), np.clip(planks, 0, 255)], 2).astype(np.uint8)).save(f'{OUT}/court.jpg', quality=86, subsampling=0)

# ------------------------------------------------------------------ the shapes
bpy.ops.wm.read_factory_settings(use_empty=True); scene = bpy.context.scene
groups = {}
def quad(g, p, name, r=(0, 0, 1, 1)):
    """p = lower left, lower right, upper right, upper left seen from its front; r = the part of the tile."""
    i = NAMES[name]; e = .012; u0, v0 = (i % 4) / 4, 1 - (i // 4 + 1) / 4
    q = lambda u, v: (u0 + (e + (1 - 2 * e) * u) / 4, v0 + (e + (1 - 2 * e) * v) / 4)
    groups.setdefault(g, []).append((p, [q(r[0], r[1]), q(r[2], r[1]), q(r[2], r[3]), q(r[0], r[3])]))
def turn(p, yaw, to=(0, 0, 0)): c, s = math.cos(yaw), math.sin(yaw); return [(x * c - y * s + to[0], x * s + y * c + to[1], z + to[2]) for x, y, z in p]
def box(g, lo, hi, faces, yaw=0, to=(0, 0, 0)):
    (x0, y0, z0), (x1, y1, z1) = lo, hi
    P = dict(front=[(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)], back=[(x1, y1, z0), (x0, y1, z0), (x0, y1, z1), (x1, y1, z1)], left=[(x0, y1, z0), (x0, y0, z0), (x0, y0, z1), (x0, y1, z1)], right=[(x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1)], top=[(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], under=[(x0, y1, z0), (x1, y1, z0), (x1, y0, z0), (x0, y0, z0)])
    for side, pic in faces.items(): name, r = pic if isinstance(pic, tuple) else (pic, (0, 0, 1, 1)); quad(g, turn(P[side], yaw, to), name, r)
def row(g, yaw, to, a, b, y0, y1, z0, z1, front, top, w=2.0):
    """A long box along local x, cut into pieces so that the picture repeats; its front looks to -y."""
    n = max(1, round((b - a) / w)); d = (b - a) / n
    for i in range(n):
        x0, x1 = a + i * d, a + (i + 1) * d
        if front: quad(g, turn([(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)], yaw, to), *(front if isinstance(front, tuple) else (front,)))
        if top: quad(g, turn([(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], yaw, to), *(top if isinstance(top, tuple) else (top,)))
half = lambda y: 'b' if y < 0 else 'r'   # team 0 (blue) is at game z > 0 = Blender y < 0
B = .55
# boards round the court, in the colour of their half
for s in (-1, 1):
    t = 'blue' if s < 0 else 'red'
    for x, yaw in ((-BX - .1, math.pi / 2), (BX + .1, -math.pi / 2)):
        # along the side: local x runs along y
        for k in range(5):
            y0, y1 = sorted((s * (k * 1.95), s * (k * 1.95 + 1.95))); pic = t if k != 2 else 'boardw'
            inner = [(x, y1, 0), (x, y0, 0), (x, y0, B), (x, y1, B)] if x > 0 else [(x, y0, 0), (x, y1, 0), (x, y1, B), (x, y0, B)]
            quad('hall', inner[::1] if x < 0 else inner, pic, (0, .18, 1, .82) if False else (0, 0, 1, 1))
            o = x + math.copysign(.14, x); outer = [(o, y0, 0), (o, y1, 0), (o, y1, B), (o, y0, B)] if x > 0 else [(o, y1, 0), (o, y0, 0), (o, y0, B), (o, y1, B)]
            quad('hall', outer, 'dark'); quad('hall', [(min(x, o), y0, B), (max(x, o), y0, B), (max(x, o), y1, B), (min(x, o), y1, B)], 'white')
            quad('neon' + half(s), [(o + math.copysign(.004, x), y0, .08), (o + math.copysign(.004, x), y1, .08), (o + math.copysign(.004, x), y1, .16), (o + math.copysign(.004, x), y0, .16)][::1 if x > 0 else -1], 'white')
    y = s * (BZ + .1)
    for k in range(6):
        x0, x1 = -BX - .1 + k * (2 * BX + .2) / 6, -BX - .1 + (k + 1) * (2 * BX + .2) / 6; pic = t if k not in (0, 5) else 'boardw'
        front = [(x0, y, 0), (x1, y, 0), (x1, y, B), (x0, y, B)]; quad('hall', front if s > 0 else [(x1, y, 0), (x0, y, 0), (x0, y, B), (x1, y, B)], pic)
        o = y + s * .14; quad('hall', [(x1, o, 0), (x0, o, 0), (x0, o, B), (x1, o, B)] if s > 0 else [(x0, o, 0), (x1, o, 0), (x1, o, B), (x0, o, B)], 'dark'); quad('hall', [(x0, min(y, o), B), (x1, min(y, o), B), (x1, max(y, o), B), (x0, max(y, o), B)], 'white')
# the rubber floor round the court
for x0, x1, y0, y1 in ((-13, -BX - .1, -17, 17), (BX + .1, 13, -17, 17), (-BX - .1, BX + .1, -17, -BZ - .1), (-BX - .1, BX + .1, BZ + .1, 17)):
    nx, ny = max(1, round((x1 - x0) / 2.4)), max(1, round((y1 - y0) / 2.4))
    for i in range(nx):
        for j in range(ny): a, b, c, d = x0 + (x1 - x0) * i / nx, x0 + (x1 - x0) * (i + 1) / nx, y0 + (y1 - y0) * j / ny, y0 + (y1 - y0) * (j + 1) / ny; quad('hall', [(a, c, 0), (b, c, 0), (b, d, 0), (a, d, 0)], 'rubber')
# benches for who is out
for x in (-1, 1):
    for s in (-1, 1):
        y0, y1 = sorted((s * 1.4, s * 6.0)); p = 'padb' if s < 0 else 'padr'
        box('hall', (min(x * 7.05, x * 7.5), y0, .3), (max(x * 7.05, x * 7.5), y1, .44), dict(front=(p, (0, 0, .3, .1)), back=(p, (0, 0, .3, .1)), left=(p, (0, 0, 1, .12)), right=(p, (0, 0, 1, .12)), top=(p, (0, 0, 1, .25))))
        for y in (y0 + .3, (y0 + y1) / 2, y1 - .3): box('hall', (min(x * 7.12, x * 7.42), y - .06, 0), (max(x * 7.12, x * 7.42), y + .06, .3), {k: 'dark' for k in ('front', 'back', 'left', 'right')})
# the stands: steps with seats; the places of the crowd are computed by the same numbers in view/hall.ts
ROWS, RISE, DEEP = 6, .5, .85
def stand(yaw, to, a, b, neon):
    for r in range(ROWS):
        y0, z1 = r * DEEP, .75 + r * RISE
        row('hall', yaw, to, a, b, y0, y0 + DEEP, (0 if r == 0 else z1 - RISE), z1, 'step' if r else ('wall', (0, 0, 1, .4)), ('seats', (0, 0, 1, 1)), 2.0)
        if r == 0: row('neon' + neon, yaw, to, a, b, -.006, 0, z1 - .1, z1 - .03, 'white', None, 4)
        for x, k in ((a, 'left'), (b, 'right')): box('hall', (x, y0, 0), (x, y0 + DEEP, z1), {k: ('wall', (0, 0, .4, .4))}, yaw, to)
    y0, z1 = ROWS * DEEP, .75 + (ROWS - 1) * RISE
    row('hall', yaw, to, a, b, y0, y0 + .1, z1, z1 + .8, 'step', None, 4)
for s in (-1, 1):
    stand(0 if s > 0 else math.pi, (0, s * 11.6, 0), -7.4, 7.4, half(s))
    for x in (-1, 1): a, b = sorted((0, 9.4 * x * -s)); stand(-math.pi / 2 if x > 0 else math.pi / 2, (x * 8.1, 0, 0), a, b, half(s))
# corners: towers with a light column
for x in (-1, 1):
    for s in (-1, 1):
        t = 'padb' if s < 0 else 'padr'; q = 1.7
        c = [(x * 8.1, s * 9.6), (x * 7.6, s * 11.4)]; (ax, ay), (bx, by) = c if x * s > 0 else c[::-1]
        quad('hall', [(ax, ay, 0), (bx, by, 0), (bx, by, 7), (ax, ay, 7)][::1], 'wall'); mx, my = (ax + bx) / 2, (ay + by) / 2; dx, dy = (bx - ax), (by - ay); n = math.hypot(dx, dy); ux, uy = dx / n, dy / n; nx, ny = uy, -ux
        for k, w in ((-1, .06), (1, .06)): cx, cy = mx + ux * k * .62 + nx * .02, my + uy * k * .62 + ny * .02; quad('neon' + half(s), [(cx - ux * w, cy - uy * w, .3), (cx + ux * w, cy + uy * w, .3), (cx + ux * w, cy + uy * w, 6.4), (cx - ux * w, cy - uy * w, 6.4)], 'white')
        quad('hall', [(mx - ux * .5 + nx * .03, my - uy * .5 + ny * .03, 3.0), (mx + ux * .5 + nx * .03, my + uy * .5 + ny * .03, 3.0), (mx + ux * .5 + nx * .03, my + uy * .5 + ny * .03, 5.6), (mx - ux * .5 + nx * .03, my - uy * .5 + ny * .03, 5.6)], 'bannerb' if s < 0 else 'bannerr')
        quad('hall', [(mx - ux * .5 + nx * .03, my - uy * .5 + ny * .03, 0), (mx + ux * .5 + nx * .03, my + uy * .5 + ny * .03, 0), (mx + ux * .5 + nx * .03, my + uy * .5 + ny * .03, 2.1), (mx - ux * .5 + nx * .03, my - uy * .5 + ny * .03, 2.1)], 'door')
# walls behind the stands, a ceiling, trusses with lamps
HT = 9.2
for s in (-1, 1):
    for yaw, d, a, b in ((0 if s > 0 else math.pi, 16.9, -13.2, 13.2), (math.pi / 2 * -s, 13.2, -16.9, 16.9)):
        to = (0, s * d, 0) if d == 16.9 else (s * d, 0, 0)
        row('hall', yaw, to, a, b, 0, 0, 0, HT - 2.8, 'wall', None, 5.2); row('hall', yaw, to, a, b, 0, 0, HT - 2.8, HT, 'dark', None, 6.6)
        if d == 16.9: row('neon' + half(s), yaw, to, a, b, -.02, 0, HT - 2.86, HT - 2.72, 'white', None, 6.6)
        else:
            for q in (-1, 1): c, e = sorted((0, q * 16.9 * (1 if s > 0 else -1))); row('neon' + half(-(q)), yaw, to, c, e, -.02, 0, HT - 2.86, HT - 2.72, 'white', None, 5)
row('hall', 0, (0, 0, 0), -13.2, 13.2, -16.9, 16.9, HT, HT, None, None)
quad('hall', [(-13.2, 16.9, HT), (13.2, 16.9, HT), (13.2, -16.9, HT), (-13.2, -16.9, HT)], 'dark')
TRUSS = (-12, -7.2, -2.4, 2.4, 7.2, 12)
for y in TRUSS:
    for e in (-.22, .22):
        for i in range(8): x0, x1 = -13 + i * 3.25, -13 + (i + 1) * 3.25; q = [(x0, y + e, 7.35), (x1, y + e, 7.35), (x1, y + e, 7.95), (x0, y + e, 7.95)]; quad('hall', q if e < 0 else [q[1], q[0], q[3], q[2]], 'truss')
    quad('hall', [(-13, y + .22, 7.35), (13, y + .22, 7.35), (13, y - .22, 7.35), (-13, y - .22, 7.35)], 'step')
LAMPS = [(x, y) for y in TRUSS for x in (-7.4, -3.2, 3.2, 7.4)]
for x, y in LAMPS:
    box('hall', (x - .62, y - .34, 7.02), (x + .62, y + .34, 7.36), dict(front='step', back='step', left='step', right='step')); quad('lamp', [(x - .56, y + .28, 7.01), (x + .56, y + .28, 7.01), (x + .56, y - .28, 7.01), (x - .56, y - .28, 7.01)], 'white')
# the cube above the middle: a frame round four screens, with a place for the rounds won (`view/hall.ts` lights them)
box('hall', (-1.5, -1.5, 5.3), (1.5, 1.5, 7.35), dict(front='dark', back='dark', left='dark', right='dark', under='step'))
for k in range(4):
    yaw = k * math.pi / 2; quad('screen', turn([(-1.4, -1.51, 5.42), (1.4, -1.51, 5.42), (1.4, -1.51, 7.2), (-1.4, -1.51, 7.2)], yaw), 'white')
    for z0, z1 in ((5.3, 5.36), (7.28, 7.34)): quad('lamp', turn([(-1.5, -1.515, z0), (1.5, -1.515, z0), (1.5, -1.515, z1), (-1.5, -1.515, z1)], yaw), 'white')
# banners: over the side stands from the trusses, and on the walls behind the ends
for y in (-12, -7.2, -2.4, 2.4, 7.2, 12):
    for x in (-10.4, 10.4):
        n = 'bannerb' if y < 0 else 'bannerr'; q = [(x - .7, y, 5.2), (x + .7, y, 5.2), (x + .7, y, 7.35), (x - .7, y, 7.35)]
        quad('hall', [(a, b - .24, c) for a, b, c in q], n); quad('hall', [(a, b + .24, c) for a, b, c in (q[1], q[0], q[3], q[2])], n)
for s in (-1, 1):
    for x in (-8.4, -4.2, 0, 4.2, 8.4): n = 'bannerb' if s < 0 else 'bannerr'; y = s * 16.86; q = [(x - .95, y, 3.9), (x + .95, y, 3.9), (x + .95, y, 6.25), (x - .95, y, 6.25)]; quad('hall', q if s > 0 else [q[1], q[0], q[3], q[2]], n)
# the court itself
v = [(-BX - .1, -BZ - .1, 0), (BX + .1, -BZ - .1, 0), (BX + .1, BZ + .1, 0), (-BX - .1, BZ + .1, 0)]
quad('court', v, 'wood')

# ------------------------------------------------------------------ to Blender
def material(name, picture=None, color=(.8, .8, .8)):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = .8; b.inputs['Specular IOR Level'].default_value = 0
    if picture: t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(picture); u = nt.nodes.new('ShaderNodeUVMap'); u.uv_map = 'UVMap'; nt.links.new(u.outputs[0], t.inputs[0]); nt.links.new(t.outputs[0], b.inputs['Base Color'])
    else: b.inputs['Base Color'].default_value = (*color, 1)
    return m
M = dict(hall=material('hall', f'{OUT}/hall.jpg'), court=material('court', color=(.42, .4, .42)))
for n, c in dict(lamp=(1, 1, 1), neonb=(.2, .4, 1), neonr=(1, .2, .3), screen=(.02, .02, .05)).items(): M[n] = material(n, color=c)
objs = {}
for g, parts in groups.items():
    v = [tuple(q) for p, _ in parts for q in p]; f = [tuple(range(i * 4, i * 4 + 4)) for i in range(len(parts))]; uv = np.array([q for _, u in parts for q in u], float)
    me = bpy.data.meshes.new(g); me.from_pydata(v, [], f); me.materials.append(M[g]); l = me.uv_layers.new(name='UVMap'); idx = np.empty(len(me.loops), int); me.loops.foreach_get('vertex_index', idx); l.data.foreach_set('uv', uv[idx].ravel()); me.validate(); ob = bpy.data.objects.new(g, me); scene.collection.objects.link(ob); objs[g] = ob
    print(g, len(parts) * 2, 'triangles')
co = objs['court'].data; uvs = np.array([((co.vertices[l.vertex_index].co.x + BX) / (2 * BX), (co.vertices[l.vertex_index].co.y + BZ) / (2 * BZ)) for l in co.loops]); co.uv_layers['UVMap'].data.foreach_set('uv', uvs.ravel())

# ------------------------------------------------------------------ light
wd = bpy.data.worlds.new('w'); scene.world = wd; wd.use_nodes = True; bg = wd.node_tree.nodes['Background']; bg.inputs[1].default_value = 0
lights = []
def lamp(energy, to, size, size_y, rot=(0, 0, 0), kind='RECTANGLE', spread=math.pi, color=(1, 1, 1)):
    d = bpy.data.lights.new('l', 'AREA'); d.energy = energy; d.shape = kind; d.size = size; d.size_y = size_y; d.spread = spread; d.color = color; o = bpy.data.objects.new('l', d); o.location = to; o.rotation_euler = rot; scene.collection.objects.link(o); lights.append(o)
def mood(which):
    for o in lights: bpy.data.objects.remove(o)
    lights.clear(); bg.inputs[1].default_value = 0
    if which in ('hall', 'all'):
        for x, y in LAMPS: lamp(150 if abs(x) < 5 else 95, (x, y, 6.98), 1.1, .55, spread=math.radians(125))
        lamp(90, (0, 0, 4.9), 20, 28, (math.pi, 0, 0))  # what the floor throws back at the ceiling
        bg.inputs[0].default_value = (1, 1, 1, 1); bg.inputs[1].default_value = .16
    for k, s in (('b', -1), ('r', 1)):
        if which not in (k, 'all'): continue
        c = (1, 1, 1) if which != 'all' else ((.25, .5, 1) if k == 'b' else (1, .25, .35))
        for x in (-1, 1):
            lamp(26, (x * 6.1, s * 4.9, .12), 9.6, .1, (0, math.radians(-90 * x), math.pi / 2) if False else (math.pi / 2, 0, -x * math.pi / 2), color=c)            # under the boards, outwards
            lamp(60, (x * 7.95, s * 4.9, .7), 9, .1, (math.radians(50), 0, x * math.pi / 2), color=c)   # the lowest step of the side stands, down to the floor
            lamp(110, (x * 7.4, s * 10.3, 3.4), .3, 6, (math.pi / 2, 0, math.atan2(-x, s) ), color=c)       # the towers
            lamp(170, (x * 12.9, s * 8.4, HT - 3.0), 16, .3, (math.radians(35), 0, x * math.pi / 2), color=c)
        lamp(90, (0, s * 11.5, .7), 14, .1, (math.radians(50), 0, 0 if s < 0 else math.pi), color=c) if False else lamp(90, (0, s * 11.5, .7), 14, .1, (math.radians(50), 0, math.pi if s > 0 else 0), color=c)
        lamp(420, (0, s * 16.6, HT - 3.0), 24, .4, (math.radians(35), 0, math.pi if s > 0 else 0), color=c)
scene.render.engine = 'CYCLES'; scene.cycles.device = 'CPU'; scene.cycles.use_denoising = True; scene.cycles.max_bounces = 4; scene.cycles.diffuse_bounces = 3; scene.cycles.sample_clamp_indirect = 3
objs['lamp'].visible_shadow = False
if MODE == 'preview':
    for n, c, e in (('lamp', (1, 1, 1), 6), ('neonb', (.15, .4, 1), 5), ('neonr', (1, .12, .25), 5)):
        b = M[n].node_tree.nodes['Principled BSDF']; b.inputs['Emission Color'].default_value = (*c, 1); b.inputs['Emission Strength'].default_value = e; objs[n].visible_diffuse = False
    cam = bpy.data.cameras.new('c'); cam.lens_unit = 'FOV'; cam.angle = math.radians(62); ob = bpy.data.objects.new('c', cam); scene.collection.objects.link(ob); scene.camera = ob; scene.cycles.samples = 24
    for i, (to, rot, w, h) in enumerate([((0, -14.5, 5.6), (66, 0, 0), 960, 560), ((0, -15.2, 6.6), (64, 0, 0), 480, 900), ((6.5, -7, 1.8), (84, 0, 40), 960, 560)]):
        ob.location = to; ob.rotation_euler = [math.radians(a) for a in rot]; scene.render.resolution_x, scene.render.resolution_y = w, h; mood('all'); scene.render.filepath = f'{W}/view{i}.png'; bpy.ops.render.render(write_still=True)
    print('done', round(time.time() - t0)); sys.exit()

SETS = [('court', 512, 868), ('hall', 1024, 1024)]
for g in objs: objs[g].data.uv_layers.new(name='light')
for name, w, h in SETS:
    o = objs[name]; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; o.data.uv_layers['light'].active = True
    if name == 'court': o.data.uv_layers['light'].data.foreach_set('uv', uvs.ravel())
    else: bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=.001); bpy.ops.uv.smart_project(angle_limit=math.radians(40), island_margin=.003, area_weight=0, correct_aspect=True, scale_to_bounds=False); bpy.ops.object.mode_set(mode='OBJECT')
only = sys.argv[4:] or ['hall', 'b', 'r']
for which in only:
    mood(which)
    for name, w, h in SETS:
        im = bpy.data.images.new(f'{name}_{which}', w, h, float_buffer=True); o = objs[name]; nt = M[name].node_tree
        t = nt.nodes.get('bake') or nt.nodes.new('ShaderNodeTexImage'); t.name = 'bake'; t.image = im; u = nt.nodes.get('bakeuv') or nt.nodes.new('ShaderNodeUVMap'); u.name = 'bakeuv'; u.uv_map = 'light'; nt.links.new(u.outputs[0], t.inputs[0]); nt.nodes.active = t
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; scene.cycles.samples = 96; s = time.time()
        bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=4, margin_type='EXTEND', use_clear=True)
        px_ = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(px_); a = px_.reshape(h, w, 4)[::-1, :, :3].mean(2); np.save(f'{W}/light_{name}_{which}.npy', a); print(name, which, round(time.time() - s), 's', np.percentile(a, [5, 50, 95, 99.5]).round(3), flush=True)
if 'hall' in only:
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs.values(): o.data.uv_layers['UVMap'].active_render = True; o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=f'{OUT}/hall.glb', export_format='GLB', use_selection=True, export_materials='NONE', export_normals=False, export_texcoords=True, export_apply=True, export_yup=True)
print('done', round(time.time() - t0))
