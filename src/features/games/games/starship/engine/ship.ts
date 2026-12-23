/**
 * The ship of "Gemideki Hain" as the rules see it (metres; x towards the bow, z towards the viewer). The picture of the same ship is built from these
 * numbers by `tools/games/starship/ship.py`; a test compares the two.
 */
export const SHIP = { w: 36, h: 23 } as const;
export const BODY = 0.3;
/** Half the thickness of a wall. */
export const WALL = 0.12;

export type RoomId = 'garden' | 'reactor' | 'lab' | 'mess' | 'cargo' | 'med' | 'pods' | 'watch' | 'shield' | 'comms' | 'bridge' | 'hall';
export interface Room { id: RoomId; x0: number; z0: number; x1: number; z1: number }
/** Rooms first, then the corridors, which are all `hall`. */
export const ROOMS: readonly Room[] = [
  { id: 'garden', x0: 4, z0: 2, x1: 11, z1: 7 },
  { id: 'reactor', x0: 1, z0: 7, x1: 7, z1: 17 },
  { id: 'lab', x0: 4, z0: 17, x1: 11, z1: 22 },
  { id: 'mess', x0: 14, z0: 0, x1: 24, z1: 7 },
  { id: 'cargo', x0: 14, z0: 17, x1: 24, z1: 23 },
  { id: 'med', x0: 9, z0: 9, x1: 15, z1: 15 },
  { id: 'pods', x0: 17, z0: 9, x1: 22, z1: 15 },
  { id: 'watch', x0: 24, z0: 9, x1: 28, z1: 15 },
  { id: 'shield', x0: 26, z0: 2, x1: 32, z1: 7 },
  { id: 'comms', x0: 26, z0: 17, x1: 32, z1: 22 },
  { id: 'bridge', x0: 30, z0: 7, x1: 36, z1: 17 },
  { id: 'hall', x0: 7, z0: 7, x1: 30, z1: 9 },
  { id: 'hall', x0: 7, z0: 15, x1: 30, z1: 17 },
  { id: 'hall', x0: 7, z0: 9, x1: 9, z1: 15 },
  { id: 'hall', x0: 15, z0: 9, x1: 17, z1: 15 },
  { id: 'hall', x0: 22, z0: 9, x1: 24, z1: 15 },
  { id: 'hall', x0: 28, z0: 9, x1: 30, z1: 15 },
];
/** What a number of a room in a message means. */
export const ROOM_IDS: readonly RoomId[] = ['garden', 'reactor', 'lab', 'mess', 'cargo', 'med', 'pods', 'watch', 'shield', 'comms', 'bridge', 'hall'];
/** The room of a place, as a number of `ROOM_IDS`; -1 = outside. */
export function roomAt(x: number, z: number): number {
  for (const r of ROOMS) if (x >= r.x0 && x < r.x1 && z >= r.z0 && z < r.z1) return ROOM_IDS.indexOf(r.id);
  return -1;
}

/** A doorway: `across` = the wall runs along x (one walks through it along z). `at` = where the wall is, `from`..`to` = the opening. */
export interface Door { room: RoomId; across: boolean; at: number; from: number; to: number }
export const DOORS: readonly Door[] = [
  { room: 'garden', across: true, at: 7, from: 8, to: 10 },
  { room: 'garden', across: true, at: 7, from: 4, to: 6 },
  { room: 'reactor', across: false, at: 7, from: 7, to: 9 },
  { room: 'reactor', across: false, at: 7, from: 15, to: 17 },
  { room: 'lab', across: true, at: 17, from: 8, to: 10 },
  { room: 'lab', across: true, at: 17, from: 4, to: 6 },
  { room: 'mess', across: true, at: 7, from: 15, to: 17 },
  { room: 'mess', across: true, at: 7, from: 21, to: 23 },
  { room: 'cargo', across: true, at: 17, from: 15, to: 17 },
  { room: 'cargo', across: true, at: 17, from: 21, to: 23 },
  { room: 'med', across: true, at: 9, from: 11, to: 13 },
  { room: 'pods', across: true, at: 15, from: 18, to: 20 },
  { room: 'watch', across: false, at: 24, from: 11, to: 13 },
  { room: 'shield', across: true, at: 7, from: 27, to: 29 },
  { room: 'shield', across: true, at: 7, from: 30, to: 32 },
  { room: 'comms', across: true, at: 17, from: 27, to: 29 },
  { room: 'comms', across: true, at: 17, from: 30, to: 32 },
  { room: 'bridge', across: false, at: 30, from: 7, to: 9 },
  { room: 'bridge', across: false, at: 30, from: 15, to: 17 },
];
/** The frame of a door takes this much of the opening on both sides. */
export const FRAME = 0.16;

export interface Box { x0: number; z0: number; x1: number; z1: number }
export interface Round { x: number; z: number; r: number }

