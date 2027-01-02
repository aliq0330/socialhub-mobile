"""Gemideki Hain: the submarine (docs/STARSHIP.md). Read by `place.py`. Two hulls of riveted steel side by side, five glass-lit crossings, brass, dark wood, the deep sea outside."""
from kit import *
TILES[:] = ['deck', 'lino', 'grate', 'rubber', 'rivet', 'frames', 'veneer', 'skirt', 'white', 'dark', 'steel', 'hazard', 'crate', 'hatch', 'keys', 'hull']
BRASS, RED, CREAM, GREEN = (1.5, 1.05, .5), (1.2, .2, .13), (1.15, 1.08, .95), (.28, .62, .5)
ACCENT = dict(ballast=(.2, .75, 1), bunks=(1, .68, .35), galley=(1, .62, .25), sonar=(.2, 1, .55), helm=(.25, 1, .8), engine=(1, .42, .1), battery=(1, .85, .2), torpedo=(1, .24, .16), medbay=(.4, 1, .85), airlock=(.15, .8, 1), guard=(.45, .6, 1), oxygen=(.6, .9, 1), hall=(1, .7, .35), tunnel=(.2, .85, 1))
FLOOR = dict(hall=('deck', (.72, .78, .84)), tunnel=('grate', (.8, 1.0, 1.1)), ballast=('deck', (.62, .76, .86)), bunks=('rubber', (1.9, 1.5, 1.3)), galley=('lino', (1.15, 1.05, .9)), sonar=('rubber', (1.2, 1.7, 1.5)), helm=('rubber', (1.2, 1.5, 1.7)), engine=('deck', (.82, .76, .7)), battery=('rubber', (1.6, 1.5, 1.2)), torpedo=('deck', (.9, .78, .72)), medbay=('lino', (.9, 1.02, 1.0)), airlock=('grate', (.9, 1.05, 1.15)), guard=('rubber', (1.2, 1.35, 1.9)), oxygen=('lino', (.82, .95, 1.06)))
def tile(r, x, z, n, t):
    if r == 'galley' and math.dist((x + .5, z + .5), (18.5, 3.7)) < 2.7: return 'lino', (.42, .62, .68)
    if r == 'torpedo' and 18 <= z < 22: return 'grate', (1.1, 1.0, .95)
    if r == 'engine' and x in (3, 4) and z >= 16: return 'grate', (1.1, 1.0, .9)
    if r == 'helm' and z < 8 and math.dist((x + .5, z + .5), (32, 5)) < 1.6: return 'grate', (.95, 1.15, 1.2)
    return n, t
KIND = dict(hall=['frames', 'rivet', 'frames', 'rivet'], tunnel=['rivet'], ballast=['rivet', 'frames'], bunks=['veneer'], galley=['veneer', 'rivet'], sonar=['frames', 'rivet'], helm=['veneer', 'frames'], engine=['rivet', 'frames'], battery=['rivet'], torpedo=['frames', 'rivet'], medbay=['rivet'], airlock=['rivet', 'frames'], guard=['veneer', 'rivet'], oxygen=['frames', 'rivet'])
PAINT = dict(hall=(.8, .92, .84), tunnel=(.42, .78, .9), ballast=(.6, .82, .95), bunks=(1.5, 1.3, 1.1), galley=(1.3, 1.2, 1.02), sonar=(.55, .82, .7), helm=(1.1, 1.1, 1.0), engine=(.95, .8, .62), battery=(1.05, .95, .6), torpedo=(1.0, .72, .62), medbay=(1.0, 1.15, 1.12), airlock=(.58, .88, 1.0), guard=(.95, 1.0, 1.2), oxygen=(.8, .98, 1.08))
FRAME = lambda d: ACCENT[d['room']]
WHITE = dict(hall=(1, .84, .6), tunnel=(.5, .9, 1), ballast=(.62, .88, 1), bunks=(1, .76, .5), galley=(1, .8, .55), sonar=(.45, 1, .7), helm=(.62, .95, .9), engine=(1, .7, .45), battery=(1, .88, .58), torpedo=(1, .62, .5), medbay=(.85, 1, .98), airlock=(.5, .88, 1), guard=(.68, .76, 1), oxygen=(.82, .96, 1))
POWER = dict(hall=10, tunnel=7, ballast=13, bunks=13, galley=17, sonar=9, helm=11, engine=13, battery=12, torpedo=14, medbay=17, airlock=12, guard=11, oxygen=15)
SKY = ((.06, .42, .55), .3); SUN = (1.0, (.25, .8, .95), (20, -14))
LAMPS = [(40, (.15, .8, 1), (33, .5, 18.6), .8), (16, (.2, 1, .6), (27, 1.3, 2.4), .3), (14, (.2, 1, .7), (32, 1.2, 5.0), .2), (26, (1, .4, .12), (4.35, .9, 18.5), .5), (18, (1, .2, .12), (18.5, 1.2, 3.7), .3),
         # lamps of the hull on the sea floor, and light under the crossings
         *[(260, (.35, .85, 1), (x, 1.6, 27.5), .5) for x in (4, 14, 24, 34)], *[(60, (.15, .8, 1), (x, -1.6, 11.5), .4) for x in (6.9, 30.5)], (200, (.35, .85, 1), (-4.5, 1.5, 11.5), .5), (200, (.35, .85, 1), (41, 1.5, 11.5), .5)]

# ------------------------------------------------------------------ small things that come back
def rivets(pts, tint=BRASS, r=.022):
    for p in pts: lathe('solid', [(r, 0), (r * .7, r * .6), (0, r * .8)], p, 'steel', tint, 6)
def pipe(pts, r=.05, tint=BRASS, rings=()):
    tube('solid', bend(*pts, r=.14), r, 'steel', tint)
    for a, b in rings: tube('solid', [a, b], r * 1.45, 'steel', tuple(c * .8 for c in tint), 10)
