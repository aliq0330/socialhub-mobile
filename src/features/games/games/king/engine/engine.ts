import { PACK, suitOf } from '../../../kit/cards/cards.ts';
import { oneOf } from '../../../referee/duel.ts';
import { RuleError, int, shuffled } from '../../../referee/types.ts';
import type { RefAction, RefereeContext, RefereeGame, Settings, Step } from '../../../referee/types.ts';

import { COSTLY, PENALTIES, PLANS, TRICKS, costly, isTrump, leading, legalCards, trickPoints, type Contract, type Penalty, type Plan, type Played } from './rules.ts';
import { chooseCard, chooseContract, type Seen } from './think.ts';

/**
 * King for four (docs/CARD-GAMES.md): everybody announces a few hands, penalties (do not take ...) and trumps (take all you can). Who has the
 * most points after the last hand wins. Empty chairs are played by the computer (`cpu:1` ..).
 */
export const BREAK_MS = 12_000;
export const IDLE_TURNS = 5;

export interface KingEvent {
  seq: number;
  kind: 'deal' | 'choose' | 'card' | 'trick' | 'hand';
  by: string;
  card?: number;
  contract?: Contract;
  /** Points of the trick. */
  points?: number;
}
export interface HandRow { by: string; contract: Contract; gains: number[] }

export interface State {
  players: string[];
  seats: string[];
  hands: Record<string, number[]>;
  phase: 'choose' | 'play' | 'break' | 'done';
  turn: string;
  /** Who announces this hand. */
  declarer: string;
  contract: Contract | null;
  /** A heart has been thrown away: hearts may be led. */
  broken: boolean;
  trick: Played[];
  last: Played[];
  /** Tricks and points of this hand, by seat id. */
  tricks: Record<string, number>;
  gains: Record<string, number>;
  played: number[];
  voids: Record<string, number[]>;
  points: Record<string, number>;
  hand: number;
  plan: Plan;
  seconds: number;
  history: HandRow[];
  ready: string[];
  gone: string[];
  idle: number;
  deadline: number;
  log: KingEvent[];
  seq: number;
}

export type View = Omit<State, 'hands' | 'idle' | 'deadline'> & { mine: number[]; counts: Record<string, number>; legal: number[]; open: Contract[]; hands: number };

export const isCpu = (id: string): boolean => id.startsWith('cpu:');
const away = (s: Pick<State, 'gone'>, id: string): boolean => isCpu(id) || s.gone.includes(id);
const next = (s: Pick<State, 'seats'>, p: string): string => s.seats[(s.seats.indexOf(p) + 1) % 4]!;
const log = (s: State, e: Omit<KingEvent, 'seq'>): State => ({ ...s, seq: s.seq + 1, log: [...s.log, { ...e, seq: s.seq + 1 }].slice(-16) });
export const handsOf = (plan: Plan): number => 4 * (PLANS[plan].penalties + PLANS[plan].trumps);

/** What the declarer may announce now. */
export function openContracts(s: Pick<State, 'history' | 'plan' | 'declarer'>): Contract[] {
  const plan = PLANS[s.plan];
  const own = s.history.filter((h) => h.by === s.declarer);
  const trumps = own.filter((h) => isTrump(h.contract)).length;
  const list: Contract[] = [];
  if (own.length - trumps < plan.penalties) list.push(...PENALTIES.filter((p) => s.history.filter((h) => h.contract === p).length < plan.same));
  if (trumps < plan.trumps) list.push(0, 1, 2, 3);
  return list;
}

/** `keep`: something small happened, the clock goes on as it was. */
function step(s: State, ctx: RefereeContext, event: string, keep = false): Step<State> {
  const over = s.phase === 'done';
  const pause = s.trick.length === 0 && s.phase === 'play' ? 1500 : 0;
  const deadline = keep ? s.deadline : ctx.now + (s.phase === 'break' ? BREAK_MS : away(s, s.turn) ? (s.phase === 'choose' ? 2200 : 1100) + pause : s.seconds * 1000 + pause);
  return { state: { ...s, deadline }, phase: s.phase, round: s.hand, scores: Object.fromEntries(s.players.map((p) => [p, s.points[p]!])), event, done: over, deadline: over ? null : deadline };
}

