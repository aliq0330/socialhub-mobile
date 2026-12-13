import { NONE, Run, dt, type Control } from './sim.ts';
import { pilot } from './tape.ts';

/*
 * The race layer of the Subway Game: what the server needs to judge a run without trusting the phone.
 *
 * A run is sent as an input tape: the buttons of every 1/120 s step, run-length encoded, one list per attempt. A crash in a race
 * does not end it: the rider is put back at the last checkpoint before the mistake (the same rule as the solo "previous sector"
 * button) by replaying its own earlier buttons, and the race clock keeps running. The server replays the whole tape with the
 * same simulation (`verifyTape`); only what the replay reproduces is recorded. The phone's own clock and time are never trusted.
 */

/** Checkpoints (seconds into the run) a crash returns to. Shared with the solo session's "previous sector" button. */
export const PRACTICE_POINTS: readonly number[] = [0, 1.12, 3.7, 6.8, 14.34, 16.46, 19.2, 21.1, 23, 25.3, 27, 29.73, 32.38, 35.56, 37.42];
/** Seconds added to the race clock for every crash (the wreck shows, then the rider is back on the line). */
export const RESPAWN_DELAY = 1;
/** A race ends for everybody this long after the start; whoever has not finished is out (DNF). */
export const RACE_LIMIT = 180;
/** Attempts per race. Every attempt is replayed from the start, so the tape is capped to keep the server's work bounded. */
export const MAX_ATTEMPTS = 30;
/** Steps in one attempt: a full run is about 4,700; anything far longer is not a run. */
export const MAX_ATTEMPT_TICKS = 6000;
/** Steps the verifier simulates in total, prefixes included (about 1.5 s of server CPU at worst). */
export const MAX_VERIFY_TICKS = 160_000;
/** Codes per attempt in the encoded tape (pairs of code and count). */
export const MAX_RUNS_PER_ATTEMPT = 4000;
/** The countdown before a race: the phones show the last three seconds as 3-2-1 (server: _subway_const('countdown')). */
export const COUNTDOWN_SECONDS = 6;
/** After the first rider finishes the others get this long (server: _subway_const('after_first_ms')). */
export const AFTER_FIRST = 60;

/** The tick a crashed run goes back to: the last checkpoint at least 0.36 s before the mistake (a fall counts from its take-off). */
export function checkpointTick(g: Run): number {
  const errorAt = g.reason === 'fall' ? g.launchT : (g.dead ?? g.finish ?? g.time);
  const target = PRACTICE_POINTS.filter((t) => t < errorAt - 0.36).at(-1) || 0;
  return Math.round(target / dt);
}

const sign = (x: number | undefined): number => (!x ? 0 : x > 0 ? 1 : -1);

/** One step's buttons as a number 0..35: steering and throttle are digital (-1, 0, 1), jump and flip are on or off. */
export function encodeControl(u: Control): number {
  return sign(u.steer) + 1 + 3 * (sign(u.throttle) + 1) + (u.jump ? 9 : 0) + (u.flip ? 18 : 0);
}

export function decodeControl(code: number): Control {
  return { steer: (code % 3) - 1, throttle: (Math.floor(code / 3) % 3) - 1, jump: Math.floor(code / 9) % 2 === 1, flip: code >= 18 };
}

/** Run-length encoding of one attempt: `[code, count, code, count, ...]`. */
export function encodeAttempt(inputs: readonly Control[]): number[] {
  const out: number[] = [];
  for (const u of inputs) {
    const code = encodeControl(u);
    if (out.length && out[out.length - 2] === code) out[out.length - 1]!++;
    else out.push(code, 1);
  }
  return out;
}

/** The whole tape: one encoded list per attempt, the last one ends at the finish. */
export type RaceTape = number[][];

/** Expands an encoded attempt; `null` when it is not a valid encoding or is too long. */
export function decodeAttempt(runs: unknown): Control[] | null {
  if (!Array.isArray(runs) || runs.length % 2 !== 0 || runs.length === 0 || runs.length > MAX_RUNS_PER_ATTEMPT * 2) return null;
  const out: Control[] = [];
  for (let i = 0; i < runs.length; i += 2) {
    const code = runs[i],
      count = runs[i + 1];
    if (!Number.isInteger(code) || code < 0 || code > 35 || !Number.isInteger(count) || count < 1) return null;
    if (out.length + count > MAX_ATTEMPT_TICKS) return null;
    const u = decodeControl(code);
    for (let k = 0; k < count; k++) out.push(u);
  }
  return out;
}

export type VerifyError = 'format' | 'too_long' | 'mismatch' | 'not_finished' | 'pilot';

export interface Verdict {
  ok: boolean;
  error?: VerifyError;
  /** Official race time in milliseconds: every attempt's riding time, plus `RESPAWN_DELAY` per crash. */
  timeMs?: number;
  attempts?: number;
  /** True when the finishing attempt beat the ghost (the solo leaderboard only counts those). */
  won?: boolean;
  /** Steps of the finishing attempt, from its checkpoint to the finish. */
  ticks?: number;
}

/** The recorded winning line, encoded: sent back unchanged it is not a run of the player's own. */
let pilotCache: number[] | null = null;
export function pilotAttempt(): number[] {
  if (pilotCache) return pilotCache;
  const g = new Run();
  const inputs: Control[] = [];
  while (g.finish === undefined && !g.reason && g.tick < MAX_ATTEMPT_TICKS) {
    const u = pilot(g.time);
    inputs.push(u);
    g.step(u);
  }
  pilotCache = encodeAttempt(inputs);
  return pilotCache;
}

