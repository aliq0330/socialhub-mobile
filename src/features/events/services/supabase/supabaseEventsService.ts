import type { SupabaseClient } from '@supabase/supabase-js';

import { nameMatches, readPage } from '../../../../shared/paging/readPage.ts';
import { fail, ok, type ServiceResult } from '../../../../shared/utils/result.ts';
import { mapEvent, mapParticipant } from '../../engine/mappers.ts';
import { kindForCategory } from '../../engine/rules.ts';
import type { EventParticipant, EventStatus, InvitableFriend, PersonMeta } from '../../engine/types.ts';
import { mapEventError } from '../errors.ts';
import type { EventsService, JoinOutcome, PeopleView } from '../eventsService.ts';

type Client = Pick<SupabaseClient, 'rpc' | 'from'>;

/** How covers are sent: the same folder rules and size limit as profile covers (`{my id}/…`), so account deletion removes them. */
export interface CoverUploads {
  send(userId: string, image: { uri: string; mimeType: string }): Promise<string | null>;
}
interface PersonRow {
  user_id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  status: string;
}
interface MetaRow {
  user_id: string;
  friend: boolean;
  requested: boolean;
  mutual: number;
  new_member: boolean;
}
const mapMeta = (raw: unknown): Record<string, PersonMeta> =>
  Object.fromEntries((list(raw) as MetaRow[]).map((r) => [r.user_id, { friend: r.friend, requested: r.requested, mutual: r.mutual, newMember: r.new_member }]));
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

export class SupabaseEventsService implements EventsService {
  readonly source = 'supabase' as const;
  private readonly client: Client;

  private readonly covers: CoverUploads | null;

  constructor(client: Client, covers: CoverUploads | null = null) {
    this.client = client;
    this.covers = covers;
  }

  private async rpc<T>(name: string, args: Record<string, unknown>, map: (raw: unknown) => T): Promise<ServiceResult<T>> {
    try {
      const { data, error } = await this.client.rpc(name, args);
      if (error) {
        const e = mapEventError(error);
        return fail<T>(e.code, e.message);
      }
      return ok(map(data));
    } catch (error) {
      const e = mapEventError(error);
      return fail<T>(e.code, e.message);
    }
  }

  private done(name: string, args: Record<string, unknown>) {
    return this.rpc<true>(name, args, () => true as const);
  }

  discover(tab: string, options: { category?: string | null; search?: string; limit?: number; offset?: number | null } = {}) {
    const args = { tab, event_category: options.category ?? null, search: options.search?.trim() || null };
    return readPage(this.client, {
      name: 'events_page', args, offset: options.offset ?? null, size: options.limit, old: { name: 'discover_events', args: { ...args, lim: options.limit ?? 40 } }, map: mapEvent, mapError: mapEventError,
    });
  }

  async get(id: string) {
    const r = await this.rpc('discover_events', { tab: 'upcoming', event_category: null, search: null, lim: 1, event_id: id }, (raw) => list(raw).map(mapEvent));
    if (!r.ok) return fail<ReturnType<typeof mapEvent>>(r.error.code, r.error.message);
    const found = r.value[0];
    return found ? ok(found) : fail<ReturnType<typeof mapEvent>>('not_found', mapEventError({ message: 'not_found' }).message);
  }

  create(draft: Parameters<EventsService['create']>[0], asDraft: boolean) {
    return this.rpc(
      'create_event',
      {
        event_title: draft.title.trim(),
        event_description: draft.description.trim(),
        kind: kindForCategory(draft.category),
        venue: draft.venueId,
        start_time: draft.startsAt.toISOString(),
        end_time: draft.endsAt.toISOString(),
        max_people: draft.maxParticipants,
        access_mode: draft.access,
        event_category: draft.category,
        tz: draft.timezone,
        rules_text: draft.rules,
        tag_list: draft.tags,
        cover: draft.coverImage,
        community: draft.communityId,
        mode: draft.joinMode,
        as_draft: asDraft,
      },
      mapEvent,
    );
  }

  update(id: string, patch: Record<string, unknown>) {
    return this.rpc('update_event', { eid: id, patch }, mapEvent);
  }

