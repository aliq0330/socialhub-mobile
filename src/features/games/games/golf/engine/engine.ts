import { RuleError, int, shuffled } from '../../../referee/types.ts';
import type { BotLevel, RefAction, RefereeContext, RefereeGame, Settings, Step } from '../../../referee/types.ts';

import { HOLES, type Hole, type HoleId, type P2 } from './holes.ts';
import { CUP, TURN, powerFor, roll, sees, type Putt } from './physics.ts';

/**
 * Mini golf, everybody at once: each player putts their own ball, sees the others' balls and never waits. A putt says where and how hard and which
 * moment of the moving parts the player saw; the referee rolls it.
 */
export const LIMIT = 8;
export const CARD_MS = 6500;
/** How far the moment a player saw may differ from the referee's clock (slow lines). */
const LATE = 2500;

export interface Lie { x: number; z: number; strokes: number; done: boolean; /** When the ball lies still again (ms since the hole began). */ until: number }
export interface GolfEvent {
  seq: number;
  kind: 'hole' | 'putt' | 'card';
  by: string;
  putt?: Putt;
  from?: P2;
  to?: P2;
  out?: 'cup' | 'water' | null;
  time?: number;
  strokes?: number;
  /** Lifted the ball after the last allowed stroke. */
  up?: boolean;
}
export interface State {
  players: string[];
  seconds: number;
  course: HoleId[];
  index: number;
  phase: 'play' | 'card' | 'done';
  /** Server time when the hole began. */
  begun: number;
  lies: Record<string, Lie>;
  /** Strokes per hole; LIMIT + 1 = never in. */
  card: Record<string, number[]>;
  gone: string[];
  log: GolfEvent[];
  seq: number;
}
export type View = State;

const BY_ID = new Map<string, Hole>(HOLES.map((h) => [h.id, h]));
export const holeOf = (s: Pick<State, 'course' | 'index'>): Hole => BY_ID.get(s.course[s.index]!)!;
export const parOf = (id: string): number => BY_ID.get(id)!.par;
const log = (s: State, e: Omit<GolfEvent, 'seq'>): State => ({ ...s, seq: s.seq + 1, log: [...s.log, { ...e, seq: s.seq + 1 }].slice(-16) });
/** Fewer strokes are worth more points: 8 for a hole in one, 0 for a ball that never went in. */
export const pointsOf = (strokes: readonly number[]): number => strokes.reduce((a, n) => a + (LIMIT + 1 - n), 0);

function begin(s: State, index: number, ctx: RefereeContext): State {
  const h = BY_ID.get(s.course[index]!)!;
  return log({ ...s, index, phase: 'play', begun: ctx.now, lies: Object.fromEntries(s.players.map((p) => [p, { x: h.tee[0], z: h.tee[1], strokes: 0, done: s.gone.includes(p), until: 0 }])) }, { kind: 'hole', by: s.players[0]! });
}

/** Ends the hole when nobody plays any more. `rest` = ms the last ball still rolls. */
function settle(s: State, rest: number, ctx: RefereeContext, event: string, force = false): Step<State> {
  let n = s;
  let deadline: number | null = s.begun + s.seconds * 1000;
  if (s.phase === 'play' && (force || s.players.every((p) => s.lies[p]!.done))) {
    const card = Object.fromEntries(s.players.map((p) => [p, [...s.card[p]!, s.lies[p]!.done && s.lies[p]!.strokes <= LIMIT && !s.gone.includes(p) ? s.lies[p]!.strokes : LIMIT + 1]]));
    n = log({ ...s, card, phase: s.index + 1 >= s.course.length ? 'done' : 'card' }, { kind: 'card', by: s.players[0]! });
    deadline = n.phase === 'done' ? null : ctx.now + rest + CARD_MS;
  }
  return { state: n, phase: n.phase, round: n.index + 1, scores: Object.fromEntries(n.players.map((p) => [p, pointsOf(n.card[p]!)])), event: n.phase === 'play' ? event : 'CARD', deadline, done: n.phase === 'done' };
}

