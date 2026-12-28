import { supabase } from '@/services/supabase/client';
import type { TKey } from '@/core/i18n';
import { translate } from '@/core/i18n';
import { isNetworkError } from '@/shared/utils/netError';
import { mapChatError } from '@/shared/utils/messagingErrors';

import { readClub, type ClubNow } from '../engine/club';
import { readCinema, type CinemaNow } from '../engine/films';
import { readCandidates, readCouple, readWeddingHome, readWeddingNow, type Candidate, type Couple, type RingId, type WeddingAccess, type WeddingHome, type WeddingNow } from '../engine/wedding';
import { readBoard, readTables, type GameBoard, type Table } from '../engine/spots';

/**
 * What there is to do in the venues, over the functions of supabase/migrations/20270216000000_places.sql. The server decides everything; an older
 * database without them answers `missing`, and the venue is simply a room then.
 */
export type PlaceResult<T> = { ok: true; value: T } | { ok: false; code: string; message: string };

const MINE: Readonly<Record<string, TKey>> = {
  spot_busy: 'places.errors.spotBusy',
  room_time_up: 'multiplayer.errors.roomTimeUp',
  price_changed: 'multiplayer.errors.priceChanged',
  not_enough_coins: 'multiplayer.errors.notEnoughCoins',
  not_in_venue: 'places.errors.notHere',
  room_full: 'places.errors.full',
  invalid_settings: 'places.errors.invalid',
  not_allowed: 'places.errors.notAllowed',
  too_many_rooms: 'games.errors.tooManyRooms',
  not_enough_players: 'games.errors.notEnoughPlayers',
  venue_tables_full: 'games.errors.venueTablesFull',
  video_list_full: 'places.youtube.errors.full',
  missing: 'places.errors.missing',
  bond_too_low: 'places.wedding.errors.bond',
  not_friends: 'places.wedding.errors.friends',
  already_couple: 'places.wedding.errors.couple',
  partner_taken: 'places.wedding.errors.taken',
  proposal_open: 'places.wedding.errors.open',
  proposal_waiting: 'places.wedding.errors.waiting',
  witness_missing: 'places.wedding.errors.witness',
  wedding_running: 'places.wedding.errors.running',
  wedding_early: 'places.wedding.errors.early',
  wedding_not_open: 'places.wedding.errors.notOpen',
  partner_missing: 'places.wedding.errors.partner',
  not_dressed: 'places.wedding.errors.dressed',
  room_closed: 'places.wedding.errors.over',
};

/** One call of a database function, its failure as a value with a text to show. `extra`: further codes of a module that uses it. */
export async function callPlace<T>(fn: string, args: Record<string, unknown>, read: (v: unknown) => T, extra: Readonly<Record<string, TKey>> = {}): Promise<PlaceResult<T>> {
  const fail = (code: string, error?: unknown): PlaceResult<T> => {
    const key = extra[code] ?? MINE[code];
    return { ok: false, code, message: key ? translate(key) : mapChatError(error).message };
  };
  if (!supabase) return fail('missing');
  try {
    const { data, error } = await supabase.rpc(fn, args);
    if (!error) return { ok: true, value: read(data) };
    if (error.code === 'PGRST202' || error.code === '42883') return fail('missing');
    return fail((error.message ?? '').trim(), error);
  } catch (e) {
    return fail(isNetworkError(e) ? 'network' : 'unknown', e);
  }
}

export type VideoAct = 'add' | 'play' | 'first' | 'remove' | 'next' | 'clear' | 'pause' | 'resume' | 'seek' | 'length' | 'broken';

export interface Sat {
  room: string;
  status: string;
  watching: boolean;
}
const satOf = (v: unknown): Sat => {
  const r = (v ?? {}) as Record<string, unknown>;
  return { room: String(r.room ?? ''), status: String(r.status ?? 'waiting'), watching: r.watching === true };
};
const nothing = (): true => true;

