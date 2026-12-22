"""Our own helmets, hats and crown: modelled here, so they carry no licence of anybody else. Every shape is fitted round the head (and the hair or
mail below it). Each maker returns (mesh, points); u runs round the head (0.5 = front), v from the top of the part to its lower edge."""
import numpy as np
TAU = 2 * np.pi

class Mesh:
    def __init__(s): s.V, s.T, s.F, s.n = [], [], [], 0
    def grid(s, P, U, flip=False, both=0):
        r, m = P.shape[:2]; g = np.arange(r * m).reshape(r, m) + s.n; q = np.stack([g[:-1, :-1], g[1:, :-1], g[1:, 1:], g[:-1, 1:]], -1).reshape(-1, 4)
        if flip: q = q[:, ::-1]
        s.V.append(P.reshape(-1, 3)); s.T.append(np.broadcast_to(U, P.shape[:2] + (2,)).reshape(-1, 2)); s.F.append(np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])); s.n += r * m
    def done(s, name):
        p = np.concatenate(s.V); f = np.concatenate(s.F); vt = np.concatenate(s.T).copy(); vt[:, 1] = 1 - vt[:, 1]
        a = np.linalg.norm(np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]]), axis=1); f = f[a > 1e-10]
        return dict(f=f, vt=vt, ft=f.copy(), mat={}, dir='', name=name), p

def head(R, layers, y0, y1=None):
    """Middle and half axes of what has to fit inside between two heights, and every point above."""
    H = np.concatenate([R.B.pos] + [l[0] for l in layers]); H = H[(np.abs(H[:, 0]) < .15) & (np.abs(H[:, 2]) < .2)]; s = H[(H[:, 1] > y0 - .01) & (H[:, 1] < (y1 or y0 + .012))]
    return (s[:, 2].min() + s[:, 2].max()) / 2, np.abs(s[:, 0]).max(), (s[:, 2].max() - s[:, 2].min()) / 2, H[H[:, 1] > y0]
def uvgrid(u, v): return np.stack(np.broadcast_arrays(u[None, :], v[:, None]), -1)

def dome(R, layers, d):
    """A round or pointed skull cap down to y; `drop` pulls the edge down behind the ears and over the neck, `peak` makes a point."""
    y0 = d['y']; zc, rx, rz, H = head(R, layers, y0); g = d.get('gap', .007); rx += g; rz += g; n = 64; u = np.linspace(0, 1, n + 1); a = (u - .5) * TAU; top = H[:, 1].max() + g
    pw = d.get('power', .55); h = top - y0
    for _ in range(60):  # as high as it takes to hold everything
        q = np.hypot(H[:, 0] / rx, (H[:, 2] - zc) / rz); lim = y0 + h * np.clip(1 - np.clip(q, 0, 1) ** (1 / pw), 0, 1) ** pw; bad = (H[:, 1] > lim + .001) & (q < 1)
        if not bad.any() and (q[H[:, 1] > y0 + .02] < 1).all(): break
        h += .002; rx += .0006; rz += .0006
    M = Mesh(); t = np.linspace(0, 1, 16); s = np.sin(t * np.pi / 2); r = s ** 1.; y = y0 + h * np.clip(1 - r ** (1 / pw), 0, 1) ** pw + d.get('peak', 0) * (1 - t) ** 3; ridge = 1 + d.get('ridge', 0) * np.cos(a * d.get('ridges', 4)) ** 8
    P = np.stack([np.outer(r, np.sin(a) * rx * ridge), np.repeat(y[:, None], n + 1, 1), zc + np.outer(r, np.cos(a) * rz * ridge)], -1); v = t * .8; low = []
    if d.get('drop'):
        k = np.clip((np.abs(a) - d.get('from', 1.1)) / .5, 0, 1); k = k * k * (3 - 2 * k)
        for i in range(1, 6): q = P[-1].copy(); q[:, 1] -= d['drop'] * k * i / 5; f = 1 + d.get('flare', .1) * k * (i / 5) ** 2; q[:, 0] *= f; q[:, 2] = zc + (q[:, 2] - zc) * f; low.append(q)
        P = np.concatenate([P, np.stack(low)]); v = np.r_[v, .8 + .2 * np.arange(1, 6) / 5]
    M.grid(P, uvgrid(u, v)); I = P.copy(); I[..., 0] *= .975; I[..., 2] = zc + (I[..., 2] - zc) * .975; I[..., 1] -= .002; M.grid(I[8:], uvgrid(u, v[8:]), flip=True); d['_fit'] = (zc, rx, rz, y0, h); return M.done('dome')

