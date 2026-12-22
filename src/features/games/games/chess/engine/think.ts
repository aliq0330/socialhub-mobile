import { apply, inCheck, legalMoves, pseudoMoves, sideOf, type Move, type Position } from './board.ts';

/** The computer's chess: material, piece places, alpha-beta with a quiet search at the end. Bounded by a number of positions, so a phone never hangs. */
const VALUE: Readonly<Record<string, number>> = { p: 100, n: 320, b: 332, r: 500, q: 920, k: 0 };
/** Places from white's side, rank 8 first. */
const TABLE: Readonly<Record<string, readonly number[]>> = {
  p: [0, 0, 0, 0, 0, 0, 0, 0, 60, 60, 60, 60, 60, 60, 60, 60, 12, 14, 24, 34, 34, 24, 14, 12, 5, 6, 12, 28, 28, 12, 6, 5, 0, 0, 2, 24, 24, 2, 0, 0, 4, -4, -8, 2, 2, -8, -4, 4, 4, 9, 9, -22, -22, 9, 9, 4, 0, 0, 0, 0, 0, 0, 0, 0],
  n: [-50, -38, -30, -30, -30, -30, -38, -50, -38, -18, 0, 3, 3, 0, -18, -38, -30, 3, 11, 16, 16, 11, 3, -30, -30, 6, 16, 21, 21, 16, 6, -30, -30, 1, 16, 20, 20, 16, 1, -30, -30, 5, 11, 14, 14, 11, 5, -30, -38, -18, 0, 5, 5, 0, -18, -38, -50, -34, -30, -28, -28, -30, -34, -50],
  b: [-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 6, 10, 10, 6, 0, -10, -10, 6, 6, 10, 10, 6, 6, -10, -10, 1, 11, 10, 10, 11, 1, -10, -10, 10, 10, 9, 9, 10, 10, -10, -10, 8, 0, 1, 1, 0, 8, -10, -20, -10, -14, -10, -10, -14, -10, -20],
  r: [2, 2, 2, 4, 4, 2, 2, 2, 8, 12, 12, 12, 12, 12, 12, 8, -4, 0, 0, 0, 0, 0, 0, -4, -4, 0, 0, 0, 0, 0, 0, -4, -4, 0, 0, 0, 0, 0, 0, -4, -4, 0, 0, 0, 0, 0, 0, -4, -4, 0, 0, 0, 0, 0, 0, -4, -2, 0, 4, 8, 8, 5, 0, -2],
  q: [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5, 0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -4, -5, -10, -10, -20],
  k: [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10, 18, 18, -4, -6, -6, -4, 18, 18, 20, 30, 12, 0, 0, 8, 32, 20],
};
const ENDKING = Array.from({ length: 64 }, (_, i) => 24 - 8 * Math.max(Math.abs((i & 7) - 3.5), Math.abs((i >> 3) - 3.5)));

/** Value of the position for the side to move. */
export function evaluate(p: Position): number {
  let sum = 0;
  let heavy = 0;
  let bishops = 0;
  for (let i = 0; i < 64; i += 1) {
    const c = p.board[i]!;
    if (c === '.') continue;
    const k = c.toLowerCase();
    if (k !== 'p' && k !== 'k') heavy += VALUE[k]!;
    if (k === 'k') continue;
    const white = c < 'a';
    const v = VALUE[k]! + TABLE[k]![white ? (7 - (i >> 3)) * 8 + (i & 7) : i]!;
    sum += white ? v : -v;
    if (k === 'b') bishops += white ? 1 : 16;
  }
  if ((bishops & 15) >= 2) sum += 30;
  if (bishops >> 4 >= 2) sum -= 30;
  const wk = p.board.indexOf('K');
  const bk = p.board.indexOf('k');
  if (wk >= 0 && bk >= 0) {
    if (heavy < 2600) {
      sum += ENDKING[wk]! - ENDKING[bk]!;
      // Drive a lone king to the edge and come closer.
      if (Math.abs(sum) > 350) {
        const near = 14 - Math.abs((wk & 7) - (bk & 7)) - Math.abs((wk >> 3) - (bk >> 3));
        sum += sum > 0 ? near * 5 - ENDKING[bk]! * 1.5 : -(near * 5 - ENDKING[wk]! * 1.5);
      }
    } else sum += TABLE.k![(7 - (wk >> 3)) * 8 + (wk & 7)]! - TABLE.k![bk]!;
  }
  return p.turn === 'w' ? sum : -sum;
}

