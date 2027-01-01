import { RACK_SLOTS, type Rack } from '../engine/assist.ts';
import type { BotLevel } from '../engine/bots.ts';
import { BOT_LEVELS } from '../engine/bots.ts';
import { configError } from '../engine/config.ts';
import type { Action, ErrorCode, GameConfig, PublicEvent, Seat } from '../engine/types.ts';
import type { PlayerView } from '../engine/view.ts';

/**
 * Wire format between the phone and the Okey server (one WebSocket, JSON text frames). Every client message is parsed and
 * range-checked by `parseClientMsg`; anything else is dropped. The server never sends a message that holds another player's tiles:
 * the only game data is a `PlayerView` built for the receiving seat.
 */
export const PROTOCOL_VERSION = 1;
export const MAX_MESSAGE_BYTES = 4096;
export const MAX_CHAT_CHARS = 120;
export const EMOTES = ['clap', 'laugh', 'wow', 'sad', 'angry', 'thumb', 'fire', 'gg'] as const;
export type EmoteId = (typeof EMOTES)[number];

export type Visibility = 'public' | 'private';
export type Presence = 'online' | 'away' | 'offline';
export type Controller = 'human' | 'bot';
export type RoomStatus = 'lobby' | 'playing' | 'finished';

export interface RoomSettings {
  game: GameConfig;
  visibility: Visibility;
  /** null = real players only; a level = empty seats are filled with computer players of that level when the host starts. */
  botFill: BotLevel | null;
  /** Entry of a chip table (docs/GAME-CHIPS.md): four real people, no computer players. Missing or 0 = a friendly table (also what a server without chips answers). */
  stake?: number;
}
/** The three chip tables; the server refuses anything else. */
export const STAKES: readonly number[] = [50, 250, 1000];
const isStake = (x: unknown): x is number => x === 0 || STAKES.includes(x as number);

export interface SeatInfo {
  seat: Seat;
  /** null for an empty seat and for computer players. */
  userId: string | null;
  name: string;
  avatar: string | null;
  isBot: boolean;
  botLevel: BotLevel | null;
  /** Who is playing the seat right now. A person's seat that a bot has taken over stays that person's seat. */
  controller: Controller;
  presence: Presence;
  occupied: boolean;
}

export interface RoomInfo {
  id: string;
  code: string;
  status: RoomStatus;
  settings: RoomSettings;
  seats: SeatInfo[];
  hostSeat: Seat | null;
  you: Seat | null;
}

export interface RoomListEntry { id: string; code: string; settings: RoomSettings; humans: number; bots: number; free: number }

export interface RoomFilter {
  mode?: 'classic' | 'e101';
  team?: boolean;
  fold?: boolean;
  assisted?: boolean;
  /** 'humans' = real players only, 'bots' = tables that fill with computer players. */
  players?: 'humans' | 'bots';
  botLevel?: BotLevel;
  /** 'empty' = nobody yet, 'open' = some seats taken, 'almost' = one seat left. */
  fill?: 'empty' | 'open' | 'almost';
}

export type AssistKind = 'straight' | 'pairs' | 'auto' | 'countStraight' | 'countPairs';

export type ClientMsg =
  | { t: 'hello'; v: number; token: string | null; name: string | null }
  | { t: 'create'; settings: RoomSettings }
  | { t: 'quick'; game: GameConfig; stake?: number }
  | { t: 'join'; code: string }
  | { t: 'sit'; seat: Seat }
  | { t: 'start' }
  | { t: 'leave' }
  | { t: 'kick'; seat: Seat }
  | { t: 'move'; aid: string; action: Action }
  | { t: 'rack'; slots: Rack }
  | { t: 'assist'; kind: AssistKind }
  | { t: 'say'; text: string }
  | { t: 'emote'; id: EmoteId }
  | { t: 'presence'; presence: 'online' | 'away' }
  | { t: 'rooms'; filter: RoomFilter }
  | { t: 'resume' }
  | { t: 'next' }
  | { t: 'ping'; at: number };

