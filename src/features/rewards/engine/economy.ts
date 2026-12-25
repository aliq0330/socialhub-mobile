/**
 * Economy rules (SocialHub phase 8), the client's MIRROR. The SERVER books every reward (`_reward_book_session`, supabase/migrations/
 * 20261218000000_economy_phase8.sql); this file draws progress bars, explains numbers and orders lists, and never grants anything.
 * Checked against the same tables as the SQL: supabase/verification/game_rewards_table.json and racing_rewards_table.json
 * (engine/__tests__/economy.test.ts).
 *
 * Pure TypeScript (relative imports only, no enums) so `node --test` can load it.
 */
import type { EconomyItem, ItemContext, LedgerType, Mission, MissionBoard, MissionsWaiting, Rarity, RuleKind, UnlockRule } from '../types/economy.ts';

export const GLOBAL_SCOPE = 'global';

/** Level L needs `base * L * (L - 1)` XP (level 1 = 0). `base` and `cap` come from the game's reward config (50 / 99 for every seeded game). */
export function levelXpFor(level: number, base = 50, cap = 99): number {
  const l = Math.max(1, Math.min(cap, Math.floor(level)));
  return base * l * (l - 1);
}

export function levelOfXp(xp: number, base = 50, cap = 99): number {
  if (!Number.isFinite(xp) || xp < 2 * base) return 1;
  let l = Math.max(1, Math.floor((1 + Math.sqrt(1 + (4 * xp) / base)) / 2));
  while (l > 1 && levelXpFor(l, base, cap) > xp) l -= 1;
  while (l < cap && levelXpFor(l + 1, base, cap) <= xp) l += 1;
  return Math.min(l, cap);
}

export interface LevelProgress {
  level: number;
  /** XP where this level starts and where the next one starts (null at the cap). */
  from: number;
  to: number | null;
  /** XP still missing for the next level (0 at the cap). */
  remaining: number;
  /** 0..1 share of the way from this level to the next (1 at the cap). */
  ratio: number;
}

export function levelProgressOf(xp: number, base = 50, cap = 99): LevelProgress {
  const x = Math.max(0, Number.isFinite(xp) ? Math.floor(xp) : 0);
  const level = levelOfXp(x, base, cap);
  const from = levelXpFor(level, base, cap);
  if (level >= cap) return { level, from, to: null, remaining: 0, ratio: 1 };
  const to = levelXpFor(level + 1, base, cap);
  return { level, from, to, remaining: Math.max(0, to - x), ratio: Math.max(0, Math.min(1, (x - from) / (to - from))) };
}

/** The numbers of one game's reward policy (the columns of game_reward_configs that decide a payout). */
export interface RewardConfig {
  participationXp: number;
  winXp: number;
  rankXp: number;
  unitXp: number;
  firstDayXp: number;
  dnfXp: number;
  coinParticipation: number;
  coinWin: number;
  coinRank: number;
  minPlayers: number;
}

export type ResultStatus = 'finished' | 'dnf' | 'left' | 'racing';

/** Mirror of `_reward_calc`: what one player earns for one result under a config, before multipliers and caps. */
export function calcReward(
  cfg: RewardConfig,
  status: ResultStatus,
  place: number | null,
  players: number,
  won: boolean,
  units: number,
  firstToday: boolean,
): { xp: number; coins: number } {
  if (status === 'finished' && place !== null && place >= 1 && place <= players && players >= cfg.minPlayers) {
    const behind = players - place;
    return {
      xp: cfg.participationXp + cfg.rankXp * behind + cfg.unitXp * Math.max(units, 0) + (won ? cfg.winXp : 0) + (firstToday ? cfg.firstDayXp : 0),
      coins: cfg.coinParticipation + cfg.coinRank * behind + (won ? cfg.coinWin : 0),
    };
  }
  if (status === 'dnf' && players >= cfg.minPlayers) return { xp: cfg.dnfXp, coins: 0 };
  return { xp: 0, coins: 0 };
}

/** The numbers every game paid before phase 8 and still pays after it (the seeded v1 configs). Used by tests and the demo. */
export const SEEDED_RACING_CONFIG: RewardConfig = {
  participationXp: 40, winXp: 50, rankXp: 20, unitXp: 10, firstDayXp: 25, dnfXp: 10, coinParticipation: 10, coinWin: 15, coinRank: 5, minPlayers: 2,
};
export const SEEDED_GAME_CONFIG: RewardConfig = {
  participationXp: 25, winXp: 40, rankXp: 15, unitXp: 0, firstDayXp: 25, dnfXp: 0, coinParticipation: 8, coinWin: 12, coinRank: 4, minPlayers: 2,
};

/** Event multiplier in percent (100 = none), rounded down like the server's integer arithmetic. */
export function applyMultiplier(value: number, percent: number): number {
  return Math.floor((value * percent) / 100);
}

// ---- Items ---------------------------------------------------------------------------------------------------------------------

const RARITY_ORDER: readonly Rarity[] = ['common', 'rare', 'epic', 'legendary'];
export function rarityRank(r: Rarity): number {
  return RARITY_ORDER.indexOf(r);
}

export type ItemStatus = 'equipped' | 'owned' | 'available' | 'locked';

