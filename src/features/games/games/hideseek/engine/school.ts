import { SHOW, TALL, fixed, spot, type Plan, type Spot } from './world.ts';

/** The old school at night: a long corridor, rooms on both sides. */
const W = (a: number, b: number, low = 0.95, high = 2.6): readonly [number, number, number, number] => [a, b, low, high];
/** A pupil's place: the desk, and the chair behind it. `to` = the way the pupil looks. */
const place = (x: number, z: number, to: -90 | 90): Spot[] => [spot(x, z, to + 180, 'desk'), spot(x + (to < 0 ? 0.68 : -0.68), z, to, 'chair', 'chair', 'chair', 'plasticchair')];
export const SCHOOL: Plan = {
  w: 36, h: 23,
  rooms: [
    { id: 'classa', x0: 0, z0: 0, x1: 8.5, z1: 7.5 }, { id: 'classb', x0: 8.5, z0: 0, x1: 17, z1: 7.5 }, { id: 'lab', x0: 17, z0: 0, x1: 25.5, z1: 7.5 }, { id: 'library', x0: 25.5, z0: 0, x1: 36, z1: 7.5 },
    { id: 'corridor', x0: 0, z0: 7.5, x1: 36, z1: 10.5 },
    { id: 'gym', x0: 0, z0: 10.5, x1: 13, z1: 23, tall: 5.2 }, { id: 'hall', x0: 13, z0: 10.5, x1: 18.5, z1: 23 }, { id: 'store', x0: 18.5, z0: 10.5, x1: 28, z1: 14 }, { id: 'canteen', x0: 18.5, z0: 14, x1: 28, z1: 23 },
    { id: 'toilets', x0: 28, z0: 10.5, x1: 36, z1: 14.8 }, { id: 'music', x0: 28, z0: 14.8, x1: 36, z1: 23 },
  ],
  lines: [
    { across: true, at: 0, from: 0, to: 36, outer: true, open: [], glass: [W(1.9, 4.5), W(5.2, 7.8), W(9.2, 11.8), W(12.6, 15.2), W(17.9, 20.7), W(21.7, 24.5), W(26.4, 29.2), W(30.6, 33.4)] },
    { across: true, at: 23, from: 0, to: 36, outer: true, open: [], glass: [W(3.2, 5.4, 3, 4.6), W(8.6, 10.8, 3, 4.6), W(14.1, 17.4, 0.12, 2.6), W(19.6, 22.2), W(23.6, 26.2), W(29.4, 31.8), W(32.8, 35.2)] },
    { across: false, at: 0, from: 0, to: 23, outer: true, open: [], glass: [W(8.3, 9.7), W(11.6, 14, 3, 4.6), W(15.6, 18, 3, 4.6), W(19.6, 22, 3, 4.6)] },
    { across: false, at: 36, from: 0, to: 23, outer: true, open: [], glass: [W(1.6, 4.4), W(8.3, 9.7), W(11.9, 13.3, 1.7, 2.5), W(16.2, 18.8), W(19.8, 22)] },
    { across: true, at: 7.5, from: 0, to: 36, outer: false, open: [[1, 2.4], [6.1, 7.5], [9.5, 10.9], [14.6, 16], [18.2, 19.6], [23, 24.4], [27, 28.4], [32.4, 34.2]] },
    { across: true, at: 10.5, from: 0, to: 36, outer: false, open: [[5.4, 7.4], [13.6, 17.9], [21, 22.4], [30, 31.4]] },
    { across: false, at: 8.5, from: 0, to: 7.5, outer: false, open: [] },
    { across: false, at: 17, from: 0, to: 7.5, outer: false, open: [] },
    { across: false, at: 25.5, from: 0, to: 7.5, outer: false, open: [[5.2, 6.6]] },
    { across: false, at: 13, from: 10.5, to: 23, outer: false, open: [[16.8, 18.8]] },
    { across: false, at: 18.5, from: 10.5, to: 23, outer: false, open: [[16, 18]] },
    { across: false, at: 28, from: 10.5, to: 23, outer: false, open: [[19.6, 21.2]] },
    { across: true, at: 14, from: 18.5, to: 28, outer: false, open: [[25, 26.4]] },
    { across: true, at: 14.8, from: 28, to: 36, outer: false, open: [[33.9, 35.3]] },
  ],
  fixed: [
    // first classroom: the board on the left
    fixed('board', 0.17, 3.4, 90, 3.8, 0.06, 1.3, { y: 0.95, ...SHOW }), fixed('office-desk', 1.75, 1.35, 90, 1.7, 0.8, 0.79), fixed('bookcase', 8.08, 1.3, -90, 1.37, 0.58, 2.06), fixed('bookcase', 8.08, 2.75, -90, 1.37, 0.58, 2.06), fixed('worldmap', 4.25, 7.38, 180, 1.9, 0.03, 1.1, { y: 1.35, ...SHOW }), fixed('clock', 0.2, 6.2, 90, 0.4, 0.05, 0.4, { y: 2.3, ...SHOW }),
    // second classroom: the board on the right
    fixed('board', 16.88, 3.4, -90, 3.8, 0.06, 1.3, { y: 0.95, ...SHOW }), fixed('office-desk', 15.35, 1.35, -90, 1.7, 0.8, 0.79), fixed('low-shelf', 8.83, 2.6, 90, 3.2, 0.42, 0.95), fixed('posters', 12.7, 7.38, 180, 2.6, 0.03, 0.9, { y: 1.35, ...SHOW }), fixed('laptop', 15.35, 1.2, -90, 0.5, 0.4, 0.4, { y: 0.79, ...SHOW }),
    // laboratory
    fixed('lab-bench', 21.3, 2.3, 0, 3.9, 0.95, 0.92), fixed('lab-bench', 21.3, 5.0, 0, 3.9, 0.95, 0.92), fixed('drawers', 17.46, 1.3, 90, 1.14, 0.66, 1.45), fixed('drawers', 17.46, 2.5, 90, 1.14, 0.66, 1.45), fixed('periodic', 17.12, 5.2, 90, 2, 0.03, 1.15, { y: 1.2, ...SHOW }), fixed('fume-hood', 25.05, 2.2, -90, 1.8, 0.75, 2.2),
    fixed('chemistry', 20.5, 2.25, 0, 1.08, 0.35, 0.43, { y: 0.92, ...SHOW }), fixed('microscope', 22.6, 2.35, 200, 0.21, 0.5, 0.46, { y: 0.92, ...SHOW }), fixed('microscope', 20.2, 5.0, 20, 0.21, 0.5, 0.46, { y: 0.92, ...SHOW }), fixed('chemistry', 22.2, 4.95, 180, 1.08, 0.35, 0.43, { y: 0.92, ...SHOW }),
    // library
    fixed('book-row', 28.3, 2.7, 90, 3.8, 0.62, 2.1, TALL), fixed('book-row', 30.6, 2.7, 90, 3.8, 0.62, 2.1, TALL), fixed('book-row', 32.9, 2.7, 90, 3.8, 0.62, 2.1, TALL), fixed('book-wall', 25.8, 2.6, 90, 3.8, 0.36, 2.1), fixed('read-table', 35.1, 2.75, 90, 2.2, 0.9, 0.76), fixed('counter', 30.3, 6.35, 180, 2, 0.7, 1.05), fixed('television-old', 29.8, 6.35, 180, 0.4, 0.35, 0.41, { y: 1.05, ...SHOW }), fixed('encyclopedia', 35.1, 2.4, 80, 0.55, 0.16, 0.24, { y: 0.76, ...SHOW }),
    // corridor
    fixed('lockers', 2.6, 10.17, 180, 4.5, 0.46, 1.9), fixed('lockers', 10.4, 10.17, 180, 4.5, 0.46, 1.9), fixed('lockers', 26.3, 10.17, 180, 5.4, 0.46, 1.9), fixed('bench', 4.25, 7.87, 0, 1.6, 0.45, 0.46), fixed('bench', 12.6, 7.87, 0, 1.6, 0.45, 0.46), fixed('noticeboard', 12.75, 7.63, 0, 2.2, 0.05, 1.05, { y: 1.15, ...SHOW }), fixed('noticeboard', 21.3, 7.63, 0, 2.2, 0.05, 1.05, { y: 1.15, ...SHOW }), fixed('trophies', 30.2, 7.85, 0, 2.2, 0.46, 1.95),
    fixed('fire-alarm', 8.5, 7.63, 0, 0.14, 0.04, 0.2, { y: 1.45, ...SHOW }), fixed('fire-alarm', 19.6, 10.37, 180, 0.14, 0.04, 0.2, { y: 1.45, ...SHOW }), fixed('camera-eye', 17, 7.8, 40, 0.17, 0.55, 0.29, { y: 2.55, ...SHOW }), fixed('clock', 25.7, 7.63, 0, 0.44, 0.05, 0.44, { y: 2.45, ...SHOW }),
    // gym
    fixed('stand', 1.05, 17, 90, 8, 1.8, 1.2), fixed('hoop', 7.2, 10.62, 0, 1.8, 1.2, 1.1, { y: 2.75, ...SHOW }), fixed('hoop', 7.2, 22.85, 180, 1.8, 1.2, 1.1, { y: 2.75, ...SHOW }), fixed('mats', 11.7, 21.9, 0, 2.1, 1.3, 0.55), fixed('wall-bars', 11.2, 10.7, 0, 2.6, 0.16, 2.5), fixed('bench', 12.65, 13.6, 90, 1.8, 0.45, 0.46), fixed('bench', 12.65, 20.2, 90, 1.8, 0.45, 0.46), fixed('clock', 12.88, 17.8, -90, 0.6, 0.05, 0.6, { y: 3.4, ...SHOW }),
    // entrance hall
    fixed('pillar', 14.5, 14.2, 0, 0.45, 0.45, 3.1, TALL), fixed('pillar', 17, 14.2, 0, 0.45, 0.45, 3.1, TALL), fixed('sofa', 13.48, 14.4, 90, 1.57, 0.66, 0.8), fixed('trophies', 18.15, 13.2, -90, 2.2, 0.46, 1.95), fixed('desk-front', 15.75, 19.3, 0, 2.4, 0.7, 1.08), fixed('noticeboard', 13.12, 12, 90, 2.2, 0.05, 1.05, { y: 1.15, ...SHOW }), fixed('camera-eye', 18.2, 22.4, 215, 0.17, 0.55, 0.29, { y: 2.55, ...SHOW }), fixed('posters', 18.38, 20.4, -90, 2.6, 0.03, 0.9, { y: 1.35, ...SHOW }),
    // store room
    fixed('rack', 23.5, 10.95, 0, 0.92, 0.6, 1.9), fixed('rack', 24.5, 10.95, 0, 0.92, 0.6, 1.9), fixed('rack', 25.5, 10.95, 0, 0.92, 0.6, 1.9), fixed('rack', 26.5, 10.95, 0, 0.92, 0.6, 1.9), fixed('rack', 19, 12.6, 90, 0.92, 0.6, 1.9), fixed('rack', 19, 11.6, 90, 0.92, 0.6, 1.9), fixed('boiler', 22.7, 13.45, 180, 0.9, 0.7, 1.9), fixed('broom', 24.2, 13.8, 180, 0.42, 0.3, 1.2, SHOW),
    // canteen
    fixed('counter', 21.6, 16.2, 180, 4.4, 0.75, 1.05), fixed('stove', 20.3, 14.5, 0, 0.55, 0.65, 0.86), fixed('stove', 20.95, 14.5, 0, 0.55, 0.65, 0.86), fixed('kitchen-table', 22.7, 14.5, 0, 2, 0.65, 0.9), fixed('vending', 19, 21.6, 90, 1, 0.8, 1.9), fixed('vending', 19, 20.5, 90, 1, 0.8, 1.9),
    fixed('long-table', 22.4, 18.7, 0, 2.4, 0.8, 0.75), fixed('long-table', 25.8, 18.7, 0, 2.4, 0.8, 0.75), fixed('long-table', 22.4, 21.3, 0, 2.4, 0.8, 0.75), fixed('long-table', 25.8, 21.3, 0, 2.4, 0.8, 0.75), fixed('menu', 23.2, 14.12, 0, 1.6, 0.04, 0.9, { y: 1.5, ...SHOW }),
    // toilets
    ...[28.13, 29.3, 30.5, 31.7, 32.9].map((x) => fixed('stall', x, 14, 90, 1.45, 0.05, 2, TALL)), ...[28.7, 29.9, 31.1, 32.3].map((x) => fixed('wc', x, 14.32, 180, 0.42, 0.65, 0.8)), fixed('sinks', 33.9, 10.9, 0, 2.9, 0.55, 0.88), fixed('mirror', 33.9, 10.62, 0, 2.7, 0.03, 0.8, { y: 1.2, ...SHOW }),
    // music room
    fixed('piano', 28.5, 16.6, 90, 1.5, 0.62, 1.25), fixed('cabinet', 30.6, 15.25, 0, 1.19, 0.62, 1.18), fixed('old-drawers', 32.3, 15.35, 0, 1.3, 0.7, 1.05), fixed('boombox', 30.6, 15.2, 10, 0.72, 0.19, 0.47, { y: 1.18, ...SHOW }), fixed('posters', 28.12, 22, 90, 2.0, 0.03, 0.9, { y: 1.35, ...SHOW }), fixed('podium', 34.4, 20.9, -90, 0.7, 0.5, 1.15),
  ],
  spots: [
    // first classroom
    ...[1.55, 3.45, 5.3].flatMap((z) => [3.5, 5.15].flatMap((x) => place(x, z, -90))), ...place(6.75, 5.3, -90), spot(6.7, 3.9, -80, 'desk', 'chair'), spot(2.75, 0.5, 0, 'plant', 'globe', 'trashcan'), spot(0.55, 7, 135, 'trashcan', 'chalkboard', 'globe'), spot(1, 1.35, 90, 'greenchair', 'plasticchair'), spot(8, 4.1, -90, 'globe', 'shelf', 'carton'), spot(8, 6.95, -135, 'plant', 'trashcan', 'extinguisher'), spot(4.2, 7.05, 180, 'shelf', 'carton', 'suitcase'), spot(8, 0.42, -90, 'plant', 'bust'),
    // second classroom
    ...[1.55, 3.45, 5.3].flatMap((z) => [11.95, 13.6].flatMap((x) => place(x, z, 90))), ...place(10.4, 3.45, 90), spot(14.3, 0.5, 0, 'plant', 'globe', 'bust'), spot(16.5, 7, -135, 'trashcan', 'chalkboard', 'globe'), spot(16.1, 1.35, -90, 'greenchair', 'plasticchair'), spot(8.95, 0.6, 45, 'plant', 'shelf', 'tvset'), spot(8.95, 5, 90, 'carton', 'suitcase', 'globe'), spot(8.95, 7, 45, 'extinguisher', 'trashcan', 'plant'), spot(12.6, 7.05, 180, 'tvset', 'chalkboard', 'shelf'), spot(16.45, 5.4, -90, 'tvset', 'bust', 'carton'),
    // laboratory: stools along the benches
    ...[19.9, 21.3, 22.7].flatMap((x) => [spot(x, 3.05, 180, 'labstool', 'labstool', 'stool'), spot(x, 5.75, 180, 'labstool', 'labstool', 'stool')]), ...[20.6, 22].map((x) => spot(x, 4.25, 0, 'labstool', 'stool')), spot(20.6, 1.5, 0, 'labstool', 'stool'), spot(22.4, 1.5, 0, 'labstool', 'stool'),
    spot(17.55, 6.95, 135, 'skeleton', 'chalkboard'), spot(17.5, 3.7, 90, 'skeleton', 'globe', 'barrel'), spot(24.95, 0.6, -45, 'skeleton', 'barrel', 'plant'), spot(24.95, 3.75, -90, 'extinguisher', 'trashcan', 'barrel'), spot(21.3, 7.05, 180, 'carton', 'crates', 'trashcan'), spot(24.95, 7, -135, 'trashcan', 'cooler', 'carton'), spot(18.7, 0.5, 0, 'barrel', 'cooler', 'trashcan'),
    // library
    spot(35.1, 4.3, 180, 'greenchair', 'chair'), spot(34.35, 2.3, 90, 'greenchair', 'woodstool'), spot(34.35, 3.2, 90, 'greenchair', 'woodstool'), spot(35.45, 0.65, -45, 'plant', 'globe', 'bigclock'), spot(35.45, 5.6, -90, 'armchair', 'shelf', 'plant'), spot(35.45, 6.95, -135, 'plant', 'bust', 'trashcan'), spot(27, 0.55, 0, 'globe', 'bust', 'plant'), spot(26.05, 6.95, 45, 'bigclock', 'trashcan', 'plant'),
    spot(29.45, 3.8, 0, 'woodstool', 'carton'), spot(31.75, 3.4, 0, 'carton', 'woodstool', 'suitcase'), spot(30.3, 7.05, 180, 'greenchair', 'woodstool'), spot(28.3, 5.0, 180, 'globe', 'plant', 'bust'), spot(32.9, 5.0, 180, 'bust', 'armchair', 'globe'), spot(28.95, 7.05, 180, 'shelf', 'carton', 'trashcan'),
    // corridor
    spot(0.5, 8, 90, 'plant', 'trashcan', 'cooler'), spot(0.5, 9.4, 90, 'extinguisher', 'trashcan', 'carton'), spot(3, 7.92, 0, 'locker', 'trashcan'), spot(5.6, 7.92, 0, 'extinguisher', 'plant', 'trashcan'), spot(5.05, 10.1, 180, 'locker'), spot(7.95, 10.1, 180, 'locker', 'cooler', 'trashcan'), spot(8.1, 7.92, 0, 'locker', 'chalkboard', 'plant'), spot(11.35, 7.92, 0, 'trashcan', 'wetfloor', 'locker'), spot(13.9, 7.92, 0, 'plant', 'cooler', 'extinguisher'), spot(12.85, 10.1, 180, 'locker'),
    spot(16.6, 7.92, 0, 'locker', 'bust', 'trashcan'), spot(17.6, 7.92, 0, 'plant', 'extinguisher'), spot(18.6, 10.1, 180, 'trashcan', 'chalkboard', 'cooler'), spot(20.2, 10.05, 180, 'locker', 'plant'), spot(20.2, 7.92, 0, 'locker', 'suitcase', 'cooler'), spot(22.4, 7.92, 0, 'trashcan', 'extinguisher'), spot(23.2, 10.1, 180, 'locker'), spot(24.9, 7.92, 0, 'locker', 'plant'), spot(26.5, 7.92, 0, 'wetfloor', 'trashcan', 'cooler'), spot(29.4, 10.1, 180, 'locker', 'extinguisher'), spot(32, 10.05, 180, 'trashcan', 'locker', 'plant'), spot(34.7, 7.95, 0, 'locker', 'trashcan'), spot(35.5, 9.9, -135, 'plant', 'bust', 'cooler'), spot(33.6, 10.05, 180, 'carton', 'trashbag', 'locker'),
    // gym
    spot(4.2, 13.2, 20, 'vault', 'gymball'), spot(6.6, 15.4, 0, 'cone', 'gymball'), spot(9, 13.4, -30, 'vault', 'gymball', 'cone'), spot(4.6, 17.6, 0, 'cone', 'gymball'), spot(7.4, 18.6, 45, 'vault', 'cone'), spot(9.8, 16.4, 0, 'cone', 'gymball'), spot(4.4, 20.8, 0, 'gymball', 'cone', 'vault'), spot(8.6, 21.4, 0, 'gymball', 'cone', 'crates'), spot(0.6, 11.2, 45, 'gymball', 'trashcan', 'barrel'), spot(2.4, 11.1, 0, 'vault', 'crates'), spot(4, 11.1, 0, 'cone', 'trashcan', 'locker'), spot(0.6, 22.4, 135, 'gymball', 'barrel', 'trashcan'), spot(2.8, 22.35, 180, 'plasticchair', 'crates'), spot(5.6, 22.4, 180, 'plasticchair', 'trashcan'),
    spot(9.6, 22.3, 180, 'gymball', 'plasticchair'), spot(8.6, 11.1, 0, 'locker', 'crates', 'cone'), spot(12.55, 11.6, -90, 'locker', 'trashcan', 'extinguisher'), spot(12.5, 15.4, -90, 'trashcan', 'cooler', 'plasticchair'), spot(11, 19.2, 0, 'cone', 'gymball'),
    // entrance hall
    spot(13.5, 11, 45, 'bigclock', 'plant', 'locker'), spot(13.5, 15.9, 90, 'plant', 'trashcan', 'armchair'), spot(13.5, 13, 90, 'plant', 'bust', 'cooler'), spot(18, 11.05, -45, 'bust', 'plant', 'trashcan'), spot(18, 15.2, -90, 'plant', 'bust', 'bigclock'), spot(13.5, 19.7, 90, 'bigclock', 'plant', 'suitcase'), spot(13.5, 22.3, 135, 'plant', 'trashcan', 'chalkboard'), spot(18, 18.8, -90, 'armchair', 'plant', 'suitcase'), spot(18, 22.3, -135, 'plant', 'trashcan', 'wetfloor'), spot(15.75, 20.2, 180, 'greenchair', 'plasticchair'), spot(15.75, 13.2, 0, 'wetfloor', 'chalkboard'), spot(14.1, 20.9, 60, 'armchair', 'suitcase', 'greenchair'),
    // store room
    spot(20.4, 13.5, 180, 'carton', 'barrel', 'crates'), spot(21.35, 13.5, 180, 'crates', 'carton', 'trashbag'), spot(19, 13.55, 90, 'barrel', 'bucket', 'trashbag'), spot(27.5, 11.1, -90, 'barrel', 'carton', 'trashbag'), spot(27.5, 12.2, -90, 'carton', 'crates', 'bucket'), spot(27.4, 13.5, -90, 'trashbag', 'barrel', 'tvset'), spot(23.7, 13.5, 180, 'bucket', 'carton', 'desk'), spot(20.1, 11, 0, 'bucket', 'wetfloor', 'extinguisher'), spot(19, 10.95, 45, 'trashbag', 'crates', 'suitcase'),
    // canteen: chairs at the long tables
    ...[21.7, 23.1, 25.1, 26.5].flatMap((x) => [spot(x, 17.95, 0, 'plasticchair', 'stool', 'chair'), spot(x, 19.45, 180, 'plasticchair', 'stool', 'chair'), spot(x, 20.55, 0, 'plasticchair', 'stool', 'chair'), spot(x, 22.05, 180, 'plasticchair', 'stool', 'chair')]),
    spot(19, 19.4, 90, 'cooler', 'trashcan', 'trashbag'), spot(27.5, 22.4, -135, 'plant', 'trashcan', 'crates'), spot(19, 22.45, 90, 'trashbag', 'trashcan'), spot(27.5, 14.6, -90, 'crates', 'barrel', 'trashcan'), spot(27.5, 17, -90, 'cooler', 'trashcan', 'plant'), spot(19.1, 14.6, 45, 'crates', 'trashbag', 'bucket'), spot(24.2, 14.5, 0, 'barrel', 'trashcan', 'crates'), spot(21.7, 15.4, 0, 'crates', 'stool', 'bucket'),
    // toilets
    spot(28.6, 11.1, 45, 'trashcan', 'bucket', 'wetfloor'), spot(29.3, 11.0, 0, 'bucket', 'trashcan'), spot(35.55, 12.2, -90, 'trashcan', 'bucket', 'trashbag'), spot(33.3, 14.35, 0, 'wetfloor', 'bucket', 'trashcan'), spot(32.1, 11.9, 0, 'wetfloor', 'bucket'), spot(35.55, 13.4, -90, 'bucket', 'trashbag', 'cooler'), spot(28.55, 12.3, 90, 'trashbag', 'wetfloor', 'trashcan'),
    // music room
    spot(29.35, 16.6, -90, 'woodstool', 'stool'), spot(28.6, 15.4, 45, 'bigclock', 'drum', 'plant'), spot(28.6, 18, 90, 'drum', 'suitcase', 'bust'), spot(31.2, 17.9, 60, 'chair', 'woodstool', 'plasticchair'), spot(30.9, 19.4, 90, 'chair', 'woodstool', 'plasticchair'), spot(31.2, 20.9, 110, 'chair', 'woodstool', 'plasticchair'), spot(32.7, 17.4, 40, 'chair', 'drum'), spot(32.4, 19.4, 90, 'chair', 'drum', 'woodstool'), spot(32.7, 21.4, 120, 'chair', 'drum'), spot(35.5, 16, -90, 'drum', 'plant', 'bust'), spot(35.45, 18.2, -90, 'drum', 'suitcase', 'tvset'), spot(35.5, 22.4, -135, 'plant', 'bigclock', 'drum'),
    spot(28.6, 22.4, 135, 'suitcase', 'drum', 'trashcan'), spot(30.4, 22.4, 180, 'shelf', 'suitcase', 'bust'), spot(33.9, 22.4, 180, 'tvset', 'shelf', 'suitcase'), spot(35.3, 20.9, -90, 'greenchair', 'woodstool'),
  ],
  hideFrom: { x: 15.75, z: 9 },
  // at the counter of the entrance hall; behind them, between the pillars, the way into the school is free
  seekFrom: [[15.2, 18.35], [16.3, 18.35], [15.2, 17.4], [16.3, 17.4]],
  tour: ['classa', 'gym', 'library', 'canteen', 'classb', 'music', 'corridor', 'lab'],
  stage: { x: 7.2, z: 16.4 },
};
