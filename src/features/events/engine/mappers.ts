import type { EventItem, EventParticipant } from './types.ts';
import { EVENT_ACCESS, EVENT_CATEGORIES, EVENT_ROLES, EVENT_STATUSES, JOIN_MODES, PARTICIPANT_STATUSES } from './types.ts';

type Json = Record<string, unknown>;
const obj = (v: unknown): Json => (v && typeof v === 'object' ? (v as Json) : {});
const str = (v: unknown, fallback = ''): string => (typeof v === 'string' ? v : fallback);
const strOrNull = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null);
const int = (v: unknown, fallback = 0): number => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v !== '' && !Number.isNaN(Number(v)) ? Number(v) : fallback);
function oneOf<T extends string>(list: readonly T[], v: unknown): T | null {
  return typeof v === 'string' && (list as readonly string[]).includes(v) ? (v as T) : null;
}

/** A row of `discover_events` / a `world_events` row -> the app's event. Unknown values fall back to the safest reading. */
export function mapEvent(raw: unknown): EventItem {
  const r = obj(raw);
  return {
    id: str(r.id),
    title: str(r.title),
    description: str(r.description),
    category: oneOf(EVENT_CATEGORIES, r.category),
    kind: str(r.event_type, 'party'),
    venueId: str(r.venue_id),
    startsAt: str(r.starts_at),
    endsAt: str(r.ends_at),
    timezone: str(r.timezone, 'UTC'),
    maxParticipants: int(r.max_participants, 50),
    access: oneOf(EVENT_ACCESS, r.access) ?? 'invite',
    joinMode: oneOf(JOIN_MODES, r.join_mode) ?? 'request',
    status: oneOf(EVENT_STATUSES, r.status) ?? 'scheduled',
    roomId: strOrNull(r.room_id),
    ownerId: str(r.owner_id),
    ownerUsername: str(r.owner_username),
    ownerName: str(r.owner_display_name) || str(r.owner_username),
    coverImage: strOrNull(r.cover_image),
    tags: Array.isArray(r.tags) ? r.tags.filter((t): t is string => typeof t === 'string') : [],
    rules: str(r.rules),
    communityId: strOrNull(r.community_id),
    goingCount: int(r.going_count),
    waitlistCount: int(r.waitlist_count),
    myStatus: oneOf(PARTICIPANT_STATUSES, r.my_status),
    myRole: oneOf(EVENT_ROLES, r.my_role),
    updatedAt: str(r.updated_at),
  };
}

export function mapParticipant(raw: unknown): EventParticipant {
  const r = obj(raw);
  return {
    userId: str(r.user_id),
    username: str(r.username),
    displayName: str(r.display_name) || str(r.username),
    avatarUrl: strOrNull(r.avatar_url),
    role: oneOf(EVENT_ROLES, r.role) ?? 'audience',
    status: oneOf(PARTICIPANT_STATUSES, r.status) ?? 'left',
    since: str(r.since),
  };
}
