"""Hangisi Sahte (hideseek): the things of the museum and what stands still in it. Read by `props.py --place museum` (its names are used here)."""
TH = {k: TH[k] for k in ('trashcan', 'stool', 'carton', 'wetfloor', 'extinguisher', 'bigclock', 'barrel', 'suitcase', 'plant', 'bucket')} | dict(
    vase=('ceramic_vase_01', 2.1, 0, 1100, 256), amphora=('antique_ceramic_vase_01', 2.1, 0, 1200, 256), easel=('standing_chalkboard_01', 1, 0, 600, 256), chest=('treasure_chest', .8, 0, 1500, 512), ottoman=('Ottoman_01', .74, 0, 900, 256), goldvase=('brass_vase_02', 1.75, 0, 1200, 256))
del TH['easel']
DE = {'rack': ('worn_metal_rack', 1, 0, 800, 256), 'box': ('cardboard_box_01', 1, 0, 300, 256), 'cannon': ('cannon_01', .8, 180, 2600, 512), 'ship': ('dutch_ship_medium', .074, 90, 5200, 512), 'lifebuoy': ('lifebuoy', .8, 0, 700, 256), 'lion': ('lion_head', 1, 0, 1100, 256), 'estoc': ('antique_estoc', 1, 0, 500, 256), 'mace': ('ornate_medieval_mace', 1, 0, 700, 256), 'saber': ('wooden_handle_saber', 1, 0, 400, 256), 'hammer': ('ornate_war_hammer', 1, 0, 500, 256),
      'shield': ('kite_shield', .62, 0, 900, 256), 'bullhead': ('bull_head', 1.3, 0, 1100, 256), 'bigvase': ('ceramic_vase_03', 1.5, 0, 800, 256), 'goblets': ('brass_goblets', .9, 0, 900, 256), 'pot': ('brass_pot_01', 1, 0, 600, 256), 'steed': ('horse_statue_01', 7.6, 90, 3600, 512), 'telescreen': ('classic_laptop', .9, 0, 1500, 256)}
TONES = dict(bone='#d9cfb4', boneDark='#8f8468', red='#9c2530', white='#e2e0d8', black='#16171a', gold='#d0a24a', goldDark='#8d6528', linen='#cdbd97', linenDark='#94825e', lapis='#1f4f8f', turquoise='#2f9a96', marble='#d5d2ca', marbleDark='#8d8b86', stone='#b59c74', stoneDark='#7d6a4c', granite='#5c5a5e',
             iron='#8b939b', ironDark='#454b53', bronze='#6f5a38', velvet='#7a1526', rope='#8c1c2e', ebony='#241b17', wood='#7a4d2a', woodDark='#4a2d1a', canvas='#e9dfc8', navy='#1c2b4a', orange='#cf6a28', sky='#8fb7cf', green='#3c6a4a', leather='#6d3f28', skin='#c9966a', cream='#ece2c8',
             silver='#c3c8cd', mint='#9ed2b8', glow='#ffe9b0', sand='#c8ab78', terracotta='#a8552f', plum='#4a2540', brass='#b58a3c', teal='#1d5c63')
def swatches(atlas):
    """Sixty-four small fields: plain colours with a little life, and a few patterns."""
    im = Image.new('RGB', (512, 512), '#777777'); rg = np.random.default_rng(3); i = 0
    def put(name, p):
        nonlocal i; r, c = divmod(i, 8); im.paste(p.resize((64, 64), Image.LANCZOS), (c * 64, r * 64)); SW[name] = (c, r); i += 1
    for n_, t in TONES.items(): base = np.array([int(t[k:k + 2], 16) for k in (1, 3, 5)], np.float32); g = Image.fromarray((rg.random((9, 9)) * 255).astype(np.uint8)).resize((64, 64), Image.BICUBIC); put(n_, Image.fromarray(np.clip(base * (.9 + .17 * np.asarray(g, np.float32)[..., None] / 255), 0, 255).astype(np.uint8)))
    for n_, t in (('WOOD', 'wood_table_worn'), ('PLY', 'plywood'), ('STEEL', 'blue_metal_plate')): put(n_, Image.open(W / f'ph/textures/{t}.jpg').convert('RGB'))
    p = Image.new('RGB', (64, 64), '#d0a24a'); g = ImageDraw.Draw(p); [g.rectangle((0, y, 63, y + 5), fill='#1f4f8f') for y in range(4, 64, 12)]; put('STRIPE', p)
    p = Image.new('RGB', (64, 64), '#cdbd97'); g = ImageDraw.Draw(p); [g.line((0, y, 63, y + (14 if k % 2 else -12)), fill=('#8f7d5a', '#e4d8b8', '#a8966f')[k % 3], width=3) for k, y in enumerate(range(-8, 76, 5))]; put('WRAP', p)
    p = Image.new('RGB', (64, 64), '#b58a3c'); g = ImageDraw.Draw(p); [g.rectangle((x + 2, y + 2, x + 13, y + 13), outline='#4a3212', width=2) for x in range(0, 64, 16) for y in range(0, 64, 16)]; put('GRID', p)
    p = Image.new('RGB', (64, 64), '#8fb7cf'); g = ImageDraw.Draw(p); g.rectangle((0, 38, 64, 64), fill='#2d5d55'); g.polygon([(6, 42), (26, 14), (44, 42)], fill='#5b6a80'); g.polygon([(30, 42), (48, 22), (64, 42)], fill='#43526a'); g.ellipse((44, 6, 54, 16), fill='#ffe7a0'); [g.line((0, y, 64, y), fill='#3d7a70') for y in (46, 52, 58)]; put('SCENE', p)
    x, y, k = atlas.put(im, 512)
    for n_, (c, r) in SW.items(): SW[n_] = (x + c * k / 8, y + r * k / 8, k / 8)
