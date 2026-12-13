import type { AchievementId, RewardItemKind } from '../engine/rewards.ts';

/** My progress as the server keeps it (rewards_me), or a clearly marked demo when nobody is signed in. */
export interface RewardsSummary {
  level: number;
  xp: number;
  /** XP where the current level starts and where the next one starts (null at the top level). */
  levelXp: number;
  nextLevelXp: number | null;
  coins: number;
  races: number;
  wins: number;
  podiums: number;
  /** Days in a row with a race (0 when the last race was before yesterday). */
  streakDays: number;
  bestStreak: number;
  dailyCap: number;
  racesToday: number;
  /** Games (not races) played with a reward booked, games won, how many were rewarded today and the daily limit for them. */
  games: number;
  gameWins: number;
  gamesToday: number;
  gameDailyCap: number;
  achievements: Achievement[];
  items: RewardItem[];
  recent: RecentReward[];
  /** True for the demo numbers shown without an account (never stored, never real). */
  demo: boolean;
}

export interface Achievement {
  id: AchievementId;
  icon: string;
  progress: number;
  goal: number;
}

export interface RewardItem {
  id: string;
  kind: RewardItemKind;
  ref: number;
  levelRequired: number;
  costCoins: number;
  owned: boolean;
}

export interface RecentReward {
  source: 'racing' | 'game' | 'unlock';
  xp: number;
  coins: number;
  /** For a race or game: place (null when the driver did not finish), how many took part, and whether the daily limit was reached. */
  place: number | null;
  drivers: number;
  capped: boolean;
  /** For an unlock: the item. */
  itemId: string | null;
  createdAt: string;
}
