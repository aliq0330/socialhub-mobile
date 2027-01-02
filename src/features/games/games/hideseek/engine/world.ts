import { THINGS } from './things.ts';

/**
 * A place of Hangisi Sahte as the rules see it (metres; x to the right, z towards the viewer): one floor of closed rooms, nearly every room with two ways out.
 * The plans are plain numbers (`school.ts`, `museum.ts`, `toyshop.ts`); the picture of each place is built from the same numbers by `tools/games/hideseek/school.py`.
 */
export const BODY = 0.27;
/** Thickness of the walls, height of the rooms, of the doors and of the wide openings. */
export const WALL = { inner: 0.2, outer: 0.3, height: 3.1, door: 2.25, arch: 2.65 } as const;

export interface Room { id: string; x0: number; z0: number; x1: number; z1: number; /** Higher than the others. */ tall?: number }
/** A wall along x (`across`) or z, with its openings. `at` is the other coordinate. */
export interface WallLine { across: boolean; at: number; from: number; to: number; outer: boolean; open: readonly (readonly [number, number])[]; /** Windows: from, to, sill, top. */ glass?: readonly (readonly [number, number, number, number])[] }
/** What never moves: what it is (the scripts know how it looks), middle, turn in degrees, size before turning. `solid: false` = nothing to walk into; `tall` = nobody looks over it. */
export interface Fixed { p: string; x: number; z: number; r: number; w: number; d: number; h: number; y?: number; solid?: false; tall?: true }
export const fixed = (p: string, x: number, z: number, r: number, w: number, d: number, h: number, more: Pick<Fixed, 'y' | 'solid' | 'tall'> = {}): Fixed => ({ p, x, z, r, w, d, h, ...more });
export const SHOW = { solid: false } as const;
export const TALL = { tall: true } as const;
/** Where things may stand, and which ones: a different choice in every round. */
export interface Spot { x: number; z: number; r: number; k: readonly string[] }
export const spot = (x: number, z: number, r: number, ...k: string[]): Spot => ({ x, z, r, k });
export interface Box { x0: number; z0: number; x1: number; z1: number }

export interface Plan {
  w: number; h: number;
  rooms: readonly Room[]; lines: readonly WallLine[]; fixed: readonly Fixed[]; spots: readonly Spot[];
  /** Where the hiders start, and where the seekers count with covered eyes. */
  hideFrom: { x: number; z: number }; seekFrom: readonly (readonly [number, number])[];
  /** While the others hide, every seeker is shown four rooms as they really are; together the four of them see every one of these twice. */
  tour: readonly string[];
  /** Where the winners dance. */
  stage: { x: number; z: number };
}

/** How high an opening is. */
export const openHeight = (l: WallLine, o: readonly [number, number]): number => (o[1] - o[0] > 3 ? WALL.arch : WALL.door);
const wallsOf = (lines: readonly WallLine[]): Box[] => lines.flatMap((l) => {
  const t = (l.outer ? WALL.outer : WALL.inner) / 2;
  const cuts = [...l.open].sort((a, b) => a[0] - b[0]);
  const parts: [number, number][] = [];
  let a = l.from;
  for (const [p, q] of cuts) { if (p > a) parts.push([a, p]); a = q; }
  if (l.to > a) parts.push([a, l.to]);
  return parts.map(([p, q]) => (l.across ? { x0: p, z0: l.at - t, x1: q, z1: l.at + t } : { x0: l.at - t, z0: p, x1: l.at + t, z1: q }));
});
const boxOf = (q: Fixed): Box => { const turned = Math.abs(q.r % 180) === 90; const [w, d] = turned ? [q.d, q.w] : [q.w, q.d]; return { x0: q.x - w / 2, z0: q.z - d / 2, x1: q.x + w / 2, z1: q.z + d / 2 }; };
/** The outer walls. */
const EDGE = 0.15;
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

/**
 * Places for things along the walls of every room: clear of doors, windows to the floor and furniture, a metre apart. `kinds` = what belongs into a room; `extra` = places of
 * one's own in the middle of it. Always the same, on every phone and on the server.
 */