ring = lambda r0, y, t, sw, n=18, at=(0, 0, 0): shape([(r0 - t, y), (r0, y - t), (r0 + t, y), (r0, y + t), (r0 - t, y)], n, sw, at)
def plinth(h, w, sw='marble', low='marbleDark'): return [*block(-w - .035, 0, -w - .035, w + .035, .07, w + .035, low), *block(-w, .07, -w, w, h - .05, w, sw, .008), *block(-w - .025, h - .05, -w - .025, w + .025, h, w + .025, low, .006)]
def cat():
    s, g = 'granite', 'gold'; P = plinth(.28, .21, 'stone', 'stoneDark')
    P += [shape([(0, 0), (.13, .01), (.15, .08), (.12, .2), (.085, .33), (.06, .42), (0, .44)], 16, s, (0, .28, -.03), squash=(.92, 1, 1.12)), sphere(.075, s, (0, .78, .03), (1, .95, 1.12), 14), sphere(.036, s, (0, .76, .1), (1, .8, .9), 8)]
    for q in (-1, 1): P += [shape([(.034, 0), (.02, .05), (0, .1)], 7, s, (q * .045, .825, .01), squash=(1, 1, .55)), rod((q * .045, .6, .06), (q * .05, .31, .13), .032, s, 8, .028), sphere(.036, s, (q * .05, .3, .155), (1, .7, 1.5), 8), sphere(.06, s, (q * .1, .36, -.01), (.8, 1.4, 1.5), 8), sphere(.012, g, (q * .032, .79, .1), n=6)]
    return P + [ring(.068, .69, .014, g, 14, (0, 0, .005)), ring(.082, .665, .012, 'turquoise', 14, (0, 0, .008)), sphere(.02, g, (0, .645, .1), n=8), rod((.1, .31, -.1), (.14, .3, .1), .02, s, 6)]
def mummy():
    c = 'WRAP'; g, l = 'gold', 'lapis'; P = [*block(-.25, 0, -.2, .25, .07, .2, 'stoneDark'), shape([(.13, 0), (.15, .02), (.15, .1), (.12, .2), (.13, .45), (.17, .75), (.2, 1.05), (.23, 1.28), (.2, 1.38), (.1, 1.45)], 20, c, (0, .07, 0), squash=(1, 1, .72))]
    P += [shape([(.14, 0), (.17, .1), (.165, .24), (.12, .34), (0, .38)], 18, 'STRIPE', (0, 1.45, -.01), squash=(1, 1, .82)), sphere(.098, g, (0, 1.63, .075), (.92, 1.2, .8), 14), sphere(.018, 'ebony', (-.035, 1.65, .148), (1.5, .7, .5), 6), sphere(.018, 'ebony', (.035, 1.65, .148), (1.5, .7, .5), 6), *block(-.011, 1.5, .11, .011, 1.57, .15, l), sphere(.02, g, (0, 1.765, .12), (.8, 1.4, .8), 6)]
    for s_ in (-1, 1): P += [*block(min(s_ * .1, s_ * .17), 1.3, .03, max(s_ * .1, s_ * .17), 1.6, .1, 'STRIPE', .01), rod((s_ * .2, 1.32, .06), (s_ * -.06, 1.18, .175), .042, c, 8, .036), sphere(.042, g, (s_ * -.075, 1.175, .18), n=8)]
    P += [rod((-.07, 1.15, .2), (-.16, 1.45, .17), .012, g, 6), rod((.07, 1.15, .2), (.16, 1.45, .17), .012, l, 6)]; P += [shape([(.2, 0), (.215, .01), (.215, .05), (.2, .06)], 18, (l, g, 'turquoise')[i % 3], (0, 1.02 - i * .17, 0), squash=(1 - i * .06, 1, .74 - i * .02)) for i in range(3)]
    return P
