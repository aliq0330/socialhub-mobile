import { PACK, power, suitOf } from '../../../kit/cards/cards.ts';
import { RuleError, int, shuffled } from '../../../referee/types.ts';
import type { BotLevel, RefAction, RefereeContext, RefereeGame, Settings, Step } from '../../../referee/types.ts';

/**
 * Batak for four: 13 cards each, the highest bid names the trump suit. Follow suit and go higher when you can; without the suit you must
 * trump. The bidder who makes the bid scores the tricks taken, else loses the bid. Of the others, whoever takes no trick at all loses the
 * bid as well. Empty chairs are played by the computer (`cpu:1`..), so two friends can play too.
 */
export const BREAK_MS = 14_000;
export const IDLE_TURNS = 5;
export const TRICKS = 13;

export interface BatakEvent {
  seq: number;
  kind: 'deal' | 'bid' | 'trump' | 'card' | 'trick' | 'hand';
  by: string;
  card?: number;
  /** Bid (0 = pass) or trump suit. */
  value?: number;
}

export interface HandResult { made: boolean; bid: number; by: string; gains: number[]; tricks: number[] }

export interface State {
  /** Who really plays (the room), and the four chairs in turn order. */
  players: string[];
  seats: string[];
  sides: string[][];
  hands: Record<string, number[]>;
  phase: 'bid' | 'trump' | 'play' | 'break' | 'done';
  turn: string;
  starter: number;
  bids: Record<string, number>;
  high: { by: string; value: number } | null;
  trump: number | null;
  fixed: boolean;
  /** Trumps may be led: one has been played. */
  broken: boolean;
  trick: { by: string; card: number }[];
  last: { by: string; card: number }[];
  tricks: Record<string, number>;
  played: number[];
  points: number[];
  hand: number;
  rounds: number;
  seconds: number;
  result: HandResult | null;
  history: { bid: number; by: string; gains: number[] }[];
  ready: string[];
  gone: string[];
  /** End of the running pause, ms: "ready" does not move it. */
  pause?: number | null;
  idle: number;
  log: BatakEvent[];
  seq: number;
}

export type View = Omit<State, 'hands' | 'idle'> & { mine: number[]; counts: Record<string, number>; legal: number[]; least: number };

export const isCpu = (id: string): boolean => id.startsWith('cpu:');
const away = (s: Pick<State, 'gone'>, id: string): boolean => isCpu(id) || s.gone.includes(id);
export const sideOf = (s: { sides: string[][] }, p: string): number => s.sides.findIndex((x) => x.includes(p));
const next = (s: Pick<State, 'seats'>, p: string): string => s.seats[(s.seats.indexOf(p) + 1) % 4]!;
const log = (s: State, e: Omit<BatakEvent, 'seq'>): State => ({ ...s, seq: s.seq + 1, log: [...s.log, { ...e, seq: s.seq + 1 }].slice(-16) });
export const leastBid = (s: { sides: string[][] }): number => (s.sides.length === 2 ? 7 : 4);

/** The card that takes the trick so far. */
export function leading(trick: readonly { by: string; card: number }[], trump: number | null): { by: string; card: number } | null {
  let best = trick[0] ?? null;
  for (const x of trick) {
    if (!best) break;
    if (suitOf(x.card) === suitOf(best.card) ? power(x.card) > power(best.card) : suitOf(x.card) === trump) best = x;
  }
  return best;
}

export function legalCards(hand: readonly number[], trick: readonly { by: string; card: number }[], trump: number | null, broken: boolean): number[] {
  if (trick.length === 0) {
    const other = hand.filter((c) => suitOf(c) !== trump);
    return broken || other.length === 0 ? [...hand] : other;
  }
  const led = suitOf(trick[0]!.card);
  const best = leading(trick, trump)!.card;
  const follow = hand.filter((c) => suitOf(c) === led);
  if (follow.length > 0) {
    // A trick that is already trumped cannot be won with the suit: any card of it will do.
    if (suitOf(best) !== led) return follow;
    const higher = follow.filter((c) => power(c) > power(best));
    return higher.length > 0 ? higher : follow;
  }
  const trumps = hand.filter((c) => suitOf(c) === trump);
  if (trumps.length === 0) return [...hand];
  const higher = suitOf(best) === trump ? trumps.filter((c) => power(c) > power(best)) : trumps;
  return higher.length > 0 ? higher : trumps;
}

