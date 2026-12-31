import { SLEEPS, oneOf, secondsOf } from '../../../referee/duel.ts';
import { RuleError, int, shuffled } from '../../../referee/types.ts';
import type { RefAction, RefereeContext, RefereeGame, Settings, Step } from '../../../referee/types.ts';

/**
 * Domino with the double six (docs/BOARD-GAMES.md) for two to four. A tile is a number 0..27. `draw`: who cannot play takes tiles until one fits;
 * `block`: who cannot play passes. The hand goes to whoever is out first, or to the lowest hand when nobody can go on; its winner gets the pips
 * of the others. Passing is not a decision, so the referee does it by itself.
 */
export const TILES: readonly (readonly [number, number])[] = Array.from({ length: 7 }, (_, a) => Array.from({ length: a + 1 }, (_, b) => [a, b] as const)).flat();
export const pipsOf = (tile: number): number => TILES[tile]![0] + TILES[tile]![1];
export const isDouble = (tile: number): boolean => TILES[tile]![0] === TILES[tile]![1];
export const has = (tile: number, n: number): boolean => TILES[tile]![0] === n || TILES[tile]![1] === n;
export const HAND = 7;
export const BREAK_MS = 10_000;
export type Ending = 'target' | 'left' | 'asleep';
export type EndSide = 'l' | 'r';

export interface Laid { tile: number; side: EndSide; by: string; /** The number that looks outwards. */ out: number }
export interface DominoEvent {
  seq: number;
  kind: 'deal' | 'lay' | 'draw' | 'pass' | 'hand';
  by: string;
  tile?: number;
  side?: EndSide;
  /** Hand over: why, and the points won. */
  blocked?: boolean;
  points?: number;
}
export interface State {
  players: string[];
  sides: string[][];
  hands: Record<string, number[]>;
  stock: number[];
  mode: 'draw' | 'block';
  chain: Laid[];
  ends: [number, number] | null;
  turn: string;
  /** The tile that has to open the first hand. */
  opener: number | null;
  phase: 'move' | 'break' | 'done';
  seconds: number;
  deadline: number;
  hand: number;
  target: number;
  points: number[];
  passes: number;
  /** Numbers a player has shown not to have. */
  lacks: Record<string, number[]>;
  ready: string[];
  gone: string[];
  sleeps: Record<string, number>;
  result: { by: number; blocked: boolean; points: number; left: Record<string, number[]> } | null;
  winner: number | null;
  ending: Ending | null;
  log: DominoEvent[];
  seq: number;
}
export type View = Omit<State, 'hands' | 'stock' | 'sleeps'> & { mine: number[]; counts: Record<string, number>; stock: number; moves: { tile: number; side: EndSide }[]; mayDraw: boolean };

export const sideOf = (s: Pick<State, 'sides'>, p: string): number => s.sides.findIndex((x) => x.includes(p));
const log = (s: State, e: Omit<DominoEvent, 'seq'>): State => ({ ...s, seq: s.seq + 1, log: [...s.log, { ...e, seq: s.seq + 1 }].slice(-40) });
const after = (s: State, p: string): string => {
  let i = s.players.indexOf(p);
  do i = (i + 1) % s.players.length; while (s.gone.includes(s.players[i]!));
  return s.players[i]!;
};

export function movesOf(hand: readonly number[], ends: readonly [number, number] | null, opener: number | null): { tile: number; side: EndSide }[] {
  if (!ends) return hand.filter((t) => opener === null || t === opener).map((tile) => ({ tile, side: 'r' as const }));
  return hand.flatMap((tile) => [...(has(tile, ends[0]) ? [{ tile, side: 'l' as const }] : []), ...(has(tile, ends[1]) && (ends[0] !== ends[1] || !has(tile, ends[0])) ? [{ tile, side: 'r' as const }] : [])]);
}

function step(s: State, event: string): Step<State> {
  const over = s.phase === 'done';
  return {
    state: s, phase: s.phase, deadline: over ? null : s.deadline, round: s.hand, scores: Object.fromEntries(s.players.map((p) => [p, s.points[sideOf(s, p)]!])),
    winners: over && s.winner !== null ? s.sides[s.winner] : undefined, event, payload: s.ending ? { ending: s.ending } : undefined, done: over,
  };
}

