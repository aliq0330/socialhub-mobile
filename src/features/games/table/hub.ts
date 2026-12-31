import { referee, type CommittedStep, type StoredMatch } from '../referee/core.ts';
import type { RefAction, RefereeGame } from '../referee/types.ts';

import { CLOSE_AGAIN, CLOSE_DONE, MAX_ACT_BYTES, type FromTable } from './wire.ts';
import type { Talk } from '../../voice/public.ts';

/**
 * The tables of one object of the table server (docs/TABLE-SERVER.md): running matches of referee games, many at a time, in memory. The rules are the
 * same engines and the same `referee()` as in the Edge Function; this file only knows time, lines and who judges. Pure: the clock, the random
 * source and the database come in from outside, so the tests play whole matches with it.
 */

/** A match as `table_open` hands it over. */
export interface OpenedMatch {
  session: string;
  room: string;
  game: string;
  version: number;
  /** Everybody in the room: `player` or `spectator`. */
  members: Record<string, string>;
  players: string[];
  active: string[];
  phase: string;
  round: number;
  deadline: number | null;
  state: StoredMatch['state'];
}
/** `end`: over, write the result. `free`: nobody was there. `back`: the referee function goes on. */
export type PutMode = 'end' | 'free' | 'back';

export interface TableBank {
  /** Null: this match is not for the table server. */
  open(room: string): Promise<{ match: OpenedMatch } | { at: string } | null>;
  who(session: string): Promise<{ live: boolean; active: string[]; members: Record<string, string> }>;
  /** False: the match was not ours any more. Throws when the database did not answer. */
  put(session: string, mode: PutMode, version: number, step: CommittedStep, present: string[]): Promise<boolean>;
}

export interface TableWire { send(text: string): void; close(code: number, reason: string): void }

export interface TableTiming {
  /** A line may be gone this long before the computer plays for its owner. */
  graceMs: number;
  /** With only two left in the match: gone this long, and whoever stayed has won. In bigger groups the chair is kept until the end. */
  outMs: number;
  /** With nobody there for this long the match goes back to the database. */
  emptyMs: number;
  /** Multiplies the computer's thinking time. */
  pace: number;
  /** Moves a second a line may send for long. */
  rate: number;
}
export const TABLE_TIMING: TableTiming = { graceMs: 30_000, outMs: 120_000, emptyMs: 180_000, pace: 1, rate: 4 };
/** Short clocks for the tests on this machine. */
export const TABLE_FAST: TableTiming = { graceMs: 2500, outMs: 6000, emptyMs: 8000, pace: 0.1, rate: 200 };

/** What is kept of a match in case the object stops. */
export interface SavedMatch { session: string; room: string; game: string; version: number; members: Record<string, string>; row: StoredMatch; ids: Record<string, string[]>; done: boolean; last: Pick<CommittedStep, 'event' | 'payload'> }

export interface TableHubOptions {
  games(id: string): RefereeGame | null;
  /** How many ordinary matches one of this game counts for (its arithmetic); 1 when missing. */
  weight?(id: string): number;
  bank: TableBank;
  now(): number;
  rand(): number;
  /** The match changed (or is gone: null) and has to be stored. */
  save(session: string, match: SavedMatch | null): void;
  timing?: TableTiming;
  most?: number;
  log?(what: string, e: unknown, game?: string): void;
  /** Who may talk to whom in the voice chat of a match (null = it is over). Said after every turn, whether it changed or not. */
  talk?(room: string, session: string, talk: Talk | null): void;
}

const LINES_EACH = 3;
const MAX_WATCHERS = 30;
/** Moves a line may send at once. */
const BURST = 24;
const KEPT_IDS = 6;
const LOOK_EVERY_MS = 3000;
const RETRY_MS = [1000, 2000, 5000, 15_000, 60_000];
/** After a restart the version jumps, so that no phone keeps a newer picture from before (the last second is not stored). */
const RESTART_JUMP = 1000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface TableLine { wire: TableWire; user: string; match: Match | null; tokens: number; seen: number; gone: boolean }
interface Match extends SavedMatch {
  engine: RefereeGame;
  views: Record<string, unknown>;
  lines: Set<TableLine>;
  /** When the last line of a player went; missing = there. */
  away: Map<string, number>;
  /** The computer plays for them. */
  cpu: Set<string>;
  think: Map<string, number>;
  emptySince: number | null;
  /** It is just being given back: nothing moves. */
  frozen: Promise<boolean> | null;
  tries: number;
  retryAt: number | null;
  /** Something in the engine broke: the referee function takes over. */
  broken: boolean;
  askedAt: number;
  askAt: number | null;
}

