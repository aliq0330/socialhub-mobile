import { RuleError, int } from '../../../referee/types.ts';
import type { BotLevel, RefAction, RefereeContext, RefereeGame, Settings, Step } from '../../../referee/types.ts';

import { FOOT_X, HALF_X, HALF_Z, HEAD_X, MOUTHS, POCKETS, R, TURN, isFree, play, spotFor, type Hit, type Layout, type Shot } from './physics.ts';

/**
 * Pool for two: eight-ball or nine-ball. A move is a stroke (direction, strength, where the tip meets the ball); the referee plays it on its own
 * table and every phone shows the same stroke from the same balls.
 */
export const RACK_MS = 7000;
export type Foul = 'scratch' | 'none' | 'wrong' | 'rail' | 'time' | null;
export type Kind = 'solid' | 'stripe';

export interface PoolEvent {
  seq: number;
  kind: 'rack' | 'shot' | 'foul' | 'groups' | 'frame' | 'time';
  by: string;
  shot?: Shot;
  /** The table when the cue met the ball. */
  before?: Layout;
  /** Seconds the balls rolled. */
  time?: number;
  sunk?: number[];
  foul?: Foul;
  group?: Kind;
  why?: 'eight' | 'early' | 'nine' | 'left';
}

export interface State {
  players: string[];
  mode: 'eight' | 'nine';
  target: number;
  seconds: number;
  call: boolean;
  guide: string;
  frame: number;
  breaker: number;
  wins: Record<string, number>;
  phase: 'break' | 'play' | 'rack' | 'done';
  turn: string;
  layout: Layout;
  /** The one who shoots may put the cue ball anywhere (behind the line at the break). */
  hand: boolean;
  groups: Record<string, Kind> | null;
  winner: string | null;
  /** How long the last stroke lasted; nobody's time runs meanwhile. */
  rolled: number;
  idle: number;
  gone: string[];
  log: PoolEvent[];
  seq: number;
}
export type View = State;

export const kindOf = (ball: number): Kind | null => (ball >= 1 && ball <= 7 ? 'solid' : ball >= 9 ? 'stripe' : null);
const other = (s: Pick<State, 'players'>, p: string): string => s.players.find((x) => x !== p)!;
const log = (s: State, e: Omit<PoolEvent, 'seq'>): State => ({ ...s, seq: s.seq + 1, log: [...s.log, { ...e, seq: s.seq + 1 }].slice(-8) });
const round = (x: number): number => Math.round(x * 1e5) / 1e5;

/** Balls of a group that are still on the table. */
export const left = (layout: Layout, kind: Kind): number[] => layout.flatMap((p, i) => (p && kindOf(i) === kind ? [i] : []));

/** The balls this player may hit first. */
export function legal(s: Pick<State, 'mode' | 'layout' | 'groups' | 'phase'>, p: string): number[] {
  const on = s.layout.flatMap((q, i) => (q && i > 0 ? [i] : []));
  if (s.mode === 'nine') return on.slice(0, 1);
  if (s.phase === 'break') return on;
  if (!s.groups) return on.filter((i) => i !== 8);
  const mine = left(s.layout, s.groups[p]!);
  return mine.length > 0 ? mine : on.filter((i) => i === 8);
}

