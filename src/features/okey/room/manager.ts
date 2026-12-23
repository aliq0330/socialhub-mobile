import { arrangeAuto, arrangePairs, arrangeStraight, countPairs, countStraight, isRackOf, rackOf } from '../engine/assist.ts';
import type { Rack } from '../engine/assist.ts';
import type { BotLevel } from '../engine/bots.ts';
import { BOT_NAMES, botAction, thinkTime } from '../engine/bots.ts';
import { comboKey } from '../engine/config.ts';
import { applyAction, gameWinners, newGame, safeMove, startNextHand } from '../engine/game.ts';
import type { Rng, TileId } from '../engine/tiles.ts';
import type { Action, GameConfig, GameState, HandSummary, PublicEvent, Seat } from '../engine/types.ts';
import { TURN_MS } from '../engine/types.ts';
import { viewFor } from '../engine/view.ts';
import type { AssistKind, ClientMsg, Controller, Presence, RoomFilter, RoomInfo, RoomListEntry, RoomSettings, RoomStatus, SeatInfo, ServerErr, ServerMsg } from './protocol.ts';
import { MAX_CHAT_CHARS } from './protocol.ts';

/**
 * Rooms, seats, matchmaking, clocks, reconnection and computer-player takeover. Pure TypeScript with injected time, timers and
 * randomness, so the same code is driven by the WebSocket server in production and by a fake clock in the tests. The game rules
 * live in `engine/`; this file only decides WHO may move WHEN, and applies every move through `applyAction`.
 *
 * Seat model (spec 18): a seat is an identity (`userId`, name, avatar) plus a `controller` ('human' or 'bot'). When a person drops
 * out, times out repeatedly or leaves, ONLY the controller changes: the seat, the tiles, the turn and the team stay. Whoever plays
 * the seat uses the same `applyAction` and the same `PlayerView` (a bot sees only its own seat's tiles). A bot move is planned for a
 * given (game version, seat epoch); when the person comes back the epoch changes, so a move planned earlier is dropped, and moves
 * from the person are refused while a bot controls the seat. The server is single-threaded, so a hand-over is atomic.
 */
export interface Timer { cancel(): void }
export interface Env {
  now(): number;
  after(ms: number, fn: () => void): Timer;
  rng: Rng;
  newId(): string;
  newCode(): string;
}
export interface Conn { readonly id: string; send(m: ServerMsg): void; close(): void }
export interface Identity { userId: string; name: string; avatar: string | null }

export interface Timing {
  turnMs: number;
  /** A dropped connection may come back within this time before a bot takes the seat. */
  graceOfflineMs: number;
  /** The app in the background (the phone says "away") gets longer. */
  graceAwayMs: number;
  /** In the lobby a dropped player loses the seat after this. */
  lobbyGraceMs: number;
  /** Turns missed in a row before a bot takes over. */
  maxTimeouts: number;
  handPauseMs: number;
  startCountdownMs: number;
  /** A running table nobody is connected to is closed after this. */
  emptyRoomMs: number;
  finishedLingerMs: number;
  takeoverLevel: BotLevel;
  /** null = think times from the bot module. */
  botThinkMs: ((level: BotLevel, rng: Rng) => number) | null;
}
export const DEFAULT_TIMING: Timing = {
  turnMs: TURN_MS, graceOfflineMs: 30_000, graceAwayMs: 90_000, lobbyGraceMs: 20_000, maxTimeouts: 2, handPauseMs: 9_000,
  startCountdownMs: 3_000, emptyRoomMs: 120_000, finishedLingerMs: 90_000, takeoverLevel: 'medium', botThinkMs: null,
};

interface TurnClock { handNo: number; turnNo: number; seat: Seat; endsAt: number; reset: boolean }

export interface SeatSnapshot { userId: string | null; name: string; avatar: string | null; isBot: boolean; botLevel: BotLevel | null; controller: Controller; occupied: boolean; rack: Rack | null }
export interface RoomSnapshot { id: string; code: string; settings: RoomSettings; status: RoomStatus; hostSeat: Seat | null; seats: SeatSnapshot[]; game: GameState | null; startedAt: number | null; createdAt: number }
export interface MoveRecord { roomId: string; handNo: number; version: number; seat: Seat; actor: 'human' | 'bot' | 'timeout'; action: Action; at: number }
export interface FinishedGame {
  roomId: string; settings: RoomSettings; comboKey: string; startedAt: number; endedAt: number; complete: boolean;
  /** `absent`: a computer was playing this person's seat when the game ended (they left and did not come back). */
  seats: { seat: Seat; userId: string | null; name: string; isBot: boolean; botLevel: BotLevel | null; tookOver: boolean; absent: boolean }[];
  scores: number[]; winners: Seat[]; hands: Omit<HandSummary, 'hands'>[];
}
export interface Persistence {
  saveRoom(s: RoomSnapshot): void;
  deleteRoom(id: string): void;
  move(r: MoveRecord): void;
  gameFinished(r: FinishedGame): void;
}

export type ChipRefusal = 'chips_short' | 'chips_level' | 'chips_table';
/** Where the chips are (Supabase in production). The table never keeps a balance: it asks, takes all four entries at the start, and the recorded result pays them out. */
export interface Bank {
  /** May this person sit at a table with this entry? null = yes. Throws when the bank cannot be reached. */
  refusal(userId: string, stake: number): Promise<ChipRefusal | null>;
  /** All four entries, or none (and who is short). Throws when nobody knows whether they were taken. */
  hold(gameId: string, players: string[], stake: number): Promise<{ ok: true } | { ok: false; short: string[] }>;
  /** Everybody gets the entry back; nothing when none was taken. */
  refund(gameId: string): void;
}

