import type { Page } from '../../../shared/paging/pages.ts';
import type { ServiceResult } from '../../../shared/utils/result.ts';
import type { EventCategory, EventDraft, EventItem, EventParticipant, EventRole, EventStatus, EventTab, InvitableFriend, PersonMeta } from '../engine/types.ts';

export type Source = 'supabase' | 'unavailable';
/** The two tabs of the people page. */
export type PeopleView = 'going' | 'invited';
export type JoinOutcome = 'going' | 'waitlisted' | 'requested';

/**
 * Events over the database functions of migration 20260801000000. Who may do what is decided by the database; this port only
 * carries the calls. There is no demo data: without a backend the service answers `not_configured` and the screens say so.
 */
export interface EventsService {
  readonly source: Source;

  discover(tab: EventTab, options?: { category?: EventCategory | null; search?: string; limit?: number; offset?: number | null }): Promise<ServiceResult<Page<EventItem>>>;
  get(id: string): Promise<ServiceResult<EventItem>>;
  create(draft: EventDraft, asDraft: boolean): Promise<ServiceResult<EventItem>>;
  update(id: string, patch: Record<string, unknown>): Promise<ServiceResult<EventItem>>;

  join(id: string): Promise<ServiceResult<JoinOutcome>>;
  /** Leave, withdraw a request, leave the waitlist or decline an invitation. */
  leave(id: string): Promise<ServiceResult<string>>;
  respondToInvitation(id: string, accept: boolean): Promise<ServiceResult<string>>;
  respondToRequest(id: string, userId: string, accept: boolean): Promise<ServiceResult<string>>;
  invite(id: string, userId: string): Promise<ServiceResult<true>>;
  cancelInvitation(id: string, userId: string): Promise<ServiceResult<true>>;
  remove(id: string, userId: string, block: boolean): Promise<ServiceResult<true>>;
  setRole(id: string, userId: string, role: EventRole): Promise<ServiceResult<true>>;
  setStatus(id: string, status: EventStatus): Promise<ServiceResult<EventItem>>;

  /** Starts the event: creates its room and goes live. Returns the room id. */
  start(id: string): Promise<ServiceResult<string>>;
  /** Enters the live event's room. Returns the room id. */
  enter(id: string): Promise<ServiceResult<string>>;
  /** `going`: who goes, and for whoever runs it first the requests, then the waiting list and the removed. `invited`: only for whoever runs it. */
  people(id: string, view: PeopleView, options?: { offset?: number | null; search?: string; limit?: number }): Promise<ServiceResult<Page<EventParticipant>>>;
  /** What I have in common with these people (at most 60 at once). */
  peopleMeta(id: string, userIds: readonly string[]): Promise<ServiceResult<Record<string, PersonMeta>>>;
  /** Null when I do not run the event. */
  invitedCount(id: string): Promise<ServiceResult<number | null>>;
  /** My friends who have no part in the event yet, for whoever may invite. */
  friendsToInvite(id: string, offset: number | null, search?: string): Promise<ServiceResult<Page<InvitableFriend>>>;
  /** Whether I rang the bell of this event. */
  reminder(id: string): Promise<ServiceResult<boolean>>;
  setReminder(id: string, on: boolean): Promise<ServiceResult<true>>;
  /** Uploads a cover picture and returns its public https address. */
  uploadCover(userId: string, image: { uri: string; mimeType: string }): Promise<ServiceResult<string>>;
}