function step(now: State, ctx: RefereeContext, event: string): Step<State> {
  const s: State = { ...now, pause: now.phase === 'break' ? (now.pause ?? ctx.now + BREAK_MS) : null };
  const over = s.phase === 'done';
  // Partners win together; everybody for themselves keeps the rule of the best score.
  const top = Math.max(...s.points);
  const best = s.sides.filter((_, i) => s.points[i] === top);
  const winners = over && s.sides.some((x) => x.length > 1) && best.length === 1 ? best[0] : undefined;
  const pause = s.trick.length === 0 && s.phase === 'play' ? 1500 : 0;
  return {
    state: s, phase: s.phase, round: s.hand, scores: Object.fromEntries(s.players.map((p) => [p, s.points[sideOf(s, p)]!])), winners, event, done: over,
    deadline: over ? null : s.phase === 'break' ? s.pause! : ctx.now + (away(s, s.turn) ? 1100 + pause : s.seconds * 1000 + pause),
  };
}

function begin(s: State, ctx: RefereeContext): State {
  const pack = shuffled(PACK, ctx.rand);
  const hands = Object.fromEntries(s.seats.map((p, i) => [p, pack.slice(i * 13, i * 13 + 13)]));
  const first = s.seats[s.starter]!;
  return log({ ...s, hands, phase: 'bid', turn: first, bids: {}, high: null, trump: s.fixed ? 0 : null, broken: false, trick: [], last: [], tricks: Object.fromEntries(s.seats.map((p) => [p, 0])), played: [], hand: s.hand + 1, result: null, ready: [] }, { kind: 'deal', by: first });
}

function settle(s: State): State {
  // Everybody passed: the first chair has to play the lowest bid.
  const high = s.high ?? { by: s.seats[s.starter]!, value: leastBid(s) };
  return { ...s, high, turn: high.by, phase: s.fixed ? 'play' : 'trump' };
}

function bid(s: State, value: number): State {
  let n = log({ ...s, bids: { ...s.bids, [s.turn]: value }, high: value > 0 ? { by: s.turn, value } : s.high }, { kind: 'bid', by: s.turn, value });
  if (value === TRICKS) return settle(n);
  let p = next(n, n.turn);
  for (let i = 0; i < 4 && n.bids[p] === 0; i += 1) p = next(n, p);
  const open = n.seats.filter((x) => n.bids[x] !== 0);
  if (open.length === 0 || (open.length === 1 && n.high?.by === open[0])) return settle(n);
  n = { ...n, turn: p };
  return n;
}

function finishHand(s: State): State {
  const { by, value } = s.high!;
  const tricks = s.sides.map((x) => x.reduce((a, p) => a + s.tricks[p]!, 0));
  const mine = sideOf(s, by);
  const made = tricks[mine]! >= value;
  const gains = tricks.map((n, i) => (i === mine ? (made ? n : -value) : n === 0 ? -value : n));
  const points = s.points.map((p, i) => p + gains[i]!);
  return log({
    ...s, points, result: { made, bid: value, by, gains, tricks }, history: [...s.history, { bid: value, by, gains }], phase: s.hand >= s.rounds ? 'done' : 'break', starter: (s.starter + 1) % 4,
  }, { kind: 'hand', by, value: made ? 1 : 0 });
}

function play(s: State, c: number): State {
  const by = s.turn;
  const trick = [...s.trick, { by, card: c }];
  let n: State = log({ ...s, trick, hands: { ...s.hands, [by]: s.hands[by]!.filter((x) => x !== c) }, played: [...s.played, c], broken: s.broken || suitOf(c) === s.trump, turn: next(s, by) }, { kind: 'card', by, card: c });
  if (trick.length < 4) return n;
  const winner = leading(trick, s.trump)!.by;
  n = log({ ...n, trick: [], last: trick, turn: winner, tricks: { ...n.tricks, [winner]: n.tricks[winner]! + 1 } }, { kind: 'trick', by: winner });
  return n.hands[winner]!.length === 0 ? finishHand(n) : n;
}

/** Tricks a hand should take with this trump suit. */
export function strength(hand: readonly number[], trump: number): number {
  let n = 0;
  for (let s = 0; s < 4; s += 1) {
    const cards = hand.filter((c) => suitOf(c) === s).map(power).sort((a, b) => b - a);
    if (s === trump) {
      cards.forEach((p, i) => { n += p === 13 ? 1 : p === 12 ? 0.92 : p === 11 ? 0.75 : p === 10 ? 0.55 : i >= 3 ? 0.9 : 0.25; });
      continue;
    }
    if (cards[0] === 13) n += 0.92;
    if (cards.includes(12)) n += cards.length > 1 ? (cards[0] === 13 ? 0.82 : 0.6) : 0.2;
    if (cards.includes(11) && cards.length > 2) n += 0.25;
    const t = hand.filter((c) => suitOf(c) === trump).length;
    if (cards.length === 0 && t > 2) n += 1;
    else if (cards.length === 1 && t > 2) n += 0.45;
  }
  return n;
}

