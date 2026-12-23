import { linesOf, openCols, rest, winning, type Grid } from './board.ts';

/** The computer's four in a row: alpha-beta, bounded by a number of positions. */
const WIN = 10000;

function judge(cells: readonly number[], g: Grid, me: number): number {
  let sum = 0;
  for (const line of linesOf(g)) {
    let mine = 0;
    let theirs = 0;
    for (const i of line) { const c = cells[i]!; if (c === me) mine += 1; else if (c !== 0) theirs += 1; }
    if (mine > 0 && theirs > 0) continue;
    if (mine === 3) sum += 14;
    else if (mine === 2) sum += 4;
    else if (mine === 1) sum += 1;
    else if (theirs === 3) sum -= 14;
    else if (theirs === 2) sum -= 4;
    else if (theirs === 1) sum -= 1;
  }
  return sum;
}

const order = (g: Grid, cols: readonly number[]): number[] => [...cols].sort((a, b) => Math.abs(a - (g.cols - 1) / 2) - Math.abs(b - (g.cols - 1) / 2));

function search(cells: number[], g: Grid, me: number, depth: number, alpha: number, beta: number, s: { left: number }): number {
  s.left -= 1;
  const cols = order(g, openCols(cells, g));
  if (cols.length === 0) return 0;
  if (depth === 0 || s.left <= 0) return judge(cells, g, me);
  let best = -Infinity;
  for (const c of cols) {
    const at = rest(cells, g, c) * g.cols + c;
    cells[at] = me;
    const v = winning(cells, g, at).length > 0 ? WIN + depth : -search(cells, g, 3 - me, depth - 1, -beta, -alpha, s);
    cells[at] = 0;
    if (v > best) best = v;
    if (v > alpha) alpha = v;
    if (alpha >= beta) break;
  }
  return best;
}

export function chooseCol(cells: readonly number[], g: Grid, me: number, level: 'easy' | 'medium' | 'hard', rand: () => number): number {
  const b = cells.slice();
  const cols = order(g, openCols(b, g));
  const deepest = level === 'easy' ? 1 : level === 'medium' ? 4 : 9;
  const s = { left: level === 'easy' ? 500 : level === 'medium' ? 4000 : 45000 };
  if (level === 'easy' && rand() < 0.3) return cols[Math.floor(rand() * cols.length)]!;
  let done: { c: number; v: number }[] = cols.map((c) => ({ c, v: 0 }));
  for (let depth = 1; depth <= deepest && s.left > 0; depth += 1) {
    const round: { c: number; v: number }[] = [];
    for (const { c } of done) {
      const at = rest(b, g, c) * g.cols + c;
      b[at] = me;
      const v = winning(b, g, at).length > 0 ? WIN * 2 : -search(b, g, 3 - me, depth, -Infinity, Infinity, s);
      b[at] = 0;
      round.push({ c, v });
      if (s.left <= 0) break;
    }
    if (round.length === done.length) done = round.sort((x, y) => y.v - x.v);
    if (done[0]!.v >= WIN) break;
  }
  const near = level === 'hard' ? 0 : level === 'medium' ? 3 : 8;
  const good = done.filter((x) => x.v >= done[0]!.v - near);
  return good[Math.floor(rand() * good.length)]!.c;
}
