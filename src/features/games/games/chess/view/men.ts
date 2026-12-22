import { sideOf, type Side } from '../engine/board.ts';

/** Every piece as a thing that keeps its identity while it moves, for the 3D scene and the flat board. Pure. */
export interface Man {
  id: number;
  /** Letter as on the board: 'K' white king, 'p' black pawn. */
  piece: string;
  /** Square 0..63, or -1 when it was taken. */
  at: number;
  /** Place among the taken pieces of its colour. */
  grave: number;
}

const FULL: Readonly<Record<string, number>> = { q: 1, r: 2, b: 2, n: 2, p: 8 };
const WORTH: Readonly<Record<string, number>> = { q: 9, r: 5, b: 3, n: 3, p: 1 };

/** What this side has lost, the most valuable first. Pieces made from pawns count as those pawns. */
export function lost(board: readonly string[], side: Side): string[] {
  const n: Record<string, number> = {};
  for (const c of board) if (sideOf(c) === side) n[c.toLowerCase()] = (n[c.toLowerCase()] ?? 0) + 1;
  const extra = ['q', 'r', 'b', 'n'].reduce((a, k) => a + Math.max(0, (n[k] ?? 0) - FULL[k]!), 0);
  return ['q', 'r', 'b', 'n', 'p'].flatMap((k) => Array.from({ length: Math.max(0, FULL[k]! - (n[k] ?? 0) - (k === 'p' ? extra : 0)) }, () => (side === 'w' ? k.toUpperCase() : k)));
}

/** Points a side is ahead by, from what is on the board. */
export const lead = (board: readonly string[], side: Side): number =>
  board.reduce((a, c) => (c === '.' ? a : a + (sideOf(c) === side ? 1 : -1) * (WORTH[c.toLowerCase()] ?? 0)), 0);

export function menOf(board: readonly string[]): Man[] {
  const out: Man[] = [];
  board.forEach((piece, at) => { if (piece !== '.') out.push({ id: out.length, piece, at, grave: 0 }); });
  for (const side of ['w', 'b'] as const) lost(board, side).forEach((piece, grave) => out.push({ id: out.length, piece, at: -1, grave }));
  return out;
}

export interface Played { from: number; to: number; promo?: string; taken?: number }
export interface Shift { man: Man; from: number; to: number; taken: boolean }

/** Plays a move on the men; says what moves where (the mover first). */
export function playMen(men: Man[], e: Played): Shift[] {
  const at = (sq: number) => men.find((m) => m.at === sq);
  const mover = at(e.from);
  if (!mover) return [];
  const out: Shift[] = [{ man: mover, from: e.from, to: e.to, taken: false }];
  const victim = e.taken === undefined ? undefined : at(e.taken);
  if (victim) {
    victim.grave = men.filter((m) => m.at < 0 && sideOf(m.piece) === sideOf(victim.piece)).length;
    out.push({ man: victim, from: victim.at, to: -1, taken: true });
    victim.at = -1;
  }
  if (mover.piece.toLowerCase() === 'k' && Math.abs(e.to - e.from) === 2) {
    const rook = at(e.to > e.from ? e.to + 1 : e.to - 2);
    if (rook) { const to = e.to > e.from ? e.to - 1 : e.to + 1; out.push({ man: rook, from: rook.at, to, taken: false }); rook.at = to; }
  }
  mover.at = e.to;
  if (e.promo) mover.piece = sideOf(mover.piece) === 'w' ? e.promo.toUpperCase() : e.promo;
  return out;
}

export const sameBoard = (men: readonly Man[], board: readonly string[]): boolean =>
  men.filter((m) => m.at >= 0).length === board.filter((c) => c !== '.').length && men.every((m) => m.at < 0 || board[m.at] === m.piece);
