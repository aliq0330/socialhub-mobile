import { SLEEPS, drawLots, oneOf, secondsOf } from '../../../referee/duel.ts';
import { RuleError, int } from '../../../referee/types.ts';
import type { RefAction, RefereeContext, RefereeGame, Settings, Step } from '../../../referee/types.ts';

import { mineOf, sow, startBoard, storeOf, type End } from './board.ts';
import { choosePit } from './think.ts';

/** Mangala (docs/BOARD-GAMES.md) in sets: a set won is a point (two halves), an even one half a point each. */
export const BREAK_MS = 9000;
export type Ending = 'sets' | 'resign' | 'left' | 'asleep';

export interface MangalaEvent {
  seq: number;
  kind: 'sow' | 'set' | 'deal';
  by: string;
  pit?: number;
  path?: number[];
  end?: End;
  from?: number[];
  won?: number;
  sweep?: { by: 0 | 1; won: number } | null;
  /** Stones of both sides when the set was over. */
  stones?: [number, number];
}
export interface State {
  players: [string, string];
  board: number[];
  turn: string;
  starter: string;
  phase: 'move' | 'break' | 'done';
  seconds: number;
  deadline: number;
  set: number;
  sets: number;
  /** In halves. */
  points: Record<string, number>;
  history: [number, number][];
  ready: string[];
  sleeps: Record<string, number>;
  winner: string | null;
  ending: Ending | null;
  log: MangalaEvent[];
  seq: number;
}
export type View = Omit<State, 'sleeps'>;

const rival = (s: Pick<State, 'players'>, p: string): string => (s.players[0] === p ? s.players[1] : s.players[0]);
export const sideOf = (s: Pick<State, 'players'>, p: string): 0 | 1 => (s.players[0] === p ? 0 : 1);
const log = (s: State, e: Omit<MangalaEvent, 'seq'>): State => ({ ...s, seq: s.seq + 1, log: [...s.log, { ...e, seq: s.seq + 1 }].slice(-12) });
/** How long the stones of a turn are on their way (the screen plays them; the next clock starts after that). */
export const sowMs = (e: Pick<MangalaEvent, 'path' | 'won' | 'sweep'>): number => 500 + (e.path?.length ?? 0) * 190 + (e.won ? 900 : 0) + (e.sweep ? 1100 : 0);

function step(s: State, event: string): Step<State> {
  const over = s.phase === 'done';
  return { state: s, phase: s.phase, deadline: over ? null : s.deadline, round: s.set, scores: { ...s.points }, winners: over && s.winner ? [s.winner] : undefined, event, payload: s.ending ? { ending: s.ending } : undefined, done: over };
}
const finish = (s: State, ending: Ending, winner: string | null, event = 'GAME_OVER'): Step<State> => step({ ...s, phase: 'done', ending, winner }, event);

function play(s: State, pit: number, ctx: RefereeContext): Step<State> {
  const by = s.turn;
  const side = sideOf(s, by);
  if (!mineOf(side, pit) || s.board[pit] === 0) throw new RuleError('illegal_move');
  const { board, ...out } = sow(s.board, side, pit);
  const more = out.end === 'again' && !out.sweep;
  let n = log({ ...s, board, turn: more ? by : rival(s, by), deadline: ctx.now + s.seconds * 1000 + sowMs(out) }, { kind: 'sow', by, pit, ...out });
  if (!out.sweep) return step(n, 'SOWN');
  const stones: [number, number] = [board[storeOf(0)]!, board[storeOf(1)]!];
  const best = stones[0] === stones[1] ? null : stones[0] > stones[1] ? s.players[0] : s.players[1];
  const points = Object.fromEntries(s.players.map((p) => [p, n.points[p]! + (best === null ? 1 : best === p ? 2 : 0)]));
  n = log({ ...n, points, history: [...n.history, stones] }, { kind: 'set', by: best ?? '', stones });
  const [a, b] = s.players.map((p) => points[p]!) as [number, number];
  const open = (n.sets - n.set) * 2;
  if (open === 0 || Math.abs(a - b) > open) return finish(n, 'sets', a === b ? null : a > b ? s.players[0] : s.players[1]);
  return step({ ...n, phase: 'break', ready: [], deadline: ctx.now + BREAK_MS + sowMs(out) }, 'SET_OVER');
}

const again = (s: State, ctx: RefereeContext): Step<State> => {
  const starter = rival(s, s.starter);
  return step(log({ ...s, board: startBoard(), phase: 'move', set: s.set + 1, starter, turn: starter, ready: [], deadline: ctx.now + s.seconds * 1000 + 2200 }, { kind: 'deal', by: starter }), 'NEXT_SET');
};

export const mangalaEngine: RefereeGame<State> = {
  id: 'mangala',

  init(players, settings: Settings, ctx) {
    const pair = drawLots(players, ctx);
    const seconds = secondsOf(settings);
    return step({
      players: pair, board: startBoard(), turn: pair[0], starter: pair[0], phase: 'move', seconds, deadline: ctx.now + seconds * 1000 + 2500, set: 1, sets: oneOf(settings.sets, [1, 3, 5] as const, 3),
      points: { [pair[0]]: 0, [pair[1]]: 0 }, history: [], ready: [], sleeps: {}, winner: null, ending: null, log: [], seq: 0,
    }, 'DEALT');
  },

  act(s, actor, a, ctx) {
    if (a.type === 'resign') return finish(s, 'resign', rival(s, actor));
    if (a.type === 'next') {
      if (s.phase !== 'break') throw new RuleError('wrong_phase');
      const ready = s.ready.includes(actor) ? s.ready : [...s.ready, actor];
      return ready.length === 2 ? again(s, ctx) : step({ ...s, ready }, 'READY');
    }
    if (a.type !== 'sow') throw new RuleError('invalid_action');
    if (s.phase !== 'move') throw new RuleError('wrong_phase');
    if (s.turn !== actor) throw new RuleError('not_your_turn');
    return play({ ...s, sleeps: { ...s.sleeps, [actor]: 0 } }, int(a.pit, 0, 12), ctx);
  },

  timeout(s, ctx) {
    if (s.phase === 'break') return again(s, ctx);
    const slept = (s.sleeps[s.turn] ?? 0) + 1;
    if (slept > SLEEPS) return finish(s, 'asleep', rival(s, s.turn));
    const out = play({ ...s, sleeps: { ...s.sleeps, [s.turn]: slept } }, choosePit(s.board, sideOf(s, s.turn), 'medium', ctx.rand), ctx);
    return { ...out, event: 'TURN_TIMEOUT' };
  },

  leave: (s, actor) => finish(s, 'left', rival(s, actor), 'PLAYER_OUT'),

  view(s): View {
    const { sleeps: _, ...open } = s;
    return open;
  },

  think: (raw, _me, _level, rand) => {
    const v = raw as View;
    const last = v.log.at(-1);
    return v.phase === 'break' ? 4000 : 900 + rand() * 800 + (last?.kind === 'sow' ? sowMs(last) : 1400);
  },

  bot(raw, me, level, rand): RefAction | null {
    const v = raw as View;
    if (v.phase === 'break') return v.ready.includes(me) ? null : { type: 'next' };
    if (v.phase === 'done' || v.turn !== me) return null;
    return { type: 'sow', pit: choosePit(v.board, sideOf(v, me), level, rand) };
  },
};
