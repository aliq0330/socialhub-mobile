"""Gemideki Hain: the spaceship (docs/STARSHIP.md). Read by `place.py`."""
from kit import *
ACCENT = dict(garden=(.25, 1, .4), reactor=(.1, .8, 1), lab=(.62, .38, 1), mess=(1, .62, .22), cargo=(1, .42, .1), med=(.3, 1, .82), pods=(1, .22, .2), watch=(.25, .5, 1), shield=(1, .3, .75), comms=(1, .85, .2), bridge=(.2, .62, 1), hall=(.55, .8, 1))
FLOOR = dict(hall=('plate', (1.05, 1.1, 1.2)), garden=('light', (.72, .86, .72)), reactor=('plate', (.8, .95, 1.1)), lab=('soft', (.8, .76, .92)), mess=('light', (1.0, .9, .78)), cargo=('plate', (1.35, 1.15, 1.0)), med=('soft', (.82, .95, .93)), pods=('plate', (1.2, 1.0, 1.05)), watch=('grate', (1.0, 1.1, 1.35)), shield=('light', (.86, .76, .9)), comms=('light', (.92, .88, .72)), bridge=('plate', (.85, 1.0, 1.4)))
def tile(r, x, z, n, t):
    if r == 'reactor' and math.dist((x + .5, z + .5), (4, 12)) < 2.9: return 'grate', (.9, 1.1, 1.25)
    if r == 'cargo' and (x in (17, 18) and z in (18, 19, 20) or x in (19, 20) and z in (20, 21, 22)): return 'grate', (1.2, 1.1, 1)
    if r == 'bridge' and 8 <= z < 16 and x >= 32: return 'light', (.42, .52, .78)
    if r == 'mess' and math.dist((x + .5, z + .5), (19, 3.7)) < 3: return 'soft', (.98, .8, .6)
    return n, t
KIND = dict(hall=['wall', 'slots', 'wall', 'ribs'], garden=['ribs', 'wall'], reactor=['slots', 'ribs'], lab=['wall', 'wall', 'slots'], mess=['wall', 'ribs'], cargo=['ribs', 'slots'], med=['wall'], pods=['slots', 'wall'], watch=['slots'], shield=['ribs', 'wall'], comms=['wall', 'slots'], bridge=['wall', 'ribs'])
PAINT = dict(hall=(.86, .92, 1.0), garden=(.82, .97, .84), reactor=(.7, .84, .95), lab=(.9, .84, 1.0), mess=(1.0, .88, .74), cargo=(.95, .78, .62), med=(.86, 1.0, .97), pods=(.95, .8, .78), watch=(.66, .76, 1.0), shield=(.98, .8, .93), comms=(1.0, .93, .7), bridge=(.62, .76, 1.0))
FRAME = lambda d: ACCENT[d['room']]
WHITE = dict(hall=(.75, .87, 1), garden=(.85, 1, .8), reactor=(.5, .85, 1), lab=(.88, .8, 1), mess=(1, .82, .6), cargo=(1, .8, .58), med=(.85, 1, .98), pods=(1, .72, .66), watch=(.5, .66, 1), shield=(1, .76, .95), comms=(1, .92, .66), bridge=(.52, .74, 1))
POWER = dict(hall=9, garden=15, reactor=10, lab=17, mess=16, cargo=11, med=18, pods=10, watch=9, shield=13, comms=13, bridge=10)
SKY = ((.35, .5, 1), .12); SUN = (.5, (.65, .78, 1), (35, -20))
LAMPS = [(90, (.2, .75, 1), (4, 1.1, 12), .5), (40, (1, .3, .8), (29, 1.0, 4.3), .35), (20, (1, .3, .2), (19.5, 1.2, 11.2), .4), (14, (.3, 1, .85), (12, .4, 13.2), .4)]

# ------------------------------------------------------------------ marks on the floor
for z in (7, 15):  # a line of light in the middle of the long corridors
    for x in range(8, 30, 2): glow([(x + .2, .006, z + 1.03), (x + 1.2, .006, z + 1.03), (x + 1.2, .006, z + .97), (x + .2, .006, z + .97)], 'plain', (.35, .75, 1), .8)
