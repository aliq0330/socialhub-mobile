import { rankOf, suitOf } from '../../../kit/cards/cards.ts';

/**
 * Sets and runs of 51 (docs/CARD-GAMES.md). Two packs and two jokers: a card is 0..103 (`faceOf` = card of one pack), 104 and 105 are jokers.
 * A place of a run is 0..13: the ace is 0 before the two and 13 after the king. Pure.
 */
export const DECK: readonly number[] = Array.from({ length: 106 }, (_, i) => i);
export const isJoker = (c: number): boolean => c > 103;
/** 0..51, or 52 for a joker (the picture of the card). */
export const faceOf = (c: number): number => (isJoker(c) ? 52 : c % 52);
const suit = (c: number): number => suitOf(faceOf(c));
const rank = (c: number): number => rankOf(faceOf(c));
export const JOKER_POINTS = 25;
export const placePoints = (place: number): number => (place === 13 ? 11 : place >= 9 ? 10 : place + 1);
/** What a card costs in the hand at the end. */
export const handPoints = (c: number): number => (isJoker(c) ? JOKER_POINTS : rank(c) === 0 ? 11 : placePoints(rank(c)));

export type Meld =
  | { kind: 'set'; rank: number; cards: number[] }
  /** `from` = place of the first card. */
  | { kind: 'run'; suit: number; from: number; cards: number[] };

export const pointsOf = (m: Meld): number => (m.kind === 'set' ? m.cards.length * (m.rank === 0 ? 11 : placePoints(m.rank)) : m.cards.reduce((n, _, i) => n + placePoints(m.from + i), 0));
/** The face a card of a run stands for. */
export const standsFor = (m: Meld, i: number): number | null => (m.kind === 'run' ? m.suit * 13 + ((m.from + i) % 13) : isJoker(m.cards[i]!) ? null : faceOf(m.cards[i]!));

/** Puts loose cards in order as a set or a run; null when they are neither. A joker fills a gap first, then goes to the high end, then to the low one. */
export function arrange(cards: readonly number[]): Meld | null {
  const plain = cards.filter((c) => !isJoker(c));
  const jokers = cards.filter(isJoker);
  if (cards.length < 3 || cards.length > 13 || plain.length < 2) return null;
  if (plain.every((c) => rank(c) === rank(plain[0]!))) {
    if (cards.length > 4 || new Set(plain.map(suit)).size !== plain.length) return null;
    return { kind: 'set', rank: rank(plain[0]!), cards: [...[...plain].sort((a, b) => suit(a) - suit(b)), ...jokers] };
  }
  if (plain.some((c) => suit(c) !== suit(plain[0]!))) return null;
  let best: Meld | null = null;
  for (const high of [false, true]) {
    const at = new Map(plain.map((c) => [rank(c) === 0 && high ? 13 : rank(c), c]));
    if (at.size !== plain.length) return null;
    const places = [...at.keys()];
    const [lo, hi] = [Math.min(...places), Math.max(...places)];
    const spare = jokers.length - (hi - lo + 1 - plain.length);
    if (spare < 0) continue;
    const up = Math.min(spare, 13 - hi);
    const from = lo - (spare - up);
    if (from < 0) continue;
    const free = [...jokers];
    const m: Meld = { kind: 'run', suit: suit(plain[0]!), from, cards: Array.from({ length: cards.length }, (_, i) => at.get(from + i) ?? free.pop()!) };
    if (!best || pointsOf(m) > pointsOf(best)) best = m;
  }
  return best;
}

/** The meld with one more card at an end of it; null when it does not fit. */
export function extend(m: Meld, c: number): Meld | null {
  if (m.kind === 'set') {
    if (m.cards.length > 3) return null;
    if (!isJoker(c) && (rank(c) !== m.rank || m.cards.some((x) => !isJoker(x) && suit(x) === suit(c)))) return null;
    return { ...m, cards: [...m.cards, c] };
  }
  const end = m.from + m.cards.length;
  if (m.cards.length > 12) return null;
  if (isJoker(c)) return end <= 13 ? { ...m, cards: [...m.cards, c] } : m.from > 0 ? { ...m, from: m.from - 1, cards: [c, ...m.cards] } : null;
  if (suit(c) !== m.suit) return null;
  if (end <= 13 && rank(c) === end % 13) return { ...m, cards: [...m.cards, c] };
  return m.from > 0 && rank(c) === m.from - 1 ? { ...m, from: m.from - 1, cards: [c, ...m.cards] } : null;
}

