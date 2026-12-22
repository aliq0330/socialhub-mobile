"""The home collection, part 2: kitchen, bath, electronics, lamps, decoration, garden, garage (own work, CC0). See pieces_living.py for the fields."""
import math
import numpy as np
from kit import circle, curve, ellipse, rounded_rect
from pieces_living import BRASS, DARK, OAK, WALNUT, carcass, legs, piece

STEEL = ('brushed', '#c9ccd0')
CHROME = ('chrome', '#dfe2e5')
BLACK = ('blackgloss', '#08090b')
CERAMIC = ('ceramic', '#f8f7f4')

# ---- kitchen: modules of 0.6 m, work top at 0.9 m, all with the same slots so that one tap paints the whole line ------------------
KIT_ALL = {'front': ('paint', '#e4dfd3'), 'body': ('paint', '#d6d0c3'), 'top': ('calacatta', '#ffffff'), 'metal': BRASS}
KIT = KIT_ALL
not_ = lambda *out: {s: v for s, v in KIT_ALL.items() if s not in out}
D = .62


def base(k, w, top=True, plinth=True):
    k.box('body', (w, .1, D - .09), (0, 0, -.045), .002) if plinth else None
    k.box('body', (w, .76, D - .03), (0, .1, -.015), .002)
    if top:
        k.box('top', (w, .04, D + .02), (0, .86, .01), .004, grain='x')


def front(k, x, y, w, h, z=D / 2 - .012, bar='top', slot='front'):
    k.box(slot, (w - .004, h - .004, .02), (x, y + .002, z), .003, grain='y')
    if bar == 'top':
        k.box('metal', (min(.18, w * .5), .012, .02), (x, y + h - .05, z + .018), .004)
    elif bar in ('left', 'right'):
        k.box('metal', (.012, .18, .02), (x + (w / 2 - .035) * (1 if bar == 'right' else -1), y + h - .24, z + .018), .004)


@piece('kit-base', 'kitchen', KIT, top=.9)
def _(k):
    base(k, .6)
    front(k, 0, .1, .6, .76, bar='right')


@piece('kit-drawers', 'kitchen', KIT, top=.9)
def _(k):
    base(k, .8)
    for y, h in ((.1, .3), (.4, .3), (.7, .16)):
        front(k, 0, y, .8, h)


@piece('kit-sink', 'kitchen', {**KIT, 'steel': STEEL}, act='tap', water=[0, 1.12, .02, .26])
def _(k):
    w = .8
    base(k, w, top=False)
    front(k, -.2, .1, .4, .76, bar='right')
    front(k, .2, .1, .4, .76, bar='left')
    for x, sx in ((-.35, .1), (.35, .1)):
        k.box('top', (sx, .04, D + .02), (x, .86, .01), .003, grain='x')
    k.box('top', (.6, .04, .11), (0, .86, .275), .003, grain='x')
    k.box('top', (.6, .04, .13), (0, .86, -.255), .003, grain='x')
    for x in (-.297, .297):
        k.box('steel', (.006, .2, .41), (x, .69, .015), .002)
    for z in (-.187, .217):
        k.box('steel', (.6, .2, .006), (0, .69, z), .002)
    k.box('steel', (.6, .006, .41), (0, .69, .015), .001)
    k.cyl('metal', .03, .006, (0, .696, .015), .002, segs=20)
    k.cyl('metal', .024, .03, (0, .9, -.25), .004, segs=24)
    k.tube('metal', curve([(0, .92, -.25), (0, 1.2, -.25), (0, 1.3, -.17), (0, 1.26, -.06), (0, 1.14, -.04)], k.hi(28, 9)), .012)
    k.tube('metal', [(.024, .95, -.25), (.1, .98, -.25)], .006)


@piece('kit-stove', 'kitchen', {**KIT, 'glass': BLACK, 'steel': STEEL, 'glow': ('light', '#ff5a1f')}, act='stove', light=[0, .96, .02, .3, '#ff7a3a', 1.2])
def _(k):
    base(k, .6)
    k.box('glass', (.58, .008, .5), (0, .9, .0), .003)
    for x, z, r in ((-.14, -.11, .085), (.14, -.11, .07), (-.14, .12, .07), (.14, .12, .1)):
        k.tube('glow', circle(r, .9085, k.hi(32, 12), (x, z)), .0022, closed=True, sides=4)
    k.box('steel', (.59, .1, .02), (0, .755, D / 2 - .012), .003)
    for i in range(5):
        k.cyl('metal', .017, .022, (-.2 + i * .1, .805, D / 2 - .002), .004, turn=(90, 0, 0), segs=20)
    k.box('glass', (.59, .5, .022), (0, .245, D / 2 - .012), .003)
    k.tube('metal', [(-.24, .7, D / 2 + .035), (.24, .7, D / 2 + .035)], .009)
    for x in (-.22, .22):
        k.tube('metal', [(x, .7, D / 2), (x, .7, D / 2 + .035)], .006, sides=8)
    front(k, 0, .1, .6, .14, bar='')


@piece('kit-oven-tall', 'kitchen', {**not_('top'), 'glass': BLACK, 'steel': STEEL, 'light': ('light', '#ffd9a0')}, act='light', light=[0, 1.05, .35, .25, '#ffcf94', .6])
def _(k):
    k.box('body', (.6, 2.3, D - .03), (0, 0, -.015), .002)
    front(k, 0, .1, .6, .55)
    front(k, 0, 1.72, .6, .58, bar='')
    for y, h in ((.68, .58), (1.28, .4)):
        k.box('glass', (.592, h, .022), (0, y, D / 2 - .012), .003)
        k.box('steel', (.592, .012, .026), (0, y + h - .012, D / 2 - .01), .002)
        k.tube('metal', [(-.23, y + h - .12, D / 2 + .04), (.23, y + h - .12, D / 2 + .04)], .009)
        for x in (-.21, .21):
            k.tube('metal', [(x, y + h - .12, D / 2), (x, y + h - .12, D / 2 + .04)], .006, sides=8)
        k.box('light', (.06, .016, .003), (0, y + h - .06, D / 2 + .0005), .001)


@piece('kit-pantry', 'kitchen', not_('top'))
def _(k):
    k.box('body', (.6, 2.3, D - .03), (0, 0, -.015), .002)
    front(k, 0, .1, .6, 1.3, bar='')
    front(k, 0, 1.4, .6, .9, bar='')
    k.box('metal', (.014, .5, .022), (.255, .82, D / 2 + .008), .005)
    k.box('metal', (.014, .3, .022), (.255, 1.46, D / 2 + .008), .005)


@piece('kit-fridge', 'kitchen', {'front': ('brushed', '#b9bdc2'), 'metal': CHROME, 'glass': BLACK}, act='open')
def _(k):
    w, h, d = .92, 1.82, .7
    k.box('glass', (w - .02, .05, d - .06), (0, 0, -.02), .002)
    k.box('front', (w, h - .05, d - .06), (0, .05, -.03), .004)
    for s in (-1, 1):
        k.box('front', (w / 2 - .003, 1.1, .055), (s * w / 4, .71, d / 2 - .0275), .008)
        k.tube('metal', [(s * .04, .9, d / 2 + .04), (s * .04, 1.6, d / 2 + .04)], .011)
        for y in (.93, 1.57):
            k.tube('metal', [(s * .04, y, d / 2), (s * .04, y, d / 2 + .04)], .008, sides=8)
    for y, hh in ((.06, .3), (.365, .34)):
        k.box('front', (w - .002, hh, .055), (0, y, d / 2 - .0275), .008)
        k.tube('metal', [(-.33, y + hh - .05, d / 2 + .04), (.33, y + hh - .05, d / 2 + .04)], .011)
        for x in (-.3, .3):
            k.tube('metal', [(x, y + hh - .05, d / 2), (x, y + hh - .05, d / 2 + .04)], .008, sides=8)
    k.box('glass', (.2, .3, .006), (-.24, 1.2, d / 2 + .0005), .002)


@piece('kit-dishwasher', 'kitchen', {**not_('front'), 'steel': STEEL}, top=.9, act='run')
def _(k):
    base(k, .6)
    k.box('steel', (.592, .75, .022), (0, .105, D / 2 - .012), .003)
    k.box('metal', (.4, .014, .03), (0, .76, D / 2 + .01), .005)


@piece('kit-wall', 'kitchen', not_('top'), place='wall', mount=1.45)
def _(k):
    k.box('body', (.8, .75, .33), (0, 0, .165), .002)
    for s in (-1, 1):
        k.box('front', (.396, .745, .02), (s * .2, .0025, .34), .003, grain='y')
        k.box('metal', (.012, .14, .02), (s * .03, .05, .358), .004)


@piece('kit-shelf', 'kitchen', {'wood': WALNUT, 'metal': BRASS, 'decor': CERAMIC, 'glass': ('ceramic', '#8fa596')}, place='wall', mount=1.45)
def _(k):
    for y in (0, .36):
        k.box('wood', (1.2, .032, .24), (0, y, .12), .004)
        for x in (-.45, .45):
            k.box('metal', (.012, .1, .012), (x, y - .1, .006), .001)
            k.box('metal', (.012, .012, .2), (x, y - .012, .1), .001)
    for i in range(3):
        k.turned('decor', [(0, 0), (.05, 0), (.075, .045), (.07, .046), (.047, .008), (0, .008)], (-.42, .032 + i * .02, .12), 28)
    for i in range(3):
        k.turned('glass', [(0, 0), (.032, 0), (.036, .1), (.032, .1), (.028, .008), (0, .008)], (-.18 + i * .1, .032, .12), 24)
    for i in range(5):
        k.turned('decor', [(0, 0), (.06, 0), (.12, .014), (.12, .018), (.06, .006), (0, .006)], (.36, .392 + i * .008, .12), 32)
    k.turned('glass', [(0, 0), (.06, 0), (.07, .06), (.055, .16), (.03, .19), (.035, .21), (.028, .21), (.022, .19)], (-.3, .392, .12), 28)
    k.turned('decor', [(0, 0), (.045, 0), (.05, .08), (.04, .13), (.046, .15), (.038, .15), (.034, .13)], (.42, .032, .12), 28)