def porthole(x, z, yaw, r=.24, y=.84, g=(.35, .95, 1.1)):
    """A round window of brass with the sea behind it."""
    o = (x, 0, z); n = 20; ring = lambda q, d: spin([(math.sin(i / n * math.tau) * q, y + math.cos(i / n * math.tau) * q, d) for i in range(n)], yaw, o)
    a, b, c, d = ring(r + .07, .0), ring(r + .06, .06), ring(r, .06), ring(r, .02); v = [*a, *b, *c, *d]; f = [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for k in range(3) for i in range(n)]
    add('solid', v, [q[::-1] for q in f], [at('steel', .5, .5)] * len(v), BRASS, True); w = ring(r, .022); add('glow', w, [tuple(range(n))[::-1]], [at('stars', .5 + .4 * math.sin(i / n * math.tau), .5 + .4 * math.cos(i / n * math.tau)) for i in range(n)], g)
    for i in range(6): t = (i + .5) / 6 * math.tau; p = spin([(math.sin(t) * (r + .035), y + math.cos(t) * (r + .035), .062)], yaw, o)[0]; lathe('solid', [(.016, -.01), (.016, .008), (0, .012)], p, 'steel', (1.1, .75, .35), 6)
def wheel(x, y, z, yaw, r=.2, tint=RED, out=.18):
    o = (x, y, z); tube('solid', spin([(math.sin(i / 16 * math.tau) * r, math.cos(i / 16 * math.tau) * r, out) for i in range(17)], yaw, o), .024, 'white', tint, 6); tube('solid', spin([(0, 0, 0), (0, 0, out + .02)], yaw, o), .032, 'steel', BRASS, 8)
    for i in range(3): a = i / 3 * math.pi; tube('solid', spin([(math.sin(a) * r, math.cos(a) * r, out), (-math.sin(a) * r, -math.cos(a) * r, out)], yaw, o), .014, 'white', tint, 5)
def gauge(x, y, z, yaw, r=.1, c=(1, .9, .7)):
    o = (x, y, z); n = 14; v = spin([(math.sin(i / n * math.tau) * q, math.cos(i / n * math.tau) * q, d) for q, d in ((r + .025, 0), (r + .02, .05), (r, .05)) for i in range(n)], yaw, o)
    add('solid', v, [(k * n + i, (k + 1) * n + i, (k + 1) * n + (i + 1) % n, k * n + (i + 1) % n) for k in range(2) for i in range(n)], [at('steel', .5, .5)] * len(v), BRASS, True); add('glow', spin([(math.sin(i / n * math.tau) * r, math.cos(i / n * math.tau) * r, .045) for i in range(n)], yaw, o), [tuple(range(n))[::-1]], [at('plain', .5, .5)] * n, tuple(q * .7 for q in c))
    a = R.uniform(-1, 1); add('solid', spin([(-.008, 0, .05), (.008, 0, .05), (math.sin(a) * r * .8, math.cos(a) * r * .8, .05)], yaw, o), [(0, 1, 2), (0, 2, 1)], [at('dark', .5, .5)] * 3, (.5, .2, .2))
def crate(x0, z0, x1, z1, h, tint, y=0): n = ('crate', (0, 0, 1, 1), tint); box('solid', (x0, y + .02, z0), (x1, y + h, z1), 'crate', tint, .03, faces=dict(front=n, left=n, right=n, top=n, back=n))
def bottle(x, z, tint, r=.13, h=.95, y=0): lathe('solid', [(r, 0), (r + .01, .03), (r + .01, h * .72), (r * .8, h * .84), (r * .3, h * .9), (r * .3, h), (0, h)], (x, y, z), 'white', tint, 14)

# ------------------------------------------------------------------ marks, pipes along the corridors
for z in (8, 15):
    for x in range(9, 30, 3): glow([(x + .1, .006, z + .03), (x + 1.3, .006, z + .03), (x + 1.3, .006, z - .03), (x + .1, .006, z - .03)], 'plain', (1, .62, .25), .7)
for x0, x1 in ((3, 5), (9, 11), (18, 20), (27, 29), (32, 34)):  # the crossings: a yellow threshold at both ends and lamps along the floor
    for z in (9.3, 13.48): mark(x0 + .2, z, x1 - .2, z + .2)
    for s in (x0 + .26, x1 - .26):
        for z in (10.0, 10.9, 11.8, 12.7): glow([(s - .035, .007, z + .5), (s + .035, .007, z + .5), (s + .035, .007, z), (s - .035, .007, z)], 'plain', (.2, .9, 1), .9)
for x, z, r, c in ((18.5, 3.7, 2.6, 'galley'), (4.5, 5, 1.75, 'ballast'), (32, 5, 1.25, 'helm'), (33, 18.6, 1.95, 'airlock'), (27, 19.9, .85, 'medbay')): disc('glow', (x, .009, z), r, 'plain', tuple(v * .9 for v in ACCENT[c]), 48, r - .05)
mark(16.5, 17.95, 22.5, 18.12); mark(16.5, 20.15, 22.5, 20.32)
for x, z, yaw in ((12.1, 7.13, 0), (18.6, 7.13, 0), (23.4, 7.13, 0), (28.6, 7.13, 0), (12.0, 15.87, math.pi), (19.6, 15.87, math.pi), (28.4, 15.87, math.pi)): porthole(x, z, yaw)
for x in (6.9, 24.5): gauge(x, 1.0, 14.13 if x > 20 else 1.13, 0)

