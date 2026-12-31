import type { RoomSnapshot } from './types.ts';

/**
 * Snapshot ordering. Realtime only says "something changed"; the client then asks for a snapshot. Answers can arrive out of
 * order (a slow request finishing after a fast one), so an older snapshot must never overwrite a newer one.
 *
 * Order key: the session version (bumped by every accepted move and timer step on the server), then the server time of the
 * snapshot (for lobby changes, which have no session version). A new session (rematch) always wins over the old one.
 */
export function isNewer(next: RoomSnapshot, prev: RoomSnapshot | null): boolean {
  if (!prev) return true;
  const a = prev.session;
  const b = next.session;
  if (b && a && b.id !== a.id) return Date.parse(b.startedAt) >= Date.parse(a.startedAt);
  if (b && a && b.version !== a.version) return b.version > a.version;
  if (b && !a) return true;
  if (!b && a) return false;
  return Date.parse(next.serverNow) >= Date.parse(prev.serverNow);
}

/** Device clock minus server clock, in ms, measured from one response (half the round trip is assumed on each leg). */
export function clockOffset(serverNow: string, sentAt: number, receivedAt: number): number {
  const server = Date.parse(serverNow);
  if (!Number.isFinite(server)) return 0;
  const midpoint = sentAt + (receivedAt - sentAt) / 2;
  return midpoint - server;
}

/**
 * Milliseconds left until a server deadline, on the device clock corrected by `offset`. Display only: the server decides
 * whether an action was in time.
 */
export function msLeft(deadline: string | null, offset: number, now: number): number | null {
  if (!deadline) return null;
  const end = Date.parse(deadline);
  if (!Number.isFinite(end)) return null;
  return Math.max(0, end + offset - now);
}

/** How often to ask for a snapshot when Realtime is quiet: faster while a game runs, slower in a lobby, never when closed. */
export function pollInterval(snapshot: RoomSnapshot | null, realtimeConnected: boolean): number | null {
  if (!snapshot) return 3000;
  const status = snapshot.room.status;
  if (status === 'cancelled' || status === 'expired') return null;
  if (status === 'completed') return realtimeConnected ? 30000 : 10000;
  if (status === 'in_progress') return realtimeConnected ? 8000 : 2500;
  // The hall of a quick match takes out whoever is not seen for twenty seconds, and its clock goes on with every look.
  if (snapshot.lobby.hall) return 5000;
  // Lobby: also our heartbeat (game_state marks us as present), so other players see us online.
  return realtimeConnected ? 15000 : 4000;
}

/** `m:ss` for a number of seconds (a clock, not a sentence: no translation needed). */
export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r < 10 ? '0' : ''}${r}`;
}
