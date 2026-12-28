import type { SupabaseClient } from '@supabase/supabase-js';

import { SeenAnswers } from '../../../../shared/utils/seen.ts';
import { readClock, type ClockRow, type RoomClock, type RoomKind } from '../../engine/roomClock.ts';
import type { HeartbeatNews, JoinedRoom, NewRoom, RoomPage, RoomQuery, RoomResult, RoomSummary, WorldRoomService } from '../../engine/ports.ts';
import { pageOfRooms } from '../../engine/roomPages.ts';
import { readPeople, readSeats, type RoomSeats, type SeatAct, type SeatPerson } from '../../engine/seats.ts';
import type { PlayerInfo, RoomId, UserId } from '../../engine/types.ts';
import type { RoomAdminService, RoomExtrasService, RoomFace, RoomRules, RoomSeatsService, RoomSettingsInput } from '../types.ts';

import { failure, success } from './errors.ts';

export type RpcClient = Pick<SupabaseClient, 'rpc' | 'from'>;

interface ListRoomRow {
  id: string;
  venue_id: string;
  name: string;
  host_id: string | null;
  max_capacity: number;
  participant_count: number;
  access: RoomSummary['access'];
  status: RoomSummary['status'];
  event_id: string | null;
  created_at: string;
  kind?: RoomKind;
  number?: number | null;
  owner_id?: string | null;
  expires_at?: string | null;
  closing_at?: string | null;
  watchers?: number;
  watch_max?: number;
  seats?: number;
  mates?: number;
  host_name?: string | null;
}

interface ParticipantRow {
  user_id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  is_host: boolean;
  is_moderator: boolean;
  muted: boolean;
}

interface RoomState {
  room_id: string;
  host_id: string | null;
  status: RoomSummary['status'];
  session_id: string;
  joined_at: string;
  watching?: boolean;
}

const ROOM_COLUMNS = 'id, venue_id, name, host_id, max_capacity, access, status, event_id, created_at';
/** Since migration 20270215000000; an older database refuses them (42703) and is asked again without. */
const ROOM_CLOCK_COLUMNS = 'kind, number, owner_id, expires_at, closing_at';
/** The database is older than the app: the function is not there yet. */
const missing = (e: { code?: string } | null) => e?.code === 'PGRST202' || e?.code === '42883';

export const toRoomSummary = (r: ListRoomRow): RoomSummary => ({
  id: r.id,
  venueId: r.venue_id,
  name: r.name,
  hostId: r.host_id,
  access: r.access,
  status: r.status,
  capacity: r.max_capacity,
  members: r.participant_count,
  eventId: r.event_id,
  createdAt: r.created_at,
  kind: r.kind,
  number: r.number ?? null,
  ownerId: r.owner_id ?? null,
  expiresAt: r.expires_at ?? null,
  closingAt: r.closing_at ?? null,
  watchers: r.watchers ?? 0,
  watchMax: r.watch_max ?? 0,
  seats: r.seats ?? 0,
  mates: r.mates ?? 0,
  hostName: r.host_name ?? null,
});

export const toPlayerInfo = (p: ParticipantRow): PlayerInfo => ({
  userId: p.user_id,
  username: p.username,
  displayName: p.display_name?.trim() || p.username,
  avatarUrl: p.avatar_url,
  isHost: p.is_host,
  isModerator: p.is_moderator,
  muted: p.muted,
});

/**
 * The world room backend over Supabase RPCs. Every write is a SECURITY DEFINER function; the client only
 * calls them. Capacity, passwords, bans and "one active room" are enforced in the database, never here.
 */
export class SupabaseRoomService implements WorldRoomService, RoomAdminService, RoomExtrasService, RoomSeatsService {
  readonly source = 'supabase' as const;
  private readonly client: RpcClient;
  private readonly seen = new SeenAnswers();

  constructor(client: RpcClient) {
    this.client = client;
  }

