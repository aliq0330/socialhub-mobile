import { RuleError, die, int } from '../../../referee/types.ts';
import type { RefAction, RefereeContext, RefereeGame, Settings, Step } from '../../../referee/types.ts';

import { AIRPORT, CARDS, FESTIVAL, FIELDS, REGIONS, SIGHTS, START, STORM, TILES, TOP_LEVEL, baseRent, buildCost, priceOf, regionOf, regionTiles, sightRent, worthOf } from './board.ts';
import type { Card } from './board.ts';
import { lengthSince } from './pace.ts';
import { think } from './think.ts';

/**
 * Şehrin Sahibi: around Turkey with two dice. Buy cities, build them up to a landmark, collect rent, take cities over. Whoever is last with money,
 * owns two whole regions or all four sights has won; otherwise the richest after the agreed rounds. Pure rules, run by the referee
 * (docs/GAME-REFEREE.md, docs/ESTATE.md). Everything is public.
 */
export const CASH: Readonly<Record<string, number>> = { low: 900, normal: 1300, high: 2000 };
export const SALARY = 250;
export const STORM_TURNS = 2;
export const STORM_FEE = 100;
export const FLIGHT_FEE = 50;
export const REGIONS_TO_WIN = 2;
export const FESTIVAL_TIMES = 2;
export const REGION_TIMES = 2;
/** The bank buys for this share of what was paid; another player takes over for that one. */
export const SELL_SHARE = 0.6;
export const TAKE_SHARE = 1.5;
/** Rounds in a row nobody touched the board before an abandoned match ends. */
export const IDLE_ROUNDS = 3;
const LOG = 48;

export type EventKind =
  | 'roll' | 'move' | 'salary' | 'buy' | 'build' | 'rent' | 'guest' | 'take' | 'card' | 'gain' | 'present' | 'pay' | 'tax' | 'owe' | 'festival' | 'storm' | 'free' | 'stay' | 'sell' | 'bankrupt' | 'region' | 'last' | 'win';

export interface EstateEvent {
  seq: number;
  kind: EventKind;
  by: string;
  tile?: number;
  /** Dice, or where a move began and ended. */
  a?: number;
  b?: number;
  from?: number;
  /** How the pawn travels. */
  how?: 'walk' | 'back' | 'fly';
  amount?: number;
  level?: number;
  other?: string;
  card?: Card;
  why?: Won;
}
export type Won = 'last' | 'regions' | 'sights' | 'rich';
export type Phase = 'roll' | 'buy' | 'build' | 'take' | 'festival' | 'fly' | 'debt' | 'done';

export interface Owned { by: string; level: number }
/** What has to be paid, to whom (null = the bank) and for what. */
export interface Debt { amount: number; to: string | null; kind: 'rent' | 'pay' | 'tax'; tile?: number }

export interface State {
  players: string[];
  cash: Record<string, number>;
  at: Record<string, number>;
  /** Turns still to sit in the storm. */
  storm: Record<string, number>;
  /** Cards kept: a night without rent, half price on the next building ground. */
  guest: Record<string, number>;
  coupon: Record<string, number>;
  land: Record<number, Owned>;
  festival: number | null;
  phase: Phase;
  turn: string;
  /** Doubles thrown in a row; the next throw belongs to the same player when `again`. */
  doubles: number;
  again: boolean;
  dice: [number, number] | null;
  debt: Debt | null;
  round: number;
  rounds: number;
  /** Who began: a round is over when the turn comes back to that seat. */
  first: number;
  takeover: boolean;
  seconds: number;
  deck: number[];
  /** Out of money or gone, in that order. */
  out: string[];
  won: { by: string; why: Won } | null;
  idle: number;
  log: EstateEvent[];
  seq: number;
  /** Events after this number belong to the last move. */
  fresh: number;
}

export type View = Omit<State, 'deck' | 'idle' | 'first'>;

type Board = Pick<State, 'land' | 'festival'>;
export const playing = (s: Pick<State, 'players' | 'out'>): string[] => s.players.filter((p) => !s.out.includes(p));
export const owns = (s: Pick<State, 'land'>, p: string, i: number): boolean => s.land[i]?.by === p;
export const wholeRegions = (s: Pick<State, 'land'>, p: string): number => REGIONS.filter((r) => regionTiles(r).every((i) => owns(s, p, i))).length;
export const sightsOf = (s: Pick<State, 'land'>, p: string): number => SIGHTS.filter((i) => owns(s, p, i)).length;

