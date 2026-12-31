import { rankOf } from '../../../kit/cards/cards.ts';
import { oneOf } from '../../../referee/duel.ts';
import { RuleError, int, shuffled } from '../../../referee/types.ts';
import type { RefereeContext, RefereeGame, Settings, Step } from '../../../referee/types.ts';

import { decide } from './think.ts';

/**
 * Blöf for two to six (docs/CARD-GAMES.md): cards go face down on the pile and are announced as one rank, true or not. The rank stays until
 * somebody calls the bluff or everybody passes. Who is caught, or calls wrongly, takes the pile. Who gets rid of the last card and is not
 * caught wins the round and scores the cards the others still hold. Two jokers are always true.
 */
export const DECK: readonly number[] = Array.from({ length: 54 }, (_, i) => i);
export const isJoker = (c: number): boolean => c > 51;
export const BREAK_MS = 10_000;
/** After cards were laid nobody may lay more for a moment, so that everybody can call. */
export const GUARD_MS = 2200;
/** Time to call the very last cards of somebody. */
export const LAST_MS = 7000;
export const IDLE_TURNS = 4;
export const MOST = 4;
/** Plays after which a round is cut off (the fewest cards win): two careful players could go on for ever. */
export const PLAYS = 90;

export interface BluffEvent {
  seq: number;
  kind: 'deal' | 'lay' | 'pass' | 'call' | 'burn' | 'round';
  by: string;
  /** How many cards (lay), or how many went to somebody or were burned. */
  n?: number;
  rank?: number;
  /** `call`: who had laid them, what they were, whether they were what was said, who takes the pile. */
  of?: string;
  cards?: number[];
  honest?: boolean;
  to?: string;
}
export interface Laid { by: string; n: number }

export interface State {
  seats: string[];
  hands: Record<string, number[]>;
  phase: 'play' | 'last' | 'break' | 'done';
  turn: string;
  starter: number;
  rank: number | null;
  /** The pile, newest last, and who laid how many. Its cards are secret. */
  pile: number[];
  laid: Laid[];
  passes: number;
  /** No cards before this moment. */
  guard: number;
  /** Said "I believe it" about somebody's last cards. */
  trust: string[];
  burned: number;
  plays: number;
  points: Record<string, number>;
  wins: Record<string, number>;
  round: number;
  rounds: number;
  seconds: number;
  result: { by: string; gain: number; left: Record<string, number>; cut: boolean } | null;
  ready: string[];
  gone: string[];
  idle: number;
  deadline: number;
  log: BluffEvent[];
  seq: number;
}

export type View = Omit<State, 'hands' | 'pile' | 'idle' | 'deadline'> & { mine: number[]; counts: Record<string, number>; pile: number; can: { lay: boolean; pass: boolean; call: boolean } };

const log = (s: State, e: Omit<BluffEvent, 'seq'>): State => ({ ...s, seq: s.seq + 1, log: [...s.log, { ...e, seq: s.seq + 1 }].slice(-14) });
const there = (s: Pick<State, 'seats' | 'gone'>): string[] => s.seats.filter((p) => !s.gone.includes(p));
function next(s: Pick<State, 'seats' | 'gone'>, p: string): string {
  let i = s.seats.indexOf(p);
  do i = (i + 1) % s.seats.length; while (s.gone.includes(s.seats[i]!));
  return s.seats[i]!;
}
export const lastLaid = (s: Pick<State, 'laid'>): Laid | null => s.laid.at(-1) ?? null;
export const fits = (c: number, rank: number): boolean => isJoker(c) || rankOf(c) === rank;

/** `keep`: something small happened, the clock goes on as it was. */
function step(s: State, ctx: RefereeContext, event: string, keep = false): Step<State> {
  const over = s.phase === 'done';
  const pause = s.log.at(-1)?.kind === 'call' ? 3200 : s.log.at(-1)?.kind === 'burn' ? 1200 : 0;
  const deadline = keep ? s.deadline : ctx.now + (s.phase === 'break' ? BREAK_MS : s.phase === 'last' ? LAST_MS : s.seconds * 1000 + pause);
  return { state: { ...s, deadline }, phase: s.phase, round: s.round, scores: { ...s.points }, event, done: over, deadline: over ? null : deadline };
}

function begin(s: State, ctx: RefereeContext): State {
  const pack = shuffled(DECK, ctx.rand);
  const seats = there(s);
  const each = Math.min(13, Math.floor(DECK.length / seats.length));
  const starter = s.round === 0 ? s.starter : s.seats.indexOf(next(s, s.seats[s.starter]!));
  const first = s.gone.includes(s.seats[starter]!) ? next(s, s.seats[starter]!) : s.seats[starter]!;
  return log({
    ...s, hands: Object.fromEntries(s.seats.map((p) => { const i = seats.indexOf(p); return [p, i < 0 ? [] : pack.slice(i * each, (i + 1) * each)]; })),
    phase: 'play', turn: first, starter, rank: null, pile: [], laid: [], passes: 0, guard: 0, trust: [], burned: 0, plays: 0, round: s.round + 1, result: null, ready: [],
  }, { kind: 'deal', by: first });
}

