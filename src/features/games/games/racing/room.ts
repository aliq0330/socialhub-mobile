import { mapPerson } from '../../engine/mappers.ts';
import type { Person } from '../../engine/types.ts';

/**
 * SocialHub Racing in a game room as the server describes it (migrations 20261212100000_racing_race.sql,
 * 20261213000000_racing_boards.sql, 20261214000000_racing_lobby.sql and 20261215000000_racing_rewards.sql: `_racing_view`,
 * `racing_leaderboard`, `racing_history`, the lobby's cars, my reward of the race).
 * Raw JSON -> typed objects, defensively. The race itself runs in src/features/games/games/racing (engine + 3D); this is only the
 * room's view of it: settings, every driver's slot and status, verified results and places.
 */

export type DriverStatus = 'racing' | 'finished' | 'dnf' | 'left';
export type RacingModeId = 'classic' | 'nitro' | 'drift';

export interface RacingRoomSettings {
  track: string;
  laps: number;
  mode: RacingModeId;
  nitro: boolean;
}

export interface RacingRun {
  userId: string;
  /** Grid slot (0-based place in the player list); the verifier replays on the same slot. */
  slot: number;
  status: DriverStatus;
  /** Verified by the server's replay, only once finished. */
  timeMs: number | null;
  bestLapMs: number | null;
  driftScore: number | null;
  vehicleId: string | null;
  /** Server race clock (ms) when the driver's phone said it crossed the line (phase 3), null before or from an older server. */
  crossedMs: number | null;
  /** Place among the finishers (equal results share it), only after the race. */
  place: number | null;
}

export interface RacingRaceView {
  /** Server time of the green light. */
  startAt: string | null;
  /** The race clock may not pass this (ms): 10 minutes, or one minute after the first driver finished. */
  cutMs: number;
  limitMs: number;
  settings: RacingRoomSettings;
  runs: RacingRun[];
  /** The car each driver chose in the lobby (phase 4; locked while the race runs). A driver without one drives the phone's car. */
  cars: Record<string, RacingCarChoice>;
  /** What the server booked for ME once the race completed (phase 6), null before that or from an older server. */
  reward: RacingReward | null;
}

/** My reward of one race, as the server booked it (game_sessions_racing_award). The phone never computes it. */
export interface RacingReward {
  xp: number;
  coins: number;
  /** +25 XP for the first finished race of the day. */
  firstToday: boolean;
  /** The daily limit of rewarded races was reached: the race counted but gave nothing. */
  capped: boolean;
  levelBefore: number;
  levelAfter: number;
  /** Days in a row with a race, this one included. */
  streak: number;
}

/** A driver's car and paint as the lobby stored it (racing_set_car). */
export interface RacingCarChoice {
  vehicleId: string;
  paint: number;
}

type J = Record<string, unknown>;
const obj = (v: unknown): J => (v && typeof v === 'object' && !Array.isArray(v) ? (v as J) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const numOrNull = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const STATUSES: readonly DriverStatus[] = ['racing', 'finished', 'dnf', 'left'];
const MODES: readonly RacingModeId[] = ['classic', 'nitro', 'drift'];
export const RACING_TRACK_IDS = ['city_night', 'coastal_highway', 'mountain_pass', 'neo_city', 'canyon_rise', 'desert_mirage'] as const;
export const RACING_LAPS = [1, 2, 3, 5] as const;

export function racingSettings(raw: unknown): RacingRoomSettings {
  const s = obj(raw);
  return {
    track: (RACING_TRACK_IDS as readonly string[]).includes(s.track as string) ? (s.track as string) : 'city_night',
    laps: (RACING_LAPS as readonly number[]).includes(s.laps as number) ? (s.laps as number) : 3,
    mode: MODES.includes(s.mode as RacingModeId) ? (s.mode as RacingModeId) : 'classic',
    nitro: s.nitro !== false,
  };
}

/** `{<user id>: {vehicle_id, paint}}` from game_state's `lobby.cars` or the race view's `cars`; malformed entries are dropped. */
export function racingCars(raw: unknown): Record<string, RacingCarChoice> {
  const out: Record<string, RacingCarChoice> = {};
  for (const [user, v] of Object.entries(obj(raw))) {
    const c = obj(v);
    const paint = numOrNull(c.paint) ?? 0;
    if (typeof c.vehicle_id === 'string' && /^[a-z][a-z0-9_]{1,30}$/.test(c.vehicle_id) && Number.isInteger(paint) && paint >= 0 && paint < 64) {
      out[user] = { vehicleId: c.vehicle_id, paint };
    }
  }
  return out;
}

export function racingReward(raw: unknown): RacingReward | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = obj(raw);
  const d = obj(r.detail);
  const xp = numOrNull(r.xp);
  const coins = numOrNull(r.coins);
  if (xp === null || coins === null || xp < 0) return null;
  const before = numOrNull(d.level_before) ?? 1;
  return {
    xp,
    coins,
    firstToday: d.first_today === true,
    capped: d.capped === true,
    levelBefore: before,
    levelAfter: Math.max(before, numOrNull(d.level_after) ?? before),
    streak: Math.max(0, numOrNull(d.streak) ?? 0),
  };
}

