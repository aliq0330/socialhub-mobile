// The order and filtering of the Explore mosaic. Pure, so it is tested without a screen.

/** The venues as the design lays them out; others follow in their own order. */
export const MOSAIC_ORDER = [
  'nightclub', 'cafe', 'game-arcade', 'cinema-hall', 'wedding-registry-office', 'concert-arena', 'park', 'festival', 'stadium',
] as const;

/** Tile heights of the two columns, repeating. */
export const COLUMN_HEIGHTS: readonly [readonly number[], readonly number[]] = [[210, 140, 150, 170], [150, 220, 130, 170]];

export type ExploreFilter = 'all' | 'live' | 'music' | 'games' | 'communities';

const MUSIC = new Set(['concert-arena', 'nightclub', 'festival']);
const GAMES = new Set(['game-arcade', 'cafe', 'stadium']);

export function filterVenueIds(ids: readonly string[], filter: ExploreFilter, people: (id: string) => number): string[] {
  const rank = (id: string) => {
    const i = (MOSAIC_ORDER as readonly string[]).indexOf(id);
    return i < 0 ? MOSAIC_ORDER.length : i;
  };
  const sorted = [...ids].sort((a, b) => rank(a) - rank(b));
  if (filter === 'live') return sorted.filter((id) => people(id) > 0);
  if (filter === 'music') return sorted.filter((id) => MUSIC.has(id));
  if (filter === 'games') return sorted.filter((id) => GAMES.has(id));
  return filter === 'all' ? sorted : [];
}

/** Deals the venues into the two columns, left first. */
export function toColumns<T>(items: readonly T[]): [T[], T[]] {
  return [items.filter((_, i) => i % 2 === 0), items.filter((_, i) => i % 2 === 1)];
}
