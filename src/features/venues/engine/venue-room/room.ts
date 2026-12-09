import { resolveRoomConfig } from '../venue-core/config.ts';
import { EventBus, type VenueEvent, type VenueEventType } from '../venue-core/events.ts';
import { fail, ok, type Result } from '../venue-core/result.ts';
import type { VenueRuntime } from '../venue-core/runtime.ts';
import type {
  ExternalChannelRef,
  Participant,
  ParticipantIdentity,
  Permission,
  PhaseDefinition,
  PhaseId,
  RoleId,
  RoomConfig,
  RoomConfigInput,
  RoomId,
  RoomSnapshot,
  RoomStatus,
  UserId,
  VenueDefinition,
  ZoneDefinition,
  ZoneId,
} from '../venue-core/types.ts';
import { cooldownKey, validateInteraction } from '../venue-interactions/interactions.ts';
import {
  checkRoleAssignment,
  countRoles,
  evaluatePermission,
  getRole,
  hasRoleCapacity,
  pickSuccessor,
} from '../venue-participants/roles.ts';
import { translate } from '../../../../core/i18n/translate.ts';

export interface VenueRoomDeps {
  runtime: VenueRuntime;
  /** Optional shared bus; every event is also kept in the room's own log. */
  bus?: EventBus<VenueEvent>;
}

export interface CreateRoomInput {
  host: ParticipantIdentity;
  config?: RoomConfigInput;
  /** Use a fixed id (e.g. when rebuilding from storage). Generated when omitted. */
  id?: RoomId;
}

export interface JoinRoomOptions {
  roleId?: RoleId;
  zoneId?: ZoneId;
}

const EVENT_LOG_LIMIT = 200;

/**
 * One live instance of a venue type. This class holds the RULES: capacity,
 * roles, permissions, moderation, phases and interactions. It has no I/O, no
 * timers and no rendering, so the same rules can run in tests, in the mock
 * backend, and (later) be mirrored by server-side enforcement.
 *
 * IMPORTANT: on the client these checks are for UX only. In production the
 * authoritative enforcement must live on the server (RLS / edge functions).
 */
export class VenueRoom {
  readonly id: RoomId;
  readonly definition: VenueDefinition;
  readonly createdAt: number;

  private readonly runtime: VenueRuntime;
  private readonly bus?: EventBus<VenueEvent>;
  private readonly roomConfig: RoomConfig;
  private readonly members = new Map<UserId, Participant>();
  private readonly banned = new Set<UserId>();
  private readonly cooldowns = new Map<string, number>();
  private readonly log: VenueEvent[] = [];
  private statusValue: RoomStatus = 'open';
  private phaseValue: PhaseId | null;
  private hostIdValue: UserId | null = null;
  private chatChannel: ExternalChannelRef | null = null;

  private constructor(id: RoomId, definition: VenueDefinition, config: RoomConfig, deps: VenueRoomDeps) {
    this.id = id;
    this.definition = definition;
    this.roomConfig = config;
    this.runtime = deps.runtime;
    this.bus = deps.bus;
    this.createdAt = deps.runtime.now();
    this.phaseValue = definition.phases?.initial ?? null;
  }

  /** Validates configuration, then creates the room with its host already inside. */
  static create(definition: VenueDefinition, input: CreateRoomInput, deps: VenueRoomDeps): Result<VenueRoom> {
    const config = resolveRoomConfig(definition, input.config);
    if (!config.ok) return config;
    const room = new VenueRoom(input.id ?? deps.runtime.newId('room'), definition, config.value, deps);
    const hostRole = getRole(definition, definition.hostRole);
    if (!hostRole) return fail('invalid-definition', translate('venues.room.hostRole', { name: definition.name, hostRole: definition.hostRole }));
    room.record('room.created', input.host.userId, undefined, { venue: definition.id });
    room.addMember(input.host, hostRole.id, room.defaultZoneFor(hostRole.id));
    room.hostIdValue = input.host.userId;
    return ok(room);
  }

  // ---- read model ---------------------------------------------------------

  get config(): RoomConfig {
    return { ...this.roomConfig, settings: { ...this.roomConfig.settings } };
  }
  get status(): RoomStatus {
    return this.statusValue;
  }
  get phase(): PhaseId | null {
    return this.phaseValue;
  }
  get hostId(): UserId | null {
    return this.hostIdValue;
  }
  get size(): number {
    return this.members.size;
  }
  get isFull(): boolean {
    return this.members.size >= this.roomConfig.capacity;
  }
  /** Open, unlocked and with a free slot. */
  get isJoinable(): boolean {
    return this.statusValue === 'open' && !this.isFull;
  }

