/**
 * Hints: what the database tells the phones of a topic ("a message was written", "the game changed"). The database hands them to the relay
 * (`supabase/migrations/20270201000000_live_hints.sql`), one request per transaction; the relay passes them on. A phone can never send one:
 * the only thing a phone may say itself is that its owner is typing.
 *
 *   database -> relay   POST /push  [{ t: topic, e: event, p: payload, x?: [user ids who must not get it] }, ...]
 *   relay -> phone      ['x', { e: event, p: payload }]
 *   phone -> relay      ['x', { e: 'typing', p: { user_id, typing } }]   (topic `chat:` only)
 *
 * Shared by the app and `server/rooms/`. Pure: relative imports only.
 */
import { isUuid } from './wire.ts';

export interface Hint {
  t: string;
  e: string;
  p: Record<string, unknown>;
  x?: string[];
}

/** One request holds at most 200 hints (the migration cuts longer lists). */
export const MAX_HINTS = 200;
export const MAX_PUSH_BYTES = 4_000_000;
export const TYPING = 'typing';

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

export function readHints(text: string): Hint[] | null {
  let v: unknown;
  try {
    v = JSON.parse(text);
  } catch {
    return null;
  }
  if (!Array.isArray(v) || v.length > MAX_HINTS) return null;
  const out: Hint[] = [];
  for (const h of v as unknown[]) {
    if (!isObject(h) || typeof h.t !== 'string' || typeof h.e !== 'string' || !isObject(h.p)) return null;
    if (h.x !== undefined && !(Array.isArray(h.x) && h.x.every((u) => typeof u === 'string' && isUuid(u)))) return null;
    out.push({ t: h.t, e: h.e, p: h.p, ...(h.x ? { x: h.x as string[] } : {}) });
  }
  return out;
}

export const hintFrame = (event: string, payload: Record<string, unknown>): string => JSON.stringify(['x', { e: event, p: payload }]);

/** What a phone gets, or null. */
export function readHint(packet: unknown): { event: string; payload: Record<string, unknown> } | null {
  if (!isObject(packet) || typeof packet.e !== 'string') return null;
  return { event: packet.e, payload: isObject(packet.p) ? packet.p : {} };
}

/** True for the one packet a phone may send into a conversation: that its own user is typing. */
export function isOwnTyping(packet: unknown, userId: string): boolean {
  return isObject(packet) && Object.keys(packet).length === 2 && packet.e === TYPING && isObject(packet.p) && Object.keys(packet.p).length === 2
    && packet.p.user_id === userId && typeof packet.p.typing === 'boolean';
}
