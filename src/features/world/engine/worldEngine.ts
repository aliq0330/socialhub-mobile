import { AnimationController } from './animation.ts';
import { ConnectionManager, type ConnectionEffect, type ConnectionEvent, type ConnectionOptions, type EndReason } from './connection.ts';
import { EmoteGate, getEmote, type PlayerAnimation } from '../../../shared/venue/emotes.ts';
import { isWalkable, nearestInteractionPoint, resolveCollisions } from './layout.ts';
import { findSeatPath, isOpen, nearestOpen, pathNear, SEAT_REACH_FAR } from './pathfinding.ts';
import { createPlayerState, NO_INPUT, seatToOffer, sitAt, sitDown, standUp, stepPlayer, WALK_SPEED, type MoveInput } from './movement.ts';
import { canUseSeat, seatStates, type SeatState, type SeatUser } from './seating.ts';
import { PlayerManager, type HeldClip, type RenderPlayer } from './playerManager.ts';
import type { ControlEvent, HomeHint, JoinedRoom, PresenceMember, TransportHandlers, TransportStatus, WorldRoomService, WorldTransport } from './ports.ts';
import { Roster } from './presence.ts';
import { animationForMovement, PROTOCOL_VERSION, isEmotePacket } from './protocol.ts';
import { readClock, type RoomClock } from './roomClock.ts';
import { RoomManager } from './roomManager.ts';
import { MAX_ROUTE_POINTS } from './route.ts';
import { systemScheduler, type Scheduler } from './scheduler.ts';
import { DEFAULT_SYNC, MoveReceiver, MoveSender, type SyncOptions } from './sync.ts';
import type { InteractionPoint, PlayerInfo, PlayerState, Vec2, WorldLayout } from './types.ts';
import { translate } from '../../../core/i18n/translate.ts';

export type WorldEngineEvent =
  | { type: 'connection'; state: 'connected' | 'reconnecting' | 'offline' }
  | { type: 'player_joined'; player: PlayerInfo }
  | { type: 'player_left'; userId: string }
  | { type: 'emote'; userId: string; emoteId: string; self: boolean }
  | { type: 'ended'; reason: EndReason }
  | { type: 'host_changed'; hostId: string | null }
  | { type: 'clock'; clock: RoomClock }
  | { type: 'message_removed'; id: string }
  | { type: 'home'; hint: HomeHint }
  /** Without a body: how many watch, and an emote of one of them. */
  | { type: 'watchers'; count: number }
  | { type: 'watch_emote'; userId: string; emoteId: string }
  /** The server's number of the last change of the seats. */
  | { type: 'rev'; rev: number }
  | { type: 'notice'; code: 'emote_blocked' | 'seat_unavailable' | 'seat_taken' | 'seat_reserved' | 'rate_limited'; message: string };

/** A building with storeys (homes): one layout per storey, all with the same bounds, and the rule that takes a person from one to the next (stairs). */
export interface Building {
  layouts: readonly WorldLayout[];
  levelAfter(level: number, x: number, z: number): number;
}

export interface WorldEngineConfig {
  layout: WorldLayout;
  /** Storeys; `layout` is then the ground floor. */
  building?: Building;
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
  /** The free seat you stand beside (id), or null: the "Sit" button shows only then. Null while you sit. */
  nearbySeatId: string | null;
  /** Who sits where and which seats you may take: free, taken, reserved for the ceremony party, or yours. */
  seats: SeatState[];
  connection: 'connected' | 'reconnecting' | 'offline';
  ended: EndReason | null;
}

/**
 * Where somebody is and what they do while a ceremony leads them (docs/PLACES.md section 7). Everybody calculates it from the same clock, so nothing of it is
 * sent; the own place still goes out like any other, for apps that do not know the ceremony.
 */
export interface StagePose {
  x: number;
  z: number;
  rot: number;
  /** Who sits is drawn on the seat that is nearest to them. */
  movement: 'idle' | 'walk' | 'sit';
  animation?: PlayerAnimation;
  held?: HeldClip | null;
}
export type Stage = (userId: string, now: number) => StagePose | null;

