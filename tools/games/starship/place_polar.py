"""Gemideki Hain: the polar station (docs/STARSHIP.md). Read by `place.py`. Red huts of corrugated steel, warm wood inside, a yard full of snow, the long night outside."""
from kit import *
TILES[:] = ['plank', 'lino', 'grate', 'snow', 'hut', 'corru', 'boards', 'skirt', 'white', 'dark', 'steel', 'hazard', 'chest', 'door', 'keys', 'cloth']
AMBER, COLD = (1, .62, .24), (.5, .8, 1)
ACCENT = dict(dorm=(1, .7, .35), boiler=(1, .36, .1), garage=(1, .78, .3), canteen=(1, .62, .24), icelab=(.4, .85, 1), clinic=(.35, 1, .8), radio=(1, .85, .25), control=(.35, .7, 1), store=(1, .55, .22), dome=(.6, .5, 1), hall=(1, .8, .5))
FLOOR = dict(hall=('boards', (1.05, .95, .85)), dorm=('plank', (1.15, 1.05, .95)), boiler=('grate', (1.1, 1.05, 1.0)), garage=('lino', (.52, .54, .58)), canteen=('plank', (1.25, 1.1, .92)), icelab=('lino', (.86, .98, 1.08)), clinic=('lino', (.9, 1.0, .95)), radio=('plank', (1.0, .88, .76)), control=('lino', (.6, .72, .9)), store=('plank', (.82, .76, .7)), dome=('plank', (.85, .8, .95)), yard=('snow', (1, 1, 1)))
def tile(r, x, z, n, t):
    if r == 'boiler' and math.dist((x + .5, z + .5), (4, 13)) > 2.9: return 'lino', (.5, .5, .52)
    if r == 'canteen' and math.dist((x + .5, z + .5), (18.5, 3.7)) < 2.6: return 'lino', (1.2, .62, .42)
    return n, t
KIND = dict(hall=['hut', 'boards', 'hut', 'hut'], dorm=['boards', 'boards', 'hut'], boiler=['corru', 'corru'], garage=['corru'], canteen=['hut', 'boards'], icelab=['hut'], clinic=['hut'], radio=['boards', 'hut'], control=['hut', 'corru'], store=['boards', 'corru'], dome=['boards'], yard=['corru'])
PAINT = dict(hall=(1.1, .98, .82), dorm=(1.2, 1.0, .8), boiler=(.86, .8, .76), garage=(.95, .9, .72), canteen=(1.2, 1.02, .8), icelab=(.9, 1.05, 1.15), clinic=(.95, 1.12, 1.08), radio=(1.15, 1.0, .72), control=(.78, .94, 1.15), store=(1.0, .85, .7), dome=(.95, .88, 1.1), yard=(1.5, .3, .2))
FRAME = lambda d: ACCENT.get(d['room'], (1, .6, .25))
WHITE = dict(hall=(1, .84, .62), dorm=(1, .78, .52), boiler=(1, .66, .42), garage=(1, .88, .66), canteen=(1, .8, .54), icelab=(.72, .9, 1), clinic=(.85, 1, .95), radio=(1, .82, .52), control=(.66, .82, 1), store=(1, .8, .56), dome=(.72, .68, 1))
POWER = dict(hall=10, dorm=15, boiler=10, garage=12, canteen=16, icelab=17, clinic=17, radio=14, control=13, store=12, dome=10)
SKY = ((.24, .42, 1), .36); SUN = (.85, (.5, .68, 1), (38, -24))
LAMPS = [(120, (1, .34, .08), (4, 1.0, 14.6), .5), (40, (1, .72, .38), (10.6, 2.6, 14.0), .25), (34, (1, .72, .38), (9.5, 2.6, 18.1), .25), (34, (1, .72, .38), (14.6, 2.6, 20.6), .25), (26, (1, .72, .38), (33.6, 2.6, 15.5), .25), (22, (.5, .5, 1), (31.5, 2.4, 20.3), .6)]
RED, CREAM = (1.55, .3, .18), (1.1, 1.02, .9)

# ------------------------------------------------------------------ small things that come back
def crate(x0, z0, x1, z1, h, tint, y=0): n = ('chest', (0, 0, 1, 1), tint); box('solid', (x0, y + .02, z0), (x1, y + h, z1), 'chest', tint, .03, faces=dict(front=n, left=n, right=n, top=n, back=n))
def barrel(x, z, tint, y=0, r=.27, h=.8):
    lathe('solid', [(r - .02, 0), (r, .03), (r, h * .32), (r + .015, h * .34), (r, h * .36), (r, h * .64), (r + .015, h * .66), (r, h * .68), (r, h - .03), (r - .02, h), (r - .05, h - .03), (0, h - .03)], (x, y, z), 'steel', tint, 18)
def lamp_post(x, z, h=2.3, out=(0, 0)):
    """A bent pole with a warm shade; its light is one of LAMPS."""
    tube('solid', bend((x, 0, z), (x, h, z), (x + out[0], h + .18, z + out[1]), r=.3), .035, 'steel', (.5, .5, .55)); o = (x + out[0], h - .02, z + out[1]); lathe('solid', [(.17, 0), (.09, .14), (.03, .2)], o, 'steel', RED, 14); disc('glow', (o[0], o[1] + .01, o[2]), .13, 'plain', (1, .78, .45), 14)
