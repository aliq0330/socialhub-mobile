/**
 * Chess rules on a plain board: 64 characters, index = rank * 8 + file (a1 = 0, h8 = 63), upper case = white, '.' = empty. Pure and complete:
 * castling, en passant, promotion, check, and legal moves only.
 */
export type Side = 'w' | 'b';
export interface Position {
  board: string[];
  turn: Side;
  /** Castling rights left, out of 'KQkq'. */
  castle: string;
  /** Square behind a pawn that just made a double step, or -1. */
  ep: number;
  /** Half moves since a capture or a pawn move. */
  half: number;
}
export interface Move {
  from: number;
  to: number;
  /** 'q' | 'r' | 'b' | 'n' when a pawn reaches the last rank. */
  promo?: string;
}

export const START = 'RNBQKBNRPPPPPPPP................................pppppppprnbqkbnr';
export const startPosition = (): Position => ({ board: [...START], turn: 'w', castle: 'KQkq', ep: -1, half: 0 });
export const sideOf = (p: string): Side | null => (p === '.' ? null : p < 'a' ? 'w' : 'b');
export const other = (s: Side): Side => (s === 'w' ? 'b' : 'w');
export const squareName = (i: number): string => 'abcdefgh'[i & 7]! + String((i >> 3) + 1);

const KNIGHT = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]] as const;
const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const;
const LINE = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
const ALL = [...DIAG, ...LINE];

/** Is this square attacked by `by`? */
export function attacked(b: readonly string[], sq: number, by: Side): boolean {
  const f = sq & 7;
  const r = sq >> 3;
  const at = (x: number, y: number): string => (x < 0 || x > 7 || y < 0 || y > 7 ? '.' : b[y * 8 + x]!);
  const own = (p: string) => (by === 'w' ? p : p.toLowerCase());
  const down = by === 'w' ? -1 : 1;
  if (at(f - 1, r + down) === own('P') || at(f + 1, r + down) === own('P')) return true;
  for (const [x, y] of KNIGHT) if (at(f + x, r + y) === own('N')) return true;
  for (const [x, y] of ALL) if (at(f + x, r + y) === own('K')) return true;
  for (const [set, piece] of [[DIAG, own('B')], [LINE, own('R')]] as const) {
    for (const [x, y] of set) {
      for (let k = 1; k < 8; k += 1) {
        const cx = f + x * k;
        const cy = r + y * k;
        if (cx < 0 || cx > 7 || cy < 0 || cy > 7) break;
        const p = b[cy * 8 + cx]!;
        if (p === '.') continue;
        if (p === piece || p === own('Q')) return true;
        break;
      }
    }
  }
  return false;
}

export const kingSquare = (b: readonly string[], s: Side): number => b.indexOf(s === 'w' ? 'K' : 'k');
export const inCheck = (p: Position, s: Side = p.turn): boolean => attacked(p.board, kingSquare(p.board, s), other(s));

/** Moves by the way the pieces go, without looking at the own king. `captures` = only those (and promotions). */
export function pseudoMoves(p: Position, captures = false): Move[] {
  const { board: b, turn } = p;
  const out: Move[] = [];
  const foe = other(turn);
  for (let i = 0; i < 64; i += 1) {
    const piece = b[i]!;
    if (sideOf(piece) !== turn) continue;
    const f = i & 7;
    const r = i >> 3;
    const kind = piece.toLowerCase();
    if (kind === 'p') {
      const up = turn === 'w' ? 1 : -1;
      const last = turn === 'w' ? 7 : 0;
      const push = (to: number) => {
        if (to >> 3 === last) for (const promo of ['q', 'n', 'r', 'b']) out.push({ from: i, to, promo });
        else out.push({ from: i, to });
      };
      const one = i + up * 8;
      if (b[one] === '.') {
        if (!captures || one >> 3 === last) push(one);
        if (!captures && r === (turn === 'w' ? 1 : 6) && b[one + up * 8] === '.') out.push({ from: i, to: one + up * 8 });
      }
      for (const x of [-1, 1]) {
        if (f + x < 0 || f + x > 7) continue;
        const to = one + x;
        if (sideOf(b[to]!) === foe || to === p.ep) push(to);
      }
      continue;
    }
    const steps = kind === 'n' ? KNIGHT : kind === 'b' ? DIAG : kind === 'r' ? LINE : ALL;
    const far = kind === 'n' || kind === 'k' ? 1 : 7;
    for (const [x, y] of steps) {
      for (let k = 1; k <= far; k += 1) {
        const cx = f + x * k;
        const cy = r + y * k;
        if (cx < 0 || cx > 7 || cy < 0 || cy > 7) break;
        const to = cy * 8 + cx;
        const s = sideOf(b[to]!);
        if (s === turn) break;
        if (s === foe) { out.push({ from: i, to }); break; }
        if (!captures) out.push({ from: i, to });
      }
    }
    if (kind === 'k' && !captures) {
      const home = turn === 'w' ? 4 : 60;
      if (i !== home || attacked(b, home, foe)) continue;
      const [short, long] = turn === 'w' ? ['K', 'Q'] : ['k', 'q'];
      if (p.castle.includes(short!) && b[home + 1] === '.' && b[home + 2] === '.' && !attacked(b, home + 1, foe) && !attacked(b, home + 2, foe)) out.push({ from: home, to: home + 2 });
      if (p.castle.includes(long!) && b[home - 1] === '.' && b[home - 2] === '.' && b[home - 3] === '.' && !attacked(b, home - 1, foe) && !attacked(b, home - 2, foe)) out.push({ from: home, to: home - 2 });
    }
  }
  return out;
}

