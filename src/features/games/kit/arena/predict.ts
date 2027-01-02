import { DT, copy, type ArenaEvent, type ArenaSim, type ArenaState, type BotLevel, type Input } from './types.ts';

/** The match as the screen plays it, online or against the computer. Call `advance` once per picture, then draw `shown()`. */
export interface Runner<S extends ArenaState = ArenaState> {
  readonly seat: 0 | 1 | -1;
  /** What this phone believes now. */
  state: S;
  /** The last thing that is certain: scores and announcements come from here. */
  sure: S;
  advance(dt: number, mine: Input): void;
  /** The smoothed positions (`ArenaSim.points`). */
  shown(): number[];
  /** Things that happened since the last call, each once. */
  heard(): ArenaEvent[];
}

/** Steps of a sixtieth of a second, drawn in between: a 120 Hz screen gets 120 different pictures. */
abstract class Smooth<S extends ArenaState> {
  state: S;
  protected left = 0;
  private prev: number[];
  private error: number[];
  protected readonly sim: ArenaSim<S>;
  protected constructor(sim: ArenaSim<S>, start: S) {
    this.sim = sim;
    this.state = copy(start);
    this.prev = sim.points(start);
    this.error = this.prev.map(() => 0);
  }
  protected play(inputs: readonly [Input, Input]): void {
    this.prev = this.sim.points(this.state);
    this.sim.step(this.state, inputs);
  }
  protected fade(dt: number): void {
    const k = Math.exp(-dt / FADE);
    this.error = this.error.map((e) => e * k);
  }
  private between(): number[] {
    const a = Math.min(1, this.left / DT);
    return this.sim.points(this.state).map((x, i) => { const p = this.prev[i] ?? x; return Math.abs(x - p) > this.sim.snap ? x : p + (x - p) * a; });
  }
  shown(): number[] { return this.between().map((x, i) => x + (this.error[i] ?? 0)); }
  /** `seen` = what was on the screen before the state was corrected. */
  protected blend(seen: number[], fresh: boolean): void {
    this.error = this.between().map((x, i) => { const e = (seen[i] ?? x) - x; return fresh || Math.abs(e) > this.sim.snap ? 0 : e; });
  }
  protected still(): void { this.prev = this.sim.points(this.state); }
}

/** Unconfirmed inputs a phone plays ahead at most. */
const MOST_AHEAD = 50;
/** Seconds after which a correction is about two thirds gone. */
const FADE = 0.07;
/** These are only told once the server has said so; hits and bounces sound at once. */
const CERTAIN: ReadonlySet<string> = new Set(['go', 'goal', 'golden', 'late', 'token', 'power', 'load', 'x1', 'x2', 'x3', 'x4']);

/**
 * Online: my input counts at once; when the server's state arrives (a little old), the phone starts from it and plays my inputs since then again.
 * What is left of the difference fades within a few pictures instead of jumping.
 */
export class Predictor<S extends ArenaState = ArenaState> extends Smooth<S> implements Runner<S> {
  sure: S;
  readonly seat: 0 | 1 | -1;
  /** Inputs the server has not confirmed. */
  private pending: { q: number; i: Input }[] = [];
  private q = 0;
  private outbox: Input[] = [];
  private told: number;
  private readonly last = new Map<string, number>();

  constructor(sim: ArenaSim<S>, start: S, seat: 0 | 1 | -1) {
    super(sim, start);
    this.sure = copy(start);
    this.seat = seat;
    this.told = start.k;
  }

  advance(dt: number, mine: Input): void {
    this.left = Math.min(this.left + dt, 0.1);
    while (this.left >= DT) {
      this.left -= DT;
      // Nothing heard for long: stand still instead of dreaming on.
      if (this.pending.length >= MOST_AHEAD || this.state.won !== null) { this.still(); continue; }
      this.q += 1;
      this.pending.push({ q: this.q, i: mine });
      if (this.seat !== -1) this.outbox.push(mine);
      this.mine(mine);
    }
    this.fade(dt);
  }

  private mine(i: Input): void {
    const [a, b] = this.state.in;
    this.play([this.seat === 0 ? i : a, this.seat === 1 ? i : b]);
  }

  /** Inputs to send, oldest first, and the number of the first. */
  send(): { from: number; list: Input[] } {
    const list = this.outbox;
    this.outbox = [];
    return { from: this.q - list.length + 1, list };
  }

  /** The server's state; `ack` = my last input in it. */
  correct(state: S, ack: number): void {
    const seen = this.shown();
    this.pending = this.seat === -1 ? [] : this.pending.filter((p) => p.q > ack);
    const fresh = state.score.join() !== this.sure.score.join();
    this.sure = state;
    this.state = copy(state);
    this.still();
    for (const p of this.pending) if (this.state.won === null) this.mine(p.i);
    this.blend(seen, fresh);
  }

  heard(): ArenaEvent[] {
    const out: ArenaEvent[] = [];
    for (const e of this.sure.ev) if (e[0] > this.told && CERTAIN.has(e[1])) out.push(e);
    this.told = Math.max(this.told, this.sure.k);
    // A correction can move a hit by a few steps: it is still the same hit.
    for (const e of this.state.ev) if (!CERTAIN.has(e[1]) && e[0] > (this.last.get(e[1]) ?? 0) + 5 && e[0] > this.state.k - 20) { this.last.set(e[1], e[0]); out.push(e); }
    return out;
  }

  get waiting(): number { return this.pending.length; }
  get unsent(): number { return this.outbox.length; }
}

/** Against the computer: everything happens here. */
export class Solo<S extends ArenaState = ArenaState> extends Smooth<S> implements Runner<S> {
  readonly seat = 0;
  private told = 0;
  private readonly memory: Record<string, number> = {};
  private readonly level: BotLevel;
  private readonly rand: () => number;
  constructor(sim: ArenaSim<S>, start: S, level: BotLevel, rand: () => number) {
    super(sim, start);
    this.level = level;
    this.rand = rand;
  }
  get sure(): S { return this.state; }
  advance(dt: number, mine: Input): void {
    this.left = Math.min(this.left + dt, 0.1);
    while (this.left >= DT) {
      this.left -= DT;
      if (this.state.won === null) this.play([mine, this.sim.bot(this.state, 1, this.level, this.memory, this.rand)]);
      else this.still();
    }
  }
  heard(): ArenaEvent[] {
    const out = this.state.ev.filter((e) => e[0] > this.told);
    this.told = this.state.k;
    return out;
  }
}
