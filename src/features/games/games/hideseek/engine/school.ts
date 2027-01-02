/**
 * The old school of Hangisi Sahte as the rules see it (metres; x to the right, z towards the viewer). One floor: a long corridor, rooms on both sides, nearly
 * every room with two ways out. The picture of the same school is built from these numbers by `tools/games/hideseek/school.py`.
 */
export const PLACE = { w: 36, h: 23 } as const;
export const BODY = 0.27;
/** Thickness of the walls, height of the rooms, of the gym, of the doors and of the wide opening to the entrance hall. */
export const WALL = { inner: 0.2, outer: 0.3, height: 3.1, gym: 5.2, door: 2.25, arch: 2.65 } as const;

export interface Room { id: string; x0: number; z0: number; x1: number; z1: number }
export const ROOMS: readonly Room[] = [
  { id: 'classa', x0: 0, z0: 0, x1: 8.5, z1: 7.5 }, { id: 'classb', x0: 8.5, z0: 0, x1: 17, z1: 7.5 }, { id: 'lab', x0: 17, z0: 0, x1: 25.5, z1: 7.5 }, { id: 'library', x0: 25.5, z0: 0, x1: 36, z1: 7.5 },
  { id: 'corridor', x0: 0, z0: 7.5, x1: 36, z1: 10.5 },
  { id: 'gym', x0: 0, z0: 10.5, x1: 13, z1: 23 }, { id: 'hall', x0: 13, z0: 10.5, x1: 18.5, z1: 23 }, { id: 'store', x0: 18.5, z0: 10.5, x1: 28, z1: 14 }, { id: 'canteen', x0: 18.5, z0: 14, x1: 28, z1: 23 },
  { id: 'toilets', x0: 28, z0: 10.5, x1: 36, z1: 14.8 }, { id: 'music', x0: 28, z0: 14.8, x1: 36, z1: 23 },
];
export const roomAt = (x: number, z: number): string => ROOMS.find((r) => x >= r.x0 && x < r.x1 && z >= r.z0 && z < r.z1)?.id ?? '';
export const ceiling = (room: string): number => (room === 'gym' ? WALL.gym : WALL.height);

/** A wall along x (`across`) or z, with its openings. `at` is the other coordinate. */
export interface WallLine { across: boolean; at: number; from: number; to: number; outer: boolean; open: readonly (readonly [number, number])[]; /** Windows: from, to, sill, top. */ glass?: readonly (readonly [number, number, number, number])[] }
const W = (a: number, b: number, low = 0.95, high = 2.6): readonly [number, number, number, number] => [a, b, low, high];
export const LINES: readonly WallLine[] = [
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
];
/** How high an opening is. */
export const openHeight = (l: WallLine, o: readonly [number, number]): number => (o[1] - o[0] > 3 ? WALL.arch : WALL.door);
export interface Box { x0: number; z0: number; x1: number; z1: number }
export const WALLS: readonly Box[] = LINES.flatMap((l) => {
  const t = (l.outer ? WALL.outer : WALL.inner) / 2;
  const cuts = [...l.open].sort((a, b) => a[0] - b[0]);
  const parts: [number, number][] = [];
  let a = l.from;
  for (const [p, q] of cuts) { if (p > a) parts.push([a, p]); a = q; }
  if (l.to > a) parts.push([a, l.to]);
  return parts.map(([p, q]) => (l.across ? { x0: p, z0: l.at - t, x1: q, z1: l.at + t } : { x0: l.at - t, z0: p, x1: l.at + t, z1: q }));
});