# ---- galley: brass and dark wood, the round table with the alarm
b = B['counter'][0]; box('solid', *lohi(b, .08, .82), 'veneer', (1.3, 1.2, 1.1), .03, faces=dict(front=('veneer', (0, 0, 1, 1), (1.3, 1.2, 1.1)))); box('solid', (b['x0'] - .03, .82, b['z0']), (b['x1'] + .03, .89, b['z1'] + .06), 'steel', (1.4, 1.45, 1.5), .02); tube('solid', [(b['x0'], .76, b['z1'] + .08), (b['x1'], .76, b['z1'] + .08)], .018, 'steel', BRASS, 6)
lathe('solid', [(.2, 0), (.22, .03), (.22, .26), (.24, .28), (.2, .32), (.05, .36), (.05, .4), (0, .41)], (15.35, .89, .45), 'steel', (1.35, .85, .5), 20); lathe('solid', [(.15, 0), (.16, .02), (.16, .14), (.14, .14), (.13, .06), (0, .06)], (15.85, .89, .42), 'steel', (1.2, 1.2, 1.25), 18); [lathe('glow', [(.11, 0), (.11, .012), (0, .012)], (x, .885, .42), 'plain', (1, .3, .08), 14) for x in (15.35, 15.85)]
screen(16.4, 1.0, .3, .62, .36, 'switches', 0, .25); [bottle(17.1 + i * .17, .4, c, .055, .3, .89) for i, c in enumerate(((.5, .16, .1), (.2, .5, .3), (1, .75, .3), (.9, .9, .9)))]
b = B['shelf'][0]; box('solid', *lohi(b, 0, 1.35), 'veneer', (1.2, 1.1, 1.0), .03)
for r in range(3):
    tube('solid', [(b['x0'] + .04, .3 + r * .42, b['z1'] + .03), (b['x1'] - .04, .3 + r * .42, b['z1'] + .03)], .012, 'steel', BRASS, 5)
    for i in range(6): h = R.uniform(.14, .27); lathe('solid', [(.09, 0), (.1, .01), (.1, h), (.085, h + .03), (0, h + .03)], (b['x0'] + .2 + i * .28, .1 + r * .42, b['z1'] - .03), 'white', R.choice([(.95, .35, .2), (.95, .8, .5), (.3, .6, .7), (1, .95, .88)]), 10)
x, z, r = [PLAN['rounds'][0][k] for k in 'xzr']
lathe('solid', [(.6, 0), (.58, .05), (.2, .1), (.16, .5), (.3, .66), (r - .08, .7)], (x, 0, z), 'steel', BRASS, 40); lathe('solid', [(r - .06, 0), (r, .03), (r, .09), (r - .04, .11)], (x, .7, z), 'steel', (1.4, .95, .45), 40); disc('solid', (x, .812, z), r - .04, 'veneer', (1.5, 1.3, 1.1), 40)
disc('glow', (x, .8165, z), .5, 'plain', (.25, .9, 1), 40, .47); disc('solid', (x, .816, z), .32, 'hazard', (1, 1, 1), 24); lathe('solid', [(.24, 0), (.24, .05), (.2, .08), (.17, .08)], (x, .815, z), 'steel', BRASS, 24); lathe('glow', [(.165, .07), (.165, .12), (.14, .16), (.08, .185), (0, .19)], (x, .815, z), 'plain', (1, .08, .06), 20)
for i in range(8): a = i / 8 * math.tau + .3; lathe('solid', [(.045, 0), (.05, .01), (.05, .1), (.04, .1), (.038, .03), (0, .03)], (x + math.sin(a) * 1.08, .812, z + math.cos(a) * 1.08), 'white', [CREAM, (.3, .6, .75)][i % 2], 10)
porthole(14.0 + T, 2.6, math.pi / 2); porthole(14.0 + T, 4.9, math.pi / 2); porthole(23 - T, 2.4, -math.pi / 2); porthole(23 - T, 4.6, -math.pi / 2); porthole(18.95, T, 0, .28); pot(22.5, 6.4, 1.0, 1)

# ---- bunks: two beds above each other, twice
for b, c in zip(B['bunk'], ((.2, .5, .62), (.95, .42, .2))):
    for y in (.16, .86):
        box('solid', (b['x0'], y, b['z0']), (b['x1'], y + .1, b['z1']), 'steel', (.7, .8, .84), .03); box('solid', (b['x0'] + .05, y + .1, b['z0'] + .04), (b['x1'] - .05, y + .24, b['z1'] - .06), 'white', (1.05, 1.02, .96), .06); box('solid', (b['x0'] + .62, y + .15, b['z0'] + .03), (b['x1'] - .04, y + .265, b['z1'] - .02), 'white', c, .05); box('solid', (b['x0'] + .1, y + .2, b['z0'] + .14), (b['x0'] + .5, y + .33, b['z1'] - .14), 'white', CREAM, .05)
    for a in (b['x0'] + .04, b['x1'] - .04):
        for q in (b['z0'] + .05, b['z1'] - .05): tube('solid', [(a, 0, q), (a, 1.3, q)], .03, 'steel', (.8, .9, .94), 7)
    for i in range(4): tube('solid', [(b['x1'] - .42, .2 + i * .22, b['z1'] + .03), (b['x1'] - .12, .2 + i * .22, b['z1'] + .03)], .016, 'steel', BRASS, 5)
porthole(8 + T, 3.4, math.pi / 2); crate(8.35, 4.1, 8.95, 4.8, .46, (.45, .6, .62)); pot(12.4, 6.3, .85, 0)