def heap(x, z, r, h, group='solid', n=16, s=0):
    """A mound of snow."""
    q = random.Random(int(x * 97 + z * 31) + s); v, uv, f = [], [], []; rings = 5
    for j in range(rings + 1):
        t = j / rings; rr = r * math.cos(t * math.pi / 2); y = h * math.sin(t * math.pi / 2)
        for i in range(n): a = i / n * math.tau; k = 1 + q.uniform(-.09, .09) * (1 - t); v.append((x + math.sin(a) * rr * k, y, z + math.cos(a) * rr * k)); uv.append(at('snow', .5 + .5 * math.sin(a) * (1 - t), .5 + .5 * math.cos(a) * (1 - t)))
    for j in range(rings):
        for i in range(n): f.append((j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i))
    add(group, v, f, uv, (1, 1, 1), True)
def picture(x, y, z, w, h, yaw, name, tint=(1, 1, 1)):
    """A window or a framed picture that shines a little."""
    o = (x, 0, z); glow(spin([(-w / 2, y, .012), (w / 2, y, .012), (w / 2, y + h, .012), (-w / 2, y + h, .012)], yaw, o), name, tint)
    for a, b in (((-w / 2 - .06, y - .06, -.01), (w / 2 + .06, y, .05)), ((-w / 2 - .06, y + h, -.01), (w / 2 + .06, y + h + .06, .05)), ((-w / 2 - .06, y, -.01), (-w / 2, y + h, .05)), ((w / 2, y, -.01), (w / 2 + .06, y + h, .05))): box('solid', a, b, 'boards', CREAM, .012, yaw, o)
def window(x, z, yaw, w=1.0): picture(x, .5, z, w, .62, yaw, 'stars', (.5, .9, 1.5)); box('solid', (-.02, .5, -.01), (.02, 1.12, .045), 'boards', CREAM, .008, yaw, (x, 0, z))
def rug(x0, z0, x1, z1, a, b, y=.009):
    for i, (k, c) in enumerate(((0, a), (.12, b), (.24, a))): quad('solid', [(x0 + k, y + i * .002, z1 - k), (x1 - k, y + i * .002, z1 - k), (x1 - k, y + i * .002, z0 + k), (x0 + k, y + i * .002, z0 + k)], 'white', (0, 0, 1, 1), c)
def chair(x, z, yaw, tint=(1.1, .55, .3)):
    o = (x, 0, z)
    for a in (-.17, .17):
        for b in (-.17, .17): box('solid', (a - .02, 0, b - .02), (a + .02, .42, b + .02), 'boards', (.9, .8, .7), .006, yaw, o)
    box('solid', (-.21, .42, -.2), (.21, .47, .2), 'boards', tint, .015, yaw, o); box('solid', (-.21, .56, -.21), (.21, .84, -.17), 'boards', tint, .015, yaw, o); [box('solid', (a - .02, .46, -.21), (a + .02, .6, -.17), 'boards', tint, .006, yaw, o) for a in (-.16, .16)]

# ------------------------------------------------------------------ marks on the floor
disc('glow', (18.5, .012, 3.7), 2.55, 'plain', (.85, .5, .2), 48, 2.51); disc('glow', (28, .009, 4.1), .85, 'plain', (.3, .95, .8), 40, .8); disc('glow', (4, .009, 13), 1.95, 'plain', (1, .3, .08), 48, 1.9)
mark(5.6, 20.3, 10.0, 20.45); mark(5.6, 22.6, 10.0, 22.75)
for x in range(8, 30, 3): rug(x + .1, 7.55, x + 2.4, 8.45, (.5, .12, .1), (.75, .55, .35))
rug(5.0, 4.9, 9.6, 6.4, (.16, .3, .5), (.8, .74, .62)); rug(29.2, 18.0, 31.0, 19.0, (.3, .2, .5), (.75, .65, .9))

# ---- canteen: a kitchen of wood and steel, the round table with the alarm, windows on the lights of the sky
b = B['counter'][0]; box('solid', *lohi(b, .08, .82), 'boards', (1.1, .78, .5), .03); box('solid', (b['x0'] - .03, .82, b['z0']), (b['x1'] + .03, .89, b['z1'] + .06), 'steel', (1.3, 1.25, 1.2), .02); box('solid', *lohi(b, 0, .08, .05), 'dark')
for i in range(4): x = b['x0'] + .08 + i * .73; quad('solid', [(x, .18, b['z1'] + .004), (x + .65, .18, b['z1'] + .004), (x + .65, .76, b['z1'] + .004), (x, .76, b['z1'] + .004)], 'boards', (0, 0, .65, .58), (1.3, .95, .62)); lathe('solid', [(.018, 0), (.025, .02), (0, .03)], (x + .55, .5, b['z1'] + .01), 'steel', (1.4, 1.2, .8), 8)
box('solid', (15.05, .9, .2), (15.6, 1.3, .62), 'white', RED, .05); glow([(15.13, .96, .626), (15.52, .96, .626), (15.52, 1.14, .626), (15.13, 1.14, .626)], 'warm', (1.1, .8, .5))
lathe('solid', [(.13, 0), (.16, .03), (.16, .2), (.14, .22), (.03, .25), (0, .28)], (17.35, .89, .42), 'steel', (1.3, 1.25, 1.2), 18); tube('solid', bend((17.22, 1.0, .42), (17.08, 1.06, .42), (17.04, 1.14, .42), r=.05), .02, 'steel', (1.3, 1.2, 1.1), 6)
screen(16.4, 1.0, .3, .62, .36, 'switches', 0, .25)
b = B['shelf'][0]; box('solid', *lohi(b, 0, 1.35), 'boards', (.85, .6, .42), .03)
for r in range(3):
    for i in range(6): h = R.uniform(.14, .27); x = b['x0'] + .09 + i * .28; lathe('solid', [(.09, 0), (.1, .01), (.1, h), (.085, h + .03), (0, h + .03)], (x + .1, .1 + r * .42, b['z1'] - .02), 'white', R.choice([(.95, .35, .2), (.95, .8, .5), (.4, .6, .75), (.5, .7, .4), (1, .95, .88)]), 10)