/** What never moves: what it is (`school.py` knows how it looks), middle, turn in degrees, size before turning. `solid: false` = nothing to walk into; `tall` = nobody looks over it. */
export interface Fixed { p: string; x: number; z: number; r: number; w: number; d: number; h: number; y?: number; solid?: false; tall?: true }
const f = (p: string, x: number, z: number, r: number, w: number, d: number, h: number, more: Pick<Fixed, 'y' | 'solid' | 'tall'> = {}): Fixed => ({ p, x, z, r, w, d, h, ...more });
const SHOW = { solid: false } as const;
const TALL = { tall: true } as const;
export const FIXED: readonly Fixed[] = [
  // first classroom: the board on the left
  f('board', 0.17, 3.4, 90, 3.8, 0.06, 1.3, { y: 0.95, ...SHOW }), f('office-desk', 1.75, 1.35, 90, 1.7, 0.8, 0.79), f('bookcase', 8.08, 1.3, -90, 1.37, 0.58, 2.06), f('bookcase', 8.08, 2.75, -90, 1.37, 0.58, 2.06), f('worldmap', 4.25, 7.38, 180, 1.9, 0.03, 1.1, { y: 1.35, ...SHOW }), f('clock', 0.2, 6.2, 90, 0.4, 0.05, 0.4, { y: 2.3, ...SHOW }),
  // second classroom: the board on the right
  f('board', 16.88, 3.4, -90, 3.8, 0.06, 1.3, { y: 0.95, ...SHOW }), f('office-desk', 15.35, 1.35, -90, 1.7, 0.8, 0.79), f('low-shelf', 8.83, 2.6, 90, 3.2, 0.42, 0.95), f('posters', 12.7, 7.38, 180, 2.6, 0.03, 0.9, { y: 1.35, ...SHOW }), f('laptop', 15.35, 1.2, -90, 0.5, 0.4, 0.4, { y: 0.79, ...SHOW }),
  // laboratory
  f('lab-bench', 21.3, 2.3, 0, 3.9, 0.95, 0.92), f('lab-bench', 21.3, 5.0, 0, 3.9, 0.95, 0.92), f('drawers', 17.46, 1.3, 90, 1.14, 0.66, 1.45), f('drawers', 17.46, 2.5, 90, 1.14, 0.66, 1.45), f('periodic', 17.12, 5.2, 90, 2, 0.03, 1.15, { y: 1.2, ...SHOW }), f('fume-hood', 25.05, 2.2, -90, 1.8, 0.75, 2.2),
  f('chemistry', 20.5, 2.25, 0, 1.08, 0.35, 0.43, { y: 0.92, ...SHOW }), f('microscope', 22.6, 2.35, 200, 0.21, 0.5, 0.46, { y: 0.92, ...SHOW }), f('microscope', 20.2, 5.0, 20, 0.21, 0.5, 0.46, { y: 0.92, ...SHOW }), f('chemistry', 22.2, 4.95, 180, 1.08, 0.35, 0.43, { y: 0.92, ...SHOW }),
  // library
  f('book-row', 28.3, 2.7, 90, 3.8, 0.62, 2.1, TALL), f('book-row', 30.6, 2.7, 90, 3.8, 0.62, 2.1, TALL), f('book-row', 32.9, 2.7, 90, 3.8, 0.62, 2.1, TALL), f('book-wall', 25.8, 2.6, 90, 3.8, 0.36, 2.1), f('read-table', 35.1, 2.75, 90, 2.2, 0.9, 0.76), f('counter', 30.3, 6.35, 180, 2, 0.7, 1.05), f('television-old', 29.8, 6.35, 180, 0.4, 0.35, 0.41, { y: 1.05, ...SHOW }), f('encyclopedia', 35.1, 2.4, 80, 0.55, 0.16, 0.24, { y: 0.76, ...SHOW }),
  // corridor
  f('lockers', 2.6, 10.17, 180, 4.5, 0.46, 1.9), f('lockers', 10.4, 10.17, 180, 4.5, 0.46, 1.9), f('lockers', 26.3, 10.17, 180, 5.4, 0.46, 1.9), f('bench', 4.25, 7.87, 0, 1.6, 0.45, 0.46), f('bench', 12.6, 7.87, 0, 1.6, 0.45, 0.46), f('noticeboard', 12.75, 7.63, 0, 2.2, 0.05, 1.05, { y: 1.15, ...SHOW }), f('noticeboard', 21.3, 7.63, 0, 2.2, 0.05, 1.05, { y: 1.15, ...SHOW }), f('trophies', 30.2, 7.85, 0, 2.2, 0.46, 1.95),
  f('fire-alarm', 8.5, 7.63, 0, 0.14, 0.04, 0.2, { y: 1.45, ...SHOW }), f('fire-alarm', 19.6, 10.37, 180, 0.14, 0.04, 0.2, { y: 1.45, ...SHOW }), f('camera-eye', 17, 7.8, 40, 0.17, 0.55, 0.29, { y: 2.55, ...SHOW }), f('clock', 25.7, 7.63, 0, 0.44, 0.05, 0.44, { y: 2.45, ...SHOW }),
  // gym
  f('stand', 1.05, 17, 90, 8, 1.8, 1.2), f('hoop', 7.2, 10.62, 0, 1.8, 1.2, 1.1, { y: 2.75, ...SHOW }), f('hoop', 7.2, 22.85, 180, 1.8, 1.2, 1.1, { y: 2.75, ...SHOW }), f('mats', 11.7, 21.9, 0, 2.1, 1.3, 0.55), f('wall-bars', 11.2, 10.7, 0, 2.6, 0.16, 2.5), f('bench', 12.65, 13.6, 90, 1.8, 0.45, 0.46), f('bench', 12.65, 20.2, 90, 1.8, 0.45, 0.46), f('clock', 12.88, 17.8, -90, 0.6, 0.05, 0.6, { y: 3.4, ...SHOW }),
  // entrance hall
  f('pillar', 14.5, 14.2, 0, 0.45, 0.45, 3.1, TALL), f('pillar', 17, 14.2, 0, 0.45, 0.45, 3.1, TALL), f('sofa', 13.48, 14.4, 90, 1.57, 0.66, 0.8), f('trophies', 18.15, 13.2, -90, 2.2, 0.46, 1.95), f('desk-front', 15.75, 19.3, 0, 2.4, 0.7, 1.08), f('noticeboard', 13.12, 12, 90, 2.2, 0.05, 1.05, { y: 1.15, ...SHOW }), f('camera-eye', 18.2, 22.4, 215, 0.17, 0.55, 0.29, { y: 2.55, ...SHOW }), f('posters', 18.38, 20.4, -90, 2.6, 0.03, 0.9, { y: 1.35, ...SHOW }),
  // store room
  f('rack', 23.5, 10.95, 0, 0.92, 0.6, 1.9), f('rack', 24.5, 10.95, 0, 0.92, 0.6, 1.9), f('rack', 25.5, 10.95, 0, 0.92, 0.6, 1.9), f('rack', 26.5, 10.95, 0, 0.92, 0.6, 1.9), f('rack', 19, 12.6, 90, 0.92, 0.6, 1.9), f('rack', 19, 11.6, 90, 0.92, 0.6, 1.9), f('boiler', 22.7, 13.45, 180, 0.9, 0.7, 1.9), f('broom', 24.2, 13.8, 180, 0.42, 0.3, 1.2, SHOW),
  // canteen
  f('counter', 21.6, 16.2, 180, 4.4, 0.75, 1.05), f('stove', 20.3, 14.5, 0, 0.55, 0.65, 0.86), f('stove', 20.95, 14.5, 0, 0.55, 0.65, 0.86), f('kitchen-table', 22.7, 14.5, 0, 2, 0.65, 0.9), f('vending', 19, 21.6, 90, 1, 0.8, 1.9), f('vending', 19, 20.5, 90, 1, 0.8, 1.9),
  f('long-table', 22.4, 18.7, 0, 2.4, 0.8, 0.75), f('long-table', 25.8, 18.7, 0, 2.4, 0.8, 0.75), f('long-table', 22.4, 21.3, 0, 2.4, 0.8, 0.75), f('long-table', 25.8, 21.3, 0, 2.4, 0.8, 0.75), f('menu', 23.2, 14.12, 0, 1.6, 0.04, 0.9, { y: 1.5, ...SHOW }),
  // toilets
  ...[28.13, 29.3, 30.5, 31.7, 32.9].map((x) => f('stall', x, 14, 90, 1.45, 0.05, 2, TALL)), ...[28.7, 29.9, 31.1, 32.3].map((x) => f('wc', x, 14.32, 180, 0.42, 0.65, 0.8)), f('sinks', 33.9, 10.9, 0, 2.9, 0.55, 0.88), f('mirror', 33.9, 10.62, 0, 2.7, 0.03, 0.8, { y: 1.2, ...SHOW }),
  // music room
  f('piano', 28.5, 16.6, 90, 1.5, 0.62, 1.25), f('cabinet', 30.6, 15.25, 0, 1.19, 0.62, 1.18), f('old-drawers', 32.3, 15.35, 0, 1.3, 0.7, 1.05), f('boombox', 30.6, 15.2, 10, 0.72, 0.19, 0.47, { y: 1.18, ...SHOW }), f('posters', 28.12, 22, 90, 2.0, 0.03, 0.9, { y: 1.35, ...SHOW }), f('podium', 34.4, 20.9, -90, 0.7, 0.5, 1.15),
];

