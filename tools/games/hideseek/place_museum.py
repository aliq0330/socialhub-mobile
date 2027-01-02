"""Hangisi Sahte (hideseek): the museum at night: its surfaces, colours, what stands still and its lamps. Read by `school.py --place museum` (its names are used here)."""
exec(compile((Path(__file__).parent / 'place_common.py').read_text(), 'place_common.py', 'exec'), globals())
NAMES = ['checker', 'parquet', 'sandfloor', 'rubber', 'stones', 'concrete', 'carpet', 'plaster', 'planks', 'oak', 'ply', 'metal', 'ceiling', 'art1', 'art2', 'art3']
def signs_of(g, x0, y0, w, h, tone, rows=6, seed=2):
    """Lines of small pictures: birds, eyes, water, reeds, suns."""
    r_ = random.Random(seed); s = h / rows
    for j in range(rows):
        x = x0 + 4
        while x < x0 + w - s * .8:
            y, k, q = y0 + j * s + s * .14, r_.randrange(9), s * .72; L = lambda *p, w_=3: g.line([(x + a * q, y + b * q) for a, b in p], fill=tone, width=w_)
            if k == 0: g.ellipse((x + .1 * q, y + .3 * q, x + .9 * q, y + .7 * q), outline=tone, width=3); g.ellipse((x + .38 * q, y + .36 * q, x + .62 * q, y + .62 * q), fill=tone); L((.5, .7), (.42, .98)); L((.7, .66), (.95, .9), (.86, .98))
            elif k == 1: [L(*[(i / 6, .25 + m * .25 + (.1 if i % 2 else 0)) for i in range(7)]) for m in range(3)]
            elif k == 2: g.ellipse((x + .35 * q, y, x + .65 * q, y + .28 * q), fill=tone); g.polygon([(x + .2 * q, y + .3 * q), (x + .8 * q, y + .45 * q), (x + 1.0 * q, y + .8 * q), (x + .3 * q, y + .72 * q)], fill=tone); L((.45, .7), (.42, .98), (.6, .98)); L((.3, .14), (.16, .2))
            elif k == 3: g.ellipse((x + .28 * q, y, x + .72 * q, y + .42 * q), outline=tone, width=3); L((.5, .42), (.5, 1.0), w_=4); L((.2, .55), (.8, .55), w_=4)
            elif k == 4: [L((.2 + i * .2, 1.0), (.2 + i * .2, .15), (.3 + i * .2, .0), (.34 + i * .2, .3), (.2 + i * .2, .45)) for i in range(3)]
            elif k == 5: g.ellipse((x + .18 * q, y + .18 * q, x + .82 * q, y + .82 * q), fill=tone)
            elif k == 6: g.polygon([(x + .5 * q, y), (x + q, y + .95 * q), (x, y + .95 * q)], outline=tone, width=3); L((.25, .6), (.75, .6))
            elif k == 7: L((0, .5), (.2, .3), (.4, .5), (.6, .3), (.8, .5), (1.0, .3)); L((.1, .8), (.9, .8), w_=4)
            else: g.ellipse((x + .36 * q, y, x + .64 * q, y + .26 * q), fill=tone); L((.5, .24), (.5, .62), w_=7); L((.5, .35), (.85, .5)); L((.5, .6), (.3, 1.0)); L((.5, .6), (.72, 1.0))
            x += s * (.95 + r_.random() * .12)
        g.line((x0, y0 + (j + 1) * s, x0 + w, y0 + (j + 1) * s), fill=tone, width=1)
