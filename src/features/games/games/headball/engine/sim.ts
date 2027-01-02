import { DT, HZ, draw, note, type ArenaSettings, type ArenaSim, type ArenaState, type BotLevel } from '../../../kit/arena/types.ts';
import { clamp } from '../../../kit/physics/num.ts';

import { PLACE_IDS, blow, calm, pitchOf, rulesOf, type Wind } from './places.ts';
import { CHOICE, DEFAULT_PAIR, MOST_INPUT, SKILLS, activeOf, choiceOf, costOf, isPair, pairOf, runSkills, skillsMeetBall, playSkill, wants, type Active, type Pair } from './skills.ts';

/**
 * Head football, seen from the side: x -5.2..5.2, y up from the grass. Two players that are mostly head, one boot each, a ball and two goals.
 * Seat 0 defends the left goal and looks to the right.
 */
export const HALF = 5.2;
export const MOUTH = 4.45;
export const BAR = 2.15;
export const ROOF = 6.6;
export const BALL = 0.3;
export const HEAD = 0.56;
/** Middle of the head above the feet. */
export const NECK = 1;
export const BODY = 0.36;
/** `kick` is the high shot (over the rival's head), `low` the flat one along the grass. */
export const BTN = { left: 1, right: 2, jump: 4, kick: 8, power: 16, low: 32, /** The second chosen skill; `power` is the first. */ second: 64 } as const;
const G = 15;
const RUN = 5;
const JUMP = 7.7;
const OVERTIME = 40 * HZ;
/** Steps a kick takes. */
export const KICK = 14;
const KICK_PAUSE = 22;
/** Seconds for choosing two skills before the match, and the count that follows as soon as both are ready. */
export const PICK = 12 * HZ;
export const COUNT = 3 * HZ;
/** Beside the choice in an input: "I am ready". */
export const READY = 1;
export const FULL = 100;

export type Extra = 1 | 2 | 3 | 4;
export const KINDS = ['freeze', 'giant', 'quick', 'wide'] as const;

export interface Man { /** The two chosen skills, what is going on, and the last shot for the echo (missing in a state from an older server). */ sk?: Pair; on?: Active[]; shot?: [number, number]; x: number; y: number; vx: number; vy: number; /** Steps since the kick began, 0 = the boot rests. */ kick: number; /** The kick under way: 1 = the flat one (may be missing in a state from an older server). */ flat?: 0 | 1; /** Steps until the next one. */ rest: number; /** Steps until a touch counts as a new header: a ball that lies on the head is one, not sixty a second. */ nod: number; energy: number; /** Steps the fire boot is still ready. */ hot: number; ice: number; giant: number; quick: number; /** My goal is higher. */ wide: number }
export interface HeadState extends ArenaState {
  men: [Man, Man];
  ball: [x: number, y: number, vx: number, vy: number];
  /** Steps the ball still burns, and whose it is. */
  fire: number;
  by: 0 | 1;
  hold: number;
  left: number;
  goals: number;
  extras: boolean;
  token: [x: number, y: number, kind: Extra] | null;
  next: number;
  stuck: number;
  kicks: [number, number];
  headers: [number, number];
  supers: [number, number];
  /** Skills used, the super shot not counted. */
  uses: [number, number];
  /** Before the first whistle: 1, plus 2 / 4 for each player who has said "ready"; 0 afterwards. */
  pick: number;
  /** Which of `PLACE_IDS`, and the wind over the roof (both missing in a state from an older server). */
  at?: number;
  air?: Wind;
  rng: number;
}

export const headSize = (m: Man): number => (m.giant > 0 ? HEAD * 1.45 : HEAD);
export const neck = (m: Man): number => (m.giant > 0 ? NECK + 0.24 : NECK);
export const barOf = (m: Man): number => (m.wide > 0 ? BAR + 0.75 : BAR) - (activeOf(m, 'spring') ? 0.35 : 0);
const man = (x: number): Man => ({ x, y: 0, vx: 0, vy: 0, kick: 0, rest: 0, nod: 0, sk: [...DEFAULT_PAIR], on: [], energy: 30, hot: 0, ice: 0, giant: 0, quick: 0, wide: 0 });

function kickOff(s: HeadState, hold: number, to: number): void {
  for (const n of [0, 1] as const) { const m = s.men[n]; Object.assign(m, { x: n === 0 ? -2.6 : 2.6, y: 0, vx: 0, vy: 0, kick: 0, rest: 0, ice: 0, on: [] }); }
  s.ball = [0, 3.4, to * 0.6, 0];
  s.fire = 0;
  s.stuck = 0;
  s.hold = hold;
}

