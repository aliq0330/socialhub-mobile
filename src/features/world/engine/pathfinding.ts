import { isWalkable, PLAYER_RADIUS } from './layout.ts';
import type { Vec2, WorldLayout } from './types.ts';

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
