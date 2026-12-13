import { decodeInput } from './input.ts';
import { stepRace, type RaceState } from './race.ts';
import { decodeInputs, type RaceTape, type TapeRecorder } from './tape.ts';
import { maxTapeTicks } from './verify.ts';

/**
 * Resume after the race screen was closed (the app was killed in the background, the room screen was left and opened again):
 * the phone keeps the tape it recorded so far (racing/store.ts, every few seconds and when the app goes to the background).
 * Replaying it with the same engine on the same phone gives exactly the same car again (the simulation is deterministic), and the
 * recorder continues the same tape, so the verifier later sees one unbroken run. The time in between is then caught up as away
 * time (engine/clock.ts). Pure TS (RULES.md A.4).
 */

export const SAVED_RACE_VERSION = 1;

/** What is kept on the phone for one running race. */
export interface SavedRace {
  v: number;
  /** Game session id + user id: a tape is only ever resumed in the same race by the same driver. */
  session: string;
  user: string;
  slot: number;
  vehicleId: string;
  paint: number;
  tape: RaceTape;
}

/** The saved race if it belongs to this session, user and slot and is well formed; otherwise null (and it is ignored). */
export function parseSavedRace(raw: string | null, expect: { session: string; user: string; slot: number }): SavedRace | null {
  if (!raw) return null;
  let v: Partial<SavedRace>;
  try {
    v = JSON.parse(raw) as Partial<SavedRace>;
  } catch {
    return null;
  }
  if (!v || typeof v !== 'object' || v.v !== SAVED_RACE_VERSION) return null;
  if (v.session !== expect.session || v.user !== expect.user || v.slot !== expect.slot) return null;
  if (typeof v.vehicleId !== 'string' || typeof v.paint !== 'number') return null;
  const t = v.tape;
  if (!t || typeof t !== 'object' || typeof t.inputs !== 'string' || typeof t.snaps !== 'string' || typeof t.ticks !== 'number') return null;
  return v as SavedRace;
}

/**
 * Drives `race` (fresh from createRace, same settings, car and slot) through the saved tape, recording into `recorder` as if it
 * were being played. False (and nothing usable) when the tape does not decode.
 */
export function replayInto(race: RaceState, playerId: string, recorder: TapeRecorder, tape: RaceTape): boolean {
  const codes = decodeInputs(tape.inputs, tape.ticks, maxTapeTicks());
  if (!codes) return false;
  const car = race.cars.find((c) => c.id === playerId);
  if (!car || race.tick !== 0 || recorder.ticks() !== 0) return false;
  for (const code of codes) {
    const input = recorder.input(decodeInput(code));
    stepRace(race, { [playerId]: input });
    recorder.after(car.state);
    if (car.progress.finishTick !== null) break;
  }
  return true;
}
