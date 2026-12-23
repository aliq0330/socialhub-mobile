import { TILES, isDouble, type Laid } from '../engine/engine.ts';

/** How the chain lies on the table: it runs to both sides, turns at the edge and comes back (tiles are 1 × 2). Pure. */
export interface Placed { tile: number; x: number; z: number; /** Turn about the upright axis. */ yaw: number; /** Lies across the chain. */ cross: boolean }
interface Arm { x: number; z: number; dx: number; dz: number; /** Which way this arm turns off: towards me or away from me. */ s: 1 | -1; /** Direction it ran before it turned. */ was: number; /** The next tile may not lie across. */ straight: boolean }
export interface Bounds { left: number; right: number; near: number; far: number }

function put(arm: Arm, tile: number, out: number, limit: number): Placed {
  const twin = isDouble(tile);
  if (arm.dz !== 0) {
    // Round the corner: back the other way, one row further.
    arm.x += arm.was * 0.5;
    arm.z += arm.s * 0.5;
    [arm.dx, arm.dz] = [-arm.was, 0];
    arm.straight = true;
  } else if (arm.x * arm.dx + (twin && !arm.straight ? 1 : 2) > limit) {
    arm.was = arm.dx;
    arm.x += arm.dx * 0.5;
    arm.z -= arm.s * 0.5;
    [arm.dx, arm.dz] = [0, arm.s];
    arm.straight = true;
  }
  const cross = twin && !arm.straight;
  const long = cross ? 1 : 2;
  const at = { x: arm.x + (arm.dx * long) / 2, z: arm.z + (arm.dz * long) / 2 };
  arm.x += arm.dx * long;
  arm.z += arm.dz * long;
  arm.straight = false;
  return { tile, ...at, yaw: Math.atan2(arm.dx, arm.dz) + (cross ? Math.PI / 2 : out === TILES[tile]![1] ? 0 : Math.PI), cross };
}

export function layout(chain: readonly Pick<Laid, 'tile' | 'side' | 'out'>[], limit = 4): Placed[] {
  const first = chain[0];
  if (!first) return [];
  const cross = isDouble(first.tile);
  const half = cross ? 0.5 : 1;
  const out: Placed[] = [{ tile: first.tile, x: 0, z: 0, yaw: Math.PI / 2 + (cross ? Math.PI / 2 : 0), cross }];
  const r: Arm = { x: half, z: 0, dx: 1, dz: 0, s: 1, was: 1, straight: false };
  const l: Arm = { x: -half, z: 0, dx: -1, dz: 0, s: -1, was: -1, straight: false };
  for (const c of chain.slice(1)) out.push(put(c.side === 'l' ? l : r, c.tile, c.out, limit));
  return out;
}

export function bounds(list: readonly Placed[], least = 3): Bounds {
  const b: Bounds = { left: -least, right: least, near: least * 0.7, far: -least * 0.7 };
  for (const p of list) {
    const along = Math.abs(Math.sin(p.yaw)) > 0.5;
    const [w, h] = along ? [1, 0.5] : [0.5, 1];
    b.left = Math.min(b.left, p.x - w);
    b.right = Math.max(b.right, p.x + w);
    b.far = Math.min(b.far, p.z - h);
    b.near = Math.max(b.near, p.z + h);
  }
  return b;
}

/** My tiles at the bottom of the screen, in points: as large as they fit, in one to three rows. */
export interface HandSpot { x: number; y: number; w: number }
/** Room for them, points. */
export const trayHeight = (count: number): number => (count > 16 ? 186 : count > 8 ? 146 : 112);
export function handSpots(count: number, width: number, top: number, high: number): HandSpot[] {
  if (count === 0) return [];
  let best = { rows: 1, w: 0 };
  for (let rows = 1; rows <= 3; rows += 1) {
    const w = Math.min(50, (Math.min(width, 560) - 20) / Math.ceil(count / rows) - 5, (high / rows - 7) / 2);
    if (w > best.w + 1) best = { rows, w };
  }
  const per = Math.ceil(count / best.rows);
  return Array.from({ length: count }, (_, i) => {
    const row = Math.floor(i / per);
    const here = Math.min(per, count - row * per);
    return { x: width / 2 + ((i % per) - (here - 1) / 2) * (best.w + 5), y: top + high / 2 + (row - (best.rows - 1) / 2) * (best.w * 2 + 6), w: best.w };
  });
}

/** Tiles that are not mine and not on the chain: the others' tiles stand at the far side, the stock lies face down between them and the chain. Pure. */
export interface StillSpot { x: number; y: number; z: number; size: number; stands: boolean }
export const RACK_AWAY = 3.5;
export function still(racks: readonly number[], stock: number, b: Bounds, thick: number): { racks: StillSpot[][]; stock: StillSpot[] } {
  const mid = (b.left + b.right) / 2;
  const wide = b.right - b.left + 0.5;
  const all = racks.reduce((n, c) => n + c, 0);
  const gap = 0.7;
  const size = Math.min(0.86, (wide - gap * (racks.length - 1)) / Math.max(1, all * 1.05));
  let x = mid - (all * 1.05 * size + gap * (racks.length - 1)) / 2;
  const stands = racks.map((count) => {
    const row = Array.from({ length: count }, (_, i) => ({ x: x + (i + 0.5) * 1.05 * size, y: size, z: b.far - RACK_AWAY, size, stands: true }));
    x += count * 1.05 * size + gap;
    return row;
  });
  // Two on top of each other, three when there are many.
  const high = stock > 14 ? 3 : 2;
  const piles = Math.ceil(stock / high);
  const s = Math.min(0.8, wide / Math.max(1, piles * 1.12));
  return { racks: stands, stock: Array.from({ length: stock }, (_, i) => { const at = Math.floor(i / high); return { x: mid + (at - (piles - 1) / 2) * 1.12 * s, y: thick * s * ((i % high) + 0.5), z: b.far - 1.75, size: s, stands: false }; }) };
}
