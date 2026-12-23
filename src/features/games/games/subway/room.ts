import { formatNumber } from '../../../../core/i18n/format.ts';
import type { Language } from '../../../../core/i18n/languages.ts';

import { mapPerson } from '../../engine/mappers.ts';
import type { Person } from '../../engine/types.ts';
import { readSetup } from './engine/race.ts';
import { isCourse, isLevel, type CourseId, type LevelId, type RunSetup } from './engine/rules.ts';

/**
 * The race as the server describes it (migration 20270125000000_wind_couriers.sql, `_subway_view`) and its leaderboards
 * (`subway_leaderboard`). Raw JSON -> typed objects, defensively; plus the small clock helpers the race screen needs.
 */

export type RiderStatus = 'racing' | 'finished' | 'dnf' | 'left';
export const LEADERBOARD_PERIODS = ['day', 'week', 'year', 'all'] as const;
export type SubwayPeriod = (typeof LEADERBOARD_PERIODS)[number];
export type SubwayMode = 'solo' | 'race';

/** One leaderboard: alone or in races, of one course and level, in one period. */
export interface SubwayBoardKey { mode: SubwayMode; period: SubwayPeriod; course: CourseId; level: LevelId }

export interface SubwayRun {
  userId: string;
  status: RiderStatus;
  /** Verified race time (ms), only once finished. */
  timeMs: number | null;
  attempts: number | null;
  /** Place among the finishers (equal times share it), only after the race. */
  place: number | null;
}

export interface SubwayRaceView {
  /** The course, the level and the number the obstacles are drawn from; `null` when this app does not know them (an older app). */
  setup: RunSetup | null;
  /** Server time of the green light. */
  startAt: string | null;
  /** The race clock may not pass this (ms): 3 minutes, or one minute after the first rider finished. */
  cutMs: number;
  limitMs: number;
  runs: SubwayRun[];
}

type J = Record<string, unknown>;
const obj = (v: unknown): J => (v && typeof v === 'object' && !Array.isArray(v) ? (v as J) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const numOrNull = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const STATUSES: readonly RiderStatus[] = ['racing', 'finished', 'dnf', 'left'];

export function subwayView(raw: unknown): SubwayRaceView {
  const v = obj(raw);
  return {
    setup: readSetup(v),
    startAt: typeof v.start_at === 'string' ? v.start_at : null,
    cutMs: numOrNull(v.cut_ms) ?? 180000,
    limitMs: numOrNull(v.limit_ms) ?? 180000,
    runs: arr(v.runs)
      .map((x) => {
        const r = obj(x);
        const status = STATUSES.includes(r.status as RiderStatus) ? (r.status as RiderStatus) : 'racing';
        return { userId: typeof r.user_id === 'string' ? r.user_id : '', status, timeMs: numOrNull(r.time_ms), attempts: numOrNull(r.attempts), place: numOrNull(r.place) };
      })
      .filter((r) => r.userId !== ''),
  };
}

const ORDER: Record<RiderStatus, number> = { finished: 0, racing: 1, dnf: 2, left: 3 };

/** Finishers by time, then the riders still on the line, then those who gave up, then those who left. */
export function standings(runs: readonly SubwayRun[]): SubwayRun[] {
  return [...runs].sort((a, b) => ORDER[a.status] - ORDER[b.status] || (a.timeMs ?? 0) - (b.timeMs ?? 0));
}

/** Seconds since the green light on the server clock (negative during the countdown). `offset` = device clock - server clock. */
export function raceSecond(startAt: string | null, offset: number, now: number): number | null {
  if (!startAt) return null;
  const s = Date.parse(startAt);
  return Number.isFinite(s) ? (now - offset - s) / 1000 : null;
}

export type CountdownCue = 'ready' | '3' | '2' | '1' | 'go' | null;

/** What the big countdown shows `second` seconds from the start: "get ready", 3-2-1, "go" for one second, then nothing. */
export function countdownCue(second: number | null): CountdownCue {
  if (second === null) return 'ready';
  if (second < -3) return 'ready';
  if (second < -2) return '3';
  if (second < -1) return '2';
  if (second < 0) return '1';
  if (second < 1) return 'go';
  return null;
}

export interface SubwayBoardEntry {
  rank: number;
  user: Person | null;
  userId: string;
  timeMs: number;
  attempts: number;
  at: string;
  isMe: boolean;
}

export interface SubwayBoard {
  mode: SubwayMode;
  course: CourseId;
  level: LevelId;
  period: SubwayPeriod;
  /** Start of the period (midnight Europe/Istanbul), null for all time. */
  since: string | null;
  total: number;
  entries: SubwayBoardEntry[];
  /** My own row, also when it is outside the list. */
  me: { rank: number; timeMs: number; attempts: number } | null;
}

export function mapSubwayBoard(raw: unknown): SubwayBoard {
  const v = obj(raw);
  const me = obj(v.me);
  return {
    mode: v.mode === 'race' ? 'race' : 'solo',
    course: isCourse(v.course) ? v.course : 'canyon',
    level: isLevel(v.level) ? v.level : 'easy',
    period: LEADERBOARD_PERIODS.includes(v.period as SubwayPeriod) ? (v.period as SubwayPeriod) : 'day',
    since: typeof v.since === 'string' ? v.since : null,
    total: numOrNull(v.total) ?? 0,
    entries: arr(v.entries).map((x) => {
      const e = obj(x);
      return {
        rank: numOrNull(e.rank) ?? 0,
        user: mapPerson(e.user),
        userId: typeof e.user_id === 'string' ? e.user_id : '',
        timeMs: numOrNull(e.time_ms) ?? 0,
        attempts: numOrNull(e.attempts) ?? 1,
        at: typeof e.at === 'string' ? e.at : '',
        isMe: e.is_me === true,
      };
    }),
    me: numOrNull(me.rank) !== null ? { rank: numOrNull(me.rank)!, timeMs: numOrNull(me.time_ms) ?? 0, attempts: numOrNull(me.attempts) ?? 1 } : null,
  };
}

/** What the verifier answered for a run. `best` holds my best times (ms) per period after it was recorded. */
export interface SubwaySubmitResult {
  timeMs: number;
  attempts: number;
  won: boolean;
  recorded: boolean;
  best: Partial<Record<SubwayPeriod, number | null>> | null;
}

export function mapSubmitResult(raw: unknown): SubwaySubmitResult {
  const v = obj(raw);
  const best = v.best && typeof v.best === 'object' ? (v.best as Partial<Record<SubwayPeriod, number | null>>) : null;
  return { timeMs: numOrNull(v.time_ms) ?? 0, attempts: numOrNull(v.attempts) ?? 1, won: v.won === true, recorded: v.recorded === true, best };
}

/** A race time for people: `38,908` / `38.908` under a minute, `1:05,210` / `1:05.210` above (decimal mark of the language). */
export function formatRaceTime(ms: number, language?: Language): string {
  const whole = Math.max(0, Math.round(ms));
  const m = Math.floor(whole / 60000);
  const s = (whole - m * 60000) / 1000;
  const sec = formatNumber(s, { minimumFractionDigits: 3, maximumFractionDigits: 3, minimumIntegerDigits: m > 0 ? 2 : 1 }, language);
  return m > 0 ? `${m}:${sec}` : sec;
}
