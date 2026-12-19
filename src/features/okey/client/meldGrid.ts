import type { TableMeld } from '../engine/melds.ts';
import type { OnTable } from '../engine/types.ts';

/**
 * Where the melds lie on the felt (101). The felt is two lanes (left and right half), each 13 columns x 13 rows; column k is the number k.
 * A meld takes one row of a lane and sits in the columns of its own numbers: a run starts at its first number; a set starts at its
 * number and grows toward the middle column 7 (numbers up to 7 start there, higher numbers end there). It never leaves the 13 columns.
 * Melds fill the left lane top to bottom, then the right lane, in the order they were laid (by id). The position is a pure function of
 * the table, so every phone shows the same picture.
 */
export const GRID_COLS = 13;
export const GRID_ROWS = 13;
export const PAIR_LANES = 3;

export interface MeldSpot { id: number; lane: number; row: number; col: number; len: number }

/** First column (1..13) and length of a set or run on the felt. */
export function spanOf(m: TableMeld): { col: number; len: number } {
  const len = m.tiles.length;
  let col: number;
  if (m.kind === 'run') col = m.start;
  else if (m.kind === 'set') col = m.value <= 7 ? m.value : m.value - len + 1;
  else col = 1;
  return { col: Math.max(1, Math.min(GRID_COLS - len + 1, col)), len };
}

/** One spot per set/run. Beyond the 26 rows of the two lanes a meld goes to the first row where its columns are free (last row as the last resort). */
export function placeMelds(melds: readonly OnTable[]): MeldSpot[] {
  const list = melds.filter((m) => m.meld.kind !== 'pair').slice().sort((a, b) => a.id - b.id);
  const out: MeldSpot[] = [];
  const slots = GRID_ROWS * 2;
  list.forEach((m, i) => {
    const { col, len } = spanOf(m.meld);
    if (i < slots) { out.push({ id: m.id, lane: Math.floor(i / GRID_ROWS), row: i % GRID_ROWS, col, len }); return; }
    for (let s = 0; s < slots; s++) {
      const lane = Math.floor(s / GRID_ROWS); const row = s % GRID_ROWS;
      const clash = out.some((o) => o.lane === lane && o.row === row && o.col < col + len && col < o.col + o.len);
      if (!clash) { out.push({ id: m.id, lane, row, col, len }); return; }
    }
    out.push({ id: m.id, lane: 1, row: GRID_ROWS - 1, col, len });
  });
  return out;
}

export interface PairSpot { id: number; lane: number; row: number }

/** Pairs of players who opened with pairs: three lanes of 13 rows, filled lane by lane in the order they were laid. */
export function placePairs(melds: readonly OnTable[]): PairSpot[] {
  const list = melds.filter((m) => m.meld.kind === 'pair').slice().sort((a, b) => a.id - b.id);
  const cap = PAIR_LANES * GRID_ROWS;
  return list.map((m, i) => { const k = Math.min(i, cap - 1); return { id: m.id, lane: Math.floor(k / GRID_ROWS), row: k % GRID_ROWS }; });
}

/** The column (1..13) of the cell a meld gains when it grows into `next`: the empty place where the tile would go. */
export function growthCol(old: TableMeld, next: TableMeld): number {
  const a = spanOf(old);
  const b = spanOf(next);
  return b.col < a.col ? b.col : a.col + a.len;
}