interface SeatState {
  seat: Seat;
  userId: string | null;
  name: string;
  avatar: string | null;
  isBot: boolean;
  botLevel: BotLevel | null;
  controller: Controller;
  occupied: boolean;
  conn: Conn | null;
  presence: Presence;
  lastSeen: number;
  offlineSince: number | null;
  /** Bumped on every change of controller; a planned bot move carries the value it was planned under. */
  epoch: number;
  timeouts: number;
  tookOver: boolean;
  rack: Rack | null;
  aids: string[];
  graceTimer: Timer | null;
  lastChat: number;
}

interface Room {
  id: string;
  code: string;
  settings: RoomSettings;
  status: RoomStatus;
  hostSeat: Seat | null;
  seats: SeatState[];
  game: GameState | null;
  startedAt: number | null;
  createdAt: number;
  turnEndsAt: number;
  /** The clock of the person to move: one minute per turn, and a fresh minute once they have opened. */
  clock: TurnClock | null;
  turnTimer: Timer | null;
  botTimer: Timer | null;
  phaseTimer: Timer | null;
  closeTimer: Timer | null;
  idleSince: number | null;
  /** The entries are being taken: the game starts when the bank answers. */
  holding: boolean;
}

interface ConnState { conn: Conn; identity: Identity; roomId: string | null; seat: Seat | null; tokens: number; refilled: number; /** The bank is being asked whether I may sit down. */ asking: boolean }

const RATE_PER_SEC = 25;
const RATE_BURST = 40;

export class RoomManager {
  private rooms = new Map<string, Room>();
  private byCode = new Map<string, string>();
  private userRoom = new Map<string, string>();
  private conns = new Map<string, ConnState>();
  private userConn = new Map<string, string>();
  readonly env: Env;
  readonly timing: Timing;
  private store: Persistence | null;
  private bank: Bank | null;

  constructor(env: Env, timing: Partial<Timing> = {}, store: Persistence | null = null, bank: Bank | null = null) {
    this.env = env;
    this.timing = { ...DEFAULT_TIMING, ...timing };
    this.store = store;
    this.bank = bank;
  }

  // ---------- connections ----------

  /** A verified player connects. Their open table (if any) is bound to this connection and a stale device is removed. */
  attach(conn: Conn, identity: Identity): void {
    const oldId = this.userConn.get(identity.userId);
    if (oldId && oldId !== conn.id) {
      const old = this.conns.get(oldId);
      if (old) { old.conn.send({ t: 'closed', reason: 'replaced' }); this.drop(old, true); }
    }
    const cs: ConnState = { conn, identity, roomId: null, seat: null, tokens: RATE_BURST, refilled: this.env.now(), asking: false };
    this.conns.set(conn.id, cs);
    this.userConn.set(identity.userId, conn.id);
    const roomId = this.userRoom.get(identity.userId);
    const room = roomId ? this.rooms.get(roomId) : undefined;
    const seat = room ? room.seats.find((s) => s.userId === identity.userId && s.occupied && !s.isBot) : undefined;
    if (room && seat) {
      this.bind(room, seat, cs);
      conn.send({ t: 'welcome', v: 1, userId: identity.userId, name: identity.name, now: this.env.now(), resume: this.info(room, seat.seat), chips: this.bank !== null });
      this.afterChange(room, []);
    } else {
      conn.send({ t: 'welcome', v: 1, userId: identity.userId, name: identity.name, now: this.env.now(), resume: null, chips: this.bank !== null });
    }
  }

  /** The socket closed. A table seat is kept for the grace time; a lobby seat is freed after a shorter one. */
  detach(conn: Conn): void {
    const cs = this.conns.get(conn.id);
    if (cs) this.drop(cs, false);
  }

  private drop(cs: ConnState, replaced: boolean): void {
    this.conns.delete(cs.conn.id);
    if (this.userConn.get(cs.identity.userId) === cs.conn.id) this.userConn.delete(cs.identity.userId);
    if (replaced) { try { cs.conn.close(); } catch { /* already closed */ } }
    const room = cs.roomId ? this.rooms.get(cs.roomId) : undefined;
    const seat = room && cs.seat !== null ? (room.seats[cs.seat] as SeatState) : undefined;
    if (!room || !seat || seat.conn !== cs.conn) return;
    this.markOffline(room, seat);
  }

  private markOffline(room: Room, seat: SeatState): void {
    const wasAway = seat.presence === 'away';
    seat.conn = null;
    seat.presence = 'offline';
    seat.offlineSince = this.env.now();
    seat.graceTimer?.cancel();
    if (room.status === 'playing') {
      const grace = wasAway ? this.timing.graceAwayMs : this.timing.graceOfflineMs;
      const since = seat.offlineSince;
      seat.graceTimer = this.env.after(grace, () => {
        if (seat.presence === 'offline' && seat.offlineSince === since) this.takeover(room, seat, 'disconnected');
      });
    } else if (room.status === 'lobby') {
      seat.graceTimer = this.env.after(this.timing.lobbyGraceMs, () => { if (seat.presence === 'offline') this.freeSeat(room, seat); });
    }
    this.afterChange(room, []);
    this.checkEmpty(room);
  }

