"""One garment out of several sources (armour over chain mail, a crown over hair, a cape over a robe), each in its own part of one picture.
A part: dict(src, kind, opt..., paint=function(x, P, used)), where x is the part's picture (0..1), P the body position of every texel."""
from final import *
from headwear import MAKERS, corinthian_cut
import io
def opened(path):
    """A picture, also when its colour profile block is damaged (that block is left out)."""
    try: return Image.open(path)
    except Exception:
        b = open(path, 'rb').read(); o = b[:8]; i = 8
        while i < len(b): n = struct.unpack('>I', b[i:i + 4])[0]; o += b[i:i + 12 + n] if b[i + 4:i + 8] in (b'IHDR', b'PLTE', b'IDAT', b'IEND', b'tRNS') else b''; i += 12 + n
        return Image.open(io.BytesIO(o))
RECT = {1: [(0, 0, 1, 1)], 2: [(0, 0, .5, 1), (.5, 0, .5, 1)], 3: [(0, 0, .5, 1), (.5, 0, .5, .5), (.5, .5, .5, .5)], 4: [(0, 0, .5, .5), (.5, 0, .5, .5), (0, .5, .5, .5), (.5, .5, .5, .5)], 6: [(0, 0, .5, .5), (.5, 0, .5, .5), (0, .5, .5, .5), (.5, .5, .25, .5), (.75, .5, .25, .25), (.75, .75, .25, .25)]}
hexc = lambda h: np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255

def around(R, layers, cap):
    """How far the parts below already stand off the skin, per body vertex."""
    E = np.zeros(len(R.B.pos)); t = cKDTree(R.B.pos)
    for p, f, g in layers:
        q = np.concatenate([p[f].mean(1), p]); gg = np.concatenate([g[f].max(1), g])
        for r in t.query(q, k=4)[1].T: np.maximum.at(E, r, gg)
    return np.minimum(E, cap)

def cape_skin(R, p):
    """A cape hangs from the shoulders and follows both legs together, so a stride never tears it."""
    J = R.B.names.index; W = np.zeros((len(p), len(R.B.names))); y = p[:, 1]; s = lambda a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((y - a) / (b - a), 0, 1))
    up = s(.8, 1.25); leg = 1 - s(.5, 1.05); shin = 1 - s(.25, .62); r = np.clip(p[:, 0] / .3 + .5, 0, 1); r = r * r * (3 - 2 * r)
    W[:, J('Spine2')] = up; k = (1 - up) * leg * .85; W[:, J('Hips')] = 1 - up - k
    for b, m in (('Left', r), ('Right', 1 - r)): W[:, J(b + 'UpLeg')] = k * m * (1 - .85 * shin); W[:, J(b + 'Leg')] = k * m * .85 * shin
    return W