const LOST: Readonly<Record<number, string>> = { 0: 'Q', 7: 'K', 4: 'KQ', 56: 'q', 63: 'k', 60: 'kq' };

/** The position after a move (not checked here). */
export function apply(p: Position, m: Move): Position {
  const b = p.board.slice();
  const piece = b[m.from]!;
  const kind = piece.toLowerCase();
  const taken = b[m.to] !== '.' || (kind === 'p' && m.to === p.ep);
  b[m.from] = '.';
  if (kind === 'p' && m.to === p.ep) b[m.to + (p.turn === 'w' ? -8 : 8)] = '.';
  b[m.to] = m.promo ? (p.turn === 'w' ? m.promo.toUpperCase() : m.promo) : piece;
  if (kind === 'k' && Math.abs(m.to - m.from) === 2) {
    const [rook, to] = m.to > m.from ? [m.to + 1, m.to - 1] : [m.to - 2, m.to + 1];
    b[to] = b[rook]!;
    b[rook] = '.';
  }
  let castle = p.castle;
  for (const sq of [m.from, m.to]) for (const c of LOST[sq] ?? '') castle = castle.replace(c, '');
  return { board: b, turn: other(p.turn), castle, ep: kind === 'p' && Math.abs(m.to - m.from) === 16 ? (m.from + m.to) / 2 : -1, half: kind === 'p' || taken ? 0 : p.half + 1 };
}

export function legalMoves(p: Position): Move[] {
  return pseudoMoves(p).filter((m) => !inCheck(apply(p, m), p.turn));
}

/** Neither side can ever mate: bare kings, one minor piece, or bishops on one colour. */
export function deadPosition(b: readonly string[]): boolean {
  const rest = b.flatMap((p, i) => (p === '.' || p.toLowerCase() === 'k' ? [] : [{ k: p.toLowerCase(), c: ((i >> 3) + (i & 7)) % 2 }]));
  if (rest.length <= 1) return rest.every((x) => x.k === 'n' || x.k === 'b');
  return rest.every((x) => x.k === 'b' && x.c === rest[0]!.c);
}

/** Same position for the rule of three. */
export const keyOf = (p: Position): string => `${p.board.join('')}${p.turn}${p.castle}${p.ep >= 0 && pseudoMoves(p).some((m) => m.to === p.ep && p.board[m.from]!.toLowerCase() === 'p') ? p.ep : ''}`;

/** The move as written in books: Nf3, exd5, O-O, e8=Q#. */
export function notation(p: Position, m: Move): string {
  const piece = p.board[m.from]!.toLowerCase();
  const next = apply(p, m);
  const tail = inCheck(next) ? (legalMoves(next).length === 0 ? '#' : '+') : '';
  if (piece === 'k' && Math.abs(m.to - m.from) === 2) return (m.to > m.from ? 'O-O' : 'O-O-O') + tail;
  const takes = p.board[m.to] !== '.' || (piece === 'p' && m.to === p.ep);
  if (piece === 'p') return (takes ? `${squareName(m.from)[0]}x` : '') + squareName(m.to) + (m.promo ? `=${m.promo.toUpperCase()}` : '') + tail;
  const twins = legalMoves(p).filter((x) => x.to === m.to && x.from !== m.from && p.board[x.from] === p.board[m.from]);
  const file = squareName(m.from)[0]!;
  const rank = squareName(m.from)[1]!;
  const which = twins.length === 0 ? '' : twins.every((x) => (x.from & 7) !== (m.from & 7)) ? file : twins.every((x) => x.from >> 3 !== m.from >> 3) ? rank : file + rank;
  return piece.toUpperCase() + which + (takes ? 'x' : '') + squareName(m.to) + tail;
}
