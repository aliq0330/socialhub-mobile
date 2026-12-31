import { UNKNOWN, copy, type ArenaMatchLike, type ArenaSign, type ArenaResult, type ArenaSettings, type ArenaSim, type ArenaState, type Input } from './types.ts';

/** One match on the arena server: two seats, spectators, the simulation and its clock. Pure: time and sending come from outside. */
export const WAIT_MS = 45_000;
export const GONE_MS = 20_000;
/** All the time one player may be away in a match, however often they come back: who is behind must not hold it up by switching the line off and on. */
export const AWAY_BUDGET_MS = 30_000;
/** The least one break costs. */
const BREAK_MS = 2000;
/** Breaks after which the staff are told. */
const MANY_BREAKS = 5;
/** A snapshot every this many steps: 30 a second. */
const EVERY = 2;
/** Inputs that may wait. More only means a phone whose clock runs fast. */
const QUEUE = 8;

/** `false` = left out, because the phone cannot keep up. */
export type Send = (text: string) => boolean | void;
interface Seat { send: Send | null; look: string; queue: { q: number; i: Input }[]; ack: number; last: Input; goneAt: number | null; /** Away before this break, and how often. */ away: number; breaks: number; came: boolean; /** Fewest inputs that waited in this window. */ spare: number }
/** Steps after which inputs that only wait (a phone that sent a burst) are skipped, so the hand is not late for the rest of the match. */
const WINDOW = 30;

export type ArenaPhase = 'wait' | 'play' | 'gone' | 'over';

export class ArenaMatch<S extends ArenaState = ArenaState> implements ArenaMatchLike {
  readonly players: readonly [string, string];
  phase: ArenaPhase = 'wait';
  state: S;
  result: ArenaResult | null = null;
  /** When nobody needs this match any more. */
  idleSince: number;
  private readonly sim: ArenaSim<S>;
  private readonly seats: [Seat, Seat];
  private readonly watchers = new Set<Send>();
  private readonly born: number;

  constructor(sim: ArenaSim<S>, settings: ArenaSettings, players: readonly [string, string], seed: number, now: number) {
    this.sim = sim;
    this.players = players;
    this.state = sim.create(settings, seed);
    this.born = now;
    this.idleSince = now;
    const seat = (n: 0 | 1): Seat => ({ send: null, look: '', queue: [], ack: 0, last: this.state.in[n], goneAt: null, away: 0, breaks: 0, came: false, spare: QUEUE });
    this.seats = [seat(0), seat(1)];
  }

  join(player: string, look: string, send: Send, now: number): 0 | 1 | -1 {
    const n = this.players.indexOf(player) as 0 | 1 | -1;
    if (n === -1) this.watchers.add(send);
    else {
      const s = this.seats[n];
      s.send = send;
      s.look = look;
      if (s.goneAt !== null) s.away += Math.max(BREAK_MS, now - s.goneAt);
      s.goneAt = null;
      s.came = true;
      s.queue = [];
      // A new connection counts its inputs from the start.
      s.ack = 0;
    }
    send(JSON.stringify({ t: 'hello', seat: n, looks: this.looks() }));
    this.everyone({ t: 'looks', looks: this.looks() });
    if (this.phase === 'over') send(JSON.stringify({ t: 'over', result: this.result, s: this.told() }));
    else if (this.seats[0].send && this.seats[1].send) { if (this.phase !== 'play') { this.phase = 'play'; this.everyone({ t: 'go' }); } }
    else this.tellWait(now);
    this.snapshot();
    return n;
  }

  /** `send` tells an old connection of the same player from the new one. */
  drop(send: Send, now: number): void {
    this.watchers.delete(send);
    for (const s of this.seats) if (s.send === send) { s.send = null; s.queue = []; if (this.phase === 'play' || this.phase === 'gone') { s.goneAt = now; s.breaks += 1; } }
    if (this.phase === 'play' && this.seats.some((s) => !s.send)) { this.phase = 'gone'; this.tellWait(now); }
  }

  /** Somebody goes and says so: the other one has won. */
  leave(n: number): void { if (this.phase !== 'over' && (n === 0 || n === 1)) this.end('walkover', n === 0 ? 1 : 0); }

