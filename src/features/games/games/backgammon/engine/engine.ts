import { RuleError, die, int } from '../../../referee/types.ts';
import type { RefAction, RefereeContext, RefereeGame, Settings, Step } from '../../../referee/types.ts';
import { MEN, START, legalHops, pips, playTurn, spread, type Hop, type Men } from './moves.ts';
import { bestTurn, chance } from './think.ts';

/**
 * Tavla (docs/GAME-REFEREE.md). A turn is one message: the player moves the men on the own phone, takes back and tries again as often as
 * wanted, and sends the whole turn; the referee checks every hop. Winning while the rival took off no man is a mars and counts double.
 */
export const BREAK_MS = 11_000;
export const IDLE_TURNS = 8;

export interface TavlaEvent {
  seq: number;
  kind: 'open' | 'roll' | 'play' | 'pass' | 'double' | 'take' | 'game';
  by: string;
  dice?: number[];
  hops?: Hop[];
  points?: number;
  mars?: boolean;
  /** The rival gave up on the doubling cube. */
  drop?: boolean;
}

export interface State {
  players: [string, string];
  men: Record<string, Men>;
  turn: string;
  phase: 'roll' | 'move' | 'offer' | 'break' | 'done';
  dice: number[];
  seconds: number;
  target: number;
  points: Record<string, number>;
  /** Doubling cube: null when the match is played without it. */
  cube: { value: number; owner: string | null } | null;
  /** The one game without a cube, after somebody came within one point of the match. */
  crawford: 'before' | 'now' | 'after';
  game: number;
  ready: string[];
  /** End of the running pause, ms: "ready" does not move it. */
  pause?: number | null;
  idle: number;
  last: { winner: string; points: number; mars: boolean; drop: boolean } | null;
  log: TavlaEvent[];
  seq: number;
}

export type View = Omit<State, 'idle'> & { pips: Record<string, number> };

const rival = (s: Pick<State, 'players'>, p: string): string => (s.players[0] === p ? s.players[1] : s.players[0]);
const log = (s: State, e: Omit<TavlaEvent, 'seq'>): State => ({ ...s, seq: s.seq + 1, log: [...s.log, { ...e, seq: s.seq + 1 }].slice(-12) });

export const mayDouble = (s: Pick<State, 'phase' | 'turn' | 'cube' | 'crawford' | 'points' | 'target'>, p: string): boolean =>
  s.phase === 'roll' && s.turn === p && s.cube !== null && s.crawford !== 'now' && (s.cube.owner === null || s.cube.owner === p) && s.cube.value < 64 && s.points[p]! + s.cube.value < s.target;

function step(now: State, ctx: RefereeContext, event: string): Step<State> {
  const s: State = { ...now, pause: now.phase === 'break' ? (now.pause ?? ctx.now + BREAK_MS) : null };
  const over = s.phase === 'done';
  return {
    state: s, phase: s.phase, round: s.game, scores: { ...s.points }, event, done: over,
    deadline: over ? null : s.phase === 'break' ? s.pause! : ctx.now + (s.phase === 'move' ? s.seconds * 1000 : Math.min(s.seconds, 20) * 1000),
  };
}

function begin(s: State, ctx: RefereeContext, starter: string | null): State {
  let next: State = { ...s, men: { [s.players[0]]: START, [s.players[1]]: START }, phase: 'roll', dice: [], game: s.game + 1, ready: [], last: null, cube: s.cube ? { value: 1, owner: null } : null };
  if (starter) return { ...next, turn: starter };
  let a = 0;
  let b = 0;
  while (a === b) { a = die(ctx.rand); b = die(ctx.rand); }
  next = { ...next, turn: a > b ? s.players[0] : s.players[1] };
  return log(next, { kind: 'open', by: next.turn, dice: [a, b] });
}

function win(s: State, winner: string, drop: boolean): State {
  const mars = !drop && s.men[rival(s, winner)]![0] === 0;
  const won = (s.cube?.value ?? 1) * (mars ? 2 : 1);
  const points = { ...s.points, [winner]: Math.min(s.target, s.points[winner]! + won) };
  const over = points[winner]! >= s.target;
  const near = Object.values(points).some((p) => p === s.target - 1);
  const crawford = s.crawford === 'before' ? (near ? 'now' : 'before') : 'after';
  return log({ ...s, points, phase: over ? 'done' : 'break', crawford, last: { winner, points: won, mars, drop }, dice: [] }, { kind: 'game', by: winner, points: won, mars, drop });
}

const pass = (s: State): State => ({ ...s, turn: rival(s, s.turn), phase: 'roll', dice: [] });

function roll(s: State, ctx: RefereeContext): State {
  const dice = [die(ctx.rand), die(ctx.rand)];
  const next = log({ ...s, dice, phase: 'move' }, { kind: 'roll', by: s.turn, dice });
  if (legalHops(s.men[s.turn]!, s.men[rival(s, s.turn)]!, spread(dice)).length > 0) return next;
  return pass(log(next, { kind: 'pass', by: s.turn }));
}

function play(s: State, wanted: readonly { from: number; die: number }[]): State {
  const foe = rival(s, s.turn);
  const out = playTurn(s.men[s.turn]!, s.men[foe]!, spread(s.dice), wanted);
  if (!out) throw new RuleError('illegal_move');
  const next = log({ ...s, men: { [s.turn]: out.men, [foe]: out.foe } }, { kind: 'play', by: s.turn, hops: out.hops });
  return out.men[0] === MEN ? win(next, s.turn, false) : pass(next);
}

