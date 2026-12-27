/** What can be ordered at the counter of a venue (docs/PLACES.md §4). The prices are the server's (`place_prices`). */
export type TreatId = 'tea' | 'coffee' | 'cake' | 'lemonade' | 'cocktail' | 'popcorn' | 'soda';
export const TREATS: Readonly<Record<string, readonly TreatId[]>> = {
  cafe: ['tea', 'coffee', 'lemonade', 'cake'],
  'game-arcade': ['soda', 'popcorn', 'lemonade'],
  nightclub: ['cocktail', 'lemonade', 'soda'],
  'cinema-hall': ['popcorn', 'soda', 'coffee'],
};
export const treatPrice = (prices: Readonly<Record<string, number>> | null, id: TreatId): number | null => prices?.[`treat_${id}`] ?? null;
export const isTreat = (v: string): v is TreatId => ['tea', 'coffee', 'cake', 'lemonade', 'cocktail', 'popcorn', 'soda'].includes(v);