x, z, r = [PLAN['rounds'][0][k] for k in 'xzr']
lathe('solid', [(.62, 0), (.6, .06), (.2, .12), (.16, .5), (.3, .66), (r - .08, .7), (r, .73), (r, .79), (r - .04, .81)], (x, 0, z), 'boards', (1.15, .78, .5), 40); disc('solid', (x, .812, z), r - .04, 'boards', (1.35, .95, .62), 40)
disc('glow', (x, .8165, z), .5, 'plain', (1, .6, .2), 40, .47); disc('solid', (x, .816, z), .32, 'hazard', (1, 1, 1), 24); lathe('solid', [(.24, 0), (.24, .05), (.2, .08), (.17, .08)], (x, .815, z), 'steel', (.9, .9, .95), 24); lathe('glow', [(.165, .07), (.165, .12), (.14, .16), (.08, .185), (0, .19)], (x, .815, z), 'plain', (1, .08, .06), 20)
for i in range(8):  # mugs in all colours
    a = i / 8 * math.tau + .3; lathe('solid', [(.045, 0), (.05, .01), (.05, .1), (.04, .1), (.038, .03), (0, .03)], (x + math.sin(a) * 1.08, .812, z + math.cos(a) * 1.08), 'white', [(.95, .3, .2), (.3, .55, .9), (.95, .8, .35), (.45, .75, .45)][i % 4], 10)
for wx in (19.0, 22.6): window(wx, T, 0, .9)
picture(22.88, .46, 3.8, 1.0, .62, -math.pi / 2, 'stars', (.6, 1.1, 1.6)); pot(14.5, 6.4, 1.1, 0); pot(23.5 - .1, 6.4, 1.0, 1)
tube('glow', [(14.3 + i * .6, 1.42 - .1 * math.sin((i % 4) / 4 * math.pi), .2) for i in range(15)], .018, 'plain', (1, .7, .3), 5)

# ---- dorm: three beds with patched covers
for i, b in enumerate(B['bed']):
    c = [(.75, .16, .12), (.16, .36, .6), (.85, .55, .18)][i]
    box('solid', *lohi(b, .1, .4, .03), 'boards', (1.0, .7, .46), .03); box('solid', (b['x0'] - .02, 0, b['z0'] - .06), (b['x1'] + .02, .95, b['z0'] + .02), 'boards', (1.05, .74, .48), .03); box('solid', (b['x0'] - .02, 0, b['z1'] - .06), (b['x1'] + .02, .58, b['z1']), 'boards', (1.05, .74, .48), .03)
    box('solid', *lohi(b, .4, .56, .05), 'white', (1.1, 1.05, .98), .06); box('solid', (b['x0'] + .03, .46, b['z0'] + .7), (b['x1'] - .03, .6, b['z1'] - .08), 'white', c, .06)
    for k in range(3): box('solid', (b['x0'] + .028, .47, b['z0'] + .85 + k * .42), (b['x1'] - .028, .604, b['z0'] + .97 + k * .42), 'white', CREAM, .05)
    box('solid', (b['x0'] + .17, .54, b['z0'] + .12), (b['x1'] - .17, .68, b['z0'] + .5), 'white', (1.15, 1.12, 1.05), .06); crate(b['x0'] + .1, b['z1'] + .06, b['x1'] - .1, b['z1'] + .42, .34, (.9, .62, .4))
    lathe('glow', [(.05, 0), (.08, .05), (.05, .12), (0, .13)], ((b['x0'] + b['x1']) / 2, 1.0, b['z0'] - .04), 'plain', (1, .7, .35), 10)
window(6.0, 2 + T, 0, .8); window(8.1, 2 + T, 0, .8); picture(10.86, .46, 4.0, .9, .62, -math.pi / 2, 'stars', (.6, 1.1, 1.6)); panel(job('balance', 'dorm'), 'wave')
tube('solid', [(4.2, 1.2, 6.0), (4.2, 1.2, 6.9)], .02, 'boards', (1, .7, .45)); [box('solid', (4.14, .62, 6.05 + i * .28), (4.3, 1.2, 6.27 + i * .28), 'white', c, .05) for i, c in enumerate(((.9, .25, .15), (.95, .6, .15), (.2, .45, .7)))]