# ---- ballast: the great pump, tanks, two wheels on the wall
x, z, r = [PLAN['rounds'][1][k] for k in 'xzr']
lathe('solid', [(r, 0), (r, .1), (r - .12, .18), (r - .16, .5), (r - .04, .56), (r - .04, .68), (r - .16, .74), (r - .2, 1.0), (.6, 1.16), (.3, 1.22), (.3, 1.36), (.2, 1.4), (0, 1.4)], (x, 0, z), 'rivet', (.62, .95, 1.05), 36)
for y in (.12, .56, 1.0): rivets([(x + math.sin(a) * (r - .07 if y < .9 else r - .22), y + .05, z + math.cos(a) * (r - .07 if y < .9 else r - .22)) for a in [i / 18 * math.tau for i in range(18)]])
lathe('solid', [(.17, 0), (.17, .05), (0, .05)], (x, 1.4, z), 'steel', BRASS, 16)
for a in (.7, 2.3, 3.9, 5.5): sx, sz = math.sin(a), math.cos(a); pipe([(x + sx * .8, .9, z + sz * .8), (x + sx * 1.35, .9, z + sz * 1.35), (x + sx * 1.35, 0, z + sz * 1.35)], .07, BRASS)
box('solid', (5.45, .4, 4.7), (5.72, 1.05, 5.3), 'dark', (1.8, 1.9, 2.1), .03); screen(5.73, .5, 5, .46, .44, 'bars', math.pi / 2, frame=False)
for zz in (2.8, 7.2): pipe([(1.3, 0, zz - .7), (1.3, .8, zz - .7), (1.3, .8, zz + .7), (1.3, 0, zz + .7)], .085, (.5, .8, .95)); wheel(1.34, .8, zz, math.pi / 2, .26, RED, .2); disc('glow', (1.95, .01, zz), .46, 'plain', (.3, .85, 1), 32, .42)
j = job('fuel', 'ballast'); box('solid', (j['x'] - .42, 0, 1.1), (j['x'] + .42, 1.2, 1.4), 'rivet', (.6, .85, .95), .04); screen(j['x'], .62, 1.405, .5, .4, 'wave', frame=False); [gauge(5.6 + i * .34, 1.0, 1.13, 0, .1, c) for i, c in enumerate(((.5, 1, .9), (1, .85, .5), (1, .45, .3)))]; porthole(1 + T, 5, math.pi / 2, .28)

# ---- sonar: the round green eye, a globe above the desk
b = B['desk'][0]; box('solid', *lohi(b, 0, .72), 'rivet', (.5, .8, .68), .04); box('solid', (b['x0'], .72, b['z0'] + .3), (b['x1'], .79, b['z1'] + .03), 'keys', (.7, 1, .85), .02, faces=dict(top=('keys', (0, 0, 1, .55), (.75, 1.05, .9))))
for i, n in enumerate(('wave', 'radar', 'radar', 'graph')): screen(b['x0'] + .55 + i * 1.1, .84, b['z0'] + .18, .92, .56, n, 0, .12)
panel(job('count', 'sonar'), 'target'); porthole(24 + T, 2.4, math.pi / 2); porthole(30 - T, 3.4, -math.pi / 2); porthole(30 - T, 5.2, -math.pi / 2); pot(29.4, 6.3, .9, 3)

# ---- helm: the periscope, two wheels, a wall of lights
b = B['pilot'][0]; box('solid', *lohi(b, 0, .7), 'veneer', (1.2, 1.1, 1.0), .04); box('solid', (b['x0'] - .04, .7, b['z0']), (b['x1'], .77, b['z1']), 'steel', BRASS, .02)
for i, n in enumerate(('map', 'code', 'bars', 'wave')): screen(b['x0'] + .5, .8, b['z0'] + .62 + i * 1.05, .88, .5, n, -math.pi / 2, .16)
for zz in (4.35, 5.65): wheel(b['x0'] - .02, .78, zz, -math.pi / 2, .2, (.5, .26, .12), .16)
x, z, r = [PLAN['rounds'][2][k] for k in 'xzr']
lathe('solid', [(r, 0), (r, .07), (.2, .12), (.13, .16), (.13, .74), (.2, .78), (.2, 1.22), (.13, 1.26), (.13, 1.78), (.22, 1.8), (.22, 1.88), (0, 1.88)], (x, 0, z), 'steel', BRASS, 20); [tube('solid', [(x + s * .16, .98, z), (x + s * .46, .98, z)], .026, 'dark', (2, 2, 2.2), 7) for s in (-1, 1)]; box('solid', (x - .13, .88, z + .12), (x + .13, 1.1, z + .28), 'dark', (1.9, 1.9, 2.1), .04); glow([(x - .07, .95, z + .284), (x + .07, .95, z + .284), (x + .07, 1.04, z + .284), (x - .07, 1.04, z + .284)], 'plain', (.3, 1, .8))
panel(job('wires', 'helm'), 'switches'); porthole(36 - T, 3.2, -math.pi / 2, .28); porthole(36 - T, 6.8, -math.pi / 2, .28); pot(35.3, 1.8, 1.0, 1)

# ---- engine room: two long diesels with brass heads
for b in B['diesel']:
    box('solid', *lohi(b, 0, .3), 'rivet', (.55, .62, .6), .05); box('solid', *lohi(b, .3, .86, .09), 'rivet', (.42, .72, .62), .07); cx = (b['x0'] + b['x1']) / 2
    for i in range(6):
        zz = b['z0'] + .42 + i * .68; box('solid', (cx - .36, .84, zz - .24), (cx + .36, 1.06, zz + .24), 'steel', BRASS, .05); lathe('solid', [(.13, 0), (.13, .1), (.07, .14), (.07, .22), (0, .22)], (cx, 1.05, zz), 'steel', (1.1, 1.1, 1.15), 14)
        for s in (-1, 1): pipe([(cx + s * .3, .98, zz), (cx + s * .52, .98, zz), (cx + s * .52, .5, zz)], .035, (1.3, .7, .35)); glow([(cx + s * .612, .44, zz + s * .1), (cx + s * .612, .44, zz - s * .1), (cx + s * .612, .56, zz - s * .1), (cx + s * .612, .56, zz + s * .1)], 'plain', (1, .42, .1))
    pipe([(cx, 1.36, b['z0'] + .2), (cx, 1.36, b['z1'] - .2)], .09, (.8, .62, .5)); lathe('solid', [(.3, 0), (.3, .12), (0, .12)], (cx, .3, b['z1'] - .02), 'steel', BRASS, 20)