/**
 * The renderer-independent world: local movement, remote interpolation, sync, presence, interactions and the
 * connection lifecycle. A renderer (2D today, 3D later) only calls `tick()` and reads `getRenderState()`.
 */
export class WorldEngine {
  private building: Building;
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
  /** A walk to a seat the player tapped: the way (waypoints) and how long it has been stuck. */
  private autoWalk: { seatId: string | null; path: Vec2[]; stuck: number; startedAt: number; /** The room knows the way. */ told: boolean } | null = null;
  /** The room still draws me on the way I announced. */
  private announced = false;
  private lastTick = 0;
  private emoteSeq = 0;
  private cancelRetry: (() => void) | null = null;
  private cancelHeartbeat: (() => void) | null = null;
  private stopped = false;
  private hostId: string | null;
  private opening = false;
  private pendingEnd: EndReason | null = null;
  private stage: Stage | null = null;
  /** I am a spectator: I walk on my own phone only, nobody sees me. */
  readonly watching: boolean;
  watchers = 0;
  /** How long the room stays open, as the server said last. */
  clock: RoomClock | null = null;

  constructor(cfg: WorldEngineConfig) {
    this.cfg = cfg;
    this.building = cfg.building ?? { layouts: [cfg.layout], levelAfter: (l) => l };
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
    this.watching = cfg.joined.watching ?? false;
    this.clock = clockOf(cfg.joined, this.now());
    const spawn = cfg.layout.spawnPoints[Math.abs(hash(cfg.self.userId)) % cfg.layout.spawnPoints.length]!;
    // two who come in through the same door do not stand in each other
    const h = Math.abs(hash(`${cfg.self.userId}:door`));
    const x = spawn.x + ((h % 10) / 9 - 0.5) * 1.1;
    const z = spawn.z + ((Math.floor(h / 10) % 10) / 9 - 0.5) * 1.1;
    const free = isWalkable(cfg.layout, x, z) && Math.hypot(x - spawn.x, z - spawn.z) < 1;
    this.local = createPlayerState(cfg.self.userId, free ? { ...spawn, x, z } : spawn);
    this.lastTick = this.now();
  }

  /** The layout the local player walks on: of a building, the storey they are on. */
  get layout(): WorldLayout {
    return this.building.layouts[this.local?.level ?? 0] ?? this.building.layouts[0]!;
  }

  /** The house was rebuilt while people are in it: everyone stays where they are, or steps to the nearest free spot. */
  setBuilding(b: Building): void {
    this.building = b;
    this.autoWalk = null;
    const level = Math.min(this.local.level ?? 0, b.layouts.length - 1);
    const next: PlayerState = { ...this.local, ...(level ? { level } : { level: 0 }) };
    const seat = next.movement === 'sit' ? this.layout.seats.find((s) => s.id === next.seatId) : undefined;
    if (seat) this.local = { ...next, x: seat.x, z: seat.z, rot: seat.rot };
    else {
      const stood: PlayerState = { ...next, movement: 'idle', seatId: null };
      const layout = b.layouts[level]!;
      const at = isWalkable(layout, stood.x, stood.z) ? stood : resolveCollisions(layout, stood.x, stood.z);
      const spot = isWalkable(layout, at.x, at.z) ? { x: at.x, z: at.z, level } : { ...b.layouts[0]!.spawnPoints[0]!, level: 0 };
      this.local = { ...stood, x: spot.x, z: spot.z, level: spot.level };
    }
    this.flush(true);
  }