const bestTrump = (hand: readonly number[], fixed: boolean): { suit: number; n: number } =>
  (fixed ? [0] : [0, 1, 2, 3]).map((suit) => ({ suit, n: strength(hand, suit) })).sort((a, b) => b.n - a.n)[0]!;

function pickCard(v: View, me: string, level: BotLevel, rand: () => number): number {
  const { legal, trick, trump } = v;
  if (legal.length === 1) return legal[0]!;
  if (level === 'easy' && rand() < 0.4) return legal[Math.floor(rand() * legal.length)]!;
  const low = [...legal].sort((a, b) => (suitOf(a) === trump ? 20 : 0) + power(a) - ((suitOf(b) === trump ? 20 : 0) + power(b)));
  const out = (c: number) => !v.played.includes(c) && !v.mine.includes(c);
  /** Nothing higher of its suit is still in another hand. */
  const boss = (c: number) => PACK.every((x) => suitOf(x) !== suitOf(c) || power(x) <= power(c) || !out(x));
  const trumpsOut = PACK.filter((x) => suitOf(x) === trump && out(x)).length;
  if (trick.length === 0) {
    const sure = legal.filter(boss);
    const plain = sure.filter((c) => suitOf(c) !== trump);
    // Draw the trumps first when I hold the best of them, then cash the sure cards.
    const draw = sure.filter((c) => suitOf(c) === trump);
    if (draw.length > 0 && trumpsOut > 0 && v.high?.by === me) return draw[0]!;
    if (plain.length > 0 && (level !== 'hard' || trumpsOut === 0 || v.played.filter((c) => suitOf(c) === suitOf(plain[0]!)).length < 5)) return plain[0]!;
    const short = [...low].sort((a, b) => v.mine.filter((c) => suitOf(c) === suitOf(a)).length - v.mine.filter((c) => suitOf(c) === suitOf(b)).length || power(a) - power(b));
    return level === 'hard' && v.mine.some((c) => suitOf(c) === trump) && suitOf(short[0]!) !== trump ? short[0]! : low[0]!;
  }
  const best = leading(trick, trump)!;
  const mate = v.sides[sideOf(v, me)]!.includes(best.by) && best.by !== me;
  const wins = legal.filter((c) => leading([...trick, { by: me, card: c }], trump)!.by === me);
  if (wins.length === 0 || (mate && (trick.length === 3 || boss(best.card)))) return low[0]!;
  const cheap = [...wins].sort((a, b) => (suitOf(a) === trump ? 20 : 0) + power(a) - ((suitOf(b) === trump ? 20 : 0) + power(b)));
  if (trick.length === 3) return cheap[0]!;
  return cheap.find(boss) ?? (suitOf(cheap[0]!) === trump ? cheap[0]! : low[0]!);
}