panel(job('wires', 'engine'), 'switches'); [gauge(3.0 + i * .36, 1.02, 21.87, math.pi, .11, c) for i, c in enumerate(((1, .8, .4), (1, .4, .25), (.6, 1, .8), (1, .8, .4)))]; porthole(1 + T, 16.0, math.pi / 2); bottle(7.3, 21.5, RED, .15, .8); bottle(7.3, 21.1, (.9, .7, .2), .15, .8)

# ---- battery
for b in B['cells']:
    for i in range(6):
        a = b['x0'] + .02 + i * .597; box('solid', (a, 0, b['z0']), (a + .56, .86, b['z1']), 'rivet', (.95, .78, .3) if i % 2 else (.32, .36, .42), .035); glow([(a + .12, .5, b['z1'] + .004), (a + .44, .5, b['z1'] + .004), (a + .44, .74, b['z1'] + .004), (a + .12, .74, b['z1'] + .004)], 'bars', (1, 1, .8))
        for s in (-.13, .13): lathe('solid', [(.05, 0), (.05, .08), (0, .08)], (a + .28 + s, .86, (b['z0'] + b['z1']) / 2), 'steel', (1.5, .45, .2) if s > 0 else (.3, .3, .36), 9)
    tube('solid', [(b['x0'] + .15, .97, (b['z0'] + b['z1']) / 2)] + [p for i in range(6) for p in ((b['x0'] + .3 + i * .6, 1.0 + .03 * (i % 2), (b['z0'] + b['z1']) / 2),)], .022, 'dark', (2, .8, .4), 6)
panel(PLAN['light'], 'switches', (1.5, 1.5, 1.5)); disc('glow', (8.65, .01, 19.6), .44, 'plain', (1, .85, .25), 32, .4)
def seam(j):
    o = (j['x'], 0, j['z']); box('solid', (-.42, .3, -.02), (.42, 1.2, .05), 'hazard', (1, 1, 1), .02, j['r'], o); box('solid', (-.34, .38, .0), (.34, 1.12, .08), 'rivet', (.7, .85, .9), .02, j['r'], o)
seam(job('leaks', 'battery')); seam(job('leaks', 'airlock'))

# ---- torpedo room
for b in B['torpedo']:
    for x in (b['x0'] + .6, b['x0'] + 2.9, b['x1'] - .7): box('solid', (x - .12, 0, b['z0'] + .1), (x + .12, .42, b['z1'] - .1), 'rivet', (.5, .58, .62), .03)
    zz = (b['z0'] + b['z1']) / 2; n, v, uv, f, tt = 20, [], [], [], []; PR = [(0, 0), (.12, .2), (.3, .22), (.55, .36), (1.1, .4), (4.2, .4), (4.75, .33), (5.1, .2), (5.3, 0)]
    for x, q in PR:
        for i in range(n): a = i / n * math.tau; v.append((b['x0'] + .25 + x, .74 + math.cos(a) * q, zz + math.sin(a) * q)); uv.append(at('steel', .2 + .6 * (i % 2), .5)); tt.append((1.5, .22, .12) if x > 4.3 else (.5, .62, .66) if x > .5 else BRASS)
    for k in range(len(PR) - 1): f += [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for i in range(n)]
    add('solid', v, [q[::-1] for q in f], uv, tt, True)
    for x in (1.35, 2.6, 3.9): tube('solid', [(b['x0'] + .25 + x - .04, .74, zz), (b['x0'] + .25 + x + .04, .74, zz)], .415, 'steel', BRASS, 20)
    for i in range(4): a = i / 4 * math.tau + .78; box('solid', (b['x0'] + .32, .72, zz + math.sin(a) * .34 - .02), (b['x0'] + .62, .76, zz + math.sin(a) * .34 + .02), 'steel', BRASS, .006)
for zz in (19.0, 21.5):  # the tubes they leave by
    o = (24 - T - .01, .76, zz); n = 24; v = spin([(math.sin(i / n * math.tau) * q, math.cos(i / n * math.tau) * q, d) for q, d in ((.52, 0), (.52, .12), (.42, .16), (0, .17)) for i in range(n)], -math.pi / 2, o); add('solid', v, [(k * n + i, (k + 1) * n + i, (k + 1) * n + (i + 1) % n, k * n + (i + 1) % n) for k in range(3) for i in range(n)], [at('steel', .5, .5)] * len(v), (1.2, .85, .42), True); wheel(24 - T - .1, .76, zz, -math.pi / 2, .2, RED, .2)
panel(job('wires', 'torpedo'), 'switches'); crate(15.3, 18.2, 16.1, 19.0, .6, (.7, .5, .4))

# ---- medbay
for b in B['cot']:
    box('solid', *lohi(b, .1, .42, .04), 'rivet', (.9, 1.05, 1.05), .05); box('solid', *lohi(b, .42, .56), 'white', (1.1, 1.12, 1.1), .06); box('solid', (b['x0'] + .03, .5, b['z0'] + .8), (b['x1'] - .03, .585, b['z1'] - .02), 'white', (.25, .7, .72), .05); box('solid', (b['x0'] + .16, .54, b['z0'] + .12), (b['x1'] - .16, .66, b['z0'] + .5), 'white', CREAM, .05)
    box('solid', (b['x0'], 0, b['z0'] - .12), (b['x1'], 1.05, b['z0']), 'rivet', (.95, 1.1, 1.08), .04); screen((b['x0'] + b['x1']) / 2, .72, b['z0'] + .006, .5, .26, 'body', frame=False)
lathe('solid', [(.78, 0), (.76, .05), (.7, .07), (.0, .07)], (27, 0, 19.9), 'steel', (1.0, 1.1, 1.1), 32); disc('glow', (27, .073, 19.9), .62, 'plain', (.3, 1, .9), 40, .56); disc('glow', (27, .073, 19.9), .2, 'plain', (.3, 1, .9), 24, .16)
j = job('sort', 'medbay'); box('solid', (24.12, 0, j['z'] - .55), (24.5, .8, j['z'] + .55), 'rivet', (.95, 1.05, 1.03), .03); [lathe('glow', [(.05, 0), (.07, .03), (.06, .1), (.03, .15), (0, .16)], (24.31, .8, j['z'] - .36 + i * .24), 'plain', c, 10) for i, c in enumerate(((1, .35, .35), (.3, .6, 1), (1, .8, .25), (.35, .9, .5)))]
porthole(27, 22 - T, math.pi, .28); pot(29.4, 16.7 + 1.2, .8, 0)

