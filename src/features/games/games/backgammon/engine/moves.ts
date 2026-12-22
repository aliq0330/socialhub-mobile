/**
 * The moves of tavla on a plain board. Every side sees the board from its own chair: `men[1..24]` are its points (1 = deepest in its own
 * home), `men[0]` the men it took off and `men[25]` its men on the bar. The rival's point p is my point 25 - p.
 */
export type Men = readonly number[];
export interface Hop {
  from: number;
  /** 0 = off the board. */
  to: number;
  die: number;
  /** A single rival man was sent to the bar. */
  hit: boolean;
}

export const BAR = 25;
export const MEN = 15;
export const START: Men = Array.from({ length: 26 }, (_, i) => ({ 24: 2, 13: 5, 8: 3, 6: 5 } as Record<number, number>)[i] ?? 0);
export const pips = (men: Men): number => men.reduce((a, n, i) => a + n * i, 0);
/** The dice as the player may use them: a double counts four times. */
export const spread = (dice: readonly number[]): number[] => (dice[0] === dice[1] ? [dice[0]!, dice[0]!, dice[0]!, dice[0]!] : [...dice]);
const farthest = (men: Men): number => { for (let i = BAR; i > 0; i -= 1) if (men[i]! > 0) return i; return 0; };

/** One man with one die, by the way men go; null when it is not possible. */
export function hop(men: Men, foe: Men, from: number, die: number): Hop | null {
  if (from < 1 || from > BAR || men[from]! < 1 || (men[BAR]! > 0 && from !== BAR)) return null;
  const to = from - die;
  if (to >= 1) return foe[25 - to]! > 1 ? null : { from, to, die, hit: foe[25 - to] === 1 };
  const far = farthest(men);
  if (far > 6 || (to < 0 && far > from)) return null;
  return { from, to: 0, die, hit: false };
}

export function applyHop(men: Men, foe: Men, h: Hop): { men: number[]; foe: number[] } {
  const a = men.slice();
  const b = foe.slice();
  a[h.from]! -= 1;
  a[h.to]! += 1;
  if (h.hit) { b[25 - h.to]! -= 1; b[BAR]! += 1; }
  return { men: a, foe: b };
}

const without = (dice: readonly number[], die: number): number[] => { const i = dice.indexOf(die); return dice.filter((_, k) => k !== i); };

/** How many of these dice can be used at best. */
export function reach(men: Men, foe: Men, dice: readonly number[]): number {
  let best = 0;
  for (const die of new Set(dice)) {
    for (let from = BAR; from > 0; from -= 1) {
      const h = hop(men, foe, from, die);
      if (!h) continue;
      const rest = without(dice, die);
      const next = applyHop(men, foe, h);
      best = Math.max(best, 1 + (rest.length ? reach(next.men, next.foe, rest) : 0));
      if (best === dice.length) return best;
    }
  }
  return best;
}

/** The hops a player may start with now: both dice must be used when that is possible, and the higher one when only one can be. */
export function legalHops(men: Men, foe: Men, dice: readonly number[]): Hop[] {
  const most = reach(men, foe, dice);
  if (most === 0) return [];
  const out: Hop[] = [];
  for (const die of [...new Set(dice)].sort((a, b) => b - a)) {
    for (let from = BAR; from > 0; from -= 1) {
      const h = hop(men, foe, from, die);
      if (!h) continue;
      const next = applyHop(men, foe, h);
      if (1 + (dice.length > 1 ? reach(next.men, next.foe, without(dice, die)) : 0) === most) out.push(h);
    }
    if (most === 1 && dice.length === 2 && out.length > 0) break;
  }
  return out;
}

/** Plays hops given as (from, die). Null when one of them, or stopping early, is against the rules. */
export function playTurn(men: Men, foe: Men, dice: readonly number[], wanted: readonly { from: number; die: number }[]): { men: number[]; foe: number[]; hops: Hop[] } | null {
  let a = men.slice();
  let b = foe.slice();
  let left = [...dice];
  const hops: Hop[] = [];
  for (const w of wanted) {
    const h = legalHops(a, b, left).find((x) => x.from === w.from && x.die === w.die);
    if (!h) return null;
    ({ men: a, foe: b } = applyHop(a, b, h));
    left = without(left, h.die);
    hops.push(h);
    if (a[0] === MEN) return { men: a, foe: b, hops };
  }
  return left.length > 0 && legalHops(a, b, left).length > 0 ? null : { men: a, foe: b, hops };
}

export interface Turn {
  men: Men;
  foe: Men;
  hops: Hop[];
}

/** Every different position this throw can lead to. */
export function allTurns(men: Men, foe: Men, dice: readonly number[]): Turn[] {
  const found = new Map<string, Turn>();
  let most = 0;
  const walk = (a: Men, b: Men, left: readonly number[], hops: Hop[]) => {
    let any = false;
    const same = left.length > 1 && left[0] === left[1];
    for (const die of new Set(left)) {
      // Doubles: the order of the men does not matter, so the farthest goes first.
      for (let from = same && hops.length ? hops.at(-1)!.from : BAR; from > 0; from -= 1) {
        const h = hop(a, b, from, die);
        if (!h) continue;
        any = true;
        const next = applyHop(a, b, h);
        walk(next.men, next.foe, without(left, die), [...hops, h]);
      }
    }
    if (any || hops.length < most) return;
    if (hops.length > most) { most = hops.length; found.clear(); }
    const key = `${a.join()}|${b.join()}`;
    if (!found.has(key)) found.set(key, { men: a, foe: b, hops });
  };
  // The higher die first: when one man can go with either, that is the one the rules ask for.
  walk(men, foe, [...dice].sort((a, b) => b - a), []);
  let turns = [...found.values()];
  if (most === 1 && dice.length === 2) { const top = Math.max(...turns.map((x) => x.hops[0]!.die)); turns = turns.filter((x) => x.hops[0]!.die === top); }
  return most === 0 ? [] : turns;
}
