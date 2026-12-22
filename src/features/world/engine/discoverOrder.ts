// What the Dünya tab shows first. Pure, so it is tested without a screen.

/** The venues as the design lays them out; others follow in their own order. */
const VENUE_ORDER = [
  'cafe', 'restaurant', 'cinema-hall', 'wedding-registry-office', 'shopping-mall', 'stadium',
  'concert-arena', 'nightclub', 'park', 'game-arcade', 'festival', 'home', 'hotel-lobby', 'courtroom', 'beach',
];

const CATEGORY_ORDER = ['entertainment', 'social', 'ceremony', 'sports', 'outdoor', 'dining', 'civic', 'custom'];

const rank = (list: readonly string[], value: string) => {
  const i = list.indexOf(value);
  return i < 0 ? list.length : i;
};

export function sortCategories(categories: readonly string[]): string[] {
  return [...new Set(categories)].sort((a, b) => rank(CATEGORY_ORDER, a) - rank(CATEGORY_ORDER, b));
}

/**
 * The large tile is the venue you are in; else the busiest one; else the beach (the design's opening picture) or the first of
 * the list. The rest follow: favourites first, then the design's order.
 */
export function orderVenues(
  ids: readonly string[],
  { favorites, people, current }: { favorites: readonly string[]; people: (id: string) => number; current: string | null },
): { hero: string | null; rest: string[] } {
  const sorted = [...ids].sort((a, b) => Number(favorites.includes(b)) - Number(favorites.includes(a)) || rank(VENUE_ORDER, a) - rank(VENUE_ORDER, b));
  const busiest = sorted.reduce<string | null>((best, id) => (people(id) > (best ? people(best) : 0) ? id : best), null);
  const hero = (current && sorted.includes(current) ? current : null) ?? busiest ?? (sorted.includes('beach') ? 'beach' : (sorted[0] ?? null));
  return { hero, rest: sorted.filter((id) => id !== hero) };
}

/** Which accent a room's icon box takes, by its place in the list: the design's brown, violet, plum, then the rest. */
export function roomTone(index: number): number {
  return [3, 0, 2, 1, 4, 5][index % 6]!;
}
