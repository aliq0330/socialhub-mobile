import type { RaceResult } from './race.ts';

/**
 * Personal best times of the practice mode, per circuit and lap count, kept on this phone (AsyncStorage). They are never sent
 * as a score and never shown as a ranking (RULES.md J.1 / J.9): a client-measured time is not trusted.
 */
export const BEST_KEY = 'games.racing.best.v1';

export interface BestEntry {
  timeMs: number;
  bestLapMs: number | null;
  vehicleId: string;
}
export type BestTable = Record<string, BestEntry>;

export const bestKey = (trackId: string, laps: number, mode: string): string => `${trackId}:${laps}:${mode}`;

const MAX_MS = 60 * 60 * 1000;

/** Whatever was stored (older app, damaged value) becomes a valid table. */
export function parseBestTable(raw: string | null | undefined): BestTable {
  if (typeof raw !== 'string') return {};
  try {
    const v = JSON.parse(raw) as unknown;
    if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
    const out: BestTable = {};
    for (const [k, e] of Object.entries(v as Record<string, unknown>)) {
      const o = e as Partial<BestEntry> | null;
      if (!o || typeof o.timeMs !== 'number' || !(o.timeMs > 0) || o.timeMs > MAX_MS || typeof o.vehicleId !== 'string') continue;
      out[k] = { timeMs: Math.round(o.timeMs), bestLapMs: typeof o.bestLapMs === 'number' && o.bestLapMs > 0 ? Math.round(o.bestLapMs) : null, vehicleId: o.vehicleId };
    }
    return out;
  } catch {
    return {};
  }
}

/** The table with this result in it, and whether it was a new best (only finished runs count). */
export function improveBestTable(table: BestTable, key: string, result: RaceResult): { table: BestTable; isNew: boolean } {
  if (!result.finished || result.timeMs === null) return { table, isNew: false };
  const old = table[key];
  if (old && old.timeMs <= result.timeMs) return { table, isNew: false };
  return { table: { ...table, [key]: { timeMs: result.timeMs, bestLapMs: result.bestLapMs, vehicleId: result.vehicleId } }, isNew: true };
}

/** m:ss.mmm (or s.mmm under a minute) with fixed digits, for timers; locale-independent digits like a stopwatch. */
export function formatLapTime(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms) || ms < 0) return '-:--.---';
  const total = Math.round(ms);
  const m = Math.floor(total / 60000);
  const s = Math.floor((total % 60000) / 1000);
  const r = total % 1000;
  return `${m}:${String(s).padStart(2, '0')}.${String(r).padStart(3, '0')}`;
}
