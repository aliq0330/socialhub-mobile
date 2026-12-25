import type { MapChoice, MapId, Team } from './map.ts';
import { MAP_IDS, isMapId } from './map.ts';
import type { Cmd } from './movement.ts';
import type { BuyItem, WeaponId } from './weapons.ts';
import { isBuyItem } from './weapons.ts';

/**
 * Wire protocol (JSON over one WebSocket). The server trusts nothing a client sends: every message is parsed here, numbers are checked,
 * anything unknown is dropped. Version bumps when the shape changes; the server refuses other versions with `err: version`.
 */
export const PROTOCOL_VERSION = 1;
export const MAX_MESSAGE_BYTES = 4096;
export const NAME_MIN = 2;
export const NAME_MAX = 16;
export const MIN_TEAM_SIZE = 1;
export const MAX_TEAM_SIZE = 10;
export const DEFAULT_TEAM_SIZE = 4;

/** How a room is played: with people only, with computer players filling the teams, or alone on the shooting range. */
export type RoomMode = 'normal' | 'bots' | 'training' | 'room';
export type BotLevel = 'easy' | 'medium' | 'hard';
export const BOT_LEVELS: readonly BotLevel[] = ['easy', 'medium', 'hard'];

export function isBotLevel(v: unknown): v is BotLevel {
  return v === 'easy' || v === 'medium' || v === 'hard';
}

/** An input command on the wire: [seq, mx, mz, yaw, pitch, buttons, slot, renderTick]. */
export type WireCmd = [number, number, number, number, number, number, number, number];

export interface CmdWithTime extends Cmd {
  /** Server tick (fractional) the client was showing other players at, for lag compensation. */
  rt: number;
}

export type ClientMsg =
  | { t: 'hello'; v: number; name: string; token: string | null; rejoin: string | null; maps: MapId[] }
  | { t: 'quick'; size: number; map: MapChoice }
  | { t: 'create'; size: number; map: MapChoice }
  /** A private room for one person: `bots` = a match against computer players of a level, `training` = the shooting range. */
  | { t: 'solo'; mode: 'bots' | 'training'; level: BotLevel; size: number; map: MapChoice }
  /** Changes the difficulty of the computer players in the lobby of a bot room. */
  | { t: 'level'; level: BotLevel }
  /** The first person of a private room changes its map in the lobby. */
  | { t: 'map'; map: MapId }
  | { t: 'join'; code: string }
  | { t: 'leave' }
  | { t: 'team'; team: Team | 'auto' }
  | { t: 'ready'; on: boolean }
  | { t: 'in'; c: CmdWithTime[] }
  | { t: 'buy'; item: BuyItem }
  | { t: 'drop' }
  | { t: 'pong'; s: number };

/** Maps came later: a phone that names none has only the first one. */
const knownMaps = (v: unknown): MapId[] => {
  const known = Array.isArray(v) ? MAP_IDS.filter((id) => v.includes(id)) : [];
  return known.length ? known : ['industrial'];
};
const mapChoice = (v: unknown): MapChoice => (v === 'any' || isMapId(v) ? v : 'industrial');

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Keeps letters (any script), digits, spaces and a few symbols; collapses spaces. */
export function cleanName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const name = raw
    .normalize('NFC')
    .replace(/[^\p{L}\p{N} _.\-]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (name.length < NAME_MIN) return null;
  return name.slice(0, NAME_MAX);
}

export function cleanCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const code = raw.trim().toUpperCase();
  return /^[A-Z0-9]{5}$/.test(code) ? code : null;
}

function parseCmd(v: unknown): CmdWithTime | null {
  if (!Array.isArray(v) || v.length !== 8) return null;
  for (const n of v) if (!finite(n)) return null;
  const [seq, mx, mz, yaw, pitch, b, slot, rt] = v as WireCmd;
  if (!Number.isInteger(seq) || seq < 0) return null;
  if (Math.abs(mx) > 1.001 || Math.abs(mz) > 1.001) return null;
  if (Math.abs(yaw) > 1e4 || Math.abs(pitch) > 2) return null;
  if (!Number.isInteger(b) || b < 0 || b > 255) return null;
  if (!Number.isInteger(slot) || slot < -1 || slot > 5) return null;
  if (rt < 0) return null;
  return { seq, mx, mz, yaw, pitch, b, slot, rt };
}

function teamSize(v: unknown): number {
  return finite(v) ? Math.max(MIN_TEAM_SIZE, Math.min(MAX_TEAM_SIZE, Math.round(v))) : DEFAULT_TEAM_SIZE;
}

