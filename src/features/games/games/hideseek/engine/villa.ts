/**
 * The villa of Saklambaç as the rules see it (metres; x to the right, z towards the viewer; house in the back left, garden around it). The picture
 * of the same villa is built from these numbers by `tools/games/hideseek/villa.py`.
 */
export const PLACE = { w: 28, h: 22 } as const;
export const HOUSE = { x: 21, z: 14 } as const;
export const BODY = 0.27;
export const WALL = { inner: 0.14, outer: 0.24, height: 1.5 } as const;

export interface Room { id: string; x0: number; z0: number; x1: number; z1: number }
export const ROOMS: readonly Room[] = [
  { id: 'kitchen', x0: 0, z0: 0, x1: 6.5, z1: 6 }, { id: 'bath', x0: 6.5, z0: 0, x1: 10.5, z1: 6 }, { id: 'bedroom', x0: 10.5, z0: 0, x1: 16.5, z1: 6 }, { id: 'kids', x0: 16.5, z0: 0, x1: 21, z1: 6 },
  { id: 'dining', x0: 0, z0: 6, x1: 7, z1: 14 }, { id: 'living', x0: 7, z0: 6, x1: 15, z1: 14 }, { id: 'garage', x0: 15, z0: 6, x1: 21, z1: 14 },
];
export const roomAt = (x: number, z: number): string => ROOMS.find((r) => x >= r.x0 && x < r.x1 && z >= r.z0 && z < r.z1)?.id ?? 'garden';

/** A wall along x (`across`) or z, with its openings. `at` is the other coordinate. */
export interface WallLine { across: boolean; at: number; from: number; to: number; outer: boolean; open: readonly (readonly [number, number])[]; /** Windows: from, to. */ glass?: readonly (readonly [number, number])[] }
export const LINES: readonly WallLine[] = [
  { across: true, at: 0, from: 0, to: 21, outer: true, open: [], glass: [[7.0, 8.0], [17.4, 18.8]] },
  { across: true, at: 14, from: 0, to: 21, outer: true, open: [[2.6, 4.4], [9, 13], [17.2, 18.6]], glass: [[5.0, 6.4]] },
  { across: false, at: 0, from: 0, to: 14, outer: true, open: [], glass: [[2.4, 4.4], [7.4, 9.0], [11.2, 12.8]] },
  { across: false, at: 21, from: 0, to: 14, outer: true, open: [[2.4, 3.8], [10.6, 13.4]], glass: [[4.4, 5.6]] },
  { across: true, at: 6, from: 0, to: 21, outer: false, open: [[2.4, 4.2], [8, 9.3], [12, 13.4], [18.2, 19.6]] },
  { across: false, at: 6.5, from: 0, to: 6, outer: false, open: [[3.6, 4.9]] },
  { across: false, at: 10.5, from: 0, to: 6, outer: false, open: [[3.6, 4.9]] },
  { across: false, at: 16.5, from: 0, to: 6, outer: false, open: [[3.6, 4.9]] },
  { across: false, at: 7, from: 6, to: 14, outer: false, open: [[8.4, 11.2]] },
  { across: false, at: 15, from: 6, to: 14, outer: false, open: [[11.4, 12.8]] },
];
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

