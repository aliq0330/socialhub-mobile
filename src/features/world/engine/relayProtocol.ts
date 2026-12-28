/**
 * Wire format between the app and the room relay on Cloudflare (`server/rooms/`, `docs/ROOMS-SERVER.md`), shared by both sides.
 * A frame is a JSON array `[kind, value]`; the packets inside are the same ones the Supabase channel carries (`protocol.ts`).
 *
 *   phone -> relay   ['m', MovePacket] ['e', EmotePacket] ['c', ControlEvent] ['a', accessToken] ['w', MovePacket] (going away: where I stand)
 *   relay -> phone   ['m', MovePacket] ['e', EmotePacket] ['c', ControlEvent] ['p', PresenceMember[]] ['v', spectators] ['g', EmotePacket of a spectator]
 *                    ['n', MovePacket[]] (to spectators: the movement of half a second)  ['q', 1] (say where you stand)
 *
 * A spectator has no body: they are counted, not listed; what they may send is an emote and their token.
 *
 * `ping` / `pong` are plain text (the relay answers them without waking up).
 *
 * Pure: relative imports only.
 */
import { MAX_TOKEN_FRAME_BYTES, isToken, isUuid, readPair } from '../../../core/relay/wire.ts';
import type { ControlEvent, PresenceMember } from './ports.ts';
import { isEmotePacket, isMovePacket, type EmotePacket, type MovePacket } from './protocol.ts';

export { CLOSE_EXTRA_SESSION, CLOSE_NOT_MEMBER, CLOSE_STALE, CLOSE_TOKEN_EXPIRED, CLOSE_TOO_FAST, MAX_TOKEN_FRAME_BYTES, PING, PONG, RELAY_SUBPROTOCOL, tokenFromProtocols, userIdOfToken } from '../../../core/relay/wire.ts';

/** A movement, emote or control frame is far below this; only the token frame may be longer. */
export const MAX_FRAME_BYTES = 1024;

export const isRoomId = isUuid;

export type ClientFrame =
  | { kind: 'm'; packet: MovePacket }
  | { kind: 'e'; packet: EmotePacket }
  | { kind: 'c'; event: ControlEvent }
  | { kind: 'w'; packet: MovePacket }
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

/** What the relay accepts from a phone. `userId` is who the socket belongs to: a packet in somebody else's name is refused. */
export function readClientFrame(text: string, userId: string): ClientFrame | null {
  if (text.length > MAX_TOKEN_FRAME_BYTES) return null;
  const pair = readPair(text);
  if (!pair) return null;
  const [kind, value] = pair;
  if (kind === 'a') return isToken(value) ? { kind, token: value } : null;
  if (text.length > MAX_FRAME_BYTES) return null;
  if (kind === 'm' || kind === 'w') return isMovePacket(value) && value.u === userId ? { kind, packet: value } : null;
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
  | { kind: 'p'; members: PresenceMember[] }
  | { kind: 'v'; count: number }
  | { kind: 'g'; packet: unknown }
  | { kind: 'n'; packets: unknown[] }
  | { kind: 'q' };

/** What a phone accepts from the relay. Packets are validated again by the engine, as on the Supabase channel. */
export function readRelayFrame(text: string): RelayFrame | null {
  const pair = readPair(text);
  if (!pair) return null;
  const [kind, value] = pair;
  if (kind === 'm' || kind === 'e' || kind === 'g') return { kind, packet: value };
  if (kind === 'v') return typeof value === 'number' && value >= 0 ? { kind, count: value } : null;
  if (kind === 'n') return Array.isArray(value) ? { kind, packets: value } : null;
  if (kind === 'q') return { kind };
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

/** How long the character of somebody whose app is in the background stays (shorter than the database's 75 s membership lease). */
export const AWAY_MS = 60_000;

/** Who is here: one entry per user, with the newest session's epoch (the same shape as Supabase Presence gives the engine), then those who are away. */
export function presenceOf(sockets: readonly { u: string; e: number; j: number }[], away: readonly { u: string; e: number; j: number }[] = []): PresenceMember[] {
  const byUser = new Map<string, PresenceMember>();
  for (const s of sockets) {
    const known = byUser.get(s.u);
    if (!known || s.e >= known.epoch) byUser.set(s.u, { userId: s.u, epoch: s.e, joinedAt: s.j });
  }
  for (const s of away) if (!byUser.has(s.u)) byUser.set(s.u, { userId: s.u, epoch: s.e, joinedAt: s.j, away: true });
  return [...byUser.values()];
}
