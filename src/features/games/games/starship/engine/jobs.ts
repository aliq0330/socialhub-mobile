import { JOB_KINDS, type JobKind } from './ship.ts';

/** The eight little jobs. The server plays them, too: a phone sends which wire, digit or tray was touched, never "I am done". */
export interface Game {
  kind: number;
  /** What this one looks like: colours, digits, places. */
  d: number[];
  /** How far it is: joined wires (bits), digits typed, hits, level of the tank. */
  p: number;
  /** Step at which it began, and at which something was wrong for the last time. */
  t: number; bad: number;
  /** Meteors already hit. */
  h: number[];
  done: 0 | 1;
}

export const WIRES = 4;
export const DIGITS = 5;
export const NEEDLE = { turn: 60, hits: 3, wide: 11 } as const;
export const CELLS = 9;
export const SCAN_STEPS = 150;
export const TANK = { full: 1000, rise: 10, from: 800, to: 960 } as const;
export const METEORS = { need: 7, every: 17, life: 62 } as const;
export const SAMPLES = 5;
/** A press reaches the server a little later than it was made: this many steps are believed. */
const LATE = 20;

const mix = (list: number[], rnd: () => number): number[] => {
  for (let i = list.length - 1; i > 0; i -= 1) { const j = Math.floor(rnd() * (i + 1)); [list[i], list[j]] = [list[j]!, list[i]!]; }
  return list;
};
const upTo = (n: number): number[] => Array.from({ length: n }, (_, i) => i);

export function newGame(kind: JobKind, k: number, rnd: () => number): Game {
  const d = kind === 'wires' ? mix(upTo(WIRES), rnd)
    : kind === 'code' ? Array.from({ length: DIGITS }, () => Math.floor(rnd() * 10))
      : kind === 'needle' ? Array.from({ length: NEEDLE.hits }, () => 18 + Math.floor(rnd() * 65))
        : kind === 'order' ? mix(upTo(CELLS), rnd)
          : kind === 'aim' ? [Math.floor(rnd() * 1e6)]
            : kind === 'sort' ? [...Array.from({ length: SAMPLES }, () => Math.floor(rnd() * 4)), ...mix(upTo(4), rnd)]
              : [];
  return { kind: JOB_KINDS.indexOf(kind), d, p: 0, t: k, bad: -99, h: [], done: 0 };
}

/** Where the needle is, 0..100, at a point of its way there and back. */
export const needleAt = (phase: number): number => { const f = (phase % NEEDLE.turn) / (NEEDLE.turn / 2); return (f < 1 ? f : 2 - f) * 100; };

const bits = (n: number, k: number): number => { let t = Math.imul(n ^ (k * 0x9e3779b1), 0x85ebca6b); t ^= t >>> 13; t = Math.imul(t, 0xc2b2ae35); return ((t ^ (t >>> 16)) >>> 0) / 4294967296; };
/** Meteor `n` after `age` steps: across the window from one side to the other, 0..1. */
export function meteorAt(seed: number, n: number, age: number): { x: number; y: number; size: number } {
  const f = age / METEORS.life;
  const left = bits(seed + n, 1) < 0.5;
  const [y0, y1] = [0.12 + bits(seed + n, 2) * 0.76, 0.12 + bits(seed + n, 3) * 0.76];
  return { x: left ? f * 1.1 - 0.05 : 1.05 - f * 1.1, y: y0 + (y1 - y0) * f, size: 0.8 + bits(seed + n, 4) * 0.5 };
}
/** The meteors in the window now. */
export function meteors(g: Game, k: number): { n: number; x: number; y: number; size: number }[] {
  const out: { n: number; x: number; y: number; size: number }[] = [];
  const now = k - g.t;
  for (let n = Math.max(0, Math.ceil((now - METEORS.life) / METEORS.every)); n * METEORS.every <= now; n += 1) if (!g.h.includes(n)) out.push({ n, ...meteorAt(g.d[0]!, n, now - n * METEORS.every) });
  return out;
}

/** Nobody joins wires or types a number faster than this (steps); a script would. A job that is finished sooner counts when the time is up. */
const LEAST: Partial<Record<JobKind, number>> = { wires: 45, code: 45, needle: 45, order: 60, sort: 45 };
const full = (g: Game): boolean => {
  const kind = JOB_KINDS[g.kind];
  return kind === 'wires' ? g.p === (1 << WIRES) - 1 : kind === 'code' ? g.p === DIGITS : kind === 'needle' ? g.p === NEEDLE.hits : kind === 'order' ? g.p === CELLS : kind === 'sort' ? g.p === SAMPLES : false;
};
const settle = (g: Game, k: number): void => { if (full(g) && k - g.t >= LEAST[JOB_KINDS[g.kind]!]!) g.done = 1; };

