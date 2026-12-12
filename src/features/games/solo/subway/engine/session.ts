import { cuts, gaps, jaws } from './course.ts';
import { Run, dt, type Control, type FailReason } from './sim.ts';
import { PRACTICE_POINTS, checkpointTick, encodeAttempt } from './race.ts';
import { pilot } from './tape.ts';

export { PRACTICE_POINTS };

/*
 * The game flow of the "Subway Game" (MIT, (c) 2026 avenoxai, see docs/SUBWAY-GAME.md): menu, run, replay of the winning line,
 * practice from a checkpoint, result. Ported from the original `play.js` without the browser parts (keys, audio, DOM) so it is
 * deterministic and unit-tested; the screen only feeds it buttons and a clock.
 */

/** The approach to the knot: start there, upside down on the rail. */
export const KNOT_START = 29.75;
/** The recorded winning run is 38.78 s long; the demo / replay show it to here. */
export const DEMO_END = 38.779;
/** The replay ends (and returns to the menu) at this time. */
export const REPLAY_END = 40;
/** The replay soundtrack is 4800 ticks long; the simulation never runs further than this while replaying. */
export const REPLAY_TICKS = 4800;
/** After a crash / a finish the result shows this long after the event. */
export const DEAD_DELAY = 0.33;
export const FINISH_DELAY = 0.93;
/** A frame longer than this is cut (the app was in the background): the game never runs a huge catch-up. */
export const MAX_FRAME = 0.12;
/** Taking over from the replay is possible until this time (after it the line is already over). */
export const TAKEOVER_END = 38.9;

export type SessionMode = 'home' | 'play' | 'replay' | 'result';
export type ResetType = 'start' | 'retry' | 'restart' | 'back' | 'knot' | 'replay' | 'home';

export type CueId = 'right' | 'left' | 'gap' | 'jump' | 'sideOrFlip' | 'holdUnder' | 'flipUp' | 'holdAbove' | 'flip' | 'hold' | 'release';

/** What the HUD should tell the rider right now (a translated hint is picked by id), or `null`. */
export function cueFor(g: Run): CueId | null {
  let cue: CueId | null = null;
  if (g.lap === 1) {
    const gate = jaws.find(([s]) => s >= g.s && s - g.s < 46);
    if (gate) cue = gate[1] > 0 ? 'right' : 'left';
    const edge = gaps.find(([a]) => a - g.s < 32 && g.s <= a);
    if (edge && g.h === 0) cue = edge[0] - g.s < 12 ? 'jump' : 'gap';
  } else {
    const blade = cuts.find(([s]) => s >= g.s && s - g.s < 43);
    if (blade) cue = blade[1] === 0 ? (g.flip ? 'holdUnder' : 'sideOrFlip') : g.flip ? 'flipUp' : 'holdAbove';
    if (g.mode === 'rail' && g.s > 468 && g.s < 523) cue = g.flip ? (g.s > 500 ? 'release' : 'hold') : 'flip';
  }
  return cue;
}

export interface RunResult {
  practice: boolean;
  /** Seconds at the crash or at the finish. */
  time: number;
  won: boolean;
  /** Why the run ended early; `undefined` when the line was finished. */
  reason: FailReason | undefined;
  /** Metres ahead of (positive) or behind the ghost at the finish. */
  margin: number;
}

/** Km/h shown on the HUD. */
export const kmh = (speed: number): number => Math.round(speed * 3.6);

export class Session {
  run: Run = new Run();
  mode: SessionMode = 'home';
  /** True after "previous sector" / "start at the knot": the run began past the start and does not count as a full run. */
  training = false;
  private startAt = 0;
  private acc = 0;
  private inputTape: Control[] = [];
  private queuedJump = false;
  private queuedFlip = false;
  private replayClock = 0;

  /** A one-off press (jump, flip) must act even if the finger left before the next step. */
  press(button: 'jump' | 'flip'): void {
    if (this.mode !== 'play') return;
    if (button === 'jump') this.queuedJump = true;
    else this.queuedFlip = true;
  }

