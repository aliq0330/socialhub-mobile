import { RuleError, die, int } from '../../../referee/types.ts';
import type { RefAction, RefereeContext, RefereeGame, Settings, Step } from '../../../referee/types.ts';

/**
 * Kızma Birader (the 40-field cross): race your pawns once around the track into your own home row. A six brings a pawn out and gives
 * another roll; landing on a rival sends that pawn back to its yard. Pure rules, run by the referee (docs/GAME-REFEREE.md).
 *
 * A pawn's place is its progress: -1 in the yard, 0..39 on the track counted from its own start field, 40..43 in the home row.
 */
export const TRACK = 40;
export const HOME = 4;
export const LAST = TRACK + HOME - 1;
export const YARD = -1;
/** Rolls a player with no pawn that can move gets before the turn passes. */
export const TRIES = 3;
export const COLORS = 4;
/** Rounds in a row nobody touched the board before an abandoned match ends. */
export const IDLE_ROUNDS = 3;

export interface LudoEvent {
  seq: number;
  kind: 'roll' | 'move' | 'pass' | 'finish';
  by: string;
  value: number;
  pawn?: number;
  from?: number;
  to?: number;
  /** Pawn sent back by this move. */
  hit?: { player: string; pawn: number; from: number };
}

export interface State {
  players: string[];
  /** Colour (0..3, the arm of the cross) of each player. Two players sit across from each other. */
  color: Record<string, number>;
  pawns: Record<string, number[]>;
  seconds: number;
  turn: string;
  /** The rolled number waiting for a pawn; null = roll first. */
  dice: number | null;
  tries: number;
  /** Players who brought every pawn home, in that order. */
  finished: string[];
  gone: string[];
  idle: number;
  log: LudoEvent[];
  seq: number;
}

export type View = Omit<State, 'idle' | 'tries' | 'gone'> & { moves: number[]; gone: string[] };

/** The field of the shared track (0..39) a pawn stands on, or null in the yard or the home row. */
export const fieldOf = (color: number, progress: number): number | null => (progress >= 0 && progress < TRACK ? (progress + color * 10) % TRACK : null);

type Board = Pick<State, 'players' | 'color' | 'pawns' | 'gone'>;

/** Pawns that may use this roll. */
export function legalMoves(s: Board, player: string, dice: number): number[] {
  const mine = s.pawns[player] ?? [];
  return mine.flatMap((p, i) => {
    const to = p === YARD ? (dice === 6 ? 0 : null) : p + dice;
    if (to === null || to > LAST || mine.includes(to)) return [];
    // Inside the home row nobody jumps over an own pawn.
    if (to >= TRACK && mine.some((q) => q >= TRACK && q > p && q < to)) return [];
    return [i];
  });
}

function victim(s: Board, player: string, to: number): { player: string; pawn: number; from: number } | null {
  const field = fieldOf(s.color[player]!, to);
  if (field === null) return null;
  for (const p of s.players) {
    if (p === player || s.gone.includes(p)) continue;
    const pawn = (s.pawns[p] ?? []).findIndex((q) => fieldOf(s.color[p]!, q) === field);
    if (pawn >= 0) return { player: p, pawn, from: s.pawns[p]![pawn]! };
  }
  return null;
}

/** Who still races. */
const racing = (s: State): string[] => s.players.filter((p) => !s.finished.includes(p) && !s.gone.includes(p));

function nextPlayer(s: State): string {
  const n = s.players.length;
  const at = s.players.indexOf(s.turn);
  const left = racing(s);
  for (let i = 1; i <= n; i += 1) {
    const p = s.players[(at + i) % n]!;
    if (left.includes(p)) return p;
  }
  return s.turn;
}

function scores(s: State): Record<string, number> {
  return Object.fromEntries(s.players.map((p) => {
    const place = s.finished.indexOf(p);
    const run = (s.pawns[p] ?? []).reduce((a, q) => a + (q + 1), 0);
    return [p, run + (place >= 0 ? (s.players.length - place) * 100 : 0)];
  }));
}

const log = (s: State, e: Omit<LudoEvent, 'seq'>): State => ({ ...s, seq: s.seq + 1, log: [...s.log, { ...e, seq: s.seq + 1 }].slice(-14) });

function step(s: State, ctx: RefereeContext, event: string): Step<State> {
  const over = racing(s).length <= 1;
  return {
    state: s, phase: over ? 'done' : s.dice === null ? 'roll' : 'move', deadline: over ? null : ctx.now + s.seconds * 1000,
    round: s.seq, scores: scores(s), event, done: over,
  };
}

const pass = (s: State): State => ({ ...s, turn: nextPlayer(s), dice: null, tries: 0 });

function roll(s: State, ctx: RefereeContext): State {
  const value = die(ctx.rand);
  const rolled = log(s, { kind: 'roll', by: s.turn, value });
  if (legalMoves(rolled, s.turn, value).length > 0) return { ...rolled, dice: value };
  // Nothing on the way (yard or parked at the end of the home row): three tries for a six.
  const mine = s.pawns[s.turn] ?? [];
  const stuck = mine.every((p, i) => p === YARD || (p >= TRACK && ![1, 2, 3].some((d) => legalMoves(s, s.turn, d).includes(i))));
  const tries = s.tries + 1;
  if (value === 6 || (stuck && tries < TRIES)) return { ...rolled, dice: null, tries: value === 6 ? 0 : tries };
  return pass(rolled);
}