def knight():
    a, d = 'iron', 'ironDark'; P = [*block(-.25, 0, -.22, .25, .08, .22, 'wood', .01)]
    for s_ in (-1, 1): P += [sphere(.055, a, (s_ * .1, .12, .04), (.9, .7, 1.9), 8), rod((s_ * .1, .12, 0), (s_ * .1, .46, 0), .045, a, 8, .058), sphere(.06, d, (s_ * .1, .49, .012), (1, .9, 1.1), 8), rod((s_ * .1, .5, 0), (s_ * .085, .84, 0), .062, a, 8, .08)]
    P += [shape([(.17, 0), (.18, .03), (.14, .12), (.13, .18)], 14, d, (0, .78, 0), squash=(1, 1, .75)), shape([(.13, 0), (.17, .1), (.195, .25), (.18, .38), (.09, .46), (.06, .48)], 16, a, (0, .95, 0), squash=(1, 1, .72)), *block(-.012, 1.0, .1, .012, 1.34, .145, d, .004), ring(.135, .965, .018, 'leather', 14)]
    P += [shape([(.07, 0), (.1, .04), (.108, .16), (.09, .25), (.04, .3), (0, .31)], 14, a, (0, 1.42, 0), squash=(.92, 1, 1.08)), *block(-.075, 1.58, .088, .075, 1.6, .118, 'black'), *block(-.006, 1.45, .1, .006, 1.7, .125, 'gold'), *[z for x in (-.04, -.02, .02, .04) for z in block(x - .005, 1.49, .1, x + .005, 1.53, .114, 'black')]]
    P += [sphere(.06, 'velvet', (0, 1.79, -.03), (.5, 1, 1.3), 8), sphere(.05, 'velvet', (0, 1.77, -.1), (.5, .9, 1.2), 8), sphere(.035, 'velvet', (0, 1.71, -.15), (.5, 1, 1), 6)]
    for s_ in (-1, 1): P += [sphere(.088, a, (s_ * .2, 1.34, 0), (1, .9, 1), 10), ring(.085, 1.3, .01, 'gold', 12, (s_ * .2, 0, 0)), rod((s_ * .22, 1.3, 0), (s_ * .245, 1.06, .02), .045, a, 8, .04), sphere(.046, d, (s_ * .245, 1.05, .025), n=8), rod((s_ * .245, 1.05, .025), (s_ * .17, .93, .16), .037, a, 8, .034), sphere(.045, d, (s_ * .15, .915, .18), n=8)]
    return P + [rod((-.15, .09, .2), (-.15, 1.86, .18), .014, 'woodDark', 6), *block(-.16, 1.78, .165, -.14, 2.02, .195, 'silver', .006), *block(-.15, 1.72, .172, -.02, 1.9, .188, 'silver', .004), rod((.15, .1, .2), (.15, .93, .185), .016, 'silver', 4, .022), *block(.07, .93, .17, .23, .955, .2, 'gold'), rod((.15, .95, .185), (.15, 1.07, .185), .013, 'leather', 6), sphere(.022, 'gold', (.15, 1.08, .185), n=6)]
def easel():
    w = 'wood'; P = [rod((s_ * .3, 0, .18), (s_ * .05, 1.68, -.06), .018, w, 6) for s_ in (-1, 1)] + [rod((0, 0, -.3), (0, 1.6, -.08), .018, w, 6), *block(-.32, .58, .07, .32, .615, .17, w), rod((-.24, .4, .125), (.24, .4, .125), .014, w, 5)]
    a, b = .8, 1.0; tilt = lambda y: .12 - (y - .6) * .145
    for (x0, y0, x1, y1), sw, off in (((-.36, .62, .36, 1.18), 'brass', 0), ((-.31, .67, .31, 1.13), 'SCENE', .014)):
        P.append((np.array([(x0, y0, tilt(y0) + off + .02), (x1, y0, tilt(y0) + off + .02), (x1, y1, tilt(y1) + off + .02), (x0, y1, tilt(y1) + off + .02)]), np.array([(0, 1), (1, 1), (1, 0), (0, 0)]), [(0, 1, 2, 3)], sw))
    P += [*block(-.37, .61, .085, .37, .65, .15, 'gold', .004)]; P += [*block(-.37, 1.15, .0, .37, 1.19, .07, 'gold', .004)]; P += [rod((s_ * .35, .64, .12), (s_ * .35, 1.17, .045), .022, 'gold', 4) for s_ in (-1, 1)]; return P + [(np.array([(-.36, .62, .1), (-.36, 1.18, .02), (.36, 1.18, .02), (.36, .62, .1)]), np.array([(0, 1), (0, 0), (1, 0), (1, 1)]), [(0, 1, 2, 3)], 'canvas')]
