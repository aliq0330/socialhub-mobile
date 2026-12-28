/**
 * MOCK / SIMULATED backends.
 *
 * These are in-memory test doubles for the two ports (`WorldTransport`, `WorldRoomService`). They exist for
 * unit tests and for the clearly labelled demo mode. Nothing here talks to Supabase: results obtained with
 * these classes are NOT evidence that real multiplayer works (see docs/PHASE-4-REALTIME-WORLD.md).
 */
import type { MovePacket, EmotePacket } from './protocol.ts';
import type {
  ControlEvent,
  HeartbeatNews,
  JoinedRoom,
  PresenceMember,
  RoomErrorCode,
  RoomResult,
  RoomPage,
  RoomQuery,
  RoomSummary,
  TransportHandlers,
  WorldRoomService,
  WorldTransport,
} from './ports.ts';
import { pageOfRooms } from './roomPages.ts';
import type { Scheduler } from './scheduler.ts';
import type { PlayerInfo, RoomId } from './types.ts';
import { translate } from '../../../core/i18n/translate.ts';

export interface LoopbackOptions {
  /** One-way latency in ms. */
  latencyMs: number;
  /** Extra random latency, 0..jitterMs. */
  jitterMs: number;
  /** 0..1 probability a Broadcast packet is dropped. */
  loss: number;
  random: () => number;
}

interface Endpoint {
  userId: string;
  epoch: number;
  watching: boolean;
  handlers: TransportHandlers;
  transport: LoopbackTransport;
}

/** In-memory "Realtime server": rooms of endpoints with latency/jitter/loss on Broadcast and Presence sync. */
export class LoopbackHub {
  readonly options: LoopbackOptions;
  private readonly rooms = new Map<RoomId, Map<string, Endpoint>>();
  private readonly scheduler: Scheduler;
  /** Packets handed to the hub / delivered to endpoints, for load estimates in tests. */
  sent = 0;
  delivered = 0;

  constructor(scheduler: Scheduler, options: Partial<LoopbackOptions> = {}) {
    this.scheduler = scheduler;
    this.options = { latencyMs: 40, jitterMs: 0, loss: 0, random: Math.random, ...options };
  }

  transport(): LoopbackTransport {
    return new LoopbackTransport(this);
  }

  members(roomId: RoomId): PresenceMember[] {
    return [...(this.rooms.get(roomId)?.values() ?? [])].filter((e) => !e.watching).map((e) => ({ userId: e.userId, epoch: e.epoch, joinedAt: 0 }));
  }

  /** @internal */
  _join(roomId: RoomId, ep: Endpoint): void {
    let room = this.rooms.get(roomId);
    if (!room) {
      room = new Map();
      this.rooms.set(roomId, room);
    }
    room.set(ep.userId, ep);
    this.syncPresence(roomId);
  }

  /** @internal */
  _leave(roomId: RoomId, userId: string, ep: Endpoint): void {
    const room = this.rooms.get(roomId);
    if (!room || room.get(userId) !== ep) return;
    room.delete(userId);
    this.syncPresence(roomId);
  }

  private delay(): number {
    return this.options.latencyMs + this.options.random() * this.options.jitterMs;
  }

  private syncPresence(roomId: RoomId): void {
    const room = this.rooms.get(roomId);
    if (!room) return;
    const members = this.members(roomId);
    const watching = [...room.values()].filter((e) => e.watching).length;
    for (const ep of room.values()) this.scheduler.after(this.delay(), () => { ep.handlers.onPresence(members); ep.handlers.onWatchers?.(watching); });
    for (const ep of room.values()) if (!ep.watching && watching > 0) this.scheduler.after(this.delay(), () => ep.handlers.onAsked?.());
  }