def make_cape(R, layers, d):
    """Our own cape: over the shoulders, down the back clear of everything below it, with folds that open towards the hem."""
    V = [R.B.pos] + [l[0] for l in layers]; n = 0; F = []
    for q, fc in zip(V, [R.B.idx] + [l[1] for l in layers]): F.append(fc + n); n += len(q)
    m = trimesh.Trimesh(np.concatenate(V), np.concatenate(F), process=False); ax = R.B.jp['LeftArm'][0]; ny = R.B.jp['Neck'][1]
    wt = d.get('top', ax * .97); wb = d.get('bottom', .4); hem = d.get('hem', .16); nx, nt, nb = 33, 7, 26; s = np.linspace(-1, 1, nx); _ = 0
    def ray(o, v):
        out = np.full(len(o), np.nan); loc, i, _ = m.ray.intersects_location(o, np.repeat([v], len(o), 0), multiple_hits=False); out[i] = loc[:, 1 if v[1] else 2]; return out
    from scipy.ndimage import gaussian_filter as gf
    top = np.zeros((nt, nx, 3)); xs = s * wt
    for a in range(nt):
        t = a / (nt - 1); h = np.clip((np.abs(xs) - .045) / .05, 0, 1); h = h * h * (3 - 2 * h); z = (-.078 + (.078 + d.get('front', .035)) * h) * (1 - t) - .1 * t; inner = xs  # the edge runs round the back of the neck and forward over the shoulders
        y = ray(np.c_[inner, np.full(nx, ny + .02), z], [0., -1, 0]); bad = np.isnan(y) | (y > ny + .012); y = np.where(bad | (y < ny - .15), np.nan, y); k = np.isnan(y); y[k] = np.interp(s[k], s[~k], y[~k]) if (~k).any() else ny
        top[a] = np.c_[inner, y + .014, z]
    y0 = top[-1, :, 1].copy(); back = np.zeros((nb, nx, 3)); z = top[-1, :, 2].copy()
    for b in range(nb):
        t = (b + 1) / nb; y = y0 * (1 - t) + hem * t; w = wt + (wb - wt) * t ** .8; x = s * w; h = ray(np.c_[x, y, np.full(nx, -2.)], [0., 0, 1]); h = np.where(np.isnan(h) | (h > z + .05), z + .0, h); z = np.minimum(z - .0022, h - .016) if b else np.minimum(z - .012, h - .016)
        z = np.minimum(z, np.convolve(np.pad(z, 2, 'edge'), np.ones(5) / 5, 'valid')); fold = d.get('fold', .03) * t ** .7 * np.cos(s * np.pi * 5.5); back[b] = np.c_[x, y, z - .5 * d.get('fold', .03) * t ** .7 + fold * .5 + .06 * np.abs(s) ** 3 * t]
    P = np.concatenate([top, back]); Q = P.copy(); Q[..., 2] = gf(P[..., 2], (1.2, .7)); Q[..., 1] = gf(P[..., 1], (.8, .8)); Q[:nt, :, 2] = P[:nt, :, 2]; P = Q; r = len(P)
    p = P.reshape(-1, 3); g = np.arange(r * nx).reshape(r, nx); q = np.stack([g[:-1, :-1], g[1:, :-1], g[1:, 1:], g[:-1, 1:]], -1).reshape(-1, 4); f = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P[:, nx // 2 + 6], axis=0), axis=1))]; vt = np.stack([np.repeat((s[None] + 1) / 2, r, 0), 1 - np.repeat((L / L[-1])[:, None], nx, 1)], -1).reshape(-1, 2)
    nn = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]]); 
    if nn[-1, 2] > 0: f = f[:, ::-1]
    e = len(p); inside = p + vnormals(p, f) * -.004; f2 = np.concatenate([f, f[:, ::-1] + e])  # a lining, so the inside is never see-through
    return dict(f=f2, vt=np.r_[vt, vt], ft=f2.copy(), mat={}, dir='', name='cape'), np.r_[p, inside]

def crown_paint(gold='#e2b040', velvet='#7a1022', gems=('#b3122a', '#1d4fa8', '#157a4a')):
    def f(x, P, k, i):
        u, v = i['uv'][..., 0], i['uv'][..., 1]; g = (.86 + .14 * np.sin(v * 90))[..., None]; y = hexc(gold) * g; y = np.where(((v > .19) & (v < .46))[..., None], hexc(velvet), y); a = (u * 16) % 1 - .5; j = np.floor(u * 16).astype(int) % 3; m = np.hypot(a * .75, (v - .915) * 12) < .3; e = np.hypot(a * .75, (v - .915) * 12) < .4
        y = np.where(e[..., None], hexc(gold) * .6, y); c = np.array([hexc(z) for z in gems])[j]; y = np.where(m[..., None], c * (1.25 - .5 * np.hypot(a, (v - .915) * 12))[..., None], y); return y
    return f

def comp_of(a, p):
    from scipy.sparse.csgraph import connected_components
    q, g, inv = p, a['f'], None; n = len(q); A = sp.csr_matrix((np.ones(len(g) * 2), (np.r_[g[:, 0], g[:, 1]], np.r_[g[:, 1], g[:, 2]])), shape=(n, n)); return connected_components(A, False)[1][g[:, 0]]
