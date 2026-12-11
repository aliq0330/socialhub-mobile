import type { ServiceResult } from '../../../shared/utils/result.ts';
import type {
  ActResult, CatalogEntry, ChatInvite, FriendPlaying, GameAction, GameRoom, HistoryEntry, Invitation, LeaderboardPeriod, LeaderboardRow,
  LeaderboardScope, QueueEntry, RoomSnapshot, Visibility,
} from '../engine/types.ts';

export type Source = 'supabase' | 'unavailable';

export interface CreateRoomInput {
  gameId: string;
  name: string;
  visibility: Visibility;
  maxPlayers: number;
  minPlayers: number;
  settings: Record<string, string | number>;
  allowSpectators: boolean;
}

export type RealtimeStatus = 'connecting' | 'connected' | 'reconnecting' | 'closed';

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
  rematch(roomId: string): Promise<ServiceResult<true>>;

  /** The room as I may see it (also: heartbeat, lazy timers on the server). */
  state(roomId: string): Promise<ServiceResult<RoomSnapshot>>;
  /** One move. `actionId` makes a retried request harmless (the server answers `duplicate`). */
  act(roomId: string, actionId: string, action: GameAction): Promise<ServiceResult<ActResult>>;

  invite(roomId: string, userId: string): Promise<ServiceResult<string>>;
  myInvites(): Promise<ServiceResult<Invitation[]>>;
  respondInvite(invitationId: string, accept: boolean): Promise<ServiceResult<string | null>>;

  queueJoin(gameId: string): Promise<ServiceResult<QueueEntry | null>>;
  queueStatus(): Promise<ServiceResult<QueueEntry | null>>;
  queueLeave(): Promise<ServiceResult<true>>;

  leaderboard(gameId: string | null, period: LeaderboardPeriod, scope: LeaderboardScope): Promise<ServiceResult<LeaderboardRow[]>>;
  history(before?: string | null): Promise<ServiceResult<HistoryEntry[]>>;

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

  /** Realtime "changed" hints for one room (private topic `game:<room id>`). Returns the unsubscribe function. */
  subscribeRoom(roomId: string, handlers: { onChange(): void; onStatus(status: RealtimeStatus): void }): () => void;
}