function begin(s: State, ctx: RefereeContext): State {
  const pack = shuffled(PACK, ctx.rand);
  const zero = Object.fromEntries(s.seats.map((p) => [p, 0]));
  const declarer = s.hand === 0 ? s.declarer : next(s, s.declarer);
  return log({
    ...s, hands: Object.fromEntries(s.seats.map((p, i) => [p, pack.slice(i * 13, i * 13 + 13)])), phase: 'choose', turn: declarer, declarer, contract: null, broken: false, trick: [], last: [],
    tricks: { ...zero }, gains: { ...zero }, played: [], voids: Object.fromEntries(s.seats.map((p) => [p, []])), hand: s.hand + 1, ready: [],
  }, { kind: 'deal', by: declarer });
}

function finish(s: State): State {
  const gains = s.seats.map((p) => s.gains[p]!);
  return log({
    ...s, points: Object.fromEntries(s.seats.map((p) => [p, s.points[p]! + s.gains[p]!])), history: [...s.history, { by: s.declarer, contract: s.contract!, gains }], phase: s.hand >= handsOf(s.plan) ? 'done' : 'break',
  }, { kind: 'hand', by: s.declarer, contract: s.contract! });
}

function play(s: State, c: number): State {
  const by = s.turn;
  const contract = s.contract!;
  const trick = [...s.trick, { by, card: c }];
  const led = suitOf(trick[0]!.card);
  const lacks = suitOf(c) !== led;
  let n: State = log({
    ...s, trick, hands: { ...s.hands, [by]: s.hands[by]!.filter((x) => x !== c) }, played: [...s.played, c], turn: next(s, by), broken: s.broken || (suitOf(c) === 1 && lacks),
    voids: lacks && !s.voids[by]!.includes(led) ? { ...s.voids, [by]: [...s.voids[by]!, led] } : s.voids,
  }, { kind: 'card', by, card: c });
  if (trick.length < 4) return n;
  const winner = leading(trick, contract)!.by;
  const count = Object.values(n.tricks).reduce((a, b) => a + b, 0) + 1;
  const points = trickPoints(contract, trick.map((x) => x.card), count);
  n = log({ ...n, trick: [], last: trick, turn: winner, tricks: { ...n.tricks, [winner]: n.tricks[winner]! + 1 }, gains: { ...n.gains, [winner]: n.gains[winner]! + points } }, { kind: 'trick', by: winner, points });
  // Nothing left that could cost anything: the hand is over.
  const spent = !isTrump(contract) && COSTLY[contract] > 0 && n.played.filter((x) => costly(contract, x)).length === COSTLY[contract];
  return count === TRICKS || spent ? finish(n) : n;
}

function readContract(raw: unknown): Contract {
  if (typeof raw === 'number') return int(raw, 0, 3) as Contract;
  const p = PENALTIES.find((x) => x === raw);
  if (!p) throw new RuleError('invalid_action');
  return p as Penalty;
}