const boxOf = (q: Fixed): Box => { const turned = Math.abs(q.r % 180) === 90; const [w, d] = turned ? [q.d, q.w] : [q.w, q.d]; return { x0: q.x - w / 2, z0: q.z - d / 2, x1: q.x + w / 2, z1: q.z + d / 2 }; };
export const BLOCKS: readonly Box[] = FIXED.filter((q) => q.solid !== false).map(boxOf);
/** Everything one can walk into. */
const SOLID: readonly Box[] = [...WALLS, ...BLOCKS];
/** Everything one cannot look through or over. */
export const SCREENS: readonly Box[] = [...WALLS, ...FIXED.filter((q) => q.tall).map(boxOf)];
/** What stands higher than a camera behind a shoulder. */
export const HIGH: readonly Box[] = [...WALLS, ...FIXED.filter((q) => q.solid !== false && q.h > 1.5).map(boxOf)];

/** Things one can turn into: the model, how wide they are for walking (radius) and how high. The order is the number sent over the line. */
export interface Thing { id: string; r: number; h: number }
const T = (id: string, r: number, h: number): Thing => ({ id, r, h });
export const THINGS: readonly Thing[] = [
  T('chair', 0.29, 1.01), T('desk', 0.36, 0.88), T('trashcan', 0.29, 0.75), T('labstool', 0.2, 0.88), T('stool', 0.25, 0.58), T('woodstool', 0.25, 0.55), T('chalkboard', 0.42, 1.51), T('carton', 0.33, 0.46), T('greenchair', 0.33, 1.06), T('wetfloor', 0.2, 0.72),
  T('extinguisher', 0.2, 0.8), T('crates', 0.29, 0.52), T('trashbag', 0.29, 0.66), T('bust', 0.24, 1.46), T('bigclock', 0.33, 2.1), T('tvset', 0.33, 1.02), T('barrel', 0.32, 0.93), T('suitcase', 0.28, 0.6), T('armchair', 0.43, 1.07), T('plasticchair', 0.32, 0.88),
  T('shelf', 0.27, 1.13), T('plant', 0.28, 0.95), T('bucket', 0.2, 0.44), T('locker', 0.3, 1.85), T('skeleton', 0.26, 1.78), T('globe', 0.28, 1.12), T('gymball', 0.32, 0.64), T('cone', 0.21, 0.7), T('vault', 0.44, 0.98), T('cooler', 0.21, 1.32), T('drum', 0.34, 0.7),
];
export const thing = (id: string): number => THINGS.findIndex((t) => t.id === id);