@piece('kit-hood', 'kitchen', {'metal': ('brushed', '#c4c7cb'), 'light': ('light', '#ffe7c4')}, place='wall', mount=1.6, act='light', light=[0, -.05, .28, .4, '#ffe0b8', 3])
def _(k):
    k.slab('metal', rounded_rect(.9, .5, .012, 3), .06, (0, 0, .25), .006, grain='x')
    k.box('metal', (.3, .95, .28), (0, .06, .14), .004)
    for x in (-.25, .25):
        k.cyl('light', .03, .003, (x, -.002, .3), .001, segs=20)


@piece('kit-island', 'kitchen', {**KIT, 'front': ('slats', '#c9a27a')}, top=.92)
def _(k):
    w, d = 2.2, 1.0
    k.box('body', (w - .12, .1, .62), (0, 0, -.13), .002)
    k.box('front', (w - .04, .78, .68), (0, .1, -.12), .003, grain='y')
    k.box('top', (w, .04, d), (0, .88, 0), .005, grain='x')
    for s in (-1, 1):
        k.box('top', (.04, .88, d), (s * (w / 2 - .02), 0, 0), .004, grain='y')
    for i in range(3):
        for j, (y, h) in enumerate(((.12, .36), (.49, .37))):
            k.box('body', (.68, h, .02), ((i - 1) * .7, y, -.465), .003, grain='y')
            k.box('metal', (.2, .012, .02), ((i - 1) * .7, y + h - .05, -.483), .004)


@piece('coffee-machine', 'kitchen', {'body': STEEL, 'dark': ('plastic', '#17181a'), 'light': ('light', '#ffffff')}, place='top', act='run')
def _(k):
    k.box('body', (.3, .05, .38), (0, 0, 0), .01)
    k.box('body', (.3, .33, .17), (0, .05, -.105), .012)
    k.box('body', (.3, .12, .3), (0, .26, -.02), .014)
    k.box('dark', (.26, .008, .19), (0, .05, .08), .002)
    k.cyl('dark', .034, .05, (0, .21, .06), .004)
    k.tube('dark', [(0, .215, .08), (0, .21, .22)], .011)
    k.tube('body', curve([(.11, .26, .08), (.13, .2, .12), (.13, .11, .13)], 9), .005)
    for i in range(3):
        k.cyl('light', .008, .002, (-.07 + i * .07, .32, .13), .0005, turn=(90, 0, 0), segs=14)
    for x in (-.07, .07):
        k.turned('dark', [(0, 0), (.028, 0), (.034, .05), (.03, .05), (.024, .008)], (x, .38, -.08), 20)


@piece('kettle', 'kitchen', {'body': ('paint', '#e8e2d6'), 'metal': BRASS, 'dark': ('plastic', '#1b1b1d')}, place='top', act='run')
def _(k):
    k.turned('dark', [(0, 0), (.085, 0), (.085, .018), (0, .018)], segs=36)
    k.turned('body', [(0, .02), (.08, .02), (.084, .03), (.07, .12), (.052, .17), (.05, .175), (0, .185)], segs=40, crease=50)
    k.turned('metal', [(0, .185), (.012, .188), (.014, .205), (0, .21)], segs=20)
    k.tube('metal', curve([(.06, .07, 0), (.12, .11, 0), (.12, .18, 0), (.16, .2, 0)], 14), np.linspace(.01, .006, 14))
    k.tube('dark', curve([(-.052, .165, 0), (-.12, .175, 0), (-.13, .11, 0), (-.1, .06, 0)], 14), .009)


# ---- bath ------------------------------------------------------------------------------------------------------------

@piece('toilet', 'bath', {'ceramic': CERAMIC, 'metal': CHROME}, seats=[[0, .44, .1, 0, 'sit']])
def _(k):
    ring = lambda w, d, c: ellipse(w, d, k.hi(44, 18), 2.5) + [0, c]
    k.slab('ceramic', ring(.36, .54, .06), .1, (0, .3, 0), .03)
    k.slab('ceramic', ring(.27, .42, .02), .16, (0, .16, 0), .05)
    k.slab('ceramic', ring(.37, .47, .1), .018, (0, .402, 0), .008)
    k.slab('ceramic', ring(.37, .47, .1), .018, (0, .422, 0), .008)
    k.box('ceramic', (.42, 1.05, .12), (0, 0, -.27), .01)
    k.box('metal', (.2, .12, .006), (0, .82, -.207), .002)
    for x in (-.045, .05):
        k.box('ceramic', (.085 if x < 0 else .07, .09, .004), (x, .835, -.203), .001)


@piece('vanity', 'bath', {'wood': OAK, 'top': ('microcement', '#efece6'), 'ceramic': CERAMIC, 'metal': DARK}, place='wall', mount=.42, act='tap', water=[-.32, .7, .3, .15])
def _(k):
    w, d = 1.3, .5
    k.box('wood', (w, .4, d), (0, 0, d / 2), .004, grain='x')
    for s in (-1, 1):
        k.box('wood', (w / 2 - .006, .385, .018), (s * w / 4, .006, d), .003, grain='x')
    k.box('top', (w + .02, .025, d + .02), (0, .4, d / 2 + .01), .004)
    for s in (-1, 1):
        x = s * .32
        k.turned('ceramic', [(0, 0), (.13, 0), (.18, .04), (.2, .115), (.195, .12), (.188, .115), (.165, .045), (.1, .022), (0, .018)], (x, .425, .27), 48)
        k.cyl('metal', .018, .006, (x, .443, .27), .002, segs=18)
        k.tube('metal', curve([(x, .425, .06), (x, .66, .06), (x, .69, .1), (x, .685, .2), (x, .665, .21)], k.hi(20, 8)), .01)
        k.tube('metal', [(x + .01, .6, .06), (x + .06, .62, .06)], .005)


@piece('mirror-round', 'bath', {'mirror': ('mirror', '#ffffff'), 'metal': BRASS, 'light': ('light', '#ffeeda')}, place='wall', mount=1.2, act='light', light=[0, .4, .15, .5, '#ffe9d0', 4])
def _(k):
    k.cyl('metal', .4, .03, (0, .4, .012), .004, segs=64, turn=(90, 0, 0))
    k.cyl('mirror', .386, .002, (0, .4, .0415), .0008, segs=64, turn=(90, 0, 0))
    k.tube('light', np.stack([circle(.405, 0, k.hi(64, 24))[:, 0], .4 + circle(.405, 0, k.hi(64, 24))[:, 2], np.full(k.hi(64, 24), .01)], 1), .008, closed=True, sides=6)


@piece('mirror-floor', 'bedroom', {'mirror': ('mirror', '#ffffff'), 'wood': OAK})
def _(k):
    w, h = .8, 1.9
    t = (-6, 0, 0)
    for s in (-1, 1):
        k.box('wood', (.035, h, .035), (s * (w / 2 - .0175), 0, .0), .005, grain='y').move((0, 0, .1), t)
    for y in (0, h - .035):
        k.box('wood', (w - .07, .035, .035), (0, y, 0), .005, grain='x').move((0, 0, .1), t)
    k.box('mirror', (w - .07, h - .07, .006), (0, .035, .004), .001).move((0, 0, .1), t)
    k.box('wood', (w - .06, h - .06, .008), (0, .03, -.01), .001).move((0, 0, .1), t)


@piece('bathtub', 'bath', {'ceramic': CERAMIC, 'metal': BRASS, 'water': ('water', '#cfe9ea')}, seats=[[0, .3, .1, 90, 'lie']], act='water', water=[.0, .9, -.32, .4])
def _(k):
    n = k.hi(60, 22)
    a = np.linspace(0, math.tau, n + 1)
    prof = [(.72, 0), (.74, .01), (.82, .15), (.93, .4), (1.0, .57), (1.0, .585), (.985, .592), (.965, .585), (.955, .56), (.88, .36), (.78, .17), (.6, .11), (.3, .1), (0, .1)]

    def tub(u, v):
        t = v * (len(prof) - 1)
        i = np.minimum(t.astype(int), len(prof) - 2)
        P = np.array(prof)
        f = (t - i)[..., None]
        q = P[i] * (1 - f) + P[i + 1] * f
        ang = -u * math.tau
        c, s = np.cos(ang), np.sin(ang)
        e = 2 / 2.5
        x, z = np.sign(c) * np.abs(c) ** e * .86 * q[..., 0], np.sign(s) * np.abs(s) ** e * .39 * q[..., 0]
        lift = .06 * np.abs(c) ** 3 * np.clip(q[..., 1] / .58, 0, 1) ** 3
        return np.stack([x, q[..., 1] + lift, z], -1)
    k.sheet('ceramic', tub, 72, len(prof) * 3 - 2, two=False)
    k.slab('water', ellipse(1.56, .68, k.hi(48, 20), 2.5), .004, (0, .4, 0), .001)
    k.tube('metal', [(-.1, 0, -.48), (-.1, .92, -.48)], .012)
    k.tube('metal', [(.1, 0, -.48), (.1, .92, -.48)], .012)
    k.tube('metal', [(-.16, .92, -.48), (.16, .92, -.48)], .022)
    k.tube('metal', curve([(0, .93, -.48), (0, 1.02, -.46), (0, 1.02, -.34), (0, .95, -.31)], 16), .013)


