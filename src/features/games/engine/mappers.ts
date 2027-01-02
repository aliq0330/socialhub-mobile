import type {
  RoomSides,
  RoomMessage,
  RoomGift,
  RoomTalk,
  ActResult, Bilingual, CatalogEntry, ChatInvite, ChatInviteState, FriendPlaying, GameCategory, GameReward, GameRoom, HistoryEntry, Invitation, HallChoice, HallInfo, LeaderboardRow, LobbyInfo, MemoryView,
  Participant, Person, QueueEntry, ResultRow, RoomSnapshot, SessionSnapshot, TriviaView, WordView,
} from './types.ts';
import { ALONE_ASK_SECONDS } from './matchmaking.ts';
import { GAME_CATEGORIES } from './types.ts';

/** Raw JSON from the game functions -> typed objects. Defensive: a missing field becomes a safe default, never a crash. */
type J = Record<string, unknown>;
export const obj = (v: unknown): J => (v && typeof v === 'object' && !Array.isArray(v) ? (v as J) : {});
export const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
export const str = (v: unknown, d = ''): string => (typeof v === 'string' ? v : d);
export const strOrNull = (v: unknown): string | null => (typeof v === 'string' ? v : null);
export const num = (v: unknown, d = 0): number => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v !== '' && Number.isFinite(Number(v)) ? Number(v) : d);
const numOrNull = (v: unknown): number | null => {
  if (v === null || v === undefined) return null;
  const n = num(v, NaN);
  return Number.isFinite(n) ? n : null;
};
export const bool = (v: unknown): boolean => v === true;
const numMap = (v: unknown): Record<string, number> => {
  const out: Record<string, number> = {};
  for (const [k, x] of Object.entries(obj(v))) out[k] = num(x);
  return out;
};

export function mapPerson(v: unknown): Person | null {
  const p = obj(v);
  if (typeof p.id !== 'string') return null;
  return { id: p.id, username: str(p.username), displayName: strOrNull(p.display_name), avatarUrl: strOrNull(p.avatar_url) };
}

export function mapCatalogEntry(v: unknown): CatalogEntry {
  const g = obj(v);
  const category = str(g.category);
  return {
    id: str(g.id),
    category: (GAME_CATEGORIES as readonly string[]).includes(category) ? (category as GameCategory) : 'social',
    version: str(g.version),
    minPlayers: num(g.min_players, 1),
    maxPlayers: num(g.max_players, 1),
    supportsTeams: bool(g.supports_teams),
    supportsSpectators: bool(g.supports_spectators),
    estimatedMinutes: num(g.estimated_minutes, 5),
    icon: str(g.icon, 'game-controller-outline'),
    sortOrder: num(g.sort_order),
    openRooms: num(g.open_rooms),
    playingNow: num(g.playing_now),
    plays7d: num(g.plays_7d),
    myLastPlayedAt: strOrNull(g.my_last_played_at),
    createdAt: str(g.created_at),
  };
}

export function mapRoom(v: unknown): GameRoom {
  const r = obj(v);
  const visibility = str(r.visibility);
  const status = str(r.status);
  return {
    id: str(r.id),
    gameId: str(r.game_id),
    name: str(r.name),
    visibility: visibility === 'friends' || visibility === 'private' ? visibility : 'public',
    status: (['waiting', 'in_progress', 'completed', 'cancelled', 'expired'] as const).find((s) => s === status) ?? 'cancelled',
    host: mapPerson(r.host),
    hostId: str(r.host_id),
    minPlayers: num(r.min_players, 1),
    maxPlayers: num(r.max_players, 1),
    allowSpectators: bool(r.allow_spectators),
    settings: obj(r.settings),
    source: r.source === 'matchmaking' ? 'matchmaking' : 'manual',
    stake: Math.max(0, num(r.stake)),
    players: num(r.players),
    code: strOrNull(r.code),
    venueRoomId: strOrNull(r.venue_room_id),
    createdAt: str(r.created_at),
  };
}

const INVITE_STATES: readonly ChatInviteState[] = ['open', 'joined', 'full', 'in_progress', 'closed', 'expired', 'not_allowed', 'unavailable'];

export function mapChatInvite(v: unknown): ChatInvite {
  const c = obj(v);
  const state = str(c.state);
  return {
    messageId: str(c.message_id),
    state: INVITE_STATES.find((s) => s === state) ?? 'unavailable',
    roomId: strOrNull(c.room_id),
    gameId: strOrNull(c.game_id),
    roomName: strOrNull(c.room_name),
    players: num(c.players),
    maxPlayers: num(c.max_players),
    stake: Math.max(0, num(c.stake)),
    sender: mapPerson(c.sender),
  };
}

function mapParticipant(v: unknown): Participant {
  const p = obj(v);
  return {
    user: mapPerson(p.user),
    userId: str(p.user_id),
    role: p.role === 'spectator' ? 'spectator' : 'player',
    isReady: bool(p.is_ready),
    online: bool(p.online),
    joinedAt: str(p.joined_at),
  };
}