export function alongWalls(plan: Pick<Plan, 'rooms' | 'lines' | 'fixed'>, kinds: Readonly<Record<string, readonly string[]>>, extra: readonly Spot[] = [], step = 1.12): Spot[] {
  const out = [...extra];
  const taken = plan.fixed.filter((q) => q.solid !== false).map(boxOf);
  const gaps = plan.lines.flatMap((l) => [...l.open, ...(l.glass ?? []).filter((g) => g[2] < 0.3).map((g) => [g[0], g[1]] as const)].map(([a, b]): Box => (l.across ? { x0: a - 0.35, z0: l.at - 1.1, x1: b + 0.35, z1: l.at + 1.1 } : { x0: l.at - 1.1, z0: a - 0.35, x1: l.at + 1.1, z1: b + 0.35 })));
  const near = (b: Box, x: number, z: number, d: number): boolean => x > b.x0 - d && x < b.x1 + d && z > b.z0 - d && z < b.z1 + d;
  let n = 0;
  for (const r of plan.rooms) {
    const list = kinds[r.id] ?? [];
    const edge = 0.64;
    const put = (x: number, z: number, turn: number): void => {
      n += 1;
      if (taken.some((b) => near(b, x, z, 0.46)) || gaps.some((b) => near(b, x, z, 0)) || out.some((q) => Math.abs(q.x - x) + Math.abs(q.z - z) < step * 0.9)) return;
      // three kinds a place; neighbours share none of them where the room has enough
      out.push(spot(Math.round(x * 100) / 100, Math.round(z * 100) / 100, turn, ...[0, 1, 2].map((k) => list[(n * 3 + k * 1) % list.length]!)));
    };
    const [w, h] = [r.x1 - r.x0 - edge * 2, r.z1 - r.z0 - edge * 2];
    const [a, b] = [Math.floor(w / step), Math.floor(h / step)];
    for (let i = 0; i <= a; i += 1) { put(r.x0 + edge + (w * i) / a, r.z0 + edge, 0); put(r.x0 + edge + (w * i) / a, r.z1 - edge, 180); }
    for (let i = 1; i < b; i += 1) { put(r.x0 + edge, r.z0 + edge + (h * i) / b, 90); put(r.x1 - edge, r.z0 + edge + (h * i) / b, -90); }
  }
  return out;
}

/** A plan with everything that is worked out from it once. */
export interface World extends Plan {
  walls: readonly Box[];
  /** Furniture one can walk into. */
  blocks: readonly Box[];
  /** Everything one cannot look through or over. */
  screens: readonly Box[];
  /** What stands higher than a camera behind a shoulder. */
  high: readonly Box[];
  roomAt(x: number, z: number): string;
  ceiling(room: string): number;
  /** Puts a body of radius `r` back where it can stand; true when it touched something. */
  settle(p: { x: number; z: number }, r: number): boolean;
  /** Could a body stand here (furniture and walls only)? */
  free(x: number, z: number, r: number): boolean;
  /** Nothing between two places that stops the eye. Low furniture does not count: one looks over it. */
  clear(ax: number, az: number, bx: number, bz: number): boolean;
  /** The kinds of things that stand about here. */
  kinds: readonly number[];
}
export function worldOf(plan: Plan): World {
  const walls = wallsOf(plan.lines);
  const blocks = plan.fixed.filter((q) => q.solid !== false).map(boxOf);
  const solid = [...walls, ...blocks];
  const screens = [...walls, ...plan.fixed.filter((q) => q.tall).map(boxOf)];
  const high = [...walls, ...plan.fixed.filter((q) => q.solid !== false && q.h > 1.5).map(boxOf)];
  const tall = new Map(plan.rooms.map((r) => [r.id, r.tall ?? WALL.height]));
  /** Puts a body of radius `r` back where it can stand; true when it touched something. */
  function settle(p: { x: number; z: number }, r: number): boolean {
    let hit = false;
    for (let turn = 0; turn < 2; turn += 1) {
      let again = false;
      for (const b of solid) {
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
    if (p.x < edge) { p.x = edge; hit = true; } else if (p.x > plan.w - edge) { p.x = plan.w - edge; hit = true; }
    if (p.z < edge) { p.z = edge; hit = true; } else if (p.z > plan.h - edge) { p.z = plan.h - edge; hit = true; }
    return hit;
  }
  /** Could a body stand here (furniture and walls only)? */
  function free(x: number, z: number, r: number): boolean {
    if (x < r + EDGE || z < r + EDGE || x > plan.w - r - EDGE || z > plan.h - r - EDGE) return false;
    for (const b of solid) {
      const dx = x < b.x0 ? b.x0 - x : x > b.x1 ? x - b.x1 : 0;
      const dz = z < b.z0 ? b.z0 - z : z > b.z1 ? z - b.z1 : 0;
      if (dx * dx + dz * dz < r * r) return false;
    }
    return true;
  }
  /** Nothing between two places that stops the eye. Low furniture does not count: one looks over it. */
  function clear(ax: number, az: number, bx: number, bz: number): boolean {
    const dx = bx - ax;
    const dz = bz - az;
    for (const b of screens) {
      let t0 = 0;
      let t1 = 1;
      if (Math.abs(dx) < 1e-9) { if (ax < b.x0 || ax > b.x1) continue; } else { const p = (b.x0 - ax) / dx; const q = (b.x1 - ax) / dx; t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q)); }
      if (Math.abs(dz) < 1e-9) { if (az < b.z0 || az > b.z1) continue; } else { const p = (b.z0 - az) / dz; const q = (b.z1 - az) / dz; t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q)); }
      if (t0 < t1) return false;
    }
    return true;
  }
  return {
    ...plan, walls, blocks, screens, high, settle, free, clear,
    roomAt: (x, z) => plan.rooms.find((r) => x >= r.x0 && x < r.x1 && z >= r.z0 && z < r.z1)?.id ?? '',
    ceiling: (room) => tall.get(room) ?? WALL.height,
    kinds: THINGS.flatMap((t, i) => (plan.spots.some((p) => p.k.includes(t.id)) ? [i] : [])),
  };
}
