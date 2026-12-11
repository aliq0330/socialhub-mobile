import type { Seat, SeatRole, WorldLayout } from './types.ts';

/** What the seating rules need to know about a person. */
export interface SeatUser {
  isHost: boolean;
  isModerator: boolean;
}

/** How close (metres) to a seat's centre you must stand to sit on it: just outside the chair's square (`SEAT_APPROACH`), with a little slack. */
export const SEAT_REACH = 0.75;

/** How close (metres) a free seat must be for the "Sit" button to appear: you stand beside the chair, not across the room. Sitting itself reaches a little further. */
export const SEAT_PROMPT_REACH = 1.2;

export function seatRoleOf(seat: Pick<Seat, 'role'>): SeatRole {
  return seat.role ?? 'guest';
}

/**
 * Ceremony seats (the partners', the witnesses', the registrar's) are for the room's host and its moderators; guest seats are for everyone.
 * Until a room can hand out ceremony roles, the host (usually one of the partners) and the moderators the host appoints are the ceremony party.
 */
export function canUseSeat(seat: Pick<Seat, 'role'>, who: SeatUser | null | undefined): boolean {
  if (!who) return true;
  return seatRoleOf(seat) === 'guest' || who.isHost || who.isModerator;
}

/** `free`: anyone allowed may sit · `taken`: somebody else sits there · `reserved`: free, but not for you · `yours`: you sit there. */
export type SeatStatus = 'free' | 'taken' | 'reserved' | 'yours';

export interface SeatState {
  id: string;
  status: SeatStatus;
}

export function seatStates(layout: Pick<WorldLayout, 'seats'>, taken: ReadonlySet<string>, mine: string | null, who: SeatUser | null | undefined): SeatState[] {
  return layout.seats.map((s) => ({
    id: s.id,
    status: s.id === mine ? 'yours' : taken.has(s.id) ? 'taken' : canUseSeat(s, who) ? 'free' : 'reserved',
  }));
}