@piece('shower', 'bath', {'metal': DARK, 'glass': ('glass', '#dfeef0'), 'tray': ('microcement', '#d9d5cd')}, act='water', water=[0, 2.12, -.1, 2.05])
def _(k):
    k.box('tray', (1.2, .035, .95), (0, 0, 0), .006)
    k.box('metal', (.6, .004, .05), (0, .035, -.38), .001)
    k.box('glass', (1.14, 2.0, .01), (.03, .035, .46), .002)
    k.box('metal', (.02, 2.02, .025), (-.55, .035, .46), .003)
    k.box('metal', (.02, .02, .92), (-.55, 2.035, 0), .003)
    k.tube('metal', [(0, .95, -.45), (0, 2.18, -.45)], .012)
    k.tube('metal', curve([(0, 2.18, -.45), (0, 2.22, -.4), (0, 2.22, -.2), (0, 2.2, -.1)], 12), .012)
    k.cyl('metal', .15, .012, (0, 2.17, -.1), .003, segs=40)
    k.box('metal', (.26, .05, .05), (0, .95, -.44), .008)
    k.tube('metal', [(.09, 1.25, -.45), (.09, 1.45, -.41)], .013)


@piece('towel-rail', 'bath', {'metal': DARK, 'towel': ('knit', '#e9e2d6')}, place='wall', mount=.7)
def _(k):
    for x in (-.25, .25):
        k.tube('metal', [(x, 0, .06), (x, 1.1, .06)], .013)
        for y in (.1, 1.0):
            k.tube('metal', [(x, y, 0), (x, y, .06)], .01, sides=8)
    for i in range(9):
        k.tube('metal', [(-.25, .05 + i * .125, .06), (.25, .05 + i * .125, .06)], .009, sides=8)
    k.sheet('towel', lambda u, v: np.stack([(u - .5) * .4, .55 + .022 * np.sin(np.clip(v * 3 - 1, 0, 1) * math.pi) + .125 * 0 + np.where(v < .5, -(.5 - v) * .9, -(v - .5) * .9) + .02, .06 + np.where(v < .5, -.02, .02) + .006 * np.sin(u * 22)], -1), 26, 24)


@piece('washer', 'bath', {'body': ('paint', '#f1f0ec'), 'glass': BLACK, 'metal': CHROME, 'light': ('light', '#bfe3ff')}, top=.85, act='run')
def _(k):
    k.box('body', (.6, .85, .6), (0, 0, 0), .012)
    k.tube('metal', np.stack([circle(.2, 0, k.hi(48, 18))[:, 0], .42 + circle(.2, 0, k.hi(48, 18))[:, 2], np.full(k.hi(48, 18), .303)], 1), .018, closed=True, sides=10)
    k.turned('glass', [(0, .035), (.1, .03), (.16, .012), (.185, 0)][::-1], (0, .42, .3), 40, (90, 0, 0), crease=60)
    k.box('body', (.17, .1, .006), (-.19, .72, .3), .002)
    k.cyl('metal', .032, .02, (0, .77, .3), .004, turn=(90, 0, 0), segs=28)
    k.box('glass', (.15, .06, .004), (.18, .74, .3), .001)
    k.box('light', (.05, .018, .002), (.18, .76, .303), .0005)


# ---- electronics -----------------------------------------------------------------------------------------------------

@piece('tv-65', 'tech', {'frame': ('blackmetal', '#101113'), 'screen': ('screen', '#0b0d12')}, place='wall', mount=1.0, act='tv', screen=[1.44, .81, .04], light=[0, .4, .3, .9, '#8fb4ff', 2])
def _(k):
    k.box('frame', (1.47, .845, .035), (0, 0, .02), .004)
    k.box('screen', (1.445, .813, .003), (0, .018, .0385), .0005)


@piece('tv-stand', 'tech', {'frame': ('blackmetal', '#101113'), 'screen': ('screen', '#0b0d12')}, act='tv', place='top', screen=[1.22, .69, .03], light=[0, .5, .3, .8, '#8fb4ff', 2])
def _(k):
    k.box('frame', (1.24, .715, .03), (0, .06, 0), .004)
    k.box('screen', (1.222, .69, .003), (0, .075, .0155), .0005)
    for s in (-1, 1):
        k.tube('frame', [(s * .42, .08, 0), (s * .5, .004, .12)], .007)
        k.tube('frame', [(s * .42, .08, 0), (s * .5, .004, -.12)], .007)


@piece('projector-screen', 'tech', {'frame': DARK, 'screen': ('screen', '#e9e9e6')}, place='wall', mount=.7, act='tv', screen=[2.84, 1.6, .03], light=[0, .8, .5, 1.6, '#a9c4ff', 4])
def _(k):
    k.box('frame', (2.96, .06, .06), (0, 1.68, .03), .006)
    k.box('frame', (2.92, 1.68, .012), (0, 0, .02), .002)
    k.box('screen', (2.84, 1.6, .003), (0, .04, .0265), .0005)


@piece('soundbar', 'tech', {'body': ('knit', '#26272b'), 'metal': DARK}, place='top', act='music')
def _(k):
    k.box('body', (1.0, .065, .1), (0, .004, 0), .028)
    for s in (-1, 1):
        k.box('metal', (.006, .067, .102), (s * .5, .003, 0), .003)


@piece('speaker-floor', 'tech', {'body': WALNUT, 'cone': ('plastic', '#1b1c1f'), 'metal': CHROME}, act='music')
def _(k):
    k.box('cone', (.26, .02, .32), (0, 0, 0), .004)
    k.box('body', (.22, 1.02, .28), (0, .02, 0), .014, grain='y')
    k.box('cone', (.2, .98, .008), (0, .04, .14), .003)
    for y, r in ((.9, .03), (.72, .075), (.5, .085), (.27, .085)):
        k.turned('metal', [(r + .008, 0), (r + .006, .004), (r, .003)], (0, y, .144), 36, (90, 0, 0))
        k.turned('cone', [(r, .002), (r * .85, .006), (r * .35, -.012), (r * .3, -.004), (0, .002)], (0, y, .145), 32, (90, 0, 0), crease=50)


@piece('speaker-smart', 'tech', {'body': ('knit', '#d8d4cc'), 'light': ('light', '#7fd0ff')}, place='top', act='music')
def _(k):
    k.turned('body', [(0, 0), (.055, 0), (.07, .015), (.075, .06), (.068, .11), (.05, .135), (0, .138)], segs=40, crease=60)
    k.tube('light', circle(.035, .137, k.hi(32, 12)), .0025, closed=True, sides=5)


@piece('pc-setup', 'tech', {'frame': ('blackmetal', '#141518'), 'screen': ('screen', '#0b0d12'), 'keys': ('plastic', '#e7e5df'), 'metal': ('brushed', '#c7cace')}, place='top', act='pc', screen=[.78, .33, .02], light=[0, .35, .2, .5, '#9fc0ff', 1])
def _(k):
    f = lambda p: p + np.stack([0 * p[:, 0], 0 * p[:, 0], .35 * p[:, 0] ** 2], 1)
    k.box('frame', (.82, .37, .02), (0, 0, 0), .006, fine=9, fn=f).move((0, .14, -.12))
    k.box('screen', (.795, .335, .003), (0, 0, 0), .0005, fine=11, fn=f).move((0, .162, -.108))
    k.box('metal', (.045, .3, .02), (0, .01, -.145), .005)
    k.box('metal', (.26, .01, .19), (0, 0, -.12), .004)
    k.box('metal', (.36, .014, .13), (-.04, 0, .16), .005)
    n, m = k.hi(14, 0), 5
    for i in range(n):
        for j in range(m):
            if j == 4 and 3 < i < 10:
                continue
            k.box('keys', (.0215, .005, .0205), (-.04 - .161 + i * .0248, .014, .108 + j * .0255), .0015)
    k.box('keys', (.143, .005, .0205), (-.04 - .0002, .014, .108 + 4 * .0255), .0015) if n else k.box('keys', (.34, .005, .12), (-.04, .014, .16), .001)
    k.cushion('keys', (.062, .032, .105), (.24, 0, .16), r=.014, crown=.004, wrinkle=0)


@piece('pc-tower', 'tech', {'body': ('blackmetal', '#121316'), 'glass': ('glass', '#30343c'), 'light': ('light', '#8a5cff')}, act='light', light=[.15, .25, .1, .4, '#8a5cff', 2])
def _(k):
    k.box('body', (.21, .46, .02), (0, .01, -.21), .004)
    k.box('body', (.21, .02, .44), (0, .01, 0), .004)
    k.box('body', (.21, .02, .44), (0, .45, 0), .004)
    k.box('body', (.012, .44, .44), (-.099, .02, 0), .003)
    k.box('glass', (.005, .42, .4), (.1, .03, .0), .001)
    k.box('body', (.16, .1, .4), (-.01, .03, 0), .003)
    k.box('body', (.03, .11, .27), (.0, .22, -.04), .006)
    for y in (.09, .23, .37):
        k.tube('light', np.stack([circle(.057, 0, k.hi(32, 14))[:, 0], y + circle(.057, 0, k.hi(32, 14))[:, 2], np.full(k.hi(32, 14), .205)], 1), .005, closed=True, sides=6)
        k.cyl('body', .02, .012, (0, y, .2), .003, turn=(90, 0, 0), segs=18)
        for i in range(k.hi(7, 0)):
            a = i / 7 * math.tau
            k.box('body', (.05, .012, .003), (0, 0, 0), .001, turn=(25, 0, 0)).move((math.cos(a) * .035, y + math.sin(a) * .035, .205), (0, 0, math.degrees(a)))


@piece('game-console', 'gaming', {'body': ('paint', '#f4f4f2'), 'dark': BLACK, 'light': ('light', '#5fa8ff')}, place='top', act='run')
def _(k):
    k.box('dark', (.1, .012, .1), (0, 0, 0), .004)
    k.box('dark', (.05, .37, .24), (0, .012, 0), .01)
    for s in (-1, 1):
        k.box('body', (.012, .39, .26), (0, 0, 0), .005, fine=8, fn=lambda p, s=s: p + np.stack([s * .015 * (p[:, 1] / .19) ** 2, 0 * p[:, 0], 0 * p[:, 0]], 1)).move((s * .032, .01, 0))
        k.box('light', (.002, .3, .003), (s * .026, .06, .121), .0005)


# ---- lamps -----------------------------------------------------------------------------------------------------------
WARM = ('light', '#ffd9a6')


