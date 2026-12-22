import { RuleError, int } from '../../../referee/types.ts';
import type { BotLevel, RefAction, RefereeContext, RefereeGame, Settings, Step } from '../../../referee/types.ts';

import { ALL, SPOTS, X_MAX, count, roll, slopeOf, type Oil, type Throw } from './physics.ts';
import { complete, points, rowOf } from './score.ts';

/**
 * Bowling: everybody bowls the same frame at the same time, each on their own lane. The phone sends what the hand did (place, direction,
 * strength, spin); the referee rolls the ball again, pin by pin.
 */
export const COUNT_MS = 2600;
export const CARD_MS = 3600;
/** From the last pin at rest until the machine has cleared the deck. */
export const SWEEP_MS = 1500;
const SLACK_MS = 1200;
/** Nobody has bowled for so many frames: the hall is empty. */
const ASLEEP = 2;

export interface Bowl { w: Throw; /** Pins before the ball and after it. */ from: number; left: number; down: number; gutter: boolean; ms: number }
export interface BowlingEvent { seq: number; kind: 'frame' | 'roll' | 'card'; by: string; bowl?: Bowl; ball?: number; what?: 'strike' | 'spare' | 'gutter' | 'split' }
export interface State {
  players: string[];
  frames: number;
  seconds: number;
  oil: Oil;
  rails: boolean;
  index: number;
  phase: 'play' | 'card' | 'done';
  begun: number;
  until: number;
  /** Balls per player and frame. */
  sheet: Record<string, number[][]>;
  /** Pins that stand on each lane now. */
  deck: Record<string, number>;
  /** The lane is busy until then (server time). */
  busy: Record<string, number>;
  strikes: Record<string, number>;
  spares: Record<string, number>;
  best: Record<string, number>;
  gone: string[];
  idle: number;
  log: BowlingEvent[];
  seq: number;
}
export type View = State;

const log = (s: State, e: Omit<BowlingEvent, 'seq'>): State => ({ ...s, seq: s.seq + 1, log: [...s.log, { ...e, seq: s.seq + 1 }].slice(-20) });
export const lastFrame = (s: Pick<State, 'index' | 'frames'>): boolean => s.index === s.frames - 1;
export const finished = (s: Pick<State, 'sheet' | 'index' | 'frames'>, p: string): boolean => complete(s.sheet[p]![s.index]!, lastFrame(s));
/** The head pin is down and what is left does not stand together. */
export function isSplit(left: number): boolean {
  if (left & 1 || count(left) < 2) return false;
  const pins = SPOTS.map((x, i) => ({ x, i })).filter(({ i }) => left & (1 << i));
  const seen = new Set([pins[0]!.i]);
  for (let grew = true; grew;) {
    grew = false;
    for (const a of pins) for (const b of pins) {
      if (seen.has(a.i) || !seen.has(b.i)) continue;
      const [dx, dz] = [a.x[0] - b.x[0], a.x[1] - b.x[1]];
      if (dx * dx + dz * dz < 0.1) { seen.add(a.i); grew = true; }
    }
  }
  return seen.size < pins.length;
}

const begin = (s: State, index: number, ctx: RefereeContext): State => log({
  ...s, index, phase: 'play', begun: ctx.now + (index === 0 ? COUNT_MS : 900), until: ctx.now + (index === 0 ? COUNT_MS : 900) + s.seconds * 1000 * (index === s.frames - 1 ? 1.4 : 1),
  deck: Object.fromEntries(s.players.map((p) => [p, ALL])), busy: Object.fromEntries(s.players.map((p) => [p, 0])),
}, { kind: 'frame', by: s.players[0]! });

