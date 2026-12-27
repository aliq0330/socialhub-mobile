import type { HistoryEntry, Person } from './types.ts';
import { mapHistoryEntry, mapPerson } from './mappers.ts';

/**
 * The bond of two friends (docs/GAMES-TOGETHER.md). The database counts the points from the finished matches; what a number of points is
 * called stands here. `from` is where a level begins: 10 points are one match, so 100 is about ten matches together.
 */
export const BOND_LEVELS = [
  { id: 'new', from: 0 },
  { id: 'playmates', from: 10 },
  { id: 'companions', from: 50 },
  { id: 'close', from: 100 },
  { id: 'dear', from: 200 },
  { id: 'blood', from: 400 },
  { id: 'inseparable', from: 750 },
  { id: 'legend', from: 1500 },
] as const;
export type BondLevelId = (typeof BOND_LEVELS)[number]['id'];

export interface Bond {
  level: BondLevelId;
  points: number;
  next: BondLevelId | null;
  /** Points still missing to the next level; 0 at the top. */
  left: number;
  /** The way from this level to the next, 0..1; 1 at the top. */
  share: number;
}

export function bondOf(points: number): Bond {
  const p = Math.max(0, Math.floor(points));
  let i = 0;
  while (i + 1 < BOND_LEVELS.length && p >= BOND_LEVELS[i + 1]!.from) i += 1;
  const here = BOND_LEVELS[i]!;
  const next = BOND_LEVELS[i + 1];
  return { level: here.id, points: p, next: next?.id ?? null, left: next ? next.from - p : 0, share: next ? (p - here.from) / (next.from - here.from) : 1 };
}

/** How a match ended between the two of us. */
export type Versus = 'together' | 'me' | 'other' | 'draw';

export interface TogetherGame {
  gameId: string;
  count: number;
  aheadMe: number;
  aheadOther: number;
  together: number;
}

export interface TogetherSummary {
  user: Person | null;
  count: number;
  aheadMe: number;
  aheadOther: number;
  together: number;
  draws: number;
  /** null: we are not friends, so there is no bond to show. */
  points: number | null;
  games: TogetherGame[];
}

export interface TogetherMatch {
  /** The match as my history has it, so its result page can be opened. */
  entry: HistoryEntry;
  versus: Versus;
  theirScore: number;
  points: number | null;
}

/** What one match gave me with one friend. */
export interface BondGain {
  user: Person | null;
  gained: number;
  points: number;
}

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const num = (v: unknown): number => (Number.isFinite(Number(v)) ? Number(v) : 0);
const points = (v: unknown): number | null => (v === null || v === undefined ? null : num(v));

export function mapTogetherSummary(raw: unknown): TogetherSummary {
  const s = obj(raw);
  return {
    user: mapPerson(s.user),
    count: num(s.count), aheadMe: num(s.ahead_me), aheadOther: num(s.ahead_other), together: num(s.together), draws: num(s.draws),
    points: points(s.points),
    games: list(s.games).map(obj).map((g) => ({ gameId: String(g.game_id ?? ''), count: num(g.count), aheadMe: num(g.ahead_me), aheadOther: num(g.ahead_other), together: num(g.together) })),
  };
}

export function mapTogetherMatch(raw: unknown): TogetherMatch {
  const m = obj(raw);
  const versus = m.versus;
  return { entry: mapHistoryEntry(raw), versus: versus === 'together' || versus === 'me' || versus === 'other' ? versus : 'draw', theirScore: num(m.their_score), points: points(m.points) };
}

export function mapBondGain(raw: unknown): BondGain {
  const g = obj(raw);
  return { user: mapPerson(g.user), gained: num(g.gained), points: num(g.points) };
}
