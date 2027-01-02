import { SHOW, TALL, alongWalls, fixed, spot, type Plan, type Room, type WallLine } from './world.ts';

/** The museum at night: a tall hall with a dinosaur in the middle, collections all round it. */
const rooms: readonly Room[] = [
  { id: 'egypt', x0: 0, z0: 0, x1: 12, z1: 8.5 }, { id: 'antique', x0: 0, z0: 8.5, x1: 12, z1: 16 }, { id: 'gallery', x0: 0, z0: 16, x1: 12, z1: 23 },
  { id: 'ships', x0: 12, z0: 0, x1: 24, z1: 7.5 }, { id: 'dinohall', x0: 12, z0: 7.5, x1: 24, z1: 17, tall: 5.6 }, { id: 'foyer', x0: 12, z0: 17, x1: 24, z1: 23 },
  { id: 'space', x0: 24, z0: 0, x1: 36, z1: 8 }, { id: 'armoury', x0: 24, z0: 8, x1: 36, z1: 15.5 }, { id: 'depot', x0: 24, z0: 15.5, x1: 30.5, z1: 23 }, { id: 'giftshop', x0: 30.5, z0: 15.5, x1: 36, z1: 23 },
];
const lines: readonly WallLine[] = [
  { across: true, at: 0, from: 0, to: 36, outer: true, open: [], glass: [[1.6, 3, 1.7, 2.85], [9, 10.4, 1.7, 2.85], [13.4, 15.4, 1.6, 2.85], [20.6, 22.6, 1.6, 2.85], [25.4, 27.4, 1.6, 2.85], [32.6, 34.6, 1.6, 2.85]] },
  { across: true, at: 23, from: 0, to: 36, outer: true, open: [], glass: [[15.4, 20.6, 0.12, 2.7], [32, 34.6, 1, 2.6]] },
  { across: false, at: 0, from: 0, to: 23, outer: true, open: [], glass: [[2.6, 3.6, 1.7, 2.85], [5, 6, 1.7, 2.85], [10, 11, 1.7, 2.85], [13.6, 14.6, 1.7, 2.85]] },
  { across: false, at: 36, from: 0, to: 23, outer: true, open: [], glass: [[3, 5, 1.6, 2.85], [9.4, 10, 1.4, 2.85], [13.4, 14, 1.4, 2.85], [17.2, 19.4, 1, 2.6]] },
  { across: true, at: 8.5, from: 0, to: 12, outer: false, open: [[2, 3.8], [8.6, 10.4]] },
  { across: true, at: 16, from: 0, to: 12, outer: false, open: [[2, 3.8], [8.6, 10.4]] },
  { across: true, at: 7.5, from: 12, to: 24, outer: false, open: [[13.4, 15.2], [20.8, 22.6]] },
  { across: true, at: 17, from: 12, to: 24, outer: false, open: [[15.8, 20.2]] },
  { across: true, at: 8, from: 24, to: 36, outer: false, open: [[26, 27.8], [32.6, 34.4]] },
  { across: true, at: 15.5, from: 24, to: 36, outer: false, open: [[26.2, 27.8], [33, 34.6]] },
  { across: false, at: 12, from: 0, to: 23, outer: false, open: [[3.2, 5], [10.4, 13.9], [19, 20.8]] },
  { across: false, at: 24, from: 0, to: 23, outer: false, open: [[3.2, 5], [10, 13.5], [19, 20.6]] },
  { across: false, at: 30.5, from: 15.5, to: 23, outer: false, open: [[18.6, 20.2]] },
];
const plinths = (list: readonly (readonly [p: string, x: number, z: number, r: number])[]) => list.map(([p, x, z, r]) => fixed(p, x, z, r, 1.5, 0.75, 1.2));
const pictures = (x: number, z: number, r: number, w = 1.5, h = 1.1) => fixed('painting', x, z, r, w, 0.05, h, { y: 1.05, ...SHOW });
const things = [
  // Egypt
  fixed('sphinx', 6, 4.7, 0, 1.7, 3.6, 2), fixed('obelisk', 1.1, 1.1, 0, 0.7, 0.7, 2.7, TALL), fixed('obelisk', 10.9, 1.1, 0, 0.7, 0.7, 2.7, TALL), fixed('glyphs', 6, 0.19, 0, 5.2, 0.06, 1.7, { y: 0.8, ...SHOW }), fixed('glyphs', 6, 8.37, 180, 3.6, 0.06, 1.5, { y: 0.9, ...SHOW }),
  ...plinths([['case-gold', 2.3, 5.9, 90], ['case-gold', 9.7, 5.9, 90]]), fixed('brazier', 3.4, 1.9, 0, 0.55, 0.55, 1.1), fixed('brazier', 8.6, 1.9, 0, 0.55, 0.55, 1.1),
  // antiquity
  ...[[3.1, 10.4], [8.9, 10.4], [3.1, 14.1], [8.9, 14.1]].map(([x, z]) => fixed('column', x!, z!, 0, 0.66, 0.66, 3.1, TALL)), fixed('horse', 6, 12.25, 90, 1, 2.1, 2.3), fixed('relief', 0.18, 12.2, 90, 2.2, 0.06, 1.1, { y: 1.15, ...SHOW }), fixed('relief', 6, 8.63, 0, 3.6, 0.06, 1.1, { y: 1.15, ...SHOW }), fixed('bench', 6, 15.62, 180, 1.8, 0.45, 0.46),
  // pictures: a wall of their own in the middle
  fixed('panel', 6, 19.5, 0, 4.4, 0.3, 2.6, TALL), pictures(4.9, 19.69, 0), pictures(7.1, 19.69, 0), pictures(4.9, 19.31, 180), pictures(7.1, 19.31, 180), pictures(0.19, 18, 90), pictures(0.19, 20.8, 90), pictures(2, 22.81, 180), pictures(4.7, 22.81, 180, 2), pictures(7.4, 22.81, 180), pictures(10, 22.81, 180), pictures(5.1, 16.14, 0), pictures(7.3, 16.14, 0), pictures(11.86, 17.6, -90, 1.2), pictures(11.86, 21.9, -90, 1.2),
  fixed('bench', 2.9, 19.5, 90, 1.8, 0.45, 0.46), fixed('bench', 9.2, 19.5, 90, 1.8, 0.45, 0.46),
  // the sea
  fixed('shipcase', 18, 3.7, 0, 2.8, 1.2, 2.1), fixed('cannon', 14.2, 2.1, 35, 1.1, 1.5, 0.9), fixed('cannon', 21.8, 2.1, -35, 1.1, 1.5, 0.9), fixed('worldmap', 18, 0.18, 0, 2.6, 0.04, 1.5, { y: 1.05, ...SHOW }), fixed('helm', 18, 7.3, 180, 1.4, 0.3, 1.7), fixed('buoys', 12.13, 1.6, 90, 1.7, 0.1, 0.7, { y: 1.3, ...SHOW }),
  // the hall
  fixed('dino', 18, 12.1, 0, 7.4, 2.4, 0.4), ...[[13.7, 9.1], [22.3, 9.1], [13.7, 15.4], [22.3, 15.4]].map(([x, z]) => fixed('hallpillar', x!, z!, 0, 0.6, 0.6, 5.6, TALL)), fixed('banner', 18, 7.62, 0, 1.5, 0.05, 3, { y: 2.1, ...SHOW }), fixed('banner', 12.12, 9.2, 90, 1.1, 0.05, 2.6, { y: 2.5, ...SHOW }), fixed('banner', 23.88, 9, -90, 1.1, 0.05, 2.6, { y: 2.5, ...SHOW }), fixed('banner', 12.12, 15.6, 90, 1.1, 0.05, 2.6, { y: 2.5, ...SHOW }), fixed('banner', 23.88, 15.4, -90, 1.1, 0.05, 2.6, { y: 2.5, ...SHOW }),
  // tickets
  fixed('desk-front', 18, 20.9, 0, 3, 0.7, 1.08), fixed('leaflets', 12.45, 22, 90, 1.2, 0.45, 1.6), fixed('vending', 23.5, 21.9, -90, 1, 0.8, 1.9), fixed('pillar', 15.2, 18.9, 0, 0.45, 0.45, 3.1, TALL), fixed('pillar', 20.8, 18.9, 0, 0.45, 0.45, 3.1, TALL),
  // space
  fixed('bigrocket', 30, 4, 0, 1.5, 1.5, 3, TALL), fixed('capsule', 34, 2.5, -40, 1.7, 1.7, 1.8), fixed('planets', 27, 3.2, 0, 3, 3, 0.6, { y: 2.2, ...SHOW }), fixed('planets', 33.4, 5.6, 0, 3, 3, 0.6, { y: 2.2, ...SHOW }), fixed('console', 30, 0.55, 0, 3.4, 0.7, 1.15), ...plinths([['case-stone', 30.2, 7.45, 180]]),
  // knights
  fixed('case-swords', 30, 11.7, 0, 2.6, 1, 1.15), fixed('throne', 35.3, 11.7, -90, 1, 1, 2), fixed('shields', 30.2, 15.37, 180, 3.6, 0.1, 1.2, { y: 1.1, ...SHOW }), fixed('shields', 30.2, 8.13, 0, 3.6, 0.1, 1.2, { y: 1.1, ...SHOW }), fixed('brazier', 34.9, 9.4, 0, 0.55, 0.55, 1.1), fixed('brazier', 34.9, 14, 0, 0.55, 0.55, 1.1),
  // the depot: what nobody has room for
  ...[24.75, 25.75, 26.75, 27.75].map((x) => fixed('rack', x, 22.6, 180, 0.92, 0.6, 1.9)), fixed('bigcrate', 29.6, 22, 0, 1.2, 1.2, 1.2), fixed('bigcrate', 29.7, 16.4, 90, 1.1, 1.1, 1.1),
  // the shop
  fixed('low-shelf', 35.7, 21.2, -90, 2.6, 0.42, 0.95), fixed('counter', 32.4, 21.9, 180, 2, 0.7, 1.05), fixed('leaflets', 30.85, 16.5, 90, 1.2, 0.45, 1.6),
];
export const MUSEUM: Plan = {
  w: 36, h: 23, rooms, lines, fixed: things,
  spots: alongWalls({ rooms, lines, fixed: things }, {
    egypt: ['mummy', 'catstatue', 'amphora', 'goldvase', 'vase', 'mummy', 'chest', 'ropepost', 'catstatue', 'amphora', 'plant'],
    antique: ['bust', 'amphora', 'vase', 'horsehead', 'bust', 'gothicstatue', 'amphora', 'ropepost', 'elephant', 'plant'],
    gallery: ['easel', 'ottoman', 'bust', 'easel', 'vase', 'ropepost', 'plant', 'bigclock', 'ottoman', 'extinguisher'],
    ships: ['chest', 'barrel', 'globe', 'crates', 'barrel', 'telescope', 'chest', 'suitcase', 'ropepost', 'bucket'],
    dinohall: ['plant', 'ropepost', 'ottoman', 'bust', 'plant', 'gothicstatue', 'globe', 'trashcan', 'bigclock', 'elephant'],
    foyer: ['plant', 'trashcan', 'ottoman', 'wetfloor', 'cooler', 'bigclock', 'ropepost', 'suitcase', 'extinguisher'],
    space: ['telescope', 'globe', 'ropepost', 'telescope', 'stool', 'ottoman', 'globe', 'trashcan', 'extinguisher'],
    armoury: ['knight', 'shieldstand', 'chest', 'knight', 'barrel', 'shieldstand', 'gothicstatue', 'ropepost', 'horsehead'],
    depot: ['carton', 'crates', 'mummy', 'bust', 'barrel', 'easel', 'carton', 'vase', 'bucket', 'knight', 'suitcase'],
    giftshop: ['globe', 'plant', 'carton', 'elephant', 'catstatue', 'trashcan', 'cooler', 'goldvase', 'stool'],
  }, [
    // ropes round what stands in the middle
    ...[14.9, 16.6, 19.4, 21.1].flatMap((x) => [spot(x, 10.25, 0, 'ropepost', 'ropepost', 'plant'), spot(x, 13.95, 0, 'ropepost', 'ropepost', 'bust')]),
    ...[[4.5, 3.1], [7.5, 3.1], [4.5, 6.6], [7.5, 6.6]].map(([x, z]) => spot(x!, z!, 0, 'ropepost', 'catstatue', 'amphora')), ...[[4.4, 11.4], [7.6, 11.4], [4.4, 13.2], [7.6, 13.2]].map(([x, z]) => spot(x!, z!, 0, 'bust', 'vase', 'ropepost')),
    ...[[16, 5.1], [20, 5.1], [16, 2.4], [20, 2.4]].map(([x, z]) => spot(x!, z!, 0, 'barrel', 'ropepost', 'chest')), ...[[28.4, 2.6], [31.6, 2.6], [28.4, 5.6], [31.7, 5.5]].map(([x, z]) => spot(x!, z!, 0, 'ropepost', 'telescope', 'globe')),
    spot(28.2, 10.6, 30, 'knight', 'shieldstand', 'ropepost'), spot(31.9, 10.6, -30, 'knight', 'shieldstand', 'ropepost'), spot(28.2, 13, 30, 'chest', 'knight', 'barrel'), spot(31.9, 13, -30, 'chest', 'knight', 'barrel'),
    spot(26.2, 19, 40, 'carton', 'easel', 'mummy'), spot(28.4, 20.3, -20, 'crates', 'bust', 'carton'), spot(33.4, 18.2, 15, 'globe', 'catstatue', 'goldvase'),
  ]),
  hideFrom: { x: 18, z: 9.2 },
  seekFrom: [[17.2, 19.9], [18.8, 19.9], [17.2, 18.9], [18.8, 18.9]],
  tour: ['egypt', 'dinohall', 'armoury', 'gallery', 'antique', 'space', 'ships', 'foyer'],
  stage: { x: 18, z: 15.4 },
};
