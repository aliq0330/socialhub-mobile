import { clamp, length } from '../../../kit/physics/num.ts';

/**
 * The neighbourhood of Hırsız Polis in metres: x to the east, z to the south, y up. The only place where its measures are written:
 * `tools/games/copsrobbers/town.py` reads them from here (`tools/games/copsrobbers/measures.mjs`) and builds the houses around them.
 */
export const BODY = 0.34;
/** So much higher than the feet somebody still steps up (and pulls themselves over the edge of a roof). */
export const STEP = 0.46;
export const EDGE = { x: 28, z: 18.4 } as const;
export const ROOF = 6.4;
export const LOW_ROOF = 3.4;
const NEVER = 99;

/** The eight houses inside. `top` = the height one can stand on; null = a tiled roof nobody climbs. */
export interface House { id: string; x0: number; z0: number; x1: number; z1: number; top: number | null; /** Openings in the low wall of a flat roof: side, from, to. */ gaps: readonly (readonly ['N' | 'S' | 'E' | 'W', number, number])[] }
export const HOUSES: readonly House[] = [
  { id: 'bakkal', x0: -21, z0: -13.5, x1: -14.2, z1: -6.5, top: null, gaps: [] },
  { id: 'kuyumcu', x0: -11.8, z0: -13.5, x1: -6, z1: -6.5, top: ROOF, gaps: [['E', -9.6, -8.1], ['S', -10.4, -8.6]] },
  { id: 'kahve', x0: 6, z0: -13.5, x1: 12.4, z1: -6.5, top: ROOF, gaps: [['N', 6.1, 7.6], ['S', 8.4, 10.2]] },
  { id: 'banka', x0: 14.8, z0: -13.5, x1: 21.6, z1: -6.5, top: null, gaps: [] },
  { id: 'ev', x0: -21, z0: 6.5, x1: -13.6, z1: 13.5, top: ROOF, gaps: [['W', 7.0, 8.5], ['E', 9.0, 11.2]] },
  { id: 'firin', x0: -11.2, z0: 6.5, x1: -6, z1: 13.5, top: ROOF, gaps: [['W', 9.0, 11.2], ['E', 9.4, 11.0]] },
  { id: 'berber', x0: 6, z0: 6.5, x1: 12.2, z1: 13.5, top: LOW_ROOF, gaps: [['S', 7.2, 8.7], ['W', 8.6, 10.4]] },
  { id: 'konak', x0: 14.6, z0: 6.5, x1: 21.6, z1: 13.5, top: null, gaps: [] },
];
/** Low walls around the flat roofs. */
export const PARAPET = { high: 0.55, thick: 0.2 } as const;

/** Stairs: a rectangle that climbs from 0 to `high` towards `to`. */
export interface Stairs { x0: number; z0: number; x1: number; z1: number; high: number; to: 'N' | 'S' | 'E' | 'W' }
export const STAIRS: readonly Stairs[] = [
  { x0: -6, z0: -15.4, x1: -4.7, z1: -8.1, high: ROOF, to: 'S' },
  { x0: 6.1, z0: -14.8, x1: 13.4, z1: -13.5, high: ROOF, to: 'W' },
  { x0: -22.3, z0: 7.0, x1: -21, z1: 14.3, high: ROOF, to: 'N' },
  { x0: 7.2, z0: 13.5, x1: 11.6, z1: 14.8, high: LOW_ROOF, to: 'W' },
];
/** The upper end of every flight is a level landing this long. */
export const LANDING = 1.3;