export type ServerErr =
  | ErrorCode | 'bad_message' | 'bad_version' | 'auth_required' | 'rate_limited' | 'no_room' | 'room_full' | 'room_started' | 'seat_taken'
  | 'not_host' | 'not_in_room' | 'not_controller' | 'replaced' | 'assist_disabled' | 'bad_rack' | 'cannot_start' | 'bad_config' | 'busy' | 'duplicate'
  | 'text_too_long' | 'server_closing'
  /** Chips: not enough, level, closed table, or the bank cannot be reached. */
  | 'chips_short' | 'chips_level' | 'chips_table' | 'chips_off';

export interface StateMsg {
  t: 'state';
  room: RoomInfo;
  view: PlayerView | null;
  events: PublicEvent[];
  /** Server clock (ms) when the message was made, and when the player to move runs out of time (0 = no clock). */
  now: number;
  turnEndsAt: number;
  rack: Rack | null;
}

export type ServerMsg =
  | { t: 'welcome'; v: number; userId: string; name: string; now: number; resume: RoomInfo | null; /** This server can hold chip tables. */ chips?: boolean }
  | { t: 'room'; room: RoomInfo }
  | StateMsg
  | { t: 'rooms'; rooms: RoomListEntry[] }
  | { t: 'ack'; aid: string }
  | { t: 'err'; code: ServerErr; aid?: string }
  | { t: 'assist'; kind: AssistKind; rack: Rack | null; points?: number; pairs?: number; groups?: number[][]; leftover?: number[]; limit?: number; reachesLimit?: boolean; finishWith?: number[] }
  | { t: 'chat'; seat: Seat; userId: string | null; text: string }
  | { t: 'emote'; seat: Seat; id: EmoteId }
  | { t: 'pong'; at: number; now: number }
  | { t: 'closed'; reason: 'room_closed' | 'kicked' | 'replaced' };

const isInt = (x: unknown, lo: number, hi: number): x is number => typeof x === 'number' && Number.isInteger(x) && x >= lo && x <= hi;
const isTile = (x: unknown): x is number => isInt(x, 0, 105);
const isSeat = (x: unknown): x is Seat => isInt(x, 0, 3);
const isBool = (x: unknown): x is boolean => typeof x === 'boolean';
function isObj(x: unknown): x is Record<string, unknown> { return typeof x === 'object' && x !== null && !Array.isArray(x); }
function tileList(x: unknown, max: number): number[] | null {
  if (!Array.isArray(x) || x.length > max) return null;
  for (const t of x) if (!isTile(t)) return null;
  return x as number[];
}

export function parseConfig(x: unknown): GameConfig | null {
  if (!isObj(x)) return null;
  if ((x.mode !== 'classic' && x.mode !== 'e101') || !isBool(x.team) || !isBool(x.fold) || !isBool(x.assisted) || !isInt(x.hands, 1, 9)) return null;
  const c: GameConfig = { mode: x.mode, team: x.team, fold: x.fold, assisted: x.assisted, hands: x.hands };
  return configError(c) === null ? c : null;
}

export function parseAction(x: unknown): Action | null {
  if (!isObj(x)) return null;
  switch (x.t) {
    case 'draw': return x.from === 'pile' || x.from === 'discard' ? { t: 'draw', from: x.from } : null;
    case 'discard': return isTile(x.tile) ? { t: 'discard', tile: x.tile } : null;
    case 'finish': return isTile(x.tile) ? { t: 'finish', tile: x.tile } : null;
    case 'takeBack': return { t: 'takeBack' };
    case 'add': return isTile(x.tile) && isInt(x.meld, 1, 1000) ? { t: 'add', tile: x.tile, meld: x.meld } : null;
    case 'open': {
      if (!Array.isArray(x.groups) || x.groups.length < 1 || x.groups.length > 8) return null;
      const groups: number[][] = [];
      for (const g of x.groups) { const l = tileList(g, 13); if (!l || l.length < 3) return null; groups.push(l); }
      return { t: 'open', groups };
    }
    case 'openPairs': {
      if (!Array.isArray(x.pairs) || x.pairs.length < 1 || x.pairs.length > 7) return null;
      const pairs: number[][] = [];
      for (const g of x.pairs) { const l = tileList(g, 2); if (!l || l.length !== 2) return null; pairs.push(l); }
      return { t: 'openPairs', pairs };
    }
    default: return null;
  }
}

