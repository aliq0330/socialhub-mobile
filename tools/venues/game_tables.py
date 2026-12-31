"""The game tables of the café, made here: python game_tables.py <work dir>. Same intermediate files as convert.py.
  okeytable   square, one player on each side: rim, green cloth, four racks with a hand each (faces from our own okey game), stacks, thrown tiles, tea
  cardtable   the same table with blue cloth, four hands of coloured cards and two piles
  tavlatable  the small square table for two
  teaglass    a slim-waisted glass of tea on its saucer
  brassdome   a spun brass lamp shade with its bulb, hung from its top
Built with x right, y away from the player, z up; turned into the models' axes at the end."""
import json, math, os, sys
import numpy as np
from PIL import Image, ImageDraw

WORK = sys.argv[1]
ASSETS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets')
R = np.random.default_rng(4)
P_ = 1024
# places on the shared picture (pixels): the 53 faces on top, plain colours in a row, wood and cloth below
WOOD, WOOD2, CLOTH = (0, 512, 400, 512), (412, 512, 200, 512), (624, 512, 400, 512)
PLAIN = {k: i for i, k in enumerate(['ivory', 'ivoryside', 'tea', 'china', 'red', 'brass', 'sugar', 'dark'])}
PLAINC = ['#efe6cf', '#d9c9a4', '#6e1203', '#f4f0e8', '#a3141c', '#d9ad62', '#fbf8f2', '#1d120c']
PLAINR = [.22, .3, .04, .12, .15, .25, .6, .5]


def picture(cards=False):
    c = Image.new('RGB', (P_, P_), '#efe6cf')
    n = np.zeros((P_, P_, 3))
    n[..., :2], n[..., 2] = .5, .22
    c.paste(Image.open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'okey', 'tiles_atlas.png')).convert('RGB').resize((1024, 1288), Image.LANCZOS).crop((0, 0, 1024, 368)), (0, 0))
    if cards:  # five cards of 128 x 184: four colours and a back, no letters
        d = ImageDraw.Draw(c)
        for i, h in enumerate(['#d8323c', '#2f6fd0', '#2f9e55', '#eeb52c', '#23233a']):
            x = i * 128
            d.rectangle((x, 0, x + 127, 183), fill='#fbf7ee')
            d.rounded_rectangle((x + 9, 9, x + 118, 174), 14, fill=h)
            e = Image.new('L', (128, 184), 0)
            ImageDraw.Draw(e).ellipse((22, 34, 106, 150), fill=255)
            e = e.rotate(-24, center=(64, 92))
            c.paste('#fbf7ee' if i < 4 else '#d9ad62', (x, 0), e)
            d.regular_polygon((x + 64, 92, 26), 4 if i % 2 else 3 if i == 0 else 6, fill=h)
    for i, (h, r) in enumerate(zip(PLAINC, PLAINR)):
        c.paste(h, (i * 128, 384, i * 128 + 128, 504))
        n[384:504, i * 128:i * 128 + 128, 2] = r
    T = f'{ASSETS}/venues/textures/'

    def put(rect, tex, crop, tint, rough, bump):
        x, y, w, h = rect
        a = Image.open(T + tex + '.jpg').convert('RGB')
        b = Image.open(T + tex + '_n.jpg').convert('RGB').resize(a.size)
        s = crop
        a = np.asarray(a.crop((0, 0, int(w * s), int(h * s))).resize((w, h), Image.LANCZOS), float) / 255 * np.array(tint)
        b = np.asarray(b.crop((0, 0, int(w * s), int(h * s))).resize((w, h), Image.LANCZOS), float) / 255
        c.paste(Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)), (x, y))
        n[y:y + h, x:x + w, :2] = (b[..., :2] - .5) * bump + .5
        n[y:y + h, x:x + w, 2] = np.clip(rough + (b[..., 2] - .5) * .5, .05, 1)
    put(WOOD, 'walnutfine', 1.4, (.62, .47, .38), .3, 1)
    put(WOOD2, 'walnutfine', 1.2, (.36, .26, .21), .32, 1)
    put(CLOTH, 'felt', .5, (.13, .22, .52) if cards else (.10, .47, .33), .92, 1.6)
    return c, n


