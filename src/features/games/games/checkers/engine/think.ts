import { apply, legalMoves, other, type Board, type Move, type Rules, type Side } from './board.ts';

/** The computer's draughts: alpha-beta over men, kings and places. Bounded by a number of positions, so a phone never hangs. */
const MAN = 100;
const KING = { turkish: 420, diagonal: 310 };
const WIN = 100000;

export function evaluate(b: Board, turn: Side, rules: Rules): number {
  let sum = 0;
  let men = 0;
  for (let i = 0; i < 64; i += 1) {
    const c = b[i]!;
    if (c === '.') continue;
    men += 1;
    const r = i >> 3;
    const f = i & 7;
    const mid = 3.5 - Math.abs(f - 3.5);
    if (c === 'w') sum += MAN + r * r * 0.9 + mid * 2 + (r === 0 ? 8 : 0) + (rules === 'turkish' && r > 0 && b[i - 8] === 'w' ? 5 : 0);
    else if (c === 'b') sum -= MAN + (7 - r) * (7 - r) * 0.9 + mid * 2 + (r === 7 ? 8 : 0) + (rules === 'turkish' && r < 7 && b[i + 8] === 'b' ? 5 : 0);
    else sum += (c === 'W' ? 1 : -1) * (KING[rules] + mid * 3);
  }
  // Whoever is ahead wants to swap men.
  sum *= 1 + (32 - men) * 0.004;
  return turn === 'w' ? sum : -sum;
}

interface Search { left: number; rules: Rules }

function search(b: Board, turn: Side, depth: number, alpha: number, beta: number, s: Search, ply: number): number {
  s.left -= 1;
  const moves = legalMoves(b, turn, s.rules);
  if (moves.length === 0) return ply - WIN;
  // A position in the middle of an exchange is not judged.
  if ((depth <= 0 && moves[0]!.takes.length === 0) || s.left <= 0 || ply > 24) return evaluate(b, turn, s.rules);
  let best = -Infinity;
  for (const m of moves) {
    const v = -search(apply(b, m), other(turn), depth - 1, -beta, -alpha, s, ply + 1);
    if (v > best) best = v;
    if (v > alpha) alpha = v;
    if (alpha >= beta) break;
  }
  return best;
}

export function chooseMove(b: Board, turn: Side, rules: Rules, level: 'easy' | 'medium' | 'hard', rand: () => number, seen: (next: Board) => boolean): Move | null {
  const moves = legalMoves(b, turn, rules);
  if (moves.length <= 1) return moves[0] ?? null;
  if (level === 'easy' && rand() < 0.35) return moves[Math.floor(rand() * moves.length)]!;
  const budget = level === 'easy' ? 400 : level === 'medium' ? 2500 : 16000;
  const deepest = level === 'easy' ? 1 : level === 'medium' ? 4 : 10;
  const s: Search = { left: budget, rules };
  let order = moves.map((m) => ({ m, v: 0 }));
  let done = order;
  for (let depth = 0; depth <= deepest; depth += 1) {
    let alpha = -Infinity;
    const round: { m: Move; v: number }[] = [];
    for (const { m } of order) {
      const next = apply(b, m);
      let v = -search(next, other(turn), depth, -Infinity, -alpha, s, 1);
      if (v > -50 && seen(next)) v -= 60;
      round.push({ m, v });
      if (s.left <= 0) break;
      alpha = Math.max(alpha, v - 1);
    }
    if (round.length === order.length) { done = round.sort((x, y) => y.v - x.v); order = done; }
    if (s.left <= 0) break;
  }
  const spread = level === 'hard' ? 3 : level === 'medium' ? 10 : 30;
  const good = done.filter((x) => x.v >= done[0]!.v - spread);
  return good[Math.floor(rand() * good.length)]!.m;
}
