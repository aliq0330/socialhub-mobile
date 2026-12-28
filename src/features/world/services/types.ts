import type { RoomResult, RoomSummary } from '../engine/ports.ts';
import type { WorldEvent, WorldEventKind } from '../engine/worldEvents.ts';
import type { RoomSeats, SeatAct, SeatPerson } from '../engine/seats.ts';
import type { RoomId, UserId } from '../engine/types.ts';

export interface ChatMessage {
  id: string;
  roomId: RoomId;
  userId: UserId;
  body: string;
  createdAt: string;
}

export type ChatStatus = 'subscribed' | 'closed' | 'error';

/** In-room text chat. Private messages are NOT here: they go through the existing Messages module. */
export interface RoomChatService {
  history(roomId: RoomId, limit?: number): Promise<RoomResult<ChatMessage[]>>;
  send(roomId: RoomId, body: string): Promise<RoomResult<ChatMessage>>;
  remove(messageId: string): Promise<RoomResult<true>>;
  subscribe(roomId: RoomId, handlers: { onMessage(m: ChatMessage): void; onRemoved(id: string): void; onStatus?(s: ChatStatus): void; onPlace?(news: Record<string, unknown>): void }): () => void;
}

export interface RoomSettingsInput {
  name?: string;
  capacity?: number;
  access?: RoomSummary['access'];
  password?: string;
  status?: 'open' | 'locked';
}

/** Host/moderator actions. The backend decides who may do what; these return `forbidden` otherwise. */
export interface RoomAdminService {
  updateRoom(roomId: RoomId, input: RoomSettingsInput): Promise<RoomResult<true>>;
  closeRoom(roomId: RoomId): Promise<RoomResult<true>>;
  kick(roomId: RoomId, userId: UserId): Promise<RoomResult<true>>;
  ban(roomId: RoomId, userId: UserId): Promise<RoomResult<true>>;
  unban(roomId: RoomId, userId: UserId): Promise<RoomResult<true>>;
  mute(roomId: RoomId, userId: UserId, minutes: number): Promise<RoomResult<true>>;
  setModerator(roomId: RoomId, userId: UserId, makeModerator: boolean): Promise<RoomResult<true>>;
  invite(roomId: RoomId, userId: UserId): Promise<RoomResult<true>>;
}

export interface RoomRules {
  seats?: number;
  seatFree?: boolean;
  /** Close every microphone for now. */
  hush?: boolean;
  watch?: boolean;
  watchChat?: boolean;
}

/** The talking seats, spectators and waiting for a place. The database judges; the answer is always the whole row. */
export interface RoomSeatsService {
  seats(roomId: RoomId): Promise<RoomResult<RoomSeats>>;
  seat(roomId: RoomId, act: SeatAct, target?: UserId, n?: number): Promise<RoomResult<RoomSeats>>;
  setRules(roomId: RoomId, rules: RoomRules): Promise<RoomResult<RoomSeats>>;
  watchers(roomId: RoomId): Promise<RoomResult<SeatPerson[]>>;
  /** Tell me when there is a place. */
  wait(roomId: RoomId, on: boolean): Promise<RoomResult<true>>;
  /** A password for an open room, for coins; without one the room is open again. */
  setPassword(roomId: RoomId, password: string, request: string, expected: number): Promise<RoomResult<true>>;
}

export interface RoomFace {
  userId: UserId;
  name: string;
  avatarUrl: string | null;
  friend: boolean;
}

/** Join codes, who is inside each room, and favourite venues. */
export interface RoomExtrasService {
  roomCode(roomId: RoomId): Promise<RoomResult<string | null>>;
  redeemCode(code: string): Promise<RoomResult<RoomId | null>>;
  /** A few people of each of these rooms, friends first. */
  roomFaces(venueId: string, rooms: readonly RoomId[]): Promise<RoomResult<Record<RoomId, RoomFace[]>>>;
  /** What things of the venues cost, in coins, by id ('room_1' = a room for one hour); null: nothing costs coins here. */
  prices(): Promise<RoomResult<Record<string, number> | null>>;
  favorites(): Promise<RoomResult<string[]>>;
  setFavorite(userId: UserId, venueId: string, on: boolean): Promise<RoomResult<true>>;
}

export interface CreateEventInput {
  title: string;
  description: string;
  kind: WorldEventKind;
  venueId: string;
  startsAt: Date;
  endsAt: Date;
  maxParticipants: number;
  access: 'public' | 'friends' | 'invite';
}

export interface WorldEventsService {
  list(onlyMine?: boolean): Promise<RoomResult<WorldEvent[]>>;
  create(input: CreateEventInput): Promise<RoomResult<WorldEvent>>;
  rsvp(eventId: string, going: boolean): Promise<RoomResult<true>>;
  /** Owner starts the event: the backend creates the room and puts the owner in it. Returns the room id. */
  start(eventId: string): Promise<RoomResult<string>>;
  /** Attendee enters a live event's room. Returns the room id. */
  enter(eventId: string): Promise<RoomResult<string>>;
  end(eventId: string, cancel?: boolean): Promise<RoomResult<true>>;
}
