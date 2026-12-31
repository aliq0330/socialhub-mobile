import { RuleError, int } from '../../../referee/types.ts';
import type { BotLevel, RefAction, RefereeContext, RefereeGame, Settings, Step } from '../../../referee/types.ts';

import { SPOTS, fly, lead, type Aid, type Spot, type Throw } from './physics.ts';

/**
 * Shoot-out: everybody at the same rack at the same time, five balls each, the last one gold (counts double). The phone sends the throws as they
 * come, several at once when the line is slow; the referee lets every ball fly again.
 */
export const BALLS = 5;
export const COUNT_MS = 3200;
export const CARD_MS = 4200;
/** Between two throws at least this long. */
export const GAP_MS = 380;
/** Late messages of throws made in time still count. */
const GRACE_MS = 1600;
export const FIRE = 3;

export interface Shot { throw: Throw; in: boolean; clean: boolean; points: number; fire: boolean }
export interface HoopsEvent { seq: number; kind: 'rack' | 'shot' | 'card'; by: string; /** Which ball of the rack. */ ball?: number; shot?: Shot }
export interface State {
  players: string[];
  seconds: number;
  aid: Aid;
  moving: 'off' | 'late' | 'always';
  racks: number;
  /** A match of one rack (a game in a chat): which spot, drawn from the seed. */
  spot?: Spot['id'];
  index: number;
  phase: 'play' | 'card' | 'done';
  /** Server time when the throwing starts (after the countdown). */
  begun: number;
  shots: Record<string, Shot[]>;
  /** Baskets in a row. */
  row: Record<string, number>;
  points: Record<string, number>;
  /** Points per rack, for the card. */
  card: Record<string, number[]>;
  made: Record<string, number>;
  thrown: Record<string, number>;
  best: Record<string, number>;
  gone: string[];
  log: HoopsEvent[];
  seq: number;
}
export type View = State;

/** Three racks: near, side, deep. More: all the way round. */
const ROUTES: Readonly<Record<number, readonly Spot['id'][]>> = { 3: ['free', 'left', 'deep'], 5: ['free', 'left', 'right', 'wing', 'deep'], 7: ['free', 'left', 'right', 'wing', 'corner', 'deep', 'logo'] };
/** One rack: any spot from which the first throw may go in. */
const SINGLE: readonly Spot['id'][] = ['free', 'left', 'right', 'wing', 'corner', 'deep'];
export const spotOf = (s: Pick<State, 'racks' | 'index' | 'spot'>): Spot => SPOTS.find((x) => x.id === (s.spot ?? (ROUTES[s.racks] ?? ROUTES[5]!)[s.index]))!;
export const swings = (s: Pick<State, 'moving' | 'racks' | 'index'>): boolean => s.moving === 'always' || (s.moving === 'late' && s.index >= s.racks - 2);
/** Basket 2, without touching anything 3; gold doubles; on fire one more. */
export const worth = (made: boolean, clean: boolean, gold: boolean, fire: boolean): number => (made ? (clean ? 3 : 2) * (gold ? 2 : 1) + (fire ? 1 : 0) : 0);

const log = (s: State, e: Omit<HoopsEvent, 'seq'>): State => ({ ...s, seq: s.seq + 1, log: [...s.log, { ...e, seq: s.seq + 1 }].slice(-24) });
const begin = (s: State, index: number, ctx: RefereeContext): State => log({ ...s, index, phase: 'play', begun: ctx.now + COUNT_MS, shots: Object.fromEntries(s.players.map((p) => [p, []])) }, { kind: 'rack', by: s.players[0]! });

function settle(s: State, rest: number, ctx: RefereeContext, event: string, force = false): Step<State> {
  let n = s;
  let deadline: number | null = s.begun + s.seconds * 1000 + GRACE_MS;
  if (s.phase === 'play' && (force || s.players.every((p) => s.gone.includes(p) || s.shots[p]!.length >= BALLS))) {
    const card = Object.fromEntries(s.players.map((p) => [p, [...s.card[p]!, s.shots[p]!.reduce((a, x) => a + x.points, 0)]]));
    n = log({ ...s, card, phase: s.index + 1 >= s.racks ? 'done' : 'card' }, { kind: 'card', by: s.players[0]! });
    deadline = n.phase === 'done' ? null : ctx.now + rest + CARD_MS;
  }
  return { state: n, phase: n.phase, round: n.index + 1, scores: { ...n.points }, event: n.phase === 'play' ? event : 'CARD', deadline, done: n.phase === 'done' };
}