function rack(mode: State['mode'], rand: () => number): Layout {
  const n = mode === 'eight' ? 16 : 10;
  const layout: Layout = Array.from({ length: n }, () => null);
  const pick = (ids: number[]) => ids.splice(Math.floor(rand() * ids.length), 1)[0]!;
  const rows = mode === 'eight' ? [1, 2, 3, 4, 5] : [1, 2, 3, 2, 1];
  const order: number[] = [];
  if (mode === 'nine') {
    const rest = [2, 3, 4, 5, 6, 7, 8];
    for (let i = 0; i < 9; i += 1) order.push(i === 0 ? 1 : i === 4 ? 9 : pick(rest));
  } else {
    // The eight in the middle, one of each group in the back corners.
    const solids = [1, 2, 3, 4, 5, 6, 7];
    const stripes = [9, 10, 11, 12, 13, 14, 15];
    const corners = rand() < 0.5 ? [pick(solids), pick(stripes)] : [pick(stripes), pick(solids)];
    const rest = [...solids, ...stripes];
    for (let i = 0; i < 15; i += 1) order.push(i === 4 ? 8 : i === 10 ? corners[0]! : i === 14 ? corners[1]! : pick(rest));
  }
  const gap = R * 1.004;
  let k = 0;
  rows.forEach((count, row) => {
    for (let i = 0; i < count; i += 1) {
      const jig = () => (rand() - 0.5) * 0.00006;
      layout[order[k]!] = [round(FOOT_X + row * gap * 1.7320508 + jig()), round((2 * i - count + 1) * gap + jig())];
      k += 1;
    }
  });
  layout[0] = [HEAD_X, 0];
  return layout;
}

const start = (s: State, ctx: RefereeContext): State => log({ ...s, frame: s.frame + 1, phase: 'break', turn: s.players[(s.breaker + s.frame) % 2]!, layout: rack(s.mode, ctx.rand), hand: true, groups: null, winner: null, rolled: 0 }, { kind: 'rack', by: s.players[(s.breaker + s.frame) % 2]! });

function step(s: State, ctx: RefereeContext, event: string): Step<State> {
  const wait = s.rolled * 1000 + (s.phase === 'rack' ? RACK_MS : s.seconds * 1000 + 600);
  return { state: s, phase: s.phase, round: s.frame, scores: { ...s.wins }, event, deadline: s.phase === 'done' ? null : ctx.now + wait, done: s.phase === 'done' };
}

function win(s: State, p: string, why: PoolEvent['why']): State {
  const n = log({ ...s, winner: p, wins: { ...s.wins, [p]: s.wins[p]! + 1 }, phase: 'rack' }, { kind: 'frame', by: p, why });
  return n.wins[p]! >= s.target ? { ...n, phase: 'done' } : n;
}

/** Everything a stroke means. */
function judge(s0: State, me: string, shot: Shot, before: Layout, call: number | null): State {
  const out = play(before, shot);
  const breaking = s0.phase === 'break';
  const hits: Hit[] = out.hits;
  const sunk = hits.filter((h) => h.kind === 'pocket').map((h) => h.a);
  const first = hits.find((h) => h.kind === 'ball' && h.a === 0)?.b ?? null;
  const at = hits.findIndex((h) => h.kind === 'ball' && h.a === 0);
  const may = legal(s0, me);
  const rail = at >= 0 && hits.slice(at + 1).some((h) => h.kind !== 'ball');
  const foul: Foul = sunk.includes(0) ? 'scratch' : first === null ? 'none' : !may.includes(first) ? 'wrong' : !rail ? 'rail' : null;
  let s = log({ ...s0, layout: out.layout, rolled: out.time, hand: false, idle: 0, phase: 'play' }, { kind: 'shot', by: me, shot, before, time: out.time, sunk, foul });
  const foe = other(s, me);
  const good = sunk.filter((b) => b !== 0);

  if (s.mode === 'nine') {
    if (good.includes(9)) {
      if (!foul) return win(s, me, 'nine');
      s = { ...s, layout: s.layout.map((p, i) => (i === 9 ? spotFor(s.layout, FOOT_X, 9) : p)) };
    }
    return pass(s, me, foe, foul, good.length > 0);
  }
  if (good.includes(8)) {
    if (breaking) s = { ...s, layout: s.layout.map((p, i) => (i === 8 ? spotFor(s.layout, FOOT_X, 8) : p)) };
    else {
      const ready = s0.groups !== null && left(before, s0.groups[me]!).length === 0;
      const where = hits.find((h) => h.kind === 'pocket' && h.a === 8)!.b;
      return ready && !foul && (!s.call || call === where) ? win(s, me, 'eight') : win(s, foe, 'early');
    }
  }
  const own = good.filter((b) => b !== 8);
  if (!breaking && !s.groups && !foul && own.length > 0) {
    const kind = kindOf(own[0]!)!;
    s = log({ ...s, groups: { [me]: kind, [foe]: kind === 'solid' ? 'stripe' : 'solid' } }, { kind: 'groups', by: me, group: kind });
  }
  const mine = s.groups ? own.some((b) => kindOf(b) === s.groups![me]) : own.length > 0;
  return pass(s, me, foe, foul, mine);
}

