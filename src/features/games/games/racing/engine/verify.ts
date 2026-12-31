import { COUNTDOWN_SECONDS, PHYSICS_HZ, RACE_LIMIT_SECONDS, SNAPSHOT_EVERY_TICKS } from './config.ts';
import { decodeInput } from './input.ts';
import { wrapAngle } from './math.ts';
import { createRace, raceResults, stepRace, type RaceResult, type RaceSettings } from './race.ts';
import { decodeInputs, decodeSnapshots, SNAPSHOT_FIELDS, stateOf, TAPE_VERSION, type RaceTape, type Snapshot } from './tape.ts';
import { TRACKS } from './tracks.ts';
import { getMode } from './modes.ts';
import { VEHICLES } from './vehicles.ts';
import type { CarState } from './vehiclePhysics.ts';

/**
 * RaceVerifier: replays a finished multiplayer race tape with the shared engine and returns the result the replay produces.
 *
 * Piece by piece: the run is replayed from the grid; after every SNAPSHOT_EVERY_TICKS steps the replayed car must match the
 * snapshot the phone recorded at that step (within the small tolerances below), and the replay then continues FROM that snapshot.
 * Why: the phone (Hermes) and the server (V8) may differ in the last bit of Math.sin / atan2; over a whole race such a difference
 * can grow, but over 4 s it stays far below the tolerances. Progress (laps, checkpoints, the finish) is counted by the replay
 * itself and never read from the tape, so a snapshot can only move the car by less than the tolerance.
 *
 * What it cannot prove: that a human drove (a tool-made tape of humanly possible inputs passes), like the Subway verifier.
 */

export interface RunEntry {
  vehicleId: string;
  paint: number;
  /** The player's grid slot (their place in the room's player list). */
  slot: number;
}

export type VerifyFailure = 'bad_settings' | 'bad_vehicle' | 'bad_tape' | 'diverged' | 'not_finished' | 'too_long';

export type VerifyOutcome =
  | { ok: true; result: RaceResult; ticks: number }
  | { ok: false; reason: VerifyFailure; tick?: number; field?: string };

/** Largest difference allowed between the replay and a snapshot, per field (default 0.05). */
const TOLERANCE: Readonly<Record<string, number>> = {
  heading: 0.01,
  pHeading: 0.01,
  nitro: 0.01,
  driftScore: 0.5,
  driftCombo: 1,
  wheelSpin: 10,
};
const DEFAULT_TOLERANCE = 0.05;
/**
 * How much of the tolerance a whole run may use, summed over its snapshots. The last bits of two engines differ by next to nothing; a tape that is a
 * little ahead at every snapshot was written by a program (a third of a second and sixteen drift points in two laps).
 */
export const SLACK = 1;
/** Search hints and visual-only values are taken from the replay, never from the tape. */
const FROM_REPLAY = new Set(['seg', 'px', 'py', 'pz', 'pHeading', 'wheelSpin']);

/** True when the settings are ones a room can have (the database checks the same list). */
export function validSettings(s: RaceSettings): boolean {
  return (
    TRACKS.some((t) => t.id === s.trackId) &&
    [1, 2, 3, 5].includes(s.laps) &&
    getMode(s.mode).id === s.mode &&
    typeof s.nitro === 'boolean'
  );
}

/** Field name where the replayed car and the snapshot differ too much, or null when they agree. */
export function snapshotMismatch(replayed: CarState, snap: CarState): string | null {
  for (const k of SNAPSHOT_FIELDS) {
    if (FROM_REPLAY.has(k)) continue;
    const a = replayed[k],
      b = snap[k];
    if (typeof a === 'boolean' || typeof b === 'boolean') {
      if (a !== b) return k;
      continue;
    }
    const d = k === 'heading' ? Math.abs(wrapAngle(a - b)) : Math.abs(a - b);
    if (!(d <= (TOLERANCE[k] ?? DEFAULT_TOLERANCE))) return k;
  }
  return null;
}

/** The largest difference as a share of what is allowed, 0..1. */
export function snapshotGap(replayed: CarState, snap: CarState): number {
  let most = 0;
  for (const k of SNAPSHOT_FIELDS) {
    if (FROM_REPLAY.has(k)) continue;
    const a = replayed[k],
      b = snap[k];
    if (typeof a === 'boolean' || typeof b === 'boolean') continue;
    const d = k === 'heading' ? Math.abs(wrapAngle(a - b)) : Math.abs(a - b);
    most = Math.max(most, d / (TOLERANCE[k] ?? DEFAULT_TOLERANCE));
  }
  return most;
}

/** Ghost race settings: one car, no car-to-car contact. */
export function ghostSettings(s: RaceSettings): RaceSettings {
  return { ...s, collisions: false, finishWindowSeconds: 0 };
}