  /** Tells the room that the home changed (the change itself is already in the database). */
  announceHome(hint: Omit<HomeHint, 'type'>): void {
    this.cfg.transport.sendControl({ type: 'home', ...hint });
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
    if (this.connection.isLive && !this.watching) {
      // The character stays for a while where it is; it must not freeze in the middle of a step.
      if (this.local.movement !== 'sit') this.local = { ...this.local, movement: 'idle' };
      const pkt = this.sender.poll(this.now(), this.local, true);
      if (pkt) this.cfg.transport.sendAway?.(pkt);
    }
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

  /** Lets a ceremony lead people; null gives everybody their own feet back. */
  setStage(stage: Stage | null): void {
    this.stage = stage;
  }

  setInput(input: MoveInput): void {
    this.input = input;
  }

  /** The local player as the seating rules see them (the host and the moderators may use ceremony seats). */
  private seatUser(): SeatUser {
    const me = this.roster.get(this.selfInfo.userId);
    return { isHost: this.hostId === this.selfInfo.userId || !!(me?.isHost ?? this.selfInfo.isHost), isModerator: !!(me?.isModerator ?? this.selfInfo.isModerator) };
  }

  sit(): boolean {
    if (this.watching) return false;
    this.autoWalk = null;
    const who = this.seatUser();
    const taken = this.players.takenSeats();
    const r = sitDown(this.layout, this.local, taken, who);
    if (!r) {
      const reserved = this.local.movement !== 'sit' && sitDown(this.layout, this.local, taken, null) !== null;
      this.emit(
        reserved
          ? { type: 'notice', code: 'seat_reserved', message: translate('multiplayer.worldEngine.seatReserved') }
          : { type: 'notice', code: 'seat_unavailable', message: translate('multiplayer.worldEngine.freeSeatNearby') },
      );
      return false;
    }
    this.local = r.state;
    this.anim.cancel();
    this.flush(true);
    return true;
  }

  /**
   * Walks to a seat (around walls and furniture) and sits on it: what a tap on a chair does. Taking the joystick cancels the walk.
   * Returns false, with a notice, when the seat is taken, reserved for the ceremony party, or cannot be reached.
   */
  goToSeat(seatId: string): boolean {
    // a spectator sits nowhere but before a film, and only on their own screen
    if (this.watching && this.cfg.joined.room.venueId !== 'cinema-hall') return false;
    const seat = this.layout.seats.find((s) => s.id === seatId);
    if (!seat) return false;
    if (this.local.movement === 'sit' && this.local.seatId === seatId) return false;
    if (this.players.takenSeats().has(seatId)) {
      this.emit({ type: 'notice', code: 'seat_taken', message: translate('multiplayer.worldEngine.seatTaken') });
      return false;
    }
    if (!canUseSeat(seat, this.seatUser())) {
      this.emit({ type: 'notice', code: 'seat_reserved', message: translate('multiplayer.worldEngine.seatReserved') });
      return false;
    }
    if (this.local.movement === 'sit') this.local = standUp(this.layout, this.local);
    const near = sitAt(this.layout, this.local, seatId, this.players.takenSeats(), this.seatUser());
    if (near.ok) {
      this.autoWalk = null;
      this.local = near.state;
      this.anim.cancel();
      this.flush(true);
      return true;
    }
    const path = findSeatPath(this.layout, this.local, seat);
    if (!path) {
      this.autoWalk = null;
      this.emit({ type: 'notice', code: 'seat_unavailable', message: translate('multiplayer.worldEngine.seatUnreachable') });
      return false;
    }
    this.autoWalk = { seatId, path, stuck: 0, startedAt: this.now(), told: false };
    this.anim.cancel();
    return true;
  }

  /**
   * Walks to a thing without chairs (a machine, a table one stands at): to the nearest free floor within `reach` of its middle. False when there is no way,
   * or when one is there already.
   */
  goNear(x: number, z: number, reach: number): boolean {
    if (this.local.movement !== 'sit' && Math.hypot(this.local.x - x, this.local.z - z) <= reach) return false;
    if (this.local.movement === 'sit') this.local = standUp(this.layout, this.local);
    const path = pathNear(this.layout, this.local, { x, z }, reach);
    if (!path) return false;
    this.autoWalk = { seatId: null, path, stuck: 0, startedAt: this.now(), told: false };
    this.anim.cancel();
    return true;
  }

  /** True while the player walks to a tapped seat. */
  get walkingToSeat(): string | null {
    return this.autoWalk?.seatId ?? null;
  }

  /** The joystick input that follows the planned way to the seat, or null when the walk is over (arrived, blocked, or the seat was taken). */
  private autoInput(dt: number): MoveInput | null {
    const aw = this.autoWalk!;
    if (aw.seatId === null) {
      while (aw.path.length > 0 && Math.hypot(aw.path[0]!.x - this.local.x, aw.path[0]!.z - this.local.z) < 0.04) aw.path.shift();
      const to = aw.path[0];
      if (!to || this.now() - aw.startedAt > 30_000) {
        this.autoWalk = null;
        return null;
      }
      return this.toward(to, dt);
    }
    const seatId = aw.seatId;
    const seat = this.layout.seats.find((s) => s.id === seatId);
    const give = (code: 'seat_taken' | 'seat_unavailable', key: 'seatTaken' | 'seatUnreachable') => {
      this.autoWalk = null;
      this.emit({ type: 'notice', code, message: translate(`multiplayer.worldEngine.${key}`) });
      return null;
    };
    if (!seat || this.now() - aw.startedAt > 30_000) return give('seat_unavailable', 'seatUnreachable');
    if (this.players.takenSeats().has(seatId)) return give('seat_taken', 'seatTaken');
    const last = aw.path[aw.path.length - 1];
    if (!last) return give('seat_unavailable', 'seatUnreachable');
    if (aw.path.length <= 1 && Math.hypot(last.x - this.local.x, last.z - this.local.z) < 0.04) {
      const r = sitAt(this.layout, this.local, seatId, this.players.takenSeats(), this.seatUser(), SEAT_REACH_FAR);
      this.autoWalk = null;
      if (r.ok) {
        this.local = r.state;
        this.anim.cancel();
        this.flush(true);
      }
      return null;
    }
    while (aw.path.length > 1 && Math.hypot(aw.path[0]!.x - this.local.x, aw.path[0]!.z - this.local.z) < 0.04) aw.path.shift();
    const target = aw.path[0];
    if (!target) return give('seat_unavailable', 'seatUnreachable');
    return this.toward(target, dt);
  }

  private toward(target: Vec2, dt: number): MoveInput {
    const dx = target.x - this.local.x;
    const dz = target.z - this.local.z;
    const d = Math.hypot(dx, dz);
    // slow down on the last step so the player lands exactly on the waypoint instead of circling it
    const m = Math.min(1, d / Math.max(1e-6, WALK_SPEED * dt));
    return { dx: (dx / d) * m, dz: (dz / d) * m };
  }

  stand(): void {
    if (this.local.movement !== 'sit') return;
    this.local = standUp(this.layout, this.local);
    this.flush(true);
  }

  /** Plays an emote locally and tells the room. Returns false when blocked (unknown, cooldown, spam). */
  emote(id: string): boolean {
    const t = this.now();
    // A spectator has no body to dance with.
    if (this.watching && getEmote(id)?.kind !== 'reaction') return false;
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

  /** I have closed the room for everybody (the backend already did): the others hear it now, not at their next heartbeat, and my own visit ends. */
  closed(): void {
    if (this.stopped) return;
    this.cfg.transport.sendControl({ type: 'room_closed' });
    this.run({ type: 'end', reason: 'room_closed', now: this.now() });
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
    const led = this.stage?.(this.selfInfo.userId, t);
    if (led) {
      this.autoWalk = null;
      this.local = { ...this.local, x: led.x, z: led.z, rot: led.rot, movement: led.movement, seatId: null };
      this.flush(false);
      return;
    }
    if (this.local.movement === 'sit' && (Math.abs(this.input.dx) > 0.2 || Math.abs(this.input.dz) > 0.2)) this.local = standUp(this.layout, this.local, this.input);
    let input = this.input;
    if (this.autoWalk) {
      if (Math.abs(input.dx) > 0.2 || Math.abs(input.dz) > 0.2) this.autoWalk = null;
      else if (dt > 0) {
        const before = { x: this.local.x, z: this.local.z };
        const auto = this.autoInput(dt);
        if (auto) {
          input = auto;
          this.local = this.climb(stepPlayer(this.layout, this.local, input, dt));
          if (Math.hypot(this.local.x - before.x, this.local.z - before.z) < 1e-4 && this.autoWalk) {
            this.autoWalk.stuck += 1;
            if (this.autoWalk.stuck > 10) {
              this.autoWalk = null;
              this.emit({ type: 'notice', code: 'seat_unavailable', message: translate('multiplayer.worldEngine.seatUnreachable') });
            }
          } else if (this.autoWalk) this.autoWalk.stuck = 0;
          if (this.local.movement === 'walk' || this.local.movement === 'run') this.anim.cancel();
          this.flush(false);
          return;
        }
      }
    }
    const before = this.local;
    this.local = this.climb(stepPlayer(this.layout, this.local, input, dt));
    this.freeIfCaught(before, input, dt);
    if (this.local.movement === 'walk' || this.local.movement === 'run') this.anim.cancel();
    this.flush(false);
  }

  /** Pushed against for this long without getting anywhere (seconds). */
  private pushed = 0;

  /** Nobody stays caught in the furniture, however they got there: whoever pushes and has no way out is put on the nearest open floor. */
  private freeIfCaught(before: PlayerState, input: MoveInput, dt: number): void {
    const wants = Math.hypot(input.dx, input.dz) > 0.2 && this.local.movement !== 'sit';
    const got = Math.hypot(this.local.x - before.x, this.local.z - before.z) > 0.2 * WALK_SPEED * dt;
    this.pushed = wants && (!got || !isWalkable(this.layout, this.local.x, this.local.z)) ? this.pushed + dt : 0;
    if (this.pushed < 0.5) return;
    this.pushed = 0;
    if (isOpen(this.layout, this.local.x, this.local.z)) return;
    const out = nearestOpen(this.layout, this.local.x, this.local.z);
    if (out) this.local = { ...this.local, x: out.x, z: out.z };
  }

  /** Halfway up the stairs a person belongs to the next storey. */
  private climb(p: PlayerState): PlayerState {
    const level = this.building.levelAfter(p.level ?? 0, p.x, p.z);
    return level === (p.level ?? 0) ? p : { ...p, level };
  }

  private flush(force: boolean): void {
    if (!this.connection.isLive || this.watching) return;
    const walk = this.autoWalk;
    // A walk by itself is announced once; everybody draws it. (Not on stairs: the way there has no storeys.)
    if (walk && walk.path.length > 0 && walk.path.length <= MAX_ROUTE_POINTS && this.building.layouts.length === 1) {
      if (walk.told && !force) return;
      walk.told = true;
      this.announced = true;
      const pkt = this.sender.poll(this.now(), { ...this.local, movement: 'walk', seatId: null }, true, walk.path);
      if (pkt) this.cfg.transport.sendMove(pkt);
      return;
    }
    const pkt = this.sender.poll(this.now(), this.local, force || this.announced);
    this.announced = false;
    if (pkt) this.cfg.transport.sendMove(pkt);
  }

  getRenderState(): RenderState {
    const t = this.now();
    const self: RenderPlayer = { ...this.local, animation: this.anim.resolve(this.local.movement, t), info: this.selfInfo, isSelf: true, reaction: this.anim.reaction(t), ...(this.watching ? { ghost: true } : {}) };
    const led = this.stage;
    const lead = (p: RenderPlayer): RenderPlayer => {
      const s = led?.(p.userId, t);
      return s ? { ...p, x: s.x, z: s.z, rot: s.rot, movement: s.movement, seatId: null, animation: s.animation ?? animationForMovement(s.movement), held: s.held ?? null } : p;
    };
    return {
      self: led ? lead(self) : self,
      others: led ? this.players.render(t).map(lead) : this.players.render(t),
      nearbyInteraction: this.nearbyInteraction(),
      nearbySeatId: (this.watching ? null : seatToOffer(this.layout, this.local, this.players.takenSeats(), this.seatUser())?.id) ?? null,
      seats: seatStates(this.layout, this.players.takenSeats(), this.local.movement === 'sit' ? this.local.seatId : null, this.seatUser()),
      connection: this.connection.publicState,
      ended: this.connection.endReason,
    };
  }

  get playerCount(): number {
    return this.players.count + (this.watching ? 0 : 1);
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
      await this.cfg.transport.open(room.room.id, { userId: this.selfInfo.userId, epoch: this.sender.epoch, watching: this.watching }, this.handlers);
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

  /** Asks the server now instead of at the next heartbeat (more time was bought, a match has ended). */
  refresh(): void {
    if (!this.stopped && this.connection.isLive) void this.beat();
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
      if (r.watchers !== undefined) this.countWatchers(r.watchers);
      if (r.rev !== undefined) this.emit({ type: 'rev', rev: r.rev });
      if (r.clock) {
        this.clock = r.clock;
        this.emit({ type: 'clock', clock: r.clock });
      }
    }
  }

  private countWatchers(n: number): void {
    if (n === this.watchers) return;
    this.watchers = n;
    this.emit({ type: 'watchers', count: n });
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
      const { joined, left, returned } = this.players.syncPresence(members, (id) => this.roster.get(id));
      for (const id of left) {
        this.receiver.forget(id);
        this.emit({ type: 'player_left', userId: id });
      }
      for (const id of joined) {
        this.emit({ type: 'player_joined', player: this.roster.getOrUnknown(id) });
        if (!this.roster.get(id)) void this.refreshRoster();
      }
      // A newcomer needs to see us immediately, not at the next heartbeat.
      if (joined.length > 0 || returned) this.flush(true);
    },
    onMove: (raw: unknown) => {
      if (this.stopped) return;
      const t = this.now();
      const m = this.receiver.accept(raw, t, (id) => this.players.has(id));
      if (m) this.players.applyMove(m.userId, { ...m.state, seatId: m.state.seatId }, t, m.route);
    },
    onEmote: (raw: unknown) => {
      if (this.stopped || !isEmotePacket(raw) || raw.u === this.selfInfo.userId || !this.players.has(raw.u)) return;
      if (!this.receiver.acceptSequence(raw.u, raw.e, raw.s, 'emote')) return;
      if (this.players.applyEmote(raw.u, raw.a, this.now())) this.emit({ type: 'emote', userId: raw.u, emoteId: raw.a, self: false });
    },
    onWatchers: (n: number) => {
      if (!this.stopped) this.countWatchers(n);
    },
    onWatchEmote: (raw: unknown) => {
      if (this.stopped || !isEmotePacket(raw) || raw.u === this.selfInfo.userId || !getEmote(raw.a)) return;
      this.emit({ type: 'watch_emote', userId: raw.u, emoteId: raw.a });
    },
    onAsked: () => this.flush(true),
    onControl: (ev: ControlEvent) => {
      if (this.stopped) return;
      if (ev.type === 'kicked' && ev.userId === this.selfInfo.userId) this.run({ type: 'end', reason: 'kicked', now: this.now() });
      else if (ev.type === 'room_closed') this.run({ type: 'end', reason: 'closed_by_host', now: this.now() });
      else if (ev.type === 'message_removed' && typeof ev.id === 'string') this.emit({ type: 'message_removed', id: ev.id });
      else if (ev.type === 'home' && (ev.what === 'plan' || ev.what === 'state')) this.emit({ type: 'home', hint: ev });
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

/** What the room's own row says until the first heartbeat, which also brings the server's clock. */
function clockOf(j: JoinedRoom, now: number): RoomClock | null {
  const r = j.room;
  return readClock({ kind: r.kind, number: r.number, expires_at: r.expiresAt, closing_at: r.closingAt }, now) ?? null;
}

function endReasonForJoin(code: string): EndReason | null {
  switch (code) {
    case 'room_closed':
      return 'room_closed';
    case 'banned':
      return 'banned';
    case 'watch_off':
    case 'watch_full':
      return 'watch_off';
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
