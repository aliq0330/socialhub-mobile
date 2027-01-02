import { HZ, note } from '../../../kit/arena/types.ts';
import type { HeadState, Man } from './sim.ts';

/**
 * What a player may choose two of before the match. All are free for everybody, run on the energy bar and come from a street in the neighbourhood; the
 * rival sees each of them coming. A player's choice travels inside the input until the kick-off, so the server needs no message of its own.
 */
export const SKILLS = ['super', 'echo', 'kite', 'rug', 'cushion', 'umbrella', 'line', 'hop', 'spring'] as const;
export type Skill = (typeof SKILLS)[number];
export type Pair = [first: number, second: number];
export const DEFAULT_PAIR: Readonly<Pair> = [0, 1];
export const COST = 60;
export const costOf = (id: number): number => (id === 0 ? 100 : COST);
const S = (seconds: number): number => Math.round(seconds * HZ);
/** How long each one lasts, in steps. */
export const LASTS: Readonly<Record<Exclude<Skill, 'super'>, number>> = { echo: S(1.5), kite: S(3), rug: S(0.8), cushion: S(5), umbrella: S(4.5), line: S(5), hop: S(5), spring: S(6) };
/** Where the sheet hangs: metres from the middle towards the own goal, from and to which height. */
export const LINE = { x: 3.1, low: 1.85, high: 3.6 } as const;
export const CUSHION = { half: 0.62, high: 0.34 } as const;

/** Something that is going on: which one, steps left, and two numbers of its own. */
export type Active = [id: number, left: number, a: number, b: number];
export const activeOf = (m: Pick<Man, 'on'>, name: Skill): Active | undefined => { const id = SKILLS.indexOf(name); return m.on?.find((x) => x[0] === id); };

/* The choice as a part of the input: 0 = says nothing (an app from before the skills). */
export const CHOICE = 128;
export const MOST_INPUT = CHOICE * (SKILLS.length * SKILLS.length + 1);
export const choiceOf = (p: Readonly<Pair>): number => CHOICE * (1 + p[0] + p[1] * SKILLS.length);
export function pairOf(input: number): Pair | null {
  const n = Math.floor(input / CHOICE) - 1;
  if (n < 0) return null;
  return [n % SKILLS.length, Math.floor(n / SKILLS.length)];
}
/** The same twice, or something unknown, is no choice. */
export const isPair = (p: Readonly<Pair> | null): p is Pair => p !== null && p[0] !== p[1] && SKILLS[p[0]] !== undefined && SKILLS[p[1]] !== undefined;

const at = (name: Skill): number => SKILLS.indexOf(name);

/** A press on one of the two buttons; the super shot itself stays with the rules of the match. */
export function playSkill(s: HeadState, n: 0 | 1, id: number): void {
  const m = s.men[n];
  const look = n === 0 ? 1 : -1;
  const name = SKILLS[id]!;
  const kite = name === 'kite' ? activeOf(m, 'kite') : undefined;
  if (kite) { pull(s, n); m.on = m.on!.filter((x) => x !== kite); return; }
  if (m.energy < COST || name === 'super' || activeOf(m, name)) return;
  m.energy -= COST;
  s.uses[n] += 1;
  const other = s.men[n === 0 ? 1 : 0];
  let what: Active = [id, LASTS[name], 0, 0];
  // the rug lies under the rival: they slide towards their own goal
  if (name === 'rug') { other.on = [...(other.on ?? []).filter((x) => x[0] !== id), [id, LASTS.rug, look, 0]]; note(s, 'skill', n, id, 1); return; }
  if (name === 'echo') what = [id, LASTS.echo, m.shot?.[0] ?? look * 8, m.shot?.[1] ?? 4];
  if (name === 'cushion') what = [id, LASTS.cushion, m.x + look * 0.55, 0];
  if (name === 'hop') what = [id, LASTS.hop, 2, 0];
  m.on = [...(m.on ?? []), what];
  note(s, 'skill', n, id, 1);
}

