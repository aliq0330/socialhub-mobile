import { isWalkable, PLAYER_RADIUS } from './layout.ts';
import type { Seat, Vec2, WorldLayout } from './types.ts';

/** Grid step of the path search (metres). Coarser than the player (radius 0.35) so a search over a whole hall stays cheap. */
const CELL = 0.25;
/** Spacing of the probes when a straight line is checked for obstacles, and the extra clearance a straight line must keep (so a path never grazes a corner). */
const PROBE = 0.1;
const MARGIN = 0.04;

function lineClear(layout: WorldLayout, a: Vec2, b: Vec2): boolean {
  const d = Math.hypot(b.x - a.x, b.z - a.z);
  const n = Math.max(1, Math.ceil(d / PROBE));
  for (let i = 1; i <= n; i += 1) {
    const t = i / n;
    if (!isWalkable(layout, a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t, PLAYER_RADIUS + MARGIN)) return false;
  }
  return true;
}

/**
 * The waypoints that walk a player from `from` to `to` around the walls and furniture of the layout (the start is not included, the goal is the last point),
 * or null when there is no way. A* over a grid, then the path is straightened wherever a straight line is free.
 */
export function findPath(layout: WorldLayout, from: Vec2, to: Vec2): Vec2[] | null {
  if (!isWalkable(layout, to.x, to.z)) return null;
  if (lineClear(layout, from, to)) return [{ x: to.x, z: to.z }];
  const b = layout.bounds;
  const cols = Math.ceil((b.maxX - b.minX) / CELL) + 1;
  const rows = Math.ceil((b.maxZ - b.minZ) / CELL) + 1;
  const cx = (i: number) => b.minX + i * CELL;
  const cz = (j: number) => b.minZ + j * CELL;
  const toCell = (v: Vec2) => ({ i: Math.min(cols - 1, Math.max(0, Math.round((v.x - b.minX) / CELL))), j: Math.min(rows - 1, Math.max(0, Math.round((v.z - b.minZ) / CELL))) });
  const start = toCell(from);
  const goal = toCell(to);
  const key = (i: number, j: number) => j * cols + i;
  const walkCache = new Map<number, boolean>();
  const walk = (i: number, j: number) => {
    const k = key(i, j);
    let v = walkCache.get(k);
    if (v === undefined) {
      v = isWalkable(layout, cx(i), cz(j));
      walkCache.set(k, v);
    }
    return v;
  };
  const g = new Map<number, number>([[key(start.i, start.j), 0]]);
  const parent = new Map<number, number>();
  const open: { k: number; i: number; j: number; f: number }[] = [{ k: key(start.i, start.j), i: start.i, j: start.j, f: 0 }];
  const closed = new Set<number>();
  const h = (i: number, j: number) => Math.hypot(i - goal.i, j - goal.j);
  let found = false;
  let guard = 0;
  while (open.length > 0 && guard < 40000) {
    guard += 1;
    let bi = 0;
    for (let q = 1; q < open.length; q += 1) if (open[q]!.f < open[bi]!.f) bi = q;
    const cur = open.splice(bi, 1)[0]!;
    if (closed.has(cur.k)) continue;
    closed.add(cur.k);
    if (cur.i === goal.i && cur.j === goal.j) {
      found = true;
      break;
    }
    for (let di = -1; di <= 1; di += 1) {
      for (let dj = -1; dj <= 1; dj += 1) {
        if (di === 0 && dj === 0) continue;
        const ni = cur.i + di;
        const nj = cur.j + dj;
        if (ni < 0 || nj < 0 || ni >= cols || nj >= rows) continue;
        const nk = key(ni, nj);
        if (closed.has(nk)) continue;
        const isGoal = ni === goal.i && nj === goal.j;
        if (!isGoal && !walk(ni, nj)) continue;
        // a diagonal step may not cut a blocked corner
        if (di !== 0 && dj !== 0 && (!walk(cur.i + di, cur.j) || !walk(cur.i, cur.j + dj))) continue;
        const ng = g.get(cur.k)! + Math.hypot(di, dj);
        if (ng < (g.get(nk) ?? Infinity)) {
          g.set(nk, ng);
          parent.set(nk, cur.k);
          open.push({ k: nk, i: ni, j: nj, f: ng + h(ni, nj) });
        }
      }
    }
  }
  if (!found) return null;
  const cells: Vec2[] = [];
  let k: number | undefined = key(goal.i, goal.j);
  while (k !== undefined && k !== key(start.i, start.j)) {
    cells.push({ x: cx(k % cols), z: cz(Math.floor(k / cols)) });
    k = parent.get(k);
  }
  cells.reverse();
  cells[cells.length - 1] = { x: to.x, z: to.z };
  // straighten: from each anchor jump to the farthest point that can be reached in a straight line
  const out: Vec2[] = [];
  let anchor: Vec2 = from;
  let idx = 0;
  while (idx < cells.length) {
    let far = idx;
    for (let q = cells.length - 1; q > idx; q -= 1) {
      if (lineClear(layout, anchor, cells[q]!)) {
        far = q;
        break;
      }
    }
    out.push(cells[far]!);
    anchor = cells[far]!;
    idx = far + 1;
  }
  return out;
}

/** Free ground this far from where one starts counts as "out". */
const OUT = 4;
/** The way out must be a little wider than the person, or the path search (a coarser grid) would not find it back. */
const EASE = 0.08;

/**
 * Can one walk away from here? False on a patch of floor closed in by furniture (between a table and its four chairs), true as soon as there is a way to a
 * place `OUT` metres off. A small flood, so it costs next to nothing.
 */
