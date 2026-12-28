import type { MovePacket, EmotePacket } from './protocol.ts';
import type { RoomClock, RoomKind } from './roomClock.ts';
import type { PlayerInfo, RoomId, UserId } from './types.ts';

/** A member as the realtime layer sees them (Presence). */
export interface PresenceMember {
  userId: string;
  epoch: number;
  /** ms since epoch at which the member joined the channel (their clock; informational only). */
  joinedAt: number;
  /** The app is in the background: the character waits where it stood until they return or the relay's grace runs out. */
  away?: boolean;
}

export type ControlEvent =
  | { type: 'kicked'; userId: string; reason?: string }
  | { type: 'room_closed' }
  | { type: 'moved'; roomId: RoomId }
  /** A moderator removed a chat message. Advisory: clients also reconcile with the database. */
  | { type: 'message_removed'; id: string }
  /** The home the room is in has changed (its plan, or a lamp or door in it). A hint only: clients read the truth from the database. */
  | HomeHint;

export interface HomeHint {
  type: 'home';
  what: 'plan' | 'state';
  /** The version of the plan, or the thing that was switched. */
  version?: number;
  id?: string;
  on?: boolean;
}

export type TransportStatus = 'subscribed' | 'closed' | 'error' | 'timed_out';

export interface TransportHandlers {
  onStatus(status: TransportStatus): void;
  onPresence(members: readonly PresenceMember[]): void;
  onMove(raw: unknown): void;
  onEmote(raw: unknown): void;
  onControl(event: ControlEvent): void;
  /** How many watch without a body. */
  onWatchers?(count: number): void;
  /** An emote of a spectator. */
  onWatchEmote?(raw: unknown): void;
  /** Somebody does not know yet where I stand. */
  onAsked?(): void;
}

/**
 * Realtime transport port. The Supabase adapter implements it with a private Broadcast+Presence channel;
 * tests and demo mode use the loopback implementation. Movement never goes through Postgres.
 */
export interface WorldTransport {
  /** Opens (or re-opens) the channel for the room and starts delivering to `handlers`. */
  open(roomId: RoomId, self: { userId: string; epoch: number; /** Without a body: seen by nobody. */ watching?: boolean }, handlers: TransportHandlers): Promise<void>;
  close(): Promise<void>;
  sendMove(packet: MovePacket): void;
  sendEmote(packet: EmotePacket): void;
  sendControl(event: ControlEvent): void;
  /** Said just before closing when the app goes to the background: keep my character where this packet says. Without it one simply leaves. */
  sendAway?(packet: MovePacket): void;
}

export type RoomErrorCode =
  | 'not_signed_in'
  | 'not_found'
  | 'room_closed'
  | 'room_full'
  | 'room_locked'
  | 'banned'
  | 'not_allowed'
  | 'wrong_password'
  | 'password_required'
  | 'invalid_input'
  | 'forbidden'
  | 'not_in_room'
  | 'session_replaced'
  | 'removed'
  | 'moved'
  | 'timed_out'
  | 'muted'
  | 'rate_limited'
  | 'chat_off'
  | 'venue_closed'
  | 'too_many_rooms'
  | 'price_changed'
  | 'not_enough_coins'
  | 'room_too_long'
  | 'watch_full'
  | 'watch_off'
  | 'watch_quiet'
  | 'watching_only'
  | 'seat_ask'
  | 'seat_none'
  | 'helpers_full'
  | 'password_costs'
  | 'network'
  | 'unknown';

export interface RoomSummary {
  id: RoomId;
  venueId: string;
  name: string;
  hostId: string | null;
  access: 'public' | 'friends' | 'invite' | 'password';
  status: 'open' | 'locked' | 'closed';
  capacity: number;
  members: number;
  eventId: string | null;
  createdAt: string;
  /** Who the room belongs to: nobody ('open', with a `number`), whoever paid for it ('private'), a wedding, or no rule ('free': homes, events). */
  kind?: RoomKind;
  number?: number | null;
  ownerId?: string | null;
  /** ISO times of the server; null or missing: the room has no clock. */
  expiresAt?: string | null;
  closingAt?: string | null;
  /** Spectators now and at most, talking seats, friends of mine inside, and who runs it. */
  watchers?: number;
  watchMax?: number;
  seats?: number;
  mates?: number;
  hostName?: string | null;
}

/** Opening a room of one's own is free; a password costs coins: the price is shown first and sent back, so nobody pays one they did not see. */
export interface NewRoom {
  venueId: string;
  name: string;
  /** Homes choose it; every other venue has its own number. */
  capacity: number;
  access: RoomSummary['access'];
  password?: string;
  chat?: boolean;
  /** Talking seats (2, 4, 6, 8), whether one may simply sit down there, whether spectators are welcome. */
  seats?: number;
  seatFree?: boolean;
  watch?: boolean;
  /** One id per try: a repeated request is not paid twice. */
  request?: string;
  expected?: number;
}

export interface HeartbeatNews {
  status: RoomSummary['status'];
  hostId: string | null;
  clock?: RoomClock;
  /** Changes with everything about the seats; spectators now. */
  rev?: number;
  watchers?: number;
}

/** What to show of a venue's rooms. */
export interface RoomQuery {
  venueId: string;
  /** How many at most; the list grows when somebody asks for more. */
  limit: number;
  search?: string;
  only?: 'friends' | 'mine';
  /** Who asks. The server knows it anyway; only a list put together on the phone needs it. */
  me: UserId;
  /** Just this one. */
  roomId?: RoomId;
}
export interface RoomPage {
  rooms: RoomSummary[];
  /** There are more than `limit`. */
  more: boolean;
  /** All open rooms of the venue I may see, and the people in them. */
  total: number;
  inside: number;
}

export interface JoinedRoom {
  room: RoomSummary;
  /** Session token the heartbeat must present; a newer join (other device) invalidates it. */
  sessionId: string;
  /** Monotonic number for this join, used as the movement epoch. */
  epoch: number;
  /** I am here as a spectator. */
  watching?: boolean;
  members: PlayerInfo[];
}

export type RoomResult<T> = { ok: true; value: T } | { ok: false; code: RoomErrorCode; message: string };

/** Backend room operations (the Supabase RPCs). */
export interface WorldRoomService {
  listRooms(venueId: string): Promise<RoomResult<RoomSummary[]>>;
  /** The open rooms of a venue in parts, the newest first. */
  roomPage(query: RoomQuery): Promise<RoomResult<RoomPage>>;
  createRoom(input: NewRoom): Promise<RoomResult<JoinedRoom>>;
  /** More hours for one's own room. */
  extendRoom(roomId: RoomId, hours: number, request: string, expected: number): Promise<RoomResult<RoomClock>>;
  /** `watch`: as a spectator. */
  joinRoom(roomId: RoomId, password?: string, watch?: boolean): Promise<RoomResult<JoinedRoom>>;
  /** Goes into the home somebody built (the `homes` module); the backend finds or opens its room and asks the owner's privacy. */
  enterHome(ownerId: string): Promise<RoomResult<JoinedRoom>>;
  leaveRoom(roomId: RoomId): Promise<RoomResult<true>>;
  heartbeat(roomId: RoomId, sessionId: string): Promise<RoomResult<HeartbeatNews>>;
  listMembers(roomId: RoomId): Promise<RoomResult<PlayerInfo[]>>;
}
