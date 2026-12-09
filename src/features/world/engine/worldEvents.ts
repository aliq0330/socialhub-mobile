import { translate } from '../../../core/i18n/translate.ts';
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
  { id: 'wedding', get label() { return translate('multiplayer.worldEvents.wedding'); }, icon: '💍' },
  { id: 'concert', get label() { return translate('multiplayer.worldEvents.concert'); }, icon: '🎤' },
  { id: 'party', get label() { return translate('multiplayer.worldEvents.party'); }, icon: '🎉' },
  { id: 'movie', get label() { return translate('multiplayer.worldEvents.movieNight'); }, icon: '🎬' },
  { id: 'court', get label() { return translate('multiplayer.worldEvents.courtSession'); }, icon: '⚖️' },
  { id: 'tournament', get label() { return translate('multiplayer.worldEvents.tournament'); }, icon: '🏆' },
  { id: 'community', get label() { return translate('multiplayer.worldEvents.communityMeetup'); }, icon: '👥' },
  { id: 'private', get label() { return translate('multiplayer.worldEvents.privateInvite'); }, icon: '🔒' },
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
  if (event.status === 'live') return translate('multiplayer.eventTimeLabel.liveNow');
  if (event.status === 'ended') return translate('multiplayer.eventTimeLabel.ended');
  if (event.status === 'cancelled') return translate('multiplayer.eventTimeLabel.cancelled');
  const diff = Date.parse(event.startsAt) - nowMs;
  if (diff <= 0) return translate('multiplayer.eventTimeLabel.starting');
  const mins = Math.round(diff / 60_000);
  if (mins < 60) return translate('multiplayer.eventTimeLabel.startsInMinutes', { count: mins });
  const hours = Math.round(mins / 60);
  if (hours < 48) return translate('multiplayer.eventTimeLabel.startsInHours', { count: hours });
  return translate('multiplayer.eventTimeLabel.startsInDays', { count: Math.round(hours / 24) });
}
