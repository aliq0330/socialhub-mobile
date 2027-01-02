/**
 * Game platform types. Pure TypeScript (no React, no Supabase) so `node --test` can load every engine file.
 * The authoritative rules run in the database (migration 20260901000000_games_phase7.sql); these types describe what the
 * server sends: a redacted, per-viewer view of a room and its current session.
 */

export const GAME_CATEGORIES = ['trivia', 'word', 'memory', 'cards', 'dice', 'reflex', 'party', 'team', 'strategy', 'social'] as const;
export type GameCategory = (typeof GAME_CATEGORIES)[number];

export const ROOM_STATUSES = ['waiting', 'in_progress', 'completed', 'cancelled', 'expired'] as const;
export type RoomStatus = (typeof ROOM_STATUSES)[number];

export type SessionStatus = 'in_progress' | 'completed' | 'cancelled';
export type Visibility = 'public' | 'friends' | 'private';
export type ParticipantRole = 'player' | 'spectator';
export type Outcome = 'win' | 'loss' | 'draw';

/** What the server booked for me for one finished game or race (`game_my_reward`); null when nothing was booked. */
export interface GameReward {
  xp: number;
  coins: number;
  /** The daily limit was already reached, so this game gave 0 XP and 0 coins. */
  capped: boolean;
  /** My first rewarded game today (the +25 XP bonus is included). */
  firstToday: boolean;
  /** A long game that ended early: the coins of a short one. */
  short: boolean;
  /** Many matches with the same people today: half the coins. */
  halved: boolean;
  /** A match among friends after the ones that pay coins today: XP only. */
  roomFull: boolean;
  /** Too many matches with exactly the same people today: XP only. */
  sameFull: boolean;
}

/** Static description of a game, shipped with the client module and checked against the server catalogue. */
export interface GameManifest {
  id: string;
  version: string;
  category: GameCategory;
  /** Ionicons name. */
  icon: string;
  minPlayers: number;
  maxPlayers: number;
  estimatedMinutes: number;
  multiplayer: boolean;
  teams: boolean;
  spectators: boolean;
  requiresRealtime: boolean;
  requiresVenue: boolean;
  /** The game has information some players must not see (hidden cards, answers before the reveal). */
  hiddenInformation: boolean;
  turnBased: boolean;
  /** The room starts by itself (countdown) when its last seat is taken; the host picks the seats (Subway race). */
  autoStart?: boolean;
  /** Its rules are a TypeScript engine judged by the `game-referee` Edge Function (docs/GAME-REFEREE.md); it can also be played against the computer. */
  referee?: boolean;
  /** A referee game whose questions or words stay on the server: no match against the computer, no settings page of its own. */
  onlineOnly?: boolean;
  /** A room setting that people choose before a quick match: only those with the same choice meet, and their room has it (Okey: classic or 101). */
  quickBy?: string;
  /** Not everybody may hear everybody in the voice chat of a match: the server of the game says who, and nobody talks before it has (docs/VOICE.md). */
  voice?: 'judged';
  /** Two sides: a group enters as one of them (docs/GAME-GROUPS.md). `side` = most people of one side, `bots` = the server can fill places with the computer. */
  crew?: { side: number; bots: boolean };
  /** Platforms the client module runs on. */
  platforms: readonly ('ios' | 'android' | 'web')[];
}

export interface Person {
  id: string;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
}

/** A catalogue row from `game_catalog()`: the manifest data the server holds plus live counters. */
export interface CatalogEntry {
  id: string;
  category: GameCategory;
  version: string;
  minPlayers: number;
  maxPlayers: number;
  supportsTeams: boolean;
  supportsSpectators: boolean;
  estimatedMinutes: number;
  icon: string;
  sortOrder: number;
  openRooms: number;
  playingNow: number;
  plays7d: number;
  myLastPlayedAt: string | null;
  createdAt: string;
}

