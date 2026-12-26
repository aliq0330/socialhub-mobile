"""
Hırsız Polis, the neighbourhood of the game, step 2: everything built, by code, around the measures of the engine, and its light worked out.
  node --experimental-strip-types tools/games/copsrobbers/measures.mjs > <work>/measures.json
  python tools/games/copsrobbers/town.py <work folder> build                      -> <work>/town.blend (what is where, unwrapped)
  python tools/games/copsrobbers/town.py <work folder> bake <noon|golden|night|cloudy> [samples] [size]   -> <work>/light_<day>.npy, grid_<day>.npy
Metres; x to the east, y to the NORTH (= minus z of the game), z up. `finish.py` makes the files of the phone out of it.
"""
import json, math, os, random, sys, time
import bpy, numpy as np
from mathutils import Matrix, Vector
W, MODE = sys.argv[1:3]; t0 = time.time(); R = random.Random(7)
if MODE == 'build':
    E = json.load(open(f'{W}/measures.json')); A = json.load(open(f'{W}/atlas.json'))
    lin = lambda c: tuple((v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4) for v in (int(c[i:i + 2], 16) / 255 for i in (1, 3, 5)))
    # ---------------------------------------------------------------- materials: a tile of the picture, how large it is, its colour, how much it shines at night
    MAT = {}
    def tiled(name, tile, size, color=None, glow=0, turn=False): m = np.array(A['tiles'][tile]['mean']); MAT[name] = dict(tile=A['tiles'][tile]['i'], size=size, tint=tuple(np.array(lin(color)) / m) if color else (1, 1, 1), bake=tuple(lin(color)) if color else tuple(m), glow=glow, turn=turn)
    def drawn(name, rect, glow=0, tint=(1, 1, 1)): r = A['rects'][rect]; MAT[name] = dict(tile=31, rect=r['box'], tint=tint, bake=tuple(np.array(r['mean']) * tint), glow=glow)
    def plain(name, color, glow=0): x0, y0, x1, y1 = A['rects']['white']['box']; MAT[name] = dict(tile=31, rect=[(x0 + x1) / 2, (y0 + y1) / 2] * 2, tint=lin(color), bake=lin(color), glow=glow)
    WALLS = dict(sari='#E8B650', gul='#DC8A78', mavi='#7DAAC2', krem='#EDDFC2', yesil='#9DB888', kiremit='#C8684A', lila='#B99CC4', beyaz='#EFEADF', turkuaz='#66ADA3', hardal='#D29D3C')
    for k, c in WALLS.items(): tiled(k, 'plaster', 3.2, c)
    tiled('tas', 'stone', 2.2); tiled('tugla', 'brick', 2.2); tiled('mermer', 'concrete', 2.6, '#DDD6C8'); tiled('kaldirim', 'paving', 2.6, '#B9AB96'); tiled('teras', 'paving', 2.0, '#C77E5C'); tiled('beton', 'concrete', 3, '#A39C90')
    tiled('kiremitcati', 'rooftile', 2.4); tiled('mahya', 'plaster', 1.2, '#A9502F'); tiled('ahsap', 'planks', 1.6, '#8E5E3A'); tiled('koyuahsap', 'darkplanks', 1.7); tiled('kepenk', 'shutter', 1.6, '#5C7686'); tiled('ortu', 'plaster', 2.2, '#8E949C'); tiled('cuval', 'concrete', .8, '#C9A877')
    for k, c in dict(d_yesil='#2F6B57', d_mavi='#2D5C82', d_kahve='#6E4427', d_kirmizi='#93382E', d_beyaz='#EFEADF').items(): plain(k, c); tiled('p' + k[1:], 'slats', 1, c); tiled('k' + k[1:], 'planks', 1.4, c)
    for k, c in dict(demir='#2A2E35', celik='#9AA3AB', depo='#D7DBDD', siyah='#17181D', lacivert='#1B2A4A', altin='#E9AE2E', t_kirmizi='#D2382E', t_beyaz='#F6EFE2', t_yesil='#2E8B57', t_mavi='#2F6FB0', t_sari='#F2B632', t_mor='#7B4B94', toprak='#4A3626', su='#3E8FA0', karanlik='#0C0B0C', cini='#3FA39B').items(): plain(k, c)
    plain('boya_k', '#C23A2B'); plain('boya_m', '#7FB7C9'); plain('krom', '#C9CED6'); plain('cam', '#26343F'); plain('far_', '#FFF3D2', .5)
    plain('ampul', '#FFE2B0', 1.0); plain('mavilamba', '#5C97FF', 1.0); plain('kirmizilamba', '#FF5348', .8); plain('icisik', '#FFC46B', .6)
    for i in range(8): drawn(f'w{i}', f'w{i}', .62 if i >= 4 else 0)
    for k in ('bakkal', 'kuyumcu', 'firin', 'kahve', 'berber', 'banka'): drawn('v_' + k, 'v_' + k, .8); drawn('s_' + k, 's_' + k, .3)
    for k in ('s_karakol', 's_hapis', 's_depo'): drawn(k, k, .3)
    for k in ('f0', 'f1', 'f2', 'f3', 'pole', 'police', 'rug', 'p_wanted', 'p_tea'): drawn(k, k)
    # ---------------------------------------------------------------- corners: place, picture, colour, tile, sway, where
    V, UV, TINT, BAKE, KIND, F, FAR = [], [], [], [], [], [], []
    state = dict(sway=0.0, far=0, dim=1.0)
    def add(mat, v, faces, uv=None, out='c'):
        """`out`: 'c' = a closed body, faces look away from its middle; a direction; 'both' = cloth seen from both sides; 'wound' = as the corners go round."""
        m = MAT[mat]; v = [Vector(p) for p in v]; c = sum(v, Vector()) / len(v); at = 0
        for q in faces:
            p = [v[i] for i in q]; u = uv[at:at + len(q)] if uv else None; at += len(q); n = Vector()
            for i in range(len(p)): n += (p[i] - p[0]).cross(p[(i + 1) % len(p)] - p[0])
            if n.length < 1e-9: continue
            n.normalize(); look = (sum(p, Vector()) / len(p) - c) if out == 'c' else None if out in ('both', 'wound') else Vector(out)
            if look is not None and n.dot(look) < 0: p = p[::-1]; u = u[::-1] if u else None; n = -n
            for back in ((False, True) if out == 'both' else (False,)):
                if out == 'both': p = [q - n * .004 for q in p] if back else [q + n * .004 for q in p]   # apart, or each would darken the other
                if back: p = p[::-1]; u = u[::-1] if u else None; n = -n
                k = len(V)
                for i, w in enumerate(p):
                    V.append(tuple(w))
                    if m['tile'] == 31: b = m['rect']; s, t = u[i] if u else (.5, .5); UV.append((b[0] + (b[2] - b[0]) * s, b[1] + (b[3] - b[1]) * (1 - t)))
                    elif u: UV.append((u[i][0], -u[i][1]))
                    else:
                        a = max(range(3), key=lambda j: abs(n[j])); s, t = ((w.y, w.z), (w.x, w.z), (w.x, w.y))[a]; s, t = (t, s) if m['turn'] else (s, t); UV.append((s / m['size'], -t / m['size']))
                    TINT.append((*(x * state['dim'] for x in m['tint']), m['glow'])); BAKE.append((*(min(.9, x) for x in m['bake']), 1)); KIND.append((m['tile'], state['sway']))
                F.append(tuple(range(k, k + len(p)))); FAR.append(state['far'])
    CUBE = dict(b=(0, 3, 2, 1), t=(4, 5, 6, 7), f=(0, 1, 5, 4), r=(1, 2, 6, 5), k=(2, 3, 7, 6), l=(3, 0, 4, 7))
    def cube(x0, y0, z0, x1, y1, z1, mat, skip=''): sk = skip + ('b' if z0 <= .02 else ''); add(mat, [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], [q for k, q in CUBE.items() if k not in sk])
    def rod(a, b, r, mat, n=6, ends=False, r2=None):
        a, b = Vector(a), Vector(b); d = (b - a).normalized(); s = d.orthogonal().normalized(); t = d.cross(s); ring = [(s * math.cos(2 * math.pi * i / n) + t * math.sin(2 * math.pi * i / n)) for i in range(n)]; r2 = r if r2 is None else r2
        add(mat, [a + q * r for q in ring] + [b + q * r2 for q in ring], [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)] + ([tuple(range(n))[::-1], tuple(range(n, 2 * n))] if ends else []))
    def lathe(p, x, y, z, mat, n=10, sx=1.0, sy=1.0):
        p = p if p[-1][1] >= p[0][1] else p[::-1]   # from below to above the corners go round so that the outside is seen
        add(mat, [(x + r * sx * math.cos(2 * math.pi * i / n), y + r * sy * math.sin(2 * math.pi * i / n), z + h) for r, h in p for i in range(n)], [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(len(p) - 1) for i in range(n)], None, 'wound')
    def ball(c, r, mat, n=6, flat=1.0): lathe([(max(1e-3, r * math.sin(math.pi * j / 4)), -r * flat * math.cos(math.pi * j / 4)) for j in range(5)], *c, mat, n)
    class Face:
        """A wall seen from outside: a to the right, z up, d out of the wall."""
        def __init__(s, x, y, n, wide): s.o = (x, y); s.n = {'S': (0, -1), 'N': (0, 1), 'E': (1, 0), 'W': (-1, 0)}[n]; s.u = (-s.n[1], s.n[0]); s.w = wide; s.out = (*s.n, 0)
        def p(s, a, z, d=0): return (s.o[0] + s.u[0] * a + s.n[0] * d, s.o[1] + s.u[1] * a + s.n[1] * d, z)
        def box(s, a0, z0, d0, a1, z1, d1, mat, skip=''): sk = skip + ('b' if z0 <= .02 else '') + ('f' if d0 <= .131 else ''); add(mat, [s.p(a, z, d) for z in (z0, z1) for a, d in ((a0, d0), (a1, d0), (a1, d1), (a0, d1))], [q for k, q in CUBE.items() if k not in sk])
        def quad(s, a0, z0, a1, z1, d, mat, uv=((0, 0), (1, 0), (1, 1), (0, 1))): add(mat, [s.p(a0, z0, d), s.p(a1, z0, d), s.p(a1, z1, d), s.p(a0, z1, d)], [(0, 1, 2, 3)], list(uv), s.out)
        def board(s, a0, z0, a1, z1, d, thick, mat, pic): s.box(a0, z0, d, a1, z1, d + thick, mat, 'k'); s.quad(a0, z0, a1, z1, d + thick, pic)
    LEAF = []   # cards of leaves: four corners, picture, shade
    def leaves(c, size, pic, shade=1.0, n=None, spin=None):
        n = Vector(n or (R.uniform(-1, 1), R.uniform(-1, 1), R.uniform(.1, 1))).normalized(); s = n.orthogonal().normalized(); t = n.cross(s); a = R.random() * 6.28 if spin is None else spin; u, v = s * math.cos(a) + t * math.sin(a), t * math.cos(a) - s * math.sin(a); c = Vector(c); LEAF.append(([tuple(c + (u * i + v * j) * size / 2) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))], pic, shade))
    LAMPS = []   # place, colour, watts, radius, by which light: 1 night, 2 dusk too
    WARM = (1, .62, .28)
    # ---------------------------------------------------------------- parts of houses
    def window(f, a, z, wood, w=1.02, h=1.46, d=0.0, shutters=True, pic=None, plants=True):
        x0, x1 = a - w / 2, a + w / 2; pic = pic or f'w{R.choice([0, 1, 2, 3, 0, 1, 4, 5, 6, 7])}'; t = .08; dd = 'd' + wood[1:]
        f.box(x0 - t, z - t, d, x1 + t, z + h + t, d + .07, dd, 'k'); f.quad(x0 - t, z - t, x1 + t, z + h + t, d + .07, dd); f.quad(x0, z, x1, z + h, d + .073, pic)
        f.box(a - .025, z, d + .074, a + .025, z + h, d + .1, dd); f.box(x0, z + h * .64, d + .074, x1, z + h * .64 + .045, d + .1, dd); f.box(x0 - .16, z - .16, d, x1 + .16, z - .07, d + .2, 'mermer')
        if shutters:
            for s in (-1, 1): b = a + s * (w / 2 + .09 + .26); f.box(b - .25, z - .05, d, b + .25, z + h + .05, d + .055, dd, 'k'); f.quad(b - .25, z - .05, b + .25, z + h + .05, d + .055, 'p' + wood[1:])
        if plants and R.random() < .42:
            f.box(x0 + .02, z - .07, d + .1, x1 - .02, z + .1, d + .34, 'd_kahve')
            for i in range(3): leaves(f.p(x0 + .2 + i * (w - .4) / 2, z + .24, d + .24), .5, 2, .95, (*[f.n[0] + R.uniform(-.5, .5), f.n[1] + R.uniform(-.5, .5)], R.uniform(.4, 1)))
    def door(f, a, wood, w=1.1, h=2.2):
        wood = 'd_kahve' if wood == 'd_beyaz' else wood
        f.box(a - w / 2 - .14, 0, 0, a + w / 2 + .14, h + .14, .08, 'mermer'); f.box(a - w / 2, .14, .08, a + w / 2, h, .11, 'k' + wood[1:])
        for s in (-1, 1):
            for z0, z1 in ((.3, .95), (1.1, 1.95)): f.box(a + s * w / 4 - .19, z0, .11, a + s * w / 4 + .19, z1, .135, 'd' + wood[1:])
        ball(f.p(a + .08, 1.05, .16), .045, 'altin', 5); f.box(a - w / 2 - .25, 0, 0, a + w / 2 + .25, .16, .45, 'mermer')
    def rail(p, q, z, h=.95, step=.17):
        p, q = Vector((*p, z)), Vector((*q, z)); L = (q - p).length; up = Vector((0, 0, h)); rod(p + up, q + up, .028, 'demir', 4); rod(p + up * .1, q + up * .1, .016, 'demir', 3); n = max(1, int(L / step))
        for i in range(n + 1): b = p.lerp(q, i / n); rod(b, b + up, .011, 'demir', 3)
    def balcony(f, a, z, wood, w=2.5):
        f.box(a - w / 2, z - .16, 0, a + w / 2, z, 1.05, 'mermer'); e = w / 2 - .04; c = [f.p(a - e, 0, .06)[:2], f.p(a - e, 0, 1.0)[:2], f.p(a + e, 0, 1.0)[:2], f.p(a + e, 0, .06)[:2]]; [rail(c[i], c[i + 1], z) for i in range(3)]
        f.box(a - .6, z, 0, a + .6, z + 2.2, .07, 'd' + wood[1:]); [f.quad(a + s * .27 - .23, z + .12, a + s * .27 + .23, z + 2.08, .073, f'w{R.choice([1, 5, 6])}') for s in (-1, 1)]
        for s in (-1, 1):
            if R.random() < .7: p = f.p(a + s * (e - .2), z, .75); rod(p, (p[0], p[1], z + .3), .13, 'mahya', 7, True, .17); [leaves((p[0], p[1], z + .5), .6, R.choice([2, 2, 3]), .95) for _ in range(3)]
    def bay(f, a, z, h, wall, wood, w=3.0, deep=.85):
        """Cumba: the closed balcony of old Istanbul houses."""
        dd = 'd' + wood[1:]; f.box(a - w / 2, z - .12, 0, a + w / 2, z + h, deep, wall); f.box(a - w / 2 - .06, z - .2, 0, a + w / 2 + .06, z - .1, deep + .06, dd); f.box(a - w / 2 - .12, z + h - .05, 0, a + w / 2 + .12, z + h + .08, deep + .14, dd)
        for s in (-1, 0, 1): b = a + s * (w / 2 - .2); add(dd, [f.p(b - .07, z - .2, 0), f.p(b + .07, z - .2, 0), f.p(b + .07, z - .2, deep), f.p(b - .07, z - .2, deep), f.p(b - .07, z - .95, 0), f.p(b + .07, z - .95, 0)], [(0, 3, 4), (1, 5, 2), (4, 3, 2, 5)])
        for i in range(3): window(f, a + (i - 1) * w / 3.2, z + .75, wood, .62, 1.45, deep, False, plants=False)
        for s in (-1, 1): f.box(a + s * w / 2 - .06, z, deep - .02, a + s * w / 2 + .06, z + h - .05, deep + .05, dd)
    def awning(f, a0, a1, z, colors, out=1.35, drop=.5):
        n = max(4, round((a1 - a0) / .42)); state['sway'] = 0
        for i in range(n):
            x0, x1 = a0 + (a1 - a0) * i / n, a0 + (a1 - a0) * (i + 1) / n; m = colors[i % 2]; add(m, [f.p(x0, z, .02), f.p(x1, z, .02), f.p(x1, z - drop, out), f.p(x0, z - drop, out)], [(0, 1, 2, 3)], None, 'both')
            add(m, [f.p(x0, z - drop, out), f.p(x1, z - drop, out), f.p(x1, z - drop - .14, out), f.p((x0 + x1) / 2, z - drop - .25, out), f.p(x0, z - drop - .14, out)], [(0, 1, 2, 3, 4)], None, 'both')
        for x in (a0 + .05, a1 - .05): rod(f.p(x, z - .85, .05), f.p(x, z - drop - .02, out - .05), .02, 'demir', 4)
    def shop(f, a0, a1, id, cloth, wood, step=False):
        dd = 'd' + wood[1:]; m = (a0 + a1) / 2; e = a1 - 1.25; f.box(a0, 0, 0, a1, 3.0, .07, 'k' + wood[1:]); f.quad(a0 + .16, .62, e - .1, 2.4, .073, 'v_' + id); f.box(a0 + .1, .5, .07, e - .02, .62, .3, dd); f.box(a0 + .1, 2.4, .07, a1 - .1, 2.48, .17, dd)
        for x in (a0 + .08, e - .05, a1 - .08): f.box(x - .06, 0, .07, x + .06, 2.45, .17, dd)
        for i in range(1, 3): x = a0 + .16 + i * (e - .26 - a0) / 3; f.box(x - .02, .62, .074, x + .02, 2.4, .11, dd)
        f.box(e + .08, .12, .07, a1 - .2, 2.36, .1, dd, 'k'); f.quad(e + .08, .12, a1 - .2, 2.36, .1, dd); f.quad(e + .2, .75, a1 - .32, 2.24, .103, 'w4'); ball(f.p(e + .22, 1.05, .14), .04, 'altin', 5); f.board(a0 + .05, 2.6, a1 - .05, 3.18, .05, .13, dd, 's_' + id)
        if cloth: awning(f, a0 + .05, a1 - .05, 2.56, cloth)
        LAMPS.append((f.p(m, 2.0, 1.2), WARM, 60, .3, 2)); LAMPS.append((f.p(m, 3.7, .7), WARM, 22, .1, 1)); [(rod(f.p(x, 3.3, .1), f.p(x, 3.5, .5), .018, 'demir', 4), lathe([(.02, .06), (.13, -.06)], *f.p(x, 3.5, .5), 'demir', 8), ball(f.p(x, 3.45, .5), .05, 'ampul', 5)) for x in (a0 + .7, a1 - .7)]
    def tileroof(x0, y0, x1, y1, z, over=.5, pitch=.42, edge='koyuahsap'):
        X0, Y0, X1, Y1 = x0 - over, y0 - over, x1 + over, y1 + over; w, d = X1 - X0, Y1 - Y0; h = min(w, d) / 2 * pitch; cube(X0, Y0, z, X1, Y1, z + .1, edge, 't'); z += .1
        if w >= d: a, b = (X0 + d / 2, (Y0 + Y1) / 2, z + h), (X1 - d / 2, (Y0 + Y1) / 2, z + h); S = [((X0, Y0), (X1, Y0), b, a), ((X1, Y1), (X0, Y1), a, b), ((X1, Y0), (X1, Y1), b), ((X0, Y1), (X0, Y0), a)]
        else: a, b = ((X0 + X1) / 2, Y0 + w / 2, z + h), ((X0 + X1) / 2, Y1 - w / 2, z + h); S = [((X1, Y0), (X1, Y1), b, a), ((X0, Y1), (X0, Y0), a, b), ((X0, Y0), (X1, Y0), a), ((X1, Y1), (X0, Y1), b)]
        for q in S:
            p = [Vector((*v, z)) if len(v) == 2 else Vector(v) for v in q]; u = (p[1] - p[0]).normalized(); n = u.cross(p[2] - p[0]).normalized(); s = n.cross(u); add('kiremitcati', p, [tuple(range(len(p)))], [((v - p[0]).dot(u) / 2.4, (v - p[0]).dot(s) / 2.4) for v in p], (0, 0, 1))
            if not state['far']: [rod((*e, z), r, .1, 'mahya', 5) for e, r in ((q[1], q[2]),)]
        rod(a, b, .13, 'mahya', 5); return z + h
    def chimney(x, y, z, h=1.3): cube(x - .3, y - .25, z, x + .3, y + .25, z + h, 'tugla'); cube(x - .38, y - .33, z + h, x + .38, y + .33, z + h + .1, 'mermer'); rod((x, y, z + h), (x, y, z + h + .35), .12, 'mahya', 7, True)
    def cloth(x0, y0, x1, y1, z, n=6):
        """A washing line with clothes that move in the wind."""
        a, b = Vector((x0, y0, z)), Vector((x1, y1, z)); L = (b - a).length; u = (b - a) / L; w = Vector((-u.y, u.x, 0)); sag = lambda t: -.09 * L * t * (1 - t); q = [a + u * L * i / 8 + Vector((0, 0, sag(i / 8))) for i in range(9)]; [rod(q[i], q[i + 1], .014, 't_beyaz', 3) for i in range(8)]
        for i in range(n):
            t = (i + .7) / (n + .4); s, h = R.choice([.6, .75, .85]), R.choice([.75, .95, 1.1]); c = R.choice(['t_kirmizi', 't_beyaz', 't_mavi', 't_sari', 't_beyaz', 't_yesil']); o = a + u * L * t + Vector((0, 0, sag(t))); N = 3
            for k in range(N):
                P = lambda j, kk: o + u * (j - .5) * s * (1.4 if kk == 0 and s > .7 else 1) + Vector((0, 0, -h * kk / N)); ks = [(0, k), (1, k), (1, k + 1), (0, k + 1)]
                for back in (0, 1): at = len(V); state['sway'] = 1; add(c, [P(*e) + (w if back else -w) * .006 for e in ks], [(0, 1, 2, 3)], None, tuple(w if back else -w)); state['sway'] = 0; [KIND.__setitem__(at + j, (KIND[at + j][0], min(1, max(0, (z + sag(t) - V[at + j][2]) / 1.3)))) for j in range(4)]
    def flags(a, b, n=16, sag=.6):
        a, b = Vector(a), Vector(b); q = [a.lerp(b, i / n) - Vector((0, 0, sag * 4 * (i / n) * (1 - i / n))) for i in range(n + 1)]; u = (b - a).normalized(); w = Vector((-u.y, u.x, 0))
        for i in range(n): rod(q[i], q[i + 1], .01, 't_beyaz', 3); m = (q[i] + q[i + 1]) / 2; at = len(V); add(['t_kirmizi', 't_beyaz', 't_sari', 't_mavi', 't_beyaz', 't_yesil'][i % 6], [q[i] + u * .06, q[i + 1] - u * .06, m - Vector((0, 0, .42))], [(0, 1, 2)], None, 'both'); [KIND.__setitem__(j, (KIND[j][0], .35 if V[j][2] < m.z - .2 else 0)) for j in range(at, len(V))]
    def bulbs(a, b, n=12, sag=.7):
        a, b = Vector(a), Vector(b); q = [a.lerp(b, i / n) - Vector((0, 0, sag * 4 * (i / n) * (1 - i / n))) for i in range(n + 1)]; [rod(q[i], q[i + 1], .012, 'demir', 3) for i in range(n)]; [ball((p.x, p.y, p.z - .1), .075, 'ampul', 5, 1.2) for p in q[1:-1]]; [LAMPS.append((tuple(q[i] - Vector((0, 0, .25))), WARM, 26, .15, 1)) for i in range(1, n, 3)]
    def tank(x, y, z): [rod((x + .4 * math.cos(a), y + .4 * math.sin(a), z), (x + .4 * math.cos(a), y + .4 * math.sin(a), z + .8), .035, 'demir', 4) for a in (math.pi / 4 + i * math.pi / 2 for i in range(4))]; rod((x, y, z + .8), (x, y, z + 1.9), .55, 'depo', 14, True); rod((x, y, z + 1.9), (x, y, z + 2.0), .3, 'depo', 10, True)
    def dish(x, y, z, yaw):
        rod((x, y, z), (x, y, z + .9), .03, 'demir', 4); n = Vector((math.cos(yaw), math.sin(yaw), .55)).normalized(); s = n.orthogonal().normalized(); t = n.cross(s); c = Vector((x, y, z + 1.05)); k = 10; v = [c - n * .1] + [c + n * .06 + (s * math.cos(i * 2 * math.pi / k) + t * math.sin(i * 2 * math.pi / k)) * .45 for i in range(k)]; add('depo', v, [(0, 1 + i, 1 + (i + 1) % k) for i in range(k)], None, 'both'); rod(c, c + n * .45, .015, 'demir', 3)
    def pergola(x0, y0, x1, y1, z):
        [cube(x - .06, y - .06, z, x + .06, y + .06, z + 2.4, 'ahsap') for x in (x0, x1) for y in (y0, y1)]; [cube(x0 + (x1 - x0) * i / 6 - .04, y0 - .25, z + 2.4, x0 + (x1 - x0) * i / 6 + .04, y1 + .25, z + 2.5, 'ahsap') for i in range(7)]
        for i in range(46): leaves((R.uniform(x0 - .2, x1 + .2), R.uniform(y0 - .2, y1 + .2), z + 2.55 + R.uniform(-.1, .16)), R.uniform(.7, 1.0), 1, R.uniform(.8, 1.05), (R.uniform(-.4, .4), R.uniform(-.4, .4), 1))
        for i in range(10): leaves((R.choice([x0, x1]) + R.uniform(-.15, .15), R.uniform(y0, y1), z + R.uniform(1.4, 2.4)), .7, 1, .75)
    def pot(x, y, z, big=1.0, pic=2, flowers=4): cube(x - .22 * big, y - .22 * big, z, x + .22 * big, y + .22 * big, z + .36 * big, R.choice(['mahya', 'd_mavi', 'd_beyaz'])); cube(x - .18 * big, y - .18 * big, z + .36 * big, x + .18 * big, y + .18 * big, z + .37 * big, 'toprak'); [leaves((x + R.uniform(-.1, .1), y + R.uniform(-.1, .1), z + (.5 + .13 * i) * big), .8 * big, pic, .85 + .06 * i) for i in range(flowers)]
    def ivy(f, a0, a1, z0, z1, n): [leaves(f.p(a0 + (a1 - a0) * R.random(), z0 + (z1 - z0) * R.random() ** 1.3, .07 + R.random() * .06), R.uniform(.6, 1.0), 3, R.uniform(.75, 1.05), (f.n[0] * 3 + R.uniform(-.6, .6), f.n[1] * 3 + R.uniform(-.6, .6), R.uniform(0, .8))) for _ in range(n)]
    def house(x0, y0, x1, y1, floors, wall, wood, top=None, sides='S', ground=None, base='tas', bays_=(), balconies=(), first=3.4, fl=3.0, walls=(), blind=()):
        z = first + (floors - 1) * fl; cube(x0, y0, 0, x1, y1, z, wall, 'tb'); cube(x0 - .05, y0 - .05, 0, x1 + .05, y1 + .05, .55, base)
        for k in range(1, floors): q = first + (k - 1) * fl; cube(x0 - .06, y0 - .06, q - .08, x1 + .06, y1 + .06, q + .06, 'mermer')
        fs = dict(S=Face(x0, y0, 'S', x1 - x0), N=Face(x1, y1, 'N', x1 - x0), E=Face(x1, y0, 'E', y1 - y0), W=Face(x0, y1, 'W', y1 - y0))
        for s in sides:
            f = fs[s]; n = max(1, int(f.w / 2.35)); st = f.w / n
            for x in (0, f.w): f.box(x - .12, .55, 0, x + .12, z - .01, .04, 'mermer')
            for k in range(1, floors):
                q = first + (k - 1) * fl
                for i in range(n):
                    a = st * (i + .5)
                    if (s, k, i) in bays_ or (s, k, i - 1) in bays_ or (s, k, i) in blind: continue
                    if (s, k, i) in balconies: balcony(f, a, q + .06, wood, min(2.5, st)); continue
                    window(f, a, q + .85, wood)
                for (ss, kk, i) in bays_:
                    if ss == s and kk == k: bay(f, st * (i + 1), q + .1, 2.65, wall, wood, min(3.1, st * 1.7))
            if ground and s in ground: ground[s] and ground[s](f)
            else: dr = R.randrange(n); [None if (s, 0, i) in blind else door(f, st * (i + .5), wood) if i == dr else window(f, st * (i + .5), 1.1, wood, shutters=False, plants=False) for i in range(n)]
        if top is None: tileroof(x0, y0, x1, y1, z); chimney(x0 + (x1 - x0) * .3, y0 + (y1 - y0) * .6, z + .6, 1.7)
        else: terrace(x0, y0, x1, y1, z, wall, walls)
        return z, fs
    def terrace(x0, y0, x1, y1, z, wall, walls):
        cube(x0 + .02, y0 + .02, z - .2, x1 - .02, y1 - .02, z, 'teras', 'b')
        for a, b, c, d in walls: h = E['PARAPET']['high']; cube(a, b, z - .02, c, d, z + h, wall, 'b'); cube(a - .04, b - .04, z + h, c + .04, d + .04, z + h + .06, 'mermer')
    def stairs(q):
        x0, x1, y0, y1 = q['x0'], q['x1'], -q['z1'], -q['z0']; h = q['high']; along = q['to'] in 'EW'; long = (x1 - x0 if along else y1 - y0) - E['LANDING']; n = round(h / .27)
        for i in range(n):
            a, b, z = long * i / n, long * (i + 1) / n + (E['LANDING'] if i == n - 1 else 0), h * (i + 1) / n
            box = dict(E=(x0 + a, y0, x0 + b, y1), W=(x1 - b, y0, x1 - a, y1), N=(x0, y0 + a, x1, y0 + b), S=(x0, y1 - b, x1, y1 - a))[q['to']]; cube(box[0], box[1], 0, box[2], box[3], z - .04, 'tas'); cube(box[0] - .03, box[1] - .03, z - .04, box[2] + .03, box[3] + .03, z, 'mermer', 'b')
    # ---------------------------------------------------------------- the eight houses inside
    RED, GREEN, BLUE, YEL = ('t_kirmizi', 't_beyaz'), ('t_yesil', 't_beyaz'), ('t_mavi', 't_beyaz'), ('t_sari', 't_beyaz')
    for x0, z0, x1, z1 in E['PAVE']: cube(x0, -z1, 0, x1, -z0, E['KERB'], 'kaldirim')
    LOOK = dict(
        bakkal=dict(floors=2, wall='gul', wood='d_beyaz', bays_={('S', 1, 0)}, balconies={('W', 1, 1)}, ground={'S': lambda f: shop(f, .3, 6.5, 'bakkal', GREEN, 'd_yesil')}),
        kuyumcu=dict(floors=2, wall='sari', wood='d_yesil', ground={'S': lambda f: shop(f, .2, 5.6, 'kuyumcu', None, 'd_kahve')}, blind={('E', 1, 0), ('E', 1, 1), ('E', 0, 0), ('E', 0, 1), ('E', 0, 2), ('E', 1, 2)}),
        kahve=dict(floors=2, wall='krem', wood='d_mavi', ground={'W': lambda f: shop(f, .4, 6.6, 'kahve', RED, 'd_kirmizi')}, balconies={('S', 1, 1)}, blind={('N', k, i) for k in (0, 1) for i in range(3)}),
        banka=dict(floors=2, wall='beyaz', wood='d_mavi', base='mermer', ground={'S': lambda f: shop(f, .3, 6.5, 'banka', None, 'd_mavi')}),
        ev=dict(floors=2, wall='kiremit', wood='d_beyaz', bays_={('N', 1, 1)}, blind={('W', k, i) for k in (0, 1) for i in range(3)}),
        firin=dict(floors=2, wall='turkuaz', wood='d_beyaz', ground={'N': lambda f: shop(f, .2, 5.0, 'firin', YEL, 'd_kahve')}),
        berber=dict(floors=1, wall='hardal', wood='d_yesil', ground={'N': lambda f: shop(f, .3, 5.9, 'berber', BLUE, 'd_mavi')}, blind={('S', 0, 0), ('S', 0, 1)}),
        konak=dict(floors=3, wall='mavi', wood='d_beyaz', bays_={('N', 1, 0), ('N', 2, 0), ('W', 1, 1)}, balconies={('W', 2, 0)}))
    FS = {}
    for h in E['HOUSES']: Z, FS[h['id']] = house(h['x0'], -h['z1'], h['x1'], -h['z0'], sides='SNEW', top=h['top'], walls=[(a, -d, c, -b) for a, b, c, d in h['walls']], **LOOK[h['id']])
    [stairs(q) for q in E['STAIRS']]; ZB = 6.4
    p = FS['berber']['N'].p(6.05, 1.2, .16); rod(p, (p[0], p[1], 2.3), .13, 'd_beyaz', 10); f = FS['berber']['N']; f.quad(5.92, 1.25, 6.18, 2.25, .3, 'pole'); [ball(f.p(6.05, z, .16), .15, 'altin', 8, .6) for z in (1.2, 2.32)]
    ivy(FS['ev']['N'], .2, 2.2, .6, 5.6, 34); ivy(FS['konak']['W'], 4.6, 6.8, .5, 7.6, 46); ivy(FS['bakkal']['E'], 1.0, 3.6, .4, 4.6, 34); ivy(FS['kahve']['E'], 4.8, 6.8, .4, 5.4, 34); FS['bakkal']['W'].quad(3.1, 1.0, 3.9, 2.07, .01, 'p_tea'); FS['firin']['E'].quad(.7, 1.1, 1.5, 2.17, .01, 'p_wanted'); FS['kahve']['S'].quad(5.7, .9, 6.3, 1.7, .012, 'p_wanted'); FS['konak']['N'].quad(.5, 1.0, 1.1, 1.8, .012, 'p_wanted')
    # things on the roofs
    for r in E['ROUNDS']:
        if r['kind'] == 'tank': tank(r['x'], -r['z'], 3.4 if r['x'] > 0 else ZB)
    dish(-11.2, 12.8, ZB, -1.2); pergola(7.4, 10.5, 9.9, 12.4, ZB); dish(11.8, 12.9, ZB, -.9); dish(-14.3, -12.9, ZB, -2.2); dish(-10.6, -12.9, ZB, -1.9); cloth(-20.6, -7.2, -15.2, -7.4, ZB + 2.3, 5); cloth(-11.4, 12.9, -8.2, 12.9, ZB + 2.2, 3); rod((-20.6, -7.2, ZB), (-20.6, -7.2, ZB + 2.4), .04, 'demir', 5); rod((-15.2, -7.4, ZB), (-15.2, -7.4, ZB + 2.4), .04, 'demir', 5)
    pergola(9.6, -13.0, 11.6, -10.6, 3.4)
    for q in ((-14.0, -7.0, ZB), (-20.6, -9.6, ZB), (-10.8, -11.9, ZB), (-6.4, -7.2, ZB), (-14.2, -12.9, ZB), (-11.4, 7.2, ZB), (-6.4, 11.4, ZB), (6.5, 7.0, ZB), (12.0, 9.4, ZB), (6.5, -7.0, 3.4), (11.8, -9.8, 3.4)): pot(*q)
    def crate(x, y, z, s=1.0, yaw=0, mat='ahsap'):
        M = Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(yaw), 4, 'Z'); k = len(V); s *= .5; cube(-s * .94, -s * .94, .02, s * .94, s * .94, 2 * s - .02, mat); [cube(a - .05, b - .05, 0, a + .05, b + .05, 2 * s, 'koyuahsap', 'b') for a in (-s, s) for b in (-s, s)]; [cube(-s - .02, b - .03, h, s + .02, b + .03, h + .1, 'koyuahsap') for b in (-s, s) for h in (.0, 2 * s - .1)]; V[k:] = [tuple(M @ Vector(p)) for p in V[k:]]
    def moved(k, x, y, z, yaw): M = Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(yaw), 4, 'Z'); V[k:] = [tuple(M @ Vector(p)) for p in V[k:]]
    def car(x, y, yaw, paint):
        """The family car of the eighties: a box on a box, chrome bumpers, round lamps."""
        k = len(V)
        def slab(prof, wide, mat, up=None):   # a side view, pulled out to both sides; `up`: how much narrower at the top
            n = len(prof); lo, hi = min(h for _, h in prof), max(h for _, h in prof); w = lambda h: wide - (up or 0) * (h - lo) / (hi - lo); add(mat, [(a, -w(h), h) for a, h in prof] + [(a, w(h), h) for a, h in prof], [tuple(range(n)), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)])
        slab([(-2.08, .34), (2.08, .34), (2.1, .62), (2.06, .84), (.98, .92), (-1.42, .94), (-2.08, .90), (-2.12, .6)], .80, paint); slab([(-1.40, .93), (1.0, .91), (.46, 1.29), (-1.02, 1.31)], .74, paint, .13)
        side = [(-1.18, .97), (.78, .96), (.40, 1.23), (-.94, 1.25)]
        for s in (-1, 1):
            at = lambda a, h, d=.006: (a, s * (.74 - .13 * (h - .91) / .40 + d), h)
            add('cam', [at(*p) for p in side], [(0, 1, 2, 3)], None, (0, s, 0)); [add(paint, [at(a - .035, .95, .012), at(a + .035, .95, .012), at(a + .035 - .02, 1.26, .012), at(a - .035 - .02, 1.26, .012)], [(0, 1, 2, 3)], None, (0, s, 0)) for a in (-.14,)]
            cube(-2.0, s * .8 - .015, .60, 2.0, s * .8 + .015, .65, 'krom'); [cube(a, s * .8 - .02, .78, a + .16, s * .8 + .02, .81, 'krom') for a in (-.36, .55)]; [cube(a, s * .8 - .008, .42, a + .015, s * .8 + .008, .90, 'siyah') for a in (-1.02, -.12, .86)]
            for a in (-1.32, 1.30): rod((a, s * .62, .30), (a, s * .815, .30), .30, 'siyah', 14, True); rod((a, s * .815, .30), (a, s * .83, .30), .17, 'krom', 10, True)
            cube(.62, s * .86 - .06, .98, .72, s * .86 + .06, 1.07, 'siyah')
            rod((2.09, s * .56, .69), (2.13, s * .56, .69), .115, 'krom', 12, True); rod((2.12, s * .56, .69), (2.145, s * .56, .69), .09, 'far_', 12, True); cube(-2.14, s * .62 - .14, .62, -2.09, s * .62 + .14, .78, 't_kirmizi')
        for (a0, h0), (a1, h1), n in (((.95, .955), (.49, 1.255), 1), ((-1.37, .965), (-1.05, 1.275), -1)): w = lambda h: .66 - .12 * (h - .91) / .40; o = Vector((n * .4, 0, .35)).normalized() * .012; add('cam', [(a0 + o.x, -w(h0), h0 + o.z), (a0 + o.x, w(h0), h0 + o.z), (a1 + o.x, w(h1), h1 + o.z), (a1 + o.x, -w(h1), h1 + o.z)], [(0, 1, 2, 3)], None, (n * .6, 0, .6))
        cube(2.09, -.42, .60, 2.12, .42, .78, 'siyah'); [cube(2.1, -.42, .63 + i * .05, 2.13, .42, .645 + i * .05, 'krom') for i in range(3)]
        for a, b in ((2.1, 2.2), (-2.2, -2.1)): cube(a, -.8, .40, b, .8, .50, 'krom')
        cube(2.2, -.2, .39, 2.21, .2, .49, 't_beyaz'); cube(-2.21, -.2, .54, -2.12, .2, .64, 't_beyaz')
        moved(k, x, y, 0, yaw)
    def bench(x, y, yaw): k = len(V); [cube(-.9, a, .42, .9, a + .12, .47, 'd_yesil') for a in (-.22, -.06, .1)]; [cube(-.9, .24, a, .9, .28, a + .12, 'd_yesil') for a in (.58, .76)]; [cube(a - .04, -.22, 0, a + .04, .28, .42, 'demir') for a in (-.72, .72)]; [cube(a - .03, .2, .42, a + .03, .25, .92, 'demir') for a in (-.72, .72)]; moved(k, x, y, 0, yaw)
    def planter(x, y): cube(x - .58, y - .22, .12, x + .58, y + .22, .56, 'ahsap'); cube(x - .62, y - .26, .5, x + .62, y + .26, .58, 'koyuahsap'); [leaves((x - .4 + i * .2, y + R.uniform(-.08, .08), .78 + R.uniform(0, .12)), .62, 2, .95) for i in range(5)]
    def stall(x, y, colors, fruit, yaw):
        k = len(V)
        for a in (-1.25, 1.25): [cube(a - .04, b - .04, 0, a + .04, b + .04, h, 'ahsap') for b, h in ((-.7, 2.75), (.7, 3.2))]
        cube(-1.3, -.75, .72, 1.3, .7, .8, 'ahsap'); cube(-1.25, -.72, .08, 1.25, -.68, .72, 'koyuahsap')
        for i in range(8): x0, x1 = -1.5 + i * .375, -1.5 + (i + 1) * .375; m = colors[i % 2]; add(m, [(x0, -1.05, 2.65), (x1, -1.05, 2.65), (x1, .95, 3.32), (x0, .95, 3.32)], [(0, 1, 2, 3)], None, 'both'); add(m, [(x0, -1.05, 2.65), (x1, -1.05, 2.65), (x1, -1.05, 2.48), ((x0 + x1) / 2, -1.05, 2.4), (x0, -1.05, 2.48)], [(0, 1, 2, 3, 4)], None, 'both')
        for i, c in enumerate(fruit): a = -.95 + i * .63; cube(a - .3, -.64, .8, a + .3, .56, .93, 'ahsap', 't'); add(f'f{c}', [(a - .27, -.6, .92), (a + .27, -.6, .92), (a + .27, 0, .95), (a - .27, 0, .95), (a + .27, .52, .92), (a - .27, .52, .92)], [(0, 1, 2, 3), (3, 2, 4, 5)], [(0, 0), (1, 0), (1, 1), (0, 1), (0, 0), (1, 0), (1, 1), (0, 1)], (0, 0, 1)); [ball((a + R.uniform(-.18, .18), -.45 + j * .3, .97), .08, ['t_kirmizi', 't_sari', 't_mor', 't_yesil'][c], 5) for j in range(4)]
        moved(k, x, y, 0, yaw)
    def lamppost(x, y):
        lathe([(.2, 0), (.2, .14), (.12, .3), (.075, .5), (.06, 2.7), (.1, 2.78), (.05, 2.9)], x, y, 0, 'demir', 7); lathe([(.09, 2.9), (.17, 3.34)], x, y, 0, 'ampul', 6); lathe([(.21, 3.34), (.2, 3.4), (.05, 3.58), (.001, 3.68)], x, y, 0, 'demir', 7); [rod((x + .1 * math.cos(a), y + .1 * math.sin(a), 2.9), (x + .19 * math.cos(a), y + .19 * math.sin(a), 3.34), .014, 'demir', 3) for a in (0, 1.57, 3.14, 4.71)]; LAMPS.append(((x, y, 3.8), WARM, 34, .12, 1)); LAMPS.append(((x, y, 2.75), WARM, 105, .12, 1))
    rows = iter([(RED, (0, 1, 3, 2)), (GREEN, (1, 0, 0, 3)), (BLUE, (3, 2, 1, 0)), (YEL, (0, 3, 1, 2))])
    for b in E['BLOCKS']:
        x, y = (b['x0'] + b['x1']) / 2, -(b['z0'] + b['z1']) / 2; k = b['kind']
        if k == 'stall': c, fr = next(rows); stall(x, y, c, fr, 90 if x < 0 else -90)
        elif k == 'car': car(x, y, 90, 'boya_k') if b['z1'] - b['z0'] > 3 else car(x, y, 180, 'boya_m')
        elif k == 'crates': crate(x - .1, y, .02, .74, 8); crate(x + .22, y + .2, .74, .4, 30, 'k_kahve'); crate(x + .5, y - .32, .02, .42, -14, 'k_kahve')
        elif k == 'bench': bench(x, y, 90 if x > 0 else -90)
        elif k == 'planter': planter(x, y)
    for r in E['ROUNDS']:
        x, y, k = r['x'], -r['z'], r['kind']
        if k == 'lamp': lamppost(x, y)
        elif k == 'can': rod((x, y, 0), (x, y, .72), .27, 'demir', 10, True, .31); rod((x, y, .72), (x, y, .78), .33, 'celik', 10, True, .1)
        elif k == 'barrel': lathe([(.29, 0), (.36, .3), (.38, .47), (.36, .64), (.29, .94), (.001, .94)], x, y, 0, 'ahsap', 10); [lathe([(q, h), (q, h + .06)], x, y, 0, 'demir', 10) for q, h in ((.345, .18), (.385, .4), (.385, .52), (.345, .74))]
        elif k == 'table':
            rod((x, y, 0), (x, y, .76), .04, 'demir', 6); rod((x, y, 0), (x, y, .03), .25, 'demir', 10, True); rod((x, y, .76), (x, y, .8), .5, 't_beyaz', 14, True); rod((x, y, .8), (x, y, .804), .47, 't_kirmizi', 14, True)
            for i in range(3): a = i * 2.1 + .4; p = (x + .24 * math.cos(a), y + .24 * math.sin(a)); rod((*p, .8), (*p, .82), .07, 't_beyaz', 8, True); rod((*p, .82), (*p, .92), .035, 'mahya', 6, True, .042)
    # the plane tree in the middle
    x, y = 0, 10.5; lathe([(1.8, 0), (1.8, .46), (1.42, .46), (1.42, .38), (.001, .4)], x, y, 0, 'mermer', 20); lathe([(1.4, .4), (.001, .43)], x, y, 0, 'toprak', 14)
    def branch(p, d, L, r, k):
        p = Vector(p); d = Vector(d).normalized(); q = p + d * L; rod(p, q, r, 'koyuahsap', 8 if k > 2 else 5, False, r * .72)
        if k == 0: return
        for i in range(3 if k > 1 else 2): a = i * 2.1 + R.uniform(-.5, .5) + k; o = d.orthogonal().normalized(); o = o * math.cos(a) + d.cross(o) * math.sin(a); branch(q, d * .75 + o * R.uniform(.55, .85) + Vector((0, 0, .12)), L * R.uniform(.68, .82), r * .62, k - 1)
        ENDS.append(q)
    ENDS = []; branch((x, y, .38), (.05, -.04, 1), 2.7, .36, 4); top = max(e.z for e in ENDS); C = sum(ENDS, Vector()) / len(ENDS)
    for i in range(330): e = R.choice(ENDS[2:]); p = e + Vector((R.gauss(0, .55), R.gauss(0, .55), R.gauss(.25, .4))); d = (p - C); leaves(p, R.uniform(1.0, 1.55), 0, min(1.15, .42 + .14 * d.length + .1 * max(0, d.z)), d.normalized() + Vector((R.uniform(-.7, .7), R.uniform(-.7, .7), R.uniform(0, .8))))
    # the fountain
    b = next(q for q in E['BLOCKS'] if q['kind'] == 'fountain'); cx, cy = 0, -(b['z0'] + b['z1']) / 2; cube(-1.35, cy - .5, 0, 1.35, cy + .5, 2.7, 'mermer'); cube(-1.6, cy - .75, 2.7, 1.6, cy + .75, 2.85, 'mermer'); tileroof(-1.35, cy - .5, 1.35, cy + .5, 2.85, .4, .6, 'mermer'); f = Face(-1.35, cy - .5, 'S', 2.7)
    pts = [(.6, .75), (2.1, .75)] + [(1.35 + .75 * math.cos(t * math.pi / 8), 1.6 + .72 * math.sin(t * math.pi / 8)) for t in range(9)]; add('cini', [f.p(a, z, .015) for a, z in pts], [tuple(range(len(pts)))], None, f.out); f.box(.32, 0, 0, 2.38, .6, .72, 'mermer', 't'); f.box(.32, .56, 0, 2.38, .6, .12, 'mermer'); f.quad(.42, .02, 2.28, .03, .0, 'su'); add('su', [f.p(.42, .54, .1), f.p(2.28, .54, .1), f.p(2.28, .54, .64), f.p(.42, .54, .64)], [(0, 1, 2, 3)], None, (0, 0, 1)); [f.box(a0, .5, d0, a1, .6, d1, 'mermer') for a0, d0, a1, d1 in ((.3, .62, 2.4, .74), (.3, .1, .44, .74), (2.26, .1, 2.4, .74))]; rod(f.p(1.35, 1.15, 0), f.p(1.35, 1.1, .22), .04, 'altin', 6); f.box(1.2, 1.9, .015, 1.5, 2.1, .05, 'altin')
    for s in (-1, 1): f.box(1.35 + s * 1.2 - .14, 0, 0, 1.35 + s * 1.2 + .14, 2.7, .08, 'mermer')
    # drains, wires, bulbs, washing over the streets
    for hx, hz in E['HOLES']: lathe([(.62, 0), (.62, .15), (.5, .15), (.5, .06)], hx, -hz, 0, 'demir', 14); rod((hx, -hz, .06), (hx, -hz, .07), .5, 'karanlik', 14, True); [cube(hx - .5, -hz - .03 + a, .1, hx + .5, -hz + .03 + a, .13, 'demir') for a in (-.3, -.1, .1, .3)]
    UP = 2.35
    for w in E['WIRES']:
        a, b = Vector((w['a'][0], -w['a'][1], w['a'][2])), Vector((w['b'][0], -w['b'][1], w['b'][2])); d = (b - a).normalized(); ha, hb = a.z + E['WIRE_UP']['a'] + UP, b.z + E['WIRE_UP']['b'] + UP; p = a - d * .5; q = b + d * .4
        for v, h in ((p, ha + .1), (q, hb + .1)): rod((v.x, v.y, v.z), (v.x, v.y, h), .06, 'demir', 6, True); rod((v.x, v.y, h), (v.x, v.y, h + .12), .1, 't_kirmizi', 6, True)
        g = [Vector((*(p.lerp(q, i / 12))[:2], ha + (hb - ha) * i / 12 - 1.1 * (i / 12) * (1 - i / 12))) for i in range(13)]; [rod(g[i], g[i + 1], .022, 'celik', 4) for i in range(12)]
    bulbs((-6, 7.2, 5.6), (6, 7.6, 5.6), 14); bulbs((-14.2, 6.5, 5.3), (-13.6, -6.5, 5.3)); bulbs((13, 6.5, 5.2), (14.6, -6.5, 5.6)); bulbs((-6, -7.2, 5.4), (6, -7.0, 3.4)); flags((-11.8, 6.5, 6.0), (-11.2, -6.5, 6.0)); flags((14.8, 6.5, 5.6), (12.2, -6.5, 3.5), 18); flags((21.6, 6.4, 5.8), (28.2, 6.4, 5.6), 9); cloth(-21, -5.0, -28.2, -5.6, 5.8, 6); cloth(21.6, -8.4, 28.2, -8.6, 5.9, 6)
    # ---------------------------------------------------------------- the police station (east) and the cage
    x0, y0, x1, y1 = 28.2, -2.2, 37, 8.2; z = 6.6; cube(x0, y0, 0, x1, y1, z, 'beyaz', 'r'); cube(x0 - .06, y0 - .06, 0, x1, y1 + .06, .9, 'tas', 'r'); cube(x0 - .08, y0 - .08, 3.35, x1, y1 + .08, 3.55, 'd_mavi', 'r'); cube(x0 - .3, y0 - .3, z, x1 + .3, y1 + .3, z + .25, 'mermer'); cube(x0, y0, z + .25, x0 + .2, y1, z + .9, 'beyaz'); f = Face(x0, y1, 'W', y1 - y0)
    for a in (1.3, 3.2, 7.2, 9.1): window(f, a, 4.3, 'd_mavi', shutters=False, plants=False, pic='w6')
    for a in (1.4, 9.0): window(f, a, 1.35, 'd_mavi', shutters=False, plants=False, pic='w5')
    f.quad(.2, 3.02, 3.1, 3.28, .012, 'police'); f.quad(7.3, 3.02, 10.2, 3.28, .012, 'police'); f.box(3.2, 0, 0, 7.2, .3, 1.5, 'mermer'); f.box(3.5, 0, 1.5, 6.9, .15, 1.9, 'mermer')
    for a in (3.55, 6.85): rod(f.p(a, .3, 1.25), f.p(a, 3.3, 1.25), .17, 'mermer', 10); f.box(a - .24, 3.1, 1.0, a + .24, 3.3, 1.5, 'mermer'); rod(f.p(a, 2.05, 1.5), f.p(a, 2.32, 1.5), .1, 'mavilamba', 8, True); LAMPS.append((f.p(a, 2.2, 1.9), (.3, .5, 1), 60, .1, 2))
    f.box(3.1, 3.3, 0, 7.3, 4.0, 1.6, 'd_mavi'); f.quad(3.3, 3.4, 7.1, 3.9, 1.605, 's_karakol'); f.box(4.1, .3, 0, 6.3, 2.75, .08, 'd_mavi', 'k'); f.quad(4.1, .3, 6.3, 2.75, .08, 'd_mavi'); [f.quad(a - .4, .6, a + .4, 2.6, .085, 'w5') for a in (4.67, 5.73)]; [f.box(a - .02, 1.1, .085, a + .02, 1.6, .16, 'altin') for a in (5.12, 5.28)]
    f.box(4.8, z + .9, .1, 5.6, z + 1.05, .5, 'demir'); ball(f.p(5.0, z + 1.16, .3), .17, 'mavilamba', 8); ball(f.p(5.4, z + 1.16, .3), .17, 'kirmizilamba', 8); LAMPS.append((f.p(5.2, 2.7, .9), WARM, 60, .3, 2)); rod(f.p(9.8, 6.6, .4), f.p(9.8, 10.6, .4), .05, 'celik', 6); at = len(V); add('t_kirmizi', [f.p(9.8, 10.5, .4), f.p(9.8, 10.5, 1.9), f.p(9.8, 9.5, 1.9), f.p(9.8, 9.5, .4)], [(0, 1, 2, 3)], None, 'both'); [KIND.__setitem__(j, (KIND[j][0], .8 if abs(V[j][0] - (28.2 - 1.9)) < .1 else 0)) for j in range(at, len(V))]
    J = E['JAIL']; jy0, jy1 = -8.2, -2.4; H = 3.5; cube(33, jy0, 0, 33.4, jy1, H, 'tas', 'r'); cube(x0, jy0, 0, 33, jy0 + .35, H, 'tas'); cube(x0, jy1 - .3, 0, 33, jy1, H, 'tas'); add('beton', [(x0, jy0, .125), (33, jy0, .125), (33, jy1, .125), (x0, jy1, .125)], [(0, 1, 2, 3)], None, (0, 0, 1)); add('beton', [(x0, jy0, H), (33, jy0, H), (33, jy1, H), (x0, jy1, H)], [(0, 1, 2, 3)], None, (0, 0, -1)); cube(x0 - .35, jy0 - .1, H, 33.6, jy1 + .1, H + .5, 'tas'); cube(x0 - .45, jy0 - .2, H + .5, 33.7, jy1 + .2, H + .65, 'mermer')
    g = Face(x0, jy1, 'W', jy1 - jy0); g.board(1.5, H - .1, 4.3, H + .6, .36, .06, 'd_mavi', 's_hapis'); cube(31.6, jy0 + .5, .5, 32.9, jy1 - .6, .62, 'ahsap'); [cube(31.7, q, .12, 31.8, q + .1, .5, 'demir') for q in (-7.4, -5.2, -3.2)]; [Face(33, jy1, 'W', 5.8).box(a - .3, 2.2, .0, a + .3, 2.8, .02, 'karanlik') for a in (1.6, 4.0)]; LAMPS.append(((30.6, -5.3, 3.1), WARM, 70, .2, 2))
    for a in (.15, 5.65): g.box(a - .3, 0, -.4, a + .3, H, .12, 'tas')
    for i in range(33):
        a = .5 + i * .15
        if 2.05 < a < 3.7: continue
        rod(g.p(a, .1, 0), g.p(a, H, 0), .03, 'celik', 4)
    for h in (.5, 1.75, 3.0): g.box(.45, h, -.04, 2.05, h + .08, .04, 'celik'); g.box(3.75, h, -.04, 5.35, h + .08, .04, 'celik')
    for s, a0 in ((1, 2.05), (-1, 3.7)): p0 = Vector(g.p(a0, 0, 0)); d = Vector((-1, 0, 0)) + Vector((0, 1, 0)) * s * .8; d.normalize(); [rod(p0 + d * (.02 + i * .15) + Vector((0, 0, .12)), p0 + d * (.02 + i * .15) + Vector((0, 0, 3.0)), .028, 'celik', 4) for i in range(6)]; [rod(p0 + Vector((0, 0, h)), p0 + d * .8 + Vector((0, 0, h)), .04, 'celik', 4) for h in (.3, 1.6, 2.95)]
    # ---------------------------------------------------------------- the old depot, where the loot goes
    D = E['DEN']; x0, y0, y1, z = -28.2, -5.6, 5.0, 5.4; o0, o1 = -D['z'] - D['half'], -D['z'] + D['half']; hi = 3.6
    for a, b in ((y0, o0), (o1, y1)): cube(-37, a, 0, x0, b, z, 'tugla', 'l')
    cube(-37, o0, hi, x0, o1, z, 'tugla', 'l'); xi = -34.6; add('koyuahsap', [(xi, o0 - 1.7, .125), (x0, o0 - 1.7, .125), (x0, o1 + 1.7, .125), (xi, o1 + 1.7, .125)], [(0, 1, 2, 3)], None, (0, 0, 1)); f = Face(x0, y0, 'E', y1 - y0)
    # inside: the walls stand back a little from the opening
    iy0, iy1 = o0 - 1.7, o1 + 1.7
    for p, n in (([(xi, iy0, 0), (xi, iy1, 0), (xi, iy1, hi), (xi, iy0, hi)], (1, 0, 0)), ([(xi, iy0, 0), (x0 - .4, iy0, 0), (x0 - .4, iy0, hi), (xi, iy0, hi)], (0, 1, 0)), ([(xi, iy1, 0), (x0 - .4, iy1, 0), (x0 - .4, iy1, hi), (xi, iy1, hi)], (0, -1, 0)), ([(x0 - .4, iy0, 0), (x0 - .4, o0, 0), (x0 - .4, o0, hi), (x0 - .4, iy0, hi)], (-1, 0, 0)), ([(x0 - .4, o1, 0), (x0 - .4, iy1, 0), (x0 - .4, iy1, hi), (x0 - .4, o1, hi)], (-1, 0, 0)), ([(xi, iy0, hi), (x0, iy0, hi), (x0, iy1, hi), (xi, iy1, hi)], (0, 0, -1)), ([(x0 - .4, o0, 0), (x0, o0, 0), (x0, o0, hi), (x0 - .4, o0, hi)], (0, 1, 0)), ([(x0 - .4, o1, 0), (x0, o1, 0), (x0, o1, hi), (x0 - .4, o1, hi)], (0, -1, 0))): add('tugla' if n[2] == 0 else 'koyuahsap', p, [(0, 1, 2, 3)], None, n)
    a0, a1 = o0 - y0, o1 - y0; f.box(a0, 2.95, -.25, a1, hi, -.12, 'kepenk'); [f.box(a0, 2.95 + i * .13, -.12, a1, 3.0 + i * .13, -.09, 'kepenk') for i in range(5)]; [f.box(a - .1, 0, -.1, a + .1, hi + .2, .1, 'demir') for a in (a0, a1)]; f.box(a0 - .3, hi, -.1, a1 + .3, hi + .3, .15, 'koyuahsap'); f.board((a0 + a1) / 2 - 1.7, 4.1, (a0 + a1) / 2 + 1.7, 4.95, 0, .1, 'koyuahsap', 's_depo'); tileroof(-37, y0, x0, y1, z, .5, .34)
    for a in (1.0, 9.65): window(f, a, 1.3, 'd_kahve', .9, 1.2, 0, False, 'w6', False)
    def sack(x, y, z, s=1.0): lathe([(.001, 0), (.3, .02), (.36, .14), (.35, .34), (.26, .5), (.17, .56), (.2, .63), (.001, .6)], x, y, z, 'cuval', 9, s, s) if s == 1 else lathe([(r * s, h * s) for r, h in [(.001, 0), (.3, .02), (.36, .14), (.35, .34), (.26, .5), (.17, .56), (.2, .63), (.001, .6)]], x, y, z, 'cuval', 9)
    for p in ((-33.8, -2.9), (-33.2, -3.6), (-33.9, 2.6), (-33.0, 3.2)): sack(*p, .13, 1.3)
    crate(-32.2, 3.3, .13, .9, 12); crate(-31.3, 3.5, .13, .7, -8); crate(-32.1, 3.3, 1.03, .55, 30); crate(-32.0, -3.7, .13, .8, -10); add('rug', [(-32.6, -1.6, .135), (-29.6, -1.6, .135), (-29.6, 1.1, .135), (-32.6, 1.1, .135)], [(0, 1, 2, 3)], [(0, 0), (1, 0), (1, 1), (0, 1)], (0, 0, 1)); rod((-31, -.3, hi), (-31, -.3, 2.9), .015, 'demir', 3); lathe([(.05, .16), (.3, -.05)], -31, -.3, 2.85, 'd_yesil', 10); ball((-31, -.3, 2.78), .09, 'ampul', 6); LAMPS.append(((-31, -.3, 2.6), WARM, 210, .15, 2)); Face(xi, iy0, 'E', 8).quad(5.4, 1.4, 6.1, 2.33, .01, 'p_wanted')
    # ---------------------------------------------------------------- the houses around
    col = list(WALLS); woods = ['d_beyaz', 'd_yesil', 'd_kahve', 'd_mavi']
    def line(side, lo, hi):
        x = lo; last = None
        while x < hi - 3:
            w = min(R.choice([5.4, 6.2, 7.2]), hi - x); w = hi - x if hi - x - w < 4 else w; c = R.choice([k for k in col if k != last]); last = c; fl = R.choice([2, 3, 3, 4]); wd = R.choice(woods); dp = 7; n = max(1, int(w / 2.35)); by = {(side, 1, 0)} if n > 1 and R.random() < .55 else set(); ba = {(side, R.randrange(1, fl), n - 1)} if R.random() < .5 else set()
            by |= {(side, 2, 0)} if by and fl > 2 and R.random() < .6 else set(); ba -= {(side, k, 1) for (_, k, _i) in by} if n == 2 else set(); flat = R.random() < .3
            a = dict(S=(x, 18.9, x + w, 18.9 + dp), N=(x, -18.9 - dp, x + w, -18.9), W=(28.2, x, 28.2 + dp, x + w), E=(-28.2 - dp, x, -28.2, x + w))[side]; z, fs = house(*a, fl, c, wd, 1 if flat else None, side, bays_=by, balconies=ba, walls=[])
            if R.random() < .3: ivy(fs[side], .1, 1.4, .4, 4.5, 14)
            if flat: tank((a[0] + a[2]) / 2 + 1, (a[1] + a[3]) / 2, z); cube(a[0], a[1], z, a[2], a[3], z + .5, c)
            x += w
    line('S', -35.2, 35.2); line('N', -35.2, 35.2); line('W', 8.2, 18.9); line('W', -18.9, -8.2); line('E', 5.0, 18.9); line('E', -18.9, -5.6)
    # far away: the hills of the city, an old stone tower, minarets of a mosque
    state['far'] = 1
    def far(x, y, z, w, d, h, c):
        state['dim'] = R.uniform(.85, 1.05); cube(x - w / 2, y - d / 2, z - 12, x + w / 2, y + d / 2, z + h, c, 'tb'); tileroof(x - w / 2, y - d / 2, x + w / 2, y + d / 2, z + h, .3, .5, 'mermer'); k, at = ('S', (x - w / 2, y - d / 2)) if abs(y) > 34 and y > 0 else ('N', (x + w / 2, y + d / 2)) if abs(y) > 34 else ('W', (x - w / 2, y + d / 2)) if x > 0 else ('E', (x + w / 2, y - d / 2)); f = Face(*at, k, w); [f.quad(.8 + i * 1.9, z + 1.2 + q * 2.9, 1.7 + i * 1.9, z + 2.6 + q * 2.9, .04, f'w{R.choice([0, 1, 3, 4, 7])}') for i in range(int((w - 1) / 1.9)) for q in range(int(h / 2.9))]
    for k in range(4):
        for i in range(-6, 7): far(i * 9.5 + R.uniform(-2, 2) + (k % 2) * 4, 38 + k * 12 + R.uniform(-1.5, 1.5), 2 + k * 4.4, R.uniform(7, 8.6), 8, R.choice([6, 9, 9, 12]), R.choice(col))
        if k < 2: [far(i * 9.5 + R.uniform(-2, 2) + (k % 2) * 4, -40 - k * 12, 1 + k * 2.6, R.uniform(7, 8.6), 8, R.choice([6, 9, 9]), R.choice(col)) for i in range(-5, 6)]
    for k in range(3):
        for i in range(-3, 4): far(47 + k * 12 + R.uniform(-1, 1), i * 9.5 + (k % 2) * 4, 1 + k * 3.6, 8, R.uniform(7, 8.6), R.choice([6, 9, 12]), R.choice(col)); far(-48 - k * 12 + R.uniform(-1, 1), i * 9.5 + (k % 2) * 4, k * 2.0, 8, R.uniform(7, 8.6), R.choice([5, 6, 9]), R.choice(col))
    state['dim'] = 1; tx, ty = 58, 62; lathe([(6, 0), (6, 44), (7, 44.4), (7, 45.2), (5.5, 45.4), (5.5, 50), (6.3, 50.2)], tx, ty, 0, 'tas', 16); lathe([(6.2, 50), (.05, 62)], tx, ty, 0, 'd_mavi', 16); [lathe([(.7, 0), (.7, .1)], tx + 5.6 * math.cos(a), ty + 5.6 * math.sin(a), 47, 'icisik', 5) for a in (i * math.pi / 5 for i in range(10))]
    mx, my = -46, 74; lathe([(9, 0), (9, 26), (8.6, 27), (8.2, 30), (6.6, 34), (4, 36.6), (.1, 37.8)], mx, my, 0, 'mermer', 18); rod((mx, my, 37.6), (mx, my, 40), .16, 'altin', 5, True, .05); [(lathe([(1.2, 0), (1.05, 40), (1.7, 40.4), (1.7, 41.6), (.95, 41.7), (.9, 48), (.02, 56)], mx + s * 14, my + 2, 0, 'mermer', 10)) for s in (-1, 1)]; cube(mx - 12, my - 6, 0, mx + 12, my + 14, 20, 'mermer')
    # ---------------------------------------------------------------- into Blender
    bpy.ops.wm.read_factory_settings(use_empty=True); scene = bpy.context.scene; V = np.array(V, np.float32); FAR = np.array(FAR); UV, TINT, BAKE, KIND = (np.array(q, np.float32) for q in (UV, TINT, BAKE, KIND))
    def mesh(name, faces, light):
        idx = np.concatenate([np.array(f) for f in faces]); me = bpy.data.meshes.new(name); n = np.cumsum([0] + [len(f) for f in faces]); me.from_pydata(V[idx].tolist(), [], [tuple(range(n[i], n[i + 1])) for i in range(len(faces))]); me.uv_layers.new(name='UVMap').data.foreach_set('uv', UV[idx].ravel())
        for k, a in (('tint', TINT[idx]), ('bake', BAKE[idx]), ('kind', np.concatenate([KIND[idx], np.zeros((len(idx), 2), np.float32)], 1))): me.color_attributes.new(k, 'FLOAT_COLOR', 'CORNER').data.foreach_set('color', a.ravel())
        me.polygons.foreach_set('use_smooth', [False] * len(faces)); o = bpy.data.objects.new(name, me); scene.collection.objects.link(o); print(name, sum(len(f) - 2 for f in faces), 'triangles'); return o
    # what nobody can ever see stays out: looks from 160 places where a camera may be
    from mathutils.bvhtree import BVHTree
    near = [f for f, a in zip(F, FAR) if not a]; T = BVHTree.FromPolygons(V.tolist(), near); cams = []; K = random.Random(3)
    while len(cams) < 160:
        c = Vector((K.uniform(-27, 27), K.uniform(-17.5, 17.5), K.choice([1.2, 2.5, 4, 8, 9.5]) + K.uniform(-.4, .8)))
        if T.ray_cast(c, Vector((0, 0, 1)), 30)[0] is None: cams.append(c)
    cams += [Vector((-31, -.3, 1.8)), Vector((-33, 2, 2)), Vector((30, -5, 1.8)), Vector((-30, -2.5, 2.6)), Vector((31.5, -6.5, 2)), Vector((0, 0, 14)), Vector((-22, 12, 13)), Vector((24, -14, 13)), Vector((0, -15, 12))]; CN = np.array(cams)
    def shown(f):
        p = V[list(f)].astype(float); n = np.cross(p[1] - p[0], p[2] - p[0]); m = p.mean(0); L = np.linalg.norm(n)
        if L < 1e-9: return False
        n /= L; d = (CN - m) @ n
        if (d > .02).sum() == 0: return False
        pts = [m * .98 + q * .02 if len(p) < 3 else m + (q - m) * .9 for q in p] + [m] + ([m + (q - m) * .5 for q in p] if L > .4 else [])
        for i in K.sample(list(np.nonzero(d > .02)[0]), min(int((d > .02).sum()), 90)):
            for q in pts:
                a = Vector(q + n * .004); u = cams[i] - a; l = u.length; hit = T.ray_cast(a, u / l, l)
                if hit[0] is None: return True
        return False
    s = time.time(); keep = [f for f in near if shown(f)]; print('seen', len(keep), 'of', len(near), 'faces', round(time.time() - s), 's')
    solid = mesh('solid', keep, True); mesh('far', [f for f, a in zip(F, FAR) if a], False)
    me = bpy.data.meshes.new('ground'); gx, gy = 28.3, 19.0; NX, NY = 14, 10; me.from_pydata([(-gx + 2 * gx * i / NX, -gy + 2 * gy * j / NY, 0) for j in range(NY + 1) for i in range(NX + 1)], [], [(j * (NX + 1) + i, j * (NX + 1) + i + 1, (j + 1) * (NX + 1) + i + 1, (j + 1) * (NX + 1) + i) for j in range(NY) for i in range(NX)]); ground = bpy.data.objects.new('ground', me); scene.collection.objects.link(ground)
    me = bpy.data.meshes.new('leaves'); me.from_pydata([p for q, _, _ in LEAF for p in q], [], [(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 3) for i in range(len(LEAF))]); me.uv_layers.new(name='UVMap').data.foreach_set('uv', np.array([(c[0] * .5 + (p % 2) * .5, 1 - (c[1] * .5 + (p // 2) * .5)) for _, p, _ in LEAF for c in ((0, 1), (1, 1), (1, 0), (0, 0))], np.float32).ravel()); me.color_attributes.new('shade', 'FLOAT_COLOR', 'CORNER').data.foreach_set('color', np.array([(s, s, s, 1) for _, _, s in LEAF for _ in range(4)], np.float32).ravel()); lv = bpy.data.objects.new('leaves', me); scene.collection.objects.link(lv); print('leaves', len(LEAF) * 2, 'triangles')
    # surfaces for the light only: their mean colour
    m = bpy.data.materials.new('body'); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = .9; b.inputs['Specular IOR Level'].default_value = 0; a = nt.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'bake'; nt.links.new(a.outputs[0], b.inputs['Base Color']); [o.data.materials.append(m) for o in (solid, bpy.data.objects['far'])]
    m = bpy.data.materials.new('road'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (.17, .155, .14, 1); b.inputs['Roughness'].default_value = .9; b.inputs['Specular IOR Level'].default_value = 0; ground.data.materials.append(m)
    m = bpy.data.materials.new('leaf'); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']; t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(f'{W}/leaves.png'); nt.links.new(t.outputs[0], b.inputs['Base Color']); nt.links.new(t.outputs[1], b.inputs['Alpha']); lv.data.materials.append(m)
    # one picture of light for the houses and the ground
    solid.data.uv_layers.new(name='light'); solid.data.uv_layers['light'].active = True; ground.data.uv_layers.new(name='light').data.foreach_set('uv', np.array([((ground.data.vertices[q].co.x + gx) / (2 * gx), (ground.data.vertices[q].co.y + gy) / (2 * gy)) for l in ground.data.loops for q in (l.vertex_index,)], np.float32).ravel()); s = time.time(); bpy.ops.object.select_all(action='DESELECT'); solid.select_set(True); bpy.context.view_layer.objects.active = solid; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(50), island_margin=.0008, area_weight=0, correct_aspect=True, scale_to_bounds=False); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT')
    # finer light where people run, coarser on the roofs and houses around
    me = solid.data; lv = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', lv); co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)[lv]; ls = np.empty(len(me.polygons), np.int32); lt = ls.copy(); me.polygons.foreach_get('loop_start', ls); me.polygons.foreach_get('loop_total', lt); mid = np.add.reduceat(co, ls) / lt[:, None]
    k = np.where((abs(mid[:, 0]) > 28.1) | (abs(mid[:, 1]) > 18.8), np.where(mid[:, 2] > 4.5, .45, .75), np.where(mid[:, 2] > 7.6, .5, 1.0)); L = np.empty(len(me.loops) * 2, np.float32); me.uv_layers['light'].data.foreach_get('uv', L); L = (L.reshape(-1, 2) * np.repeat(k, lt)[:, None]).astype(np.float32); me.uv_layers['light'].data.foreach_set('uv', L.ravel())
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='ADD', margin=.0004, shape_method='AABB'); bpy.ops.object.mode_set(mode='OBJECT'); print('unwrapped', round(time.time() - s), 's')
    json.dump(LAMPS, open(f'{W}/lamps.json', 'w')); bpy.ops.wm.save_as_mainfile(filepath=f'{W}/town.blend'); print('built', round(time.time() - t0), 's'); sys.exit()
# ==================================================================== the light of one time of day
DAY = sys.argv[3]; SAMPLES = int(sys.argv[4]) if len(sys.argv) > 4 else 12; SIZE = int(sys.argv[5]) if len(sys.argv) > 5 else 1024
# where the sun comes from (degrees from the east, counted to the north; height), its light, the sky above and at the horizon, how strong the lamps are (every lamp, those of doors and shops)
SKY = dict(
    noon=dict(sun=(-128, 56), light=(3.0, 2.78, 2.36), high=(.30, .50, .86), low=(.74, .82, .92), lamps=(0, 0)),
    golden=dict(sun=(-150, 31), light=(3.5, 1.86, .80), high=(.34, .38, .62), low=(.80, .55, .46), lamps=(0, .45)),
    night=dict(sun=(52, 50), light=(.16, .24, .44), high=(.045, .075, .17), low=(.11, .11, .19), lamps=(1.6, 1.4)),
    cloudy=dict(sun=(-128, 60), light=(0, 0, 0), high=(.98, 1.04, 1.14), low=(.62, .65, .70), lamps=(0, .4)))[DAY]
bpy.ops.wm.open_mainfile(filepath=f'{W}/town.blend'); S = bpy.context.scene; O = bpy.data.objects
a, e = map(math.radians, SKY['sun']); SUN = Vector((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e)))
w = S.world or bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True; nt = w.node_tree; g = nt.nodes.new('ShaderNodeTexCoord'); p = nt.nodes.new('ShaderNodeSeparateXYZ'); r = nt.nodes.new('ShaderNodeValToRGB'); nt.links.new(g.outputs['Generated'], p.inputs[0]); nt.links.new(p.outputs[2], r.inputs[0]); nt.links.new(r.outputs[0], nt.nodes['Background'].inputs[0])
r.color_ramp.elements[0].position = .02; r.color_ramp.elements[0].color = (*SKY['low'], 1); r.color_ramp.elements[1].position = .75; r.color_ramp.elements[1].color = (*SKY['high'], 1)
sun = None
if max(SKY['light']) > 0: l = bpy.data.lights.new('sun', 'SUN'); m = max(SKY['light']); l.energy = m * math.pi; l.color = [v / m for v in SKY['light']]; l.angle = math.radians(1.2 if DAY != 'night' else 4); sun = bpy.data.objects.new('sun', l); sun.rotation_euler = SUN.to_track_quat('Z', 'Y').to_euler(); S.collection.objects.link(sun)
for at, c, watt, size, kind in json.load(open(f'{W}/lamps.json')):
    k = SKY['lamps'][kind - 1]
    if k: l = bpy.data.lights.new('lamp', 'POINT'); l.energy = watt * k; l.color = c; l.shadow_soft_size = size; o = bpy.data.objects.new('lamp', l); o.location = at; S.collection.objects.link(o)
S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.cycles.samples = SAMPLES; S.cycles.use_denoising = False; S.cycles.max_bounces = 4; S.cycles.diffuse_bounces = 3; S.cycles.sample_clamp_indirect = 4
def picture(objects, name, size):
    im = bpy.data.images.new(name, size, size, float_buffer=True, alpha=False); bpy.ops.object.select_all(action='DESELECT')
    for o in objects:
        for m in o.data.materials:
            q = m.node_tree.nodes.get('to') or m.node_tree.nodes.new('ShaderNodeTexImage'); q.name = 'to'; q.image = im; m.node_tree.nodes.active = q
        o.data.uv_layers['light'].active = True; o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]; s = time.time(); bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=3, margin_type='EXTEND', use_clear=True)
    px = np.empty(size * size * 4, np.float32); im.pixels.foreach_get(px); L = px.reshape(size, size, 4)[::-1, :, :3]; np.save(f'{W}/{name}.npy', L.astype(np.float16)); print(name, 'in', round(time.time() - s), 's', np.percentile(L, (50, 90, 99)).round(2), flush=True); return L
picture([O['solid']], f'light_{DAY}', SIZE); S.cycles.samples = SAMPLES * 2; picture([O['ground']], f'ground_{DAY}', SIZE // 2)
# light for everything that moves: what the sky and the lamps give at the height of a chest (2 m apart), and where the sun reaches (1 m apart; on the street and on the roofs)
from mathutils.bvhtree import BVHTree
dg = bpy.context.evaluated_depsgraph_get(); T = BVHTree.FromObject(O['solid'], dg); far = SUN * 80
def seen(p, k=6): n = 0; [n := n + (T.ray_cast(Vector(p) + Vector((R.uniform(-.25, .25), R.uniform(-.25, .25), R.uniform(-.4, .5))), SUN, 90)[0] is None) for _ in range(k)]; return n / k
SUNS = np.zeros((2, 38, 57)); 
if sun:
    for q, z in enumerate((1.0, 7.4)):
        for j in range(38):
            for i in range(57): SUNS[q, j, i] = seen((i - 28, 18.5 - j, z))
    sun.hide_render = True
print('sunny street', round(float(SUNS[0].mean()), 2), 'roofs', round(float(SUNS[1].mean()), 2))
me = bpy.data.meshes.new('probes'); s = .05; P = [(-28 + i * 2, 18 - j * 2, 1.05) for j in range(19) for i in range(29)]; me.from_pydata([(x + a, y + b, z) for x, y, z in P for a, b in ((-s, -s), (s, -s), (s, s), (-s, s))], [], [tuple(range(i * 4, i * 4 + 4)) for i in range(len(P))]); probes = bpy.data.objects.new('probes', me); S.collection.objects.link(probes)
m = bpy.data.materials.new('p'); m.use_nodes = True; me.materials.append(m); u = me.uv_layers.new(name='light'); n = 32; u.data.foreach_set('uv', np.array([((i % n + a) / n, (i // n + b) / n) for i in range(len(P)) for a, b in ((0, 0), (1, 0), (1, 1), (0, 1))], np.float32).ravel()); S.cycles.samples = 48; G = picture([probes], f'probes_{DAY}', 128); G = G[::-1].reshape(32, 4, 32, 4, 3).mean((1, 3)).reshape(-1, 3)[:len(P)].reshape(19, 29, 3)
# leaves: how much light each card gets, sun and sky, a number for every corner of the picture's four days
sky = np.array(SKY['high']) * .6 + np.array(SKY['low']) * .4; lv = O['leaves'].data; co = np.array([v.co for v in lv.vertices]).reshape(-1, 4, 3); out = np.zeros(len(co)); C = Vector((0, 10.5, 5.5)); TREE = [(Vector(c.mean(0)), .6) for c in co if abs(c[:, 0].mean()) < 4.5 and abs(c[:, 1].mean() - 10.5) < 4.5]
for i, c in enumerate(co):
    p = Vector(c.mean(0)); d = p - C if (p - C).length < 5 else Vector((0, 0, 1)); d.normalize(); s = 1 if T.ray_cast(p + SUN * .3, SUN, 90)[0] is None else 0; sh = max(.12, .5 + .5 * d.dot(SUN)) if (p - C).length < 5 else .75; ao = np.mean([T.ray_cast(p + q * .2, q, 12)[0] is None for q in (Vector((R.gauss(0, 1), R.gauss(0, 1), abs(R.gauss(0, 1)))).normalized() for _ in range(16))])
    j, k = int(np.clip((18 - p.y) / 2, 0, 18)), int(np.clip((p.x + 28) / 2, 0, 28)); lum = np.array([.2126, .7152, .0722]); out[i] = float(np.dot(np.array(SKY['light']), lum)) * s * sh * .75 + float(np.dot(sky, lum)) * (.35 + .65 * ao) + float(np.dot(np.maximum(0, G[j, k] - sky), lum)) * .5
np.savez(f'{W}/grid_{DAY}.npz', sun=SUNS, probes=G, leaves=out, dir=np.array(SUN), light=np.array(SKY['light']), high=np.array(SKY['high']), low=np.array(SKY['low'])); print(DAY, 'done in', round(time.time() - t0), 's')