function mapSession(v: unknown): SessionSnapshot | null {
  if (!v || typeof v !== 'object') return null;
  const s = obj(v);
  const status = str(s.status);
  return {
    id: str(s.id),
    status: status === 'completed' || status === 'cancelled' ? status : 'in_progress',
    phase: str(s.phase),
    round: num(s.round),
    version: num(s.version),
    deadline: strOrNull(s.deadline),
    startedAt: str(s.started_at),
    completedAt: strOrNull(s.completed_at),
    players: arr(s.players).map(mapPerson).filter((p): p is Person => p !== null),
    active: arr(s.active).filter((x): x is string => typeof x === 'string'),
    scores: numMap(s.scores),
    view: s.view ?? null,
  };
}

function mapResult(v: unknown): ResultRow {
  const r = obj(v);
  const outcome = str(r.outcome);
  return {
    userId: str(r.user_id),
    score: num(r.score),
    rank: num(r.rank, 1),
    outcome: outcome === 'win' || outcome === 'draw' ? outcome : 'loss',
    durationSeconds: num(r.duration_seconds),
    left: bool(r.left),
  };
}

export function mapSnapshot(v: unknown): RoomSnapshot {
  const s = obj(v);
  const me = s.me && typeof s.me === 'object' ? obj(s.me) : null;
  return {
    serverNow: str(s.server_now, new Date(0).toISOString()),
    room: mapRoom(s.room),
    me: me
      ? { role: me.role === 'spectator' ? 'spectator' : 'player', status: me.status === 'left' || me.status === 'kicked' ? me.status : 'joined', isReady: bool(me.is_ready) }
      : null,
    participants: arr(s.participants).map(mapParticipant),
    session: mapSession(s.session),
    results: arr(s.results).map(mapResult),
    lobby: mapLobby(s.lobby),
  };
}

function mapLobby(v: unknown): LobbyInfo {
  const l = obj(v);
  return { autoStartAt: strOrNull(l.auto_start_at), hall: l.hall ? mapHall(obj(l.hall)) : null, sides: l.sides ? mapSides(obj(l.sides)) : null, raw: l };
}

function mapSides(s: Record<string, unknown>): RoomSides {
  const places = arr(s.places).map((n) => num(n));
  const teams = Object.entries(obj(s.teams)).flatMap(([id, n]) => (n === 0 || n === 1 ? [[id, n] as const] : []));
  return { places: [places[0] ?? 0, places[1] ?? 0], choose: bool(s.choose), teams: Object.fromEntries(teams) };
}

const HALL_CHOICES = ['bots', 'plain', 'more'] as const;
const hallChoice = (v: unknown): HallChoice | null => HALL_CHOICES.find((c) => c === v) ?? null;

function mapHall(h: Record<string, unknown>): HallInfo {
  const votes = obj(h.votes);
  return {
    kind: h.kind === 'own' ? 'own' : 'quick', phase: h.phase === 'wait' || h.phase === 'vote' ? h.phase : 'alone', until: strOrNull(h.until), round: num(h.round, 1),
    options: arr(h.options).flatMap((c) => hallChoice(c) ?? []), figures: num(h.figures), votes: Object.fromEntries(HALL_CHOICES.map((c) => [c, num(votes[c])])),
    voted: arr(h.voted).map((x) => str(x)), mine: hallChoice(h.mine),
  };
}

export function mapActResult(v: unknown): ActResult {
  const r = obj(v);
  return { ok: bool(r.ok), error: strOrNull(r.error), snapshot: mapSnapshot(r.state) };
}

const bilingual = (v: unknown): Bilingual => {
  const b = obj(v);
  return { tr: str(b.tr), en: str(b.en) };
};

export function triviaView(v: unknown): TriviaView {
  const t = obj(v);
  const answers = t.answers && typeof t.answers === 'object' ? obj(t.answers) : null;
  return {
    index: num(t.index),
    total: num(t.total),
    seconds: num(t.seconds, 15),
    category: str(t.category),
    question: bilingual(t.question),
    choices: arr(t.choices).map(bilingual),
    answered: arr(t.answered).filter((x): x is string => typeof x === 'string'),
    myChoice: numOrNull(t.my_choice),
    myPoints: numOrNull(t.my_points),
    correct: numOrNull(t.correct),
    answers: answers ? Object.fromEntries(Object.entries(answers).map(([k, a]) => [k, { c: num(obj(a).c, -1), pts: num(obj(a).pts) }])) : null,
    correctCounts: numMap(t.correct_counts),
  };
}

export function wordView(v: unknown): WordView {
  const w = obj(v);
  return {
    lang: w.lang === 'en' ? 'en' : 'tr',
    seconds: num(w.seconds, 25),
    maxWords: num(w.max_words, 30),
    order: arr(w.order).filter((x): x is string => typeof x === 'string'),
    current: strOrNull(w.current),
    required: str(w.required),
    anyLetter: bool(w.any_letter),
    played: num(w.played),
    words: arr(w.words).map((x) => ({ w: str(obj(x).w), by: strOrNull(obj(x).by) })),
    lives: numMap(w.lives),
  };
}

