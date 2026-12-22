import { create } from 'zustand';
import { useShallow } from 'zustand/react/shallow';

import type { RaceState } from './engine/race';
import type { LiveRow } from './engine/standings';

/**
 * The numbers of the race display, written by the stage ten times a second. They live outside the screen's own state so that a new speed
 * redraws the speed and nothing else: when the whole screen followed them, React rebuilt it, buttons and all, ten times a second while the
 * car was driving.
 */
export interface RacingHudFrame {
  phase: RaceState['phase'];
  countdown: number;
  time: number;
  lap: number;
  laps: number;
  position: number;
  total: number;
  kmh: number;
  /** Gear 1..6 and revs 0..1 of the made-up gearbox (the same one the engine sound uses). */
  gear: number;
  revs: number;
  nitro: number;
  nitroOn: boolean;
  drifting: boolean;
  driftCombo: number;
  driftScore: number;
  nextCheckpoint: number;
  checkpoints: number;
  wrongWay: boolean;
  lastLapMs: number | null;
  bestLapMs: number | null;
  /** Cars on the minimap: x, z and whether it is the player. */
  dots: { x: number; z: number; me: boolean }[];
  /** Short-lived message from the race (checkpoint, lap, drift points); the stage takes it away again. */
  flash: { kind: 'checkpoint' | 'lap' | 'drift' | 'driftLost'; value: number; at: number } | null;
}

export const useRacingHud = create<{ frame: RacingHudFrame | null }>(() => ({ frame: null }));

export const setRacingHud = (frame: RacingHudFrame | null): void => useRacingHud.setState({ frame });

/** Only what `pick` returns redraws the caller. Null while there is no race. */
export function useHudPart<T extends object>(pick: (f: RacingHudFrame) => T): T | null {
  return useRacingHud(useShallow((s) => (s.frame ? pick(s.frame) : null)));
}

/** Whether the live board would look the same with either list. */
export const sameRows = (a: readonly LiveRow[], b: readonly LiveRow[]): boolean =>
  a.length === b.length && a.every((x, i) => x.id === b[i]!.id && x.state === b[i]!.state && x.lap === b[i]!.lap);
