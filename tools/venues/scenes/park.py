"""City park: a blossom avenue from the gate to a round square with a fountain, a pond with a stream, a wooden bridge and rowing boat, a pavilion, a playground, a picnic lawn, flower beds,
old oaks, benches and lamps, all inside a wood with low hills. Baked twice: a bright day, and the blue hour with every lamp lit (park_evening.py)."""
from outdoor import *


def build(layouts, evening=False):
    S = Scene('park', layouts)
    X = Z = 25
    S.room = [-X, X, 0, 14, -Z, Z]
    S.envbox = [-34, 34, -1, 40, -34, 34]
    S.size, S.key, S.grid, S.wb, S.samples = 2048, .8, 2.5, .1, 64
    S.envat = [0, 1.7, -3]
    metals(S)
    S.mat('grass', 'grass', 3.0, tint='#fff4cf')
    S.mat('far', 'grass', 7.0, tint='#efe6b8')
    S.mat('gravel', 'gravel', 2.4, tint='#ecdcc0')
    S.mat('paving', 'paving', 2.6, gloss=.12, rough=.5, tint='#f0e6d4')
    S.mat('cobble', 'cobble', 1.8, gloss=.15, rough=.45, tint='#e9e0d2')
    S.mat('stone', 'stone', 1.6, tint='#efe8dc')
    S.mat('sand', 'sand', 2.4, tint='#fff2d8')
    S.mat('soil', 'gravel', 1.2, tint='#5d4634')
    S.mat('wood', 'midwood', 1.4, tint='#ffe3bd')
    S.mat('deck', 'deck', 1.6, tint='#c9a27a')
    S.mat('shingle', 'brickpave', 1.2, tint='#93a8b4')
    S.mat('cream', tint='#f3efe4', density=.6)
    S.mat('iron', tint='#22302b', gloss=.3, rough=.5, density=.4)
    if evening:
        S.key, S.wb = .42, .25
        S.sky = dict(name='dusk', turn=-.1, strength=.16, gain=.62, max=6, light=(.75, .85, 1.25), tint=[.62, .66, .95])
        S.fog = dict(color=[.05, .055, .12], near=45, far=120)
        W = 1.0
    else:
        S.sky = dict(name='clouds', turn=-.27, strength=.95, gain=1.0, max=12)
        a, e = math.radians((.595 - .5 + .27) * 360), math.radians(40)
        S.sun = dict(dir=(math.sin(a) * math.cos(e), math.sin(e), math.cos(a) * math.cos(e)), w=6.5, c=(1, .93, .8), angle=.8)
        S.fog = dict(color=[.42, .5, .6], near=55, far=150)
        W = .0001
    lamp = lambda x, z, ry=0: lamppost(S, x, z, ry, 150 * W)

    # ---- ground, water
    PX, PZ, RX, RZ = -14, 10.4, 6.6, 4.9  # the pond
    BX, BZ = -14, 19.4  # the bridge
    stream = [(-16, -12, 14.5, 25)]
    S.floor('grass', -X, X, -Z, Z, cut=[(-15.2, -12.8, 14, 25), (PX - 4.5, PX + 4.5, PZ - 3.3, PZ + 3.3)], density=1.25)
    hills(S, 'far', X, Z, 90, 7, 4, skip=lambda x, z: -17 < x < -11 and z > 25, valley=lambda x, z: np.where(z > 20, (np.abs(x + 14) - 4) / 14, 1), step=5.5)
    S.floor('far', -17.5, -15.2, 25, 90, density=.2), S.floor('far', -12.8, -10.5, 25, 90, density=.2)
    t = np.linspace(0, 2 * math.pi, 57)
    wob = 1 + .05 * np.sin(3 * t + 1) + .03 * np.sin(5 * t)
    ring_ = lambda k, y: np.stack([PX + RX * k * wob * np.sin(t), np.full(57, y), PZ + RZ * k * wob * np.cos(t)], 1)
    S.patch('soil', np.stack([ring_(1.09, .02), ring_(1.02, .05), ring_(.96, -.02)]), out=(PX, -5, PZ), smooth=True, density=.8)
    S.effect('water', PX, .035, PZ, RX * 1.98, 1, RZ * 1.98, v=1, c='#5d8a80' if not evening else '#1d3140', c2='#1f4a4a' if not evening else '#0c1a28')
    S.floor('soil', -15.4, -12.6, 13.5, 90, -.12, density=.3)
    S.effect('water', -14, .03, 52, 2.5, 1, 76, c='#5d8a80' if not evening else '#1d3140', c2='#1f4a4a' if not evening else '#0c1a28')
    r = np.random.default_rng(3)
    for i, a in enumerate(np.linspace(0, 2 * math.pi, 26, endpoint=False)):
        k = 1.02 + .05 * r.random()
        x, z = PX + RX * k * math.sin(a), PZ + RZ * k * math.cos(a)
        if abs(x + 14) < 1.7 and z > PZ:
            continue
        S.prop('rocks' if i % 2 else 'rock1', x, z, i * 77, -.1, s=float(r.uniform(.35, .6)))
        if i % 2:
            S.prop('grasstuft', x + .3 * math.sin(a), z + .3 * math.cos(a), i * 50, 0, s=1.7, wind=True)
    for z in np.arange(15.4, 40, 1.1):
        for s in (-1, 1):
            if abs(z - BZ) > 1.7:
                S.prop('rocks' if r.random() > .5 else 'rock1', -14 + s * 1.36, z, r.uniform(0, 360), -.12, s=float(r.uniform(.3, .5)))
                if r.random() > .5:
                    S.prop('fern' if r.random() > .5 else 'grasstuft', -14 + s * 1.75, z, r.uniform(0, 360), 0, s=1.2, wind=True)
    for (x, z, ry) in ((-15.6, 9.2, 40), (-15.0, 8.6, 70), (-12.1, 12.1, 200)):
        S.prop('duck', x, z, ry, .0)
    S.prop('rowboat', -11.6, 9.2, 55, -.05)
    S.solid(PX - 6.6, PX + 6.6, PZ - 2.4, PZ + 2.4), S.solid(PX - 4.8, PX + 4.8, PZ - 4.3, PZ + 4.4), S.solid(-15.3, -12.7, 14, 18.15), S.solid(-15.3, -12.7, 20.65, 25)
    # jetty for the boat
    S.box('deck', -9.6, .12, 8.0, 1.6, .06, 1.3, 35, bottom=True)
    # the bridge: a gentle arch, handrails, stone feet
    q = np.linspace(-3.0, 3.0, 25)
    arch = lambda u: .5 * np.clip((2.95 - np.abs(u)) / 2.1, 0, 1)
    ys = np.convolve(np.pad(arch(q), 2, mode='edge'), np.ones(5) / 5, 'valid') + .02
    g = np.stack([np.stack([BX + q, ys, np.full(25, BZ + s * 1.2)], 1) for s in (-1, 1)])
    S.patch('deck', g, out=(BX, -5, BZ), uv=np.stack([np.stack([(q + 3) / 1.6, np.full(25, v)], 1) for v in (0, 1.5)]))
    for s in (-1, 1):
        S.patch('wood', np.stack([np.stack([BX + q, ys - .28, np.full(25, BZ + s * 1.22)], 1), np.stack([BX + q, ys + .04, np.full(25, BZ + s * 1.22)], 1)]), out=(BX, 0, BZ))
        S.tube('wood', np.stack([BX + q, ys + .95, np.full(25, BZ + s * 1.16)], 1), .045, 6), S.tube('wood', np.stack([BX + q, ys + .5, np.full(25, BZ + s * 1.16)], 1), .03, 5)
        for u in np.linspace(-2.8, 2.8, 7):
            S.box('wood', BX + u, float(np.interp(u, q, ys)) - .05, BZ + s * 1.16, .09, 1.06, .09)
        S.solid(BX - 3.0, BX + 3.0, BZ + s * 1.24 - .06, BZ + s * 1.24 + .06)

    # ---- paths
    path(S, 'paving', [(0, -26), (0, -16), (0, -5.6)], 4.2, edge='stone')
    path(S, 'gravel', [(-6, -1), (-9.5, -1.6), (-12, 1.6), (-14.6, 3.2), (-19.5, 4.4), (-22.4, 9), (-22, 15), (-19.4, 19), (-17, 19.4)], 1.9)
    path(S, 'gravel', [(-11, 19.4), (-7, 18.8), (-3, 14), (-.6, 7.6)], 1.9)
    path(S, 'gravel', [(1.6, 7.4), (4.4, 10.5), (9.9, 12)], 1.9)
    path(S, 'gravel', [(6.6, 1.6), (12, 2.6), (15.6, 0), (17, -5), (15.8, -8.6)], 1.9)
    path(S, 'gravel', [(13, 8.9), (14, 6), (13.4, 2.4)], 1.7, .011)
    path(S, 'gravel', [(-2, -8), (-6, -7.6), (-9.6, -7), (-14, -7.4)], 1.6, .011)
    S.disc('cobble', 0, .02, 1, 7.4, 56), S.disc('paving', 0, .03, 1, 7.4, 56, inner=6.7), S.disc('paving', 0, .03, 1, 3.4, 48, inner=2.4)

    # ---- the square: fountain, benches, flower beds, lamps
    S.prop('fountaina', 0, 1, 0, s=.86), S.solid_box(0, 1, 4.1, 2.4), S.solid_box(0, 1, 2.4, 4.1), S.solid_box(0, 1, 3.4, 3.4)
    S.effect('water', 0, .53, 1, 3.75, 1, 3.75, v=1, c='#8fb9bd' if not evening else '#33546a', c2='#4b8790' if not evening else '#1c3a4c'), S.effect('jet', 0, 2.05, 1, 1.3, 1.15), S.effect('jet', 0, 1.2, 1, 2.2, .75)
    for i in range(4):
        a = i * math.pi / 2 + .785
        S.effect('jet', 1.35 * math.sin(a), .53, 1 + 1.35 * math.cos(a), .7, .85)
        if evening:
            S.point(1.2 * math.sin(a), .6, 1 + 1.2 * math.cos(a), 24, '#9fd2ff'), S.effect('glow', 1.2 * math.sin(a), .75, 1 + 1.2 * math.cos(a), 1.2, c='#5aa8e8')
    for deg in (45, 90, 135, 225, 270, 315):
        a = math.radians(deg)
        S.prop('benchpark2', 6.32 * math.sin(a), 1 + 6.32 * math.cos(a), deg + 180, s=1.12), S.solid_box(6.62 * math.sin(a), 1 + 6.62 * math.cos(a), 1.5, .3, deg)
    S.cushion('q', .47)
    for a0, a1 in ((22, 68), (112, 158), (202, 248), (292, 338)):
        a = np.radians(np.linspace(a0, a1, 12))
        flowerbed(S, np.stack([7.7 * np.sin(a), 1 + 7.7 * np.cos(a)], 1), np.stack([9.1 * np.sin(a), 1 + 9.1 * np.cos(a)], 1), flowers=('daisies', 'daisies', 'flowerbunch', 'grasstuft', 'fern'), n=26, seed=a0, s=1.25)
        m = math.radians((a0 + a1) / 2)
        for w_ in (-.24, 0, .24):
            S.solid_box(8.4 * math.sin(m + w_), 1 + 8.4 * math.cos(m + w_), 1.9, 1.9)
    for deg in (18, 72, 108, 162, 198, 252, 288, 342):
        if deg in (18, 108, 198, 288, 162, 342):
            a = math.radians(deg)
            lamp(7.25 * math.sin(a), 1 + 7.25 * math.cos(a), deg)

    # ---- gate and avenue
    for s in (-1, 1):
        S.box('stone', s * 2.9, 0, -23.8, .9, 3.0, .9, bevel=.04), S.box('stone', s * 2.9, 3.0, -23.8, 1.1, .16, 1.1, bottom=True, bevel=.03), S.solid_box(s * 2.9, -23.8, .9, .9)
        S.prop('lantern', s * 2.9, -23.8, 20, 3.16, s=1.5), S.point(s * 2.9, 3.6, -23.8, 60 * W, '#ffd39a', r=.12), S.effect('glow', s * 2.9, 3.5, -23.8, 1.1, c='#ffcf8c')
        for i in range(6):
            x = s * (2.42 - .05) if i == 0 else s * 2.42
            S.tube('iron', [(s * 2.44, .1, -23.7 + i * .38), (s * 2.44, 2.3 - .06 * i, -23.7 + i * .38)], .018, 5)
        S.tube('iron', [(s * 2.44, .25, -23.7), (s * 2.44, .25, -21.7)], .025, 5), S.tube('iron', [(s * 2.44, 2.05, -23.7), (s * 2.44, 1.85, -21.7)], .025, 5)
        S.solid(min(s * 2.35, s * 2.55), max(s * 2.35, s * 2.55), -23.6, -21.6)
        for z in (-19.6, -15.4, -11.2, -7.4):
            tree(S, 'tree_blossom', s * 4.5, z, 1.0 + .1 * math.sin(z * 3 + s))
        for z in (-17.5, -13.3, -9.2):
            lamp(s * 2.75, z, 90)
        for z in (-15.4,):
            S.prop('benchpark2', s * 2.95, z, -s * 90, s=1.1), S.solid_box(s * 3.15, z, .5, 1.5)
        a = [(s * 2.7, z) for z in np.linspace(-20.9, -18.2, 6)]
        flowerbed(S, a, [(s * 3.6, z) for _, z in a], flowers=('daisies', 'flowerbunch', 'grasstuft'), n=12, seed=11 + s, s=1.1), S.solid(min(s * 2.6, s * 3.7), max(s * 2.6, s * 3.7), -21, -18.1)
    a = np.linspace(0, math.pi, 17)
    S.tube('iron', np.stack([2.9 * np.cos(a), 3.2 + 1.0 * np.sin(a), np.full(17, -23.8)], 1), .05, 6), S.tube('iron', np.stack([2.6 * np.cos(a), 3.1 + .72 * np.sin(a), np.full(17, -23.8)], 1), .03, 5)
    for k in a[2:-2]:
        S.tube('iron', [(2.6 * math.cos(k), 3.1 + .72 * math.sin(k), -23.8), (2.9 * math.cos(k), 3.2 + math.sin(k), -23.8)], .016, 4)
    # the fence round the park
    def fence(p, q):
        L = math.hypot(q[0] - p[0], q[1] - p[1])
        n = max(1, round(L / 2.6))
        for i in range(n + 1):
            x, z = p[0] + (q[0] - p[0]) * i / n, p[1] + (q[1] - p[1]) * i / n
            S.box('wood', x, 0, z, .13, 1.12, .13)
        for y in (.42, .85):
            S.box('wood', (p[0] + q[0]) / 2, y, (p[1] + q[1]) / 2, abs(q[0] - p[0]) + .05, .11, abs(q[1] - p[1]) + .05, bottom=True, turn=p[0] == q[0])
    E = 24.75
    fence((-E, -E), (-3.4, -E)), fence((3.4, -E), (E, -E)), fence((E, -E), (E, E)), fence((-12.4, E), (E, E)), fence((-E, E), (-15.6, E)), fence((-E, -E), (-E, E))

    # ---- pavilion: an eight-sided roof on white posts
    gx, gz = 13, 12
    S.cyl('stone', gx, 0, gz, 3.55, .1, 8), S.cyl('deck', gx, .1, gz, 3.3, .06, 8)
    P8 = [(gx + 3.1 * math.sin(math.radians(22.5 + 45 * i)), gz + 3.1 * math.cos(math.radians(22.5 + 45 * i))) for i in range(8)]
    S.lathe('shingle', gx, 0, gz, [(4.0, 3.0), (2.3, 3.85), (.75, 4.75), (.5, 5.0)], 8), S.lathe('cream', gx, 0, gz, [(4.02, 2.86), (4.02, 3.0)], 8, density=.8), S.lathe('wood', gx, 0, gz, [(4.0, 2.86), (.5, 4.6)], 8, inside=True)
    S.lathe('cream', gx, 5.0, gz, [(.5, 0), (.5, .45), (.62, .5), (.0, 1.05)], 8), S.cyl('gold', gx, 6.0, gz, .04, .5, 8)
    for i, (x, z) in enumerate(P8):
        S.cyl('cream', x, .16, z, .09, 2.8, 10, top=False), S.cyl('cream', x, .16, z, .14, .22, 10), S.solid_box(x, z, .3, .3)
        x2, z2 = P8[(i + 1) % 8]
        for k in (0, 1):  # carved brackets below the eaves
            u0, u1 = ((x, z), (x2, z2)) if k == 0 else ((x2, z2), (x, z))
            d = np.subtract(u1, u0) / math.hypot(*np.subtract(u1, u0))
            S.tube('cream', [(u0[0] + d[0] * .02, 2.3, u0[1] + d[1] * .02), (u0[0] + d[0] * .25, 2.7, u0[1] + d[1] * .25), (u0[0] + d[0] * .7, 2.92, u0[1] + d[1] * .7)], .025, 5)
        if i % 2 == 0:  # closed sides at the diagonals, with a balustrade
            mx, mz, ry = (x + x2) / 2, (z + z2) / 2, math.degrees(math.atan2(-(z2 - z), x2 - x))
            for y in (.3, 1.0):
                S.box('cream', mx, y, mz, 2.2, .07, .07, ry, bottom=True)
            for u in np.linspace(-.95, .95, 9):
                S.box('cream', mx + u * (x2 - x) / 2.37, .3, mz + u * (z2 - z) / 2.37, .04, .72, .04, ry, top=False)
            for u in (-.7, 0, .7):
                S.solid_box(mx + u * (x2 - x) / 2.37, mz + u * (z2 - z) / 2.37, .5, .5)
            b = math.radians(45 + 45 * i)
            S.prop('benchpark2', gx + 2.4 * math.sin(b), gz + 2.4 * math.cos(b), math.degrees(b) + 180, .16, s=1.1)
    S.cushion('b', .47)
    S.prop('lanternchand', gx, gz, 0, 4.2, s=1.1), S.point(gx, 3.3, gz, 140 * W + 1, '#ffcf90', r=.2), S.effect('glow', gx, 3.55, gz, 1.6, c='#ffc67a')
    pts = [(x + (x - gx) * .25, 2.95, z + (z - gz) * .25) for x, z in P8]
    for p, q in zip(pts, pts[1:] + pts[:1]):
        S.bulbs([tuple(v) for v in catenary(p, q, .12, 6)[1:]], .22)
    for deg in (45, 135, 225, 315):
        a = np.radians(np.linspace(deg - 17, deg + 17, 7))
        flowerbed(S, np.stack([gx + 3.8 * np.sin(a), gz + 3.8 * np.cos(a)], 1), np.stack([gx + 4.7 * np.sin(a), gz + 4.7 * np.cos(a)], 1), flowers=('daisies', 'flowerbunch', 'fern'), n=11, seed=deg, s=1.1)
        S.solid_box(gx + 4.2 * math.sin(math.radians(deg)), gz + 4.2 * math.cos(math.radians(deg)), 2.0, 2.0)

    # ---- chess table under the old oak, picnic lawn, playground
    x, z = 11, -1.6
    S.disc('paving', x, .02, z, 2.2, 32)
    S.lathe('stone', x, 0, z, [(.34, 0), (.34, .08), (.13, .16), (.13, .62), (.3, .7)], 18), S.cyl('stone', x, .7, z, .55, .06, 32, bottom=True), S.prop('chess', x, z, 0, .762, s=1.05), S.solid_box(x, z, .85, .85)
    for dx, dz in ((0, -.92), (-.92, 0), (.92, 0), (0, .92)):
        S.lathe('stone', x + dx, 0, z + dz, [(.2, 0), (.15, .1), (.15, .34), (.22, .42), (.22, .46)], 18), S.disc('stone', x + dx, .46, z + dz, .22, 18)
    S.cushion('game', .46)
    for k, (x, z) in enumerate(((-16.5, -5), (-12, -9.5))):
        S.prop('picnictable', x, z, 90, s=.98), S.solid_box(x, z, 2.7, .8)
        S.prop('produce' if k else 'pizza', x + .4, z, 30, .77, s=.8), S.prop('teaset' if k else 'bottleset', x - .5, z + .05, 60, .77, s=.9), S.prop('apple', x + .05, z - .1, 0, .77)
    S.cushion('n', .46), S.cushion('m', .46)
    if 'weave' not in S.mats:
        S.mat('weave', 'fabric', .35)
    rug(S, -19.2, -1.0, 2.2, 1.7, '#b8432f', '#f3e8d2', 20, inner='#c65a42'), S.prop('produce', -19.6, -.8, 40, .02, s=.7), S.prop('boombox', -18.7, -1.3, 200, .02), S.prop('beachball', -17.4, -1.9, 0, .0)
    px, pz = 17.6, -13.8
    S.disc('sand', px, .018, pz, 5.6, 40), S.lathe('wood', px, 0, pz, [(5.5, .02), (5.5, .16), (5.75, .16), (5.75, 0)], 40)
    S.prop('playground', px + .4, pz + .4, 0), S.solid(px - 3, px + 3.6, pz - 2.6, pz + 3.3)
    for dx, dz, ry in ((-3.6, -3.0, 40), (-2.2, -4.2, 80)):
        S.prop('springhorse', px + dx, pz + dz, ry), S.solid_box(px + dx, pz + dz, .7, .9)
    S.prop('benchpark2', 10.85, -13.55, 90, s=1.12), S.cushion('y', .47), S.solid_box(10.6, -13.55, .3, 1.5)
    S.cushion('w', .47), S.prop('benchpark2', -12.55, 3.85, 0, s=1.12), S.solid_box(-12.55, 3.6, 1.5, .3), S.prop('benchpark2', -16.6, 4.1, 11, s=1.12), S.solid_box(-16.65, 3.85, 1.5, .35)
    S.prop('icecart', 5.8, -10.8, -70), S.solid_box(5.8, -10.8, 1.7, 1.2)
    for x, z in ((3.3, -5.0), (-7.4, -2.6), (9.3, 5.4), (-10.6, 4.9), (11.0, -11.6)):
        S.prop('trash', x, z, x * 30, s=.8), S.solid_box(x, z, .5, .5)
    for x, z, ry in ((-10.3, .2, 0), (-20.6, 7.4, 90), (-6.4, 17.2, 0), (5.6, 13.0, 0), (17.6, 1.4, 90), (17.6, -8.4, 0), (-7.8, -8.9, 0), (9.0, 7.6, 0)):
        lamp(x, z, ry)
    for x, z, ry in ((-19.9, -14.6, 60),):
        for s in (-1, 1):
            a = math.radians(ry)
            tree(S, 'tree_ash', x + s * 1.75 * math.cos(a) * 1.05, z - s * 1.75 * math.sin(a) * 1.05, .85)
        S.prop('hammock', x, z, ry + 90, .45, s=1.05), S.solid_box(x, z, 1.8, 1.8)

    # ---- trees
    for k, x, z, s in (('tree_oak', -7.6, -13.6, 1.0), ('tree_oak', 14.6, -4.9 + .3, .92), ('tree_oak', -21.6, 1.8, .9), ('tree_oak', 5.6, 17.6, 1.05), ('tree_ash', 20.6, 5.6, 1.05), ('tree_aspen', 18.6, 16.6, 1.0), ('tree_aspen', 20.4, 14.8, .85), ('tree_aspen', 17.2, 19.2, .9),
                       ('tree_ash', -8.6, 21.8, 1.0), ('tree_pine', -21.8, 21.6, 1.0), ('tree_pine', -19.6, 22.8, .85), ('tree_ash', 10.2, 21.4, .95), ('tree_blossom', -6.3, 9.8, 1.0), ('tree_blossom', 6.6, 6.9 + 1.2, .9), ('tree_oak', 9.4, -20.4, .95), ('tree_ash', -15.4, -19.8, 1.05), ('tree_aspen', -21.8, -8.8, 1.0), ('tree_aspen', 22.2, -4.6, .95), ('tree_pine', 22.6, -21.8, 1.0), ('tree_pine', -22.4, -21.4, 1.05)):
        tree(S, k, x, z, s)
    ok = lambda x, z: (-18 < x < -10 and z > 20) or (abs(x) < 4 and z < -20)
    grove(S, ['tree_oak', 'tree_ash', 'tree_pine', 'tree_ash', 'tree_aspen'], around(44, X, Z, 2.5, 26, 5, 6.2, ok), .85, 1.3, 2)
    grove(S, ['tree_pine', 'tree_ash'], around(26, X, Z, 27, 44, 8, 8, ok), 1.2, 1.7, 3)
    for i, (x, z) in enumerate(around(40, 23.6, 23.6, 0, .5, 9, 3.0, ok)):
        S.prop('tree_bush' if i % 2 else 'tree_bush2', x, z, i * 70, 0, s=.8 + .3 * (i % 3) / 2, wind=True)
    r = np.random.default_rng(12)
    n = 0
    while n < 70:
        x, z = r.uniform(-24, 24, 2)
        if any(a - .6 < x < b + .6 and c - .6 < z < d + .6 for a, b, c, d in S.solids) or abs(x) < 2.6 and z < -5 or math.hypot(x, z - 1) < 8 or (abs(z) < 24 and abs(z - np.interp(x, [-22, -9, 0, 7, 17], [6, -1, 1, 1.6, -4])) < 1.6):
            continue
        S.prop('grasstuft', x, z, r.uniform(0, 360), 0, s=float(r.uniform(.6, 1.0)), wind=True)
        if n % 5 == 0:
            S.prop('daisies', x + .3, z + .2, r.uniform(0, 360), 0, s=.7, wind=True)
        n += 1
    return S
