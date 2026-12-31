import { RuleError, int, shuffled } from '../../../referee/types.ts';
import type { BotLevel, RefAction, RefereeContext, RefereeGame, Settings, Step } from '../../../referee/types.ts';

import { CARDS, GUST, HAIL, HURRICANE, WHIRL, colorOf, debtOf, inOrder, isWild, valueOf, worth } from './cards.ts';

/**
 * Renk Fırtınası: put a card of the same colour or the same sign on the pile, or a storm that chooses the colour. Whoever is left with one card
 * says "TEK!" (last one!), or may be caught. Whoever empties the hand takes the points of what the others still hold. Hands are secret: the referee shows each player only
 * their own.
 */
export const HAND = 7;
export const BREAK_MS = 12_000;
/** After this many turns in a row that ran out of time the table is asleep. */
const ASLEEP = 3;
export const CAUGHT = 2;
/** For the least points left in the hand: second and third of a round (with three, four or more players). */
export const PLACES: readonly number[] = [20, 10];

export interface StormEvent {
  seq: number;
  kind: 'deal' | 'card' | 'draw' | 'skip' | 'last' | 'caught' | 'round' | 'shuffle';
  by: string;
  card?: number;
  /** Colour in play after the card. */
  color?: number;
  /** How many cards were drawn; `why` they had to be. */
  count?: number;
  why?: 'debt' | 'turn' | 'caught';
  dir?: 1 | -1;
}
export interface Tally { left: Record<string, number>; gain: Record<string, number> }
export interface State {
  players: string[];
  rounds: number;
  round: number;
  seconds: number;
  stack: boolean;
  until: boolean;
  hands: Record<string, number[]>;
  deck: number[];
  pile: number[];
  color: number;
  dir: 1 | -1;
  turn: string;
  phase: 'play' | 'break' | 'done';
  /** Cards the one whose turn it is must draw, unless they pass it on. */
  debt: number;
  /** The card just drawn, which may still be played. */
  drawn: number | null;
  /** Said "TEK!" already. */
  called: string[];
  /** Has one card and forgot to say it: may be caught until the next move. */
  open: string | null;
  points: Record<string, number>;
  tally: Tally | null;
  winner: string | null;
  ready: string[];
  gone: string[];
  idle: number;
  /** Let their last turn run out: they get a short clock until they answer again. */
  slow?: string[];
  /** When the turn (or the pause) ends. */
  due: number;
  log: StormEvent[];
  seq: number;
}
export interface View extends Omit<State, 'hands' | 'deck' | 'drawn'> {
  mine: number[];
  counts: Record<string, number>;
  stock: number;
  /** Only for the one who drew it. */
  drawn: number | null;
  /** Everybody's cards, at the end of a round. */
  shown: Record<string, number[]> | null;
}

const log = (s: State, e: Omit<StormEvent, 'seq'>): State => ({ ...s, seq: s.seq + 1, log: [...s.log, { ...e, seq: s.seq + 1 }].slice(-32) });
const here = (s: Pick<State, 'players' | 'gone'>): string[] => s.players.filter((p) => !s.gone.includes(p));

/** May this card go on the pile now? */
export function fits(card: number, top: number, color: number, debt: number, stack: boolean): boolean {
  // Against hail only more hail helps (when the table allows it): +2 on +2, +4 on both.
  if (debt > 0) return stack && debtOf(card) > 0 && (valueOf(card) === HURRICANE || valueOf(top) === HAIL);
  return isWild(card) || colorOf(card) === color || (!isWild(top) && valueOf(card) === valueOf(top));
}

/** The seat after `from`, over those who left. */
export function after(s: Pick<State, 'players' | 'gone' | 'dir'>, from: string, steps = 1): string {
  const n = s.players.length;
  let i = s.players.indexOf(from);
  for (let k = 0; k < steps; k += 1) do i = (i + s.dir + n) % n; while (s.gone.includes(s.players[i]!));
  return s.players[i]!;
}

/** The clock goes on as it was. */
const same = (s: State, event: string): Step<State> => ({ state: s, phase: s.phase, round: s.round, scores: { ...s.points }, event, done: s.phase === 'done', deadline: s.phase === 'done' ? null : s.due });

function step(s: State, ctx: RefereeContext, event: string): Step<State> {
  // Someone who does not answer keeps the others waiting only a little.
  const ms = s.phase === 'break' ? BREAK_MS : (s.slow ?? []).includes(s.turn) ? Math.min(s.seconds, 10) * 1000 : s.seconds * 1000;
  return same({ ...s, due: ctx.now + ms }, event);
}

