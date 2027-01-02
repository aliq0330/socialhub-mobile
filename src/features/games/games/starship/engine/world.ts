import { createWays, type Ways } from '../../../kit/arena/ways.ts';

/**
 * A place of "Gemideki Hain" as the rules see it (metres; x to the right, z towards the viewer): a plan is written down in `ship.ts`, `polar.ts` and
 * `submarine.ts`, everything else (walls, ways, what can be seen) is worked out here. The pictures of the places are built from the same numbers by
 * `tools/games/starship/`.
 */
export const BODY = 0.3;
/** Half the thickness of a wall. */
export const WALL = 0.12;
/** The frame of a door takes this much of the opening on both sides. */
export const FRAME = 0.16;
/** The size of every place: the camera, the map and the picture of the sight are made for it. */
export const SIZE = { w: 36, h: 23 } as const;

export type RoomId =
  | 'garden' | 'reactor' | 'lab' | 'mess' | 'cargo' | 'med' | 'pods' | 'watch' | 'shield' | 'comms' | 'bridge' | 'hall'
  | 'dorm' | 'boiler' | 'garage' | 'icelab' | 'clinic' | 'radio' | 'dome' | 'store' | 'control' | 'canteen' | 'yard'
  | 'ballast' | 'bunks' | 'galley' | 'sonar' | 'helm' | 'engine' | 'battery' | 'torpedo' | 'medbay' | 'airlock' | 'guard' | 'oxygen' | 'tunnel';
export interface Room { id: RoomId; x0: number; z0: number; x1: number; z1: number }
/** A doorway: `across` = the wall runs along x (one walks through it along z). `at` = where the wall is, `from`..`to` = the opening. */
export interface Door { room: RoomId; across: boolean; at: number; from: number; to: number }
export interface Box { x0: number; z0: number; x1: number; z1: number }
export interface Round { x: number; z: number; r: number }
/** Things with corners, by what they are. */
export interface Block extends Box { kind: string }

/** The little jobs of the crew. Every place has the first eight kinds and four of its own. */
export type JobKind = 'wires' | 'code' | 'needle' | 'order' | 'scan' | 'fuel' | 'aim' | 'sort' | 'pairs' | 'pipes' | 'balance' | 'wipe' | 'count' | 'leaks';
export const JOB_KINDS: readonly JobKind[] = ['wires', 'code', 'needle', 'order', 'scan', 'fuel', 'aim', 'sort', 'pairs', 'pipes', 'balance', 'wipe', 'count', 'leaks'];
/** A place where something can be used: `x`, `z` = the panel, `r` = the way it looks (0 = towards +z). */
export interface Spot { room: RoomId; x: number; z: number; r: number }
export interface Job extends Spot { kind: JobKind }
/** Air shafts, only for the traitor; one can crawl between those of the same number. */
export interface Vent { x: number; z: number; net: number }

export interface Plan {
  /** Rooms first, then the corridors. */
  rooms: readonly Room[];
  /** What a number of a room in a message means (at most sixteen). */
  ids: readonly RoomId[];
  /** Corridors and the open: they have no name on the map and nobody can lock them. */
  halls: readonly RoomId[];
  doors: readonly Door[];
  /** The table everybody meets at; the alarm button is in its middle. */
  table: Round;
  rounds: readonly Round[];
  blocks: readonly Block[];
  jobs: readonly Job[];
  /** The light switches, and the two valves that must be held at the same time. */
  light: Spot; valves: readonly [Spot, Spot];
  /** Shows in which room how many people are. */
  monitor: Spot;
  vents: readonly Vent[];
  /** Under the open sky: cold, less to be seen, and feet leave prints in the snow. */
  open?: RoomId;
  /** Compartments that run full of water one after the other, with the doors that shut before. */
  floods?: readonly (Box & { doors: readonly number[] })[];
}

export interface World extends Plan {
  w: number; h: number;
  walls: readonly Box[];
  /** The room of a place, as a number of `ids`; -1 = outside. */
  roomAt(x: number, z: number): number;
  /** Puts a body back where it can stand. `shut` = bits of the doors that are locked. */
  settle(p: { x: number; z: number }, shut: number): void;
  /** Nothing but air between two places? Furniture is lower than the eyes; walls and locked doors are not. */
  clearLine(ax: number, az: number, bx: number, bz: number, shut: number): boolean;
  /** The doors of a room, as bits; none for a corridor. */
  doorsOf(room: number): number;
  /** Seat `i` of `n` at the table: where one stands at a meeting. */
  seatAt(i: number, n: number): { x: number; z: number; r: number };
  standable(x: number, z: number): boolean;
  /** The ways round compartment `flood` (0 = all are dry), for the computer's players and the row of lights on the floor. */
  ways(flood?: number): Ways;
  inOpen(x: number, z: number): boolean;
  inFlood(flood: number, x: number, z: number): boolean;
}