export function memoryView(v: unknown): MemoryView {
  const m = obj(v);
  return {
    cols: num(m.cols, 4),
    rows: num(m.rows, 4),
    current: strOrNull(m.current),
    order: arr(m.order).filter((x): x is string => typeof x === 'string'),
    left: num(m.left),
    pairs: numMap(m.pairs),
    moves: numMap(m.moves),
    seconds: num(m.seconds, 20),
    cards: arr(m.cards).map((c) => {
      const card = obj(c);
      const state = str(card.state);
      return { state: state === 'up' || state === 'matched' ? state : 'down', symbol: numOrNull(card.symbol), owner: strOrNull(card.owner) };
    }),
  };
}

export function mapInvitation(v: unknown): Invitation {
  const i = obj(v);
  return { id: str(i.id), room: mapRoom(i.room), sender: mapPerson(i.sender), createdAt: str(i.created_at), expiresAt: str(i.expires_at) };
}

export function mapQueue(v: unknown): QueueEntry | null {
  if (!v || typeof v !== 'object') return null;
  const q = obj(v);
  const status = str(q.status);
  return {
    id: str(q.id),
    gameId: str(q.game_id),
    status: status === 'matched' || status === 'cancelled' || status === 'expired' ? status : 'waiting',
    roomId: strOrNull(q.room_id),
    queuedAt: str(q.queued_at),
    stake: Math.max(0, num(q.stake)),
    aloneSeconds: num(q.alone_s, ALONE_ASK_SECONDS),
  };
}

export function mapLeaderboardRow(v: unknown): LeaderboardRow {
  const r = obj(v);
  return { rank: num(r.rank, 1), user: mapPerson(r.user), userId: str(r.user_id), totalScore: num(r.total_score), wins: num(r.wins), games: num(r.games), isMe: bool(r.is_me) };
}

/** `game_my_reward` -> typed, defensively (null for no reward or an unreadable answer). */
export function mapGameReward(v: unknown): GameReward | null {
  if (v === null || v === undefined) return null;
  const r = obj(v);
  const d = obj(r.detail);
  const n = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? Math.max(0, Math.trunc(x)) : null);
  const xp = n(r.xp);
  const coins = n(r.coins);
  if (xp === null || coins === null) return null;
  return { xp, coins, capped: d.capped === true, firstToday: d.first_today === true, short: d.short === true, halved: d.halved === true, roomFull: d.room_full === true, sameFull: d.same_full === true };
}

export function mapHistoryEntry(v: unknown): HistoryEntry {
  const h = obj(v);
  const outcome = str(h.outcome);
  return {
    sessionId: str(h.session_id),
    gameId: str(h.game_id),
    roomId: str(h.room_id),
    roomName: str(h.room_name),
    score: num(h.score),
    rank: num(h.rank, 1),
    outcome: outcome === 'win' || outcome === 'draw' ? outcome : 'loss',
    durationSeconds: num(h.duration_seconds),
    playedAt: str(h.played_at),
    opponents: arr(h.opponents).map((o) => ({ user: mapPerson(obj(o).user), score: num(obj(o).score), rank: num(obj(o).rank, 1) })),
    players: num(h.players, arr(h.opponents).length + 1),
    quick: typeof h.quick === 'boolean' ? h.quick : null,
    counted: h.counted !== false,
    left: h.left === true,
    open: h.open !== false,
  };
}

export function mapFriendPlaying(v: unknown): FriendPlaying {
  const f = obj(v);
  return { user: mapPerson(f.user), room: mapRoom(f.room) };
}

export function mapRoomMessage(v: unknown): RoomMessage {
  const o = obj(v);
  return { id: Number(o.id) || 0, user: mapPerson(o.user), userId: str(o.user_id), body: str(o.body), createdAt: str(o.created_at), mine: o.mine === true, note: strOrNull(o.note) };
}

export function mapRoomTalk(v: unknown): RoomTalk {
  const o = obj(v);
  return { judged: o.judged === true, open: o.open !== false, note: strOrNull(o.note) };
}

/** What a hint on a room's line is about: a new line of the chat, a gift, or the match itself. */
export function readRoomHint(payload: Record<string, unknown>): { kind: 'chat' } | { kind: 'gift'; gift: RoomGift } | { kind: 'match' } {
  if (payload.kind === 'chat') return { kind: 'chat' };
  if (payload.kind !== 'gift') return { kind: 'match' };
  return { kind: 'gift', gift: { row: str(payload.row), from: str(payload.from), to: str(payload.to), gift: str(payload.gift), total: Math.max(1, num(payload.total, 1)) } };
}

/** `{game id: average seconds}`; anything that is not a positive number is dropped. */
export function mapMatchWait(v: unknown): Record<string, number> {
  return Object.fromEntries(Object.entries(obj(v)).flatMap(([k, n]) => (typeof n === 'number' && n > 0 ? [[k, n]] : [])));
}

export const list = arr;
