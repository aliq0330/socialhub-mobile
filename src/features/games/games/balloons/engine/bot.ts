import type { BotLevel, Input } from '../../../kit/arena/types.ts';
import { clamp, heading, length, sin } from '../../../kit/physics/num.ts';

import { AMMO, BTN, MOST } from './body.ts';
import { CANNON, T, WAYS, WARN, above, arenaOf, breaks, cannonAt, hidden, isles, reach as rim, ringAt, sweepAt, under, windAt, type Place } from './isles.ts';
import type { Isle, MapId } from './maps.ts';
import { GIANT, nestAt } from './modes.ts';
import { helpFor, type State } from './sim.ts';

/**
 * A player of the computer: the same buttons as a person and nothing else. It thinks a few times a second (whom to fight, where to go), and steers in every
 * step: over the clouds it looks for the next isle first. The easier it is, the slower and the less exact its hand.
 */
type Memory = Record<string, number>;
const SKILL: Readonly<Record<BotLevel, { every: number; off: number; fire: number; dare: number; help: number; edge: number }>> = {
  easy: { every: 16, off: 0.3, fire: 0.22, dare: 0.2, help: 0.5, edge: 0.7 }, medium: { every: 10, off: 0.18, fire: 0.3, dare: 0.4, help: 0.85, edge: 0.76 }, hard: { every: 5, off: 0.07, fire: 0.55, dare: 0.75, help: 1, edge: 0.8 },
};

/** The first isle on the way from one to another over isles that still stand, the nearest of several; -1 = there is none. */
function towards(map: MapId, from: number, to: number, ok: (i: number) => boolean, far: (i: number) => number): number {
  if (from === to) return to;
  const seen = new Set([to]);
  let ring = [to];
  while (ring.length) {
    const next: number[] = [];
    let best = -1;
    for (const i of ring) for (const j of WAYS[map][i]!) {
      if (j === from) { if (best < 0 || far(i) < far(best)) best = i; continue; }
      if (seen.has(j) || !ok(j)) continue;
      seen.add(j); next.push(j);
    }
    if (best >= 0) return best;
    ring = next;
  }
  return -1;
}

/** The nearest place on an isle, `edge` of the way to its rim at the most. */
function on(q: Isle, o: Place, x: number, z: number, edge: number): [number, number] {
  const [dx, dz] = [x - o.x, z - o.z];
  if (q.hx) return [o.x + clamp(dx, -q.hx * edge, q.hx * edge), o.z + clamp(dz, -q.hz! * edge, q.hz! * edge)];
  const d = length(dx, dz);
  const k = d > q.r * edge ? (q.r * edge) / d : 1;
  return [o.x + dx * k, o.z + dz * k];
}

