import { shelfOf, type Shelf } from './shelves.ts';
import type { CatalogEntry } from './types.ts';

export interface GameFilter {
  search: string;
  shelf: Shelf | null;
  /** Show games that can be played with this many people. */
  players: number | null;
  /** Games that take at most this many minutes. */
  maxMinutes: number | null;
  teamsOnly: boolean;
  /** Only games a friend is playing right now. */
  friendsOnly: boolean;
}

export const EMPTY_FILTER: GameFilter = { search: '', shelf: null, players: null, maxMinutes: null, teamsOnly: false, friendsOnly: false };

/** Case- and accent-insensitive match (Turkish "İ/ı" folded too), on the translated name and description. */
export function fold(text: string): string {
  return text
    .replace(/İ/g, 'i')
    .replace(/I/g, 'ı')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/ı/g, 'i');
}

export function filterGames(
  games: readonly CatalogEntry[],
  filter: GameFilter,
  textOf: (id: string) => string,
  friendGames: ReadonlySet<string> = new Set(),
): CatalogEntry[] {
  const q = fold(filter.search.trim());
  return games.filter((g) => {
    if (filter.shelf && shelfOf(g.id) !== filter.shelf) return false;
    if (filter.players !== null && (filter.players < g.minPlayers || filter.players > g.maxPlayers)) return false;
    if (filter.maxMinutes !== null && g.estimatedMinutes > filter.maxMinutes) return false;
    if (filter.teamsOnly && !g.supportsTeams) return false;
    if (filter.friendsOnly && !friendGames.has(g.id)) return false;
    if (q && !fold(textOf(g.id)).includes(q)) return false;
    return true;
  });
}

export interface HomeSections {
  featured: CatalogEntry[];
  popular: CatalogEntry[];
  newest: CatalogEntry[];
  recent: CatalogEntry[];
  multiplayer: CatalogEntry[];
  solo: CatalogEntry[];
  teams: CatalogEntry[];
}

/** Sections of the games home page, all derived from the server catalogue (no made-up numbers). */
export function homeSections(games: readonly CatalogEntry[]): HomeSections {
  const by = <K extends keyof CatalogEntry>(key: K, dir: 1 | -1) => (a: CatalogEntry, b: CatalogEntry) => {
    const x = a[key] ?? '';
    const y = b[key] ?? '';
    return x < y ? -dir : x > y ? dir : a.sortOrder - b.sortOrder;
  };
  return {
    featured: [...games].sort((a, b) => a.sortOrder - b.sortOrder).slice(0, 3),
    popular: [...games].filter((g) => g.plays7d > 0 || g.playingNow > 0).sort((a, b) => b.playingNow + b.plays7d - (a.playingNow + a.plays7d)),
    newest: [...games].sort(by('createdAt', -1)).slice(0, 3),
    recent: [...games].filter((g) => g.myLastPlayedAt !== null).sort(by('myLastPlayedAt', -1)),
    multiplayer: games.filter((g) => g.maxPlayers > 1),
    solo: games.filter((g) => g.minPlayers === 1),
    teams: games.filter((g) => g.supportsTeams),
  };
}

/** The eight games the Games page shows first: one or two of each kind, the ones that are most fun with friends. Everything else is one tap away. */
export const FEATURED: readonly string[] = ['okey', 'balloons', 'backgammon', 'starship', 'copsrobbers', 'estate', 'pool', 'ludo', 'giantball'];

/** The featured games in their order; the game played most this week comes first, also when it is none of them. */
export function featuredGames<T extends { id: string }>(games: readonly T[], popular?: string): T[] {
  const ids = popular ? [popular, ...FEATURED.filter((id) => id !== popular)] : FEATURED;
  return ids.flatMap((id) => games.find((g) => g.id === id) ?? []).slice(0, FEATURED.length);
}