function move(s: State, pawn: number): State {
  const by = s.turn;
  const dice = s.dice!;
  const from = s.pawns[by]![pawn]!;
  const to = from === YARD ? 0 : from + dice;
  const hit = victim(s, by, to);
  const pawns = { ...s.pawns, [by]: s.pawns[by]!.map((p, i) => (i === pawn ? to : p)) };
  if (hit) pawns[hit.player] = pawns[hit.player]!.map((p, i) => (i === hit.pawn ? YARD : p));
  let next = log({ ...s, pawns, dice: null, tries: 0 }, { kind: 'move', by, value: dice, pawn, from, to, ...(hit ? { hit } : {}) });
  if (pawns[by]!.every((p) => p >= TRACK)) next = log({ ...next, finished: [...next.finished, by] }, { kind: 'finish', by, value: next.finished.length + 1 });
  if (dice === 6 && !next.finished.includes(by)) return next;
  return pass(next);
}

/** How good a move is: used by the computer and when a player's time runs out. */
export function rateMove(s: Board, player: string, pawn: number, dice: number): number {
  const from = s.pawns[player]![pawn]!;
  const to = from === YARD ? 0 : from + dice;
  const hit = victim(s, player, to);
  const danger = (progress: number): number => {
    const field = fieldOf(s.color[player]!, progress);
    if (field === null) return 0;
    let n = 0;
    for (const p of s.players) {
      if (p === player || s.gone.includes(p)) continue;
      for (const q of s.pawns[p] ?? []) {
        const f = fieldOf(s.color[p]!, q);
        if (f === null) continue;
        const gap = (field - f + TRACK) % TRACK;
        if (gap >= 1 && gap <= 6 && q + gap < TRACK) n += 1;
      }
    }
    return n;
  };
  let v = to * 0.2;
  if (hit) v += 40 + hit.from;
  if (from === YARD) v += 22;
  if (to >= TRACK) v += 30;
  if (from === 0) v += 6; // free the start field
  v += danger(from) * (from * 0.3 + 5) - danger(to) * (to * 0.3 + 5);
  return v;
}

export const ludoEngine: RefereeGame<State> = {
  id: 'ludo',

  init(players, settings: Settings, ctx) {
    const seats = players.length === 2 ? [0, 2] : [0, 1, 2, 3];
    const pawns = Number(settings.pawns) === 2 ? 2 : 4;
    const s: State = {
      players: [...players], color: Object.fromEntries(players.map((p, i) => [p, seats[i]!])),
      pawns: Object.fromEntries(players.map((p) => [p, Array.from({ length: pawns }, () => YARD)])),
      seconds: Number(settings.seconds) || 20, turn: players[Math.floor(ctx.rand() * players.length)]!,
      dice: null, tries: 0, finished: [], gone: [], idle: 0, log: [], seq: 0,
    };
    return step(s, ctx, 'DEALT');
  },

  act(s, actor, a, ctx) {
    if (s.turn !== actor) throw new RuleError('not_your_turn');
    const awake = { ...s, idle: 0 };
    if (a.type === 'roll') {
      if (s.dice !== null) throw new RuleError('wrong_phase');
      return step(roll(awake, ctx), ctx, 'ROLLED');
    }
    if (a.type === 'move') {
      if (s.dice === null) throw new RuleError('wrong_phase');
      const pawn = int(a.pawn, 0, 3);
      if (!legalMoves(s, actor, s.dice).includes(pawn)) throw new RuleError('illegal_move');
      return step(move(awake, pawn), ctx, 'MOVED');
    }
    throw new RuleError('invalid_action');
  },

  timeout(s, ctx) {
    const idle = s.idle + 1;
    if (idle > IDLE_ROUNDS * 2 * racing(s).length) return { ...step({ ...s, idle }, ctx, 'ABANDONED'), phase: 'done', deadline: null, done: true };
    let next: State = { ...s, idle };
    if (next.dice === null) next = roll(next, ctx);
    // The clock also moves for a sleeping player, so one of them cannot stop the others.
    if (next.dice !== null && next.turn === s.turn) {
      const best = legalMoves(next, next.turn, next.dice).sort((x, y) => rateMove(next, next.turn, y, next.dice!) - rateMove(next, next.turn, x, next.dice!))[0]!;
      next = move(next, best);
    }
    return { ...step(next, ctx, 'TURN_TIMEOUT'), slept: s.turn };
  },

  leave(s, actor, ctx) {
    const gone = [...s.gone, actor];
    let next: State = { ...s, gone, pawns: { ...s.pawns, [actor]: s.pawns[actor]!.map((p) => (p >= TRACK ? p : YARD)) } };
    if (racing(next).length === 1) {
      const last = racing(next)[0]!;
      next = { ...next, finished: [...next.finished, last] };
    } else if (next.turn === actor) next = pass(next);
    return step(next, ctx, 'PLAYER_OUT');
  },

  view(s): View {
    const { players, color, pawns, seconds, turn, dice, finished, seq, gone } = s;
    return { players, color, pawns, seconds, turn, dice, finished, seq, gone, log: s.log, moves: dice === null ? [] : legalMoves(s, turn, dice) };
  },

  bot(raw, me, level, rand): RefAction | null {
    const v = raw as View;
    if (v.turn !== me || v.finished.includes(me)) return null;
    if (v.dice === null) return { type: 'roll' };
    if (v.moves.length === 0) return null;
    const noise = level === 'easy' ? 60 : level === 'medium' ? 12 : 0;
    const rated = v.moves.map((pawn) => ({ pawn, v: rateMove(v, me, pawn, v.dice!) + rand() * noise }));
    rated.sort((x, y) => y.v - x.v);
    return { type: 'move', pawn: rated[0]!.pawn };
  },
};