export const hoopsEngine: RefereeGame<State> = {
  id: 'hoops',

  init(players, settings: Settings, ctx) {
    const zero = () => Object.fromEntries(players.map((p) => [p, 0]));
    const one = Number(settings.racks) === 1;
    const racks = one ? 1 : ROUTES[Number(settings.racks)] ? Number(settings.racks) : 5;
    const s: State = {
      players: [...players], seconds: Number(settings.seconds) || 20, aid: (settings.aid as Aid | undefined) ?? 'normal', moving: (settings.moving as State['moving'] | undefined) ?? 'late', racks, ...(one ? { spot: SINGLE[Math.floor(ctx.rand() * SINGLE.length)]! } : {}), index: 0, phase: 'play', begun: ctx.now,
      shots: {}, row: zero(), points: zero(), card: Object.fromEntries(players.map((p) => [p, []])), made: zero(), thrown: zero(), best: zero(), gone: [], log: [], seq: 0,
    };
    return settle(begin(s, 0, ctx), 0, ctx, 'RACK');
  },

  act(s, actor, a, ctx) {
    if (a.type !== 'shoot') throw new RuleError('invalid_action');
    if (s.phase !== 'play' || !s.shots[actor] || s.gone.includes(actor)) throw new RuleError('wrong_phase');
    const list = a.throws;
    if (!Array.isArray(list) || list.length < 1 || list.length > BALLS) throw new RuleError('invalid_action');
    const have = s.shots[actor]!.length;
    // The same message twice: the ball it starts with is already in the air.
    if (int(a.from, 0, BALLS) !== have) throw new RuleError('duplicate');
    if (have + list.length > BALLS) throw new RuleError('wrong_phase');
    const now = ctx.now - s.begun;
    let n = s;
    let last = s.shots[actor]!.at(-1)?.throw.t ?? -GAP_MS;
    let rest = 0;
    for (const raw of list as readonly (Record<string, unknown> | null)[]) {
      const w: Throw = { side: int(raw?.side, -1000, 1000), power: int(raw?.power, 0, 1000), t: int(raw?.t, 0, 3_600_000) };
      if (w.t < last + GAP_MS || w.t > now + 1500) throw new RuleError('too_fast');
      if (w.t > s.seconds * 1000 + 100) throw new RuleError('time_up');
      last = w.t;
      const r = fly(spotOf(s), w, swings(s), s.aid);
      const ball = n.shots[actor]!.length;
      const fire = n.row[actor]! >= FIRE;
      const shot: Shot = { throw: w, in: r.in, clean: r.clean, fire, points: worth(r.in, r.clean, ball === BALLS - 1, fire) };
      const row = r.in ? n.row[actor]! + 1 : 0;
      const plus = (m: Record<string, number>, k: number) => ({ ...m, [actor]: m[actor]! + k });
      n = log({ ...n, shots: { ...n.shots, [actor]: [...n.shots[actor]!, shot] }, row: { ...n.row, [actor]: row }, points: plus(n.points, shot.points), made: plus(n.made, r.in ? 1 : 0), thrown: plus(n.thrown, 1), best: { ...n.best, [actor]: Math.max(n.best[actor]!, row) } }, { kind: 'shot', by: actor, ball, shot });
      rest = Math.max(rest, w.t + r.time * 1000 - now);
    }
    return settle(n, Math.max(0, Math.min(3000, rest)), ctx, 'SHOT');
  },

  timeout(s, ctx) {
    if (s.phase === 'card') return settle(begin(s, s.index + 1, ctx), 0, ctx, 'RACK');
    return settle(s, 0, ctx, 'TIME', true);
  },

  leave(s, actor, ctx) {
    const gone = [...s.gone, actor];
    if (gone.length < s.players.length - 1) return settle({ ...s, gone }, 0, ctx, 'PLAYER_OUT');
    const last = s.players.find((p) => !gone.includes(p))!;
    const top = Math.max(...s.players.map((p) => s.points[p]!));
    const points = { ...s.points, [last]: Math.max(s.points[last]!, top + 1) };
    return { state: { ...s, gone, points, phase: 'done' }, phase: 'done', round: s.index + 1, scores: points, event: 'PLAYER_OUT', deadline: null, done: true };
  },

  view: (s) => s,

  think(raw, me, level, rand) {
    const first = (raw as View).shots[me]?.length === 0;
    return (first ? COUNT_MS + 500 : 1100) + (level === 'hard' ? 300 : 700) + rand() * 1300;
  },

  bot(raw, me, level, rand): RefAction | null {
    const s = raw as View;
    const mine = s.shots[me];
    if (s.phase !== 'play' || !mine || mine.length >= BALLS || s.gone.includes(me)) return null;
    const t = Math.round((mine.at(-1)?.throw.t ?? -400) + 900 + rand() * 1100);
    if (t > s.seconds * 1000) return null;
    const off = () => rand() + rand() - 1;
    const m = MISS[level];
    const to = lead(spotOf(s), t, swings(s));
    return { type: 'shoot', from: mine.length, throws: [{ side: Math.round(clip(to.side + off() * m.side, 1000)), power: Math.round(500 + clip(to.power - 500 + off() * m.power, 500)), t }] };
  },
};
const MISS: Readonly<Record<BotLevel, { side: number; power: number }>> = { easy: { side: 330, power: 400 }, medium: { side: 220, power: 270 }, hard: { side: 140, power: 170 } };
const clip = (x: number, top: number): number => Math.max(-top, Math.min(top, x));