  /** @internal Deliver a Broadcast packet to everyone else in the room. */
  _broadcast(roomId: RoomId, from: string, kind: 'move' | 'emote' | 'control', payload: unknown): void {
    const room = this.rooms.get(roomId);
    if (!room) return;
    this.sent += 1;
    for (const ep of room.values()) {
      if (ep.userId === from) continue;
      if (kind !== 'control' && this.options.random() < this.options.loss) continue;
      this.scheduler.after(this.delay(), () => {
        // The endpoint may have left meanwhile.
        if (this.rooms.get(roomId)?.get(ep.userId) !== ep) return;
        this.delivered += 1;
        if (kind === 'move') ep.handlers.onMove(payload);
        else if (kind === 'emote') (this.rooms.get(roomId)?.get(from)?.watching ? ep.handlers.onWatchEmote : ep.handlers.onEmote)?.(payload);
        else ep.handlers.onControl(payload as ControlEvent);
      });
    }
  }

  /** Test hook: forcibly drop one user's connection as if the socket died. */
  dropConnection(roomId: RoomId, userId: string): void {
    const ep = this.rooms.get(roomId)?.get(userId);
    if (!ep) return;
    this._leave(roomId, userId, ep);
    ep.handlers.onStatus('closed');
  }
}

export class LoopbackTransport implements WorldTransport {
  private room: RoomId | null = null;
  private ep: Endpoint | null = null;
  private readonly hub: LoopbackHub;
  /** Test hook: make the next `open` calls fail (simulate an unreachable server). */
  failOpens = 0;

  constructor(hub: LoopbackHub) {
    this.hub = hub;
  }

  async open(roomId: RoomId, self: { userId: string; epoch: number; watching?: boolean }, handlers: TransportHandlers): Promise<void> {
    await this.close();
    if (this.failOpens > 0) {
      this.failOpens -= 1;
      handlers.onStatus('error');
      return;
    }
    const ep: Endpoint = { userId: self.userId, epoch: self.epoch, watching: self.watching ?? false, handlers, transport: this };
    this.room = roomId;
    this.ep = ep;
    this.hub._join(roomId, ep);
    handlers.onStatus('subscribed');
  }

  async close(): Promise<void> {
    if (this.room && this.ep) this.hub._leave(this.room, this.ep.userId, this.ep);
    this.room = null;
    this.ep = null;
  }

  sendMove(packet: MovePacket): void {
    if (this.room && this.ep) this.hub._broadcast(this.room, this.ep.userId, 'move', packet);
  }

  sendEmote(packet: EmotePacket): void {
    if (this.room && this.ep) this.hub._broadcast(this.room, this.ep.userId, 'emote', packet);
  }

  sendControl(event: ControlEvent): void {
    if (this.room && this.ep) this.hub._broadcast(this.room, this.ep.userId, 'control', event);
  }
}

// ---------------------------------------------------------------------------------------------------

interface MockRoom {
  summary: RoomSummary;
  password: string | null;
  banned: Set<string>;
  members: Map<string, { info: PlayerInfo; session: string }>;
  watchers: Map<string, string>;
}

export const MOCK_PLAYER = (userId: string, name = userId): PlayerInfo => ({ userId, displayName: name, username: name.toLowerCase(), avatarUrl: null, isHost: false, isModerator: false, muted: false });

/**
 * In-memory room backend that mimics the rules of the Supabase RPCs: one active room per user, atomic join
 * (a failed join keeps the old room), capacity, password, bans, host handover, session replacement.
 */
export class MockRoomBackend {
  private readonly rooms = new Map<RoomId, MockRoom>();
  private readonly userRoom = new Map<string, RoomId>();
  private seq = 0;
  private epoch = 0;

  roomOf(userId: string): RoomId | undefined {
    return this.userRoom.get(userId);
  }

  room(roomId: RoomId): MockRoom | undefined {
    return this.rooms.get(roomId);
  }

  /** @internal */
  _create(host: PlayerInfo, input: { venueId: string; name: string; capacity: number; access: RoomSummary['access']; password?: string }): RoomResult<JoinedRoom> {
    if (input.capacity < 2 || input.capacity > 200) return fail('invalid_input', translate('multiplayer.mock.capacityMustBetween2200'));
    if (input.access === 'password' && !input.password) return fail('password_required', translate('multiplayer.mock.passwordRequired'));
    this.seq += 1;
    const id = `room-${this.seq}`;
    this.rooms.set(id, {
      summary: { id, venueId: input.venueId, name: input.name, hostId: host.userId, access: input.access, status: 'open', capacity: input.capacity, members: 0, eventId: null, createdAt: new Date(0).toISOString() },
      password: input.password ?? null,
      banned: new Set(),
      members: new Map(),
      watchers: new Map(),
    });
    return this._join(host, id, input.password);
  }