  async listRooms(venueId: string): Promise<RoomResult<RoomSummary[]>> {
    try {
      const { data, error } = await this.client.rpc('list_rooms', { venue: venueId });
      if (error) return failure(error);
      return success(((data ?? []) as ListRoomRow[]).map(toRoomSummary));
    } catch (e) {
      return failure(e);
    }
  }

  async roomPage(query: RoomQuery): Promise<RoomResult<RoomPage>> {
    try {
      const { data, error } = await this.seen.ask(
        this.client, 'room_page',
        { venue: query.venueId, lim: query.limit, search: query.search?.trim() || null, only_: query.only ?? null, room: query.roomId ?? null },
        { name: 'list_rooms', args: { venue: query.venueId } },
      );
      if (error) return failure(error);
      // An older database answers with the whole list.
      if (Array.isArray(data)) return success(pageOfRooms((data as ListRoomRow[]).map(toRoomSummary), query));
      const page = (data ?? {}) as { rooms?: ListRoomRow[]; more?: boolean; total?: number; inside?: number };
      return success({ rooms: (page.rooms ?? []).map(toRoomSummary), more: page.more === true, total: page.total ?? 0, inside: page.inside ?? 0 });
    } catch (e) {
      return failure(e);
    }
  }

  async createRoom(input: NewRoom): Promise<RoomResult<JoinedRoom>> {
    try {
      if (input.request) {
        const opened = await this.client.rpc('room_open', {
          venue: input.venueId, room_name: input.name, access_mode: input.access, request: input.request, seats: input.seats ?? null, free: input.seatFree ?? true,
          watch: input.watch ?? true, expected: input.expected ?? 0, room_password: input.password ?? null, room_settings: input.chat === false ? { chat: false } : {},
        });
        return opened.error ? failure(opened.error) : this.finishJoin(opened.data as RoomState);
      }
      const { data, error } = await this.client.rpc('create_room', {
        venue: input.venueId, room_name: input.name, capacity: input.capacity, access_mode: input.access, room_password: input.password ?? null,
        ...(input.chat === false ? { room_settings: { chat: false } } : {}),
      });
      if (error) return failure(error);
      return this.finishJoin(data as RoomState);
    } catch (e) {
      return failure(e);
    }
  }

  async joinRoom(roomId: RoomId, password?: string, watch = false): Promise<RoomResult<JoinedRoom>> {
    try {
      const { data, error } = await this.client.rpc('enter_room', { rid: roomId, room_password: password ?? null, watch });
      if (error) return failure(error);
      return this.finishJoin(data as RoomState);
    } catch (e) {
      return failure(e);
    }
  }

  async enterHome(ownerId: string): Promise<RoomResult<JoinedRoom>> {
    try {
      const { data, error } = await this.client.rpc('home_enter', { owner: ownerId });
      if (error) return failure(error);
      return this.finishJoin(data as RoomState);
    } catch (e) {
      return failure(e);
    }
  }

  /** The join RPCs return only the membership; fetch the room row and the roster to complete the picture. */
  private async finishJoin(state: RoomState): Promise<RoomResult<JoinedRoom>> {
    const read = (columns: string) => this.client.from('virtual_rooms').select(columns).eq('id', state.room_id).maybeSingle();
    let room = await read(`${ROOM_COLUMNS}, ${ROOM_CLOCK_COLUMNS}`);
    if (room.error?.code === '42703' || room.error?.code === '42501') room = await read(ROOM_COLUMNS);
    if (room.error) return failure(room.error);
    if (!room.data) return failure({ message: 'not_found' });
    const members = await this.listMembers(state.room_id);
    if (!members.ok) return members;
    const row = room.data as unknown as Omit<ListRoomRow, 'participant_count'>;
    const summary = toRoomSummary({ ...row, participant_count: members.value.length });
    return success({
      room: { ...summary, hostId: state.host_id },
      sessionId: state.session_id,
      // Monotonic per join: a rejoin always gets a larger epoch, so receivers drop packets of the old session.
      epoch: Date.parse(state.joined_at),
      watching: state.watching === true,
      members: members.value,
    });
  }

