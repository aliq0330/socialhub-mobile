import type { ServiceResult } from '../../../shared/utils/result.ts';
import type {
  ActResult, CatalogEntry, FriendPlaying, GameAction, GameRoom, HistoryEntry, Invitation, LeaderboardPeriod, LeaderboardRow,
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

  /** Realtime "changed" hints for one room (private topic `game:<room id>`). Returns the unsubscribe function. */
  subscribeRoom(roomId: string, handlers: { onChange(): void; onStatus(status: RealtimeStatus): void }): () => void;
}
