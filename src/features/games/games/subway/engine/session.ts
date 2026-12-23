import { layoutOf } from './layout.ts';
import { Ride, Rival, type Tape } from './race.ts';
import { MAX_SEED, type RunSetup } from './rules.ts';
import type { Control, FallReason, Run } from './sim.ts';

/*
 * The flow of a run alone: the camera flies in, 3-2-1, the ride against the rival courier, the result. Without keys, sound or a screen, so it is
 * tested in node; the screen only feeds it buttons and a clock.
 */

/** Seconds the camera flies in before the start; the last three are counted. */
export const INTRO = 4.2;
/** Seconds between the end of a run and its result. */
export const LOST_DELAY = 1.1;
export const FINISH_DELAY = 2.6;

export type SessionMode = 'home' | 'intro' | 'play' | 'result';
export type CueId = 'left' | 'right' | 'around' | 'jump' | 'lean' | 'leanLeft' | 'leanRight' | 'turbo';

/** What the rider should be told right now (a translated hint is picked by id), or `null`. */
export function cueFor(g: Run): CueId | null {
  if (g.mode !== 'road' && g.mode !== 'rail') return null;
  const look = g.speed * 1.15;
  for (const o of g.layout.obstacles) {
    if ((o.kind === 'gap' ? o.s : o.s + 1) < g.s) continue;
    const far = o.s - g.s;
    if (far > look) break;
    if (o.kind === 'blade') { if (g.mode === 'rail') return o.at === 0 ? 'lean' : o.at > 0 ? 'leanLeft' : 'leanRight'; continue; }
    if (g.mode === 'rail') break;
    if (o.kind === 'wall') return o.side > 0 ? 'right' : 'left';
    if (o.kind === 'pillar') return 'around';
    return far < g.speed * 0.62 && g.h === 0 ? 'jump' : null;
  }
  return g.energy >= 100 && g.push === 0 && g.mode === 'road' ? 'turbo' : null;
}

export interface RunResult {
  setup: RunSetup;
  finished: boolean;
  /** Seconds at the finish, or at the last fall. */
  time: number;
  /** The finish was crossed before the rival. */
  won: boolean;
  /** Seconds ahead of (positive) or behind the rival, when both are known. */
  margin: number | null;
  falls: number;
  sparks: number;
  allSparks: number;
  /** Share of the course ridden, 0..1. */
  way: number;
  reason: FallReason | undefined;
  /** 0..3: finished, before the rival, without a fall. */
  stars: number;
}

/** A star for finishing, one for beating the rival, one for a run without a fall. */
export const starsOf = (r: { finished: boolean; won: boolean; falls: number }): number => (r.finished ? 1 + (r.won ? 1 : 0) + (r.falls === 0 ? 1 : 0) : 0);

/** Km/h shown on the screen. */
export const kmh = (speed: number): number => Math.round(speed * 3.6);

/** A seed of one's own for the next run. */
export const freshSeed = (random: () => number = Math.random): number => 1 + Math.floor(random() * (MAX_SEED - 1));

export class Session {
  mode: SessionMode = 'home';
  setup: RunSetup;
  ride: Ride;
  rival: Rival;
  /** Seconds since the camera began to fly in. */
  intro = 0;
  private after = 0;

  constructor(setup: RunSetup) {
    this.setup = setup;
    this.ride = new Ride(setup);
    this.rival = new Rival(setup);
  }
  get run(): Run {
    return this.ride.run;
  }

  /** A new run: other obstacles unless the same seed is given. */
  start(setup: RunSetup): void {
    this.setup = setup;
    this.ride = new Ride(setup);
    this.rival = new Rival(setup);
    this.intro = 0;
    this.after = 0;
    this.mode = 'intro';
  }
  home(): void {
    this.start(this.setup);
    this.mode = 'home';
  }

  press(button: 'jump' | 'flip' | 'turbo'): void {
    if (this.mode === 'play') this.ride.press(button);
  }

  /** 3, 2, 1 before the start, 0 for "go" in the first second of the ride, else `null`. */
  countdown(): number | null {
    if (this.mode === 'intro') {
      const left = Math.ceil(INTRO - this.intro);
      return left <= 3 ? Math.max(1, left) : null;
    }
    return this.mode === 'play' && this.run.time < 0.9 ? 0 : null;
  }

  advance(elapsed: number, held: Control): void {
    if (this.mode === 'intro') {
      this.intro += Math.min(0.12, Math.max(0, elapsed));
      if (this.intro >= INTRO) this.mode = 'play';
      return;
    }
    if (this.mode !== 'play') return;
    this.ride.advance(elapsed, held);
    const g = this.run;
    this.rival.to(g.tick);
    const ended = g.finish ?? g.over;
    if (ended === undefined) return;
    this.after = g.time - ended;
    // The sim stands still after the last fall; its clock goes on.
    if (this.after > (g.finish !== undefined ? FINISH_DELAY : LOST_DELAY)) this.mode = 'result';
  }

  /** The tape of the finished run (the server rides it again for the leaderboard), or null. */
  tape(): Tape | null {
    return this.ride.tape();
  }

  result(): RunResult {
    const g = this.run;
    const finished = g.finish !== undefined;
    const r = this.rival.run;
    // Without a finish of its own yet, the rival's time is worked out by riding on.
    let margin: number | null = null;
    if (finished) {
      const other = new Rival(this.setup);
      while (other.run.finish === undefined && other.run.tick < 40000) other.to(other.run.tick + 240);
      margin = (other.run.finish ?? 0) - g.finish!;
    }
    const won = finished && (r.finish === undefined || r.finish > g.finish!);
    const out = { finished, won, falls: g.falls };
    return {
      setup: this.setup, ...out, time: g.finish ?? g.over ?? g.time, margin, sparks: g.sparks, allSparks: layoutOf(this.setup).sparks.length,
      way: Math.min(1, g.s / g.course.length), reason: finished ? undefined : g.reason, stars: starsOf(out),
    };
  }
}
