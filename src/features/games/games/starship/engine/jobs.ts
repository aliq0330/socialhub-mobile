import { JOB_KINDS, type JobKind } from './world.ts';

/** The little jobs. The server plays them, too: a phone sends which wire, digit or tray was touched, never "I am done". */
export interface Game {
  kind: number;
  /** What this one looks like: colours, digits, places. */
  d: number[];
  /** How far it is: joined wires (bits), digits typed, hits, level of the tank. */
  p: number;
  /** Step at which it began, and at which something was wrong for the last time. */
  t: number; bad: number;
  /** Meteors already hit; the cards that lie open; steps in the balance. */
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
/** Three pairs of cards. */
export const CARDS = 6;
/** Pipes on a board of 4 x 3: the water comes in on the left and leaves on the right, both in the middle row. */
export const PIPES = { w: 4, h: 3 } as const;
/** A pointer that rises while the finger is down and has to stay in a field that wanders. */
export const BALANCE = { full: 1000, rise: 17, fall: 12, half: 135, need: 75, turn: 170, low: 300, high: 700 } as const;
export const WIPE = { w: 4, h: 3 } as const;
/** How many rounds of counting. */
export const COUNTS = 2;
export const LEAKS = { spots: 9, need: 8 } as const;
/** A press reaches the server a little later than it was made: this many steps are believed. */
const LATE = 20;

const mix = (list: number[], rnd: () => number): number[] => {
  for (let i = list.length - 1; i > 0; i -= 1) { const j = Math.floor(rnd() * (i + 1)); [list[i], list[j]] = [list[j]!, list[i]!]; }
  return list;
};
/** The open ends of a pipe: 0 up, 1 right, 2 down, 3 left. Code = shape (0 straight, 1 bent) * 4 + quarter turns. */
export const ends = (code: number): readonly [number, number] => (code < 4 ? (code % 2 === 0 ? [3, 1] : [0, 2]) : [code % 4, (code + 1) % 4]);
/** How far the water runs: the cells it goes through, and whether it arrives. */
export function flow(d: readonly number[]): { cells: number[]; through: boolean } {
  const cells: number[] = [];
  let [x, y, from] = [0, 1, 3];
  for (let n = 0; n < PIPES.w * PIPES.h; n += 1) {
    const cell = y * PIPES.w + x;
    const [a, b] = ends(d[cell]!);
    if (a !== from && b !== from) return { cells, through: false };
    cells.push(cell);
    const out = a === from ? b : a;
    x += out === 1 ? 1 : out === 3 ? -1 : 0;
    y += out === 2 ? 1 : out === 0 ? -1 : 0;
    if (x === PIPES.w && y === 1) return { cells, through: true };
    if (x < 0 || y < 0 || x >= PIPES.w || y >= PIPES.h) return { cells, through: false };
    from = (out + 2) % 4;
  }
  return { cells, through: false };
}
/** A board with one way through that is known (kept behind the cells, for the computer's hand), turned out of order. */
function board(rnd: () => number): number[] {
  const way = Array.from({ length: PIPES.w * PIPES.h }, () => -1);
  let y = 1;
  for (let x = 0; x < PIPES.w; x += 1) {
    const to = x === PIPES.w - 1 ? 1 : Math.floor(rnd() * PIPES.h);
    const put = (row: number, code: number): void => { way[row * PIPES.w + x] = code; };
    if (to === y) put(y, 0); else {
      const down = to > y;
      // left and down / left and up; then up and right / down and right
      put(y, down ? 6 : 7);
      for (let m = Math.min(y, to) + 1; m < Math.max(y, to); m += 1) put(m, 1);
      put(to, down ? 4 : 5);
    }
    y = to;
  }
  const shown = way.map((c) => (c < 0 ? Math.floor(rnd() * 8) : (c >> 2) * 4 + ((c + 1 + Math.floor(rnd() * 3)) % 4)));
  if (flow(shown).through) shown[PIPES.w] = (shown[PIPES.w]! >> 2) * 4 + ((shown[PIPES.w]! + 1) % 4);
  return [...shown, ...way];
}
const same = (a: number, b: number): boolean => (a >> 2) === (b >> 2) && (a < 4 ? a % 2 === b % 2 : a === b);
/** The middle of the wandering field after `age` steps. */
export const fieldAt = (seed: number, age: number): number => { const f = (((age + seed) % BALANCE.turn) + BALANCE.turn) % BALANCE.turn / (BALANCE.turn / 2); return BALANCE.low + (f < 1 ? f : 2 - f) * (BALANCE.high - BALANCE.low); };
const upTo = (n: number): number[] => Array.from({ length: n }, (_, i) => i);

const leaks = (rnd: () => number): number[] => { const out: number[] = []; while (out.length < LEAKS.need) { const n = Math.floor(rnd() * LEAKS.spots); if (n !== out.at(-1)) out.push(n); } return out; };
export function newGame(kind: JobKind, k: number, rnd: () => number): Game {
  const d = kind === 'wires' ? mix(upTo(WIRES), rnd)
    : kind === 'code' ? Array.from({ length: DIGITS }, () => Math.floor(rnd() * 10))
      : kind === 'needle' ? Array.from({ length: NEEDLE.hits }, () => 18 + Math.floor(rnd() * 65))
        : kind === 'order' ? mix(upTo(CELLS), rnd)
          : kind === 'aim' ? [Math.floor(rnd() * 1e6)]
            : kind === 'sort' ? [...Array.from({ length: SAMPLES }, () => Math.floor(rnd() * 4)), ...mix(upTo(4), rnd)]
              : kind === 'pairs' ? mix([0, 0, 1, 1, 2, 2], rnd)
                : kind === 'pipes' ? board(rnd)
                  : kind === 'balance' ? [Math.floor(rnd() * BALANCE.turn)]
                    : kind === 'count' ? [3 + Math.floor(rnd() * 5), 2 + Math.floor(rnd() * 4), 4 + Math.floor(rnd() * 5), 2 + Math.floor(rnd() * 4), Math.floor(rnd() * 1e6)]
                      : kind === 'leaks' ? leaks(rnd)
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
const LEAST: Partial<Record<JobKind, number>> = { wires: 45, code: 45, needle: 45, order: 60, sort: 45, pairs: 50, pipes: 45, wipe: 45, count: 70, leaks: 70 };
const full = (g: Game): boolean => {
  const kind = JOB_KINDS[g.kind];
  return kind === 'wires' ? g.p === (1 << WIRES) - 1 : kind === 'code' ? g.p === DIGITS : kind === 'needle' ? g.p === NEEDLE.hits : kind === 'order' ? g.p === CELLS : kind === 'sort' ? g.p === SAMPLES : kind === 'pairs' ? g.p === (1 << CARDS) - 1 : kind === 'pipes' ? flow(g.d).through : kind === 'wipe' ? g.p === (1 << (WIPE.w * WIPE.h)) - 1 : kind === 'count' ? g.p === COUNTS : kind === 'leaks' ? g.p === LEAKS.need : false;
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
  } else if (kind === 'pairs') {
    if (value < 0 || value >= CARDS || g.p & (1 << value)) return;
    if (g.h.length === 2) g.h = [];
    if (g.h.includes(value)) return;
    g.h.push(value);
    if (g.h.length < 2) return;
    if (g.d[g.h[0]!] === g.d[value]) { g.p |= (1 << g.h[0]!) | (1 << value); g.h = []; settle(g, k); } else wrong(g, k);
  } else if (kind === 'pipes') {
    if (value < 0 || value >= PIPES.w * PIPES.h) return;
    g.d[value] = (g.d[value]! >> 2) * 4 + ((g.d[value]! + 1) % 4);
    settle(g, k);
  } else if (kind === 'wipe') {
    if (value >= 0 && value < WIPE.w * WIPE.h) { g.p |= 1 << value; settle(g, k); }
  } else if (kind === 'count') {
    if (g.d[g.p * 2] === value) { g.p += 1; settle(g, k); } else wrong(g, k);
  } else if (kind === 'leaks') {
    if (g.d[g.p] === value) { g.p += 1; settle(g, k); } else if (value >= 0 && value < LEAKS.spots) { g.p = Math.max(0, g.p - 1); wrong(g, k); }
  }
}

/** Every step: what runs by itself. `held` = the finger is on the button. */
export function run(g: Game, k: number, held: boolean): void {
  if (g.done) return;
  if (full(g)) return settle(g, k);
  const kind = JOB_KINDS[g.kind];
  if (kind === 'scan') { g.p += 1; if (g.p >= SCAN_STEPS) g.done = 1; } else if (kind === 'fuel') {
    if (held) { g.p += TANK.rise; if (g.p > TANK.full) { g.p = 0; wrong(g, k); } } else if (g.p >= TANK.from && g.p <= TANK.to) g.done = 1; else if (g.p > TANK.to) { g.p = 0; wrong(g, k); }
  } else if (kind === 'pairs') { if (g.h.length === 2 && k - g.bad > 24) g.h = []; } else if (kind === 'balance') {
    g.p = Math.max(0, Math.min(BALANCE.full, g.p + (held ? BALANCE.rise : -BALANCE.fall)));
    const inside = Math.abs(g.p - fieldAt(g.d[0]!, k - g.t)) <= BALANCE.half;
    g.h[0] = Math.max(0, (g.h[0] ?? 0) + (inside ? 1 : -0.5));
    if (g.h[0] >= BALANCE.need) g.done = 1;
  }
}

/** 0..1 for the bar over a job. */
export function share(g: Game): number {
  if (g.done) return 1;
  const kind = JOB_KINDS[g.kind];
  if (kind === 'wires') return [0, 1, 2, 3].filter((i) => g.p & (1 << i)).length / WIRES;
  if (kind === 'pairs') return upTo(CARDS).filter((i) => g.p & (1 << i)).length / CARDS;
  if (kind === 'wipe') return upTo(WIPE.w * WIPE.h).filter((i) => g.p & (1 << i)).length / (WIPE.w * WIPE.h);
  if (kind === 'pipes') return Math.min(0.95, flow(g.d).cells.length / 7);
  if (kind === 'balance') return Math.min(1, (g.h[0] ?? 0) / BALANCE.need);
  if (kind === 'count') return g.p / COUNTS;
  if (kind === 'leaks') return g.p / LEAKS.need;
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
  if (kind === 'pairs') { const open = g.h.length === 1 ? g.h[0]! : -1; return { touch: open >= 0 ? g.d.findIndex((v, i) => v === g.d[open] && i !== open) : upTo(CARDS).find((i) => !(g.p & (1 << i)))! }; }
  if (kind === 'pipes') { const n = upTo(PIPES.w * PIPES.h).find((i) => g.d[i + PIPES.w * PIPES.h]! >= 0 && !same(g.d[i]!, g.d[i + PIPES.w * PIPES.h]!)); return n === undefined ? {} : { touch: n }; }
  if (kind === 'balance') return { hold: g.p < fieldAt(g.d[0]!, k - g.t) };
  if (kind === 'wipe') return { touch: upTo(WIPE.w * WIPE.h).find((i) => !(g.p & (1 << i)))! };
  if (kind === 'count') return { touch: g.d[g.p * 2]! };
  if (kind === 'leaks') return { touch: g.d[g.p]! };
  return {};
}
