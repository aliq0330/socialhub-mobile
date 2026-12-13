/**
 * Reward rules (SocialHub Racing phase 6). The SERVER decides every reward: the trigger `game_sessions_racing_award` of
 * supabase/migrations/20261215000000_racing_rewards.sql books XP and coins from the race's own server state. This file is the
 * client's mirror, used to draw levels and progress bars and to explain the numbers; it never grants anything. Both sides are
 * checked against the same table (supabase/verification/racing_rewards_table.json).
 *
 * Pure TypeScript (relative imports only) so `node --test` can load it.
 */

export const LEVEL_CAP = 99;
/** Rewarded games per day (all games but racing, counted on their own; migration 20261217000000_game_rewards.sql). */
export const DAILY_GAME_CAP = 20;
/** Rewarded races per day (midnight Europe/Istanbul); later races of the day give 0 XP and 0 coins. */
export const DAILY_REWARD_CAP = 20;

/** Total XP needed to reach a level: 50 · L · (L − 1) (level 1 = 0, 2 = 100, 3 = 300, 4 = 600, …). */
export function levelXp(level: number): number {
  const l = Math.max(1, Math.min(LEVEL_CAP, Math.floor(level)));
  return 50 * l * (l - 1);
}

/** The level of a total XP (1..99). */
export function levelOf(xp: number): number {
  if (!Number.isFinite(xp) || xp < 100) return 1;
  let l = Math.max(1, Math.floor((1 + Math.sqrt(1 + xp / 12.5)) / 2));
  while (l > 1 && levelXp(l) > xp) l -= 1;
  while (l < LEVEL_CAP && 50 * (l + 1) * l <= xp) l += 1;
  return Math.min(l, LEVEL_CAP);
}

/** Share of the way from the current level to the next (0..1; 1 at the cap). */
export function levelProgress(xp: number): number {
  const l = levelOf(xp);
  if (l >= LEVEL_CAP) return 1;
  const from = levelXp(l);
  const to = levelXp(l + 1);
  return Math.max(0, Math.min(1, (xp - from) / (to - from)));
}

export type RaceRewardStatus = 'finished' | 'dnf' | 'left' | 'racing';

export interface RaceReward {
  xp: number;
  coins: number;
}

/** What one driver earns for one race before the daily cap (mirror of `_racing_reward`). */
export function racingReward(status: RaceRewardStatus, place: number | null, drivers: number, laps: number, firstToday: boolean): RaceReward {
  if (status === 'finished' && place !== null && place >= 1 && place <= drivers && drivers >= 2) {
    const behind = drivers - place;
    return {
      xp: 40 + 10 * laps + 20 * behind + (place === 1 ? 50 : 0) + (firstToday ? 25 : 0),
      coins: 10 + 5 * behind + (place === 1 ? 15 : 0),
    };
  }
  if (status === 'dnf' && drivers >= 2) return { xp: 10, coins: 0 };
  return { xp: 0, coins: 0 };
}

/**
 * What one player earns for one finished game (trivia, word chain, memory, subway race) before the daily cap; mirror of `_game_reward`.
 * `players` = people still in the game at the end; fewer than two, or a place outside 1..players, earns nothing. A draw is not a win.
 */
export function gameReward(place: number, players: number, won: boolean, firstToday: boolean): RaceReward {
  if (players >= 2 && place >= 1 && place <= players) {
    const behind = players - place;
    return { xp: 25 + 15 * behind + (won ? 40 : 0) + (firstToday ? 25 : 0), coins: 8 + 4 * behind + (won ? 12 : 0) };
  }
  return { xp: 0, coins: 0 };
}

export type AchievementId =
  | 'first_race' | 'first_win' | 'podiums_10' | 'races_25' | 'wins_10' | 'streak_7' | 'level_10' | 'games_10' | 'game_wins_5';

/** The achievements `rewards_me()` computes, in its order, with their goal and icon (titles are translated by id). */
export const ACHIEVEMENTS: readonly { id: AchievementId; goal: number; icon: string }[] = [
  { id: 'first_race', goal: 1, icon: 'flag-outline' },
  { id: 'first_win', goal: 1, icon: 'trophy-outline' },
  { id: 'podiums_10', goal: 10, icon: 'podium-outline' },
  { id: 'races_25', goal: 25, icon: 'car-sport-outline' },
  { id: 'wins_10', goal: 10, icon: 'medal-outline' },
  { id: 'streak_7', goal: 7, icon: 'flame-outline' },
  { id: 'level_10', goal: 10, icon: 'star-outline' },
  { id: 'games_10', goal: 10, icon: 'game-controller-outline' },
  { id: 'game_wins_5', goal: 5, icon: 'ribbon-outline' },
];

export type RewardItemKind = 'racing_paint';

export interface RewardItemDef {
  id: string;
  kind: RewardItemKind;
  /** For a racing paint: its index in PAINTS (src/features/games/games/racing/engine/vehicles.ts). */
  ref: number;
  levelRequired: number;
  costCoins: number;
}

/** Unlockable content (mirror of the `reward_items` rows of the migration; a test compares them). */
export const REWARD_ITEMS: readonly RewardItemDef[] = [
  { id: 'racing_paint_neon_pink', kind: 'racing_paint', ref: 10, levelRequired: 1, costCoins: 60 },
  { id: 'racing_paint_neon_cyan', kind: 'racing_paint', ref: 11, levelRequired: 1, costCoins: 60 },
  { id: 'racing_paint_chrome', kind: 'racing_paint', ref: 9, levelRequired: 2, costCoins: 100 },
  { id: 'racing_paint_gold', kind: 'racing_paint', ref: 8, levelRequired: 3, costCoins: 150 },
  { id: 'racing_paint_lime', kind: 'racing_paint', ref: 12, levelRequired: 4, costCoins: 200 },
  { id: 'racing_paint_copper', kind: 'racing_paint', ref: 13, levelRequired: 5, costCoins: 300 },
];

/** The reward item that locks a racing paint, or undefined for a free paint. */
export function paintItem(paint: number): RewardItemDef | undefined {
  return REWARD_ITEMS.find((i) => i.kind === 'racing_paint' && i.ref === paint);
}

/** Is this racing paint usable by someone who owns these item ids? Free paints always are. */
export function paintUnlocked(paint: number, owned: ReadonlySet<string> | readonly string[]): boolean {
  const item = paintItem(paint);
  if (!item) return true;
  return Array.isArray(owned) ? owned.includes(item.id) : (owned as ReadonlySet<string>).has(item.id);
}

export type UnlockState = 'owned' | 'available' | 'needs_level' | 'needs_coins';

/** What the shop shows for an item. */
export function unlockState(item: RewardItemDef, level: number, coins: number, owned: boolean): UnlockState {
  if (owned) return 'owned';
  if (level < item.levelRequired) return 'needs_level';
  if (coins < item.costCoins) return 'needs_coins';
  return 'available';
}
