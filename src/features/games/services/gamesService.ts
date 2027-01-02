import type { ServiceResult } from '../../../shared/utils/result.ts';
import type { Page } from '../../../shared/paging/pages.ts';
import type { BondGain, TogetherMatch, TogetherSummary } from '../engine/bond.ts';
import type {
  ActResult, CatalogEntry, ChatInvite, FriendPlaying, GameAction, GameReward, HallChoice, GameRoom, HistoryEntry, Invitation, LeaderboardPeriod, LeaderboardRow,
  LeaderboardScope, QueueEntry, RoomGift, RoomMessage, RoomTalk, RoomSnapshot, Visibility,
} from '../engine/types.ts';
import type { Portrait } from '@/core/faces';
import type { AvatarCreatorConfig } from '@/features/avatar/public';
import type { CrewAction, CrewEmote, CrewLine, CrewState } from '../engine/crews.ts';
import type { ChipMatch, ChipRoom, ChipsMe } from '../chips/engine.ts';
import type { SubwayBoard, SubwayBoardKey, SubwayMode, SubwaySubmitResult } from '../games/subway/room.ts';
import type { RunSetup } from '../games/subway/engine/rules.ts';
import type { GhostPacket } from '../games/subway/engine/ghost.ts';
import type { GameStats, GameStatsOf, MatchKind } from '../stats/engine.ts';
import type { RacingBoard, RacingBoardKey, RacingHistoryItem, RacingPeriod, RacingSubmitResult } from '../games/racing/room.ts';
import type { TableLink } from '../table/link.ts';
import type { LobbyPacket } from '../kit/lobby/walk.ts';
import type { GhostPacket as RacingGhostPacket } from '../games/racing/engine/ghost.ts';
import type { RaceTape } from '../games/racing/engine/tape.ts';

export type Source = 'supabase' | 'unavailable';

export interface CreateRoomInput {
  gameId: string;
  name: string;
  visibility: Visibility;
  maxPlayers: number;
  minPlayers: number;
  settings: Record<string, string | number>;
  allowSpectators: boolean;
  /** Entry of a chip table (docs/GAME-CHIPS.md); nothing or 0 = a friendly table. */
  stake?: number;
}

export type RealtimeStatus = 'connecting' | 'connected' | 'reconnecting' | 'closed';

/** What the line of a room brings: something in the match changed, a line was written in the chat, somebody gave a gift. */
export interface RoomHandlers { onChange(): void; onChat?(): void; onGift?(gift: RoomGift): void; onStatus(status: RealtimeStatus): void }

/**
 * Games over the database functions of migration 20260901000000. The server decides everything (who may join, whose turn it is,
 * whether a move is valid, the score, the winner); this port only carries calls. No demo data: without a backend every call
 * answers `not_configured`, and the screens say so.
 */
export interface GamesService {
  readonly source: Source;

  catalog(): Promise<ServiceResult<CatalogEntry[]>>;
  listRooms(gameId: string | null): Promise<ServiceResult<GameRoom[]>>;
  myRooms(): Promise<ServiceResult<GameRoom[]>>;
  friendsPlaying(): Promise<ServiceResult<FriendPlaying[]>>;

  createRoom(input: CreateRoomInput): Promise<ServiceResult<string>>;
  joinRoom(roomId: string, asSpectator?: boolean): Promise<ServiceResult<string>>;
  joinByCode(code: string, asSpectator?: boolean): Promise<ServiceResult<string>>;
  leaveRoom(roomId: string): Promise<ServiceResult<true>>;
  setReady(roomId: string, ready: boolean): Promise<ServiceResult<true>>;
  kick(roomId: string, userId: string): Promise<ServiceResult<true>>;
  updateRoom(roomId: string, patch: { name?: string; visibility?: Visibility; maxPlayers?: number; settings?: Record<string, string | number>; allowSpectators?: boolean }): Promise<ServiceResult<true>>;
  start(roomId: string): Promise<ServiceResult<string>>;
  /** My answer to how the hall begins (docs/GAME-HALLS.md). */
  hallVote(roomId: string, choice: HallChoice): Promise<ServiceResult<true>>;
  rematch(roomId: string): Promise<ServiceResult<true>>;
  /** The host hands the room to another joined player (lobby or results; server: game_transfer_host). */
  transferHost(roomId: string, userId: string): Promise<ServiceResult<true>>;
  /** I go to this side; the host may send somebody else there, and changes two people over when it is full. */
  roomSide(roomId: string, side: 0 | 1, userId?: string): Promise<ServiceResult<true>>;

  /** The room as I may see it (also: heartbeat, lazy timers on the server). */
  state(roomId: string): Promise<ServiceResult<RoomSnapshot>>;
  /** One move. `actionId` makes a retried request harmless (the server answers `duplicate`). */
  act(roomId: string, actionId: string, action: GameAction): Promise<ServiceResult<ActResult>>;

