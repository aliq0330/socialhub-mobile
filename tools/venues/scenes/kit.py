"""Building kit of the venue scenes. A scene file (cafe.py, park.py, ...) describes one venue in engine coordinates: x right, z forward, y up, metres,
headings in degrees (0 looks along +z, positive turns towards +x). The kit turns it into
  * the building: patches with texture coordinates in metres and their own place in the light map,
  * the furniture: copies of the models in assets/venues/models,
  * lamps for the light bake, moving effects for the app, solid boxes for the engine and boxes the camera must not look through.
Nothing here imports Blender: bake.py does the baking, build.mjs writes the files the app loads.
"""
import json, math, os
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
MODELS = json.load(open(os.path.join(HERE, '..', 'models.json')))
MODEL_FILES = os.environ.get('VENUE_WORK', '/tmp/va/work')  # the converted models' notes (convert.py)
RNG = np.random.default_rng(7)


def rgb(c):
    if isinstance(c, str):
        c = c.lstrip('#')
        return [int(c[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return list(c)


def lin(c):
    return [x ** 2.2 for x in rgb(c)]


class Mat:
    """One surface: a tiling picture (assets/venues/textures) or a plain colour, with its polish."""

    def __init__(self, name, tex=None, m=1.0, gloss=0.0, rough=0.4, metal=0.0, kind='surface', turn=False, tint='#ffffff', density=1.0, glow=0.0, double=False, picture=False, hangs=False):
        self.name, self.tex, self.m, self.gloss, self.rough, self.metal = name, tex, m, gloss, rough, metal
        self.kind, self.turn, self.tint, self.density, self.glow, self.double, self.picture, self.hangs = kind, turn, rgb(tint), density, glow, double, picture, hangs


class Scene:
    def __init__(self, venue, layouts):
        self.id = venue
        self.layout = layouts[venue]
        self.b = self.layout['bounds']
        self.mats = {}
        self.patches = []
        self.props = []
        self.lamps = []
        self.fx = []
        self.solids = []
        self.occ = []
        self.exposure = 1.0
        self.range = None
        self.size = 1024
        self.sky = None
        self.sun = None
        self.world = (0, 0, 0)
        self.fog = None
        self.room = [self.b['minX'], self.b['maxX'], 0, 4, self.b['minZ'], self.b['maxZ']]
        self.envat = None
        self.envbox = None
        self.envgain = 1.0
        self.samples = 96
        self.bounces = 5
        self.corner_samples = 256
        self.grid = 1.5
        self.gridat = 1.0
        self.hidden = []
        self.colliders_extra = []
        self.emit = 1.0  # how strongly glowing surfaces light the room
        self.key = 0.8  # brightness at head height after exposure (0.8 a bright day room, 0.2 a dark club)
        self.seat_tops = {}
        self.wb = 0.6  # how much of the lamps' common tint is taken out (0 none, 1 all)
        self.fine = False  # light on every corner of the furniture, bumps on the building, a sharper mirror picture (bake.py)
        self.ground = None  # height of the floor at (x, z), where it is not flat

    # ------------------------------------------------------------ surfaces
    def mat(self, name, *a, **k):
        m = Mat(name, *a, **k)
        self.mats[name] = m
        return m

    def patch(self, mat, grid, out=None, inwards=False, smooth=False, uv=None, tint=None, alpha=None, density=None, turn=None, lm=True):
        """A grid of points (rows, columns, xyz). `out`: a point the front looks away from (or towards, with inwards)."""
        m = self.mats[mat] if isinstance(mat, str) else mat
        g = np.asarray(grid, dtype=np.float64)
        du = np.gradient(g, axis=1)
        dv = np.gradient(g, axis=0)
        n = np.cross(dv, du)  # engine axes are left-handed (x right, y up, z forward)
        if g.shape[1] > 3 and np.allclose(g[:, 0], g[:, -1]):  # a closed ring: no seam where it meets itself
            du[:, 0] = du[:, -1] = (g[:, 1] - g[:, -2]) / 2
            n = np.cross(dv, du)
        ln = np.linalg.norm(n, axis=2, keepdims=True)
        n = n / np.maximum(ln, 1e-9)
        bad = ln[:, :, 0].max(1) < 1e-9  # a row that is one point (the middle of a disc, the tip of a dome) looks where its neighbour looks
        for i in np.flatnonzero(bad):
            j = i + 1 if i == 0 else i - 1
            m_ = n[j].mean(0)
            n[i] = m_ / max(np.linalg.norm(m_), 1e-9)
        if out is not None:
            c = g.reshape(-1, 3)
            d = ((c - np.asarray(out, float)) * n.reshape(-1, 3)).sum()
            if inwards:
                d = -d
            if d < 0:
                g = g[:, ::-1]
                n = -n[:, ::-1]
                if uv is not None:
                    uv = np.asarray(uv)[:, ::-1]
        lu = np.linalg.norm(np.diff(g, axis=1), axis=2)
        lv = np.linalg.norm(np.diff(g, axis=0), axis=2)
        U = np.concatenate([np.zeros((g.shape[0], 1)), np.cumsum(lu, 1)], 1)
        V = np.concatenate([np.zeros((1, g.shape[1])), np.cumsum(lv, 0)], 0)
        mu, mv = float(U[:, -1].max()), float(V[-1].max())
        if uv is None:
            an = np.abs(n.reshape(-1, 3).mean(0))
            flat = np.linalg.norm(n.reshape(-1, 3).mean(0)) > 0.98
            if flat and an.max() > 0.9:
                k = int(an.argmax())
                a, b = {0: (2, 1), 1: (0, 2), 2: (0, 1)}[k]
                uv = np.stack([g[:, :, a], g[:, :, b]], 2)
            else:
                uv = np.stack([np.repeat(U.max(0)[None], g.shape[0], 0), np.repeat(V.max(1)[:, None], g.shape[1], 1)], 2)
            t = m.turn if turn is None else (m.turn != turn)
            if t:
                uv = uv[:, :, ::-1]
            uv = uv / m.m
        t = rgb(tint) if tint is not None else m.tint
        self.patches.append(dict(mat=m.name, p=g, n=n, smooth=smooth, uv=np.asarray(uv, float), size=(mu, mv), rows=V.max(1) / max(mv, 1e-9), cols=U.max(0) / max(mu, 1e-9),
                                 tint=t, alpha=alpha, density=(density if density is not None else m.density), lm=lm and m.kind == 'surface'))

    def quad(self, mat, a, b, c, d, nu=1, nv=1, **k):
        """Corners in order around the rectangle; a-b is the first row."""
        a, b, c, d = (np.asarray(p, float) for p in (a, b, c, d))
        s = np.linspace(0, 1, nu + 1)[None, :, None]
        t = np.linspace(0, 1, nv + 1)[:, None, None]
        self.patch(mat, (a * (1 - s) + b * s) * (1 - t) + (d * (1 - s) + c * s) * t, **k)

    def floor(self, mat, x0, x1, z0, z1, y=0.0, up=True, cut=None, **k):
        """A horizontal rectangle, with rectangular holes left open (cut: list of x0,x1,z0,z1)."""
        for (a, b, c, d) in split((x0, x1, z0, z1), cut or []):
            self.quad(mat, (a, y, c), (b, y, c), (b, y, d), (a, y, d), out=(a, y - 1 if up else y + 1, c), **k)

    def wall(self, mat, x0, z0, x1, z1, y0, y1, face, holes=None, **k):
        """A standing rectangle from (x0,z0) to (x1,z1); `face`: a point it looks at. holes: list of (s0, s1, y0, y1), s in metres along the wall."""
        L = math.hypot(x1 - x0, z1 - z0)
        ux, uz = (x1 - x0) / L, (z1 - z0) / L
        for (a, b, c, d) in split((0, L, y0, y1), holes or []):
            P = lambda s, y: (x0 + ux * s, y, z0 + uz * s)
            self.quad(mat, P(a, c), P(b, c), P(b, d), P(a, d), out=(face[0], (c + d) / 2, face[1]), inwards=True, **k)

    def box(self, mat, x, y, z, w, h, d, ry=0, bevel=0.0, top=True, bottom=False, sides='nsew', topmat=None, solid=False, occ=False, tilt=None, **k):
        """A box standing on height y, centre (x, z). bevel: rounded-off edges (metres)."""
        R = rot(ry)
        O = np.array([x, y, z], float)
        c = O + [0, h / 2, 0]
        f = lambda px, py, pz: O + R @ np.array([px, py, pz], float)
        hw, hd = w / 2, d / 2
        if bevel > 0:
            b = min(bevel, hw * 0.49, hd * 0.49, h * 0.49)
            ring = lambda i, yy: [(-hw + i, yy, -hd + b), (-hw + b, yy, -hd + i), (hw - b, yy, -hd + i), (hw - i, yy, -hd + b), (hw - i, yy, hd - b), (hw - b, yy, hd - i), (-hw + b, yy, hd - i), (-hw + i, yy, hd - b), (-hw + i, yy, -hd + b)]
            rows = [ring(0, 0), ring(0, h - b), ring(b * 0.999, h)]
            if bottom:
                rows = [ring(b * 0.999, 0), ring(0, b)] + rows[1:]
            g = np.array([[f(*p) for p in r] for r in rows])
            self.patch(mat, g, out=c, **k)
            if top:
                i = b
                self.quad(topmat or mat, f(-hw + i, h, -hd + i), f(hw - i, h, -hd + i), f(hw - i, h, hd - i), f(-hw + i, h, hd - i), out=c, **k)
            if bottom:
                i = b
                self.quad(mat, f(-hw + i, 0, -hd + i), f(hw - i, 0, -hd + i), f(hw - i, 0, hd - i), f(-hw + i, 0, hd - i), out=c, **k)
        else:
            S = {'s': ((-hw, -hd), (hw, -hd)), 'e': ((hw, -hd), (hw, hd)), 'n': ((hw, hd), (-hw, hd)), 'w': ((-hw, hd), (-hw, -hd))}
            for s in sides:
                (ax, az), (bx, bz) = S[s]
                self.quad(mat, f(ax, 0, az), f(bx, 0, bz), f(bx, h, bz), f(ax, h, az), out=c, **k)
            if top:
                self.quad(topmat or mat, f(-hw, h, -hd), f(hw, h, -hd), f(hw, h, hd), f(-hw, h, hd), out=c, **k)
            if bottom:
                self.quad(mat, f(-hw, 0, -hd), f(hw, 0, -hd), f(hw, 0, hd), f(-hw, 0, hd), out=c, **k)
        if solid:
            self.solid_box(x, z, w, d, ry)
        if occ:
            self.occluder(x, z, w, d, y, y + h, ry)

    def lathe(self, mat, x, y, z, profile, seg=24, arc=(0, 360), cap=False, at=None, look=0, **k):
        """Turned shape: profile = [(radius, height), ...] from the bottom up. at, look: the shape lies on a wall there and grows along that heading."""
        a = np.radians(np.linspace(arc[0], arc[1], seg + 1))
        pr = np.array(profile, float)
        g = np.stack([x + np.outer(pr[:, 0], np.sin(a)), y + np.repeat(pr[:, 1][:, None], seg + 1, 1), z + np.outer(pr[:, 0], np.cos(a))], 2)
        flip = k.pop('inside', False)
        rmax = pr[:, 0].max()
        out = (x, y + pr[:, 1].mean(), z)
        g2 = g
        n_hint = out
        if at is not None:
            R = rot(look)
            lay = lambda q: np.asarray(at, float) + np.stack([q[..., 0], -q[..., 2], q[..., 1]], -1) @ R.T
            g2, n_hint = lay(g), tuple(lay(np.asarray(out, float)))
        self.patch(mat, g2, out=n_hint, inwards=flip, smooth=True, **k)
        _ = rmax

    def disc(self, mat, x, y, z, r, seg=32, up=True, inner=0.0, arc=(0, 360), **k):
        if inner == 0 and r > .8 and arc[1] - arc[0] == 360 and 'uv' not in k:
            # a big full disc is a square grid pulled round: its light map has no rays towards the middle
            n = max(4, int(math.ceil(seg / 4)))
            t = np.tan(np.linspace(-1, 1, n + 1) * math.pi / 4)
            u, v = np.meshgrid(t, t)
            f = np.maximum(np.abs(u), np.abs(v)) / np.maximum(np.hypot(u, v), 1e-9)
            g = np.stack([x + r * u * f, np.full(u.shape, y), z + r * v * f], 2)
            m_ = self.mats[mat] if isinstance(mat, str) else mat
            self.patch(mat, g, out=(x, y - 1 if up else y + 1, z), uv=g[:, :, [0, 2]] / m_.m, **k)
            return
        a = np.radians(np.linspace(arc[0], arc[1], seg + 1))
        g = np.stack([np.stack([x + q * np.sin(a), np.full(seg + 1, y), z + q * np.cos(a)], 1) for q in (inner, r)], 0)
        kk = self.mats[mat] if isinstance(mat, str) else mat
        uv = np.stack([g[:, :, 0], g[:, :, 2]], 2) / kk.m
        self.patch(mat, g, out=(x, y - 1 if up else y + 1, z), uv=uv, **k)

    def cyl(self, mat, x, y, z, r, h, seg=24, r2=None, top=True, bottom=False, solid=False, occ=False, bevel=0.0, **k):
        r2 = r if r2 is None else r2
        prof = [(r, 0), (r2, h)] if not bevel else [(r, 0), (r2, h - bevel), (r2 - bevel, h)]
        self.lathe(mat, x, y, z, prof, seg, **k)
        if top:
            self.disc(mat, x, y + h, z, r2 - bevel, seg, **k)
        if bottom:
            self.disc(mat, x, y, z, r, seg, up=False, **k)
        if solid:
            self.solid_box(x, z, r * 1.8, r * 1.8)
        if occ:
            self.occluder(x, z, r * 1.7, r * 1.7, y, y + h)

    def tube(self, mat, points, r, seg=8, closed=False, **k):
        P = np.asarray(points, float)
        T = np.gradient(P, axis=0) if not closed else np.roll(P, -1, 0) - np.roll(P, 1, 0)
        T /= np.maximum(np.linalg.norm(T, axis=1, keepdims=True), 1e-9)
        up = np.array([0, 1, 0.0]) if abs(T[0][1]) < 0.9 else np.array([1, 0, 0.0])
        rows = []
        a = np.linspace(0, 2 * math.pi, seg + 1)
        for p, t in zip(P, T):
            s = np.cross(up, t)
            s /= max(np.linalg.norm(s), 1e-9)
            q = np.cross(t, s)
            up = q
            rows.append(p + r * (np.outer(np.cos(a), s) + np.outer(np.sin(a), q)))
        if closed:
            rows.append(rows[0])
        g = np.array(rows)
        # the front looks away from the middle line
        mid = np.array([P[min(i, len(P) - 1)] for i in range(g.shape[0])])
        du = np.gradient(g, axis=1)
        dv = np.gradient(g, axis=0)
        n = np.cross(dv, du)
        if ((g - mid[:, None]) * n).sum() < 0:
            g = g[:, ::-1]
        self.patch(mat, g, smooth=True, **k)

    def curtain(self, mat, x0, z0, x1, z1, y0, y1, folds=8, depth=0.09, face=None, per=8, flare=0.0, **k):
        """Hanging cloth with real folds from (x0,z0) to (x1,z1)."""
        L = math.hypot(x1 - x0, z1 - z0)
        ux, uz = (x1 - x0) / L, (z1 - z0) / L
        nu = folds * per
        s = np.linspace(0, 1, nu + 1)
        ph = s * folds * 2 * math.pi
        rows = []
        for t in (0, 0.5, 1):
            y = y0 + (y1 - y0) * t
            amp = depth * (1 - 0.35 * t) * (1 + flare * (1 - t))
            off = amp * (np.sin(ph) + 0.25 * np.sin(ph * 2 + 1 + t))
            along = s * L + amp * 0.35 * np.cos(ph)
            rows.append(np.stack([x0 + ux * along - uz * off, np.full(nu + 1, y), z0 + uz * along + ux * off], 1))
        self.patch(mat, np.array(rows), out=(face[0], (y0 + y1) / 2, face[1]) if face else None, inwards=True, smooth=True, density=k.pop('density', 0.8), **k)

    def extrude(self, mat, poly, axis_from, axis_to, out=None, caps=True, smooth=False, **k):
        """A profile (list of [side, height]) pulled along a straight line on the ground from (x,z) to (x,z)."""
        (x0, z0), (x1, z1) = axis_from, axis_to
        L = math.hypot(x1 - x0, z1 - z0)
        ux, uz = (x1 - x0) / L, (z1 - z0) / L
        sx, sz = uz, -ux
        g = np.array([[(x0 + sx * s, y, z0 + sz * s), (x1 + sx * s, y, z1 + sz * s)] for s, y in poly])
        c = g.reshape(-1, 3).mean(0) if out is None else out
        self.patch(mat, g, out=c, smooth=smooth, **k)

    def picture(self, name, tex, x, y, z, w, h, ry, tint='#ffffff', gloss=0.0, glow=None, **k):
        """A picture (poster, painting, printed panel) that is shown once over its rectangle. Centre (x, y, z); it looks along ry."""
        if glow:
            name += '-lit'
            k.update(alpha=math.sqrt(glow / 16), lm=False)
        if name not in self.mats:
            self.mat(name, tex=tex, m=1, gloss=gloss, rough=0.2, kind='glow' if glow else 'surface', picture=True)
        R = rot(ry)
        c = np.array([x, y, z], float)
        P = [c + R @ np.array(p) for p in ((w / 2, -h / 2, 0), (-w / 2, -h / 2, 0), (-w / 2, h / 2, 0), (w / 2, h / 2, 0))]
        f = R @ np.array([0, 0, 1.0])
        uv = [[(0, 1), (1, 1)], [(0, 0), (1, 0)]]
        self.patch(name, [[P[0], P[1]], [P[3], P[2]]], out=c - f, uv=uv, tint=tint, **k)

    # ------------------------------------------------------------ things
    def prop(self, model, x, z, ry=0, y=0.0, s=1.0, solid=False, tilt=0.0, wind=False, occ=False, tint=None, pad=0.0, light=None, noshadow=False, hangs=False):
        """hangs: a low lamp; it dissolves where it would stand between the camera and the player."""
        if model not in MODELS:
            raise KeyError(model)
        self.props.append(dict(m=model, x=float(x), y=float(y), z=float(z), ry=float(ry), s=float(s), tilt=float(tilt), wind=wind, tint=rgb(tint) if tint else None, solid=solid, occ=occ, pad=pad, light=light, noshadow=noshadow, hangs=hangs))
        if solid:
            # what stands on the floor cannot be walked through: the model's own outline, a hand's breadth smaller
            (x0, z0), (x1, z1) = outline(model)
            a = math.radians(ry)
            cx, cz = -(x0 + x1) / 2 * s, (z0 + z1) / 2 * s
            self.solid_box(x + math.cos(a) * cx + math.sin(a) * cz, z - math.sin(a) * cx + math.cos(a) * cz, (x1 - x0) * s * .94, (z1 - z0) * s * .94, ry)

    def fit(self, model, size):
        """The scale that makes the model's largest side `size` metres."""
        note = os.path.join(MODEL_FILES, f'{model}.json')
        if os.path.exists(note):
            return round(size / max(json.load(open(note))['size']), 3)
        b = open(os.path.join(HERE, '..', '..', '..', 'assets', 'venues', 'models', f'{model}.glb'), 'rb').read()
        return round(size / max(json.loads(b[20:20 + int.from_bytes(b[12:16], 'little')])['nodes'][0]['scale']), 3)

    def seats(self, prefix, model, back=0.0, top=None, **k):
        """One chair at every seat whose id starts with the prefix. back: how far the chair's middle lies behind the seat point; top: height of the cushion."""
        n = 0
        for s in self.layout['seats']:
            if s['id'].startswith(prefix):
                a = s['rot']
                self.prop(model, s['x'] - math.sin(a) * back, s['z'] - math.cos(a) * back, math.degrees(a), **k)
                if top is not None:
                    self.seat_tops[s['id']] = top
                n += 1
        assert n, prefix

    def cushion(self, prefix, top):
        for s in self.layout['seats']:
            if s['id'].startswith(prefix):
                self.seat_tops[s['id']] = top

    def solid_box(self, x, z, w, d, ry=0):
        a = math.radians(ry)
        ww = abs(w * math.cos(a)) + abs(d * math.sin(a))
        dd = abs(w * math.sin(a)) + abs(d * math.cos(a))
        self.solids.append([x - ww / 2, x + ww / 2, z - dd / 2, z + dd / 2])

    def solid(self, x0, x1, z0, z1):
        self.solids.append([x0, x1, z0, z1])

    def occluder(self, x, z, w, d, y0, y1, ry=0):
        a = math.radians(ry)
        ww = abs(w * math.cos(a)) + abs(d * math.sin(a))
        dd = abs(w * math.sin(a)) + abs(d * math.cos(a))
        self.occ.append([x - ww / 2, x + ww / 2, y0, y1, z - dd / 2, z + dd / 2])

    # ------------------------------------------------------------ light
    def point(self, x, y, z, watts, color='#ffd9a8', r=0.08):
        self.lamps.append(dict(k='point', p=(x, y, z), w=watts, c=lin(color), r=r))

    def spot(self, x, y, z, tx, ty, tz, watts, color='#ffe2bd', angle=60, blend=0.6, r=0.06):
        self.lamps.append(dict(k='spot', p=(x, y, z), t=(tx, ty, tz), w=watts, c=lin(color), a=angle, b=blend, r=r))

    def area(self, x, y, z, w, d, watts, color='#ffffff', to=(0, -1, 0), spread=180):
        self.lamps.append(dict(k='area', p=(x, y, z), s=(w, d), t=(x + to[0], y + to[1], z + to[2]), w=watts, c=lin(color), sp=spread))

    def portal(self, x, y, z, w, h, to):
        """A window opening: tells the bake where the daylight comes in (less noise). `to` looks into the room."""
        self.lamps.append(dict(k='area', p=(x, y, z), s=(w, h), t=(x + to[0], y + to[1], z + to[2]), w=1, c=[1, 1, 1], sp=180, portal=True))

    # ------------------------------------------------------------ moving light in the app
    def effect(self, kind, x, y, z, sx=1, sy=1, sz=1, ry=0, rx=0, c='#ffffff', c2=None, v=0, t=0):
        self.fx.append(dict(k=kind, p=[round(x, 3), round(y, 3), round(-z, 3)], s=[round(sx, 3), round(sy, 3), round(sz, 3)], r=[round(math.pi - math.radians(ry), 4), round(rx, 4)],
                            c=[round(v_, 3) for v_ in lin(c)], c2=[round(v_, 3) for v_ in lin(c2 or c)], v=v, t=t))

    def shaft(self, a, b, way, length, color, level):
        """A sheet of sunlight in the dusty air: from the line a-b in a window along the sun's way."""
        a, b, way = np.asarray(a, float), np.asarray(b, float), np.asarray(way, float)
        way = way / np.linalg.norm(way)
        m = (a + b) / 2
        self.fx.append(dict(k='shaft', p=[round(m[0], 3), round(m[1], 3), round(-m[2], 3)], s=[round(float(np.linalg.norm(b - a)), 3), round(length, 3), 0], r=[0, 0],
                            c=[round(v * level, 3) for v in lin(color)], c2=[round(way[0], 4), round(way[1], 4), round(-way[2], 4)], v=0, t=round(float(a[2]), 2)))

    def aura(self, a, b, radius, color, v=1.0):
        """The shine around a line of light from a to b (engine points)."""
        a, b = np.asarray(a, float), np.asarray(b, float)
        d = b - a
        L = np.linalg.norm(d)
        d = d / L if L > 1e-6 else np.array([1.0, 0, 0])
        m = (a + b) / 2
        self.fx.append(dict(k='aura', p=[round(float(m[0]), 3), round(float(m[1]), 3), round(float(-m[2]), 3)], s=[round(float(L / 2), 3), round(radius, 3), 0], c=[round(q * v, 3) for q in lin(color)], c2=[round(float(d[0]), 3), round(float(d[1]), 3), round(float(-d[2]), 3)]))

    def bulbs(self, points, size=0.34, color='#ffd08a'):
        for i, (x, y, z) in enumerate(points):
            self.effect('string', x, y, z, size, c=color, t=i * 1.7)


def outline(model):
    """The least and the greatest x and z of a model as the app has it (metres, its front along +z)."""
    b = open(os.path.join(HERE, '..', '..', '..', 'assets', 'venues', 'models', f'{model}.glb'), 'rb').read()
    n = int.from_bytes(b[12:16], 'little')
    j = json.loads(b[20:20 + n])
    nd = j['nodes'][0]
    lo, hi = np.full(3, 9e9), np.full(3, -9e9)
    for p in j['meshes'][0]['primitives']:
        a = j['accessors'][p['attributes']['POSITION']]
        v = j['bufferViews'][a['bufferView']]
        w = v.get('byteStride', 6) // 2
        q = np.frombuffer(b, np.uint16, (v['byteLength'] // 2), 28 + n + v.get('byteOffset', 0)).reshape(-1, w)[:a['count'], :3] / 65535 * np.array(nd['scale']) + np.array(nd['translation'])
        lo, hi = np.minimum(lo, q.min(0)), np.maximum(hi, q.max(0))
    return (lo[0], lo[2]), (hi[0], hi[2])


def rot(ry):
    a = math.radians(ry)
    return np.array([[math.cos(a), 0, math.sin(a)], [0, 1, 0], [-math.sin(a), 0, math.cos(a)]])


def split(r, holes):
    """A rectangle minus rectangles, as rectangles."""
    out = [r]
    for h in holes:
        nxt = []
        for (a, b, c, d) in out:
            x0, x1, y0, y1 = max(a, h[0]), min(b, h[1]), max(c, h[2]), min(d, h[3])
            if x0 >= x1 - 1e-6 or y0 >= y1 - 1e-6:
                nxt.append((a, b, c, d))
                continue
            if a < x0:
                nxt.append((a, x0, c, d))
            if x1 < b:
                nxt.append((x1, b, c, d))
            if c < y0:
                nxt.append((x0, x1, c, y0))
            if y1 < d:
                nxt.append((x0, x1, y1, d))
        out = [q for q in nxt if q[1] - q[0] > 1e-4 and q[3] - q[2] > 1e-4]
    return out


def catenary(a, b, sag, n=12):
    a, b = np.asarray(a, float), np.asarray(b, float)
    t = np.linspace(0, 1, n + 1)
    p = a[None] * (1 - t[:, None]) + b[None] * t[:, None]
    p[:, 1] -= sag * 4 * t * (1 - t)
    return p
