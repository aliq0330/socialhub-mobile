/** How one engine did with so many people: the numbers of the trial (docs/ENGINE-TRIAL.md). */
export interface Row {
  count: number;
  /** Pictures a second. */
  fps: number;
  /** One picture in a hundred took longer than this (ms). */
  slow: number;
  /** The longest picture (ms). */
  longest: number;
  /** What the engine itself needed for a picture, without waiting for the screen (ms). */
  work: number;
}
export type Way = 'app' | 'web' | 'godot';
export const WAYS: readonly Way[] = ['app', 'web', 'godot'];
/** So many people, one after the other. */
export const STAGES = [8, 16, 32] as const;
/** The first seconds after people came are not counted: their pictures go to the chip then. */
export const SETTLE_MS = 2500;
export const STAGE_MS = 10_000;
/** Longer than this the app was not in front. */
const AWAY_MS = 4000;

const tenth = (n: number): number => Math.round(n * 10) / 10;

export function rowOf(count: number, gaps: readonly number[], works: readonly number[]): Row {
  const g = gaps.filter((ms) => ms > 0 && ms < AWAY_MS).sort((a, b) => a - b);
  const sum = g.reduce((a, b) => a + b, 0);
  return {
    count,
    fps: sum > 0 ? tenth((g.length * 1000) / sum) : 0,
    slow: tenth(g[Math.min(g.length - 1, Math.floor(g.length * 0.99))] ?? 0),
    longest: tenth(g[g.length - 1] ?? 0),
    work: works.length ? tenth(works.reduce((a, b) => a + b, 0) / works.length) : 0,
  };
}

/** The trial itself: says how many people are wanted now, takes every picture, and gives the rows at the end. */
export function createTrial(onCount: (count: number) => void, onEnd: (rows: Row[]) => void) {
  const rows: Row[] = [];
  let stage = 0;
  let begun = -1;
  let gaps: number[] = [];
  let works: number[] = [];
  onCount(STAGES[0]);
  return {
    get stage() { return stage; },
    frame(now: number, gap: number, work: number): void {
      if (stage >= STAGES.length) return;
      if (begun < 0) begun = now;
      const t = now - begun;
      if (t > SETTLE_MS) { gaps.push(gap); works.push(work); }
      if (t < SETTLE_MS + STAGE_MS) return;
      rows.push(rowOf(STAGES[stage]!, gaps, works));
      gaps = []; works = []; begun = -1; stage += 1;
      if (stage < STAGES.length) onCount(STAGES[stage]!);
      else onEnd(rows);
    },
  };
}

/** What a page sends to the app: only the right shape is believed. */
export function rowsFrom(text: string): { way: Way; rows: Row[] } | null {
  try {
    const m = JSON.parse(text) as { way?: unknown; rows?: unknown };
    if (!WAYS.includes(m.way as Way) || !Array.isArray(m.rows) || m.rows.length !== STAGES.length) return null;
    const rows = m.rows.map((r: Partial<Record<keyof Row, unknown>>) => {
      const n = (k: keyof Row) => { const v = r[k]; if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) throw new Error(k); return v; };
      return { count: n('count'), fps: n('fps'), slow: n('slow'), longest: n('longest'), work: n('work') };
    });
    return { way: m.way as Way, rows };
  } catch {
    return null;
  }
}
