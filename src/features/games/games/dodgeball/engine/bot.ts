import type { BotLevel, Input } from '../../../kit/arena/types.ts';
import { clamp, cos, length, sin } from '../../../kit/physics/num.ts';

import { ATTACK, COURT, half } from './court.ts';
import { BTN, THROW, TIME, standing, target, type State } from './sim.ts';

/**
 * The computer's players. They see the court like a person does: a ball that comes is noticed after a moment, sometimes not at all, and a throw goes where
 * the arm sends it, which is not always where it was meant to.
 */
const SKILL: Readonly<Record<BotLevel, { see: number; react: number; grab: number; miss: number; power: number; wait: number; dash: number; pass: number }>> = {
  //      see: chance to notice  react: steps  grab: chance to try a catch  miss: aim error, radians  power: 0..1  wait: steps with the ball  dash: share of full speed
  easy: { see: 0.6, react: 10, grab: 0.24, miss: 0.29, power: 0.3, wait: 150, dash: 0.78, pass: 0.1 },
  medium: { see: 0.8, react: 5, grab: 0.46, miss: 0.19, power: 0.55, wait: 115, dash: 0.92, pass: 0.2 },
  hard: { see: 0.93, react: 3, grab: 0.6, miss: 0.12, power: 0.8, wait: 80, dash: 1, pass: 0.25 },
};
type Memory = Record<string, number>;
const stick = (x: number, z: number, push: number, b: number, ax = 0, az = 0): Input => {
  const n = Math.max(1e-6, length(x, z));
  const k = (Math.min(1, n * 2.2) * push * 100) / n;
  return [Math.round(x * k), Math.round(z * k), b, ax, az];
};

export function botInput(s: State, seat: number, level: BotLevel, m: Memory, rand: () => number): Input {
  const k = SKILL[level];
  const p = s.men[seat]!;
  if (s.ph !== 'play' || !standing(p)) return [0, 0, 0, 0, 0];
  const h = half(p.team);
  const danger = threat(s, seat, k, m, rand);
  if (danger) return danger;

  // on ice one is where one will have slid to
  const slip = s.map === 3 ? 0.42 : 0;
  const [px, pz] = [p.x + p.vx * slip, p.z + p.vz * slip];
  // ---- a ball in the hands: back from the line if it is a fresh one, forward for the throw, then let go
  if (p.h >= 0) {
    const b = s.balls[p.h]!;
    const key = p.h * 1000 + b.n;
    if (m.held !== key) {
      m.held = key;
      m.when = s.k + Math.floor(k.wait * (0.4 + rand()));
      m.power = clamp(k.power + (rand() - 0.5) * 0.5, 0.05, 1) * TIME.charge;
      m.depth = 1.6 + rand() * 4;
      m.gx = clamp(p.x + (rand() - 0.5) * 4, -4.6, 4.6);
      m.pass = rand() < k.pass ? 1 : 0;
    }
    if (b.c) return stick(m.gx! * 0.3 - px * 0.3, h * (ATTACK + 0.6) - pz, k.dash, 0);
    const go = stick(m.gx! - px, h * m.depth! - pz, k.dash, 0);
    if (p.wi > 0) return go;
    const calls = s.men.some((q, i) => i !== seat && q.team === p.team && standing(q) && q.call > 0 && q.h < 0);
    const alone = !s.men.some((q, i) => i !== seat && q.team === p.team && standing(q) && q.h < 0);
    if (!alone && p.ch === 0 && !(p.b & BTN.pass) && ((calls && rand() < 0.06) || (m.pass === 1 && s.k > m.when! - 20))) { m.pass = 0; return [go[0]!, go[1]!, BTN.pass, 0, 0]; }
    if (p.ch === 0) return s.k >= m.when! && !(p.b & BTN.main) ? [go[0]!, go[1]!, BTN.main, 0, 0] : go;
    if (p.ch < m.power! && p.ho < TIME.hold - 12) return [go[0]!, go[1]!, BTN.main, 0, 0];
    const at = target(s.men, s.men.map((q) => q.team), seat, 0, 0);
    if (at === -1) return go;
    // now and then somebody else than the nearest
    const rest = s.men.map((_, i) => i).filter((i) => s.men[i]!.team !== p.team && standing(s.men[i]!));
    const q = s.men[rand() < 0.3 ? rest[Math.floor(rand() * rest.length)]! : at]!;
    const t = length(q.x - p.x, q.z - p.z) / (THROW.slow + (THROW.fast - THROW.slow) * Math.min(1, p.ch / TIME.charge));
    const lead = level === 'easy' ? 0.3 : level === 'medium' ? 0.65 : 0.9;
    const [dx, dz] = [q.x + q.vx * t * lead - p.x, q.z + q.vz * t * lead - p.z];
    const n = 100 / Math.max(0.1, length(dx, dz));
    const e = (rand() + rand() - 1) * 1.6 * k.miss;
    const [c, f] = [cos(e), sin(e)];
    return [go[0]!, go[1]!, 0, clamp(Math.round((dx * c + dz * f) * n), -100, 100), clamp(Math.round((dz * c - dx * f) * n), -100, 100)];
  }

  // ---- a ball on the floor that is mine to fetch
  let goal = -1;
  let best = 99;
  for (let i = 0; i < s.balls.length; i += 1) {
    const b = s.balls[i]!;
    if (b.s !== 0 || b.z * h < -0.35) continue;
    const [x, z] = [b.x + b.vx * 0.35, b.z + b.vz * 0.35];
    const d = length(x - p.x, z - p.z);
    if (d >= best || s.men.some((q, j) => j !== seat && q.team === p.team && standing(q) && q.h < 0 && length(x - q.x, z - q.z) + (j < seat ? 0 : 0.01) < d - (m.fetch === i ? 0.8 : 0))) continue;
    best = d; goal = i;
  }
  m.fetch = goal;
  if (goal >= 0) {
    const b = s.balls[goal]!;
    return stick(b.x + b.vx * 0.35 - px, b.z + b.vz * 0.35 - pz, k.dash, 0);
  }

  // ---- nothing to do: keep moving, not too near to the line, each in a lane of their own
  if (m.gx === undefined || s.k > (m.until ?? 0)) {
    const lane = s.men.filter((q, i) => q.team === p.team && standing(q) && i < seat).length;
    const wide = Math.max(1, s.men.filter((q) => q.team === p.team && standing(q)).length);
    m.gx = clamp((((lane + 0.5) / wide) * 2 - 1) * COURT.x + (rand() - 0.5) * 4, -4.8, 4.8);
    m.depth = Math.min(s.back - 0.4, 3.6 + rand() * 4);
    m.until = s.k + 22 + Math.floor(rand() * 50);
  }
  const friend = s.men.some((q, i) => i !== seat && q.team === p.team && standing(q) && q.h >= 0);
  const call = friend && p.call === 0 && rand() < 0.003 ? BTN.pass : 0;
  return stick(m.gx - px, h * m.depth! - pz, 0.72 * k.dash, call);
}

