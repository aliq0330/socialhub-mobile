import { hasQuit, noteQuit, type Quits } from '../../../kit/arena/party.ts';
import type { PartySim } from '../../../kit/arena/party.ts';
import type { ArenaSettings, Input } from '../../../kit/arena/types.ts';
import { draw } from '../../../kit/arena/types.ts';
import { clamp, cos, heading, length, sin } from '../../../kit/physics/num.ts';

import { botInput } from './bot.ts';
import { beginClock, beat, climb, pendulum, ring } from './clock.ts';
import { BODY, COLS, EYRIE, LEDGE, NEST, NOTHING, TILE, TILES, farStart, floorOf, groundAt, isLanding, keepInHome, keepOnLedge, levelAt, nestEdge, nestMid, rowZ, startOf, tileX, wayDone } from './course.ts';
import { EYE, HZ, LANE, REST, TAIL, TAIL_TOP, WAIT, WALL, WARN, burns, frontZ, lasts, type Drake } from './drakes.ts';
import { HOLD, load, rob, wear } from './kraken.ts';
import { RULES, mapOf, rowsOf, type MapId } from './maps.ts';
import { NO_SUN, beginTemple, carry, dropSun, throwSun, type Sun } from './temple.ts';

/**
 * Efsane Geçitler (docs/DRAGON.md): one way of moving over four passages (`maps.ts`); what only one of them knows is in `kraken.ts`, `clock.ts` and `temple.ts`.
 * Ejderha Geçidi: over glass to the dragon's nest. In every row one of three glasses is false; every half minute all of them come back and the
 * false ones move. Dragons burn and sweep the bridge, everybody may push everybody, and who falls starts again. The order at the end is the order of those who
 * stand in the nest then. Phones never hear which glass is false.
 */
export { HZ } from './drakes.ts';
const DT = 1 / HZ;
const T = (seconds: number): number => Math.round(seconds * HZ);
export const MOST = 8;
export const BTN = { jump: 1, push: 2 } as const;
const BUTTONS = 3;
/**
 * `air`: how well a body steers in the air, at most `float` fast. Every jump hangs for a moment at its top (`hang`); who keeps the button glides: down at
 * `sink`, along the bridge at `glide`, across it as quickly as ever. So another column is easily reached, and no row can be flown over (a test measures it).
 */
export const SPEED = { run: 4.3, float: 3.9, air: 0.26, jump: 4.75, fall: 14, hang: 0.72, glide: 1.7, sink: 1.5, drop: 9.5 } as const;
export const TIME = {
  /** After a push nobody can be pushed again for this long: two in a row left no chance at all. */
  spare: T(1.4), /** Four seconds for the story of the passage, then 3-2-1. */ intro: T(7), quiet: T(12), brawl: T(12), two: T(60), warnGlass: T(3), crack: T(0.24), pushAgain: T(1.15), pushAt: T(0.1), stun: T(0.36), safe: T(1.6), arrive: T(1.8), back: T(1.8), late: T(0.12), early: T(0.13), blame: T(2.6),
} as const;
/** Who is pushed turns towards the one who pushed and shoots backwards, on the ground, so that the next edge is the end of it (the scene shows a throw). */
export const PUSH = { reach: 1.35, power: 8.2, air: 6.2, wide: 0.25 } as const;
/** Points of who stands in the nest at the end, by place; the others have the share of the way they have come, 0..99. */
export const POINTS = [200, 170, 150, 135, 120, 112, 106, 101] as const;

/** A glass as everybody sees it. */
export const GLASS = { whole: 0, proven: 1, cracking: 2, gone: 3, /** The snake temple for a moment: this stone will not hold. */ shown: 4 } as const;
export const FLAG = { safe: 1, stun: 2, out: 4, burnt: 8, push: 16, nest: 32, /** Carries something; gold in threes of bits. */ load: 64 } as const;
/** What everything one carries costs, for each piece: run and flight, and the jump. */
export const LOAD = { pace: 0.065, jump: 0.03 } as const;
/** Radians a second of a gear. */
export const SPIN = 0.75;
/** A step a little too high is still climbed. */
const CLIMB = 0.24;

