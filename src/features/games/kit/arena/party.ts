import type { Talk } from '../../../voice/public.ts';

import type { ArenaMatchLike, ArenaResult, ArenaSign, ArenaSettings, BotLevel, Input } from './types.ts';
import type { Send } from './match.ts';

/**
 * Arena games for more than two (Körebe; docs/ARENA.md): one state on the server, and every phone is sent only what its player may know. Seats without a
 * person are played by the computer, on the server too. Between two pictures a phone moves nobody but itself (`PartyLine`).
 */
export interface PartySim<S = unknown, V extends PartyView = PartyView> {
  id: string;
  /** Seats of a match by these rules; at least as many as there are people. */
  seats(settings: ArenaSettings, people: number): number;
  /** `people`: how many of the seats (the first ones) belong to a person. */
  create(settings: ArenaSettings, seats: number, seed: number, people?: number): S;
  /** How a person's figure looks (their own words, checked here). */
  look?(s: S, seat: number, look: string): void;
  clean(raw: unknown): Input | null;
  /** What a seat does while nothing is heard from it. */
  rest: Input;
  /** One thirtieth of a second. */
  step(s: S, inputs: readonly Input[]): void;
  bot(s: S, seat: number, level: BotLevel, memory: Record<string, number>, rand: () => number): Input;
  /** What this seat may know; -1 = a spectator. */
  view(s: S, seat: number): V;
  /** Send only what changed since the last picture (`thin`): these parts of the view are lists of rows whose first value is their number. */
  rows?: readonly string[];
  /** Moves my own body in what I know, as the server will. */
  predict(v: V, input: Input): void;
  /** Where everything stands that is smoothed: x, z, direction and, in a game that leaves the ground, height of each seat; `null` for who cannot be seen. */
  places(v: V): Place[];
  /** Other things that `predict` moves too, like a ball: numbers that are smoothed as they are. */
  things?(v: V): readonly (readonly number[])[];
  /** A move or a correction larger than this (metres) is shown at once. Without it: 1.6, a walking pace. */
  jump?: number;
  over(s: S): boolean;
  /** This seat is out for the rest of the match: its body goes, what it carried stays behind, and nobody waits for it. */
  quit(s: S, seat: number): void;
  /** The side a seat plays for now; without it, or with -1 for every seat, everybody plays for themselves. */
  sideOf?(s: S, seat: number): number;
  /** Every person of the other side has gone: this side has won, and the match is over. */
  award?(s: S, side: number): void;
  /** Who may talk to whom in the voice chat now (docs/VOICE.md); the players sit on the first seats. Only in games whose manifest says `voice: 'judged'`. */
  talk?(s: S, players: readonly string[]): Talk;
  /** The count so far. */
  result(s: S): Omit<ArenaResult, 'over' | 'how'>;
}

/** x, z, direction and perhaps height. */
export type Place = readonly [number, number, number, number?] | null;

export interface PartyView {
  /** Steps so far. */
  k: number;
  me: number;
  /** Seats that are out for good, as bits; written by the match, not by the game. */
  gone?: number;
}

/** States of games note who is out for good as bits. */
export interface Quits { quit?: number; /** The first seats are people. */ people?: number }
export const hasQuit = (s: Quits, seat: number): boolean => (((s.quit ?? 0) >> seat) & 1) === 1;
/** People sit on the first seats. What they do to a computer is not in their statistics: a game counts what happens between people apart (`man…`, docs/GAME-STATS.md). */
export const isPerson = (s: { people?: number }, seat: number): boolean => seat >= 0 && seat < (s.people ?? 0);
export const noteQuit = (s: Quits, seat: number): void => { s.quit = (s.quit ?? 0) | (1 << seat); };

