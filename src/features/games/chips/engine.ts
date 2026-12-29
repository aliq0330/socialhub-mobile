/**
 * Chips (docs/GAME-CHIPS.md), the client's side: what the server answers, turned into plain objects, and the arithmetic the screens show
 * (who would get what at a table). The SERVER holds every balance and pays every pot (supabase/migrations/20270125000000_game_chips.sql); a phone
 * only says which table it wants.
 *
 * Pure TypeScript (relative imports only) so `node --test` can load it.
 */

/** The games with chips of their own (a test compares them with the migration). Air hockey had some until it moved into the chats: its balances still lie on the server (docs/GAME-CHIPS.md). Without the server's answer nothing of this is shown. */
export const CHIP_GAMES: readonly string[] = [
  'batak', 'rummy51', 'king', 'pisti', 'bluff', 'okey', 'backgammon', 'domino', 'chess', 'checkers', 'mangala', 'fourup', 'battleship', 'ludo', 'pool', 'headball', 'memory',
];
export const hasChips = (gameId: string): boolean => CHIP_GAMES.includes(gameId);

/** Games people play with their family and children first: their friendly table is chosen until somebody picks another one. */
const FRIENDLY_FIRST: readonly string[] = ['ludo', 'memory'];
export type ChipRefusal = 'chips_level' | 'chips_short' | 'chips_table';

export interface ChipTable {
  stake: number;
  minLevel: number;
  /** Why I may not sit here now; null = I may. */
  refusal: ChipRefusal | null;
}

export type ChipMoveKind = 'start' | 'free' | 'stake' | 'payout' | 'refund';

export interface ChipMove {
  id: number;
  delta: number;
  kind: ChipMoveKind;
  at: string;
}

export interface ChipsMe {
  gameId: string;
  balance: number;
  /** My entries on tables where a match is running. */
  onTable: number;
  level: number;
  /** Exact number of players of a chip table, or null when the game's own numbers hold. */
  seats: number | null;
  tables: ChipTable[];
  free: { amount: number; below: number; hours: number; low: boolean; /** Not before this moment (server clock); null = now. */ nextAt: string | null };
  recent: ChipMove[];
  /** Device clock minus server clock when the answer arrived (ms). */
  offset: number;
}

export interface ChipRoom {
  stake: number;
  pot: number;
  /** People at the table who do not have the entry (any more). */
  short: string[];
}

export interface ChipMatch {
  stake: number;
  pot: number;
  status: 'held' | 'settled' | 'refunded';
  players: { userId: string; payout: number; net: number }[];
}

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const int = (v: unknown, or = 0): number => (typeof v === 'number' && Number.isFinite(v) ? Math.trunc(v) : or);
const REFUSALS: readonly string[] = ['chips_level', 'chips_short', 'chips_table'];
const KINDS: readonly string[] = ['start', 'free', 'stake', 'payout', 'refund'];

export function mapChipsMe(raw: unknown, now: number): ChipsMe | null {
  const r = obj(raw);
  if (typeof r.game_id !== 'string') return null;
  const free = obj(r.free);
  const server = Date.parse(String(r.server_now));
  return {
    gameId: r.game_id,
    balance: Math.max(0, int(r.balance)),
    onTable: Math.max(0, int(r.on_table)),
    level: Math.max(1, int(r.level, 1)),
    seats: typeof r.seats === 'number' ? int(r.seats) : null,
    tables: arr(r.tables).map(obj).filter((t) => int(t.stake) > 0).map((t) => ({
      stake: int(t.stake),
      minLevel: Math.max(1, int(t.min_level, 1)),
      refusal: t.refusal == null ? null : REFUSALS.includes(String(t.refusal)) ? (t.refusal as ChipRefusal) : 'chips_table',
    })).sort((a, b) => a.stake - b.stake),
    free: { amount: int(free.amount), below: int(free.below), hours: int(free.hours), low: free.low === true, nextAt: typeof free.next_at === 'string' ? free.next_at : null },
    recent: arr(r.recent).map(obj).filter((m) => KINDS.includes(String(m.kind))).map((m) => ({ id: int(m.id), delta: int(m.delta), kind: m.kind as ChipMoveKind, at: String(m.at) })),
    offset: Number.isFinite(server) ? now - server : 0,
  };
}

export function mapChipRoom(raw: unknown): ChipRoom | null {
  const r = obj(raw);
  return int(r.stake) > 0 ? { stake: int(r.stake), pot: int(r.pot), short: arr(r.short).filter((x): x is string => typeof x === 'string') } : null;
}

export function mapChipMatch(raw: unknown): ChipMatch | null {
  const r = obj(raw);
  if (int(r.stake) <= 0) return null;
  return {
    stake: int(r.stake),
    pot: int(r.pot),
    status: r.status === 'settled' || r.status === 'refunded' ? r.status : 'held',
    players: arr(r.players).map(obj).filter((p) => typeof p.user_id === 'string').map((p) => ({ userId: p.user_id as string, payout: int(p.payout), net: int(p.net) })),
  };
}

/**
 * What a full table pays, before the match: `first` for the winner, `second` for the runner-up (0 = nobody is second). Mirror of `_chips_settle` for the ordinary ending; ties and people who leave are the server's business.
 */
export function chipPrizes(stake: number, players: number): { pot: number; first: number; second: number } {
  const pot = stake * players;
  return players >= 3 ? { pot, first: pot - stake, second: stake } : { pot, first: pot, second: 0 };
}

/** Will two pairs play at this table? Then the winning pair shares the pot and there is no second place. */
export const playsInPairs = (settings: Readonly<Record<string, unknown>>, players: number): boolean => players === 4 && settings.sides === 'pairs';

/** The table a page starts with: the smallest one when I can sit there, else the friendly one (0). */
export function firstTable(gameId: string, me: ChipsMe | null): number {
  if (!me || FRIENDLY_FIRST.includes(gameId)) return 0;
  const small = me.tables[0];
  return small && small.refusal === null ? small.stake : 0;
}

/** The table that is really chosen: a wish that is not open to me (any more) falls back to the friendly table. */
export function chosenTable(gameId: string, me: ChipsMe | null, wish: number | null): number {
  if (!me) return 0;
  if (wish === 0) return 0;
  const t = me.tables.find((x) => x.stake === wish);
  return wish === null ? firstTable(gameId, me) : t && t.refusal === null ? t.stake : 0;
}

/** Can I take the free chips? `wait` = milliseconds until I can. */
export function freeChips(me: ChipsMe, now: number): { state: 'none' } | { state: 'ready' } | { state: 'wait'; wait: number } {
  if (!me.free.low) return { state: 'none' };
  const wait = me.free.nextAt === null ? 0 : Date.parse(me.free.nextAt) - (now - me.offset);
  return Number.isFinite(wait) && wait > 0 ? { state: 'wait', wait } : { state: 'ready' };
}