export class TableHub {
  private readonly matches = new Map<string, Match>();
  private readonly opening = new Map<string, Promise<Match | { at: string } | null>>();
  private readonly o: TableHubOptions;
  private readonly timing: TableTiming;
  private readonly most: number;
  private lines = 0;
  /** The running matches, each with the weight of its game. */
  private load = 0;

  constructor(o: TableHubOptions) {
    this.o = o;
    this.timing = o.timing ?? TABLE_TIMING;
    this.most = o.most ?? 400;
  }

  stats(): { matches: number; lines: number } { return { matches: this.matches.size, lines: this.lines }; }

  /** After a restart: everybody has the grace time to come back. */
  restore(saved: readonly SavedMatch[]): void {
    const now = this.o.now();
    for (const s of saved) {
      const engine = this.o.games(s.game);
      if (!engine) continue;
      const m = this.seat({ ...s, version: s.version + RESTART_JUMP }, engine, now);
      if (m.done) m.retryAt = now;
    }
  }

  private seat(s: SavedMatch, engine: RefereeGame, now: number): Match {
    const m: Match = {
      ...s, engine, views: {}, lines: new Set(), away: new Map(s.row.players.map((p) => [p, now])), cpu: new Set(), think: new Map(), emptySince: now, frozen: null, tries: 0, retryAt: null,
      broken: false, askedAt: 0, askAt: null,
    };
    if (s.row.state.engine !== undefined) this.look(m);
    this.matches.set(s.room, m);
    this.load += this.o.weight?.(s.game) ?? 1;
    return m;
  }

  private look(m: Match): void {
    const s = m.row.state.engine;
    m.views = { _: m.engine.view(s, null) };
    for (const p of m.row.players) m.views[p] = m.engine.view(s, p);
  }

  // ------------------------------------------------------------------ lines
  /** Somebody who has signed in wants to the table of a room. `next`: the name of another object, for when this one is full. */
  async join(wire: TableWire, user: string, room: string, next: string): Promise<TableLine> {
    const line: TableLine = { wire, user, match: null, tokens: BURST, seen: this.o.now(), gone: false };
    this.lines += 1;
    let m: Match | { at: string } | null | undefined = this.matches.get(room);
    if (!m) {
      if (!this.opening.has(room) && this.load + this.opening.size >= this.most) return this.dismiss(line, { t: 'at', at: next }, CLOSE_AGAIN);
      let p = this.opening.get(room);
      if (!p) {
        p = this.open(room).finally(() => this.opening.delete(room));
        this.opening.set(room, p);
      }
      m = await p.catch((e: unknown) => { this.o.log?.('open', e); return undefined; });
      if (m === undefined) return this.dismiss(line, null, CLOSE_AGAIN);
    }
    if (line.gone) return line;
    if (m === null) return this.dismiss(line, { t: 'back' }, CLOSE_DONE);
    if ('at' in m) return this.dismiss(line, { t: 'at', at: m.at }, CLOSE_AGAIN);
    // Came into the room after the match was opened: the database knows.
    if (!m.members[user]) await this.ask(m);
    if (line.gone) return line;
    if (this.matches.get(room) !== m || m.frozen) return this.dismiss(line, null, CLOSE_AGAIN);
    const role = m.members[user];
    if (!role) return this.dismiss(line, { t: 'no', code: 'not_a_player' }, CLOSE_DONE);
    const same = [...m.lines].filter((l) => l.user === user);
    if (same.length >= LINES_EACH) this.dismiss(same[0]!, null, CLOSE_DONE);
    if (!m.row.players.includes(user) && [...m.lines].filter((l) => !m.row.players.includes(l.user)).length >= MAX_WATCHERS) return this.dismiss(line, { t: 'no', code: 'server_busy' }, CLOSE_DONE);
    line.match = m;
    m.lines.add(line);
    m.emptySince = null;
    // It was about to be put away.
    if (!m.done && !m.broken) m.retryAt = null;
    m.away.delete(user);
    m.think.delete(user);
    if (m.cpu.delete(user)) this.show(m); else this.send(line, this.picture(m, user));
    return line;
  }