export const PARTY_HZ = 30;
export const PARTY_DT = 1 / PARTY_HZ;
/** People get this long to arrive; the empty chairs play as computers from the first moment on. */
export const PARTY_WAIT_MS = 25_000;
/** A phone that is connected and says nothing for so long is away, too. */
const DRY_STEPS = 5 * 30;
/** All the time one person may be away in a match, however often they come back; then they are out. Nobody plays for them meanwhile: the figure stands still. */
export const PARTY_AWAY_STEPS = 30 * PARTY_HZ;
/** The least one break costs. */
const BREAK_STEPS = 2 * PARTY_HZ;
/** Nobody has come at all: the match is nobody's. */
export const PARTY_GONE_MS = 40_000;
const MANY_BREAKS = 8;
/** A picture every so many steps (15 a second). */
const EVERY = 2;
const QUEUE = 6;
/** Spectators see everything, so they see it late: a friend's second phone must not help the blindfolded. */
export const LATE_STEPS = 5 * PARTY_HZ;

interface Chair { id: string | null; send: Send | null; look: string; queue: { q: number; i: Input }[]; ack: number; last: Input; /** Steps without a line from a phone that is connected. */ dry: number; /** Steps the person was away, what it will be at least when they are back, and how often the line broke. */ away: number; owed: number; breaks: number; /** Out for good. */ out: boolean; memory: Record<string, number>; /** What this phone was told last. */ told: PartyView | null }

const short = (_: string, v: unknown): unknown => (typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 1e3) / 1e3 : v);

type Row = readonly [number, ...unknown[]];
/** A picture without what the phone was told in the last one; lists of rows shrink to the new, the changed and the gone ones (`~name`). */
export function thin<V extends PartyView>(now: V, last: PartyView, rows: readonly string[]): Record<string, unknown> {
  const out: Record<string, unknown> = { k: now.k, '~': 1 };
  const before = last as unknown as Record<string, unknown>;
  for (const [key, value] of Object.entries(now)) {
    const text = JSON.stringify(value, short);
    if (key === 'k' || text === JSON.stringify(before[key], short)) continue;
    if (!rows.includes(key)) { out[key] = value; continue; }
    const old = new Map((before[key] as Row[]).map((r) => [r[0], JSON.stringify(r, short)]));
    const list = value as Row[];
    const changed = list.filter((r) => old.get(r[0]) !== JSON.stringify(r, short));
    for (const r of list) old.delete(r[0]);
    out[`~${key}`] = [changed, [...old.keys()]];
  }
  return out;
}
/** The whole picture again; anything but a thinned one is returned as it is. */
export function whole<V extends PartyView>(got: V, last: V | null): V {
  const raw = got as unknown as Record<string, unknown>;
  if (raw['~'] !== 1 || !last) return got;
  const out = { ...last } as unknown as Record<string, unknown>;
  for (const [key, value] of Object.entries(raw)) {
    if (key === '~') continue;
    if (!key.startsWith('~')) { out[key] = value; continue; }
    const [changed, gone] = value as [Row[], number[]];
    const put = new Map(changed.map((r) => [r[0], r]));
    const name = key.slice(1);
    const kept = (out[name] as Row[]).filter((r) => !gone.includes(r[0])).map((r) => { const n = put.get(r[0]); put.delete(r[0]); return n ?? r; });
    out[name] = [...kept, ...put.values()];
  }
  return out as unknown as V;
}

export class PartyMatch<S = unknown, V extends PartyView = PartyView> implements ArenaMatchLike {
  readonly players: readonly string[];
  phase: 'wait' | 'play' | 'over' = 'wait';
  result: ArenaResult | null = null;
  idleSince: number;
  state: S;
  private readonly sim: PartySim<S, V>;
  private readonly chairs: Chair[];
  private readonly watchers = new Set<Send>();
  private readonly born: number;
  private readonly rand: () => number;
  private readonly level: BotLevel;
  private readonly stir: (() => number) | null;
  private late: string[] = [];
  private half = false;
  private steps = 0;

  constructor(sim: PartySim<S, V>, settings: ArenaSettings, players: readonly string[], seed: number, now: number, rand: () => number = Math.random, stir: (() => number) | null = null) {
    this.sim = sim;
    this.stir = stir;
    this.players = players;
    this.born = now;
    this.idleSince = now;
    this.rand = rand;
    this.level = settings.bots === 'easy' || settings.bots === 'hard' ? settings.bots : 'medium';
    const n = sim.seats(settings, players.length);
    this.state = sim.create(settings, n, seed, players.length);
    this.chairs = Array.from({ length: n }, (_, i) => ({ id: players[i] ?? null, send: null, look: '', queue: [], ack: 0, last: sim.rest, dry: 0, away: 0, owed: 0, breaks: 0, out: false, memory: {}, told: null }));
  }