def skirt(R, p, f, W, y1=.95, rounds=22):
    """A long skirt is one cloth: below the hips the pull of the two legs is spread over it, so it does not pinch between them."""
    q, g, inv = weld(p, f); w = np.zeros((len(q), W.shape[1])); w[inv] = W; e = np.concatenate([g[:, [0, 1]], g[:, [1, 2]], g[:, [2, 0]]]); e = np.unique(np.concatenate([e, e[:, ::-1]]), axis=0)
    A = sp.csr_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(len(q),) * 2) + sp.eye(len(q)); A = sp.diags(1 / np.asarray(A.sum(1)).ravel()) @ A; k = np.clip((y1 - q[:, 1]) / .2, 0, 1)[:, None]; J = R.B.names.index
    for s in ('Left', 'Right'):  # a hem has no ankle: feet do not pull on it, shins do, so that a stride opens it
        for b in ('Foot', 'ToeBase'): w[:, J(s + 'Leg')] += w[:, J(s + b)] * k[:, 0]; w[:, J(s + b)] *= 1 - k[:, 0]
    for _ in range(rounds): w = w * (1 - k) + (A @ w) * k
    return w[inv]

def piece(sex, slot, d, layers):
    R = reg(sex); kind = d.get('kind', slot)
    if d.get('cape'): a, p = make_cape(R, layers, d); return a, p, np.maximum(gap(R, p)[0], .001), cape_skin(R, p)
    if d.get('make'): a, p = MAKERS[d['make']](R, layers, d); return a, p, np.maximum(gap(R, p)[0], .001), skin(R, p, a['f'], 'hair')
    a = load(d['src'], sex); cp = d.get('part')
    if cp: a = cp(a) if callable(cp) else PARTS[cp](a)
    if len(a['f']) > d.get('tris', 6000) * 1.05: a = simplify(a, d.get('tris', 6000))
    p = transport(R, a, kind='' if d.get('face') else kind, smooth=d.get('smooth', .02))
    if d.get('rigid'):  # metal keeps its own shape: the best affine fit of the soft one
        M = np.linalg.lstsq(np.c_[a['g'], np.ones(len(p))], p, rcond=None)[0]; p = np.c_[a['g'], np.ones(len(p))] @ M
    if d.get('scale'): c = (p.min(0) + p.max(0)) / 2; p = (p - c) * np.array(d['scale']) + c
    if d.get('move'): p = p + np.array(d['move'])
    if d.get('len'): y0 = d.get('len_from', 1.36); m = p[:, 1] < y0; p[m, 1] = y0 - (y0 - p[m, 1]) * d['len']
    if d.get('deform'): p = d['deform'](p)
    if d.get('below') or d.get('above_y'):
        y = p[a['f']][..., 1].mean(1); keep = (y < d.get('below', 9)) & (y > d.get('above_y', -9)); u, i = np.unique(a['f'][keep], return_inverse=True); a = dict(a); a['ft'] = a['ft'][keep]; a['f'] = i.reshape(-1, 3); a['W'] = a['W'][u]; a['g0'] = a['g0'][u]; p = p[u]
    while len(a['f']) < d.get('subd', 1200): p, a = subdivide(p, a)
    e = np.full(len(p), d.get('ease', .007)); t = cKDTree(R.B.pos)
    if layers: x = around(R, layers, d.get('cap', .05))[t.query(p, k=3)[1]].max(1); e = np.maximum(e, np.where(x > 0, x + d.get('over', .005), 0))
    if d.get('rigid'): pass
    elif kind == 'shoes': p = pushout(R, p, a['f'], np.where(p[:, 1] > .055, np.where(p[:, 1] > .11, .016, .004), -1), alpha=4)
    elif kind == 'hair':
        m = p[:, 1] < R.B.jp['Neck'][1] + .05; e[m] = np.maximum(e[m], d.get('back', .03)); p = pushout(R, p, a['f'], e, alpha=.6)
    else: p = closeseams(pushout(R, layered(R, p, e), a['f'], e, alpha=d.get('alpha', .6)), a['f'], d.get('seam', .006))
    if d.get('tuck'): g, nn, _ = gap(R, p); h = np.clip((d['tuck'] - p[:, 1]) / .08, 0, 1); p = p - nn * ((g - np.where(g > 0, .006 * (1 - np.exp(-g / .006)), g)) * h)[:, None]  # trouser legs that go into boots
    if kind == 'shoes' and p[:, 1].min() < -.019: m = p[:, 1] < .02; p[m, 1] = .02 - (.02 - p[m, 1]) * .039 / (.02 - p[:, 1].min())  # a thick sole stands on the ground, not in it
    if d.get('drape'): g, nn, _ = gap(R, p); h = np.clip((np.abs(p[:, 0]) - .06) / .06, 0, 1) * (p[:, 1] < 1.66); p = p - nn * (np.maximum(g - d['drape'], 0) * h)[:, None]  # mail lies on the shoulders, it does not stand off them
    g = gap(R, p)[0]
    W = skin(R, p, a['f'], {'full': 'top'}.get(kind, kind))
    if d.get('skirt'): W = skirt(R, p, a['f'], W)
    return a, p, g, W

