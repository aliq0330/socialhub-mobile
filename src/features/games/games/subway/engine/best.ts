import { COURSE_IDS, isCourse, isLevel, LEVEL_IDS, type CourseId, type LevelId } from './rules.ts';
import type { RunResult } from './session.ts';

/** The best time and the stars of every course and level, kept on this phone only. */
export const BEST_KEY = 'games.solo.subway.best.v2';
export interface Best { time: number; stars: number }
export type BestTable = Readonly<Partial<Record<string, Best>>>;
export const NO_BEST: BestTable = {};
export const bestKey = (course: CourseId, level: LevelId): string => `${course}:${level}`;
/** Three stars on every level of every course. */
export const ALL_STARS = COURSE_IDS.length * LEVEL_IDS.length * 3;

/** Whatever was stored (older app, damaged value) becomes a valid table. */
export function parseBest(raw: string | null | undefined): BestTable {
  if (typeof raw !== 'string') return NO_BEST;
  try {
    const v = JSON.parse(raw) as unknown;
    if (!v || typeof v !== 'object') return NO_BEST;
    const out: Record<string, Best> = {};
    for (const [key, x] of Object.entries(v)) {
      const [course, level] = key.split(':');
      const { time, stars } = (x ?? {}) as { time?: unknown; stars?: unknown };
      if (!isCourse(course) || !isLevel(level) || typeof time !== 'number' || !(time > 0 && time < 600)) continue;
      out[key] = { time: Math.round(time * 1000) / 1000, stars: typeof stars === 'number' && Number.isInteger(stars) && stars >= 1 && stars <= 3 ? stars : 1 };
    }
    return out;
  } catch {
    return NO_BEST;
  }
}

/** Only a finished run counts; the time and the stars get better each on their own. */
export function improveBest(table: BestTable, r: RunResult): { table: BestTable; isNew: boolean } {
  if (!r.finished) return { table, isNew: false };
  const key = bestKey(r.setup.course, r.setup.level);
  const old = table[key];
  const time = Math.round(r.time * 1000) / 1000;
  const isNew = !old || time < old.time;
  if (old && !isNew && r.stars <= old.stars) return { table, isNew: false };
  return { table: { ...table, [key]: { time: isNew ? time : old!.time, stars: Math.max(old?.stars ?? 0, r.stars) } }, isNew };
}

export const starCount = (table: BestTable): number => Object.values(table).reduce((n, b) => n + (b?.stars ?? 0), 0);