function settle(s: State, ctx: RefereeContext, event: string, force = false): Step<State> {
  let n = s;
  let deadline: number | null = s.until + SLACK_MS;
  if (s.phase === 'play' && (force || s.players.every((p) => s.gone.includes(p) || finished(s, p)))) {
    const idle = s.players.some((p) => s.sheet[p]![s.index]!.length > 0) ? 0 : s.idle + 1;
    const over = lastFrame(s) || idle >= ASLEEP;
    n = log({ ...s, idle, phase: over ? 'done' : 'card' }, { kind: 'card', by: s.players[0]! });
    // The last ball is still rolling on somebody's screen.
    const rest = Math.max(0, ...s.players.map((p) => s.busy[p]! - ctx.now));
    deadline = over ? null : ctx.now + Math.min(9000, rest) + CARD_MS;
  }
  return { state: n, phase: n.phase, round: n.index + 1, scores: Object.fromEntries(n.players.map((p) => [p, points(n.sheet[p]!)])), event: n.phase === 'play' ? event : 'CARD', deadline, done: n.phase === 'done' };
}

/** The line that hits a place on the deck: where the ball starts, and the direction. */
export function lineTo(x: number, z: number, start: number): { x: number; aim: number } {
  const from = (start / 1000) * X_MAX;
  return { x: start, aim: Math.round((((x - from) / -z) / slopeOf(1000)) * 1000) };
}
const clip = (v: number, top: number): number => Math.round(Math.max(-top, Math.min(top, v)));

/** The hook that finds the pocket on each oil, worked out on this lane: also what the first hint shows. */
export const POCKET: Readonly<Record<Oil, Throw>> = { house: { x: 0, aim: -480, power: 600, spin: 600 }, sport: { x: 0, aim: -390, power: 600, spin: 600 } };
const MISS: Readonly<Record<BotLevel, number>> = { easy: 230, medium: 95, hard: 34 };

/** Where a computer player sends the ball: into the pocket, or at the pins that are left. */
export function plan(mask: number, oil: Oil): Throw {
  if (mask & 1 && count(mask) > 6) return POCKET[oil];
  const pins = SPOTS.map((x, i) => ({ x, i })).filter(({ i }) => mask & (1 << i));
  const front = pins[0]!;
  // A little beside the front pin, on the side where the others stand.
  const mean = pins.reduce((a, p) => a + p.x[0], 0) / pins.length;
  const side = Math.max(-0.06, Math.min(0.06, (mean - front.x[0]) * 0.5));
  return { ...lineTo(front.x[0] + side, front.x[1], clip(-front.x[0] * 900, 1000)), power: 620, spin: 0 };
}