class Mesh:
    def __init__(self):
        self.P, self.N, self.U, self.V, self.T, self.K = [], [], [], [], [], []
        self.n = 0
        self.at = [np.eye(3), np.zeros(3)]

    def place(self, x=0, y=0, z=0, rz=0, rx=0):
        c, s = math.cos(rz), math.sin(rz)
        d, e = math.cos(rx), math.sin(rx)
        return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]]) @ np.array([[1, 0, 0], [0, d, -e], [0, e, d]]), np.array([x, y, z], float)

    def add(self, p, n, uv, t, metal=0, glow=0, k=0, m=None):
        p, n = np.asarray(p, float), np.asarray(n, float)
        for A, b in ((m if isinstance(m, list) else [m]) if m else []):
            p, n = p @ A.T + b, n @ A.T
        self.P.append(p), self.N.append(n), self.U.append(np.asarray(uv, float) / P_)
        self.V.append(np.repeat([[metal, glow, 1]], len(p), 0))
        t = np.asarray(t) + self.n
        self.T.append(t), self.K.append(np.full(len(t), k))
        self.n += len(p)

    def plain(self, name, n):
        i = PLAIN[name]
        return np.repeat([[i * 128 + 64, 444]], n, 0)

    def box(self, x0, x1, y0, y1, z0, z1, mat, m=None, sides='xXyYzZ', metal=0, b=0.0):
        """mat: a plain colour, or a wood rectangle (the grain runs along the longest side). b: a rounded edge on top."""
        lo, hi = np.array([x0, y0, z0], float), np.array([x1, y1, z1], float)
        size = hi - lo
        for a, name in enumerate('xyz'):
            for s, ch in ((0, name), (1, name.upper())):
                if ch not in sides:
                    continue
                u, v = [i for i in range(3) if i != a]
                if size[u] < size[v]:
                    u, v = v, u
                q = np.repeat([lo.copy()], 4, 0)
                q[:, a] = hi[a] if s else lo[a]
                q[[1, 2], u] = hi[u]
                q[[2, 3], v] = hi[v]
                n = np.zeros((4, 3))
                n[:, a] = 1 if s else -1
                if b:
                    if a == 2 and s:
                        q[:, :2] = np.clip(q[:, :2], lo[:2] + b, hi[:2] - b)
                    elif a != 2:
                        q[:, 2] = np.minimum(q[:, 2], hi[2] - b)
                if isinstance(mat, str):
                    uv = self.plain(mat, 4)
                else:
                    X, Y, W, H = mat
                    # 1.1 m of wood on the picture's width
                    k = W / 1.1
                    ox = R.uniform(0, max(0, W - 4 - min(size[u] * k, W - 4))) + 2
                    oy = R.uniform(0, max(0, H - 4 - min(size[v] * k, H - 4))) + 2
                    uv = np.array([[X + ox + min((p[u] - lo[u]) * k, W - 4), Y + oy + min((p[v] - lo[v]) * k, H - 4)] for p in q])
                self.add(q, n, uv, [(0, 1, 2), (0, 2, 3)], metal, m=m)
        if b:
            e = [(x0, x0 + b, y0, y0 + b), (x1, x1 - b, y0, y0 + b), (x1, x1 - b, y1, y1 - b), (x0, x0 + b, y1, y1 - b)]
            for i in range(4):
                A, B = e[i], e[(i + 1) % 4]
                q = np.array([(A[0], A[2], z1 - b), (B[0], B[2], z1 - b), (B[1], B[3], z1), (A[1], A[3], z1)])
                n = np.array([0, 0, .7]) + .7 * np.array([(0, -1, 0), (1, 0, 0), (0, 1, 0), (-1, 0, 0)][i])
                uv = self.plain(mat, 4) if isinstance(mat, str) else np.array([[mat[0] + 6, mat[1] + 6], [mat[0] + mat[2] - 6, mat[1] + 6], [mat[0] + mat[2] - 6, mat[1] + 9], [mat[0] + 6, mat[1] + 9]])
                self.add(q, np.repeat([n], 4, 0), uv, [(0, 1, 2), (0, 2, 3)], metal, m=m)

    def lathe(self, prof, mat, seg=14, m=None, metal=0, glow=0, k=0):
        pr = np.asarray(prof, float)
        a = np.linspace(0, 2 * math.pi, seg + 1)
        d = np.gradient(pr, axis=0)
        nr = np.stack([d[:, 1], -d[:, 0]], 1)
        nr /= np.maximum(np.linalg.norm(nr, axis=1, keepdims=True), 1e-9)
        p = np.array([(r * math.cos(t), r * math.sin(t), z) for r, z in pr for t in a])
        n = np.array([(u * math.cos(t), u * math.sin(t), w) for u, w in nr for t in a])
        s = seg + 1
        t = [q for i in range(len(pr) - 1) for j in range(seg) for q in ((i * s + j, i * s + j + 1, (i + 1) * s + j + 1), (i * s + j, (i + 1) * s + j + 1, (i + 1) * s + j))]
        self.add(p, n, self.plain(mat, len(p)), t, metal, glow, k, m)

    def save(self, name):
        P, N, U, V, T, K = map(np.concatenate, (self.P, self.N, self.U, self.V, self.T, self.K))
        g = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
        flip = (g * N[T].sum(1)).sum(1) < 0
        T[flip] = T[flip][:, ::-1]
        ax = lambda q: np.stack([q[:, 0], q[:, 2], -q[:, 1]], 1)
        P, N = ax(P), ax(N)
        # tables shade themselves: a little darker underneath and under the racks
        np.savez(f'{WORK}/{name}.npz', p=P.astype(np.float32).ravel(), n=N.astype(np.float32).ravel(), uv=U.astype(np.float32).ravel(), v=V.astype(np.float32).ravel(), t=T.astype(np.uint32).ravel(), k=K.astype(np.int32))
        json.dump(dict(tris=len(T), size=[round(float(v), 3) for v in np.ptp(P, 0)], rough=.3, cut=False, nr=True, mats=[]), open(f'{WORK}/{name}.json', 'w'))
        c, n = PIC
        c.save(f'{WORK}/{name}_c.png')
        Image.fromarray((np.clip(n, 0, 1) * 255 + .5).astype(np.uint8)).save(f'{WORK}/{name}_n.png')
        print(name, len(T), [round(float(v), 2) for v in np.ptp(P, 0)])


