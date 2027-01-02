import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';

import { normalizeCreatorConfig, portraitOf } from '../../../avatar/public.ts';
import type { TKey } from '../../../../core/i18n/resources.ts';
import { translate } from '../../../../core/i18n/translate.ts';
import { supabaseLive, type OpenLive } from '../../../../core/relay/live.ts';
import { fail, ok, type ServiceResult } from '../../../../shared/utils/result.ts';
import {
  list, mapActResult, mapCatalogEntry, mapChatInvite, mapFriendPlaying, mapGameReward, mapHistoryEntry, mapInvitation, mapLeaderboardRow, mapMatchWait, mapQueue, mapRoom, mapRoomMessage, mapRoomTalk, readRoomHint, mapSnapshot,
} from '../../engine/mappers.ts';
import { isScoreBoard } from '../../engine/shelves.ts';
import { mapGameStats, mapGameStatsOf } from '../../stats/engine.ts';
import { mapRacingBoard, mapRacingHistory, mapRacingSubmit, type RacingBoardKey, type RacingPeriod, type RacingSubmitResult } from '../../games/racing/room.ts';
import type { LobbyPacket } from '../../kit/lobby/walk.ts';
import type { GhostPacket as RacingGhostPacket } from '../../games/racing/engine/ghost.ts';
import type { RaceTape } from '../../games/racing/engine/tape.ts';
import { mapSubmitResult, mapSubwayBoard, type SubwayBoardKey, type SubwayMode } from '../../games/subway/room.ts';
import type { GhostPacket } from '../../games/subway/engine/ghost.ts';
import type { RunSetup } from '../../games/subway/engine/rules.ts';
import { mapChipMatch, mapChipRoom, mapChipsMe } from '../../chips/engine.ts';
import { mapBondGain, mapTogetherMatch, mapTogetherSummary } from '../../engine/bond.ts';
import { offsetPage } from '../../../../shared/paging/pages.ts';
import { PAGE_SIZE } from '../../../../shared/paging/readPage.ts';
import { SeenAnswers } from '../../../../shared/utils/seen.ts';
import type { RaceGame } from '../../games/raceJudge.ts';
import { sendRun } from '../sendRun.ts';
import { TableLink } from '../../table/link.ts';
import { NO_CREWS, crewCall, mapCrewLine, mapCrewState, type CrewAction, type CrewEmote, type CrewLine, type CrewState } from '../../engine/crews.ts';
import type { HallChoice, HistoryEntry } from '../../engine/types.ts';
import { mapGameError } from '../errors.ts';
import type { GamesService, RealtimeStatus, RoomHandlers } from '../gamesService.ts';

export type GamesClient = Pick<SupabaseClient, 'rpc' | 'channel' | 'removeChannel' | 'realtime' | 'auth' | 'functions'>;

/** The verifier answers `{error: code}` with a non-2xx status; supabase-js hands the Response over as `error.context`. */
export async function functionErrorCode(error: unknown): Promise<string> {
  const ctx = (error as { context?: unknown } | null)?.context;
  if (ctx && typeof (ctx as Response).json === 'function') {
    try {
      const body = (await (ctx as Response).json()) as { error?: unknown };
      if (typeof body.error === 'string') return body.error;
    } catch {
      // not JSON
    }
  }
  return '';
}

/** Opens a private topic between the phones of a game room (`game:<room>:ghost`, `game:<room>:draw:<drawer>`). */
export type LivePictures = <P extends object>(topic: string, onPacket: (raw: unknown) => void) => { send(packet: P): void; close(): void };

export class SupabaseGamesService implements GamesService {
  readonly source = 'supabase' as const;
  private readonly client: GamesClient;
  private readonly seen = new SeenAnswers();
  private readonly live: LivePictures | null;
  private readonly hints: OpenLive;
  /** Address of the table server (docs/TABLE-SERVER.md). */
  private readonly tables: string | null;
  /** The line of the match I am in. */
  private line: TableLink | null = null;
  /** Address of the judge of the races (docs/GAMES-SERVER.md). */
  private readonly races: string | null;

