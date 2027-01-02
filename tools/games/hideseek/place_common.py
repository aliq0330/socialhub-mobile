"""Hangisi Sahte (hideseek): what the museum and the toy shop share. Read by the scripts of both places (its names are those of `school.py`)."""
def sheet_of(P):
    """The sixteen surfaces as one picture."""
    big = Image.new('RGB', (n * 4, n * 4))
    for i, k in enumerate(NAMES): big.paste(P[k].resize((n, n), Image.LANCZOS).convert('RGB'), (i % 4 * n, i // 4 * n))
    big.save(W / 'tiles.png')
def tools_():
    tex = lambda k: Image.open(B / f'ph/textures/{k}.jpg').convert('RGB').resize((n, n), Image.LANCZOS); arr = lambda im: np.asarray(im, np.float32) / 255; img = lambda a: Image.fromarray((np.clip(np.broadcast_to(a, (*a.shape[:2], 3)), 0, 1) * 255).astype(np.uint8))
    def grey(k, to=.72, much=1.0): a = arr(tex(k)); g = a.mean(-1, keepdims=True); return img((g / g.mean() - 1) * much * to + to)
    def toned(k, by=1., much=0.): a = arr(tex(k)); g = a.mean(-1, keepdims=True); return img((a * (1 - much) + g * much) * np.asarray(by))
    return tex, arr, img, grey, toned
def star(g, x, y, r, c, k_=.42, turn=0.): g.polygon([(x + math.sin(turn + k * math.pi / 5) * (r if k % 2 == 0 else r * k_), y - math.cos(turn + k * math.pi / 5) * (r if k % 2 == 0 else r * k_)) for k in range(10)], fill=c)
def painted(im, size=5, seed=1):
    """As if laid on with a brush: patches of one colour, and the grain of the canvas."""
    im = im.filter(ImageFilter.ModeFilter(size)); a = np.asarray(im, np.float32); rg = np.random.default_rng(seed); g = np.asarray(Image.fromarray((rg.random((im.height // 2, im.width // 7)) * 255).astype(np.uint8)).resize(im.size, Image.BICUBIC), np.float32) / 255; return Image.fromarray(np.clip(a * (.9 + .2 * g[..., None]), 0, 255).astype(np.uint8))
def shade(top, bottom, w, h, mid=None):
    t = np.linspace(0, 1, h)[:, None, None]; c = lambda s: np.array([int(s[i:i + 2], 16) for i in (1, 3, 5)], np.float32); a = c(top) * (1 - t) + c(bottom) * t if mid is None else np.where(t < .5, c(top) * (1 - 2 * t) + c(mid) * 2 * t, c(mid) * (2 - 2 * t) + c(bottom) * (2 * t - 1)); return Image.fromarray(np.broadcast_to(a, (h, w, 3)).astype(np.uint8))
def down(x, z, y, tone, power, wide=55, flick=0, blend=.6, aim=None, size=.06):
    """A lamp that shines on one thing."""
    o = lamp('SPOT', x, y, z, tone, power, flick, size); o.data.spot_size = math.radians(wide); o.data.spot_blend = blend
    if aim: o.rotation_euler = Vector((aim[0] - x, -(aim[2] - z), aim[1] - y)).to_track_quat('-Z', 'Y').to_euler()
    return o
def spotlight(x, z, y, tone, power, wide=55, aim=None):
    """The little lamp on its rail, and its light."""
    lathe([(0, .13), (.05, .12), (.06, .0)], (x, y, z), 'metal', (.25, .25, .27), 8); pipe((x, y + .12, z), (x, high(HERE), z), .008, (.25, .25, .27), seg=4); r_ = .035; glow([(x - r_, y + .006, z - r_), (x + r_, y + .006, z - r_), (x + r_, y + .006, z + r_), (x - r_, y + .006, z + r_)], tuple(v * 1.8 for v in tone)); down(x, z, y - .01, tone, power, wide, aim=aim)
def bulb(x, z, y, tone, power, shade_=(.5, .5, .5), r=.24, name='metal'):
    k = r / .24; pipe((x, y + .22 * k, z), (x, high(HERE), z), .008, (.3, .3, .3), seg=4); lathe([(.24 * k, 0), (.2 * k, .1 * k), (.07 * k, .2 * k), (.04 * k, .25 * k), (0, .25 * k)], (x, y, z), name, shade_, 14); lathe([(0, .19 * k), (.06 * k, .17 * k), (.18 * k, .08 * k), (.225 * k, 0)], (x, y, z), 'plaster', (1.1, 1.05, .95), 14); r_ = .06; c = tuple(v * 1.7 for v in tone) if tone else (.1, .1, .1); glow([(x - r_, y + .04, z - r_), (x + r_, y + .04, z - r_), (x + r_, y + .04, z + r_), (x - r_, y + .04, z + r_)], c)
    if tone: lamp('POINT', x, y - .03, z, tone, power * .55, 0, .07)
def skirt(x0, z0, x1, z1, y0, y1, name, tint): box(x0, y0, z0, x1, y1, z1, name, tint)
def case(w, d, h, low=.78, body=('plaster', (.16, .16, .18)), frame=(.9, .7, .4), lit=(1.5, 1.2, .8)):
    """A show case: a body, thin edges where the glass would be, a strip of light under the lid."""
    f = d / 2; box(-w / 2, .06, -f, w / 2, low, f, *body); box(-w / 2 + .04, 0, -f + .04, w / 2 - .04, .06, f - .04, 'plaster', (.08, .08, .09)); box(-w / 2 + .03, low, -f + .03, w / 2 - .03, low + .02, f - .03, 'carpet', (.5, .42, .34))
    for u in (-w / 2, w / 2 - .025):
        for v_ in (-f, f - .025): box(u, low, v_, u + .025, h, v_ + .025, 'metal', frame)
    box(-w / 2 - .01, h - .05, -f - .01, w / 2 + .01, h, f + .01, 'metal', frame, bottom=True); [shine((-w / 2 + .05, s * (f - .05)), (w / 2 - .05, s * (f - .05)), h - .066, h - .052, lit) for s in (1,)]; glow([(-w / 2 + .05, h - .052, f - .07), (w / 2 - .05, h - .052, f - .07), (w / 2 - .05, h - .052, f - .03), (-w / 2 + .05, h - .052, f - .03)], lit)
def frame(w, h, f, t=.07, tint=(1.5, 1.05, .45), name='metal'):
    """Four bars round a picture."""
    for a, b, c, d in ((-w / 2, 0, w / 2, t), (-w / 2, h - t, w / 2, h), (-w / 2, t, -w / 2 + t, h - t), (w / 2 - t, t, w / 2, h - t)): box(a, b, f - .03, c, d, f + .025, name, tint, bottom=True, back=False)