function finishRound(s: State, by: string, cut = false): State {
  const left = Object.fromEntries(s.seats.map((p) => [p, s.hands[p]!.length]));
  const gain = there(s).reduce((n, p) => n + (p === by ? 0 : left[p]!), 0);
  const n: State = { ...s, points: { ...s.points, [by]: s.points[by]! + gain }, wins: { ...s.wins, [by]: s.wins[by]! + 1 }, result: { by, gain, left, cut }, phase: s.round >= s.rounds ? 'done' : 'break' };
  return log(n, { kind: 'round', by, n: gain });
}

function lay(s: State, cards: number[], rank: number, ctx: RefereeContext): State {
  const by = s.turn;
  const hand = s.hands[by]!.filter((c) => !cards.includes(c));
  const n = log({
    ...s, hands: { ...s.hands, [by]: hand }, pile: [...s.pile, ...cards], laid: [...s.laid, { by, n: cards.length }], rank, passes: 0, turn: next(s, by), guard: ctx.now + GUARD_MS, trust: [], plays: s.plays + 1,
    phase: hand.length === 0 ? 'last' : 'play',
  }, { kind: 'lay', by, n: cards.length, rank });
  if (n.phase === 'play' && n.plays >= PLAYS) return finishRound(n, there(n).reduce((a, b) => (n.hands[b]!.length < n.hands[a]!.length ? b : a)), true);
  return n;
}

function call(s: State, by: string): State {
  const last = lastLaid(s)!;
  const cards = s.pile.slice(-last.n);
  const honest = cards.every((c) => fits(c, s.rank!));
  const to = honest ? by : last.by;
  // Whoever laid may have left since: a hand that is out neither wins the round nor takes the pile.
  const away = s.gone.includes(last.by);
  const lost = s.gone.includes(to);
  const n = log({ ...s, hands: lost ? s.hands : { ...s.hands, [to]: [...s.hands[to]!, ...s.pile] }, burned: s.burned + (lost ? s.pile.length : 0), pile: [], laid: [], passes: 0, guard: 0, trust: [] }, { kind: 'call', by, of: last.by, cards, honest, to, n: s.pile.length, rank: s.rank! });
  // The last cards were what was said: the round is won.
  if (honest && !away && n.hands[last.by]!.length === 0) return finishRound(n, last.by);
  // Who was right begins with a new rank.
  const lead = honest ? last.by : by;
  return { ...n, phase: 'play', rank: null, turn: s.gone.includes(lead) ? next(s, lead) : lead };
}

function pass(s: State): State {
  const n = log({ ...s, passes: s.passes + 1, turn: next(s, s.turn) }, { kind: 'pass', by: s.turn });
  const last = lastLaid(s)!;
  if (n.turn !== last.by && n.passes < there(n).length - 1) return n;
  // Nobody wants to go on: the pile leaves the game and whoever laid last names a new rank.
  const lead = s.gone.includes(last.by) ? n.turn : last.by;
  return log({ ...n, burned: n.burned + n.pile.length, pile: [], laid: [], rank: null, passes: 0, turn: lead, guard: 0 }, { kind: 'burn', by: lead, n: s.pile.length });
}