def posmap(uv, tri, S, comp):
    """The body position under every texel (nearest triangle beyond the edges, so seams do not show)."""
    P = np.zeros((S, S, 3)); k = np.zeros((S, S), bool); C = np.zeros((S, S), int)
    for t, q, c_ in zip(uv * S, tri, comp):
        x0, y0 = np.floor(t.min(0) - 1).astype(int).clip(0, S - 1); x1, y1 = np.ceil(t.max(0) + 1).astype(int).clip(1, S)
        X, Y = np.meshgrid(np.arange(x0, x1) + .5, np.arange(y0, y1) + .5); d = (t[1, 0] - t[0, 0]) * (t[2, 1] - t[0, 1]) - (t[2, 0] - t[0, 0]) * (t[1, 1] - t[0, 1])
        if abs(d) < 1e-9 or not X.size: continue
        b = ((X - t[0, 0]) * (t[2, 1] - t[0, 1]) - (t[2, 0] - t[0, 0]) * (Y - t[0, 1])) / d; c = ((t[1, 0] - t[0, 0]) * (Y - t[0, 1]) - (X - t[0, 0]) * (t[1, 1] - t[0, 1])) / d
        m = (b > -.08) & (c > -.08) & (b + c < 1.08); P[y0:y1, x0:x1][m] = (q[0] + b[..., None] * (q[1] - q[0]) + c[..., None] * (q[2] - q[0]))[m]; k[y0:y1, x0:x1] |= m; C[y0:y1, x0:x1][m] = c_
    from scipy.ndimage import distance_transform_edt as edt
    if k.any() and not k.all(): i = edt(~k, return_distances=False, return_indices=True); P = P[i[0], i[1]]; C = C[i[0], i[1]]
    return P, k, C

