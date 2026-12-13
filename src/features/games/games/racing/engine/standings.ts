import { GHOST_DELAY_S, type GhostCar } from './ghost.ts';

/**
 * The live order of a multiplayer (ghost) race, for the HUD place and the board beside the track (phase 3). A hint only: the
 * server decides the real order from verified times. It joins what the server knows (verified finishers, who crossed the line
 * and when on the server's clock, who is out) with what the ghosts show (distance driven, lap):
 *   1. verified finishers, in the server's order (place, else time, or drift score in drift mode);
 *   2. drivers who crossed the line but are not verified yet, in crossing order (my own crossing counts at once);
 *   3. drivers still racing, by distance (a ghost is drawn in the past, so a fresh one is carried forward by its speed; a ghost
 *      that went quiet is not); a driver never heard from is last among them, by grid slot;
 *   4. drivers who are out (gave up, left, time up).
 * Pure TS (RULES.md A.4).
 */

export type LiveState = 'finished' | 'crossed' | 'driving' | 'out';

export interface LiveDriver {
  id: string;
  slot: number;
  /** The server's status of the driver. */
  status: 'racing' | 'finished' | 'dnf' | 'left';
  timeMs: number | null;
  driftScore: number | null;
  place: number | null;
  /** Server race clock (ms) when the driver's phone said it crossed the line; null before. */
  crossedMs: number | null;
}

export interface LiveMe {
  id: string;
  distance: number;
  lap: number;
  /** My race time (ms) when I crossed the line, null while driving. */
  crossedMs: number | null;
  out: boolean;
}

export interface LiveRow {
  id: string;
  state: LiveState;
  /** Lap being driven (from the ghost or my car), null when unknown. */
  lap: number | null;
}

/** A ghost whose last message is older than this (race seconds) is not carried forward. */
export const GHOST_STALE_S = 2;

const NEVER = Number.NEGATIVE_INFINITY;

interface Keyed extends LiveRow {
  group: number;
  key: number;
  key2: number;
  slot: number;
}

export function liveOrder(drivers: readonly LiveDriver[], me: LiveMe, ghosts: readonly GhostCar[], drift: boolean): LiveRow[] {
  const byGhost = new Map(ghosts.map((g) => [g.id, g]));
  const list = drivers.some((d) => d.id === me.id)
    ? drivers
    : [...drivers, { id: me.id, slot: drivers.length, status: 'racing' as const, timeMs: null, driftScore: null, place: null, crossedMs: null }];
  const rows: Keyed[] = list.map((d) => {
    const isMe = d.id === me.id;
    const g = isMe ? undefined : byGhost.get(d.id);
    const lap = isMe ? me.lap : g ? g.lap : null;
    if (d.status === 'finished') {
      const key = d.place ?? (drift ? -(d.driftScore ?? 0) : (d.timeMs ?? 0));
      return { id: d.id, state: 'finished', lap: null, group: 0, key, key2: d.timeMs ?? 0, slot: d.slot };
    }
    if (d.status === 'dnf' || d.status === 'left' || (isMe ? me.out : g?.status === 'out')) {
      return { id: d.id, state: 'out', lap, group: 3, key: 0, key2: 0, slot: d.slot };
    }
    const crossed = isMe ? (me.crossedMs ?? d.crossedMs) : (d.crossedMs ?? (g?.status === 'finished' ? Number.MAX_SAFE_INTEGER : null));
    if (crossed !== null) return { id: d.id, state: 'crossed', lap: null, group: 1, key: crossed, key2: 0, slot: d.slot };
    let dist = NEVER;
    if (isMe) dist = me.distance;
    else if (g) dist = g.d + (g.age <= GHOST_STALE_S ? g.speed * GHOST_DELAY_S : 0);
    return { id: d.id, state: 'driving', lap, group: 2, key: -dist, key2: 0, slot: d.slot };
  });
  rows.sort((a, b) => a.group - b.group || a.key - b.key || a.key2 - b.key2 || a.slot - b.slot);
  return rows.map(({ id, state, lap }) => ({ id, state, lap }));
}

/** My place (1-based) and the field size from the live order. */
export function livePosition(rows: readonly LiveRow[], meId: string): { position: number; total: number } {
  const i = rows.findIndex((r) => r.id === meId);
  return { position: i < 0 ? rows.length : i + 1, total: Math.max(1, rows.length) };
}