  /** @internal */
  _join(who: PlayerInfo, roomId: RoomId, password?: string): RoomResult<JoinedRoom> {
    const room = this.rooms.get(roomId);
    if (!room) return fail('not_found', translate('multiplayer.mock.roomFound'));
    if (room.summary.status === 'closed') return fail('room_closed', translate('multiplayer.mock.roomClosed'));
    if (room.banned.has(who.userId)) return fail('banned', translate('common.shared.bannedRoom'));
    const already = room.members.has(who.userId);
    if (room.summary.status === 'locked' && !already && room.summary.hostId !== who.userId) return fail('room_locked', translate('multiplayer.mock.roomLocked'));
    if (room.password && !already) {
      if (!password) return fail('password_required', translate('multiplayer.mock.passwordRequired2'));
      if (password !== room.password) return fail('wrong_password', translate('multiplayer.mock.wrongPassword'));
    }
    if (!already && room.members.size >= room.summary.capacity) return fail('room_full', translate('multiplayer.mock.roomFull'));
    // Everything validated: only now leave the previous room.
    const old = this.userRoom.get(who.userId);
    if (old && old !== roomId) this._remove(who.userId, old);
    this.epoch += 1;
    const session = `s${this.epoch}`;
    room.members.set(who.userId, { info: who, session });
    this.userRoom.set(who.userId, roomId);
    room.summary.members = room.members.size;
    if (!room.summary.hostId) room.summary.hostId = who.userId;
    return { ok: true, value: { room: { ...room.summary }, sessionId: session, epoch: this.epoch, members: this.roster(room) } };
  }

  /** @internal A spectator: counted by nobody here, only able to look. */
  _watch(who: PlayerInfo, roomId: RoomId): RoomResult<JoinedRoom> {
    const room = this.rooms.get(roomId);
    if (!room || room.summary.status === 'closed') return fail('room_closed', translate('multiplayer.mock.roomClosed'));
    const old = this.userRoom.get(who.userId);
    if (old) this._remove(who.userId, old);
    this.epoch += 1;
    room.watchers.set(who.userId, `s${this.epoch}`);
    return { ok: true, value: { room: { ...room.summary }, sessionId: `s${this.epoch}`, epoch: this.epoch, watching: true, members: this.roster(room) } };
  }

  private roster(room: MockRoom): PlayerInfo[] {
    return [...room.members.values()].map((m) => ({ ...m.info, isHost: room.summary.hostId === m.info.userId }));
  }

  /** @internal */
  _remove(userId: string, roomId: RoomId): void {
    const room = this.rooms.get(roomId);
    if (!room) return;
    room.members.delete(userId);
    if (this.userRoom.get(userId) === roomId) this.userRoom.delete(userId);
    room.summary.members = room.members.size;
    if (room.summary.hostId === userId) room.summary.hostId = [...room.members.keys()][0] ?? null;
    if (room.members.size === 0) room.summary.status = 'closed';
  }

  /** Test hook: moderator kick (backend side). */
  kick(roomId: RoomId, userId: string): void {
    this._remove(userId, roomId);
    this.rooms.get(roomId)?.banned.add(userId);
  }

  closeRoom(roomId: RoomId): void {
    const room = this.rooms.get(roomId);
    if (!room) return;
    for (const id of [...room.members.keys()]) this._remove(id, roomId);
    room.summary.status = 'closed';
  }

  /** Test hook: the membership lease expired without a heartbeat. */
  expire(roomId: RoomId, userId: string): void {
    this._remove(userId, roomId);
    this.rooms.get(roomId)!.summary.status = this.rooms.get(roomId)!.members.size === 0 ? 'closed' : this.rooms.get(roomId)!.summary.status;
  }

  list(venueId: string): RoomSummary[] {
    return [...this.rooms.values()].filter((r) => r.summary.venueId === venueId && r.summary.status !== 'closed').map((r) => ({ ...r.summary }));
  }

