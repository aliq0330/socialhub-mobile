import type { EventCategory, EventDraft, EventItem, EventStatus, ParticipantStatus } from './types.ts';

export const EVENT_LIMITS = {
  titleMax: 80,
  descriptionMax: 500,
  rulesMax: 1000,
  tagsMax: 8,
  tagLengthMax: 24,
  capacityMin: 2,
  capacityMax: 200,
  durationMaxMs: 12 * 3_600_000,
  advanceMaxMs: 365 * 86_400_000,
  /** The owner may start this long before `startsAt` (same as the backend). */
  earlyStartMs: 15 * 60_000,
} as const;

/** The Phase 4 `kind` each category is stored with (the venue / room side still knows the older list). */
const KIND_FOR_CATEGORY: Record<EventCategory, string> = {
  concert: 'concert',
  dj_party: 'party',
  music: 'concert',
  gaming: 'tournament',
  social: 'party',
  community_meeting: 'community',
  voice_chat: 'community',
  movie_night: 'movie',
  education: 'community',
  sports: 'tournament',
  special: 'party',
};
export const kindForCategory = (c: EventCategory): string => KIND_FOR_CATEGORY[c];

const CATEGORY_FOR_KIND: Record<string, EventCategory> = {
  wedding: 'special',
  concert: 'concert',
  party: 'social',
  movie: 'movie_night',
  court: 'special',
  tournament: 'gaming',
  community: 'community_meeting',
  private: 'social',
};
/** The category to show: the stored one, or the closest one for an event made before categories existed. */
export const displayCategory = (e: Pick<EventItem, 'category' | 'kind'>): EventCategory => e.category ?? CATEGORY_FOR_KIND[e.kind] ?? 'special';

