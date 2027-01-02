import { DT, HZ, draw, note, type ArenaSettings, type ArenaSim, type ArenaState, type BotLevel, type Input } from '../../../kit/arena/types.ts';
import { TAU, clamp, sin } from '../../../kit/physics/num.ts';

import { CLUB, FAST, JELLY_KICK, JELLY_LEAST, JELLY_R, MARK_AGE, MARK_DRAG, MARK_MOST, MARK_R, MARK_STEPS, PULL, PULL_SOFT, SAVES_FOR_FAST, jellyAt, placeFor, type Place } from './places.ts';

/**
 * Air hockey: a table with x -0.5..0.5 and z -0.9..0.9. Seat 0 plays at z > 0, seat 1 at z < 0. The hand says where the mallet should be; the
 * simulation moves it there no faster than an arm could.
 */
export const HALF = { x: 0.5, z: 0.9 } as const;
export const PUCK = 0.045;
export const MALLET = 0.07;
export const GOAL = 0.17;
const ARM = 5.5;
export const KINDS = ['big', 'twin', 'shield', 'rocket'] as const;
export type Extra = 1 | 2 | 3 | 4;
const EXTRA_SECONDS = 8;

export interface HockeyState extends ArenaState {
  pucks: [x: number, z: number, vx: number, vz: number][];
  mallets: [[number, number], [number, number]];
  /** Steps until the puck may move (count-in, after a goal). */
  hold: number;
  /** Steps left to play; 0 = the next goal wins. */
  left: number;
  goals: number;
  top: number;
  extras: boolean;
  token: [x: number, z: number, kind: Extra] | null;
  /** Steps until the next token. */
  next: number;
  /** Steps an effect still lasts: big mallet, shield, rocket, per side. */
  big: [number, number];
  shield: [number, number];
  rocket: [number, number];
  last: 0 | 1;
  /** How long the first puck has been in one half (steps; negative = the far half). */
  sleep: number;
  hits: [number, number];
  saves: [number, number];
  fastest: [number, number];
  rng: number;
  place: Place;
  /** The mallet of each side (`CLUBS`), chosen before the first whistle. */
  club: [number, number];
  /** Saves in a row; the loaded fast shot. */
  row: [number, number];
  fast: [0 | 1, 0 | 1];
  /** Lake: scratches in the ice, in thousandths, oldest first, and the step of the newest. */
  marks: [x: number, z: number, k: number][];
}

export const malletSize = (s: HockeyState, n: 0 | 1): number => (s.big[n] > 0 ? MALLET * 1.4 : MALLET) * CLUB[s.club[n]]!.size;
export const goalHalf = (s: HockeyState, n: 0 | 1): number => (s.shield[n] > 0 ? GOAL * 0.55 : GOAL);
const TOP: Readonly<Record<string, number>> = { calm: 2, normal: 2.7, fast: 3.5 };
const OVERTIME = 45 * HZ;
/** Before the first whistle: time to choose a mallet. */
export const COUNT_IN = 5 * HZ;

function serve(s: HockeyState, to: 0 | 1, hold: number): void {
  s.pucks = [[0, to === 0 ? 0.22 : -0.22, 0, 0]];
  s.hold = hold;
  s.sleep = 0;
}

function bounceAt(p: HockeyState['pucks'][number], x: number, z: number, reach: number, mx: number, mz: number, give: number, top: number): number {
  let nx = p[0] - x;
  let nz = p[1] - z;
  const q = nx * nx + nz * nz;
  if (q >= reach * reach) return 0;
  const d = Math.sqrt(q);
  if (d < 1e-6) { nx = 0; nz = 1; } else { nx /= d; nz /= d; }
  p[0] = x + nx * reach; p[1] = z + nz * reach;
  const vn = (p[2] - mx) * nx + (p[3] - mz) * nz;
  if (vn >= 0) return 0.0001;
  p[2] -= nx * vn * (1 + give); p[3] -= nz * vn * (1 + give);
  const v = Math.sqrt(p[2] * p[2] + p[3] * p[3]);
  if (v > top) { p[2] *= top / v; p[3] *= top / v; }
  return -vn;
}