def picture(a, p, d, S):
    uv = a['vt'][a['ft']].copy(); uv[..., 1] = 1 - uv[..., 1]; uv -= np.floor(uv.reshape(-1, 3, 2).mean(1, keepdims=True) if (uv.max() > 1.001 or uv.min() < -.001) else 0); uv = np.clip(uv, 0, 1)
    co = comp_of(a, p); P, k, C = posmap(uv, p[a['f']], S, co); a['lo'] = {c: (p[a['f'][co == c]][..., 1].min(), p[a['f'][co == c]][..., 1].max(), np.abs(p[a['f'][co == c]][..., 0]).max()) for c in np.unique(co)}; UVG = np.stack(np.meshgrid((np.arange(S) + .5) / S, (np.arange(S) + .5) / S), -1); t = d.get('tex') or a['mat'].get('diffuseTexture'); alpha = np.ones((S, S))
    if d.get('plain'): x = np.ones((S, S, 3)) * hexc(d['plain'])
    elif t: im = opened(os.path.join(a['dir'], t)).convert('RGBA').resize((S, S), Image.LANCZOS); alpha = np.asarray(im)[..., 3] / 255.; x = np.asarray(bleed(im, im.getchannel('A')).convert('RGB')).astype(float) / 255 if (alpha[k] < .5).any() else np.asarray(im.convert('RGB')).astype(float) / 255
    else: x = np.ones((S, S, 3)) * np.array([float(v) for v in a['mat'].get('diffuseColor', '.8 .8 .8').split()][:3])
    if d.get('fill'):  # the empty ground of the source's picture is not a colour of the garment
        from scipy.ndimage import distance_transform_edt as edt, binary_dilation; z = binary_dilation(x.max(-1) < .05, iterations=3); i = edt(z, return_distances=False, return_indices=True); x = x[i[0], i[1]]
    if not d.get('plain'):
        m = k & (alpha > .5); x = np.asarray(recolour(Image.fromarray((np.clip(x, 0, 1) * 255).astype(np.uint8)), d, m)).astype(float) / 255
    n = np.full((S, S, 3), [.5, .5, 1.]); nt = a['mat'].get('normalmapTexture')
    if nt and d.get('normal', True) and os.path.exists(os.path.join(a['dir'], nt)): n = np.asarray(opened(os.path.join(a['dir'], nt)).convert('RGB').resize((S, S), Image.LANCZOS)).astype(float) / 255; n[..., 1] = 1 - n[..., 1]
    if d.get('paint'):
        r = d['paint'](x, P, k, dict(C=C, lo=a['lo'], uv=UVG))
        if isinstance(r, tuple): x, alpha = r[0], alpha * r[1]
        else: x = r
    if (alpha[k] < .5).mean() < .004 or d.get('noalpha'): alpha = np.ones((S, S))
    return uv, np.clip(x, 0, 1), n, alpha

def costume(sex, slot, id_, parts, opt, out):
    R = reg(sex); L = []; made = []
    for d in parts: a, p, g, W = piece(sex, slot, d, [l for l in L] if d.get('above', True) else []); made.append((a, p, g, W)); L.append((p, a['f'], g))
    S = opt.get('size', 1024 if slot == 'full' or len(parts) > 1 else 512); rc = opt.get('rects', RECT[len(parts)]); base = np.zeros((S, S, 3)); nor = np.full((S, S, 3), [.5, .5, 1.]); al = np.ones((S, S))
    V = []; F = []; UV = []; WW = []; G = []; off = 0
    for (a, p, g, W), d, (x0, y0, w, h) in zip(made, parts, rc):
        T = int(S * max(w, h)); uv, x, n, k = picture(a, p, d, T); xs, ys, ws, hs = [int(round(v * S)) for v in (x0, y0, w, h)]
        rs = lambda z, mode: np.asarray(Image.fromarray((np.clip(z, 0, 1) * 255 + .5).astype(np.uint8), mode).resize((ws, hs), Image.LANCZOS)) / 255.
        base[ys:ys + hs, xs:xs + ws] = rs(x, 'RGB'); nor[ys:ys + hs, xs:xs + ws] = rs(n, 'RGB'); al[ys:ys + hs, xs:xs + ws] = rs(k, 'L')
        b = 1.5 / S; uv = np.stack([x0 + b + uv[..., 0] * (w - 2 * b), y0 + b + uv[..., 1] * (h - 2 * b)], -1)
        V.append(p); F.append(a['f'] + off); UV.append(uv); WW.append(W); G.append(g); off += len(p)
    p = np.concatenate(V); f = np.concatenate(F); uv = np.concatenate(UV).reshape(-1, 2); uv[:, 1] = 1 - uv[:, 1]; W = np.concatenate(WW); g = np.concatenate(G); a = dict(f=f, vt=uv, ft=np.arange(len(uv)).reshape(-1, 3))
    # what hides the skin: only the parts that lie on the body (not a cape), taken together
    cover = [(q, fc) for q, fc, d in zip(V, [m[0]['f'] for m in made], parts) if not d.get('cape') and not d.get('nohide')]
    n = 0; vv = []; ff = []
    for q, fc in cover: vv.append(q); ff.append(fc + n); n += len(q)
    fl = hides(R, np.concatenate(vv), np.concatenate(ff), slot, opt)
    if any(d.get('skirt') for d in parts):
        lo = opt.get('knee', .5); y = R.B.pos[:, 1]; fl |= ((y > lo) & (y < .98) & (np.abs(R.B.pos[:, 0]) < .34))[R.B.idx].all(1)
    if opt.get('feet'): y = R.B.pos[:, 1]; fl |= (y < opt['feet'])[R.B.idx].all(1)
    look = dict(wrap='clamp', roughness=opt.get('rough', .85), metalness=opt.get('metal', 0))
    if opt.get('hem'): look['hem'] = opt['hem']
    o = f'{out}/{id_}'
    def save(z, path, lim):
        q = 88; im = Image.fromarray((np.clip(z, 0, 1) * 255 + .5).astype(np.uint8))
        while True:
            im.save(path, quality=q, optimize=True, subsampling=0 if q > 80 else 2)
            if os.path.getsize(path) < lim or q < 50: return
            q -= 6
    save(base, o + '_base.jpg', 160 * 1024); m = np.abs(nor - [.5, .5, 1]).max() > .03
    save(np.asarray(Image.fromarray((nor * 255).astype(np.uint8)).resize((512, 512) if m else (64, 64), Image.LANCZOS)) / 255., o + '_normal.jpg', 90 * 1024)
    if os.path.exists(o + '_alpha.png'): os.remove(o + '_alpha.png')
    if al.min() < .5: look['alphaTest'] = opt.get('cut', .4); Image.fromarray((al * 255).astype(np.uint8)).resize((512, 512), Image.LANCZOS).save(o + '_alpha.png', optimize=True)
    nv, nt = write(o + '.glb', R, id_, p, a, W, fl, look); np.savez(o + '.npz', p=p, f=f, g=g)
    kb = sum(os.path.getsize(q) for q in glob.glob(o + '.glb') + glob.glob(o + '_*.*g')) // 1024
    return al.min() < .5, f"{id_} v{nv} t{nt} in {(g < 0).sum()} y {p[:, 1].min():.2f}-{p[:, 1].max():.2f} x{abs(p[:, 0]).max():.2f} hid {fl.mean():.2f} {kb}KB"