function pass(s: State, me: string, foe: string, foul: Foul, again: boolean): State {
  if (foul) {
    const layout = s.layout.slice();
    if (!layout[0]) layout[0] = spotFor(layout, HEAD_X, 0);
    return log({ ...s, layout, turn: foe, hand: true }, { kind: 'foul', by: me, foul });
  }
  return { ...s, turn: again ? me : foe };
}

export const poolEngine: RefereeGame<State> = {
  id: 'pool',

  init(players, settings: Settings, ctx) {
    const s: State = {
      players: [...players], mode: settings.mode === 'nine' ? 'nine' : 'eight', target: Number(settings.frames) || 1, seconds: Number(settings.seconds) || 40, call: settings.call === 'on', guide: String(settings.guide ?? 'long'), frame: 0, breaker: ctx.rand() < 0.5 ? 0 : 1,
      wins: Object.fromEntries(players.map((p) => [p, 0])), phase: 'break', turn: players[0]!, layout: [], hand: true, groups: null, winner: null, rolled: 0, idle: 0, gone: [], log: [], seq: 0,
    };
    return step(start(s, ctx), ctx, 'RACK');
  },

  act(s, actor, a, ctx) {
    if (a.type !== 'shoot') throw new RuleError('invalid_action');
    if (s.phase !== 'break' && s.phase !== 'play') throw new RuleError('wrong_phase');
    if (actor !== s.turn) throw new RuleError('not_your_turn');
    const shot: Shot = { angle: int(a.angle, 0, TURN - 1), power: int(a.power, 1, 100), side: int(a.side, -100, 100), top: int(a.top, -100, 100) };
    if (shot.side * shot.side + shot.top * shot.top > 10_100) throw new RuleError('invalid_action');
    let before = s.layout;
    if (a.x !== undefined || a.z !== undefined) {
      if (!s.hand) throw new RuleError('illegal_move');
      const x = int(a.x, -127_000, 127_000) / 1e5;
      const z = int(a.z, -63_500, 63_500) / 1e5;
      if (!isFree(s.layout, x, z, 0) || (s.phase === 'break' && x > HEAD_X + 1e-6)) throw new RuleError('illegal_move');
      before = s.layout.map((p, i) => (i === 0 ? [x, z] : p));
    }
    const n = judge(s, actor, shot, before, a.pocket === undefined ? null : int(a.pocket, 0, 5));
    return step(n, ctx, n.phase === 'rack' || n.phase === 'done' ? 'FRAME' : 'SHOT');
  },

  timeout(s, ctx) {
    if (s.phase === 'rack') return step(start(s, ctx), ctx, 'RACK');
    const idle = s.idle + 1;
    // Nobody has touched a cue for six turns.
    if (idle >= 6) return step({ ...s, idle, phase: 'done' }, ctx, 'ABANDONED');
    const n = log({ ...s, idle, rolled: 0, hand: true, turn: other(s, s.turn) }, { kind: 'time', by: s.turn, foul: 'time' });
    return { ...step(n, ctx, 'TIME'), slept: s.turn };
  },

  leave(s, actor, ctx) {
    const p = other(s, actor);
    return step({ ...log({ ...s, gone: [...s.gone, actor], rolled: 0, winner: p }, { kind: 'frame', by: p, why: 'left' }), wins: { ...s.wins, [p]: Math.max(s.wins[p]!, s.wins[actor]! + 1) }, phase: 'done' }, ctx, 'PLAYER_OUT');
  },

  view: (s) => s,

  // The balls are still rolling on the screen when the turn changes.
  think: (raw, _me, level, rand) => (raw as View).rolled * 1000 + (level === 'hard' ? 1700 : 2300) + rand() * 1600,

  bot(raw, me, level, rand): RefAction | null {
    const s = raw as View;
    if ((s.phase !== 'break' && s.phase !== 'play') || s.turn !== me) return null;
    const known = plans.get(s);
    if (known) return known;
    const move = plan(s, me, level, rand);
    plans.set(s, move);
    return move;
  },
};
const plans = new WeakMap<View, RefAction>();

