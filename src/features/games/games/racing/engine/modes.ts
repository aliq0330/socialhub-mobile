/**
 * Race modes. A mode is data that tunes the shared rules (no mode-specific code paths in the physics), so a new mode is one
 * entry here plus its texts (`games.racing.modes.<id>.*`).
 * - classic: first to finish the laps wins.
 * - nitro: nitro refills fast (passive and from drifting) and burns stronger; the order is still the finish order.
 * - drift: the order is the drift score of those who finished the laps (a finish is still required).
 */
export type RaceModeId = 'classic' | 'nitro' | 'drift';

export interface RaceMode {
  id: RaceModeId;
  /** Nitro gained per second without doing anything, and per second of drifting (share of a full tank). */
  nitroPassive: number;
  nitroFromDrift: number;
  /** Multiplier on the car's nitro acceleration. */
  nitroPower: number;
  /** Multiplier on drift points. */
  driftPoints: number;
  rankBy: 'finish' | 'drift';
}

export const RACE_MODES: readonly RaceMode[] = [
  { id: 'classic', nitroPassive: 0.02, nitroFromDrift: 0.22, nitroPower: 1, driftPoints: 1, rankBy: 'finish' },
  { id: 'nitro', nitroPassive: 0.07, nitroFromDrift: 0.4, nitroPower: 1.3, driftPoints: 1, rankBy: 'finish' },
  { id: 'drift', nitroPassive: 0.02, nitroFromDrift: 0.15, nitroPower: 0.8, driftPoints: 1.5, rankBy: 'drift' },
];

export function getMode(id: string): RaceMode {
  return RACE_MODES.find((m) => m.id === id) ?? RACE_MODES[0]!;
}