  leave(line: TableLine): void {
    if (line.gone) return;
    line.gone = true;
    this.lines -= 1;
    const m = line.match;
    line.match = null;
    if (!m) return;
    m.lines.delete(line);
    const now = this.o.now();
    if (m.row.players.includes(line.user) && ![...m.lines].some((l) => l.user === line.user)) m.away.set(line.user, now);
    if (m.lines.size === 0) m.emptySince = now;
  }

  private dismiss(line: TableLine, word: FromTable | null, code: number): TableLine {
    if (word) this.send(line, word);
    this.leave(line);
    line.wire.close(code, word?.t ?? 'again');
    return line;
  }

  message(line: TableLine, text: string): void {
    const now = this.o.now();
    line.tokens = Math.min(BURST, line.tokens + ((now - line.seen) / 1000) * this.timing.rate);
    line.seen = now;
    if (text === 'ping') return line.wire.send('pong');
    line.tokens -= 1;
    const m = line.match;
    if (!m || text.length > MAX_ACT_BYTES) return;
    let x: { t?: unknown; id?: unknown; a?: unknown } | null;
    try {
      x = JSON.parse(text) as typeof x;
    } catch {
      return;
    }
    if (x?.t === 'look') {
      m.askAt ??= Math.max(now, m.askedAt + LOOK_EVERY_MS);
      return;
    }
    if (x?.t === 'said') {
      if (line.tokens >= 0) for (const l of m.lines) if (l.user !== line.user) this.send(l, { t: 'said' });
      return;
    }
    if (x?.t !== 'act' || typeof x.id !== 'string' || !UUID.test(x.id)) return;
    const id = x.id;
    const answer = (e: string | null) => this.send(line, { t: 'ack', id, e });
    if (line.tokens < 0) return answer('rate_limited');
    const a = x.a as RefAction | null;
    if (!a || typeof a !== 'object' || Array.isArray(a) || typeof a.type !== 'string') return answer('invalid_action');
    // Being given back: the phone sends the move again, to whoever judges then.
    if (m.frozen) return;
    if (m.done) return answer('not_in_progress');
    const ids = (m.ids[line.user] ??= []);
    if (ids.includes(id)) return answer('duplicate');
    let e: string | null;
    try {
      e = this.run(m, { actor: line.user, action: a });
    } catch (err) {
      this.o.log?.('move', err, m.game);
      return answer('server_error');
    }
    if (e === null) {
      ids.push(id);
      if (ids.length > KEPT_IDS) ids.shift();
      this.o.save(m.session, this.saved(m));
    }
    answer(e);
  }

  // ------------------------------------------------------------------ the match
  private async open(room: string): Promise<Match | { at: string } | null> {
    const r = await this.o.bank.open(room);
    if (!r || 'at' in r) return r;
    const x = r.match;
    const engine = this.o.games(x.game);
    if (!engine) return null;
    const m = this.seat({
      session: x.session, room: x.room, game: x.game, version: x.version, members: x.members, ids: {}, done: false, last: { event: 'STATE_CHANGED', payload: {} },
      row: { players: x.players, active: x.active, phase: x.phase, round: x.round, deadline: x.deadline, state: x.state },
    }, engine, this.o.now());
    try {
      this.run(m, null);
    } catch (e) {
      this.o.log?.('open', e, m.game);
      m.broken = true;
      m.retryAt = this.o.now();
    }
    return m;
  }

  private saved(m: Match): SavedMatch {
    return { session: m.session, room: m.room, game: m.game, version: m.version, members: m.members, row: m.row, ids: m.ids, done: m.done, last: m.last };
  }

  /** One turn of the referee; null = accepted. */
  private run(m: Match, move: { actor: string; action: RefAction } | null): string | null {
    const out = referee(m.engine, m.row, move, { now: this.o.now(), rand: this.o.rand });
    const s = out.step;
    if (s) {
      if (s.phase !== m.row.phase || s.round !== m.row.round) m.think.clear();
      const { views, ...state } = s.state;
      m.views = views;
      m.row = { ...m.row, phase: s.phase, round: s.round, deadline: s.deadline, state };
      m.version += 1;
      m.last = { event: s.event, payload: s.payload };
      if (s.done) { m.done = true; m.retryAt = this.o.now(); }
      this.o.save(m.session, this.saved(m));
      this.show(m);
      this.speak(m);
    }
    return out.error;
  }