function parseFilter(x: unknown): RoomFilter | null {
  if (x === undefined || x === null) return {};
  if (!isObj(x)) return null;
  const f: RoomFilter = {};
  if (x.mode !== undefined) { if (x.mode !== 'classic' && x.mode !== 'e101') return null; f.mode = x.mode; }
  for (const k of ['team', 'fold', 'assisted'] as const) if (x[k] !== undefined) { if (!isBool(x[k])) return null; f[k] = x[k] as boolean; }
  if (x.players !== undefined) { if (x.players !== 'humans' && x.players !== 'bots') return null; f.players = x.players; }
  if (x.botLevel !== undefined) { if (!BOT_LEVELS.includes(x.botLevel as BotLevel)) return null; f.botLevel = x.botLevel as BotLevel; }
  if (x.fill !== undefined) { if (x.fill !== 'empty' && x.fill !== 'open' && x.fill !== 'almost') return null; f.fill = x.fill; }
  return f;
}

/** Parses one JSON text frame. Returns null for anything that is not a well-formed, in-range client message. */
export function parseClientMsg(raw: string): ClientMsg | null {
  if (raw.length > MAX_MESSAGE_BYTES) return null;
  let m: unknown;
  try { m = JSON.parse(raw); } catch { return null; }
  if (!isObj(m) || typeof m.t !== 'string') return null;
  switch (m.t) {
    case 'hello': return isInt(m.v, 0, 1000) && (m.token === null || (typeof m.token === 'string' && m.token.length < 3000)) && (m.name === null || (typeof m.name === 'string' && m.name.length <= 40))
      ? { t: 'hello', v: m.v, token: m.token as string | null, name: m.name as string | null } : null;
    case 'create': {
      if (!isObj(m.settings)) return null;
      const game = parseConfig(m.settings.game);
      const vis = m.settings.visibility;
      const fill = m.settings.botFill;
      if (!game || (vis !== 'public' && vis !== 'private') || !(fill === null || BOT_LEVELS.includes(fill as BotLevel))) return null;
      const stake = m.settings.stake ?? 0;
      if (!isStake(stake)) return null;
      return { t: 'create', settings: stake > 0 ? { game, visibility: vis, botFill: null, stake } : { game, visibility: vis, botFill: fill as BotLevel | null } };
    }
    case 'quick': {
      const game = parseConfig(m.game);
      const stake = m.stake ?? 0;
      return game && isStake(stake) ? (stake > 0 ? { t: 'quick', game, stake } : { t: 'quick', game }) : null;
    }
    case 'join': return typeof m.code === 'string' && /^[A-Z0-9]{5}$/.test(m.code.toUpperCase()) ? { t: 'join', code: m.code.toUpperCase() } : null;
    case 'sit': return isSeat(m.seat) ? { t: 'sit', seat: m.seat } : null;
    case 'kick': return isSeat(m.seat) ? { t: 'kick', seat: m.seat } : null;
    case 'start': case 'leave': case 'resume': case 'next': return { t: m.t };
    case 'move': {
      const action = parseAction(m.action);
      return typeof m.aid === 'string' && m.aid.length > 0 && m.aid.length <= 40 && action ? { t: 'move', aid: m.aid, action } : null;
    }
    case 'rack': {
      if (!Array.isArray(m.slots) || m.slots.length !== RACK_SLOTS) return null;
      for (const s of m.slots) if (s !== null && !isTile(s)) return null;
      return { t: 'rack', slots: m.slots as Rack };
    }
    case 'assist': return m.kind === 'straight' || m.kind === 'pairs' || m.kind === 'auto' || m.kind === 'countStraight' || m.kind === 'countPairs' ? { t: 'assist', kind: m.kind } : null;
    case 'say': return typeof m.text === 'string' && m.text.trim().length > 0 && m.text.length <= MAX_CHAT_CHARS ? { t: 'say', text: m.text.trim() } : null;
    case 'emote': return EMOTES.includes(m.id as EmoteId) ? { t: 'emote', id: m.id as EmoteId } : null;
    case 'presence': return m.presence === 'online' || m.presence === 'away' ? { t: 'presence', presence: m.presence } : null;
    case 'rooms': { const f = parseFilter(m.filter); return f ? { t: 'rooms', filter: f } : null; }
    case 'ping': return isInt(m.at, 0, Number.MAX_SAFE_INTEGER) ? { t: 'ping', at: m.at } : null;
    default: return null;
  }
}
