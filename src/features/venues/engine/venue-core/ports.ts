import type { VenueEvent, Unsubscribe } from './events.ts';
import type { Result } from './result.ts';
import type {
  DataSourceInfo,
  ExternalChannelRef,
  ParticipantIdentity,
  PhaseId,
  RoleId,
  RoomConfigInput,
  RoomId,
  RoomView,
  UserId,
  VenueTypeId,
  ZoneId,
} from './types.ts';
import type { PresenceState } from '../venue-presence/tracker.ts';

/**
 * PORTS: contracts between the engine and the outside world.
 *
 * `services/mock/` implements them in memory with clearly simulated data.
 * A production implementation (Supabase Realtime + Postgres) will implement
 * the same interfaces; screens and hooks only ever see these types.
 */

export interface RoomSummary {
  id: RoomId;
  venueTypeId: VenueTypeId;
  title: string;
  status: RoomView['status'];
  participantCount: number;
  simulatedCount: number;
  capacity: number;
  phase: PhaseId | null;
  hostId: UserId | null;
  dataSource: DataSourceInfo;
}

export interface JoinOptions {
  roleId?: RoleId;
  zoneId?: ZoneId;
}

export type ModerationAction =
  | { type: 'kick'; targetId: UserId }
  | { type: 'ban'; targetId: UserId }
  | { type: 'unban'; targetId: UserId }
  | { type: 'mute'; targetId: UserId }
  | { type: 'unmute'; targetId: UserId }
  | { type: 'lock' }
  | { type: 'unlock' }
  | { type: 'close' };

/** Room lifecycle and commands. Every call is async because production is remote. */
export interface VenueRoomService {
  readonly dataSource: DataSourceInfo;
  listRooms(venueTypeId?: VenueTypeId): Promise<RoomSummary[]>;
  getRoom(roomId: RoomId): Promise<RoomView | null>;
  createRoom(venueTypeId: VenueTypeId, host: ParticipantIdentity, config?: RoomConfigInput): Promise<Result<RoomView>>;
  joinRoom(roomId: RoomId, identity: ParticipantIdentity, options?: JoinOptions): Promise<Result<RoomView>>;
  /** Resolves to `null` when the room closed because the last person left. */
  leaveRoom(roomId: RoomId, userId: UserId): Promise<Result<RoomView | null>>;
  assignRole(roomId: RoomId, actorId: UserId, targetId: UserId, roleId: RoleId): Promise<Result<RoomView>>;
  moderate(roomId: RoomId, actorId: UserId, action: ModerationAction): Promise<Result<RoomView | null>>;
  setPhase(roomId: RoomId, actorId: UserId, phaseId: PhaseId): Promise<Result<RoomView>>;
  moveToZone(roomId: RoomId, userId: UserId, zoneId: ZoneId): Promise<Result<RoomView>>;
  interact(roomId: RoomId, actorId: UserId, interactionId: string, targetId?: UserId): Promise<Result<VenueEvent>>;
  recentEvents(roomId: RoomId, limit?: number): Promise<VenueEvent[]>;
  /** Fires after any change, so UIs can refetch. Realtime pushes map onto this. */
  subscribe(listener: () => void): Unsubscribe;
}

/** Presence of the current user in a room (heartbeats). */
export interface VenuePresenceService {
  readonly dataSource: DataSourceInfo;
  track(roomId: RoomId, userId: UserId): Promise<void>;
  heartbeat(roomId: RoomId, userId: UserId): Promise<void>;
  untrack(roomId: RoomId, userId: UserId): Promise<void>;
  list(roomId: RoomId): Promise<PresenceState[]>;
}

/**
 * Bridge to the EXISTING chat module. The engine never stores or renders
 * messages; it only asks chat for a channel scoped to a room.
 */
export interface RoomChatPort {
  ensureRoomChannel(roomId: RoomId, title: string): Promise<ExternalChannelRef>;
}

/**
 * Future low-level realtime transport (maps to Supabase Realtime channels:
 * presence for who is here, broadcast for events). Intentionally has no
 * implementation in this phase.
 */
export interface VenueRealtimeTransport {
  connect(roomId: RoomId, identity: ParticipantIdentity): Promise<void>;
  disconnect(roomId: RoomId): Promise<void>;
  trackPresence(roomId: RoomId, state: PresenceState): Promise<void>;
  onPresenceSync(roomId: RoomId, listener: (states: PresenceState[]) => void): Unsubscribe;
  broadcast(roomId: RoomId, event: VenueEvent): Promise<void>;
  onEvent(roomId: RoomId, listener: (event: VenueEvent) => void): Unsubscribe;
}

/**
 * Future audio/video integration. Implemented later by the `voice` / `video`
 * modules (WebRTC needs a development build, so not in Expo Go).
 */
export interface VenueMediaPort {
  join(roomId: RoomId, identity: ParticipantIdentity, media: { audio: boolean; video: boolean }): Promise<void>;
  leave(roomId: RoomId): Promise<void>;
  setMicrophoneEnabled(roomId: RoomId, enabled: boolean): Promise<void>;
  setCameraEnabled(roomId: RoomId, enabled: boolean): Promise<void>;
}
