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

/** Two seats that look at each other over a table at (x, z): `<id>-1` south of it, `<id>-2` north of it. */
export function facing(id: string, x: number, z: number, away: number, zoneId?: string): Seat[] {
  const zone = zoneId ? { zoneId } : {};
  return [{ id: `${id}-1`, x, z: z - away, rot: 0, ...zone }, { id: `${id}-2`, x, z: z + away, rot: Math.PI, ...zone }];
}

/** Seats next to each other on one line, all looking the same way. */
export function across(id: string, xs: readonly number[], z: number, rot: number, zoneId?: string): Seat[] {
  return xs.map((x, i) => ({ id: `${id}-${i + 1}`, x, z, rot, ...(zoneId ? { zoneId } : {}) }));
}

/** Seats around a point, given as offsets; each looks towards the point's own line (long tables) or, with `centre`, at the point itself (round tables). */
export function ring(id: string, x: number, z: number, offsets: ReadonlyArray<readonly [number, number]>, zoneId?: string, centre = false): Seat[] {
  return offsets.map(([dx, dz], i) => ({
    id: `${id}-${i + 1}`,
    x: x + dx,
    z: z + dz,
    rot: centre ? Math.atan2(-dx, -dz) : dz < 0 ? 0 : dz > 0 ? Math.PI : dx < 0 ? Math.PI / 2 : -Math.PI / 2,
    ...(zoneId ? { zoneId } : {}),
  }));
}

/** `count` seats evenly around a round table, looking at its middle. */
export function round(id: string, x: number, z: number, radius: number, count: number, zoneId?: string, turn = 0): Seat[] {
  return ring(id, x, z, Array.from({ length: count }, (_, i) => {
    const a = turn + (i / count) * Math.PI * 2;
    return [Math.sin(a) * radius, Math.cos(a) * radius] as const;
  }), zoneId, true);
}

/**
 * Where people come in: `rows` rows of `cols` places around (x, z), all looking the way `rot` points (0 = toward +z), nearest the middle first. The venue is laid out so that
 * the follow camera has its full length behind every one of them.
 */
export function spawnRows(x: number, z: number, cols: number, rows: number, rot = 0, gap = 1.2): SpawnPoint[] {
  const out: Array<SpawnPoint & { d: number }> = [];
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const side = (c - (cols - 1) / 2) * gap;
      const back = (r - (rows - 1) / 2) * gap;
      out.push({ x: x + Math.cos(rot) * side - Math.sin(rot) * back, z: z - Math.sin(rot) * side - Math.cos(rot) * back, rot, d: Math.abs(side) + r * 0.1 });
    }
  }
  return out.sort((a, b) => a.d - b.d).map((s) => ({ x: s.x, z: s.z, rot: s.rot }));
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