  /** Who still plays: in the room and not out of the match. */
  private playing(m: Match): string[] {
    const gone = m.row.state.gone;
    return gone?.length ? m.row.active.filter((p) => !gone.includes(p)) : m.row.active;
  }

  private speak(m: Match): void {
    if (m.engine.talk && this.o.talk) this.o.talk(m.room, m.session, m.done ? null : m.engine.talk(m.row.state.engine));
  }
  /** Says it again for every running match. */
  speakAgain(): void { for (const m of this.matches.values()) if (!m.done && !m.broken && m.row.state.engine !== undefined) this.speak(m); }

  private picture(m: Match, user: string): FromTable {
    return {
      t: 'pic', session: m.session, version: m.version, phase: m.row.phase, round: m.row.round, deadline: m.row.deadline, now: this.o.now(), active: this.playing(m), scores: m.row.state.scores ?? {},
      cpu: [...m.cpu], view: m.row.players.includes(user) ? m.views[user] : m.views._,
    };
  }

  private show(m: Match): void { for (const l of m.lines) this.send(l, this.picture(m, l.user)); }
  private send(line: TableLine, word: FromTable): void { if (!line.gone) line.wire.send(JSON.stringify(word)); }

  /** Asks the database who is still in the room; whoever left for good is out of the match. */
  private async ask(m: Match): Promise<void> {
    m.askAt = null;
    m.askedAt = this.o.now();
    let r: Awaited<ReturnType<TableBank['who']>>;
    try {
      r = await this.o.bank.who(m.session);
    } catch (e) {
      this.o.log?.('who', e);
      m.askAt = this.o.now() + LOOK_EVERY_MS * 2;
      return;
    }
    if (this.matches.get(m.room) !== m || m.frozen) return;
    if (!r.live) return this.end(m, { t: 'over' });
    m.members = r.members;
    if (m.done || r.active.length === m.row.active.length) return;
    m.row = { ...m.row, active: r.active };
    for (const p of m.row.players) if (!r.active.includes(p)) { m.cpu.delete(p); m.away.delete(p); m.think.delete(p); }
    try {
      this.run(m, null);
    } catch (e) {
      this.o.log?.('leave', e, m.game);
      m.broken = true;
      m.retryAt = this.o.now();
    }
  }

  private end(m: Match, word: FromTable | null): void {
    if (this.matches.delete(m.room)) this.load -= this.o.weight?.(m.game) ?? 1;
    this.o.save(m.session, null);
    for (const l of [...m.lines]) this.dismiss(l, word, word ? CLOSE_DONE : CLOSE_AGAIN);
  }

  /** Gives a match to the database. True when it is out of our hands. */
  private put(m: Match, mode: PutMode): Promise<boolean> {
    m.frozen ??= this.give(m, mode);
    return m.frozen;
  }

  private async give(m: Match, mode: PutMode): Promise<boolean> {
    m.retryAt = null;
    const { state, phase, round, deadline } = m.row;
    const step: CommittedStep = {
      state: { settings: state.settings ?? {}, engine: state.engine, gone: state.gone ?? [], scores: state.scores ?? {}, ...('winners' in state ? { winners: (state as { winners: string[] }).winners } : {}), views: m.views },
      phase, round, deadline, done: mode === 'end', event: m.last.event, payload: m.last.payload,
    };
    // Whoever is not back when the match ends has left it: the computer's moves win nothing for them (docs/ANTI-CHEAT.md).
    const absent = [...new Set([...(state.absent ?? []), ...m.cpu])];
    if (mode === 'end' && absent.length > 0) step.state.absent = absent;
    const present = m.row.players.filter((p) => !m.away.has(p));
    let ours: boolean;
    try {
      ours = await this.o.bank.put(m.session, mode, m.version, step, present);
    } catch (e) {
      this.o.log?.(`put ${mode}`, e);
      m.frozen = null;
      // The referee function asks again by itself.
      if (mode === 'back' && !m.broken) return false;
      m.retryAt = this.o.now() + RETRY_MS[Math.min(m.tries, RETRY_MS.length - 1)]!;
      m.tries += 1;
      return false;
    }
    // Put away and somebody came back meanwhile: they open it again.
    this.end(m, mode === 'end' || !ours ? { t: 'over' } : mode === 'back' ? { t: 'back' } : null);
    return true;
  }