/** Where things may stand, and which ones: a different choice in every round. */
export interface Spot { x: number; z: number; r: number; k: readonly string[] }
const at = (x: number, z: number, r: number, ...k: string[]): Spot => ({ x, z, r, k });
/** A pupil's place: the desk, and the chair behind it. `to` = the way the pupil looks. */
const place = (x: number, z: number, to: -90 | 90): Spot[] => [at(x, z, to + 180, 'desk'), at(x + (to < 0 ? 0.68 : -0.68), z, to, 'chair', 'chair', 'chair', 'plasticchair')];
export const SPOTS: readonly Spot[] = [
  // first classroom
  ...[1.55, 3.45, 5.3].flatMap((z) => [3.5, 5.15].flatMap((x) => place(x, z, -90))), ...place(6.75, 5.3, -90), at(6.7, 3.9, -80, 'desk', 'chair'), at(2.75, 0.5, 0, 'plant', 'globe', 'trashcan'), at(0.55, 7, 135, 'trashcan', 'chalkboard', 'globe'), at(1, 1.35, 90, 'greenchair', 'plasticchair'), at(8, 4.1, -90, 'globe', 'shelf', 'carton'), at(8, 6.95, -135, 'plant', 'trashcan', 'extinguisher'), at(4.2, 7.05, 180, 'shelf', 'carton', 'suitcase'), at(8, 0.42, -90, 'plant', 'bust'),
  // second classroom
  ...[1.55, 3.45, 5.3].flatMap((z) => [11.95, 13.6].flatMap((x) => place(x, z, 90))), ...place(10.4, 3.45, 90), at(14.3, 0.5, 0, 'plant', 'globe', 'bust'), at(16.5, 7, -135, 'trashcan', 'chalkboard', 'globe'), at(16.1, 1.35, -90, 'greenchair', 'plasticchair'), at(8.95, 0.6, 45, 'plant', 'shelf', 'tvset'), at(8.95, 5, 90, 'carton', 'suitcase', 'globe'), at(8.95, 7, 45, 'extinguisher', 'trashcan', 'plant'), at(12.6, 7.05, 180, 'tvset', 'chalkboard', 'shelf'), at(16.45, 5.4, -90, 'tvset', 'bust', 'carton'),
  // laboratory: stools along the benches
  ...[19.9, 21.3, 22.7].flatMap((x) => [at(x, 3.05, 180, 'labstool', 'labstool', 'stool'), at(x, 5.75, 180, 'labstool', 'labstool', 'stool')]), ...[20.6, 22].map((x) => at(x, 4.25, 0, 'labstool', 'stool')), at(20.6, 1.5, 0, 'labstool', 'stool'), at(22.4, 1.5, 0, 'labstool', 'stool'),
  at(17.55, 6.95, 135, 'skeleton', 'chalkboard'), at(17.5, 3.7, 90, 'skeleton', 'globe', 'barrel'), at(24.95, 0.6, -45, 'skeleton', 'barrel', 'plant'), at(24.95, 3.75, -90, 'extinguisher', 'trashcan', 'barrel'), at(21.3, 7.05, 180, 'carton', 'crates', 'trashcan'), at(24.95, 7, -135, 'trashcan', 'cooler', 'carton'), at(18.7, 0.5, 0, 'barrel', 'cooler', 'trashcan'),
  // library
  at(35.1, 4.3, 180, 'greenchair', 'chair'), at(34.35, 2.3, 90, 'greenchair', 'woodstool'), at(34.35, 3.2, 90, 'greenchair', 'woodstool'), at(35.45, 0.65, -45, 'plant', 'globe', 'bigclock'), at(35.45, 5.6, -90, 'armchair', 'shelf', 'plant'), at(35.45, 6.95, -135, 'plant', 'bust', 'trashcan'), at(27, 0.55, 0, 'globe', 'bust', 'plant'), at(26.05, 6.95, 45, 'bigclock', 'trashcan', 'plant'),
  at(29.45, 3.8, 0, 'woodstool', 'carton'), at(31.75, 3.4, 0, 'carton', 'woodstool', 'suitcase'), at(30.3, 7.05, 180, 'greenchair', 'woodstool'), at(28.3, 5.0, 180, 'globe', 'plant', 'bust'), at(32.9, 5.0, 180, 'bust', 'armchair', 'globe'), at(28.95, 7.05, 180, 'shelf', 'carton', 'trashcan'),
  // corridor
  at(0.5, 8, 90, 'plant', 'trashcan', 'cooler'), at(0.5, 9.4, 90, 'extinguisher', 'trashcan', 'carton'), at(3, 7.92, 0, 'locker', 'trashcan'), at(5.6, 7.92, 0, 'extinguisher', 'plant', 'trashcan'), at(5.05, 10.1, 180, 'locker'), at(7.95, 10.1, 180, 'locker', 'cooler', 'trashcan'), at(8.1, 7.92, 0, 'locker', 'chalkboard', 'plant'), at(11.35, 7.92, 0, 'trashcan', 'wetfloor', 'locker'), at(13.9, 7.92, 0, 'plant', 'cooler', 'extinguisher'), at(12.85, 10.1, 180, 'locker'),
  at(16.6, 7.92, 0, 'locker', 'bust', 'trashcan'), at(17.6, 7.92, 0, 'plant', 'extinguisher'), at(18.6, 10.1, 180, 'trashcan', 'chalkboard', 'cooler'), at(20.2, 10.05, 180, 'locker', 'plant'), at(20.2, 7.92, 0, 'locker', 'suitcase', 'cooler'), at(22.4, 7.92, 0, 'trashcan', 'extinguisher'), at(23.2, 10.1, 180, 'locker'), at(24.9, 7.92, 0, 'locker', 'plant'), at(26.5, 7.92, 0, 'wetfloor', 'trashcan', 'cooler'), at(29.4, 10.1, 180, 'locker', 'extinguisher'), at(32, 10.05, 180, 'trashcan', 'locker', 'plant'), at(34.7, 7.95, 0, 'locker', 'trashcan'), at(35.5, 9.9, -135, 'plant', 'bust', 'cooler'), at(33.6, 10.05, 180, 'carton', 'trashbag', 'locker'),
  // gym
  at(4.2, 13.2, 20, 'vault', 'gymball'), at(6.6, 15.4, 0, 'cone', 'gymball'), at(9, 13.4, -30, 'vault', 'gymball', 'cone'), at(4.6, 17.6, 0, 'cone', 'gymball'), at(7.4, 18.6, 45, 'vault', 'cone'), at(9.8, 16.4, 0, 'cone', 'gymball'), at(4.4, 20.8, 0, 'gymball', 'cone', 'vault'), at(8.6, 21.4, 0, 'gymball', 'cone', 'crates'), at(0.6, 11.2, 45, 'gymball', 'trashcan', 'barrel'), at(2.4, 11.1, 0, 'vault', 'crates'), at(4, 11.1, 0, 'cone', 'trashcan', 'locker'), at(0.6, 22.4, 135, 'gymball', 'barrel', 'trashcan'), at(2.8, 22.35, 180, 'plasticchair', 'crates'), at(5.6, 22.4, 180, 'plasticchair', 'trashcan'),
  at(9.6, 22.3, 180, 'gymball', 'plasticchair'), at(8.6, 11.1, 0, 'locker', 'crates', 'cone'), at(12.55, 11.6, -90, 'locker', 'trashcan', 'extinguisher'), at(12.5, 15.4, -90, 'trashcan', 'cooler', 'plasticchair'), at(11, 19.2, 0, 'cone', 'gymball'),
  // entrance hall
  at(13.5, 11, 45, 'bigclock', 'plant', 'locker'), at(13.5, 15.9, 90, 'plant', 'trashcan', 'armchair'), at(13.5, 13, 90, 'plant', 'bust', 'cooler'), at(18, 11.05, -45, 'bust', 'plant', 'trashcan'), at(18, 15.2, -90, 'plant', 'bust', 'bigclock'), at(13.5, 19.7, 90, 'bigclock', 'plant', 'suitcase'), at(13.5, 22.3, 135, 'plant', 'trashcan', 'chalkboard'), at(18, 18.8, -90, 'armchair', 'plant', 'suitcase'), at(18, 22.3, -135, 'plant', 'trashcan', 'wetfloor'), at(15.75, 20.2, 180, 'greenchair', 'plasticchair'), at(15.75, 13.2, 0, 'wetfloor', 'chalkboard'), at(14.1, 20.9, 60, 'armchair', 'suitcase', 'greenchair'),
  // store room
  at(20.4, 13.5, 180, 'carton', 'barrel', 'crates'), at(21.35, 13.5, 180, 'crates', 'carton', 'trashbag'), at(19, 13.55, 90, 'barrel', 'bucket', 'trashbag'), at(27.5, 11.1, -90, 'barrel', 'carton', 'trashbag'), at(27.5, 12.2, -90, 'carton', 'crates', 'bucket'), at(27.4, 13.5, -90, 'trashbag', 'barrel', 'tvset'), at(23.7, 13.5, 180, 'bucket', 'carton', 'desk'), at(20.1, 11, 0, 'bucket', 'wetfloor', 'extinguisher'), at(19, 10.95, 45, 'trashbag', 'crates', 'suitcase'),
  // canteen: chairs at the long tables
  ...[21.7, 23.1, 25.1, 26.5].flatMap((x) => [at(x, 17.95, 0, 'plasticchair', 'stool', 'chair'), at(x, 19.45, 180, 'plasticchair', 'stool', 'chair'), at(x, 20.55, 0, 'plasticchair', 'stool', 'chair'), at(x, 22.05, 180, 'plasticchair', 'stool', 'chair')]),
  at(19, 19.4, 90, 'cooler', 'trashcan', 'trashbag'), at(27.5, 22.4, -135, 'plant', 'trashcan', 'crates'), at(19, 22.45, 90, 'trashbag', 'trashcan'), at(27.5, 14.6, -90, 'crates', 'barrel', 'trashcan'), at(27.5, 17, -90, 'cooler', 'trashcan', 'plant'), at(19.1, 14.6, 45, 'crates', 'trashbag', 'bucket'), at(24.2, 14.5, 0, 'barrel', 'trashcan', 'crates'), at(21.7, 15.4, 0, 'crates', 'stool', 'bucket'),
  // toilets
  at(28.6, 11.1, 45, 'trashcan', 'bucket', 'wetfloor'), at(29.3, 11.0, 0, 'bucket', 'trashcan'), at(35.55, 12.2, -90, 'trashcan', 'bucket', 'trashbag'), at(33.3, 14.35, 0, 'wetfloor', 'bucket', 'trashcan'), at(32.1, 11.9, 0, 'wetfloor', 'bucket'), at(35.55, 13.4, -90, 'bucket', 'trashbag', 'cooler'), at(28.55, 12.3, 90, 'trashbag', 'wetfloor', 'trashcan'),
  // music room
  at(29.35, 16.6, -90, 'woodstool', 'stool'), at(28.6, 15.4, 45, 'bigclock', 'drum', 'plant'), at(28.6, 18, 90, 'drum', 'suitcase', 'bust'), at(31.2, 17.9, 60, 'chair', 'woodstool', 'plasticchair'), at(30.9, 19.4, 90, 'chair', 'woodstool', 'plasticchair'), at(31.2, 20.9, 110, 'chair', 'woodstool', 'plasticchair'), at(32.7, 17.4, 40, 'chair', 'drum'), at(32.4, 19.4, 90, 'chair', 'drum', 'woodstool'), at(32.7, 21.4, 120, 'chair', 'drum'), at(35.5, 16, -90, 'drum', 'plant', 'bust'), at(35.45, 18.2, -90, 'drum', 'suitcase', 'tvset'), at(35.5, 22.4, -135, 'plant', 'bigclock', 'drum'),
  at(28.6, 22.4, 135, 'suitcase', 'drum', 'trashcan'), at(30.4, 22.4, 180, 'shelf', 'suitcase', 'bust'), at(33.9, 22.4, 180, 'tvset', 'shelf', 'suitcase'), at(35.3, 20.9, -90, 'greenchair', 'woodstool'),
];