export function racingView(raw: unknown): RacingRaceView {
  const v = obj(raw);
  return {
    startAt: typeof v.start_at === 'string' ? v.start_at : null,
    cutMs: numOrNull(v.cut_ms) ?? 600000,
    limitMs: numOrNull(v.limit_ms) ?? 600000,
    settings: racingSettings(v.settings),
    runs: arr(v.runs)
      .map((x, i) => {
        const r = obj(x);
        return {
          userId: typeof r.user_id === 'string' ? r.user_id : '',
          slot: numOrNull(r.slot) ?? i,
          status: STATUSES.includes(r.status as DriverStatus) ? (r.status as DriverStatus) : 'racing',
          timeMs: numOrNull(r.time_ms),
          bestLapMs: numOrNull(r.best_lap_ms),
          driftScore: numOrNull(r.drift_score),
          vehicleId: typeof r.vehicle_id === 'string' ? r.vehicle_id : null,
          crossedMs: numOrNull(r.crossed_ms),
          place: numOrNull(r.place),
        };
      })
      .filter((r) => r.userId !== ''),
    cars: racingCars(v.cars),
    reward: racingReward(v.reward),
  };
}

const ORDER: Record<DriverStatus, number> = { finished: 0, racing: 1, dnf: 2, left: 3 };

/** Finishers first (by place when the server gave one, else by time, or drift score in drift mode), then the others. */
export function racingStandings(runs: readonly RacingRun[], mode: RacingModeId): RacingRun[] {
  return [...runs].sort((a, b) => {
    const o = ORDER[a.status] - ORDER[b.status];
    if (o) return o;
    if (a.place !== null && b.place !== null && a.place !== b.place) return a.place - b.place;
    if (mode === 'drift' && a.status === 'finished' && (b.driftScore ?? 0) !== (a.driftScore ?? 0)) return (b.driftScore ?? 0) - (a.driftScore ?? 0);
    return (a.timeMs ?? 0) - (b.timeMs ?? 0) || a.slot - b.slot;
  });
}

/** What racing-verify answered: the replay's numbers. */
export interface RacingSubmitResult {
  timeMs: number;
  bestLapMs: number | null;
  driftScore: number;
}

export function mapRacingSubmit(raw: unknown): RacingSubmitResult {
  const v = obj(raw);
  return { timeMs: numOrNull(v.time_ms) ?? 0, bestLapMs: numOrNull(v.best_lap_ms), driftScore: numOrNull(v.drift_score) ?? 0 };
}

// --- leaderboards and history (phase 3) -------------------------------------------------------------------------------------

export const RACING_PERIODS = ['day', 'week', 'year', 'all'] as const;
export type RacingPeriod = (typeof RACING_PERIODS)[number];
export const RACING_MODES: readonly RacingModeId[] = MODES;

/** One leaderboard: a circuit, a number of laps and a mode (times on different boards are not comparable). */
export interface RacingBoardKey {
  track: string;
  laps: number;
  mode: RacingModeId;
}

