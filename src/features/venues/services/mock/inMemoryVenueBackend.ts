import { computeVenueAvailability } from '../../engine/venue-core/availability.ts';
import { EventBus, type VenueEvent } from '../../engine/venue-core/events.ts';
import type {
  JoinOptions,
  ModerationAction,
  RoomChatPort,
  RoomSummary,
  VenuePresenceService,
  VenueRoomService,
} from '../../engine/venue-core/ports.ts';
import { fail, ok, type Result } from '../../engine/venue-core/result.ts';
import type { VenueRuntime } from '../../engine/venue-core/runtime.ts';
import type {
  DataSourceInfo,
  ParticipantIdentity,
  PhaseId,
  RoleId,
  RoomConfigInput,
  RoomId,
  RoomView,
  UserId,
  VenueTypeId,
  ZoneId,
} from '../../engine/venue-core/types.ts';
import { PresenceTracker, type PresenceState } from '../../engine/venue-presence/tracker.ts';
import type { VenueRegistry } from '../../engine/venue-registry/registry.ts';
import { VenueRoom } from '../../engine/venue-room/room.ts';
import { SIMULATED_NAMES } from './names.ts';
import { translate } from '../../../../core/i18n/translate.ts';

export const MOCK_DATA_SOURCE: DataSourceInfo = { source: 'mock', simulated: true };

export interface InMemoryBackendOptions {
  registry: VenueRegistry;
  runtime: VenueRuntime;
  presence: PresenceTracker;
  chat?: RoomChatPort;
}

export interface SeedRoomSpec {
  venueTypeId: VenueTypeId;
  title: string;
  capacity: number;
  /** Total participants including the simulated host. */
  participants: number;
  /** Optional role assignments done by the simulated host, as `[roleId, count]`. */
  roles?: readonly [RoleId, number][];
  /** Optional phases to walk through, in order. */
  phases?: readonly PhaseId[];
}

/**
 * In-memory implementation of the room service for the demo.
 *
 * It runs the REAL room rules (`VenueRoom`) but everything lives inside this
 * app instance: nothing is shared with other devices, and the seeded
 * participants are SIMULATED. Every result is tagged `dataSource: mock`, so
 * UIs never present these numbers as real online users.
 */
export class InMemoryVenueBackend implements VenueRoomService, VenuePresenceService {
  readonly dataSource: DataSourceInfo = MOCK_DATA_SOURCE;

  private readonly rooms = new Map<RoomId, VenueRoom>();
  private readonly listeners = new Set<() => void>();
  private readonly bus = new EventBus<VenueEvent>();
  private readonly registry: VenueRegistry;
  private readonly runtime: VenueRuntime;
  private readonly tracker: PresenceTracker;
  private readonly chat?: RoomChatPort;

  constructor(options: InMemoryBackendOptions) {
    this.registry = options.registry;
    this.runtime = options.runtime;
    this.tracker = options.presence;
    this.chat = options.chat;
    this.bus.subscribe(() => this.notify());
  }

  // ---- seeding (simulated data) ------------------------------------------

  /** Creates rooms full of SIMULATED participants through the normal engine rules. */
  seed(specs: readonly SeedRoomSpec[]): void {
    for (const spec of specs) {
      const definition = this.registry.get(spec.venueTypeId);
      if (!definition) continue;
      const host = this.simulatedIdentity(spec.title, 0);
      const created = VenueRoom.create(
        definition,
        { host, config: { title: spec.title, capacity: spec.capacity, autoCloseWhenEmpty: false }, id: `demo-${spec.venueTypeId}-${this.rooms.size + 1}` },
        { runtime: this.runtime, bus: this.bus },
      );
      if (!created.ok) continue;
      const room = created.value;
      for (let i = 1; i < spec.participants; i += 1) room.join(this.simulatedIdentity(spec.title, i));
      const hostId = host.userId;
      let cursor = 1;
      for (const [roleId, count] of spec.roles ?? []) {
        for (let n = 0; n < count; n += 1, cursor += 1) room.assignRole(hostId, `sim-${slug(spec.title)}-${cursor}`, roleId);
      }
      for (const phase of spec.phases ?? []) room.setPhase(hostId, phase);
      this.rooms.set(room.id, room);
    }
    this.notify();
  }

  private simulatedIdentity(title: string, index: number): ParticipantIdentity {
    const userId = `sim-${slug(title)}-${index}`;
    const name = SIMULATED_NAMES[(index * 7 + title.length) % SIMULATED_NAMES.length] ?? 'Guest';
    return { userId, displayName: name, avatar: { userId, avatarId: null }, simulated: true };
  }