/** One body. Everything `drive` needs is in here, so that a phone can move its own ahead of the server. */
export interface Man {
  x: number; z: number; y: number; vx: number; vz: number; vy: number;
  /** Direction: 0 = towards +z, growing towards +x. */
  r: number;
  /** 0 stands, 1 runs, 2 in the air. */
  m: 0 | 1 | 2;
  /** Buttons in the last step. */
  b: number;
  /** What it stands on (`course.ts`). */
  g: number;
  /** Steps since it last stood; steps for which a jump pressed too early still counts. */
  off: number; want: number;
  /** Steps until pushing works again; steps without control; steps in which nothing can happen to it. */
  cp: number; stun: number; safe: number;
  /** Steps since it was lost (fell or burnt); 0 = playing. */
  out: number;
  /** Pieces it carries: gold, or the sun stone. */
  load?: number;
}
export interface Person extends Man {
  /** Side in the temple: 0 near, 1 far. */
  side: number;
  /** Gold in the boat, bells rung, suns brought home. */
  won: number;
  /** Landing it comes back to: 0 = the start, else its row + 1. Passes, catches and thefts for the table at the end. */
  home: number; deeds: number;
  /** Farthest row, for who has the same count. */
  best: number;
  /** When it reached the nest it stands in; 0 = not there. */
  there: number;
  burnt: boolean;
  falls: number; drops: number;
  /** Who pushed last, and when. */
  by: number; byAt: number;
  /** First arrival, in seconds. */
  secs: number;
}
export type Happened = readonly [k: number, kind: string, seat: number, x: number, z: number, n: number];
export type Phase = 'intro' | 'play' | 'over';

export interface State extends Quits {
  k: number; rng: number; ph: Phase; t: number; left: number;
  rows: number; renew: number; every: number;
  /** Everybody stands in the nest: steps until the match ends early; 0 = not everybody is there. */
  brawl: number;
  prints: boolean; temper: string;
  men: Person[];
  glass: number[]; crack: number[];
  /** Column of the false glass in each row, -1 = none. Never sent. */
  fake: number[];
  drakes: Drake[];
  ev: Happened[];
  map: MapId;
  /** Which way the gears turn: 1 or -1; the owl turns it round. */
  spin: number;
  /** The temple: suns of each side, the stone itself, steps for which the false stones still show, and what has been shown. */
  team: [number, number]; sun: Sun; flash: number; shown: number[];
}
export interface SeenMan { x: number; z: number; y: number; r: number; m: Man['m']; f: number }
export interface View {
  k: number; me: number; ph: Phase; t: number; left: number; rows: number;
  /** Steps until the glass comes back. */
  renew: number;
  /** Everybody is in the nest: steps left of the last brawl, else 0. */
  brawl: number;
  /** A figure per glass (GLASS), as one word. */
  glass: string;
  men: SeenMan[];
  own: Man | null;
  drakes: Drake[];
  /** Seats in the nest, first come first. */
  order: number[];
  /** Share of the way, 0..99, by seat. */
  way: number[];
  ev: Happened[];
  map: MapId; spin: number;
  /** Gold, bells or suns, by seat. */
  won: number[];
  team: [number, number];
  /** x, z, height, who carries it (-1 nobody), steps until it is there. */
  sun: readonly [number, number, number, number, number];
}

const down = (v: number): number => (v > 0 ? v - 1 : 0);
const wrap = (a: number): number => { let v = a; while (v > 3.141592653589793) v -= 6.283185307179586; while (v < -3.141592653589793) v += 6.283185307179586; return v; };
const r2 = (v: number): number => Math.round(v * 100) / 100;

/** On the way down with the button held: arms out, slowly. Below the glass nothing carries any more. */
export const glides = (p: Pick<Man, 'g' | 'vy' | 'y'>, buttons: number, level = 0): boolean => p.g === NOTHING && (buttons & BTN.jump) !== 0 && p.vy < 0 && p.y - level > -0.1;