# ---- boiler: an iron giant with a glass belly
x, z, r = [PLAN['rounds'][1][k] for k in 'xzr']; IRON = (.62, .56, .55)
lathe('solid', [(r, 0), (r, .14), (r - .1, .2), (r - .12, .36), (.62, .4)], (x, 0, z), 'steel', IRON, 32); lathe('solid', [(.62, 0), (.95, .04), (1.0, .2), (.96, .5), (.8, .72), (.4, .86), (.24, .9), (.24, 1.5), (.3, 1.52), (.3, 1.6), (.2, 1.6)], (x, 1.03, z), 'steel', IRON, 32)
for y in (.2, 1.08, 1.5): lathe('solid', [(1.0 if y > 1 else r - .06, 0), (1.03 if y > 1 else r - .03, .03), (1.03 if y > 1 else r - .03, .07), (1.0 if y > 1 else r - .06, .1)], (x, y, z), 'steel', (1.3, .85, .4), 32)
for i in range(8): a = i / 8 * math.tau; tube('solid', [(x + math.sin(a) * .66, .38, z + math.cos(a) * .66), (x + math.sin(a) * .66, 1.06, z + math.cos(a) * .66)], .04, 'steel', (1.2, .8, .4), 7)
for i in range(4):
    a = i / 4 * math.tau + .6; sx, sz = math.sin(a), math.cos(a); tube('solid', bend((x + sx * 1.0, 1.35, z + sz * 1.0), (x + sx * 1.35, 1.35, z + sz * 1.35), (x + sx * 1.35, 0, z + sz * 1.35), r=.2), .06, 'steel', (1.3, .75, .35))
box('solid', (5.0, .5, 12.7), (5.3, 1.05, 13.3), 'dark', (1.8, 1.7, 1.6), .03); screen(5.31, .62, 13, .46, .34, 'power', math.pi / 2, frame=False)
def wheel(vx, vz, s, out=.38):
    tube('solid', bend((vx, 0, vz - 1.0 * s), (vx, .8, vz - 1.0 * s), (vx, .8, vz + 1.0 * s), (vx, .06, vz + 1.0 * s), (vx + 1.2, .06, vz + 1.2 * s), r=.2), .08, 'steel', (1.25, .72, .34)); lathe('solid', [(.12, -.12), (.13, -.1), (.13, .1), (.12, .12)], (vx, .8, vz), 'steel', IRON, 12)
    ring = [(vx + .22, .8 + math.sin(i / 16 * math.tau) * .24, vz + math.cos(i / 16 * math.tau) * .24) for i in range(17)]; tube('solid', ring, .03, 'white', (.95, .12, .08), 6)
    for i in range(3): a = i / 3 * math.pi; tube('solid', [(vx + .22, .8 + math.sin(a) * .24, vz + math.cos(a) * .24), (vx + .22, .8 - math.sin(a) * .24, vz - math.cos(a) * .24)], .018, 'white', (.95, .12, .08), 5)
    tube('solid', [(vx, .8, vz), (vx + .24, .8, vz)], .04, 'steel'); disc('glow', (vx + .65, .01, vz), .46, 'plain', (1, .35, .15), 32, .42)
wheel(1.3, 10.8, 1); wheel(1.3, 15.2, -1); panel(job('pipes', 'boiler'), 'power')
j = job('fuel', 'boiler'); box('solid', (j['x'] - .4, 0, 9.13), (j['x'] + .4, 1.2, 9.42), 'dark', (1.8, 1.7, 1.6), .04); screen(j['x'], .66, 9.43, .5, .4, 'bars', frame=False); barrel(3.35, 9.5, RED)
b = B['coal'][0]; box('solid', *lohi(b, 0, .5), 'boards', (.7, .5, .36), .03)
for i in range(46): x0, z0 = R.uniform(b['x0'] + .12, b['x1'] - .12), R.uniform(b['z0'] + .1, b['z1'] - .1); s = R.uniform(.05, .1); box('solid', (-s, 0, -s), (s, s * 1.4, s), 'dark', (.55, .55, .6), s * .5, R.uniform(0, 3), (x0, .47 + R.uniform(0, .1), z0))
tube('solid', [(2.95, .05, 16.6), (3.1, 1.1, 16.75)], .022, 'boards', (1, .7, .4), 6); box('solid', (-.14, 0, -.02), (.14, .3, .02), 'steel', (1, 1, 1.05), .01, .2, (2.94, 0, 16.58))

# ---- garage: the snow cat
b = B['snowcat'][0]; x0, z0, x1, z1 = b['x0'], b['z0'], b['x1'], b['z1']; OR = (1.5, .62, .1)
for zz in (z0, z1 - .42):
    box('solid', (x0 + .1, .04, zz), (x1 - .1, .52, zz + .42), 'dark', (.9, .9, .95), .16)
    for i in range(17): box('solid', (x0 + .2 + i * .19, .5, zz - .012), (x0 + .28 + i * .19, .55, zz + .432), 'steel', (.5, .5, .55), .01)
    for i in range(5): lathe('solid', [(.17, 0), (.17, .05), (.06, .07), (0, .07)], (x0 + .5 + i * .64, .05, zz), 'steel', (.9, .9, .95), 12)
box('solid', (x0 + .05, .36, z0 + .3), (x1 - .05, .86, z1 - .3), 'white', OR, .08); box('solid', (x0 + .9, .84, z0 + .22), (x1 - .5, 1.55, z1 - .22), 'white', OR, .12); box('solid', (x0 + .8, 1.53, z0 + .16), (x1 - .4, 1.62, z1 - .16), 'white', (1.15, 1.1, 1.0), .03)
for zz, s in ((z1 - .215, 1), (z0 + .215, -1)):
    for i in range(3): a = x0 + 1.05 + i * .68; p = [(a, 1.0, zz), (a + .56, 1.0, zz), (a + .56, 1.42, zz), (a, 1.42, zz)]; glow(p if s > 0 else p[::-1], 'warm', (.85, .75, .6))