const inBox = (p: { x: number; z: number }, b: Box): void => {
  // nearest point of the box; out along the shortest way
  const nx = p.x < b.x0 ? b.x0 : p.x > b.x1 ? b.x1 : p.x;
  const nz = p.z < b.z0 ? b.z0 : p.z > b.z1 ? b.z1 : p.z;
  const dx = p.x - nx;
  const dz = p.z - nz;
  const d2 = dx * dx + dz * dz;
  if (d2 >= BODY * BODY) return;
  if (d2 > 1e-12) { const k = BODY / Math.sqrt(d2); p.x = nx + dx * k; p.z = nz + dz * k; return; }
  const [l, r, t, u] = [p.x - b.x0, b.x1 - p.x, p.z - b.z0, b.z1 - p.z];
  const m = Math.min(l, r, t, u);
  if (m === l) p.x = b.x0 - BODY; else if (m === r) p.x = b.x1 + BODY; else if (m === t) p.z = b.z0 - BODY; else p.z = b.z1 + BODY;
};

function cuts(b: Box, ax: number, az: number, dx: number, dz: number): boolean {
  let t0 = 0;
  let t1 = 1;
  if (Math.abs(dx) < 1e-9) { if (ax <= b.x0 || ax >= b.x1) return false; } else {
    const a = (b.x0 - ax) / dx;
    const c = (b.x1 - ax) / dx;
    t0 = Math.max(t0, Math.min(a, c));
    t1 = Math.min(t1, Math.max(a, c));
  }
  if (Math.abs(dz) < 1e-9) { if (az <= b.z0 || az >= b.z1) return false; } else {
    const a = (b.z0 - az) / dz;
    const c = (b.z1 - az) / dz;
    t0 = Math.max(t0, Math.min(a, c));
    t1 = Math.min(t1, Math.max(a, c));
  }
  return t0 < t1;
}

export const doorBox = (d: Door): Box => (d.across ? { x0: d.from, z0: d.at - 0.08, x1: d.to, z1: d.at + 0.08 } : { x0: d.at - 0.08, z0: d.from, x1: d.at + 0.08, z1: d.to });
const within = (b: Box, x: number, z: number): boolean => x >= b.x0 && x < b.x1 && z >= b.z0 && z < b.z1;

/** Walls stand between two different rooms and around the whole, except in the doorways. */
function buildWalls(plan: Plan, letter: (x: number, z: number) => number): Box[] {
  const out: Box[] = [];
  const { w, h } = SIZE;
  const opening = (across: boolean, at: number, i: number): boolean => plan.doors.some((d) => d.across === across && d.at === at && i >= d.from && i < d.to);
  for (let z = 0; z <= h; z += 1) {
    let from = -1;
    for (let x = 0; x <= w; x += 1) {
      const wall = x < w && letter(x, z - 1) !== letter(x, z) && !opening(true, z, x);
      if (wall && from < 0) from = x;
      if (!wall && from >= 0) { out.push({ x0: from - WALL, z0: z - WALL, x1: x + WALL, z1: z + WALL }); from = -1; }
    }
  }
  for (let x = 0; x <= w; x += 1) {
    let from = -1;
    for (let z = 0; z <= h; z += 1) {
      const wall = z < h && letter(x - 1, z) !== letter(x, z) && !opening(false, x, z);
      if (wall && from < 0) from = z;
      if (!wall && from >= 0) { out.push({ x0: x - WALL, z0: from - WALL, x1: x + WALL, z1: z + WALL }); from = -1; }
    }
  }
  return out;
}

