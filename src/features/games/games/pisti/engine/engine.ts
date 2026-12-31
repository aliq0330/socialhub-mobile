import { ACE, JACK, PACK, card, rankOf } from '../../../kit/cards/cards.ts';
import { RuleError, int, shuffled } from '../../../referee/types.ts';
import type { RefAction, RefereeContext, RefereeGame, Settings, Step } from '../../../referee/types.ts';

/**
 * Pişti: match the card on top of the pile, or take it with a jack. Taking a single card with its twin is a "pişti" (10), a jack on a
 * jack 20. Then: every ace and jack 1, two of clubs 2, ten of diamonds 3, most cards 3. Two to four players, four also as two pairs.
 */
export const BREAK_MS = 14_000;
export const IDLE_TURNS = 6;
const TWO_CLUBS = card(3, 1);
const TEN_DIAMONDS = card(2, 9);
export const cardPoints = (c: number): number => (c === TWO_CLUBS ? 2 : c === TEN_DIAMONDS ? 3 : rankOf(c) === ACE || rankOf(c) === JACK ? 1 : 0);

export interface PistiEvent {
  seq: number;
  kind: 'deal' | 'card' | 'sweep' | 'hand';
  by: string;
  card?: number;
  /** Cards that go to `by` with this move. */
  takes?: number;
  bonus?: number;
  points?: number;
  /** First deal of a hand; `card` is then the open card on the table. */
  first?: boolean;
}

/** One side's result of a hand. */
export interface Tally { cards: number; aces: number; jacks: number; clubs: number; diamonds: number; most: number; bonus: number; total: number }

export interface State {
  players: string[];
  /** Players who play for the same score. */
  sides: string[][];
  hands: Record<string, number[]>;
  stock: number[];
  pile: number[];
  /** How many cards at the bottom of the pile lie face down. */
  covered: number;
  taken: number[][];
  bonus: number[];
  points: number[];
  /** Pişti count per side in this hand (for the screen). */
  hits: number[][];
  lastTaker: number | null;
  turn: string;
  starter: number;
  phase: 'play' | 'break' | 'done';
  seconds: number;
  target: number;
  hand: number;
  tally: Tally[] | null;
  ready: string[];
  gone: string[];
  /** End of the running pause, ms: "ready" does not move it. */
  pause?: number | null;
  idle: number;
  /** The face-down cards the taker of the first pile may look at. */
  peek: { by: string; cards: number[] } | null;
  log: PistiEvent[];
  seq: number;
}

export interface View {
  players: string[];
  sides: string[][];
  mine: number[];
  counts: Record<string, number>;
  stock: number;
  /** Open cards of the pile from below; -1 = face down. */
  pile: number[];
  piles: number[];
  hits: number[][];
  points: number[];
  turn: string;
  phase: State['phase'];
  seconds: number;
  target: number;
  hand: number;
  tally: Tally[] | null;
  ready: string[];
  gone: string[];
  peek: number[] | null;
  /** How many cards of each rank everybody has already seen. */
  seen: number[];
  log: PistiEvent[];
  seq: number;
}

export const sideOf = (s: { sides: string[][] }, p: string): number => s.sides.findIndex((x) => x.includes(p));
const log = (s: State, e: Omit<PistiEvent, 'seq'>): State => ({ ...s, seq: s.seq + 1, log: [...s.log, { ...e, seq: s.seq + 1 }].slice(-14) });
const present = (s: State): string[] => s.players.filter((p) => !s.gone.includes(p));

function step(now: State, ctx: RefereeContext, event: string): Step<State> {
  const s: State = { ...now, pause: now.phase === 'break' ? (now.pause ?? ctx.now + BREAK_MS) : null };
  const over = s.phase === 'done';
  const away = s.gone.includes(s.turn);
  return {
    state: s, phase: s.phase, round: s.hand, scores: Object.fromEntries(s.players.map((p) => [p, s.points[sideOf(s, p)]!])), event, done: over,
    deadline: over ? null : s.phase === 'break' ? s.pause! : ctx.now + (away ? 1200 : s.seconds * 1000),
  };
}

function handOut(s: State, first: boolean): State {
  const stock = s.stock.slice();
  const hands: Record<string, number[]> = {};
  for (const p of s.players) hands[p] = stock.splice(0, 4);
  return log({ ...s, stock, hands }, { kind: 'deal', by: s.players[s.starter]!, first, ...(first ? { card: s.pile.at(-1)! } : {}) });
}