/** What a guest pays here now. */
export function rentOf(s: Board, i: number): number {
  const o = s.land[i];
  if (!o) return 0;
  const r = regionOf(i);
  const base = r === null ? sightRent(sightsOf(s, o.by)) : baseRent(i, o.level) * (regionTiles(r).every((k) => s.land[k]?.by === o.by) ? REGION_TIMES : 1);
  return Math.round((base * (s.festival === i ? FESTIVAL_TIMES : 1)) / 10) * 10;
}
export const takePrice = (s: Pick<State, 'land'>, i: number): number => Math.round((worthOf(i, s.land[i]?.level ?? 0) * TAKE_SHARE) / 10) * 10;
export const sellPrice = (s: Pick<State, 'land'>, i: number): number => Math.round((worthOf(i, s.land[i]?.level ?? 0) * SELL_SHARE) / 10) * 10;
export const landOf = (s: Pick<State, 'land'>, p: string): number[] => Object.keys(s.land).map(Number).filter((i) => owns(s, p, i)).sort((a, b) => a - b);
/** Money and everything built, at its price. */
export const wealth = (s: Pick<State, 'land' | 'cash'>, p: string): number => (s.cash[p] ?? 0) + landOf(s, p).reduce((a, i) => a + worthOf(i, s.land[i]!.level), 0);
/** Price of the ground here for this player, with a coupon. */
export const groundPrice = (s: Pick<State, 'coupon'>, p: string, i: number): number => ((s.coupon[p] ?? 0) > 0 ? Math.round(priceOf(i) / 20) * 10 : priceOf(i));
/** How high one may build at once when buying: a landmark is only built on a later visit. */
export const BUY_LEVEL = 2;
export function buyPrice(s: Pick<State, 'coupon'>, p: string, i: number, level: number): number {
  let sum = groundPrice(s, p, i);
  for (let l = 1; l <= level; l += 1) sum += buildCost(i, l);
  return sum;
}

const log = (s: State, e: Omit<EstateEvent, 'seq'>): State => ({ ...s, seq: s.seq + 1, log: [...s.log, { ...e, seq: s.seq + 1 }].slice(-LOG) });
const give = (s: State, p: string, amount: number): State => ({ ...s, cash: { ...s.cash, [p]: s.cash[p]! + amount } });

function scores(s: State): Record<string, number> {
  const top = Math.max(0, ...playing(s).map((p) => wealth(s, p)));
  // Out of money: the later, the better the place. Won before the last round: ahead of everybody who is richer.
  return Object.fromEntries(s.players.map((p) => [p, s.out.includes(p) ? s.out.indexOf(p) : s.won?.by === p && s.won.why !== 'rich' ? Math.max(wealth(s, p), top + 100) : Math.max(10, wealth(s, p))]));
}

function step(s: State, ctx: RefereeContext, event: string): Step<State> {
  const over = s.phase === 'done';
  const best = scores(s);
  const top = Math.max(...Object.values(best));
  return {
    state: s, phase: s.phase, deadline: over ? null : ctx.now + s.seconds * 1000 + Math.min(12000, lengthSince(s.log, s.fresh)), round: s.round, scores: best,
    ...(over ? { winners: s.won && s.won.why !== 'rich' ? [s.won.by] : s.players.filter((p) => best[p] === top) } : {}), event, done: over,
  };
}

/** The match is over: who, and why. */
function finish(s: State, by: string, why: Won): State {
  return log({ ...s, phase: 'done', won: { by, why }, debt: null }, { kind: 'win', by, why });
}
const richest = (s: State): string => playing(s).reduce((a, p) => (wealth(s, p) > wealth(s, a) ? p : a));

/** Somebody may have won by what they own now. */
function check(s: State): State {
  if (s.phase === 'done') return s;
  const left = playing(s);
  if (left.length === 1) return finish(s, left[0]!, 'last');
  for (const p of left) {
    if (wholeRegions(s, p) >= REGIONS_TO_WIN) return finish(s, p, 'regions');
    if (sightsOf(s, p) === SIGHTS.length) return finish(s, p, 'sights');
  }
  return s;
}