export const HIDE_FROM = { x: 15.75, z: 9 } as const;
/** The seekers count here with covered eyes, at the counter of the entrance hall; behind them, between the pillars, the way into the school is free. */
export const SEEK_FROM: readonly (readonly [number, number])[] = [[15.2, 18.35], [16.3, 18.35], [15.2, 17.4], [16.3, 17.4]];

/** The outer walls. */
const EDGE = 0.15;
/** Puts a body of radius `r` back where it can stand; true when it touched something. */
export function settle(p: { x: number; z: number }, r: number): boolean {
  let hit = false;
  for (let turn = 0; turn < 2; turn += 1) {
    let again = false;
    for (const b of SOLID) {
      const nx = p.x < b.x0 ? b.x0 : p.x > b.x1 ? b.x1 : p.x;
      const nz = p.z < b.z0 ? b.z0 : p.z > b.z1 ? b.z1 : p.z;
      const dx = p.x - nx;
      const dz = p.z - nz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      again = true;
      if (d2 > 1e-10) { const d = Math.sqrt(d2); p.x = nx + (dx / d) * r; p.z = nz + (dz / d) * r; continue; }
      // the middle is inside: out by the nearest side
      const out = [p.x - b.x0, b.x1 - p.x, p.z - b.z0, b.z1 - p.z];
      const n = out.indexOf(Math.min(...out));
      if (n === 0) p.x = b.x0 - r; else if (n === 1) p.x = b.x1 + r; else if (n === 2) p.z = b.z0 - r; else p.z = b.z1 + r;
    }
    if (!again) break;
    hit = true;
  }
  const edge = r + EDGE;
  if (p.x < edge) { p.x = edge; hit = true; } else if (p.x > PLACE.w - edge) { p.x = PLACE.w - edge; hit = true; }
  if (p.z < edge) { p.z = edge; hit = true; } else if (p.z > PLACE.h - edge) { p.z = PLACE.h - edge; hit = true; }
  return hit;
}
/** Out of a circle. */
export function away(p: { x: number; z: number }, x: number, z: number, r: number): boolean {
  const dx = p.x - x;
  const dz = p.z - z;
  const d2 = dx * dx + dz * dz;
  if (d2 >= r * r) return false;
  const d = Math.sqrt(d2);
  if (d < 1e-6) { p.x = x + r; return true; }
  p.x = x + (dx / d) * r;
  p.z = z + (dz / d) * r;
  return true;
}
/** The solid boxes near every square metre: a step of the computer's players asks dozens of times whether one can stand somewhere. */
const NEAR = 0.5;
const COLS = Math.ceil(PLACE.w);
const AROUND: readonly (readonly Box[])[] = Array.from({ length: COLS * Math.ceil(PLACE.h) }, (_, i) => {
  const [x, z] = [i % COLS, Math.floor(i / COLS)];
  return SOLID.filter((b) => b.x0 < x + 1 + NEAR && b.x1 > x - NEAR && b.z0 < z + 1 + NEAR && b.z1 > z - NEAR);
});
/** Could a body stand here (furniture and walls only)? */
export function free(x: number, z: number, r: number): boolean {
  if (x < r + EDGE || z < r + EDGE || x > PLACE.w - r - EDGE || z > PLACE.h - r - EDGE) return false;
  const list = r < NEAR ? AROUND[Math.floor(z) * COLS + Math.floor(x)]! : SOLID;
  for (let i = 0; i < list.length; i += 1) {
    const b = list[i]!;
    const dx = x < b.x0 ? b.x0 - x : x > b.x1 ? x - b.x1 : 0;
    const dz = z < b.z0 ? b.z0 - z : z > b.z1 ? z - b.z1 : 0;
    if (dx * dx + dz * dz < r * r) return false;
  }
  return true;
}