/** The ball leaves a round thing that moves with (mx, my). Returns how hard they met. */
function meet(b: HeadState['ball'], x: number, y: number, reach: number, mx: number, my: number, give: number): number {
  let [nx, ny] = [b[0] - x, b[1] - y];
  const q = nx * nx + ny * ny;
  if (q >= reach * reach) return 0;
  const d = Math.sqrt(q);
  if (d < 1e-6) { nx = 0; ny = 1; } else { nx /= d; ny /= d; }
  b[0] = x + nx * reach; b[1] = y + ny * reach;
  const v = (b[2] - mx) * nx + (b[3] - my) * ny;
  if (v >= 0) return 0.0001;
  b[2] -= nx * v * (1 + give); b[3] -= ny * v * (1 + give);
  return -v;
}

export const headballSim: ArenaSim<HeadState> = {
  id: 'headball',

  create(settings: ArenaSettings, seed) {
    const s: HeadState = {
      k: 0, in: [[0], [0]], score: [0, 0], won: null, ev: [], men: [man(-2.6), man(2.6)], ball: [0, 3.4, 0, 0], fire: 0, by: 0, hold: 0, left: (Number(settings.length) || 90) * HZ, goals: Number(settings.goals) || 99,
      extras: settings.extras !== 'off', token: null, next: 8 * HZ, stuck: 0, kicks: [0, 0], headers: [0, 0], supers: [0, 0], uses: [0, 0], pick: 1, at: PLACE_IDS.indexOf(pitchOf(settings)), rng: seed >>> 0,
    };
    if (rulesOf(s).wind) s.air = calm(s);
    kickOff(s, settings.pick === 'off' ? COUNT : PICK, draw(s) < 0.5 ? -1 : 1);
    return s;
  },

  clean(raw) {
    if (!Array.isArray(raw) || raw.length !== 1) return null;
    const v = (raw as unknown[])[0];
    return typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < MOST_INPUT && (v < CHOICE || isPair(pairOf(v))) ? [v] : null;
  },

  step(s, inputs) {
    s.k += 1;
    const before = s.in;
    s.in = [inputs[0], inputs[1]];
    // until the first whistle everybody may still choose; when both are ready the count begins
    if (s.pick && s.hold > 0) {
      for (const n of [0, 1] as const) { const p = pairOf(inputs[n][0]!); if (isPair(p)) s.men[n].sk = p; if (p && inputs[n][0]! % CHOICE === READY) s.pick |= 2 << n; }
      if (s.pick === 7 && s.hold > COUNT) s.hold = COUNT;
    } else s.pick = 0;
    if (s.hold > 0) { s.hold -= 1; if (s.hold === 0) note(s, 'go', 0, 0, 1); return; }
    if (s.left > -OVERTIME) s.left -= 1;
    if (s.left === 0 && s.score[0] !== s.score[1]) { s.won = s.score[0] > s.score[1] ? 0 : 1; return; }
    if (s.left === 0) note(s, 'golden', 0, 0, 1);
    if (s.left <= -OVERTIME) { s.won = -1; return; }

    const place = rulesOf(s);
    const wind = blow(s);
    for (const n of [0, 1] as const) {
      const m = s.men[n];
      const b = m.ice > 0 ? 0 : inputs[n][0]! % CHOICE;
      const was = (before[n][0] ?? 0) % CHOICE;
      const fresh = b & ~was;
      const slip = activeOf(m, 'rug');
      const hop = activeOf(m, 'hop');
      const want = ((b & BTN.right ? 1 : 0) - (b & BTN.left ? 1 : 0)) * RUN * (m.quick > 0 ? 1.45 : 1);
      const grip = m.y > 0 ? Math.min(18, place.grip) : place.grip;
      m.vx += clamp(want - m.vx, -grip * DT, grip * DT);
      if (slip) m.vx = slip[2] * 5.2;
      if (fresh & BTN.jump && m.y > 0.15 && hop && hop[2] > 0) { hop[2] -= 1; m.vy = JUMP * 0.86; note(s, 'hop', m.x, m.y, 1); }
      if (m.y === 0 && hop) hop[2] = 2;
      if (b & BTN.jump && m.y === 0 && !slip) { m.vy = JUMP * (m.quick > 0 ? 1.08 : 1); note(s, 'jump', m.x, 0, 1); }
      if (m.y > 0 || m.vy > 0) { m.vy -= G * 1.35 * DT; m.y += m.vy * DT; if (m.y <= 0) { m.y = 0; m.vy = 0; } }
      m.x = clamp(m.x + m.vx * DT, -MOUTH + 0.1, MOUTH - 0.1);
      if (m.kick > 0) { m.kick += 1; if (m.kick > KICK) m.kick = 0; }
      if (m.rest > 0) m.rest -= 1;
      if (m.nod > 0) m.nod -= 1;
      if (fresh & (BTN.kick | BTN.low) && m.rest === 0) { m.kick = 1; m.flat = fresh & BTN.kick ? 0 : 1; m.rest = KICK_PAUSE; note(s, 'swing', m.x, m.y, 1); }
      const [one, two] = m.sk ?? DEFAULT_PAIR;
      if (fresh & BTN.power && one !== 0) playSkill(s, n, one);
      if (fresh & BTN.second && two !== 0) playSkill(s, n, two);
      runSkills(s, n);
      if (((b & BTN.power && one === 0) || (b & BTN.second && two === 0)) && m.energy >= FULL && m.hot === 0) { m.energy = 0; m.hot = 5 * HZ; s.supers[n] += 1; note(s, 'power', n, 0, 1); }
      for (const k of ['hot', 'ice', 'giant', 'quick', 'wide'] as const) if (m[k] > 0) m[k] -= 1;
      if (m.hot === 0) m.energy = Math.min(FULL, m.energy + 4.2 * DT);
    }
    // They push each other.
    const [a, c] = s.men;
    const reach = headSize(a) + headSize(c) - 0.12;
    if (Math.abs(a.x - c.x) < reach && Math.abs(a.y - c.y) < 1.5) {
      const w = a.x <= c.x ? 1 : -1;
      const gap = (reach - Math.abs(a.x - c.x)) / 2;
      a.x = clamp(a.x - w * gap, -MOUTH + 0.1, MOUTH - 0.1); c.x = clamp(c.x + w * gap, -MOUTH + 0.1, MOUTH - 0.1);
    }

    const b = s.ball;
    for (let part = 0; part < 3; part += 1) {
      const dt = DT / 3;
      b[3] -= G * (s.fire > 0 ? 0.12 : 0.62) * dt;
      // the wind takes what flies, not what rolls
      if (b[1] > BALL + 0.1 && s.fire === 0) b[2] += wind * dt;
      b[0] += b[2] * dt; b[1] += b[3] * dt;
      for (const n of [0, 1] as const) {
        const m = s.men[n];
        const look = n === 0 ? 1 : -1;
        skillsMeetBall(s, n, m.y + neck(m), dt);
        const hot = s.fire > 0 && s.by !== n;
        const r = headSize(m);
        const onHead = meet(b, m.x, m.y + neck(m) + (r - HEAD), r + BALL, m.vx, m.vy, 0.62);
        const onBody = meet(b, m.x, m.y + BODY, BODY + BALL, m.vx, m.vy, 0.4);
        if (onHead > 1.5 && m.nod === 0) { m.nod = 15; s.headers[n] += 1; m.energy = Math.min(FULL, m.energy + 2); note(s, 'head', b[0], b[1], onHead); }
        else if (onBody > 1.4) note(s, 'touch', b[0], b[1], onBody);
        if ((onHead > 0 || onBody > 0) && hot) { m.vx = -look * 7; m.vy = Math.max(m.vy, 2.5); m.y = Math.max(m.y, 0.01); s.fire = 0; b[2] *= 0.4; note(s, 'knock', m.x, m.y, 1); }
        if (onHead > 0 || onBody > 0) s.by = n;
        // The boot: in front of the feet while it swings.
        if (m.kick > 0 && m.kick <= 8) {
          const [fx, fy] = [m.x + look * (0.5 + m.kick * 0.05), m.y + 0.22 + m.kick * 0.05];
          const [dx, dy] = [b[0] - fx, b[1] - fy];
          if (dx * dx + dy * dy < 0.66 * 0.66) {
            const high = clamp((b[1] - m.y - 0.2) / 0.9, 0, 1);
            const flat = m.flat === 1;
            // Flat: hard and along the grass, a ball in the air is smashed down. High: over the rival's head.
            if (m.hot > 0) { b[2] = look * (flat ? 15.5 : 14); b[3] = flat ? 1.2 - high * 1.6 : 3 + high; s.fire = Math.round(1.3 * HZ); m.hot = 0; note(s, 'fire', b[0], b[1], 1); }
            else { b[2] = look * (flat ? 11.2 : 7.5 - high * 1.2) + m.vx * 0.35; b[3] = flat ? 1.5 - high * 2.6 : 6.9 + high * 1.3; s.fire = 0; note(s, 'kick', b[0], b[1], flat ? 2 : 1); }
            m.shot = [b[2], b[3]]; s.by = n; s.kicks[n] += 1; m.energy = Math.min(FULL, m.energy + 5); m.kick = 9;
          }
        }
      }
      // Grass, roof, walls, crossbars.
      if (b[1] < BALL) { b[1] = BALL; if (b[3] < 0) { if (b[3] < -1.2) note(s, 'bounce', b[0], 0, -b[3]); b[3] *= -place.bounce; b[2] *= place.roll; } }
      if (b[1] > ROOF - BALL) { b[1] = ROOF - BALL; if (b[3] > 0) b[3] *= -0.6; }
      if (Math.abs(b[0]) > HALF - BALL) { const w = b[0] > 0 ? 1 : -1; b[0] = w * (HALF - BALL); if (b[2] * w > 0) { if (Math.abs(b[2]) > 1.5) note(s, 'wall', b[0], b[1], Math.abs(b[2])); b[2] *= -place.wall; } }
      for (const n of [0, 1] as const) {
        const w = n === 0 ? -1 : 1;
        const top = barOf(s.men[n]);
        // The bar leans a little towards the pitch, so no ball lies on it for ever.
        const t = clamp((w * b[0] - MOUTH) / (HALF - MOUTH), 0, 1);
        const hit = meet(b, w * (MOUTH + t * (HALF - MOUTH)), top + t * 0.12, BALL + 0.07, 0, 0, activeOf(s.men[n], 'spring') ? 1.7 : 0.6);
        if (hit > 0.8) note(s, 'bar', b[0], b[1], hit);
        if (hit > 0 && t > 0 && b[1] > top) b[2] -= w * 0.12;
      }
      const v = Math.sqrt(b[2] * b[2] + b[3] * b[3]);
      if (v > 17) { b[2] *= 17 / v; b[3] *= 17 / v; }
      const w = b[0] > 0 ? 1 : 0;
      if (Math.abs(b[0]) > MOUTH + BALL * 0.7 && b[1] < barOf(s.men[w])) {
        const n = w === 1 ? 0 : 1;
        s.score[n] += 1;
        s.men[w].energy = Math.min(FULL, s.men[w].energy + 22);
        note(s, 'goal', n, 0, s.fire > 0 ? 2 : 1);
        if (s.score[n] >= s.goals || s.left <= 0) { s.won = n; return; }
        kickOff(s, Math.round(1.8 * HZ), w === 1 ? 1 : -1);
        return;
      }
    }
    if (s.fire > 0) s.fire -= 1;
    // A ball that hardly moves (caught between two players) is thrown in again.
    s.stuck = Math.abs(b[2]) + Math.abs(b[3]) < 0.9 && b[1] < 2 ? s.stuck + 1 : 0;
    if (s.stuck > 4 * HZ) { s.stuck = 0; b[2] = (draw(s) - 0.5) * 3; b[3] = 8.5; note(s, 'late', b[0], b[1], 1); }

    if (!s.extras) return;
    if (s.token) {
      const [x, y, kind] = s.token;
      const taker = ([0, 1] as const).find((n) => { const m = s.men[n]; return (m.x - x) * (m.x - x) + (m.y + NECK - y) * (m.y + NECK - y) < (headSize(m) + 0.34) * (headSize(m) + 0.34); });
      const ball = (b[0] - x) * (b[0] - x) + (b[1] - y) * (b[1] - y) < (BALL + 0.34) * (BALL + 0.34);
      const n = taker ?? (ball ? s.by : undefined);
      if (n !== undefined) {
        const other = n === 0 ? 1 : 0;
        if (kind === 1) s.men[other].ice = Math.round(2.2 * HZ); else if (kind === 2) s.men[n].giant = 8 * HZ; else if (kind === 3) s.men[n].quick = 7 * HZ; else s.men[other].wide = 9 * HZ;
        note(s, `x${kind}`, n, 0, 1);
        s.token = null;
        s.next = Math.round((8 + draw(s) * 6) * HZ);
      }
    } else if (s.next > 0) s.next -= 1;
    else if (s.rng >= 0) { s.token = [(draw(s) - 0.5) * 6, 2.1 + draw(s) * 1.1, (1 + Math.floor(draw(s) * 4)) as Extra]; note(s, 'token', s.token[0], s.token[1], 1); }
  },

  snap: 2.2,
  points: (s) => [s.men[0].x, s.men[0].y, s.men[1].x, s.men[1].y, s.ball[0], s.ball[1]],

  bot(s, seat, level, memory, rand) {
    const l = LEVELS[level];
    memory.wait = (memory.wait ?? 0) - 1;
    if (memory.wait > 0) return [memory.keys ?? 0];
    memory.wait = l.look;
    const m = s.men[seat];
    const look = seat === 0 ? 1 : -1;
    // Everything as if I played from the left.
    const [mx, bx, by, vx, vy] = [m.x * look, s.ball[0] * look, s.ball[1], s.ball[2] * look, s.ball[3]];
    let keys = 0;
    // Somebody right in front of me: over the head. A free way or the goal close by: flat.
    const wall = s.men[seat === 0 ? 1 : 0].x * look - mx;
    const shot = () => (rand() < (wall > 0.4 && wall < 2.8 ? 0.7 : MOUTH - mx < 3 ? 0.15 : 0.4) ? BTN.kick : BTN.low);
    // Where it will be when it comes down to head height.
    const drop = Math.max(0, by - 1.5);
    const t = Math.min(1.1, (vy + Math.sqrt(Math.max(0, vy * vy + 2 * G * 0.62 * drop))) / (G * 0.62));
    const at = clamp(bx + vx * t * l.sees, -HALF, HALF) + (rand() - 0.5) * l.miss;
    // Always a little behind the ball; near my goal when it is far away.
    let to = at - 0.62;
    if (bx > 2.2 && vx > 0.5) to = -0.6;
    if (bx < mx - 0.2) to = bx - 1.1;
    if (s.token && level !== 'easy' && Math.abs(s.token[0] * look - mx) < 1.6 && bx > mx + 1.5) to = s.token[0] * look;
    if (to > mx + 0.18) keys |= look === 1 ? BTN.right : BTN.left;
    else if (to < mx - 0.18) keys |= look === 1 ? BTN.left : BTN.right;
    const near = bx - mx;
    if (near > 0 && near < 1.25 && by < m.y + 1.25 && rand() < l.kick) keys |= shot();
    if (near > -0.5 && near < 1.3 && by > 1.7 && by < 3.1 && vy < 2.5 && rand() < l.jump) keys |= BTN.jump;
    if (bx < mx && by < 1.4 && near > -1.3) keys |= BTN.jump;
    // Head to head with the ball between us: jump over it or kick it free instead of pushing.
    const other = s.men[seat === 0 ? 1 : 0].x * look;
    if (s.stuck > 25 || (Math.abs(other - mx) < 1.45 && Math.abs(near) < 0.9 && by < 2)) { const r = rand(); if (r < 0.35) keys |= BTN.jump; if (r > 0.25) keys |= shot(); if (r > 0.85) keys = look === 1 ? BTN.left : BTN.right; }
    // before the whistle it chooses two at random, different from match to match
    if (s.hold > 0 && s.pick) {
      if (memory.pair === undefined) { const a = Math.floor(rand() * SKILLS.length); memory.pair = choiceOf([a, (a + 1 + Math.floor(rand() * (SKILLS.length - 1))) % SKILLS.length]); }
      memory.keys = 0;
      return [memory.pair + (s.k > HZ ? READY : 0)];
    }
    (m.sk ?? DEFAULT_PAIR).forEach((id, slot) => {
      const use = id === 0 ? m.energy >= FULL && near > 0 && near < 2.5 : (m.energy >= costOf(id) || (SKILLS[id] === 'kite' && !!activeOf(m, 'kite'))) && wants(SKILLS[id]!, m, bx, mx, by, vx, vy, other);
      if (use && rand() < l.skill) keys |= slot === 0 ? BTN.power : BTN.second;
    });
    // A shot needs a new press: let the button go in between.
    for (const bit of [BTN.kick, BTN.low, BTN.second, BTN.power]) if ((memory.keys ?? 0) & bit) keys &= ~bit;
    memory.keys = keys;
    return [keys];
  },

  stats: (s) => ({ kicks: [...s.kicks], headers: [...s.headers], supers: [...s.supers], skills: [...(s.uses ?? [0, 0])] }),
};
const LEVELS: Readonly<Record<BotLevel, { look: number; miss: number; kick: number; jump: number; sees: number; /** How readily a skill is used. */ skill: number }>> = { easy: { look: 17, miss: 1.3, kick: 0.45, jump: 0.3, sees: 0.4, skill: 0.2 }, medium: { look: 12, miss: 0.9, kick: 0.6, jump: 0.45, sees: 0.65, skill: 0.5 }, hard: { look: 4, miss: 0.1, kick: 0.9, jump: 0.6, sees: 1, skill: 0.9 } };