  async leaveRoom(roomId: RoomId): Promise<RoomResult<true>> {
    try {
      const { error } = await this.client.rpc('leave_room', { rid: roomId });
      return error ? failure(error) : success(true);
    } catch (e) {
      return failure(e);
    }
  }

  async heartbeat(roomId: RoomId, sessionId: string): Promise<RoomResult<HeartbeatNews>> {
    try {
      const { data, error } = await this.client.rpc('heartbeat_room', { rid: roomId, session: sessionId });
      if (error) return failure(error);
      const d = data as { status: RoomSummary['status']; host_id: string | null; rev?: number; watchers?: number } & ClockRow;
      return success({ status: d.status, hostId: d.host_id, clock: readClock(d, Date.now()), ...(d.rev === undefined ? {} : { rev: d.rev, watchers: d.watchers ?? 0 }) });
    } catch (e) {
      return failure(e);
    }
  }

  async extendRoom(roomId: RoomId, hours: number, request: string, expected: number): Promise<RoomResult<RoomClock>> {
    try {
      const { data, error } = await this.client.rpc('extend_room', { rid: roomId, hours, request, expected });
      if (error) return failure(error);
      const clock = readClock(data as ClockRow, Date.now());
      return clock ? success(clock) : failure({ message: 'room_closed' });
    } catch (e) {
      return failure(e);
    }
  }

  async listMembers(roomId: RoomId): Promise<RoomResult<PlayerInfo[]>> {
    try {
      const { data, error } = await this.client.rpc('list_room_participants', { rid: roomId });
      if (error) return failure(error);
      return success(((data ?? []) as ParticipantRow[]).map(toPlayerInfo));
    } catch (e) {
      return failure(e);
    }
  }

  // ---- host / moderator ----------------------------------------------------------------------------

  private async call(fn: string, args: Record<string, unknown>): Promise<RoomResult<true>> {
    try {
      const { error } = await this.client.rpc(fn, args);
      return error ? failure(error) : success(true);
    } catch (e) {
      return failure(e);
    }
  }

  updateRoom(roomId: RoomId, input: RoomSettingsInput): Promise<RoomResult<true>> {
    return this.call('update_room', {
      rid: roomId,
      new_name: input.name ?? null,
      new_capacity: input.capacity ?? null,
      new_access: input.access ?? null,
      new_password: input.password ?? null,
      new_status: input.status ?? null,
    });
  }
  closeRoom(roomId: RoomId): Promise<RoomResult<true>> {
    return this.call('close_room', { rid: roomId });
  }
  kick(roomId: RoomId, userId: UserId): Promise<RoomResult<true>> {
    return this.call('kick_user', { rid: roomId, target: userId });
  }
  ban(roomId: RoomId, userId: UserId): Promise<RoomResult<true>> {
    return this.call('ban_user', { rid: roomId, target: userId });
  }
  unban(roomId: RoomId, userId: UserId): Promise<RoomResult<true>> {
    return this.call('unban_user', { rid: roomId, target: userId });
  }
  mute(roomId: RoomId, userId: UserId, minutes: number): Promise<RoomResult<true>> {
    return this.call('mute_user', { rid: roomId, target: userId, minutes });
  }
  setModerator(roomId: RoomId, userId: UserId, makeModerator: boolean): Promise<RoomResult<true>> {
    return this.call('set_moderator', { rid: roomId, target: userId, make_moderator: makeModerator });
  }
  invite(roomId: RoomId, userId: UserId): Promise<RoomResult<true>> {
    return this.call('invite_to_room', { rid: roomId, target: userId });
  }

  // ---- seats, spectators, waiting ------------------------------------------------------------------