  talk(): Talk | null | undefined {
    return this.sim.talk && (this.phase === 'over' ? null : this.sim.talk(this.state, this.players));
  }

  /** Which side a seat plays for, in a game of sides; a game that has sides only on some of its maps answers -1 on the others. */
  private sides(): ((state: S, seat: number) => number) | undefined {
    const side = this.sim.sideOf?.bind(this.sim);
    return side && side(this.state, 0) >= 0 ? side : undefined;
  }

  /** People who are still in the match. */
  private get people(): Chair[] { return this.chairs.filter((c) => c.id !== null && !c.out); }

  join(player: string, look: string, send: Send, now: number): number {
    const own = this.players.indexOf(player);
    // who is out looks on like a stranger
    const n = this.chairs[own]?.out ? -1 : own;
    const c = this.chairs[n];
    if (c) {
      c.away = Math.max(c.away, c.owed);
      Object.assign(c, { send, look, queue: [], ack: 0, dry: 0, last: this.sim.rest, told: null });
      if (look) this.sim.look?.(this.state, n, look);
    } else this.watchers.add(send);
    send(JSON.stringify({ t: 'hello', seat: n, looks: this.looks() }));
    this.everyone({ t: 'looks', looks: this.looks() });
    if (this.phase === 'over') { send(JSON.stringify({ t: 'over', result: this.result, s: this.view(n) }, short)); return n; }
    if (this.phase === 'wait' && this.people.every((x) => x.send)) this.begin();
    else if (this.phase === 'play') send(JSON.stringify({ t: 'go' }));
    else this.tellWait(now);
    if (c) this.picture(n); else if (this.late[0]) send(this.late[0]);
    return n;
  }

  private begin(): void {
    this.phase = 'play';
    this.everyone({ t: 'go' });
  }

  drop(send: Send, now: number): void {
    this.watchers.delete(send);
    for (const c of this.chairs) if (c.send === send) {
      Object.assign(c, { send: null, queue: [], last: this.sim.rest });
      if (this.phase === 'play') { c.breaks += 1; c.owed = c.away + BREAK_STEPS; }
    }
    if (this.people.some((c) => c.send)) this.idleSince = now;
  }

  /** Somebody goes and says so: out at once. */
  leave(n: number): void {
    const c = this.chairs[n];
    if (!c || c.id === null || c.out || this.phase === 'over') return;
    this.quit(n);
    if (this.phase === 'wait' && this.people.every((x) => x.send)) this.begin();
  }

  /** Out for good, and perhaps the end: a side without people has lost, and who is left alone among those who play for themselves has won. */
  private quit(n: number): void {
    const c = this.chairs[n]!;
    c.out = true;
    c.queue = [];
    c.last = this.sim.rest;
    this.sim.quit(this.state, n);
    if (c.send) { const send = c.send; c.send = null; this.watchers.add(send); send(JSON.stringify({ t: 'hello', seat: -1, looks: this.looks() })); send(JSON.stringify({ t: this.phase === 'play' ? 'go' : 'wait' })); if (this.late[0]) send(this.late[0]); }
    const left = this.chairs.flatMap((x, i) => (x.id !== null && !x.out ? [i] : []));
    if (left.length === 0) { this.close('walkover'); return; }
    if (this.sim.over(this.state)) { this.close('played'); return; }
    const side = this.sides();
    if (!side) { if (left.length === 1) this.close('walkover', left[0]); return; }
    const all = new Set(this.chairs.flatMap((x, i) => (x.id !== null ? [side(this.state, i)] : [])));
    const still = new Set(left.map((i) => side(this.state, i)));
    if (still.size < all.size) { const won = [...still][0]!; this.sim.award?.(this.state, won); this.close('walkover'); }
  }

