import { ACHIEVEMENTS, DAILY_GAME_CAP, REWARD_ITEMS, levelOf, levelXp, type AchievementId } from './rewards.ts';
import type { Achievement, RecentReward, RewardItem, RewardsSummary } from '../types/index.ts';

type J = Record<string, unknown>;
const obj = (v: unknown): J => (v && typeof v === 'object' && !Array.isArray(v) ? (v as J) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const int = (v: unknown, fallback = 0): number => (typeof v === 'number' && Number.isFinite(v) ? Math.trunc(v) : fallback);
const nn = (v: number) => Math.max(0, v);

/**
 * rewards_me() -> typed summary, defensively: unknown achievements and items are dropped (an older app on a newer server), and
 * the level is the server's (the XP thresholds are the mirror's).
 */
export function mapRewardsSummary(raw: unknown): RewardsSummary {
  const r = obj(raw);
  const xp = nn(int(r.xp));
  const level = Math.max(1, int(r.level, levelOf(xp)));
  const known = new Map(ACHIEVEMENTS.map((a) => [a.id as string, a]));
  const achievements: Achievement[] = arr(r.achievements)
    .map(obj)
    .filter((a) => typeof a.id === 'string' && known.has(a.id))
    .map((a) => {
      const def = known.get(a.id as string)!;
      return { id: def.id as AchievementId, icon: def.icon, goal: Math.max(1, int(a.goal, def.goal)), progress: nn(int(a.progress)) };
    });
  const itemIds = new Set(REWARD_ITEMS.map((i) => i.id));
  const items: RewardItem[] = arr(r.items)
    .map(obj)
    .filter((i) => typeof i.id === 'string' && itemIds.has(i.id) && i.kind === 'racing_paint')
    .map((i) => ({
      id: i.id as string,
      kind: 'racing_paint' as const,
      ref: int(i.ref),
      levelRequired: Math.max(1, int(i.level_required, 1)),
      costCoins: nn(int(i.cost_coins)),
      owned: i.owned === true,
    }));
  const recent: RecentReward[] = arr(r.recent)
    .map(obj)
    .filter((e) => e.source === 'racing' || e.source === 'game' || e.source === 'unlock')
    .map((e) => {
      const d = obj(e.detail);
      return {
        source: e.source as 'racing' | 'game' | 'unlock',
        xp: nn(int(e.xp)),
        coins: int(e.coins),
        place: typeof d.place === 'number' ? int(d.place) : null,
        drivers: nn(int(d.drivers)),
        capped: d.capped === true,
        itemId: typeof d.item === 'string' ? d.item : null,
        createdAt: typeof e.created_at === 'string' ? e.created_at : '',
      };
    });
  const next = r.next_level_xp === null ? null : int(r.next_level_xp, levelXp(level + 1));
  return {
    level,
    xp,
    levelXp: nn(int(r.level_xp, levelXp(level))),
    nextLevelXp: next,
    coins: nn(int(r.coins)),
    races: nn(int(r.races)),
    wins: nn(int(r.wins)),
    podiums: nn(int(r.podiums)),
    streakDays: nn(int(r.streak_days)),
    bestStreak: nn(int(r.best_streak)),
    dailyCap: nn(int(r.daily_cap, 20)),
    racesToday: nn(int(r.races_today)),
    games: nn(int(r.games)),
    gameWins: nn(int(r.game_wins)),
    gamesToday: nn(int(r.games_today)),
    gameDailyCap: nn(int(r.game_daily_cap, DAILY_GAME_CAP)),
    achievements,
    items,
    recent,
    demo: false,
  };
}

/** Share of the current level done (0..1) from a summary. */
export function summaryProgress(s: Pick<RewardsSummary, 'xp' | 'levelXp' | 'nextLevelXp'>): number {
  if (s.nextLevelXp === null || s.nextLevelXp <= s.levelXp) return 1;
  return Math.max(0, Math.min(1, (s.xp - s.levelXp) / (s.nextLevelXp - s.levelXp)));
}

/** The item ids I own (for the paint pickers). */
export function ownedItemIds(s: Pick<RewardsSummary, 'items'> | null | undefined): Set<string> {
  return new Set((s?.items ?? []).filter((i) => i.owned).map((i) => i.id));
}

/** Demo numbers for the profile without an account (marked `demo`; nothing can be unlocked). */
export function demoRewardsSummary(): RewardsSummary {
  const xp = 1340;
  const level = levelOf(xp);
  return {
    level,
    xp,
    levelXp: levelXp(level),
    nextLevelXp: levelXp(level + 1),
    coins: 120,
    races: 12,
    wins: 3,
    podiums: 7,
    streakDays: 2,
    bestStreak: 4,
    dailyCap: 20,
    racesToday: 1,
    games: 6,
    gameWins: 2,
    gamesToday: 1,
    gameDailyCap: DAILY_GAME_CAP,
    achievements: ACHIEVEMENTS.map((a) => {
      const progress = { first_race: 1, first_win: 1, podiums_10: 7, races_25: 12, wins_10: 3, streak_7: 4, level_10: level, games_10: 6, game_wins_5: 2 }[a.id];
      return { id: a.id, icon: a.icon, goal: a.goal, progress: Math.min(progress, a.goal) };
    }),
    items: REWARD_ITEMS.map((i) => ({ id: i.id, kind: i.kind, ref: i.ref, levelRequired: i.levelRequired, costCoins: i.costCoins, owned: false })),
    recent: [],
    demo: true,
  };
}
