import type { Rect, WorldLayout } from './types.ts';

/** Collision radius of a player (metres). */
export const PLAYER_RADIUS = 0.35;

export function rectContains(r: Rect, x: number, z: number): boolean {
  return x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ;
}

export function rectWidth(r: Rect): number {
  return r.maxX - r.minX;
}

export function rectDepth(r: Rect): number {
  return r.maxZ - r.minZ;
}

/** Half the side (metres) of the square a chair takes up on the floor: a chair is solid, you walk around it and sit down on it from beside or in front. */
export const SEAT_HALF = 0.22;

const solidCache = new WeakMap<WorldLayout, readonly Rect[]>();

/** Everything a player cannot walk through: the layout's colliders and a small square under every seat. (Renderers keep drawing `colliders` only: chairs are drawn as chairs.) */
export function solidsOf(layout: WorldLayout): readonly Rect[] {
  let solids = solidCache.get(layout);
  if (!solids) {
    solids = [...layout.colliders, ...layout.seats.map((s) => ({ minX: s.x - SEAT_HALF, maxX: s.x + SEAT_HALF, minZ: s.z - SEAT_HALF, maxZ: s.z + SEAT_HALF }))];
    solidCache.set(layout, solids);
  }
  return solids;
}

/** Is a circle of `radius` at (x, z) inside the walkable area and clear of every collider? */
export function isWalkable(layout: WorldLayout, x: number, z: number, radius = PLAYER_RADIUS): boolean {
  const b = layout.bounds;
  if (x < b.minX + radius || x > b.maxX - radius || z < b.minZ + radius || z > b.maxZ - radius) return false;
  for (const c of solidsOf(layout)) {
    const nx = Math.max(c.minX, Math.min(x, c.maxX));
    const nz = Math.max(c.minZ, Math.min(z, c.maxZ));
    const dx = x - nx;
    const dz = z - nz;
    if (dx * dx + dz * dz < radius * radius - 1e-9) return false;
  }
  return true;
}

/**
 * Moves a circle out of every collider and back inside the bounds (a few relaxation passes handle corners).
 * Used by the local player's movement and to repair spawn points.
 */
export function resolveCollisions(layout: WorldLayout, x: number, z: number, radius = PLAYER_RADIUS): { x: number; z: number } {
  const b = layout.bounds;
  let px = x;
  let pz = z;
  for (let pass = 0; pass < 4; pass += 1) {
    px = Math.min(b.maxX - radius - 1e-4, Math.max(b.minX + radius + 1e-4, px));
    pz = Math.min(b.maxZ - radius - 1e-4, Math.max(b.minZ + radius + 1e-4, pz));
    for (const c of solidsOf(layout)) {
      const nx = Math.max(c.minX, Math.min(px, c.maxX));
      const nz = Math.max(c.minZ, Math.min(pz, c.maxZ));
      let dx = px - nx;
      let dz = pz - nz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= radius * radius) continue;
      if (d2 > 1e-9) {
        const d = Math.sqrt(d2);
        dx /= d;
        dz /= d;
        px = nx + dx * (radius + 1e-4);
        pz = nz + dz * (radius + 1e-4);
      } else {
        // Centre is inside the box: push out through the nearest face.
        const left = px - c.minX;
        const right = c.maxX - px;
        const down = pz - c.minZ;
        const up = c.maxZ - pz;
        const m = Math.min(left, right, down, up);
        if (m === left) px = c.minX - radius - 1e-4;
        else if (m === right) px = c.maxX + radius + 1e-4;
        else if (m === down) pz = c.minZ - radius - 1e-4;
        else pz = c.maxZ + radius + 1e-4;
      }
    }
  }
  return { x: px, z: pz };
}