  /** What a seat is told, and who is out. */
  private view(n: number): V {
    const v = this.sim.view(this.state, n);
    const gone = this.chairs.reduce((bits, c, i) => (c.out ? bits | (1 << i) : bits), 0);
    if (gone > 0) v.gone = gone;
    return v;
  }

  input(n: number, from: number, list: readonly unknown[]): boolean {
    const c = this.chairs[n];
    if (!c || c.out || this.phase !== 'play') return true;
    let q = from;
    for (const raw of list) {
      const i = this.sim.clean(raw);
      if (!i) return false;
      if (q > (c.queue.at(-1)?.q ?? c.ack)) { c.queue.push({ q, i }); c.dry = 0; }
      q += 1;
    }
    while (c.queue.length > QUEUE) { const old = c.queue.shift()!; c.ack = old.q; c.last = old.i; }
    return true;
  }

  /** The hub's clock: sixty times a second; this game takes every second beat. */
  tick(now: number): void {
    const here = this.people.some((c) => c.send);
    // while it is played it is needed: the referee asks for the end
    if (here || this.watchers.size > 0 || this.phase === 'play') this.idleSince = now;
    this.half = !this.half;
    if (this.phase === 'over' || this.half) return;
    if (this.phase === 'wait') {
      if (now - this.born <= PARTY_WAIT_MS) return;
      if (here) this.begin(); else if (now - this.born > PARTY_GONE_MS) { for (const c of this.chairs) if (c.id !== null) c.out = true; this.close('walkover'); }
      return;
    }
    this.beat();
  }

  private beat(): void {
    // chance from outside goes in at every step: who learned some numbers cannot work out the next ones
    if (this.stir) { const s = this.state as { rng?: number }; if (typeof s.rng === 'number') s.rng = (s.rng ^ this.stir()) >>> 0; }
    this.sim.step(this.state, this.chairs.map((c, i) => {
      if (c.id === null) return this.sim.bot(this.state, i, this.level, c.memory, this.rand);
      if (c.out) return this.sim.rest;
      if (!c.send || c.dry > DRY_STEPS) c.away += 1;
      const next = c.queue.shift();
      if (next) { c.last = next.i; c.ack = next.q; c.dry = 0; } else if ((c.dry += 1) > PARTY_HZ / 2) c.last = this.sim.rest; // an app in the background: the figure stops
      // more waiting than a step or two: a phone that sent a burst; its hand catches up a step at a time
      if (c.queue.length > 3) { const old = c.queue.shift()!; c.last = old.i; c.ack = old.q; }
      return c.last;
    }));
    this.steps += 1;
    // those whose time runs out at the same moment go together, or the first of them would hand the others a win
    const late = this.chairs.flatMap((c, i) => (c.id !== null && !c.out && c.away > PARTY_AWAY_STEPS ? [i] : []));
    for (const i of late) this.chairs[i]!.out = true;
    for (const i of late) { this.quit(i); if (this.result) return; }
    if (this.sim.over(this.state)) { this.close('played'); return; }
    if (this.steps % EVERY === 0) {
      for (let i = 0; i < this.chairs.length; i += 1) this.picture(i);
      if (this.watchers.size > 0 || this.late.length > 0) this.forWatchers();
    }
  }

  private picture(n: number): void {
    const c = this.chairs[n]!;
    if (!c.send) return;
    const v = this.view(n);
    const gone = c.send(`{"t":"s","a":${c.ack},"s":${JSON.stringify(this.sim.rows && c.told ? thin(v, c.told, this.sim.rows) : v, short)}}`);
    // a picture that was left out was not told: the next one carries its changes too
    if (this.sim.rows && gone !== false) c.told = structured(v);
  }
  private forWatchers(): void {
    this.late.push(`{"t":"s","a":0,"s":${JSON.stringify(this.view(-1), short)}}`);
    if (this.late.length > LATE_STEPS / EVERY) { const text = this.late.shift()!; for (const w of this.watchers) w(text); }
    if (this.watchers.size === 0) this.late = [];
  }

