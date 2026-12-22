import type { EconomyItem, Rarity, StoreOffers, UnlockRule } from '@/features/rewards/public';

import { PRICES, SHOPS } from './catalog.ts';
import { VICTORIES } from './victory.ts';

/** Pure helpers of the store pages: which counter an item lies on, what is shown today, what a guest sees. */

const LAST = ['victory', 'title', 'badge', 'collection'];

/** The value of an item in its slot (`chess_board_royal` -> `royal`); Racing's cars are called `racing_car_<id>`. */
export const valueOf = (item: Pick<EconomyItem, 'id' | 'gameId' | 'slot'>): string => {
  const head = item.slot === 'vehicle' ? `${item.gameId}_car_` : `${item.gameId}_${item.slot}_`;
  return item.id.startsWith(head) ? item.id.slice(head.length) : item.id;
};

/** Counters in order: Racing's cars and paints first, the game's own slots, then shows, titles and badges. Only those with goods. */
export function countersOf(gameId: string, items: readonly EconomyItem[]): string[] {
  const own = (SHOPS[gameId]?.slots ?? []).map((s) => s.slot);
  const there = new Set(items.map((i) => i.slot));
  const known = ['vehicle', 'paint', ...own, ...LAST];
  return [...known, ...[...there].filter((s) => !known.includes(s))].filter((s) => there.has(s));
}

const RANK: Readonly<Record<Rarity, number>> = { common: 0, rare: 1, epic: 2, legendary: 3 };
export const byRarity = (a: EconomyItem, b: EconomyItem): number => RANK[a.rarity] - RANK[b.rarity] || a.sort - b.sort;

/** Three goods of the day, the same for everybody: epic or legendary, from different counters where possible. `day` = `YYYY-MM-DD`. */
export function featuredOf(items: readonly EconomyItem[], day: string): EconomyItem[] {
  const seed = [...day].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
  const luck = (id: string) => [...id].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, seed);
  const pool = items.filter((i) => RANK[i.rarity] >= 2 && i.listed && i.rules.some((r) => r.kind === 'coin') && !LAST.slice(1).includes(i.slot)).sort((a, b) => luck(a.id) - luck(b.id));
  const out: EconomyItem[] = [];
  for (const i of pool) if (out.length < 3 && !out.some((o) => o.slot === i.slot)) out.push(i);
  for (const i of pool) if (out.length < 3 && !out.includes(i)) out.push(i);
  return out;
}

const rule = (r: Partial<UnlockRule> & Pick<UnlockRule, 'kind'>): UnlockRule => ({ level: null, wins: null, ref: null, price: 0, minLevel: 1, current: 0, goal: 1, met: false, ...r });

/** What a visitor without an account sees: the shelf of the catalogue with its prices. Nothing can be bought from it. */
export function guestShelf(gameId: string): EconomyItem[] {
  const shop = SHOPS[gameId];
  if (!shop) return [];
  const make = (slot: string, value: string, rarity: Rarity, sort: number): EconomyItem => {
    const how = shop.earned[`${slot}_${value}`];
    return {
      id: `${gameId}_${slot}_${value}`, gameId, category: `${gameId}_${slot}`, slot, globalSlot: null, rarity, usageScope: 'game_only', contexts: ['game'], meta: {}, sort, owned: false, source: null, equipped: false,
      rules: [how === 'level' ? rule({ kind: 'level', level: 5, goal: 5, current: 1 }) : how === 'achievement' ? rule({ kind: 'achievement', ref: gameId === 'racing' ? 'wins_10' : `${gameId}_wins_10` }) : how === 'set' ? rule({ kind: 'collection', goal: 3 }) : rule({ kind: 'coin', price: PRICES[rarity] })],
      listed: true, featured: rarity === 'legendary',
    };
  };
  const shows = Object.keys(VICTORIES[gameId] ?? {});
  return [...shop.slots.flatMap((s, k) => Object.entries(s.items).map(([v, r], i) => make(s.slot, v, r, k * 20 + i))), ...shows.map((v, i) => make('victory', v, (['rare', 'epic', 'legendary'] as const)[i]!, 200 + i))];
}

/** The three pieces of the set and what the third one gives. */
export function setOf(gameId: string, items: readonly EconomyItem[]): { pieces: EconomyItem[]; prize: EconomyItem | null; owned: number } | null {
  const shop = SHOPS[gameId];
  if (!shop) return null;
  const by = (id: string) => items.find((i) => i.id === id);
  const pieces = shop.set.map((x) => by(`${gameId}_${x}`)).filter((x): x is EconomyItem => x !== undefined);
  const look = Object.keys(shop.earned).find((k) => shop.earned[k] === 'set');
  const prize = by(look ? `${gameId}_${look}` : `${gameId}_badge_collector`) ?? null;
  return pieces.length === 3 ? { pieces, prize, owned: pieces.filter((p) => p.owned).length } : null;
}

export interface Price { now: number; full: number; minLevel: number; /** Today's deal. */ deal: boolean }
/** What an item costs me today; null when it is mine or no coin buys it. The server charges the same (`_store_price`) and refuses another number. */
export function priceOf(item: EconomyItem, offers?: StoreOffers | null): Price | null {
  const coin = item.owned || !item.listed ? undefined : item.rules.find((r) => r.kind === 'coin');
  if (!coin) return null;
  const deal = offers?.deal?.item === item.id && offers.deal.price < coin.price ? offers.deal : null;
  return { now: deal ? deal.price : coin.price, full: coin.price, minLevel: coin.minLevel, deal: deal !== null };
}
/** Whole percent a reduced price is below the full one. */
export const percentOff = (full: number, now: number): number => (full > 0 ? Math.round((1 - now / full) * 100) : 0);
/** Hours and minutes until an offer ends; null once it is over. */
export function leftOf(endsAt: string, now: number): { h: number; m: number } | null {
  const min = Math.ceil((Date.parse(endsAt) - now) / 60000);
  return Number.isFinite(min) && min > 0 ? { h: Math.floor(min / 60), m: min % 60 } : null;
}
/** Counters whose goods can be tried on in the game: everything but titles, badges and collections. */
export const triedOn = (slot: string): boolean => !['title', 'badge', 'collection'].includes(slot);