/** Parses one message from a client; null for anything malformed (the server counts those and drops abusive sockets). */
export function parseClientMsg(raw: string): ClientMsg | null {
  if (raw.length > MAX_MESSAGE_BYTES) return null;
  let m: unknown;
  try {
    m = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!m || typeof m !== 'object' || Array.isArray(m)) return null;
  const o = m as Record<string, unknown>;
  switch (o.t) {
    case 'hello': {
      const name = cleanName(o.name);
      if (!finite(o.v) || !name) return null;
      const token = typeof o.token === 'string' && o.token.length < 4000 ? o.token : null;
      const rejoin = typeof o.rejoin === 'string' && /^[a-f0-9]{32}$/.test(o.rejoin) ? o.rejoin : null;
      return { t: 'hello', v: o.v, name, token, rejoin, maps: knownMaps(o.maps) };
    }
    case 'quick':
      return { t: 'quick', size: teamSize(o.size), map: mapChoice(o.map) };
    case 'create':
      return { t: 'create', size: teamSize(o.size), map: mapChoice(o.map) };
    case 'solo':
      return o.mode === 'bots' || o.mode === 'training' ? { t: 'solo', mode: o.mode, level: isBotLevel(o.level) ? o.level : 'medium', size: teamSize(o.size), map: mapChoice(o.map) } : null;
    case 'level':
      return isBotLevel(o.level) ? { t: 'level', level: o.level } : null;
    case 'map':
      return isMapId(o.map) ? { t: 'map', map: o.map } : null;
    case 'join': {
      const code = cleanCode(o.code);
      return code ? { t: 'join', code } : null;
    }
    case 'leave':
      return { t: 'leave' };
    case 'team':
      return o.team === 'attackers' || o.team === 'defenders' || o.team === 'auto' ? { t: 'team', team: o.team } : null;
    case 'ready':
      return typeof o.on === 'boolean' ? { t: 'ready', on: o.on } : null;
    case 'in': {
      if (!Array.isArray(o.c) || o.c.length === 0 || o.c.length > 12) return null;
      const c: CmdWithTime[] = [];
      for (const w of o.c) {
        const cmd = parseCmd(w);
        if (!cmd) return null;
        c.push(cmd);
      }
      return { t: 'in', c };
    }
    case 'buy':
      return isBuyItem(o.item) ? { t: 'buy', item: o.item } : null;
    case 'drop':
      return { t: 'drop' };
    case 'pong':
      return finite(o.s) ? { t: 'pong', s: o.s } : null;
    default:
      return null;
  }
}

/** The command exactly as the server will read it back (the client predicts with this, not with its unrounded input). */
export function wireRound(c: CmdWithTime): CmdWithTime {
  const [seq, mx, mz, yaw, pitch, b, slot, rt] = encodeCmd(c);
  return { seq, mx, mz, yaw, pitch, b, slot, rt };
}

export function encodeCmd(c: CmdWithTime): WireCmd {
  const r = (v: number, k: number) => Math.round(v * k) / k;
  return [c.seq, r(c.mx, 100), r(c.mz, 100), r(c.yaw, 10000), r(c.pitch, 10000), c.b, c.slot, r(c.rt, 100)];
}

// ---------------------------------------------------------------- server → client

export type ErrCode = 'version' | 'name' | 'full' | 'not_found' | 'auth' | 'rate' | 'bad_message' | 'not_in_room' | 'server';

export interface LobbyPlayer {
  id: number;
  name: string;
  team: Team;
  ready: boolean;
  connected: boolean;
  verified: boolean;
  /** Game room: which of its people this is. */
  seat?: number;
}

export type RoomPhase = 'lobby' | 'countdown' | 'match' | 'over';

export interface LobbyState {
  /** Absent on servers older than the computer players (= normal). */
  mode?: RoomMode;
  /** Difficulty of the computer players (bot rooms). */
  level?: BotLevel;
  /** Absent on servers older than the second map. */
  map?: string;
  code: string;
  priv: boolean;
  size: number;
  phase: RoomPhase;
  /** Seconds left of the start countdown (phase countdown). */
  countdown: number;
  players: LobbyPlayer[];
}

export type RoundPhase = 'buy' | 'live' | 'planted' | 'end' | 'half' | 'over';
export const ROUND_PHASES: RoundPhase[] = ['buy', 'live', 'planted', 'end', 'half', 'over'];

export type RoundEndReason = 'elim' | 'time' | 'bomb' | 'defuse' | 'forfeit';
export type Slot = 0 | 1 | 2 | 3 | 4 | 5;
export const SLOT = { PRIMARY: 0, SECONDARY: 1, KNIFE: 2, HE: 3, SMOKE: 4, BOMB: 5 } as const;

/** Index of a weapon or held item on the wire (other players' snapshot entries). */
export const HELD: (WeaponId | 'he' | 'smoke' | 'bomb')[] = ['volk', 'talon', 'hornet', 'longbow', 'breacher', 'viper', 'judge', 'knife', 'he', 'smoke', 'bomb'];

/** Bits of an entry's flags. */
export const PF = {
  ALIVE: 1,
  ON_GROUND: 2,
  AIM: 4,
  RELOAD: 8,
  PLANT: 16,
  DEFUSE: 32,
  BOMB: 64,
  SPOTTED: 128,
  SPRINT: 256,
  CONNECTED: 512,
  FIRE: 1024,
} as const;

/** Another player in a snapshot: [id, x, y, z, yaw, pitch, crouch, flags, held, hp (-1 for enemies)]. */
export type WirePlayer = [number, number, number, number, number, number, number, number, number, number];