/** One step of one body: the same on the server and, ahead of it, on its own phone. `glass(n)` tells how a glass stands. */
export function drive(p: Man, i: Input, rows: number, glass: (n: number) => number, held: boolean, map: MapId = 'dragon', spin = 1): void {
  const rules = RULES[map];
  const buttons = i[2]! & BUTTONS;
  const pressed = buttons & ~p.b;
  p.b = buttons;
  p.cp = down(p.cp); p.stun = down(p.stun); p.safe = down(p.safe);
  if (p.out > 0) {
    p.out += 1;
    // the way down is long: the throw dies away, the fall does not grow for ever
    p.vx *= 0.955; p.vz *= 0.955;
    p.vy = Math.max(-SPEED.drop, p.vy - SPEED.fall * DT); p.x += p.vx * DT; p.z += p.vz * DT; p.y += p.vy * DT;
    p.m = 2; p.g = NOTHING;
    return;
  }
  let [dx, dz] = [i[0]! / 100, i[1]! / 100];
  const len = length(dx, dz);
  if (len > 1) { dx /= len; dz /= len; }
  if (held) { dx = 0; dz = 0; }
  const push = Math.min(1, len);
  const free = !held && p.stun === 0;
  if (pressed & BTN.jump && free) p.want = TIME.early; else p.want = down(p.want);
  if (pressed & BTN.push && free && p.cp === 0) p.cp = TIME.pushAgain;
  // cracking glass gives no hold: nobody jumps off it
  const slips = (map === 'dragon' || map === 'temple') && p.g >= TILES && glass(p.g - TILES) >= GLASS.cracking && glass(p.g - TILES) <= GLASS.gone;
  const heavy = p.load ?? 0;
  let level = levelAt(p.z, rows, map);
  if (p.want > 0 && free && !slips && (p.g !== NOTHING || p.off < TIME.late)) { p.vy = SPEED.jump * (1 - LOAD.jump * heavy); p.g = NOTHING; p.off = TIME.late; p.want = 0; }
  const stands = p.g !== NOTHING;
  if (free) {
    const k = stands ? 0.38 : SPEED.air;
    const top = (stands ? SPEED.run : SPEED.float) * (1 - LOAD.pace * heavy);
    const along = glides(p, buttons, level) ? SPEED.glide : top;
    const quick = push < 0.12 ? 0 : Math.max(0.45, push);
    const n = push > 1e-6 && len > 0 ? 1 / Math.max(1e-6, length(dx, dz)) : 0;
    p.vx += (dx * n * quick * top - p.vx) * k;
    p.vz += (dz * n * quick * along - p.vz) * k;
    if (quick > 0) p.r = wrap(p.r + clamp(wrap(heading(dx, dz) - p.r), -0.45, 0.45));
  } else if (stands) { p.vx *= 0.88; p.vz *= 0.88; }
  if (length(p.vx, p.vz) < 0.03) { p.vx = 0; p.vz = 0; }
  p.x += p.vx * DT;
  p.z += p.vz * DT;
  // a gear takes along who stands on it
  if (rules.gears && stands && p.g >= TILES && !isLanding(map, Math.floor((p.g - TILES) / COLS))) {
    const n = p.g - TILES;
    const w = SPIN * spin * (n % 2 ? 1 : -1) * DT;
    const [cx, cz] = [p.x - tileX(n), p.z - rowZ(Math.floor(n / COLS))];
    p.x += cz * w; p.z -= cx * w; p.r = wrap(p.r + w);
  }
  if (p.y > -0.02) keepOnLedge(p);
  if (rules.twin && p.y > -0.02) keepInHome(p, rows);
  // egg, chest, bell or altar stands in the middle
  for (const mid of rules.twin ? [nestMid(rows), NEST.eggZ] : [nestMid(rows)]) {
    const [ex, ez] = [p.x, p.z - mid];
    const e = length(ex, ez);
    const wide = rules.heart + BODY;
    if (e < wide && p.y - levelAt(p.z, rows, map) < 1.2) { const k = e > 1e-6 ? wide / e : 1; p.x = e > 1e-6 ? ex * k : wide; p.z = mid + (e > 1e-6 ? ez * k : 0); }
  }
  const under = groundAt(p.x, p.z, rows, undefined, map);
  const holds = under !== NOTHING && (under < TILES || glass(under - TILES) !== GLASS.gone);
  level = under !== NOTHING ? floorOf(under, rows, map) : levelAt(p.z, rows, map);
  // over the edge of a lower row: a drop, not a step
  const step = stands && holds && Math.abs(level - p.y) < 0.06;
  if (stands) {
    if (step) { p.g = under; p.off = 0; p.y = level; p.vy = 0; } else { p.off = p.g >= TILES && glass(p.g - TILES) >= GLASS.cracking ? TIME.late : 1; p.g = NOTHING; p.vy = 0; }
  } else {
    p.off += 1;
    // a gap cannot be run over: whoever has sunk below the glass does not find hold on the next one
    const above = p.y > level - (rules.rise > 0 ? CLIMB : 0.02);
    p.vy -= SPEED.fall * DT * (Math.abs(p.vy) < 1.1 && p.y - level > 0.3 ? SPEED.hang : 1);
    if (free && glides(p, buttons, level)) p.vy = Math.max(-SPEED.sink, p.vy);
    p.y += p.vy * DT;
    if (p.vy <= 0 && p.y <= level && above && holds) { p.g = under; p.y = level; p.vy = 0; p.off = 0; }
    // what is missing below a higher step was the step: the fall counts from the row one came from
    if (p.y < Math.min(level, levelAt(p.z + TILE.gap, rows, map)) - 0.45) { p.out = 1; }
  }
  p.m = p.g === NOTHING ? 2 : length(p.vx, p.vz) > 0.25 ? 1 : 0;
}