/** Furniture that never moves: piece of the home builder (`assets/homes/models/`), middle, turn in degrees, its size before turning; `solid: false` = nothing to walk into. */
export interface Fixed { p: string; x: number; z: number; r: number; w: number; d: number; y?: number; solid?: false }
export const FIXED: readonly Fixed[] = [
  // kitchen
  { p: 'kit-pantry', x: 0.45, z: 0.45, r: 0, w: 0.6, d: 0.64 }, { p: 'kit-fridge', x: 1.24, z: 0.5, r: 0, w: 0.92, d: 0.75 }, { p: 'kit-base', x: 2.02, z: 0.45, r: 0, w: 0.6, d: 0.64 },
  { p: 'kit-sink', x: 2.74, z: 0.45, r: 0, w: 0.8, d: 0.65 }, { p: 'kit-drawers', x: 3.56, z: 0.45, r: 0, w: 0.8, d: 0.64 }, { p: 'kit-stove', x: 4.28, z: 0.45, r: 0, w: 0.6, d: 0.66 },
  { p: 'kit-dishwasher', x: 4.9, z: 0.45, r: 0, w: 0.6, d: 0.65 }, { p: 'kit-oven-tall', x: 5.52, z: 0.45, r: 0, w: 0.6, d: 0.67 }, { p: 'kit-hood', x: 4.28, z: 0.38, r: 0, w: 0.9, d: 0.5, y: 1.48, solid: false },
  { p: 'kit-shelf', x: 2.75, z: 0.25, r: 0, w: 1.2, d: 0.24, y: 1.5, solid: false }, { p: 'kit-island', x: 3.3, z: 2.75, r: 0, w: 2.2, d: 1.0 }, { p: 'coffee-machine', x: 2.55, z: 2.75, r: 180, w: 0.3, d: 0.41, y: 0.92, solid: false },
  { p: 'kettle', x: 4.9, z: 0.42, r: 0, w: 0.3, d: 0.17, y: 0.9, solid: false },
  // dining room
  { p: 'dining-long', x: 3.4, z: 10.1, r: 90, w: 2.2, d: 1.0 }, { p: 'sideboard', x: 0.38, z: 10.1, r: 90, w: 1.7, d: 0.47 }, { p: 'bookcase-styled', x: 5.7, z: 6.25, r: 0, w: 1.1, d: 0.32 },
  { p: 'vase-set', x: 3.4, z: 10.1, r: 40, w: 0.38, d: 0.23, y: 0.76, solid: false }, { p: 'candles', x: 0.38, z: 9.6, r: 0, w: 0.28, d: 0.28, y: 0.8, solid: false }, { p: 'art-large', x: 1.2, z: 6.1, r: 0, w: 1.4, d: 0.03, y: 1.2, solid: false },
  // living room
  { p: 'tv-unit', x: 10.65, z: 6.32, r: 0, w: 2.0, d: 0.42 }, { p: 'tv-65', x: 10.65, z: 6.12, r: 0, w: 1.47, d: 0.04, y: 0.85, solid: false }, { p: 'sofa-line-3', x: 10.65, z: 10.2, r: 180, w: 2.57, d: 1.0 },
  { p: 'coffee-round', x: 10.65, z: 8.35, r: 0, w: 1.25, d: 0.95 }, { p: 'shelf-open', x: 14.72, z: 8.2, r: -90, w: 1.2, d: 0.34 }, { p: 'console-slim', x: 14.05, z: 13.68, r: 180, w: 1.3, d: 0.34 }, { p: 'art-trio', x: 7.1, z: 12.6, r: 90, w: 1.66, d: 0.03, y: 1.2, solid: false },
  { p: 'book-stack', x: 10.4, z: 8.3, r: 25, w: 0.31, d: 0.24, y: 0.4, solid: false }, { p: 'lamp-table', x: 14.3, z: 13.68, r: 0, w: 0.32, d: 0.32, y: 0.8, solid: false },
  // bathroom
  { p: 'bathtub', x: 7.55, z: 0.62, r: 0, w: 1.72, d: 0.89 }, { p: 'shower', x: 9.78, z: 0.62, r: 0, w: 1.2, d: 0.95 }, { p: 'vanity', x: 6.85, z: 2.35, r: 90, w: 1.32, d: 0.52, y: 0.28 }, { p: 'mirror-round', x: 6.6, z: 2.35, r: 90, w: 0.85, d: 0.04, y: 1.2, solid: false },
  // bedroom
  { p: 'bed-panel', x: 13.5, z: 1.26, r: 0, w: 2.32, d: 2.21 }, { p: 'dresser', x: 15.4, z: 5.66, r: 180, w: 1.3, d: 0.48 }, { p: 'wardrobe-2', x: 10.92, z: 1.9, r: 90, w: 1.0, d: 0.62 }, { p: 'art-square', x: 15.7, z: 0.14, r: 0, w: 0.8, d: 0.03, y: 1.3, solid: false },
  // children's room
  { p: 'bed-bunk', x: 20.25, z: 1.22, r: 0, w: 1.13, d: 2.13 }, { p: 'toy-shelf', x: 17.5, z: 0.34, r: 0, w: 1.2, d: 0.38 }, { p: 'blocks', x: 18.7, z: 3.0, r: 20, w: 0.22, d: 0.4, solid: false },
  // garage
  { p: 'coupe', x: 17.75, z: 9.0, r: 90, w: 2.0, d: 4.7 }, { p: 'workbench', x: 16.1, z: 13.52, r: 180, w: 1.8, d: 0.65 },
  // garden
  { p: 'hot-tub', x: 26.3, z: 10.4, r: 0, w: 2.1, d: 2.1 }, { p: 'pergola', x: 24.6, z: 16.6, r: 0, w: 4.02, d: 2.98, solid: false }, { p: 'sofa-outdoor', x: 24.6, z: 17.55, r: 180, w: 2.13, d: 0.86 }, { p: 'fire-pit', x: 24.6, z: 15.9, r: 0, w: 1.06, d: 1.06 },
  { p: 'lounger', x: 22.3, z: 5.9, r: 90, w: 0.66, d: 2.02 }, { p: 'swing-chair', x: 19.7, z: 20.2, r: 200, w: 0.95, d: 1.02 },
  ...[2.6, 4.1, 5.6].map((x) => ({ p: 'hedge', x, z: 17.7, r: 0, w: 1.51, d: 0.51 })), ...[12.4, 13.9, 15.4].map((x) => ({ p: 'hedge', x, z: 18.6, r: 0, w: 1.51, d: 0.51 })), ...[16.4, 17.9].map((z) => ({ p: 'hedge', x: 21.2, z, r: 90, w: 1.51, d: 0.51 })),
];
export const POOL: Box = { x0: 23.5, z0: 1.5, x1: 26.9, z1: 7.3 };
export interface Round { x: number; z: number; r: number }
export const TREES: readonly Round[] = [{ x: 1.6, z: 20.3, r: 0.2 }, { x: 9.0, z: 20.0, r: 0.2 }, { x: 18.0, z: 16.2, r: 0.2 }, { x: 27.0, z: 13.4, r: 0.2 }, { x: 22.2, z: 0.9, r: 0.2 }];
const POSTS: readonly Round[] = [-1, 1].flatMap((a) => [-1, 1].map((b) => ({ x: 24.6 + a * 1.9, z: 16.6 + b * 1.38, r: 0.08 })));
export const ROUNDS: readonly Round[] = [...TREES, ...POSTS];