export function worldOf(plan: Plan): World {
  const { rooms, ids, doors, rounds, blocks, table } = plan;
  // a number a square metre: asked many times in every step
  const squares = new Int8Array(SIZE.w * SIZE.h).fill(-1);
  for (const r of [...rooms].reverse()) for (let z = r.z0; z < r.z1; z += 1) for (let x = r.x0; x < r.x1; x += 1) squares[z * SIZE.w + x] = ids.indexOf(r.id);
  const roomAt = (x: number, z: number): number => (x < 0 || z < 0 || x >= SIZE.w || z >= SIZE.h ? -1 : squares[Math.floor(z) * SIZE.w + Math.floor(x)]!);
  const walls = buildWalls(plan, (x, z) => roomAt(x + 0.5, z + 0.5));
  const boxes = doors.map(doorBox);
  const open = plan.open ? ids.indexOf(plan.open) : -2;
  const floods = plan.floods ?? [];
  const standable = (x: number, z: number): boolean => {
    if (roomAt(x, z) < 0) return false;
    const near = (b: Box) => {
      const dx = x < b.x0 ? b.x0 - x : x > b.x1 ? x - b.x1 : 0;
      const dz = z < b.z0 ? b.z0 - z : z > b.z1 ? z - b.z1 : 0;
      return dx * dx + dz * dz < (BODY - 0.02) * (BODY - 0.02);
    };
    return !walls.some(near) && !blocks.some(near) && !rounds.some((c) => (x - c.x) * (x - c.x) + (z - c.z) * (z - c.z) < (c.r + BODY - 0.02) * (c.r + BODY - 0.02));
  };
  const ways: Ways[] = [];
  return {
    ...plan, ...SIZE, walls, roomAt, standable,
    settle(p, shut) {
      for (let turn = 0; turn < 2; turn += 1) {
        for (const c of rounds) {
          const dx = p.x - c.x;
          const dz = p.z - c.z;
          const min = c.r + BODY;
          const d2 = dx * dx + dz * dz;
          if (d2 >= min * min) continue;
          if (d2 < 1e-12) { p.x = c.x + min; continue; }
          const k = min / Math.sqrt(d2);
          p.x = c.x + dx * k;
          p.z = c.z + dz * k;
        }
        for (const b of blocks) inBox(p, b);
        for (const b of walls) inBox(p, b);
        if (shut) for (let i = 0; i < boxes.length; i += 1) if (shut & (1 << i)) inBox(p, boxes[i]!);
      }
    },
    clearLine(ax, az, bx, bz, shut) {
      const dx = bx - ax;
      const dz = bz - az;
      for (const w of walls) if (cuts(w, ax, az, dx, dz)) return false;
      if (shut) for (let i = 0; i < boxes.length; i += 1) if (shut & (1 << i) && cuts(boxes[i]!, ax, az, dx, dz)) return false;
      return true;
    },
    doorsOf: (room) => (plan.halls.includes(ids[room]!) ? 0 : doors.reduce((n, d, i) => (d.room === ids[room] ? n | (1 << i) : n), 0)),
    seatAt(i, n) {
      const a = (i / n) * 6.283185307179586;
      // sin and cos of `kit/physics/num.ts` are not needed: these are not part of the running simulation
      const [sx, sz] = [Math.sin(a), Math.cos(a)];
      return { x: Math.round((table.x + sx * 2.15) * 1000) / 1000, z: Math.round((table.z + sz * 2.15) * 1000) / 1000, r: Math.round((a > 3.141592653589793 ? a - 3.141592653589793 : a + 3.141592653589793) * 1000) / 1000 };
    },
    ways(flood = 0) {
      const f = floods[flood - 1];
      const n = f ? flood : 0;
      return (ways[n] ??= createWays({ ...SIZE, cell: 0.5, standable: f ? (x, z) => !within(f, x, z) && standable(x, z) : standable }));
    },
    inOpen: (x, z) => roomAt(x, z) === open,
    inFlood: (flood, x, z) => { const f = floods[flood - 1]; return f !== undefined && within(f, x, z); },
  };
}

/** Points on the way to a goal, `gap` metres apart: the row of lights on the floor that shows a player where the next job is. */
export function trail(ways: Ways, x: number, z: number, gx: number, gz: number, most: number, gap = 0.7): [number, number][] {
  const out: [number, number][] = [];
  let [px, pz] = [x, z];
  for (let n = 0; n < most; n += 1) {
    const d = ways.to(px, pz, gx, gz);
    if (!d) break;
    px += d[0] * gap;
    pz += d[1] * gap;
    out.push([px, pz]);
  }
  return out;
}
/** The ways to every job and repair (a step at a time, behind the loading screen). */
export const warmWays = (w: World): Generator<void> => w.ways().warm([...w.jobs, w.light, ...w.valves]);
