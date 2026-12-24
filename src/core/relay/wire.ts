/**
 * What every connection to the relay on Cloudflare (`server/rooms/`, docs/ROOMS-SERVER.md) has in common, shared by the app and the server.
 * Pure: relative imports only.
 */

/** WebSocket subprotocol; the access token travels as the second offered protocol, never in the address. */
export const RELAY_SUBPROTOCOL = 'sh1';
/** Plain text, answered by the relay without waking up. */
export const PING = 'ping';
export const PONG = 'pong';

/** Close codes the relay uses (4000-4999 are free for applications). */
export const CLOSE_NOT_MEMBER = 4403;
export const CLOSE_TOKEN_EXPIRED = 4401;
export const CLOSE_TOO_FAST = 4429;
export const CLOSE_STALE = 4408;
export const CLOSE_EXTRA_SESSION = 4409;

export const MAX_TOKEN_FRAME_BYTES = 8192;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const JWT = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;

export const isUuid = (id: string): boolean => UUID.test(id);
export const isToken = (v: unknown): v is string => typeof v === 'string' && v.length <= MAX_TOKEN_FRAME_BYTES && JWT.test(v);

/** The token out of a `Sec-WebSocket-Protocol: sh1, <token>` header, or null. */
export function tokenFromProtocols(header: string | null | undefined): string | null {
  const offered = (header ?? '').split(',').map((s) => s.trim());
  return offered[0] === RELAY_SUBPROTOCOL && isToken(offered[1]) ? offered[1] : null;
}

/** The user id of a token. NOT a verification: call it only after Supabase has accepted the same token. */
export function userIdOfToken(token: string): string | null {
  const payload = token.split('.')[1];
  if (!payload) return null;
  try {
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
    const json = JSON.parse(atob(base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '='))) as { sub?: unknown };
    return typeof json.sub === 'string' && isUuid(json.sub) ? json.sub : null;
  } catch {
    return null;
  }
}

/** A frame is a JSON array `[kind, value]`. */
export function readPair(text: string): [string, unknown] | null {
  try {
    const v: unknown = JSON.parse(text);
    return Array.isArray(v) && v.length === 2 && typeof v[0] === 'string' ? [v[0], v[1]] : null;
  } catch {
    return null;
  }
}