mark(17.15, 11.05, 21.85, 11.3); mark(17.3, 18.55, 19.1, 18.75); mark(17.3, 20.45, 19.0, 20.62)
for x, z, r, c in ((19, 3.7, 2.75, 'mess'), (4, 12, 2.05, 'reactor'), (29, 4.3, 1.5, 'shield'), (29.6, 20.1, 1.35, 'comms'), (12, 13.2, .85, 'med'), (32, 12, 1.1, 'bridge')):
    disc('glow', (x, .009, z), r, 'plain', tuple(v * .9 for v in ACCENT[c]), 48, r - .05)

# ---- mess: counter, shelf, the round table with the alarm
b = B['counter'][0]; box('solid', *lohi(b, .08, .82), 'white', (.95, .9, .84), .03); box('solid', (b['x0'] - .03, .82, b['z0']), (b['x1'] + .03, .9, b['z1'] + .06), 'dark', (2.2, 2.0, 1.9), .025); box('solid', *lohi(b, 0, .08, .05), 'dark')
for i in range(3): x = b['x0'] + .1 + i * .97; quad('solid', [(x, .16, b['z1'] + .003), (x + .87, .16, b['z1'] + .003), (x + .87, .76, b['z1'] + .003), (x, .76, b['z1'] + .003)], 'wall', (.02, .24, .98, .96), (1.0, .72, .46))
box('solid', (15.1, .9, .2), (15.55, 1.42, .6), 'steel', (.8, .82, .88), .05); screen(15.32, 1.14, .605, .26, .18, 'bars', frame=False); glow([(15.18, .95, .606), (15.46, .95, .606), (15.46, 1.08, .606), (15.18, 1.08, .606)], 'warm')
for i, c in enumerate(((.9, .3, .2), (.95, .75, .3), (.35, .7, .85), (.9, .9, .92))): lathe('solid', [(.045, 0), (.05, .02), (.058, .14), (.05, .14), (.045, .1), (0, .1)], (17.05 + i * .17, .9, .42), 'white', c, 12)
screen(16.4, 1.0, .3, .62, .36, 'switches', 0, .25)
b = B['shelf'][0]; box('solid', *lohi(b, 0, 1.3), 'dark', (2.0, 1.9, 1.9), .03)
for r in range(3):
    for i in range(6): h = R.uniform(.16, .3); x = b['x0'] + .09 + i * .28; box('solid', (x, .1 + r * .4, b['z1'] - .1), (x + .22, .1 + r * .4 + h, b['z1'] + .03), 'white', R.choice([(.95, .5, .25), (.9, .85, .75), (.4, .65, .8), (.85, .3, .3), (.5, .75, .5)]), .02)
x, z, r = PLAN['rounds'][0]['x'], PLAN['rounds'][0]['z'], PLAN['rounds'][0]['r']
lathe('solid', [(.62, 0), (.6, .06), (.34, .12), (.26, .34), (.3, .6), (.7, .68), (r - .06, .7), (r, .73), (r, .79), (r - .04, .81)], (x, 0, z), 'white', (.95, .93, .92), 40, tints={0: (.2, .2, .24), 1: (.2, .2, .24)}); disc('solid', (x, .81, z), r - .04, 'dark', (2.4, 2.3, 2.4), 40)
disc('glow', (x, .8145, z), r - .12, 'plain', ACCENT['mess'], 48, r - .17); disc('glow', (x, .8145, z), .5, 'plain', (.2, .85, 1), 40, .47); disc('solid', (x, .816, z), .32, 'hazard', (1, 1, 1), 24); lathe('solid', [(.24, 0), (.24, .05), (.2, .08), (.17, .08)], (x, .815, z), 'steel', (.8, .82, .9), 24)
lathe('glow', [(.165, .07), (.165, .12), (.14, .16), (.08, .185), (0, .19)], (x, .815, z), 'plain', (1, .08, .06), 20)
glow([(18.1, .42, T + .012), (20.3, .42, T + .012), (20.3, 1.22, T + .012), (18.1, 1.22, T + .012)], 'stars', (1.5, 1.5, 1.5)); box('solid', (18.0, .34, T), (20.4, .42, T + .06), 'steel', (.8, .85, .95), .01); box('solid', (18.0, 1.22, T), (20.4, 1.29, T + .06), 'steel', (.8, .85, .95), .01)
for a in (18.0, 19.17, 20.32): box('solid', (a, .42, T), (a + .08, 1.22, T + .06), 'steel', (.8, .85, .95), .01)
pot(14.5, 6.4, 1.1, 0); pot(23.55, 6.4, 1.1, 1); pot(23.5, 2.3, .9, 3)

