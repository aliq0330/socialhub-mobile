import { oneOf } from '../../../referee/duel.ts';
import { RuleError, int, shuffled } from '../../../referee/types.ts';
import type { RefAction, RefereeContext, RefereeGame, Settings, Step } from '../../../referee/types.ts';

import { DECK, arrange, extend, handPoints, pointsOf, solve, swapJoker, type Meld } from './melds.ts';
import { decide, worst } from './think.ts';

/**
 * 51 for two to four (docs/CARD-GAMES.md): sets and runs from two packs with two jokers. The first cards on the table must be worth 51; after
 * that cards go to any meld. A turn is: draw (or take the last thrown card, which must be used at once), lay, throw one. Who throws the last
 * card ends the round; the others pay for what they hold. The fewest penalty points win.
 */
export const OPEN = 51;
export const HAND = 14;
/** What somebody pays who never opened. */
export const CLOSED = 100;
export const BREAK_MS = 14_000;
export const IDLE_TURNS = 3;

export interface TableMeld { id: number; by: string; meld: Meld }
export interface RummyEvent {
  seq: number;
  kind: 'deal' | 'draw' | 'take' | 'back' | 'open' | 'meld' | 'add' | 'swap' | 'throw' | 'shuffle' | 'round';
  by: string;
  card?: number;
  /** The melds it is about. */
  melds?: number[];
  points?: number;
}

export interface State {
  seats: string[];
  hands: Record<string, number[]>;
  phase: 'draw' | 'play' | 'break' | 'done';
  turn: string;
  starter: number;
  stock: number[];
  thrown: number[];
  melds: TableMeld[];
  opened: string[];
  /** The thrown card that was taken and is not used yet. */
  taken: number | null;
  /** Penalty points so far, by seat. */
  points: Record<string, number>;
  round: number;
  rounds: number;
  seconds: number;
  result: { by: string | null; costs: Record<string, number>; hands: Record<string, number[]> } | null;
  ready: string[];
  gone: string[];
  idle: number;
  deadline: number;
  log: RummyEvent[];
  seq: number;
  made: number;
}

export type View = Omit<State, 'hands' | 'stock' | 'idle' | 'deadline' | 'thrown'> & { mine: number[]; counts: Record<string, number>; stock: number; thrown: number[]; canTake: boolean };

const log = (s: State, e: Omit<RummyEvent, 'seq'>): State => ({ ...s, seq: s.seq + 1, log: [...s.log, { ...e, seq: s.seq + 1 }].slice(-16) });
const there = (s: Pick<State, 'seats' | 'gone'>): string[] => s.seats.filter((p) => !s.gone.includes(p));
function next(s: Pick<State, 'seats' | 'gone'>, p: string): string {
  let i = s.seats.indexOf(p);
  do i = (i + 1) % s.seats.length; while (s.gone.includes(s.seats[i]!));
  return s.seats[i]!;
}

/** `keep`: the turn goes on, and so does its clock. */
function step(s: State, ctx: RefereeContext, event: string, keep = false): Step<State> {
  const over = s.phase === 'done';
  const deadline = keep ? s.deadline : ctx.now + (s.phase === 'break' ? BREAK_MS : s.seconds * 1000 + (s.log.at(-1)?.kind === 'deal' ? 3000 : 600));
  return { state: { ...s, deadline }, phase: s.phase, round: s.round, scores: Object.fromEntries(s.seats.map((p) => [p, -s.points[p]! || 0])), event, done: over, deadline: over ? null : deadline };
}

function begin(s: State, ctx: RefereeContext): State {
  const pack = shuffled(DECK, ctx.rand);
  const seats = there(s);
  const first = s.round === 0 ? s.seats[s.starter]! : next(s, s.seats[s.starter]!);
  const hands: Record<string, number[]> = Object.fromEntries(s.seats.map((p) => [p, []]));
  let at = 0;
  for (const p of seats) { const n = HAND + (p === first ? 1 : 0); hands[p] = pack.slice(at, at + n); at += n; }
  return log({ ...s, hands, stock: pack.slice(at), thrown: [], melds: [], opened: [], taken: null, phase: 'play', turn: first, starter: s.seats.indexOf(first), round: s.round + 1, result: null, ready: [], made: 0 }, { kind: 'deal', by: first });
}

function finishRound(s: State, by: string | null): State {
  const costs = Object.fromEntries(s.seats.map((p) => [p, p === by || s.gone.includes(p) ? 0 : s.opened.includes(p) ? s.hands[p]!.reduce((n, c) => n + handPoints(c), 0) : CLOSED]));
  return log({
    ...s, points: Object.fromEntries(s.seats.map((p) => [p, s.points[p]! + costs[p]!])), result: { by, costs, hands: s.hands }, phase: s.round >= s.rounds ? 'done' : 'break', taken: null,
  }, { kind: 'round', by: by ?? '' });
}

