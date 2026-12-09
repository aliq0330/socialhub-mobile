import { AnimationController } from './animation.ts';
import { ConnectionManager, type ConnectionEffect, type ConnectionEvent, type ConnectionOptions, type EndReason } from './connection.ts';
import { EmoteGate, getEmote } from './interactions.ts';
import { nearestInteractionPoint } from './layout.ts';
import { createPlayerState, NO_INPUT, sitDown, standUp, stepPlayer, type MoveInput } from './movement.ts';
import { PlayerManager, type RenderPlayer } from './playerManager.ts';
import type { ControlEvent, JoinedRoom, PresenceMember, TransportHandlers, TransportStatus, WorldRoomService, WorldTransport } from './ports.ts';
import { Roster } from './presence.ts';
import { PROTOCOL_VERSION, isEmotePacket } from './protocol.ts';
import { RoomManager } from './roomManager.ts';
import { systemScheduler, type Scheduler } from './scheduler.ts';
import { DEFAULT_SYNC, MoveReceiver, MoveSender, type SyncOptions } from './sync.ts';
import type { InteractionPoint, PlayerInfo, PlayerState, WorldLayout } from './types.ts';
import { translate } from '../../../core/i18n/translate.ts';

export type WorldEngineEvent =
  | { type: 'connection'; state: 'connected' | 'reconnecting' | 'offline' }
  | { type: 'player_joined'; player: PlayerInfo }
  | { type: 'player_left'; userId: string }
  | { type: 'emote'; userId: string; emoteId: string; self: boolean }
  | { type: 'ended'; reason: EndReason }
  | { type: 'host_changed'; hostId: string | null }
  | { type: 'message_removed'; id: string }
  | { type: 'notice'; code: 'emote_blocked' | 'seat_unavailable' | 'rate_limited'; message: string };

export interface WorldEngineConfig {
  layout: WorldLayout;
  self: PlayerInfo;
  joined: JoinedRoom;
  transport: WorldTransport;
  rooms: WorldRoomService;
  /** Monotonic-ish clock in ms. Defaults to Date.now. */
  now?: () => number;
  scheduler?: Scheduler;
  sync?: Partial<SyncOptions>;
  connection?: Partial<ConnectionOptions>;
  /** Backend heartbeat period (default 20 s; the lease is 75 s). */
  heartbeatMs?: number;
}

export interface RenderState {
  self: RenderPlayer;
  others: RenderPlayer[];
  nearbyInteraction: InteractionPoint | null;
  connection: 'connected' | 'reconnecting' | 'offline';
  ended: EndReason | null;
}

/**
 * The renderer-independent world: local movement, remote interpolation, sync, presence, interactions and the
 * connection lifecycle. A renderer (2D today, 3D later) only calls `tick()` and reads `getRenderState()`.
 */
export class WorldEngine {
  readonly layout: WorldLayout;
  readonly roster = new Roster();
  readonly players: PlayerManager;
  readonly connection: ConnectionManager;
  readonly rooms: RoomManager;
  readonly sender: MoveSender;
  readonly receiver: MoveReceiver;

  private readonly cfg: WorldEngineConfig;
  private readonly now: () => number;
  private readonly sched: Scheduler;
  private readonly selfInfo: PlayerInfo;
  private readonly anim = new AnimationController();
  private readonly gate = new EmoteGate();
  private listeners = new Set<(e: WorldEngineEvent) => void>();
  private local: PlayerState;
  private input: MoveInput = NO_INPUT;
  private lastTick = 0;
  private emoteSeq = 0;
  private cancelRetry: (() => void) | null = null;
  private cancelHeartbeat: (() => void) | null = null;
  private stopped = false;
  private hostId: string | null;
  private opening = false;
  private pendingEnd: EndReason | null = null;