export function isOpen(layout: WorldLayout, x: number, z: number): boolean {
  if (!isWalkable(layout, x, z)) return false;
  const seen = new Set<string>(['0:0']);
  const todo: [number, number][] = [[0, 0]];
  while (todo.length > 0) {
    const [i, j] = todo.pop()!;
    if (Math.hypot(i, j) * CELL >= OUT) return true;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const key = `${i + di}:${j + dj}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (isWalkable(layout, x + (i + di) * CELL, z + (j + dj) * CELL, PLAYER_RADIUS + EASE)) todo.push([i + di, j + dj]);
    }
  }
  return false;
}

/** The nearest floor one can walk away from. */
export function nearestOpen(layout: WorldLayout, x: number, z: number): Vec2 | null {
  for (let r = 0; r <= 6; r += CELL / 2) {
    const n = r === 0 ? 1 : Math.max(8, Math.ceil((r * Math.PI * 2) / CELL));
    for (let i = 0; i < n; i += 1) {
      const a = (i / n) * Math.PI * 2;
      const p = { x: x + Math.sin(a) * r, z: z + Math.cos(a) * r };
      if (isOpen(layout, p.x, p.z)) return p;
    }
  }
  return null;
}

/** How far from a seat's centre a player stands to sit down on it: a chair is solid, so this is just outside its square. */
export const SEAT_APPROACH = 0.6;
/** The farthest a player may stand from a seat built into a sofa or counter and still sit on it (the same reach the Sit button has). */
export const SEAT_REACH_FAR = 1.6;

/** The spots beside a seat from which it can be sat on: the front first, then the sides and the back (a registrar's chair behind a desk is entered from the back). */
export function seatApproaches(layout: WorldLayout, seat: Pick<Seat, 'x' | 'z' | 'rot'>): Vec2[] {
  const out: Vec2[] = [];
  for (const turn of [0, Math.PI / 2, -Math.PI / 2, Math.PI]) {
    const a = seat.rot + turn;
    const p = { x: seat.x + Math.sin(a) * SEAT_APPROACH, z: seat.z + Math.cos(a) * SEAT_APPROACH };
    if (isWalkable(layout, p.x, p.z)) out.push(p);
  }
  return out.length > 0 ? out : farApproaches(layout, seat, true);
}

/** A seat built into a sofa, a counter or a tight row has no free side at chair distance: the free ground within sitting reach, nearest first (`first`: only the nearest ring that has some). */
function farApproaches(layout: WorldLayout, seat: Pick<Seat, 'x' | 'z' | 'rot'>, first = false): Vec2[] {
  const out: Vec2[] = [];
  for (let k = 0; k <= 4 && !(first && out.length > 0); k += 1) {
    const r = 0.8 + k * 0.2; // up to SEAT_REACH_FAR
    for (let i = 0; i < 16; i += 1) {
      const a = seat.rot + (i % 2 === 0 ? 1 : -1) * Math.ceil(i / 2) * (Math.PI / 8);
      const p = { x: seat.x + Math.sin(a) * r, z: seat.z + Math.cos(a) * r };
      if (isWalkable(layout, p.x, p.z)) out.push(p);
    }
  }
  return out;
}

function pathLength(from: Vec2, path: readonly Vec2[]): number {
  let len = 0;
  let at = from;
  for (const p of path) {
    len += Math.hypot(p.x - at.x, p.z - at.z);
    at = p;
  }
  return len;
}

/** The way to the spot beside a seat from where it can be sat on: the front when that is not much farther than the other sides, else the shortest. Null when no side can be reached. */
export function findSeatPath(layout: WorldLayout, from: Vec2, seat: Seat): Vec2[] | null {
  let best: { path: Vec2[]; len: number; front: boolean } | null = null;
  seatApproaches(layout, seat).forEach((spot, i) => {
    const path = findPath(layout, from, spot);
    if (!path) return;
    const len = pathLength(from, path);
    const cand = { path, len, front: i === 0 };
    if (!best || (cand.front ? len <= best.len * 1.6 + 2 : len * 1.6 + 2 < best.len)) best = cand;
  });
  if (best) return (best as { path: Vec2[] }).path;
  // the free spot right beside it lies in a row too narrow to walk along: sit down from the aisle
  for (const spot of farApproaches(layout, seat)) {
    const path = findPath(layout, from, spot);
    if (path) return path;
  }
  return null;
}

/** The shortest way to free floor within `reach` metres of a point that is itself furniture (a pool table, a machine), or null. */
export function pathNear(layout: WorldLayout, from: Vec2, to: Vec2, reach: number): Vec2[] | null {
  let best: { path: Vec2[]; len: number } | null = null;
  // from close by to the edge of the reach, all around; the nearest side first, so that the first ring with a way usually has the answer
  const side = Math.atan2(from.z - to.z, from.x - to.x);
  for (const share of [0.55, 0.75, 0.92]) {
    for (let i = 0; i < 12; i += 1) {
      const a = side + (Math.ceil(i / 2) * (i % 2 ? 1 : -1) * Math.PI) / 6;
      const spot = { x: to.x + Math.cos(a) * reach * share, z: to.z + Math.sin(a) * reach * share };
      if (!isWalkable(layout, spot.x, spot.z)) continue;
      const path = findPath(layout, from, spot);
      const len = path ? pathLength(from, path) : Infinity;
      if (path && (!best || len < best.len)) best = { path, len };
      if (best && i >= 4) break;
    }
    if (best) return best.path;
  }
  return null;
}
