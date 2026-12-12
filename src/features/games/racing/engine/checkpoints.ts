import { deltaS, type Track } from './trackGeometry.ts';

/**
 * CheckpointSystem: laps count only when every checkpoint was passed in order, going forward. Checkpoint 0 is the finish line
 * (s = 0); the grid stands behind it, so the first crossing starts lap 1. Driving back over a line un-does nothing and counts
 * nothing; a respawn keeps the car where it was along the lap, so it can never skip a checkpoint.
 */

export interface Progress {
  /** Current lap, 1-based; 0 = still on the grid side of the line. */
  lap: number;
  /** Index of the next checkpoint to pass (0 = the finish line). */
  next: number;
  /** Total distance driven forward along the lap (m, decreases when driving backwards): the race order between laps. */
  distance: number;
  /** Tick the current lap started. */
  lapStartTick: number;
  lapTicks: number[];
  /** Tick the car crossed the line after its last lap, or null. */
  finishTick: number | null;
}

export function newProgress(): Progress {
  return { lap: 0, next: 0, distance: 0, lapStartTick: 0, lapTicks: [], finishTick: null };
}

export interface CheckpointEvents {
  checkpoint: number | null;
  lapDone: number | null;
  finished: boolean;
}

/** True when moving from s0 forward by ds (> 0) passes the point `at`. */
function passes(track: Track, s0: number, ds: number, at: number): boolean {
  if (ds <= 0) return false;
  const rel = deltaS(track, s0, at);
  return rel > 0 && rel <= ds;
}

/**
 * Updates the progress for a move from s0 to s1 (one physics step; the move is far shorter than half a lap). `cps` are the
 * checkpoint distances (cps[0] = 0). `laps` = laps of the race; `goTick` = the green light (lap 1 is timed from it).
 */
export function advanceProgress(p: Progress, track: Track, cps: readonly number[], s0: number, s1: number, tick: number, laps: number, goTick: number): CheckpointEvents {
  const out: CheckpointEvents = { checkpoint: null, lapDone: null, finished: false };
  if (p.finishTick !== null) return out;
  const ds = deltaS(track, s0, s1);
  p.distance += ds;
  if (!passes(track, s0, ds, cps[p.next]!)) return out;
  if (p.next !== 0) {
    out.checkpoint = p.next;
    p.next = (p.next + 1) % cps.length;
    return out;
  }
  // The finish line.
  if (p.lap === 0) {
    p.lap = 1;
    p.lapStartTick = goTick;
  } else {
    p.lapTicks.push(tick - p.lapStartTick);
    out.lapDone = p.lap;
    p.lapStartTick = tick;
    if (p.lap >= laps) {
      p.finishTick = tick;
      out.finished = true;
      return out;
    }
    p.lap += 1;
  }
  p.next = cps.length > 1 ? 1 : 0;
  out.checkpoint = 0;
  return out;
}

/** Race order key: finished cars first by finish tick, then the rest by distance driven (further = better). */
export function compareProgress(a: Progress, b: Progress): number {
  if (a.finishTick !== null || b.finishTick !== null) {
    if (a.finishTick === null) return 1;
    if (b.finishTick === null) return -1;
    return a.finishTick - b.finishTick;
  }
  return b.distance - a.distance;
}
