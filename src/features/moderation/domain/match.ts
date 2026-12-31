import type { MatchGame, MatchNumbers } from '../types/index.ts';

export const MATCH_DAYS = [1, 7, 30] as const;

export interface MatchField {
  key: keyof MatchNumbers;
  min: number;
  max: number;
  step: number;
  /** Seconds, or a count. */
  seconds: boolean;
}

const FIELDS: readonly MatchField[] = [
  { key: 'wait', min: 30, max: 300, step: 15, seconds: true },
  { key: 'extra', min: 30, max: 300, step: 15, seconds: true },
  { key: 'extras', min: 0, max: 5, step: 1, seconds: false },
  { key: 'vote', min: 10, max: 30, step: 5, seconds: true },
  { key: 'openAt', min: 2, max: 8, step: 1, seconds: false },
  { key: 'alone', min: 30, max: 300, step: 15, seconds: true },
];

/** What can be set in a game with this many seats. A game of two begins with the second person: only the question to somebody alone is left. The server has the same limits. */
export const fieldsFor = (seats: number): readonly MatchField[] =>
  seats <= 2 ? FIELDS.filter((f) => f.key === 'alone') : FIELDS.map((f) => (f.key === 'openAt' ? { ...f, max: Math.min(f.max, seats) } : f));

export const stepped = (f: MatchField, value: number, by: number): number => Math.min(f.max, Math.max(f.min, value + by * f.step));

export const sameNumbers = (a: MatchNumbers, b: MatchNumbers): boolean => FIELDS.every((f) => a[f.key] === b[f.key]);

export type MatchAdvice = 'shorter' | 'longer' | 'more' | 'few';
/** Below this many matches or searches the numbers say nothing yet. */
export const ENOUGH = 10;

/** What the numbers point at. Only a sentence for the admin: nothing changes by itself. */
export function adviceFor(g: MatchGame): MatchAdvice | null {
  const h = g.hall;
  if (h && h.seats > 2 && h.matches >= ENOUGH) {
    // people walking out of the hall is worse than a computer in the match
    if (h.left >= h.matches) return 'shorter';
    if (h.votes >= ENOUGH && h.more > h.bots + h.plain) return 'more';
    if (h.withBots / h.matches >= 0.7) return 'longer';
  }
  return g.searches >= ENOUGH && g.gaveUp / g.searches >= 0.5 ? 'few' : null;
}