const boxOf = (f: Fixed): Box => { const turned = Math.abs(f.r % 180) === 90; const [w, d] = turned ? [f.d, f.w] : [f.w, f.d]; return { x0: f.x - w / 2, z0: f.z - d / 2, x1: f.x + w / 2, z1: f.z + d / 2 }; };
export const BLOCKS: readonly Box[] = [...FIXED.filter((f) => f.solid !== false).map(boxOf), POOL];
/** Everything square one can walk into. */
const SOLID: readonly Box[] = [...WALLS, ...BLOCKS];

/** Things one can turn into: the model, how wide they are for walking (radius) and how high. The order is the number sent over the line. */
export interface Thing { id: string; r: number; h: number; /** Made by `tools/games/hideseek/things.py` instead of the home builder. */ own?: true; scale?: number }
export const THINGS: readonly Thing[] = [
  { id: 'chair-wood', r: 0.3, h: 0.77 }, { id: 'chair-uph', r: 0.3, h: 0.89 }, { id: 'chair-shell', r: 0.28, h: 0.91 }, { id: 'stool-bar', r: 0.25, h: 0.94 }, { id: 'chair-office', r: 0.33, h: 1.17 },
  { id: 'armchair-tub', r: 0.45, h: 0.79 }, { id: 'pouf-round', r: 0.3, h: 0.41 }, { id: 'side-drum', r: 0.23, h: 0.53 }, { id: 'nightstand', r: 0.25, h: 0.48 }, { id: 'planter-tall', r: 0.21, h: 1.33 },
  { id: 'topiary', r: 0.3, h: 1.72 }, { id: 'vase-tall', r: 0.27, h: 1.47 }, { id: 'lamp-tripod', r: 0.27, h: 1.52 }, { id: 'speaker-floor', r: 0.17, h: 1.04 }, { id: 'toilet', r: 0.32, h: 1.05 },
  { id: 'washer', r: 0.33, h: 0.85 }, { id: 'tool-chest', r: 0.37, h: 0.97 }, { id: 'teepee', r: 0.58, h: 1.67 }, { id: 'lamp-lantern', r: 0.19, h: 0.73, scale: 1.4 }, { id: 'pc-tower', r: 0.2, h: 0.55, scale: 1.2 },
  { id: 'carton', r: 0.31, h: 0.55, own: true }, { id: 'cone', r: 0.21, h: 0.7, own: true }, { id: 'beachball', r: 0.29, h: 0.58, own: true }, { id: 'duck', r: 0.31, h: 0.72, own: true }, { id: 'bin', r: 0.23, h: 0.72, own: true },
  { id: 'gnome', r: 0.19, h: 0.82, own: true }, { id: 'pumpkin', r: 0.3, h: 0.5, own: true }, { id: 'barrel', r: 0.29, h: 0.82, own: true },
];
export const thing = (id: string): number => THINGS.findIndex((t) => t.id === id);