  getParticipant(userId: UserId): Participant | undefined {
    const p = this.members.get(userId);
    return p ? { ...p } : undefined;
  }
  hasParticipant(userId: UserId): boolean {
    return this.members.has(userId);
  }
  isBanned(userId: UserId): boolean {
    return this.banned.has(userId);
  }
  setChatChannel(channel: ExternalChannelRef): void {
    this.chatChannel = channel;
  }
  events(limit = 50): VenueEvent[] {
    return this.log.slice(-limit);
  }

  snapshot(): RoomSnapshot {
    const participants = [...this.members.values()]
      .map((p) => ({ ...p }))
      .sort(
        (a, b) =>
          (getRole(this.definition, b.roleId)?.rank ?? 0) - (getRole(this.definition, a.roleId)?.rank ?? 0) ||
          a.joinedAt - b.joinedAt,
      );
    const zoneOccupancy: Record<ZoneId, number> = {};
    for (const p of participants) if (p.zoneId) zoneOccupancy[p.zoneId] = (zoneOccupancy[p.zoneId] ?? 0) + 1;
    return {
      id: this.id,
      venueTypeId: this.definition.id,
      config: this.config,
      status: this.statusValue,
      hostId: this.hostIdValue,
      phase: this.phaseValue,
      participants,
      participantCount: participants.length,
      simulatedCount: participants.filter((p) => p.simulated).length,
      capacity: this.roomConfig.capacity,
      roleCounts: countRoles(participants),
      zoneOccupancy,
      bannedCount: this.banned.size,
      chatChannel: this.chatChannel,
      createdAt: this.createdAt,
    };
  }

  // ---- permissions ---------------------------------------------------------

  /**
   * Single place that answers "may this person do X right now?". It accounts
   * for the role, being muted, the room being closed and the current phase.
   */
  check(userId: UserId, permission: Permission): Result<true> {
    return evaluatePermission(
      this.definition,
      { status: this.statusValue, phase: this.phaseValue },
      this.members.get(userId),
      permission,
    );
  }

  canPerform(userId: UserId, permission: Permission): boolean {
    return this.check(userId, permission).ok;
  }

  // ---- join / leave -------------------------------------------------------

  join(identity: ParticipantIdentity, options: JoinRoomOptions = {}): Result<Participant> {
    if (this.statusValue === 'closed') return fail('room-closed', translate('common.shared.roomClosed'));
    if (this.banned.has(identity.userId)) return fail('banned', translate('common.shared.bannedRoom'));
    if (this.members.has(identity.userId)) return fail('already-joined', translate('venues.room.alreadyRoom'));
    if (this.statusValue === 'locked') return fail('room-locked', translate('venues.room.roomLocked'));
    if (this.isFull) return fail('room-full', translate('venues.room.roomFull'));

    const roleId = options.roleId ?? this.definition.defaultRole;
    const role = getRole(this.definition, roleId);
    if (!role) return fail('invalid-role', translate('venues.room.role', { name: this.definition.name, roleId }));
    if (roleId !== this.definition.defaultRole && !role.selectable) {
      return fail('role-unavailable', translate('venues.room.assignedSomeoneRoom', { label: role.label }));
    }
    if (!hasRoleCapacity(role, countRoles(this.members.values()))) {
      return fail('role-full', translate('venues.room.alreadyItsLimit', { label: role.label }));
    }

    const zone = this.resolveZone(roleId, options.zoneId);
    if (!zone.ok) return zone;
    const participant = this.addMember(identity, roleId, zone.value);
    return ok({ ...participant });
  }

