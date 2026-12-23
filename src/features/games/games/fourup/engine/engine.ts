import { SLEEPS, drawLots, oneOf, secondsOf } from '../../../referee/duel.ts';
import { RuleError, int } from '../../../referee/types.ts';
import type { RefAction, RefereeContext, RefereeGame, Settings, Step } from '../../../referee/types.ts';

import { GRIDS, emptyCells, openCols, rest, winning } from './board.ts';
import { chooseCol } from './think.ts';

/** Dörtle (docs/BOARD-GAMES.md): four in a row in a match of several rounds. Who lost begins the next round. */
export const BREAK_MS = 7000;
export type Ending = 'rounds' | 'resign' | 'left' | 'asleep';

export interface FourEvent {
  seq: number;
  kind: 'drop' | 'round' | 'clear';
  /** Player of the disc; winner of the round ('' for a draw). */
  by: string;
  cell?: number;
  line?: number[];
}
export interface State {
  /** [0] plays 1, [1] plays 2. */
  players: [string, string];
  cols: number;
  cells: number[];
  turn: string;
  starter: string;
  phase: 'move' | 'break' | 'done';
  seconds: number;
  deadline: number;
  round: number;
  rounds: number;
  wins: Record<string, number>;
  line: number[];
  last: string | null;
  ready: string[];
  sleeps: Record<string, number>;
  winner: string | null;
  ending: Ending | null;
  log: FourEvent[];
  seq: number;
}
export type View = Omit<State, 'sleeps'>;

const rival = (s: Pick<State, 'players'>, p: string): string => (s.players[0] === p ? s.players[1] : s.players[0]);
export const discOf = (s: Pick<State, 'players'>, p: string): number => (s.players[0] === p ? 1 : 2);
const log = (s: State, e: Omit<FourEvent, 'seq'>): State => ({ ...s, seq: s.seq + 1, log: [...s.log, { ...e, seq: s.seq + 1 }].slice(-12) });

function step(s: State, event: string): Step<State> {
  const over = s.phase === 'done';
  const winners = over && s.winner ? [s.winner] : undefined;
  return { state: s, phase: s.phase, deadline: over ? null : s.deadline, round: s.round, scores: { ...s.wins }, winners, event, payload: s.ending ? { ending: s.ending } : undefined, done: over };
}
const finish = (s: State, ending: Ending, winner: string | null, event = 'GAME_OVER'): Step<State> => step({ ...s, phase: 'done', ending, winner }, event);

function drop(s: State, col: number, ctx: RefereeContext): Step<State> {
  const g = GRIDS[s.cols]!;
  const r = rest(s.cells, g, col);
  if (r < 0) throw new RuleError('illegal_move');
  const by = s.turn;
  const at = r * g.cols + col;
  const cells = s.cells.slice();
  cells[at] = discOf(s, by);
  let n = log({ ...s, cells, turn: rival(s, by), deadline: ctx.now + s.seconds * 1000 + 900 }, { kind: 'drop', by, cell: at });
  const line = winning(cells, g, at);
  if (line.length === 0 && openCols(cells, g).length > 0) return step(n, 'DROPPED');
  const won = line.length > 0 ? by : null;
  n = log({ ...n, line, last: won, wins: won ? { ...n.wins, [won]: n.wins[won]! + 1 } : n.wins }, { kind: 'round', by: won ?? '', line });
  const [a, b] = s.players.map((p) => n.wins[p]!) as [number, number];
  const rest_ = n.rounds - n.round;
  if (Math.abs(a - b) > rest_ || rest_ === 0) return finish(n, 'rounds', a === b ? null : a > b ? s.players[0] : s.players[1]);
  return step({ ...n, phase: 'break', ready: [], deadline: ctx.now + BREAK_MS }, 'ROUND_OVER');
}

function again(s: State, ctx: RefereeContext): Step<State> {
  // The loser begins; after a draw the other one than last time.
  const starter = s.last ? rival(s, s.last) : rival(s, s.starter);
  return step(log({ ...s, cells: emptyCells(GRIDS[s.cols]!), line: [], phase: 'move', round: s.round + 1, starter, turn: starter, ready: [], deadline: ctx.now + s.seconds * 1000 + 1800 }, { kind: 'clear', by: starter }), 'NEXT_ROUND');
}

export const fourupEngine: RefereeGame<State> = {
  id: 'fourup',

  init(players, settings: Settings, ctx) {
    const pair = drawLots(players, ctx);
    const cols = oneOf(settings.columns, [7, 8, 9] as const, 7);
    const seconds = secondsOf(settings);
    return step({
      players: pair, cols, cells: emptyCells(GRIDS[cols]!), turn: pair[0], starter: pair[0], phase: 'move', seconds, deadline: ctx.now + seconds * 1000 + 2500, round: 1, rounds: oneOf(settings.rounds, [1, 3, 5] as const, 3),
      wins: { [pair[0]]: 0, [pair[1]]: 0 }, line: [], last: null, ready: [], sleeps: {}, winner: null, ending: null, log: [], seq: 0,
    }, 'DEALT');
  },

  act(s, actor, a, ctx) {
    if (a.type === 'resign') return finish(s, 'resign', rival(s, actor));
    if (a.type === 'next') {
      if (s.phase !== 'break') throw new RuleError('wrong_phase');
      const ready = s.ready.includes(actor) ? s.ready : [...s.ready, actor];
      return ready.length === 2 ? again(s, ctx) : step({ ...s, ready }, 'READY');
    }
    if (a.type !== 'drop') throw new RuleError('invalid_action');
    if (s.phase !== 'move') throw new RuleError('wrong_phase');
    if (s.turn !== actor) throw new RuleError('not_your_turn');
    return drop({ ...s, sleeps: { ...s.sleeps, [actor]: 0 } }, int(a.col, 0, s.cols - 1), ctx);
  },

  timeout(s, ctx) {
    if (s.phase === 'break') return again(s, ctx);
    const slept = (s.sleeps[s.turn] ?? 0) + 1;
    if (slept > SLEEPS) return finish(s, 'asleep', rival(s, s.turn));
    const out = drop({ ...s, sleeps: { ...s.sleeps, [s.turn]: slept } }, chooseCol(s.cells, GRIDS[s.cols]!, discOf(s, s.turn), 'medium', ctx.rand), ctx);
    return { ...out, event: 'TURN_TIMEOUT' };
  },

  leave: (s, actor) => finish(s, 'left', rival(s, actor), 'PLAYER_OUT'),

  view(s): View {
    const { sleeps: _, ...open } = s;
    return open;
  },

  think: (raw, _me, level, rand) => ((raw as View).phase === 'break' ? 2600 : (level === 'easy' ? 900 : 1150) + rand() * 800 + ((raw as View).cells.every((c) => c === 0) ? 1200 : 0)),

  bot(raw, me, level, rand): RefAction | null {
    const v = raw as View;
    if (v.phase === 'break') return v.ready.includes(me) ? null : { type: 'next' };
    if (v.phase === 'done' || v.turn !== me) return null;
    return { type: 'drop', col: chooseCol(v.cells, GRIDS[v.cols]!, discOf(v, me), level, rand) };
  },
};
