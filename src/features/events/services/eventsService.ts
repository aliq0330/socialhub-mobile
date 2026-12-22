import type { ServiceResult } from '../../../shared/utils/result.ts';
import type { EventCategory, EventDraft, EventItem, EventParticipant, EventRole, EventStatus, EventTab, PersonMeta } from '../engine/types.ts';

export type Source = 'supabase' | 'unavailable';
export type JoinOutcome = 'going' | 'waitlisted' | 'requested';

/**
 * Events over the database functions of migration 20260801000000. Who may do what is decided by the database; this port only
 * carries the calls. There is no demo data: without a backend the service answers `not_configured` and the screens say so.
 */
export interface EventsService {
  readonly source: Source;

  discover(tab: EventTab, options?: { category?: EventCategory | null; search?: string; limit?: number }): Promise<ServiceResult<EventItem[]>>;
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
  participants(id: string): Promise<ServiceResult<EventParticipant[]>>;
  peopleMeta(id: string): Promise<ServiceResult<Record<string, PersonMeta>>>;
  /** Whether I rang the bell of this event. */
  reminder(id: string): Promise<ServiceResult<boolean>>;
  setReminder(id: string, on: boolean): Promise<ServiceResult<true>>;
  /** Uploads a cover picture and returns its public https address. */
  uploadCover(userId: string, image: { uri: string; mimeType: string }): Promise<ServiceResult<string>>;
}