# ---- garden: beds of plants under coloured lamps
b = B['planter'][0]; box('solid', *lohi(b, 0, .5), 'white', (.9, .95, .92), .04); box('solid', (b['x0'] + .07, .4, b['z0'] + .07), (b['x1'] - .07, .515, b['z1'] - .07), 'dark', (.9, .6, .4), .01)
glow([(b['x0'] + .1, .1, b['z1'] + .004), (b['x1'] - .1, .1, b['z1'] + .004), (b['x1'] - .1, .14, b['z1'] + .004), (b['x0'] + .1, .14, b['z1'] + .004)], 'plain', ACCENT['garden'])
for i in range(8): plant(b['x0'] + .32 + i * .48, .5, 4.6 + (i % 2 - .5) * .24, R.uniform(.55, .8), [0, 1, 0, 2, 1, 0, 3, 1][i], 10)
box('solid', (7.0, .5, 4.86), (7.8, .74, 5.0), 'dark', (1.6, 1.8, 1.7), .02); screen(7.4, .54, 5.006, .6, .18, 'cells', frame=False)
b = B['shelf'][1]
for y in (.05, .5, .95): box('solid', (b['x0'], y, b['z0']), (b['x1'], y + .06, b['z1']), 'steel', (.75, .85, .8), .015); glow([(b['x0'] + .05, y + .02, b['z1'] + .004), (b['x1'] - .05, y + .02, b['z1'] + .004), (b['x1'] - .05, y + .045, b['z1'] + .004), (b['x0'] + .05, y + .045, b['z1'] + .004)], 'plain', (1, .35, .8))
for i in range(17): plant(b['x0'] + .22 + i * .335, (.56 if i % 2 else 1.01), b['z0'] + .3, R.uniform(.3, .42), R.choice([0, 1, 0, 2, 3]), 7)
for x in (4.0, 6.0, 8.0): lathe('solid', [(.0, .0), (.14, .0), (.15, .02), (.15, .3), (.0, .32)], (x + .9, .11, 2.4), 'white', (.5, .8, .6), 14)
pot(4.5, 6.5, 1.2, 1); pot(10.5, 3.4, 1.2, 0)

# ---- reactor: base and top of the core, pipes, the two valves
x, z, r = PLAN['rounds'][1]['x'], PLAN['rounds'][1]['z'], PLAN['rounds'][1]['r']
lathe('solid', [(r, 0), (r, .1), (r - .08, .14), (r - .1, .34), (r - .2, .42), (.8, .44), (.78, .5), (.7, .5)], (x, 0, z), 'steel', (.72, .8, .92), 32); lathe('solid', [(.7, 0), (.84, .03), (.86, .16), (.7, .24), (.4, .28), (.3, .42), (0, .44)], (x, 1.75, z), 'steel', (.72, .8, .92), 32)
for i in range(6):
    a = i / 6 * math.tau + .26; sx, sz = math.sin(a), math.cos(a); tube('solid', bend((x + sx * .95, .3, z + sz * .95), (x + sx * .98, 1.0, z + sz * .98), (x + sx * .8, 1.86, z + sz * .8), r=.3), .055, 'steel', (.95, .55, .25) if i % 2 else (.8, .85, .95))
    lathe('glow', [(.05, 0), (.05, .06), (0, .06)], (x + sx * 1.08, .37, z + sz * 1.08), 'plain', (.2, .9, 1), 8)
disc('glow', (x, .505, z), .69, 'plain', (.35, .95, 1), 32); disc('glow', (x, .145, z), r - .02, 'plain', (.1, .7, 1), 48, r - .06)
box('solid', (5.05, .42, 11.7), (5.3, 1.0, 12.3), 'dark', (1.8, 2.0, 2.3), .03); screen(5.31, .56, 12, .46, .34, 'power', math.pi / 2, frame=False)
for vz in (9.4, 14.8):
    s = 1 if vz < 12 else -1
    tube('solid', bend((1.3, 0, vz - 1.0), (1.3, .8, vz - 1.0), (1.3, .8, vz + 1.0), (1.3, 0, vz + 1.0), r=.2), .085, 'steel', (.9, .5, .25)); tube('solid', bend((1.3, .06, vz + s * 1.0), (1.3, .06, vz + s * 1.4), (2.95, .06, 12 - s * .5), r=.2), .07, 'steel', (.9, .5, .25))
    lathe('solid', [(.12, -.12), (.13, -.1), (.13, .1), (.12, .12)], (1.3, .8, vz), 'steel', (.5, .55, .65), 12)
    ring = [(1.52, .8 + math.sin(i / 16 * math.tau) * .24, vz + math.cos(i / 16 * math.tau) * .24) for i in range(17)]; tube('solid', ring, .03, 'white', (.95, .12, .08), 6)
    for i in range(3): a = i / 3 * math.pi; tube('solid', [(1.52, .8 + math.sin(a) * .24, vz + math.cos(a) * .24), (1.52, .8 - math.sin(a) * .24, vz - math.cos(a) * .24)], .018, 'white', (.95, .12, .08), 5)
    tube('solid', [(1.3, .8, vz), (1.54, .8, vz)], .04, 'steel'); disc('glow', (1.95, .01, vz), .46, 'plain', (1, .35, .15), 32, .42)