/** The turn is over, or the same player throws again after a double. */
function next(s: State): State {
  if (s.phase === 'done') return s;
  if (s.again && !s.out.includes(s.turn)) return { ...s, phase: 'roll', again: false, debt: null };
  const n = s.players.length;
  const at = s.players.indexOf(s.turn);
  let to = at;
  let round = s.round;
  for (let i = 1; i <= n; i += 1) {
    const k = (at + i) % n;
    if (k === s.first) round += 1;
    if (!s.out.includes(s.players[k]!)) { to = k; break; }
  }
  const done: State = { ...s, phase: 'roll', turn: s.players[to]!, doubles: 0, again: false, debt: null, dice: null, round: Math.min(round, s.rounds) };
  if (round > s.rounds) return finish(done, richest(done), 'rich');
  return round === s.rounds && round !== s.round ? log(done, { kind: 'last', by: done.turn }) : done;
}

/** Everything of a player goes back to the bank. */
function clear(s: State, p: string): State {
  const land = Object.fromEntries(Object.entries(s.land).filter(([, o]) => o.by !== p)) as Record<number, Owned>;
  return { ...s, land, festival: s.festival !== null && !land[s.festival] ? null : s.festival, cash: { ...s.cash, [p]: 0 }, out: [...s.out, p] };
}

/** `p` has to pay; when the money is not there the player sells first, and is out when even that is not enough. */
function charge(s: State, p: string, debt: Debt, after: (s: State) => State): State {
  const { amount, to, kind, tile } = debt;
  const what = { by: p, amount, ...(to ? { other: to } : {}), ...(tile === undefined ? {} : { tile }) };
  if (s.cash[p]! >= amount) {
    const paid = give(s, p, -amount);
    return after(log(to ? give(paid, to, amount) : paid, { kind, ...what }));
  }
  const all = landOf(s, p).reduce((a, i) => a + sellPrice(s, i), s.cash[p]!);
  const owing = log(s, { kind: 'owe', ...what });
  if (all < amount) {
    const broke = clear(to ? give(owing, to, all) : owing, p);
    return next(check({ ...log(broke, { kind: 'bankrupt', by: p, amount: all, ...(to ? { other: to } : {}) }), again: false }));
  }
  return { ...owing, phase: 'debt', debt };
}

function toStorm(s: State, p: string, how: 'fly' | 'walk'): State {
  const from = s.at[p]!;
  const moved = from === STORM ? s : log({ ...s, at: { ...s.at, [p]: STORM } }, { kind: 'move', by: p, from, tile: STORM, how });
  return next(log({ ...moved, storm: { ...moved.storm, [p]: STORM_TURNS }, again: false }, { kind: 'storm', by: p, tile: STORM }));
}

function travel(s: State, p: string, to: number, how: 'walk' | 'back' | 'fly', steps = 0): State {
  const from = s.at[p]!;
  let out = log({ ...s, at: { ...s.at, [p]: to } }, { kind: 'move', by: p, from, tile: to, how });
  const passed = how === 'walk' ? from + steps >= FIELDS : how === 'fly' ? to < from || to === START : false;
  if (passed) out = log(give(out, p, SALARY), { kind: 'salary', by: p, amount: SALARY });
  return out;
}

function draw(s: State, ctx: RefereeContext): [State, Card] {
  const deck = s.deck.length > 0 ? s.deck : CARDS.map((_, i) => i).sort(() => ctx.rand() - 0.5);
  return [{ ...s, deck: deck.slice(1) }, CARDS[deck[0]!]!];
}