/** Where things may stand, and which ones: a different choice in every round. */
export interface Spot { x: number; z: number; r: number; k: readonly string[] }
const at = (x: number, z: number, r: number, ...k: string[]): Spot => ({ x, z, r, k });
const SEATS = ['chair-wood', 'chair-uph', 'chair-shell'] as const;
const GREEN = ['planter-tall', 'topiary', 'vase-tall'] as const;
export const SPOTS: readonly Spot[] = [
  // kitchen
  at(2.55, 3.6, 180, 'stool-bar'), at(3.3, 3.6, 180, 'stool-bar'), at(4.05, 3.6, 180, 'stool-bar'), at(0.45, 3.0, 90, 'bin', 'planter-tall'), at(0.5, 5.5, 45, 'planter-tall', 'vase-tall', 'barrel'), at(6.05, 1.5, -90, 'bin', 'stool-bar', 'carton'), at(5.9, 5.5, -45, 'carton', 'pumpkin', 'planter-tall'), at(1.3, 5.45, 180, 'carton', 'pumpkin', 'chair-wood'),
  // dining room
  at(2.5, 9.4, 90, ...SEATS), at(2.5, 10.1, 90, ...SEATS), at(2.5, 10.8, 90, ...SEATS), at(4.3, 9.4, -90, ...SEATS), at(4.3, 10.1, -90, ...SEATS), at(4.3, 10.8, -90, ...SEATS), at(3.4, 8.55, 0, ...SEATS), at(3.4, 11.65, 180, ...SEATS),
  at(0.5, 6.6, 45, ...GREEN), at(0.5, 13.4, 135, ...GREEN), at(6.4, 13.4, -135, 'lamp-tripod', 'vase-tall', 'planter-tall'), at(6.45, 7.4, -90, 'side-drum', 'pouf-round', 'planter-tall'), at(0.45, 11.7, 90, 'speaker-floor', 'vase-tall', 'lamp-tripod'), at(1.9, 13.4, 180, 'side-drum', 'chair-uph'),
  // living room
  at(8.3, 8.3, 90, 'armchair-tub', 'pouf-round'), at(13.0, 8.2, -90, 'armchair-tub', 'pouf-round'), at(9.3, 6.5, 0, 'speaker-floor', 'vase-tall', 'planter-tall'), at(12.0, 6.5, 0, 'speaker-floor', 'planter-tall'), at(8.9, 10.2, 180, 'side-drum', 'lamp-tripod'), at(12.45, 10.2, 180, 'side-drum', 'lamp-tripod'),
  at(7.5, 6.6, 45, 'lamp-tripod', ...GREEN), at(14.5, 6.6, -45, 'lamp-tripod', ...GREEN), at(7.5, 13.4, 135, 'planter-tall', 'topiary', 'vase-tall'), at(14.5, 9.6, -90, 'pouf-round', 'side-drum', 'speaker-floor'), at(9.6, 9.2, 0, 'pouf-round'), at(11.8, 9.25, 30, 'pouf-round'), at(14.5, 10.7, -90, 'vase-tall', 'lamp-lantern', 'pouf-round'),
  // bathroom
  at(10.05, 2.0, -90, 'toilet', 'washer'), at(10.05, 2.95, -90, 'washer', 'toilet'), at(7.05, 5.5, 90, 'toilet', 'washer', 'bin'), at(10.0, 5.45, -135, 'planter-tall', 'bin', 'duck'), at(8.6, 1.5, 160, 'duck', 'bin'), at(6.95, 3.3, 90, 'bin', 'pouf-round'),
  // bedroom
  at(12.05, 0.42, 0, 'nightstand', 'side-drum'), at(14.95, 0.42, 0, 'nightstand', 'side-drum'), at(16.05, 1.5, -90, 'lamp-tripod', 'vase-tall', 'planter-tall'), at(11.0, 3.05, 90, 'pouf-round', 'nightstand', 'armchair-tub'), at(13.0, 2.75, 180, 'pouf-round'), at(14.0, 2.75, 180, 'pouf-round'), at(11.0, 5.5, 45, 'vase-tall', 'planter-tall', 'lamp-tripod'), at(14.3, 5.5, 180, 'chair-uph', 'chair-shell'), at(16.0, 3.0, -90, 'chair-uph', 'nightstand'),
  // children's room
  at(17.2, 5.35, 135, 'teepee', 'beachball'), at(20.4, 5.3, -135, 'beachball', 'teepee', 'duck'), at(18.6, 0.5, 0, 'beachball', 'duck', 'nightstand'), at(17.0, 1.4, 90, 'duck', 'beachball', 'pouf-round'), at(19.3, 0.5, 0, 'chair-shell', 'beachball', 'gnome'), at(17.0, 2.6, 90, 'pouf-round', 'duck', 'nightstand'),
  // garage
  at(15.5, 6.6, 45, 'carton', 'tool-chest', 'barrel'), at(16.3, 6.5, 0, 'carton', 'tool-chest'), at(17.1, 6.5, 0, 'tool-chest', 'carton', 'cone'), at(20.5, 6.6, -45, 'barrel', 'carton', 'cone'), at(15.45, 10.3, 90, 'cone', 'barrel', 'bin'), at(17.6, 11.4, 160, 'cone'), at(19.3, 11.3, 180, 'cone', 'carton'), at(18.2, 6.45, 0, 'pc-tower', 'carton', 'speaker-floor'), at(19.4, 13.4, 180, 'carton', 'barrel', 'tool-chest'), at(20.3, 13.55, 200, 'cone', 'carton'),
  // garden: along the house
  at(1.6, 14.75, 0, 'topiary', 'planter-tall', 'lamp-lantern'), at(5.4, 14.75, 0, 'topiary', 'planter-tall', 'gnome'), at(8.3, 14.7, 0, 'topiary', 'lamp-lantern'), at(13.7, 14.7, 0, 'topiary', 'lamp-lantern'), at(16.2, 14.7, 0, 'barrel', 'bin', 'gnome'), at(19.6, 14.7, 0, 'bin', 'barrel', 'cone'),
  // garden: lawn
  at(2.4, 16.9, 20, 'gnome', 'pumpkin', 'lamp-lantern'), at(6.7, 17.8, -30, 'gnome', 'pumpkin', 'topiary'), at(3.4, 19.4, 40, 'chair-wood', 'beachball'), at(5.0, 20.4, 100, 'pumpkin', 'gnome', 'barrel'), at(7.6, 16.4, 0, 'lamp-lantern', 'pumpkin'), at(10.4, 17.0, 0, 'beachball', 'gnome', 'chair-shell'), at(11.4, 20.6, 180, 'topiary', 'gnome', 'barrel'), at(14.0, 20.7, 180, 'pumpkin', 'gnome'), at(16.6, 20.4, 200, 'topiary', 'barrel'), at(17.0, 18.8, 0, 'pumpkin', 'beachball', 'lamp-lantern'), at(12.0, 17.6, 0, 'gnome', 'lamp-lantern'),
  // garden: pool side
  at(22.0, 7.4, 90, 'beachball', 'pouf-round'), at(27.4, 1.0, -135, 'topiary', 'lamp-lantern'), at(23.0, 8.2, 0, 'duck', 'beachball'), at(25.2, 8.3, 0, 'beachball', 'duck', 'lamp-lantern'), at(21.7, 9.6, 90, 'topiary', 'planter-tall'), at(24.2, 11.0, 0, 'pouf-round', 'side-drum', 'lamp-lantern'), at(27.4, 8.4, -90, 'topiary', 'barrel'),
  at(22.0, 14.5, 45, 'barrel', 'lamp-lantern', 'gnome'), at(23.2, 15.5, 90, 'pouf-round', 'pumpkin'), at(26.0, 15.6, -90, 'pouf-round', 'pumpkin'), at(27.4, 18.6, -90, 'topiary', 'lamp-lantern', 'gnome'), at(22.4, 18.6, 45, 'topiary', 'lamp-lantern'),
];