  /**
   * Removes a participant. If the host leaves, the host role passes to the next
   * most senior participant; if nobody is left and `autoCloseWhenEmpty` is set,
   * the room closes.
   */
  leave(userId: UserId): Result<{ closed: boolean; newHostId: UserId | null }> {
    if (!this.members.has(userId)) return fail('not-in-room', translate('common.shared.room'));
    this.members.delete(userId);
    this.cooldownsFor(userId).forEach((key) => this.cooldowns.delete(key));
    this.record('participant.left', userId);

    let newHostId: UserId | null = null;
    if (this.hostIdValue === userId) {
      this.hostIdValue = null;
      const successor = pickSuccessor(this.definition, [...this.members.values()]);
      if (successor) {
        this.promoteToHost(successor);
        newHostId = successor.userId;
      }
    }

    let closed = false;
    if (this.members.size === 0 && this.roomConfig.autoCloseWhenEmpty) {
      this.statusValue = 'closed';
      this.record('room.closed', userId, undefined, { reason: 'empty' });
      closed = true;
    }
    return ok({ closed, newHostId });
  }

  // ---- roles and zones ----------------------------------------------------

  assignRole(actorId: UserId, targetId: UserId, roleId: RoleId): Result<Participant> {
    const guard = this.requireOpen();
    if (!guard.ok) return guard;
    const actor = this.members.get(actorId);
    const target = this.members.get(targetId);
    if (!actor) return fail('not-in-room', translate('common.shared.room'));
    if (!target) return fail('invalid-target', translate('venues.room.personRoom'));
    const verdict = checkRoleAssignment({
      definition: this.definition,
      actor,
      target,
      newRoleId: roleId,
      counts: countRoles(this.members.values()),
    });
    if (!verdict.ok) return verdict;
    const previous = target.roleId;
    target.roleId = roleId;
    this.reconcileZone(target);
    this.record('participant.role-changed', actorId, targetId, { from: previous, to: roleId });
    return ok({ ...target });
  }

  /** Host-only: hand the host role to someone else; the old host becomes the default role. */
  transferHost(actorId: UserId, targetId: UserId): Result<true> {
    const guard = this.requireOpen();
    if (!guard.ok) return guard;
    if (this.hostIdValue !== actorId) return fail('permission-denied', translate('venues.room.onlyHostTransferHostRole'));
    const target = this.members.get(targetId);
    const actor = this.members.get(actorId);
    if (!target || !actor || targetId === actorId) return fail('invalid-target', translate('venues.room.chooseSomeoneElseRoom'));
    actor.roleId = this.definition.defaultRole;
    this.reconcileZone(actor);
    this.promoteToHost(target);
    return ok(true);
  }

  moveToZone(userId: UserId, zoneId: ZoneId): Result<Participant> {
    const guard = this.requireOpen();
    if (!guard.ok) return guard;
    const p = this.members.get(userId);
    if (!p) return fail('not-in-room', translate('common.shared.room'));
    if (p.zoneId === zoneId) return ok({ ...p });
    const zone = this.resolveZone(p.roleId, zoneId);
    if (!zone.ok) return zone;
    const from = p.zoneId;
    p.zoneId = zone.value;
    this.record('participant.zone-changed', userId, undefined, { from, to: zone.value });
    return ok({ ...p });
  }

  // ---- moderation ---------------------------------------------------------

  kick(actorId: UserId, targetId: UserId): Result<true> {
    const target = this.requireModeration(actorId, targetId);
    if (!target.ok) return target;
    this.members.delete(targetId);
    this.record('participant.kicked', actorId, targetId);
    this.afterRemoval(targetId);
    return ok(true);
  }

  ban(actorId: UserId, targetId: UserId): Result<true> {
    const target = this.requireModeration(actorId, targetId);
    if (!target.ok) return target;
    this.members.delete(targetId);
    this.banned.add(targetId);
    this.record('participant.banned', actorId, targetId);
    this.afterRemoval(targetId);
    return ok(true);
  }

  unban(actorId: UserId, userId: UserId): Result<true> {
    const allowed = this.check(actorId, 'room.moderate');
    if (!allowed.ok) return allowed;
    if (!this.banned.delete(userId)) return fail('invalid-target', translate('venues.room.personBanned'));
    this.record('participant.unbanned', actorId, userId);
    return ok(true);
  }

  mute(actorId: UserId, targetId: UserId): Result<true> {
    const target = this.requireModeration(actorId, targetId);
    if (!target.ok) return target;
    target.value.muted = true;
    this.record('participant.muted', actorId, targetId);
    return ok(true);
  }

  unmute(actorId: UserId, targetId: UserId): Result<true> {
    const target = this.requireModeration(actorId, targetId);
    if (!target.ok) return target;
    target.value.muted = false;
    this.record('participant.unmuted', actorId, targetId);
    return ok(true);
  }