function deal(s: State, ctx: RefereeContext, starter: string | null): State {
  const pack = shuffled(TILES.map((_, i) => i), ctx.rand);
  const seats = s.players.filter((p) => !s.gone.includes(p));
  const hands = Object.fromEntries(s.players.map((p) => [p, seats.includes(p) ? pack.splice(0, HAND) : []]));
  let turn = starter;
  let opener: number | null = null;
  if (!turn) {
    // The highest double opens the first hand; without any double the heaviest tile.
    const all = seats.flatMap((p) => hands[p]!.map((t) => ({ p, t, v: (isDouble(t) ? 100 : 0) + pipsOf(t) * 2 + TILES[t]![0] / 10 }))).sort((a, b) => b.v - a.v);
    turn = all[0]!.p;
    opener = all[0]!.t;
  }
  return log({
    ...s, hands, stock: s.mode === 'draw' ? pack : [], chain: [], ends: null, turn, opener, phase: 'move', hand: s.hand + 1, passes: 0, lacks: Object.fromEntries(s.players.map((p) => [p, []])), ready: [], result: null,
    deadline: ctx.now + s.seconds * 1000 + 2600,
  }, { kind: 'deal', by: turn });
}

function finishHand(s: State, out: string | null, ctx: RefereeContext): State {
  const sums = s.sides.map((x) => x.reduce((a, p) => a + s.hands[p]!.reduce((n, t) => n + pipsOf(t), 0), 0));
  let by: number;
  if (out) by = sideOf(s, out);
  else {
    const low = Math.min(...sums.filter((_, i) => !s.sides[i]!.every((p) => s.gone.includes(p))));
    const best = sums.flatMap((n, i) => (n === low && !s.sides[i]!.every((p) => s.gone.includes(p)) ? [i] : []));
    by = best.length === 1 ? best[0]! : -1;
  }
  const points = by < 0 ? 0 : sums.reduce((a, n, i) => a + (i === by ? 0 : n), 0) - (out ? 0 : sums[by]!);
  const total = s.points.map((p, i) => p + (i === by ? points : 0));
  const over = by >= 0 && total[by]! >= s.target;
  return log({
    ...s, points: total, phase: over ? 'done' : 'break', winner: over ? by : null, ending: over ? 'target' : null, result: { by, blocked: !out, points, left: s.hands }, deadline: ctx.now + BREAK_MS + 1200,
  }, { kind: 'hand', by: by < 0 ? '' : out ?? s.sides[by]![0]!, blocked: !out, points });
}

/** Hands the turn on. Whoever can neither play nor draw passes at once; when nobody can go on the hand is over. */
function pass(s: State, ctx: RefereeContext): State {
  let n = s;
  const live = s.players.length - s.gone.length;
  for (let slow = 0; ; slow += 1) {
    n = { ...n, deadline: ctx.now + n.seconds * 1000 + 700 + slow * 900 };
    if (movesOf(n.hands[n.turn]!, n.ends, n.opener).length > 0 || n.stock.length > 0) return n;
    n = log({ ...n, passes: n.passes + 1, lacks: { ...n.lacks, [n.turn]: [...new Set([...n.lacks[n.turn]!, ...(n.ends ?? [])])] } }, { kind: 'pass', by: n.turn });
    if (n.passes >= live) return finishHand(n, null, ctx);
    n = { ...n, turn: after(n, n.turn) };
  }
}

function lay(s: State, tile: number, side: EndSide, ctx: RefereeContext): Step<State> {
  const by = s.turn;
  if (!movesOf(s.hands[by]!, s.ends, s.opener).some((m) => m.tile === tile && (m.side === side || (s.ends !== null && s.ends[0] === s.ends[1]) || !s.ends))) throw new RuleError('illegal_move');
  const [a, b] = TILES[tile]!;
  let ends: [number, number];
  let out: number;
  if (!s.ends) { ends = [a, b]; out = b; } else {
    const at = side === 'l' ? 0 : 1;
    out = a === s.ends[at] ? b : a;
    ends = at === 0 ? [out, s.ends[1]] : [s.ends[0], out];
  }
  const n = log({ ...s, hands: { ...s.hands, [by]: s.hands[by]!.filter((t) => t !== tile) }, chain: [...s.chain, { tile, side: s.ends ? side : 'r', by, out }], ends, opener: null, passes: 0 }, { kind: 'lay', by, tile, side });
  if (n.hands[by]!.length === 0) { const e = finishHand(n, by, ctx); return step(e, e.phase === 'done' ? 'GAME_OVER' : 'HAND_OVER'); }
  const e = pass({ ...n, turn: after(n, by) }, ctx);
  return step(e, e.phase === 'move' ? 'LAID' : e.phase === 'done' ? 'GAME_OVER' : 'HAND_OVER');
}

