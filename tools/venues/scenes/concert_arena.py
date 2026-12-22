"""Concert arena: a 14 m high hall of steel arches. A wide stage with an LED wall and two side screens, line arrays, a full band set up, moving heads in deep blue and amber;
stands along both sides, a mixing desk, a VIP lounge, a bar, a merch stand and a backstage area behind black curtains."""
from common import *

BLU, CYA, AMB, WAR = '#3a6bff', '#46c6ff', '#ffb055', '#ffd9b0'


def build(layouts):
    S = Scene('concert-arena', layouts)
    X, Z, H = 20, 20, 12.5
    S.room = [-X, X, 0, H, -Z, Z]
    S.size, S.key, S.grid, S.wb = 2048, .85, 2.2, .35
    S.envat = [0, 2.2, -1]
    metals(S)
    S.mat('floor', 'concretefloor', 4, gloss=.55, rough=.18, tint='#8d8f9a')
    S.mat('deck', 'planks', 2.4, gloss=.45, rough=.25, tint='#4c4a52')
    S.mat('wall', 'concrete', 4, tint='#5f6474')
    S.mat('panel', 'foam', 1.6, tint='#7d8296', density=.6)
    S.mat('ceil', tint='#15161d', density=.25)
    S.mat('cloth', 'fabric', 1.0, tint='#22222a', density=.5)
    S.mat('wood', 'walnut', 1.4, gloss=.45, rough=.25)
    S.mat('stone', 'terrazzodark', 1.6, gloss=.8, rough=.12)
    S.mat('step', 'concretefloor', 3, tint='#6f7280')
    S.mat('persian', tint='#6b1f2a')

    S.floor('floor', -X, X, -Z, Z)
    S.floor('ceil', -X, X, -Z, Z, H, up=False)
    S.wall('wall', -X, -Z, -X, Z, 0, H, (0, 0))
    S.wall('wall', X, -Z, X, Z, 0, H, (0, 0))
    S.wall('wall', -X, Z, X, Z, 0, H, (0, 0))
    S.wall('wall', -X, -Z, X, -Z, 0, H, (0, 0), holes=[(X - 2.6, X + 2.6, 0, 3.6)])
    # arches: every eight metres a dark steel frame with a line of light
    for z in (-16, -8, 0, 8):
        for s in (-1, 1):
            S.box('black', s * (X - .25), 0, z, .5, H - 2.6, .5)
            pts = [(s * (X - .25), H - 2.7, z), (s * (X - 1.6), H - 1.1, z), (s * (X - 4.5), H - .5, z), (0, H - .3, z)]
            for a, b in zip(pts, pts[1:]):
                truss(S, a, b, .5, .04, 'black', 1.2, tint='#2a2c36')
            S.box('glow', s * (X - .51), .4, z, .02, H - 3.4, .05, tint=CYA, alpha=g2a(2.6), lm=False)
            S.area(s * (X - .7), 5, z, H - 4, .15, 120, CYA, to=(-s, 0, 0))
        for zz in (z + 4,):
            for s in (-1, 1):
                for y in (4.0, 6.9):
                    S.box('panel', s * (X - .12), y, zz, .2, 2.6, 6.6, bevel=.04)
    trim(S, 'black', [(-X, -Z), (X, -Z), (X, Z), (-X, Z)], 0, .3, .06, closed=True)
    for x in (-12, -4, 4, 12):
        for z in (-12, -4, 4):
            S.prop('industrialpendant', x, z, 0, H - .6, s=1.0)
            S.spot(x, H - 2.0, z, x, 0, z, 520, WAR, 85, .8, .2)
            S.effect('glow', x, H - 1.85, z, 1.6, c=WAR)

    # ---------------------------------------------------------- stage
    h, z0, z1 = 1.1, 12, 19.4
    S.floor('deck', -9, 9, z0, z1, h)
    S.quad('black', (-9, 0, z0), (9, 0, z0), (9, h, z0), (-9, h, z0), out=(0, 0, z0 + 1))
    for i in range(9):
        led_ = -8 + i * 2
        S.box('steel', led_, .12, z0 - .02, 1.9, .82, .03, tint='#4a4d57')
    glow(S, 0, h - .05, z0 - .03, 18, .05, .03, AMB, 5)
    S.area(0, h - .2, z0 - .2, 18, .1, 80, AMB, to=(0, -.5, -1))
    for s in (-1, 1):
        S.quad('deck', (s * 9, h, z0), (s * 9, h, z1), (s * 12.2, 0, z1), (s * 12.2, 0, z0), out=(s * 9, -1, 15))
        S.patch('black', [[(s * 9, 0, z0), (s * 12.2, 0, z0)], [(s * 9, h, z0), (s * 12.2, .001, z0)]], out=(s * 10, .5, z0 + 1))
        rail(S, [(s * 9.0, z0 + .05), (s * 9.01, z0 + .05)], 0, .01, glass=False)
        S.tube('steel', [(s * 9.1, h + 1, z0 + .06), (s * 12.2, .95, z0 + .06)], .025, 6)
        for q in (0, .33, .66, 1):
            S.box('steel', s * (9.1 + 3.1 * q), h * (1 - q), z0 + .06, .04, 1.0, .04, top=False)
    S.solid(-12.3, 12.3, z0 - .2, z0 + .12), S.solid(-12.3, 12.3, 19.35, 20)
    S.occluder(0, 15.7, 18, 7.4, 0, h)
    # LED wall and side screens
    S.box('black', 0, 1.9, 19.55, 15.2, 6.5, .3)
    led(S, 0, 5.15, 19.36, 14.8, 6.1, 180, 0, 1900, CYA, AMB, light='#8fb0ff', level=1.1, down=.15)
    for s in (-1, 1):
        S.box('black', s * 13.6, 3.7, 12.6, 5.0, 3.1, .22, ry=-s * 14, bottom=True)
        led(S, s * 13.57, 5.25, 12.47, 4.8, 2.9, 180 + s * 14, 1, 380, CYA, AMB, t=s * 3, light='#7fa6ff', level=.9)
        truss(S, (s * 11.4, 6.9, 12.3), (s * 11.4, H - .6, 12.3), .3)
        truss(S, (s * 15.8, 6.9, 13.3), (s * 15.8, H - .6, 13.3), .3)
        # line arrays, subs, fills
        S.prop('linearray', s * 10.2, 11.6, 180 + s * 6, H - 2.6, s=1.7)
        S.box('steel', s * 10.2, H - 2.6, 11.6, .03, 2.6, .03, top=False)
        for q in (0, 1):
            S.prop('speakera', s * (6.4 + q * 1.15), 11.35, 180, 0, s=.86)
        S.solid(min(s * 5.8, s * 8.3), max(s * 5.8, s * 8.3), 10.9, 11.9)
        S.prop('monitor', s * 3.4, 12.7, 0 + 90 - s * 8, h)
    S.prop('monitor', 0, 12.65, 90, h)
    # the band
    S.box('black', 0, h, 17.2, 3.6, .4, 2.8, topmat='persian', bevel=.02)
    S.prop('drums', 0, 17.2, 180, h + .4)
    S.solid(-1.8, 1.8, 15.8, 18.6)
    S.prop('micstand', 0, 13.5, 180, h)
    S.box('persian', 0, h, 13.7, 2.2, .01, 1.6)
    for s in (-1, 1):
        S.prop('micstand', s * 3.2, 14.0, 180, h)
        S.prop('guitarstand' if s < 0 else 'bass', s * 4.3, 15.0, 180 - s * 14, h)
        S.solid_box(s * 4.3, 15.0, .5, .5)
        for q in range(3):
            S.prop('amp', s * (3.6 + q * .95), 17.9, 180, h, s=S.fit('amp', .92))
            S.prop('amp', s * (3.6 + q * .95), 17.9, 180, h + .92 * .95, s=S.fit('amp', .92))
        S.solid(min(s * 3.0, s * 6.1), max(s * 3.0, s * 6.1), 17.4, 18.5)
        S.prop('flightcase', s * 8.1, 18.4, s * 10, h)
        S.solid_box(s * 8.1, 18.4, 1.1, .8)
    S.prop('synth', -6.9, 15.6, 160, h, s=1.0)
    S.solid_box(-6.9, 15.6, 1.4, .7)
    S.prop('piano', 7.0, 15.4, 215, h, s=.85)
    S.solid_box(7.0, 15.4, 1.7, 1.8)
    # rig: three trusses with moving heads
    r = np.random.default_rng(2)
    k = 0
    for z, y, n in ((11.6, H - 2.4, 8), (15.2, H - 2.0, 7), (18.6, H - 1.8, 6)):
        truss(S, (-9.6, y, z), (9.6, y, z), .42, .028, tint='#6f7480')
        for x in (-9, -3, 3, 9):
            S.box('steel', x, y, z, .02, H - y, .02, top=False)
        for i in range(n):
            x = -8.4 + 16.8 * i / (n - 1)
            c, c2 = ((BLU, CYA), (AMB, WAR), (CYA, BLU))[k % 3]
            S.prop('movinghead', x, z, 180, y - .18, s=1.1)
            S.effect('beam', x, y - .55, z, .09, 1.15, 9.5, ry=180, rx=(.52 if z < 12 else .2) * (1 if i % 2 else .7), c=c, c2=c2, v=1, t=k * 1.9)
            S.effect('glow', x, y - .55, z, 1.2, c=c)
            S.spot(x, y - .6, z, x * .75, h, 14.5 + (i % 3), 700, c if k % 3 != 1 else WAR, 42, .6, .08)
            k += 1
    for x in (-6, -2, 2, 6):
        S.spot(x, H - 2.6, 9.0, x * .6, 1.6, 14.5, 900, WAR, 34, .6, .08)
        S.prop('stagelighta', x, 9.0, 0, H - 2.1, s=1.0)
    truss(S, (-9.6, H - 1.9, 9.0), (9.6, H - 1.9, 9.0), .34, .024, tint='#6f7480')
    for x in (-7.5, 7.5):
        S.effect('flame', x, h, 12.5, .5, 1.7, t=x)
        S.cyl('black', x, h, 12.5, .16, .12, 14)
        S.point(x, h + .8, 12.5, 60, '#ff9a4a', r=.2)

    # barrier in front of the stage
    for i in range(9):
        S.prop('barrier', -8 + i * 2, 9.7, 0, s=S.fit('barrier', 2.0))
    S.solid(-9.1, 9.1, 9.5, 9.95)
    # curtains to the backstage left and right
    for s in (-1, 1):
        S.curtain('cloth', s * 12.4, 15.4, s * 12.4, 19.95, 0, 7.2, folds=16, depth=.1, face=(0, 16), per=6)
        S.solid(min(s * 12.25, s * 12.5), max(s * 12.25, s * 12.5), 16.4, Z)
        S.curtain('cloth', s * 12.4, 13.0, s * 16.6, 13.0, 0, 3.6, folds=14, depth=.09, face=(s * 14, 0), per=6)
        S.solid(min(s * 12.4, s * 16.7), max(s * 12.4, s * 16.7), 12.85, 13.2)
        S.tube('black', [(s * 12.4, 7.22, 15.3), (s * 12.4, 7.22, Z)], .04, 6)
    # backstage west: dressing table with lamps, sofa; east: cases and amps
    S.box('wood', -19.4, .74, 16.6, .55, .05, 3.0, bottom=True)
    for q in (15.2, 18.0):
        S.box('black', -19.4, 0, q, .5, .74, .05)
    S.solid(-X, -19.1, 15.0, 18.2)
    for q in (15.9, 17.3):
        S.box('steel', -19.92, .95, q, .03, 1.0, 1.1, tint='#dfe4ea')
        S.bulbs([(-19.86, 1.0 + .9 * (i % 5) / 4, q + (-.62 if i < 5 else .62)) for i in range(10)], .22)
        S.point(-19.5, 1.6, q, 22, WAR)
        S.prop('stoola', -18.7, q, 0, s=.62)
    S.prop('sofamid', -16.2, 19.3, 180), S.solid_box(-16.2, 19.4, 1.9, .9)
    S.prop('flightcase', -13.4, 19.1, 0), S.solid_box(-13.4, 19.2, 1.1, .8)
    S.prop('pachira', -18.9, 19.2, 0, s=1.1), S.solid_box(-18.9, 19.2, .5, .5)
    for x, z, a, y in ((14, 19.2, 0, 0), (15.3, 19.2, 0, 0), (14.6, 19.2, 0, .85), (19.2, 17.8, 90, 0), (19.2, 16.4, 90, 0), (16.8, 19.2, 0, 0)):
        S.prop('flightcase', x, z, a, y)
    S.solid(13.3, 17.5, 18.7, Z), S.solid(18.7, X, 15.8, 18.5)
    for i in range(3):
        S.prop('guitarstand', 18.9, 14.4 + i * .5, -90)
    S.solid(18.6, X, 14.1, 15.7)
    for s in (-1, 1):
        S.prop('industrialpendant', s * 16.2, 16.4, 0, 4.6, s=.8)
        S.box('black', s * 16.2, 4.6, 16.4, .02, H - 4.6, .02, top=False)
        S.point(s * 16.2, 3.4, 16.4, 130, WAR, r=.2)

    # ---------------------------------------------------------- stands
    for s in (-1, 1):
        for k in range(3):
            xa = 14.2 + 1.5 * k
            S.box('step', s * (xa + 20) / 2, 0, -.75, 20 - xa, .4 * (k + 1), 16.5)
            S.box('glow', s * (xa - .012), .4 * (k + 1) - .05, -.75, .02, .03, 16.5, tint=CYA, alpha=g2a(2.4), lm=False)
        S.solid(min(s * 18.7, s * 20), max(s * 18.7, s * 20), -9, 7.5)
        rail(S, [(s * 14.2, 7.42), (s * 19.9, 7.42)], 0, 1.9, 'steel', 'steel', gap=1.4)
        rail(S, [(s * 14.2, -8.92), (s * 19.9, -8.92)], 0, 1.9, 'steel', 'steel', gap=1.4)
        for z in (-9, 7.5):
            S.solid(min(s * 14.1, s * 20), max(s * 14.1, s * 20), z - .08, z + .08)
    for k in range(3):
        for p in ('w', 'e'):
            S.seats(f'{p}{k + 1}-', 'stadiumseat', .05, top=.44, y=.4 * (k + 1))

    # mixing desk in the middle of the floor
    S.box('black', 0, 0, -4.6, 4.6, .12, 2.6, bevel=.02)
    S.box('black', 0, .12, -4.1, 3.6, .78, .8, bevel=.03)
    S.prop('mixer', -.75, -4.1, 180 + 180, .9, s=S.fit('mixer', 1.3))
    S.prop('mixer', .75, -4.1, 0, .9, s=S.fit('mixer', 1.3))
    S.prop('laptop', 1.62, -4.15, 180, .9), S.prop('desklamp', -1.65, -3.95, 160, .9)
    S.point(0, 1.9, -4.7, 20, WAR)
    S.prop('officechair', -.7, -5.2, 10, .12), S.prop('officechair', .8, -5.2, -14, .12)
    rail(S, [(-2.3, -3.35), (2.3, -3.35)], .0, 1.0, 'steel', 'steel'), rail(S, [(-2.3, -5.9), (-2.3, -3.35)], 0, 1.0, 'steel', 'steel'), rail(S, [(2.3, -5.9), (2.3, -3.35)], 0, 1.0, 'steel', 'steel')
    S.solid(-2.4, 2.4, -5.95, -3.25)

    # ---------------------------------------------------------- gate, VIP lounge, bar, merch
    reveal(S, 'black', -2.6, -Z, 2.6, -Z, 0, 3.6, (0, -1), .3)
    for i in range(4):
        x = -1.95 + i * 1.3
        S.box('black', x, 0, -Z - .24, 1.28, 3.6, .06)
        S.quad('glass', (x - .5, .9, -Z - .2), (x + .5, .9, -Z - .2), (x + .5, 3.1, -Z - .2), (x - .5, 3.1, -Z - .2), alpha=.35, tint='#9ab4d8')
        S.tube('steel', [(x + (.5 if i % 2 == 0 else -.5), .9, -Z - .16), (x + (.5 if i % 2 == 0 else -.5), 1.5, -Z - .16)], .02, 6)
    glow(S, 0, 3.7, -Z + .06, 5.6, .08, .05, AMB, 5)
    S.area(0, 3.6, -Z + .5, 5, .4, 160, WAR)
    for x in (-1.6, 0, 1.6):
        S.prop('turnstile', x, -17.7, 0), S.solid_box(x, -17.7, .5, 1.1)
    for s in (-1, 1):
        rug(S, s * 8.6, -13.0, 9.2, 3.4, '#26283a', '#8a744e', inner='#2d3046')
        for x in (5.6, 8.6, 11.6):
            S.prop('sofachester', s * x, -13.3, 0)
            S.solid_box(s * x, -13.6, 2.2, .5)
            S.cyl('stone', s * x, .4, -11.9, .38, .035, 22, bottom=True), S.cyl('brass', s * x, 0, -11.9, .05, .4, 8, top=False)
            S.solid_box(s * x, -11.9, .55, .55)
            S.prop('cocktail', s * x + .1, -11.95, 0, .435)
        for x in (4.05, 7.1, 10.1, 13.15):
            planter(S, s * x, -13.3, .5, .5, .55, 0, 'black', ['fern', 'monstera'], seed=int(x * 10), s=1.0)
        rope(S, [(s * 4.0, -11.0), (s * 6.3, -11.0)], solid=True), rope(S, [(s * 7.6, -11.0), (s * 9.6, -11.0)], solid=True), rope(S, [(s * 10.9, -11.0), (s * 13.2, -11.0)], solid=True)
        for x in (5.6, 8.6, 11.6):
            pendant(S, 'pendantglobe', s * x, -12.4, 3.2, .95, 60, AMB, ceiling=H, s=.8, spot=False)
    S.cushion('v', .44)
    # bar in the south-west corner
    S.box('wood', -17.1, 0, -15.6, .7, 1.06, 6.4), S.box('stone', -17.05, 1.06, -15.6, .9, .06, 6.6, bottom=True)
    glow(S, -16.68, .98, -15.6, .015, .03, 6.4, AMB, 5), S.area(-16.6, .95, -15.6, .1, 6, 40, AMB)
    S.solid(-X, -16.6, -18.9, -12.3), S.occluder(-17.1, -15.6, .8, 6.4, 0, 1.1)
    S.quad('glow', (-19.94, 1.1, -18.6), (-19.94, 1.1, -12.6), (-19.94, 3.3, -12.6), (-19.94, 3.3, -18.6), tint='#ffb068', alpha=g2a(.8), out=(-21, 2, -15), lm=False)
    S.area(-19.7, 2.3, -15.6, 2, 5.8, 220, AMB, to=(1, 0, 0))
    for y in (1.2, 1.85, 2.5):
        S.box('wood', -19.75, y, -15.6, .36, .035, 6.0, bottom=True)
        for z in np.arange(-18.4, -12.7, .5):
            S.prop('bottleset' if r.random() < .65 else 'winebottles', -19.75, z, 90 + r.uniform(-20, 20), y + .035)
    for z in (-17.8, -16.4, -15, -13.6):
        S.prop('stoola', -16.1, z, 0), S.solid_box(-16.1, z, .36, .36)
        pendant(S, 'pendant1', -17.05, z, 2.5, .95, 30, AMB, ceiling=H, s=.6)
    # merch stand in the south-east corner
    S.box('black', 17.1, 0, -15.6, .7, 1.0, 6.4), S.box('wood', 17.05, 1.0, -15.6, .9, .05, 6.6, bottom=True)
    glow(S, 16.7, .92, -15.6, .015, .03, 6.4, CYA, 4)
    S.solid(16.6, X, -18.9, -12.3), S.occluder(17.1, -15.6, .8, 6.4, 0, 1.05)
    S.box('panel', 19.85, .9, -15.6, .1, 3.0, 6.2)
    for i, (n, z) in enumerate(zip(('canvas1', 'poster4', 'canvas2', 'poster5', 'canvas4'), (-18, -16.8, -15.6, -14.4, -13.2))):
        S.picture('m-' + n, n, 19.78, 2.7, z, .95, 1.4, -90)
        S.prop('guitarstand' if i % 2 else 'boombox', 17.05, z, -90, 1.05, s=.55 if i % 2 else S.fit('boombox', .42)) if i % 2 == 0 else None
        S.box('gloss', 17.05, 1.05, z + .3, .4, .05 + .03 * (i % 3), .32, tint=['#20242e', '#e8e4da', '#2f4a8a', '#b8452e', '#20242e'][i])
    for z in (-17.6, -15.6, -13.6):
        S.spot(17.6, 4.6, z, 19.8, 2.4, z, 70, WAR, 65, .8)
    for x, z in ((-14.6, -19.2), (14.6, -19.2), (-4.4, -19.2), (4.4, -19.2)):
        S.prop('tree_ficus', x, z, x * 30, .35, s=.85), S.cyl('black', x, 0, z, .36, .5, 18), S.solid_box(x, z, .7, .7)
    # high tables on the floor
    for x, z in ((-9.6, -2.5), (-9.6, 3), (9.6, -2.5), (9.6, 3)):
        S.cyl('stone', x, 1.04, z, .36, .035, 22, bottom=True), S.cyl('black', x, 0, z, .04, 1.04, 8, top=False), S.cyl('black', x, 0, z, .26, .02, 18)
        S.solid_box(x, z, .5, .5)
        S.prop('sodacup' if 'sodacup' in MODELS else 'cocktail', x + .1, z, 0, 1.075)
    # banners high on the walls
    for i, z in enumerate((-12, -4, 4)):
        for s in (-1, 1):
            S.picture(f'ban{i % 3}', ['poster2', 'poster6', 'poster3'][i % 3], s * (X - .26), 7.9, z, 2.0, 3.0, -s * 90, glow=.9)
    return S