/* ---------------------------------------------------------------- the computer's eye */

const ERROR: Readonly<Record<BotLevel, number>> = { easy: 1.5, medium: 0.55, hard: 0.1 };
const turns = (x: number, z: number): number => { const a = Math.atan2(z, x) / (2 * Math.PI); return Math.round((a < 0 ? a + 1 : a) * TURN) % TURN; };

/** Nothing stands within a ball's width of the way from a to b. */
export function clear(layout: Layout, ax: number, az: number, bx: number, bz: number, skip: readonly number[], room = 2 * R * 0.985): boolean {
  const dx = bx - ax;
  const dz = bz - az;
  const q = dx * dx + dz * dz || 1e-9;
  return layout.every((p, i) => {
    if (!p || skip.includes(i)) return true;
    const k = Math.min(1, Math.max(0, ((p[0] - ax) * dx + (p[1] - az) * dz) / q));
    return Math.hypot(p[0] - ax - dx * k, p[1] - az - dz * k) >= room;
  });
}

interface Idea { ball: number; pocket: number; angle: number; power: number; score: number }

/** Every direct pot from this place, the easiest first. */
export function pots(layout: Layout, targets: readonly number[]): Idea[] {
  const cue = layout[0]!;
  const out: Idea[] = [];
  for (const ball of targets) {
    const [bx, bz] = layout[ball]!;
    MOUTHS.forEach((m, pocket) => {
      const ox = m.x - bx;
      const oz = m.z - bz;
      const far = Math.hypot(ox, oz);
      const gx = bx - (ox / far) * 2 * R;
      const gz = bz - (oz / far) * 2 * R;
      if (Math.abs(gx) > HALF_X - R || Math.abs(gz) > HALF_Z - R) return;
      const wx = gx - cue[0];
      const wz = gz - cue[1];
      const way = Math.hypot(wx, wz);
      if (way < 1e-3) return;
      const cut = (wx * ox + wz * oz) / (way * far);
      if (cut < 0.22) return;
      // A side pocket is open only from in front, a corner best along its diagonal.
      const face = m.x === 0 ? Math.abs(oz) / far : Math.abs(ox * POCKETS[pocket]!.x + oz * POCKETS[pocket]!.z * 2) / (far * Math.hypot(POCKETS[pocket]!.x, POCKETS[pocket]!.z * 2));
      if (face < (m.x === 0 ? 0.55 : 0.5)) return;
      if (!clear(layout, cue[0], cue[1], gx, gz, [0, ball]) || !clear(layout, bx, bz, m.x, m.z, [0, ball])) return;
      const need = (far + 0.35) / (cut * cut) + way * 0.75;
      out.push({ ball, pocket, angle: turns(wx, wz), power: Math.round(Math.min(88, 24 + need * 15)), score: (cut * face) / (0.35 + far * 0.8 + way * 0.45) });
    });
  }
  return out.sort((a, b) => b.score - a.score);
}