PIC = picture()
TW, TH, TD = .030, .043, .011


def glass(M, x, y, z, m=None, seg=12):
    ms = [M.place(x, y, z, R.uniform(0, 6))] + (m or [])
    M.lathe([(.001, .002), (.034, .003), (.055, .011), (.0565, .013), (.053, .0125), (.036, .0062), (.001, .0052)], 'china', seg + 4, ms)
    M.lathe([(.043, .0094), (.050, .0119)], 'red', seg + 4, [M.place(0, 0, .0006)] + ms)
    # tea up to the neck, then the clear rim
    M.lathe([(.001, .0075), (.0185, .0085), (.0212, .022), (.0162, .047), (.0186, .066), (.0195, .0715), (.001, .0715)], 'tea', seg, ms, glow=.03)
    M.lathe([(.0205, .006), (.0226, .022), (.0176, .047), (.0200, .067), (.0245, .087)], 'sugar', seg, ms, k=2)
    M.lathe([(.0246, .0868), (.0235, .0876)], 'brass', seg, ms, metal=.8)
    for a, b in ((.037, .0), (.036, .017)):
        M.box(a - .006, a + .006, b - .008, b + .008, .0085, .0185, 'sugar', ms, sides='xXyYZ')
    M.box(-.05, .046, -.039, -.036, .0135, .0147, 'brass', ms, metal=.85)
    M.lathe([(.001, 0), (.009, .001), (.001, .0025)], 'brass', 8, [M.place(.05, -.0375, .013)] + ms, metal=.85)


def tile(M, i, m, face='y'):
    """A tile standing on its lower edge with its face towards -y; i None: only its back is seen."""
    a, b, d = TW / 2 - .0006, TH, TD
    M.box(-a, a, 0, d, 0, b, 'ivory', m, sides='xXYZ')
    M.box(-a, a, d * .62, d + .0003, 0, b + .0003, 'ivoryside', m, sides='Z')
    q = [(-a, 0, 0), (a, 0, 0), (a, 0, b), (-a, 0, b)]
    if i is None:
        uv = M.plain('ivory', 4)
    else:
        c, r = i % 16, i // 16
        x0, x1, y0, y1 = c * 64 + 3, c * 64 + 61, r * 92 + 3, r * 92 + 88
        uv = [(x0, y1), (x1, y1), (x1, y0), (x0, y0)]
    M.add(q, [(0, -1, 0)] * 4, uv, [(0, 1, 2), (0, 2, 3)], m=m)