for zz in (10.6, 13.4): tube('solid', bend((6.75, 0, zz), (6.75, 1.2, zz), (6.75, 1.2, zz + .5), (6.75, 0, zz + .5), r=.16), .05, 'steel', (.75, .82, .95))
box('solid', (2.0, .0, 7.13), (2.8, 1.2, 7.4), 'dark', (1.8, 1.9, 2.1), .04); screen(2.4, .66, 7.41, .5, .4, 'bars', frame=False); lathe('solid', [(.12, 0), (.12, .9), (.08, .96), (0, .97)], (3.1, 0, 7.36), 'white', (.95, .6, .2), 14)

# ---- lab
b = B['bench'][0]; box('solid', *lohi(b, .1, .8), 'white', (.88, .85, .98), .04); box('solid', (b['x0'] - .05, .8, b['z0'] - .05), (b['x1'] + .05, .87, b['z1'] + .05), 'white', (1, 1, 1), .025); box('solid', *lohi(b, 0, .1, .06), 'dark')
glow([(b['x0'] + .1, .14, b['z1'] + .004), (b['x1'] - .1, .14, b['z1'] + .004), (b['x1'] - .1, .18, b['z1'] + .004), (b['x0'] + .1, .18, b['z1'] + .004)], 'plain', ACCENT['lab'])
for i, c in enumerate(((.2, 1, .5), (1, .3, .6), (.3, .6, 1), (1, .8, .2), (.7, .3, 1))): px = 5.95 + i * .22; lathe('glow', [(.05, 0), (.085, .03), (.085, .08), (.035, .16)], (px, .872, 19.55), 'plain', c, 12); lathe('solid', [(.036, .16), (.034, .23), (.042, .24), (.03, .24)], (px, .872, 19.55), 'white', (.85, .9, 1), 10)
box('solid', (8.3, .87, 19.5), (8.7, .92, 19.85), 'dark', (1.7, 1.7, 2), .015); tube('solid', bend((8.5, .9, 19.78), (8.5, 1.22, 19.78), (8.5, 1.22, 19.6), r=.1), .035, 'white', (.9, .9, .95)); tube('solid', [(8.5, 1.3, 19.52), (8.5, 1.02, 19.66)], .045, 'dark', (2, 2, 2.4))
box('solid', (7.0, .87, 19.35), (7.8, .94, 19.6), 'dark', (1.8, 1.7, 2.2), .015); glow([(7.05, .944, 19.57), (7.75, .944, 19.57), (7.75, .944, 19.38), (7.05, .944, 19.38)], 'cells')
b = B['cabinet'][0]; box('solid', *lohi(b, 0, .72), 'white', (.84, .8, .95), .035, faces=dict(back=('wall', None, (.84, .8, .95))))
for i in range(6): box('solid', (b['x0'] + .2 + i * .72, .72, b['z0'] + .12), (b['x0'] + .66 + i * .72, .72 + R.uniform(.12, .32), b['z1'] - .1), 'white', R.choice([(.7, .75, .95), (.9, .7, .95), (.95, .95, 1)]), .03)
screen(5.2, .5, 17.14, .62, .5, 'body'); screen(6.9, .5, 17.14, .9, .5, 'graph'); lathe('solid', [(.3, 0), (.32, .04), (.32, .16), (.28, .2)], (10.45, 0, 21.4), 'steel', (.8, .8, .95), 20); lathe('glow', [(.26, .2), (.26, 1.1), (.2, 1.18)], (10.45, 0, 21.4), 'cells', (.8, .8, .8), 20); lathe('solid', [(.28, 1.14), (.3, 1.2), (.28, 1.3), (0, 1.34)], (10.45, 0, 21.4), 'steel', (.8, .8, .95), 20)