glow([(x1 - .495, 1.0, z1 - .35), (x1 - .495, 1.0, z0 + .35), (x1 - .495, 1.42, z0 + .35), (x1 - .495, 1.42, z1 - .35)], 'stars', (.5, .9, 1.3))
for zz in (z0 + .45, z1 - .45): glow([(x1 - .045, .56, zz + .12), (x1 - .045, .56, zz - .12), (x1 - .045, .74, zz - .12), (x1 - .045, .74, zz + .12)], 'plain', (1, .9, .6))
box('solid', (x1 - .04, .1, z0 - .1), (x1 + .14, .5, z1 + .1), 'steel', (1.3, .9, .2), .04); box('solid', (x0 - .0, .5, z0 + .5), (x0 + .2, 1.0, z1 - .5), 'dark', (1.5, 1.5, 1.6), .03)
panel(job('code', 'garage'), 'lock'); panel(job('pipes', 'garage'), 'power')
for i, c in enumerate((RED, (.3, .6, .9))): barrel(11.5, 22.5 - i * .62, c)
tube('solid', [(7.0, 1.15, 22.84), (10.0, 1.15, 22.84)], .02, 'steel')
for i in range(6): box('solid', (7.1 + i * .48, .72 + (i % 2) * .1, 22.8), (7.2 + i * .48, 1.16, 22.86), 'steel', [(1.3, .4, .2), (1, 1, 1.1)][i % 2], .01)

# ---- ice laboratory: cores of ice, a freezer, cold light
b = B['bench'][0]; box('solid', *lohi(b, .1, .8), 'white', (.9, 1.0, 1.06), .04); box('solid', (b['x0'] - .05, .8, b['z0'] - .05), (b['x1'] + .05, .87, b['z1'] + .05), 'steel', (1.5, 1.6, 1.7), .02); box('solid', *lohi(b, 0, .1, .06), 'dark')
glow([(b['x0'] + .1, .14, b['z1'] + .004), (b['x1'] - .1, .14, b['z1'] + .004), (b['x1'] - .1, .18, b['z1'] + .004), (b['x0'] + .1, .18, b['z1'] + .004)], 'plain', COLD)
for i in range(4): a = b['x0'] + .35 + i * .62; z0 = b['z0'] + .62; tube('glow', [(a, .95, z0 - .22), (a, .95, z0 + .2)], .06, 'plain', (.28, .55 + i * .05, .78), 12); box('solid', (a - .09, .87, z0 - .2), (a + .09, .91, z0 + .18), 'dark', (1.6, 1.6, 1.8), .01)
box('solid', (17.6, .87, 11.68), (18.4, .94, 11.93), 'dark', (1.8, 1.9, 2.2), .015); glow([(17.65, .944, 11.9), (18.35, .944, 11.9), (18.35, .944, 11.71), (17.65, .944, 11.71)], 'cells')
b = B['freezer'][0]
for i in range(4):
    a = b['x0'] + .03 + i * .9; box('solid', (a, 0, b['z0']), (a + .84, 1.3, b['z1']), 'white', (1.0, 1.08, 1.15), .04); glow([(a + .1, .2, b['z1'] + .005), (a + .74, .2, b['z1'] + .005), (a + .74, 1.14, b['z1'] + .005), (a + .1, 1.14, b['z1'] + .005)], 'plain', (.16, .42, .62))
    for k in range(3): box('solid', (a + .1, .42 + k * .28, b['z1'] - .02), (a + .74, .44 + k * .28, b['z1'] + .02), 'steel', (1.3, 1.4, 1.5), .004); [lathe('glow', [(.05, 0), (.055, .15), (0, .16)], (a + .2 + q * .2, .2 + k * .28, b['z1'] + .012), 'plain', (.55, .8, .95), 8) for q in range(3)]
screen(20.0, .5, 9.14, .8, .5, 'graph'); pot(20.5, 14.5, .9, 1)

# ---- clinic
for b in B['cot']:
    box('solid', *lohi(b, .1, .42, .04), 'white', (.9, 1.0, 1.0), .05); box('solid', *lohi(b, .42, .58), 'white', (1.1, 1.12, 1.1), .07); box('solid', (b['x0'] + .02, .5, b['z0'] + .8), (b['x1'] - .02, .605, b['z1'] - .02), 'white', (.3, .75, .68), .06); box('solid', (b['x0'] + .16, .56, b['z0'] + .12), (b['x1'] - .16, .68, b['z0'] + .5), 'white', (1.15, 1.15, 1.15), .06)
    box('solid', (b['x0'], 0, b['z0'] - .12), (b['x1'], 1.05, b['z0']), 'white', (.85, 1.02, 1.0), .04); screen((b['x0'] + b['x1']) / 2, .72, b['z0'] + .006, .5, .26, 'body', frame=False)
lathe('solid', [(.78, 0), (.76, .05), (.7, .07), (.0, .07)], (28, 0, 4.1), 'steel', (.9, 1.0, 1.02), 32); disc('glow', (28, .073, 4.1), .62, 'plain', (.3, 1, .85), 40, .56); disc('glow', (28, .073, 4.1), .2, 'plain', (.3, 1, .85), 24, .16)
j = job('sort', 'clinic'); box('solid', (30.5, 0, 4.7), (30.88, .8, 5.7), 'white', (.95, 1.05, 1.03), .03); [lathe('glow', [(.05, 0), (.07, .03), (.06, .1), (.03, .15), (0, .16)], (30.7, .8, 4.85 + i * .22), 'plain', c, 10) for i, c in enumerate(((1, .35, .35), (.3, .6, 1), (1, .8, .25), (.35, .9, .5)))]
window(28.0, 1 + T, 0, 1.2); box('solid', (-.05, .9, 0), (.05, 1.2, .04), 'white', (1, .12, .1), .01, 0, (26.9, 0, 1 + T)); box('solid', (-.15, 1.0, 0), (.15, 1.1, .045), 'white', (1, .12, .1), .01, 0, (26.9, 0, 1 + T))