def ropepost():
    P = []
    for x in (-.29, .29): P += [shape([(0, 0), (.15, 0), (.155, .02), (.09, .045), (.03, .06), (.022, .1), (.022, .84), (.035, .86), (.035, .9), (.02, .92)], 16, 'brass', (x, 0, 0)), sphere(.042, 'brass', (x, .95, 0), n=10)]
    pts = [(x, .87 - .2 * (1 - (x / .27) ** 2), 0) for x in np.linspace(-.265, .265, 11)]; return P + [rod(a, b, .026, 'rope', 7) for a, b in zip(pts, pts[1:])] + [sphere(.032, 'gold', (s_ * .255, .865, 0), n=7) for s_ in (-1, 1)]
def telescope():
    P = [rod((0, .86, 0), (math.sin(a) * .36, 0, math.cos(a) * .36), .022, 'wood', 6, .016) for a in (.52, 2.62, 4.71)] + [rod((math.sin(a) * .2, .4, math.cos(a) * .2), (math.sin(b) * .2, .4, math.cos(b) * .2), .009, 'brass', 4) for a, b in ((.52, 2.62), (2.62, 4.71), (4.71, .52))]
    u = np.array([0, .42, .9]); u /= np.linalg.norm(u); o_ = np.array([0, 1.03, 0]); q = lambda t: tuple(o_ + u * t)
    return P + [shape([(.05, 0), (.055, .02), (.04, .06), (.03, .13)], 12, 'brass', (0, .85, 0)), sphere(.055, 'goldDark', (0, .99, 0), n=10), rod(q(-.33), q(.12), .05, 'leather', 12), rod(q(.1), q(.5), .066, 'brass', 12), rod(q(.5), q(.56), .076, 'goldDark', 12), rod(q(.555), q(.565), .062, 'navy', 12, .001), rod(q(-.43), q(-.32), .032, 'brass', 10), rod(q(-.47), q(-.43), .042, 'black', 10), rod(q(-.34), q(-.31), .056, 'goldDark', 12), rod(q(-.47), q(-.475), .042, 'black', 10, .001), rod((.05, 1.12, .0), (.05, 1.12 + .42 * .12, .24), .016, 'black', 6)]
def shieldstand():
    P = [*block(-.3, 0, -.16, .3, .06, .16, 'woodDark', .012), rod((0, .05, -.05), (0, 1.0, -.05), .026, 'wood', 7)]; prof = [(-.0, 0), (.13, .12), (.23, .33), (.265, .6), (.265, .84), (.14, .87), (0, .9)]
    def face(z, k, sw, half=0):
        pts = [(x * k, .4 + (y - .45) * k + .45 * 1, z) for x, y in prof]; left = [(-x, y, z_) for x, y, z_ in pts[::-1]][1:-1]; loop = (pts + left) if not half else pts; mid = (0, .88, z + .045); V_ = np.array([mid, *loop]); n_ = len(loop); return V_, np.stack([.5 + V_[:, 0] * 1.6, .5 - (V_[:, 1] - .88)], 1), [(0, i + 1, (i + 1) % n_ + 1) for i in range(n_ if not half else n_ - 1)], sw
    P += [face(.05, 1.06, 'silver'), face(.062, .96, 'velvet'), face(.064, .96, 'navy', 1)]; b = face(.03, 1.06, 'woodDark'); P.append((b[0] * np.array([1, 1, 0]) + np.array([0, 0, .045]), b[1], [q[::-1] for q in b[2]], b[3]))
    P += [*block(-.022, .5, .09, .022, 1.24, .118, 'gold', .004), *block(-.2, .98, .09, .2, 1.03, .118, 'gold', .004), sphere(.05, 'gold', (0, 1.005, .11), (1, 1, .5), 10)]
    for s_ in (-1, 1): d = np.array([s_ * .42, .93, 0]); a = np.array([s_ * -.27, .28, .0]); P += [rod(tuple(a), tuple(a + d * 1.0), .018, 'silver', 4, .006), rod(tuple(a - d * .02), tuple(a - d * .17), .014, 'leather', 6), sphere(.024, 'gold', tuple(a - d * .19), n=6), rod(tuple(a + np.array([.1, -.04 * s_ * 1.0, 0])), tuple(a - np.array([.1, -.04 * s_, 0])), .013, 'gold', 5)]
    return P
