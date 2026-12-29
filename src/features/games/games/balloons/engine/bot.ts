import type { BotLevel, Input } from '../../../kit/arena/types.ts';
import { clamp, heading, length, sin } from '../../../kit/physics/num.ts';

import { AMMO, BTN, MOST } from './body.ts';
import { GIFTS, ISLES, T, WAYS, WARN, above, breaks, hidden, isles, under, windAt, type Place } from './isles.ts';
import { helpFor, type State } from './sim.ts';

/**
 * A player of the computer: the same buttons as a person and nothing else. It thinks a few times a second (whom to fight, where to go), and steers in every
 * step: over the clouds it looks for the next isle first. The easier it is, the slower and the less exact its hand.
 */
type Memory = Record<string, number>;
const SKILL: Readonly<Record<BotLevel, { every: number; off: number; fire: number; dare: number; help: number; edge: number }>> = {
  easy: { every: 16, off: 0.3, fire: 0.22, dare: 0.2, help: 0.5, edge: 0.7 }, medium: { every: 10, off: 0.18, fire: 0.3, dare: 0.4, help: 0.85, edge: 0.76 }, hard: { every: 5, off: 0.07, fire: 0.55, dare: 0.75, help: 1, edge: 0.8 },
};

/** The first isle on the way from one to another over isles that still stand; `far` = steps, -1 = there is none. */
function towards(from: number, to: number, ok: (i: number) => boolean): number {
  if (from === to) return to;
  const seen = new Set([to]);
  let ring = [to];
  while (ring.length) {
    const next: number[] = [];
    for (const i of ring) for (const j of WAYS[i]!) {
      if (j === from) return i;
      if (seen.has(j) || !ok(j)) continue;
      seen.add(j); next.push(j);
    }
    ring = next;
  }
  return -1;
}

