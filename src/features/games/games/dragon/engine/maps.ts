/**
 * The four passages (docs/DRAGON.md): the same feet over the same three columns, but another place, another guardian and another aim in each.
 * `dragon`: first into the nest. `kraken`: carry the gold of a sinking ship into the boat. `clock`: climb a tower and ring its bell. `temple`: two sides,
 * one sun stone.
 */
export type MapId = 'dragon' | 'kraken' | 'clock' | 'temple';
export const MAP_IDS: readonly MapId[] = ['dragon', 'kraken', 'clock', 'temple'];

export interface Rules {
  id: MapId;
  /** Metres every row lies above the one before it. */
  rise: number;
  /** What one stands on is round (radius `course.ts` GEAR) and turns. */
  gears: boolean;
  /** Radius of what stands in the middle of the far island: egg, chest, bell, altar. */
  heart: number;
  /** The near island has the same altar, and the far one the same walls: two homes. */
  twin: boolean;
}
export const RULES: Readonly<Record<MapId, Rules>> = {
  dragon: { id: 'dragon', rise: 0, gears: false, heart: 1.02, twin: false },
  kraken: { id: 'kraken', rise: 0, gears: false, heart: 0.95, twin: false },
  clock: { id: 'clock', rise: 0.42, gears: true, heart: 0.9, twin: false },
  temple: { id: 'temple', rise: 0, gears: false, heart: 0.9, twin: true },
};

/** From the settings of a room: a chosen passage, or one drawn from the match itself (the same on the server and on every phone). */
export function mapOf(settings: Readonly<Record<string, unknown>>): MapId {
  const m = settings.map;
  if (typeof m === 'string' && (MAP_IDS as readonly string[]).includes(m)) return m as MapId;
  if (m !== 'surprise') return 'dragon';
  let h = 2166136261;
  for (const c of String(settings.match ?? '')) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return MAP_IDS[((h ^ (h >>> 15)) >>> 0) % MAP_IDS.length]!;
}
/** Rows of the way, short, usual and long: the ship is crossed there and back, the tower is high, two homes need a middle row. */
const ROWS: Readonly<Record<MapId, readonly [number, number, number]>> = { dragon: [10, 12, 15], kraken: [7, 8, 10], clock: [12, 14, 19], temple: [9, 11, 13] };
export function rowsOf(settings: Readonly<Record<string, unknown>>, map: MapId): number {
  const n = Number(settings.rows);
  return ROWS[map][n === 10 ? 0 : n === 15 ? 2 : 1];
}