export const bowlingEngine: RefereeGame<State> = {
  id: 'bowling',

  init(players, settings: Settings, ctx) {
    const each = <T>(f: () => T) => Object.fromEntries(players.map((p) => [p, f()])) as Record<string, T>;
    const frames = [3, 5, 10].includes(Number(settings.frames)) ? Number(settings.frames) : 5;
    const s: State = {
      players: [...players], frames, seconds: Number(settings.seconds) || 40, oil: settings.oil === 'sport' ? 'sport' : 'house', rails: settings.rails === 'on', index: 0, phase: 'play', begun: ctx.now, until: ctx.now,
      sheet: each(() => Array.from({ length: frames }, () => [] as number[])), deck: {}, busy: {}, strikes: each(() => 0), spares: each(() => 0), best: each(() => 0), gone: [], idle: 0, log: [], seq: 0,
    };
    return settle(begin(s, 0, ctx), ctx, 'FRAME');
  },

  act(s, actor, a, ctx) {
    if (a.type !== 'roll') throw new RuleError('invalid_action');
    if (s.phase !== 'play' || !s.sheet[actor] || s.gone.includes(actor)) throw new RuleError('wrong_phase');
    const mine = s.sheet[actor]![s.index]!;
    if (int(a.frame, 0, 9) !== s.index || int(a.ball, 0, 2) !== mine.length) throw new RuleError('duplicate');
    if (finished(s, actor)) throw new RuleError('wrong_phase');
    const w: Throw = { x: int(a.x, -1000, 1000), aim: int(a.aim, -1000, 1000), power: int(a.power, 0, 1000), spin: int(a.spin, -1000, 1000) };
    if (ctx.now < s.begun - SLACK_MS || ctx.now < s.busy[actor]! - SLACK_MS) throw new RuleError('too_fast');
    if (ctx.now > s.until + SLACK_MS) throw new RuleError('time_up');
    const from = s.deck[actor]!;
    const r = roll(w, from, s.oil, s.rails);
    const balls = [...mine, r.down];
    const last = lastFrame(s);
    const strike = from === ALL && r.left === 0;
    const spare = !strike && r.left === 0;
    const what = strike ? 'strike' as const : spare ? 'spare' as const : r.gutter && r.down === 0 ? 'gutter' as const : from === ALL && isSplit(r.left) ? 'split' as const : undefined;
    const ms = Math.round(r.time * 1000);
    const sheet = { ...s.sheet, [actor]: s.sheet[actor]!.map((f, i) => (i === s.index ? balls : f)) };
    const plus = (m: Record<string, number>, on: boolean) => (on ? { ...m, [actor]: m[actor]! + 1 } : m);
    const n = log({
      ...s, sheet, deck: { ...s.deck, [actor]: r.left === 0 && last ? ALL : r.left }, busy: { ...s.busy, [actor]: Math.max(ctx.now, s.busy[actor]!, s.begun) + ms + SWEEP_MS },
      // Whoever still has a ball in time gets the time for it.
      until: complete(balls, last) ? s.until : Math.max(s.until, ctx.now + ms + SWEEP_MS + 12_000),
      strikes: plus(s.strikes, strike), spares: plus(s.spares, spare), best: { ...s.best, [actor]: Math.max(s.best[actor]!, rowOf(sheet[actor]!)) },
    }, { kind: 'roll', by: actor, ball: mine.length, bowl: { w, from, left: r.left, down: r.down, gutter: r.gutter, ms }, ...(what ? { what } : {}) });
    return settle(n, ctx, strike ? 'STRIKE' : spare ? 'SPARE' : 'ROLL');
  },

  timeout(s, ctx) {
    if (s.phase === 'card') return settle(begin(s, s.index + 1, ctx), ctx, 'FRAME');
    // Balls that were not bowled in time count nothing.
    const sheet = Object.fromEntries(s.players.map((p) => [p, s.sheet[p]!.map((f, i) => (i === s.index && !complete(f, lastFrame(s)) && f.length > 0 ? (lastFrame(s) && f.length === 2 ? [...f, 0] : f[0] === 10 ? [...f, 0, 0] : [...f, 0]) : f))]));
    return settle({ ...s, sheet }, ctx, 'TIME', true);
  },

  leave(s, actor, ctx) {
    const gone = [...s.gone, actor];
    if (gone.length < s.players.length - 1) return settle({ ...s, gone }, ctx, 'PLAYER_OUT');
    const last = s.players.find((p) => !gone.includes(p))!;
    const scores = Object.fromEntries(s.players.map((p) => [p, points(s.sheet[p]!)]));
    scores[last] = Math.max(scores[last]!, Math.max(...Object.values(scores)) + 1);
    return { state: { ...s, gone, phase: 'done' }, phase: 'done', round: s.index + 1, scores, event: 'PLAYER_OUT', deadline: null, done: true };
  },

  view: (s) => s,

  think(raw, me, level, rand) {
    const s = raw as View;
    const first = s.sheet[me]?.[s.index]?.length === 0;
    return (first ? 2600 : 7200) + (level === 'hard' ? 400 : 1100) + rand() * 2200;
  },

  bot(raw, me, level, rand): RefAction | null {
    const s = raw as View;
    if (s.phase !== 'play' || !s.sheet[me] || s.gone.includes(me) || finished(s, me)) return null;
    const off = () => rand() + rand() - 1;
    const to = plan(s.deck[me]!, s.oil);
    const m = MISS[level];
    return { type: 'roll', frame: s.index, ball: s.sheet[me]![s.index]!.length, x: clip(to.x + off() * m, 1000), aim: clip(to.aim + off() * m * 1.6, 1000), power: Math.max(0, clip(to.power + off() * m * 2, 1000)), spin: clip(to.spin + off() * m, 1000) };
  },
};