# ---- radio: the desk, an old set with valves, a map of the ice
b = B['desk'][0]; box('solid', *lohi(b, 0, .72), 'boards', (.95, .66, .42), .04); box('solid', (b['x0'] - .03, .72, b['z0']), (b['x1'], .78, b['z1']), 'boards', (1.15, .82, .52), .02)
for i, n in enumerate(('wave', 'code', 'radar')): screen(b['x0'] + .42, .8, b['z0'] + .6 + i * 1.15, .78, .48, n, -math.pi / 2, .14)
box('solid', (30.4, 0, 8.14), (31.3, .8, 8.6), 'boards', (.9, .6, .38), .04); box('solid', (30.5, .8, 8.2), (31.2, 1.2, 8.55), 'white', (.5, .6, .45), .05); glow([(30.58, .98, 8.555), (30.9, .98, 8.555), (30.9, 1.14, 8.555), (30.58, 1.14, 8.555)], 'warm'); [lathe('solid', [(.035, -.03), (.035, .0)], (30.98 + i * .1, .9, 8.57), 'steel', (1.3, 1.1, .8), 8) for i in range(2)]
picture(34.4, .5, 8 + T, 1.1, .62, 0, 'map', (1.1, .95, .7)); panel(job('wires', 'radio'), 'switches'); tube('solid', bend((35.6, 1.4, 13.6), (35.6, .8, 13.6), (35.4, .0, 13.4), r=.2), .04, 'steel')

# ---- control
b = B['desk'][1]; box('solid', *lohi(b, 0, .72), 'dark', (1.7, 1.9, 2.3), .04); box('solid', (b['x0'], .72, b['z0'] + .3), (b['x1'], .8, b['z1'] + .04), 'keys', (.8, .85, 1), .02, faces=dict(top=('keys', (0, 0, 1, .55), (.9, .95, 1.1))))
for i, n in enumerate(('graph', 'radar', 'map', 'bars')): screen(b['x0'] + .5 + i * 1.0, .84, b['z0'] + .2, .86, .54, n, 0, .12)
picture(27.86, .46, 12.6, 1.0, .62, -math.pi / 2, 'stars', (.6, 1.1, 1.6)); chair(25.2, 10.7, math.pi); pot(23.5, 14.5, .9, 3)

# ---- store: shelves of wood, sledges, tanks
for b, c in zip(B['crate'], ((1.1, .75, .42), (.5, .72, .95))): crate(b['x0'], b['z0'], b['x1'], b['z1'], 1.05, c)
crate(18.7, 19.6, 19.5, 20.4, .6, (1.2, .32, .22), 1.05); b = B['tank'][0]
for z0 in (18.92, 19.88): lathe('solid', [(.4, 0), (.43, .05), (.43, 1.1), (.38, 1.25), (.2, 1.31), (.1, 1.31), (.1, 1.4), (0, 1.4)], (24.45, 0, z0), 'steel', RED, 22)
box('solid', (23.98, .3, 19.15), (24.16, .95, 19.65), 'dark', (1.8, 1.8, 2), .03); screen(23.975, .44, 19.4, .38, .4, 'power', -math.pi / 2, frame=False)
panel(job('wires', 'store'), 'switches'); panel(job('balance', 'store'), 'wave'); panel(PLAN['light'], 'switches', (1.9, 1.8, 1.5)); disc('glow', (17.9, .01, 18.8), .44, 'plain', (1, .85, .25), 32, .4)

# ---- the dome: the telescope under the sky
x, z, r = [PLAN['rounds'][2][k] for k in 'xzr']
lathe('solid', [(r, 0), (r, .08), (r - .1, .14), (.5, .16), (.3, .24), (.22, .5), (.26, .9), (.2, .96), (0, .96)], (x, 0, z), 'steel', (.72, .7, .9), 28); disc('glow', (x, .143, z), r - .14, 'plain', (.5, .4, 1), 40, r - .19)
d = np.array((-.55, .66, -.5)); d /= np.linalg.norm(d); c = np.array((x, 1.18, z))
for a0, a1, rr, t in ((-.62, .95, .17, (1.25, 1.2, 1.12)), (.9, 1.04, .2, (1.3, .85, .3)), (-.72, -.6, .11, (.6, .6, .7)), (-.2, -.08, .19, (1.3, .85, .3))): tube('solid', [c + d * a0, c + d * a1], rr, 'steel', t, 18)
for s in (-.24, .24): box('solid', (s - .03, .9, -.1), (s + .03, 1.32, .1), 'steel', (.8, .8, .95), .02, -.84, (x, 0, z))
b = B['chart'][0]; box('solid', *lohi(b, .66, .74), 'boards', (1.1, .8, .5), .02); [box('solid', (a, 0, bz), (a + .07, .68, bz + .07), 'boards', (1, .7, .45), .01) for a in (b['x0'] + .04, b['x1'] - .11) for bz in (b['z0'] + .04, b['z1'] - .11)]; glow([(b['x0'] + .1, .745, b['z1'] - .1), (b['x1'] - .1, .745, b['z1'] - .1), (b['x1'] - .1, .745, b['z0'] + .1), (b['x0'] + .1, .745, b['z0'] + .1)], 'stars', (.9, .8, 1.6))
picture(28.14, .46, 20.6, 1.0, .62, math.pi / 2, 'stars', (.7, 1.0, 1.6)); panel(job('wires', 'dome'), 'switches'); pot(28.5, 17.6, .9, 2)

