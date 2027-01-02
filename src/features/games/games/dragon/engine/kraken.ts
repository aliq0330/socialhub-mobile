import { length } from '../../../kit/physics/num.ts';

import { BODY, EYRIE, LEDGE, nestMid } from './course.ts';
import { HZ } from './drakes.ts';
import { RULES } from './maps.ts';
import { GLASS, say, type Person, type State } from './sim.ts';

/**
 * Kraken Koyu: the gold lies in the chest on the sinking ship, the boat waits at the quay. Every piece makes legs and jumps heavier. Planks creak under the
 * first feet and break under the second; the sea brings them back.
 */
const T = (s: number): number => Math.round(s * HZ);
export const MOST_GOLD = 3;
export const HOLD = { /** From the crack to the hole, and until the plank floats up again. */ crack: T(0.9), back: T(5), /** One piece out of the chest. */ grab: T(0.5) } as const;

/** Somebody stands on plank `n`; `fresh` = has just come down on it. */
export function wear(s: State, n: number, fresh: boolean, seat: number): void {
  if (!fresh) return;
  const p = s.men[seat]!;
  if (s.glass[n] === GLASS.whole) { s.glass[n] = GLASS.proven; say(s, 'proven', seat, p.x, p.z, n); } else if (s.glass[n] === GLASS.proven) { s.glass[n] = GLASS.cracking; s.crack[n] = HOLD.crack; say(s, 'crack', seat, p.x, p.z, n); }
}

/** On the ship: one piece after the other while one stands at the chest. At the quay: everything into the boat. */
export function load(s: State, p: Person, seat: number): void {
  const has = p.load ?? 0;
  if (p.g === LEDGE) {
    p.there = 0;
    if (has === 0) return;
    p.won += has;
    p.load = 0;
    say(s, 'bank', seat, p.x, p.z, has);
    return;
  }
  if (p.g !== EYRIE) return;
  const near = length(p.x, p.z - nestMid(s.rows)) < RULES.kraken.heart + BODY + 0.5;
  // `there` counts the steps at the chest
  p.there = near && has < MOST_GOLD ? p.there + 1 : 0;
  if (p.there < HOLD.grab) return;
  p.there = 0;
  p.load = has + 1;
  say(s, 'gold', seat, p.x, p.z, p.load);
}

/** A push knocks one piece out of the other's hands into one's own; full hands let it roll into the sea. */
export function rob(s: State, q: Person, seat: number, p: Person, by: number): void {
  if (!q.load) return;
  q.load -= 1;
  if ((p.load ?? 0) < MOST_GOLD) p.load = (p.load ?? 0) + 1;
  p.deeds += 1;
  say(s, 'steal', by, q.x, q.z, seat);
}