export const places = {
  tables: (room: string): Promise<PlaceResult<Table[]>> => callPlace('place_tables', { venue_room: room }, readTables),
  play: (room: string, spot: string): Promise<PlaceResult<Sat>> => callPlace('place_play', { venue_room: room, spot_id: spot }, satOf),
  start: (room: string, spot: string): Promise<PlaceResult<string>> => callPlace('place_start', { venue_room: room, spot_id: spot }, String),
  standUp: (room: string): Promise<PlaceResult<true>> => callPlace('place_stand_up', { venue_room: room }, nothing),
  board: (venue: string): Promise<PlaceResult<GameBoard[]>> => callPlace('place_board', { venue }, readBoard),
  treat: (room: string, item: string, target: string, request: string, expected: number): Promise<PlaceResult<true>> =>
    callPlace('place_treat', { venue_room: room, item: `treat_${item}`, target, request, expected }, nothing),
  club: (room: string): Promise<PlaceResult<ClubNow | null>> => callPlace('club_now', { venue_room: room }, (v) => readClub(v, Date.now())),
  clubDo: (room: string, act: string, value: unknown = null): Promise<PlaceResult<ClubNow | null>> => callPlace('club_do', { venue_room: room, act, value }, (v) => readClub(v, Date.now())),
  cinema: (room: string): Promise<PlaceResult<CinemaNow | null>> => callPlace('cinema_now', { venue_room: room }, (v) => readCinema(v, Date.now())),
  choose: (room: string, film: string | null, minutes: number): Promise<PlaceResult<CinemaNow | null>> =>
    callPlace('cinema_choose', { venue_room: room, film_id: film, in_minutes: minutes }, (v) => readCinema(v, Date.now())),
  /** The list and the player of a private hall (supabase/migrations/20270218000000_cinema_youtube.sql). */
  video: (room: string, act: VideoAct, value: Record<string, unknown> = {}): Promise<PlaceResult<CinemaNow | null>> =>
    callPlace('cinema_video', { venue_room: room, act, value }, (v) => readCinema(v, Date.now())),
  stub: (room: string): Promise<PlaceResult<boolean>> => callPlace('cinema_stub', { venue_room: room }, (v) => v === true),
  rate: (film: string, stars: number): Promise<PlaceResult<true>> => callPlace('cinema_rate', { film_id: film, points: stars }, nothing),
};


const readNow = (v: unknown): WeddingNow | null => readWeddingNow(v, Date.now());

/** Proposals, couples and weddings (supabase/migrations/20270217000000_weddings.sql). */
export const weddings = {
  home: (): Promise<PlaceResult<WeddingHome>> => callPlace('wedding_home', {}, (v) => readWeddingHome(v, Date.now())),
  friends: (): Promise<PlaceResult<Candidate[]>> => callPlace('wedding_friends', {}, readCandidates),
  propose: (target: string, ring: RingId, request: string, expected: number): Promise<PlaceResult<true>> => callPlace('wedding_propose', { target, ring, request, expected }, nothing),
  answer: (proposal: string, yes: boolean): Promise<PlaceResult<true>> => callPlace('wedding_answer', { proposal, yes }, nothing),
  leave: (): Promise<PlaceResult<true>> => callPlace('wedding_leave', {}, nothing),
  plan: (p: { starts: Date; witnessA: string; witnessB: string; access: WeddingAccess; invited: string[] }, request: string, expected: number): Promise<PlaceResult<true>> =>
    callPlace('wedding_plan', { starts: p.starts.toISOString(), witness_a: p.witnessA, witness_b: p.witnessB, access_mode: p.access, invited: p.invited, request, expected }, nothing),
  /** The room of the hall, opened by the couple if it is not open yet. */
  enter: (wedding: string): Promise<PlaceResult<string>> => callPlace('wedding_enter', { wedding }, (v) => String((v as { room_id?: unknown } | null)?.room_id ?? '')),
  /** The same when the hall is full: as a spectator. */
  watch: (wedding: string): Promise<PlaceResult<string>> => callPlace('wedding_watch', { wedding }, (v) => String((v as { room_id?: unknown } | null)?.room_id ?? '')),
  now: (room: string): Promise<PlaceResult<WeddingNow | null>> => callPlace('wedding_now', { venue_room: room }, readNow),
  act: (room: string, act: string): Promise<PlaceResult<WeddingNow | null>> => callPlace('wedding_do', { venue_room: room, act }, readNow),
  gift: (room: string, item: string, request: string, expected: number): Promise<PlaceResult<WeddingNow | null>> => callPlace('wedding_do', { venue_room: room, act: 'gift', item, request, expected }, readNow),
  coupleOf: (target: string): Promise<PlaceResult<Couple | null>> => callPlace('couple_of', { target }, readCouple),
};