export const say = (s: State, kind: string, seat: number, x: number, z: number, n = 0): void => {
  s.ev.push([s.k, kind, seat, r2(x), r2(z), r2(n)]);
  if (s.ev.length > 14) s.ev.splice(0, s.ev.length - 14);
};
export const between = (s: State, lo: number, hi: number): number => lo + Math.floor(draw(s) * (hi - lo + 1));

/** New glass everywhere. Nobody loses the glass they stand on: it is never the false one. */
function lay(s: State): void {
  const busy = new Set(s.men.filter((p) => p.out === 0 && p.g >= TILES).map((p) => p.g - TILES));
  for (let row = 0; row < s.rows; row += 1) {
    const free = [0, 1, 2].filter((c) => !busy.has(row * COLS + c));
    s.fake[row] = free.length ? free[between(s, 0, free.length - 1)]! : -1;
  }
  if (s.map === 'temple') beginTemple(s, busy);
  s.glass = s.glass.map((_, n) => (busy.has(n) ? GLASS.proven : GLASS.whole));
  s.crack = s.crack.map(() => 0);
}

/** Those who stand in the nest, first come first. */
export const inNest = (s: State): number[] => s.men.map((_, i) => i).filter((i) => s.men[i]!.there > 0).sort((a, b) => s.men[a]!.there - s.men[b]!.there || a - b);

function lose(s: State, p: Person, seat: number, burnt: boolean): void {
  if (p.out === 0) p.out = 1;
  p.burnt = burnt;
  p.falls += 1;
  const lost = p.there > 0 ? 1 : 0;
  p.there = 0;
  p.g = NOTHING;
  if (p.by >= 0 && p.by !== seat && s.k - p.byAt < TIME.blame) { s.men[p.by]!.drops += 1; say(s, 'drop', p.by, p.x, p.z, seat); }
  p.by = -1;
  if (s.map === 'temple') dropSun(s, seat, true);
  p.load = 0;
  say(s, burnt ? 'burnt' : 'fell', seat, p.x, p.z, lost);
}

/** Somebody leaves the match: the figure is gone and never comes back to the ledge. */
function quit(s: State, seat: number): void {
  noteQuit(s, seat);
  if (s.map === 'temple') dropSun(s, seat, true);
  Object.assign(s.men[seat]!, { out: 1, there: 0, g: NOTHING, burnt: false, by: -1, y: GONE, vx: 0, vy: 0, vz: 0, load: 0 });
}
/** Far below the lava. */
const GONE = -60;