  constructor(cfg: WorldEngineConfig) {
    this.cfg = cfg;
    this.layout = cfg.layout;
    this.now = cfg.now ?? Date.now;
    this.sched = cfg.scheduler ?? systemScheduler;
    this.selfInfo = cfg.self;
    this.players = new PlayerManager(cfg.self.userId);
    this.connection = new ConnectionManager(cfg.connection);
    this.rooms = new RoomManager(cfg.rooms);
    this.rooms.current = cfg.joined;
    this.sender = new MoveSender(cfg.joined.epoch, cfg.sync ?? DEFAULT_SYNC);
    this.receiver = new MoveReceiver(cfg.layout, cfg.self.userId);
    this.roster.replace(cfg.joined.members);
    this.hostId = cfg.joined.room.hostId;
    const spawn = cfg.layout.spawnPoints[Math.abs(hash(cfg.self.userId)) % cfg.layout.spawnPoints.length]!;
    this.local = createPlayerState(cfg.self.userId, spawn);
    this.lastTick = this.now();
  }

  // ---- lifecycle -----------------------------------------------------------------------------------

  start(): void {
    this.run({ type: 'connect', now: this.now() });
  }

  /** Leaves the room: tells the backend, closes the channel, stops timers. Idempotent. */
  async leave(): Promise<void> {
    if (this.stopped) return;
    const current = this.rooms.current;
    this.run({ type: 'end', reason: 'left', now: this.now() });
    // `run(end)` forgets the room locally, so tell the backend explicitly.
    if (current) await this.cfg.rooms.leaveRoom(current.room.id);
  }

  /** Stops timers and the channel without calling the backend (screen unmounted, session already ended). */
  dispose(): void {
    this.stopped = true;
    this.cancelRetry?.();
    this.cancelHeartbeat?.();
    this.listeners.clear();
    void this.cfg.transport.close();
  }