def sphinx():
    s, d, g = 'sand', 'stoneDark', 'gold'; P = [*block(-.85, 0, -1.8, .85, .32, 1.8, 'stone', .02), *block(-.78, .32, -1.72, .78, .38, 1.72, d, .01)]; y = .38
    P += [shape([(0, 0), (.42, .04), (.5, .2), (.48, .42), (.34, .62), (0, .7)], 18, s, (0, y, -.55), squash=(1, 1, 2.1)), sphere(.46, s, (0, y + .33, -1.05), (1.08, .85, .95), 16), sphere(.36, s, (0, y + .62, .32), (1.05, 1.05, .85), 16)]
    for q in (-1, 1): P += [rod((q * .36, y + .15, .2), (q * .34, y + .12, 1.35), .15, s, 10, .13), sphere(.16, s, (q * .34, y + .12, 1.42), (1, .8, 1.25), 10), sphere(.3, s, (q * .42, y + .26, -1.05), (.62, 1, 1.25), 10), rod((q * .5, y + .1, -1.0), (q * .52, y + .09, -.45), .1, s, 8, .09), *[sphere(.045, d, (q * .34 + k * .07, y + .07, 1.57), n=6) for k in (-1, 0, 1)]]
    h = y + 1.12; P += [shape([(.15, 0), (.17, .1), (.15, .25)], 12, s, (0, y + .84, .36)), shape([(.3, -.3), (.37, -.1), (.35, .12), (.24, .32), (.1, .39), (0, .4)], 18, 'STRIPE', (0, h + .1, .3), squash=(1, 1, .72)), sphere(.215, s, (0, h + .08, .44), (.92, 1.15, .9), 16)]
    for q in (-1, 1): P += [*block(min(q * .15, q * .31), y + .72, .4, max(q * .15, q * .31), h + .1, .56, 'STRIPE', .02), sphere(.034, 'white', (q * .075, h + .13, .622), (1.4, .7, .5), 8), sphere(.018, 'ebony', (q * .075, h + .13, .64), n=6), rod((q * .03, h + .185, .635), (q * .135, h + .175, .6), .011, 'ebony', 4), sphere(.035, s, (q * .2, h + .1, .46), (.5, 1.3, .8), 6)]
    return P + [rod((0, h + .14, .625), (0, h + .04, .66), .022, s, 6, .034), rod((-.055, h - .035, .63), (.055, h - .035, .63), .016, d, 6), rod((0, h - .1, .6), (0, h - .27, .63), .034, g, 8, .026), sphere(.035, g, (0, h + .33, .56), (.8, 1.6, .7), 8), ring(.3, h + .2, .025, g, 18, (0, 0, .3 - .0)), *block(-.3, y + .48, .58, .3, y + .74, .64, 'STRIPE', .03)]
def brazier():
    P = [rod((math.sin(a) * .22, 0, math.cos(a) * .22), (math.sin(a) * .09, .8, math.cos(a) * .09), .018, 'bronze', 6) for a in (0, 2.09, 4.19)] + [ring(.15, .4, .012, 'bronze', 14), shape([(.05, .74), (.15, .78), (.24, .88), (.27, 1.0), (.25, 1.0), (.2, .93), (0, .92)], 18, 'bronze'), ring(.265, 1.0, .016, 'gold', 18)]; rg = random_(4)
    return P + [sphere(.05, 'ebony' if i % 2 else 'terracotta', (rg.uniform(-.14, .14), .94, rg.uniform(-.14, .14)), n=6) for i in range(9)]