  private bind(room: Room, seat: SeatState, cs: ConnState): void {
    if (seat.conn && seat.conn !== cs.conn) {
      const oldCs = this.conns.get(seat.conn.id);
      seat.conn.send({ t: 'closed', reason: 'replaced' });
      if (oldCs) { oldCs.roomId = null; oldCs.seat = null; }
    }
    seat.graceTimer?.cancel();
    seat.graceTimer = null;
    seat.conn = cs.conn;
    seat.presence = 'online';
    seat.offlineSince = null;
    seat.lastSeen = this.env.now();
    cs.roomId = room.id;
    cs.seat = seat.seat;
    room.idleSince = null;
    if (room.status === 'playing' && seat.controller === 'bot' && !seat.isBot) this.reclaim(room, seat);
  }

  // ---------- messages ----------

  receive(conn: Conn, msg: ClientMsg): void {
    const cs = this.conns.get(conn.id);
    if (!cs) return;
    const now = this.env.now();
    cs.tokens = Math.min(RATE_BURST, cs.tokens + ((now - cs.refilled) / 1000) * RATE_PER_SEC);
    cs.refilled = now;
    if (cs.tokens < 1) { conn.send({ t: 'err', code: 'rate_limited' }); return; }
    cs.tokens -= 1;
    const err = (code: ServerErr, aid?: string) => conn.send(aid ? { t: 'err', code, aid } : { t: 'err', code });
    switch (msg.t) {
      case 'ping': conn.send({ t: 'pong', at: msg.at, now }); return;
      case 'rooms': conn.send({ t: 'rooms', rooms: this.list(msg.filter) }); return;
      case 'resume': {
        const room = cs.roomId ? this.rooms.get(cs.roomId) : undefined;
        if (room && cs.seat !== null) { this.sendState(room, room.seats[cs.seat] as SeatState, []); } else err('no_room');
        return;
      }
      case 'create': return this.create(cs, msg.settings, err);
      case 'quick': return this.quick(cs, msg.game, msg.stake ?? 0, err);
      case 'join': return this.join(cs, msg.code, err);
      default: break;
    }
    const room = cs.roomId ? this.rooms.get(cs.roomId) : undefined;
    const seat = room && cs.seat !== null ? (room.seats[cs.seat] as SeatState) : undefined;
    if (!room || !seat || seat.conn !== conn) { err(msg.t === 'move' ? 'not_in_room' : 'not_in_room', msg.t === 'move' ? msg.aid : undefined); return; }
    seat.lastSeen = now;
    switch (msg.t) {
      case 'sit': return this.sit(room, seat, msg.seat, err);
      case 'start': return this.startByHost(room, seat, err);
      case 'leave': return this.leave(room, seat, cs);
      case 'kick': return this.kick(room, seat, msg.seat, err);
      case 'move': return this.move(room, seat, msg.aid, msg.action, 'human', err);
      case 'rack': {
        const hand = room.game ? (room.game.hand.hands[seat.seat] as TileId[]) : [];
        if (!room.game || !isRackOf(msg.slots, hand)) { err('bad_rack'); return; }
        seat.rack = msg.slots.slice();
        return;
      }
      case 'assist': return this.assist(room, seat, msg.kind, err);
      case 'say': {
        if (msg.text.length > MAX_CHAT_CHARS) { err('text_too_long'); return; }
        if (now - seat.lastChat < 700) { err('rate_limited'); return; }
        seat.lastChat = now;
        this.broadcast(room, { t: 'chat', seat: seat.seat, userId: seat.userId, text: msg.text });
        return;
      }
      case 'emote': this.broadcast(room, { t: 'emote', seat: seat.seat, id: msg.id }); return;
      case 'presence': return this.setPresence(room, seat, msg.presence);
      case 'next': {
        if (room.game && room.game.status === 'handOver') this.nextHand(room);
        return;
      }
      default: return;
    }
  }

  // ---------- rooms ----------

  private newSeat(seat: Seat): SeatState {
    return { seat, userId: null, name: '', avatar: null, isBot: false, botLevel: null, controller: 'human', occupied: false, conn: null, presence: 'offline', lastSeen: 0, offlineSince: null, epoch: 0, timeouts: 0, tookOver: false, rack: null, aids: [], graceTimer: null, lastChat: 0 };
  }

  private makeRoom(settings: RoomSettings): Room {
    const room: Room = {
      id: this.env.newId(), code: this.uniqueCode(), settings, status: 'lobby', hostSeat: null, seats: ([0, 1, 2, 3] as Seat[]).map((s) => this.newSeat(s)), game: null,
      startedAt: null, createdAt: this.env.now(), turnEndsAt: 0, clock: null, turnTimer: null, botTimer: null, phaseTimer: null, closeTimer: null, idleSince: null, holding: false,
    };
    this.rooms.set(room.id, room);
    this.byCode.set(room.code, room.id);
    return room;
  }

  private uniqueCode(): string {
    for (let i = 0; i < 50; i++) { const c = this.env.newCode(); if (!this.byCode.has(c)) return c; }
    return this.env.newCode();
  }

  private seatUser(room: Room, cs: ConnState, seatNo: Seat): void {
    const s = room.seats[seatNo] as SeatState;
    s.userId = cs.identity.userId; s.name = cs.identity.name; s.avatar = cs.identity.avatar; s.isBot = false; s.botLevel = null;
    s.controller = 'human'; s.occupied = true; s.timeouts = 0; s.tookOver = false; s.rack = null;
    this.userRoom.set(cs.identity.userId, room.id);
    if (room.hostSeat === null) room.hostSeat = seatNo;
    this.bind(room, s, cs);
  }

  private create(cs: ConnState, settings: RoomSettings, err: (c: ServerErr) => void): void {
    if (this.userRoom.has(cs.identity.userId)) { err('busy'); return; }
    this.allowed(cs, settings.stake ?? 0, err, () => {
      if (this.userRoom.has(cs.identity.userId)) { err('busy'); return; }
      const room = this.makeRoom(settings);
      this.seatUser(room, cs, 0);
      this.afterChange(room, []);
    });
  }