  private close(how: ArenaResult['how'], won?: number): void {
    this.phase = 'over';
    const said = this.sim.result(this.state);
    // who is left alone stands above everybody, the computers too
    const first = won === undefined ? {} : { won, score: said.score.map((x, i) => (i === won ? Math.max(x, ...said.score.map((y, j) => (j === won ? 0 : y + 1))) : x)) };
    const idle = this.chairs.flatMap((c, i) => (c.id !== null && c.out ? [i] : []));
    // who played for which side: the database asks whether a real person stood on the other one
    const side = this.sides();
    const sides = side ? { sides: this.chairs.map((_, i) => side(this.state, i)) } : {};
    this.result = { over: true, how, ...said, ...first, ...sides, ...(idle.length > 0 ? { idle } : {}) };
    for (let i = 0; i < this.chairs.length; i += 1) this.chairs[i]!.send?.(JSON.stringify({ t: 'over', result: this.result, s: this.view(i) }, short));
    for (const w of this.watchers) w(JSON.stringify({ t: 'over', result: this.result, s: this.view(-1) }, short));
  }

  signs(): ArenaSign[] {
    return this.chairs.flatMap((c, seat): ArenaSign[] => (c.id === null ? [] : [
      ...(c.breaks >= MANY_BREAKS ? [{ seat, kind: 'dropping' as const, n: c.breaks }] : []),
      // to leave is allowed: only who was hardly there at all is worth a look
      ...(c.out && c.away >= this.steps / 2 ? [{ seat, kind: 'absent' as const, n: Math.round((c.away / Math.max(1, this.steps)) * 100) }] : []),
    ]));
  }

  private looks(): string[] { return this.chairs.map((c) => c.look); }
  private tellWait(now: number): void { this.everyone({ t: 'wait', why: 'wait', ms: Math.max(0, Math.round(PARTY_WAIT_MS - (now - this.born))) }); }
  private everyone(m: unknown): void {
    const text = JSON.stringify(m);
    for (const c of this.chairs) c.send?.(text);
    for (const w of this.watchers) w(text);
  }
}

/** What a scene draws in one picture. */
export interface PartyFrame<V> { v: V; at: Place[]; /** `PartySim.things`, smoothed. */ things: number[][] }

/** What the screen plays, online or against the computer. */
export interface PartyRunner<V extends PartyView> {
  readonly seat: number;
  /** The last thing that is certain. */
  sure: V;
  advance(dt: number, mine: Input): void;
  shown(): PartyFrame<V>;
}

const turned = (a: number, b: number, t: number): number => { let d = (b - a) % 6.283185307179586; if (d > 3.141592653589793) d -= 6.283185307179586; if (d < -3.141592653589793) d += 6.283185307179586; return a + d * t; };
const WALK = 1.6;
/** Between two places; a jump (a new round, somebody who was hidden) is shown at once. */
function between(a: Place | undefined, b: Place | undefined, t: number, jump: number): Place {
  if (!b) return null;
  if (!a || Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs((a[3] ?? 0) - (b[3] ?? 0)) > jump) return b;
  const [x, z, r] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, turned(a[2], b[2], t)];
  return b[3] === undefined ? [x, z, r] : [x, z, r, (a[3] ?? 0) + (b[3] - (a[3] ?? 0)) * t];
}
type Things = readonly (readonly number[])[];
const farOff = (a: readonly number[], b: readonly number[]): number => b.reduce((n, v, i) => n + Math.abs(v - (a[i] ?? v)), 0);
const mixed = (a: Things | undefined, b: Things, t: number, jump: number): number[][] => b.map((q, n) => { const p = a?.[n]; return p && farOff(p, q) <= jump ? q.map((v, i) => p[i]! + (v - p[i]!) * t) : [...q]; });

/** Others are shown this many steps late, so that there is always a next picture to move towards. */
const DELAY = 4;
const MOST_AHEAD = 24;

