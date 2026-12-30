import { RuleError, int } from '../../../referee/types.ts';
import type { RefAction, RefereeContext, RefereeGame, Settings, Step } from '../../../referee/types.ts';
import { apply, deadPosition, inCheck, keyOf, legalMoves, notation, startPosition, type Move, type Position, type Side } from './board.ts';
import { chooseMove } from './think.ts';

/** Chess with clocks (docs/GAME-REFEREE.md). The time of the player to move runs down; `bonus` seconds come back after every move. */
export type Ending = 'mate' | 'time' | 'resign' | 'left' | 'stalemate' | 'repetition' | 'fifty' | 'material' | 'agreed';

export interface ChessEvent {
  seq: number;
  by: string;
  from: number;
  to: number;
  promo?: string;
  /** Square of the piece that was taken (en passant: not `to`). */
  taken?: number;
  text: string;
  check: boolean;
}

export interface State {
  white: string;
  black: string;
  pos: Position;
  /** Milliseconds left when it last stopped. */
  clock: Record<string, number>;
  bonus: number;
  /** When the running clock was started (ms since the epoch). */
  since: number;
  log: ChessEvent[];
  seen: string[];
  /** No clock at all: a game in a chat, with a day for every move (docs/CHAT-GAMES.md). */
  free?: true;
  offer: string | null;
  /** Move number at which this player last offered a draw (one offer per own move). */
  offered: Record<string, number>;
  winner: string | null;
  ending: Ending | null;
}

export interface View extends Omit<State, 'seen'> {
  moves: Move[];
  check: boolean;
}

const mover = (s: State): string => (s.pos.turn === 'w' ? s.white : s.black);
const rival = (s: State, p: string): string => (p === s.white ? s.black : s.white);

function step(s: State, event: string): Step<State> {
  const over = s.ending !== null;
  const points = (p: string) => (!over ? 0 : s.winner === null ? 1 : s.winner === p ? 2 : 0);
  return {
    state: s, phase: over ? 'done' : 'move', deadline: over || s.free ? null : s.since + s.clock[mover(s)]!, round: s.log.length,
    scores: { [s.white]: points(s.white), [s.black]: points(s.black) }, event, payload: s.ending ? { ending: s.ending } : undefined, done: over,
  };
}

function finish(s: State, ending: Ending, winner: string | null, event = 'GAME_OVER'): Step<State> {
  return step({ ...s, ending, winner, offer: null }, event);
}

/** Can this side still mate at all? A player whose rival has only a king left does not lose on time. */
const canWin = (s: State, side: Side): boolean => s.pos.board.some((p) => p !== '.' && p.toLowerCase() !== 'k' && (p < 'a') === (side === 'w'));

function play(s: State, actor: string, m: Move, ctx: RefereeContext): Step<State> {
  const used = Math.max(0, ctx.now - s.since);
  const text = notation(s.pos, m);
  const pawn = s.pos.board[m.from]!.toLowerCase() === 'p';
  const taken = s.pos.board[m.to] !== '.' ? m.to : pawn && m.to === s.pos.ep ? m.to + (s.pos.turn === 'w' ? -8 : 8) : undefined;
  const pos = apply(s.pos, m);
  const check = inCheck(pos);
  const key = keyOf(pos);
  const next: State = {
    ...s, pos, since: ctx.now, clock: { ...s.clock, [actor]: Math.max(0, s.clock[actor]! - used) + s.bonus * 1000 }, offer: s.offer === actor ? s.offer : null,
    seen: pos.half === 0 ? [key] : [...s.seen, key],
    log: [...s.log, { seq: s.log.length + 1, by: actor, from: m.from, to: m.to, ...(m.promo ? { promo: m.promo } : {}), ...(taken === undefined ? {} : { taken }), text, check }],
  };
  if (legalMoves(pos).length === 0) return check ? finish(next, 'mate', actor) : finish(next, 'stalemate', null);
  if (deadPosition(pos.board)) return finish(next, 'material', null);
  if (next.seen.filter((k) => k === key).length >= 3) return finish(next, 'repetition', null);
  if (pos.half >= 100) return finish(next, 'fifty', null);
  return step(next, 'MOVED');
}

export const chessEngine: RefereeGame<State> = {
  id: 'chess',

  init(players, settings: Settings, ctx) {
    const free = Number(settings.minutes) === 0;
    const minutes = free ? 0 : [3, 5, 10, 20].includes(Number(settings.minutes)) ? Number(settings.minutes) : 10;
    const flip = ctx.rand() < 0.5;
    const [white, black] = flip ? [players[1]!, players[0]!] : [players[0]!, players[1]!];
    const pos = startPosition();
    return step({
      white, black, pos, clock: { [white]: minutes * 60000, [black]: minutes * 60000 }, bonus: free ? 0 : Math.max(0, Math.min(10, Number(settings.bonus) || 0)), since: ctx.now, ...(free ? { free: true as const } : {}),
      log: [], seen: [keyOf(pos)], offer: null, offered: {}, winner: null, ending: null,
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
    const from = int(a.from, 0, 63);
    const to = int(a.to, 0, 63);
    const promo = a.promo === undefined || a.promo === null ? undefined : String(a.promo);
    const m = legalMoves(s.pos).find((x) => x.from === from && x.to === to && x.promo === promo);
    if (!m) throw new RuleError('illegal_move');
    return play(s, actor, m, ctx);
  },

  timeout(s) {
    const slow = mover(s);
    const out: State = { ...s, clock: { ...s.clock, [slow]: 0 } };
    const foe = rival(s, slow);
    return canWin(s, foe === s.white ? 'w' : 'b') ? finish(out, 'time', foe) : finish(out, 'material', null);
  },

  leave: (s, actor) => finish(s, 'left', rival(s, actor), 'PLAYER_OUT'),

  view(s): View {
    const { seen: _, ...open } = s;
    return { ...open, moves: s.ending ? [] : legalMoves(s.pos), check: inCheck(s.pos) };
  },

  think: (raw, _me, level, rand) => (level === 'easy' ? 700 : level === 'medium' ? 900 : 1100) + rand() * 900 + ((raw as View).log.length < 6 ? -400 : 0),

  bot(raw, me, level, rand): RefAction | null {
    const v = raw as View;
    if (v.ending) return null;
    if (v.offer && v.offer !== me) return { type: 'decline' };
    if ((v.pos.turn === 'w' ? v.white : v.black) !== me) return null;
    // Positions of the last moves: a computer that is not losing does not repeat them.
    const past = new Set<string>();
    let p = startPosition();
    for (const e of v.log) { p = apply(p, e); past.add(keyOf(p)); }
    const m = chooseMove(v.pos, level, rand, (next) => past.has(keyOf(next)));
    return m ? { type: 'move', ...m } : null;
  },
};
