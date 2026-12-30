import { arr, bool, mapPerson, num, obj, str, strOrNull } from '../../engine/mappers.ts';
import type { Person, RoomSnapshot } from '../../engine/types.ts';
import type { Settings } from '../../referee/types.ts';

import type { ChatGameKind } from './kinds.ts';
import type { Tape } from './tape.ts';

export type SeatStatus = 'waiting' | 'playing' | 'done' | 'missed' | 'turn';
export interface ChatSeat { id: string; person: Person | null; status: SeatStatus; score: number | null; /** Played, but the score is not for me to see yet. */ hidden: boolean }

/** A game in a chat as the server shows it to me (`chat_game_state`). */
export interface ChatCard {
  messageId: string;
  conversationId: string;
  gameId: string;
  kind: ChatGameKind;
  status: 'open' | 'playing' | 'over' | 'void';
  version: number;
  group: boolean;
  maxSeats: number;
  deadline: string | null;
  reason: string | null;
  winners: string[];
  seats: ChatSeat[];
  seated: boolean;
  /** The room of a live game, only for the two who play it. */
  roomId: string | null;
  canPlay: boolean;
  canJoin: boolean;
  canWatch: boolean;
  canNudge: boolean;
  record: ChatRecord | null;
  /** The topic of the questions of Bil Bakalım. */
  topic: string | null;
  /** Kelime Zinciri: the last word and the letter the next one begins with. */
  hint: { word: string; letter: string } | null;
  serverNow: string;
}

/** Won games between two people, in this chat. */
export interface ChatRecord { me: number; other: number; draws: number }

/** The match as far as I may see it: my own round of a solo game, or the table of a duel. */
export interface ChatPlay { players: string[]; phase: string; round: number; version: number; deadline: string | null; startedAt: string; scores: Record<string, number>; view: unknown; done: boolean }
export interface ChatPicture { card: ChatCard; play: ChatPlay | null }

/** What the panel shows before a game is chosen. */
export interface ChatBoard { games: string[]; record: ChatRecord | null; /** Winners of this week in a group, the best first. */ week: { person: Person; wins: number }[]; waiting: { messageId: string; gameId: string }[] }

const KINDS = ['solo', 'turn', 'live'] as const;
const STATUS = ['open', 'playing', 'over', 'void'] as const;
const SEAT = ['waiting', 'playing', 'done', 'missed', 'turn'] as const;
const one = <T extends string>(v: unknown, of: readonly T[], or: T): T => (of.includes(v as T) ? (v as T) : or);
const texts = (v: unknown): string[] => arr(v).filter((x): x is string => typeof x === 'string');

export function mapRecord(raw: unknown): ChatRecord | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = obj(raw);
  return { me: num(r.me), other: num(r.other), draws: num(r.draws) };
}

export function mapCard(raw: unknown): ChatCard {
  const r = obj(raw);
  return {
    messageId: str(r.message_id), conversationId: str(r.conversation_id), gameId: str(r.game_id), kind: one(r.kind, KINDS, 'solo'), status: one(r.status, STATUS, 'void'), version: num(r.version),
    group: bool(r.in_group), maxSeats: num(r.max_seats, 2), deadline: strOrNull(r.deadline), reason: strOrNull(r.reason), winners: texts(r.winners),
    seats: arr(r.players).map((p) => {
      const x = obj(p);
      return { id: str(x.user_id), person: mapPerson(x.user), status: one(x.status, SEAT, 'waiting'), score: typeof x.score === 'number' ? x.score : null, hidden: bool(x.hidden) };
    }),
    seated: bool(r.seated), roomId: strOrNull(r.room_id), canPlay: bool(r.can_play), canJoin: bool(r.can_join), canWatch: bool(r.can_watch), canNudge: bool(r.can_nudge),
    record: mapRecord(r.record), topic: strOrNull(r.topic), hint: typeof r.hint === 'object' && r.hint !== null ? { word: str(obj(r.hint).word), letter: str(obj(r.hint).letter) } : null, serverNow: str(r.now),
  };
}

export function mapPicture(raw: unknown): ChatPicture {
  const r = obj(raw);
  const card = mapCard(r.card);
  if (typeof r.play !== 'object' || r.play === null) return { card, play: null };
  const p = obj(r.play);
  const scores: Record<string, number> = {};
  for (const [k, v] of Object.entries(obj(p.scores))) scores[k] = num(v);
  return {
    card,
    play: { players: texts(p.players), phase: str(p.phase), round: num(p.round), version: num(p.version), deadline: strOrNull(p.deadline), startedAt: str(p.started_at), scores, view: p.view ?? null, done: bool(p.done) },
  };
}

export function mapBoard(raw: unknown): ChatBoard {
  const r = obj(raw);
  return {
    games: texts(r.games), record: mapRecord(r.record),
    week: arr(r.week).flatMap((w) => { const person = mapPerson(obj(w).user); return person ? [{ person, wins: num(obj(w).wins) }] : []; }),
    waiting: arr(r.waiting).flatMap((w) => { const x = obj(w); return typeof x.message_id === 'string' ? [{ messageId: x.message_id, gameId: str(x.game_id) }] : []; }),
  };
}

