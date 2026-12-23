import { rankOf } from '../../../kit/cards/cards.ts';
import type { BotLevel, RefAction } from '../../../referee/types.ts';

import type { View } from './engine.ts';

/** The computer at the Blöf table: it counts its own cards of the rank, knows how unlikely many of them are, and sometimes lies itself. */
const isJoker = (c: number): boolean => c > 51;

/** The same question gets the same answer until something happens (the computer is asked again and again). */
export function mood(seq: number, me: string, salt: number): number {
  let h = (seq * 2654435761 + salt * 40503) >>> 0;
  for (let i = 0; i < me.length; i += 1) h = Math.imul(h ^ me.charCodeAt(i), 16777619) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0;
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

const choose = (n: number, k: number): number => { if (k < 0 || k > n) return 0; let r = 1; for (let i = 1; i <= k; i += 1) r = (r * (n - k + i)) / i; return r; };

/** How likely somebody with `hand` cards holds `n` or more of the `good` ones among `unseen` cards. */
export function chance(unseen: number, good: number, hand: number, n: number): number {
  let p = 0;
  for (let k = n; k <= Math.min(good, hand); k += 1) p += (choose(good, k) * choose(unseen - good, hand - k)) / choose(unseen, hand);
  return Math.min(1, p);
}

/** How likely the last cards are what was said, as `me` sees it. */
export function truth(v: View, me: string): number {
  const last = v.laid.at(-1)!;
  const mine = v.mine.filter((c) => isJoker(c) || rankOf(c) === v.rank).length;
  // What I laid myself on this rank is known to me only while it happens; half of what others claimed is believed.
  const claimed = v.laid.slice(0, -1).reduce((a, l) => a + (l.by === me ? 0 : l.n * 0.5), 0);
  const good = Math.max(0, 6 - mine - Math.round(claimed));
  const hand = v.counts[last.by]! + last.n;
  const p = chance(Math.max(hand, 54 - v.mine.length), good, hand, last.n);
  // Who holds them lays them: an honest hand is far more likely to act than a lying one.
  return p / (p + (1 - p) * (last.n === 1 ? 0.42 : last.n === 2 ? 0.3 : 0.2));
}

export function decide(v: View, me: string, level: BotLevel, rand: () => number): RefAction | null {
  if (v.phase === 'break') return v.ready.includes(me) ? null : { type: 'next' };
  if (v.phase === 'done' || v.gone.includes(me)) return null;
  const roll = mood(v.seq, me, 1);
  if (v.can.call) {
    const p = truth(v, me);
    const lastCards = v.phase === 'last';
    // A big pile makes careful, somebody's last cards make brave.
    const need = lastCards ? 0.82 : Math.max(0.12, 0.46 - v.pile * 0.012 + (v.counts[v.laid.at(-1)!.by]! < 4 ? 0.12 : 0));
    const wild = level === 'easy' ? (roll - 0.5) * 0.6 : (roll - 0.5) * 0.16;
    const eager = level === 'easy' ? 0.45 : level === 'medium' ? 0.75 : 0.95;
    if (p < need + wild && (p === 0 || mood(v.seq, me, 2) < eager)) return { type: 'call' };
    if (lastCards) return v.trust.includes(me) ? null : { type: 'trust' };
  }
  if (!v.can.lay) return null;
  const jokers = v.mine.filter(isJoker);
  const plain = v.mine.filter((c) => !isJoker(c));
  const groups = Array.from({ length: 13 }, (_, r) => plain.filter((c) => rankOf(c) === r));
  if (v.rank === null) {
    const best = groups.map((g, r) => ({ g, r })).filter((x) => x.g.length > 0).sort((a, b) => b.g.length - a.g.length || rand() - 0.5)[0];
    if (!best) return { type: 'lay', cards: jokers.slice(0, 4), rank: 0 };
    const cards = [...best.g];
    const rest = plain.filter((c) => !cards.includes(c));
    // A stowaway among honest cards.
    if (cards.length < 3 && rest.length > 0 && mood(v.seq, me, 3) < (level === 'easy' ? 0.15 : 0.32)) cards.push(lonely(rest, groups));
    if (v.mine.length - cards.length <= jokers.length && cards.length + jokers.length <= 4) cards.push(...jokers);
    return { type: 'lay', cards: cards.slice(0, 4), rank: best.r };
  }
  const own = groups[v.rank]!;
  if (own.length > 0 || (jokers.length > 0 && v.mine.length <= 4)) {
    const cards = [...own];
    const rest = plain.filter((c) => !cards.includes(c));
    if (rest.length === 0 && cards.length + jokers.length <= 4) cards.push(...jokers);
    else if (cards.length === 0) cards.push(jokers[0]!);
    else if (cards.length < 3 && rest.length > 0 && mood(v.seq, me, 4) < (level === 'easy' ? 0.1 : 0.24)) cards.push(lonely(rest, groups));
    return { type: 'lay', cards: cards.slice(0, 4), rank: v.rank };
  }
  // Nothing of the rank: lie, or let it go.
  const dare = (level === 'easy' ? 0.3 : 0.5) - v.pile * 0.012 - (v.mine.length < 4 ? 0.1 : 0);
  if (plain.length > 0 && mood(v.seq, me, 5) < dare) {
    const cards = [lonely(plain, groups)];
    if (level !== 'easy' && plain.length > 5 && mood(v.seq, me, 6) < 0.3) cards.push(lonely(plain.filter((c) => c !== cards[0]), groups));
    return { type: 'lay', cards, rank: v.rank };
  }
  return { type: 'pass' };
}

/** The card that is hardest to get rid of honestly. */
const lonely = (list: readonly number[], groups: readonly (readonly number[])[]): number => list.reduce((a, b) => (groups[rankOf(b)]!.length < groups[rankOf(a)]!.length ? b : a));