  // ---- queries ------------------------------------------------------------

  async listRooms(venueTypeId?: VenueTypeId): Promise<RoomSummary[]> {
    this.reapDisconnected();
    return [...this.rooms.values()]
      .filter((room) => room.status !== 'closed' && (!venueTypeId || room.definition.id === venueTypeId))
      .map((room) => this.summary(room));
  }

  async getRoom(roomId: RoomId): Promise<RoomView | null> {
    this.reapDisconnected();
    const room = this.rooms.get(roomId);
    return room ? this.view(room) : null;
  }

  async recentEvents(roomId: RoomId, limit = 30): Promise<VenueEvent[]> {
    return this.rooms.get(roomId)?.events(limit) ?? [];
  }

  /** Availability per venue, using the same rules the UI shows. */
  async availability() {
    this.reapDisconnected();
    const snapshots = [...this.rooms.values()].map((r) => r.snapshot());
    return new Map(
      this.registry.list().map((definition) => [
        definition.id,
        computeVenueAvailability(definition, snapshots, this.registry.getGate(definition.id), this.dataSource),
      ]),
    );
  }

  // ---- lifecycle ----------------------------------------------------------

  async createRoom(venueTypeId: VenueTypeId, host: ParticipantIdentity, config?: RoomConfigInput): Promise<Result<RoomView>> {
    const gate = this.gateFor(venueTypeId);
    if (!gate.ok) return gate;
    const definition = this.registry.get(venueTypeId);
    if (!definition) return fail('unknown-venue', translate('venues.inMemoryVenueBackend.unknownVenue', { venueTypeId }));
    this.leaveOtherRooms(host.userId);
    const created = VenueRoom.create(definition, { host, config }, { runtime: this.runtime, bus: this.bus });
    if (!created.ok) return created;
    const room = created.value;
    this.rooms.set(room.id, room);
    this.trackIfReal(room.id, host);
    await this.attachChat(room);
    this.notify();
    return ok(this.view(room));
  }

  async joinRoom(roomId: RoomId, identity: ParticipantIdentity, options?: JoinOptions): Promise<Result<RoomView>> {
    const room = this.rooms.get(roomId);
    if (!room || room.status === 'closed') return fail('room-not-found', translate('venues.inMemoryVenueBackend.roomLongerExists'));
    const gate = this.gateFor(room.definition.id);
    if (!gate.ok) return gate;
    if (!room.hasParticipant(identity.userId)) this.leaveOtherRooms(identity.userId, roomId);
    const joined = room.join(identity, options);
    if (!joined.ok) return joined;
    this.trackIfReal(roomId, identity);
    this.notify();
    return ok(this.view(room));
  }

  async leaveRoom(roomId: RoomId, userId: UserId): Promise<Result<RoomView | null>> {
    const room = this.rooms.get(roomId);
    if (!room) return fail('room-not-found', translate('venues.inMemoryVenueBackend.roomLongerExists'));
    const left = room.leave(userId);
    if (!left.ok) return left;
    this.tracker.untrack(roomId, userId);
    return ok(this.afterChange(room));
  }

  // ---- commands -----------------------------------------------------------

  async assignRole(roomId: RoomId, actorId: UserId, targetId: UserId, roleId: RoleId): Promise<Result<RoomView>> {
    return this.command(roomId, (room) => room.assignRole(actorId, targetId, roleId));
  }

  async moderate(roomId: RoomId, actorId: UserId, action: ModerationAction): Promise<Result<RoomView | null>> {
    const room = this.rooms.get(roomId);
    if (!room) return fail('room-not-found', translate('venues.inMemoryVenueBackend.roomLongerExists'));
    let outcome: Result<unknown>;
    switch (action.type) {
      case 'kick': outcome = room.kick(actorId, action.targetId); break;
      case 'ban': outcome = room.ban(actorId, action.targetId); break;
      case 'unban': outcome = room.unban(actorId, action.targetId); break;
      case 'mute': outcome = room.mute(actorId, action.targetId); break;
      case 'unmute': outcome = room.unmute(actorId, action.targetId); break;
      case 'lock': outcome = room.lock(actorId); break;
      case 'unlock': outcome = room.unlock(actorId); break;
      case 'close': outcome = room.close(actorId); break;
    }
    if (!outcome.ok) return outcome;
    if ((action.type === 'kick' || action.type === 'ban')) this.tracker.untrack(roomId, action.targetId);
    return ok(this.afterChange(room));
  }