function surprise(s0: State, p: string, ctx: RefereeContext): State {
  const [s1, card] = draw(s0, ctx);
  const s = log(s1, { kind: 'card', by: p, card });
  const gain = (amount: number): State => next(log(give(s, p, amount), { kind: 'gain', by: p, amount }));
  const lose = (amount: number): State => charge(s, p, { amount, to: null, kind: 'pay' }, next);
  switch (card) {
    case 'prize': return gain(200);
    case 'refund': return gain(100);
    case 'interest': return gain(Math.max(50, Math.min(300, Math.round(s.cash[p]! / 100) * 10)));
    case 'birthday': {
      let out = s;
      for (const q of playing(s)) if (q !== p) { const amount = Math.min(40, out.cash[q]!); out = log(give(give(out, q, -amount), p, amount), { kind: 'present', by: q, other: p, amount }); }
      return next(out);
    }
    case 'fine': return lose(80);
    case 'repairs': { const n = landOf(s, p).reduce((a, i) => a + s.land[i]!.level, 0); return n > 0 ? lose(n * 25) : next(s); }
    case 'toStart': return next(travel(s, p, START, 'fly'));
    case 'back': return land(travel(s, p, (s.at[p]! + FIELDS - 3) % FIELDS, 'back'), p, ctx);
    case 'toStorm': return toStorm(s, p, 'fly');
    case 'toAirport': return land(travel(s, p, AIRPORT, 'fly'), p, ctx);
    case 'toFestival': return land(travel(s, p, FESTIVAL, 'fly'), p, ctx);
    case 'guest': return next({ ...s, guest: { ...s.guest, [p]: s.guest[p]! + 1 } });
    case 'coupon': return next({ ...s, coupon: { ...s.coupon, [p]: s.coupon[p]! + 1 } });
    case 'gift': {
      const mine = landOf(s, p).filter((i) => regionOf(i) !== null && s.land[i]!.level < TOP_LEVEL - 1);
      if (mine.length === 0) return gain(100);
      const i = mine[Math.floor(ctx.rand() * mine.length)]!;
      return next(built(s, p, i, s.land[i]!.level + 1));
    }
  }
}

const built = (s: State, by: string, i: number, level: number, amount = 0): State => log({ ...give(s, by, -amount), land: { ...s.land, [i]: { by, level } } }, { kind: 'build', by, tile: i, level, amount });

/** What happens on the field a player has come to. */
function land(s: State, p: string, ctx: RefereeContext): State {
  const i = s.at[p]!;
  const tile = TILES[i]!;
  switch (tile.kind) {
    case 'start': return next(s);
    case 'storm': return next(log({ ...s, storm: { ...s.storm, [p]: STORM_TURNS }, again: false }, { kind: 'storm', by: p, tile: i }));
    case 'festival': return landOf(s, p).length > 0 ? { ...s, phase: 'festival' } : next(s);
    case 'airport': return s.cash[p]! >= FLIGHT_FEE ? { ...s, phase: 'fly' } : next(s);
    case 'surprise': return surprise(s, p, ctx);
    case 'tax': {
      const amount = Math.max(50, Math.min(300, Math.round(s.cash[p]! / 100) * 10));
      return charge(s, p, { amount, to: null, kind: 'tax', tile: i }, next);
    }
    default: {
      const o = s.land[i];
      if (!o) return s.cash[p]! >= groundPrice(s, p, i) ? { ...s, phase: 'buy' } : next(s);
      if (o.by === p) return tile.kind === 'city' && o.level < TOP_LEVEL && s.cash[p]! >= buildCost(i, o.level + 1) ? { ...s, phase: 'build' } : next(s);
      const rent = rentOf(s, i);
      if (s.guest[p]! > 0) return next(log({ ...s, guest: { ...s.guest, [p]: s.guest[p]! - 1 } }, { kind: 'guest', by: p, tile: i, other: o.by, amount: rent }));
      return charge(s, p, { amount: rent, to: o.by, kind: 'rent', tile: i }, (paid) => (canTake(paid, p, i) ? { ...paid, phase: 'take', debt: null } : next(paid)));
    }
  }
}

export const canTake = (s: Pick<State, 'takeover' | 'land' | 'cash'>, p: string, i: number): boolean => {
  const o = s.land[i];
  return s.takeover && !!o && o.by !== p && o.level < TOP_LEVEL && s.cash[p]! >= takePrice(s, i);
};

