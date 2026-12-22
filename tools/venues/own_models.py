"""Small models made here because no free one was good enough: python own_models.py <work dir>. Same intermediate files as convert.py."""
import json, math, sys
import numpy as np
from PIL import Image

WORK = sys.argv[1]


class M:
    """Collects tubes, boxes and pads; each piece takes one colour of a small palette (colour, metal, roughness is per model)."""

    def __init__(self, colors):
        self.c = colors
        self.P, self.N, self.U, self.V, self.T = [], [], [], [], []
        self.n = 0

    def add(self, p, n, t, c, metal=0, ao=1):
        p, n = np.asarray(p, float), np.asarray(n, float)
        self.P.append(p), self.N.append(n)
        self.U.append(np.repeat([[(c + .5) / len(self.c), .5]], len(p), 0))
        ao = np.broadcast_to(ao, len(p))
        self.V.append(np.stack([np.full(len(p), metal), np.zeros(len(p)), ao], 1))
        self.T.append(np.asarray(t) + self.n)
        self.n += len(p)

    def tube(self, pts, r, c, seg=6, metal=0):
        pts = np.asarray(pts, float)
        r = np.broadcast_to(r, len(pts))
        d = np.gradient(pts, axis=0)
        d /= np.linalg.norm(d, axis=1, keepdims=True)
        up = np.array([0, 0, 1.0]) if abs(d[0][2]) < .8 else np.array([1.0, 0, 0])
        a = np.linspace(0, 2 * math.pi, seg + 1)
        P, N = [], []
        for p, q, rr in zip(pts, d, r):
            s = np.cross(up, q)
            s /= np.linalg.norm(s)
            w = np.cross(q, s)
            n = np.outer(np.cos(a), s) + np.outer(np.sin(a), w)
            P.append(p + n * rr), N.append(n)
        k = seg + 1
        T = [(i * k + j, i * k + j + 1, (i + 1) * k + j + 1) for i in range(len(pts) - 1) for j in range(seg)] + [(i * k + j, (i + 1) * k + j + 1, (i + 1) * k + j) for i in range(len(pts) - 1) for j in range(seg)]
        self.add(np.concatenate(P), np.concatenate(N), T, c, metal)

    def pad(self, x, y, z, w, h, d, c, r=.02, metal=0, bow=0.0):
        """A box with a rounded upper edge; bow lifts its middle (cushions)."""
        def ring(i, yy):
            a = w / 2 - i
            b = d / 2 - i
            q = min(.03, a / 2, b / 2)
            return [(x + sx, yy, z + sz) for sx, sz in ((-a + q, -b), (a - q, -b), (a, -b + q), (a, b - q), (a - q, b), (-a + q, b), (-a, b - q), (-a, -b + q), (-a + q, -b))]
        rows = [ring(0, y), ring(0, y + h - r), ring(r * .35, y + h - r * .3), ring(r, y + h)]
        g = np.array(rows)
        m = np.array([x, y + h * .4, z])
        P = g.reshape(-1, 3)
        N = P - m
        N[:, 1] *= [0] * 18 + [.6] * 9 + [2.5] * 9
        N /= np.linalg.norm(N, axis=1, keepdims=True)
        T = []
        for i in range(3):
            for j in range(8):
                a, b = i * 9 + j, (i + 1) * 9 + j
                T += [(a, b, b + 1), (a, b + 1, a + 1)]
        self.add(P, N, T, c, metal)
        top = np.concatenate([g[3][:8], [[x, y + h + bow, z]]])
        self.add(top, np.repeat([[0, 1, 0]], 9, 0), [(8, (j + 1) % 8, j) for j in range(8)], c, metal)

    def save(self, name, rough):
        P, N, U, V, T = map(np.concatenate, (self.P, self.N, self.U, self.V, self.T))
        g = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
        flip = (g * N[T].sum(1)).sum(1) < 0
        T[flip] = T[flip][:, ::-1]
        np.savez(f'{WORK}/{name}.npz', p=P.astype(np.float32).ravel(), n=N.astype(np.float32).ravel(), uv=U.astype(np.float32).ravel(), v=V.astype(np.float32).ravel(), t=T.astype(np.uint32).ravel(), k=np.zeros(len(T), np.int32))
        size = [round(float(v), 3) for v in np.ptp(P, 0)]
        json.dump(dict(tris=len(T), size=size, rough=rough, cut=False, nr=False, mats=[]), open(f'{WORK}/{name}.json', 'w'))
        im = Image.new('RGB', (len(self.c) * 16, 16))
        for i, c in enumerate(self.c):
            im.paste(tuple(int(c[j:j + 2], 16) for j in (1, 3, 5)), (i * 16, 0, i * 16 + 16, 16))
        im.save(f'{WORK}/{name}_c.png')
        print(name, len(T), size)


# the slim gold banquet chair with bamboo joints and an ivory cushion
m = M(['#e3bd72', '#f6efe2'])
G = dict(metal=.85)
for sx in (-1, 1):
    x = sx * .185
    m.tube([(x * 1.08, 0, -.2), (x, .22, -.185), (x, .45, -.18), (x * 1.0, .7, -.2), (x, .93, -.245)], .0125, 0, **G)
    m.tube([(x * 1.05, 0, .205), (x, .22, .19), (x, .44, .185)], .0125, 0, **G)
    for y in (.17, .3):
        m.tube([(x * 1.02, y, -.19), (x * 1.02, y, .19)], .008, 0, 5, **G)
    m.tube([(x, .435, -.19), (x, .435, .19)], .012, 0, **G)
for z in (-.187, .19):
    for y in ((.3,) if z < 0 else (.17, .3)):
        m.tube([(-.185, y, z), (.185, y, z)], .008, 0, 5, **G)
    m.tube([(-.185, .435, z), (.185, .435, z)], .012, 0, **G)
for y, z in ((.92, -.243), (.86, -.229), (.6, -.19)):
    m.tube([(-.19, y, z), (0, y + (.012 if y > .9 else 0), z - .012), (.19, y, z)], .0115 if y > .9 else .008, 0, **G)
for i in range(6):
    x = -.13 + i * .052
    m.tube([(x, .6, -.193), (x, .86, -.236)], .0065, 0, 5, **G)
m.pad(0, .44, .005, .39, .05, .37, 1, .022, bow=.012)
m.save('chiavari', .28)