def lamp(x, y, z, r, power, col='#ffcf96'):
    return [x, y, z, r, col, power]


@piece('lamp-arc', 'light', {'metal': BRASS, 'base': ('nero', '#ffffff'), 'shade': ('blackmetal', '#1c1c1e'), 'bulb': WARM}, act='light', light=lamp(1.05, 1.62, 0, .5, 9))
def _(k):
    k.cyl('base', .17, .06, (-.35, 0, 0), .01, segs=48)
    k.tube('metal', curve([(-.35, .05, 0), (-.35, 1.2, 0), (-.05, 2.0, 0), (.6, 2.12, 0), (1.05, 1.8, 0)], k.hi(40, 14)), .011)
    k.turned('shade', [(.02, .16), (.09, .15), (.17, .08), (.2, 0), (.195, 0), (.165, .076), (.088, .143), (.02, .15)][::-1], (1.05, 1.64, 0), 44, crease=60)
    k.turned('bulb', [(0, 0), (.035, .012), (.05, .045), (.035, .08), (.012, .1)], (1.05, 1.65, 0), 24, crease=80)


@piece('lamp-tripod', 'light', {'wood': WALNUT, 'shade': ('shade', '#f4ead8'), 'metal': BRASS}, act='light', light=lamp(0, 1.38, 0, .5, 8))
def _(k):
    for i in range(3):
        a = i / 3 * math.tau
        k.tube('wood', [(math.sin(a) * .3, 0, math.cos(a) * .3), (math.sin(a) * .025, 1.18, math.cos(a) * .025)], [.011, .015])
    k.cyl('metal', .04, .04, (0, 1.16, 0), .006)
    k.turned('shade', [(.23, 0), (.2, .32), (.198, .32), (.228, 0)][::-1], (0, 1.2, 0), 48)


@piece('lamp-table', 'light', {'base': ('ceramic', '#c8b8a2'), 'shade': ('shade', '#f6eddc'), 'metal': BRASS}, place='top', act='light', light=lamp(0, .38, 0, .28, 3.2))
def _(k):
    k.turned('base', [(0, 0), (.055, 0), (.06, .006), (.1, .06), (.105, .1), (.08, .16), (.035, .2), (.022, .225), (0, .225)], segs=44, crease=60)
    k.cyl('metal', .009, .06, (0, .22, 0), .002, segs=16)
    k.turned('shade', [(.16, 0), (.11, .2), (.108, .2), (.158, 0)][::-1], (0, .27, 0), 48)


@piece('lamp-mushroom', 'light', {'body': ('shade', '#fbf6ec'), 'base': ('paint', '#f3efe6')}, place='top', act='light', light=lamp(0, .22, 0, .26, 2.6))
def _(k):
    k.turned('base', [(0, 0), (.06, 0), (.065, .008), (.045, .05), (.032, .12), (.034, .19), (0, .19)], segs=40, crease=60)
    k.turned('body', [(0, .165), (.1, .165), (.135, .175), (.14, .19), (.12, .24), (.07, .275), (0, .288)], segs=48, crease=75)


@piece('lamp-desk', 'light', {'metal': DARK, 'bulb': WARM}, place='top', act='light', light=lamp(.24, .4, .0, .3, 3))
def _(k):
    k.cyl('metal', .085, .016, (-.12, 0, 0), .004, segs=40)
    k.tube('metal', [(-.12, .01, 0), (-.16, .32, 0)], .006)
    k.tube('metal', [(-.16, .32, 0), (.14, .47, 0)], .006)
    k.turned('metal', [(.016, .09), (.024, .088), (.05, 0), (.047, 0), (.016, .084)][::-1], (.2, .4, 0), 32, (0, 0, 14))
    k.cyl('bulb', .036, .004, (.2, .405, 0), .001, segs=24)


def cord(k, y0, y1, x=0, z=0):
    k.tube('metal', [(x, y0, z), (x, y1, z)], .0025, sides=6, caps=False)


@piece('pendant-dome', 'light', {'shade': ('paint', '#2d3a35'), 'inside': ('paint', '#f2e6cf'), 'metal': BRASS, 'bulb': WARM}, place='ceiling', act='light', light=lamp(0, -1.0, 0, .5, 9))
def _(k):
    k.cyl('metal', .055, .025, (0, -.025, 0), .004)
    cord(k, -.75, -.02)
    k.cyl('metal', .022, .07, (0, -.77, 0), .004)
    pr = [(.02, -.77), (.07, -.775), (.15, -.82), (.21, -.9), (.225, -.98)]
    k.turned('shade', pr[::-1], segs=52, crease=60)
    k.turned('inside', [(r - .004, y - .002) for r, y in pr], segs=52, crease=60)
    k.turned('bulb', [(0, -.96), (.035, -.948), (.048, -.915), (.034, -.88), (.014, -.86)], segs=24, crease=80)


@piece('pendant-trio', 'light', {'glass': ('shade', '#fff4e2'), 'metal': BRASS}, place='ceiling', act='light', light=lamp(0, -.95, 0, .5, 9))
def _(k):
    k.box('metal', (.9, .025, .06), (0, -.025, 0), .006)
    for x, y in ((-.36, -.8), (0, -1.0), (.36, -.88)):
        cord(k, y, -.02, x)
        k.cyl('metal', .02, .05, (x, y - .03, 0), .003)
        k.turned('glass', [(0, -.2), (.05, -.193), (.085, -.165), (.1, -.115), (.09, -.065), (.06, -.03), (.02, -.015)], (x, y, 0), 36, crease=70)


@piece('pendant-linear', 'light', {'metal': DARK, 'light': ('light', '#ffe2b8')}, place='ceiling', act='light', light=lamp(0, -1.05, 0, .9, 10))
def _(k):
    k.box('metal', (.3, .025, .06), (0, -.025, 0), .005)
    for x in (-.6, .6):
        k.tube('metal', [(x * .2, -.02, 0), (x, -1.0, 0)], .0025, sides=6)
    k.box('metal', (1.5, .045, .035), (0, -1.03, 0), .004)
    k.box('light', (1.47, .008, .026), (0, -1.036, 0), .002)


@piece('pendant-rings', 'light', {'metal': BRASS, 'light': ('light', '#ffe6c4')}, place='ceiling', act='light', light=lamp(0, -.95, 0, .7, 14))
def _(k):
    k.cyl('metal', .09, .03, (0, -.03, 0), .005)
    for r, y, tx, tz in ((.45, -.85, 8, 0), (.32, -1.02, -10, 6), (.2, -.72, 5, -14)):
        n = k.hi(60, 20)
        for slot, rr, dy, rad in (('metal', r, 0, .014), ('light', r, -.014, .009)):
            k.tube(slot, circle(rr, dy, n), rad, closed=True, sides=8).move((0, y, 0), (tx, 0, tz))
        for i in range(3):
            a = i / 3 * math.tau
            q = np.array([[math.sin(a) * r, 0, math.cos(a) * r]])
            from kit import rot
            q = (q @ rot(tx, 0, tz).T)[0] + [0, y, 0]
            k.tube('metal', [q, (0, -.03, 0)], .0015, sides=4)


@piece('pendant-rattan', 'light', {'shade': ('jute', '#c99f68'), 'metal': DARK, 'bulb': WARM}, place='ceiling', act='light', light=lamp(0, -.95, 0, .5, 7))
def _(k):
    cord(k, -.7, 0)
    k.cyl('metal', .05, .02, (0, -.02, 0), .004)
    pr = curve([(.04, -.7), (.17, -.74), (.27, -.88), (.25, -1.02), (.2, -1.08)], 14)
    n = k.hi(40, 16)
    for i in range(n):
        a = i / n * math.tau
        for s in (-1, 1):
            tw = a + s * np.linspace(0, .9, len(pr))
            k.tube('shade', np.stack([np.sin(tw) * pr[:, 0], pr[:, 1], np.cos(tw) * pr[:, 0]], 1)[::1 if k.lod == 0 else 3], .0035, sides=4, caps=False)
    for i in (0, 6, 13):
        k.tube('shade', circle(pr[i][0], pr[i][1], k.hi(40, 16)), .007, closed=True, sides=6)
    k.turned('bulb', [(0, -.95), (.045, -.935), (.06, -.89), (.04, -.845), (.015, -.82)], segs=24, crease=80)


@piece('lamp-ceiling', 'light', {'shade': ('shade', '#fbf5ea'), 'metal': OAK}, place='ceiling', act='light', light=lamp(0, -.2, 0, .5, 9))
def _(k):
    k.cyl('metal', .24, .03, (0, -.03, 0), .005, segs=52)
    k.cyl('shade', .22, .07, (0, -.1, 0), .025, segs=52)


@piece('spot-track', 'light', {'metal': DARK, 'light': ('light', '#ffeed6')}, place='ceiling', act='light', light=lamp(0, -.25, 0, .7, 10))
def _(k):
    k.box('metal', (1.5, .022, .035), (0, -.022, 0), .003)
    for i, (rx, rz) in enumerate(((28, 12), (-24, -8), (26, -14), (-22, 10))):
        x = -.57 + i * .38
        k.cyl('metal', .008, .05, (x, -.07, 0), .001, segs=12)
        k.turned('metal', [(.03, 0), (.032, .003), (.032, .11), (.02, .12), (0, .12)], segs=26).move((0, -.09, 0)).move((x, -.08, 0), (rx, 0, rz))
        k.cyl('light', .028, .003, (0, -.0885, 0), .001, segs=24).move((x, -.08, 0), (rx, 0, rz))


@piece('spot-recessed', 'light', {'metal': ('paint', '#f5f4f0'), 'light': ('light', '#ffeed6')}, place='ceiling', act='light', light=lamp(0, -.08, 0, .35, 5))
def _(k):
    k.turned('metal', [(.036, -.002), (.045, -.006), (.05, -.003), (.05, 0)], segs=36, crease=20)
    k.cyl('light', .036, .002, (0, -.004, 0), .0005, segs=30)


