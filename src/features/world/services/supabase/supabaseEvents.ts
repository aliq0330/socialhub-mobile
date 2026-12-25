import type { SupabaseClient } from '@supabase/supabase-js';

import type { RoomResult } from '../../engine/ports.ts';
import type { WorldEvent, WorldEventKind } from '../../engine/worldEvents.ts';
import type { CreateEventInput, WorldEventsService } from '../types.ts';

import { SeenAnswers } from '../../../../shared/utils/seen.ts';

import { failure, success } from './errors.ts';

type EventsClient = Pick<SupabaseClient, 'rpc'>;

interface EventRow {
  id: string;
  title: string;
  description: string;
  event_type: WorldEventKind;
  venue_id: string;
  starts_at: string;
  ends_at: string;
  max_participants: number;
  access: WorldEvent['access'];
  status: WorldEvent['status'];
  room_id: string | null;
  owner_id: string;
  owner_username?: string;
  going_count?: number;
  my_status?: WorldEvent['myStatus'];
}

const toEvent = (r: EventRow): WorldEvent => ({
  id: r.id,
  title: r.title,
  description: r.description,
  kind: r.event_type,
  venueId: r.venue_id,
  startsAt: r.starts_at,
  endsAt: r.ends_at,
  maxParticipants: r.max_participants,
  access: r.access,
  status: r.status,
  roomId: r.room_id,
  ownerId: r.owner_id,
  ownerUsername: r.owner_username ?? '',
  goingCount: r.going_count ?? 0,
  myStatus: r.my_status ?? null,
});

/** Events (wedding, concert, ...) over the Supabase RPCs. Starting an event creates its room on the backend. */
export class SupabaseEventsService implements WorldEventsService {
  private readonly client: EventsClient;
  private readonly seen = new SeenAnswers();

  constructor(client: EventsClient) {
    this.client = client;
  }

  async list(onlyMine = false): Promise<RoomResult<WorldEvent[]>> {
    try {
      const { data, error } = await this.seen.ask(this.client, 'list_events_seen', { only_mine: onlyMine }, { name: 'list_events', args: { only_mine: onlyMine } });
      if (error) return failure(error);
      return success(((data ?? []) as EventRow[]).map(toEvent));
    } catch (e) {
      return failure(e);
    }
  }

  async create(input: CreateEventInput): Promise<RoomResult<WorldEvent>> {
    try {
      const { data, error } = await this.client.rpc('create_event', {
        event_title: input.title,
        event_description: input.description,
        kind: input.kind,
        venue: input.venueId,
        start_time: input.startsAt.toISOString(),
        end_time: input.endsAt.toISOString(),
        max_people: input.maxParticipants,
        access_mode: input.access,
      });
      if (error) return failure(error);
      return success(toEvent(data as EventRow));
    } catch (e) {
      return failure(e);
    }
  }

  async rsvp(eventId: string, going: boolean): Promise<RoomResult<true>> {
    try {
      const { error } = await this.client.rpc('rsvp_event', { eid: eventId, going });
      return error ? failure(error) : success(true);
    } catch (e) {
      return failure(e);
    }
  }

  private async toRoom(fn: 'start_event' | 'enter_event', eventId: string): Promise<RoomResult<string>> {
    try {
      const { data, error } = await this.client.rpc(fn, { eid: eventId });
      if (error) return failure(error);
      return success((data as { room_id: string }).room_id);
    } catch (e) {
      return failure(e);
    }
  }

  start(eventId: string): Promise<RoomResult<string>> {
    return this.toRoom('start_event', eventId);
  }
  enter(eventId: string): Promise<RoomResult<string>> {
    return this.toRoom('enter_event', eventId);
  }

  async end(eventId: string, cancel = false): Promise<RoomResult<true>> {
    try {
      const { error } = await this.client.rpc('end_event', { eid: eventId, cancel });
      return error ? failure(error) : success(true);
    } catch (e) {
      return failure(e);
    }
  }
}
