import { autopilot } from './autopilot.ts';
import { layoutOf } from './layout.ts';
import { isCourse, isLevel, isSeed, LEVELS, type RunSetup } from './rules.ts';
import { NONE, Run, dt, type Control } from './sim.ts';

/*
 * What the server needs to judge a run without trusting the phone. A run is sent as an input tape: the buttons of every 1/120 s step, run-length
 * encoded, together with the course, the level and the seed its obstacles were drawn from. The server draws the same obstacles, rides the tape with the
 * same simulation (`verifyTape`) and records only what comes out of that. The phone's own clock and time are never used.
 */

/** A race ends for everybody this long after the start; whoever has not finished is out (server: _subway_const('limit_ms')). */
export const RACE_LIMIT = 180;
/** Steps in one tape: a race cannot last longer than RACE_LIMIT. */
export const MAX_TICKS = RACE_LIMIT * 120;
/** Pairs of code and count in one tape. */
export const MAX_PAIRS = 6000;
/** The countdown before a race: the phones show the last three seconds as 3-2-1 (server: _subway_const('countdown')). */
export const COUNTDOWN_SECONDS = 6;
/** After the first rider finishes the others get this long (server: _subway_const('after_first_ms')). */
export const AFTER_FIRST = 60;
/** Falls a race can take: as good as endless, every one of them costs time. */
export const RACE_LIVES = 99;

/** One step's buttons as a number 0..23: steering is -1, 0 or 1; jump, flip and turbo are on or off. */
export function encodeControl(u: Control): number {
  const steer = !u.steer ? 0 : u.steer > 0 ? 1 : -1;
  return steer + 1 + (u.jump ? 3 : 0) + (u.flip ? 6 : 0) + (u.turbo ? 12 : 0);
}
export function decodeControl(code: number): Control {
  return { steer: (code % 3) - 1, jump: Math.floor(code / 3) % 2 === 1, flip: Math.floor(code / 6) % 2 === 1, turbo: code >= 12 };
}

/** A tape: `[code, count, code, count, ...]`. */
export type Tape = number[];

/** Writes a tape step by step. */
export class Recorder {
  readonly tape: Tape = [];
  add(u: Control): void {
    const code = encodeControl(u);
    const { tape } = this;
    if (tape.length && tape[tape.length - 2] === code) tape[tape.length - 1]! += 1;
    else tape.push(code, 1);
  }
}

/** Expands a tape; `null` when it is not one or is too long. */
export function decodeTape(raw: unknown): Control[] | null {
  if (!Array.isArray(raw) || raw.length % 2 !== 0 || raw.length === 0 || raw.length > MAX_PAIRS * 2) return null;
  const out: Control[] = [];
  for (let i = 0; i < raw.length; i += 2) {
    const code = raw[i] as unknown;
    const count = raw[i + 1] as unknown;
    if (typeof code !== 'number' || !Number.isInteger(code) || code < 0 || code > 23) return null;
    if (typeof count !== 'number' || !Number.isInteger(count) || count < 1 || out.length + count > MAX_TICKS) return null;
    const u = decodeControl(code);
    for (let k = 0; k < count; k += 1) out.push(u);
  }
  return out;
}

export type VerifyError = 'format' | 'mismatch' | 'not_finished';
export interface Verdict {
  ok: boolean;
  error?: VerifyError;
  /** The time of the finish, falls included, in milliseconds. */
  timeMs?: number;
  /** Falls + 1. */
  attempts?: number;
  sparks?: number;
  /** Solo: the rival courier came in later. */
  won?: boolean;
}

/** Whatever arrived as a setup, or `null`. */
export function readSetup(raw: unknown): RunSetup | null {
  const v = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return isCourse(v.course) && isLevel(v.level) && isSeed(v.seed) ? { course: v.course, level: v.level, seed: v.seed } : null;
}