function dragons(s: State): void {
  const played = s.k - TIME.intro;
  if (s.drakes.length === 1 && s.left <= TIME.two) { s.drakes.push({ kind: REST, a: 0, side: -s.drakes[0]!.side || 1, t: T(2), warn: WARN[s.temper]! }); say(s, 'second', -1, 0, 0); }
  s.drakes.forEach((d, n) => {
    if (d.kind === REST) {
      const other = s.drakes[1 - n];
      if (played < TIME.quiet || (d.t = down(d.t)) > 0 || (other && other.kind !== REST && other.t < T(1.2))) return;
      // nobody is burnt at home in the temple, and the owl turns back time whoever is where
      const nest = s.map === 'temple' ? 0 : s.map === 'clock' ? 1 : s.map === 'kraken' ? s.men.filter((p) => p.out === 0 && p.g === EYRIE).length : inNest(s).length;
      const out = s.men.filter((p) => p.g >= TILES).length;
      const roll = draw(s);
      const kind = nest > 0 && roll < Math.min(0.45, 0.16 + nest * 0.07) ? EYE : out === 0 ? (nest > 0 ? EYE : TAIL) : draw(s) < 0.36 ? TAIL : draw(s) < 0.55 ? LANE : WALL;
      let a = 0;
      if (kind === LANE) {
        // rather a column somebody is on
        const on = s.men.filter((p) => p.g >= TILES).map((p) => (p.g - TILES) % COLS);
        a = on.length && draw(s) < 0.7 ? on[between(s, 0, on.length - 1)]! : between(s, 0, 2);
      } else if (kind === WALL) {
        const on = s.men.filter((p) => p.g >= TILES).map((p) => Math.floor((p.g - TILES) / COLS));
        a = clamp(on.length ? on[between(s, 0, on.length - 1)]! - between(s, 0, 1) : between(s, 0, s.rows - 2), 0, s.rows - 2);
      } else if (kind === EYE) a = draw(s) < 0.5 ? -1 : 1;
      if (s.map !== 'dragon' && out === 0 && kind !== EYE) { d.t = T(1); return; }
      if (other && other.kind === kind && kind !== LANE) { d.t = T(1); return; }
      Object.assign(d, { kind, a, side: draw(s) < 0.5 ? -1 : 1, t: 0 });
      say(s, 'roar', -1, n, kind, a);
      return;
    }
    d.t += 1;
    const at = d.t - d.warn;
    if (at === 0) { say(s, 'blow', -1, n, d.kind, d.a); if (s.map === 'clock' && d.kind === EYE) s.spin = -s.spin; }
    if (at >= lasts(d.kind, s.rows)) { Object.assign(d, { kind: REST, t: Math.round(WAIT[s.temper]! * (0.75 + draw(s) * 0.5) * (s.left < TIME.two ? 0.8 : 1)) }); return; }
    if (at < 0 || (s.map === 'clock' && d.kind === EYE)) return;
    s.men.forEach((p, i) => {
      if (p.out > 0 || p.safe > 0) return;
      const high = p.y - levelAt(p.z, s.rows, s.map);
      if (d.kind === TAIL) {
        const now = frontZ(TAIL, at, s.rows);
        const was = frontZ(TAIL, at - 1, s.rows);
        if (p.z > now + 0.2 || p.z < was - 0.2 || high > TAIL_TOP || p.z > 0.3 || p.z < nestEdge(s.rows)) return;
        Object.assign(p, { vx: p.vx * 0.3 + (draw(s) - 0.5) * 2, vz: 6.4, vy: 3.3, g: NOTHING, off: TIME.late, stun: TIME.stun + 6, safe: 12, want: 0 });
        say(s, 'swept', i, p.x, p.z);
        return;
      }
      if (high < -0.2 || !burns(d, at, p.x, p.z, s.rows)) return;
      // the owl's wings burn nobody: they blow back along a column or across two rows
      if (s.map === 'clock') {
        Object.assign(p, d.kind === WALL ? { vx: -d.side * 7.6, vz: p.vz * 0.3, vy: 2.9 } : { vx: p.vx * 0.3, vz: 7.2, vy: 2.9 }, { g: NOTHING, off: TIME.late, stun: TIME.stun + 4, safe: T(1.3), want: 0 });
        say(s, 'swept', i, p.x, p.z);
        return;
      }
      // blown off: over the bridge into the nearest gap, in the nest outwards over its rim
      if (d.kind === EYE) { const x = p.x; const z = p.z - nestMid(s.rows); const l = length(x, z) || 1; Object.assign(p, { vx: (x / l) * 7.5 + d.a * 3, vz: (z / l) * 6.5, vy: 6 }); } else { const gap = p.x > 0 ? TILE.stepX / 2 : -TILE.stepX / 2; Object.assign(p, { vx: (gap - p.x) / 0.62, vz: 0.6, vy: 5 }); }
      lose(s, p, i, true);
    });
  });
}

