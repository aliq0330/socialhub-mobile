import type { UserId } from './types.ts';

/**
 * The talking seats of a venue (docs/PLACES.md): up to eight circles, whoever holds one may speak, everybody else hears. The database is the judge
 * (`room_seat`, `room_set`); this file reads its answer and knows what one may do with it. Pure.
 */
export interface SeatPerson {
  id: UserId;
  username: string;
  name: string;
  avatarUrl: string | null;
}
export interface Seated extends SeatPerson {
  n: number;
  muted: boolean;
}

export interface RoomSeats {
  rev: number;
  /** 0: this place has none (a home): everybody talks. */
  seats: number;
  /** An empty seat may simply be taken; otherwise one asks. */
  free: boolean;
  locked: number[];
  /** All microphones are closed for now (a film). */
  hush: boolean;
  /** At a wedding: only the couple and their witnesses are heard now. */
  ceremony: boolean;
  /** Places in the room and people in it. */
  cap: number;
  inside: number;
  watchers: number;
  watch: { on: boolean; max: number; chat: boolean };
  owner: UserId | null;
  host: UserId | null;
  helpers: UserId[];
  /** Coins were paid for this room; missing: an older database does not say. */
  paid?: boolean;
  seated: Seated[];
  /** Who would like to speak, first come first. */
  hands: SeatPerson[];
}

export const SEAT_CHOICES = [2, 4, 6, 8] as const;
/** Seats of the couple and the witnesses. */
export const PARTY_SEATS = 4;
/** What a room of each venue opens with. */
export const seatsAtFirst = (venueId: string): number => (venueId === 'nightclub' ? 6 : venueId === 'cinema-hall' ? 4 : 8);

/** Spectators a room of each venue has places for. */
export const watchersAtMost = (venueId: string): number => (venueId === 'cafe' ? 28 : venueId === 'nightclub' || venueId === 'game-arcade' ? 34 : 30);

type Raw = Record<string, unknown>;
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const text = (v: unknown): string => (typeof v === 'string' ? v : '');
const list = (v: unknown): Raw[] => (Array.isArray(v) ? v.filter((x): x is Raw => !!x && typeof x === 'object') : []);
const person = (r: Raw): SeatPerson => ({ id: text(r.id), username: text(r.username), name: text(r.display_name).trim() || text(r.username), avatarUrl: typeof r.avatar_url === 'string' ? r.avatar_url : null });

export const readPeople = (raw: unknown): SeatPerson[] => list(raw).map(person);

/** The answer of the database, or what came with a hint; null when it is neither. */
export function readSeats(raw: unknown): RoomSeats | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Raw;
  if (typeof r.rev !== 'number' || typeof r.seats !== 'number') return null;
  const watch = (r.watch ?? {}) as Raw;
  return {
    rev: r.rev, seats: r.seats, free: r.free === true, locked: Array.isArray(r.locked) ? r.locked.map(num) : [], hush: r.hush === true, ceremony: r.ceremony === true,
    cap: num(r.cap), inside: num(r.inside), watchers: num(r.watchers), watch: { on: watch.on === true, max: num(watch.max), chat: watch.chat === true },
    owner: text(r.owner) || null, host: text(r.host) || null, helpers: Array.isArray(r.helpers) ? r.helpers.map(text) : [], ...(typeof r.paid === 'boolean' ? { paid: r.paid } : {}),
    seated: list(r.seated).map((x) => ({ ...person(x), n: num(x.n), muted: x.muted === true })), hands: list(r.hands).map(person),
  };
}

/** The newer of two answers: a hint may overtake the answer to one's own tap. */
export const newerSeats = (a: RoomSeats | null, b: RoomSeats | null): RoomSeats | null => (!a ? b : !b ? a : b.rev >= a.rev ? b : a);

export type SeatView = { n: number; state: 'taken'; who: Seated; host: boolean } | { n: number; state: 'free' | 'locked' };

/** The row from left to right. A seat beyond the chosen number stays until its owner gets up. */
export function seatRow(s: RoomSeats): SeatView[] {
  const last = s.seated.reduce((most, p) => Math.max(most, p.n), s.seats);
  return Array.from({ length: last }, (_, i): SeatView | null => {
    const n = i + 1;
    const who = s.seated.find((p) => p.n === n);
    if (who) return { n, state: 'taken', who, host: who.id === s.host };
    return n > s.seats ? null : { n, state: s.locked.includes(n) ? 'locked' : 'free' };
  }).filter((x): x is SeatView => x !== null);
}

export const seatOf = (s: RoomSeats | null, userId: UserId): Seated | null => s?.seated.find((p) => p.id === userId) ?? null;
export const isStaff = (s: RoomSeats | null, userId: UserId): boolean => !!s && (s.host === userId || s.helpers.includes(userId));

/** What a tap on an empty seat does for somebody in the room. */
export function tapOnFree(s: RoomSeats, userId: UserId, n: number, wedding = false): 'take' | 'ask' | 'asked' | 'reserved' {
  if (wedding && n <= PARTY_SEATS) return 'reserved';
  if (s.free || isStaff(s, userId)) return 'take';
  return s.hands.some((p) => p.id === userId) ? 'asked' : 'ask';
}

/** May I be heard now, as far as the room is concerned (my own microphone is another matter)? */
export function mayTalk(s: RoomSeats | null, userId: UserId): boolean {
  if (!s) return false;
  if (s.seats === 0) return true;
  const me = seatOf(s, userId);
  return !!me && !me.muted && !s.hush && (!s.ceremony || me.n <= PARTY_SEATS);
}

/** What of my own standing the voice server must hear about; it asks the database again when this changes. */
export const voiceStamp = (s: RoomSeats | null, userId: UserId): string => {
  const me = seatOf(s, userId);
  return !s || !me ? 'listening' : [me.n, me.muted, s.hush, s.ceremony].join(':');
};

export type SeatAct = 'take' | 'leave' | 'ask' | 'unask' | 'give' | 'off' | 'mute' | 'unmute' | 'lock' | 'unlock';