@piece('sconce-dual', 'light', {'metal': BRASS, 'light': ('light', '#ffe0b4')}, place='wall', mount=1.6, act='light', light=lamp(0, .1, .14, .35, 4))
def _(k):
    k.box('metal', (.06, .1, .012), (0, .05, .006), .003)
    k.cyl('metal', .035, .2, (0, 0, .07), .004, segs=36)
    for y in (-.002, .2):
        k.cyl('light', .029, .003, (0, y - .0005, .07), .0005, segs=28)


@piece('sconce-globe', 'light', {'metal': DARK, 'glass': ('shade', '#fff3df')}, place='wall', mount=1.55, act='light', light=lamp(0, .1, .16, .3, 4))
def _(k):
    k.cyl('metal', .045, .015, (0, .1, 0), .003, turn=(90, 0, 0))
    k.tube('metal', curve([(0, .1, .01), (0, .1, .1), (0, .06, .14), (0, .0, .14)], 12)[:9], .006)
    k.turned('glass', [(0, .0), (.04, .008), (.068, .04), (.075, .075), (.06, .12), (.03, .143), (0, .15)], (0, .03, .14), 36, crease=75)


@piece('led-strip', 'light', {'light': ('light', '#ffd7a0')}, place='wall', mount=2.5, act='light', light=lamp(0, .05, .1, .9, 6))
def _(k):
    k.box('light', (2.0, .012, .012), (0, 0, .006), .002)


@piece('neon-ring', 'light', {'light': ('light', '#ff9f6b'), 'metal': DARK}, place='wall', mount=1.3, act='light', light=lamp(0, .45, .15, .5, 5, '#ff9f6b'))
def _(k):
    n = k.hi(64, 24)
    c = circle(.45, 0, n)
    k.tube('light', np.stack([c[:, 0], .45 + c[:, 2], np.full(n, .035)], 1), .011, closed=True, sides=8)
    for i in range(3):
        a = i / 3 * math.tau + .5
        k.cyl('metal', .006, .035, (math.sin(a) * .45, .45 + math.cos(a) * .45, 0), .001, turn=(90, 0, 0), segs=10)


# ---- decoration ------------------------------------------------------------------------------------------------------

def rug(k, slot, ring, h=.014):
    k.slab(slot, ring, h, (0, 0, 0), .006, grain='x')


piece('rug-rect', 'decor', {'rug': ('carpet', '#d9d0c1'), 'edge': ('linen', '#b9ab95')}, step=True)(lambda k: (rug(k, 'rug', rounded_rect(2.9, 1.9, .02, 2)), rug(k, 'edge', rounded_rect(3.0, 2.0, .025, 2), .009)))
piece('rug-round', 'decor', {'rug': ('jute', '#cdb083')}, step=True)(lambda k: rug(k, 'rug', ellipse(2.2, 2.2, k.hi(72, 30))))
piece('rug-runner', 'decor', {'rug': ('tweed', '#8b8f8a'), 'edge': ('linen', '#5c615d')}, step=True)(lambda k: (rug(k, 'rug', rounded_rect(2.34, .74, .01, 2)), rug(k, 'edge', rounded_rect(2.4, .8, .015, 2), .009)))
piece('rug-organic', 'decor', {'rug': ('boucle', '#efe7da')}, step=True)(lambda k: rug(k, 'rug', np.stack([np.cos(a := np.linspace(0, math.tau, k.hi(72, 30), endpoint=False)) * (1.35 + .18 * np.sin(a * 2 + 1) + .1 * np.sin(a * 3)), np.sin(a) * (1.0 + .14 * np.sin(a * 2) + .1 * np.cos(a * 3 + 1))], 1), .022))
piece('hide-rug', 'decor', {'rug': ('velvet', '#c8bca9')}, step=True)(lambda k: rug(k, 'rug', np.stack([np.sin(a := np.linspace(0, math.tau, k.hi(90, 40), endpoint=False)) * (.72 + .22 * np.abs(np.cos(a * 2)) ** 3 + .05 * np.cos(a * 7)), np.cos(a) * (.95 + .18 * np.abs(np.cos(a * 2)) ** 3 + .04 * np.sin(a * 5))], 1), .007))


def curtain(k, w, h, open_=0.0):
    k.tube('metal', [(-w / 2 - .12, h + .03, .08), (w / 2 + .12, h + .03, .08)], .012)
    for s in (-1, 1):
        k.cyl('metal', .02, .03, (s * (w / 2 + .12) - s * .0, h + .015, .08), .006)
        k.tube('metal', [(s * w / 2, h + .03, 0), (s * w / 2, h + .03, .08)], .007, sides=8)
        L = w * (.26 if open_ else .5)

        def f(u, v, s=s, L=L):
            uu = u if s > 0 else 1 - u
            x = s * (w / 2 + .06 - uu * L * (1 - .06 * np.sin(v * math.pi)))
            z = .08 + (.034 + .012 * v) * np.sin(uu * L / (.075 if open_ else .11) * math.pi + .5 * np.sin(v * 2.4 + uu * 9))
            return np.stack([x, h + .01 - v * h * .997, z], -1)
        k.sheet('fabric', (lambda u, v, f=f: f(u, v)), 90, 9)


piece('curtain-open', 'decor', {'fabric': ('linen', '#e9e1d2'), 'metal': DARK}, place='wall', mount=0)(lambda k: curtain(k, 2.2, 2.5, 1))
piece('curtain-sheer', 'decor', {'fabric': ('sheer', '#fbf9f4'), 'metal': BRASS}, place='wall', mount=0)(lambda k: curtain(k, 2.2, 2.5, 0))


def art(k, w, h, m=.0):
    t, d = .022, .028
    for s in (-1, 1):
        k.box('frame', (t, h, d), (s * (w - t) / 2, 0, d / 2), .003, grain='y')
    for y in (0, h - t):
        k.box('frame', (w - 2 * t, t, d), (0, y, d / 2), .003, grain='x')
    k.box('mat', (w - 2 * t, h - 2 * t, .006), (0, t, .014), .0005)
    if m:
        k.box('art', (w - 2 * t - 2 * m, h - 2 * t - 2 * m, .003), (0, t + m, .0185), .0005)
    else:
        k.box('art', (w - 2 * t, h - 2 * t, .003), (0, t, .0185), .0005)


ART = {'frame': OAK, 'mat': ('paint', '#f7f5f0'), 'art': ('art1', '#ffffff')}
piece('art-large', 'decor', {**ART, 'art': ('art1', '#ffffff')}, place='wall', mount=1.15, art=[1.356, .856])(lambda k: art(k, 1.4, .9))
piece('art-portrait', 'decor', {**ART, 'frame': DARK, 'art': ('art2', '#ffffff')}, place='wall', mount=1.1, art=[.436, .636])(lambda k: art(k, .64, .84, .08))
piece('art-square', 'decor', {**ART, 'frame': BRASS, 'art': ('art3', '#ffffff')}, place='wall', mount=1.2, art=[.756, .756])(lambda k: art(k, .8, .8))


@piece('art-trio', 'decor', {**ART, 'art': ('art4', '#ffffff'), 'art2': ('art5', '#ffffff'), 'art3': ('art6', '#ffffff')}, place='wall', mount=1.25)
def _(k):
    for i, s in enumerate(('art', 'art2', 'art3')):
        q = type(k)(k.lod)
        art(q, .5, .7, .07)
        for slot, ps in q.slots.items():
            for p in ps:
                k.add(s if slot == 'art' else slot, p.move(((i - 1) * .58, 0, 0)))


@piece('wall-slats', 'decor', {'wood': OAK, 'back': ('knit', '#2a2a2c')}, place='wall', mount=0)
def _(k):
    n = k.hi(30, 30)
    k.box('back', (1.2, 2.6, .01), (0, 0, .005), .001)
    for i in range(n):
        k.box('wood', (.024, 2.6, .022), (-.58 + i * .04, 0, .021), .002 if k.lod == 0 else .0005, grain='y')


@piece('wall-panels', 'decor', {'panel': ('velvet', '#8d7f73')}, place='wall', mount=.3)
def _(k):
    for i in range(6):
        for j in range(2):
            k.box('panel', (.297, .597, .055), (-.75 + i * .3, j * .6, .0275), .026, grain='y')


@piece('fireplace', 'living', {'stone': ('marblebeige', '#ffffff'), 'dark': ('blackmetal', '#121213'), 'fire': ('fire', '#ff8a3a'), 'log': ('walnut', '#6b5a4c')}, act='fire', light=lamp(0, .45, .35, .7, 7, '#ff9a4d'), top=1.18)
def _(k):
    w = 1.6
    for s in (-1, 1):
        k.box('stone', (.3, 1.1, .4), (s * .65, 0, 0), .006, grain='y')
    k.box('stone', (1.0, .34, .4), (0, .76, 0), .006, grain='x')
    k.box('stone', (w + .12, .08, .5), (0, 1.1, .03), .012, grain='x')
    k.box('stone', (w, .06, .5), (0, 0, .05), .008, grain='x')
    k.box('dark', (1.0, .7, .02), (0, .06, -.18), .002)
    k.box('dark', (.94, .05, .2), (0, .06, -.02), .004)
    for i, (x, z, r) in enumerate(((-.18, -.02, 12), (.14, .02, -16), (0, -.05, 80))):
        k.tube('log', [(-.24, 0, 0), (0, .01, 0), (.24, 0, 0)], .045).move((x, .15 + (.07 if i == 2 else 0), z), (0, r if i < 2 else 14, 0))
    for i, x in enumerate((-.3, -.16, 0, .13, .29)):
        hgt = (.3, .42, .5, .4, .28)[i]
        for t in (0, 90):
            k.sheet('fire', lambda u, v, x=x, hgt=hgt: np.stack([(u - .5) * .3 * (1 - v * .3), v * hgt, 0 * u], -1), 3, 7, two=False).move((x, .12, -.03 + (i % 2) * .04), (0, t + i * 23, 0))