/** Online: my own body moves at once and is put right by the server; the others glide between the server's pictures. */
export class PartyLine<S, V extends PartyView> implements PartyRunner<V> {
  sure: V;
  readonly seat: number;
  private readonly sim: PartySim<S, V>;
  private mine: V;
  private before: Place;
  private error: [number, number, number] = [0, 0, 0];
  private readonly jump: number;
  /** The other things as they were a step ago, and what is still wrong about them on the screen. */
  private were: Things;
  private slip: number[][] = [];
  private pending: { q: number; i: Input }[] = [];
  private outbox: Input[] = [];
  private q = 0;
  private left = 0;
  private readonly film: { k: number; at: Place[]; things: Things }[] = [];
  private clock: number;

  constructor(sim: PartySim<S, V>, start: V, seat: number) {
    this.sim = sim;
    this.seat = seat;
    this.sure = start;
    this.jump = sim.jump ?? WALK;
    this.mine = structured(start);
    this.before = this.own();
    this.were = this.all();
    this.clock = start.k - DELAY;
    this.film.push({ k: start.k, at: standsAt(sim, start), things: this.were });
  }

  private own(): Place { return this.seat < 0 ? null : (this.sim.places(this.mine)[this.seat] ?? null); }
  private all(): Things { return this.sim.things?.(this.mine) ?? []; }
  private note(): void { this.before = this.own(); this.were = this.all(); }

  advance(dt: number, mine: Input): void {
    this.left = Math.min(this.left + dt, 0.2);
    // The clock of the others runs with the server's: a little faster or slower until it is DELAY steps behind the newest picture.
    const newest = this.film.at(-1)!.k;
    const off = newest - DELAY - this.clock;
    this.clock = Math.abs(off) > 15 ? newest - DELAY : Math.min(newest, this.clock + dt * PARTY_HZ * (1 + Math.max(-0.12, Math.min(0.12, off * 0.04))));
    while (this.left >= PARTY_DT) {
      this.left -= PARTY_DT;
      this.note();
      if (this.seat < 0 || this.pending.length >= MOST_AHEAD) continue;
      this.q += 1;
      this.pending.push({ q: this.q, i: mine });
      this.outbox.push(mine);
      this.sim.predict(this.mine, mine);
    }
    const fade = Math.exp(-dt / 0.09);
    this.error = [this.error[0] * fade, this.error[1] * fade, this.error[2] * fade];
    for (const e of this.slip) for (let i = 0; i < e.length; i += 1) e[i]! *= fade;
  }

  correct(got: V, ack: number): void {
    const seen = this.me();
    const saw = this.moved();
    const state = whole(got, this.sure);
    this.sure = state;
    this.film.push({ k: state.k, at: standsAt(this.sim, state), things: this.sim.things?.(state) ?? [] });
    if (this.film.length > 12) this.film.shift();
    if (this.seat < 0) return;
    this.pending = this.pending.filter((p) => p.q > ack);
    this.mine = structured(state);
    for (let i = 0; i < this.pending.length; i += 1) {
      if (i === this.pending.length - 1) this.note();
      this.sim.predict(this.mine, this.pending[i]!.i);
    }
    if (this.pending.length === 0) this.note();
    this.error = [0, 0, 0];
    this.slip = [];
    const now = this.me();
    if (seen && now) { const e: [number, number, number] = [seen[0] - now[0], seen[1] - now[1], (seen[3] ?? 0) - (now[3] ?? 0)]; if (Math.abs(e[0]) + Math.abs(e[1]) + Math.abs(e[2]) < this.jump * 0.75) this.error = e; }
    this.slip = this.moved().map((q, n) => (saw[n] && farOff(saw[n]!, q) < this.jump * 0.75 ? q.map((v, i) => saw[n]![i]! - v) : q.map(() => 0)));
  }

  private me(): Place {
    const p = between(this.before, this.own(), Math.min(1, this.left / PARTY_DT), this.jump);
    if (!p) return null;
    const [x, z] = [p[0] + this.error[0], p[1] + this.error[1]];
    return p[3] === undefined ? [x, z, p[2]] : [x, z, p[2], p[3] + this.error[2]];
  }
  /** Things that move ahead of the server with my own body. */
  private moved(): number[][] { return mixed(this.were, this.all(), Math.min(1, this.left / PARTY_DT), this.jump).map((q, n) => q.map((v, i) => v + (this.slip[n]?.[i] ?? 0))); }

