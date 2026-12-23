import { PACK, power, suitOf } from '../../../kit/cards/cards.ts';
import type { BotLevel } from '../../../referee/types.ts';

import { COSTLY, TRICKS, costly, isTrump, leading, legalCards, trickPoints, type Contract, type Played } from './rules.ts';

/**
 * The computer at the King table. A quick hand (`quick`) plays by simple sense; before it decides, a better player deals the unseen cards a few
 * times at random, plays every choice to the end with quick hands and takes the best average. It only knows what its seat may see.
 */
export interface Seen {
  seats: readonly string[];
  me: string;
  mine: readonly number[];
  counts: Readonly<Record<string, number>>;
  trick: readonly Played[];
  /** Cards of the finished tricks and the one on the table. */
  played: readonly number[];
  /** Suits somebody has shown not to have. */
  voids: Readonly<Record<string, readonly number[]>>;
  contract: Contract | null;
  broken: boolean;
  tricksPlayed: number;
}

function quick(legal: readonly number[], trick: readonly Played[], contract: Contract, left: (c: number) => boolean, last: boolean): number {
  if (legal.length === 1) return legal[0]!;
  const low = [...legal].sort((a, b) => power(a) - power(b));
  if (isTrump(contract)) {
    const cost = (c: number) => (suitOf(c) === contract ? 20 : 0) + power(c);
    const cheap = [...legal].sort((a, b) => cost(a) - cost(b));
    /** Nothing higher of the suit is out any more. */
    const boss = (c: number) => { for (let r = c % 13; r !== 0;) { r = r === 12 ? 0 : r + 1; if (left(suitOf(c) * 13 + r)) return false; } return true; };
    if (trick.length === 0) {
      const trumps = legal.filter((c) => suitOf(c) === contract);
      if (trumps.length > 3) { const top = trumps.reduce((a, b) => (power(a) > power(b) ? a : b)); if (boss(top)) return top; }
      return legal.find((c) => suitOf(c) !== contract && boss(c)) ?? cheap[0]!;
    }
    const best = leading(trick, contract)!;
    const wins = cheap.filter((c) => leading([...trick, { by: '', card: c }], contract)!.card === c && best.card !== c);
    if (wins.length === 0) return cheap[0]!;
    return last ? wins[0]! : (wins.find(boss) ?? (suitOf(wins[0]!) === contract ? wins[0]! : cheap[0]!));
  }
  if (trick.length === 0) return low[0]!;
  const led = suitOf(trick[0]!.card);
  if (suitOf(legal[0]!) !== led) {
    // Nothing to follow: away with what is dangerous.
    return [...legal].sort((a, b) => Number(costly(contract, b)) - Number(costly(contract, a)) || power(b) - power(a))[0]!;
  }
  const top = Math.max(...trick.filter((x) => suitOf(x.card) === led).map((x) => power(x.card)));
  const under = low.filter((c) => power(c) < top);
  if (under.length > 0) return under.at(-1)!;
  // It cannot stay under. As the last one, take it with the highest card that costs nothing.
  const free = low.filter((c) => !costly(contract, c));
  return last ? (free.at(-1) ?? low[0]!) : (free[0] ?? low[0]!);
}

/** Plays a hand to its end with quick hands; answers what `me` gets. */
export function playout(s: { seats: readonly string[]; hands: Record<string, number[]>; trick: Played[]; contract: Contract; broken: boolean; turn: number; tricksPlayed: number; costlyLeft: number }, me: string, first: number | null): number {
  const hands = Object.fromEntries(Object.entries(s.hands).map(([k, h]) => [k, [...h]]));
  const out = new Set(Object.values(hands).flat());
  let { broken, turn, tricksPlayed, costlyLeft } = s;
  let trick = [...s.trick];
  let sum = 0;
  let force = first;
  while (tricksPlayed < TRICKS) {
    const by = s.seats[turn]!;
    const hand = hands[by]!;
    const c = force ?? quick(legalCards(hand, trick, s.contract, broken), trick, s.contract, (x) => out.has(x) && !hand.includes(x), trick.length === 3);
    force = null;
    hands[by] = hand.filter((x) => x !== c);
    out.delete(c);
    if (suitOf(c) === 1 && trick.length > 0 && suitOf(trick[0]!.card) !== 1) broken = true;
    trick.push({ by, card: c });
    turn = (turn + 1) % 4;
    if (trick.length < 4) continue;
    tricksPlayed += 1;
    const w = leading(trick, s.contract)!.by;
    if (w === me) sum += trickPoints(s.contract, trick.map((x) => x.card), tricksPlayed);
    if (!isTrump(s.contract) && COSTLY[s.contract] > 0) { costlyLeft -= trick.filter((x) => costly(s.contract, x.card)).length; if (costlyLeft <= 0) break; }
    turn = s.seats.indexOf(w);
    trick = [];
  }
  return sum;
}

