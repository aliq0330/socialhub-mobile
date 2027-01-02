/**
 * The kinds of games as people see them on the Games page (the owner's list of 2026-12-28). Apart from `manifest.category`, which is a technical
 * field shared with the server. Every game stands on exactly one shelf (`__tests__/shelves.test.ts`); the order here is the order on the screen.
 */
export const SHELVES = {
  arena: ['balloons', 'copsrobbers', 'giantball', 'dodgeball', 'hideseek', 'starship', 'dragon', 'korebe'],
  cards: ['okey', 'pisti', 'batak', 'king', 'rummy51', 'bluff', 'colorstorm'],
  board: ['backgammon', 'chess', 'checkers', 'ludo', 'estate', 'mangala', 'domino', 'fourup', 'battleship'],
  sport: ['pool', 'golf', 'bowling', 'hoops', 'hockey', 'headball'],
  party: ['trivia', 'categories', 'forbidden', 'sketch', 'vampire', 'word_chain', 'memory'],
  race: ['racing', 'subway'],
} as const satisfies Record<string, readonly string[]>;

export type Shelf = keyof typeof SHELVES;
export const SHELF_IDS = Object.keys(SHELVES) as Shelf[];

const SHELF_OF = new Map<string, Shelf>(SHELF_IDS.flatMap((s) => SHELVES[s].map((id) => [id, s] as const)));

/** The shelf of a game; null for one this app does not know (a newer server). */
export const shelfOf = (gameId: string): Shelf | null => SHELF_OF.get(gameId) ?? null;

/** The games of one shelf in the order of the shelf. */
export function onShelf<T extends { id: string }>(games: readonly T[], shelf: Shelf): T[] {
  return SHELVES[shelf].flatMap((id) => games.find((g) => g.id === id) ?? []);
}

/** All games, shelf after shelf, without empty shelves. */
export function shelved<T extends { id: string }>(games: readonly T[]): { shelf: Shelf; games: T[] }[] {
  return SHELF_IDS.map((shelf) => ({ shelf, games: onShelf(games, shelf) })).filter((s) => s.games.length > 0);
}

/** Games whose matches are ranked by points. The others are ranked by wins; the two races have boards of their own, by time. */
const BY_SCORE: readonly string[] = ['trivia', 'word_chain', 'memory'];
export const isScoreBoard = (gameId: string): boolean => BY_SCORE.includes(gameId);

/** Every game with a ranking, shelf after shelf. */
export const RANKED_GAMES: readonly { id: string }[] = SHELF_IDS.flatMap((s) => SHELVES[s].map((id) => ({ id })));