  /** Runs `then` for somebody who may sit at a table with this entry: at once for a friendly table, after the bank has answered for a chip table. */
  private allowed(cs: ConnState, stake: number, err: (c: ServerErr) => void, then: () => void): void {
    if (stake <= 0) { then(); return; }
    if (!this.bank) { err('chips_off'); return; }
    if (cs.asking) return;
    cs.asking = true;
    void this.bank.refusal(cs.identity.userId, stake).catch((): ServerErr => 'chips_off').then((why) => {
      cs.asking = false;
      if (this.conns.get(cs.conn.id) !== cs) return; // gone meanwhile
      if (why) err(why); else then();
    });
  }

  private quick(cs: ConnState, game: GameConfig, stake: number, err: (c: ServerErr) => void): void {
    if (this.userRoom.has(cs.identity.userId)) { err('busy'); return; }
    this.allowed(cs, stake, err, () => this.quickSeat(cs, game, stake, err));
  }

  private quickSeat(cs: ConnState, game: GameConfig, stake: number, err: (c: ServerErr) => void): void {
    if (this.userRoom.has(cs.identity.userId)) { err('busy'); return; }
    const key = comboKey(game);
    let best: Room | null = null;
    for (const r of this.rooms.values()) {
      if (r.status !== 'lobby' || r.settings.visibility !== 'public' || r.settings.botFill !== null || (r.settings.stake ?? 0) !== stake || r.holding || comboKey(r.settings.game) !== key || r.settings.game.hands !== game.hands) continue;
      const free = r.seats.filter((s) => !s.occupied).length;
      if (free === 0) continue;
      if (!best || free < best.seats.filter((s) => !s.occupied).length) best = r;
    }
    const room = best ?? this.makeRoom(stake > 0 ? { game, visibility: 'public', botFill: null, stake } : { game, visibility: 'public', botFill: null });
    this.seatUser(room, cs, this.firstFree(room, null) as Seat);
    this.afterChange(room, []);
    this.maybeAutoStart(room);
  }

  private join(cs: ConnState, code: string, err: (c: ServerErr) => void): void {
    const room = this.rooms.get(this.byCode.get(code) ?? '');
    if (!room) { err('no_room'); return; }
    const mine = this.userRoom.get(cs.identity.userId);
    if (mine && mine !== room.id) { err('busy'); return; }
    if (mine === room.id) { const s = room.seats.find((x) => x.userId === cs.identity.userId); if (s) { this.bind(room, s, cs); this.afterChange(room, []); return; } }
    if (room.status !== 'lobby') { err('room_started'); return; }
    if (this.firstFree(room, null) === null) { err('room_full'); return; }
    this.allowed(cs, room.settings.stake ?? 0, err, () => {
      if (this.rooms.get(room.id) !== room) { err('no_room'); return; }
      if (this.userRoom.has(cs.identity.userId)) { err('busy'); return; }
      if (room.status !== 'lobby') { err('room_started'); return; }
      const free = this.firstFree(room, null);
      if (free === null) { err('room_full'); return; }
      this.seatUser(room, cs, free);
      this.afterChange(room, []);
      this.maybeAutoStart(room);
    });
  }

  private firstFree(room: Room, prefer: Seat | null): Seat | null {
    if (prefer !== null && !(room.seats[prefer] as SeatState).occupied) return prefer;
    const s = room.seats.find((x) => !x.occupied);
    return s ? s.seat : null;
  }

  private sit(room: Room, seat: SeatState, to: Seat, err: (c: ServerErr) => void): void {
    if (room.status !== 'lobby') { err('room_started'); return; }
    const target = room.seats[to] as SeatState;
    if (target.occupied && target !== seat) { err('seat_taken'); return; }
    if (target === seat) return;
    Object.assign(target, { userId: seat.userId, name: seat.name, avatar: seat.avatar, isBot: false, botLevel: null, controller: 'human', occupied: true, conn: seat.conn, presence: seat.presence, lastSeen: seat.lastSeen, offlineSince: null, timeouts: 0, tookOver: false, rack: null });
    const cs = seat.conn ? this.conns.get(seat.conn.id) : undefined;
    if (cs) cs.seat = to;
    if (room.hostSeat === seat.seat) room.hostSeat = to;
    this.clearSeat(seat);
    this.afterChange(room, []);
  }

  private clearSeat(s: SeatState): void {
    s.graceTimer?.cancel();
    Object.assign(s, this.newSeat(s.seat));
  }

  private freeSeat(room: Room, seat: SeatState): void {
    if (room.status !== 'lobby') return;
    if (seat.userId) this.userRoom.delete(seat.userId);
    const wasHost = room.hostSeat === seat.seat;
    this.clearSeat(seat);
    if (wasHost) { const next = room.seats.find((s) => s.occupied && !s.isBot); room.hostSeat = next ? next.seat : null; }
    if (!room.seats.some((s) => s.occupied)) { this.closeRoom(room, 'room_closed'); return; }
    this.cancelAutoStart(room);
    this.afterChange(room, []);
  }

  private startByHost(room: Room, seat: SeatState, err: (c: ServerErr) => void): void {
    if (room.hostSeat !== seat.seat) { err('not_host'); return; }
    if (room.status !== 'lobby') { err('room_started'); return; }
    if (!room.holding && !this.startGame(room)) err('cannot_start');
  }

