/**
 * Turkish mangala on fourteen places: 0..5 the first player's pits from their left to right, 6 their treasure, 7..12 and 13 the same for the other
 * one. Stones go round against the clock: 0, 1, ... 13, 0. Pure.
 */
export const PITS = 6;
export const STONES = 4;
export type End = 'again' | 'even' | 'empty' | null;

export interface Sown {
  board: number[];
  /** Where each stone falls, in order. */
  path: number[];
  end: End;
  /** What was won at the end: taken out of these places into the treasure. */
  from: number[];
  won: number;
  /** One side has no stones left: whoever is empty takes what the other one still has. */
  sweep: { by: 0 | 1; won: number } | null;
}

export const storeOf = (side: 0 | 1): number => (side === 0 ? 6 : 13);
export const pitsOf = (side: 0 | 1): number[] => Array.from({ length: PITS }, (_, i) => (side === 0 ? i : i + 7));
export const mineOf = (side: 0 | 1, i: number): boolean => (side === 0 ? i < 6 : i > 6 && i < 13);
/** The pit across the board. */
export const across = (i: number): number => 12 - i;
export const startBoard = (): number[] => Array.from({ length: 14 }, (_, i) => (i === 6 || i === 13 ? 0 : STONES));
export const openPits = (b: readonly number[], side: 0 | 1): number[] => pitsOf(side).filter((i) => b[i]! > 0);

export function sow(old: readonly number[], side: 0 | 1, pit: number): Sown {
  const b = old.slice();
  const store = storeOf(side);
  const skip = storeOf(side === 0 ? 1 : 0);
  let hand = b[pit]!;
  const path: number[] = [];
  b[pit] = 0;
  // The first stone stays in its own pit; a single stone moves on.
  let at = hand > 1 ? pit - 1 : pit;
  while (hand > 0) {
    at = (at + 1) % 14;
    if (at === skip) continue;
    b[at] = b[at]! + 1;
    path.push(at);
    hand -= 1;
  }
  let end: End = null;
  let from: number[] = [];
  let won = 0;
  if (at === store) end = 'again';
  else if (!mineOf(side, at) && b[at]! % 2 === 0) { end = 'even'; from = [at]; } else if (mineOf(side, at) && b[at] === 1 && b[across(at)]! > 0) { end = 'empty'; from = [at, across(at)]; }
  for (const i of from) { won += b[i]!; b[i] = 0; }
  b[store] = b[store]! + won;
  let sweep: Sown['sweep'] = null;
  for (const s of [side, side === 0 ? 1 : 0] as const) {
    if (sweep || openPits(b, s).length > 0) continue;
    let rest = 0;
    for (const i of pitsOf(s === 0 ? 1 : 0)) { rest += b[i]!; b[i] = 0; }
    b[storeOf(s)] = b[storeOf(s)]! + rest;
    sweep = { by: s, won: rest };
  }
  return { board: b, path, end, from, won, sweep };
}