/** Does this box lie between the two places? */
function between(b: Box, ax: number, az: number, bx: number, bz: number): boolean {
  // most boxes lie wholly beside the line: that is seen without a division
  if ((ax < b.x0 && bx < b.x0) || (ax > b.x1 && bx > b.x1) || (az < b.z0 && bz < b.z0) || (az > b.z1 && bz > b.z1)) return false;
  const dx = bx - ax;
  const dz = bz - az;
  let t0 = 0;
  let t1 = 1;
  if (Math.abs(dx) < 1e-9) { if (ax < b.x0 || ax > b.x1) return false; } else { const p = (b.x0 - ax) / dx; const q = (b.x1 - ax) / dx; t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q)); }
  if (Math.abs(dz) < 1e-9) { if (az < b.z0 || az > b.z1) return false; } else { const p = (b.z0 - az) / dz; const q = (b.z1 - az) / dz; t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q)); }
  return t0 < t1;
}
/** The edges of the screens one after another (x0, x1, z0, z1): a phone reads them much faster than as objects, and this is asked thousands of times. */
const EDGES = Float64Array.from(SCREENS.flatMap((b) => [b.x0, b.x1, b.z0, b.z1]));
/** What stopped the eye last stops it mostly again: asked first. It changes how long the answer takes, never the answer. */
let stopped = 0;
/** Nothing between two places that stops the eye. Low furniture does not count: one looks over it. */
export function clear(ax: number, az: number, bx: number, bz: number): boolean {
  if (between(SCREENS[stopped]!, ax, az, bx, bz)) return false;
  const [x0, x1] = ax < bx ? [ax, bx] : [bx, ax];
  const [z0, z1] = az < bz ? [az, bz] : [bz, az];
  const e = EDGES;
  for (let i = 0; i < e.length; i += 4) {
    if (x1 < e[i]! || x0 > e[i + 1]! || z1 < e[i + 2]! || z0 > e[i + 3]!) continue;
    if (between(SCREENS[i >> 2]!, ax, az, bx, bz)) { stopped = i >> 2; return false; }
  }
  return true;
}

/** How far one can go from a place in a direction (a unit vector) before one of the boxes, grown by `grow`; at most `far`. */
export function reach(x: number, z: number, dx: number, dz: number, far: number, boxes: readonly Box[], grow: number): number {
  let best = far;
  for (const b of boxes) {
    let t0 = 0;
    let t1 = best;
    if (Math.abs(dx) < 1e-9) { if (x < b.x0 - grow || x > b.x1 + grow) continue; } else { const p = (b.x0 - grow - x) / dx; const q = (b.x1 + grow - x) / dx; t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q)); }
    if (Math.abs(dz) < 1e-9) { if (z < b.z0 - grow || z > b.z1 + grow) continue; } else { const p = (b.z0 - grow - z) / dz; const q = (b.z1 + grow - z) / dz; t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q)); }
    if (t0 < t1) best = t0;
  }
  return best;
}