def band(R, layers, d):
    """A raised band round the lower edge of the dome before it (metal, or a roll of fur), with a nose guard where `nasal` asks for one."""
    zc, rx, rz, y0, h = d['on']['_fit']; w, th = d.get('width', .026), d.get('thick', .006); n = 64; u = np.linspace(0, 1, n + 1); a = (u - .5) * TAU; k = np.linspace(-.35, 1.35, 11) * np.pi; M = Mesh()
    b = y0 + d.get('up', .006); cy = b + np.cos(k) * -w / 2; o = np.sin(k) * th; P = np.stack([np.sin(a)[None] * (rx + o[:, None]), np.repeat(cy[:, None], n + 1, 1), zc + np.cos(a)[None] * (rz + o[:, None])], -1)[::-1]; M.grid(P, uvgrid(u, np.linspace(0, .6, 11)))
    if d.get('nasal'):
        t = np.linspace(0, 1, 9); x = np.array([-1, -.6, 0, .6, 1.]); hw = .011 + .005 * t ** 2; zf = head(R, [], b - d['nasal'], b)[3]; zf = R.B.pos[(np.abs(R.B.pos[:, 0]) < .02) & (R.B.pos[:, 1] > b - d['nasal'] - .01) & (R.B.pos[:, 1] < b)][:, 2].max() + .006
        z = zc + rz + th * .8; z = z + (max(zf, z - .012) - z) * t; P = np.stack([np.outer(hw, x), np.repeat((b + .008 - (d['nasal'] + .008) * t)[:, None], 5, 1), z[:, None] + (1 - np.abs(x)) * .005], -1); U = uvgrid(np.linspace(.4, .6, 5), .65 + .35 * t); M.grid(P, U); Q = P.copy(); Q[..., 2] -= .004; M.grid(Q, U, flip=True)
    return M.done('band')

def horns(R, layers, d):
    zc, rx, rz, y0, h = d['on']['_fit']; M = Mesh(); L = d.get('length', .15); r0 = d.get('radius', .021); t = np.linspace(0, 1, 18); a = np.linspace(0, TAU, 13)
    for s in (1, -1):
        c = np.stack([s * (rx * .86 + L * .62 * np.sin(t * 1.5) * (1 - .22 * t)), y0 + h * .42 + L * (.95 * t ** 1.7), np.full(18, zc + .012) + L * .16 * np.sin(t * np.pi)], -1); T = np.gradient(c, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]; N = np.cross(T, [0, 0, 1.]); N /= np.linalg.norm(N, axis=1)[:, None]; B = np.cross(T, N); r = r0 * (1 - t) ** .75 * (1 + .06 * (np.sin(t * 70) > .3)) + .0012
        P = c[:, None] + r[:, None, None] * (np.cos(a)[None, :, None] * N[:, None] + np.sin(a)[None, :, None] * B[:, None]); M.grid(P, uvgrid(a / TAU, t), flip=False)
    return M.done('horns')

def corinthian(R, layers, d):
    """A Greek helmet down to the collar; its eyes, mouth slit and lower edge are cut out of the picture (`corinthian_cut`)."""
    y0 = d['y']; bot = d.get('bottom', 1.585); zc, rx, rz, H = head(R, layers, bot + .05, y0 + .02); g = .010; rx += g; rz += g; n = 72; u = np.linspace(0, 1, n + 1); a = (u - .5) * TAU; top = H[:, 1].max(); h = top + .014 - y0; pw = .5
    t = np.linspace(0, 1, 14); r = np.sin(t * np.pi / 2); y = y0 + h * np.clip(1 - r ** (1 / pw), 0, 1) ** pw; yl = np.linspace(y0, bot, 16)[1:]; w = (y0 - yl) / (y0 - bot); back = np.clip((np.abs(a) - 1.7) / .8, 0, 1); front = np.clip((1. - np.abs(a)) / .6, 0, 1)
    P = [np.stack([rr * np.sin(a) * rx, np.full(n + 1, yy), zc + rr * np.cos(a) * rz], -1) for rr, yy in zip(r, y)]
    for q, yy in zip(w, yl): f = 1 - .10 * np.sin(q * np.pi * .75) * (1 - front) + .16 * back * q ** 2.5; P.append(np.stack([np.sin(a) * rx * f, np.full(n + 1, yy), zc + np.cos(a) * rz * f + front * .012 * np.exp(-(np.sin(a) * rx / .012) ** 2)], -1))
    P = np.stack(P); v = (P[:, 0, 1].max() - P[:, 0, 1]) / (P[:, 0, 1].max() - bot); M = Mesh(); M.grid(P, uvgrid(u, v)); I = P.copy(); I[..., 0] *= .965; I[..., 2] = zc + (I[..., 2] - zc) * .965; M.grid(I, uvgrid(u, v), flip=True); d['_fit'] = (zc, rx, rz, y0, h); return M.done('corinthian')