/** The real card takes the place of the joker that stands for it; null when there is none. */
export function swapJoker(m: Meld, c: number): { meld: Meld; joker: number } | null {
  if (isJoker(c)) return null;
  const i = m.cards.findIndex((x, k) => isJoker(x) && (m.kind === 'run' ? standsFor(m, k) === faceOf(c) : rank(c) === m.rank && m.cards.every((y) => isJoker(y) || suit(y) !== suit(c))));
  return i < 0 ? null : { meld: { ...m, cards: m.cards.map((x, k) => (k === i ? c : x)) }, joker: m.cards[i]! };
}

export interface Plan { melds: Meld[]; points: number; left: number[] }
/**
 * The best way to lay down a hand. `points`: as many points on the table as possible (to open); otherwise as few as possible stay in the hand.
 * One card is always left to throw. `must` has to be among the laid ones.
 */
export function solve(hand: readonly number[], o: { goal: 'points' | 'left'; must?: number | null; keep?: number }): Plan {
  const cards = [...hand].sort((a, b) => faceOf(a) - faceOf(b) || a - b);
  const n = cards.length;
  const jokers = cards.map((c, i) => (isJoker(c) ? i : -1)).filter((i) => i >= 0);
  const keep = o.keep ?? 1;
  const spots = new Map<number, number[]>();
  cards.forEach((c, i) => { if (!isJoker(c)) spots.set(faceOf(c), [...(spots.get(faceOf(c)) ?? []), i]); });
  const value = (idx: readonly number[], points: number) => (o.goal === 'points' ? points : idx.reduce((a, i) => a + (isJoker(cards[i]!) ? 6 : handPoints(cards[i]!)), 0)) - idx.filter((i) => isJoker(cards[i]!)).length * (o.goal === 'points' ? 0.5 : 0) + (o.must != null && idx.some((i) => cards[i] === o.must) ? 10_000 : 0);
  interface Best { v: number; melds: number[][]; dead: number }
  const memo = new Map<number, Best>();
  const dfs = (used: number): Best => {
    const known = memo.get(used);
    if (known) return known;
    let i = 0;
    while (i < n && (used & (1 << i) || isJoker(cards[i]!))) i += 1;
    if (i >= n) return { v: 0, melds: [], dead: jokers.filter((j) => !(used & (1 << j))).length };
    const free = jokers.filter((j) => !(used & (1 << j)));
    const open = (face: number): number => spots.get(face)?.find((k) => k !== i && !(used & (1 << k))) ?? -1;
    const skip = dfs(used | (1 << i));
    let best: Best = { ...skip, dead: skip.dead + 1 };
    const tryIt = (idx: number[], points: number) => {
      const rest = dfs(idx.reduce((m, k) => m | (1 << k), used));
      const v = rest.v + value(idx, points);
      // Without a card to throw the last meld may not be laid: such a way is worth less than any other.
      if (v > best.v + 1e-9) best = { v, melds: [idx, ...rest.melds], dead: rest.dead };
    };
    const [s, r] = [suit(cards[i]!), rank(cards[i]!)];
    const mates = [0, 1, 2, 3].filter((x) => x !== s).map((x) => open(x * 13 + r)).filter((k) => k >= 0);
    const each = r === 0 ? 11 : placePoints(r);
    for (let mask = 1; mask < 1 << mates.length; mask += 1) {
      const group = [i, ...mates.filter((_, k) => mask & (1 << k))];
      for (let j = 0; j <= free.length && group.length + j <= 4; j += 1) if (group.length + j >= 3) tryIt([...group, ...free.slice(0, j)], (group.length + j) * each);
    }
    for (const at of r === 0 ? [0, 13] : [r]) {
      for (let len = 3; len <= 5; len += 1) {
        for (let from = Math.max(0, at - len + 1); from <= at && from + len <= 14; from += 1) {
          const idx: number[] = [];
          let j = 0;
          let points = 0;
          for (let p = from; p < from + len; p += 1) {
            const k = p === at ? i : p % 13 === r ? -1 : open(s * 13 + (p % 13));
            points += placePoints(p);
            if (k >= 0) idx.push(k); else if (j < free.length) { idx.push(free[j]!); j += 1; } else { idx.length = 0; break; }
          }
          if (idx.length === len && len - j >= 2) tryIt(idx, points);
        }
      }
    }
    memo.set(used, best);
    return best;
  };
  let found = dfs(0);
  if (found.dead < keep) {
    // Every card would be laid: try without one after the other.
    found = cards.map((c, i) => ({ c, i })).filter(({ c }) => c !== o.must).map(({ i }) => { memo.clear(); return dfs(1 << i); }).reduce((a, b) => (b.v > a.v ? b : a), { v: -1, melds: [], dead: n } as Best);
  }
  const melds = found.melds.map((idx) => arrange(idx.map((k) => cards[k]!))!);
  const laid = new Set(melds.flatMap((m) => m.cards));
  return { melds, points: melds.reduce((a, m) => a + pointsOf(m), 0), left: hand.filter((c) => !laid.has(c)) };
}
