import { advanceProgress, compareProgress, newProgress, type Progress } from './checkpoints.ts';
import { collideCars, type CarBody } from './collision.ts';
import { COUNTDOWN_SECONDS, PHYSICS_HZ } from './config.ts';
import { NO_INPUT, stopInput, type CarInput } from './input.ts';
import { getMode, type RaceModeId } from './modes.ts';
import { checkpointDistances, getTrack, getTrackDef, type TrackDef } from './tracks.ts';
import type { Track } from './trackGeometry.ts';
import { placeCar, stepVehicle, type CarState, type PhysicsRules } from './vehiclePhysics.ts';
import { getVehicle, type VehicleSpec } from './vehicles.ts';

/**
 * RacingEngine: one race as a pure, deterministic state machine. `createRace` lines the cars up on the grid; `stepRace` advances
 * every car by one fixed physics step with the inputs of that step, resolves collisions, counts checkpoints and laps, and
 * reports events (for effects and sounds). Phases: countdown (3-2-1, cars held) -> racing -> finished.
 *
 * The same code runs the solo practice now and is written to run on the race server later (docs/RACING-GAME.md §4): the server
 * steps it with the inputs it received, clients predict their own car with it and draw the others from server snapshots.
 */

export interface RaceSettings {
  trackId: string;
  laps: number;
  mode: RaceModeId;
  nitro: boolean;
  collisions: boolean;
  /** After the first car finishes, the others get this long to finish (s). */
  finishWindowSeconds: number;
}

export const DEFAULT_SETTINGS: RaceSettings = { trackId: 'city_night', laps: 3, mode: 'classic', nitro: true, collisions: true, finishWindowSeconds: 30 };

export interface RacerEntry {
  id: string;
  vehicleId: string;
  paint: number;
  /** Grid slot; defaults to the entry's index. A ghost race runs one car per phone, on that player's own slot. */
  slot?: number;
}

export interface RaceCar extends CarBody {
  paint: number;
  progress: Progress;
  /** Grid slot (0 = pole). */
  slot: number;
  topSpeed: number;
  /** Place in the race order right now (1-based). */
  position: number;
  nitroUsedTicks: number;
  wallHits: number;
}

export type RaceEventType = 'go' | 'wall' | 'car' | 'land' | 'checkpoint' | 'lap' | 'finish' | 'respawn' | 'driftStart' | 'driftEnd' | 'driftBanked' | 'driftLost' | 'nitroStart';

export interface RaceEvent {
  type: RaceEventType;
  carId: string;
  /** Strength (impact speed, landing speed, drift points, lap number, checkpoint index). */
  value: number;
  x: number;
  y: number;
  z: number;
  otherId?: string;
}

export type RacePhase = 'countdown' | 'racing' | 'finished';

export interface RaceState {
  settings: RaceSettings;
  def: TrackDef;
  track: Track;
  checkpoints: number[];
  cars: RaceCar[];
  tick: number;
  phase: RacePhase;
  /** Tick of the green light. */
  goTick: number;
  /** Tick the race closes (set when the first car finishes). */
  closeTick: number | null;
  /** Events of the last step only. */
  events: RaceEvent[];
  rules: PhysicsRules;
}

/** Grid slots: two columns, 8 m between rows, staggered, behind the line. */
export function gridSlot(track: Track, slot: number): { s: number; lat: number } {
  const row = Math.floor(slot / 2),
    col = slot % 2;
  const width = track.width[0]!;
  return { s: track.length - 10 - row * 8 - col * 4, lat: (col === 0 ? -1 : 1) * width * 0.22 };
}

export function createRace(settings: RaceSettings, entries: readonly RacerEntry[], countdownSeconds = COUNTDOWN_SECONDS): RaceState {
  const def = getTrackDef(settings.trackId);
  const track = getTrack(def.id);
  const cars: RaceCar[] = entries.map((e, index) => {
    const slot = e.slot ?? index;
    const g = gridSlot(track, slot);
    const spec: VehicleSpec = getVehicle(e.vehicleId);
    const state: CarState = placeCar(track, g.s, g.lat);
    if (!settings.nitro) state.nitro = 0;
    return { id: e.id, spec, state, paint: e.paint, progress: newProgress(), slot, topSpeed: 0, position: slot + 1, nitroUsedTicks: 0, wallHits: 0 };
  });
  return {
    settings,
    def,
    track,
    checkpoints: checkpointDistances(def, track),
    cars,
    tick: 0,
    phase: countdownSeconds > 0 ? 'countdown' : 'racing',
    goTick: Math.round(countdownSeconds * PHYSICS_HZ),
    closeTick: null,
    events: [],
    rules: { mode: getMode(settings.mode), nitroEnabled: settings.nitro },
  };
}

/** Seconds left on the countdown (0 once racing). */
export function countdownLeft(r: RaceState): number {
  return Math.max(0, (r.goTick - r.tick) / PHYSICS_HZ);
}