export interface RacingBoardEntry {
  rank: number;
  user: Person | null;
  userId: string;
  timeMs: number;
  bestLapMs: number | null;
  driftScore: number;
  vehicleId: string | null;
  at: string;
  isMe: boolean;
}

export interface RacingBoard extends RacingBoardKey {
  period: RacingPeriod;
  /** Start of the period (midnight Europe/Istanbul), null for all time. */
  since: string | null;
  total: number;
  entries: RacingBoardEntry[];
  /** My own best on this board in the period, also when it is outside the list. */
  me: { rank: number; timeMs: number; bestLapMs: number | null; driftScore: number; vehicleId: string | null } | null;
}

/** The board key as the server accepts it (unknown values fall back to the defaults). */
export function racingBoardKey(raw: { track?: unknown; laps?: unknown; mode?: unknown }): RacingBoardKey {
  const s = racingSettings({ track: raw.track, laps: typeof raw.laps === 'string' ? Number(raw.laps) : raw.laps, mode: raw.mode });
  return { track: s.track, laps: s.laps, mode: s.mode };
}

export function mapRacingBoard(raw: unknown): RacingBoard {
  const v = obj(raw);
  const me = obj(v.me);
  const key = racingBoardKey(v);
  return {
    ...key,
    period: RACING_PERIODS.includes(v.period as RacingPeriod) ? (v.period as RacingPeriod) : 'week',
    since: typeof v.since === 'string' ? v.since : null,
    total: numOrNull(v.total) ?? 0,
    entries: arr(v.entries).map((x) => {
      const e = obj(x);
      return {
        rank: numOrNull(e.rank) ?? 0,
        user: mapPerson(e.user),
        userId: typeof e.user_id === 'string' ? e.user_id : '',
        timeMs: numOrNull(e.time_ms) ?? 0,
        bestLapMs: numOrNull(e.best_lap_ms),
        driftScore: numOrNull(e.drift_score) ?? 0,
        vehicleId: typeof e.vehicle_id === 'string' ? e.vehicle_id : null,
        at: typeof e.at === 'string' ? e.at : '',
        isMe: e.is_me === true,
      };
    }),
    me:
      numOrNull(me.rank) !== null
        ? { rank: numOrNull(me.rank)!, timeMs: numOrNull(me.time_ms) ?? 0, bestLapMs: numOrNull(me.best_lap_ms), driftScore: numOrNull(me.drift_score) ?? 0, vehicleId: typeof me.vehicle_id === 'string' ? me.vehicle_id : null }
        : null,
  };
}

/** One of my finished races. */
export interface RacingHistoryItem extends RacingBoardKey {
  sessionId: string;
  at: string;
  drivers: number;
  status: DriverStatus;
  place: number | null;
  timeMs: number | null;
  bestLapMs: number | null;
  driftScore: number | null;
  vehicleId: string | null;
  /** The winner (null when nobody finished); `user` is null for a blocked user. */
  winner: { userId: string; user: Person | null; timeMs: number | null; driftScore: number | null } | null;
}

export function mapRacingHistory(raw: unknown): RacingHistoryItem[] {
  return arr(raw)
    .map((x) => {
      const h = obj(x);
      const w = obj(h.winner);
      return {
        ...racingBoardKey(h),
        sessionId: typeof h.session_id === 'string' ? h.session_id : '',
        at: typeof h.at === 'string' ? h.at : '',
        drivers: numOrNull(h.drivers) ?? 0,
        status: STATUSES.includes(h.status as DriverStatus) ? (h.status as DriverStatus) : 'dnf',
        place: numOrNull(h.place),
        timeMs: numOrNull(h.time_ms),
        bestLapMs: numOrNull(h.best_lap_ms),
        driftScore: numOrNull(h.drift_score),
        vehicleId: typeof h.vehicle_id === 'string' ? h.vehicle_id : null,
        winner: typeof w.user_id === 'string' ? { userId: w.user_id, user: mapPerson(w.user), timeMs: numOrNull(w.time_ms), driftScore: numOrNull(w.drift_score) } : null,
      };
    })
    .filter((h) => h.sessionId !== '');
}
