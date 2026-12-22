"""Car body builder, step 2: turns the bakes of build_cars.py into the game's maps (paint mask, glass, lamps, fixes).

python3 -I tools/racing/paint_cars.py <id> <work dir> <out dir>
<id>_c.jpg colour (painted panels are neutral: the game multiplies the player's paint in), <id>_s.jpg the same at half
size for the other cars, <id>_m.png R paint G roughness B lamps (head in front, tail behind), <id>_n.jpg tangent normal. Needs numpy + Pillow.
"""
import sys
import numpy as np
from PIL import Image, ImageFilter

k, W, O = sys.argv[1:4]
load = lambda n: np.load(f'{W}/{k}_{n}.npy').astype(np.float32)
pos, nrm, ao = load('pos'), load('nrm'), load('ao')[..., 0]
ao = np.asarray(Image.fromarray((np.clip(ao, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2)).resize(pos.shape[1::-1], Image.BILINEAR), np.float32) / 255
alb, tan = load('albedo')[..., :3], load('normal')[..., :3]
X, Y, Z = np.abs(pos[..., 0]), pos[..., 1], pos[..., 2]
NX, NY, NZ = np.abs(nrm[..., 0]), nrm[..., 1], nrm[..., 2]
srgb = lambda a: np.where(a <= .0031308, a * 12.92, 1.055 * np.maximum(a, 1e-6) ** (1 / 2.4) - .055)
s = srgb(np.clip(alb, 0, 1)); L = s @ np.array([.3, .59, .11], np.float32)
R, G, B = s[..., 0], s[..., 1], s[..., 2]
sm = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
AA = .0016


def poly(a, b, pts):
    """Antialiased inside mask of a polygon in the plane (a, b)."""
    inside = np.zeros(a.shape, bool); d = np.full(a.shape, 9., np.float32)
    n = len(pts)
    for i in range(n):
        (x0, y0), (x1, y1) = pts[i], pts[(i + 1) % n]
        if y0 != y1:
            c = ((y0 > b) != (y1 > b)) & (a < (x1 - x0) * (b - y0) / (y1 - y0) + x0); inside ^= c
        d = np.minimum(d, seg(a, b, x0, y0, x1, y1))
    return sm(-AA, AA, np.where(inside, d, -d))


def seg(a, b, x0, y0, x1, y1):
    dx, dy = x1 - x0, y1 - y0
    t = np.clip(((a - x0) * dx + (b - y0) * dy) / (dx * dx + dy * dy + 1e-12), 0, 1)
    return np.hypot(a - x0 - t * dx, b - y0 - t * dy)


def line(a, b, pts, w):
    d = np.full(a.shape, 9., np.float32)
    for p, q in zip(pts, pts[1:]): d = np.minimum(d, seg(a, b, *p, *q))
    return sm(w + AA, w - AA, d)


def ring(a, b, cx, cy, r, w): return sm(w + AA, w - AA, np.abs(np.hypot(a - cx, b - cy) - r))
def disc(a, b, cx, cy, r): return sm(r + AA, r - AA, np.hypot(a - cx, b - cy))


rearF = sm(.12, .3, NY) * (Y > .55); frontF = sm(.05, .2, -NY) * (Y < -.55)
H, Wd = L.shape
dark = np.zeros((H, Wd), np.float32)      # panels turned into dark gloss (lens, grille)
mesh = np.zeros((H, Wd), np.float32)      # grille mesh
tail = np.zeros((H, Wd), np.float32); head = np.zeros((H, Wd), np.float32)
glass = np.zeros((H, Wd), np.float32); forced = np.zeros((H, Wd), np.float32)  # forced paint
cabin = (Y > -.47) & (Y < .8) & (X < .355)

if k == 'vortex_r':
    paint = sm(.3, .45, (R - np.maximum(G, B)) / (R + .05))
    glass = (1 - paint) * sm(.095, .105, Z) * cabin * (Y < .5) * (NZ > -.3)
    lens = poly(X, Z, [(.185, .078), (.2, .056), (.31, .052), (.335, .088), (.3, .09)]) * rearF
    tail = np.maximum(line(X, Z, [(.19, .078), (.215, .06), (.305, .056), (.328, .088)], .0045) * rearF, .35 * lens)
    dark = lens
    tail = np.maximum(tail, .55 * poly(X, Z, [(.02, -.042), (.095, -.042), (.095, .0), (.02, .0)]) * rearF * sm(.15, .3, R - G))
    paint *= 1 - lens
    fl = poly(X, Z, [(.19, -.022), (.25, -.012), (.33, .02), (.355, .06), (.35, .085), (.3, .082), (.24, .05)]) * sm(-.45, -.55, Y)
    head = line(X, Z, [(.215, -.012), (.27, -.002), (.325, .03), (.342, .068)], .004) * fl
    head = np.maximum(head, .8 * disc(X, Z, .30, .05, .012) * fl); head = np.maximum(head, .8 * disc(X, Z, .272, .028, .011) * fl)
elif k == 'aurora_gt':
    sat = (s.max(-1) - s.min(-1)) / (s.max(-1) + .05)
    paint = sm(.45, .62, L) * sm(.3, .18, sat)
    hl = poly(X, Z, [(.115, -.068), (.2, -.06), (.31, -.045), (.375, -.03), (.385, .0), (.345, .02), (.24, .008)]) * (Y < -.6)
    rl = poly(X, Z, [(.095, .072), (.13, .035), (.31, .008), (.35, .07), (.2, .085)]) * (Y > .6)
    paint *= (1 - hl) * (1 - rl)
    glass = (1 - paint) * sm(.095, .105, Z) * cabin * (Y < .74) * (Z < .262) * (X < .33)
    red = sm(.18, .35, R - np.maximum(G, B))
    tail = np.maximum(rl * red * (.35 + .65 * sm(.75, .95, L)), rl * sm(.62, .85, L))
    tail = np.maximum(tail, red * rearF * (Z < -.08) * .8)
    head = hl * sm(.72, .92, L)
    # The badge outline on the boot lid is painted over.
    badge = disc(X, Z, 0, .095, .042) * (Y > .6) * (NZ > -.2); forced = np.maximum(forced, badge)
    # Two recesses where the source mesh has a hidden second skin: painted flat.
    fix = poly(Y, Z, [(.10, -.105), (.20, -.105), (.375, .01), (.375, .075), (.30, .075), (.10, -.06)]) * (X > .3)
    fix = np.maximum(fix, poly(Y, Z, [(.70, -.11), (.80, -.12), (.885, -.05), (.88, .012), (.74, .012)]) * (X > .3) * (1 - rl))
    forced = np.maximum(forced, fix); ao = np.maximum(ao, fix)
    dark = poly(X, Z, [(0, -.055), (.06, -.055), (.06, 0), (0, 0)]) * rearF
    dark = np.maximum(dark, poly(X, Z, [(0, -.18), (.045, -.18), (.045, -.11), (0, -.11)]) * rearF)
elif k == 'nomad_x':
    paint = sm(.1, .22, R - B)
    glass = (1 - paint) * sm(.095, .105, Z) * cabin * (Y < .72) * (X < .34) * (Z < .245)
    lens = poly(X, Z, [(.13, .018), (.31, .014), (.325, .04), (.318, .07), (.15, .072), (.122, .05)]) * rearF
    bar = poly(X, Z, [(0, .024), (.14, .024), (.14, .064), (0, .064)]) * rearF
    dark = np.maximum(lens, bar)
    for cx in (.272, .198):
        tail = np.maximum(tail, ring(X, Z, cx, .043, .021, .0042) * rearF); tail = np.maximum(tail, .3 * disc(X, Z, cx, .043, .02) * rearF)
    fl = poly(X, Z, [(.175, -.036), (.33, -.03), (.34, .008), (.3, .014), (.18, .004)]) * (Y < -.6) * sm(.02, .1, -NY)
    g1 = poly(X, Z, [(0, -.042), (.175, -.042), (.175, -.002), (0, -.002)]) * frontF
    g2 = poly(X, Z, [(0, -.178), (.17, -.178), (.182, -.165), (.182, -.118), (.17, -.108), (0, -.108)]) * frontF
    g3 = poly(X, Z, [(.245, -.195), (.36, -.195), (.37, -.1), (.33, -.092), (.255, -.15)]) * frontF
    dark = np.maximum.reduce([dark, fl, g1, g2, g3]); mesh = np.maximum.reduce([g1, g2, g3])
    head = np.maximum(line(X, Z, [(.19, -.028), (.32, -.022), (.328, .002)], .004), line(X, Z, [(.19, -.028), (.19, -.004)], .004)) * fl
    for cx in (.225, .275): head = np.maximum(head, .85 * disc(X, Z, cx, -.009, .0115) * fl)
    forced = np.maximum(forced, sm(-.1, -.04, Z) * sm(-.5, -.56, Y) * (Y < -.5) * (1 - fl) * (1 - g1) * (X < .4))
elif k == 'falcon_s':
    glass = np.maximum.reduce([
        poly(X, Z, [(0, .128), (.33, .13), (.312, .165), (.245, .252), (.2, .262), (0, .264)]) * sm(.1, .2, -NY) * (Y > -.42) * (Y < .05) * (X < .33),
        poly(X, Z, [(0, .168), (.29, .168), (.24, .25), (.2, .258), (0, .26)]) * sm(.08, .16, NY) * (Y > .3) * (Y < .72),
        poly(Y, Z, [(-.235, .122), (-.09, .225), (-.02, .24), (.28, .232), (.32, .222), (.395, .165), (.355, .124)]) * sm(.35, .5, NX) * (X > .2)])
    glass *= 1 - (X > .355)
    paint = sm(.2, .32, L) * (1 - glass)
    paint *= 1 - poly(X, Z, [(0, -.03), (.33, -.03), (.35, .0), (.345, .036), (0, .038)]) * frontF
    lens = poly(X, Z, [(0, .044), (.315, .044), (.33, .058), (.33, .088), (.315, .1), (0, .1)]) * rearF
    face = poly(X, Z, [(0, -.028), (.325, -.028), (.343, .0), (.338, .034), (0, .036)]) * frontF
    low = poly(X, Z, [(0, -.178), (.17, -.178), (.205, -.118), (0, -.112)]) * frontF
    dark = np.maximum.reduce([lens, face, low]); mesh = np.maximum(low, face * (X < .19))
    for a in (.075, .165, .255):
        box = poly(X, Z, [(a - .034, .054), (a + .034, .054), (a + .034, .09), (a - .034, .09)])
        inner = poly(X, Z, [(a - .027, .061), (a + .027, .061), (a + .027, .083), (a - .027, .083)])
        tail = np.maximum(tail, (np.clip(box - inner, 0, 1) + .3 * inner) * rearF)
    for cx in (.232, .297):
        head = np.maximum(head, ring(X, Z, cx, .004, .023, .0038) * frontF); head = np.maximum(head, .55 * disc(X, Z, cx, .004, .011) * frontF)
else:  # pulse_e
    paint = sm(.52, .66, L) * (1 - sm(.1, .2, R - B))
    canopy = sm(.045, .055, Z) * (Y > -.62) * (1 - paint)
    glass = canopy * (X < .34) * (Y < .55) * (Z > .1 - .06 * (Y < -.3))
    lens = poly(X, Z, [(0, .012), (.355, .02), (.385, .082), (.39, .112), (0, .118)]) * rearF
    forced = np.maximum(forced, rearF * sm(.02, .005, Z) * (Z > -.075) * (1 - lens))
    dark = np.maximum(lens, rearF * (Z < -.085) * (X < .36))
    tail = line(X, Z, [(0, .098), (.3, .098), (.372, .1), (.378, .06)], .0055) * rearF
    tail = np.maximum(tail, .5 * line(X, Z, [(0, .034), (.33, .038)], .0022) * rearF)
    head = np.maximum(line(X, Z, [(0, -.06), (.2, -.058), (.37, -.04)], .0042), line(X, Z, [(.37, -.04), (.392, -.15)], .003)) * (Y < -.6) * sm(-.05, .1, -NY)
    paint *= 1 - head

paint = np.maximum(paint, forced)
paint *= (1 - dark) * (1 - glass)
paint *= sm(-.9, -.55, NZ) * .0 + 1
under = sm(-.55, -.8, NZ) * (Z < -.12); paint *= 1 - under
valid = pos[..., 3] > 0

ref = np.median(L[(paint > .9) & valid])
ratio = L / ref
detail = .22 + .78 * sm(.42, .86, ratio)
detail = np.where(forced > .5, 1, detail)
aoc = np.clip(ao, 0, 1) ** .75
col = np.clip(alb * .8, 0, 1)
g = col.mean(-1, keepdims=True)
trim = g * .55 + col * .15                                  # trim: darker, almost neutral
if k in ('vortex_r', 'aurora_gt'): trim = g * .6 + col * .3
trim = np.minimum(trim, .5)
c = trim * (1 - paint[..., None]) + detail[..., None] * paint[..., None] * .92
mix = lambda a, m, v: a * (1 - m[..., None]) + np.array(v, np.float32) * m[..., None]
c = mix(c, glass, (.012, .015, .019)); c = mix(c, dark, (.012, .012, .014))
hexm = .5 + .5 * np.sign(np.sin(X * 480 + Z * 0) * np.sin((X * .5 + Z) * 480))
c = mix(c, mesh * hexm * .8, (.05, .05, .055))
c = mix(c, tail * .9, (.35, .012, .01)); c = mix(c, head * .9, (.8, .85, .9)); c = mix(c, under, (.012, .012, .013))
c *= (.25 + .75 * aoc)[..., None]
rough = .30 * paint + .5 * (1 - paint)
rough = rough * (1 - glass) + .05 * glass; rough = rough * (1 - dark) + .14 * dark; rough = rough * (1 - mesh) + .55 * mesh; rough = np.maximum(rough, under * .9)
nz = tan * 2 - 1
flat = np.array([0, 0, 1], np.float32)
keep = np.clip(1 - np.maximum(glass, dark), 0, 1) * (.55 * paint + .9 * (1 - paint)) if k in ('vortex_r', 'aurora_gt') else np.clip(1 - np.maximum.reduce([glass, dark, forced]), 0, 1) * (.4 * paint + .8 * (1 - paint))
nz = nz * keep[..., None] + flat * (1 - keep[..., None]); nz /= np.linalg.norm(nz, axis=-1, keepdims=True) + 1e-6


def save(a, n, size, q):
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))
    if size != im.size[0]: im = im.resize((size, size), Image.LANCZOS)
    im.save(f'{O}/{k}_{n}.jpg', quality=q, subsampling=2, optimize=True, progressive=False)


save(srgb(c), 'c', 2048, 86)
save(srgb(c), 's', 1024, 82)
# The masks are a PNG with few steps per channel: JPEG would bleed the lamps into the dark parts around them.
m = Image.fromarray((np.clip(np.stack([paint, rough, np.maximum(tail, head)], -1), 0, 1) * 255 + .5).astype(np.uint8)).resize((1024, 1024), Image.BOX)
Image.fromarray(np.round(np.asarray(m, np.float32) / 17).astype(np.uint8) * 17).save(f'{O}/{k}_m.png', optimize=True)
save(nz * .5 + .5, 'n', 1024, 88)
print(k, 'paint', round(float(paint[valid].mean()), 2), 'glass', round(float(glass[valid].mean()), 2), 'ref', ref)