/** Race clock in seconds since the green light (negative during the countdown). */
export function raceTime(r: RaceState): number {
  return (r.tick - r.goTick) / PHYSICS_HZ;
}

/** Advances the race by one physics step. `inputs` by car id; a missing input means "nothing held". Mutates `r`. */
export function stepRace(r: RaceState, inputs: Readonly<Record<string, CarInput | undefined>>): void {
  r.events = [];
  if (r.phase === 'finished') return;
  r.tick += 1;
  if (r.phase === 'countdown' && r.tick >= r.goTick) {
    r.phase = 'racing';
    r.events.push({ type: 'go', carId: '', value: 0, x: 0, y: 0, z: 0 });
  }
  const frozenAll = r.phase === 'countdown';
  for (const car of r.cars) {
    const done = car.progress.finishTick !== null;
    const input = done ? stopInput(car.state.speed) : (inputs[car.id] ?? NO_INPUT);
    const s0 = car.state.s;
    const rep = stepVehicle(car.state, car.spec, input, r.track, r.rules, frozenAll);
    const c = car.state;
    const at = (type: RaceEventType, value: number) => r.events.push({ type, carId: car.id, value, x: c.x, y: c.y, z: c.z });
    if (rep.wall > 0.5) {
      at('wall', rep.wall);
      car.wallHits += 1;
    }
    if (rep.landed > 1) at('land', rep.landed);
    if (rep.driftStarted) at('driftStart', 0);
    if (rep.driftBanked > 0) at('driftBanked', rep.driftBanked);
    if (rep.driftLost) at('driftLost', 0);
    if (rep.driftEnded) at('driftEnd', 0);
    if (rep.nitroStarted) at('nitroStart', 0);
    if (rep.respawned) at('respawn', 0);
    if (c.nitroOn) car.nitroUsedTicks += 1;
    if (!frozenAll && !done) {
      car.topSpeed = Math.max(car.topSpeed, Math.abs(c.speed));
      const ev = advanceProgress(car.progress, r.track, r.checkpoints, s0, c.s, r.tick, r.settings.laps, r.goTick);
      if (ev.checkpoint !== null && ev.checkpoint !== 0) at('checkpoint', ev.checkpoint);
      if (ev.lapDone !== null) at('lap', ev.lapDone);
      if (ev.finished) {
        at('finish', car.progress.finishTick! - r.goTick);
        if (r.closeTick === null) r.closeTick = r.tick + Math.round(r.settings.finishWindowSeconds * PHYSICS_HZ);
      }
    }
  }
  if (r.settings.collisions && !frozenAll) {
    for (const k of collideCars(r.cars)) {
      if (k.impact > 1) r.events.push({ type: 'car', carId: k.a, otherId: k.b, value: k.impact, x: k.x, y: k.y, z: k.z });
    }
  }
  // Race order.
  const order = [...r.cars].sort((a, b) => compareProgress(a.progress, b.progress) || a.slot - b.slot);
  order.forEach((c, i) => (c.position = i + 1));
  if (r.cars.every((c) => c.progress.finishTick !== null) || (r.closeTick !== null && r.tick >= r.closeTick)) r.phase = 'finished';
}

export interface RaceResult {
  id: string;
  vehicleId: string;
  place: number;
  finished: boolean;
  /** Race time from the green light (ms), only when finished. */
  timeMs: number | null;
  bestLapMs: number | null;
  lapMs: number[];
  topSpeedKmh: number;
  driftScore: number;
  laps: number;
}

const ms = (ticks: number) => Math.round((ticks * 1000) / PHYSICS_HZ);

/** The final order. Classic / nitro: finishers by time, then by distance. Drift: finishers by drift score, then the others. */
export function raceResults(r: RaceState): RaceResult[] {
  const mode = r.rules.mode;
  const sorted = [...r.cars].sort((a, b) => {
    if (mode.rankBy === 'drift') {
      const fa = a.progress.finishTick !== null,
        fb = b.progress.finishTick !== null;
      if (fa !== fb) return fa ? -1 : 1;
      if (b.state.driftScore !== a.state.driftScore) return b.state.driftScore - a.state.driftScore;
    }
    return compareProgress(a.progress, b.progress) || a.slot - b.slot;
  });
  return sorted.map((c, i) => {
    const laps = c.progress.lapTicks.map(ms);
    return {
      id: c.id,
      vehicleId: c.spec.id,
      place: i + 1,
      finished: c.progress.finishTick !== null,
      timeMs: c.progress.finishTick !== null ? ms(c.progress.finishTick - r.goTick) : null,
      bestLapMs: laps.length ? Math.min(...laps) : null,
      lapMs: laps,
      topSpeedKmh: Math.round(c.topSpeed * 3.6),
      driftScore: Math.round(c.state.driftScore),
      laps: Math.max(0, c.progress.finishTick !== null ? r.settings.laps : c.progress.lap - 1),
    };
  });
}