function take(s: State, who: string, n: number, ctx: RefereeContext): { state: State; cards: number[] } {
  let { deck, pile } = s;
  let next = s;
  const cards: number[] = [];
  for (let i = 0; i < n; i += 1) {
    if (deck.length === 0) {
      if (pile.length < 2) break;
      deck = shuffled(pile.slice(0, -1), ctx.rand);
      pile = pile.slice(-1);
      next = log(next, { kind: 'shuffle', by: who });
    }
    cards.push(deck[0]!);
    deck = deck.slice(1);
  }
  return { cards, state: { ...next, deck, pile, hands: { ...next.hands, [who]: [...next.hands[who]!, ...cards] }, called: cards.length ? next.called.filter((p) => p !== who) : next.called } };
}

function deal(s: State, round: number, ctx: RefereeContext): State {
  const deck = shuffled(Array.from({ length: CARDS }, (_, i) => i), ctx.rand);
  const hands: Record<string, number[]> = {};
  for (const p of s.players) hands[p] = s.gone.includes(p) ? [] : deck.splice(0, HAND);
  // The first card is a plain number, so nobody starts under hail.
  const first = deck.findIndex((c) => valueOf(c) < 10);
  const [top] = deck.splice(first, 1);
  const live = here(s);
  const starter = live[(round - 1) % live.length]!;
  return log({ ...s, round, hands, deck, pile: [top!], color: colorOf(top!), dir: 1, turn: starter, phase: 'play', debt: 0, drawn: null, called: [], open: null, tally: null, winner: null, ready: [], idle: 0 }, { kind: 'deal', by: starter, card: top!, color: colorOf(top!) });
}

/** Somebody has no card left: count what the others hold. */
function finish(s: State, winner: string): State {
  const left = Object.fromEntries(s.players.map((p) => [p, s.hands[p]!.reduce((a, c) => a + worth(c), 0)]));
  const gain: Record<string, number> = Object.fromEntries(s.players.map((p) => [p, 0]));
  gain[winner] = Object.values(left).reduce((a, x) => a + x, 0);
  const rest = here(s).filter((p) => p !== winner).sort((a, b) => left[a]! - left[b]!);
  rest.forEach((p) => { const place = rest.filter((q) => left[q]! < left[p]!).length; if (place < rest.length - 1) gain[p] = PLACES[place] ?? 0; });
  const points = Object.fromEntries(s.players.map((p) => [p, s.points[p]! + gain[p]!]));
  return log({ ...s, points, tally: { left, gain }, winner, phase: s.round >= s.rounds ? 'done' : 'break', debt: 0, drawn: null, open: null }, { kind: 'round', by: winner });
}

const pass = (s: State): State => ({ ...s, turn: after(s, s.turn), drawn: null, open: null });

function play(s: State, card: number, color: number, called: boolean, ctx: RefereeContext): State {
  const me = s.turn;
  const hand = s.hands[me]!.filter((c) => c !== card);
  const v = valueOf(card);
  const said = called && hand.length === 1;
  let n: State = { ...s, hands: { ...s.hands, [me]: hand }, pile: [...s.pile, card], color: isWild(card) ? color : colorOf(card), drawn: null, open: null, debt: s.debt + debtOf(card), dir: v === WHIRL ? (s.dir === 1 ? -1 : 1) : s.dir, idle: 0 };
  n = log(n, { kind: 'card', by: me, card, color: n.color, dir: n.dir });
  if (said && !n.called.includes(me)) n = log({ ...n, called: [...n.called, me] }, { kind: 'last', by: me });
  if (hand.length === 0) {
    // A last +2 or +4 still falls on the next one.
    if (n.debt > 0) { const to = after(n, me); const got = take(n, to, n.debt, ctx); n = log(got.state, { kind: 'draw', by: to, count: got.cards.length, why: 'debt' }); }
    return finish(n, me);
  }
  if (hand.length === 1 && !n.called.includes(me)) n = { ...n, open: me };
  const two = here(n).length === 2;
  const skip = v === GUST || (v === WHIRL && two);
  if (skip) n = log(n, { kind: 'skip', by: after(n, me) });
  return { ...n, turn: after(n, me, skip ? 2 : 1) };
}