import random as _r
random_ = _r.Random
def helm():
    y = .92; P = [*block(-.35, 0, -.14, .35, .1, .14, 'woodDark', .01), *block(-.09, .1, -.09, .09, .8, .05, 'wood', .012), rod((0, y, -.1), (0, y, .1), .05, 'brass', 12), rod((0, y, .1), (0, y, .101), .05, 'brass', 12, .001)]
    for R_, t, sw in ((.44, .032, 'wood'), (.3, .018, 'brass')): q = [(math.sin(a) * R_, y + math.cos(a) * R_, .03) for a in np.linspace(0, math.tau, 25)]; P += [rod(a, b, t, sw, 6) for a, b in zip(q, q[1:])]
    for i in range(8): a = i / 8 * math.tau; s_, c = math.sin(a), math.cos(a); P += [rod((s_ * .05, y + c * .05, .03), (s_ * .6, y + c * .6, .03), .017, 'wood', 6, .014), sphere(.026, 'wood', (s_ * .63, y + c * .63, .03), (1, 1, 1), 7)]
    return P
def dino():
    """A tall hunter on a base: 7.4 m long, its bones in code. Along x, the head to the right."""
    b, d = 'bone', 'boneDark'; P = []; spine = []
    for t in np.linspace(0, 1, 46): x = -3.55 + 6.0 * t; y = 2.35 + .5 * math.sin(t * 2.6 - .7) - .55 * max(0, .25 - t) ** 1 * 1.2 + 1.35 * max(0, t - .72) ** 1.15 * 1.9; z = .32 * math.sin(t * 5) * (1 - t) ** 1.6; spine.append((x, y, z))
    size = lambda t: .035 + .085 * math.sin(min(1, t * 1.18) * math.pi * .78) ** 1.2
    for i, (p, q) in enumerate(zip(spine, spine[1:])):
        t = i / 45; r = size(t); P += [rod(p, tuple(np.array(p) * .25 + np.array(q) * .75), r, b if i % 2 else d, 7, r * .82), rod((p[0], p[1] + r * .6, p[2]), (p[0] - .05, p[1] + r * 2.5 + .02, p[2]), r * .36, b, 4, r * .16)]
        if t < .42: P.append(rod((p[0], p[1] - r * .6, p[2]), (p[0] - .07, p[1] - r * 2.4, p[2]), r * .3, d, 4, r * .12))
        if .5 < t < .76:
            k = (t - .5) / .26; L = .62 + .5 * math.sin(k * math.pi * .9); W_ = .34 + .16 * math.sin(k * math.pi)
            for s_ in (-1, 1): pts = [(p[0] - .06 - .2 * u * (1 - k * .4), p[1] - L * (1 - math.cos(u * 1.75)) * .78, p[2] + s_ * W_ * math.sin(u * 2.5) ** .8) for u in np.linspace(.02, 1, 6)]; P += [rod(a, c, .024 - .002 * j, b, 5) for j, (a, c) in enumerate(zip(pts, pts[1:]))]
    hip = spine[20]; P += [sphere(.24, b, (hip[0], hip[1] - .02, 0), (1.5, .8, .6), 10), *[rod((hip[0] + .05, hip[1] - .05, s_ * .14), (hip[0] + .36, hip[1] - .62, s_ * .1), .05, d, 6, .03) for s_ in (-1, 1)]]
    for s_, step in ((-1, -.34), (1, .42)):
        H_ = np.array([hip[0], hip[1] - .1, s_ * .24]); K = np.array([hip[0] + .45 + step * .45, 1.42, s_ * .36]); A = np.array([hip[0] - .12 + step, .72, s_ * .36]); T_ = np.array([hip[0] + .12 + step, .5, s_ * .37])
        P += [sphere(.13, b, tuple(H_), n=8), rod(tuple(H_), tuple(K), .1, b, 8, .075), sphere(.11, d, tuple(K), n=8), rod(tuple(K), tuple(A), .075, b, 8, .05), rod(tuple(K + np.array([-.06, 0, .05])), tuple(A), .03, d, 5), sphere(.075, d, tuple(A), n=8), rod(tuple(A), tuple(T_), .06, b, 7, .055)]
        for g_ in (-.16, 0, .16): e = T_ + np.array([.36 - abs(g_) * .5, -.06, g_]); P += [rod(tuple(T_), tuple(e), .042, b, 6, .03), rod(tuple(e), tuple(e + np.array([.12, -.03, g_ * .2])), .03, 'ebony', 5, .004)]
    sh = np.array(spine[34]); 
    for s_ in (-1, 1): a = sh + np.array([.1, -.55, s_ * .34]); e = a + np.array([.16, -.3, .02 * s_]); w_ = e + np.array([.26, .04, 0]); P += [rod(tuple(sh + np.array([-.2, -.1, s_ * .3])), tuple(a), .045, d, 6, .05), rod(tuple(a), tuple(e), .035, b, 6), rod(tuple(e), tuple(w_), .026, b, 6), *[rod(tuple(w_), tuple(w_ + np.array([.12, -.06, k])), .016, 'ebony', 5, .003) for k in (-.04, .04)]]
    n_ = np.array(spine[-1]); X = lambda x, y, z=0: tuple(n_ + np.array([x, y, z]))
    for s_ in (-1, 1):
        P += [rod(X(-.02, .08, s_ * .13), X(.72, .1, s_ * .1), .075, b, 7, .05), rod(X(.02, -.05, s_ * .17), X(.74, -.02, s_ * .11), .06, b, 7, .045), rod(X(.1, .06, s_ * .16), X(.14, -.06, s_ * .17), .05, d, 6), rod(X(.42, .09, s_ * .13), X(.42, -.03, s_ * .15), .035, d, 6), rod(X(.02, -.05, s_ * .17), X(.02, -.3, s_ * .15), .05, b, 6), rod(X(.02, -.3, s_ * .15), X(.68, -.36, s_ * .09), .055, b, 7, .04), sphere(.045, 'black', X(.27, .04, s_ * .145), (1.2, 1, .5), 8)]
        P += [rod(X(.16 + k * .075, -.045, s_ * (.155 - k * .006)), X(.15 + k * .075, -.045 - (.11 if k % 2 else .075), s_ * (.15 - k * .006)), .016, 'white', 5, .002) for k in range(8)]; P += [rod(X(.14 + k * .08, -.315 - k * .005, s_ * (.14 - k * .007)), X(.15 + k * .08, -.235 - k * .005, s_ * (.14 - k * .007)), .014, 'white', 5, .002) for k in range(7)]
    P += [sphere(.15, b, X(.06, .06), (1.2, .85, 1), 10), rod(X(.1, .14), X(.76, .08), .06, b, 7, .05), sphere(.075, b, X(.78, .03), (1.1, 1.1, 1.3), 8), sphere(.06, b, X(.7, -.36), (1, .8, 1.5), 8)]
    P += [rod((x, .38, 0), (x, y_, z_), .018, 'black', 5) for x, y_, z_ in (spine[10], spine[28], spine[39])]; return P