  private maybeAutoStart(room: Room): void {
    if (room.status !== 'lobby' || room.seats.some((s) => !s.occupied) || room.phaseTimer || room.holding) return;
    room.phaseTimer = this.env.after(this.timing.startCountdownMs, () => { room.phaseTimer = null; if (room.status === 'lobby') this.startGame(room); });
  }

  private cancelAutoStart(room: Room): void { room.phaseTimer?.cancel(); room.phaseTimer = null; }

  /** Starts the game: empty seats become computer players when the table allows it, otherwise all four seats must be people. A chip table first takes the four entries. */
  startGame(room: Room): boolean {
    if (room.status !== 'lobby' || room.holding) return false;
    if ((room.settings.stake ?? 0) > 0) return this.holdAndStart(room);
    return this.deal(room);
  }

  private holdAndStart(room: Room): boolean {
    const players = room.seats.filter((s) => s.occupied && !s.isBot && s.userId !== null).map((s) => s.userId as string);
    const bank = this.bank;
    if (!bank || players.length !== 4) return false;
    const stake = room.settings.stake ?? 0;
    this.cancelAutoStart(room);
    room.holding = true;
    void bank.hold(room.id, players, stake).catch(() => null).then((r) => {
      room.holding = false;
      const here = this.rooms.get(room.id) === room && room.status === 'lobby';
      const same = here && players.every((p) => room.seats.some((s) => s.userId === p));
      if (r?.ok && same) { this.deal(room); return; }
      if (r && !r.ok && r.short.length > 0) {
        // Nothing was taken. Who cannot pay gives the seat back; the others go on waiting.
        if (here) for (const s of room.seats) if (s.userId && r.short.includes(s.userId)) this.unseat(room, s, 'chips_short');
        return;
      }
      // The entries were taken and somebody has gone meanwhile, or nobody knows: give everything back and close the table (its number is used up).
      bank.refund(room.id);
      if (!here) return;
      for (const s of room.seats) s.conn?.send({ t: 'err', code: 'chips_off' });
      this.closeRoom(room, 'room_closed');
    });
    return true;
  }

  /** Takes a person from a waiting table. */
  private unseat(room: Room, s: SeatState, why?: ServerErr): void {
    if (s.conn) {
      const cs = this.conns.get(s.conn.id);
      if (cs) { cs.roomId = null; cs.seat = null; }
      if (why) s.conn.send({ t: 'err', code: why });
      s.conn.send({ t: 'closed', reason: 'kicked' });
    }
    s.conn = null;
    this.freeSeat(room, s);
  }

  private deal(room: Room): boolean {
    const empty = room.seats.filter((s) => !s.occupied);
    if (empty.length > 0 && room.settings.botFill === null) return false;
    if (!room.seats.some((s) => s.occupied && !s.isBot)) return false;
    const level = room.settings.botFill;
    const used = new Set(room.seats.map((s) => s.name));
    for (const s of empty) {
      const name = BOT_NAMES.find((n) => !used.has(n)) ?? `Bot ${s.seat + 1}`;
      used.add(name);
      Object.assign(s, { userId: null, name, avatar: null, isBot: true, botLevel: level ?? 'medium', controller: 'bot', occupied: true, presence: 'online', epoch: 1 });
    }
    this.cancelAutoStart(room);
    room.game = newGame(room.settings.game, this.env.rng, 0);
    room.status = 'playing';
    room.startedAt = this.env.now();
    this.afterChange(room, [{ e: 'handStart', handNo: 1 }]);
    return true;
  }

  private leave(room: Room, seat: SeatState, cs: ConnState): void {
    const conn = seat.conn;
    cs.roomId = null; cs.seat = null;
    if (room.status === 'lobby') { seat.conn = null; if (conn) conn.send({ t: 'closed', reason: 'kicked' }); this.freeSeat(room, seat); return; }
    // a running game: the person's seat is kept for them, a bot plays it at once
    seat.conn = null;
    seat.presence = 'offline';
    seat.offlineSince = this.env.now();
    if (room.status === 'playing') this.takeover(room, seat, 'left');
    this.afterChange(room, []);
    this.checkEmpty(room);
  }

  private kick(room: Room, seat: SeatState, target: Seat, err: (c: ServerErr) => void): void {
    if (room.hostSeat !== seat.seat) { err('not_host'); return; }
    if (room.status !== 'lobby') { err('room_started'); return; }
    const t = room.seats[target] as SeatState;
    if (!t.occupied || t === seat) { err('bad_message'); return; }
    this.unseat(room, t);
  }

  private setPresence(room: Room, seat: SeatState, p: 'online' | 'away'): void {
    if (seat.presence === 'offline') return;
    seat.presence = p;
    seat.graceTimer?.cancel(); seat.graceTimer = null;
    this.afterChange(room, []);
  }

  // ---------- control hand-over ----------

  private takeover(room: Room, seat: SeatState, _why: 'disconnected' | 'left' | 'timeouts'): void {
    if (room.status !== 'playing' || seat.isBot || seat.controller === 'bot') return;
    seat.controller = 'bot';
    seat.tookOver = true;
    seat.botLevel = seat.botLevel ?? this.timing.takeoverLevel;
    seat.epoch += 1;
    this.afterChange(room, []);
  }

  /** The person is back: the bot stops (anything it planned is dropped by the epoch check) and the person continues from the state the bot left. */
  private reclaim(room: Room, seat: SeatState): void {
    seat.controller = 'human';
    seat.epoch += 1;
    seat.timeouts = 0;
  }

  // ---------- moves ----------