# ---- cargo
C = [((.98, .56, .2), 1), ((.36, .62, .82), 1), ((.92, .84, .62), 1)]
for b, (c, h) in zip(B['crate'], C):
    n = ('crate', (0, 0, 1, 1), c); m = dict(front=n, left=n, right=n, top=n, back=n); box('solid', *lohi(b, .02, 1.2), 'crate', c, .04, faces=m)
    glow([(b['x0'] + .12, .12, b['z1'] + .005), (b['x0'] + .34, .12, b['z1'] + .005), (b['x0'] + .34, .17, b['z1'] + .005), (b['x0'] + .12, .17, b['z1'] + .005)], 'plain', (.2, 1, .5))
n = ('crate', (0, 0, 1, 1), (.8, .3, .24)); box('solid', (17.75, 1.2, 19.15), (18.6, 1.95, 20.0), 'crate', (.8, .3, .24), .035, faces=dict(front=n, left=n, right=n, top=n, back=n))
n = ('crate', (0, 0, 1, 1), (.86, .88, .92)); box('solid', (14.7, 1.2, 21.7), (15.4, 1.8, 22.4), 'crate', (.9, .9, .9), .035, faces=dict(front=n, left=n, right=n, top=n, back=n))
b = B['tank'][0]
for z in (18.92, 19.88): lathe('solid', [(.44, 0), (.46, .05), (.46, 1.15), (.4, 1.3), (.2, 1.36), (.1, 1.36), (.1, 1.46), (0, 1.46)], (23.4, 0, z), 'steel', (.98, .62, .25), 24)
box('solid', (22.9, .3, 19.15), (23.1, .95, 19.65), 'dark', (1.8, 1.8, 2), .03); screen(22.895, .44, 19.4, .38, .4, 'power', -math.pi / 2, frame=False); tube('solid', bend((23.3, 1.42, 18.92), (23.3, 1.62, 18.92), (23.3, 1.62, 19.88), (23.3, 1.42, 19.88), r=.12), .04, 'steel')
box('solid', (18.6, .35, 17.12), (19.4, 1.15, 17.24), 'dark', (1.8, 1.8, 2), .03); screen(19.0, .47, 17.245, .56, .52, 'switches', frame=False)
box('solid', (14.12, .35, 19.0), (14.24, 1.15, 19.8), 'dark', (1.8, 1.8, 2), .03); screen(14.245, .47, 19.4, .56, .52, 'switches', math.pi / 2, frame=False); disc('glow', (14.9, .01, 19.4), .44, 'plain', (1, .85, .25), 32, .4)
tube('solid', bend((14.2, 1.3, 17.6), (14.2, 1.3, 20.6), (14.2, .3, 20.6), (14.2, .3, 22.9), r=.2), .06, 'steel', (.95, .6, .25))

# ---- med
for b in B['bed']:
    box('solid', *lohi(b, .1, .42, .04), 'white', (.86, .95, .95), .05); box('solid', *lohi(b, .42, .6), 'white', (.98, 1, 1), .07); box('solid', (b['x0'] + .02, .5, b['z0'] + .8), (b['x1'] - .02, .625, b['z1'] - .02), 'soft', (.35, .85, .8), .06); box('solid', (b['x0'] + .16, .58, b['z0'] + .12), (b['x1'] - .16, .7, b['z0'] + .5), 'white', (1, 1, 1), .06)
    box('solid', (b['x0'], 0, b['z0'] - .12), (b['x1'], 1.05, b['z0']), 'white', (.8, .95, .95), .04); screen((b['x0'] + b['x1']) / 2, .72, b['z0'] + .006, .5, .26, 'body', frame=False)
lathe('solid', [(.78, 0), (.76, .05), (.7, .07), (.0, .07)], (12, 0, 13.2), 'steel', (.8, .92, .95), 32); disc('glow', (12, .073, 13.2), .62, 'plain', (.3, 1, .85), 40, .56); disc('glow', (12, .073, 13.2), .2, 'plain', (.3, 1, .85), 24, .16)
screen(9.75, .5, 9.14, .62, .52, 'graph'); screen(14.2, .5, 9.14, .62, .52, 'bars'); box('solid', (14.35, 0, 14.4), (14.85, .8, 14.86), 'white', (.85, .97, .97), .04); pot(9.4, 14.55, .9, 1)

