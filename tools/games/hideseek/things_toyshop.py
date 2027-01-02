"""Hangisi Sahte (hideseek): the things of the toy shop and what stands still in it, all built here but a few. Read by `props.py --place toyshop` (its names are used here)."""
TH = {k: TH[k] for k in ('trashcan', 'stool', 'carton', 'suitcase', 'plant', 'bucket')} | dict(duck=('rubber_duck_toy', 2.3, 0, 1100, 256))
DE = {'till-box': ('CashRegister_01', 1, 0, 1400, 256), 'rack': ('worn_metal_rack', 1, 0, 800, 256), 'box': ('cardboard_box_01', 1, 0, 300, 256), 'vice': ('bench_vice_01', 1, 0, 700, 256), 'chair-small': ('painted_wooden_chair_01', .62, 0, 500, 256)}
TONES = dict(red='#d8373a', orange='#f08a35', yellow='#f6c945', lime='#9ccf4a', green='#3f9e5a', mint='#8fd9bd', teal='#2a9aa0', sky='#74bdea', blue='#3668c4', navy='#27356b', purple='#7c55b8', lilac='#b9a0e0', pink='#f29bbd', rose='#dd5f8f', white='#f4f1ea', cream='#f1e2c2', black='#1d1c22', grey='#8c919a', greyDark='#50555f', silver='#c5cad0',
             gold='#d9a83f', wood='#c48d55', woodDark='#8a5a33', brown='#9a6238', caramel='#c98d53', tan='#e3bd8c', chocolate='#5d3a26', bunny='#e9e3ea', bunnyIn='#f2b6c4', skin='#f0c9a4', peach='#f7bd96', coral='#f0715e', giraffe='#edbf63', penguin='#2c3a55', steel='#9aa2ac', plum='#58366e', leaf='#5fa84a', ice='#d4ecf5')
