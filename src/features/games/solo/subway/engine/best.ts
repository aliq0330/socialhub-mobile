import type { RunResult } from './session.ts';

/** Local best time of the Subway Game. Only a full run that beat the ghost counts: practice from a checkpoint and lost runs never do. */
export const BEST_KEY = 'games.solo.subway.best.v1';
const MAX_SECONDS = 600;

/** Whatever was stored (older app, damaged value) becomes a valid best time or `null`. */
export function parseBest(raw: string | null | undefined): number | null {
  if (typeof raw !== 'string') return null;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 && n < MAX_SECONDS ? Math.round(n * 1000) / 1000 : null;
}

export function serializeBest(seconds: number): string {
  return (Math.round(seconds * 1000) / 1000).toFixed(3);
}

/** True when this result is a full, won run (the only kind that can set a best time). */
export function countsForBest(result: RunResult): boolean {
  return result.won && !result.practice && !result.reason;
}

export function improveBest(best: number | null, result: RunResult): { best: number | null; isNew: boolean } {
  if (!countsForBest(result)) return { best, isNew: false };
  const time = Math.round(result.time * 1000) / 1000;
  if (best === null || time < best) return { best: time, isNew: true };
  return { best, isNew: false };
}
