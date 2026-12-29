import { makeConfig } from '../../engine/config.ts';
import { seededRng } from '../../engine/tiles.ts';
import type { Seat } from '../../engine/types.ts';
import type { Conn, Env, Identity, Persistence, Timer } from '../manager.ts';
import { RoomManager } from '../manager.ts';
import type { FinishedGame, MoveRecord, RoomSnapshot, Timing } from '../manager.ts';
import type { ClientMsg, ServerMsg, StateMsg } from '../protocol.ts';

export class Clock {
  t = 1_000_000;
  private queue: { at: number; seq: number; fn: () => void; dead: boolean }[] = [];
  private seq = 0;
  now = (): number => this.t;
  after = (ms: number, fn: () => void): Timer => {
    const item = { at: this.t + ms, seq: this.seq++, fn, dead: false };
    this.queue.push(item);
    return { cancel: () => { item.dead = true; } };
  };
  /** Moves time forward, running every timer that falls due, in order. */
  advance(ms: number): void {
    const end = this.t + ms;
    for (;;) {
      this.queue = this.queue.filter((q) => !q.dead);
      this.queue.sort((a, b) => a.at - b.at || a.seq - b.seq);
      const next = this.queue[0];
      if (!next || next.at > end) break;
      this.queue.shift();
      this.t = next.at;
      next.fn();
    }
    this.t = end;
  }
  pending(): number { return this.queue.filter((q) => !q.dead).length; }
}

let ids = 0;
export function makeEnv(clock: Clock, seed = 1): Env {
  const rng = seededRng(seed);
  return { now: clock.now, after: clock.after, rng, newId: () => `room-${++ids}`, newCode: () => { let s = ''; const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; for (let i = 0; i < 5; i++) s += a[Math.floor(rng() * a.length)]; return s; } };
}

export class FakeConn implements Conn {
  readonly id: string;
  inbox: ServerMsg[] = [];
  closed = false;
  constructor(id: string) { this.id = id; }
  send(m: ServerMsg): void { this.inbox.push(JSON.parse(JSON.stringify(m)) as ServerMsg); }
  close(): void { this.closed = true; }
  states(): StateMsg[] { return this.inbox.filter((m): m is StateMsg => m.t === 'state'); }
  lastState(): StateMsg | null { const s = this.states(); return s.length ? (s[s.length - 1] as StateMsg) : null; }
  errors(): string[] { return this.inbox.flatMap((m) => (m.t === 'err' ? [m.code] : [])); }
  clear(): void { this.inbox = []; }
}

export class MemoryStore implements Persistence {
  rooms = new Map<string, RoomSnapshot>();
  moves: MoveRecord[] = [];
  finished: FinishedGame[] = [];
  saveRoom(s: RoomSnapshot): void { this.rooms.set(s.id, JSON.parse(JSON.stringify(s)) as RoomSnapshot); }
  deleteRoom(id: string): void { this.rooms.delete(id); }
  move(r: MoveRecord): void { this.moves.push(r); }
  gameFinished(r: FinishedGame): void { this.finished.push(r); }
}

export const FAST: Partial<Timing> = { turnMs: 20_000, graceOfflineMs: 10_000, graceAwayMs: 60_000, lobbyGraceMs: 5_000, handPauseMs: 3_000, startCountdownMs: 1_000, emptyRoomMs: 30_000, finishedLingerMs: 20_000, botThinkMs: () => 500 };

export interface Table {
  clock: Clock;
  mgr: RoomManager;
  store: MemoryStore;
  conns: FakeConn[];
  ids: Identity[];
  code: string;
}

export function identity(i: number): Identity { return { userId: `user-${i}`, name: `Player ${i}`, avatar: null }; }

/** Four independent players join one public table through quick match; the table starts by itself. */
export function fourPlayers(game = makeConfig('classic'), timing: Partial<Timing> = FAST, seed = 7): Table {
  const clock = new Clock();
  const store = new MemoryStore();
  const mgr = new RoomManager(makeEnv(clock, seed), timing, store);
  const conns: FakeConn[] = [];
  const ids: Identity[] = [];
  for (let i = 0; i < 4; i++) {
    const c = new FakeConn(`c${i}`);
    const id = identity(i);
    mgr.attach(c, id);
    mgr.receive(c, { t: 'quick', game });
    conns.push(c); ids.push(id);
  }
  clock.advance((timing.startCountdownMs ?? 1000) + 10);
  const code = (conns[0] as FakeConn).lastState()?.room.code ?? '';
  return { clock, mgr, store, conns, ids, code };
}

/** Which connection is seated where (quick match fills seats in join order). */
export function seatOf(t: Table, i: number): Seat { return ((t.conns[i] as FakeConn).lastState()?.room.you ?? 0) as Seat; }
export function send(t: Table, i: number, m: ClientMsg): void { t.mgr.receive(t.conns[i] as FakeConn, m); }
export function connectAgain(t: Table, i: number, tag: string): FakeConn {
  const c = new FakeConn(`${tag}${i}`);
  t.conns[i] = c;
  t.mgr.attach(c, t.ids[i] as Identity);
  return c;
}