function draw(s: State, ctx: RefereeContext): State {
  const by = s.turn;
  const [tile, ...stock] = s.stock;
  const n = log({ ...s, stock, hands: { ...s.hands, [by]: [...s.hands[by]!, tile!] }, lacks: { ...s.lacks, [by]: s.ends ? [...new Set([...s.lacks[by]!, ...s.ends])] : s.lacks[by]! }, deadline: ctx.now + s.seconds * 1000 + 500 }, { kind: 'draw', by, tile });
  return stock.length > 0 ? n : pass(n, ctx);
}

/** The best tile for this seat: be rid of heavy ones and doubles, keep numbers that go on, close the ends for those who lack them. */
function best(v: View, me: string, level: 'easy' | 'medium' | 'hard', rand: () => number): { tile: number; side: EndSide } {
  if (level === 'easy' && rand() < 0.5) return v.moves[Math.floor(rand() * v.moves.length)]!;
  const mates = v.sides[sideOf(v, me)]!;
  const next = v.players[(v.players.indexOf(me) + 1) % v.players.length]!;
  const rate = (m: { tile: number; side: EndSide }): number => {
    const [a, b] = TILES[m.tile]!;
    const rest = v.mine.filter((t) => t !== m.tile);
    const ends = v.ends ? (m.side === 'l' ? [a === v.ends[0] ? b : a, v.ends[1]] : [v.ends[0], a === v.ends[1] ? b : a]) : [a, b];
    let n = pipsOf(m.tile) * 0.9 + (isDouble(m.tile) ? 5 : 0) + ends.reduce((x, e) => x + rest.filter((t) => has(t, e)).length * 1.6, 0);
    if (level === 'hard') {
      for (const e of ends) {
        for (const p of v.players) if (v.lacks[p]!.includes(e)) n += mates.includes(p) ? -4 : p === next ? 7 : 3.5;
        // I hold most of this number: the others will have trouble with it.
        const out = v.chain.filter((c) => has(c.tile, e)).length + v.mine.filter((t) => has(t, e)).length;
        if (out >= 6 && rest.some((t) => has(t, e))) n += 5;
      }
    }
    return n + rand() * (level === 'hard' ? 0.5 : 3);
  };
  return [...v.moves].map((m) => ({ m, n: rate(m) })).sort((x, y) => y.n - x.n)[0]!.m;
}