function begin(s: State, ctx: RefereeContext): State {
  const stock = shuffled(PACK, ctx.rand);
  const pile = stock.splice(0, 4);
  // The open card is never a jack: it goes back and the next other card takes its place.
  if (rankOf(pile[3]!) === JACK) {
    const i = stock.findIndex((c) => rankOf(c) !== JACK);
    const x = pile[3]!;
    pile[3] = stock[i]!;
    stock[i] = x;
  }
  const none = () => s.sides.map(() => [] as number[]);
  return handOut({ ...s, stock, pile, covered: 3, taken: none(), hits: none(), bonus: s.sides.map(() => 0), lastTaker: null, turn: s.players[s.starter]!, phase: 'play', hand: s.hand + 1, tally: null, ready: [], peek: null }, true);
}

export function count(taken: readonly number[][], bonus: readonly number[]): Tally[] {
  const most = Math.max(...taken.map((x) => x.length));
  const alone = taken.filter((x) => x.length === most).length === 1;
  return taken.map((x, i) => {
    const y = { cards: x.length, aces: x.filter((c) => rankOf(c) === ACE).length, jacks: x.filter((c) => rankOf(c) === JACK).length, clubs: x.includes(TWO_CLUBS) ? 2 : 0, diamonds: x.includes(TEN_DIAMONDS) ? 3 : 0, most: alone && x.length === most ? 3 : 0, bonus: bonus[i]! };
    return { ...y, total: y.aces + y.jacks + y.clubs + y.diamonds + y.most + y.bonus };
  });
}

function endHand(s: State): State {
  let next = s;
  if (s.pile.length > 0 && s.lastTaker !== null) {
    next = log({ ...s, taken: s.taken.map((x, i) => (i === s.lastTaker ? [...x, ...s.pile] : x)), pile: [], covered: 0 }, { kind: 'sweep', by: s.sides[s.lastTaker]![0]!, takes: s.pile.length });
  }
  const tally = count(next.taken, next.bonus);
  const points = next.points.map((p, i) => p + tally[i]!.total);
  const top = Math.max(...points);
  const over = top >= s.target && points.filter((p) => p === top).length === 1;
  return log({ ...next, tally, points, phase: over ? 'done' : 'break', starter: (s.starter + 1) % s.players.length }, { kind: 'hand', by: next.sides[points.indexOf(top)]![0]!, points: top });
}

function play(s: State, by: string, c: number): State {
  const top = s.pile.at(-1);
  const jack = rankOf(c) === JACK;
  const takes = top !== undefined && (jack || rankOf(top) === rankOf(c));
  const side = sideOf(s, by);
  const bonus = takes && s.pile.length === 1 && rankOf(top!) === rankOf(c) ? (jack ? 20 : 10) : 0;
  const pile = [...s.pile, c];
  let next: State = { ...s, hands: { ...s.hands, [by]: s.hands[by]!.filter((x) => x !== c) }, turn: s.players[(s.players.indexOf(by) + 1) % s.players.length]! };
  next = takes
    ? { ...next, pile: [], covered: 0, lastTaker: side, taken: s.taken.map((x, i) => (i === side ? [...x, ...pile] : x)), bonus: s.bonus.map((x, i) => (i === side ? x + bonus : x)),
      hits: bonus ? s.hits.map((x, i) => (i === side ? [...x, c] : x)) : s.hits, peek: s.covered > 0 ? { by, cards: s.pile.slice(0, s.covered) } : s.peek }
    : { ...next, pile };
  next = log(next, { kind: 'card', by, card: c, ...(takes ? { takes: pile.length, bonus } : {}) });
  if (s.players.some((p) => next.hands[p]!.length > 0)) return next;
  return next.stock.length > 0 ? handOut(next, false) : endHand(next);
}

/** Which card to play: what taking is worth, and how safe the card is that stays on the pile. */
export function choose(v: Pick<View, 'mine' | 'pile' | 'seen'>, level: 'easy' | 'medium' | 'hard', rand: () => number): number {
  const top = v.pile.at(-1);
  const open = v.pile.reduce((a, c) => a + (c >= 0 ? cardPoints(c) : 0.4), 0);
  const rated = v.mine.map((c) => {
    const jack = rankOf(c) === JACK;
    let r = 0;
    if (top !== undefined && (jack || rankOf(top) === rankOf(c))) {
      r = 6 + open * 3 + v.pile.length * 0.7 + (v.pile.length === 1 && rankOf(top) === rankOf(c) ? 40 : 0);
      if (jack && v.pile.length < 4 && open < 2) r -= 7;
    } else {
      if (jack) r -= 9;
      r -= cardPoints(c) * 3;
      // Cards still out that could take this one.
      const own = v.mine.filter((x) => rankOf(x) === rankOf(c)).length;
      const out = 4 - (v.seen[rankOf(c)] ?? 0) - own;
      if (level !== 'easy') r -= out * (v.pile.length === 0 ? 4 : 1.4 + open * 0.4);
      if (level === 'hard' && own > 1) r += 1.5;
    }
    return { c, r: r + rand() * (level === 'easy' ? 9 : level === 'medium' ? 2.5 : 0.2) };
  });
  return rated.sort((a, b) => b.r - a.r)[0]!.c;
}