  /** @internal */
  _heartbeat(userId: string, roomId: RoomId, session: string): RoomResult<HeartbeatNews> {
    const room = this.rooms.get(roomId);
    if (!room) return fail('not_found', translate('multiplayer.mock.roomFound'));
    if (room.watchers.get(userId) === session && room.summary.status !== 'closed') return { ok: true, value: { status: room.summary.status, hostId: room.summary.hostId, watchers: room.watchers.size } };
    const m = room.members.get(userId);
    if (!m) return room.summary.status === 'closed' ? fail('room_closed', translate('multiplayer.mock.roomClosed')) : fail('removed', translate('multiplayer.mock.longerRoom'));
    if (m.session !== session) return fail('session_replaced', translate('multiplayer.mock.joinedAnotherDevice'));
    return { ok: true, value: { status: room.summary.status, hostId: room.summary.hostId } };
  }

  /** @internal */
  _members(roomId: RoomId): RoomResult<PlayerInfo[]> {
    const room = this.rooms.get(roomId);
    return room ? { ok: true, value: this.roster(room) } : fail('not_found', translate('multiplayer.mock.roomFound'));
  }
}

function fail(code: RoomErrorCode, message: string): { ok: false; code: RoomErrorCode; message: string } {
  return { ok: false, code, message };
}

/** The `WorldRoomService` for one signed-in user over the mock backend. */
export class MockRoomService implements WorldRoomService {
  private readonly backend: MockRoomBackend;
  private readonly me: PlayerInfo;
  /** Test hook: make the next call fail with a network error. */
  failNext = 0;

  constructor(backend: MockRoomBackend, me: PlayerInfo) {
    this.backend = backend;
    this.me = me;
  }

  private net(): RoomResult<never> | null {
    if (this.failNext > 0) {
      this.failNext -= 1;
      return fail('network', translate('multiplayer.mock.networkUnavailable'));
    }
    return null;
  }

  async listRooms(venueId: string): Promise<RoomResult<RoomSummary[]>> {
    return this.net() ?? { ok: true, value: this.backend.list(venueId) };
  }
  async roomPage(query: RoomQuery): Promise<RoomResult<RoomPage>> {
    return this.net() ?? { ok: true, value: pageOfRooms(this.backend.list(query.venueId), query) };
  }
  async createRoom(input: Parameters<WorldRoomService['createRoom']>[0]): Promise<RoomResult<JoinedRoom>> {
    return this.net() ?? this.backend._create(this.me, input);
  }
  async joinRoom(roomId: RoomId, password?: string, watch = false): Promise<RoomResult<JoinedRoom>> {
    return this.net() ?? (watch ? this.backend._watch(this.me, roomId) : this.backend._join(this.me, roomId, password));
  }
  /** Without an account there is one home: one's own, kept on this phone. */
  async enterHome(ownerId: string): Promise<RoomResult<JoinedRoom>> {
    const n = this.net();
    if (n) return n;
    if (ownerId !== this.me.userId) return fail('not_allowed', translate('multiplayer.errors.homeClosed'));
    const mine = this.backend.list('my-home').find((r) => r.hostId === ownerId && r.status === 'open');
    return mine ? this.backend._join(this.me, mine.id) : this.backend._create(this.me, { venueId: 'my-home', name: this.me.displayName, capacity: 20, access: 'invite' });
  }
  /** The demo has no clock. */
  async extendRoom(): Promise<RoomResult<never>> {
    return fail('forbidden', translate('multiplayer.mock.networkUnavailable'));
  }
  async leaveRoom(roomId: RoomId): Promise<RoomResult<true>> {
    this.backend._remove(this.me.userId, roomId);
    return { ok: true, value: true };
  }
  async heartbeat(roomId: RoomId, sessionId: string): Promise<RoomResult<HeartbeatNews>> {
    return this.net() ?? this.backend._heartbeat(this.me.userId, roomId, sessionId);
  }
  async listMembers(roomId: RoomId): Promise<RoomResult<PlayerInfo[]>> {
    return this.net() ?? this.backend._members(roomId);
  }
}