export const dominoEngine: RefereeGame<State> = {
  id: 'domino',

  init(players, settings: Settings, ctx) {
    const seats = shuffled(players, ctx.rand);
    const pairs = seats.length === 4 && settings.sides === 'pairs';
    const sides = pairs ? [[seats[0]!, seats[2]!], [seats[1]!, seats[3]!]] : seats.map((p) => [p]);
    const s: State = {
      players: seats, sides, hands: {}, stock: [], mode: settings.mode === 'block' ? 'block' : 'draw', chain: [], ends: null, turn: seats[0]!, opener: null, phase: 'move', seconds: secondsOf(settings), deadline: 0,
      hand: 0, target: oneOf(settings.target, [25, 50, 100, 150] as const, 50), points: sides.map(() => 0), passes: 0, lacks: {}, ready: [], gone: [], sleeps: {}, result: null, winner: null, ending: null, log: [], seq: 0,
    };
    return step(deal(s, ctx, null), 'DEALT');
  },

  act(old, actor, a, ctx) {
    const s: State = { ...old, sleeps: { ...old.sleeps, [actor]: 0 } };
    if (a.type === 'next') {
      if (s.phase !== 'break') throw new RuleError('wrong_phase');
      const ready = s.ready.includes(actor) ? s.ready : [...s.ready, actor];
      return s.players.every((p) => ready.includes(p) || s.gone.includes(p)) ? step(again(s, ctx), 'NEXT_HAND') : step({ ...s, ready }, 'READY');
    }
    if (s.phase !== 'move') throw new RuleError('wrong_phase');
    if (s.turn !== actor) throw new RuleError('not_your_turn');
    if (a.type === 'draw') {
      if (s.stock.length === 0 || movesOf(s.hands[actor]!, s.ends, s.opener).length > 0) throw new RuleError('illegal_move');
      const n = draw(s, ctx);
      return step(n, n.phase === 'move' ? 'DRAWN' : n.phase === 'done' ? 'GAME_OVER' : 'HAND_OVER');
    }
    if (a.type !== 'lay') throw new RuleError('invalid_action');
    return lay(s, int(a.tile, 0, 27), a.side === 'l' ? 'l' : 'r', ctx);
  },

  timeout(s, ctx) {
    if (s.phase === 'break') return step(again(s, ctx), 'NEXT_HAND');
    const who = s.turn;
    const slept = (s.sleeps[who] ?? 0) + 1;
    const base: State = { ...s, sleeps: { ...s.sleeps, [who]: slept } };
    if (slept > SLEEPS && !s.players.some((p) => p !== who && (s.sleeps[p] ?? 0) <= SLEEPS && !s.gone.includes(p))) return step({ ...base, phase: 'done', ending: 'asleep', winner: null }, 'ABANDONED');
    let n = base;
    while (n.phase === 'move' && n.turn === who && movesOf(n.hands[who]!, n.ends, n.opener).length === 0 && n.stock.length > 0) n = draw(n, ctx);
    if (n.phase !== 'move' || n.turn !== who) return { ...step(n, 'TURN_TIMEOUT'), slept: who };
    const m = best(dominoEngine.view(n, who) as View, who, 'medium', ctx.rand);
    return { ...lay(n, m.tile, m.side, ctx), event: 'TURN_TIMEOUT', slept: who };
  },

  leave(s, actor, ctx) {
    const gone = [...s.gone, actor];
    const sides = s.sides.flatMap((x, i) => (x.some((p) => !gone.includes(p)) ? [i] : []));
    if (sides.length <= 1) return step({ ...s, gone, phase: 'done', ending: 'left', winner: sides[0] ?? null }, 'PLAYER_OUT');
    // The tiles of who left go under the stock; in a hand without a stock they are out of the game.
    let n: State = { ...s, gone, stock: s.mode === 'draw' ? [...s.stock, ...s.hands[actor]!] : [], hands: { ...s.hands, [actor]: [] } };
    if (n.phase === 'move' && n.turn === actor) n = pass({ ...n, opener: null, turn: after(n, actor) }, ctx);
    return step(n, 'PLAYER_OUT');
  },

  view(s, viewer): View {
    const { hands, stock, sleeps: _, ...open } = s;
    const mine = viewer ? (hands[viewer] ?? []) : [];
    const moves = s.phase === 'move' && viewer === s.turn ? movesOf(mine, s.ends, s.opener) : [];
    return {
      ...open, mine, counts: Object.fromEntries(s.players.map((p) => [p, hands[p]!.length])), stock: stock.length, moves, mayDraw: s.phase === 'move' && viewer === s.turn && moves.length === 0 && stock.length > 0,
      // What somebody else drew is nobody's business.
      log: s.log.map((e) => (e.kind === 'draw' && e.by !== viewer ? { ...e, tile: undefined } : e)),
    };
  },

  think: (raw, _me, _level, rand) => ((raw as View).phase === 'break' ? 4500 : (raw as View).mayDraw ? 650 : 1000 + rand() * 900 + ((raw as View).chain.length === 0 ? 1800 : 0)),

  bot(raw, me, level, rand): RefAction | null {
    const v = raw as View;
    if (v.phase === 'break') return v.ready.includes(me) ? null : { type: 'next' };
    if (v.phase === 'done' || v.turn !== me) return null;
    if (v.moves.length === 0) return v.mayDraw ? { type: 'draw' } : null;
    return { type: 'lay', ...best(v, me, level, rand) };
  },
};

function again(s: State, ctx: RefereeContext): State {
  const first = s.result && s.result.by >= 0 ? s.sides[s.result.by]!.find((p) => !s.gone.includes(p)) : undefined;
  // Who went out opens the next hand; after a tie the one after the last opener.
  const out = s.log.filter((e) => e.kind === 'hand').at(-1)?.by;
  return deal(s, ctx, (out && !s.gone.includes(out) ? out : first) ?? after(s, s.turn));
}
