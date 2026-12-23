"""Small modelling kit of the home collection (tools/homes/collection.py): soft-edged solids, cushions, tubes, turned parts, cloth.
Space: three.js axes, metres: x right, y up, the front looks along +z, feet on y = 0. Every part belongs to a material slot of its piece.
Texture coordinates are metres: a surface keeps its real size on every part. All shapes come in two levels of detail (`Piece.lod` 0 fine, 1 light)."""
import math
import numpy as np

TAU = math.tau


def unit(v):
    v = np.asarray(v, float)
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def rot(rx=0, ry=0, rz=0):
    cx, sx, cy, sy, cz, sz = (f(math.radians(a)) for a in (rx, ry, rz) for f in (math.cos, math.sin))
    X = np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])
    Y = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
    Z = np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])
    return Y @ X @ Z


class Part:
    def __init__(self, p, n, uv, f):
        self.p, self.n, self.uv, self.f = np.asarray(p, float), np.asarray(n, float), np.asarray(uv, float), np.asarray(f, int)

    def move(self, at=(0, 0, 0), r=(0, 0, 0), s=1):
        m = rot(*r)
        k = np.array(s if hasattr(s, '__len__') else [s] * 3, float)
        self.p = (self.p * k) @ m.T + np.array(at, float)
        self.n = unit((self.n / k) @ m.T)
        if np.prod(k) < 0:
            self.f = self.f[:, ::-1]
        return self

    def bend(self, fn, eps=1e-4):
        """Moves every point with fn(points) and turns the normals along."""
        p = self.p
        J = np.stack([(fn(p + e) - fn(p - e)) / (2 * eps) for e in np.eye(3) * eps], 2)
        self.p = fn(p)
        Ji = np.linalg.inv(J + np.eye(3) * 1e-9)
        self.n = unit(np.einsum('nji,nj->ni', Ji, self.n) * np.sign(np.linalg.det(J))[:, None])
        return self


class Group:
    """Several parts that move and bend as one (a cushion and its cord)."""

    def __init__(self, parts):
        self.parts = parts

    def move(self, *a, **k):
        for q in self.parts:
            q.move(*a, **k)
        return self

    def bend(self, fn):
        for q in self.parts:
            q.bend(fn)
        return self


def smooth_profile(pr, crease, per):
    """Rounds a turned profile: between sharp corners the line becomes a curve."""
    d = np.diff(pr, axis=0)
    e = unit(d)
    sharp = [0] + [i for i in range(1, len(pr) - 1) if np.degrees(np.arccos(np.clip(e[i - 1] @ e[i], -1, 1))) >= min(crease, 58)] + [len(pr) - 1]
    out = [pr[0]]
    for a, b in zip(sharp, sharp[1:]):
        if b - a < 2:
            out.extend(pr[a + 1:b + 1])
            continue
        c = curve(pr[a:b + 1], (b - a) * per + 1)
        c[:, 0] = np.maximum(c[:, 0], 0)
        out.extend(c[1:])
    return np.array(out)


def grid_faces(nu, nv, flip=False, base=0):
    i, j = np.meshgrid(np.arange(nu - 1), np.arange(nv - 1), indexing='ij')
    a = (i * nv + j).ravel() + base
    b, c, d = a + nv, a + nv + 1, a + 1
    f = np.concatenate([np.stack([a, b, c], 1), np.stack([a, c, d], 1)])
    return f[:, ::-1] if flip else f


def join(parts):
    k, P, N, U, F = 0, [], [], [], []
    for q in parts:
        P.append(q.p), N.append(q.n), U.append(q.uv), F.append(q.f + k)
        k += len(q.p)
    return Part(np.concatenate(P), np.concatenate(N), np.concatenate(U), np.concatenate(F))


def tidy(q):
    """Leaves out triangles without area and points nobody uses."""
    a = q.p[q.f]
    area = np.linalg.norm(np.cross(a[:, 1] - a[:, 0], a[:, 2] - a[:, 0]), axis=1)
    f = q.f[area > 1e-10]
    used, inv = np.unique(f, return_inverse=True)
    return Part(q.p[used], q.n[used], q.uv[used], inv.reshape(-1, 3))