export const batakEngine: RefereeGame<State> = {
  id: 'batak',

  init(players, settings: Settings, ctx) {
    const cpus = Array.from({ length: 4 - players.length }, (_, i) => `cpu:${i + 1}`);
    // Two friends sit across from each other: as a pair with two computers against them, or as rivals.
    const seats = players.length === 2 ? [players[0]!, cpus[0]!, players[1]!, cpus[1]!] : [...players, ...cpus];
    const pairs = settings.sides === 'pairs' && players.length > 2;
    const sides = pairs ? [[seats[0]!, seats[2]!], [seats[1]!, seats[3]!]] : seats.map((p) => [p]);
    const s: State = {
      players: [...players], seats, sides, hands: {}, phase: 'bid', turn: seats[0]!, starter: Math.floor(ctx.rand() * 4), bids: {}, high: null, trump: null, fixed: settings.trump === 'spades', broken: false,
      trick: [], last: [], tricks: {}, played: [], points: sides.map(() => 0), hand: 0, rounds: Number(settings.rounds) || 5, seconds: Number(settings.seconds) || 20, result: null, history: [], ready: [], gone: [], idle: 0, log: [], seq: 0,
    };
    return step(begin(s, ctx), ctx, 'DEALT');
  },

  act(old, actor, a, ctx) {
    const s: State = { ...old, idle: 0 };
    if (a.type === 'next') {
      if (s.phase !== 'break') throw new RuleError('wrong_phase');
      const ready = s.ready.includes(actor) ? s.ready : [...s.ready, actor];
      if (s.players.every((p) => ready.includes(p) || s.gone.includes(p))) return step(begin(s, ctx), ctx, 'NEXT_HAND');
      return step({ ...s, ready }, ctx, 'READY');
    }
    if (s.phase === 'break') throw new RuleError('wrong_phase');
    if (s.turn !== actor) throw new RuleError('not_your_turn');
    if (a.type === 'bid') {
      if (s.phase !== 'bid') throw new RuleError('wrong_phase');
      const value = int(a.value, 0, TRICKS);
      if (value !== 0 && value < Math.max(leastBid(s), (s.high?.value ?? 0) + 1)) throw new RuleError('illegal_move');
      return step(bid(s, value), ctx, 'BID');
    }
    if (a.type === 'trump') {
      if (s.phase !== 'trump') throw new RuleError('wrong_phase');
      const suit = int(a.suit, 0, 3);
      return step(log({ ...s, trump: suit, phase: 'play' }, { kind: 'trump', by: actor, value: suit }), ctx, 'TRUMP');
    }
    if (a.type !== 'card') throw new RuleError('invalid_action');
    if (s.phase !== 'play') throw new RuleError('wrong_phase');
    const c = int(a.card, 0, 51);
    if (!legalCards(s.hands[actor]!, s.trick, s.trump, s.broken).includes(c)) throw new RuleError('illegal_move');
    return step(play(s, c), ctx, 'CARD_PLAYED');
  },

  timeout(s, ctx) {
    if (s.phase === 'break') return step(begin(s, ctx), ctx, 'NEXT_HAND');
    const computer = away(s, s.turn);
    const idle = s.idle + (computer ? 0 : 1);
    if (idle > IDLE_TURNS * s.players.length) return step({ ...s, idle, phase: 'done' }, ctx, 'ABANDONED');
    const actor = s.turn;
    // A sleeping player passes; a computer's chair plays on.
    const action = !computer && s.phase === 'bid' ? { type: 'bid', value: 0 } : batakEngine.bot!(batakEngine.view(s, actor), actor, 'medium', ctx.rand)!;
    const out = batakEngine.act(s, actor, action, ctx);
    return { ...out, state: { ...out.state, idle }, event: computer ? out.event : 'TURN_TIMEOUT', ...(computer ? {} : { slept: actor }) };
  },

  leave(s, actor, ctx) {
    const gone = [...s.gone, actor];
    const left = s.players.filter((p) => !gone.includes(p));
    if (left.length > 1) return step({ ...s, gone }, ctx, 'PLAYER_OUT');
    const side = sideOf(s, left[0] ?? actor);
    const top = Math.max(...s.points);
    return step({ ...s, gone, phase: 'done', points: s.points.map((p, i) => (i === side ? Math.max(p, top + 1) : p)) }, ctx, 'PLAYER_OUT');
  },

  view(s, viewer): View {
    const { hands, idle: _, ...open } = s;
    const mine = viewer ? (hands[viewer] ?? []) : [];
    return { ...open, mine, counts: Object.fromEntries(s.seats.map((p) => [p, hands[p]!.length])), least: Math.max(leastBid(s), (s.high?.value ?? 0) + 1), legal: s.phase === 'play' && viewer === s.turn ? legalCards(mine, s.trick, s.trump, s.broken) : [] };
  },

  think: (raw, _me, _level, rand) => ((raw as View).trick.length === 0 && (raw as View).phase === 'play' ? 1900 : 750) + rand() * 500,

  bot(raw, me, level, rand): RefAction | null {
    const v = raw as View;
    if (v.phase === 'break') return v.ready.includes(me) || isCpu(me) ? null : { type: 'next' };
    if (v.phase === 'done' || v.turn !== me) return null;
    if (v.phase === 'bid') {
      const n = bestTrump(v.mine, v.fixed).n + (v.sides.length === 2 ? 2.6 : 0) + (rand() - 0.5) * (level === 'easy' ? 3 : 0.8);
      const value = Math.floor(n + 0.25);
      return { type: 'bid', value: value >= v.least ? v.least : 0 };
    }
    if (v.phase === 'trump') return { type: 'trump', suit: bestTrump(v.mine, false).suit };
    return { type: 'card', card: pickCard(v, me, level, rand) };
  },
};