  lock(actorId: UserId): Result<true> {
    return this.setLocked(actorId, true);
  }
  unlock(actorId: UserId): Result<true> {
    return this.setLocked(actorId, false);
  }

  /** Only the host closes a room. Everyone is removed. */
  close(actorId: UserId): Result<true> {
    if (this.statusValue === 'closed') return fail('room-closed', translate('venues.room.roomAlreadyClosed'));
    if (this.hostIdValue !== actorId) return fail('permission-denied', translate('venues.room.onlyHostCloseRoom'));
    this.statusValue = 'closed';
    this.members.clear();
    this.record('room.closed', actorId, undefined, { reason: 'host' });
    return ok(true);
  }

  // ---- phases -------------------------------------------------------------

  availablePhases(): PhaseDefinition[] {
    const current = this.currentPhase();
    if (!current) return [];
    return current.next
      .map((id) => this.definition.phases?.phases.find((p) => p.id === id))
      .filter((p): p is PhaseDefinition => !!p);
  }

  /** Moves the state machine (ceremony steps, movie session, court session...). */
  setPhase(actorId: UserId, phaseId: PhaseId): Result<PhaseId> {
    const guard = this.requireOpen();
    if (!guard.ok) return guard;
    const phases = this.definition.phases;
    if (!phases) return fail('no-phases', translate('venues.room.phases', { name: this.definition.name }));
    const next = phases.phases.find((p) => p.id === phaseId);
    if (!next) return fail('invalid-phase', translate('venues.room.unknownPhase', { phaseId }));
    const allowed = this.check(actorId, next.permission ?? 'phase.control');
    if (!allowed.ok) return allowed;
    const current = this.currentPhase();
    if (!current || !current.next.includes(phaseId)) {
      return fail('invalid-phase-transition', translate('venues.room.cannotGo', { phaseValue: String(this.phaseValue), phaseId }));
    }
    const counts = countRoles(this.members.values());
    const unmet = (next.requires ?? []).find((req) => (counts[req.role] ?? 0) < req.min);
    if (unmet) {
      const label = getRole(this.definition, unmet.role)?.label ?? unmet.role;
      return fail('phase-requirements-unmet', translate('venues.room.needsLeast', { label: next.label, min: unmet.min, label2: label }));
    }
    const from = this.phaseValue;
    this.phaseValue = phaseId;
    this.record('phase.changed', actorId, undefined, { from, to: phaseId });
    return ok(phaseId);
  }

  // ---- interactions ---------------------------------------------------------

  interact(actorId: UserId, interactionId: string, targetId?: UserId): Result<VenueEvent> {
    const guard = this.requireOpen();
    if (!guard.ok) return guard;
    const actor = this.members.get(actorId);
    if (!actor) return fail('not-in-room', translate('common.shared.room'));
    const now = this.runtime.now();
    const key = cooldownKey(actorId, interactionId);
    const verdict = validateInteraction({
      definition: this.definition,
      interactionId,
      actor,
      target: targetId ? this.members.get(targetId) : undefined,
      can: (permission) => this.check(actorId, permission),
      lastUsedAt: this.cooldowns.get(key),
      now,
    });
    if (!verdict.ok) return verdict;
    this.cooldowns.set(key, now);
    return ok(this.record('interaction', actorId, targetId, { interaction: interactionId, zone: actor.zoneId }));
  }

  // ---- internals ------------------------------------------------------------

  private currentPhase(): PhaseDefinition | undefined {
    return this.definition.phases?.phases.find((p) => p.id === this.phaseValue);
  }

  private requireOpen(): Result<true> {
    return this.statusValue === 'closed' ? fail('room-closed', translate('common.shared.roomClosed')) : ok(true);
  }

  private setLocked(actorId: UserId, locked: boolean): Result<true> {
    const allowed = this.check(actorId, 'room.moderate');
    if (!allowed.ok) return allowed;
    this.statusValue = locked ? 'locked' : 'open';
    this.record(locked ? 'room.locked' : 'room.unlocked', actorId);
    return ok(true);
  }