const MATE = 100000;
const worth = (p: Position, m: Move): number => {
  const t = p.board[m.to]!;
  return (t === '.' ? 0 : 10 * VALUE[t.toLowerCase()]! - VALUE[p.board[m.from]!.toLowerCase()]! / 10 + 1000) + (m.promo === 'q' ? 9000 : 0);
};

interface Search { left: number }

function quiet(p: Position, alpha: number, beta: number, s: Search, depth: number): number {
  s.left -= 1;
  const stand = evaluate(p);
  if (stand >= beta || depth === 0 || s.left <= 0) return stand;
  let a = Math.max(alpha, stand);
  let best = stand;
  const list = pseudoMoves(p, true).sort((x, y) => worth(p, y) - worth(p, x));
  for (const m of list) {
    const t = p.board[m.to]!.toLowerCase();
    if (t === 'k') return MATE;
    if (stand + (VALUE[t] ?? 100) + (m.promo ? 800 : 0) + 120 < a) continue;
    const next = apply(p, m);
    if (inCheck(next, p.turn)) continue;
    const v = -quiet(next, -beta, -a, s, depth - 1);
    if (v > best) best = v;
    if (v > a) a = v;
    if (a >= beta) break;
  }
  return best;
}

function search(p: Position, depth: number, alpha: number, beta: number, s: Search, ply: number): number {
  if (depth <= 0 || s.left <= 0) return quiet(p, alpha, beta, s, 5);
  s.left -= 1;
  let a = alpha;
  let best = -MATE * 2;
  let any = false;
  const list = pseudoMoves(p).sort((x, y) => worth(p, y) - worth(p, x));
  for (const m of list) {
    const next = apply(p, m);
    if (inCheck(next, p.turn)) continue;
    any = true;
    const v = -search(next, depth - 1, -beta, -a, s, ply + 1);
    if (v > best) best = v;
    if (v > a) a = v;
    if (a >= beta) break;
  }
  if (!any) return inCheck(p) ? -MATE + ply : 0;
  return best;
}

/** The computer's move. `positions` bounds the work; `noise` (hundredths of a pawn) makes weaker levels human. */
export function chooseMove(p: Position, level: 'easy' | 'medium' | 'hard', rand: () => number, avoid: (next: Position) => boolean = () => false): Move | null {
  const [depth, positions, noise] = { easy: [1, 900, 90], medium: [2, 5000, 26], hard: [4, 16000, 4] }[level] as [number, number, number];
  let list = legalMoves(p).map((m) => ({ m, v: worth(p, m) }));
  if (list.length === 0) return null;
  if (level === 'easy' && rand() < 0.16) return list[Math.floor(rand() * list.length)]!.m;
  const s: Search = { left: positions };
  // Deeper step by step: when the budget runs out the last complete round counts.
  let order = list.sort((a, b) => b.v - a.v);
  for (let d = 1; d <= depth; d += 1) {
    const round: typeof order = [];
    let alpha = -MATE * 2;
    let complete = true;
    for (const x of order) {
      if (s.left <= 0) { complete = false; break; }
      const next = apply(p, x.m);
      let v = -search(next, d - 1, -MATE * 2, -(alpha - noise * 2), s, 1);
      if (avoid(next)) v = Math.min(v, 0) - 20;
      alpha = Math.max(alpha, v);
      round.push({ m: x.m, v });
    }
    if (!complete && d > 1) break;
    order = round.sort((a, b) => b.v - a.v);
    if (order[0]!.v > MATE - 50) break;
  }
  list = order.map((x) => ({ m: x.m, v: x.v + rand() * noise })).sort((a, b) => b.v - a.v);
  return list[0]!.m;
}

export const material = (board: readonly string[], side: 'w' | 'b'): number => board.reduce((a, c) => (sideOf(c) === side ? a + Math.round((VALUE[c.toLowerCase()] ?? 0) / 100) : a), 0);