export function botInput(s: State, seat: number, level: BotLevel, m: Memory, rand: () => number): Input {
  const p = s.men[seat]!;
  const skill = SKILL[level];
  if (s.ph !== 'play' || p.out) { m.next = 0; return [0, 0, Math.round(p.r * 100), 0, 0]; }
  const at = isles(s.c, s.long);
  const safe = (i: number): boolean => !at[i]!.gone && s.c < breaks(i, s.long) - T(level === 'easy' ? 1 : 3);
  let buttons = 0;
  /** A button that must be let go before it counts again. */
  const tap = (bit: number): void => { if (!(p.b & bit)) buttons |= bit; };

  /* ---- holding a rope: on with it */
  if (p.sv >= 0) return [0, 0, Math.round(p.r * 100), 0, BTN.push];

  const below = under(at, p.x, p.y, p.z, 0.1);
  const feet = p.on >= 0 ? p.on : below;
  /** The isle to save oneself on: near, not too high, still standing. */
  const refuge = (): number => {
    let [best, least] = [0, 1e9];
    ISLES.forEach((q, i) => {
      if (!safe(i)) return;
      const o = at[i]!;
      const d = Math.max(0, length(o.x - p.x, o.z - p.z) - q.r * 0.7) + Math.max(0, o.y - p.y) * 1.7 + (q.hx || q.kind === 'lift' ? 4 : 0);
      if (d < least) { least = d; best = i; }
    });
    return best;
  };

  if (p.g) m.to = 0;

  /* ---- thinking */
  m.next = (m.next ?? 0) - 1;
  if (m.next <= 0) {
    m.next = skill.every + Math.floor(rand() * 5);
    m.off = (rand() - 0.5) * 2 * skill.off;
    m.dare = rand() < skill.dare ? 1 : 0;
    m.shoot = rand() < skill.fire ? 1 : 0;
    m.help = rand() < skill.help ? 1 : 0;
    m.side = rand() < 0.12 ? -(m.side || 1) : m.side || (seat % 4 < 2 ? 1 : -1);
    // the rival who is nearest, weak ones a little sooner; two do not always go for the same
    let [best, least] = [-1, 1e9];
    s.men.forEach((q, i) => { if (q.team === p.team || q.out) return; const d = length(q.x - p.x, q.z - p.z) + Math.abs(q.y - p.y) + q.n * 2 + (q.fall ? 14 : 0) + ((i >> 1) === (seat >> 1) ? -5 : 0); if (d < least) { least = d; best = i; } });
    m.foe = best;
    const g = s.gift >= 0 && p.n < MOST ? GIFTS[s.gift]! : null;
    m.gift = g && safe(g.on) && length(at[g.on]!.x - p.x, at[g.on]!.z - p.z) < 26 && s.men.every((q, i) => i === seat || q.team !== p.team || q.out || q.n > p.n || length(at[g.on]!.x - q.x, at[g.on]!.z - q.z) + 4 > length(at[g.on]!.x - p.x, at[g.on]!.z - p.z)) ? 1 : 0;
  }
  const foe = m.foe! >= 0 && !s.men[m.foe!]!.out ? s.men[m.foe!]! : null;
  let look = p.r;
  let up = 0;
  let [x, z] = [p.x, p.z];
  /** Height one wants to come down on. */
  let top = p.y;
  let over = false;

  /* ---- falling: the great jump if there is one, and towards the nearest isle */
  if (p.fall) {
    const i = refuge(); const o = at[i]!;
    if (p.sc === 0 && (m.dare || p.y < -9)) tap(BTN.super);
    [x, z] = [o.x, o.z];
    return go(x, z, heading(x - p.x, z - p.z), 0);
  }
  /* ---- a friend falls near by */
  if (m.help && p.g && helpFor(s.men, seat) >= 0) return [0, 0, Math.round(p.r * 100), 0, BTN.push];

  /* ---- where to */
  let goal = feet;
  if (feet >= 0 && !safe(feet)) goal = 0;
  else if (m.gift && s.gift >= 0) goal = GIFTS[s.gift]!.on;
  else if (foe) { const f = under(at, foe.x, foe.y, foe.z, 1); goal = f >= 0 && safe(f) ? f : 0; }
  if (goal < 0) goal = refuge();

  const q = feet >= 0 ? ISLES[feet]! : null;
  const o = feet >= 0 ? at[feet]! : null;
  const wind = windAt(s.c, s.long, s.seed, s.wind);
  const far = foe ? length(foe.x - p.x, foe.z - p.z) : 99;
  // close enough to fight from here
  const fight = foe !== null && feet >= 0 && safe(feet) && !m.gift && (goal === feet || (far < 17 && m.side! > 0 && s.c < s.long - T(30)));

  if (feet >= 0 && q && o && below >= 0 && fight) {
    /* ---- round the rival, at arm's length or in shooting range, away from the edge */
    const want = m.dare && p.pc === 0 && goal === feet ? 1.6 : 7.5;
    const [dx, dz] = [foe!.x - p.x, foe!.z - p.z];
    const d = far || 1;
    const pull = clamp((d - want) / 3, -1, 1);
    x = p.x + (dx / d) * pull * 3 + (-dz / d) * m.side! * 2.4; z = p.z + (dz / d) * pull * 3 + (dx / d) * m.side! * 2.4;
    const r = length(x - o.x, z - o.z);
    const most = (q.hx ? 1 : q.r) * skill.edge;
    if (r > most) { x = o.x + ((x - o.x) / r) * most; z = o.z + ((z - o.z) / r) * most; if (length(p.x - o.x, p.z - o.z) > most * 0.92) m.side = -m.side!; }
    // now and then a hop, so that it is no easy target
    if (p.g && rand() < 0.012 + skill.dare * 0.02) tap(BTN.jump);
    else if (!p.g && p.vy < -1 && p.air > 1 && p.y - o.y < 2.5 && rand() < 0.06) tap(BTN.jump);
    top = o.y;
  } else {
    const next = feet >= 0 ? towards(feet, goal, safe) : goal;
    const i = next >= 0 ? next : refuge();
    const n = at[i]!;
    const big = ISLES[i]!;
    top = n.y;
    // for the moment of arrival, not of leaving
    [x, z] = i === goal && m.gift && s.gift >= 0 ? [n.x + GIFTS[s.gift]!.x, n.z + GIFTS[s.gift]!.z] : [n.x, n.z];
    if (feet >= 0 && o && q && i !== feet) {
      const dist = length(x - p.x, z - p.z) || 1;
      const [ux, uz] = [(x - p.x) / dist, (z - p.z) / dist];
      const gap = dist - (big.hx ? 2.4 : big.r);
      const edge = !above(feet, o, p.x + ux * 0.9, p.z + uz * 0.9);
      const reach = [6.2, 9, 12, 15][p.n]!;
      if (edge) {
        if (gap < reach && !(gap > 3 && wind.soon > 0.4 && p.n < 2)) { if (p.g) { tap(BTN.jump); m.to = i + 1; } } else if (p.g) { x = p.x - ux; z = p.z - uz; if (p.sc === 0 && gap < 16 && m.dare) { tap(BTN.super); m.to = i + 1; [x, z] = [n.x, n.z]; } }
      }
    }
    over = below < 0;
  }

  /* ---- in the air: flap when it gets low, float down, never into the clouds */
  if (!p.g && p.co > 4) {
    if (below < 0) {
      // on to the isle it jumped for, as long as that one is not out of reach by now
      const to = (m.to || 0) - 1;
      const there = to >= 0 && safe(to) && p.y > at[to]!.y - 3 && Math.max(0, length(at[to]!.x - p.x, at[to]!.z - p.z) - ISLES[to]!.r) < 5 + p.air * 3.4 + Math.max(0, p.y - at[to]!.y) * 1.4;
      const i = there ? to : goal >= 0 && safe(goal) && p.y > at[goal]!.y - 1.5 && length(at[goal]!.x - p.x, at[goal]!.z - p.z) < ISLES[goal]!.r + 5 ? goal : refuge();
      const n = at[i]!;
      [x, z] = [n.x, n.z]; top = n.y;
      const gap = Math.max(0, length(x - p.x, z - p.z) - ISLES[i]!.r);
      if (p.vy < 1.5 && p.y < top + 0.8 + gap * 0.45 && p.air > 0) tap(BTN.jump);
      else if (p.vy < 0) buttons |= p.b & BTN.jump || p.fl > 0 || p.air === 0 ? BTN.jump : 0;
      if (p.air === 0 && p.sc === 0 && p.y < top - 1.2) tap(BTN.super);
      over = true;
    } else if (p.vy < -5 && p.n > 0 && p.air === 0) buttons |= BTN.jump;
  }
  // leaning into the gust
  if (wind.power > 0.2 && !over) { x -= wind.x * wind.power * 1.2; z -= wind.z * wind.power * 1.2; }

  /* ---- weapons */
  if (foe) {
    const [dx, dy, dz] = [foe.x - p.x, foe.y + (foe.n > 0 ? 1.9 : 1) - p.y - 1.45, foe.z - p.z];
    const d = far || 1;
    const free = !hidden(at, p.x, p.y + 1.45, p.z, foe.x, foe.y + 1.6, foe.z);
    if (d < 21 && free) {
      look = heading(dx, dz) + m.off! * (1 + d * 0.03) + sin(s.k * 0.13 + seat) * skill.off * 0.4;
      up = Math.max(-1.2, Math.min(1.2, dy / d));
      if (m.shoot && foe.safe === 0 && p.fc === 0 && p.am > (level === 'hard' ? 0 : 1) && (p.am === AMMO || rand() < 0.12)) buttons |= BTN.fire;
      if (d > 5 && d < 15 && p.bc === 0 && m.dare && !foe.fall && rand() < 0.03) { tap(BTN.bomb); up = clamp((d - 10) * 0.05 + dy * 0.04, -0.4, 0.5); }
    }
    // the push belongs to the edge: or when somebody stands right in front
    if (d < 2.6 && Math.abs(foe.y - p.y) < 1.6 && p.pc === 0 && !foe.fall && p.g && rand() < 0.12 + skill.dare * 0.3) { tap(BTN.push); look = heading(dx, dz); [x, z] = [foe.x, foe.z]; }
  }
  if (s.c > s.long - WARN && feet !== 0 && p.sc === 0 && p.n === 0 && over) tap(BTN.super);
  return go(x, z, look, up);

  function go(tx: number, tz: number, yaw: number, pitch: number): Input {
    const [dx, dz] = [tx - p.x, tz - p.z];
    const way = length(dx, dz);
    const k = way < 0.35 ? 0 : 100 / Math.max(way, 1);
    let a = yaw;
    while (a > 3.141592653589793) a -= 6.283185307179586;
    while (a < -3.141592653589793) a += 6.283185307179586;
    return [Math.round(clamp(dx * k, -100, 100)), Math.round(clamp(dz * k, -100, 100)), Math.round(a * 100), Math.round(clamp(pitch, -1.2, 1.2) * 100), buttons];
  }
}
export type { Place };