  /** Moderator checks shared by kick/ban/mute: permission, target present, strictly outranked. */
  private requireModeration(actorId: UserId, targetId: UserId): Result<Participant> {
    const allowed = this.check(actorId, 'room.moderate');
    if (!allowed.ok) return allowed;
    const actor = this.members.get(actorId);
    const target = this.members.get(targetId);
    if (!actor) return fail('not-in-room', translate('common.shared.room'));
    if (!target) return fail('invalid-target', translate('venues.room.personRoom'));
    if (actorId === targetId) return fail('invalid-target', translate('venues.room.cannotModerateYourself'));
    const actorRank = getRole(this.definition, actor.roleId)?.rank ?? 0;
    const targetRank = getRole(this.definition, target.roleId)?.rank ?? 0;
    if (actorRank <= targetRank) return fail('permission-denied', translate('venues.room.onlyModeratePeopleRankedBelow'));
    return ok(target);
  }

  private afterRemoval(removedId: UserId): void {
    this.cooldownsFor(removedId).forEach((key) => this.cooldowns.delete(key));
    if (this.members.size === 0 && this.roomConfig.autoCloseWhenEmpty) {
      this.statusValue = 'closed';
      this.record('room.closed', undefined, undefined, { reason: 'empty' });
    }
  }

  private cooldownsFor(userId: UserId): string[] {
    const prefix = `${userId}::`;
    return [...this.cooldowns.keys()].filter((key) => key.startsWith(prefix));
  }

  private addMember(identity: ParticipantIdentity, roleId: RoleId, zoneId: ZoneId | null): Participant {
    const participant: Participant = {
      ...identity,
      roleId,
      zoneId,
      joinedAt: this.runtime.now(),
      muted: false,
    };
    this.members.set(identity.userId, participant);
    this.record('participant.joined', identity.userId, undefined, { role: roleId, zone: zoneId });
    return participant;
  }

  private promoteToHost(participant: Participant): void {
    participant.roleId = this.definition.hostRole;
    this.hostIdValue = participant.userId;
    this.reconcileZone(participant);
    this.record('host.changed', undefined, participant.userId);
  }

  private zoneAllows(zone: ZoneDefinition, roleId: RoleId): boolean {
    return !zone.allowedRoles || zone.allowedRoles.includes(roleId);
  }

  private zoneOccupants(zoneId: ZoneId, excluding?: UserId): number {
    let n = 0;
    for (const p of this.members.values()) if (p.zoneId === zoneId && p.userId !== excluding) n += 1;
    return n;
  }

  private zoneHasRoom(zone: ZoneDefinition, excluding?: UserId): boolean {
    return zone.capacity === undefined || this.zoneOccupants(zone.id, excluding) < zone.capacity;
  }

  /** Default zone for a role, or null when the venue has none that fits. */
  private defaultZoneFor(roleId: RoleId): ZoneId | null {
    const zone = this.definition.zones.find((z) => z.isDefault && this.zoneAllows(z, roleId) && this.zoneHasRoom(z));
    return zone?.id ?? null;
  }

  private resolveZone(roleId: RoleId, requested?: ZoneId): Result<ZoneId | null> {
    if (!requested) return ok(this.defaultZoneFor(roleId));
    const zone = this.definition.zones.find((z) => z.id === requested);
    if (!zone) return fail('invalid-zone', translate('venues.room.zone', { name: this.definition.name, requested }));
    if (!this.zoneAllows(zone, roleId)) return fail('permission-denied', translate('venues.room.roleCannotEnter', { label: zone.label }));
    if (!this.zoneHasRoom(zone)) return fail('zone-full', translate('venues.room.full', { label: zone.label }));
    return ok(zone.id);
  }

  /** After a role change, keep the participant in a zone their new role may occupy. */
  private reconcileZone(participant: Participant): void {
    if (!participant.zoneId) return;
    const zone = this.definition.zones.find((z) => z.id === participant.zoneId);
    if (zone && this.zoneAllows(zone, participant.roleId)) return;
    participant.zoneId = this.defaultZoneFor(participant.roleId);
  }

  private record(
    type: VenueEventType,
    actorId?: UserId,
    targetId?: UserId,
    data?: VenueEvent['data'],
  ): VenueEvent {
    const event: VenueEvent = {
      id: this.runtime.newId('evt'),
      roomId: this.id,
      type,
      at: this.runtime.now(),
      ...(actorId ? { actorId } : {}),
      ...(targetId ? { targetId } : {}),
      ...(data ? { data } : {}),
    };
    this.log.push(event);
    if (this.log.length > EVENT_LOG_LIMIT) this.log.shift();
    this.bus?.emit(event);
    return event;
  }
}
