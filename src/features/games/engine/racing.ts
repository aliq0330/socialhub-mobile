/**
 * SocialHub Racing in a game room as the server describes it (migration 20261212100000_racing_race.sql, `_racing_view`).
 * Raw JSON -> typed objects, defensively. The race itself runs in src/features/games/racing (engine + 3D); this is only the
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
}

type J = Record<string, unknown>;
const obj = (v: unknown): J => (v && typeof v === 'object' && !Array.isArray(v) ? (v as J) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const numOrNull = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const STATUSES: readonly DriverStatus[] = ['racing', 'finished', 'dnf', 'left'];
const MODES: readonly RacingModeId[] = ['classic', 'nitro', 'drift'];
export const RACING_TRACK_IDS = ['city_night', 'coastal_highway', 'mountain_pass'] as const;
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
          place: numOrNull(r.place),
        };
      })
      .filter((r) => r.userId !== ''),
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
