import { mapPerson } from '../engine/mappers.ts';
import type { Person } from '../engine/types.ts';

/** Pure part of the statistics (docs/GAME-STATS.md): the server sums, this file reads the answer and says which numbers a game shows. */

export type Outcome = 'win' | 'loss' | 'draw';
/** `quick`: found by quick match. `room`: everything among friends (rooms, invitations, chats). */
export type MatchKind = 'quick' | 'room';

export interface Tally { games: number; wins: number; draws: number; losses: number; seconds: number; bestScore: number | null; podiums: number; streak: number; bestStreak: number; /** The last ten, newest first. */ form: Outcome[] }
export interface PlayedGame { gameId: string; games: number; wins: number; draws: number; seconds: number }
export interface GameStats { hidden: boolean; user: Person | null; achievements: number; quick: Tally & { byGame: PlayedGame[] }; room: Tally & { byGame: PlayedGame[] } }
export interface NumberSum { n: number; sum: number; max: number }
export type Numbers = Record<string, NumberSum>;
export interface EarnedAchievement { id: string; icon: string; unlockedAt: string }
export interface GameStatsOf { hidden: boolean; user: Person | null; level: number; achievements: EarnedAchievement[]; achievementsTotal: number; quick: Tally & { numbers: Numbers }; room: Tally & { numbers: Numbers } }

const obj = (v: unknown): Record<string, unknown> => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const num = (v: unknown): number => (Number.isFinite(Number(v)) && v !== null ? Number(v) : 0);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const isOutcome = (v: unknown): v is Outcome => v === 'win' || v === 'loss' || v === 'draw';

function tally(v: unknown): Tally {
  const r = obj(v);
  return {
    games: num(r.games), wins: num(r.wins), draws: num(r.draws), losses: num(r.losses), seconds: num(r.seconds), bestScore: r.best_score == null ? null : num(r.best_score),
    podiums: num(r.podiums), streak: num(r.streak), bestStreak: num(r.best_streak), form: arr(r.form).filter(isOutcome),
  };
}
const played = (v: unknown): PlayedGame[] => arr(obj(v).by_game).map(obj).map((g) => ({ gameId: str(g.game_id), games: num(g.games), wins: num(g.wins), draws: num(g.draws), seconds: num(g.seconds) })).filter((g) => g.gameId !== '');
const numbers = (v: unknown): Numbers => Object.fromEntries(Object.entries(obj(obj(v).numbers)).map(([k, x]) => [k, { n: num(obj(x).n), sum: num(obj(x).sum), max: num(obj(x).max) }]));

export function mapGameStats(v: unknown): GameStats {
  const r = obj(v);
  return { hidden: r.hidden === true, user: mapPerson(r.user), achievements: num(r.achievements), quick: { ...tally(r.quick), byGame: played(r.quick) }, room: { ...tally(r.room), byGame: played(r.room) } };
}
export function mapGameStatsOf(v: unknown): GameStatsOf {
  const r = obj(v);
  return {
    hidden: r.hidden === true, user: mapPerson(r.user), level: num(r.level) || 1, achievementsTotal: num(r.achievements_total),
    achievements: arr(r.achievements).map(obj).map((a) => ({ id: str(a.id), icon: str(a.icon), unlockedAt: str(a.unlocked_at) })).filter((a) => a.id !== ''),
    quick: { ...tally(r.quick), numbers: numbers(r.quick) }, room: { ...tally(r.room), numbers: numbers(r.room) },
  };
}

/** Share of the matches that were won, 0 to 1; null before the first. */
export const winShare = (t: { games: number; wins: number }): number | null => (t.games > 0 ? t.wins / t.games : null);

/** What people look at first: quick matches, unless there are none and there are others. */
export const firstKind = (s: { quick: { games: number }; room: { games: number } }): MatchKind => (s.quick.games === 0 && s.room.games > 0 ? 'room' : 'quick');

export const LINES = ['kd', 'hits', 'timesOut', 'catches', 'dodges', 'goals', 'against', 'assists', 'saves', 'tackles', 'headers', 'pops', 'downed', 'fell', 'rescues', 'found', 'caught', 'stuns', 'gotCaught', 'gold', 'touches', 'jobs', 'falls',
  'strikes', 'spares', 'accuracy', 'made', 'inRow', 'correct', 'bestScore', 'podiums'] as const;