# ---- pods: three capsules ready to leave
for i, p in enumerate(PLAN['rounds'][5:8]):
    o = (p['x'], 0, p['z']); q = p['r']
    lathe('solid', [(q, 0), (q, .12), (q - .06, .18), (q - .1, .18)], o, 'steel', (.8, .8, .86), 28); lathe('solid', [(q - .1, .18), (q - .06, .5), (q - .08, 1.2), (q - .2, 1.62), (q - .42, 1.82), (0, 1.88)], o, 'white', (.95, .93, .93), 28, math.pi * .38, math.pi * 1.62, )
    lathe('glow', [(q - .16, .24), (q - .16, 1.2), (q - .28, 1.56), (q - .46, 1.72)], o, 'plain', (.95, .36, .26), 14, -math.pi * .34, math.pi * .34, tints={0: (.35, .06, .05), 3: (.3, .05, .05)}); disc('glow', (p['x'], .184, p['z']), q - .02, 'plain', (1, .3, .2), 32, q - .06)
    for s in (-1, 1): a = s * math.pi * .36; tube('solid', [(o[0] + math.sin(a) * (q - .06), .18, o[2] + math.cos(a) * (q - .06)), (o[0] + math.sin(a) * (q - .05), .9, o[2] + math.cos(a) * (q - .05)), (o[0] + math.sin(a) * (q - .1), 1.3, o[2] + math.cos(a) * (q - .1)), (o[0] + math.sin(a) * (q - .3), 1.7, o[2] + math.cos(a) * (q - .3))], .04, 'white', (.98, .5, .2), 6)
box('solid', (21.74, .35, 12.2), (21.88, 1.15, 13.0), 'dark', (1.8, 1.8, 2), .03); screen(21.735, .47, 12.6, .56, .52, 'lock', -math.pi / 2, frame=False)

# ---- watch
b = B['console'][0]; box('solid', *lohi(b, 0, .72), 'dark', (1.7, 1.8, 2.3), .04); box('solid', (b['x0'], .72, b['z0'] + .3), (b['x1'], .8, b['z1'] + .04), 'keys', (.8, .85, 1), .02, faces=dict(top=('keys', (0, 0, 1, .55), (.9, .95, 1.1))))
for i, n in enumerate(('radar', 'map', 'graph')): screen(b['x0'] + .5 + i * 1.0, .84, b['z0'] + .2, .86, .54, n, 0, .12)
box('solid', (27.2, 0, 13.7), (27.85, .74, 14.7), 'dark', (1.7, 1.8, 2.3), .04); glow([(27.25, .745, 14.65), (27.8, .745, 14.65), (27.8, .745, 13.75), (27.25, .745, 13.75)], 'map')

# ---- shield generator
x, z, r = PLAN['rounds'][2]['x'], PLAN['rounds'][2]['z'], PLAN['rounds'][2]['r']
lathe('solid', [(r, 0), (r, .1), (r - .1, .16), (.4, .2), (.3, .42), (.42, .5), (.44, .56), (.3, .58)], (x, 0, z), 'steel', (.9, .78, .9), 30)
for i in range(3): a = i / 3 * math.tau + .5; tube('solid', bend((x + math.sin(a) * .7, .14, z + math.cos(a) * .7), (x + math.sin(a) * .82, .9, z + math.cos(a) * .82), (x + math.sin(a) * .4, 1.55, z + math.cos(a) * .4), r=.4), .07, 'white', (.95, .85, .95))
box('solid', (28.7, .3, 4.95), (29.3, .85, 5.16), 'dark', (1.9, 1.7, 2), .03); screen(29, .38, 5.166, .44, .36, 'wave', frame=False)
box('solid', (30.1, 0, 2.13), (31.1, .7, 2.5), 'dark', (1.9, 1.7, 2), .03); screen(30.6, .74, 2.3, .9, .56, 'target'); glow([(26.6, .4, 2 + T + .012), (28.2, .4, 2 + T + .012), (28.2, 1.2, 2 + T + .012), (26.6, 1.2, 2 + T + .012)], 'stars', (1.5, 1.5, 1.5)); box('solid', (26.5, .32, 2 + T), (28.3, .4, 2 + T + .06), 'steel', (.9, .85, .95), .01)
pot(31.5, 6.4, 1.0, 2)