# ------------------------------------------------------------------ the yard: drifts, boulders, the weather mast, lamps, tracks
for q in PLAN['rounds'][3:5]:
    lathe('solid', [(q['r'] * k, q['r'] * y) for k, y in ((1, 0), (.96, .35), (.72, .8), (.36, 1.05), (0, 1.1))], (q['x'], 0, q['z']), 'steel', (.5, .52, .6), 7); heap(q['x'], q['z'], q['r'] * 1.02, q['r'] * 1.24)
q = PLAN['rounds'][5]; mx, mz = q['x'], q['z']
lathe('solid', [(.35, 0), (.33, .1), (.08, .16), (.06, 2.4), (0, 2.4)], (mx, 0, mz), 'steel', RED, 14); tube('solid', [(mx - .5, 2.1, mz), (mx + .5, 2.1, mz)], .02, 'steel'); [lathe('solid', [(.0, -.05), (.07, 0), (0, .05)], (mx + s * .5, 2.12, mz), 'white', CREAM, 8) for s in (-1, 1)]; box('solid', (-.22, .55, .08), (.22, 1.05, .2), 'white', CREAM, .03, 0, (mx, 0, mz + .02)); screen(mx, .63, mz + .226, .32, .3, 'bars', frame=False); lathe('glow', [(.05, 0), (.05, .08), (0, .1)], (mx, 2.4, mz), 'plain', (1, .1, .08), 8)
b = B['drums'][0]; barrel(7.72, 9.72, RED); barrel(8.28, 9.68, (.35, .55, .85))
for x, z, r, h in ((7.5, 16.5, .55, .32), (14.6, 9.5, .7, .4), (14.5, 14.9, .45, .25), (16.6, 17.5, .5, .3), (12.5, 22.6, .6, .36), (16.5, 22.6, .6, .4), (6.4, 18.6, .4, .22), (35.5, 16.5, .5, .3), (31.4, 14.5, .35, .2), (11.4, 9.35, .3, .16), (9.0, 18.75, .35, .18)): heap(x, z, r, h)
lamp_post(11.9, 16.75, 2.3, (-.5, -.5)); lamp_post(8.2, 18.75, 2.3, (.6, -.4)); lamp_post(16.75, 21.0, 2.3, (-.7, -.2)); lamp_post(35.7, 16.7, 2.3, (-.7, -.5))
for s in (20.72, 21.62):  # tracks of the snow cat
    for i in range(18): a = 12.6 + i * .22; quad('solid', [(a, .012, s + .34), (a + .12, .012, s + .34), (a + .12, .012, s), (a, .012, s)], 'snow', (.2, .2, .5, .5), (.66, .74, .88))

# ------------------------------------------------------------------ roofs under snow between the rooms, outer walls, the field of snow
CELLS = {(x, z) for x in range(36) for z in range(23) if room(x + .5, z + .5)}; BUILT = CELLS | {(x + a, z + c) for x, z in CELLS for a in (-1, 0, 1) for c in (-1, 0, 1)}
def snow(): k = R.uniform(.94, 1.06); return (1.05 * k, 1.08 * k, 1.14 * k)
for x, z in sorted(BUILT - CELLS): quad('roof', [(x, HT + .02, z + 1), (x + 1, HT + .02, z + 1), (x + 1, HT + .02, z), (x, HT + .02, z)], 'snow', (0, 0, 1, 1), snow())
for x, z in sorted(BUILT):
    for (dx, dz), p in (((0, 1), ((x, z + 1), (x + 1, z + 1))), ((0, -1), ((x + 1, z), (x, z))), ((1, 0), ((x + 1, z + 1), (x + 1, z))), ((-1, 0), ((x, z), (x, z + 1)))):
        if (x + dx, z + dz) in BUILT: continue
        (ax, az), (bx, bz) = p; o = .14; q = lambda y, e: [(ax + dx * e, y, az + dz * e), (bx + dx * e, y, bz + dz * e)]
        a, b2 = q(-.3, 0); c2, d2 = q(HT - .1, 0); quad('roof', [a, b2, d2, c2], 'corru', (0, 0, 1, 1), (1.5, .3, .19)); a, b2 = q(HT - .1, 0); c2, d2 = q(HT - .06, o); quad('roof', [a, b2, d2, c2], 'dark', (0, 0, 1, .2)); a, b2 = q(HT - .06, o); c2, d2 = q(HT + .02, o * .8); quad('roof', [a, b2, d2, c2], 'snow', (0, 0, 1, .2), snow()); a, b2 = q(HT + .02, o * .8); c2, d2 = q(HT + .02, 0); quad('roof', [a, b2, d2, c2], 'snow', (0, .8, 1, 1), snow())
        if (x + z) % 3 == 0 and dz > 0: glow([(x + .22, .5, z + 1.012), (x + .78, .5, z + 1.012), (x + .78, .98, z + 1.012), (x + .22, .98, z + 1.012)], 'warm', (1, .78, .5)); box('roof', (x + .16, .42, z + 1), (x + .84, .5, z + 1.1), 'snow', (1.1, 1.12, 1.16), .02)