  input(n: number, from: number, list: readonly unknown[]): boolean {
    const s = this.seats[n];
    if (!s || this.phase !== 'play') return true;
    let q = from;
    for (const raw of list) {
      const i = this.sim.clean(raw);
      if (!i) return false;
      const newest = s.queue.at(-1)?.q ?? s.ack;
      if (q > newest) s.queue.push({ q, i });
      q += 1;
    }
    // Too many waiting: the oldest are taken as done, the hand catches up.
    while (s.queue.length > QUEUE) { const old = s.queue.shift()!; s.ack = old.q; s.last = old.i; }
    return true;
  }

  /** One sixtieth of a second. */
  tick(now: number): void {
    if (this.seats.some((s) => s.send) || this.watchers.size > 0) this.idleSince = now;
    if (this.phase === 'over') return;
    if (this.phase === 'wait' || this.phase === 'gone') {
      const here = this.seats.map((s) => s.send !== null);
      const limit = this.phase === 'wait' ? now - this.born > WAIT_MS : this.seats.some((s) => s.goneAt !== null && now - s.goneAt > this.left(s));
      if (!limit) return;
      if (here[0] !== here[1]) this.end('walkover', here[0] ? 0 : 1);
      else if (!here[0] && this.phase === 'gone') { const [a, b] = this.state.score; this.end('walkover', a > b ? 0 : b > a ? 1 : -1); }
      return;
    }
    for (const s of this.seats) {
      s.spare = Math.min(s.spare, Math.max(0, s.queue.length - 1));
      const next = s.queue.shift();
      if (next) { s.last = next.i; s.ack = next.q; }
      if (this.state.k % WINDOW === 0) {
        for (let i = 1; i < s.spare; i += 1) { const old = s.queue.shift(); if (old) { s.last = old.i; s.ack = old.q; } }
        s.spare = QUEUE;
      }
    }
    this.sim.step(this.state, [this.seats[0].last, this.seats[1].last]);
    if (this.state.won !== null) { this.end('played', this.state.won); return; }
    if (this.state.k % EVERY === 0) this.snapshot();
  }

  private end(how: ArenaResult['how'], won: 0 | 1 | -1): void {
    const score: [number, number] = [...this.state.score];
    if (how === 'walkover' && won !== -1) score[won] = Math.max(score[won], score[won === 0 ? 1 : 0] + 1);
    this.phase = 'over';
    this.result = { over: true, score, won, how, stats: this.sim.stats(this.state), ...(this.seats.every((s) => s.came) ? {} : { idle: ([0, 1] as const).filter((n) => !this.seats[n].came) }) };
    this.everyone({ t: 'over', result: this.result, s: this.told() });
  }

  /** How long this player may still stay away. */
  private left(s: Seat): number { return Math.max(0, Math.min(GONE_MS, AWAY_BUDGET_MS - s.away)); }

  signs(): ArenaSign[] {
    return this.seats.flatMap((s, seat): ArenaSign[] => [
      ...(s.breaks >= MANY_BREAKS ? [{ seat, kind: 'dropping' as const, n: s.breaks }] : []),
      ...(s.breaks > 1 && this.result?.how === 'walkover' && this.result.won === 1 - seat ? [{ seat, kind: 'stalling' as const, n: s.breaks }] : []),
      ...(this.result?.idle?.includes(seat) ? [{ seat, kind: 'absent' as const, n: 1 }] : []),
    ]);
  }

  private looks(): [string, string] { return [this.seats[0].look, this.seats[1].look]; }
  private tellWait(now: number): void {
    const left = this.phase === 'wait' ? WAIT_MS - (now - this.born) : Math.min(...this.seats.filter((s) => s.goneAt !== null).map((s) => this.left(s) - (now - s.goneAt!)), GONE_MS);
    this.everyone({ t: 'wait', why: this.phase, ms: Math.max(0, Math.round(left)) });
  }
  /** The state as a phone may know it: not when the next extra comes, nor which. */
  private told(): S { return { ...this.state, ...('rng' in this.state ? { rng: UNKNOWN } : {}), ...('next' in this.state ? { next: 0 } : {}) }; }
  private snapshot(): void {
    const body = JSON.stringify(this.told(), (_, v: unknown) => (typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 1e4) / 1e4 : v));
    for (const s of this.seats) s.send?.(`{"t":"s","a":${s.ack},"s":${body}}`);
    for (const w of this.watchers) w(`{"t":"s","a":0,"s":${body}}`);
  }
  private everyone(m: unknown): void {
    const text = JSON.stringify(m);
    for (const s of this.seats) s.send?.(text);
    for (const w of this.watchers) w(text);
  }
  /** For tests. */
  peek(): S { return copy(this.state); }
}
