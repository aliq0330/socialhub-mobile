import { rankOf, suitOf } from '../../../kit/cards/cards.ts';
import { faceOf, isJoker, solve } from '../engine/melds.ts';

/** The order of my cards is mine: cards stay where I put them, new ones come to the right. Pure. */
export function keepOrder(order: readonly number[], mine: readonly number[]): number[] {
  const has = new Set(mine);
  const kept = order.filter((c) => has.has(c));
  const known = new Set(kept);
  return [...kept, ...mine.filter((c) => !known.has(c))];
}
export function moveTo(order: readonly number[], card: number, index: number): number[] {
  const rest = order.filter((c) => c !== card);
  const i = Math.max(0, Math.min(rest.length, index));
  return [...rest.slice(0, i), card, ...rest.slice(i)];
}
const bySuit = (a: number, b: number) => Number(isJoker(a)) - Number(isJoker(b)) || suitOf(faceOf(a)) - suitOf(faceOf(b)) || rankOf(faceOf(a)) - rankOf(faceOf(b)) || a - b;
/** Finished groups first, then the rest by suit, the jokers last. */
export function arrangeHand(mine: readonly number[]): number[] {
  if (mine.length === 0) return [];
  const plan = solve(mine, { goal: 'left', keep: 0 });
  const laid = plan.melds.flatMap((m) => m.cards);
  return [...laid, ...mine.filter((c) => !laid.includes(c)).sort(bySuit)];
}
