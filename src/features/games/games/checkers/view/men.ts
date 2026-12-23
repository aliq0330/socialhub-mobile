import { crowns, isKing, sideOf, type Board, type Side } from '../engine/board.ts';

/** Every man as a thing that keeps its identity while it moves. Pure. */
export interface Man {
  id: number;
  side: Side;
  king: boolean;
  /** Square 0..63, or -1 when it was taken. */
  at: number;
  /** Place among the taken men of its colour. */
  grave: number;
}
export interface Played { from: number; path: readonly number[]; takes: readonly number[] }

export function menOf(board: Board, all: number): Man[] {
  const out: Man[] = [];
  board.forEach((c, at) => { const side = sideOf(c); if (side) out.push({ id: out.length, side, king: isKing(c), at, grave: 0 }); });
  for (const side of ['w', 'b'] as const) {
    const lost = all - out.filter((m) => m.side === side).length;
    for (let i = 0; i < lost; i += 1) out.push({ id: out.length, side, king: false, at: -1, grave: i });
  }
  return out;
}

/** Plays a move on the men: who went, who was taken (in order), and whether the mover is a king now. */
export function playMen(men: Man[], e: Played): { mover: Man; taken: Man[]; crowned: boolean } | null {
  const mover = men.find((m) => m.at === e.from);
  if (!mover) return null;
  const taken = e.takes.flatMap((q) => men.filter((m) => m.at === q));
  for (const v of taken) {
    v.grave = men.filter((m) => m.at < 0 && m.side === v.side).length;
    v.at = -1;
  }
  const to = e.path.at(-1)!;
  mover.at = to;
  const crowned = !mover.king && crowns(mover.side, to);
  if (crowned) mover.king = true;
  return { mover, taken, crowned };
}

export const sameBoard = (men: readonly Man[], board: Board): boolean =>
  men.filter((m) => m.at >= 0).length === board.filter((c) => c !== '.').length && men.every((m) => m.at < 0 || (sideOf(board[m.at]!) === m.side && isKing(board[m.at]!) === m.king));