  private async row(fn: string, args: Record<string, unknown>): Promise<RoomResult<RoomSeats>> {
    try {
      const { data, error } = await this.client.rpc(fn, args);
      const row = error ? null : readSeats(data);
      return error ? failure(error) : row ? success(row) : failure({ message: 'not_found' });
    } catch (e) {
      return failure(e);
    }
  }
  seats(roomId: RoomId): Promise<RoomResult<RoomSeats>> {
    return this.row('room_seats', { rid: roomId });
  }
  seat(roomId: RoomId, act: SeatAct, target?: UserId, n?: number): Promise<RoomResult<RoomSeats>> {
    return this.row('room_seat', { rid: roomId, act, target: target ?? null, n: n ?? null });
  }
  setRules(roomId: RoomId, rules: RoomRules): Promise<RoomResult<RoomSeats>> {
    return this.row('room_set', { rid: roomId, seats: rules.seats ?? null, free: rules.seatFree ?? null, hush: rules.hush ?? null, watch: rules.watch ?? null, watch_chat: rules.watchChat ?? null });
  }
  async watchers(roomId: RoomId): Promise<RoomResult<SeatPerson[]>> {
    try {
      const { data, error } = await this.client.rpc('room_watchers', { rid: roomId });
      return error ? failure(error) : success(readPeople(data));
    } catch (e) {
      return failure(e);
    }
  }
  wait(roomId: RoomId, on: boolean): Promise<RoomResult<true>> {
    return this.call('room_wait', { rid: roomId, on_: on });
  }
  setPassword(roomId: RoomId, password: string, request: string, expected: number): Promise<RoomResult<true>> {
    return this.call('room_password', { rid: roomId, new_password: password, request, expected });
  }

  // ---- codes, faces, favourites -------------------------------------------------------------------

  async roomCode(roomId: RoomId): Promise<RoomResult<string | null>> {
    try {
      const { data, error } = await this.client.rpc('room_code', { rid: roomId });
      return error ? failure(error) : success((data as string | null) ?? null);
    } catch (e) {
      return failure(e);
    }
  }

  /** The room a code opens, or null when no room has it. The caller is then invited and joins normally. */
  async redeemCode(code: string): Promise<RoomResult<RoomId | null>> {
    try {
      const { data, error } = await this.client.rpc('redeem_room_code', { p_code: code });
      return error ? failure(error) : success((data as string | null) ?? null);
    } catch (e) {
      return failure(e);
    }
  }

  async roomFaces(venueId: string, rooms: readonly RoomId[]): Promise<RoomResult<Record<RoomId, RoomFace[]>>> {
    try {
      const { data, error } = await this.seen.ask(this.client, 'room_faces_seen', { venue: venueId, rooms }, { name: 'venue_room_faces', args: { p_venue: venueId } });
      if (error) return failure(error);
      const out: Record<RoomId, RoomFace[]> = {};
      for (const row of (data ?? []) as Array<{ room_id: string; people: Array<{ user_id: string; name: string; avatar_url: string | null; friend: boolean }> }>) {
        out[row.room_id] = row.people.map((x) => ({ userId: x.user_id, name: x.name, avatarUrl: x.avatar_url, friend: x.friend }));
      }
      return success(out);
    } catch (e) {
      return failure(e);
    }
  }

  /** What things of the venues cost, in coins; null: the database does not ask for coins yet. */
  async prices(): Promise<RoomResult<Record<string, number> | null>> {
    try {
      const { data, error } = await this.client.rpc('place_price_list');
      if (error) return missing(error) ? success(null) : failure(error);
      return success(data as Record<string, number>);
    } catch (e) {
      return failure(e);
    }
  }

  async favorites(): Promise<RoomResult<string[]>> {
    try {
      const { data, error } = await this.client.from('venue_favorites').select('venue_id');
      return error ? failure(error) : success(((data ?? []) as Array<{ venue_id: string }>).map((r) => r.venue_id));
    } catch (e) {
      return failure(e);
    }
  }

  async setFavorite(userId: UserId, venueId: string, on: boolean): Promise<RoomResult<true>> {
    try {
      const table = this.client.from('venue_favorites');
      const { error } = on ? await table.insert({ user_id: userId, venue_id: venueId }) : await table.delete().eq('user_id', userId).eq('venue_id', venueId);
      // Already a favourite (double tap, second device) is not a failure.
      return error && error.code !== '23505' ? failure(error) : success(true);
    } catch (e) {
      return failure(e);
    }
  }
}
