/**
 * Wire format between the app and the room relay on Cloudflare (`server/rooms/`, `docs/ROOMS-SERVER.md`), shared by both sides.
 * A frame is a JSON array `[kind, value]`; the packets inside are the same ones the Supabase channel carries (`protocol.ts`).
 *
 *   phone -> relay   ['m', MovePacket] ['e', EmotePacket] ['c', ControlEvent] ['a', accessToken]
 *   relay -> phone   ['m', MovePacket] ['e', EmotePacket] ['c', ControlEvent] ['p', PresenceMember[]]
 *
 * `ping` / `pong` are plain text (the relay answers them without waking up).
 *
 * Pure: relative imports only.
 */
import type { ControlEvent, PresenceMember } from './ports.ts';
import { isEmotePacket, isMovePacket, type EmotePacket, type MovePacket } from './protocol.ts';

/** WebSocket subprotocol; the access token travels as the second offered protocol, never in the address. */
export const RELAY_SUBPROTOCOL = 'sh1';
export const PING = 'ping';
export const PONG = 'pong';

/** Close codes the relay uses (4000-4999 are free for applications). */
export const CLOSE_NOT_MEMBER = 4403;
export const CLOSE_TOKEN_EXPIRED = 4401;
export const CLOSE_TOO_FAST = 4429;
export const CLOSE_STALE = 4408;
export const CLOSE_EXTRA_SESSION = 4409;

/** A movement, emote or control frame is far below this; only the token frame may be longer. */
export const MAX_FRAME_BYTES = 1024;
export const MAX_TOKEN_FRAME_BYTES = 8192;

const ROOM_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const JWT = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;

export const isRoomId = (id: string): boolean => ROOM_ID.test(id);

/** The token out of a `Sec-WebSocket-Protocol: sh1, <token>` header, or null. */
export function tokenFromProtocols(header: string | null | undefined): string | null {
  const offered = (header ?? '').split(',').map((s) => s.trim());
  if (offered[0] !== RELAY_SUBPROTOCOL) return null;
  const token = offered[1] ?? '';
  return JWT.test(token) && token.length <= MAX_TOKEN_FRAME_BYTES ? token : null;
}

/** The user id of a token. NOT a verification: call it only after Supabase has accepted the same token. */
export function userIdOfToken(token: string): string | null {
  const payload = token.split('.')[1];
  if (!payload) return null;
  try {
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
    const json = JSON.parse(atob(base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '='))) as { sub?: unknown };
    return typeof json.sub === 'string' && ROOM_ID.test(json.sub) ? json.sub : null;
  } catch {
    return null;
  }
}

export type ClientFrame =
  | { kind: 'm'; packet: MovePacket }
  | { kind: 'e'; packet: EmotePacket }
  | { kind: 'c'; event: ControlEvent }
  | { kind: 'a'; token: string };

const isText = (v: unknown, max: number): v is string => typeof v === 'string' && v.length > 0 && v.length <= max;

function readControl(v: unknown): ControlEvent | null {
  if (!v || typeof v !== 'object') return null;
  const c = v as Record<string, unknown>;
  switch (c.type) {
    case 'kicked':
      return isText(c.userId, 40) && (c.reason === undefined || isText(c.reason, 200)) ? (v as ControlEvent) : null;
    case 'room_closed':
      return v as ControlEvent;
    case 'message_removed':
      return typeof c.id === 'string' && c.id.length <= 40 ? (v as ControlEvent) : null;
    case 'home':
      return c.what === 'plan' || c.what === 'state' ? (v as ControlEvent) : null;
    default:
      return null;
  }
}

function readArray(text: string): [string, unknown] | null {
  try {
    const v: unknown = JSON.parse(text);
    return Array.isArray(v) && v.length === 2 && typeof v[0] === 'string' ? [v[0], v[1]] : null;
  } catch {
    return null;
  }
}

/** What the relay accepts from a phone. `userId` is who the socket belongs to: a packet in somebody else's name is refused. */
export function readClientFrame(text: string, userId: string): ClientFrame | null {
  if (text.length > MAX_TOKEN_FRAME_BYTES) return null;
  const pair = readArray(text);
  if (!pair) return null;
  const [kind, value] = pair;
  if (kind === 'a') return typeof value === 'string' && JWT.test(value) ? { kind, token: value } : null;
  if (text.length > MAX_FRAME_BYTES) return null;
  if (kind === 'm') return isMovePacket(value) && value.u === userId ? { kind, packet: value } : null;
  if (kind === 'e') return isEmotePacket(value) && value.u === userId ? { kind, packet: value } : null;
  if (kind === 'c') {
    const event = readControl(value);
    return event ? { kind, event } : null;
  }
  return null;
}

export type RelayFrame =
  | { kind: 'm'; packet: unknown }
  | { kind: 'e'; packet: unknown }
  | { kind: 'c'; event: ControlEvent }
  | { kind: 'p'; members: PresenceMember[] };

/** What a phone accepts from the relay. Packets are validated again by the engine, as on the Supabase channel. */
export function readRelayFrame(text: string): RelayFrame | null {
  const pair = readArray(text);
  if (!pair) return null;
  const [kind, value] = pair;
  if (kind === 'm' || kind === 'e') return { kind, packet: value };
  if (kind === 'c') {
    const event = readControl(value);
    return event ? { kind, event } : null;
  }
  if (kind !== 'p' || !Array.isArray(value)) return null;
  const members = value.filter(
    (m): m is PresenceMember => !!m && typeof m.userId === 'string' && typeof m.epoch === 'number' && typeof m.joinedAt === 'number',
  );
  return { kind, members };
}

export const frame = (kind: ClientFrame['kind'] | RelayFrame['kind'], value: unknown): string => JSON.stringify([kind, value]);

/** Who is here: one entry per user, with the newest session's epoch (the same shape as Supabase Presence gives the engine). */
export function presenceOf(sockets: readonly { u: string; e: number; j: number }[]): PresenceMember[] {
  const byUser = new Map<string, PresenceMember>();
  for (const s of sockets) {
    const known = byUser.get(s.u);
    if (!known || s.e >= known.epoch) byUser.set(s.u, { userId: s.u, epoch: s.e, joinedAt: s.j });
  }
  return [...byUser.values()];
}