  /** `live` carries the ghosts and drawings, `hints` the news of a room (the relay on Cloudflare); without them both go through Supabase Realtime. */
  constructor(client: GamesClient, live: LivePictures | null = null, hints: OpenLive = supabaseLive(client), tables: string | null = null, races: string | null = null) {
    this.tables = tables;
    this.races = races;
    this.client = client;
    this.live = live;
    this.hints = hints;
  }

  /** `seenName`: the same function in the form that says "it has not changed" instead of sending a list again. */
  private async rpc<T>(name: string, args: Record<string, unknown>, map: (raw: unknown) => T, seenName?: string): Promise<ServiceResult<T>> {
    try {
      const { data, error } = seenName ? await this.seen.ask(this.client, seenName, args, { name, args }) : await this.client.rpc(name, args);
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

  /** "Not there any more" says nothing to somebody who typed a wrong letter. */
  private async byCode<T>(asked: Promise<ServiceResult<T>>, none: TKey): Promise<ServiceResult<T>> {
    const r = await asked;
    return !r.ok && r.error.code === 'not_found' ? fail<T>('not_found', translate(none)) : r;
  }

  private done(name: string, args: Record<string, unknown>) {
    return this.rpc<true>(name, args, () => true as const);
  }

  catalog() {
    return this.rpc('game_catalog', {}, (raw) => list(raw).map(mapCatalogEntry), 'game_catalog_seen');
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
    if (input.stake) {
      return this.rpc(
        'game_create_table',
        { game: input.gameId, room_name: input.name.trim(), room_visibility: input.visibility, max_people: input.maxPlayers, room_settings: input.settings, spectators: input.allowSpectators, stake: input.stake },
        String,
      );
    }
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
    return this.byCode(this.rpc('game_join_by_code', { room_code: code.trim().toUpperCase(), as_spectator: asSpectator }, String), 'games.errors.codeNoRoom');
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
  hallVote(roomId: string, choice: HallChoice) {
    return this.done('game_hall_vote', { room: roomId, choice });
  }
  rematch(roomId: string) {
    return this.done('game_rematch', { room: roomId });
  }
  transferHost(roomId: string, userId: string) {
    return this.done('game_transfer_host', { room: roomId, target: userId });
  }
  roomSide(roomId: string, side: 0 | 1, userId?: string) {
    return this.done('game_room_side', { room: roomId, side, target: userId ?? null });
  }

  state(roomId: string) {
    return this.rpc('game_state', { room: roomId }, mapSnapshot);
  }
  act(roomId: string, actionId: string, action: Parameters<GamesService['act']>[2]) {
    return this.rpc('game_act', { room: roomId, action_id: actionId, action }, mapActResult);
  }

  async referee(roomId: string, move: Parameters<GamesService['referee']>[1]) {
    type Out = ReturnType<typeof mapActResult>;
    try {
      const { data, error } = await this.client.functions.invoke('game-referee', { body: move ? { room: roomId, action_id: move.actionId, action: move.action } : { room: roomId } });
      if (error) {
        const code = await functionErrorCode(error);
        const e = mapGameError(code ? { message: code } : error);
        return fail<Out>(e.code, e.message);
      }
      return ok(mapActResult(data));
    } catch (error) {
      const e = mapGameError(error);
      return fail<Out>(e.code, e.message);
    }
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

  queueJoin(gameId: string, stake = 0, choice?: string) {
    if (choice !== undefined) return this.rpc('game_queue_join_as', { game: gameId, stake, choice }, mapQueue);
    return stake > 0 ? this.rpc('game_queue_join_table', { game: gameId, stake }, mapQueue) : this.rpc('game_queue_join', { game: gameId }, mapQueue);
  }
  async crew(): Promise<ServiceResult<CrewState>> {
    const r = await this.rpc('game_crew_state', {}, mapCrewState);
    // A database without the groups yet: the page simply does not show them.
    return !r.ok && r.error.code === 'missing' ? ok(NO_CREWS) : r;
  }
  crewDo(action: CrewAction) {
    const asked = this.rpc(...crewCall(action), mapCrewState);
    return action.type === 'join' ? this.byCode(asked, 'games.errors.codeNoCrew') : asked;
  }
  crewGlance() {
    return this.rpc('game_crew_glance', {}, mapCrewState);
  }
  roomFaces(roomId: string) {
    return this.rpc('game_room_faces', { room: roomId }, (v) => Object.fromEntries(Object.entries((v ?? {}) as Record<string, unknown>).map(([id, c]) => [id, portraitOf(normalizeCreatorConfig(c))])));
  }
  crewAvatars() {
    return this.rpc('game_crew_avatars', {}, (v) => Object.fromEntries(Object.entries((v ?? {}) as Record<string, unknown>).map(([id, c]) => [id, normalizeCreatorConfig(c)])));
  }
  crewChat(after: number) {
    return this.rpc('game_crew_chat', { after }, (v) => list(v).map(mapCrewLine));
  }
  crewSay(body: string) {
    return this.rpc('game_crew_post', { message: body }, mapCrewLine);
  }
  crewLive(crewId: string, on: { line(l: CrewLine): void; changed(): void; status(live: boolean): void }) {
    const channel = this.hints(`crew:${crewId}`, {
      events: ['message', 'crew', 'membership'],
      onEvent: (event, payload) => (event === 'message' ? on.line(mapCrewLine(payload)) : on.changed()),
      onStatus: (s) => on.status(s === 'connected'),
    });
    return () => channel.close();
  }
  crewStage(crewId: string, onPacket: (raw: unknown) => void) {
    return this.live ? this.live<CrewEmote>(`crew:${crewId}:stage`, onPacket) : null;
  }
  crewInvite(userId: string) {
    return this.rpc('game_crew_invite', { target: userId }, String);
  }
  queueStatus() {
    return this.rpc('game_queue_status', {}, mapQueue);
  }
  queueLeave() {
    return this.done('game_queue_leave', {});
  }

  /** A read of something newer (chips, statistics). A server without it (the app can be newer than the database) means: null. */
  private async maybe<T>(name: string, args: Record<string, unknown>, map: (raw: unknown) => T | null): Promise<ServiceResult<T | null>> {
    try {
      const { data, error } = await this.client.rpc(name, args);
      if (!error) return ok(map(data));
      if (error.code === 'PGRST202' || error.code === '42883') return ok(null);
      const e = mapGameError(error);
      return fail<T | null>(e.code, e.message);
    } catch (error) {
      const e = mapGameError(error);
      return fail<T | null>(e.code, e.message);
    }
  }
  chipsMe(gameId: string) {
    return this.maybe('chips_me', { game: gameId }, (raw) => mapChipsMe(raw, Date.now()));
  }
  chipsFree(gameId: string) {
    return this.maybe('chips_claim_free', { game: gameId }, (raw) => mapChipsMe(raw, Date.now()));
  }
  chipsRoom(roomId: string) {
    return this.maybe('chips_room', { room: roomId }, mapChipRoom);
  }
  chipsMatch(matchId: string) {
    return this.maybe('chips_match', { match: matchId }, mapChipMatch);
  }

  roomChat(roomId: string, after: number) {
    return this.rpc('game_room_chat', { room: roomId, after_id: after }, (raw) => list(raw).map(mapRoomMessage));
  }

  roomTalk(roomId: string) {
    return this.rpc('game_room_talk', { room: roomId }, mapRoomTalk);
  }

  async say(roomId: string, body: string, clientId: string) {
    const r = await this.rpc('game_room_say', { room: roomId, body, client_id: clientId }, Number);
    // During a match the others hear of it over the table's line and fetch it; nobody asks the database again and again.
    if (r.ok && this.line?.room === roomId) this.line.said();
    return r;
  }

  matchWait() {
    return this.rpc('game_match_wait', {}, mapMatchWait);
  }

  leaderboard(gameId: string | null, period: string, scope: string) {
    // Okey runs on its own server and keeps its own results: ranked by games won.
    if (gameId === 'okey') return this.rpc('okey_leaderboard', { period, scope, lim: 50 }, (raw) => list(raw).map(mapLeaderboardRow));
    // The result of most games says who won, not how many points a match is worth: they are ranked by wins too.
    if (gameId && !isScoreBoard(gameId)) return this.rpc('game_wins_leaderboard', { game: gameId, period, scope, lim: 50 }, (raw) => list(raw).map(mapLeaderboardRow));
    return this.rpc('game_leaderboard', { game: gameId, period, scope, lim: 50 }, (raw) => list(raw).map(mapLeaderboardRow));
  }
  myReward(sessionId: string) {
    return this.rpc('game_my_reward', { sid: sessionId }, mapGameReward);
  }
  async history(before: string | null = null) {
    const all = await this.maybe('game_matches', { lim: 30, before_time: before }, (raw) => list(raw).map(mapHistoryEntry));
    if (!all.ok || all.value) return all as ServiceResult<HistoryEntry[]>;
    return this.rpc('game_history', { lim: 30, before_time: before }, (raw) => list(raw).map(mapHistoryEntry));
  }
  matches(of: Parameters<GamesService['matches']>[0], before: string | null) {
    return this.rpc('game_matches', { target: of.userId, gid: of.gameId, is_quick: of.kind === 'quick', lim: PAGE_SIZE, before_time: before }, (raw) => {
      const items = list(raw).map(mapHistoryEntry);
      return { items, next: items.length >= PAGE_SIZE ? items[items.length - 1]!.playedAt : null };
    });
  }
  stats(userId: string | null) {
    return this.maybe('game_stats', { target: userId }, mapGameStats);
  }
  statsOf(gameId: string, userId: string | null) {
    return this.maybe('game_stats_of', { gid: gameId, target: userId }, mapGameStatsOf);
  }
  together(userId: string) {
    return this.rpc('together_summary', { other: userId }, mapTogetherSummary);
  }
  togetherMatches(userId: string, offset: number | null) {
    return this.rpc('together_matches', { other: userId, lim: PAGE_SIZE, off: offset ?? 0 }, (raw) => offsetPage(list(raw).map(mapTogetherMatch), offset ?? 0, PAGE_SIZE));
  }
  bondsAfter(sessionId: string) {
    return this.rpc('together_after', { sid: sessionId }, (raw) => list(raw).map(mapBondGain));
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

  /** A finished run goes to the judge on Cloudflare; when it cannot be reached, to the Edge Function that does the same. */
  private async judge<T>(game: RaceGame, body: Record<string, unknown>, map: (raw: unknown) => T): Promise<ServiceResult<T>> {
    try {
      const token = this.races ? (await this.client.auth.getSession()).data.session?.access_token : null;
      const answer = this.races && token ? await sendRun(this.races, game, token, body) : null;
      if (answer && 'data' in answer) return ok(map(answer.data));
      const { data, error } = answer ? { data: null, error: answer } : await this.client.functions.invoke(`${game}-verify`, { body });
      if (!error) return ok(map(data));
      const code = answer ? answer.error : await functionErrorCode(error);
      const e = mapGameError(code ? { message: code } : error);
      return fail<T>(e.code, e.message);
    } catch (error) {
      const e = mapGameError(error);
      return fail<T>(e.code, e.message);
    }
  }

  submitSubway(input: { mode: SubwayMode; roomId: string | null; tape: number[]; setup: RunSetup }) {
    // In a race the server knows the setup from the room and asks nobody.
    return this.judge('subway', { mode: input.mode, room: input.roomId, tape: input.tape, ...(input.mode === 'solo' ? { setup: input.setup } : null) }, mapSubmitResult);
  }
  subwayLeaderboard(board: SubwayBoardKey) {
    return this.rpc('subway_leaderboard', { mode: board.mode, period: board.period, lim: 50, course: board.course, level: board.level }, mapSubwayBoard);
  }

  /**
   * The riders of a race send their poses here (`game:<room id>:ghost`); realtime.messages policies (can_use_subway_ghost) let
   * only the room's joined riders send and receive, and only while the race room is open. The relay asks the same function.
   */
  subwayGhosts(roomId: string, onPacket: (raw: unknown) => void) {
    return this.pictures<GhostPacket>(`game:${roomId}:ghost`, 'pose', onPacket);
  }

  submitRacing(input: { roomId: string; car: { vehicleId: string; paint: number }; tape: RaceTape }): Promise<ServiceResult<RacingSubmitResult>> {
    return this.judge('racing', { room: input.roomId, car: input.car, tape: input.tape }, mapRacingSubmit);
  }

  racingLeaderboard(key: RacingBoardKey, period: RacingPeriod) {
    return this.rpc('racing_leaderboard', { track: key.track, laps: key.laps, mode: key.mode, period, lim: 50 }, mapRacingBoard);
  }

  racingHistory() {
    return this.rpc('racing_history', { lim: 20 }, mapRacingHistory);
  }

  racingSetCar(roomId: string, car: { vehicleId: string; paint: number }) {
    return this.done('racing_set_car', { room: roomId, vehicle: car.vehicleId, paint: car.paint });
  }

  /** Racing uses the same private ghost topic (can_use_subway_ghost allows racing rooms too). */
  racingGhosts(roomId: string, onPacket: (raw: unknown) => void) {
    return this.pictures<RacingGhostPacket>(`game:${roomId}:ghost`, 'pose', onPacket);
  }

  drawing(roomId: string, drawerId: string, onPacket: (raw: unknown) => void) {
    return this.pictures<object>(`game:${roomId}:draw:${drawerId}`, 'ink', onPacket);
  }

  /** Only through the relay: Supabase has no rule for this topic. */
  table(roomId: string, changed: () => void, said?: () => void) {
    if (!this.tables) return null;
    this.line = new TableLink({ url: this.tables, room: roomId, changed, said, token: async () => (await this.client.auth.getSession()).data.session?.access_token ?? null });
    return this.line;
  }

  lobby(roomId: string, onPacket: (raw: unknown) => void) {
    return this.live ? this.live<LobbyPacket>(`game:${roomId}:lobby`, onPacket) : null;
  }

  /** A private broadcast topic between phones: ghosts of a race, a live drawing. The server decides who may send and receive. */
  private pictures<P extends object>(topic: string, event: string, onPacket: (raw: unknown) => void): { send(packet: P): void; close(): void } {
    if (this.live) return this.live(topic, onPacket);
    let channel: RealtimeChannel | null = null;
    let closed = false;
    void (async () => {
      try {
        const token = (await this.client.auth.getSession()).data.session?.access_token;
        if (token) await this.client.realtime.setAuth(token);
      } catch {
        // without a fresh token the channel fails and the race simply shows no pictures
      }
      if (closed) return;
      const ch = this.client.channel(topic, { config: { private: true, broadcast: { self: false, ack: false } } });
      ch.on('broadcast', { event }, (msg: { payload?: unknown }) => onPacket(msg.payload)).subscribe();
      channel = ch;
    })();
    return {
      send: (packet: P) => {
        if (channel && !closed) void channel.send({ type: 'broadcast', event, payload: packet }).catch(() => undefined);
      },
      close: () => {
        closed = true;
        if (channel) void this.client.removeChannel(channel);
        channel = null;
      },
    };
  }

  /**
   * `game:<room>` is written only by the database. It carries no game data, only "changed": the snapshot is always fetched with game_state
   * (which applies the viewer's redaction). Subscribing is not authorisation: the server asks can_use_game_topic.
   */
  subscribeRoom(roomId: string, handlers: RoomHandlers) {
    handlers.onStatus('connecting');
    const channel = this.hints(`game:${roomId}`, { events: ['changed'], onEvent: (_, payload) => {
      const hint = readRoomHint(payload);
      if (hint.kind === 'gift') handlers.onGift?.(hint.gift);
      else if (hint.kind === 'chat' && handlers.onChat) handlers.onChat();
      else handlers.onChange();
    }, onStatus: handlers.onStatus });
    return () => channel.close();
  }
}