function plan(s: View, me: string, level: BotLevel, rand: () => number): RefAction {
  const miss = () => Math.round((rand() + rand() - 1) * ERROR[level] * (TURN / 360));
  const give = (i: Omit<Idea, 'score' | 'ball'> & { top?: number }, place?: [number, number]): RefAction => ({
    type: 'shoot', angle: (((i.angle + miss()) % TURN) + TURN) % TURN, power: Math.min(100, Math.max(1, Math.round(i.power * (1 + (rand() - 0.5) * (level === 'hard' ? 0.04 : 0.14))))), side: 0, top: i.top ?? 0, pocket: i.pocket,
    ...(place ? { x: Math.round(place[0] * 1e5), z: Math.round(place[1] * 1e5) } : {}),
  });
  if (s.phase === 'break') {
    const z = round((rand() - 0.5) * 0.5);
    return give({ angle: turns(FOOT_X - HEAD_X, -z), power: level === 'easy' ? 78 : 94, pocket: 0 }, [HEAD_X, z]);
  }
  const targets = legal(s, me);
  let layout = s.layout;
  let place: [number, number] | undefined;
  if (s.hand) {
    // Straight behind the easiest ball.
    let best = -1;
    for (const ball of targets) for (const m of MOUTHS) {
      const [bx, bz] = layout[ball]!;
      const far = Math.hypot(m.x - bx, m.z - bz);
      for (const d of [0.22, 0.4]) {
        const x = round(bx - ((m.x - bx) / far) * d);
        const z = round(bz - ((m.z - bz) / far) * d);
        if (!isFree(layout, x, z, 0)) continue;
        const idea = pots(layout.map((p, i) => (i === 0 ? [x, z] : p)), [ball])[0];
        if (idea && idea.score > best) { best = idea.score; place = [x, z]; }
      }
    }
    if (place) { const at = place; layout = layout.map((p, i) => (i === 0 ? at : p)); }
  }
  const ideas = pots(layout, targets).slice(0, level === 'easy' ? 2 : 4);
  const tops = level === 'easy' ? [0] : [0, -45, 40];
  let chosen: { angle: number; power: number; pocket: number; top: number } | null = null;
  let value = -1e9;
  for (const i of ideas) for (const top of tops) {
    const r = play(layout, { angle: i.angle, power: i.power, side: 0, top });
    const sunk = r.hits.filter((h) => h.kind === 'pocket').map((h) => h.a);
    const early = s.mode === 'eight' && sunk.includes(8) && !targets.includes(8);
    let v = sunk.includes(0) || early ? -5 : sunk.includes(i.ball) ? 3 : 0;
    if (v > 0 && level !== 'easy') {
      // Where the cue ball stops matters for the next stroke.
      const next = s.mode === 'nine' ? targets.filter((t) => r.layout[t]).concat(r.layout.findIndex((p, k) => k > 0 && p !== null)) : targets.filter((t) => r.layout[t]);
      const go = next.length > 0 ? pots(r.layout, next.filter((t) => t > 0 && r.layout[t]))[0]?.score ?? 0 : 1;
      v += Math.min(1.5, go);
    }
    v += i.score * 0.5;
    if (v > value) { value = v; chosen = { ...i, top }; }
    if (top === 0 && v < 1 && level === 'medium') break;
  }
  if (chosen && value > 0) return give(chosen, place);
  // No pot: reach a legal ball, straight or over a cushion, and leave nothing behind.
  const cue = layout[0]!;
  let safe = { angle: 0, power: 42, pocket: 0, top: 0 };
  value = -1e9;
  const tries: number[] = [];
  for (const t of targets) { const [x, z] = layout[t]!; const base = turns(x - cue[0], z - cue[1]); const wide = Math.round((Math.asin(Math.min(1, (1.5 * R) / Math.hypot(x - cue[0], z - cue[1]))) / (2 * Math.PI)) * TURN); tries.push(base, base + wide, base - wide); }
  while (tries.length < (level === 'easy' ? 8 : 18)) tries.push(Math.floor(rand() * TURN));
  for (const raw of tries.slice(0, 24)) {
    const angle = ((raw % TURN) + TURN) % TURN;
    const power = 34 + Math.floor(rand() * 26);
    const r = play(layout, { angle, power, side: 0, top: 0 });
    const first = r.hits.find((h) => h.kind === 'ball' && h.a === 0)?.b;
    const sunk = r.hits.filter((h) => h.kind === 'pocket').map((h) => h.a);
    const v = (first !== undefined && targets.includes(first) ? 4 : 0) - (sunk.includes(0) ? 6 : 0) - (sunk.includes(8) && !targets.includes(8) ? 20 : 0) + sunk.length * 0.5 + rand() * 0.3;
    if (v > value) { value = v; safe = { angle, power, pocket: 0, top: 0 }; }
  }
  return give(safe, place);
}