  /** `retry` replays from where this run started (full run or practice point). */
  reset(requested: ResetType): void {
    const type: ResetType = requested === 'retry' ? (this.startAt ? 'restart' : 'start') : requested;
    let ticks = 0;
    const prior = this.inputTape;
    if (type === 'back') {
      ticks = checkpointTick(this.run);
    } else if (type === 'knot') ticks = Math.round(KNOT_START / dt);
    else if (type === 'restart') ticks = this.startAt;
    this.queuedJump = this.queuedFlip = false;
    this.mode = type === 'replay' || type === 'home' ? type : 'play';
    this.run = new Run();
    this.acc = 0;
    this.replayClock = 0;
    this.training = ticks > 0;
    this.startAt = ticks;
    this.inputTape = [];
    while (this.run.tick < ticks) {
      const input = type === 'knot' ? pilot(this.run.time) : (prior[this.run.tick] ?? pilot(this.run.time));
      this.inputTape.push(input);
      this.run.step(input);
    }
    if (this.mode === 'home') this.run = demoRun();
  }

  /**
   * Advance by `elapsed` seconds of wall time with the buttons held now. Returns the index of the first event that is new in this call,
   * so the caller can play sounds / effects for `run.events.slice(index)`.
   * `musicClock` (replay only) is the soundtrack position in seconds; the replay then follows it so picture and music stay together.
   */
  advance(elapsed: number, held: Control, musicClock?: number): number {
    const before = this.run.events.length;
    const frame = Math.min(MAX_FRAME, Math.max(0, elapsed));
    if (this.mode === 'replay') {
      this.replayClock += frame;
      const target = Math.min(REPLAY_TICKS, Math.round((musicClock ?? this.replayClock) / dt));
      while (this.run.tick < target) this.run.step(pilot(this.run.time));
      if (this.run.time >= REPLAY_END) this.reset('home');
    } else if (this.mode === 'play') {
      this.acc += frame;
      while (this.acc >= dt) {
        const u: Control = { ...held };
        if (this.queuedJump) u.jump = true;
        if (this.queuedFlip) u.flip = true;
        this.queuedJump = this.queuedFlip = false;
        this.inputTape.push(u);
        this.run.step(u);
        this.acc -= dt;
      }
      const g = this.run;
      if ((g.dead !== undefined && g.time - g.dead > DEAD_DELAY) || (g.finish !== undefined && g.time - g.finish > FINISH_DELAY)) this.mode = 'result';
    }
    return before;
  }

  /** From the replay: take the buttons from the winning line at this very moment (the original's "T"). */
  takeOver(): boolean {
    if (this.mode !== 'replay' || this.run.time >= TAKEOVER_END) return false;
    const upTo = this.run.tick;
    this.inputTape = Array.from({ length: upTo }, (_, i) => pilot(i * dt));
    this.startAt = upTo;
    this.reset('restart');
    return true;
  }

  /**
   * The input tape of a full run that crossed the finish (the server replays it for the leaderboard), or null: practice runs,
   * crashes and replays have none. Only the steps up to the finish are sent.
   */
  fullRunTape(): number[][] | null {
    const g = this.run;
    if (this.training || this.startAt !== 0 || g.finish === undefined || g.reason) return null;
    const upTo = Math.round(g.finish / dt);
    if (this.inputTape.length < upTo) return null;
    return [encodeAttempt(this.inputTape.slice(0, upTo))];
  }

  /** The numbers the result card shows (valid while `mode` is `result`). */
  result(): RunResult {
    const g = this.run;
    return { practice: this.training, time: g.dead ?? g.finish ?? g.time, won: g.won, reason: g.reason, margin: g.margin };
  }
}

/** The menu's background: the winning line, frozen near its end. */
export function demoRun(): Run {
  const demo = new Run();
  while (demo.time < DEMO_END) demo.step(pilot(demo.time));
  return demo;
}

/** Headless run of the recorded line (or a variation of it) until it ends. Used by tests and by tools. */
export function playTape(options: { jumps?: number[]; flips?: number[] } = {}): Run {
  const g = new Run();
  while (g.time < 40 && !g.reason && g.finish === undefined) g.step(pilot(g.time, options));
  return g;
}