def corinthian_cut(eye):
    def f(P):
        x, y, z = np.abs(P[..., 0]), P[..., 1], P[..., 2]; f = z > .03; e = ((x - .043) / .031) ** 2 + ((y - eye - .001 - (x - .043) * .22) / .0175) ** 2; m = x - (.009 + .02 * np.clip((eye - .045 - y) / .1, 0, 1)); m = np.where(y < eye - .028, m, 1)
        a = np.abs(np.arctan2(P[..., 0], P[..., 2] - .02)); edge = np.interp(a, [0, .5, .85, 1.25, 1.6, 2.1, np.pi], [1.592, 1.598, 1.64, 1.668, 1.665, 1.632, 1.622])
        return np.clip(np.minimum(np.minimum(np.where(f, (e - 1) * 12 + .5, 1), np.where(f, m * 500 + .5, 1)), (y - edge) * 500 + .5), 0, 1), np.where(f, np.minimum(np.abs(e - 1.18) * 5, np.abs(m - .003) * 300), 9)
    return f
def crest(R, layers, d):
    """A horsehair crest from the brow over the crown and down behind."""
    zc, rx, rz, y0, h = d['on']['_fit']; b = np.linspace(.36, -.70, 26) * np.pi; k = np.linspace(0, 1, 26); H = d.get('height', .075) * np.sin(np.clip(k * 1.05 + .06, 0, 1) * np.pi) ** .45; c = np.stack([np.zeros(26), y0 + (h + .001) * np.clip(np.cos(b), -9, 1) ** 1. , zc + np.sin(b) * (rz + .001)], -1)
    c[:, 1] = np.where(np.cos(b) > 0, y0 + (h + .002) * np.abs(np.cos(b)), y0 + np.cos(b) * .17); nrm = np.stack([np.zeros(26), np.cos(b) * .9 + .1, np.sin(b)], -1); nrm /= np.linalg.norm(nrm, axis=1)[:, None]; w = .011; M = Mesh(); j = np.array([0, .35, .8, 1, .8, .35, 0]); x = np.array([-.75, -.8, -1, 0, 1, .8, .75])
    P = c[:, None] - nrm[:, None] * .004 + nrm[:, None] * (H[:, None] * j[None])[..., None]; P[..., 0] += x[None] * w * (1 + .3 * j[None]); M.grid(P, uvgrid(np.abs(np.linspace(-1, 1, 7)), k), flip=True); return M.done('crest')