  /** The referee function wants the match (an app without this line plays along). False: not here, or not now. */
  async giveBack(session: string): Promise<boolean> {
    const m = [...this.matches.values()].find((x) => x.session === session);
    if (!m) return false;
    return this.put(m, m.done ? 'end' : 'back');
  }

  /** Puts away every match without a line, at once. */
  async empty(): Promise<void> {
    await Promise.all([...this.matches.values()].filter((m) => m.lines.size === 0).map((m) => this.put(m, m.done ? 'end' : m.broken ? 'back' : 'free')));
  }

  // ------------------------------------------------------------------ time
  /** Does everything whose time has come. Call it at `next()`. */
  tick(): void {
    const now = this.o.now();
    for (const m of [...this.matches.values()]) {
      if (m.frozen) continue;
      if (m.retryAt !== null) {
        if (m.retryAt <= now) void this.put(m, m.done ? 'end' : m.broken ? 'back' : 'free');
        if (m.frozen || m.done || m.broken) continue;
      }
      if (m.emptySince !== null && m.retryAt === null && now - m.emptySince >= this.timing.emptyMs) { void this.put(m, 'free'); continue; }
      if (m.askAt !== null && m.askAt <= now) void this.ask(m);
      let took = false;
      for (const [p, since] of m.away) {
        if (m.cpu.has(p) || now - since < this.timing.graceMs || !m.row.active.includes(p) || !m.engine.bot) continue;
        m.cpu.add(p);
        took = true;
      }
      // Perhaps they did not lose the line but left the room.
      if (took) { this.show(m); void this.ask(m); }
      try {
        const lost = this.lost(m);
        if (lost && now >= m.away.get(lost)! + this.timing.outMs) {
          m.cpu.delete(lost);
          m.row = { ...m.row, active: m.row.active.filter((p) => p !== lost) };
          this.run(m, null);
          if (m.done) continue;
        }
        if (m.row.deadline !== null && m.row.deadline <= now) this.run(m, null);
        if (!m.done) this.computers(m, now);
      } catch (e) {
        this.o.log?.('time', e, m.game);
        m.broken = true;
        m.retryAt = now;
      }
    }
  }

  /** A match of two: the one who is gone while the other one sits there. */
  private lost(m: Match): string | null {
    if (m.away.size === 0 || m.done) return null;
    const two = this.playing(m);
    const gone = two.filter((p) => m.away.has(p));
    return two.length === 2 && gone.length === 1 ? gone[0]! : null;
  }

  private computers(m: Match, now: number): void {
    for (const p of m.cpu) {
      const due = m.think.get(p);
      if (due !== undefined && due > now) continue;
      const view = m.views[p];
      const action = m.engine.bot!(view, p, 'medium', this.o.rand);
      if (!action) { m.think.set(p, now + 1500); continue; }
      if (due === undefined) { m.think.set(p, now + (m.engine.think?.(view, p, 'medium', this.o.rand) ?? 900 + this.o.rand() * 800) * this.timing.pace); continue; }
      m.think.delete(p);
      // A refused move (too early) is thought over again; the clock of the phase stays the last word.
      if (this.run(m, { actor: p, action }) !== null) m.think.set(p, now + 1000);
      if (m.done) return;
    }
  }

  /** When `tick()` has something to do again, ms since the epoch; null = nothing is going on. */
  next(): number | null {
    let at: number | null = null;
    const by = (t: number | null) => { if (t !== null && (at === null || t < at)) at = t; };
    for (const m of this.matches.values()) {
      if (m.frozen) continue;
      by(m.retryAt);
      if (m.done || m.broken) continue;
      by(m.row.deadline);
      by(m.askAt);
      if (m.emptySince !== null && m.retryAt === null) by(m.emptySince + this.timing.emptyMs);
      if (m.engine.bot) for (const [p, since] of m.away) if (!m.cpu.has(p) && m.row.active.includes(p)) by(since + this.timing.graceMs);
      for (const p of m.cpu) by(m.think.get(p) ?? 0);
      const lost = this.lost(m);
      if (lost) by(m.away.get(lost)! + this.timing.outMs);
    }
    return at;
  }
}
