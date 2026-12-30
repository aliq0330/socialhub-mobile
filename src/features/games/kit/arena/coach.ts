import type { Input } from './types.ts';

/**
 * The first half minute of a game: one thing to do at a time, ticked off by doing it. It only watches what the player's fingers say, so the same few lines
 * serve every game, and a match goes on around it.
 */
export interface CoachStep {
  /** Text: `arcade.<game>.coach.<key>`. */
  key: string;
  /** Does this input do what is asked? */
  done(now: Input, before: Input | null): boolean;
  /** How long it has to be done (ms); without it once is enough. */
  hold?: number;
}
/** Nobody is kept at a step they cannot do now (the ball is far, nobody is near). */
export const COACH_WAIT = 14_000;

export interface Coach { at: number; feed(input: Input, now: number): boolean }

/** `feed` answers true when the step has changed; `at` = steps.length: finished. */
export function createCoach(steps: readonly CoachStep[]): Coach {
  let before: Input | null = null;
  let last = 0;
  let held = 0;
  let since = 0;
  const c: Coach = {
    at: 0,
    feed(input, now) {
      const s = steps[c.at];
      if (!s) return false;
      if (since === 0) { since = now; last = now; }
      const ok = s.done(input, before);
      before = input.slice() as Input;
      held += ok ? Math.min(100, now - last) : 0;
      last = now;
      if (!(ok && !s.hold) && !(s.hold && held >= s.hold) && now - since < COACH_WAIT) return false;
      c.at += 1; held = 0; since = now;
      return true;
    },
  };
  return c;
}

/** The stick is pushed (hundredths, first two numbers of every input). */
export const pushed = (i: Input): boolean => Math.hypot(i[0] ?? 0, i[1] ?? 0) > 35;
/** Something to know rather than to do: it stays for as long as it takes to read it. */
export const told = (key: string, hold = 4500): CoachStep => ({ key, hold, done: () => true });
/** A button (a bit of number `at` of the input) goes down. */
export const pressed = (at: number, bit: number) => (i: Input, before: Input | null): boolean => ((i[at] ?? 0) & bit) !== 0 && ((before?.[at] ?? 0) & bit) === 0;
