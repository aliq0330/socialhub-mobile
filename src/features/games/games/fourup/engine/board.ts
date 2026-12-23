/** Four in a row on an upright board. Cells run from the bottom left, row by row; 0 empty, 1 and 2 the two players. Pure. */
export interface Grid { cols: number; rows: number }
export const GRIDS: Readonly<Record<number, Grid>> = { 7: { cols: 7, rows: 6 }, 8: { cols: 8, rows: 7 }, 9: { cols: 9, rows: 7 } };

export const emptyCells = (g: Grid): number[] => Array.from({ length: g.cols * g.rows }, () => 0);
/** The row a disc comes to rest in, -1 when the column is full. */
export function rest(cells: readonly number[], g: Grid, col: number): number {
  for (let r = 0; r < g.rows; r += 1) if (cells[r * g.cols + col] === 0) return r;
  return -1;
}
export const openCols = (cells: readonly number[], g: Grid): number[] => Array.from({ length: g.cols }, (_, c) => c).filter((c) => cells[(g.rows - 1) * g.cols + c] === 0);

const WAYS = [[1, 0], [0, 1], [1, 1], [1, -1]] as const;
const lines = new Map<number, readonly (readonly number[])[]>();
/** Every line of four of a board. */
export function linesOf(g: Grid): readonly (readonly number[])[] {
  const known = lines.get(g.cols);
  if (known) return known;
  const out: number[][] = [];
  for (let r = 0; r < g.rows; r += 1) {
    for (let c = 0; c < g.cols; c += 1) {
      for (const [dc, dr] of WAYS) {
        const [ec, er] = [c + dc * 3, r + dr * 3];
        if (ec < g.cols && er >= 0 && er < g.rows) out.push([0, 1, 2, 3].map((i) => (r + dr * i) * g.cols + c + dc * i));
      }
    }
  }
  lines.set(g.cols, out);
  return out;
}

/** All cells of the fours (or longer) that go through this cell. */
export function winning(cells: readonly number[], g: Grid, at: number): number[] {
  const who = cells[at]!;
  if (who === 0) return [];
  const c0 = at % g.cols;
  const r0 = Math.floor(at / g.cols);
  const out = new Set<number>();
  for (const [dc, dr] of WAYS) {
    const row = [at];
    for (const s of [1, -1]) {
      for (let k = 1; ; k += 1) {
        const [c, r] = [c0 + dc * k * s, r0 + dr * k * s];
        if (c < 0 || c >= g.cols || r < 0 || r >= g.rows || cells[r * g.cols + c] !== who) break;
        row.push(r * g.cols + c);
      }
    }
    if (row.length >= 4) row.forEach((x) => out.add(x));
  }
  return [...out].sort((a, b) => a - b);
}