export interface WatchedTape { tape: Tape; person: Person | null; userId: string; score: number }

export function mapTape(raw: unknown): WatchedTape {
  const r = obj(raw);
  const settings: Settings = {};
  for (const [k, v] of Object.entries(obj(r.settings))) if (typeof v === 'string' || typeof v === 'number') settings[k] = v;
  return {
    tape: {
      gameId: str(r.game_id), seed: str(r.seed), settings,
      moves: arr(r.tape).flatMap((m) => { const x = obj(m); const a = obj(x.action); return typeof a.type === 'string' ? [{ t: num(x.t), action: a as { type: string } }] : []; }),
    },
    person: mapPerson(r.user), userId: str(r.user_id), score: num(r.score),
  };
}

/** The compared sheets of İsim Şehir (`chat_game_sheets`). */
export interface ChatSheets { letter: string; columns: string[]; players: { id: string; person: Person | null; score: number; words: { word: string; known: boolean; points: number }[] }[] }

export function mapSheets(raw: unknown): ChatSheets {
  const r = obj(raw);
  return {
    letter: str(r.letter), columns: texts(r.columns),
    players: arr(r.players).map((p) => {
      const x = obj(p);
      return { id: str(x.user_id), person: mapPerson(x.user), score: num(x.score), words: arr(x.words).map((w) => { const y = obj(w); return { word: str(y.word), known: bool(y.known), points: num(y.points) }; }) };
    }),
  };
}

/** Answers can overtake each other: an older picture never replaces a newer one. */
export function newerPicture(next: ChatPicture, before: ChatPicture | undefined): ChatPicture {
  if (!before) return next;
  if (before.play && !next.play) return { card: next.card.version >= before.card.version ? next.card : before.card, play: before.play };
  if (before.play && next.play && next.play.version < before.play.version) return { card: before.card.version > next.card.version ? before.card : next.card, play: before.play };
  return next.card.version < before.card.version ? { card: before.card, play: next.play } : next;
}

/** The match in the form every game's view is drawn from (`GameViewProps`). */
export function pictureSnapshot(id: string, gameId: string, settings: Settings, me: Person, people: readonly Person[], play: ChatPlay): RoomSnapshot {
  const at = play.startedAt || new Date(0).toISOString();
  const active = [...play.players];
  const players = active.map((p) => people.find((x) => x.id === p) ?? { id: p, username: '', displayName: null, avatarUrl: null });
  return {
    serverNow: at,
    room: {
      id, gameId, name: '', visibility: 'private', status: play.done ? 'completed' : 'in_progress', host: me, hostId: me.id, minPlayers: active.length, maxPlayers: active.length, allowSpectators: false,
      settings, source: 'manual', stake: 0, players: active.length, code: null, venueRoomId: null, createdAt: at,
    },
    me: { role: 'player', status: 'joined', isReady: true },
    participants: players.map((user) => ({ user, userId: user.id, role: 'player', isReady: true, online: true, joinedAt: at })),
    session: { id, status: play.done ? 'completed' : 'in_progress', phase: play.phase, round: play.round, version: play.version, deadline: play.deadline, startedAt: at, completedAt: play.done ? at : null, players, active, scores: play.scores, view: play.view },
    results: [], lobby: { autoStartAt: null, raw: {} },
  };
}

/** Whose card it is, in one word: what the badge and the button say. */
export type CardMood = 'myTurn' | 'join' | 'waiting' | 'invite' | 'over' | 'void';
export function moodOf(card: ChatCard): CardMood {
  if (card.status === 'void') return 'void';
  if (card.status === 'over') return 'over';
  if (card.canPlay) return 'myTurn';
  if (card.canJoin) return 'join';
  if (card.status === 'open') return 'invite';
  return 'waiting';
}

/** The best first: golf counts strokes, but the server's points already say which is better. Who has not played stands at the end. */
export const ranked = (card: ChatCard): ChatSeat[] => [...card.seats].sort((a, b) => (b.score ?? (b.hidden ? -1 : -2)) - (a.score ?? (a.hidden ? -1 : -2)));

/** How a finished game ended for me; null while it goes on or when I did not play. */
export function outcomeOf(card: ChatCard, me: string | null): 'win' | 'loss' | 'draw' | null {
  if (card.status !== 'over' || !me || !card.seats.some((s) => s.id === me)) return null;
  return card.winners.length === 0 ? 'draw' : card.winners.includes(me) ? 'win' : 'loss';
}

/** Whole hours, and minutes below one hour, until the turn runs out. */
export function timeLeft(deadline: string | null, now: number): { unit: 'hours' | 'minutes'; count: number } | null {
  const ms = deadline ? Date.parse(deadline) - now : NaN;
  if (!Number.isFinite(ms) || ms <= 0) return null;
  return ms >= 3_600_000 ? { unit: 'hours', count: Math.floor(ms / 3_600_000) } : { unit: 'minutes', count: Math.max(1, Math.floor(ms / 60_000)) };
}
