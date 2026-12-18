import type { Box, MapDef } from './map.ts';
import { collisionBoxes } from './map.ts';
import { newMoveState, stepMove } from './movement.ts';
import { lineOfSight } from './combat.ts';

/**
 * Walk graph of a map: cells of 1 m found by running the real movement code from both spawns, edges where a short run in one of 8
 * directions gets from one cell to the next. Used by the computer players (bots.ts) and by the live test clients. Pure and
 * deterministic; building it takes about a second, so `getNav` keeps one per map.
 */
export interface Nav {
  nodes: NavNode[];
  boxes: Box[];
}

export interface NavNode {
  x: number;
  y: number;
  z: number;
  next: number[];
}

export function buildNav(map: MapDef): Nav {
  const boxes = collisionBoxes(map);
  const near = (x: number, z: number) => boxes.filter((b) => b.min[0] < x + 4 && b.max[0] > x - 4 && b.min[2] < z + 4 && b.max[2] > z - 4);
  const key = (x: number, y: number, z: number) => `${Math.round(x)},${Math.round(y * 2)},${Math.round(z)}`;
  const index = new Map<string, number>();
  const nodes: NavNode[] = [];
  const queue: number[] = [];
  const add = (x: number, y: number, z: number): number => {
    // Two spots in the same 1 m cell can be on opposite sides of a thin wall: only merge spots that are really close.
    let k = key(x, y, z);
    for (let alt = 0; alt < 4; alt++) {
      const have = index.get(k);
      if (have === undefined) break;
      const n = nodes[have] as NavNode;
      if (Math.abs(n.y - y) < 0.3 && lineOfSight(boxes, { x: n.x, y: n.y + 1, z: n.z }, { x, y: y + 1, z })) return have;
      k = `${key(x, y, z)}#${alt}`;
    }
    nodes.push({ x, y, z, next: [] });
    index.set(k, nodes.length - 1);
    queue.push(nodes.length - 1);
    return nodes.length - 1;
  };
  for (const t of ['attackers', 'defenders'] as const) for (const sp of map.spawns[t]) add(sp.x, 0, sp.z);
  while (queue.length) {
    const i = queue.shift() as number;
    const p = nodes[i] as NavNode;
    const local = near(p.x, p.z);
    for (let d = 0; d < 8; d++) {
      const yaw = (d * Math.PI) / 4;
      const s = newMoveState(p.x, p.y, p.z, yaw);
      for (let n = 0; n < 40; n++) {
        stepMove(s, { seq: 0, mx: 0, mz: 1, yaw, pitch: 0, b: 0, slot: -1 }, n < 8 ? local : boxes, { weaponSpeed: 1, frozen: false });
        if (s.onGround && (Math.hypot(s.x - p.x, s.z - p.z) >= 1.05 || n > 14)) break;
      }
      if (!s.onGround || Math.hypot(s.x - p.x, s.z - p.z) < 0.5) continue;
      const j = add(s.x, s.y, s.z);
      if (j !== i && !p.next.includes(j)) p.next.push(j);
    }
  }
  return { nodes, boxes };
}

export function nearestNode(nodes: NavNode[], x: number, y: number, z: number): number {
  let best = 0;
  let bd = Infinity;
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i] as NavNode;
    const d = (n.x - x) ** 2 + (n.z - z) ** 2 + ((n.y - y) * 3) ** 2;
    if (d < bd) {
      bd = d;
      best = i;
    }
  }
  return best;
}

/** Breadth-first path of node indices from `a` to `b` (inclusive), or [] when unreachable. */
export function path(nodes: NavNode[], a: number, b: number): number[] {
  const prev = new Int32Array(nodes.length).fill(-1);
  prev[a] = a;
  const q = [a];
  for (let h = 0; h < q.length; h++) {
    const i = q[h] as number;
    if (i === b) break;
    for (const j of (nodes[i] as NavNode).next)
      if (prev[j] === -1) {
        prev[j] = i;
        q.push(j);
      }
  }
  if (prev[b] === -1) return [];
  const out = [b];
  for (let i = b; i !== a; ) {
    i = prev[i] as number;
    out.push(i);
  }
  return out.reverse();
}

const cache = new Map<string, Nav>();

/** The walk graph of a map, built once per process. Edges the bots find blocked are removed from this shared copy (it only gets better). */
export function getNav(map: MapDef): Nav {
  let nav = cache.get(map.id);
  if (!nav) {
    nav = buildNav(map);
    cache.set(map.id, nav);
  }
  return nav;
}

/** Nodes inside a rectangle (x0..x1, z0..z1), for picking guard and hold positions. */
export function nodesIn(nodes: readonly NavNode[], x0: number, z0: number, x1: number, z1: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i] as NavNode;
    if (n.x >= x0 && n.x <= x1 && n.z >= z0 && n.z <= z1 && n.y < 0.6) out.push(i);
  }
  return out;
}
