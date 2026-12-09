import type { SupabaseClient } from '@supabase/supabase-js';

import type { JoinedRoom, RoomResult, RoomSummary, WorldRoomService } from '../../engine/ports.ts';
import type { PlayerInfo, RoomId, UserId } from '../../engine/types.ts';
import type { RoomAdminService, RoomSettingsInput } from '../types.ts';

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
}

const ROOM_COLUMNS = 'id, venue_id, name, host_id, max_capacity, access, status, event_id, created_at';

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
export class SupabaseRoomService implements WorldRoomService, RoomAdminService {
  readonly source = 'supabase' as const;
  private readonly client: RpcClient;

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

  async createRoom(input: { venueId: string; name: string; capacity: number; access: RoomSummary['access']; password?: string }): Promise<RoomResult<JoinedRoom>> {
    try {
      const { data, error } = await this.client.rpc('create_room', {
        venue: input.venueId,
        room_name: input.name,
        capacity: input.capacity,
        access_mode: input.access,
        room_password: input.password ?? null,
      });
      if (error) return failure(error);
      return this.finishJoin(data as RoomState);
    } catch (e) {
      return failure(e);
    }
  }

  async joinRoom(roomId: RoomId, password?: string): Promise<RoomResult<JoinedRoom>> {
    try {
      const { data, error } = await this.client.rpc('join_room', { rid: roomId, room_password: password ?? null });
      if (error) return failure(error);
      return this.finishJoin(data as RoomState);
    } catch (e) {
      return failure(e);
    }
  }

  async quickJoin(venueId: string, capacity: number, newRoomName: string): Promise<RoomResult<JoinedRoom>> {
    try {
      const { data, error } = await this.client.rpc('quick_join', { venue: venueId, capacity, new_room_name: newRoomName });
      if (error) return failure(error);
      return this.finishJoin(data as RoomState);
    } catch (e) {
      return failure(e);
    }
  }

  /** The join RPCs return only the membership; fetch the room row and the roster to complete the picture. */
  private async finishJoin(state: RoomState): Promise<RoomResult<JoinedRoom>> {
    const room = await this.client.from('virtual_rooms').select(ROOM_COLUMNS).eq('id', state.room_id).maybeSingle();
    if (room.error) return failure(room.error);
    if (!room.data) return failure({ message: 'not_found' });
    const members = await this.listMembers(state.room_id);
    if (!members.ok) return members;
    const row = room.data as Omit<ListRoomRow, 'participant_count'>;
    const summary = toRoomSummary({ ...row, participant_count: members.value.length });
    return success({
      room: { ...summary, hostId: state.host_id },
      sessionId: state.session_id,
      // Monotonic per join: a rejoin always gets a larger epoch, so receivers drop packets of the old session.
      epoch: Date.parse(state.joined_at),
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

  async heartbeat(roomId: RoomId, sessionId: string): Promise<RoomResult<{ status: RoomSummary['status']; hostId: string | null }>> {
    try {
      const { data, error } = await this.client.rpc('heartbeat_room', { rid: roomId, session: sessionId });
      if (error) return failure(error);
      const d = data as { status: RoomSummary['status']; host_id: string | null };
      return success({ status: d.status, hostId: d.host_id });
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
}