def tiles():
    tex, arr, img, grey, toned = tools_(); rg = np.random.default_rng(5)
    P = dict(checker=toned('floor_tiles_06', 1.12, .2), parquet=toned('herringbone_parquet', 1.02), sandfloor=toned('marble_01', .95), rubber=grey('rubber_tiles', .55, 1.2), stones=toned('sandstone_blocks_05', 1.0, .35), concrete=grey('concrete_floor_worn_001', .5, 1.3), carpet=grey('velour_velvet', .62, 1.6), plaster=grey('painted_plaster_wall', .78, .8), planks=toned('wood_floor', 1.0), oak=toned('wood_table_worn', 1., .5), ply=tex('plywood'), metal=grey('blue_metal_plate', .62, .6))
    im = Image.new('RGB', (n, n), '#c9c4b8'); g = ImageDraw.Draw(im)
    for i in range(2):
        for j in range(2):
            x, y = i * 256, j * 256; g.rectangle((x, y, x + 255, y + 255), fill='#d6d1c5'); [g.rectangle((x + 22 + k * 7, y + 22 + k * 7, x + 233 - k * 7, y + 233 - k * 7), fill=c) for k, c in enumerate(('#a8a294', '#e4dfd2', '#bab4a6', '#cdc8bb'))]; g.line((x + 50, y + 205, x + 205, y + 205), fill='#eeeadf', width=3)
    P['ceiling'] = im
    # four paintings: the tower over the evening sea, balloons in the morning, tulips, a boat under the moon
    im = Image.new('RGB', (n, n)); a = shade('#3a3f78', '#f2a35e', 256, 160, '#d9697a'); q = Image.new('RGB', (256, 256)); q.paste(a, (0, 0)); q.paste(shade('#e0905c', '#2c3a66', 256, 96, '#8a5a7c'), (0, 160)); g = ImageDraw.Draw(q); g.ellipse((150, 104, 196, 150), fill='#ffe2a0'); [g.line((173 - w_, 166 + k * 11, 173 + w_, 166 + k * 11), fill='#ffd489', width=4) for k, w_ in enumerate((30, 22, 26, 14, 18, 9))]
    g.polygon([(0, 160), (0, 132), (20, 128), (34, 134), (60, 120), (96, 126), (110, 140), (256, 150), (256, 160)], fill='#2a2548'); g.rectangle((56, 62, 84, 130), fill='#2a2548'); g.polygon([(52, 64), (88, 64), (70, 26)], fill='#2a2548'); g.rectangle((52, 62, 88, 68), fill='#3d3460'); g.line((70, 26, 70, 16), fill='#2a2548', width=2); [g.rectangle((60 + k * 8, 76, 63 + k * 8, 84), fill='#ffd489') for k in range(3)]; g.polygon([(190, 196), (236, 196), (226, 208), (200, 208)], fill='#1c1a34'); g.polygon([(212, 194), (212, 158), (234, 190)], fill='#f6e0c0'); im.paste(painted(q, 5, 1), (0, 0))
    q = shade('#9fc8e0', '#f7dcae', 256, 256, '#dbe3d8'); g = ImageDraw.Draw(q)
    for k, c in enumerate(('#c9a27a', '#b27f5a', '#8d5b42')): g.polygon([(0, 256), (0, 190 + k * 20)] + [(x, 190 + k * 20 - abs(math.sin(x * .045 + k * 1.7)) * 34) for x in range(0, 262, 6)] + [(256, 256)], fill=c)
    for x, y, r_, c, c2 in ((74, 78, 38, '#d8413a', '#f3c64a'), (176, 56, 26, '#2f6fb0', '#f4efe2'), (206, 134, 18, '#e78a35', '#7a3a6a'), (128, 140, 14, '#3f9a66', '#f4efe2'), (26, 148, 11, '#a04a8a', '#f3c64a')):
        g.ellipse((x - r_, y - r_, x + r_, y + r_), fill=c); g.polygon([(x - r_ * .86, y + r_ * .5), (x + r_ * .86, y + r_ * .5), (x + r_ * .2, y + r_ * 1.45), (x - r_ * .2, y + r_ * 1.45)], fill=c); g.ellipse((x - r_ * .36, y - r_, x + r_ * .36, y + r_ * 1.1), fill=c2); g.rectangle((x - r_ * .18, y + r_ * 1.6, x + r_ * .18, y + r_ * 1.9), fill='#5a3a26')
    im.paste(painted(q, 5, 2), (256, 0))
    q = shade('#5a3b2c', '#2a1a18', 256, 256, '#7a5238'); g = ImageDraw.Draw(q); g.rectangle((0, 206, 256, 256), fill='#8a5a34'); g.ellipse((96, 150, 160, 224), fill='#3f78a8'); g.rectangle((108, 138, 148, 158), fill='#3f78a8'); [g.arc((100, 158 + k * 14, 156, 176 + k * 14), 10, 170, fill='#e8ddc4', width=3) for k in range(3)]
    for x, y, c in ((128, 52, '#e04838'), (88, 74, '#f2b53c'), (168, 70, '#d85a8a'), (60, 108, '#e9e0cc'), (196, 104, '#c23a3a'), (108, 96, '#f08a40'), (150, 98, '#8a4a9a')): g.line((x, y + 20, 128 + (x - 128) * .18, 146), fill='#4a7a44', width=4); g.polygon([(x - 17, y - 14), (x - 7, y - 4), (x, y - 20), (x + 7, y - 4), (x + 17, y - 14), (x + 15, y + 12), (x, y + 24), (x - 15, y + 12)], fill=c); g.line((x, y - 12, x, y + 18), fill='#00000022', width=1)
    im.paste(painted(q, 5, 3), (0, 256)); q = shade('#0f1a40', '#3f6f9a', 256, 256, '#1f3a70'); g = ImageDraw.Draw(q); [g.ellipse((x, y, x + 3, y + 3), fill='#e8eeff') for x, y in [(R.randrange(256), R.randrange(120)) for _ in range(46)]]; g.ellipse((150, 26, 208, 84), fill='#f6efd0'); g.ellipse((138, 20, 190, 72), fill='#16244f'); g.rectangle((0, 168, 256, 256), fill='#16305c')
    [g.line((178 - w_, 172 + k * 9, 178 + w_, 172 + k * 9), fill='#cfe0e8', width=3) for k, w_ in enumerate((10, 18, 12, 24, 16, 28, 12, 20, 9))]; g.polygon([(0, 168), (0, 138), (52, 110), (96, 140), (140, 168)], fill='#0c1630'); g.polygon([(70, 196), (134, 196), (120, 212), (82, 212)], fill='#5a2f22'); g.polygon([(100, 192), (100, 126), (136, 186)], fill='#e6e0cc'); g.polygon([(96, 192), (96, 138), (70, 186)], fill='#c8c0a8'); im.paste(painted(q, 5, 4), (256, 256)); P['art1'] = im
    # above: signs on sandstone; below: the map of the world
    im = Image.new('RGB', (n, n)); st = toned('sandstone_cracks' if (B / 'ph/textures/sandstone_cracks.jpg').exists() else 'painted_plaster_wall', (1.0, .84, .6)).resize((n, 256)); im.paste(st, (0, 0)); g = ImageDraw.Draw(im); g.rectangle((0, 0, n - 1, 255), outline='#6a4a26', width=6); signs_of(g, 10, 30, n - 20, 196, '#7a3a1c'); [g.rectangle((x, y, x + 15, y + 12), fill=('#1f6a80', '#b8862c', '#8a2c1c')[(x // 16) % 3]) for x in range(8, n - 8, 16) for y in (10, 233)]
    wm = Image.open(B / 'world.png').resize((n - 16, 240), Image.LANCZOS); im.paste('#e6dcc0', (0, 256, n, n)); im.paste(Image.blend(wm, Image.new('RGB', wm.size, '#c9a66a'), .28), (8, 264)); g.rectangle((0, 256, n - 1, n - 1), outline='#4a3320', width=5); [g.line([(x, 266), (x + 200, 504)], fill='#8a6a40', width=1) for x in range(20, n - 210, 80)]; star(g, 70, 440, 30, '#8a2c1c', .3); P['art2'] = im
    # a frieze of dancers; two banners; the automat; four leaflets
    im = Image.new('RGB', (n, n), '#d8d2c0'); g = ImageDraw.Draw(im); g.rectangle((0, 0, n, 127), fill='#a8492c'); [g.rectangle((x, y, x + 11, y + 11), fill='#16120f') for x in range(0, n, 24) for y in (2, 114)]; [g.rectangle((x + 12, y + 4, x + 23, y + 8), fill='#16120f') for x in range(0, n, 24) for y in (2, 114)]
    for i in range(8):
        x = 22 + i * 62; k = 1 if i % 2 else -1; c = '#16120f'; g.ellipse((x + 8, 20, x + 26, 40), fill=c); g.polygon([(x + 6, 42), (x + 28, 42), (x + 24, 72), (x + 34, 92), (x + 2, 92), (x + 10, 72)], fill=c); g.line([(x + 17, 46), (x + 17 + k * 22, 56), (x + 17 + k * 30, 34)], fill=c, width=5); g.line([(x + 17, 46), (x + 17 - k * 20, 62)], fill=c, width=5); g.line([(x + 12, 90), (x + 8 - k * 4, 108)], fill=c, width=5); g.line([(x + 22, 90), (x + 30 + k * 4, 108)], fill=c, width=5); g.line((x + 10, 60, x + 26, 60), fill='#a8492c', width=2)
    for i, (bg, ink) in enumerate((('#14202e', '#e9c26a'), ('#5a1420', '#f0e6d0'))):
        x0 = i * 128; g.rectangle((x0, 128, x0 + 127, 511), fill=bg); g.rectangle((x0 + 7, 136, x0 + 120, 503), outline=ink, width=3)
        if i == 0: g.ellipse((x0 + 28, 176, x0 + 96, 236), fill=ink); g.polygon([(x0 + 60, 200), (x0 + 118, 206), (x0 + 112, 230), (x0 + 66, 234)], fill=ink); g.ellipse((x0 + 50, 190, x0 + 64, 204), fill=bg); [g.polygon([(x0 + 70 + k * 7, 228), (x0 + 77 + k * 7, 228), (x0 + 73 + k * 7, 240)], fill=ink) for k in range(6)]; [g.line((x0 + 64 - k * 1.5, 250 + k * 20, x0 + 30 + k * 2, 270 + k * 20), fill=ink, width=5) for k in range(6)]; [g.line((x0 + 64 - k * 1.5, 250 + k * 20, x0 + 98 - k * 2, 270 + k * 20), fill=ink, width=5) for k in range(6)]; g.line((x0 + 64, 240, x0 + 56, 384), fill=ink, width=8)
        else: star(g, x0 + 64, 210, 38, ink); g.polygon([(x0 + 24, 380), (x0 + 24, 300), (x0 + 64, 266), (x0 + 104, 300), (x0 + 104, 380)], fill=ink); [g.rectangle((x0 + 34 + k * 17, 312, x0 + 42 + k * 17, 372), fill=bg) for k in range(4)]
        [g.line((x0 + 26 + 6 * k, 420 + k * 22, x0 + 102 - 6 * k, 420 + k * 22), fill=ink, width=7 - k) for k in range(3)]
    x0 = 256; g.rectangle((x0, 128, x0 + 207, 383), fill='#1d4a66'); g.rectangle((x0 + 10, 142, x0 + 146, 314), fill='#0d1418'); g.rectangle((x0 + 156, 188, x0 + 196, 258), fill='#1c1c1f'); g.rectangle((x0 + 20, 332, x0 + 140, 368), fill='#141416'); g.rectangle((x0 + 162, 194, x0 + 190, 212), fill='#69c4a0')
    for r_ in range(5):
        for c in range(6): g.rectangle((x0 + 16 + c * 22, 150 + r_ * 33, x0 + 32 + c * 22, 174 + r_ * 33), fill=R.choice(['#d9b13a', '#c4462f', '#3f8fbf', '#5fa84a', '#d8d2c4', '#8a4fa0', '#e07a2e'])); g.rectangle((x0 + 18 + c * 22, 158 + r_ * 33, x0 + 30 + c * 22, 164 + r_ * 33), fill='#f2efe6')
        g.line((x0 + 10, 177 + r_ * 33, x0 + 146, 177 + r_ * 33), fill='#59636a', width=2)
    for i, (bg, a_, b_) in enumerate((('#1f3a5a', '#e9c26a', '#f0e6d0'), ('#e6d6b2', '#a8492c', '#2a2018'), ('#5a1420', '#e9c26a', '#f0e6d0'), ('#23483c', '#d8c690', '#f0e6d0'))): x, y = 256 + i * 64, 384; g.rectangle((x, y, x + 63, y + 127), fill=bg); (g.polygon([(x + 8, y + 62), (x + 32, y + 16), (x + 56, y + 62)], fill=a_) if i % 2 == 0 else g.ellipse((x + 12, y + 14, x + 52, y + 56), fill=a_)); [g.line((x + 10, y + 78 + k * 11, x + 54 - k * 8, y + 78 + k * 11), fill=b_, width=4) for k in range(4)]
    x0 = 464; g.rectangle((x0, 128, 511, 383), fill='#0e1a20'); [g.rectangle((x0 + 4, 134 + k * 31, x0 + 43, 158 + k * 31), fill='#12343a') for k in range(8)]; [g.line((x0 + 8, 140 + k * 31 + j * 5, x0 + 8 + R.randint(8, 30), 140 + k * 31 + j * 5), fill=('#69e0a8', '#f0c04a', '#74bdea')[k % 3], width=2) for k in range(8) for j in range(3)]; P['art3'] = im
    sheet_of(P)
ART = [('art1', .5 * (i % 2) + .004, .5 * (i // 2) + .004, .5 * (i % 2) + .496, .5 * (i // 2) + .496) for i in range(4)]; GLYPH, MAP = ('art2', 0, 0, 1, .5), ('art2', 0, .5, 1, 1); FRIEZE, BANNER1, BANNER2, VEND, SCREEN = ('art3', 0, 0, 1, .25), ('art3', 0, .25, .25, 1), ('art3', .25, .25, .5, 1), ('art3', .5, .25, .906, .75), ('art3', .906, .25, 1, .75); LEAF = [('art3', .5 + .125 * i, .75, .625 + .125 * i, 1) for i in range(4)]
LOOK = {  # floor and its tint, lower wall, its tint, how high, upper wall and its tint
    'egypt': ('sandfloor', (1.0, .84, .62), 'stones', (1.15, .92, .62), 1.0, 'plaster', (1.05, .74, .36)), 'antique': ('sandfloor', (1.15, 1.12, 1.08), 'plaster', (.36, .16, .14), 1.0, 'plaster', (.86, .3, .2)),
    'gallery': ('parquet', (1.25, 1.05, .86), 'oak', (1.15, .92, .72), .9, 'carpet', (.28, .66, .56)), 'ships': ('planks', (.9, .8, .72), 'oak', (1.15, .95, .78), 1.05, 'plaster', (.28, .5, .74)),
    'dinohall': ('checker', (1.15, 1.13, 1.1), 'stones', (1.15, 1.08, .98), 2.4, 'plaster', (.34, .6, .62)), 'foyer': ('checker', (1.1, 1.05, 1.0), 'oak', (1.2, .95, .75), 1.1, 'plaster', (.98, .88, .72)),
    'space': ('rubber', (.5, .62, .95), 'metal', (.42, .5, .72), 1.0, 'plaster', (.16, .2, .42)), 'armoury': ('sandfloor', (.62, .62, .68), 'stones', (.88, .86, .84), 3.2, 'stones', (.88, .86, .84)),
    'depot': ('concrete', (1.15, 1.12, 1.08), 'plaster', (.6, .64, .62), 1.3, 'plaster', (.95, .93, .86)), 'giftshop': ('parquet', (1.35, 1.22, 1.05), 'ply', (1.05, .98, .88), 1.0, 'plaster', (.5, .92, .86))}
ROOF = {k: ('ceiling', c) for k, c in dict(egypt=(.95, .78, .52), antique=(1, .95, .85), gallery=(.95, .93, .88), ships=(.6, .7, .8), dinohall=(1.05, .98, .85), foyer=(1, .95, .85), armoury=(.7, .62, .52), giftshop=(1.05, 1.05, 1.0)).items()} | dict(space=('plaster', (.1, .13, .3)), depot=('concrete', (.95, .95, .98)))
SIGNS = ((18, 17.13, 0), (18, 16.87, 180), (18, 22.83, 180), (27.2, 15.63, 0), (11.87, 4.1, -90), (24.13, 4.1, 90))
SKY, MOONLIGHT, MOON = 1.0, 8.5, (.25, -1.0, -.9)
GOLD, BRASS = (1.6, 1.12, .42), (1.35, .95, .45)
def crown(h, a, tint, w=.05):
    """The edge where a wall meets the ceiling, on all sides of the room."""
    q = next(r_ for r_ in ROOMS if r_['id'] == HERE); x0, z0, x1, z1 = q['x0'] + .12, q['z0'] + .12, q['x1'] - .12, q['z1'] - .12
    for p in ((x0, z0, x1, z0 + a), (x0, z1 - a, x1, z1), (x0, z0 + a, x0 + a, z1 - a), (x1 - a, z0 + a, x1, z1 - a)): box(p[0], h - w, p[1], p[2], h, p[3], 'plaster', tint, bottom=True)
def sword(x, y, z, a, s=1., tint=(1.2, 1.25, 1.3)):
    c, k = math.cos(a), math.sin(a); q = lambda t, o=0.: (x + c * t * s - k * o * s, y, z + k * t * s + c * o * s); pipe(q(-.5), q(.34), .016 * s, tint, seg=4); pipe(q(.34, -.1), q(.34, .1), .014 * s, GOLD, seg=4); pipe(q(.34), q(.5), .014 * s, (.5, .3, .2), 'oak', 5)
def own(p, x, z, w, d, h, r):
    f = d / 2
    if p == 'obelisk': box(-w / 2, 0, -f, w / 2, .3, f, 'stones', (1.0, .8, .55)); box(-w / 2 + .06, .3, -f + .06, w / 2 - .06, .36, f - .06, 'plaster', (.6, .45, .28)); b_ = .22; [(picture((u0, v0), (u1, v1), .36, 2.3, ('art2', .03 + .2 * i, .06, .15 + .2 * i, .46), (1.1, 1.0, .9))) for i, (u0, v0, u1, v1) in enumerate(((-b_, b_, b_, b_), (b_, b_, b_, -b_), (b_, -b_, -b_, -b_), (-b_, -b_, -b_, b_)))]; [add([(u0, 2.3, v0), (u1, 2.3, v1), (0, h - .02, 0), (0, h - .02, 0)], [(0, 1, 2)], [at('metal', .2, .2), at('metal', .8, .2), at('metal', .5, .8), at('metal', .5, .8)], GOLD) for u0, v0, u1, v1 in ((-b_, b_, b_, b_), (b_, b_, b_, -b_), (b_, -b_, -b_, -b_), (-b_, -b_, -b_, b_))]
    elif p == 'glyphs': picture((-w / 2, f), (w / 2, f), 0, h, GLYPH, (1.15, 1.05, .95)); frame(w + .08, h + .08, f, .09, (1.0, .78, .5), 'stones')
    elif p in ('case-gold', 'case-stone', 'case-swords'):
        case(w, d, h, .78, ('plaster', (.13, .14, .17)), BRASS)
        if p == 'case-gold': prop('goblets', x, z + (.38 if r % 180 else 0), r + 20, .8, .85); prop('pot', x, z - (.38 if r % 180 else 0), 30, .8, .9); [lathe([(0, 0), (.035, .0), (.045, .03), (.03, .06), (0, .07)], (u, .8, .22), 'metal', c, 8) for u, c in ((-.1, GOLD), (.06, (.3, .9, 1.1)), (.2, GOLD), (-.26, (1.3, .3, .25)))]
        elif p == 'case-stone':
            for i, u in enumerate((-.5, -.18, .16, .48)): k = (.12, .09, .13, .08)[i]; box(u - .1, .8, -.1, u + .1, .83, .1, 'plaster', (.9, .9, .9)); lathe([(0, 0), (k * .8, .02), (k, k * .5), (k * .7, k * 1.1), (k * .25, k * 1.35), (0, k * 1.3)], (u, .83, 0), 'stones', ((.5, .5, .55), (.75, .45, .3), (.4, .45, .4), (1.1, 1.05, .9))[i], 6)
        else: [sword(-.1 + .1 * i, .84 + .0 * i, -.3 + .2 * i, .08 * (i - 1.5), 1.7) for i in range(4)]
    elif p == 'column':
        T_ = (1.15, 1.1, 1.0); box(-w / 2, 0, -f, w / 2, .12, f, 'plaster', T_); v, uv, fc, lt = [], [], [], []; m = 32
        for i in range(m + 1):
            a = i / m * math.tau
            for j, (r_, y) in enumerate(((.3, .12), (.3, .16), (.265, .2), (.245, 1.2), (.215, 2.72), (.25, 2.76))): q = r_ * (1 if i % 2 == 0 or j in (0, 1, 5) else .9); v.append((math.sin(a) * q, y, math.cos(a) * q)); uv.append(at('plaster', .1 + .8 * abs(i / m * 4 % 2 - 1), .05 + .9 * j / 5)); lt.append((i / m, j / 5))
        [fc.append((i * 6 + j, (i + 1) * 6 + j, (i + 1) * 6 + j + 1, i * 6 + j + 1)) for i in range(m) for j in range(5)]; add(v, fc, uv, T_, False, lit=(lt, (1.5, 2.6))); lathe([(.24, 2.76), (.33, 2.9), (.33, 2.95)], (0, 0, 0), 'plaster', T_, 20); box(-.36, 2.95, -.36, .36, h, .36, 'plaster', T_, bottom=True)
    elif p == 'horse': box(-w / 2, 0, -f, w / 2, .5, f, 'sandfloor', (1.05, 1.02, .98)); box(-w / 2 - .04, .5, -f - .04, w / 2 + .04, .58, f + .04, 'plaster', (.95, .9, .82), bottom=True); box(-w / 2 - .03, 0, -f - .03, w / 2 + .03, .1, f + .03, 'plaster', (.7, .66, .6)); prop('steed', x, z, r + 90, .58, 1.0)
    elif p == 'relief': picture((-w / 2, f), (w / 2, f), 0, h, FRIEZE if w > 3 else ('art3', .02, .01, .62, .24), (1.1, 1.05, 1.0)); frame(w + .1, h + .1, f, .08, (1.0, .92, .8), 'plaster')
    elif p == 'bench': box(-w / 2, h - .09, -f, w / 2, h, f, 'carpet', (.75, .2, .18), bottom=True); [box(u - .05, 0, -f + .05, u + .05, h - .09, f - .05, 'oak', (.9, .7, .55)) for u in (-w / 2 + .2, w / 2 - .2)]
    elif p == 'panel': box(-w / 2, 0, -f, w / 2, h, f, 'carpet', (.28, .66, .56)); box(-w / 2 - .02, 0, -f - .02, w / 2 + .02, .12, f + .02, 'oak', (.9, .7, .55)); box(-w / 2 - .02, h - .06, -f - .02, w / 2 + .02, h, f + .02, 'oak', (.9, .7, .55), bottom=True)
    elif p == 'painting': i = int(x * 3 + z * 2) % 4; picture((-w / 2 + .06, f), (w / 2 - .06, f), .06, h - .06, ART[i] if w < 1.9 else (ART[i][0], ART[i][1], ART[i][2] + .06, ART[i][3], ART[i][4] - .1), (1.2, 1.18, 1.15)); frame(w, h, f); side((w / 2 + .05, f - .02), (w / 2 + .19, f - .02), .3, .4, 'plaster', (1.15, 1.12, 1.05)); pipe((-.25, h + .1, f + .16), (.25, h + .1, f + .16), .018, BRASS); pipe((0, h + .1, f + .16), (0, h + .04, f - .02), .01, BRASS, seg=4); glow([(-.23, h + .078, f + .17), (.23, h + .078, f + .17), (.23, h + .078, f + .15), (-.23, h + .078, f + .15)], (1.9, 1.5, .9))
    elif p == 'shipcase': case(w, d, h, .7, ('oak', (1.0, .78, .6)), BRASS); [shape_wave(u) for u in ()]; prop('ship', x, z, r + 90, .7, .72)
    elif p == 'worldmap': picture((-w / 2, f), (w / 2, f), 0, h, MAP, (1.1, 1.05, .98)); frame(w + .1, h + .1, f, .08, (1.3, 1.0, .75), 'oak')
    elif p == 'buoys': box(-w / 2, .1, -f, w / 2, .18, f - .04, 'oak', (1.2, .95, .75)); [prop('lifebuoy', x + .05, z + u, 90, 1.3, .85) for u in (-.5, .5)]; lathe([(.07, 0), (.1, .08), (.1, .2), (.07, .28), (0, .29)], (0, .2, .02), 'metal', BRASS, 10)
    elif p == 'hallpillar': T_ = (1.05, 1.0, .9); box(-w / 2 - .08, 0, -f - .08, w / 2 + .08, .35, f + .08, 'stones', (.95, .9, .82)); box(-w / 2, .35, -f, w / 2, h - .4, f, 'stones', T_); box(-w / 2 - .06, h - .5, -f - .06, w / 2 + .06, h - .4, f + .06, 'plaster', T_, bottom=True); box(-w / 2 - .12, h - .4, -f - .12, w / 2 + .12, h, f + .12, 'plaster', T_, bottom=True)
    elif p == 'pillar': box(-w / 2, 0, -f, w / 2, 1.1, f, 'oak', (1.2, .95, .75)); box(-w / 2, 1.1, -f, w / 2, h, f, 'plaster', (.98, .88, .72)); box(-w / 2 - .02, 0, -f - .02, w / 2 + .02, .12, f + .02, 'plaster', DARK); box(-w / 2 - .05, h - .18, -f - .05, w / 2 + .05, h, f + .05, 'plaster', (1.05, .98, .85), bottom=True)
    elif p == 'banner': pipe((-w / 2 - .08, h, 0), (w / 2 + .08, h, 0), .022, BRASS); picture((-w / 2, f), (w / 2, f), 0, h, BANNER1 if w > 1.2 or z > 14 else BANNER2, (1.25, 1.2, 1.15)); picture((w / 2, f - .03), (-w / 2, f - .03), 0, h, BANNER1 if w > 1.2 or z > 14 else BANNER2, (.6, .58, .55))
    elif p == 'desk-front':
        box(-w / 2, 0, -f, w / 2, h - .05, f - .06, 'oak', (1.25, .95, .72)); box(-w / 2 - .04, h - .05, -f, w / 2 + .04, h, f + .02, 'sandfloor', (1.15, 1.12, 1.08), bottom=True); [side((u, f - .055), (u + w / 5 - .08, f - .055), .16, h - .16, 'oak', (1.55, 1.2, .92)) for u in [-w / 2 + .04 + i * w / 5 for i in range(5)]]; box(-w / 2, 0, f - .06, w / 2, .1, f - .03, 'plaster', DARK); prop('telescreen', x + .8, z, r + 180, h, .8); box(-.9, h, -.1, -.5, h + .22, .0, 'plaster', (.2, .3, .4)); [picture((-.88 + i * .1, .005), (-.8 + i * .1, .005), h + .03, h + .19, LEAF[i], (1.1, 1.1, 1.1)) for i in range(4)]
        lathe([(.07, 0), (.07, .02), (.05, .07), (.012, .1), (.012, .13), (0, .13)], (.25, h, .2), 'metal', GOLD, 12)
    elif p == 'leaflets': box(-w / 2, 0, -f, w / 2, h, -f + .06, 'oak', (1.25, .95, .72)); [(box(-w / 2, .25 + i * .42, -f + .06 + .0, w / 2, .3 + i * .42, f - i * .09, 'oak', (1.35, 1.05, .8), bottom=True), [picture((-w / 2 + .05 + k * (w - .1) / 6, f - .1 - i * .09), (-w / 2 + .03 + (k + 1) * (w - .1) / 6, f - .1 - i * .09), .3 + i * .42, .62 + i * .42, LEAF[(i + k) % 4], (1.15, 1.12, 1.08)) for k in range(6) if (i * 5 + k) % 7]) for i in range(3)]; box(-w / 2, 0, -f, w / 2, .08, f, 'plaster', DARK)
    elif p == 'vending': box(-w / 2, .05, -f, w / 2, h, f - .01, 'metal', (.25, .5, .66)); picture((-w / 2, f), (w / 2, f), .05, h, VEND, (1.1, 1.1, 1.1)); shine((-w / 2 + .06, f + .006), (w / 2 - .32, f + .006), h - .14, h - .1, (.9, 1.3, 1.6)); shine((w / 2 - .22, f + .006), (w / 2 - .08, f + .006), 1.32, 1.4, (.3, 1.4, .8))
    elif p == 'console':
        box(-w / 2, 0, -f, w / 2, .8, f - .1, 'metal', (.62, .68, .85)); add([(-w / 2, .8, f), (w / 2, .8, f), (w / 2, h, -f + .15), (-w / 2, h, -f + .15)], [(0, 1, 2, 3)], [at('metal', u, v_) for u, v_ in ((0, 0), (1, 0), (1, .6), (0, .6))], (.4, .45, .6)); box(-w / 2, .7, f - .1, w / 2, .8, f, 'metal', (.5, .55, .72), bottom=True); box(-w / 2, .8, -f, w / 2, h, -f + .15, 'metal', (.5, .55, .72))
        for i in range(8):
            u = -w / 2 + .12 + i * .41; q = lambda a, t: (u + a, .8 + (h - .8) * t + .006, f - (d - .15) * t + .004); c = ((.25, 1.2, .8), (1.3, .8, .2), (.3, .8, 1.5), (1.4, .25, .25))[i % 4]; glow([q(0, .45), q(.3, .45), q(.3, .9), q(0, .9)], tuple(v_ * .5 for v_ in c)); [glow([q(.02 + k * .08, .12), q(.07 + k * .08, .12), q(.07 + k * .08, .3), q(.02 + k * .08, .3)], ((1.3, .3, .2), (.3, 1.3, .5), (1.2, 1.0, .3), (.3, .7, 1.4))[(i + k) % 4], 1. if (i + k) % 5 == 0 else 0.) for k in range(4)]
    elif p == 'shields':
        for i in range(5): u = -w / 2 + .3 + i * (w - .6) / 4; s_ = math.radians(r); (prop('shield', x + math.cos(s_) * u + math.sin(s_) * .02, z - math.sin(s_) * u + math.cos(s_) * .02, r, 1.18, 1.0) if i % 2 == 0 else prop('bullhead' if i == 1 else 'lion', x + math.cos(s_) * u + math.sin(s_) * .12, z - math.sin(s_) * u + math.cos(s_) * .12, r, 1.55, 1.1))
        [pipe((-w / 2 + .62 + i * 1.5 - .0, .0 + .05, .0), (-w / 2 + 1.32 + i * 1.5, 1.05, .0), .016, (1.2, 1.25, 1.3), seg=4) for i in range(0)]
    elif p == 'bigcrate':
        box(-w / 2 + .03, .03, -f + .03, w / 2 - .03, h - .03, f - .03, 'ply', (1.05, .92, .75))
        for t in range(4):
            with Turn(0, 0, t * 90): [box(u0, v0, f - .032, u1, v1, f, 'ply', (1.3, 1.12, .9), bottom=True, back=False) for u0, v0, u1, v1 in ((-w / 2, 0, w / 2, .12), (-w / 2, h - .12, w / 2, h), (-w / 2, .12, -w / 2 + .12, h - .12), (w / 2 - .12, .12, w / 2, h - .12), (-.06, .12, .06, h - .12))]
    elif p == 'low-shelf':
        box(-w / 2, 0, -f, w / 2, h, -f + .03, 'ply', (1.1, 1.0, .9)); [box(-w / 2 + i * w / 4 - .02, 0, -f, -w / 2 + i * w / 4 + .02, h, f, 'ply', (1.2, 1.08, .95)) for i in range(5)]; [box(-w / 2, yy, -f, w / 2, yy + .03, f, 'ply', (1.2, 1.08, .95), bottom=True) for yy in (.04, .46, h - .03)]
        for i in range(4): u = -w / 2 + (i + .5) * w / 4; lathe([(.06, 0), (.09, .08), (.05, .2), (.06, .26), (0, .24)], (u - .1, .49, 0), 'plaster', ((.9, .35, .25), (.25, .5, .9), (1.1, .8, .3), (.3, .8, .6))[i], 10); box(u + .05, .49, -.1, u + .2, .72, .1, 'plaster', ((.3, .8, .7), (1.1, .9, .4), (.9, .4, .5), (.4, .5, .9))[i]); picture((u - .22, f - .1), (u + .22, f - .1), .08, .4, LEAF[i], (1.1, 1.1, 1.05)); box(u - .14, h, -.12, u + .1, h + .16, .1, 'plaster', ((1.1, .8, .3), (.9, .35, .25), (.3, .8, .7), (.5, .4, .8))[i])
    elif p == 'counter': box(-w / 2, 0, -f, w / 2, h - .05, f - .05, 'ply', (1.15, 1.05, .92)); box(-w / 2 - .03, h - .05, -f, w / 2 + .03, h, f + .02, 'plaster', (1.1, 1.1, 1.05), bottom=True); box(-w / 2, 0, f - .05, w / 2, .1, f - .03, 'plaster', DARK); prop('telescreen', x + .4, z, r + 180, h, .8); [picture((-w / 2 + .1 + i * .46, f - .045), (-w / 2 + .5 + i * .46, f - .045), .2, .85, LEAF[i], (1.1, 1.1, 1.05)) for i in range(4)]
    else: raise SystemExit(f'nobody knows how {p} looks')
def about():
    global HERE
    for HERE, tint in (('egypt', (1.0, .72, .38)), ('antique', (1.1, 1.05, .95)), ('gallery', (1.1, 1.0, .85)), ('ships', (.9, .8, .65)), ('foyer', (1.1, 1.0, .85)), ('dinohall', (1.1, 1.02, .88))): crown(high(HERE), .12, tint, .1)
    HERE = 'dinohall'; box(-3.9 + 18, 0, 12.1 - 1.35, 3.9 + 18, .38, 12.1 + 1.35, 'stones', (.75, .68, .58), top=('concrete', (1.0, .82, .6))); [box(17.88 + k, 3.55, 7.65, 18.12 + k, 3.6, 7.68, 'metal', BRASS) for k in ()]
    # a gallery all round the hall: beams under the high ceiling
    [box(12.1, 5.2, z - .12, 23.9, 5.55, z + .12, 'oak', (.95, .75, .58), bottom=True) for z in (9.1, 12.1, 15.4)]
    HERE = 'egypt'; flat(5.1, 1.0, 6.9, 2.6, .006, 'carpet', (.75, .2, .14)) ; HERE = 'foyer'; flat(16.2, 17.2, 19.8, 20.3, .006, 'carpet', (.7, .14, .14)); HERE = 'gallery'; HERE = 'armoury'; flat(31.6, 11.1, 34.8, 12.3, .006, 'carpet', (.7, .14, .14)); HERE = 'space'
    for i in range(70):  # stars on the dark walls and the ceiling of the room about space
        x, z = R.uniform(24.3, 35.7), R.uniform(.3, 7.7); s_ = R.uniform(.008, .022); glow([(x - s_, 3.096, z - s_), (x + s_, 3.096, z - s_), (x + s_, 3.096, z + s_), (x - s_, 3.096, z + s_)], R.choice([(1.2, 1.4, 1.8), (1.6, 1.4, 1.0), (1.0, 1.2, 1.8)]))
    for i in range(40): x = R.uniform(24.3, 35.7); y = R.uniform(1.2, 2.9); s_ = R.uniform(.007, .018); shine((x + s_, 7.895), (x - s_, 7.895), y, y + 2 * s_, (1.2, 1.4, 1.8)) if not (25.9 < x < 27.9 or 32.5 < x < 34.5) else None
    HERE = 'depot'; [prop('box', 24.75 + i + R.uniform(-.1, .1), 22.6, R.uniform(-20, 110), y, R.uniform(.8, .98)) for i in range(4) for j, y in enumerate((.43, .92, 1.41)) if (i * 3 + j) % 4 != 1]
    for l, a_, b_, y_ in (): pass
def flame(x, z, y=1.0):
    for k in range(3):
        a = k * 1.05; c, s_ = math.cos(a), math.sin(a); q = lambda w, h: (x + c * w, y + h, z + s_ * w); hot, mid, tip = (2.0, 1.55, .75), (2.0, 1.0, .25), (1.5, .35, .06)
        for (w0, h0, t0), (w1, h1, t1) in (((.07, -.06, hot), (.15, .08, mid)), ((.15, .08, mid), (.09, .24, mid)), ((.09, .24, mid), (.008, .46, tip))): add([q(-w0, h0), q(w0, h0), q(w1, h1), q(-w1, h1)], [(0, 1, 2, 3)], [(1. if k == 2 else 0., 0)] * 4, np.array([t0, t0, t1, t1]), g='glow')
def lights():
    global HERE; W_, C_ = (1, .8, .55), (.72, .86, 1)
    for x, z in ((3.4, 1.9), (8.6, 1.9)): HERE = 'egypt'; flame(x, z); lamp('POINT', x, 1.55, z, (1, .6, .25), 42, 0, .12)
    for x, z in ((34.9, 9.4), (34.9, 14)): HERE = 'armoury'; flame(x, z); lamp('POINT', x, 1.55, z, (1, .6, .25), 46, 0, .12)
    for rm, x, z, y, tone, power, wide, aim in (('egypt', 6, 7.4, 2.95, W_, 190, 62, (6, .9, 5.0)), ('egypt', 1.2, 7.4, 2.95, W_, 60, 90, None), ('egypt', 10.8, 7.4, 2.95, W_, 60, 90, None), ('antique', 6, 12.25, 2.98, W_, 170, 95, None), ('antique', 1.3, 12.2, 2.95, W_, 80, 80, (.2, 1.5, 12.2)), ('antique', 6, 10.2, 2.95, W_, 80, 95, (6, 1.3, 8.7)), ('antique', 1.4, 15, 2.95, W_, 45, 70, None), ('antique', 10.6, 15, 2.95, W_, 45, 70, None),
                                          ('gallery', 2.9, 19.5, 2.98, W_, 170, 120, None), ('gallery', 9.2, 19.5, 2.98, W_, 170, 120, None), ('gallery', 6, 21.4, 2.95, W_, 130, 130, None), ('gallery', 6, 17.6, 2.95, W_, 130, 130, None), ('ships', 20.6, 5.4, 2.98, W_, 110, 110, None), ('ships', 15.4, 5.4, 2.98, C_, 130, 110, None), ('ships', 18, 1.6, 2.95, W_, 60, 95, (18, 1.6, .2)), ('ships', 14.2, 2.8, 2.95, C_, 130, 95, None), ('ships', 21.8, 2.8, 2.95, C_, 130, 95, None), ('ships', 18, 6.5, 2.95, W_, 45, 90, None),
                                          ('dinohall', 15.2, 14.9, 4.9, W_, 950, 75, (16.4, 1.6, 12.1)), ('dinohall', 21.2, 14.9, 4.9, W_, 950, 75, (20.4, 2.2, 12.1)), ('dinohall', 18, 8.6, 4.9, C_, 420, 90, (18, 0, 9.6)), ('dinohall', 13.4, 12.1, 4.9, C_, 260, 80, None), ('dinohall', 22.9, 12.1, 4.9, C_, 260, 80, None), ('dinohall', 18, 15.9, 4.9, W_, 330, 90, None),
                                          ('space', 30, 5.4, 2.98, (.75, .82, 1), 150, 85, (30, 1.2, 4)), ('space', 34, 4.0, 2.98, (1, .85, .65), 100, 75, (34, .8, 2.6)), ('space', 26.2, 5.6, 2.98, (.6, .7, 1), 90, 100, None), ('space', 31.8, 6.6, 2.95, W_, 45, 90, None), ('armoury', 30, 10.3, 2.98, W_, 80, 100, None), ('armoury', 30, 13.1, 2.98, W_, 80, 100, None), ('armoury', 33.6, 11.7, 2.95, W_, 90, 75, (35.2, .8, 11.7)), ('armoury', 30.2, 14.2, 2.95, W_, 70, 100, (30.2, 1.6, 15.4)), ('armoury', 30.2, 9.3, 2.95, W_, 70, 100, (30.2, 1.6, 8.1)), ('armoury', 25.8, 11.7, 2.95, C_, 70, 100, None)): HERE = rm; spotlight(x, z, y, tone, power, wide, aim)
    for x in (16.6, 19.4): HERE = 'foyer'; bulb(x, 20.9, 2.2, (1, .82, .58), 70, BRASS, .2)
    HERE = 'foyer'; bulb(18, 18.2, 2.45, (1, .82, .58), 80, BRASS, .26); HERE = 'giftshop'; bulb(33.2, 18.2, 2.3, (1, .9, .72), 90, (.5, 1.1, 1.0), .26, 'plaster'); bulb(33.2, 20.9, 2.3, (1, .9, .72), 80, (1.2, .7, .4), .26, 'plaster')
    a_ = lambda q: (math.cos(math.radians(q['r'])), math.sin(math.radians(q['r'])))
    for q in PLAN['fixed']:
        HERE = room(q['x'], q['z']); c_, s__ = a_(q)
        if q['p'] == 'painting': lamp('POINT', q['x'] + s__ * .42, q['y'] + q['h'] + .02, q['z'] + c_ * .42, (1, .84, .6), 13, 0, .1)
        elif q['p'].startswith('case'): [lamp('POINT', q['x'] + c_ * u * q['w'], q['h'] - .12, q['z'] - s__ * u * q['w'], (1, .84, .6), 7, 0, .04) for u in (-.25, .25)]
        elif q['p'] == 'shipcase': [lamp('POINT', q['x'] + u, q['h'] - .12, q['z'] + v, (1, .86, .64), 20, 0, .05) for u in (-.9, .9) for v in (-.35, .35)]
    lamp('POINT', 22.75, 1.3, 21.9, (.6, .9, 1), 9, 0, .2); lamp('POINT', 30, 1.35, 1.2, (.45, .8, 1), 14, 0, .3); lamp('POINT', 18, 3.2, 27, (1, .68, .36), 700, 0, .25)
LAMPS = [('depot', 26, 17.6, 1.2, 1, (1, .9, .7), 34, 0), ('depot', 28, 21, 1.2, 1, (.8, .95, 1), 40, 1), ('foyer', 13.4, 20, 1.2, 0, (.8, .95, 1), 30, 1), ('foyer', 22.8, 20, 1.2, 0, 0, 0, 0), ('space', 33, 7, 1.2, 1, (.7, .9, 1), 20, 1), ('egypt', 1.6, 7.6, 1.2, 1, 0, 0, 0)]
