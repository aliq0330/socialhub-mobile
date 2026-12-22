/** A plain pack of 52: card = suit * 13 + rank. Suits: 0 spades, 1 hearts, 2 diamonds, 3 clubs. Ranks: 0 = ace, 9 = ten, 10 jack, 11 queen, 12 king. */
export const suitOf = (c: number): number => Math.floor(c / 13);
export const rankOf = (c: number): number => c % 13;
export const card = (suit: number, rank: number): number => suit * 13 + rank;
export const isRed = (c: number): boolean => suitOf(c) === 1 || suitOf(c) === 2;
export const PACK: readonly number[] = Array.from({ length: 52 }, (_, i) => i);
export const ACE = 0;
export const JACK = 10;
/** Strength in trick games: the ace is the highest. */
export const power = (c: number): number => (rankOf(c) === ACE ? 13 : rankOf(c));

/** Hand order for the eye: colours alternate, trumps first when there are any. */
export function sortHand(hand: readonly number[], trump: number | null = null): number[] {
  const order = [0, 1, 3, 2].filter((s) => s !== trump);
  const place = (c: number) => (suitOf(c) === trump ? -1 : order.indexOf(suitOf(c)));
  return [...hand].sort((a, b) => place(a) - place(b) || power(b) - power(a));
}