# ---- the divers' room: suits of brass, the pool they leave by (its water moves: view/ship.ts)
x, z, r = [PLAN['rounds'][3][k] for k in 'xzr']
lathe('solid', [(r, 0), (r, .22), (r - .03, .27), (r - .18, .27), (r - .22, .22), (r - .22, .05)], (x, 0, z), 'steel', BRASS, 40); rivets([(x + math.sin(a) * (r - .1), .27, z + math.cos(a) * (r - .1)) for a in [i / 24 * math.tau for i in range(24)]], (1.2, .8, .36)); disc('solid', (x, .05, z), r - .2, 'dark', (.3, .9, 1.1), 32)
for s in (-.2, .2): tube('solid', bend((x - 1.0 - .2, .1, z + s), (x - 1.2, .95, z + s), (x - 1.62, .95, z + s), (x - 1.62, 0, z + s), r=.18), .025, 'steel', (1.3, 1.3, 1.35), 7)
b = B['suits'][0]; box('solid', (b['x0'] + .5, 0, b['z0']), (b['x1'], 1.4, b['z1']), 'veneer', (.8, .75, .7), .03)
for i, c in enumerate(((1.3, .78, .25), (.9, .55, .2))):
    zz = b['z0'] + .5 + i * 1.0; xx = b['x0'] + .32
    for s in (-.1, .1): lathe('solid', [(.1, 0), (.11, .05), (.08, .12), (.09, .5), (0, .52)], (xx, 0, zz + s), 'white', (.75, .6, .42), 10)
    lathe('solid', [(.14, 0), (.2, .1), (.2, .36), (.13, .44), (0, .44)], (xx, .46, zz), 'white', (.85, .68, .46), 14); lathe('solid', [(.2, 0), (.2, .04), (.15, .06), (.19, .14), (.2, .24), (.15, .36), (0, .41)], (xx, .88, zz), 'steel', BRASS, 18); glow([(xx - .195, 1.0, zz - .07), (xx - .195, 1.0, zz + .07), (xx - .195, 1.14, zz + .07), (xx - .195, 1.14, zz - .07)], 'plain', (.25, .8, 1))
panel(job('code', 'airlock'), 'lock'); panel(job('count', 'airlock'), 'target'); [bottle(34.4 + i * .36, 21.55, c) for i, c in enumerate(((.95, .75, .2), (.95, .75, .2), (.3, .6, .9)))]; porthole(33.5, 22 - T, math.pi, .3); porthole(36 - T, 17.6, -math.pi / 2, .26)

# ---- guard room: a wall of pictures; oxygen: three tanks
b = B['desk'][1]; box('solid', *lohi(b, 0, .72), 'veneer', (1.1, 1.05, 1.0), .04); box('solid', (b['x0'], .72, b['z0'] - .03), (b['x1'], .79, b['z1']), 'steel', BRASS, .02)
for i, n in enumerate(('map', 'target', 'radar', 'code')): screen(b['x0'] + .5 + i * 1.0, .82, b['z1'] - .26, .88, .54, n, math.pi, .12)
porthole(17 - T, 11.4, -math.pi / 2, .28)
for q in PLAN['rounds'][4:7]:
    x, z, r = q['x'], q['z'], q['r']; lathe('solid', [(r - .06, 0), (r - .05, .06), (r - .05, .9), (r - .12, 1.12), (.22, 1.3), (.1, 1.32), (.1, 1.42), (0, 1.42)], (x, 0, z), 'rivet', (.85, 1.1, 1.2), 24)
    for y in (.2, .8): tube('solid', [(x, y, z), (x, y + .07, z)], r - .03, 'steel', BRASS, 24)
    gauge(x, .55, z + r - .05, 0, .11, (.6, 1, .9)); pipe([(x, 1.38, z), (x, 1.38, 9.16)], .035)
j = job('order', 'oxygen'); panel(j, 'switches'); porthole(26 - T, 12.0, -math.pi / 2, .26); pot(21.6, 13.4, .8, 2)
panel(job('pairs', 'guard'), 'cells'); panel(job('wipe', 'bunks'), 'stars'); porthole(36 - T, 5.0, -math.pi / 2, .42, .8)