export interface Block { x0: number; z0: number; x1: number; z1: number; top: number; kind: string }
export interface Round { x: number; z: number; r: number; top: number; kind: string }
/** Things that stand in the streets. What is no higher than a jump can be run over. */
export const BLOCKS: readonly Block[] = [
  { kind: 'fountain', x0: -1.4, z0: -3.75, x1: 1.4, z1: -2.65, top: NEVER },
  { kind: 'basin', x0: -1.05, z0: -2.65, x1: 1.05, z1: -1.95, top: 0.6 },
  { kind: 'stall', x0: -4.15, z0: 7.9, x1: -2.65, z1: 10.5, top: 0.86 },
  { kind: 'stall', x0: 2.65, z0: 7.1, x1: 4.15, z1: 9.7, top: 0.86 },
  { kind: 'stall', x0: -4.15, z0: 11.7, x1: -2.65, z1: 14.3, top: 0.86 },
  { kind: 'stall', x0: 2.65, z0: 11.1, x1: 4.15, z1: 13.7, top: 0.86 },
  { kind: 'car', x0: -24.7, z0: -12.3, x1: -22.9, z1: -7.9, top: 1.3 },
  { kind: 'car', x0: 7.9, z0: 3.3, x1: 12.3, z1: 5.1, top: 1.3 },
  { kind: 'crates', x0: -13.4, z0: -6.4, x1: -12.4, z1: -5.4, top: 0.95 },
  { kind: 'crates', x0: 13.0, z0: 5.4, x1: 14.0, z1: 6.4, top: 0.95 },
  { kind: 'crates', x0: 23.2, z0: -15.2, x1: 24.4, z1: -14.0, top: 0.95 },
  { kind: 'crates', x0: -27.9, z0: -6.9, x1: -26.7, z1: -5.7, top: 0.95 },
  { kind: 'bench', x0: -4.9, z0: -5.5, x1: -4.4, z1: -3.7, top: 0.5 },
  { kind: 'bench', x0: 4.2, z0: -5.0, x1: 4.7, z1: -3.2, top: 0.5 },
  { kind: 'planter', x0: -20.6, z0: -6.4, x1: -19.4, z1: -5.9, top: 0.62 },
  { kind: 'planter', x0: 15.0, z0: -6.4, x1: 16.2, z1: -5.9, top: 0.62 },
  { kind: 'planter', x0: 20.3, z0: 5.9, x1: 21.5, z1: 6.4, top: 0.62 },
  { kind: 'planter', x0: -10.9, z0: 5.9, x1: -9.7, z1: 6.4, top: 0.62 },
  { kind: 'planter', x0: -19.6, z0: 5.9, x1: -18.4, z1: 6.4, top: 0.62 },
];
export const ROUNDS: readonly Round[] = [
  { kind: 'planterbed', x: 0, z: -10.5, r: 1.8, top: 0.5 },
  { kind: 'trunk', x: 0, z: -10.5, r: 0.42, top: NEVER },
  { kind: 'table', x: 4.1, z: -8.6, r: 0.55, top: 0.8 },
  { kind: 'table', x: 4.1, z: -11.6, r: 0.55, top: 0.8 },
  { kind: 'lamp', x: -20.4, z: -4.6, r: 0.16, top: NEVER },
  { kind: 'lamp', x: -7, z: 4.6, r: 0.16, top: NEVER },
  { kind: 'lamp', x: 6.8, z: -4.6, r: 0.16, top: NEVER },
  { kind: 'lamp', x: 14.3, z: 4.6, r: 0.16, top: NEVER },
  { kind: 'lamp', x: -5.2, z: 14.9, r: 0.16, top: NEVER },
  { kind: 'lamp', x: 25.4, z: -10.6, r: 0.16, top: NEVER },
  { kind: 'lamp', x: -24.6, z: 6.4, r: 0.16, top: NEVER },
  { kind: 'lamp', x: 24.6, z: 11.6, r: 0.16, top: NEVER },
  { kind: 'can', x: 26.9, z: 10.4, r: 0.32, top: 0.75 },
  { kind: 'can', x: -13, z: 14.2, r: 0.32, top: 0.75 },
  { kind: 'barrel', x: -27.3, z: 6.6, r: 0.38, top: 0.95 },
  { kind: 'barrel', x: 5.4, z: 15.3, r: 0.38, top: 0.95 },
  { kind: 'tank', x: -7.1, z: -12.5, r: 0.62, top: NEVER },
  { kind: 'tank', x: -20, z: 12.5, r: 0.62, top: NEVER },
  { kind: 'tank', x: 11.2, z: 7.5, r: 0.62, top: NEVER },
];

/** Pavements: a kerb higher than the road. */
export const KERB = 0.12;
export const PAVE: readonly (readonly [x0: number, z0: number, x1: number, z1: number])[] = [[-22.6, -15.6, -4.6, -5.2], [4.9, -15.0, 22.8, -5.2], [-22.6, 5.2, -4.8, 14.6], [5.1, 5.2, 22.8, 15.0], [-40, -30, 40, -17.4], [-40, 17.4, 40, 30], [26.9, -18, 40, 18], [-40, -18, -26.9, -4.2], [-40, 4.8, -26.9, 18]];
const street = (x: number, z: number): number => (PAVE.some(([a, b, c, d]) => x > a && x < c && z > b && z < d) ? KERB : 0);