/**
 * Replays a race tape with the real simulation. Every attempt but the last must end in a crash on its very last step, the last one
 * must cross the finish on its last step, and each attempt after a crash starts at the checkpoint that crash leads to, riding the
 * earlier attempt's own buttons up to it. Anything else is a tape the simulation does not reproduce, and it is rejected.
 * `solo`: one attempt only (no respawns in a solo run).
 */
export function verifyTape(tape: unknown, options: { solo?: boolean } = {}): Verdict {
  if (!Array.isArray(tape) || tape.length === 0) return { ok: false, error: 'format' };
  if (tape.length > (options.solo ? 1 : MAX_ATTEMPTS)) return { ok: false, error: 'too_long' };
  if (tape.length === 1 && sameRuns(tape[0], pilotAttempt())) return { ok: false, error: 'pilot' };
  let stream: Control[] = [];
  let start = 0;
  let total = 0;
  let budget = MAX_VERIFY_TICKS;
  for (let i = 0; i < tape.length; i++) {
    const own = decodeAttempt(tape[i]);
    if (!own) return { ok: false, error: 'format' };
    budget -= start + own.length;
    if (budget < 0) return { ok: false, error: 'too_long' };
    const g = new Run();
    for (let k = 0; k < start; k++) g.step(stream[k]);
    const last = i === tape.length - 1;
    for (let k = 0; k < own.length; k++) {
      if (g.reason || g.finish !== undefined) return { ok: false, error: 'mismatch' };
      g.step(own[k]);
    }
    if (!last) {
      if (!g.reason || g.dead === undefined) return { ok: false, error: 'mismatch' };
      total += g.dead - start * dt + RESPAWN_DELAY;
      const next = checkpointTick(g);
      stream = stream.slice(0, start).concat(own).slice(0, next);
      start = next;
      continue;
    }
    if (g.finish === undefined || g.reason) return { ok: false, error: 'not_finished' };
    total += g.finish - start * dt;
    return { ok: true, timeMs: Math.round(total * 1000), attempts: tape.length, won: g.won, ticks: own.length };
  }
  return { ok: false, error: 'format' };
}

function sameRuns(a: unknown, b: number[]): boolean {
  return Array.isArray(a) && a.length === b.length && a.every((x, i) => x === b[i]);
}

export type RacePhase = 'riding' | 'down' | 'finished' | 'out';

/**
 * The phone's side of a race: rides the simulation, writes the tape, and puts the rider back at a checkpoint after a crash.
 * `officialTime()` is the clock the server will also compute from the tape.
 */
export class RaceSession {
  run: Run = new Run();
  phase: RacePhase = 'riding';
  /** Seconds the rider has been down after the current crash. */
  down = 0;
  private attempts: number[][] = [];
  private own: Control[] = [];
  private prefix: Control[] = [];
  private start = 0;
  private banked = 0;
  private acc = 0;
  private queuedJump = false;
  private queuedFlip = false;

  press(button: 'jump' | 'flip'): void {
    if (this.phase !== 'riding') return;
    if (button === 'jump') this.queuedJump = true;
    else this.queuedFlip = true;
  }

  get attempt(): number {
    return this.attempts.length + 1;
  }

  /** Advances by `elapsed` seconds of wall time with the buttons held now (frames are cut at 0.12 s like the solo game). */
  advance(elapsed: number, held: Control): void {
    const frame = Math.min(0.12, Math.max(0, elapsed));
    if (this.phase === 'out') return;
    if (this.phase === 'down') {
      this.down += frame;
      this.coast(frame);
      if (this.down >= RESPAWN_DELAY) this.respawn();
      return;
    }
    if (this.phase === 'finished') {
      this.coast(frame);
      return;
    }
    this.acc += frame;
    while (this.acc >= dt && this.phase === 'riding') {
      const u: Control = { ...held };
      if (this.queuedJump) u.jump = true;
      if (this.queuedFlip) u.flip = true;
      this.queuedJump = this.queuedFlip = false;
      this.own.push(u);
      this.run.step(u);
      this.acc -= dt;
      if (this.run.reason) {
        this.phase = 'down';
        this.down = 0;
      } else if (this.run.finish !== undefined) {
        this.attempts.push(encodeAttempt(this.own));
        this.phase = 'finished';
      } else if (this.own.length >= MAX_ATTEMPT_TICKS) this.phase = 'out';
    }
  }

  /** After a crash or the finish the picture keeps moving (the wreck, the run-out) without being recorded. */
  private coast(frame: number): void {
    this.acc += frame;
    while (this.acc >= dt) {
      if (this.run.time - (this.run.dead ?? this.run.finish ?? this.run.time) < 2) this.run.step(NONE);
      this.acc -= dt;
    }
  }

  private respawn(): void {
    const g = this.run;
    this.banked += (g.dead ?? g.time) - this.start * dt + RESPAWN_DELAY;
    this.attempts.push(encodeAttempt(this.own));
    if (this.attempts.length >= MAX_ATTEMPTS) {
      this.phase = 'out';
      return;
    }
    const next = checkpointTick(g);
    this.prefix = this.prefix.slice(0, this.start).concat(this.own).slice(0, next);
    this.start = next;
    this.own = [];
    this.run = new Run();
    for (const u of this.prefix) this.run.step(u);
    this.acc = 0;
    this.down = 0;
    this.phase = 'riding';
  }

  /** The race clock in seconds (the time the server will find in the tape once the line is finished). */
  officialTime(): number {
    const g = this.run;
    const end = this.phase === 'finished' ? g.finish! : this.phase === 'down' ? (g.dead ?? g.time) : g.time;
    return this.banked + end - this.start * dt + (this.phase === 'down' ? Math.min(this.down, RESPAWN_DELAY) : 0);
  }

  /** The finished tape (only once the line is crossed). */
  tape(): RaceTape | null {
    return this.phase === 'finished' ? this.attempts.map((a) => a.slice()) : null;
  }
}
