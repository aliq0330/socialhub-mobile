import { autopilot } from './autopilot.ts';
import { BODY, COURSES, HALF, LEVELS, MAX_SEED, type RunSetup } from './rules.ts';
import { Run } from './sim.ts';

/*
 * Where the obstacles of one run stand. They are drawn from the run's seed, so every game has its own order, and the same seed gives the same
 * road on every phone and on the server. Before a layout is used, the game rides it by itself (`autopilot.ts`): a road that cannot be ridden
 * without a fall is thrown away and the next one is drawn.
 */

/** `side`: -1 left, 1 right. x runs from -HALF (left edge) to HALF (right edge). */
export type Obstacle =
  /** Closes the road but for an opening at one side. `edge`: where the opening begins; it breathes by `sway` metres. */
  | { kind: 'wall'; s: number; side: -1 | 1; edge: number; sway: number; phase: number }
  /** A narrow pillar: pass it on either side. It may slide from side to side. */
  | { kind: 'pillar'; s: number; x: number; half: number; sway: number; phase: number }
  /** Low, over the whole road: jump. */
  | { kind: 'hurdle'; s: number }
  /** Missing road between `s` and `end`: jump. */
  | { kind: 'gap'; s: number; end: number }
  /** On the rail: a blade over (0), left (-1) or right (1) of the rider. `under`: it also closes the side below. */
  | { kind: 'blade'; s: number; at: -1 | 0 | 1; phase: number };

/** A spark to collect. On the rail `x` is the lean it hangs at (-1..1). */
export interface Spark { s: number; x: number; h: number }
/** A plate on the road that gives speed for a moment. */
export interface Pad { s: number; x: number }

export interface Layout {
  setup: RunSetup;
  obstacles: Obstacle[];
  sparks: Spark[];
  pads: Pad[];
  /** Stretches where the road is gone and the rail of light carries the rider. */
  rails: [number, number][];
}

/** Metres one piece of road is long: gaps and rails begin and end between two pieces. */
export const PIECE = 4;
/** Metres of road between a rail (or its end) and the next thing. */
const CLEAR = 26;
/** Free road at the start and before the finish. */
export const RUN_UP = 95;
export const RUN_OUT = 70;