# ------------------------------------------------------------------ the hulls
def tone(): k = R.uniform(.86, 1.12); return (1.5 * k, 2.3 * k, 2.3 * k)
NORTH = [(38.0, 5), (37.0, 1.4), (33.4, -.6), (25, -1.2), (11, -1.2), (2.6, -.4), (-.4, 2.2), (-1.0, 5), (-.4, 8.2), (1.2, 9.5), (35.2, 9.5), (37.0, 8.6)]
SOUTH = [(38.0, 18), (37.0, 14.6), (35.2, 13.5), (1.2, 13.5), (-.4, 14.8), (-1.0, 18), (-.4, 20.8), (2.6, 23.2), (11, 24.2), (26, 24.2), (33.4, 23.4), (37.0, 21.4)]
SIDE = [(0, HT - .012), (.3, HT - .1), (.72, HT - .5), (.9, .35), (.8, -.45), (.3, -1.15), (-.4, -1.4)]
def near(p): return any(a - .6 < p[0] < b + .6 for a, b in ((3, 5), (9, 17), (18, 20), (21, 29), (32, 34))) and 9.3 < p[1] < 13.7
for H in (NORTH, SOUTH):
    plates(H, tone, 'hull'); m = len(H); nrm = []
    for i in range(m):
        a, b, c = H[i - 1], H[i], H[(i + 1) % m]; e = lambda p, q: (-(q[1] - p[1]) / math.dist(p, q), (q[0] - p[0]) / math.dist(p, q)); u, w = e(a, b), e(b, c); s = (u[0] + w[0], u[1] + w[1]); l = math.hypot(*s); mid = (sum(p[0] for p in H) / m, sum(p[1] for p in H) / m); k = 1 if (s[0] * (b[0] - mid[0]) + s[1] * (b[1] - mid[1])) > 0 else -1; nrm.append((s[0] / l * k, s[1] / l * k))
    for i in range(m):
        a, b, na, nb = H[i], H[(i + 1) % m], nrm[i], nrm[(i + 1) % m]; n = max(1, round(math.dist(a, b) / 1.0))
        for q in range(n):
            t0, t1 = q / n, (q + 1) / n; mixp = lambda t, o: (a[0] + (b[0] - a[0]) * t + (na[0] + (nb[0] - na[0]) * t) * o, a[1] + (b[1] - a[1]) * t + (na[1] + (nb[1] - na[1]) * t) * o)
            v, uv = [], []
            for o, y in SIDE:
                for t, u in ((t0, 0), (t1, 1)): p = mixp(t, o); v.append((p[0], y, p[1])); uv.append(at('hull', u, (y + 1.4) % 1.0))
            d = R.uniform(.8, 1.05); add('roof', v, [(j * 2, j * 2 + 1, j * 2 + 3, j * 2 + 2) for j in range(len(SIDE) - 1)], uv, (1.45 * d, 2.3 * d, 2.3 * d))
            p, pq = mixp(t0 + .36 / n, .905), mixp(t1 - .36 / n, .905)
            if q % 2 == 0 and not near(mixp(.5 * (t0 + t1), 0)): glow([(pq[0], .42, pq[1]), (p[0], .42, p[1]), (p[0], .66, p[1]), (pq[0], .66, pq[1])], 'warm', (1.0, .8, .5))
for x0, x1, h in ((3, 5, 0), (9, 11, 0), (12, 17, 1), (18, 20, 0), (21, 26, 1), (27, 29, 0), (32, 34, 0)):  # the crossings and the two rooms between the hulls
    a, b = x0 - .36, x1 + .36; plates([(b, 13.6), (b, 9.4), (a, 9.4), (a, 13.6)], tone, 'hull')
    for s, x in ((-1, a), (1, b)):
        for z in range(4):
            z0, z1 = 9.5 + z, 10.5 + z
            for (o, y), (o2, y2) in zip(SIDE[:5], SIDE[1:5]): k = .32; p = [(x + s * o * k, y, z0), (x + s * o * k, y, z1), (x + s * o2 * k, y2, z1), (x + s * o2 * k, y2, z0)]; quad('roof', p if s > 0 else p[::-1], 'hull', (0, 0, 1, .5), (1.4, 2.3, 2.4))
            zz = z0 + .5; g = [(x + s * .29, .4, zz + .2 * s), (x + s * .29, .4, zz - .2 * s), (x + s * .29, .7, zz - .2 * s), (x + s * .29, .7, zz + .2 * s)]; glow(g, 'plain', (.25, .9, 1), .9)
# the sail of the northern hull with its masts
def sail(y0, y1, k0, k1, tint):
    n = 24; cx, cz = 19.0, -2.0; ring = lambda k, y: [(cx + math.cos(i / n * math.tau) * 2.5 * k, y, cz + math.sin(i / n * math.tau) * .85 * k) for i in range(n)]; v = ring(k0, y0) + ring(k1, y1); add('roof', v, [(i, n + i, n + (i + 1) % n, (i + 1) % n) for i in range(n)], [at('hull', (i % 4) / 4, j) for j in (0, 1) for i in range(n)], tint, True); return ring(k1, y1)
sail(-.6, 1.3, 1.25, 1.0, (1.4, 2.2, 2.3)); top = sail(1.3, 2.3, 1.0, .9, (1.6, 2.4, 2.5)); add('roof', top, [tuple(range(24))[::-1]], [at('hull', .5, .5)] * 24, (1.7, 2.5, 2.6)); tube('roof', [(18.2, 2.2, -2), (18.2, 3.5, -2)], .07, 'steel', BRASS); tube('roof', [(19.1, 2.2, -2), (19.1, 3.1, -2)], .05, 'steel'); box('roof', (18.08, 3.45, -2.15), (18.34, 3.65, -1.85), 'steel', BRASS, .04)
for H, zc in ((0, 4.6), (1, 18.4)):  # fins and a screw of brass behind each hull
    for sz in (-1, 1): add('roof', [(-.6, .9, zc + sz * 1.5), (-2.9, .9, zc + sz * 3.1), (-2.9, .9, zc + sz * 1.6), (-1.2, .9, zc + sz * .6), (-.6, .7, zc + sz * 1.5), (-2.9, .8, zc + sz * 3.1), (-2.9, .8, zc + sz * 1.6), (-1.2, .7, zc + sz * .6)], [(0, 1, 2, 3), (3, 2, 1, 0), (0, 4, 5, 1), (1, 5, 4, 0), (1, 5, 6, 2), (2, 6, 5, 1)], [at('hull', .5, .5)] * 8, (1.5, 2.3, 2.4))
    tube('roof', [(-.8, .1, zc), (-3.3, .1, zc)], .24, 'steel', (.7, .9, .95), 14); hub = (-3.3, .1, zc)
    for i in range(7):
        a = i / 7 * math.tau; c, s = math.cos(a), math.sin(a); pt = lambda r, w, dx: (hub[0] + dx, hub[1] + c * r - s * w, hub[2] + s * r + c * w); v = [pt(.15, -.1, -.1), pt(.15, .1, .1), pt(.7, .3, .16), pt(1.15, .12, .06), pt(1.1, -.14, -.1), pt(.65, -.2, -.16)]; add('roof', v, [(0, 1, 2, 5), (5, 2, 3, 4), (5, 2, 1, 0), (4, 3, 2, 5)], [at('steel', .5, .5)] * 6, (1.5, .95, .4), True)
    lathe('roof', [(.24, -.12), (.2, .1), (.0, .28)], hub, 'steel', BRASS, 14)
