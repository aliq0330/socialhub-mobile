import { autopilot } from '../autopilot.ts';
import { COUNTDOWN_SECONDS } from '../config.ts';
import type { CarInput } from '../input.ts';
import { createRace, raceResults, stepRace, type RaceSettings } from '../race.ts';
import { createTapeRecorder } from '../tape.ts';
import { ghostSettings, type RunEntry } from '../verify.ts';

// Shared by the racing verification tests: a ghost-race run driven by the test autopilot (never used for a real player).

export const SETTINGS: RaceSettings = { trackId: 'city_night', laps: 1, mode: 'classic', nitro: true, collisions: true, finishWindowSeconds: 30 };
export const ENTRY: RunEntry = { vehicleId: 'aurora_gt', paint: 2, slot: 3 };

/** What the phone does in a ghost race: its own car on its own slot, every step recorded. `tweak` can disturb the inputs. */
export function drive(settings = SETTINGS, entry = ENTRY, tweak?: (tick: number, i: CarInput) => CarInput) {
  const race = createRace(ghostSettings(settings), [{ id: 'me', vehicleId: entry.vehicleId, paint: entry.paint, slot: entry.slot }], COUNTDOWN_SECONDS);
  const car = race.cars[0]!;
  const rec = createTapeRecorder();
  for (let t = 1; t < 60 * 400 && car.progress.finishTick === null; t++) {
    let i = race.phase === 'countdown' ? { steer: 0, throttle: 0, brake: 0, nitro: false, drift: false, respawn: false } : autopilot(car.state, race.track, { speedFactor: 0.95 });
    if (t % 300 > 240 && race.phase === 'racing') i = { ...i, nitro: true };
    if (tweak) i = tweak(t, i);
    stepRace(race, { me: rec.input(i) });
    rec.after(car.state);
  }
  return { race, car, tape: rec.tape(), result: raceResults(race)[0]! };
}