/** A small random generator with whole numbers only: the same on every machine. */
export function dice(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const snap = (x: number): number => Math.round(x / PIECE) * PIECE;
const mm = (x: number): number => Math.round(x * 1000) / 1000;

function draw(setup: RunSetup, seed: number): Layout {
  const roll = dice(seed);
  const between = (a: number, b: number): number => a + roll() * (b - a);
  const course = COURSES[setup.course];
  const level = LEVELS[setup.level];
  const speed = level.speed * course.pace;
  const step = speed * level.spacing * course.room;
  const inCalm = (a: number, b: number): boolean => course.calm.some(([lo, hi]) => b > lo - 10 && a < hi + 10);

  // The rails first: one in each equal part of the course, never in a loop.
  const rails: [number, number][] = [];
  const span = (course.length - RUN_UP - RUN_OUT - 200) / course.rails;
  for (let i = 0; i < course.rails; i += 1) {
    const long = snap(speed * between(5.2, 7));
    const from = RUN_UP + 130 + i * span;
    const last = from + span - long - 40;
    for (let k = 0; k < 24; k += 1) {
      const a = snap(between(from, Math.max(from + 1, last)));
      if (inCalm(a - 30, a + long + 30)) continue;
      rails.push([a, a + long]);
      break;
    }
  }

  const obstacles: Obstacle[] = [];
  const sparks: Spark[] = [];
  const pads: Pad[] = [];
  let lastKind = '';
  let lastSide = roll() < 0.5 ? -1 : 1;
  /** The open place of the last obstacle, for the line of sparks that shows the way. */
  let way = 0;
  let wayS = RUN_UP * 0.45;
  const guide = (s: number, x: number): void => {
    // A row of sparks bends from the last open place to the next one.
    const n = Math.min(7, Math.floor((s - wayS - 6) / 5.5));
    if (n >= 3 && roll() < 0.72) for (let i = 0; i < n; i += 1) {
      const at = s - (n - i) * 5.5 - 2;
      const k = Math.min(1, Math.max(0, (at - wayS) / Math.max(1, s - wayS - 14)));
      sparks.push({ s: mm(at), x: mm(way + (x - way) * k * k * (3 - 2 * k)), h: 0 });
    }
    way = x;
    wayS = s;
  };

  let s = RUN_UP;
  const end = course.length - RUN_OUT;
  let rail = 0;
  while (s < end) {
    const r = rails[rail];
    if (r && s > r[0] - CLEAR) {
      // On the rail: blades and hanging sparks.
      let at = r[0] + speed * 1.25;
      let before: number = 9;
      while (at < r[1] - speed * 0.55) {
        const near = roll();
        let place: -1 | 0 | 1 = near < 0.5 ? 0 : near < 0.75 ? -1 : 1;
        if (place === before) place = place === 0 ? (roll() < 0.5 ? -1 : 1) : 0;
        before = place;
        obstacles.push({ kind: 'blade', s: mm(at), at: place, phase: mm(roll()) });
        const lean = place === 0 ? (roll() < 0.5 ? -1 : 1) : place === 1 ? -1 : 1;
        for (let i = -1; i <= 1; i += 1) sparks.push({ s: mm(at + i * 5), x: lean, h: 0 });
        at += step * between(0.95, 1.2);
      }
      s = r[1] + Math.max(CLEAR, step * 0.8);
      way = 0;
      wayS = r[1] + 8;
      lastKind = 'rail';
      rail += 1;
      continue;
    }

    const calm = inCalm(s, s + 40);
    const p = roll();
    let kind: 'wall' | 'pillar' | 'hurdle' | 'gap' | 'pad' =
      p < 0.42 ? 'wall' : p < 0.6 ? 'pillar' : p < 0.76 ? 'hurdle' : p < 0.92 ? 'gap' : 'pad';
    if (calm && (kind === 'gap' || kind === 'hurdle')) kind = 'wall';
    // Never twice the same jump in a row, and no jump into the landing of another one.
    if ((kind === 'gap' || kind === 'hurdle') && (lastKind === 'gap' || lastKind === 'hurdle')) kind = roll() < 0.6 ? 'wall' : 'pillar';
    if (kind === 'pad' && lastKind === 'pad') kind = 'wall';
    const next = rails[rail];
    if (kind === 'gap') {
      const long = snap(Math.max(8, Math.min(level.gap, speed * between(0.3, 0.52))));
      const from = snap(s);
      if (next && from + long > next[0] - CLEAR) kind = 'hurdle';
      else {
        guide(from - 10, way);
        obstacles.push({ kind: 'gap', s: from, end: from + long });
        // Sparks over the hole, along the arc of the jump.
        for (let i = 0; i < 5; i += 1) sparks.push({ s: mm(from + (long * (i + 0.5)) / 5), x: mm(way), h: mm(1.6 + 2.1 * (1 - ((i - 2) * (i - 2)) / 6.76)) });
        wayS = from + long + 8;
        s = from + long + step * between(0.86, 1.1);
        lastKind = kind;
        continue;
      }
    }
    if (kind === 'hurdle') {
      guide(s - 10, way);
      obstacles.push({ kind: 'hurdle', s: mm(s) });
      for (let i = -1; i <= 1; i += 1) sparks.push({ s: mm(s + i * 3.2), x: mm(way), h: mm(3.1 - Math.abs(i) * 0.4) });
      wayS = s + 14;
    } else if (kind === 'wall') {
      // Mostly the other side than before: that is what makes one steer.
      const side = (roll() < 0.76 ? -lastSide : lastSide) as -1 | 1;
      lastSide = side;
      const sway = level.moving ? between(0.2, 0.62) : 0;
      const open = level.opening + between(0, 0.7);
      const edge = side * (HALF - open);
      obstacles.push({ kind: 'wall', s: mm(s), side, edge: mm(edge), sway: mm(sway), phase: mm(roll()) });
      guide(s, mm(side * (HALF - open * 0.46)));
    } else if (kind === 'pillar') {
      const sway = level.moving && roll() < 0.6 ? between(0.7, 1.5) : 0;
      const x = sway ? between(-0.8, 0.8) : between(-1.7, 1.7);
      const half = between(1, 1.35);
      obstacles.push({ kind: 'pillar', s: mm(s), x: mm(x), half: mm(half), sway: mm(sway), phase: mm(roll()) });
      const side = x > 0 ? -1 : 1;
      lastSide = side;
      guide(s, mm((side * HALF + x + side * (half + sway)) / 2));
    } else {
      const x = mm(between(-2.6, 2.6));
      pads.push({ s: mm(s), x });
      guide(s, x);
    }
    lastKind = kind;
    s += step * between(0.86, 1.18) * (kind === 'pad' ? 0.72 : 1);
  }
  const free = (a: number): boolean => !obstacles.some((o) => o.kind === 'gap' && a > o.s - 2 && a < o.end + 2);
  return {
    setup,
    obstacles: obstacles.filter((o) => o.s < end),
    sparks: sparks.filter((x) => x.s > 20 && x.s < end && (x.h > 0 || free(x.s)) && Math.abs(x.x) < HALF - BODY).sort((a, b) => a.s - b.s),
    pads: pads.filter((x) => x.s < end),
    rails,
  };
}

const kept = new Map<string, Layout>();
/** Tries a phone or the server makes at most; about one draw in fifty has to be thrown away. */
const TRIES = 24;

/** The obstacles of a run: the first draw from its seed that can be ridden without a fall. */
export function layoutOf(setup: RunSetup): Layout {
  const key = `${setup.course}|${setup.level}|${setup.seed}`;
  const known = kept.get(key);
  if (known) return known;
  let made = draw(setup, setup.seed);
  for (let i = 1; i < TRIES && !rideable(made); i += 1) made = draw(setup, ((setup.seed + i * 7919) % MAX_SEED) + 1);
  kept.set(key, made);
  if (kept.size > 8) kept.delete(kept.keys().next().value!);
  return made;
}

/** The game's own rider reaches the finish without one fall. */
export function rideable(layout: Layout): boolean {
  const g = new Run(layout);
  const steer = autopilot();
  while (g.finish === undefined && g.falls === 0 && g.tick < 24000) g.step(steer(g));
  return g.finish !== undefined && g.falls === 0;
}