# ---- paint: drawn from where a texel lies on the body, so it runs on over the seams of the source's own layout
def chain(base='#8d9299', dark='#2c2f35', n=95):
    def f(x, P, k, i):
        S = x.shape[0]; ang = np.arctan2(P[..., 0], P[..., 2] - .02); u = (P[..., 0] + P[..., 2] * .9) * n; v = P[..., 1] * n * 1.05
        row = np.floor(v); uu = u + .5 * (row % 2); du = uu - np.floor(uu) - .5; dv = v - row - .5; r = np.hypot(du, dv * .95); ring = np.exp(-((r - .36) / .13) ** 2); l = x @ [.3, .59, .11]; l = np.clip(l / max(np.median(l[k]), .02), .6, 1.5)[..., None] ** .5
        return (hexc(dark) + (hexc(base) - hexc(dark)) * ring[..., None]) * l * (.9 + .25 * (dv < 0)[..., None] * ring[..., None])
    return f
def cloth(c, trim=None, hem=0, front=0, cuff=0, waist=None, dots=None, mantle=False):
    """One colour with the source's own folds; gold at the hem, down the front, at the wrists; dots (ermine, stars)."""
    def f(x, P, k, i):
        l = x @ [.3, .59, .11]; l = np.clip(l / max(np.median(l[k]), .03), .55, 1.6)[..., None]; y = hexc(c) * (1 + (l - 1) * .55); X, Y, Z = P[..., 0], P[..., 1], P[..., 2]; m = np.zeros(X.shape, bool); lo = Y[k].min()
        if hem: m |= Y < lo + hem
        if front: m |= (np.abs(X) < front) & (Z > .05)
        if cuff: m |= np.abs(X) > np.abs(X[k]).max() - cuff
        if waist: m |= (Y > waist[0]) & (Y < waist[1]) & (np.abs(X) < .3)
        if dots:
            rng = np.random.default_rng(4); q = P[k][rng.integers(0, k.sum(), dots[1])]; dd = cKDTree(q).query(P.reshape(-1, 3))[0].reshape(X.shape); di = P.reshape(-1, 3) - q[cKDTree(q).query(P.reshape(-1, 3))[1]]; an = np.arctan2(di[:, 1], np.where(np.abs(P.reshape(-1, 3)[:, 2]) > np.abs(P.reshape(-1, 3)[:, 0]) * .5, di[:, 0], di[:, 0] + di[:, 2])).reshape(X.shape); v = np.abs(((an - np.pi / 2) / (2 * np.pi / 5) + .5) % 1 - .5) * 2; s = dd < dots[2] * (1 - .58 * v ** .8); y = np.where(s[..., None], hexc(dots[0]), y)
        if mantle:  # the source's own shoulder piece, in white fur
            z = np.vectorize(lambda c_: i['lo'].get(c_, (0, 0, 9))[0] > 1.25 and i['lo'][c_][1] > 1.5 and i['lo'][c_][2] < .5)(i['C']); y = np.where(z[..., None], fur(np.where(np.abs(X) > .16, Y * 1.2 + X, X), np.where(np.abs(X) > .16, X, Y) * 1.2, 17), y)
        if trim: w = .82 + .3 * (np.sin(Y * 260 + X * 260) * np.sin(Y * 260 - X * 260 + Z * 130) > 0)[..., None]; y = np.where(m[..., None], hexc(trim) * w * (.6 + .4 * l), y)
        return y
    return f
