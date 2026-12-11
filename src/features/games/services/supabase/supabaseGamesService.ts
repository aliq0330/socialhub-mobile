import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';

import { fail, ok, type ServiceResult } from '../../../../shared/utils/result.ts';
import {
  list, mapActResult, mapCatalogEntry, mapChatInvite, mapFriendPlaying, mapHistoryEntry, mapInvitation, mapLeaderboardRow, mapQueue, mapRoom, mapSnapshot,
} from '../../engine/mappers.ts';
import { mapGameError } from '../errors.ts';
import type { GamesService, RealtimeStatus } from '../gamesService.ts';

export type GamesClient = Pick<SupabaseClient, 'rpc' | 'channel' | 'removeChannel' | 'realtime' | 'auth'>;

const toStatus = (status: string): RealtimeStatus => (status === 'SUBSCRIBED' ? 'connected' : status === 'CLOSED' ? 'closed' : 'reconnecting');

export class SupabaseGamesService implements GamesService {
  readonly source = 'supabase' as const;
  private readonly client: GamesClient;

  constructor(client: GamesClient) {
    this.client = client;
  }

  private async rpc<T>(name: string, args: Record<string, unknown>, map: (raw: unknown) => T): Promise<ServiceResult<T>> {
    try {
      const { data, error } = await this.client.rpc(name, args);
      if (error) {
        const e = mapGameError(error);
        return fail<T>(e.code, e.message);
      }
      return ok(map(data));
    } catch (error) {
      const e = mapGameError(error);
      return fail<T>(e.code, e.message);
    }
  }

  private done(name: string, args: Record<string, unknown>) {
    return this.rpc<true>(name, args, () => true as const);
  }

  catalog() {
    return this.rpc('game_catalog', {}, (raw) => list(raw).map(mapCatalogEntry));
  }
  listRooms(gameId: string | null) {
    return this.rpc('game_list_rooms', { game: gameId, lim: 30 }, (raw) => list(raw).map(mapRoom));
  }
  myRooms() {
    return this.rpc('game_my_rooms', {}, (raw) => list(raw).map(mapRoom));
  }
  friendsPlaying() {
    return this.rpc('game_friends_playing', {}, (raw) => list(raw).map(mapFriendPlaying));
  }

  createRoom(input: Parameters<GamesService['createRoom']>[0]) {
    return this.rpc(
      'game_create_room',
      {
        game: input.gameId,
        room_name: input.name.trim(),
        room_visibility: input.visibility,
        max_people: input.maxPlayers,
        min_people: input.minPlayers,
        room_settings: input.settings,
        spectators: input.allowSpectators,
      },
      String,
    );
  }
  joinRoom(roomId: string, asSpectator = false) {
    return this.rpc('game_join_room', { room: roomId, as_spectator: asSpectator }, String);
  }
  joinByCode(code: string, asSpectator = false) {
    return this.rpc('game_join_by_code', { room_code: code.trim().toUpperCase(), as_spectator: asSpectator }, String);
  }
  leaveRoom(roomId: string) {
    return this.done('game_leave_room', { room: roomId });
  }
  setReady(roomId: string, ready: boolean) {
    return this.done('game_set_ready', { room: roomId, ready });
  }
  kick(roomId: string, userId: string) {
    return this.done('game_kick', { room: roomId, target: userId });
  }
  updateRoom(roomId: string, patch: Parameters<GamesService['updateRoom']>[1]) {
    return this.done('game_update_room', {
      room: roomId,
      room_name: patch.name ?? null,
      room_visibility: patch.visibility ?? null,
      max_people: patch.maxPlayers ?? null,
      room_settings: patch.settings ?? null,
      spectators: patch.allowSpectators ?? null,
    });
  }
  start(roomId: string) {
    return this.rpc('game_start', { room: roomId }, String);
  }
  rematch(roomId: string) {
    return this.done('game_rematch', { room: roomId });
  }

  state(roomId: string) {
    return this.rpc('game_state', { room: roomId }, mapSnapshot);
  }
  act(roomId: string, actionId: string, action: Parameters<GamesService['act']>[2]) {
    return this.rpc('game_act', { room: roomId, action_id: actionId, action }, mapActResult);
  }

  invite(roomId: string, userId: string) {
    return this.rpc('game_invite', { room: roomId, target: userId }, String);
  }
  myInvites() {
    return this.rpc('game_my_invites', {}, (raw) => list(raw).map(mapInvitation));
  }
  respondInvite(invitationId: string, accept: boolean) {
    return this.rpc('game_respond_invite', { invitation: invitationId, accept }, (raw) => (typeof raw === 'string' ? raw : null));
  }

  queueJoin(gameId: string) {
    return this.rpc('game_queue_join', { game: gameId }, mapQueue);
  }
  queueStatus() {
    return this.rpc('game_queue_status', {}, mapQueue);
  }
  queueLeave() {
    return this.done('game_queue_leave', {});
  }

  leaderboard(gameId: string | null, period: string, scope: string) {
    return this.rpc('game_leaderboard', { game: gameId, period, scope, lim: 50 }, (raw) => list(raw).map(mapLeaderboardRow));
  }
  history(before: string | null = null) {
    return this.rpc('game_history', { lim: 30, before_time: before }, (raw) => list(raw).map(mapHistoryEntry));
  }

  venueRooms(venueRoomId: string) {
    return this.rpc('game_venue_rooms', { venue_room: venueRoomId }, (raw) => list(raw).map(mapRoom));
  }
  createVenueRoom(venueRoomId: string, input: Parameters<GamesService['createVenueRoom']>[1]) {
    return this.rpc(
      'game_create_venue_room',
      { venue_room: venueRoomId, game: input.gameId, room_name: input.name.trim(), room_visibility: input.visibility, max_people: input.maxPlayers, room_settings: input.settings },
      String,
    );
  }
  joinVenueRoom(roomId: string) {
    return this.rpc('game_join_venue_room', { room: roomId, as_spectator: false }, String);
  }

  shareToChat(roomId: string, conversationId: string, clientId: string) {
    return this.rpc('game_share_to_chat', { room: roomId, cid: conversationId, client_id: clientId }, (raw) => String((raw as { id?: unknown } | null)?.id ?? ''));
  }
  chatInvite(messageId: string) {
    return this.rpc('game_chat_invite', { message: messageId }, mapChatInvite);
  }
  joinFromChat(messageId: string) {
    return this.rpc('game_join_from_chat', { message: messageId }, String);
  }

  /**
   * Private Broadcast topic written only by the database. It carries no game data, only "changed": the snapshot is always
   * fetched with game_state (which applies the viewer's redaction). Subscribing is not authorisation: realtime.messages
   * policies call can_use_game_topic on the server.
   */
  subscribeRoom(roomId: string, handlers: { onChange(): void; onStatus(status: RealtimeStatus): void }) {
    let channel: RealtimeChannel | null = null;
    let closed = false;
    handlers.onStatus('connecting');
    void (async () => {
      try {
        const token = (await this.client.auth.getSession()).data.session?.access_token;
        if (token) await this.client.realtime.setAuth(token);
      } catch {
        // No token refresh: the channel will report an error and the screen falls back to polling.
      }
      if (closed) return;
      const ch = this.client.channel(`game:${roomId}`, { config: { private: true, broadcast: { self: false, ack: false } } });
      ch.on('broadcast', { event: 'changed' }, () => handlers.onChange()).subscribe((status) => {
        if (!closed) handlers.onStatus(toStatus(status));
      });
      channel = ch;
    })();
    return () => {
      closed = true;
      if (channel) void this.client.removeChannel(channel);
      channel = null;
    };
  }
}