  private move(room: Room, seat: SeatState, aid: string, action: Action, actor: 'human' | 'bot' | 'timeout', err: (c: ServerErr, aid?: string) => void): void {
    const game = room.game;
    if (room.status !== 'playing' || !game) { err('game_over', aid); return; }
    if (actor === 'human') {
      if (seat.controller !== 'human') { err('not_controller', aid); return; }
      if (seat.aids.includes(aid)) { seat.conn?.send({ t: 'ack', aid }); return; }
    }
    const handNo = game.handNo; const before = game.version;
    const r = applyAction(game, seat.seat, action);
    if (!r.ok) { err(r.error, aid); return; }
    if (actor === 'human') { seat.aids.push(aid); if (seat.aids.length > 60) seat.aids.shift(); seat.timeouts = 0; seat.conn?.send({ t: 'ack', aid }); }
    this.store?.move({ roomId: room.id, handNo, version: before + 1, seat: seat.seat, actor, action, at: this.env.now() });
    this.afterChange(room, r.events);
  }

  private assist(room: Room, seat: SeatState, kind: AssistKind, err: (c: ServerErr) => void): void {
    if (!room.game || room.status !== 'playing') { err('game_over'); return; }
    if (!room.settings.game.assisted) { err('assist_disabled'); return; }
    const hand = room.game.hand.hands[seat.seat] as TileId[];
    const okey = room.game.hand.okey;
    const mode = room.settings.game.mode;
    const send = (m: ServerMsg) => seat.conn?.send(m);
    if (kind === 'straight' || kind === 'pairs' || kind === 'auto') {
      seat.rack = kind === 'straight' ? arrangeStraight(hand, okey) : kind === 'pairs' ? arrangePairs(hand, okey) : arrangeAuto(hand, okey, mode);
      send({ t: 'assist', kind, rack: seat.rack });
    } else if (kind === 'countStraight') {
      const c = countStraight(hand, okey, mode, room.game.hand.limit.points);
      send({ t: 'assist', kind, rack: null, points: c.points, groups: c.groups, leftover: c.leftover, limit: c.limit, reachesLimit: c.reachesLimit, finishWith: c.finishWith });
    } else {
      const c = countPairs(hand, okey, mode, room.game.hand.limit.pairs);
      send({ t: 'assist', kind, rack: null, pairs: c.pairs, groups: c.groups, leftover: c.leftover, limit: c.limit, reachesLimit: c.reachesLimit, finishWith: c.finishWith });
    }
  }

  // ---------- clocks ----------

  /** Called after every change: saves the table, tells everybody, and (re)plans the next timed event. */
  private afterChange(room: Room, events: PublicEvent[]): void {
    const game = room.game;
    room.turnTimer?.cancel(); room.turnTimer = null;
    room.botTimer?.cancel(); room.botTimer = null;
    room.turnEndsAt = 0;
    if (game && room.status === 'playing') {
      if (game.status === 'handOver') {
        if (!room.phaseTimer) room.phaseTimer = this.env.after(this.timing.handPauseMs, () => { room.phaseTimer = null; this.nextHand(room); });
      } else if (game.status === 'gameOver') {
        this.finishGame(room, true);
      } else {
        this.planTurn(room, game);
      }
    }
    this.broadcastState(room, events);
    if (this.store && room.status !== 'finished') this.store.saveRoom(this.snapshot(room));
  }

  private planTurn(room: Room, game: GameState): void {
    const seat = room.seats[game.hand.turn] as SeatState;
    const version = game.version;
    if (seat.controller === 'bot') {
      const level = seat.botLevel ?? this.timing.takeoverLevel;
      const epoch = seat.epoch;
      const think = this.timing.botThinkMs ? this.timing.botThinkMs(level, this.env.rng) : thinkTime(level, this.env.rng);
      room.botTimer = this.env.after(think, () => { room.botTimer = null; this.botStep(room, seat, version, epoch); });
    } else {
      const hs = game.hand;
      const now = this.env.now();
      let c = room.clock;
      if (!c || c.handNo !== game.handNo || c.turnNo !== hs.turnNo || c.seat !== seat.seat) {
        c = { handNo: game.handNo, turnNo: hs.turnNo, seat: seat.seat, endsAt: now + this.timing.turnMs, reset: hs.opened[seat.seat] as boolean };
        room.clock = c;
      } else if (!c.reset && hs.opened[seat.seat]) {
        // the player has just opened: a fresh minute for adding tiles and laying more
        c.reset = true;
        c.endsAt = now + this.timing.turnMs;
      }
      const clock = c;
      room.turnEndsAt = clock.endsAt;
      room.turnTimer = this.env.after(Math.max(0, clock.endsAt - now), () => { room.turnTimer = null; this.turnTimeout(room, seat, clock); });
    }
  }

  private botStep(room: Room, seat: SeatState, version: number, epoch: number): void {
    const game = room.game;
    if (!game || room.status !== 'playing' || game.status !== 'playing') return;
    if (game.version !== version || seat.epoch !== epoch || seat.controller !== 'bot' || game.hand.turn !== seat.seat) return; // planned for a state that no longer exists
    const level = seat.botLevel ?? this.timing.takeoverLevel;
    let action = botAction(viewFor(game, seat.seat), level, this.env.rng);
    let result = this.tryApply(room, seat, action, 'bot');
    if (!result) { action = this.safeMove(game, seat.seat); result = this.tryApply(room, seat, action, 'bot'); }
    if (!result) this.afterChange(room, []); // cannot happen with a legal fallback; keeps the clock running
  }

  private tryApply(room: Room, seat: SeatState, action: Action, actor: 'bot' | 'timeout'): boolean {
    const game = room.game as GameState;
    const handNo = game.handNo; const before = game.version;
    const r = applyAction(game, seat.seat, action);
    if (!r.ok) return false;
    this.store?.move({ roomId: room.id, handNo, version: before + 1, seat: seat.seat, actor, action, at: this.env.now() });
    this.afterChange(room, r.events);
    return true;
  }