def land(x, z):
    """How high the snow lies out there: blown up against the huts, in long waves further out."""
    d = max(0, max(0 - x, x - 36), max(-1 - z, z - 24)); return -.28 + .5 * math.exp(-((d - 1.6) / 1.1) ** 2) * (.6 + .4 * math.sin(x * .7 + z * .9)) + min(1, d / 6) * (.35 * math.sin(x * .23 + 1) * math.cos(z * .31) + .22 * math.sin(x * .5 - z * .37)) + max(0, d - 12) * .05
S = 1.5; nx, nz = int(84 / S), int(66 / S); v = []; uv = []; f = []; tt = []
for j in range(nz + 1):
    for i in range(nx + 1): x, z = -24 + i * S, -20 + j * S; v.append((x, land(x, z), z)); uv.append(at('snow', abs(((i * .5) % 2) - 1), abs(((j * .5) % 2) - 1))); k = 1 + .05 * math.sin(x * 1.7 + z * 2.3); tt.append((1.0 * k, 1.03 * k, 1.1 * k))
for j in range(nz):
    for i in range(nx):
        x, z = -24 + i * S, -20 + j * S
        if x >= 1.5 and x + S <= 34.5 and z >= 1.5 and z + S <= 21.5: continue
        f.append((j * (nx + 1) + i, (j + 1) * (nx + 1) + i, (j + 1) * (nx + 1) + i + 1, j * (nx + 1) + i + 1))
add('roof', v, f, uv, tt, True)
# things on the roofs and around: stove pipes, a dish, a wind wheel, flags, sledges, penguins that wonder
for x, z in ((12.6, 1.0), (24.0, 3.5), (2.2, 8.0), (2.5, 18.5), (26.3, 18.5)): lathe('roof', [(.13, 0), (.13, .7), (.19, .72), (.19, .8), (.0, .92)], (x, HT, z), 'steel', (.8, .8, .9), 12); heap(x, z + .3, .4, .1, 'roof', 12)
lathe('roof', [(.1, 0), (.12, .3), (.7, .75), (.74, .78), (.6, .72), (0, .42)], (24.1, HT, 1.5), 'white', CREAM, 24)
wx, wz = -1.9, 11.0; tube('roof', [(wx, 0, wz), (wx, 4.2, wz)], .07, 'steel', (1.2, 1.2, 1.25)); box('roof', (-.14, 4.1, -.3), (.14, 4.36, .3), 'white', CREAM, .05, 0, (wx, 0, wz))
for i in range(3): a = i / 3 * math.tau + .4; add('roof', [(wx + math.sin(a) * .1 + math.cos(a) * .07, 4.23 + math.cos(a) * .1 - math.sin(a) * .07, wz + .33), (wx + math.sin(a) * 1.5, 4.23 + math.cos(a) * 1.5, wz + .36), (wx + math.sin(a) * .1 - math.cos(a) * .07, 4.23 + math.cos(a) * .1 + math.sin(a) * .07, wz + .33)], [(0, 1, 2), (0, 2, 1)], [at('white', .5, .5)] * 3, (1.2, 1.15, 1.1))
for i, (x, z) in enumerate(((3, 26.5), (9, 27.2), (15, 26.6), (21, 27.4), (27, 26.8), (33, 27.2), (38.6, 22), (38.9, 15), (38.5, 8))):  # a line of flags, so that nobody gets lost
    y = land(x, z); tube('roof', [(x, y, z), (x, y + 1.3, z)], .025, 'boards', (1, .7, .45), 5); add('roof', [(x, y + 1.28, z), (x + .42, y + 1.15, z + .05), (x, y + .98, z)], [(0, 1, 2), (0, 2, 1)], [at('white', .5, .5)] * 3, (1.5, .35, .15) if i % 2 else (1.4, 1.1, .2))
def penguin(x, z, yaw, s=1.0):
    y = land(x, z); o = (x, y, z); lathe('roof', [(.0, 0), (.1 * s, .02), (.15 * s, .14 * s), (.145 * s, .28 * s), (.09 * s, .4 * s), (.095 * s, .46 * s), (.06 * s, .54 * s), (0, .56 * s)], o, 'white', (.1, .12, .18), 12); c = spin([(0, .22 * s, .075 * s)], yaw, o)[0]; lathe('roof', [(0, -.16 * s), (.085 * s, -.1 * s), (.09 * s, .05 * s), (0, .13 * s)], c, 'white', (1.2, 1.2, 1.2), 10); add('roof', spin([(-.025 * s, .46 * s, .08 * s), (.025 * s, .46 * s, .08 * s), (0, .445 * s, .18 * s)], yaw, o), [(0, 1, 2), (0, 2, 1)], [at('white', .5, .5)] * 3, (1.5, .8, .15))
for x, z, a, s in ((11.5, 26.0, .3, 1), (12.1, 26.3, -.4, .9), (12.0, 25.6, 1.2, .8), (24.6, 26.2, 2.8, 1), (25.2, 25.9, -2.2, .95), (37.8, 18.6, -1.4, 1), (37.9, 19.3, -1.0, .85), (-1.6, 20.5, 1.4, 1)): penguin(x, z, a, s * 1.25)
for x, z, r, h in ((5, 25.4, 1.0, .5), (18, 25.3, 1.2, .55), (30, 25.5, 1.4, .6), (37.6, 11, 1.1, .5), (-1.3, 4, 1.2, .5), (37.4, 3, 1.3, .6), (-1.2, 15.5, 1.0, .5)): heap(x, z, r, h + land(x, z), 'roof')