def planets():
    return [sphere(.34, 'GRID', (0, 0, 0), n=18), sphere(.2, 'terracotta', (-1.05, .12, .55), n=14), sphere(.24, 'lapis', (.95, -.1, .8), n=14), sphere(.17, 'mint', (.4, .18, -1.1), n=12), sphere(.27, 'sand', (-.6, -.06, -.95), n=16), shape([(.33, .0), (.52, .012), (.33, .014)], 26, 'canvas', (-.6, -.06, -.95), rz=.4), *[rod((x, y, z), (x, .9, z), .005, 'black', 3) for x, y, z in ((0, .3, 0), (-1.05, .3, .55), (.95, .1, .8), (.4, .3, -1.1), (-.6, .2, -.95))]]
def capsule():
    P = [shape([(.0, .1), (.72, .12), (.8, .2), (.78, .3), (.44, 1.28), (.36, 1.5), (.3, 1.56), (0, 1.58)], 26, 'canvas'), shape([(.72, .1), (.82, .2), (.8, .32), (.74, .34)], 26, 'bronze'), ring(.62, .78, .022, 'ironDark', 26), ring(.45, 1.27, .022, 'ironDark', 26), shape([(.2, 1.56), (.22, 1.62), (.16, 1.7), (0, 1.72)], 16, 'iron')]
    P += [rod((math.sin(a) * .5, 0, math.cos(a) * .5), (math.sin(a) * .62, .2, math.cos(a) * .62), .04, 'ironDark', 6) for a in (.8, 2.35, 3.93, 5.5)]
    for a in (-.75, 0, .75): s_, c = math.sin(a), math.cos(a); u = lambda r_, y: (s_ * r_, y, c * r_); P += [rod(u(.52, .95), u(.6, .99), .13 if a else .0001, 'iron', 14), rod(u(.6, .99), u(.605, .992), .1 if a else .0001, 'navy', 14, .001)]
    return P + [*block(-.2, .42, .55, .2, .98, .72, 'iron', .03), *block(-.13, .7, .66, .13, .9, .735, 'navy', .02), rod((.14, .6, .7), (.14, .52, .75), .016, 'orange', 6), *block(-.34, 1.08, .36, -.18, 1.16, .5, 'red', .01)]