TONES |= dict(chrome='#b9bfc6', aqua='#7fc4dd', leather='#6d3f28', bone='#d9cfb4')
FUR = ('caramel', 'tan', 'bunny', 'bunnyIn', 'giraffe', 'penguin', 'brown', 'cream', 'pink')
def swatches(atlas):
    """Sixty-four small fields: plain colours with a little life (fur has more), and patterns."""
    im = Image.new('RGB', (512, 512), '#777777'); rg = np.random.default_rng(3); i = 0
    def put(name, p):
        nonlocal i; r, c = divmod(i, 8); im.paste(p.resize((64, 64), Image.LANCZOS), (c * 64, r * 64)); SW[name] = (c, r); i += 1
    for n_, t in TONES.items(): base = np.array([int(t[k:k + 2], 16) for k in (1, 3, 5)], np.float32); m = 34 if n_ in FUR else 6; g = Image.fromarray((rg.random((m, m)) * 255).astype(np.uint8)).resize((64, 64), Image.BICUBIC); put(n_, Image.fromarray(np.clip(base * ((.8 if n_ in FUR else .95) + (.34 if n_ in FUR else .08) * np.asarray(g, np.float32)[..., None] / 255), 0, 255).astype(np.uint8)))
    for n_, t in (('WOOD', 'wood_table_worn'), ('PLY', 'plywood'), ('STEEL', 'blue_metal_plate')): put(n_, Image.open(W / f'ph/textures/{t}.jpg').convert('RGB'))
    def pat(name, bg, f): p = Image.new('RGB', (128, 128), bg); f(ImageDraw.Draw(p)); put(name, p)
    def star(g, x, y, r, c): g.polygon([(x + math.sin(k * math.pi / 5) * (r if k % 2 == 0 else r * .42), y - math.cos(k * math.pi / 5) * (r if k % 2 == 0 else r * .42)) for k in range(10)], fill=c)
    pat('STARS', '#3668c4', lambda g: [star(g, x + (16 if (y // 32) % 2 else 0), y + 16, 11, '#f6c945') for x in range(16, 128, 32) for y in range(0, 128, 32)])
    pat('DOTS', '#dd5f8f', lambda g: [g.ellipse((x + (8 if (y // 24) % 2 else -4), y + 4, x + (22 if (y // 24) % 2 else 10), y + 18), fill='#ffffff') for x in range(0, 128, 26) for y in range(0, 128, 24)])
    pat('STRIPES', '#f4f1ea', lambda g: [g.polygon([(x, 0), (x + 16, 0), (x - 48, 128), (x - 64, 128)], fill='#d8373a') for x in range(0, 224, 32)])
    pat('CHECK', '#8fd9bd', lambda g: [g.rectangle((x, y, x + 15, y + 15), fill='#2a9aa0') for x in range(0, 128, 32) for y in range(0, 128, 32)] + [g.rectangle((x + 16, y + 16, x + 31, y + 31), fill='#2a9aa0') for x in range(0, 128, 32) for y in range(0, 128, 32)])
    pat('SPOTS', '#edbf63', lambda g: [g.polygon([(x + _r.Random(x * 7 + y * k).randint(-5, 5) + 12 * math.cos(k * 1.05), y + 12 * math.sin(k * 1.05)) for k in range(6)], fill='#b5713a') for x in range(14, 128, 33) for y in range(14, 128, 33)])
    pat('WINDOW', '#f29bbd', lambda g: [(g.rectangle((x, y, x + 38, y + 42), fill='#ffffff'), g.rectangle((x + 4, y + 4, x + 34, y + 38), fill='#ffe59a'), g.line((x + 19, y, x + 19, y + 42), fill='#ffffff', width=4), g.line((x, y + 21, x + 38, y + 21), fill='#ffffff', width=4)) for x in (14, 76) for y in (12, 74)])
    pat('ROOF', '#7c55b8', lambda g: [g.arc((x + (10 if (y // 16) % 2 else 0) - 10, y - 12, x + (10 if (y // 16) % 2 else 0) + 10, y + 12), 0, 180, fill='#b9a0e0', width=3) for x in range(0, 140, 20) for y in range(0, 140, 16)])
    pat('PANEL', '#50555f', lambda g: (g.rounded_rectangle((8, 8, 120, 60), 8, fill='#16323a'), [g.rectangle((16 + k * 14, 52 - h, 25 + k * 14, 52), fill='#69e0a8') for k, h in enumerate((14, 26, 18, 34, 22, 30, 12))], [g.ellipse((12 + k * 38, 76, 40 + k * 38, 104), fill=c) for k, c in enumerate(('#d8373a', '#f6c945', '#74bdea'))]))
    pat('CANDY', '#ffffff', lambda g: [g.ellipse((x - 10, y - 10, x + 10, y + 10), fill=_r.Random(x * 13 + y).choice(['#d8373a', '#f6c945', '#3668c4', '#3f9e5a', '#f08a35', '#dd5f8f', '#7c55b8'])) for y in range(6, 134, 14) for x in range(6 + (y // 14 % 2) * 8, 140, 16)])
    pat('LETTER', '#f4f1ea', lambda g: (g.rectangle((4, 4, 123, 123), outline='#d8373a', width=10), star(g, 64, 66, 42, '#f6c945')))
    pat('SUN', '#f4f1ea', lambda g: (g.rectangle((4, 4, 123, 123), outline='#3668c4', width=10), g.ellipse((36, 36, 92, 92), fill='#f08a35')))
    pat('HEART', '#f4f1ea', lambda g: (g.rectangle((4, 4, 123, 123), outline='#3f9e5a', width=10), g.ellipse((32, 36, 66, 70), fill='#dd5f8f'), g.ellipse((60, 36, 94, 70), fill='#dd5f8f'), g.polygon([(34, 60), (92, 60), (63, 98)], fill='#dd5f8f')))
    pat('MOON', '#f4f1ea', lambda g: (g.rectangle((4, 4, 123, 123), outline='#7c55b8', width=10), g.ellipse((32, 32, 96, 96), fill='#27356b'), g.ellipse((50, 26, 104, 80), fill='#f4f1ea')))
    x, y, k = atlas.put(im, 512)
    for n_, (c, r) in SW.items(): SW[n_] = (x + c * k / 8, y + r * k / 8, k / 8)
import random as _r
ring = lambda r0, y, t, sw, n=18, at=(0, 0, 0), m=6: shape([(r0 + t * math.cos(a), y + t * math.sin(a)) for a in np.linspace(math.pi, -math.pi, m + 1)], n, sw, at)
wheel = lambda x, y, z, r, w, sw, hub='silver', n=14: [rod((x - w / 2, y, z), (x + w / 2, y, z), r, sw, n), rod((x - w / 2 - .004, y, z), (x - w / 2, y, z), .0005, sw, n, r), rod((x + w / 2, y, z), (x + w / 2 + .004, y, z), r, sw, n, .0005), sphere(r * .36, hub, (x + w / 2, y, z), (.5, 1, 1), 8), sphere(r * .36, hub, (x - w / 2, y, z), (.5, 1, 1), 8)]
def face(y, z, s, nose='black', gap=.06): return [sphere(.02 * s, 'black', (-gap * s, y, z), n=8), sphere(.02 * s, 'black', (gap * s, y, z), n=8), sphere(.007 * s, 'white', (-gap * s + .006 * s, y + .008 * s, z + .016 * s), n=6), sphere(.007 * s, 'white', (gap * s + .006 * s, y + .008 * s, z + .016 * s), n=6)]
def teddy(c='caramel', l='tan', bow='red', s=1.):
    P = [sphere(.24, c, (0, .27, 0), (1, 1.1, .9), 18), sphere(.17, l, (0, .27, .09), (1, 1.1, .8), 14), sphere(.19, c, (0, .68, .02), (1.08, .97, .95), 18), sphere(.085, l, (0, .635, .175), (1.15, .85, .8), 12), sphere(.026, 'black', (0, .665, .245), (1.3, .9, .8), 8), *face(.72, .182, 1.05, gap=.075), rod((0, .645, .247), (0, .61, .246), .005, 'black', 4)]
    for q in (-1, 1): P += [sphere(.07, c, (q * .15, .85, .0), (1, 1, .6), 12), sphere(.045, l, (q * .15, .848, .03), (1, 1, .5), 10), sphere(.1, c, (q * .17, .1, .2), (.95, .95, 1.45), 12), sphere(.062, l, (q * .17, .105, .335), (1, 1, .28), 10), rod((q * .17, .44, .03), (q * .28, .25, .15), .075, c, 10, .06), sphere(.068, c, (q * .285, .24, .155), n=10)]
    P += [sphere(.05, bow, (-.065, .5, .165), (1.3, .9, .5), 8), sphere(.05, bow, (.065, .5, .165), (1.3, .9, .5), 8), sphere(.026, bow, (0, .5, .185), n=8)]
    return [(v * s, u, f, w_) for v, u, f, w_ in P]
def bunny():
    c, l = 'bunny', 'bunnyIn'; P = [sphere(.2, c, (0, .25, 0), (1, 1.2, .9), 16), sphere(.14, 'white', (0, .25, .075), (1, 1.15, .8), 12), sphere(.165, c, (0, .62, .02), (1.05, 1, .95), 16), sphere(.055, 'white', (-.035, .575, .155), (1, .8, .8), 10), sphere(.055, 'white', (.035, .575, .155), (1, .8, .8), 10), sphere(.02, 'rose', (0, .602, .2), (1.3, .9, .8), 8), *face(.655, .162, 1, gap=.068), *block(-.018, .53, .17, .018, .555, .195, 'white')]
    for q in (-1, 1): P += [sphere(.055, c, (q * .07, .9, -.02), (1, 3.9, .6), 12), sphere(.032, l, (q * .07, .9, .006), (1, 4.9, .4), 8), sphere(.085, c, (q * .14, .07, .15), (.85, .8, 1.6), 12), sphere(.045, l, (q * .14, .08, .28), (1, 1, .3), 8), rod((q * .13, .42, .04), (q * .1, .27, .2), .05, c, 8, .042)]
    return P + [rod((0, .28, .2), (0, .2, .33), .035, 'orange', 10, .006), rod((0, .28, .2), (0, .31, .18), .034, 'orange', 8, .01), *[rod((0, .3, .19), (k * .03, .37, .17), .009, 'leaf', 5, .004) for k in (-1, 0, 1)], sphere(.06, 'white', (0, .2, -.19), n=10)]
def robot():
    b, a = 'sky', 'orange'; P = [*block(-.19, .36, -.14, .19, .74, .14, b, .012), *block(-.135, .46, .135, .135, .68, .152, 'PANEL', 0, 'PANEL'), *block(-.155, .79, -.125, .155, 1.0, .125, 'silver', .014), *block(-.115, .84, .12, .115, .95, .132, 'navy'), sphere(.03, 'yellow', (-.055, .895, .13), n=10), sphere(.03, 'yellow', (.055, .895, .13), n=10), rod((0, .73, 0), (0, .8, 0), .06, 'greyDark', 10), rod((0, 1.0, 0), (0, 1.07, 0), .012, 'greyDark', 5), sphere(.028, 'red', (0, 1.085, 0), n=8)]
    for q in (-1, 1): P += [rod((q * .155, .9, 0), (q * .195, .9, 0), .04, a, 10), sphere(.06, a, (q * .22, .66, 0), n=10), rod((q * .225, .65, 0), (q * .245, .47, .05), .035, 'greyDark', 8), rod((q * .245, .48, .045), (q * .25, .37, .1), .046, b, 8), *block(min(q * .225, q * .245), .3, .08, max(q * .225, q * .245), .38, .1, a), *block(min(q * .265, q * .285), .3, .08, max(q * .265, q * .285), .38, .1, a), rod((q * .1, .1, 0), (q * .1, .37, 0), .05, 'greyDark', 8), *block(min(q * .03, q * .18), 0, -.12, max(q * .03, q * .18), .12, .19, a, .018)]
    return P + [*block(-.1, .42, -.2, .1, .7, -.14, a, .01), *[rod((q * .05, .3, -.17), (q * .05, .42, -.17), .03, 'silver', 8) for q in (-1, 1)]]
def blocks():
    f = ['LETTER', 'SUN', 'HEART', 'MOON']; P = []
    for x, y, z, a, k, s_ in ((-.16, 0, .06, .2, 0, .15), (.17, 0, .0, -.25, 1, .15), (.0, 0, -.2, .7, 2, .13), (.0, .3, .0, .35, 3, .15), (.01, .6, .01, -.15, 0, .135)):
        q = block(-s_, 0, -s_, s_, 2 * s_, s_, f[k]); c, s2 = math.cos(a), math.sin(a); P += [(v @ np.array([[c, 0, -s2], [0, 1, 0], [s2, 0, c]]) + np.array([x, y, z]), u, g, f[(k + i) % 4]) for i, (v, u, g, _) in enumerate(q)]
    return P
def beachball():
    P = []; C = ('red', 'white', 'yellow', 'white', 'blue', 'white'); R_ = .335; V = lambda a, h: (math.sin(a) * math.sin(h) * R_, .335 - math.cos(h) * R_, math.cos(a) * math.sin(h) * R_)
    for k in range(6):
        v, u, f = [], [], []
        for i in range(5):
            for j in range(13): v.append(V((k + i / 4) / 6 * math.tau, max(.02, min(math.pi - .02, j / 12 * math.pi)))); u.append((.1 + .8 * i / 4, .1 + .8 * j / 12))
        for i in range(4):
            for j in range(12): f.append((i * 13 + j, (i + 1) * 13 + j, (i + 1) * 13 + j + 1, i * 13 + j + 1))
        P.append((np.array(v) , np.array(u), f, C[k]))
    t = .35; M_ = np.array([[1, 0, 0], [0, math.cos(t), math.sin(t)], [0, -math.sin(t), math.cos(t)]]); P = [((v - [0, .335, 0]) @ M_ + [0, .335, 0], u, f, c) for v, u, f, c in P]; top = np.array([0, .335, 0]) @ np.eye(3) + np.array([0, .335, 0]) @ M_
    return P + [sphere(.05, 'white', tuple(np.array([0, .335, 0]) + np.array([0, .326, 0]) @ M_), n=10)]
def rockhorse():
    c, d = 'cream', 'rose'; P = []
    for q in (-1, 1): pts = [(q * .17, .05 + .16 * (t ** 2), t * .44) for t in np.linspace(-1, 1, 10)]; P += [rod(a, b, .026, 'red', 7) for a, b in zip(pts, pts[1:])] + [rod((q * .11, .5, s_ * .17), (q * .17, .1, s_ * .27), .038, c, 8, .03) for s_ in (-1, 1)] + [sphere(.04, 'woodDark', (q * .17, .11, s_ * .27), (1, .8, 1.2), 8) for s_ in (-1, 1)]
    P += [rod((-.17, .1, s_ * .24), (.17, .1, s_ * .24), .018, 'red', 6) for s_ in (-1, 1)]
    P += [sphere(.15, c, (0, .56, 0), (.95, .92, 1.75), 16), rod((0, .6, .17), (0, .86, .3), .1, c, 10, .072), sphere(.085, c, (0, .9, .36), (.85, .85, 1.3), 12), sphere(.056, 'tan', (0, .865, .47), (1, .85, .9), 10), sphere(.15, 'STARS', (0, .6, -.02), (1.02, .85, 1.0), 14), ring(.115, .78, .012, 'red', 12, (0, 0, .255))]
    for q in (-1, 1): P += [sphere(.016, 'black', (q * .066, .925, .405), n=6), rod((q * .045, .96, .31), (q * .055, 1.05, .3), .024, c, 6, .004), rod((0, .8, .3), (q * .16, .8, .3), .014, 'woodDark', 6)]
    P += [sphere(.045, d, (0, .98 - k * .055, .28 - k * .035), (.5, 1.1, 1), 7) for k in range(6)]; return P + [sphere(.04, d, (0, .6 - k * .075, -.28 - math.sin(k * .8) * .05), (.8, 1.3, .8), 7) for k in range(4)]
def train():
    P = [*block(-.13, .1, -.42, .13, .16, .42, 'greyDark', .004), rod((0, .29, -.04), (0, .29, .36), .13, 'red', 16), rod((0, .29, .36), (0, .29, .375), .13, 'gold', 16, .05), sphere(.03, 'yellow', (0, .3, .385), n=8), ring(.131, 0, .008, 'gold', 16) , *block(-.15, .16, -.4, .15, .52, -.05, 'blue', .0), *block(-.18, .52, -.43, .18, .56, -.02, 'yellow', .012), *block(-.152, .35, -.33, .152, .47, -.13, 'cream')]
    P = [p for i, p in enumerate(P) if p[3] != 'gold' or abs(p[0][:, 1].mean()) > .1]; P += [rod((0, .4, .25), (0, .52, .25), .035, 'black', 10), rod((0, .52, .25), (0, .58, .25), .038, 'gold', 12, .07), sphere(.05, 'gold', (0, .42, .08), (1, 1.1, 1), 10), rod((0, .1, .42), (0, .05, .5), .12, 'yellow', 6, .03)]
    for x in (-1, 1): P += [w for z, r_ in ((-.27, .115), (.03, .085), (.24, .085)) for w in wheel(x * .155, r_, z, r_, .045, 'yellow' if r_ > .1 else 'green', 'red')] + [rod((x * .19, .1, -.27), (x * .19, .09, .24), .011, 'silver', 5)]
    return P
def present(s=1., a='DOTS', b='yellow', y=0., at=(0, 0), h=.52): P = [*block(-.3, 0, -.3, .3, h, .3, a, .002), *block(-.32, h - .1, -.32, .32, h + .01, .32, a, .004), *block(-.045, 0, -.306, .045, h + .014, .306, b), *block(-.306, 0, -.045, .306, h + .014, .045, b), *block(-.05, h - .1, -.327, .05, h + .018, .327, b), *block(-.327, h - .1, -.05, .327, h + .018, .05, b), sphere(.085, b, (-.1, h + .07, 0), (1.25, .8, .55), 10, rz=-.4), sphere(.085, b, (.1, h + .07, 0), (1.25, .8, .55), 10, rz=.4), sphere(.042, b, (0, h + .05, 0), n=8)]; return [(v * s + np.array([at[0], y, at[1]]), u, f, w_) for v, u, f, w_ in P]
def jackbox():
    P = [*block(-.23, 0, -.23, .23, .42, .23, 'STARS', .0), *[z for x in (-1, 1) for y in (-1, 1) for z in block(min(x * .2, x * .24), 0, min(y * .2, y * .24), max(x * .2, x * .24), .43, max(y * .2, y * .24), 'yellow')], *block(-.24, .41, -.26, .24, .78, -.235, 'red', 0), rod((.23, .2, 0), (.29, .2, 0), .014, 'silver', 6), rod((.29, .2, 0), (.29, .29, 0), .012, 'silver', 6), sphere(.025, 'red', (.29, .3, 0), n=8)]
    pts = [(math.sin(a) * .085 * (1 - a / 60), .4 + a * .0155, math.cos(a) * .085 * (1 - a / 60)) for a in np.linspace(0, 22, 46)]; P += [rod(a, b, .011, 'silver', 4) for a, b in zip(pts, pts[1:])]
    return P + [ring(.1, .77, .035, 'yellow', 12), sphere(.125, 'skin', (0, .92, 0), n=16), sphere(.034, 'red', (0, .915, .125), n=10), *face(.96, .108, 1.1, gap=.05), rod((-.045, .865, .105), (.045, .865, .105), .011, 'red', 5), *[sphere(.06, 'orange', (q * .115, .93, -.02), (.8, 1.1, 1), 10) for q in (-1, 1)], shape([(.105, 0), (.05, .13), (0, .24)], 14, 'CHECK', (0, 1.0, -.01)), sphere(.035, 'yellow', (0, 1.25, -.01), n=8)]
def house(w=.66, d=.5, h=.62, top=.36, col='WINDOW'):
    P = [*block(-w / 2, .05, -d / 2, w / 2, h, d / 2, 'pink', 0, col), *block(-w / 2 - .05, 0, -d / 2 - .05, w / 2 + .05, .05, d / 2 + .07, 'leaf', .008), *block(-.07, .05, d / 2, .07, .26, d / 2 + .016, 'purple'), sphere(.01, 'yellow', (.045, .15, d / 2 + .02), n=5)]
    x, z = w / 2 + .05, d / 2 + .05; r_ = lambda a, b, c, e: (np.array([a, b, c, e], float), np.array([(0, 1), (1, 1), (1, 0), (0, 0)]), [(0, 1, 2, 3)], 'ROOF'); P += [r_((-x, h - .02, z), (x, h - .02, z), (x, h + top, 0), (-x, h + top, 0)), r_((x, h - .02, -z), (-x, h - .02, -z), (-x, h + top, 0), (x, h + top, 0))]
    for s_ in (-1, 1): q = np.array([(s_ * w / 2, h, -d / 2), (s_ * w / 2, h, d / 2), (s_ * w / 2, h + top * .9, 0)]); P.append((q if s_ < 0 else q[::-1], np.array([(.1, .9), (.9, .9), (.5, .1)]), [(0, 1, 2)], 'pink'))
    P += [*block(w * .2, h + top * .3, -.1, w * .2 + .09, h + top + .06, -.01, 'coral'), *block(-.11, h + top * .22, z * .5, .11, h + top * .62, z * .5 + .1, 'white', 0, 'yellow')]
    return P + [(np.array([(-x, h - .025, z), (-x, h - .025, -z), (x, h - .025, -z), (x, h - .025, z)], float), np.array([(0, 0), (0, 1), (1, 1), (1, 0)]), [(0, 1, 2, 3)], 'lilac')]
def rocket():
    P = [shape([(.13, .22), (.18, .34), (.2, .58), (.17, .88), (.1, 1.1)], 20, 'white'), shape([(.105, 1.09), (.05, 1.24), (.0, 1.33)], 18, 'red'), ring(.187, .36, .014, 'red', 20), shape([(.1, .12), (.14, .22), (.1, .24)], 14, 'greyDark'), rod((0, .78, .15), (0, .78, .2), .075, 'silver', 14), rod((0, .78, .2), (0, .78, .204), .055, 'sky', 14, .001), shape([(0, .0), (.05, .06), (.08, .13), (0, .15)], 10, 'orange')]
    for i in range(3):
        a = i / 3 * math.tau; s_, c = math.sin(a), math.cos(a); V_ = []
        for r_, y, t in ((.17, .52, .018), (.3, .24, .014), (.3, 0, .014), (.24, 0, .014), (.14, .26, .018)): V_ += [(s_ * r_ + c * t, y, c * r_ - s_ * t), (s_ * r_ - c * t, y, c * r_ + s_ * t)]
        P.append((np.array(V_), np.array([(.3 + .04 * k, .4) for k in range(10)]), [(0, 2, 4, 6, 8), (9, 7, 5, 3, 1)] + [((2 * k + 1), (2 * k + 3) % 10, (2 * k + 2) % 10, 2 * k) for k in range(5)], 'red'))
    return P
def spintop(): return [shape([(0, 0), (.02, .04), (.05, .1)], 10, 'silver'), shape([(.05, .1), (.2, .21)], 22, 'blue'), shape([(.2, .21), (.3, .32)], 22, 'yellow'), shape([(.3, .32), (.3, .36)], 22, 'red'), shape([(.3, .36), (.2, .44)], 22, 'mint'), shape([(.2, .44), (.06, .49)], 22, 'rose'), shape([(.06, .49), (.022, .52), (.022, .6)], 12, 'silver'), sphere(.05, 'red', (0, .62, 0), (1, .9, 1), 12)]
def soldier():
    P = [shape([(0, 0), (.19, 0), (.19, .05), (.17, .06), (0, .06)], 20, 'green'), *[rod((q * .065, .06, 0), (q * .065, .56, 0), .062, 'navy', 10, .066) for q in (-1, 1)], *[rod((q * .065, .06, 0), (q * .065, .16, 0), .068, 'black', 10) for q in (-1, 1)], shape([(.14, .0), (.135, .2), (.165, .46), (.12, .53), (.05, .56)], 16, 'red', (0, .54, 0), squash=(1, 1, .8)), ring(.142, .62, .018, 'white', 16), sphere(.11, 'skin', (0, 1.18, 0), (.95, 1.1, .95), 14), *face(1.2, .098, .95, gap=.045), sphere(.018, 'peach', (0, 1.165, .108), n=6), rod((-.045, 1.125, .1), (.045, 1.125, .1), .013, 'chocolate', 5)]
    P += [shape([(.1, 0), (.125, .05), (.128, .2), (.1, .28), (0, .3)], 16, 'black', (0, 1.25, -.005)), *block(-.05, 1.28, .105, .05, 1.36, .135, 'gold', .01), sphere(.022, 'red', (.1, 1.47, .05), (1, 1.6, 1), 6), ring(.1, 1.26, .01, 'gold', 14)]
    for q in (-1, 1): P += [sphere(.06, 'gold', (q * .17, 1.02, 0), (1, .5, 1), 10), rod((q * .18, 1.0, 0), (q * .19, .68, .02), .046, 'red', 9, .042), sphere(.045, 'white', (q * .19, .645, .025), n=8), *[sphere(.014, 'gold', (q * .045, y, .128 - (1.0 - y) * .03), n=6) for y in (.74, .84, .94)]]
    return P + [rod((.2, .6, .07), (.2, 1.25, .05), .014, 'woodDark', 5), rod((.2, 1.25, .05), (.2, 1.42, .045), .006, 'silver', 4, .002)]
def rings(): return [shape([(0, 0), (.27, 0), (.28, .03), (.26, .05), (0, .05)], 22, 'wood'), rod((0, .04, 0), (0, .76, 0), .03, 'wood', 10), *[ring(.19 - i * .024, .115 + i * .118, .07 - i * .0035, c, 20, m=8) for i, c in enumerate(('red', 'orange', 'yellow', 'green', 'blue', 'purple'))], sphere(.055, 'red', (0, .79, 0), n=12)]
def gumball(): return [shape([(0, 0), (.2, 0), (.2, .03), (.06, .07), (.045, .1), (.045, .5), (.1, .55)], 18, 'red'), *block(-.13, .55, -.13, .13, .82, .13, 'red', .012), *block(-.06, .6, .12, .06, .72, .145, 'silver', .006), rod((0, .68, .14), (0, .68, .165), .03, 'gold', 10), *block(-.045, .56, .125, .045, .6, .15, 'black'), ring(.13, .83, .018, 'gold', 16), sphere(.2, 'CANDY', (0, 1.02, 0), n=18), shape([(.12, 0), (.13, .03), (.06, .07), (.03, .1), (0, .11)], 16, 'red', (0, 1.17, 0))]
def penguin():
    c, w_ = 'penguin', 'white'; P = [shape([(0, .04), (.16, .05), (.24, .2), (.235, .4), (.18, .62), (.15, .74), (.14, .84), (.09, .94), (0, .97)], 20, c, squash=(1, 1, .92)), sphere(.19, w_, (0, .34, .115), (.95, 1.35, .74), 14), sphere(.07, w_, (-.058, .8, .085), (1, 1.15, .7), 10), sphere(.07, w_, (.058, .8, .085), (1, 1.15, .7), 10), *face(.815, .128, 1, gap=.052), rod((0, .745, .11), (0, .735, .22), .045, 'orange', 10, .006), ring(.17, .66, .035, 'red', 18, (0, 0, .005)), *block(.05, .42, .2, .12, .65, .235, 'red', .008)]
    return P + [x for q in (-1, 1) for x in (sphere(.075, 'orange', (q * .1, .035, .1), (1, .5, 1.5), 10), sphere(.08, c, (q * .255, .42, 0), (.38, 2.1, .9), 10))]
def tent():
    P = []; n_ = 8; C = ('coral', 'cream'); R_, H_ = .42, 1.3; q = lambda i: (math.sin((i + .5) / n_ * math.tau) * R_, 0, math.cos((i + .5) / n_ * math.tau) * R_)
    for i in range(n_):
        a, b = np.array(q(i - 1)), np.array(q(i)); t = np.array([0, H_, 0])
        if i == 0:
            for p, e in ((a, a * .6 + b * .4), (b * .6 + a * .4 + (b - a) * .0, b)): u = e if p is a else p; P.append((np.array([p, e, t * .78 + (a + b) * .11, t]), np.array([(0, 1), (1, 1), (.9, .2), (.5, 0)]), [(0, 1, 2, 3) if p is a else (0, 1, 3, 2)], C[0]))
            g_ = .5; P.append((np.array([a * .84, b * .84, t * .84]), np.array([(0, 1), (1, 1), (.5, 0)]), [(0, 1, 2)], 'plum'))
        else: P.append((np.array([a, b, t]), np.array([(0, 1), (1, 1), (.5, 0)]), [(0, 1, 2)], C[i % 2]))
    return P + [rod((0, 1.24, 0), (0, 1.42, 0), .014, 'woodDark', 6), (np.array([(0, 1.42, 0), (0, 1.32, 0), (.16, 1.37, 0), (0, 1.32, .004), (0, 1.42, .004), (.16, 1.37, .004)]), np.array([(.5, .5)] * 6), [(0, 1, 2), (3, 4, 5)], 'yellow'), *[sphere(.03, ('yellow', 'sky', 'rose')[i % 3], tuple(np.array(q(i)) * .8 + np.array([0, .26, 0])), n=6) for i in range(n_)]]
def toycar():
    c = 'red'; P = [*block(-.19, .1, -.4, .19, .27, .4, c, .018), *block(-.16, .27, -.27, .16, .43, .14, 'sky', .045), *block(-.135, .425, -.24, .135, .445, .11, c, .004), *block(-.2, .1, .385, .2, .16, .425, 'silver', .006), *block(-.2, .1, -.425, .2, .16, -.385, 'silver', .006), *[sphere(.035, 'yellow', (q * .13, .21, .39), (1, 1, .6), 10) for q in (-1, 1)], *block(-.05, .272, .14, .05, .276, .38, 'white'), *block(-.05, .446, -.22, .05, .45, .09, 'white')]
    return P + [w for q in (-1, 1) for z in (-.24, .25) for w in wheel(q * .185, .1, z, .1, .07, 'black', 'yellow')]
def giraffe(s=1.):
    P = [sphere(.17, 'SPOTS', (0, .62, -.06), (.95, .9, 1.45), 16), rod((0, .68, .1), (0, 1.36, .2), .095, 'SPOTS', 12, .062), sphere(.085, 'giraffe', (0, 1.42, .24), (.92, .9, 1.35), 12), sphere(.056, 'tan', (0, 1.395, .345), (1, .85, .9), 10), *[sphere(.03, 'brown', (0, 1.38 - k * .085, .13 - k * .0125), (.5, 1.5, 1), 6) for k in range(8)], rod((0, .66, -.3), (0, .46, -.34), .014, 'giraffe', 5), sphere(.03, 'brown', (0, .44, -.34), (1, 1.5, 1), 6)]
    for q in (-1, 1): P += [sphere(.017, 'black', (q * .072, 1.445, .28), n=6), rod((q * .03, 1.48, .2), (q * .035, 1.575, .19), .011, 'giraffe', 5), sphere(.02, 'brown', (q * .035, 1.585, .19), n=6), sphere(.045, 'giraffe', (q * .1, 1.475, .17), (1.1, .5, .6), 8), *[x for z in (-.22, .1) for x in (rod((q * .09, .58, z), (q * .1, .06, z * 1.08), .05, 'giraffe', 8, .036), rod((q * .1, 0, z * 1.08), (q * .1, .07, z * 1.08), .044, 'brown', 8, .04))]]
    return [(v * s, u, f, w_) for v, u, f, w_ in P]
# ------------------------------------------------------------------ what stands still
def bigteddy(): return teddy('brown', 'tan', 'yellow', 2.38)
def biggiraffe(): return giraffe(2.35)
def bigrobot():
    P = []
    for v, u, f, w_ in robot(): P.append((v * np.array([2.5, 2.48, 2.6]), u, f, {'sky': 'red', 'orange': 'navy'}.get(w_, w_)))
    return P
def carousel():
    """Six horses on a round floor under a striped roof, three metres across."""
    R_, n_ = 1.6, 12; P = [shape([(0, .0), (1.65, 0), (1.65, .2), (1.55, .26), (0, .26)], 36, 'plum'), ring(1.64, .12, .03, 'gold', 36), shape([(.34, .26), (.36, .5), (.3, .6), (.3, 2.5), (.5, 2.85)], 16, 'cream'), *[z for i in range(8) for z in [sphere(.05, 'yellow', (math.sin(i / 8 * math.tau) * .33, 1.1 + .55 * (i % 2), math.cos(i / 8 * math.tau) * .33), n=6)]]]
    for i in range(n_):
        a, b = [(k / n_) * math.tau for k in (i, i + 1)]; p = lambda t, r_, y: (math.sin(t) * r_, y, math.cos(t) * r_); c = ('red', 'cream')[i % 2]; m = (a + b) / 2
        P.append((np.array([p(a, R_, 2.85), p(b, R_, 2.85), p(b, .7, 3.35), p(a, .7, 3.35), p(b, .0, 3.85), p(a, .0, 3.85)]), np.array([(0, 1), (1, 1), (.8, .5), (.2, .5), (.5, 0), (.5, 0)]), [(0, 1, 2, 3), (3, 2, 4)], c)); P.append((np.array([p(a, R_, 2.85), p(b, R_, 2.85), p(b, R_, 2.62), p(m, R_, 2.5), p(a, R_, 2.62)]), np.array([(0, 0), (1, 0), (1, .7), (.5, 1), (0, .7)]), [(4, 3, 2, 1, 0)], ('gold', 'rose')[i % 2])); P.append((np.array([p(a, R_ - .01, 2.62), p(m, R_ - .01, 2.5), p(b, R_ - .01, 2.62), p(b, R_ - .01, 2.85), p(a, R_ - .01, 2.85)]), np.array([(0, .7), (.5, 1), (1, .7), (1, 0), (0, 0)]), [(4, 3, 2, 1, 0)], 'rose')); P.append((np.array([p(a, R_, 2.84), p(b, R_, 2.84), p(b, .4, 2.84), p(a, .4, 2.84)]), np.array([(0, 0), (1, 0), (.6, 1), (.4, 1)]), [(3, 2, 1, 0)], 'plum')); P.append(sphere(.045, 'yellow', p(a, R_ + .02, 2.86), n=6))
    for i in range(6):
        a = i / 6 * math.tau + .2; x, z, lift = math.sin(a) * 1.12, math.cos(a) * 1.12, (.12, .32, .2)[i % 3]; P.append(rod((x, .26, z), (x, 2.84, z), .024, 'gold', 7)); col = ('white', 'sky', 'pink')[i % 3]; c, s_ = math.cos(a + math.pi / 2), math.sin(a + math.pi / 2)
        H = [sphere(.16, col, (0, .62, 0), (.85, .92, 1.75), 12), rod((0, .68, .18), (0, .95, .32), .1, col, 8, .07), sphere(.08, col, (0, .99, .38), (.8, .85, 1.45), 10), sphere(.15, ('red', 'purple', 'teal')[i % 3], (0, .68, -.02), (.9, .8, .9), 10), *[sphere(.05, ('gold', 'yellow', 'rose')[i % 3], (0, 1.07 - k * .07, .28 - k * .04), (.5, 1.1, 1), 6) for k in range(5)], *[sphere(.045, ('gold', 'yellow', 'rose')[i % 3], (0, .68 - k * .08, -.3 - k * .03), (.8, 1.3, .8), 6) for k in range(3)]]
        for q in (-1, 1): H += [rod((q * .09, .55, .2), (q * .09, .38, .36), .042, col, 7, .034), rod((q * .09, .38, .36), (q * .09, .2, .26), .032, col, 7, .03), rod((q * .09, .55, -.2), (q * .09, .36, -.34), .045, col, 7, .034), rod((q * .09, .36, -.34), (q * .09, .18, -.42), .032, col, 7, .03), sphere(.015, 'black', (q * .06, 1.01, .42), n=5), rod((q * .04, 1.05, .33), (q * .045, 1.13, .32), .02, col, 5, .004)]
        P += [(v @ np.array([[c, 0, -s_], [0, 1, 0], [s_, 0, c]]) + np.array([x, .28 + lift, z]), u, f, w_) for v, u, f, w_ in H]
    return P + [sphere(.1, 'gold', (0, 3.9, 0), n=10), rod((0, 3.9, 0), (0, 4.05, 0), .02, 'gold', 5)]
def gifttower(): return [*present(1.75, 'STARS', 'red', 0, (0, 0), .4), *[(v, u, f, w_) for v, u, f, w_ in present(1.25, 'STRIPES', 'green', .71, (.04, -.03), .42)], *present(.85, 'DOTS', 'yellow', 1.25, (-.02, .02), .5)]
def gumstand(): return [(v * np.array([1.55, 1.3, 1.55]), u, f, w_) for v, u, f, w_ in gumball()]
def brickcastle():
    """Bricks with knobs, as if put together by somebody two metres tall."""
    P = []; C = ('red', 'yellow', 'blue', 'green', 'white', 'orange'); rg = _r.Random(6)
    def brick(x0, y, z0, a, b, c, h=.24, knobs=True):
        P.extend(block(x0 + .004, y, z0 + .004, x0 + a * .2 - .004, y + h, z0 + b * .2 - .004, c, .003))
        if knobs: P.extend(shape([(.062, 0), (.062, .05), (0, .052)], 8, c, (x0 + (i + .5) * .2, y + h, z0 + (k + .5) * .2)) for i in range(a) for k in range(b))
    for cx, cz in ((-1.6, -1.2), (1.0, -1.2), (-1.6, .6), (1.0, .6)):
        for l in range(6): brick(cx, l * .24, cz, 3, 3, C[(l + (cx > 0)) % 6], knobs=l == 5)
        for i, k in ((0, 0), (2, 0), (0, 2), (2, 2)): brick(cx + i * .2, 1.44, cz + k * .2, 1, 1, 'white')
    for l in range(3):
        for z in (-1.0, .8):
            for i in range(4): w_ = 2.0 / 4; brick(-1.0 + i * .5, l * .24, z, 2, 1, C[rg.randrange(5)], knobs=False) ; brick(-1.0 + i * .5 + .4, l * .24, z, 1, 1, C[rg.randrange(5)], knobs=False) if i < 3 else brick(.8, l * .24, z, 1, 1, 'red', knobs=False)
        for x in (-1.4, 1.2): [brick(x, l * .24, -.6 + i * .4, 1, 2, C[rg.randrange(5)], knobs=False) for i in range(3)]
    for z in (-1.0, .8): [brick(-1.0 + i * .4, .72, z, 1, 1, 'white') for i in range(5)]
    for x in (-1.4, 1.2): [brick(x, .72, -.6 + i * .4, 1, 1, 'white') for i in range(3)]
    return P + [*block(-1.0, 0, -.8, 1.2, .03, .8, 'leaf'), rod((0, .03, 0), (0, 1.5, 0), .03, 'greyDark', 6), (np.array([(0, 1.5, 0), (0, 1.15, 0), (.5, 1.32, 0), (0, 1.15, .005), (0, 1.5, .005), (.5, 1.32, .005)]), np.array([(.5, .5)] * 6), [(0, 1, 2), (3, 4, 5)], 'red')]
def bigbrick(): return [*block(-.39, 0, -.79, .39, .68, .79, 'yellow', .006), *[shape([(.15, 0), (.15, .15), (.14, .16), (0, .162)], 14, 'yellow', (x, .68, z)) for x in (-.2, .2) for z in (-.59, -.2, .2, .59)]]
def pencils():
    P = [shape([(.0, .0), (.3, 0), (.32, .5), (.29, .5), (.27, .06)], 20, 'teal'), ring(.315, .48, .018, 'yellow', 20)]
    for a, c, h, t in ((.3, 'red', 2.85, .05), (1.6, 'yellow', 2.6, .06), (2.9, 'blue', 2.75, .05), (4.1, 'green', 2.45, .07), (5.2, 'purple', 2.65, .05)): b = np.array([math.sin(a) * .14, .04, math.cos(a) * .14]); d = np.array([math.sin(a) * t, 1, math.cos(a) * t]); q = lambda y: tuple(b + d * y); P += [rod(q(0), q(h - .32), .075, c, 6), rod(q(h - .32), q(h - .1), .075, 'tan', 6, .024), rod(q(h - .1), q(h - .04), .024, c, 6, .002)]
    return P
def signal(): return [shape([(0, 0), (.2, 0), (.2, .05), (.06, .1), (0, .1)], 14, 'greyDark'), rod((0, .1, 0), (0, 2.5, 0), .035, 'white', 8), *[rod((0, y, 0), (0, y + .16, 0), .038, 'red', 8) for y in (.4, .85, 1.3)], *block(-.12, 1.75, .02, .12, 2.4, .12, 'black', .008), *[rod((0, y, .12), (0, y, .15), .075, 'greyDark', 12) for y in (1.9, 2.08, 2.26)], *[sphere(.06, c, (0, y, .13), (1, 1, .5), 10) for y, c in ((1.9, 'green'), (2.08, 'yellow'), (2.26, 'red'))], sphere(.05, 'red', (0, 2.53, 0), n=8)]
def smalltrain(): return [(v * .42, u, f, w_) for v, u, f, w_ in train()]
def bigdollhouse():
    P = [(v * np.array([3.9, 2.05, 1.7]), u, f, w_) for v, u, f, w_ in house(.66, .5, .68, .36)]; return P + [*block(-1.15, .0, .44, 1.15, .04, .62, 'leaf'), *[z for q in (-1, 1) for z in (rod((q * .42, .1, .5), (q * .42, .98, .5), .035, 'white', 8), *block(min(q * .5, q * 1.1), .1, .5, max(q * .5, q * 1.1), .3, .58, 'white', 0))], *block(-.52, .98, .42, .52, 1.04, .62, 'white', .004)]
def teatable(): return [shape([(0, .52), (.48, .52), (.5, .535), (.48, .55), (0, .55)], 24, 'white'), shape([(.25, 0), (.06, .04), (.05, .5), (.15, .525)], 12, 'rose'), *[z for a in (.4, 2.5, 4.6) for z in (shape([(0, 0), (.07, .004), (.075, .012), (0, .012)], 12, 'mint', (math.sin(a) * .33, .55, math.cos(a) * .33)), shape([(0, .012), (.03, .014), (.042, .06), (.036, .06), (0, .03)], 10, 'yellow', (math.sin(a) * .33, .55, math.cos(a) * .33)))], shape([(0, 0), (.06, .01), (.085, .07), (.05, .13), (.015, .14), (.018, .165), (0, .17)], 14, 'rose', (0, .55, 0)), rod((.07, .61, 0), (.15, .69, 0), .016, 'rose', 6, .01), ring(.045, 0, .01, 'rose', 10, (-.0, .0, .0)) if False else sphere(.02, 'yellow', (0, .73, 0), n=6)]
def slide():
    P = [*[rod((q * .36, 0, -.7), (q * .36, 1.7, -.55), .035, 'red', 7) for q in (-1, 1)], *[rod((-.36, y, -.7 + y * .088), (.36, y, -.7 + y * .088), .025, 'yellow', 6) for y in (.25, .5, .75, 1.0)], *block(-.4, 1.15, -.62, .4, 1.2, -.25, 'yellow'), *[rod((q * .36, 1.2, -.27), (q * .36, 1.68, -.27), .03, 'red', 7) for q in (-1, 1)], *[rod((q * .36, 1.68, -.55), (q * .36, 1.68, -.27), .03, 'red', 7) for q in (-1, 1)], *[rod((q * .36, 0, -.27), (q * .36, 1.2, -.27), .03, 'red', 7) for q in (-1, 1)]]
    pts = [(1.2, -.27), (1.02, -.1), (.7, .18), (.4, .42), (.2, .6), (.12, .8)]
    for (y, z), (y2, z2) in zip(pts, pts[1:]): P += [(np.array([(-.32, y, z), (-.32, y2, z2), (.32, y2, z2), (.32, y, z)]), np.array([(0, 0), (0, 1), (1, 1), (1, 0)]), [(0, 1, 2, 3), (3, 2, 1, 0)], 'sky'), *[rod((q * .34, y + .06, z), (q * .34, y2 + .06, z2), .04, 'blue', 6) for q in (-1, 1)]]
    return P
def claw():
    """A case with a claw; the glass is left out, its frame stands."""
    P = [*block(-.5, 0, -.45, .5, .78, .45, 'purple', .006), *block(-.44, .1, .44, .0, .42, .47, 'black'), *block(-.5, .78, .2, .5, .86, .6, 'yellow', .01), sphere(.035, 'red', (-.2, .98, .42), n=8), rod((-.2, .86, .42), (-.2, .97, .42), .012, 'silver', 5), sphere(.04, 'lime', (.15, .87, .42), (1, .5, 1), 8), *block(-.5, 1.72, -.45, .5, 1.95, .45, 'rose', .01), *block(-.42, 1.76, .44, .42, 1.91, .465, 'yellow', .01), *block(-.47, .86, -.45, .47, 1.72, -.42, 'sky')]
    P += [rod((x, .78, z), (x, 1.74, z), .025, 'yellow', 6) for x in (-.47, .47) for z in (-.42, .42)]; rg = _r.Random(3); P += [sphere(.1, rg.choice(['red', 'yellow', 'caramel', 'mint', 'pink', 'sky', 'lime', 'orange']), (x + rg.uniform(-.03, .03), .86 + rg.uniform(0, .12), z), n=8) for x in (-.36, -.18, 0, .18, .36) for z in (-.32, -.14, .05)]
    return P + [rod((.08, 1.72, -.05), (.08, 1.4, -.05), .01, 'silver', 5), sphere(.05, 'silver', (.08, 1.38, -.05), n=8), *[rod((.08, 1.38, -.05), (.08 + math.sin(a) * .1, 1.24, -.05 + math.cos(a) * .1), .012, 'silver', 5) for a in (0, 2.1, 4.2)]]
def hoop():
    return [*block(-.9, .1, -.03, .9, 1.1, .03, 'white', .004), *block(-.86, .14, .028, .86, .19, .036, 'red'), *block(-.86, 1.01, .028, .86, 1.06, .036, 'red'), *block(-.3, .32, .028, .3, .36, .036, 'red'), *block(-.3, .66, .028, .3, .7, .036, 'red'), *block(-.3, .36, .028, -.26, .66, .036, 'red'), *block(.26, .36, .028, .3, .66, .036, 'red'), ring(.23, .25, .016, 'orange', 18, (0, 0, .32)), *[rod((math.sin(a) * .23, .25, .32 + math.cos(a) * .23), (math.sin(a + .4) * .14, -.08, .32 + math.cos(a + .4) * .14), .006, 'white', 3) for a in np.arange(0, 6.2, .52)], *[rod((math.sin(a) * .23, .25, .32 + math.cos(a) * .23), (math.sin(a - .4) * .14, -.08, .32 + math.cos(a - .4) * .14), .006, 'white', 3) for a in np.arange(0, 6.2, .52)]]
def hangstars():
    P = []; rg = _r.Random(8)
    for i in range(16):
        a = i * 2.4; r_ = 1.9 + (i % 4) * .85; x, z = math.sin(a) * min(r_ * 1.25, 5), math.cos(a) * min(r_, 3.6); y = rg.uniform(.0, .8); c = ('yellow', 'sky', 'pink', 'mint')[i % 4]; s_ = rg.uniform(.16, .26); V_ = [(0, 0, .05), (0, 0, -.05)] + [(math.sin(k * math.pi / 5) * (1 if k % 2 == 0 else .45) * s_, math.cos(k * math.pi / 5) * (1 if k % 2 == 0 else .45) * s_, 0) for k in range(10)]; t = rg.uniform(0, 3); R_ = np.array([[math.cos(t), 0, -math.sin(t)], [0, 1, 0], [math.sin(t), 0, math.cos(t)]])
        P += [(np.array(V_) @ R_ + np.array([x, y, z]), np.array([(.5, .5)] * 12), [(0, 2 + (k + 1) % 10, 2 + k) for k in range(10)] + [(1, 2 + k, 2 + (k + 1) % 10) for k in range(10)], c), rod((x, y + s_, z), (x, 1.4, z), .005, 'white', 3)]
    return P
def toolset(): return [*[z for i, c in enumerate(('red', 'yellow', 'blue', 'green')) for z in (rod((-1.3 + i * .16, .5, .05), (-1.3 + i * .16, .72, .05), .022, c, 7), rod((-1.3 + i * .16, .28, .05), (-1.3 + i * .16, .5, .05), .009, 'silver', 5))], *block(-.5, .3, .03, -.47, .75, .06, 'wood'), *block(-.58, .7, .02, -.39, .78, .08, 'steel'), *block(-.1, .5, .04, .45, .62, .052, 'silver', .004), *block(.42, .48, .03, .56, .66, .07, 'woodDark', .01), ring(.12, 0, .02, 'orange', 12) if False else sphere(.05, 'red', (.95, .6, .05), n=8), rod((.95, .6, .05), (1.25, .35, .05), .014, 'steel', 5), rod((.95, .6, .05), (1.25, .7, .05), .014, 'steel', 5)]
STILL = ['bigteddy', 'biggiraffe', 'bigrobot', 'carousel', 'gifttower', 'gumstand', 'brickcastle', 'bigbrick', 'pencils', 'signal', 'smalltrain', 'bigdollhouse', 'teatable', 'slide', 'claw', 'hoop', 'hangstars', 'toolset']
OWN = {f.__name__: f for f in (teddy, bunny, robot, blocks, beachball, rockhorse, train, present, jackbox, rocket, spintop, soldier, rings, gumball, penguin, tent, toycar, giraffe, bigteddy, biggiraffe, bigrobot, carousel, gifttower, gumstand, brickcastle, bigbrick, pencils, signal, smalltrain, bigdollhouse, teatable, slide, claw, hoop, hangstars, toolset)} | dict(dollhouse=house)
MADE = {}
ORDER = ['trashcan', 'stool', 'carton', 'suitcase', 'plant', 'bucket', 'cone', 'drum', 'teddy', 'bunny', 'robot', 'duck', 'blocks', 'beachball', 'rockhorse', 'train', 'present', 'jackbox', 'dollhouse', 'rocket', 'spintop', 'soldier', 'rings', 'gumball', 'penguin', 'tent', 'toycar', 'giraffe']
