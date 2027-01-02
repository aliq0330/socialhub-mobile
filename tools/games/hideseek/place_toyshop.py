"""Hangisi Sahte (hideseek): the toy shop after closing time: its surfaces, colours, what stands still and its lamps. Read by `school.py --place toyshop` (its names are used here)."""
exec(compile((Path(__file__).parent / 'place_common.py').read_text(), 'place_common.py', 'exec'), globals())
NAMES = ['checker', 'parquet', 'carpet', 'puzzle', 'stars', 'concrete', 'stripes', 'plaster', 'dots', 'oak', 'ply', 'metal', 'sky', 'toysa', 'toysb', 'posters']
BOLD = ['#d8373a', '#f08a35', '#f6c945', '#7cc14a', '#2a9aa0', '#4a9be0', '#3668c4', '#7c55b8', '#dd5f8f', '#f4f1ea']
def bear(g, x, y, r, c, l):
    for q in (-1, 1): g.ellipse((x + q * r * .72 - r * .36, y - r * 1.06, x + q * r * .72 + r * .36, y - r * .34), fill=c)
    g.ellipse((x - r, y - r * .9, x + r, y + r * .9), fill=c); g.ellipse((x - r * .48, y - r * .02, x + r * .48, y + r * .66), fill=l); [g.ellipse((x + q * r * .4 - r * .11, y - r * .3, x + q * r * .4 + r * .11, y - r * .08), fill='#1d1c22') for q in (-1, 1)]; g.ellipse((x - r * .17, y + r * .08, x + r * .17, y + r * .3), fill='#1d1c22')