/** Where thieves set out: the old depot behind the west street. Safe there for a few seconds only (`TIME.hide`). */
export const DEN = { x: -28, z: 0.3, half: 2.7, deep: 5.4, r: 4.4 } as const;
/** The police station and the cage beside it. */
export const JAIL = { x0: 28.55, z0: 2.75, x1: 32.4, z1: 8.05 } as const;
export const JAIL_DOOR = { x: 26.7, z: 5.4, r: 1.7 } as const;
/** Everybody has room behind the back for the camera. */
export const START = {
  thieves: [[-24.2, -1.8], [-23.4, 0.2], [-24.2, 2.2], [-25.2, 0.2]],
  cops: [[22.8, -3.2], [21.9, -1.3], [22.8, 0.7], [21.9, 2.6]],
} as const satisfies Record<string, readonly (readonly [number, number])[]>;

/** Where there is something to take: the middle of the circle, how much, seconds one has to stand there. */
export interface Place { id: 'kuyumcu' | 'bakkal' | 'banka' | 'konak' | 'pazar'; x: number; z: number; worth: number; secs: number }
export const PLACES: readonly Place[] = [
  { id: 'kuyumcu', x: -8.9, z: -5.3, worth: 1, secs: 2 },
  { id: 'bakkal', x: -17.2, z: -5.3, worth: 1, secs: 2 },
  { id: 'banka', x: 18.2, z: -5.3, worth: 2, secs: 2.6 },
  { id: 'konak', x: 18.1, z: 5.3, worth: 2, secs: 2.6 },
  { id: 'pazar', x: 0, z: 11, worth: 1, secs: 2 },
];
export const PLACE_R = 1.35;
/** Where the big jewel appears. */
export const GEM = { x: 0, z: -6.6 } as const;
/** Bottles that give wind to the legs: two of them on the roofs. */
export const FIZZ: readonly (readonly [x: number, z: number, y: number])[] = [[-9, 16.2, 0], [9.6, -16.6, 0], [-9.2, -10.6, ROOF], [-17.4, 10.2, ROOF]];
/** The old drain: in at one end, out at the other. */
export const HOLES: readonly (readonly [number, number])[] = [[-13, -10.2], [13.4, 10.2]];

/** Wires to slide along, from high to low; `a` is held standing on the roof, `b` is where the feet come down. */
export interface Wire { a: readonly [x: number, z: number, y: number]; b: readonly [x: number, z: number, y: number] }
export const WIRES: readonly Wire[] = [
  { a: [-9.5, -7.1, ROOF], b: [-8.6, 7.6, ROOF] },
  { a: [-6.7, -7.6, ROOF], b: [7.2, -7.6, ROOF] },
  { a: [9.3, -7.1, ROOF], b: [9.3, 7.8, LOW_ROOF] },
];
/** So high over the feet hangs the wire at its beginning and at its end. */
export const WIRE_UP = { a: 1.15, b: 0.75 } as const;