export function step(s: State, inputs: readonly Input[]): void {
  s.k += 1;
  const held = s.ph !== 'play';
  if (s.ph === 'intro') { if ((s.t -= 1) <= 0) { s.ph = 'play'; say(s, 'go', -1, 0, 0); } } else if (s.ph === 'play') s.left -= 1;
  const glass = (n: number): number => s.glass[n] ?? GLASS.gone;
  const { map } = s;
  if (map === 'clock' && s.ph === 'play') { beat(s); pendulum(s); }
  s.men.forEach((p, i) => {
    if (hasQuit(s, i)) return;
    const was = { g: p.g, out: p.out };
    drive(p, inputs[i]!, s.rows, glass, held, map, s.spin);
    if (p.out === 1 && was.out === 0) lose(s, p, i, false);
    if (p.out > 0) {
      if (p.out > TIME.back) { const [x, z, g, r] = placeOf(s, i); Object.assign(p, { x, z, y: floorOf(g, s.rows, map), vx: 0, vz: 0, vy: 0, r, g, m: 0, out: 0, off: 0, stun: 0, safe: TIME.safe, want: 0, cp: 0, burnt: false }); say(s, 'back', i, x, z); }
      return;
    }
    if (p.g >= TILES) {
      const n = p.g - TILES;
      if (map === 'kraken') wear(s, n, was.g !== p.g, i);
      else if (map === 'clock') climb(s, p, i);
      else if (s.glass[n] === GLASS.whole || s.glass[n] === GLASS.shown) {
        if (s.fake[Math.floor(n / COLS)] === n % COLS) { s.glass[n] = GLASS.cracking; s.crack[n] = TIME.crack; say(s, 'crack', i, p.x, p.z, n); } else { s.glass[n] = GLASS.proven; say(s, 'proven', i, p.x, p.z, n); }
      }
      if (was.g !== p.g) say(s, 'land', i, p.x, p.z, n);
    } else if (map === 'kraken') load(s, p, i);
    else if (map === 'clock') ring(s, p, i);
    else if (map === 'temple') p.there = 0;
    else if (p.g === EYRIE && p.there === 0) {
      p.there = s.k;
      p.safe = Math.max(p.safe, TIME.arrive);
      if (p.secs === 0) p.secs = Math.max(1, Math.round((s.k - TIME.intro) / HZ));
      say(s, 'arrive', i, p.x, p.z, inNest(s).indexOf(i) + 1);
    }
  });

  if (map === 'temple') carry(s);

  // glass that breaks, and all of it new
  for (let n = 0; n < s.glass.length; n += 1) if (s.crack[n]! > 0 && (s.crack[n]! -= 1) === 0) { s.glass[n] = GLASS.gone; if (map === 'kraken') s.crack[n] = -HOLD.back; say(s, 'break', -1, n, 0); } else if (s.crack[n]! < 0 && (s.crack[n]! += 1) === 0) s.glass[n] = GLASS.whole;
  if (s.ph === 'play' && map !== 'clock' && (s.renew -= 1) <= 0) { s.renew = s.every; lay(s); say(s, 'renew', -1, 0, 0); }

  // pushing: a moment after the button, everybody in front of the hands
  const n = s.men.length;
  for (let i = 0; i < n; i += 1) {
    const p = s.men[i]!;
    if (p.out > 0 || p.cp !== TIME.pushAgain - TIME.pushAt) continue;
    if (map === 'temple' && s.sun.by === i) { throwSun(s, i); continue; }
    say(s, 'push', i, p.x, p.z);
    const [fx, fz] = [sin(p.r), cos(p.r)];
    for (let j = 0; j < n; j += 1) {
      const q = s.men[j]!;
      if (j === i || (map === 'temple' && q.side === p.side) || q.out > 0 || q.safe > 0 || (q.byAt > 0 && s.k - q.byAt < TIME.spare) || Math.abs(q.y - p.y) > 0.9) continue;
      const [dx, dz] = [q.x - p.x, q.z - p.z];
      const d = length(dx, dz);
      if (d > PUSH.reach || (d > 0.35 && (dx * fx + dz * fz) / d < PUSH.wide)) continue;
      const power = q.g === NOTHING ? PUSH.air : PUSH.power;
      const [ax, az] = d > 1e-6 ? [(dx / d) * 0.45 + fx * 0.55, (dz / d) * 0.45 + fz * 0.55] : [fx, fz];
      Object.assign(q, { vx: ax * power, vz: az * power, r: heading(-ax, -az), stun: TIME.stun, by: i, byAt: s.k, want: 0 });
      say(s, 'hit', j, q.x, q.z, i);
      if (map === 'kraken') rob(s, q, j, p, i);
      else if (map === 'temple') dropSun(s, j, false);
    }
  }
  // nobody stands inside somebody else
  for (let i = 0; i < n; i += 1) for (let j = i + 1; j < n; j += 1) {
    const [a, b] = [s.men[i]!, s.men[j]!];
    if (a.out > 0 || b.out > 0 || Math.abs(a.y - b.y) > 0.8) continue;
    const d = length(a.x - b.x, a.z - b.z);
    if (d > BODY * 1.8) continue;
    const k = d > 1e-6 ? ((BODY * 1.8 - d) / d) * 0.2 : 0.05;
    const [ox, oz] = d > 1e-6 ? [(a.x - b.x) * k, (a.z - b.z) * k] : [k, 0];
    a.x += ox; a.z += oz; b.x -= ox; b.z -= oz;
  }
  if (s.ph !== 'play') return;
  dragons(s);
  // everybody has arrived: one last brawl for the places, and it is over early
  if (map !== 'dragon') s.brawl = 0;
  else if (s.men.every((p, i) => hasQuit(s, i) || (p.there > 0 && p.out === 0))) { if (s.brawl === 0) { s.brawl = TIME.brawl; say(s, 'brawl', -1, 0, 0); } else s.brawl -= 1; if (s.brawl === 1) s.left = 0; } else s.brawl = 0;
  if (s.left <= 0) { s.ph = 'over'; say(s, 'end', -1, 0, 0); }
}