def fur(X, Y, n=20):
    """White fur with black tails."""
    v = Y * n; r = np.floor(v); du = (X * n + .5 * (r % 2)) % 1 - .5; dv = v % 1 - .5; tail = (np.abs(du) < .1 * (1.3 - (dv + .3))) & (np.abs(dv) < .27); g = np.random.default_rng(1).normal(0, .035, X.shape)
    return np.where(tail[..., None], [.09, .08, .09], (np.array([.94, .93, .9]) + g[..., None]))
def cape_paint(c, trim=None, edge=.05, top=.17, inside=None, ermine=False, pattern=None):
    """The cape's own layout: u across, v from the collar to the hem."""
    def f(x, P, k, i):
        u, v = i['uv'][..., 0], i['uv'][..., 1]; fold = (1 + .13 * np.cos((u * 2 - 1) * np.pi * 5.5) * np.clip(v * 1.4, 0, 1))[..., None]; g = np.random.default_rng(2).normal(0, .02, u.shape)[..., None]; y = hexc(c) * (fold + g)
        if pattern == 'fleur':
            a, b = (u * 9) % 1 - .5, (v * 17 + .5 * (np.floor(u * 9) % 2)) % 1 - .5; m = (np.abs(a) + np.abs(b) * .8 < .17) | (np.hypot(np.abs(a) - .24, b) < .05) | (np.hypot(a, np.abs(b) - .3) < .055); y = np.where(m[..., None], hexc(trim or '#c99a3a') * fold, y)
        e = (u < edge) | (u > 1 - edge) | (v > 1 - edge * .8) | (v < top)
        if ermine: y = np.where(e[..., None], fur(u * .7, v * 1.35, 19), y)
        elif trim: y = np.where((((u < edge) | (u > 1 - edge) | (v > 1 - edge * .7)))[..., None], hexc(trim) * (.85 + .25 * (np.sin(v * 300) * np.sin(u * 160) > 0))[..., None], y)
        return y
    return f
def tabard(c1, c2, trim, w=.0):
    """A heraldic surcoat: quartered in two colours, edged in metal thread."""
    def f(x, P, k, i):
        l = x @ [.3, .59, .11]; l = np.clip(l / max(np.median(l[k]), .03), .7, 1.4)[..., None]; X, Y = P[..., 0], P[..., 1]; q = (X > 0) ^ (Y > 1.05); y = np.where(q[..., None], hexc(c1), hexc(c2)) * (.6 + .4 * l) * (1 + np.random.default_rng(3).normal(0, .025, X.shape))[..., None]
        m = (Y < Y[k].min() + .03) | (np.abs(X) < .006) | (np.abs(Y - 1.05) < .006) | ((np.abs(X) > np.abs(X[k]).max() - .012) & (Y > 1.2)); return np.where(m[..., None], hexc(trim), y)
    return f