/* ------------------------------------------------ what can be hit and stood on */
interface Solid { x0: number; z0: number; x1: number; z1: number; r: number; top: number; stairs: Stairs | null; from: number }
const box = (x0: number, z0: number, x1: number, z1: number, top: number, from = -1, stairs: Stairs | null = null): Solid => ({ x0, z0, x1, z1, r: 0, top, stairs, from });
/** The parapet of a flat roof in pieces, without its openings. */
export function parapets(h: House): [x0: number, z0: number, x1: number, z1: number][] {
  const out: [number, number, number, number][] = [];
  const t = PARAPET.thick;
  for (const side of ['N', 'S', 'E', 'W'] as const) {
    const along = side === 'N' || side === 'S';
    const [lo, hi] = along ? [h.x0, h.x1] : [h.z0, h.z1];
    let at = lo;
    for (const [, a, b] of [...h.gaps.filter((g) => g[0] === side).sort((p, q) => p[1] - q[1]), [side, hi, hi] as const]) {
      if (a - at > 0.05) out.push(side === 'N' ? [at, h.z0, a, h.z0 + t] : side === 'S' ? [at, h.z1 - t, a, h.z1] : side === 'E' ? [h.x1 - t, at, h.x1, a] : [h.x0, at, h.x0 + t, a]);
      at = b;
    }
  }
  return out;
}
const SOLIDS: readonly Solid[] = [
  ...HOUSES.map((h) => box(h.x0, h.z0, h.x1, h.z1, h.top ?? NEVER)),
  ...HOUSES.flatMap((h) => (h.top === null ? [] : parapets(h).map(([a, b, c, d]) => box(a, b, c, d, h.top! + PARAPET.high, h.top! - 0.1)))),
  ...STAIRS.map((s) => box(s.x0, s.z0, s.x1, s.z1, s.high, -1, s)),
  ...BLOCKS.map((b) => box(b.x0, b.z0, b.x1, b.z1, b.top)),
  // what is round is a point with a radius; tanks stand on the roofs
  ...ROUNDS.map((c): Solid => ({ x0: c.x, z0: c.z, x1: c.x, z1: c.z, r: c.r, top: c.top, stairs: null, from: c.kind === 'tank' ? 3 : -1 })),
];
/** Solids by squares of 2 m, so that a step looks at a handful. */
const CELL = 2;
const COLS = 32;
const ROWS = 22;
const NEAR: Solid[][] = Array.from({ length: COLS * ROWS }, (_, i) => {
  const [x, z] = [(i % COLS) * CELL - 32, Math.floor(i / COLS) * CELL - 22];
  return SOLIDS.filter((s) => s.x1 + s.r > x - 0.6 && s.x0 - s.r < x + CELL + 0.6 && s.z1 + s.r > z - 0.6 && s.z0 - s.r < z + CELL + 0.6);
});
const NOTHING: Solid[] = [];
const around = (x: number, z: number): readonly Solid[] => {
  const [c, r] = [Math.floor((x + 32) / CELL), Math.floor((z + 22) / CELL)];
  return c < 0 || r < 0 || c >= COLS || r >= ROWS ? NOTHING : NEAR[r * COLS + c]!;
};
const climb = (s: Stairs, x: number, z: number): number => {
  const long = (s.to === 'E' || s.to === 'W' ? s.x1 - s.x0 : s.z1 - s.z0) - LANDING;
  const t = s.to === 'E' ? x - s.x0 : s.to === 'W' ? s.x1 - x : s.to === 'S' ? z - s.z0 : s.z1 - z;
  return clamp(t / long, 0, 1) * s.high;
};
const topAt = (s: Solid, x: number, z: number): number => (s.stairs ? climb(s.stairs, x, z) : s.top);

/** What the feet stand on at a place, for somebody whose feet are at `y`. A foot may stand a little over an edge. */
export function floorAt(x: number, z: number, y: number): number {
  let best = street(x, z);
  for (const s of around(x, z)) {
    const [cx, cz] = [clamp(x, s.x0, s.x1), clamp(z, s.z0, s.z1)];
    const reach = s.r + 0.14;
    if ((x - cx) ** 2 + (z - cz) ** 2 > reach * reach) continue;
    const t = topAt(s, cx, cz);
    if (t <= y + STEP && t > best) best = t;
  }
  return best;
}
/** Pushes a body out of everything higher than a step. Returns true when it touched something. */
export function settle(p: { x: number; z: number; y: number }, r: number = BODY): boolean {
  let hit = false;
  for (let n = 0; n < 2; n += 1) {
    let moved = false;
    for (const s of around(p.x, p.z)) {
      if (p.y < s.from) continue;
      const [cx, cz] = [clamp(p.x, s.x0, s.x1), clamp(p.z, s.z0, s.z1)];
      const reach = r + s.r;
      const [dx, dz] = [p.x - cx, p.z - cz];
      const d2 = dx * dx + dz * dz;
      if (d2 >= reach * reach || topAt(s, cx, cz) <= p.y + STEP) continue;
      if (d2 > 1e-9) { const d = Math.sqrt(d2); p.x = cx + (dx / d) * reach; p.z = cz + (dz / d) * reach; } else {
        // right inside: out by the nearest side
        const [w, e, u, v] = [p.x - s.x0, s.x1 - p.x, p.z - s.z0, s.z1 - p.z];
        const m = Math.min(w, e, u, v);
        if (m === w) p.x = s.x0 - reach; else if (m === e) p.x = s.x1 + reach; else if (m === u) p.z = s.z0 - reach; else p.z = s.z1 + reach;
      }
      moved = true; hit = true;
    }
    if (!moved) break;
  }
  return hit;
}
/** Is a body with its feet at `y` free there? */
export function free(x: number, z: number, y: number, r: number = BODY): boolean {
  if (Math.abs(x) > EDGE.x - r || Math.abs(z) > EDGE.z - r) return false;
  return !around(x, z).some((s) => { if (y < s.from) return false; const [cx, cz] = [clamp(x, s.x0, s.x1), clamp(z, s.z0, s.z1)]; return length(x - cx, z - cz) < r + s.r && topAt(s, cx, cz) > y + STEP; });
}
/** The street ends at the houses around it; the depot is open to those who may go in. */
/** Within the walls; `depot` = people can go into the depot, gold does not roll there. */
export function keepIn(p: { x: number; z: number; y: number }, depot: boolean, r: number = BODY): void {
  p.z = clamp(p.z, -EDGE.z + r, EDGE.z - r);
  p.x = Math.min(p.x, EDGE.x - r);
  if (p.x < -EDGE.x + r) {
    const inside = Math.abs(p.z - DEN.z) < DEN.half - r;
    if (depot && (inside || p.x < -EDGE.x - 0.2)) {
      p.x = Math.max(p.x, -EDGE.x - DEN.deep);
      p.z = clamp(p.z, DEN.z - (p.x < -EDGE.x - 0.4 ? 4 : DEN.half - r), DEN.z + (p.x < -EDGE.x - 0.4 ? 4 : DEN.half - r));
    } else p.x = -EDGE.x + r;
  }
}
export const inDen = (x: number, z: number): boolean => length(x - DEN.x, z - DEN.z) < DEN.r || x < DEN.x;