export const hockeySim: ArenaSim<HockeyState> = {
  id: 'hockey',

  create(settings: ArenaSettings, seed) {
    const s: HockeyState = {
      k: 0, in: [[0, 620], [0, -620]], score: [0, 0], won: null, ev: [], pucks: [], mallets: [[0, 0.62], [0, -0.62]], hold: 0, left: (Number(settings.length) || 150) * HZ, goals: Number(settings.goals) || 7,
      top: TOP[String(settings.speed)] ?? TOP.normal!, extras: settings.extras !== 'off', token: null, next: 9 * HZ, big: [0, 0], shield: [0, 0], rocket: [0, 0], last: 0, sleep: 0, hits: [0, 0], saves: [0, 0], fastest: [0, 0], rng: seed >>> 0,
      place: placeFor(settings), club: [0, 0], row: [0, 0], fast: [0, 0], marks: [],
    };
    serve(s, draw(s) < 0.5 ? 0 : 1, COUNT_IN);
    return s;
  },

  clean(raw) {
    if (!Array.isArray(raw) || raw.length < 2 || raw.length > 3) return null;
    const [x, z, club = 0] = raw as unknown[];
    if (!Number.isInteger(club) || (club as number) < 0 || (club as number) >= CLUB.length) return null;
    if (typeof x !== 'number' || typeof z !== 'number' || !Number.isFinite(x) || !Number.isFinite(z)) return null;
    return [Math.round(clamp(x, -600, 600)), Math.round(clamp(z, -1000, 1000)), club as number];
  },

  step(s, inputs) {
    s.k += 1;
    s.in = [inputs[0], inputs[1]];
    // The mallet is chosen before the first whistle and stays.
    if (s.hold > 0 && s.k <= COUNT_IN) for (const n of [0, 1] as const) s.club[n] = inputs[n][2] ?? 0;
    // Mallets go where the hands are.
    const speed: [number, number][] = [[0, 0], [0, 0]];
    for (const n of [0, 1] as const) {
      const r = malletSize(s, n);
      const m = s.mallets[n];
      const side = n === 0 ? 1 : -1;
      const tx = clamp(inputs[n][0]! / 1000, -HALF.x + r, HALF.x - r);
      const tz = side * clamp((side * inputs[n][1]!) / 1000, r, HALF.z - r);
      const [dx, dz] = [tx - m[0], tz - m[1]];
      const d = Math.sqrt(dx * dx + dz * dz);
      const most = ARM * CLUB[s.club[n]]!.arm * DT;
      const f = d > most ? most / d : 1;
      const [ox, oz] = [m[0], m[1]];
      m[0] += dx * f; m[1] += dz * f;
      speed[n] = [(m[0] - ox) / DT, (m[1] - oz) / DT];
      if (s.big[n] > 0) s.big[n] -= 1;
      if (s.shield[n] > 0) s.shield[n] -= 1;
      if (s.rocket[n] > 0) s.rocket[n] -= 1;
    }
    if (s.hold > 0) {
      s.hold -= 1;
      if (s.hold === 0) note(s, 'go', 0, 0, 1);
      // A mallet on the resting puck may not push it before the start.
      return;
    }
    if (s.left > -OVERTIME) s.left -= 1;
    if (s.left === 0 && s.score[0] !== s.score[1]) { s.won = s.score[0] > s.score[1] ? 0 : 1; return; }
    if (s.left === 0) note(s, 'golden', 0, 0, 1);
    if (s.left <= -OVERTIME) { s.won = -1; return; }

    let goal: 0 | 1 | null = null;
    const jelly = s.place === 'deep' ? [jellyAt(0, s.k), jellyAt(1, s.k)] : null;
    for (const p of s.pucks) {
      if (s.place === 'orbit') {
        const q = p[0] * p[0] + p[1] * p[1] + PULL_SOFT * PULL_SOFT;
        const a = (PULL / (q * Math.sqrt(q))) * DT;
        p[2] -= p[0] * a; p[3] -= p[1] * a;
      }
      if (s.place === 'lake') {
        let held = false;
        for (const m of s.marks) { if (s.k - m[2] < MARK_AGE) break; const [dx, dz] = [p[0] - m[0] / 1000, p[1] - m[1] / 1000]; if (dx * dx + dz * dz < MARK_R * MARK_R) { held = true; break; } }
        if (held) { p[2] *= 1 - MARK_DRAG * DT; p[3] *= 1 - MARK_DRAG * DT; }
      }
      for (let part = 0; part < 3 && goal === null; part += 1) {
        const dt = DT / 3;
        p[0] += p[2] * dt; p[1] += p[3] * dt;
        for (const n of [0, 1] as const) {
          const top = s.top * (s.rocket[n] > 0 ? 1.4 : 1) * CLUB[s.club[n]]!.top * (s.fast[n] ? FAST : 1);
          const r = malletSize(s, n);
          const m = s.mallets[n];
          const back = 1 - (part + 1) / 3;
          const hit = bounceAt(p, m[0] - speed[n]![0] * DT * back, m[1] - speed[n]![1] * DT * back, r + PUCK, speed[n]![0], speed[n]![1], CLUB[s.club[n]]!.give, top);
          if (hit > 0.05) {
            const v = Math.sqrt(p[2] * p[2] + p[3] * p[3]);
            if (s.fast[n] && hit > 1.2) {
              // the loaded shot: as fast as it may fly, whatever the arm did
              const boost = v > 1e-6 ? top / v : 1;
              p[2] *= boost; p[3] *= boost; s.fast[n] = 0; note(s, 'fast', n, 0, 1);
            }
            if (p[1] * (n === 0 ? 1 : -1) > 0.62 && hit > 1) {
              s.saves[n] += 1;
              if (!s.fast[n] && s.last !== n) { s.row[n] += 1; if (s.row[n] >= SAVES_FOR_FAST) { s.row[n] = 0; s.fast[n] = 1; note(s, 'load', n, 0, 1); } }
            }
            s.last = n; s.hits[n] += 1; s.fastest[n] = Math.max(s.fastest[n], Math.round(v * 100) / 100);
            if (hit > 0.15) note(s, 'hit', p[0], p[1], hit);
          }
        }
        // Boards; the goal mouths are open.
        if (p[0] > HALF.x - PUCK || p[0] < -HALF.x + PUCK) { const w = p[0] > 0 ? 1 : -1; p[0] = w * (HALF.x - PUCK); if (p[2] * w > 0) { if (Math.abs(p[2]) > 0.15) note(s, 'wall', w * HALF.x, p[1], Math.abs(p[2])); p[2] *= -0.9;
          if (jelly && Math.abs(p[1] - jelly[w > 0 ? 0 : 1]!) < JELLY_R) {
            const v = Math.sqrt(p[2] * p[2] + p[3] * p[3]);
            const want = Math.min(s.top * 1.2, Math.max(JELLY_LEAST, v * JELLY_KICK));
            if (v > 0.05 && want > v) { p[2] *= want / v; p[3] *= want / v; }
            note(s, 'jelly', w * HALF.x, p[1], want);
          } } }
        const w = p[1] > 0 ? 1 : -1;
        const g = goalHalf(s, w > 0 ? 0 : 1);
        if (Math.abs(p[1]) > HALF.z - PUCK) {
          if (Math.abs(p[0]) < g - PUCK * 0.35) { if (Math.abs(p[1]) > HALF.z + PUCK) goal = w > 0 ? 1 : 0; }
          else if (Math.abs(p[1]) > HALF.z) { p[0] = clamp(p[0], -g + PUCK * 0.35, g - PUCK * 0.35); p[2] *= -0.5; }
          else { p[1] = w * (HALF.z - PUCK); if (p[3] * w > 0) { if (Math.abs(p[3]) > 0.15) note(s, 'wall', p[0], w * HALF.z, Math.abs(p[3])); p[3] *= -0.9; } }
        }
      }
      const drag = 1 - 0.22 * DT;
      p[2] *= drag; p[3] *= drag;
      if (goal !== null) break;
    }
    if (s.place === 'lake' && s.k % MARK_STEPS === 0) for (const p of s.pucks) if (p[2] * p[2] + p[3] * p[3] > 0.16) { s.marks.push([Math.round(p[0] * 1000), Math.round(p[1] * 1000), s.k]); if (s.marks.length > MARK_MOST) s.marks.shift(); }
    // Two pucks push each other away.
    if (goal === null && s.pucks.length > 1) {
      const [a, b] = [s.pucks[0]!, s.pucks[1]!];
      const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
      const d = Math.sqrt(dx * dx + dz * dz);
      if (d < 2 * PUCK && d > 1e-6) {
        const [nx, nz] = [dx / d, dz / d];
        const v = (b[2] - a[2]) * nx + (b[3] - a[3]) * nz;
        const gap = (2 * PUCK - d) / 2;
        a[0] -= nx * gap; a[1] -= nz * gap; b[0] += nx * gap; b[1] += nz * gap;
        if (v < 0) { a[2] += nx * v; a[3] += nz * v; b[2] -= nx * v; b[3] -= nz * v; }
      }
    }
    if (goal !== null) {
      s.score[goal] += 1;
      s.row[goal === 0 ? 1 : 0] = 0;
      note(s, 'goal', goal, 0, 1);
      if (s.score[goal] >= s.goals || s.left <= 0) { s.won = goal; return; }
      serve(s, goal === 0 ? 1 : 0, Math.round(1.6 * HZ));
      return;
    }

    // A puck may not be kept in one half for longer than seven seconds, and none may be out of reach.
    const p = s.pucks[0]!;
    s.sleep = p[1] >= 0 ? Math.max(1, s.sleep + 1) : Math.min(-1, s.sleep - 1);
    if (Math.abs(s.sleep) > 7 * HZ) { note(s, 'late', p[0], p[1], 1); serve(s, p[1] >= 0 ? 1 : 0, HZ); return; }

    if (!s.extras) return;
    if (s.token) {
      const [x, z, kind] = s.token;
      for (const q of s.pucks) if ((q[0] - x) * (q[0] - x) + (q[1] - z) * (q[1] - z) < 0.1 * 0.1) {
        const n = s.last;
        const span = EXTRA_SECONDS * HZ;
        if (kind === 1) s.big[n] = span; else if (kind === 3) s.shield[n] = span; else if (kind === 4) s.rocket[n] = span;
        else s.pucks.push([clamp(-q[0], -0.4, 0.4), -q[1] * 0.5, -q[2] * 0.7, -q[3] * 0.7]);
        note(s, `x${kind}`, n, 0, 1);
        s.token = null;
        s.next = Math.round((8 + draw(s) * 6) * HZ);
        break;
      }
    } else if (s.next > 0) s.next -= 1;
    else if (s.rng >= 0) {
      const kind = (1 + Math.floor(draw(s) * 4)) as Extra;
      s.token = [(draw(s) - 0.5) * 0.7, (draw(s) - 0.5) * 0.3, s.pucks.length > 1 && kind === 2 ? 1 : kind];
      note(s, 'token', s.token[0], s.token[1], 1);
    }
  },

  snap: 0.6,
  points: (s) => [s.mallets[0][0], s.mallets[0][1], s.mallets[1][0], s.mallets[1][1], s.pucks[0]?.[0] ?? 0, s.pucks[0]?.[1] ?? 0, s.pucks[1]?.[0] ?? 0, s.pucks[1]?.[1] ?? 0],

  bot(s, seat, level, memory, rand) {
    const l = LEVELS[level];
    const side = seat === 0 ? 1 : -1;
    // Looks again a few times a second; between the looks the hand goes on.
    memory.wait = (memory.wait ?? 0) - 1;
    if (memory.wait <= 0) {
      memory.wait = l.look;
      const p = [...s.pucks].sort((a, b) => b[1] * side - a[1] * side)[0]!;
      const [px, pz, vx, vz] = [p[0], p[1] * side, p[2], p[3] * side];
      const off = (rand() - 0.5) * l.miss;
      let x: number;
      let z: number;
      if (vz > 0.25 && pz < 0.55) {
        // It comes: where will it cross my line? Walls give it back.
        const line = 0.66;
        const t = (line - pz) / vz;
        let at = px + vx * t;
        for (let i = 0; i < 4 && Math.abs(at) > HALF.x - PUCK; i += 1) at = Math.sign(at) * 2 * (HALF.x - PUCK) - at;
        x = clamp(at, -0.3, 0.3) + off; z = line;
      } else if (pz > 0.05 && Math.abs(vz) < 1.3) {
        // It lies in my half: get behind it, then through it towards a spot in the goal.
        const aimX = (memory.aim ??= (rand() - 0.5) * 0.26);
        const [dx, dz] = [aimX - px, -HALF.z - pz];
        const d = Math.sqrt(dx * dx + dz * dz);
        const m = s.mallets[seat];
        const behind = m[1] * side > pz + 0.05 && Math.abs(m[0] - px) < 0.12;
        const k = behind ? 0.1 : -0.15;
        x = px + (dx / d) * k + off * 0.5; z = pz + (dz / d) * k;
        if (behind) memory.aim = (rand() - 0.5) * 0.26;
      } else { x = clamp(px * 0.45, -0.18, 0.18) + off; z = 0.68 + 0.04 * sin((s.k / 90) * TAU); }
      memory.x = x; memory.z = clamp(z, MALLET, HALF.z - MALLET);
    }
    const m = s.mallets[seat];
    const [dx, dz] = [(memory.x ?? 0) - m[0], (memory.z ?? 0.6) - m[1] * side];
    const d = Math.sqrt(dx * dx + dz * dz);
    const most = l.arm * DT;
    const f = d > most ? most / d : 1;
    memory.club ??= Math.floor(rand() * CLUB.length);
    return [Math.round((m[0] + dx * f) * 1000), Math.round((m[1] + dz * f * side) * 1000), memory.club];
  },

  stats: (s) => ({ hits: [...s.hits], saves: [...s.saves], fastest: [...s.fastest] }),
};
const LEVELS: Readonly<Record<BotLevel, { arm: number; look: number; miss: number }>> = { easy: { arm: 1.1, look: 16, miss: 0.2 }, medium: { arm: 1.9, look: 9, miss: 0.1 }, hard: { arm: 3.2, look: 4, miss: 0.03 } };
/** Where seat 0 or 1 starts to hold the mallet. */
export const still = (n: 0 | 1): Input => [0, n === 0 ? 620 : -620];
/** One goal from the end of the match for somebody. */
export const matchPoint = (s: HockeyState): boolean => s.won === null && (s.left <= 0 || s.score[0] === s.goals - 1 || s.score[1] === s.goals - 1);