class Piece:
    def __init__(self, lod=0, seed=1):
        self.lod = lod
        self.slots = {}
        self.rng = np.random.default_rng(seed)

    def hi(self, a, b):
        return a if self.lod == 0 else b

    def add(self, slot, part):
        self.slots.setdefault(slot, []).append(part)
        return part

    # ---- solids ------------------------------------------------------------------------------------------------

    def box(self, slot, size, at, r=.006, turn=(0, 0, 0), grain=None, fine=0, fn=None):
        """A box with rounded edges; `at` is the middle of its foot. `grain`: the axis the wood runs along (default: the longest). `fine`: extra cuts for bending."""
        h = np.array(size, float) / 2
        r = min(r, *(h * .999))
        if self.lod and r <= .012 and not fine:
            r = 1e-7
        segs = 0 if r < 1e-6 else self.hi(3 if r > .02 else 2 if r > .005 else 1, 1)
        tan = np.tan(np.linspace(0, math.pi / 4, segs + 1)) * r
        g = int(np.argmax(size)) if grain is None else 'xyz'.index(grain)
        off = self.rng.random(2) * 3
        cuts = lambda k: np.concatenate([-(h[k] - r) - tan[::-1], np.linspace(-(h[k] - r), h[k] - r, fine + 2)[1:-1] if fine else [], (h[k] - r) + tan])
        parts = []
        for ax in range(3):
            a, b = [(1, 2), (2, 0), (0, 1)][ax]
            u, v = cuts(a), cuts(b)
            U, V = np.meshgrid(u, v, indexing='ij')
            for sgn in (1, -1):
                q = np.zeros(U.shape + (3,))
                q[..., ax], q[..., a], q[..., b] = sgn * h[ax], U, V
                core = np.clip(q, -(h - r), h - r)
                n = unit(q - core)
                p = core + n * r
                p, n = p.reshape(-1, 3), n.reshape(-1, 3)
                gv = g if g != ax else b
                gu = a if gv == b else b
                uv = np.stack([p[:, gu], p[:, gv]], 1) + off + ax * .37
                parts.append(Part(p, n, uv, grid_faces(len(u), len(v), sgn < 0)))
        q = join(parts)
        if fn:
            q.bend(fn)
        q.move((0, h[1], 0))
        return self.add(slot, q.move(at, turn))

    def cushion(self, slot, size, at, r=.05, crown=.03, sag=0, turn=(0, 0, 0), pipe=None, wrinkle=.0035, squash=.0):
        """An upholstered cushion: soft edges, a crowned top and front, fine unevenness, on request a sewn cord along its seams (`pipe` = slot)."""
        size = np.array(size, float)
        h = size / 2
        ph = self.rng.random(6) * 9

        def f(p):
            q = p / h
            w = 1 - np.clip(np.abs(q), 0, 1) ** 2.4
            o = p.copy()
            o[:, 1] += np.sign(q[:, 1]) * crown * w[:, 0] * w[:, 2] * np.abs(q[:, 1]) * np.where(q[:, 1] < 0, .3, 1)
            o[:, 1] -= sag * np.exp(-((q[:, 0] / .55) ** 2 + (q[:, 2] / .55) ** 2)) * (q[:, 1] > 0)
            o[:, 0] += np.sign(q[:, 0]) * crown * .4 * w[:, 1] * w[:, 2] * np.abs(q[:, 0])
            o[:, 2] += np.sign(q[:, 2]) * crown * .55 * w[:, 1] * w[:, 0] * np.abs(q[:, 2])
            if wrinkle:
                s = np.sin(p[:, 0] * 23 + ph[0] + 2 * np.sin(p[:, 2] * 9 + ph[1])) * np.sin(p[:, 2] * 17 + ph[2] + np.sin(p[:, 0] * 11 + ph[3])) + .5 * np.sin(p[:, 0] * 41 + p[:, 2] * 33 + ph[4])
                e = np.clip(np.abs(q).max(1), 0, 1) ** 2
                o[:, 1] += s * wrinkle * (.35 + e) * np.sign(q[:, 1])
            return o
        cuts = self.hi(6 if max(size) > .5 else 4 if max(size) > .2 else 2, 2)
        q = self.box(slot, size, (0, 0, 0), r, fine=cuts, fn=f)
        q.move((0, 0, 0), turn).move(at)
        whole = [q]
        if pipe and self.lod == 0:
            for y in (h[1] - r * .55, -(h[1] - r * .55)):
                ring = rounded_rect(size[0] - r * .55, size[2] - r * .55, r * .9, 5)
                path = np.stack([ring[:, 0], np.full(len(ring), y), ring[:, 1]], 1)
                t = self.tube(pipe, f(path), .0045, closed=True, sides=5)
                whole.append(t.move((0, h[1], 0)).move((0, 0, 0), turn).move(at))
        return Group(whole)

    def pillow(self, slot, w, h, t, at, turn=(0, 0, 0)):
        """A throw pillow: two sheets sewn at the edge, full in the middle, with drawn-in sides and pointed corners. Lies flat before it is turned."""
        n = self.hi(15, 6)
        k = np.sin(np.linspace(-1, 1, n) * math.pi / 2)
        U, V = np.meshgrid(k, k, indexing='ij')
        ph = self.rng.random(4) * 7
        off = self.rng.random(2)
        parts = []
        for s in (1, -1):
            def f(u, v):
                pull = .06 * (1 - u * u) * np.abs(v) ** 4, .06 * (1 - v * v) * np.abs(u) ** 4
                x = u * w / 2 * (1 - pull[1])
                z = v * h / 2 * (1 - pull[0])
                y = s * t / 2 * ((1 - np.abs(u) ** 2.6) * (1 - np.abs(v) ** 2.6)) ** .55
                y = y * (1 + .05 * np.sin(u * 5 + ph[0] + v * 3) + .05 * np.sin(v * 6 + ph[1] - u * 2) + .035 * np.sin(u * 13 + ph[2]) * np.sin(v * 12 + ph[3]))
                return np.stack([x, y, z], -1)
            e = 1e-3
            c = np.clip(U, -.985, .985), np.clip(V, -.985, .985)
            du, dv = f(c[0] + e, c[1]) - f(c[0] - e, c[1]), f(c[0], c[1] + e) - f(c[0], c[1] - e)
            nn = unit(np.cross(dv, du)) * s
            p = f(U, V)
            uv = np.stack([U * w / 2, V * h / 2], -1).reshape(-1, 2) + off
            parts.append(Part(p.reshape(-1, 3), nn.reshape(-1, 3), uv, grid_faces(n, n, s > 0)))
        q = join(parts)
        return self.add(slot, q.move((0, 0, 0), turn).move(at))

    def tube(self, slot, path, r, closed=False, sides=None, caps=True, flat=1.0):
        """A round bar along a path (points); `r` may change along it."""
        path = np.asarray(path, float)
        m = len(path)
        r = np.broadcast_to(np.asarray(r, float), (m,))
        s = sides or self.hi(12, 6)
        if self.lod and sides:
            s = max(3, sides // 2)
        nxt, prv = np.roll(path, -1, 0), np.roll(path, 1, 0)
        t = nxt - prv
        if not closed:
            t[0], t[-1] = path[1] - path[0], path[-1] - path[-2]
        t = unit(t)
        up = np.array([0, 1, 0.]) if abs(t[0][1]) < .9 else np.array([1., 0, 0])
        N = np.zeros((m, 3))
        N[0] = unit(up - t[0] * (up @ t[0]))
        for i in range(1, m):
            N[i] = unit(N[i - 1] - t[i] * (N[i - 1] @ t[i]))
        if closed:  # the twist that is left at the end is spread over the ring
            e = unit(N[-1] - t[0] * (N[-1] @ t[0]))
            a = math.atan2(np.cross(e, N[0]) @ t[0], e @ N[0])
            for i in range(m):
                b = a * i / m
                N[i] = N[i] * math.cos(b) + np.cross(t[i], N[i]) * math.sin(b)
        B = np.cross(t, N)
        idx = list(range(m)) + ([0] if closed else [])
        L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path[idx], axis=0), axis=1))])
        a = np.linspace(0, TAU, s + 1)
        ring = N[idx][:, None] * np.cos(a)[None, :, None] + B[idx][:, None] * np.sin(a)[None, :, None] * flat
        p = path[idx][:, None] + ring * r[idx][:, None, None]
        n = unit(N[idx][:, None] * np.cos(a)[None, :, None] * flat + B[idx][:, None] * np.sin(a)[None, :, None])
        uv = np.stack([np.broadcast_to(a / TAU * TAU * r.mean(), p.shape[:2]), np.broadcast_to(L[:, None], p.shape[:2])], -1)
        parts = [Part(p.reshape(-1, 3), n.reshape(-1, 3), uv.reshape(-1, 2), grid_faces(len(idx), s + 1))]
        if caps and not closed:
            for i, sg in ((0, -1), (m - 1, 1)):
                if r[i] < 1e-4:
                    continue
                c = p[i][:-1]
                P = np.concatenate([[path[i]], c])
                F = np.array([[0, 1 + k, 1 + (k + 1) % s] for k in range(s)])
                parts.append(Part(P, np.tile(t[i] * sg, (s + 1, 1)), P[:, :2], F if sg > 0 else F[:, ::-1]))
        return self.add(slot, join(parts))

    def turned(self, slot, profile, at=(0, 0, 0), segs=None, turn=(0, 0, 0), crease=35, arc=360):
        """A turned part: `profile` = (radius, height) from bottom to top (walk it so that the outside lies on the right)."""
        pr = np.asarray(profile, float)
        if crease >= 45 and len(pr) > 3 and not (self.lod and len(pr) > 9):
            pr = smooth_profile(pr, crease, self.hi(4 if len(pr) < 9 else 3 if len(pr) < 14 else 1, 1))
        if self.lod and len(pr) > 9:
            keep = np.unique(np.concatenate([[0, len(pr) - 1], np.arange(0, len(pr), 2)]))
            pr = pr[keep]
        s = segs or self.hi(36, 12)
        if self.lod and segs:
            s = max(6, segs // 3)
        d = np.diff(pr, axis=0)
        en = unit(np.stack([d[:, 1], -d[:, 0]], 1))
        a = np.linspace(0, math.radians(arc), s + 1)
        parts = []
        L = 0
        for i in range(len(d)):
            ln = np.linalg.norm(d[i])
            if ln < 1e-7:
                continue
            ns = []
            for j, o in ((i, i - 1), (i + 1, i + 1)):
                n = en[i]
                if 0 <= o < len(en) and np.degrees(np.arccos(np.clip(en[i] @ en[o], -1, 1))) < crease:
                    n = unit(en[i] + en[o])
                ns.append(n)
            p, nn, uv = [], [], []
            for (rad, y), n, l in ((pr[i], ns[0], L), (pr[i + 1], ns[1], L + ln)):
                p.append(np.stack([np.sin(a) * rad, np.full(s + 1, y), np.cos(a) * rad], 1))
                nn.append(np.stack([np.sin(a) * n[0], np.full(s + 1, n[1]), np.cos(a) * n[0]], 1))
                flat = abs(d[i][1]) < abs(d[i][0])
                uv.append(p[-1][:, [0, 2]] if flat else np.stack([a * max(pr[i][0], pr[i + 1][0]), np.full(s + 1, l)], 1))
            parts.append(Part(np.concatenate(p), np.concatenate(nn), np.concatenate(uv), grid_faces(2, s + 1, True)))
            L += ln
        return self.add(slot, tidy(join(parts)).move(at, turn))

    def cyl(self, slot, r, h, at, bevel=.003, r2=None, segs=None, turn=(0, 0, 0)):
        r2 = r if r2 is None else r2
        b = min(bevel, h / 2.01, r * .9, r2 * .9)
        arc = [(math.sin(a) * b, math.cos(a) * b) for a in np.linspace(0, math.pi / 2, self.hi(3, 2))]
        pr = [(0, 0)] + [(r - b + x, b - y) for x, y in arc] + [(r2 - b + x, h - b + y) for x, y in reversed(arc)] + [(0, h)]
        return self.turned(slot, pr, at, segs, turn, crease=50)

    def slab(self, slot, ring, h, at, r=.004, turn=(0, 0, 0), grain='z'):
        """A plate with any outline (`ring`: points x, z, counter-clockwise seen from above) and softened edges."""
        ring = np.asarray(ring, float)
        if area2(ring) < 0:
            ring = ring[::-1]
        m = len(ring)
        r = min(r, h / 2.01)
        e = unit(np.roll(ring, -1, 0) - ring)
        out = np.stack([e[:, 1], -e[:, 0]], 1)
        nv = unit(out + np.roll(out, 1, 0))
        scale = 1 / np.clip((nv * out).sum(1), .35, 1)
        smooth = (out * np.roll(out, 1, 0)).sum(1) > .75
        A = np.linspace(0, math.pi / 2, self.hi(3, 2))
        rows = [(r * (1 - math.sin(a)), r * (1 - math.cos(a)), math.sin(a), -math.cos(a)) for a in A] + [(r * (1 - math.sin(a)), h - r * (1 - math.cos(a)), math.sin(a), math.cos(a)) for a in A[::-1]]
        parts = []
        tri = earclip(ring)
        for k, (inset, y, no, ny) in enumerate((rows[0], rows[-1])):
            q = ring - nv * (inset * scale)[:, None]
            P = np.stack([q[:, 0], np.full(m, y), q[:, 1]], 1)
            uv = q if grain == 'z' else q[:, ::-1]
            parts.append(Part(P, np.tile([0, -1. if k == 0 else 1., 0], (m, 1)), uv, tri if k == 0 else tri[:, ::-1]))
        peri = np.concatenate([[0], np.cumsum(np.linalg.norm(np.roll(ring, -1, 0) - ring, axis=1))])
        for i in range(m):
            j = (i + 1) % m
            P, N, U = [], [], []
            for inset, y, no, ny in rows:
                for c, l in ((i, peri[i]), (j, peri[i + 1])):
                    q = ring[c] - nv[c] * inset * scale[c]
                    dn = nv[c] if smooth[c] else out[i]
                    P.append([q[0], y, q[1]]), N.append([dn[0] * no, ny, dn[1] * no]), U.append([y, l])
            parts.append(Part(P, unit(N), U, grid_faces(len(rows), 2, True)))
        return self.add(slot, tidy(join(parts)).move(at, turn))

    def sheet(self, slot, fn, nu, nv, two=True, at=(0, 0, 0), turn=(0, 0, 0)):
        """A piece of cloth: fn(u, v) -> points for u, v in 0..1. The texture follows the cloth's own length."""
        nu, nv = self.hi(nu, max(3, nu // 3)), self.hi(nv, max(3, nv // 3))
        U, V = np.meshgrid(np.linspace(0, 1, nu), np.linspace(0, 1, nv), indexing='ij')
        p = fn(U, V)
        gu, gv = np.gradient(p, axis=0), np.gradient(p, axis=1)
        n = unit(np.cross(gu, gv))
        lu = np.cumsum(np.linalg.norm(gu, axis=-1), 0)
        lv = np.cumsum(np.linalg.norm(gv, axis=-1), 1)
        uv = np.stack([lu, lv], -1).reshape(-1, 2)
        q = Part(p.reshape(-1, 3), n.reshape(-1, 3), uv, grid_faces(nu, nv))
        if two:
            b = Part(q.p - q.n * .004, -q.n, uv, q.f[:, ::-1])
            q = join([q, b])
        return self.add(slot, q.move(at, turn))


def area2(r):
    x, y = r[:, 0], r[:, 1]
    return float((x * np.roll(y, -1) - np.roll(x, -1) * y).sum())


def earclip(r):
    """Triangles (counter-clockwise in x, z) of a simple outline."""
    idx = list(range(len(r)))
    out = []
    cr = lambda a, b, c: (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
    guard = 0
    while len(idx) > 3 and guard < 5000:
        guard += 1
        best = None
        for k in range(len(idx)):
            a, b, c = idx[k - 1], idx[k], idx[(k + 1) % len(idx)]
            if cr(r[a], r[b], r[c]) <= 1e-12:
                continue
            if any(cr(r[a], r[b], r[q]) > -1e-12 and cr(r[b], r[c], r[q]) > -1e-12 and cr(r[c], r[a], r[q]) > -1e-12 for q in idx if q not in (a, b, c)):
                continue
            d = np.linalg.norm(r[a] - r[c])
            if best is None or d < best[0]:
                best = (d, k, (a, b, c))
        if best is None:
            break
        out.append(best[2])
        idx.pop(best[1])
    if len(idx) == 3:
        out.append(tuple(idx))
    return np.array(out, int)


def rounded_rect(w, d, r, n=6):
    """Outline points (x, z) of a rectangle with round corners."""
    r = min(r, w / 2 - 1e-4, d / 2 - 1e-4)
    out = []
    for cx, cz, a0 in ((w / 2 - r, d / 2 - r, 0), (-w / 2 + r, d / 2 - r, 90), (-w / 2 + r, -d / 2 + r, 180), (w / 2 - r, -d / 2 + r, 270)):
        for a in np.radians(np.linspace(a0, a0 + 90, n)):
            out.append((cx + math.cos(a) * r, cz + math.sin(a) * r))
    return np.array(out)


def ellipse(w, d, n=48, p=2.0):
    a = np.linspace(0, TAU, n, endpoint=False)
    c, s = np.cos(a), np.sin(a)
    return np.stack([np.sign(c) * np.abs(c) ** (2 / p) * w / 2, np.sign(s) * np.abs(s) ** (2 / p) * d / 2], 1)


def curve(points, n=24):
    """A smooth line (Catmull-Rom) through the points."""
    P = np.asarray(points, float)
    P = np.concatenate([[2 * P[0] - P[1]], P, [2 * P[-1] - P[-2]]])
    out = []
    m = len(P) - 3
    for t in np.linspace(0, m, n):
        i = min(int(t), m - 1)
        u = t - i
        a, b, c, d = P[i:i + 4]
        out.append(.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u ** 3))
    return np.array(out)


def circle(r, y=0, n=32, at=(0, 0)):
    a = np.linspace(0, TAU, n, endpoint=False)
    return np.stack([np.sin(a) * r + at[0], np.full(n, y), np.cos(a) * r + at[1]], 1)