  /** A referee game (docs/GAME-REFEREE.md): one move, or only "look at the clock" when `move` is null (deals the match, runs overdue phases). */
  referee(roomId: string, move: { actionId: string; action: GameAction } | null): Promise<ServiceResult<ActResult>>;

  /** The line to the table server for the running match of a room (docs/TABLE-SERVER.md); null = there is none, the referee function judges. */
  table(roomId: string, changed: () => void, said?: () => void): TableLink | null;

  invite(roomId: string, userId: string): Promise<ServiceResult<string>>;
  myInvites(): Promise<ServiceResult<Invitation[]>>;
  respondInvite(invitationId: string, accept: boolean): Promise<ServiceResult<string | null>>;

  /** `stake`: the chip table to look at; 0 = a friendly one. `choice`: the value of the game's `quickBy` setting (Okey: classic or 101). */
  queueJoin(gameId: string, stake?: number, choice?: string): Promise<ServiceResult<QueueEntry | null>>;
  /** My group before a game, with the invitations I got (docs/GAME-GROUPS.md); asking also says that I am here and looks for a rival. */
  crew(): Promise<ServiceResult<CrewState>>;
  crewDo(action: CrewAction): Promise<ServiceResult<CrewState>>;
  crewInvite(userId: string): Promise<ServiceResult<string>>;
  /** Which group I am in, without saying that I look at its page: for the group's voice, everywhere in the app. */
  crewGlance(): Promise<ServiceResult<CrewState>>;
  /** What everybody of my group looks like, by person: seen by the whole group, friends or not. */
  /** The round pictures of everybody in my room, strangers too (docs/GAME-LOBBY.md). */
  roomFaces(roomId: string): Promise<ServiceResult<Record<string, Portrait>>>;
  crewAvatars(): Promise<ServiceResult<Record<string, AvatarCreatorConfig>>>;
  /** Lines of the group's chat after the one with this number. */
  crewChat(after: number): Promise<ServiceResult<CrewLine[]>>;
  crewSay(body: string): Promise<ServiceResult<CrewLine>>;
  /** News of a group: a line of the chat, or that something about it changed. */
  crewLive(crewId: string, on: { line(l: CrewLine): void; changed(): void; status(live: boolean): void }): () => void;
  /** Emotes and dances between the phones of a group; null without the relay. */
  crewStage(crewId: string, onPacket: (raw: unknown) => void): { send(p: CrewEmote): void; close(): void } | null;
  queueStatus(): Promise<ServiceResult<QueueEntry | null>>;
  queueLeave(): Promise<ServiceResult<true>>;

  /** My chips in one game; null when the game has none (or the server does not know chips yet). */
  chipsMe(gameId: string): Promise<ServiceResult<ChipsMe | null>>;
  /** Free chips for somebody who has run out (server: once in a few hours). Answers with the new balance. */
  chipsFree(gameId: string): Promise<ServiceResult<ChipsMe | null>>;
  /** Entry, pot and who is short, of a waiting room. */
  chipsRoom(roomId: string): Promise<ServiceResult<ChipRoom | null>>;
  /** What everybody put in and got in one match (null: a friendly one). */
  chipsMatch(matchId: string): Promise<ServiceResult<ChipMatch | null>>;

  leaderboard(gameId: string | null, period: LeaderboardPeriod, scope: LeaderboardScope): Promise<ServiceResult<LeaderboardRow[]>>;
  /** My finished matches of every game, newest first, 30 at a time. */
  history(before?: string | null): Promise<ServiceResult<HistoryEntry[]>>;
  /** One page of a person's matches of one game (`userId` null: mine), as far as they show them (server: game_matches). */
  matches(of: { gameId: string; userId: string | null; kind: MatchKind }, before: string | null): Promise<ServiceResult<Page<HistoryEntry, string>>>;
  /** Everything a person played, summed; null while the server does not know statistics (server: game_stats, game_stats_of). */
  stats(userId: string | null): Promise<ServiceResult<GameStats | null>>;
  statsOf(gameId: string, userId: string | null): Promise<ServiceResult<GameStatsOf | null>>;
  /** What I and one other person played together: numbers, game by game, and our bond points (server: together_summary). */
  together(userId: string): Promise<ServiceResult<TogetherSummary>>;
  /** One page of those matches, newest first. */
  togetherMatches(userId: string, offset: number | null): Promise<ServiceResult<Page<TogetherMatch>>>;
  /** What one finished match gave me with each friend who played it. */
  bondsAfter(sessionId: string): Promise<ServiceResult<BondGain[]>>;
  /** What the server booked for me for one finished session (XP and coins), or null when nothing was booked (server: game_my_reward). */
  myReward(sessionId: string): Promise<ServiceResult<GameReward | null>>;