  join(id: string) {
    return this.rpc<JoinOutcome>('join_event', { eid: id }, (raw) => (raw === 'waitlisted' || raw === 'requested' ? raw : 'going'));
  }
  leave(id: string) {
    return this.rpc('leave_event', { eid: id }, String);
  }
  respondToInvitation(id: string, accept: boolean) {
    return this.rpc('respond_event_invitation', { eid: id, accept }, String);
  }
  respondToRequest(id: string, userId: string, accept: boolean) {
    return this.rpc('respond_event_request', { eid: id, target: userId, accept }, String);
  }
  invite(id: string, userId: string) {
    return this.done('invite_to_event', { eid: id, target: userId });
  }
  cancelInvitation(id: string, userId: string) {
    return this.done('cancel_event_invitation', { eid: id, target: userId });
  }
  remove(id: string, userId: string, block: boolean) {
    return this.done('remove_event_participant', { eid: id, target: userId, block });
  }
  setRole(id: string, userId: string, role: string) {
    return this.done('set_event_role', { eid: id, target: userId, new_role: role });
  }
  setStatus(id: string, status: EventStatus) {
    return this.rpc('set_event_status', { eid: id, new_status: status }, mapEvent);
  }

  start(id: string) {
    return this.rpc('start_event', { eid: id }, roomIdOf);
  }
  enter(id: string) {
    return this.rpc('enter_event', { eid: id }, roomIdOf);
  }
  people(id: string, view: PeopleView, options: { offset?: number | null; search?: string; limit?: number } = {}) {
    const shown = view === 'invited' ? ['invited'] : ['requested', 'going', 'waitlisted', 'removed', 'blocked'];
    return readPage<PersonRow, EventParticipant>(this.client, {
      name: 'event_people_page', args: { eid: id, view, search: options.search?.trim() || null }, offset: options.offset ?? null, size: options.limit,
      old: { name: 'list_event_participants', args: { eid: id, lim: 100, off: 0 }, keep: (r) => shown.includes(r.status) && nameMatches(r, options.search) }, map: mapParticipant, mapError: mapEventError,
    });
  }

  async peopleMeta(id: string, userIds: readonly string[]) {
    const some = await this.rpc('event_people_meta_of', { eid: id, people: userIds }, mapMeta);
    return some.ok || some.error.code !== 'missing' ? some : this.rpc('event_people_meta', { eid: id }, mapMeta);
  }

  async invitedCount(id: string): Promise<ServiceResult<number | null>> {
    const count = await this.rpc('event_invited_count', { eid: id }, (raw) => (typeof raw === 'number' ? raw : null));
    if (count.ok || count.error.code !== 'missing') return count;
    const people = await this.people(id, 'invited');
    return people.ok ? ok(people.value.items.length) : people;
  }

  friendsToInvite(id: string, offset: number | null, search?: string) {
    return readPage<PersonRow, InvitableFriend>(this.client, {
      name: 'event_friends_to_invite', args: { eid: id, search: search?.trim() || null }, offset, old: { name: 'list_friends', keep: (r) => nameMatches(r, search) },
      map: (r) => ({ userId: r.user_id, username: r.username, displayName: r.display_name, avatarUrl: r.avatar_url }), mapError: mapEventError,
    });
  }

  async reminder(id: string): Promise<ServiceResult<boolean>> {
    const { data, error } = await this.client.from('event_reminders').select('event_id').eq('event_id', id).limit(1);
    if (error) {
      const e = mapEventError(error);
      return fail(e.code, e.message);
    }
    return ok((data ?? []).length > 0);
  }

  async setReminder(id: string, on: boolean): Promise<ServiceResult<true>> {
    const table = this.client.from('event_reminders');
    // Asking twice is fine: the row is already there (23505).
    const { error } = on ? await table.insert({ event_id: id }) : await table.delete().eq('event_id', id);
    if (error && error.code !== '23505') {
      const e = mapEventError(error);
      return fail(e.code, e.message);
    }
    return ok(true as const);
  }

  async uploadCover(userId: string, image: { uri: string; mimeType: string }): Promise<ServiceResult<string>> {
    const url = await this.covers?.send(userId, image).catch(() => null);
    if (url) return ok(url);
    const e = mapEventError(new Error('upload_failed'));
    return fail(e.code, e.message);
  }
}

function roomIdOf(raw: unknown): string {
  const id = raw && typeof raw === 'object' ? (raw as { room_id?: unknown }).room_id : null;
  return typeof id === 'string' ? id : '';
}