export interface GameRoom {
  id: string;
  gameId: string;
  name: string;
  visibility: Visibility;
  status: RoomStatus;
  host: Person | null;
  hostId: string;
  minPlayers: number;
  maxPlayers: number;
  allowSpectators: boolean;
  settings: Record<string, unknown>;
  source: 'manual' | 'matchmaking';
  /** Entry of a chip table; 0 = a friendly table (docs/GAME-CHIPS.md). */
  stake: number;
  players: number;
  /** Only for people already in the room. */
  code: string | null;
  /** Virtual venue room this table belongs to. Only for people already in the room (to lead them back). */
  venueRoomId: string | null;
  createdAt: string;
}

/** Server verdict on a game room shared in a chat, for one reader. `open` is the only state that can join. */
export type ChatInviteState = 'open' | 'joined' | 'full' | 'in_progress' | 'closed' | 'expired' | 'not_allowed' | 'unavailable';

/** What a reader of a shared game room may see: never the join code, settings or the participant list. */
export interface ChatInvite {
  messageId: string;
  state: ChatInviteState;
  roomId: string | null;
  gameId: string | null;
  roomName: string | null;
  players: number;
  maxPlayers: number;
  /** Entry of a chip table; 0 = a friendly table. */
  stake: number;
  sender: Person | null;
}

export interface Participant {
  user: Person | null;
  userId: string;
  role: ParticipantRole;
  isReady: boolean;
  online: boolean;
  joinedAt: string;
}

export interface ResultRow {
  userId: string;
  score: number;
  rank: number;
  outcome: Outcome;
  durationSeconds: number;
  left: boolean;
}

export interface SessionSnapshot {
  id: string;
  status: SessionStatus;
  phase: string;
  round: number;
  /** Server state version: a snapshot with a lower version never replaces a newer one. */
  version: number;
  deadline: string | null;
  startedAt: string;
  completedAt: string | null;
  players: Person[];
  /** Players still in the room. */
  active: string[];
  scores: Record<string, number>;
  /** Game-specific redacted view (TriviaView, WordView, MemoryView). */
  view: unknown;
  /** The computer plays for them until their line is back (matches on the table server, docs/TABLE-SERVER.md). */
  cpu?: string[];
}

/** One line of a room's chat (`game_room_chat`). */
export interface RoomMessage {
  id: number;
  user: Person | null;
  userId: string;
  body: string;
  createdAt: string;
  mine: boolean;
  /** Only some could read it, and why (`team`, `dead`, ...); null = everybody in the room. */
  note: string | null;
}

/** Who reads what I write in this room now (`game_room_talk`): `open` = I may write; `note` = the circle, or why not. */
export interface RoomTalk { judged: boolean; open: boolean; note: string | null }

/** A row of gifts somebody sends to somebody in this room; `total` grows with every tap and `row` stays the same. */
export interface RoomGift { row: string; from: string; to: string; gift: string; total: number }

/** An answer to "how do we begin?": with the computer in the empty places, without it, or a little more time. */
export type HallChoice = 'bots' | 'plain' | 'more';
/** The hall of a quick match (`quick`: nobody owns it), or the question after the owner of a room pressed start (`own`). */
export interface HallInfo {
  kind: 'quick' | 'own';
  phase: 'alone' | 'wait' | 'vote';
  /** End of the wait or of the vote (server time). */
  until: string | null;
  round: number;
  options: HallChoice[];
  /** Seats of the match with the computer in it. */
  figures: number;
  votes: Partial<Record<HallChoice, number>>;
  /** Who has answered (not what). */
  voted: string[];
  mine: HallChoice | null;
}

/** Who stands on which side before the match. */
export interface RoomSides {
  /** Places on each side. */
  places: [number, number];
  /** One may change sides (not in a quick match, not in a match between groups). */
  choose: boolean;
  teams: Readonly<Record<string, 0 | 1>>;
}

/** What game_state adds for the lobby (migration 20261214000000_racing_lobby.sql); empty from an older server. */
export interface LobbyInfo {
  /** Quick match of a race game: when the room starts by itself (server time), null otherwise. */
  autoStartAt: string | null;
  /** What the room waits for (docs/GAME-HALLS.md); missing where nobody counts. */
  hall?: HallInfo | null;
  /** The two sides of a team game, as they will play (migration 20270331000000_room_sides.sql); missing where there are none. */
  sides?: RoomSides | null;
  /** Game-specific lobby data as the server sent it (racing: `cars`), read by the game's own mapper. */
  raw: Record<string, unknown>;
}