# ---- comms
b = B['console'][1]; box('solid', *lohi(b, 0, .72), 'dark', (2.0, 1.9, 1.6), .04)
for i, n in enumerate(('wave', 'code', 'switches')): screen(b['x0'] + .22, .78, b['z0'] + .5 + i * .95, .8, .5, n, math.pi / 2, .12)
x, z, r = PLAN['rounds'][3]['x'], PLAN['rounds'][3]['z'], PLAN['rounds'][3]['r']
lathe('solid', [(r, 0), (r, .12), (r - .08, .7), (r - .02, .78), (r - .02, .84), (r - .12, .86), (0, .86)], (x, 0, z), 'white', (.98, .94, .8), 30); disc('glow', (x, .866, z), .52, 'plain', (1, .85, .25), 40, .48); screen(29.6, .4, z + r - .03, .5, .28, 'code', frame=False)
pot(31.4, 21.4, 1.1, 3)

# ---- bridge
b = B['pilot'][0]; box('solid', *lohi(b, 0, .7), 'dark', (1.5, 1.8, 2.4), .05); box('solid', (b['x0'] - .03, .7, b['z0']), (b['x0'] + .4, .78, b['z1']), 'keys', (.8, .9, 1.2), .02)
for i in range(5): quad('solid', [(b['x0'] - .02, .784, b['z0'] + .05 + i * 1.02), (b['x0'] - .02, .784, b['z0'] + 1.0 + i * 1.02), (b['x0'] + .38, .784, b['z0'] + 1.0 + i * 1.02), (b['x0'] + .38, .784, b['z0'] + .05 + i * 1.02)], 'keys', (0, 0, 1, .55), (.8, .9, 1.2))
for i, n in enumerate(('graph', 'code', 'route', 'target', 'cells')): screen(b['x0'] + .55, .8, b['z0'] + .55 + i * 1.02, .9, .54, n, -math.pi / 2, .15)
x, z, r = PLAN['rounds'][4]['x'], PLAN['rounds'][4]['z'], PLAN['rounds'][4]['r']
lathe('solid', [(r, 0), (r, .04), (.1, .1), (.08, .4), (.2, .44)], (x, 0, z), 'steel', (.7, .8, 1), 20); box('solid', (x - .32, .42, z - .34), (x + .34, .6, z + .34), 'white', (.16, .3, .62), .08); box('solid', (x - .42, .5, z - .34), (x - .2, 1.32, z + .34), 'white', (.16, .3, .62), .09); box('solid', (x - .4, 1.22, z - .2), (x - .22, 1.5, z + .2), 'white', (.9, .93, 1), .07)
for s in (-1, 1): box('solid', (x - .22, .56, z + s * .34 - .05), (x + .26, .7, z + s * .34 + .05), 'white', (.6, .75, 1), .03)
for zz in (8.2, 10.3, 12.4, 14.5): glow([(36 - T - .012, .4, zz + 1.6), (36 - T - .012, .4, zz), (36 - T - .012, 1.25, zz), (36 - T - .012, 1.25, zz + 1.6)], 'stars', (1.6, 1.6, 1.7))
box('solid', (33.8, .35, 7.12), (34.6, 1.15, 7.24), 'dark', (1.7, 1.9, 2.3), .03); screen(34.2, .47, 7.245, .56, .52, 'switches', frame=False)

# ---- the jobs that came with the other two places
panel(job('pairs', 'watch'), 'cells'); panel(job('pairs', 'pods'), 'cells'); panel(job('pipes', 'reactor'), 'power'); panel(job('pipes', 'garden'), 'power'); panel(job('balance', 'shield'), 'wave'); panel(job('balance', 'med'), 'wave')
for r in ('cargo', 'lab'):  # a seam in the wall that throws sparks
    j = job('leaks', r); o = (j['x'], 0, j['z']); box('solid', (-.42, .3, -.02), (.42, 1.2, .05), 'hazard', (1, 1, 1), .02, j['r'], o); box('solid', (-.34, .38, .0), (.34, 1.12, .08), 'steel', (.8, .85, .95), .02, j['r'], o)
    for a in (-.26, .26):
        for y in (.46, 1.04): lathe('solid', [(.03, -.03), (.03, .0)], spin([(a, y, .1)], j['r'], o)[0], 'steel', (1.2, 1.2, 1.3), 8)

