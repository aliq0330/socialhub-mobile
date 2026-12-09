/**
 * Pure event (wedding, concert, ...) helpers that mirror the backend rules in `start_event` / `enter_event`.
 * The backend remains the authority; this only decides what the UI offers and how it labels things.
 */

export type WorldEventKind = 'wedding' | 'concert' | 'party' | 'movie' | 'court' | 'tournament' | 'community' | 'private';
export type WorldEventStatus = 'scheduled' | 'live' | 'ended' | 'cancelled';

export interface WorldEvent {
  id: string;
  title: string;
  description: string;
  kind: WorldEventKind;
  venueId: string;
  startsAt: string;
  endsAt: string;
  maxParticipants: number;
  access: 'public' | 'friends' | 'invite';
  status: WorldEventStatus;
  roomId: string | null;
  ownerId: string;
  ownerUsername: string;
  goingCount: number;
  myStatus: 'going' | 'invited' | 'declined' | null;
}

export const EVENT_KINDS: ReadonlyArray<{ id: WorldEventKind; label: string; icon: string }> = [
  { id: 'wedding', label: 'Wedding', icon: '💍' },
  { id: 'concert', label: 'Concert', icon: '🎤' },
  { id: 'party', label: 'Party', icon: '🎉' },
  { id: 'movie', label: 'Movie night', icon: '🎬' },
  { id: 'court', label: 'Court session', icon: '⚖️' },
  { id: 'tournament', label: 'Tournament', icon: '🏆' },
  { id: 'community', label: 'Community meetup', icon: '👥' },
  { id: 'private', label: 'Private invite', icon: '🔒' },
];

/** The owner may start the event this long before `startsAt` (matches the backend's 15 minutes). */
export const EARLY_START_MS = 15 * 60_000;

export type EventAction = 'start' | 'enter' | 'rsvp' | 'wait' | 'none';

export function eventAction(event: WorldEvent, userId: string, nowMs: number): EventAction {
  if (event.status === 'ended' || event.status === 'cancelled') return 'none';
  if (event.status === 'live') return event.roomId ? 'enter' : 'none';
  const startsAt = Date.parse(event.startsAt);
  if (event.ownerId === userId) return nowMs >= startsAt - EARLY_START_MS ? 'start' : 'wait';
  return event.myStatus === 'going' ? 'wait' : 'rsvp';
}

export function isFull(event: WorldEvent): boolean {
  return event.goingCount >= event.maxParticipants;
}

/** "Starts in 2 h", "Live now", "Ended" - short label for cards. */
export function eventTimeLabel(event: WorldEvent, nowMs: number): string {
  if (event.status === 'live') return 'Live now';
  if (event.status === 'ended') return 'Ended';
  if (event.status === 'cancelled') return 'Cancelled';
  const diff = Date.parse(event.startsAt) - nowMs;
  if (diff <= 0) return 'Starting';
  const mins = Math.round(diff / 60_000);
  if (mins < 60) return `Starts in ${mins} min`;
  const hours = Math.round(mins / 60);
  if (hours < 48) return `Starts in ${hours} h`;
  return `Starts in ${Math.round(hours / 24)} d`;
}
