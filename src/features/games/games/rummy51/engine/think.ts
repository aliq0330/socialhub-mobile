import type { BotLevel, RefAction } from '../../../referee/types.ts';

import type { View } from './engine.ts';
import { extend, faceOf, handPoints, isJoker, solve, swapJoker, type Meld } from './melds.ts';

/** The computer at the 51 table: the solver of `melds.ts` finds what can be laid; what is thrown is the card with the least future. */
const OPEN = 51;

/** How much the rest of the hand hopes for with this card: neighbours of its suit and cards of its rank. */
function hope(c: number, rest: readonly number[]): number {
  if (isJoker(c)) return 99;
  const [s, r] = [Math.floor(faceOf(c) / 13), faceOf(c) % 13];
  let n = 0;
  for (const x of rest) {
    if (x === c || isJoker(x)) continue;
    const [s2, r2] = [Math.floor(faceOf(x) / 13), faceOf(x) % 13];
    if (r2 === r && s2 !== s) n += 2.2;
    const far = Math.min(Math.abs(r - r2), r === 0 ? 13 - r2 : 99, r2 === 0 ? 13 - r : 99);
    if (s2 === s && far === 1) n += 2.4;
    else if (s2 === s && far === 2) n += 1.4;
  }
  return n;
}

/** The card to throw. */
export function worst(hand: readonly number[], table: readonly Meld[], level: BotLevel): number {
  const kept = new Set(solve(hand, { goal: 'left', keep: 1 }).melds.flatMap((m) => m.cards));
  const free = hand.filter((c) => !kept.has(c));
  const list = free.some((c) => !isJoker(c)) ? free.filter((c) => !isJoker(c)) : free.length > 0 ? free : [...hand];
  // A card that fits the table is a present for the next one.
  const present = (c: number) => (level !== 'easy' && table.some((m) => extend(m, c) || swapJoker(m, c)) ? 5 : 0);
  const cost = (c: number) => hope(c, free) + present(c) - handPoints(c) * (table.length > 0 ? 0.32 : 0.12);
  return list.reduce((a, b) => (cost(b) < cost(a) ? b : a));
}

export function decide(v: View, me: string, level: BotLevel, rand: () => number): RefAction | null {
  if (v.phase === 'break') return v.ready.includes(me) ? null : { type: 'next' };
  if (v.phase === 'done' || v.turn !== me) return null;
  const opened = v.opened.includes(me);
  const table = v.melds.map((m) => m.meld);
  if (v.phase === 'draw') {
    // Before opening a thrown card is only taken when it opens; a weak player sometimes does not see it.
    if (v.canTake && (level !== 'easy' || rand() < 0.5)) {
      const top = v.thrown.at(-1)!;
      const now = solve(v.mine, { goal: 'left', keep: 0 }).left.reduce((n, c) => n + handPoints(c), 0);
      const then = opened && table.some((m) => extend(m, top)) ? now : solve([...v.mine, top], { goal: 'left' }).left.reduce((n, c) => n + handPoints(c), 0);
      if (!opened || then < now) return { type: 'take' };
    }
    return { type: 'draw' };
  }
  if (!opened) {
    const plan = solve(v.mine, { goal: 'points', must: v.taken });
    const ok = plan.points >= OPEN && (v.taken === null || !plan.left.includes(v.taken));
    if (ok) return { type: 'open', groups: plan.melds.map((m) => m.cards) };
    if (v.taken !== null) return { type: 'back' };
    return { type: 'throw', card: worst(v.mine, table, level) };
  }
  const plan = solve(v.mine, { goal: 'left', must: v.taken });
  if (plan.melds.length > 0) return { type: 'meld', cards: plan.melds[0]!.cards };
  if (v.mine.length > 1) {
    for (const m of v.melds) for (const c of v.mine) if (swapJoker(m.meld, c)) return { type: 'swap', card: c, meld: m.id };
    const order = v.taken !== null ? [v.taken, ...v.mine] : [...v.mine].sort((a, b) => handPoints(b) - handPoints(a));
    // The joker is laid only when it ends the round.
    for (const c of order) if (!isJoker(c) || v.mine.length === 2) for (const m of v.melds) if (extend(m.meld, c)) return { type: 'add', card: c, meld: m.id };
  }
  if (v.taken !== null) return { type: 'back' };
  return { type: 'throw', card: worst(v.mine, table, level) };
}
