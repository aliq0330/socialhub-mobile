import type { RoomMessage } from './types.ts';

/** As many lines as the server gives for a whole chat. */
const KEPT = 100;
/** Two lines written in the same moment may arrive in the other order; the last few are asked for again so none is missed. */
const OVERLAP = 3;

/** After which line to ask for more. */
export const askAfter = (have: readonly RoomMessage[]): number => have[have.length - 1 - OVERLAP]?.id ?? 0;

/** New lines of a room's chat put to the ones that are here; each one once, the newest hundred. The same list when nothing is new. */
export function addLines(have: RoomMessage[], more: readonly RoomMessage[]): RoomMessage[] {
  const known = new Set(have.map((m) => m.id));
  const fresh = more.filter((m) => !known.has(m.id));
  return fresh.length === 0 ? have : [...have, ...fresh].sort((a, b) => a.id - b.id).slice(-KEPT);
}