const letter = (x: number, z: number): number => roomAt(x + 0.5, z + 0.5);
/** Walls stand between two different rooms and around the ship, except in the doorways. */
function buildWalls(): Box[] {
  const out: Box[] = [];
  const opening = (across: boolean, at: number, i: number): boolean => DOORS.some((d) => d.across === across && d.at === at && i >= d.from && i < d.to);
  for (let z = 0; z <= SHIP.h; z += 1) {
    let from = -1;
    for (let x = 0; x <= SHIP.w; x += 1) {
      const wall = x < SHIP.w && letter(x, z - 1) !== letter(x, z) && !opening(true, z, x);
      if (wall && from < 0) from = x;
      if (!wall && from >= 0) { out.push({ x0: from - WALL, z0: z - WALL, x1: x + WALL, z1: z + WALL }); from = -1; }
    }
  }
  for (let x = 0; x <= SHIP.w; x += 1) {
    let from = -1;
    for (let z = 0; z <= SHIP.h; z += 1) {
      const wall = z < SHIP.h && letter(x - 1, z) !== letter(x, z) && !opening(false, x, z);
      if (wall && from < 0) from = z;
      if (!wall && from >= 0) { out.push({ x0: x - WALL, z0: from - WALL, x1: x + WALL, z1: z + WALL }); from = -1; }
    }
  }
  return out;
}
export const WALLS: readonly Box[] = buildWalls();
export const doorBox = (d: Door): Box => (d.across ? { x0: d.from, z0: d.at - 0.08, x1: d.to, z1: d.at + 0.08 } : { x0: d.at - 0.08, z0: d.from, x1: d.at + 0.08, z1: d.to });
const DOOR_BOXES: readonly Box[] = DOORS.map(doorBox);

/** The table everybody meets at; the alarm button is in its middle. */
export const TABLE: Round = { x: 19, z: 3.7, r: 1.4 };
export const CORE: Round = { x: 4, z: 12, r: 1.25 };
export const GENERATOR: Round = { x: 29, z: 4.3, r: 0.85 };
export const DISH: Round = { x: 29.6, z: 20.1, r: 0.75 };
export const CHAIR: Round = { x: 32, z: 12, r: 0.42 };
export const PODS: readonly Round[] = [{ x: 18.2, z: 10.0, r: 0.62 }, { x: 19.5, z: 10.0, r: 0.62 }, { x: 20.8, z: 10.0, r: 0.62 }];
export const ROUNDS: readonly Round[] = [TABLE, CORE, GENERATOR, DISH, CHAIR, ...PODS];

/** Things with corners, by what they are. */
export type BlockKind = 'counter' | 'planter' | 'shelf' | 'bench' | 'cabinet' | 'crate' | 'bed' | 'console' | 'pilot' | 'tank';
export interface Block extends Box { kind: BlockKind }
export const BLOCKS: readonly Block[] = [
  { kind: 'counter', x0: 14.9, z0: 0.12, x1: 17.9, z1: 0.8 },
  { kind: 'shelf', x0: 20.6, z0: 0.12, x1: 22.4, z1: 0.6 },
  { kind: 'shelf', x0: 4.6, z0: 2.12, x1: 10.4, z1: 2.65 },
  { kind: 'planter', x0: 5.4, z0: 4.2, x1: 9.4, z1: 5.0 },
  { kind: 'bench', x0: 5.6, z0: 19.3, x1: 9.2, z1: 20.1 },
  { kind: 'cabinet', x0: 5.2, z0: 21.3, x1: 9.8, z1: 21.88 },
  { kind: 'crate', x0: 17.5, z0: 18.9, x1: 18.9, z1: 20.3 },
  { kind: 'crate', x0: 19.1, z0: 20.6, x1: 20.3, z1: 21.8 },
  { kind: 'crate', x0: 14.4, z0: 21.4, x1: 15.8, z1: 22.7 },
  { kind: 'tank', x0: 22.9, z0: 18.4, x1: 23.88, z1: 20.4 },
  { kind: 'bed', x0: 9.4, z0: 11.9, x1: 10.4, z1: 14.1 },
  { kind: 'bed', x0: 13.6, z0: 11.9, x1: 14.6, z1: 14.1 },
  { kind: 'console', x0: 24.5, z0: 9.12, x1: 27.5, z1: 9.85 },
  { kind: 'console', x0: 26.12, z0: 18.3, x1: 26.85, z1: 21.2 },
  { kind: 'pilot', x0: 33.7, z0: 9.4, x1: 34.6, z1: 14.6 },
];