export interface MeState {
  /** Movement state after the acknowledged command: [x, y, z, vx, vy, vz, onGround, crouch, air]. */
  mv: [number, number, number, number, number, number, number, number, number];
  hp: number;
  ar: number;
  hm: boolean;
  kit: boolean;
  money: number;
  alive: boolean;
  slot: Slot;
  /** [primary id or '', mag, reserve, secondary id or '', mag, reserve, he, smoke, bomb 0/1]. */
  inv: [string, number, number, string, number, number, number, number, number];
  /** Reload progress 0..1, -1 when not reloading. */
  rl: number;
  /** Plant/defuse progress 0..1 with its kind, or null. */
  act: { k: 'plant' | 'defuse'; p: number } | null;
  /** Spray count, so the client's view kick follows the server's pattern. */
  sh: number;
  /** In the buy zone during buy time. */
  canBuy: boolean;
}

export interface RoundWire {
  n: number;
  ph: RoundPhase;
  /** Seconds left in the phase. */
  tl: number;
  sa: number;
  sd: number;
  /** Planted site, or null. */
  site: 'A' | 'B' | null;
  /** Winner and reason of the round that just ended (phase end/half/over). */
  win: Team | null;
  why: RoundEndReason | null;
  /** Seconds left of buy time (0 when over). */
  bt: number;
}

/** [state 0 carried, 1 dropped, 2 planted, 3 defused, 4 exploded, 5 unknown; x; y; z; carrier id or -1]. */
export type BombWire = [number, number, number, number, number];
/** [id, kind 0 he 1 smoke, x, y, z]. */
export type GrenadeWire = [number, number, number, number, number];
/** [x, y, z, seconds left]. */
export type SmokeWire = [number, number, number, number];
/** [id, item (HELD index), x, y, z]. */
export type ItemWire = [number, number, number, number, number];
/** [id, kills, deaths, assists, score, ping, money (-1 hidden), alive 0/1, mvps, damage]. */
export type ScoreWire = [number, number, number, number, number, number, number, number, number, number];

export type GameEvent =
  /** A shot: shooter, weapon, muzzle origin, end points of each bullet with what it hit (0 world, 1 player, 2 glass, 3 nothing). */
  | { k: 'shot'; p: number; w: WeaponId; o: [number, number, number]; h: [number, number, number, number][] }
  | { k: 'kill'; a: number; v: number; w: WeaponId | 'he' | 'bomb' | 'world'; hs: boolean; ast: number }
  /** To the victim: where the damage came from. */
  | { k: 'hurt'; x: number; z: number; d: number }
  /** To the shooter: hit marker. */
  | { k: 'hit'; hs: boolean; d: number; kill: boolean }
  | { k: 'glass'; id: number; x: number; y: number; z: number }
  | { k: 'throw'; p: number; g: 'he' | 'smoke' }
  | { k: 'boom'; x: number; y: number; z: number }
  | { k: 'smoke'; x: number; y: number; z: number }
  | { k: 'plant'; site: 'A' | 'B'; p: number }
  | { k: 'planting'; p: number }
  | { k: 'defusing'; p: number; kit: boolean }
  | { k: 'defused'; p: number }
  | { k: 'explode'; x: number; y: number; z: number }
  | { k: 'round'; win: Team; why: RoundEndReason; mvp: number }
  | { k: 'reload'; p: number; w: WeaponId }
  | { k: 'knife'; p: number; heavy: boolean; hit: boolean }
  | { k: 'buy'; item: BuyItem; ok: boolean; why: 'money' | 'zone' | 'time' | 'team' | 'owned' | null }
  | { k: 'pickup'; p: number; item: string }
  | { k: 'half' }
  | { k: 'join'; p: number }
  | { k: 'leave'; p: number };

export interface Snapshot {
  t: 's';
  /** Server tick. */
  k: number;
  /** Last input sequence the server applied for you. */
  a: number;
  me: MeState;
  p: WirePlayer[];
  r: RoundWire;
  b: BombWire;
  g: GrenadeWire[];
  sm: SmokeWire[];
  it: ItemWire[];
  e: GameEvent[];
  sb?: ScoreWire[];
}

export interface RosterEntry {
  id: number;
  name: string;
  team: Team;
  verified: boolean;
  /** A computer player (or a shooting-range target in training). */
  bot?: boolean;
}

export type ServerMsg =
  | { t: 'welcome'; v: number; id: number; rejoin: string; verified: boolean }
  | { t: 'err'; code: ErrCode }
  | { t: 'lobby'; room: LobbyState }
  | { t: 'left' }
  /** Your room is at `?room=CODE` of the same address (the server on Cloudflare: every room is a place of its own). */
  | { t: 'go'; code: string }
  | { t: 'match'; map: string; you: number; size: number; maxRounds: number; winRounds: number; tick: number; roster: RosterEntry[]; mode?: RoomMode }
  | { t: 'roster'; roster: RosterEntry[] }
  | Snapshot
  | { t: 'ping'; s: number }
  | { t: 'over'; win: Team | null; sa: number; sd: number; mvp: number };