  async setPhase(roomId: RoomId, actorId: UserId, phaseId: PhaseId): Promise<Result<RoomView>> {
    return this.command(roomId, (room) => room.setPhase(actorId, phaseId));
  }

  async moveToZone(roomId: RoomId, userId: UserId, zoneId: ZoneId): Promise<Result<RoomView>> {
    return this.command(roomId, (room) => room.moveToZone(userId, zoneId));
  }

  async interact(roomId: RoomId, actorId: UserId, interactionId: string, targetId?: UserId): Promise<Result<VenueEvent>> {
    const room = this.rooms.get(roomId);
    if (!room) return fail('room-not-found', translate('venues.inMemoryVenueBackend.roomLongerExists'));
    return room.interact(actorId, interactionId, targetId);
  }

  // ---- presence -----------------------------------------------------------

  async track(roomId: RoomId, userId: UserId): Promise<void> {
    this.tracker.track(roomId, userId, this.rooms.get(roomId)?.getParticipant(userId)?.zoneId ?? null);
  }
  async heartbeat(roomId: RoomId, userId: UserId): Promise<void> {
    this.tracker.heartbeat(roomId, userId);
  }
  async untrack(roomId: RoomId, userId: UserId): Promise<void> {
    this.tracker.untrack(roomId, userId);
  }
  async list(roomId: RoomId): Promise<PresenceState[]> {
    return this.tracker.list(roomId);
  }

  /** Removes real (non-simulated) users whose heartbeats stopped. */
  reapDisconnected(): void {
    for (const change of this.tracker.sweep()) {
      if (change.to !== 'disconnected') continue;
      const room = this.rooms.get(change.roomId);
      this.tracker.untrack(change.roomId, change.userId);
      if (room?.hasParticipant(change.userId)) {
        room.leave(change.userId);
        this.afterChange(room);
      }
    }
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  // ---- internals ----------------------------------------------------------

  private gateFor(venueTypeId: VenueTypeId): Result<true> {
    if (!this.registry.has(venueTypeId)) return fail('unknown-venue', translate('venues.inMemoryVenueBackend.unknownVenue', { venueTypeId }));
    const gate = this.registry.getGate(venueTypeId);
    return gate.available ? ok(true) : fail('venue-unavailable', gate.reason ?? translate('venues.inMemoryVenueBackend.venueUnavailable'));
  }

  /** A person is in one venue room at a time: joining another leaves the previous one. */
  private leaveOtherRooms(userId: UserId, exceptRoomId?: RoomId): void {
    for (const room of this.rooms.values()) {
      if (room.id === exceptRoomId || !room.hasParticipant(userId)) continue;
      room.leave(userId);
      this.tracker.untrack(room.id, userId);
      this.afterChange(room);
    }
  }

  private trackIfReal(roomId: RoomId, identity: ParticipantIdentity): void {
    if (!identity.simulated) this.tracker.track(roomId, identity.userId, this.rooms.get(roomId)?.getParticipant(identity.userId)?.zoneId ?? null);
  }

  private async attachChat(room: VenueRoom): Promise<void> {
    if (!this.chat || !room.definition.features.textChat) return;
    try {
      room.setChatChannel(await this.chat.ensureRoomChannel(room.id, room.config.title));
    } catch {
      // Chat module unavailable: the room simply has no text channel.
    }
  }

  private async command<T>(roomId: RoomId, run: (room: VenueRoom) => Result<T>): Promise<Result<RoomView>> {
    const room = this.rooms.get(roomId);
    if (!room) return fail('room-not-found', translate('venues.inMemoryVenueBackend.roomLongerExists'));
    const result = run(room);
    if (!result.ok) return result;
    this.notify();
    return ok(this.view(room));
  }

  /** Drops closed rooms (nobody can use them) and returns the view of an open one. */
  private afterChange(room: VenueRoom): RoomView | null {
    this.notify();
    if (room.status === 'closed') {
      this.rooms.delete(room.id);
      return null;
    }
    return this.view(room);
  }

  private view(room: VenueRoom): RoomView {
    return { ...room.snapshot(), dataSource: this.dataSource };
  }

  private summary(room: VenueRoom): RoomSummary {
    const s = room.snapshot();
    return {
      id: s.id,
      venueTypeId: s.venueTypeId,
      title: s.config.title,
      status: s.status,
      participantCount: s.participantCount,
      simulatedCount: s.simulatedCount,
      capacity: s.capacity,
      phase: s.phase,
      hostId: s.hostId,
      dataSource: this.dataSource,
    };
  }

  private notify(): void {
    for (const listener of [...this.listeners]) listener();
  }
}

function slug(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '-');
}
