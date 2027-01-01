import type { Bag, BagItem, EconomyItem, Rarity } from '@/features/rewards/public';

import { featuredOf, guestShelf, triedOn } from './shelf.ts';

/** Pure helpers of the bag (docs/GAME-STORE.md, "The bag"): what I own over all games, game by game. */

/** Things that came in the last days carry a small "new" mark until they are worn. */
const FRESH_DAYS = 3;
export const isFresh = (item: Pick<BagItem, 'acquiredAt' | 'worn' | 'onProfile'>, now: number): boolean => {
  const age = now - Date.parse(item.acquiredAt);
  return !item.worn && !item.onProfile && age >= 0 && age < FRESH_DAYS * 86_400_000;
};

/** Where a thing is used: in its game, or on my profile (frames, titles, badges). Null for what this version has no place for. */
export type ProfileSlot = 'frame' | 'title' | 'badge';
export const PROFILE_SLOTS: readonly ProfileSlot[] = ['frame', 'title', 'badge'];
export const profileSlotOf = (item: Pick<BagItem, 'globalSlot'>): ProfileSlot | null => PROFILE_SLOTS.find((s) => s === item.globalSlot) ?? null;

/** A title or badge of a game counts in its game as in its store; it also lies with the profile's things. */
export interface BagGame { gameId: string; owned: number; total: number; worn: BagItem[] }
export interface BagView {
  /** Newest first, games this app shows and the profile. */
  items: BagItem[];
  /** The game something came for last stands first. */
  games: BagGame[];
  profile: Record<ProfileSlot, BagItem[]>;
}

/** The bag as its page shows it. `games` = the games with a store that are open now; things of a closed game wait unseen. */
export function bagView(bag: Bag, games: readonly string[]): BagView {
  const open = new Set(games);
  const profile: BagView['profile'] = { frame: [], title: [], badge: [] };
  const items: BagItem[] = [];
  const by = new Map<string, BagItem[]>();
  for (const i of bag.items) {
    const slot = profileSlotOf(i);
    if (slot) profile[slot].push(i);
    const ofGame = open.has(i.gameId) && i.slot !== 'collection';
    if (ofGame) by.set(i.gameId, [...(by.get(i.gameId) ?? []), i]);
    if (slot || ofGame) items.push(i);
  }
  return {
    items,
    profile,
    games: [...by].map(([gameId, own]) => ({ gameId, owned: own.length, total: Math.max(own.length, bag.totals[gameId] ?? 0), worn: own.filter((i) => i.worn && triedOn(i.slot)) })),
  };
}

/** My games, the most played first. */
export const playedGames = (careers: readonly { gameId: string; games: number }[], games: readonly string[]): string[] =>
  careers.filter((c) => c.games > 0 && games.includes(c.gameId)).sort((a, b) => b.games - a.games).map((c) => c.gameId);

/** Goods for me: two of the day from each of my games that I do not own yet. */
export function forMe(played: readonly string[], owned: ReadonlySet<string>, day: string): EconomyItem[] {
  return played.slice(0, 4).flatMap((g) => featuredOf(guestShelf(g).filter((i) => !owned.has(i.id)), day).slice(0, 2));
}

/** What I can buy right now, the cheapest first. */
const RANK: Readonly<Record<Rarity, number>> = { common: 0, rare: 1, epic: 2, legendary: 3 };
export function affordable(items: readonly EconomyItem[], level: number, coins: number, most = 4): EconomyItem[] {
  const price = (i: EconomyItem) => i.rules.find((r) => r.kind === 'coin');
  return items.filter((i) => { const p = price(i); return !i.owned && i.listed && p !== undefined && p.price <= coins && p.minLevel <= level; })
    .sort((a, b) => price(a)!.price - price(b)!.price || RANK[b.rarity] - RANK[a.rarity] || a.sort - b.sort).slice(0, most);
}
