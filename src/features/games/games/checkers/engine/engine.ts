import { SLEEPS, drawLots, oneOf, secondsOf } from '../../../referee/duel.ts';
import { RuleError } from '../../../referee/types.ts';
import type { RefAction, RefereeContext, RefereeGame, Settings, Step } from '../../../referee/types.ts';

import { apply, count, crowns, legalMoves, other, startBoard, type Move, type Rules, type Side } from './board.ts';
import { chooseMove } from './think.ts';

/** Dama (docs/BOARD-GAMES.md): Turkish or diagonal rules, a clock for every move. */
export type Ending = 'taken' | 'stuck' | 'resign' | 'left' | 'asleep' | 'repetition' | 'quiet' | 'kings' | 'agreed';
/** Plies without a capture or a man's step before the match is a draw. */
const QUIET = 60;

export interface CheckersEvent extends Move { seq: number; by: string; crowned: boolean }

export interface State {
  white: string;
  black: string;
  rules: Rules;
  board: string[];
  turn: Side;
  seconds: number;
  deadline: number;
  quiet: number;
  seen: string[];
  log: CheckersEvent[];
  sleeps: Record<string, number>;
  offer: string | null;
  offered: Record<string, number>;
  winner: string | null;
  ending: Ending | null;
}
export interface View extends Omit<State, 'seen' | 'sleeps'> { moves: Move[] }

const mover = (s: State): string => (s.turn === 'w' ? s.white : s.black);
const rival = (s: State, p: string): string => (p === s.white ? s.black : s.white);
const keyOf = (board: readonly string[], turn: Side): string => board.join('') + turn;

function step(s: State, event: string): Step<State> {
  const over = s.ending !== null;
  const points = (p: string) => (!over ? 0 : s.winner === null ? 1 : s.winner === p ? 2 : 0);
  return {
    state: s, phase: over ? 'done' : 'move', deadline: over ? null : s.deadline, round: s.log.length, scores: { [s.white]: points(s.white), [s.black]: points(s.black) },
    event, payload: s.ending ? { ending: s.ending } : undefined, done: over,
  };
}
const finish = (s: State, ending: Ending, winner: string | null, event = 'GAME_OVER'): Step<State> => step({ ...s, ending, winner, offer: null }, event);

function play(s: State, m: Move, ctx: RefereeContext): Step<State> {
  const by = mover(s);
  const piece = s.board[m.from]!;
  const to = m.path.at(-1)!;
  const board = apply(s.board, m);
  const turn = other(s.turn);
  const key = keyOf(board, turn);
  const calm = m.takes.length === 0 && (piece === 'W' || piece === 'B');
  // The clock of the next player starts when the jumps have been seen.
  const show = 350 + m.path.length * 330;
  const next: State = {
    ...s, board, turn, deadline: ctx.now + s.seconds * 1000 + show, quiet: calm ? s.quiet + 1 : 0, seen: calm ? [...s.seen, key] : [key], offer: s.offer === by ? s.offer : null,
    log: [...s.log, { seq: s.log.length + 1, by, from: m.from, path: m.path, takes: m.takes, crowned: crowns(piece, to) }],
  };
  const left = count(board, turn);
  const mine = count(board, s.turn);
  if (left.men + left.kings === 0) return finish(next, 'taken', by);
  const answers = legalMoves(board, turn, s.rules);
  if (answers.length === 0) return finish(next, 'stuck', by);
  // One piece each, and it cannot be taken now: a draw (Turkish rules; with diagonal rules only between two kings).
  if (left.men + left.kings === 1 && mine.men + mine.kings === 1 && answers[0]!.takes.length === 0 && (s.rules === 'turkish' || left.men + mine.men === 0)) return finish(next, 'kings', null);
  if (next.seen.filter((k) => k === key).length >= 3) return finish(next, 'repetition', null);
  if (next.quiet >= QUIET) return finish(next, 'quiet', null);
  return step(next, 'MOVED');
}

export const checkersEngine: RefereeGame<State> = {
  id: 'checkers',

  init(players, settings: Settings, ctx) {
    const [white, black] = drawLots(players, ctx);
    const rules = oneOf(settings.rules, ['turkish', 'diagonal'] as const, 'turkish');
    const seconds = secondsOf(settings);
    const board = startBoard(rules);
    return step({
      white, black, rules, board, turn: 'w', seconds, deadline: ctx.now + seconds * 1000 + 2500, quiet: 0, seen: [keyOf(board, 'w')], log: [], sleeps: {}, offer: null, offered: {}, winner: null, ending: null,
    }, 'DEALT');
  },

  act(s, actor, a, ctx) {
    if (a.type === 'resign') return finish(s, 'resign', rival(s, actor));
    if (a.type === 'offer') {
      if (s.offer === rival(s, actor)) return finish(s, 'agreed', null);
      if (s.offer === actor || s.offered[actor] === s.log.length) throw new RuleError('too_soon');
      return step({ ...s, offer: actor, offered: { ...s.offered, [actor]: s.log.length } }, 'DRAW_OFFER');
    }
    if (a.type === 'decline') {
      if (s.offer !== rival(s, actor)) throw new RuleError('wrong_phase');
      return step({ ...s, offer: null }, 'DRAW_DECLINED');
    }
    if (a.type !== 'move') throw new RuleError('invalid_action');
    if (mover(s) !== actor) throw new RuleError('not_your_turn');
    const path = Array.isArray(a.path) ? a.path.slice(0, 32) : [];
    const m = legalMoves(s.board, s.turn, s.rules).find((x) => x.from === a.from && x.path.length === path.length && x.path.every((q, i) => q === path[i]));
    if (!m) throw new RuleError('illegal_move');
    return play({ ...s, sleeps: { ...s.sleeps, [actor]: 0 } }, m, ctx);
  },

  timeout(s, ctx) {
    const slow = mover(s);
    const slept = (s.sleeps[slow] ?? 0) + 1;
    if (slept > SLEEPS) return finish(s, 'asleep', rival(s, slow));
    const m = chooseMove(s.board, s.turn, s.rules, 'medium', ctx.rand, () => false)!;
    return { ...play({ ...s, sleeps: { ...s.sleeps, [slow]: slept } }, m, ctx), event: 'TURN_TIMEOUT' };
  },

  leave: (s, actor) => finish(s, 'left', rival(s, actor), 'PLAYER_OUT'),

  view(s): View {
    const { seen: _, sleeps: __, ...open } = s;
    return { ...open, moves: s.ending ? [] : legalMoves(s.board, s.turn, s.rules) };
  },

  think: (raw, _me, level, rand) => {
    const last = (raw as View).log.at(-1);
    return (level === 'easy' ? 650 : level === 'medium' ? 850 : 1000) + rand() * 700 + (last ? last.path.length * 300 : 900);
  },

  bot(raw, me, level, rand): RefAction | null {
    const v = raw as View;
    if (v.ending) return null;
    if (v.offer && v.offer !== me) return { type: 'decline' };
    if ((v.turn === 'w' ? v.white : v.black) !== me) return null;
    const past = new Set<string>();
    let b: string[] = startBoard(v.rules);
    v.log.forEach((e) => { b = apply(b, e); past.add(b.join('')); });
    const m = chooseMove(v.board, v.turn, v.rules, level, rand, (next) => past.has(next.join('')));
    return m ? { type: 'move', from: m.from, path: m.path } : null;
  },
};