/** A ball that will hit me, once I have noticed it: step aside, jump, slide, or stand and catch. */
function threat(s: State, seat: number, k: (typeof SKILL)[BotLevel], m: Memory, rand: () => number): Input | null {
  const p = s.men[seat]!;
  let soon = 9;
  let at = -1;
  let side = 0;
  for (let i = 0; i < s.balls.length; i += 1) {
    const b = s.balls[i]!;
    if (b.s !== 2 || s.men[b.by]!.team === p.team) continue;
    const v2 = b.vx * b.vx + b.vz * b.vz;
    const [dx, dz] = [p.x + p.vx * 0.12 - b.x, p.z + p.vz * 0.12 - b.z];
    const t = (dx * b.vx + dz * b.vz) / Math.max(v2, 1);
    if (t < 0 || t > 1.2) continue;
    // on which side of its way I stand, metres
    const off = (dx * b.vz - dz * b.vx) / Math.sqrt(Math.max(v2, 1));
    if (Math.abs(off) > 0.95 || t >= soon) continue;
    soon = t; at = i; side = off;
  }
  if (at === -1) return null;
  const b = s.balls[at]!;
  const key = at * 1000 + b.n;
  if (m.ball !== key) {
    m.ball = key;
    m.seen = s.k + Math.round(k.react * (0.7 + rand() * 0.7));
    const r = rand();
    m.plan = rand() > k.see ? 0 : p.h < 0 && r < k.grab ? 1 : r < 0.68 ? 2 : r < 0.84 ? 3 : 4;
    // hands too early or too late are how a catch fails
    m.jit = (rand() - 0.5) * (0.32 - k.see * 0.2);
  }
  if (m.plan === 0 || s.k < m.seen!) return null;
  const n = 1 / Math.max(1e-6, length(b.vx, b.vz));
  let dir = side >= 0 ? 1 : -1;
  if (p.x * dir * b.vz > 0 && Math.abs(p.x) > COURT.x - 0.7) dir = -dir;
  const [ox, oz] = [b.vz * n * dir, -b.vx * n * dir];
  if (m.plan === 1) return p.cb === 0 && soon < 0.24 + m.jit! && !(p.b & BTN.main) ? [0, 0, BTN.main, 0, 0] : [0, 0, 0, 0, 0];
  const charging = p.ch > 0 ? BTN.main : 0;
  if (m.plan === 3 && soon < 0.36 + m.jit! * 0.5 && p.m < 2 && p.cj === 0 && !(p.b & BTN.jump)) return stick(ox, oz, 0.5, BTN.jump | charging);
  if (m.plan === 4 && soon < 0.34 && p.m < 2 && p.cs === 0 && !(p.b & BTN.slide)) return stick(ox, oz, 1, BTN.slide);
  return stick(ox, oz, 1, charging);
}