export interface RoomSnapshot {
  serverNow: string;
  room: GameRoom;
  me: { role: ParticipantRole; status: 'joined' | 'left' | 'kicked'; isReady: boolean } | null;
  participants: Participant[];
  session: SessionSnapshot | null;
  results: ResultRow[];
  lobby: LobbyInfo;
}

export interface Invitation {
  id: string;
  room: GameRoom;
  sender: Person | null;
  createdAt: string;
  expiresAt: string;
}

export interface QueueEntry {
  id: string;
  gameId: string;
  status: 'waiting' | 'matched' | 'cancelled' | 'expired';
  roomId: string | null;
  queuedAt: string;
  stake: number;
  /** Alone for this many seconds: the screen asks whether to go on. */
  aloneSeconds: number;
}

export interface LeaderboardRow {
  rank: number;
  user: Person | null;
  userId: string;
  totalScore: number;
  wins: number;
  games: number;
  isMe: boolean;
}

export interface HistoryEntry {
  sessionId: string;
  gameId: string;
  roomId: string;
  roomName: string;
  score: number;
  rank: number;
  outcome: Outcome;
  durationSeconds: number;
  playedAt: string;
  opponents: { user: Person | null; score: number; rank: number }[];
  /** People in the match. */
  players: number;
  /** Found by quick match; null: an older server did not say. */
  quick: boolean | null;
  /** In the statistics; a match given up at once is not. */
  counted: boolean;
  /** I left before the end. */
  left: boolean;
  /** It has a page with the result: only my own, and not the tables of the first Okey server. */
  open: boolean;
}

export interface FriendPlaying {
  user: Person | null;
  room: GameRoom;
}

export type LeaderboardPeriod = 'all' | 'week' | 'month';
export type LeaderboardScope = 'global' | 'friends';

/** What a client sends for a move: an intent only. The server decides validity, timing and points. */
export type GameAction =
  | { type: 'answer'; choice: number }
  | { type: 'word'; word: string }
  | { type: 'flip'; index: number }
  | { type: 'giveup' }
  /** SocialHub Racing: my phone crossed the line (the server notes its own clock; phase 3). */
  | { type: 'crossed' }
  /** A move of a referee game; its engine checks every field (docs/GAME-REFEREE.md). */
  | { type: string; [key: string]: unknown };

export interface ActResult {
  ok: boolean;
  /** Stable code from the server (`not_your_turn`, `too_late`, `unknown_word`, `duplicate`, ...). */
  error: string | null;
  snapshot: RoomSnapshot;
}

export interface Bilingual {
  tr: string;
  en: string;
}

export interface TriviaView {
  index: number;
  total: number;
  seconds: number;
  category: string;
  question: Bilingual;
  choices: Bilingual[];
  answered: string[];
  myChoice: number | null;
  myPoints: number | null;
  /** Only after the answers are locked (reveal). */
  correct: number | null;
  answers: Record<string, { c: number; pts: number }> | null;
  correctCounts: Record<string, number>;
}

export interface WordView {
  lang: 'tr' | 'en';
  seconds: number;
  maxWords: number;
  order: string[];
  current: string | null;
  required: string;
  anyLetter: boolean;
  played: number;
  /** Newest first, at most 40. `by` is null for the opening word chosen by the server. */
  words: { w: string; by: string | null }[];
  lives: Record<string, number>;
}

export interface MemoryCard {
  state: 'down' | 'up' | 'matched';
  symbol: number | null;
  owner: string | null;
}

export interface MemoryView {
  cols: number;
  rows: number;
  current: string | null;
  order: string[];
  left: number;
  pairs: Record<string, number>;
  moves: Record<string, number>;
  seconds: number;
  cards: MemoryCard[];
}