export function botInput(s: State, seat: number, level: BotLevel, m: Memory, rand: () => number): Input {
  const p = s.men[seat]!;
  const skill = SKILL[level];
  if (s.ph !== 'play' || p.out) { m.next = 0; return [0, 0, Math.round(p.r * 100), 0, 0]; }
  const at = isles(s, s.c);
  const arena = arenaOf(s);
  const [ISLES, GIFTS] = [arena.isles, arena.gifts];
  const early = s.mode === 'survival' ? 6 : 3;
  const safe = (i: number): boolean => !at[i]!.gone && s.c < breaks(s, i) - T(level === 'easy' ? 1 : early);
  if (p.ln >= 0) return [0, 0, Math.round(p.r * 100), 0, 0];
  let buttons = 0;
  /** A button that must be let go before it counts again. */
  const tap = (bit: number): void => { if (!(p.b & bit)) buttons |= bit; };

  /* ---- holding a rope: on with it */
  if (p.sv >= 0) return [0, 0, Math.round(p.r * 100), 0, BTN.push];

  const below = under(s, at, p.x, p.y, p.z, 0.1);
  const feet = p.on >= 0 ? p.on : below;
  /** The isle to save oneself on: near, not too high, still standing. */
  const refuge = (): number => {
    let [best, least] = [0, 1e9];
    ISLES.forEach((q, i) => {
      if (!safe(i)) return;
      const o = at[i]!;
      const d = Math.max(0, length(o.x - p.x, o.z - p.z) - (q.hx ? Math.min(q.hx, q.hz!) : q.r) * 0.7) + Math.max(0, o.y - p.y) * 1.7 + (q.deep <= 1 ? 4 : 0) + (q.bounce ? 2 : 0);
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
    s.men.forEach((q, i) => { if (q.team === p.team || q.out) return; const d = length(q.x - p.x, q.z - p.z) + Math.abs(q.y - p.y) + q.n * 2 + (q.fall ? 14 : 0) + ((i >> 1) === (seat >> 1) ? -5 : 0) + (q.ld ? -9 : 0) + (s.mode === 'king' ? length(q.x, q.z) * 0.6 : 0); if (d < least) { least = d; best = i; } });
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
  /** The very place on that isle, when it matters. */
  let spot: [number, number] | null = null;
  const place = (i: number, tx: number, tz: number): void => { goal = i; spot = on(ISLES[i]!, at[i]!, tx, tz, 0.85); };
  const ahead = p.team === 0 ? 1 : -1;
  // which one of the team this is: some hold back, some go
  const nth = s.men.slice(0, seat).filter((q) => q.team === p.team).length;
  const big = s.aim.big;
  if (feet >= 0 && !safe(feet)) goal = s.mode === 'survival' && !safe(0) ? refuge() : 0;
  else if (p.ld) { const n = nestAt(s.map, p.team); place(p.team + 1, n[0], n[2]); }
  else if (m.gift && s.gift >= 0) { const g = GIFTS[s.gift]!; place(g.on, at[g.on]!.x + g.x, at[g.on]!.z + g.z); }
  else if (s.mode === 'king') { const a = nth * 1.57 + seat + s.c * 0.004; place(0, sin(a) * arena.zone * 0.66, sin(a + 1.5708) * arena.zone * 0.66); }
  else if (s.mode === 'steal') {
    let [near_, least] = [-1, 15];
    s.aim.loose.forEach((q, n) => { const d = length(q[1] - p.x, q[3] - p.z); if (d < least) { least = d; near_ = n; } });
    const thief = foe?.ld && far(foe) < 26;
    if (near_ >= 0) { const q = s.aim.loose[near_]!; const f = under(s, at, q[1], q[2] + 0.5, q[3], 0.5); if (f >= 0) place(f, q[1], q[3]); }
    else if (thief) { const f = under(s, at, foe.x, foe.y, foe.z, 1); if (f >= 0) place(f, foe.x, foe.z); }
    else if ((nth === 3 || (nth === 1 && s.aim.got[p.team] > s.aim.got[1 - p.team]!)) && s.aim.got[p.team] >= s.aim.got[1 - p.team]! && s.c < s.long - T(20)) { const n = nestAt(s.map, p.team); place(p.team + 1, n[0] + (nth - 2) * 2.5, n[2] + ahead * 2.6); }
    else if (s.aim.nest[1 - p.team]! > 0) { const n = nestAt(s.map, 1 - p.team); place(2 - p.team, n[0], n[2]); }
    else { const n = nestAt(s.map, p.team); place(p.team + 1, n[0], n[2] + ahead * 3); }
  } else if (big) {
    // behind the giant balloon, seen from the rivals' gate; one stays further back
    const [tx, tz] = [big[0] + (nth - 1.5) * 1.6, big[2] - ahead * (nth === 3 ? 9 : 3.6)];
    let [f, least] = [-1, 1e9];
    ISLES.forEach((q, i) => { if (!safe(i) || q.bounce || (q.deep <= 1 && !q.orbit)) return; const o = at[i]!; const [ex, ez] = on(q, o, tx, tz, 0.85); const d = length(ex - tx, ez - tz) + (i === feet ? -2 : 0); if (d < least) { least = d; f = i; } });
    if (f >= 0) place(f, tx, tz);
  } else if (foe) { const f = under(s, at, foe.x, foe.y, foe.z, 1); goal = f >= 0 && safe(f) ? f : 0; }
  if (goal < 0) goal = refuge();

  function far(q: { x: number; z: number }): number { return length(q.x - p.x, q.z - p.z); }
  const q = feet >= 0 ? ISLES[feet]! : null;
  const o = feet >= 0 ? at[feet]! : null;
  const wind = windAt(s, s.c, s.seed, s.wind);
  const away = foe ? far(foe) : 99;
  // close enough to fight from here
  const free_ = s.mode === 'team' || s.mode === 'survival' || (s.mode === 'king' && away < 5.5 && goal === feet) || (s.mode === 'steal' && goal === feet && !p.ld && (nth === 3 || foe?.ld) && away < 9);
  const fight = free_ && foe !== null && feet >= 0 && safe(feet) && !m.gift && (goal === feet || (away < 17 && m.side! > 0 && s.c < s.long - T(30)));

  if (feet >= 0 && q && o && below >= 0 && fight) {
    /* ---- round the rival, at arm's length or in shooting range, away from the edge */
    const want = m.dare && p.pc === 0 && goal === feet ? 1.6 : 7.5;
    const [dx, dz] = [foe!.x - p.x, foe!.z - p.z];
    const d = away || 1;
    const pull = clamp((d - want) / 3, -1, 1);
    x = p.x + (dx / d) * pull * 3 + (-dz / d) * m.side! * 2.4; z = p.z + (dz / d) * pull * 3 + (dx / d) * m.side! * 2.4;
    const [ix, iz] = on(q, o, x, z, skill.edge);
    if (Math.abs(ix - x) + Math.abs(iz - z) > 0.01) { [x, z] = [ix, iz]; if (length(p.x - ix, p.z - iz) < 0.5) m.side = -m.side!; }
    // the ring that closes, and the ring to hold
    const ring = s.mode === 'king' ? arena.zone * 0.8 : Math.max(2.4, ringAt(s, s.c + T(3)) - 1.4);
    const r = length(x, z);
    if (r > ring) { x *= ring / r; z *= ring / r; if (length(p.x, p.z) > ring) m.side = -m.side!; }
    // now and then a hop, so that it is no easy target
    if (p.g && rand() < 0.012 + skill.dare * 0.02) tap(BTN.jump);
    else if (!p.g && p.vy < -1 && p.air > 1 && p.y - o.y < 2.5 && rand() < 0.06) tap(BTN.jump);
    top = o.y;
  } else {
    const next = feet >= 0 ? towards(s.map, feet, goal, safe, (i) => length(at[i]!.x - p.x, at[i]!.z - p.z) + length(at[i]!.x - at[goal]!.x, at[i]!.z - at[goal]!.z)) : goal;
    const i = next >= 0 ? next : refuge();
    const n = at[i]!;
    const there = ISLES[i]!;
    top = n.y;
    // for the moment of arrival, not of leaving
    [x, z] = i === goal && spot ? spot : [n.x, n.z];
    if (feet >= 0 && o && q && i !== feet) {
      // to the near side of it, then on
      const [ex, ez] = on(there, n, p.x, p.z, 0.55);
      if (length(ex - n.x, ez - n.z) > 0.1 && there.hx) [x, z] = [ex, ez];
      const dist = length(x - p.x, z - p.z) || 1;
      const [ux, uz] = [(x - p.x) / dist, (z - p.z) / dist];
      const gap = length(n.x - p.x, n.z - p.z) - (there.hx ? 0 : there.r) - (there.hx ? length(n.x - ex, n.z - ez) + Math.min(2, rim(there, ux, uz) * 0.45) : 0);
      // a deck that stands on this one: just walk against it and climb
      if (gap < 0.6 && n.y > o.y) return go(x, z, heading(x - p.x, z - p.z), 0);
      // nobody stands on jelly: the way on is chosen while one is over it
      if (q.bounce) m.to = i + 1;
      const edge = !above(q, o, p.x + ux * 0.9, p.z + uz * 0.9);
      const reach = [6.2, 9, 12, 15][p.n]! / (0.4 + 0.6 * arena.gravity);
      if (edge) {
        if (gap < reach && !(gap > 3 && wind.soon > 0.4 && p.n < 2)) { if (p.g) { tap(BTN.jump); m.to = i + 1; } } else if (p.g) { x = p.x - ux; z = p.z - uz; if (p.sc === 0 && gap < 16 && (m.dare || p.ld)) { tap(BTN.super); m.to = i + 1; [x, z] = [n.x, n.z]; } }
      }
    }
    over = below < 0;
  }

  /* ---- in the air: flap when it gets low, float down, never into the clouds */
  if (!p.g && p.co > 4) {
    if (below < 0) {
      // on to the isle it jumped for, as long as that one is not out of reach by now
      const to = (m.to || 0) - 1;
      const there = to >= 0 && safe(to) && p.y > at[to]!.y - 3 && Math.max(0, length(at[to]!.x - p.x, at[to]!.z - p.z) - ISLES[to]!.r) < (arena.gravity < 1 ? 11 : 5) + p.air * 3.4 + Math.max(0, p.y - at[to]!.y) * 1.4;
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
  /* ---- a stone in the way, the turning lollipop, a cannon ball that is coming down */
  if (p.g && feet >= 0 && !fight) {
    const [dx, dz] = [x - p.x, z - p.z];
    const d = length(dx, dz);
    for (const b of arena.stones) {
      if (b.on !== feet || d < 1.5) continue;
      const [bx, bz] = [at[feet]!.x + b.x - p.x, at[feet]!.z + b.z - p.z];
      const l = length(bx, bz);
      if (l > b.r + 1.7 || (bx * dx + bz * dz) / (l * d || 1) < 0.55 || p.y > at[feet]!.y + b.h - 0.2) continue;
      const side = bx * dz - bz * dx > 0 ? 1 : -1;
      x += (-bz / l) * side * -3; z += (bx / l) * side * -3;
    }
  }
  if (arena.sweeper && p.g && m.help && length(p.x, p.z) < arena.sweeper.r + 0.6 && p.y < 1) {
    const a = sweepAt(s, s.c + 6);
    if (Math.abs(p.x * sin(a + 1.5707963267948966) - p.z * sin(a)) < 0.95) tap(BTN.jump);
  }
  const ball = cannonAt(s, s.c, s.seed);
  if (ball && ball.left < CANNON.warn * 0.75 && p.g && feet >= 0 && m.help) for (const b of ball.at) {
    const d = length(p.x - b.x, p.z - b.z);
    if (d < 5 && Math.abs(b.y - p.y) < 3) [x, z] = on(ISLES[feet]!, at[feet]!, p.x + ((p.x - b.x) / (d || 1)) * 5 + (d < 0.5 ? 4 : 0), p.z + ((p.z - b.z) / (d || 1)) * 5, 0.8);
  }
  // leaning into the gust
  if (wind.power > 0.2 && !over) { x -= wind.x * wind.power * 1.2; z -= wind.z * wind.power * 1.2; }

  /* ---- weapons */
  if (big && (away > 7 || !foe)) {
    const [dx, dy, dz] = [big[0] - p.x, big[1] - p.y - 1.45, big[2] - p.z];
    const d = length(dx, dz) || 1;
    const good = dz * ahead > d * 0.25;
    if (d < 30 && good) {
      look = heading(dx, dz) + m.off! * 0.4; up = clamp(dy / d, -1.2, 1.2);
      if (m.shoot && p.fc === 0 && p.am > (level === 'hard' ? 0 : 1)) buttons |= BTN.fire;
      if (d > 5 && d < 14 && p.bc === 0 && m.dare && rand() < 0.03) { tap(BTN.bomb); up = clamp((d - 8) * 0.05 + dy * 0.05, -0.2, 0.6); }
      if (d < GIANT.r + 2 && p.g && p.fl === 0 && rand() < 0.2) tap(BTN.jump);
      if (d < GIANT.r + 1.5 && dy < 2.8 && p.pc === 0 && rand() < 0.1 + skill.dare * 0.4) { tap(BTN.push); [x, z] = [big[0], big[2]]; }
    }
  } else if (foe && !(p.ld && away > 6)) {
    const [dx, dy, dz] = [foe.x - p.x, foe.y + (foe.n > 0 ? 1.9 : 1) - p.y - 1.45, foe.z - p.z];
    const d = away || 1;
    const free = !hidden(s, at, p.x, p.y + 1.45, p.z, foe.x, foe.y + 1.6, foe.z);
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