/** "Jazz, live  jazz" -> ['jazz', 'live']: lower case, no empty or repeated tags, no longer than the backend allows. */
export function normalizeTags(input: string | readonly string[]): string[] {
  const parts = typeof input === 'string' ? input.split(/[,\n]/) : input;
  const seen = new Set<string>();
  for (const raw of parts) {
    const tag = raw.trim().toLowerCase().replace(/^#/, '').slice(0, EVENT_LIMITS.tagLengthMax);
    if (tag !== '') seen.add(tag);
  }
  return [...seen].slice(0, EVENT_LIMITS.tagsMax);
}

export type DraftIssue = 'title' | 'description' | 'rules' | 'dates' | 'past' | 'duration' | 'advance' | 'capacity' | 'community' | 'cover' | 'tags' | 'timezone';

/** Early checks for the form. The backend repeats all of them; this only saves a round trip and points at the field. */
export function validateDraft(draft: EventDraft, nowMs: number, opts: { editing?: boolean } = {}): DraftIssue[] {
  const issues: DraftIssue[] = [];
  const title = draft.title.trim();
  if (title.length < 1 || title.length > EVENT_LIMITS.titleMax) issues.push('title');
  if (draft.description.length > EVENT_LIMITS.descriptionMax) issues.push('description');
  if (draft.rules.length > EVENT_LIMITS.rulesMax) issues.push('rules');
  const start = draft.startsAt.getTime();
  const end = draft.endsAt.getTime();
  if (Number.isNaN(start) || Number.isNaN(end) || end <= start) issues.push('dates');
  else {
    if (end - start > EVENT_LIMITS.durationMaxMs) issues.push('duration');
    if (!opts.editing && start < nowMs - 5 * 60_000) issues.push('past');
    if (start > nowMs + EVENT_LIMITS.advanceMaxMs) issues.push('advance');
  }
  if (!Number.isInteger(draft.maxParticipants) || draft.maxParticipants < EVENT_LIMITS.capacityMin || draft.maxParticipants > EVENT_LIMITS.capacityMax) issues.push('capacity');
  if (draft.access === 'community' && !draft.communityId) issues.push('community');
  if (draft.coverImage !== null && !/^https:\/\/\S+$/.test(draft.coverImage)) issues.push('cover');
  if (draft.tags.length > EVENT_LIMITS.tagsMax || draft.tags.some((t) => t.length > EVENT_LIMITS.tagLengthMax)) issues.push('tags');
  if (draft.timezone.trim() === '') issues.push('timezone');
  return issues;
}

/** The lifecycle table of the backend (`_event_transition_ok`). */
const TRANSITIONS: Record<EventStatus, readonly EventStatus[]> = {
  draft: ['scheduled', 'cancelled'],
  scheduled: ['preparing', 'live', 'cancelled', 'ended'],
  preparing: ['scheduled', 'live', 'cancelled', 'ended'],
  live: ['paused', 'ending', 'ended'],
  paused: ['live', 'ending', 'ended'],
  ending: ['ended'],
  ended: [],
  cancelled: [],
};
export const canTransition = (from: EventStatus, to: EventStatus): boolean => TRANSITIONS[from].includes(to);
export const isClosed = (s: EventStatus): boolean => s === 'ended' || s === 'cancelled';
export const isOpenForJoining = (s: EventStatus): boolean => s === 'scheduled' || s === 'preparing' || s === 'live' || s === 'paused';

/**
 * The lifecycle buttons a host sees. Going `live` from scheduled/preparing is not a status change: it is `start_event`, which
 * also creates the room, so it is listed as 'start' and only offered inside the early-start window.
 */
export type HostAction = 'publish' | 'prepare' | 'start' | 'pause' | 'resume' | 'finish' | 'end' | 'cancel';
export function hostActions(event: Pick<EventItem, 'status' | 'startsAt'>, nowMs: number): HostAction[] {
  const canStart = nowMs >= Date.parse(event.startsAt) - EVENT_LIMITS.earlyStartMs;
  switch (event.status) {
    case 'draft': return ['publish', 'cancel'];
    case 'scheduled': return canStart ? ['start', 'prepare', 'cancel'] : ['prepare', 'cancel'];
    case 'preparing': return canStart ? ['start', 'cancel'] : ['cancel'];
    case 'live': return ['pause', 'finish', 'end'];
    case 'paused': return ['resume', 'finish', 'end'];
    case 'ending': return ['end'];
    default: return [];
  }
}

/** The target status each lifecycle button sends to `set_event_status` ('start' goes to `start_event` instead). */
export const HOST_ACTION_STATUS: Record<Exclude<HostAction, 'start'>, EventStatus> = {
  publish: 'scheduled',
  prepare: 'preparing',
  pause: 'paused',
  resume: 'live',
  finish: 'ending',
  end: 'ended',
  cancel: 'cancelled',
};

export const isHost = (e: Pick<EventItem, 'ownerId'>, userId: string | null): boolean => userId !== null && e.ownerId === userId;
export const isStaff = (e: Pick<EventItem, 'ownerId' | 'myRole' | 'myStatus'>, userId: string | null): boolean =>
  isHost(e, userId) || (e.myStatus === 'going' && (e.myRole === 'co_host' || e.myRole === 'moderator'));
export const canEdit = (e: Pick<EventItem, 'ownerId' | 'myRole' | 'myStatus' | 'status'>, userId: string | null): boolean =>
  !isClosed(e.status) && (isHost(e, userId) || (e.myStatus === 'going' && e.myRole === 'co_host'));
export const isFull = (e: Pick<EventItem, 'goingCount' | 'maxParticipants'>): boolean => e.goingCount >= e.maxParticipants;

/** The one main button of the detail screen. The backend decides again when it is pressed. */
export type PrimaryAction = 'join' | 'request' | 'joinWaitlist' | 'accept' | 'leave' | 'withdraw' | 'leaveWaitlist' | 'enter' | 'start' | 'none';

export function primaryAction(e: EventItem, userId: string | null, nowMs: number): PrimaryAction {
  if (userId === null || isClosed(e.status) || e.status === 'draft' || e.status === 'ending') return 'none';
  const live = (e.status === 'live' || e.status === 'paused') && e.roomId !== null;
  const mine: ParticipantStatus | null = e.myStatus;
  if (isHost(e, userId)) {
    if (live) return 'enter';
    return nowMs >= Date.parse(e.startsAt) - EVENT_LIMITS.earlyStartMs ? 'start' : 'none';
  }
  if (mine === 'removed' || mine === 'blocked') return 'none';
  if (mine === 'going') return live ? 'enter' : 'leave';
  if (mine === 'waitlisted') return 'leaveWaitlist';
  if (mine === 'requested') return 'withdraw';
  if (mine === 'invited') return 'accept';
  if (e.access === 'invite') return 'none';
  if (e.joinMode === 'request') return 'request';
  return isFull(e) ? 'joinWaitlist' : 'join';
}

/** "starts in 3 h" style buckets, kept as numbers so the screen can word them in the viewer's language. */
export type StartsIn = { unit: 'minutes' | 'hours' | 'days'; value: number } | null;
export function startsIn(e: Pick<EventItem, 'startsAt'>, nowMs: number): StartsIn {
  const diff = Date.parse(e.startsAt) - nowMs;
  if (diff <= 0) return null;
  const minutes = Math.ceil(diff / 60_000);
  if (minutes < 60) return { unit: 'minutes', value: minutes };
  const hours = Math.round(minutes / 60);
  if (hours < 48) return { unit: 'hours', value: hours };
  return { unit: 'days', value: Math.round(hours / 24) };
}

/** Whether the person may see the list of who is going (everyone who can see the event) and who is waiting (staff only). */
export const seesWaitlist = isStaff;

/**
 * The `patch` for `update_event`: only the fields that differ from the stored event, in the backend's field names. Fields that
 * are locked once the event started (title, time, capacity, access, join mode, zone, community) are left out then, so an
 * unchanged form never trips the backend's `event_started` refusal.
 */
export function draftPatch(original: EventItem, draft: EventDraft): Record<string, unknown> {
  const patch: Record<string, unknown> = {};
  const locked = original.status !== 'draft' && original.status !== 'scheduled' && original.status !== 'preparing';
  if (draft.description !== original.description) patch.description = draft.description;
  if (draft.rules !== original.rules) patch.rules = draft.rules;
  if (draft.category !== displayCategory(original) || original.category === null) patch.category = draft.category;
  if (draft.tags.join(',') !== original.tags.join(',')) patch.tags = draft.tags;
  if (draft.coverImage !== original.coverImage) patch.cover_image = draft.coverImage;
  if (locked) return patch;
  const title = draft.title.trim();
  if (title !== original.title) patch.title = title;
  if (draft.maxParticipants !== original.maxParticipants) patch.max_participants = draft.maxParticipants;
  if (draft.access !== original.access) patch.access = draft.access;
  if (draft.joinMode !== original.joinMode) patch.join_mode = draft.joinMode;
  if (draft.timezone !== original.timezone) patch.timezone = draft.timezone;
  if (draft.communityId !== original.communityId) patch.community_id = draft.communityId;
  const start = draft.startsAt.toISOString();
  const end = draft.endsAt.toISOString();
  if (draft.startsAt.getTime() !== Date.parse(original.startsAt) || draft.endsAt.getTime() !== Date.parse(original.endsAt)) {
    patch.starts_at = start;
    patch.ends_at = end;
  }
  return patch;
}