def legs(M, a, h, w, foot=.035):
    for sx in (-1, 1):
        for sy in (-1, 1):
            c = a - w / 2 - .012
            n = 5
            P = []
            # square legs that taper to a brass shoe
            for z, r in ((foot, w * .33), (h - .11, w * .5), (h, w * .5)):
                P.append([(sx * c + x * r, sy * c + y * r, z) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
            for i in range(2):
                for j in range(4):
                    k = (j + 1) % 4
                    q = [P[i][j], P[i][k], P[i + 1][k], P[i + 1][j]]
                    nn = [(0, -1, 0), (1, 0, 0), (0, 1, 0), (-1, 0, 0)][j]
                    X, Y, W, H = WOOD2
                    o = R.uniform(0, 120)
                    M.add(q, [nn] * 4, [(X + 6, Y + o + 12), (X + 6, Y + o), (X + 190, Y + o), (X + 190, Y + o + 12)] if i == 0 else [(X + 6, Y + o + 12), (X + 6, Y + o), (X + 40, Y + o), (X + 40, Y + o + 12)], [(0, 1, 2), (0, 2, 3)])
            r = w * .345
            M.box(sx * c - r, sx * c + r, sy * c - r, sy * c + r, 0, foot, 'brass', sides='xXyYZ', metal=.85)


def frame(M):
    a, h = .52, .74
    legs(M, a - .03, h - .03, .064)
    for s in (-1, 1):
        lo, hi = sorted((s * (a - .055), s * (a - .08)))
        M.box(-a + .1, a - .1, lo, hi, h - .115, h - .03, WOOD2)
        M.box(lo, hi, -a + .1, a - .1, h - .115, h - .03, WOOD2)
        lo, hi = sorted((s * a, s * (a - .058)))
        M.box(-a, a, lo, hi, h - .034, h + .009, WOOD, b=.007)
        M.box(lo, hi, -a + .058, a - .058, h - .034, h + .009, WOOD, sides='xXzZ', b=.007)
        # a thin line of brass between wood and cloth
        lo, hi = sorted((s * (a - .058), s * (a - .071)))
        M.box(-a + .058, a - .058, lo, hi, h, h + .0045, 'brass', metal=.85, sides='yYZ')
        M.box(lo, hi, -a + .071, a - .071, h, h + .0045, 'brass', metal=.85, sides='xXZ')
    X, Y, W, H = CLOTH
    b = a - .056
    M.add([(-b, -b, h - .0004), (b, -b, h - .0004), (b, b, h - .0004), (-b, b, h - .0004)], [(0, 0, 1)] * 4, [(X + 2, Y + 2), (X + W - 2, Y + 2), (X + W - 2, Y + H - 2), (X + 2, Y + H - 2)], [(0, 1, 2), (0, 2, 3)])
    g = np.linspace(-b + .012, b - .012, 15)
    M.add([(x, y, h) for y in g for x in g], [(0, 0, 1)] * 225, [(X + 2 + (x + b) / 2 / b * (W - 4), Y + 2 + (y + b) / 2 / b * (H - 4)) for y in g for x in g],
          [t for j in range(14) for i in range(14) for t in ((j * 15 + i, j * 15 + i + 1, j * 15 + i + 16), (j * 15 + i, j * 15 + i + 16, j * 15 + i + 15))])
    M.add([(-b, -b, h - .03), (b, -b, h - .03), (b, b, h - .03), (-b, b, h - .03)], [(0, 0, -1)] * 4, M.plain('dark', 4), [(0, 1, 2), (0, 2, 3)])
    return h


def okey():
    M = Mesh()
    h = frame(M)
    for k in range(4):
        s = M.place(rz=k * math.pi / 2)
        r = [M.place(0, -.352, h), s]
        L = .255
        pr = np.array([(-.055, 0), (-.055, .013), (-.018, .013), (-.012, .036), (.022, .036), (.031, .071), (.044, .071), (.052, 0)])
        for (y0, z0), (y1, z1) in zip(pr, pr[1:]):
            n = np.array([0, -(z1 - z0), y1 - y0])
            n = n / np.linalg.norm(n)
            wx, wy = WOOD[0], WOOD[1] + 40 * k
            v = R.uniform(0, 380 - 40 * k)
            M.add([(-L, y0, z0), (L, y0, z0), (L, y1, z1), (-L, y1, z1)], [n] * 4, [(wx + 8, wy + v), (wx + 190, wy + v), (wx + 190, wy + v + 14), (wx + 8, wy + v + 14)], [(0, 1, 2), (0, 2, 3)], m=r)
        for sx in (-1, 1):
            M.add([(sx * L, y, z) for y, z in pr], [(sx, 0, 0)] * 8, [(WOOD2[0] + 20 + y * 300, WOOD2[1] + 60 + z * 300) for y, z in pr], [(0, 1, 7), (1, 2, 7), (2, 3, 7), (3, 4, 7), (4, 6, 7), (4, 5, 6)], m=r)
        # a hand: a run, a group of three, loose tiles; some lie on the lower step
        base, first = int(R.integers(4)), int(R.integers(0, 8))
        v = int(R.integers(13))
        hand = [base * 13 + first + i for i in range(4)] + [-1] + [c * 13 + v for c in R.permutation(4)[:3]] + [-1] + [int(q) for q in R.integers(0, 52, 3)]
        low = [((base + 1) % 4) * 13 + 7 + i for i in range(3)] + [-1, -1, int(R.integers(52))]
        for ids, x, y, z, lean in ((hand, -.205, .010, .0365, -.2), (low, -.17, -.026, .0135, -.22)):
            for i in ids:
                if i >= 0:
                    tile(M, i, [M.place(x, y, z, R.uniform(-.012, .012), lean)] + r)
                x += TW + .0012
        # thrown tiles lie at the corner to the right
        for j in range(2):
            tile(M, int(R.integers(52)), [M.place(.275 + R.uniform(-.004, .004), -.245 + R.uniform(-.004, .004), h + .0005 + TD * (j + 1), R.uniform(-.07, .07), -math.pi / 2), s])
        if k != 2:
            glass(M, -.385, -.385, h, [s])
    for i in range(6):
        n = 5 if i % 3 else 4
        for j in range(n):
            x, y = -.105 + i * .037 + R.uniform(-.001, .001), .0 + (i % 2) * .002
            M.box(x - TW / 2, x + TW / 2, y - TH / 2, y + TH / 2, h + .0004 + TD * j, h + TD * (j + 1) - .0004, 'ivory', sides='xXyYZ' if j == n - 1 else 'xXyY')
    tile(M, 28, [M.place(-.165, -.02, h + .0005 + TD, .05, -math.pi / 2)])
    M.save('okeytable')


def tavla():
    M = Mesh()
    a, h = .36, .72
    legs(M, a - .02, h - .03, .052)
    for s in (-1, 1):
        lo, hi = sorted((s * (a - .04), s * (a - .06)))
        M.box(-a + .075, a - .075, lo, hi, h - .1, h - .03, WOOD2)
        M.box(lo, hi, -a + .075, a - .075, h - .1, h - .03, WOOD2)
    M.box(-a, a, -a, a, h - .032, h, WOOD, b=.008)
    M.save('tavlatable')


def card(M, i, m):
    """A card of 58 x 88 mm; its picture (0 to 3 a colour, 4 the back) looks along -y."""
    a, b = .029, .088
    q = [(-a, 0, 0), (a, 0, 0), (a, 0, b), (-a, 0, b)]
    for j, y, n in ((i, 0, -1), (4, .0012, 1)):
        M.add([(p[0], y, p[2]) for p in q], [(0, n, 0)] * 4, [(j * 128 + u, v) for u, v in ((3, 181), (125, 181), (125, 3), (3, 3))], [(0, 1, 2), (0, 2, 3)], m=m)


def cards():
    M = Mesh()
    h = frame(M)
    for k in range(4):
        s = M.place(rz=k * math.pi / 2)
        n = 7
        for i in range(n):  # a fan that stands on the cloth, leaning towards its player
            t = (i - (n - 1) / 2) * .16
            c = M.place(rz=0)
            turn = (np.array([[math.cos(t), 0, math.sin(t)], [0, 1, 0], [-math.sin(t), 0, math.cos(t)]]), np.array([math.sin(t) * .11, -i * .0016, 0.0]))
            card(M, int(R.integers(4)), [turn, M.place(0, -.33, h + .012, 0, -.42), s])
        if k != 2:
            glass(M, -.385, -.385, h, [s])
    for j in range(9):  # the pile to draw from and the open one
        card(M, 4, [M.place(-.07 + R.uniform(-.001, .001), .044, h + .002 + j * .0022, R.uniform(-.03, .03), -math.pi / 2)])
    for j in range(5):
        card(M, int(R.integers(4)), [M.place(.06 + R.uniform(-.006, .006), .044 + R.uniform(-.006, .006), h + .002 + j * .0018, R.uniform(-.5, .5), -math.pi / 2)])
    M.save('cardtable')


okey()
tavla()
PIC = picture(True)
cards()
PIC = picture()
M = Mesh()
glass(M, 0, 0, 0, seg=14)
M.save('teaglass')

M = Mesh()
out = [(.21, -.30), (.212, -.292), (.196, -.245), (.165, -.20), (.12, -.155), (.075, -.12), (.045, -.095), (.036, -.07), (.036, -.03), (.022, -.02), (.012, 0)]
M.lathe(out, 'brass', 40, metal=.95)
M.lathe([(r * .97, z + .003) for r, z in out[7:1:-1]] + [(.206, -.296), (.21, -.30)], 'china', 32)
M.lathe([(.001, -.262), (.022, -.256), (.034, -.235), (.034, -.21), (.02, -.18), (.014, -.15)], 'sugar', 14, glow=1)
M.save('brassdome')