def hat(R, layers, d):
    """A pointed hat: brim, cone with folds and a tip that leans back, and a band."""
    y0 = d['y']; zc, rx, rz, H = head(R, layers, y0); rx += .006; rz += .006; n = 56; u = np.linspace(0, 1, n + 1); a = (u - .5) * TAU; Bm, C, lean = d.get('brim', .11), d.get('cone', .33), d.get('lean', .10); M = Mesh(); tilt = d.get('tilt', .22)
    t = np.linspace(0, 1, 22); r = (1 - t) ** .92 * (1 + .05 * np.sin(t * 24) * (t > .25) * (1 - t) * 2) * np.where(t < .12, 1, 1); r[0] = 1; need = H[:, 1].max() + .01 - y0
    r = np.where(t * C < need, np.maximum(r, np.sqrt(np.clip(1 - (t * C / (need * 1.12)) ** 2.4, 0, 1))), np.minimum(r, .62)); r = np.convolve(np.pad(r, 1, 'edge'), [.25, .5, .25], 'valid'); r[-1] = .012
    cy = y0 + t * C - .35 * lean * np.clip((t - .55) / .45, 0, 1) ** 2; cz = zc - lean * np.clip((t - .3) / .7, 0, 1) ** 1.8; cx = lean * .35 * np.clip((t - .5) / .5, 0, 1) ** 2
    P = np.stack([cx[:, None] + np.outer(r, np.sin(a) * rx), np.repeat(cy[:, None], n + 1, 1), cz[:, None] + np.outer(r, np.cos(a) * rz)], -1)[::-1]; M.grid(P, uvgrid(u, np.linspace(0, .55, 22)))
    b = np.linspace(0, 1, 9); wave = d.get('wave', .012) * (np.sin(a * 3 + 1) + .6 * np.sin(a * 5)); Q = np.stack([np.sin(a)[None] * (rx + Bm * b[:, None]), y0 + wave[None] * b[:, None] ** 1.5 - d.get('sag', .02) * b[:, None] ** 2, zc + np.cos(a)[None] * (rz + Bm * b[:, None])], -1); U = uvgrid(u, .62 + .38 * b); M.grid(Q, U); I = Q.copy(); I[..., 1] -= .003; M.grid(I, U, flip=True)
    a_, p = M.done('hat'); s, c = np.sin(tilt), np.cos(tilt); q = p - [0, y0, zc]; p = np.c_[q[:, 0], q[:, 1] * c + q[:, 2] * s, q[:, 2] * c - q[:, 1] * s] + [0, y0 + d.get('lift', .012), zc]; return a_, p

def crown(R, layers, d):
    """A king's crown: a gold band with eight points and balls over a velvet cap."""
    y0 = d.get('y', 1.845); zc, rx, rz, _ = head(R, layers, y0, y0 + .012); rx += .006; rz += .006; n = 96; u = np.linspace(0, 1, n + 1); a = u * TAU; pt = np.abs(np.cos(a * 4)) ** 3; M = Mesh()
    def ring(h, o): f = 1 + h * 1.6; return np.stack([np.sin(a) * (rx * f + o), y0 + h, zc + np.cos(a) * (rz * f + o)], -1)
    hs = [np.zeros(n + 1), np.full(n + 1, .006), np.full(n + 1, .02), np.full(n + 1, .026), .03 + .02 * pt, .034 + .042 * pt]; uv = lambda q: np.stack([np.repeat(u[None], len(q), 0), np.stack([.98 - h * 5 for h in q])], -1)
    M.grid(np.stack([ring(h, q) for h, q in zip(hs, [.002, .005, .003, .005, .003, .002])]), uv(hs), flip=True); M.grid(np.stack([ring(h, -.002) for h in hs]), uv(hs))
    ph = np.linspace(0, np.pi / 2, 7); cap = np.stack([np.stack([np.sin(a) * rx * .99 * np.cos(q), np.full(n + 1, y0 + .012 + .062 * np.sin(q)), zc + np.cos(a) * rz * .99 * np.cos(q)], -1) for q in ph]); M.grid(cap[:, ::4], np.stack([np.repeat(u[None, ::4], 7, 0), np.repeat((.45 - .25 * ph / ph[-1])[:, None], n // 4 + 1, 1)], -1), flip=True)
    th = np.linspace(0, np.pi, 6); la = np.linspace(0, TAU, 9); E = np.stack([np.sin(th)[:, None] * np.sin(la), np.cos(th)[:, None] * np.ones(9), np.sin(th)[:, None] * np.cos(la)], -1); Eu = np.full((6, 9, 2), [.5, .1]) + np.stack(np.meshgrid(np.linspace(-.02, .02, 9), np.linspace(-.02, .02, 6)), -1)
    for i in range(8): b = i * np.pi / 4; f = 1 + .08 * 1.6; M.grid(np.array([np.sin(b) * rx * f, y0 + .081, zc + np.cos(b) * rz * f]) + .0075 * E, Eu)
    return M.done('crown')
MAKERS = dict(dome=dome, band=band, horns=horns, corinthian=corinthian, crest=crest, hat=hat, crown=crown)
