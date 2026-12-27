/**
 * The tables and machines of the venues that belong to one game (docs/PLACES.md §3). The database has the same list (`place_spots`), a test compares
 * them. Metres, like the layouts.
 */
export type SpotMetric = 'wins' | 'score' | 'time';

export interface Spot {
  id: string;
  game: string;
  players: number;
  metric: SpotMetric;
  /** Its middle, and how high its sign stands. */
  x: number;
  z: number;
  y: number;
  /** Whoever stands within this many metres is at it. */
  reach: number;
  /** Chairs of the layout that belong to it. */
  seats: readonly string[];
}

const seats = (id: string, n: number): string[] => Array.from({ length: n }, (_, i) => `${id}-${i + 1}`);
const okey = (id: string, chairs: string, x: number, z: number): Spot => ({ id, game: 'okey', players: 4, metric: 'wins', x, z, y: 2.15, reach: 1.7, seats: seats(chairs, 4) });
const tavla = (id: string, chairs: string, x: number, z: number): Spot => ({ id, game: 'backgammon', players: 2, metric: 'wins', x, z, y: 2.05, reach: 1.5, seats: seats(chairs, 2) });
const cards = (n: number, x: number, z: number): Spot => ({ id: `table-${n}`, game: 'colorstorm', players: 4, metric: 'wins', x, z, y: 2.1, reach: 1.7, seats: seats(`table-${n}`, 4) });

export const SPOTS: Readonly<Record<string, readonly Spot[]>> = {
  cafe: [
    okey('okey', 'okey-a', -2.3, -1.75),
    okey('okey-b', 'okey-b', 1.35, -1.95),
    okey('okey-c', 'okey-c', -1.75, 1.45),
    okey('okey-d', 'okey-d', 2.15, 1.3),
    tavla('tavla-a', 'a', -5.35, 0),
    tavla('tavla-b', 'b', -5.35, -3.9),
    tavla('tavla-c', 'c', -5.35, 3.9),
  ],
  'game-arcade': [
    { id: 'race', game: 'racing', players: 5, metric: 'time', x: -13.2, z: 0.9, y: 2.35, reach: 4, seats: seats('race', 5) },
    { id: 'pool-1', game: 'pool', players: 2, metric: 'wins', x: 9.4, z: -7.2, y: 1.95, reach: 2.4, seats: [] },
    { id: 'pool-2', game: 'pool', players: 2, metric: 'wins', x: 12.6, z: -7.2, y: 1.95, reach: 2.4, seats: [] },
    { id: 'fight', game: 'headball', players: 2, metric: 'wins', x: 0, z: -3.6, y: 2.3, reach: 1.9, seats: [] },
    { id: 'tv', game: 'bowling', players: 4, metric: 'score', x: -10.8, z: 9.4, y: 2.2, reach: 3.2, seats: ['l1', 'l2', 'l3', 'l4'] },
    { id: 'hoops-1', game: 'hoops', players: 4, metric: 'score', x: 13.4, z: -0.9, y: 2.6, reach: 1.6, seats: [] },
    { id: 'hoops-2', game: 'hoops', players: 4, metric: 'score', x: 13.4, z: 1.7, y: 2.6, reach: 1.6, seats: [] },
    { id: 'stage', game: 'hockey', players: 2, metric: 'wins', x: 0, z: 10.1, y: 2.6, reach: 4, seats: ['match-1', 'match-2'] },
    cards(1, -12.2, -9.2),
    cards(2, -12.2, -5.6),
    cards(3, -8.6, -9.2),
    cards(4, -8.6, -5.6),
  ],
};

/** The table or machine somebody is at: the one their chair belongs to, else the nearest in reach. */
export function spotAt(spots: readonly Spot[], x: number, z: number, seatId: string | null): Spot | null {
  if (seatId) return spots.find((s) => s.seats.includes(seatId)) ?? null;
  let best: Spot | null = null;
  let far = Infinity;
  for (const s of spots) {
    const d = Math.hypot(s.x - x, s.z - z);
    if (d <= s.reach && d < far) {
      best = s;
      far = d;
    }
  }
  return best;
}

/** A chair of the spot nobody sits on, the nearest first. */
export function freeSeat(spot: Spot, all: readonly { id: string; x: number; z: number }[], taken: ReadonlySet<string>, x: number, z: number): string | null {
  const free = all.filter((s) => spot.seats.includes(s.id) && !taken.has(s.id));
  free.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
  return free[0]?.id ?? null;
}

export interface Table {
  spot: string;
  room: string;
  game: string;
  status: 'waiting' | 'in_progress';
  max: number;
  min: number;
  host: string;
  players: string[];
  watching: number;
}

const text = (v: unknown): string => (typeof v === 'string' ? v : '');
const list = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => !!x && typeof x === 'object') : []);

export function readTables(v: unknown): Table[] {
  return list(v).map((r) => ({
    spot: text(r.spot), room: text(r.room), game: text(r.game), status: r.status === 'in_progress' ? 'in_progress' : 'waiting', max: Number(r.max) || 2, min: Number(r.min) || 2, host: text(r.host),
    players: Array.isArray(r.players) ? r.players.map(String) : [], watching: Number(r.watching) || 0,
  }));
}

export interface BoardPerson {
  id: string;
  name: string;
  avatarUrl: string | null;
  value: number;
}
export interface GameBoard {
  game: string;
  metric: SpotMetric;
  rows: BoardPerson[];
  mine: { value: number; rank: number } | null;
}

export const personOf = (v: unknown): { id: string; name: string; avatarUrl: string | null } => {
  const p = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  return { id: text(p.id), name: text(p.display_name) || text(p.username), avatarUrl: text(p.avatar_url) || null };
};

export function readBoard(v: unknown): GameBoard[] {
  return list(v).map((g) => {
    const mine = g.mine as { value?: unknown; rank?: unknown } | null;
    return {
      game: text(g.game), metric: g.metric === 'score' || g.metric === 'time' ? g.metric : 'wins',
      rows: list(g.rows).map((r) => ({ ...personOf(r.person), value: Number(r.value) || 0 })),
      mine: mine ? { value: Number(mine.value) || 0, rank: Number(mine.rank) || 1 } : null,
    };
  });
}

/** 88000 -> "1:28.00" */
export function lapTime(ms: number): string {
  const c = Math.round(ms / 10);
  return `${Math.floor(c / 6000)}:${String(Math.floor((c % 6000) / 100)).padStart(2, '0')}.${String(c % 100).padStart(2, '0')}`;
}