export const backgammonEngine: RefereeGame<State> = {
  id: 'backgammon',

  init(players, settings: Settings, ctx) {
    const target = [1, 3, 5, 7].includes(Number(settings.points)) ? Number(settings.points) : 3;
    const s: State = {
      players: [players[0]!, players[1]!], men: {}, turn: players[0]!, phase: 'roll', dice: [], seconds: Number(settings.seconds) || 45, target,
      points: { [players[0]!]: 0, [players[1]!]: 0 }, cube: settings.cube === 'on' && target > 1 ? { value: 1, owner: null } : null, crawford: 'before', game: 0, ready: [], idle: 0, last: null, log: [], seq: 0,
    };
    return step(begin(s, ctx, null), ctx, 'DEALT');
  },

  act(old, actor, a, ctx) {
    const s: State = { ...old, idle: 0 };
    if (a.type === 'next') {
      if (s.phase !== 'break') throw new RuleError('wrong_phase');
      const ready = s.ready.includes(actor) ? s.ready : [...s.ready, actor];
      if (ready.length === 2) return step(begin(s, ctx, s.last!.winner), ctx, 'NEXT_GAME');
      const kept = step({ ...s, ready }, ctx, 'READY');
      return kept;
    }
    if (a.type === 'take' || a.type === 'drop') {
      if (s.phase !== 'offer') throw new RuleError('wrong_phase');
      if (s.turn === actor) throw new RuleError('not_your_turn');
      if (a.type === 'drop') return step(win(s, s.turn, true), ctx, 'DROPPED');
      return step(log({ ...s, phase: 'roll', cube: { value: s.cube!.value * 2, owner: actor } }, { kind: 'take', by: actor }), ctx, 'TAKEN');
    }
    if (s.turn !== actor) throw new RuleError('not_your_turn');
    if (a.type === 'double') {
      if (!mayDouble(s, actor)) throw new RuleError('wrong_phase');
      return step(log({ ...s, phase: 'offer' }, { kind: 'double', by: actor }), ctx, 'DOUBLED');
    }
    if (a.type === 'roll') {
      if (s.phase !== 'roll') throw new RuleError('wrong_phase');
      return step(roll(s, ctx), ctx, 'ROLLED');
    }
    if (a.type === 'play') {
      if (s.phase !== 'move') throw new RuleError('wrong_phase');
      if (!Array.isArray(a.hops) || a.hops.length > 4) throw new RuleError('invalid_action');
      const hops = a.hops.map((h: { from?: unknown; die?: unknown } | null) => ({ from: int(h?.from, 1, 25), die: int(h?.die, 1, 6) }));
      return step(play(s, hops), ctx, 'MOVED');
    }
    throw new RuleError('invalid_action');
  },

  timeout(old, ctx) {
    if (old.phase === 'break') return step(begin(old, ctx, old.last!.winner), ctx, 'NEXT_GAME');
    const idle = old.idle + 1;
    if (idle > IDLE_TURNS * 2) return step({ ...old, phase: 'done' }, ctx, 'ABANDONED');
    let s: State = { ...old, idle };
    // Sleeping on an offer takes it: a slow connection must not lose the game.
    if (s.phase === 'offer') return { ...step(log({ ...s, phase: 'roll', cube: { value: s.cube!.value * 2, owner: rival(s, s.turn) } }, { kind: 'take', by: rival(s, s.turn) }), ctx, 'TAKEN'), slept: rival(s, s.turn) };
    const who = s.turn;
    if (s.phase === 'roll') s = roll(s, ctx);
    if (s.phase === 'move' && s.turn === who) s = play(s, bestTurn(s.men[who]!, s.men[rival(s, who)]!, spread(s.dice), 12, ctx.rand)!.hops);
    return { ...step(s, ctx, 'TURN_TIMEOUT'), slept: who };
  },

  leave(s, actor, ctx) {
    const left = rival(s, actor);
    return step({ ...s, phase: 'done', points: { ...s.points, [left]: Math.max(s.points[left]!, s.points[actor]! + 1) } }, ctx, 'PLAYER_OUT');
  },

  view(s): View {
    const { idle: _, ...open } = s;
    return { ...open, pips: Object.fromEntries(s.players.map((p) => [p, pips(s.men[p]!)])) };
  },

  think: (raw, _me, _level, rand) => ((raw as View).phase === 'move' ? 1500 + rand() * 900 : 700 + rand() * 500),

  bot(raw, me, level, rand): RefAction | null {
    const v = raw as View;
    const foe = rival(v, me);
    if (v.phase === 'break') return v.ready.includes(me) ? null : { type: 'next' };
    if (v.phase === 'offer') return v.turn === me ? null : { type: chance(v.men[me]!, v.men[foe]!) < (level === 'easy' ? 0.12 : 0.24) ? 'drop' : 'take' };
    if (v.phase === 'done' || v.turn !== me) return null;
    if (v.phase === 'roll') {
      const c = level !== 'easy' && mayDouble(v, me) ? chance(v.men[me]!, v.men[foe]!) : 0;
      return { type: c > 0.7 && c < 0.92 ? 'double' : 'roll' };
    }
    const best = bestTurn(v.men[me]!, v.men[foe]!, spread(v.dice), level === 'easy' ? 45 : level === 'medium' ? 10 : 0.5, rand);
    return { type: 'play', hops: (best?.hops ?? []).map(({ from, die: d }) => ({ from, die: d })) };
  },
};