export const bluffEngine: RefereeGame<State> = {
  id: 'bluff',

  init(players, settings: Settings, ctx) {
    const zero = Object.fromEntries(players.map((p) => [p, 0]));
    const s: State = {
      seats: [...players], hands: {}, phase: 'play', turn: players[0]!, starter: Math.floor(ctx.rand() * players.length), rank: null, pile: [], laid: [], passes: 0, guard: 0, trust: [], burned: 0, plays: 0,
      points: { ...zero }, wins: { ...zero }, round: 0, rounds: oneOf(settings.rounds, [1, 3, 5] as const, 3), seconds: oneOf(settings.seconds, [15, 20, 30, 45] as const, 20), result: null, ready: [], gone: [], idle: 0, deadline: 0, log: [], seq: 0,
    };
    return step(begin(s, ctx), ctx, 'DEALT');
  },

  act(old, actor, a, ctx) {
    const s: State = { ...old, idle: 0 };
    if (a.type === 'next') {
      if (s.phase !== 'break') throw new RuleError('wrong_phase');
      const ready = s.ready.includes(actor) ? s.ready : [...s.ready, actor];
      if (there(s).every((p) => ready.includes(p))) return step(begin(s, ctx), ctx, 'NEXT_ROUND');
      return step({ ...s, ready }, ctx, 'READY', true);
    }
    if (s.phase === 'break' || s.phase === 'done') throw new RuleError('wrong_phase');
    const last = lastLaid(s);
    if (a.type === 'call') {
      if (!last || last.by === actor) throw new RuleError('illegal_move');
      return step(call(s, actor), ctx, 'CALLED');
    }
    if (a.type === 'trust') {
      if (s.phase !== 'last' || last!.by === actor) throw new RuleError('wrong_phase');
      const trust = s.trust.includes(actor) ? s.trust : [...s.trust, actor];
      if (there(s).every((p) => p === last!.by || trust.includes(p))) return step(finishRound({ ...s, trust }, last!.by), ctx, 'OUT');
      return step({ ...s, trust }, ctx, 'TRUSTED', true);
    }
    if (s.phase === 'last') throw new RuleError('wrong_phase');
    if (s.turn !== actor) throw new RuleError('not_your_turn');
    if (a.type === 'pass') {
      if (s.rank === null) throw new RuleError('illegal_move');
      return step(pass(s), ctx, 'PASSED');
    }
    if (a.type !== 'lay') throw new RuleError('invalid_action');
    if (ctx.now < s.guard - 150) throw new RuleError('too_early');
    if (!Array.isArray(a.cards) || a.cards.length < 1 || a.cards.length > MOST) throw new RuleError('invalid_action');
    const cards = a.cards.map((c) => int(c, 0, 53));
    if (new Set(cards).size !== cards.length || cards.some((c) => !s.hands[actor]!.includes(c))) throw new RuleError('illegal_move');
    const rank = s.rank ?? int(a.rank, 0, 12);
    return step(lay(s, cards, rank, ctx), ctx, 'LAID');
  },

  timeout(s, ctx) {
    if (s.phase === 'break') return step(begin(s, ctx), ctx, 'NEXT_ROUND');
    if (s.phase === 'last') return step(finishRound(s, lastLaid(s)!.by), ctx, 'OUT');
    const idle = s.idle + 1;
    if (idle > IDLE_TURNS * there(s).length) return step({ ...s, idle, phase: 'done' }, ctx, 'ABANDONED');
    // A sleeping player passes, or begins with one honest card.
    const hand = s.hands[s.turn]!;
    const n = s.rank !== null ? pass(s) : lay(s, [hand[0]!], isJoker(hand[0]!) ? 0 : rankOf(hand[0]!), ctx);
    const out = step(n, ctx, 'TURN_TIMEOUT');
    return { ...out, state: { ...out.state, idle }, slept: s.turn };
  },

  leave(s, actor, ctx) {
    const gone = [...s.gone, actor];
    const left = s.seats.filter((p) => !gone.includes(p));
    let n: State = { ...s, gone };
    if (left.length < 2) {
      const last = left[0] ?? actor;
      return step({ ...n, phase: 'done', points: { ...s.points, [last]: Math.max(s.points[last]!, Math.max(...Object.values(s.points)) + 1) } }, ctx, 'PLAYER_OUT');
    }
    // The cards of who leaves go out of the game.
    n = { ...n, hands: { ...n.hands, [actor]: [] }, burned: n.burned + n.hands[actor]!.length };
    const last = lastLaid(s);
    if (n.phase === 'break' && left.every((p) => n.ready.includes(p))) return step(begin(n, ctx), ctx, 'PLAYER_OUT');
    if (n.phase === 'last' && last!.by === actor) n = log({ ...n, phase: 'play', burned: n.burned + n.pile.length, pile: [], laid: [], rank: null, passes: 0, turn: next(n, actor) }, { kind: 'burn', by: next(n, actor), n: s.pile.length });
    else if (n.phase === 'last' && left.every((p) => p === last!.by || n.trust.includes(p))) return step(finishRound(n, last!.by), ctx, 'PLAYER_OUT');
    else if (n.phase === 'play' && n.turn === actor) n = { ...n, turn: next(n, actor) };
    // Nobody is left who could answer whoever laid last.
    if (n.phase === 'play' && last && n.rank !== null && n.turn === last.by) n = log({ ...n, burned: n.burned + n.pile.length, pile: [], laid: [], rank: null, passes: 0 }, { kind: 'burn', by: n.turn, n: s.pile.length });
    return step(n, ctx, 'PLAYER_OUT');
  },

  view(s, viewer): View {
    const { hands, pile, idle: _i, deadline: _d, ...open } = s;
    const last = lastLaid(s);
    const mine = viewer ? (hands[viewer] ?? []) : [];
    const here = viewer !== null && s.seats.includes(viewer) && !s.gone.includes(viewer);
    const turn = here && s.phase === 'play' && s.turn === viewer;
    return {
      ...open, mine, pile: pile.length, counts: Object.fromEntries(s.seats.map((p) => [p, hands[p]!.length])),
      can: { lay: turn, pass: turn && s.rank !== null, call: here && last !== null && last.by !== viewer && (s.phase === 'play' || s.phase === 'last') },
    };
  },

  think: (raw, me, level, rand) => { const v = raw as View; return (v.turn === me && v.phase === 'play' ? 2500 : 1300) + rand() * (level === 'hard' ? 1100 : 1700) + (v.log.at(-1)?.kind === 'call' ? 2600 : 0); },
  bot: (raw, me, level, rand) => decide(raw as View, me, level, rand),
};