  shown(): PartyFrame<V> {
    let i = this.film.length - 1;
    while (i > 0 && this.film[i - 1]!.k > this.clock) i -= 1;
    const b = this.film[i]!;
    const a = this.film[i - 1] ?? b;
    const t = b.k > a.k ? Math.max(0, Math.min(1, (this.clock - a.k) / (b.k - a.k))) : 1;
    const at = b.at.map((p, n) => (n === this.seat ? this.me() : between(a.at[n], p, t, this.jump)));
    return { v: this.seat < 0 ? this.sure : this.mine, at, things: this.seat < 0 ? mixed(a.things, b.things, t, this.jump) : this.moved() };
  }

  send(): { from: number; list: Input[] } {
    const list = this.outbox;
    this.outbox = [];
    return { from: this.q - list.length + 1, list };
  }
  get unsent(): number { return this.outbox.length; }
  get waiting(): number { return this.pending.length; }
}

/** Somebody who left the match or was away for too long: no figure, no name, no place in a line. */
export const isGone = (v: PartyView | null | undefined, seat: number): boolean => (((v?.gone ?? 0) >> seat) & 1) === 1;
/** Places of the figures; who is out has none. */
const standsAt = <S, V extends PartyView>(sim: PartySim<S, V>, v: V): Place[] => (v.gone ? sim.places(v).map((p, i) => (isGone(v, i) ? null : p)) : sim.places(v));
const structured = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

/** Against the computer: the whole match happens here, and still only what I may know reaches the screen. */
export class PartySolo<S, V extends PartyView> implements PartyRunner<V> {
  readonly seat = 0;
  sure: V;
  readonly state: S;
  private readonly sim: PartySim<S, V>;
  private readonly levels: readonly BotLevel[];
  private readonly rand: () => number;
  private readonly memory: Record<string, number>[];
  private before: Place[];
  private were: Things;
  private left = 0;
  /** What the computer's players do in the next step, as far as they have thought. */
  private next: Input[] = [];

  constructor(sim: PartySim<S, V>, state: S, levels: readonly BotLevel[], rand: () => number) {
    this.sim = sim;
    this.state = state;
    this.levels = levels;
    this.rand = rand;
    this.memory = levels.map(() => ({}));
    this.sure = sim.view(state, 0);
    this.before = sim.places(this.sure);
    this.were = sim.things?.(this.sure) ?? [];
  }

  advance(dt: number, mine: Input): void {
    this.left = Math.min(this.left + dt, 0.2);
    while (this.left >= PARTY_DT) {
      this.left -= PARTY_DT;
      this.before = this.sim.places(this.sure);
      this.were = this.sim.things?.(this.sure) ?? [];
      if (this.sim.over(this.state)) continue;
      this.think(this.levels.length);
      this.sim.step(this.state, [mine, ...this.next]);
      this.next = [];
      this.sure = this.sim.view(this.state, 0);
    }
    // nothing changes until the next step: who thinks now thinks the same as then, and the pictures in between share the work
    if (dt > 0 && !this.sim.over(this.state)) this.think(Math.ceil((this.levels.length - this.next.length) / Math.max(1, Math.ceil((PARTY_DT - this.left) / dt - 1e-3))));
  }
  private think(more: number): void {
    const until = Math.min(this.levels.length, this.next.length + more);
    for (let i = this.next.length; i < until; i += 1) this.next.push(this.sim.bot(this.state, i + 1, this.levels[i]!, this.memory[i]!, this.rand));
  }

  shown(): PartyFrame<V> {
    const t = Math.min(1, this.left / PARTY_DT);
    const jump = this.sim.jump ?? WALK;
    return { v: this.sure, at: this.sim.places(this.sure).map((p, i) => between(this.before[i], p, t, jump)), things: mixed(this.were, this.sim.things?.(this.sure) ?? [], t, jump) };
  }
}