/** The little jobs of the crew. */
export type JobKind = 'wires' | 'code' | 'needle' | 'order' | 'scan' | 'fuel' | 'aim' | 'sort';
export const JOB_KINDS: readonly JobKind[] = ['wires', 'code', 'needle', 'order', 'scan', 'fuel', 'aim', 'sort'];
/** A place where something can be used: `x`, `z` = the panel, `r` = the way it looks (0 = towards +z). */
export interface Spot { room: RoomId; x: number; z: number; r: number }
export interface Job extends Spot { kind: JobKind }
const HALF = 1.5707963267948966;
export const JOBS: readonly Job[] = [
  { kind: 'wires', room: 'cargo', x: 19.0, z: 17.14, r: 0 },
  { kind: 'wires', room: 'comms', x: 26.86, z: 20.4, r: HALF },
  { kind: 'wires', room: 'bridge', x: 34.2, z: 7.14, r: 0 },
  { kind: 'code', room: 'pods', x: 21.86, z: 12.6, r: -HALF },
  { kind: 'code', room: 'comms', x: 29.6, z: 20.9, r: 0 },
  { kind: 'code', room: 'bridge', x: 33.68, z: 10.4, r: -HALF },
  { kind: 'needle', room: 'reactor', x: 5.28, z: 12.0, r: HALF },
  { kind: 'needle', room: 'shield', x: 29.0, z: 5.18, r: 0 },
  { kind: 'order', room: 'bridge', x: 33.68, z: 13.6, r: -HALF },
  { kind: 'order', room: 'mess', x: 16.4, z: 0.82, r: 0 },
  { kind: 'scan', room: 'med', x: 12.0, z: 12.9, r: 0 },
  { kind: 'fuel', room: 'cargo', x: 22.88, z: 19.4, r: -HALF },
  { kind: 'fuel', room: 'reactor', x: 2.4, z: 7.14, r: 0 },
  { kind: 'aim', room: 'shield', x: 30.6, z: 2.14, r: 0 },
  { kind: 'aim', room: 'bridge', x: 33.68, z: 12.0, r: -HALF },
  { kind: 'sort', room: 'lab', x: 7.4, z: 19.28, r: HALF * 2 },
  { kind: 'sort', room: 'garden', x: 7.4, z: 5.02, r: 0 },
];
/** Repairs after a sabotage: the light switches, and the two valves of the reactor that must be held at the same time. */
export const LIGHT_PANEL: Spot = { room: 'cargo', x: 14.14, z: 19.4, r: HALF };
export const VALVES: readonly Spot[] = [{ room: 'reactor', x: 1.14, z: 9.4, r: HALF }, { room: 'reactor', x: 1.14, z: 14.8, r: HALF }];
/** Shows in which room how many people are. */
export const MONITOR: Spot = { room: 'watch', x: 26.0, z: 9.87, r: 0 };

/** Air shafts, only for the traitor; one can crawl between those of the same letter. */
export interface Vent { x: number; z: number; net: number }
export const VENTS: readonly Vent[] = [
  { x: 10.3, z: 6.2, net: 0 }, { x: 1.8, z: 16.2, net: 0 }, { x: 4.8, z: 21.2, net: 0 },
  { x: 23.3, z: 1.0, net: 1 }, { x: 14.3, z: 9.8, net: 1 }, { x: 17.7, z: 14.2, net: 1 }, { x: 23.2, z: 22.2, net: 1 },
  { x: 26.7, z: 6.2, net: 2 }, { x: 24.7, z: 14.2, net: 2 }, { x: 30.8, z: 12.0, net: 2 }, { x: 31.3, z: 21.2, net: 2 },
];

/** Seat `i` of `n` at the table: where one stands at a meeting. */
export function seatAt(i: number, n: number): { x: number; z: number; r: number } {
  const a = (i / n) * 6.283185307179586;
  // sin and cos of `kit/physics/num.ts` are not needed: these are not part of the running simulation
  const [sx, sz] = [Math.sin(a), Math.cos(a)];
  return { x: Math.round((TABLE.x + sx * 2.15) * 1000) / 1000, z: Math.round((TABLE.z + sz * 2.15) * 1000) / 1000, r: Math.round((a > 3.141592653589793 ? a - 3.141592653589793 : a + 3.141592653589793) * 1000) / 1000 };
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
/** Puts a body back where it can stand. `shut` = bits of the doors that are locked. */
export function settle(p: { x: number; z: number }, shut: number): void {
  for (let turn = 0; turn < 2; turn += 1) {
    for (const c of ROUNDS) {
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
    for (const b of BLOCKS) inBox(p, b);
    for (const b of WALLS) inBox(p, b);
    if (shut) for (let i = 0; i < DOOR_BOXES.length; i += 1) if (shut & (1 << i)) inBox(p, DOOR_BOXES[i]!);
  }
}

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
/** Nothing but air between two places? Furniture is lower than the eyes; walls and locked doors are not. */
export function clearLine(ax: number, az: number, bx: number, bz: number, shut: number): boolean {
  const dx = bx - ax;
  const dz = bz - az;
  for (const w of WALLS) if (cuts(w, ax, az, dx, dz)) return false;
  if (shut) for (let i = 0; i < DOOR_BOXES.length; i += 1) if (shut & (1 << i) && cuts(DOOR_BOXES[i]!, ax, az, dx, dz)) return false;
  return true;
}
/** The doors of a room, as bits. */
export const doorsOf = (room: number): number => DOORS.reduce((n, d, i) => (d.room === ROOM_IDS[room] ? n | (1 << i) : n), 0);