/** Can the last thrown card be used in this very turn? */
export function usable(hand: readonly number[], card: number, opened: boolean, melds: readonly TableMeld[]): boolean {
  const all = [...hand, card];
  if (opened && melds.some((m) => extend(m.meld, card) || swapJoker(m.meld, card))) return true;
  const plan = solve(all, { goal: 'points', must: card });
  return plan.melds.some((m) => m.cards.includes(card)) && (opened || plan.points >= OPEN);
}

const without = (hand: readonly number[], cards: readonly number[]): number[] => hand.filter((c) => !cards.includes(c));
const used = (s: State, cards: readonly number[]): State => (s.taken !== null && cards.includes(s.taken) ? { ...s, taken: null } : s);

function throwCard(s: State, by: string, card: number, ctx: RefereeContext): State {
  const hand = without(s.hands[by]!, [card]);
  let n = log({ ...s, hands: { ...s.hands, [by]: hand }, thrown: [...s.thrown, card] }, { kind: 'throw', by, card });
  if (hand.length === 0) return finishRound(n, by);
  n = { ...n, phase: 'draw', turn: next(n, by), taken: null };
  return refill(n, ctx);
}

/** An empty stock is made again from the thrown cards, without the last one. */
function refill(s: State, ctx: RefereeContext): State {
  if (s.stock.length > 0) return s;
  if (s.thrown.length < 2) return finishRound(s, null);
  return log({ ...s, stock: shuffled(s.thrown.slice(0, -1), ctx.rand), thrown: s.thrown.slice(-1) }, { kind: 'shuffle', by: '' });
}

const giveBack = (s: State, by: string): State => log({ ...s, hands: { ...s.hands, [by]: without(s.hands[by]!, [s.taken!]) }, thrown: [...s.thrown, s.taken!], taken: null, phase: 'draw' }, { kind: 'back', by, card: s.taken! });
const draw = (s: State, by: string): State => log({ ...s, hands: { ...s.hands, [by]: [...s.hands[by]!, s.stock[0]!] }, stock: s.stock.slice(1), phase: 'play' }, { kind: 'draw', by });

function cardsOf(raw: unknown, hand: readonly number[]): number[] {
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > 15) throw new RuleError('invalid_action');
  const cards = raw.map((c) => int(c, 0, 105));
  if (new Set(cards).size !== cards.length || cards.some((c) => !hand.includes(c))) throw new RuleError('illegal_move');
  return cards;
}