/** The unseen cards dealt at random to the others, as far as possible without suits they have shown to lack. */
function guess(v: Seen, rand: () => number): Record<string, number[]> {
  const hidden = PACK.filter((c) => !v.mine.includes(c) && !v.played.includes(c));
  const hands: Record<string, number[]> = { [v.me]: [...v.mine] };
  const others = v.seats.filter((p) => p !== v.me);
  const need = Object.fromEntries(others.map((p) => [p, v.counts[p]!]));
  for (const p of others) hands[p] = [];
  // The cards fewest may hold go first.
  const who = (c: number) => others.filter((p) => !v.voids[p]?.includes(suitOf(c)));
  const order = hidden.map((c) => ({ c, k: who(c).length + rand() * 0.9 })).sort((a, b) => a.k - b.k);
  for (const { c } of order) {
    const open = others.filter((p) => hands[p]!.length < need[p]!);
    const may = open.filter((p) => !v.voids[p]?.includes(suitOf(c)));
    const list = may.length > 0 ? may : open;
    if (list.length === 0) break;
    let r = rand() * list.reduce((n, p) => n + need[p]! - hands[p]!.length, 0);
    const p = list.find((x) => { r -= need[x]! - hands[x]!.length; return r < 0; }) ?? list[0]!;
    hands[p]!.push(c);
  }
  return hands;
}

const SAMPLES: Readonly<Record<BotLevel, number>> = { easy: 0, medium: 5, hard: 14 };

export function chooseCard(v: Seen, legal: readonly number[], level: BotLevel, rand: () => number): number {
  if (legal.length === 1) return legal[0]!;
  const contract = v.contract!;
  const n = SAMPLES[level];
  if (n === 0) {
    if (rand() < 0.3) return legal[Math.floor(rand() * legal.length)]!;
    return quick(legal, v.trick, contract, (c) => !v.played.includes(c) && !v.mine.includes(c), v.trick.length === 3);
  }
  const sums = legal.map(() => 0);
  const turn = v.seats.indexOf(v.me);
  const costlyLeft = isTrump(contract) ? 0 : COSTLY[contract] - v.played.filter((c) => costly(contract, c)).length + v.trick.filter((x) => costly(contract, x.card)).length;
  for (let i = 0; i < n; i += 1) {
    const hands = guess(v, rand);
    legal.forEach((c, k) => { sums[k]! += playout({ seats: v.seats, hands, trick: [...v.trick], contract, broken: v.broken, turn, tricksPlayed: v.tricksPlayed, costlyLeft }, v.me, c); });
  }
  // Equal in points: the lower card in a hand of penalties leaves, the cheaper one in a hand of trumps.
  let best = 0;
  sums.forEach((x, k) => { if (x > sums[best]! + 1e-9 || (x === sums[best] && (isTrump(contract) ? power(legal[k]!) < power(legal[best]!) : power(legal[k]!) > power(legal[best]!)))) best = k; });
  return legal[best]!;
}

/** What to announce: the contract that is worth most against what an average hand gets from it. */
export function chooseContract(v: Seen, open: readonly Contract[], level: BotLevel, rand: () => number): Contract {
  const share = (c: Contract) => (isTrump(c) ? 162.5 : { tricks: -162.5, hearts: -97.5, men: -120, queens: -100, king: -80, last: -90 }[c]);
  const n = level === 'easy' ? 2 : level === 'medium' ? 6 : 14;
  const deals = Array.from({ length: n }, () => guess(v, rand));
  const turn = v.seats.indexOf(v.me);
  const list = open.map((contract) => ({
    contract,
    gain: deals.reduce((a, hands) => a + playout({ seats: v.seats, hands, trick: [], contract, broken: false, turn, tricksPlayed: 0, costlyLeft: isTrump(contract) ? 0 : COSTLY[contract] }, v.me, null), 0) / n - share(contract) + (level === 'easy' ? (rand() - 0.5) * 260 : 0),
  }));
  return list.reduce((a, b) => (b.gain > a.gain ? b : a)).contract;
}