def bigrocket():
    P = [shape([(.34, .55), (.42, .75), (.46, 1.15), (.42, 1.75), (.3, 2.3), (.14, 2.7), (.0, 2.85)], 24, 'white'), shape([(.305, 2.28), (.15, 2.7), (.012, 2.87), (0, 2.88)], 24, 'red'), shape([(.463, 1.1), (.47, 1.13), (.47, 1.22), (.463, 1.25)], 24, 'red'), ring(.35, .56, .03, 'ironDark', 24), shape([(.2, .55), (.24, .42), (.3, .3), (.27, .3), (.15, .5)], 18, 'iron')]
    for i in range(3):
        a = i / 3 * math.tau + .3; s_, c = math.sin(a), math.cos(a); V_ = []
        for r_, y, t in ((.4, 1.05, .03), (.72, .5, .02), (.74, .06, .02), (.62, .06, .02), (.36, .6, .03)): V_ += [(s_ * r_ + c * t, y, c * r_ - s_ * t), (s_ * r_ - c * t, y, c * r_ + s_ * t)]
        F_ = [(0, 2, 4, 6, 8), (9, 7, 5, 3, 1)] + [((2 * k + 1), (2 * k + 3) % 10, (2 * k + 2) % 10, 2 * k) for k in range(5)]; P.append((np.array(V_), np.array([(.2 + .06 * k, .2 + .06 * k) for k in range(10)]), F_, 'red'))
    for y, r_ in ((1.55, .135), (2.05, .1)): z = .445 if y < 2 else .37; P += [rod((0, y, z - .06), (0, y, z + .02), r_, 'iron', 16), rod((0, y, z + .02), (0, y, z + .024), r_ * .78, 'navy', 16, .001)]
    return P + [*block(-.75, 0, -.75, .75, .06, .75, 'ironDark', .03)]
def throne(): return [*block(-.38, .1, -.4, .38, .45, .36, 'wood', .01), *block(-.34, .45, -.3, .34, .54, .33, 'velvet', .03), *block(-.4, .1, -.46, .4, 1.62, -.34, 'wood', .006), *block(-.28, .58, -.345, .28, 1.45, -.3, 'velvet', .02), *[z for s_ in (-1, 1) for z in (*block(min(s_ * .36, s_ * .47), .1, -.4, max(s_ * .36, s_ * .47), .74, .38, 'wood', .008), *block(min(s_ * .34, s_ * .49), .74, -.4, max(s_ * .34, s_ * .49), .8, .42, 'gold', .01), sphere(.055, 'gold', (s_ * .415, .8, .4), n=10), rod((s_ * .36, 1.6, -.4), (s_ * .36, 1.78, -.4), .035, 'gold', 8, .02), sphere(.045, 'gold', (s_ * .36, 1.82, -.4), n=10))], *block(-.5, 0, -.5, .5, .1, .5, 'woodDark', .01), shape([(.0, 0), (.16, 0), (.12, .12), (0, .2)], 10, 'gold', (0, 1.6, -.4), squash=(1, 1, .35)), sphere(.045, 'red', (0, 1.68, -.35), n=8)]
def suits():
    """What lies in the case of the knights: three swords on stands."""
    return []
OWN = dict(catstatue=cat, mummy=mummy, knight=knight, easel=easel, ropepost=ropepost, telescope=telescope, shieldstand=shieldstand, sphinx=sphinx, brazier=brazier, helm=helm, dino=dino, planets=planets, capsule=capsule, bigrocket=bigrocket, throne=throne)
STILL = ['sphinx', 'brazier', 'helm', 'dino', 'planets', 'capsule', 'bigrocket', 'throne']
on = lambda h, w, name, s, most, y=None, sw='marble', low='marbleDark', turn=0: (lambda: both(shifted(small(name, s, turn, most, 256), h if y is None else y), built(plinth(h, w, sw, low))))
MADE = dict(horsehead=on(.88, .17, 'horse_head', 1.45, 1300), elephant=on(.72, .2, 'carved_wooden_elephant', 6, 1300, sw='ebony', low='woodDark'), gothicstatue=on(.9, .2, 'gothic_statue', .36, 1400, sw='stone', low='stoneDark'))
ORDER = ['trashcan', 'stool', 'carton', 'wetfloor', 'extinguisher', 'crates', 'bust', 'bigclock', 'barrel', 'suitcase', 'plant', 'bucket', 'globe', 'cooler', 'vase', 'amphora', 'catstatue', 'horsehead', 'elephant', 'goldvase', 'knight', 'mummy', 'easel', 'ropepost', 'telescope', 'chest', 'ottoman', 'gothicstatue', 'shieldstand']
for k_ in ('chrome', 'blue', 'aqua'): TONES[k_] = dict(chrome='#b9bfc6', blue='#27599c', aqua='#7fc4dd')[k_]