@piece('vase-tall', 'decor', {'body': ('ceramic', '#d9cdbd'), 'stem': ('walnut', '#a58e6d'), 'plume': ('plume', '#e7d3b1')})
def _(k):
    k.turned('body', [(0, 0), (.09, 0), (.13, .08), (.15, .22), (.12, .4), (.06, .52), (.05, .56), (.065, .6), (.055, .6), (.04, .56)], segs=48, crease=60)
    rng = np.random.default_rng(3)
    for i in range(k.hi(13, 8)):
        a, l, r = rng.uniform(0, 6.28), rng.uniform(.75, 1.05), rng.uniform(.12, .34)
        c = curve([(0, .5, 0), (math.sin(a) * r * .3, .5 + l * .5, math.cos(a) * r * .3), (math.sin(a) * r, .5 + l, math.cos(a) * r)], 10)
        k.tube('stem', c[:8], .0022, sides=4)
        q = curve(c[5:], 9)
        k.tube('plume', q, np.sin(np.linspace(.12, 1, 9) ** .8 * math.pi * .97) * .032 + .002, sides=7)


@piece('vase-set', 'decor', {'a': ('ceramic', '#efe8dc'), 'b': ('ceramic', '#5d6b60'), 'c': ('ceramic', '#b56f4d')}, place='top')
def _(k):
    k.turned('a', [(0, 0), (.05, 0), (.09, .07), (.085, .15), (.035, .22), (.028, .27), (.036, .29), (.028, .29), (.02, .27)], (-.09, 0, 0), 40, crease=60)
    k.turned('b', [(0, 0), (.04, 0), (.06, .04), (.055, .1), (.03, .14), (.033, .16), (.026, .16), (.022, .14)], (.05, 0, .05), 36, crease=60)
    k.turned('c', [(0, 0), (.05, 0), (.075, .03), (.075, .05), (.068, .05), (.05, .015)], (.12, 0, -.04), 36, crease=60)


@piece('book-stack', 'decor', {'a': ('paint', '#a4583c'), 'b': ('paint', '#e5dcc9'), 'c': ('paint', '#2f4756'), 'page': ('paint', '#f6f1e6')}, place='top')
def _(k):
    y = 0
    for i, (s, w, d, h, r) in enumerate((('c', .3, .22, .032, 4), ('b', .27, .2, .026, -7), ('a', .24, .17, .03, 9))):
        for part, size, at in ((s, (w, .003, d), (0, 0, 0)), (s, (w, .003, d), (0, h - .003, 0)), (s, (.004, h, d), (-w / 2 + .002, 0, 0)), ('page', (w - .012, h - .006, d - .012), (.002, .003, 0))):
            k.box(part, size, at, .001).move((0, y, 0), (0, r, 0))
        y += h


@piece('candles', 'decor', {'wax': ('wax', '#f6efe0'), 'tray': BRASS, 'fire': ('light', '#ffb765')}, place='top', act='light', light=lamp(0, .16, 0, .12, .8, '#ffb060'))
def _(k):
    k.turned('tray', [(0, 0), (.13, 0), (.14, .012), (.137, .013), (.128, .004), (0, .004)], segs=44)
    for x, z, r, h in ((-.05, .02, .034, .13), (.045, .035, .03, .09), (.02, -.05, .036, .17)):
        k.cyl('wax', r, h, (x, .004, z), .006, segs=30)
        k.turned('fire', [(0, 0), (.006, .008), (.007, .016), (.003, .03), (0, .038)], (x, h + .012, z), 12, crease=80)
        k.tube('tray', [(x, h, z), (x, h + .014, z)], .0012, sides=4)


@piece('sculpture', 'decor', {'body': ('carrara', '#ffffff'), 'base': ('nero', '#ffffff')}, place='top')
def _(k):
    k.box('base', (.16, .04, .16), (0, 0, 0), .003)
    a = np.linspace(0, math.tau, k.hi(90, 36), endpoint=False)
    k.tube('body', np.stack([np.sin(a) * (.1 + .035 * np.cos(a * 1.0)), .2 + np.cos(a) * .14, .045 * np.sin(a * 2)], 1), .028 + .008 * np.sin(a * 2), closed=True, sides=14)


@piece('clock-wall', 'decor', {'metal': BRASS, 'face': ('paint', '#f5f2ea'), 'hand': DARK}, place='wall', mount=1.6)
def _(k):
    n = k.hi(56, 24)
    c = circle(.2, 0, n)
    k.tube('metal', np.stack([c[:, 0], .2 + c[:, 2], np.full(n, .018)], 1), .012, closed=True, sides=8)
    k.cyl('face', .196, .014, (0, .2, .002), .001, segs=56, turn=(90, 0, 0))
    for i in range(12):
        a = i / 12 * math.tau
        k.box('hand', (.004, .022, .002), (0, .155, 0), .0005).move((0, .2, .017), (0, 0, math.degrees(a)))
    k.box('hand', (.007, .11, .002), (0, 0, 0), .0008).move((0, .2, .019), (0, 0, 50))
    k.box('hand', (.005, .15, .002), (0, 0, 0), .0008).move((0, .2, .022), (0, 0, -55))


@piece('planter-tall', 'plants', {'pot': ('ceramic', '#e9e4da'), 'soil': ('dirt', '#4a3a2c'), 'leaf': ('leaf', '#4f7a4a')})
def _(k):
    k.turned('pot', [(0, 0), (.13, 0), (.15, .01), (.19, .42), (.192, .44), (.178, .44), (.172, .4), (0, .4)], segs=48, crease=40)
    k.cyl('soil', .173, .01, (0, .395, 0), .002, segs=30)
    rng = np.random.default_rng(6)
    for i in range(k.hi(26, 16)):  # snake plant: stiff upright blades with a slight twist
        a, r, h, w, b = rng.uniform(0, 6.28), rng.uniform(.01, .11), rng.uniform(.45, .95), rng.uniform(.03, .045), rng.uniform(.02, .12)
        tw = rng.uniform(-60, 60)

        def blade(u, v, h=h, w=w, b=b):
            ww = w * np.sin(np.clip(v * .92 + .12, 0, 1) * math.pi) ** .55 * (1 - v ** 6)
            x = (u - .5) * 2 * ww
            return np.stack([x, v * h, b * v * v + .35 * x * x / w * 1.5], -1)
        k.sheet('leaf', blade, 5, 9, two=False).move((math.sin(a) * r, .39, math.cos(a) * r), (0, math.degrees(a) + tw * .2, 0))


# ---- garden and pool -------------------------------------------------------------------------------------------------

@piece('lounger', 'garden', {'wood': ('teak', '#ffffff'), 'fabric': ('linen', '#eee7da')}, seats=[[0, .42, .18, 0, 'lie']])
def _(k):
    for x in (-.31, .31):
        k.box('wood', (.045, .07, 1.95), (x, .2, 0), .006, grain='z')
        for z in (-.78, .82):
            k.box('wood', (.045, .2, .06), (x, 0, z), .005)
    for i in range(k.hi(11, 6)):
        k.box('wood', (.58, .018, .07), (0, .25, -.2 + i * (1.1 / k.hi(10, 5))), .004)
    k.cushion('fabric', (.62, .09, 1.3), (0, .27, .31), r=.036, crown=.012, wrinkle=.002, pipe='fabric')
    k.cushion('fabric', (.62, .09, .74), (0, 0, 0), r=.036, crown=.012, wrinkle=.002, pipe='fabric').move((0, .315, -.68), (11, 0, 0))
    k.pillow('fabric', .5, .28, .1, (0, .47, -.84), (11, 0, 0))


@piece('sofa-outdoor', 'garden', {'frame': ('teak', '#ffffff'), 'fabric': ('linen', '#d5d0c4'), 'pillow': ('stripes', '#7e9a9c')}, seats=[[-.55, .45, .05, 0, 'sit'], [.55, .45, .05, 0, 'sit']])
def _(k):
    w, d = 2.1, .85
    for x in (-w / 2 + .03, w / 2 - .03):
        for z in (-d / 2 + .03, d / 2 - .03):
            k.box('frame', (.06, .62, .06), (x, 0, z), .008)
        k.box('frame', (.09, .03, d), (x, .62, 0), .008, grain='z')
    k.box('frame', (w - .06, .05, .05), (0, .7, -d / 2 + .03), .008)
    for i in range(k.hi(15, 9)):
        k.tube('frame', [(-w / 2 + .1 + i * (w - .2) / k.hi(14, 8), .28, -d / 2 + .03), (-w / 2 + .1 + i * (w - .2) / k.hi(14, 8), .7, -d / 2 + .03)], .009, sides=6)
    k.box('frame', (w - .12, .05, d - .04), (0, .22, 0), .006, grain='x')
    for s in (-1, 1):
        k.cushion('fabric', (.95, .16, .72), (s * .48, .27, .04), r=.055, crown=.03, pipe='fabric')
        k.cushion('fabric', (.94, .42, .16), (s * .48, .42, -.27), r=.065, crown=.045, turn=(-12, 0, 0))
    k.pillow('pillow', .46, .46, .16, (-.78, .64, -.06), (62, 22, 0))
    k.pillow('pillow', .46, .46, .16, (.78, .64, -.06), (62, -22, 0))


@piece('parasol', 'garden', {'fabric': ('linen', '#f1ebdf'), 'wood': ('teak', '#ffffff'), 'base': ('concrete', '#ffffff')})
def _(k):
    k.slab('base', rounded_rect(.6, .6, .05, 4), .07, (0, 0, 0), .01)
    k.tube('wood', [(0, .06, 0), (0, 2.62, 0)], .024)
    R, n = 1.5, 8
    for i in range(n):
        a0, a1 = i / n * math.tau, (i + 1) / n * math.tau

        def panel(u, v, a0=a0, a1=a1, dy=0):
            p0 = np.stack([np.sin(a0) * v * R, 2.6 - v * .5 + 0 * u, np.cos(a0) * v * R], -1)
            p1 = np.stack([np.sin(a1) * v * R, 2.6 - v * .5 + 0 * u, np.cos(a1) * v * R], -1)
            q = p0 * (1 - u[..., None]) + p1 * u[..., None]
            q[..., 1] -= .05 * np.sin(u * math.pi) * v
            return q
        k.sheet('fabric', panel, 7, 8)
        k.tube('wood', [(0, 2.57, 0), (math.sin(a0) * R * .99, 2.08, math.cos(a0) * R * .99)], .009, sides=6)
        k.tube('wood', [(0, 1.95, 0), (math.sin(a0) * R * .5, 2.32, math.cos(a0) * R * .5)], .007, sides=6)