/** A seat is reachable when some walkable ground lies within sitting reach (a chair beside a table counts, and the inner place of a booth; `reach` is `SEAT_REACH_FAR` of pathfinding.ts). */
export function isSeatReachable(layout: WorldLayout, x: number, z: number, reach = 1.6): boolean {
  for (let i = 0; i < 16; i += 1) {
    const a = (i / 16) * Math.PI * 2;
    for (const r of [0.6, 1, 1.4, reach]) if (isWalkable(layout, x + Math.sin(a) * r, z + Math.cos(a) * r)) return true;
  }
  return false;
}

/** Problems with a layout, as readable strings. An empty list means it is usable. */
export function validateLayout(layout: WorldLayout): string[] {
  const issues: string[] = [];
  const b = layout.bounds;
  if (!(b.maxX > b.minX) || !(b.maxZ > b.minZ)) issues.push('Bounds are empty.');
  if (layout.spawnPoints.length === 0) issues.push('No spawn points.');
  layout.spawnPoints.forEach((s, i) => {
    if (!isWalkable(layout, s.x, s.z)) issues.push(`Spawn point ${i} is not walkable.`);
  });
  const seen = new Set<string>();
  for (const seat of layout.seats) {
    if (seen.has(seat.id)) issues.push(`Duplicate seat id ${seat.id}.`);
    seen.add(seat.id);
    const b2 = layout.bounds;
    if (seat.x < b2.minX || seat.x > b2.maxX || seat.z < b2.minZ || seat.z > b2.maxZ) issues.push(`Seat ${seat.id} is outside the bounds.`);
    else if (!isSeatReachable(layout, seat.x, seat.z)) issues.push(`Seat ${seat.id} cannot be reached on foot.`);
  }
  const points = new Set<string>();
  for (const p of layout.interactionPoints) {
    if (points.has(p.id)) issues.push(`Duplicate interaction point id ${p.id}.`);
    points.add(p.id);
    if (p.radius <= 0) issues.push(`Interaction point ${p.id} has no radius.`);
  }
  if (layout.capacity.default < 2 || layout.capacity.max < layout.capacity.default) issues.push('Capacity range is invalid.');
  if (layout.capacity.max > 200) issues.push('Capacity exceeds the backend maximum of 200.');
  for (const c of layout.colliders) {
    if (!(c.maxX > c.minX) || !(c.maxZ > c.minZ)) issues.push('A collider is empty.');
  }
  return issues;
}

/** Walls around `bounds`, as four thin colliders, so the outline is solid for renderers that draw colliders. */
export function wallsAround(bounds: Rect, thickness = 0.3): Rect[] {
  return [
    { minX: bounds.minX - thickness, maxX: bounds.maxX + thickness, minZ: bounds.minZ - thickness, maxZ: bounds.minZ },
    { minX: bounds.minX - thickness, maxX: bounds.maxX + thickness, minZ: bounds.maxZ, maxZ: bounds.maxZ + thickness },
    { minX: bounds.minX - thickness, maxX: bounds.minX, minZ: bounds.minZ, maxZ: bounds.maxZ },
    { minX: bounds.maxX, maxX: bounds.maxX + thickness, minZ: bounds.minZ, maxZ: bounds.maxZ },
  ];
}

export function nearestSeat(layout: WorldLayout, x: number, z: number, maxDistance = 1.6): WorldLayout['seats'][number] | null {
  let best: WorldLayout['seats'][number] | null = null;
  let bestD = maxDistance;
  for (const s of layout.seats) {
    const d = Math.hypot(s.x - x, s.z - z);
    if (d <= bestD) {
      best = s;
      bestD = d;
    }
  }
  return best;
}

export function nearestInteractionPoint(layout: WorldLayout, x: number, z: number): WorldLayout['interactionPoints'][number] | null {
  let best: WorldLayout['interactionPoints'][number] | null = null;
  let bestD = Infinity;
  for (const p of layout.interactionPoints) {
    const d = Math.hypot(p.x - x, p.z - z);
    if (d <= p.radius && d < bestD) {
      best = p;
      bestD = d;
    }
  }
  return best;
}
