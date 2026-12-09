import { useCallback, useEffect, useMemo } from 'react';

import type {
  ModerationAction,
  ParticipantIdentity,
  PhaseId,
  Result,
  RoleId,
  RoomConfigInput,
  RoomView,
  UserId,
  VenueEvent,
  VenueTypeId,
  ZoneId,
} from '../engine';
import { isJoinable } from '../engine';
import { venueServices } from '../services';

import { useVenueIdentity } from './useVenues';

export interface VenueActions {
  identity: ParticipantIdentity;
  /** Joins the fullest-but-not-full public room of a venue, or opens a new one. */
  quickJoin: (venueTypeId: VenueTypeId) => Promise<Result<RoomView>>;
  createRoom: (venueTypeId: VenueTypeId, config?: RoomConfigInput) => Promise<Result<RoomView>>;
  joinRoom: (roomId: string, roleId?: RoleId) => Promise<Result<RoomView>>;
  leaveRoom: (roomId: string) => Promise<Result<RoomView | null>>;
  assignRole: (roomId: string, targetId: UserId, roleId: RoleId) => Promise<Result<RoomView>>;
  moderate: (roomId: string, action: ModerationAction) => Promise<Result<RoomView | null>>;
  setPhase: (roomId: string, phaseId: PhaseId) => Promise<Result<RoomView>>;
  moveToZone: (roomId: string, zoneId: ZoneId) => Promise<Result<RoomView>>;
  interact: (roomId: string, interactionId: string, targetId?: UserId) => Promise<Result<VenueEvent>>;
}

/** Commands on behalf of the current user. Each returns a Result; screens show `error.message`. */
export function useVenueActions(): VenueActions {
  const identity = useVenueIdentity();
  const { rooms } = venueServices;

  const quickJoin = useCallback<VenueActions['quickJoin']>(
    async (venueTypeId) => {
      const open = (await rooms.listRooms(venueTypeId))
        .filter((r) => isJoinable(r))
        .sort((a, b) => b.participantCount / b.capacity - a.participantCount / a.capacity);
      const target = open[0];
      return target ? rooms.joinRoom(target.id, identity) : rooms.createRoom(venueTypeId, identity);
    },
    [rooms, identity],
  );

  return useMemo<VenueActions>(
    () => ({
      identity,
      quickJoin,
      createRoom: (venueTypeId, config) => rooms.createRoom(venueTypeId, identity, config),
      joinRoom: (roomId, roleId) => rooms.joinRoom(roomId, identity, roleId ? { roleId } : undefined),
      leaveRoom: (roomId) => rooms.leaveRoom(roomId, identity.userId),
      assignRole: (roomId, targetId, roleId) => rooms.assignRole(roomId, identity.userId, targetId, roleId),
      moderate: (roomId, action) => rooms.moderate(roomId, identity.userId, action),
      setPhase: (roomId, phaseId) => rooms.setPhase(roomId, identity.userId, phaseId),
      moveToZone: (roomId, zoneId) => rooms.moveToZone(roomId, identity.userId, zoneId),
      interact: (roomId, interactionId, targetId) => rooms.interact(roomId, identity.userId, interactionId, targetId),
    }),
    [rooms, identity, quickJoin],
  );
}

/** Keeps the user's presence alive while a room screen is open. */
export function useRoomHeartbeat(roomId: string, active: boolean): void {
  const { userId } = useVenueIdentity();
  useEffect(() => {
    if (!active || !roomId) return;
    const timer = setInterval(() => void venueServices.presence.heartbeat(roomId, userId), 20_000);
    return () => clearInterval(timer);
  }, [roomId, userId, active]);
}