/** The string is pulled once: the ball comes flying to the one who holds it. */
function pull(s: HeadState, n: 0 | 1): void {
  const m = s.men[n];
  const b = s.ball;
  const [dx, dy] = [m.x - b[0], m.y + 1.5 - b[1]];
  const d = Math.max(0.6, Math.sqrt(dx * dx + dy * dy));
  b[2] = (dx / d) * 9.5; b[3] = (dy / d) * 9.5 + 1.6;
  s.fire = 0; s.by = n;
  note(s, 'pull', b[0], b[1], 1);
}

/** One step of everything that is going on for a player. */
export function runSkills(s: HeadState, n: 0 | 1): void {
  const m = s.men[n];
  if (!m.on?.length) return;
  for (const x of m.on) {
    x[1] -= 1;
    if (x[1] > 0) continue;
    if (x[0] === at('echo')) { const b = s.ball; b[2] = b[2] * 0.3 + x[2] * 0.8; b[3] = b[3] * 0.3 + x[3] * 0.8; s.by = n; s.fire = 0; note(s, 'echo', b[0], b[1], 1); }
    if (x[0] === at('kite')) pull(s, n);
  }
  m.on = m.on.filter((x) => x[1] > 0);
}

/** What the things that stand or hang about do to the ball; once for every part of a step. */
export function skillsMeetBall(s: HeadState, n: 0 | 1, neckAt: number, dt: number): void {
  const m = s.men[n];
  if (!m.on?.length) return;
  const look = n === 0 ? 1 : -1;
  const b = s.ball;
  const soft = activeOf(m, 'cushion');
  if (soft && b[3] < 0 && Math.abs(b[0] - soft[2]) < CUSHION.half && b[1] < CUSHION.high + 0.3) {
    b[1] = CUSHION.high + 0.3; b[2] *= 0.06; b[3] = 0;
    // it has done its work: gone in a moment
    if (soft[3] === 0) { soft[3] = 1; soft[1] = Math.min(soft[1], S(0.7)); note(s, 'soft', b[0], b[1], 1); }
  }
  if (activeOf(m, 'umbrella') && b[3] < 0 && Math.abs(b[0] - m.x) < 1 && b[1] > neckAt && b[1] < neckAt + 1.25) {
    b[3] = Math.max(b[3], -0.5);
    b[2] += (look * 6 - b[2]) * Math.min(1, dt * 14);
    s.by = n;
  }
  const line = activeOf(m, 'line');
  const x = -look * LINE.x;
  if (line && b[1] > LINE.low && b[1] < LINE.high && Math.abs(b[0] - x) < 0.32 && b[2] * -look > 0.3) {
    note(s, 'sheet', b[0], b[1], Math.abs(b[2]));
    b[0] = x + look * 0.33; b[2] *= -0.18; b[3] = Math.min(b[3], 0) * 0.3; s.fire = 0;
    line[1] = Math.min(line[1], S(1.2));
  }
}

/** Whether the computer would use this one now. `bx`, `mx`, `by`, `vx`, `vy`: as if it played from the left. */
export function wants(name: Skill, m: Man, bx: number, mx: number, by: number, vx: number, vy: number, other: number): boolean {
  const near = bx - mx;
  if (name === 'echo') return near > 0 && vx > 2;
  if (name === 'kite') return activeOf(m, 'kite') ? near < 1.4 || vx < -1 : Math.abs(near) > 2.6;
  if (name === 'rug') return Math.abs(other - bx) < 1.4 && near > 0.6;
  if (name === 'cushion') return near > -0.3 && near < 1.3 && vy < -2 && by > 1.4;
  if (name === 'umbrella') return vy < -1 && Math.abs(near) < 1.1 && by > 2;
  if (name === 'line') return vx < -4 && by > 1.4;
  if (name === 'hop') return by > 3 && Math.abs(near) < 1.6;
  if (name === 'spring') return bx < -1.5 && vx < -3;
  return false;
}