/** Draws for a turn: all of the debt, or one card (or until one fits). Returns the state with the turn moved on unless the card may be played. */
function draw(s: State, ctx: RefereeContext, mayPlay: boolean): State {
  const me = s.turn;
  if (s.debt > 0) {
    const got = take(s, me, s.debt, ctx);
    return pass(log({ ...got.state, debt: 0 }, { kind: 'draw', by: me, count: got.cards.length, why: 'debt' }));
  }
  let n = s;
  let count = 0;
  let last: number | null = null;
  do {
    const got = take(n, me, 1, ctx);
    n = got.state;
    if (got.cards.length === 0) { last = null; break; }
    count += 1;
    last = got.cards[0]!;
  } while (s.until && count < 12 && !fits(last, n.pile.at(-1)!, n.color, 0, n.stack));
  n = log(n, { kind: 'draw', by: me, count, why: 'turn' });
  return mayPlay && last !== null && fits(last, n.pile.at(-1)!, n.color, 0, n.stack) ? { ...n, drawn: last, open: null } : pass(n);
}

export const colorstormEngine: RefereeGame<State> = {
  id: 'colorstorm',

  init(players, settings: Settings, ctx) {
    const s: State = {
      players: shuffled(players, ctx.rand), rounds: [1, 3, 5].includes(Number(settings.rounds)) ? Number(settings.rounds) : 3, round: 0, seconds: Number(settings.seconds) || 25, stack: settings.stack !== 'off', until: settings.draw === 'until',
      hands: {}, deck: [], pile: [], color: 0, dir: 1, turn: players[0]!, phase: 'play', debt: 0, drawn: null, called: [], open: null, points: Object.fromEntries(players.map((p) => [p, 0])), tally: null, winner: null, ready: [], gone: [], idle: 0, due: ctx.now, log: [], seq: 0,
    };
    return step(deal(s, 1, ctx), ctx, 'DEAL');
  },

  act(s, actor, a, ctx) {
    if (!s.players.includes(actor) || s.gone.includes(actor)) throw new RuleError('wrong_phase');
    if (a.type === 'next') {
      if (s.phase !== 'break') throw new RuleError('wrong_phase');
      if (s.ready.includes(actor)) throw new RuleError('duplicate');
      const ready = [...s.ready, actor];
      if (here(s).every((p) => ready.includes(p))) return step(deal(s, s.round + 1, ctx), ctx, 'DEAL');
      return same({ ...s, ready }, 'READY');
    }
    if (s.phase !== 'play') throw new RuleError('wrong_phase');
    // Calls are for everybody and do not touch the clock of the one who thinks.
    if (a.type === 'last') {
      if (s.called.includes(actor)) throw new RuleError('duplicate');
      if (s.hands[actor]!.length !== 1) throw new RuleError('wrong_phase');
      return same(log({ ...s, called: [...s.called, actor], open: s.open === actor ? null : s.open }, { kind: 'last', by: actor }), 'LAST');
    }
    if (a.type === 'catch') {
      const who = s.open;
      if (who === null) throw new RuleError('too_late');
      if (who === actor) throw new RuleError('wrong_phase');
      const got = take({ ...s, open: null }, who, CAUGHT, ctx);
      return same(log(log(got.state, { kind: 'caught', by: actor }), { kind: 'draw', by: who, count: got.cards.length, why: 'caught' }), 'CAUGHT');
    }
    if (s.turn !== actor) throw new RuleError('not_your_turn');
    s = { ...s, idle: 0, slow: (s.slow ?? []).filter((p) => p !== actor) };
    if (a.type === 'card') {
      const card = int(a.card, 0, CARDS - 1);
      if (!s.hands[actor]!.includes(card)) throw new RuleError('invalid_action');
      if (s.drawn !== null && card !== s.drawn) throw new RuleError('illegal_move');
      if (!fits(card, s.pile.at(-1)!, s.color, s.debt, s.stack)) throw new RuleError('illegal_move');
      const n = play(s, card, isWild(card) ? int(a.color, 0, 3) : 0, a.last === true, ctx);
      return step(n, ctx, n.phase === 'play' ? 'CARD' : 'ROUND');
    }
    if (a.type === 'draw') {
      if (s.drawn !== null) throw new RuleError('duplicate');
      return step(draw(s, ctx, true), ctx, 'DRAW');
    }
    if (a.type === 'pass') {
      if (s.drawn === null) throw new RuleError('illegal_move');
      return step(pass(s), ctx, 'PASS');
    }
    throw new RuleError('invalid_action');
  },

  timeout(s, ctx) {
    if (s.phase === 'break') return step(deal(s, s.round + 1, ctx), ctx, 'DEAL');
    const idle = s.idle + 1;
    if (idle >= ASLEEP * here(s).length) return step({ ...s, phase: 'done' }, ctx, 'ABANDONED');
    return { ...step({ ...(s.drawn !== null ? pass(s) : draw(s, ctx, false)), idle, slow: [...(s.slow ?? []).filter((p) => p !== s.turn), s.turn] }, ctx, 'TIME'), slept: s.turn };
  },

  leave(s, actor, ctx) {
    const mine = s.hands[actor] ?? [];
    let n: State = { ...s, gone: [...s.gone, actor], open: s.open === actor ? null : s.open };
    if (here(n).length < 2) {
      const last = here(n)[0];
      const top = Math.max(...Object.values(s.points));
      return step({ ...n, points: last ? { ...n.points, [last]: Math.max(n.points[last]!, top + (n.points[last]! < top || top === 0 ? 1 : 0)) } : n.points, phase: 'done' }, ctx, 'PLAYER_OUT');
    }
    if (n.phase === 'break') return here(n).every((p) => n.ready.includes(p)) ? step(deal(n, n.round + 1, ctx), ctx, 'DEAL') : same(n, 'PLAYER_OUT');
    // Their cards go under the deck; what they had to draw is forgotten.
    const turned = n.turn === actor;
    n = { ...n, deck: [...n.deck, ...shuffled(mine, ctx.rand)], hands: { ...n.hands, [actor]: [] }, ...(turned ? { turn: after(n, actor), debt: 0, drawn: null } : {}) };
    return turned ? step(n, ctx, 'PLAYER_OUT') : same(n, 'PLAYER_OUT');
  },

  view({ hands, deck, drawn, ...s }, viewer): View {
    return {
      ...s, mine: viewer && hands[viewer] ? [...hands[viewer]].sort(inOrder) : [], counts: Object.fromEntries(s.players.map((p) => [p, hands[p]!.length])), stock: deck.length,
      drawn: viewer !== null && viewer === s.turn ? drawn : null, shown: s.phase === 'play' ? null : hands,
    };
  },

  think(raw, me, level, rand) {
    const v = raw as View;
    if (v.phase === 'break') return 1200 + rand() * 1500;
    const base = level === 'easy' ? 1900 : level === 'medium' ? 1500 : 1200;
    // To catch somebody one must be quick, and a person needs the time to say it first.
    if (v.open !== null && v.open !== me && v.turn !== me) return 1500 + rand() * 1800;
    return base + rand() * 1200;
  },

  bot(raw, me, level, rand): RefAction | null {
    const v = raw as View;
    if (v.gone.includes(me) || !v.players.includes(me)) return null;
    if (v.phase === 'break') return v.ready.includes(me) ? null : { type: 'next' };
    if (v.phase !== 'play') return null;
    if (v.open !== null && v.open !== me && rand() < (level === 'easy' ? 0.12 : level === 'medium' ? 0.35 : 0.7)) return { type: 'catch' };
    if (v.open === me && rand() < 0.5) return { type: 'last' };
    if (v.turn !== me) return null;
    const top = v.pile.at(-1)!;
    const can = (v.drawn !== null ? [v.drawn] : v.mine).filter((c) => fits(c, top, v.color, v.debt, v.stack));
    if (can.length === 0) return v.drawn !== null ? { type: 'pass' } : { type: 'draw' };
    const card = choose(v, me, can, level, rand);
    const last = v.mine.length === 2 && rand() > (level === 'easy' ? 0.4 : level === 'medium' ? 0.15 : 0.03);
    return { type: 'card', card, ...(isWild(card) ? { color: bestColor(v.mine.filter((c) => c !== card), level, rand) } : {}), last };
  },
};