export const HIDE_FROM = { x: 11, z: 12.2 } as const;
/** The seekers count here with covered eyes. */
export const SEEK_FROM: readonly (readonly [number, number])[] = [[23.2, 20.6], [24.2, 20.6], [25.2, 20.6], [26.2, 20.6]];

/** The fence around it all. */
const EDGE = 0.13;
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
    for (const c of ROUNDS) again = away(p, c.x, c.z, c.r + r) || again;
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
/** Could a body stand here (furniture and walls only)? */
export function free(x: number, z: number, r: number): boolean {
  if (x < r + EDGE || z < r + EDGE || x > PLACE.w - r - EDGE || z > PLACE.h - r - EDGE) return false;
  for (const b of SOLID) {
    const dx = x < b.x0 ? b.x0 - x : x > b.x1 ? x - b.x1 : 0;
    const dz = z < b.z0 ? b.z0 - z : z > b.z1 ? z - b.z1 : 0;
    if (dx * dx + dz * dz < r * r) return false;
  }
  return ROUNDS.every((c) => (x - c.x) ** 2 + (z - c.z) ** 2 >= (c.r + r) ** 2);
}

/** No wall between two places. Furniture does not count: one looks over it. */
export function clear(ax: number, az: number, bx: number, bz: number): boolean {
  const dx = bx - ax;
  const dz = bz - az;
  for (const b of WALLS) {
    let t0 = 0;
    let t1 = 1;
    if (Math.abs(dx) < 1e-9) { if (ax < b.x0 || ax > b.x1) continue; } else { const p = (b.x0 - ax) / dx; const q = (b.x1 - ax) / dx; t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q)); }
    if (Math.abs(dz) < 1e-9) { if (az < b.z0 || az > b.z1) continue; } else { const p = (b.z0 - az) / dz; const q = (b.z1 - az) / dz; t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q)); }
    if (t0 < t1) return false;
  }
  return true;
}