/** Where somebody begins and comes back to: place, ground and the way they look. */
function placeOf(s: State, i: number): readonly [number, number, number, number] {
  const p = s.men[i]!;
  const n = s.men.length;
  if (s.map === 'temple') {
    const [seat, seats] = [s.men.slice(0, i).filter((q) => q.side === p.side).length, s.men.filter((q) => q.side === p.side).length];
    const [x, z] = p.side ? farStart(seat, seats, s.rows) : startOf(seat, seats);
    return [x, z, p.side ? EYRIE : LEDGE, p.side ? 0 : 3.141592653589793];
  }
  if (p.home > 0) { const c = i % COLS; return [tileX(c) + ((i >> 1) % 2 ? 0.5 : -0.5), rowZ(p.home - 1), TILES + (p.home - 1) * COLS + c, 3.141592653589793]; }
  const [x, z] = startOf(i, n);
  return [x, z, LEDGE, 3.141592653589793];
}

const REST_INPUT: Input = [0, 0, 0];
const pick = <V>(v: unknown, list: readonly V[], other: V): V => (list.includes(v as V) ? (v as V) : other);

function create(settings: ArenaSettings, seats: number, seed: number): State {
  const map = mapOf(settings);
  const rows = rowsOf(settings, map);
  const every = T(pick(Number(settings.renew), [20, 30, 45], 30));
  const temper = pick(String(settings.temper), ['calm', 'normal', 'wild'], 'normal');
  const s: State = {
    k: 0, rng: seed >>> 0, ph: 'intro', t: TIME.intro, left: T(pick(Number(settings.minutes), [3, 4, 5, 6], 4) * 60), rows, renew: every, every, brawl: 0, prints: settings.prints !== 'off', temper,
    men: Array.from({ length: seats }, (_, i) => {
      const [x, z] = startOf(i, seats);
      return { x, z, y: 0, vx: 0, vz: 0, vy: 0, r: 3.141592653589793, m: 0 as const, b: 0, g: LEDGE, off: 0, want: 0, cp: 0, stun: 0, safe: 0, out: 0, load: 0, side: map === 'temple' ? i % 2 : 0, won: 0, home: 0, deeds: 0, best: 0, there: 0, burnt: false, falls: 0, drops: 0, by: -1, byAt: 0, secs: 0 };
    }),
    map, spin: 1, team: [0, 0], sun: { ...NO_SUN }, flash: 0, shown: Array.from({ length: rows }, () => -1),
    glass: Array.from({ length: rows * COLS }, () => GLASS.whole), crack: Array.from({ length: rows * COLS }, () => 0), fake: Array.from({ length: rows }, () => -1), drakes: [], ev: [],
  };
  s.drakes = [{ kind: REST, a: 0, side: draw(s) < 0.5 ? -1 : 1, t: 0, warn: WARN[temper]! }];
  if (map === 'dragon' || map === 'temple') lay(s);
  if (map === 'clock') beginClock(s);
  if (map === 'temple') s.men.forEach((p, i) => { const [x, z, g, r] = placeOf(s, i); Object.assign(p, { x, z, g, r }); });
  return s;
}

function clean(raw: unknown): Input | null {
  if (!Array.isArray(raw) || raw.length !== 3) return null;
  const [x, z, b] = raw as unknown[];
  if (!Number.isInteger(x) || !Number.isInteger(z) || !Number.isInteger(b)) return null;
  if (Math.abs(x as number) > 100 || Math.abs(z as number) > 100 || (b as number) < 0 || (b as number) > BUTTONS) return null;
  return [x as number, z as number, b as number];
}

const body = (p: Man): Man => ({ x: p.x, z: p.z, y: p.y, vx: p.vx, vz: p.vz, vy: p.vy, r: p.r, m: p.m, b: p.b, g: p.g, off: p.off, want: p.want, cp: p.cp, stun: p.stun, safe: p.safe, out: p.out, load: p.load ?? 0 });
const way = (p: Person, rows: number, map: MapId = 'dragon'): number => (map === 'kraken' || map === 'temple' ? 0 : p.there > 0 ? 99 : Math.min(98, Math.floor(wayDone(p.out > 0 ? 0 : p.z, rows) * 99)));