export const kingEngine: RefereeGame<State> = {
  id: 'king',

  init(players, settings: Settings, ctx) {
    const cpus = Array.from({ length: 4 - players.length }, (_, i) => `cpu:${i + 1}`);
    const seats = players.length === 2 ? [players[0]!, cpus[0]!, players[1]!, cpus[1]!] : [...players, ...cpus];
    const zero = Object.fromEntries(seats.map((p) => [p, 0]));
    const s: State = {
      players: [...players], seats, hands: {}, phase: 'choose', turn: seats[0]!, declarer: seats[Math.floor(ctx.rand() * 4)]!, contract: null, broken: false, trick: [], last: [], tricks: {}, gains: {}, played: [], voids: {},
      points: zero, hand: 0, plan: oneOf(settings.hands, [2, 3, 5] as const, 2), seconds: Number(settings.seconds) || 20, history: [], ready: [], gone: [], idle: 0, deadline: 0, log: [], seq: 0,
    };
    return step(begin(s, ctx), ctx, 'DEALT');
  },

  act(old, actor, a, ctx) {
    const s: State = { ...old, idle: 0 };
    if (a.type === 'next') {
      if (s.phase !== 'break') throw new RuleError('wrong_phase');
      const ready = s.ready.includes(actor) ? s.ready : [...s.ready, actor];
      if (s.players.every((p) => ready.includes(p) || s.gone.includes(p))) return step(begin(s, ctx), ctx, 'NEXT_HAND');
      return step({ ...s, ready }, ctx, 'READY', true);
    }
    if (s.phase === 'break' || s.phase === 'done') throw new RuleError('wrong_phase');
    if (s.turn !== actor) throw new RuleError('not_your_turn');
    if (a.type === 'choose') {
      if (s.phase !== 'choose') throw new RuleError('wrong_phase');
      const contract = readContract(a.contract);
      if (!openContracts(s).includes(contract)) throw new RuleError('illegal_move');
      return step(log({ ...s, contract, phase: 'play' }, { kind: 'choose', by: actor, contract }), ctx, 'CHOSEN');
    }
    if (a.type !== 'card') throw new RuleError('invalid_action');
    if (s.phase !== 'play') throw new RuleError('wrong_phase');
    const c = int(a.card, 0, 51);
    if (!legalCards(s.hands[actor]!, s.trick, s.contract!, s.broken).includes(c)) throw new RuleError('illegal_move');
    return step(play(s, c), ctx, 'CARD_PLAYED');
  },

  timeout(s, ctx) {
    if (s.phase === 'break') return step(begin(s, ctx), ctx, 'NEXT_HAND');
    const computer = away(s, s.turn);
    const idle = s.idle + (computer ? 0 : 1);
    if (idle > IDLE_TURNS * s.players.length) return step({ ...s, idle, phase: 'done' }, ctx, 'ABANDONED');
    const actor = s.turn;
    const out = kingEngine.act(s, actor, kingEngine.bot!(kingEngine.view(s, actor), actor, 'medium', ctx.rand)!, ctx);
    return { ...out, state: { ...out.state, idle }, event: computer ? out.event : 'TURN_TIMEOUT', ...(computer ? {} : { slept: actor }) };
  },

  leave(s, actor, ctx) {
    const gone = [...s.gone, actor];
    const left = s.players.filter((p) => !gone.includes(p));
    if (left.length > 1) return step({ ...s, gone }, ctx, 'PLAYER_OUT');
    const last = left[0] ?? actor;
    const top = Math.max(...Object.values(s.points));
    return step({ ...s, gone, phase: 'done', points: { ...s.points, [last]: Math.max(s.points[last]!, top + 1) } }, ctx, 'PLAYER_OUT');
  },

  view(s, viewer): View {
    const { hands, idle: _i, deadline: _d, ...open } = s;
    const mine = viewer ? (hands[viewer] ?? []) : [];
    return {
      ...open, mine, counts: Object.fromEntries(s.seats.map((p) => [p, hands[p]!.length])), hands: handsOf(s.plan), open: s.phase === 'choose' ? openContracts(s) : [],
      legal: s.phase === 'play' && viewer === s.turn ? legalCards(mine, s.trick, s.contract!, s.broken) : [],
    };
  },

  think: (raw, _me, _level, rand) => { const v = raw as View; return (v.phase === 'choose' ? 1700 : v.trick.length === 0 ? 1900 : 750) + rand() * 500; },

  bot(raw, me, level, rand): RefAction | null {
    const v = raw as View;
    if (v.phase === 'break') return v.ready.includes(me) || isCpu(me) ? null : { type: 'next' };
    if (v.phase === 'done' || v.turn !== me) return null;
    const seen: Seen = { seats: v.seats, me, mine: v.mine, counts: v.counts, trick: v.trick, played: v.played, voids: v.voids, contract: v.contract, broken: v.broken, tricksPlayed: Object.values(v.tricks).reduce((a, b) => a + b, 0) };
    if (v.phase === 'choose') return { type: 'choose', contract: chooseContract(seen, v.open, level, rand) };
    return { type: 'card', card: chooseCard(seen, v.legal, level, rand) };
  },
};