export function maxTapeTicks(): number {
  return Math.round((COUNTDOWN_SECONDS + RACE_LIMIT_SECONDS) * PHYSICS_HZ);
}

export function verifyRun(settings: RaceSettings, entry: RunEntry, tape: RaceTape, every = SNAPSHOT_EVERY_TICKS): VerifyOutcome {
  if (!validSettings(settings)) return { ok: false, reason: 'bad_settings' };
  if (!VEHICLES.some((v) => v.id === entry.vehicleId) || !Number.isInteger(entry.slot) || entry.slot < 0 || entry.slot > 7) return { ok: false, reason: 'bad_vehicle' };
  if (!tape || tape.v !== TAPE_VERSION) return { ok: false, reason: 'bad_tape' };
  const codes = decodeInputs(tape.inputs, tape.ticks, maxTapeTicks());
  if (!codes) return { ok: false, reason: tape.ticks > maxTapeTicks() ? 'too_long' : 'bad_tape' };
  const count = Math.floor(codes.length / every);
  const raw = decodeSnapshots(tape.snaps, count);
  if (!raw) return { ok: false, reason: 'bad_tape' };
  const snaps: CarState[] = [];
  for (const s of raw as Snapshot[]) {
    const st = stateOf(s);
    if (!st) return { ok: false, reason: 'bad_tape' };
    snaps.push(st);
  }

  const race = createRace(ghostSettings(settings), [{ id: 'run', vehicleId: entry.vehicleId, paint: entry.paint, slot: entry.slot }], COUNTDOWN_SECONDS);
  const car = race.cars[0]!;
  let slack = 0;
  for (let t = 1; t <= codes.length; t++) {
    stepRace(race, { run: decodeInput(codes[t - 1]!) });
    if (car.progress.finishTick !== null) {
      // The tape ends at the finish (a step or two of slack for the phone's last frame).
      if (codes.length - t > 2) return { ok: false, reason: 'bad_tape', tick: t };
      return { ok: true, result: raceResults(race)[0]!, ticks: t };
    }
    if (t % every === 0) {
      const snap = snaps[t / every - 1]!;
      const field = snapshotMismatch(car.state, snap);
      if (field) return { ok: false, reason: 'diverged', tick: t, field };
      slack += snapshotGap(car.state, snap);
      if (slack > SLACK) return { ok: false, reason: 'diverged', tick: t, field: 'sum' };
      const keep: Partial<CarState> = {};
      for (const k of FROM_REPLAY) (keep as Record<string, unknown>)[k] = car.state[k as keyof CarState];
      Object.assign(car.state, snap, keep);
    }
  }
  return { ok: false, reason: 'not_finished' };
}

/** The room settings as the database stores them (racing_race migration, `_game_settings`). */
export interface RoomRaceSettings {
  track: string;
  laps: number;
  mode: string;
  nitro: boolean;
}

export function raceSettingsOf(room: RoomRaceSettings): RaceSettings {
  return { trackId: room.track, laps: room.laps, mode: getMode(room.mode).id === room.mode ? (room.mode as RaceSettings['mode']) : 'classic', nitro: room.nitro, collisions: false, finishWindowSeconds: 0 };
}

/**
 * What the racing-verify Edge Function calls. `room` and `slot` come from the database (racing_submit_open), `car` and `tape` from
 * the phone; anything malformed is refused before the replay.
 */
export function verifySubmission(room: unknown, slot: unknown, car: unknown, tape: unknown): VerifyOutcome {
  const r = room as Partial<RoomRaceSettings> | null;
  if (!r || typeof r !== 'object' || typeof r.track !== 'string' || typeof r.laps !== 'number' || typeof r.mode !== 'string' || typeof r.nitro !== 'boolean') {
    return { ok: false, reason: 'bad_settings' };
  }
  if (getMode(r.mode).id !== r.mode) return { ok: false, reason: 'bad_settings' };
  const c = car as { vehicleId?: unknown; paint?: unknown } | null;
  if (!c || typeof c !== 'object' || typeof c.vehicleId !== 'string' || typeof slot !== 'number') return { ok: false, reason: 'bad_vehicle' };
  const paint = typeof c.paint === 'number' && Number.isInteger(c.paint) && c.paint >= 0 && c.paint < 64 ? c.paint : 0;
  const t = tape as Partial<RaceTape> | null;
  if (!t || typeof t !== 'object' || typeof t.inputs !== 'string' || typeof t.snaps !== 'string' || typeof t.ticks !== 'number' || typeof t.v !== 'number') {
    return { ok: false, reason: 'bad_tape' };
  }
  return verifyRun(raceSettingsOf(r as RoomRaceSettings), { vehicleId: c.vehicleId, paint, slot }, t as RaceTape);
}