  private safeMove(game: GameState, seat: Seat): Action { return safeMove(game, seat); }

  /** A person ran out of time: play the rest of their turn for them (medium level, no clock tricks), count it, and hand the seat over after repeated misses. */
  private turnTimeout(room: Room, seat: SeatState, clock: TurnClock): void {
    const game = room.game;
    if (!game || room.status !== 'playing' || game.status !== 'playing' || room.clock !== clock || game.hand.turn !== seat.seat || seat.controller !== 'human') return;
    seat.timeouts += 1;
    const turnOf = game.hand.turn;
    for (let step = 0; step < 40 && room.game && room.game.status === 'playing' && room.game.hand.turn === turnOf; step++) {
      let action = botAction(viewFor(game, seat.seat), 'medium', this.env.rng);
      if (!this.tryApplySilently(room, seat, action)) { action = this.safeMove(game, seat.seat); if (!this.tryApplySilently(room, seat, action)) break; }
    }
    if (seat.timeouts >= this.timing.maxTimeouts) this.takeover(room, seat, 'timeouts');
    else this.afterChange(room, []);
  }

  private tryApplySilently(room: Room, seat: SeatState, action: Action): boolean {
    const game = room.game as GameState;
    const handNo = game.handNo; const before = game.version;
    const r = applyAction(game, seat.seat, action);
    if (!r.ok) return false;
    this.store?.move({ roomId: room.id, handNo, version: before + 1, seat: seat.seat, actor: 'timeout', action, at: this.env.now() });
    this.pendingEvents.push(...r.events);
    return true;
  }
  private pendingEvents: PublicEvent[] = [];

  private nextHand(room: Room): void {
    const game = room.game;
    if (!game || game.status !== 'handOver') return;
    room.phaseTimer?.cancel(); room.phaseTimer = null;
    const ev = startNextHand(game, this.env.rng);
    for (const s of room.seats) s.rack = null;
    this.afterChange(room, ev);
  }

  private finishGame(room: Room, complete: boolean): void {
    if (room.status === 'finished' || !room.game) return;
    const game = room.game;
    room.status = 'finished';
    room.phaseTimer?.cancel(); room.phaseTimer = null;
    this.store?.gameFinished({
      roomId: room.id, settings: room.settings, comboKey: comboKey(room.settings.game), startedAt: room.startedAt ?? room.createdAt, endedAt: this.env.now(), complete,
      seats: room.seats.map((s) => ({ seat: s.seat, userId: s.userId, name: s.name, isBot: s.isBot, botLevel: s.botLevel, tookOver: s.tookOver, absent: s.controller === 'bot' && !s.isBot })),
      scores: game.scores.slice(), winners: complete ? gameWinners(game) : [], hands: game.history.map(({ hands: _h, ...rest }) => { void _h; return rest; }),
    });
    this.store?.deleteRoom(room.id);
    room.closeTimer = this.env.after(this.timing.finishedLingerMs, () => this.closeRoom(room, 'room_closed'));
  }

  private checkEmpty(room: Room): void {
    if (room.status === 'finished') return;
    const anyone = room.seats.some((s) => s.occupied && !s.isBot && s.presence !== 'offline');
    if (anyone) { room.idleSince = null; return; }
    if (room.status === 'lobby') { if (!room.seats.some((s) => s.occupied)) this.closeRoom(room, 'room_closed'); return; }
    if (room.idleSince !== null) return;
    const since = this.env.now();
    room.idleSince = since;
    room.closeTimer?.cancel();
    room.closeTimer = this.env.after(this.timing.emptyRoomMs, () => {
      if (room.idleSince !== since) return;
      if (room.status === 'playing') this.finishGame(room, false);
      this.closeRoom(room, 'room_closed');
    });
  }

  closeRoom(room: Room, reason: 'room_closed' | 'kicked'): void {
    if (!this.rooms.has(room.id)) return;
    room.turnTimer?.cancel(); room.botTimer?.cancel(); room.phaseTimer?.cancel(); room.closeTimer?.cancel();
    for (const s of room.seats) {
      s.graceTimer?.cancel();
      if (s.userId && this.userRoom.get(s.userId) === room.id) this.userRoom.delete(s.userId);
      if (s.conn) { const cs = this.conns.get(s.conn.id); if (cs) { cs.roomId = null; cs.seat = null; } s.conn.send({ t: 'closed', reason }); s.conn = null; }
    }
    this.rooms.delete(room.id);
    this.byCode.delete(room.code);
    if (room.status !== 'finished') this.store?.deleteRoom(room.id);
  }

  // ---------- output ----------

  private info(room: Room, you: Seat | null): RoomInfo {
    const seats: SeatInfo[] = room.seats.map((s) => ({
      seat: s.seat, userId: s.userId, name: s.name, avatar: s.avatar, isBot: s.isBot, botLevel: s.botLevel, controller: s.controller, presence: s.occupied ? (s.isBot ? 'online' : s.presence) : 'offline', occupied: s.occupied,
    }));
    return { id: room.id, code: room.code, status: room.status, settings: room.settings, seats, hostSeat: room.hostSeat, you };
  }

  private broadcast(room: Room, m: ServerMsg): void { for (const s of room.seats) s.conn?.send(m); }

  private broadcastState(room: Room, events: PublicEvent[]): void {
    const extra = this.pendingEvents.splice(0);
    const all = extra.length ? [...extra, ...events] : events;
    for (const s of room.seats) if (s.conn) this.sendState(room, s, all);
  }

