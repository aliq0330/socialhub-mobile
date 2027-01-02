import type { BotLevel, Input } from '../../../kit/arena/types.ts';
import { clamp, heading, length } from '../../../kit/physics/num.ts';

import { BTN, MID } from './body.ts';
import { BALL_R, GOAL, ORBS, X, Z } from './field.ts';
import { goalOf, homeOf, type State } from './sim.ts';

/**
 * A player of the computer. Every side shares the work by who is nearest: one goes for the ball, one pulls it, one waits behind, one keeps the goal.
 * It has the same buttons as a person and nothing else: its hand is slower and less exact the easier it is.
 */
type Memory = Record<string, number>;
const SKILL: Readonly<Record<BotLevel, { every: number; off: number; dare: number; far: number; keep: number; fly: number }>> = {
  easy: { every: 14, off: 0.5, dare: 0.45, far: 22, keep: 16, fly: 34 }, medium: { every: 8, off: 0.24, dare: 0.75, far: 30, keep: 26, fly: 24 }, hard: { every: 4, off: 0.08, dare: 1, far: 40, keep: 36, fly: 18 },
};

export function botInput(s: State, seat: number, level: BotLevel, m: Memory, rand: () => number): Input {
  const p = s.men[seat]!;
  const skill = SKILL[level];
  const b = s.ball;
  if (s.ph !== 'play' && s.ph !== 'goal') { m.next = 0; m.fly = 0; return [0, 0, Math.round(p.r * 100), 0, (seat % 3) << 4]; }
  const home = homeOf(p.team);
  const mates = s.men.flatMap((q, i) => (q.team === p.team ? [i] : []));
  const reach = (i: number): number => { const q = s.men[i]!; return length(q.x - b.x, q.z - b.z) + q.y * 0.5 + (q.down > 0 ? 30 : 0) + (q.z * home < b.z * home ? 7 : 0); };

  /* ---- thinking: which work, and where to */
  m.next = (m.next ?? 0) - 1;
  if (m.next <= 0) {
    m.next = skill.every + Math.floor(rand() * 4);
    // the one nearest to the own goal keeps it; the others are counted by their way to the ball
    const keeper = [...mates].sort((i, j) => s.men[j]!.z * home - s.men[i]!.z * home || i - j)[0]!;
    const order = mates.filter((i) => i !== keeper).sort((i, j) => reach(i) - reach(j) || i - j);
    m.job = seat === keeper ? 3 : order.indexOf(seat);
    m.off = (rand() - 0.5) * 2 * skill.off;
    m.dare = rand() < skill.dare ? 1 : 0;
    m.orb = s.orbsOn && p.pow === 0 && m.job === 2 && rand() < 0.5 ? s.orbs.findIndex((t, n) => t === 0 && n < 2 && (ORBS[n]![0] > 0) === (p.x > 0)) : -1;
  }
  // where the ball will be in a moment
  const soon = 0.35;
  const bx = clamp(b.x + b.vx * soon, -X + BALL_R, X - BALL_R);
  const bz = b.z + b.vz * soon;
  const to = length(bx - p.x, bz - p.z) || 1;
  const gz = goalOf(p.team);
  const goalFar = length(-bx, gz - bz) || 1;
  const [gx, gd] = [-bx / goalFar, (gz - bz) / goalFar];
  let [x, z] = [bx, bz];
  let buttons = 0;
  let look = heading(bx - p.x, bz - p.z);
  let up = 0;
  // on the side of the ball that is away from the goal it shoots at
  const behind = (p.x - bx) * gx + (p.z - bz) * gd < -1.5;

  if (m.job === 3) {
    /* ---- the keeper: on the line between ball and goal; out when the ball is close */
    const gate = home * Z;
    const far = Math.abs(gate - bz);
    const comes = b.vz * home > 6;
    const out = clamp(far * 0.3, 5, 17);
    const t = out / Math.max(12, far);
    x = bx * t * (comes ? 1.5 : 1); z = gate - home * out;
    if (comes && far < 60) x = clamp(b.x + (b.vx * (far - out)) / Math.max(8, Math.abs(b.vz)), -GOAL.half, GOAL.half);
    if (far < skill.keep) { x = bx; z = bz + home * 3; }
    look = heading(bx - p.x + m.off! * 4, bz - p.z);
    if (to < BALL_R + 7 && p.cd === 0 && m.dare && (p.z - bz) * home > -2) { buttons |= BTN.kick; look = heading(clamp(bx * 2, -20, 20), -home * 40); up = 0.35; }
    else if (far < 45 && b.y > 9 && to < 26 && m.dare) buttons |= BTN.pull;
  } else if (m.job === 0) {
    /* ---- to the ball: get behind it, then charge */
    if (!behind && to < 26) {
      // round the ball, or in front of it: pull it along
      const side = p.x > bx ? 1 : -1;
      x = clamp(bx - gx * (BALL_R + 5) + side * (BALL_R + 2.5) * Math.abs(gd), -X + 1, X - 1); z = bz - gd * (BALL_R + 5);
      if (to > BALL_R + 4 && (gz - p.z) * -home > 14 && m.dare) { buttons |= BTN.pull; x = p.x * 0.7; z = gz; }
    } else { x = bx - gx * 3.5; z = bz - gd * 3.5; }
    if (behind && to < BALL_R + (p.pow > 0 ? 12 : 8) && b.y - p.y < 15 && p.cd === 0 && m.dare) {
      buttons |= BTN.kick;
      look = heading(gx, gd) + m.off!;
      up = clamp(0.12 + goalFar * 0.004, 0, 0.5) + m.off! * 0.2;
    }
    if (b.y > 13 && to < 22 && m.dare) buttons |= BTN.pull;
  } else if (m.job === 1) {
    /* ---- ahead of the ball: pull it to the goal */
    x = clamp(bx * 0.5 + (seat % 4 < 2 ? 9 : -9), -X + 4, X - 4); z = clamp(bz - home * 19, -Z + 6, Z - 6);
    const ahead = (bz - p.z) * home > 4;
    if (ahead && to < skill.far && m.dare && Math.abs(b.vz) < 26) { buttons |= BTN.pull; if (Math.abs(p.z) > Z - 5) { x = 0; z = gz; } }
    if (behind && to < BALL_R + 7 && p.cd === 0 && m.dare) { buttons |= BTN.kick; look = heading(gx, gd) + m.off!; up = 0.25; }
  } else {
    /* ---- behind the ball, ready for what comes back; or a burning sphere */
    x = -bx * 0.35; z = clamp(bz + home * 24, -Z + 14, Z - 14);
    if (behind && to < BALL_R + 9 && p.cd === 0 && m.dare) { buttons |= BTN.kick; look = heading(gx, gd) + m.off!; up = 0.3; }
    if (m.orb! >= 0 && s.orbs[m.orb!] === 0) { const o = ORBS[m.orb!]!; x = o[0]; z = o[2]; look = heading(x - p.x, z - p.z); if (length(x - p.x, z - p.z) < 9) { if (p.g || (p.air && p.vy < 2)) { if (!(p.b & BTN.jump)) buttons |= BTN.jump; } } }
  }
  // a rival in the way who is about to shoot
  if (!(buttons & BTN.kick) && p.cd === 0 && level !== 'easy' && m.dare) {
    const q = s.men.find((r) => r.team !== p.team && r.down === 0 && r.safe === 0 && (r.x - p.x) ** 2 + (r.z - p.z) ** 2 < 30 && Math.abs(r.y - p.y) < 2 && length(r.x - b.x, r.z - b.z) < 14);
    if (q && to > BALL_R + 6) { buttons |= BTN.kick; look = heading(q.x - p.x, q.z - p.z); }
  }

  /* ---- the way there: on foot, or on the hook when it is far */
  let [dx, dz] = [x - p.x, z - p.z];
  const way = length(dx, dz) || 1;
  if (!(buttons & BTN.kick) && !(buttons & BTN.pull)) look = heading(dx, dz);
  if (p.rope === 1 || m.fly! > 0) {
    m.fly = (m.fly ?? 0) - 1;
    const past = (p.hx - p.x) * dx + (p.hz - p.z) * dz < 0;
    if (m.fly > 0 && way > 9 && !(p.rope === 1 && past && p.vy > 3) && !(p.rope === 0 && m.fly < 40)) buttons = (buttons & ~BTN.pull) | BTN.swing;
    else m.fly = 0;
  } else if (way > skill.fly && p.down === 0 && !(buttons & (BTN.pull | BTN.kick)) && (p.g || p.vy < 0) && !(p.b & BTN.swing)) { m.fly = 44; buttons |= BTN.swing; }
  // on a houses' wall or behind a car: jump on
  if (!(buttons & BTN.swing) && ((p.w < 3 && !p.g) || (p.g && way > 6 && length(p.vx, p.vz) < 3)) && !(p.b & BTN.jump) && rand() < 0.3) buttons |= BTN.jump;
  const k = way < 1.2 ? 0 : 100 / way;
  dx *= k; dz *= k;
  while (look > 3.141592653589793) look -= 6.283185307179586;
  while (look < -3.141592653589793) look += 6.283185307179586;
  if (b.y - p.y - MID > 9) up += 0.2;
  return [Math.round(clamp(dx, -100, 100)), Math.round(clamp(dz, -100, 100)), Math.round(look * 100), Math.round(clamp(up, -1, 1) * 100), buttons];
}