# ------------------------------------------------------------------ the hull between and around the rooms, engines, antennas
SHAPE = [(37.9, 12), (37.2, 6.6), (33.4, .9), (25.2, -1.1), (12.8, -1.1), (3.2, .9), (.1, 5.6), (-.9, 8), (-.9, 16), (.1, 18.4), (3.2, 23.0), (12.8, 24.2), (25.2, 24.2), (33.4, 23.0), (37.2, 17.4)]
def tone(): k = R.uniform(.86, 1.12); return (.95 * k, 1.0 * k, 1.16 * k) if R.random() > .06 else (1.5, .8, .4)
plates(SHAPE, tone)
for (ax, az), (bx, bz) in zip(SHAPE, SHAPE[1:] + SHAPE[:1]):
    n = max(1, round(math.dist((ax, az), (bx, bz))))
    for i in range(n):
        p, q = [(ax + (bx - ax) * t, az + (bz - az) * t) for t in (i / n, (i + 1) / n)]; c = (18, 11.5)
        w = lambda e, k: (c[0] + (e[0] - c[0]) * k, c[1] + (e[1] - c[1]) * k); a0, b0, a1, b1 = p, q, w(p, 1.02), w(q, 1.02)
        for y0, y1, e0, e1, t in ((HT - .3, HT - .012, 1.02, 1.0, 'dark'), (-.2, HT - .3, 1.02, 1.02, 'ribs'), (-1.3, -.2, .93, 1.02, 'skirt')):
            quad('roof', [(w(q, e0)[0], y0, w(q, e0)[1]), (w(p, e0)[0], y0, w(p, e0)[1]), (w(p, e1)[0], y1, w(p, e1)[1]), (w(q, e1)[0], y1, w(q, e1)[1])], t, (0, 0, 1, 1), (.55, .6, .74) if t != 'dark' else (1.5, 1.6, 2))
        if i % 2 == 0: glow([(w(q, 1.0205)[0], .55, w(q, 1.0205)[1]), (w(p, 1.0205)[0], .55, w(p, 1.0205)[1]), (w(p, 1.0205)[0], .75, w(p, 1.0205)[1]), (w(q, 1.0205)[0], .75, w(q, 1.0205)[1])], 'warm', (.9, .9, .9))
for x0, z0, w, d, h in ((11.4, 2.2, 2, 3.2, .5), (24.4, 2.6, 1.2, 2.8, .4), (33.2, 3.4, 1.8, 2, .5), (11.4, 18.4, 2, 3.4, .55), (24.4, 18.6, 1.2, 3, .4), (33, 18.6, 1.8, 2, .45), (1.4, 3.8, 1.8, 2, .5), (1.4, 18.4, 1.8, 1.8, .5)):
    box('roof', (x0, HT - .02, z0), (x0 + w, HT + h, z0 + d), 'roof', (.95, 1.0, 1.16), .12, faces=dict(top=('slots', None, (.5, .54, .68)))); glow([(x0 + .2, HT + h * .4, z0 + d + .004), (x0 + w - .2, HT + h * .4, z0 + d + .004), (x0 + w - .2, HT + h * .5, z0 + d + .004), (x0 + .2, HT + h * .5, z0 + d + .004)], 'plain', (1, .7, .35))
for z in (9, 12, 15):
    def nozzle(prof, name, tint, g): 
        v, uv, tt, f = [], [], [], []; n = 24; k = len(prof)
        for i in range(n + 1):
            a = i / n * math.tau
            for j, (r, l) in enumerate(prof): v.append((-.8 - l, .55 + math.sin(a) * r, z + math.cos(a) * r)); uv.append(at(name, abs(i / n * 8 % 2 - 1), j / max(1, k - 1))); tt.append(tint[j] if isinstance(tint, list) else tint)
        for i in range(n):
            for j in range(k - 1): f.append((i * k + j, i * k + j + 1, (i + 1) * k + j + 1, (i + 1) * k + j))
        add(g, v, [q[::-1] for q in f], uv, tt, True)
    nozzle([(.7, 0), (.95, .3), (1.0, .8), (1.15, 1.5), (1.02, 1.5), (.7, .7)], 'steel', (.6, .65, .8), 'roof'); nozzle([(.7, .7), (0, .62)], 'plain', (.4, .85, 1), 'glow')
tube('roof', [(24.9, HT, 1.2), (24.9, HT + 1.6, 1.2)], .035); lathe('glow', [(.05, 0), (.05, .08), (0, .1)], (24.9, HT + 1.6, 1.2), 'plain', (1, .1, .1), 8); lathe('roof', [(.1, 0), (.12, .3), (.7, .75), (.74, .78), (.6, .72), (0, .42)], (12.4, HT + .4, 20.0), 'white', (.8, .85, 1), 24)