function view(s: State, seat: number): View {
  const me = s.men[seat];
  return {
    k: s.k, me: me ? seat : -1, ph: s.ph, t: s.t, left: s.left, rows: s.rows, renew: s.renew, brawl: s.brawl,
    // footprints are a rule of the room: without them nobody is told which glass has held
    glass: s.glass.map((g, n) => (s.flash > 0 && g === GLASS.whole && s.fake[Math.floor(n / COLS)] === n % COLS ? GLASS.shown : g === GLASS.proven && !s.prints && s.map !== 'kraken' ? GLASS.whole : g)).join(''),
    men: s.men.map((p) => ({ x: p.x, z: p.z, y: p.y, r: p.r, m: p.m, f: (p.safe > 0 ? FLAG.safe : 0) + (p.stun > 0 ? FLAG.stun : 0) + (p.out > 0 ? FLAG.out : 0) + (p.burnt ? FLAG.burnt : 0) + (p.cp > TIME.pushAgain - T(0.4) ? FLAG.push : 0) + (p.there > 0 ? FLAG.nest : 0) + (p.load ?? 0) * FLAG.load })),
    own: me ? body(me) : null,
    drakes: s.drakes.map((d) => ({ ...d })),
    order: inNest(s),
    way: s.men.map((p, i) => (hasQuit(s, i) ? 0 : way(p, s.rows, s.map))),
    map: s.map, spin: s.spin, won: s.men.map((p) => p.won), team: [...s.team], sun: [r2(s.sun.x), r2(s.sun.z), r2(s.sun.y), s.sun.by, s.sun.wait],
    // without footprints a proof is not told either
    ev: s.prints ? [...s.ev] : s.ev.filter((e) => e[1] !== 'proven'),
  };
}

function result(s: State): { score: number[]; won: number; stats: Record<string, number[]>; side?: number[]; sides?: number[] } {
  if (s.map !== 'dragon') return counted(s);
  const order = inNest(s);
  const score = s.men.map((p, i) => { const n = order.indexOf(i); return hasQuit(s, i) ? 0 : n >= 0 ? POINTS[n]! : way(p, s.rows); });
  const top = Math.max(...score);
  const first = score.indexOf(top);
  return { score, won: score.indexOf(top, first + 1) === -1 ? first : -1, stats: { nest: s.men.map((_, i) => order.indexOf(i) + 1), falls: s.men.map((p) => p.falls), drops: s.men.map((p) => p.drops), secs: s.men.map((p) => p.secs) } };
}

/** The other passages: what was brought home decides; the farthest row, or what somebody did for their side, parts who has the same. */
function counted(s: State): { score: number[]; won: number; stats: Record<string, number[]>; side?: number[]; sides?: number[] } {
  const temple = s.map === 'temple';
  const score = s.men.map((p, i) => (hasQuit(s, i) ? 0 : temple ? s.team[p.side]! * 100 + Math.min(99, p.won * 10 + p.deeds * 3 + p.drops) : s.map === 'clock' ? p.won * 100 + Math.min(99, p.best) : p.won));
  const stats = { won: s.men.map((p) => p.won), deeds: s.men.map((p) => p.deeds), falls: s.men.map((p) => p.falls), drops: s.men.map((p) => p.drops) };
  const top = Math.max(...score);
  const first = score.indexOf(top);
  if (temple) {
    const side = s.team[0] === s.team[1] ? -1 : s.team[0] > s.team[1] ? 0 : 1;
    const best = side < 0 ? -1 : s.men.reduce((b, p, i) => (p.side === side && (b < 0 || score[i]! > score[b]!) ? i : b), -1);
    return { score, won: best, stats, side: s.men.flatMap((p, i) => (p.side === side ? [i] : [])), sides: s.men.map((p) => p.side) };
  }
  return { score, won: top === 0 || score.indexOf(top, first + 1) !== -1 ? -1 : first, stats };
}

export const dragonSim: PartySim<State, View> = {
  id: 'dragon',
  seats: (settings, people) => clamp(Math.max(people, pick(Number(settings.company), [2, 3, 4, 5, 6, 7, 8], MOST)), 2, MOST),
  create, clean, step,
  rest: REST_INPUT,
  bot: (s, seat, level, memory, rand) => botInput(s, seat, level, memory, rand),
  view,
  predict(v, i) { if (v.own) drive(v.own, i, v.rows, (n) => (n >= 0 && n < v.glass.length ? v.glass.charCodeAt(n) - 48 : GLASS.gone), v.ph !== 'play', v.map, v.spin); },
  places: (v) => v.men.map((p, i) => { const q = i === v.me && v.own ? v.own : p; return [q.x, q.z, q.r, q.y] as const; }),
  over: (s) => s.ph === 'over',
  quit,
  sideOf: (s, seat) => (s.map === 'temple' ? s.men[seat]!.side : -1),
  award: (s, side) => { if (s.map === 'temple') { s.team[side] = Math.max(s.team[side]!, s.team[1 - side]! + 1); s.ph = 'over'; } },
  result,
};
