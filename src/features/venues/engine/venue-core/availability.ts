import type { DataSourceInfo, RoomSnapshot, VenueDefinition } from './types.ts';
import { translate } from '../../../../core/i18n/translate.ts';

/** Only what availability needs, so both full snapshots and list summaries qualify. */
export type AvailabilityRoom = Pick<RoomSnapshot, 'venueTypeId' | 'status' | 'participantCount' | 'simulatedCount' | 'capacity'>;

export type VenueAvailabilityStatus = 'available' | 'busy' | 'full' | 'unavailable';

export interface VenueAvailability {
  status: VenueAvailabilityStatus;
  /** Rooms that are not closed. */
  openRooms: number;
  /** Open, unlocked rooms with at least one free slot. */
  joinableRooms: number;
  participantCount: number;
  simulatedCount: number;
  /** A new room can be opened (false only when the venue is unavailable). */
  canCreateRoom: boolean;
  reason?: string;
  dataSource: DataSourceInfo;
}

const BUSY_FILL_RATIO = 0.75;

export function isJoinable(room: AvailabilityRoom): boolean {
  return room.status === 'open' && room.participantCount < room.capacity;
}

/**
 * - `unavailable`: venue disabled or a required app module is missing.
 * - `full`:        rooms exist but none has a free slot (a new room can still be opened).
 * - `busy`:        joinable rooms are, on average, at least 75% full.
 * - `available`:   otherwise (including "no rooms yet").
 */
export function computeVenueAvailability(
  definition: VenueDefinition,
  rooms: readonly AvailabilityRoom[],
  gate: { available: boolean; reason?: string },
  dataSource: DataSourceInfo,
): VenueAvailability {
  const mine = rooms.filter((room) => room.venueTypeId === definition.id && room.status !== 'closed');
  const joinable = mine.filter(isJoinable);
  const participantCount = mine.reduce((sum, room) => sum + room.participantCount, 0);
  const simulatedCount = mine.reduce((sum, room) => sum + room.simulatedCount, 0);
  const base = { openRooms: mine.length, joinableRooms: joinable.length, participantCount, simulatedCount, dataSource };

  if (!gate.available) {
    return { ...base, status: 'unavailable', canCreateRoom: false, reason: gate.reason ?? translate('common.shared.unavailable') };
  }
  if (mine.length > 0 && joinable.length === 0) {
    return { ...base, status: 'full', canCreateRoom: true, reason: translate('venues.computeVenueAvailability.allRoomsFullLocked') };
  }
  const fill = joinable.length
    ? joinable.reduce((sum, room) => sum + room.participantCount / room.capacity, 0) / joinable.length
    : 0;
  return { ...base, status: fill >= BUSY_FILL_RATIO ? 'busy' : 'available', canCreateRoom: true };
}