function roll(s: State, ctx: RefereeContext): State {
  const p = s.turn;
  const [a, b] = [die(ctx.rand), die(ctx.rand)];
  const double = a === b;
  let out = log({ ...s, dice: [a, b] }, { kind: 'roll', by: p, a, b });
  if (out.storm[p]! > 0) {
    if (!double) {
      const left = out.storm[p]! - 1;
      out = { ...out, storm: { ...out.storm, [p]: left } };
      return next(log(out, { kind: 'stay', by: p, amount: left }));
    }
    // A double opens the way, but it is no second throw.
    out = log({ ...out, storm: { ...out.storm, [p]: 0 } }, { kind: 'free', by: p });
    return land(travel(out, p, (out.at[p]! + a + b) % FIELDS, 'walk', a + b), p, ctx);
  }
  const doubles = double ? out.doubles + 1 : 0;
  if (doubles === 3) return toStorm({ ...out, doubles: 0 }, p, 'fly');
  return land(travel({ ...out, doubles, again: double }, p, (out.at[p]! + a + b) % FIELDS, 'walk', a + b), p, ctx);
}

/** The field a player stands on, bought or taken over: a region may be whole now. */
function mine(s: State, p: string, i: number): State {
  const r = regionOf(i);
  return r !== null && regionTiles(r).every((k) => owns(s, p, k)) ? log(s, { kind: 'region', by: p, tile: i }) : s;
}

/** Sold ground until the debt can be paid. */
function sell(s: State, i: number): State {
  const p = s.turn;
  const amount = sellPrice(s, i);
  const land_ = { ...s.land };
  delete land_[i];
  const out = log(give({ ...s, land: land_, festival: s.festival === i ? null : s.festival }, p, amount), { kind: 'sell', by: p, tile: i, amount });
  return out.cash[p]! < s.debt!.amount ? out : charge({ ...out, debt: null }, p, s.debt!, next);
}

/** What the computer or a sleeping player gives up first: the least rent for its money, whole regions last. */
export function cheapest(s: Pick<State, 'land' | 'festival'>, p: string): number {
  const cost = (i: number): number => rentOf(s, i) / sellPrice(s, i) + (regionOf(i) !== null && regionTiles(regionOf(i)!).every((k) => owns(s, p, k)) ? 1 : 0);
  return landOf(s, p).reduce((a, i) => (cost(i) < cost(a) ? i : a));
}

