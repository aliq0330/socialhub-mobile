import { RuleError } from './types.ts';

/** When each player's store of guesses is full again, ms. */
export type Pace = Record<string, number>;

/**
 * Guesses are for people: a few quickly one after the other, then one every `gap`. A program could otherwise say the whole word list. Gives the new
 * store back, or refuses the guess (`guess_slow`) without counting it.
 */
export function guessed(pace: Pace | undefined, who: string, now: number, burst: number, gap: number): Pace {
  const full = Math.max(now, pace && Object.hasOwn(pace, who) ? pace[who]! : 0) + gap;
  if (full - now > burst * gap) throw new RuleError('guess_slow');
  return { ...pace, [who]: full };
}
