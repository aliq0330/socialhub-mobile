import { ACE, JACK, card, power, rankOf, suitOf } from '../../../kit/cards/cards.ts';

/** The contracts of King (docs/CARD-GAMES.md) and which cards may be played in them. Pure. */
export const PENALTIES = ['tricks', 'hearts', 'men', 'queens', 'king', 'last'] as const;
export type Penalty = (typeof PENALTIES)[number];
/** A penalty, or a trump suit 0..3. */
export type Contract = Penalty | 0 | 1 | 2 | 3;
export interface Played { by: string; card: number }

/** Points of one trick or one card. The six penalties together cost 2600, four hands of trumps bring 2600: a whole match adds up to nothing. */
export const WORTH = { tricks: -50, hearts: -30, men: -60, queens: -100, king: -320, last: -180, trump: 50 } as const;
export const TRICKS = 13;
const QUEEN = 11;
const KING = 12;
export const RIFKI = card(1, KING);

export const isTrump = (c: Contract): c is 0 | 1 | 2 | 3 => typeof c === 'number';
/** The card itself costs points. */
export function costly(contract: Contract, c: number): boolean {
  if (contract === 'hearts') return suitOf(c) === 1;
  if (contract === 'men') return rankOf(c) === KING || rankOf(c) === JACK;
  if (contract === 'queens') return rankOf(c) === QUEEN;
  return contract === 'king' && c === RIFKI;
}
/** How many costly cards there are; 0 = every trick is played. */
export const COSTLY: Readonly<Record<Penalty, number>> = { tricks: 0, hearts: 13, men: 8, queens: 4, king: 1, last: 0 };

/** The card that takes the trick so far. */
export function leading(trick: readonly Played[], contract: Contract): Played | null {
  let best = trick[0] ?? null;
  for (const x of trick) {
    if (!best) break;
    if (suitOf(x.card) === suitOf(best.card) ? power(x.card) > power(best.card) : suitOf(x.card) === contract) best = x;
  }
  return best;
}

export function legalCards(hand: readonly number[], trick: readonly Played[], contract: Contract, broken: boolean): number[] {
  if (trick.length === 0) {
    if (contract !== 'hearts' && contract !== 'king') return [...hand];
    // Hearts wait until somebody has thrown one away.
    const other = hand.filter((c) => suitOf(c) !== 1);
    return broken || other.length === 0 ? [...hand] : other;
  }
  const led = suitOf(trick[0]!.card);
  const follow = hand.filter((c) => suitOf(c) === led);
  if (follow.length > 0) {
    // A costly card must go under a higher one of its suit.
    const top = Math.max(...trick.filter((x) => suitOf(x.card) === led).map((x) => power(x.card)));
    const must = follow.filter((c) => costly(contract, c) && power(c) < top);
    return must.length > 0 ? must : follow;
  }
  const must = isTrump(contract) ? hand.filter((c) => suitOf(c) === contract) : hand.filter((c) => costly(contract, c));
  return must.length > 0 ? must : [...hand];
}

/** Points a finished trick brings whoever takes it. `n` = which trick of the hand it was, 1..13. */
export function trickPoints(contract: Contract, cards: readonly number[], n: number): number {
  if (isTrump(contract)) return WORTH.trump;
  if (contract === 'tricks') return WORTH.tricks;
  if (contract === 'last') return n >= TRICKS - 1 ? WORTH.last : 0;
  // `-0` would show as "-0".
  return cards.filter((c) => costly(contract, c)).length * WORTH[contract] || 0;
}

/** Hands each player announces: how many penalties, how many trumps, and how often the same penalty may come in a match. */
export const PLANS = { 2: { penalties: 1, trumps: 1, same: 1 }, 3: { penalties: 2, trumps: 1, same: 2 }, 5: { penalties: 3, trumps: 2, same: 2 } } as const;
export type Plan = keyof typeof PLANS;
export { ACE };