for x, z in ((1.6, .6), (11.0, .2), (28.5, .0), (34.8, .4), (1.8, 22.9), (12.0, 23.4), (28.5, 23.2), (34.8, 22.9)): lathe('roof', [(.16, 0), (.16, .03), (.07, .06), (.07, .14), (.14, .17), (.14, .22), (0, .23)], (x, HT, z), 'steel', BRASS, 12)
for x0, x1, z in ((2.6, 7.2, 23.15), (26, 33, 23.45), (2.8, 10.6, -.55), (26, 33, -.75)):  # rails
    n = int((x1 - x0) / 1.1); tube('roof', [(x0, HT + .42, z), (x1, HT + .42, z)], .018, 'steel', BRASS, 5); [tube('roof', [(x0 + (x1 - x0) * i / n, HT, z), (x0 + (x1 - x0) * i / n, HT + .42, z)], .014, 'steel', BRASS, 5) for i in range(n + 1)]
# ------------------------------------------------------------------ the sea floor, rocks, weed and corals
def land(x, z): return -3.3 + .35 * math.sin(x * .35 + 1) * math.cos(z * .41) + .25 * math.sin(x * .8 - z * .55)
SS = 2.0; nx, nz = 34, 26; v, uv, f, tt = [], [], [], []
for j in range(nz + 1):
    for i in range(nx + 1): x, z = -16 + i * SS, -14 + j * SS; v.append((x, land(x, z), z)); uv.append(at('white', .5, .5)); k = .8 + .25 * math.sin(x * 1.3 + z * 1.9); tt.append((.75 * k, 1.0 * k, .85 * k))
f = [(j * (nx + 1) + i, (j + 1) * (nx + 1) + i, (j + 1) * (nx + 1) + i + 1, j * (nx + 1) + i + 1) for j in range(nz) for i in range(nx)]; add('roof', v, f, uv, tt, True)
def rock(x, z, r, h):
    v, uv, f = [], [], []; n = 9; y = land(x, z) - .2
    for j, (k, q) in enumerate(((1.1, 0), (1, .45), (.62, .85), (0.12, 1))):
        for i in range(n): a = i / n * math.tau; m = R.uniform(.8, 1.2); v.append((x + math.sin(a) * r * k * m, y + h * q * R.uniform(.9, 1.1), z + math.cos(a) * r * k * m)); uv.append(at('dark', R.random(), R.random()))
    for j in range(3): f += [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for i in range(n)]
    add('roof', v, f + [tuple(range(3 * n, 4 * n))], uv, (2.0, 2.6, 2.7), False)
def weed(x, z, h, tint):
    for q in range(3):
        a0 = R.uniform(0, 6); px, pz = x + math.sin(a0) * .25, z + math.cos(a0) * .25; y = land(x, z); n = 7; v = []; w = R.uniform(.1, .16); ph = R.uniform(0, 6)
        for i in range(n + 1): t = i / n; s = math.sin(t * 5 + ph) * .28 * t; v += [(px + s - w * (1 - t * .8), y + h * t, pz + s * .4), (px + s + w * (1 - t * .8), y + h * t, pz + s * .4)]
        add('roof', v, [g for i in range(n) for g in ((2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2), (2 * i + 2, 2 * i + 3, 2 * i + 1, 2 * i))], [at('white', .5, .5)] * len(v), tint, True)
def coral(x, z, s, tint):
    y = land(x, z)
    for i in range(6): a = i / 6 * math.tau + R.random(); l = R.uniform(.6, 1.1) * s; tube('roof', bend((x, y, z), (x + math.sin(a) * .2 * s, y + l * .5, z + math.cos(a) * .2 * s), (x + math.sin(a) * .55 * s, y + l, z + math.cos(a) * .55 * s), r=.2), .07 * s, 'white', tint, 6)
WEED, WARM, PINK = (.2, .75, .35), (1.3, .5, .2), (1.2, .3, .6)
for x, z, r, h in ((7.0, 11.5, .9, 1.5), (30.4, 11.3, .8, 1.3), (-5, 9, 2.4, 2.6), (-6, 24, 2.2, 2.2), (6, 28.2, 2.2, 1.9), (17, 29.5, 2.6, 2.2), (30, 28.6, 2.3, 2.1), (41.6, 23, 2.4, 2.8), (43, 10, 2.8, 3.2), (40.8, 1, 2.0, 2.4), (28, -5, 2.6, 2.6), (8, -5, 2.6, 2.8)): rock(x, z, r, h)
for x, z, h in ((6.2, 12.6, 2.6), (7.9, 10.6, 2.2), (30.0, 12.6, 2.5), (30.9, 10.4, 2.1), (-3.6, 11.6, 3.2), (-4.4, 21.5, 2.8), (3, 27.2, 2.4), (9.5, 27.6, 2.9), (14, 28, 2.3), (21, 28.3, 3.0), (26.5, 27.4, 2.4), (34, 27.6, 2.8), (40.5, 20, 3.0), (41.5, 14, 2.7), (40.4, 6, 2.9), (13, -4.2, 3.2), (24, -4.4, 3.4)): weed(x, z, h, WEED if R.random() < .6 else (.5, .62, .2))
for x, z, s, c in ((6.7, 10.4, .9, PINK), (30.5, 12.4, .8, WARM), (4.6, 28.4, 1.2, WARM), (12, 27.2, 1.1, PINK), (19, 27.3, 1.0, WARM), (28.2, 27.4, 1.2, PINK), (39.8, 17, 1.2, WARM), (-3.4, 15.5, 1.1, PINK), (39.6, 24.4, 1.2, PINK)): coral(x, z, s, c)