/** The colour one has most of. */
function bestColor(hand: readonly number[], level: BotLevel, rand: () => number): number {
  if (level === 'easy' && rand() < 0.5) return Math.floor(rand() * 4);
  const n = [0, 0, 0, 0];
  for (const c of hand) if (!isWild(c)) n[colorOf(c)]! += 1 + worth(c) / 40;
  return n.indexOf(Math.max(...n));
}
function choose(v: View, me: string, can: readonly number[], level: BotLevel, rand: () => number): number {
  if (level === 'easy') return can[Math.floor(rand() * can.length)]!;
  const next = after(v, me);
  const danger = v.counts[next]! <= 2;
  const rate = (c: number): number => {
    const val = valueOf(c);
    const same = v.mine.filter((x) => x !== c && !isWild(x) && (isWild(c) || colorOf(x) === colorOf(c))).length;
    let r = worth(c) * 0.5 + same * (level === 'hard' ? 4 : 2) + rand() * (level === 'hard' ? 1 : 8);
    // Storms are kept for bad times, unless somebody is about to finish.
    if (isWild(c)) r -= v.mine.length > 2 && !danger ? 60 : 18;
    if (danger && level === 'hard' && (debtOf(c) > 0 || val === GUST || val === WHIRL)) r += 45;
    return r;
  };
  return can.map((c) => ({ c, r: rate(c) })).sort((a, b) => b.r - a.r)[0]!.c;
}