export const golfEngine: RefereeGame<State> = {
  id: 'golf',

  init(players, settings: Settings, ctx) {
    const count = Number(settings.holes) || 6;
    const level = String(settings.course ?? 'mixed');
    const pool = level === 'easy' ? HOLES.filter((h) => h.level < 3) : level === 'hard' ? HOLES.filter((h) => h.level > 1) : HOLES;
    // Drawn by lot, then played from the easy ones to the hard ones.
    const course = shuffled(pool, ctx.rand).slice(0, Math.min(count, pool.length)).sort((a, b) => a.level - b.level).map((h) => h.id);
    // A longer round than there are holes of this kind goes on with the others.
    for (const h of HOLES) if (course.length < count && !course.includes(h.id)) course.push(h.id);
    const s: State = { players: [...players], seconds: Number(settings.seconds) || 75, course, index: 0, phase: 'play', begun: ctx.now, lies: {}, card: Object.fromEntries(players.map((p) => [p, []])), gone: [], log: [], seq: 0 };
    return settle(begin(s, 0, ctx), 0, ctx, 'HOLE');
  },

  act(s, actor, a, ctx) {
    if (a.type !== 'putt') throw new RuleError('invalid_action');
    if (s.phase !== 'play') throw new RuleError('wrong_phase');
    const lie = s.lies[actor];
    if (!lie || lie.done) throw new RuleError('wrong_phase');
    const now = ctx.now - s.begun;
    if (now < lie.until - 700) throw new RuleError('too_fast');
    const seen = a.tick === undefined ? now : int(a.tick, 0, 3_600_000);
    const putt: Putt = { angle: int(a.angle, 0, TURN - 1), power: int(a.power, 1, 100), tick: Math.round(Math.min(now + LATE, Math.max(0, now - LATE, seen))) };
    const from: P2 = [lie.x, lie.z];
    const r = roll(holeOf(s), from, putt);
    // Out of the water the ball comes back to where it was hit, for one stroke more.
    const strokes = lie.strokes + (r.out === 'water' ? 2 : 1);
    const up = r.out !== 'cup' && strokes >= LIMIT;
    const at = r.out === 'water' ? from : r.at;
    const next: Lie = { x: at[0], z: at[1], strokes: up ? LIMIT + 1 : strokes, done: up || r.out === 'cup', until: Math.round(now + r.time * 1000) };
    return settle(log({ ...s, lies: { ...s.lies, [actor]: next } }, { kind: 'putt', by: actor, putt, from, to: at, out: r.out, time: r.time, strokes: next.strokes, up }), r.time * 1000, ctx, 'PUTT');
  },

  timeout(s, ctx) {
    if (s.phase === 'card') return settle(begin(s, s.index + 1, ctx), 0, ctx, 'HOLE');
    return settle(s, 0, ctx, 'TIME', true);
  },

  leave(s, actor, ctx) {
    const gone = [...s.gone, actor];
    const lies = { ...s.lies, [actor]: { ...s.lies[actor]!, strokes: LIMIT + 1, done: true } };
    const n = { ...s, gone, lies };
    if (gone.length < s.players.length - 1) return settle(n, 0, ctx, 'PLAYER_OUT');
    // The last one left does not have to go round alone.
    const last = s.players.find((p) => !gone.includes(p))!;
    const best = Math.max(...s.players.map((p) => pointsOf(s.card[p]!)));
    return { state: { ...n, phase: 'done' }, phase: 'done', round: s.index + 1, scores: Object.fromEntries(s.players.map((p) => [p, pointsOf(s.card[p]!) + (p === last ? best + 1 : 0)])), event: 'PLAYER_OUT', deadline: null, done: true };
  },

  view: (s) => s,

  think(raw, me, level, rand) {
    const last = [...(raw as View).log].reverse().find((e) => e.kind === 'putt' && e.by === me);
    return (last?.time ?? 1.5) * 1000 + (level === 'hard' ? 900 : 1500) + rand() * 1900;
  },

  bot(raw, me, level, rand): RefAction | null {
    const s = raw as View;
    const lie = s.lies[me];
    if (s.phase !== 'play' || !lie || lie.done) return null;
    return { type: 'putt', ...aim(holeOf(s), [lie.x, lie.z], level, rand) };
  },
};

/* ---------------------------------------------------------------- the computer's eye */

const MISS: Readonly<Record<BotLevel, { angle: number; power: number; tries: number }>> = { easy: { angle: 0.1, power: 0.22, tries: 3 }, medium: { angle: 0.05, power: 0.1, tries: 7 }, hard: { angle: 0.012, power: 0.03, tries: 14 } };

/** How much of the way is still to go from a point: over the corners it can see. */
export function leftFrom(h: Hole, at: P2): number {
  let best = Infinity;
  h.way.forEach((w, i) => {
    let far = Math.hypot(w[0] - at[0], w[1] - at[1]) + (sees(h, at, w) ? 0 : 2.5);
    for (let k = i + 1; k < h.way.length; k += 1) far += Math.hypot(h.way[k]![0] - h.way[k - 1]![0], h.way[k]![1] - h.way[k - 1]![1]);
    best = Math.min(best, far);
  });
  return best;
}

function aim(h: Hole, from: P2, level: BotLevel, rand: () => number): { angle: number; power: number } {
  const m = MISS[level];
  // The farthest corner in sight.
  let goal = h.way[0]!;
  for (const w of h.way) if (sees(h, from, w)) goal = w;
  const base = Math.atan2(goal[1] - from[1], goal[0] - from[0]);
  const far = Math.hypot(goal[0] - from[0], goal[1] - from[1]);
  const isCup = goal === h.way.at(-1);
  let best = { angle: 0, power: 30 };
  let value = Infinity;
  const steep = (h.ramps?.length ?? 0) + (h.hills?.length ?? 0) > 0;
  for (let i = 0; i < m.tries; i += 1) {
    const angle = base + (i === 0 ? 0 : (rand() - 0.5) * (i % 2 ? 0.12 : 0.5));
    const power = Math.min(100, Math.max(6, powerFor(far + (isCup ? 0.25 : 0.1)) * (i === 0 ? 1 : 0.85 + rand() * (steep ? 0.9 : 0.4))));
    const putt = { angle: turns(angle), power: Math.round(power), tick: Math.round(rand() * 20_000) };
    const r = roll(h, from, putt);
    const v = r.out === 'cup' ? -1 : r.out === 'water' ? 20 : leftFrom(h, r.at) + (Math.hypot(r.at[0] - h.cup[0], r.at[1] - h.cup[1]) < CUP * 3 ? -0.2 : 0);
    if (v < value) { value = v; best = { angle, power }; }
    if (v < 0) break;
  }
  const off = () => rand() + rand() - 1;
  return { angle: turns(best.angle + off() * m.angle), power: Math.round(Math.min(100, Math.max(1, best.power * (1 + off() * m.power)))) };
}
const turns = (a: number): number => ((Math.round((a / (2 * Math.PI)) * TURN) % TURN) + TURN) % TURN;