export const rummy51Engine: RefereeGame<State> = {
  id: 'rummy51',

  init(players, settings: Settings, ctx) {
    const s: State = {
      seats: [...players], hands: {}, phase: 'play', turn: players[0]!, starter: Math.floor(ctx.rand() * players.length), stock: [], thrown: [], melds: [], opened: [], taken: null, points: Object.fromEntries(players.map((p) => [p, 0])),
      round: 0, rounds: oneOf(settings.rounds, [1, 3, 5] as const, 3), seconds: oneOf(settings.seconds, [30, 45, 60, 90] as const, 45), result: null, ready: [], gone: [], idle: 0, deadline: 0, log: [], seq: 0, made: 0,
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
    if (s.turn !== actor) throw new RuleError('not_your_turn');
    const hand = s.hands[actor]!;
    if (a.type === 'draw') {
      if (s.phase !== 'draw') throw new RuleError('wrong_phase');
      return step(draw(s, actor), ctx, 'DRAWN', true);
    }
    if (a.type === 'take') {
      if (s.phase !== 'draw') throw new RuleError('wrong_phase');
      const card = s.thrown.at(-1);
      if (card === undefined) throw new RuleError('illegal_move');
      if (!usable(hand, card, s.opened.includes(actor), s.melds)) throw new RuleError('not_usable');
      return step(log({ ...s, hands: { ...s.hands, [actor]: [...hand, card] }, thrown: s.thrown.slice(0, -1), taken: card, phase: 'play' }, { kind: 'take', by: actor, card }), ctx, 'TAKEN', true);
    }
    if (s.phase !== 'play') throw new RuleError('wrong_phase');
    if (a.type === 'back') {
      if (s.taken === null) throw new RuleError('illegal_move');
      return step(giveBack(s, actor), ctx, 'GIVEN_BACK', true);
    }
    if (a.type === 'open' || a.type === 'meld') {
      const opened = s.opened.includes(actor);
      if ((a.type === 'open') === opened) throw new RuleError(opened ? 'wrong_phase' : 'not_opened');
      const raw = a.type === 'open' ? a.groups : [a.cards];
      if (!Array.isArray(raw) || raw.length < 1 || raw.length > 5) throw new RuleError('invalid_action');
      const groups = raw.map((g) => cardsOf(g, hand));
      const all = groups.flat();
      if (new Set(all).size !== all.length || all.length >= hand.length) throw new RuleError('illegal_move');
      const melds = groups.map(arrange);
      if (melds.some((m) => m === null)) throw new RuleError('not_a_meld');
      const points = melds.reduce((n, m) => n + pointsOf(m!), 0);
      if (!opened && points < OPEN) throw new RuleError('too_few_points');
      const ids = melds.map((_, i) => s.made + i);
      return step(log(used({
        ...s, hands: { ...s.hands, [actor]: without(hand, all) }, melds: [...s.melds, ...melds.map((meld, i) => ({ id: ids[i]!, by: actor, meld: meld! }))], made: s.made + melds.length, opened: opened ? s.opened : [...s.opened, actor],
      }, all), { kind: a.type, by: actor, melds: ids, points }), ctx, a.type === 'open' ? 'OPENED' : 'LAID', true);
    }
    const card = int(a.card, 0, 105);
    if (!hand.includes(card)) throw new RuleError('illegal_move');
    if (a.type === 'throw') {
      if (s.taken !== null) throw new RuleError('use_taken');
      return step(throwCard(s, actor, card, ctx), ctx, 'THROWN');
    }
    if (a.type !== 'add' && a.type !== 'swap') throw new RuleError('invalid_action');
    if (!s.opened.includes(actor)) throw new RuleError('not_opened');
    const target = s.melds.find((m) => m.id === int(a.meld, 0, 200));
    if (!target) throw new RuleError('invalid_action');
    const put = (meld: Meld) => s.melds.map((m) => (m.id === target.id ? { ...m, meld } : m));
    if (a.type === 'add') {
      if (hand.length < 2) throw new RuleError('illegal_move');
      const meld = extend(target.meld, card);
      if (!meld) throw new RuleError('not_a_meld');
      return step(log(used({ ...s, hands: { ...s.hands, [actor]: without(hand, [card]) }, melds: put(meld) }, [card]), { kind: 'add', by: actor, card, melds: [target.id] }), ctx, 'ADDED', true);
    }
    const out = swapJoker(target.meld, card);
    if (!out) throw new RuleError('not_a_meld');
    return step(log(used({ ...s, hands: { ...s.hands, [actor]: [...without(hand, [card]), out.joker] }, melds: put(out.meld) }, [card]), { kind: 'swap', by: actor, card, melds: [target.id] }), ctx, 'SWAPPED', true);
  },

  timeout(s, ctx) {
    if (s.phase === 'break') return step(begin(s, ctx), ctx, 'NEXT_ROUND');
    const idle = s.idle + 1;
    if (idle > IDLE_TURNS * there(s).length) return step({ ...s, idle, phase: 'done' }, ctx, 'ABANDONED');
    // A sleeping player draws and throws the least useful card.
    let n = s.taken !== null ? giveBack(s, s.turn) : s;
    if (n.phase === 'draw') n = draw(n, n.turn);
    n = throwCard(n, n.turn, worst(n.hands[n.turn]!, n.melds.map((m) => m.meld), 'medium'), ctx);
    const out = step(n, ctx, 'TURN_TIMEOUT');
    return { ...out, state: { ...out.state, idle }, slept: s.turn };
  },

  leave(s, actor, ctx) {
    const gone = [...s.gone, actor];
    const left = s.seats.filter((p) => !gone.includes(p));
    if (left.length < 2) {
      const last = left[0] ?? actor;
      return step({ ...s, gone, phase: 'done', points: { ...s.points, [last]: Math.min(s.points[last]!, Math.min(...Object.values(s.points)) - 1) } }, ctx, 'PLAYER_OUT');
    }
    if (s.phase === 'break') return left.every((p) => s.ready.includes(p)) ? step(begin({ ...s, gone }, ctx), ctx, 'PLAYER_OUT') : step({ ...s, gone }, ctx, 'PLAYER_OUT', true);
    // The cards go under the stock.
    let n: State = { ...s, gone, stock: [...s.stock, ...shuffled(s.hands[actor]!, ctx.rand)], hands: { ...s.hands, [actor]: [] } };
    if (s.turn !== actor) return step(n, ctx, 'PLAYER_OUT', true);
    n = { ...n, turn: next(n, actor), phase: 'draw', taken: null };
    return step(n, ctx, 'PLAYER_OUT');
  },

  view(s, viewer): View {
    const { hands, stock, idle: _i, deadline: _d, thrown, ...open } = s;
    const mine = viewer ? (hands[viewer] ?? []) : [];
    const top = thrown.at(-1);
    return {
      ...open, mine, counts: Object.fromEntries(s.seats.map((p) => [p, hands[p]!.length])), stock: stock.length, thrown,
      canTake: s.phase === 'draw' && viewer === s.turn && top !== undefined && usable(mine, top, s.opened.includes(viewer), s.melds),
    };
  },

  think: (raw, me, _level, rand) => { const v = raw as View; return v.turn !== me ? 900 : (v.phase === 'draw' ? 1100 : 900) + rand() * 700; },
  bot: (raw, me, level, rand): RefAction | null => decide(raw as View, me, level, rand),
};
