/** How long a room stays open (docs/PLACES.md §2). Pure: the server decides, this only reads its times and says what the screen shows. */
export type RoomKind = 'free' | 'open' | 'private' | 'wedding';

/** The times of a room, in ms of this phone's clock. */
export interface RoomClock {
  kind: RoomKind;
  number: number | null;
  /** When the paid time is over; null: no clock. */
  expiresAt: number | null;
  /** When the room shuts; set once the time is over and no match runs any more. */
  closingAt: number | null;
  /** Server clock minus this phone's clock. */
  skew: number;
}

export interface ClockRow {
  kind?: string | null;
  number?: number | null;
  expires_at?: string | null;
  closing_at?: string | null;
  now?: string | null;
}

const KINDS: readonly string[] = ['free', 'open', 'private', 'wedding'];

/** Reads the server's answer; undefined when an older database says nothing about time. */
export function readClock(row: ClockRow | null | undefined, now: number): RoomClock | undefined {
  if (!row || typeof row.kind !== 'string' || !KINDS.includes(row.kind)) return undefined;
  const server = row.now ? Date.parse(row.now) : NaN;
  const skew = Number.isFinite(server) ? server - now : 0;
  const at = (v: string | null | undefined) => {
    const ms = v ? Date.parse(v) : NaN;
    return Number.isFinite(ms) ? ms - skew : null;
  };
  return { kind: row.kind as RoomKind, number: row.number ?? null, expiresAt: at(row.expires_at), closingAt: at(row.closing_at), skew };
}

/**
 * 'none': no clock. 'running': time is left. 'soon': the last ten minutes. 'overtime': the time is over, a match is still being played.
 * 'closing': the last three minutes.
 */
export type RoomPhase = 'none' | 'running' | 'soon' | 'overtime' | 'closing';
export const SOON_MS = 10 * 60_000;

export function phaseOf(clock: RoomClock | null | undefined, now: number): RoomPhase {
  if (!clock) return 'none';
  if (clock.closingAt !== null) return 'closing';
  if (clock.expiresAt === null) return 'none';
  const left = clock.expiresAt - now;
  return left <= 0 ? 'overtime' : left <= SOON_MS ? 'soon' : 'running';
}

/** What is left as "1:05:09" or "4:07"; never negative. */
export function countdown(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const two = (n: number) => String(n).padStart(2, '0');
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`;
}

/** Minutes left, rounded up: what a list of rooms says. */
export const minutesLeft = (until: number, now: number): number => Math.max(0, Math.ceil((until - now) / 60_000));

/** An open room is called after its venue in the reader's language; every other room has the name its owner gave it. */
export function roomTitle(room: { name: string; kind?: RoomKind; number?: number | null }, venueName: string | undefined): string {
  return room.kind === 'open' && venueName && room.number ? `${venueName} ${room.number}` : room.name;
}