@piece('fire-pit', 'garden', {'stone': ('concrete', '#e6e2da'), 'coal': ('gravel', '#6b6a68'), 'fire': ('fire', '#ff8a3a')}, act='fire', light=lamp(0, .7, 0, .8, 8, '#ff9a4d'))
def _(k):
    k.turned('stone', [(0, 0), (.34, 0), (.4, .02), (.52, .33), (.53, .36), (.515, .375), (.43, .375), (.42, .3), (0, .3)], segs=56, crease=40)
    k.cyl('coal', .42, .03, (0, .3, 0), .01, segs=36)
    for i in range(7):
        a = i / 6 * math.tau
        r, h = (0, .5) if i == 6 else (.2, .34)
        for t in (0, 90):
            k.sheet('fire', lambda u, v, h=h: np.stack([(u - .5) * .34 * (1 - v * .3), v * h, 0 * u], -1), 3, 7, two=False).move((math.sin(a) * r, .32, math.cos(a) * r), (0, t + i * 31, 0))


@piece('bbq', 'garden', {'body': ('blackmetal', '#1d1e20'), 'steel': STEEL, 'wood': ('teak', '#ffffff'), 'glow': ('light', '#ff6a2a')}, act='stove', light=[0, 1.0, .1, .3, '#ff7a3a', 1])
def _(k):
    k.box('body', (.8, .72, .52), (0, .1, 0), .01)
    for s in (-1, 1):
        k.box('steel', (.39, .56, .012), (s * .2, .15, .262), .004)
        k.box('wood', (.012, .3, .025), (s * .035, .3, .28), .005)
        k.box('steel', (.34, .03, .46), (s * .58, .82, 0), .006)
    k.box('steel', (.8, .1, .52), (0, .82, 0), .008)
    for i in range(4):
        k.cyl('body', .024, .03, (-.24 + i * .16, .87, .26), .005, turn=(90, 0, 0), segs=24)
    q = k.box('body', (.78, .26, .5), (0, .92, 0), .1, fine=4)
    k.tube('wood', [(-.28, 1.03, .3), (.28, 1.03, .3)], .013)
    for x in (-.25, .25):
        k.tube('steel', [(x, 1.03, .25), (x, 1.03, .3)], .007, sides=8)
    k.box('glow', (.6, .006, .004), (0, .915, .262), .001)
    for x in (-.34, .34):
        for z in (-.2, .2):
            k.turned('body', [(0, -.015), (.045, -.015), (.05, -.01), (.05, .01), (.045, .015), (0, .015)], (x, .05, z), 20, (0, 0, 90))


@piece('pergola', 'garden', {'wood': ('teak', '#ffffff'), 'fabric': ('sheer', '#fbf8f1')}, walk=True)
def _(k):
    w, d, h = 4.0, 3.0, 2.6
    for x in (-w / 2 + .08, w / 2 - .08):
        for z in (-d / 2 + .08, d / 2 - .08):
            k.box('wood', (.14, h - .2, .14), (x, 0, z), .008)
    for z in (-d / 2 + .08, d / 2 - .08):
        k.box('wood', (w, .2, .09), (0, h - .2, z), .008, grain='x')
    for x in (-w / 2 + .05, w / 2 - .05):
        k.box('wood', (.09, .2, d - .2), (x, h - .2, 0), .008, grain='z')
    n = k.hi(18, 18)
    for i in range(n):
        k.box('wood', (.035, .12, d - .1), (-w / 2 + .2 + i * (w - .4) / (n - 1), h - .1, 0), .004, grain='z')
    for s in (-1, 1):
        k.sheet('fabric', lambda u, v, s=s: np.stack([s * (w / 2 - .02) + .03 * np.sin(u * 40), (h - .25) * (1 - v) + .02, -d / 2 + .2 + u * .5 * (1 - .4 * np.sin(v * 3.1))], -1), 40, 8)


@piece('hot-tub', 'garden', {'wood': ('slats', '#b98a5e'), 'shell': ('ceramic', '#f3f1ec'), 'water': ('water', '#bfe6ea'), 'light': ('light', '#8fe3ff')}, act='water', seats=[[-.6, .55, 0, 90, 'sit'], [.6, .55, 0, -90, 'sit'], [0, .55, -.6, 0, 'sit'], [0, .55, .6, 180, 'sit']], light=[0, .95, 0, .8, '#8fe3ff', 3])
def _(k):
    W = 2.1
    for s in (-1, 1):
        k.box('wood', (W, .84, .05), (0, 0, s * (W / 2 - .025)), .006, grain='y')
        k.box('wood', (.05, .84, W - .1), (s * (W / 2 - .025), 0, 0), .006, grain='y')
        k.cushion('shell', (W, .07, .24), (0, .83, s * (W / 2 - .12)), r=.03, crown=.004, wrinkle=0)
        k.cushion('shell', (.24, .07, W - .4), (s * (W / 2 - .12), .83, 0), r=.03, crown=.004, wrinkle=0)
        k.box('light', (W - .5, .008, .008), (0, .81, s * (W / 2 - .235)), .002)
    k.box('shell', (W - .4, .02, W - .4), (0, .3, 0), .002)
    k.box('water', (W - .44, .006, W - .44), (0, .78, 0), .001)


@piece('swing-chair', 'garden', {'metal': DARK, 'weave': ('jute', '#c9a679'), 'fabric': ('boucle', '#f0e9dc')}, seats=[[0, .5, .08, 0, 'sit']])
def _(k):
    k.slab('metal', ellipse(.95, .95, k.hi(48, 18)), .02, (0, 0, -.1), .004)
    k.tube('metal', curve([(0, .02, -.5), (0, 1.0, -.62), (0, 1.8, -.4), (0, 1.95, .02)], k.hi(30, 10)), .022)
    k.tube('metal', [(0, 1.95, .02), (0, 1.66, .02)], .005, sides=6)
    n = k.hi(26, 14)
    m = k.hi(20, 9)
    egg = lambda a, t: np.array([math.sin(a) * .47 * math.sin(t) ** .8, .98 - .66 * math.cos(t), -math.cos(a) * .44 * math.sin(t) ** .8 + .02])
    for i in range(n):  # the basket: open at the front
        a = -2.05 + 4.1 * i / (n - 1)
        k.tube('weave', np.array([egg(a, t) for t in np.linspace(.12, math.pi - .1, m)]), .006 if 0 < i < n - 1 else .014, sides=5, caps=False)
    for j in range(k.hi(13, 7)):
        t = .22 + (math.pi - .42) * j / k.hi(12, 6)
        k.tube('weave', np.array([egg(a, t) for a in np.linspace(-2.05, 2.05, m)]), .005, sides=5, caps=False)
    k.slab('weave', ellipse(.72, .66, k.hi(36, 14)), .02, (0, .36, .02), .005)
    k.cushion('fabric', (.66, .14, .6), (0, .37, .05), r=.06, crown=.035)
    k.cushion('fabric', (.6, .5, .13), (0, .5, -.24), r=.06, crown=.035, turn=(-12, 0, 0))


@piece('hedge', 'garden', {'leaf': ('hedge', '#4d7040')})
def _(k):
    k.cushion('leaf', (1.5, 1.0, .5), (0, 0, 0), r=.07, crown=.01, wrinkle=.012)


@piece('topiary', 'garden', {'pot': ('concrete', '#e2ded6'), 'leaf': ('hedge', '#4d7040'), 'trunk': WALNUT})
def _(k):
    k.box('pot', (.44, .42, .44), (0, 0, 0), .012)
    k.tube('trunk', [(0, .4, 0), (0, .8, 0)], .022)
    for y, r in ((1.0, .3), (1.5, .22)):
        k.turned('leaf', [(math.sin(t) * r, y - math.cos(t) * r) for t in np.linspace(0, math.pi, 15)], segs=30, crease=80)


@piece('planter-box', 'garden', {'pot': ('blackmetal', '#2a2b2d'), 'leaf': ('grassblade', '#7d9a5c'), 'soil': ('dirt', '#4a3a2c')})
def _(k):
    w, h, d = 1.2, .5, .36
    for s in (-1, 1):
        k.box('pot', (w, h, .02), (0, 0, s * (d / 2 - .01)), .003)
        k.box('pot', (.02, h, d - .04), (s * (w / 2 - .01), 0, 0), .003)
    k.box('soil', (w - .04, .02, d - .04), (0, h - .05, 0), .002)
    rng = np.random.default_rng(2)
    for i in range(k.hi(230, 90)):
        x, z, l, a, b = rng.uniform(-.55, .55), rng.uniform(-.13, .13), rng.uniform(.35, .75), rng.uniform(0, 360), rng.uniform(.08, .34)
        k.sheet('leaf', lambda u, v, l=l, b=b: np.stack([(u - .5) * .014 * (1 - v ** 2) + 0 * v, v * l * (1 - .25 * b * v), b * v * v * l], -1), 2 if k.lod == 0 else 3, 5 if k.lod == 0 else 9, two=False).move((x, h - .04, z), (0, a, 0))


@piece('lamp-bollard', 'garden', {'metal': DARK, 'light': ('light', '#ffdca8')}, act='light', light=lamp(0, .62, 0, .4, 3))
def _(k):
    k.cyl('metal', .045, .58, (0, 0, 0), .003, segs=30)
    k.cyl('light', .038, .07, (0, .58, 0), .002, segs=28)
    k.cyl('metal', .05, .02, (0, .65, 0), .004, segs=30)