def robot_(g, x, y, r, c, l): g.rectangle((x - r, y - r * .8, x + r, y + r * .7), fill=c); g.rectangle((x - r * .76, y - r * .5, x + r * .76, y + r * .02), fill='#1d2c3a'); [g.ellipse((x + q * r * .38 - r * .17, y - r * .42, x + q * r * .38 + r * .17, y - r * .08), fill=l) for q in (-1, 1)]; g.rectangle((x - r * .5, y + r * .24, x + r * .5, y + r * .44), fill=l); g.line((x, y - r * .8, x, y - r * 1.15), fill=c, width=max(1, int(r * .14))); g.ellipse((x - r * .16, y - r * 1.35, x + r * .16, y - r * 1.03), fill=l)
def car_(g, x, y, r, c, l): g.polygon([(x - r * .5, y - r * .1), (x - r * .25, y - r * .6), (x + r * .4, y - r * .6), (x + r * .68, y - r * .1)], fill=l); g.rectangle((x - r, y - r * .14, x + r, y + r * .38), fill=c); [g.ellipse((x + q * r * .55 - r * .27, y + r * .12, x + q * r * .55 + r * .27, y + r * .66), fill='#1d1c22') for q in (-1, 1)]
def boat_(g, x, y, r, c, l): g.polygon([(x - r, y + r * .2), (x + r, y + r * .2), (x + r * .6, y + r * .7), (x - r * .6, y + r * .7)], fill=c); g.polygon([(x - r * .05, y + r * .1), (x - r * .05, y - r), (x + r * .7, y + r * .1)], fill=l)
def rocket_(g, x, y, r, c, l): g.ellipse((x - r * .42, y - r, x + r * .42, y + r * .7), fill=l); g.polygon([(x - r * .36, y + r * .1), (x - r * .85, y + r * .8), (x - r * .2, y + r * .6)], fill=c); g.polygon([(x + r * .36, y + r * .1), (x + r * .85, y + r * .8), (x + r * .2, y + r * .6)], fill=c); g.ellipse((x - r * .18, y - r * .5, x + r * .18, y - r * .14), fill='#4a9be0')
def duck_(g, x, y, r, c, l): g.ellipse((x - r, y - r * .1, x + r * .7, y + r * .8), fill='#f6c945'); g.ellipse((x - r * .1, y - r * .9, x + r * .8, y + r * .1), fill='#f6c945'); g.polygon([(x + r * .7, y - r * .5), (x + r * 1.15, y - r * .3), (x + r * .7, y - r * .12)], fill='#f08a35'); g.ellipse((x + r * .36, y - r * .6, x + r * .54, y - r * .42), fill='#1d1c22')
FIGURES = (bear, robot_, car_, boat_, rocket_, duck_, lambda g, x, y, r, c, l: star(g, x, y, r, l))
def tiles():
    tex, arr, img, grey, toned = tools_(); rg = np.random.default_rng(5); grain = lambda im, k=.05: Image.fromarray(np.clip(np.asarray(im, np.float32) * (1 - k / 2 + k * np.asarray(Image.fromarray((rg.random((90, 90)) * 255).astype(np.uint8)).resize(im.size, Image.BICUBIC), np.float32)[..., None] / 255), 0, 255).astype(np.uint8))
    P = dict(parquet=toned('laminate_floor_02', 1.05), carpet=grey('velour_velvet', .62, 1.6), concrete=grey('concrete_floor_worn_001', .5, 1.3), plaster=grey('painted_plaster_wall', .78, .45), oak=toned('wood_table_worn', 1., .5), ply=tex('plywood'), metal=grey('blue_metal_plate', .62, .5))
    im = Image.new('RGB', (n, n), '#efe6d6'); g = ImageDraw.Draw(im); [g.rectangle((x * 128, y * 128, x * 128 + 127, y * 128 + 127), fill=('#a9d8cf', '#f2b9c0')[(x // 2 + y // 2) % 2]) for x in range(4) for y in range(4) if (x + y) % 2]; [(g.line((k * 128, 0, k * 128, n), fill='#d2c6b2', width=2), g.line((0, k * 128, n, k * 128), fill='#d2c6b2', width=2)) for k in range(4)]; P['checker'] = grain(im)
    # mats that fit into one another, half a metre each
    im = Image.new('RGB', (n, n)); g = ImageDraw.Draw(im); c4 = ['#4a9be0', '#f6c945', '#7cc14a', '#e8604c']
    for y in range(4):
        for x in range(4): g.rectangle((x * 128, y * 128, x * 128 + 127, y * 128 + 127), fill=c4[(x + 2 * y) % 4])
    for y in range(4):
        for x in range(4):
            c = c4[(x + 2 * y) % 4]
            for k in (0, 1): X, Y = ((x + 1) % 4) * 128, y * 128 + 32 + k * 64; g.ellipse((X - 6, Y - 15, X + 20, Y + 15), fill=c); X, Y = x * 128 + 32 + k * 64, ((y + 1) % 4) * 128; g.ellipse((X - 15, Y - 6, X + 15, Y + 20), fill=c)
    P['puzzle'] = grain(im, .09)
    im = Image.new('RGB', (n, n), '#d9d9d9'); g = ImageDraw.Draw(im); [star(g, 64 + x * 128 + (64 if y % 2 else 0), 32 + y * 64, 15 if (x + y) % 2 else 9, '#ffffff', .45, .3 * x) for x in range(-1, 4) for y in range(8)]; P['stars'] = grain(im)
    im = Image.new('RGB', (n, n), '#e9e9e9'); g = ImageDraw.Draw(im); [g.rectangle((x, 0, x + 31, n), fill='#bcbcbc') for x in range(0, n, 64)]; [g.line((x, 0, x, n), fill='#ffffff', width=2) for x in range(0, n, 32)]; P['stripes'] = grain(im)
    im = Image.new('RGB', (n, n), '#cfcfcf'); g = ImageDraw.Draw(im); [g.ellipse((x * 64 + (32 if y % 2 else 0) - 11, y * 64 + 21, x * 64 + (32 if y % 2 else 0) + 11, y * 64 + 43), fill='#ffffff') for x in range(9) for y in range(8)]; P['dots'] = grain(im)
    im = Image.new('RGB', (n, n), '#9fcbe6'); g = ImageDraw.Draw(im)
    for x, y, s in ((110, 120, 1.0), (360, 70, .7), (400, 330, 1.1), (150, 400, .8), (260, 230, .55)): [g.ellipse((x + dx * s - r_ * s, y + dy * s - r_ * s, x + dx * s + r_ * s, y + dy * s + r_ * s), fill='#eef5f8') for dx, dy, r_ in ((-46, 8, 24), (-16, -8, 34), (22, -4, 30), (50, 10, 22), (0, 14, 26))]
    P['sky'] = im.filter(ImageFilter.GaussianBlur(3))
    # five shelves of boxes, each with a picture; the second sheet has animals and bricks between them
    def shelves(seed, soft):
        r_ = random.Random(seed); im = Image.new('RGB', (n, n), '#3a2c34'); g = ImageDraw.Draw(im)
        for row in range(5):
            y1 = int((row + 1) * n / 5) - 3; x = 3
            while x < n - 24:
                w, h = r_.choice((30, 38, 46, 58)), r_.randint(58, 92); w = min(w, n - 3 - x); c = r_.choice(BOLD[:-1]); l = r_.choice([b_ for b_ in BOLD if b_ != c]); q = r_.random()
                if soft and q < .34 and w > 34: bear(g, x + w / 2, y1 - w * .95, w * .36, *r_.choice([('#b5793f', '#e3bd8c'), ('#e9e3ea', '#f2b6c4'), ('#8fd9bd', '#f4f1ea'), ('#f29bbd', '#f4f1ea')])); g.ellipse((x + w * .16, y1 - w * .62, x + w * .84, y1), fill=r_.choice(['#b5793f', '#d8373a', '#4a9be0', '#f6c945']))
                elif soft and q < .5: [g.rectangle((x + 3, y1 - 17 * (k + 1), x + 3 + 26, y1 - 17 * k - 2), fill=r_.choice(BOLD)) for k in range(r_.randint(2, 4))]
                else:
                    g.rectangle((x, y1 - h, x + w - 2, y1), fill=c); g.rectangle((x, y1 - h, x + w - 2, y1 - h + 9), fill=l); g.rectangle((x + 4, y1 - h + 14, x + w - 6, y1 - 13), fill='#f4f1ea'); r_.choice(FIGURES)(g, x + w / 2 - 1, y1 - h / 2, min(w * .32, h * .25), c, l); g.rectangle((x + 5, y1 - 9, x + w * .62, y1 - 5), fill=l); g.line((x, y1 - h, x, y1), fill='#00000066', width=1); g.line((x + w - 2, y1 - h, x + w - 2, y1), fill='#2a2028', width=2)
                x += w + r_.choice((0, 1, 2, 8))
            g.rectangle((0, y1 + 1, n, y1 + 3), fill='#2a2028')
        return im
    P['toysa'] = shelves(3, False); P['toysb'] = shelves(9, True)
    # four posters, 3 : 2 each in half of the field's width ... the lower ones upright
    im = Image.new('RGB', (n, n)); g = ImageDraw.Draw(im)
    for i, (a_, b_) in enumerate((('#3668c4', '#f6c945'), ('#dd5f8f', '#f4f1ea'), ('#2a9aa0', '#f6c945'), ('#7c55b8', '#f29bbd'))):
        x0, y0 = (i % 2) * 256, (i // 2) * 256; im.paste(shade(a_, '#%02x%02x%02x' % tuple(int(int(a_[k:k + 2], 16) * .6) for k in (1, 3, 5)), 256, 256), (x0, y0)); [g.polygon([(x0 + 128, y0 + 140), (x0 + 128 + 260 * math.cos(t), y0 + 140 + 260 * math.sin(t)), (x0 + 128 + 260 * math.cos(t + .13), y0 + 140 + 260 * math.sin(t + .13))], fill='#%02x%02x%02x' % tuple(min(255, int(int(a_[k:k + 2], 16) * 1.14)) for k in (1, 3, 5))) for t in np.arange(0, 6.28, .2617)] if False else None
        (bear(g, x0 + 128, y0 + 128, 62, '#c98d53', '#f1e2c2'), None)[1] if i == 0 else robot_(g, x0 + 128, y0 + 134, 56, '#d8373a', '#f6c945') if i == 1 else rocket_(g, x0 + 128, y0 + 128, 84, '#d8373a', '#f4f1ea') if i == 2 else duck_(g, x0 + 122, y0 + 130, 66, '', '')
        [star(g, x0 + sx, y0 + sy, r_, b_) for sx, sy, r_ in ((34, 40, 16), (222, 52, 20), (40, 214, 20), (216, 218, 14), (64, 110, 9), (196, 140, 9))]; g.rectangle((x0 + 3, y0 + 3, x0 + 252, y0 + 252), outline='#f4f1ea', width=5)
    P['posters'] = im; sheet_of(P)
POSTER = [('posters', .5 * (i % 2), .5 * (i // 2), .5 * (i % 2) + .5, .5 * (i // 2) + .5) for i in range(4)]
LOOK = {  # floor and its tint, lower wall, its tint, how high, upper wall and its tint
    'plush': ('carpet', (1.35, .8, .95), 'stripes', (1.0, .62, .72), 1.0, 'dots', (1.05, .78, .84)), 'trains': ('parquet', (1.05, .95, .88), 'ply', (1.0, .85, .7), 1.0, 'stripes', (.55, .82, .62)),
    'robots': ('checker', (.62, .68, .95), 'metal', (.62, .7, 1.05), 1.1, 'stars', (.3, .36, .72)), 'bricks': ('puzzle', (1.0, 1.0, 1.0), 'plaster', (1.15, .5, .36), 1.0, 'plaster', (1.1, .95, .55)),
    'carousel': ('checker', (1.08, 1.05, 1.0), 'stripes', (1.0, .5, .55), 1.1, 'stars', (.98, .88, .72)), 'dolls': ('parquet', (1.15, 1.0, 1.0), 'stripes', (.88, .72, 1.02), 1.0, 'stars', (.98, .8, .96)),
    'balls': ('puzzle', (.95, 1.0, 1.05), 'dots', (.42, .78, 1.0), 1.2, 'plaster', (.8, 1.08, 1.15)), 'checkout': ('checker', (1.08, 1.05, 1.0), 'dots', (1.05, .6, .42), 1.0, 'plaster', (1.15, 1.02, .8)),
    'boardgames': ('parquet', (.95, .85, .78), 'oak', (1.35, 1.1, .9), 1.0, 'stripes', (.5, .76, .78)), 'workshop': ('concrete', (1.3, 1.2, 1.08), 'ply', (1.2, 1.05, .88), 1.2, 'dots', (.62, .9, .88))}
ROOF = {k: ('sky', (1.0, 1.0, 1.0)) for k in ('plush', 'carousel', 'balls', 'dolls', 'bricks')} | dict(trains=('plaster', (1.1, 1.02, .9)), robots=('stars', (.2, .24, .52)), checkout=('plaster', (1.1, 1.02, .9)), boardgames=('plaster', (1.0, .95, .85)), workshop=('concrete', (1.1, 1.05, .98)))
SIGNS = ((18, 16.63, 0), (18, 16.37, 180), (18, 22.83, 180), (10.87, 3.5, -90), (25.13, 3.5, 90), (27.4, 14.63, 0))
SKY, MOONLIGHT, MOON = 1.0, 8.5, (-.3, -1.0, -.8)
WHITE, RED, YELL = (1.2, 1.18, 1.12), (1.15, .3, .26), (1.35, 1.05, .3)
def own(p, x, z, w, d, h, r):
    f = d / 2
    if p == 'toyshelf':
        tone = {'plush': (1.25, .62, .78), 'trains': (.42, .85, .55), 'robots': (.5, .58, 1.2), 'bricks': (1.25, .98, .3), 'carousel': (1.15, .42, .42), 'dolls': (.9, .68, 1.25), 'balls': (.35, .8, 1.2)}.get(HERE, (.35, .85, .88))
        box(-w / 2, 0, -f, -w / 2 + .05, h, f, 'plaster', tone); box(w / 2 - .05, 0, -f, w / 2, h, f, 'plaster', tone); box(-w / 2 - .02, h - .0, -f, w / 2 + .02, h + .05, f + .02, 'plaster', WHITE); box(-w / 2, 0, -f, w / 2, .1, f - .02, 'plaster', tone); rows = 5; ph = (h - .1) / rows; S_ = cuts(0, w - .1)
        for i in range(rows):
            y = .1 + i * ph; box(-w / 2 + .05, y - .02, -f, w / 2 - .05, y + .015, f, 'plaster', WHITE, bottom=i > 1, back=False); k_ = 0
            for s, e in zip(S_, S_[1:]):
                j, u = R.randrange(5), R.uniform(0, max(0, 1 - (e - s) / M)); nm = 'toysb' if (i + k_ + int(x + z)) % 2 else 'toysa'; k_ += 1
                add([(-w / 2 + .05 + s, y + .015, f - .09), (-w / 2 + .05 + e, y + .015, f - .09), (-w / 2 + .05 + e, y + ph - .025, f - .09), (-w / 2 + .05 + s, y + ph - .025, f - .09)], [(0, 1, 2, 3)], [at(nm, u, j / 5 + .008, 0), at(nm, u + (e - s) / M, j / 5 + .008, 0), at(nm, u + (e - s) / M, j / 5 + .195, 0), at(nm, u, j / 5 + .195, 0)], (1.08, 1.05, 1.02))
            [box(u, y + .015, f - .09, u + sw, y + .015 + sh, f - .03, 'plaster', c) for u, sw, sh, c in [(R.uniform(-w / 2 + .1, w / 2 - .3), R.uniform(.1, .2), R.uniform(.1, ph - .08), R.choice([RED, YELL, (.3, .55, 1.15), (.4, .95, .45), (.75, .45, 1.1)])) for _ in range(1 + int(w))]]
        side((-w / 2, f - .1), (w / 2, f - .1), .1, h, 'plaster', (.25, .2, .24))
    elif p == 'island':
        box(-w / 2 + .06, .0, -f + .06, w / 2 - .06, .1, f - .06, 'plaster', (.3, .26, .3)); box(-w / 2, .1, -f, w / 2, h - .05, f, 'dots', (1.1, .5, .62) if HERE == 'plush' else (.45, .55, 1.15)); box(-w / 2 - .03, h - .05, -f - .03, w / 2 + .03, h, f + .03, 'plaster', WHITE, bottom=True)
        for i in range(7):
            u, v_ = -w / 2 + .25 + i * (w - .5) / 6, (-.28, .24)[i % 2]; c = (RED, YELL, (.3, .6, 1.2), (.45, 1.0, .5), (1.2, .55, .8))[i % 5]
            if HERE == 'plush': lathe([(0, 0), (.13, .03), (.15, .12), (.1, .22), (.12, .3), (.1, .4), (0, .44)], (u, h, v_), 'carpet', tuple(1.3 * q for q in c), 12); [lathe([(0, 0), (.045, .02), (.04, .07), (0, .09)], (u + q * .08, h + .38, v_), 'carpet', tuple(1.3 * t for t in c), 7) for q in (-1, 1)]
            else: box(u - .12, h, v_ - .1, u + .12, h + .26, v_ + .1, 'plaster', c); box(u - .09, h + .28, v_ - .08, u + .09, h + .44, v_ + .08, 'metal', (1.1, 1.15, 1.25), bottom=True); shine((u - .06, v_ + .083), (u + .06, v_ + .083), h + .34, h + .39, (.4, 1.4, 1.6))
    elif p == 'toyposter': k = max(1, round(w / 1.15)); [picture((-w / 2 + i * w / k + .03, f), (-w / 2 + (i + 1) * w / k - .03, f), 0, h, POSTER[(i + int(x)) % 4], (1.05, 1.04, 1.02)) for i in range(k)]
    elif p == 'traintable':
        box(-w / 2, h - .2, -f, w / 2, h - .1, f, 'oak', (1.3, 1.0, .78), bottom=True); flat(-w / 2 + .05, -f + .05, w / 2 - .05, f - .05, h - .095, 'carpet', (.5, 1.1, .5)); [box(u0, h - .1, v0, u1, h - .04, v1, 'oak', (1.4, 1.1, .85)) for u0, v0, u1, v1 in ((-w / 2, -f, w / 2, -f + .05), (-w / 2, f - .05, w / 2, f), (-w / 2, -f + .05, -w / 2 + .05, f - .05), (w / 2 - .05, -f + .05, w / 2, f - .05))]; [box(u - .06, 0, v_ - .06, u + .06, h - .2, v_ + .06, 'oak', (1.2, .95, .75)) for u in (-w / 2 + .12, 0, w / 2 - .12) for v_ in (-f + .12, f - .12)]
        oval = lambda t, o=0.: (math.copysign(abs(math.cos(t)) ** .72, math.cos(t)) * (w / 2 - .42 + o), math.copysign(abs(math.sin(t)) ** .72, math.sin(t)) * (f - .28 + o)); T_ = np.linspace(0, math.tau, 41)
        for a, b in zip(T_, T_[1:]): (p0, p1, p2, p3) = oval(a, -.055), oval(b, -.055), oval(b, .055), oval(a, .055); add([(q[0], h - .085, q[1]) for q in (p0, p1, p2, p3)][::-1], [(0, 1, 2, 3)], [at('oak', *q) for q in ((.1, .1), (.3, .1), (.3, .2), (.1, .2))], (.75, .6, .5)); [pipe((oval(a, o)[0], h - .07, oval(a, o)[1]), (oval(b, o)[0], h - .07, oval(b, o)[1]), .009, (1.2, 1.25, 1.3), seg=4) for o in (-.035, .035)]
        box(-.75, h - .09, -.3, -.3, h + .16, .05, 'plaster', YELL, top=('plaster', RED)); box(.5, h - .09, -.25, .8, h + .22, .1, 'plaster', (1.1, .75, .62), top=('plaster', (.4, .55, 1.0))); box(1.0, h - .09, -.1, 1.25, h + .1, .2, 'plaster', WHITE, top=('plaster', RED)); lathe([(.42, 0), (.3, .16), (.14, .3), (0, .36)], (-1.35, h - .09, .0), 'carpet', (.62, 1.0, .55), 12); [lathe([(0, .05), (.07, .06), (0, .26)], (u, h - .09, v_), 'carpet', (.3, .8, .4), 7) for u, v_ in ((.1, -.2), (.25, .2), (1.5, -.15), (-.1, .25), (1.55, .2), (-.95, .28))]
        for i, t in enumerate((.9, 1.02, 1.14)): q, e = oval(t), oval(t + .05); prop('smalltrain' if i == 0 else 'box', x + q[0], z + q[1], math.degrees(math.atan2(-(e[0] - q[0]), -(e[1] - q[1]))), h - .065, 1.0 if i == 0 else .42)
    elif p == 'ballpool':
        box(-w / 2, 0, -f, w / 2, h, -f + .16, 'plaster', (.35, .72, 1.15)); box(-w / 2, 0, f - .16, w / 2, h, f, 'plaster', (.35, .72, 1.15)); [box(u, 0, -f + .16, u + .16, h, f - .16, 'plaster', (.35, .72, 1.15)) for u in (-w / 2, w / 2 - .16)]; flat(-w / 2 + .16, -f + .16, w / 2 - .16, f - .16, h - .22, 'plaster', (.3, .3, .42))
        for i in range(15):
            for k in range(9): u, v_ = -w / 2 + .3 + i * (w - .6) / 14 + R.uniform(-.06, .06), -f + .3 + k * (d - .6) / 8 + R.uniform(-.06, .06); q = .15; lathe([(0, 0), (q * .8, q * .5), (q, q), (q * .72, q * 1.66), (0, q * 1.98)], (u, h - .36 + R.uniform(0, .1), v_), 'plaster', R.choice([RED, YELL, (.3, .6, 1.25), (.45, 1.05, .45), (1.2, .55, .85), (1.25, .7, .25)]), 7)
    elif p == 'till':
        box(-w / 2, 0, -f, w / 2, h - .05, f - .06, 'stripes', (1.0, .38, .36)); box(-w / 2 - .04, h - .05, -f, w / 2 + .04, h, f + .02, 'plaster', WHITE, bottom=True); box(-w / 2, 0, f - .06, w / 2, .1, f - .03, 'plaster', DARK); prop('till-box', x - .7, z, r + 180, h, .72); [lathe([(.07, 0), (.09, .04), (.09, .2), (.05, .25), (.05, .28), (0, .29)], (u, h, .12), 'plaster', c, 10) for u, c in ((.3, (1.3, .6, .8)), (.55, (.5, 1.1, .9)), (.8, YELL), (1.05, (.55, .7, 1.25)))]
    elif p == 'playtable':
        table(w, d, h, 'oak', (1.3, 1.05, .85), (.9, .35, .3)); [flat(-.34 + i * .085, -.34 + k * .085, -.34 + (i + 1) * .085, -.34 + (k + 1) * .085, h + .012, 'plaster', WHITE if (i + k) % 2 else (.35, .2, .16)) for i in range(8) for k in range(8)]; box(-.36, h, -.36, .36, h + .01, .36, 'oak', (.8, .6, .45)); [lathe([(.026, 0), (.03, .01), (.014, .03), (.022, .06), (0, .08)], (-.3 + i * .085, h + .012, (-.3, .3)[i % 2] + (i % 3) * .085 * (1 if i % 2 == 0 else -1)), 'plaster', WHITE if i % 2 else (.2, .14, .14), 7) for i in range(8)]; box(.48, h, -.2, .68, h + .09, .1, 'plaster', (.35, .6, 1.2)); [box(-.66 + k * .07, h, .1 + .05 * (k % 2), -.61 + k * .07, h + .05, .15 + .05 * (k % 2), 'plaster', (WHITE, RED)[k % 2]) for k in range(3)]
    elif p == 'workbench':
        box(-w / 2, h - .08, -f, w / 2, h, f, 'oak', (1.35, 1.1, .88), bottom=True); [box(u - .05, 0, v_ - .05, u + .05, h - .08, v_ + .05, 'oak', (1.1, .9, .72)) for u in (-w / 2 + .1, 0, w / 2 - .1) for v_ in (-f + .1, f - .1)]; box(-w / 2 + .1, .22, -f + .08, w / 2 - .1, .26, f - .08, 'ply', (1.1, 1.0, .88)); box(.4, .45, -f + .1, 1.3, h - .08, f - .04, 'ply', (1.2, 1.02, .85)); [box(.45, .5 + k * .17, f - .045, 1.25, .63 + k * .17, f - .03, 'ply', (1.45, 1.22, 1.0)) for k in range(2)]; prop('vice', x + 1.35, z - .12, r, h, 1.0)
        [box(u, h, v_, u + s_, h + t, v_ + s_, 'plaster', c) for u, v_, s_, t, c in ((-1.4, -.2, .16, .1, RED), (-1.2, .0, .1, .14, YELL), (-.95, -.25, .2, .08, (.35, .6, 1.2)), (-.3, .05, .12, .12, (.45, 1.0, .5)))]; lathe([(.05, 0), (.06, .1), (.05, .11), (0, .11)], (.1, h, -.15), 'metal', (1.0, .4, .35), 10); lathe([(.05, 0), (.06, .1), (.05, .11), (0, .11)], (.26, h, -.2), 'metal', (.35, .6, 1.1), 10); [box(-1.5 + k * .55, .26, -.25, -1.15 + k * .55, .48, .1, 'ply', (1.2, 1.0, .8)) for k in range(4)]
    elif p == 'tools': box(-w / 2, 0, -f, w / 2, h, f - .03, 'ply', (1.15, .98, .8)); prop('toolset', x, z, r, q_y(z), 1.0)
    else: raise SystemExit(f'nobody knows how {p} looks')
q_y = lambda z: 1.25
def bunting(a, b, y, sag=.35, k=12):
    """A line of small flags from wall to wall."""
    pts = [(a[0] + (b[0] - a[0]) * t, y - sag * (1 - (2 * t - 1) ** 2), a[1] + (b[1] - a[1]) * t) for t in np.linspace(0, 1, k + 1)]; C_ = (RED, YELL, (.35, .65, 1.25), (.45, 1.05, .55), (1.2, .55, .85))
    along = np.array([b[0] - a[0], 0, b[1] - a[1]]) / math.hypot(b[0] - a[0], b[1] - a[1]); off = np.array([-along[2], 0, along[0]]) * .012
    for i, (p, q) in enumerate(zip(pts, pts[1:])):
        pipe(p, q, .006, (.9, .9, .9), 'plaster', 3); m = (np.array(p) + np.array(q)) / 2 - np.array([0, .26, 0]); c = tuple(v * 1.05 for v in C_[i % 5]); uvs = [at('plaster', .2, .8), at('plaster', .5, .2), at('plaster', .8, .8)]
        for s_, order in ((1, (p, m, q)), (-1, (q, m, p))): t = [tuple(np.array(v) + off * s_) for v in order]; nrm = np.cross(np.array(t[1]) - np.array(t[0]), np.array(t[2]) - np.array(t[0])); t = t if np.dot(nrm, off * s_) > 0 else t[::-1]; add(t, [(0, 1, 2)], uvs, c, lit=(((0, 0), (.5, 1), (1, 0)), (.3, .26)))
def fairy(a, b, y, k=14, sag=.12):
    """Small coloured lamps on a wire."""
    C_ = ((1.9, .5, .4), (1.9, 1.5, .5), (.5, 1.0, 1.9), (.6, 1.7, .7), (1.8, .7, 1.3)); pts = [(a[0] + (b[0] - a[0]) * t, y - sag * abs(math.sin(t * math.pi * 4)), a[1] + (b[1] - a[1]) * t) for t in np.linspace(0, 1, k + 1)]
    for i, (p, q) in enumerate(zip(pts, pts[1:])): pipe(p, q, .005, (.25, .35, .25), 'plaster', 3); x, y_, z = q; s_ = .028; c = C_[i % 5]; [glow([(x - s_ * u, y_ - .03 - s_, z - s_ * v_), (x + s_ * u, y_ - .03 - s_, z + s_ * v_), (x + s_ * u, y_ - .03 + s_, z + s_ * v_), (x - s_ * u, y_ - .03 + s_, z - s_ * v_)], c, 1. if i % 4 == 3 else 0.) for u, v_ in ((1, 0), (0, 1))]
def about():
    global HERE
    HERE = 'carousel'; flat(18 - 2.9, 11.5 - 2.9, 18 + 2.9, 11.5 + 2.9, .005, 'carpet', (1.1, .35, .4)); [bunting(a, b, 4.9, .55, 16) for a, b in (((11.2, 6.8), (24.8, 6.8)), ((11.2, 16.2), (24.8, 16.2)))]; [fairy(a, b, 3.4, 18) for a, b in (((11.16, 6.8), (11.16, 16.2)), ((24.84, 6.8), (24.84, 16.2)))]
    HERE = 'plush'; bunting((.2, 3.5), (10.8, 3.5), 2.95, .25); HERE = 'dolls'; bunting((25.2, 9.4), (35.8, 9.4), 2.95, .25); fairy((25.3, 14.36), (35.8, 14.36), 2.75, 16); HERE = 'checkout'; fairy((11.3, 22.8), (24.7, 22.8), 2.9, 22); bunting((11.2, 18), (24.8, 18), 2.95, .25); HERE = 'bricks'; fairy((.17, 7.3), (.17, 14.7), 2.7, 12); HERE = 'balls'; bunting((.2, 17.2), (10.8, 17.2), 2.95, .25); HERE = 'trains'; fairy((11.3, .17), (24.8, .17), 2.95, 20)
    HERE = 'workshop'; [prop('box', 35.6, zz + R.uniform(-.08, .08), R.uniform(-20, 110), y, .9) for zz in (16.2, 17.2, 18.2) for y in (.43, .92, 1.41) if R.random() < .8]; HERE = 'dolls'; [prop('chair-small', 27.6 + math.sin(a) * .72, 12.9 + math.cos(a) * .72, math.degrees(a) + 180) for a in ()]
def lights():
    global HERE; W_, C_ = (1, .82, .58), (.72, .86, 1)
    for rm, x, z, y, tone, power, sh, r_ in (('plush', 2.7, 3.9, 2.3, W_, 66, (1.3, .6, .8), .28), ('plush', 8.3, 3.9, 2.3, W_, 66, (1.3, .6, .8), .28), ('trains', 15.6, 3.3, 2.15, W_, 150, (.35, .8, .5), .28), ('trains', 20.4, 3.3, 2.15, W_, 150, (.35, .8, .5), .28), ('bricks', 3, 11.8, 2.5, W_, 90, (1.3, .4, .3), .28), ('bricks', 7.9, 9.4, 2.4, W_, 90, (.4, .6, 1.2), .28),
                                       ('dolls', 27.6, 12.9, 1.95, (1, .74, .6), 90, (.95, .7, 1.3), .28), ('dolls', 33.6, 11.4, 2.3, (1, .74, .6), 95, (.95, .7, 1.3), .28), ('balls', 2.6, 21.2, 2.4, W_, 60, (.3, .75, 1.2), .28), ('balls', 8.1, 17.3, 2.4, W_, 60, YELL, .28), ('checkout', 16.7, 20.6, 2.1, W_, 70, RED, .24), ('checkout', 19.3, 20.6, 2.1, W_, 70, RED, .24), ('checkout', 13.4, 20.2, 2.4, W_, 50, YELL, .24), ('checkout', 22.9, 20.2, 2.4, W_, 50, YELL, .24),
                                       ('boardgames', 28.4, 20.7, 1.95, (1, .8, .55), 110, (.3, .75, .75), .3), ('boardgames', 27.4, 16.8, 2.3, W_, 95, (.3, .75, .75), .26), ('workshop', 32.4, 21.9, 2.1, W_, 120, (.35, .5, .45), .26)): HERE = rm; bulb(x, z, y, tone, power, sh, r_, 'plaster')
    HERE = 'carousel'
    for a in np.arange(8) / 8 * math.tau: lamp('POINT', 18 + math.sin(a) * 1.45, 2.72, 11.5 + math.cos(a) * 1.45, (1, .8, .5), 16, 0, .05)
    for x, z in ((13, 8.4), (23, 8.4), (13, 14.6), (23, 14.6)): bulb(x, z, 3.5, W_, 115, YELL, .34, 'plaster')
    HERE = 'robots'
    for x, z, t in ((28, 2.4, (.5, .75, 1)), (33.2, 2.4, (.8, .55, 1)), (30.6, 5.8, (.5, .9, 1))): spotlight(x, z, 2.95, t, 170, 115)
    for (x0, z0), (x1, z1), t in (((25.15, .17), (35.85, .17), (.4, 1.3, 1.9)), ((35.83, .2), (35.83, 7.3), (1.4, .5, 1.9))): dx, dz = (x1 - x0), (z1 - z0); shine((x0, z0), (x1, z1), 2.98, 3.02, t)
    lamp('POINT', 30.5, 2.75, .6, (.3, .8, 1), 26, 0, .3); lamp('POINT', 35.3, 2.7, 4, (.75, .35, 1), 26, 0, .3)
    for x, z in ((24.1, 21.9), (11.9, 21.9)): lamp('POINT', x, 1.55, z, (1, .6, .9), 10, 0, .1)
    lamp('POINT', 18, 3.4, 27.5, (1, .5, .6), 800, 0, .3); lamp('POINT', 13.5, 3.2, 27, (.5, .7, 1), 500, 0, .3)
LAMPS = [('workshop', 33.4, 17.2, 1.2, 1, (.85, .95, 1), 80, 1), ('balls', 5.3, 19.6, 1.5, 1, (.9, .97, 1), 40, 1), ('robots', 26.6, 6.2, 1.2, 1, (.7, .9, 1), 18, 1), ('boardgames', 26.3, 21.8, 1.2, 0, 0, 0, 0), ('bricks', 5.3, 8.1, 1.5, 1, (.9, .97, 1), 30, 1)]
