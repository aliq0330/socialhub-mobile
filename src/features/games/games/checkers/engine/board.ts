/**
 * Two kinds of draughts on one board, without clocks or players. Pure.
 * - `turkish`: the men stand on the second and third row and go straight on or sideways; a taken man leaves the board at once, so a king may pass
 *   over that square again in the same move, but never turns right round.
 * - `diagonal`: twelve men on the dark squares, everything goes diagonally, men also take backwards, taken men stay until the move is over.
 * In both the king flies any distance, and of all the captures one with the most men must be played.
 */
export type Rules = 'turkish' | 'diagonal';
export type Side = 'w' | 'b';
/** Square 0 is a1 (white's left corner), 63 is h8. 'w' 'b' men, 'W' 'B' kings, '.' nothing. */
export type Board = readonly string[];

export interface Move {
  from: number;
  /** Every square it touches down on, the last one at the end. */
  path: number[];
  /** The men taken, in the order they are jumped. */
  takes: number[];
}

export const other = (s: Side): Side => (s === 'w' ? 'b' : 'w');
export const sideOf = (c: string): Side | null => (c === '.' ? null : c === 'w' || c === 'W' ? 'w' : 'b');
export const isKing = (c: string): boolean => c === 'W' || c === 'B';

const STRAIGHT = [[1, 0], [0, 1], [0, -1], [-1, 0]] as const;
const DIAGONAL = [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const;
/** Neighbour squares of each square, direction by direction (rays), worked out once. */
const raysOf = (dirs: readonly (readonly [number, number])[]) =>
  Array.from({ length: 64 }, (_, i) => dirs.map(([dr, df]) => {
    const out: number[] = [];
    for (let r = (i >> 3) + dr, f = (i & 7) + df; r >= 0 && r < 8 && f >= 0 && f < 8; r += dr, f += df) out.push(r * 8 + f);
    return out;
  }));
const RAYS = { turkish: raysOf(STRAIGHT), diagonal: raysOf(DIAGONAL) };
/** Directions a man may go, and take, by side. Turkish: 0 up, 1 right, 2 left, 3 down. Diagonal: 0 and 1 up, 2 and 3 down. */
const GO = { turkish: { w: [0, 1, 2], b: [3, 1, 2] }, diagonal: { w: [0, 1], b: [2, 3] } };
const TAKE = { turkish: { w: [0, 1, 2], b: [3, 1, 2] }, diagonal: { w: [0, 1, 2, 3], b: [0, 1, 2, 3] } };
const back = (d: number): number => 3 - d;

export function startBoard(rules: Rules): string[] {
  return Array.from({ length: 64 }, (_, i) => {
    const r = i >> 3;
    if (rules === 'turkish') return r === 1 || r === 2 ? 'w' : r === 5 || r === 6 ? 'b' : '.';
    const dark = (r + (i & 7)) % 2 === 0;
    return dark && r < 3 ? 'w' : dark && r > 4 ? 'b' : '.';
  });
}

export function legalMoves(board: Board, turn: Side, rules: Rules): Move[] {
  const rays = RAYS[rules];
  const b = board.slice();
  const now = rules === 'turkish';
  let most = 0;
  let out: Move[] = [];
  const path: number[] = [];
  const takes: number[] = [];
  const foe = (c: string) => c !== '.' && c !== 'x' && sideOf(c) !== turn;

  const hunt = (from: number, at: number, king: boolean, came: number) => {
    let more = false;
    for (const d of king ? [0, 1, 2, 3] : TAKE[rules][turn]) {
      if (king && came >= 0 && d === back(came)) continue;
      const ray = rays[at]![d]!;
      let i = 0;
      if (king) while (i < ray.length && b[ray[i]!] === '.') i += 1;
      if (i >= ray.length || !foe(b[ray[i]!]!)) continue;
      const victim = ray[i]!;
      const kept = b[victim]!;
      for (let k = i + 1; k < ray.length && b[ray[k]!] === '.'; k += 1) {
        more = true;
        b[victim] = now ? '.' : 'x';
        path.push(ray[k]!);
        takes.push(victim);
        hunt(from, ray[k]!, king, d);
        path.pop();
        takes.pop();
        b[victim] = kept;
        if (!king) break;
      }
    }
    if (more || takes.length === 0 || takes.length < most) return;
    if (takes.length > most) { most = takes.length; out = []; }
    out.push({ from, path: path.slice(), takes: takes.slice() });
  };
  for (let i = 0; i < 64; i += 1) {
    const c = board[i]!;
    if (sideOf(c) !== turn) continue;
    b[i] = '.';
    hunt(i, i, isKing(c), -1);
    b[i] = c;
  }
  if (most > 0) return out;
  for (let i = 0; i < 64; i += 1) {
    const c = board[i]!;
    if (sideOf(c) !== turn) continue;
    const king = isKing(c);
    for (const d of king ? [0, 1, 2, 3] : GO[rules][turn]) {
      for (const to of rays[i]![d]!) {
        if (board[to] !== '.') break;
        out.push({ from: i, path: [to], takes: [] });
        if (!king) break;
      }
    }
  }
  return out;
}

/** True when a man that stops here becomes a king. */
export const crowns = (c: string, to: number): boolean => (c === 'w' && to >= 56) || (c === 'b' && to < 8);

export function apply(board: Board, m: Move): string[] {
  const b = board.slice();
  const c = b[m.from]!;
  const to = m.path.at(-1)!;
  b[m.from] = '.';
  for (const t of m.takes) b[t] = '.';
  b[to] = crowns(c, to) ? c.toUpperCase() : c;
  return b;
}

export const count = (board: Board, side: Side): { men: number; kings: number } =>
  board.reduce((a, c) => (sideOf(c) !== side ? a : isKing(c) ? { ...a, kings: a.kings + 1 } : { ...a, men: a.men + 1 }), { men: 0, kings: 0 });