@piece('lamp-lantern', 'garden', {'metal': DARK, 'glass': ('shade', '#fff0d6')}, place='any', act='light', light=lamp(0, .22, 0, .3, 2.4))
def _(k):
    s = .11
    k.box('metal', (.26, .02, .26), (0, 0, 0), .004)
    k.box('metal', (.26, .02, .26), (0, .4, 0), .004)
    for x in (-s, s):
        for z in (-s, s):
            k.box('metal', (.014, .38, .014), (x, .02, z), .002)
    k.cyl('glass', .05, .2, (0, .02, 0), .01, segs=24)
    n = k.hi(24, 10)
    k.tube('metal', np.array([(math.cos(t) * .07, .42 + math.sin(t) * .09, 0) for t in np.linspace(0, math.pi, n)]), .005, sides=6)


@piece('stepping-stones', 'garden', {'stone': ('slate', '#ffffff')}, step=True)
def _(k):
    rng = np.random.default_rng(5)
    for i in range(4):
        n = 9
        a = np.linspace(0, math.tau, n, endpoint=False)
        r = .24 + rng.uniform(-.035, .035, n)
        P = curve(np.concatenate([np.stack([np.cos(a) * r * 1.15, np.sin(a) * r], 1), [[r[0] * 1.15, 0]]]), k.hi(30, 14))[:-1]
        k.slab('stone', P, .03, ((i % 2) * .16 - .08, 0, -.93 + i * .62), .008)


# ---- garage ----------------------------------------------------------------------------------------------------------

@piece('workbench', 'garage', {'wood': ('oak', '#ffffff'), 'metal': ('paint', '#3a3f45'), 'tool': STEEL, 'grip': ('plastic', '#c7462e')}, top=.9)
def _(k):
    k.box('wood', (1.8, .05, .65), (0, .85, 0), .006)
    for x in (-.84, .84):
        for z in (-.27, .27):
            k.box('metal', (.05, .85, .05), (x, 0, z), .004)
    k.box('metal', (1.7, .03, .55), (0, .18, 0), .004)
    for i in range(3):
        k.box('metal', (.5, .15, .5), (.55, .69 - i * .165, 0), .006)
        k.box('tool', (.2, .012, .014), (.55, .8 - i * .165, .257), .003)
    k.box('metal', (1.8, .75, .02), (0, .95, -.31), .004)
    for i, x in enumerate((-.7, -.5, -.3, -.1)):
        k.tube('grip', [(x, 1.22, -.285), (x, 1.36, -.285)], .014)
        k.tube('tool', [(x, 1.36, -.285), (x, 1.56, -.285)], .006)
        k.box('tool', (.05 + .02 * (i % 2), .03, .012), (x, 1.55, -.285), .003)
    for i in range(3):
        n = k.hi(24, 12)
        c = circle(.035 + i * .012, 0, n)
        k.tube('tool', np.stack([.15 + i * .16 + c[:, 0], 1.45 + c[:, 2], np.full(n, -.29)], 1), .007, closed=True, sides=6)


@piece('tool-chest', 'garage', {'body': ('paint', '#a5322a'), 'metal': CHROME, 'dark': ('plastic', '#1b1b1d')}, top=.98)
def _(k):
    k.box('body', (.75, .82, .46), (0, .13, 0), .01)
    for i, h in enumerate((.2, .2, .13, .13, .08)):
        y = .15 + sum((.2, .2, .13, .13, .08)[:i])
        k.box('body', (.71, h - .008, .015), (0, y, .232), .004)
        k.box('metal', (.66, .016, .018), (0, y + h - .03, .246), .005)
    k.box('dark', (.76, .02, .47), (0, .95, 0), .006)
    for x in (-.3, .3):
        for z in (-.16, .16):
            k.turned('dark', [(0, -.02), (.055, -.02), (.06, -.014), (.06, .014), (.055, .02), (0, .02)], (x, .06, z), 22, (0, 0, 90))
    k.tube('metal', [(.42, .82, -.16), (.42, .82, .16)], .012)


@piece('bike', 'garage', {'frame': ('paint', '#2f4f58'), 'metal': CHROME, 'tyre': ('plastic', '#17181a'), 'seat': ('leather', '#8a5a3a')})
def _(k):
    R = .34
    for z in (-.52, .52):
        n = k.hi(56, 20)
        c = circle(R, 0, n)
        ring = lambda q: np.stack([np.zeros(n), R + c[:, 2] * q, z + c[:, 0] * q], 1)
        k.tube('tyre', ring(1), .018, closed=True, sides=10)
        k.tube('metal', ring(.94), .01, closed=True, sides=6)
        for i in range(k.hi(18, 10)):
            a = i / k.hi(18, 10) * math.tau
            k.tube('metal', [(.02 * (1 if i % 2 else -1), R, z), (0, R + math.cos(a) * R * .94, z + math.sin(a) * R * .94)], .0012, sides=3, caps=False)
        k.tube('metal', [(-.05, R, z), (.05, R, z)], .016)
    bb, st, hd, hb = (0, .3, -.08), (0, .8, -.22), (0, .85, .34), (0, .74, .37)
    for a, b, r in ((bb, st, .016), (st, hd, .015), (bb, hb, .019), (hd, hb, .02)):
        k.tube('frame', [a, b], r)
    for s in (-1, 1):
        k.tube('frame', [(s * .02, .3, -.08), (s * .05, R, -.52)], .009)
        k.tube('frame', [(s * .015, .76, -.21), (s * .05, R, -.52)], .008)
        k.tube('frame', curve([(s * .02, .74, .37), (s * .045, .6, .41), (s * .05, R, .52)], 8), .012)
        k.tube('seat', [(s * .2, 1.0, .24), (s * .3, .99, .17)], .015)
    k.tube('metal', [st, (0, .94, -.255)], .012)
    k.tube('metal', [hd, (0, .98, .31)], .012)
    k.tube('metal', curve([(-.3, .99, .17), (-.18, 1.0, .28), (0, .98, .32), (.18, 1.0, .28), (.3, .99, .17)], 24), .01)
    k.cushion('seat', (.13, .05, .25), (0, .93, -.27), r=.022, crown=.01, wrinkle=0).bend(lambda p: np.stack([p[:, 0] * (1 - .6 * np.clip((p[:, 2] + .3) / .15, 0, 1)), p[:, 1], p[:, 2]], 1))
    n = k.hi(36, 14)
    c = circle(.085, 0, n)
    k.tube('metal', np.stack([np.full(n, .045), .3 + c[:, 2], -.08 + c[:, 0]], 1), .004, closed=True, sides=4)
    for s in (-1, 1):
        k.tube('metal', [(s * .06, .3, -.08), (s * .075, .3 - s * .12, -.08 + s * .09)], .008)
        k.box('tyre', (.09, .015, .06), (s * .12, .292 - s * .12, -.08 + s * .09), .004)


# ---- children and play -----------------------------------------------------------------------------------------------

@piece('teepee', 'kids', {'fabric': ('linen', '#f5efe3'), 'wood': ('ash', '#ffffff'), 'pad': ('knit', '#d8a48f')}, seats=[[0, .1, .1, 0, 'sit']])
def _(k):
    q = .62
    top = np.array([0, 1.35, 0])
    C = [np.array(p, float) for p in ((-q, 0, q), (q, 0, q), (q, 0, -q), (-q, 0, -q))]
    for c in C:
        k.tube('wood', [c, top + (top - c) * .22], .014)
    for i in range(1, 4):
        a, b = C[i], C[(i + 1) % 4]
        k.sheet('fabric', lambda u, v, a=a, b=b: (a * (1 - u[..., None]) + b * u[..., None]) * (1 - v[..., None]) + top * v[..., None] + np.array([0, .02, 0]) - np.stack([0 * u, .0 * u, 0 * u], -1), 9, 9)
    a, b = C[0], C[1]
    for s in (0, 1):
        k.sheet('fabric', lambda u, v, s=s: (lambda uu: (a * (1 - uu[..., None]) + b * uu[..., None]) * (1 - v[..., None]) + top * v[..., None] + np.array([0, .02, .012]))((u if s == 0 else 1 - (1 - u)) * (.12 + .38 * np.clip(v * 1.4 - .1, 0, 1)) + (0 if s == 0 else .88 - .38 * np.clip(v * 1.4 - .1, 0, 1))), 7, 14)
    k.cushion('pad', (1.0, .09, 1.0), (0, 0, 0), r=.04, crown=.02)


@piece('toy-shelf', 'kids', {'wood': ('ash', '#ffffff'), 'a': ('linen', '#e8b4a0'), 'b': ('linen', '#a9c3b4'), 'c': ('linen', '#efd08a')}, top=.8)
def _(k):
    carcass(k, 'wood', 1.2, .8, .38, 0, .022)
    for i in range(1, 3):
        k.box('wood', (.02, .76, .36), (-.6 + i * .4, .02, 0), .002)
    k.box('wood', (1.16, .02, .36), (0, .39, 0), .002)
    for i in range(3):
        for j in range(2):
            if (i + j) % 3 == 2 and j:
                continue
            k.box(('a', 'b', 'c')[(i + j * 2) % 3], (.34, .25, .32), (-.4 + i * .4, .025 + j * .388, .005), .02)


@piece('blocks', 'kids', {'a': ('paint', '#d9694f'), 'b': ('paint', '#e8b94a'), 'c': ('paint', '#4f8a86'), 'd': ('ash', '#ffffff')}, place='any')
def _(k):
    for i, (s, x, y, z, r) in enumerate((('a', 0, 0, 0, 10), ('b', .13, 0, .04, -20), ('c', .05, 0, .15, 35), ('d', .06, .08, .02, 5), ('b', .02, 0, -.14, 50), ('a', .05, .16, .03, 28))):
        k.box(s, (.08, .08, .08), (x, y, z), .006, turn=(0, r, 0))