export const pistiEngine: RefereeGame<State> = {
  id: 'pisti',

  init(players, settings: Settings, ctx) {
    const pairs = players.length === 4 && settings.sides === 'pairs';
    const sides = pairs ? [[players[0]!, players[2]!], [players[1]!, players[3]!]] : players.map((p) => [p]);
    const s: State = {
      players: [...players], sides, hands: {}, stock: [], pile: [], covered: 0, taken: [], bonus: [], points: sides.map(() => 0), hits: [], lastTaker: null, turn: players[0]!,
      starter: Math.floor(ctx.rand() * players.length), phase: 'play', seconds: Number(settings.seconds) || 20, target: Number(settings.target) || 101, hand: 0, tally: null, ready: [], gone: [], idle: 0, peek: null, log: [], seq: 0,
    };
    return step(begin(s, ctx), ctx, 'DEALT');
  },

  act(old, actor, a, ctx) {
    const s: State = { ...old, idle: 0 };
    if (a.type === 'next') {
      if (s.phase !== 'break') throw new RuleError('wrong_phase');
      const ready = s.ready.includes(actor) ? s.ready : [...s.ready, actor];
      if (present(s).every((p) => ready.includes(p))) return step(begin(s, ctx), ctx, 'NEXT_HAND');
      return step({ ...s, ready }, ctx, 'READY');
    }
    if (a.type !== 'card') throw new RuleError('invalid_action');
    if (s.phase !== 'play') throw new RuleError('wrong_phase');
    if (s.turn !== actor) throw new RuleError('not_your_turn');
    const c = int(a.card, 0, 51);
    if (!s.hands[actor]!.includes(c)) throw new RuleError('illegal_move');
    return step(play(s, actor, c), ctx, 'CARD_PLAYED');
  },

  timeout(s, ctx) {
    if (s.phase === 'break') return step(begin(s, ctx), ctx, 'NEXT_HAND');
    const away = s.gone.includes(s.turn);
    const idle = s.idle + (away ? 0 : 1);
    if (idle > IDLE_TURNS * s.players.length) return step({ ...s, idle, phase: 'done' }, ctx, 'ABANDONED');
    const v = pistiEngine.view(s, s.turn) as View;
    return { ...step(play({ ...s, idle }, s.turn, choose(v, away ? 'medium' : 'easy', ctx.rand)), ctx, away ? 'CARD_PLAYED' : 'TURN_TIMEOUT'), ...(away ? {} : { slept: s.turn }) };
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
    const seen = Array.from({ length: 13 }, () => 0);
    for (const c of [...s.pile.slice(s.covered), ...s.taken.flat()]) seen[rankOf(c)]! += 1;
    // The three cards nobody but their taker saw do not count as seen.
    if (s.peek) for (const c of s.peek.cards) seen[rankOf(c)]! -= 1;
    return {
      players: s.players, sides: s.sides, mine: viewer ? (s.hands[viewer] ?? []) : [], counts: Object.fromEntries(s.players.map((p) => [p, s.hands[p]?.length ?? 0])), stock: s.stock.length,
      pile: s.pile.map((c, i) => (i < s.covered ? -1 : c)), piles: s.taken.map((x) => x.length), hits: s.hits, points: s.points, turn: s.turn, phase: s.phase, seconds: s.seconds, target: s.target,
      hand: s.hand, tally: s.tally, ready: s.ready, gone: s.gone, peek: s.peek && s.peek.by === viewer ? s.peek.cards : null, seen, log: s.log, seq: s.seq,
    };
  },

  bot(raw, me, level, rand): RefAction | null {
    const v = raw as View;
    if (v.phase === 'break') return v.ready.includes(me) ? null : { type: 'next' };
    if (v.phase !== 'play' || v.turn !== me || v.mine.length === 0) return null;
    return { type: 'card', card: choose(v, level, rand) };
  },
};