  private sendState(room: Room, s: SeatState, events: PublicEvent[]): void {
    if (!s.conn) return;
    let view = null;
    if (room.game) {
      view = viewFor(room.game, s.seat);
      s.rack = rackOf(view.hand, s.rack);
    }
    s.conn.send({ t: 'state', room: this.info(room, s.seat), view, events, now: this.env.now(), turnEndsAt: room.turnEndsAt, rack: s.rack });
  }

  list(filter: RoomFilter): RoomListEntry[] {
    const out: RoomListEntry[] = [];
    for (const r of this.rooms.values()) {
      if (r.status !== 'lobby' || r.settings.visibility !== 'public') continue;
      const g = r.settings.game;
      if (filter.mode && g.mode !== filter.mode) continue;
      if (filter.team !== undefined && g.team !== filter.team) continue;
      if (filter.fold !== undefined && g.fold !== filter.fold) continue;
      if (filter.assisted !== undefined && g.assisted !== filter.assisted) continue;
      if (filter.players === 'humans' && r.settings.botFill !== null) continue;
      if (filter.players === 'bots' && r.settings.botFill === null) continue;
      if (filter.botLevel && r.settings.botFill !== filter.botLevel) continue;
      const humans = r.seats.filter((s) => s.occupied && !s.isBot).length;
      const free = r.seats.filter((s) => !s.occupied).length;
      if (filter.fill === 'empty' && humans !== 0) continue;
      if (filter.fill === 'open' && free === 0) continue;
      if (filter.fill === 'almost' && free !== 1) continue;
      if (free === 0) continue;
      out.push({ id: r.id, code: r.code, settings: r.settings, humans, bots: r.seats.filter((s) => s.isBot).length, free });
    }
    return out.sort((a, b) => a.free - b.free).slice(0, 50);
  }

  // ---------- persistence ----------

  snapshot(room: Room): RoomSnapshot {
    return {
      id: room.id, code: room.code, settings: room.settings, status: room.status, hostSeat: room.hostSeat, game: room.game, startedAt: room.startedAt, createdAt: room.createdAt,
      seats: room.seats.map((s) => ({ userId: s.userId, name: s.name, avatar: s.avatar, isBot: s.isBot, botLevel: s.botLevel, controller: s.controller, occupied: s.occupied, rack: s.rack })),
    };
  }

  /** After a server restart: tables come back with every person offline. The grace clock starts now, so people who return keep their seat and the others are replaced by bots. */
  restore(snaps: readonly RoomSnapshot[]): number {
    let n = 0;
    for (const sn of snaps) {
      if (sn.status === 'finished' || this.rooms.has(sn.id)) continue;
      const room: Room = {
        id: sn.id, code: sn.code, settings: sn.settings, status: sn.status, hostSeat: sn.hostSeat, game: sn.game, startedAt: sn.startedAt, createdAt: sn.createdAt,
        seats: sn.seats.map((x, i) => ({ ...this.newSeat(i as Seat), userId: x.userId, name: x.name, avatar: x.avatar, isBot: x.isBot, botLevel: x.botLevel, controller: x.controller, occupied: x.occupied, presence: x.isBot ? 'online' : 'offline', rack: x.rack, epoch: x.controller === 'bot' ? 1 : 0 })),
        turnEndsAt: 0, clock: null, turnTimer: null, botTimer: null, phaseTimer: null, closeTimer: null, idleSince: null, holding: false,
      };
      if (room.game) {
        // a table saved by an older server has none of the fields added later
        const h = room.game.hand as Partial<typeof room.game.hand> & typeof room.game.hand;
        if (!Array.isArray(h.extra)) h.extra = [0, 0, 0, 0];
        if (h.undo === undefined) h.undo = null;
        if (typeof h.turnNo !== 'number') h.turnNo = 0;
      }
      this.rooms.set(room.id, room);
      this.byCode.set(room.code, room.id);
      for (const s of room.seats) {
        if (s.userId && s.occupied && !s.isBot) {
          this.userRoom.set(s.userId, room.id);
          if (room.status === 'playing') { s.offlineSince = this.env.now(); const since = s.offlineSince; s.graceTimer = this.env.after(this.timing.graceOfflineMs, () => { if (s.presence === 'offline' && s.offlineSince === since) this.takeover(room, s, 'disconnected'); }); }
          else s.graceTimer = this.env.after(this.timing.lobbyGraceMs, () => { if (s.presence === 'offline') this.freeSeat(room, s); });
        }
      }
      this.afterChange(room, []);
      this.checkEmpty(room);
      n += 1;
    }
    return n;
  }

  // ---------- inspection (tests, /status) ----------

  stats(): { rooms: number; playing: number; lobby: number; conns: number } {
    let playing = 0; let lobby = 0;
    for (const r of this.rooms.values()) { if (r.status === 'playing') playing += 1; else if (r.status === 'lobby') lobby += 1; }
    return { rooms: this.rooms.size, playing, lobby, conns: this.conns.size };
  }
  roomOf(userId: string): RoomInfo | null {
    const r = this.rooms.get(this.userRoom.get(userId) ?? '');
    return r ? this.info(r, (r.seats.find((s) => s.userId === userId)?.seat ?? null)) : null;
  }
  /** Test hook: the authoritative game of a room by code (never exposed to clients). */
  gameByCode(code: string): GameState | null { return this.rooms.get(this.byCode.get(code) ?? '')?.game ?? null; }
  seatEpoch(code: string, seat: Seat): number { return (this.rooms.get(this.byCode.get(code) ?? '')?.seats[seat] as SeatState).epoch; }
}
