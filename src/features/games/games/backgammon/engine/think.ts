import { BAR, allTurns, hop, pips, spread, type Men, type Turn } from './moves.ts';

/** Out of 36 throws, how many let `foe` hit the man on my point `p`? */
export function shots(men: Men, foe: Men, p: number): number {
  let n = 0;
  const target = 25 - p;
  for (let a = 1; a <= 6; a += 1) {
    for (let b = a; b <= 6; b += 1) {
      const dice = spread([a, b]);
      let hits = false;
      for (let from = BAR; from > target && !hits; from -= 1) {
        if (foe[from]! < 1 || (foe[BAR]! > 0 && from !== BAR)) continue;
        for (const order of a === b ? [dice] : [[a, b], [b, a]]) {
          let at = from;
          for (const d of order) {
            const h = at === from ? hop(foe, men, at, d) : at - d >= 1 && men[25 - (at - d)]! <= 1 ? { to: at - d } : null;
            if (!h || h.to < target) break;
            at = h.to;
            if (at === target) { hits = true; break; }
            // A man still waiting on the bar has to come in first.
            if (from === BAR && foe[BAR]! > 1) break;
          }
          if (hits) break;
        }
      }
      if (hits) n += a === b ? 1 : 2;
    }
  }
  return n;
}

const contact = (men: Men, foe: Men): boolean => {
  const last = (m: Men) => { for (let i = BAR; i > 0; i -= 1) if (m[i]! > 0) return i; return 0; };
  return last(men) + last(foe) > 25;
};

/** How good a position is for the side that has just moved. */
export function rate(men: Men, foe: Men): number {
  let v = pips(foe) - pips(men) + (men[0]! - foe[0]!) * 6;
  if (!contact(men, foe)) {
    // A race: bring everybody home, waste nothing on the low points.
    for (let i = 7; i <= 24; i += 1) v -= men[i]! * 1.5;
    return v - Math.max(0, men[1]! - 2) * 2;
  }
  let home = 0;
  let run = 0;
  for (let i = 1; i <= 24; i += 1) {
    const n = men[i]!;
    if (n >= 2) {
      run += 1;
      if (i <= 6) home += 1;
      v += (i >= 4 && i <= 8 ? 9 : i <= 3 ? 4 : i >= 18 && i <= 22 ? 8 : 3) + run * run * 0.9;
      if (n > 3) v -= (n - 3) * 2.2;
    } else {
      run = 0;
      if (n === 1) v -= (shots(men, foe, i) / 36) * (25 - i + 7) * 1.15 + (i > 18 ? 1 : 2);
    }
  }
  v += foe[BAR]! * (7 + home * home * 1.7);
  v -= men[BAR]! * 12;
  return v;
}

export function bestTurn(men: Men, foe: Men, dice: readonly number[], noise: number, rand: () => number): Turn | null {
  const turns = allTurns(men, foe, dice);
  let best: Turn | null = null;
  let top = -Infinity;
  for (const x of turns) {
    const v = (x.men[0] === 15 ? 1000 : rate(x.men, x.foe)) + rand() * noise;
    if (v > top) { top = v; best = x; }
  }
  return best;
}

/** Rough chance to win before the throw, from the race and the rating. */
export function chance(men: Men, foe: Men): number {
  const lead = (pips(foe) - pips(men) + 4) / Math.max(20, pips(men));
  const place = contact(men, foe) ? (rate(men, foe) - rate(foe, men)) / 260 : 0;
  return 1 / (1 + Math.exp(-(lead * 9 + place * 3)));
}