export type Line = (typeof LINES)[number];
type Of = { sum: string } | { max: string } | { ratio: [string, string] } | { share: [string, string] } | { tally: 'bestScore' | 'podiums' };

const KD: Line = 'kd';
/** The numbers of each game in the order they are shown. The keys on the right are those of `_match_stats` in the database. */
export const GAME_LINES: Record<string, readonly [Line, Of][]> = {
  dodgeball: [[KD, { ratio: ['hits', 'outs'] }], ['hits', { sum: 'hits' }], ['timesOut', { sum: 'outs' }], ['catches', { sum: 'catches' }], ['dodges', { sum: 'dodges' }]],
  balloons: [[KD, { ratio: ['outs', 'fell'] }], ['downed', { sum: 'outs' }], ['fell', { sum: 'fell' }], ['pops', { sum: 'pops' }], ['rescues', { sum: 'saves' }]],
  giantball: [['goals', { sum: 'goals' }], ['assists', { sum: 'assists' }], ['saves', { sum: 'saves' }], ['tackles', { sum: 'tackles' }]],
  copsrobbers: [[KD, { ratio: ['caught', 'jails'] }], ['caught', { sum: 'caught' }], ['gotCaught', { sum: 'jails' }], ['gold', { sum: 'gold' }], ['rescues', { sum: 'freed' }]],
  hideseek: [['found', { sum: 'found' }], ['caught', { sum: 'caught' }], ['stuns', { sum: 'stuns' }]],
  korebe: [['caught', { sum: 'caught' }], ['gotCaught', { sum: 'held' }], ['touches', { sum: 'touches' }]],
  starship: [['jobs', { sum: 'jobs' }]],
  dragon: [['falls', { sum: 'falls' }], ['podiums', { tally: 'podiums' }]],
  hockey: [['goals', { sum: 'goals' }], ['against', { sum: 'against' }], ['saves', { sum: 'saves' }]],
  headball: [['goals', { sum: 'goals' }], ['against', { sum: 'against' }], ['headers', { sum: 'headers' }]],
  bowling: [['strikes', { sum: 'strikes' }], ['spares', { sum: 'spares' }], ['bestScore', { tally: 'bestScore' }]],
  hoops: [['accuracy', { share: ['made', 'thrown'] }], ['made', { sum: 'made' }], ['inRow', { max: 'row' }], ['bestScore', { tally: 'bestScore' }]],
  trivia: [['accuracy', { share: ['correct', 'asked'] }], ['correct', { sum: 'correct' }], ['bestScore', { tally: 'bestScore' }]],
  word_chain: [['bestScore', { tally: 'bestScore' }]],
  categories: [['bestScore', { tally: 'bestScore' }]],
  sketch: [['bestScore', { tally: 'bestScore' }]],
  racing: [['podiums', { tally: 'podiums' }]],
  subway: [['podiums', { tally: 'podiums' }]],
};

export interface Shown { line: Line; value: number; as: 'number' | 'ratio' | 'share' }

/** What to show of a game, in its order. A number nobody counted yet is left out: a nought would say something that is not known. */
export function shownNumbers(gameId: string, t: Tally & { numbers: Numbers }): Shown[] {
  if (t.games === 0) return [];
  return (GAME_LINES[gameId] ?? []).flatMap(([line, of]): Shown[] => {
    if ('tally' in of) { const v = t[of.tally]; return v === null ? [] : [{ line, value: v, as: 'number' }]; }
    if ('ratio' in of || 'share' in of) {
      const [a, b] = ('ratio' in of ? of.ratio : of.share).map((k) => t.numbers[k]) as [NumberSum | undefined, NumberSum | undefined];
      if (!a || !b) return [];
      if ('share' in of) return b.sum > 0 ? [{ line, value: Math.min(1, a.sum / b.sum), as: 'share' }] : [];
      // nobody ever got them: as if once, or the ratio would have no end
      return [{ line, value: a.sum / Math.max(1, b.sum), as: 'ratio' }];
    }
    const x = t.numbers['sum' in of ? of.sum : of.max];
    return x ? [{ line, value: 'sum' in of ? x.sum : x.max, as: 'number' }] : [];
  });
}

/** Hours and minutes of a time played; under a minute counts as one once something was played. */
export function playTime(seconds: number): { hours: number; minutes: number } {
  const all = seconds > 0 ? Math.max(1, Math.round(seconds / 60)) : 0;
  return { hours: Math.floor(all / 60), minutes: all % 60 };
}