/** Rides a tape with the real simulation. The last step must be the one that crosses the finish line. */
export function verifyTape(tape: unknown, rawSetup: unknown, options: { solo?: boolean } = {}): Verdict {
  const setup = readSetup(rawSetup);
  const inputs = decodeTape(tape);
  if (!setup || !inputs) return { ok: false, error: 'format' };
  const layout = layoutOf(setup);
  const g = new Run(layout, options.solo ? {} : { lives: RACE_LIVES });
  for (const u of inputs) {
    if (g.finish !== undefined || g.mode === 'over') return { ok: false, error: 'mismatch' };
    g.step(u);
  }
  if (g.finish === undefined) return { ok: false, error: 'not_finished' };
  const rival = options.solo ? new Rival(setup) : null;
  rival?.to(g.tick);
  return { ok: true, timeMs: Math.round(g.finish * 1000), attempts: g.falls + 1, sparks: g.sparks, won: rival ? rival.run.finish === undefined : false };
}

/** The courier one rides against alone: the game's own rider on the same road, at the level's pace. */
export class Rival {
  readonly run: Run;
  private readonly steer = autopilot();
  constructor(setup: RunSetup) {
    this.run = new Run(layoutOf(setup), { lives: RACE_LIVES, speed: LEVELS[setup.level].rival });
  }
  to(tick: number): void {
    while (this.run.tick < tick) this.run.step(this.run.finish === undefined ? this.steer(this.run) : NONE);
  }
}

export type RacePhase = 'riding' | 'down' | 'finished' | 'out';
/** A frame longer than this is cut (the app was in the background): the game never runs a huge catch-up. */
export const MAX_FRAME = 0.12;

/** Rides one run with the buttons held now and writes its tape: the part that a solo run and a race share. */
export class Ride {
  readonly run: Run;
  private readonly recorder = new Recorder();
  private acc = 0;
  private waiting = { jump: false, flip: false, turbo: false };
  readonly setup: RunSetup;
  constructor(setup: RunSetup, lives?: number) {
    this.setup = setup;
    this.run = new Run(layoutOf(setup), lives === undefined ? {} : { lives });
  }

  /** A one-off press must act even if the finger left before the next step. */
  press(button: 'jump' | 'flip' | 'turbo'): void {
    this.waiting[button] = true;
  }

  /** Seconds between the last step and now: the picture is drawn between two steps. */
  get rest(): number {
    return this.acc;
  }

  advance(elapsed: number, held: Control): void {
    this.acc += Math.min(MAX_FRAME, Math.max(0, elapsed));
    while (this.acc >= dt) {
      this.acc -= dt;
      const g = this.run;
      const over = g.finish !== undefined || g.mode === 'over';
      const u: Control = over ? NONE : { steer: held.steer, jump: this.waiting.jump, flip: this.waiting.flip, turbo: this.waiting.turbo };
      this.waiting = { jump: false, flip: false, turbo: false };
      if (!over) this.recorder.add(u);
      g.step(u);
    }
  }

  /** The tape of a finished run. */
  tape(): Tape | null {
    return this.run.finish !== undefined ? this.recorder.tape.slice() : null;
  }
}

/** The phone's side of a race in a room. */
export class RaceSession {
  readonly ride: Ride;
  constructor(setup: RunSetup) {
    this.ride = new Ride(setup, RACE_LIVES);
  }
  get run(): Run {
    return this.ride.run;
  }
  get phase(): RacePhase {
    const g = this.run;
    return g.finish !== undefined ? 'finished' : g.tick >= MAX_TICKS || g.mode === 'over' ? 'out' : g.mode === 'down' ? 'down' : 'riding';
  }
  advance(elapsed: number, held: Control): void {
    if (this.phase !== 'out') this.ride.advance(elapsed, held);
  }
  /** The clock the server will find in the tape. */
  officialTime(): number {
    return this.run.finish ?? this.run.time;
  }
}