const wrong = (g: Game, k: number): void => { g.bad = k; };

/** Something was touched. */
export function touch(g: Game, value: number, k: number): void {
  if (g.done || full(g)) return;
  const kind = JOB_KINDS[g.kind];
  if (kind === 'wires') {
    const [a, b] = [value >> 2, value & 3];
    if (g.p & (1 << a)) return;
    if (g.d[b] === a) { g.p |= 1 << a; settle(g, k); } else wrong(g, k);
  } else if (kind === 'code') {
    if (g.d[g.p] === value) { g.p += 1; settle(g, k); } else { g.p = 0; wrong(g, k); }
  } else if (kind === 'needle') {
    const real = (k - g.t) % NEEDLE.turn;
    const off = Math.abs(((real - value + NEEDLE.turn * 1.5) % NEEDLE.turn) - NEEDLE.turn / 2);
    if (value < NEEDLE.turn && off <= LATE && Math.abs(needleAt(value) - g.d[g.p]!) <= NEEDLE.wide) { g.p += 1; settle(g, k); } else wrong(g, k);
  } else if (kind === 'order') {
    const cell = g.d[value];
    if (cell === g.p) { g.p += 1; settle(g, k); } else if (cell === undefined || cell > g.p) { g.p = 0; wrong(g, k); }
  } else if (kind === 'aim') {
    const age = k - g.t - value * METEORS.every;
    if (age >= 0 && age <= METEORS.life + LATE && !g.h.includes(value)) { g.h.push(value); if (g.h.length > 12) g.h.shift(); g.p += 1; if (g.p === METEORS.need) g.done = 1; }
  } else if (kind === 'sort') {
    if (g.d[SAMPLES + value] === g.d[g.p]) { g.p += 1; settle(g, k); } else { g.p = Math.max(0, g.p - 1); wrong(g, k); }
  }
}

/** Every step: what runs by itself. `held` = the finger is on the button. */
export function run(g: Game, k: number, held: boolean): void {
  if (g.done) return;
  if (full(g)) return settle(g, k);
  const kind = JOB_KINDS[g.kind];
  if (kind === 'scan') { g.p += 1; if (g.p >= SCAN_STEPS) g.done = 1; } else if (kind === 'fuel') {
    if (held) { g.p += TANK.rise; if (g.p > TANK.full) { g.p = 0; wrong(g, k); } } else if (g.p >= TANK.from && g.p <= TANK.to) g.done = 1; else if (g.p > TANK.to) { g.p = 0; wrong(g, k); }
  }
}

/** 0..1 for the bar over a job. */
export function share(g: Game): number {
  if (g.done) return 1;
  const kind = JOB_KINDS[g.kind];
  if (kind === 'wires') return [0, 1, 2, 3].filter((i) => g.p & (1 << i)).length / WIRES;
  return Math.min(1, g.p / (kind === 'code' ? DIGITS : kind === 'needle' ? NEEDLE.hits : kind === 'order' ? CELLS : kind === 'scan' ? SCAN_STEPS : kind === 'fuel' ? TANK.full : kind === 'aim' ? METEORS.need : SAMPLES));
}

/** What a practised hand does next: a value for `touch`, `hold` for the tank, or nothing yet. */
export function nextTouch(g: Game, k: number): { touch?: number; hold?: boolean } {
  const kind = JOB_KINDS[g.kind];
  if (g.done || full(g)) return {};
  if (kind === 'wires') { const a = [0, 1, 2, 3].find((i) => !(g.p & (1 << i)))!; return { touch: a * 4 + g.d.indexOf(a) }; }
  if (kind === 'code') return { touch: g.d[g.p]! };
  if (kind === 'needle') { const phase = (k - g.t) % NEEDLE.turn; return Math.abs(needleAt(phase) - g.d[g.p]!) <= NEEDLE.wide - 4 ? { touch: phase } : {}; }
  if (kind === 'order') return { touch: g.d.indexOf(g.p) };
  if (kind === 'fuel') return { hold: g.p < TANK.from + 60 };
  if (kind === 'aim') { const m = meteors(g, k)[0]; return m ? { touch: m.n } : {}; }
  if (kind === 'sort') return { touch: g.d.indexOf(g.d[g.p]!, SAMPLES) - SAMPLES };
  return {};
}
