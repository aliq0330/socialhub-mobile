import type { RunResult } from './session.ts';

/**
 * Run counters, kept on this phone only (like the best times): how many runs were played and how many of them were finished before the rival
 * courier. Nothing here is ever sent anywhere.
 */
export const STATS_KEY = 'games.solo.subway.stats.v1';

export interface SubwayStats {
  runs: number;
  wins: number;
}

export const EMPTY_STATS: SubwayStats = { runs: 0, wins: 0 };

const MAX_COUNT = 1_000_000;
const count = (v: unknown): number => (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= MAX_COUNT ? v : 0);

/** Whatever was stored (older app, damaged value) becomes valid counters. `wins` can never exceed `runs`. */
export function parseStats(raw: string | null | undefined): SubwayStats {
  if (typeof raw !== 'string') return EMPTY_STATS;
  try {
    const v = JSON.parse(raw) as { runs?: unknown; wins?: unknown } | null;
    if (!v || typeof v !== 'object') return EMPTY_STATS;
    const runs = count(v.runs);
    return { runs, wins: Math.min(count(v.wins), runs) };
  } catch {
    return EMPTY_STATS;
  }
}

/** The counters after one run. */
export function addRun(stats: SubwayStats, result: RunResult): SubwayStats {
  return { runs: Math.min(stats.runs + 1, MAX_COUNT), wins: Math.min(stats.wins + (result.won ? 1 : 0), MAX_COUNT) };
}

/** Share of runs that were finished, 0..1; `null` before the first run. */
export function winRate(stats: SubwayStats): number | null {
  return stats.runs > 0 ? stats.wins / stats.runs : null;
}
