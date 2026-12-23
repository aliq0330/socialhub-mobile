import { openPits, sow, storeOf } from './board.ts';

/** The computer's mangala: alpha-beta; another turn after the treasure does not cost depth. */
const other = (s: 0 | 1): 0 | 1 => (s === 0 ? 1 : 0);

function search(b: readonly number[], turn: 0 | 1, me: 0 | 1, depth: number, alpha: number, beta: number, s: { left: number }): number {
  s.left -= 1;
  const gap = b[storeOf(me)]! - b[storeOf(other(me))]!;
  const pits = openPits(b, turn);
  if (pits.length === 0) return gap * 10;
  if (depth <= 0 || s.left <= 0) return gap * 10 + openPits(b, me).length - openPits(b, other(me)).length;
  let best = turn === me ? -Infinity : Infinity;
  for (const p of pits) {
    const n = sow(b, turn, p);
    const more = n.end === 'again' && !n.sweep;
    const v = search(n.board, more ? turn : other(turn), me, more ? depth - 0.25 : depth - 1, alpha, beta, s);
    if (turn === me) { best = Math.max(best, v); alpha = Math.max(alpha, v); } else { best = Math.min(best, v); beta = Math.min(beta, v); }
    if (alpha >= beta) break;
  }
  return best;
}

export function choosePit(b: readonly number[], me: 0 | 1, level: 'easy' | 'medium' | 'hard', rand: () => number): number {
  const pits = openPits(b, me);
  if (level === 'easy' && rand() < 0.4) return pits[Math.floor(rand() * pits.length)]!;
  const depth = level === 'easy' ? 1 : level === 'medium' ? 3 : 7;
  const each = Math.floor((level === 'easy' ? 600 : level === 'medium' ? 4000 : 40000) / pits.length);
  const rated = pits.map((p) => {
    const n = sow(b, me, p);
    const more = n.end === 'again' && !n.sweep;
    return { p, v: search(n.board, more ? me : other(me), me, depth, -Infinity, Infinity, { left: each }) };
  });
  const top = Math.max(...rated.map((x) => x.v));
  const good = rated.filter((x) => x.v >= top - (level === 'hard' ? 0 : level === 'medium' ? 5 : 20));
  return good[Math.floor(rand() * good.length)]!.p;
}