  on(listener: (e: WorldEngineEvent) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(e: WorldEngineEvent): void {
    for (const l of [...this.listeners]) l(e);
  }

  // ---- app / network signals -----------------------------------------------------------------------

  appBackgrounded(): void {
    this.run({ type: 'background', now: this.now() });
  }
  appForegrounded(): void {
    this.lastTick = this.now(); // do not integrate the time spent away
    this.run({ type: 'foreground', now: this.now() });
  }
  networkChanged(online: boolean): void {
    this.run({ type: online ? 'network_online' : 'network_offline', now: this.now() });
  }
  retryNow(): void {
    this.run({ type: 'manual_retry', now: this.now() });
  }

  // ---- input and actions ---------------------------------------------------------------------------

  setInput(input: MoveInput): void {
    this.input = input;
  }

  sit(): boolean {
    const r = sitDown(this.layout, this.local, this.players.takenSeats());
    if (!r) {
      this.emit({ type: 'notice', code: 'seat_unavailable', message: translate('multiplayer.worldEngine.freeSeatNearby') });
      return false;
    }
    this.local = r.state;
    this.anim.cancel();
    this.flush(true);
    return true;
  }

  stand(): void {
    if (this.local.movement !== 'sit') return;
    this.local = standUp(this.layout, this.local);
    this.flush(true);
  }

  /** Plays an emote locally and tells the room. Returns false when blocked (unknown, cooldown, spam). */
  emote(id: string): boolean {
    const t = this.now();
    const verdict = this.gate.check(id, t);
    if (verdict !== 'ok') {
      if (verdict !== 'unknown') this.emit({ type: 'notice', code: verdict === 'cooldown' ? 'emote_blocked' : 'rate_limited', message: verdict === 'cooldown' ? translate('multiplayer.worldEngine.tooSoonRepeat') : translate('multiplayer.worldEngine.slowDownLittle') });
      return false;
    }
    const def = getEmote(id)!;
    this.anim.play(id, t);
    this.emit({ type: 'emote', userId: this.selfInfo.userId, emoteId: id, self: true });
    if (this.connection.isLive) {
      this.emoteSeq += 1;
      this.cfg.transport.sendEmote({ v: PROTOCOL_VERSION, u: this.selfInfo.userId, e: this.sender.epoch, s: this.emoteSeq, a: def.id });
    }
    return true;
  }

  /** The interaction point in reach (door, stage, bar, ...), if any. */
  nearbyInteraction(): InteractionPoint | null {
    return nearestInteractionPoint(this.layout, this.local.x, this.local.z);
  }

  /** Moderator/host broadcast: tells a kicked user's client to leave (the backend already removed them). */
  announceKick(userId: string, reason?: string): void {
    this.cfg.transport.sendControl({ type: 'kicked', userId, ...(reason ? { reason } : {}) });
  }

  /** Moderator deleted a chat message: tell the room so it disappears at once (advisory; history is the truth). */
  announceRemoved(messageId: string): void {
    this.cfg.transport.sendControl({ type: 'message_removed', id: messageId });
  }

  // ---- frame ---------------------------------------------------------------------------------------

  /** Advance the simulation. Call once per frame (or per 33 ms in a headless host). */
  tick(): void {
    if (this.stopped) return;
    const t = this.now();
    const dt = Math.min(0.1, Math.max(0, (t - this.lastTick) / 1000));
    this.lastTick = t;
    if (this.connection.phase === 'suspended' || this.connection.phase === 'ended') return;
    if (this.local.movement === 'sit' && (Math.abs(this.input.dx) > 0.2 || Math.abs(this.input.dz) > 0.2)) this.local = standUp(this.layout, this.local);
    this.local = stepPlayer(this.layout, this.local, this.input, dt);
    if (this.local.movement === 'walk' || this.local.movement === 'run') this.anim.cancel();
    this.flush(false);
  }

  private flush(force: boolean): void {
    if (!this.connection.isLive) return;
    const pkt = this.sender.poll(this.now(), this.local, force);
    if (pkt) this.cfg.transport.sendMove(pkt);
  }

  getRenderState(): RenderState {
    const t = this.now();
    const self: RenderPlayer = { ...this.local, animation: this.anim.resolve(this.local.movement, t), info: this.selfInfo, isSelf: true };
    return {
      self,
      others: this.players.render(t),
      nearbyInteraction: this.nearbyInteraction(),
      connection: this.connection.publicState,
      ended: this.connection.endReason,
    };
  }

  get playerCount(): number {
    return this.players.count + 1;
  }

  get room(): JoinedRoom | null {
    return this.rooms.current;
  }

  // ---- connection effects --------------------------------------------------------------------------

  private run(event: ConnectionEvent): void {
    if (this.stopped && event.type !== 'end') return;
    const before = this.connection.publicState;
    const effects = this.connection.dispatch(event);
    for (const fx of effects) this.perform(fx);
    const after = this.connection.publicState;
    if (after !== before && this.connection.phase !== 'ended') this.emit({ type: 'connection', state: after });
  }

  private perform(fx: ConnectionEffect): void {
    switch (fx.type) {
      case 'open':
        void this.open(fx.rejoin);
        break;
      case 'close':
        this.players.clear();
        this.receiver.clear();
        void this.cfg.transport.close();
        break;
      case 'schedule_retry':
        this.cancelRetry?.();
        this.cancelRetry = this.sched.after(fx.delayMs, () => this.run({ type: 'retry_timer', now: this.now() }));
        break;
      case 'cancel_retry':
        this.cancelRetry?.();
        this.cancelRetry = null;
        break;
      case 'start_heartbeat':
        this.cancelHeartbeat?.();
        this.cancelHeartbeat = this.sched.every(this.cfg.heartbeatMs ?? 20_000, () => void this.beat());
        break;
      case 'stop_heartbeat':
        this.cancelHeartbeat?.();
        this.cancelHeartbeat = null;
        break;
      case 'resync':
        // Late joiners know nothing about us yet: send our state right away.
        this.flush(true);
        break;
      case 'ended':
        this.rooms.forget();
        this.emit({ type: 'ended', reason: fx.reason });
        break;
    }
  }

  private async open(rejoin: boolean): Promise<void> {
    if (this.opening) return;
    this.opening = true;
    try {
      if (rejoin) {
        const r = await this.rooms.rejoin();
        if (!r.ok) {
          const reason = endReasonForJoin(r.code);
          if (reason) this.run({ type: 'end', reason, now: this.now() });
          else this.run({ type: 'transport_down', now: this.now() });
          return;
        }
        this.adoptJoin(r.value);
      }
      const room = this.rooms.current;
      if (!room || this.stopped) return;
      await this.cfg.transport.open(room.room.id, { userId: this.selfInfo.userId, epoch: this.sender.epoch }, this.handlers);
    } catch {
      this.run({ type: 'transport_down', now: this.now() });
    } finally {
      this.opening = false;
    }
  }

  private adoptJoin(j: JoinedRoom): void {
    this.sender.newEpoch(j.epoch);
    this.roster.replace(j.members);
    this.hostId = j.room.hostId;
  }

  private async beat(): Promise<void> {
    const r = await this.rooms.heartbeat();
    if (this.stopped || this.connection.phase === 'ended') return;
    if (r.kind === 'ended') this.run({ type: 'end', reason: r.reason, now: this.now() });
    else if (r.kind === 'lapsed') {
      // The lease lapsed on the backend (long stall): re-enter once, then reopen the channel under the new epoch.
      const j = await this.rooms.rejoin();
      if (j.ok) {
        this.adoptJoin(j.value);
        this.run({ type: 'transport_down', now: this.now() });
      } else {
        const reason = endReasonForJoin(j.code);
        if (reason) this.run({ type: 'end', reason, now: this.now() });
      }
    } else if (r.kind === 'ok') {
      if (r.status === 'closed') this.run({ type: 'end', reason: 'room_closed', now: this.now() });
      else if (r.hostId !== this.hostId) {
        this.hostId = r.hostId;
        this.roster.setHost(r.hostId);
        this.emit({ type: 'host_changed', hostId: r.hostId });
      }
    }
  }

  // ---- inbound -------------------------------------------------------------------------------------

  private readonly handlers: TransportHandlers = {
    onStatus: (s: TransportStatus) => {
      if (this.stopped) return;
      if (s === 'subscribed') this.run({ type: 'transport_up', now: this.now() });
      else if (this.connection.phase !== 'ended' && this.connection.phase !== 'suspended' && this.connection.phase !== 'offline') this.run({ type: 'transport_down', now: this.now() });
    },
    onPresence: (members: readonly PresenceMember[]) => {
      if (this.stopped) return;
      const { joined, left } = this.players.syncPresence(members, (id) => this.roster.get(id));
      for (const id of left) {
        this.receiver.forget(id);
        this.emit({ type: 'player_left', userId: id });
      }
      for (const id of joined) {
        this.emit({ type: 'player_joined', player: this.roster.getOrUnknown(id) });
        if (!this.roster.get(id)) void this.refreshRoster();
      }
      // A newcomer needs to see us immediately, not at the next heartbeat.
      if (joined.length > 0) this.flush(true);
    },
    onMove: (raw: unknown) => {
      if (this.stopped) return;
      const t = this.now();
      const m = this.receiver.accept(raw, t, (id) => this.players.has(id));
      if (m) this.players.applyMove(m.userId, { ...m.state, seatId: m.state.seatId }, t);
    },
    onEmote: (raw: unknown) => {
      if (this.stopped || !isEmotePacket(raw) || raw.u === this.selfInfo.userId || !this.players.has(raw.u)) return;
      if (!this.receiver.acceptSequence(raw.u, raw.e, raw.s, 'emote')) return;
      if (this.players.applyEmote(raw.u, raw.a, this.now())) this.emit({ type: 'emote', userId: raw.u, emoteId: raw.a, self: false });
    },
    onControl: (ev: ControlEvent) => {
      if (this.stopped) return;
      if (ev.type === 'kicked' && ev.userId === this.selfInfo.userId) this.run({ type: 'end', reason: 'kicked', now: this.now() });
      else if (ev.type === 'room_closed') this.run({ type: 'end', reason: 'room_closed', now: this.now() });
      else if (ev.type === 'message_removed' && typeof ev.id === 'string') this.emit({ type: 'message_removed', id: ev.id });
    },
  };

  private async refreshRoster(): Promise<void> {
    const room = this.rooms.current;
    if (!room) return;
    const r = await this.cfg.rooms.listMembers(room.room.id);
    if (!r.ok || this.stopped) return;
    this.roster.replace(r.value);
    for (const p of r.value) this.players.setInfo(p);
  }
}

function endReasonForJoin(code: string): EndReason | null {
  switch (code) {
    case 'room_closed':
      return 'room_closed';
    case 'banned':
      return 'banned';
    case 'room_full':
    case 'room_locked':
    case 'not_allowed':
    case 'not_found':
    case 'forbidden':
    case 'not_signed_in':
      return 'removed';
    default:
      return null;
  }
}

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i += 1) h = (h * 31 + s.charCodeAt(i)) | 0;
  return h;
}
