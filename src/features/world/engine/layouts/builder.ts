import { labelOr } from '../../../../core/i18n/keys.ts';
import { resolveCollisions, wallsAround } from '../layout.ts';
import type { CapacityTier, InteractionPoint, InteractionPointKind, Rect, Seat, SpawnPoint, WorldLayout } from '../types.ts';

/** Small builders so each venue layout stays a few readable lines of data. */

export const box = (cx: number, cz: number, w: number, d: number): Rect => ({ minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2 });

export const point = (id: string, kind: InteractionPointKind, label: string, x: number, z: number, radius = 1.6, zoneId?: string): InteractionPoint => ({
  id,
  kind,
  // The English text is the data and the fallback; the shown name comes from multiplayer.landmarks.* in the active language.
  get label() {
    return labelOr('multiplayer.landmarks', label);
  },
  x,
  z,
  radius,
  ...(zoneId ? { zoneId } : {}),
});

/** A row of `count` seats starting at (x, z), `dx`/`dz` apart, all facing `rot`. */
export function seatRow(prefix: string, count: number, x: number, z: number, dx: number, dz: number, rot: number, zoneId?: string): Seat[] {
  return Array.from({ length: count }, (_, i) => ({ id: `${prefix}${i + 1}`, x: x + dx * i, z: z + dz * i, rot, ...(zoneId ? { zoneId } : {}) }));
}

export function spawnRing(cx: number, cz: number, radius: number, count: number): SpawnPoint[] {
  return Array.from({ length: count }, (_, i) => {
    const a = (i / count) * Math.PI * 2;
    return { x: cx + Math.sin(a) * radius, z: cz + Math.cos(a) * radius, rot: a + Math.PI };
  });
}

export interface LayoutInput {
  venueId: string;
  width: number;
  depth: number;
  tier: CapacityTier;
  capacity: { default: number; max: number };
  theme: WorldLayout['theme'];
  /** Interior colliders (furniture, counters, stage). Outer walls are added for indoor venues. */
  colliders?: Rect[];
  /** Outer walls make the outline solid. Outdoor venues rely on the bounds alone. */
  walls?: boolean;
  spawns: SpawnPoint[];
  seats?: Seat[];
  points?: InteractionPoint[];
}

export function makeLayout(input: LayoutInput): WorldLayout {
  const bounds: Rect = { minX: -input.width / 2, maxX: input.width / 2, minZ: -input.depth / 2, maxZ: input.depth / 2 };
  const colliders = [...(input.walls === false ? [] : wallsAround(bounds)), ...(input.colliders ?? [])];
  const draft: WorldLayout = {
    venueId: input.venueId,
    bounds,
    colliders,
    spawnPoints: input.spawns,
    seats: [],
    interactionPoints: [],
    capacityTier: input.tier,
    capacity: input.capacity,
    theme: input.theme,
    sceneAssetId: input.venueId,
  };
  // Spawn rings are approximate; nudge any point that landed in a wall or furniture onto walkable ground.
  const spawnPoints = input.spawns.map((s) => ({ ...s, ...resolveCollisions(draft, s.x, s.z, 0.4) }));
  return {
    venueId: input.venueId,
    bounds,
    colliders,
    spawnPoints,
    seats: input.seats ?? [],
    interactionPoints: input.points ?? [],
    capacityTier: input.tier,
    capacity: input.capacity,
    theme: input.theme,
    sceneAssetId: input.venueId,
  };
}