  /** Tables of the virtual venue room I am in (server checks that I am in it right now). */
  venueRooms(venueRoomId: string): Promise<ServiceResult<GameRoom[]>>;
  /** Opens a table in the venue room I am in; same validation as createRoom. */
  createVenueRoom(venueRoomId: string, input: Omit<CreateRoomInput, 'minPlayers' | 'allowSpectators'>): Promise<ServiceResult<string>>;
  joinVenueRoom(roomId: string): Promise<ServiceResult<string>>;

  /** Shares a waiting room I am in into a direct or group chat. `clientId` makes a retry harmless. Returns the message id. */
  shareToChat(roomId: string, conversationId: string, clientId: string): Promise<ServiceResult<string>>;
  /** The card of a shared room as the server lets me see it. */
  chatInvite(messageId: string): Promise<ServiceResult<ChatInvite>>;
  /** Joins through a shared room; the server checks the chat, the message and the room rules. Returns the room id. */
  joinFromChat(messageId: string): Promise<ServiceResult<string>>;

  /**
   * Sends the input tape of a finished Subway run to the judge of the races (docs/GAMES-SERVER.md), which replays it and records the time it
   * finds (never a time the phone claims). `race` needs the room id, and the server then takes the course, level and seed
   * from the room; alone they are the player's own (`setup`).
   */
  submitSubway(input: { mode: SubwayMode; roomId: string | null; tape: number[]; setup: RunSetup }): Promise<ServiceResult<SubwaySubmitResult>>;
  /** Best verified time per user on one course and level in the period (day / week / year start at midnight Europe/Istanbul). */
  subwayLeaderboard(board: SubwayBoardKey): Promise<ServiceResult<SubwayBoard>>;
  /**
   * The ghost topic of a Subway race (`game:<room id>:ghost`, private, joined riders only): send my poses, receive the others'.
   * Pictures only, validated on receive by the caller. Returns `send` and `close`.
   */
  subwayGhosts(roomId: string, onPacket: (raw: unknown) => void): { send(packet: GhostPacket): void; close(): void };

  /**
   * Sends the tape of a finished SocialHub Racing race (inputs + state snapshots) and the car driven to the judge of the races.
   * It replays the tape on the room's circuit, laps, mode and my grid slot (all read from the database) and records the
   * time, best lap and drift score of the replay; a time the phone claims is never sent.
   */
  submitRacing(input: { roomId: string; car: { vehicleId: string; paint: number }; tape: RaceTape }): Promise<ServiceResult<RacingSubmitResult>>;
  /** Best verified SocialHub Racing result per user on one circuit / laps / mode in the period (server: racing_leaderboard). */
  racingLeaderboard(key: RacingBoardKey, period: RacingPeriod): Promise<ServiceResult<RacingBoard>>;
  /** My last finished races, newest first (server: racing_history). */
  racingHistory(): Promise<ServiceResult<RacingHistoryItem[]>>;
  /** My car and paint in a racing lobby, shown to the others and locked when the race starts (server: racing_set_car). */
  racingSetCar(roomId: string, car: { vehicleId: string; paint: number }): Promise<ServiceResult<true>>;
  /** The ghost topic of a racing room (same private topic and rules as subwayGhosts): my car out, the other drivers in. */
  racingGhosts(roomId: string, onPacket: (raw: unknown) => void): { send(packet: RacingGhostPacket): void; close(): void };

  /**
   * The live drawing of one person in a Çiz ve Tahmin Et room (`game:<room id>:draw:<user id>`, private): only that person can send, the people of
   * the room receive (server: can_use_draw_topic). Pictures only, validated on receive by the caller.
   */
  drawing(roomId: string, drawerId: string, onPacket: (raw: unknown) => void): { send(packet: object): void; close(): void };

  /**
   * Where everybody stands in the 3D lobby of a room (`game:<room id>:lobby`, joined people only; docs/GAME-LOBBY.md). Pictures only, validated on
   * receive by the caller. null = there is no relay: people then stand at their places.
   */
  lobby(roomId: string, onPacket: (raw: unknown) => void): { send(packet: LobbyPacket): void; close(): void } | null;

  /** The room's chat, oldest first, only the lines after `after` (server: game_room_chat; joined people only). */
  roomChat(roomId: string, after: number): Promise<ServiceResult<RoomMessage[]>>;
  /** Who reads what I write there now. */
  roomTalk(roomId: string): Promise<ServiceResult<RoomTalk>>;
  /** Writes one line. `clientId` makes a retry harmless. */
  say(roomId: string, body: string, clientId: string): Promise<ServiceResult<number>>;
  /** Average quick-match waiting time in seconds by game id, over the last week (server: game_match_wait). */
  matchWait(): Promise<ServiceResult<Record<string, number>>>;

  /** Realtime "changed" hints for one room (private topic `game:<room id>`). Returns the unsubscribe function. */
  subscribeRoom(roomId: string, handlers: RoomHandlers): () => void;
}