def metal(c, dark=.35, leather=False):
    """Plain metal in one colour, keeping the scratches of the source."""
    def f(x, P, k, i):
        l = x @ [.3, .59, .11]; l = np.clip(l / max(np.median(l[k]), .03), dark, 1.2)[..., None]; s = x.max(-1) - x.min(-1); return np.where((s > .2)[..., None] & leather, x * 1.1, hexc(c) * (.45 + .55 * l))
    return f
def noise(shape, seed=5, s=(9, 3, 1)):
    from scipy.ndimage import gaussian_filter as gf
    g = np.random.default_rng(seed).normal(0, 1, shape); z = sum(gf(g, k) / gf(g, k).std() for k in s) / len(s); return z
def steel(c, scratch=.09, rivets=0, line=None):
    """Beaten metal; rivets along the lower edge, engraved lines at the given heights of the picture."""
    def f(x, P, k, i):
        u, v = i['uv'][..., 0], i['uv'][..., 1]; y = hexc(c) * (1 + scratch * noise(u.shape))[..., None]
        if rivets: r = np.hypot(((u * rivets) % 1 - .5) * 1., (v - .3) * rivets * .16) < .2; y = np.where(r[..., None], hexc(c) * 1.45, y)
        for l in line or (): y = np.where((np.abs(v - l) < .008)[..., None], y * .6, y)
        return y
    return f
def bronze(eye, c='#b98236'):
    def f(x, P, k, i):
        al, rim = corinthian_cut(eye)(P); y = hexc(c) * (1 + .08 * noise(al.shape))[..., None]; y = np.where((rim < .55)[..., None], hexc(c) * 1.3, y); inner = P[..., 1] > 9; return y, al
    return f
def furry(c):
    def f(x, P, k, i): z = noise(x.shape[:2], 7, (2.5, 1.2)); return hexc(c) * (1 + .16 * z)[..., None]
    return f
def horn(x, P, k, i):
    v = i['uv'][..., 1]; return (hexc('#d9cba8') * (1 - v)[..., None] + hexc('#3b2f26') * v[..., None]) * (.9 + .1 * np.sin(v * 160) + .05 * noise(v.shape))[..., None]
def hair_brush(c):
    def f(x, P, k, i): u, v = i['uv'][..., 0], i['uv'][..., 1]; z = np.random.default_rng(3).normal(0, 1, v.shape[0]); from_ = np.interp(v, np.linspace(0, 1, len(z)), z); return hexc(c) * (.8 + .16 * from_ + .35 * (1 - np.abs(u)))[..., None]
    return f
def hat_paint(c, band='#c9a24a', stars=None, buckle=None, edge=None):
    def f(x, P, k, i):
        u, v = i['uv'][..., 0], i['uv'][..., 1]; y = hexc(c) * (1 + .06 * noise(u.shape, 11) + .07 * np.sin(v * 70) * (v < .5))[..., None]
        if stars:
            rng = np.random.default_rng(8); q = rng.uniform([0, .04], [1, .99], (46, 2)); s = np.array([1.0, 1.0]); D = (np.stack([u, v], -1)[..., None, :] - q) * [.62 * 1, .62]; w = np.where(v < .55, .25 + .75 * v / .55, 1.2)[..., None]; dx = D[..., 0] * w; r = np.hypot(dx, D[..., 1]); an = np.arctan2(-D[..., 1], dx); st = np.abs(((an - np.pi / 2) / (TAU_ / 5) + .5) % 1 - .5) * 2; m = (r < .021 * (1 - .58 * st ** .8)).any(-1); y = np.where(m[..., None], hexc(stars), y)
        b = (v > .47) & (v < .56); y = np.where(b[..., None], hexc(band) * (1 + .08 * np.sin(u * 400))[..., None], y)
        if buckle: q = np.maximum(np.abs(u - .5) * 3.4, np.abs(v - .515) * 1.7); y = np.where(((q < .09) & (q > .055))[..., None], hexc(buckle), y)
        if edge: y = np.where((v > .975)[..., None], hexc(edge), y)
        return y
    return f
TAU_ = 2 * np.pi