export const estateEngine: RefereeGame<State> = {
  id: 'estate',

  init(players, settings: Settings, ctx) {
    const cash = CASH[String(settings.cash)] ?? CASH.normal!;
    const first = Math.floor(ctx.rand() * players.length);
    const each = <T>(v: T): Record<string, T> => Object.fromEntries(players.map((p) => [p, v]));
    const rounds = Number(settings.rounds);
    return step({
      players: [...players], cash: each(cash), at: each(START), storm: each(0), guest: each(0), coupon: each(0), land: {}, festival: null, phase: 'roll', turn: players[first]!, doubles: 0, again: false,
      dice: null, debt: null, round: 1, rounds: rounds === 10 || rounds === 25 ? rounds : 15, first, takeover: settings.takeover !== 'off', seconds: Number(settings.seconds) || 25,
      deck: [], out: [], won: null, idle: 0, log: [], seq: 0, fresh: 0,
    }, ctx, 'DEALT');
  },

  act(s0, actor, a, ctx) {
    if (s0.turn !== actor) throw new RuleError('not_your_turn');
    const s: State = { ...s0, idle: 0, fresh: s0.seq };
    const i = s.at[actor]!;
    const need = (phase: Phase): void => { if (s.phase !== phase) throw new RuleError('wrong_phase'); };
    switch (a.type) {
      case 'roll': need('roll'); return step(check(roll(s, ctx)), ctx, 'ROLLED');
      case 'shelter': {
        need('roll');
        if (s.storm[actor]! === 0) throw new RuleError('wrong_phase');
        if (s.cash[actor]! < STORM_FEE) throw new RuleError('illegal_move');
        return step(log({ ...give(s, actor, -STORM_FEE), storm: { ...s.storm, [actor]: 0 } }, { kind: 'free', by: actor, amount: STORM_FEE }), ctx, 'FREED');
      }
      case 'buy': {
        need('buy');
        const level = int(a.level, 0, regionOf(i) === null ? 0 : BUY_LEVEL);
        const price = buyPrice(s, actor, i, level);
        if (s.cash[actor]! < price) throw new RuleError('illegal_move');
        const used = s.coupon[actor]! > 0 ? { coupon: { ...s.coupon, [actor]: s.coupon[actor]! - 1 } } : {};
        const got = log({ ...give(s, actor, -price), ...used, land: { ...s.land, [i]: { by: actor, level } } }, { kind: 'buy', by: actor, tile: i, level, amount: price });
        return step(next(check(mine(got, actor, i))), ctx, 'BOUGHT');
      }
      case 'build': {
        need('build');
        const level = s.land[i]!.level + 1;
        const price = buildCost(i, level);
        if (s.cash[actor]! < price) throw new RuleError('illegal_move');
        return step(next(built(s, actor, i, level, price)), ctx, 'BUILT');
      }
      case 'take': {
        need('take');
        if (!canTake(s, actor, i)) throw new RuleError('illegal_move');
        const o = s.land[i]!;
        const price = takePrice(s, i);
        const got = log({ ...give(give(s, actor, -price), o.by, price), land: { ...s.land, [i]: { by: actor, level: o.level } } }, { kind: 'take', by: actor, tile: i, other: o.by, amount: price, level: o.level });
        return step(next(check(mine(got, actor, i))), ctx, 'TAKEN');
      }
      case 'festival': {
        need('festival');
        const tile = int(a.tile, 0, FIELDS - 1);
        if (!owns(s, actor, tile)) throw new RuleError('illegal_move');
        return step(next(log({ ...s, festival: tile }, { kind: 'festival', by: actor, tile })), ctx, 'FESTIVAL');
      }
      case 'fly': {
        need('fly');
        const tile = int(a.tile, 0, FIELDS - 1);
        if (tile === AIRPORT || tile === STORM) throw new RuleError('illegal_move');
        return step(check(land(travel(log(give(s, actor, -FLIGHT_FEE), { kind: 'pay', by: actor, tile: AIRPORT, amount: FLIGHT_FEE }), actor, tile, 'fly'), actor, ctx)), ctx, 'FLOWN');
      }
      case 'sell': {
        need('debt');
        const tile = int(a.tile, 0, FIELDS - 1);
        if (!owns(s, actor, tile)) throw new RuleError('illegal_move');
        return step(check(sell(s, tile)), ctx, 'SOLD');
      }
      case 'pass':
        if (!['buy', 'build', 'take', 'festival', 'fly'].includes(s.phase)) throw new RuleError('wrong_phase');
        return step(next(s), ctx, 'PASSED');
      default: throw new RuleError('invalid_action');
    }
  },

  timeout(s0, ctx) {
    const idle = s0.idle + 1;
    if (idle > IDLE_ROUNDS * 2 * playing(s0).length) return step(finish({ ...s0, idle }, richest(s0), 'rich'), ctx, 'ABANDONED');
    let s: State = { ...s0, idle, fresh: s0.seq };
    if (s.phase === 'roll') s = check(roll(s, ctx));
    else if (s.phase === 'debt') while (s.phase === 'debt' && s.turn === s0.turn) s = check(sell(s, cheapest(s, s.turn)));
    else s = next(s);
    // One turn has several clocks; the one of the dice counts.
    return { ...step(s, ctx, 'TURN_TIMEOUT'), ...(s0.phase === 'roll' || s0.phase === 'debt' ? { slept: s0.turn } : {}) };
  },

  leave(s0, actor, ctx) {
    const s: State = { ...s0, fresh: s0.seq };
    if (s.out.includes(actor)) return step(s, ctx, 'PLAYER_OUT');
    const gone = check(log(clear(s, actor), { kind: 'bankrupt', by: actor, amount: 0 }));
    return step(gone.phase !== 'done' && s.turn === actor ? next({ ...gone, again: false }) : gone, ctx, 'PLAYER_OUT');
  },

  view(s): View {
    const { deck: _deck, idle: _idle, first: _first, ...rest } = s;
    return rest;
  },

  think(raw, _me, _level, rand) {
    const v = raw as View;
    // The dice roll and the figure walks before anybody decides.
    return Math.min(14000, lengthSince(v.log, v.fresh)) + 350 + rand() * 650;
  },

  bot(raw, me, level, rand): RefAction | null {
    const v = raw as View;
    return v.turn === me && v.phase !== 'done' ? think(v, me, level, rand) : null;
  },
};