/** Does nothing high stand between two places? Between two roofs only what is higher than they are. */
export function clear(ax: number, az: number, ay: number, bx: number, bz: number, by: number): boolean {
  const low = Math.min(ay, by) + 1.5;
  const [dx, dz] = [bx - ax, bz - az];
  for (let i = 0; i < HOUSES.length; i += 1) {
    const h = HOUSES[i]!;
    // most houses stand wholly beside the line: that is seen without a division
    if ((h.top ?? NEVER) < low || (ax < h.x0 && bx < h.x0) || (ax > h.x1 && bx > h.x1) || (az < h.z0 && bz < h.z0) || (az > h.z1 && bz > h.z1)) continue;
    let t0 = 0;
    let t1 = 1;
    if (Math.abs(dx) >= 1e-9) { const a = (h.x0 - ax) / dx; const b = (h.x1 - ax) / dx; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b)); } else if (ax < h.x0 || ax > h.x1) continue;
    if (Math.abs(dz) >= 1e-9) { const a = (h.z0 - az) / dz; const b = (h.z1 - az) / dz; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b)); } else if (az < h.z0 || az > h.z1) continue;
    if (t0 < t1) return false;
  }
  return true;
}
/** How far from a place in a direction until a house stands there, for the camera. `y` = its height. */
export function reach(x: number, z: number, y: number, dx: number, dz: number, far: number, wide = 0.25): number {
  let best = far;
  for (const h of [...HOUSES, FOUNTAIN]) {
    if ((h.top ?? NEVER) < y - 0.2) continue;
    let [t0, t1] = [0, best];
    for (const [o, d, lo, hi] of [[x, dx, h.x0 - wide, h.x1 + wide], [z, dz, h.z0 - wide, h.z1 + wide]] as const) {
      if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) { t0 = 1e9; break; } continue; }
      const [a, b] = [(lo - o) / d, (hi - o) / d];
      t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b));
    }
    if (t0 < t1 && t0 < best) best = t0;
  }
  if (dz > 1e-9) best = Math.min(best, (EDGE.z - wide - z) / dz); else if (dz < -1e-9) best = Math.min(best, (-EDGE.z + wide - z) / dz);
  if (dx > 1e-9) best = Math.min(best, (EDGE.x - wide - x) / dx); else if (dx < -1e-9 && x > -EDGE.x) best = Math.min(best, (-EDGE.x + wide - x) / dx);
  return Math.max(0, best);
}
const FOUNTAIN: House = { id: 'cesme', x0: -1.4, z0: -3.75, x1: 1.4, z1: -2.65, top: 3.4, gaps: [] };

/** Could a camera be there? Awnings of the market and flights of stairs are in the way of nobody's feet, but of the picture. */
export function blocked(x: number, y: number, z: number): boolean {
  for (const b of BLOCKS) if (b.kind === 'stall' && y < 3.45 && x > b.x0 - 0.75 && x < b.x1 + 0.75 && z > b.z0 - 0.45 && z < b.z1 + 0.45) return true;
  for (const s of STAIRS) if (x > s.x0 - 0.2 && x < s.x1 + 0.2 && z > s.z0 - 0.2 && z < s.z1 + 0.2 && y < climb(s, x, z) + 0.35) return true;
  return false;
}
