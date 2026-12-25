/**
 * Events (Phase 6). Pure types shared by the engine, the service and the screens. The backend (migration 20260801000000) is
 * the authority for every rule; the values below mirror its check constraints so the UI can validate early and label things.
 */

export const EVENT_CATEGORIES = ['concert', 'dj_party', 'music', 'gaming', 'social', 'community_meeting', 'voice_chat', 'movie_night', 'education', 'sports', 'special'] as const;
export type EventCategory = (typeof EVENT_CATEGORIES)[number];

export const EVENT_STATUSES = ['draft', 'scheduled', 'preparing', 'live', 'paused', 'ending', 'ended', 'cancelled'] as const;
export type EventStatus = (typeof EVENT_STATUSES)[number];

export const EVENT_ACCESS = ['public', 'friends', 'invite', 'community'] as const;
export type EventAccess = (typeof EVENT_ACCESS)[number];

export const JOIN_MODES = ['open', 'request'] as const;
export type JoinMode = (typeof JOIN_MODES)[number];

export const EVENT_ROLES = ['audience', 'speaker', 'dj', 'moderator', 'co_host'] as const;
export type EventRole = (typeof EVENT_ROLES)[number];

export const PARTICIPANT_STATUSES = ['going', 'invited', 'declined', 'requested', 'waitlisted', 'removed', 'blocked', 'left'] as const;
export type ParticipantStatus = (typeof PARTICIPANT_STATUSES)[number];

/** The tabs of `discover_events`. */
export const EVENT_TABS = ['upcoming', 'live', 'friends', 'community', 'joined', 'invited', 'created', 'past'] as const;
export type EventTab = (typeof EVENT_TABS)[number];

export interface EventItem {
  id: string;
  title: string;
  description: string;
  category: EventCategory | null;
  /** The Phase 4 kind (wedding, concert, party, ...): older events have a kind but no category. */
  kind: string;
  venueId: string;
  startsAt: string;
  endsAt: string;
  timezone: string;
  maxParticipants: number;
  access: EventAccess;
  joinMode: JoinMode;
  status: EventStatus;
  roomId: string | null;
  ownerId: string;
  ownerUsername: string;
  ownerName: string;
  coverImage: string | null;
  tags: string[];
  rules: string;
  communityId: string | null;
  goingCount: number;
  waitlistCount: number;
  myStatus: ParticipantStatus | null;
  myRole: EventRole | null;
  updatedAt: string;
}

export interface EventParticipant {
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  role: EventRole;
  status: ParticipantStatus;
  since: string;
}

/** How I relate to someone who is coming (the line under their name). */
export interface InvitableFriend {
  userId: string;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
}

export interface PersonMeta {
  friend: boolean;
  /** A friend request between us is waiting for an answer. */
  requested: boolean;
  /** Friends we have in common. */
  mutual: number;
  /** Joined the app in the last month. */
  newMember: boolean;
}

/** What the create / edit form holds. Times are `Date`s in the device's clock; the time zone is stored with the event. */
export interface EventDraft {
  title: string;
  description: string;
  category: EventCategory;
  venueId: string;
  startsAt: Date;
  endsAt: Date;
  timezone: string;
  maxParticipants: number;
  access: EventAccess;
  joinMode: JoinMode;
  rules: string;
  tags: string[];
  coverImage: string | null;
  communityId: string | null;
}