/** The coin rule of an item, if it is for sale. */
export function coinRule(item: EconomyItem): UnlockRule | undefined {
  return item.rules.find((r) => r.kind === 'coin');
}

/** Can this item be bought right now by someone at `level` with `coins`? (The server decides; this only enables the button.) */
export function canBuy(item: EconomyItem, level: number, coins: number): 'ok' | 'not_for_sale' | 'owned' | 'level' | 'coins' {
  const rule = coinRule(item);
  if (item.owned) return 'owned';
  if (!rule || !item.listed) return 'not_for_sale';
  if (level < rule.minLevel) return 'level';
  if (coins < rule.price) return 'coins';
  return 'ok';
}

export function itemStatus(item: EconomyItem, level: number, coins: number): ItemStatus {
  if (item.equipped) return 'equipped';
  if (item.owned) return 'owned';
  return canBuy(item, level, coins) === 'ok' || item.rules.some((r) => r.kind !== 'coin' && r.met) ? 'available' : 'locked';
}

/** The easiest way to unlock an item that is not owned (for the "how to get it" line): earned rules first, then the shop. */
export function bestRule(item: EconomyItem): UnlockRule | undefined {
  const order: RuleKind[] = ['starter', 'level', 'wins', 'achievement', 'mission', 'collection', 'event', 'coin'];
  const sorted = [...item.rules].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
  return sorted.find((r) => !r.met && r.kind !== 'coin') ?? sorted[0];
}

/** Can an item be used in this context (game, profile, 3D venue)? `game_only` items never leave their game. */
export function usableIn(item: EconomyItem, context: ItemContext): boolean {
  if (item.usageScope === 'game_only') return context === 'game';
  return item.contexts.includes(context);
}

export function sortItems(items: readonly EconomyItem[]): EconomyItem[] {
  return [...items].sort((a, b) => a.sort - b.sort || rarityRank(b.rarity) - rarityRank(a.rarity) || a.id.localeCompare(b.id));
}

/** Items of one category-slot, e.g. every paint. */
export function bySlot(items: readonly EconomyItem[]): Map<string, EconomyItem[]> {
  const m = new Map<string, EconomyItem[]>();
  for (const i of sortItems(items)) m.set(i.slot, [...(m.get(i.slot) ?? []), i]);
  return m;
}

// ---- Racing garage -------------------------------------------------------------------------------------------------------------

/** Vehicles every driver owns from the start (mirror of the `starter` unlock rules; the server enforces ownership in racing_set_car). */
export const RACING_STARTER_VEHICLES: readonly string[] = ['nomad_x', 'falcon_s'];
export const RACING_VEHICLE_IDS: readonly string[] = ['aurora_gt', 'vortex_r', 'nomad_x', 'falcon_s', 'pulse_e'];

export function racingCarItemId(vehicleId: string): string {
  return `racing_car_${vehicleId}`;
}

/** Is this racing car usable by someone who owns these item ids? Starter cars and unknown cars always are. */
export function vehicleUnlocked(vehicleId: string, owned: ReadonlySet<string> | readonly string[]): boolean {
  if (RACING_STARTER_VEHICLES.includes(vehicleId) || !RACING_VEHICLE_IDS.includes(vehicleId)) return true;
  const id = racingCarItemId(vehicleId);
  return Array.isArray(owned) ? owned.includes(id) : (owned as ReadonlySet<string>).has(id);
}

/** The car to use: the wanted one when it is owned, else the first owned of the list (the starters guarantee one). */
export function usableVehicle(wanted: string, owned: ReadonlySet<string> | readonly string[]): string {
  if (vehicleUnlocked(wanted, owned)) return wanted;
  return RACING_VEHICLE_IDS.find((v) => vehicleUnlocked(v, owned)) ?? 'nomad_x';
}

// ---- Wallet --------------------------------------------------------------------------------------------------------------------

const EARNING_TYPES: readonly LedgerType[] = ['game_reward', 'mission_reward', 'daily_login', 'achievement_reward', 'event_reward', 'season_reward'];
/** True for ledger types that are earned by playing (what the coin leaderboard counts); spending, gifts and admin changes are not. */
export function isPlayEarning(type: LedgerType): boolean {
  return EARNING_TYPES.includes(type);
}

/** Win rate in whole percent. */
export function winRate(games: number, wins: number): number {
  return games > 0 ? Math.round((100 * wins) / games) : 0;
}

/** The day key (Europe/Istanbul) of a timestamp: the platform's reward day. */
export function rewardDay(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date); // i18n-ignore: IANA time zone id
}

/** The missions whose reward I can take now: finished, not taken, and for the daily ones only as many as today still has rewards for. */
export function readyMissions(board: MissionBoard): Mission[] {
  let left = board.daily ? Math.max(0, board.daily.cap - board.daily.claimed) : Infinity;
  return board.missions.filter((m) => m.completed && !m.claimed && (m.period !== 'daily' || left-- > 0));
}

/** How many of them wait in each game. */
export function waitingOf(ready: readonly Mission[]): MissionsWaiting {
  const by = new Map<string, number>();
  for (const m of ready) by.set(m.gameId, (by.get(m.gameId) ?? 0) + 1);
  return [...by].map(([gameId, count]) => ({ gameId, count }));
}
